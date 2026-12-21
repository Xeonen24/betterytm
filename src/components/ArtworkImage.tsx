import React, { useEffect, useState } from "react";
import { Disc3 } from "lucide-react";

interface ArtworkImageProps {
  src: string;
  alt: string;
  videoId?: string | null;
  className?: string;
  fallbackIconClassName?: string;
}

type ArtworkStage = "primary" | "ytimg" | "failed";

function normalizeThumbnailUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("//")) {
    return `https:${trimmed}`;
  }
  return trimmed;
}

const ArtworkImage: React.FC<ArtworkImageProps> = (props) => {
  const { src, alt, videoId, className, fallbackIconClassName } = props;

  const normalizedPrimary = normalizeThumbnailUrl(src);
  const ytimgFallback = videoId
    ? `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`
    : "";

  const [stage, setStage] = useState<ArtworkStage>(
    normalizedPrimary ? "primary" : ytimgFallback ? "ytimg" : "failed"
  );

  useEffect(() => {
    setStage(normalizedPrimary ? "primary" : ytimgFallback ? "ytimg" : "failed");
  }, [normalizedPrimary, ytimgFallback]);

  const activeSrc =
    stage === "primary"
      ? normalizedPrimary
      : stage === "ytimg"
        ? ytimgFallback
        : "";

  if (!activeSrc) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <Disc3
          className={
            fallbackIconClassName ?? "h-[24px] w-[24px] text-on-surface-variant opacity-60"
          }
        />
      </div>
    );
  }

  const handleError = () => {
    if (stage === "primary" && ytimgFallback && normalizedPrimary !== ytimgFallback) {
      setStage("ytimg");
    } else {
      setStage("failed");
    }
  };

  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      decoding="async"
      onError={handleError}
      className={className ?? "h-full w-full object-cover"}
    />
  );
};

export default ArtworkImage;
