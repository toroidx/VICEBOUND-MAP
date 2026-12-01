import { Check, Search, X } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_POI_SEARCH_LIMIT,
  PoiCategoryIcon,
  isFullColorPoiIcon,
  searchPoiIndex,
  type PoiMarker,
  type PoiSearchEntry,
} from '../poi';

export interface PoiSearchBarProps {
  searchIndex: readonly PoiSearchEntry[];
  disabledCategoryIds: ReadonlySet<number>;
  foundPoiIds?: ReadonlySet<string>;
  onSelectPoi: (marker: PoiMarker) => void;
  isSuppressed?: boolean;
}

export function PoiSearchBar({
  searchIndex,
  disabledCategoryIds,
  foundPoiIds,
  onSelectPoi,
  isSuppressed = false,
}: PoiSearchBarProps) {
  const [query, setQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [resultLimit, setResultLimit] = useState(DEFAULT_POI_SEARCH_LIMIT);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const trimmedQuery = query.trim();
  const deferredQuery = useDeferredValue(trimmedQuery);
  const activeQuery = trimmedQuery.length === 0 ? '' : deferredQuery;

  // Reset pagination limit whenever the query changes
  useEffect(() => {
    setResultLimit(DEFAULT_POI_SEARCH_LIMIT);
  }, [trimmedQuery]);

  // Close dropdown if an external overlay (Filters / Config) takes focus
  useEffect(() => {
    if (isSuppressed) {
      setIsDropdownOpen(false);
    }
  }, [isSuppressed]);

  // Close dropdown when tapping/clicking outside the search container
  useEffect(() => {
    if (!isDropdownOpen) return;

    const handlePointerDownOutside = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setIsDropdownOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDownOutside, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDownOutside, true);
    };
  }, [isDropdownOpen]);

  const searchResult = useMemo(
    () =>
      searchPoiIndex({
        index: searchIndex,
        query: activeQuery,
        disabledCategoryIds,
        limit: resultLimit,
      }),
    [searchIndex, activeQuery, disabledCategoryIds, resultLimit],
  );

  const showDropdown =
    isDropdownOpen && !isSuppressed && trimmedQuery.length > 0;

  const handleClear = () => {
    setQuery('');
    setIsDropdownOpen(false);
    setResultLimit(DEFAULT_POI_SEARCH_LIMIT);
    inputRef.current?.focus();
  };

  const handleSelectResult = (marker: PoiMarker) => {
    setIsDropdownOpen(false);
    inputRef.current?.blur();
    onSelectPoi(marker);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      if (isDropdownOpen) {
        event.stopPropagation();
        setIsDropdownOpen(false);
      } else if (query.length > 0) {
        event.stopPropagation();
        setQuery('');
      } else {
        inputRef.current?.blur();
      }
    } else if (event.key === 'Enter' && searchResult.results.length > 0 && showDropdown) {
      event.preventDefault();
      handleSelectResult(searchResult.results[0]);
    }
  };

  const remainingCount = Math.max(
    0,
    searchResult.totalMatches - searchResult.results.length,
  );

  return (
    <div
      ref={containerRef}
      data-map-control="true"
      className="pointer-events-none absolute top-3 inset-x-3 z-[25] md:right-auto md:left-3 md:w-[360px]"
    >
      {/* Compact Search Bar */}
      <div className="pointer-events-auto relative flex h-11 items-center rounded-xl border border-white/14 bg-[#111319]/92 shadow-xl shadow-black/50 backdrop-blur-md transition-colors duration-150 focus-within:border-[#E5484D]">
        <Search
          className="pointer-events-none ml-3.5 h-4 w-4 shrink-0 text-[#8B93A3]"
          strokeWidth={1.85}
          aria-hidden="true"
        />

        <input
          ref={inputRef}
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={query}
          onChange={(e) => {
            const nextValue = e.target.value;
            setQuery(nextValue);
            setIsDropdownOpen(nextValue.trim().length > 0);
          }}
          onFocus={() => {
            if (query.trim().length > 0) {
              setIsDropdownOpen(true);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search Leonida..."
          aria-label="Search Leonida POIs"
          aria-expanded={showDropdown}
          aria-controls={showDropdown ? 'poi-search-results-listbox' : undefined}
          className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-sm text-[#F3F4F6] placeholder:text-[#646D7E] focus:outline-none [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
        />

        {query.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear search"
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-r-xl text-[#8B93A3] transition-all duration-150 hover:text-[#F3F4F6] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E5484D]"
          >
            <X className="h-4 w-4" strokeWidth={1.85} />
          </button>
        )}
      </div>

      {/* Results Dropdown Overlay */}
      {showDropdown && (
        <div
          id="poi-search-results-listbox"
          role="region"
          aria-label="Search results"
          className="vb-animate-dropdown-in pointer-events-auto mt-1.5 overflow-hidden rounded-xl border border-white/14 bg-[#111319]/95 shadow-2xl shadow-black/75 backdrop-blur-md"
        >
          {/* Compact Results Summary */}
          <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2 text-[11px] font-medium text-[#8B93A3] tabular-nums">
            {searchResult.totalMatches > 0 ? (
              <span>
                {searchResult.hasMore ? (
                  <>
                    Showing{' '}
                    <strong className="font-semibold text-[#F3F4F6]">
                      {searchResult.results.length}
                    </strong>{' '}
                    of {searchResult.totalMatches.toLocaleString()} results
                  </>
                ) : (
                  <>
                    <strong className="font-semibold text-[#F3F4F6]">
                      {searchResult.totalMatches.toLocaleString()}
                    </strong>{' '}
                    {searchResult.totalMatches === 1 ? 'result' : 'results'}
                  </>
                )}
              </span>
            ) : (
              <span>No results</span>
            )}
          </div>

          {/* Scrollable Matches List */}
          <div className="vb-scroll max-h-[min(52dvh,380px)] overflow-y-auto overscroll-contain touch-pan-y">
            {searchResult.results.length === 0 ? (
              <div className="px-4 py-6 text-center">
                <p className="text-xs font-medium text-[#CBD5E1]">
                  No matching locations for &ldquo;{trimmedQuery}&rdquo;
                </p>
                {disabledCategoryIds.size > 0 && (
                  <p className="mt-1.5 text-[11px] text-[#646D7E]">
                    Some categories are currently hidden by active filters.
                  </p>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {searchResult.results.map((marker) => {
                  const category = marker.metadata?.category;
                  const color = category?.color ?? '#E5484D';
                  const categoryName =
                    category?.name ?? marker.category ?? 'Point of Interest';
                  const iconName = category?.icon ?? 'help-circle';
                  const iconImage = category?.iconImage;
                  const isPinBadge = isFullColorPoiIcon(iconImage);
                  const title = marker.label?.trim() || categoryName;
                  const isFound = foundPoiIds ? foundPoiIds.has(marker.id) : false;
                  const regionId = marker.metadata?.regionId;
                  const hasRegion =
                    typeof regionId === 'number' && Number.isFinite(regionId);

                  return (
                    <li key={marker.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectResult(marker)}
                        className="flex min-h-[54px] w-full items-center gap-3 px-3.5 py-2 text-left transition-colors duration-150 hover:bg-white/[0.06] active:bg-white/[0.1] focus-visible:bg-white/[0.06] focus-visible:outline-none"
                      >
                        <div
                          className={`flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg border transition-opacity duration-150 ${
                            isFound ? 'opacity-45' : 'opacity-100'
                          }`}
                          style={
                            isPinBadge
                              ? {
                                  backgroundColor: 'rgba(9, 10, 13, 0.72)',
                                  borderColor: 'rgba(255, 255, 255, 0.1)',
                                  color,
                                }
                              : {
                                  backgroundColor: `${color}1A`,
                                  borderColor: `${color}45`,
                                  color,
                                }
                          }
                        >
                          <PoiCategoryIcon
                            icon={iconName}
                            iconImage={iconImage}
                            className={isPinBadge ? 'h-6 w-6' : 'h-4 w-4'}
                            strokeWidth={1.85}
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div
                            className={`truncate text-[13px] font-semibold leading-snug ${
                              isFound ? 'text-[#8B93A3]' : 'text-[#F3F4F6]'
                            }`}
                          >
                            {title}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-[#8B93A3]">
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: color }}
                              aria-hidden="true"
                            />
                            <span className="truncate">{categoryName}</span>
                            {hasRegion && (
                              <>
                                <span aria-hidden="true" className="text-[#646D7E]">
                                  ·
                                </span>
                                <span className="shrink-0 font-mono text-[10px] text-[#646D7E] tabular-nums">
                                  Region {regionId}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        {isFound && (
                          <Check
                            className="h-4 w-4 shrink-0 text-emerald-400"
                            strokeWidth={2.2}
                            aria-label="Found"
                          />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {searchResult.hasMore && (
              <div className="border-t border-white/10 p-2">
                <button
                  type="button"
                  onClick={() => setResultLimit((prev) => prev + 20)}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-white/[0.05] px-3 text-xs font-medium text-[#CBD5E1] transition-all duration-150 hover:bg-white/10 hover:text-[#F3F4F6] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5484D]"
                >
                  Show more ({remainingCount.toLocaleString()} remaining)
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
