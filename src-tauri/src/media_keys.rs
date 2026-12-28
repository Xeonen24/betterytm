use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::str::FromStr;
use std::sync::{Mutex, OnceLock};
use tauri::AppHandle;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Shortcut};

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomHotkeyBinding {
  pub action: String,
  pub shortcut: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomHotkeyStatus {
  pub action: String,
  pub shortcut: String,
  pub registered: bool,
  pub error: Option<String>,
}

static CUSTOM_HOTKEY_MAP: OnceLock<Mutex<HashMap<Shortcut, String>>> = OnceLock::new();

fn custom_hotkey_map() -> &'static Mutex<HashMap<Shortcut, String>> {
  CUSTOM_HOTKEY_MAP.get_or_init(|| Mutex::new(HashMap::new()))
}

pub fn lookup_custom_action(shortcut: &Shortcut) -> Option<String> {
  custom_hotkey_map()
    .lock()
    .ok()
    .and_then(|guard| guard.get(shortcut).cloned())
}

pub fn apply_custom_hotkeys(
  app: &AppHandle,
  bindings: Vec<CustomHotkeyBinding>,
) -> Vec<CustomHotkeyStatus> {
  let manager = app.global_shortcut();
  let previous_shortcuts: Vec<Shortcut> = custom_hotkey_map()
    .lock()
    .map(|mut guard| guard.drain().map(|(shortcut, _)| shortcut).collect())
    .unwrap_or_default();

  for old_shortcut in previous_shortcuts {
    if manager.is_registered(old_shortcut) {
      let _ = manager.unregister(old_shortcut);
    }
  }

  let mut results = Vec::new();
  let mut next_map: HashMap<Shortcut, String> = HashMap::new();

  for binding in bindings {
    let trimmed = binding.shortcut.trim().to_string();
    if trimmed.is_empty() {
      continue;
    }
    let parsed = match Shortcut::from_str(&trimmed) {
      Ok(shortcut) => shortcut,
      Err(error) => {
        results.push(CustomHotkeyStatus {
          action: binding.action,
          shortcut: trimmed,
          registered: false,
          error: Some(format!("Invalid shortcut: {error}")),
        });
        continue;
      }
    };

    if next_map.contains_key(&parsed) {
      results.push(CustomHotkeyStatus {
        action: binding.action,
        shortcut: trimmed,
        registered: false,
        error: Some("Already assigned to another action".to_string()),
      });
      continue;
    }

    if manager.is_registered(parsed) {
      results.push(CustomHotkeyStatus {
        action: binding.action,
        shortcut: trimmed,
        registered: false,
        error: Some("Already in use by another hotkey".to_string()),
      });
      continue;
    }

    match manager.register(parsed) {
      Ok(()) => {
        next_map.insert(parsed, binding.action.clone());
        results.push(CustomHotkeyStatus {
          action: binding.action,
          shortcut: trimmed,
          registered: true,
          error: None,
        });
      }
      Err(error) => {
        results.push(CustomHotkeyStatus {
          action: binding.action,
          shortcut: trimmed,
          registered: false,
          error: Some(format!("OS rejected shortcut: {error}")),
        });
      }
    }
  }

  if let Ok(mut guard) = custom_hotkey_map().lock() {
    *guard = next_map;
  }

  results
}

pub fn unregister_custom_hotkeys(app: &AppHandle) {
  let manager = app.global_shortcut();
  let previous_shortcuts: Vec<Shortcut> = custom_hotkey_map()
    .lock()
    .map(|mut guard| guard.drain().map(|(shortcut, _)| shortcut).collect())
    .unwrap_or_default();
  for old_shortcut in previous_shortcuts {
    if manager.is_registered(old_shortcut) {
      let _ = manager.unregister(old_shortcut);
    }
  }
}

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

pub fn quick_launcher_shortcut() -> Shortcut {
  Shortcut::new(
    Some(tauri_plugin_global_shortcut::Modifiers::ALT),
    Code::Space,
  )
}

pub fn register_quick_launcher(app: &AppHandle) -> bool {
  try_register(app, quick_launcher_shortcut(), "Alt+Space")
}

pub fn unregister_quick_launcher(app: &AppHandle) {
  let manager = app.global_shortcut();
  let shortcut = quick_launcher_shortcut();
  if manager.is_registered(shortcut) {
    let _ = manager.unregister(shortcut);
  }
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
