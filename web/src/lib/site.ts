import catalogJson from '../data/catalog.json';
import type { Catalog } from './types';

export const catalog = catalogJson as Catalog;

export const REPO = 'trofimovby/macOS-Wallpapers';
export const REPO_URL = `https://github.com/${REPO}`;
export const UPSTREAM_URL = 'https://github.com/LAYTAT/macOS-Wallpapers';
export const SOURCE_512 = 'https://512pixels.net/projects/default-mac-wallpapers-in-5k/';

/** Base URL for original files. Never bundled into the Pages artifact. */
export function originalsBase(): string {
  if (import.meta.env.DEV) return `${import.meta.env.BASE_URL.replace(/\/$/, '')}/__originals/`;
  return import.meta.env.PUBLIC_ORIGINALS_BASE ?? `https://raw.githubusercontent.com/${REPO}/main/`;
}
