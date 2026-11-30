import {
  createDatasetConfigFromDescriptor,
  getDescriptorTileRange,
  getTileWorldBounds,
  makeTileKey,
  type TileAsset,
  type TileCoord,
  type TileKey,
  type TileSetDescriptor,
  type TileSource,
} from '../map-engine';

const ZOOM_FILL_COLORS: readonly string[] = [
  '#0F131A',
  '#111722',
  '#131B28',
  '#152030',
];

const ZOOM_ACCENT_COLORS: readonly string[] = [
  '#64748B',
  '#38BDF8',
  '#F59E0B',
  '#E5484D',
];

export interface SyntheticTileSourceOptions {
  /** Tile keys ('z/x/y') that simulate HTTP 404 / missing tile responses. */
  missingTiles?: readonly TileKey[];
  /** Tile keys ('z/x/y') that simulate corrupt / invalid image payloads. */
  invalidTiles?: readonly TileKey[];
  /** Optional artificial delay (ms) to observe async loading & ancestor fallback. */
  simulatedLatencyMs?: number;
}

/**
 * Small, independent synthetic test tileset for verifying:
 * - Tile coordinate ordering & X/Y positioning
 * - Zoom pyramid transitions (z=0..3, 2048x2048 world space)
 * - Adjacent tile boundaries & seam alignment
 * - Missing / invalid tile resilience
 */
export class SyntheticTileSource implements TileSource {
  public readonly id: string;
  public readonly descriptor: TileSetDescriptor;

  private readonly missingTiles: Set<TileKey>;
  private readonly invalidTiles: Set<TileKey>;
  private readonly simulatedLatencyMs: number;

  constructor(options: SyntheticTileSourceOptions = {}) {
    this.descriptor = {
      id: 'vicebound-synthetic-tileset',
      tileWidth: 256,
      tileHeight: 256,
      minZoom: 0,
      maxZoom: 3,
      worldBounds: {
        minX: 0,
        minY: 0,
        maxX: 2048,
        maxY: 2048,
      },
      origin: 'top-left',
      directoryPattern: 'synthetic/{z}/{x}',
      filenamePattern: '{y}.{ext}',
      imageFormat: 'png',
    };

    this.id = this.descriptor.id;
    this.missingTiles = new Set(options.missingTiles ?? ['2/2/1', '3/5/3']);
    this.invalidTiles = new Set(options.invalidTiles ?? ['3/1/6']);
    this.simulatedLatencyMs = options.simulatedLatencyMs ?? 35;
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
    return `synthetic://${coord.z}/${coord.x}/${coord.y}.${this.descriptor.imageFormat}`;
  }

  public async loadTile(coord: TileCoord, signal: AbortSignal): Promise<TileAsset> {
    if (signal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    if (this.simulatedLatencyMs > 0) {
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => {
          signal.removeEventListener('abort', onAbort);
          resolve();
        }, this.simulatedLatencyMs);

        const onAbort = () => {
          window.clearTimeout(timer);
          reject(new DOMException('Aborted', 'AbortError'));
        };

        signal.addEventListener('abort', onAbort, { once: true });
      });
    }

    if (signal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const key = makeTileKey(coord);

    if (this.missingTiles.has(key)) {
      throw new Error(`Synthetic 404: missing tile ${key}`);
    }

    if (this.invalidTiles.has(key)) {
      const corruptBlob = new Blob(['not-a-valid-png'], { type: 'image/png' });
      return createImageBitmap(corruptBlob);
    }

    const blob = await this.renderSyntheticTileBlob(coord);
    if (signal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    if (typeof createImageBitmap === 'function') {
      return createImageBitmap(blob);
    }

    return new Promise<HTMLImageElement>((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error(`Failed to decode synthetic tile ${key}`));
      };
      img.src = url;
    });
  }

  private async renderSyntheticTileBlob(coord: TileCoord): Promise<Blob> {
    const size = this.descriptor.tileWidth;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D context for synthetic tile');
    }

    const fill = ZOOM_FILL_COLORS[coord.z % ZOOM_FILL_COLORS.length];
    const accent = ZOOM_ACCENT_COLORS[coord.z % ZOOM_ACCENT_COLORS.length];

    // Checkerboard subtle contrast so adjacent tiles are always distinguishable
    const isAltCell = (coord.x + coord.y) % 2 === 1;
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, size, size);

    if (isAltCell) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
      ctx.fillRect(0, 0, size, size);
    }

    // Internal quadrant grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(size / 2 + 0.5, 0);
    ctx.lineTo(size / 2 + 0.5, size);
    ctx.moveTo(0, size / 2 + 0.5);
    ctx.lineTo(size, size / 2 + 0.5);
    ctx.stroke();

    // Outer tile boundary
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.48;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, size - 2, size - 2);
    ctx.globalAlpha = 1;

    // Corner orientation markers (top-left notch + axis indicators)
    ctx.fillStyle = accent;
    ctx.fillRect(4, 4, 14, 3);
    ctx.fillRect(4, 4, 3, 14);

    // Coordinate label
    const key = makeTileKey(coord);
    ctx.fillStyle = '#F3F4F6';
    ctx.font = '600 20px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(key, size / 2, size / 2 - 12);

    // World origin coordinate sub-label
    const tileBounds = getTileWorldBounds(
      coord,
      createDatasetConfigFromDescriptor(this.descriptor),
    );
    const worldX = tileBounds.minX;
    const worldY = tileBounds.minY;

    ctx.fillStyle = '#949AA8';
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.fillText(`W(${worldX}, ${worldY})`, size / 2, size / 2 + 12);

    ctx.fillStyle = accent;
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Z${coord.z} · X${coord.x} · Y${coord.y}`, 12, 12);

    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error(`Failed to encode synthetic tile ${key}`));
          return;
        }
        resolve(blob);
      }, 'image/png');
    });
  }
}
