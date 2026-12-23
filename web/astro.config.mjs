// @ts-check
import { createReadStream, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

const REPO_ROOT = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const SITE = process.env.SITE_URL ?? 'https://trofimovby.github.io';
const BASE = process.env.BASE_PATH ?? '/macOS-Wallpapers';
const LOCAL_ORIGINALS = '/__originals/';

const MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.heic': 'image/heic',
  '.webp': 'image/webp',
};

/**
 * Dev-only: serve the original files from the repository root so the site
 * works fully offline during development. Production builds point to
 * raw.githubusercontent.com instead and never copy originals.
 * @returns {import('vite').Plugin}
 */
function localOriginals() {
  return {
    name: 'local-originals',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = decodeURIComponent((req.url ?? '').split('?')[0] ?? '');
        const idx = url.indexOf(LOCAL_ORIGINALS);
        if (idx === -1) return next();
        const name = url.slice(idx + LOCAL_ORIGINALS.length);
        const file = path.join(REPO_ROOT, name);
        if (name.includes('/') || !file.startsWith(REPO_ROOT) || !existsSync(file)) {
          res.statusCode = 404;
          return res.end('Not found');
        }
        const ext = /** @type {keyof typeof MIME} */ (path.extname(file).toLowerCase());
        res.setHeader('Content-Type', MIME[ext] ?? 'application/octet-stream');
        res.setHeader('Content-Length', statSync(file).size);
        res.setHeader('Access-Control-Allow-Origin', '*');
        createReadStream(file).pipe(res);
      });
    },
  };
}

export default defineConfig({
  site: SITE,
  base: BASE,
  trailingSlash: 'ignore',
  devToolbar: { enabled: false },
  integrations: [sitemap()],
  build: { inlineStylesheets: 'always', format: 'directory' },
  compressHTML: true,
  vite: {
    plugins: [tailwindcss(), localOriginals()],
    build: { cssMinify: 'lightningcss' },
    server: {
      watch: {
        ignored: [
          '**/public/previews/**',
          '**/.cache/**',
          '**/playwright-report/**',
          '**/test-results/**',
        ],
      },
    },
  },
});
