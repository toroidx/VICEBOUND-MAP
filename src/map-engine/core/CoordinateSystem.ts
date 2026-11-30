import type {
  BoundingBox,
  MapDatasetConfig,
  Point2D,
  TileCoord,
  TileCoordBounds,
  TileKey,
  TileOriginConvention,
  ViewportState,
} from './types';

export function makeTileKey(coord: TileCoord): TileKey {
  return `${coord.z}/${coord.x}/${coord.y}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function getDatasetWorldBounds(dataset: MapDatasetConfig): BoundingBox {
  return (
    dataset.worldBounds ?? {
      minX: 0,
      minY: 0,
      maxX: dataset.worldWidth,
      maxY: dataset.worldHeight,
    }
  );
}

export function getDatasetTileSize(dataset: MapDatasetConfig): {
  width: number;
  height: number;
} {
  return {
    width: dataset.tileSize,
    height: dataset.tileHeight ?? dataset.tileSize,
  };
}

export function getDatasetOrigin(dataset: MapDatasetConfig): TileOriginConvention {
  return dataset.origin ?? 'top-left';
}

export function getDatasetTileIndexOffset(dataset: MapDatasetConfig): Point2D {
  return dataset.tileIndexOffset ?? { x: 0, y: 0 };
}

/**
 * World-space origin corresponding to global tile index (0, 0) at maxZoom,
 * accounting for configurable non-zero tileIndexOffset.
 */
export function getTileGridOrigin(dataset: MapDatasetConfig): Point2D {
  const worldBounds = getDatasetWorldBounds(dataset);
  const { width: tileW, height: tileH } = getDatasetTileSize(dataset);
  const offset = getDatasetTileIndexOffset(dataset);
  const origin = getDatasetOrigin(dataset);

  return {
    x: worldBounds.minX - offset.x * tileW,
    y:
      origin === 'bottom-left'
        ? worldBounds.maxY + offset.y * tileH
        : worldBounds.minY - offset.y * tileH,
  };
}

/**
 * Populated world bounds used for camera centering, panning limits, and
 * viewport clipping. Falls back to tileRanges[maxZoom] when present, or
 * dataset worldBounds when omitted.
 */
export function getDatasetPopulatedBounds(dataset: MapDatasetConfig): BoundingBox {
  if (dataset.populatedBounds) {
    return dataset.populatedBounds;
  }

  const worldBounds = getDatasetWorldBounds(dataset);
  const maxZoomRange = dataset.tileRanges?.[dataset.maxZoom];
  if (maxZoomRange) {
    const minTileBounds = getTileWorldBounds(
      { z: dataset.maxZoom, x: maxZoomRange.minX, y: maxZoomRange.minY },
      dataset,
    );
    const maxTileBounds = getTileWorldBounds(
      { z: dataset.maxZoom, x: maxZoomRange.maxX, y: maxZoomRange.maxY },
      dataset,
    );
    return {
      minX: Math.max(worldBounds.minX, Math.min(minTileBounds.minX, maxTileBounds.minX)),
      minY: Math.max(worldBounds.minY, Math.min(minTileBounds.minY, maxTileBounds.minY)),
      maxX: Math.min(worldBounds.maxX, Math.max(minTileBounds.maxX, maxTileBounds.maxX)),
      maxY: Math.min(worldBounds.maxY, Math.max(minTileBounds.maxY, maxTileBounds.maxY)),
    };
  }

  return worldBounds;
}

export function getTileRangeForZoom(
  dataset: MapDatasetConfig,
  z: number,
): TileCoordBounds {
  const explicit = dataset.tileRanges?.[z];
  if (explicit) {
    return explicit;
  }

  const bounds = dataset.populatedBounds ?? getDatasetWorldBounds(dataset);
  const gridOrigin = getTileGridOrigin(dataset);
  const { width: tileW, height: tileH } = getDatasetTileSize(dataset);
  const levelScale = Math.pow(2, dataset.maxZoom - z);
  const spanX = tileW * levelScale;
  const spanY = tileH * levelScale;
  const origin = getDatasetOrigin(dataset);

  const EPS = 1e-9;
  const minX = spanX > 0 ? Math.floor((bounds.minX - gridOrigin.x) / spanX) : 0;
  const maxX =
    spanX > 0
      ? Math.max(minX, Math.floor((bounds.maxX - gridOrigin.x - EPS) / spanX))
      : minX;

  if (origin === 'bottom-left') {
    const minY =
      spanY > 0 ? Math.floor((gridOrigin.y - bounds.maxY) / spanY) : 0;
    const maxY =
      spanY > 0
        ? Math.max(minY, Math.floor((gridOrigin.y - bounds.minY - EPS) / spanY))
        : minY;
    return { minX, maxX, minY, maxY };
  }

  const minY = spanY > 0 ? Math.floor((bounds.minY - gridOrigin.y) / spanY) : 0;
  const maxY =
    spanY > 0
      ? Math.max(minY, Math.floor((bounds.maxY - gridOrigin.y - EPS) / spanY))
      : minY;

  return { minX, maxX, minY, maxY };
}

/**
 * Returns the CSS-pixel-per-world-pixel scale factor for a continuous zoom level.
 * At zoom === dataset.maxZoom, scale is 1.0 (1:1 world pixels).
 */
export function getZoomScale(zoom: number, dataset: MapDatasetConfig): number {
  return Math.pow(2, zoom - dataset.maxZoom);
}

/**
 * Converts a continuous zoom level into the nearest integer tile pyramid level.
 */
export function getTileZoomLevel(zoom: number, dataset: MapDatasetConfig): number {
  return clamp(Math.round(zoom), dataset.minZoom, dataset.maxZoom);
}

export function worldToScreen(
  worldPoint: Point2D,
  viewport: ViewportState,
  dataset: MapDatasetConfig,
): Point2D {
  const scale = getZoomScale(viewport.zoom, dataset);
  return {
    x: (worldPoint.x - viewport.centerX) * scale + viewport.viewportWidth / 2,
    y: (worldPoint.y - viewport.centerY) * scale + viewport.viewportHeight / 2,
  };
}

export function screenToWorld(
  screenPoint: Point2D,
  viewport: ViewportState,
  dataset: MapDatasetConfig,
): Point2D {
  const scale = getZoomScale(viewport.zoom, dataset);
  return {
    x: (screenPoint.x - viewport.viewportWidth / 2) / scale + viewport.centerX,
    y: (screenPoint.y - viewport.viewportHeight / 2) / scale + viewport.centerY,
  };
}

/**
 * Resolution-independent [0..1] coordinates relative to populated bounds.
 */
export function worldToNormalized(
  worldPoint: Point2D,
  dataset: MapDatasetConfig,
): Point2D {
  const bounds = getDatasetPopulatedBounds(dataset);
  const spanX = bounds.maxX - bounds.minX;
  const spanY = bounds.maxY - bounds.minY;
  return {
    x: spanX > 0 ? (worldPoint.x - bounds.minX) / spanX : 0,
    y: spanY > 0 ? (worldPoint.y - bounds.minY) / spanY : 0,
  };
}

export function normalizedToWorld(
  normalizedPoint: Point2D,
  dataset: MapDatasetConfig,
): Point2D {
  const bounds = getDatasetPopulatedBounds(dataset);
  return {
    x: bounds.minX + normalizedPoint.x * (bounds.maxX - bounds.minX),
    y: bounds.minY + normalizedPoint.y * (bounds.maxY - bounds.minY),
  };
}

export function getVisibleWorldBounds(
  viewport: ViewportState,
  dataset: MapDatasetConfig,
): BoundingBox {
  const topLeft = screenToWorld({ x: 0, y: 0 }, viewport, dataset);
  const bottomRight = screenToWorld(
    { x: viewport.viewportWidth, y: viewport.viewportHeight },
    viewport,
    dataset,
  );
  return {
    minX: topLeft.x,
    minY: topLeft.y,
    maxX: bottomRight.x,
    maxY: bottomRight.y,
  };
}

/**
 * Computes the tile coordinates intersecting the current viewport, ordered
 * center-outward so the user's focal area resolves before peripheral tiles.
 */
export function getVisibleTiles(
  viewport: ViewportState,
  dataset: MapDatasetConfig,
  prefetchMarginTiles = 0,
): TileCoord[] {
  if (viewport.viewportWidth <= 0 || viewport.viewportHeight <= 0) {
    return [];
  }

  const z = getTileZoomLevel(viewport.zoom, dataset);
  const levelScale = Math.pow(2, dataset.maxZoom - z);
  const { width: tileW, height: tileH } = getDatasetTileSize(dataset);
  const tileWorldSpanX = tileW * levelScale;
  const tileWorldSpanY = tileH * levelScale;

  if (tileWorldSpanX <= 0 || tileWorldSpanY <= 0) {
    return [];
  }

  const populatedBounds = getDatasetPopulatedBounds(dataset);
  const viewBounds = getVisibleWorldBounds(viewport, dataset);

  // If viewport does not intersect populatedBounds at all, return empty
  if (
    viewBounds.maxX < populatedBounds.minX ||
    viewBounds.minX > populatedBounds.maxX ||
    viewBounds.maxY < populatedBounds.minY ||
    viewBounds.minY > populatedBounds.maxY
  ) {
    return [];
  }

  const gridOrigin = getTileGridOrigin(dataset);
  const origin = getDatasetOrigin(dataset);
  const range = getTileRangeForZoom(dataset, z);

  const minTileX = clamp(
    Math.floor((viewBounds.minX - gridOrigin.x) / tileWorldSpanX) -
      prefetchMarginTiles,
    range.minX,
    range.maxX,
  );
  const maxTileX = clamp(
    Math.floor((viewBounds.maxX - gridOrigin.x) / tileWorldSpanX) +
      prefetchMarginTiles,
    range.minX,
    range.maxX,
  );

  const rawMinTileY =
    origin === 'bottom-left'
      ? Math.floor((gridOrigin.y - viewBounds.maxY) / tileWorldSpanY)
      : Math.floor((viewBounds.minY - gridOrigin.y) / tileWorldSpanY);

  const rawMaxTileY =
    origin === 'bottom-left'
      ? Math.floor((gridOrigin.y - viewBounds.minY) / tileWorldSpanY)
      : Math.floor((viewBounds.maxY - gridOrigin.y) / tileWorldSpanY);

  const minTileY = clamp(rawMinTileY - prefetchMarginTiles, range.minY, range.maxY);
  const maxTileY = clamp(rawMaxTileY + prefetchMarginTiles, range.minY, range.maxY);

  if (minTileX > maxTileX || minTileY > maxTileY) {
    return [];
  }

  const centerTileX = (viewport.centerX - gridOrigin.x) / tileWorldSpanX;
  const centerTileY =
    origin === 'bottom-left'
      ? (gridOrigin.y - viewport.centerY) / tileWorldSpanY
      : (viewport.centerY - gridOrigin.y) / tileWorldSpanY;

  const tiles: Array<{ coord: TileCoord; distSq: number }> = [];

  for (let y = minTileY; y <= maxTileY; y += 1) {
    for (let x = minTileX; x <= maxTileX; x += 1) {
      const dx = x + 0.5 - centerTileX;
      const dy = y + 0.5 - centerTileY;
      tiles.push({
        coord: { z, x, y },
        distSq: dx * dx + dy * dy,
      });
    }
  }

  tiles.sort((a, b) => a.distSq - b.distSq);
  return tiles.map((item) => item.coord);
}

/**
 * Returns the full unclipped world-space bounding box of a single tile.
 * Edge tiles overlapping populatedBounds are clipped by the renderer so images are
 * never squashed or distorted.
 */
export function getTileWorldBounds(
  coord: TileCoord,
  dataset: MapDatasetConfig,
): BoundingBox {
  const gridOrigin = getTileGridOrigin(dataset);
  const { width: tileW, height: tileH } = getDatasetTileSize(dataset);
  const levelScale = Math.pow(2, dataset.maxZoom - coord.z);
  const spanX = tileW * levelScale;
  const spanY = tileH * levelScale;
  const origin = getDatasetOrigin(dataset);

  const minX = gridOrigin.x + coord.x * spanX;
  const maxX = minX + spanX;

  if (origin === 'bottom-left') {
    const maxY = gridOrigin.y - coord.y * spanY;
    return {
      minX,
      minY: maxY - spanY,
      maxX,
      maxY,
    };
  }

  const minY = gridOrigin.y + coord.y * spanY;
  return {
    minX,
    minY,
    maxX,
    maxY: minY + spanY,
  };
}
