import React, { useEffect, useMemo, useState } from "react";
import { BarChart3, Clock, Flame, Music2, Play, Trash2, WifiOff, X } from "lucide-react";
import {
  computeCurrentStreak,
  findPeakHour,
  formatHourLabel,
  formatListeningDuration,
  getLocalDateKey,
  type ArtistStat,
  type ListeningStats,
  type TrackStat,
} from "../services/listeningStats";
import { buildSmartMixes, type SmartMix } from "../services/smartMixes";
import ArtworkImage from "./ArtworkImage";

interface StatsModalProps {
  stats: ListeningStats;
  onPlayTrack: (videoId: string) => void;
  onOpenMix?: (mix: SmartMix) => void;
  onSearchArtist: (artistName: string) => void;
  onResetStats: () => void;
  onClose: () => void;
}

interface HeatmapCell {
  dateKey: string;
  seconds: number;
  intensity: 0 | 1 | 2 | 3 | 4;
}

const HEATMAP_WEEKS = 12;

function buildHeatmapWeeks(dailySeconds: Record<string, number>): HeatmapCell[][] {
  const today = new Date();
  const totalDays = HEATMAP_WEEKS * 7;
  const cells: HeatmapCell[] = [];
  let maxSeconds = 0;

  for (let offset = totalDays - 1; offset >= 0; offset -= 1) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    const key = getLocalDateKey(date);
    const seconds = dailySeconds[key] ?? 0;
    if (seconds > maxSeconds) maxSeconds = seconds;
    cells.push({ dateKey: key, seconds, intensity: 0 });
  }

  for (const cell of cells) {
    if (cell.seconds <= 0 || maxSeconds <= 0) {
      cell.intensity = 0;
    } else {
      const ratio = cell.seconds / maxSeconds;
      if (ratio >= 0.75) cell.intensity = 4;
      else if (ratio >= 0.5) cell.intensity = 3;
      else if (ratio >= 0.25) cell.intensity = 2;
      else cell.intensity = 1;
    }
  }

  const weeks: HeatmapCell[][] = [];
  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7));
  }
  return weeks;
}

function heatmapCellClass(intensity: HeatmapCell["intensity"]): string {
  switch (intensity) {
    case 4:
      return "bg-primary";
    case 3:
      return "bg-primary/70";
    case 2:
      return "bg-primary/45";
    case 1:
      return "bg-primary/20";
    default:
      return "bg-surface-container-highest";
  }
}

const StatsModal: React.FC<StatsModalProps> = (props) => {
  const { stats, onPlayTrack, onOpenMix, onSearchArtist, onResetStats, onClose } = props;

  const [isConfirmingReset, setIsConfirmingReset] = useState<boolean>(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [onClose]);

  const topTracks = useMemo<TrackStat[]>(
    () =>
      Object.values(stats.tracks)
        .sort(
          (left, right) =>
            right.playCount - left.playCount || right.totalSeconds - left.totalSeconds
        )
        .slice(0, 8),
    [stats.tracks]
  );

  const topArtists = useMemo<ArtistStat[]>(
    () =>
      Object.values(stats.artists)
        .sort(
          (left, right) =>
            right.totalSeconds - left.totalSeconds || right.playCount - left.playCount
        )
        .slice(0, 8),
    [stats.artists]
  );

  const heatmapWeeks = useMemo<HeatmapCell[][]>(
    () => buildHeatmapWeeks(stats.dailySeconds),
    [stats.dailySeconds]
  );

  const streakDays = useMemo<number>(
    () => computeCurrentStreak(stats.dailySeconds),
    [stats.dailySeconds]
  );

  const peakHour = useMemo<number | null>(
    () => findPeakHour(stats.hourlyPlays),
    [stats.hourlyPlays]
  );

  const maxHourlyPlays = useMemo<number>(
    () => Math.max(...stats.hourlyPlays, 1),
    [stats.hourlyPlays]
  );

  const smartMixes = useMemo<SmartMix[]>(
    () => buildSmartMixes(stats),
    [stats]
  );

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-surface-dim/75 p-[20px] backdrop-blur-[2px]"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="stats-modal-title"
        className="max-h-full w-full max-w-[760px] overflow-y-auto rounded-[28px] border border-outline-variant/50 bg-surface-container-low p-[24px] shadow-2xl"
      >
        <div className="mb-[18px] flex items-center justify-between gap-[12px]">
          <div className="flex items-center gap-[10px]">
            <span className="flex h-[36px] w-[36px] items-center justify-center rounded-full bg-primary-container text-on-primary-container">
              <BarChart3 className="h-[17px] w-[17px]" />
            </span>
            <div>
              <h2
                id="stats-modal-title"
                className="text-[20px] leading-tight font-extrabold tracking-tight text-on-surface"
              >
                Listening Stats
              </h2>
              <p className="text-[12px] text-on-surface-variant">
                Tracked 100% locally on your device — zero requests sent to Google
              </p>
            </div>
          </div>

          <div className="flex items-center gap-[6px]">
            <button
              type="button"
              onClick={() => {
                if (!isConfirmingReset) {
                  setIsConfirmingReset(true);
                  return;
                }
                setIsConfirmingReset(false);
                onResetStats();
              }}
              className={
                isConfirmingReset
                  ? "flex h-[34px] cursor-pointer items-center gap-[6px] rounded-full bg-error px-[12px] text-[12px] font-bold text-on-error"
                  : "flex h-[34px] cursor-pointer items-center gap-[6px] rounded-full bg-surface-container-high px-[12px] text-[12px] font-semibold text-on-surface-variant transition-colors hover:bg-error/15 hover:text-error"
              }
            >
              <Trash2 className="h-[13px] w-[13px]" />
              <span>{isConfirmingReset ? "Confirm Reset" : "Reset"}</span>
            </button>
            <button
              type="button"
              autoFocus
              onClick={onClose}
              aria-label="Close"
              className="flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
            >
              <X className="h-[16px] w-[16px]" />
            </button>
          </div>
        </div>

        <div className="space-y-[20px]">
          <div className="grid grid-cols-2 gap-[10px] sm:grid-cols-4">
            <div className="rounded-[20px] bg-surface-container-high p-[14px]">
              <div className="flex items-center gap-[6px] text-[11px] font-semibold text-on-surface-variant">
                <Clock className="h-[13px] w-[13px] text-primary" />
                <span>Total Time</span>
              </div>
              <p className="mt-[6px] text-[22px] font-extrabold text-on-surface">
                {formatListeningDuration(stats.totalSeconds)}
              </p>
            </div>
            <div className="rounded-[20px] bg-surface-container-high p-[14px]">
              <div className="flex items-center gap-[6px] text-[11px] font-semibold text-on-surface-variant">
                <Music2 className="h-[13px] w-[13px] text-primary" />
                <span>Tracks Played</span>
              </div>
              <p className="mt-[6px] text-[22px] font-extrabold tabular-nums text-on-surface">
                {stats.totalPlays}
              </p>
            </div>
            <div className="rounded-[20px] bg-surface-container-high p-[14px]">
              <div className="flex items-center gap-[6px] text-[11px] font-semibold text-on-surface-variant">
                <Flame className="h-[13px] w-[13px] text-primary" />
                <span>Streak</span>
              </div>
              <p className="mt-[6px] text-[22px] font-extrabold tabular-nums text-on-surface">
                {streakDays} {streakDays === 1 ? "day" : "days"}
              </p>
            </div>
            <div className="rounded-[20px] bg-surface-container-high p-[14px]">
              <div className="flex items-center gap-[6px] text-[11px] font-semibold text-on-surface-variant">
                <BarChart3 className="h-[13px] w-[13px] text-primary" />
                <span>Peak Hour</span>
              </div>
              <p className="mt-[6px] text-[22px] font-extrabold text-on-surface">
                {formatHourLabel(peakHour)}
              </p>
            </div>
          </div>

          {smartMixes.length > 0 ? (
            <div className="space-y-[10px] rounded-[20px] border border-primary/25 bg-surface-container p-[16px]">
              <div className="flex flex-wrap items-center justify-between gap-[8px]">
                <h3 className="text-[13px] font-extrabold text-on-surface">
                  Offline Smart Mixes
                </h3>
                <span className="inline-flex items-center gap-[5px] rounded-full bg-primary-container px-[10px] py-[3px] text-[10px] font-bold tracking-wide text-on-primary-container uppercase">
                  <WifiOff className="h-[11px] w-[11px]" />
                  <span>100% Offline • 0 Google requests</span>
                </span>
              </div>
              <div className="grid grid-cols-1 gap-[8px] sm:grid-cols-2">
                {smartMixes.map((mix) => {
                  const leadTrack = mix.tracks[0];
                  return (
                    <div
                      key={mix.id}
                      onClick={() => {
                        onClose();
                        if (onOpenMix) {
                          onOpenMix(mix);
                        } else if (leadTrack) {
                          onPlayTrack(leadTrack.videoId);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          onClose();
                          if (onOpenMix) onOpenMix(mix);
                          else if (leadTrack) onPlayTrack(leadTrack.videoId);
                        }
                      }}
                      className="group flex cursor-pointer items-center gap-[10px] rounded-[14px] bg-surface-container-high p-[8px] text-left transition-colors hover:bg-surface-container-highest"
                    >
                      <div className="relative h-[44px] w-[44px] shrink-0 overflow-hidden rounded-[10px] bg-surface-container-highest">
                        <ArtworkImage
                          src={leadTrack?.artworkUrl ?? ""}
                          alt={mix.title}
                          videoId={leadTrack?.videoId}
                          fallbackIconClassName="h-[16px] w-[16px] text-on-surface-variant opacity-60"
                        />
                        {leadTrack ? (
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              onClose();
                              onPlayTrack(leadTrack.videoId);
                            }}
                            aria-label={`Play ${mix.title}`}
                            className="absolute inset-0 flex cursor-pointer items-center justify-center bg-surface-dim/60 opacity-0 transition-opacity group-hover:opacity-100"
                          >
                            <Play className="ml-[1px] h-[16px] w-[16px] fill-current text-primary" />
                          </button>
                        ) : null}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-bold text-on-surface">
                          {mix.title}
                        </div>
                        <div className="truncate text-[11px] text-on-surface-variant">
                          {mix.tracks.length} tracks • {mix.description}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-[14px] md:grid-cols-2">
            <div className="space-y-[10px] rounded-[20px] bg-surface-container p-[16px]">
              <h3 className="text-[13px] font-extrabold text-on-surface">
                Last 12 Weeks Activity
              </h3>
              <div className="flex gap-[5px] overflow-x-auto pb-[2px]">
                {heatmapWeeks.map((week, weekIndex) => (
                  <div key={`week-${weekIndex}`} className="flex flex-col gap-[5px]">
                    {week.map((cell) => (
                      <div
                        key={cell.dateKey}
                        title={`${cell.dateKey}: ${formatListeningDuration(cell.seconds)}`}
                        className={`h-[14px] w-[14px] rounded-[4px] ${heatmapCellClass(cell.intensity)}`}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-[10px] rounded-[20px] bg-surface-container p-[16px]">
              <h3 className="text-[13px] font-extrabold text-on-surface">
                Time of Day
              </h3>
              <div className="flex h-[108px] items-end gap-[3px]">
                {stats.hourlyPlays.map((count, hour) => {
                  const percent = Math.round((count / maxHourlyPlays) * 100);
                  return (
                    <div
                      key={`hour-${hour}`}
                      title={`${formatHourLabel(hour)}: ${count} plays`}
                      className="flex h-full flex-1 flex-col items-center justify-end"
                    >
                      <div
                        className={
                          count > 0
                            ? "w-full rounded-t-[4px] bg-primary"
                            : "w-full rounded-t-[4px] bg-surface-container-highest"
                        }
                        style={{ height: `${Math.max(8, percent)}%` }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-between text-[10px] font-semibold text-on-surface-variant">
                <span>12 AM</span>
                <span>6 AM</span>
                <span>12 PM</span>
                <span>6 PM</span>
                <span>11 PM</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-[14px] md:grid-cols-2">
            <div className="space-y-[8px] rounded-[20px] bg-surface-container p-[16px]">
              <h3 className="text-[13px] font-extrabold text-on-surface">Top Tracks</h3>
              {topTracks.length === 0 ? (
                <p className="py-[18px] text-center text-[12px] text-on-surface-variant">
                  Play some songs to build your top tracks.
                </p>
              ) : (
                <div className="space-y-[6px]">
                  {topTracks.map((track, index) => (
                    <button
                      key={track.videoId}
                      type="button"
                      onClick={() => {
                        onClose();
                        onPlayTrack(track.videoId);
                      }}
                      className="group flex w-full cursor-pointer items-center gap-[10px] rounded-[12px] p-[6px] text-left transition-colors hover:bg-surface-container-high"
                    >
                      <span className="w-[18px] shrink-0 text-center text-[11px] font-bold tabular-nums text-on-surface-variant">
                        {index + 1}
                      </span>
                      <div className="relative h-[38px] w-[38px] shrink-0 overflow-hidden rounded-[8px] bg-surface-container-highest">
                        <ArtworkImage
                          src={track.artworkUrl}
                          alt={track.title}
                          videoId={track.videoId}
                          fallbackIconClassName="h-[15px] w-[15px] text-on-surface-variant opacity-60"
                        />
                        <span className="absolute inset-0 flex items-center justify-center bg-surface-dim/55 opacity-0 transition-opacity group-hover:opacity-100">
                          <Play className="ml-[1px] h-[14px] w-[14px] fill-current text-primary" />
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-bold text-on-surface">
                          {track.title}
                        </div>
                        <div className="truncate text-[11px] text-on-surface-variant">
                          {track.artist}
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] font-bold tabular-nums text-primary">
                        {track.playCount}x
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-[8px] rounded-[20px] bg-surface-container p-[16px]">
              <h3 className="text-[13px] font-extrabold text-on-surface">Top Artists</h3>
              {topArtists.length === 0 ? (
                <p className="py-[18px] text-center text-[12px] text-on-surface-variant">
                  Play some songs to see your favorite artists.
                </p>
              ) : (
                <div className="space-y-[6px]">
                  {topArtists.map((artist, index) => (
                    <button
                      key={artist.name}
                      type="button"
                      onClick={() => {
                        onClose();
                        onSearchArtist(artist.name);
                      }}
                      className="flex w-full cursor-pointer items-center gap-[10px] rounded-[12px] p-[6px] text-left transition-colors hover:bg-surface-container-high"
                    >
                      <span className="w-[18px] shrink-0 text-center text-[11px] font-bold tabular-nums text-on-surface-variant">
                        {index + 1}
                      </span>
                      <div className="h-[38px] w-[38px] shrink-0 overflow-hidden rounded-full bg-surface-container-highest">
                        <ArtworkImage
                          src={artist.artworkUrl}
                          alt={artist.name}
                          fallbackIconClassName="h-[15px] w-[15px] text-on-surface-variant opacity-60"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-bold text-on-surface">
                          {artist.name}
                        </div>
                        <div className="truncate text-[11px] text-on-surface-variant">
                          {artist.playCount} {artist.playCount === 1 ? "play" : "plays"}
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] font-semibold tabular-nums text-on-surface-variant">
                        {formatListeningDuration(artist.totalSeconds)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StatsModal;
