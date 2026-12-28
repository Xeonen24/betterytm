import React, { useEffect, useRef, useState } from "react";
import { Compass, History, Home, Library, ListMusic, Menu, Pin, Play, Plus, Search } from "lucide-react";
import type { BrowseCardItem, NavigationTab } from "../types/player";
import ArtworkImage from "./ArtworkImage";
import type { PlaylistMenuTarget } from "./PlaylistContextMenu";

interface NavigationRailProps {
  activeTab: NavigationTab;
  playlists: BrowseCardItem[];
  pinnedIds: string[];
  activePlaylistBrowseId?: string | null;
  onSelectTab: (tab: NavigationTab) => void;
  onSelectPlaylist: (item: BrowseCardItem) => void;
  onPlayPlaylist: (item: BrowseCardItem) => void;
  onOpenPlaylistMenu: (target: PlaylistMenuTarget, anchorX: number, anchorY: number) => void;
  onOpenNewPlaylist: () => void;
}

interface RailEntry {
  id: NavigationTab;
  label: string;
  icon: React.FC<{ className?: string }>;
}

const EXPAND_DELAY_MS = 90;
const COLLAPSE_DELAY_MS = 160;

const RAIL_ITEMS: RailEntry[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "explore", label: "Explore", icon: Compass },
  { id: "search", label: "Search", icon: Search },
  { id: "library", label: "Library", icon: Library },
  { id: "history", label: "History", icon: History },
];

function formatSidebarSubtitle(rawSubtitle: string): string {
  const cleaned = rawSubtitle
    .split("•")
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && part.toLowerCase() !== "playlist");
  return cleaned.join(" • ") || rawSubtitle;
}

const NavigationRail: React.FC<NavigationRailProps> = (props) => {
  const {
    activeTab,
    playlists,
    pinnedIds,
    activePlaylistBrowseId,
    onSelectTab,
    onSelectPlaylist,
    onPlayPlaylist,
    onOpenPlaylistMenu,
    onOpenNewPlaylist,
  } = props;

  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const expandTimerRef = useRef<number | null>(null);
  const collapseTimerRef = useRef<number | null>(null);

  const clearHoverTimers = () => {
    if (expandTimerRef.current !== null) {
      window.clearTimeout(expandTimerRef.current);
      expandTimerRef.current = null;
    }
    if (collapseTimerRef.current !== null) {
      window.clearTimeout(collapseTimerRef.current);
      collapseTimerRef.current = null;
    }
  };

  useEffect(() => {
    return clearHoverTimers;
  }, []);

  const handleMouseEnter = () => {
    if (collapseTimerRef.current !== null) {
      window.clearTimeout(collapseTimerRef.current);
      collapseTimerRef.current = null;
    }
    if (isExpanded || expandTimerRef.current !== null) return;
    expandTimerRef.current = window.setTimeout(() => {
      expandTimerRef.current = null;
      setIsExpanded(true);
    }, EXPAND_DELAY_MS);
  };

  const handleMouseLeave = () => {
    if (expandTimerRef.current !== null) {
      window.clearTimeout(expandTimerRef.current);
      expandTimerRef.current = null;
    }
    if (!isExpanded || collapseTimerRef.current !== null) return;
    collapseTimerRef.current = window.setTimeout(() => {
      collapseTimerRef.current = null;
      setIsExpanded(false);
    }, COLLAPSE_DELAY_MS);
  };

  const toPlaylistMenuTarget = (item: BrowseCardItem): PlaylistMenuTarget | null => {
    const rawId =
      item.playlistId ?? (item.browseId?.startsWith("VL") ? item.browseId.slice(2) : null);
    if (!rawId) return null;
    const playlistId = rawId.startsWith("VL") ? rawId.slice(2) : rawId;
    const browseId = item.browseId ?? `VL${playlistId}`;
    const isAutoPlaylist =
      playlistId === "LM" ||
      playlistId === "SE" ||
      item.subtitle.toLowerCase().includes("auto playlist");
    return {
      playlistId,
      browseId,
      title: item.title,
      subtitle: item.subtitle,
      artworkUrl: item.artworkUrl,
      isAutoPlaylist,
      isPinned: pinnedIds.includes(browseId),
      sourceItem: item,
    };
  };

  return (
    <div className="relative z-30 w-[86px] shrink-0">
      <aside
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={
          isExpanded
            ? "absolute inset-y-0 left-0 flex w-[288px] flex-col overflow-hidden border-r border-outline-variant/50 bg-surface-container-low py-[16px] shadow-2xl transition-[width,box-shadow] duration-200 ease-out will-change-[width]"
            : "absolute inset-y-0 left-0 flex w-[86px] flex-col overflow-hidden border-r border-outline-variant/40 bg-surface-container-low py-[16px] transition-[width,box-shadow] duration-200 ease-out will-change-[width]"
        }
      >
        <div className="flex shrink-0 flex-col gap-[6px] px-[14px]">
          {RAIL_ITEMS.map((entry) => {
            const IconComponent = entry.icon;
            const isActive = activeTab === entry.id && !activePlaylistBrowseId;

            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => onSelectTab(entry.id)}
                title={entry.label}
                aria-label={entry.label}
                className={
                  isActive
                    ? "flex h-[42px] w-full cursor-pointer items-center gap-[14px] overflow-hidden rounded-full bg-secondary-container px-[19px] text-left text-[14px] font-bold text-on-secondary-container transition-colors"
                    : "flex h-[42px] w-full cursor-pointer items-center gap-[14px] overflow-hidden rounded-full px-[19px] text-left text-[14px] font-medium text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
                }
              >
                <IconComponent className="h-[20px] w-[20px] shrink-0" />
                <span
                  className={
                    isExpanded
                      ? "truncate whitespace-nowrap opacity-100 transition-opacity duration-150"
                      : "pointer-events-none truncate whitespace-nowrap opacity-0 transition-opacity duration-100"
                  }
                >
                  {entry.label}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mx-[14px] my-[14px] shrink-0 border-t border-outline-variant/40" />

        <div className="shrink-0 px-[14px] pb-[10px]">
          <button
            type="button"
            onClick={onOpenNewPlaylist}
            title="New playlist"
            aria-label="New playlist"
            className={
              isExpanded
                ? "flex h-[40px] w-full cursor-pointer items-center justify-center gap-[8px] overflow-hidden rounded-full bg-primary-container px-[14px] text-[13px] font-bold whitespace-nowrap text-on-primary-container transition-colors hover:bg-primary hover:text-on-primary"
                : "flex h-[40px] w-[40px] translate-x-[9px] cursor-pointer items-center justify-center overflow-hidden rounded-full bg-primary-container text-on-primary-container transition-[width,transform,background-color] duration-200 ease-out hover:bg-primary hover:text-on-primary"
            }
          >
            <Plus className="h-[19px] w-[19px] shrink-0" />
            {isExpanded ? <span className="truncate whitespace-nowrap">New playlist</span> : null}
          </button>
        </div>

        <div
          className={
            isExpanded
              ? "min-h-0 flex-1 space-y-[4px] overflow-x-hidden overflow-y-auto px-[12px] pt-[4px] pb-[12px]"
              : "min-h-0 flex-1 space-y-[4px] overflow-x-hidden overflow-y-auto px-[8px] pt-[4px] pb-[12px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          }
        >
          {playlists.length === 0 ? (
            isExpanded ? (
              <div className="flex items-center gap-[10px] overflow-hidden px-[10px] py-[12px] text-[12px] whitespace-nowrap text-on-surface-variant">
                <ListMusic className="h-[16px] w-[16px] shrink-0 opacity-60" />
                <span className="truncate">Playlists load automatically</span>
              </div>
            ) : null
          ) : (
            playlists.map((item) => {
              const browseKey =
                item.browseId ??
                (item.playlistId
                  ? item.playlistId.startsWith("VL")
                    ? item.playlistId
                    : `VL${item.playlistId}`
                  : item.id);
              const isSelected = Boolean(activePlaylistBrowseId && activePlaylistBrowseId === browseKey);
              const isPinned = pinnedIds.includes(browseKey);
              const subtitleText = formatSidebarSubtitle(item.subtitle);

              return (
                <div
                  key={`sidebar-playlist-${browseKey}`}
                  onClick={() => onSelectPlaylist(item)}
                  onContextMenu={(event) => {
                    const target = toPlaylistMenuTarget(item);
                    if (!target) return;
                    event.preventDefault();
                    onOpenPlaylistMenu(target, event.clientX, event.clientY);
                  }}
                  role="button"
                  tabIndex={0}
                  title={isExpanded ? undefined : item.title}
                  aria-label={item.title}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      onSelectPlaylist(item);
                    }
                  }}
                  className={
                    isSelected && isExpanded
                      ? "group flex w-full cursor-pointer items-center gap-[12px] overflow-hidden rounded-[14px] bg-secondary-container/75 px-[10px] py-[8px] text-left transition-colors"
                      : isExpanded
                        ? "group flex w-full cursor-pointer items-center gap-[12px] overflow-hidden rounded-[14px] px-[10px] py-[8px] text-left transition-colors hover:bg-surface-container-high"
                        : "group flex w-full cursor-pointer items-center justify-center rounded-[14px] py-[8px] text-left transition-colors hover:bg-surface-container-high"
                  }
                >
                  <div className="relative h-[40px] w-[40px] shrink-0">
                    <div
                      className={
                        isSelected && !isExpanded
                          ? "h-full w-full overflow-hidden rounded-[10px] bg-surface-container-highest ring-2 ring-primary ring-offset-2 ring-offset-surface-container-low"
                          : "h-full w-full overflow-hidden rounded-[10px] bg-surface-container-highest"
                      }
                    >
                      <ArtworkImage
                        src={item.artworkUrl}
                        alt={item.title}
                        fallbackIconClassName="h-[16px] w-[16px] text-on-surface-variant opacity-60"
                      />
                    </div>
                    {isPinned && !isExpanded ? (
                      <span
                        aria-hidden="true"
                        className="absolute -top-[4px] -right-[4px] flex h-[16px] w-[16px] items-center justify-center rounded-full bg-primary text-on-primary shadow-sm ring-2 ring-surface-container-low"
                      >
                        <Pin className="h-[9px] w-[9px] fill-current" />
                      </span>
                    ) : null}
                  </div>
                  <div
                    className={
                      isExpanded
                        ? "min-w-0 flex-1 opacity-100 transition-opacity duration-150"
                        : "pointer-events-none w-0 flex-none overflow-hidden opacity-0"
                    }
                  >
                    <div className="truncate text-[13px] font-bold whitespace-nowrap text-on-surface">
                      {item.title}
                    </div>
                    <div className="flex items-center gap-[4px] text-[11px] whitespace-nowrap text-on-surface-variant">
                      {isPinned ? <Pin className="h-[10px] w-[10px] shrink-0 fill-current text-primary" /> : null}
                      <span className="truncate">{subtitleText}</span>
                    </div>
                  </div>
                  {isExpanded ? (
                    <div className="hidden shrink-0 items-center gap-[4px] group-hover:flex group-focus-within:flex">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onPlayPlaylist(item);
                        }}
                        aria-label={`Play ${item.title}`}
                        title={`Play ${item.title}`}
                        className="flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-full bg-primary text-on-primary shadow-sm transition-transform hover:scale-105"
                      >
                        <Play className="ml-[1px] h-[12px] w-[12px] fill-current" />
                      </button>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          const target = toPlaylistMenuTarget(item);
                          if (!target) return;
                          const rect = event.currentTarget.getBoundingClientRect();
                          onOpenPlaylistMenu(target, rect.right + 4, rect.top);
                        }}
                        aria-label={`More actions for ${item.title}`}
                        title="More actions"
                        className="flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
                      >
                        <Menu className="h-[14px] w-[14px]" />
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};

export default NavigationRail;
