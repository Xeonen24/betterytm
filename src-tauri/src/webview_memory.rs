use tauri::WebviewWindow;

#[cfg(target_os = "windows")]
pub fn set_low_memory(window: &WebviewWindow, is_low: bool) {
  use webview2_com::Microsoft::Web::WebView2::Win32::{
    ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
  };
  use windows::core::Interface;

  let level = if is_low {
    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
  } else {
    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
  };
  let label = window.label().to_string();
  let _ = window.with_webview(move |webview| {
    let result = unsafe { webview.controller().CoreWebView2() }
      .and_then(|core| core.cast::<ICoreWebView2_19>())
      .and_then(|core| unsafe { core.SetMemoryUsageTargetLevel(level) });
    if let Err(error) = result {
      log::warn!("Failed to set memory level for {label}: {error}");
    }
  });
}

#[cfg(target_os = "windows")]
pub fn install_process_recovery(app: &tauri::AppHandle, window: &WebviewWindow) {
  use std::sync::atomic::{AtomicU64, Ordering};
  use std::sync::Arc;
  use std::thread;
  use std::time::{Duration, SystemTime, UNIX_EPOCH};
  use tauri::Manager;
  use webview2_com::Microsoft::Web::WebView2::Win32::{
    COREWEBVIEW2_PROCESS_FAILED_KIND, COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED,
    COREWEBVIEW2_PROCESS_FAILED_KIND_FRAME_RENDER_PROCESS_EXITED,
    COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED,
    COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE,
  };
  use webview2_com::ProcessFailedEventHandler;

  const RELOAD_COOLDOWN_SECONDS: u64 = 15;

  let label = window.label().to_string();
  let app_handle = app.clone();
  let last_reload_epoch = Arc::new(AtomicU64::new(0));
  let _ = window.with_webview(move |webview| {
    let Ok(core) = (unsafe { webview.controller().CoreWebView2() }) else {
      log::warn!("Failed to access CoreWebView2 for recovery on {label}");
      return;
    };
    let handler_label = label.clone();
    let handler_app = app_handle.clone();
    let handler_last_reload = Arc::clone(&last_reload_epoch);
    let handler = ProcessFailedEventHandler::create(Box::new(move |_sender, args| {
      let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND::default();
      if let Some(event_args) = args {
        let _ = unsafe { event_args.ProcessFailedKind(&mut kind) };
      }
      let should_reload = kind == COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED
        || kind == COREWEBVIEW2_PROCESS_FAILED_KIND_FRAME_RENDER_PROCESS_EXITED
        || kind == COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE;
      if kind == COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED {
        log::error!(
          "WebView2 browser process exited for {handler_label} ({kind:?}); reload cannot recover a dead browser process"
        );
        return Ok(());
      }
      if !should_reload {
        log::warn!("WebView2 process failed for {handler_label} ({kind:?}); not reloading");
        return Ok(());
      }
      let now_epoch = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|elapsed| elapsed.as_secs())
        .unwrap_or(0);
      let previous_epoch = handler_last_reload.load(Ordering::Relaxed);
      if previous_epoch > 0 && now_epoch.saturating_sub(previous_epoch) < RELOAD_COOLDOWN_SECONDS {
        log::warn!("Skipping repeated recovery reload for {handler_label} ({kind:?})");
        return Ok(());
      }
      handler_last_reload.store(now_epoch, Ordering::Relaxed);
      log::warn!("WebView2 renderer failed for {handler_label} ({kind:?}); scheduling reload");
      // Defer reload off the ProcessFailed COM callback so renderer teardown completes first
      let reload_app = handler_app.clone();
      let reload_label = handler_label.clone();
      thread::spawn(move || {
        thread::sleep(Duration::from_millis(500));
        let target_app = reload_app.clone();
        let _ = reload_app.run_on_main_thread(move || {
          if let Some(target_window) = target_app.get_webview_window(&reload_label) {
            let _ = target_window.reload();
          }
        });
      });
      Ok(())
    }));
    let mut token: i64 = 0;
    if let Err(error) = unsafe { core.add_ProcessFailed(&handler, &mut token) } {
      log::warn!("Failed to attach ProcessFailed handler for {label}: {error}");
    }
  });
}

#[cfg(not(target_os = "windows"))]
pub fn set_low_memory(_window: &WebviewWindow, _is_low: bool) {}

#[cfg(not(target_os = "windows"))]
pub fn install_process_recovery(_app: &tauri::AppHandle, _window: &WebviewWindow) {}
