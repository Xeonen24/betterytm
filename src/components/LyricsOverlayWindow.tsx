import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Lock, LockOpen, X } from "lucide-react";
import {
  readLyricsOverlayConfig,
  type LyricsOverlayConfig,
  type LyricsOverlayPayload,
} from "../services/lyricsOverlay";
import {
  setLyricsOverlayClickThrough,
  setLyricsOverlayVisible,
  subscribeLyricsOverlayClickThrough,
  subscribeLyricsOverlayConfig,
  subscribeLyricsOverlayHoverUnlock,
  subscribeLyricsOverlayState,
} from "../services/ytmBridge";
import { useDynamicTrackTheme } from "../theme/useDynamicTrackTheme";
import ArtworkImage from "./ArtworkImage";

const EMPTY_PAYLOAD: LyricsOverlayPayload = {
  activeLine: "Play a song to show live lyrics",
  nextLine: "",
  lineProgress: 0,
  title: "",
  artist: "",
  artworkUrl: "",
  isPlaying: false,
  isSynced: false,
};

let measureCanvas: HTMLCanvasElement | null = null;

function computeFittedFontSize(
  text: string,
  maxWidthPx: number,
  maxFontSize: number,
  minFontSize: number,
  fontWeight: number
): number {
  if (!text || maxWidthPx <= 40) return maxFontSize;
  if (!measureCanvas) {
    measureCanvas = document.createElement("canvas");
  }
  const context = measureCanvas.getContext("2d");
  if (!context) return maxFontSize;
  context.font = `${fontWeight} ${maxFontSize}px "Plus Jakarta Sans Variable", system-ui, sans-serif`;
  const measuredWidth = context.measureText(text).width;
  if (measuredWidth <= maxWidthPx) return maxFontSize;
  const scaled = (maxFontSize * maxWidthPx) / measuredWidth;
  return Math.max(minFontSize, Math.floor(scaled * 2) / 2);
}

const LyricsOverlayWindow: React.FC = () => {
  const [payload, setPayload] = useState<LyricsOverlayPayload>(EMPTY_PAYLOAD);
  const [config, setConfig] = useState<LyricsOverlayConfig>(readLyricsOverlayConfig);
  const [isHoverUnlockActive, setIsHoverUnlockActive] = useState<boolean>(false);
  const textContainerRef = useRef<HTMLDivElement>(null);
  const [availableTextWidth, setAvailableTextWidth] = useState<number>(520);
  const [activeFontSize, setActiveFontSize] = useState<number>(20);
  const [nextFontSize, setNextFontSize] = useState<number>(12);

  useDynamicTrackTheme(payload.artworkUrl, payload.title, payload.artist, true);

  useEffect(() => {
    let active = true;
    const unlisteners: Array<() => void> = [];

    const bind = async () => {
      const unlistenState = await subscribeLyricsOverlayState((nextPayload) => {
        if (active) setPayload(nextPayload);
      });
      const unlistenConfig = await subscribeLyricsOverlayConfig((nextConfig) => {
        if (active) setConfig(nextConfig);
      });
      const unlistenClick = await subscribeLyricsOverlayClickThrough((enabled) => {
        if (active) {
          setConfig((previous) => ({ ...previous, clickThrough: enabled }));
          if (!enabled) setIsHoverUnlockActive(false);
        }
      });
      const unlistenHoverUnlock = await subscribeLyricsOverlayHoverUnlock((hoverActive) => {
        if (active) setIsHoverUnlockActive(hoverActive);
      });
      unlisteners.push(unlistenState, unlistenConfig, unlistenClick, unlistenHoverUnlock);
    };

    bind();
    return () => {
      active = false;
      for (const unlisten of unlisteners) {
        unlisten();
      }
    };
  }, []);

  const fadedOpacity =
    config.fadeWhenPaused && !payload.isPlaying ? Math.max(0.28, config.opacity * 0.45) : config.opacity;
  const clampedProgress = Math.max(0, Math.min(1, payload.lineProgress || 0));
  const activeText = payload.activeLine || payload.title || "BetterYTM";
  const nextText = payload.nextLine || [payload.title, payload.artist].filter(Boolean).join(" • ");

  useEffect(() => {
    const element = textContainerRef.current;
    if (!element || typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setAvailableTextWidth(entry.contentRect.width);
        }
      }
    });
    observer.observe(element);
    if (element.clientWidth > 0) {
      setAvailableTextWidth(element.clientWidth);
    }
    return () => observer.disconnect();
  }, [config.variant]);

  useLayoutEffect(() => {
    // Leave small right-side breathing room inside rounded cards
    const safeWidth = Math.max(120, availableTextWidth - 8);
    setActiveFontSize(computeFittedFontSize(activeText, safeWidth, 21, 12, 800));
    setNextFontSize(computeFittedFontSize(nextText, safeWidth, 12.5, 10, 600));
  }, [activeText, availableTextWidth, nextText]);

  const renderControls = () => {
    if (config.clickThrough) {
      if (!isHoverUnlockActive) return null;
      return (
        <div className="pointer-events-auto absolute top-[6px] right-[8px] flex items-center gap-[4px] opacity-100">
          <button
            type="button"
            onClick={() => void setLyricsOverlayClickThrough(false)}
            title="Unlock (disable click-through)"
            aria-label="Unlock click-through"
            className="flex h-[24px] cursor-pointer items-center gap-[4px] rounded-full bg-primary px-[9px] text-[11px] font-bold text-on-primary shadow-md hover:opacity-90"
          >
            <LockOpen className="h-[11px] w-[11px]" />
            <span>Unlock</span>
          </button>
          <button
            type="button"
            onClick={() => void setLyricsOverlayVisible(false)}
            title="Hide overlay"
            aria-label="Hide overlay"
            className="flex h-[24px] w-[24px] cursor-pointer items-center justify-center rounded-full bg-surface-container-highest/95 text-on-surface-variant shadow-md hover:bg-error hover:text-on-error"
          >
            <X className="h-[12px] w-[12px]" />
          </button>
        </div>
      );
    }
    return (
      <div className="pointer-events-auto absolute top-[6px] right-[8px] flex items-center gap-[4px] opacity-0 transition-opacity group-hover:opacity-100">
        <button
          type="button"
          onClick={() => void setLyricsOverlayClickThrough(true)}
          title="Lock (click-through)"
          aria-label="Lock click-through"
          className="flex h-[24px] w-[24px] cursor-pointer items-center justify-center rounded-full bg-surface-container-highest/90 text-on-surface-variant hover:text-primary"
        >
          <Lock className="h-[12px] w-[12px]" />
        </button>
        <button
          type="button"
          onClick={() => void setLyricsOverlayVisible(false)}
          title="Hide overlay"
          aria-label="Hide overlay"
          className="flex h-[24px] w-[24px] cursor-pointer items-center justify-center rounded-full bg-surface-container-highest/90 text-on-surface-variant hover:bg-error hover:text-on-error"
        >
          <X className="h-[12px] w-[12px]" />
        </button>
      </div>
    );
  };

  const renderVariant = () => {
    if (config.variant === "minimal") {
      return (
        <div
          data-tauri-drag-region
          className="flex h-full w-full flex-col items-center justify-center px-[20px] text-center"
        >
          <p
            data-tauri-drag-region
            className="line-clamp-2 text-[26px] leading-tight font-extrabold tracking-tight text-on-surface drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]"
          >
            {activeText}
          </p>
        </div>
      );
    }

    if (config.variant === "cinema") {
      return (
        <div
          data-tauri-drag-region
          className="flex h-full w-full flex-col items-center justify-center gap-[4px] px-[24px] text-center"
        >
          <p
            data-tauri-drag-region
            className="max-w-full truncate text-[22px] font-extrabold tracking-tight text-on-surface drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]"
          >
            {activeText}
          </p>
          {payload.nextLine ? (
            <p
              data-tauri-drag-region
              className="max-w-full truncate text-[14px] font-semibold text-on-surface-variant drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]"
            >
              {payload.nextLine}
            </p>
          ) : null}
        </div>
      );
    }

    if (config.variant === "accent-card") {
      return (
        <div
          data-tauri-drag-region
          className="flex h-[82px] w-full items-center gap-[14px] rounded-[24px] border border-primary/35 bg-surface-container-low/95 px-[16px] shadow-2xl backdrop-blur-xl"
        >
          <div className="h-[52px] w-[52px] shrink-0 overflow-hidden rounded-[14px] bg-surface-container-highest">
            <ArtworkImage
              src={payload.artworkUrl}
              alt={payload.title}
              fallbackIconClassName="h-[22px] w-[22px] text-on-surface-variant"
            />
          </div>
          <div data-tauri-drag-region className="min-w-0 flex-1">
            <p
              data-tauri-drag-region
              className="truncate text-[18px] leading-snug font-extrabold text-primary"
            >
              {activeText}
            </p>
            <p data-tauri-drag-region className="truncate text-[12px] font-semibold text-on-surface-variant">
              {payload.nextLine || [payload.title, payload.artist].filter(Boolean).join(" • ")}
            </p>
          </div>
        </div>
      );
    }

    if (config.variant === "karaoke") {
      return (
        <div
          data-tauri-drag-region
          className="flex h-[82px] w-full items-center gap-[14px] rounded-[24px] border border-primary/35 bg-surface-container-low/95 px-[16px] shadow-2xl backdrop-blur-xl"
        >
          <div
            data-tauri-drag-region
            className="h-[50px] w-[50px] shrink-0 overflow-hidden rounded-[14px] bg-surface-container-highest shadow-sm"
          >
            <img
              src="/app-icon.png"
              alt="BetterYTM"
              draggable={false}
              data-tauri-drag-region
              className="h-full w-full object-cover"
            />
          </div>
          <div ref={textContainerRef} data-tauri-drag-region className="min-w-0 flex-1">
            {payload.isSynced ? (
              <div
                data-tauri-drag-region
                className="relative inline-block max-w-full overflow-hidden align-top whitespace-nowrap"
              >
                <span
                  data-tauri-drag-region
                  style={{ fontSize: `${activeFontSize}px` }}
                  className="block truncate leading-snug font-extrabold text-on-surface/35"
                >
                  {activeText}
                </span>
                <span
                  data-tauri-drag-region
                  aria-hidden="true"
                  style={{
                    fontSize: `${activeFontSize}px`,
                    clipPath: `inset(0 ${(1 - clampedProgress) * 100}% 0 0)`,
                  }}
                  className="absolute inset-0 block truncate leading-snug font-extrabold text-primary transition-[clip-path] duration-100 ease-linear"
                >
                  {activeText}
                </span>
              </div>
            ) : (
              <p
                data-tauri-drag-region
                style={{ fontSize: `${activeFontSize}px` }}
                className="truncate leading-snug font-extrabold text-on-surface"
              >
                {activeText}
              </p>
            )}
            <p
              data-tauri-drag-region
              style={{ fontSize: `${nextFontSize}px` }}
              className="mt-[2px] truncate font-semibold text-on-surface-variant"
            >
              {nextText}
            </p>
          </div>
        </div>
      );
    }

    return (
      <div
        data-tauri-drag-region
        className="relative flex h-[68px] max-w-full flex-col items-center justify-center overflow-hidden rounded-full border border-outline-variant/50 bg-surface-container-low/90 px-[28px] shadow-2xl backdrop-blur-xl"
      >
        <p data-tauri-drag-region className="max-w-full truncate text-[19px] font-extrabold text-on-surface">
          {activeText}
        </p>
        {payload.isSynced ? (
          <div className="absolute right-0 bottom-0 left-0 h-[3px] bg-surface-container-highest/60">
            <div
              className="h-full bg-primary transition-[width] duration-100 ease-linear"
              style={{ width: `${Math.round(clampedProgress * 100)}%` }}
            />
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div
      style={{ opacity: fadedOpacity }}
      className="group relative flex h-screen w-screen items-center justify-center bg-transparent px-[14px] py-[10px] transition-opacity duration-300 select-none"
    >
      {renderVariant()}
      {renderControls()}
    </div>
  );
};

export default LyricsOverlayWindow;
