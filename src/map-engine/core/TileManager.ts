import {
  getTileRangeForZoom,
  getVisibleTiles,
  makeTileKey,
} from './CoordinateSystem';
import type {
  MapDatasetConfig,
  TileAsset,
  TileCacheBudget,
  TileCacheStats,
  TileCoord,
  TileEntry,
  TileKey,
  TileSource,
  ViewportState,
} from './types';

const DEFAULT_BUDGET: TileCacheBudget = {
  maxEntries: 96,
  maxBytes: 64 * 1024 * 1024, // 64 MiB default budget for mobile GPU safety
  maxConcurrentLoads: 6,
  prefetchMarginTiles: 1,
};

function releaseTileAsset(asset: TileAsset | undefined): void {
  if (!asset) return;
  if (typeof ImageBitmap !== 'undefined' && asset instanceof ImageBitmap) {
    asset.close();
  }
}

function getAssetDimensions(asset: TileAsset | undefined): {
  width: number;
  height: number;
} {
  if (!asset) return { width: 0, height: 0 };
  if ('naturalWidth' in asset) {
    return { width: asset.naturalWidth, height: asset.naturalHeight };
  }
  return { width: asset.width, height: asset.height };
}

function isValidTileAsset(asset: TileAsset | undefined): boolean {
  const { width, height } = getAssetDimensions(asset);
  return width > 0 && height > 0;
}

function estimateAssetBytes(asset: TileAsset | undefined, fallbackTileSize: number): number {
  if (!asset) return 0;
  const { width, height } = getAssetDimensions(asset);
  const w = width > 0 ? width : fallbackTileSize;
  const h = height > 0 ? height : fallbackTileSize;
  return Math.max(1, w * h * 4);
}

async function defaultFetchTile(url: string, signal: AbortSignal): Promise<TileAsset> {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Tile request failed with status ${response.status}`);
  }

  const blob = await response.blob();
  if (blob.size === 0) {
    throw new Error('Tile image payload is empty');
  }

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      if (!isValidTileAsset(bitmap)) {
        bitmap.close();
        throw new Error('Decoded tile bitmap has zero dimensions');
      }
      return bitmap;
    } catch {
      // Fallback to HTMLImageElement for formats createImageBitmap may reject (e.g. SVG)
    }
  }

  return new Promise<HTMLImageElement>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }

    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();

    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
      signal.removeEventListener('abort', onAbort);
    };

    const onAbort = () => {
      cleanup();
      img.src = '';
      reject(new DOMException('Aborted', 'AbortError'));
    };

    signal.addEventListener('abort', onAbort, { once: true });

    img.onload = () => {
      cleanup();
      if (!isValidTileAsset(img)) {
        reject(new Error('Decoded tile image has zero dimensions'));
        return;
      }
      resolve(img);
    };

    img.onerror = () => {
      cleanup();
      reject(new Error('Failed to decode tile image'));
    };

    img.src = objectUrl;
  });
}

/**
 * Memory-bounded LRU tile cache and abortable viewport loader.
 * Never loads or retains an entire dataset simultaneously.
 */
export class TileManager {
  private readonly cache = new Map<TileKey, TileEntry>();
  private readonly inFlight = new Map<TileKey, AbortController>();
  private readonly listeners = new Set<() => void>();
  private dataset: MapDatasetConfig;
  private budget: TileCacheBudget;
  private source: TileSource | null = null;
  private estimatedBytes = 0;
  private newestKey: TileKey | null = null;

  constructor(dataset: MapDatasetConfig, budget?: Partial<TileCacheBudget>) {
    this.dataset = dataset;
    this.budget = { ...DEFAULT_BUDGET, ...budget };
  }

  public setDataset(dataset: MapDatasetConfig): void {
    if (this.dataset.id === dataset.id) {
      this.dataset = dataset;
      return;
    }
    this.dataset = dataset;
    this.clear();
  }

  public setSource(source: TileSource | null): void {
    if (this.source?.id === source?.id && this.source === source) {
      return;
    }
    this.source = source;
    this.clear();
  }

  public hasSource(): boolean {
    return this.source !== null;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getStats(): TileCacheStats {
    let loadedCount = 0;
    let failedCount = 0;
    for (const entry of this.cache.values()) {
      if (entry.status === 'loaded') {
        loadedCount += 1;
      } else if (entry.status === 'error') {
        failedCount += 1;
      }
    }
    return {
      cachedCount: this.cache.size,
      loadedCount,
      failedCount,
      maxEntries: this.budget.maxEntries,
      estimatedBytes: this.estimatedBytes,
      maxBytes: this.budget.maxBytes,
      inFlightCount: this.inFlight.size,
    };
  }

  /**
   * Reads a tile without promoting it in LRU order (used for fallback checks).
   */
  public peekTile(coord: TileCoord): TileEntry | undefined {
    return this.cache.get(makeTileKey(coord));
  }

  public getTile(coord: TileCoord): TileEntry | undefined {
    const key = makeTileKey(coord);
    const entry = this.cache.get(key);
    if (!entry) return undefined;

    entry.lastUsedAt = performance.now();
    if (this.newestKey !== key) {
      this.cache.delete(key);
      this.cache.set(key, entry);
      this.newestKey = key;
    }
    return entry;
  }

  /**
   * Synchronizes active tile requests with the current viewport frustum.
   * Aborts out-of-view network requests and enforces LRU memory bounds.
   */
  public syncViewport(viewport: ViewportState): TileCoord[] {
    const visible = getVisibleTiles(viewport, this.dataset, 0);
    if (!this.source) {
      return visible;
    }

    const activeCoords = getVisibleTiles(
      viewport,
      this.dataset,
      this.budget.prefetchMarginTiles,
    );
    const activeKeys = new Set(activeCoords.map(makeTileKey));

    // Abort in-flight requests that have scrolled outside the prefetch window
    for (const [key, controller] of this.inFlight.entries()) {
      if (!activeKeys.has(key)) {
        controller.abort();
        this.inFlight.delete(key);
      }
    }

    // Queue missing tiles up to the concurrency limit
    for (const coord of activeCoords) {
      const key = makeTileKey(coord);
      const cached = this.cache.get(key);
      if (cached) {
        this.getTile(coord);
        continue;
      }
      if (this.inFlight.has(key)) {
        continue;
      }
      if (this.inFlight.size >= this.budget.maxConcurrentLoads) {
        break;
      }
      this.requestTile(coord, key);
    }

    return visible;
  }

  private isCoordInBounds(coord: TileCoord): boolean {
    if (coord.z < this.dataset.minZoom || coord.z > this.dataset.maxZoom) {
      return false;
    }
    if (this.source?.isTileInRange) {
      return this.source.isTileInRange(coord);
    }
    const range = getTileRangeForZoom(this.dataset, coord.z);
    return (
      coord.x >= range.minX &&
      coord.x <= range.maxX &&
      coord.y >= range.minY &&
      coord.y <= range.maxY
    );
  }

  private requestTile(coord: TileCoord, key: TileKey): void {
    const source = this.source;
    if (!source) return;

    if (!this.isCoordInBounds(coord)) {
      this.insertEntry({
        key,
        coord,
        status: 'empty',
        byteSize: 0,
        lastUsedAt: performance.now(),
      });
      return;
    }

    const url = source.getTileUrl(coord);
    if (!url && !source.loadTile) {
      this.insertEntry({
        key,
        coord,
        status: 'empty',
        byteSize: 0,
        lastUsedAt: performance.now(),
      });
      return;
    }

    const controller = new AbortController();
    this.inFlight.set(key, controller);

    const loaderPromise = source.loadTile
      ? source.loadTile(coord, controller.signal)
      : defaultFetchTile(url as string, controller.signal);

    loaderPromise
      .then((asset) => {
        if (controller.signal.aborted) {
          releaseTileAsset(asset);
          return;
        }
        if (!isValidTileAsset(asset)) {
          releaseTileAsset(asset);
          throw new Error('Invalid tile image dimensions');
        }
        const byteSize = estimateAssetBytes(asset, this.dataset.tileSize);
        this.insertEntry({
          key,
          coord,
          status: 'loaded',
          asset,
          byteSize,
          lastUsedAt: performance.now(),
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message =
          error instanceof Error ? error.message : 'Tile load failed';
        this.insertEntry({
          key,
          coord,
          status: 'error',
          byteSize: 0,
          lastUsedAt: performance.now(),
          errorMessage: message,
        });
      })
      .finally(() => {
        if (this.inFlight.get(key) === controller) {
          this.inFlight.delete(key);
        }
        this.notify();
      });
  }

  private insertEntry(entry: TileEntry): void {
    const existing = this.cache.get(entry.key);
    if (existing) {
      this.estimatedBytes -= existing.byteSize;
      releaseTileAsset(existing.asset);
      this.cache.delete(entry.key);
    }

    this.cache.set(entry.key, entry);
    this.newestKey = entry.key;
    this.estimatedBytes += entry.byteSize;
    this.evictIfNeeded();
  }

  private evictIfNeeded(): void {
    while (
      this.cache.size > this.budget.maxEntries ||
      this.estimatedBytes > this.budget.maxBytes
    ) {
      const oldestKey = this.cache.keys().next().value as TileKey | undefined;
      if (!oldestKey) break;
      const oldest = this.cache.get(oldestKey);
      if (oldest) {
        this.estimatedBytes = Math.max(0, this.estimatedBytes - oldest.byteSize);
        releaseTileAsset(oldest.asset);
      }
      this.cache.delete(oldestKey);
      if (this.newestKey === oldestKey) {
        this.newestKey = null;
      }
    }
  }

  public clear(): void {
    for (const controller of this.inFlight.values()) {
      controller.abort();
    }
    this.inFlight.clear();

    for (const entry of this.cache.values()) {
      releaseTileAsset(entry.asset);
    }
    this.cache.clear();
    this.estimatedBytes = 0;
    this.newestKey = null;
    this.notify();
  }

  public dispose(): void {
    this.clear();
    this.listeners.clear();
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}
