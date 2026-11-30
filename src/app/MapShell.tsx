import { Search, Settings2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  MapViewport,
  MarkerOverlay,
  ZoomPanControls,
  createDatasetConfigFromDescriptor,
  useMapEngine,
  type MapEngineConfig,
  type MarkerItem,
  type TileSetDescriptor,
} from '../map-engine';
import {
  VICEBOUND_DATASET_DESCRIPTOR,
  createViceboundDatasetAdapter,
} from '../datasets/viceboundDataset';
import { SyntheticTileSource } from '../test-tileset/SyntheticTileSource';
import { SearchFilterPanel } from './SearchFilterPanel';
import {
  DatasetConfigPanel,
  type DatasetPresetId,
} from './DatasetConfigPanel';

const EMPTY_MARKERS: readonly MarkerItem[] = [];

export function MapShell() {
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [activePreset, setActivePreset] = useState<DatasetPresetId>('vicebound');

  const [viceboundDescriptor, setViceboundDescriptor] = useState<TileSetDescriptor>(
    () => VICEBOUND_DATASET_DESCRIPTOR,
  );

  const syntheticSource = useMemo(() => new SyntheticTileSource(), []);
  const [syntheticDescriptor, setSyntheticDescriptor] = useState<TileSetDescriptor>(
    () => ({ ...syntheticSource.descriptor }),
  );

  const activeAdapter = useMemo(() => {
    if (activePreset !== 'vicebound') return null;
    return createViceboundDatasetAdapter(viceboundDescriptor);
  }, [activePreset, viceboundDescriptor]);

  const activeDescriptor =
    activePreset === 'vicebound' ? viceboundDescriptor : syntheticDescriptor;

  const activeTileSource =
    activePreset === 'vicebound' && activeAdapter
      ? activeAdapter.getTileSource()
      : syntheticSource;

  const engineConfig = useMemo<MapEngineConfig>(() => {
    const dataset =
      activePreset === 'vicebound' && activeAdapter
        ? activeAdapter.getDatasetConfig()
        : createDatasetConfigFromDescriptor(syntheticDescriptor);

    return {
      dataset,
      initialZoom: activePreset === 'vicebound' ? 10 : 2,
      maxDevicePixelRatio: 2,
      tileBudget: {
        maxEntries: 96,
        maxBytes: 64 * 1024 * 1024,
        maxConcurrentLoads: 6,
        prefetchMarginTiles: 1,
      },
    };
  }, [activePreset, activeAdapter, syntheticDescriptor]);

  const engine = useMapEngine({
    config: engineConfig,
    tileSource: activeTileSource,
  });

  const { viewport } = engine;
  const dataset = engine.controller.getDataset();

  const handleSelectPreset = (preset: DatasetPresetId) => {
    setActivePreset(preset);
  };

  const handleUpdateDescriptor = (next: TileSetDescriptor) => {
    if (activePreset === 'vicebound') {
      setViceboundDescriptor(next);
    } else {
      setSyntheticDescriptor(next);
      syntheticSource.descriptor.id = next.id;
      syntheticSource.descriptor.tileWidth = next.tileWidth;
      syntheticSource.descriptor.tileHeight = next.tileHeight ?? next.tileWidth;
      syntheticSource.descriptor.minZoom = next.minZoom;
      syntheticSource.descriptor.maxZoom = next.maxZoom;
      syntheticSource.descriptor.worldBounds = next.worldBounds;
      syntheticSource.descriptor.populatedBounds = next.populatedBounds;
      syntheticSource.descriptor.tileIndexOffset = next.tileIndexOffset;
      syntheticSource.descriptor.origin = next.origin;
      syntheticSource.descriptor.imageFormat = next.imageFormat;
      syntheticSource.descriptor.directoryPattern = next.directoryPattern;
      syntheticSource.descriptor.filenamePattern = next.filenamePattern;
      engine.tileManager.setDataset(createDatasetConfigFromDescriptor(next));
      engine.tileManager.clear();
    }
    setIsConfigOpen(false);
  };

  return (
    <div className="flex h-dvh w-screen flex-col overflow-hidden bg-[#090A0D] text-[#F3F4F6]">
      <header className="pt-safe z-20 flex h-[52px] shrink-0 items-center justify-between gap-4 border-b border-white/10 bg-[#0D0F14]/95 px-4 backdrop-blur-md">
        <span className="font-display text-base font-bold tracking-tight text-[#F3F4F6] whitespace-nowrap shrink-0">
          VICEBOUND
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsConfigOpen((prev) => !prev)}
            aria-expanded={isConfigOpen}
            aria-label="Toggle dataset configuration panel"
            className={`flex min-h-[44px] items-center gap-2 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5484D] ${
              isConfigOpen
                ? 'bg-[#E5484D] text-white'
                : 'bg-white/5 text-[#F3F4F6] hover:bg-white/10'
            }`}
          >
            <Settings2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span className="hidden sm:inline">Dataset Config</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSearchOpen((prev) => !prev)}
            aria-expanded={isSearchOpen}
            aria-label="Toggle search and filters"
            className={`flex min-h-[44px] items-center gap-2 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5484D] ${
              isSearchOpen
                ? 'bg-[#E5484D] text-white'
                : 'bg-white/5 text-[#F3F4F6] hover:bg-white/10'
            }`}
          >
            <Search className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span>Search</span>
          </button>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <DatasetConfigPanel
          isOpen={isConfigOpen}
          onClose={() => setIsConfigOpen(false)}
          activePreset={activePreset}
          onSelectPreset={handleSelectPreset}
          descriptor={activeDescriptor}
          onUpdateDescriptor={handleUpdateDescriptor}
        />

        <SearchFilterPanel
          isOpen={isSearchOpen}
          onClose={() => setIsSearchOpen(false)}
        />

        <main className="relative h-full min-w-0 flex-1">
          <MapViewport
            engine={engine}
            hasTileSource={engine.tileManager.hasSource()}
          >
            <MarkerOverlay
              markers={EMPTY_MARKERS}
              viewport={viewport}
              dataset={dataset}
            />

            {/* Thumb-zone zoom and reset controls */}
            <div className="absolute bottom-4 right-4 pb-safe z-20">
              <ZoomPanControls
                controller={engine.controller}
                viewport={viewport}
                dataset={dataset}
              />
            </div>
          </MapViewport>
        </main>
      </div>
    </div>
  );
}
