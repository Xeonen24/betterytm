import React, { useState } from "react";
import { ArrowLeft, Pin, Play, RefreshCw } from "lucide-react";
import type { BrowseCardItem, BrowseSection } from "../types/player";
import ArtworkImage from "./ArtworkImage";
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
  onTogglePin: (item: BrowseCardItem) => void;
  onBack: () => void;
  onRefresh: () => void;
  onSelectCard: (item: BrowseCardItem) => void;
  onPlayCard: (item: BrowseCardItem) => void;
  onOpenSignIn: () => void;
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
    onTogglePin,
    onBack,
    onRefresh,
    onSelectCard,
    onPlayCard,
    onOpenSignIn,
  } = props;

  const handlePlayButtonClick = (
    event: React.MouseEvent<HTMLButtonElement>,
    item: BrowseCardItem
  ) => {
    event.stopPropagation();
    onPlayCard(item);
  };

  const [viewMode, setViewMode] = useState<ViewMode>(readSavedViewMode);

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

  return (
    <div className="flex h-full flex-col gap-[18px] overflow-hidden p-[24px]">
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
          {currentDetailPinItem && detailPinKey ? (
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
          ) : null}

          <ViewModeToggle value={viewMode} onChange={handleChangeViewMode} />

          <button
            type="button"
            onClick={onRefresh}
            className="flex h-[38px] cursor-pointer items-center gap-[8px] rounded-full bg-surface-container-high px-[16px] text-[12px] font-bold text-on-surface transition-colors hover:bg-surface-container-highest"
          >
            <RefreshCw className={isLoading ? "h-[14px] w-[14px] animate-spin" : "h-[14px] w-[14px]"} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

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
            onClick={onRefresh}
            className="shrink-0 cursor-pointer rounded-full bg-error px-[12px] py-[6px] text-[12px] font-bold text-on-error"
          >
            Retry
          </button>
        </div>
      ) : null}

      <div className="min-h-0 flex-1 space-y-[26px] overflow-y-auto pr-[4px]">
        {sections.length === 0 ? (
          isLoading ? (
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
                Click Refresh to load your YouTube Music feed.
              </p>
            </div>
          )
        ) : (
          sections.map((section, sectionIndex) => (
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
                    return (
                      <div
                        key={`${item.id}-${itemIndex}`}
                        onClick={() => onSelectCard(item)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            onSelectCard(item);
                          }
                        }}
                        className="group flex w-full cursor-pointer items-center gap-[14px] rounded-[16px] bg-surface-container-low p-[10px] text-left transition-colors hover:bg-surface-container-high"
                      >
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
                          <button
                            type="button"
                            onClick={(event) => handlePlayButtonClick(event, item)}
                            aria-label={`Play ${item.title}`}
                            title={`Play ${item.title}`}
                            className="flex h-[32px] w-[32px] shrink-0 cursor-pointer items-center justify-center rounded-full text-on-surface-variant opacity-0 transition-all group-hover:opacity-100 hover:bg-surface-container-highest"
                          >
                            <Play className="ml-[1px] h-[15px] w-[15px] fill-current text-primary" />
                          </button>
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
    </div>
  );
};

export default BrowseView;
