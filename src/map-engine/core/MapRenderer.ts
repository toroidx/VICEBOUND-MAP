import {
  getDatasetOrigin,
  getDatasetPopulatedBounds,
  getTileWorldBounds,
  getZoomScale,
  worldToScreen,
} from './CoordinateSystem';
import type { TileManager } from './TileManager';
import type {
  MapDatasetConfig,
  TileAsset,
  TileCoord,
  ViewportState,
} from './types';

export interface RenderFrame {
  viewport: ViewportState;
  dataset: MapDatasetConfig;
  tileManager: TileManager;
}

export interface IMapRenderer {
  attach(canvas: HTMLCanvasElement): void;
  detach(): void;
  render(frame: RenderFrame): void;
}

interface AncestorCrop {
  asset: TileAsset;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

function getAssetSize(asset: TileAsset): { width: number; height: number } {
  if ('naturalWidth' in asset) {
    return { width: asset.naturalWidth, height: asset.naturalHeight };
  }
  return { width: asset.width, height: asset.height };
}

function findCachedAncestorCrop(
  coord: TileCoord,
  tileManager: TileManager,
  dataset: MapDatasetConfig,
): AncestorCrop | null {
  const origin = getDatasetOrigin(dataset);

  for (let az = coord.z - 1; az >= dataset.minZoom; az -= 1) {
    const factor = Math.pow(2, coord.z - az);
    const ax = Math.floor(coord.x / factor);
    const ay = Math.floor(coord.y / factor);
    const ancestor = tileManager.peekTile({ z: az, x: ax, y: ay });

    if (ancestor && ancestor.status === 'loaded' && ancestor.asset) {
      const { width, height } = getAssetSize(ancestor.asset);
      if (width <= 0 || height <= 0) continue;

      const subX = coord.x - ax * factor;
      const rawSubY = coord.y - ay * factor;
      const subY = origin === 'bottom-left' ? factor - 1 - rawSubY : rawSubY;

      const sw = width / factor;
      const sh = height / factor;
      return {
        asset: ancestor.asset,
        sx: subX * sw,
        sy: subY * sh,
        sw,
        sh,
      };
    }
  }

  return null;
}

/**
 * Canvas 2D tile renderer.
 * Draws loaded tiles from TileManager with pixel-snapped edges, world-bounds
 * clipping, cached ancestor fallback during zoom/pan, and resilient missing-tile
 * handling. Falls back to a reference grid when no TileSource is mounted.
 */
export class Canvas2DRenderer implements IMapRenderer {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  public attach(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
  }

  public detach(): void {
    this.canvas = null;
    this.ctx = null;
  }

  public render(frame: RenderFrame): void {
    const canvas = this.canvas;
    const ctx = this.ctx;
    if (!canvas || !ctx) return;

    const { viewport, dataset, tileManager } = frame;
    const width = viewport.viewportWidth;
    const height = viewport.viewportHeight;
    const dpr = viewport.devicePixelRatio;

    if (width <= 0 || height <= 0) return;

    const targetPixelWidth = Math.round(width * dpr);
    const targetPixelHeight = Math.round(height * dpr);

    if (canvas.width !== targetPixelWidth || canvas.height !== targetPixelHeight) {
      canvas.width = targetPixelWidth;
      canvas.height = targetPixelHeight;
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Base dark canvas
    ctx.fillStyle = '#090A0D';
    ctx.fillRect(0, 0, width, height);

    const visibleTiles = tileManager.syncViewport(viewport);
    const worldBounds = getDatasetPopulatedBounds(dataset);
    const worldOrigin = worldToScreen(
      { x: worldBounds.minX, y: worldBounds.minY },
      viewport,
      dataset,
    );
    const worldExtent = worldToScreen(
      { x: worldBounds.maxX, y: worldBounds.maxY },
      viewport,
      dataset,
    );

    if (tileManager.hasSource()) {
      const clipX = Math.max(0, Math.round(worldOrigin.x));
      const clipY = Math.max(0, Math.round(worldOrigin.y));
      const clipRight = Math.min(width, Math.round(worldExtent.x));
      const clipBottom = Math.min(height, Math.round(worldExtent.y));
      const clipW = clipRight - clipX;
      const clipH = clipBottom - clipY;

      if (clipW > 0 && clipH > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(clipX, clipY, clipW, clipH);
        ctx.clip();

        for (const coord of visibleTiles) {
          const bounds = getTileWorldBounds(coord, dataset);
          const topLeft = worldToScreen(
            { x: bounds.minX, y: bounds.minY },
            viewport,
            dataset,
          );
          const bottomRight = worldToScreen(
            { x: bounds.maxX, y: bounds.maxY },
            viewport,
            dataset,
          );

          // Snap adjacent tile edges to shared integer CSS pixels to prevent seams
          const dx = Math.round(topLeft.x);
          const dy = Math.round(topLeft.y);
          const dw = Math.round(bottomRight.x) - dx;
          const dh = Math.round(bottomRight.y) - dy;

          if (dw <= 0 || dh <= 0) continue;

          const entry = tileManager.getTile(coord);

          if (entry && entry.status === 'loaded' && entry.asset) {
            ctx.drawImage(entry.asset, dx, dy, dw, dh);
            continue;
          }

          if (entry && entry.status === 'empty') {
            continue;
          }

          if (entry && entry.status === 'error') {
            this.drawMissingTilePlaceholder(ctx, coord, dx, dy, dw, dh);
            continue;
          }

          // Pending / not yet loaded: render cached ancestor crop if available
          const ancestorCrop = findCachedAncestorCrop(coord, tileManager, dataset);
          if (ancestorCrop) {
            ctx.drawImage(
              ancestorCrop.asset,
              ancestorCrop.sx,
              ancestorCrop.sy,
              ancestorCrop.sw,
              ancestorCrop.sh,
              dx,
              dy,
              dw,
              dh,
            );
          } else {
            this.drawLoadingTilePlaceholder(ctx, dx, dy, dw, dh);
          }
        }

        ctx.restore();
      }
    } else {
      this.drawReferencePlane(ctx, viewport, dataset);
    }

    // Crisp world bounds frame
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.strokeRect(
      Math.round(worldOrigin.x) + 0.5,
      Math.round(worldOrigin.y) + 0.5,
      Math.round(worldExtent.x - worldOrigin.x),
      Math.round(worldExtent.y - worldOrigin.y),
    );

    ctx.restore();
  }

  private drawLoadingTilePlaceholder(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    ctx.fillStyle = '#0D0F14';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1));
  }

  private drawMissingTilePlaceholder(
    ctx: CanvasRenderingContext2D,
    coord: TileCoord,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    ctx.fillStyle = '#151013';
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = 'rgba(229, 72, 77, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1));

    if (w >= 48 && h >= 48) {
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(229, 72, 77, 0.2)';
      ctx.moveTo(x + 8, y + 8);
      ctx.lineTo(x + w - 8, y + h - 8);
      ctx.moveTo(x + w - 8, y + 8);
      ctx.lineTo(x + 8, y + h - 8);
      ctx.stroke();
    }

    if (w >= 96 && h >= 64) {
      ctx.fillStyle = 'rgba(243, 244, 246, 0.65)';
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`MISSING ${coord.z}/${coord.x}/${coord.y}`, x + w / 2, y + h / 2);
    }
  }

  private drawReferencePlane(
    ctx: CanvasRenderingContext2D,
    viewport: ViewportState,
    dataset: MapDatasetConfig,
  ): void {
    const scale = getZoomScale(viewport.zoom, dataset);
    const worldBounds = getDatasetPopulatedBounds(dataset);
    const origin = worldToScreen(
      { x: worldBounds.minX, y: worldBounds.minY },
      viewport,
      dataset,
    );
    const extent = worldToScreen(
      { x: worldBounds.maxX, y: worldBounds.maxY },
      viewport,
      dataset,
    );

    const stepWorld =
      dataset.tileSize * Math.pow(2, Math.max(0, dataset.maxZoom - Math.round(viewport.zoom)));
    const stepPx = stepWorld * scale;

    if (stepPx >= 24) {
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
      ctx.lineWidth = 1;

      const startX = Math.max(0, Math.floor((0 - origin.x) / stepPx));
      const endX = Math.ceil((Math.min(viewport.viewportWidth, extent.x) - origin.x) / stepPx);
      const minY = Math.max(0, origin.y);
      const maxY = Math.min(viewport.viewportHeight, extent.y);

      for (let i = startX; i <= endX; i += 1) {
        const x = Math.round(origin.x + i * stepPx) + 0.5;
        if (x >= origin.x && x <= extent.x) {
          ctx.moveTo(x, minY);
          ctx.lineTo(x, maxY);
        }
      }

      const startY = Math.max(0, Math.floor((0 - origin.y) / stepPx));
      const endY = Math.ceil((Math.min(viewport.viewportHeight, extent.y) - origin.y) / stepPx);
      const minX = Math.max(0, origin.x);
      const maxX = Math.min(viewport.viewportWidth, extent.x);

      for (let j = startY; j <= endY; j += 1) {
        const y = Math.round(origin.y + j * stepPx) + 0.5;
        if (y >= origin.y && y <= extent.y) {
          ctx.moveTo(minX, y);
          ctx.lineTo(maxX, y);
        }
      }

      ctx.stroke();
    }
  }
}
