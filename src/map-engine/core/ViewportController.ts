import {
  clamp,
  getDatasetPopulatedBounds,
  getZoomScale,
  screenToWorld,
} from './CoordinateSystem';
import type { MapDatasetConfig, Point2D, ViewportState } from './types';

export class ViewportController {
  private dataset: MapDatasetConfig;
  private maxDevicePixelRatio: number;
  private state: ViewportState;
  private readonly initialZoom: number;
  private readonly initialCenter: Point2D;
  private readonly listeners = new Set<(state: ViewportState) => void>();
  private animationRafId: number | null = null;

  constructor(options: {
    dataset: MapDatasetConfig;
    initialZoom?: number;
    initialCenter?: Point2D;
    maxDevicePixelRatio?: number;
  }) {
    this.dataset = options.dataset;
    this.maxDevicePixelRatio = options.maxDevicePixelRatio ?? 2;
    const populatedBounds = getDatasetPopulatedBounds(options.dataset);

    this.initialZoom = clamp(
      options.initialZoom ?? options.dataset.minZoom,
      options.dataset.minZoom,
      options.dataset.maxZoom,
    );
    this.initialCenter = options.initialCenter ?? {
      x: (populatedBounds.minX + populatedBounds.maxX) / 2,
      y: (populatedBounds.minY + populatedBounds.maxY) / 2,
    };

    this.state = {
      centerX: this.initialCenter.x,
      centerY: this.initialCenter.y,
      zoom: this.initialZoom,
      viewportWidth: 0,
      viewportHeight: 0,
      devicePixelRatio: 1,
    };
  }

  public getState(): ViewportState {
    return this.state;
  }

  public getDataset(): MapDatasetConfig {
    return this.dataset;
  }

  public subscribe(listener: (state: ViewportState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public cancelAnimation(): void {
    if (
      this.animationRafId !== null &&
      typeof window !== 'undefined' &&
      typeof window.cancelAnimationFrame === 'function'
    ) {
      window.cancelAnimationFrame(this.animationRafId);
    }
    this.animationRafId = null;
  }

  public setViewportSize(width: number, height: number, rawDpr = 1): void {
    const clampedDpr = clamp(rawDpr, 1, this.maxDevicePixelRatio);
    if (
      this.state.viewportWidth === width &&
      this.state.viewportHeight === height &&
      this.state.devicePixelRatio === clampedDpr
    ) {
      return;
    }

    this.state = {
      ...this.state,
      viewportWidth: Math.max(0, width),
      viewportHeight: Math.max(0, height),
      devicePixelRatio: clampedDpr,
    };
    this.notify();
  }

  public panBy(deltaScreenX: number, deltaScreenY: number): void {
    this.cancelAnimation();
    const scale = getZoomScale(this.state.zoom, this.dataset);
    if (scale <= 0) return;

    const bounds = getDatasetPopulatedBounds(this.dataset);
    const nextCenterX = clamp(
      this.state.centerX - deltaScreenX / scale,
      bounds.minX,
      bounds.maxX,
    );
    const nextCenterY = clamp(
      this.state.centerY - deltaScreenY / scale,
      bounds.minY,
      bounds.maxY,
    );

    if (nextCenterX === this.state.centerX && nextCenterY === this.state.centerY) {
      return;
    }

    this.state = {
      ...this.state,
      centerX: nextCenterX,
      centerY: nextCenterY,
    };
    this.notify();
  }

  public zoomAt(nextZoom: number, anchorScreenPoint?: Point2D): void {
    this.cancelAnimation();
    const clampedZoom = clamp(nextZoom, this.dataset.minZoom, this.dataset.maxZoom);
    if (Math.abs(clampedZoom - this.state.zoom) < 1e-4) {
      return;
    }

    const anchor = anchorScreenPoint ?? {
      x: this.state.viewportWidth / 2,
      y: this.state.viewportHeight / 2,
    };

    const bounds = getDatasetPopulatedBounds(this.dataset);
    const worldBefore = screenToWorld(anchor, this.state, this.dataset);
    const nextScale = getZoomScale(clampedZoom, this.dataset);

    const nextCenterX = clamp(
      worldBefore.x - (anchor.x - this.state.viewportWidth / 2) / nextScale,
      bounds.minX,
      bounds.maxX,
    );
    const nextCenterY = clamp(
      worldBefore.y - (anchor.y - this.state.viewportHeight / 2) / nextScale,
      bounds.minY,
      bounds.maxY,
    );

    this.state = {
      ...this.state,
      zoom: clampedZoom,
      centerX: nextCenterX,
      centerY: nextCenterY,
    };
    this.notify();
  }

  public zoomBy(deltaZoom: number, anchorScreenPoint?: Point2D): void {
    this.zoomAt(this.state.zoom + deltaZoom, anchorScreenPoint);
  }

  public setCenter(x: number, y: number): void {
    this.cancelAnimation();
    const bounds = getDatasetPopulatedBounds(this.dataset);
    const nextCenterX = clamp(x, bounds.minX, bounds.maxX);
    const nextCenterY = clamp(y, bounds.minY, bounds.maxY);
    if (nextCenterX === this.state.centerX && nextCenterY === this.state.centerY) {
      return;
    }
    this.state = {
      ...this.state,
      centerX: nextCenterX,
      centerY: nextCenterY,
    };
    this.notify();
  }

  public animateTo(options: {
    centerX: number;
    centerY: number;
    zoom?: number;
    durationMs?: number;
  }): void {
    this.cancelAnimation();

    const bounds = getDatasetPopulatedBounds(this.dataset);
    const targetX = clamp(options.centerX, bounds.minX, bounds.maxX);
    const targetY = clamp(options.centerY, bounds.minY, bounds.maxY);
    const targetZoom = clamp(
      options.zoom ?? this.state.zoom,
      this.dataset.minZoom,
      this.dataset.maxZoom,
    );

    const startX = this.state.centerX;
    const startY = this.state.centerY;
    const startZoom = this.state.zoom;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const durationMs = prefersReducedMotion ? 0 : (options.durationMs ?? 420);

    if (
      durationMs <= 0 ||
      typeof window === 'undefined' ||
      typeof window.requestAnimationFrame !== 'function' ||
      (Math.abs(targetX - startX) < 0.5 &&
        Math.abs(targetY - startY) < 0.5 &&
        Math.abs(targetZoom - startZoom) < 1e-3)
    ) {
      this.state = {
        ...this.state,
        centerX: targetX,
        centerY: targetY,
        zoom: targetZoom,
      };
      this.notify();
      return;
    }

    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = clamp(elapsed / durationMs, 0, 1);
      // Smooth ease-out cubic
      const eased = 1 - Math.pow(1 - t, 3);

      this.state = {
        ...this.state,
        centerX: startX + (targetX - startX) * eased,
        centerY: startY + (targetY - startY) * eased,
        zoom: startZoom + (targetZoom - startZoom) * eased,
      };
      this.notify();

      if (t < 1) {
        this.animationRafId = window.requestAnimationFrame(step);
      } else {
        this.animationRafId = null;
      }
    };

    this.animationRafId = window.requestAnimationFrame(step);
  }

  public resetView(): void {
    this.cancelAnimation();
    this.state = {
      ...this.state,
      centerX: this.initialCenter.x,
      centerY: this.initialCenter.y,
      zoom: this.initialZoom,
    };
    this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }
}
