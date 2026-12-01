import {
  clamp,
  getZoomScale,
  type MapDatasetConfig,
  type Point2D,
  type ViewportState,
} from '../map-engine';
import type { PoiMarker } from './types';

export interface PoiHitCandidate {
  marker: PoiMarker;
  screenX: number;
  screenY: number;
  distancePx: number;
}

/**
 * Shared marker visual radius calculation so rendering and hit detection
 * remain synchronized across all zoom levels.
 */
export function getMarkerRadiusForZoom(zoom: number): number {
  const raw = clamp(2.25 + (zoom - 10) * 0.5, 2.25, 4.75);
  return Math.round(raw * 4) / 4;
}

/**
 * Returns a comfortable CSS-pixel hit radius around rendered markers for tap
 * and click detection without obstructing nearby empty map space.
 */
export function getMarkerTapHitRadius(
  zoom: number,
  pointerType?: string,
): number {
  const markerRadius = getMarkerRadiusForZoom(zoom);
  const minHitRadius = pointerType === 'touch' ? 20 : 16;
  return Math.max(minHitRadius, markerRadius + 12);
}

/**
 * Finds all currently enabled markers whose rendered screen centers lie within
 * `hitRadiusPx` of `screenPoint`, sorted nearest-first.
 */
export function findPoiCandidatesAtScreenPoint(params: {
  screenPoint: Point2D;
  viewport: ViewportState;
  dataset: MapDatasetConfig;
  markers: readonly PoiMarker[];
  hitRadiusPx?: number;
}): PoiHitCandidate[] {
  const { screenPoint, viewport, dataset, markers } = params;
  if (
    markers.length === 0 ||
    viewport.viewportWidth <= 0 ||
    viewport.viewportHeight <= 0
  ) {
    return [];
  }

  const scale = getZoomScale(viewport.zoom, dataset);
  if (scale <= 0) {
    return [];
  }

  const hitRadiusPx =
    params.hitRadiusPx ?? getMarkerTapHitRadius(viewport.zoom);
  const hitRadiusSq = hitRadiusPx * hitRadiusPx;

  const halfW = viewport.viewportWidth / 2;
  const halfH = viewport.viewportHeight / 2;
  const centerX = viewport.centerX;
  const centerY = viewport.centerY;

  // Quick world-space bounding box around the tap point for O(N) coordinate culling
  const tapWorldX = (screenPoint.x - halfW) / scale + centerX;
  const tapWorldY = (screenPoint.y - halfH) / scale + centerY;
  const radiusWorld = hitRadiusPx / scale;

  const minX = tapWorldX - radiusWorld;
  const maxX = tapWorldX + radiusWorld;
  const minY = tapWorldY - radiusWorld;
  const maxY = tapWorldY + radiusWorld;

  const candidates: PoiHitCandidate[] = [];

  for (let i = 0; i < markers.length; i += 1) {
    const marker = markers[i];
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
    const dx = screenX - screenPoint.x;
    const dy = screenY - screenPoint.y;
    const distSq = dx * dx + dy * dy;

    if (distSq <= hitRadiusSq) {
      candidates.push({
        marker,
        screenX,
        screenY,
        distancePx: Math.sqrt(distSq),
      });
    }
  }

  candidates.sort(
    (a, b) => a.distancePx - b.distancePx || a.marker.id.localeCompare(b.marker.id),
  );

  return candidates;
}
