import {
  Hct,
  MaterialDynamicColors,
  QuantizerCelebi,
  SchemeTonalSpot,
  Score,
  argbFromRgb,
  hexFromArgb,
} from "@material/material-color-utilities";
import { DynamicPaletteTokens } from "../types/player";

export const DEFAULT_SEED_ARGB = 0xffff0033;

const dynamicColors = new MaterialDynamicColors();

interface NeutralSurfaceTokens {
  surface: string;
  surfaceDim: string;
  surfaceBright: string;
  surfaceContainerLowest: string;
  surfaceContainerLow: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  surfaceContainerHighest: string;
  onSurface: string;
  onSurfaceVariant: string;
  outline: string;
  outlineVariant: string;
  error: string;
  onError: string;
}

const GOOGLE_DARK_NEUTRALS: NeutralSurfaceTokens = {
  surface: "#0f0f0f",
  surfaceDim: "#0a0a0a",
  surfaceBright: "#2a2a2d",
  surfaceContainerLowest: "#0a0a0a",
  surfaceContainerLow: "#161618",
  surfaceContainer: "#1c1c1e",
  surfaceContainerHigh: "#252528",
  surfaceContainerHighest: "#303034",
  onSurface: "#f1f1f1",
  onSurfaceVariant: "#aaaaaa",
  outline: "#66666c",
  outlineVariant: "#2e2e32",
  error: "#f28b82",
  onError: "#5f1411",
};

const GOOGLE_LIGHT_NEUTRALS: NeutralSurfaceTokens = {
  surface: "#f8f9fa",
  surfaceDim: "#e8eaed",
  surfaceBright: "#ffffff",
  surfaceContainerLowest: "#ffffff",
  surfaceContainerLow: "#ffffff",
  surfaceContainer: "#f1f3f4",
  surfaceContainerHigh: "#e8eaed",
  surfaceContainerHighest: "#dadce0",
  onSurface: "#202124",
  onSurfaceVariant: "#5f6368",
  outline: "#80868b",
  outlineVariant: "#dadce0",
  error: "#d93025",
  onError: "#ffffff",
};

export function generateExpressivePalette(
  seedArgb: number,
  isDark: boolean
): DynamicPaletteTokens {
  const sourceHct = Hct.fromInt(seedArgb);
  const scheme = new SchemeTonalSpot(sourceHct, isDark, 0.0);
  const neutrals = isDark ? GOOGLE_DARK_NEUTRALS : GOOGLE_LIGHT_NEUTRALS;

  return {
    primary: hexFromArgb(dynamicColors.primary().getArgb(scheme)),
    onPrimary: hexFromArgb(dynamicColors.onPrimary().getArgb(scheme)),
    primaryContainer: hexFromArgb(dynamicColors.primaryContainer().getArgb(scheme)),
    onPrimaryContainer: hexFromArgb(dynamicColors.onPrimaryContainer().getArgb(scheme)),
    secondary: hexFromArgb(dynamicColors.secondary().getArgb(scheme)),
    onSecondary: hexFromArgb(dynamicColors.onSecondary().getArgb(scheme)),
    secondaryContainer: hexFromArgb(dynamicColors.secondaryContainer().getArgb(scheme)),
    onSecondaryContainer: hexFromArgb(dynamicColors.onSecondaryContainer().getArgb(scheme)),
    tertiary: hexFromArgb(dynamicColors.tertiary().getArgb(scheme)),
    onTertiary: hexFromArgb(dynamicColors.onTertiary().getArgb(scheme)),
    tertiaryContainer: hexFromArgb(dynamicColors.tertiaryContainer().getArgb(scheme)),
    onTertiaryContainer: hexFromArgb(dynamicColors.onTertiaryContainer().getArgb(scheme)),
    ...neutrals,
  };
}

export const DEFAULT_DARK_PALETTE: DynamicPaletteTokens = generateExpressivePalette(
  DEFAULT_SEED_ARGB,
  true
);

export function applyPaletteToDocument(palette: DynamicPaletteTokens): void {
  const root = document.documentElement;
  const entries: Array<[string, string]> = [
    ["--md-sys-color-primary", palette.primary],
    ["--md-sys-color-on-primary", palette.onPrimary],
    ["--md-sys-color-primary-container", palette.primaryContainer],
    ["--md-sys-color-on-primary-container", palette.onPrimaryContainer],
    ["--md-sys-color-secondary", palette.secondary],
    ["--md-sys-color-on-secondary", palette.onSecondary],
    ["--md-sys-color-secondary-container", palette.secondaryContainer],
    ["--md-sys-color-on-secondary-container", palette.onSecondaryContainer],
    ["--md-sys-color-tertiary", palette.tertiary],
    ["--md-sys-color-on-tertiary", palette.onTertiary],
    ["--md-sys-color-tertiary-container", palette.tertiaryContainer],
    ["--md-sys-color-on-tertiary-container", palette.onTertiaryContainer],
    ["--md-sys-color-surface", palette.surface],
    ["--md-sys-color-surface-dim", palette.surfaceDim],
    ["--md-sys-color-surface-bright", palette.surfaceBright],
    ["--md-sys-color-surface-container-lowest", palette.surfaceContainerLowest],
    ["--md-sys-color-surface-container-low", palette.surfaceContainerLow],
    ["--md-sys-color-surface-container", palette.surfaceContainer],
    ["--md-sys-color-surface-container-high", palette.surfaceContainerHigh],
    ["--md-sys-color-surface-container-highest", palette.surfaceContainerHighest],
    ["--md-sys-color-on-surface", palette.onSurface],
    ["--md-sys-color-on-surface-variant", palette.onSurfaceVariant],
    ["--md-sys-color-outline", palette.outline],
    ["--md-sys-color-outline-variant", palette.outlineVariant],
    ["--md-sys-color-error", palette.error],
    ["--md-sys-color-on-error", palette.onError],
  ];

  for (const [variableName, value] of entries) {
    root.style.setProperty(variableName, value);
  }
}

function deterministicSeedFromKey(key: string): number {
  if (!key) return DEFAULT_SEED_ARGB;
  let hash = 0;
  for (let index = 0; index < key.length; index += 1) {
    hash = (hash * 31 + key.charCodeAt(index)) >>> 0;
  }
  const hue = hash % 360;
  return Hct.from(hue, 56, 52).toInt();
}

export async function extractSeedArgbFromArtwork(
  artworkUrl: string,
  fallbackKey: string
): Promise<number> {
  if (!artworkUrl) {
    return deterministicSeedFromKey(fallbackKey);
  }

  try {
    const image = await loadCrossOriginImage(artworkUrl);
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) {
      return deterministicSeedFromKey(fallbackKey);
    }

    context.drawImage(image, 0, 0, 64, 64);
    const imageData = context.getImageData(0, 0, 64, 64).data;
    const pixels: number[] = [];

    for (let offset = 0; offset < imageData.length; offset += 4) {
      const alpha = imageData[offset + 3];
      if (alpha < 200) continue;
      const red = imageData[offset];
      const green = imageData[offset + 1];
      const blue = imageData[offset + 2];
      pixels.push(argbFromRgb(red, green, blue));
    }

    if (pixels.length === 0) {
      return deterministicSeedFromKey(fallbackKey);
    }

    const quantized = QuantizerCelebi.quantize(pixels, 128);
    const ranked = Score.score(quantized, {
      desired: 1,
      fallbackColorARGB: DEFAULT_SEED_ARGB,
      filter: true,
    });
    return ranked[0] ?? DEFAULT_SEED_ARGB;
  } catch (_error) {
    return deterministicSeedFromKey(fallbackKey);
  }
}

function loadCrossOriginImage(sourceUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.referrerPolicy = "no-referrer";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Artwork image load failed"));
    image.src = sourceUrl.startsWith("//") ? `https:${sourceUrl}` : sourceUrl;
  });
}
