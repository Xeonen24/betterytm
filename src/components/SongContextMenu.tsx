import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ExternalLink,
  Disc3,
  ListEnd,
  ListMinus,
  ListPlus,
  ListStart,
  Radio,
  Share2,
  ThumbsUp,
  Trash2,
  UserRound,
} from "lucide-react";

export interface SongMenuTarget {
  videoId: string;
  title: string;
  artist?: string;
  album?: string;
  artistBrowseId?: string | null;
  albumBrowseId?: string | null;
  playlistId?: string | null;
  setVideoId?: string | null;
  isInQueue?: boolean;
  isLiked?: boolean;
}

export interface SongContextMenuState {
  target: SongMenuTarget;
  anchorX: number;
  anchorY: number;
}

interface SongContextMenuProps {
  menuState: SongContextMenuState | null;
  onClose: () => void;
  onStartMix: (target: SongMenuTarget) => void;
  onPlayNext: (target: SongMenuTarget) => void;
  onAddToQueue: (target: SongMenuTarget) => void;
  onToggleLike: (target: SongMenuTarget) => void;
  onSaveToPlaylist: (target: SongMenuTarget) => void;
  onRemoveFromPlaylist: (target: SongMenuTarget) => void;
  onRemoveFromQueue: (target: SongMenuTarget) => void;
  onGoToAlbum: (target: SongMenuTarget) => void;
  onGoToArtist: (target: SongMenuTarget) => void;
  onShare: (target: SongMenuTarget) => void;
  onOpenInBrowser: (target: SongMenuTarget) => void;
}

const SongContextMenu: React.FC<SongContextMenuProps> = (props) => {
  const {
    menuState,
    onClose,
    onStartMix,
    onPlayNext,
    onAddToQueue,
    onToggleLike,
    onSaveToPlaylist,
    onRemoveFromPlaylist,
    onRemoveFromQueue,
    onGoToAlbum,
    onGoToArtist,
    onShare,
    onOpenInBrowser,
  } = props;

  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number }>({
    left: 0,
    top: 0,
  });

  useLayoutEffect(() => {
    if (!menuState || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const padding = 10;
    const maxLeft = Math.max(padding, window.innerWidth - rect.width - padding);
    const maxTop = Math.max(padding, window.innerHeight - rect.height - padding);
    setPosition({
      left: Math.min(Math.max(padding, menuState.anchorX), maxLeft),
      top: Math.min(Math.max(padding, menuState.anchorY), maxTop),
    });
  }, [menuState]);

  useEffect(() => {
    if (!menuState) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    const handleScroll = () => {
      onClose();
    };
    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleScroll);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleScroll);
    };
  }, [menuState, onClose]);

  if (!menuState) return null;

  const { target } = menuState;
  const runAndClose = (handler: (song: SongMenuTarget) => void) => {
    onClose();
    handler(target);
  };

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      style={{ left: `${position.left}px`, top: `${position.top}px` }}
      className="fixed z-50 w-[232px] overflow-hidden rounded-[18px] border border-outline-variant/60 bg-surface-container-high p-[6px] shadow-2xl"
    >
      <div className="mb-[4px] border-b border-outline-variant/40 px-[12px] py-[8px]">
        <p className="truncate text-[12px] font-bold text-on-surface">{target.title}</p>
        {target.artist ? (
          <p className="truncate text-[11px] text-on-surface-variant">{target.artist}</p>
        ) : null}
      </div>

      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(onStartMix)}
        className="flex w-full cursor-pointer items-center gap-[12px] rounded-[12px] px-[12px] py-[9px] text-left text-[13px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
      >
        <Radio className="h-[16px] w-[16px] shrink-0 text-on-surface-variant" />
        <span>Start mix</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(onPlayNext)}
        className="flex w-full cursor-pointer items-center gap-[12px] rounded-[12px] px-[12px] py-[9px] text-left text-[13px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
      >
        <ListStart className="h-[16px] w-[16px] shrink-0 text-on-surface-variant" />
        <span>Play next</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(onAddToQueue)}
        className="flex w-full cursor-pointer items-center gap-[12px] rounded-[12px] px-[12px] py-[9px] text-left text-[13px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
      >
        <ListEnd className="h-[16px] w-[16px] shrink-0 text-on-surface-variant" />
        <span>Add to queue</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(onToggleLike)}
        className="flex w-full cursor-pointer items-center gap-[12px] rounded-[12px] px-[12px] py-[9px] text-left text-[13px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
      >
        <ThumbsUp
          className={
            target.isLiked
              ? "h-[16px] w-[16px] shrink-0 fill-current text-primary"
              : "h-[16px] w-[16px] shrink-0 text-on-surface-variant"
          }
        />
        <span>{target.isLiked ? "Remove from liked songs" : "Add to liked songs"}</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(onSaveToPlaylist)}
        className="flex w-full cursor-pointer items-center gap-[12px] rounded-[12px] px-[12px] py-[9px] text-left text-[13px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
      >
        <ListPlus className="h-[16px] w-[16px] shrink-0 text-on-surface-variant" />
        <span>Save to playlist</span>
      </button>

      {target.playlistId ? (
        <button
          type="button"
          role="menuitem"
          onClick={() => runAndClose(onRemoveFromPlaylist)}
          className="flex w-full cursor-pointer items-center gap-[12px] rounded-[12px] px-[12px] py-[9px] text-left text-[13px] font-medium text-error transition-colors hover:bg-error/10"
        >
          <Trash2 className="h-[16px] w-[16px] shrink-0" />
          <span>Remove from playlist</span>
        </button>
      ) : null}

      {target.isInQueue ? (
        <button
          type="button"
          role="menuitem"
          onClick={() => runAndClose(onRemoveFromQueue)}
          className="flex w-full cursor-pointer items-center gap-[12px] rounded-[12px] px-[12px] py-[9px] text-left text-[13px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
        >
          <ListMinus className="h-[16px] w-[16px] shrink-0 text-on-surface-variant" />
          <span>Remove from queue</span>
        </button>
      ) : null}

      {(target.album || target.albumBrowseId || target.artist || target.artistBrowseId) ? (
        <div className="my-[4px] border-t border-outline-variant/40" />
      ) : null}

      {target.album || target.albumBrowseId ? (
        <button
          type="button"
          role="menuitem"
          onClick={() => runAndClose(onGoToAlbum)}
          className="flex w-full cursor-pointer items-center gap-[12px] rounded-[12px] px-[12px] py-[9px] text-left text-[13px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
        >
          <Disc3 className="h-[16px] w-[16px] shrink-0 text-on-surface-variant" />
          <span>Go to album</span>
        </button>
      ) : null}

      {target.artist || target.artistBrowseId ? (
        <button
          type="button"
          role="menuitem"
          onClick={() => runAndClose(onGoToArtist)}
          className="flex w-full cursor-pointer items-center gap-[12px] rounded-[12px] px-[12px] py-[9px] text-left text-[13px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
        >
          <UserRound className="h-[16px] w-[16px] shrink-0 text-on-surface-variant" />
          <span>Go to artist</span>
        </button>
      ) : null}

      <div className="my-[4px] border-t border-outline-variant/40" />

      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(onShare)}
        className="flex w-full cursor-pointer items-center gap-[12px] rounded-[12px] px-[12px] py-[9px] text-left text-[13px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
      >
        <Share2 className="h-[16px] w-[16px] shrink-0 text-on-surface-variant" />
        <span>Share</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(onOpenInBrowser)}
        className="flex w-full cursor-pointer items-center gap-[12px] rounded-[12px] px-[12px] py-[9px] text-left text-[13px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
      >
        <ExternalLink className="h-[16px] w-[16px] shrink-0 text-on-surface-variant" />
        <span>Open in browser</span>
      </button>
    </div>,
    document.body
  );
};

export default SongContextMenu;
