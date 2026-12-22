import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ExternalLink,
  ListEnd,
  ListStart,
  Pencil,
  Pin,
  Radio,
  Share2,
  Shuffle,
  Trash2,
} from "lucide-react";
import type { BrowseCardItem } from "../types/player";

export interface PlaylistMenuTarget {
  playlistId: string;
  browseId: string;
  title: string;
  subtitle: string;
  artworkUrl: string;
  isAutoPlaylist: boolean;
  isPinned: boolean;
  sourceItem: BrowseCardItem;
}

export interface PlaylistContextMenuState {
  target: PlaylistMenuTarget;
  anchorX: number;
  anchorY: number;
}

interface PlaylistContextMenuProps {
  menuState: PlaylistContextMenuState | null;
  onClose: () => void;
  onShufflePlay: (target: PlaylistMenuTarget) => void;
  onStartMix: (target: PlaylistMenuTarget) => void;
  onEditPlaylist: (target: PlaylistMenuTarget) => void;
  onPlayNext: (target: PlaylistMenuTarget) => void;
  onAddToQueue: (target: PlaylistMenuTarget) => void;
  onTogglePin: (target: PlaylistMenuTarget) => void;
  onShare: (target: PlaylistMenuTarget) => void;
  onOpenInBrowser: (target: PlaylistMenuTarget) => void;
  onDeletePlaylist: (target: PlaylistMenuTarget) => void;
}

const PlaylistContextMenu: React.FC<PlaylistContextMenuProps> = (props) => {
  const {
    menuState,
    onClose,
    onShufflePlay,
    onStartMix,
    onEditPlaylist,
    onPlayNext,
    onAddToQueue,
    onTogglePin,
    onShare,
    onOpenInBrowser,
    onDeletePlaylist,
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
  const runAndClose = (handler: (playlist: PlaylistMenuTarget) => void) => {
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
        {target.subtitle ? (
          <p className="truncate text-[11px] text-on-surface-variant">{target.subtitle}</p>
        ) : null}
      </div>

      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(onShufflePlay)}
        className="flex w-full cursor-pointer items-center gap-[12px] rounded-[12px] px-[12px] py-[9px] text-left text-[13px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
      >
        <Shuffle className="h-[16px] w-[16px] shrink-0 text-on-surface-variant" />
        <span>Shuffle play</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(onStartMix)}
        className="flex w-full cursor-pointer items-center gap-[12px] rounded-[12px] px-[12px] py-[9px] text-left text-[13px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
      >
        <Radio className="h-[16px] w-[16px] shrink-0 text-on-surface-variant" />
        <span>Start mix</span>
      </button>

      {!target.isAutoPlaylist ? (
        <button
          type="button"
          role="menuitem"
          onClick={() => runAndClose(onEditPlaylist)}
          className="flex w-full cursor-pointer items-center gap-[12px] rounded-[12px] px-[12px] py-[9px] text-left text-[13px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
        >
          <Pencil className="h-[16px] w-[16px] shrink-0 text-on-surface-variant" />
          <span>Edit playlist</span>
        </button>
      ) : null}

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

      <div className="my-[4px] border-t border-outline-variant/40" />

      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(onTogglePin)}
        className="flex w-full cursor-pointer items-center gap-[12px] rounded-[12px] px-[12px] py-[9px] text-left text-[13px] font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
      >
        <Pin
          className={
            target.isPinned
              ? "h-[16px] w-[16px] shrink-0 fill-current text-primary"
              : "h-[16px] w-[16px] shrink-0 text-on-surface-variant"
          }
        />
        <span>{target.isPinned ? "Unpin playlist" : "Pin playlist"}</span>
      </button>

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

      {!target.isAutoPlaylist ? (
        <>
          <div className="my-[4px] border-t border-outline-variant/40" />
          <button
            type="button"
            role="menuitem"
            onClick={() => runAndClose(onDeletePlaylist)}
            className="flex w-full cursor-pointer items-center gap-[12px] rounded-[12px] px-[12px] py-[9px] text-left text-[13px] font-medium text-error transition-colors hover:bg-error/10"
          >
            <Trash2 className="h-[16px] w-[16px] shrink-0" />
            <span>Delete playlist</span>
          </button>
        </>
      ) : null}
    </div>,
    document.body
  );
};

export default PlaylistContextMenu;
