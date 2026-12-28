(function () {
  if (window.location.hostname !== "music.youtube.com") {
    return;
  }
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
  let lastNextForVideoId = "";
  let lastNextTrackCount = 0;
  let lastRequestedPlaylistId = "";
  let lastEmittedQueueSignature = "";
  let lockedQueueVideoIds = new Set();
  let isQueueLocked = false;
  let lastObservedVideoId = "";
  let queueRetryTimers = [];
  let lastSeekTarget = null;
  const SAVED_VOLUME_KEY = "betterytm_volume";

  function readSavedVolume() {
    try {
      const raw = window.localStorage.getItem(SAVED_VOLUME_KEY);
      if (raw === null) return null;
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) {
        return parsed;
      }
    } catch (_error) {
      // Ignore storage error
    }
    return null;
  }

  let desiredVolume = 1;
  let desiredMuted = false;
  let isInternalVolumeReset = false;

  const savedInitialVolume = readSavedVolume();
  if (savedInitialVolume !== null) {
    desiredVolume = savedInitialVolume;
  }

  function applyVolumeToEngine(clamped, persist) {
    desiredVolume = clamped;
    if (clamped > 0) desiredMuted = false;

    const video = document.querySelector("video.html5-main-video") || document.querySelector("video");
    if (outputGainNode && audioContext) {
      outputGainNode.gain.setTargetAtTime(desiredMuted ? 0 : desiredVolume, audioContext.currentTime, 0.02);
      if (video && (video.volume !== 1 || video.muted)) {
        isInternalVolumeReset = true;
        video.volume = 1;
        video.muted = false;
        isInternalVolumeReset = false;
      }
      // Keep YTM's internal volume at 100% so track switches never double-attenuate audio
      if (persist) {
        try {
          window.localStorage.setItem(SAVED_VOLUME_KEY, String(clamped));
          const ytVolume = JSON.stringify({
            data: JSON.stringify({ volume: 100, muted: false }),
            expiration: Date.now() + 365 * 24 * 60 * 60 * 1000,
            creation: Date.now(),
          });
          window.localStorage.setItem("yt-player-volume", ytVolume);
        } catch (_error) {}
      }
      return;
    }

    if (video) {
      video.volume = clamped;
      if (clamped > 0 && video.muted) video.muted = false;
    }
    const moviePlayer = document.getElementById("movie_player");
    if (moviePlayer && typeof moviePlayer.setVolume === "function") {
      try {
        moviePlayer.setVolume(Math.round(clamped * 100));
        if (clamped > 0 && typeof moviePlayer.unMute === "function") {
          moviePlayer.unMute();
        }
      } catch (_error) {
        // Ignore movie_player volume error
      }
    }
    if (persist) {
      try {
        window.localStorage.setItem(SAVED_VOLUME_KEY, String(clamped));
        const ytVolume = JSON.stringify({
          data: JSON.stringify({ volume: Math.round(clamped * 100), muted: clamped <= 0 }),
          expiration: Date.now() + 365 * 24 * 60 * 60 * 1000,
          creation: Date.now(),
        });
        window.localStorage.setItem("yt-player-volume", ytVolume);
      } catch (_error) {
        // Ignore storage error
      }
    }
  }

  let desiredPlaybackRate = 1;
  let isPlaybackRateChosen = false;

  const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const AUDIO_FX_STORAGE_KEY = "betterytm_audio_fx";
  const DEFAULT_AUDIO_FX = {
    enabled: false,
    bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    bassBoost: 0,
  };
  let audioFxConfig = readSavedAudioFx();
  let audioContext = null;
  let audioSourceNode = null;
  let connectedAudioVideo = null;
  const failedAudioVideos = typeof WeakSet === "function" ? new WeakSet() : null;
  let eqFilterNodes = [];
  let bassBoostNode = null;
  let outputGainNode = null;
  let analyserNode = null;
  let analyserBuffer = null;
  let visualizerEnabled = false;
  let visualizerTimerId = null;

  function readSavedAudioFx() {
    try {
      const raw = window.localStorage.getItem(AUDIO_FX_STORAGE_KEY);
      if (!raw) return Object.assign({}, DEFAULT_AUDIO_FX);
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return Object.assign({}, DEFAULT_AUDIO_FX);
      const rawBands = Array.isArray(parsed.bands) ? parsed.bands : [];
      const bands = EQ_FREQUENCIES.map(function (_freq, index) {
        const value = Number(rawBands[index]);
        return Number.isFinite(value) ? Math.max(-12, Math.min(12, value)) : 0;
      });
      return {
        enabled: Boolean(parsed.enabled),
        bands: bands,
        bassBoost: Number.isFinite(Number(parsed.bassBoost))
          ? Math.max(0, Math.min(10, Number(parsed.bassBoost)))
          : 0,
      };
    } catch (_error) {
      return Object.assign({}, DEFAULT_AUDIO_FX);
    }
  }

  function needsAudioGraph() {
    const hasEqBoost =
      audioFxConfig.enabled &&
      (audioFxConfig.bassBoost > 0 ||
        audioFxConfig.bands.some(function (gain) {
          return gain !== 0;
        }));
    return visualizerEnabled || hasEqBoost;
  }

  function disconnectAudioGraphNodes() {
    const nodes = [audioSourceNode, bassBoostNode, analyserNode, outputGainNode].concat(eqFilterNodes);
    for (const node of nodes) {
      if (node && typeof node.disconnect === "function") {
        try {
          node.disconnect();
        } catch (_error) {}
      }
    }
    audioSourceNode = null;
    eqFilterNodes = [];
    bassBoostNode = null;
    outputGainNode = null;
    analyserNode = null;
    analyserBuffer = null;
  }

  function ensureAudioGraph(video) {
    if (!video || !needsAudioGraph()) return false;
    if (failedAudioVideos && failedAudioVideos.has(video)) return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (typeof AudioCtx !== "function") return false;

    try {
      if (!audioContext) {
        audioContext = new AudioCtx();
      }
      if (audioContext.state === "suspended" && !video.paused) {
        audioContext.resume().catch(function () {});
      }

      if (connectedAudioVideo !== video) {
        disconnectAudioGraphNodes();
        audioSourceNode = audioContext.createMediaElementSource(video);
        connectedAudioVideo = video;

        let previousNode = audioSourceNode;
        for (let index = 0; index < EQ_FREQUENCIES.length; index += 1) {
          const filter = audioContext.createBiquadFilter();
          if (index === 0) {
            filter.type = "lowshelf";
          } else if (index === EQ_FREQUENCIES.length - 1) {
            filter.type = "highshelf";
          } else {
            filter.type = "peaking";
            filter.Q.value = 1.4;
          }
          filter.frequency.value = EQ_FREQUENCIES[index];
          filter.gain.value = 0;
          previousNode.connect(filter);
          eqFilterNodes.push(filter);
          previousNode = filter;
        }

        bassBoostNode = audioContext.createBiquadFilter();
        bassBoostNode.type = "lowshelf";
        bassBoostNode.frequency.value = 85;
        bassBoostNode.gain.value = 0;
        previousNode.connect(bassBoostNode);
        previousNode = bassBoostNode;

        analyserNode = audioContext.createAnalyser();
        analyserNode.fftSize = 512;
        analyserNode.minDecibels = -85;
        analyserNode.maxDecibels = -18;
        analyserNode.smoothingTimeConstant = 0.72;
        analyserBuffer = new Uint8Array(analyserNode.frequencyBinCount);
        previousNode.connect(analyserNode);

        // Apply user volume/mute AFTER analyser so visualizer stays independent of volume
        const savedVolume = readSavedVolume();
        if (savedVolume !== null) {
          desiredVolume = savedVolume;
        } else if (Number.isFinite(video.volume)) {
          desiredVolume = Math.max(0, Math.min(1, video.volume));
        }
        desiredMuted = Boolean(video.muted);
        outputGainNode = audioContext.createGain();
        outputGainNode.gain.value = desiredMuted ? 0 : desiredVolume;
        analyserNode.connect(outputGainNode);
        outputGainNode.connect(audioContext.destination);

        if (video.volume !== 1 || video.muted) {
          isInternalVolumeReset = true;
          video.volume = 1;
          video.muted = false;
          isInternalVolumeReset = false;
        }
        const moviePlayer = document.getElementById("movie_player");
        if (moviePlayer && typeof moviePlayer.setVolume === "function") {
          try {
            moviePlayer.setVolume(100);
            if (typeof moviePlayer.unMute === "function") {
              moviePlayer.unMute();
            }
          } catch (_error) {}
        }
        try {
          window.localStorage.setItem(
            "yt-player-volume",
            JSON.stringify({
              data: JSON.stringify({ volume: 100, muted: false }),
              expiration: Date.now() + 365 * 24 * 60 * 60 * 1000,
              creation: Date.now(),
            })
          );
        } catch (_error) {}
      }

      applyAudioFxToNodes();
      return true;
    } catch (error) {
      if (failedAudioVideos && video) {
        failedAudioVideos.add(video);
      }
      disconnectAudioGraphNodes();
      connectedAudioVideo = null;
      if (video) {
        video.volume = desiredVolume;
        video.muted = desiredMuted;
      }
      console.warn("[BetterYTM] Audio graph unavailable:", error);
      return false;
    }
  }

  function applyAudioFxToNodes() {
    if (!audioContext || eqFilterNodes.length === 0) return;
    const now = audioContext.currentTime;
    for (let index = 0; index < eqFilterNodes.length; index += 1) {
      const targetGain = audioFxConfig.enabled ? audioFxConfig.bands[index] || 0 : 0;
      eqFilterNodes[index].gain.setTargetAtTime(targetGain, now, 0.03);
    }
    if (bassBoostNode) {
      const targetBoost = audioFxConfig.enabled ? audioFxConfig.bassBoost : 0;
      bassBoostNode.gain.setTargetAtTime(targetBoost, now, 0.03);
    }
  }

  function emitVisualizerLevels() {
    if (!visualizerEnabled || !analyserNode || !analyserBuffer || !audioContext) return;
    const video = getVideoElement();
    if (!video || video.paused || video.ended || audioContext.state !== "running") return;

    analyserNode.getByteFrequencyData(analyserBuffer);
    const targetBars = 24;
    const levels = [];
    const sampleRate = audioContext.sampleRate || 48000;
    const binCount = analyserBuffer.length;
    const hzPerBin = sampleRate / 2 / binCount;
    const minHz = 45;
    const maxHz = Math.min(14000, sampleRate / 2 - hzPerBin);
    const logRatio = Math.log(maxHz / minHz);

    for (let index = 0; index < targetBars; index += 1) {
      const freqStart = minHz * Math.exp((index / targetBars) * logRatio);
      const freqEnd = minHz * Math.exp(((index + 1) / targetBars) * logRatio);
      const startBin = Math.max(0, Math.min(binCount - 1, Math.floor(freqStart / hzPerBin)));
      const endBin = Math.max(startBin, Math.min(binCount - 1, Math.ceil(freqEnd / hzPerBin)));

      let peak = 0;
      let sum = 0;
      let count = 0;
      for (let bin = startBin; bin <= endBin; bin += 1) {
        const value = analyserBuffer[bin] || 0;
        if (value > peak) peak = value;
        sum += value;
        count += 1;
      }
      const avg = count > 0 ? sum / count : 0;
      // Blend peak + average so transients pop without losing body
      const blended = (peak * 0.6 + avg * 0.4) / 255;
      // Perceptual tilt compensation balances highs against naturally louder bass
      const tilt = 0.78 + 1.35 * (index / (targetBars - 1));
      const normalized = Math.max(0, Math.min(1, Math.pow(blended * tilt, 0.85)));
      levels.push(Math.round(normalized * 1000) / 1000);
    }
    invokeTauri("ytm_report_audio_levels", { levels: levels });
  }

  function syncVisualizerLoop() {
    if (visualizerEnabled) {
      ensureAudioGraph(getVideoElement());
      if (visualizerTimerId === null) {
        visualizerTimerId = setInterval(emitVisualizerLevels, 42);
      }
    } else if (visualizerTimerId !== null) {
      clearInterval(visualizerTimerId);
      visualizerTimerId = null;
    }
  }
  function isAdShowing() {
    const moviePlayer = document.getElementById("movie_player");
    return Boolean(
      moviePlayer &&
        moviePlayer.classList &&
        (moviePlayer.classList.contains("ad-showing") || moviePlayer.classList.contains("ad-interrupting"))
    );
  }

  function applyPlaybackRate(video) {
    if (!isPlaybackRateChosen || !video) return;
    if (isAdShowing()) {
      // The chosen speed must not carry over into an ad
      if (desiredPlaybackRate !== 1 && video.playbackRate === desiredPlaybackRate) {
        video.playbackRate = 1;
      }
      return;
    }
    if (video.playbackRate === desiredPlaybackRate) return;
    const moviePlayer = document.getElementById("movie_player");
    if (moviePlayer && typeof moviePlayer.setPlaybackRate === "function") {
      try {
        moviePlayer.setPlaybackRate(desiredPlaybackRate);
      } catch (_error) {
        // Fall back to raw video element
      }
    }
    if (video.playbackRate !== desiredPlaybackRate) {
      video.playbackRate = desiredPlaybackRate;
    }
  }

  function invokeTauri(command, payload) {
    try {
      const internals = window.__TAURI_INTERNALS__;
      if (internals && typeof internals.invoke === "function") {
        return internals.invoke(command, payload).catch(function (error) {
          console.warn("[BetterYTM] IPC error:", command, error);
        });
      }
    } catch (error) {
      console.warn("[BetterYTM] IPC unavailable:", command, error);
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

  const ALLOWED_CAPTURED_HEADERS = new Set([
    "x-goog-authuser",
    "x-goog-pageid",
    "x-goog-visitor-id",
    "x-youtube-bootstrap-logged-in",
    "x-youtube-client-name",
    "x-youtube-client-version",
  ]);

  function captureHeaders(rawHeaders) {
    if (!rawHeaders) return;
    try {
      const entries =
        rawHeaders instanceof Headers
          ? Array.from(rawHeaders.entries())
          : Array.isArray(rawHeaders)
            ? rawHeaders
            : Object.entries(rawHeaders);
      for (const [name, value] of entries) {
        const lower = String(name).toLowerCase();
        if (ALLOWED_CAPTURED_HEADERS.has(lower)) {
          capturedAuth.headers[lower] = String(value);
        }
      }
    } catch (_error) {
      // Ignore header inspection failure
    }
  }

  function captureContextFromBody(parsedBody) {
    if (parsedBody && parsedBody.context && parsedBody.context.client) {
      capturedAuth.context = parsedBody.context;
    }
  }

  function captureRequestMetadata(init, info, keyFromUrl) {
    if (keyFromUrl) {
      capturedAuth.apiKey = keyFromUrl;
    }
    captureHeaders(info instanceof Request ? info.headers : null);
    captureHeaders(init && init.headers ? init.headers : null);

    try {
      const rawBody = init && typeof init.body === "string" ? init.body : null;
      if (rawBody) {
        const parsedBody = JSON.parse(rawBody);
        captureContextFromBody(parsedBody);
        return { parsedBody: parsedBody, pendingBody: null };
      }
    } catch (_error) {
      // Ignore non-JSON body
    }

    if (info instanceof Request) {
      try {
        const pendingBody = info
          .clone()
          .text()
          .then(function (text) {
            if (!text) return null;
            const parsedBody = JSON.parse(text);
            captureContextFromBody(parsedBody);
            return parsedBody;
          })
          .catch(function () {
            return null;
          });
        return { parsedBody: null, pendingBody: pendingBody };
      } catch (_error) {
        // Ignore Request clone failures
      }
    }

    return { parsedBody: null, pendingBody: null };
  }

  function inferRequestTag(endpoint, requestBody) {
    if (endpoint === "search") return "search";
    if (endpoint === "music/get_search_suggestions") return "search-suggestions";
    if (endpoint === "next") return "next";
    if (endpoint === "player") return "player";
    if (endpoint === "browse" && requestBody && typeof requestBody.browseId === "string") {
      const browseId = requestBody.browseId;
      if (browseId.startsWith("MPLYt")) return "lyrics";
      if (browseId === "FEmusic_home") return "home";
      if (
        browseId.startsWith("FEmusic_library") ||
        browseId.startsWith("FEmusic_liked_") ||
        browseId === "FEmusic_history"
      ) {
        return "library";
      }
      return "browse";
    }
    return endpoint;
  }

  function normalizePlaylistId(rawPlaylistId) {
    if (typeof rawPlaylistId !== "string") return "";
    const trimmed = rawPlaylistId.trim();
    if (!trimmed) return "";
    return trimmed.startsWith("VL") ? trimmed.slice(2) : trimmed;
  }

  function readPlaylistIdFromUrl() {
    try {
      const url = new URL(window.location.href);
      return normalizePlaylistId(url.searchParams.get("list") || "");
    } catch (_error) {
      return "";
    }
  }

  function readActivePlaylistId() {
    const moviePlayer = document.getElementById("movie_player");
    if (moviePlayer && typeof moviePlayer.getPlaylistId === "function") {
      try {
        const playerPlaylistId = normalizePlaylistId(moviePlayer.getPlaylistId() || "");
        if (playerPlaylistId) return playerPlaylistId;
      } catch (_error) {
        // Ignore movie_player access failure
      }
    }
    const urlPlaylistId = readPlaylistIdFromUrl();
    if (urlPlaylistId) return urlPlaylistId;
    return lastRequestedPlaylistId || "";
  }

  function clearQueueRetryTimers() {
    while (queueRetryTimers.length > 0) {
      const timerId = queueRetryTimers.pop();
      clearTimeout(timerId);
    }
  }

  function extractSelectedVideoIdFromNextPayload(payload) {
    try {
      const tabs =
        payload &&
        payload.contents &&
        payload.contents.singleColumnMusicWatchNextResultsRenderer &&
        payload.contents.singleColumnMusicWatchNextResultsRenderer.tabbedRenderer &&
        payload.contents.singleColumnMusicWatchNextResultsRenderer.tabbedRenderer
          .watchNextTabbedResultsRenderer &&
        payload.contents.singleColumnMusicWatchNextResultsRenderer.tabbedRenderer
          .watchNextTabbedResultsRenderer.tabs;
      if (Array.isArray(tabs)) {
        for (const tab of tabs) {
          const contents =
            tab &&
            tab.tabRenderer &&
            tab.tabRenderer.content &&
            tab.tabRenderer.content.musicQueueRenderer &&
            tab.tabRenderer.content.musicQueueRenderer.content &&
            tab.tabRenderer.content.musicQueueRenderer.content.playlistPanelRenderer &&
            tab.tabRenderer.content.musicQueueRenderer.content.playlistPanelRenderer.contents;
          if (!Array.isArray(contents)) continue;
          for (const item of contents) {
            const panelVideo = unwrapPanelVideoRenderer(item);
            if (panelVideo && panelVideo.selected && typeof panelVideo.videoId === "string") {
              return panelVideo.videoId;
            }
          }
        }
      }
      const rootVideoId =
        payload &&
        payload.currentVideoEndpoint &&
        payload.currentVideoEndpoint.watchEndpoint &&
        payload.currentVideoEndpoint.watchEndpoint.videoId;
      if (typeof rootVideoId === "string" && rootVideoId) {
        return rootVideoId;
      }
    } catch (_error) {
      // Ignore malformed next payload
    }
    return "";
  }

  function unwrapPanelVideoRenderer(rawItem) {
    if (!rawItem || typeof rawItem !== "object") return null;
    if (rawItem.playlistPanelVideoRenderer && rawItem.playlistPanelVideoRenderer.videoId) {
      return rawItem.playlistPanelVideoRenderer;
    }
    const wrapped =
      rawItem.playlistPanelVideoWrapperRenderer &&
      rawItem.playlistPanelVideoWrapperRenderer.primaryRenderer &&
      rawItem.playlistPanelVideoWrapperRenderer.primaryRenderer.playlistPanelVideoRenderer;
    if (wrapped && wrapped.videoId) {
      return wrapped;
    }
    if (typeof rawItem.videoId === "string" && rawItem.videoId) {
      return rawItem;
    }
    return null;
  }

  function buildQueueEntry(panelVideo, isAutomixFlag, isSelectedFlag) {
    return {
      playlistPanelVideoRenderer: Object.assign({}, panelVideo, {
        selected: Boolean(isSelectedFlag),
        betterytmIsAutomix: Boolean(isAutomixFlag),
      }),
    };
  }

  function listContainsVideoId(items, targetVideoId) {
    if (!targetVideoId) return true;
    for (const rawItem of items) {
      const panelVideo = unwrapPanelVideoRenderer(rawItem);
      if (panelVideo && panelVideo.videoId === targetVideoId) {
        return true;
      }
    }
    return false;
  }

  function readQueueStateFromPolymer(activeVideoId) {
    const queueElement = document.querySelector("ytmusic-player-queue");
    const appElement = document.querySelector("ytmusic-app");
    const candidates = [];

    if (queueElement) {
      try {
        if (queueElement.queue && queueElement.queue.store && typeof queueElement.queue.store.getState === "function") {
          const state = queueElement.queue.store.getState();
          if (state && state.queue) candidates.push(state.queue);
        }
      } catch (_error) {}
      try {
        if (queueElement.queue && typeof queueElement.queue.getState === "function") {
          const state = queueElement.queue.getState();
          if (state && state.queue) candidates.push(state.queue);
        }
      } catch (_error) {}
      try {
        if (queueElement.store && typeof queueElement.store.getState === "function") {
          const state = queueElement.store.getState();
          if (state && state.queue) candidates.push(state.queue);
        }
      } catch (_error) {}
      if (queueElement.queue) candidates.push(queueElement.queue);
      if (queueElement.queue_) candidates.push(queueElement.queue_);
      if (queueElement.data) candidates.push(queueElement.data);
    }

    if (appElement) {
      try {
        if (appElement.store && typeof appElement.store.getState === "function") {
          const state = appElement.store.getState();
          if (state && state.queue) candidates.push(state.queue);
        }
      } catch (_error) {}
    }

    let bestPrimary = [];
    let bestPrimaryMatchesTarget = false;
    let bestAutomix = [];
    let bestSelectedIndex = -1;

    for (const candidate of candidates) {
      if (!candidate || typeof candidate !== "object") continue;
      const items = Array.isArray(candidate.items)
        ? candidate.items
        : Array.isArray(candidate.contents)
          ? candidate.contents
          : [];
      const automix = Array.isArray(candidate.automixItems) ? candidate.automixItems : [];
      const selectedIdx =
        typeof candidate.selectedItemIndex === "number" ? candidate.selectedItemIndex : -1;
      const matchesTarget = items.length > 0 && listContainsVideoId(items, activeVideoId);

      const shouldReplacePrimary =
        (matchesTarget && !bestPrimaryMatchesTarget) ||
        (matchesTarget === bestPrimaryMatchesTarget && items.length > bestPrimary.length);
      if (shouldReplacePrimary) {
        bestPrimary = items;
        bestPrimaryMatchesTarget = matchesTarget;
        if (selectedIdx >= 0) bestSelectedIndex = selectedIdx;
      }
      if (automix.length > bestAutomix.length && (!activeVideoId || matchesTarget || items.length === 0)) {
        bestAutomix = automix;
      }
    }

    return {
      primaryItems: bestPrimary,
      automixItems: bestAutomix,
      selectedItemIndex: bestSelectedIndex,
    };
  }

  function isCounterpartQueueItem(element) {
    if (!element) return true;
    if (element.hidden) return true;
    if (
      element.closest &&
      element.closest(
        "#counterpart-renderer, .counterpart-renderer, [slot='counterpart'], ytmusic-player-queue-item-wrapper #counterpart-renderer"
      )
    ) {
      return true;
    }
    try {
      const style = window.getComputedStyle ? window.getComputedStyle(element) : null;
      if (style && (style.display === "none" || style.visibility === "hidden")) {
        return true;
      }
    } catch (_error) {
      // Ignore computed style failure
    }
    return false;
  }

  function readDomQueueItemEntry(element, isAutomixItem) {
    if (isCounterpartQueueItem(element)) return null;

    const data = element.data || (element.__data && element.__data.data) || null;
    const videoId = extractQueueItemVideoId(element);
    if (!videoId) return null;

    const titleEl = element.querySelector(".song-title");
    const bylineEl = element.querySelector(".byline");
    const durationEl = element.querySelector(".duration");
    const imgEl = element.querySelector("img");

    const titleText =
      (titleEl && titleEl.textContent && titleEl.textContent.trim()) ||
      (data && data.title && Array.isArray(data.title.runs)
        ? data.title.runs.map(function (run) { return run.text || ""; }).join("")
        : "");
    if (!titleText) return null;

    const artistText =
      (bylineEl && bylineEl.textContent && bylineEl.textContent.trim()) ||
      (data && data.longBylineText && Array.isArray(data.longBylineText.runs)
        ? data.longBylineText.runs.map(function (run) { return run.text || ""; }).join("")
        : "");
    const durationText =
      (durationEl && durationEl.textContent && durationEl.textContent.trim()) ||
      (data && data.lengthText && Array.isArray(data.lengthText.runs)
        ? data.lengthText.runs.map(function (run) { return run.text || ""; }).join("")
        : "");
    const artworkUrl =
      (imgEl && imgEl.src) ||
      (data &&
        data.thumbnail &&
        Array.isArray(data.thumbnail.thumbnails) &&
        data.thumbnail.thumbnails.length > 0
        ? data.thumbnail.thumbnails[data.thumbnail.thumbnails.length - 1].url || ""
        : "");
    const isSelected = Boolean(
      element.hasAttribute("selected") || (data && data.selected)
    );

    const existingNav = data && data.navigationEndpoint ? data.navigationEndpoint : undefined;
    return {
      playlistPanelVideoRenderer: {
        videoId: videoId,
        title: { runs: [{ text: titleText }] },
        longBylineText: { runs: [{ text: artistText }] },
        lengthText: { runs: [{ text: durationText }] },
        thumbnail: artworkUrl ? { thumbnails: [{ url: artworkUrl }] } : undefined,
        navigationEndpoint: existingNav,
        selected: isSelected,
        betterytmIsAutomix: Boolean(isAutomixItem),
      },
    };
  }

  function readQueueItemsFromDom(activeVideoId) {
    // 1. Read DOM rows separated into primary (#contents) and automix (#automix-contents)
    const domPrimaryElements = Array.from(
      document.querySelectorAll("ytmusic-player-queue #contents ytmusic-player-queue-item")
    );
    const domAutomixElements = Array.from(
      document.querySelectorAll("ytmusic-player-queue #automix-contents ytmusic-player-queue-item")
    );
    const fallbackElements =
      domPrimaryElements.length === 0 && domAutomixElements.length === 0
        ? Array.from(document.querySelectorAll("ytmusic-player-queue ytmusic-player-queue-item, ytmusic-player-queue-item"))
        : [];

    const domPrimary = [];
    const domAutomix = [];
    const seenDomPrimary = new Set();
    const seenDomAutomix = new Set();

    const primarySource = domPrimaryElements.length > 0 ? domPrimaryElements : fallbackElements;
    for (const element of primarySource) {
      const isAutomix = Boolean(element.closest && element.closest("#automix-contents"));
      const entry = readDomQueueItemEntry(element, isAutomix);
      if (!entry) continue;
      const vid = entry.playlistPanelVideoRenderer.videoId;
      if (isAutomix) {
        if (seenDomAutomix.has(vid)) continue;
        seenDomAutomix.add(vid);
        domAutomix.push(entry);
      } else {
        if (seenDomPrimary.has(vid)) continue;
        seenDomPrimary.add(vid);
        domPrimary.push(entry);
      }
    }

    for (const element of domAutomixElements) {
      const entry = readDomQueueItemEntry(element, true);
      if (!entry) continue;
      const vid = entry.playlistPanelVideoRenderer.videoId;
      if (seenDomAutomix.has(vid)) continue;
      seenDomAutomix.add(vid);
      domAutomix.push(entry);
    }

    // 2. Always read Polymer/Redux store so automixItems and non-rendered playlist tracks are never missed
    const polymerState = readQueueStateFromPolymer(activeVideoId);
    const polymerPrimary = [];
    const polymerAutomix = [];
    const seenPolyPrimary = new Set();
    const seenPolyAutomix = new Set();

    polymerState.primaryItems.forEach(function (rawItem, itemIndex) {
      const panelVideo = unwrapPanelVideoRenderer(rawItem);
      if (!panelVideo || seenPolyPrimary.has(panelVideo.videoId)) return;
      seenPolyPrimary.add(panelVideo.videoId);
      const isSelected = activeVideoId
        ? panelVideo.videoId === activeVideoId
        : Boolean(panelVideo.selected) || itemIndex === polymerState.selectedItemIndex;
      polymerPrimary.push(buildQueueEntry(panelVideo, false, isSelected));
    });

    polymerState.automixItems.forEach(function (rawItem) {
      const panelVideo = unwrapPanelVideoRenderer(rawItem);
      if (!panelVideo || seenPolyAutomix.has(panelVideo.videoId)) return;
      seenPolyAutomix.add(panelVideo.videoId);
      const isSelected = activeVideoId
        ? panelVideo.videoId === activeVideoId
        : Boolean(panelVideo.selected);
      polymerAutomix.push(buildQueueEntry(panelVideo, true, isSelected));
    });

    // Prefer whichever source matches activeVideoId and has the fuller primary list, and ALWAYS merge automix items
    const polymerMatchesTarget =
      polymerPrimary.length > 0 &&
      (!activeVideoId ||
        polymerPrimary.some(function (entry) {
          return entry.playlistPanelVideoRenderer.videoId === activeVideoId;
        }));
    const domMatchesTarget =
      domPrimary.length > 0 &&
      (!activeVideoId ||
        domPrimary.some(function (entry) {
          return entry.playlistPanelVideoRenderer.videoId === activeVideoId;
        }));
    const chosenPrimary =
      polymerMatchesTarget && !domMatchesTarget
        ? polymerPrimary
        : domMatchesTarget && !polymerMatchesTarget
          ? domPrimary
          : polymerPrimary.length >= domPrimary.length
            ? polymerPrimary
            : domPrimary;
    const chosenAutomix = polymerAutomix.length >= domAutomix.length ? polymerAutomix : domAutomix;

    const merged = [];
    const seenAll = new Set();
    for (const entry of chosenPrimary) {
      const vid = entry.playlistPanelVideoRenderer.videoId;
      if (seenAll.has(vid)) continue;
      seenAll.add(vid);
      merged.push(entry);
    }
    for (const entry of chosenAutomix) {
      const vid = entry.playlistPanelVideoRenderer.videoId;
      if (seenAll.has(vid)) continue;
      seenAll.add(vid);
      merged.push(entry);
    }

    return {
      contents: merged,
      primaryCount: chosenPrimary.length,
      hasAutomix: chosenAutomix.length > 0,
    };
  }

  function buildQueueSignature(contents, activeVideoId) {
    return (
      (activeVideoId || "") +
      "|" +
      contents
        .map(function (entry) {
          const panel = entry.playlistPanelVideoRenderer;
          return (panel.betterytmIsAutomix ? "A:" : "P:") + panel.videoId + (panel.selected ? "*" : "");
        })
        .join(",")
    );
  }

  function emitDomQueueIfAvailable(targetVideoId, forceEmit) {
    observeRealYtmQueue();
    const resolvedId = targetVideoId || readVideoIdFromUrl();
    const result = readQueueItemsFromDom(resolvedId);
    const contents = result.contents;
    if (contents.length === 0) {
      return { emitted: false, count: 0, hasAutomix: false };
    }

    const containsTarget =
      !resolvedId ||
      contents.some(function (entry) {
        return (
          entry &&
          entry.playlistPanelVideoRenderer &&
          entry.playlistPanelVideoRenderer.videoId === resolvedId
        );
      });

    // Stale queue from a previous playlist doesn't contain the newly playing song
    if (!containsTarget) {
      return { emitted: false, count: 0, hasAutomix: false };
    }

    // Never emit a premature 1-item snapshot while a playlist is still loading
    if (contents.length <= 1 && (lastRequestedPlaylistId || lastNextTrackCount > 1)) {
      return { emitted: false, count: contents.length, hasAutomix: result.hasAutomix };
    }

    // Never overwrite a real multi-item queue with a partial 1-item DOM snapshot
    if (contents.length <= 1 && lastNextForVideoId === resolvedId && lastNextTrackCount > 1) {
      return { emitted: false, count: contents.length, hasAutomix: result.hasAutomix };
    }

    const signature = buildQueueSignature(contents, resolvedId);
    if (!forceEmit && signature === lastEmittedQueueSignature) {
      return { emitted: true, count: contents.length, hasAutomix: result.hasAutomix };
    }

    // Inside a locked queue, only re-emit if new automix items appeared
    if (isQueueLocked && resolvedId && lockedQueueVideoIds.has(resolvedId)) {
      const hasNewAutomix = contents.some(function (entry) {
        const panel = entry.playlistPanelVideoRenderer;
        return panel.betterytmIsAutomix && !lockedQueueVideoIds.has(panel.videoId);
      });
      if (!forceEmit && !hasNewAutomix) {
        return { emitted: false, count: contents.length, hasAutomix: result.hasAutomix };
      }
    }

    lastEmittedQueueSignature = signature;
    if (contents.length > 1) {
      lastNextForVideoId = resolvedId || lastNextForVideoId;
      lastNextTrackCount = Math.max(lastNextTrackCount, contents.length);
      isQueueLocked = true;
      for (const entry of contents) {
        const vid = entry.playlistPanelVideoRenderer && entry.playlistPanelVideoRenderer.videoId;
        if (vid) lockedQueueVideoIds.add(vid);
      }
    }

    invokeTauri("ytm_report_innertube", {
      report: {
        endpoint: "next",
        requestTag: "next",
        browseId: null,
        query: null,
        error: null,
        payload: {
          contents: {
            singleColumnMusicWatchNextResultsRenderer: {
              tabbedRenderer: {
                watchNextTabbedResultsRenderer: {
                  tabs: [
                    {
                      tabRenderer: {
                        content: {
                          musicQueueRenderer: {
                            content: {
                              playlistPanelRenderer: {
                                contents: contents,
                                betterytmSource: "dom",
                              },
                            },
                          },
                        },
                      },
                    },
                  ],
                },
              },
            },
          },
        },
      },
    });
    return { emitted: true, count: contents.length, hasAutomix: result.hasAutomix };
  }

  function scheduleQueueSync(targetVideoId) {
    clearQueueRetryTimers();
    const expectedVideoId = targetVideoId || "";
    const delays = [350, 900, 1700, 2800, 4200];

    delays.forEach(function (delayMs) {
      const timerId = setTimeout(function () {
        const activeId = readVideoIdFromUrl() || expectedVideoId;
        if (expectedVideoId && lastObservedVideoId && lastObservedVideoId !== expectedVideoId) {
          return;
        }
        const status = emitDomQueueIfAvailable(activeId, false);
        if (status.count > 1 && status.hasAutomix) {
          clearQueueRetryTimers();
          return;
        }
        // Only issue a single fallback /next call at 1700ms if YTM still hasn't delivered the queue
        if (delayMs === 1700 && status.count <= 1 && activeId) {
          const alreadyHaveFullApiNext =
            lastNextForVideoId === activeId && lastNextTrackCount > 1;
          if (!alreadyHaveFullApiNext) {
            const playlistId = readActivePlaylistId();
            callInnertube(
              "next",
              playlistId
                ? { videoId: activeId, playlistId: playlistId }
                : { videoId: activeId },
              "next"
            );
          }
        }
      }, delayMs);
      queueRetryTimers.push(timerId);
    });
  }

  function extractAutomixEndpointFromNextPayload(payload) {
    try {
      const tabs =
        payload &&
        payload.contents &&
        payload.contents.singleColumnMusicWatchNextResultsRenderer &&
        payload.contents.singleColumnMusicWatchNextResultsRenderer.tabbedRenderer &&
        payload.contents.singleColumnMusicWatchNextResultsRenderer.tabbedRenderer
          .watchNextTabbedResultsRenderer &&
        payload.contents.singleColumnMusicWatchNextResultsRenderer.tabbedRenderer
          .watchNextTabbedResultsRenderer.tabs;
      if (!Array.isArray(tabs)) return null;
      for (const tab of tabs) {
        const contents =
          tab &&
          tab.tabRenderer &&
          tab.tabRenderer.content &&
          tab.tabRenderer.content.musicQueueRenderer &&
          tab.tabRenderer.content.musicQueueRenderer.content &&
          tab.tabRenderer.content.musicQueueRenderer.content.playlistPanelRenderer &&
          tab.tabRenderer.content.musicQueueRenderer.content.playlistPanelRenderer.contents;
        if (!Array.isArray(contents)) continue;
        for (const item of contents) {
          const automix = item && item.automixPreviewVideoRenderer;
          const watchPlaylist =
            automix &&
            automix.content &&
            automix.content.automixPlaylistVideoRenderer &&
            automix.content.automixPlaylistVideoRenderer.navigationEndpoint &&
            automix.content.automixPlaylistVideoRenderer.navigationEndpoint.watchPlaylistEndpoint;
          if (watchPlaylist && typeof watchPlaylist.playlistId === "string") {
            return {
              playlistId: watchPlaylist.playlistId,
              params: typeof watchPlaylist.params === "string" ? watchPlaylist.params : undefined,
            };
          }
        }
      }
    } catch (_error) {
      // Ignore malformed automix node
    }
    return null;
  }

  function countTracksInNextPayload(payload) {
    let count = 0;
    try {
      const tabs =
        payload &&
        payload.contents &&
        payload.contents.singleColumnMusicWatchNextResultsRenderer &&
        payload.contents.singleColumnMusicWatchNextResultsRenderer.tabbedRenderer &&
        payload.contents.singleColumnMusicWatchNextResultsRenderer.tabbedRenderer
          .watchNextTabbedResultsRenderer &&
        payload.contents.singleColumnMusicWatchNextResultsRenderer.tabbedRenderer
          .watchNextTabbedResultsRenderer.tabs;
      if (!Array.isArray(tabs)) return 0;
      for (const tab of tabs) {
        const contents =
          tab &&
          tab.tabRenderer &&
          tab.tabRenderer.content &&
          tab.tabRenderer.content.musicQueueRenderer &&
          tab.tabRenderer.content.musicQueueRenderer.content &&
          tab.tabRenderer.content.musicQueueRenderer.content.playlistPanelRenderer &&
          tab.tabRenderer.content.musicQueueRenderer.content.playlistPanelRenderer.contents;
        if (!Array.isArray(contents)) continue;
        for (const item of contents) {
          const panelVideo =
            (item && item.playlistPanelVideoRenderer) ||
            (item &&
              item.playlistPanelVideoWrapperRenderer &&
              item.playlistPanelVideoWrapperRenderer.primaryRenderer &&
              item.playlistPanelVideoWrapperRenderer.primaryRenderer.playlistPanelVideoRenderer);
          if (panelVideo && panelVideo.videoId) count += 1;
        }
      }
    } catch (_error) {
      // Ignore
    }
    return count;
  }

  function observeRealYtmQueue() {
    if (window.__BETTERYTM_QUEUE_OBSERVER__) return;
    const queueElement = document.querySelector("ytmusic-player-queue");
    if (!queueElement || typeof MutationObserver !== "function") return;

    let debounceTimer = null;
    const observer = new MutationObserver(function () {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(function () {
        debounceTimer = null;
        const activeId = readVideoIdFromUrl();
        emitDomQueueIfAvailable(activeId, false);
      }, 280);
    });
    observer.observe(queueElement, { childList: true, subtree: true });
    window.__BETTERYTM_QUEUE_OBSERVER__ = observer;
  }

  function recordNextPayloadVideoId(requestBody, payload) {
    const isContinuation = Boolean(
      payload &&
        payload.continuationContents &&
        payload.continuationContents.playlistPanelContinuation
    );
    if (isContinuation) {
      try {
        const contItems =
          payload.continuationContents.playlistPanelContinuation.contents || [];
        for (const rawItem of contItems) {
          const panel = unwrapPanelVideoRenderer(rawItem);
          if (panel && panel.videoId) lockedQueueVideoIds.add(panel.videoId);
        }
      } catch (_error) {}
      lastEmittedQueueSignature = "";
      return;
    }

    const fromBody =
      requestBody && typeof requestBody.videoId === "string" ? requestBody.videoId : "";
    const fromPayload = extractSelectedVideoIdFromNextPayload(payload);
    const resolved = fromPayload || fromBody;
    const count = countTracksInNextPayload(payload);

    if (resolved) {
      if (count > 1 || !lastRequestedPlaylistId) {
        lastNextForVideoId = resolved;
        lastNextTrackCount = count;
        lastEmittedQueueSignature = "";
      }
      if (count > 1 && !isQueueLocked) {
        isQueueLocked = true;
        try {
          const tabs =
            payload.contents.singleColumnMusicWatchNextResultsRenderer.tabbedRenderer
              .watchNextTabbedResultsRenderer.tabs;
          for (const tab of tabs) {
            const contents =
              tab &&
              tab.tabRenderer &&
              tab.tabRenderer.content &&
              tab.tabRenderer.content.musicQueueRenderer &&
              tab.tabRenderer.content.musicQueueRenderer.content &&
              tab.tabRenderer.content.musicQueueRenderer.content.playlistPanelRenderer &&
              tab.tabRenderer.content.musicQueueRenderer.content.playlistPanelRenderer.contents;
            if (!Array.isArray(contents)) continue;
            for (const entry of contents) {
              const panel = unwrapPanelVideoRenderer(entry);
              if (panel && panel.videoId) lockedQueueVideoIds.add(panel.videoId);
            }
          }
        } catch (_error) {}
      }
    }
  }

  const originalFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const requestUrl = typeof input === "string" ? input : input && input.url ? input.url : "";
    const endpointMeta = extractEndpointName(requestUrl);
    const metaResult = endpointMeta
      ? captureRequestMetadata(init, input, endpointMeta.key)
      : { parsedBody: null, pendingBody: null };

    const response = await originalFetch(input, init);

    if (endpointMeta && response && (response.status === 401 || response.status === 403)) {
      resetCapturedAuth();
    }

    // "player" requests only supply auth context; no window uses their payload
    if (endpointMeta && endpointMeta.endpoint !== "player" && response && response.ok) {
      const cloned = response.clone();
      Promise.all([
        cloned.json(),
        metaResult.parsedBody ? Promise.resolve(metaResult.parsedBody) : metaResult.pendingBody,
      ])
        .then(function (results) {
          const payload = results[0];
          const requestBody = results[1];
          const requestTag = inferRequestTag(endpointMeta.endpoint, requestBody);
          if (endpointMeta.endpoint === "next") {
            recordNextPayloadVideoId(requestBody, payload);
          }
          invokeTauri("ytm_report_innertube", {
            report: {
              endpoint: endpointMeta.endpoint,
              requestTag: requestTag,
              browseId: requestBody && requestBody.browseId ? requestBody.browseId : null,
              query: requestBody && requestBody.query ? requestBody.query : null,
              error: null,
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
    const sapisid =
      readCookie("SAPISID") ||
      readCookie("__Secure-3PAPISID") ||
      readCookie("__Secure-1PAPISID");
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

  function reportInnertubeError(endpoint, body, requestTag, message) {
    invokeTauri("ytm_report_innertube", {
      report: {
        endpoint: endpoint,
        requestTag: requestTag || inferRequestTag(endpoint, body),
        browseId: body && body.browseId ? body.browseId : null,
        query: body && body.query ? body.query : null,
        error: String(message || "Request failed"),
        payload: null,
      },
    });
  }

  const INNERTUBE_TIMEOUT_MS = 15000;

  function resetCapturedAuth() {
    capturedAuth.headers = {};
    capturedAuth.context = null;
    capturedAuth.apiKey = null;
  }

  async function waitForInnertubeConfig() {
    const maxAttempts = 30;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      // Prefer live ytcfg values over captured startup values so rotations apply immediately
      const apiKey = getYtcfgValue("INNERTUBE_API_KEY") || capturedAuth.apiKey;
      const context = getYtcfgValue("INNERTUBE_CONTEXT") || capturedAuth.context;
      if (apiKey && context) {
        return { apiKey: apiKey, context: context };
      }
      const delayMs = attempt < 15 ? 100 : 250;
      await new Promise(function (resolve) {
        setTimeout(resolve, delayMs);
      });
    }
    return { apiKey: null, context: null };
  }

  function buildInnertubeHeaders(config) {
    const headers = Object.assign({}, capturedAuth.headers);
    headers["content-type"] = "application/json";
    headers["x-origin"] = "https://music.youtube.com";

    const clientName =
      getYtcfgValue("INNERTUBE_CONTEXT_CLIENT_NAME") ||
      headers["x-youtube-client-name"] ||
      "67";
    headers["x-youtube-client-name"] = String(clientName);

    const clientVersion =
      getYtcfgValue("INNERTUBE_CLIENT_VERSION") ||
      (config.context.client && config.context.client.clientVersion) ||
      headers["x-youtube-client-version"] ||
      "1.20250101.01.00";
    headers["x-youtube-client-version"] = String(clientVersion);

    const visitorData =
      getYtcfgValue("VISITOR_DATA") ||
      (config.context.client && config.context.client.visitorData) ||
      headers["x-goog-visitor-id"];
    if (visitorData) {
      headers["x-goog-visitor-id"] = String(visitorData);
    }

    const sessionIndex = getYtcfgValue("SESSION_INDEX");
    if (sessionIndex !== null && sessionIndex !== undefined && sessionIndex !== "") {
      headers["x-goog-authuser"] = String(sessionIndex);
    }

    const delegatedId = getYtcfgValue("DELEGATED_SESSION_ID");
    if (delegatedId) {
      headers["x-goog-pageid"] = String(delegatedId);
    }

    const loggedIn = getYtcfgValue("LOGGED_IN");
    if (typeof loggedIn === "boolean") {
      headers["x-youtube-bootstrap-logged-in"] = String(loggedIn);
    }

    return headers;
  }

  async function callInnertube(endpoint, body, requestTag, isRetry) {
    const resolvedTag = requestTag || inferRequestTag(endpoint, body);
    let timeoutId = null;
    try {
      const config = await waitForInnertubeConfig();
      if (!config.apiKey || !config.context) {
        reportInnertubeError(
          endpoint,
          body,
          resolvedTag,
          "YouTube Music engine is still initializing. Wait a moment and try again."
        );
        return;
      }

      const headers = buildInnertubeHeaders(config);
      const auth = await buildSapisidAuthorization();
      if (auth) {
        headers["authorization"] = auth;
      } else {
        delete headers["authorization"];
      }

      const requestPayload = { context: config.context };
      for (const [key, value] of Object.entries(body || {})) {
        if (value !== undefined && value !== null) {
          requestPayload[key] = value;
        }
      }

      const abortController =
        typeof AbortController === "function" ? new AbortController() : null;
      if (abortController) {
        timeoutId = setTimeout(function () {
          abortController.abort();
        }, INNERTUBE_TIMEOUT_MS);
      }

      const response = await originalFetch(
        `https://music.youtube.com/youtubei/v1/${endpoint}?key=${encodeURIComponent(config.apiKey)}&prettyPrint=false`,
        {
          method: "POST",
          credentials: "include",
          headers: headers,
          body: JSON.stringify(requestPayload),
          signal: abortController ? abortController.signal : undefined,
        }
      );

      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }

      if (!response.ok) {
        const isMutation =
          endpoint === "playlist/create" ||
          endpoint === "playlist/delete" ||
          endpoint === "browse/edit_playlist" ||
          endpoint.startsWith("like/") ||
          endpoint.startsWith("subscription/");
        const shouldRetry =
          !isRetry &&
          (response.status === 401 ||
            response.status === 403 ||
            (!isMutation && response.status === 400));
        if (shouldRetry) {
          resetCapturedAuth();
          return callInnertube(endpoint, body, resolvedTag, true);
        }
        reportInnertubeError(
          endpoint,
          body,
          resolvedTag,
          `YouTube Music returned HTTP ${response.status}.`
        );
        return;
      }

      const payload = await response.json();
      if (endpoint === "next") {
        recordNextPayloadVideoId(body, payload);
      }
      invokeTauri("ytm_report_innertube", {
        report: {
          endpoint: endpoint,
          requestTag: resolvedTag,
          browseId: body && body.browseId ? body.browseId : null,
          query: body && body.query ? body.query : null,
          error: null,
          payload: payload,
        },
      });
    } catch (error) {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      const isTimeout = error && error.name === "AbortError";
      reportInnertubeError(
        endpoint,
        body,
        resolvedTag,
        isTimeout
          ? "Request to YouTube Music timed out."
          : error && error.message
            ? error.message
            : "Failed to reach YouTube Music."
      );
    }
  }

  function getVideoElement() {
    const video =
      document.querySelector("video.html5-main-video") || document.querySelector("video");
    if (video && video !== boundVideo) {
      boundVideo = video;
      const savedVolume = readSavedVolume();
      if (savedVolume !== null) {
        applyVolumeToEngine(savedVolume, false);
      }
      const events = ["play", "playing", "pause", "loadedmetadata", "durationchange", "volumechange", "seeked"];
      for (const eventName of events) {
        video.addEventListener(eventName, function () {
          if (eventName === "loadedmetadata" || eventName === "play" || eventName === "playing") {
            applyPlaybackRate(video);
            ensureAudioGraph(video);
            if (
              audioContext &&
              audioContext.state === "suspended" &&
              (eventName === "play" || eventName === "playing")
            ) {
              audioContext.resume().catch(function () {});
            }
          }
          if (eventName === "volumechange") {
            if (isInternalVolumeReset) return;
            if (outputGainNode && audioContext) {
              // Never copy YTM's internal volume back into desiredVolume (prevents double-attenuation)
              if (video.muted || video.volume < 0.999) {
                isInternalVolumeReset = true;
                video.volume = 1;
                video.muted = false;
                isInternalVolumeReset = false;
              }
              return;
            }
          }
          emitPlaybackState(true);
        });
      }
      video.addEventListener("timeupdate", function () {
        emitPlaybackState(false);
      });
      applyPlaybackRate(video);
      if (needsAudioGraph()) {
        ensureAudioGraph(video);
      }
    }
    return video;
  }

  function extractBrowseIdFromHref(href) {
    if (!href) return null;
    try {
      const parsed = new URL(href, window.location.origin);
      const channelMatch = parsed.pathname.match(/^\/channel\/([a-zA-Z0-9_-]+)/);
      if (channelMatch) return channelMatch[1];
      const browseMatch = parsed.pathname.match(/^\/browse\/([a-zA-Z0-9_-]+)/);
      if (browseMatch) return browseMatch[1];
    } catch (_error) {
      // Ignore invalid link
    }
    return null;
  }

  function readDomFallbackTrack() {
    const bar = document.querySelector("ytmusic-player-bar");
    if (!bar) {
      return {
        title: "",
        artist: "",
        album: "",
        releaseYear: null,
        artistBrowseId: null,
        albumBrowseId: null,
        artworkUrl: "",
      };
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
    const releaseYear = bylineParts[2] || null;

    let artistBrowseId = null;
    let albumBrowseId = null;
    if (bylineEl) {
      const links = Array.from(bylineEl.querySelectorAll("a[href]"));
      for (const link of links) {
        const browseId = extractBrowseIdFromHref(link.getAttribute("href"));
        if (!browseId) continue;
        if (!artistBrowseId && browseId.startsWith("UC")) {
          artistBrowseId = browseId;
        } else if (!albumBrowseId && browseId.startsWith("MPREb")) {
          albumBrowseId = browseId;
        }
      }
      if (!artistBrowseId && links[0]) {
        artistBrowseId = extractBrowseIdFromHref(links[0].getAttribute("href"));
      }
      if (!albumBrowseId && links[1]) {
        albumBrowseId = extractBrowseIdFromHref(links[1].getAttribute("href"));
      }
    }

    const artworkUrl = imgEl && imgEl.src ? imgEl.src : "";
    return { title, artist, album, releaseYear, artistBrowseId, albumBrowseId, artworkUrl };
  }

  function readTransportFlags() {
    const bar = document.querySelector("ytmusic-player-bar");
    const autoplayToggle = document.querySelector(
      "ytmusic-player-queue #automix-toggle, ytmusic-player-queue tp-yt-paper-toggle-button, ytmusic-player-queue [role='switch']"
    );
    const autoplayEnabled = autoplayToggle
      ? autoplayToggle.hasAttribute("checked") || autoplayToggle.getAttribute("aria-checked") === "true"
      : true;

    if (!bar) {
      return {
        likeStatus: "INDIFFERENT",
        repeatMode: "NONE",
        shuffleEnabled: false,
        autoplayEnabled,
      };
    }

    const likeRenderer = bar.querySelector("ytmusic-like-button-renderer");
    const likeStatus = likeRenderer
      ? likeRenderer.getAttribute("like-status") || "INDIFFERENT"
      : "INDIFFERENT";

    const attrRepeatMode = bar.getAttribute("repeat-mode");
    let repeatMode = "NONE";
    if (attrRepeatMode === "NONE" || attrRepeatMode === "ALL" || attrRepeatMode === "ONE") {
      repeatMode = attrRepeatMode;
    } else {
      const repeatButton = bar.querySelector("tp-yt-paper-icon-button.repeat, button.repeat, .repeat");
      const repeatLabel = repeatButton
        ? (repeatButton.getAttribute("aria-label") || repeatButton.getAttribute("title") || "").toLowerCase()
        : "";
      if (repeatLabel.includes("one")) {
        repeatMode = "ONE";
      } else if (repeatLabel.includes("all")) {
        repeatMode = "ALL";
      }
    }

    const shuffleButton = bar.querySelector("tp-yt-paper-icon-button.shuffle, button.shuffle, .shuffle");
    const shuffleEnabled = shuffleButton
      ? shuffleButton.getAttribute("aria-pressed") === "true"
      : false;

    return {
      likeStatus,
      repeatMode,
      shuffleEnabled,
      autoplayEnabled,
    };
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

  function parseClockSeconds(rawText) {
    const trimmed = String(rawText || "").trim();
    if (!trimmed) return null;
    const parts = trimmed.split(":").map(function (segment) {
      return Number(segment.trim());
    });
    if (parts.some(function (value) { return !Number.isFinite(value) || value < 0; })) {
      return null;
    }
    if (parts.length === 2) {
      return parts[0] * 60 + parts[1];
    }
    if (parts.length === 3) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    return null;
  }

  function readTimeInfoFromBar() {
    const timeInfoEl = document.querySelector("ytmusic-player-bar .time-info");
    if (!timeInfoEl || !timeInfoEl.textContent) {
      return { currentTime: null, duration: null };
    }
    const parts = timeInfoEl.textContent.split("/");
    if (parts.length < 2) {
      return { currentTime: null, duration: null };
    }
    return {
      currentTime: parseClockSeconds(parts[0]),
      duration: parseClockSeconds(parts[1]),
    };
  }

  function readAccuratePlaybackTime(video) {
    const moviePlayer = document.getElementById("movie_player");
    const barTime = readTimeInfoFromBar();

    let apiCurrent = null;
    let apiDuration = null;
    if (moviePlayer) {
      try {
        if (typeof moviePlayer.getCurrentTime === "function") {
          const rawCurrent = moviePlayer.getCurrentTime();
          if (Number.isFinite(rawCurrent) && rawCurrent >= 0) {
            apiCurrent = rawCurrent;
          }
        }
        if (typeof moviePlayer.getDuration === "function") {
          const rawDuration = moviePlayer.getDuration();
          if (Number.isFinite(rawDuration) && rawDuration > 0) {
            apiDuration = rawDuration;
          }
        }
      } catch (_error) {
        // Ignore movie_player access failure
      }
    }

    const videoDuration =
      video && Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    const videoCurrent =
      video && Number.isFinite(video.currentTime) && video.currentTime >= 0 ? video.currentTime : 0;

    // Prefer bar/API duration to avoid YouTube MSE gapless autoplay returning combined duration
    let duration = 0;
    if (barTime.duration !== null && barTime.duration > 0) {
      duration = barTime.duration;
    } else if (apiDuration !== null && apiDuration > 0) {
      duration = apiDuration;
    } else {
      duration = videoDuration;
    }

    let currentTime = apiCurrent !== null ? apiCurrent : videoCurrent;
    const recentSeekActive =
      lastSeekTarget !== null && Date.now() - lastSeekTarget.timestampMs < 2000;
    if (recentSeekActive) {
      if (
        barTime.currentTime !== null &&
        Math.abs(barTime.currentTime - lastSeekTarget.seconds) <= 3
      ) {
        lastSeekTarget = null;
      } else if (apiCurrent === null || Math.abs(apiCurrent - lastSeekTarget.seconds) > 3) {
        currentTime = lastSeekTarget.seconds;
      } else {
        currentTime = apiCurrent;
      }
    } else if (barTime.currentTime !== null && Math.abs(currentTime - barTime.currentTime) > 3) {
      currentTime = barTime.currentTime;
    }
    if (duration > 0 && currentTime > duration) {
      currentTime = barTime.currentTime !== null ? Math.min(barTime.currentTime, duration) : 0;
    }

    return {
      currentTime: currentTime,
      duration: duration,
    };
  }

  function readVideoIdFromUrl() {
    const moviePlayer = document.getElementById("movie_player");
    if (moviePlayer && typeof moviePlayer.getVideoData === "function") {
      try {
        const data = moviePlayer.getVideoData();
        if (data && data.video_id) return data.video_id;
      } catch (_error) {
        // Ignore
      }
    }
    try {
      const url = new URL(window.location.href);
      const fromQuery = url.searchParams.get("v");
      if (fromQuery) return fromQuery;
    } catch (_error) {
      // Ignore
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

    const timing = readAccuratePlaybackTime(video);
    const duration = timing.duration;
    const currentTime = timing.currentTime;
    const isPlaying = video ? !video.paused && !video.ended : false;
    const volume = outputGainNode
      ? desiredVolume
      : video && Number.isFinite(video.volume)
        ? video.volume
        : 1;
    const isMuted = outputGainNode
      ? desiredMuted
      : video
        ? Boolean(video.muted)
        : false;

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
      releaseYear: domTrack.releaseYear,
      artistBrowseId: domTrack.artistBrowseId,
      albumBrowseId: domTrack.albumBrowseId,
      artworkUrl: artworkUrl,
      isPlaying: isPlaying,
      currentTime: currentTime,
      duration: duration,
      volume: volume,
      isMuted: isMuted,
      likeStatus: flags.likeStatus,
      repeatMode: flags.repeatMode,
      shuffleEnabled: flags.shuffleEnabled,
      autoplayEnabled: flags.autoplayEnabled,
      isSignedIn: detectSignedIn(),
      engineReady: Boolean(document.querySelector("ytmusic-app")),
      playbackRate: desiredPlaybackRate,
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
      ry: snapshot.releaseYear,
      ab: snapshot.artistBrowseId,
      alb: snapshot.albumBrowseId,
      art: snapshot.artworkUrl,
      p: snapshot.isPlaying,
      d: Math.round(snapshot.duration),
      vol: Math.round(snapshot.volume * 100),
      m: snapshot.isMuted,
      l: snapshot.likeStatus,
      r: snapshot.repeatMode,
      s: snapshot.shuffleEnabled,
      ap: snapshot.autoplayEnabled,
      auth: snapshot.isSignedIn,
      ready: snapshot.engineReady,
      pr: snapshot.playbackRate,
      ct: snapshot.isPlaying
        ? Math.round(snapshot.currentTime * 4)
        : Math.round(snapshot.currentTime * 10),
    });

    if (!force && signature === lastStateSignature) {
      return;
    }

    lastStateSignature = signature;
    lastProgressEmitMs = now;
    invokeTauri("ytm_report_state", { state: snapshot });

    if (snapshot.videoId && snapshot.videoId !== lastObservedVideoId) {
      lastObservedVideoId = snapshot.videoId;
      lastSeekTarget = null;
      // Don't re-fetch or wipe the queue when stepping to a song already in the locked queue
      if (!isQueueLocked || !lockedQueueVideoIds.has(snapshot.videoId)) {
        lastEmittedQueueSignature = "";
        scheduleQueueSync(snapshot.videoId);
      }
    }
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
    const app = document.querySelector("ytmusic-app");
    if (!app) {
      const url = new URL("https://music.youtube.com/watch");
      if (videoId) url.searchParams.set("v", videoId);
      if (playlistId) url.searchParams.set("list", playlistId);
      if (params) url.searchParams.set("params", params);
      window.location.assign(url.toString());
      return;
    }

    if (videoId) {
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
      return;
    }

    if (playlistId) {
      const watchPlaylistEndpoint = { playlistId: playlistId };
      if (params) watchPlaylistEndpoint.params = params;
      app.dispatchEvent(
        new CustomEvent("yt-navigate", {
          bubbles: true,
          composed: true,
          detail: {
            endpoint: {
              watchPlaylistEndpoint: watchPlaylistEndpoint,
            },
          },
        })
      );
    }
  }

  function extractQueueItemVideoId(element) {
    try {
      const playButton = element.querySelector("ytmusic-play-button-renderer");
      const candidates = [
        element.data,
        element.__data && element.__data.data,
        element.__dataHost && element.__dataHost.data,
        playButton && playButton.data,
      ];
      for (const candidate of candidates) {
        if (!candidate) continue;
        if (typeof candidate.videoId === "string" && candidate.videoId) {
          return candidate.videoId;
        }
        const nav = candidate.navigationEndpoint && candidate.navigationEndpoint.watchEndpoint;
        if (nav && typeof nav.videoId === "string" && nav.videoId) {
          return nav.videoId;
        }
        const playNav =
          candidate.playNavigationEndpoint && candidate.playNavigationEndpoint.watchEndpoint;
        if (playNav && typeof playNav.videoId === "string" && playNav.videoId) {
          return playNav.videoId;
        }
        const wrapped =
          candidate.playlistPanelVideoRenderer ||
          (candidate.playlistPanelVideoWrapperRenderer &&
            candidate.playlistPanelVideoWrapperRenderer.primaryRenderer &&
            candidate.playlistPanelVideoWrapperRenderer.primaryRenderer
              .playlistPanelVideoRenderer);
        if (wrapped && typeof wrapped.videoId === "string" && wrapped.videoId) {
          return wrapped.videoId;
        }
      }
      const link = element.querySelector("a[href*='watch?v='], a[href*='&v=']");
      if (link && link.href) {
        const parsed = new URL(link.href, window.location.origin);
        const videoFromLink = parsed.searchParams.get("v");
        if (videoFromLink) return videoFromLink;
      }
      const img = element.querySelector("img");
      if (img && img.src) {
        const thumbMatch = img.src.match(/\/vi\/([a-zA-Z0-9_-]{11})\//);
        if (thumbMatch) return thumbMatch[1];
      }
    } catch (_error) {
      // Ignore DOM inspection error
    }
    return "";
  }

  function clickQueueItemElement(element) {
    const trigger =
      element.querySelector("ytmusic-play-button-renderer #play-button") ||
      element.querySelector("ytmusic-play-button-renderer button") ||
      element.querySelector("ytmusic-play-button-renderer") ||
      element.querySelector(".song-title") ||
      element;
    if (trigger && typeof trigger.click === "function") {
      trigger.click();
      return true;
    }
    return false;
  }

  window.__BETTERYTM_CONTROL__ = function (action) {
    if (!action || !action.type) return;
    try {
      handleControlAction(action);
    } catch (error) {
      console.warn("[BetterYTM] Control action failed:", action.type, error);
    }
  };

  function handleControlAction(action) {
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
        const originVideoId = readVideoIdFromUrl();
        const originTime = readAccuratePlaybackTime(video).currentTime;
        lastSeekTarget = null;
        clickSelector([
          "ytmusic-player-bar .next-button",
          "ytmusic-player-bar tp-yt-paper-icon-button.next-button",
        ]);
        setTimeout(function () {
          const activeVideo = getVideoElement();
          const nextVideoId = readVideoIdFromUrl();
          if (originVideoId && nextVideoId && nextVideoId !== originVideoId && lastSeekTarget === null && originTime > 5) {
            const timing = readAccuratePlaybackTime(activeVideo);
            if (Math.abs(timing.currentTime - originTime) <= 2.5 && (timing.duration === 0 || timing.currentTime < timing.duration - 5)) {
              const moviePlayer = document.getElementById("movie_player");
              if (moviePlayer && typeof moviePlayer.seekTo === "function") {
                try {
                  moviePlayer.seekTo(0, true);
                } catch (_error) {}
              } else if (activeVideo) {
                activeVideo.currentTime = 0;
              }
            }
          }
          emitPlaybackState(true);
          emitDomQueueIfAvailable(nextVideoId, false);
        }, 350);
        break;
      }
      case "previous": {
        const originVideoId = readVideoIdFromUrl();
        const originTime = readAccuratePlaybackTime(video).currentTime;
        lastSeekTarget = null;
        clickSelector([
          "ytmusic-player-bar .previous-button",
          "ytmusic-player-bar tp-yt-paper-icon-button.previous-button",
        ]);
        setTimeout(function () {
          const activeVideo = getVideoElement();
          const nextVideoId = readVideoIdFromUrl();
          if (originVideoId && nextVideoId && nextVideoId !== originVideoId && lastSeekTarget === null && originTime > 5) {
            const timing = readAccuratePlaybackTime(activeVideo);
            if (Math.abs(timing.currentTime - originTime) <= 2.5 && (timing.duration === 0 || timing.currentTime < timing.duration - 5)) {
              const moviePlayer = document.getElementById("movie_player");
              if (moviePlayer && typeof moviePlayer.seekTo === "function") {
                try {
                  moviePlayer.seekTo(0, true);
                } catch (_error) {}
              } else if (activeVideo) {
                activeVideo.currentTime = 0;
              }
            }
          }
          emitPlaybackState(true);
          emitDomQueueIfAvailable(nextVideoId, false);
        }, 350);
        break;
      }
      case "seek": {
        if (typeof action.seconds === "number" && Number.isFinite(action.seconds)) {
          const timing = readAccuratePlaybackTime(video);
          const maxSeconds = timing.duration > 0 ? timing.duration : action.seconds;
          const clamped = Math.max(0, Math.min(action.seconds, maxSeconds));
          lastSeekTarget = { seconds: clamped, timestampMs: Date.now() };
          const moviePlayer = document.getElementById("movie_player");
          let sought = false;
          if (moviePlayer && typeof moviePlayer.seekTo === "function") {
            try {
              moviePlayer.seekTo(clamped, true);
              sought = true;
            } catch (_error) {
              // Fall back to raw video element
            }
          }
          if (!sought && video) {
            video.currentTime = clamped;
          }
          emitPlaybackState(true);
        }
        break;
      }
      case "setPlaybackRate": {
        if (typeof action.rate === "number" && Number.isFinite(action.rate)) {
          desiredPlaybackRate = Math.max(0.5, Math.min(2, action.rate));
          isPlaybackRateChosen = true;
          applyPlaybackRate(video);
          emitPlaybackState(true);
        }
        break;
      }
      case "setAudioFx": {
        const nextBands = Array.isArray(action.bands)
          ? EQ_FREQUENCIES.map(function (_freq, index) {
              const value = Number(action.bands[index]);
              return Number.isFinite(value) ? Math.max(-12, Math.min(12, value)) : 0;
            })
          : audioFxConfig.bands;
        audioFxConfig = {
          enabled: typeof action.enabled === "boolean" ? action.enabled : audioFxConfig.enabled,
          bands: nextBands,
          bassBoost:
            typeof action.bassBoost === "number" && Number.isFinite(action.bassBoost)
              ? Math.max(0, Math.min(10, action.bassBoost))
              : audioFxConfig.bassBoost,
        };
        try {
          window.localStorage.setItem(AUDIO_FX_STORAGE_KEY, JSON.stringify(audioFxConfig));
        } catch (_error) {}
        if (needsAudioGraph()) {
          ensureAudioGraph(video);
        } else {
          applyAudioFxToNodes();
        }
        break;
      }
      case "setVisualizerEnabled": {
        visualizerEnabled = Boolean(action.enabled);
        syncVisualizerLoop();
        break;
      }
      case "setVolume": {
        if (typeof action.volume === "number" && Number.isFinite(action.volume)) {
          const clamped = Math.max(0, Math.min(1, action.volume));
          applyVolumeToEngine(clamped, true);
          emitPlaybackState(true);
        }
        break;
      }
      case "toggleMute": {
        if (outputGainNode && audioContext) {
          desiredMuted = !desiredMuted;
          outputGainNode.gain.setTargetAtTime(desiredMuted ? 0 : desiredVolume, audioContext.currentTime, 0.02);
          emitPlaybackState(true);
        } else if (!clickSelector(["ytmusic-player-bar .volume", "ytmusic-player-bar tp-yt-paper-icon-button.volume"])) {
          if (video) video.muted = !video.muted;
          setTimeout(function () {
            emitPlaybackState(true);
          }, 60);
        } else {
          setTimeout(function () {
            emitPlaybackState(true);
          }, 60);
        }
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
        isQueueLocked = false;
        lockedQueueVideoIds = new Set();
        lastEmittedQueueSignature = "";
        clickSelector(["ytmusic-player-bar .shuffle"]);
        setTimeout(function () {
          emitPlaybackState(true);
          emitDomQueueIfAvailable(readVideoIdFromUrl(), true);
        }, 220);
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
        if (action.videoId || action.playlistId) {
          const normalizedPlaylistId = normalizePlaylistId(action.playlistId || "");
          lastRequestedPlaylistId = normalizedPlaylistId;
          lastSeekTarget = null;
          isQueueLocked = false;
          lockedQueueVideoIds = new Set();
          lastNextForVideoId = "";
          lastNextTrackCount = 0;
          lastEmittedQueueSignature = "";
          dispatchWatchNavigation(
            action.videoId || null,
            normalizedPlaylistId || null,
            action.params || null
          );
          setTimeout(function () {
            emitPlaybackState(true);
          }, 300);
          scheduleQueueSync(action.videoId || "");
        }
        break;
      }
      case "selectQueueIndex": {
        // Never unlock or reset the initial queue when pressing a song inside Up Next
        lastSeekTarget = null;
        isQueueLocked = true;
        if (action.videoId) {
          lockedQueueVideoIds.add(action.videoId);
        }
        const items = Array.from(
          document.querySelectorAll(
            "ytmusic-player-queue #contents ytmusic-player-queue-item, ytmusic-player-queue #automix-contents ytmusic-player-queue-item"
          )
        );
        const searchItems = (
          items.length > 0
            ? items
            : Array.from(document.querySelectorAll("ytmusic-player-queue ytmusic-player-queue-item, ytmusic-player-queue-item"))
        ).filter(function (element) {
          return !isCounterpartQueueItem(element);
        });

        let matchedElement = null;
        if (action.videoId && searchItems.length > 0) {
          const matches = [];
          searchItems.forEach(function (element, domIndex) {
            if (extractQueueItemVideoId(element) === action.videoId) {
              matches.push({ element: element, domIndex: domIndex });
            }
          });
          if (matches.length === 1) {
            matchedElement = matches[0].element;
          } else if (matches.length > 1) {
            const targetIndex = typeof action.index === "number" ? action.index : 0;
            matches.sort(function (left, right) {
              return Math.abs(left.domIndex - targetIndex) - Math.abs(right.domIndex - targetIndex);
            });
            matchedElement = matches[0].element;
          }
        }

        if (matchedElement && clickQueueItemElement(matchedElement)) {
          setTimeout(function () {
            emitPlaybackState(true);
          }, 180);
        } else if (action.videoId) {
          const fallbackPlaylistId =
            normalizePlaylistId(action.playlistId || "") || readActivePlaylistId() || null;
          dispatchWatchNavigation(action.videoId, fallbackPlaylistId, null);
          setTimeout(function () {
            emitPlaybackState(true);
          }, 300);
        }
        break;
      }
      case "likeSong": {
        if (action.videoId) {
          callInnertube("like/like", { target: { videoId: action.videoId } }, "song-like");
          if (readVideoIdFromUrl() === action.videoId) {
            setTimeout(function () { emitPlaybackState(true); }, 250);
          }
        }
        break;
      }
      case "unlikeSong": {
        if (action.videoId) {
          callInnertube("like/removelike", { target: { videoId: action.videoId } }, "song-like");
          if (readVideoIdFromUrl() === action.videoId) {
            setTimeout(function () { emitPlaybackState(true); }, 250);
          }
        }
        break;
      }
      case "startMix": {
        if (action.videoId) {
          const mixPlaylistId = "RDAMVM" + action.videoId;
          lastRequestedPlaylistId = mixPlaylistId;
          isQueueLocked = false;
          lockedQueueVideoIds = new Set();
          lastNextForVideoId = "";
          lastNextTrackCount = 0;
          lastEmittedQueueSignature = "";
          dispatchWatchNavigation(action.videoId, mixPlaylistId, null);
          setTimeout(function () {
            emitPlaybackState(true);
          }, 300);
          scheduleQueueSync(action.videoId);
        }
        break;
      }
      case "playNextInQueue":
      case "addToQueue": {
        if (action.videoId) {
          lockedQueueVideoIds.add(action.videoId);
          const insertPosition =
            action.type === "playNextInQueue"
              ? "INSERT_AFTER_CURRENT_VIDEO"
              : "INSERT_AT_END";
          const command = {
            queueAddEndpoint: {
              queueTarget: {
                videoId: action.videoId,
                onEmptyQueue: { watchEndpoint: { videoId: action.videoId } },
              },
              queueInsertPosition: insertPosition,
            },
          };
          const app = document.querySelector("ytmusic-app");
          let dispatched = false;
          if (app && typeof app.resolveCommand === "function") {
            try {
              app.resolveCommand(command);
              dispatched = true;
            } catch (_error) {
              dispatched = false;
            }
          }
          if (!dispatched && app) {
            app.dispatchEvent(
              new CustomEvent("yt-service-request", {
                bubbles: true,
                composed: true,
                detail: { serviceEndpoint: command },
              })
            );
            dispatched = true;
          }
          if (!dispatched && !readVideoIdFromUrl()) {
            dispatchWatchNavigation(action.videoId, null, null);
          }
          setTimeout(function () {
            lastEmittedQueueSignature = "";
            emitDomQueueIfAvailable(readVideoIdFromUrl(), true);
          }, 450);
          setTimeout(function () {
            emitDomQueueIfAvailable(readVideoIdFromUrl(), false);
          }, 1200);
        }
        break;
      }
      case "removeFromQueue": {
        if (action.videoId) {
          const queueItems = Array.from(
            document.querySelectorAll(
              "ytmusic-player-queue #contents ytmusic-player-queue-item, ytmusic-player-queue #automix-contents ytmusic-player-queue-item"
            )
          ).filter(function (element) {
            return !isCounterpartQueueItem(element);
          });
          const target = queueItems.find(function (element) {
            return extractQueueItemVideoId(element) === action.videoId;
          });
          if (target) {
            const removeButton = target.querySelector(
              "#remove-button, button[aria-label*='Remove'], yt-icon-button[aria-label*='Remove']"
            );
            if (removeButton && typeof removeButton.click === "function") {
              removeButton.click();
            } else {
              const app = document.querySelector("ytmusic-app");
              const data = target.data || (target.__data && target.__data.data) || null;
              const menuItems =
                data && data.menu && data.menu.menuRenderer && Array.isArray(data.menu.menuRenderer.items)
                  ? data.menu.menuRenderer.items
                  : [];
              for (const menuEntry of menuItems) {
                const service = menuEntry && menuEntry.menuServiceItemRenderer;
                const endpoint = service && service.serviceEndpoint;
                if (
                  endpoint &&
                  (endpoint.removeFromQueueEndpoint || endpoint.deleteFromQueueEndpoint) &&
                  app &&
                  typeof app.resolveCommand === "function"
                ) {
                  try {
                    app.resolveCommand(endpoint);
                    break;
                  } catch (_error) {
                    // Ignore command error
                  }
                }
              }
            }
          }
          setTimeout(function () {
            lastEmittedQueueSignature = "";
            emitDomQueueIfAvailable(readVideoIdFromUrl(), true);
          }, 250);
        }
        break;
      }
      case "createPlaylist": {
        if (action.title) {
          const body = {
            title: action.title,
            description: action.description || "",
            privacyStatus: action.privacyStatus || "PRIVATE",
          };
          if (action.videoId) {
            body.videoIds = [action.videoId];
          }
          callInnertube("playlist/create", body, "playlist-create");
        }
        break;
      }
      case "editPlaylist": {
        if (action.playlistId) {
          const actions = [];
          if (typeof action.title === "string" && action.title.trim()) {
            actions.push({ action: "ACTION_SET_PLAYLIST_NAME", playlistName: action.title.trim() });
          }
          if (typeof action.description === "string") {
            actions.push({
              action: "ACTION_SET_PLAYLIST_DESCRIPTION",
              playlistDescription: action.description,
            });
          }
          if (action.privacyStatus) {
            actions.push({
              action: "ACTION_SET_PLAYLIST_PRIVACY",
              playlistPrivacy: action.privacyStatus,
            });
          }
          if (actions.length > 0) {
            callInnertube(
              "browse/edit_playlist",
              {
                playlistId: normalizePlaylistId(action.playlistId),
                actions: actions,
              },
              "playlist-edit"
            );
          }
        }
        break;
      }
      case "deletePlaylist": {
        if (action.playlistId) {
          callInnertube(
            "playlist/delete",
            { playlistId: normalizePlaylistId(action.playlistId) },
            "playlist-delete"
          );
        }
        break;
      }
      case "shufflePlayPlaylist": {
        if (action.playlistId) {
          const normalized = normalizePlaylistId(action.playlistId);
          lastRequestedPlaylistId = normalized;
          isQueueLocked = false;
          lockedQueueVideoIds = new Set();
          lastNextForVideoId = "";
          lastNextTrackCount = 0;
          lastEmittedQueueSignature = "";
          dispatchWatchNavigation(null, normalized, "wAEB");
          setTimeout(function () { emitPlaybackState(true); }, 300);
          scheduleQueueSync("");
        }
        break;
      }
      case "startPlaylistMix": {
        if (action.playlistId) {
          const normalized = normalizePlaylistId(action.playlistId);
          const mixId = normalized.startsWith("RDAMPL") ? normalized : "RDAMPL" + normalized;
          lastRequestedPlaylistId = mixId;
          isQueueLocked = false;
          lockedQueueVideoIds = new Set();
          lastNextForVideoId = "";
          lastNextTrackCount = 0;
          lastEmittedQueueSignature = "";
          dispatchWatchNavigation(null, mixId, null);
          setTimeout(function () { emitPlaybackState(true); }, 300);
          scheduleQueueSync("");
        }
        break;
      }
      case "playPlaylistNext":
      case "addPlaylistToQueue": {
        if (action.playlistId) {
          const normalized = normalizePlaylistId(action.playlistId);
          const insertPosition =
            action.type === "playPlaylistNext"
              ? "INSERT_AFTER_CURRENT_VIDEO"
              : "INSERT_AT_END";
          const command = {
            queueAddEndpoint: {
              queueTarget: {
                playlistId: normalized,
                onEmptyQueue: { watchPlaylistEndpoint: { playlistId: normalized } },
              },
              queueInsertPosition: insertPosition,
            },
          };
          const app = document.querySelector("ytmusic-app");
          if (app && typeof app.resolveCommand === "function") {
            try {
              app.resolveCommand(command);
            } catch (_error) {
              app.dispatchEvent(
                new CustomEvent("yt-service-request", {
                  bubbles: true,
                  composed: true,
                  detail: { serviceEndpoint: command },
                })
              );
            }
          } else if (app) {
            app.dispatchEvent(
              new CustomEvent("yt-service-request", {
                bubbles: true,
                composed: true,
                detail: { serviceEndpoint: command },
              })
            );
          }
          setTimeout(function () {
            lastEmittedQueueSignature = "";
            emitDomQueueIfAvailable(readVideoIdFromUrl(), true);
          }, 600);
        }
        break;
      }
      case "addToPlaylist": {
        if (action.playlistId && action.videoId) {
          callInnertube(
            "browse/edit_playlist",
            {
              playlistId: normalizePlaylistId(action.playlistId),
              actions: [{ action: "ACTION_ADD_VIDEO", addedVideoId: action.videoId }],
            },
            "playlist-edit"
          );
        }
        break;
      }
      case "removeFromPlaylist": {
        if (action.playlistId && action.videoId) {
          const removeAction = action.setVideoId
            ? {
                action: "ACTION_REMOVE_VIDEO",
                removedVideoId: action.videoId,
                setVideoId: action.setVideoId,
              }
            : {
                action: "ACTION_REMOVE_VIDEO_BY_VIDEO_ID",
                removedVideoId: action.videoId,
              };
          callInnertube(
            "browse/edit_playlist",
            {
              playlistId: normalizePlaylistId(action.playlistId),
              actions: [removeAction],
            },
            "playlist-edit"
          );
        }
        break;
      }
      case "movePlaylistVideo": {
        if (action.playlistId && action.setVideoId) {
          const moveAction = {
            action: "ACTION_MOVE_VIDEO_BEFORE",
            setVideoId: action.setVideoId,
          };
          if (action.beforeSetVideoId) {
            moveAction.movedSetVideoIdSuccessor = action.beforeSetVideoId;
          }
          callInnertube(
            "browse/edit_playlist",
            {
              playlistId: normalizePlaylistId(action.playlistId),
              actions: [moveAction],
            },
            "playlist-edit"
          );
        }
        break;
      }
      case "savePlaylistToLibrary": {
        if (action.playlistId) {
          callInnertube(
            "like/like",
            { target: { playlistId: normalizePlaylistId(action.playlistId) } },
            "library-save"
          );
        }
        break;
      }
      case "removePlaylistFromLibrary": {
        if (action.playlistId) {
          callInnertube(
            "like/removelike",
            { target: { playlistId: normalizePlaylistId(action.playlistId) } },
            "library-save"
          );
        }
        break;
      }
      case "subscribe": {
        if (action.channelId) {
          callInnertube(
            "subscription/subscribe",
            { channelIds: [action.channelId] },
            "subscribe"
          );
        }
        break;
      }
      case "unsubscribe": {
        if (action.channelId) {
          callInnertube(
            "subscription/unsubscribe",
            { channelIds: [action.channelId] },
            "subscribe"
          );
        }
        break;
      }
      case "toggleAutoplay": {
        clickSelector([
          "ytmusic-player-queue #automix-toggle",
          "ytmusic-player-queue tp-yt-paper-toggle-button",
          "ytmusic-player-queue [role='switch']",
        ]);
        setTimeout(function () {
          emitPlaybackState(true);
        }, 180);
        break;
      }
      case "search": {
        if (action.query) {
          callInnertube("search", { query: action.query, params: action.params || undefined }, "search");
        }
        break;
      }
      case "searchSuggestions": {
        callInnertube(
          "music/get_search_suggestions",
          { input: typeof action.query === "string" ? action.query : "" },
          "search-suggestions"
        );
        break;
      }
      case "browse": {
        if (action.continuation) {
          callInnertube(
            "browse",
            { continuation: action.continuation },
            action.requestTag || "home-more"
          );
        } else if (action.browseId) {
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
  }

  function injectLowMemoryStyles() {
    try {
      if (document.getElementById("betterytm-low-mem")) return;
      const head = document.head || document.documentElement;
      if (!head) return;
      const style = document.createElement("style");
      style.id = "betterytm-low-mem";
      style.textContent =
        "*, *::before, *::after { animation: none !important; transition: none !important; }" +
        "ytmusic-app-layout #guide, ytmusic-browse-response, .background-gradient { visibility: hidden !important; }";
      head.appendChild(style);
    } catch (_error) {
      // Ignore style injection error
    }
  }

  window.addEventListener("DOMContentLoaded", function () {
    injectLowMemoryStyles();
    observeRealYtmQueue();
    emitPlaybackState(true);
  });

  if (document.readyState !== "loading") {
    injectLowMemoryStyles();
    observeRealYtmQueue();
  }

  // The queue observer handles DOM changes; this slower scan catches store-only changes
  const QUEUE_SCAN_INTERVAL_MS = 5000;
  let lastQueueScanMs = 0;
  let lastScannedVideoId = "";

  setInterval(function () {
    observeRealYtmQueue();
    const activeVideo = getVideoElement();
    applyPlaybackRate(activeVideo);
    if (activeVideo && outputGainNode && (activeVideo.volume !== 1 || activeVideo.muted)) {
      isInternalVolumeReset = true;
      activeVideo.volume = 1;
      activeVideo.muted = false;
      isInternalVolumeReset = false;
    }
    if (activeVideo && !activeVideo.paused && audioContext && audioContext.state === "suspended") {
      audioContext.resume().catch(function () {});
    }
    emitPlaybackState(false);
    const activeVideoId = readVideoIdFromUrl();
    if (!activeVideoId) return;
    const now = Date.now();
    if (activeVideoId === lastScannedVideoId && now - lastQueueScanMs < QUEUE_SCAN_INTERVAL_MS) {
      return;
    }
    lastScannedVideoId = activeVideoId;
    lastQueueScanMs = now;
    emitDomQueueIfAvailable(activeVideoId, false);
  }, 750);
})();
