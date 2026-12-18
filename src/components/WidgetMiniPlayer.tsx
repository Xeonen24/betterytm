import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  Disc3,
  GripVertical,
  Maximize2,
  Pin,
  PinOff,
  SkipBack,
  SkipForward,
  ThumbsUp,
  X,
} from "lucide-react";
import {
  fetchInitialAppSnapshot,
  hideWidgetWindow,
  sendYtmControl,
  showMainWindow,
  subscribePlayerState,
  subscribeWidgetMode,
  toggleWidgetMode,
} from "../services/ytmBridge";
import { useDynamicTrackTheme } from "../theme/useDynamicTrackTheme";
import type { PlayerState, WidgetMode } from "../types/player";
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

const WidgetMiniPlayer: React.FC = () => {
  const [playerState, setPlayerState] = useState<PlayerState>(INITIAL_WIDGET_PLAYER_STATE);
  const [widgetMode, setWidgetMode] = useState<WidgetMode>("tray");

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
      }

      const unlistenState = await subscribePlayerState((nextState) => {
        if (active) setPlayerState(nextState);
      });
      const unlistenMode = await subscribeWidgetMode((nextMode) => {
        if (active) setWidgetMode(nextMode);
      });

      unlisteners.push(unlistenState, unlistenMode);
    };

    setupWidgetBridge();

    return () => {
      active = false;
      for (const unlisten of unlisteners) {
        unlisten();
      }
    };
  }, []);

  const handleToggleDockMode = () => {
    const nextMode: WidgetMode = widgetMode === "tray" ? "pill" : "tray";
    toggleWidgetMode(nextMode, true);
  };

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
