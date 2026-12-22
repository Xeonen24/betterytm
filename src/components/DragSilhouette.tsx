import React from "react";
import { createPortal } from "react-dom";
import ArtworkImage from "./ArtworkImage";

export interface DragGhostInfo {
  title: string;
  subtitle: string;
  artworkUrl: string;
  videoId?: string | null;
  clientX: number;
  clientY: number;
}

interface DragSilhouetteProps {
  ghost: DragGhostInfo | null;
}

export const DropGuideBar: React.FC<{ position: "top" | "bottom" }> = (props) => {
  const { position } = props;
  return (
    <div
      aria-hidden="true"
      className={
        position === "top"
          ? "pointer-events-none absolute -top-[4px] right-[6px] left-[6px] z-20 flex items-center"
          : "pointer-events-none absolute right-[6px] -bottom-[4px] left-[6px] z-20 flex items-center"
      }
    >
      <span className="h-[9px] w-[9px] shrink-0 rounded-full bg-primary shadow-sm ring-2 ring-surface" />
      <span className="h-[3px] flex-1 rounded-full bg-primary shadow-sm" />
    </div>
  );
};

const DragSilhouette: React.FC<DragSilhouetteProps> = (props) => {
  const { ghost } = props;
  if (!ghost) return null;

  return createPortal(
    <div
      aria-hidden="true"
      style={{
        transform: `translate3d(${ghost.clientX + 14}px, ${ghost.clientY - 26}px, 0)`,
      }}
      className="pointer-events-none fixed top-0 left-0 z-50 flex w-[268px] items-center gap-[10px] rounded-[16px] border border-primary/60 bg-surface-container-highest/92 p-[8px] opacity-95 shadow-2xl backdrop-blur-md"
    >
      <div className="h-[40px] w-[40px] shrink-0 overflow-hidden rounded-[10px] bg-surface-container">
        <ArtworkImage
          src={ghost.artworkUrl}
          alt={ghost.title}
          videoId={ghost.videoId ?? null}
          fallbackIconClassName="h-[16px] w-[16px] text-on-surface-variant opacity-60"
        />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-bold text-on-surface">{ghost.title}</p>
        {ghost.subtitle ? (
          <p className="truncate text-[11px] text-on-surface-variant">{ghost.subtitle}</p>
        ) : null}
      </div>
    </div>,
    document.body
  );
};

export default DragSilhouette;
