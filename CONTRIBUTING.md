# Contributing

Thank you for your interest in improving **macOS Wallpapers**.

## Adding Wallpapers

1. Fork the repository and create a feature branch from `main` (for example, `feat/add-macos-27-wallpapers`).
2. Add the original, unmodified image file (`.jpg`, `.png`, or `.heic`) to the repository root.
   - Follow the existing naming conventions (for example, `26-Tahoe-Light-6K.png` for system releases).
   - Do not compress, upscale, watermark, or overwrite existing original images.
3. Update `scripts/metadata.json` if adding a new macOS version, bundled group, or verified category. Do not invent characteristics that cannot be verified from the image or release.
4. Run `.venv/bin/python scripts/build_catalog.py` to regenerate `web/src/data/catalog.json` and WebP previews.
5. Do not commit generated previews (`web/public/previews/` is gitignored and built in CI).

## Code Contributions

### Local Setup

```bash
python3 -m venv .venv
.venv/bin/pip install -r scripts/requirements.txt
.venv/bin/python scripts/build_catalog.py

cd web
nvm use
npm ci
```

### Required Checks Before Opening a PR

```bash
# From repository root
.venv/bin/pytest -v

# From web/
npm run lint
npx tsc --noEmit
npm run check
npm run test
npm run build
npm run test:e2e
```

## Commit Style

Use [Conventional Commits](https://www.conventionalcommits.org/):

- `feat:` new functionality or wallpapers
- `fix:` bug fixes
- `docs:` documentation updates
- `ci:` GitHub Actions / workflow changes
- `test:` test additions or updates
- `chore:` tooling, dependencies, or maintenance

## Copyright & Licensing

- Code contributions are licensed under the MIT License (see `LICENSE`).
- Only submit authentic macOS wallpapers in original quality; do not submit third-party copyrighted artwork.
