import React from "react";
import { LayoutGrid, List } from "lucide-react";

export type ViewMode = "grid" | "list";

const VIEW_MODE_STORAGE_KEY = "betterytm.viewMode";

export function readSavedViewMode(): ViewMode {
  try {
    const saved = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    if (saved === "grid" || saved === "list") {
      return saved;
    }
  } catch (_error) {
    // Ignore storage errors
  }
  return "list";
}

export function saveViewMode(mode: ViewMode): void {
  try {
    window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
  } catch (_error) {
    // Ignore storage errors
  }
}

interface ViewModeToggleProps {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
  size?: "compact" | "tall";
}

const ViewModeToggle: React.FC<ViewModeToggleProps> = (props) => {
  const { value, onChange, size = "compact" } = props;
  const isTall = size === "tall";

  return (
    <div
      className={
        isTall
          ? "flex h-[48px] shrink-0 items-center rounded-full bg-surface-container-high p-[4px]"
          : "flex h-[38px] shrink-0 items-center rounded-full bg-surface-container-high p-[3px]"
      }
    >
      <button
        type="button"
        onClick={() => onChange("list")}
        aria-label="List view"
        title="List view"
        aria-pressed={value === "list"}
        className={
          value === "list"
            ? isTall
              ? "flex h-[40px] w-[42px] cursor-pointer items-center justify-center rounded-full bg-secondary-container text-on-secondary-container transition-colors"
              : "flex h-[32px] w-[34px] cursor-pointer items-center justify-center rounded-full bg-secondary-container text-on-secondary-container transition-colors"
            : isTall
              ? "flex h-[40px] w-[42px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:text-on-surface"
              : "flex h-[32px] w-[34px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:text-on-surface"
        }
      >
        <List className={isTall ? "h-[18px] w-[18px]" : "h-[15px] w-[15px]"} />
      </button>
      <button
        type="button"
        onClick={() => onChange("grid")}
        aria-label="Grid view"
        title="Grid view"
        aria-pressed={value === "grid"}
        className={
          value === "grid"
            ? isTall
              ? "flex h-[40px] w-[42px] cursor-pointer items-center justify-center rounded-full bg-secondary-container text-on-secondary-container transition-colors"
              : "flex h-[32px] w-[34px] cursor-pointer items-center justify-center rounded-full bg-secondary-container text-on-secondary-container transition-colors"
            : isTall
              ? "flex h-[40px] w-[42px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:text-on-surface"
              : "flex h-[32px] w-[34px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:text-on-surface"
        }
      >
        <LayoutGrid className={isTall ? "h-[18px] w-[18px]" : "h-[15px] w-[15px]"} />
      </button>
    </div>
  );
};

export default ViewModeToggle;
