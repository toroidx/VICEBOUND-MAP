import { getVisibleWorldBounds, worldToScreen } from './CoordinateSystem';
import type {
  MapDatasetConfig,
  MarkerItem,
  ProjectedMarker,
  ViewportState,
} from './types';

/**
 * Filters markers to only those inside the visible world bounds (plus a small
 * screen-space margin) and projects them into CSS screen coordinates.
 */
export function projectVisibleMarkers<TMetadata = Record<string, unknown>>(
  markers: readonly MarkerItem<TMetadata>[],
  viewport: ViewportState,
  dataset: MapDatasetConfig,
  marginWorldUnits = 0,
): ProjectedMarker<TMetadata>[] {
  if (markers.length === 0 || viewport.viewportWidth <= 0 || viewport.viewportHeight <= 0) {
    return [];
  }

  const bounds = getVisibleWorldBounds(viewport, dataset);
  const minX = bounds.minX - marginWorldUnits;
  const maxX = bounds.maxX + marginWorldUnits;
  const minY = bounds.minY - marginWorldUnits;
  const maxY = bounds.maxY + marginWorldUnits;

  const visible: ProjectedMarker<TMetadata>[] = [];

  for (const item of markers) {
    if (item.x < minX || item.x > maxX || item.y < minY || item.y > maxY) {
      continue;
    }
    const screen = worldToScreen({ x: item.x, y: item.y }, viewport, dataset);
    visible.push({
      item,
      screenX: screen.x,
      screenY: screen.y,
    });
  }

  return visible;
}
