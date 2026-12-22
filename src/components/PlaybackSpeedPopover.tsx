import React, { useEffect, useRef, useState } from "react";
import { Gauge } from "lucide-react";

interface PlaybackSpeedPopoverProps {
  rate: number;
  onSelect: (rate: number) => void;
}

const RATE_OPTIONS: number[] = [0.5, 0.75, 1, 1.25, 1.5, 2];

const PlaybackSpeedPopover: React.FC<PlaybackSpeedPopoverProps> = (props) => {
  const { rate, onSelect } = props;

  const [isOpen, setIsOpen] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    window.addEventListener("mousedown", handlePointerDown);
    return () => window.removeEventListener("mousedown", handlePointerDown);
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((previous) => !previous)}
        aria-label="Playback speed"
        title="Playback speed"
        className={
          rate !== 1
            ? "flex h-[36px] cursor-pointer items-center gap-[5px] rounded-full bg-primary-container px-[12px] text-[12px] font-bold text-on-primary-container"
            : "flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant hover:text-on-surface"
        }
      >
        <Gauge className="h-[15px] w-[15px]" />
        {rate !== 1 ? <span className="tabular-nums">{rate}x</span> : null}
      </button>

      {isOpen ? (
        <div className="absolute right-0 bottom-[44px] z-40 w-[150px] rounded-[18px] border border-outline-variant/60 bg-surface-container-high p-[6px] shadow-2xl">
          <p className="px-[10px] py-[6px] text-[11px] font-bold text-on-surface-variant uppercase">
            Speed
          </p>
          {RATE_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={option === rate}
              onClick={() => {
                setIsOpen(false);
                onSelect(option);
              }}
              className={
                option === rate
                  ? "flex w-full cursor-pointer items-center rounded-[12px] bg-secondary-container px-[10px] py-[8px] text-left text-[13px] font-bold text-on-secondary-container"
                  : "flex w-full cursor-pointer items-center rounded-[12px] px-[10px] py-[8px] text-left text-[13px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
              }
            >
              {option === 1 ? "Normal" : `${option}x`}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
};

export default PlaybackSpeedPopover;
