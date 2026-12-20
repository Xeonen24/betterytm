use serde::Serialize;
use tauri::AppHandle;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Shortcut};

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MediaKeysStatus {
  pub enabled: bool,
  pub play_pause: bool,
  pub next: bool,
  pub previous: bool,
  pub stop: bool,
}

impl Default for MediaKeysStatus {
  fn default() -> Self {
    Self {
      enabled: true,
      play_pause: false,
      next: false,
      previous: false,
      stop: false,
    }
  }
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AudioIsolationStatus {
  pub direct_ipc_locked: bool,
  pub non_engine_smtc_suppressed: bool,
  pub media_keys: MediaKeysStatus,
}

impl Default for AudioIsolationStatus {
  fn default() -> Self {
    Self {
      direct_ipc_locked: true,
      non_engine_smtc_suppressed: true,
      media_keys: MediaKeysStatus::default(),
    }
  }
}

pub fn play_pause_shortcut() -> Shortcut {
  Shortcut::new(None, Code::MediaPlayPause)
}

pub fn next_shortcut() -> Shortcut {
  Shortcut::new(None, Code::MediaTrackNext)
}

pub fn previous_shortcut() -> Shortcut {
  Shortcut::new(None, Code::MediaTrackPrevious)
}

pub fn stop_shortcut() -> Shortcut {
  Shortcut::new(None, Code::MediaStop)
}

fn try_register(app: &AppHandle, shortcut: Shortcut, label: &str) -> bool {
  let manager = app.global_shortcut();
  if manager.is_registered(shortcut) {
    return true;
  }
  match manager.register(shortcut) {
    Ok(()) => true,
    Err(error) => {
      log::warn!("Global media shortcut registration failed for {label}: {error}");
      false
    }
  }
}

pub fn register_all(app: &AppHandle) -> MediaKeysStatus {
  MediaKeysStatus {
    enabled: true,
    play_pause: try_register(app, play_pause_shortcut(), "MediaPlayPause"),
    next: try_register(app, next_shortcut(), "MediaTrackNext"),
    previous: try_register(app, previous_shortcut(), "MediaTrackPrevious"),
    stop: try_register(app, stop_shortcut(), "MediaStop"),
  }
}

pub fn unregister_all(app: &AppHandle) -> MediaKeysStatus {
  let manager = app.global_shortcut();
  for shortcut in [
    play_pause_shortcut(),
    next_shortcut(),
    previous_shortcut(),
    stop_shortcut(),
  ] {
    if manager.is_registered(shortcut) {
      let _ = manager.unregister(shortcut);
    }
  }
  MediaKeysStatus {
    enabled: false,
    play_pause: false,
    next: false,
    previous: false,
    stop: false,
  }
}

pub fn rebind_all(app: &AppHandle) -> MediaKeysStatus {
  let _ = unregister_all(app);
  register_all(app)
}
