import type { BrowseCardItem } from "../types/player";
import type { ListeningStats, TrackStat } from "./listeningStats";

export interface SmartMix {
  id: string;
  title: string;
  description: string;
  tracks: TrackStat[];
}

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
const MAX_MIX_TRACKS = 25;

function toBrowseTrackItem(track: TrackStat): BrowseCardItem {
  const playLabel = track.playCount === 1 ? "1 play" : `${track.playCount} plays`;
  return {
    id: `offline-track-${track.videoId}`,
    title: track.title,
    subtitle: track.artist ? `${track.artist} • ${playLabel}` : playLabel,
    artworkUrl: track.artworkUrl,
    videoId: track.videoId,
    playlistId: null,
    browseId: null,
  };
}

export function buildSmartMixes(stats: ListeningStats, nowMs: number = Date.now()): SmartMix[] {
  const allTracks = Object.values(stats.tracks).filter(
    (track) => Boolean(track.videoId && track.title)
  );
  if (allTracks.length === 0) return [];

  const mixes: SmartMix[] = [];

  const heavyRotation = allTracks
    .slice()
    .sort((left, right) => right.playCount - left.playCount || right.totalSeconds - left.totalSeconds)
    .slice(0, MAX_MIX_TRACKS);
  if (heavyRotation.length > 0) {
    mixes.push({
      id: "heavy-rotation",
      title: "Heavy Rotation",
      description: "Most played tracks from your local history",
      tracks: heavyRotation,
    });
  }

  const recentlyPlayed = allTracks
    .slice()
    .sort((left, right) => right.lastPlayedAt - left.lastPlayedAt)
    .slice(0, MAX_MIX_TRACKS);
  if (recentlyPlayed.length >= 2) {
    mixes.push({
      id: "recently-played",
      title: "Recent Offline Log",
      description: "Latest songs recorded on this device",
      tracks: recentlyPlayed,
    });
  }

  const staleFavorites = allTracks
    .filter(
      (track) =>
        (track.playCount >= 2 || track.totalSeconds >= 90) &&
        nowMs - track.lastPlayedAt >= THREE_DAYS_MS
    )
    .sort((left, right) => left.lastPlayedAt - right.lastPlayedAt)
    .slice(0, MAX_MIX_TRACKS);
  if (staleFavorites.length >= 2) {
    mixes.push({
      id: "forgotten-favorites",
      title: "Forgotten Favorites",
      description: "Past repeats you haven't played recently",
      tracks: staleFavorites,
    });
  }

  const deepCuts = allTracks
    .filter((track) => track.totalSeconds >= 45)
    .slice()
    .sort((left, right) => right.totalSeconds - left.totalSeconds)
    .slice(0, MAX_MIX_TRACKS);
  if (deepCuts.length >= 3) {
    mixes.push({
      id: "longest-listens",
      title: "Longest Listens",
      description: "Tracks with the most local listening time",
      tracks: deepCuts,
    });
  }

  return mixes;
}

export function smartMixToCard(mix: SmartMix): BrowseCardItem {
  const leadTrack = mix.tracks[0];
  const countLabel = mix.tracks.length === 1 ? "1 track" : `${mix.tracks.length} tracks`;
  return {
    id: `offline-mix-${mix.id}`,
    title: mix.title,
    subtitle: `Offline Mix • ${countLabel} • Local only`,
    artworkUrl: leadTrack?.artworkUrl ?? "",
    videoId: null,
    playlistId: null,
    browseId: `offline-mix:${mix.id}`,
  };
}

export function smartMixToBrowseItems(mix: SmartMix): BrowseCardItem[] {
  return mix.tracks.map(toBrowseTrackItem);
}
