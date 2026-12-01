import { useEffect, useRef } from 'react';
import {
  getVisibleWorldBounds,
  getZoomScale,
  type ViewportController,
} from '../map-engine';
import { getMarkerRadiusForZoom } from './poiHitTest';
import type { PoiMarker } from './types';

export interface PoiOverlayCanvasProps {
  controller: ViewportController;
  markers: readonly PoiMarker[];
  selectedPoiId?: string | null;
  onVisibleCountChange?: (visibleCount: number) => void;
}

interface MarkerSprite {
  canvas: HTMLCanvasElement;
  cssSize: number;
  halfCss: number;
}

const DEFAULT_MARKER_COLOR = '#E5484D';

function buildMarkerSprite(
  color: string,
  radius: number,
  dpr: number,
): MarkerSprite {
  const borderWidth = radius >= 3.5 ? 1.25 : 1;
  const glowPadding = 3;
  const halfCss = Math.ceil(radius + borderWidth + glowPadding);
  const cssSize = halfCss * 2;

  const spriteCanvas = document.createElement('canvas');
  spriteCanvas.width = Math.max(1, Math.round(cssSize * dpr));
  spriteCanvas.height = Math.max(1, Math.round(cssSize * dpr));

  const sctx = spriteCanvas.getContext('2d');
  if (sctx) {
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cx = halfCss;
    const cy = halfCss;

    // 1. Subtle dark shadow / halo for contrast on bright roads, sand, and water
    const haloOuter = radius + borderWidth + glowPadding;
    const haloGrad = sctx.createRadialGradient(
      cx,
      cy,
      radius * 0.6,
      cx,
      cy,
      haloOuter,
    );
    haloGrad.addColorStop(0, 'rgba(5, 6, 9, 0.72)');
    haloGrad.addColorStop(0.6, 'rgba(5, 6, 9, 0.32)');
    haloGrad.addColorStop(1, 'rgba(5, 6, 9, 0)');
    sctx.fillStyle = haloGrad;
    sctx.beginPath();
    sctx.arc(cx, cy, haloOuter, 0, Math.PI * 2);
    sctx.fill();

    // 2. Subtle outer border (bright ring for visibility against dark map & water)
    sctx.fillStyle = 'rgba(243, 244, 246, 0.92)';
    sctx.beginPath();
    sctx.arc(cx, cy, radius + borderWidth, 0, Math.PI * 2);
    sctx.fill();

    // 3. Category-coded center fill
    sctx.fillStyle = color;
    sctx.beginPath();
    sctx.arc(cx, cy, radius, 0, Math.PI * 2);
    sctx.fill();

    // 4. Crisp inner highlight dot
    const coreRadius = Math.max(0.85, radius * 0.34);
    sctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    sctx.beginPath();
    sctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
    sctx.fill();
  }

  return { canvas: spriteCanvas, cssSize, halfCss };
}

function drawSelectedMarkerHighlight(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  color: string,
  baseRadius: number,
) {
  const selectedRadius = Math.max(5.5, baseRadius * 1.45 + 1.5);
  const haloRadius = selectedRadius + 9;

  // 1. Soft dark backing + subtle category halo for contrast on any terrain
  const haloGrad = ctx.createRadialGradient(
    screenX,
    screenY,
    selectedRadius * 0.8,
    screenX,
    screenY,
    haloRadius,
  );
  haloGrad.addColorStop(0, 'rgba(9, 10, 13, 0.85)');
  haloGrad.addColorStop(0.45, 'rgba(9, 10, 13, 0.45)');
  haloGrad.addColorStop(1, 'rgba(9, 10, 13, 0)');
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(screenX, screenY, haloRadius, 0, Math.PI * 2);
  ctx.fill();

  // 2. Outer translucent halo ring tinted with category color
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(screenX, screenY, selectedRadius + 4.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 3. Crisp bright selection ring
  ctx.fillStyle = '#F3F4F6';
  ctx.beginPath();
  ctx.arc(screenX, screenY, selectedRadius + 2.25, 0, Math.PI * 2);
  ctx.fill();

  // 4. Dark separation ring so the category fill stays razor-sharp
  ctx.fillStyle = '#090A0D';
  ctx.beginPath();
  ctx.arc(screenX, screenY, selectedRadius + 1, 0, Math.PI * 2);
  ctx.fill();

  // 5. Original category color body
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(screenX, screenY, selectedRadius, 0, Math.PI * 2);
  ctx.fill();

  // 6. Crisp center pinpoint dot
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath();
  ctx.arc(screenX, screenY, Math.max(1.5, selectedRadius * 0.3), 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Dedicated Canvas 2D POI overlay layered directly above the map tiles.
 * Subscribes to ViewportController so markers stay frame-synchronized during pan,
 * cursor-anchored zoom, and viewport resize without redrawing when stationary or
 * when background tiles finish loading.
 */
export function PoiOverlayCanvas({
  controller,
  markers,
  selectedPoiId = null,
  onVisibleCountChange,
}: PoiOverlayCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const markersRef = useRef<readonly PoiMarker[]>(markers);
  const selectedPoiIdRef = useRef<string | null>(selectedPoiId ?? null);
  const onVisibleCountChangeRef = useRef(onVisibleCountChange);
  const spriteCacheRef = useRef<Map<string, MarkerSprite>>(new Map());
  const lastReportedCountRef = useRef<number>(-1);
  const rafIdRef = useRef<number | null>(null);
  const scheduleDrawRef = useRef<(() => void) | null>(null);

  markersRef.current = markers;
  selectedPoiIdRef.current = selectedPoiId ?? null;
  onVisibleCountChangeRef.current = onVisibleCountChange;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const getSprite = (
      color: string,
      radius: number,
      dpr: number,
    ): MarkerSprite => {
      const key = `${color}@${radius.toFixed(2)}@${dpr.toFixed(2)}`;
      let sprite = spriteCacheRef.current.get(key);
      if (!sprite) {
        sprite = buildMarkerSprite(color, radius, dpr);
        spriteCacheRef.current.set(key, sprite);
      }
      return sprite;
    };

    const drawFrame = () => {
      const viewport = controller.getState();
      const dataset = controller.getDataset();
      const width = viewport.viewportWidth;
      const height = viewport.viewportHeight;
      const dpr = viewport.devicePixelRatio;

      if (width <= 0 || height <= 0) {
        if (lastReportedCountRef.current !== 0) {
          lastReportedCountRef.current = 0;
          onVisibleCountChangeRef.current?.(0);
        }
        return;
      }

      const targetPixelWidth = Math.round(width * dpr);
      const targetPixelHeight = Math.round(height * dpr);
      if (canvas.width !== targetPixelWidth || canvas.height !== targetPixelHeight) {
        canvas.width = targetPixelWidth;
        canvas.height = targetPixelHeight;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const currentMarkers = markersRef.current;
      if (currentMarkers.length === 0) {
        if (lastReportedCountRef.current !== 0) {
          lastReportedCountRef.current = 0;
          onVisibleCountChangeRef.current?.(0);
        }
        return;
      }

      const scale = getZoomScale(viewport.zoom, dataset);
      if (scale <= 0) return;

      const radius = getMarkerRadiusForZoom(viewport.zoom);
      const defaultSprite = getSprite(DEFAULT_MARKER_COLOR, radius, dpr);
      const marginWorld = (defaultSprite.halfCss + 12) / scale;

      const bounds = getVisibleWorldBounds(viewport, dataset);
      const minX = bounds.minX - marginWorld;
      const maxX = bounds.maxX + marginWorld;
      const minY = bounds.minY - marginWorld;
      const maxY = bounds.maxY + marginWorld;

      const halfW = width / 2;
      const halfH = height / 2;
      const centerX = viewport.centerX;
      const centerY = viewport.centerY;
      const activeSelectedId = selectedPoiIdRef.current;

      let visibleCount = 0;
      let selectedMarker: PoiMarker | null = null;
      let selectedScreenX = 0;
      let selectedScreenY = 0;

      for (let i = 0; i < currentMarkers.length; i += 1) {
        const marker = currentMarkers[i];
        if (
          marker.x < minX ||
          marker.x > maxX ||
          marker.y < minY ||
          marker.y > maxY
        ) {
          continue;
        }

        const screenX = (marker.x - centerX) * scale + halfW;
        const screenY = (marker.y - centerY) * scale + halfH;
        visibleCount += 1;

        if (activeSelectedId !== null && marker.id === activeSelectedId) {
          selectedMarker = marker;
          selectedScreenX = screenX;
          selectedScreenY = screenY;
          continue;
        }

        const color = marker.metadata?.category.color ?? DEFAULT_MARKER_COLOR;
        const sprite =
          color === DEFAULT_MARKER_COLOR
            ? defaultSprite
            : getSprite(color, radius, dpr);

        ctx.drawImage(
          sprite.canvas,
          screenX - sprite.halfCss,
          screenY - sprite.halfCss,
          sprite.cssSize,
          sprite.cssSize,
        );
      }

      if (selectedMarker) {
        const selectedColor =
          selectedMarker.metadata?.category.color ?? DEFAULT_MARKER_COLOR;
        drawSelectedMarkerHighlight(
          ctx,
          selectedScreenX,
          selectedScreenY,
          selectedColor,
          radius,
        );
      }

      if (lastReportedCountRef.current !== visibleCount) {
        lastReportedCountRef.current = visibleCount;
        onVisibleCountChangeRef.current?.(visibleCount);
      }
    };

    const scheduleDraw = () => {
      if (rafIdRef.current !== null) return;
      rafIdRef.current = window.requestAnimationFrame(() => {
        rafIdRef.current = null;
        drawFrame();
      });
    };

    scheduleDrawRef.current = scheduleDraw;
    const unsubscribe = controller.subscribe(scheduleDraw);
    scheduleDraw();

    return () => {
      scheduleDrawRef.current = null;
      unsubscribe();
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [controller, markers]);

  useEffect(() => {
    scheduleDrawRef.current?.();
  }, [selectedPoiId]);

  return (
    <canvas
      ref={canvasRef}
      aria-label="POI markers overlay"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
