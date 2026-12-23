import type { Wallpaper } from './types';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1000) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 'B';
  for (const u of units) {
    if (value < 1000) break;
    value /= 1000;
    unit = u;
  }
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${unit}`;
}

export function formatResolution(width: number, height: number): string {
  return `${width} × ${height}`;
}

/** Apple's official product name for a given version key (e.g. "10.4"). */
export function osFamily(key: string): string {
  const [major = 0, minor = 0] = key.split('.').map(Number);
  if (major === 10 && minor <= 7) return 'Mac OS X';
  if (major === 10 && minor <= 11) return 'OS X';
  return 'macOS';
}

export function versionText(w: Pick<Wallpaper, 'version'>): string {
  if (!w.version) return 'Bundled picture';
  return `${osFamily(w.version.key)} ${w.version.name}`;
}

export function shortMeta(w: Wallpaper): string {
  return `${versionText(w)} · ${formatResolution(w.width, w.height)}`;
}

export function pluralize(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
