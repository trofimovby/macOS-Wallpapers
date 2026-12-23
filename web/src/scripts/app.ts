import { downloadFile } from '../lib/download';
import { loadFavorites, pruneFavorites, saveFavorites, toggleFavorite } from '../lib/favorites';
import {
  activeFilterCount,
  applyFilters,
  createFilterState,
  facetLabel,
  FACETS,
  facetValue,
  isDefaultState,
  matches,
  type Facet,
  type FilterState,
  type SortKey,
} from '../lib/filters';
import { formatBytes, formatResolution, pluralize, versionText } from '../lib/format';
import { applyTheme, nextTheme, readTheme, type ThemePreference } from '../lib/theme';
import type { Wallpaper } from '../lib/types';
import { joinUrl, originalUrl, pickPreview } from '../lib/urls';

function init(): void {
  const dataEl = document.getElementById('catalog-data');
  const galleryNode = document.getElementById('gallery');
  if (!dataEl || !galleryNode) return;
  const galleryEl: HTMLElement = galleryNode;

  const items: Wallpaper[] = JSON.parse(dataEl.textContent || '[]');
  const byId = new Map(items.map((w) => [w.id, w]));
  const base = import.meta.env.BASE_URL;
  const originals = galleryEl.dataset.originals ?? '';

  // Map card DOM nodes by wallpaper id.
  const cards = new Map<string, HTMLElement>();
  for (const el of galleryEl.querySelectorAll<HTMLElement>('.card[data-id]')) {
    const id = el.dataset.id;
    if (id) cards.set(id, el);
  }

  // Smooth image fade-in without ever trapping images invisible if JS fails.
  for (const img of galleryEl.querySelectorAll<HTMLImageElement>('.card-media img')) {
    if (!img.complete) {
      img.classList.add('is-pending');
      const done = () => img.classList.remove('is-pending');
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
    }
  }

  // State
  const state: FilterState = createFilterState();
  const favorites = loadFavorites();
  if (pruneFavorites(favorites, new Set(byId.keys()))) {
    saveFavorites(favorites);
  }
  let visible: Wallpaper[] = [...items];

  // Elements
  const toolbar = document.getElementById('toolbar');
  const searchInput = document.getElementById('search') as HTMLInputElement | null;
  const searchBox = searchInput?.closest('.search') ?? null;
  const filtersToggle = document.getElementById('filters-toggle') as HTMLButtonElement | null;
  const filtersBadge = document.getElementById('filters-badge');
  const filterPanel = document.getElementById('filter-panel');
  const filtersReset = document.getElementById('filters-reset') as HTMLButtonElement | null;
  const filtersDone = document.getElementById('filters-done') as HTMLButtonElement | null;
  const fpCount = document.getElementById('fp-count');
  const themeToggle = document.getElementById('theme-toggle') as HTMLButtonElement | null;
  const favoritesToggle = document.getElementById('favorites-toggle') as HTMLButtonElement | null;
  const favoritesCount = document.getElementById('favorites-count');
  const resultCount = document.getElementById('result-count');
  const activeChips = document.getElementById('active-chips');
  const emptyEl = document.getElementById('empty');
  const emptyText = document.getElementById('empty-text');
  const emptyReset = document.getElementById('empty-reset') as HTMLButtonElement | null;
  const toastEl = document.getElementById('toast');

  // Toast helper
  let toastTimer: number | undefined;
  function showToast(message: string): void {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.hidden = true;
    }, 3200);
  }

  // Toolbar scroll hairline
  const onScroll = () => {
    toolbar?.classList.toggle('is-scrolled', window.scrollY > 4);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Theme switcher
  let themePref: ThemePreference = readTheme();
  function syncThemeUI(): void {
    if (!themeToggle) return;
    themeToggle.dataset.pref = themePref;
    const label = `Theme: ${themePref}`;
    themeToggle.setAttribute('aria-label', label);
    themeToggle.title = label;
  }
  syncThemeUI();
  themeToggle?.addEventListener('click', () => {
    themePref = nextTheme(themePref);
    applyTheme(themePref);
    syncThemeUI();
  });

  // Favorites UI sync
  function syncFavoritesUI(pulsedId?: string): void {
    if (favoritesCount) {
      favoritesCount.hidden = favorites.size === 0;
      favoritesCount.textContent = String(favorites.size);
    }
    if (favoritesToggle) {
      favoritesToggle.setAttribute('aria-pressed', String(state.favoritesOnly));
    }
    for (const btn of galleryEl.querySelectorAll<HTMLButtonElement>('[data-fav]')) {
      const id = btn.dataset.fav;
      if (!id) continue;
      const isFav = favorites.has(id);
      const w = byId.get(id);
      btn.setAttribute('aria-pressed', String(isFav));
      if (w) {
        btn.setAttribute(
          'aria-label',
          isFav ? `Remove ${w.title} from favorites` : `Add ${w.title} to favorites`,
        );
      }
      if (pulsedId === id) {
        btn.classList.remove('pulse');
        void btn.offsetWidth;
        btn.classList.add('pulse');
      }
    }
    if (lbCurrent) syncLightboxFav(lbCurrent);
  }

  // Filter panel open/close
  function setFilterPanelOpen(open: boolean): void {
    if (!filterPanel || !filtersToggle) return;
    filterPanel.hidden = !open;
    filtersToggle.setAttribute('aria-expanded', String(open));
    if (open) updateFacetCounts();
  }

  filtersToggle?.addEventListener('click', (e) => {
    e.stopPropagation();
    setFilterPanelOpen(filterPanel?.hidden ?? false);
  });
  filtersDone?.addEventListener('click', () => setFilterPanelOpen(false));
  document.addEventListener('click', (e) => {
    if (!filterPanel || filterPanel.hidden) return;
    const target = e.target as Node;
    if (!filterPanel.contains(target) && !filtersToggle?.contains(target)) {
      setFilterPanelOpen(false);
    }
  });

  // Cross-faceted option counts inside the filter panel
  function updateFacetCounts(): void {
    if (!filterPanel) return;
    for (const facet of FACETS) {
      const relaxed: FilterState = {
        ...state,
        facets: { ...state.facets, [facet]: new Set<string>() },
      };
      const counts = new Map<string, number>();
      for (const w of items) {
        if (!matches(w, relaxed, favorites)) continue;
        const val = facetValue(w, facet);
        if (val !== null) counts.set(val, (counts.get(val) ?? 0) + 1);
      }
      for (const chip of filterPanel.querySelectorAll<HTMLButtonElement>(
        `.chip[data-facet="${facet}"]`,
      )) {
        const val = chip.dataset.value ?? '';
        const count = counts.get(val) ?? 0;
        const countEl = chip.querySelector('[data-count]');
        if (countEl) countEl.textContent = String(count);
        chip.classList.toggle('is-empty', count === 0);
      }
    }
  }

  // Render active filter chips below the toolbar
  function renderActiveChips(): void {
    if (!activeChips) return;
    activeChips.replaceChildren();

    const addChip = (label: string, onRemove: () => void, isClear = false) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = isClear ? 'active-chip is-clear' : 'active-chip';
      btn.textContent = label;
      if (!isClear) {
        const x = document.createElement('span');
        x.setAttribute('aria-hidden', 'true');
        x.textContent = ' ×';
        btn.append(x);
        btn.setAttribute('aria-label', `Remove filter: ${label}`);
      }
      btn.addEventListener('click', onRemove);
      activeChips.append(btn);
    };

    if (state.favoritesOnly) {
      addChip('Favorites', () => {
        state.favoritesOnly = false;
        render();
      });
    }
    for (const facet of FACETS) {
      for (const val of state.facets[facet]) {
        const chipEl = filterPanel?.querySelector<HTMLButtonElement>(
          `.chip[data-facet="${facet}"][data-value="${CSS.escape(val)}"]`,
        );
        const label = chipEl?.dataset.label ?? facetLabel(facet, val);
        addChip(label, () => {
          state.facets[facet].delete(val);
          render();
        });
      }
    }
    if (activeChips.childElementCount > 0 || state.query.trim()) {
      addChip('Clear all', resetAll, true);
    }
  }

  function resetAll(): void {
    state.query = '';
    state.favoritesOnly = false;
    state.sort = 'newest';
    for (const f of FACETS) state.facets[f].clear();
    if (searchInput) searchInput.value = '';
    searchBox?.classList.remove('has-value');
    render();
  }

  // Core render: filter, sort, reorder DOM and update counts
  function render(): void {
    visible = applyFilters(items, state, favorites);
    const visibleIds = new Set(visible.map((w) => w.id));

    // Toggle visibility and append visible cards in sorted order
    for (const [id, card] of cards) {
      card.hidden = !visibleIds.has(id);
    }
    const frag = document.createDocumentFragment();
    for (const w of visible) {
      const card = cards.get(w.id);
      if (card) frag.append(card);
    }
    galleryEl.append(frag);

    // Sync filter panel controls
    const fCount = activeFilterCount(state);
    if (filtersBadge) {
      filtersBadge.hidden = fCount === 0;
      filtersBadge.textContent = String(fCount);
    }
    if (fpCount) fpCount.textContent = String(visible.length);
    if (filterPanel) {
      for (const chip of filterPanel.querySelectorAll<HTMLButtonElement>('.chip[data-facet]')) {
        const f = chip.dataset.facet as Facet;
        const v = chip.dataset.value ?? '';
        chip.setAttribute('aria-pressed', String(state.facets[f].has(v)));
      }
      for (const seg of filterPanel.querySelectorAll<HTMLButtonElement>('.seg[data-sort]')) {
        seg.setAttribute('aria-checked', String(seg.dataset.sort === state.sort));
      }
      if (!filterPanel.hidden) updateFacetCounts();
    }

    // Status line & empty state
    if (resultCount) {
      resultCount.textContent = isDefaultState(state)
        ? pluralize(items.length, 'wallpaper')
        : `${visible.length} of ${items.length} wallpapers`;
    }
    renderActiveChips();
    syncFavoritesUI();

    const isEmpty = visible.length === 0;
    if (emptyEl) emptyEl.hidden = !isEmpty;
    if (emptyText && isEmpty) {
      emptyText.textContent =
        state.favoritesOnly && favorites.size === 0
          ? 'No favorites yet. Tap the heart on any wallpaper to save it.'
          : 'Try a different search or clear the active filters.';
    }
  }

  // Search events
  searchInput?.addEventListener('input', () => {
    state.query = searchInput.value;
    searchBox?.classList.toggle('has-value', state.query.length > 0);
    render();
  });
  searchInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && searchInput.value) {
      e.preventDefault();
      searchInput.value = '';
      state.query = '';
      searchBox?.classList.remove('has-value');
      render();
    }
  });

  // Filter panel interactions
  filterPanel?.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!target) return;
    if (target.dataset.sort) {
      state.sort = target.dataset.sort as SortKey;
      render();
      return;
    }
    if (target.dataset.facet && target.dataset.value) {
      const facet = target.dataset.facet as Facet;
      const val = target.dataset.value;
      if (state.facets[facet].has(val)) state.facets[facet].delete(val);
      else state.facets[facet].add(val);
      render();
    }
  });

  filtersReset?.addEventListener('click', resetAll);
  emptyReset?.addEventListener('click', resetAll);

  favoritesToggle?.addEventListener('click', () => {
    state.favoritesOnly = !state.favoritesOnly;
    render();
  });

  // Download handler with progress ring and error fallback
  const activeDownloads = new WeakSet<HTMLElement>();
  async function handleDownload(btn: HTMLElement, w: Wallpaper): Promise<void> {
    if (activeDownloads.has(btn)) return;
    activeDownloads.add(btn);
    btn.classList.remove('is-done');
    btn.classList.add('is-loading', 'is-indeterminate');
    btn.style.setProperty('--p', '0');

    const url = originalUrl(originals, w.file);
    try {
      const result = await downloadFile(url, w.file, (loaded, total) => {
        if (total && total > 0) {
          btn.classList.remove('is-indeterminate');
          btn.style.setProperty('--p', String(Math.min(1, loaded / total)));
        }
      });
      btn.classList.remove('is-loading', 'is-indeterminate');
      btn.classList.add('is-done');
      showToast(
        result === 'saved'
          ? `Downloaded ${w.file} (${formatBytes(w.bytes)})`
          : `Opened ${w.file} in a new tab`,
      );
      window.setTimeout(() => btn.classList.remove('is-done'), 2000);
    } catch {
      btn.classList.remove('is-loading', 'is-indeterminate');
      showToast(`Could not download ${w.file}`);
    } finally {
      activeDownloads.delete(btn);
    }
  }

  // Gallery click delegation (open lightbox, favorite, download)
  galleryEl.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;

    const favBtn = target.closest<HTMLButtonElement>('[data-fav]');
    if (favBtn?.dataset.fav) {
      const id = favBtn.dataset.fav;
      const added = toggleFavorite(favorites, id);
      const w = byId.get(id);
      if (state.favoritesOnly) render();
      else syncFavoritesUI(id);
      if (w)
        showToast(added ? `Added ${w.title} to favorites` : `Removed ${w.title} from favorites`);
      return;
    }

    const dlBtn = target.closest<HTMLAnchorElement>('[data-download]');
    if (dlBtn?.dataset.download) {
      e.preventDefault();
      const w = byId.get(dlBtn.dataset.download);
      if (w) void handleDownload(dlBtn, w);
      return;
    }

    const openBtn = target.closest<HTMLButtonElement>('[data-open]');
    if (openBtn?.dataset.open) {
      openLightbox(openBtn.dataset.open, openBtn);
    }
  });

  // ───────────────────────── Lightbox ─────────────────────────
  const dialog = document.getElementById('lightbox') as HTMLDialogElement | null;
  const lbStage = document.getElementById('lb-stage');
  const lbImg = document.getElementById('lb-img') as HTMLImageElement | null;
  const lbTitle = document.getElementById('lb-title');
  const lbMeta = document.getElementById('lb-meta');
  const lbCounter = document.getElementById('lb-counter');
  const lbLoading = document.getElementById('lb-loading');
  const lbLoadingText = document.getElementById('lb-loading-text');
  const lbPrev = dialog?.querySelector<HTMLButtonElement>('[data-lb="prev"]') ?? null;
  const lbNext = dialog?.querySelector<HTMLButtonElement>('[data-lb="next"]') ?? null;
  const lbFav = dialog?.querySelector<HTMLButtonElement>('[data-lb="fav"]') ?? null;
  const lbDownload = dialog?.querySelector<HTMLAnchorElement>('[data-lb="download"]') ?? null;
  const lbOriginal = dialog?.querySelector<HTMLButtonElement>('[data-lb="original"]') ?? null;
  const lbZoomIn = dialog?.querySelector<HTMLButtonElement>('[data-lb="zoom-in"]') ?? null;
  const lbZoomOut = dialog?.querySelector<HTMLButtonElement>('[data-lb="zoom-out"]') ?? null;

  let lbCurrent: Wallpaper | null = null;
  let lbTrigger: HTMLElement | null = null;
  let savedScrollY = 0;
  let scale = 1;
  let panX = 0;
  let panY = 0;
  let showingOriginal = false;
  let loadToken = 0;

  function applyTransform(animate = false): void {
    if (!lbImg || !dialog) return;
    lbImg.classList.toggle('animate', animate);
    if (scale <= 1) {
      scale = 1;
      panX = 0;
      panY = 0;
    }
    lbImg.style.transform = `translate3d(${panX}px, ${panY}px, 0) scale(${scale})`;
    dialog.classList.toggle('is-zoomed', scale > 1);
    if (lbZoomOut) lbZoomOut.disabled = scale <= 1;
    if (lbZoomIn) lbZoomIn.disabled = scale >= 4;
  }

  function resetZoom(animate = false): void {
    scale = 1;
    panX = 0;
    panY = 0;
    applyTransform(animate);
  }

  function setZoom(nextScale: number, originX?: number, originY?: number, animate = true): void {
    if (!lbImg) return;
    const clamped = Math.max(1, Math.min(4, nextScale));
    if (clamped === 1) {
      resetZoom(animate);
      return;
    }
    const rect = lbImg.getBoundingClientRect();
    const cx = originX ?? rect.left + rect.width / 2;
    const cy = originY ?? rect.top + rect.height / 2;
    const ratio = clamped / scale;
    panX = cx - rect.left - (cx - rect.left) * ratio + panX;
    panY = cy - rect.top - (cy - rect.top) * ratio + panY;
    scale = clamped;
    applyTransform(animate);
  }

  function syncLightboxFav(w: Wallpaper): void {
    if (!lbFav) return;
    const isFav = favorites.has(w.id);
    lbFav.setAttribute('aria-pressed', String(isFav));
    lbFav.setAttribute(
      'aria-label',
      isFav ? `Remove ${w.title} from favorites` : `Add ${w.title} to favorites`,
    );
  }

  function currentList(): Wallpaper[] {
    return visible.length > 0 ? visible : items;
  }

  function showLightboxItem(w: Wallpaper, swapAnimation = false): void {
    if (!dialog || !lbImg) return;
    lbCurrent = w;
    showingOriginal = false;
    loadToken++;
    resetZoom(false);

    const list = currentList();
    const idx = list.findIndex((item) => item.id === w.id);

    if (lbTitle) lbTitle.textContent = w.title;
    if (lbMeta) {
      const parts = [
        versionText(w),
        formatResolution(w.width, w.height),
        w.format,
        formatBytes(w.bytes),
      ];
      if (w.dynamic) parts.push('Dynamic');
      lbMeta.textContent = parts.join(' · ');
    }
    if (lbCounter) {
      lbCounter.textContent = idx >= 0 ? `${idx + 1} / ${list.length}` : '';
    }
    if (lbPrev) lbPrev.disabled = idx <= 0;
    if (lbNext) lbNext.disabled = idx < 0 || idx >= list.length - 1;
    if (lbDownload) {
      lbDownload.href = originalUrl(originals, w.file);
      lbDownload.download = w.file;
      lbDownload.setAttribute('aria-label', `Download ${w.file} (${formatBytes(w.bytes)})`);
    }
    if (lbOriginal) {
      lbOriginal.setAttribute('aria-pressed', 'false');
      lbOriginal.disabled = w.dynamic;
      lbOriginal.title = w.dynamic
        ? 'HEIC dynamic wallpapers cannot be rendered natively in all browsers — use Download'
        : `View original (${formatBytes(w.bytes)})`;
    }
    if (lbLoading) lbLoading.hidden = true;
    syncLightboxFav(w);

    const hi = pickPreview(w.previews, 2560);
    lbImg.style.setProperty('--ph', w.color);
    lbImg.alt = `${w.title} — ${versionText(w)} wallpaper (${formatResolution(w.width, w.height)})`;
    lbImg.src = joinUrl(base, hi.src);
    if (swapAnimation) {
      lbImg.classList.remove('is-swapping');
      void lbImg.offsetWidth;
      lbImg.classList.add('is-swapping');
    }

    // Preload adjacent previews for instant next/prev
    for (const neighbor of [list[idx - 1], list[idx + 1]]) {
      if (neighbor) {
        const pre = new Image();
        pre.src = joinUrl(base, pickPreview(neighbor.previews, 2560).src);
      }
    }
  }

  function loadOriginalInLightbox(): void {
    if (!lbCurrent || !lbImg || !lbOriginal) return;
    if (showingOriginal) {
      showingOriginal = false;
      lbOriginal.setAttribute('aria-pressed', 'false');
      lbImg.src = joinUrl(base, pickPreview(lbCurrent.previews, 2560).src);
      return;
    }
    const w = lbCurrent;
    const token = ++loadToken;
    const url = originalUrl(originals, w.file);
    if (lbLoading) lbLoading.hidden = false;
    if (lbLoadingText) lbLoadingText.textContent = `Loading original (${formatBytes(w.bytes)})…`;

    const probe = new Image();
    probe.crossOrigin = 'anonymous';
    probe.onload = () => {
      if (token !== loadToken) return;
      showingOriginal = true;
      lbImg.src = url;
      lbOriginal.setAttribute('aria-pressed', 'true');
      if (lbLoading) lbLoading.hidden = true;
      showToast(`Showing original ${formatResolution(w.width, w.height)} ${w.format}`);
    };
    probe.onerror = () => {
      if (token !== loadToken) return;
      if (lbLoading) lbLoading.hidden = true;
      showToast(`Could not display original ${w.format} inline — use Download`);
    };
    probe.src = url;
  }

  function openLightbox(id: string, trigger?: HTMLElement): void {
    const w = byId.get(id);
    if (!dialog || !w) return;
    setFilterPanelOpen(false);
    savedScrollY = window.scrollY;
    lbTrigger = trigger ?? null;
    showLightboxItem(w, false);
    if (!dialog.open) dialog.showModal();
  }

  function closeLightbox(): void {
    if (!dialog || !dialog.open) return;
    dialog.close();
    lbCurrent = null;
    resetZoom(false);
    const y = savedScrollY;
    window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior });
    requestAnimationFrame(() => {
      window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior });
      lbTrigger?.focus({ preventScroll: true });
    });
  }

  function stepLightbox(delta: number): void {
    if (!lbCurrent) return;
    const list = currentList();
    const idx = list.findIndex((item) => item.id === lbCurrent?.id);
    const next = list[idx + delta];
    if (next) showLightboxItem(next, true);
  }

  dialog?.addEventListener('cancel', (e) => {
    e.preventDefault();
    closeLightbox();
  });

  dialog?.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const actionEl = target.closest<HTMLElement>('[data-lb]');
    if (actionEl) {
      const action = actionEl.dataset.lb;
      if (action === 'close') closeLightbox();
      else if (action === 'prev') stepLightbox(-1);
      else if (action === 'next') stepLightbox(1);
      else if (action === 'zoom-in') setZoom(scale + 0.75);
      else if (action === 'zoom-out') setZoom(scale - 0.75);
      else if (action === 'original') loadOriginalInLightbox();
      else if (action === 'fav' && lbCurrent) {
        const added = toggleFavorite(favorites, lbCurrent.id);
        if (state.favoritesOnly) render();
        else syncFavoritesUI(lbCurrent.id);
        showToast(
          added
            ? `Added ${lbCurrent.title} to favorites`
            : `Removed ${lbCurrent.title} from favorites`,
        );
      } else if (action === 'download' && lbCurrent) {
        e.preventDefault();
        void handleDownload(actionEl, lbCurrent);
      }
      return;
    }
    // Click on stage backdrop closes lightbox when not zoomed
    if (target === lbStage || target === dialog) {
      if (scale > 1) resetZoom(true);
      else closeLightbox();
    }
  });

  // Pointer drag to pan when zoomed, or swipe left/right when at 1x
  let dragging = false;
  let moved = false;
  let startX = 0;
  let startY = 0;
  let startPanX = 0;
  let startPanY = 0;

  lbStage?.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target !== lbImg) return;
    dragging = true;
    moved = false;
    startX = e.clientX;
    startY = e.clientY;
    startPanX = panX;
    startPanY = panY;
    lbImg?.setPointerCapture(e.pointerId);
    if (scale > 1) dialog?.classList.add('is-panning');
  });

  lbStage?.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.hypot(dx, dy) > 5) moved = true;
    if (scale > 1) {
      panX = startPanX + dx;
      panY = startPanY + dy;
      applyTransform(false);
    }
  });

  lbStage?.addEventListener('pointerup', (e) => {
    if (!dragging) return;
    dragging = false;
    dialog?.classList.remove('is-panning');
    const dx = e.clientX - startX;
    if (scale === 1 && Math.abs(dx) > 60) {
      stepLightbox(dx < 0 ? 1 : -1);
      return;
    }
    if (!moved && e.target === lbImg) {
      if (scale > 1) resetZoom(true);
      else setZoom(2, e.clientX, e.clientY, true);
    }
  });

  lbStage?.addEventListener(
    'wheel',
    (e) => {
      if (!dialog?.open) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.35 : -0.35;
      setZoom(scale + delta, e.clientX, e.clientY, false);
    },
    { passive: false },
  );

  // Global keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (dialog?.open) {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepLightbox(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepLightbox(1);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoom(scale + 0.75);
      } else if (e.key === '-') {
        e.preventDefault();
        setZoom(scale - 0.75);
      } else if (e.key === '0') {
        e.preventDefault();
        resetZoom(true);
      } else if (e.key.toLowerCase() === 'f' && lbCurrent) {
        e.preventDefault();
        const added = toggleFavorite(favorites, lbCurrent.id);
        if (state.favoritesOnly) render();
        else syncFavoritesUI(lbCurrent.id);
        showToast(
          added
            ? `Added ${lbCurrent.title} to favorites`
            : `Removed ${lbCurrent.title} from favorites`,
        );
      } else if (e.key.toLowerCase() === 'd' && lbCurrent && lbDownload) {
        e.preventDefault();
        void handleDownload(lbDownload, lbCurrent);
      }
      return;
    }

    if (e.key === 'Escape' && filterPanel && !filterPanel.hidden) {
      setFilterPanelOpen(false);
      filtersToggle?.focus();
      return;
    }

    if (
      e.key === '/' &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      document.activeElement?.tagName !== 'INPUT' &&
      document.activeElement?.tagName !== 'TEXTAREA'
    ) {
      e.preventDefault();
      searchInput?.focus();
    }
  });

  // Initial sync
  syncFavoritesUI();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
