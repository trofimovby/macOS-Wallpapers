import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('macOS Wallpapers gallery', () => {
  test('renders all 124 wallpapers immediately without hero or banners', async ({ page }) => {
    await page.goto('.');
    await expect(page.locator('#result-count')).toHaveText('124 wallpapers');
    await expect(page.locator('.card')).toHaveCount(124);

    // First image loads visibly (never stuck at opacity: 0)
    const firstImg = page.locator('.card-media img').first();
    await expect(firstImg).toBeVisible();
    await expect
      .poll(() => firstImg.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
      .toBe(true);
    const opacity = await firstImg.evaluate((el) => getComputedStyle(el).opacity);
    expect(Number(opacity)).toBeGreaterThan(0.9);
  });

  test('instant search, facet filters, and sorting work', async ({ page }) => {
    await page.goto('.');
    const search = page.locator('#search');
    await search.fill('Tahoe');
    await expect(page.locator('.card:not([hidden])')).toHaveCount(6);
    await expect(page.locator('#result-count')).toHaveText('6 of 124 wallpapers');

    // Clear search and open Filters panel
    await search.fill('');
    await page.locator('#filters-toggle').click();
    await expect(page.locator('#filter-panel')).toBeVisible();

    // Filter by Space category
    await page.locator('.chip[data-facet="category"][data-value="space"]').click();
    await expect(page.locator('.card:not([hidden])')).toHaveCount(14);

    // Sort by name
    await page.locator('.seg[data-sort="name"]').click();
    const firstTitle = await page.locator('.card:not([hidden]) .card-title').first().textContent();
    expect(firstTitle?.trim()).toBe('Earth and Moon');

    // Reset filters
    await page.locator('#filters-reset').click();
    await expect(page.locator('.card:not([hidden])')).toHaveCount(124);
  });

  test('favorites persist across reload via localStorage', async ({ page }) => {
    await page.goto('.');
    const firstFav = page.locator('.card [data-fav]').first();
    await firstFav.click();
    await expect(firstFav).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#favorites-count')).toHaveText('1');

    await page.reload();
    await expect(page.locator('#favorites-count')).toHaveText('1');
    await page.locator('#favorites-toggle').click();
    await expect(page.locator('.card:not([hidden])')).toHaveCount(1);
  });

  test('theme switcher cycles system -> light -> dark and persists', async ({ page }) => {
    await page.goto('.');
    const toggle = page.locator('#theme-toggle');
    await expect(toggle).toHaveAttribute('data-pref', 'system');

    await toggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    await toggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('lightbox opens, navigates with keyboard, zooms, and preserves scroll position', async ({
    page,
  }) => {
    await page.goto('.');
    await page.evaluate(() => window.scrollTo(0, 800));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
    const scrollBefore = await page.evaluate(() => window.scrollY);

    // Open lightbox directly at the current scroll position without Playwright auto-scrolling
    await page.locator('.card [data-open]').nth(12).dispatchEvent('click');
    const dialog = page.locator('#lightbox');
    await expect(dialog).toBeVisible();
    const title1 = await page.locator('#lb-title').textContent();

    await page.keyboard.press('ArrowRight');
    const title2 = await page.locator('#lb-title').textContent();
    expect(title2).not.toBe(title1);

    await page.locator('[data-lb="zoom-in"]').click();
    await expect(dialog).toHaveClass(/is-zoomed/);

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    const scrollAfter = await page.evaluate(() => window.scrollY);
    expect(Math.abs(scrollAfter - scrollBefore)).toBeLessThan(20);
  });

  test('one-click download fetches original file with HTTP 200 and full bytes', async ({
    page,
  }) => {
    await page.goto('.');
    const firstDownload = page.locator('.card [data-download]').first();
    const href = await firstDownload.getAttribute('href');
    expect(href).toBeTruthy();

    const responsePromise = page.waitForResponse(
      (res) => res.url().includes('/__originals/') && res.status() === 200,
    );
    await firstDownload.click();
    const res = await responsePromise;
    expect(res.ok()).toBe(true);
    const len = Number(res.headers()['content-length'] ?? '0');
    expect(len).toBeGreaterThan(1_000_000);
  });

  test('passes axe-core WCAG 2.1 A/AA accessibility checks', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('.');
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(results.violations).toEqual([]);
  });
});
