#[derive(Debug, Clone, Copy)]
pub struct DockRect {
  pub x: i32,
  pub y: i32,
  pub width: i32,
  pub height: i32,
  pub taskbar_top: i32,
  pub monitor_left: i32,
  pub monitor_right: i32,
  pub dpi: u32,
}

#[cfg(target_os = "windows")]
mod platform {
  use super::DockRect;
  use std::sync::atomic::{AtomicBool, Ordering};
  use std::sync::{Mutex, OnceLock};
  use std::thread;
  use std::time::Duration;
  use tauri::{AppHandle, Manager, WebviewWindow};
  use windows::core::PCWSTR;
  use windows::Win32::Foundation::{HWND, POINT, RECT};
  use windows::Win32::Graphics::Gdi::{
    GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST,
  };
  use windows::Win32::UI::HiDpi::GetDpiForWindow;
  use windows::Win32::UI::Shell::{
    SHQueryUserNotificationState, QUNS_BUSY, QUNS_PRESENTATION_MODE,
    QUNS_RUNNING_D3D_FULL_SCREEN,
  };
  use windows::Win32::UI::WindowsAndMessaging::{
    FindWindowExW, FindWindowW, GetCursorPos, GetWindowLongW, GetWindowRect, IsWindowVisible,
    SetWindowLongW, SetWindowPos, GWL_EXSTYLE, HWND_TOPMOST, SWP_FRAMECHANGED, SWP_HIDEWINDOW,
    SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW, WS_EX_APPWINDOW, WS_EX_NOACTIVATE,
    WS_EX_TOOLWINDOW,
  };

  const BAR_LOGICAL_WIDTH: i32 = 252;
  const BAR_LOGICAL_GAP_TO_TRAY: i32 = 8;
  const FLYOUT_LOGICAL_WIDTH: i32 = 388;
  const FLYOUT_LOGICAL_HEIGHT: i32 = 330;
  const FLYOUT_LOGICAL_GAP: i32 = 8;

  static DOCK_ENABLED: AtomicBool = AtomicBool::new(true);
  static LAST_DOCK_RECT: OnceLock<Mutex<Option<DockRect>>> = OnceLock::new();

  fn last_dock_rect() -> &'static Mutex<Option<DockRect>> {
    LAST_DOCK_RECT.get_or_init(|| Mutex::new(None))
  }

  fn wide_string(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(std::iter::once(0)).collect()
  }

  fn scale_px(logical: i32, dpi: u32) -> i32 {
    ((logical as f64) * (dpi.max(96) as f64) / 96.0).round() as i32
  }

  fn is_fullscreen_active() -> bool {
    let Ok(state) = (unsafe { SHQueryUserNotificationState() }) else {
      return false;
    };
    state == QUNS_BUSY
      || state == QUNS_RUNNING_D3D_FULL_SCREEN
      || state == QUNS_PRESENTATION_MODE
  }

  pub fn configure_overlay_styles(window: &WebviewWindow, no_activate: bool) {
    let Ok(raw_hwnd) = window.hwnd() else {
      return;
    };
    let hwnd = HWND(raw_hwnd.0 as _);
    unsafe {
      let current = GetWindowLongW(hwnd, GWL_EXSTYLE);
      let mut next = (current & !(WS_EX_APPWINDOW.0 as i32)) | (WS_EX_TOOLWINDOW.0 as i32);
      if no_activate {
        next |= WS_EX_NOACTIVATE.0 as i32;
      }
      if next != current {
        let _ = SetWindowLongW(hwnd, GWL_EXSTYLE, next);
        let _ = SetWindowPos(
          hwnd,
          Some(HWND_TOPMOST),
          0,
          0,
          0,
          0,
          SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED,
        );
      }
    }
  }

  pub fn compute_taskbar_dock_rect() -> Option<DockRect> {
    if is_fullscreen_active() {
      return None;
    }

    let taskbar_class = wide_string("Shell_TrayWnd");
    let hwnd_taskbar = unsafe { FindWindowW(PCWSTR(taskbar_class.as_ptr()), PCWSTR::null()) }.ok()?;
    if hwnd_taskbar.0.is_null() || !unsafe { IsWindowVisible(hwnd_taskbar).as_bool() } {
      return None;
    }

    let mut taskbar_rect = RECT::default();
    unsafe { GetWindowRect(hwnd_taskbar, &mut taskbar_rect).ok()? };

    let dpi = unsafe { GetDpiForWindow(hwnd_taskbar) };
    let effective_dpi = if dpi == 0 { 96 } else { dpi };

    let taskbar_width = taskbar_rect.right - taskbar_rect.left;
    let taskbar_height = taskbar_rect.bottom - taskbar_rect.top;
    if taskbar_width < scale_px(320, effective_dpi) || taskbar_height < scale_px(24, effective_dpi) {
      return None;
    }

    let monitor = unsafe { MonitorFromWindow(hwnd_taskbar, MONITOR_DEFAULTTONEAREST) };
    let mut monitor_info = MONITORINFO {
      cbSize: std::mem::size_of::<MONITORINFO>() as u32,
      ..Default::default()
    };
    let (monitor_left, monitor_right, monitor_bottom) = if unsafe {
      GetMonitorInfoW(monitor, &mut monitor_info).as_bool()
    } {
      (
        monitor_info.rcMonitor.left,
        monitor_info.rcMonitor.right,
        monitor_info.rcMonitor.bottom,
      )
    } else {
      (taskbar_rect.left, taskbar_rect.right, taskbar_rect.bottom)
    };

    // Hide when taskbar is auto-hidden off the bottom edge
    if taskbar_rect.top >= monitor_bottom - scale_px(8, effective_dpi) {
      return None;
    }

    let tray_class = wide_string("TrayNotifyWnd");
    let tray_left = unsafe {
      FindWindowExW(
        Some(hwnd_taskbar),
        None,
        PCWSTR(tray_class.as_ptr()),
        PCWSTR::null(),
      )
    }
    .ok()
    .and_then(|hwnd_tray| {
      if hwnd_tray.0.is_null() {
        return None;
      }
      let mut tray_rect = RECT::default();
      if unsafe { GetWindowRect(hwnd_tray, &mut tray_rect) }.is_ok()
        && (tray_rect.right - tray_rect.left) > scale_px(40, effective_dpi)
      {
        Some(tray_rect.left)
      } else {
        None
      }
    })
    .unwrap_or_else(|| taskbar_rect.right - scale_px(280, effective_dpi));

    let bar_width = scale_px(BAR_LOGICAL_WIDTH, effective_dpi);
    let margin_y = scale_px(4, effective_dpi);
    let bar_height = (taskbar_height - margin_y * 2)
      .clamp(scale_px(32, effective_dpi), scale_px(44, effective_dpi));
    let gap = scale_px(BAR_LOGICAL_GAP_TO_TRAY, effective_dpi);

    let min_x = taskbar_rect.left + gap;
    let max_x = (taskbar_rect.right - bar_width - gap).max(min_x);
    let x = (tray_left - bar_width - gap).clamp(min_x, max_x);
    let y = taskbar_rect.top + (taskbar_height - bar_height) / 2;

    Some(DockRect {
      x,
      y,
      width: bar_width,
      height: bar_height,
      taskbar_top: taskbar_rect.top,
      monitor_left,
      monitor_right,
      dpi: effective_dpi,
    })
  }

  pub fn sync_taskbar_bar_now(bar_window: &WebviewWindow) {
    let Ok(raw_hwnd) = bar_window.hwnd() else {
      return;
    };
    let hwnd = HWND(raw_hwnd.0 as _);

    if !DOCK_ENABLED.load(Ordering::Relaxed) {
      unsafe {
        let _ = SetWindowPos(
          hwnd,
          None,
          0,
          0,
          0,
          0,
          SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_HIDEWINDOW,
        );
      }
      return;
    }

    configure_overlay_styles(bar_window, true);

    if let Some(dock) = compute_taskbar_dock_rect() {
      if let Ok(mut guard) = last_dock_rect().lock() {
        *guard = Some(dock);
      }
      unsafe {
        let _ = SetWindowPos(
          hwnd,
          Some(HWND_TOPMOST),
          dock.x,
          dock.y,
          dock.width,
          dock.height,
          SWP_NOACTIVATE | SWP_SHOWWINDOW,
        );
      }
    } else {
      unsafe {
        let _ = SetWindowPos(
          hwnd,
          None,
          0,
          0,
          0,
          0,
          SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_HIDEWINDOW,
        );
      }
    }
  }

  pub fn position_flyout_above_bar(widget_window: &WebviewWindow) -> bool {
    let dock = compute_taskbar_dock_rect().or_else(|| {
      last_dock_rect()
        .lock()
        .ok()
        .and_then(|guard| *guard)
    });
    let Some(dock) = dock else {
      return false;
    };

    let Ok(raw_hwnd) = widget_window.hwnd() else {
      return false;
    };
    let hwnd = HWND(raw_hwnd.0 as _);

    configure_overlay_styles(widget_window, false);

    let flyout_w = scale_px(FLYOUT_LOGICAL_WIDTH, dock.dpi);
    let flyout_h = scale_px(FLYOUT_LOGICAL_HEIGHT, dock.dpi);
    let gap = scale_px(FLYOUT_LOGICAL_GAP, dock.dpi);

    // Align right edge of flyout with right edge of inline taskbar bar, clamped inside monitor
    let desired_x = dock.x + dock.width - flyout_w;
    let min_x = dock.monitor_left + gap;
    let max_x = (dock.monitor_right - flyout_w - gap).max(min_x);
    let x = desired_x.clamp(min_x, max_x);
    let y = (dock.taskbar_top - flyout_h - gap).max(gap);

    unsafe {
      let _ = SetWindowPos(
        hwnd,
        Some(HWND_TOPMOST),
        x,
        y,
        flyout_w,
        flyout_h,
        SWP_NOACTIVATE | SWP_SHOWWINDOW,
      );
    }
    true
  }

  pub fn hide_window_no_activate(window: &WebviewWindow) {
    let Ok(raw_hwnd) = window.hwnd() else {
      return;
    };
    let hwnd = HWND(raw_hwnd.0 as _);
    unsafe {
      let _ = SetWindowPos(
        hwnd,
        None,
        0,
        0,
        0,
        0,
        SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_HIDEWINDOW,
      );
    }
  }

  pub fn set_dock_enabled(app: &AppHandle, enabled: bool) -> bool {
    DOCK_ENABLED.store(enabled, Ordering::Relaxed);
    let app_handle = app.clone();
    let _ = app.run_on_main_thread(move || {
      if let Some(bar_window) = app_handle.get_webview_window("taskbar-bar") {
        sync_taskbar_bar_now(&bar_window);
      }
    });
    enabled
  }

  pub fn is_dock_enabled() -> bool {
    DOCK_ENABLED.load(Ordering::Relaxed)
  }

  pub fn position_overlay_above_taskbar(window: &WebviewWindow) -> bool {
    let Ok(raw_hwnd) = window.hwnd() else {
      return false;
    };
    let hwnd = HWND(raw_hwnd.0 as _);
    configure_overlay_styles(window, true);

    let mut rect = RECT::default();
    if unsafe { GetWindowRect(hwnd, &mut rect) }.is_err() {
      return false;
    }
    let width = (rect.right - rect.left).max(1);
    let height = (rect.bottom - rect.top).max(1);
    let dpi = unsafe { GetDpiForWindow(hwnd) }.max(96);
    let margin_bottom = scale_px(20, dpi);

    let monitor = unsafe { MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST) };
    let mut monitor_info = MONITORINFO {
      cbSize: std::mem::size_of::<MONITORINFO>() as u32,
      ..Default::default()
    };
    if !unsafe { GetMonitorInfoW(monitor, &mut monitor_info).as_bool() } {
      return false;
    }

    let work = monitor_info.rcWork;
    let x = work.left + ((work.right - work.left - width) / 2).max(0);
    let y = (work.bottom - height - margin_bottom).max(work.top);

    unsafe {
      let _ = SetWindowPos(
        hwnd,
        Some(HWND_TOPMOST),
        x,
        y,
        0,
        0,
        SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW,
      );
    }
    true
  }

  pub fn is_cursor_in_overlay_unlock_hotspot(window: &WebviewWindow) -> bool {
    let Ok(raw_hwnd) = window.hwnd() else {
      return false;
    };
    let hwnd = HWND(raw_hwnd.0 as _);
    if !unsafe { IsWindowVisible(hwnd).as_bool() } {
      return false;
    }
    let mut rect = RECT::default();
    let mut cursor = POINT::default();
    if unsafe { GetWindowRect(hwnd, &mut rect) }.is_err()
      || unsafe { GetCursorPos(&mut cursor) }.is_err()
    {
      return false;
    }
    let dpi = unsafe { GetDpiForWindow(hwnd) }.max(96);
    let hotspot_width = scale_px(96, dpi);
    let hotspot_height = scale_px(56, dpi);
    let inside_x = cursor.x >= rect.right - hotspot_width && cursor.x <= rect.right;
    let inside_y = cursor.y >= rect.top && cursor.y <= rect.top + hotspot_height;
    inside_x && inside_y
  }

  pub fn keep_overlay_topmost(window: &WebviewWindow) {
    let Ok(raw_hwnd) = window.hwnd() else {
      return;
    };
    let hwnd = HWND(raw_hwnd.0 as _);
    if !unsafe { IsWindowVisible(hwnd).as_bool() } {
      return;
    }
    unsafe {
      let _ = SetWindowPos(
        hwnd,
        Some(HWND_TOPMOST),
        0,
        0,
        0,
        0,
        SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
      );
    }
  }

  pub fn start_dock_sync_loop(app: AppHandle) {
    thread::spawn(move || {
      thread::sleep(Duration::from_millis(500));
      loop {
        let app_handle = app.clone();
        let dock_enabled = is_dock_enabled();
        let _ = app.run_on_main_thread(move || {
          if dock_enabled {
            if let Some(bar_window) = app_handle.get_webview_window("taskbar-bar") {
              sync_taskbar_bar_now(&bar_window);
            }
          }
          if let Some(lyrics_window) = app_handle.get_webview_window("lyrics-overlay") {
            keep_overlay_topmost(&lyrics_window);
          }
        });
        thread::sleep(Duration::from_millis(450));
      }
    });
  }
}

#[cfg(not(target_os = "windows"))]
mod platform {
  use tauri::{AppHandle, WebviewWindow};

  pub fn configure_overlay_styles(_window: &WebviewWindow, _no_activate: bool) {}
  pub fn position_overlay_above_taskbar(_window: &WebviewWindow) -> bool {
    false
  }
  pub fn keep_overlay_topmost(_window: &WebviewWindow) {}
  pub fn is_cursor_in_overlay_unlock_hotspot(_window: &WebviewWindow) -> bool {
    false
  }
  pub fn position_flyout_above_bar(_widget_window: &WebviewWindow) -> bool {
    false
  }
  pub fn hide_window_no_activate(_window: &WebviewWindow) {}
  pub fn set_dock_enabled(_app: &AppHandle, _enabled: bool) -> bool {
    false
  }
  pub fn is_dock_enabled() -> bool {
    false
  }
  pub fn start_dock_sync_loop(_app: AppHandle) {}
}

pub use platform::{
  configure_overlay_styles, hide_window_no_activate, is_cursor_in_overlay_unlock_hotspot,
  is_dock_enabled, keep_overlay_topmost, position_flyout_above_bar,
  position_overlay_above_taskbar, set_dock_enabled, start_dock_sync_loop,
};
