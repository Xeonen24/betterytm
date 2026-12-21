import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Pause, Play, SkipBack, SkipForward } from "lucide-react";
import {
  fetchInitialAppSnapshot,
  notifyTaskbarHoverEnter,
  notifyTaskbarHoverLeave,
  sendYtmControl,
  showMainWindow,
  subscribePlayerState,
} from "../services/ytmBridge";
import { useDynamicTrackTheme } from "../theme/useDynamicTrackTheme";
import type { PlayerState } from "../types/player";
import ArtworkImage from "./ArtworkImage";

const INITIAL_TASKBAR_STATE: PlayerState = {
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

const TaskbarMiniBar: React.FC = () => {
  const [playerState, setPlayerState] = useState<PlayerState>(INITIAL_TASKBAR_STATE);

  useDynamicTrackTheme(
    playerState.artworkUrl,
    playerState.title,
    playerState.artist,
    true
  );

  useEffect(() => {
    let active = true;
    let unlistenState: (() => void) | null = null;

    const setupTaskbarBridge = async () => {
      const snapshot = await fetchInitialAppSnapshot();
      if (active && snapshot) {
        setPlayerState(snapshot.playerState);
      }

      const unlisten = await subscribePlayerState((nextState) => {
        if (active) setPlayerState(nextState);
      });
      if (active) {
        unlistenState = unlisten;
      } else {
        unlisten();
      }
    };

    setupTaskbarBridge();

    return () => {
      active = false;
      if (unlistenState) {
        unlistenState();
      }
    };
  }, []);

  const handleControlClick = (
    event: React.MouseEvent<HTMLButtonElement>,
    actionType: "previous" | "playPause" | "next"
  ) => {
    event.stopPropagation();
    sendYtmControl({ type: actionType });
  };

  return (
    <div
      onMouseEnter={() => notifyTaskbarHoverEnter()}
      onMouseLeave={() => notifyTaskbarHoverLeave()}
      className="flex h-screen w-screen items-center justify-center bg-transparent px-[2px] py-[2px]"
    >
      <div
        onClick={() => showMainWindow()}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            showMainWindow();
          }
        }}
        className="flex h-full w-full cursor-pointer items-center gap-[8px] rounded-[12px] border border-outline-variant/45 bg-surface-container-low/92 px-[7px] shadow-md backdrop-blur-xl transition-colors hover:border-primary/55 hover:bg-surface-container/95"
      >
        <div className="relative flex h-[28px] w-[28px] shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-surface-container-high">
          <ArtworkImage
            src={playerState.artworkUrl}
            alt={playerState.title}
            videoId={playerState.videoId}
            fallbackIconClassName="h-[15px] w-[15px] text-on-surface-variant"
          />
          {playerState.isPlaying ? (
            <motion.span
              animate={{ opacity: [0.55, 1, 0.55] }}
              transition={{ duration: 1.4, repeat: Infinity }}
              className="absolute right-[2px] bottom-[2px] h-[6px] w-[6px] rounded-full bg-primary shadow-sm"
            />
          ) : null}
        </div>

        <div className="min-w-0 flex-1 leading-tight">
          <div className="truncate text-[11px] font-bold text-on-surface">
            {playerState.title || "BetterYTM"}
          </div>
          <div className="truncate text-[10px] text-on-surface-variant">
            {playerState.artist || "Hover for controls"}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-[2px]">
          <button
            type="button"
            onClick={(event) => handleControlClick(event, "previous")}
            aria-label="Previous"
            className="flex h-[24px] w-[24px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
          >
            <SkipBack className="h-[12px] w-[12px] fill-current" />
          </button>

          <button
            type="button"
            onClick={(event) => handleControlClick(event, "playPause")}
            aria-label={playerState.isPlaying ? "Pause" : "Play"}
            className="flex h-[26px] w-[26px] cursor-pointer items-center justify-center rounded-full bg-primary-container text-on-primary-container transition-transform hover:scale-105 active:scale-95"
          >
            {playerState.isPlaying ? (
              <Pause className="h-[12px] w-[12px] fill-current" />
            ) : (
              <Play className="ml-[1px] h-[12px] w-[12px] fill-current" />
            )}
          </button>

          <button
            type="button"
            onClick={(event) => handleControlClick(event, "next")}
            aria-label="Next"
            className="flex h-[24px] w-[24px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
          >
            <SkipForward className="h-[12px] w-[12px] fill-current" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default TaskbarMiniBar;
