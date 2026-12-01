import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { getRegionTitle, isFullColorPoiIcon, PoiCategoryIcon, type PoiMarker } from '../poi';

export interface PoiDetailCardProps {
  marker: PoiMarker | null;
  candidates: readonly PoiMarker[];
  isFound?: boolean;
  foundPoiIds?: ReadonlySet<string>;
  onToggleFound?: (marker: PoiMarker) => void;
  onSelectCandidate: (marker: PoiMarker) => void;
  onClose: () => void;
}

function renderInlineMarkdown(text: string, keyPrefix: string): ReactNode[] {
  // Tokenize **bold**, _italic_, and [label](url) safely as React nodes
  const pattern = /(\*\*[^*]+\*\*|_[^_]+_|\[[^\]]+\]\([^)]+\))/g;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-[#F3F4F6]">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('_') && token.endsWith('_')) {
      parts.push(
        <em key={`${keyPrefix}-i-${idx}`} className="italic text-[#CBD5E1]">
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      parts.push(
        <span key={`${keyPrefix}-l-${idx}`} className="font-medium text-[#F3F4F6]">
          {linkMatch ? linkMatch[1] : token}
        </span>,
      );
    }

    idx += 1;
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

function renderFormattedDescription(rawDescription: string): ReactNode {
  const blocks = rawDescription
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter((b) => b.length > 0);

  return (
    <div className="space-y-2 text-xs leading-relaxed text-[#CBD5E1]">
      {blocks.map((block, blockIdx) => {
        const lines = block
          .split('\n')
          .map((l) => l.trim())
          .filter((l) => l.length > 0);

        const isList = lines.length > 0 && lines.every((l) => l.startsWith('- '));
        if (isList) {
          return (
            <ul key={`blk-${blockIdx}`} className="space-y-1 pl-3.5 list-disc marker:text-[#6B7280]">
              {lines.map((line, lineIdx) => (
                <li key={`li-${blockIdx}-${lineIdx}`}>
                  {renderInlineMarkdown(line.slice(2), `li-${blockIdx}-${lineIdx}`)}
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={`blk-${blockIdx}`} className="space-y-0.5">
            {lines.map((line, lineIdx) => (
              <span key={`ln-${blockIdx}-${lineIdx}`} className="block">
                {renderInlineMarkdown(line, `ln-${blockIdx}-${lineIdx}`)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

export function PoiDetailCard({
  marker,
  candidates,
  isFound: isFoundProp,
  foundPoiIds,
  onToggleFound,
  onSelectCandidate,
  onClose,
}: PoiDetailCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [showCandidatesList, setShowCandidatesList] = useState(false);

  // Collapse the nearby list whenever the tapped cluster or primary selection changes cleanly
  useEffect(() => {
    setShowCandidatesList(false);
  }, [candidates]);

  // Keyboard Escape dismissal
  useEffect(() => {
    if (!marker) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [marker]);

  // Swipe-downward dismissal on the card header/drag zone
  useEffect(() => {
    if (!marker) return;
    const card = cardRef.current;
    if (!card) return;

    card.style.transform = 'translate3d(0, 0, 0)';
    card.style.transition = '';

    let startY = 0;
    let currentY = 0;
    let startTime = 0;
    let isDragging = false;
    let activePointerId: number | null = null;
    let dismissTimer: number | null = null;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const target = e.target as HTMLElement;
      if (target.closest('button, a, input, [data-no-card-drag="true"]')) return;

      isDragging = true;
      activePointerId = e.pointerId;
      startY = e.clientY;
      currentY = 0;
      startTime = performance.now();
      card.style.transition = 'none';
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging || e.pointerId !== activePointerId) return;
      const deltaY = e.clientY - startY;
      if (deltaY > 0) {
        currentY = deltaY;
        card.style.transform = `translate3d(0, ${deltaY}px, 0)`;
      } else {
        currentY = 0;
        card.style.transform = 'translate3d(0, 0, 0)';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging || e.pointerId !== activePointerId) return;
      isDragging = false;
      activePointerId = null;

      const elapsedMs = Math.max(1, performance.now() - startTime);
      const velocityPxPerMs = currentY / elapsedMs;
      const shouldDismiss =
        currentY > 88 || (currentY > 36 && velocityPxPerMs > 0.35);

      card.style.transition = 'transform 0.22s cubic-bezier(0.16, 1, 0.3, 1)';

      if (shouldDismiss) {
        card.style.transform = 'translate3d(0, 120%, 0)';
        dismissTimer = window.setTimeout(() => {
          onCloseRef.current();
        }, 180);
      } else {
        card.style.transform = 'translate3d(0, 0, 0)';
      }
    };

    const dragZones = card.querySelectorAll('.poi-card-drag-zone');
    dragZones.forEach((zone) => {
      zone.addEventListener('pointerdown', onPointerDown as EventListener);
    });
    window.addEventListener('pointermove', onPointerMove as EventListener);
    window.addEventListener('pointerup', onPointerUp as EventListener);
    window.addEventListener('pointercancel', onPointerUp as EventListener);

    return () => {
      if (dismissTimer !== null) {
        window.clearTimeout(dismissTimer);
      }
      dragZones.forEach((zone) => {
        zone.removeEventListener('pointerdown', onPointerDown as EventListener);
      });
      window.removeEventListener('pointermove', onPointerMove as EventListener);
      window.removeEventListener('pointerup', onPointerUp as EventListener);
      window.removeEventListener('pointercancel', onPointerUp as EventListener);
      card.style.transform = 'translate3d(0, 0, 0)';
      card.style.transition = '';
    };
  }, [marker?.id]);

  if (!marker) return null;

  const category = marker.metadata?.category;
  const accentColor = category?.color ?? '#E5484D';
  const categoryName = category?.name ?? marker.category ?? 'Point of Interest';
  const categoryGroup = category?.group;
  const iconName = category?.icon ?? 'help-circle';
  const iconImage = category?.iconImage;
  const isPinBadge = isFullColorPoiIcon(iconImage);

  const title = marker.label?.trim() || categoryName;
  const rawDesc =
    typeof marker.metadata?.raw.description === 'string'
      ? marker.metadata.raw.description.trim()
      : '';
  const hasDescription = rawDesc.length > 0;
  const regionTitle =
    marker.metadata?.regionTitle ?? getRegionTitle(marker.metadata?.regionId);
  const isFound =
    isFoundProp ?? (foundPoiIds ? foundPoiIds.has(marker.id) : false);

  const activeCandidateIndex = candidates.findIndex((c) => c.id === marker.id);
  const hasMultipleCandidates = candidates.length > 1 && activeCandidateIndex !== -1;

  const handlePrevCandidate = () => {
    if (!hasMultipleCandidates) return;
    const prevIdx =
      (activeCandidateIndex - 1 + candidates.length) % candidates.length;
    onSelectCandidate(candidates[prevIdx]);
  };

  const handleNextCandidate = () => {
    if (!hasMultipleCandidates) return;
    const nextIdx = (activeCandidateIndex + 1) % candidates.length;
    onSelectCandidate(candidates[nextIdx]);
  };

  return (
    <div
      data-map-control="true"
      className="pointer-events-none fixed inset-x-3 bottom-3 pb-safe z-30 md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:bottom-4 md:w-[400px] md:max-w-[calc(100vw-2rem)]"
    >
      <div className="vb-animate-card-in">
        <section
          ref={cardRef}
          role="dialog"
          aria-label={`POI details: ${title}`}
          className="pointer-events-auto overflow-hidden rounded-2xl border border-white/14 bg-[#111319]/95 shadow-2xl shadow-black/80 backdrop-blur-md"
        >
        {/* Category color accent bar */}
        <div
          className="h-[3px] w-full shrink-0"
          style={{ backgroundColor: accentColor }}
          aria-hidden="true"
        />

        {/* Swipeable drag handle + header zone */}
        <div className="poi-card-drag-zone cursor-grab active:cursor-grabbing select-none touch-none px-4 pt-2 pb-3">
          {/* Drag handle */}
          <div className="flex justify-center pb-2" aria-hidden="true">
            <div className="h-1 w-10 rounded-full bg-white/20" />
          </div>

          <div className="flex items-start justify-between gap-2.5">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              {/* Category icon container */}
              <div
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-opacity duration-150 ${
                  isFound ? 'opacity-45' : 'opacity-100'
                }`}
                style={
                  isPinBadge
                    ? {
                        backgroundColor: 'rgba(9, 10, 13, 0.72)',
                        borderColor: 'rgba(255, 255, 255, 0.1)',
                        color: accentColor,
                      }
                    : {
                        backgroundColor: `${accentColor}1A`,
                        borderColor: `${accentColor}45`,
                        color: accentColor,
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
                <h2 className="font-display text-[15px] font-semibold leading-snug text-[#F3F4F6] text-balance break-words">
                  {title}
                </h2>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-[#8B93A3]">
                  <span className="font-medium text-[#CBD5E1]">{categoryName}</span>
                  {categoryGroup && (
                    <>
                      <span aria-hidden="true" className="text-[#646D7E]">
                        ·
                      </span>
                      <span>{categoryGroup}</span>
                    </>
                  )}
                  {isFound && (
                    <>
                      <span aria-hidden="true" className="text-[#646D7E]">
                        ·
                      </span>
                      <span className="font-medium text-emerald-400">Found</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close POI details"
              className="-mr-1.5 -mt-1 flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-[#8B93A3] transition-all duration-150 hover:bg-white/10 hover:text-[#F3F4F6] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5484D]"
            >
              <X className="h-4 w-4" strokeWidth={1.85} />
            </button>
          </div>
        </div>

        {/* Overlapping / nearby markers switcher */}
        {hasMultipleCandidates && (
          <div className="border-t border-white/10 bg-white/[0.03] px-4 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#8B93A3] tabular-nums">
                <strong className="font-semibold text-[#F3F4F6]">{activeCandidateIndex + 1}</strong>{' '}
                of {candidates.length} nearby
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handlePrevCandidate}
                  aria-label="Previous nearby marker"
                  className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg bg-white/[0.06] text-[#F3F4F6] transition-all duration-150 hover:bg-white/12 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5484D]"
                >
                  <ChevronLeft className="h-4 w-4" strokeWidth={1.85} />
                </button>
                <button
                  type="button"
                  onClick={handleNextCandidate}
                  aria-label="Next nearby marker"
                  className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg bg-white/[0.06] text-[#F3F4F6] transition-all duration-150 hover:bg-white/12 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5484D]"
                >
                  <ChevronRight className="h-4 w-4" strokeWidth={1.85} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowCandidatesList((prev) => !prev)}
                  aria-expanded={showCandidatesList}
                  className="ml-1 flex min-h-[36px] items-center gap-1 rounded-lg bg-white/[0.06] px-2.5 text-xs font-medium text-[#CBD5E1] transition-all duration-150 hover:bg-white/12 hover:text-[#F3F4F6] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5484D]"
                >
                  <span>Choose</span>
                  {showCandidatesList ? (
                    <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.85} />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.85} />
                  )}
                </button>
              </div>
            </div>

            {showCandidatesList && (
              <div
                data-no-card-drag="true"
                className="vb-scroll mt-2 max-h-36 overflow-y-auto overscroll-contain touch-pan-y divide-y divide-white/[0.06] rounded-lg border border-white/10 bg-[#090A0D]/90"
              >
                {candidates.map((cand) => {
                  const isCurrent = cand.id === marker.id;
                  const candIsFound = foundPoiIds ? foundPoiIds.has(cand.id) : false;
                  const candCat = cand.metadata?.category;
                  const candColor = candCat?.color ?? '#E5484D';
                  const candIcon = candCat?.icon ?? 'help-circle';
                  const candIconImage = candCat?.iconImage;
                  const candIsPinBadge = isFullColorPoiIcon(candIconImage);
                  const candTitle =
                    cand.label?.trim() || candCat?.name || 'Point of Interest';
                  const candCatName = candCat?.name ?? cand.category ?? '';

                  return (
                    <button
                      key={cand.id}
                      type="button"
                      onClick={() => {
                        onSelectCandidate(cand);
                        setShowCandidatesList(false);
                      }}
                      className={`flex w-full min-h-[44px] items-center justify-between gap-2.5 px-3 py-1.5 text-left transition-colors duration-150 ${
                        isCurrent
                          ? 'bg-white/10 text-[#F3F4F6]'
                          : 'text-[#CBD5E1] hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-opacity duration-150 ${
                            candIsFound ? 'opacity-45' : 'opacity-100'
                          }`}
                          style={
                            candIsPinBadge
                              ? {
                                  backgroundColor: 'rgba(9, 10, 13, 0.72)',
                                  borderColor: 'rgba(255, 255, 255, 0.1)',
                                  color: candColor,
                                }
                              : {
                                  backgroundColor: `${candColor}1A`,
                                  borderColor: `${candColor}45`,
                                  color: candColor,
                                }
                          }
                        >
                          <PoiCategoryIcon
                            icon={candIcon}
                            iconImage={candIconImage}
                            className={candIsPinBadge ? 'h-5 w-5' : 'h-3.5 w-3.5'}
                            strokeWidth={1.85}
                          />
                        </span>
                        <div className="min-w-0">
                          <div
                            className={`truncate text-xs font-medium ${
                              candIsFound && !isCurrent ? 'text-[#8B93A3]' : ''
                            }`}
                          >
                            {candTitle}
                          </div>
                          {candCatName && candCatName !== candTitle && (
                            <div className="truncate text-[11px] text-[#646D7E]">
                              {candCatName}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {candIsFound && (
                          <Check
                            className="h-3.5 w-3.5 text-emerald-400"
                            strokeWidth={2.2}
                            aria-label="Found"
                          />
                        )}
                        {isCurrent && (
                          <span className="text-[11px] font-medium text-[#38BDF8]">
                            Selected
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Description (only when non-empty) */}
        {hasDescription && (
          <div
            data-no-card-drag="true"
            className="vb-scroll max-h-36 overflow-y-auto overscroll-contain touch-pan-y border-t border-white/10 px-4 py-3 text-[13px]"
          >
            {renderFormattedDescription(rawDesc)}
          </div>
        )}

        {/* Metadata footer & Found action */}
        {(regionTitle || onToggleFound) && (
          <div className="poi-card-drag-zone cursor-grab active:cursor-grabbing select-none touch-none border-t border-white/10 px-4 py-2.5 flex items-center justify-between gap-3">
            {regionTitle && (
              <span className="min-w-0 truncate text-[11px] text-[#8B93A3]">
                {regionTitle}
              </span>
            )}
            {onToggleFound && (
              <button
                type="button"
                onClick={() => onToggleFound(marker)}
                aria-pressed={isFound}
                aria-label={
                  isFound ? `Unmark ${title} as found` : `Mark ${title} as found`
                }
                className={`flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5484D] ${
                  regionTitle ? 'ml-auto' : 'w-full'
                } ${
                  isFound
                    ? 'border-emerald-500/45 bg-emerald-500/18 text-emerald-300 hover:bg-emerald-500/25'
                    : 'border-white/14 bg-white/[0.06] text-[#CBD5E1] hover:bg-white/12 hover:text-[#F3F4F6]'
                }`}
              >
                <Check
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isFound ? 'text-emerald-400' : 'text-[#8B93A3]'
                  }`}
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
                <span>{isFound ? 'Found' : 'Mark Found'}</span>
              </button>
            )}
          </div>
        )}
        </section>
      </div>
    </div>
  );
}
