import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Maximize2,
  Pause,
  Play,
  Search,
  SkipBack,
  SkipForward,
  WifiOff,
} from "lucide-react";
import { readListeningStats, type ListeningStats } from "../services/listeningStats";
import { buildSmartMixes } from "../services/smartMixes";
import {
  fetchInitialAppSnapshot,
  hideQuickLauncher,
  sendYtmControl,
  showMainWindow,
  subscribeInnertube,
  subscribePlayerState,
  subscribeQuickLauncherOpened,
} from "../services/ytmBridge";
import { useDynamicTrackTheme } from "../theme/useDynamicTrackTheme";
import type { PlayerState, QueueItem, SearchResultItem } from "../types/player";
import {
  parseNextPayload,
  parseSearchPayload,
  parseSearchSuggestionsPayload,
} from "../utils/innertubeParsers";
import ArtworkImage from "./ArtworkImage";

interface LauncherEntry {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  isOffline?: boolean;
  artworkUrl: string;
  videoId?: string | null;
  onSelect: () => void;
}

const INITIAL_STATE: PlayerState = {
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

const QuickLauncherWindow: React.FC = () => {
  const [playerState, setPlayerState] = useState<PlayerState>(INITIAL_STATE);
  const [query, setQuery] = useState<string>("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [queueItems, setQueueItems] = useState<QueueItem[]>([]);
  const [localStats, setLocalStats] = useState<ListeningStats>(readListeningStats);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const suggestTimerRef = useRef<number | null>(null);
  const searchTimerRef = useRef<number | null>(null);
  const activeQueryRef = useRef<string>("");
  const activeRowRef = useRef<HTMLButtonElement>(null);

  useDynamicTrackTheme(playerState.artworkUrl, playerState.title, playerState.artist, true);

  useEffect(() => {
    let active = true;
    const unlisteners: Array<() => void> = [];

    const bind = async () => {
      const snapshot = await fetchInitialAppSnapshot();
      if (active && snapshot) {
        setPlayerState(snapshot.playerState);
        if (snapshot.innertubeCache?.next) {
          const parsedNext = parseNextPayload(snapshot.innertubeCache.next.payload);
          setQueueItems(parsedNext.queueItems);
        }
      }

      const unlistenState = await subscribePlayerState((nextState) => {
        if (active) setPlayerState(nextState);
      });
      const unlistenOpened = await subscribeQuickLauncherOpened(() => {
        if (!active) return;
        if (suggestTimerRef.current !== null) {
          window.clearTimeout(suggestTimerRef.current);
          suggestTimerRef.current = null;
        }
        if (searchTimerRef.current !== null) {
          window.clearTimeout(searchTimerRef.current);
          searchTimerRef.current = null;
        }
        activeQueryRef.current = "";
        setLocalStats(readListeningStats());
        setQuery("");
        setSuggestions([]);
        setSearchResults([]);
        setSelectedIndex(0);
        setIsSearching(false);
        setSearchError(null);
        window.setTimeout(() => {
          inputRef.current?.focus();
          inputRef.current?.select();
        }, 30);
      });
      const unlistenInnertube = await subscribeInnertube((report) => {
        if (!active) return;
        if (report.requestTag === "search-suggestions") {
          if (!activeQueryRef.current) return;
          if (!report.error) {
            setSuggestions(parseSearchSuggestionsPayload(report.payload));
          }
        } else if (report.requestTag === "search") {
          if (!activeQueryRef.current) return;
          setIsSearching(false);
          if (report.error) {
            setSearchError(report.error);
          } else {
            setSearchError(null);
            setSearchResults(parseSearchPayload(report.payload));
            setSelectedIndex(0);
          }
        } else if (report.requestTag === "next" && !report.error) {
          const parsedNext = parseNextPayload(report.payload);
          if (parsedNext.queueItems.length > 0) {
            setQueueItems(parsedNext.queueItems);
          }
        }
      });

      unlisteners.push(unlistenState, unlistenOpened, unlistenInnertube);
    };

    bind();
    window.setTimeout(() => inputRef.current?.focus(), 40);

    return () => {
      active = false;
      if (suggestTimerRef.current !== null) {
        window.clearTimeout(suggestTimerRef.current);
      }
      if (searchTimerRef.current !== null) {
        window.clearTimeout(searchTimerRef.current);
      }
      for (const unlisten of unlisteners) {
        unlisten();
      }
    };
  }, []);

  useEffect(() => {
    activeRowRef.current?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  const runSearch = (nextQuery: string) => {
    const trimmed = nextQuery.trim();
    if (!trimmed) return;
    if (searchTimerRef.current !== null) {
      window.clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
    activeQueryRef.current = trimmed;
    setIsSearching(true);
    setSearchError(null);
    sendYtmControl({ type: "search", query: trimmed });
  };

  const handleQueryChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    const trimmed = value.trim();
    setQuery(value);
    setSelectedIndex(0);
    setSearchResults([]);
    setSearchError(null);
    activeQueryRef.current = trimmed;
    if (suggestTimerRef.current !== null) {
      window.clearTimeout(suggestTimerRef.current);
      suggestTimerRef.current = null;
    }
    if (searchTimerRef.current !== null) {
      window.clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
    if (!trimmed) {
      setSuggestions([]);
      setIsSearching(false);
      return;
    }
    suggestTimerRef.current = window.setTimeout(() => {
      sendYtmControl({ type: "searchSuggestions", query: trimmed });
    }, 150);
    if (trimmed.length >= 2) {
      setIsSearching(true);
      searchTimerRef.current = window.setTimeout(() => {
        sendYtmControl({ type: "search", query: trimmed });
      }, 280);
    }
  };

  const entries = useMemo<LauncherEntry[]>(() => {
    const trimmed = query.trim();
    if (trimmed) {
      const list: LauncherEntry[] = [];
      for (const item of searchResults.slice(0, 10)) {
        if (!item.videoId && !item.playlistId) continue;
        list.push({
          id: `sr-${item.id}`,
          title: item.title,
          subtitle: item.subtitle,
          badge: item.kind,
          artworkUrl: item.artworkUrl,
          videoId: item.videoId,
          onSelect: () => {
            sendYtmControl({
              type: "playWatch",
              videoId: item.videoId ?? undefined,
              playlistId: item.playlistId ?? undefined,
            });
            void hideQuickLauncher();
          },
        });
      }
      for (const suggestion of suggestions.slice(0, 5)) {
        list.push({
          id: `sg-${suggestion}`,
          title: suggestion,
          subtitle: "Search YouTube Music",
          badge: "Suggest",
          artworkUrl: "",
          onSelect: () => {
            setQuery(suggestion);
            runSearch(suggestion);
          },
        });
      }
      if (list.length === 0) {
        list.push({
          id: "search-enter",
          title: `Search "${trimmed}"`,
          subtitle: "Press Enter to search YouTube Music",
          badge: "Search",
          artworkUrl: "",
          onSelect: () => runSearch(trimmed),
        });
      }
      return list;
    }

    const idleList: LauncherEntry[] = [];
    const smartMixes = buildSmartMixes(localStats);
    for (const mix of smartMixes.slice(0, 3)) {
      const lead = mix.tracks[0];
      if (!lead) continue;
      idleList.push({
        id: `mix-${mix.id}`,
        title: mix.title,
        subtitle: `${mix.tracks.length} tracks • Local history`,
        badge: "Offline",
        isOffline: true,
        artworkUrl: lead.artworkUrl,
        videoId: lead.videoId,
        onSelect: () => {
          sendYtmControl({ type: "playWatch", videoId: lead.videoId });
          void hideQuickLauncher();
        },
      });
    }

    for (const item of queueItems.slice(0, 6)) {
      idleList.push({
        id: `q-${item.videoId}-${item.index}`,
        title: item.title,
        subtitle: item.artist,
        badge: item.videoId === playerState.videoId ? "Playing" : "Queue",
        artworkUrl: item.artworkUrl,
        videoId: item.videoId,
        onSelect: () => {
          sendYtmControl({
            type: "selectQueueIndex",
            index: item.index,
            videoId: item.videoId,
            playlistId: item.playlistId ?? undefined,
          });
          void hideQuickLauncher();
        },
      });
    }
    return idleList;
  }, [localStats, playerState.videoId, query, queueItems, searchResults, suggestions]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      void hideQuickLauncher();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelectedIndex((previous) => (entries.length === 0 ? 0 : (previous + 1) % entries.length));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelectedIndex((previous) =>
        entries.length === 0 ? 0 : (previous - 1 + entries.length) % entries.length
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (query.trim() && searchResults.length === 0 && suggestions.length === 0) {
        runSearch(query);
        return;
      }
      entries[selectedIndex]?.onSelect();
    }
  };

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-transparent p-[10px] select-none">
      <div className="flex h-full w-full flex-col overflow-hidden rounded-[28px] border border-primary/30 bg-surface-container-low/95 shadow-2xl backdrop-blur-2xl">
        <div
          data-tauri-drag-region
          className="flex shrink-0 items-center gap-[12px] border-b border-outline-variant/45 bg-surface-container/85 px-[14px] py-[11px]"
        >
          <div className="h-[44px] w-[44px] shrink-0 overflow-hidden rounded-[13px] bg-surface-container-highest shadow-sm">
            <ArtworkImage
              src={playerState.artworkUrl}
              alt={playerState.title}
              videoId={playerState.videoId}
              fallbackIconClassName="h-[20px] w-[20px] text-on-surface-variant opacity-60"
            />
          </div>

          <div data-tauri-drag-region className="min-w-0 flex-1">
            <div data-tauri-drag-region className="truncate text-[13px] font-extrabold text-on-surface">
              {playerState.title || "BetterYTM"}
            </div>
            <div data-tauri-drag-region className="flex items-center gap-[6px]">
              <span className="truncate text-[11px] font-medium text-on-surface-variant">
                {playerState.artist || "Ready to play"}
              </span>
              {playerState.title ? (
                <span className="shrink-0 rounded-full bg-secondary-container px-[6px] py-[1px] text-[9px] font-bold text-on-secondary-container uppercase">
                  {playerState.isPlaying ? "Playing" : "Paused"}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-[5px]">
            <button
              type="button"
              onClick={() => sendYtmControl({ type: "previous" })}
              aria-label="Previous"
              className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface transition-colors hover:bg-surface-container-highest"
            >
              <SkipBack className="h-[14px] w-[14px] fill-current" />
            </button>
            <button
              type="button"
              onClick={() => sendYtmControl({ type: "playPause" })}
              aria-label={playerState.isPlaying ? "Pause" : "Play"}
              className={
                playerState.isPlaying
                  ? "flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-[12px] bg-primary text-on-primary transition-all hover:opacity-90"
                  : "flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-full bg-primary text-on-primary transition-all hover:opacity-90"
              }
            >
              {playerState.isPlaying ? (
                <Pause className="h-[15px] w-[15px] fill-current" />
              ) : (
                <Play className="ml-[1px] h-[15px] w-[15px] fill-current" />
              )}
            </button>
            <button
              type="button"
              onClick={() => sendYtmControl({ type: "next" })}
              aria-label="Next"
              className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface transition-colors hover:bg-surface-container-highest"
            >
              <SkipForward className="h-[14px] w-[14px] fill-current" />
            </button>
            <button
              type="button"
              onClick={() => {
                void showMainWindow();
                void hideQuickLauncher();
              }}
              aria-label="Open BetterYTM"
              title="Open BetterYTM"
              className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
            >
              <Maximize2 className="h-[13px] w-[13px]" />
            </button>
          </div>
        </div>

        <div className="shrink-0 border-b border-outline-variant/40 px-[12px] py-[10px]">
          <div className="flex h-[44px] items-center gap-[10px] rounded-full bg-surface-container-high px-[14px] focus-within:ring-2 focus-within:ring-primary">
            <Search className="h-[16px] w-[16px] shrink-0 text-on-surface-variant" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={handleQueryChange}
              onKeyDown={handleKeyDown}
              spellCheck={false}
              placeholder="Search & play instantly..."
              className="w-full bg-transparent text-[14px] font-medium text-on-surface placeholder:text-on-surface-variant/65 focus:outline-none"
            />
            <span className="shrink-0 rounded-full bg-surface-container-highest px-[8px] py-[2px] text-[10px] font-bold text-on-surface-variant">
              {isSearching ? "..." : "ESC"}
            </span>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-[8px]">
          {searchError ? (
            <div className="mb-[6px] rounded-[14px] bg-error/15 px-[12px] py-[8px] text-[12px] font-medium text-error">
              Search failed: {searchError}
            </div>
          ) : null}
          {entries.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-[6px] text-center text-on-surface-variant">
              <Search className="h-[24px] w-[24px] opacity-45" />
              <p className="text-[12px] font-semibold">Type to search YouTube Music</p>
            </div>
          ) : (
            <div className="space-y-[4px]">
              {entries.map((entry, index) => {
                const isSelected = index === selectedIndex;
                return (
                  <button
                    key={entry.id}
                    ref={isSelected ? activeRowRef : undefined}
                    type="button"
                    onMouseEnter={() => setSelectedIndex(index)}
                    onClick={entry.onSelect}
                    className={
                      isSelected
                        ? "flex w-full cursor-pointer items-center gap-[10px] rounded-[16px] bg-secondary-container px-[10px] py-[8px] text-left text-on-secondary-container transition-colors"
                        : "flex w-full cursor-pointer items-center gap-[10px] rounded-[16px] px-[10px] py-[8px] text-left text-on-surface transition-colors hover:bg-surface-container-high"
                    }
                  >
                    <div className="flex h-[36px] w-[36px] shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-surface-container-highest">
                      {entry.artworkUrl || entry.videoId ? (
                        <ArtworkImage
                          src={entry.artworkUrl}
                          alt={entry.title}
                          videoId={entry.videoId}
                          fallbackIconClassName="h-[15px] w-[15px] text-on-surface-variant opacity-60"
                        />
                      ) : (
                        <Search className="h-[15px] w-[15px] text-on-surface-variant" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-bold">{entry.title}</div>
                      <div className="truncate text-[11px] opacity-75">{entry.subtitle}</div>
                    </div>

                    <span
                      className={
                        entry.isOffline
                          ? "inline-flex shrink-0 items-center gap-[4px] rounded-full bg-primary-container px-[8px] py-[2px] text-[10px] font-bold text-on-primary-container uppercase"
                          : "shrink-0 rounded-full bg-surface-container-highest/80 px-[8px] py-[2px] text-[10px] font-bold text-on-surface-variant uppercase"
                      }
                    >
                      {entry.isOffline ? <WifiOff className="h-[10px] w-[10px]" /> : null}
                      <span>{entry.badge}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default QuickLauncherWindow;
