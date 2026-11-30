import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';

export interface SearchFilterPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Placeholder search & filter interface for the host application shell.
 * Intentionally decoupled from the map engine and awaiting real marker/dataset schemas.
 */
export function SearchFilterPanel({ isOpen, onClose }: SearchFilterPanelProps) {
  const [query, setQuery] = useState('');

  if (!isOpen) {
    return null;
  }

  return (
    <>
      {/* Mobile backdrop */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 z-30 bg-black/55 backdrop-blur-[2px] md:hidden"
      />

      <aside
        aria-label="Search and filter placeholder"
        className="fixed inset-x-0 bottom-0 z-40 flex max-h-[70dvh] flex-col rounded-t-2xl border-t border-white/10 bg-[#12141A] pb-safe shadow-2xl shadow-black/70 md:static md:z-10 md:h-full md:max-h-none md:w-80 md:shrink-0 md:rounded-none md:border-r md:border-t-0"
      >
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 md:hidden" aria-hidden="true">
          <div className="h-1 w-10 rounded-full bg-white/15" />
        </div>

        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <h2 className="font-display text-sm font-semibold text-[#F3F4F6]">
            Search &amp; Filters
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search panel"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#949AA8] transition-colors hover:bg-white/10 hover:text-[#F3F4F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5484D]"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-4">
          <div className="relative">
            <label htmlFor="map-search-placeholder" className="sr-only">
              Search map locations
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#949AA8]"
              strokeWidth={2}
              aria-hidden="true"
            />
            <input
              id="map-search-placeholder"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search locations..."
              className="h-11 w-full rounded-lg border border-white/10 bg-[#090A0D] pl-9 pr-9 text-sm text-[#F3F4F6] placeholder:text-[#6B7280] focus:border-[#E5484D] focus:outline-none"
            />
            {query.length > 0 && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search query"
                className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-[#949AA8] hover:text-[#F3F4F6]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="border-t border-white/10 pt-4">
            <div className="flex items-center gap-2 text-xs font-medium text-[#949AA8]">
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Filter Layers</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#6B7280]">
              Placeholder interface. Category filters and search indexing will bind here once the marker dataset schema is connected.
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
