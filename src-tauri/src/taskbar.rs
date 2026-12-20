#[derive(Debug, Clone, Default, PartialEq)]
pub struct TaskbarState {
  pub is_playing: bool,
  pub has_track: bool,
  pub title: String,
  pub artist: String,
  pub current_time: f64,
  pub duration: f64,
}

#[cfg(target_os = "windows")]
mod platform {
  use super::TaskbarState;
  use std::path::PathBuf;
  use std::sync::atomic::{AtomicU32, Ordering};
  use std::sync::{Mutex, OnceLock};
  use tauri::path::BaseDirectory;
  use tauri::{AppHandle, Emitter, Manager, WebviewWindow};
  use windows::core::PCWSTR;
  use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
  use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_INPROC_SERVER};
  use windows::Win32::UI::Shell::{
    DefSubclassProc, ITaskbarList3, RemoveWindowSubclass, SetWindowSubclass, TaskbarList,
    TBPF_NOPROGRESS, TBPF_NORMAL, TBPF_PAUSED, THBF_DISABLED, THBF_ENABLED, THBN_CLICKED,
    THB_FLAGS, THB_ICON, THB_TOOLTIP, THUMBBUTTON,
  };
  use windows::Win32::UI::WindowsAndMessaging::{
    DestroyIcon, LoadImageW, PostMessageW, RegisterWindowMessageW, HICON, IMAGE_ICON,
    LR_DEFAULTSIZE, LR_LOADFROMFILE, WM_COMMAND, WM_NCDESTROY, WM_USER,
  };

  const SUBCLASS_ID: usize = 4242;
  const BTN_PREV: u32 = 1001;
  const BTN_PLAY_PAUSE: u32 = 1002;
  const BTN_NEXT: u32 = 1003;
  const WM_USER_SYNC_TASKBAR: u32 = WM_USER + 1;

  static TASKBAR_CREATED_MSG_ID: AtomicU32 = AtomicU32::new(0);
  static LATEST_TASKBAR_STATE: OnceLock<Mutex<TaskbarState>> = OnceLock::new();

  fn shared_state() -> &'static Mutex<TaskbarState> {
    LATEST_TASKBAR_STATE.get_or_init(|| Mutex::new(TaskbarState::default()))
  }

  struct TaskbarContext {
    app: AppHandle,
    taskbar: Option<ITaskbarList3>,
    buttons_added: bool,
    applied_playing: Option<bool>,
    applied_has_track: Option<bool>,
    applied_tooltip: String,
    icon_prev: HICON,
    icon_prev_disabled: HICON,
    icon_play: HICON,
    icon_pause: HICON,
    icon_next: HICON,
    icon_next_disabled: HICON,
  }

  pub fn attach_taskbar_controls(app: &AppHandle, window: &WebviewWindow) -> Result<(), String> {
    let hwnd = HWND(
      window
        .hwnd()
        .map_err(|error| format!("Failed to get window HWND: {error}"))?
        .0 as _,
    );

    if TASKBAR_CREATED_MSG_ID.load(Ordering::Relaxed) == 0 {
      let msg_name = wide_string("TaskbarButtonCreated");
      let msg_id = unsafe { RegisterWindowMessageW(PCWSTR(msg_name.as_ptr())) };
      TASKBAR_CREATED_MSG_ID.store(msg_id, Ordering::Relaxed);
    }

    let icon_prev = load_hicon(app, "icons/taskbar/PREV_THUMB.ico")?;
    let icon_prev_disabled = load_hicon(app, "icons/taskbar/PREV_THUMB_DISABLED.ico")?;
    let icon_play = load_hicon(app, "icons/taskbar/PLAY_THUMB.ico")?;
    let icon_pause = load_hicon(app, "icons/taskbar/PAUSE_THUMB.ico")?;
    let icon_next = load_hicon(app, "icons/taskbar/NEXT_THUMB.ico")?;
    let icon_next_disabled = load_hicon(app, "icons/taskbar/NEXT_THUMB_DISABLED.ico")?;

    let context = Box::new(TaskbarContext {
      app: app.clone(),
      taskbar: None,
      buttons_added: false,
      applied_playing: None,
      applied_has_track: None,
      applied_tooltip: String::new(),
      icon_prev,
      icon_prev_disabled,
      icon_play,
      icon_pause,
      icon_next,
      icon_next_disabled,
    });

    let context_ptr = Box::into_raw(context);
    unsafe {
      let _ = SetWindowSubclass(hwnd, Some(subclass_proc), SUBCLASS_ID, context_ptr as usize);
      let msg_id = TASKBAR_CREATED_MSG_ID.load(Ordering::Relaxed);
      if msg_id != 0 {
        let _ = PostMessageW(Some(hwnd), msg_id, WPARAM(0), LPARAM(0));
      }
    }

    Ok(())
  }

  pub fn update_taskbar_state(window: &WebviewWindow, next_state: TaskbarState) {
    if let Ok(mut guard) = shared_state().lock() {
      *guard = next_state;
    }

    let Ok(raw_hwnd) = window.hwnd() else {
      return;
    };
    let hwnd = HWND(raw_hwnd.0 as _);
    unsafe {
      let _ = PostMessageW(Some(hwnd), WM_USER_SYNC_TASKBAR, WPARAM(0), LPARAM(0));
    }
  }

  unsafe extern "system" fn subclass_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
    u_id_subclass: usize,
    dw_ref_data: usize,
  ) -> LRESULT {
    let context = unsafe { &mut *(dw_ref_data as *mut TaskbarContext) };

    if msg == TASKBAR_CREATED_MSG_ID.load(Ordering::Relaxed) {
      context.taskbar = None;
      context.buttons_added = false;
      context.applied_playing = None;
      context.applied_has_track = None;
      context.applied_tooltip.clear();

      let current = shared_state()
        .lock()
        .map(|guard| guard.clone())
        .unwrap_or_default();

      if let Ok(taskbar) = unsafe { initialize_taskbar(hwnd, context, &current) } {
        context.taskbar = Some(taskbar);
        context.buttons_added = true;
        unsafe { apply_taskbar_state(hwnd, context, &current, true) };
      }
      return unsafe { DefSubclassProc(hwnd, msg, wparam, lparam) };
    }

    if msg == WM_USER_SYNC_TASKBAR {
      let current = shared_state()
        .lock()
        .map(|guard| guard.clone())
        .unwrap_or_default();
      unsafe { apply_taskbar_state(hwnd, context, &current, false) };
      return LRESULT(0);
    }

    if msg == WM_COMMAND {
      let high = (wparam.0 >> 16) & 0xFFFF;
      let low = wparam.0 & 0xFFFF;
      if high as u32 == THBN_CLICKED {
        let event_name = match low as u32 {
          BTN_PREV => Some("media-prev"),
          BTN_PLAY_PAUSE => Some("media-toggle"),
          BTN_NEXT => Some("media-next"),
          _ => None,
        };
        if let Some(name) = event_name {
          let _ = context.app.emit(name, ());
        }
        return LRESULT(0);
      }
    }

    if msg == WM_NCDESTROY {
      let _ = unsafe { RemoveWindowSubclass(hwnd, Some(subclass_proc), u_id_subclass) };
      let _ = unsafe { DestroyIcon(context.icon_prev) };
      let _ = unsafe { DestroyIcon(context.icon_prev_disabled) };
      let _ = unsafe { DestroyIcon(context.icon_play) };
      let _ = unsafe { DestroyIcon(context.icon_pause) };
      let _ = unsafe { DestroyIcon(context.icon_next) };
      let _ = unsafe { DestroyIcon(context.icon_next_disabled) };
      let _ = unsafe { Box::from_raw(context) };
    }

    unsafe { DefSubclassProc(hwnd, msg, wparam, lparam) }
  }

  fn build_buttons(context: &TaskbarContext, state: &TaskbarState) -> [THUMBBUTTON; 3] {
    let nav_flags = if state.has_track {
      THBF_ENABLED
    } else {
      THBF_DISABLED
    };

    let mut buttons = [
      THUMBBUTTON {
        dwMask: THB_ICON | THB_TOOLTIP | THB_FLAGS,
        iId: BTN_PREV,
        hIcon: if state.has_track {
          context.icon_prev
        } else {
          context.icon_prev_disabled
        },
        szTip: [0; 260],
        dwFlags: nav_flags,
        ..Default::default()
      },
      THUMBBUTTON {
        dwMask: THB_ICON | THB_TOOLTIP | THB_FLAGS,
        iId: BTN_PLAY_PAUSE,
        hIcon: if state.is_playing {
          context.icon_pause
        } else {
          context.icon_play
        },
        szTip: [0; 260],
        dwFlags: THBF_ENABLED,
        ..Default::default()
      },
      THUMBBUTTON {
        dwMask: THB_ICON | THB_TOOLTIP | THB_FLAGS,
        iId: BTN_NEXT,
        hIcon: if state.has_track {
          context.icon_next
        } else {
          context.icon_next_disabled
        },
        szTip: [0; 260],
        dwFlags: nav_flags,
        ..Default::default()
      },
    ];

    set_wide_string(&mut buttons[0].szTip, "Previous");
    set_wide_string(&mut buttons[1].szTip, if state.is_playing { "Pause" } else { "Play" });
    set_wide_string(&mut buttons[2].szTip, "Next");

    buttons
  }

  unsafe fn initialize_taskbar(
    hwnd: HWND,
    context: &TaskbarContext,
    state: &TaskbarState,
  ) -> windows::core::Result<ITaskbarList3> {
    let taskbar: ITaskbarList3 =
      unsafe { CoCreateInstance(&TaskbarList, None, CLSCTX_INPROC_SERVER)? };
    unsafe { taskbar.HrInit()? };

    let buttons = build_buttons(context, state);
    unsafe { taskbar.ThumbBarAddButtons(hwnd, &buttons)? };
    Ok(taskbar)
  }

  unsafe fn apply_taskbar_state(
    hwnd: HWND,
    context: &mut TaskbarContext,
    state: &TaskbarState,
    force: bool,
  ) {
    let Some(ref taskbar) = context.taskbar else {
      return;
    };
    if !context.buttons_added {
      return;
    }

    let buttons_changed = force
      || context.applied_playing != Some(state.is_playing)
      || context.applied_has_track != Some(state.has_track);

    if buttons_changed {
      let buttons = build_buttons(context, state);
      let _ = unsafe { taskbar.ThumbBarUpdateButtons(hwnd, &buttons) };
      context.applied_playing = Some(state.is_playing);
      context.applied_has_track = Some(state.has_track);
    }

    let next_tooltip = format_thumbnail_tooltip(state);
    if force || next_tooltip != context.applied_tooltip {
      let wide_tip = wide_string(&next_tooltip);
      let _ = unsafe { taskbar.SetThumbnailTooltip(hwnd, PCWSTR(wide_tip.as_ptr())) };
      context.applied_tooltip = next_tooltip;
    }

    if state.has_track && state.duration > 0.0 && state.duration.is_finite() {
      let clamped_time = state.current_time.clamp(0.0, state.duration);
      let completed = (clamped_time * 1000.0).round() as u64;
      let total = (state.duration * 1000.0).round().max(1.0) as u64;
      let flag = if state.is_playing {
        TBPF_NORMAL
      } else {
        TBPF_PAUSED
      };
      let _ = unsafe { taskbar.SetProgressState(hwnd, flag) };
      let _ = unsafe { taskbar.SetProgressValue(hwnd, completed, total) };
    } else {
      let _ = unsafe { taskbar.SetProgressState(hwnd, TBPF_NOPROGRESS) };
    }
  }

  fn format_thumbnail_tooltip(state: &TaskbarState) -> String {
    if state.title.is_empty() {
      return "BetterYTM".to_string();
    }
    let raw = if state.artist.is_empty() {
      format!("BetterYTM — {}", state.title)
    } else {
      format!("{} — {}", state.title, state.artist)
    };
    raw.chars().take(240).collect()
  }

  fn resolve_icon_path(app: &AppHandle, relative_path: &str) -> Result<PathBuf, String> {
    if let Ok(resolved) = app.path().resolve(relative_path, BaseDirectory::Resource) {
      if resolved.exists() {
        return Ok(resolved);
      }
    }
    let manifest_fallback = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(relative_path);
    if manifest_fallback.exists() {
      return Ok(manifest_fallback);
    }
    Err(format!("Taskbar icon not found: {relative_path}"))
  }

  fn load_hicon(app: &AppHandle, relative_path: &str) -> Result<HICON, String> {
    let resolved = resolve_icon_path(app, relative_path)?;
    let wide = wide_string(&resolved.to_string_lossy());
    let handle = unsafe {
      LoadImageW(
        None,
        PCWSTR(wide.as_ptr()),
        IMAGE_ICON,
        0,
        0,
        LR_LOADFROMFILE | LR_DEFAULTSIZE,
      )
    }
    .map_err(|error| format!("Failed to load icon '{relative_path}': {error}"))?;
    Ok(HICON(handle.0))
  }

  fn wide_string(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(std::iter::once(0)).collect()
  }

  fn set_wide_string(buffer: &mut [u16; 260], text: &str) {
    let mut count = 0;
    for (index, code_unit) in text.encode_utf16().enumerate().take(259) {
      buffer[index] = code_unit;
      count = index + 1;
    }
    if count < 260 {
      buffer[count] = 0;
    }
  }
}

#[cfg(not(target_os = "windows"))]
mod platform {
  use super::TaskbarState;
  use tauri::{AppHandle, WebviewWindow};

  pub fn attach_taskbar_controls(_app: &AppHandle, _window: &WebviewWindow) -> Result<(), String> {
    Ok(())
  }

  pub fn update_taskbar_state(_window: &WebviewWindow, _next_state: TaskbarState) {}
}

pub use platform::{attach_taskbar_controls, update_taskbar_state};
