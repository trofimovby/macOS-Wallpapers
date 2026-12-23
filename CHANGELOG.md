# Changelog

All notable changes to the **macOS Wallpapers** web gallery are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-23

### Added
- Single-page static gallery built with Astro 7, TypeScript (`strictest`), and Tailwind CSS 4 displaying all 124 original macOS wallpapers (Mac OS X Cheetah 2001 through macOS Tahoe 2025 plus bundled desktop pictures).
- Incremental Python + Pillow + `pillow-heif` catalog pipeline (`scripts/build_catalog.py`) generating `web/src/data/catalog.json`, 496 responsive WebP previews (`480`, `960`, `1600`, `2560 px`), and `og.jpg` without modifying original images.
- Liquid Glass sticky toolbar with instant search (`/` shortcut), multi-facet filter panel (version, year, resolution, aspect ratio, appearance, category, collection), and sorting (newest, oldest, resolution, name).
- Fullscreen Lightbox with zoom/pan, keyboard navigation (`←`/`→`/`Esc`/`+`/`-`/`0`/`F`/`D`), HD original view, file metadata display, and exact scroll-position preservation.
- One-click original downloads via `fetch` + `Blob` with progress ring indicator (`raw.githubusercontent.com` in production, local Vite middleware `/__originals/` in development).
- Persistent favorites (`localStorage`) and Light / Dark / System theme switcher with zero-flash initialization.
- SEO metadata, Open Graph tags, JSON-LD `ImageGallery` schema, sitemap, favicons, and web manifest.
- Automated quality suite: ESLint, Prettier, TypeScript, `astro check`, Vitest unit tests, `pytest` pipeline tests, and Playwright cross-browser E2E + `axe-core` WCAG 2.1 A/AA accessibility tests.
- GitHub Actions CI (`ci.yml`) and GitHub Pages deployment (`deploy.yml`) workflows with preview caching, minimal permissions, concurrency control, and timeouts.
- Project documentation (`README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `docs/ARCHITECTURE.md`, `LICENSE`).
