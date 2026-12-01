import { ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import type { PoiDatasetLoadStats } from './types';

export interface TempPoiDiagnosticProps {
  stats: PoiDatasetLoadStats | null;
  visibleCount: number;
  zoom: number;
  isLoading: boolean;
  error: string | null;
}

/**
 * TEMPORARY DIAGNOSTIC OVERLAY (Phase 1 & 2 Validation Only)
 * Safe to remove without affecting the POI dataset loader, category registry, or PoiOverlayCanvas.
 */
export function TempPoiDiagnostic({
  stats,
  visibleCount,
  zoom,
  isLoading,
  error,
}: TempPoiDiagnosticProps) {
  const [showBreakdown, setShowBreakdown] = useState(false);

  const statusText = error
    ? `Error: ${error}`
    : isLoading
      ? 'Loading local POI dataset...'
      : stats
        ? stats.calibrationLabel
        : 'Uncalibrated';

  const categoryMarkerSum = stats
    ? stats.categoryCounts.reduce((sum, entry) => sum + entry.count, 0)
    : 0;

  return (
    <aside
      data-map-control="true"
      aria-label="Temporary POI and category diagnostic readout"
      className="pointer-events-auto absolute bottom-4 left-4 pb-safe z-20 w-[268px] max-w-[calc(100vw-88px)] rounded-xl border border-white/10 bg-[#12141A]/90 px-3 py-2.5 font-mono text-[11px] leading-snug text-[#F3F4F6] shadow-lg shadow-black/50 backdrop-blur-md"
    >
      <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-white/10 pb-1 text-[10px] uppercase tracking-wider text-[#949AA8]">
        <span>POI Diagnostic (Temp)</span>
        <span className="text-[#E5484D]">Z{zoom.toFixed(2)}</span>
      </div>

      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 tabular-nums">
        <dt className="text-[#949AA8]">Total POIs</dt>
        <dd>{stats ? stats.validMarkers.toLocaleString() : '—'}</dd>

        <dt className="text-[#949AA8]">Total category IDs</dt>
        <dd>{stats ? stats.totalCategoryIds.toLocaleString() : '—'}</dd>

        <dt className="text-[#949AA8]">Classified IDs</dt>
        <dd className="text-emerald-400">
          {stats ? stats.classifiedCategoryIds.toLocaleString() : '—'}
        </dd>

        <dt className="text-[#949AA8]">Unclassified IDs</dt>
        <dd className="text-amber-300">
          {stats ? stats.unclassifiedCategoryIds.toLocaleString() : '—'}
        </dd>

        <dt className="text-[#949AA8]">In viewport</dt>
        <dd>{visibleCount.toLocaleString()}</dd>
      </dl>

      <div className="mt-1.5 border-t border-white/10 pt-1 text-[10px] text-[#949AA8]">
        <span className="block text-[9px] uppercase tracking-wider text-[#6B7280]">
          Calibration
        </span>
        <span
          className={
            error
              ? 'text-red-400'
              : stats?.calibrationStatus === 'calibrated'
                ? 'text-emerald-400'
                : 'text-[#F3F4F6]'
          }
        >
          {statusText}
        </span>
      </div>

      {stats && stats.categoryCounts.length > 0 && (
        <div className="mt-1.5 border-t border-white/10 pt-1.5">
          <button
            type="button"
            onClick={() => setShowBreakdown((prev) => !prev)}
            aria-expanded={showBreakdown}
            className="flex w-full items-center justify-between rounded-md px-1 py-1 text-left text-[10px] font-medium uppercase tracking-wider text-[#CBD5E1] transition-colors hover:bg-white/5"
          >
            <span>
              Per-Category Counts ({stats.categoryCounts.length})
            </span>
            {showBreakdown ? (
              <ChevronDown className="h-3.5 w-3.5 text-[#949AA8]" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5 text-[#949AA8]" />
            )}
          </button>

          {showBreakdown && (
            <div className="mt-1.5 max-h-48 overflow-y-auto pr-1 text-[10px] tabular-nums">
              <div className="mb-1 flex items-center justify-between border-b border-white/10 pb-1 text-[9px] uppercase tracking-wider text-[#6B7280]">
                <span>Category (ID)</span>
                <span>Sum: {categoryMarkerSum.toLocaleString()}</span>
              </div>
              <ul className="space-y-1">
                {stats.categoryCounts.map((entry) => (
                  <li
                    key={entry.categoryId}
                    className="flex items-start justify-between gap-2"
                  >
                    <div className="flex min-w-0 items-start gap-1.5">
                      <span
                        className="mt-1 h-2 w-2 shrink-0 rounded-full border border-white/60"
                        style={{ backgroundColor: entry.color }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-[#F3F4F6]" title={entry.name}>
                          {entry.name}
                        </div>
                        <div className="text-[9px] text-[#6B7280]">
                          {entry.categoryId} · {entry.group}
                          {!entry.classified ? ' · Unclassified' : ''}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 text-[#CBD5E1]">
                      {entry.count}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
