import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import AudioFxModal from "./components/AudioFxModal";
import AudioIsolationModal from "./components/AudioIsolationModal";
import BrowseView from "./components/BrowseView";
import CommandPaletteModal, { type PaletteCommand } from "./components/CommandPaletteModal";
import DeletePlaylistModal from "./components/DeletePlaylistModal";
import HomeView from "./components/HomeView";
import LyricCardModal from "./components/LyricCardModal";
import MiniTransportBar from "./components/MiniTransportBar";
import NavigationRail from "./components/NavigationRail";
import NewPlaylistModal from "./components/NewPlaylistModal";
import NowPlayingView from "./components/NowPlayingView";
import PlaylistContextMenu, {
  type PlaylistContextMenuState,
  type PlaylistMenuTarget,
} from "./components/PlaylistContextMenu";
import SaveToPlaylistModal from "./components/SaveToPlaylistModal";
import SearchView from "./components/SearchView";
import SettingsModal from "./components/SettingsModal";
import type { SleepTimerOption } from "./components/SleepTimerPopover";
import SongContextMenu, {
  type SongContextMenuState,
  type SongMenuTarget,
} from "./components/SongContextMenu";
import StatsModal from "./components/StatsModal";
import TitleBar from "./components/TitleBar";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import {
  EQ_PRESETS,
  readAudioFxSettings,
  saveAudioFxSettings,
  type AudioFxSettings,
} from "./services/audioFx";
import { clearAudioLevels, setAudioLevels } from "./services/audioLevels";
import {
  hotkeysToBindings,
  readCustomHotkeys,
  saveCustomHotkeys,
  type CustomHotkeyMap,
  type CustomHotkeyStatus,
} from "./services/customHotkeys";
import {
  readLyricsOverlayConfig,
  saveLyricsOverlayConfig,
  type LyricsOverlayConfig,
} from "./services/lyricsOverlay";
import {
  readListeningStats,
  recordListeningProgress,
  resetListeningStats,
  saveListeningStats,
  type ListeningStats,
} from "./services/listeningStats";
import {
  buildSmartMixes,
  smartMixToBrowseItems,
  smartMixToCard,
  type SmartMix,
} from "./services/smartMixes";
import { getPlaybackTime, setPlaybackTime } from "./services/playbackClock";
import {
  readAppSettings,
  saveAppSettings,
  type AppSettings,
} from "./services/appSettings";
import { downloadLocalBackupFile } from "./services/localBackup";
import { fetchSyncedLyrics } from "./services/syncedLyrics";
import {
  applyCustomHotkeys,
  fetchInitialAppSnapshot,
  openYtmAccountChooser,
  openYtmSignIn,
  openYtmSignOut,
  publishLyricsOverlayConfig,
  publishLyricsOverlayState,
  rebindMediaKeys,
  sendYtmControl,
  setLyricsOverlayClickThrough,
  setLyricsOverlayVisible,
  setMediaKeysEnabled,
  subscribeAudioIsolation,
  subscribeAudioLevels,
  subscribeInnertube,
  subscribeLyricsOverlayClickThrough,
  subscribeLyricsOverlayVisible,
  subscribePlayerState,
  subscribeYtmWindowVisibility,
  toggleQuickLauncher,
  toggleTaskbarBar,
  applyNativeSettings,
  openInBrowser,
  subscribeTaskbarBarEnabled,
  toggleYtmWindow,
} from "./services/ytmBridge";
import { useDynamicTrackTheme } from "./theme/useDynamicTrackTheme";
import type {
  AudioIsolationStatus,
  BrowseCardItem,
  BrowseChip,
  BrowseSection,
  InnertubeReport,
  LyricsData,
  NavigationTab,
  PlayerState,
  QueueItem,
  SearchResultItem,
} from "./types/player";
import {
  mergeQueueItems,
  parseBrowseDetailMeta,
  parseBrowsePayload,
  parseHomeBrowsePayload,
  parseLyricsPayload,
  parseNextPayload,
  parseSearchPayload,
  parseSearchSuggestionsPayload,
  type BrowseDetailMeta,
  type ParsedNextResult,
} from "./utils/innertubeParsers";

const INITIAL_PLAYER_STATE: PlayerState = {
  videoId: "",
  title: "",
  artist: "",
  album: "",
  artworkUrl: "",
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  volume: 1,
  isMuted: false,
  likeStatus: "INDIFFERENT",
  repeatMode: "NONE",
  shuffleEnabled: false,
  isSignedIn: false,
  engineReady: false,
};

const INITIAL_AUDIO_ISOLATION: AudioIsolationStatus = {
  directIpcLocked: true,
  nonEngineSmtcSuppressed: true,
  mediaKeys: {
    enabled: true,
    playPause: true,
    next: true,
    previous: true,
    stop: true,
  },
};

const PINNED_PLAYLISTS_STORAGE_KEY = "betterytm.pinnedPlaylists";
const DARK_SCHEME_QUERY = "(prefers-color-scheme: dark)";
const DETAIL_CACHE_LIMIT = 30;

function buildSongUrl(videoId: string): string {
  return `https://music.youtube.com/watch?v=${videoId}`;
}

function buildPlaylistUrl(playlistId: string): string {
  return `https://music.youtube.com/playlist?list=${playlistId}`;
}

function readInitialPinnedPlaylists(): BrowseCardItem[] {
  try {
    const raw = window.localStorage.getItem(PINNED_PLAYLISTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is BrowseCardItem =>
        typeof entry === "object" &&
        entry !== null &&
        typeof (entry as BrowseCardItem).title === "string" &&
        (typeof (entry as BrowseCardItem).browseId === "string" ||
          typeof (entry as BrowseCardItem).playlistId === "string")
    );
  } catch (_error) {
    return [];
  }
}

function getCanonicalPinId(item: BrowseCardItem): string | null {
  if (item.videoId && !item.browseId) return null;
  if (item.browseId) return item.browseId;
  if (item.playlistId) {
    return item.playlistId.startsWith("VL") ? item.playlistId : `VL${item.playlistId}`;
  }
  return null;
}

function isSameExceptTime(previous: PlayerState, next: PlayerState): boolean {
  const keys = Object.keys({ ...previous, ...next }) as Array<keyof PlayerState>;
  return keys.every((key) => key === "currentTime" || previous[key] === next[key]);
}

function cacheBrowseDetail(
  sectionsCache: Map<string, BrowseSection[]>,
  fetchedAtCache: Map<string, number>,
  browseId: string,
  sections: BrowseSection[]
): void {
  // Delete first so a refreshed entry counts as newest
  sectionsCache.delete(browseId);
  sectionsCache.set(browseId, sections);
  fetchedAtCache.set(browseId, Date.now());
  for (const oldestBrowseId of sectionsCache.keys()) {
    if (sectionsCache.size <= DETAIL_CACHE_LIMIT) break;
    sectionsCache.delete(oldestBrowseId);
    fetchedAtCache.delete(oldestBrowseId);
  }
}

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavigationTab>("home");
  const [isPlayerOpen, setIsPlayerOpen] = useState<boolean>(false);
  const [isBackgroundSuspended, setIsBackgroundSuspended] = useState<boolean>(false);
  const isPlayerOpenRef = useRef<boolean>(false);
  isPlayerOpenRef.current = isPlayerOpen;

  useEffect(() => {
    if (!isPlayerOpen) {
      // Restore background paint/compositing on frame 0 before exit morph runs
      setIsBackgroundSuspended(false);
    }
  }, [isPlayerOpen]);
  const [settings, setSettings] = useState<AppSettings>(readAppSettings);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(
    () => window.matchMedia(DARK_SCHEME_QUERY).matches
  );
  const isDarkMode =
    settings.themePreference === "system"
      ? systemPrefersDark
      : settings.themePreference === "dark";
  const [taskbarBarEnabled, setTaskbarBarEnabled] = useState<boolean>(true);
  const [playerState, setPlayerState] = useState<PlayerState>(INITIAL_PLAYER_STATE);

  useEffect(() => {
    saveAppSettings(settings);
  }, [settings]);

  useEffect(() => {
    const mediaQuery = window.matchMedia(DARK_SCHEME_QUERY);
    const handleSchemeChange = () => setSystemPrefersDark(mediaQuery.matches);
    handleSchemeChange();
    mediaQuery.addEventListener("change", handleSchemeChange);
    return () => mediaQuery.removeEventListener("change", handleSchemeChange);
  }, []);

  useEffect(() => {
    applyNativeSettings(settings.closeToTray, settings.trackToasts, settings.discordPresence);
  }, [settings.closeToTray, settings.trackToasts, settings.discordPresence]);

  const [audioIsolation, setAudioIsolation] =
    useState<AudioIsolationStatus>(INITIAL_AUDIO_ISOLATION);
  const [isIsolationModalOpen, setIsIsolationModalOpen] = useState<boolean>(false);
  const [audioFxSettings, setAudioFxSettings] = useState<AudioFxSettings>(readAudioFxSettings);
  const [isAudioFxOpen, setIsAudioFxOpen] = useState<boolean>(false);
  const [isStatsOpen, setIsStatsOpen] = useState<boolean>(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState<boolean>(false);
  const [isLyricCardOpen, setIsLyricCardOpen] = useState<boolean>(false);
  const [lyricCardActiveIndex, setLyricCardActiveIndex] = useState<number>(0);
  const [lyricsOverlayVisible, setLyricsOverlayVisibleState] = useState<boolean>(false);
  const [lyricsOverlayConfig, setLyricsOverlayConfig] = useState<LyricsOverlayConfig>(
    readLyricsOverlayConfig
  );
  const [customHotkeys, setCustomHotkeys] = useState<CustomHotkeyMap>(readCustomHotkeys);
  const [customHotkeyStatuses, setCustomHotkeyStatuses] = useState<CustomHotkeyStatus[]>([]);
  const [listeningStats, setListeningStats] = useState<ListeningStats>(readListeningStats);
  const statsRef = useRef<ListeningStats>(listeningStats);
  const statsDirtyRef = useRef<boolean>(false);
  const statsTrackRef = useRef<{
    videoId: string;
    listenedSeconds: number;
    playCounted: boolean;
    lastPlaybackTime: number;
  }>({ videoId: "", listenedSeconds: 0, playCounted: false, lastPlaybackTime: 0 });
  const [isPageVisible, setIsPageVisible] = useState<boolean>(() => !document.hidden);
  const [ytmWindowVisible, setYtmWindowVisible] = useState<boolean>(false);

  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsPageVisible(!document.hidden);
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  useEffect(() => {
    saveCustomHotkeys(customHotkeys);
    let active = true;
    const syncHotkeys = async () => {
      const statuses = await applyCustomHotkeys(hotkeysToBindings(customHotkeys));
      if (active) setCustomHotkeyStatuses(statuses);
    };
    syncHotkeys();
    return () => {
      active = false;
    };
  }, [customHotkeys]);

  useEffect(() => {
    saveLyricsOverlayConfig(lyricsOverlayConfig);
    publishLyricsOverlayConfig(lyricsOverlayConfig);
  }, [lyricsOverlayConfig]);

  useEffect(() => {
    let active = true;
    const unlisteners: Array<() => void> = [];
    const bindOverlayListeners = async () => {
      const unlistenVisible = await subscribeLyricsOverlayVisible((visible) => {
        if (active) setLyricsOverlayVisibleState(visible);
      });
      const unlistenClick = await subscribeLyricsOverlayClickThrough((enabled) => {
        if (active) {
          setLyricsOverlayConfig((previous) =>
            previous.clickThrough === enabled ? previous : { ...previous, clickThrough: enabled }
          );
        }
      });
      unlisteners.push(unlistenVisible, unlistenClick);
    };
    bindOverlayListeners();
    return () => {
      active = false;
      for (const unlisten of unlisteners) {
        unlisten();
      }
    };
  }, []);

  useEffect(() => {
    saveAudioFxSettings(audioFxSettings);
    if (!playerState.engineReady) return;
    sendYtmControl({
      type: "setAudioFx",
      enabled: audioFxSettings.enabled,
      bands: audioFxSettings.bands,
      bassBoost: audioFxSettings.bassBoost,
    });
  }, [audioFxSettings, playerState.engineReady]);

  useEffect(() => {
    if (!playerState.engineReady) return;
    const shouldVisualize = isPlayerOpen && isPageVisible;
    sendYtmControl({
      type: "setVisualizerEnabled",
      enabled: shouldVisualize,
    });
    if (!shouldVisualize) {
      clearAudioLevels();
    }
  }, [isPageVisible, isPlayerOpen, playerState.engineReady]);

  useEffect(() => {
    const flushStats = () => {
      if (!statsDirtyRef.current) return;
      statsDirtyRef.current = false;
      saveListeningStats(statsRef.current);
      setListeningStats(statsRef.current);
    };
    window.addEventListener("beforeunload", flushStats);
    return () => {
      window.removeEventListener("beforeunload", flushStats);
      flushStats();
    };
  }, []);

  useEffect(() => {
    if (isStatsOpen && statsDirtyRef.current) {
      statsDirtyRef.current = false;
      saveListeningStats(statsRef.current);
      setListeningStats(statsRef.current);
    }
  }, [isStatsOpen]);

  useEffect(() => {
    const activeVideoId = playerState.videoId;
    if (activeVideoId && statsTrackRef.current.videoId !== activeVideoId) {
      statsTrackRef.current = {
        videoId: activeVideoId,
        listenedSeconds: 0,
        playCounted: false,
        lastPlaybackTime: getPlaybackTime(),
      };
    }
    if (!playerState.isPlaying || !activeVideoId || !playerState.title) {
      if (statsDirtyRef.current) {
        statsDirtyRef.current = false;
        saveListeningStats(statsRef.current);
        setListeningStats(statsRef.current);
      }
      return;
    }

    let lastTickMs = Date.now();
    let unsavedTicks = 0;
    const intervalId = window.setInterval(() => {
      const nowMs = Date.now();
      const deltaSeconds = Math.min(5, Math.max(0, (nowMs - lastTickMs) / 1000));
      lastTickMs = nowMs;
      if (deltaSeconds <= 0) return;

      const tracker = statsTrackRef.current;
      const currentPlaybackTime = getPlaybackTime();
      // Detect Repeat-One or full replay restart on the same videoId
      if (
        tracker.playCounted &&
        playerState.duration > 10 &&
        tracker.lastPlaybackTime >= playerState.duration * 0.6 &&
        currentPlaybackTime < 5
      ) {
        tracker.listenedSeconds = 0;
        tracker.playCounted = false;
      }
      tracker.lastPlaybackTime = currentPlaybackTime;
      tracker.listenedSeconds += deltaSeconds;
      const playThreshold =
        playerState.duration > 0 ? Math.min(30, Math.max(10, playerState.duration * 0.5)) : 30;
      const shouldCountPlay = !tracker.playCounted && tracker.listenedSeconds >= playThreshold;
      if (shouldCountPlay) {
        tracker.playCounted = true;
      }

      statsRef.current = recordListeningProgress(
        statsRef.current,
        {
          videoId: activeVideoId,
          title: playerState.title,
          artist: playerState.artist,
          album: playerState.album,
          artworkUrl: playerState.artworkUrl,
        },
        deltaSeconds,
        shouldCountPlay
      );
      statsDirtyRef.current = true;
      unsavedTicks += 1;
      if (shouldCountPlay || unsavedTicks >= 10) {
        unsavedTicks = 0;
        statsDirtyRef.current = false;
        saveListeningStats(statsRef.current);
      }
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [
    playerState.album,
    playerState.artist,
    playerState.artworkUrl,
    playerState.duration,
    playerState.isPlaying,
    playerState.title,
    playerState.videoId,
  ]);

  useEffect(() => {
    const handlePaletteShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === "p") {
        event.preventDefault();
        event.stopPropagation();
        setIsCommandPaletteOpen((previous) => {
          const nextOpen = !previous;
          if (nextOpen) {
            setIsSettingsOpen(false);
            setIsAudioFxOpen(false);
            setIsStatsOpen(false);
            setIsIsolationModalOpen(false);
            setIsLyricCardOpen(false);
            setSongMenuState(null);
            setPlaylistMenuState(null);
          }
          return nextOpen;
        });
      }
    };
    window.addEventListener("keydown", handlePaletteShortcut, true);
    return () => window.removeEventListener("keydown", handlePaletteShortcut, true);
  }, []);

  const [queueItems, setQueueItems] = useState<QueueItem[]>([]);
  const [lyricsData, setLyricsData] = useState<LyricsData | null>(null);
  const [lyricsBrowseId, setLyricsBrowseId] = useState<string | null>(null);
  const [isLoadingLyrics, setIsLoadingLyrics] = useState<boolean>(false);

  useEffect(() => {
    if (!lyricsOverlayVisible) return;
    let lastSignature = "";

    const pushOverlayState = () => {
      const currentMs = (getPlaybackTime() + 0.35) * 1000;
      let activeLine = "";
      let nextLine = "";
      let lineProgress = 0;
      const isSynced = Boolean(lyricsData?.isSynced);

      if (lyricsData && lyricsData.lines.length > 0) {
        if (isSynced) {
          let activeIdx = -1;
          for (let index = 0; index < lyricsData.lines.length; index += 1) {
            const lineStart = lyricsData.lines[index].startMs;
            if (lineStart !== null && lineStart <= currentMs) {
              activeIdx = index;
            }
          }
          if (activeIdx >= 0) {
            activeLine = lyricsData.lines[activeIdx].text;
            const currentStart = lyricsData.lines[activeIdx].startMs ?? 0;
            let nextIdx = -1;
            for (let index = activeIdx + 1; index < lyricsData.lines.length; index += 1) {
              if (lyricsData.lines[index].text.trim()) {
                nextIdx = index;
                break;
              }
            }
            if (nextIdx >= 0) {
              nextLine = lyricsData.lines[nextIdx].text;
              const nextStart = lyricsData.lines[nextIdx].startMs;
              if (nextStart !== null && nextStart > currentStart) {
                lineProgress = Math.max(
                  0,
                  Math.min(1, (currentMs - currentStart) / (nextStart - currentStart))
                );
              }
            }
          } else {
            const firstLine = lyricsData.lines.find((line) => line.text.trim());
            nextLine = firstLine?.text ?? "";
          }
        } else {
          // Don't freeze the first unsynced lyric line on the overlay
          activeLine = playerState.title || "BetterYTM";
          nextLine = playerState.artist
            ? `${playerState.artist} • No synced lyrics`
            : "No synced lyrics";
        }
      } else {
        activeLine = playerState.title || "Play a song to show live lyrics";
        nextLine = playerState.artist || "";
      }

      const progressBucket = isSynced ? Math.round(lineProgress * 40) : 0;
      const signature = `${playerState.videoId}|${playerState.isPlaying}|${activeLine}|${nextLine}|${progressBucket}`;
      if (signature === lastSignature) return;
      lastSignature = signature;

      void publishLyricsOverlayState({
        activeLine,
        nextLine,
        lineProgress,
        title: playerState.title,
        artist: playerState.artist,
        artworkUrl: playerState.artworkUrl,
        isPlaying: playerState.isPlaying,
        isSynced,
      });
    };

    pushOverlayState();
    const timerId = window.setInterval(pushOverlayState, 180);
    return () => window.clearInterval(timerId);
  }, [
    lyricsData,
    lyricsOverlayVisible,
    playerState.artist,
    playerState.artworkUrl,
    playerState.isPlaying,
    playerState.title,
    playerState.videoId,
  ]);
  const [relatedSections, setRelatedSections] = useState<BrowseSection[]>([]);
  const [relatedBrowseId, setRelatedBrowseId] = useState<string | null>(null);
  const playerVideoIdRef = useRef<string>("");
  const pendingNextMapRef = useRef<Map<string, ParsedNextResult>>(new Map());
  const awaitingFreshQueueRef = useRef<boolean>(false);
  const lyricsOwnerVideoIdRef = useRef<string>("");
  const syncedLookupAttemptedRef = useRef<string>("");
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [searchSuggestions, setSearchSuggestions] = useState<string[]>([]);
  const [lastSearchQuery, setLastSearchQuery] = useState<string>("");
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [homeSections, setHomeSections] = useState<BrowseSection[]>([]);
  const [homeChips, setHomeChips] = useState<BrowseChip[]>([]);
  const [homeContinuation, setHomeContinuation] = useState<string | null>(null);
  const [homeActiveChipParams, setHomeActiveChipParams] = useState<string | null>(null);
  const [isLoadingMoreHome, setIsLoadingMoreHome] = useState<boolean>(false);
  const [librarySections, setLibrarySections] = useState<BrowseSection[]>([]);
  const [exploreSections, setExploreSections] = useState<BrowseSection[]>([]);
  const [historySections, setHistorySections] = useState<BrowseSection[]>([]);
  const [searchFilterParams, setSearchFilterParams] = useState<string | null>(null);
  const [searchFocusSignal, setSearchFocusSignal] = useState<number>(0);
  const [sleepEndTimestampMs, setSleepEndTimestampMs] = useState<number | null>(null);
  const [sleepEndOfTrack, setSleepEndOfTrack] = useState<boolean>(false);
  const [sleepCountdownLabel, setSleepCountdownLabel] = useState<string | null>(null);
  const [detailMetaMap, setDetailMetaMap] = useState<Record<string, BrowseDetailMeta>>({});
  const sleepTrackIdRef = useRef<string>("");
  const [detailStack, setDetailStack] = useState<
    Array<{
      title: string;
      browseId: string;
      subtitle: string;
      artworkUrl: string;
      playlistId: string | null;
      sections: BrowseSection[];
    }>
  >([]);
  const [pinnedPlaylists, setPinnedPlaylists] = useState<BrowseCardItem[]>(
    readInitialPinnedPlaylists
  );
  const [browseError, setBrowseError] = useState<string | null>(null);
  const [isBrowseLoading, setIsBrowseLoading] = useState<boolean>(false);
  const detailCacheRef = useRef<Map<string, BrowseSection[]>>(new Map());
  const detailFetchedAtRef = useRef<Map<string, number>>(new Map());
  const feedFetchedAtRef = useRef<{
    home: number;
    library: number;
    explore: number;
    history: number;
  }>({ home: 0, library: 0, explore: 0, history: 0 });
  const activeSearchQueryRef = useRef<string>("");
  const lastAutoRelatedIdRef = useRef<string>("");
  const lastSignedInRef = useRef<boolean | null>(null);
  const lastEngineReadyRef = useRef<boolean>(false);
  const pendingCreatePlaylistRef = useRef<{
    title: string;
    hasSeedSong: boolean;
  } | null>(null);
  const pendingCreatedPlaylistsRef = useRef<
    Array<{ item: BrowseCardItem; createdAt: number }>
  >([]);
  const libraryRefreshTimersRef = useRef<number[]>([]);
  const [songMenuState, setSongMenuState] = useState<SongContextMenuState | null>(null);
  const [playlistMenuState, setPlaylistMenuState] = useState<PlaylistContextMenuState | null>(null);
  const [editingPlaylist, setEditingPlaylist] = useState<PlaylistMenuTarget | null>(null);
  const [deletePlaylistTarget, setDeletePlaylistTarget] = useState<PlaylistMenuTarget | null>(null);
  const [isDeletingPlaylist, setIsDeletingPlaylist] = useState<boolean>(false);
  const [saveToPlaylistTarget, setSaveToPlaylistTarget] = useState<SongMenuTarget | null>(null);
  const [isNewPlaylistOpen, setIsNewPlaylistOpen] = useState<boolean>(false);
  const [newPlaylistSeedSong, setNewPlaylistSeedSong] = useState<SongMenuTarget | null>(null);
  const [isCreatingPlaylist, setIsCreatingPlaylist] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const navHistoryRef = useRef<{
    entries: Array<{
      key: string;
      activeTab: NavigationTab;
      isPlayerOpen: boolean;
      detailStack: Array<{
        title: string;
        browseId: string;
        subtitle: string;
        artworkUrl: string;
        playlistId: string | null;
        sections: BrowseSection[];
      }>;
    }>;
    index: number;
    applying: boolean;
  }>({ entries: [], index: -1, applying: false });

  useEffect(() => {
    const key = `${activeTab}|${isPlayerOpen ? "1" : "0"}|${detailStack
      .map((entry) => entry.browseId)
      .join(">")}`;
    const history = navHistoryRef.current;
    if (history.applying) {
      history.applying = false;
      return;
    }
    const currentEntry = history.entries[history.index];
    if (currentEntry && currentEntry.key === key) {
      // Keep latest loaded sections cached in the current history snapshot
      currentEntry.detailStack = detailStack;
      return;
    }
    const nextEntries = history.entries.slice(0, history.index + 1);
    nextEntries.push({
      key,
      activeTab,
      isPlayerOpen,
      detailStack,
    });
    if (nextEntries.length > 40) {
      nextEntries.shift();
    }
    history.entries = nextEntries;
    history.index = nextEntries.length - 1;
  }, [activeTab, detailStack, isPlayerOpen]);

  const navigateHistory = useCallback((direction: -1 | 1) => {
    const history = navHistoryRef.current;
    const nextIndex = history.index + direction;
    if (nextIndex < 0 || nextIndex >= history.entries.length) {
      return;
    }
    const target = history.entries[nextIndex];
    history.index = nextIndex;
    history.applying = true;
    setActiveTab(target.activeTab);
    setIsPlayerOpen(target.isPlayerOpen);
    setDetailStack(target.detailStack);
    setBrowseError(null);
  }, []);

  useEffect(() => {
    const handleMouseUp = (event: MouseEvent) => {
      if (event.button === 3) {
        event.preventDefault();
        navigateHistory(-1);
      } else if (event.button === 4) {
        event.preventDefault();
        navigateHistory(1);
      }
    };
    const handleAuxClick = (event: MouseEvent) => {
      if (event.button === 3 || event.button === 4) {
        event.preventDefault();
      }
    };
    const handleKeyNav = (event: KeyboardEvent) => {
      if (event.altKey && event.key === "ArrowLeft") {
        event.preventDefault();
        navigateHistory(-1);
      } else if (event.altKey && event.key === "ArrowRight") {
        event.preventDefault();
        navigateHistory(1);
      }
    };
    window.addEventListener("mouseup", handleMouseUp);
    window.addEventListener("auxclick", handleAuxClick);
    window.addEventListener("keydown", handleKeyNav);
    return () => {
      window.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("auxclick", handleAuxClick);
      window.removeEventListener("keydown", handleKeyNav);
    };
  }, [navigateHistory]);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      for (const timerId of libraryRefreshTimersRef.current) {
        window.clearTimeout(timerId);
      }
      libraryRefreshTimersRef.current = [];
    };
  }, []);

  useDynamicTrackTheme(
    playerState.artworkUrl,
    playerState.title,
    playerState.artist,
    isDarkMode
  );

  const handleInnertubeReport = useCallback((report: InnertubeReport) => {
    const tag = report.requestTag;
    if (report.error) {
      if (tag === "search") {
        setIsSearching(false);
        setSearchError(report.error);
      } else if (tag === "playlist-create") {
        pendingCreatePlaylistRef.current = null;
        setIsCreatingPlaylist(false);
        showToast("Failed to create playlist");
      } else if (tag === "playlist-edit") {
        setIsCreatingPlaylist(false);
        showToast("Failed to update playlist");
      } else if (tag === "playlist-delete") {
        setIsDeletingPlaylist(false);
        showToast("Failed to delete playlist");
      } else if (tag === "home-more") {
        setIsLoadingMoreHome(false);
      } else if (tag === "lyrics") {
        setIsLoadingLyrics(false);
      } else if (
        tag === "home" ||
        tag === "library" ||
        tag === "browse" ||
        tag === "explore" ||
        tag === "history"
      ) {
        setIsBrowseLoading(false);
        setBrowseError(report.error);
      }
      return;
    }

    if (tag === "playlist-create") {
      setIsCreatingPlaylist(false);
      setIsNewPlaylistOpen(false);
      setNewPlaylistSeedSong(null);
      const pendingMeta = pendingCreatePlaylistRef.current;
      pendingCreatePlaylistRef.current = null;

      const payloadRecord =
        typeof report.payload === "object" && report.payload !== null
          ? (report.payload as Record<string, unknown>)
          : null;
      const rawCreatedId =
        payloadRecord && typeof payloadRecord.playlistId === "string"
          ? payloadRecord.playlistId
          : "";
      const createdPlaylistId = rawCreatedId.startsWith("VL")
        ? rawCreatedId.slice(2)
        : rawCreatedId;

      if (pendingMeta) {
        const browseId = createdPlaylistId ? `VL${createdPlaylistId}` : `created-${Date.now()}`;
        const optimisticCard: BrowseCardItem = {
          id: browseId,
          title: pendingMeta.title,
          subtitle: `Playlist • ${pendingMeta.hasSeedSong ? "1 track" : "0 tracks"}`,
          artworkUrl: "",
          videoId: null,
          playlistId: createdPlaylistId || null,
          browseId: createdPlaylistId ? browseId : null,
        };
        pendingCreatedPlaylistsRef.current = [
          { item: optimisticCard, createdAt: Date.now() },
          ...pendingCreatedPlaylistsRef.current,
        ];
        setLibrarySections((previous) => {
          if (previous.length === 0) {
            return [{ title: "Collection", layout: "list", items: [optimisticCard] }];
          }
          const next = previous.slice();
          const firstSection = next[0];
          const likedIndex = firstSection.items.findIndex(
            (entry) => entry.browseId === "VLLM" || entry.playlistId === "LM"
          );
          const insertAt = likedIndex >= 0 ? likedIndex + 1 : 0;
          const updatedItems = firstSection.items.slice();
          if (
            !updatedItems.some(
              (entry) =>
                (createdPlaylistId && entry.playlistId === createdPlaylistId) ||
                entry.id === optimisticCard.id
            )
          ) {
            updatedItems.splice(insertAt, 0, optimisticCard);
          }
          next[0] = { ...firstSection, items: updatedItems };
          return next;
        });
      }

      showToast("Playlist created");
      feedFetchedAtRef.current.library = 0;
      for (const timerId of libraryRefreshTimersRef.current) {
        window.clearTimeout(timerId);
      }
      libraryRefreshTimersRef.current = [
        window.setTimeout(() => {
          sendYtmControl({
            type: "browse",
            browseId: "FEmusic_library_landing",
            requestTag: "library",
          });
        }, 1200),
        window.setTimeout(() => {
          sendYtmControl({
            type: "browse",
            browseId: "FEmusic_library_landing",
            requestTag: "library",
          });
        }, 3500),
      ];
      return;
    }

    if (tag === "playlist-edit") {
      setIsCreatingPlaylist(false);
      setEditingPlaylist(null);
      setIsNewPlaylistOpen(false);
      showToast("Playlist updated");
      feedFetchedAtRef.current.library = 0;
      sendYtmControl({
        type: "browse",
        browseId: "FEmusic_library_landing",
        requestTag: "library",
      });
      return;
    }

    if (tag === "playlist-delete") {
      setIsDeletingPlaylist(false);
      setDeletePlaylistTarget(null);
      showToast("Playlist deleted");
      feedFetchedAtRef.current.library = 0;
      sendYtmControl({
        type: "browse",
        browseId: "FEmusic_library_landing",
        requestTag: "library",
      });
      return;
    }

    if (tag === "subscribe" || tag === "library-save") {
      return;
    }

    if (tag === "next") {
      const parsed = parseNextPayload(report.payload);
      const activeVideoId = playerVideoIdRef.current;

      if (parsed.isContinuation && parsed.queueItems.length > 0) {
        setQueueItems((previous) =>
          mergeQueueItems(previous, parsed, activeVideoId, !awaitingFreshQueueRef.current)
        );
        return;
      }

      const matchesCurrentTrack =
        !activeVideoId || !parsed.currentVideoId || parsed.currentVideoId === activeVideoId;

      if (!matchesCurrentTrack && parsed.currentVideoId && parsed.queueItems.length > 0) {
        const buffer = pendingNextMapRef.current;
        const existing = buffer.get(parsed.currentVideoId);
        // Keep the fuller queue if a playlist /next response arrived before playerState.videoId caught up
        if (!existing || parsed.queueItems.length >= existing.queueItems.length || !parsed.isDomSnapshot) {
          if (buffer.size >= 6) {
            const oldestKey = buffer.keys().next().value;
            if (typeof oldestKey === "string") {
              buffer.delete(oldestKey);
            }
          }
          buffer.set(parsed.currentVideoId, parsed);
        }
        return;
      }

      if (matchesCurrentTrack && parsed.queueItems.length > 0) {
        const preserveOrder = !awaitingFreshQueueRef.current;
        setQueueItems((previous) =>
          mergeQueueItems(previous, parsed, activeVideoId, preserveOrder)
        );
        if (awaitingFreshQueueRef.current && parsed.queueItems.length > 1) {
          awaitingFreshQueueRef.current = false;
        }
      }
      if (matchesCurrentTrack && parsed.lyricsBrowseId) {
        setLyricsBrowseId(parsed.lyricsBrowseId);
      }
      if (matchesCurrentTrack && parsed.relatedBrowseId) {
        setRelatedBrowseId(parsed.relatedBrowseId);
        // Auto-load Related for every newly playing song
        if (lastAutoRelatedIdRef.current !== parsed.relatedBrowseId) {
          lastAutoRelatedIdRef.current = parsed.relatedBrowseId;
          sendYtmControl({
            type: "browse",
            browseId: parsed.relatedBrowseId,
            requestTag: "related",
          });
        }
      }
      if (
        matchesCurrentTrack &&
        parsed.currentVideoId &&
        parsed.currentVideoId !== lyricsOwnerVideoIdRef.current
      ) {
        lyricsOwnerVideoIdRef.current = parsed.currentVideoId;
        setLyricsData(null);
        setRelatedSections([]);
      }
      return;
    }

    if (tag === "related") {
      setRelatedSections(parseBrowsePayload(report.payload));
      return;
    }

    if (tag === "lyrics") {
      const parsedLyrics = parseLyricsPayload(report.payload);
      if (parsedLyrics) {
        setLyricsData((previous) => {
          if (previous && previous.isSynced && !parsedLyrics.isSynced) {
            return previous;
          }
          return parsedLyrics;
        });
      }
      setIsLoadingLyrics(false);
      return;
    }

    if (tag === "search-suggestions") {
      if (!report.error) {
        setSearchSuggestions(parseSearchSuggestionsPayload(report.payload));
      }
      return;
    }

    if (tag === "search") {
      // Ignore stale out-of-order search responses
      if (
        report.query &&
        activeSearchQueryRef.current &&
        report.query.toLowerCase() !== activeSearchQueryRef.current.toLowerCase()
      ) {
        return;
      }
      setSearchResults(parseSearchPayload(report.payload));
      setSearchError(null);
      setIsSearching(false);
      if (report.query) {
        setLastSearchQuery(report.query);
      }
      return;
    }

    if (tag === "home-more") {
      const parsedMore = parseHomeBrowsePayload(report.payload);
      if (parsedMore.sections.length > 0) {
        setHomeSections((previous) => [...previous, ...parsedMore.sections]);
      }
      setHomeContinuation(parsedMore.continuation);
      setIsLoadingMoreHome(false);
      return;
    }

    if (tag === "home" || report.browseId === "FEmusic_home") {
      const parsedHome = parseHomeBrowsePayload(report.payload);
      setHomeSections(parsedHome.sections);
      if (parsedHome.chips.length > 0) {
        setHomeChips(parsedHome.chips);
      }
      setHomeContinuation(parsedHome.continuation);
      setIsLoadingMoreHome(false);
      feedFetchedAtRef.current.home = Date.now();
      setBrowseError(null);
      setIsBrowseLoading(false);
      return;
    }

    if (tag === "explore" || report.browseId === "FEmusic_explore") {
      setExploreSections(parseBrowsePayload(report.payload));
      feedFetchedAtRef.current.explore = Date.now();
      setBrowseError(null);
      setIsBrowseLoading(false);
      return;
    }

    if (tag === "history" || report.browseId === "FEmusic_history") {
      setHistorySections(parseBrowsePayload(report.payload));
      feedFetchedAtRef.current.history = Date.now();
      setBrowseError(null);
      setIsBrowseLoading(false);
      return;
    }

    if (
      tag === "library" ||
      (report.browseId &&
        (report.browseId.startsWith("FEmusic_library") ||
          report.browseId.startsWith("FEmusic_liked_")))
    ) {
      const parsedLibrary = parseBrowsePayload(report.payload);
      const now = Date.now();
      const existingPlaylistIds = new Set<string>();
      for (const section of parsedLibrary) {
        for (const item of section.items) {
          if (item.playlistId) existingPlaylistIds.add(item.playlistId);
          if (item.browseId?.startsWith("VL")) {
            existingPlaylistIds.add(item.browseId.slice(2));
          }
        }
      }
      // Keep newly created playlists visible until YTM's eventual-consistency cache returns them
      pendingCreatedPlaylistsRef.current = pendingCreatedPlaylistsRef.current.filter((entry) => {
        if (now - entry.createdAt > 30000) return false;
        if (entry.item.playlistId && existingPlaylistIds.has(entry.item.playlistId)) return false;
        return true;
      });
      if (pendingCreatedPlaylistsRef.current.length > 0 && parsedLibrary.length > 0) {
        const firstSection = parsedLibrary[0];
        const likedIndex = firstSection.items.findIndex(
          (entry) => entry.browseId === "VLLM" || entry.playlistId === "LM"
        );
        const insertAt = likedIndex >= 0 ? likedIndex + 1 : 0;
        const updatedItems = firstSection.items.slice();
        updatedItems.splice(
          insertAt,
          0,
          ...pendingCreatedPlaylistsRef.current.map((entry) => entry.item)
        );
        parsedLibrary[0] = { ...firstSection, items: updatedItems };
      }
      setLibrarySections(parsedLibrary);
      feedFetchedAtRef.current.library = now;
      setBrowseError(null);
      setIsBrowseLoading(false);
      return;
    }

    if (report.endpoint === "browse" && tag === "browse") {
      const detailSections = parseBrowsePayload(report.payload);
      const detailMeta = parseBrowseDetailMeta(report.payload);
      setBrowseError(null);
      setIsBrowseLoading(false);
      if (report.browseId) {
        const resolvedBrowseId = report.browseId;
        cacheBrowseDetail(
          detailCacheRef.current,
          detailFetchedAtRef.current,
          resolvedBrowseId,
          detailSections
        );
        setDetailMetaMap((previous) => ({
          ...previous,
          [resolvedBrowseId]: detailMeta,
        }));
        setDetailStack((previous) => {
          const existingIndex = previous.findIndex((entry) => entry.browseId === resolvedBrowseId);
          if (existingIndex < 0) {
            // User already navigated back before response arrived
            return previous;
          }
          const next = previous.slice();
          next[existingIndex] = {
            ...next[existingIndex],
            sections: detailSections,
          };
          return next;
        });
      }
    }
  }, []);

  const applyPlayerState = useCallback((nextState: PlayerState) => {
    setPlaybackTime(nextState.currentTime);
    setPlayerState((previous) =>
      isSameExceptTime(previous, nextState) ? previous : nextState
    );
  }, []);

  useEffect(() => {
    let active = true;
    const unlisteners: Array<() => void> = [];
    // Live events are newer than the snapshot, so the snapshot must not overwrite them
    let receivedState = false;
    let receivedVisibility = false;
    let receivedIsolation = false;
    const receivedReportTags = new Set<string>();

    const keepListener = (unlisten: () => void) => {
      if (active) unlisteners.push(unlisten);
      else unlisten();
    };

    const setupBridge = async () => {
      keepListener(
        await subscribePlayerState((nextState) => {
          if (!active) return;
          receivedState = true;
          applyPlayerState(nextState);
        })
      );
      keepListener(
        await subscribeInnertube((report) => {
          if (!active) return;
          receivedReportTags.add(report.requestTag);
          handleInnertubeReport(report);
        })
      );
      keepListener(
        await subscribeYtmWindowVisibility((visible) => {
          if (!active) return;
          receivedVisibility = true;
          setYtmWindowVisible(visible);
        })
      );
      keepListener(
        await subscribeAudioIsolation((nextStatus) => {
          if (!active) return;
          receivedIsolation = true;
          setAudioIsolation(nextStatus);
        })
      );

      keepListener(
        await subscribeTaskbarBarEnabled((enabled) => {
          if (!active) return;
          setTaskbarBarEnabled(enabled);
        })
      );

      keepListener(
        await subscribeAudioLevels((levels) => {
          if (!active) return;
          setAudioLevels(levels);
        })
      );

      const snapshot = await fetchInitialAppSnapshot();
      if (active && snapshot) {
        if (!receivedState) {
          applyPlayerState(snapshot.playerState);
        }
        if (!receivedVisibility) {
          setYtmWindowVisible(snapshot.ytmWindowVisible);
        }
        if (typeof snapshot.taskbarBarEnabled === "boolean") {
          setTaskbarBarEnabled(snapshot.taskbarBarEnabled);
        }
        if (snapshot.audioIsolation && !receivedIsolation) {
          setAudioIsolation(snapshot.audioIsolation);
        }
        const cachedReports = Object.values(snapshot.innertubeCache);
        for (const cachedReport of cachedReports) {
          if (!receivedReportTags.has(cachedReport.requestTag)) {
            handleInnertubeReport(cachedReport);
          }
        }
        const hasCachedHome = Boolean(snapshot.innertubeCache?.home);
        if (!hasCachedHome && snapshot.playerState.engineReady) {
          setIsBrowseLoading(true);
          sendYtmControl({ type: "browse", browseId: "FEmusic_home", requestTag: "home" });
        }
      }
    };

    setupBridge();

    return () => {
      active = false;
      for (const unlisten of unlisteners) {
        unlisten();
      }
    };
  }, [applyPlayerState, handleInnertubeReport]);

  useEffect(() => {
    const nextVideoId = playerState.videoId;
    const previousVideoId = playerVideoIdRef.current;
    playerVideoIdRef.current = nextVideoId;

    if (nextVideoId && nextVideoId !== previousVideoId) {
      if (lyricsOwnerVideoIdRef.current !== nextVideoId) {
        lyricsOwnerVideoIdRef.current = nextVideoId;
        setLyricsData(null);
        setLyricsBrowseId(null);
        setRelatedSections([]);
        setRelatedBrowseId(null);
        syncedLookupAttemptedRef.current = "";
        lastAutoRelatedIdRef.current = "";
      }
      // Keep highlight synced inside the persistent queue whenever the playing song changes
      setQueueItems((previous) => {
        if (previous.length === 0 || !previous.some((item) => item.videoId === nextVideoId)) {
          return previous;
        }
        return previous.map((item) => ({
          ...item,
          selected: item.videoId === nextVideoId,
        }));
      });
      const bufferedNext = pendingNextMapRef.current.get(nextVideoId);
      if (bufferedNext) {
        pendingNextMapRef.current.delete(nextVideoId);
        const preserveOrder = !awaitingFreshQueueRef.current;
        setQueueItems((previous) =>
          mergeQueueItems(previous, bufferedNext, nextVideoId, preserveOrder)
        );
        if (awaitingFreshQueueRef.current && bufferedNext.queueItems.length > 1) {
          awaitingFreshQueueRef.current = false;
        }
        if (bufferedNext.lyricsBrowseId) {
          setLyricsBrowseId(bufferedNext.lyricsBrowseId);
        }
        if (bufferedNext.relatedBrowseId) {
          setRelatedBrowseId(bufferedNext.relatedBrowseId);
          if (lastAutoRelatedIdRef.current !== bufferedNext.relatedBrowseId) {
            lastAutoRelatedIdRef.current = bufferedNext.relatedBrowseId;
            sendYtmControl({
              type: "browse",
              browseId: bufferedNext.relatedBrowseId,
              requestTag: "related",
            });
          }
        }
      }
    }
  }, [playerState.videoId]);

  useEffect(() => {
    if (!isPlayerOpen && !lyricsOverlayVisible) return;
    const videoId = playerState.videoId;
    const title = playerState.title.trim();
    const artist = playerState.artist.trim();
    if (!videoId || !title || !artist) return;

    const lookupKey = `${videoId}|${title}|${artist}|${Math.round(playerState.duration)}`;
    if (syncedLookupAttemptedRef.current === lookupKey) return;

    let cancelled = false;
    let finished = false;
    setIsLoadingLyrics(true);

    const loadSynced = async () => {
      const synced = await fetchSyncedLyrics(
        title,
        artist,
        playerState.album,
        playerState.duration
      );
      if (cancelled || playerVideoIdRef.current !== videoId) return;
      // Only mark attempted when not cancelled so React StrictMode double-mount retries cleanly
      syncedLookupAttemptedRef.current = lookupKey;
      finished = true;
      if (synced) {
        lyricsOwnerVideoIdRef.current = videoId;
        setLyricsData((previous) => {
          if (previous && previous.isSynced && !synced.isSynced) {
            return previous;
          }
          return synced;
        });
      }
      setIsLoadingLyrics(false);
    };

    loadSynced();

    return () => {
      cancelled = true;
      if (!finished) setIsLoadingLyrics(false);
    };
  }, [isPlayerOpen, lyricsOverlayVisible, playerState.videoId, playerState.title, playerState.artist, playerState.album, playerState.duration]);

  useEffect(() => {
    const justBecameReady = playerState.engineReady && !lastEngineReadyRef.current;
    lastEngineReadyRef.current = playerState.engineReady;
    if (!justBecameReady) return;

    if (activeTab === "home" && homeSections.length === 0 && !isBrowseLoading) {
      setBrowseError(null);
      setIsBrowseLoading(true);
      sendYtmControl({ type: "browse", browseId: "FEmusic_home", requestTag: "home" });
    }
    if (librarySections.length === 0) {
      sendYtmControl({
        type: "browse",
        browseId: "FEmusic_library_landing",
        requestTag: "library",
      });
    }
  }, [activeTab, homeSections.length, isBrowseLoading, librarySections.length, playerState.engineReady]);

  const handleOpenPlayer = () => {
    setIsPlayerOpen(true);
  };

  const handleClosePlayer = () => {
    setIsPlayerOpen(false);
  };

  // Auto-refresh Home & Library when sign-in status changes or window regains focus while stale
  useEffect(() => {
    if (!playerState.engineReady) return;
    if (lastSignedInRef.current === null) {
      lastSignedInRef.current = playerState.isSignedIn;
      return;
    }
    if (lastSignedInRef.current !== playerState.isSignedIn) {
      lastSignedInRef.current = playerState.isSignedIn;
      feedFetchedAtRef.current = { home: 0, library: 0, explore: 0, history: 0 };
      sendYtmControl({ type: "browse", browseId: "FEmusic_home", requestTag: "home" });
      sendYtmControl({
        type: "browse",
        browseId: "FEmusic_library_landing",
        requestTag: "library",
      });
    }
  }, [playerState.engineReady, playerState.isSignedIn]);

  useEffect(() => {
    const handleWindowFocus = () => {
      if (!playerState.engineReady) return;
      const now = Date.now();
      const staleMs = 120000;
      if (activeTab === "home" && now - feedFetchedAtRef.current.home > staleMs) {
        sendYtmControl({
          type: "browse",
          browseId: "FEmusic_home",
          params: homeActiveChipParams ?? undefined,
          requestTag: "home",
        });
      } else if (
        activeTab === "library" &&
        detailStack.length === 0 &&
        now - feedFetchedAtRef.current.library > staleMs
      ) {
        sendYtmControl({
          type: "browse",
          browseId: "FEmusic_library_landing",
          requestTag: "library",
        });
      }
    };
    window.addEventListener("focus", handleWindowFocus);
    const periodicTimer = window.setInterval(() => {
      if (!playerState.engineReady || !playerState.isSignedIn || document.hidden) {
        return;
      }
      if (Date.now() - feedFetchedAtRef.current.library < 180000) {
        return;
      }
      sendYtmControl({
        type: "browse",
        browseId: "FEmusic_library_landing",
        requestTag: "library",
      });
    }, 180000);
    return () => {
      window.removeEventListener("focus", handleWindowFocus);
      window.clearInterval(periodicTimer);
    };
  }, [activeTab, detailStack.length, homeActiveChipParams, playerState.engineReady, playerState.isSignedIn]);

  useEffect(() => {
    const nextVideoId = playerState.videoId;
    if (sleepEndOfTrack && sleepTrackIdRef.current && nextVideoId && nextVideoId !== sleepTrackIdRef.current) {
      setSleepEndOfTrack(false);
      sleepTrackIdRef.current = "";
      setSleepCountdownLabel(null);
      sendYtmControl({ type: "pause" });
      showToast("Sleep timer paused playback");
    }
  }, [playerState.videoId, showToast, sleepEndOfTrack]);

  useEffect(() => {
    if (sleepEndOfTrack) {
      setSleepCountdownLabel("End");
      return;
    }
    if (!sleepEndTimestampMs) {
      setSleepCountdownLabel(null);
      return;
    }
    const updateCountdown = () => {
      const remainingMs = sleepEndTimestampMs - Date.now();
      if (remainingMs <= 0) {
        setSleepEndTimestampMs(null);
        setSleepCountdownLabel(null);
        sendYtmControl({ type: "pause" });
        showToast("Sleep timer paused playback");
        return;
      }
      const totalMinutes = Math.ceil(remainingMs / 60000);
      setSleepCountdownLabel(`${totalMinutes}m`);
    };
    updateCountdown();
    const timerId = window.setInterval(updateCountdown, 10000);
    return () => window.clearInterval(timerId);
  }, [showToast, sleepEndOfTrack, sleepEndTimestampMs]);

  const handleSelectSleepTimer = useCallback(
    (option: SleepTimerOption) => {
      if (option.kind === "off") {
        setSleepEndTimestampMs(null);
        setSleepEndOfTrack(false);
        sleepTrackIdRef.current = "";
        showToast("Sleep timer turned off");
      } else if (option.kind === "end_of_track") {
        setSleepEndTimestampMs(null);
        setSleepEndOfTrack(true);
        sleepTrackIdRef.current = playerState.videoId;
        showToast("Sleep timer set for end of track");
      } else {
        setSleepEndOfTrack(false);
        sleepTrackIdRef.current = "";
        setSleepEndTimestampMs(Date.now() + option.minutes * 60000);
        showToast(`Sleep timer set for ${option.minutes}m`);
      }
    },
    [playerState.videoId, showToast]
  );

  const handleSelectTab = (tab: NavigationTab) => {
    setIsPlayerOpen(false);
    setActiveTab(tab);
    setDetailStack([]);
    setBrowseError(null);
    const now = Date.now();
    const staleMs = 60000;
    if (tab === "home" && (homeSections.length === 0 || now - feedFetchedAtRef.current.home > staleMs)) {
      if (homeSections.length === 0) setIsBrowseLoading(true);
      sendYtmControl({ type: "browse", browseId: "FEmusic_home", requestTag: "home" });
    } else if (
      tab === "explore" &&
      (exploreSections.length === 0 || now - feedFetchedAtRef.current.explore > staleMs)
    ) {
      if (exploreSections.length === 0) setIsBrowseLoading(true);
      sendYtmControl({ type: "browse", browseId: "FEmusic_explore", requestTag: "explore" });
    } else if (
      tab === "history" &&
      (historySections.length === 0 || now - feedFetchedAtRef.current.history > staleMs)
    ) {
      if (historySections.length === 0) setIsBrowseLoading(true);
      sendYtmControl({ type: "browse", browseId: "FEmusic_history", requestTag: "history" });
    } else if (
      tab === "library" &&
      (librarySections.length === 0 || now - feedFetchedAtRef.current.library > staleMs)
    ) {
      if (librarySections.length === 0) setIsBrowseLoading(true);
      sendYtmControl({
        type: "browse",
        browseId: "FEmusic_library_landing",
        requestTag: "library",
      });
    }
  };

  const handleTogglePin = (item: BrowseCardItem) => {
    const pinId = getCanonicalPinId(item);
    if (!pinId) return;
    setPinnedPlaylists((previous) => {
      const exists = previous.some((entry) => getCanonicalPinId(entry) === pinId);
      const next = exists
        ? previous.filter((entry) => getCanonicalPinId(entry) !== pinId)
        : [
            {
              id: pinId,
              title: item.title,
              subtitle: item.subtitle || "Pinned playlist",
              artworkUrl: item.artworkUrl,
              videoId: null,
              playlistId: item.playlistId,
              browseId: pinId,
            },
            ...previous,
          ];
      try {
        window.localStorage.setItem(PINNED_PLAYLISTS_STORAGE_KEY, JSON.stringify(next));
      } catch (_error) {
        // Ignore storage errors
      }
      return next;
    });
  };

  const pinnedIds = useMemo(
    () =>
      pinnedPlaylists
        .map((entry) => getCanonicalPinId(entry))
        .filter((id): id is string => id !== null),
    [pinnedPlaylists]
  );

  const smartMixes = useMemo<SmartMix[]>(
    () => buildSmartMixes(listeningStats),
    [listeningStats]
  );

  const handleOpenSmartMix = useCallback((mix: SmartMix) => {
    setIsPlayerOpen(false);
    setActiveTab("library");
    setBrowseError(null);
    setIsBrowseLoading(false);
    const browseId = `offline-mix:${mix.id}`;
    setDetailStack([
      {
        title: `${mix.title} (Offline)`,
        browseId,
        subtitle: `100% local • ${mix.description} • 0 requests sent to Google`,
        artworkUrl: mix.tracks[0]?.artworkUrl ?? "",
        playlistId: null,
        sections: [
          {
            title: "Offline • Generated on this device",
            items: smartMixToBrowseItems(mix),
          },
        ],
      },
    ]);
  }, []);

  const librarySectionsWithPins = useMemo<BrowseSection[]>(() => {
    const sections: BrowseSection[] = [];
    if (pinnedPlaylists.length > 0) {
      sections.push({ title: "Pinned Playlists", items: pinnedPlaylists });
    }
    if (smartMixes.length > 0) {
      sections.push({
        title: "Offline Mixes • Local Only",
        items: smartMixes.map(smartMixToCard),
      });
    }
    return [...sections, ...librarySections];
  }, [librarySections, pinnedPlaylists, smartMixes]);

  const currentDetailPinItem = useMemo<BrowseCardItem | null>(() => {
    if (detailStack.length === 0) return null;
    const current = detailStack[detailStack.length - 1];
    if (current.browseId.startsWith("section:") || current.browseId.startsWith("offline-mix:")) {
      return null;
    }
    return {
      id: current.browseId,
      title: current.title,
      subtitle: current.subtitle || "Pinned playlist",
      artworkUrl: current.artworkUrl,
      videoId: null,
      playlistId: current.playlistId,
      browseId: current.browseId,
    };
  }, [detailStack]);

  const handleOpenSignIn = async () => {
    if (ytmWindowVisible) {
      const nextVisible = await toggleYtmWindow(false);
      setYtmWindowVisible(nextVisible);
      return;
    }
    const nextVisible = await openYtmSignIn();
    setYtmWindowVisible(nextVisible);
  };

  const handleSwitchAccount = async () => {
    const nextVisible = await openYtmAccountChooser();
    setYtmWindowVisible(nextVisible);
  };

  const handleSignOut = async () => {
    pendingCreatedPlaylistsRef.current = [];
    const nextVisible = await openYtmSignOut();
    setYtmWindowVisible(nextVisible);
  };

  const handleRefreshLibrary = () => {
    if (!playerState.engineReady) return;
    sendYtmControl({
      type: "browse",
      browseId: "FEmusic_library_landing",
      requestTag: "library",
    });
  };

  const handleToggleTaskbarBar = async () => {
    const nextEnabled = await toggleTaskbarBar(!taskbarBarEnabled);
    setTaskbarBarEnabled(nextEnabled);
  };

  const handleOpenPlayerLink = (title: string, browseId: string | null) => {
    setIsPlayerOpen(false);
    if (browseId) {
      setActiveTab("home");
      handleOpenBrowseDetail(browseId, title);
      return;
    }
    setActiveTab("search");
    handleSearch(title);
  };

  const handleFetchSearchSuggestions = useCallback((query: string) => {
    sendYtmControl({ type: "searchSuggestions", query });
  }, []);

  const handleSearch = (query: string, params?: string | null) => {
    const resolvedParams = params === undefined ? searchFilterParams : params;
    setSearchFilterParams(resolvedParams);
    if (!query.trim()) return;
    activeSearchQueryRef.current = query;
    setLastSearchQuery(query);
    setSearchSuggestions([]);
    setSearchError(null);
    setIsSearching(true);
    sendYtmControl({
      type: "search",
      query,
      params: resolvedParams ?? undefined,
    });
  };

  const userPlaylists = useMemo<BrowseCardItem[]>(() => {
    const collected: BrowseCardItem[] = [];
    const seen = new Set<string>();
    for (const section of librarySections) {
      for (const item of section.items) {
        const rawPlaylistId =
          item.playlistId ?? (item.browseId?.startsWith("VL") ? item.browseId.slice(2) : null);
        if (!rawPlaylistId) continue;
        const normalized = rawPlaylistId.startsWith("VL")
          ? rawPlaylistId.slice(2)
          : rawPlaylistId;
        if (!normalized || normalized === "LM" || seen.has(normalized)) continue;
        if (item.subtitle.toLowerCase().includes("auto playlist")) continue;
        seen.add(normalized);
        collected.push({ ...item, playlistId: normalized });
      }
    }
    return collected;
  }, [librarySections]);

  const handleOpenSongMenu = useCallback(
    (target: SongMenuTarget, anchorX: number, anchorY: number) => {
      setSongMenuState({ target, anchorX, anchorY });
    },
    []
  );

  const handleCloseSongMenu = useCallback(() => {
    setSongMenuState(null);
  }, []);

  const handleStartMix = useCallback(
    (target: SongMenuTarget) => {
      awaitingFreshQueueRef.current = true;
      sendYtmControl({ type: "startMix", videoId: target.videoId });
      showToast(`Started mix for ${target.title}`);
    },
    [showToast]
  );

  const handlePlayNextInQueue = useCallback(
    (target: SongMenuTarget) => {
      sendYtmControl({ type: "playNextInQueue", videoId: target.videoId });
      setQueueItems((previous) => {
        if (previous.length === 0) return previous;
        const filtered = previous.filter((entry) => entry.videoId !== target.videoId);
        const currentIndex = filtered.findIndex((entry) => entry.videoId === playerState.videoId);
        const insertIndex = currentIndex >= 0 ? currentIndex + 1 : 0;
        const newItem: QueueItem = {
          videoId: target.videoId,
          playlistId: null,
          title: target.title,
          artist: target.artist ?? "",
          durationText: "",
          artworkUrl: "",
          selected: false,
          index: insertIndex,
          isAutomix: false,
        };
        filtered.splice(insertIndex, 0, newItem);
        return filtered.map((entry, index) => ({ ...entry, index }));
      });
      showToast("Song will play next");
    },
    [playerState.videoId, showToast]
  );

  const handleAddToQueue = useCallback(
    (target: SongMenuTarget) => {
      sendYtmControl({ type: "addToQueue", videoId: target.videoId });
      setQueueItems((previous) => {
        if (previous.some((entry) => entry.videoId === target.videoId)) {
          return previous;
        }
        const firstAutomixIndex = previous.findIndex((entry) => Boolean(entry.isAutomix));
        const insertIndex = firstAutomixIndex >= 0 ? firstAutomixIndex : previous.length;
        const next = previous.slice();
        next.splice(insertIndex, 0, {
          videoId: target.videoId,
          playlistId: null,
          title: target.title,
          artist: target.artist ?? "",
          durationText: "",
          artworkUrl: "",
          selected: false,
          index: insertIndex,
          isAutomix: false,
        });
        return next.map((entry, index) => ({ ...entry, index }));
      });
      showToast("Added to queue");
    },
    [showToast]
  );

  const handleToggleLikeSong = useCallback(
    (target: SongMenuTarget) => {
      if (target.isLiked) {
        sendYtmControl({ type: "unlikeSong", videoId: target.videoId });
        showToast("Removed from liked songs");
      } else {
        sendYtmControl({ type: "likeSong", videoId: target.videoId });
        showToast("Added to liked songs");
      }
    },
    [showToast]
  );

  const handleSaveToPlaylist = useCallback((target: SongMenuTarget) => {
    if (librarySections.length === 0) {
      sendYtmControl({
        type: "browse",
        browseId: "FEmusic_library_landing",
        requestTag: "library",
      });
    }
    setSaveToPlaylistTarget(target);
  }, [librarySections.length]);

  const handleConfirmAddToPlaylist = useCallback(
    (playlist: BrowseCardItem, target: SongMenuTarget) => {
      const playlistId =
        playlist.playlistId ??
        (playlist.browseId?.startsWith("VL") ? playlist.browseId.slice(2) : null);
      if (!playlistId) return;
      sendYtmControl({
        type: "addToPlaylist",
        playlistId,
        videoId: target.videoId,
      });
      setSaveToPlaylistTarget(null);
      showToast(`Added to ${playlist.title}`);
    },
    [showToast]
  );

  const handleRemoveFromPlaylist = useCallback(
    (target: SongMenuTarget) => {
      if (!target.playlistId) return;
      sendYtmControl({
        type: "removeFromPlaylist",
        playlistId: target.playlistId,
        videoId: target.videoId,
        setVideoId: target.setVideoId ?? undefined,
      });
      // Optimistically remove from current open playlist view
      setDetailStack((previous) => {
        if (previous.length === 0) return previous;
        const lastIndex = previous.length - 1;
        const current = previous[lastIndex];
        const nextSections = current.sections.map((section) => ({
          ...section,
          items: section.items.filter((entry) =>
            target.setVideoId
              ? entry.setVideoId !== target.setVideoId
              : entry.videoId !== target.videoId
          ),
        }));
        const next = previous.slice();
        next[lastIndex] = { ...current, sections: nextSections };
        return next;
      });
      showToast("Removed from playlist");
    },
    [showToast]
  );

  const handleRemoveFromQueue = useCallback(
    (target: SongMenuTarget) => {
      sendYtmControl({ type: "removeFromQueue", videoId: target.videoId });
      setQueueItems((previous) =>
        previous
          .filter((entry) => entry.videoId !== target.videoId)
          .map((entry, index) => ({ ...entry, index }))
      );
      showToast("Removed from queue");
    },
    [showToast]
  );

  const handleShareSong = useCallback(
    async (target: SongMenuTarget) => {
      const shareUrl = buildSongUrl(target.videoId);
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast("Link copied to clipboard");
      } catch (_error) {
        showToast(shareUrl);
      }
    },
    [showToast]
  );

  const handleOpenUrlInBrowser = useCallback(
    async (url: string) => {
      const isOpened = await openInBrowser(url);
      if (!isOpened) {
        showToast("Could not open the browser");
      }
    },
    [showToast]
  );

  const handlePlaylistModalSubmit = useCallback(
    (title: string, description: string, privacyStatus: "PUBLIC" | "UNLISTED" | "PRIVATE") => {
      setIsCreatingPlaylist(true);
      if (editingPlaylist) {
        const targetId = editingPlaylist.playlistId;
        const targetBrowseId = editingPlaylist.browseId;
        setLibrarySections((previous) =>
          previous.map((section) => ({
            ...section,
            items: section.items.map((item) =>
              item.playlistId === targetId || item.browseId === targetBrowseId
                ? { ...item, title }
                : item
            ),
          }))
        );
        setPinnedPlaylists((previous) => {
          const next = previous.map((item) =>
            item.playlistId === targetId || item.browseId === targetBrowseId
              ? { ...item, title }
              : item
          );
          try {
            window.localStorage.setItem(PINNED_PLAYLISTS_STORAGE_KEY, JSON.stringify(next));
          } catch (_error) {}
          return next;
        });
        setDetailStack((previous) =>
          previous.map((entry) =>
            entry.playlistId === targetId || entry.browseId === targetBrowseId
              ? { ...entry, title }
              : entry
          )
        );
        sendYtmControl({
          type: "editPlaylist",
          playlistId: targetId,
          title,
          description,
          privacyStatus,
        });
        return;
      }

      pendingCreatePlaylistRef.current = {
        title,
        hasSeedSong: Boolean(newPlaylistSeedSong?.videoId),
      };
      sendYtmControl({
        type: "createPlaylist",
        title,
        description,
        privacyStatus,
        videoId: newPlaylistSeedSong?.videoId ?? undefined,
      });
    },
    [editingPlaylist, newPlaylistSeedSong]
  );

  const handleOpenPlaylistMenu = useCallback(
    (target: PlaylistMenuTarget, anchorX: number, anchorY: number) => {
      setPlaylistMenuState({ target, anchorX, anchorY });
    },
    []
  );

  const handleClosePlaylistMenu = useCallback(() => {
    setPlaylistMenuState(null);
  }, []);

  const handleShufflePlayPlaylist = useCallback(
    (target: PlaylistMenuTarget) => {
      awaitingFreshQueueRef.current = true;
      sendYtmControl({ type: "shufflePlayPlaylist", playlistId: target.playlistId });
      showToast(`Shuffling ${target.title}`);
    },
    [showToast]
  );

  const handleStartPlaylistMix = useCallback(
    (target: PlaylistMenuTarget) => {
      awaitingFreshQueueRef.current = true;
      sendYtmControl({ type: "startPlaylistMix", playlistId: target.playlistId });
      showToast(`Started mix for ${target.title}`);
    },
    [showToast]
  );

  const handlePlayPlaylistNext = useCallback(
    (target: PlaylistMenuTarget) => {
      sendYtmControl({ type: "playPlaylistNext", playlistId: target.playlistId });
      showToast(`${target.title} will play next`);
    },
    [showToast]
  );

  const handleAddPlaylistToQueue = useCallback(
    (target: PlaylistMenuTarget) => {
      sendYtmControl({ type: "addPlaylistToQueue", playlistId: target.playlistId });
      showToast(`Added ${target.title} to queue`);
    },
    [showToast]
  );

  const handleSharePlaylist = useCallback(
    async (target: PlaylistMenuTarget) => {
      const shareUrl = buildPlaylistUrl(target.playlistId);
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast("Playlist link copied");
      } catch (_error) {
        showToast(shareUrl);
      }
    },
    [showToast]
  );

  const handleConfirmDeletePlaylist = useCallback(() => {
    if (!deletePlaylistTarget) return;
    const targetId = deletePlaylistTarget.playlistId;
    const targetBrowseId = deletePlaylistTarget.browseId;
    setIsDeletingPlaylist(true);
    setLibrarySections((previous) =>
      previous.map((section) => ({
        ...section,
        items: section.items.filter(
          (item) => item.playlistId !== targetId && item.browseId !== targetBrowseId
        ),
      }))
    );
    setPinnedPlaylists((previous) => {
      const next = previous.filter(
        (item) => item.playlistId !== targetId && item.browseId !== targetBrowseId
      );
      try {
        window.localStorage.setItem(PINNED_PLAYLISTS_STORAGE_KEY, JSON.stringify(next));
      } catch (_error) {}
      return next;
    });
    setDetailStack((previous) =>
      previous.filter(
        (entry) => entry.playlistId !== targetId && entry.browseId !== targetBrowseId
      )
    );
    sendYtmControl({ type: "deletePlaylist", playlistId: targetId });
  }, [deletePlaylistTarget]);

  const handleSelectHomeChip = (chip: BrowseChip) => {
    const clearing =
      chip.isSelected ||
      (homeActiveChipParams !== null && chip.params === homeActiveChipParams);
    const nextParams = clearing ? null : chip.params;
    setHomeActiveChipParams(nextParams);
    setBrowseError(null);
    setIsBrowseLoading(true);
    setHomeContinuation(null);
    sendYtmControl({
      type: "browse",
      browseId: chip.browseId || "FEmusic_home",
      params: nextParams ?? undefined,
      requestTag: "home",
    });
  };

  const handleLoadMoreHome = useCallback(() => {
    if (!homeContinuation || isLoadingMoreHome) return;
    setIsLoadingMoreHome(true);
    sendYtmControl({
      type: "browse",
      continuation: homeContinuation,
      requestTag: "home-more",
    });
  }, [homeContinuation, isLoadingMoreHome]);

  const accountProfile = useMemo<{ name: string | null; avatarUrl: string | null }>(() => {
    const profileSection = homeSections.find(
      (section) => Boolean(section.avatarUrl && section.strapline)
    );
    if (!profileSection) {
      return { name: null, avatarUrl: null };
    }
    return {
      name: profileSection.strapline ?? null,
      avatarUrl: profileSection.avatarUrl ?? null,
    };
  }, [homeSections]);

  const handleOpenSectionMore = (section: BrowseSection) => {
    if (section.playAllVideoId) {
      awaitingFreshQueueRef.current = true;
      sendYtmControl({
        type: "playWatch",
        videoId: section.playAllVideoId,
        playlistId: section.playAllPlaylistId ?? undefined,
      });
      return;
    }
    if (section.playAllPlaylistId && !section.moreBrowseId) {
      handleOpenBrowseDetail(
        section.playAllPlaylistId.startsWith("VL")
          ? section.playAllPlaylistId
          : `VL${section.playAllPlaylistId}`,
        section.title
      );
      return;
    }
    if (section.moreBrowseId) {
      handleOpenBrowseDetail(section.moreBrowseId, section.title);
      return;
    }
    setBrowseError(null);
    setIsBrowseLoading(false);
    setDetailStack((previous) => [
      ...previous,
      {
        title: section.title,
        browseId: `section:${section.title}`,
        subtitle: section.strapline || "From Home",
        artworkUrl: section.avatarUrl || "",
        playlistId: null,
        sections: [{ title: section.title, items: section.items }],
      },
    ]);
  };

  const handleOpenBrowseDetail = (
    browseId: string,
    title: string,
    meta?: { subtitle?: string; artworkUrl?: string; playlistId?: string | null }
  ) => {
    if (browseId.startsWith("offline-mix:")) {
      const mixId = browseId.slice("offline-mix:".length);
      const foundMix = smartMixes.find((entry) => entry.id === mixId);
      if (foundMix) {
        handleOpenSmartMix(foundMix);
      }
      return;
    }
    const resolvedMeta = {
      title: title || "Collection",
      subtitle: meta?.subtitle || "Playlist",
      artworkUrl: meta?.artworkUrl || "",
      playlistId: meta?.playlistId ?? null,
    };
    const cachedSections = detailCacheRef.current.get(browseId);
    const fetchedAt = detailFetchedAtRef.current.get(browseId) ?? 0;
    const isFresh = Boolean(cachedSections && Date.now() - fetchedAt < 30000);
    setBrowseError(null);
    setIsBrowseLoading(!cachedSections);
    setDetailStack((previous) => {
      const existingIndex = previous.findIndex((entry) => entry.browseId === browseId);
      if (existingIndex >= 0) {
        return previous.slice(0, existingIndex + 1);
      }
      return [
        ...previous,
        {
          title: resolvedMeta.title,
          browseId,
          subtitle: resolvedMeta.subtitle,
          artworkUrl: resolvedMeta.artworkUrl,
          playlistId: resolvedMeta.playlistId,
          sections: cachedSections ?? [],
        },
      ];
    });
    if (!isFresh) {
      sendYtmControl({ type: "browse", browseId, requestTag: "browse" });
    }
  };

  const handlePlaySearchResult = (item: SearchResultItem) => {
    if (item.videoId) {
      awaitingFreshQueueRef.current = true;
      sendYtmControl({
        type: "playWatch",
        videoId: item.videoId,
        playlistId: item.playlistId ?? undefined,
      });
    } else if (item.browseId) {
      setActiveTab("home");
      handleOpenBrowseDetail(item.browseId, item.title, {
        subtitle: item.subtitle,
        artworkUrl: item.artworkUrl,
        playlistId: item.playlistId,
      });
    } else if (item.playlistId) {
      const playlistBrowseId = item.playlistId.startsWith("VL")
        ? item.playlistId
        : `VL${item.playlistId}`;
      setActiveTab("home");
      handleOpenBrowseDetail(playlistBrowseId, item.title, {
        subtitle: item.subtitle,
        artworkUrl: item.artworkUrl,
        playlistId: item.playlistId,
      });
    }
  };

  const handlePlayCard = (item: BrowseCardItem) => {
    const currentDetail =
      detailStack.length > 0 ? detailStack[detailStack.length - 1] : null;
    const fallbackPlaylistId =
      currentDetail?.playlistId ??
      (currentDetail?.browseId?.startsWith("VL")
        ? currentDetail.browseId.slice(2)
        : undefined);

    if (item.videoId) {
      awaitingFreshQueueRef.current = true;
      sendYtmControl({
        type: "playWatch",
        videoId: item.videoId,
        playlistId: item.playlistId ?? fallbackPlaylistId ?? undefined,
      });
      return;
    }

    if (item.browseId?.startsWith("offline-mix:")) {
      const mixId = item.browseId.slice("offline-mix:".length);
      const foundMix = smartMixes.find((entry) => entry.id === mixId);
      if (foundMix && foundMix.tracks[0]) {
        awaitingFreshQueueRef.current = true;
        sendYtmControl({
          type: "playWatch",
          videoId: foundMix.tracks[0].videoId,
        });
      }
      return;
    }

    const rawPlaylistId =
      item.playlistId ??
      (item.browseId?.startsWith("VL") ? item.browseId.slice(2) : null);
    const resolvedPlaylistId = rawPlaylistId
      ? rawPlaylistId.startsWith("VL")
        ? rawPlaylistId.slice(2)
        : rawPlaylistId
      : null;
    if (resolvedPlaylistId) {
      awaitingFreshQueueRef.current = true;
      sendYtmControl({
        type: "playWatch",
        playlistId: resolvedPlaylistId,
      });
      return;
    }

    if (item.browseId) {
      handleOpenBrowseDetail(item.browseId, item.title, {
        subtitle: item.subtitle,
        artworkUrl: item.artworkUrl,
        playlistId: item.playlistId,
      });
    }
  };

  const handleSelectBrowseCard = (item: BrowseCardItem) => {
    if (item.videoId) {
      const currentDetail =
        detailStack.length > 0 ? detailStack[detailStack.length - 1] : null;
      const fallbackPlaylistId =
        currentDetail?.playlistId ??
        (currentDetail?.browseId?.startsWith("VL")
          ? currentDetail.browseId.slice(2)
          : undefined);
      awaitingFreshQueueRef.current = true;
      sendYtmControl({
        type: "playWatch",
        videoId: item.videoId,
        playlistId: item.playlistId ?? fallbackPlaylistId ?? undefined,
      });
    } else if (item.browseId) {
      handleOpenBrowseDetail(item.browseId, item.title, {
        subtitle: item.subtitle,
        artworkUrl: item.artworkUrl,
        playlistId: item.playlistId,
      });
    } else if (item.playlistId) {
      const playlistBrowseId = item.playlistId.startsWith("VL")
        ? item.playlistId
        : `VL${item.playlistId}`;
      handleOpenBrowseDetail(playlistBrowseId, item.title, {
        subtitle: item.subtitle,
        artworkUrl: item.artworkUrl,
        playlistId: item.playlistId,
      });
    }
  };

  const handleSelectQueueItem = (item: QueueItem) => {
    awaitingFreshQueueRef.current = false;
    setQueueItems((previous) =>
      previous.map((entry) => ({
        ...entry,
        selected: entry.videoId === item.videoId,
      }))
    );
    sendYtmControl({
      type: "selectQueueIndex",
      index: item.index,
      videoId: item.videoId,
      playlistId: item.playlistId ?? undefined,
    });
  };

  const handlePreviousTrack = () => {
    if (getPlaybackTime() > 3) {
      sendYtmControl({ type: "seek", seconds: 0 });
      return;
    }
    const currentIndex = queueItems.findIndex((entry) => entry.videoId === playerState.videoId);
    if (currentIndex > 0) {
      handleSelectQueueItem(queueItems[currentIndex - 1]);
      return;
    }
    sendYtmControl({ type: "previous" });
  };

  const handleNextTrack = () => {
    const currentIndex = queueItems.findIndex((entry) => entry.videoId === playerState.videoId);
    if (currentIndex >= 0 && currentIndex + 1 < queueItems.length) {
      handleSelectQueueItem(queueItems[currentIndex + 1]);
      return;
    }
    if (playerState.repeatMode === "ALL" && queueItems.length > 0) {
      handleSelectQueueItem(queueItems[0]);
      return;
    }
    sendYtmControl({ type: "next" });
  };

  const handleToggleShuffle = () => {
    awaitingFreshQueueRef.current = true;
    sendYtmControl({ type: "toggleShuffle" });
  };

  const handleReorderQueue = useCallback((fromIndex: number, toIndex: number) => {
    setQueueItems((previous) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= previous.length ||
        toIndex >= previous.length ||
        fromIndex === toIndex
      ) {
        return previous;
      }
      const next = previous.slice();
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next.map((entry, index) => ({ ...entry, index }));
    });
  }, []);

  const handleDismissQueue = useCallback(() => {
    setQueueItems([]);
    showToast("Queue cleared");
  }, [showToast]);

  const handleToggleAutoplay = useCallback(() => {
    sendYtmControl({ type: "toggleAutoplay" });
  }, []);

  const handleToggleSubscribe = useCallback(
    (channelId: string, currentlySubscribed: boolean) => {
      sendYtmControl({
        type: currentlySubscribed ? "unsubscribe" : "subscribe",
        channelId,
      });
      setDetailMetaMap((previous) => {
        const currentDetail = detailStack[detailStack.length - 1];
        if (!currentDetail) return previous;
        const existing = previous[currentDetail.browseId];
        if (!existing) return previous;
        return {
          ...previous,
          [currentDetail.browseId]: { ...existing, isSubscribed: !currentlySubscribed },
        };
      });
      showToast(currentlySubscribed ? "Unsubscribed" : "Subscribed");
    },
    [detailStack, showToast]
  );

  const handleArtistShuffle = useCallback((meta: BrowseDetailMeta) => {
    awaitingFreshQueueRef.current = true;
    sendYtmControl({
      type: "playWatch",
      videoId: meta.shuffleVideoId ?? undefined,
      playlistId: meta.shufflePlaylistId ?? undefined,
      params: meta.shuffleParams ?? "wAEB",
    });
  }, []);

  const handleArtistMix = useCallback((meta: BrowseDetailMeta) => {
    awaitingFreshQueueRef.current = true;
    sendYtmControl({
      type: "playWatch",
      videoId: meta.radioVideoId ?? undefined,
      playlistId: meta.radioPlaylistId ?? undefined,
      params: meta.radioParams ?? undefined,
    });
  }, []);

  const handleShareChannel = useCallback(
    async (channelId: string) => {
      const shareUrl = `https://music.youtube.com/channel/${channelId}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast("Artist link copied");
      } catch (_error) {
        showToast(shareUrl);
      }
    },
    [showToast]
  );

  const handleToggleSaveToLibrary = useCallback(
    (playlistId: string, currentlySaved: boolean) => {
      sendYtmControl({
        type: currentlySaved ? "removePlaylistFromLibrary" : "savePlaylistToLibrary",
        playlistId,
      });
      setDetailMetaMap((previous) => {
        const currentDetail = detailStack[detailStack.length - 1];
        if (!currentDetail) return previous;
        const existing = previous[currentDetail.browseId];
        if (!existing) return previous;
        return {
          ...previous,
          [currentDetail.browseId]: { ...existing, isSavedToLibrary: !currentlySaved },
        };
      });
      feedFetchedAtRef.current.library = 0;
      showToast(currentlySaved ? "Removed from library" : "Saved to library");
    },
    [detailStack, showToast]
  );

  const handleMovePlaylistItem = useCallback(
    (setVideoId: string, beforeSetVideoId: string | null) => {
      const currentDetail = detailStack[detailStack.length - 1];
      const playlistId =
        currentDetail?.playlistId ??
        (currentDetail?.browseId?.startsWith("VL") ? currentDetail.browseId.slice(2) : null);
      if (!playlistId) return;
      sendYtmControl({
        type: "movePlaylistVideo",
        playlistId,
        setVideoId,
        beforeSetVideoId: beforeSetVideoId ?? undefined,
      });
      setDetailStack((previous) => {
        if (previous.length === 0) return previous;
        const lastIndex = previous.length - 1;
        const current = previous[lastIndex];
        const nextSections = current.sections.map((section) => {
          const fromIdx = section.items.findIndex((entry) => entry.setVideoId === setVideoId);
          if (fromIdx < 0) return section;
          const items = section.items.slice();
          const [moved] = items.splice(fromIdx, 1);
          const toIdx = beforeSetVideoId
            ? items.findIndex((entry) => entry.setVideoId === beforeSetVideoId)
            : items.length;
          items.splice(toIdx >= 0 ? toIdx : items.length, 0, moved);
          return { ...section, items };
        });
        const next = previous.slice();
        next[lastIndex] = { ...current, sections: nextSections };
        return next;
      });
    },
    [detailStack]
  );

  useKeyboardShortcuts({
    onPlayPause: () => sendYtmControl({ type: "playPause" }),
    onNext: handleNextTrack,
    onPrevious: handlePreviousTrack,
    onSeekRelative: (deltaSeconds) => {
      const currentTime = getPlaybackTime();
      const nextTime = Math.max(
        0,
        Math.min(playerState.duration || currentTime + deltaSeconds, currentTime + deltaSeconds)
      );
      sendYtmControl({ type: "seek", seconds: nextTime });
    },
    onVolumeRelative: (deltaVolume) => {
      const nextVolume = Math.max(0, Math.min(1, playerState.volume + deltaVolume));
      sendYtmControl({ type: "setVolume", volume: nextVolume });
    },
    onToggleMute: () => sendYtmControl({ type: "toggleMute" }),
    onLike: () => sendYtmControl({ type: "like" }),
    onFocusSearch: () => {
      setIsPlayerOpen(false);
      setActiveTab("search");
      setSearchFocusSignal((previous) => previous + 1);
    },
    onEscape: () => {
      if (isPlayerOpen) {
        setIsPlayerOpen(false);
      }
    },
    onOpenSettings: () => setIsSettingsOpen(true),
    isSuspended:
      isSettingsOpen ||
      isIsolationModalOpen ||
      isAudioFxOpen ||
      isStatsOpen ||
      isCommandPaletteOpen ||
      isLyricCardOpen ||
      isNewPlaylistOpen ||
      Boolean(deletePlaylistTarget) ||
      Boolean(saveToPlaylistTarget) ||
      Boolean(songMenuState) ||
      Boolean(playlistMenuState),
  });

  const handleRequestLyrics = useCallback((browseId: string) => {
    setIsLoadingLyrics(true);
    sendYtmControl({
      type: "browse",
      browseId,
      requestTag: "lyrics",
    });
  }, []);

  const handleRequestRelated = useCallback((browseId: string) => {
    sendYtmControl({
      type: "browse",
      browseId,
      requestTag: "related",
    });
  }, []);

  const handleToggleMediaKeys = async (enabled: boolean) => {
    const nextStatus = await setMediaKeysEnabled(enabled);
    if (nextStatus) {
      setAudioIsolation(nextStatus);
    }
  };

  const handleRebindMediaKeys = async () => {
    const nextStatus = await rebindMediaKeys();
    if (nextStatus) {
      setAudioIsolation(nextStatus);
    }
  };

  const sidebarPlaylists = useMemo<BrowseCardItem[]>(() => {
    const combined: BrowseCardItem[] = [];
    const seen = new Set<string>();
    const addUnique = (item: BrowseCardItem) => {
      const key =
        item.browseId ??
        (item.playlistId
          ? item.playlistId.startsWith("VL")
            ? item.playlistId
            : `VL${item.playlistId}`
          : null);
      if (!key || seen.has(key)) return;
      seen.add(key);
      combined.push({ ...item, browseId: key });
    };
    for (const pinned of pinnedPlaylists) {
      addUnique(pinned);
    }
    for (const section of librarySections) {
      for (const item of section.items) {
        addUnique(item);
      }
    }
    return combined;
  }, [librarySections, pinnedPlaylists]);

  const handleSelectSidebarPlaylist = (item: BrowseCardItem) => {
    setIsPlayerOpen(false);
    setActiveTab("library");
    handleSelectBrowseCard(item);
  };

  const paletteActionsRef = useRef({
    selectTab: handleSelectTab,
    nextTrack: handleNextTrack,
    previousTrack: handlePreviousTrack,
    toggleShuffle: handleToggleShuffle,
    toggleTaskbarBar: handleToggleTaskbarBar,
    selectSleepTimer: handleSelectSleepTimer,
    selectSidebarPlaylist: handleSelectSidebarPlaylist,
    selectQueueItem: handleSelectQueueItem,
  });
  paletteActionsRef.current = {
    selectTab: handleSelectTab,
    nextTrack: handleNextTrack,
    previousTrack: handlePreviousTrack,
    toggleShuffle: handleToggleShuffle,
    toggleTaskbarBar: handleToggleTaskbarBar,
    selectSleepTimer: handleSelectSleepTimer,
    selectSidebarPlaylist: handleSelectSidebarPlaylist,
    selectQueueItem: handleSelectQueueItem,
  };

  const paletteCommands = useMemo<PaletteCommand[]>(() => {
    const items: PaletteCommand[] = [
      { id: "nav-home", label: "Go to Home", category: "Navigate", onExecute: () => paletteActionsRef.current.selectTab("home") },
      { id: "nav-explore", label: "Go to Explore", category: "Navigate", onExecute: () => paletteActionsRef.current.selectTab("explore") },
      { id: "nav-search", label: "Go to Search", category: "Navigate", keywords: "find query", onExecute: () => { setIsPlayerOpen(false); setActiveTab("search"); setSearchFocusSignal((previous) => previous + 1); } },
      { id: "nav-library", label: "Go to Library", category: "Navigate", onExecute: () => paletteActionsRef.current.selectTab("library") },
      { id: "nav-history", label: "Go to History", category: "Navigate", onExecute: () => paletteActionsRef.current.selectTab("history") },
      { id: "pb-play-pause", label: playerState.isPlaying ? "Pause playback" : "Resume playback", category: "Playback", keywords: "play pause toggle", onExecute: () => sendYtmControl({ type: "playPause" }) },
      { id: "pb-next", label: "Next track", category: "Playback", keywords: "skip forward", onExecute: () => paletteActionsRef.current.nextTrack() },
      { id: "pb-prev", label: "Previous track", category: "Playback", keywords: "back rewind", onExecute: () => paletteActionsRef.current.previousTrack() },
      { id: "pb-mute", label: playerState.isMuted ? "Unmute audio" : "Mute audio", category: "Playback", onExecute: () => sendYtmControl({ type: "toggleMute" }) },
      { id: "pb-shuffle", label: "Toggle Shuffle", category: "Playback", onExecute: () => paletteActionsRef.current.toggleShuffle() },
      { id: "pb-repeat", label: "Cycle Repeat mode", category: "Playback", onExecute: () => sendYtmControl({ type: "toggleRepeat" }) },
      { id: "pb-like", label: playerState.likeStatus === "LIKE" ? "Unlike current song" : "Like current song", category: "Playback", onExecute: () => sendYtmControl({ type: "like" }) },
      { id: "pb-open-player", label: isPlayerOpen ? "Close Full Player" : "Open Full Player", category: "Playback", keywords: "now playing lyrics queue", onExecute: () => setIsPlayerOpen((previous) => !previous) },
      { id: "tool-eq", label: "Open Equalizer & Audio FX", category: "Tools", keywords: "eq bass boost audio sound", onExecute: () => setIsAudioFxOpen(true) },
      { id: "tool-stats", label: "Open Listening Stats", category: "Tools", keywords: "wrapped analytics streak heatmap", onExecute: () => { setListeningStats(statsRef.current); setIsStatsOpen(true); } },
      { id: "tool-lyrics-overlay", label: lyricsOverlayVisible ? "Hide Floating Lyrics Overlay" : "Show Floating Lyrics Overlay", category: "Tools", keywords: "pip floating overlay desktop lyrics", onExecute: () => { void setLyricsOverlayVisible(!lyricsOverlayVisible).then(setLyricsOverlayVisibleState); } },
      { id: "tool-lyrics-lock", label: lyricsOverlayConfig.clickThrough ? "Unlock Lyrics Overlay (disable click-through)" : "Lock Lyrics Overlay (enable click-through)", category: "Tools", keywords: "unlock lock click through overlay lyrics", onExecute: () => { void setLyricsOverlayClickThrough(!lyricsOverlayConfig.clickThrough); } },
      { id: "tool-quick-launcher", label: "Open Quick Search Launcher (Alt+Space)", category: "Tools", keywords: "quick launcher search mini spotlight alt space", onExecute: () => { void toggleQuickLauncher(true); } },
      { id: "tool-export-backup", label: "Export Local Backup (JSON)", category: "Tools", keywords: "backup export save settings stats offline json", onExecute: () => { try { const fileName = downloadLocalBackupFile(); showToast(`Saved ${fileName}`); } catch (_error) { showToast("Failed to export backup"); } } },
      { id: "tool-lyric-card", label: "Share Lyric Card", category: "Tools", keywords: "export image card quote", onExecute: () => { if (lyricsData) { setLyricCardActiveIndex(0); setIsLyricCardOpen(true); } else { showToast("No lyrics loaded for this song"); } } },
      { id: "tool-settings", label: "Open Settings", category: "Tools", keywords: "preferences discord tray theme hotkeys", onExecute: () => setIsSettingsOpen(true) },
      { id: "tool-lock", label: "Open Audio Lock", category: "Tools", keywords: "media keys isolation", onExecute: () => setIsIsolationModalOpen(true) },
      { id: "tool-new-playlist", label: "Create New Playlist", category: "Tools", onExecute: () => { setEditingPlaylist(null); setNewPlaylistSeedSong(null); setIsNewPlaylistOpen(true); } },
      { id: "tool-theme", label: isDarkMode ? "Switch to Light Theme" : "Switch to Dark Theme", category: "Tools", onExecute: () => setSettings((previous) => ({ ...previous, themePreference: isDarkMode ? "light" : "dark" })) },
      { id: "tool-taskbar", label: taskbarBarEnabled ? "Hide Taskbar Bar" : "Show Taskbar Bar", category: "Tools", onExecute: () => { void paletteActionsRef.current.toggleTaskbarBar(); } },
      { id: "sleep-off", label: "Sleep Timer: Off", category: "Sleep", onExecute: () => paletteActionsRef.current.selectSleepTimer({ kind: "off" }) },
      { id: "sleep-15", label: "Sleep Timer: 15 minutes", category: "Sleep", onExecute: () => paletteActionsRef.current.selectSleepTimer({ kind: "minutes", minutes: 15 }) },
      { id: "sleep-30", label: "Sleep Timer: 30 minutes", category: "Sleep", onExecute: () => paletteActionsRef.current.selectSleepTimer({ kind: "minutes", minutes: 30 }) },
      { id: "sleep-60", label: "Sleep Timer: 60 minutes", category: "Sleep", onExecute: () => paletteActionsRef.current.selectSleepTimer({ kind: "minutes", minutes: 60 }) },
      { id: "sleep-end", label: "Sleep Timer: End of track", category: "Sleep", onExecute: () => paletteActionsRef.current.selectSleepTimer({ kind: "end_of_track" }) },
    ];

    for (const preset of EQ_PRESETS) {
      items.push({
        id: `eq-${preset.name}`,
        label: `EQ Preset: ${preset.name}`,
        category: "EQ",
        keywords: "equalizer audio sound",
        onExecute: () => {
          setAudioFxSettings((previous) => ({
            ...previous,
            enabled: preset.name !== "Flat",
            preset: preset.name,
            bands: preset.bands.slice(),
            bassBoost: preset.bassBoost,
          }));
          showToast(`EQ set to ${preset.name}`);
        },
      });
    }

    for (const mix of smartMixes) {
      items.push({
        id: `offline-mix-${mix.id}`,
        label: mix.title,
        subtitle: `Offline Mix • ${mix.tracks.length} tracks • Local only`,
        category: "Offline",
        keywords: "smart mix local offline playlist",
        onExecute: () => handleOpenSmartMix(mix),
      });
    }

    for (const playlist of sidebarPlaylists) {
      items.push({
        id: `pl-${playlist.browseId ?? playlist.id}`,
        label: playlist.title,
        subtitle: playlist.subtitle,
        category: "Playlist",
        onExecute: () => paletteActionsRef.current.selectSidebarPlaylist(playlist),
      });
    }

    for (const queueItem of queueItems.slice(0, 60)) {
      items.push({
        id: `q-${queueItem.videoId}-${queueItem.index}`,
        label: queueItem.title,
        subtitle: queueItem.artist,
        category: "Queue",
        onExecute: () => {
          paletteActionsRef.current.selectQueueItem(queueItem);
          setIsPlayerOpen(true);
        },
      });
    }

    return items;
  }, [
    handleSelectQueueItem,
    handleOpenSmartMix,
    isDarkMode,
    isPlayerOpen,
    lyricsData,
    lyricsOverlayConfig.clickThrough,
    lyricsOverlayVisible,
    playerState.isMuted,
    playerState.isPlaying,
    playerState.likeStatus,
    queueItems,
    showToast,
    sidebarPlaylists,
    smartMixes,
    taskbarBarEnabled,
  ]);

  const isAudioFxActive = audioFxSettings.enabled;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-surface text-on-surface">
      <TitleBar
        isDarkMode={isDarkMode}
        onToggleDarkMode={() =>
          setSettings((previous) => ({ ...previous, themePreference: isDarkMode ? "light" : "dark" }))
        }
        onOpenSettings={() => setIsSettingsOpen(true)}
        isSignedIn={playerState.isSignedIn}
        accountName={accountProfile.name}
        accountAvatarUrl={accountProfile.avatarUrl}
        engineReady={playerState.engineReady}
        ytmWindowVisible={ytmWindowVisible}
        onOpenSignIn={handleOpenSignIn}
        onSwitchAccount={handleSwitchAccount}
        onSignOut={handleSignOut}
        onOpenLibrary={() => {
          setIsPlayerOpen(false);
          handleSelectTab("library");
        }}
        onOpenHistory={() => {
          setIsPlayerOpen(false);
          handleSelectTab("history");
        }}
        onOpenNewPlaylist={() => {
          setIsPlayerOpen(false);
          setEditingPlaylist(null);
          setNewPlaylistSeedSong(null);
          setIsNewPlaylistOpen(true);
        }}
        onRefreshLibrary={handleRefreshLibrary}
        taskbarBarEnabled={taskbarBarEnabled}
        onToggleTaskbarBar={handleToggleTaskbarBar}
        audioIsolation={audioIsolation}
        onOpenAudioIsolation={() => setIsIsolationModalOpen(true)}
        onOpenAudioFx={() => setIsAudioFxOpen(true)}
        onOpenStats={() => {
          setListeningStats(statsRef.current);
          setIsStatsOpen(true);
        }}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <NavigationRail
          activeTab={activeTab}
          playlists={sidebarPlaylists}
          pinnedIds={pinnedIds}
          activePlaylistBrowseId={
            activeTab === "library" && detailStack.length > 0
              ? detailStack[detailStack.length - 1].browseId
              : null
          }
          onSelectTab={handleSelectTab}
          onSelectPlaylist={handleSelectSidebarPlaylist}
          onPlayPlaylist={handlePlayCard}
          onOpenPlaylistMenu={handleOpenPlaylistMenu}
          onOpenNewPlaylist={() => {
            setEditingPlaylist(null);
            setNewPlaylistSeedSong(null);
            setIsNewPlaylistOpen(true);
          }}
        />

        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          <main
            aria-hidden={isBackgroundSuspended}
            style={
              isBackgroundSuspended
                ? { contentVisibility: "hidden", visibility: "hidden" }
                : undefined
            }
            className="relative min-h-0 flex-1 overflow-hidden"
          >
            {activeTab === "search" ? (
              <SearchView
                results={searchResults}
                suggestions={searchSuggestions}
                lastQuery={lastSearchQuery}
                activeFilterParams={searchFilterParams}
                focusSignal={searchFocusSignal}
                isSearching={isSearching}
                error={searchError}
                pinnedIds={pinnedIds}
                onTogglePin={handleTogglePin}
                onRequestSuggestions={handleFetchSearchSuggestions}
                onSearch={handleSearch}
                onPlayItem={handlePlaySearchResult}
                onPlayNow={handlePlayCard}
                onOpenSongMenu={handleOpenSongMenu}
                onOpenPlaylistMenu={handleOpenPlaylistMenu}
              />
            ) : null}

            {activeTab === "explore" ? (
              <BrowseView
                title={detailStack.length > 0 ? detailStack[detailStack.length - 1].title : "Explore"}
                subtitle={
                  detailStack.length > 0
                    ? "Tracks and items from YouTube Music"
                    : "New releases, charts, moods & genres"
                }
                sections={
                  detailStack.length > 0 ? detailStack[detailStack.length - 1].sections : exploreSections
                }
                isSignedIn={playerState.isSignedIn}
                isLoading={isBrowseLoading}
                error={browseError}
                canGoBack={detailStack.length > 0}
                pinnedIds={pinnedIds}
                currentDetailPinItem={currentDetailPinItem}
                activePlaylistId={
                  detailStack.length > 0 ? detailStack[detailStack.length - 1].playlistId : null
                }
                detailChannelId={
                  detailStack.length > 0 ? detailMetaMap[detailStack[detailStack.length - 1].browseId]?.channelId : null
                }
                detailMeta={
                  detailStack.length > 0 ? detailMetaMap[detailStack[detailStack.length - 1].browseId] ?? null : null
                }
                isSubscribed={
                  detailStack.length > 0 ? detailMetaMap[detailStack[detailStack.length - 1].browseId]?.isSubscribed : null
                }
                isSavedToLibrary={
                  detailStack.length > 0 ? detailMetaMap[detailStack[detailStack.length - 1].browseId]?.isSavedToLibrary : null
                }
                onToggleSubscribe={handleToggleSubscribe}
                onToggleSaveToLibrary={handleToggleSaveToLibrary}
                onArtistShuffle={handleArtistShuffle}
                onArtistMix={handleArtistMix}
                onShareChannel={handleShareChannel}
                onMovePlaylistItem={handleMovePlaylistItem}
                onTogglePin={handleTogglePin}
                onBack={() => {
                  setBrowseError(null);
                  setDetailStack((previous) => previous.slice(0, -1));
                }}
                onRetry={() => {
                  setBrowseError(null);
                  setIsBrowseLoading(true);
                  if (detailStack.length > 0) {
                    sendYtmControl({
                      type: "browse",
                      browseId: detailStack[detailStack.length - 1].browseId,
                      requestTag: "browse",
                    });
                  } else {
                    sendYtmControl({
                      type: "browse",
                      browseId: "FEmusic_explore",
                      requestTag: "explore",
                    });
                  }
                }}
                onSelectCard={handleSelectBrowseCard}
                onPlayCard={handlePlayCard}
                onOpenSongMenu={handleOpenSongMenu}
                onOpenPlaylistMenu={handleOpenPlaylistMenu}
                onOpenSignIn={handleOpenSignIn}
              />
            ) : null}

            {activeTab === "history" ? (
              <BrowseView
                title={detailStack.length > 0 ? detailStack[detailStack.length - 1].title : "History"}
                subtitle={
                  detailStack.length > 0
                    ? "Tracks and items from YouTube Music"
                    : "Songs and videos you recently played"
                }
                sections={
                  detailStack.length > 0 ? detailStack[detailStack.length - 1].sections : historySections
                }
                isSignedIn={playerState.isSignedIn}
                isLoading={isBrowseLoading}
                error={browseError}
                canGoBack={detailStack.length > 0}
                pinnedIds={pinnedIds}
                currentDetailPinItem={currentDetailPinItem}
                activePlaylistId={
                  detailStack.length > 0 ? detailStack[detailStack.length - 1].playlistId : null
                }
                onTogglePin={handleTogglePin}
                onBack={() => {
                  setBrowseError(null);
                  setDetailStack((previous) => previous.slice(0, -1));
                }}
                onRetry={() => {
                  setBrowseError(null);
                  setIsBrowseLoading(true);
                  if (detailStack.length > 0) {
                    sendYtmControl({
                      type: "browse",
                      browseId: detailStack[detailStack.length - 1].browseId,
                      requestTag: "browse",
                    });
                  } else {
                    sendYtmControl({
                      type: "browse",
                      browseId: "FEmusic_history",
                      requestTag: "history",
                    });
                  }
                }}
                onSelectCard={handleSelectBrowseCard}
                onPlayCard={handlePlayCard}
                onOpenSongMenu={handleOpenSongMenu}
                onOpenPlaylistMenu={handleOpenPlaylistMenu}
                onOpenSignIn={handleOpenSignIn}
              />
            ) : null}

            {activeTab === "home" ? (
              detailStack.length > 0 ? (
                <BrowseView
                  title={detailStack[detailStack.length - 1].title}
                  subtitle="Tracks and items from YouTube Music"
                  sections={detailStack[detailStack.length - 1].sections}
                  isSignedIn={playerState.isSignedIn}
                  isLoading={isBrowseLoading}
                  error={browseError}
                  canGoBack={true}
                  pinnedIds={pinnedIds}
                  currentDetailPinItem={currentDetailPinItem}
                  activePlaylistId={detailStack[detailStack.length - 1].playlistId}
                  detailChannelId={detailMetaMap[detailStack[detailStack.length - 1].browseId]?.channelId}
                  detailMeta={detailMetaMap[detailStack[detailStack.length - 1].browseId] ?? null}
                  isSubscribed={detailMetaMap[detailStack[detailStack.length - 1].browseId]?.isSubscribed}
                  isSavedToLibrary={detailMetaMap[detailStack[detailStack.length - 1].browseId]?.isSavedToLibrary}
                  onToggleSubscribe={handleToggleSubscribe}
                  onToggleSaveToLibrary={handleToggleSaveToLibrary}
                  onArtistShuffle={handleArtistShuffle}
                  onArtistMix={handleArtistMix}
                  onShareChannel={handleShareChannel}
                  onMovePlaylistItem={handleMovePlaylistItem}
                  onTogglePin={handleTogglePin}
                  onBack={() => {
                    setBrowseError(null);
                    setDetailStack((previous) => previous.slice(0, -1));
                  }}
                  onRetry={() => {
                    const currentDetail = detailStack[detailStack.length - 1];
                    if (currentDetail.browseId.startsWith("section:")) {
                      return;
                    }
                    setBrowseError(null);
                    setIsBrowseLoading(true);
                    sendYtmControl({
                      type: "browse",
                      browseId: currentDetail.browseId,
                      requestTag: "browse",
                    });
                  }}
                  onSelectCard={handleSelectBrowseCard}
                  onPlayCard={handlePlayCard}
                  onOpenSongMenu={handleOpenSongMenu}
                  onOpenPlaylistMenu={handleOpenPlaylistMenu}
                  onOpenSignIn={handleOpenSignIn}
                />
              ) : (
                <HomeView
                  sections={homeSections}
                  chips={homeChips}
                  activeChipParams={homeActiveChipParams}
                  engineReady={playerState.engineReady}
                  isSignedIn={playerState.isSignedIn}
                  isLoading={isBrowseLoading}
                  isLoadingMore={isLoadingMoreHome}
                  hasMore={Boolean(homeContinuation)}
                  error={browseError}
                  pinnedIds={pinnedIds}
                  onSelectChip={handleSelectHomeChip}
                  onRetry={() => {
                    setBrowseError(null);
                    setIsBrowseLoading(true);
                    setHomeContinuation(null);
                    sendYtmControl({
                      type: "browse",
                      browseId: "FEmusic_home",
                      params: homeActiveChipParams ?? undefined,
                      requestTag: "home",
                    });
                  }}
                  onLoadMore={handleLoadMoreHome}
                  onSelectCard={handleSelectBrowseCard}
                  onPlayCard={handlePlayCard}
                  onOpenSongMenu={handleOpenSongMenu}
                  onOpenPlaylistMenu={handleOpenPlaylistMenu}
                  onOpenMore={handleOpenSectionMore}
                  onTogglePin={handleTogglePin}
                  onOpenSignIn={handleOpenSignIn}
                />
              )
            ) : null}

            {activeTab === "library" ? (
              <BrowseView
                title={detailStack.length > 0 ? detailStack[detailStack.length - 1].title : "Library"}
                subtitle={
                  detailStack.length > 0
                    ? "Tracks and items from your library"
                    : "Saved playlists, albums, and liked music"
                }
                sections={
                  detailStack.length > 0
                    ? detailStack[detailStack.length - 1].sections
                    : librarySectionsWithPins
                }
                isSignedIn={playerState.isSignedIn}
                isLoading={isBrowseLoading}
                error={browseError}
                canGoBack={detailStack.length > 0}
                pinnedIds={pinnedIds}
                currentDetailPinItem={currentDetailPinItem}
                activePlaylistId={
                  detailStack.length > 0 ? detailStack[detailStack.length - 1].playlistId : null
                }
                showNewPlaylistButton={detailStack.length === 0}
                showLibraryFilters={detailStack.length === 0}
                detailChannelId={
                  detailStack.length > 0 ? detailMetaMap[detailStack[detailStack.length - 1].browseId]?.channelId : null
                }
                detailMeta={
                  detailStack.length > 0 ? detailMetaMap[detailStack[detailStack.length - 1].browseId] ?? null : null
                }
                isSubscribed={
                  detailStack.length > 0 ? detailMetaMap[detailStack[detailStack.length - 1].browseId]?.isSubscribed : null
                }
                isSavedToLibrary={
                  detailStack.length > 0 ? detailMetaMap[detailStack[detailStack.length - 1].browseId]?.isSavedToLibrary : null
                }
                onToggleSubscribe={handleToggleSubscribe}
                onToggleSaveToLibrary={handleToggleSaveToLibrary}
                onArtistShuffle={handleArtistShuffle}
                onArtistMix={handleArtistMix}
                onShareChannel={handleShareChannel}
                onMovePlaylistItem={handleMovePlaylistItem}
                onOpenNewPlaylist={() => {
                  setEditingPlaylist(null);
                  setNewPlaylistSeedSong(null);
                  setIsNewPlaylistOpen(true);
                }}
                onTogglePin={handleTogglePin}
                onBack={() => {
                  setBrowseError(null);
                  setDetailStack((previous) => previous.slice(0, -1));
                }}
                onRetry={() => {
                  setBrowseError(null);
                  setIsBrowseLoading(true);
                  if (detailStack.length > 0) {
                    const currentDetail = detailStack[detailStack.length - 1];
                    sendYtmControl({
                      type: "browse",
                      browseId: currentDetail.browseId,
                      requestTag: "browse",
                    });
                  } else {
                    sendYtmControl({
                      type: "browse",
                      browseId: "FEmusic_library_landing",
                      requestTag: "library",
                    });
                  }
                }}
                onSelectCard={handleSelectBrowseCard}
                onPlayCard={handlePlayCard}
                onOpenSongMenu={handleOpenSongMenu}
                onOpenPlaylistMenu={handleOpenPlaylistMenu}
                onOpenSignIn={handleOpenSignIn}
              />
            ) : null}
          </main>

          <motion.div
            animate={
              isPlayerOpen
                ? { opacity: 0, scale: 0.985 }
                : { opacity: 1, scale: 1 }
            }
            transition={{ duration: isPlayerOpen ? 0.14 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            style={
              isBackgroundSuspended
                ? { contentVisibility: "hidden", visibility: "hidden" }
                : undefined
            }
            className="shrink-0 transform-gpu"
          >
            <MiniTransportBar
              playerState={playerState}
              onPlayPause={() => sendYtmControl({ type: "playPause" })}
              onNext={handleNextTrack}
              onPrevious={handlePreviousTrack}
              onSetVolume={(volume) => sendYtmControl({ type: "setVolume", volume })}
              onToggleMute={() => sendYtmControl({ type: "toggleMute" })}
              onToggleRepeat={() => sendYtmControl({ type: "toggleRepeat" })}
              onToggleShuffle={handleToggleShuffle}
              onSeek={(seconds) => sendYtmControl({ type: "seek", seconds })}
              onOpenPlayer={handleOpenPlayer}
            />
          </motion.div>

          <AnimatePresence>
            {isPlayerOpen ? (
              <motion.div
                key="full-player-overlay"
                initial={{
                  clipPath: "inset(calc(100% - 76px) 0px 0px 0px round 20px)",
                  opacity: 0.9,
                }}
                animate={{
                  clipPath: "inset(0% 0px 0px 0px round 0px)",
                  opacity: 1,
                  transition: { duration: 0.34, ease: [0.22, 1, 0.36, 1] },
                }}
                exit={{
                  clipPath: "inset(calc(100% - 76px) 0px 0px 0px round 20px)",
                  opacity: 0,
                  pointerEvents: "none",
                  transition: { duration: 0.25, ease: [0.4, 0, 0.2, 1] },
                }}
                onAnimationComplete={() => {
                  if (isPlayerOpenRef.current) {
                    setIsBackgroundSuspended(true);
                  }
                }}
                className="absolute inset-0 z-20 transform-gpu overflow-hidden bg-surface will-change-[clip-path,opacity]"
              >
                <motion.div
                  initial={{ y: 28, scale: 0.97, opacity: 0.25 }}
                  animate={{
                    y: 0,
                    scale: 1,
                    opacity: 1,
                    transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] },
                  }}
                  exit={{
                    y: 24,
                    scale: 0.97,
                    opacity: 0,
                    transition: { duration: 0.18, ease: [0.4, 0, 1, 1] },
                  }}
                  className="h-full w-full transform-gpu will-change-transform"
                >
                  <NowPlayingView
                    playerState={playerState}
                    queueItems={queueItems}
                    lyricsData={lyricsData}
                    lyricsBrowseId={lyricsBrowseId}
                    isLoadingLyrics={isLoadingLyrics}
                    relatedSections={relatedSections}
                    relatedBrowseId={relatedBrowseId}
                    onPlayPause={() => sendYtmControl({ type: "playPause" })}
                    onNext={handleNextTrack}
                    onPrevious={handlePreviousTrack}
                    onSeek={(seconds) => sendYtmControl({ type: "seek", seconds })}
                    onSetVolume={(volume) => sendYtmControl({ type: "setVolume", volume })}
                    onToggleMute={() => sendYtmControl({ type: "toggleMute" })}
                    onToggleRepeat={() => sendYtmControl({ type: "toggleRepeat" })}
                    onToggleShuffle={handleToggleShuffle}
                    onLike={() => sendYtmControl({ type: "like" })}
                    onDislike={() => sendYtmControl({ type: "dislike" })}
                    onSelectQueueItem={handleSelectQueueItem}
                    onReorderQueue={handleReorderQueue}
                    onDismissQueue={handleDismissQueue}
                    onToggleAutoplay={handleToggleAutoplay}
                    sleepTimerLabel={sleepCountdownLabel}
                    onSelectSleepTimer={handleSelectSleepTimer}
                    onSelectPlaybackRate={(rate) => sendYtmControl({ type: "setPlaybackRate", rate })}
                    onOpenAudioFx={() => setIsAudioFxOpen(true)}
                    isAudioFxActive={isAudioFxActive}
                    onOpenLyricCard={(activeIndex) => {
                      setLyricCardActiveIndex(activeIndex);
                      setIsLyricCardOpen(true);
                    }}
                    lyricsOverlayVisible={lyricsOverlayVisible}
                    lyricsOverlayClickThrough={lyricsOverlayConfig.clickThrough}
                    onToggleLyricsOverlay={() => {
                      void setLyricsOverlayVisible(!lyricsOverlayVisible).then(
                        setLyricsOverlayVisibleState
                      );
                    }}
                    onToggleLyricsOverlayLock={() => {
                      void setLyricsOverlayClickThrough(!lyricsOverlayConfig.clickThrough);
                    }}
                    onSelectRelatedItem={(item) => {
                      if (item.videoId) {
                        awaitingFreshQueueRef.current = true;
                        sendYtmControl({
                          type: "playWatch",
                          videoId: item.videoId,
                          playlistId: item.playlistId ?? undefined,
                        });
                      } else if (item.browseId) {
                        setIsPlayerOpen(false);
                        setActiveTab("home");
                        handleOpenBrowseDetail(item.browseId, item.title, {
                          subtitle: item.subtitle,
                          artworkUrl: item.artworkUrl,
                          playlistId: item.playlistId,
                        });
                      }
                    }}
                    onRequestLyrics={handleRequestLyrics}
                    onRequestRelated={handleRequestRelated}
                    onOpenSignIn={handleOpenSignIn}
                    onOpenArtist={(artist, browseId) => handleOpenPlayerLink(artist, browseId)}
                    onOpenAlbum={(album, browseId) => handleOpenPlayerLink(album, browseId)}
                    onOpenSongMenu={handleOpenSongMenu}
                    onClosePlayer={handleClosePlayer}
                  />
                </motion.div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>

      {isIsolationModalOpen ? (
        <AudioIsolationModal
          status={audioIsolation}
          onClose={() => setIsIsolationModalOpen(false)}
          onToggleMediaKeys={handleToggleMediaKeys}
          onRebindMediaKeys={handleRebindMediaKeys}
        />
      ) : null}

      {isSettingsOpen ? (
        <SettingsModal
          settings={settings}
          taskbarBarEnabled={taskbarBarEnabled}
          lyricsOverlayVisible={lyricsOverlayVisible}
          lyricsOverlayConfig={lyricsOverlayConfig}
          customHotkeys={customHotkeys}
          customHotkeyStatuses={customHotkeyStatuses}
          onChangeSettings={setSettings}
          onToggleTaskbarBar={handleToggleTaskbarBar}
          onToggleLyricsOverlay={() => {
            void setLyricsOverlayVisible(!lyricsOverlayVisible).then(
              setLyricsOverlayVisibleState
            );
          }}
          onChangeLyricsOverlayConfig={setLyricsOverlayConfig}
          onChangeCustomHotkeys={setCustomHotkeys}
          onBackupRestored={(restoredCount) => {
            const restoredStats = readListeningStats();
            statsRef.current = restoredStats;
            setSettings(readAppSettings());
            setAudioFxSettings(readAudioFxSettings());
            setLyricsOverlayConfig(readLyricsOverlayConfig());
            setCustomHotkeys(readCustomHotkeys());
            setListeningStats(restoredStats);
            setPinnedPlaylists(readInitialPinnedPlaylists());
            showToast(`Restored ${restoredCount} local settings groups`);
          }}
          onClose={() => setIsSettingsOpen(false)}
        />
      ) : null}

      <LyricCardModal
        isOpen={isLyricCardOpen}
        title={playerState.title}
        artist={playerState.artist}
        artworkUrl={playerState.artworkUrl}
        lyricsData={lyricsData}
        initialActiveIndex={lyricCardActiveIndex}
        onClose={() => setIsLyricCardOpen(false)}
      />

      {isAudioFxOpen ? (
        <AudioFxModal
          settings={audioFxSettings}
          onChange={setAudioFxSettings}
          onClose={() => setIsAudioFxOpen(false)}
        />
      ) : null}

      {isStatsOpen ? (
        <StatsModal
          stats={listeningStats}
          onPlayTrack={(videoId) => {
            awaitingFreshQueueRef.current = true;
            sendYtmControl({ type: "playWatch", videoId });
            setIsPlayerOpen(true);
          }}
          onOpenMix={handleOpenSmartMix}
          onSearchArtist={(artistName) => {
            setIsPlayerOpen(false);
            setActiveTab("search");
            handleSearch(artistName);
          }}
          onResetStats={() => {
            const empty = resetListeningStats();
            statsRef.current = empty;
            statsDirtyRef.current = false;
            setListeningStats(empty);
            showToast("Listening stats reset");
          }}
          onClose={() => setIsStatsOpen(false)}
        />
      ) : null}

      <CommandPaletteModal
        isOpen={isCommandPaletteOpen}
        commands={paletteCommands}
        onSearchYouTubeMusic={(query) => {
          setIsPlayerOpen(false);
          setActiveTab("search");
          handleSearch(query);
        }}
        onClose={() => setIsCommandPaletteOpen(false)}
      />

      <SongContextMenu
        menuState={songMenuState}
        onClose={handleCloseSongMenu}
        onStartMix={handleStartMix}
        onPlayNext={handlePlayNextInQueue}
        onAddToQueue={handleAddToQueue}
        onToggleLike={handleToggleLikeSong}
        onSaveToPlaylist={handleSaveToPlaylist}
        onRemoveFromPlaylist={handleRemoveFromPlaylist}
        onRemoveFromQueue={handleRemoveFromQueue}
        onGoToAlbum={(target) => {
          const query = target.album || target.title;
          handleOpenPlayerLink(query, target.albumBrowseId ?? null);
        }}
        onGoToArtist={(target) => {
          const query = target.artist || target.title;
          handleOpenPlayerLink(query, target.artistBrowseId ?? null);
        }}
        onShare={handleShareSong}
        onOpenInBrowser={(target) => handleOpenUrlInBrowser(buildSongUrl(target.videoId))}
      />

      <PlaylistContextMenu
        menuState={playlistMenuState}
        onClose={handleClosePlaylistMenu}
        onShufflePlay={handleShufflePlayPlaylist}
        onStartMix={handleStartPlaylistMix}
        onEditPlaylist={(target) => {
          setNewPlaylistSeedSong(null);
          setEditingPlaylist(target);
          setIsNewPlaylistOpen(true);
        }}
        onPlayNext={handlePlayPlaylistNext}
        onAddToQueue={handleAddPlaylistToQueue}
        onTogglePin={(target) => handleTogglePin(target.sourceItem)}
        onShare={handleSharePlaylist}
        onOpenInBrowser={(target) => handleOpenUrlInBrowser(buildPlaylistUrl(target.playlistId))}
        onDeletePlaylist={(target) => setDeletePlaylistTarget(target)}
      />

      <DeletePlaylistModal
        title={deletePlaylistTarget?.title ?? null}
        isDeleting={isDeletingPlaylist}
        onCancel={() => {
          if (!isDeletingPlaylist) setDeletePlaylistTarget(null);
        }}
        onConfirm={handleConfirmDeletePlaylist}
      />

      <SaveToPlaylistModal
        target={saveToPlaylistTarget}
        playlists={userPlaylists}
        onClose={() => setSaveToPlaylistTarget(null)}
        onSelectPlaylist={handleConfirmAddToPlaylist}
        onCreateNewForSong={(target) => {
          setSaveToPlaylistTarget(null);
          setEditingPlaylist(null);
          setNewPlaylistSeedSong(target);
          setIsNewPlaylistOpen(true);
        }}
      />

      <NewPlaylistModal
        isOpen={isNewPlaylistOpen}
        isSubmitting={isCreatingPlaylist}
        mode={editingPlaylist ? "edit" : "create"}
        initialTitle={editingPlaylist?.title ?? ""}
        initialDescription={editingPlaylist ? detailMetaMap[editingPlaylist.browseId]?.description ?? "" : ""}
        initialPrivacy={editingPlaylist ? detailMetaMap[editingPlaylist.browseId]?.privacyStatus ?? "PUBLIC" : "PUBLIC"}
        initialVideoTitle={newPlaylistSeedSong?.title ?? null}
        onClose={() => {
          setIsNewPlaylistOpen(false);
          setEditingPlaylist(null);
          setNewPlaylistSeedSong(null);
        }}
        onCreate={handlePlaylistModalSubmit}
      />

      {toastMessage ? (
        <div className="pointer-events-none fixed bottom-[92px] left-1/2 z-50 -translate-x-1/2 rounded-full border border-outline-variant/60 bg-surface-container-highest px-[18px] py-[9px] text-[12px] font-bold text-on-surface shadow-2xl">
          {toastMessage}
        </div>
      ) : null}
    </div>
  );
};

export default App;
