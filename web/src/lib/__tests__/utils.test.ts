import { describe, expect, it } from 'vitest';
import { FAVORITES_KEY, loadFavorites, pruneFavorites, toggleFavorite } from '../favorites';
import { formatBytes, formatResolution, osFamily, pluralize, versionText } from '../format';
import { applyTheme, nextTheme, readTheme } from '../theme';
import { joinUrl, originalUrl, pickPreview, srcset } from '../urls';

describe('favorites', () => {
  it('persists, toggles, and prunes favorites', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };

    const favs = loadFavorites(storage);
    expect(favs.size).toBe(0);

    expect(toggleFavorite(favs, 'a', storage)).toBe(true);
    expect(toggleFavorite(favs, 'b', storage)).toBe(true);
    expect(JSON.parse(store.get(FAVORITES_KEY) ?? '[]')).toEqual(['a', 'b']);

    expect(toggleFavorite(favs, 'a', storage)).toBe(false);
    expect([...loadFavorites(storage)]).toEqual(['b']);

    expect(pruneFavorites(favs, new Set(['c']))).toBe(true);
    expect(favs.size).toBe(0);
  });
});

describe('format', () => {
  it('formats bytes, resolution, OS family, and plurals', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1_500_000)).toBe('1.5 MB');
    expect(formatResolution(6016, 3384)).toBe('6016 × 3384');
    expect(osFamily('10.4')).toBe('Mac OS X');
    expect(osFamily('10.10')).toBe('OS X');
    expect(osFamily('26')).toBe('macOS');
    expect(versionText({ version: null })).toBe('Bundled picture');
    expect(versionText({ version: { key: '26', label: '26', name: 'Tahoe' } })).toBe('macOS Tahoe');
    expect(pluralize(1, 'wallpaper')).toBe('1 wallpaper');
    expect(pluralize(124, 'wallpaper')).toBe('124 wallpapers');
  });
});

describe('urls', () => {
  it('joins URLs, encodes original paths, builds srcset and picks preview', () => {
    expect(joinUrl('/macOS-Wallpapers/', '/previews/a.webp')).toBe(
      '/macOS-Wallpapers/previews/a.webp',
    );
    expect(originalUrl('https://example.com/raw/', 'Earth and Moon.jpg')).toBe(
      'https://example.com/raw/Earth%20and%20Moon.jpg',
    );
    const previews = [
      { src: 'previews/a-480.webp', width: 480, height: 270 },
      { src: 'previews/a-960.webp', width: 960, height: 540 },
      { src: 'previews/a-1600.webp', width: 1600, height: 900 },
    ];
    expect(srcset('/base/', previews)).toBe(
      '/base/previews/a-480.webp 480w, /base/previews/a-960.webp 960w, /base/previews/a-1600.webp 1600w',
    );
    expect(pickPreview(previews, 900).width).toBe(960);
    expect(pickPreview(previews, 3000).width).toBe(1600);
  });
});

describe('theme', () => {
  it('cycles and applies theme preferences', () => {
    expect(nextTheme('system')).toBe('light');
    expect(nextTheme('light')).toBe('dark');
    expect(nextTheme('dark')).toBe('system');

    applyTheme('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(readTheme()).toBe('dark');

    applyTheme('system');
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(readTheme()).toBe('system');
  });
});
