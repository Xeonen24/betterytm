import React, { useCallback, useEffect, useState } from "react";
import AudioIsolationModal from "./components/AudioIsolationModal";
import BrowseView from "./components/BrowseView";
import MiniTransportBar from "./components/MiniTransportBar";
import NavigationRail from "./components/NavigationRail";
import NowPlayingView from "./components/NowPlayingView";
import SearchView from "./components/SearchView";
import TitleBar from "./components/TitleBar";
import {
  fetchInitialAppSnapshot,
  rebindMediaKeys,
  sendYtmControl,
  setMediaKeysEnabled,
  subscribeAudioIsolation,
  subscribeInnertube,
  subscribePlayerState,
  subscribeWidgetVisibility,
  subscribeYtmWindowVisibility,
  toggleWidgetMode,
  toggleYtmWindow,
} from "./services/ytmBridge";
import { useDynamicTrackTheme } from "./theme/useDynamicTrackTheme";
import type {
  AudioIsolationStatus,
  BrowseCardItem,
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
  parseLyricsPayload,
  parseNextPayload,
  parseSearchPayload,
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

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavigationTab>("player");
  const [isDarkMode, setIsDarkMode] = useState<boolean>(true);
  const [playerState, setPlayerState] = useState<PlayerState>(INITIAL_PLAYER_STATE);
  const [audioIsolation, setAudioIsolation] =
    useState<AudioIsolationStatus>(INITIAL_AUDIO_ISOLATION);
  const [isIsolationModalOpen, setIsIsolationModalOpen] = useState<boolean>(false);
  const [ytmWindowVisible, setYtmWindowVisible] = useState<boolean>(false);
  const [widgetVisible, setWidgetVisible] = useState<boolean>(false);

  const [queueItems, setQueueItems] = useState<QueueItem[]>([]);
  const [lyricsData, setLyricsData] = useState<LyricsData | null>(null);
  const [lyricsBrowseId, setLyricsBrowseId] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [lastSearchQuery, setLastSearchQuery] = useState<string>("");
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [homeSections, setHomeSections] = useState<BrowseSection[]>([]);
  const [librarySections, setLibrarySections] = useState<BrowseSection[]>([]);
  const [isBrowseLoading, setIsBrowseLoading] = useState<boolean>(false);

  useDynamicTrackTheme(
    playerState.artworkUrl,
    playerState.title,
    playerState.artist,
    isDarkMode
  );

  const handleInnertubeReport = useCallback((report: InnertubeReport) => {
    const tag = report.requestTag;
    if (tag === "next") {
      const parsed = parseNextPayload(report.payload);
      if (parsed.queueItems.length > 0) {
        setQueueItems(parsed.queueItems);
      }
      setLyricsBrowseId(parsed.lyricsBrowseId);
      setLyricsData(null);
      return;
    }

    if (tag === "lyrics") {
      const parsedLyrics = parseLyricsPayload(report.payload);
      setLyricsData(parsedLyrics);
      return;
    }

    if (tag === "search") {
      setSearchResults(parseSearchPayload(report.payload));
      setIsSearching(false);
      if (report.query) {
        setLastSearchQuery(report.query);
      }
      return;
    }

    if (tag === "home" || report.browseId === "FEmusic_home") {
      setHomeSections(parseBrowsePayload(report.payload));
      setIsBrowseLoading(false);
      return;
    }

    if (tag === "library" || (report.browseId && report.browseId.startsWith("FEmusic_library"))) {
      setLibrarySections(parseBrowsePayload(report.payload));
      setIsBrowseLoading(false);
      return;
    }

    if (report.endpoint === "browse") {
      const genericSections = parseBrowsePayload(report.payload);
      if (genericSections.length > 0) {
        setHomeSections(genericSections);
        setIsBrowseLoading(false);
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
        setWidgetVisible(snapshot.widgetVisible);
        if (snapshot.audioIsolation) {
          setAudioIsolation(snapshot.audioIsolation);
        }
        for (const cachedReport of Object.values(snapshot.innertubeCache)) {
          handleInnertubeReport(cachedReport);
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
      const unlistenWidget = await subscribeWidgetVisibility((visible) => {
        if (active) setWidgetVisible(visible);
      });
      const unlistenIsolation = await subscribeAudioIsolation((nextStatus) => {
        if (active) setAudioIsolation(nextStatus);
      });

      unlisteners.push(
        unlistenState,
        unlistenInnertube,
        unlistenVisibility,
        unlistenWidget,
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

  const handleSelectTab = (tab: NavigationTab) => {
    setActiveTab(tab);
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

  const handleToggleYtmWindow = async () => {
    const nextVisible = await toggleYtmWindow();
    setYtmWindowVisible(nextVisible);
  };

  const handleToggleMiniPill = async () => {
    const nextVisible = await toggleWidgetMode("pill");
    setWidgetVisible(nextVisible);
  };

  const handleSearch = (query: string) => {
    setLastSearchQuery(query);
    setIsSearching(true);
    sendYtmControl({ type: "search", query });
  };

  const handlePlaySearchResult = (item: SearchResultItem) => {
    if (item.videoId) {
      sendYtmControl({
        type: "playWatch",
        videoId: item.videoId,
        playlistId: item.playlistId ?? undefined,
      });
      setActiveTab("player");
    } else if (item.browseId) {
      setIsBrowseLoading(true);
      sendYtmControl({ type: "browse", browseId: item.browseId, requestTag: "home" });
      setActiveTab("home");
    }
  };

  const handleSelectBrowseCard = (item: BrowseCardItem) => {
    if (item.videoId) {
      sendYtmControl({
        type: "playWatch",
        videoId: item.videoId,
        playlistId: item.playlistId ?? undefined,
      });
      setActiveTab("player");
    } else if (item.browseId) {
      setIsBrowseLoading(true);
      sendYtmControl({ type: "browse", browseId: item.browseId, requestTag: "home" });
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

  const handleRequestLyrics = (browseId: string) => {
    sendYtmControl({
      type: "browse",
      browseId,
      requestTag: "lyrics",
    });
  };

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
        engineReady={playerState.engineReady}
        ytmWindowVisible={ytmWindowVisible}
        onToggleYtmWindow={handleToggleYtmWindow}
        widgetVisible={widgetVisible}
        onToggleMiniPill={handleToggleMiniPill}
        audioIsolation={audioIsolation}
        onOpenAudioIsolation={() => setIsIsolationModalOpen(true)}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <NavigationRail activeTab={activeTab} onSelectTab={handleSelectTab} />

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <main className="min-h-0 flex-1 overflow-hidden">
            {activeTab === "player" ? (
              <NowPlayingView
                playerState={playerState}
                queueItems={queueItems}
                lyricsData={lyricsData}
                lyricsBrowseId={lyricsBrowseId}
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
                onRequestLyrics={handleRequestLyrics}
                onOpenEngineWindow={() => toggleYtmWindow(true)}
              />
            ) : null}

            {activeTab === "search" ? (
              <SearchView
                results={searchResults}
                lastQuery={lastSearchQuery}
                isSearching={isSearching}
                onSearch={handleSearch}
                onPlayItem={handlePlaySearchResult}
              />
            ) : null}

            {activeTab === "home" ? (
              <BrowseView
                title="Home"
                subtitle="Quick picks, mixes, and recommendations from YouTube Music"
                sections={homeSections}
                isSignedIn={playerState.isSignedIn}
                isLoading={isBrowseLoading}
                onRefresh={() => {
                  setIsBrowseLoading(true);
                  sendYtmControl({ type: "browse", browseId: "FEmusic_home", requestTag: "home" });
                }}
                onSelectCard={handleSelectBrowseCard}
                onOpenSignIn={() => toggleYtmWindow(true)}
              />
            ) : null}

            {activeTab === "library" ? (
              <BrowseView
                title="Library"
                subtitle="Saved playlists, albums, and liked music"
                sections={librarySections}
                isSignedIn={playerState.isSignedIn}
                isLoading={isBrowseLoading}
                onRefresh={() => {
                  setIsBrowseLoading(true);
                  sendYtmControl({
                    type: "browse",
                    browseId: "FEmusic_library_landing",
                    requestTag: "library",
                  });
                }}
                onSelectCard={handleSelectBrowseCard}
                onOpenSignIn={() => toggleYtmWindow(true)}
              />
            ) : null}
          </main>

          {activeTab !== "player" ? (
            <MiniTransportBar
              playerState={playerState}
              onPlayPause={() => sendYtmControl({ type: "playPause" })}
              onNext={() => sendYtmControl({ type: "next" })}
              onPrevious={() => sendYtmControl({ type: "previous" })}
              onOpenPlayer={() => setActiveTab("player")}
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
