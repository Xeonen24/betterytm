import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  Disc3,
  ListMusic,
  Mic2,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type {
  BrowseCardItem,
  BrowseSection,
  LyricsData,
  PlayerState,
  QueueItem,
} from "../types/player";
import ArtworkImage from "./ArtworkImage";
import ExpressivePlayButton from "./ExpressivePlayButton";
import WavyProgressBar from "./WavyProgressBar";

interface NowPlayingViewProps {
  playerState: PlayerState;
  queueItems: QueueItem[];
  lyricsData: LyricsData | null;
  lyricsBrowseId: string | null;
  isLoadingLyrics: boolean;
  relatedSections: BrowseSection[];
  relatedBrowseId: string | null;
  onPlayPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSeek: (seconds: number) => void;
  onSetVolume: (volume: number) => void;
  onToggleMute: () => void;
  onToggleRepeat: () => void;
  onToggleShuffle: () => void;
  onLike: () => void;
  onDislike: () => void;
  onSelectQueueItem: (item: QueueItem) => void;
  onSelectRelatedItem: (item: BrowseCardItem) => void;
  onRequestLyrics: (browseId: string) => void;
  onRequestRelated: (browseId: string) => void;
  onOpenSignIn: () => void;
  onOpenArtist?: (artist: string, browseId: string | null) => void;
  onOpenAlbum?: (album: string, browseId: string | null) => void;
  onClosePlayer?: () => void;
}

type SidePanelTab = "queue" | "lyrics" | "related";

const NowPlayingView: React.FC<NowPlayingViewProps> = (props) => {
  const {
    playerState,
    queueItems,
    lyricsData,
    lyricsBrowseId,
    isLoadingLyrics,
    relatedSections,
    relatedBrowseId,
    onPlayPause,
    onNext,
    onPrevious,
    onSeek,
    onSetVolume,
    onToggleMute,
    onToggleRepeat,
    onToggleShuffle,
    onLike,
    onDislike,
    onSelectQueueItem,
    onSelectRelatedItem,
    onRequestLyrics,
    onRequestRelated,
    onOpenSignIn,
    onOpenArtist,
    onOpenAlbum,
    onClosePlayer,
  } = props;

  const [sideTab, setSideTab] = useState<SidePanelTab>("queue");
  const lastRequestedLyricsIdRef = useRef<string | null>(null);
  const lastRequestedRelatedIdRef = useRef<string | null>(null);
  const activeLyricLineRef = useRef<HTMLButtonElement>(null);
  const activeQueueItemRef = useRef<HTMLButtonElement>(null);
  const sidePanelScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (sideTab === "lyrics" && !lyricsData && lyricsBrowseId) {
      if (lastRequestedLyricsIdRef.current !== lyricsBrowseId) {
        lastRequestedLyricsIdRef.current = lyricsBrowseId;
        onRequestLyrics(lyricsBrowseId);
      }
    }
    if (sideTab === "related" && relatedSections.length === 0 && relatedBrowseId) {
      if (lastRequestedRelatedIdRef.current !== relatedBrowseId) {
        lastRequestedRelatedIdRef.current = relatedBrowseId;
        onRequestRelated(relatedBrowseId);
      }
    }
  }, [
    sideTab,
    lyricsData,
    lyricsBrowseId,
    relatedSections.length,
    relatedBrowseId,
    onRequestLyrics,
    onRequestRelated,
  ]);

  useEffect(() => {
    if (!lyricsBrowseId) lastRequestedLyricsIdRef.current = null;
    if (!relatedBrowseId) lastRequestedRelatedIdRef.current = null;
  }, [lyricsBrowseId, relatedBrowseId]);

  const activeSyncedIndex = useMemo(() => {
    if (!lyricsData || !lyricsData.isSynced) return -1;
    // Slight lookahead compensates for IPC/render latency so lines highlight on beat
    const currentMs = (playerState.currentTime + 0.35) * 1000;
    let activeIndex = -1;
    lyricsData.lines.forEach((line, index) => {
      if (line.startMs !== null && line.startMs <= currentMs) {
        activeIndex = index;
      }
    });
    return activeIndex;
  }, [lyricsData, playerState.currentTime]);

  useEffect(() => {
    if (sideTab !== "lyrics") {
      return;
    }
    if (sidePanelScrollRef.current) {
      sidePanelScrollRef.current.scrollTop = 0;
    }
  }, [playerState.videoId, sideTab]);

  useEffect(() => {
    if (sideTab !== "lyrics" || !lyricsData?.isSynced || activeSyncedIndex < 0) {
      return;
    }
    activeLyricLineRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }, [activeSyncedIndex, lyricsData?.isSynced, sideTab]);

  useEffect(() => {
    if (sideTab !== "queue" || queueItems.length === 0) {
      return;
    }
    activeQueueItemRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }, [playerState.videoId, queueItems.length, sideTab]);

  const handleSelectSideTab = (nextTab: SidePanelTab) => {
    setSideTab(nextTab);
    if (nextTab === "lyrics" && lyricsBrowseId) {
      onRequestLyrics(lyricsBrowseId);
    } else if (nextTab === "related" && relatedBrowseId && relatedSections.length === 0) {
      onRequestRelated(relatedBrowseId);
    }
  };

  const hasTrack = Boolean(playerState.title || playerState.videoId);
  const volumeValue = playerState.isMuted ? 0 : Math.round(playerState.volume * 100);

  return (
    <div className="grid h-full grid-cols-1 gap-[24px] overflow-hidden p-[24px] lg:grid-cols-12">
      <section className="relative flex flex-col justify-between rounded-[28px] bg-surface-container-low p-[24px] lg:col-span-7">
        <div className="flex flex-1 flex-col items-center justify-center gap-[22px]">
          <motion.div
            animate={{ scale: playerState.isPlaying ? 1 : 0.95 }}
            transition={{ type: "spring", stiffness: 420, damping: 26 }}
            className="relative flex aspect-square w-full max-w-[300px] items-center justify-center overflow-hidden rounded-[26px] bg-surface-container-high shadow-2xl"
          >
            {playerState.artworkUrl || playerState.videoId ? (
              <ArtworkImage
                src={playerState.artworkUrl}
                alt={playerState.title}
                videoId={playerState.videoId}
                fallbackIconClassName="h-[54px] w-[54px] text-on-surface-variant opacity-60"
              />
            ) : (
              <div className="flex flex-col items-center gap-[10px] text-on-surface-variant">
                <Disc3 className="h-[54px] w-[54px] opacity-60" />
                <span className="text-[13px] font-medium">No active track</span>
              </div>
            )}
          </motion.div>

          <div className="flex w-full max-w-[460px] items-start justify-between gap-[12px]">
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[22px] font-extrabold tracking-tight text-on-surface">
                {playerState.title || "Ready to Play"}
              </h1>
              {playerState.artist ? (
                onOpenArtist ? (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenArtist(playerState.artist, playerState.artistBrowseId ?? null)
                    }
                    className="mt-[2px] block max-w-full cursor-pointer truncate text-left text-[14px] font-medium text-on-surface-variant transition-colors hover:text-on-surface hover:underline"
                  >
                    {playerState.artist}
                  </button>
                ) : (
                  <p className="mt-[2px] truncate text-[14px] font-medium text-on-surface-variant">
                    {playerState.artist}
                  </p>
                )
              ) : (
                <p className="mt-[2px] truncate text-[14px] font-medium text-on-surface-variant">
                  {playerState.isSignedIn
                    ? "Pick a song in Home, Search, or Library"
                    : "Sign in or pick a song in Home, Search, or Library"}
                </p>
              )}
              {playerState.album ? (
                onOpenAlbum ? (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenAlbum(playerState.album, playerState.albumBrowseId ?? null)
                    }
                    className="mt-[2px] block max-w-full cursor-pointer truncate text-left text-[12px] text-on-surface-variant/80 transition-colors hover:text-on-surface hover:underline"
                  >
                    {playerState.releaseYear
                      ? `${playerState.album} • ${playerState.releaseYear}`
                      : playerState.album}
                  </button>
                ) : (
                  <p className="mt-[2px] truncate text-[12px] text-on-surface-variant/80">
                    {playerState.releaseYear
                      ? `${playerState.album} • ${playerState.releaseYear}`
                      : playerState.album}
                  </p>
                )
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-[6px]">
              <button
                type="button"
                onClick={onDislike}
                aria-label="Dislike"
                className={
                  playerState.likeStatus === "DISLIKE"
                    ? "flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-full bg-secondary-container text-on-secondary-container"
                    : "flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant hover:text-on-surface"
                }
              >
                <ThumbsDown className="h-[16px] w-[16px]" />
              </button>
              <button
                type="button"
                onClick={onLike}
                aria-label="Like"
                className={
                  playerState.likeStatus === "LIKE"
                    ? "flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-full bg-primary-container text-on-primary-container"
                    : "flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant hover:text-on-surface"
                }
              >
                <ThumbsUp className="h-[16px] w-[16px]" />
              </button>
            </div>
          </div>
        </div>

        <div className="mx-auto mt-[16px] flex w-full max-w-[460px] flex-col gap-[16px]">
          <WavyProgressBar
            currentTime={playerState.currentTime}
            duration={playerState.duration}
            isPlaying={playerState.isPlaying}
            onSeek={onSeek}
          />

          <div className="flex items-center justify-between gap-[10px]">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="Shuffle"
              className={
                playerState.shuffleEnabled
                  ? "flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-full bg-secondary-container text-on-secondary-container"
                  : "flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
              }
            >
              <Shuffle className="h-[18px] w-[18px]" />
            </button>

            <div className="flex items-center gap-[14px]">
              <motion.button
                type="button"
                onClick={onPrevious}
                whileTap={{ scale: 0.9 }}
                aria-label="Previous track"
                className="flex h-[46px] w-[46px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface transition-colors hover:bg-surface-container-highest"
              >
                <SkipBack className="h-[20px] w-[20px] fill-current" />
              </motion.button>

              <ExpressivePlayButton
                isPlaying={playerState.isPlaying}
                onToggle={onPlayPause}
              />

              <motion.button
                type="button"
                onClick={onNext}
                whileTap={{ scale: 0.9 }}
                aria-label="Next track"
                className="flex h-[46px] w-[46px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface transition-colors hover:bg-surface-container-highest"
              >
                <SkipForward className="h-[20px] w-[20px] fill-current" />
              </motion.button>
            </div>

            <button
              type="button"
              onClick={onToggleRepeat}
              aria-label="Repeat mode"
              className={
                playerState.repeatMode !== "NONE"
                  ? "flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-full bg-secondary-container text-on-secondary-container"
                  : "flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
              }
            >
              {playerState.repeatMode === "ONE" ? (
                <Repeat1 className="h-[18px] w-[18px]" />
              ) : (
                <Repeat className="h-[18px] w-[18px]" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-[10px] rounded-full bg-surface-container px-[14px] py-[8px]">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={playerState.isMuted ? "Unmute" : "Mute"}
              className="cursor-pointer text-on-surface-variant hover:text-on-surface"
            >
              {playerState.isMuted || volumeValue === 0 ? (
                <VolumeX className="h-[17px] w-[17px]" />
              ) : (
                <Volume2 className="h-[17px] w-[17px]" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={volumeValue}
              aria-label="Volume"
              onChange={(event) => onSetVolume(Number(event.target.value) / 100)}
              className="h-[4px] w-full cursor-pointer accent-primary"
            />
            <span className="w-[34px] text-right text-[11px] font-semibold tabular-nums text-on-surface-variant">
              {volumeValue}%
            </span>
          </div>

          {!hasTrack && !playerState.isSignedIn ? (
            <button
              type="button"
              onClick={onOpenSignIn}
              className="mx-auto cursor-pointer rounded-full bg-tertiary-container px-[16px] py-[8px] text-[12px] font-semibold text-on-tertiary-container hover:opacity-90"
            >
              Sign In to YouTube Music
            </button>
          ) : null}
        </div>
      </section>

      <section className="flex min-h-0 flex-col overflow-hidden rounded-[28px] bg-surface-container-low p-[18px] lg:col-span-5">
        <div className="mb-[14px] flex shrink-0 items-center gap-[10px]">
          <div className="flex min-w-0 flex-1 gap-[4px] rounded-full bg-surface-container p-[4px]">
            <button
              type="button"
              onClick={() => handleSelectSideTab("queue")}
              className={
                sideTab === "queue"
                  ? "flex flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-full bg-secondary-container px-[8px] py-[8px] text-[12px] font-bold text-on-secondary-container"
                  : "flex flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-full px-[8px] py-[8px] text-[12px] font-medium text-on-surface-variant hover:text-on-surface"
              }
            >
              <ListMusic className="h-[14px] w-[14px] shrink-0" />
              <span className="truncate">Up Next ({queueItems.length})</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectSideTab("lyrics")}
              className={
                sideTab === "lyrics"
                  ? "flex flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-full bg-secondary-container px-[8px] py-[8px] text-[12px] font-bold text-on-secondary-container"
                  : "flex flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-full px-[8px] py-[8px] text-[12px] font-medium text-on-surface-variant hover:text-on-surface"
              }
            >
              <Mic2 className="h-[14px] w-[14px] shrink-0" />
              <span className="truncate">Lyrics</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectSideTab("related")}
              className={
                sideTab === "related"
                  ? "flex flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-full bg-secondary-container px-[8px] py-[8px] text-[12px] font-bold text-on-secondary-container"
                  : "flex flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-full px-[8px] py-[8px] text-[12px] font-medium text-on-surface-variant hover:text-on-surface"
              }
            >
              <Sparkles className="h-[14px] w-[14px] shrink-0" />
              <span className="truncate">Related</span>
            </button>
          </div>

          {onClosePlayer ? (
            <button
              type="button"
              onClick={onClosePlayer}
              aria-label="Close player"
              title="Close player"
              className="flex h-[40px] w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
            >
              <X className="h-[17px] w-[17px]" />
            </button>
          ) : null}
        </div>

        <div ref={sidePanelScrollRef} className="min-h-0 flex-1 overflow-y-auto pr-[4px]">
          {sideTab === "queue" ? (
            queueItems.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-[8px] p-[24px] text-center text-on-surface-variant">
                <ListMusic className="h-[28px] w-[28px] opacity-60" />
                <p className="text-[13px] font-medium">Queue is empty</p>
                <p className="text-[12px] opacity-80">
                  Play a song from Search, Home, or Library to populate Up Next.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-[6px]">
                {queueItems.map((item, queueIndex) => {
                  const isCurrent = playerState.videoId
                    ? item.videoId === playerState.videoId
                    : item.selected;
                  const showAutomixDivider =
                    Boolean(item.isAutomix) &&
                    queueIndex > 0 &&
                    !queueItems[queueIndex - 1].isAutomix;
                  return (
                    <React.Fragment key={`${item.videoId}-${item.index}`}>
                      {showAutomixDivider ? (
                        <div className="flex items-center gap-[10px] px-[10px] pt-[12px] pb-[6px]">
                          <span className="h-[1px] flex-1 bg-outline-variant/60" />
                          <span className="shrink-0 text-[11px] font-bold tracking-[0.06em] text-on-surface-variant uppercase">
                            Auto-play
                          </span>
                          <span className="h-[1px] flex-1 bg-outline-variant/60" />
                        </div>
                      ) : null}
                      <button
                        ref={isCurrent ? activeQueueItemRef : undefined}
                        type="button"
                        onClick={() => onSelectQueueItem(item)}
                        className={
                          isCurrent
                            ? "flex w-full cursor-pointer items-center gap-[12px] rounded-[16px] bg-primary-container/70 p-[10px] text-left transition-colors"
                            : "flex w-full cursor-pointer items-center gap-[12px] rounded-[16px] p-[10px] text-left transition-colors hover:bg-surface-container-high"
                        }
                      >
                        <div className="h-[44px] w-[44px] shrink-0 overflow-hidden rounded-[12px] bg-surface-container-highest">
                          <ArtworkImage
                            src={item.artworkUrl}
                            alt={item.title}
                            videoId={item.videoId}
                            fallbackIconClassName="h-[18px] w-[18px] text-on-surface-variant opacity-50"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] font-bold text-on-surface">
                            {item.title}
                          </div>
                          <div className="truncate text-[12px] text-on-surface-variant">
                            {item.artist}
                          </div>
                        </div>
                        {item.durationText ? (
                          <span className="shrink-0 text-[11px] font-medium tabular-nums text-on-surface-variant">
                            {item.durationText}
                          </span>
                        ) : null}
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>
            )
          ) : sideTab === "lyrics" ? (
            lyricsData ? (
              <div className="flex flex-col gap-[10px] p-[8px]">
                {lyricsData.lines.map((line, lineIndex) => {
                  const isActive = lyricsData.isSynced && lineIndex === activeSyncedIndex;
                  const isPast =
                    lyricsData.isSynced && activeSyncedIndex >= 0 && lineIndex < activeSyncedIndex;
                  if (lyricsData.isSynced && line.startMs !== null) {
                    return (
                      <button
                        key={`${lineIndex}-${line.text.slice(0, 12)}`}
                        ref={isActive ? activeLyricLineRef : undefined}
                        type="button"
                        onClick={() => onSeek((line.startMs ?? 0) / 1000)}
                        className={
                          isActive
                            ? "cursor-pointer rounded-[12px] px-[8px] py-[4px] text-left text-[19px] leading-[1.45] font-extrabold text-primary transition-all"
                            : isPast
                              ? "cursor-pointer rounded-[12px] px-[8px] py-[4px] text-left text-[15px] leading-[1.5] font-semibold text-on-surface-variant/50 transition-all hover:text-on-surface"
                              : "cursor-pointer rounded-[12px] px-[8px] py-[4px] text-left text-[15px] leading-[1.5] font-semibold text-on-surface-variant/85 transition-all hover:text-on-surface"
                        }
                      >
                        {line.text}
                      </button>
                    );
                  }
                  return (
                    <p
                      key={`${lineIndex}-${line.text.slice(0, 12)}`}
                      className="text-[14px] leading-[1.6] font-medium text-on-surface"
                    >
                      {line.text}
                    </p>
                  );
                })}
                <p className="mt-[10px] text-[11px] font-medium text-on-surface-variant/70">
                  {lyricsData.source}
                </p>
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-[10px] p-[24px] text-center text-on-surface-variant">
                <Mic2 className="h-[28px] w-[28px] opacity-60" />
                <p className="text-[13px] font-medium">
                  {isLoadingLyrics
                    ? "Loading synced lyrics..."
                    : lyricsBrowseId
                      ? "No synced lyrics found — try YouTube Music lyrics"
                      : "Lyrics unavailable for this track"}
                </p>
                {lyricsBrowseId ? (
                  <button
                    type="button"
                    onClick={() => onRequestLyrics(lyricsBrowseId)}
                    className="cursor-pointer rounded-full bg-surface-container-high px-[14px] py-[6px] text-[12px] font-semibold text-on-surface"
                  >
                    Fetch Lyrics
                  </button>
                ) : null}
              </div>
            )
          ) : relatedSections.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-[10px] p-[24px] text-center text-on-surface-variant">
              <Sparkles className="h-[28px] w-[28px] opacity-60" />
              <p className="text-[13px] font-medium">
                {relatedBrowseId ? "Loading related tracks..." : "No related items available"}
              </p>
              {relatedBrowseId ? (
                <button
                  type="button"
                  onClick={() => onRequestRelated(relatedBrowseId)}
                  className="cursor-pointer rounded-full bg-surface-container-high px-[14px] py-[6px] text-[12px] font-semibold text-on-surface"
                >
                  Load Related
                </button>
              ) : null}
            </div>
          ) : (
            <div className="flex flex-col gap-[20px] p-[4px]">
              {relatedSections.map((section, sectionIndex) => (
                <div key={`${section.title}-${sectionIndex}`} className="space-y-[10px]">
                  <h3 className="text-[14px] font-extrabold text-on-surface">{section.title}</h3>
                  <div className="flex flex-col gap-[6px]">
                    {section.items.map((item, itemIndex) => (
                      <button
                        key={`${item.id}-${itemIndex}`}
                        type="button"
                        onClick={() => onSelectRelatedItem(item)}
                        className="group flex w-full cursor-pointer items-center gap-[12px] rounded-[14px] p-[8px] text-left transition-colors hover:bg-surface-container-high"
                      >
                        <div className="relative h-[44px] w-[44px] shrink-0 overflow-hidden rounded-[10px] bg-surface-container-highest">
                          <ArtworkImage
                            src={item.artworkUrl}
                            alt={item.title}
                            videoId={item.videoId}
                            fallbackIconClassName="h-[18px] w-[18px] text-on-surface-variant opacity-50"
                          />
                          <div className="absolute inset-0 flex items-center justify-center bg-surface-dim/55 opacity-0 transition-opacity group-hover:opacity-100">
                            <Play className="ml-[1px] h-[16px] w-[16px] fill-current text-primary" />
                          </div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] font-bold text-on-surface">
                            {item.title}
                          </div>
                          <div className="truncate text-[12px] text-on-surface-variant">
                            {item.subtitle}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default NowPlayingView;
