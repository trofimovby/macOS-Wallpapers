# Security Policy

## Architecture & Attack Surface

**macOS Wallpapers** is a 100% static website hosted on GitHub Pages:

- No backend servers, databases, user accounts, or third-party analytics/trackers.
- Favorites and theme preferences are stored exclusively in the user's browser (`localStorage`).
- Original wallpaper downloads are fetched directly from `raw.githubusercontent.com` via HTTPS.
- GitHub Actions workflows run with minimal `GITHUB_TOKEN` permissions (`contents: read` for CI; `contents: read`, `pages: write`, `id-token: write` for Pages deployment).

## Known Build-Time Dependency Advisories

As of v1.0.0, `npm audit` reports moderate/high advisories in `css-what` and `domutils` via `astro -> svgo -> css-select`. These packages execute **only during static build time** on trusted local project files and are never bundled into the client JavaScript or runtime. We track upstream Astro/SVGO releases and will update as soon as a non-breaking upstream fix is available.

## Reporting a Vulnerability

If you discover a security issue in the website code, build scripts, or CI workflows:

1. Do **not** open a public GitHub issue with exploit details.
2. Report it privately via GitHub Security Advisories on `trofimovby/macOS-Wallpapers` (or contact the repository maintainer directly).
3. Include steps to reproduce and the affected file(s).

We aim to acknowledge reports within 72 hours.
