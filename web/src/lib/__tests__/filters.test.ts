import { describe, expect, it } from 'vitest';
import {
  activeFilterCount,
  applyFilters,
  createFilterState,
  facetOptions,
  isDefaultState,
  matchesQuery,
} from '../filters';
import type { Wallpaper } from '../types';

const sample: Wallpaper[] = [
  {
    id: '26-tahoe-light',
    file: '26-Tahoe-Light-6K.png',
    title: 'Tahoe Light',
    collection: 'system',
    group: null,
    version: { key: '26', label: '26', name: 'Tahoe' },
    year: 2025,
    category: 'abstract',
    appearance: 'light',
    tone: 'light',
    toneSource: 'name',
    width: 6016,
    height: 6016,
    aspect: 1,
    aspectLabel: '1:1',
    resolution: '6K',
    format: 'PNG',
    bytes: 53_400_000,
    dynamic: false,
    color: '#5080c0',
    previews: [{ src: 'previews/26-tahoe-light-960.webp', width: 960, height: 960 }],
    order: 0,
  },
  {
    id: '10-14-night',
    file: '10-14-Night-6k.jpg',
    title: 'Mojave Night',
    collection: 'system',
    group: null,
    version: { key: '10.14', label: '10.14', name: 'Mojave' },
    year: 2018,
    category: 'nature',
    appearance: 'dark',
    tone: 'dark',
    toneSource: 'name',
    width: 6016,
    height: 3384,
    aspect: 1.7778,
    aspectLabel: '16:9',
    resolution: '6K',
    format: 'JPEG',
    bytes: 17_200_000,
    dynamic: false,
    color: '#102030',
    previews: [{ src: 'previews/10-14-night-960.webp', width: 960, height: 540 }],
    order: 1,
  },
  {
    id: 'earth-and-moon',
    file: 'Earth and Moon.jpg',
    title: 'Earth and Moon',
    collection: 'bundled',
    group: 'Space',
    version: null,
    year: null,
    category: 'space',
    appearance: null,
    tone: 'dark',
    toneSource: 'measured',
    width: 5120,
    height: 2880,
    aspect: 1.7778,
    aspectLabel: '16:9',
    resolution: '5K',
    format: 'JPEG',
    bytes: 4_000_000,
    dynamic: false,
    color: '#081020',
    previews: [{ src: 'previews/earth-and-moon-960.webp', width: 960, height: 540 }],
    order: 2,
  },
];

describe('filters', () => {
  it('returns all items in default state', () => {
    const state = createFilterState();
    expect(isDefaultState(state)).toBe(true);
    expect(activeFilterCount(state)).toBe(0);
    expect(applyFilters(sample, state, new Set()).map((w) => w.id)).toEqual([
      '26-tahoe-light',
      '10-14-night',
      'earth-and-moon',
    ]);
  });

  it('matches multi-token search across title, version, resolution and dimensions', () => {
    expect(matchesQuery(sample[0]!, 'tahoe 6k')).toBe(true);
    expect(matchesQuery(sample[1]!, '10.14 mojave')).toBe(true);
    expect(matchesQuery(sample[2]!, '5120x2880 space')).toBe(true);
    expect(matchesQuery(sample[0]!, 'mojave')).toBe(false);
  });

  it('combines facets with AND and values within one facet with OR', () => {
    const state = createFilterState();
    state.facets.tone.add('dark');
    state.facets.category.add('nature');
    state.facets.category.add('space');
    const result = applyFilters(sample, state, new Set());
    expect(result.map((w) => w.id)).toEqual(['10-14-night', 'earth-and-moon']);
    expect(activeFilterCount(state)).toBe(3);
  });

  it('filters favorites only', () => {
    const state = createFilterState();
    state.favoritesOnly = true;
    const result = applyFilters(sample, state, new Set(['earth-and-moon']));
    expect(result.map((w) => w.id)).toEqual(['earth-and-moon']);
  });

  it('sorts oldest (keeping bundled after system), resolution, and name', () => {
    const oldest = createFilterState();
    oldest.sort = 'oldest';
    expect(applyFilters(sample, oldest, new Set()).map((w) => w.id)).toEqual([
      '10-14-night',
      '26-tahoe-light',
      'earth-and-moon',
    ]);

    const res = createFilterState();
    res.sort = 'resolution';
    expect(applyFilters(sample, res, new Set()).map((w) => w.id)).toEqual([
      '26-tahoe-light',
      '10-14-night',
      'earth-and-moon',
    ]);

    const byName = createFilterState();
    byName.sort = 'name';
    expect(applyFilters(sample, byName, new Set()).map((w) => w.id)).toEqual([
      'earth-and-moon',
      '10-14-night',
      '26-tahoe-light',
    ]);
  });

  it('omits empty options from facetOptions', () => {
    const cats = facetOptions(sample, 'category').map((o) => o.value);
    expect(cats).not.toContain('city');
    expect(cats).toHaveLength(3);
  });
});
