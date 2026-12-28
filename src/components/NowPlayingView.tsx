import React, { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  Disc3,
  GripVertical,
  ListMusic,
  Menu,
  Mic2,
  Play,
  PictureInPicture2,
  Repeat,
  Repeat1,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { usePlaybackSelector, usePlaybackTime } from "../services/playbackClock";
import type {
  BrowseCardItem,
  BrowseSection,
  LyricsData,
  PlayerState,
  QueueItem,
} from "../types/player";
import ArtworkImage from "./ArtworkImage";
import AudioVisualizer from "./AudioVisualizer";
import DragSilhouette, { DropGuideBar, type DragGhostInfo } from "./DragSilhouette";
import DurationOrMenuButton from "./DurationOrMenuButton";
import ExpressivePlayButton from "./ExpressivePlayButton";
import PlaybackSpeedPopover from "./PlaybackSpeedPopover";
import SleepTimerButton, { type SleepTimerOption } from "./SleepTimerPopover";
import type { SongMenuTarget } from "./SongContextMenu";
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
  onReorderQueue?: (fromIndex: number, toIndex: number) => void;
  onDismissQueue?: () => void;
  onToggleAutoplay?: () => void;
  sleepTimerLabel?: string | null;
  onSelectSleepTimer?: (option: SleepTimerOption) => void;
  onSelectPlaybackRate: (rate: number) => void;
  onOpenAudioFx?: () => void;
  isAudioFxActive?: boolean;
  onOpenLyricCard?: (activeIndex: number) => void;
  lyricsOverlayVisible?: boolean;
  lyricsOverlayClickThrough?: boolean;
  onToggleLyricsOverlay?: () => void;
  onToggleLyricsOverlayLock?: () => void;
  onSelectRelatedItem: (item: BrowseCardItem) => void;
  onRequestLyrics: (browseId: string) => void;
  onRequestRelated: (browseId: string) => void;
  onOpenSignIn: () => void;
  onOpenArtist?: (artist: string, browseId: string | null) => void;
  onOpenAlbum?: (album: string, browseId: string | null) => void;
  onOpenSongMenu?: (target: SongMenuTarget, anchorX: number, anchorY: number) => void;
  onClosePlayer?: () => void;
}

type SidePanelTab = "queue" | "lyrics" | "related";

interface PlaybackProgressProps {
  duration: number;
  isPlaying: boolean;
  trackKey: string;
  onSeek: (seconds: number) => void;
}

function findActiveLyricIndex(lyricsData: LyricsData | null, currentTime: number): number {
  if (!lyricsData || !lyricsData.isSynced) return -1;
  // Slight lookahead compensates for IPC/render latency so lines highlight on beat
  const currentMs = (currentTime + 0.35) * 1000;
  let activeIndex = -1;
  lyricsData.lines.forEach((line, index) => {
    if (line.startMs !== null && line.startMs <= currentMs) {
      activeIndex = index;
    }
  });
  return activeIndex;
}

const PlaybackProgress: React.FC<PlaybackProgressProps> = (props) => {
  const { duration, isPlaying, trackKey, onSeek } = props;
  const currentTime = usePlaybackTime();

  return (
    <WavyProgressBar
      currentTime={currentTime}
      duration={duration}
      isPlaying={isPlaying}
      trackKey={trackKey}
      onSeek={onSeek}
    />
  );
};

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
    onReorderQueue,
    onDismissQueue,
    onToggleAutoplay,
    sleepTimerLabel,
    onSelectSleepTimer,
    onSelectPlaybackRate,
    onOpenAudioFx,
    isAudioFxActive,
    onOpenLyricCard,
    lyricsOverlayVisible,
    lyricsOverlayClickThrough,
    onToggleLyricsOverlay,
    onToggleLyricsOverlayLock,
    onSelectRelatedItem,
    onRequestLyrics,
    onRequestRelated,
    onOpenSignIn,
    onOpenArtist,
    onOpenAlbum,
    onOpenSongMenu,
    onClosePlayer,
  } = props;

  const [sideTab, setSideTab] = useState<SidePanelTab>("queue");
  const [dragQueueIndex, setDragQueueIndex] = useState<number | null>(null);
  const [dragOverQueueTarget, setDragOverQueueTarget] = useState<{
    index: number;
    edge: "top" | "bottom";
  } | null>(null);
  const [dragGhost, setDragGhost] = useState<DragGhostInfo | null>(null);
  const queueDragStateRef = useRef<{
    startIndex: number;
    startY: number;
    item: QueueItem;
    active: boolean;
    overIndex: number | null;
    edge: "top" | "bottom";
  } | null>(null);
  const suppressQueueClickRef = useRef<boolean>(false);

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const dragState = queueDragStateRef.current;
      if (!dragState) return;
      if (!dragState.active) {
        if (Math.abs(event.clientY - dragState.startY) < 6) {
          return;
        }
        dragState.active = true;
        setDragQueueIndex(dragState.startIndex);
        document.body.style.cursor = "grabbing";
      }
      setDragGhost({
        title: dragState.item.title,
        subtitle: dragState.item.artist,
        artworkUrl: dragState.item.artworkUrl,
        videoId: dragState.item.videoId,
        clientX: event.clientX,
        clientY: event.clientY,
      });
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      const row = hit?.closest("[data-queue-index]") as HTMLElement | null;
      if (!row) return;
      const parsedIndex = Number(row.dataset.queueIndex);
      if (Number.isInteger(parsedIndex) && parsedIndex >= 0) {
        const rect = row.getBoundingClientRect();
        const edge: "top" | "bottom" =
          event.clientY < rect.top + rect.height / 2 ? "top" : "bottom";
        dragState.overIndex = parsedIndex;
        dragState.edge = edge;
        setDragOverQueueTarget({ index: parsedIndex, edge });
      }
    };

    const handlePointerUp = () => {
      const dragState = queueDragStateRef.current;
      if (!dragState) return;
      queueDragStateRef.current = null;
      document.body.style.cursor = "";
      if (dragState.active) {
        suppressQueueClickRef.current = true;
        if (onReorderQueue && dragState.overIndex !== null) {
          let targetIndex = dragState.overIndex + (dragState.edge === "bottom" ? 1 : 0);
          if (dragState.startIndex < targetIndex) {
            targetIndex -= 1;
          }
          if (targetIndex !== dragState.startIndex) {
            onReorderQueue(dragState.startIndex, targetIndex);
          }
        }
        window.setTimeout(() => {
          suppressQueueClickRef.current = false;
        }, 0);
      }
      setDragQueueIndex(null);
      setDragOverQueueTarget(null);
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
  }, [onReorderQueue]);
  const lastRequestedLyricsIdRef = useRef<string | null>(null);
  const lastRequestedRelatedIdRef = useRef<string | null>(null);
  const activeLyricLineRef = useRef<HTMLButtonElement>(null);
  const activeQueueItemRef = useRef<HTMLDivElement>(null);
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

  const activeSyncedIndex = usePlaybackSelector<number>((currentTime) =>
    findActiveLyricIndex(lyricsData, currentTime)
  );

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
    // Defer slightly so queue auto-scroll never competes with the player slide-up animation
    const timerId = window.setTimeout(() => {
      activeQueueItemRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 240);
    return () => window.clearTimeout(timerId);
  }, [playerState.videoId, queueItems.length, sideTab]);

  const handleSelectSideTab = (nextTab: SidePanelTab) => {
    setSideTab(nextTab);
    if (nextTab === "lyrics" && lyricsBrowseId && !lyricsData) {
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
        <div className="flex flex-1 flex-col items-center justify-center gap-[18px]">
          <div className="relative flex w-full max-w-[300px] items-center justify-center">
            {playerState.isPlaying ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-[22px] rounded-full bg-primary/20 blur-3xl transition-opacity duration-500"
              />
            ) : null}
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
          </div>

          <AudioVisualizer
            isPlaying={playerState.isPlaying}
            className="block h-[28px] w-full max-w-[300px]"
          />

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
              {playerState.videoId && onOpenSongMenu ? (
                <button
                  type="button"
                  onClick={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    onOpenSongMenu(
                      {
                        videoId: playerState.videoId,
                        title: playerState.title,
                        artist: playerState.artist,
                        album: playerState.album,
                        artistBrowseId: playerState.artistBrowseId ?? null,
                        albumBrowseId: playerState.albumBrowseId ?? null,
                        isLiked: playerState.likeStatus === "LIKE",
                      },
                      rect.right - 220,
                      rect.bottom + 6
                    );
                  }}
                  aria-label="More actions"
                  title="More actions"
                  className="flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
                >
                  <Menu className="h-[16px] w-[16px]" />
                </button>
              ) : null}
            </div>
          </div>
        </div>

        <div className="mx-auto mt-[16px] flex w-full max-w-[460px] flex-col gap-[16px]">
          <PlaybackProgress
            duration={playerState.duration}
            isPlaying={playerState.isPlaying}
            trackKey={playerState.videoId}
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

          <div className="flex items-center justify-center gap-[8px]">
            {onSelectSleepTimer ? (
              <SleepTimerButton
                activeLabel={sleepTimerLabel ?? null}
                onSelect={onSelectSleepTimer}
              />
            ) : null}
            <PlaybackSpeedPopover
              rate={playerState.playbackRate ?? 1}
              onSelect={onSelectPlaybackRate}
            />
            {onOpenAudioFx ? (
              <button
                type="button"
                onClick={onOpenAudioFx}
                aria-label="Equalizer and Audio FX"
                title="Equalizer & Bass Boost"
                className={
                  isAudioFxActive
                    ? "flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-full bg-primary-container text-on-primary-container transition-opacity hover:opacity-90"
                    : "flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
                }
              >
                <SlidersHorizontal className="h-[16px] w-[16px]" />
              </button>
            ) : null}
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
                <div className="mb-[6px] flex items-center justify-between gap-[8px] px-[6px]">
                  {onToggleAutoplay ? (
                    <button
                      type="button"
                      onClick={onToggleAutoplay}
                      aria-pressed={playerState.autoplayEnabled !== false}
                      className={
                        playerState.autoplayEnabled !== false
                          ? "flex cursor-pointer items-center gap-[6px] rounded-full bg-secondary-container px-[12px] py-[5px] text-[11px] font-bold text-on-secondary-container transition-colors"
                          : "flex cursor-pointer items-center gap-[6px] rounded-full bg-surface-container-high px-[12px] py-[5px] text-[11px] font-semibold text-on-surface-variant transition-colors hover:text-on-surface"
                      }
                    >
                      <span>Auto-play: {playerState.autoplayEnabled === false ? "Off" : "On"}</span>
                    </button>
                  ) : (
                    <span />
                  )}
                  {onDismissQueue ? (
                    <button
                      type="button"
                      onClick={onDismissQueue}
                      title="Dismiss queue"
                      className="flex cursor-pointer items-center gap-[5px] rounded-full bg-surface-container-high px-[11px] py-[5px] text-[11px] font-semibold text-on-surface-variant transition-colors hover:bg-error/15 hover:text-error"
                    >
                      <Trash2 className="h-[12px] w-[12px]" />
                      <span>Clear</span>
                    </button>
                  ) : null}
                </div>
                {queueItems.map((item, queueIndex) => {
                  const isCurrent = playerState.videoId
                    ? item.videoId === playerState.videoId
                    : item.selected;
                  const showAutomixDivider =
                    Boolean(item.isAutomix) &&
                    queueIndex > 0 &&
                    !queueItems[queueIndex - 1].isAutomix;
                  const showDropGuide =
                    dragOverQueueTarget !== null &&
                    dragOverQueueTarget.index === queueIndex &&
                    dragQueueIndex !== null &&
                    dragQueueIndex !== queueIndex;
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
                      <div
                        ref={isCurrent ? activeQueueItemRef : undefined}
                        role="button"
                        tabIndex={0}
                        data-queue-index={queueIndex}
                        onPointerDown={(event) => {
                          if (!onReorderQueue || event.button !== 0) return;
                          if (event.target instanceof HTMLElement && event.target.closest("button")) {
                            return;
                          }
                          queueDragStateRef.current = {
                            startIndex: queueIndex,
                            startY: event.clientY,
                            item,
                            active: false,
                            overIndex: queueIndex,
                            edge: "top",
                          };
                        }}
                        onClick={() => {
                          if (suppressQueueClickRef.current) return;
                          onSelectQueueItem(item);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            onSelectQueueItem(item);
                          }
                        }}
                        onContextMenu={(event) => {
                          if (!onOpenSongMenu) return;
                          event.preventDefault();
                          onOpenSongMenu(
                            {
                              videoId: item.videoId,
                              title: item.title,
                              artist: item.artist,
                              isInQueue: true,
                              isLiked:
                                item.videoId === playerState.videoId
                                  ? playerState.likeStatus === "LIKE"
                                  : undefined,
                            },
                            event.clientX,
                            event.clientY
                          );
                        }}
                        className={`${
                          // Containment would clip the drop guide drawn outside the row
                          showDropGuide
                            ? ""
                            : "[content-visibility:auto] [contain-intrinsic-size:auto_44px]"
                        } ${
                          isCurrent
                            ? dragQueueIndex === queueIndex
                              ? "group relative flex w-full scale-[0.99] cursor-grabbing select-none items-center gap-[10px] rounded-[16px] bg-primary-container/70 p-[10px] text-left opacity-35 transition-all"
                              : "group relative flex w-full cursor-pointer select-none items-center gap-[10px] rounded-[16px] bg-primary-container/70 p-[10px] text-left transition-colors"
                            : dragQueueIndex === queueIndex
                              ? "group relative flex w-full scale-[0.99] cursor-grabbing select-none items-center gap-[10px] rounded-[16px] bg-surface-container-high p-[10px] text-left opacity-35 transition-all"
                              : "group relative flex w-full cursor-pointer select-none items-center gap-[10px] rounded-[16px] p-[10px] text-left transition-colors hover:bg-surface-container-high"
                        }`}
                      >
                        {showDropGuide && dragOverQueueTarget ? (
                          <DropGuideBar position={dragOverQueueTarget.edge} />
                        ) : null}
                        {onReorderQueue ? (
                          <GripVertical className="h-[14px] w-[14px] shrink-0 cursor-grab text-on-surface-variant/60 opacity-0 transition-opacity group-hover:opacity-100" />
                        ) : null}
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
                        {onOpenSongMenu ? (
                          <DurationOrMenuButton
                            durationText={item.durationText}
                            title={item.title}
                            onOpenMenu={(event) => {
                              const rect = event.currentTarget.getBoundingClientRect();
                              onOpenSongMenu(
                                {
                                  videoId: item.videoId,
                                  title: item.title,
                                  artist: item.artist,
                                  isInQueue: true,
                                  isLiked:
                                    item.videoId === playerState.videoId
                                      ? playerState.likeStatus === "LIKE"
                                      : undefined,
                                },
                                rect.right - 220,
                                rect.bottom + 6
                              );
                            }}
                          />
                        ) : item.durationText ? (
                          <span className="shrink-0 text-[11px] font-medium tabular-nums text-on-surface-variant">
                            {item.durationText}
                          </span>
                        ) : null}
                      </div>
                    </React.Fragment>
                  );
                })}
              </div>
            )
          ) : sideTab === "lyrics" ? (
            lyricsData ? (
              <div className="flex flex-col gap-[10px] p-[8px]">
                {(onOpenLyricCard || onToggleLyricsOverlay) ? (
                  <div className="mb-[4px] flex items-center justify-end gap-[6px]">
                    {onToggleLyricsOverlay ? (
                      <button
                        type="button"
                        onClick={onToggleLyricsOverlay}
                        className={
                          lyricsOverlayVisible
                            ? "flex cursor-pointer items-center gap-[5px] rounded-full bg-primary-container px-[11px] py-[5px] text-[11px] font-bold text-on-primary-container"
                            : "flex cursor-pointer items-center gap-[5px] rounded-full bg-surface-container-high px-[11px] py-[5px] text-[11px] font-semibold text-on-surface-variant hover:text-on-surface"
                        }
                      >
                        <PictureInPicture2 className="h-[12px] w-[12px]" />
                        <span>{lyricsOverlayVisible ? "Overlay On" : "Overlay"}</span>
                      </button>
                    ) : null}
                    {lyricsOverlayVisible && onToggleLyricsOverlayLock ? (
                      <button
                        type="button"
                        onClick={onToggleLyricsOverlayLock}
                        className={
                          lyricsOverlayClickThrough
                            ? "flex cursor-pointer items-center gap-[5px] rounded-full bg-error/20 px-[11px] py-[5px] text-[11px] font-bold text-error hover:bg-error hover:text-on-error"
                            : "flex cursor-pointer items-center gap-[5px] rounded-full bg-surface-container-high px-[11px] py-[5px] text-[11px] font-semibold text-on-surface-variant hover:text-on-surface"
                        }
                      >
                        <span>{lyricsOverlayClickThrough ? "Unlock Overlay" : "Lock Overlay"}</span>
                      </button>
                    ) : null}
                    {onOpenLyricCard ? (
                      <button
                        type="button"
                        onClick={() => onOpenLyricCard(activeSyncedIndex)}
                        className="flex cursor-pointer items-center gap-[5px] rounded-full bg-surface-container-high px-[11px] py-[5px] text-[11px] font-semibold text-on-surface-variant hover:bg-secondary-container hover:text-on-secondary-container"
                      >
                        <Share2 className="h-[12px] w-[12px]" />
                        <span>Share Card</span>
                      </button>
                    ) : null}
                  </div>
                ) : null}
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
                      <div
                        key={`${item.id}-${itemIndex}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => onSelectRelatedItem(item)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            onSelectRelatedItem(item);
                          }
                        }}
                        onContextMenu={(event) => {
                          if (!item.videoId || !onOpenSongMenu) return;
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
                        }}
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
                        {item.videoId && onOpenSongMenu ? (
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
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
      <DragSilhouette ghost={dragGhost} />
    </div>
  );
};

export default NowPlayingView;
