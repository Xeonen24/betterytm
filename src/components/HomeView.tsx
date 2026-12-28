import React, { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, Loader2, Music2, Pin, Play, UserRound } from "lucide-react";
import type { BrowseCardItem, BrowseChip, BrowseSection } from "../types/player";
import ArtworkImage from "./ArtworkImage";
import DurationOrMenuButton from "./DurationOrMenuButton";
import type { PlaylistMenuTarget } from "./PlaylistContextMenu";
import type { SongMenuTarget } from "./SongContextMenu";

interface HomeViewProps {
  sections: BrowseSection[];
  chips: BrowseChip[];
  activeChipParams: string | null;
  engineReady: boolean;
  isSignedIn: boolean;
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  error: string | null;
  pinnedIds: string[];
  onSelectChip: (chip: BrowseChip) => void;
  onRetry: () => void;
  onLoadMore: () => void;
  onSelectCard: (item: BrowseCardItem) => void;
  onPlayCard: (item: BrowseCardItem) => void;
  onOpenSongMenu: (target: SongMenuTarget, anchorX: number, anchorY: number) => void;
  onOpenPlaylistMenu?: (target: PlaylistMenuTarget, anchorX: number, anchorY: number) => void;
  onOpenMore: (section: BrowseSection) => void;
  onTogglePin: (item: BrowseCardItem) => void;
  onOpenSignIn: () => void;
}

interface HomeShelfProps {
  section: BrowseSection;
  pinnedIds: string[];
  onSelectCard: (item: BrowseCardItem) => void;
  onPlayCard: (item: BrowseCardItem) => void;
  onOpenSongMenu: (target: SongMenuTarget, anchorX: number, anchorY: number) => void;
  onOpenPlaylistMenu?: (target: PlaylistMenuTarget, anchorX: number, anchorY: number) => void;
  onOpenMore: (section: BrowseSection) => void;
  onTogglePin: (item: BrowseCardItem) => void;
}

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

function chunkItems(items: BrowseCardItem[], chunkSize: number): BrowseCardItem[][] {
  const columns: BrowseCardItem[][] = [];
  for (let index = 0; index < items.length; index += chunkSize) {
    columns.push(items.slice(index, index + chunkSize));
  }
  return columns;
}

const HomeShelf: React.FC<HomeShelfProps> = (props) => {
  const { section, pinnedIds, onSelectCard, onPlayCard, onOpenSongMenu, onOpenPlaylistMenu, onOpenMore, onTogglePin } = props;
  const scrollerRef = useRef<HTMLDivElement>(null);

  const handleContextMenu = (
    event: React.MouseEvent<HTMLElement>,
    item: BrowseCardItem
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
        sourceItem: item,
      },
      event.clientX,
      event.clientY
    );
  };

  const handleScroll = (direction: -1 | 1) => {
    const container = scrollerRef.current;
    if (!container) return;
    const distance = Math.max(320, container.clientWidth * 0.78);
    container.scrollBy({ left: direction * distance, behavior: "smooth" });
  };

  const handlePinClick = (
    event: React.MouseEvent<HTMLButtonElement>,
    item: BrowseCardItem
  ) => {
    event.stopPropagation();
    onTogglePin(item);
  };

  const isRowsLayout = section.layout === "rows";
  const hasMoreAction = Boolean(
    section.moreBrowseId || section.playAllVideoId || section.playAllPlaylistId
  );
  const columns = isRowsLayout ? chunkItems(section.items, 4) : [];

  return (
    <section className="space-y-[14px]">
      <div className="flex items-end justify-between gap-[12px]">
        <button
          type="button"
          onClick={() => onOpenMore(section)}
          className="group/heading flex min-w-0 cursor-pointer items-center gap-[12px] text-left focus:outline-none"
        >
          {section.avatarUrl ? (
            <div className="h-[40px] w-[40px] shrink-0 overflow-hidden rounded-full bg-surface-container-highest ring-2 ring-surface-container-high transition-all group-hover/heading:ring-primary/60">
              <ArtworkImage
                src={section.avatarUrl}
                alt={section.title}
                fallbackIconClassName="h-[18px] w-[18px] text-on-surface-variant opacity-50"
              />
            </div>
          ) : null}
          <div className="min-w-0">
            {section.strapline ? (
              <p className="truncate text-[11px] font-semibold tracking-[0.06em] text-on-surface-variant uppercase">
                {section.strapline}
              </p>
            ) : null}
            <div className="flex items-center gap-[4px]">
              <h2 className="truncate text-[24px] leading-[1.15] font-extrabold tracking-tight text-on-surface transition-colors group-hover/heading:text-primary">
                {section.title}
              </h2>
              <ChevronRight className="h-[20px] w-[20px] shrink-0 text-on-surface-variant opacity-0 transition-all group-hover/heading:translate-x-[2px] group-hover/heading:text-primary group-hover/heading:opacity-100" />
            </div>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-[8px]">
          {hasMoreAction ? (
            <button
              type="button"
              onClick={() => onOpenMore(section)}
              className="flex h-[34px] cursor-pointer items-center rounded-full bg-secondary-container px-[16px] text-[12px] font-bold text-on-secondary-container transition-colors hover:bg-primary hover:text-on-primary"
            >
              {section.moreLabel || (section.playAllPlaylistId || section.playAllVideoId ? "Play all" : "More")}
            </button>
          ) : null}
          <div className="flex items-center gap-[6px]">
            <button
              type="button"
              onClick={() => handleScroll(-1)}
              aria-label={`Scroll ${section.title} left`}
              className="flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface transition-colors hover:bg-secondary-container hover:text-on-secondary-container"
            >
              <ChevronLeft className="h-[16px] w-[16px]" />
            </button>
            <button
              type="button"
              onClick={() => handleScroll(1)}
              aria-label={`Scroll ${section.title} right`}
              className="flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface transition-colors hover:bg-secondary-container hover:text-on-secondary-container"
            >
              <ChevronRight className="h-[16px] w-[16px]" />
            </button>
          </div>
        </div>
      </div>

      {isRowsLayout ? (
        <div
          ref={scrollerRef}
          className="flex snap-x snap-mandatory gap-[18px] overflow-x-auto pb-[6px]"
        >
          {columns.map((column, columnIndex) => (
            <div
              key={`${section.title}-col-${columnIndex}`}
              className="flex w-[332px] shrink-0 snap-start flex-col gap-[6px] sm:w-[356px]"
            >
              {column.map((item, rowIndex) => {
                const pinKey = getPinKey(item);
                const isPinned = pinKey ? pinnedIds.includes(pinKey) : false;
                return (
                  <div
                    key={`${item.id}-${columnIndex}-${rowIndex}`}
                    onClick={() => onSelectCard(item)}
                    onContextMenu={(event) => handleContextMenu(event, item)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        onSelectCard(item);
                      }
                    }}
                    className="group flex cursor-pointer items-center gap-[12px] rounded-[12px] p-[6px] text-left transition-colors hover:bg-surface-container-high/80"
                  >
                    <div className="relative h-[48px] w-[48px] shrink-0 overflow-hidden rounded-[8px] bg-surface-container-highest">
                      <ArtworkImage
                        src={item.artworkUrl}
                        alt={item.title}
                        videoId={item.videoId}
                        fallbackIconClassName="h-[18px] w-[18px] text-on-surface-variant opacity-50"
                      />
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onPlayCard(item);
                        }}
                        aria-label={`Play ${item.title}`}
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

                    <div className="flex shrink-0 items-center gap-[6px]">
                      {pinKey ? (
                        <button
                          type="button"
                          onClick={(event) => handlePinClick(event, item)}
                          aria-label={isPinned ? "Unpin playlist" : "Pin playlist locally"}
                          title={isPinned ? "Unpin playlist" : "Pin playlist locally"}
                          className={
                            isPinned
                              ? "flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-full bg-primary-container text-on-primary-container"
                              : "flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant opacity-0 transition-all group-hover:opacity-100 hover:bg-surface-container-highest hover:text-on-surface"
                          }
                        >
                          <Pin className={isPinned ? "h-[13px] w-[13px] fill-current" : "h-[13px] w-[13px]"} />
                        </button>
                      ) : null}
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
                        <span className="text-[12px] font-medium tabular-nums text-on-surface-variant">
                          {item.durationText}
                        </span>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      ) : (
        <div
          ref={scrollerRef}
          className="flex snap-x snap-mandatory gap-[16px] overflow-x-auto pb-[6px]"
        >
          {section.items.map((item, itemIndex) => {
            const pinKey = getPinKey(item);
            const isPinned = pinKey ? pinnedIds.includes(pinKey) : false;
            return (
              <div
                key={`${item.id}-${itemIndex}`}
                onClick={() => onSelectCard(item)}
                onContextMenu={(event) => handleContextMenu(event, item)}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    onSelectCard(item);
                  }
                }}
                className="group flex w-[176px] shrink-0 snap-start cursor-pointer flex-col gap-[10px] rounded-[18px] p-[6px] text-left transition-colors hover:bg-surface-container-low sm:w-[192px]"
              >
                <div className="relative aspect-square w-full overflow-hidden rounded-[12px] bg-surface-container-highest">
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
                          ? "absolute top-[8px] right-[8px] flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-full bg-primary text-on-primary shadow-md"
                          : "absolute top-[8px] right-[8px] flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-full bg-surface-dim/80 text-on-surface opacity-0 shadow-md transition-all group-hover:opacity-100 hover:bg-surface-container-highest"
                      }
                    >
                      <Pin className={isPinned ? "h-[13px] w-[13px] fill-current" : "h-[13px] w-[13px]"} />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onPlayCard(item);
                    }}
                    aria-label={`Play ${item.title}`}
                    title={`Play ${item.title}`}
                    className="absolute right-[10px] bottom-[10px] flex h-[40px] w-[40px] translate-y-[4px] cursor-pointer items-center justify-center rounded-full bg-primary text-on-primary opacity-0 shadow-lg transition-all group-hover:translate-y-0 group-hover:opacity-100 hover:scale-105"
                  >
                    <Play className="ml-[2px] h-[17px] w-[17px] fill-current" />
                  </button>
                </div>
                <div className="min-w-0 px-[2px]">
                  <div className="line-clamp-2 text-[14px] leading-[1.3] font-bold text-on-surface">
                    {item.title}
                  </div>
                  {item.subtitle ? (
                    <div className="mt-[3px] line-clamp-2 text-[12px] leading-[1.35] text-on-surface-variant">
                      {item.subtitle}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

const HomeView: React.FC<HomeViewProps> = (props) => {
  const {
    sections,
    chips,
    activeChipParams,
    engineReady,
    isSignedIn,
    isLoading,
    isLoadingMore,
    hasMore,
    error,
    pinnedIds,
    onSelectChip,
    onRetry,
    onLoadMore,
    onSelectCard,
    onPlayCard,
    onOpenSongMenu,
    onOpenPlaylistMenu,
    onOpenMore,
    onTogglePin,
    onOpenSignIn,
  } = props;

  const scrollRootRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    const root = scrollRootRef.current;
    if (!sentinel || !root || !hasMore || isLoading || isLoadingMore) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          onLoadMore();
        }
      },
      { root, rootMargin: "240px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, isLoading, isLoadingMore, onLoadMore]);

  const showLoadingSkeleton = sections.length === 0 && !error && (isLoading || !engineReady);
  const chipSkeletonWidths = [64, 88, 76, 98, 72, 86, 70];

  return (
    <div
      ref={scrollRootRef}
      className="flex h-full flex-col gap-[24px] overflow-y-auto px-[28px] py-[22px]"
    >
      {chips.length > 0 ? (
        <div className="flex shrink-0 items-center gap-[8px] overflow-x-auto pb-[2px]">
          {chips.map((chip, chipIndex) => {
            const isSelected =
              chip.isSelected ||
              (activeChipParams !== null && chip.params === activeChipParams);
            return (
              <button
                key={`${chip.label}-${chipIndex}`}
                type="button"
                onClick={() => onSelectChip(chip)}
                aria-pressed={isSelected}
                className={
                  isSelected
                    ? "shrink-0 cursor-pointer rounded-full bg-primary px-[16px] py-[7px] text-[13px] font-bold text-on-primary transition-opacity hover:opacity-90"
                    : "shrink-0 cursor-pointer rounded-full bg-surface-container-high px-[16px] py-[7px] text-[13px] font-semibold text-on-surface transition-colors hover:bg-secondary-container hover:text-on-secondary-container"
                }
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      ) : null}

      {engineReady && !isSignedIn ? (
        <div className="flex shrink-0 items-center justify-between gap-[14px] rounded-[18px] border border-outline-variant/40 bg-surface-container-low px-[16px] py-[12px]">
          <div className="flex min-w-0 items-center gap-[12px]">
            <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-surface-container-high text-primary">
              <UserRound className="h-[16px] w-[16px]" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold text-on-surface">
                Sign in to personalize Home
              </p>
              <p className="truncate text-[12px] text-on-surface-variant">
                Unlock your mixes, recaps, and listening history with Google.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSignIn}
            className="shrink-0 cursor-pointer rounded-full bg-primary px-[16px] py-[7px] text-[12px] font-bold text-on-primary transition-opacity hover:opacity-90"
          >
            Sign In
          </button>
        </div>
      ) : null}

      {error ? (
        <div className="flex shrink-0 items-center justify-between gap-[12px] rounded-[18px] border border-error/25 bg-error/10 px-[18px] py-[12px] text-error">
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

      {sections.length === 0 ? (
        showLoadingSkeleton ? (
          <div className="flex flex-col gap-[28px]">
            <div className="flex flex-col gap-[16px]">
              <div className="flex items-center gap-[10px] text-on-surface-variant">
                <Loader2 className="h-[15px] w-[15px] animate-spin text-primary" />
                <span className="text-[13px] font-medium">
                  {engineReady
                    ? "Loading your Home feed..."
                    : "Connecting to YouTube Music..."}
                </span>
              </div>

              <div className="flex items-center gap-[8px] overflow-hidden">
                {chipSkeletonWidths.map((width, chipIndex) => (
                  <div
                    key={`chip-skeleton-${chipIndex}`}
                    className="h-[34px] shrink-0 animate-pulse rounded-full bg-surface-container-high/80"
                    style={{ width: `${width}px` }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-[14px]">
              <div className="flex items-center justify-between">
                <div className="h-[24px] w-[180px] animate-pulse rounded-full bg-surface-container-high" />
                <div className="flex gap-[6px]">
                  <div className="h-[32px] w-[32px] animate-pulse rounded-full bg-surface-container-high/70" />
                  <div className="h-[32px] w-[32px] animate-pulse rounded-full bg-surface-container-high/70" />
                </div>
              </div>
              <div className="flex gap-[16px] overflow-hidden">
                {Array.from({ length: 6 }).map((_, cardIndex) => (
                  <div
                    key={`home-card-top-${cardIndex}`}
                    className="flex w-[176px] shrink-0 animate-pulse flex-col gap-[10px] sm:w-[192px]"
                  >
                    <div className="aspect-square w-full rounded-[12px] bg-surface-container-high/85" />
                    <div className="h-[13px] w-4/5 rounded-full bg-surface-container-high/80" />
                    <div className="h-[11px] w-3/5 rounded-full bg-surface-container-high/55" />
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-[14px]">
              <div className="h-[24px] w-[150px] animate-pulse rounded-full bg-surface-container-high" />
              <div className="flex gap-[18px] overflow-hidden">
                {Array.from({ length: 3 }).map((_, columnIndex) => (
                  <div
                    key={`home-row-col-${columnIndex}`}
                    className="flex w-[332px] shrink-0 flex-col gap-[8px] sm:w-[356px]"
                  >
                    {Array.from({ length: 4 }).map((_, rowIndex) => (
                      <div
                        key={`home-row-item-${columnIndex}-${rowIndex}`}
                        className="flex animate-pulse items-center gap-[12px] rounded-[12px] p-[6px]"
                      >
                        <div className="h-[48px] w-[48px] shrink-0 rounded-[8px] bg-surface-container-high/85" />
                        <div className="flex min-w-0 flex-1 flex-col gap-[7px]">
                          <div className="h-[12px] w-3/4 rounded-full bg-surface-container-high/80" />
                          <div className="h-[10px] w-1/2 rounded-full bg-surface-container-high/55" />
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-[14px]">
              <div className="h-[24px] w-[210px] animate-pulse rounded-full bg-surface-container-high" />
              <div className="flex gap-[16px] overflow-hidden">
                {Array.from({ length: 6 }).map((_, cardIndex) => (
                  <div
                    key={`home-card-bottom-${cardIndex}`}
                    className="flex w-[176px] shrink-0 animate-pulse flex-col gap-[10px] sm:w-[192px]"
                  >
                    <div className="aspect-square w-full rounded-[12px] bg-surface-container-high/85" />
                    <div className="h-[13px] w-2/3 rounded-full bg-surface-container-high/80" />
                    <div className="h-[11px] w-1/2 rounded-full bg-surface-container-high/55" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex min-h-[300px] flex-col items-center justify-center gap-[14px] rounded-[24px] border border-outline-variant/40 bg-surface-container-low p-[32px] text-center">
            <div className="flex h-[48px] w-[48px] items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant">
              <Music2 className="h-[22px] w-[22px]" />
            </div>
            <div className="space-y-[4px]">
              <p className="text-[15px] font-semibold text-on-surface">
                Home feed didn&apos;t load
              </p>
              <p className="max-w-[360px] text-[12px] text-on-surface-variant">
                Try reloading your YouTube Music feed, or sign in for personalized shelves.
              </p>
            </div>
            <button
              type="button"
              onClick={onRetry}
              className="cursor-pointer rounded-full bg-surface-container-high px-[18px] py-[8px] text-[12px] font-semibold text-on-surface transition-colors hover:bg-surface-container-highest"
            >
              Retry
            </button>
          </div>
        )
      ) : (
        <div className="flex flex-col gap-[36px] pb-[16px]">
          {sections.map((section, sectionIndex) => (
            <HomeShelf
              key={`${section.title}-${sectionIndex}`}
              section={section}
              pinnedIds={pinnedIds}
              onSelectCard={onSelectCard}
              onPlayCard={onPlayCard}
              onOpenSongMenu={onOpenSongMenu}
              onOpenPlaylistMenu={onOpenPlaylistMenu}
              onOpenMore={onOpenMore}
              onTogglePin={onTogglePin}
            />
          ))}

          {hasMore ? (
            <div ref={sentinelRef} className="flex items-center justify-center py-[12px]">
              <button
                type="button"
                onClick={onLoadMore}
                disabled={isLoadingMore}
                className="cursor-pointer rounded-full bg-surface-container-high px-[18px] py-[8px] text-[12px] font-semibold text-on-surface transition-colors hover:bg-surface-container-highest disabled:opacity-60"
              >
                {isLoadingMore ? "Loading more shelves..." : "Load more"}
              </button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};

export default HomeView;
