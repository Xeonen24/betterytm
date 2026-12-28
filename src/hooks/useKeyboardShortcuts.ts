import { useEffect, useRef } from "react";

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
  const handlersRef = useRef<ShortcutHandlers>(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const current = handlersRef.current;
      if (current.isSuspended) return;

      const target = event.target;
      const isEditing =
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        current.onFocusSearch();
        return;
      }

      if (event.key === "Escape") {
        current.onEscape();
        return;
      }

      if (isEditing || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      switch (event.key) {
        case " ":
          event.preventDefault();
          current.onPlayPause();
          break;
        case "ArrowRight":
          event.preventDefault();
          current.onSeekRelative(5);
          break;
        case "ArrowLeft":
          event.preventDefault();
          current.onSeekRelative(-5);
          break;
        case "ArrowUp":
          event.preventDefault();
          current.onVolumeRelative(0.05);
          break;
        case "ArrowDown":
          event.preventDefault();
          current.onVolumeRelative(-0.05);
          break;
        case "m":
        case "M":
          current.onToggleMute();
          break;
        case "l":
        case "L":
          current.onLike();
          break;
        case "n":
        case "N":
          current.onNext();
          break;
        case "p":
        case "P":
          current.onPrevious();
          break;
        case "/":
          event.preventDefault();
          current.onFocusSearch();
          break;
        case "?":
          event.preventDefault();
          current.onOpenSettings();
          break;
        default:
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
}
