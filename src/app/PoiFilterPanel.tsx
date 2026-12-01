import {
  SlidersHorizontal,
  X,
  Search,
  ChevronDown,
  ChevronUp,
  CheckSquare,
  Square,
  SquareMinus,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  POI_CATEGORY_GROUPS,
  PoiCategoryIcon,
  getAllPoiCategories,
  isFullColorPoiIcon,
  type PoiCategoryGroup,
} from '../poi';

export interface PoiFilterPanelProps {
  isOpen: boolean;
  onClose: () => void;
  disabledCategoryIds: ReadonlySet<number>;
  onToggleCategory: (categoryId: number) => void;
  onEnableGroup: (group: PoiCategoryGroup) => void;
  onDisableGroup: (group: PoiCategoryGroup) => void;
  onEnableAll: () => void;
  onDisableAll: () => void;
  onResetDefault: () => void;
  categoryCounts: ReadonlyMap<number, number>;
  totalPoiCount: number;
  filteredPoiCount: number;
}

export function PoiFilterPanel({
  isOpen,
  onClose,
  disabledCategoryIds,
  onToggleCategory,
  onEnableGroup,
  onDisableGroup,
  onEnableAll,
  onDisableAll,
  onResetDefault,
  categoryCounts,
  totalPoiCount,
  filteredPoiCount,
}: PoiFilterPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Set<PoiCategoryGroup>>(
    () => new Set(),
  );

  // Gesture dismissal ref
  const sheetRef = useRef<HTMLElement | null>(null);

  const allCategories = getAllPoiCategories();
  const totalCategoriesCount = allCategories.length;
  const activeCategoriesCount = allCategories.filter(
    (c) => !disabledCategoryIds.has(c.categoryId),
  ).length;

  const toggleGroupCollapse = (group: PoiCategoryGroup) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(group)) {
        next.delete(group);
      } else {
        next.add(group);
      }
      return next;
    });
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredCategories = useMemo(() => {
    if (!normalizedQuery) return allCategories;
    return allCategories.filter((c) =>
      c.name.toLowerCase().includes(normalizedQuery),
    );
  }, [allCategories, normalizedQuery]);

  const categoriesByGroup = useMemo(() => {
    const map = POI_CATEGORY_GROUPS.reduce(
      (acc, group) => {
        acc[group] = filteredCategories.filter((c) => c.group === group);
        return acc;
      },
      {} as Record<PoiCategoryGroup, typeof allCategories>,
    );
    return map;
  }, [filteredCategories]);

  // Gesture drag dismissal effect
  useEffect(() => {
    if (!isOpen) return;
    const sheet = sheetRef.current;
    if (!sheet) return;

    let startY = 0;
    let currentY = 0;
    let isDragging = false;

    const onPointerDown = (e: PointerEvent) => {
      if (window.innerWidth >= 768) return; // Desktop uses absolute positioning
      const target = e.target as HTMLElement;
      if (target.closest('button, input, label')) return;

      isDragging = true;
      startY = e.clientY;
      currentY = 0;
      sheet.style.transition = 'none';
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const deltaY = e.clientY - startY;
      if (deltaY > 0) {
        currentY = deltaY;
        sheet.style.transform = `translate3d(0, ${deltaY}px, 0)`;
      } else {
        currentY = 0;
        sheet.style.transform = 'translate3d(0, 0, 0)';
      }
    };

    const onPointerUp = () => {
      if (!isDragging) return;
      isDragging = false;
      sheet.style.transition = 'transform 0.25s cubic-bezier(0.16, 1, 0.3, 1)';

      if (currentY > 100) {
        sheet.style.transform = 'translate3d(0, 100%, 0)';
        setTimeout(() => {
          onClose();
          sheet.style.transform = 'translate3d(0, 0, 0)';
        }, 200);
      } else {
        sheet.style.transform = 'translate3d(0, 0, 0)';
      }
    };

    const dragHandle = sheet.querySelector('.drag-handle-zone');
    if (dragHandle) {
      dragHandle.addEventListener('pointerdown', onPointerDown as EventListener);
    }
    window.addEventListener('pointermove', onPointerMove as EventListener);
    window.addEventListener('pointerup', onPointerUp as EventListener);

    return () => {
      if (dragHandle) {
        dragHandle.removeEventListener('pointerdown', onPointerDown as EventListener);
      }
      window.removeEventListener('pointermove', onPointerMove as EventListener);
      window.removeEventListener('pointerup', onPointerUp as EventListener);
      sheet.style.transform = 'translate3d(0, 0, 0)';
      sheet.style.transition = '';
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <>
      {/* Mobile backdrop */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 z-30 bg-black/60 backdrop-blur-[2px] md:hidden"
      />

      <aside
        ref={sheetRef}
        aria-label="POI Category Filters panel"
        className="fixed inset-x-0 bottom-0 z-40 flex max-h-[88dvh] flex-col rounded-t-2xl border-t border-white/14 bg-[#111319] pb-safe shadow-2xl shadow-black/80 md:absolute md:right-4 md:top-16 md:bottom-auto md:max-h-[84vh] md:w-96 md:rounded-2xl md:border md:border-white/14"
      >
        {/* Draggable header wrapper (drag handle + header) */}
        <div className="drag-handle-zone cursor-grab active:cursor-grabbing select-none shrink-0 touch-none">
          {/* Mobile drag handle */}
          <div className="flex justify-center pt-2.5 pb-1 md:hidden" aria-hidden="true">
            <div className="h-1 w-10 rounded-full bg-white/20" />
          </div>

          {/* Sticky Header */}
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 bg-[#111319]">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-[#E5484D]" strokeWidth={1.85} />
              <h2 className="font-display text-sm font-semibold tracking-tight text-[#F3F4F6]">
                Filters
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close filters panel"
              className="-mr-1.5 flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#8B93A3] transition-all duration-150 hover:bg-white/10 hover:text-[#F3F4F6] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5484D]"
            >
              <X className="h-4 w-4" strokeWidth={1.85} />
            </button>
          </div>
        </div>

        {/* Sticky Summary & Global Actions & Search */}
        <div className="border-b border-white/10 bg-[#111319]/95 px-4 py-2.5 backdrop-blur-md shrink-0">
          <div className="mb-2 flex items-center justify-between gap-2 text-[11px] text-[#8B93A3] tabular-nums">
            <span>
              <strong className="font-semibold text-[#F3F4F6]">{activeCategoriesCount}</strong> of{' '}
              {totalCategoriesCount} categories
            </span>
            <span>
              <strong className="font-semibold text-[#38BDF8]">{filteredPoiCount.toLocaleString()}</strong> of{' '}
              {totalPoiCount.toLocaleString()} POIs
            </span>
          </div>

          <div className="mb-2 grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={onEnableAll}
              className="flex min-h-[34px] items-center justify-center rounded-lg bg-white/[0.06] px-2 text-xs font-medium text-[#F3F4F6] transition-all duration-150 hover:bg-white/12 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5484D]"
            >
              All
            </button>
            <button
              type="button"
              onClick={onDisableAll}
              className="flex min-h-[34px] items-center justify-center rounded-lg bg-white/[0.06] px-2 text-xs font-medium text-[#F3F4F6] transition-all duration-150 hover:bg-white/12 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5484D]"
            >
              None
            </button>
            <button
              type="button"
              onClick={onResetDefault}
              className="flex min-h-[34px] items-center justify-center rounded-lg bg-white/[0.06] px-2 text-xs font-medium text-[#F3F4F6] transition-all duration-150 hover:bg-white/12 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5484D]"
            >
              Reset
            </button>
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8B93A3]"
              strokeWidth={1.85}
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter categories..."
              aria-label="Filter categories"
              className="h-9 w-full rounded-lg border border-white/12 bg-[#090A0D] pl-8 pr-9 text-xs text-[#F3F4F6] placeholder:text-[#646D7E] transition-colors focus:border-[#E5484D] focus:outline-none [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear category filter search"
                className="absolute right-0.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-[#8B93A3] transition-colors hover:text-[#F3F4F6]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.85} />
              </button>
            )}
          </div>
        </div>

        {/* SINGLE SCROLLING CONTAINER FOR CATEGORY GROUPS */}
        <div className="vb-scroll flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-4 py-3">
          {POI_CATEGORY_GROUPS.map((group) => {
            const groupCats = categoriesByGroup[group];
            if (!groupCats || groupCats.length === 0) return null;

            const isCollapsed = collapsedGroups.has(group);
            const groupActiveCount = groupCats.filter(
              (c) => !disabledCategoryIds.has(c.categoryId),
            ).length;
            const groupTotalPois = groupCats.reduce(
              (sum, c) => sum + (categoryCounts.get(c.categoryId) ?? 0),
              0,
            );
            const isAllGroupEnabled = groupActiveCount === groupCats.length;
            const isAllGroupDisabled = groupActiveCount === 0;

            return (
              <div
                key={group}
                className="overflow-hidden rounded-xl border border-white/10 bg-[#090A0D]"
              >
                {/* Group Header */}
                <div className="flex items-center justify-between border-b border-white/[0.08] bg-white/[0.02] px-3 py-2">
                  <button
                    type="button"
                    onClick={() => toggleGroupCollapse(group)}
                    className="flex min-h-[32px] min-w-0 flex-1 items-center justify-between gap-2 text-left text-xs font-semibold text-[#F3F4F6] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5484D]"
                  >
                    <div className="flex min-w-0 items-baseline gap-2">
                      <span className="truncate font-display">{group}</span>
                      <span className="shrink-0 font-mono text-[11px] font-normal text-[#646D7E] tabular-nums">
                        {groupActiveCount}/{groupCats.length} · {groupTotalPois.toLocaleString()}
                      </span>
                    </div>
                    {isCollapsed ? (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[#8B93A3]" strokeWidth={1.85} />
                    ) : (
                      <ChevronUp className="h-4 w-4 shrink-0 text-[#8B93A3]" strokeWidth={1.85} />
                    )}
                  </button>

                  <div className="ml-2 flex shrink-0 items-center">
                    <button
                      type="button"
                      title={isAllGroupEnabled ? 'Disable all in group' : 'Enable all in group'}
                      aria-label={isAllGroupEnabled ? `Disable all in ${group}` : `Enable all in ${group}`}
                      onClick={() => {
                        if (isAllGroupEnabled) {
                          onDisableGroup(group);
                        } else {
                          onEnableGroup(group);
                        }
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8B93A3] transition-all duration-150 hover:bg-white/10 hover:text-[#F3F4F6] active:scale-95"
                    >
                      {isAllGroupEnabled ? (
                        <CheckSquare className="h-4 w-4 text-emerald-400" strokeWidth={1.85} />
                      ) : isAllGroupDisabled ? (
                        <Square className="h-4 w-4 text-[#646D7E]" strokeWidth={1.85} />
                      ) : (
                        <SquareMinus className="h-4 w-4 text-[#38BDF8]" strokeWidth={1.85} />
                      )}
                    </button>
                  </div>
                </div>

                {/* Categories in Group */}
                {!isCollapsed && (
                  <div className="divide-y divide-white/[0.05] px-2 py-1">
                    {groupCats.map((cat) => {
                      const isEnabled = !disabledCategoryIds.has(cat.categoryId);
                      const count = categoryCounts.get(cat.categoryId) ?? 0;
                      const isPinBadge = isFullColorPoiIcon(cat.iconImage);

                      return (
                        <label
                          key={cat.categoryId}
                          className="flex min-h-[40px] cursor-pointer items-center justify-between gap-2.5 rounded-lg px-2 py-1.5 transition-colors duration-150 hover:bg-white/[0.04]"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={isEnabled}
                              onChange={() => onToggleCategory(cat.categoryId)}
                              className="h-4 w-4 shrink-0 cursor-pointer rounded border-white/25 bg-[#111319] accent-[#E5484D] focus:ring-0 focus:ring-offset-0"
                            />
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-opacity duration-150 ${
                                isEnabled ? 'opacity-100' : 'opacity-40'
                              }`}
                              style={
                                isPinBadge
                                  ? {
                                      backgroundColor: 'rgba(9, 10, 13, 0.72)',
                                      borderColor: 'rgba(255, 255, 255, 0.1)',
                                      color: cat.color,
                                    }
                                  : {
                                      backgroundColor: `${cat.color}1A`,
                                      borderColor: `${cat.color}45`,
                                      color: cat.color,
                                    }
                              }
                            >
                              <PoiCategoryIcon
                                icon={cat.icon}
                                iconImage={cat.iconImage}
                                className={isPinBadge ? 'h-5 w-5' : 'h-3.5 w-3.5'}
                                strokeWidth={1.85}
                              />
                            </span>
                            <span
                              className={`truncate text-xs font-medium transition-colors duration-150 ${
                                isEnabled ? 'text-[#F3F4F6]' : 'text-[#646D7E]'
                              }`}
                              title={cat.name}
                            >
                              {cat.name}
                            </span>
                          </div>

                          <span className="shrink-0 font-mono text-[11px] text-[#8B93A3] tabular-nums">
                            {count.toLocaleString()}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </aside>
    </>
  );
}
