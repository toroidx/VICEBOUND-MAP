import React, { useEffect, useRef, type ReactNode } from 'react';
import type { Point2D } from '../core';
import type { MapEngineHandle } from './useMapEngine';

export interface MapViewportProps {
  engine: MapEngineHandle;
  hasTileSource: boolean;
  emptyStateTitle?: string;
  emptyStateDescription?: string;
  onTap?: (screenPoint: Point2D, event: React.PointerEvent<HTMLDivElement>) => void;
  children?: ReactNode;
  className?: string;
}

interface ActivePointer {
  x: number;
  y: number;
}

interface TapCandidate {
  pointerId: number;
  startX: number;
  startY: number;
  moved: boolean;
  multiTouch: boolean;
}

const TAP_MOVE_THRESHOLD_PX = 8;

function getPointerPairMetrics(p1: ActivePointer, p2: ActivePointer) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  return {
    distance: Math.hypot(dx, dy),
    midpoint: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 },
  };
}

export function MapViewport({
  engine,
  hasTileSource,
  emptyStateTitle = 'No map tileset mounted',
  emptyStateDescription = 'Connect a TileSource implementation to stream regional image tiles into the viewport.',
  onTap,
  children,
  className = '',
}: MapViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointersRef = useRef<Map<number, ActivePointer>>(new Map());
  const pinchDistanceRef = useRef<number | null>(null);
  const tapCandidateRef = useRef<TapCandidate | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);

  // Sync container dimensions & clamped DPR via ResizeObserver
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const updateSize = () => {
      const rect = element.getBoundingClientRect();
      engine.controller.setViewportSize(
        rect.width,
        rect.height,
        window.devicePixelRatio || 1,
      );
    };

    updateSize();

    const observer = new ResizeObserver(updateSize);
    observer.observe(element);
    window.addEventListener('resize', updateSize);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [engine.controller]);

  // Non-passive wheel listener for smooth cursor-anchored zoom
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const anchor = {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      };
      const delta = -event.deltaY * 0.0025;
      engine.controller.zoomBy(delta, anchor);
    };

    element.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      element.removeEventListener('wheel', handleWheel);
    };
  }, [engine.controller]);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;

    // Do not hijack clicks on interactive UI overlays (buttons/inputs)
    const target = event.target as HTMLElement;
    if (target.closest('button, input, a, [data-map-control="true"]')) {
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };

    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, point);

    if (pointersRef.current.size === 1) {
      setIsDragging(true);
      pinchDistanceRef.current = null;
      tapCandidateRef.current = {
        pointerId: event.pointerId,
        startX: point.x,
        startY: point.y,
        moved: false,
        multiTouch: false,
      };
    } else if (pointersRef.current.size === 2) {
      if (tapCandidateRef.current) {
        tapCandidateRef.current.multiTouch = true;
      }
      const [p1, p2] = Array.from(pointersRef.current.values());
      pinchDistanceRef.current = getPointerPairMetrics(p1, p2).distance;
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;

    const rect = event.currentTarget.getBoundingClientRect();
    const nextPoint = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    const prevPoint = pointersRef.current.get(event.pointerId);

    const candidate = tapCandidateRef.current;
    if (candidate && candidate.pointerId === event.pointerId && !candidate.moved) {
      if (
        Math.hypot(nextPoint.x - candidate.startX, nextPoint.y - candidate.startY) >
        TAP_MOVE_THRESHOLD_PX
      ) {
        candidate.moved = true;
      }
    }

    if (pointersRef.current.size === 1 && prevPoint) {
      const dx = nextPoint.x - prevPoint.x;
      const dy = nextPoint.y - prevPoint.y;
      pointersRef.current.set(event.pointerId, nextPoint);
      engine.controller.panBy(dx, dy);
      return;
    }

    pointersRef.current.set(event.pointerId, nextPoint);

    if (pointersRef.current.size === 2) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      const { distance, midpoint } = getPointerPairMetrics(p1, p2);
      const prevDistance = pinchDistanceRef.current;

      if (prevDistance && prevDistance > 0 && distance > 0) {
        const zoomDelta = Math.log2(distance / prevDistance);
        engine.controller.zoomBy(zoomDelta, midpoint);
      }
      pinchDistanceRef.current = distance;
    }
  };

  const releasePointer = (event: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (pointersRef.current.size < 2) {
      pinchDistanceRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      setIsDragging(false);
    }
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const candidate = tapCandidateRef.current;
    const rect = event.currentTarget.getBoundingClientRect();
    const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };

    releasePointer(event);

    if (
      candidate &&
      candidate.pointerId === event.pointerId &&
      !candidate.moved &&
      !candidate.multiTouch &&
      pointersRef.current.size === 0
    ) {
      tapCandidateRef.current = null;
      onTap?.(point, event);
    } else if (pointersRef.current.size === 0) {
      tapCandidateRef.current = null;
    }
  };

  const handlePointerCancel = (event: React.PointerEvent<HTMLDivElement>) => {
    tapCandidateRef.current = null;
    releasePointer(event);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const panStep = 64;
    switch (event.key) {
      case 'ArrowUp':
        event.preventDefault();
        engine.controller.panBy(0, panStep);
        break;
      case 'ArrowDown':
        event.preventDefault();
        engine.controller.panBy(0, -panStep);
        break;
      case 'ArrowLeft':
        event.preventDefault();
        engine.controller.panBy(panStep, 0);
        break;
      case 'ArrowRight':
        event.preventDefault();
        engine.controller.panBy(-panStep, 0);
        break;
      case '+':
      case '=':
        event.preventDefault();
        engine.controller.zoomBy(0.5);
        break;
      case '-':
      case '_':
        event.preventDefault();
        engine.controller.zoomBy(-0.5);
        break;
      case '0':
        event.preventDefault();
        engine.controller.resetView();
        break;
    }
  };

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label="Interactive map viewport"
      tabIndex={0}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onKeyDown={handleKeyDown}
      className={`relative h-full w-full overflow-hidden bg-[#090A0D] select-none touch-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5484D]/70 ${
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      } ${className}`}
    >
      <canvas
        ref={engine.attachCanvas}
        className="block h-full w-full pointer-events-none"
      />

      {!hasTileSource && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
          <div className="max-w-sm rounded-xl border border-white/10 bg-[#12141A]/85 px-5 py-4 text-center backdrop-blur-md">
            <p className="font-display text-sm font-semibold tracking-wide text-[#F3F4F6]">
              {emptyStateTitle}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#949AA8]">
              {emptyStateDescription}
            </p>
          </div>
        </div>
      )}

      {children}
    </div>
  );
}
