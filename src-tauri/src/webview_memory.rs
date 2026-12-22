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

#[cfg(not(target_os = "windows"))]
pub fn set_low_memory(_window: &WebviewWindow, _is_low: bool) {}
