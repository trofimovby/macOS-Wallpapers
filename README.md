# macOS Wallpapers

A fast, minimalist web gallery of **124 original macOS wallpapers** — spanning every major release from Mac OS X Cheetah (2001) to macOS Tahoe (2025), plus Apple's bundled desktop pictures — all browsable on a single page with one-click full-resolution downloads.

**Live gallery:** https://trofimovby.github.io/macOS-Wallpapers/

![macOS Wallpapers gallery preview](docs/preview.png)

## Features

- **Single-page gallery** — all 124 wallpapers are visible immediately on load, sorted newest first, with no hero banners or interstitial screens.
- **Responsive Liquid Glass UI** — adapts from 5-column widescreen displays down to mobile, with Light, Dark, and System themes.
- **Instant search, filtering, and sorting** — filter by macOS version, release year, resolution, aspect ratio, appearance (light/dark), category, collection, or favorites; sort by newest, oldest, resolution, or name.
- **Fullscreen Lightbox** — high-resolution preview with zoom and pan, keyboard navigation (`←`, `→`, `Esc`, `+`, `-`, `0`, `F`, `D`), original HD view, and exact scroll-position preservation on close.
- **One-click original downloads** — downloads the unmodified 5K/6K original file directly with progress feedback, without leaving the gallery.
- **Local favorites** — bookmark wallpapers with `localStorage`, no account required.
- **Performance-first** — pre-rendered static HTML, responsive WebP thumbnails (`480`, `960`, `1600`, `2560 px`), lazy loading, and a **6 KB gzip** client script.

## Tech Stack

- **Site:** Astro 7 (SSG), TypeScript (`strictest`), Tailwind CSS 4, vanilla client TypeScript
- **Image pipeline:** Python 3.11+, Pillow, `pillow-heif` (for `.heic` dynamic wallpapers)
- **Quality & testing:** ESLint, Prettier, Vitest, pytest, Playwright, `@axe-core/playwright`
- **CI/CD & hosting:** GitHub Actions + GitHub Pages (originals served via `raw.githubusercontent.com`)

## Local Development

### Prerequisites

- **Node.js 24 LTS** (see [`.nvmrc`](.nvmrc), `>=24.16.0`)
- **Python 3.11+**

### Setup and Run

```bash
# 1. Create a Python virtual environment and install image pipeline dependencies
python3 -m venv .venv
.venv/bin/pip install -r scripts/requirements.txt

# 2. Generate catalog.json and responsive WebP previews (incremental)
.venv/bin/python scripts/build_catalog.py

# 3. Install web dependencies and start the dev server
cd web
nvm use
npm ci
npm run dev
```

Open **http://localhost:4321/macOS-Wallpapers/**.

In development mode, original wallpapers are served directly from the repository root via a local Vite middleware (`/__originals/`), so downloads work offline.

### Quality Checks

```bash
# Python tests (from repo root)
.venv/bin/pytest -v

# Web checks (from web/)
npm run lint
npx tsc --noEmit
npm run check
npm run test
npm run build
npm run size
npm run test:e2e
```

## Adding New Wallpapers

1. Place the original image file (`.jpg`, `.png`, or `.heic`) in the repository root without modifying existing files.
2. If it belongs to a new macOS release or bundled group, add its metadata in [`scripts/metadata.json`](scripts/metadata.json).
3. Regenerate the catalog and WebP previews:
   ```bash
   .venv/bin/python scripts/build_catalog.py
   ```
4. Verify locally (`npm run build && npm run test:e2e`) and open a Pull Request.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and [`CONTRIBUTING.md`](CONTRIBUTING.md) for details.

## CI/CD and Publishing

Two GitHub Actions workflows automate verification and deployment:

- **[`.github/workflows/ci.yml`](.github/workflows/ci.yml)** — runs on Pull Requests to `main`: Python tests, incremental preview generation (cached), ESLint/Prettier, TypeScript, `astro check`, Vitest, production build + artifact size check, and Playwright E2E + WCAG accessibility tests.
- **[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)** — runs on pushes to `main` (and manual `workflow_dispatch`): executes the full verification pipeline, builds `web/dist` (~48 MB of WebP previews and static HTML — originals are never duplicated into the Pages artifact), and deploys via official GitHub Pages Actions.

### Enabling GitHub Pages

1. Push the repository to GitHub (`main` branch).
2. Go to **Settings → Pages → Build and deployment**.
3. Set **Source** to **GitHub Actions**.
4. Push to `main` or trigger **Deploy to GitHub Pages** manually from the **Actions** tab.

## Attribution & Copyright

- **Original wallpaper collection:** [LAYTAT/macOS-Wallpapers](https://github.com/LAYTAT/macOS-Wallpapers)
- **Default 5K/6K wallpapers sourced from:** [512 Pixels](https://512pixels.net/projects/default-mac-wallpapers-in-5k/)
- **Bundled desktop pictures:** extracted from macOS in original quality.

### Apple Copyright Notice

All wallpaper images are the copyrighted property of **Apple Inc.** Mac and macOS are trademarks of Apple Inc. This project is an unofficial fan archive and is not affiliated with, endorsed by, or sponsored by Apple Inc. No license to Apple's images is granted or implied; they are provided for personal, non-commercial archival and desktop use only.

### Software License

The gallery web application, build scripts, and documentation (`web/`, `scripts/`, `docs/`, `.github/`) are licensed under the **MIT License** — see [`LICENSE`](LICENSE). This license explicitly excludes all wallpaper image assets.
