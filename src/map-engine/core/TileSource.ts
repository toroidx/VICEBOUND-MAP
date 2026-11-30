import type {
  MapDatasetConfig,
  TileCoord,
  TileCoordBounds,
  TileSetDescriptor,
  TileSource,
} from './types';

/**
 * Computes default tile coordinate bounds for a given zoom level from a
 * TileSetDescriptor's worldBounds and tile dimensions.
 */
export function getDescriptorTileRange(
  descriptor: TileSetDescriptor,
  z: number,
): TileCoordBounds {
  const explicit = descriptor.tileRanges?.[z];
  if (explicit) {
    return explicit;
  }

  const levelScale = Math.pow(2, descriptor.maxZoom - z);
  const tileHeight = descriptor.tileHeight ?? descriptor.tileWidth;
  const spanX = descriptor.tileWidth * levelScale;
  const spanY = tileHeight * levelScale;
  const worldW = Math.max(0, descriptor.worldBounds.maxX - descriptor.worldBounds.minX);
  const worldH = Math.max(0, descriptor.worldBounds.maxY - descriptor.worldBounds.minY);

  return {
    minX: 0,
    maxX: Math.max(0, Math.ceil(worldW / spanX) - 1),
    minY: 0,
    maxY: Math.max(0, Math.ceil(worldH / spanY) - 1),
  };
}

/**
 * Converts a configurable TileSetDescriptor into a MapDatasetConfig consumed
 * by CoordinateSystem, ViewportController, and TileManager.
 */
export function createDatasetConfigFromDescriptor(
  descriptor: TileSetDescriptor,
): MapDatasetConfig {
  const worldWidth = Math.max(0, descriptor.worldBounds.maxX - descriptor.worldBounds.minX);
  const worldHeight = Math.max(0, descriptor.worldBounds.maxY - descriptor.worldBounds.minY);

  return {
    id: descriptor.id,
    worldWidth,
    worldHeight,
    worldBounds: descriptor.worldBounds,
    tileSize: descriptor.tileWidth,
    tileHeight: descriptor.tileHeight ?? descriptor.tileWidth,
    minZoom: descriptor.minZoom,
    maxZoom: descriptor.maxZoom,
    origin: descriptor.origin,
    tileRanges: descriptor.tileRanges,
  };
}

/**
 * Configurable URL-based TileSource supporting custom directory layouts,
 * filename patterns, image extensions, zoom bounds, tile coordinate ranges,
 * and top-left / bottom-left origin conventions.
 *
 * Supported tokens in directoryPattern & filenamePattern:
 *   {z}    - zoom level
 *   {x}    - tile column
 *   {y}    - tile row (following descriptor.origin)
 *   {tmsY} - flipped row index relative to the zoom level's maxY
 *   {ext}  - imageFormat without leading dot
 */
export class UrlTemplateTileSource implements TileSource {
  public readonly id: string;
  public readonly descriptor: TileSetDescriptor;

  private readonly baseUrl: string;
  private readonly directoryPattern: string;
  private readonly filenamePattern: string;
  private readonly imageFormat: string;

  constructor(descriptor: TileSetDescriptor) {
    this.id = descriptor.id;
    this.descriptor = descriptor;
    this.baseUrl = (descriptor.baseUrl ?? '').replace(/\/+$/, '');
    this.directoryPattern = (descriptor.directoryPattern ?? '{z}/{x}').replace(/^\/+|\/+$/g, '');
    this.filenamePattern = (descriptor.filenamePattern ?? '{y}.{ext}').replace(/^\/+/, '');
    this.imageFormat = (descriptor.imageFormat ?? 'png').replace(/^\./, '');
  }

  public isTileInRange(coord: TileCoord): boolean {
    if (coord.z < this.descriptor.minZoom || coord.z > this.descriptor.maxZoom) {
      return false;
    }
    const range = getDescriptorTileRange(this.descriptor, coord.z);
    return (
      coord.x >= range.minX &&
      coord.x <= range.maxX &&
      coord.y >= range.minY &&
      coord.y <= range.maxY
    );
  }

  public getTileUrl(coord: TileCoord): string | null {
    if (!this.isTileInRange(coord)) {
      return null;
    }

    const range = getDescriptorTileRange(this.descriptor, coord.z);
    const tmsY = range.maxY - coord.y + range.minY;

    const replaceTokens = (template: string): string =>
      template
        .replace(/\{z\}/g, String(coord.z))
        .replace(/\{x\}/g, String(coord.x))
        .replace(/\{y\}/g, String(coord.y))
        .replace(/\{tmsY\}/g, String(tmsY))
        .replace(/\{ext\}/g, this.imageFormat);

    const dir = replaceTokens(this.directoryPattern);
    const file = replaceTokens(this.filenamePattern);

    const segments = [this.baseUrl, dir, file].filter((segment) => segment.length > 0);
    return segments.join('/');
  }
}
