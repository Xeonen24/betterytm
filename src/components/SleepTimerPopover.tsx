import React, { useEffect, useRef, useState } from "react";
import { Timer } from "lucide-react";

export type SleepTimerOption =
  | { kind: "off" }
  | { kind: "minutes"; minutes: number }
  | { kind: "end_of_track" };

interface SleepTimerButtonProps {
  activeLabel: string | null;
  onSelect: (option: SleepTimerOption) => void;
}

const PRESET_OPTIONS: Array<{ label: string; option: SleepTimerOption }> = [
  { label: "Off", option: { kind: "off" } },
  { label: "15 minutes", option: { kind: "minutes", minutes: 15 } },
  { label: "30 minutes", option: { kind: "minutes", minutes: 30 } },
  { label: "45 minutes", option: { kind: "minutes", minutes: 45 } },
  { label: "60 minutes", option: { kind: "minutes", minutes: 60 } },
  { label: "End of track", option: { kind: "end_of_track" } },
];

const SleepTimerButton: React.FC<SleepTimerButtonProps> = (props) => {
  const { activeLabel, onSelect } = props;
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
        aria-label="Sleep timer"
        title="Sleep timer"
        className={
          activeLabel
            ? "flex h-[36px] cursor-pointer items-center gap-[5px] rounded-full bg-primary-container px-[12px] text-[12px] font-bold text-on-primary-container"
            : "flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant hover:text-on-surface"
        }
      >
        <Timer className="h-[15px] w-[15px]" />
        {activeLabel ? <span className="tabular-nums">{activeLabel}</span> : null}
      </button>

      {isOpen ? (
        <div className="absolute right-0 bottom-[44px] z-40 w-[180px] rounded-[18px] border border-outline-variant/60 bg-surface-container-high p-[6px] shadow-2xl">
          <p className="px-[10px] py-[6px] text-[11px] font-bold text-on-surface-variant uppercase">
            Sleep timer
          </p>
          {PRESET_OPTIONS.map((entry) => (
            <button
              key={entry.label}
              type="button"
              onClick={() => {
                setIsOpen(false);
                onSelect(entry.option);
              }}
              className="flex w-full cursor-pointer items-center justify-between rounded-[12px] px-[10px] py-[8px] text-left text-[13px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
            >
              <span>{entry.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
};

export default SleepTimerButton;
