import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Canvas2DRenderer,
  TileManager,
  ViewportController,
  type IMapRenderer,
  type MapEngineConfig,
  type TileCacheStats,
  type TileSource,
  type ViewportState,
} from '../core';

export interface UseMapEngineOptions {
  config: MapEngineConfig;
  tileSource?: TileSource | null;
  renderer?: IMapRenderer;
}

export interface MapEngineHandle {
  viewport: ViewportState;
  controller: ViewportController;
  tileManager: TileManager;
  renderer: IMapRenderer;
  cacheStats: TileCacheStats;
  attachCanvas: (canvas: HTMLCanvasElement | null) => void;
  scheduleRender: () => void;
}

export function useMapEngine({
  config,
  tileSource = null,
  renderer: customRenderer,
}: UseMapEngineOptions): MapEngineHandle {
  const controller = useMemo(
    () =>
      new ViewportController({
        dataset: config.dataset,
        initialZoom: config.initialZoom,
        initialCenter: config.initialCenter,
        maxDevicePixelRatio: config.maxDevicePixelRatio,
      }),
    [
      config.dataset,
      config.initialZoom,
      config.initialCenter?.x,
      config.initialCenter?.y,
      config.maxDevicePixelRatio,
    ],
  );

  const tileManager = useMemo(
    () => new TileManager(config.dataset, config.tileBudget),
    [config.dataset, config.tileBudget],
  );

  const renderer = useMemo(
    () => customRenderer ?? new Canvas2DRenderer(),
    [customRenderer],
  );

  const [viewport, setViewport] = useState<ViewportState>(() => controller.getState());
  const [cacheStats, setCacheStats] = useState<TileCacheStats>(() => tileManager.getStats());

  const rafIdRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const scheduleRender = useMemo(() => {
    return () => {
      if (rafIdRef.current !== null) return;
      rafIdRef.current = window.requestAnimationFrame(() => {
        rafIdRef.current = null;
        renderer.render({
          viewport: controller.getState(),
          dataset: controller.getDataset(),
          tileManager,
        });
      });
    };
  }, [controller, renderer, tileManager]);

  const attachCanvas = useMemo(() => {
    return (canvas: HTMLCanvasElement | null) => {
      if (canvasRef.current === canvas) return;
      if (canvasRef.current) {
        renderer.detach();
      }
      canvasRef.current = canvas;
      if (canvas) {
        renderer.attach(canvas);
        scheduleRender();
      }
    };
  }, [renderer, scheduleRender]);

  useEffect(() => {
    tileManager.setSource(tileSource);
    setCacheStats(tileManager.getStats());
    scheduleRender();
  }, [tileManager, tileSource, scheduleRender]);

  useEffect(() => {
    setViewport(controller.getState());

    const unsubViewport = controller.subscribe((nextState) => {
      setViewport(nextState);
      scheduleRender();
    });

    const unsubTiles = tileManager.subscribe(() => {
      setCacheStats(tileManager.getStats());
      scheduleRender();
    });

    scheduleRender();

    return () => {
      unsubViewport();
      unsubTiles();
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [controller, tileManager, scheduleRender]);

  useEffect(() => {
    return () => {
      tileManager.dispose();
      renderer.detach();
    };
  }, [tileManager, renderer]);

  return {
    viewport,
    controller,
    tileManager,
    renderer,
    cacheStats,
    attachCanvas,
    scheduleRender,
  };
}
