import type { ReactNode } from 'react';
import {
  projectVisibleMarkers,
  type MapDatasetConfig,
  type MarkerItem,
  type ProjectedMarker,
  type ViewportState,
} from '../core';

export interface MarkerOverlayProps<TMetadata = Record<string, unknown>> {
  markers: readonly MarkerItem<TMetadata>[];
  viewport: ViewportState;
  dataset: MapDatasetConfig;
  marginWorldUnits?: number;
  onSelectMarker?: (marker: MarkerItem<TMetadata>) => void;
  renderMarker?: (projected: ProjectedMarker<TMetadata>) => ReactNode;
}

export function MarkerOverlay<TMetadata = Record<string, unknown>>({
  markers,
  viewport,
  dataset,
  marginWorldUnits = 0,
  onSelectMarker,
  renderMarker,
}: MarkerOverlayProps<TMetadata>) {
  const visibleMarkers = projectVisibleMarkers(
    markers,
    viewport,
    dataset,
    marginWorldUnits,
  );

  if (visibleMarkers.length === 0) {
    return null;
  }

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-label="Map markers layer"
    >
      {visibleMarkers.map((projected) => {
        if (renderMarker) {
          return (
            <div
              key={projected.item.id}
              style={{
                transform: `translate3d(${projected.screenX}px, ${projected.screenY}px, 0)`,
              }}
              className="pointer-events-auto absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2"
            >
              {renderMarker(projected)}
            </div>
          );
        }

        return (
          <button
            key={projected.item.id}
            type="button"
            data-map-control="true"
            onClick={() => onSelectMarker?.(projected.item)}
            aria-label={projected.item.label ?? projected.item.id}
            style={{
              transform: `translate3d(${projected.screenX}px, ${projected.screenY}px, 0)`,
            }}
            className="pointer-events-auto absolute left-0 top-0 flex min-h-[44px] min-w-[44px] -translate-x-1/2 -translate-y-1/2 items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5484D]"
          >
            <span className="h-3 w-3 rounded-full border-2 border-[#F3F4F6] bg-[#E5484D] shadow-md shadow-black/60" />
          </button>
        );
      })}
    </div>
  );
}
