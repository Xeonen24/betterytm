import React, { useEffect } from "react";
import { X } from "lucide-react";
import type { AppSettings, ThemePreference } from "../services/appSettings";

interface SettingsModalProps {
  settings: AppSettings;
  taskbarBarEnabled: boolean;
  onChangeSettings: (settings: AppSettings) => void;
  onToggleTaskbarBar: () => void;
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
  { keys: "Esc", action: "Close player" },
  { keys: "?", action: "Settings" },
];

const SettingsModal: React.FC<SettingsModalProps> = (props) => {
  const { settings, taskbarBarEnabled, onChangeSettings, onToggleTaskbarBar, onClose } = props;

  useEffect(() => {
    // Capture phase, so Escape does not also reach the full player underneath
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [onClose]);

  const toggleRows: ToggleRow[] = [
    { label: "Taskbar bar", isOn: taskbarBarEnabled, onToggle: onToggleTaskbarBar },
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
        className="max-h-full w-full max-w-[448px] overflow-y-auto rounded-[28px] border border-outline-variant/50 bg-surface-container-low p-[24px] shadow-2xl"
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

          <div className="space-y-[8px]">
            <span className="block pl-[4px] text-[12px] font-semibold text-on-surface-variant">
              Keyboard shortcuts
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
