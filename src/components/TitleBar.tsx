import React, { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Disc3,
  ExternalLink,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import type { AudioIsolationStatus } from "../types/player";
import ArtworkImage from "./ArtworkImage";

interface TitleBarProps {
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  isSignedIn: boolean;
  accountName?: string | null;
  accountAvatarUrl?: string | null;
  engineReady: boolean;
  ytmWindowVisible: boolean;
  onOpenSignIn: () => void;
  audioIsolation: AudioIsolationStatus;
  onOpenAudioIsolation: () => void;
}

const TitleBar: React.FC<TitleBarProps> = (props) => {
  const {
    isDarkMode,
    onToggleDarkMode,
    isSignedIn,
    accountName,
    accountAvatarUrl,
    engineReady,
    ytmWindowVisible,
    onOpenSignIn,
    audioIsolation,
    onOpenAudioIsolation,
  } = props;

  const lockedKeysCount = [
    audioIsolation.mediaKeys.playPause,
    audioIsolation.mediaKeys.next,
    audioIsolation.mediaKeys.previous,
    audioIsolation.mediaKeys.stop,
  ].filter(Boolean).length;
  const hasKeyConflict = audioIsolation.mediaKeys.enabled && lockedKeysCount < 4;

  const [isMaximized, setIsMaximized] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    const appWindow = getCurrentWindow();

    const syncMaximized = async () => {
      try {
        const maximized = await appWindow.isMaximized();
        if (active) setIsMaximized(maximized);
      } catch (_error) {
        // Ignore in non-Tauri browser preview
      }
    };

    syncMaximized();
    return () => {
      active = false;
    };
  }, []);

  const handleMinimize = async () => {
    try {
      await getCurrentWindow().minimize();
    } catch (_error) {
      // Ignore outside Tauri
    }
  };

  const handleToggleMaximize = async () => {
    try {
      const appWindow = getCurrentWindow();
      await appWindow.toggleMaximize();
      const maximized = await appWindow.isMaximized();
      setIsMaximized(maximized);
    } catch (_error) {
      // Ignore outside Tauri
    }
  };

  const handleClose = async () => {
    try {
      await getCurrentWindow().close();
    } catch (_error) {
      // Ignore outside Tauri
    }
  };

  return (
    <header
      data-tauri-drag-region
      className="flex h-[46px] shrink-0 items-center justify-between border-b border-outline-variant/40 bg-surface-container-lowest px-[14px]"
    >
      <div data-tauri-drag-region className="flex items-center gap-[10px]">
        <div className="flex h-[28px] w-[28px] items-center justify-center rounded-[10px] bg-primary-container text-on-primary-container">
          <Disc3 className="h-[16px] w-[16px]" />
        </div>
        <span data-tauri-drag-region className="text-[14px] font-bold tracking-tight text-on-surface">
          BetterYTM
        </span>
        {engineReady && isSignedIn && (accountAvatarUrl || accountName) ? (
          <span className="flex items-center gap-[6px] rounded-full bg-surface-container-high py-[2px] pr-[10px] pl-[3px] text-[11px] font-semibold text-on-surface">
            {accountAvatarUrl ? (
              <span className="h-[20px] w-[20px] shrink-0 overflow-hidden rounded-full bg-surface-container-highest">
                <ArtworkImage
                  src={accountAvatarUrl}
                  alt={accountName || "Account"}
                  fallbackIconClassName="h-[11px] w-[11px] text-on-surface-variant"
                />
              </span>
            ) : null}
            <span className="max-w-[140px] truncate">{accountName || "Signed In"}</span>
          </span>
        ) : (
          <span className="rounded-full bg-surface-container-high px-[8px] py-[2px] text-[11px] font-medium text-on-surface-variant">
            {engineReady ? (isSignedIn ? "Signed In" : "Guest") : "Connecting"}
          </span>
        )}
      </div>

      <div className="flex items-center gap-[6px]">
        <button
          type="button"
          onClick={onOpenAudioIsolation}
          title="Audio Isolation & Media Key Lock"
          className={
            hasKeyConflict
              ? "flex h-[30px] cursor-pointer items-center gap-[6px] rounded-full bg-error px-[11px] text-[12px] font-semibold text-on-error transition-opacity hover:opacity-90"
              : audioIsolation.mediaKeys.enabled
                ? "flex h-[30px] cursor-pointer items-center gap-[6px] rounded-full bg-surface-container-high px-[11px] text-[12px] font-semibold text-primary transition-colors hover:bg-surface-container-highest"
                : "flex h-[30px] cursor-pointer items-center gap-[6px] rounded-full bg-surface-container-high px-[11px] text-[12px] font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-highest"
          }
        >
          {hasKeyConflict ? (
            <ShieldAlert className="h-[13px] w-[13px]" />
          ) : (
            <ShieldCheck className="h-[13px] w-[13px]" />
          )}
          <span>{audioIsolation.mediaKeys.enabled ? "Audio Lock" : "Keys Off"}</span>
        </button>

        {!isSignedIn || ytmWindowVisible ? (
          <button
            type="button"
            onClick={onOpenSignIn}
            className="flex h-[30px] cursor-pointer items-center gap-[6px] rounded-full bg-secondary-container px-[12px] text-[12px] font-semibold text-on-secondary-container transition-opacity hover:opacity-90"
          >
            <ExternalLink className="h-[13px] w-[13px]" />
            <span>{ytmWindowVisible ? "Close Sign In" : "Sign In"}</span>
          </button>
        ) : null}

        <button
          type="button"
          onClick={onToggleDarkMode}
          aria-label={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
          className="flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
        >
          {isDarkMode ? <Sun className="h-[15px] w-[15px]" /> : <Moon className="h-[15px] w-[15px]" />}
        </button>

        <div className="ml-[4px] flex items-center gap-[2px]">
          <button
            type="button"
            onClick={handleMinimize}
            aria-label="Minimize"
            className="flex h-[30px] w-[34px] cursor-pointer items-center justify-center rounded-[10px] text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
          >
            <Minus className="h-[14px] w-[14px]" />
          </button>
          <button
            type="button"
            onClick={handleToggleMaximize}
            aria-label={isMaximized ? "Restore" : "Maximize"}
            className="flex h-[30px] w-[34px] cursor-pointer items-center justify-center rounded-[10px] text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
          >
            {isMaximized ? <Minimize2 className="h-[13px] w-[13px]" /> : <Maximize2 className="h-[13px] w-[13px]" />}
          </button>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="flex h-[30px] w-[34px] cursor-pointer items-center justify-center rounded-[10px] text-on-surface-variant transition-colors hover:bg-error hover:text-on-error"
          >
            <X className="h-[15px] w-[15px]" />
          </button>
        </div>
      </div>
    </header>
  );
};

export default TitleBar;
