export type ThemePreference = "dark" | "light" | "system";

export interface AppSettings {
  themePreference: ThemePreference;
  closeToTray: boolean;
  trackToasts: boolean;
  discordPresence: boolean;
}

const THEME_STORAGE_KEY = "betterytm.theme";
const SETTINGS_STORAGE_KEY = "betterytm.settings";

const DEFAULT_SETTINGS: AppSettings = {
  themePreference: "dark",
  closeToTray: false,
  trackToasts: false,
  discordPresence: false,
};

function readThemePreference(): ThemePreference {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "dark" || saved === "light" || saved === "system") return saved;
  } catch (error) {
    console.warn("Failed to read theme preference:", error);
  }
  return DEFAULT_SETTINGS.themePreference;
}

function readStoredToggles(): Partial<Record<keyof AppSettings, unknown>> {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(SETTINGS_STORAGE_KEY) ?? "{}");
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch (error) {
    console.warn("Failed to read settings:", error);
    return {};
  }
}

function readToggle(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

export function readAppSettings(): AppSettings {
  const stored = readStoredToggles();
  return {
    themePreference: readThemePreference(),
    closeToTray: readToggle(stored.closeToTray, DEFAULT_SETTINGS.closeToTray),
    trackToasts: readToggle(stored.trackToasts, DEFAULT_SETTINGS.trackToasts),
    discordPresence: readToggle(stored.discordPresence, DEFAULT_SETTINGS.discordPresence),
  };
}

export function saveAppSettings(settings: AppSettings): void {
  const { themePreference, ...toggles } = settings;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, themePreference);
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(toggles));
  } catch (error) {
    console.warn("Failed to save settings:", error);
  }
}
