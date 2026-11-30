# VICEBOUND-MAP

Standalone interactive map engine foundation and mobile-first host shell for future integration into **VICEBOUND**.

## Repository Inspection Summary

At project initialization, the workspace contained `README.md`, an empty `src/` directory, `.vite/`, and pre-installed `node_modules` (`react` 18.3.1, `react-dom` 18.3.1, `vite` 6.4.6, `tailwindcss` 4.3.5, `typescript` 5.9.3, `lucide-react` 0.469.0). Configuration files (`package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `metadata.json`) and application source modules were established around those existing dependencies.

## Architecture

The codebase separates the **embeddable map engine** from the **host application shell** so the engine can be lifted directly into VICEBOUND without coupling to shell-specific UI.

```text
src/
├── map-engine/                  # Independent, embeddable map engine
│   ├── core/                    # Framework-agnostic TypeScript core
│   │   ├── types.ts             # Dataset, Viewport, Tile, Marker, and Budget contracts
│   │   ├── CoordinateSystem.ts  # World <-> Screen <-> Normalized <-> Tile pyramid math
│   │   ├── TileManager.ts       # Memory-bounded LRU tile cache & abortable loader
│   │   ├── ViewportController.ts# Camera state, bounds clamping, zoom-at-cursor, pan
│   │   ├── MarkerSystem.ts      # Viewport frustum culling for marker overlays
│   │   └── MapRenderer.ts       # IMapRenderer contract & DPR-capped Canvas2DRenderer
│   ├── react/                   # Thin React bindings (no host-shell imports)
│   │   ├── useMapEngine.ts      # Engine lifecycle & requestAnimationFrame render loop
│   │   ├── MapViewport.tsx      # Responsive pointer/pinch/wheel/keyboard viewport
│   │   ├── ZoomPanControls.tsx  # Accessible >=44px touch controls (+, -, reset)
│   │   └── MarkerOverlay.tsx    # Viewport-culled overlay host
│   └── index.ts                 # Public engine API barrel export
├── app/                         # Standalone VICEBOUND-MAP host shell
│   ├── MapShell.tsx             # Dark mobile-first layout hosting the engine
│   └── SearchFilterPanel.tsx    # Placeholder search & filter drawer/sidebar
├── index.css                    # Tailwind CSS v4 base styles & safe-area utilities
├── App.tsx
└── main.tsx
```

### Key Architectural Decisions

- **Memory-Bounded Tile Streaming (`TileManager`)**: Designed for large tiled image datasets on mobile devices. Tiles are never assumed to fit in memory simultaneously. `TileManager` enforces both an entry cap (`maxEntries`) and an estimated byte budget (`maxBytes`), tracks LRU order, cancels out-of-view network requests with `AbortController`, and explicitly calls `ImageBitmap.close()` on eviction to release GPU memory.
- **Resolution-Independent Coordinates (`CoordinateSystem`)**: Supports world pixels, continuous zoom (`2^(zoom - maxZoom)`), normalized `[0..1]` coordinates (so markers remain valid if tileset resolution scales), and center-outward tile pyramid addressing (`z/x/y`).
- **Mobile-First & Touch Ergonomics**:
  - Viewport uses `touch-action: none` with Pointer Events for single-finger pan and two-finger pinch-to-zoom alongside desktop cursor-anchored wheel zoom and keyboard navigation.
  - Device pixel ratio (`devicePixelRatio`) is capped (`maxDevicePixelRatio: 2`) to prevent excessive canvas backing-store memory allocation on high-DPI phones.
  - Interactive controls enforce a minimum `44px × 44px` touch target and fit cleanly in the bottom thumb zone while keeping the mobile top bar compact (`52px`).
- **Zero Fake Content**: Until a real `TileSource` and marker dataset are connected, the engine renders only a geometric coordinate plane and an explicit unmounted-tileset state.

## Running the Project

```bash
# Start development server on port 3000
npm run dev

# Typecheck
npm run lint

# Build production bundle
npm run build
```