mod discord_presence;
mod lockscreen;
mod media_keys;
mod state;
mod taskbar;
mod taskbar_dock;
mod webview_memory;

use media_keys::AudioIsolationStatus;
use state::{AppSnapshot, AppState, InnertubeReport, PlayerState, WidgetMode, YtmControlAction};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use std::thread;
use std::time::Duration;
use taskbar::TaskbarState;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{
  AppHandle, Emitter, Listener, LogicalSize, Manager, Size, State, WebviewUrl, WebviewWindow,
  WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_global_shortcut::ShortcutState;
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_positioner::{Position, WindowExt};

const YTM_WINDOW_LABEL: &str = "ytm";
const MAIN_WINDOW_LABEL: &str = "main";
const WIDGET_WINDOW_LABEL: &str = "widget";
const TASKBAR_BAR_WINDOW_LABEL: &str = "taskbar-bar";
const CHROME_USER_AGENT: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

static HOVER_GEN: AtomicU64 = AtomicU64::new(0);
static HOVER_PINNED: AtomicBool = AtomicBool::new(false);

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
    continuation: None,
    request_tag: None,
    title: None,
    description: None,
    privacy_status: None,
    set_video_id: None,
    before_set_video_id: None,
    channel_id: None,
    rate: None,
  };
  if let Err(error) = eval_ytm_action(app, &action) {
    log::warn!("Failed to dispatch {action_type}: {error}");
  }
}

fn position_widget_window(widget_window: &WebviewWindow, mode: &WidgetMode) {
  if *mode == WidgetMode::Flyout {
    if taskbar_dock::position_flyout_above_bar(widget_window) {
      return;
    }
  }

  let target_size = match mode {
    WidgetMode::Tray => Size::Logical(LogicalSize::new(384.0, 176.0)),
    WidgetMode::Flyout => Size::Logical(LogicalSize::new(388.0, 330.0)),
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
    WidgetMode::Flyout => {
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
  let _ = app.emit_to(WIDGET_WINDOW_LABEL, "widget-visibility", visible);

  webview_memory::set_low_memory(&widget_window, !visible);
  if visible {
    if mode == WidgetMode::Flyout {
      if !taskbar_dock::position_flyout_above_bar(&widget_window) {
        position_widget_window(&widget_window, &mode);
        let _ = widget_window.show();
      }
    } else {
      position_widget_window(&widget_window, &mode);
      widget_window
        .show()
        .map_err(|error| format!("Failed to show widget window: {error}"))?;
      let _ = widget_window.set_focus();
    }
  } else {
    taskbar_dock::hide_window_no_activate(&widget_window);
    let _ = widget_window.hide();
  }

  Ok(visible)
}

fn format_tray_tooltip(state: &PlayerState) -> String {
  if state.title.is_empty() {
    return "BetterYTM".to_string();
  }
  let prefix = if state.is_playing { "Playing" } else { "Paused" };
  let summary = if state.artist.is_empty() {
    format!("BetterYTM — {prefix}: {}", state.title)
  } else {
    format!("BetterYTM — {prefix}: {} • {}", state.title, state.artist)
  };
  summary.chars().take(120).collect()
}

fn is_main_window_out_of_view(app: &AppHandle) -> bool {
  app
    .get_webview_window(MAIN_WINDOW_LABEL)
    .map(|window| {
      window.is_minimized().unwrap_or(false) || !window.is_visible().unwrap_or(true)
    })
    .unwrap_or(false)
}

fn show_track_toast(app: &AppHandle, state: &PlayerState) {
  if let Err(error) = app
    .notification()
    .builder()
    .title(&state.title)
    .body(&state.artist)
    .show()
  {
    log::warn!("Failed to show track notification: {error}");
  }
}

#[tauri::command]
fn ytm_report_state(
  webview: WebviewWindow,
  app: AppHandle,
  app_state: State<'_, Mutex<AppState>>,
  state: PlayerState,
) -> Result<(), String> {
  if webview.label() != YTM_WINDOW_LABEL {
    return Err("State updates are locked to the YTM engine webview".to_string());
  }
  let next_tooltip = format_tray_tooltip(&state);
  let (tooltip_changed, should_auto_hide_signin, is_new_toast_track) = {
    let mut guard = app_state
      .lock()
      .map_err(|error| format!("State lock error: {error}"))?;
    let was_signed_in = guard.player_state.is_signed_in;
    let auto_hide = !was_signed_in && state.is_signed_in && guard.ytm_window_visible;
    let changed = guard.last_tray_tooltip != next_tooltip;
    if changed {
      guard.last_tray_tooltip = next_tooltip.clone();
    }
    if auto_hide {
      guard.ytm_window_visible = false;
    }
    guard.player_state = state.clone();
    // Only a playing track counts as seen, so a track that loads paused still notifies
    let mut is_new_toast_track = false;
    if state.is_playing && !state.title.is_empty() {
      let toast_key = format!("{}|{}", state.title, state.artist);
      if guard.last_toast_key != toast_key {
        guard.last_toast_key = toast_key;
        is_new_toast_track = guard.track_toasts;
      }
    }
    (changed, auto_hide, is_new_toast_track)
  };

  if is_new_toast_track && is_main_window_out_of_view(&app) {
    show_track_toast(&app, &state);
  }

  if should_auto_hide_signin {
    if let Some(ytm_window) = app.get_webview_window(YTM_WINDOW_LABEL) {
      let _ = ytm_window.hide();
      webview_memory::set_low_memory(&ytm_window, true);
    }
    let _ = app.emit_to(MAIN_WINDOW_LABEL, "ytm-window-visibility", false);
  }

  if tooltip_changed {
    if let Some(tray) = app.tray_by_id("betterytm-tray") {
      let _ = tray.set_tooltip(Some(next_tooltip.as_str()));
    }
  }

  if let Some(main_window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
    let has_track = !state.title.is_empty() || !state.video_id.is_empty();
    taskbar::update_taskbar_state(
      &main_window,
      TaskbarState {
        is_playing: state.is_playing,
        has_track,
        title: state.title.clone(),
        artist: state.artist.clone(),
        current_time: state.current_time,
        duration: state.duration,
      },
    );
  }

  lockscreen::publish_player_state(&state);
  discord_presence::update(&state);

  app
    .emit_to(MAIN_WINDOW_LABEL, "ytm-state", &state)
    .map_err(|error| format!("Failed to emit ytm-state to main: {error}"))?;
  let _ = app.emit_to(WIDGET_WINDOW_LABEL, "ytm-state", &state);
  let _ = app.emit_to(TASKBAR_BAR_WINDOW_LABEL, "ytm-state", &state);
  Ok(())
}

#[tauri::command]
fn ytm_report_innertube(
  webview: WebviewWindow,
  app: AppHandle,
  app_state: State<'_, Mutex<AppState>>,
  report: InnertubeReport,
) -> Result<(), String> {
  if webview.label() != YTM_WINDOW_LABEL {
    return Err("Innertube payloads are locked to the YTM engine webview".to_string());
  }
  let skip_cache = matches!(
    report.request_tag.as_str(),
    "search-suggestions"
      | "home-more"
      | "playlist-create"
      | "playlist-edit"
      | "playlist-delete"
      | "song-like"
      | "subscribe"
      | "library-save"
  );
  if report.endpoint == "next" {
    let _ = app.emit_to(WIDGET_WINDOW_LABEL, "ytm-innertube", &report);
  }
  let emit_result = app.emit_to(MAIN_WINDOW_LABEL, "ytm-innertube", &report);
  if report.error.is_none() && !skip_cache {
    let is_next_continuation = report.request_tag == "next"
      && report
        .payload
        .get("continuationContents")
        .and_then(|value| value.get("playlistPanelContinuation"))
        .is_some();
    if !is_next_continuation {
      let mut guard = app_state
        .lock()
        .map_err(|error| format!("State lock error: {error}"))?;
      guard
        .innertube_cache
        .insert(report.request_tag.clone(), report);
    }
  }
  emit_result.map_err(|error| format!("Failed to emit ytm-innertube: {error}"))
}

#[tauri::command]
fn ytm_control(app: AppHandle, action: YtmControlAction) -> Result<(), String> {
  eval_ytm_action(&app, &action)
}

fn ensure_ytm_on_music_home(ytm_window: &WebviewWindow) {
  let on_music = ytm_window
    .url()
    .map(|url| url.host_str() == Some("music.youtube.com"))
    .unwrap_or(false);
  if !on_music {
    if let Ok(music_url) = "https://music.youtube.com".parse::<tauri::Url>() {
      let _ = ytm_window.navigate(music_url);
    }
  }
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

  webview_memory::set_low_memory(&ytm_window, !next_visible);
  if next_visible {
    let _ = ytm_window.set_size(Size::Logical(LogicalSize::new(520.0, 680.0)));
    let _ = ytm_window.center();
    ytm_window
      .show()
      .map_err(|error| format!("Failed to show ytm window: {error}"))?;
    let _ = ytm_window.set_focus();
  } else {
    ytm_window
      .hide()
      .map_err(|error| format!("Failed to hide ytm window: {error}"))?;
    ensure_ytm_on_music_home(&ytm_window);
    let _ = ytm_window.set_size(Size::Logical(LogicalSize::new(1100.0, 760.0)));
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
    taskbar_bar_enabled: taskbar_dock::is_dock_enabled(),
    audio_isolation: guard.audio_isolation.clone(),
  })
}

#[tauri::command]
fn ytm_navigate(app: AppHandle, url: String) -> Result<(), String> {
  let parsed: tauri::Url = url
    .parse()
    .map_err(|error| format!("Invalid URL: {error}"))?;
  let is_allowed_host = matches!(
    parsed.host_str(),
    Some("music.youtube.com" | "accounts.google.com")
  );
  if parsed.scheme() != "https" || !is_allowed_host {
    return Err("Navigation restricted to YouTube Music and Google Auth".to_string());
  }
  let ytm_window = app
    .get_webview_window(YTM_WINDOW_LABEL)
    .ok_or_else(|| "YTM engine window not found".to_string())?;
  ytm_window
    .navigate(parsed)
    .map_err(|error| format!("Failed to navigate ytm window: {error}"))
}

#[tauri::command]
fn open_in_browser(url: String) -> Result<(), String> {
  let parsed: tauri::Url = url
    .parse()
    .map_err(|error| format!("Invalid URL: {error}"))?;
  if parsed.scheme() != "https" || parsed.host_str() != Some("music.youtube.com") {
    return Err("Only YouTube Music links can be opened in the browser".to_string());
  }
  tauri_plugin_opener::open_url(parsed.as_str(), None::<&str>)
    .map_err(|error| format!("Failed to open the browser: {error}"))
}

#[tauri::command]
fn app_settings_apply(
  app_state: State<'_, Mutex<AppState>>,
  close_to_tray: bool,
  track_toasts: bool,
  discord_presence: bool,
) -> Result<(), String> {
  let mut guard = app_state
    .lock()
    .map_err(|error| format!("State lock error: {error}"))?;
  guard.close_to_tray = close_to_tray;
  guard.track_toasts = track_toasts;
  discord_presence::set_enabled(discord_presence);
  Ok(())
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

fn show_main_window(app: &AppHandle) -> Result<(), String> {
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
  webview_memory::set_low_memory(&main_window, false);
  Ok(())
}

#[tauri::command]
fn main_show(app: AppHandle) -> Result<(), String> {
  show_main_window(&app)
}

#[tauri::command]
fn taskbar_hover_enter(
  app: AppHandle,
  app_state: State<'_, Mutex<AppState>>,
) -> Result<(), String> {
  HOVER_GEN.fetch_add(1, Ordering::SeqCst);

  let (is_visible, current_mode) = {
    let guard = app_state
      .lock()
      .map_err(|error| format!("State lock error: {error}"))?;
    (guard.widget_visible, guard.widget_mode.clone())
  };

  if is_visible && current_mode == WidgetMode::Flyout {
    return Ok(());
  }

  let _ = set_widget_visibility(&app, true, WidgetMode::Flyout)?;
  Ok(())
}

#[tauri::command]
fn taskbar_hover_leave(app: AppHandle) -> Result<(), String> {
  let gen_at_leave = HOVER_GEN.fetch_add(1, Ordering::SeqCst) + 1;
  thread::spawn(move || {
    thread::sleep(Duration::from_millis(280));
    if HOVER_GEN.load(Ordering::SeqCst) != gen_at_leave || HOVER_PINNED.load(Ordering::SeqCst) {
      return;
    }
    let app_handle = app.clone();
    let _ = app.run_on_main_thread(move || {
      let should_hide = app_handle
        .try_state::<Mutex<AppState>>()
        .and_then(|state| {
          state
            .lock()
            .ok()
            .map(|guard| guard.widget_visible && guard.widget_mode == WidgetMode::Flyout)
        })
        .unwrap_or(false);
      if should_hide {
        let _ = set_widget_visibility(&app_handle, false, WidgetMode::Flyout);
      }
    });
  });
  Ok(())
}

#[tauri::command]
fn taskbar_hover_pin(pinned: bool) -> Result<(), String> {
  HOVER_PINNED.store(pinned, Ordering::SeqCst);
  if pinned {
    HOVER_GEN.fetch_add(1, Ordering::SeqCst);
  }
  Ok(())
}

#[tauri::command]
fn taskbar_bar_toggle(app: AppHandle, enabled: Option<bool>) -> Result<bool, String> {
  let next = enabled.unwrap_or(!taskbar_dock::is_dock_enabled());
  let applied = taskbar_dock::set_dock_enabled(&app, next);
  if !applied {
    let is_flyout = app
      .try_state::<Mutex<AppState>>()
      .and_then(|state| {
        state
          .lock()
          .ok()
          .map(|guard| guard.widget_visible && guard.widget_mode == WidgetMode::Flyout)
      })
      .unwrap_or(false);
    if is_flyout {
      let _ = set_widget_visibility(&app, false, WidgetMode::Flyout);
    }
  }
  let _ = app.emit_to(MAIN_WINDOW_LABEL, "taskbar-bar-enabled", applied);
  Ok(applied)
}

fn update_audio_isolation_media_keys(
  app: &AppHandle,
  next_media_keys: media_keys::MediaKeysStatus,
) -> AudioIsolationStatus {
  let updated = AudioIsolationStatus {
    direct_ipc_locked: true,
    non_engine_smtc_suppressed: true,
    media_keys: next_media_keys,
  };
  if let Some(state_handle) = app.try_state::<Mutex<AppState>>() {
    if let Ok(mut guard) = state_handle.lock() {
      guard.audio_isolation = updated.clone();
    }
  }
  let _ = app.emit_to(MAIN_WINDOW_LABEL, "audio-isolation-status", &updated);
  updated
}

#[tauri::command]
fn media_keys_set_enabled(app: AppHandle, enabled: bool) -> Result<AudioIsolationStatus, String> {
  let status = if enabled {
    media_keys::register_all(&app)
  } else {
    media_keys::unregister_all(&app)
  };
  Ok(update_audio_isolation_media_keys(&app, status))
}

#[tauri::command]
fn media_keys_rebind(app: AppHandle) -> Result<AudioIsolationStatus, String> {
  let status = media_keys::rebind_all(&app);
  Ok(update_audio_isolation_media_keys(&app, status))
}

fn spawn_ytm_window(app: &AppHandle) -> tauri::Result<()> {
  let data_dir = app.path().app_local_data_dir()?.join("ytm-profile");
  let _ = std::fs::create_dir_all(&data_dir);
  let ytm_url: tauri::Url = "https://music.youtube.com"
    .parse()
    .expect("valid static YouTube Music URL");

  let ytm_window = WebviewWindowBuilder::new(app, YTM_WINDOW_LABEL, WebviewUrl::External(ytm_url))
    .title("Sign In — BetterYTM")
    .inner_size(1100.0, 760.0)
    .center()
    .visible(false)
    .focused(false)
    .skip_taskbar(true)
    .user_agent(CHROME_USER_AGENT)
    .data_directory(data_dir)
    .additional_browser_args("--renderer-process-limit=1 --disable-extensions --disable-background-networking --autoplay-policy=no-user-gesture-required --js-flags=--max-old-space-size=256")
    .initialization_script(include_str!("ytm_bridge.js"))
    .on_navigation(|url| matches!(url.scheme(), "https" | "about"))
    .on_page_load(|window, payload| {
      let host = payload.url().host_str().unwrap_or("unknown site");
      let _ = window.set_title(&format!("Sign In — {host}"));
    })
    .build()?;
  webview_memory::set_low_memory(&ytm_window, true);

  let app_handle = app.clone();
  ytm_window.on_window_event(move |event| {
    if let WindowEvent::CloseRequested { api, .. } = event {
      api.prevent_close();
      if let Some(window) = app_handle.get_webview_window(YTM_WINDOW_LABEL) {
        let _ = window.hide();
        webview_memory::set_low_memory(&window, true);
        ensure_ytm_on_music_home(&window);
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
  webview_memory::set_low_memory(&widget_window, true);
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
  let toggle_taskbar_bar_item = MenuItem::with_id(
    app,
    "toggle-taskbar-bar",
    "Toggle Taskbar Bar",
    true,
    None::<&str>,
  )?;
  let toggle_media_keys_item = MenuItem::with_id(
    app,
    "toggle-media-keys",
    "Toggle Media Key Lock",
    true,
    None::<&str>,
  )?;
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
      &toggle_taskbar_bar_item,
      &toggle_media_keys_item,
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
        if let Err(error) = show_main_window(app_handle) {
          log::warn!("{error}");
        }
      }
      "toggle-taskbar-bar" => {
        let next = !taskbar_dock::is_dock_enabled();
        let applied = taskbar_dock::set_dock_enabled(app_handle, next);
        let _ = app_handle.emit_to(MAIN_WINDOW_LABEL, "taskbar-bar-enabled", applied);
      }
      "toggle-media-keys" => {
        let currently_enabled = app_handle
          .try_state::<Mutex<AppState>>()
          .and_then(|state| state.lock().ok().map(|guard| guard.audio_isolation.media_keys.enabled))
          .unwrap_or(true);
        let status = if currently_enabled {
          media_keys::unregister_all(app_handle)
        } else {
          media_keys::register_all(app_handle)
        };
        let _ = update_audio_isolation_media_keys(app_handle, status);
      }
      "play-pause" => dispatch_simple_ytm_action(app_handle, "playPause"),
      "next-track" => dispatch_simple_ytm_action(app_handle, "next"),
      "prev-track" => dispatch_simple_ytm_action(app_handle, "previous"),
      "quit" => {
        let _ = media_keys::unregister_all(app_handle);
        lockscreen::publish_offline_state();
        app_handle.exit(0);
      }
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
  let status = media_keys::register_all(app);
  let _ = update_audio_isolation_media_keys(app, status);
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
  let play_pause_shortcut = media_keys::play_pause_shortcut();
  let next_shortcut = media_keys::next_shortcut();
  let prev_shortcut = media_keys::previous_shortcut();
  let stop_shortcut = media_keys::stop_shortcut();

  tauri::Builder::default()
    .plugin(tauri_plugin_single_instance::init(|app, _arguments, _directory| {
      let _ = main_show(app.clone());
    }))
    .plugin(tauri_plugin_positioner::init())
    .plugin(tauri_plugin_notification::init())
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
          } else if *shortcut == stop_shortcut {
            dispatch_simple_ytm_action(app, "pause");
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
      taskbar_hover_enter,
      taskbar_hover_leave,
      taskbar_hover_pin,
      taskbar_bar_toggle,
      media_keys_set_enabled,
      media_keys_rebind,
      open_in_browser,
      app_settings_apply,
    ])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }

      discord_presence::start();
      spawn_ytm_window(app.handle())?;
      configure_widget_window(app.handle());
      if let Some(main_window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        let app_for_main = app.handle().clone();
        let is_low_memory = AtomicBool::new(false);
        main_window.on_window_event(move |event| {
          if matches!(event, WindowEvent::Resized(_)) {
            if let Some(window) = app_for_main.get_webview_window(MAIN_WINDOW_LABEL) {
              let is_minimized = window.is_minimized().unwrap_or(false);
              if is_low_memory.swap(is_minimized, Ordering::Relaxed) != is_minimized {
                webview_memory::set_low_memory(&window, is_minimized);
              }
            }
          }
          if let WindowEvent::CloseRequested { api, .. } = event {
            let close_to_tray = app_for_main
              .try_state::<Mutex<AppState>>()
              .and_then(|state| state.lock().ok().map(|guard| guard.close_to_tray))
              .unwrap_or(false);
            if close_to_tray {
              api.prevent_close();
              if let Some(window) = app_for_main.get_webview_window(MAIN_WINDOW_LABEL) {
                let _ = window.hide();
                webview_memory::set_low_memory(&window, true);
              }
              return;
            }
          }
          if matches!(event, WindowEvent::CloseRequested { .. } | WindowEvent::Destroyed) {
            if let Some(ytm_window) = app_for_main.get_webview_window(YTM_WINDOW_LABEL) {
              let _ = ytm_window.hide();
            }
          }
        });
      }
      if let Some(bar_window) = app.get_webview_window(TASKBAR_BAR_WINDOW_LABEL) {
        taskbar_dock::configure_overlay_styles(&bar_window, true);
      }
      taskbar_dock::start_dock_sync_loop(app.handle().clone());
      setup_tray(app.handle())?;
      setup_global_media_keys(app.handle());
      setup_taskbar_listeners(app.handle());
      lockscreen::publish_player_state(&PlayerState::default());
      lockscreen::start_command_listener(app.handle().clone(), |app_handle, action| match action {
        "playPause" | "next" | "previous" | "like" => {
          dispatch_simple_ytm_action(app_handle, action);
        }
        "showMain" => {
          if let Err(error) = show_main_window(app_handle) {
            log::warn!("{error}");
          }
        }
        _ => {}
      });

      if let Some(main_window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        if let Err(error) = taskbar::attach_taskbar_controls(app.handle(), &main_window) {
          log::warn!("Taskbar hover attach failed: {error}");
        }
        let app_handle = app.handle().clone();
        main_window.on_window_event(move |event| {
          if let WindowEvent::Destroyed = event {
            let _ = media_keys::unregister_all(&app_handle);
            lockscreen::publish_offline_state();
            app_handle.exit(0);
          }
        });
      }

      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
