import React, { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Disc3,
  GripVertical,
  ListMusic,
  Maximize2,
  Pin,
  PinOff,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  ThumbsDown,
  ThumbsUp,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  fetchInitialAppSnapshot,
  hideWidgetWindow,
  notifyTaskbarHoverEnter,
  notifyTaskbarHoverLeave,
  sendYtmControl,
  setTaskbarHoverPinned,
  showMainWindow,
  subscribeInnertube,
  subscribePlayerState,
  subscribeWidgetMode,
  toggleWidgetMode,
} from "../services/ytmBridge";
import { useDynamicTrackTheme } from "../theme/useDynamicTrackTheme";
import type { PlayerState, QueueItem, WidgetMode } from "../types/player";
import { parseNextPayload } from "../utils/innertubeParsers";
import ExpressivePlayButton from "./ExpressivePlayButton";
import WavyProgressBar from "./WavyProgressBar";

const INITIAL_WIDGET_PLAYER_STATE: PlayerState = {
  videoId: "",
  title: "",
  artist: "",
  album: "",
  artworkUrl: "",
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  volume: 1,
  isMuted: false,
  likeStatus: "INDIFFERENT",
  repeatMode: "NONE",
  shuffleEnabled: false,
  isSignedIn: false,
  engineReady: false,
};

interface PlayingBarsProps {
  isPlaying: boolean;
}

const PlayingBars: React.FC<PlayingBarsProps> = (props) => {
  const { isPlaying } = props;
  return (
    <span className="inline-flex h-[10px] items-end gap-[2px]">
      <motion.span
        animate={isPlaying ? { height: ["35%", "100%", "45%"] } : { height: "35%" }}
        transition={{ duration: 0.75, repeat: isPlaying ? Infinity : 0, ease: "easeInOut" }}
        className="w-[2px] rounded-full bg-primary"
      />
      <motion.span
        animate={isPlaying ? { height: ["90%", "35%", "85%"] } : { height: "55%" }}
        transition={{ duration: 0.65, repeat: isPlaying ? Infinity : 0, ease: "easeInOut" }}
        className="w-[2px] rounded-full bg-primary"
      />
      <motion.span
        animate={isPlaying ? { height: ["45%", "85%", "30%"] } : { height: "40%" }}
        transition={{ duration: 0.85, repeat: isPlaying ? Infinity : 0, ease: "easeInOut" }}
        className="w-[2px] rounded-full bg-primary"
      />
    </span>
  );
};

const WidgetMiniPlayer: React.FC = () => {
  const [playerState, setPlayerState] = useState<PlayerState>(INITIAL_WIDGET_PLAYER_STATE);
  const [widgetMode, setWidgetMode] = useState<WidgetMode>("tray");
  const [queueItems, setQueueItems] = useState<QueueItem[]>([]);

  useDynamicTrackTheme(
    playerState.artworkUrl,
    playerState.title,
    playerState.artist,
    true
  );

  useEffect(() => {
    let active = true;
    const unlisteners: Array<() => void> = [];

    const setupWidgetBridge = async () => {
      const snapshot = await fetchInitialAppSnapshot();
      if (active && snapshot) {
        setPlayerState(snapshot.playerState);
        setWidgetMode(snapshot.widgetMode);
        if (snapshot.innertubeCache?.next) {
          const parsedNext = parseNextPayload(snapshot.innertubeCache.next.payload);
          if (parsedNext.queueItems.length > 0) {
            setQueueItems(parsedNext.queueItems);
          }
        }
      }

      const unlistenState = await subscribePlayerState((nextState) => {
        if (active) setPlayerState(nextState);
      });
      const unlistenMode = await subscribeWidgetMode((nextMode) => {
        if (active) setWidgetMode(nextMode);
      });
      const unlistenInnertube = await subscribeInnertube((report) => {
        if (!active) return;
        if (report.endpoint === "next" || report.requestTag === "next") {
          const parsedNext = parseNextPayload(report.payload);
          if (parsedNext.queueItems.length > 0) {
            setQueueItems(parsedNext.queueItems);
          }
        }
      });

      unlisteners.push(unlistenState, unlistenMode, unlistenInnertube);
    };

    setupWidgetBridge();

    const releasePointerPin = () => {
      setTaskbarHoverPinned(false);
    };
    window.addEventListener("pointerup", releasePointerPin);
    window.addEventListener("pointercancel", releasePointerPin);

    return () => {
      active = false;
      window.removeEventListener("pointerup", releasePointerPin);
      window.removeEventListener("pointercancel", releasePointerPin);
      for (const unlisten of unlisteners) {
        unlisten();
      }
    };
  }, []);

  const nextQueueItem = useMemo<QueueItem | null>(() => {
    if (queueItems.length === 0) {
      return null;
    }
    const currentIndex = queueItems.findIndex(
      (item) => item.selected || (playerState.videoId !== "" && item.videoId === playerState.videoId)
    );
    if (currentIndex >= 0 && currentIndex + 1 < queueItems.length) {
      return queueItems[currentIndex + 1];
    }
    return null;
  }, [queueItems, playerState.videoId]);

  const effectiveVolume = playerState.isMuted ? 0 : playerState.volume;
  const volumePercent = Math.round(Math.max(0, Math.min(1, effectiveVolume)) * 100);

  const handleToggleDockMode = () => {
    const nextMode: WidgetMode = widgetMode === "pill" ? "tray" : "pill";
    toggleWidgetMode(nextMode, true);
  };

  const renderVolumeIcon = () => {
    if (playerState.isMuted || effectiveVolume <= 0.01) {
      return <VolumeX className="h-[15px] w-[15px]" />;
    }
    if (effectiveVolume < 0.5) {
      return <Volume1 className="h-[15px] w-[15px]" />;
    }
    return <Volume2 className="h-[15px] w-[15px]" />;
  };

  if (widgetMode === "flyout") {
    return (
      <div
        onMouseEnter={() => notifyTaskbarHoverEnter()}
        onMouseLeave={() => notifyTaskbarHoverLeave()}
        className="flex h-screen w-screen items-end justify-center bg-transparent p-[6px]"
      >
        <motion.div
          initial={{ opacity: 0, y: 8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 420, damping: 28 }}
          className="flex h-full w-full flex-col justify-between rounded-[26px] border border-outline-variant/65 bg-surface-container-low/96 p-[14px] shadow-2xl backdrop-blur-2xl"
        >
          <div className="flex items-start gap-[12px]">
            <button
              type="button"
              onClick={() => showMainWindow()}
              title="Open BetterYTM"
              className="shrink-0 cursor-pointer focus:outline-none"
            >
              <motion.div
                animate={{ scale: playerState.isPlaying ? 1 : 0.94 }}
                transition={{ type: "spring", stiffness: 420, damping: 26 }}
                className="flex h-[68px] w-[68px] items-center justify-center overflow-hidden rounded-[20px] bg-surface-container-high shadow-lg"
              >
                {playerState.artworkUrl ? (
                  <img
                    src={playerState.artworkUrl}
                    alt={playerState.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Disc3 className="h-[28px] w-[28px] text-on-surface-variant" />
                )}
              </motion.div>
            </button>

            <div className="min-w-0 flex-1 pt-[2px]">
              <div className="mb-[3px] flex items-center gap-[6px]">
                <span className="inline-flex items-center gap-[5px] rounded-full bg-surface-container-high px-[8px] py-[2px] text-[10px] font-bold text-on-surface-variant">
                  <PlayingBars isPlaying={playerState.isPlaying} />
                  {playerState.isPlaying ? "Playing" : "Paused"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => showMainWindow()}
                className="block w-full cursor-pointer text-left focus:outline-none"
              >
                <div className="truncate text-[15px] font-extrabold text-on-surface">
                  {playerState.title || "Nothing Playing"}
                </div>
                <div className="truncate text-[12px] font-semibold text-on-surface-variant">
                  {playerState.artist || "Open BetterYTM to pick a track"}
                </div>
                {playerState.album ? (
                  <div className="truncate text-[11px] text-on-surface-variant/80">
                    {playerState.album}
                  </div>
                ) : null}
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-[4px]">
              <button
                type="button"
                onClick={handleToggleDockMode}
                title="Pin as Floating Pill"
                aria-label="Pin as Floating Pill"
                className="flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant transition-colors hover:text-on-surface"
              >
                <Pin className="h-[13px] w-[13px]" />
              </button>
              <button
                type="button"
                onClick={() => showMainWindow()}
                title="Open BetterYTM"
                aria-label="Open BetterYTM"
                className="flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant transition-colors hover:text-on-surface"
              >
                <Maximize2 className="h-[13px] w-[13px]" />
              </button>
            </div>
          </div>

          <div
            onPointerDown={() => setTaskbarHoverPinned(true)}
            className="pt-[2px]"
          >
            <WavyProgressBar
              currentTime={playerState.currentTime}
              duration={playerState.duration}
              isPlaying={playerState.isPlaying}
              onSeek={(seconds) => sendYtmControl({ type: "seek", seconds })}
            />
          </div>

          <div className="flex items-center justify-between px-[4px]">
            <button
              type="button"
              onClick={() => sendYtmControl({ type: "toggleShuffle" })}
              title="Shuffle"
              aria-label="Shuffle"
              className={
                playerState.shuffleEnabled
                  ? "flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-full bg-primary-container text-on-primary-container"
                  : "flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
              }
            >
              <Shuffle className="h-[15px] w-[15px]" />
            </button>

            <div className="flex items-center gap-[10px]">
              <button
                type="button"
                onClick={() => sendYtmControl({ type: "previous" })}
                aria-label="Previous"
                className="flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface transition-colors hover:bg-surface-container-highest"
              >
                <SkipBack className="h-[16px] w-[16px] fill-current" />
              </button>

              <ExpressivePlayButton
                isPlaying={playerState.isPlaying}
                onToggle={() => sendYtmControl({ type: "playPause" })}
                size="compact"
              />

              <button
                type="button"
                onClick={() => sendYtmControl({ type: "next" })}
                aria-label="Next"
                className="flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface transition-colors hover:bg-surface-container-highest"
              >
                <SkipForward className="h-[16px] w-[16px] fill-current" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => sendYtmControl({ type: "toggleRepeat" })}
              title={`Repeat: ${playerState.repeatMode}`}
              aria-label="Repeat"
              className={
                playerState.repeatMode !== "NONE"
                  ? "flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-full bg-primary-container text-on-primary-container"
                  : "flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
              }
            >
              {playerState.repeatMode === "ONE" ? (
                <Repeat1 className="h-[15px] w-[15px]" />
              ) : (
                <Repeat className="h-[15px] w-[15px]" />
              )}
            </button>
          </div>

          <div
            onPointerDown={() => setTaskbarHoverPinned(true)}
            className="flex items-center gap-[8px] rounded-[16px] bg-surface-container/90 px-[10px] py-[6px]"
          >
            <button
              type="button"
              onClick={() => sendYtmControl({ type: "toggleMute" })}
              title={playerState.isMuted ? "Unmute" : "Mute"}
              aria-label={playerState.isMuted ? "Unmute" : "Mute"}
              className="flex h-[26px] w-[26px] shrink-0 cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
            >
              {renderVolumeIcon()}
            </button>

            <input
              type="range"
              min={0}
              max={100}
              value={volumePercent}
              onChange={(event) => {
                const nextVolume = Number(event.target.value) / 100;
                sendYtmControl({ type: "setVolume", volume: nextVolume });
              }}
              aria-label="Volume"
              className="h-[4px] flex-1 cursor-pointer accent-primary"
            />

            <span className="w-[32px] shrink-0 text-right text-[11px] font-semibold text-on-surface-variant">
              {volumePercent}%
            </span>

            <div className="h-[16px] w-[1px] bg-outline-variant/50" />

            <button
              type="button"
              onClick={() => sendYtmControl({ type: "dislike" })}
              title="Dislike"
              aria-label="Dislike"
              className={
                playerState.likeStatus === "DISLIKE"
                  ? "flex h-[26px] w-[26px] cursor-pointer items-center justify-center rounded-full bg-error text-on-error"
                  : "flex h-[26px] w-[26px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
              }
            >
              <ThumbsDown className="h-[13px] w-[13px]" />
            </button>

            <button
              type="button"
              onClick={() => sendYtmControl({ type: "like" })}
              title="Like"
              aria-label="Like"
              className={
                playerState.likeStatus === "LIKE"
                  ? "flex h-[26px] w-[26px] cursor-pointer items-center justify-center rounded-full bg-primary-container text-on-primary-container"
                  : "flex h-[26px] w-[26px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
              }
            >
              <ThumbsUp className="h-[13px] w-[13px]" />
            </button>
          </div>

          {nextQueueItem ? (
            <button
              type="button"
              onClick={() =>
                sendYtmControl({
                  type: "selectQueueIndex",
                  index: nextQueueItem.index,
                  videoId: nextQueueItem.videoId,
                  playlistId: nextQueueItem.playlistId ?? undefined,
                })
              }
              title={`Play next: ${nextQueueItem.title}`}
              className="flex w-full cursor-pointer items-center gap-[8px] rounded-[14px] border border-outline-variant/40 bg-surface-container-high/75 px-[8px] py-[5px] text-left transition-colors hover:bg-surface-container-highest"
            >
              <span className="shrink-0 rounded-full bg-secondary-container px-[6px] py-[2px] text-[9px] font-extrabold tracking-wide text-on-secondary-container uppercase">
                Up Next
              </span>
              <div className="flex h-[24px] w-[24px] shrink-0 items-center justify-center overflow-hidden rounded-[6px] bg-surface-container">
                {nextQueueItem.artworkUrl ? (
                  <img
                    src={nextQueueItem.artworkUrl}
                    alt={nextQueueItem.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Disc3 className="h-[12px] w-[12px] text-on-surface-variant" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11px] font-bold text-on-surface">
                  {nextQueueItem.title}
                </div>
                <div className="truncate text-[10px] text-on-surface-variant">
                  {nextQueueItem.artist}
                </div>
              </div>
              <SkipForward className="h-[13px] w-[13px] shrink-0 text-on-surface-variant" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => showMainWindow()}
              className="flex w-full cursor-pointer items-center justify-center gap-[6px] rounded-[14px] border border-outline-variant/40 bg-surface-container-high/70 px-[10px] py-[6px] text-[11px] font-bold text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
            >
              <ListMusic className="h-[13px] w-[13px]" />
              Open Queue &amp; Lyrics in BetterYTM
            </button>
          )}
        </motion.div>
      </div>
    );
  }

  if (widgetMode === "pill") {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-transparent p-[6px]">
        <div className="flex h-full w-full items-center gap-[10px] rounded-full border border-outline-variant/60 bg-surface-container-low/95 px-[10px] shadow-2xl backdrop-blur-xl">
          <div
            data-tauri-drag-region
            title="Drag pill"
            className="flex h-[32px] w-[18px] shrink-0 cursor-grab items-center justify-center text-on-surface-variant/70 active:cursor-grabbing"
          >
            <GripVertical className="pointer-events-none h-[15px] w-[15px]" />
          </div>

          <button
            type="button"
            onClick={() => showMainWindow()}
            title="Open BetterYTM"
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-[10px] text-left focus:outline-none"
          >
            <motion.div
              animate={{ scale: playerState.isPlaying ? 1 : 0.94 }}
              transition={{ type: "spring", stiffness: 420, damping: 26 }}
              className="flex h-[48px] w-[48px] shrink-0 items-center justify-center overflow-hidden rounded-[16px] bg-surface-container-high"
            >
              {playerState.artworkUrl ? (
                <img
                  src={playerState.artworkUrl}
                  alt={playerState.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Disc3 className="h-[22px] w-[22px] text-on-surface-variant" />
              )}
            </motion.div>

            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-bold text-on-surface">
                {playerState.title || "BetterYTM"}
              </div>
              <div className="truncate text-[11px] text-on-surface-variant">
                {playerState.artist || "Ready to play"}
              </div>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-[4px]">
            <button
              type="button"
              onClick={() => sendYtmControl({ type: "previous" })}
              aria-label="Previous"
              className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-full text-on-surface transition-colors hover:bg-surface-container-high"
            >
              <SkipBack className="h-[15px] w-[15px] fill-current" />
            </button>

            <ExpressivePlayButton
              isPlaying={playerState.isPlaying}
              onToggle={() => sendYtmControl({ type: "playPause" })}
              size="compact"
            />

            <button
              type="button"
              onClick={() => sendYtmControl({ type: "next" })}
              aria-label="Next"
              className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-full text-on-surface transition-colors hover:bg-surface-container-high"
            >
              <SkipForward className="h-[15px] w-[15px] fill-current" />
            </button>

            <button
              type="button"
              onClick={handleToggleDockMode}
              title="Switch to Tray Popover"
              aria-label="Switch to Tray Popover"
              className="ml-[2px] flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
            >
              <PinOff className="h-[13px] w-[13px]" />
            </button>

            <button
              type="button"
              onClick={() => hideWidgetWindow()}
              title="Hide Mini-Player"
              aria-label="Hide Mini-Player"
              className="flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-error hover:text-on-error"
            >
              <X className="h-[13px] w-[13px]" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-transparent p-[6px]">
      <div className="flex h-full w-full flex-col justify-between rounded-[26px] border border-outline-variant/60 bg-surface-container-low/95 p-[14px] shadow-2xl backdrop-blur-xl">
        <div className="flex items-center gap-[12px]">
          <motion.div
            animate={{ scale: playerState.isPlaying ? 1 : 0.94 }}
            transition={{ type: "spring", stiffness: 420, damping: 26 }}
            className="flex h-[56px] w-[56px] shrink-0 items-center justify-center overflow-hidden rounded-[16px] bg-surface-container-high shadow-md"
          >
            {playerState.artworkUrl ? (
              <img
                src={playerState.artworkUrl}
                alt={playerState.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <Disc3 className="h-[24px] w-[24px] text-on-surface-variant" />
            )}
          </motion.div>

          <div data-tauri-drag-region className="min-w-0 flex-1">
            <div data-tauri-drag-region className="truncate text-[14px] font-extrabold text-on-surface">
              {playerState.title || "Nothing Playing"}
            </div>
            <div data-tauri-drag-region className="truncate text-[12px] font-medium text-on-surface-variant">
              {playerState.artist || "Click play or pick a track in BetterYTM"}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-[4px]">
            <button
              type="button"
              onClick={handleToggleDockMode}
              title="Dock Floating Pill"
              aria-label="Dock Floating Pill"
              className="flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant transition-colors hover:text-on-surface"
            >
              <Pin className="h-[13px] w-[13px]" />
            </button>
            <button
              type="button"
              onClick={() => showMainWindow()}
              title="Open Main Player"
              aria-label="Open Main Player"
              className="flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant transition-colors hover:text-on-surface"
            >
              <Maximize2 className="h-[13px] w-[13px]" />
            </button>
            <button
              type="button"
              onClick={() => hideWidgetWindow()}
              title="Close Mini-Player"
              aria-label="Close Mini-Player"
              className="flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant transition-colors hover:bg-error hover:text-on-error"
            >
              <X className="h-[13px] w-[13px]" />
            </button>
          </div>
        </div>

        <WavyProgressBar
          currentTime={playerState.currentTime}
          duration={playerState.duration}
          isPlaying={playerState.isPlaying}
          onSeek={(seconds) => sendYtmControl({ type: "seek", seconds })}
        />

        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => sendYtmControl({ type: "like" })}
            aria-label="Like"
            className={
              playerState.likeStatus === "LIKE"
                ? "flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-full bg-primary-container text-on-primary-container"
                : "flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
            }
          >
            <ThumbsUp className="h-[15px] w-[15px]" />
          </button>

          <div className="flex items-center gap-[10px]">
            <button
              type="button"
              onClick={() => sendYtmControl({ type: "previous" })}
              aria-label="Previous"
              className="flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface transition-colors hover:bg-surface-container-highest"
            >
              <SkipBack className="h-[16px] w-[16px] fill-current" />
            </button>

            <ExpressivePlayButton
              isPlaying={playerState.isPlaying}
              onToggle={() => sendYtmControl({ type: "playPause" })}
              size="compact"
            />

            <button
              type="button"
              onClick={() => sendYtmControl({ type: "next" })}
              aria-label="Next"
              className="flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface transition-colors hover:bg-surface-container-highest"
            >
              <SkipForward className="h-[16px] w-[16px] fill-current" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => showMainWindow()}
            className="cursor-pointer rounded-full bg-secondary-container px-[10px] py-[5px] text-[11px] font-bold text-on-secondary-container hover:opacity-90"
          >
            Full UI
          </button>
        </div>
      </div>
    </div>
  );
};

export default WidgetMiniPlayer;
