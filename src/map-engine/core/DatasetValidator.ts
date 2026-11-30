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
  coord = { z: 2, x: 1, y: 1 },
): { url: string; validation: DatasetValidationResult } {
  const validation = validateDatasetDescriptor(descriptor);
  const baseUrl = (descriptor.baseUrl ?? '').replace(/\/+$/, '');
  const dirPattern = (descriptor.directoryPattern ?? '{z}/{x}').replace(/^\/+|\/+$/g, '');
  const filePattern = (descriptor.filenamePattern ?? '{y}.{ext}').replace(/^\/+/, '');
  const format = (descriptor.imageFormat ?? 'png').replace(/^\./, '');

  const levelScale = Math.pow(2, descriptor.maxZoom - coord.z);
  const worldW = Math.max(0, descriptor.worldBounds.maxX - descriptor.worldBounds.minX);
  const spanX = descriptor.tileWidth * levelScale;
  const maxTileX = spanX > 0 ? Math.max(0, Math.ceil(worldW / spanX) - 1) : 0;
  const tmsY = maxTileX - coord.y; // approximate sample TMS

  const replaceTokens = (template: string): string =>
    template
      .replace(/\{z\}/g, String(coord.z))
      .replace(/\{x\}/g, String(coord.x))
      .replace(/\{y\}/g, String(coord.y))
      .replace(/\{tmsY\}/g, String(tmsY))
      .replace(/\{ext\}/g, format);

  const dir = replaceTokens(dirPattern);
  const file = replaceTokens(filePattern);
  const url = [baseUrl, dir, file].filter((s) => s.length > 0).join('/');

  return { url, validation };
}
