import React from "react";
import { Play, RefreshCw } from "lucide-react";
import type { BrowseCardItem, BrowseSection } from "../types/player";

interface BrowseViewProps {
  title: string;
  subtitle: string;
  sections: BrowseSection[];
  isSignedIn: boolean;
  isLoading: boolean;
  onRefresh: () => void;
  onSelectCard: (item: BrowseCardItem) => void;
  onOpenSignIn: () => void;
}

const BrowseView: React.FC<BrowseViewProps> = (props) => {
  const {
    title,
    subtitle,
    sections,
    isSignedIn,
    isLoading,
    onRefresh,
    onSelectCard,
    onOpenSignIn,
  } = props;

  return (
    <div className="flex h-full flex-col gap-[18px] overflow-hidden p-[24px]">
      <div className="flex shrink-0 items-center justify-between gap-[12px]">
        <div>
          <h1 className="text-[22px] font-extrabold tracking-tight text-on-surface">{title}</h1>
          <p className="text-[13px] text-on-surface-variant">{subtitle}</p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          className="flex h-[38px] cursor-pointer items-center gap-[8px] rounded-full bg-surface-container-high px-[16px] text-[12px] font-bold text-on-surface transition-colors hover:bg-surface-container-highest"
        >
          <RefreshCw className={isLoading ? "h-[14px] w-[14px] animate-spin" : "h-[14px] w-[14px]"} />
          <span>Refresh</span>
        </button>
      </div>

      {!isSignedIn ? (
        <div className="flex shrink-0 items-center justify-between gap-[12px] rounded-[20px] bg-tertiary-container px-[18px] py-[14px] text-on-tertiary-container">
          <div>
            <p className="text-[13px] font-bold">Google account not signed in</p>
            <p className="text-[12px] opacity-90">
              Open the hidden YouTube Music engine once to sign in and unlock personalized Home & Library shelves.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSignIn}
            className="shrink-0 cursor-pointer rounded-full bg-on-tertiary-container px-[14px] py-[8px] text-[12px] font-bold text-tertiary-container"
          >
            Sign In
          </button>
        </div>
      ) : null}

      <div className="min-h-0 flex-1 space-y-[26px] overflow-y-auto pr-[4px]">
        {sections.length === 0 ? (
          <div className="flex h-[240px] flex-col items-center justify-center gap-[8px] rounded-[24px] bg-surface-container-low p-[24px] text-center text-on-surface-variant">
            <p className="text-[14px] font-semibold text-on-surface">
              {isLoading ? "Loading YouTube Music feed..." : "No items loaded yet"}
            </p>
            <p className="max-w-[380px] text-[12px]">
              Click Refresh once the engine finishes loading, or open the Engine window to inspect playback.
            </p>
          </div>
        ) : (
          sections.map((section) => (
            <section key={section.title} className="space-y-[12px]">
              <h2 className="text-[16px] font-bold tracking-tight text-on-surface">
                {section.title}
              </h2>
              <div className="grid grid-cols-2 gap-[14px] sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                {section.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectCard(item)}
                    className="group flex cursor-pointer flex-col gap-[10px] rounded-[22px] bg-surface-container-low p-[12px] text-left transition-colors hover:bg-surface-container-high"
                  >
                    <div className="relative aspect-square w-full overflow-hidden rounded-[16px] bg-surface-container-highest">
                      {item.artworkUrl ? (
                        <img
                          src={item.artworkUrl}
                          alt={item.title}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : null}
                      <div className="absolute right-[10px] bottom-[10px] flex h-[38px] w-[38px] translate-y-[6px] items-center justify-center rounded-full bg-primary text-on-primary opacity-0 shadow-lg transition-all group-hover:translate-y-0 group-hover:opacity-100">
                        <Play className="ml-[2px] h-[16px] w-[16px] fill-current" />
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-bold text-on-surface">
                        {item.title}
                      </div>
                      <div className="truncate text-[12px] text-on-surface-variant">
                        {item.subtitle}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
};

export default BrowseView;
