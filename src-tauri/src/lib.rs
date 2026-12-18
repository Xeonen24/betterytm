mod state;
mod taskbar;

use state::{AppSnapshot, AppState, InnertubeReport, PlayerState, WidgetMode, YtmControlAction};
use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{
  AppHandle, Emitter, Listener, LogicalSize, Manager, Size, State, WebviewUrl, WebviewWindow,
  WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Shortcut, ShortcutState};
use tauri_plugin_positioner::{Position, WindowExt};

const YTM_WINDOW_LABEL: &str = "ytm";
const MAIN_WINDOW_LABEL: &str = "main";
const WIDGET_WINDOW_LABEL: &str = "widget";
const CHROME_USER_AGENT: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

fn eval_ytm_action(app: &AppHandle, action: &YtmControlAction) -> Result<(), String> {
  let ytm_window = app
    .get_webview_window(YTM_WINDOW_LABEL)
    .ok_or_else(|| "YTM engine window not found".to_string())?;
  let serialized =
    serde_json::to_string(action).map_err(|error| format!("Serialization error: {error}"))?;
  let script = format!("window.__BETTERYTM_CONTROL__ && window.__BETTERYTM_CONTROL__({serialized});");
  ytm_window
    .eval(&script)
    .map_err(|error| format!("Failed to execute control in ytm window: {error}"))
}

fn dispatch_simple_ytm_action(app: &AppHandle, action_type: &str) {
  let action = YtmControlAction {
    action_type: action_type.to_string(),
    seconds: None,
    volume: None,
    video_id: None,
    playlist_id: None,
    params: None,
    index: None,
    query: None,
    browse_id: None,
    request_tag: None,
  };
  if let Err(error) = eval_ytm_action(app, &action) {
    log::warn!("Failed to dispatch {action_type}: {error}");
  }
}

fn position_widget_window(widget_window: &WebviewWindow, mode: &WidgetMode) {
  let target_size = match mode {
    WidgetMode::Tray => Size::Logical(LogicalSize::new(384.0, 176.0)),
    WidgetMode::Pill => Size::Logical(LogicalSize::new(364.0, 96.0)),
  };
  let _ = widget_window.set_size(target_size);

  match mode {
    WidgetMode::Tray => {
      if widget_window
        .move_window_constrained(Position::TrayCenter)
        .is_err()
      {
        let _ = widget_window.move_window_constrained(Position::BottomRight);
      }
    }
    WidgetMode::Pill => {
      let _ = widget_window.move_window_constrained(Position::BottomRight);
    }
  }
}

fn set_widget_visibility(app: &AppHandle, visible: bool, mode: WidgetMode) -> Result<bool, String> {
  let widget_window = app
    .get_webview_window(WIDGET_WINDOW_LABEL)
    .ok_or_else(|| "Widget window not found".to_string())?;

  if let Some(state_handle) = app.try_state::<Mutex<AppState>>() {
    if let Ok(mut guard) = state_handle.lock() {
      guard.widget_mode = mode.clone();
      guard.widget_visible = visible;
    }
  }

  let _ = app.emit_to(WIDGET_WINDOW_LABEL, "widget-mode", &mode);
  let _ = app.emit_to(MAIN_WINDOW_LABEL, "widget-mode", &mode);
  let _ = app.emit_to(MAIN_WINDOW_LABEL, "widget-visibility", visible);

  if visible {
    position_widget_window(&widget_window, &mode);
    widget_window
      .show()
      .map_err(|error| format!("Failed to show widget window: {error}"))?;
    let _ = widget_window.set_focus();
  } else {
    widget_window
      .hide()
      .map_err(|error| format!("Failed to hide widget window: {error}"))?;
  }

  Ok(visible)
}

#[tauri::command]
fn ytm_report_state(
  app: AppHandle,
  app_state: State<'_, Mutex<AppState>>,
  state: PlayerState,
) -> Result<(), String> {
  let playback_changed = {
    let mut guard = app_state
      .lock()
      .map_err(|error| format!("State lock error: {error}"))?;
    let changed = guard.last_taskbar_playing != Some(state.is_playing);
    guard.last_taskbar_playing = Some(state.is_playing);
    guard.player_state = state.clone();
    changed
  };

  if playback_changed {
    if let Some(main_window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
      taskbar::update_taskbar_playback_state(&main_window, state.is_playing);
    }
  }

  app
    .emit_to(MAIN_WINDOW_LABEL, "ytm-state", &state)
    .map_err(|error| format!("Failed to emit ytm-state to main: {error}"))?;
  let _ = app.emit_to(WIDGET_WINDOW_LABEL, "ytm-state", &state);
  Ok(())
}

#[tauri::command]
fn ytm_report_innertube(
  app: AppHandle,
  app_state: State<'_, Mutex<AppState>>,
  report: InnertubeReport,
) -> Result<(), String> {
  {
    let mut guard = app_state
      .lock()
      .map_err(|error| format!("State lock error: {error}"))?;
    guard
      .innertube_cache
      .insert(report.request_tag.clone(), report.clone());
  }
  app
    .emit_to(MAIN_WINDOW_LABEL, "ytm-innertube", report)
    .map_err(|error| format!("Failed to emit ytm-innertube: {error}"))?;
  Ok(())
}

#[tauri::command]
fn ytm_control(app: AppHandle, action: YtmControlAction) -> Result<(), String> {
  eval_ytm_action(&app, &action)
}

#[tauri::command]
fn ytm_toggle_window(
  app: AppHandle,
  app_state: State<'_, Mutex<AppState>>,
  visible: Option<bool>,
) -> Result<bool, String> {
  let ytm_window = app
    .get_webview_window(YTM_WINDOW_LABEL)
    .ok_or_else(|| "YTM engine window not found".to_string())?;
  let currently_visible = ytm_window
    .is_visible()
    .map_err(|error| format!("Failed to read visibility: {error}"))?;
  let next_visible = visible.unwrap_or(!currently_visible);

  if next_visible {
    ytm_window
      .show()
      .map_err(|error| format!("Failed to show ytm window: {error}"))?;
    let _ = ytm_window.set_focus();
  } else {
    ytm_window
      .hide()
      .map_err(|error| format!("Failed to hide ytm window: {error}"))?;
  }

  {
    let mut guard = app_state
      .lock()
      .map_err(|error| format!("State lock error: {error}"))?;
    guard.ytm_window_visible = next_visible;
  }

  let _ = app.emit_to(MAIN_WINDOW_LABEL, "ytm-window-visibility", next_visible);
  Ok(next_visible)
}

#[tauri::command]
fn ytm_get_state(app_state: State<'_, Mutex<AppState>>) -> Result<AppSnapshot, String> {
  let guard = app_state
    .lock()
    .map_err(|error| format!("State lock error: {error}"))?;
  Ok(AppSnapshot {
    player_state: guard.player_state.clone(),
    innertube_cache: guard.innertube_cache.clone(),
    ytm_window_visible: guard.ytm_window_visible,
    widget_mode: guard.widget_mode.clone(),
    widget_visible: guard.widget_visible,
  })
}

#[tauri::command]
fn ytm_navigate(app: AppHandle, url: String) -> Result<(), String> {
  if !url.starts_with("https://music.youtube.com") && !url.starts_with("https://accounts.google.com") {
    return Err("Navigation restricted to YouTube Music and Google Auth".to_string());
  }
  let ytm_window = app
    .get_webview_window(YTM_WINDOW_LABEL)
    .ok_or_else(|| "YTM engine window not found".to_string())?;
  let parsed: tauri::Url = url
    .parse()
    .map_err(|error| format!("Invalid URL: {error}"))?;
  ytm_window
    .navigate(parsed)
    .map_err(|error| format!("Failed to navigate ytm window: {error}"))
}

#[tauri::command]
fn widget_toggle_mode(
  app: AppHandle,
  app_state: State<'_, Mutex<AppState>>,
  mode: Option<WidgetMode>,
  visible: Option<bool>,
) -> Result<bool, String> {
  let (current_visible, current_mode) = {
    let guard = app_state
      .lock()
      .map_err(|error| format!("State lock error: {error}"))?;
    (guard.widget_visible, guard.widget_mode.clone())
  };

  let target_mode = mode.unwrap_or(current_mode.clone());
  let target_visible = match visible {
    Some(explicit) => explicit,
    None => {
      if current_visible && target_mode == current_mode {
        false
      } else {
        true
      }
    }
  };

  set_widget_visibility(&app, target_visible, target_mode)
}

#[tauri::command]
fn widget_hide(app: AppHandle) -> Result<(), String> {
  let current_mode = app
    .try_state::<Mutex<AppState>>()
    .and_then(|state| state.lock().ok().map(|guard| guard.widget_mode.clone()))
    .unwrap_or_default();
  set_widget_visibility(&app, false, current_mode)?;
  Ok(())
}

#[tauri::command]
fn main_show(app: AppHandle) -> Result<(), String> {
  let main_window = app
    .get_webview_window(MAIN_WINDOW_LABEL)
    .ok_or_else(|| "Main window not found".to_string())?;
  let _ = main_window.unminimize();
  main_window
    .show()
    .map_err(|error| format!("Failed to show main window: {error}"))?;
  main_window
    .set_focus()
    .map_err(|error| format!("Failed to focus main window: {error}"))?;
  Ok(())
}

fn spawn_ytm_window(app: &AppHandle) -> tauri::Result<()> {
  let data_dir = app.path().app_local_data_dir()?.join("ytm-profile");
  let _ = std::fs::create_dir_all(&data_dir);
  let ytm_url: tauri::Url = "https://music.youtube.com"
    .parse()
    .expect("valid static YouTube Music URL");

  let ytm_window = WebviewWindowBuilder::new(app, YTM_WINDOW_LABEL, WebviewUrl::External(ytm_url))
    .title("BetterYTM — YouTube Music Engine & Sign-In")
    .inner_size(1100.0, 760.0)
    .visible(false)
    .user_agent(CHROME_USER_AGENT)
    .data_directory(data_dir)
    .initialization_script(include_str!("ytm_bridge.js"))
    .build()?;

  let app_handle = app.clone();
  ytm_window.on_window_event(move |event| {
    if let WindowEvent::CloseRequested { api, .. } = event {
      api.prevent_close();
      if let Some(window) = app_handle.get_webview_window(YTM_WINDOW_LABEL) {
        let _ = window.hide();
      }
      if let Some(state_handle) = app_handle.try_state::<Mutex<AppState>>() {
        if let Ok(mut guard) = state_handle.lock() {
          guard.ytm_window_visible = false;
        }
      }
      let _ = app_handle.emit_to(MAIN_WINDOW_LABEL, "ytm-window-visibility", false);
    }
  });

  Ok(())
}

fn configure_widget_window(app: &AppHandle) {
  let Some(widget_window) = app.get_webview_window(WIDGET_WINDOW_LABEL) else {
    return;
  };
  let app_handle = app.clone();
  widget_window.on_window_event(move |event| {
    if let WindowEvent::Focused(false) = event {
      let should_auto_hide = app_handle
        .try_state::<Mutex<AppState>>()
        .and_then(|state| {
          state
            .lock()
            .ok()
            .map(|guard| guard.widget_visible && guard.widget_mode == WidgetMode::Tray)
        })
        .unwrap_or(false);

      if should_auto_hide {
        let _ = set_widget_visibility(&app_handle, false, WidgetMode::Tray);
      }
    }
  });
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
  let show_main_item = MenuItem::with_id(app, "show-main", "Show BetterYTM", true, None::<&str>)?;
  let toggle_pill_item =
    MenuItem::with_id(app, "toggle-pill", "Toggle Floating Pill", true, None::<&str>)?;
  let play_pause_item =
    MenuItem::with_id(app, "play-pause", "Play / Pause", true, None::<&str>)?;
  let next_item = MenuItem::with_id(app, "next-track", "Next Track", true, None::<&str>)?;
  let previous_item =
    MenuItem::with_id(app, "prev-track", "Previous Track", true, None::<&str>)?;
  let quit_item = MenuItem::with_id(app, "quit", "Quit BetterYTM", true, None::<&str>)?;

  let tray_menu = Menu::with_items(
    app,
    &[
      &show_main_item,
      &toggle_pill_item,
      &play_pause_item,
      &next_item,
      &previous_item,
      &quit_item,
    ],
  )?;

  let mut builder = TrayIconBuilder::with_id("betterytm-tray")
    .tooltip("BetterYTM")
    .menu(&tray_menu)
    .show_menu_on_left_click(false)
    .on_menu_event(|app_handle, event| match event.id().as_ref() {
      "show-main" => {
        if let Some(main_window) = app_handle.get_webview_window(MAIN_WINDOW_LABEL) {
          let _ = main_window.unminimize();
          let _ = main_window.show();
          let _ = main_window.set_focus();
        }
      }
      "toggle-pill" => {
        let (is_visible, is_pill) = app_handle
          .try_state::<Mutex<AppState>>()
          .and_then(|state| {
            state
              .lock()
              .ok()
              .map(|guard| (guard.widget_visible, guard.widget_mode == WidgetMode::Pill))
          })
          .unwrap_or((false, false));
        let next_visible = !(is_visible && is_pill);
        let _ = set_widget_visibility(app_handle, next_visible, WidgetMode::Pill);
      }
      "play-pause" => dispatch_simple_ytm_action(app_handle, "playPause"),
      "next-track" => dispatch_simple_ytm_action(app_handle, "next"),
      "prev-track" => dispatch_simple_ytm_action(app_handle, "previous"),
      "quit" => app_handle.exit(0),
      _ => {}
    })
    .on_tray_icon_event(|tray, event| {
      let app_handle = tray.app_handle();
      tauri_plugin_positioner::on_tray_event(app_handle, &event);

      if let TrayIconEvent::Click {
        button: MouseButton::Left,
        button_state: MouseButtonState::Up,
        ..
      } = event
      {
        let (is_visible, current_mode) = app_handle
          .try_state::<Mutex<AppState>>()
          .and_then(|state| {
            state
              .lock()
              .ok()
              .map(|guard| (guard.widget_visible, guard.widget_mode.clone()))
          })
          .unwrap_or((false, WidgetMode::Tray));

        let next_visible = !(is_visible && current_mode == WidgetMode::Tray);
        let _ = set_widget_visibility(app_handle, next_visible, WidgetMode::Tray);
      }
    });

  if let Some(default_icon) = app.default_window_icon().cloned() {
    builder = builder.icon(default_icon);
  }

  builder.build(app)?;
  Ok(())
}

fn setup_global_media_keys(app: &AppHandle) {
  let shortcuts = [
    Shortcut::new(None, Code::MediaPlayPause),
    Shortcut::new(None, Code::MediaTrackNext),
    Shortcut::new(None, Code::MediaTrackPrevious),
  ];

  for shortcut in shortcuts {
    if let Err(error) = app.global_shortcut().register(shortcut) {
      log::warn!("Global media shortcut registration failed for {shortcut:?}: {error}");
    }
  }
}

fn setup_taskbar_listeners(app: &AppHandle) {
  let prev_app = app.clone();
  app.listen("media-prev", move |_| {
    dispatch_simple_ytm_action(&prev_app, "previous");
  });

  let toggle_app = app.clone();
  app.listen("media-toggle", move |_| {
    dispatch_simple_ytm_action(&toggle_app, "playPause");
  });

  let next_app = app.clone();
  app.listen("media-next", move |_| {
    dispatch_simple_ytm_action(&next_app, "next");
  });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let play_pause_shortcut = Shortcut::new(None, Code::MediaPlayPause);
  let next_shortcut = Shortcut::new(None, Code::MediaTrackNext);
  let prev_shortcut = Shortcut::new(None, Code::MediaTrackPrevious);

  tauri::Builder::default()
    .plugin(tauri_plugin_positioner::init())
    .plugin(
      tauri_plugin_global_shortcut::Builder::new()
        .with_handler(move |app, shortcut, event| {
          if event.state() != ShortcutState::Pressed {
            return;
          }
          if *shortcut == play_pause_shortcut {
            dispatch_simple_ytm_action(app, "playPause");
          } else if *shortcut == next_shortcut {
            dispatch_simple_ytm_action(app, "next");
          } else if *shortcut == prev_shortcut {
            dispatch_simple_ytm_action(app, "previous");
          }
        })
        .build(),
    )
    .manage(Mutex::new(AppState::default()))
    .invoke_handler(tauri::generate_handler![
      ytm_report_state,
      ytm_report_innertube,
      ytm_control,
      ytm_toggle_window,
      ytm_get_state,
      ytm_navigate,
      widget_toggle_mode,
      widget_hide,
      main_show,
    ])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }

      spawn_ytm_window(app.handle())?;
      configure_widget_window(app.handle());
      setup_tray(app.handle())?;
      setup_global_media_keys(app.handle());
      setup_taskbar_listeners(app.handle());

      if let Some(main_window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        if let Err(error) = taskbar::attach_taskbar_controls(app.handle(), &main_window) {
          log::warn!("Taskbar hover attach failed: {error}");
        }
        let app_handle = app.handle().clone();
        main_window.on_window_event(move |event| {
          if let WindowEvent::Destroyed = event {
            app_handle.exit(0);
          }
        });
      }

      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
