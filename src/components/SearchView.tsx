import React, { useState } from "react";
import { Play, Search } from "lucide-react";
import type { SearchResultItem } from "../types/player";

interface SearchViewProps {
  results: SearchResultItem[];
  lastQuery: string;
  isSearching: boolean;
  onSearch: (query: string) => void;
  onPlayItem: (item: SearchResultItem) => void;
}

const SUGGESTED_QUERIES: string[] = [
  "Lo-fi Beats",
  "Daft Punk",
  "Synthwave",
  "Jazz Piano",
  "Top Charts",
];

const SearchView: React.FC<SearchViewProps> = (props) => {
  const { results, lastQuery, isSearching, onSearch, onPlayItem } = props;
  const [queryInput, setQueryInput] = useState<string>(lastQuery);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = queryInput.trim();
    if (!trimmed) return;
    onSearch(trimmed);
  };

  const handleQuickQuery = (suggestion: string) => {
    setQueryInput(suggestion);
    onSearch(suggestion);
  };

  return (
    <div className="flex h-full flex-col gap-[20px] overflow-hidden p-[24px]">
      <form onSubmit={handleSubmit} className="flex shrink-0 items-center gap-[10px]">
        <div className="relative flex flex-1 items-center">
          <Search className="pointer-events-none absolute left-[16px] h-[18px] w-[18px] text-on-surface-variant" />
          <input
            type="text"
            value={queryInput}
            onChange={(event) => setQueryInput(event.target.value)}
            placeholder="Search songs, albums, artists, playlists..."
            className="h-[48px] w-full rounded-full bg-surface-container-high pr-[18px] pl-[44px] text-[14px] font-medium text-on-surface placeholder:text-on-surface-variant/70 focus:ring-2 focus:ring-primary focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="h-[48px] cursor-pointer rounded-full bg-primary px-[22px] text-[13px] font-bold text-on-primary transition-opacity hover:opacity-90"
        >
          {isSearching ? "Searching..." : "Search"}
        </button>
      </form>

      <div className="flex shrink-0 flex-wrap items-center gap-[8px]">
        {SUGGESTED_QUERIES.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => handleQuickQuery(suggestion)}
            className="cursor-pointer rounded-full bg-surface-container-high px-[14px] py-[6px] text-[12px] font-semibold text-on-surface-variant transition-colors hover:bg-secondary-container hover:text-on-secondary-container"
          >
            {suggestion}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-[4px]">
        {results.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-[8px] text-center text-on-surface-variant">
            <Search className="h-[34px] w-[34px] opacity-50" />
            <p className="text-[14px] font-semibold text-on-surface">
              {lastQuery ? `No results yet for "${lastQuery}"` : "Search YouTube Music"}
            </p>
            <p className="max-w-[360px] text-[12px]">
              Queries run directly inside the authenticated YouTube Music engine and stream results over IPC.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-[10px] md:grid-cols-2">
            {results.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onPlayItem(item)}
                className="group flex cursor-pointer items-center gap-[14px] rounded-[20px] bg-surface-container-low p-[12px] text-left transition-colors hover:bg-surface-container-high"
              >
                <div className="relative flex h-[56px] w-[56px] shrink-0 items-center justify-center overflow-hidden rounded-[14px] bg-surface-container-highest">
                  {item.artworkUrl ? (
                    <img
                      src={item.artworkUrl}
                      alt={item.title}
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                  <div className="absolute inset-0 flex items-center justify-center bg-surface-dim/55 opacity-0 transition-opacity group-hover:opacity-100">
                    <Play className="h-[20px] w-[20px] fill-current text-primary" />
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px] font-bold text-on-surface">
                    {item.title}
                  </div>
                  <div className="truncate text-[12px] text-on-surface-variant">
                    {item.subtitle}
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-[4px]">
                  <span className="rounded-full bg-secondary-container px-[8px] py-[2px] text-[10px] font-bold uppercase text-on-secondary-container">
                    {item.kind}
                  </span>
                  {item.durationText ? (
                    <span className="text-[11px] tabular-nums text-on-surface-variant">
                      {item.durationText}
                    </span>
                  ) : null}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default SearchView;
