import { getDescriptorTileRange } from './TileSource';
import type { TileSetDescriptor } from './types';

export interface DatasetValidationError {
  field: string;
  message: string;
}

export interface DatasetValidationResult {
  isValid: boolean;
  errors: readonly DatasetValidationError[];
}

const SUPPORTED_IMAGE_FORMATS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);

/**
 * Validates a TileSetDescriptor prior to dataset loading and adapter creation.
 * Returns structured validation errors with human-readable messages.
 */
export function validateDatasetDescriptor(
  descriptor: unknown,
): DatasetValidationResult {
  const errors: DatasetValidationError[] = [];

  if (!descriptor || typeof descriptor !== 'object') {
    return {
      isValid: false,
      errors: [{ field: 'descriptor', message: 'Dataset descriptor must be a non-null object.' }],
    };
  }

  const desc = descriptor as Record<string, unknown>;

  // ID
  if (typeof desc.id !== 'string' || desc.id.trim().length === 0) {
    errors.push({ field: 'id', message: 'Dataset ID must be a non-empty string.' });
  }

  // Tile dimensions
  const tileWidth = Number(desc.tileWidth);
  if (!Number.isInteger(tileWidth) || tileWidth <= 0 || tileWidth > 8192) {
    errors.push({
      field: 'tileWidth',
      message: 'Tile width must be a positive integer between 1 and 8192.',
    });
  }

  if (desc.tileHeight !== undefined) {
    const tileHeight = Number(desc.tileHeight);
    if (!Number.isInteger(tileHeight) || tileHeight <= 0 || tileHeight > 8192) {
      errors.push({
        field: 'tileHeight',
        message: 'Tile height must be a positive integer between 1 and 8192.',
      });
    }
  }

  // Zoom levels
  const minZoom = Number(desc.minZoom);
  const maxZoom = Number(desc.maxZoom);

  if (!Number.isInteger(minZoom) || minZoom < 0 || minZoom > 30) {
    errors.push({
      field: 'minZoom',
      message: 'Minimum zoom must be an integer between 0 and 30.',
    });
  }

  if (!Number.isInteger(maxZoom) || maxZoom < 0 || maxZoom > 30) {
    errors.push({
      field: 'maxZoom',
      message: 'Maximum zoom must be an integer between 0 and 30.',
    });
  }

  if (Number.isInteger(minZoom) && Number.isInteger(maxZoom) && minZoom > maxZoom) {
    errors.push({
      field: 'zoomRange',
      message: `Minimum zoom (${minZoom}) cannot exceed maximum zoom (${maxZoom}).`,
    });
  }

  // World bounds
  const bounds = desc.worldBounds as Record<string, unknown> | undefined;
  let validWorldBounds: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
  if (!bounds || typeof bounds !== 'object') {
    errors.push({
      field: 'worldBounds',
      message: 'World bounds object is required with minX, minY, maxX, and maxY.',
    });
  } else {
    const minX = Number(bounds.minX);
    const minY = Number(bounds.minY);
    const maxX = Number(bounds.maxX);
    const maxY = Number(bounds.maxY);

    if (!Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(maxX) || !Number.isFinite(maxY)) {
      errors.push({
        field: 'worldBounds',
        message: 'World bounds coordinates must be finite numbers.',
      });
    } else {
      if (maxX <= minX) {
        errors.push({
          field: 'worldBounds.maxX',
          message: `World bounds maxX (${maxX}) must be greater than minX (${minX}).`,
        });
      }
      if (maxY <= minY) {
        errors.push({
          field: 'worldBounds.maxY',
          message: `World bounds maxY (${maxY}) must be greater than minY (${minY}).`,
        });
      }
      if (maxX > minX && maxY > minY) {
        validWorldBounds = { minX, minY, maxX, maxY };
      }
    }
  }

  // Populated bounds (optional)
  if (desc.populatedBounds !== undefined) {
    const pop = desc.populatedBounds as Record<string, unknown>;
    if (!pop || typeof pop !== 'object') {
      errors.push({
        field: 'populatedBounds',
        message: 'Populated bounds must be an object with minX, minY, maxX, and maxY.',
      });
    } else {
      const pMinX = Number(pop.minX);
      const pMinY = Number(pop.minY);
      const pMaxX = Number(pop.maxX);
      const pMaxY = Number(pop.maxY);

      if (!Number.isFinite(pMinX) || !Number.isFinite(pMinY) || !Number.isFinite(pMaxX) || !Number.isFinite(pMaxY)) {
        errors.push({
          field: 'populatedBounds',
          message: 'Populated bounds coordinates must be finite numbers.',
        });
      } else {
        if (pMaxX <= pMinX) {
          errors.push({
            field: 'populatedBounds.maxX',
            message: `Populated bounds maxX (${pMaxX}) must be greater than minX (${pMinX}).`,
          });
        }
        if (pMaxY <= pMinY) {
          errors.push({
            field: 'populatedBounds.maxY',
            message: `Populated bounds maxY (${pMaxY}) must be greater than minY (${pMinY}).`,
          });
        }
        if (
          validWorldBounds &&
          (pMinX < validWorldBounds.minX ||
            pMaxX > validWorldBounds.maxX ||
            pMinY < validWorldBounds.minY ||
            pMaxY > validWorldBounds.maxY)
        ) {
          errors.push({
            field: 'populatedBounds',
            message: 'Populated bounds must lie within overall worldBounds.',
          });
        }
      }
    }
  }

  // Tile index offset (optional)
  if (desc.tileIndexOffset !== undefined) {
    const offset = desc.tileIndexOffset as Record<string, unknown>;
    if (!offset || typeof offset !== 'object') {
      errors.push({
        field: 'tileIndexOffset',
        message: 'Tile index offset must be an object with integer x and y values.',
      });
    } else {
      const ox = Number(offset.x);
      const oy = Number(offset.y);
      if (!Number.isInteger(ox)) {
        errors.push({
          field: 'tileIndexOffset.x',
          message: 'Tile index offset X must be an integer.',
        });
      }
      if (!Number.isInteger(oy)) {
        errors.push({
          field: 'tileIndexOffset.y',
          message: 'Tile index offset Y must be an integer.',
        });
      }
    }
  }

  // Origin convention
  const origin = desc.origin;
  if (origin !== 'top-left' && origin !== 'bottom-left') {
    errors.push({
      field: 'origin',
      message: "Tile origin convention must be either 'top-left' or 'bottom-left'.",
    });
  }

  // Image format
  if (desc.imageFormat !== undefined) {
    const format = String(desc.imageFormat).replace(/^\./, '').toLowerCase();
    if (!SUPPORTED_IMAGE_FORMATS.has(format)) {
      errors.push({
        field: 'imageFormat',
        message: `Unsupported image format '${format}'. Supported formats: png, jpg, jpeg, webp, gif.`,
      });
    }
  }

  // Templates
  if (desc.directoryPattern !== undefined && typeof desc.directoryPattern !== 'string') {
    errors.push({ field: 'directoryPattern', message: 'Directory pattern must be a string.' });
  }

  if (desc.filenamePattern !== undefined && typeof desc.filenamePattern !== 'string') {
    errors.push({ field: 'filenamePattern', message: 'Filename pattern must be a string.' });
  }

  // Tile ranges validation
  const tileRanges = desc.tileRanges as Record<string, unknown> | undefined;
  if (tileRanges && typeof tileRanges === 'object') {
    for (const [zKey, rangeVal] of Object.entries(tileRanges)) {
      const zNum = Number(zKey);
      if (!Number.isInteger(zNum) || zNum < minZoom || zNum > maxZoom) {
        errors.push({
          field: `tileRanges.${zKey}`,
          message: `Tile range zoom key '${zKey}' is outside valid zoom range [${minZoom}..${maxZoom}].`,
        });
        continue;
      }
      if (!rangeVal || typeof rangeVal !== 'object') {
        errors.push({
          field: `tileRanges.${zKey}`,
          message: `Tile range for zoom ${zKey} must be an object with minX, maxX, minY, maxY.`,
        });
        continue;
      }
      const r = rangeVal as Record<string, unknown>;
      const rMinX = Number(r.minX);
      const rMaxX = Number(r.maxX);
      const rMinY = Number(r.minY);
      const rMaxY = Number(r.maxY);
      if (rMaxX < rMinX || rMaxY < rMinY) {
        errors.push({
          field: `tileRanges.${zKey}`,
          message: `Invalid tile coordinate bounds for zoom ${zKey}: maxX/maxY cannot be less than minX/minY.`,
        });
      }
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Resolves sample tile URL/path preview for developer configuration panels.
 */
export function previewTileUrlPath(
  descriptor: TileSetDescriptor,
  coord?: { z: number; x: number; y: number },
): { url: string; coord: { z: number; x: number; y: number }; validation: DatasetValidationResult } {
  const validation = validateDatasetDescriptor(descriptor);
  const offset = descriptor.tileIndexOffset ?? { x: 0, y: 0 };
  const sampleCoord = coord ?? {
    z: descriptor.maxZoom,
    x: offset.x,
    y: offset.y,
  };

  const baseUrl = (descriptor.baseUrl ?? '').replace(/\/+$/, '');
  const dirPattern = (descriptor.directoryPattern ?? '{z}/{x}').replace(/^\/+|\/+$/g, '');
  const filePattern = (descriptor.filenamePattern ?? '{y}.{ext}').replace(/^\/+/, '');
  const format = (descriptor.imageFormat ?? 'png').replace(/^\./, '');

  const range = getDescriptorTileRange(descriptor, sampleCoord.z);
  const tmsY = range.maxY - sampleCoord.y + range.minY;

  const replaceTokens = (template: string): string =>
    template
      .replace(/\{z\}/g, String(sampleCoord.z))
      .replace(/\{x\}/g, String(sampleCoord.x))
      .replace(/\{y\}/g, String(sampleCoord.y))
      .replace(/\{tmsY\}/g, String(tmsY))
      .replace(/\{ext\}/g, format);

  const dir = replaceTokens(dirPattern);
  const file = replaceTokens(filePattern);
  const url = [baseUrl, dir, file].filter((s) => s.length > 0).join('/');

  return { url, coord: sampleCoord, validation };
}
