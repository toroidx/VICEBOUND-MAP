import { SlidersHorizontal } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MapViewport,
  ZoomPanControls,
  useMapEngine,
  type MapEngineConfig,
  type Point2D,
} from '../map-engine';
import {
  VICEBOUND_DATASET_DESCRIPTOR,
  createViceboundDatasetAdapter,
} from '../datasets/viceboundDataset';
import {
  PoiOverlayCanvas,
  buildPoiSearchIndex,
  findPoiCandidatesAtScreenPoint,
  getAllPoiCategories,
  getMarkerTapHitRadius,
  loadLeonidaPois,
  useFoundPois,
  type FoundPoiChangeEvent,
  type PoiCategoryGroup,
  type PoiFoundStorageAdapter,
  type PoiMarker,
} from '../poi';
import { PoiDetailCard } from './PoiDetailCard';
import { PoiFilterPanel } from './PoiFilterPanel';
import { PoiSearchBar } from './PoiSearchBar';

const EMPTY_POIS: readonly PoiMarker[] = [];

export interface MapShellProps {
  /** Optional controlled set of found POI IDs provided by the main VICEBOUND app. */
  foundPoiIds?: ReadonlySet<string>;
  /** Optional initial found POI IDs when operating in uncontrolled mode. */
  initialFoundPoiIds?: Iterable<string>;
  /** Optional custom persistence adapter (defaults to localStorage). */
  foundStorageAdapter?: PoiFoundStorageAdapter | null;
  /** Callback fired whenever a user marks or unmarks a POI as found. */
  onFoundPoiChange?: (event: FoundPoiChangeEvent) => void;
}

export function MapShell({
  foundPoiIds,
  initialFoundPoiIds,
  foundStorageAdapter,
  onFoundPoiChange,
}: MapShellProps = {}) {
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  const adapter = useMemo(
    () => createViceboundDatasetAdapter(VICEBOUND_DATASET_DESCRIPTOR),
    [],
  );

  const tileSource = useMemo(() => adapter.getTileSource(), [adapter]);

  const engineConfig = useMemo<MapEngineConfig>(
    () => ({
      dataset: adapter.getDatasetConfig(),
      initialZoom: 10,
      maxDevicePixelRatio: 2,
      tileBudget: {
        maxEntries: 96,
        maxBytes: 64 * 1024 * 1024,
        maxConcurrentLoads: 6,
        prefetchMarginTiles: 1,
      },
    }),
    [adapter],
  );

  const engine = useMapEngine({
    config: engineConfig,
    tileSource,
  });

  const { viewport } = engine;
  const dataset = engine.controller.getDataset();

  const [poiMarkers, setPoiMarkers] = useState<readonly PoiMarker[]>(EMPTY_POIS);
  const [poiError, setPoiError] = useState<string | null>(null);

  // Category filtering state (session persistence)
  const [disabledCategoryIds, setDisabledCategoryIds] = useState<Set<number>>(
    () =>
      new Set([
        // Street Props
        29154, 29156, 29157, 29158, 29159, 29160, 29161, 29162, 29163, 29164, 29165,
        // Unclassified variants (except island markers 29039)
        29112, 29113, 29114, 29167, 29168, 29169, 29170, 29171, 29172, 29173,
        29174, 29175, 29176, 29177, 29178, 29179, 29180, 29181,
      ]),
  );

  // Interactive POI selection state
  const [selectedPoi, setSelectedPoi] = useState<PoiMarker | null>(null);
  const [tapCandidates, setTapCandidates] = useState<readonly PoiMarker[]>(
    EMPTY_POIS,
  );

  // Found POI tracking (localStorage by default; controllable & bridge-ready for main app)
  const { foundIds, isFound, toggleFound } = useFoundPois({
    controlledFoundIds: foundPoiIds,
    initialFoundIds: initialFoundPoiIds,
    storageAdapter: foundStorageAdapter,
    onFoundChange: onFoundPoiChange,
  });

  useEffect(() => {
    const abortController = new AbortController();
    setPoiError(null);
    setSelectedPoi(null);
    setTapCandidates(EMPTY_POIS);

    loadLeonidaPois(dataset, { signal: abortController.signal })
      .then((result) => {
        if (abortController.signal.aborted) return;
        setPoiMarkers(result.markers);
      })
      .catch((err: unknown) => {
        if (abortController.signal.aborted) return;
        const message =
          err instanceof Error ? err.message : 'Unable to load POI dataset';
        setPoiError(message);
        setPoiMarkers(EMPTY_POIS);
      });

    return () => {
      abortController.abort();
    };
  }, [dataset]);

  const filteredPoiMarkers = useMemo(() => {
    if (disabledCategoryIds.size === 0) return poiMarkers;
    return poiMarkers.filter((m) => {
      const cid = m.metadata?.categoryId;
      const key = cid !== null && cid !== undefined ? cid : -1;
      return !disabledCategoryIds.has(key);
    });
  }, [poiMarkers, disabledCategoryIds]);

  // Keep selection aligned with currently enabled/visible categories
  useEffect(() => {
    if (!selectedPoi && tapCandidates.length === 0) return;

    const enabledIds = new Set<string>();
    for (let i = 0; i < filteredPoiMarkers.length; i += 1) {
      enabledIds.add(filteredPoiMarkers[i].id);
    }

    if (selectedPoi && !enabledIds.has(selectedPoi.id)) {
      setSelectedPoi(null);
      setTapCandidates(EMPTY_POIS);
      return;
    }

    if (tapCandidates.length > 0) {
      const nextCandidates = tapCandidates.filter((c) => enabledIds.has(c.id));
      if (nextCandidates.length !== tapCandidates.length) {
        setTapCandidates(nextCandidates);
      }
    }
  }, [filteredPoiMarkers, selectedPoi, tapCandidates]);

  const handleDismissPoiSelection = useCallback(() => {
    setSelectedPoi(null);
    setTapCandidates(EMPTY_POIS);
  }, []);

  const handleMapTap = useCallback(
    (screenPoint: Point2D, event: React.PointerEvent<HTMLDivElement>) => {
      if (filteredPoiMarkers.length === 0) {
        if (selectedPoi) {
          setSelectedPoi(null);
          setTapCandidates(EMPTY_POIS);
        }
        return;
      }

      const currentViewport = engine.controller.getState();
      const currentDataset = engine.controller.getDataset();
      const hitRadiusPx = getMarkerTapHitRadius(
        currentViewport.zoom,
        event.pointerType,
      );

      const hits = findPoiCandidatesAtScreenPoint({
        screenPoint,
        viewport: currentViewport,
        dataset: currentDataset,
        markers: filteredPoiMarkers,
        hitRadiusPx,
      });

      if (hits.length === 0) {
        setSelectedPoi(null);
        setTapCandidates(EMPTY_POIS);
        return;
      }

      const existingHit = selectedPoi
        ? hits.find((h) => h.marker.id === selectedPoi.id)
        : undefined;

      if (existingHit && existingHit.distancePx <= hits[0].distancePx + 3) {
        setTapCandidates(hits.map((h) => h.marker));
        return;
      }

      setTapCandidates(hits.map((h) => h.marker));
      setSelectedPoi(hits[0].marker);
    },
    [filteredPoiMarkers, engine.controller, selectedPoi],
  );

  const poiSearchIndex = useMemo(
    () => buildPoiSearchIndex(poiMarkers),
    [poiMarkers],
  );

  const handleSelectSearchResult = useCallback(
    (marker: PoiMarker) => {
      setSelectedPoi(marker);
      setTapCandidates([marker]);

      const currentState = engine.controller.getState();
      const currentDataset = engine.controller.getDataset();
      const targetZoom = Math.min(
        currentDataset.maxZoom,
        Math.max(currentState.zoom, currentDataset.minZoom + 3),
      );

      engine.controller.animateTo({
        centerX: marker.x,
        centerY: marker.y,
        zoom: targetZoom,
        durationMs: 420,
      });
    },
    [engine.controller],
  );

  const categoryCountsMap = useMemo(() => {
    const map = new Map<number, number>();
    for (const m of poiMarkers) {
      const cid = m.metadata?.categoryId ?? -1;
      map.set(cid, (map.get(cid) ?? 0) + 1);
    }
    return map;
  }, [poiMarkers]);

  const handleToggleCategory = (categoryId: number) => {
    setDisabledCategoryIds((prev) => {
      const next = new Set(prev);
      if (next.has(categoryId)) {
        next.delete(categoryId);
      } else {
        next.add(categoryId);
      }
      return next;
    });
  };

  const handleEnableGroup = (group: PoiCategoryGroup) => {
    const groupCids = getAllPoiCategories()
      .filter((c) => c.group === group)
      .map((c) => c.categoryId);
    setDisabledCategoryIds((prev) => {
      const next = new Set(prev);
      for (const cid of groupCids) {
        next.delete(cid);
      }
      return next;
    });
  };

  const handleDisableGroup = (group: PoiCategoryGroup) => {
    const groupCids = getAllPoiCategories()
      .filter((c) => c.group === group)
      .map((c) => c.categoryId);
    setDisabledCategoryIds((prev) => {
      const next = new Set(prev);
      for (const cid of groupCids) {
        next.add(cid);
      }
      return next;
    });
  };

  const handleEnableAll = () => {
    setDisabledCategoryIds(new Set());
  };

  const handleDisableAll = () => {
    const allCids = getAllPoiCategories().map((c) => c.categoryId);
    setDisabledCategoryIds(new Set(allCids));
  };

  const handleResetDefault = () => {
    setDisabledCategoryIds(new Set());
  };

  const totalCategoriesCount = getAllPoiCategories().length;
  const activeCategoriesCount = totalCategoriesCount - disabledCategoryIds.size;
  const hasActiveFilter = disabledCategoryIds.size > 0;

  return (
    <div className="flex h-dvh w-screen flex-col overflow-hidden bg-[#090A0D] text-[#F3F4F6]">
      <header className="pt-safe z-20 flex h-[52px] shrink-0 items-center justify-between gap-4 border-b border-white/10 bg-[#0D0F14]/92 px-4 backdrop-blur-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/assets/app-watermark.png"
            alt="VICEBOUND Logo"
            className="h-7 w-7 shrink-0 object-contain"
          />
          <span className="font-display text-base font-bold tracking-tight text-[#F3F4F6] whitespace-nowrap shrink-0">
            VICEBOUND
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsFilterOpen((prev) => !prev)}
          aria-expanded={isFilterOpen}
          aria-label="Toggle category filters"
          className={`flex min-h-[40px] items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-all duration-150 whitespace-nowrap shrink-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5484D] ${
            isFilterOpen
              ? 'border-[#E5484D] bg-[#E5484D] text-white'
              : hasActiveFilter
                ? 'border-white/16 bg-white/10 text-[#F3F4F6] hover:bg-white/14'
                : 'border-white/10 bg-white/[0.05] text-[#F3F4F6] hover:bg-white/10'
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
          <span>Filters</span>
          {hasActiveFilter && (
            <span className="font-mono text-[11px] opacity-80 tabular-nums">
              {activeCategoriesCount}/{totalCategoriesCount}
            </span>
          )}
        </button>
      </header>

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <PoiFilterPanel
          isOpen={isFilterOpen}
          onClose={() => setIsFilterOpen(false)}
          disabledCategoryIds={disabledCategoryIds}
          onToggleCategory={handleToggleCategory}
          onEnableGroup={handleEnableGroup}
          onDisableGroup={handleDisableGroup}
          onEnableAll={handleEnableAll}
          onDisableAll={handleDisableAll}
          onResetDefault={handleResetDefault}
          categoryCounts={categoryCountsMap}
          totalPoiCount={poiMarkers.length}
          filteredPoiCount={filteredPoiMarkers.length}
        />

        <main className="relative h-full min-w-0 flex-1">
          <MapViewport
            engine={engine}
            hasTileSource={engine.tileManager.hasSource()}
            onTap={handleMapTap}
          >
            <PoiOverlayCanvas
              controller={engine.controller}
              markers={filteredPoiMarkers}
              selectedPoiId={selectedPoi?.id ?? null}
              foundPoiIds={foundIds}
            />

            {/* App Icon Watermark in corner */}
            <div
              className="pointer-events-none absolute bottom-4 left-4 pb-safe z-10 select-none"
              aria-hidden="true"
            >
              <img
                src="/assets/app-watermark.png"
                alt=""
                className="h-16 w-16 md:h-20 md:w-20 lg:h-24 lg:w-24 object-contain opacity-25 drop-shadow-[0_2px_12px_rgba(0,0,0,0.7)]"
              />
            </div>

            {/* Thumb-zone zoom and reset controls */}
            <div className="absolute bottom-4 right-4 pb-safe z-20">
              <ZoomPanControls
                controller={engine.controller}
                viewport={viewport}
                dataset={dataset}
              />
            </div>
          </MapViewport>

          <PoiSearchBar
            searchIndex={poiSearchIndex}
            disabledCategoryIds={disabledCategoryIds}
            foundPoiIds={foundIds}
            onSelectPoi={handleSelectSearchResult}
            isSuppressed={isFilterOpen}
          />

          {poiError && (
            <div
              role="alert"
              className="pointer-events-auto fixed bottom-4 left-3 z-30 max-w-xs rounded-xl border border-[#E5484D]/40 bg-[#111319]/95 px-3.5 py-2.5 text-xs text-[#F3F4F6] shadow-xl backdrop-blur-md"
            >
              Unable to load map locations: {poiError}
            </div>
          )}

          <PoiDetailCard
            marker={selectedPoi}
            candidates={tapCandidates}
            isFound={selectedPoi ? isFound(selectedPoi.id) : false}
            foundPoiIds={foundIds}
            onToggleFound={toggleFound}
            onSelectCandidate={setSelectedPoi}
            onClose={handleDismissPoiSelection}
          />
        </main>
      </div>
    </div>
  );
}
