import {
  DatasetAdapter,
  type TileSetDescriptor,
} from '../map-engine';

export const VICEBOUND_GITHUB_RAW_BASE_URL =
  'https://raw.githubusercontent.com/toroidx/VICEBOUND-MAP/tiles-upload';

/**
 * Real VICEBOUND tiled map dataset descriptor hosted on GitHub branch `tiles-upload`.
 * Tile spans:
 *   z10: 4x4   (508..511)
 *   z11: 8x8   (1016..1023)
 *   z12: 16x16 (2032..2047)
 *   z13: 32x32 (4064..4095)
 *   z14: 64x64 (8128..8191)
 *   z15: 128x128 (16256..16383)
 * Total populated world span at zoom 15 = 128 * 256 = 32768 x 32768 px.
 */
export const VICEBOUND_DATASET_DESCRIPTOR: TileSetDescriptor = {
  id: 'vicebound-tiles-upload',
  tileWidth: 256,
  tileHeight: 256,
  minZoom: 10,
  maxZoom: 15,
  worldBounds: {
    minX: 0,
    minY: 0,
    maxX: 32768,
    maxY: 32768,
  },
  populatedBounds: {
    minX: 0,
    minY: 0,
    maxX: 32768,
    maxY: 32768,
  },
  tileIndexOffset: {
    x: 16256,
    y: 16256,
  },
  origin: 'top-left',
  baseUrl: VICEBOUND_GITHUB_RAW_BASE_URL,
  directoryPattern: 'tiles/{z}',
  filenamePattern: '{y}_{x}.{ext}',
  imageFormat: 'jpg',
  tileRanges: {
    10: { minX: 508, maxX: 511, minY: 508, maxY: 511 },
    11: { minX: 1016, maxX: 1023, minY: 1016, maxY: 1023 },
    12: { minX: 2032, maxX: 2047, minY: 2032, maxY: 2047 },
    13: { minX: 4064, maxX: 4095, minY: 4064, maxY: 4095 },
    14: { minX: 8128, maxX: 8191, minY: 8128, maxY: 8191 },
    15: { minX: 16256, maxX: 16383, minY: 16256, maxY: 16383 },
  },
};

export function createViceboundDatasetAdapter(
  descriptor: TileSetDescriptor = VICEBOUND_DATASET_DESCRIPTOR,
): DatasetAdapter {
  return new DatasetAdapter(descriptor);
}
