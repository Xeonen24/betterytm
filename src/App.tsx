import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import AudioIsolationModal from "./components/AudioIsolationModal";
import BrowseView from "./components/BrowseView";
import HomeView from "./components/HomeView";
import MiniTransportBar from "./components/MiniTransportBar";
import NavigationRail from "./components/NavigationRail";
import NowPlayingView from "./components/NowPlayingView";
import SearchView from "./components/SearchView";
import TitleBar from "./components/TitleBar";
import { fetchSyncedLyrics } from "./services/syncedLyrics";
import {
  fetchInitialAppSnapshot,
  openYtmSignIn,
  rebindMediaKeys,
  sendYtmControl,
  setMediaKeysEnabled,
  subscribeAudioIsolation,
  subscribeInnertube,
  subscribePlayerState,
  subscribeYtmWindowVisibility,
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
  parseBrowsePayload,
  parseHomeBrowsePayload,
  parseLyricsPayload,
  parseNextPayload,
  parseSearchPayload,
  parseSearchSuggestionsPayload,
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

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavigationTab>("home");
  const [isPlayerOpen, setIsPlayerOpen] = useState<boolean>(false);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(true);
  const [playerState, setPlayerState] = useState<PlayerState>(INITIAL_PLAYER_STATE);
  const [audioIsolation, setAudioIsolation] =
    useState<AudioIsolationStatus>(INITIAL_AUDIO_ISOLATION);
  const [isIsolationModalOpen, setIsIsolationModalOpen] = useState<boolean>(false);
  const [ytmWindowVisible, setYtmWindowVisible] = useState<boolean>(false);

  const [queueItems, setQueueItems] = useState<QueueItem[]>([]);
  const [lyricsData, setLyricsData] = useState<LyricsData | null>(null);
  const [lyricsBrowseId, setLyricsBrowseId] = useState<string | null>(null);
  const [isLoadingLyrics, setIsLoadingLyrics] = useState<boolean>(false);
  const [relatedSections, setRelatedSections] = useState<BrowseSection[]>([]);
  const [relatedBrowseId, setRelatedBrowseId] = useState<string | null>(null);
  const playerVideoIdRef = useRef<string>("");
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
  const lastEngineReadyRef = useRef<boolean>(false);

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
      } else if (tag === "home-more") {
        setIsLoadingMoreHome(false);
      } else if (tag === "home" || tag === "library" || tag === "browse") {
        setIsBrowseLoading(false);
        setBrowseError(report.error);
      }
      return;
    }

    if (tag === "next") {
      const parsed = parseNextPayload(report.payload);
      const activeVideoId = playerVideoIdRef.current;

      if (parsed.isContinuation && parsed.queueItems.length > 0) {
        setQueueItems((previous) => {
          const seen = new Set(previous.map((item) => item.videoId));
          const merged: QueueItem[] = [...previous];
          for (const candidate of parsed.queueItems) {
            if (seen.has(candidate.videoId)) continue;
            seen.add(candidate.videoId);
            merged.push({
              ...candidate,
              selected: activeVideoId ? candidate.videoId === activeVideoId : candidate.selected,
              index: merged.length,
              isAutomix: true,
            });
          }
          return merged;
        });
        return;
      }

      const matchesCurrentTrack =
        !activeVideoId || !parsed.currentVideoId || parsed.currentVideoId === activeVideoId;

      if (matchesCurrentTrack && parsed.queueItems.length > 0) {
        setQueueItems((previous) => {
          // Never let a 1-item partial snapshot overwrite a real multi-item queue that already holds this track
          if (
            parsed.queueItems.length === 1 &&
            previous.length > 1 &&
            activeVideoId &&
            previous.some((item) => item.videoId === activeVideoId)
          ) {
            return previous;
          }
          return parsed.queueItems;
        });
      }
      if (matchesCurrentTrack && parsed.lyricsBrowseId) {
        setLyricsBrowseId(parsed.lyricsBrowseId);
      }
      if (matchesCurrentTrack && parsed.relatedBrowseId) {
        setRelatedBrowseId(parsed.relatedBrowseId);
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
      setBrowseError(null);
      setIsBrowseLoading(false);
      return;
    }

    if (
      tag === "library" ||
      (report.browseId &&
        (report.browseId.startsWith("FEmusic_library") ||
          report.browseId.startsWith("FEmusic_liked_") ||
          report.browseId === "FEmusic_history"))
    ) {
      setLibrarySections(parseBrowsePayload(report.payload));
      setBrowseError(null);
      setIsBrowseLoading(false);
      return;
    }

    if (report.endpoint === "browse" && tag === "browse") {
      const detailSections = parseBrowsePayload(report.payload);
      setBrowseError(null);
      setIsBrowseLoading(false);
      if (report.browseId) {
        const resolvedBrowseId = report.browseId;
        detailCacheRef.current.set(resolvedBrowseId, detailSections);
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

  useEffect(() => {
    let active = true;
    const unlisteners: Array<() => void> = [];

    const setupBridge = async () => {
      const snapshot = await fetchInitialAppSnapshot();
      if (active && snapshot) {
        setPlayerState(snapshot.playerState);
        setYtmWindowVisible(snapshot.ytmWindowVisible);
        if (snapshot.audioIsolation) {
          setAudioIsolation(snapshot.audioIsolation);
        }
        const cachedReports = Object.values(snapshot.innertubeCache);
        for (const cachedReport of cachedReports) {
          handleInnertubeReport(cachedReport);
        }
        const hasCachedHome = Boolean(snapshot.innertubeCache?.home);
        if (!hasCachedHome && snapshot.playerState.engineReady) {
          setIsBrowseLoading(true);
          sendYtmControl({ type: "browse", browseId: "FEmusic_home", requestTag: "home" });
        }
      }

      const unlistenState = await subscribePlayerState((nextState) => {
        if (active) setPlayerState(nextState);
      });
      const unlistenInnertube = await subscribeInnertube((report) => {
        if (active) handleInnertubeReport(report);
      });
      const unlistenVisibility = await subscribeYtmWindowVisibility((visible) => {
        if (active) setYtmWindowVisible(visible);
      });
      const unlistenIsolation = await subscribeAudioIsolation((nextStatus) => {
        if (active) setAudioIsolation(nextStatus);
      });

      unlisteners.push(
        unlistenState,
        unlistenInnertube,
        unlistenVisibility,
        unlistenIsolation
      );
    };

    setupBridge();

    return () => {
      active = false;
      for (const unlisten of unlisteners) {
        unlisten();
      }
    };
  }, [handleInnertubeReport]);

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
      }
    }
  }, [playerState.videoId]);

  useEffect(() => {
    const videoId = playerState.videoId;
    const title = playerState.title.trim();
    const artist = playerState.artist.trim();
    if (!videoId || !title || !artist) return;

    const lookupKey = `${videoId}|${title}|${artist}|${Math.round(playerState.duration)}`;
    if (syncedLookupAttemptedRef.current === lookupKey) return;

    let cancelled = false;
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
    };
  }, [playerState.videoId, playerState.title, playerState.artist, playerState.album, playerState.duration]);

  useEffect(() => {
    const justBecameReady = playerState.engineReady && !lastEngineReadyRef.current;
    lastEngineReadyRef.current = playerState.engineReady;
    if (!justBecameReady) return;

    if (activeTab === "home" && homeSections.length === 0 && !isBrowseLoading) {
      setBrowseError(null);
      setIsBrowseLoading(true);
      sendYtmControl({ type: "browse", browseId: "FEmusic_home", requestTag: "home" });
    } else if (activeTab === "library" && librarySections.length === 0 && !isBrowseLoading) {
      setBrowseError(null);
      setIsBrowseLoading(true);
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

  const handleSelectTab = (tab: NavigationTab) => {
    setIsPlayerOpen(false);
    setActiveTab(tab);
    setDetailStack([]);
    setBrowseError(null);
    if (tab === "home" && homeSections.length === 0) {
      setIsBrowseLoading(true);
      sendYtmControl({ type: "browse", browseId: "FEmusic_home", requestTag: "home" });
    } else if (tab === "library" && librarySections.length === 0) {
      setIsBrowseLoading(true);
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

  const librarySectionsWithPins = useMemo<BrowseSection[]>(() => {
    if (pinnedPlaylists.length === 0) {
      return librarySections;
    }
    return [{ title: "Pinned Playlists", items: pinnedPlaylists }, ...librarySections];
  }, [librarySections, pinnedPlaylists]);

  const currentDetailPinItem = useMemo<BrowseCardItem | null>(() => {
    if (detailStack.length === 0) return null;
    const current = detailStack[detailStack.length - 1];
    if (current.browseId.startsWith("section:")) return null;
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

  const handleSearch = (query: string) => {
    setLastSearchQuery(query);
    setSearchSuggestions([]);
    setSearchError(null);
    setIsSearching(true);
    sendYtmControl({ type: "search", query });
  };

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
    const resolvedMeta = {
      title: title || "Collection",
      subtitle: meta?.subtitle || "Playlist",
      artworkUrl: meta?.artworkUrl || "",
      playlistId: meta?.playlistId ?? null,
    };
    const cachedSections = detailCacheRef.current.get(browseId);
    setBrowseError(null);
    setIsBrowseLoading(true);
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
    sendYtmControl({ type: "browse", browseId, requestTag: "browse" });
  };

  const handlePlaySearchResult = (item: SearchResultItem) => {
    if (item.videoId) {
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
      sendYtmControl({
        type: "playWatch",
        videoId: item.videoId,
        playlistId: item.playlistId ?? fallbackPlaylistId ?? undefined,
      });
      return;
    }

    const resolvedPlaylistId =
      item.playlistId ??
      (item.browseId?.startsWith("VL") ? item.browseId.slice(2) : null);
    if (resolvedPlaylistId) {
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
    sendYtmControl({
      type: "selectQueueIndex",
      index: item.index,
      videoId: item.videoId,
      playlistId: item.playlistId ?? undefined,
    });
  };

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

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-surface text-on-surface">
      <TitleBar
        isDarkMode={isDarkMode}
        onToggleDarkMode={() => setIsDarkMode((previous) => !previous)}
        isSignedIn={playerState.isSignedIn}
        accountName={accountProfile.name}
        accountAvatarUrl={accountProfile.avatarUrl}
        engineReady={playerState.engineReady}
        ytmWindowVisible={ytmWindowVisible}
        onOpenSignIn={handleOpenSignIn}
        audioIsolation={audioIsolation}
        onOpenAudioIsolation={() => setIsIsolationModalOpen(true)}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <NavigationRail activeTab={activeTab} onSelectTab={handleSelectTab} />

        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          <main className="relative min-h-0 flex-1 overflow-hidden">
            {activeTab === "search" ? (
              <SearchView
                results={searchResults}
                suggestions={searchSuggestions}
                lastQuery={lastSearchQuery}
                isSearching={isSearching}
                error={searchError}
                pinnedIds={pinnedIds}
                onTogglePin={handleTogglePin}
                onRequestSuggestions={handleFetchSearchSuggestions}
                onSearch={handleSearch}
                onPlayItem={handlePlaySearchResult}
                onPlayNow={handlePlayCard}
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
                  onTogglePin={handleTogglePin}
                  onBack={() => {
                    setBrowseError(null);
                    setDetailStack((previous) => previous.slice(0, -1));
                  }}
                  onRefresh={() => {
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
                  onOpenSignIn={handleOpenSignIn}
                />
              ) : (
                <HomeView
                  sections={homeSections}
                  chips={homeChips}
                  activeChipParams={homeActiveChipParams}
                  isSignedIn={playerState.isSignedIn}
                  isLoading={isBrowseLoading}
                  isLoadingMore={isLoadingMoreHome}
                  hasMore={Boolean(homeContinuation)}
                  error={browseError}
                  pinnedIds={pinnedIds}
                  onSelectChip={handleSelectHomeChip}
                  onRefresh={() => {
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
                onTogglePin={handleTogglePin}
                onBack={() => {
                  setBrowseError(null);
                  setDetailStack((previous) => previous.slice(0, -1));
                }}
                onRefresh={() => {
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
                onOpenSignIn={handleOpenSignIn}
              />
            ) : null}
            <AnimatePresence>
              {isPlayerOpen ? (
                <motion.div
                  key="full-player-overlay"
                  initial={{ y: "100%", opacity: 0.92 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: "100%", opacity: 0.92 }}
                  transition={{ type: "spring", stiffness: 360, damping: 34, mass: 0.9 }}
                  className="absolute inset-0 z-20 bg-surface"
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
                    onNext={() => sendYtmControl({ type: "next" })}
                    onPrevious={() => sendYtmControl({ type: "previous" })}
                    onSeek={(seconds) => sendYtmControl({ type: "seek", seconds })}
                    onSetVolume={(volume) => sendYtmControl({ type: "setVolume", volume })}
                    onToggleMute={() => sendYtmControl({ type: "toggleMute" })}
                    onToggleRepeat={() => sendYtmControl({ type: "toggleRepeat" })}
                    onToggleShuffle={() => sendYtmControl({ type: "toggleShuffle" })}
                    onLike={() => sendYtmControl({ type: "like" })}
                    onDislike={() => sendYtmControl({ type: "dislike" })}
                    onSelectQueueItem={handleSelectQueueItem}
                    onSelectRelatedItem={(item) => {
                      if (item.videoId) {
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
                    onClosePlayer={handleClosePlayer}
                  />
                </motion.div>
              ) : null}
            </AnimatePresence>
          </main>

          {!isPlayerOpen ? (
            <MiniTransportBar
              playerState={playerState}
              onPlayPause={() => sendYtmControl({ type: "playPause" })}
              onNext={() => sendYtmControl({ type: "next" })}
              onPrevious={() => sendYtmControl({ type: "previous" })}
              onSetVolume={(volume) => sendYtmControl({ type: "setVolume", volume })}
              onToggleMute={() => sendYtmControl({ type: "toggleMute" })}
              onToggleRepeat={() => sendYtmControl({ type: "toggleRepeat" })}
              onToggleShuffle={() => sendYtmControl({ type: "toggleShuffle" })}
              onSeek={(seconds) => sendYtmControl({ type: "seek", seconds })}
              onOpenPlayer={handleOpenPlayer}
            />
          ) : null}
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
    </div>
  );
};

export default App;
