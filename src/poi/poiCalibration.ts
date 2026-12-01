import {
  getDatasetOrigin,
  getDatasetTileSize,
  getTileGridOrigin,
  type MapDatasetConfig,
  type Point2D,
} from '../map-engine';
import type { PoiCalibrationConfig } from './types';

export const MAX_WEB_MERCATOR_LATITUDE = 85.05112877980659;

/**
 * Independent POI coordinate calibration configuration for the Leonida dataset.
 *
 * Evidence from the active tile pyramid and dataset bounds:
 * - Tile indices span x=[508..511], y=[508..511] at z=10 (and 16256..16383 at z=15),
 *   which correspond to the exact Web Mercator (EPSG:3857) slippy-map sector
 *   lng=[-1.40625..0.0], lat=[0.0..1.40611].
 * - All 4,071 Leonida POI records fall within lat=[0.31209..1.07266],
 *   lng=[-0.95663..-0.42078], mapping to world pixels [10477..22963] x [7772..25496]
 *   inside the 32768x32768 populated Leonida landmass bounds.
 *
 * Any fine-tuning (scale/offset) can be adjusted here without modifying the tile engine.
 */
export const LEONIDA_POI_CALIBRATION: PoiCalibrationConfig = {
  id: 'leonida-web-mercator-v1',
  projection: 'web-mercator-slippy',
  status: 'calibrated',
  statusLabel: 'Calibrated (Web Mercator Slippy)',
  scaleX: 1,
  scaleY: 1,
  offsetX: 0,
  offsetY: 0,
};

/**
 * Projects geographic-style (latitude, longitude) coordinates from the Leonida
 * export into the map engine's world coordinate space for the active tile dataset.
 */
export function latLngToWorldMercator(
  latitude: number,
  longitude: number,
  dataset: MapDatasetConfig,
): Point2D {
  const n = Math.pow(2, dataset.maxZoom);
  const clampedLat = Math.max(
    -MAX_WEB_MERCATOR_LATITUDE,
    Math.min(MAX_WEB_MERCATOR_LATITUDE, latitude),
  );
  const latRad = (clampedLat * Math.PI) / 180;
  const mercatorY = Math.log(Math.tan(Math.PI / 4 + latRad / 2));

  const globalTileX = ((longitude + 180) / 360) * n;
  const globalTileY = ((1 - mercatorY / Math.PI) / 2) * n;

  const gridOrigin = getTileGridOrigin(dataset);
  const { width: tileW, height: tileH } = getDatasetTileSize(dataset);
  const origin = getDatasetOrigin(dataset);

  return {
    x: gridOrigin.x + globalTileX * tileW,
    y:
      origin === 'bottom-left'
        ? gridOrigin.y - globalTileY * tileH
        : gridOrigin.y + globalTileY * tileH,
  };
}

/**
 * Applies the projection and independent calibration transform to map a POI
 * coordinate into world space without mutating the underlying tile engine.
 */
export function calibratePoiCoordinate(
  latitude: number,
  longitude: number,
  dataset: MapDatasetConfig,
  calibration: PoiCalibrationConfig = LEONIDA_POI_CALIBRATION,
): Point2D {
  const projected = latLngToWorldMercator(latitude, longitude, dataset);
  return {
    x: projected.x * calibration.scaleX + calibration.offsetX,
    y: projected.y * calibration.scaleY + calibration.offsetY,
  };
}
