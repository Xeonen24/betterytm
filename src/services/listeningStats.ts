export interface TrackStat {
  videoId: string;
  title: string;
  artist: string;
  album: string;
  artworkUrl: string;
  playCount: number;
  totalSeconds: number;
  lastPlayedAt: number;
}

export interface ArtistStat {
  name: string;
  artworkUrl: string;
  playCount: number;
  totalSeconds: number;
  lastPlayedAt: number;
}

export interface ListeningStats {
  totalSeconds: number;
  totalPlays: number;
  tracks: Record<string, TrackStat>;
  artists: Record<string, ArtistStat>;
  dailySeconds: Record<string, number>;
  hourlyPlays: number[];
}

export interface TrackMetadataSnapshot {
  videoId: string;
  title: string;
  artist: string;
  album: string;
  artworkUrl: string;
}

const STATS_STORAGE_KEY = "betterytm.listeningStats";
const MAX_TRACK_ENTRIES = 500;
const MAX_ARTIST_ENTRIES = 300;
const MAX_DAILY_DAYS = 365;

function createEmptyStats(): ListeningStats {
  return {
    totalSeconds: 0,
    totalPlays: 0,
    tracks: {},
    artists: {},
    dailySeconds: {},
    hourlyPlays: Array.from({ length: 24 }, () => 0),
  };
}

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function readListeningStats(): ListeningStats {
  try {
    const raw = window.localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return createEmptyStats();
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return createEmptyStats();
    const record = parsed as Partial<ListeningStats>;
    const hourlyPlays = Array.isArray(record.hourlyPlays) && record.hourlyPlays.length === 24
      ? record.hourlyPlays.map((value) => (Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0))
      : Array.from({ length: 24 }, () => 0);
    return {
      totalSeconds: Number.isFinite(Number(record.totalSeconds)) ? Math.max(0, Number(record.totalSeconds)) : 0,
      totalPlays: Number.isFinite(Number(record.totalPlays)) ? Math.max(0, Number(record.totalPlays)) : 0,
      tracks: typeof record.tracks === "object" && record.tracks !== null ? record.tracks : {},
      artists: typeof record.artists === "object" && record.artists !== null ? record.artists : {},
      dailySeconds: typeof record.dailySeconds === "object" && record.dailySeconds !== null ? record.dailySeconds : {},
      hourlyPlays,
    };
  } catch (error) {
    console.warn("Failed to read listening stats:", error);
    return createEmptyStats();
  }
}

function pruneMapByLastPlayed<Entry extends { lastPlayedAt: number }>(
  map: Record<string, Entry>,
  limit: number
): Record<string, Entry> {
  const entries = Object.entries(map);
  if (entries.length <= limit) return map;
  entries.sort((left, right) => right[1].lastPlayedAt - left[1].lastPlayedAt);
  const pruned: Record<string, Entry> = {};
  for (const [key, value] of entries.slice(0, limit)) {
    pruned[key] = value;
  }
  return pruned;
}

function pruneDailySeconds(dailySeconds: Record<string, number>): Record<string, number> {
  const keys = Object.keys(dailySeconds).sort();
  if (keys.length <= MAX_DAILY_DAYS) return dailySeconds;
  const pruned: Record<string, number> = {};
  for (const key of keys.slice(keys.length - MAX_DAILY_DAYS)) {
    pruned[key] = dailySeconds[key];
  }
  return pruned;
}

export function saveListeningStats(stats: ListeningStats): void {
  try {
    const compacted: ListeningStats = {
      ...stats,
      tracks: pruneMapByLastPlayed(stats.tracks, MAX_TRACK_ENTRIES),
      artists: pruneMapByLastPlayed(stats.artists, MAX_ARTIST_ENTRIES),
      dailySeconds: pruneDailySeconds(stats.dailySeconds),
    };
    window.localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(compacted));
  } catch (error) {
    console.warn("Failed to save listening stats:", error);
  }
}

export function resetListeningStats(): ListeningStats {
  const empty = createEmptyStats();
  saveListeningStats(empty);
  return empty;
}

export function recordListeningProgress(
  stats: ListeningStats,
  track: TrackMetadataSnapshot,
  deltaSeconds: number,
  countNewPlay: boolean
): ListeningStats {
  if (!track.videoId || !track.title) return stats;
  const safeDelta = Number.isFinite(deltaSeconds) ? Math.max(0, Math.min(10, deltaSeconds)) : 0;
  if (safeDelta <= 0 && !countNewPlay) return stats;

  const nowMs = Date.now();
  const nowDate = new Date(nowMs);
  const dateKey = getLocalDateKey(nowDate);
  const hourIndex = nowDate.getHours();

  const existingTrack = stats.tracks[track.videoId];
  const nextTrack: TrackStat = {
    videoId: track.videoId,
    title: track.title,
    artist: track.artist,
    album: track.album,
    artworkUrl: track.artworkUrl || existingTrack?.artworkUrl || "",
    playCount: (existingTrack?.playCount ?? 0) + (countNewPlay ? 1 : 0),
    totalSeconds: (existingTrack?.totalSeconds ?? 0) + safeDelta,
    lastPlayedAt: nowMs,
  };

  const primaryArtist = (track.artist.split("•")[0] || track.artist).trim();
  const nextArtists = { ...stats.artists };
  if (primaryArtist) {
    const existingArtist = nextArtists[primaryArtist];
    nextArtists[primaryArtist] = {
      name: primaryArtist,
      artworkUrl: track.artworkUrl || existingArtist?.artworkUrl || "",
      playCount: (existingArtist?.playCount ?? 0) + (countNewPlay ? 1 : 0),
      totalSeconds: (existingArtist?.totalSeconds ?? 0) + safeDelta,
      lastPlayedAt: nowMs,
    };
  }

  const nextHourlyPlays = stats.hourlyPlays.slice();
  if (countNewPlay) {
    nextHourlyPlays[hourIndex] = (nextHourlyPlays[hourIndex] ?? 0) + 1;
  }

  return {
    totalSeconds: stats.totalSeconds + safeDelta,
    totalPlays: stats.totalPlays + (countNewPlay ? 1 : 0),
    tracks: {
      ...stats.tracks,
      [track.videoId]: nextTrack,
    },
    artists: nextArtists,
    dailySeconds: {
      ...stats.dailySeconds,
      [dateKey]: (stats.dailySeconds[dateKey] ?? 0) + safeDelta,
    },
    hourlyPlays: nextHourlyPlays,
  };
}

export function computeCurrentStreak(dailySeconds: Record<string, number>): number {
  const today = new Date();
  let streak = 0;
  for (let offset = 0; offset < 365; offset += 1) {
    const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    const key = getLocalDateKey(cursor);
    const seconds = dailySeconds[key] ?? 0;
    if (seconds >= 30) {
      streak += 1;
    } else if (offset === 0) {
      // Today hasn't reached 30s yet; keep streak alive from yesterday
      continue;
    } else {
      break;
    }
  }
  return streak;
}

export function findPeakHour(hourlyPlays: number[]): number | null {
  let bestHour = -1;
  let bestCount = 0;
  for (let hour = 0; hour < hourlyPlays.length; hour += 1) {
    if (hourlyPlays[hour] > bestCount) {
      bestCount = hourlyPlays[hour];
      bestHour = hour;
    }
  }
  return bestHour >= 0 ? bestHour : null;
}

export function formatHourLabel(hour: number | null): string {
  if (hour === null) return "—";
  const period = hour >= 12 ? "PM" : "AM";
  const twelveHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelveHour} ${period}`;
}

export function formatListeningDuration(totalSeconds: number): string {
  const rounded = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m`;
  return `${rounded}s`;
}
