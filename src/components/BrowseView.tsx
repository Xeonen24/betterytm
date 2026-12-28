import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  GripVertical,
  Menu,
  MoreVertical,
  Pin,
  Play,
  Plus,
  Radio,
  Search,
  Share2,
  Shuffle,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import type { BrowseCardItem, BrowseSection } from "../types/player";
import type { BrowseDetailMeta } from "../utils/innertubeParsers";
import ArtworkImage from "./ArtworkImage";
import DragSilhouette, { DropGuideBar, type DragGhostInfo } from "./DragSilhouette";
import DurationOrMenuButton from "./DurationOrMenuButton";
import type { PlaylistMenuTarget } from "./PlaylistContextMenu";
import type { SongMenuTarget } from "./SongContextMenu";
import ViewModeToggle, { readSavedViewMode, saveViewMode, type ViewMode } from "./ViewModeToggle";

interface BrowseViewProps {
  title: string;
  subtitle: string;
  sections: BrowseSection[];
  isSignedIn: boolean;
  isLoading: boolean;
  error: string | null;
  canGoBack: boolean;
  pinnedIds: string[];
  currentDetailPinItem?: BrowseCardItem | null;
  activePlaylistId?: string | null;
  showNewPlaylistButton?: boolean;
  showLibraryFilters?: boolean;
  detailChannelId?: string | null;
  detailMeta?: BrowseDetailMeta | null;
  isSubscribed?: boolean | null;
  isSavedToLibrary?: boolean | null;
  onToggleSubscribe?: (channelId: string, currentlySubscribed: boolean) => void;
  onToggleSaveToLibrary?: (playlistId: string, currentlySaved: boolean) => void;
  onArtistShuffle?: (meta: BrowseDetailMeta) => void;
  onArtistMix?: (meta: BrowseDetailMeta) => void;
  onShareChannel?: (channelId: string) => void;
  onMovePlaylistItem?: (setVideoId: string, beforeSetVideoId: string | null) => void;
  onOpenNewPlaylist?: () => void;
  onTogglePin: (item: BrowseCardItem) => void;
  onBack: () => void;
  onRetry: () => void;
  onSelectCard: (item: BrowseCardItem) => void;
  onPlayCard: (item: BrowseCardItem) => void;
  onOpenSongMenu: (target: SongMenuTarget, anchorX: number, anchorY: number) => void;
  onOpenPlaylistMenu?: (target: PlaylistMenuTarget, anchorX: number, anchorY: number) => void;
  onOpenSignIn: () => void;
}

const FILTER_MINIMUM_ITEMS = 8;

function getPinKey(item: BrowseCardItem): string | null {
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

const BrowseView: React.FC<BrowseViewProps> = (props) => {
  const {
    title,
    subtitle,
    sections,
    isSignedIn,
    isLoading,
    error,
    canGoBack,
    pinnedIds,
    currentDetailPinItem,
    activePlaylistId,
    showNewPlaylistButton,
    showLibraryFilters,
    detailChannelId,
    detailMeta,
    isSubscribed,
    isSavedToLibrary,
    onToggleSubscribe,
    onToggleSaveToLibrary,
    onArtistShuffle,
    onArtistMix,
    onShareChannel,
    onMovePlaylistItem,
    onOpenNewPlaylist,
    onTogglePin,
    onBack,
    onRetry,
    onSelectCard,
    onPlayCard,
    onOpenSongMenu,
    onOpenPlaylistMenu,
    onOpenSignIn,
  } = props;

  const toPlaylistMenuTarget = (item: BrowseCardItem): PlaylistMenuTarget | null => {
    if (item.videoId && !item.browseId?.startsWith("VL")) return null;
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

  const toSongMenuTarget = (item: BrowseCardItem): SongMenuTarget | null => {
    if (!item.videoId) return null;
    return {
      videoId: item.videoId,
      title: item.title,
      artist: item.subtitle,
      playlistId: activePlaylistId ?? null,
      setVideoId: item.setVideoId ?? null,
    };
  };

  const handleRowContextMenu = (
    event: React.MouseEvent<HTMLElement>,
    item: BrowseCardItem
  ) => {
    const songTarget = toSongMenuTarget(item);
    if (songTarget) {
      event.preventDefault();
      onOpenSongMenu(songTarget, event.clientX, event.clientY);
      return;
    }
    const playlistTarget = toPlaylistMenuTarget(item);
    if (playlistTarget && onOpenPlaylistMenu) {
      event.preventDefault();
      onOpenPlaylistMenu(playlistTarget, event.clientX, event.clientY);
    }
  };

  const handlePlayButtonClick = (
    event: React.MouseEvent<HTMLButtonElement>,
    item: BrowseCardItem
  ) => {
    event.stopPropagation();
    onPlayCard(item);
  };

  const [viewMode, setViewMode] = useState<ViewMode>(readSavedViewMode);
  const [libraryFilter, setLibraryFilter] = useState<"all" | "playlists" | "songs" | "albums" | "artists">("all");
  const [librarySort, setLibrarySort] = useState<"default" | "az" | "za">("default");
  const [draggedSetVideoId, setDraggedSetVideoId] = useState<string | null>(null);
  const [dragOverPlaylistTarget, setDragOverPlaylistTarget] = useState<{
    setVideoId: string;
    edge: "top" | "bottom";
  } | null>(null);
  const [dragGhost, setDragGhost] = useState<DragGhostInfo | null>(null);
  const playlistDragStateRef = useRef<{
    startSetVideoId: string;
    startY: number;
    item: BrowseCardItem;
    active: boolean;
    overSetVideoId: string | null;
    edge: "top" | "bottom";
  } | null>(null);
  const suppressRowClickRef = useRef<boolean>(false);

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const dragState = playlistDragStateRef.current;
      if (!dragState) return;
      if (!dragState.active) {
        if (Math.abs(event.clientY - dragState.startY) < 6) {
          return;
        }
        dragState.active = true;
        setDraggedSetVideoId(dragState.startSetVideoId);
        document.body.style.cursor = "grabbing";
      }
      setDragGhost({
        title: dragState.item.title,
        subtitle: dragState.item.subtitle,
        artworkUrl: dragState.item.artworkUrl,
        videoId: dragState.item.videoId,
        clientX: event.clientX,
        clientY: event.clientY,
      });
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      const row = hit?.closest("[data-set-video-id]") as HTMLElement | null;
      const targetId = row?.dataset.setVideoId;
      if (row && targetId) {
        const rect = row.getBoundingClientRect();
        const edge: "top" | "bottom" =
          event.clientY < rect.top + rect.height / 2 ? "top" : "bottom";
        dragState.overSetVideoId = targetId;
        dragState.edge = edge;
        setDragOverPlaylistTarget({ setVideoId: targetId, edge });
      }
    };

    const handlePointerUp = () => {
      const dragState = playlistDragStateRef.current;
      if (!dragState) return;
      playlistDragStateRef.current = null;
      document.body.style.cursor = "";
      if (dragState.active) {
        suppressRowClickRef.current = true;
        if (
          onMovePlaylistItem &&
          dragState.overSetVideoId &&
          dragState.overSetVideoId !== dragState.startSetVideoId
        ) {
          // If dropping below a row, insert before that row's next sibling
          let beforeSetVideoId: string | null = dragState.overSetVideoId;
          if (dragState.edge === "bottom") {
            const orderedIds = Array.from(
              document.querySelectorAll("[data-set-video-id]")
            ).map((el) => (el as HTMLElement).dataset.setVideoId || "");
            const targetIdx = orderedIds.indexOf(dragState.overSetVideoId);
            beforeSetVideoId =
              targetIdx >= 0 && targetIdx + 1 < orderedIds.length
                ? orderedIds[targetIdx + 1]
                : null;
          }
          if (beforeSetVideoId !== dragState.startSetVideoId) {
            onMovePlaylistItem(dragState.startSetVideoId, beforeSetVideoId);
          }
        }
        window.setTimeout(() => {
          suppressRowClickRef.current = false;
        }, 0);
      }
      setDraggedSetVideoId(null);
      setDragOverPlaylistTarget(null);
      setDragGhost(null);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    window.addEventListener("blur", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      window.removeEventListener("blur", handlePointerUp);
      document.body.style.cursor = "";
    };
  }, [onMovePlaylistItem]);
  const [artistMenuPos, setArtistMenuPos] = useState<{ left: number; top: number } | null>(null);
  const artistMenuRef = useRef<HTMLDivElement>(null);
  const artistMenuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!artistMenuPos) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        artistMenuRef.current &&
        !artistMenuRef.current.contains(target) &&
        artistMenuButtonRef.current &&
        !artistMenuButtonRef.current.contains(target)
      ) {
        setArtistMenuPos(null);
      }
    };
    const handleClose = () => setArtistMenuPos(null);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setArtistMenuPos(null);
    };
    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("scroll", handleClose, true);
    window.addEventListener("resize", handleClose);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("scroll", handleClose, true);
      window.removeEventListener("resize", handleClose);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [artistMenuPos]);

  const visibleSections = useMemo<BrowseSection[]>(() => {
    if (!showLibraryFilters && librarySort === "default") {
      return sections;
    }
    return sections
      .map((section) => {
        let items = section.items.slice();
        if (showLibraryFilters && libraryFilter !== "all") {
          items = items.filter((item) => {
            const sub = item.subtitle.toLowerCase();
            if (libraryFilter === "playlists") {
              return Boolean(item.playlistId || item.browseId?.startsWith("VL") || sub.includes("playlist"));
            }
            if (libraryFilter === "songs") {
              return Boolean(item.videoId && !item.browseId?.startsWith("VL"));
            }
            if (libraryFilter === "albums") {
              return Boolean(item.browseId?.startsWith("MPREb") || sub.includes("album") || sub.includes("single"));
            }
            if (libraryFilter === "artists") {
              return Boolean(item.browseId?.startsWith("UC") || sub.includes("artist"));
            }
            return true;
          });
        }
        if (librarySort === "az") {
          items.sort((left, right) => left.title.localeCompare(right.title));
        } else if (librarySort === "za") {
          items.sort((left, right) => right.title.localeCompare(left.title));
        }
        return { ...section, items };
      })
      .filter((section) => section.items.length > 0);
  }, [libraryFilter, librarySort, sections, showLibraryFilters]);

  const [filterQuery, setFilterQuery] = useState<string>("");
  const [filterPageKey, setFilterPageKey] = useState<string>("");

  // Reset during render so the previous page's filter never flashes on the next one
  const pageKey = `${canGoBack}|${activePlaylistId ?? ""}|${detailChannelId ?? ""}|${title}`;
  if (pageKey !== filterPageKey) {
    setFilterPageKey(pageKey);
    setFilterQuery("");
  }

  const showFilter =
    canGoBack &&
    sections.reduce((total, section) => total + section.items.length, 0) >= FILTER_MINIMUM_ITEMS;
  const activeFilter = showFilter ? filterQuery.trim().toLowerCase() : "";

  const filteredSections = useMemo<BrowseSection[]>(() => {
    if (!activeFilter) return visibleSections;
    return visibleSections
      .map((section) => ({
        ...section,
        items: section.items.filter(
          (item) =>
            item.title.toLowerCase().includes(activeFilter) ||
            item.subtitle.toLowerCase().includes(activeFilter)
        ),
      }))
      .filter((section) => section.items.length > 0);
  }, [activeFilter, visibleSections]);

  const handleChangeViewMode = (nextMode: ViewMode) => {
    setViewMode(nextMode);
    saveViewMode(nextMode);
  };

  const detailPinKey = currentDetailPinItem ? getPinKey(currentDetailPinItem) : null;
  const isDetailPinned = detailPinKey ? pinnedIds.includes(detailPinKey) : false;

  const handlePinClick = (
    event: React.MouseEvent<HTMLButtonElement>,
    item: BrowseCardItem
  ) => {
    event.stopPropagation();
    onTogglePin(item);
  };

  const showArtistHero = Boolean(canGoBack && detailMeta?.isArtistHeader);

  return (
    <div className="flex h-full flex-col gap-[18px] overflow-hidden p-[24px]">
      {showArtistHero && detailMeta ? (
        <div className="relative shrink-0 overflow-hidden rounded-[26px] bg-surface-container-low">
          {detailMeta.bannerUrl ? (
            <div className="absolute inset-0">
              <img
                src={detailMeta.bannerUrl}
                alt={title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-top"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-surface-container-low via-surface-container-low/70 to-surface-container-low/20" />
            </div>
          ) : null}

          <div className="relative z-10 flex min-h-[228px] flex-col justify-between p-[22px]">
            <div className="flex items-center justify-between gap-[12px]">
              <button
                type="button"
                onClick={onBack}
                aria-label="Back"
                className="flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-full bg-surface-dim/70 text-on-surface backdrop-blur-sm transition-colors hover:bg-surface-container-highest"
              >
                <ArrowLeft className="h-[17px] w-[17px]" />
              </button>
              <div className="rounded-full bg-surface-dim/60 backdrop-blur-sm">
                <ViewModeToggle value={viewMode} onChange={handleChangeViewMode} />
              </div>
            </div>

            <div className="mt-[48px] space-y-[12px]">
              <div>
                <h1 className="truncate text-[36px] leading-[1.1] font-extrabold tracking-tight text-on-surface drop-shadow-sm">
                  {title}
                </h1>
                {detailMeta.description ? (
                  <p className="mt-[4px] line-clamp-2 max-w-[680px] text-[13px] text-on-surface-variant">
                    {detailMeta.description}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-[10px]">
                {onArtistShuffle && (detailMeta.shufflePlaylistId || detailMeta.shuffleVideoId) ? (
                  <button
                    type="button"
                    onClick={() => onArtistShuffle(detailMeta)}
                    className="flex h-[40px] cursor-pointer items-center gap-[8px] rounded-full bg-primary px-[20px] text-[13px] font-bold text-on-primary transition-opacity hover:opacity-90"
                  >
                    <Shuffle className="h-[16px] w-[16px]" />
                    <span>Shuffle</span>
                  </button>
                ) : null}

                {onArtistMix && (detailMeta.radioPlaylistId || detailMeta.radioVideoId) ? (
                  <button
                    type="button"
                    onClick={() => onArtistMix(detailMeta)}
                    className="flex h-[40px] cursor-pointer items-center gap-[8px] rounded-full bg-secondary-container px-[20px] text-[13px] font-bold text-on-secondary-container transition-opacity hover:opacity-90"
                  >
                    <Radio className="h-[16px] w-[16px]" />
                    <span>Mix</span>
                  </button>
                ) : null}

                {detailChannelId && isSubscribed !== null && isSubscribed !== undefined && onToggleSubscribe ? (
                  <button
                    type="button"
                    onClick={() => onToggleSubscribe(detailChannelId, isSubscribed)}
                    className={
                      isSubscribed
                        ? "flex h-[40px] cursor-pointer items-center gap-[7px] rounded-full bg-surface-container-high px-[18px] text-[13px] font-bold text-on-surface transition-colors hover:bg-surface-container-highest"
                        : "flex h-[40px] cursor-pointer items-center gap-[7px] rounded-full border border-primary/80 bg-surface-dim/55 px-[18px] text-[13px] font-bold text-primary backdrop-blur-sm transition-colors hover:bg-primary hover:text-on-primary"
                    }
                  >
                    {isSubscribed ? (
                      <UserCheck className="h-[15px] w-[15px]" />
                    ) : (
                      <UserPlus className="h-[15px] w-[15px]" />
                    )}
                    <span>
                      {isSubscribed ? "Subscribed" : "Subscribe"}
                      {detailMeta.subscriberCountText ? ` ${detailMeta.subscriberCountText}` : ""}
                    </span>
                  </button>
                ) : null}

                <button
                  ref={artistMenuButtonRef}
                  type="button"
                  onClick={(event) => {
                    if (artistMenuPos) {
                      setArtistMenuPos(null);
                      return;
                    }
                    const rect = event.currentTarget.getBoundingClientRect();
                    const left = Math.min(Math.max(10, rect.left), window.innerWidth - 220);
                    const top = Math.min(rect.bottom + 8, window.innerHeight - 130);
                    setArtistMenuPos({ left, top });
                  }}
                  aria-label="Artist options"
                  title="Artist options"
                  className="flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-full bg-surface-dim/60 text-on-surface backdrop-blur-sm transition-colors hover:bg-surface-container-highest"
                >
                  <MoreVertical className="h-[18px] w-[18px]" />
                </button>
                {artistMenuPos
                  ? createPortal(
                      <div
                        ref={artistMenuRef}
                        role="menu"
                        style={{ left: `${artistMenuPos.left}px`, top: `${artistMenuPos.top}px` }}
                        className="fixed z-50 w-[210px] overflow-hidden rounded-[18px] border border-outline-variant/60 bg-surface-container-high p-[6px] shadow-2xl"
                      >
                        {detailChannelId && onShareChannel ? (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setArtistMenuPos(null);
                              onShareChannel(detailChannelId);
                            }}
                            className="flex w-full cursor-pointer items-center gap-[12px] rounded-[12px] px-[12px] py-[9px] text-left text-[13px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
                          >
                            <Share2 className="h-[16px] w-[16px] shrink-0 text-on-surface-variant" />
                            <span>Share</span>
                          </button>
                        ) : null}
                        {currentDetailPinItem && detailPinKey ? (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setArtistMenuPos(null);
                              onTogglePin(currentDetailPinItem);
                            }}
                            className="flex w-full cursor-pointer items-center gap-[12px] rounded-[12px] px-[12px] py-[9px] text-left text-[13px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
                          >
                            <Pin
                              className={
                                isDetailPinned
                                  ? "h-[16px] w-[16px] shrink-0 fill-current text-primary"
                                  : "h-[16px] w-[16px] shrink-0 text-on-surface-variant"
                              }
                            />
                            <span>{isDetailPinned ? "Unpin" : "Pin to library"}</span>
                          </button>
                        ) : null}
                      </div>,
                      document.body
                    )
                  : null}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex shrink-0 items-center justify-between gap-[12px]">
        <div className="flex min-w-0 items-center gap-[12px]">
          {canGoBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="flex h-[36px] w-[36px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface transition-colors hover:bg-surface-container-highest"
            >
              <ArrowLeft className="h-[16px] w-[16px]" />
            </button>
          ) : null}
          <div className="min-w-0">
            <h1 className="truncate text-[22px] font-extrabold tracking-tight text-on-surface">
              {title}
            </h1>
            <p className="truncate text-[13px] text-on-surface-variant">{subtitle}</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-[8px]">
          {detailChannelId && isSubscribed !== null && isSubscribed !== undefined && onToggleSubscribe ? (
            <button
              type="button"
              onClick={() => onToggleSubscribe(detailChannelId, isSubscribed)}
              className={
                isSubscribed
                  ? "flex h-[38px] cursor-pointer items-center gap-[6px] rounded-full bg-secondary-container px-[14px] text-[12px] font-bold text-on-secondary-container transition-colors"
                  : "flex h-[38px] cursor-pointer items-center gap-[6px] rounded-full bg-primary px-[16px] text-[12px] font-bold text-on-primary transition-opacity hover:opacity-90"
              }
            >
              {isSubscribed ? <UserCheck className="h-[14px] w-[14px]" /> : <UserPlus className="h-[14px] w-[14px]" />}
              <span>{isSubscribed ? "Subscribed" : "Subscribe"}</span>
            </button>
          ) : null}

          {activePlaylistId && isSavedToLibrary !== null && isSavedToLibrary !== undefined && onToggleSaveToLibrary ? (
            <button
              type="button"
              onClick={() => onToggleSaveToLibrary(activePlaylistId, isSavedToLibrary)}
              className={
                isSavedToLibrary
                  ? "flex h-[38px] cursor-pointer items-center gap-[6px] rounded-full bg-primary-container px-[14px] text-[12px] font-bold text-on-primary-container transition-opacity hover:opacity-90"
                  : "flex h-[38px] cursor-pointer items-center gap-[6px] rounded-full bg-surface-container-high px-[14px] text-[12px] font-bold text-on-surface transition-colors hover:bg-surface-container-highest"
              }
            >
              {isSavedToLibrary ? <BookmarkCheck className="h-[14px] w-[14px]" /> : <Bookmark className="h-[14px] w-[14px]" />}
              <span>{isSavedToLibrary ? "Saved" : "Save"}</span>
            </button>
          ) : null}

          {currentDetailPinItem && detailPinKey ? (
            <>
              <button
                type="button"
                onClick={() => onTogglePin(currentDetailPinItem)}
                aria-pressed={isDetailPinned}
                title={isDetailPinned ? "Unpin playlist" : "Pin playlist locally"}
                className={
                  isDetailPinned
                    ? "flex h-[38px] cursor-pointer items-center gap-[6px] rounded-full bg-primary-container px-[14px] text-[12px] font-bold text-on-primary-container transition-opacity hover:opacity-90"
                    : "flex h-[38px] cursor-pointer items-center gap-[6px] rounded-full bg-surface-container-high px-[14px] text-[12px] font-bold text-on-surface transition-colors hover:bg-surface-container-highest"
                }
              >
                <Pin className={isDetailPinned ? "h-[14px] w-[14px] fill-current" : "h-[14px] w-[14px]"} />
                <span>{isDetailPinned ? "Pinned" : "Pin"}</span>
              </button>
              {onOpenPlaylistMenu && toPlaylistMenuTarget(currentDetailPinItem) ? (
                <button
                  type="button"
                  onClick={(event) => {
                    const target = toPlaylistMenuTarget(currentDetailPinItem);
                    if (!target) return;
                    const rect = event.currentTarget.getBoundingClientRect();
                    onOpenPlaylistMenu(target, rect.right - 220, rect.bottom + 6);
                  }}
                  aria-label="Playlist options"
                  title="Playlist options"
                  className="flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface transition-colors hover:bg-surface-container-highest"
                >
                  <Menu className="h-[16px] w-[16px]" />
                </button>
              ) : null}
            </>
          ) : null}

          <ViewModeToggle value={viewMode} onChange={handleChangeViewMode} />

          {showNewPlaylistButton && onOpenNewPlaylist ? (
            <button
              type="button"
              onClick={onOpenNewPlaylist}
              className="flex h-[38px] cursor-pointer items-center gap-[6px] rounded-full bg-primary px-[16px] text-[12px] font-bold text-on-primary transition-opacity hover:opacity-90"
            >
              <Plus className="h-[15px] w-[15px]" />
              <span>New playlist</span>
            </button>
          ) : null}
        </div>
      </div>
      )}

      {showFilter ? (
        <div className="relative shrink-0">
          <Search className="pointer-events-none absolute top-1/2 left-[14px] h-[14px] w-[14px] -translate-y-1/2 text-on-surface-variant" />
          <input
            type="text"
            value={filterQuery}
            onChange={(event) => setFilterQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              event.stopPropagation();
              setFilterQuery("");
            }}
            spellCheck={false}
            aria-label="Filter this page"
            placeholder="Filter by title or artist"
            className="h-[36px] w-full rounded-full bg-surface-container-high pr-[40px] pl-[38px] text-[13px] font-medium text-on-surface placeholder:text-on-surface-variant/60 focus:ring-2 focus:ring-primary focus:outline-none"
          />
          {filterQuery ? (
            <button
              type="button"
              onClick={() => setFilterQuery("")}
              aria-label="Clear filter"
              className="absolute top-1/2 right-[6px] flex h-[26px] w-[26px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
            >
              <X className="h-[14px] w-[14px]" />
            </button>
          ) : null}
        </div>
      ) : null}

      {showLibraryFilters ? (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-[10px]">
          <div className="flex flex-wrap items-center gap-[6px]">
            {(
              [
                { id: "all", label: "All" },
                { id: "playlists", label: "Playlists" },
                { id: "songs", label: "Songs" },
                { id: "albums", label: "Albums" },
                { id: "artists", label: "Artists" },
              ] as const
            ).map((chip) => {
              const isSelected = libraryFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setLibraryFilter(chip.id)}
                  aria-pressed={isSelected}
                  className={
                    isSelected
                      ? "cursor-pointer rounded-full bg-primary px-[14px] py-[6px] text-[12px] font-bold text-on-primary"
                      : "cursor-pointer rounded-full bg-surface-container-high px-[14px] py-[6px] text-[12px] font-semibold text-on-surface-variant hover:bg-secondary-container hover:text-on-secondary-container"
                  }
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-[4px] rounded-full bg-surface-container p-[3px]">
            {(
              [
                { id: "default", label: "Recent" },
                { id: "az", label: "A–Z" },
                { id: "za", label: "Z–A" },
              ] as const
            ).map((sortOption) => {
              const isSelected = librarySort === sortOption.id;
              return (
                <button
                  key={sortOption.id}
                  type="button"
                  onClick={() => setLibrarySort(sortOption.id)}
                  className={
                    isSelected
                      ? "cursor-pointer rounded-full bg-secondary-container px-[11px] py-[4px] text-[11px] font-bold text-on-secondary-container"
                      : "cursor-pointer rounded-full px-[11px] py-[4px] text-[11px] font-semibold text-on-surface-variant hover:text-on-surface"
                  }
                >
                  {sortOption.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {!isSignedIn ? (
        <div className="flex shrink-0 items-center justify-between gap-[12px] rounded-[20px] bg-tertiary-container px-[18px] py-[14px] text-on-tertiary-container">
          <div>
            <p className="text-[13px] font-bold">Google account not signed in</p>
            <p className="text-[12px] opacity-90">
              Sign in with Google to unlock personalized Home &amp; Library shelves.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSignIn}
            className="shrink-0 cursor-pointer rounded-full bg-on-tertiary-container px-[14px] py-[8px] text-[12px] font-bold text-tertiary-container"
          >
            Sign In
          </button>
        </div>
      ) : null}

      {error ? (
        <div className="flex shrink-0 items-center justify-between gap-[12px] rounded-[20px] bg-error/15 px-[18px] py-[12px] text-error">
          <p className="text-[13px] font-semibold">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="shrink-0 cursor-pointer rounded-full bg-error px-[12px] py-[6px] text-[12px] font-bold text-on-error"
          >
            Retry
          </button>
        </div>
      ) : null}

      <div className="min-h-0 flex-1 space-y-[26px] overflow-y-auto pr-[4px]">
        {filteredSections.length === 0 ? (
          activeFilter && visibleSections.length > 0 ? (
            <div className="flex h-[240px] flex-col items-center justify-center gap-[8px] rounded-[24px] bg-surface-container-low p-[24px] text-center text-on-surface-variant">
              <p className="text-[14px] font-semibold text-on-surface">No matches</p>
              <p className="max-w-[380px] text-[12px]">Nothing on this page matches the filter.</p>
            </div>
          ) : isLoading ? (
            viewMode === "grid" ? (
              <div className="grid grid-cols-2 gap-[14px] sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                {Array.from({ length: 10 }).map((_, skeletonIndex) => (
                  <div
                    key={`grid-skeleton-${skeletonIndex}`}
                    className="flex animate-pulse flex-col gap-[10px] rounded-[22px] bg-surface-container-low p-[12px]"
                  >
                    <div className="aspect-square w-full rounded-[16px] bg-surface-container-high" />
                    <div className="h-[13px] w-3/4 rounded-full bg-surface-container-high" />
                    <div className="h-[11px] w-1/2 rounded-full bg-surface-container-high" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col gap-[8px]">
                {Array.from({ length: 8 }).map((_, skeletonIndex) => (
                  <div
                    key={`list-skeleton-${skeletonIndex}`}
                    className="flex animate-pulse items-center gap-[14px] rounded-[16px] bg-surface-container-low p-[10px]"
                  >
                    <div className="h-[48px] w-[48px] shrink-0 rounded-[12px] bg-surface-container-high" />
                    <div className="flex-1 space-y-[8px]">
                      <div className="h-[13px] w-2/5 rounded-full bg-surface-container-high" />
                      <div className="h-[11px] w-1/4 rounded-full bg-surface-container-high" />
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="flex h-[240px] flex-col items-center justify-center gap-[8px] rounded-[24px] bg-surface-container-low p-[24px] text-center text-on-surface-variant">
              <p className="text-[14px] font-semibold text-on-surface">
                No items loaded yet
              </p>
              <p className="max-w-[380px] text-[12px]">
                Content loads automatically once YouTube Music is ready.
              </p>
            </div>
          )
        ) : (
          filteredSections.map((section, sectionIndex) => (
            <section key={`${section.title}-${sectionIndex}`} className="space-y-[12px]">
              <h2 className="text-[16px] font-bold tracking-tight text-on-surface">
                {section.title}
              </h2>
              {viewMode === "grid" ? (
                <div className="grid grid-cols-2 gap-[14px] sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                  {section.items.map((item, itemIndex) => {
                    const pinKey = getPinKey(item);
                    const isPinned = pinKey ? pinnedIds.includes(pinKey) : false;
                    return (
                      <div
                        key={`${item.id}-${itemIndex}`}
                        onClick={() => onSelectCard(item)}
                        onContextMenu={(event) => handleRowContextMenu(event, item)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            onSelectCard(item);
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
                            onClick={(event) => handlePlayButtonClick(event, item)}
                            aria-label={`Play ${item.title}`}
                            title={`Play ${item.title}`}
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
                <div className="flex flex-col gap-[6px]">
                  {section.items.map((item, itemIndex) => {
                    const pinKey = getPinKey(item);
                    const isPinned = pinKey ? pinnedIds.includes(pinKey) : false;
                    // Dropping relies on DOM neighbours, which a filtered list does not have
                    const canDragReorder = Boolean(
                      !activeFilter && activePlaylistId && onMovePlaylistItem && item.setVideoId
                    );
                    const showDropGuide = Boolean(
                      dragOverPlaylistTarget &&
                        item.setVideoId &&
                        dragOverPlaylistTarget.setVideoId === item.setVideoId &&
                        draggedSetVideoId &&
                        draggedSetVideoId !== item.setVideoId
                    );
                    return (
                      <div
                        key={`${item.id}-${itemIndex}`}
                        data-set-video-id={canDragReorder ? item.setVideoId ?? undefined : undefined}
                        onPointerDown={(event) => {
                          if (!canDragReorder || !item.setVideoId || event.button !== 0) return;
                          if (event.target instanceof HTMLElement && event.target.closest("button")) {
                            return;
                          }
                          playlistDragStateRef.current = {
                            startSetVideoId: item.setVideoId,
                            startY: event.clientY,
                            item,
                            active: false,
                            overSetVideoId: item.setVideoId,
                            edge: "top",
                          };
                        }}
                        onClick={() => {
                          if (suppressRowClickRef.current) return;
                          onSelectCard(item);
                        }}
                        onContextMenu={(event) => handleRowContextMenu(event, item)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            onSelectCard(item);
                          }
                        }}
                        className={`${
                          // Containment would clip the drop guide drawn outside the row
                          showDropGuide
                            ? ""
                            : "[content-visibility:auto] [contain-intrinsic-size:auto_48px]"
                        } ${
                          draggedSetVideoId === item.setVideoId
                            ? "group relative flex w-full scale-[0.99] cursor-grabbing select-none items-center gap-[14px] rounded-[16px] bg-surface-container-high p-[10px] text-left opacity-35 transition-all"
                            : "group relative flex w-full cursor-pointer select-none items-center gap-[14px] rounded-[16px] bg-surface-container-low p-[10px] text-left transition-colors hover:bg-surface-container-high"
                        }`}
                      >
                        {showDropGuide && dragOverPlaylistTarget ? (
                          <DropGuideBar position={dragOverPlaylistTarget.edge} />
                        ) : null}
                        {canDragReorder ? (
                          <GripVertical className="h-[15px] w-[15px] shrink-0 cursor-grab text-on-surface-variant/60 opacity-0 transition-opacity group-hover:opacity-100" />
                        ) : null}
                        <div className="relative h-[48px] w-[48px] shrink-0 overflow-hidden rounded-[12px] bg-surface-container-highest">
                          <ArtworkImage
                            src={item.artworkUrl}
                            alt={item.title}
                            videoId={item.videoId}
                            fallbackIconClassName="h-[20px] w-[20px] text-on-surface-variant opacity-50"
                          />
                          <button
                            type="button"
                            onClick={(event) => handlePlayButtonClick(event, item)}
                            aria-label={`Play ${item.title}`}
                            title={`Play ${item.title}`}
                            className="absolute inset-0 flex cursor-pointer items-center justify-center bg-surface-dim/55 opacity-0 transition-opacity group-hover:opacity-100"
                          >
                            <Play className="ml-[1px] h-[18px] w-[18px] fill-current text-primary" />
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
                        <div className="flex shrink-0 items-center gap-[4px]">
                          {pinKey ? (
                            <button
                              type="button"
                              onClick={(event) => handlePinClick(event, item)}
                              aria-label={isPinned ? "Unpin playlist" : "Pin playlist locally"}
                              title={isPinned ? "Unpin playlist" : "Pin playlist locally"}
                              className={
                                isPinned
                                  ? "flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-full bg-primary-container text-on-primary-container transition-opacity hover:opacity-90"
                                  : "flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant opacity-0 transition-all group-hover:opacity-100 hover:bg-surface-container-highest hover:text-on-surface"
                              }
                            >
                              <Pin className={isPinned ? "h-[14px] w-[14px] fill-current" : "h-[14px] w-[14px]"} />
                            </button>
                          ) : null}
                          {item.videoId ? (
                            <DurationOrMenuButton
                              durationText={item.durationText}
                              title={item.title}
                              onOpenMenu={(event) => {
                                const target = toSongMenuTarget(item);
                                if (!target) return;
                                const rect = event.currentTarget.getBoundingClientRect();
                                onOpenSongMenu(target, rect.right - 220, rect.bottom + 6);
                              }}
                            />
                          ) : onOpenPlaylistMenu && toPlaylistMenuTarget(item) ? (
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                const target = toPlaylistMenuTarget(item);
                                if (!target) return;
                                const rect = event.currentTarget.getBoundingClientRect();
                                onOpenPlaylistMenu(target, rect.right - 220, rect.bottom + 6);
                              }}
                              aria-label={`More actions for ${item.title}`}
                              title="More actions"
                              className="flex h-[32px] w-[32px] shrink-0 cursor-pointer items-center justify-center rounded-full text-on-surface-variant opacity-0 transition-all group-hover:opacity-100 hover:bg-surface-container-highest hover:text-on-surface"
                            >
                              <Menu className="h-[15px] w-[15px]" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={(event) => handlePlayButtonClick(event, item)}
                              aria-label={`Play ${item.title}`}
                              title={`Play ${item.title}`}
                              className="flex h-[32px] w-[32px] shrink-0 cursor-pointer items-center justify-center rounded-full text-on-surface-variant opacity-0 transition-all group-hover:opacity-100 hover:bg-surface-container-highest"
                            >
                              <Play className="ml-[1px] h-[15px] w-[15px] fill-current text-primary" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ))
        )}
      </div>
      <DragSilhouette ghost={dragGhost} />
    </div>
  );
};

export default BrowseView;
