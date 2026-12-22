import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  AppSnapshot,
  AudioIsolationStatus,
  InnertubeReport,
  PlayerState,
  WidgetMode,
  YtmControlAction,
} from "../types/player";

export async function sendYtmControl(action: YtmControlAction): Promise<void> {
  try {
    await invoke("ytm_control", { action });
  } catch (error) {
    console.error("ytm_control failed:", error);
  }
}

export const YTM_SIGN_IN_URL =
  "https://accounts.google.com/ServiceLogin?ltmpl=music&service=youtube&uilel=3&passive=true&continue=https%3A%2F%2Fmusic.youtube.com%2F";

export const YTM_ACCOUNT_CHOOSER_URL =
  "https://accounts.google.com/AccountChooser?continue=https%3A%2F%2Fmusic.youtube.com%2F";

export const YTM_SIGN_OUT_URL =
  "https://accounts.google.com/Logout?continue=https%3A%2F%2Fmusic.youtube.com%2F";

export async function openYtmSignIn(): Promise<boolean> {
  try {
    await invoke("ytm_navigate", { url: YTM_SIGN_IN_URL });
    return await toggleYtmWindow(true);
  } catch (error) {
    console.error("openYtmSignIn failed:", error);
    return false;
  }
}

export async function openYtmAccountChooser(): Promise<boolean> {
  try {
    await invoke("ytm_navigate", { url: YTM_ACCOUNT_CHOOSER_URL });
    return await toggleYtmWindow(true);
  } catch (error) {
    console.error("openYtmAccountChooser failed:", error);
    return false;
  }
}

export async function openYtmSignOut(): Promise<boolean> {
  try {
    await invoke("ytm_navigate", { url: YTM_SIGN_OUT_URL });
    return await toggleYtmWindow(true);
  } catch (error) {
    console.error("openYtmSignOut failed:", error);
    return false;
  }
}

export async function toggleYtmWindow(visible?: boolean): Promise<boolean> {
  try {
    return await invoke<boolean>("ytm_toggle_window", {
      visible: typeof visible === "boolean" ? visible : null,
    });
  } catch (error) {
    console.error("ytm_toggle_window failed:", error);
    return false;
  }
}

export async function toggleWidgetMode(
  mode?: WidgetMode,
  visible?: boolean
): Promise<boolean> {
  try {
    return await invoke<boolean>("widget_toggle_mode", {
      mode: mode ?? null,
      visible: typeof visible === "boolean" ? visible : null,
    });
  } catch (error) {
    console.error("widget_toggle_mode failed:", error);
    return false;
  }
}

export async function hideWidgetWindow(): Promise<void> {
  try {
    await invoke("widget_hide");
  } catch (error) {
    console.error("widget_hide failed:", error);
  }
}

export async function showMainWindow(): Promise<void> {
  try {
    await invoke("main_show");
  } catch (error) {
    console.error("main_show failed:", error);
  }
}

export async function notifyTaskbarHoverEnter(): Promise<void> {
  try {
    await invoke("taskbar_hover_enter");
  } catch (_error) {
    // Ignore outside Tauri
  }
}

export async function notifyTaskbarHoverLeave(): Promise<void> {
  try {
    await invoke("taskbar_hover_leave");
  } catch (_error) {
    // Ignore outside Tauri
  }
}

export async function setTaskbarHoverPinned(pinned: boolean): Promise<void> {
  try {
    await invoke("taskbar_hover_pin", { pinned });
  } catch (_error) {
    // Ignore outside Tauri
  }
}

export async function toggleTaskbarBar(enabled?: boolean): Promise<boolean> {
  try {
    return await invoke<boolean>("taskbar_bar_toggle", {
      enabled: typeof enabled === "boolean" ? enabled : null,
    });
  } catch (error) {
    console.error("taskbar_bar_toggle failed:", error);
    return false;
  }
}

export async function setMediaKeysEnabled(
  enabled: boolean
): Promise<AudioIsolationStatus | null> {
  try {
    return await invoke<AudioIsolationStatus>("media_keys_set_enabled", { enabled });
  } catch (error) {
    console.error("media_keys_set_enabled failed:", error);
    return null;
  }
}

export async function rebindMediaKeys(): Promise<AudioIsolationStatus | null> {
  try {
    return await invoke<AudioIsolationStatus>("media_keys_rebind");
  } catch (error) {
    console.error("media_keys_rebind failed:", error);
    return null;
  }
}

export async function openInBrowser(url: string): Promise<boolean> {
  try {
    await invoke("open_in_browser", { url });
    return true;
  } catch (error) {
    console.error("open_in_browser failed:", error);
    return false;
  }
}

export async function applyNativeSettings(
  closeToTray: boolean,
  trackToasts: boolean,
  discordPresence: boolean
): Promise<void> {
  try {
    await invoke("app_settings_apply", { closeToTray, trackToasts, discordPresence });
  } catch (error) {
    console.error("app_settings_apply failed:", error);
  }
}

export async function subscribeTaskbarBarEnabled(
  handler: (enabled: boolean) => void
): Promise<UnlistenFn> {
  return listen<boolean>("taskbar-bar-enabled", (event) => {
    handler(event.payload);
  });
}

export async function fetchInitialAppSnapshot(): Promise<AppSnapshot | null> {
  try {
    return await invoke<AppSnapshot>("ytm_get_state");
  } catch (error) {
    console.error("ytm_get_state failed:", error);
    return null;
  }
}

export async function subscribePlayerState(
  handler: (state: PlayerState) => void
): Promise<UnlistenFn> {
  return listen<PlayerState>("ytm-state", (event) => {
    handler(event.payload);
  });
}

export async function subscribeInnertube(
  handler: (report: InnertubeReport) => void
): Promise<UnlistenFn> {
  return listen<InnertubeReport>("ytm-innertube", (event) => {
    handler(event.payload);
  });
}

export async function subscribeYtmWindowVisibility(
  handler: (visible: boolean) => void
): Promise<UnlistenFn> {
  return listen<boolean>("ytm-window-visibility", (event) => {
    handler(event.payload);
  });
}

export async function subscribeWidgetMode(
  handler: (mode: WidgetMode) => void
): Promise<UnlistenFn> {
  return listen<WidgetMode>("widget-mode", (event) => {
    handler(event.payload);
  });
}

export async function subscribeWidgetVisibility(
  handler: (visible: boolean) => void
): Promise<UnlistenFn> {
  return listen<boolean>("widget-visibility", (event) => {
    handler(event.payload);
  });
}

export async function subscribeAudioIsolation(
  handler: (status: AudioIsolationStatus) => void
): Promise<UnlistenFn> {
  return listen<AudioIsolationStatus>("audio-isolation-status", (event) => {
    handler(event.payload);
  });
}
