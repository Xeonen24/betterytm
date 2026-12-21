import React from "react";
import { motion } from "motion/react";
import { Home, Library, Search } from "lucide-react";
import type { NavigationTab } from "../types/player";

interface NavigationRailProps {
  activeTab: NavigationTab;
  onSelectTab: (tab: NavigationTab) => void;
}

interface RailEntry {
  id: NavigationTab;
  label: string;
  icon: React.FC<{ className?: string }>;
}

const RAIL_ITEMS: RailEntry[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "search", label: "Search", icon: Search },
  { id: "library", label: "Library", icon: Library },
];

const NavigationRail: React.FC<NavigationRailProps> = (props) => {
  const { activeTab, onSelectTab } = props;

  return (
    <aside className="flex w-[86px] shrink-0 flex-col items-center gap-[12px] border-r border-outline-variant/40 bg-surface-container-low py-[18px]">
      {RAIL_ITEMS.map((entry) => {
        const IconComponent = entry.icon;
        const isActive = activeTab === entry.id;

        return (
          <button
            key={entry.id}
            type="button"
            onClick={() => onSelectTab(entry.id)}
            className="group relative flex w-[68px] cursor-pointer flex-col items-center gap-[5px] py-[4px] focus:outline-none"
          >
            <div className="relative flex h-[34px] w-[56px] items-center justify-center rounded-full">
              {isActive ? (
                <motion.div
                  layoutId="nav-rail-pill"
                  transition={{ type: "spring", stiffness: 420, damping: 28 }}
                  className="absolute inset-0 rounded-full bg-secondary-container"
                />
              ) : (
                <div className="absolute inset-0 rounded-full bg-transparent transition-colors group-hover:bg-surface-container-high" />
              )}
              <IconComponent
                className={
                  isActive
                    ? "relative z-10 h-[20px] w-[20px] text-on-secondary-container"
                    : "relative z-10 h-[20px] w-[20px] text-on-surface-variant transition-colors group-hover:text-on-surface"
                }
              />
            </div>
            <span
              className={
                isActive
                  ? "text-[11px] font-bold text-on-surface"
                  : "text-[11px] font-medium text-on-surface-variant"
              }
            >
              {entry.label}
            </span>
          </button>
        );
      })}
    </aside>
  );
};

export default NavigationRail;
