import React, { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Disc3,
  ListMusic,
  Mic2,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { LyricsData, PlayerState, QueueItem } from "../types/player";
import ExpressivePlayButton from "./ExpressivePlayButton";
import WavyProgressBar from "./WavyProgressBar";

interface NowPlayingViewProps {
  playerState: PlayerState;
  queueItems: QueueItem[];
  lyricsData: LyricsData | null;
  lyricsBrowseId: string | null;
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
  onRequestLyrics: (browseId: string) => void;
  onOpenEngineWindow: () => void;
}

type SidePanelTab = "queue" | "lyrics";

const NowPlayingView: React.FC<NowPlayingViewProps> = (props) => {
  const {
    playerState,
    queueItems,
    lyricsData,
    lyricsBrowseId,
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
    onRequestLyrics,
    onOpenEngineWindow,
  } = props;

  const [sideTab, setSideTab] = useState<SidePanelTab>("queue");

  useEffect(() => {
    if (sideTab === "lyrics" && !lyricsData && lyricsBrowseId) {
      onRequestLyrics(lyricsBrowseId);
    }
  }, [sideTab, lyricsData, lyricsBrowseId, onRequestLyrics]);

  const activeSyncedIndex = useMemo(() => {
    if (!lyricsData || !lyricsData.isSynced) return -1;
    const currentMs = playerState.currentTime * 1000;
    let activeIndex = -1;
    lyricsData.lines.forEach((line, index) => {
      if (line.startMs !== null && line.startMs <= currentMs) {
        activeIndex = index;
      }
    });
    return activeIndex;
  }, [lyricsData, playerState.currentTime]);

  const handleSelectSideTab = (nextTab: SidePanelTab) => {
    setSideTab(nextTab);
    if (nextTab === "lyrics" && lyricsBrowseId) {
      onRequestLyrics(lyricsBrowseId);
    }
  };

  const hasTrack = Boolean(playerState.title || playerState.videoId);
  const volumeValue = playerState.isMuted ? 0 : Math.round(playerState.volume * 100);

  return (
    <div className="grid h-full grid-cols-1 gap-[24px] overflow-hidden p-[24px] lg:grid-cols-12">
      <section className="flex flex-col justify-between rounded-[28px] bg-surface-container-low p-[24px] lg:col-span-7">
        <div className="flex flex-1 flex-col items-center justify-center gap-[22px]">
          <motion.div
            animate={{ scale: playerState.isPlaying ? 1 : 0.95 }}
            transition={{ type: "spring", stiffness: 420, damping: 26 }}
            className="relative flex aspect-square w-full max-w-[300px] items-center justify-center overflow-hidden rounded-[26px] bg-surface-container-high shadow-2xl"
          >
            {playerState.artworkUrl ? (
              <img
                src={playerState.artworkUrl}
                alt={playerState.title}
                className="h-full w-full object-cover"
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
              <p className="mt-[2px] truncate text-[14px] font-medium text-on-surface-variant">
                {playerState.artist ||
                  (playerState.isSignedIn
                    ? "Pick a song in Home, Search, or Library"
                    : "Sign in via Engine / Sign In or start playing")}
              </p>
              {playerState.album ? (
                <p className="mt-[2px] truncate text-[12px] text-on-surface-variant/80">
                  {playerState.album}
                </p>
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

          {!hasTrack ? (
            <button
              type="button"
              onClick={onOpenEngineWindow}
              className="mx-auto cursor-pointer rounded-full bg-tertiary-container px-[16px] py-[8px] text-[12px] font-semibold text-on-tertiary-container hover:opacity-90"
            >
              Open YouTube Music Engine to Sign In
            </button>
          ) : null}
        </div>
      </section>

      <section className="flex min-h-0 flex-col overflow-hidden rounded-[28px] bg-surface-container-low p-[18px] lg:col-span-5">
        <div className="mb-[14px] flex shrink-0 gap-[8px] rounded-full bg-surface-container p-[4px]">
          <button
            type="button"
            onClick={() => handleSelectSideTab("queue")}
            className={
              sideTab === "queue"
                ? "flex flex-1 cursor-pointer items-center justify-center gap-[8px] rounded-full bg-secondary-container py-[8px] text-[13px] font-bold text-on-secondary-container"
                : "flex flex-1 cursor-pointer items-center justify-center gap-[8px] rounded-full py-[8px] text-[13px] font-medium text-on-surface-variant hover:text-on-surface"
            }
          >
            <ListMusic className="h-[16px] w-[16px]" />
            <span>Up Next ({queueItems.length})</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectSideTab("lyrics")}
            className={
              sideTab === "lyrics"
                ? "flex flex-1 cursor-pointer items-center justify-center gap-[8px] rounded-full bg-secondary-container py-[8px] text-[13px] font-bold text-on-secondary-container"
                : "flex flex-1 cursor-pointer items-center justify-center gap-[8px] rounded-full py-[8px] text-[13px] font-medium text-on-surface-variant hover:text-on-surface"
            }
          >
            <Mic2 className="h-[16px] w-[16px]" />
            <span>Lyrics</span>
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pr-[4px]">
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
                {queueItems.map((item) => {
                  const isCurrent = item.selected || (playerState.videoId && item.videoId === playerState.videoId);
                  return (
                    <button
                      key={`${item.videoId}-${item.index}`}
                      type="button"
                      onClick={() => onSelectQueueItem(item)}
                      className={
                        isCurrent
                          ? "flex w-full cursor-pointer items-center gap-[12px] rounded-[16px] bg-primary-container/70 p-[10px] text-left transition-colors"
                          : "flex w-full cursor-pointer items-center gap-[12px] rounded-[16px] p-[10px] text-left transition-colors hover:bg-surface-container-high"
                      }
                    >
                      <div className="h-[44px] w-[44px] shrink-0 overflow-hidden rounded-[12px] bg-surface-container-highest">
                        {item.artworkUrl ? (
                          <img
                            src={item.artworkUrl}
                            alt={item.title}
                            className="h-full w-full object-cover"
                          />
                        ) : null}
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
                  );
                })}
              </div>
            )
          ) : lyricsData ? (
            <div className="flex flex-col gap-[12px] p-[8px]">
              {lyricsData.lines.map((line, lineIndex) => {
                const isActive = lyricsData.isSynced && lineIndex === activeSyncedIndex;
                return (
                  <p
                    key={`${lineIndex}-${line.text.slice(0, 12)}`}
                    className={
                      isActive
                        ? "text-[18px] leading-[1.45] font-extrabold text-primary transition-all"
                        : lyricsData.isSynced
                          ? "text-[15px] leading-[1.5] font-semibold text-on-surface-variant/75 transition-all"
                          : "text-[14px] leading-[1.6] font-medium text-on-surface"
                    }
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
                {lyricsBrowseId ? "Loading lyrics..." : "Lyrics unavailable for this track"}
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
          )}
        </div>
      </section>
    </div>
  );
};

export default NowPlayingView;
