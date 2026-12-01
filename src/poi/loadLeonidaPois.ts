import {
  getDatasetPopulatedBounds,
  type MapDatasetConfig,
} from '../map-engine';
import { getPoiCategory } from './categoryRegistry';
import { getRegionTitle } from './regionLookup';
import {
  LEONIDA_POI_CALIBRATION,
  MAX_WEB_MERCATOR_LATITUDE,
  calibratePoiCoordinate,
} from './poiCalibration';
import type {
  PoiCalibrationConfig,
  PoiCategoryCountEntry,
  PoiCategoryDefinition,
  PoiDatasetResult,
  PoiMarker,
  RawLeonidaDataset,
  RawLeonidaMarker,
} from './types';

export const LEONIDA_POI_ASSET_URL =
  '/assets/aistudio/mapgenie-leonida-export_1009643c.json';

export function parseNumericCoordinate(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.length === 0) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function isValidGeographicCoordinate(
  latitude: number,
  longitude: number,
): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -MAX_WEB_MERCATOR_LATITUDE &&
    latitude <= MAX_WEB_MERCATOR_LATITUDE &&
    longitude >= -180 &&
    longitude <= 180
  );
}

function parseOptionalInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  return null;
}

/**
 * Parses and calibrates raw Leonida POI records into normalized MarkerItems while
 * preserving the original source record in `metadata.raw` and attaching decoded
 * category metadata via `categoryRegistry`.
 */
export function parseLeonidaDataset(
  rawDataset: RawLeonidaDataset,
  datasetConfig: MapDatasetConfig,
  calibration: PoiCalibrationConfig = LEONIDA_POI_CALIBRATION,
): PoiDatasetResult {
  const rawMarkers: RawLeonidaMarker[] = Array.isArray(rawDataset.markers)
    ? rawDataset.markers
    : [];

  const seenIds = new Set<string>();
  const markers: PoiMarker[] = [];
  const populatedBounds = getDatasetPopulatedBounds(datasetConfig);
  const categoryCountMap = new Map<
    number,
    { category: PoiCategoryDefinition; count: number }
  >();

  let invalidCoordinates = 0;
  let duplicateIds = 0;
  let inWorldBounds = 0;
  let outOfWorldBounds = 0;

  for (let i = 0; i < rawMarkers.length; i += 1) {
    const raw = rawMarkers[i];
    if (!raw || typeof raw !== 'object') {
      invalidCoordinates += 1;
      continue;
    }

    const hasValidId =
      (typeof raw.id === 'number' && Number.isFinite(raw.id)) ||
      (typeof raw.id === 'string' && raw.id.trim().length > 0);
    if (!hasValidId) {
      invalidCoordinates += 1;
      continue;
    }

    const id = String(raw.id);
    if (seenIds.has(id)) {
      duplicateIds += 1;
      continue;
    }

    const latitude = parseNumericCoordinate(raw.latitude);
    const longitude = parseNumericCoordinate(raw.longitude);
    if (
      latitude === null ||
      longitude === null ||
      !isValidGeographicCoordinate(latitude, longitude)
    ) {
      invalidCoordinates += 1;
      continue;
    }

    seenIds.add(id);

    const worldPos = calibratePoiCoordinate(
      latitude,
      longitude,
      datasetConfig,
      calibration,
    );

    if (!Number.isFinite(worldPos.x) || !Number.isFinite(worldPos.y)) {
      invalidCoordinates += 1;
      continue;
    }

    if (
      worldPos.x >= populatedBounds.minX &&
      worldPos.x <= populatedBounds.maxX &&
      worldPos.y >= populatedBounds.minY &&
      worldPos.y <= populatedBounds.maxY
    ) {
      inWorldBounds += 1;
    } else {
      outOfWorldBounds += 1;
    }

    const categoryId = parseOptionalInt(raw.category_id);
    const categoryInfo = getPoiCategory(categoryId);
    const existingCount = categoryCountMap.get(categoryInfo.categoryId);
    if (existingCount) {
      existingCount.count += 1;
    } else {
      categoryCountMap.set(categoryInfo.categoryId, {
        category: categoryInfo,
        count: 1,
      });
    }

    const title =
      typeof raw.title === 'string' && raw.title.trim().length > 0
        ? raw.title.trim()
        : undefined;

        const regId = parseOptionalInt(raw.region_id);
        const regTitle = getRegionTitle(regId);
        markers.push({
          id,
          x: worldPos.x,
          y: worldPos.y,
          category: categoryInfo.name,
          label: title,
          metadata: {
            raw,
            latitude,
            longitude,
            categoryId,
            category: categoryInfo,
            regionId: regId,
            regionTitle: regTitle,
            mapId: parseOptionalInt(raw.map_id),
          },
        });
  }

  const categoryCounts: PoiCategoryCountEntry[] = Array.from(
    categoryCountMap.values(),
  )
    .map(({ category, count }) => ({
      categoryId: category.categoryId,
      name: category.name,
      group: category.group,
      color: category.color,
      classified: category.classified,
      confidence: category.confidence,
      count,
    }))
    .sort((a, b) => b.count - a.count || a.categoryId - b.categoryId);

  let classifiedCategoryIds = 0;
  let unclassifiedCategoryIds = 0;
  for (const entry of categoryCounts) {
    if (entry.classified) {
      classifiedCategoryIds += 1;
    } else {
      unclassifiedCategoryIds += 1;
    }
  }

  return {
    markers,
    stats: {
      totalRawMarkers: rawMarkers.length,
      validMarkers: markers.length,
      invalidCoordinates,
      duplicateIds,
      inWorldBounds,
      outOfWorldBounds,
      calibrationStatus: calibration.status,
      calibrationLabel: calibration.statusLabel,
      totalCategoryIds: categoryCounts.length,
      classifiedCategoryIds,
      unclassifiedCategoryIds,
      categoryCounts,
    },
    game: typeof rawDataset.game === 'string' ? rawDataset.game : 'unknown',
    map: typeof rawDataset.map === 'string' ? rawDataset.map : 'unknown',
    capturedAt:
      typeof rawDataset.capturedAt === 'string' ? rawDataset.capturedAt : null,
  };
}

/**
 * Fetches the local static Leonida POI export JSON (no external API calls)
 * and builds calibrated MarkerItems for the active map dataset.
 */
export async function loadLeonidaPois(
  datasetConfig: MapDatasetConfig,
  options?: {
    signal?: AbortSignal;
    url?: string;
    calibration?: PoiCalibrationConfig;
  },
): Promise<PoiDatasetResult> {
  const url = options?.url ?? LEONIDA_POI_ASSET_URL;
  const response = await fetch(url, { signal: options?.signal });
  if (!response.ok) {
    throw new Error(
      `Failed to load local Leonida POI dataset (${response.status} ${response.statusText})`,
    );
  }

  const rawDataset = (await response.json()) as RawLeonidaDataset;
  return parseLeonidaDataset(
    rawDataset,
    datasetConfig,
    options?.calibration ?? LEONIDA_POI_CALIBRATION,
  );
}
