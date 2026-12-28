import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ChevronUp,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import { usePlaybackTime } from "../services/playbackClock";
import type { PlayerState } from "../types/player";
import { formatDuration } from "../utils/formatters";
import ArtworkImage from "./ArtworkImage";
import ExpressivePlayButton from "./ExpressivePlayButton";

interface MiniTransportBarProps {
  playerState: PlayerState;
  onPlayPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSetVolume: (volume: number) => void;
  onToggleMute: () => void;
  onToggleRepeat: () => void;
  onToggleShuffle: () => void;
  onSeek: (seconds: number) => void;
  onOpenPlayer: () => void;
}

const MiniTransportBar: React.FC<MiniTransportBarProps> = (props) => {
  const {
    playerState,
    onPlayPause,
    onNext,
    onPrevious,
    onSetVolume,
    onToggleMute,
    onToggleRepeat,
    onToggleShuffle,
    onSeek,
    onOpenPlayer,
  } = props;
  const currentTime = usePlaybackTime();

  const [isVolumeExpanded, setIsVolumeExpanded] = useState<boolean>(false);
  const [isDraggingSeek, setIsDraggingSeek] = useState<boolean>(false);
  const [dragFraction, setDragFraction] = useState<number | null>(null);
  const [pendingSeekTime, setPendingSeekTime] = useState<number | null>(null);
  const seekBarRef = useRef<HTMLDivElement>(null);
  const pendingSeekTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (pendingSeekTime === null) return;
    if (Math.abs(currentTime - pendingSeekTime) <= 2.2) {
      setPendingSeekTime(null);
      if (pendingSeekTimerRef.current !== null) {
        window.clearTimeout(pendingSeekTimerRef.current);
        pendingSeekTimerRef.current = null;
      }
    }
  }, [pendingSeekTime, currentTime]);

  useEffect(() => {
    setPendingSeekTime(null);
    if (pendingSeekTimerRef.current !== null) {
      window.clearTimeout(pendingSeekTimerRef.current);
      pendingSeekTimerRef.current = null;
    }
  }, [playerState.videoId]);

  useEffect(() => {
    return () => {
      if (pendingSeekTimerRef.current !== null) {
        window.clearTimeout(pendingSeekTimerRef.current);
      }
    };
  }, []);

  const displayedCurrentTime =
    pendingSeekTime !== null ? pendingSeekTime : currentTime;

  const progressPercent =
    dragFraction !== null
      ? Math.max(0, Math.min(100, dragFraction * 100))
      : playerState.duration > 0
        ? Math.max(0, Math.min(100, (displayedCurrentTime / playerState.duration) * 100))
        : 0;

  const computeSeekFraction = (clientX: number): number => {
    const element = seekBarRef.current;
    if (!element) return 0;
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const handleSeekPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (playerState.duration <= 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDraggingSeek(true);
    setDragFraction(computeSeekFraction(event.clientX));
  };

  const handleSeekPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingSeek) return;
    setDragFraction(computeSeekFraction(event.clientX));
  };

  const handleSeekPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingSeek) return;
    const finalFraction = computeSeekFraction(event.clientX);
    setIsDraggingSeek(false);
    setDragFraction(null);
    if (playerState.duration > 0) {
      const targetSeconds = finalFraction * playerState.duration;
      setPendingSeekTime(targetSeconds);
      if (pendingSeekTimerRef.current !== null) {
        window.clearTimeout(pendingSeekTimerRef.current);
      }
      pendingSeekTimerRef.current = window.setTimeout(() => {
        setPendingSeekTime(null);
        pendingSeekTimerRef.current = null;
      }, 1800);
      onSeek(targetSeconds);
    }
  };

  const effectiveVolume = playerState.isMuted ? 0 : playerState.volume;
  const volumePercent = Math.round(Math.max(0, Math.min(1, effectiveVolume)) * 100);

  const renderVolumeIcon = () => {
    if (playerState.isMuted || volumePercent === 0) {
      return <VolumeX className="h-[17px] w-[17px]" />;
    }
    if (volumePercent < 50) {
      return <Volume1 className="h-[17px] w-[17px]" />;
    }
    return <Volume2 className="h-[17px] w-[17px]" />;
  };

  const hasTrack = Boolean(playerState.videoId);
  const bylineParts = [playerState.artist, playerState.album, playerState.releaseYear].filter(
    (part): part is string => Boolean(part && part.trim().length > 0)
  );
  const subtitleText =
    bylineParts.length > 0
      ? bylineParts.join(" • ")
      : "Select a track from Home, Search, or Library";

  return (
    <div className="relative flex h-[76px] shrink-0 items-center justify-between gap-[12px] border-t border-outline-variant/40 bg-surface-container-low px-[20px]">
      <div
        ref={seekBarRef}
        role="slider"
        aria-label="Playback progress"
        aria-valuemin={0}
        aria-valuemax={Math.round(playerState.duration)}
        aria-valuenow={Math.round(dragFraction !== null ? dragFraction * playerState.duration : displayedCurrentTime)}
        onPointerDown={handleSeekPointerDown}
        onPointerMove={handleSeekPointerMove}
        onPointerUp={handleSeekPointerUp}
        onPointerCancel={handleSeekPointerUp}
        className="group/seek absolute -top-[6px] right-0 left-0 z-10 flex h-[14px] cursor-pointer items-center select-none"
      >
        <div className="relative h-[3px] w-full bg-outline-variant/40 transition-[height] group-hover/seek:h-[5px]">
          <div
            className="h-full bg-primary"
            style={{ width: `${progressPercent}%` }}
          />
          <div
            className="pointer-events-none absolute top-1/2 h-[11px] w-[11px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary opacity-0 shadow-md transition-opacity group-hover/seek:opacity-100"
            style={{ left: `${progressPercent}%` }}
          />
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenPlayer}
        aria-label="Open full player"
        title="Open full player"
        className="group flex min-w-0 flex-1 cursor-pointer items-center gap-[14px] text-left focus:outline-none"
      >
        <div className="relative flex h-[48px] w-[48px] shrink-0 items-center justify-center overflow-hidden rounded-[14px] border border-outline-variant/30 bg-surface-container-high/80">
          <ArtworkImage
            src={playerState.artworkUrl}
            alt={playerState.title}
            videoId={playerState.videoId}
            fallbackIconClassName="h-[22px] w-[22px] text-on-surface-variant opacity-70"
          />
          <div className="absolute inset-0 flex items-center justify-center bg-surface-dim/55 opacity-0 transition-opacity group-hover:opacity-100">
            <ChevronUp className="h-[20px] w-[20px] text-primary" />
          </div>
        </div>
        <div className="min-w-0">
          <div
            className={
              hasTrack
                ? "truncate text-[14px] font-bold text-on-surface"
                : "truncate text-[14px] font-semibold text-on-surface-variant"
            }
          >
            {playerState.title || "Nothing playing"}
          </div>
          <div className="truncate text-[12px] text-on-surface-variant/80">
            {subtitleText}
          </div>
        </div>
      </button>

      <div
        className={
          hasTrack
            ? "flex shrink-0 items-center gap-[10px]"
            : "flex shrink-0 items-center gap-[10px] opacity-65 transition-opacity hover:opacity-100"
        }
      >
        <span className="mr-[4px] hidden text-[12px] tabular-nums text-on-surface-variant sm:inline">
          {formatDuration(dragFraction !== null ? dragFraction * playerState.duration : displayedCurrentTime)} / {formatDuration(playerState.duration)}
        </span>

        <div
          onMouseEnter={() => setIsVolumeExpanded(true)}
          onMouseLeave={() => setIsVolumeExpanded(false)}
          className="flex h-[38px] items-center rounded-full bg-surface-container-high/80 px-[6px]"
        >
          <button
            type="button"
            onClick={() => {
              if (!isVolumeExpanded) {
                setIsVolumeExpanded(true);
              } else {
                onToggleMute();
              }
            }}
            aria-label={playerState.isMuted ? "Unmute" : "Volume / Mute"}
            title={playerState.isMuted ? "Unmute" : `Volume ${volumePercent}% (click to mute)`}
            className="flex h-[28px] w-[28px] shrink-0 cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
          >
            {renderVolumeIcon()}
          </button>

          <AnimatePresence initial={false}>
            {isVolumeExpanded ? (
              <motion.div
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: 126, opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className="flex items-center gap-[8px] overflow-hidden pr-[6px] pl-[4px]"
              >
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={volumePercent}
                  aria-label="Volume"
                  onChange={(event) => onSetVolume(Number(event.target.value) / 100)}
                  className="h-[4px] w-[82px] shrink-0 cursor-pointer accent-primary"
                />
                <span className="w-[30px] shrink-0 text-right text-[11px] font-semibold tabular-nums text-on-surface-variant">
                  {volumePercent}%
                </span>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        <button
          type="button"
          onClick={onToggleShuffle}
          aria-label="Shuffle"
          title="Shuffle"
          className={
            playerState.shuffleEnabled
              ? "flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-full bg-secondary-container text-on-secondary-container transition-colors"
              : "flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
          }
        >
          <Shuffle className="h-[16px] w-[16px]" />
        </button>

        <button
          type="button"
          onClick={onPrevious}
          aria-label="Previous"
          className="flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-full text-on-surface transition-colors hover:bg-surface-container-high"
        >
          <SkipBack className="h-[18px] w-[18px] fill-current" />
        </button>

        <ExpressivePlayButton
          isPlaying={playerState.isPlaying}
          onToggle={onPlayPause}
          size="compact"
        />

        <button
          type="button"
          onClick={onNext}
          aria-label="Next"
          className="flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-full text-on-surface transition-colors hover:bg-surface-container-high"
        >
          <SkipForward className="h-[18px] w-[18px] fill-current" />
        </button>

        <button
          type="button"
          onClick={onToggleRepeat}
          aria-label="Repeat"
          title={`Repeat: ${playerState.repeatMode}`}
          className={
            playerState.repeatMode !== "NONE"
              ? "flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-full bg-secondary-container text-on-secondary-container transition-colors"
              : "flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
          }
        >
          {playerState.repeatMode === "ONE" ? (
            <Repeat1 className="h-[16px] w-[16px]" />
          ) : (
            <Repeat className="h-[16px] w-[16px]" />
          )}
        </button>
      </div>
    </div>
  );
};

export default MiniTransportBar;
