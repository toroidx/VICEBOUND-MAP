import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PoiMarker } from './types';

export const DEFAULT_FOUND_POIS_STORAGE_KEY = 'vicebound:found-pois:v1';
export const FOUND_POI_CHANGED_EVENT = 'vicebound:poi-found-changed';
export const FOUND_POI_BRIDGE_OUTBOUND_TYPE = 'VICEBOUND_POI_FOUND_CHANGED';
export const FOUND_POI_BRIDGE_SYNC_TYPE = 'VICEBOUND_SYNC_FOUND_POIS';
export const FOUND_POI_BRIDGE_SET_TYPE = 'VICEBOUND_SET_POI_FOUND';

export interface PoiFoundStorageAdapter {
  load: () => readonly string[] | Promise<readonly string[]>;
  save: (foundIds: readonly string[]) => void | Promise<void>;
}

export interface FoundPoiChangeEvent {
  poiId: string;
  isFound: boolean;
  foundIds: ReadonlySet<string>;
  marker?: PoiMarker;
}

export interface FoundPoiBridgePayload {
  poiId: string;
  isFound: boolean;
  foundIds: string[];
  categoryId?: number | null;
  regionId?: number | null;
  title?: string;
}

export interface UseFoundPoisOptions {
  /**
   * Controlled set of found POI IDs managed by a parent/host application.
   * When provided, internal storage is bypassed and `onFoundChange` handles updates.
   */
  controlledFoundIds?: ReadonlySet<string>;
  /**
   * Optional initial found POI IDs when operating in uncontrolled mode.
   */
  initialFoundIds?: Iterable<string>;
  /**
   * Persistence adapter used in uncontrolled mode. Defaults to localStorage.
   * Pass `null` to disable persistence and keep state in-memory only.
   */
  storageAdapter?: PoiFoundStorageAdapter | null;
  /**
   * Callback fired whenever a marker is marked or unmarked as found.
   */
  onFoundChange?: (event: FoundPoiChangeEvent) => void;
  /**
   * Emits DOM CustomEvents (`vicebound:poi-found-changed`) and parent iframe
   * postMessages (`VICEBOUND_POI_FOUND_CHANGED`), and listens for host sync
   * messages (`VICEBOUND_SYNC_FOUND_POIS`, `VICEBOUND_SET_POI_FOUND`).
   * Defaults to `true`.
   */
  enableBridgeEvents?: boolean;
}

export interface UseFoundPoisResult {
  foundIds: ReadonlySet<string>;
  foundCount: number;
  isFound: (poiId: string | null | undefined) => boolean;
  setFound: (poiId: string, nextFound: boolean, marker?: PoiMarker) => void;
  toggleFound: (markerOrId: PoiMarker | string) => boolean;
  clearAllFound: () => void;
  replaceFoundIds: (ids: Iterable<string>) => void;
}

export function normalizeFoundPoiIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed.length > 0 && !seen.has(trimmed)) {
        seen.add(trimmed);
        normalized.push(trimmed);
      }
    } else if (typeof item === 'number' && Number.isFinite(item)) {
      const str = String(item);
      if (!seen.has(str)) {
        seen.add(str);
        normalized.push(str);
      }
    }
  }
  return normalized;
}

export function createLocalStorageFoundAdapter(
  storageKey: string = DEFAULT_FOUND_POIS_STORAGE_KEY,
): PoiFoundStorageAdapter {
  return {
    load: () => {
      if (typeof window === 'undefined') return [];
      try {
        const raw = window.localStorage.getItem(storageKey);
        if (!raw) return [];
        return normalizeFoundPoiIds(JSON.parse(raw));
      } catch {
        return [];
      }
    },
    save: (foundIds) => {
      if (typeof window === 'undefined') return;
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(foundIds));
      } catch {
        // Ignore storage quota or private-browsing errors gracefully
      }
    },
  };
}

export function createInMemoryFoundAdapter(
  seedIds: Iterable<string> = [],
): PoiFoundStorageAdapter {
  let stored = normalizeFoundPoiIds(Array.from(seedIds));
  return {
    load: () => stored,
    save: (foundIds) => {
      stored = [...foundIds];
    },
  };
}

function isPromiseLike<T>(value: T | Promise<T>): value is Promise<T> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Promise<T>).then === 'function'
  );
}

function dispatchBridgeChange(event: FoundPoiChangeEvent): void {
  if (typeof window === 'undefined') return;

  const payload: FoundPoiBridgePayload = {
    poiId: event.poiId,
    isFound: event.isFound,
    foundIds: Array.from(event.foundIds),
    categoryId: event.marker?.metadata?.categoryId ?? null,
    regionId: event.marker?.metadata?.regionId ?? null,
    title: event.marker?.label,
  };

  try {
    window.dispatchEvent(
      new CustomEvent<FoundPoiBridgePayload>(FOUND_POI_CHANGED_EVENT, {
        detail: payload,
      }),
    );
  } catch {
    // Ignore CustomEvent failures in constrained environments
  }

  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {
          type: FOUND_POI_BRIDGE_OUTBOUND_TYPE,
          payload,
        },
        '*',
      );
    }
  } catch {
    // Ignore cross-origin postMessage restrictions
  }
}

/**
 * Reusable hook managing POI "found" state with pluggable storage, controlled/uncontrolled
 * support, and window/iframe bridge events for seamless integration with the main VICEBOUND app.
 */
export function useFoundPois(
  options: UseFoundPoisOptions = {},
): UseFoundPoisResult {
  const {
    controlledFoundIds,
    initialFoundIds,
    storageAdapter,
    onFoundChange,
    enableBridgeEvents = true,
  } = options;

  const isControlled = controlledFoundIds !== undefined;

  const resolvedAdapter = useMemo<PoiFoundStorageAdapter | null>(() => {
    if (isControlled) return null;
    if (storageAdapter === null) return null;
    return storageAdapter ?? createLocalStorageFoundAdapter();
  }, [isControlled, storageAdapter]);

  const [internalFoundIds, setInternalFoundIds] = useState<Set<string>>(() => {
    if (isControlled) {
      return new Set();
    }
    if (resolvedAdapter) {
      try {
        const initialLoad = resolvedAdapter.load();
        if (!isPromiseLike(initialLoad)) {
          return new Set(normalizeFoundPoiIds(initialLoad));
        }
      } catch {
        // Fall through to initialFoundIds
      }
    }
    return new Set(
      initialFoundIds ? normalizeFoundPoiIds(Array.from(initialFoundIds)) : [],
    );
  });

  const activeFoundIds = isControlled ? controlledFoundIds : internalFoundIds;
  const activeFoundIdsRef = useRef<ReadonlySet<string>>(activeFoundIds);
  activeFoundIdsRef.current = activeFoundIds;

  const onFoundChangeRef = useRef(onFoundChange);
  onFoundChangeRef.current = onFoundChange;

  const hasLocalEditsRef = useRef(false);

  // Support async storage adapters (e.g., IndexedDB, SQLite, or remote user sync)
  useEffect(() => {
    if (isControlled || !resolvedAdapter) return;
    let cancelled = false;

    try {
      const result = resolvedAdapter.load();
      if (isPromiseLike(result)) {
        result
          .then((loaded) => {
            if (cancelled) return;
            const normalized = normalizeFoundPoiIds(loaded);
            setInternalFoundIds((prev) => {
              if (!hasLocalEditsRef.current) {
                return new Set(normalized);
              }
              const merged = new Set(normalized);
              prev.forEach((id) => merged.add(id));
              return merged;
            });
          })
          .catch(() => {
            // Keep existing state on async load failure
          });
      }
    } catch {
      // Ignore load errors
    }

    return () => {
      cancelled = true;
    };
  }, [isControlled, resolvedAdapter]);

  const persistIds = useCallback(
    (nextSet: ReadonlySet<string>) => {
      if (!resolvedAdapter) return;
      try {
        void resolvedAdapter.save(Array.from(nextSet));
      } catch {
        // Ignore persistence errors
      }
    },
    [resolvedAdapter],
  );

  const setFound = useCallback(
    (poiId: string, nextFound: boolean, marker?: PoiMarker) => {
      const normalizedId = String(poiId).trim();
      if (!normalizedId) return;

      const currentSet = activeFoundIdsRef.current;
      const alreadyFound = currentSet.has(normalizedId);
      if (alreadyFound === nextFound) return;

      const nextSet = new Set(currentSet);
      if (nextFound) {
        nextSet.add(normalizedId);
      } else {
        nextSet.delete(normalizedId);
      }

      if (!isControlled) {
        hasLocalEditsRef.current = true;
        setInternalFoundIds(nextSet);
        persistIds(nextSet);
      }

      const changeEvent: FoundPoiChangeEvent = {
        poiId: normalizedId,
        isFound: nextFound,
        foundIds: nextSet,
        marker,
      };

      onFoundChangeRef.current?.(changeEvent);

      if (enableBridgeEvents) {
        dispatchBridgeChange(changeEvent);
      }
    },
    [isControlled, persistIds, enableBridgeEvents],
  );

  const toggleFound = useCallback(
    (markerOrId: PoiMarker | string): boolean => {
      const marker = typeof markerOrId === 'string' ? undefined : markerOrId;
      const poiId = typeof markerOrId === 'string' ? markerOrId : markerOrId.id;
      const nextFound = !activeFoundIdsRef.current.has(poiId);
      setFound(poiId, nextFound, marker);
      return nextFound;
    },
    [setFound],
  );

  const isFound = useCallback(
    (poiId: string | null | undefined): boolean => {
      if (!poiId) return false;
      return activeFoundIds.has(poiId);
    },
    [activeFoundIds],
  );

  const replaceFoundIds = useCallback(
    (ids: Iterable<string>) => {
      if (isControlled) return;
      hasLocalEditsRef.current = true;
      const nextSet = new Set(normalizeFoundPoiIds(Array.from(ids)));
      setInternalFoundIds(nextSet);
      persistIds(nextSet);
    },
    [isControlled, persistIds],
  );

  const clearAllFound = useCallback(() => {
    if (isControlled) return;
    hasLocalEditsRef.current = true;
    const empty = new Set<string>();
    setInternalFoundIds(empty);
    persistIds(empty);
  }, [isControlled, persistIds]);

  // Listen for host app postMessage synchronization when embedded in iframe / WebView
  useEffect(() => {
    if (!enableBridgeEvents || typeof window === 'undefined') return;

    const handleMessage = (event: MessageEvent) => {
      const data = event.data;
      if (typeof data !== 'object' || data === null) return;
      const msg = data as { type?: unknown; payload?: unknown };

      if (msg.type === FOUND_POI_BRIDGE_SYNC_TYPE && !isControlled) {
        const payload = msg.payload as { foundIds?: unknown } | undefined;
        if (payload && Array.isArray(payload.foundIds)) {
          hasLocalEditsRef.current = true;
          const nextSet = new Set(normalizeFoundPoiIds(payload.foundIds));
          setInternalFoundIds(nextSet);
          persistIds(nextSet);
        }
      } else if (msg.type === FOUND_POI_BRIDGE_SET_TYPE) {
        const payload = msg.payload as
          | { poiId?: unknown; isFound?: unknown }
          | undefined;
        if (
          payload &&
          (typeof payload.poiId === 'string' || typeof payload.poiId === 'number') &&
          typeof payload.isFound === 'boolean'
        ) {
          setFound(String(payload.poiId), payload.isFound);
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
    };
  }, [enableBridgeEvents, isControlled, persistIds, setFound]);

  return {
    foundIds: activeFoundIds,
    foundCount: activeFoundIds.size,
    isFound,
    setFound,
    toggleFound,
    clearAllFound,
    replaceFoundIds,
  };
}
