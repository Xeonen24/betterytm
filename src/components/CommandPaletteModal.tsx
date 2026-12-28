import React, { useEffect, useMemo, useRef, useState } from "react";
import { Command, Search } from "lucide-react";

export interface PaletteCommand {
  id: string;
  label: string;
  subtitle?: string;
  category: string;
  keywords?: string;
  onExecute: () => void;
}

interface CommandPaletteModalProps {
  isOpen: boolean;
  commands: PaletteCommand[];
  onSearchYouTubeMusic: (query: string) => void;
  onClose: () => void;
}

function scoreCommand(command: PaletteCommand, normalizedQuery: string): number {
  if (!normalizedQuery) return 1;
  const labelLower = command.label.toLowerCase();
  const haystack = `${labelLower} ${(command.subtitle ?? "").toLowerCase()} ${command.category.toLowerCase()} ${(command.keywords ?? "").toLowerCase()}`;

  if (labelLower === normalizedQuery) return 100;
  if (labelLower.startsWith(normalizedQuery)) return 80;
  if (labelLower.includes(normalizedQuery)) return 60;
  if (haystack.includes(normalizedQuery)) return 40;

  // Multi-word token match (e.g. "sleep 30", "dark theme")
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  if (tokens.length > 1 && tokens.every((token) => haystack.includes(token))) {
    return 35;
  }

  // Subsequence fuzzy match
  let queryIndex = 0;
  for (let index = 0; index < labelLower.length && queryIndex < normalizedQuery.length; index += 1) {
    if (labelLower[index] === normalizedQuery[queryIndex]) {
      queryIndex += 1;
    }
  }
  return queryIndex === normalizedQuery.length ? 20 : 0;
}

const CommandPaletteModal: React.FC<CommandPaletteModalProps> = (props) => {
  const { isOpen, commands, onSearchYouTubeMusic, onClose } = props;

  const [query, setQuery] = useState<string>("");
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const activeRowRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery("");
    setSelectedIndex(0);
    const timerId = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(timerId);
  }, [isOpen]);

  const filteredCommands = useMemo<PaletteCommand[]>(() => {
    const normalized = query.trim().toLowerCase();
    const scored: Array<{ command: PaletteCommand; score: number }> = [];
    for (const command of commands) {
      const score = scoreCommand(command, normalized);
      if (score > 0) {
        scored.push({ command, score });
      }
    }
    if (normalized) {
      scored.sort((left, right) => right.score - left.score);
    }
    const items = scored.slice(0, 40).map((entry) => entry.command);
    if (normalized.length >= 2) {
      items.push({
        id: "search-ytm-fallback",
        label: `Search YouTube Music for "${query.trim()}"`,
        category: "Search",
        onExecute: () => onSearchYouTubeMusic(query.trim()),
      });
    }
    return items;
  }, [commands, onSearchYouTubeMusic, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    activeRowRef.current?.scrollIntoView({ block: "nearest" });
  }, [isOpen, selectedIndex]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const runCommand = (command: PaletteCommand) => {
    onClose();
    command.onExecute();
  };

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelectedIndex((previous) =>
        filteredCommands.length === 0 ? 0 : (previous + 1) % filteredCommands.length
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelectedIndex((previous) =>
        filteredCommands.length === 0
          ? 0
          : (previous - 1 + filteredCommands.length) % filteredCommands.length
      );
    } else if (event.key === "Enter" && filteredCommands[selectedIndex]) {
      event.preventDefault();
      runCommand(filteredCommands[selectedIndex]);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-surface-dim/70 px-[20px] pt-[12vh] backdrop-blur-[2px]"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Command Palette"
        className="flex max-h-[68vh] w-full max-w-[560px] flex-col overflow-hidden rounded-[26px] border border-outline-variant/60 bg-surface-container-low shadow-2xl"
      >
        <div className="flex shrink-0 items-center gap-[10px] border-b border-outline-variant/40 px-[16px] py-[12px]">
          <Search className="h-[18px] w-[18px] shrink-0 text-on-surface-variant" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleInputKeyDown}
            spellCheck={false}
            placeholder="Jump to playlist, song, EQ, stats, settings..."
            className="w-full bg-transparent text-[14px] font-medium text-on-surface placeholder:text-on-surface-variant/65 focus:outline-none"
          />
          <span className="shrink-0 rounded-[6px] bg-surface-container-high px-[7px] py-[2px] text-[10px] font-bold text-on-surface-variant">
            ESC
          </span>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-[8px]">
          {filteredCommands.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-[6px] py-[36px] text-on-surface-variant">
              <Command className="h-[24px] w-[24px] opacity-50" />
              <p className="text-[13px] font-semibold">No matching commands</p>
            </div>
          ) : (
            <div className="space-y-[2px]">
              {filteredCommands.map((command, index) => {
                const isSelected = index === selectedIndex;
                return (
                  <button
                    key={command.id}
                    ref={isSelected ? activeRowRef : undefined}
                    type="button"
                    onMouseEnter={() => setSelectedIndex(index)}
                    onClick={() => runCommand(command)}
                    className={
                      isSelected
                        ? "flex w-full cursor-pointer items-center justify-between gap-[12px] rounded-[14px] bg-secondary-container px-[12px] py-[9px] text-left text-on-secondary-container"
                        : "flex w-full cursor-pointer items-center justify-between gap-[12px] rounded-[14px] px-[12px] py-[9px] text-left text-on-surface hover:bg-surface-container-high"
                    }
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-bold">{command.label}</div>
                      {command.subtitle ? (
                        <div className="truncate text-[11px] opacity-75">{command.subtitle}</div>
                      ) : null}
                    </div>
                    <span className="shrink-0 rounded-full bg-surface-container-highest/70 px-[8px] py-[2px] text-[10px] font-bold uppercase opacity-80">
                      {command.category}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CommandPaletteModal;
