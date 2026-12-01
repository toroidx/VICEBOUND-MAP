import type { PoiMarker } from './types';

export interface PoiSearchEntry {
  marker: PoiMarker;
  categoryIdKey: number;
  titleLower: string;
  categoryNameLower: string;
  categoryGroupLower: string;
  descriptionLower: string;
  tagsLower: string;
}

export interface PoiSearchResult {
  results: readonly PoiMarker[];
  totalMatches: number;
  hasMore: boolean;
}

interface ScoredMatch {
  marker: PoiMarker;
  titleLower: string;
  score: number;
}

export const DEFAULT_POI_SEARCH_LIMIT = 20;

function extractTagsLower(tags: unknown): string {
  if (!Array.isArray(tags) || tags.length === 0) return '';
  const parts: string[] = [];
  for (let i = 0; i < tags.length; i += 1) {
    const tag = tags[i];
    if (typeof tag === 'string') {
      const trimmed = tag.trim().toLowerCase();
      if (trimmed.length > 0) parts.push(trimmed);
    } else if (typeof tag === 'number' && Number.isFinite(tag)) {
      parts.push(String(tag));
    }
  }
  return parts.join(' ');
}

/**
 * Builds a pre-normalized in-memory index once per dataset load so keystroke
 * filtering over all 4,071 markers avoids repeated string allocations.
 */
export function buildPoiSearchIndex(
  markers: readonly PoiMarker[],
): readonly PoiSearchEntry[] {
  const index: PoiSearchEntry[] = new Array(markers.length);

  for (let i = 0; i < markers.length; i += 1) {
    const marker = markers[i];
    const meta = marker.metadata;
    const category = meta?.category;
    const rawDesc =
      typeof meta?.raw.description === 'string'
        ? meta.raw.description.trim().toLowerCase()
        : '';
    const title = (marker.label ?? category?.name ?? '').trim().toLowerCase();
    const categoryName = (category?.name ?? marker.category ?? '')
      .trim()
      .toLowerCase();
    const categoryGroup = (category?.group ?? '').trim().toLowerCase();
    const categoryId = meta?.categoryId;

    index[i] = {
      marker,
      categoryIdKey:
        typeof categoryId === 'number' && Number.isFinite(categoryId)
          ? categoryId
          : -1,
      titleLower: title,
      categoryNameLower: categoryName,
      categoryGroupLower: categoryGroup,
      descriptionLower: rawDesc,
      tagsLower: extractTagsLower(meta?.raw.tags),
    };
  }

  return index;
}

/**
 * Searches the precomputed POI index using case-insensitive partial matching
 * across title, category name, category group, description, and tags while
 * strictly respecting disabled category filters.
 */
export function searchPoiIndex(options: {
  index: readonly PoiSearchEntry[];
  query: string;
  disabledCategoryIds: ReadonlySet<number>;
  limit?: number;
}): PoiSearchResult {
  const normalizedQuery = options.query.trim().toLowerCase();
  if (normalizedQuery.length === 0 || options.index.length === 0) {
    return { results: [], totalMatches: 0, hasMore: false };
  }

  const limit = Math.max(1, options.limit ?? DEFAULT_POI_SEARCH_LIMIT);
  const terms = normalizedQuery.split(/\s+/).filter((t) => t.length > 0);
  const scored: ScoredMatch[] = [];

  for (let i = 0; i < options.index.length; i += 1) {
    const entry = options.index[i];
    if (options.disabledCategoryIds.has(entry.categoryIdKey)) {
      continue;
    }

    let allTermsMatch = true;
    let termsInTitle = 0;

    for (let t = 0; t < terms.length; t += 1) {
      const term = terms[t];
      const inTitle = entry.titleLower.includes(term);
      if (inTitle) {
        termsInTitle += 1;
        continue;
      }
      if (
        entry.categoryNameLower.includes(term) ||
        entry.categoryGroupLower.includes(term) ||
        entry.descriptionLower.includes(term) ||
        (entry.tagsLower.length > 0 && entry.tagsLower.includes(term))
      ) {
        continue;
      }
      allTermsMatch = false;
      break;
    }

    if (!allTermsMatch) {
      continue;
    }

    let score = 0;
    if (entry.titleLower === normalizedQuery) {
      score += 120;
    } else if (entry.titleLower.startsWith(normalizedQuery)) {
      score += 75;
    } else if (entry.titleLower.includes(normalizedQuery)) {
      score += 48;
    }

    if (termsInTitle === terms.length) {
      score += 24;
    } else if (termsInTitle > 0) {
      score += 10 * termsInTitle;
    }

    if (entry.categoryNameLower.startsWith(normalizedQuery)) {
      score += 32;
    } else if (entry.categoryNameLower.includes(normalizedQuery)) {
      score += 20;
    }

    if (entry.categoryGroupLower.includes(normalizedQuery)) {
      score += 12;
    }

    if (entry.tagsLower.length > 0 && entry.tagsLower.includes(normalizedQuery)) {
      score += 9;
    }

    if (entry.descriptionLower.includes(normalizedQuery)) {
      score += 6;
    }

    scored.push({
      marker: entry.marker,
      titleLower: entry.titleLower,
      score,
    });
  }

  scored.sort(
    (a, b) =>
      b.score - a.score || a.titleLower.localeCompare(b.titleLower),
  );

  const totalMatches = scored.length;
  const slicedCount = Math.min(limit, totalMatches);
  const results: PoiMarker[] = new Array(slicedCount);
  for (let i = 0; i < slicedCount; i += 1) {
    results[i] = scored[i].marker;
  }

  return {
    results,
    totalMatches,
    hasMore: totalMatches > slicedCount,
  };
}
