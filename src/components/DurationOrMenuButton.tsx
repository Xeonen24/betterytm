import React from "react";
import { Menu } from "lucide-react";

interface DurationOrMenuButtonProps {
  durationText?: string;
  title: string;
  onOpenMenu: (event: React.MouseEvent<HTMLButtonElement>) => void;
}

const DurationOrMenuButton: React.FC<DurationOrMenuButtonProps> = (props) => {
  const { durationText, title, onOpenMenu } = props;

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onOpenMenu(event);
  };

  return (
    <div className="relative flex h-[30px] min-w-[40px] shrink-0 items-center justify-end">
      {durationText ? (
        <span className="text-[11px] font-medium tabular-nums text-on-surface-variant transition-opacity group-hover:opacity-0 group-focus-within:opacity-0">
          {durationText}
        </span>
      ) : null}
      <button
        type="button"
        onClick={handleClick}
        aria-label={`More actions for ${title}`}
        title="More actions"
        className="absolute inset-y-0 right-0 flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant opacity-0 transition-all group-hover:opacity-100 group-focus-within:opacity-100 hover:bg-surface-container-highest hover:text-on-surface"
      >
        <Menu className="h-[15px] w-[15px]" />
      </button>
    </div>
  );
};

export default DurationOrMenuButton;
