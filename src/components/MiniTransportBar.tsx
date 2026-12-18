import React from "react";
import { Disc3, SkipBack, SkipForward } from "lucide-react";
import type { PlayerState } from "../types/player";
import { formatDuration } from "../utils/formatters";
import ExpressivePlayButton from "./ExpressivePlayButton";

interface MiniTransportBarProps {
  playerState: PlayerState;
  onPlayPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onOpenPlayer: () => void;
}

const MiniTransportBar: React.FC<MiniTransportBarProps> = (props) => {
  const { playerState, onPlayPause, onNext, onPrevious, onOpenPlayer } = props;
  const progressPercent =
    playerState.duration > 0
      ? Math.max(0, Math.min(100, (playerState.currentTime / playerState.duration) * 100))
      : 0;

  return (
    <div className="relative flex h-[76px] shrink-0 items-center justify-between border-t border-outline-variant/40 bg-surface-container px-[20px]">
      <div className="absolute top-0 right-0 left-0 h-[3px] bg-surface-container-highest">
        <div
          className="h-full bg-primary transition-all duration-200"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <button
        type="button"
        onClick={onOpenPlayer}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-[14px] text-left focus:outline-none"
      >
        <div className="flex h-[48px] w-[48px] shrink-0 items-center justify-center overflow-hidden rounded-[14px] bg-surface-container-high">
          {playerState.artworkUrl ? (
            <img
              src={playerState.artworkUrl}
              alt={playerState.title}
              className="h-full w-full object-cover"
            />
          ) : (
            <Disc3 className="h-[22px] w-[22px] text-on-surface-variant" />
          )}
        </div>
        <div className="min-w-0">
          <div className="truncate text-[14px] font-bold text-on-surface">
            {playerState.title || "Nothing playing"}
          </div>
          <div className="truncate text-[12px] text-on-surface-variant">
            {playerState.artist || "Select a track from Home, Search, or Library"}
          </div>
        </div>
      </button>

      <div className="flex items-center gap-[10px]">
        <span className="mr-[8px] hidden text-[12px] tabular-nums text-on-surface-variant sm:inline">
          {formatDuration(playerState.currentTime)} / {formatDuration(playerState.duration)}
        </span>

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
      </div>
    </div>
  );
};

export default MiniTransportBar;
