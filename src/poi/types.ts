import type { MarkerItem } from '../map-engine';

/**
 * Raw marker structure preserved directly from the local Leonida export JSON.
 */
export interface RawLeonidaMarker {
  id: number | string;
  map_id?: number | null;
  region_id?: number | null;
  category_id?: number | null;
  title?: string | null;
  description?: string | null;
  latitude: number | string | null | undefined;
  longitude: number | string | null | undefined;
  features?: unknown;
  ign_page_id?: number | string | null;
  tags?: unknown[];
  media?: unknown[];
}

export interface RawLeonidaDataset {
  game?: string;
  map?: string;
  capturedAt?: string;
  categories?: unknown[];
  markers?: RawLeonidaMarker[];
  icons?: unknown;
  rawResponses?: unknown;
}

export type PoiCalibrationStatus =
  | 'calibrated'
  | 'needs-verification'
  | 'uncalibrated';

export interface PoiCalibrationConfig {
  id: string;
  projection: 'web-mercator-slippy';
  status: PoiCalibrationStatus;
  statusLabel: string;
  scaleX: number;
  scaleY: number;
  offsetX: number;
  offsetY: number;
}

export type PoiCategoryGroup =
  | 'Activities'
  | 'Collectibles'
  | 'Locations'
  | 'Robberies & Hideouts'
  | 'Shops & Services'
  | 'Transit'
  | 'Vehicles'
  | 'Unclassified';

export type PoiClassificationConfidence = 'high' | 'medium' | 'unclassified';

export interface PoiCategoryDefinition {
  categoryId: number;
  name: string;
  group: PoiCategoryGroup;
  icon: string;
  iconImage?: string;
  color: string;
  classified: boolean;
  confidence: PoiClassificationConfidence;
  evidence: string;
}

export interface PoiCategoryCountEntry {
  categoryId: number;
  name: string;
  group: PoiCategoryGroup;
  color: string;
  classified: boolean;
  confidence: PoiClassificationConfidence;
  count: number;
}

export interface PoiMarkerMetadata {
  raw: RawLeonidaMarker;
  latitude: number;
  longitude: number;
  categoryId: number | null;
  category: PoiCategoryDefinition;
  regionId: number | null;
  regionTitle?: string | null;
  mapId: number | null;
}

export type PoiMarker = MarkerItem<PoiMarkerMetadata>;

export interface PoiDatasetLoadStats {
  totalRawMarkers: number;
  validMarkers: number;
  invalidCoordinates: number;
  duplicateIds: number;
  inWorldBounds: number;
  outOfWorldBounds: number;
  calibrationStatus: PoiCalibrationStatus;
  calibrationLabel: string;
  totalCategoryIds: number;
  classifiedCategoryIds: number;
  unclassifiedCategoryIds: number;
  categoryCounts: readonly PoiCategoryCountEntry[];
}

export interface PoiDatasetResult {
  markers: readonly PoiMarker[];
  stats: PoiDatasetLoadStats;
  game: string;
  map: string;
  capturedAt: string | null;
}
