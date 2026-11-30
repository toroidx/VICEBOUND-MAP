import {
  UrlTemplateTileSource,
  createDatasetConfigFromDescriptor,
} from './TileSource';
import { validateDatasetDescriptor, type DatasetValidationResult } from './DatasetValidator';
import type { MapDatasetConfig, TileSetDescriptor, TileSource } from './types';

/**
 * Robust DatasetAdapter that validates a TileSetDescriptor and instantiates
 * a fully conforming UrlTemplateTileSource. Throws formatted errors if the
 * descriptor fails validation.
 */
export class DatasetAdapter {
  private descriptor: TileSetDescriptor;
  private validationResult: DatasetValidationResult;
  private source: UrlTemplateTileSource;

  constructor(descriptor: TileSetDescriptor) {
    this.validationResult = validateDatasetDescriptor(descriptor);
    if (!this.validationResult.isValid) {
      const messages = this.validationResult.errors
        .map((e) => `[${e.field}] ${e.message}`)
        .join('; ');
      throw new Error(`Invalid dataset descriptor: ${messages}`);
    }

    this.descriptor = descriptor;
    this.source = new UrlTemplateTileSource(descriptor);
  }

  public getDescriptor(): TileSetDescriptor {
    return this.descriptor;
  }

  public getDatasetConfig(): MapDatasetConfig {
    return createDatasetConfigFromDescriptor(this.descriptor);
  }

  public getValidationResult(): DatasetValidationResult {
    return this.validationResult;
  }

  public getTileSource(): TileSource {
    return this.source;
  }

  public updateDescriptor(nextDescriptor: TileSetDescriptor): void {
    const res = validateDatasetDescriptor(nextDescriptor);
    if (!res.isValid) {
      const messages = res.errors
        .map((e) => `[${e.field}] ${e.message}`)
        .join('; ');
      throw new Error(`Invalid updated dataset descriptor: ${messages}`);
    }
    this.descriptor = nextDescriptor;
    this.validationResult = res;
    this.source = new UrlTemplateTileSource(nextDescriptor);
  }
}
