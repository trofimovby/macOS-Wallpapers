export const FAVORITES_KEY = 'macos-wallpapers:favorites:v1';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function safeStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null; // e.g. Safari with storage disabled
  }
}

export function loadFavorites(storage: StorageLike | null = safeStorage()): Set<string> {
  if (!storage) return new Set();
  try {
    const raw = storage.getItem(FAVORITES_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((v) => typeof v === 'string') : []);
  } catch {
    return new Set();
  }
}

export function saveFavorites(
  favorites: ReadonlySet<string>,
  storage: StorageLike | null = safeStorage(),
): void {
  try {
    storage?.setItem(FAVORITES_KEY, JSON.stringify([...favorites]));
  } catch {
    /* quota or privacy mode — favorites stay in memory for this session */
  }
}

/** Toggle an id in place and persist. Returns the new favorite state. */
export function toggleFavorite(
  favorites: Set<string>,
  id: string,
  storage: StorageLike | null = safeStorage(),
): boolean {
  const next = !favorites.has(id);
  if (next) favorites.add(id);
  else favorites.delete(id);
  saveFavorites(favorites, storage);
  return next;
}

/** Drop ids that no longer exist in the catalog. */
export function pruneFavorites(favorites: Set<string>, validIds: ReadonlySet<string>): boolean {
  let changed = false;
  for (const id of favorites) {
    if (!validIds.has(id)) {
      favorites.delete(id);
      changed = true;
    }
  }
  return changed;
}
