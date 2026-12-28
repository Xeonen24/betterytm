import React, { useEffect, useRef, useState } from "react";
import { Download, Upload, X } from "lucide-react";
import type { AppSettings, ThemePreference } from "../services/appSettings";
import {
  downloadLocalBackupFile,
  restoreLocalBackup,
} from "../services/localBackup";
import {
  CUSTOM_HOTKEY_DEFINITIONS,
  formatKeyboardEventToShortcut,
  formatShortcutLabel,
  type CustomHotkeyAction,
  type CustomHotkeyMap,
  type CustomHotkeyStatus,
} from "../services/customHotkeys";
import {
  LYRICS_OVERLAY_VARIANTS,
  type LyricsOverlayConfig,
} from "../services/lyricsOverlay";

interface SettingsModalProps {
  settings: AppSettings;
  taskbarBarEnabled: boolean;
  lyricsOverlayVisible: boolean;
  lyricsOverlayConfig: LyricsOverlayConfig;
  customHotkeys: CustomHotkeyMap;
  customHotkeyStatuses: CustomHotkeyStatus[];
  onChangeSettings: (settings: AppSettings) => void;
  onToggleTaskbarBar: () => void;
  onToggleLyricsOverlay: () => void;
  onChangeLyricsOverlayConfig: (config: LyricsOverlayConfig) => void;
  onChangeCustomHotkeys: (hotkeys: CustomHotkeyMap) => void;
  onBackupRestored: (restoredCount: number) => void;
  onClose: () => void;
}

interface ThemeOption {
  value: ThemePreference;
  label: string;
}

interface ToggleRow {
  label: string;
  isOn: boolean;
  onToggle: () => void;
}

interface Shortcut {
  keys: string;
  action: string;
}

const THEME_OPTIONS: ThemeOption[] = [
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
  { value: "system", label: "System" },
];

const SHORTCUTS: Shortcut[] = [
  { keys: "Space", action: "Play / pause" },
  { keys: "← →", action: "Seek 5 seconds" },
  { keys: "↑ ↓", action: "Volume up / down" },
  { keys: "N / P", action: "Next / previous track" },
  { keys: "M", action: "Mute" },
  { keys: "L", action: "Like" },
  { keys: "/ or Ctrl+K", action: "Search" },
  { keys: "Ctrl+Shift+P", action: "Command palette" },
  { keys: "Esc", action: "Close player" },
  { keys: "?", action: "Settings" },
];

const SettingsModal: React.FC<SettingsModalProps> = (props) => {
  const {
    settings,
    taskbarBarEnabled,
    lyricsOverlayVisible,
    lyricsOverlayConfig,
    customHotkeys,
    customHotkeyStatuses,
    onChangeSettings,
    onToggleTaskbarBar,
    onToggleLyricsOverlay,
    onChangeLyricsOverlayConfig,
    onChangeCustomHotkeys,
    onBackupRestored,
    onClose,
  } = props;

  const [recordingAction, setRecordingAction] = useState<CustomHotkeyAction | null>(null);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [backupIsError, setBackupIsError] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExportBackup = () => {
    try {
      const fileName = downloadLocalBackupFile();
      setBackupIsError(false);
      setBackupMessage(`Saved ${fileName}`);
    } catch (error) {
      setBackupIsError(true);
      setBackupMessage(error instanceof Error ? error.message : "Failed to export backup.");
    }
  };

  const handleImportBackupChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const rawText = await file.text();
      const outcome = restoreLocalBackup(rawText);
      if (outcome.error || !outcome.result) {
        setBackupIsError(true);
        setBackupMessage(outcome.error?.message ?? "Failed to restore backup.");
        return;
      }
      onBackupRestored(outcome.result.restoredCount);
      setBackupIsError(false);
      setBackupMessage(`Restored ${outcome.result.restoredCount} local settings groups.`);
    } catch (error) {
      setBackupIsError(true);
      setBackupMessage(error instanceof Error ? error.message : "Could not read backup file.");
    }
  };

  useEffect(() => {
    // Capture phase, so Escape does not also reach the full player underneath
    const handleKeyDown = (event: KeyboardEvent) => {
      if (recordingAction) {
        event.preventDefault();
        event.stopPropagation();
        if (event.key === "Escape") {
          setRecordingAction(null);
          return;
        }
        const formatted = formatKeyboardEventToShortcut(event);
        if (formatted) {
          onChangeCustomHotkeys({ ...customHotkeys, [recordingAction]: formatted });
          setRecordingAction(null);
        }
        return;
      }
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [customHotkeys, onChangeCustomHotkeys, onClose, recordingAction]);

  const toggleRows: ToggleRow[] = [
    { label: "Taskbar bar", isOn: taskbarBarEnabled, onToggle: onToggleTaskbarBar },
    { label: "Floating lyrics overlay", isOn: lyricsOverlayVisible, onToggle: onToggleLyricsOverlay },
    {
      label: "Close to tray",
      isOn: settings.closeToTray,
      onToggle: () => onChangeSettings({ ...settings, closeToTray: !settings.closeToTray }),
    },
    {
      label: "Notify on track change when minimized",
      isOn: settings.trackToasts,
      onToggle: () => onChangeSettings({ ...settings, trackToasts: !settings.trackToasts }),
    },
    {
      label: "Show what I'm listening to on Discord",
      isOn: settings.discordPresence,
      onToggle: () => onChangeSettings({ ...settings, discordPresence: !settings.discordPresence }),
    },
  ];

  const findHotkeyError = (action: CustomHotkeyAction): string | null => {
    const match = customHotkeyStatuses.find((status) => status.action === action);
    return match && !match.registered ? match.error : null;
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-surface-dim/75 p-[20px] backdrop-blur-[2px]"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        className="max-h-full w-full max-w-[560px] overflow-y-auto rounded-[28px] border border-outline-variant/50 bg-surface-container-low p-[24px] shadow-2xl"
      >
        <div className="mb-[20px] flex items-center justify-between gap-[12px]">
          <h2 id="settings-title" className="text-[20px] font-extrabold tracking-tight text-on-surface">
            Settings
          </h2>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            aria-label="Close"
            className="flex h-[34px] w-[34px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
          >
            <X className="h-[16px] w-[16px]" />
          </button>
        </div>

        <div className="space-y-[18px]">
          <div className="space-y-[8px]">
            <span className="block pl-[4px] text-[12px] font-semibold text-on-surface-variant">
              Theme
            </span>
            <div className="grid grid-cols-3 gap-[6px] rounded-[16px] bg-surface-container-high p-[4px]">
              {THEME_OPTIONS.map((option) => {
                const isSelected = settings.themePreference === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => onChangeSettings({ ...settings, themePreference: option.value })}
                    aria-pressed={isSelected}
                    className={
                      isSelected
                        ? "h-[36px] cursor-pointer rounded-[12px] bg-secondary-container text-[12px] font-bold text-on-secondary-container transition-colors"
                        : "h-[36px] cursor-pointer rounded-[12px] text-[12px] font-semibold text-on-surface-variant transition-colors hover:text-on-surface"
                    }
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-[4px]">
            {toggleRows.map((row) => (
              <button
                key={row.label}
                type="button"
                role="switch"
                aria-checked={row.isOn}
                onClick={row.onToggle}
                className="flex w-full cursor-pointer items-center justify-between gap-[12px] rounded-[14px] px-[12px] py-[10px] text-left text-[13px] font-medium text-on-surface transition-colors hover:bg-surface-container-high"
              >
                <span>{row.label}</span>
                <span
                  className={
                    row.isOn
                      ? "flex h-[22px] w-[40px] shrink-0 items-center justify-end rounded-full bg-primary p-[3px]"
                      : "flex h-[22px] w-[40px] shrink-0 items-center justify-start rounded-full bg-surface-container-highest p-[3px]"
                  }
                >
                  <span
                    className={
                      row.isOn
                        ? "h-[16px] w-[16px] rounded-full bg-on-primary"
                        : "h-[16px] w-[16px] rounded-full bg-outline"
                    }
                  />
                </span>
              </button>
            ))}
          </div>

          <div className="space-y-[10px] rounded-[18px] bg-surface-container p-[14px]">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-on-surface">
                Lyrics Overlay Style
              </span>
              <button
                type="button"
                onClick={() =>
                  onChangeLyricsOverlayConfig({
                    ...lyricsOverlayConfig,
                    clickThrough: !lyricsOverlayConfig.clickThrough,
                  })
                }
                className={
                  lyricsOverlayConfig.clickThrough
                    ? "cursor-pointer rounded-full bg-primary px-[10px] py-[4px] text-[11px] font-bold text-on-primary"
                    : "cursor-pointer rounded-full bg-surface-container-high px-[10px] py-[4px] text-[11px] font-semibold text-on-surface-variant hover:text-on-surface"
                }
              >
                {lyricsOverlayConfig.clickThrough ? "Click-through: Locked" : "Click-through: Off"}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-[6px] sm:grid-cols-2">
              {LYRICS_OVERLAY_VARIANTS.map((variant) => {
                const isSelected = lyricsOverlayConfig.variant === variant.id;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() =>
                      onChangeLyricsOverlayConfig({ ...lyricsOverlayConfig, variant: variant.id })
                    }
                    className={
                      isSelected
                        ? "cursor-pointer rounded-[12px] bg-secondary-container p-[10px] text-left text-on-secondary-container"
                        : "cursor-pointer rounded-[12px] bg-surface-container-high p-[10px] text-left text-on-surface hover:bg-surface-container-highest"
                    }
                  >
                    <div className="text-[12px] font-bold">{variant.label}</div>
                    <div className="mt-[2px] text-[10px] opacity-80">{variant.description}</div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-[12px] pt-[2px]">
              <label htmlFor="overlay-opacity-slider" className="text-[11px] font-semibold text-on-surface-variant">
                Opacity ({Math.round(lyricsOverlayConfig.opacity * 100)}%)
              </label>
              <input
                id="overlay-opacity-slider"
                type="range"
                min={35}
                max={100}
                step={5}
                value={Math.round(lyricsOverlayConfig.opacity * 100)}
                onChange={(event) =>
                  onChangeLyricsOverlayConfig({
                    ...lyricsOverlayConfig,
                    opacity: Number(event.target.value) / 100,
                  })
                }
                className="h-[4px] w-[160px] cursor-pointer accent-primary"
              />
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={lyricsOverlayConfig.fadeWhenPaused}
              onClick={() =>
                onChangeLyricsOverlayConfig({
                  ...lyricsOverlayConfig,
                  fadeWhenPaused: !lyricsOverlayConfig.fadeWhenPaused,
                })
              }
              className="flex w-full cursor-pointer items-center justify-between rounded-[10px] px-[6px] py-[6px] text-left text-[12px] font-medium text-on-surface hover:bg-surface-container-high"
            >
              <span>Fade when paused</span>
              <span className="text-[11px] font-bold text-primary">
                {lyricsOverlayConfig.fadeWhenPaused ? "On" : "Off"}
              </span>
            </button>
          </div>

          <div className="space-y-[8px]">
            <span className="block pl-[4px] text-[12px] font-semibold text-on-surface-variant">
              Custom global hotkeys (modifier + key)
            </span>
            <div className="space-y-[6px] rounded-[16px] bg-surface-container-high p-[12px]">
              {CUSTOM_HOTKEY_DEFINITIONS.map((definition) => {
                const isRecording = recordingAction === definition.action;
                const value = customHotkeys[definition.action];
                const errorText = findHotkeyError(definition.action);
                return (
                  <div key={definition.action} className="space-y-[2px]">
                    <div className="flex items-center justify-between gap-[8px]">
                      <span className="text-[12px] font-medium text-on-surface">
                        {definition.label}
                      </span>
                      <div className="flex items-center gap-[6px]">
                        <button
                          type="button"
                          onClick={() =>
                            setRecordingAction(isRecording ? null : definition.action)
                          }
                          className={
                            isRecording
                              ? "cursor-pointer rounded-[8px] bg-primary px-[10px] py-[4px] text-[11px] font-bold text-on-primary"
                              : "cursor-pointer rounded-[8px] bg-surface-container-highest px-[10px] py-[4px] text-[11px] font-semibold text-on-surface hover:bg-secondary-container hover:text-on-secondary-container"
                          }
                        >
                          {isRecording ? "Press keys..." : formatShortcutLabel(value)}
                        </button>
                        {value ? (
                          <button
                            type="button"
                            onClick={() =>
                              onChangeCustomHotkeys({ ...customHotkeys, [definition.action]: "" })
                            }
                            aria-label={`Clear ${definition.label} hotkey`}
                            className="cursor-pointer rounded-[8px] px-[6px] py-[4px] text-[11px] font-semibold text-on-surface-variant hover:bg-error/15 hover:text-error"
                          >
                            Clear
                          </button>
                        ) : null}
                      </div>
                    </div>
                    {errorText ? (
                      <p className="text-[10px] font-semibold text-error">{errorText}</p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-[10px] rounded-[18px] bg-surface-container p-[14px]">
            <div className="flex items-center justify-between gap-[8px]">
              <div>
                <span className="block text-[12px] font-bold text-on-surface">
                  Local Backup & Restore
                </span>
                <span className="block text-[11px] text-on-surface-variant">
                  100% offline JSON file for settings, pins, EQ, hotkeys, overlay & stats
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-[8px]">
              <button
                type="button"
                onClick={handleExportBackup}
                className="inline-flex h-[36px] cursor-pointer items-center gap-[6px] rounded-full bg-secondary-container px-[14px] text-[12px] font-bold text-on-secondary-container transition-colors hover:opacity-90"
              >
                <Download className="h-[14px] w-[14px]" />
                <span>Export Backup</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-[36px] cursor-pointer items-center gap-[6px] rounded-full bg-surface-container-high px-[14px] text-[12px] font-bold text-on-surface transition-colors hover:bg-surface-container-highest"
              >
                <Upload className="h-[14px] w-[14px]" />
                <span>Import Backup</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportBackupChange}
                className="hidden"
              />
            </div>
            {backupMessage ? (
              <p
                className={
                  backupIsError
                    ? "text-[11px] font-semibold text-error"
                    : "text-[11px] font-semibold text-primary"
                }
              >
                {backupMessage}
              </p>
            ) : null}
          </div>

          <div className="space-y-[8px]">
            <span className="block pl-[4px] text-[12px] font-semibold text-on-surface-variant">
              In-app keyboard shortcuts
            </span>
            <dl className="space-y-[6px] rounded-[16px] bg-surface-container-high p-[12px]">
              {SHORTCUTS.map((shortcut) => (
                <div key={shortcut.keys} className="flex items-center justify-between gap-[12px] text-[12px]">
                  <dt className="text-on-surface-variant">{shortcut.action}</dt>
                  <dd className="font-bold text-on-surface">{shortcut.keys}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsModal;
