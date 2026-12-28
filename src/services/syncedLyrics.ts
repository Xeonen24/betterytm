import type { LyricsData } from "../types/player";
import { parseLrcLyrics } from "../utils/innertubeParsers";

interface LrclibTrackRecord {
  trackName?: string;
  artistName?: string;
  duration?: number;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

function cleanTrackTitle(rawTitle: string): string {
  const withoutParens = rawTitle
    .replace(/\s*\((official|lyric|lyrics|audio|video|mv|hd|4k|hq|visualizer)[^)]*\)/gi, "")
    .replace(/\s*\[(official|lyric|lyrics|audio|video|mv|hd|4k|hq|visualizer)[^\]]*\]/gi, "");
  return withoutParens.trim() || rawTitle.trim();
}

function primaryArtistName(rawArtist: string): string {
  const firstSegment = rawArtist.split(/[,&•]/)[0];
  return firstSegment ? firstSegment.trim() : rawArtist.trim();
}

function recordToLyricsData(record: LrclibTrackRecord): LyricsData | null {
  if (typeof record.syncedLyrics === "string" && record.syncedLyrics.trim().length > 0) {
    const parsed = parseLrcLyrics(record.syncedLyrics, "LRCLIB • Time-synced");
    if (parsed) return parsed;
  }
  if (typeof record.plainLyrics === "string" && record.plainLyrics.trim().length > 0) {
    const lines = record.plainLyrics
      .split(/\r?\n/)
      .map((lineText) => ({ text: lineText, startMs: null }));
    return {
      lines,
      plainText: record.plainLyrics,
      source: "LRCLIB",
      isSynced: false,
    };
  }
  return null;
}

export async function fetchSyncedLyrics(
  title: string,
  artist: string,
  album: string,
  durationSeconds: number
): Promise<LyricsData | null> {
  const cleanedTitle = cleanTrackTitle(title);
  const cleanedArtist = primaryArtistName(artist);
  if (!cleanedTitle || !cleanedArtist) {
    return null;
  }

  let fallbackPlainLyrics: LyricsData | null = null;

  try {
    const exactParams = new URLSearchParams({
      track_name: cleanedTitle,
      artist_name: cleanedArtist,
    });
    if (album.trim()) {
      exactParams.set("album_name", album.trim());
    }
    if (Number.isFinite(durationSeconds) && durationSeconds > 10) {
      exactParams.set("duration", String(Math.round(durationSeconds)));
    }

    const exactResponse = await fetch(`https://lrclib.net/api/get?${exactParams.toString()}`);
    if (exactResponse.ok) {
      const record = (await exactResponse.json()) as LrclibTrackRecord;
      const lyrics = recordToLyricsData(record);
      if (lyrics && lyrics.isSynced) {
        return lyrics;
      }
      fallbackPlainLyrics = lyrics;
    }
  } catch (_error) {
    // Fall through to search endpoint
  }

  try {
    const searchParams = new URLSearchParams({
      track_name: cleanedTitle,
      artist_name: cleanedArtist,
    });
    const searchResponse = await fetch(`https://lrclib.net/api/search?${searchParams.toString()}`);
    if (!searchResponse.ok) {
      return fallbackPlainLyrics;
    }

    const records = (await searchResponse.json()) as LrclibTrackRecord[];
    if (!Array.isArray(records) || records.length === 0) {
      return fallbackPlainLyrics;
    }

    const targetDuration = Number.isFinite(durationSeconds) && durationSeconds > 10 ? durationSeconds : null;
    const syncedMatch = records.find((record) => {
      if (typeof record.syncedLyrics !== "string" || !record.syncedLyrics.trim()) return false;
      if (targetDuration === null || typeof record.duration !== "number") return true;
      return Math.abs(record.duration - targetDuration) <= 8;
    });
    if (syncedMatch) {
      return recordToLyricsData(syncedMatch);
    }

    if (fallbackPlainLyrics) {
      return fallbackPlainLyrics;
    }

    const durationMatch = records.find((record) => {
      if (typeof record.plainLyrics !== "string" || !record.plainLyrics.trim()) return false;
      if (targetDuration === null || typeof record.duration !== "number") return true;
      return Math.abs(record.duration - targetDuration) <= 8;
    });
    return durationMatch ? recordToLyricsData(durationMatch) : null;
  } catch (_error) {
    return fallbackPlainLyrics;
  }
}
