import React, { useState } from "react";
import { motion } from "motion/react";
import {
  Check,
  Copy,
  Gamepad2,
  Keyboard,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  VolumeX,
  X,
} from "lucide-react";
import type { AudioIsolationStatus } from "../types/player";

interface AudioIsolationModalProps {
  status: AudioIsolationStatus;
  onClose: () => void;
  onToggleMediaKeys: (enabled: boolean) => void;
  onRebindMediaKeys: () => void;
}

interface KeyChipProps {
  label: string;
  locked: boolean;
  enabled: boolean;
}

const KeyChip: React.FC<KeyChipProps> = (props) => {
  const { label, locked, enabled } = props;
  const chipClass = !enabled
    ? "bg-surface-container-high text-on-surface-variant"
    : locked
      ? "bg-primary-container text-on-primary-container"
      : "bg-error text-on-error";

  return (
    <span className={`inline-flex items-center gap-[5px] rounded-full px-[10px] py-[4px] text-[11px] font-bold ${chipClass}`}>
      <span>{label}</span>
      <span className="opacity-80">
        {!enabled ? "Off" : locked ? "Locked" : "Conflict"}
      </span>
    </span>
  );
};

const CHROME_FLAG_URL = "chrome://flags/#hardware-media-key-handling";
const EDGE_FLAG_URL = "edge://flags/#hardware-media-key-handling";

const AudioIsolationModal: React.FC<AudioIsolationModalProps> = (props) => {
  const { status, onClose, onToggleMediaKeys, onRebindMediaKeys } = props;
  const [copiedTarget, setCopiedTarget] = useState<string | null>(null);

  const lockedCount = [
    status.mediaKeys.playPause,
    status.mediaKeys.next,
    status.mediaKeys.previous,
    status.mediaKeys.stop,
  ].filter(Boolean).length;

  const hasConflict = status.mediaKeys.enabled && lockedCount < 4;

  const handleCopyFlag = async (target: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedTarget(target);
      setTimeout(() => setCopiedTarget(null), 1800);
    } catch (_error) {
      // Clipboard API unavailable
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-surface-dim/75 p-[20px] backdrop-blur-sm"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 420, damping: 28 }}
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-[540px] rounded-[28px] border border-outline-variant/60 bg-surface-container-low p-[22px] shadow-2xl"
      >
        <div className="mb-[16px] flex items-start justify-between gap-[12px]">
          <div className="flex items-center gap-[10px]">
            <div
              className={
                hasConflict
                  ? "flex h-[38px] w-[38px] items-center justify-center rounded-[14px] bg-error text-on-error"
                  : "flex h-[38px] w-[38px] items-center justify-center rounded-[14px] bg-primary-container text-on-primary-container"
              }
            >
              {hasConflict ? (
                <ShieldAlert className="h-[20px] w-[20px]" />
              ) : (
                <ShieldCheck className="h-[20px] w-[20px]" />
              )}
            </div>
            <div>
              <h2 className="text-[16px] font-extrabold text-on-surface">
                Audio Isolation &amp; Media Control Pipeline
              </h2>
              <p className="text-[12px] text-on-surface-variant">
                Prevents browser tabs and WebView2 games from hijacking BetterYTM
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Audio Isolation"
            className="flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant transition-colors hover:text-on-surface"
          >
            <X className="h-[15px] w-[15px]" />
          </button>
        </div>

        <div className="flex flex-col gap-[10px]">
          <div className="rounded-[18px] bg-surface-container p-[14px]">
            <div className="flex items-center justify-between gap-[8px]">
              <div className="flex items-center gap-[8px]">
                <Lock className="h-[15px] w-[15px] text-primary" />
                <span className="text-[13px] font-bold text-on-surface">
                  Direct IPC State Lock
                </span>
              </div>
              <span className="rounded-full bg-primary-container px-[10px] py-[2px] text-[11px] font-bold text-on-primary-container">
                {status.directIpcLocked ? "Active" : "Inactive"}
              </span>
            </div>
            <p className="mt-[6px] text-[12px] text-on-surface-variant">
              Main player, floating widget, and taskbar bar ignore Windows GSMTC and accept playback state strictly from the isolated YTM engine webview.
            </p>
          </div>

          <div className="rounded-[18px] bg-surface-container p-[14px]">
            <div className="flex flex-wrap items-center justify-between gap-[8px]">
              <div className="flex items-center gap-[8px]">
                <Keyboard className="h-[15px] w-[15px] text-primary" />
                <span className="text-[13px] font-bold text-on-surface">
                  Global Hardware Media Key Hook
                </span>
              </div>
              <div className="flex items-center gap-[6px]">
                <button
                  type="button"
                  onClick={onRebindMediaKeys}
                  title="Re-acquire hardware media keys"
                  className="flex h-[28px] cursor-pointer items-center gap-[5px] rounded-full bg-surface-container-high px-[10px] text-[11px] font-bold text-on-surface transition-colors hover:bg-surface-container-highest"
                >
                  <RefreshCw className="h-[12px] w-[12px]" />
                  <span>Re-Lock</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleMediaKeys(!status.mediaKeys.enabled)}
                  className={
                    status.mediaKeys.enabled
                      ? "h-[28px] cursor-pointer rounded-full bg-primary-container px-[12px] text-[11px] font-bold text-on-primary-container"
                      : "h-[28px] cursor-pointer rounded-full bg-surface-container-high px-[12px] text-[11px] font-bold text-on-surface-variant"
                  }
                >
                  {status.mediaKeys.enabled ? `Locked (${lockedCount}/4)` : "Disabled"}
                </button>
              </div>
            </div>

            <div className="mt-[10px] flex flex-wrap gap-[6px]">
              <KeyChip
                label="Play / Pause"
                locked={status.mediaKeys.playPause}
                enabled={status.mediaKeys.enabled}
              />
              <KeyChip
                label="Next"
                locked={status.mediaKeys.next}
                enabled={status.mediaKeys.enabled}
              />
              <KeyChip
                label="Previous"
                locked={status.mediaKeys.previous}
                enabled={status.mediaKeys.enabled}
              />
              <KeyChip
                label="Stop"
                locked={status.mediaKeys.stop}
                enabled={status.mediaKeys.enabled}
              />
            </div>

            {hasConflict ? (
              <p className="mt-[8px] text-[11px] text-error">
                Another app (such as Chrome, Edge, or Spotify) currently holds one or more media keys. Close it or click Re-Lock.
              </p>
            ) : null}
          </div>

          <div className="rounded-[18px] bg-surface-container p-[14px]">
            <div className="flex items-center justify-between gap-[8px]">
              <div className="flex items-center gap-[8px]">
                <VolumeX className="h-[15px] w-[15px] text-primary" />
                <span className="text-[13px] font-bold text-on-surface">
                  Non-Engine SMTC Suppression
                </span>
              </div>
              <span className="rounded-full bg-primary-container px-[10px] py-[2px] text-[11px] font-bold text-on-primary-container">
                {status.nonEngineSmtcSuppressed ? "Suppressed" : "Default"}
              </span>
            </div>
            <p className="mt-[6px] text-[12px] text-on-surface-variant">
              UI windows (main, widget, taskbar-bar) launch with{" "}
              <code className="rounded bg-surface-container-high px-[5px] py-[1px] text-[11px] text-on-surface">
                --disable-features=HardwareMediaKeyHandling
              </code>{" "}
              so only the hidden YTM engine registers a Windows media session.
            </p>
          </div>

          <div className="rounded-[18px] bg-surface-container p-[14px]">
            <div className="flex items-center gap-[8px]">
              <Gamepad2 className="h-[15px] w-[15px] text-primary" />
              <span className="text-[13px] font-bold text-on-surface">
                Browser Game Mitigation (Lock Screen Protection)
              </span>
            </div>
            <p className="mt-[6px] text-[12px] text-on-surface-variant">
              To keep Chrome/Edge browser games from claiming Windows&apos; lock screen media card while preserving normal game audio, open the flag below, set{" "}
              <strong className="text-on-surface">Hardware Media Key Handling</strong> to{" "}
              <strong className="text-on-surface">Disabled</strong>, and relaunch the browser:
            </p>
            <div className="mt-[10px] flex flex-wrap gap-[8px]">
              <button
                type="button"
                onClick={() => handleCopyFlag("chrome", CHROME_FLAG_URL)}
                className="flex h-[30px] cursor-pointer items-center gap-[6px] rounded-full bg-secondary-container px-[12px] text-[11px] font-bold text-on-secondary-container transition-opacity hover:opacity-90"
              >
                {copiedTarget === "chrome" ? (
                  <Check className="h-[13px] w-[13px]" />
                ) : (
                  <Copy className="h-[13px] w-[13px]" />
                )}
                <span>{copiedTarget === "chrome" ? "Copied Chrome Flag" : "Copy Chrome Flag"}</span>
              </button>

              <button
                type="button"
                onClick={() => handleCopyFlag("edge", EDGE_FLAG_URL)}
                className="flex h-[30px] cursor-pointer items-center gap-[6px] rounded-full bg-secondary-container px-[12px] text-[11px] font-bold text-on-secondary-container transition-opacity hover:opacity-90"
              >
                {copiedTarget === "edge" ? (
                  <Check className="h-[13px] w-[13px]" />
                ) : (
                  <Copy className="h-[13px] w-[13px]" />
                )}
                <span>{copiedTarget === "edge" ? "Copied Edge Flag" : "Copy Edge Flag"}</span>
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default AudioIsolationModal;
