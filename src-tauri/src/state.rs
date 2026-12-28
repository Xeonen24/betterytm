use crate::media_keys::AudioIsolationStatus;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum WidgetMode {
  Tray,
  Flyout,
}

impl Default for WidgetMode {
  fn default() -> Self {
    Self::Tray
  }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PlayerState {
  pub video_id: String,
  pub title: String,
  pub artist: String,
  pub album: String,
  #[serde(default)]
  pub release_year: Option<String>,
  #[serde(default)]
  pub artist_browse_id: Option<String>,
  #[serde(default)]
  pub album_browse_id: Option<String>,
  pub artwork_url: String,
  pub is_playing: bool,
  pub current_time: f64,
  pub duration: f64,
  pub volume: f64,
  pub is_muted: bool,
  pub like_status: String,
  pub repeat_mode: String,
  pub shuffle_enabled: bool,
  #[serde(default)]
  pub autoplay_enabled: Option<bool>,
  pub is_signed_in: bool,
  pub engine_ready: bool,
  #[serde(default)]
  pub playback_rate: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InnertubeReport {
  pub endpoint: String,
  pub request_tag: String,
  pub browse_id: Option<String>,
  pub query: Option<String>,
  #[serde(default)]
  pub error: Option<String>,
  pub payload: Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct YtmControlAction {
  #[serde(rename = "type")]
  pub action_type: String,
  pub seconds: Option<f64>,
  pub volume: Option<f64>,
  pub video_id: Option<String>,
  pub playlist_id: Option<String>,
  pub params: Option<String>,
  pub index: Option<usize>,
  pub query: Option<String>,
  pub browse_id: Option<String>,
  #[serde(default)]
  pub continuation: Option<String>,
  pub request_tag: Option<String>,
  #[serde(default)]
  pub title: Option<String>,
  #[serde(default)]
  pub description: Option<String>,
  #[serde(default)]
  pub privacy_status: Option<String>,
  #[serde(default)]
  pub set_video_id: Option<String>,
  #[serde(default)]
  pub before_set_video_id: Option<String>,
  #[serde(default)]
  pub channel_id: Option<String>,
  #[serde(default)]
  pub rate: Option<f64>,
  #[serde(default)]
  pub enabled: Option<bool>,
  #[serde(default)]
  pub bands: Option<Vec<f64>>,
  #[serde(default)]
  pub bass_boost: Option<f64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSnapshot {
  pub player_state: PlayerState,
  pub innertube_cache: HashMap<String, InnertubeReport>,
  pub ytm_window_visible: bool,
  pub widget_mode: WidgetMode,
  pub widget_visible: bool,
  pub taskbar_bar_enabled: bool,
  pub audio_isolation: AudioIsolationStatus,
}

#[derive(Default)]
pub struct AppState {
  pub player_state: PlayerState,
  pub innertube_cache: HashMap<String, InnertubeReport>,
  pub ytm_window_visible: bool,
  pub widget_mode: WidgetMode,
  pub widget_visible: bool,
  pub last_tray_tooltip: String,
  pub close_to_tray: bool,
  pub track_toasts: bool,
  pub last_toast_key: String,
  pub audio_isolation: AudioIsolationStatus,
}
