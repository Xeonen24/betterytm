export type LikeStatus = "LIKE" | "DISLIKE" | "INDIFFERENT";
export type RepeatMode = "NONE" | "ALL" | "ONE";
export type NavigationTab = "player" | "home" | "explore" | "search" | "library" | "history";
export type WidgetMode = "tray" | "flyout";

export interface PlayerState {
  videoId: string;
  title: string;
  artist: string;
  album: string;
  releaseYear?: string | null;
  artistBrowseId?: string | null;
  albumBrowseId?: string | null;
  artworkUrl: string;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  likeStatus: LikeStatus | string;
  repeatMode: RepeatMode | string;
  shuffleEnabled: boolean;
  autoplayEnabled?: boolean;
  isSignedIn: boolean;
  engineReady: boolean;
  playbackRate?: number;
}

export interface InnertubeReport {
  endpoint: string;
  requestTag: string;
  browseId: string | null;
  query: string | null;
  error?: string | null;
  payload: unknown;
}

export interface MediaKeysStatus {
  enabled: boolean;
  playPause: boolean;
  next: boolean;
  previous: boolean;
  stop: boolean;
}

export interface AudioIsolationStatus {
  directIpcLocked: boolean;
  nonEngineSmtcSuppressed: boolean;
  mediaKeys: MediaKeysStatus;
}

export interface AppSnapshot {
  playerState: PlayerState;
  innertubeCache: Record<string, InnertubeReport>;
  ytmWindowVisible: boolean;
  widgetMode: WidgetMode;
  widgetVisible: boolean;
  taskbarBarEnabled?: boolean;
  audioIsolation?: AudioIsolationStatus;
}

export interface QueueItem {
  videoId: string;
  playlistId: string | null;
  title: string;
  artist: string;
  durationText: string;
  artworkUrl: string;
  selected: boolean;
  index: number;
  isAutomix?: boolean;
}

export interface LyricsLine {
  text: string;
  startMs: number | null;
}

export interface LyricsData {
  lines: LyricsLine[];
  plainText: string;
  source: string;
  isSynced: boolean;
}

export interface SearchResultItem {
  id: string;
  kind: "song" | "video" | "album" | "playlist" | "artist";
  videoId: string | null;
  playlistId: string | null;
  browseId: string | null;
  setVideoId?: string | null;
  title: string;
  subtitle: string;
  artworkUrl: string;
  durationText: string;
}

export interface BrowseCardItem {
  id: string;
  title: string;
  subtitle: string;
  artworkUrl: string;
  videoId: string | null;
  playlistId: string | null;
  browseId: string | null;
  setVideoId?: string | null;
  durationText?: string;
}

export interface BrowseChip {
  label: string;
  browseId: string | null;
  params: string | null;
  isSelected: boolean;
}

export interface BrowseSection {
  title: string;
  strapline?: string;
  avatarUrl?: string;
  layout?: "carousel" | "rows" | "grid" | "list";
  moreBrowseId?: string | null;
  moreParams?: string | null;
  moreLabel?: string;
  playAllVideoId?: string | null;
  playAllPlaylistId?: string | null;
  items: BrowseCardItem[];
}

export interface YtmControlAction {
  type:
    | "playPause"
    | "pause"
    | "next"
    | "previous"
    | "seek"
    | "setVolume"
    | "setPlaybackRate"
    | "setAudioFx"
    | "setVisualizerEnabled"
    | "toggleMute"
    | "toggleRepeat"
    | "toggleShuffle"
    | "like"
    | "dislike"
    | "likeSong"
    | "unlikeSong"
    | "playWatch"
    | "startMix"
    | "playNextInQueue"
    | "addToQueue"
    | "removeFromQueue"
    | "createPlaylist"
    | "editPlaylist"
    | "deletePlaylist"
    | "movePlaylistVideo"
    | "shufflePlayPlaylist"
    | "startPlaylistMix"
    | "playPlaylistNext"
    | "addPlaylistToQueue"
    | "addToPlaylist"
    | "removeFromPlaylist"
    | "savePlaylistToLibrary"
    | "removePlaylistFromLibrary"
    | "subscribe"
    | "unsubscribe"
    | "toggleAutoplay"
    | "selectQueueIndex"
    | "search"
    | "searchSuggestions"
    | "browse";
  seconds?: number;
  volume?: number;
  videoId?: string;
  playlistId?: string;
  params?: string;
  index?: number;
  query?: string;
  browseId?: string;
  continuation?: string;
  requestTag?: string;
  title?: string;
  description?: string;
  privacyStatus?: "PUBLIC" | "UNLISTED" | "PRIVATE";
  setVideoId?: string;
  beforeSetVideoId?: string;
  channelId?: string;
  rate?: number;
  enabled?: boolean;
  bands?: number[];
  bassBoost?: number;
}

export interface DynamicPaletteTokens {
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  tertiary: string;
  onTertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;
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
