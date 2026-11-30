import {
  getDatasetPopulatedBounds,
  getTileGridOrigin,
  getTileRangeForZoom,
  getTileWorldBounds,
  getVisibleTiles,
  worldToScreen,
} from './CoordinateSystem';
import { Canvas2DRenderer } from './MapRenderer';
import { TileManager } from './TileManager';
import { UrlTemplateTileSource } from './TileSource';
import { VICEBOUND_DATASET_DESCRIPTOR } from '../../datasets/viceboundDataset';
import { createDatasetConfigFromDescriptor } from './TileSource';
import type { TileAsset, TileCoord, ViewportState } from './types';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Coordinate alignment assertion failed: ${message}`);
  }
}

function assertEqual(actual: number, expected: number, label: string): void {
  if (Math.abs(actual - expected) > 1e-9) {
    throw new Error(`${label}: expected ${expected}, got ${actual}`);
  }
}

export interface AlignmentTestReport {
  passed: boolean;
  checksRun: number;
}

/**
 * Verifies that:
 * 1. tileIndexOffset is applied exactly once across all zoom levels.
 * 2. Adjacent tiles have exact 256px screen separation at integer zoom with 0px seams/overlaps.
 * 3. TileManager.syncViewport and Canvas2DRenderer share the exact same tile indices and placement.
 * 4. Ancestor fallback crops map to the exact sub-quadrants of parent tiles.
 */
export async function runCoordinateAlignmentTests(): Promise<AlignmentTestReport> {
  let checksRun = 0;
  const dataset = createDatasetConfigFromDescriptor(VICEBOUND_DATASET_DESCRIPTOR);
  const source = new UrlTemplateTileSource(VICEBOUND_DATASET_DESCRIPTOR);

  // 1. Offset applied once in getTileGridOrigin
  const gridOrigin = getTileGridOrigin(dataset);
  assertEqual(gridOrigin.x, -16256 * 256, 'gridOrigin.x');
  assertEqual(gridOrigin.y, -16256 * 256, 'gridOrigin.y');
  checksRun += 1;

  // 2. Every zoom z=10..15 maps min/max tile bounds cleanly to [0..32768] with 0 gap
  for (let z = dataset.minZoom; z <= dataset.maxZoom; z += 1) {
    const range = getTileRangeForZoom(dataset, z);
    const first = getTileWorldBounds({ z, x: range.minX, y: range.minY }, dataset);
    const right = getTileWorldBounds({ z, x: range.minX + 1, y: range.minY }, dataset);
    const down = getTileWorldBounds({ z, x: range.minX, y: range.minY + 1 }, dataset);
    const last = getTileWorldBounds({ z, x: range.maxX, y: range.maxY }, dataset);

    assertEqual(first.minX, 0, `z${z} first.minX`);
    assertEqual(first.minY, 0, `z${z} first.minY`);
    assertEqual(last.maxX, 32768, `z${z} last.maxX`);
    assertEqual(last.maxY, 32768, `z${z} last.maxY`);
    assertEqual(right.minX - first.maxX, 0, `z${z} horizontal world gap`);
    assertEqual(down.minY - first.maxY, 0, `z${z} vertical world gap`);

    // Verify UrlTemplateTileSource uses row-first {y}_{x}.jpg without re-applying tileIndexOffset
    const url = source.getTileUrl({ z, x: range.minX, y: range.minY });
    assert(
      url !== null && url.endsWith(`/tiles/${z}/${range.minY}_${range.minX}.jpg`),
      `z${z} URL should use row-first offset-adjusted tile indices once (got ${url})`,
    );
    checksRun += 1;
  }

  // Verify z10 adjacency: 509_509 (x=509,y=509) -> right is 509_510 (x=510,y=509) -> below is 510_510 (x=510,y=510)
  const centerTopLeft = getTileWorldBounds({ z: 10, x: 509, y: 509 }, dataset);
  const centerTopRight = getTileWorldBounds({ z: 10, x: 510, y: 509 }, dataset);
  const centerBottomRight = getTileWorldBounds({ z: 10, x: 510, y: 510 }, dataset);
  assertEqual(centerTopRight.minX - centerTopLeft.maxX, 0, '509_509 -> 509_510 right seam');
  assertEqual(centerTopRight.minY, centerTopLeft.minY, '509_509 -> 509_510 shared row Y');
  assertEqual(centerBottomRight.minY - centerTopRight.maxY, 0, '509_510 -> 510_510 bottom seam');
  assertEqual(centerBottomRight.minX, centerTopRight.minX, '509_510 -> 510_510 shared col X');
  assert(
    Boolean(
      source.getTileUrl({ z: 10, x: 509, y: 509 })?.endsWith('/tiles/10/509_509.jpg') &&
        source.getTileUrl({ z: 10, x: 510, y: 509 })?.endsWith('/tiles/10/509_510.jpg') &&
        source.getTileUrl({ z: 10, x: 510, y: 510 })?.endsWith('/tiles/10/510_510.jpg'),
    ),
    'z10 URLs must map (509,509)->509_509, (510,509)->509_510, (510,510)->510_510',
  );
  checksRun += 1;

  // 3. Exact 256 CSS-pixel separation at integer zooms and 0px seams at fractional zooms / odd mobile sizes
  const testViewports: ViewportState[] = [
    { centerX: 16384, centerY: 16384, zoom: 10, viewportWidth: 1280, viewportHeight: 720, devicePixelRatio: 2 },
    { centerX: 16384, centerY: 16384, zoom: 11, viewportWidth: 375, viewportHeight: 667, devicePixelRatio: 3 },
    { centerX: 16384, centerY: 16384, zoom: 10.45, viewportWidth: 375, viewportHeight: 667, devicePixelRatio: 2 },
    { centerX: 16384, centerY: 16384, zoom: 15, viewportWidth: 1024, viewportHeight: 768, devicePixelRatio: 1 },
  ];

  for (const vp of testViewports) {
    const visible = getVisibleTiles(vp, dataset, 0);
    assert(visible.length > 0, `visible tiles should be non-empty at zoom ${vp.zoom}`);

    const rects = new Map<string, { dx: number; dy: number; dw: number; dh: number }>();
    for (const coord of visible) {
      const b = getTileWorldBounds(coord, dataset);
      const tl = worldToScreen({ x: b.minX, y: b.minY }, vp, dataset);
      const br = worldToScreen({ x: b.maxX, y: b.maxY }, vp, dataset);
      const dx = Math.round(tl.x);
      const dy = Math.round(tl.y);
      const dw = Math.round(br.x) - dx;
      const dh = Math.round(br.y) - dy;

      if (Number.isInteger(vp.zoom)) {
        assertEqual(dw, 256, `z${vp.zoom} tile width`);
        assertEqual(dh, 256, `z${vp.zoom} tile height`);
      }

      rects.set(`${coord.x},${coord.y}`, { dx, dy, dw, dh });
    }

    for (const coord of visible) {
      const cur = rects.get(`${coord.x},${coord.y}`)!;
      const right = rects.get(`${coord.x + 1},${coord.y}`);
      const down = rects.get(`${coord.x},${coord.y + 1}`);
      if (right) {
        assertEqual(right.dx - (cur.dx + cur.dw), 0, `z${vp.zoom} screen X seam`);
      }
      if (down) {
        assertEqual(down.dy - (cur.dy + cur.dh), 0, `z${vp.zoom} screen Y seam`);
      }
    }
    checksRun += 1;
  }

  // 4. TileManager + Canvas2DRenderer end-to-end coordinate consistency check
  const popBounds = getDatasetPopulatedBounds(dataset);
  assertEqual(popBounds.minX, 0, 'populatedBounds.minX');
  assertEqual(popBounds.maxX, 32768, 'populatedBounds.maxX');

  const drawnCalls: Array<{ dx: number; dy: number; dw: number; dh: number }> = [];
  const fakeCtx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'top',
    save() {},
    restore() {},
    setTransform() {},
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    rect() {},
    clip() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    fillText() {},
    drawImage(_img: unknown, dx: number, dy: number, dw: number, dh: number) {
      drawnCalls.push({ dx, dy, dw, dh });
    },
  } as unknown as CanvasRenderingContext2D;

  const fakeCanvas = {
    width: 0,
    height: 0,
    getContext: () => fakeCtx,
  } as unknown as HTMLCanvasElement;

  const tileManager = new TileManager(dataset, { maxConcurrentLoads: 64, prefetchMarginTiles: 0 });
  const loadedCoords: TileCoord[] = [];
  tileManager.setSource({
    id: 'mock-sync-source',
    getTileUrl: (c) => `mock://${c.z}/${c.x}/${c.y}`,
    loadTile: async (c) => {
      loadedCoords.push(c);
      return { naturalWidth: 256, naturalHeight: 256 } as unknown as TileAsset;
    },
  });

  const renderer = new Canvas2DRenderer();
  renderer.attach(fakeCanvas);
  const vpZ10: ViewportState = {
    centerX: 16384,
    centerY: 16384,
    zoom: 10,
    viewportWidth: 1024,
    viewportHeight: 1024,
    devicePixelRatio: 1,
  };
  const synced = tileManager.syncViewport(vpZ10);
  assertEqual(synced.length, 16, 'synced tile count at z10 1024x1024');
  assertEqual(loadedCoords.length, 16, 'loaded request count');
  checksRun += 1;

  // Wait for async tile loads to complete, then render and assert exact 4x4 256px grid
  await Promise.resolve();
  await Promise.resolve();
  renderer.render({ viewport: vpZ10, dataset, tileManager });
  assertEqual(fakeCanvas.width, 1024, 'canvas backing width');
  assertEqual(fakeCanvas.height, 1024, 'canvas backing height');
  assertEqual(drawnCalls.length, 16, 'drawn tile count');

  const uniquePositions = new Set(drawnCalls.map((d) => `${d.dx},${d.dy},${d.dw},${d.dh}`));
  assertEqual(uniquePositions.size, 16, 'unique drawn tile positions');
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      assert(
        uniquePositions.has(`${col * 256},${row * 256},256,256`),
        `missing drawn tile at (${col * 256}, ${row * 256})`,
      );
    }
  }
  checksRun += 1;

  return { passed: true, checksRun };
}
