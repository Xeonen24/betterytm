export interface EqPreset {
  name: string;
  bands: number[];
  bassBoost: number;
}

export interface AudioFxSettings {
  enabled: boolean;
  preset: string;
  bands: number[];
  bassBoost: number;
}

export const EQ_BAND_LABELS: string[] = [
  "32",
  "64",
  "125",
  "250",
  "500",
  "1k",
  "2k",
  "4k",
  "8k",
  "16k",
];

export const EQ_PRESETS: EqPreset[] = [
  { name: "Flat", bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], bassBoost: 0 },
  { name: "Bass Boost", bands: [6, 5, 4, 2, 0, 0, 0, 1, 1, 1], bassBoost: 4 },
  { name: "Vocal", bands: [-2, -2, 0, 2, 4, 5, 4, 2, 0, -1], bassBoost: 0 },
  { name: "Electronic", bands: [5, 4, 2, 0, -1, 1, 2, 3, 4, 4], bassBoost: 3 },
  { name: "Rock", bands: [4, 3, 1, -1, -1, 1, 3, 4, 4, 3], bassBoost: 2 },
  { name: "Pop", bands: [-1, 1, 3, 4, 3, 1, -1, 0, 2, 2], bassBoost: 1 },
  { name: "Classical", bands: [0, 0, 0, 0, 0, 0, -2, -2, -1, 1], bassBoost: 0 },
  { name: "Jazz", bands: [3, 2, 1, 2, -1, -1, 0, 1, 2, 3], bassBoost: 1 },
  { name: "Late Night", bands: [2, 2, 1, 0, 0, 1, 1, 0, -2, -3], bassBoost: 1 },
];

const AUDIO_FX_STORAGE_KEY = "betterytm.audioFx";

export const DEFAULT_AUDIO_FX: AudioFxSettings = {
  enabled: false,
  preset: "Flat",
  bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  bassBoost: 0,
};

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

export function readAudioFxSettings(): AudioFxSettings {
  try {
    const raw = window.localStorage.getItem(AUDIO_FX_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_FX, bands: DEFAULT_AUDIO_FX.bands.slice() };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return { ...DEFAULT_AUDIO_FX, bands: DEFAULT_AUDIO_FX.bands.slice() };
    }
    const record = parsed as Partial<Record<keyof AudioFxSettings, unknown>>;
    const rawBands = Array.isArray(record.bands) ? record.bands : [];
    const bands = EQ_BAND_LABELS.map((_label, index) => clampNumber(rawBands[index], -12, 12, 0));
    const presetName = typeof record.preset === "string" && record.preset.trim() ? record.preset : "Flat";
    return {
      enabled: typeof record.enabled === "boolean" ? record.enabled : false,
      preset: presetName,
      bands,
      bassBoost: clampNumber(record.bassBoost, 0, 10, 0),
    };
  } catch (error) {
    console.warn("Failed to read audio FX settings:", error);
    return { ...DEFAULT_AUDIO_FX, bands: DEFAULT_AUDIO_FX.bands.slice() };
  }
}

export function saveAudioFxSettings(settings: AudioFxSettings): void {
  try {
    window.localStorage.setItem(AUDIO_FX_STORAGE_KEY, JSON.stringify(settings));
  } catch (error) {
    console.warn("Failed to save audio FX settings:", error);
  }
}
