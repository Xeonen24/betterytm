import React, { useEffect } from "react";
import { ListMusic, Plus, X } from "lucide-react";
import type { BrowseCardItem } from "../types/player";
import ArtworkImage from "./ArtworkImage";
import type { SongMenuTarget } from "./SongContextMenu";

interface SaveToPlaylistModalProps {
  target: SongMenuTarget | null;
  playlists: BrowseCardItem[];
  onClose: () => void;
  onSelectPlaylist: (playlist: BrowseCardItem, target: SongMenuTarget) => void;
  onCreateNewForSong: (target: SongMenuTarget) => void;
}

const SaveToPlaylistModal: React.FC<SaveToPlaylistModalProps> = (props) => {
  const { target, playlists, onClose, onSelectPlaylist, onCreateNewForSong } = props;

  useEffect(() => {
    if (!target) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [target, onClose]);

  if (!target) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-surface-dim/75 p-[20px]"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="save-to-playlist-title"
        className="flex max-h-[520px] w-full max-w-[400px] flex-col overflow-hidden rounded-[24px] border border-outline-variant/60 bg-surface-container p-[20px] shadow-2xl"
      >
        <div className="mb-[14px] flex shrink-0 items-center justify-between gap-[10px]">
          <div className="min-w-0">
            <h2 id="save-to-playlist-title" className="text-[18px] font-extrabold text-on-surface">
              Save to playlist
            </h2>
            <p className="truncate text-[12px] text-on-surface-variant">{target.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-[32px] w-[32px] shrink-0 cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
          >
            <X className="h-[16px] w-[16px]" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => onCreateNewForSong(target)}
          className="mb-[12px] flex h-[42px] shrink-0 cursor-pointer items-center justify-center gap-[8px] rounded-full bg-primary-container px-[16px] text-[13px] font-bold text-on-primary-container transition-colors hover:bg-primary hover:text-on-primary"
        >
          <Plus className="h-[17px] w-[17px]" />
          <span>New playlist</span>
        </button>

        <div className="min-h-0 flex-1 space-y-[6px] overflow-y-auto pr-[4px]">
          {playlists.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-[8px] py-[28px] text-center text-on-surface-variant">
              <ListMusic className="h-[24px] w-[24px] opacity-60" />
              <p className="text-[12px]">No playlists loaded yet. Create one above.</p>
            </div>
          ) : (
            playlists.map((playlist) => (
              <button
                key={playlist.id}
                type="button"
                onClick={() => onSelectPlaylist(playlist, target)}
                className="flex w-full cursor-pointer items-center gap-[12px] rounded-[14px] p-[8px] text-left transition-colors hover:bg-surface-container-high"
              >
                <div className="h-[42px] w-[42px] shrink-0 overflow-hidden rounded-[10px] bg-surface-container-highest">
                  <ArtworkImage
                    src={playlist.artworkUrl}
                    alt={playlist.title}
                    fallbackIconClassName="h-[16px] w-[16px] text-on-surface-variant opacity-50"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-bold text-on-surface">{playlist.title}</p>
                  <p className="truncate text-[11px] text-on-surface-variant">{playlist.subtitle}</p>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default SaveToPlaylistModal;
