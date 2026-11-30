export interface Point2D {
  x: number;
  y: number;
}

export interface Size2D {
  width: number;
  height: number;
}

export interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export type TileOriginConvention = 'top-left' | 'bottom-left';

export interface TileCoordBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface MapDatasetConfig {
  id: string;
  worldWidth: number;
  worldHeight: number;
  worldBounds?: BoundingBox;
  populatedBounds?: BoundingBox;
  tileIndexOffset?: Point2D;
  tileSize: number;
  tileHeight?: number;
  minZoom: number;
  maxZoom: number;
  origin?: TileOriginConvention;
  tileRanges?: Partial<Record<number, TileCoordBounds>>;
}

export interface TileSetDescriptor {
  id: string;
  tileWidth: number;
  tileHeight?: number;
  minZoom: number;
  maxZoom: number;
  worldBounds: BoundingBox;
  populatedBounds?: BoundingBox;
  tileIndexOffset?: Point2D;
  origin: TileOriginConvention;
  baseUrl?: string;
  directoryPattern?: string;
  filenamePattern?: string;
  imageFormat?: string;
  tileRanges?: Partial<Record<number, TileCoordBounds>>;
}

export interface ViewportState {
  centerX: number;
  centerY: number;
  zoom: number;
  viewportWidth: number;
  viewportHeight: number;
  devicePixelRatio: number;
}

export interface TileCoord {
  z: number;
  x: number;
  y: number;
}

export type TileKey = `${number}/${number}/${number}`;

export type TileAsset = ImageBitmap | HTMLImageElement;

export type TileStatus = 'pending' | 'loaded' | 'error' | 'empty';

export interface TileEntry {
  key: TileKey;
  coord: TileCoord;
  status: TileStatus;
  asset?: TileAsset;
  byteSize: number;
  lastUsedAt: number;
  errorMessage?: string;
}

export interface TileSource {
  readonly id: string;
  readonly descriptor?: TileSetDescriptor;
  isTileInRange?(coord: TileCoord): boolean;
  getTileUrl(coord: TileCoord): string | null;
  loadTile?: (coord: TileCoord, signal: AbortSignal) => Promise<TileAsset>;
}

export interface TileCacheBudget {
  maxEntries: number;
  maxBytes: number;
  maxConcurrentLoads: number;
  prefetchMarginTiles: number;
}

export interface TileCacheStats {
  cachedCount: number;
  loadedCount: number;
  failedCount: number;
  maxEntries: number;
  estimatedBytes: number;
  maxBytes: number;
  inFlightCount: number;
}

export interface MarkerItem<TMetadata = Record<string, unknown>> {
  id: string;
  x: number;
  y: number;
  category?: string;
  label?: string;
  metadata?: TMetadata;
}

export interface ProjectedMarker<TMetadata = Record<string, unknown>> {
  item: MarkerItem<TMetadata>;
  screenX: number;
  screenY: number;
}

export interface MapEngineConfig {
  dataset: MapDatasetConfig;
  initialZoom?: number;
  initialCenter?: Point2D;
  maxDevicePixelRatio?: number;
  tileBudget?: Partial<TileCacheBudget>;
}
