import React, { useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  BarChart3,
  ChevronDown,
  Command,
  ExternalLink,
  History,
  Library,
  ListPlus,
  LogOut,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  PanelBottom,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Users,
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
  onSwitchAccount: () => void;
  onSignOut: () => void;
  onOpenLibrary: () => void;
  onOpenHistory: () => void;
  onOpenNewPlaylist: () => void;
  onRefreshLibrary: () => void;
  taskbarBarEnabled: boolean;
  onToggleTaskbarBar: () => void;
  audioIsolation: AudioIsolationStatus;
  onOpenAudioIsolation: () => void;
  onOpenSettings: () => void;
  onOpenAudioFx: () => void;
  onOpenStats: () => void;
  onOpenCommandPalette: () => void;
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
    onSwitchAccount,
    onSignOut,
    onOpenLibrary,
    onOpenHistory,
    onOpenNewPlaylist,
    onRefreshLibrary,
    taskbarBarEnabled,
    onToggleTaskbarBar,
    audioIsolation,
    onOpenAudioIsolation,
    onOpenSettings,
    onOpenAudioFx,
    onOpenStats,
    onOpenCommandPalette,
  } = props;

  const lockedKeysCount = [
    audioIsolation.mediaKeys.playPause,
    audioIsolation.mediaKeys.next,
    audioIsolation.mediaKeys.previous,
    audioIsolation.mediaKeys.stop,
  ].filter(Boolean).length;
  const hasKeyConflict = audioIsolation.mediaKeys.enabled && lockedKeysCount < 4;

  const [isMaximized, setIsMaximized] = useState<boolean>(false);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState<boolean>(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isAccountMenuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        setIsAccountMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setIsAccountMenuOpen(false);
      }
    };
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [isAccountMenuOpen]);

  const runAccountAction = (action: () => void) => {
    setIsAccountMenuOpen(false);
    action();
  };

  useEffect(() => {
    let active = true;
    let unlistenResize: (() => void) | null = null;
    const appWindow = getCurrentWindow();

    const syncMaximized = async () => {
      try {
        const maximized = await appWindow.isMaximized();
        if (active) setIsMaximized(maximized);
      } catch (_error) {
        // Ignore in non-Tauri browser preview
      }
    };

    const bindResize = async () => {
      await syncMaximized();
      try {
        const unlisten = await appWindow.onResized(() => {
          syncMaximized();
        });
        if (active) {
          unlistenResize = unlisten;
        } else {
          unlisten();
        }
      } catch (_error) {
        // Ignore in non-Tauri browser preview
      }
    };

    bindResize();
    return () => {
      active = false;
      if (unlistenResize) {
        unlistenResize();
      }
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
        <img
          src="/app-icon.png"
          alt="BetterYTM"
          className="h-[26px] w-[26px] shrink-0 rounded-[7px]"
          draggable={false}
          data-tauri-drag-region
        />
        <span data-tauri-drag-region className="text-[14px] font-bold tracking-tight text-on-surface">
          BetterYTM
        </span>
        {engineReady && isSignedIn ? (
          <div ref={accountMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setIsAccountMenuOpen((previous) => !previous)}
              aria-haspopup="menu"
              aria-expanded={isAccountMenuOpen}
              className="flex cursor-pointer items-center gap-[6px] rounded-full bg-surface-container-high py-[2px] pr-[8px] pl-[3px] text-[11px] font-semibold text-on-surface transition-colors hover:bg-surface-container-highest"
            >
              {accountAvatarUrl ? (
                <span className="h-[20px] w-[20px] shrink-0 overflow-hidden rounded-full bg-surface-container-highest">
                  <ArtworkImage
                    src={accountAvatarUrl}
                    alt={accountName || "Account"}
                    fallbackIconClassName="h-[11px] w-[11px] text-on-surface-variant"
                  />
                </span>
              ) : (
                <span className="flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-full bg-primary-container text-[10px] font-bold text-on-primary-container">
                  {(accountName || "Y").slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="max-w-[140px] truncate">{accountName || "Signed In"}</span>
              <ChevronDown
                className={
                  isAccountMenuOpen
                    ? "h-[12px] w-[12px] shrink-0 rotate-180 text-on-surface-variant transition-transform"
                    : "h-[12px] w-[12px] shrink-0 text-on-surface-variant transition-transform"
                }
              />
            </button>

            {isAccountMenuOpen ? (
              <div
                role="menu"
                className="absolute top-[calc(100%+8px)] left-0 z-50 w-[232px] overflow-hidden rounded-[20px] border border-outline-variant/40 bg-surface-container-high p-[6px] shadow-xl"
              >
                <div className="flex items-center gap-[10px] px-[10px] py-[8px]">
                  {accountAvatarUrl ? (
                    <span className="h-[34px] w-[34px] shrink-0 overflow-hidden rounded-full bg-surface-container-highest">
                      <ArtworkImage
                        src={accountAvatarUrl}
                        alt={accountName || "Account"}
                        fallbackIconClassName="h-[15px] w-[15px] text-on-surface-variant"
                      />
                    </span>
                  ) : (
                    <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-primary-container text-[13px] font-bold text-on-primary-container">
                      {(accountName || "Y").slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-bold text-on-surface">
                      {accountName || "Signed In"}
                    </div>
                    <div className="truncate text-[11px] text-on-surface-variant">
                      YouTube Music account
                    </div>
                  </div>
                </div>

                <div className="my-[4px] h-[1px] bg-outline-variant/35" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runAccountAction(onOpenLibrary)}
                  className="flex w-full cursor-pointer items-center gap-[10px] rounded-[12px] px-[10px] py-[8px] text-[12px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
                >
                  <Library className="h-[14px] w-[14px] text-on-surface-variant" />
                  <span>Library</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runAccountAction(onOpenHistory)}
                  className="flex w-full cursor-pointer items-center gap-[10px] rounded-[12px] px-[10px] py-[8px] text-[12px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
                >
                  <History className="h-[14px] w-[14px] text-on-surface-variant" />
                  <span>History</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runAccountAction(onOpenNewPlaylist)}
                  className="flex w-full cursor-pointer items-center gap-[10px] rounded-[12px] px-[10px] py-[8px] text-[12px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
                >
                  <ListPlus className="h-[14px] w-[14px] text-on-surface-variant" />
                  <span>New playlist</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runAccountAction(onRefreshLibrary)}
                  className="flex w-full cursor-pointer items-center gap-[10px] rounded-[12px] px-[10px] py-[8px] text-[12px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
                >
                  <RefreshCw className="h-[14px] w-[14px] text-on-surface-variant" />
                  <span>Refresh library</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runAccountAction(onToggleTaskbarBar)}
                  className="flex w-full cursor-pointer items-center justify-between rounded-[12px] px-[10px] py-[8px] text-[12px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
                >
                  <span className="flex items-center gap-[10px]">
                    <PanelBottom className="h-[14px] w-[14px] text-on-surface-variant" />
                    <span>Taskbar bar</span>
                  </span>
                  <span className="text-[11px] font-semibold text-on-surface-variant">
                    {taskbarBarEnabled ? "On" : "Off"}
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runAccountAction(onOpenAudioFx)}
                  className="flex w-full cursor-pointer items-center gap-[10px] rounded-[12px] px-[10px] py-[8px] text-[12px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
                >
                  <SlidersHorizontal className="h-[14px] w-[14px] text-on-surface-variant" />
                  <span>Equalizer &amp; Audio</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runAccountAction(onOpenStats)}
                  className="flex w-full cursor-pointer items-center gap-[10px] rounded-[12px] px-[10px] py-[8px] text-[12px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
                >
                  <BarChart3 className="h-[14px] w-[14px] text-on-surface-variant" />
                  <span>Listening Stats</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runAccountAction(onOpenSettings)}
                  className="flex w-full cursor-pointer items-center gap-[10px] rounded-[12px] px-[10px] py-[8px] text-[12px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
                >
                  <Settings className="h-[14px] w-[14px] text-on-surface-variant" />
                  <span>Settings</span>
                </button>

                <div className="my-[4px] h-[1px] bg-outline-variant/35" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runAccountAction(onSwitchAccount)}
                  className="flex w-full cursor-pointer items-center gap-[10px] rounded-[12px] px-[10px] py-[8px] text-[12px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
                >
                  <Users className="h-[14px] w-[14px] text-on-surface-variant" />
                  <span>Switch account</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runAccountAction(onSignOut)}
                  className="flex w-full cursor-pointer items-center gap-[10px] rounded-[12px] px-[10px] py-[8px] text-[12px] font-medium text-error transition-colors hover:bg-error/15"
                >
                  <LogOut className="h-[14px] w-[14px]" />
                  <span>Sign out</span>
                </button>
              </div>
            ) : null}
          </div>
        ) : engineReady ? (
          <button
            type="button"
            onClick={onOpenSignIn}
            className="cursor-pointer rounded-full bg-surface-container-high px-[9px] py-[3px] text-[11px] font-medium text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
          >
            Guest
          </button>
        ) : (
          <span className="flex items-center gap-[6px] rounded-full border border-outline-variant/40 bg-surface-container-high/80 px-[9px] py-[2px] text-[11px] font-medium text-on-surface-variant">
            <span className="h-[6px] w-[6px] animate-pulse rounded-full bg-primary" />
            <span>Connecting</span>
          </span>
        )}
      </div>

      <div className="flex items-center gap-[6px]">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Command Palette"
          title="Command Palette (Ctrl+Shift+P)"
          className="flex h-[30px] cursor-pointer items-center gap-[6px] rounded-full border border-outline-variant/40 bg-surface-container-high/80 px-[10px] text-[12px] font-medium text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
        >
          <Command className="h-[13px] w-[13px]" />
          <span className="hidden sm:inline">Commands</span>
        </button>

        <button
          type="button"
          onClick={onOpenStats}
          aria-label="Listening Stats"
          title="Listening Stats"
          className="flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
        >
          <BarChart3 className="h-[15px] w-[15px]" />
        </button>

        <button
          type="button"
          onClick={onOpenAudioFx}
          aria-label="Equalizer and Audio"
          title="Equalizer & Bass Boost"
          className="flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
        >
          <SlidersHorizontal className="h-[15px] w-[15px]" />
        </button>

        <button
          type="button"
          onClick={onOpenAudioIsolation}
          title={
            hasKeyConflict
              ? `Audio Isolation — ${lockedKeysCount}/4 media keys locked (click to inspect)`
              : "Audio Isolation & Media Key Lock"
          }
          className={
            hasKeyConflict
              ? "flex h-[30px] cursor-pointer items-center gap-[6px] rounded-full border border-error/30 bg-error/15 px-[10px] text-[12px] font-semibold text-error transition-colors hover:bg-error/25"
              : audioIsolation.mediaKeys.enabled
                ? "flex h-[30px] cursor-pointer items-center gap-[6px] rounded-full border border-outline-variant/40 bg-surface-container-high/80 px-[10px] text-[12px] font-medium text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
                : "flex h-[30px] cursor-pointer items-center gap-[6px] rounded-full border border-outline-variant/30 bg-surface-container-high/50 px-[10px] text-[12px] font-medium text-on-surface-variant/80 transition-colors hover:bg-surface-container-high hover:text-on-surface"
          }
        >
          {hasKeyConflict ? (
            <ShieldAlert className="h-[13px] w-[13px]" />
          ) : (
            <ShieldCheck
              className={
                audioIsolation.mediaKeys.enabled
                  ? "h-[13px] w-[13px] text-primary"
                  : "h-[13px] w-[13px]"
              }
            />
          )}
          <span>
            {hasKeyConflict
              ? `Keys ${lockedKeysCount}/4`
              : audioIsolation.mediaKeys.enabled
                ? "Audio Lock"
                : "Keys Off"}
          </span>
        </button>

        {!isSignedIn || ytmWindowVisible ? (
          <button
            type="button"
            onClick={onOpenSignIn}
            className="flex h-[30px] cursor-pointer items-center gap-[6px] rounded-full border border-outline-variant/50 bg-surface-container-high px-[11px] text-[12px] font-semibold text-on-surface transition-colors hover:bg-surface-container-highest"
          >
            <ExternalLink className="h-[13px] w-[13px]" />
            <span>{ytmWindowVisible ? "Close Sign In" : "Sign In"}</span>
          </button>
        ) : null}

        {!(engineReady && isSignedIn) ? (
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
            title="Settings"
            className="flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
          >
            <Settings className="h-[15px] w-[15px]" />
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

        <div className="mx-[4px] h-[16px] w-[1px] bg-outline-variant/40" />

        <div className="flex items-center gap-[2px]">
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
