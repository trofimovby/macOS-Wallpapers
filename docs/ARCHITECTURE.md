# Architecture & Catalog Pipeline

## Overview

The project is split into three clean layers while keeping the repository root 100% compatible with the upstream `LAYTAT/macOS-Wallpapers` collection:

```text
macOS-Wallpapers/
├── *.jpg, *.png, *.heic       # 124 unmodified original wallpapers (1.57 GB)
├── scripts/
│   ├── build_catalog.py       # Incremental WebP preview + catalog.json generator
│   ├── catalog_lib.py         # Pure, unit-tested metadata derivation helpers
│   ├── metadata.json          # Curated version years, bundled groups, categories
│   ├── requirements.txt       # Pinned Python dependencies
│   └── tests/                 # pytest unit tests
├── web/                       # Astro 7 + TypeScript + Tailwind CSS 4 static site
│   ├── public/                # Static icons, manifest, og.jpg, gitignored previews/
│   ├── src/
│   │   ├── components/        # Toolbar, FilterPanel, Card, Lightbox, Footer, Icon, Logo
│   │   ├── data/catalog.json  # Generated wallpaper catalog
│   │   ├── layouts/Base.astro # HTML shell, SEO/OG, zero-flash theme script
│   │   ├── lib/               # Pure TS modules (filters, favorites, format, urls, download, theme)
│   │   ├── pages/             # index.astro, 404.astro
│   │   ├── scripts/app.ts     # Single vanilla-TS interactive controller (~6 KB gzip)
│   │   └── styles/global.css  # Design tokens, Liquid Glass styles, responsive grid
│   └── tests/                 # Playwright E2E + axe-core accessibility tests
├── docs/                      # Architecture docs and preview screenshot
└── .github/workflows/         # CI verification and GitHub Pages deployment
```

## GitHub Pages Storage & Traffic Strategy

GitHub Pages enforces a **1 GB** published site limit, while the 124 original wallpapers total **1.57 GB**.

- **Published artifact (`web/dist/`):** contains only static HTML, inlined CSS, the ~6 KB gzip JS bundle, icons, and 496 WebP previews (~48 MB total). Original images are **never** copied into `web/dist/`.
- **Original downloads:** in production, download and HD-original links point directly to `https://raw.githubusercontent.com/<owner>/<repo>/main/<encoded-filename>`, which serves full-resolution originals over HTTPS with `Access-Control-Allow-Origin: *`.
- **Local development:** a dev-only Vite middleware (`/__originals/`) in `web/astro.config.mjs` streams originals directly from the repository root so local testing works offline.

## Catalog & Preview Generation Pipeline

`scripts/build_catalog.py` scans the repository root for image files:

1. Computes SHA-256 of each original and compares it against `web/.cache/previews-manifest.json` so unchanged files are skipped (both locally and across GitHub Actions runs via `actions/cache`).
2. Decodes JPEG, PNG, and HEIC (via `pillow-heif`) in parallel across CPU cores, writing 4 responsive WebP sizes (`480`, `960`, `1600`, `2560 px`, capped at original width).
3. Measures exact dimensions, aspect ratio, average placeholder color, and pixel luminance.
4. Derives structured metadata using `scripts/catalog_lib.py` + `scripts/metadata.json`:
   - Release version and year for the 56 macOS system wallpapers; `null` for the 68 bundled desktop pictures (never fabricated).
   - Appearance tone from official Light/Dark/Day/Night names where present, otherwise measured luminance.
   - Categories (`nature`, `abstract`, `space`, `city`) verified against the images; empty categories are omitted from filter UI.
5. Writes `web/src/data/catalog.json` and `web/public/og.jpg`.

## Frontend Rendering Model

- **Zero-framework SSG:** Astro renders all 124 cards into static HTML at build time for instant First Contentful Paint and SEO.
- **No JS opacity trap:** images remain visible even if client JS fails; `app.ts` enhances progressive fade-in only for images not yet decoded.
- **DOM-preserving filtering:** search, facet filtering, and sorting toggle `card.hidden` and reorder existing DOM nodes via `DocumentFragment`, avoiding re-decoding loaded thumbnails.
