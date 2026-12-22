use crate::state::PlayerState;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::AppHandle;

const STATE_FILE_NAME: &str = "state.json";
const STATE_TMP_NAME: &str = "state.json.tmp";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LockScreenWidgetState {
  pub is_running: bool,
  pub title: String,
  pub artist: String,
  pub album: String,
  pub artwork_url: String,
  pub is_playing: bool,
  pub current_time: f64,
  pub duration: f64,
  pub updated_at_ms: u64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LockScreenCommand {
  pub action: String,
}

#[derive(Debug, Default, PartialEq)]
struct LastWrittenSignature {
  is_running: bool,
  title: String,
  artist: String,
  album: String,
  artwork_url: String,
  is_playing: bool,
  duration_sec: u64,
  progress_bucket: u64,
}

static LAST_WRITTEN: OnceLock<Mutex<Option<LastWrittenSignature>>> = OnceLock::new();

fn last_written() -> &'static Mutex<Option<LastWrittenSignature>> {
  LAST_WRITTEN.get_or_init(|| Mutex::new(None))
}

pub fn shared_widget_dir() -> Option<PathBuf> {
  let home = std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME"))?;
  Some(PathBuf::from(home).join(".betterytm").join("lockscreen-widget"))
}

fn now_epoch_ms() -> u64 {
  SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|duration| duration.as_millis() as u64)
    .unwrap_or(0)
}

fn write_state_file(payload: &LockScreenWidgetState) {
  let Some(dir) = shared_widget_dir() else {
    return;
  };
  if fs::create_dir_all(&dir).is_err() {
    return;
  }

  let Ok(serialized) = serde_json::to_string_pretty(payload) else {
    return;
  };

  let tmp_path = dir.join(STATE_TMP_NAME);
  let target_path = dir.join(STATE_FILE_NAME);
  if fs::write(&tmp_path, serialized).is_ok() {
    if fs::rename(&tmp_path, &target_path).is_err() {
      let _ = fs::copy(&tmp_path, &target_path);
      let _ = fs::remove_file(&tmp_path);
    }
    platform::signal_state_updated();
  }
}

pub fn publish_player_state(player_state: &PlayerState) {
  let duration_sec = if player_state.duration.is_finite() && player_state.duration > 0.0 {
    player_state.duration.round() as u64
  } else {
    0
  };
  let progress_bucket = if player_state.current_time.is_finite() && player_state.current_time > 0.0 {
    (player_state.current_time as u64) / 5
  } else {
    0
  };

  let signature = LastWrittenSignature {
    is_running: true,
    title: player_state.title.clone(),
    artist: player_state.artist.clone(),
    album: player_state.album.clone(),
    artwork_url: player_state.artwork_url.clone(),
    is_playing: player_state.is_playing,
    duration_sec,
    progress_bucket,
  };

  if let Ok(mut guard) = last_written().lock() {
    if guard.as_ref() == Some(&signature) {
      return;
    }
    *guard = Some(signature);
  }

  let payload = LockScreenWidgetState {
    is_running: true,
    title: player_state.title.clone(),
    artist: player_state.artist.clone(),
    album: player_state.album.clone(),
    artwork_url: player_state.artwork_url.clone(),
    is_playing: player_state.is_playing,
    current_time: if player_state.current_time.is_finite() {
      player_state.current_time.max(0.0)
    } else {
      0.0
    },
    duration: if player_state.duration.is_finite() {
      player_state.duration.max(0.0)
    } else {
      0.0
    },
    updated_at_ms: now_epoch_ms(),
  };

  write_state_file(&payload);
}

pub fn publish_offline_state() {
  if let Ok(mut guard) = last_written().lock() {
    *guard = None;
  }
  let payload = LockScreenWidgetState {
    is_running: false,
    title: String::new(),
    artist: String::new(),
    album: String::new(),
    artwork_url: String::new(),
    is_playing: false,
    current_time: 0.0,
    duration: 0.0,
    updated_at_ms: now_epoch_ms(),
  };
  write_state_file(&payload);
}

pub fn start_command_listener<F>(app: AppHandle, on_command: F)
where
  F: Fn(&AppHandle, &str) + Send + Sync + 'static,
{
  platform::start_pipe_server(app, on_command);
}

#[cfg(target_os = "windows")]
mod platform {
  use super::LockScreenCommand;
  use std::thread;
  use std::time::{Duration, Instant};
  use tauri::AppHandle;
  use windows::core::PCWSTR;
  use windows::Win32::Foundation::{
    CloseHandle, GetLastError, ERROR_NO_DATA, ERROR_PIPE_CONNECTED, HANDLE, INVALID_HANDLE_VALUE,
  };
  use windows::Win32::Storage::FileSystem::{
    ReadFile, FILE_FLAG_FIRST_PIPE_INSTANCE, PIPE_ACCESS_INBOUND,
  };
  use windows::Win32::System::Pipes::{
    ConnectNamedPipe, CreateNamedPipeW, DisconnectNamedPipe, PeekNamedPipe, PIPE_READMODE_BYTE,
    PIPE_REJECT_REMOTE_CLIENTS, PIPE_TYPE_BYTE, PIPE_WAIT,
  };
  use windows::Win32::System::Threading::{CreateEventW, SetEvent};

  const PIPE_NAME: &str = r"\\.\pipe\BetterYTM.LockScreenControl";
  const CLIENT_DATA_TIMEOUT: Duration = Duration::from_millis(500);
  const STATE_EVENT_NAME: &str = r"Local\BetterYTM.LockScreenStateUpdated";

  fn wide_string(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(std::iter::once(0)).collect()
  }

  pub fn signal_state_updated() {
    let wide_name = wide_string(STATE_EVENT_NAME);
    unsafe {
      if let Ok(event_handle) = CreateEventW(None, false, false, PCWSTR(wide_name.as_ptr())) {
        let _ = SetEvent(event_handle);
        let _ = CloseHandle(event_handle);
      }
    }
  }

  fn create_command_pipe() -> Option<HANDLE> {
    let wide_pipe = wide_string(PIPE_NAME);
    let pipe = unsafe {
      CreateNamedPipeW(
        PCWSTR(wide_pipe.as_ptr()),
        PIPE_ACCESS_INBOUND | FILE_FLAG_FIRST_PIPE_INSTANCE,
        PIPE_TYPE_BYTE | PIPE_READMODE_BYTE | PIPE_WAIT | PIPE_REJECT_REMOTE_CLIENTS,
        1,
        0,
        4096,
        0,
        None,
      )
    };
    (pipe != INVALID_HANDLE_VALUE).then_some(pipe)
  }

  fn wait_for_pipe_data(pipe: HANDLE) -> bool {
    let deadline = Instant::now() + CLIENT_DATA_TIMEOUT;
    while Instant::now() < deadline {
      let mut available: u32 = 0;
      if unsafe { PeekNamedPipe(pipe, None, 0, None, Some(&mut available), None) }.is_err() {
        return false;
      }
      if available > 0 {
        return true;
      }
      thread::sleep(Duration::from_millis(10));
    }
    false
  }

  fn read_pipe_message(pipe: HANDLE) -> Option<String> {
    if !wait_for_pipe_data(pipe) {
      return None;
    }
    let mut buffer = [0u8; 1024];
    let mut bytes_read: u32 = 0;
    unsafe { ReadFile(pipe, Some(&mut buffer), Some(&mut bytes_read), None) }.ok()?;
    String::from_utf8(buffer[..bytes_read as usize].to_vec()).ok()
  }

  pub fn start_pipe_server<F>(app: AppHandle, on_command: F)
  where
    F: Fn(&AppHandle, &str) + Send + Sync + 'static,
  {
    thread::spawn(move || {
      loop {
        let Some(pipe) = create_command_pipe() else {
          thread::sleep(Duration::from_secs(1));
          continue;
        };

        loop {
          let connected = unsafe { ConnectNamedPipe(pipe, None) };
          if connected.is_err() {
            let error = unsafe { GetLastError() };
            if error != ERROR_PIPE_CONNECTED && error != ERROR_NO_DATA {
              break;
            }
          }
          let message = read_pipe_message(pipe);
          let _ = unsafe { DisconnectNamedPipe(pipe) };

          for line in message.unwrap_or_default().lines() {
            if let Ok(command) = serde_json::from_str::<LockScreenCommand>(line.trim()) {
              on_command(&app, command.action.as_str());
            }
          }
        }

        let _ = unsafe { CloseHandle(pipe) };
        thread::sleep(Duration::from_secs(1));
      }
    });
  }
}

#[cfg(not(target_os = "windows"))]
mod platform {
  use tauri::AppHandle;

  pub fn signal_state_updated() {}

  pub fn start_pipe_server<F>(_app: AppHandle, _on_command: F)
  where
    F: Fn(&AppHandle, &str) + Send + Sync + 'static,
  {
  }
}
