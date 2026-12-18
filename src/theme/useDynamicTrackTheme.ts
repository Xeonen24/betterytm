import { useEffect, useRef } from "react";
import {
  DEFAULT_DARK_PALETTE,
  DEFAULT_SEED_ARGB,
  applyPaletteToDocument,
  extractSeedArgbFromArtwork,
  generateExpressivePalette,
} from "./colors";

export function useDynamicTrackTheme(
  artworkUrl: string,
  title: string,
  artist: string,
  isDarkMode: boolean
): void {
  const seedArgbRef = useRef<number>(DEFAULT_SEED_ARGB);
  const lastArtworkKeyRef = useRef<string>("");

  useEffect(() => {
    applyPaletteToDocument(DEFAULT_DARK_PALETTE);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const artworkKey = `${artworkUrl}|${title}`;

    const updateTheme = async () => {
      if (artworkKey !== lastArtworkKeyRef.current) {
        lastArtworkKeyRef.current = artworkKey;
        const extractedSeed = await extractSeedArgbFromArtwork(
          artworkUrl,
          title || artist
        );
        if (cancelled) return;
        seedArgbRef.current = extractedSeed;
      }

      const nextPalette = generateExpressivePalette(seedArgbRef.current, isDarkMode);
      applyPaletteToDocument(nextPalette);
    };

    updateTheme();
    return () => {
      cancelled = true;
    };
  }, [artworkUrl, title, artist, isDarkMode]);
}
