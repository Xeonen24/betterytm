import React, { useEffect, useRef } from "react";
import { getAudioLevels, getLastAudioLevelUpdateMs } from "../services/audioLevels";

interface AudioVisualizerProps {
  isPlaying: boolean;
  className?: string;
}

const BAR_COUNT = 24;

function readCssToken(variableName: string, fallbackVariable: string): string {
  const styles = window.getComputedStyle(document.documentElement);
  const direct = styles.getPropertyValue(variableName).trim();
  if (direct) return direct;
  return styles.getPropertyValue(fallbackVariable).trim();
}

const AudioVisualizer: React.FC<AudioVisualizerProps> = (props) => {
  const { isPlaying, className } = props;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const smoothedBarsRef = useRef<number[]>(Array.from({ length: BAR_COUNT }, () => 0.08));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    let animationFrameId = 0;
    let lastDrawTimestamp = 0;
    const devicePixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    const drawFrame = (timestamp: number) => {
      if (isPlaying && timestamp - lastDrawTimestamp < 32) {
        animationFrameId = window.requestAnimationFrame(drawFrame);
        return;
      }
      lastDrawTimestamp = timestamp;

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width > 0 && height > 0) {
        const targetWidth = Math.round(width * devicePixelRatio);
        const targetHeight = Math.round(height * devicePixelRatio);
        if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
          canvas.width = targetWidth;
          canvas.height = targetHeight;
        }
        context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
        context.clearRect(0, 0, width, height);

        const rawLevels = getAudioLevels();
        const isStreamLive =
          isPlaying && performance.now() - getLastAudioLevelUpdateMs() < 750;
        const maxRaw = isStreamLive ? Math.max(...rawLevels, 0) : 0;
        const useFallbackPulse = isPlaying && (!isStreamLive || maxRaw < 0.01);

        const primaryColor = readCssToken("--md-sys-color-primary", "--color-primary");
        const tertiaryColor = readCssToken("--md-sys-color-tertiary", "--color-tertiary");
        const gradient = context.createLinearGradient(0, height, width, 0);
        gradient.addColorStop(0, primaryColor);
        gradient.addColorStop(1, tertiaryColor);
        context.fillStyle = gradient;

        const gapPx = 4;
        const barWidth = Math.max(3, (width - gapPx * (BAR_COUNT - 1)) / BAR_COUNT);
        const seconds = timestamp / 1000;
        const smoothed = smoothedBarsRef.current;

        for (let index = 0; index < BAR_COUNT; index += 1) {
          let targetLevel = 0.08;
          if (isPlaying) {
            if (useFallbackPulse) {
              const centerWeight = 1 - Math.abs(index / (BAR_COUNT - 1) - 0.5) * 1.1;
              const waveA = Math.sin(seconds * 3.1 + index * 0.55) * 0.5 + 0.5;
              const waveB = Math.sin(seconds * 5.2 - index * 0.35) * 0.5 + 0.5;
              targetLevel = 0.14 + centerWeight * (waveA * 0.38 + waveB * 0.24);
            } else {
              const mappedIndex = Math.min(rawLevels.length - 1, index);
              const rawValue = rawLevels[mappedIndex] ?? 0;
              targetLevel = Math.max(0.06, Math.min(1, rawValue));
            }
          }
          const lerpFactor = targetLevel > smoothed[index] ? 0.52 : 0.22;
          smoothed[index] = smoothed[index] + (targetLevel - smoothed[index]) * lerpFactor;

          const barHeight = Math.max(4, smoothed[index] * height);
          const posX = index * (barWidth + gapPx);
          const posY = height - barHeight;
          const radius = Math.min(barWidth / 2, barHeight / 2);

          context.globalAlpha = isPlaying ? 0.35 + smoothed[index] * 0.65 : 0.22;
          context.beginPath();
          context.roundRect(posX, posY, barWidth, barHeight, radius);
          context.fill();
        }
        context.globalAlpha = 1;
      }

      if (isPlaying) {
        animationFrameId = window.requestAnimationFrame(drawFrame);
      }
    };

    animationFrameId = window.requestAnimationFrame(drawFrame);
    return () => {
      window.cancelAnimationFrame(animationFrameId);
    };
  }, [isPlaying]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={className ?? "block h-[34px] w-full max-w-[300px]"}
    />
  );
};

export default AudioVisualizer;
