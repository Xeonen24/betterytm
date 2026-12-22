import { useEffect } from "react";

interface ShortcutHandlers {
  onPlayPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSeekRelative: (deltaSeconds: number) => void;
  onVolumeRelative: (deltaVolume: number) => void;
  onToggleMute: () => void;
  onLike: () => void;
  onFocusSearch: () => void;
  onEscape: () => void;
  onOpenSettings: () => void;
  isSuspended: boolean;
}

export function useKeyboardShortcuts(handlers: ShortcutHandlers): void {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (handlers.isSuspended) return;

      const target = event.target;
      const isEditing =
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        handlers.onFocusSearch();
        return;
      }

      if (event.key === "Escape") {
        handlers.onEscape();
        return;
      }

      if (isEditing || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      switch (event.key) {
        case " ":
          event.preventDefault();
          handlers.onPlayPause();
          break;
        case "ArrowRight":
          event.preventDefault();
          handlers.onSeekRelative(5);
          break;
        case "ArrowLeft":
          event.preventDefault();
          handlers.onSeekRelative(-5);
          break;
        case "ArrowUp":
          event.preventDefault();
          handlers.onVolumeRelative(0.05);
          break;
        case "ArrowDown":
          event.preventDefault();
          handlers.onVolumeRelative(-0.05);
          break;
        case "m":
        case "M":
          handlers.onToggleMute();
          break;
        case "l":
        case "L":
          handlers.onLike();
          break;
        case "n":
        case "N":
          handlers.onNext();
          break;
        case "p":
        case "P":
          handlers.onPrevious();
          break;
        case "/":
          event.preventDefault();
          handlers.onFocusSearch();
          break;
        case "?":
          event.preventDefault();
          handlers.onOpenSettings();
          break;
        default:
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handlers]);
}
