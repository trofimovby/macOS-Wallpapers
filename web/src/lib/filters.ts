import type { Wallpaper } from './types';

export type SortKey = 'newest' | 'oldest' | 'resolution' | 'name';

export const SORT_LABELS: Record<SortKey, string> = {
  newest: 'Newest',
  oldest: 'Oldest',
  resolution: 'Resolution',
  name: 'Name',
};

/** Facets are multi-select; values inside one facet are OR-ed, facets are AND-ed. */
export const FACETS = [
  'version',
  'year',
  'resolution',
  'aspect',
  'tone',
  'category',
  'collection',
] as const;
export type Facet = (typeof FACETS)[number];

export interface FilterState {
  query: string;
  facets: Record<Facet, Set<string>>;
  favoritesOnly: boolean;
  sort: SortKey;
}

export function createFilterState(): FilterState {
  return {
    query: '',
    facets: Object.fromEntries(FACETS.map((f) => [f, new Set<string>()])) as Record<
      Facet,
      Set<string>
    >,
    favoritesOnly: false,
    sort: 'newest',
  };
}

/** The value a wallpaper has for a facet, or null when it is unknown. */
export function facetValue(w: Wallpaper, facet: Facet): string | null {
  switch (facet) {
    case 'version':
      return w.version?.key ?? null;
    case 'year':
      return w.year === null ? null : String(w.year);
    case 'resolution':
      return w.resolution;
    case 'aspect':
      return w.aspectLabel;
    case 'tone':
      return w.tone;
    case 'category':
      return w.category;
    case 'collection':
      return w.collection;
  }
}

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9.&]+/g, ' ')
    .trim();
}

export function searchText(w: Wallpaper): string {
  return normalize(
    [
      w.title,
      w.file,
      w.version ? `macos ${w.version.label} ${w.version.name}` : 'bundled desktop picture',
      w.year ?? '',
      w.category ?? '',
      w.group ?? '',
      w.resolution,
      w.aspectLabel,
      w.format,
      w.tone,
      w.dynamic ? 'dynamic' : '',
      `${w.width}x${w.height}`,
    ].join(' '),
  );
}

const searchCache = new WeakMap<Wallpaper, string>();
function cachedSearchText(w: Wallpaper): string {
  let text = searchCache.get(w);
  if (text === undefined) {
    text = searchText(w);
    searchCache.set(w, text);
  }
  return text;
}

export function matchesQuery(w: Wallpaper, query: string): boolean {
  const tokens = normalize(query).split(' ').filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = cachedSearchText(w);
  return tokens.every((t) => haystack.includes(t));
}

export function matches(w: Wallpaper, state: FilterState, favorites: ReadonlySet<string>): boolean {
  if (state.favoritesOnly && !favorites.has(w.id)) return false;
  for (const facet of FACETS) {
    const selected = state.facets[facet];
    if (selected.size === 0) continue;
    const value = facetValue(w, facet);
    if (value === null || !selected.has(value)) return false;
  }
  return matchesQuery(w, state.query);
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

export function comparator(sort: SortKey): (a: Wallpaper, b: Wallpaper) => number {
  switch (sort) {
    case 'newest':
      return (a, b) => a.order - b.order;
    case 'oldest':
      // Undated bundled pictures always stay after the dated system wallpapers.
      return (a, b) => {
        const ab = a.version ? 0 : 1;
        const bb = b.version ? 0 : 1;
        if (ab !== bb) return ab - bb;
        return ab === 0 ? b.order - a.order : a.order - b.order;
      };
    case 'resolution':
      return (a, b) => b.width * b.height - a.width * a.height || a.order - b.order;
    case 'name':
      return (a, b) => collator.compare(a.title, b.title) || b.width - a.width;
  }
}

export function applyFilters(
  items: readonly Wallpaper[],
  state: FilterState,
  favorites: ReadonlySet<string>,
): Wallpaper[] {
  return items.filter((w) => matches(w, state, favorites)).sort(comparator(state.sort));
}

export function activeFilterCount(state: FilterState): number {
  return FACETS.reduce((n, f) => n + state.facets[f].size, 0);
}

export function isDefaultState(state: FilterState): boolean {
  return (
    !state.query.trim() &&
    !state.favoritesOnly &&
    state.sort === 'newest' &&
    activeFilterCount(state) === 0
  );
}

export interface FacetOption {
  value: string;
  label: string;
  count: number;
}

const CATEGORY_LABELS: Record<string, string> = {
  nature: 'Nature',
  city: 'Cities',
  space: 'Space',
  abstract: 'Abstract',
};
const TONE_LABELS: Record<string, string> = { light: 'Light', dark: 'Dark' };
const COLLECTION_LABELS: Record<string, string> = {
  system: 'macOS defaults',
  bundled: 'Bundled pictures',
};
const RESOLUTION_ORDER = ['6K', '5K', '4K', '< 4K'];
const ASPECT_ORDER = ['16:9', '16:10', '4:3', '1:1'];

/**
 * Build the option list for a facet from the catalog. Only values that
 * actually exist are offered, so empty categories never appear.
 */
export function facetOptions(items: readonly Wallpaper[], facet: Facet): FacetOption[] {
  const counts = new Map<string, { count: number; sample: Wallpaper }>();
  for (const w of items) {
    const v = facetValue(w, facet);
    if (v === null) continue;
    const entry = counts.get(v);
    if (entry) entry.count++;
    else counts.set(v, { count: 1, sample: w });
  }
  const options = [...counts.entries()].map(([value, { count, sample }]) => ({
    value,
    count,
    label: facetLabel(facet, value, sample),
  }));

  const rank = (list: string[], v: string) => {
    const i = list.indexOf(v);
    return i === -1 ? list.length : i;
  };
  switch (facet) {
    case 'version':
      return options.sort((a, b) => versionNumber(b.value) - versionNumber(a.value));
    case 'year':
      return options.sort((a, b) => Number(b.value) - Number(a.value));
    case 'resolution':
      return options.sort(
        (a, b) => rank(RESOLUTION_ORDER, a.value) - rank(RESOLUTION_ORDER, b.value),
      );
    case 'aspect':
      return options.sort((a, b) => rank(ASPECT_ORDER, a.value) - rank(ASPECT_ORDER, b.value));
    default:
      return options.sort((a, b) => b.count - a.count);
  }
}

function versionNumber(key: string): number {
  const [major, minor = '0'] = key.split('.');
  return Number(major) * 100 + Number(minor);
}

export function facetLabel(facet: Facet, value: string, sample?: Wallpaper): string {
  switch (facet) {
    case 'version':
      return sample?.version ? `${sample.version.label} ${sample.version.name}` : value;
    case 'category':
      return CATEGORY_LABELS[value] ?? value;
    case 'tone':
      return TONE_LABELS[value] ?? value;
    case 'collection':
      return COLLECTION_LABELS[value] ?? value;
    default:
      return value;
  }
}
