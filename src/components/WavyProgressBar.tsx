import React, { useEffect, useMemo, useRef, useState } from "react";
import { formatDuration } from "../utils/formatters";

interface WavyProgressBarProps {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  onSeek: (seconds: number) => void;
  trackKey?: string;
}

const SVG_HEIGHT = 24;
const CENTER_Y = 12;
const WAVE_AMPLITUDE_PLAYING = 3.2;
const WAVE_AMPLITUDE_PAUSED = 0.4;
const WAVE_LENGTH_PX = 26;

function buildSineWavePath(
  widthPx: number,
  amplitude: number,
  phaseRadians: number
): string {
  if (widthPx <= 1) {
    return "";
  }
  const stepPx = 2;
  const segments: string[] = [];

  for (let posX = 0; posX <= widthPx; posX += stepPx) {
    const angle = (posX / WAVE_LENGTH_PX) * Math.PI * 2 + phaseRadians;
    const posY = CENTER_Y + Math.sin(angle) * amplitude;
    const command = posX === 0 ? "M" : "L";
    segments.push(`${command} ${posX.toFixed(1)} ${posY.toFixed(2)}`);
  }

  const endAngle = (widthPx / WAVE_LENGTH_PX) * Math.PI * 2 + phaseRadians;
  const endY = CENTER_Y + Math.sin(endAngle) * amplitude;
  segments.push(`L ${widthPx.toFixed(1)} ${endY.toFixed(2)}`);

  return segments.join(" ");
}

const WavyProgressBar: React.FC<WavyProgressBarProps> = (props) => {
  const { currentTime, duration, isPlaying, onSeek, trackKey } = props;
  const trackRef = useRef<HTMLDivElement>(null);
  const [trackWidth, setTrackWidth] = useState<number>(320);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragFraction, setDragFraction] = useState<number | null>(null);
  const [pendingSeekTime, setPendingSeekTime] = useState<number | null>(null);
  const wavePathRef = useRef<SVGPathElement>(null);
  const phaseRadiansRef = useRef<number>(0);
  const activeWidthRef = useRef<number>(0);
  const pendingSeekTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const element = trackRef.current;
    if (!element) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setTrackWidth(entry.contentRect.width);
        }
      }
    });
    observer.observe(element);
    setTrackWidth(element.clientWidth || 320);

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isPlaying) return;
    let animationFrameId = 0;
    let previousTimestamp = performance.now();

    const tick = (timestamp: number) => {
      const deltaSeconds = (timestamp - previousTimestamp) / 1000;
      if (deltaSeconds >= 0.033) {
        previousTimestamp = timestamp;
        phaseRadiansRef.current = (phaseRadiansRef.current - deltaSeconds * 3.4) % (Math.PI * 200);
        wavePathRef.current?.setAttribute(
          "d",
          buildSineWavePath(activeWidthRef.current, WAVE_AMPLITUDE_PLAYING, phaseRadiansRef.current)
        );
      }
      animationFrameId = requestAnimationFrame(tick);
    };

    animationFrameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animationFrameId);
  }, [isPlaying]);

  useEffect(() => {
    if (pendingSeekTime === null) return;
    if (Math.abs(currentTime - pendingSeekTime) <= 2.2) {
      setPendingSeekTime(null);
      if (pendingSeekTimerRef.current !== null) {
        window.clearTimeout(pendingSeekTimerRef.current);
        pendingSeekTimerRef.current = null;
      }
    }
  }, [currentTime, pendingSeekTime]);

  useEffect(() => {
    setPendingSeekTime(null);
    if (pendingSeekTimerRef.current !== null) {
      window.clearTimeout(pendingSeekTimerRef.current);
      pendingSeekTimerRef.current = null;
    }
  }, [trackKey]);

  useEffect(() => {
    return () => {
      if (pendingSeekTimerRef.current !== null) {
        window.clearTimeout(pendingSeekTimerRef.current);
      }
    };
  }, []);

  const displayedCurrentTime = pendingSeekTime !== null ? pendingSeekTime : currentTime;

  const effectiveFraction = useMemo(() => {
    if (dragFraction !== null) {
      return Math.max(0, Math.min(1, dragFraction));
    }
    if (duration <= 0) return 0;
    return Math.max(0, Math.min(1, displayedCurrentTime / duration));
  }, [displayedCurrentTime, dragFraction, duration]);

  const displayTime = dragFraction !== null ? effectiveFraction * duration : displayedCurrentTime;
  const activeWidthPx = Math.max(0, Math.min(trackWidth, effectiveFraction * trackWidth));
  const waveAmplitude = isPlaying || isDragging ? WAVE_AMPLITUDE_PLAYING : WAVE_AMPLITUDE_PAUSED;

  activeWidthRef.current = activeWidthPx;
  const wavePath = buildSineWavePath(activeWidthPx, waveAmplitude, phaseRadiansRef.current);

  const computeFractionFromClientX = (clientX: number): number => {
    const element = trackRef.current;
    if (!element) return 0;
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (duration <= 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
    setDragFraction(computeFractionFromClientX(event.clientX));
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setDragFraction(computeFractionFromClientX(event.clientX));
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const finalFraction = computeFractionFromClientX(event.clientX);
    setIsDragging(false);
    setDragFraction(null);
    if (duration > 0) {
      const targetSeconds = finalFraction * duration;
      setPendingSeekTime(targetSeconds);
      if (pendingSeekTimerRef.current !== null) {
        window.clearTimeout(pendingSeekTimerRef.current);
      }
      pendingSeekTimerRef.current = window.setTimeout(() => {
        setPendingSeekTime(null);
        pendingSeekTimerRef.current = null;
      }, 1800);
      onSeek(targetSeconds);
    }
  };

  return (
    <div className="w-full select-none">
      <div
        ref={trackRef}
        role="slider"
        aria-label="Playback progress"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(displayTime)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="group relative flex h-[28px] w-full cursor-pointer items-center"
      >
        <div
          className="absolute right-0 h-[4px] rounded-full bg-surface-container-highest"
          style={{ left: `${Math.min(trackWidth, activeWidthPx + 6)}px` }}
        />

        <svg
          width={trackWidth}
          height={SVG_HEIGHT}
          viewBox={`0 0 ${trackWidth} ${SVG_HEIGHT}`}
          className="pointer-events-none block overflow-visible"
        >
          {wavePath ? (
            <path
              ref={wavePathRef}
              d={wavePath}
              fill="none"
              className="stroke-primary"
              strokeWidth={3.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}
        </svg>

        <div
          className="pointer-events-none absolute top-1/2 h-[18px] w-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary transition-transform group-hover:scale-y-125"
          style={{ left: `${activeWidthPx}px` }}
        />
      </div>

      <div className="mt-[2px] flex items-center justify-between text-[12px] font-medium tabular-nums text-on-surface-variant">
        <span>{formatDuration(displayTime)}</span>
        <span>{formatDuration(duration)}</span>
      </div>
    </div>
  );
};

export default WavyProgressBar;
