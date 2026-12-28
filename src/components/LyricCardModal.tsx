import React, { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Sparkles, X } from "lucide-react";
import type { LyricsData } from "../types/player";

type CardStyle = "gradient" | "minimal" | "blur";

interface LyricCardModalProps {
  isOpen: boolean;
  title: string;
  artist: string;
  artworkUrl: string;
  lyricsData: LyricsData | null;
  initialActiveIndex: number;
  onClose: () => void;
}

const MAX_SELECTED_LINES = 6;
const CARD_WIDTH = 1080;
const CARD_HEIGHT = 1350;

const STYLE_OPTIONS: Array<{ id: CardStyle; label: string }> = [
  { id: "gradient", label: "Tonal Gradient" },
  { id: "minimal", label: "Minimal Dark" },
  { id: "blur", label: "Artwork Glow" },
];

function readThemeVar(name: string, fallback: string): string {
  const styles = window.getComputedStyle(document.documentElement);
  return styles.getPropertyValue(name).trim() || fallback;
}

function wrapTextLines(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const output: string[] = [];
  let current = words[0];
  for (let index = 1; index < words.length; index += 1) {
    const candidate = `${current} ${words[index]}`;
    if (context.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      output.push(current);
      current = words[index];
    }
  }
  output.push(current);
  return output;
}

function loadArtworkSafe(url: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.referrerPolicy = "no-referrer";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url.startsWith("//") ? `https:${url}` : url;
  });
}

const LyricCardModal: React.FC<LyricCardModalProps> = (props) => {
  const { isOpen, title, artist, artworkUrl, lyricsData, initialActiveIndex, onClose } = props;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [cardStyle, setCardStyle] = useState<CardStyle>("gradient");
  const [copied, setCopied] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>("");

  useEffect(() => {
    if (!isOpen || !lyricsData) return;
    const total = lyricsData.lines.length;
    if (total === 0) {
      setSelectedIndices([]);
      return;
    }
    const start = Math.max(0, Math.min(total - 1, initialActiveIndex >= 0 ? initialActiveIndex : 0));
    const end = Math.min(total, start + 3);
    const initial: number[] = [];
    for (let index = start; index < end; index += 1) {
      if (lyricsData.lines[index]?.text.trim()) {
        initial.push(index);
      }
    }
    setSelectedIndices(initial.length > 0 ? initial : [start]);
    setCopied(false);
    setStatusMessage("");
  }, [initialActiveIndex, isOpen, lyricsData]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !lyricsData || !canvasRef.current) return;
    let cancelled = false;

    const renderCard = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const context = canvas.getContext("2d");
      if (!context) return;

      canvas.width = CARD_WIDTH;
      canvas.height = CARD_HEIGHT;

      const primary = readThemeVar("--md-sys-color-primary", "#ffb1ba");
      const primaryContainer = readThemeVar("--md-sys-color-primary-container", "#8f0e36");
      const surface = readThemeVar("--md-sys-color-surface", "#0f0f0f");
      const surfaceHigh = readThemeVar("--md-sys-color-surface-container-high", "#252528");
      const onSurface = readThemeVar("--md-sys-color-on-surface", "#f1f1f1");
      const onSurfaceVariant = readThemeVar("--md-sys-color-on-surface-variant", "#aaaaaa");

      const [artwork, logoImage] = await Promise.all([
        loadArtworkSafe(artworkUrl),
        loadArtworkSafe("/app-icon.png"),
      ]);
      if (cancelled) return;

      if (cardStyle === "minimal") {
        context.fillStyle = surface;
        context.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
      } else if (cardStyle === "blur" && artwork) {
        context.save();
        context.filter = "blur(60px) brightness(0.42) saturate(1.4)";
        context.drawImage(artwork, -80, -80, CARD_WIDTH + 160, CARD_HEIGHT + 160);
        context.restore();
        const veil = context.createLinearGradient(0, 0, 0, CARD_HEIGHT);
        veil.addColorStop(0, surface);
        veil.addColorStop(0.5, "transparent");
        veil.addColorStop(1, surface);
        context.globalAlpha = 0.55;
        context.fillStyle = veil;
        context.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
        context.globalAlpha = 1;
      } else {
        const gradient = context.createLinearGradient(0, 0, CARD_WIDTH, CARD_HEIGHT);
        gradient.addColorStop(0, primaryContainer);
        gradient.addColorStop(0.55, surfaceHigh);
        gradient.addColorStop(1, surface);
        context.fillStyle = gradient;
        context.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
      }

      // Header with rounded artwork
      const paddingX = 96;
      const artSize = 112;
      if (artwork) {
        context.save();
        context.beginPath();
        context.roundRect(paddingX, 108, artSize, artSize, 26);
        context.clip();
        context.drawImage(artwork, paddingX, 108, artSize, artSize);
        context.restore();
      } else {
        context.fillStyle = primaryContainer;
        context.beginPath();
        context.roundRect(paddingX, 108, artSize, artSize, 26);
        context.fill();
      }

      context.fillStyle = onSurface;
      context.font = "800 42px Plus Jakarta Sans Variable, system-ui, sans-serif";
      context.fillText(title.slice(0, 32), paddingX + artSize + 36, 158);
      context.fillStyle = onSurfaceVariant;
      context.font = "600 32px Plus Jakarta Sans Variable, system-ui, sans-serif";
      context.fillText(artist.slice(0, 40), paddingX + artSize + 36, 206);

      // Selected lyric lines
      const chosen = selectedIndices
        .slice()
        .sort((left, right) => left - right)
        .map((index) => lyricsData.lines[index]?.text.trim() ?? "")
        .filter(Boolean);

      const fontSize = chosen.length >= 5 ? 50 : chosen.length >= 3 ? 58 : 66;
      const lineHeight = Math.round(fontSize * 1.32);
      context.font = `800 ${fontSize}px Plus Jakarta Sans Variable, system-ui, sans-serif`;
      const wrapped: string[] = [];
      for (const line of chosen) {
        wrapped.push(...wrapTextLines(context, line, CARD_WIDTH - paddingX * 2));
      }

      const maxBlockHeight = 760;
      const visibleLines = wrapped.slice(0, Math.max(1, Math.floor(maxBlockHeight / lineHeight)));
      const blockHeight = visibleLines.length * lineHeight;
      let cursorY = Math.round((CARD_HEIGHT - blockHeight) / 2) + 34;

      context.fillStyle = onSurface;
      for (const line of visibleLines) {
        context.fillText(line, paddingX, cursorY);
        cursorY += lineHeight;
      }

      // Accent rule + branded footer
      context.fillStyle = primary;
      context.beginPath();
      context.roundRect(paddingX, CARD_HEIGHT - 178, 72, 8, 4);
      context.fill();

      const footerY = CARD_HEIGHT - 134;
      if (logoImage) {
        context.save();
        context.beginPath();
        context.roundRect(paddingX, footerY, 44, 44, 12);
        context.clip();
        context.drawImage(logoImage, paddingX, footerY, 44, 44);
        context.restore();
      }
      context.fillStyle = onSurfaceVariant;
      context.font = "700 30px Plus Jakarta Sans Variable, system-ui, sans-serif";
      context.fillText("BetterYTM", logoImage ? paddingX + 58 : paddingX, footerY + 32);
    };

    renderCard();
    return () => {
      cancelled = true;
    };
  }, [artist, artworkUrl, cardStyle, isOpen, lyricsData, selectedIndices, title]);

  if (!isOpen || !lyricsData) return null;

  const toggleLine = (lineIndex: number) => {
    setSelectedIndices((previous) => {
      if (previous.includes(lineIndex)) {
        return previous.filter((value) => value !== lineIndex);
      }
      if (previous.length >= MAX_SELECTED_LINES) return previous;
      return [...previous, lineIndex].sort((left, right) => left - right);
    });
  };

  const handleCopyImage = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((output) => resolve(output), "image/png")
      );
      if (!blob) throw new Error("Failed to render PNG");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setCopied(true);
      setStatusMessage("Copied card image to clipboard");
      window.setTimeout(() => setCopied(false), 1800);
    } catch (_error) {
      setStatusMessage("Clipboard copy unavailable — use Save PNG");
    }
  };

  const handleSavePng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const link = document.createElement("a");
      const safeTitle = title.replace(/[^a-z0-9-_]+/gi, "-").slice(0, 40) || "lyric-card";
      link.download = `${safeTitle}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
      setStatusMessage("Saved PNG");
    } catch (_error) {
      setStatusMessage("Could not export PNG");
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-surface-dim/75 p-[20px] backdrop-blur-[2px]"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="lyric-card-title"
        className="grid h-[min(86vh,680px)] w-full max-w-[860px] grid-cols-1 gap-[20px] overflow-hidden rounded-[28px] border border-outline-variant/50 bg-surface-container-low p-[24px] shadow-2xl md:grid-cols-12"
      >
        <div className="flex h-full min-h-0 flex-col gap-[14px] md:col-span-7">
          <div className="flex items-center justify-between gap-[10px]">
            <div className="flex items-center gap-[10px]">
              <span className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-primary-container text-on-primary-container">
                <Sparkles className="h-[16px] w-[16px]" />
              </span>
              <div>
                <h2 id="lyric-card-title" className="text-[18px] font-extrabold text-on-surface">
                  Share Lyric Card
                </h2>
                <p className="text-[11px] text-on-surface-variant">
                  Pick up to {MAX_SELECTED_LINES} lines ({selectedIndices.length}/{MAX_SELECTED_LINES})
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface"
            >
              <X className="h-[16px] w-[16px]" />
            </button>
          </div>

          <div className="flex flex-wrap gap-[6px]">
            {STYLE_OPTIONS.map((option) => {
              const isSelected = cardStyle === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setCardStyle(option.id)}
                  className={
                    isSelected
                      ? "cursor-pointer rounded-full bg-primary px-[13px] py-[6px] text-[12px] font-bold text-on-primary"
                      : "cursor-pointer rounded-full bg-surface-container-high px-[13px] py-[6px] text-[12px] font-semibold text-on-surface-variant hover:bg-secondary-container hover:text-on-secondary-container"
                  }
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <div className="min-h-0 flex-1 space-y-[5px] overflow-y-auto rounded-[18px] bg-surface-container p-[10px]">
            {lyricsData.lines.map((line, index) => {
              if (!line.text.trim()) return null;
              const isSelected = selectedIndices.includes(index);
              return (
                <button
                  key={`card-line-${index}`}
                  type="button"
                  onClick={() => toggleLine(index)}
                  className={
                    isSelected
                      ? "flex w-full cursor-pointer items-center gap-[10px] rounded-[12px] bg-primary-container px-[12px] py-[8px] text-left text-[13px] font-bold text-on-primary-container"
                      : "flex w-full cursor-pointer items-center gap-[10px] rounded-[12px] px-[12px] py-[8px] text-left text-[13px] font-medium text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                  }
                >
                  <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border border-current/40">
                    {isSelected ? <Check className="h-[11px] w-[11px]" /> : null}
                  </span>
                  <span className="truncate">{line.text}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex h-full min-h-0 flex-col items-center justify-between gap-[14px] md:col-span-5">
          <div className="flex min-h-0 w-full flex-1 items-center justify-center">
            <div className="aspect-[4/5] max-h-full max-w-[296px] overflow-hidden rounded-[22px] border border-outline-variant/50 bg-surface-container-highest shadow-xl">
              <canvas ref={canvasRef} className="h-full w-full object-contain" />
            </div>
          </div>

          <div className="w-full shrink-0 space-y-[8px]">
            <div className="flex gap-[8px]">
              <button
                type="button"
                disabled={selectedIndices.length === 0}
                onClick={handleCopyImage}
                className="flex h-[40px] flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-full bg-primary px-[14px] text-[12px] font-bold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                {copied ? <Check className="h-[14px] w-[14px]" /> : <Copy className="h-[14px] w-[14px]" />}
                <span>{copied ? "Copied" : "Copy Image"}</span>
              </button>
              <button
                type="button"
                disabled={selectedIndices.length === 0}
                onClick={handleSavePng}
                className="flex h-[40px] flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-full bg-surface-container-high px-[14px] text-[12px] font-bold text-on-surface transition-colors hover:bg-surface-container-highest disabled:opacity-40"
              >
                <Download className="h-[14px] w-[14px]" />
                <span>Save PNG</span>
              </button>
            </div>
            {statusMessage ? (
              <p className="text-center text-[11px] font-semibold text-on-surface-variant">
                {statusMessage}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};

export default LyricCardModal;
