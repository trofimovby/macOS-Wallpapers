export type Category = 'nature' | 'space' | 'abstract' | 'city';
export type Tone = 'light' | 'dark';
export type Collection = 'system' | 'bundled';

export interface Preview {
  src: string;
  width: number;
  height: number;
}

export interface MacOSVersion {
  key: string;
  label: string;
  name: string;
}

export interface Wallpaper {
  id: string;
  file: string;
  title: string;
  collection: Collection;
  group: string | null;
  version: MacOSVersion | null;
  year: number | null;
  category: Category | null;
  appearance: Tone | null;
  tone: Tone;
  toneSource: 'name' | 'measured';
  width: number;
  height: number;
  aspect: number;
  aspectLabel: string;
  resolution: string;
  format: string;
  bytes: number;
  dynamic: boolean;
  color: string;
  previews: Preview[];
  order: number;
}

export interface Catalog {
  count: number;
  items: Wallpaper[];
}
