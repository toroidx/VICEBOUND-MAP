import { Minus, Plus, RotateCcw } from 'lucide-react';
import type { MapDatasetConfig, ViewportState } from '../core';
import type { ViewportController } from '../core';

export interface ZoomPanControlsProps {
  controller: ViewportController;
  viewport: ViewportState;
  dataset: MapDatasetConfig;
  zoomStep?: number;
  className?: string;
}

export function ZoomPanControls({
  controller,
  viewport,
  dataset,
  zoomStep = 0.5,
  className = '',
}: ZoomPanControlsProps) {
  const canZoomIn = viewport.zoom < dataset.maxZoom - 1e-3;
  const canZoomOut = viewport.zoom > dataset.minZoom + 1e-3;

  return (
    <div
      data-map-control="true"
      role="group"
      aria-label="Map zoom and view controls"
      className={`flex flex-col overflow-hidden rounded-xl border border-white/12 bg-[#111319]/92 backdrop-blur-md shadow-xl shadow-black/50 ${className}`}
    >
      <button
        type="button"
        onClick={() => controller.zoomBy(zoomStep)}
        disabled={!canZoomIn}
        aria-label="Zoom in"
        title="Zoom in"
        className="flex min-h-[44px] min-w-[44px] items-center justify-center text-[#F3F4F6] transition-all duration-150 hover:bg-white/10 active:bg-white/15 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E5484D]"
      >
        <Plus className="h-4 w-4" strokeWidth={1.85} />
      </button>

      <div className="h-px w-full bg-white/10" aria-hidden="true" />

      <button
        type="button"
        onClick={() => controller.zoomBy(-zoomStep)}
        disabled={!canZoomOut}
        aria-label="Zoom out"
        title="Zoom out"
        className="flex min-h-[44px] min-w-[44px] items-center justify-center text-[#F3F4F6] transition-all duration-150 hover:bg-white/10 active:bg-white/15 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E5484D]"
      >
        <Minus className="h-4 w-4" strokeWidth={1.85} />
      </button>

      <div className="h-px w-full bg-white/10" aria-hidden="true" />

      <button
        type="button"
        onClick={() => controller.resetView()}
        aria-label="Reset view"
        title="Reset view"
        className="flex min-h-[44px] min-w-[44px] items-center justify-center text-[#8B93A3] transition-all duration-150 hover:bg-white/10 hover:text-[#F3F4F6] active:bg-white/15 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E5484D]"
      >
        <RotateCcw className="h-4 w-4" strokeWidth={1.85} />
      </button>
    </div>
  );
}
