use crate::state::PlayerState;
use discord_rich_presence::activity::{Activity, ActivityType, Assets, Timestamps};
use discord_rich_presence::{DiscordIpc, DiscordIpcClient};
use std::sync::OnceLock;
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::Url;

// Set in .cargo/config.toml; without it Discord presence stays off
const APPLICATION_ID: Option<&str> = option_env!("BETTERYTM_DISCORD_APP_ID");
const ICON_ASSET_KEY: &str = "icon";
const ARTWORK_DOMAINS: [&str; 3] = ["googleusercontent.com", "ggpht.com", "ytimg.com"];
const ARTWORK_URL_LIMIT: usize = 256;
const TEXT_MINIMUM: usize = 2;
const TEXT_MAXIMUM: usize = 128;
const CLOSE_OPCODE: u32 = 2;
const SEEK_DRIFT_MS: u64 = 3000;
// Discord allows about 5 updates per 20 seconds
pub const MINIMUM_SEND_GAP: Duration = Duration::from_secs(4);
pub const SETTLE_TIME: Duration = Duration::from_secs(1);
pub const RETRY_DELAY: Duration = Duration::from_secs(15);

#[derive(Debug, Clone, PartialEq)]
pub struct Presence {
  pub video_id: String,
  pub details: String,
  pub state: Option<String>,
  pub large_image: String,
  pub small_image: Option<String>,
  pub large_text: Option<String>,
  pub playback_rate: f64,
  pub start_ms: i64,
  pub end_ms: Option<i64>,
}

enum Message {
  SetEnabled(bool),
  Update(Box<PlayerState>, i64),
}

static SENDER: OnceLock<Sender<Message>> = OnceLock::new();

pub fn start() {
  let Some(application_id) = APPLICATION_ID else {
    log::warn!("BETTERYTM_DISCORD_APP_ID was not set at build time; Discord presence is off");
    return;
  };
  let (sender, receiver) = mpsc::channel();
  if SENDER.set(sender).is_ok() {
    thread::spawn(move || run_worker(receiver, application_id));
  }
}

pub fn set_enabled(enabled: bool) {
  send_message(Message::SetEnabled(enabled));
}

pub fn update(state: &PlayerState) {
  let now_ms = SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|elapsed| elapsed.as_millis() as i64)
    .unwrap_or(0);
  send_message(Message::Update(Box::new(state.clone()), now_ms));
}

fn send_message(message: Message) {
  if let Some(sender) = SENDER.get()
    && sender.send(message).is_err()
  {
    log::debug!("Discord presence worker is not running");
  }
}

pub fn fit_text(text: &str) -> Option<String> {
  let trimmed = text.trim();
  if trimmed.is_empty() {
    return None;
  }
  let mut fitted: String = trimmed.chars().take(TEXT_MAXIMUM).collect();
  // A zero-width space survives trimming, unlike a normal one
  while fitted.chars().count() < TEXT_MINIMUM {
    fitted.push('\u{200B}');
  }
  Some(fitted)
}

pub fn artwork_image(artwork_url: &str) -> Option<String> {
  let parsed = Url::parse(artwork_url).ok()?;
  if parsed.scheme() != "https" || parsed.as_str().len() > ARTWORK_URL_LIMIT {
    return None;
  }
  let host = parsed.host_str()?;
  let is_allowed = ARTWORK_DOMAINS.iter().any(|domain| {
    host
      .strip_suffix(domain)
      .is_some_and(|prefix| prefix.is_empty() || prefix.ends_with('.'))
  });
  is_allowed.then(|| parsed.to_string())
}

pub fn build_presence(state: &PlayerState, now_ms: i64) -> Option<Presence> {
  if !state.is_playing {
    return None;
  }
  let details = fit_text(&state.title)?;
  let playback_rate = state
    .playback_rate
    .filter(|rate| rate.is_finite() && *rate > 0.0)
    .unwrap_or(1.0);
  // Discord counts wall-clock time, so track time is divided by the speed
  let to_wall_ms = |seconds: f64| (seconds.max(0.0) / playback_rate * 1000.0) as i64;
  let start_ms = now_ms - to_wall_ms(state.current_time);
  let end_ms = (state.duration > 0.0).then(|| start_ms + to_wall_ms(state.duration));
  let artwork = artwork_image(&state.artwork_url);
  let small_image = artwork.is_some().then(|| ICON_ASSET_KEY.to_string());

  Some(Presence {
    video_id: state.video_id.clone(),
    details,
    state: fit_text(&state.artist),
    large_image: artwork.unwrap_or_else(|| ICON_ASSET_KEY.to_string()),
    small_image,
    large_text: fit_text(&state.album),
    playback_rate,
    start_ms,
    end_ms,
  })
}

pub fn needs_update(shown: Option<&Presence>, next: Option<&Presence>) -> bool {
  let (Some(shown), Some(next)) = (shown, next) else {
    return shown.is_some() != next.is_some();
  };
  let is_end_changed = match (shown.end_ms, next.end_ms) {
    (Some(shown_end), Some(next_end)) => shown_end.abs_diff(next_end) > SEEK_DRIFT_MS,
    (shown_end, next_end) => shown_end != next_end,
  };
  shown.video_id != next.video_id
    || shown.details != next.details
    || shown.state != next.state
    || shown.large_image != next.large_image
    || shown.large_text != next.large_text
    || shown.playback_rate != next.playback_rate
    || shown.start_ms.abs_diff(next.start_ms) > SEEK_DRIFT_MS
    || is_end_changed
}

pub fn send_time(
  changed_at: Instant,
  last_send: Option<Instant>,
  retry_at: Option<Instant>,
) -> Instant {
  let mut due = changed_at + SETTLE_TIME;
  if let Some(last_send) = last_send {
    due = due.max(last_send + MINIMUM_SEND_GAP);
  }
  if let Some(retry_at) = retry_at {
    due = due.max(retry_at);
  }
  due
}

fn build_activity(presence: &Presence) -> Activity<'_> {
  let mut assets = Assets::new().large_image(presence.large_image.as_str());
  if let Some(small_image) = &presence.small_image {
    assets = assets.small_image(small_image.as_str());
  }
  if let Some(large_text) = &presence.large_text {
    assets = assets.large_text(large_text.as_str());
  }
  let mut timestamps = Timestamps::new().start(presence.start_ms);
  if let Some(end_ms) = presence.end_ms {
    timestamps = timestamps.end(end_ms);
  }
  let mut activity = Activity::new()
    .activity_type(ActivityType::Listening)
    .details(presence.details.as_str())
    .assets(assets)
    .timestamps(timestamps);
  if let Some(artist) = &presence.state {
    activity = activity.state(artist.as_str());
  }
  activity
}

fn connect(
  application_id: &str,
) -> Result<DiscordIpcClient, discord_rich_presence::error::Error> {
  let mut client = DiscordIpcClient::new(application_id);
  client.connect()?;
  Ok(client)
}

fn publish(
  client: &mut DiscordIpcClient,
  presence: Option<&Presence>,
) -> Result<(), discord_rich_presence::error::Error> {
  match presence {
    Some(presence) => client.set_activity(build_activity(presence))?,
    None => client.clear_activity()?,
  }
  // Replies must be read or the pipe eventually fills up
  let (opcode, response) = client.recv()?;
  if opcode == CLOSE_OPCODE {
    log::debug!("Discord closed the connection: {response}");
    return Err(discord_rich_presence::error::Error::NotConnected);
  }
  if response["evt"] == "ERROR" {
    log::debug!("Discord rejected the activity: {response}");
  }
  Ok(())
}

fn run_worker(receiver: Receiver<Message>, application_id: &str) {
  let mut client: Option<DiscordIpcClient> = None;
  let mut is_enabled = false;
  let mut latest: Option<Presence> = None;
  let mut shown: Option<Presence> = None;
  let mut changed_at = Instant::now();
  let mut last_send: Option<Instant> = None;
  let mut retry_at: Option<Instant> = None;

  loop {
    // Discord delays repeated connections by 30 seconds, so connect before a song plays and stay connected
    if is_enabled && client.is_none() && retry_at.is_none_or(|retry_at| Instant::now() >= retry_at) {
      match connect(application_id) {
        Ok(connected) => {
          client = Some(connected);
          retry_at = None;
        }
        Err(error) => {
          log::debug!("Discord is unavailable: {error}");
          retry_at = Some(Instant::now() + RETRY_DELAY);
        }
      }
    }

    let target = latest.as_ref().filter(|_| is_enabled);
    let is_waiting_to_connect = is_enabled && client.is_none();
    let received = if is_waiting_to_connect || needs_update(shown.as_ref(), target) {
      let due = match retry_at {
        Some(retry_at) if is_waiting_to_connect => retry_at,
        _ => send_time(changed_at, last_send, retry_at),
      };
      receiver.recv_timeout(due.saturating_duration_since(Instant::now()))
    } else {
      receiver.recv().map_err(|_| RecvTimeoutError::Disconnected)
    };
    let first = match received {
      Ok(message) => Some(message),
      Err(RecvTimeoutError::Timeout) => None,
      Err(RecvTimeoutError::Disconnected) => return,
    };

    for message in first.into_iter().chain(receiver.try_iter()) {
      match message {
        Message::SetEnabled(enabled) => {
          if enabled != is_enabled {
            is_enabled = enabled;
            changed_at = Instant::now();
            retry_at = None;
          }
        }
        Message::Update(state, now_ms) => {
          let next = build_presence(&state, now_ms);
          if needs_update(latest.as_ref(), next.as_ref()) {
            changed_at = Instant::now();
          }
          latest = next;
        }
      }
    }

    let target = latest.as_ref().filter(|_| is_enabled);
    if !needs_update(shown.as_ref(), target)
      || Instant::now() < send_time(changed_at, last_send, retry_at)
    {
      continue;
    }
    let Some(connected) = client.as_mut() else {
      continue;
    };
    match publish(connected, target) {
      Ok(()) => {
        shown = target.cloned();
        last_send = Some(Instant::now());
        retry_at = None;
      }
      Err(error) => {
        log::debug!("Discord presence unavailable: {error}");
        // Discord drops the activity together with the connection
        client = None;
        shown = None;
        retry_at = Some(Instant::now() + RETRY_DELAY);
      }
    }
  }
}
