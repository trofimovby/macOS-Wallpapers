import type { Preview } from './types';

/** Join a base (with or without trailing slash) and a path segment. */
export function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

/** URL of an original file; each path segment is percent-encoded (spaces, &). */
export function originalUrl(base: string, file: string): string {
  return joinUrl(base, file.split('/').map(encodeURIComponent).join('/'));
}

export function srcset(base: string, previews: readonly Preview[]): string {
  // Previews are capped at the original width, so drop duplicates.
  const seen = new Set<number>();
  return previews
    .filter((p) => (seen.has(p.width) ? false : (seen.add(p.width), true)))
    .map((p) => `${joinUrl(base, p.src)} ${p.width}w`)
    .join(', ');
}

/** Smallest preview at least `minWidth` wide (falls back to the largest). */
export function pickPreview(previews: readonly Preview[], minWidth: number): Preview {
  if (previews.length === 0) throw new Error('Wallpaper has no previews');
  const sorted = [...previews].sort((a, b) => a.width - b.width);
  return sorted.find((p) => p.width >= minWidth) ?? sorted[sorted.length - 1]!;
}
