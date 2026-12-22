import React, { useEffect, useState } from "react";
import { Globe, Link2, Lock, X } from "lucide-react";

type PlaylistPrivacy = "PUBLIC" | "UNLISTED" | "PRIVATE";

interface NewPlaylistModalProps {
  isOpen: boolean;
  isSubmitting: boolean;
  mode?: "create" | "edit";
  initialTitle?: string;
  initialDescription?: string;
  initialPrivacy?: PlaylistPrivacy;
  initialVideoTitle?: string | null;
  onClose: () => void;
  onCreate: (title: string, description: string, privacyStatus: PlaylistPrivacy) => void;
}

const PRIVACY_OPTIONS: Array<{
  value: PlaylistPrivacy;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { value: "PUBLIC", label: "Public", icon: Globe },
  { value: "UNLISTED", label: "Unlisted", icon: Link2 },
  { value: "PRIVATE", label: "Private", icon: Lock },
];

const NewPlaylistModal: React.FC<NewPlaylistModalProps> = (props) => {
  const {
    isOpen,
    isSubmitting,
    mode = "create",
    initialTitle = "",
    initialDescription = "",
    initialPrivacy = "PUBLIC",
    initialVideoTitle,
    onClose,
    onCreate,
  } = props;

  const [title, setTitle] = useState<string>(initialTitle);
  const [description, setDescription] = useState<string>(initialDescription);
  const [privacyStatus, setPrivacyStatus] = useState<PlaylistPrivacy>(initialPrivacy);

  useEffect(() => {
    if (isOpen) {
      setTitle(initialTitle);
      setDescription(initialDescription);
      setPrivacyStatus(initialPrivacy);
    }
  }, [isOpen, initialTitle, initialDescription, initialPrivacy]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle || isSubmitting) return;
    onCreate(trimmedTitle, description.trim(), privacyStatus);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-surface-dim/75 p-[20px] backdrop-blur-[2px]"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-playlist-title"
        className="w-full max-w-[448px] rounded-[28px] border border-outline-variant/50 bg-surface-container-low p-[24px] shadow-2xl"
      >
        <div className="mb-[20px] flex items-center justify-between gap-[12px]">
          <div className="min-w-0">
            <h2 id="new-playlist-title" className="text-[20px] font-extrabold tracking-tight text-on-surface">
              {mode === "edit" ? "Edit playlist" : "New playlist"}
            </h2>
            {initialVideoTitle ? (
              <p className="mt-[2px] truncate text-[12px] text-on-surface-variant">
                Adding: {initialVideoTitle}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-[34px] w-[34px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
          >
            <X className="h-[16px] w-[16px]" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-[16px]">
          <div className="space-y-[6px]">
            <label htmlFor="playlist-title-input" className="block pl-[4px] text-[12px] font-semibold text-on-surface-variant">
              Title
            </label>
            <input
              id="playlist-title-input"
              type="text"
              autoFocus
              spellCheck={false}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Give your playlist a name"
              className="h-[46px] w-full rounded-[16px] bg-surface-container-high px-[16px] text-[14px] font-medium text-on-surface placeholder:text-on-surface-variant/60 focus:ring-2 focus:ring-primary focus:outline-none"
            />
          </div>

          <div className="space-y-[6px]">
            <label htmlFor="playlist-desc-input" className="block pl-[4px] text-[12px] font-semibold text-on-surface-variant">
              Description
            </label>
            <input
              id="playlist-desc-input"
              type="text"
              spellCheck={false}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Add an optional description"
              className="h-[46px] w-full rounded-[16px] bg-surface-container-high px-[16px] text-[14px] font-medium text-on-surface placeholder:text-on-surface-variant/60 focus:ring-2 focus:ring-primary focus:outline-none"
            />
          </div>

          <div className="space-y-[8px]">
            <span className="block pl-[4px] text-[12px] font-semibold text-on-surface-variant">
              Privacy
            </span>
            <div className="grid grid-cols-3 gap-[6px] rounded-[16px] bg-surface-container-high p-[4px]">
              {PRIVACY_OPTIONS.map((option) => {
                const IconComponent = option.icon;
                const isSelected = privacyStatus === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setPrivacyStatus(option.value)}
                    aria-pressed={isSelected}
                    className={
                      isSelected
                        ? "flex h-[36px] cursor-pointer items-center justify-center gap-[6px] rounded-[12px] bg-secondary-container text-[12px] font-bold text-on-secondary-container transition-colors"
                        : "flex h-[36px] cursor-pointer items-center justify-center gap-[6px] rounded-[12px] text-[12px] font-semibold text-on-surface-variant transition-colors hover:text-on-surface"
                    }
                  >
                    <IconComponent className="h-[14px] w-[14px] shrink-0" />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-[8px] pt-[10px]">
            <button
              type="button"
              onClick={onClose}
              className="h-[40px] cursor-pointer rounded-full bg-surface-container-high px-[18px] text-[13px] font-bold text-on-surface transition-colors hover:bg-surface-container-highest"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!title.trim() || isSubmitting}
              className="h-[40px] cursor-pointer rounded-full bg-primary px-[22px] text-[13px] font-bold text-on-primary transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isSubmitting
                ? mode === "edit"
                  ? "Saving..."
                  : "Creating..."
                : mode === "edit"
                  ? "Save"
                  : "Create"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default NewPlaylistModal;
