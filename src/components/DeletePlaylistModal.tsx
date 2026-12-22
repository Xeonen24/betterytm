import React, { useEffect } from "react";
import { X } from "lucide-react";

interface DeletePlaylistModalProps {
  title: string | null;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

const DeletePlaylistModal: React.FC<DeletePlaylistModalProps> = (props) => {
  const { title, isDeleting, onCancel, onConfirm } = props;

  useEffect(() => {
    if (!title) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [title, onCancel]);

  if (!title) return null;

  return (
    <div
      onClick={onCancel}
      className="fixed inset-0 z-50 flex items-center justify-center bg-surface-dim/75 p-[20px]"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-playlist-title"
        className="w-full max-w-[400px] rounded-[24px] border border-outline-variant/60 bg-surface-container p-[24px] shadow-2xl"
      >
        <div className="mb-[12px] flex items-center justify-between">
          <h2 id="delete-playlist-title" className="text-[19px] font-extrabold text-on-surface">
            Delete playlist
          </h2>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
          >
            <X className="h-[16px] w-[16px]" />
          </button>
        </div>

        <p className="text-[13px] leading-[1.5] text-on-surface-variant">
          Are you sure you want to delete <span className="font-bold text-on-surface">{title}</span> from YouTube Music?
        </p>

        <div className="mt-[22px] flex items-center justify-end gap-[8px]">
          <button
            type="button"
            onClick={onCancel}
            className="h-[40px] cursor-pointer rounded-full bg-surface-container-high px-[18px] text-[13px] font-bold text-on-surface transition-colors hover:bg-surface-container-highest"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onConfirm}
            className="h-[40px] cursor-pointer rounded-full bg-error px-[22px] text-[13px] font-bold text-on-error transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {isDeleting ? "Deleting..." : "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default DeletePlaylistModal;
