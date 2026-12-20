use crate::ipc::LockScreenWidgetState;
use crate::widgets_abi::WIDGET_SIZE_SMALL;
use serde::Serialize;

pub const SMALL_CARD_TEMPLATE: &str = r#"{
  "type": "AdaptiveCard",
  "$schema": "http://adaptivecards.io/schemas/adaptive-card.json",
  "version": "1.6",
  "body": [
    {
      "type": "ColumnSet",
      "columns": [
        {
          "type": "Column",
          "width": "auto",
          "verticalContentAlignment": "Center",
          "$when": "${hasArtwork}",
          "items": [
            {
              "type": "Image",
              "url": "${artworkUrl}",
              "size": "Small",
              "style": "Default",
              "altText": "${title}"
            }
          ]
        },
        {
          "type": "Column",
          "width": "stretch",
          "verticalContentAlignment": "Center",
          "items": [
            {
              "type": "TextBlock",
              "text": "${title}",
              "weight": "Bolder",
              "size": "Medium",
              "wrap": false,
              "maxLines": 1
            },
            {
              "type": "TextBlock",
              "text": "${artist}",
              "spacing": "None",
              "isSubtle": true,
              "size": "Small",
              "wrap": false,
              "maxLines": 1
            }
          ]
        }
      ]
    },
    {
      "type": "TextBlock",
      "text": "${statusLine}",
      "spacing": "Small",
      "size": "Small",
      "isSubtle": true,
      "wrap": false,
      "maxLines": 1
    }
  ],
  "actions": [
    {
      "type": "Action.Execute",
      "title": "${playPauseLabel}",
      "verb": "playPause"
    },
    {
      "type": "Action.Execute",
      "title": "Next",
      "verb": "next"
    }
  ]
}"#;

pub const MEDIUM_CARD_TEMPLATE: &str = r#"{
  "type": "AdaptiveCard",
  "$schema": "http://adaptivecards.io/schemas/adaptive-card.json",
  "version": "1.6",
  "body": [
    {
      "type": "ColumnSet",
      "columns": [
        {
          "type": "Column",
          "width": "auto",
          "verticalContentAlignment": "Center",
          "$when": "${hasArtwork}",
          "items": [
            {
              "type": "Image",
              "url": "${artworkUrl}",
              "size": "Medium",
              "style": "Default",
              "altText": "${title}"
            }
          ]
        },
        {
          "type": "Column",
          "width": "stretch",
          "verticalContentAlignment": "Center",
          "items": [
            {
              "type": "TextBlock",
              "text": "${title}",
              "weight": "Bolder",
              "size": "Medium",
              "wrap": true,
              "maxLines": 2
            },
            {
              "type": "TextBlock",
              "text": "${artist}",
              "spacing": "None",
              "isSubtle": true,
              "size": "Small",
              "wrap": false,
              "maxLines": 1
            },
            {
              "type": "TextBlock",
              "text": "${statusLine}",
              "spacing": "Small",
              "isSubtle": true,
              "size": "Small",
              "wrap": false,
              "maxLines": 1
            }
          ]
        }
      ]
    }
  ],
  "actions": [
    {
      "type": "Action.Execute",
      "title": "Prev",
      "verb": "previous"
    },
    {
      "type": "Action.Execute",
      "title": "${playPauseLabel}",
      "verb": "playPause"
    },
    {
      "type": "Action.Execute",
      "title": "Next",
      "verb": "next"
    },
    {
      "type": "Action.Execute",
      "title": "Open",
      "verb": "showMain"
    }
  ]
}"#;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct CardDataPayload {
  title: String,
  artist: String,
  status_line: String,
  artwork_url: String,
  has_artwork: bool,
  play_pause_label: String,
  is_running: bool,
}

fn format_clock(seconds: f64) -> String {
  if !seconds.is_finite() || seconds <= 0.0 {
    return "0:00".to_string();
  }
  let total = seconds.floor() as u64;
  let minutes = total / 60;
  let secs = total % 60;
  format!("{minutes}:{secs:02}")
}

pub fn template_for_size(widget_size: i32) -> &'static str {
  if widget_size == WIDGET_SIZE_SMALL {
    SMALL_CARD_TEMPLATE
  } else {
    MEDIUM_CARD_TEMPLATE
  }
}

pub fn build_card_data_json(state: &LockScreenWidgetState) -> String {
  let has_track = state.is_running && !state.title.trim().is_empty();

  let title = if has_track {
    state.title.trim().to_string()
  } else {
    "BetterYTM".to_string()
  };

  let artist = if has_track {
    if state.artist.trim().is_empty() {
      "YouTube Music".to_string()
    } else {
      state.artist.trim().to_string()
    }
  } else if state.is_running {
    "Ready to play".to_string()
  } else {
    "App not running".to_string()
  };

  let status_line = if !state.is_running {
    "Launch BetterYTM to play music".to_string()
  } else if !has_track {
    "YouTube Music • Idle".to_string()
  } else {
    let badge = if state.is_playing { "Playing" } else { "Paused" };
    if state.duration > 0.0 && state.duration.is_finite() {
      format!(
        "{badge} • {} / {}",
        format_clock(state.current_time),
        format_clock(state.duration)
      )
    } else {
      badge.to_string()
    }
  };

  let artwork_url = if has_track && state.artwork_url.starts_with("https://") {
    state.artwork_url.clone()
  } else {
    String::new()
  };

  let payload = CardDataPayload {
    title,
    artist,
    status_line,
    has_artwork: !artwork_url.is_empty(),
    artwork_url,
    play_pause_label: if state.is_playing {
      "Pause".to_string()
    } else {
      "Play".to_string()
    },
    is_running: state.is_running,
  };

  serde_json::to_string(&payload).unwrap_or_else(|_| "{}".to_string())
}

#[cfg(test)]
mod tests {
  use super::*;
  use serde_json::Value;

  #[test]
  fn adaptive_card_templates_are_valid_v1_6_json() {
    for template in [SMALL_CARD_TEMPLATE, MEDIUM_CARD_TEMPLATE] {
      let parsed: Value = serde_json::from_str(template).expect("valid AdaptiveCard JSON");
      assert_eq!(parsed["type"], "AdaptiveCard");
      assert_eq!(parsed["version"], "1.6");
    }
  }

  #[test]
  fn card_data_formats_playing_and_offline_states() {
    let playing = LockScreenWidgetState {
      is_running: true,
      title: "Midnight City".to_string(),
      artist: "M83".to_string(),
      album: "Hurry Up, We're Dreaming".to_string(),
      artwork_url: "https://lh3.googleusercontent.com/example".to_string(),
      is_playing: true,
      current_time: 84.0,
      duration: 243.0,
      updated_at_ms: 1,
    };
    let parsed: Value = serde_json::from_str(&build_card_data_json(&playing)).unwrap();
    assert_eq!(parsed["title"], "Midnight City");
    assert_eq!(parsed["artist"], "M83");
    assert_eq!(parsed["statusLine"], "Playing • 1:24 / 4:03");
    assert_eq!(parsed["playPauseLabel"], "Pause");
    assert_eq!(parsed["hasArtwork"], true);

    let offline = LockScreenWidgetState::default();
    let parsed_offline: Value = serde_json::from_str(&build_card_data_json(&offline)).unwrap();
    assert_eq!(parsed_offline["title"], "BetterYTM");
    assert_eq!(parsed_offline["playPauseLabel"], "Play");
    assert_eq!(parsed_offline["hasArtwork"], false);
  }
}
