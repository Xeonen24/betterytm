export type LyricsOverlayVariant =
  | "minimal"
  | "glass-pill"
  | "cinema"
  | "accent-card"
  | "karaoke";

export interface LyricsOverlayVariantOption {
  id: LyricsOverlayVariant;
  label: string;
  description: string;
}

export interface LyricsOverlayConfig {
  variant: LyricsOverlayVariant;
  opacity: number;
  fadeWhenPaused: boolean;
  clickThrough: boolean;
}

export interface LyricsOverlayPayload {
  activeLine: string;
  nextLine: string;
  lineProgress: number;
  title: string;
  artist: string;
  artworkUrl: string;
  isPlaying: boolean;
  isSynced: boolean;
}

export const LYRICS_OVERLAY_VARIANTS: LyricsOverlayVariantOption[] = [
  { id: "minimal", label: "Minimal Text", description: "Transparent bold shadowed line over games or video" },
  { id: "glass-pill", label: "Glass Pill", description: "Translucent rounded bar with subtle progress underline" },
  { id: "cinema", label: "Dual-Line Cinema", description: "Subtitle style showing active and upcoming line" },
  { id: "accent-card", label: "Accent Card", description: "Artwork thumbnail, title, and tinted lyric card" },
  { id: "karaoke", label: "Karaoke Card", description: "BetterYTM logo, karaoke sweep, and next-line preview" },
];

export const DEFAULT_LYRICS_OVERLAY_CONFIG: LyricsOverlayConfig = {
  variant: "karaoke",
  opacity: 0.92,
  fadeWhenPaused: true,
  clickThrough: false,
};

const OVERLAY_CONFIG_KEY = "betterytm.lyricsOverlay";

export function readLyricsOverlayConfig(): LyricsOverlayConfig {
  try {
    const raw = window.localStorage.getItem(OVERLAY_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_LYRICS_OVERLAY_CONFIG };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return { ...DEFAULT_LYRICS_OVERLAY_CONFIG };
    const record = parsed as Partial<LyricsOverlayConfig>;
    const validVariant = LYRICS_OVERLAY_VARIANTS.some((item) => item.id === record.variant)
      ? (record.variant as LyricsOverlayVariant)
      : DEFAULT_LYRICS_OVERLAY_CONFIG.variant;
    const opacity =
      typeof record.opacity === "number" && Number.isFinite(record.opacity)
        ? Math.max(0.35, Math.min(1, record.opacity))
        : DEFAULT_LYRICS_OVERLAY_CONFIG.opacity;
    return {
      variant: validVariant,
      opacity,
      fadeWhenPaused:
        typeof record.fadeWhenPaused === "boolean"
          ? record.fadeWhenPaused
          : DEFAULT_LYRICS_OVERLAY_CONFIG.fadeWhenPaused,
      clickThrough:
        typeof record.clickThrough === "boolean"
          ? record.clickThrough
          : DEFAULT_LYRICS_OVERLAY_CONFIG.clickThrough,
    };
  } catch (error) {
    console.warn("Failed to read lyrics overlay config:", error);
    return { ...DEFAULT_LYRICS_OVERLAY_CONFIG };
  }
}

export function saveLyricsOverlayConfig(config: LyricsOverlayConfig): void {
  try {
    window.localStorage.setItem(OVERLAY_CONFIG_KEY, JSON.stringify(config));
  } catch (error) {
    console.warn("Failed to save lyrics overlay config:", error);
  }
}
