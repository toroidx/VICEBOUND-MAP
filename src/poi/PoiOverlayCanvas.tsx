import { createElement, useEffect, useRef } from 'react';
import ReactDOMServer from 'react-dom/server';
import {
  getVisibleWorldBounds,
  getZoomScale,
  type ViewportController,
} from '../map-engine';
import { getMarkerRadiusForZoom } from './poiHitTest';
import { isFullColorPoiIcon, PoiCategoryIcon } from './PoiCategoryIcon';
import type { PoiMarker } from './types';
import { getAllPoiCategories } from './categoryRegistry';

export interface PoiOverlayCanvasProps {
  controller: ViewportController;
  markers: readonly PoiMarker[];
  selectedPoiId?: string | null;
  foundPoiIds?: ReadonlySet<string>;
  onVisibleCountChange?: (visibleCount: number) => void;
}

interface IconSprite {
  image: HTMLImageElement;
  loaded: boolean;
  cssSize: number;
  halfCss: number;
}

interface RawPngBbox {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

interface RawPngEntry {
  url: string;
  image: HTMLImageElement;
  loaded: boolean;
  error: boolean;
  bbox: RawPngBbox | null;
  listeners: Set<() => void>;
}

interface PngMarkerSprite {
  canvas: HTMLCanvasElement;
  cssSize: number;
  halfCss: number;
}

const DEFAULT_MARKER_COLOR = '#E5484D';
const DEFAULT_ICON_NAME = 'help-circle';
const FOUND_MARKER_ALPHA = 0.36;
const SELECTED_FOUND_MARKER_ALPHA = 0.45;

function computeOpaqueBounds(img: HTMLImageElement): RawPngBbox {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (w <= 0 || h <= 0) {
    return { sx: 0, sy: 0, sw: 1, sh: 1 };
  }

  try {
    const probe = document.createElement('canvas');
    probe.width = w;
    probe.height = h;
    const pctx = probe.getContext('2d');
    if (!pctx) return { sx: 0, sy: 0, sw: w, sh: h };
    pctx.drawImage(img, 0, 0, w, h);
    const data = pctx.getImageData(0, 0, w, h).data;

    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (data[(y * w + x) * 4 + 3] > 16) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) {
      return { sx: 0, sy: 0, sw: w, sh: h };
    }

    const pad = 1;
    const sx = Math.max(0, minX - pad);
    const sy = Math.max(0, minY - pad);
    const ex = Math.min(w, maxX + 1 + pad);
    const ey = Math.min(h, maxY + 1 + pad);
    return {
      sx,
      sy,
      sw: Math.max(1, ex - sx),
      sh: Math.max(1, ey - sy),
    };
  } catch {
    return { sx: 0, sy: 0, sw: w, sh: h };
  }
}

function buildDotCanvas(
  color: string,
  radius: number,
  dpr: number,
): HTMLCanvasElement {
  const size = Math.ceil((radius + 2) * 2);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const center = size / 2;
    ctx.fillStyle = '#090A0D';
    ctx.beginPath();
    ctx.arc(center, center, radius + 1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(center, center, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

function buildPngMarkerSprite(
  rawEntry: RawPngEntry,
  color: string,
  radius: number,
  dpr: number,
): PngMarkerSprite {
  const isFullColorIcon = isFullColorPoiIcon(rawEntry.url);
  const diameter = Math.round(radius * 2);
  const padding = radius >= 11 ? 5 : 3;
  const cssSize = diameter + padding * 2;
  const center = cssSize / 2;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(cssSize * dpr);
  canvas.height = Math.round(cssSize * dpr);
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bbox = rawEntry.bbox ?? {
      sx: 0,
      sy: 0,
      sw: rawEntry.image.naturalWidth || rawEntry.image.width || 1,
      sh: rawEntry.image.naturalHeight || rawEntry.image.height || 1,
    };

    if (isFullColorIcon) {
      const maxIconBox = radius >= 11 ? radius * 2.15 : radius * 2.25;
      const scale = Math.min(maxIconBox / bbox.sw, maxIconBox / bbox.sh);
      const drawW = bbox.sw * scale;
      const drawH = bbox.sh * scale;

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = radius >= 11 ? 3 : 2;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 1;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        rawEntry.image,
        bbox.sx,
        bbox.sy,
        bbox.sw,
        bbox.sh,
        center - drawW / 2,
        center - drawH / 2,
        drawW,
        drawH,
      );
      ctx.restore();
    } else {
      // Outer dark separation ring
      ctx.fillStyle = '#090A0D';
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.arc(center, center, radius + 1, 0, Math.PI * 2);
      ctx.fill();

      // Category-colored ring border
      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(center, center, radius, 0, Math.PI * 2);
      ctx.fill();

      // Dark high-contrast interior plate so white silhouettes stay crisp
      const ringThickness = radius >= 11 ? 2 : 1.35;
      ctx.fillStyle = '#111319';
      ctx.beginPath();
      ctx.arc(center, center, Math.max(2, radius - ringThickness), 0, Math.PI * 2);
      ctx.fill();

      const maxIconBox = radius >= 11 ? radius * 1.42 : radius * 1.5;
      const scale = Math.min(maxIconBox / bbox.sw, maxIconBox / bbox.sh);
      const drawW = bbox.sw * scale;
      const drawH = bbox.sh * scale;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        rawEntry.image,
        bbox.sx,
        bbox.sy,
        bbox.sw,
        bbox.sh,
        center - drawW / 2,
        center - drawH / 2,
        drawW,
        drawH,
      );
    }
  }

  return {
    canvas,
    cssSize,
    halfCss: center,
  };
}

function buildIconMarkerSprite(
  color: string,
  iconName: string,
  radius: number,
  dpr: number,
  onLoad: () => void,
): IconSprite {
  const diameter = Math.round(radius * 2);
  const padding = radius >= 11 ? 5 : 3;
  const cssSize = diameter + padding * 2;
  const center = cssSize / 2;
  const iconSize = Math.round(radius * 1.25);

  let iconSvgInner = '';
  try {
    const markup = ReactDOMServer.renderToStaticMarkup(
      createElement(PoiCategoryIcon, {
        icon: iconName,
        className: 'w-6 h-6',
        strokeWidth: 1.85,
      }),
    );
    const match = markup.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
    iconSvgInner = match ? match[1] : '';
  } catch {
    iconSvgInner = '';
  }

  const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(
    cssSize * dpr,
  )}" height="${Math.round(
    cssSize * dpr,
  )}" viewBox="0 0 ${cssSize} ${cssSize}">
    <!-- Clean compact backing plate -->
    <circle cx="${center}" cy="${center}" r="${radius + 1}" fill="#090A0D" opacity="0.85" />
    <circle cx="${center}" cy="${center}" r="${radius}" fill="#F3F4F6" opacity="0.92" />
    <circle cx="${center}" cy="${center}" r="${radius - 1}" fill="${color}" />

    <!-- Icon -->
    <g transform="translate(${center - iconSize / 2}, ${
    center - iconSize / 2
  }) scale(${iconSize / 24})" stroke="#FFFFFF" fill="none">
      ${iconSvgInner}
    </g>
  </svg>`;

  const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const image = new Image();
  const sprite: IconSprite = {
    image,
    loaded: false,
    cssSize,
    halfCss: center,
  };

  image.onload = () => {
    sprite.loaded = true;
    URL.revokeObjectURL(url);
    onLoad();
  };
  image.onerror = () => {
    URL.revokeObjectURL(url);
  };
  image.src = url;

  return sprite;
}

function drawSelectedMarkerHighlight(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  color: string,
  radius: number,
  isPinBadge = false,
) {
  const selectedRadius = radius + 5;
  const haloRadius = selectedRadius + 10;

  // Soft dark backing halo
  const haloGrad = ctx.createRadialGradient(
    screenX,
    screenY,
    selectedRadius * 0.7,
    screenX,
    screenY,
    haloRadius,
  );
  haloGrad.addColorStop(0, 'rgba(9, 10, 13, 0.92)');
  haloGrad.addColorStop(0.5, 'rgba(9, 10, 13, 0.5)');
  haloGrad.addColorStop(1, 'rgba(9, 10, 13, 0)');
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(screenX, screenY, haloRadius, 0, Math.PI * 2);
  ctx.fill();

  // Outer translucent halo ring tinted with category color
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(screenX, screenY, selectedRadius + 5.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Crisp bright selection ring
  ctx.fillStyle = '#F3F4F6';
  ctx.beginPath();
  ctx.arc(screenX, screenY, selectedRadius + 3, 0, Math.PI * 2);
  ctx.fill();

  // Dark separation ring
  ctx.fillStyle = '#090A0D';
  ctx.beginPath();
  ctx.arc(screenX, screenY, selectedRadius + 1.25, 0, Math.PI * 2);
  ctx.fill();

  // Inner disc: dark neutral plate for full pin badges, category color for Lucide/.png sprites
  ctx.fillStyle = isPinBadge ? '#111319' : color;
  ctx.beginPath();
  ctx.arc(screenX, screenY, selectedRadius, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Dedicated Canvas 2D POI overlay layered directly above map tiles.
 * Implements zoom-adaptive density mode (dots at low zoom), simplified/full icon modes,
 * spatial grid thinning, and asset caching for high performance on mobile devices.
 */
export function PoiOverlayCanvas({
  controller,
  markers,
  selectedPoiId = null,
  foundPoiIds,
  onVisibleCountChange,
}: PoiOverlayCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const markersRef = useRef<readonly PoiMarker[]>(markers);
  const selectedPoiIdRef = useRef<string | null>(selectedPoiId ?? null);
  const foundPoiIdsRef = useRef<ReadonlySet<string> | undefined>(foundPoiIds);
  const onVisibleCountChangeRef = useRef(onVisibleCountChange);
  const dotCacheRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const iconCacheRef = useRef<Map<string, IconSprite>>(new Map());
  const rawPngCacheRef = useRef<Map<string, RawPngEntry>>(new Map());
  const pngSpriteCacheRef = useRef<Map<string, PngMarkerSprite>>(new Map());
  const lastReportedCountRef = useRef<number>(-1);
  const rafIdRef = useRef<number | null>(null);
  const scheduleDrawRef = useRef<(() => void) | null>(null);

  markersRef.current = markers;
  selectedPoiIdRef.current = selectedPoiId ?? null;
  foundPoiIdsRef.current = foundPoiIds;
  onVisibleCountChangeRef.current = onVisibleCountChange;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const getDot = (color: string, radius: number, dpr: number) => {
      const key = `${color}@${radius}@${dpr}`;
      let dot = dotCacheRef.current.get(key);
      if (!dot) {
        dot = buildDotCanvas(color, radius, dpr);
        dotCacheRef.current.set(key, dot);
      }
      return dot;
    };

    const getIconSprite = (
      color: string,
      iconName: string,
      radius: number,
      dpr: number,
    ) => {
      const key = `${color}@${iconName}@${radius}@${dpr}`;
      let sprite = iconCacheRef.current.get(key);
      if (!sprite) {
        sprite = buildIconMarkerSprite(color, iconName, radius, dpr, () => {
          scheduleDrawRef.current?.();
        });
        iconCacheRef.current.set(key, sprite);
      }
      return sprite;
    };

    const getRawPng = (url: string): RawPngEntry => {
      let entry = rawPngCacheRef.current.get(url);
      if (!entry) {
        const image = new Image();
        entry = {
          url,
          image,
          loaded: false,
          error: false,
          bbox: null,
          listeners: new Set(),
        };
        const currentEntry = entry;
        image.onload = () => {
          currentEntry.bbox = computeOpaqueBounds(image);
          currentEntry.loaded = true;
          scheduleDrawRef.current?.();
        };
        image.onerror = () => {
          currentEntry.error = true;
          scheduleDrawRef.current?.();
        };
        image.src = url;
        rawPngCacheRef.current.set(url, entry);
      }
      return entry;
    };

    for (const cat of getAllPoiCategories()) {
      if (cat.iconImage) {
        getRawPng(cat.iconImage);
      }
    }

    const getPngSprite = (
      url: string,
      color: string,
      radius: number,
      dpr: number,
    ): PngMarkerSprite | null => {
      const rawEntry = getRawPng(url);
      if (rawEntry.error || !rawEntry.loaded) {
        return null;
      }
      const key = `${url}@${color}@${radius}@${dpr}`;
      let sprite = pngSpriteCacheRef.current.get(key);
      if (!sprite) {
        sprite = buildPngMarkerSprite(rawEntry, color, radius, dpr);
        pngSpriteCacheRef.current.set(key, sprite);
      }
      return sprite;
    };

    const drawFrame = () => {
      const viewport = controller.getState();
      const dataset = controller.getDataset();
      const width = viewport.viewportWidth;
      const height = viewport.viewportHeight;
      const dpr = viewport.devicePixelRatio;
      const zoom = viewport.zoom;

      if (width <= 0 || height <= 0) {
        if (lastReportedCountRef.current !== 0) {
          lastReportedCountRef.current = 0;
          onVisibleCountChangeRef.current?.(0);
        }
        return;
      }

      const targetPixelWidth = Math.round(width * dpr);
      const targetPixelHeight = Math.round(height * dpr);
      if (
        canvas.width !== targetPixelWidth ||
        canvas.height !== targetPixelHeight
      ) {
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

      const scale = getZoomScale(zoom, dataset);
      if (scale <= 0) return;

      const radius = getMarkerRadiusForZoom(zoom);
      const isLowZoom = zoom < 9.5;

      const marginWorld = (radius + 16) / scale;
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
      const activeFoundIds = foundPoiIdsRef.current;

      let visibleCount = 0;
      let selectedMarker: PoiMarker | null = null;
      let selectedScreenX = 0;
      let selectedScreenY = 0;

      // Spatial thinning grid map for low zoom density mode
      const gridMap = isLowZoom ? new Map<string, boolean>() : null;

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

        if (isLowZoom && gridMap) {
          const gridKey = `${Math.floor(screenX / 26)},${Math.floor(
            screenY / 26,
          )}`;
          if (gridMap.has(gridKey)) {
            continue;
          }
          gridMap.set(gridKey, true);
        }

        const category = marker.metadata?.category;
        const color = category?.color ?? DEFAULT_MARKER_COLOR;
        const isFound = activeFoundIds ? activeFoundIds.has(marker.id) : false;

        if (isFound) {
          ctx.globalAlpha = FOUND_MARKER_ALPHA;
        }

        if (isLowZoom) {
          const dotCanvas = getDot(color, radius, dpr);
          const dotSize = dotCanvas.width / dpr;
          ctx.drawImage(
            dotCanvas,
            screenX - dotSize / 2,
            screenY - dotSize / 2,
            dotSize,
            dotSize,
          );
        } else {
          const pngSprite = category?.iconImage
            ? getPngSprite(category.iconImage, color, radius, dpr)
            : null;

          if (pngSprite) {
            ctx.drawImage(
              pngSprite.canvas,
              screenX - pngSprite.halfCss,
              screenY - pngSprite.halfCss,
              pngSprite.cssSize,
              pngSprite.cssSize,
            );
          } else {
            const iconName = category?.icon ?? DEFAULT_ICON_NAME;
            const sprite = getIconSprite(color, iconName, radius, dpr);

            if (sprite.loaded) {
              ctx.drawImage(
                sprite.image,
                screenX - sprite.halfCss,
                screenY - sprite.halfCss,
                sprite.cssSize,
                sprite.cssSize,
              );
            } else {
              const fallbackDot = getDot(color, radius, dpr);
              const dotSize = fallbackDot.width / dpr;
              ctx.drawImage(
                fallbackDot,
                screenX - dotSize / 2,
                screenY - dotSize / 2,
                dotSize,
                dotSize,
              );
            }
          }
        }

        if (isFound) {
          ctx.globalAlpha = 1;
        }
      }

      if (selectedMarker) {
        const selectedCategory = selectedMarker.metadata?.category;
        const selectedColor = selectedCategory?.color ?? DEFAULT_MARKER_COLOR;
        const selectedIconName = selectedCategory?.icon ?? DEFAULT_ICON_NAME;
        const selectedIsFullColor =
          !isLowZoom && isFullColorPoiIcon(selectedCategory?.iconImage);

        drawSelectedMarkerHighlight(
          ctx,
          selectedScreenX,
          selectedScreenY,
          selectedColor,
          radius,
          selectedIsFullColor,
        );

        const isSelectedFound = activeFoundIds
          ? activeFoundIds.has(selectedMarker.id)
          : false;
        if (isSelectedFound) {
          ctx.globalAlpha = SELECTED_FOUND_MARKER_ALPHA;
        }

        if (isLowZoom) {
          const selectedDot = getDot(selectedColor, radius + 2, dpr);
          const dotSize = selectedDot.width / dpr;
          ctx.drawImage(
            selectedDot,
            selectedScreenX - dotSize / 2,
            selectedScreenY - dotSize / 2,
            dotSize,
            dotSize,
          );
        } else {
          const selectedPngSprite = selectedCategory?.iconImage
            ? getPngSprite(
                selectedCategory.iconImage,
                selectedColor,
                radius + 2,
                dpr,
              )
            : null;

          if (selectedPngSprite) {
            ctx.drawImage(
              selectedPngSprite.canvas,
              selectedScreenX - selectedPngSprite.halfCss,
              selectedScreenY - selectedPngSprite.halfCss,
              selectedPngSprite.cssSize,
              selectedPngSprite.cssSize,
            );
          } else {
            const selectedSprite = getIconSprite(
              selectedColor,
              selectedIconName,
              radius,
              dpr,
            );
            if (selectedSprite.loaded) {
              ctx.drawImage(
                selectedSprite.image,
                selectedScreenX - selectedSprite.halfCss,
                selectedScreenY - selectedSprite.halfCss,
                selectedSprite.cssSize,
                selectedSprite.cssSize,
              );
            } else {
              const fallbackDot = getDot(selectedColor, radius, dpr);
              const dotSize = fallbackDot.width / dpr;
              ctx.drawImage(
                fallbackDot,
                selectedScreenX - dotSize / 2,
                selectedScreenY - dotSize / 2,
                dotSize,
                dotSize,
              );
            }
          }
        }

        if (isSelectedFound) {
          ctx.globalAlpha = 1;
        }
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
  }, [selectedPoiId, foundPoiIds]);

  return (
    <canvas
      ref={canvasRef}
      aria-label="POI markers overlay"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
