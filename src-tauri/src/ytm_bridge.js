(function () {
  if (window.__BETTERYTM_BRIDGE_INSTALLED__) {
    return;
  }
  window.__BETTERYTM_BRIDGE_INSTALLED__ = true;

  const TARGET_ENDPOINTS = ["next", "search", "browse", "player"];
  const capturedAuth = {
    headers: {},
    context: null,
    apiKey: null,
  };

  let lastStateSignature = "";
  let lastProgressEmitMs = 0;
  let boundVideo = null;

  function invokeTauri(command, payload) {
    try {
      const internals = window.__TAURI_INTERNALS__;
      if (internals && typeof internals.invoke === "function") {
        return internals.invoke(command, payload).catch(function () {});
      }
    } catch (_error) {
      // Ignore bridge errors before IPC readiness
    }
    return Promise.resolve();
  }

  function extractEndpointName(rawUrl) {
    try {
      const parsed = new URL(rawUrl, window.location.origin);
      const match = parsed.pathname.match(/\/youtubei\/v1\/([a-zA-Z0-9_-]+)/);
      if (match && TARGET_ENDPOINTS.includes(match[1])) {
        return {
          endpoint: match[1],
          key: parsed.searchParams.get("key"),
        };
      }
    } catch (_error) {
      // Ignore invalid URLs
    }
    return null;
  }

  function captureRequestMetadata(init, info, keyFromUrl) {
    if (keyFromUrl) {
      capturedAuth.apiKey = keyFromUrl;
    }
    try {
      const rawHeaders = (init && init.headers) || (info instanceof Request ? info.headers : null);
      if (rawHeaders) {
        const entries =
          rawHeaders instanceof Headers
            ? Array.from(rawHeaders.entries())
            : Array.isArray(rawHeaders)
              ? rawHeaders
              : Object.entries(rawHeaders);
        for (const [name, value] of entries) {
          const lower = String(name).toLowerCase();
          if (
            lower === "authorization" ||
            lower === "x-origin" ||
            lower === "x-goog-authuser" ||
            lower === "x-goog-visitor-id" ||
            lower === "x-youtube-client-name" ||
            lower === "x-youtube-client-version"
          ) {
            capturedAuth.headers[name] = String(value);
          }
        }
      }
    } catch (_error) {
      // Ignore header inspection failure
    }

    try {
      const rawBody = init && typeof init.body === "string" ? init.body : null;
      if (rawBody) {
        const parsedBody = JSON.parse(rawBody);
        if (parsedBody && parsedBody.context) {
          capturedAuth.context = parsedBody.context;
        }
        return parsedBody;
      }
    } catch (_error) {
      // Ignore non-JSON body
    }
    return null;
  }

  function inferRequestTag(endpoint, requestBody) {
    if (endpoint === "search") return "search";
    if (endpoint === "next") return "next";
    if (endpoint === "player") return "player";
    if (endpoint === "browse" && requestBody && typeof requestBody.browseId === "string") {
      const browseId = requestBody.browseId;
      if (browseId.startsWith("MPLYt")) return "lyrics";
      if (browseId === "FEmusic_home") return "home";
      if (browseId.startsWith("FEmusic_")) return "library";
    }
    return endpoint;
  }

  const originalFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const requestUrl = typeof input === "string" ? input : input && input.url ? input.url : "";
    const endpointMeta = extractEndpointName(requestUrl);
    const requestBody = endpointMeta ? captureRequestMetadata(init, input, endpointMeta.key) : null;

    const response = await originalFetch(input, init);

    if (endpointMeta && response && response.ok) {
      const cloned = response.clone();
      const requestTag = inferRequestTag(endpointMeta.endpoint, requestBody);
      cloned
        .json()
        .then(function (payload) {
          invokeTauri("ytm_report_innertube", {
            report: {
              endpoint: endpointMeta.endpoint,
              requestTag: requestTag,
              browseId: requestBody && requestBody.browseId ? requestBody.browseId : null,
              query: requestBody && requestBody.query ? requestBody.query : null,
              payload: payload,
            },
          });
        })
        .catch(function () {});
    }

    return response;
  };

  function readCookie(name) {
    const prefix = name + "=";
    const parts = document.cookie.split(";");
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.startsWith(prefix)) {
        return trimmed.slice(prefix.length);
      }
    }
    return null;
  }

  async function buildSapisidAuthorization() {
    const sapisid = readCookie("SAPISID") || readCookie("__Secure-3PAPISID");
    if (!sapisid || !window.crypto || !window.crypto.subtle) {
      return null;
    }
    const timestamp = Math.floor(Date.now() / 1000);
    const origin = "https://music.youtube.com";
    const input = `${timestamp} ${sapisid} ${origin}`;
    const encoded = new TextEncoder().encode(input);
    const digest = await window.crypto.subtle.digest("SHA-1", encoded);
    const hash = Array.from(new Uint8Array(digest))
      .map(function (byte) {
        return byte.toString(16).padStart(2, "0");
      })
      .join("");
    return `SAPISIDHASH ${timestamp}_${hash}`;
  }

  function getYtcfgValue(key) {
    try {
      if (window.ytcfg && typeof window.ytcfg.get === "function") {
        return window.ytcfg.get(key);
      }
      if (window.ytcfg && window.ytcfg.data_) {
        return window.ytcfg.data_[key];
      }
    } catch (_error) {
      // Ignore missing ytcfg
    }
    return null;
  }

  async function callInnertube(endpoint, body, requestTag) {
    const apiKey = capturedAuth.apiKey || getYtcfgValue("INNERTUBE_API_KEY");
    const context = capturedAuth.context || getYtcfgValue("INNERTUBE_CONTEXT");
    if (!apiKey || !context) {
      return;
    }

    const headers = Object.assign(
      {
        "Content-Type": "application/json",
        "X-Origin": "https://music.youtube.com",
        "X-YouTube-Client-Name": "67",
        "X-YouTube-Client-Version":
          (context.client && context.client.clientVersion) || "1.20250101.01.00",
      },
      capturedAuth.headers
    );

    if (!headers["Authorization"] && !headers["authorization"]) {
      const auth = await buildSapisidAuthorization();
      if (auth) {
        headers["Authorization"] = auth;
      }
    }

    const response = await originalFetch(
      `https://music.youtube.com/youtubei/v1/${endpoint}?key=${encodeURIComponent(apiKey)}&prettyPrint=false`,
      {
        method: "POST",
        credentials: "include",
        headers: headers,
        body: JSON.stringify(Object.assign({ context: context }, body)),
      }
    );

    if (response.ok) {
      const payload = await response.json();
      invokeTauri("ytm_report_innertube", {
        report: {
          endpoint: endpoint,
          requestTag: requestTag || inferRequestTag(endpoint, body),
          browseId: body && body.browseId ? body.browseId : null,
          query: body && body.query ? body.query : null,
          payload: payload,
        },
      });
    }
  }

  function getVideoElement() {
    const video =
      document.querySelector("video.html5-main-video") || document.querySelector("video");
    if (video && video !== boundVideo) {
      boundVideo = video;
      const events = ["play", "pause", "loadedmetadata", "durationchange", "volumechange", "seeked"];
      for (const eventName of events) {
        video.addEventListener(eventName, function () {
          emitPlaybackState(true);
        });
      }
      video.addEventListener("timeupdate", function () {
        emitPlaybackState(false);
      });
    }
    return video;
  }

  function readDomFallbackTrack() {
    const bar = document.querySelector("ytmusic-player-bar");
    if (!bar) {
      return { title: "", artist: "", album: "", artworkUrl: "" };
    }
    const titleEl = bar.querySelector(".content-info-wrapper .title");
    const bylineEl = bar.querySelector(".content-info-wrapper .byline");
    const imgEl = bar.querySelector(".thumbnail-image-wrapper img");

    const title = titleEl ? titleEl.textContent.trim() : "";
    const bylineText = bylineEl ? bylineEl.textContent.trim() : "";
    const bylineParts = bylineText
      .split("•")
      .map(function (part) {
        return part.trim();
      })
      .filter(Boolean);
    const artist = bylineParts[0] || "";
    const album = bylineParts[1] || "";
    const artworkUrl = imgEl && imgEl.src ? imgEl.src : "";
    return { title, artist, album, artworkUrl };
  }

  function readTransportFlags() {
    const bar = document.querySelector("ytmusic-player-bar");
    if (!bar) {
      return { likeStatus: "INDIFFERENT", repeatMode: "NONE", shuffleEnabled: false };
    }

    const likeRenderer = bar.querySelector("ytmusic-like-button-renderer");
    const likeStatus = likeRenderer
      ? likeRenderer.getAttribute("like-status") || "INDIFFERENT"
      : "INDIFFERENT";

    const repeatButton = bar.querySelector("tp-yt-paper-icon-button.repeat, button.repeat, .repeat");
    const repeatLabel = repeatButton
      ? (repeatButton.getAttribute("aria-label") || repeatButton.getAttribute("title") || "").toLowerCase()
      : "";
    let repeatMode = "NONE";
    if (repeatLabel.includes("one")) {
      repeatMode = "ONE";
    } else if (repeatLabel.includes("all") || repeatLabel.includes("repeat off")) {
      repeatMode = "ALL";
    } else if (bar.getAttribute("repeat-mode")) {
      repeatMode = bar.getAttribute("repeat-mode") || "NONE";
    }

    const shuffleButton = bar.querySelector("tp-yt-paper-icon-button.shuffle, button.shuffle, .shuffle");
    const shuffleEnabled = shuffleButton
      ? shuffleButton.getAttribute("aria-pressed") === "true"
      : false;

    return { likeStatus, repeatMode, shuffleEnabled };
  }

  function detectSignedIn() {
    const loggedIn = getYtcfgValue("LOGGED_IN");
    if (typeof loggedIn === "boolean") {
      return loggedIn;
    }
    const signInLink = document.querySelector("a.sign-in-link, a[href*='accounts.google.com/ServiceLogin']");
    if (signInLink) {
      return false;
    }
    return Boolean(readCookie("SAPISID") || readCookie("__Secure-3PAPISID"));
  }

  function readVideoIdFromUrl() {
    try {
      const url = new URL(window.location.href);
      const fromQuery = url.searchParams.get("v");
      if (fromQuery) return fromQuery;
    } catch (_error) {
      // Ignore
    }
    const moviePlayer = document.getElementById("movie_player");
    if (moviePlayer && typeof moviePlayer.getVideoData === "function") {
      try {
        const data = moviePlayer.getVideoData();
        if (data && data.video_id) return data.video_id;
      } catch (_error) {
        // Ignore
      }
    }
    return "";
  }

  function buildStateSnapshot() {
    const video = getVideoElement();
    const mediaMeta = navigator.mediaSession ? navigator.mediaSession.metadata : null;
    const domTrack = readDomFallbackTrack();
    const flags = readTransportFlags();

    let artworkUrl = domTrack.artworkUrl;
    if (mediaMeta && Array.isArray(mediaMeta.artwork) && mediaMeta.artwork.length > 0) {
      const sorted = mediaMeta.artwork.slice().sort(function (left, right) {
        const leftSize = parseInt(String(left.sizes || "0").split("x")[0], 10) || 0;
        const rightSize = parseInt(String(right.sizes || "0").split("x")[0], 10) || 0;
        return rightSize - leftSize;
      });
      if (sorted[0] && sorted[0].src) {
        artworkUrl = sorted[0].src;
      }
    }

    const title = (mediaMeta && mediaMeta.title) || domTrack.title || "";
    const artist = (mediaMeta && mediaMeta.artist) || domTrack.artist || "";
    const album = (mediaMeta && mediaMeta.album) || domTrack.album || "";

    const duration = video && Number.isFinite(video.duration) ? video.duration : 0;
    const currentTime = video && Number.isFinite(video.currentTime) ? video.currentTime : 0;
    const isPlaying = video ? !video.paused && !video.ended : false;
    const volume = video && Number.isFinite(video.volume) ? video.volume : 1;
    const isMuted = video ? Boolean(video.muted) : false;

    if (navigator.mediaSession && video && video.readyState > 0) {
      const targetPlaybackState = isPlaying ? "playing" : "paused";
      if (navigator.mediaSession.playbackState !== targetPlaybackState) {
        try {
          navigator.mediaSession.playbackState = targetPlaybackState;
        } catch (_error) {
          // Ignore unsupported playbackState mutation
        }
      }
    }

    return {
      videoId: readVideoIdFromUrl(),
      title: title,
      artist: artist,
      album: album,
      artworkUrl: artworkUrl,
      isPlaying: isPlaying,
      currentTime: currentTime,
      duration: duration,
      volume: volume,
      isMuted: isMuted,
      likeStatus: flags.likeStatus,
      repeatMode: flags.repeatMode,
      shuffleEnabled: flags.shuffleEnabled,
      isSignedIn: detectSignedIn(),
      engineReady: Boolean(document.querySelector("ytmusic-app")),
    };
  }

  function emitPlaybackState(force) {
    const now = Date.now();
    if (!force && now - lastProgressEmitMs < 250) {
      return;
    }

    const snapshot = buildStateSnapshot();
    const signature = JSON.stringify({
      v: snapshot.videoId,
      t: snapshot.title,
      a: snapshot.artist,
      al: snapshot.album,
      art: snapshot.artworkUrl,
      p: snapshot.isPlaying,
      d: Math.round(snapshot.duration),
      vol: Math.round(snapshot.volume * 100),
      m: snapshot.isMuted,
      l: snapshot.likeStatus,
      r: snapshot.repeatMode,
      s: snapshot.shuffleEnabled,
      auth: snapshot.isSignedIn,
      ready: snapshot.engineReady,
      ct: snapshot.isPlaying ? Math.floor(snapshot.currentTime) : Math.round(snapshot.currentTime * 10),
    });

    if (!force && signature === lastStateSignature) {
      return;
    }

    lastStateSignature = signature;
    lastProgressEmitMs = now;
    invokeTauri("ytm_report_state", { state: snapshot });
  }

  function clickSelector(selectors) {
    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (element && typeof element.click === "function") {
        element.click();
        return true;
      }
    }
    return false;
  }

  function dispatchWatchNavigation(videoId, playlistId, params) {
    const app = document.querySelector("ytmusic-app") || document;
    const watchEndpoint = { videoId: videoId };
    if (playlistId) watchEndpoint.playlistId = playlistId;
    if (params) watchEndpoint.params = params;

    app.dispatchEvent(
      new CustomEvent("yt-navigate", {
        bubbles: true,
        composed: true,
        detail: {
          endpoint: {
            watchEndpoint: watchEndpoint,
          },
        },
      })
    );
  }

  window.__BETTERYTM_CONTROL__ = function (action) {
    if (!action || !action.type) return;
    const video = getVideoElement();

    switch (action.type) {
      case "playPause": {
        if (!clickSelector(["ytmusic-player-bar #play-pause-button", "#play-pause-button"])) {
          if (video) {
            if (video.paused) video.play().catch(function () {});
            else video.pause();
          }
        }
        setTimeout(function () {
          emitPlaybackState(true);
        }, 60);
        break;
      }
      case "pause": {
        if (video && !video.paused) {
          if (!clickSelector(["ytmusic-player-bar #play-pause-button", "#play-pause-button"])) {
            video.pause();
          }
          setTimeout(function () {
            emitPlaybackState(true);
          }, 60);
        }
        break;
      }
      case "next": {
        clickSelector([
          "ytmusic-player-bar .next-button",
          "ytmusic-player-bar tp-yt-paper-icon-button.next-button",
        ]);
        setTimeout(function () {
          emitPlaybackState(true);
        }, 120);
        break;
      }
      case "previous": {
        clickSelector([
          "ytmusic-player-bar .previous-button",
          "ytmusic-player-bar tp-yt-paper-icon-button.previous-button",
        ]);
        setTimeout(function () {
          emitPlaybackState(true);
        }, 120);
        break;
      }
      case "seek": {
        if (video && typeof action.seconds === "number" && Number.isFinite(action.seconds)) {
          video.currentTime = Math.max(0, Math.min(action.seconds, video.duration || action.seconds));
          emitPlaybackState(true);
        }
        break;
      }
      case "setVolume": {
        if (typeof action.volume === "number" && Number.isFinite(action.volume)) {
          const clamped = Math.max(0, Math.min(1, action.volume));
          if (video) {
            video.volume = clamped;
            if (clamped > 0 && video.muted) video.muted = false;
          }
          const moviePlayer = document.getElementById("movie_player");
          if (moviePlayer && typeof moviePlayer.setVolume === "function") {
            try {
              moviePlayer.setVolume(Math.round(clamped * 100));
            } catch (_error) {
              // Ignore
            }
          }
          emitPlaybackState(true);
        }
        break;
      }
      case "toggleMute": {
        if (!clickSelector(["ytmusic-player-bar .volume", "ytmusic-player-bar #volume-slider"])) {
          if (video) video.muted = !video.muted;
        } else if (video) {
          // Ensure mute flips even if YTM uses internal state
          setTimeout(function () {
            emitPlaybackState(true);
          }, 60);
        }
        emitPlaybackState(true);
        break;
      }
      case "toggleRepeat": {
        clickSelector(["ytmusic-player-bar .repeat"]);
        setTimeout(function () {
          emitPlaybackState(true);
        }, 80);
        break;
      }
      case "toggleShuffle": {
        clickSelector(["ytmusic-player-bar .shuffle"]);
        setTimeout(function () {
          emitPlaybackState(true);
        }, 80);
        break;
      }
      case "like": {
        clickSelector(["ytmusic-player-bar #button-shape-like button", "ytmusic-player-bar .like"]);
        setTimeout(function () {
          emitPlaybackState(true);
        }, 120);
        break;
      }
      case "dislike": {
        clickSelector([
          "ytmusic-player-bar #button-shape-dislike button",
          "ytmusic-player-bar .dislike",
        ]);
        setTimeout(function () {
          emitPlaybackState(true);
        }, 120);
        break;
      }
      case "playWatch": {
        if (action.videoId) {
          dispatchWatchNavigation(action.videoId, action.playlistId || null, action.params || null);
        }
        break;
      }
      case "selectQueueIndex": {
        const items = document.querySelectorAll("ytmusic-player-queue #contents ytmusic-player-queue-item");
        if (typeof action.index === "number" && items[action.index]) {
          const playTrigger =
            items[action.index].querySelector(".song-title, ytmusic-play-button-renderer") ||
            items[action.index];
          playTrigger.click();
        } else if (action.videoId) {
          dispatchWatchNavigation(action.videoId, action.playlistId || null, null);
        }
        break;
      }
      case "search": {
        if (action.query) {
          callInnertube("search", { query: action.query, params: action.params || undefined }, "search");
        }
        break;
      }
      case "browse": {
        if (action.browseId) {
          callInnertube(
            "browse",
            { browseId: action.browseId, params: action.params || undefined },
            action.requestTag || undefined
          );
        }
        break;
      }
      default:
        break;
    }
  };

  window.addEventListener("DOMContentLoaded", function () {
    emitPlaybackState(true);
  });

  setInterval(function () {
    emitPlaybackState(false);
  }, 500);
})();
