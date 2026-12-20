use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use windows::Win32::Foundation::{CloseHandle, HANDLE, WAIT_OBJECT_0};
use windows::Win32::Storage::FileSystem::{
  CreateFileW, WriteFile, FILE_GENERIC_WRITE, FILE_SHARE_NONE, OPEN_EXISTING,
};
use windows::Win32::System::Threading::{CreateEventW, WaitForMultipleObjects};
use windows_core::PCWSTR;

const STATE_FILE_NAME: &str = "state.json";
const PIPE_NAME: &str = r"\\.\pipe\BetterYTM.LockScreenControl";
const STATE_EVENT_NAME: &str = r"Local\BetterYTM.LockScreenStateUpdated";

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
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

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct LockScreenCommand<'a> {
  action: &'a str,
}

fn wide_string(text: &str) -> Vec<u16> {
  text.encode_utf16().chain(std::iter::once(0)).collect()
}

pub fn shared_state_path() -> Option<PathBuf> {
  let home = std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME"))?;
  Some(
    PathBuf::from(home)
      .join(".betterytm")
      .join("lockscreen-widget")
      .join(STATE_FILE_NAME),
  )
}

pub fn read_current_state() -> LockScreenWidgetState {
  let Some(path) = shared_state_path() else {
    return LockScreenWidgetState::default();
  };
  let Ok(content) = fs::read_to_string(path) else {
    return LockScreenWidgetState::default();
  };
  serde_json::from_str(&content).unwrap_or_default()
}

pub fn send_command_to_betterytm(action: &str) -> bool {
  let payload = match serde_json::to_string(&LockScreenCommand { action }) {
    Ok(mut line) => {
      line.push('\n');
      line
    }
    Err(_) => return false,
  };

  let wide_pipe = wide_string(PIPE_NAME);
  let handle = unsafe {
    CreateFileW(
      PCWSTR(wide_pipe.as_ptr()),
      FILE_GENERIC_WRITE.0,
      FILE_SHARE_NONE,
      None,
      OPEN_EXISTING,
      Default::default(),
      None,
    )
  };

  let Ok(pipe_handle) = handle else {
    return false;
  };

  let mut bytes_written: u32 = 0;
  let wrote = unsafe {
    WriteFile(
      pipe_handle,
      Some(payload.as_bytes()),
      Some(&mut bytes_written),
      None,
    )
  }
  .is_ok();
  let _ = unsafe { CloseHandle(pipe_handle) };
  wrote
}

pub fn create_state_update_event() -> Option<HANDLE> {
  let wide_name = wide_string(STATE_EVENT_NAME);
  unsafe { CreateEventW(None, false, false, PCWSTR(wide_name.as_ptr())).ok() }
}

pub fn wait_for_state_or_shutdown(
  state_event: HANDLE,
  shutdown_event: HANDLE,
  timeout_ms: u32,
) -> bool {
  let handles = [shutdown_event, state_event];
  let wait_result = unsafe { WaitForMultipleObjects(&handles, false, timeout_ms) };
  wait_result == WAIT_OBJECT_0
}
