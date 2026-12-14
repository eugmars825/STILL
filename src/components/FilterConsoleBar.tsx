import React, { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { CATEGORY_LABELS, PLATFORM_LABELS } from '../data/mockData';
import { useHorizontalSwipe } from '../hooks/useHorizontalSwipe';
import type { ContentCategory, PlatformSource } from '../types/sleep';
import { sleepAudioEngine } from '../utils/audioEngine';
import { MechanicalButton } from './MechanicalButton';

interface FilterConsoleBarProps {
  readonly categoryFilter: ContentCategory | 'all';
  readonly sourceFilter: PlatformSource | 'all';
  readonly searchQuery: string;
  readonly resultCount: number;
  readonly onCategoryChange: (next: ContentCategory | 'all') => void;
  readonly onSourceChange: (next: PlatformSource | 'all') => void;
  readonly onSearchChange: (next: string) => void;
}

const CATEGORY_KEYS: readonly ContentCategory[] = ['music', 'broadcast', 'video-audio'];
const SOURCE_KEYS: readonly PlatformSource[] = ['spotify', 'youtube', 'apple-music', 'radio'];

export const FilterConsoleBar: React.FC<FilterConsoleBarProps> = ({
  categoryFilter,
  sourceFilter,
  searchQuery,
  resultCount,
  onCategoryChange,
  onSourceChange,
  onSearchChange,
}) => {
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { ref: swipeRef, isDragging, handlers: swipeHandlers } = useHorizontalSwipe<HTMLDivElement>();

  const isSearchVisible = searchOpen || searchQuery.length > 0;

  useEffect(() => {
    if (searchOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [searchOpen]);

  const handleToggleSearch = () => {
    sleepAudioEngine.playMechanicalClick('normal');
    if (isSearchVisible) {
      onSearchChange('');
      setSearchOpen(false);
    } else {
      setSearchOpen(true);
    }
  };

  return (
    <section
      aria-label="Catalog Filter Console"
      className="flex flex-col gap-2.5 rounded-2xl bg-surface p-2.5 shadow-keycap dark:bg-night-surface dark:shadow-keycap-dark sm:p-3"
    >
      {/* Unified Single Row: Category + Source Chips on Left, Channel Count + Search Icon on Right */}
      <div className="flex items-center justify-between gap-2">
        <div
          ref={swipeRef}
          {...swipeHandlers}
          className={`no-scrollbar flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto touch-pan-x select-none rounded-2xl bg-recessed px-1.5 py-2 shadow-recessed dark:bg-night-recessed dark:shadow-recessed-dark ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {CATEGORY_KEYS.map((cat) => (
            <MechanicalButton
              key={cat}
              size="xs"
              variant={categoryFilter === cat ? 'tonal' : 'keycap'}
              active={categoryFilter === cat}
              ledTone={categoryFilter === cat ? 'amber' : undefined}
              onClick={() => onCategoryChange(cat)}
              className="shrink-0 whitespace-nowrap"
            >
              {CATEGORY_LABELS[cat]}
            </MechanicalButton>
          ))}

          <span
            aria-hidden="true"
            className="mx-0.5 h-4 w-0.5 shrink-0 rounded-full bg-hairline/70 dark:bg-night-hairline"
          />

          {SOURCE_KEYS.map((src) => (
            <MechanicalButton
              key={src}
              size="xs"
              variant={sourceFilter === src ? 'subtle' : 'keycap'}
              active={sourceFilter === src}
              ledTone={sourceFilter === src ? 'sage' : undefined}
              onClick={() => onSourceChange(src)}
              className="shrink-0 whitespace-nowrap"
            >
              {PLATFORM_LABELS[src]}
            </MechanicalButton>
          ))}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className="rounded-full bg-recessed px-3 py-2 font-sans text-xs font-semibold tabular-nums text-ink dark:bg-night-recessed dark:text-night-ink">
            {String(resultCount).padStart(2, '0')} CH
          </span>

          <MechanicalButton
            size="xs"
            variant={isSearchVisible ? 'tonal' : 'keycap'}
            active={isSearchVisible}
            ledTone={isSearchVisible ? 'amber' : undefined}
            onClick={handleToggleSearch}
            ariaLabel={isSearchVisible ? 'Close search' : 'Open search'}
            title={isSearchVisible ? 'Close search' : 'Search tracks'}
          >
            {isSearchVisible ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
          </MechanicalButton>
        </div>
      </div>

      {/* Smooth Collapsible Search Input Row */}
      <div
        aria-hidden={!isSearchVisible}
        className={`ease-m3 grid transition-all duration-300 ${
          isSearchVisible
            ? 'grid-rows-[1fr] opacity-100'
            : '-mt-2.5 grid-rows-[0fr] opacity-0 pointer-events-none'
        }`}
      >
        <div className="overflow-hidden">
          <div className="relative pt-0.5">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted dark:text-night-ink-muted" />
            <input
              ref={inputRef}
              type="search"
              tabIndex={isSearchVisible ? 0 : -1}
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search tracks, stations, frequencies..."
              className="ease-m3 min-h-[40px] w-full rounded-full bg-recessed py-1.5 pl-10 pr-10 font-sans text-sm text-ink placeholder:text-ink-muted shadow-recessed transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:bg-night-recessed dark:text-night-ink dark:placeholder:text-night-ink-muted dark:shadow-recessed-dark dark:focus-visible:ring-night-led-amber"
            />
            {searchQuery.length > 0 ? (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search query"
                className="ease-m3 absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-ink-muted transition-all duration-150 hover:scale-110 hover:text-ink active:scale-90 dark:text-night-ink-muted dark:hover:text-night-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
};

export default FilterConsoleBar;
