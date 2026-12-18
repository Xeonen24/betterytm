#[cfg(target_os = "windows")]
mod platform {
  use std::sync::atomic::{AtomicU32, Ordering};
  use tauri::path::BaseDirectory;
  use tauri::{AppHandle, Emitter, Manager, WebviewWindow};
  use windows::core::PCWSTR;
  use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
  use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_INPROC_SERVER};
  use windows::Win32::UI::Shell::{
    DefSubclassProc, ITaskbarList3, RemoveWindowSubclass, SetWindowSubclass, TaskbarList,
    THBF_ENABLED, THBN_CLICKED, THB_FLAGS, THB_ICON, THB_TOOLTIP, THUMBBUTTON,
  };
  use windows::Win32::UI::WindowsAndMessaging::{
    DestroyIcon, LoadImageW, PostMessageW, RegisterWindowMessageW, HICON, IMAGE_ICON,
    LR_DEFAULTSIZE, LR_LOADFROMFILE, WM_COMMAND, WM_NCDESTROY, WM_USER,
  };

  const SUBCLASS_ID: usize = 4242;
  const BTN_PREV: u32 = 1001;
  const BTN_PLAY_PAUSE: u32 = 1002;
  const BTN_NEXT: u32 = 1003;
  const WM_USER_UPDATE_PLAYBACK: u32 = WM_USER + 1;

  static TASKBAR_CREATED_MSG_ID: AtomicU32 = AtomicU32::new(0);

  struct TaskbarContext {
    app: AppHandle,
    taskbar: Option<ITaskbarList3>,
    buttons_added: bool,
    icon_prev: HICON,
    icon_play: HICON,
    icon_pause: HICON,
    icon_next: HICON,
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
    let icon_play = load_hicon(app, "icons/taskbar/PLAY_THUMB.ico")?;
    let icon_pause = load_hicon(app, "icons/taskbar/PAUSE_THUMB.ico")?;
    let icon_next = load_hicon(app, "icons/taskbar/NEXT_THUMB.ico")?;

    let context = Box::new(TaskbarContext {
      app: app.clone(),
      taskbar: None,
      buttons_added: false,
      icon_prev,
      icon_play,
      icon_pause,
      icon_next,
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

  pub fn update_taskbar_playback_state(window: &WebviewWindow, is_playing: bool) {
    let Ok(raw_hwnd) = window.hwnd() else {
      return;
    };
    let hwnd = HWND(raw_hwnd.0 as _);
    let wparam = WPARAM(if is_playing { 1 } else { 0 });
    unsafe {
      let _ = PostMessageW(Some(hwnd), WM_USER_UPDATE_PLAYBACK, wparam, LPARAM(0));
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
      if let Ok(tb) = unsafe { initialize_taskbar(hwnd, context) } {
        context.taskbar = Some(tb);
        context.buttons_added = true;
      }
      return unsafe { DefSubclassProc(hwnd, msg, wparam, lparam) };
    }

    if msg == WM_USER_UPDATE_PLAYBACK {
      if let Some(ref taskbar) = context.taskbar {
        if context.buttons_added {
          let is_playing = wparam.0 != 0;
          let mut button = THUMBBUTTON {
            dwMask: THB_ICON | THB_TOOLTIP,
            iId: BTN_PLAY_PAUSE,
            hIcon: if is_playing {
              context.icon_pause
            } else {
              context.icon_play
            },
            szTip: [0; 260],
            ..Default::default()
          };
          set_wide_string(&mut button.szTip, if is_playing { "Pause" } else { "Play" });
          let _ = unsafe { taskbar.ThumbBarUpdateButtons(hwnd, &[button]) };
        }
      }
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
      let _ = unsafe { DestroyIcon(context.icon_play) };
      let _ = unsafe { DestroyIcon(context.icon_pause) };
      let _ = unsafe { DestroyIcon(context.icon_next) };
      let _ = unsafe { Box::from_raw(context) };
    }

    unsafe { DefSubclassProc(hwnd, msg, wparam, lparam) }
  }

  unsafe fn initialize_taskbar(
    hwnd: HWND,
    context: &TaskbarContext,
  ) -> windows::core::Result<ITaskbarList3> {
    let taskbar: ITaskbarList3 = unsafe { CoCreateInstance(&TaskbarList, None, CLSCTX_INPROC_SERVER)? };
    unsafe { taskbar.HrInit()? };

    let mut buttons = [
      THUMBBUTTON {
        dwMask: THB_ICON | THB_TOOLTIP | THB_FLAGS,
        iId: BTN_PREV,
        hIcon: context.icon_prev,
        szTip: [0; 260],
        dwFlags: THBF_ENABLED,
        ..Default::default()
      },
      THUMBBUTTON {
        dwMask: THB_ICON | THB_TOOLTIP | THB_FLAGS,
        iId: BTN_PLAY_PAUSE,
        hIcon: context.icon_play,
        szTip: [0; 260],
        dwFlags: THBF_ENABLED,
        ..Default::default()
      },
      THUMBBUTTON {
        dwMask: THB_ICON | THB_TOOLTIP | THB_FLAGS,
        iId: BTN_NEXT,
        hIcon: context.icon_next,
        szTip: [0; 260],
        dwFlags: THBF_ENABLED,
        ..Default::default()
      },
    ];

    set_wide_string(&mut buttons[0].szTip, "Previous");
    set_wide_string(&mut buttons[1].szTip, "Play");
    set_wide_string(&mut buttons[2].szTip, "Next");

    unsafe { taskbar.ThumbBarAddButtons(hwnd, &buttons)? };
    Ok(taskbar)
  }

  fn load_hicon(app: &AppHandle, relative_path: &str) -> Result<HICON, String> {
    let resolved = app
      .path()
      .resolve(relative_path, BaseDirectory::Resource)
      .map_err(|error| format!("Failed to resolve taskbar icon '{relative_path}': {error}"))?;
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
  use tauri::{AppHandle, WebviewWindow};

  pub fn attach_taskbar_controls(_app: &AppHandle, _window: &WebviewWindow) -> Result<(), String> {
    Ok(())
  }

  pub fn update_taskbar_playback_state(_window: &WebviewWindow, _is_playing: bool) {}
}

pub use platform::{attach_taskbar_controls, update_taskbar_playback_state};
