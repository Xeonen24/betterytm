import React, { useEffect, useRef, useState } from "react";
import { Pin, Play, Search } from "lucide-react";
import type { BrowseCardItem, SearchResultItem } from "../types/player";
import ArtworkImage from "./ArtworkImage";
import DurationOrMenuButton from "./DurationOrMenuButton";
import type { PlaylistMenuTarget } from "./PlaylistContextMenu";
import type { SongMenuTarget } from "./SongContextMenu";
import ViewModeToggle, { readSavedViewMode, saveViewMode, type ViewMode } from "./ViewModeToggle";

interface SearchViewProps {
  results: SearchResultItem[];
  suggestions: string[];
  lastQuery: string;
  activeFilterParams: string | null;
  focusSignal?: number;
  isSearching: boolean;
  error: string | null;
  pinnedIds: string[];
  onTogglePin: (item: BrowseCardItem) => void;
  onRequestSuggestions: (query: string) => void;
  onSearch: (query: string, params?: string | null) => void;
  onPlayItem: (item: SearchResultItem) => void;
  onPlayNow: (item: BrowseCardItem) => void;
  onOpenSongMenu: (target: SongMenuTarget, anchorX: number, anchorY: number) => void;
  onOpenPlaylistMenu?: (target: PlaylistMenuTarget, anchorX: number, anchorY: number) => void;
}

const SEARCH_FILTERS: Array<{ label: string; params: string | null }> = [
  { label: "All", params: null },
  { label: "Songs", params: "EgWKAQIIAWoKEAkQBRAKEAMQBA" },
  { label: "Videos", params: "EgWKAQIQAWoKEAkQChAFEAMQBA" },
  { label: "Albums", params: "EgWKAQIYAWoKEAkQChAFEAMQBA" },
  { label: "Artists", params: "EgWKAQIgAWoKEAkQChAFEAMQBA" },
  { label: "Community playlists", params: "EgeKAQQoAEABagoQAxAEEAoQCRAF" },
  { label: "Featured playlists", params: "EgeKAQQoADgBagwQDhAKEAMQBRAJEAQ=" },
];

const SUGGESTED_QUERIES: string[] = [
  "Lo-fi Beats",
  "Daft Punk",
  "Synthwave",
  "Jazz Piano",
  "Top Charts",
];

function getSearchItemPinKey(item: SearchResultItem): string | null {
  if (item.videoId && !item.browseId) {
    return null;
  }
  if (item.browseId) {
    return item.browseId;
  }
  if (item.playlistId) {
    return item.playlistId.startsWith("VL") ? item.playlistId : `VL${item.playlistId}`;
  }
  return null;
}

const SearchView: React.FC<SearchViewProps> = (props) => {
  const {
    results,
    suggestions,
    lastQuery,
    activeFilterParams,
    focusSignal,
    isSearching,
    error,
    pinnedIds,
    onTogglePin,
    onRequestSuggestions,
    onSearch,
    onPlayItem,
    onPlayNow,
    onOpenSongMenu,
    onOpenPlaylistMenu,
  } = props;

  const handleSongContextMenu = (
    event: React.MouseEvent<HTMLElement>,
    item: SearchResultItem
  ) => {
    if (item.videoId) {
      event.preventDefault();
      onOpenSongMenu(
        {
          videoId: item.videoId,
          title: item.title,
          artist: item.subtitle,
        },
        event.clientX,
        event.clientY
      );
      return;
    }
    const rawId =
      item.playlistId ?? (item.browseId?.startsWith("VL") ? item.browseId.slice(2) : null);
    if (!rawId || !onOpenPlaylistMenu) return;
    const playlistId = rawId.startsWith("VL") ? rawId.slice(2) : rawId;
    const browseId = item.browseId ?? `VL${playlistId}`;
    event.preventDefault();
    onOpenPlaylistMenu(
      {
        playlistId,
        browseId,
        title: item.title,
        subtitle: item.subtitle,
        artworkUrl: item.artworkUrl,
        isAutoPlaylist:
          playlistId === "LM" ||
          playlistId === "SE" ||
          item.subtitle.toLowerCase().includes("auto playlist"),
        isPinned: pinnedIds.includes(browseId),
        sourceItem: {
          id: item.id,
          title: item.title,
          subtitle: item.subtitle,
          artworkUrl: item.artworkUrl,
          videoId: null,
          playlistId,
          browseId,
        },
      },
      event.clientX,
      event.clientY
    );
  };

  const [queryInput, setQueryInput] = useState<string>(lastQuery);
  const [viewMode, setViewMode] = useState<ViewMode>(readSavedViewMode);
  const [isInputFocused, setIsInputFocused] = useState<boolean>(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState<number>(-1);
  const debounceTimerRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusSignal && focusSignal > 0) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [focusSignal]);

  useEffect(() => {
    setQueryInput(lastQuery);
  }, [lastQuery]);

  useEffect(() => {
    setActiveSuggestionIndex(-1);
  }, [suggestions]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const scheduleSuggestions = (nextValue: string) => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(() => {
      onRequestSuggestions(nextValue.trim());
    }, 160);
  };

  const handleChangeViewMode = (nextMode: ViewMode) => {
    setViewMode(nextMode);
    saveViewMode(nextMode);
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const nextValue = event.target.value;
    setQueryInput(nextValue);
    setActiveSuggestionIndex(-1);
    scheduleSuggestions(nextValue);
  };

  const handleSelectSuggestion = (suggestion: string) => {
    setQueryInput(suggestion);
    setIsInputFocused(false);
    setActiveSuggestionIndex(-1);
    onSearch(suggestion, activeFilterParams);
  };

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isInputFocused || suggestions.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveSuggestionIndex((previous) =>
        previous + 1 >= suggestions.length ? 0 : previous + 1
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveSuggestionIndex((previous) =>
        previous - 1 < 0 ? suggestions.length - 1 : previous - 1
      );
    } else if (event.key === "Escape") {
      setIsInputFocused(false);
      setActiveSuggestionIndex(-1);
    } else if (event.key === "Enter" && activeSuggestionIndex >= 0) {
      event.preventDefault();
      handleSelectSuggestion(suggestions[activeSuggestionIndex]);
    }
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = queryInput.trim();
    if (!trimmed) return;
    setIsInputFocused(false);
    setActiveSuggestionIndex(-1);
    onSearch(trimmed, activeFilterParams);
  };

  const handleQuickQuery = (suggestion: string) => {
    setQueryInput(suggestion);
    setIsInputFocused(false);
    setActiveSuggestionIndex(-1);
    onSearch(suggestion, activeFilterParams);
  };

  const handleSelectFilter = (params: string | null) => {
    const query = queryInput.trim() || lastQuery;
    onSearch(query, params);
  };

  const showSuggestionsDropdown = isInputFocused && suggestions.length > 0;

  const handlePinClick = (
    event: React.MouseEvent<HTMLButtonElement>,
    item: SearchResultItem
  ) => {
    event.stopPropagation();
    onTogglePin({
      id: item.id,
      title: item.title,
      subtitle: item.subtitle,
      artworkUrl: item.artworkUrl,
      videoId: item.videoId,
      playlistId: item.playlistId,
      browseId: item.browseId,
    });
  };

  return (
    <div className="flex h-full flex-col gap-[20px] overflow-hidden p-[24px]">
      <form onSubmit={handleSubmit} className="flex shrink-0 items-center gap-[10px]">
        <div className="relative flex flex-1 items-center">
          <Search className="pointer-events-none absolute left-[16px] h-[18px] w-[18px] text-on-surface-variant" />
          <input
            ref={inputRef}
            type="text"
            value={queryInput}
            onChange={handleInputChange}
            onFocus={() => {
              setIsInputFocused(true);
              scheduleSuggestions(queryInput);
            }}
            onBlur={() => setIsInputFocused(false)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search songs, albums, artists, playlists..."
            className="h-[48px] w-full rounded-full bg-surface-container-high pr-[18px] pl-[44px] text-[14px] font-medium text-on-surface placeholder:text-on-surface-variant/70 focus:ring-2 focus:ring-primary focus:outline-none"
          />
          {showSuggestionsDropdown ? (
            <div className="absolute top-[54px] right-0 left-0 z-20 overflow-hidden rounded-[20px] border border-outline-variant/70 bg-surface-container p-[6px] shadow-2xl">
              {suggestions.map((suggestion, suggestionIndex) => {
                const isHighlighted = suggestionIndex === activeSuggestionIndex;
                return (
                  <button
                    key={`${suggestion}-${suggestionIndex}`}
                    type="button"
                    onMouseDown={(event) => {
                      event.preventDefault();
                      handleSelectSuggestion(suggestion);
                    }}
                    className={
                      isHighlighted
                        ? "flex w-full cursor-pointer items-center gap-[12px] rounded-[14px] bg-secondary-container px-[14px] py-[10px] text-left text-[14px] font-medium text-on-secondary-container transition-colors"
                        : "flex w-full cursor-pointer items-center gap-[12px] rounded-[14px] px-[14px] py-[10px] text-left text-[14px] font-medium text-on-surface transition-colors hover:bg-surface-container-high"
                    }
                  >
                    <Search className="h-[15px] w-[15px] shrink-0 text-on-surface-variant" />
                    <span className="truncate">{suggestion}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
        <ViewModeToggle value={viewMode} onChange={handleChangeViewMode} size="tall" />
        <button
          type="submit"
          className="h-[48px] shrink-0 cursor-pointer rounded-full bg-primary px-[22px] text-[13px] font-bold text-on-primary transition-opacity hover:opacity-90"
        >
          {isSearching ? "Searching..." : "Search"}
        </button>
      </form>

      <div className="flex shrink-0 flex-wrap items-center gap-[8px]">
        {lastQuery || queryInput.trim()
          ? SEARCH_FILTERS.map((filter) => {
              const isSelected = activeFilterParams === filter.params;
              return (
                <button
                  key={filter.label}
                  type="button"
                  onClick={() => handleSelectFilter(filter.params)}
                  aria-pressed={isSelected}
                  className={
                    isSelected
                      ? "cursor-pointer rounded-full bg-primary px-[14px] py-[6px] text-[12px] font-bold text-on-primary transition-opacity hover:opacity-90"
                      : "cursor-pointer rounded-full bg-surface-container-high px-[14px] py-[6px] text-[12px] font-semibold text-on-surface-variant transition-colors hover:bg-secondary-container hover:text-on-secondary-container"
                  }
                >
                  {filter.label}
                </button>
              );
            })
          : SUGGESTED_QUERIES.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => handleQuickQuery(suggestion)}
                className="cursor-pointer rounded-full bg-surface-container-high px-[14px] py-[6px] text-[12px] font-semibold text-on-surface-variant transition-colors hover:bg-secondary-container hover:text-on-secondary-container"
              >
                {suggestion}
              </button>
            ))}
      </div>

      {error ? (
        <div className="flex shrink-0 items-center justify-between gap-[12px] rounded-[20px] bg-error/15 px-[18px] py-[12px] text-error">
          <p className="text-[13px] font-semibold">{error}</p>
          {lastQuery ? (
            <button
              type="button"
              onClick={() => onSearch(lastQuery)}
              className="shrink-0 cursor-pointer rounded-full bg-error px-[12px] py-[6px] text-[12px] font-bold text-on-error"
            >
              Retry
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="min-h-0 flex-1 overflow-y-auto pr-[4px]">
        {results.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-[8px] text-center text-on-surface-variant">
            <Search className="h-[34px] w-[34px] opacity-50" />
            <p className="text-[14px] font-semibold text-on-surface">
              {isSearching
                ? `Searching for "${lastQuery}"...`
                : lastQuery
                  ? `No results for "${lastQuery}"`
                  : "Search YouTube Music"}
            </p>
            <p className="max-w-[360px] text-[12px]">
              Queries run directly inside the authenticated YouTube Music engine and stream results over IPC.
            </p>
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-2 gap-[14px] sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
            {results.map((item, itemIndex) => {
              const pinKey = getSearchItemPinKey(item);
              const isPinned = pinKey ? pinnedIds.includes(pinKey) : false;
              return (
                <div
                  key={`${item.id}-${itemIndex}`}
                  onClick={() => onPlayItem(item)}
                  onContextMenu={(event) => handleSongContextMenu(event, item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      onPlayItem(item);
                    }
                  }}
                  className="group relative flex cursor-pointer flex-col gap-[10px] rounded-[22px] bg-surface-container-low p-[12px] text-left transition-colors hover:bg-surface-container-high"
                >
                  <div className="relative aspect-square w-full overflow-hidden rounded-[16px] bg-surface-container-highest">
                    <ArtworkImage
                      src={item.artworkUrl}
                      alt={item.title}
                      videoId={item.videoId}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      fallbackIconClassName="h-[34px] w-[34px] text-on-surface-variant opacity-50"
                    />
                    {pinKey ? (
                      <button
                        type="button"
                        onClick={(event) => handlePinClick(event, item)}
                        aria-label={isPinned ? "Unpin playlist" : "Pin playlist locally"}
                        title={isPinned ? "Unpin playlist" : "Pin playlist locally"}
                        className={
                          isPinned
                            ? "absolute top-[8px] right-[8px] flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-full bg-primary text-on-primary shadow-md transition-transform hover:scale-105"
                            : "absolute top-[8px] right-[8px] flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-full bg-surface-dim/80 text-on-surface opacity-0 shadow-md transition-all group-hover:opacity-100 hover:bg-surface-container-highest"
                        }
                      >
                        <Pin className={isPinned ? "h-[14px] w-[14px] fill-current" : "h-[14px] w-[14px]"} />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onPlayNow({
                          id: item.id,
                          title: item.title,
                          subtitle: item.subtitle,
                          artworkUrl: item.artworkUrl,
                          videoId: item.videoId,
                          playlistId: item.playlistId,
                          browseId: item.browseId,
                        });
                      }}
                      aria-label={`Play ${item.title}`}
                      className="absolute right-[10px] bottom-[10px] flex h-[38px] w-[38px] translate-y-[6px] cursor-pointer items-center justify-center rounded-full bg-primary text-on-primary opacity-0 shadow-lg transition-all group-hover:translate-y-0 group-hover:opacity-100 hover:scale-105"
                    >
                      <Play className="ml-[2px] h-[16px] w-[16px] fill-current" />
                    </button>
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-bold text-on-surface">
                      {item.title}
                    </div>
                    <div className="truncate text-[12px] text-on-surface-variant">
                      {item.subtitle}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col gap-[8px]">
            {results.map((item, itemIndex) => {
              const pinKey = getSearchItemPinKey(item);
              const isPinned = pinKey ? pinnedIds.includes(pinKey) : false;
              return (
                <div
                  key={`${item.id}-${itemIndex}`}
                  onClick={() => onPlayItem(item)}
                  onContextMenu={(event) => handleSongContextMenu(event, item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      onPlayItem(item);
                    }
                  }}
                  className="group flex cursor-pointer items-center gap-[14px] rounded-[18px] bg-surface-container-low p-[10px] text-left transition-colors hover:bg-surface-container-high"
                >
                  <div className="relative flex h-[50px] w-[50px] shrink-0 items-center justify-center overflow-hidden rounded-[12px] bg-surface-container-highest">
                    <ArtworkImage
                      src={item.artworkUrl}
                      alt={item.title}
                      videoId={item.videoId}
                      fallbackIconClassName="h-[22px] w-[22px] text-on-surface-variant opacity-50"
                    />
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onPlayNow({
                          id: item.id,
                          title: item.title,
                          subtitle: item.subtitle,
                          artworkUrl: item.artworkUrl,
                          videoId: item.videoId,
                          playlistId: item.playlistId,
                          browseId: item.browseId,
                        });
                      }}
                      aria-label={`Play ${item.title}`}
                      className="absolute inset-0 flex cursor-pointer items-center justify-center bg-surface-dim/55 opacity-0 transition-opacity group-hover:opacity-100"
                    >
                      <Play className="h-[18px] w-[18px] fill-current text-primary" />
                    </button>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-bold text-on-surface">
                      {item.title}
                    </div>
                    <div className="truncate text-[12px] text-on-surface-variant">
                      {item.subtitle}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-[8px]">
                    {pinKey ? (
                      <button
                        type="button"
                        onClick={(event) => handlePinClick(event, item)}
                        aria-label={isPinned ? "Unpin playlist" : "Pin playlist locally"}
                        title={isPinned ? "Unpin playlist" : "Pin playlist locally"}
                        className={
                          isPinned
                            ? "flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-full bg-primary-container text-on-primary-container transition-opacity hover:opacity-90"
                            : "flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant opacity-0 transition-all group-hover:opacity-100 hover:bg-surface-container-highest hover:text-on-surface"
                        }
                      >
                        <Pin className={isPinned ? "h-[13px] w-[13px] fill-current" : "h-[13px] w-[13px]"} />
                      </button>
                    ) : null}
                    <div className="flex flex-col items-end gap-[3px]">
                      <span className="rounded-full bg-secondary-container px-[8px] py-[2px] text-[10px] font-bold uppercase text-on-secondary-container">
                        {item.kind}
                      </span>
                      {item.videoId ? (
                        <DurationOrMenuButton
                          durationText={item.durationText}
                          title={item.title}
                          onOpenMenu={(event) => {
                            const rect = event.currentTarget.getBoundingClientRect();
                            onOpenSongMenu(
                              {
                                videoId: item.videoId as string,
                                title: item.title,
                                artist: item.subtitle,
                              },
                              rect.right - 220,
                              rect.bottom + 6
                            );
                          }}
                        />
                      ) : item.durationText ? (
                        <span className="text-[11px] tabular-nums text-on-surface-variant">
                          {item.durationText}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default SearchView;
