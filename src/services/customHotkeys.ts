export type CustomHotkeyAction =
  | "playPause"
  | "next"
  | "previous"
  | "like"
  | "toggleMute"
  | "volumeUp"
  | "volumeDown"
  | "seekForward"
  | "seekBackward"
  | "toggleLyricsOverlay"
  | "toggleLauncher";

export interface CustomHotkeyDefinition {
  action: CustomHotkeyAction;
  label: string;
}

export interface CustomHotkeyBinding {
  action: CustomHotkeyAction;
  shortcut: string;
}

export interface CustomHotkeyStatus {
  action: string;
  shortcut: string;
  registered: boolean;
  error: string | null;
}

export type CustomHotkeyMap = Record<CustomHotkeyAction, string>;

export const CUSTOM_HOTKEY_DEFINITIONS: CustomHotkeyDefinition[] = [
  { action: "playPause", label: "Play / Pause" },
  { action: "next", label: "Next Track" },
  { action: "previous", label: "Previous Track" },
  { action: "like", label: "Like Current Song" },
  { action: "toggleMute", label: "Mute / Unmute" },
  { action: "volumeUp", label: "Volume +5%" },
  { action: "volumeDown", label: "Volume -5%" },
  { action: "seekForward", label: "Seek +10s" },
  { action: "seekBackward", label: "Seek -10s" },
  { action: "toggleLyricsOverlay", label: "Toggle Lyrics Overlay" },
  { action: "toggleLauncher", label: "Toggle Quick Search Launcher" },
];

const HOTKEYS_STORAGE_KEY = "betterytm.customHotkeys";

export const EMPTY_CUSTOM_HOTKEYS: CustomHotkeyMap = {
  playPause: "",
  next: "",
  previous: "",
  like: "",
  toggleMute: "",
  volumeUp: "",
  volumeDown: "",
  seekForward: "",
  seekBackward: "",
  toggleLyricsOverlay: "",
  toggleLauncher: "",
};

export function readCustomHotkeys(): CustomHotkeyMap {
  try {
    const raw = window.localStorage.getItem(HOTKEYS_STORAGE_KEY);
    if (!raw) return { ...EMPTY_CUSTOM_HOTKEYS };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return { ...EMPTY_CUSTOM_HOTKEYS };
    const record = parsed as Partial<Record<CustomHotkeyAction, unknown>>;
    const result: CustomHotkeyMap = { ...EMPTY_CUSTOM_HOTKEYS };
    for (const definition of CUSTOM_HOTKEY_DEFINITIONS) {
      const value = record[definition.action];
      if (typeof value === "string") {
        result[definition.action] = value.trim();
      }
    }
    return result;
  } catch (error) {
    console.warn("Failed to read custom hotkeys:", error);
    return { ...EMPTY_CUSTOM_HOTKEYS };
  }
}

export function saveCustomHotkeys(hotkeys: CustomHotkeyMap): void {
  try {
    window.localStorage.setItem(HOTKEYS_STORAGE_KEY, JSON.stringify(hotkeys));
  } catch (error) {
    console.warn("Failed to save custom hotkeys:", error);
  }
}

export function hotkeysToBindings(hotkeys: CustomHotkeyMap): CustomHotkeyBinding[] {
  return CUSTOM_HOTKEY_DEFINITIONS.map((definition) => ({
    action: definition.action,
    shortcut: hotkeys[definition.action].trim(),
  })).filter((entry) => entry.shortcut.length > 0);
}

const KEY_CODE_TO_ACCELERATOR: Record<string, string> = {
  Space: "Space",
  ArrowUp: "ArrowUp",
  ArrowDown: "ArrowDown",
  ArrowLeft: "ArrowLeft",
  ArrowRight: "ArrowRight",
  Enter: "Enter",
  Backspace: "Backspace",
  Delete: "Delete",
  Home: "Home",
  End: "End",
  PageUp: "PageUp",
  PageDown: "PageDown",
  Comma: "Comma",
  Period: "Period",
  Slash: "Slash",
  Semicolon: "Semicolon",
  Quote: "Quote",
  BracketLeft: "BracketLeft",
  BracketRight: "BracketRight",
  Minus: "Minus",
  Equal: "Equal",
  Backslash: "Backslash",
  Backquote: "Backquote",
};

export function formatKeyboardEventToShortcut(event: KeyboardEvent): string | null {
  const ignoredKeys = new Set(["Control", "Shift", "Alt", "Meta"]);
  if (ignoredKeys.has(event.key)) return null;

  const modifiers: string[] = [];
  if (event.ctrlKey) modifiers.push("CommandOrControl");
  if (event.altKey) modifiers.push("Alt");
  if (event.shiftKey) modifiers.push("Shift");
  if (event.metaKey) modifiers.push("Super");

  // Require at least one modifier for global hotkeys so normal typing isn't captured
  if (modifiers.length === 0) return null;

  let mainKey = "";
  if (KEY_CODE_TO_ACCELERATOR[event.code]) {
    mainKey = KEY_CODE_TO_ACCELERATOR[event.code];
  } else if (event.code.startsWith("Key") && event.code.length === 4) {
    mainKey = event.code.slice(3).toUpperCase();
  } else if (event.code.startsWith("Digit") && event.code.length === 6) {
    mainKey = event.code.slice(5);
  } else if (/^F([1-9]|1[0-9]|2[0-4])$/.test(event.key)) {
    mainKey = event.key;
  } else {
    return null;
  }

  return [...modifiers, mainKey].join("+");
}

export function formatShortcutLabel(shortcut: string): string {
  if (!shortcut) return "Unbound";
  return shortcut
    .replace("CommandOrControl", "Ctrl")
    .replace("Super", "Win")
    .replace("ArrowLeft", "←")
    .replace("ArrowRight", "→")
    .replace("ArrowUp", "↑")
    .replace("ArrowDown", "↓")
    .replace(/\+/g, " + ");
}
