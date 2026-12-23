import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const dist = path.resolve('dist');
const totals = { html: 0, js: 0, jsGzip: 0, css: 0, webp: 0, other: 0 };

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else {
      const size = statSync(full).size;
      const ext = path.extname(entry.name).toLowerCase();
      if (ext === '.html') totals.html += size;
      else if (ext === '.js' || ext === '.mjs') {
        totals.js += size;
        totals.jsGzip += gzipSync(readFileSync(full)).length;
      } else if (ext === '.css') totals.css += size;
      else if (ext === '.webp') totals.webp += size;
      else totals.other += size;
    }
  }
}

walk(dist);
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const mb = (n) => `${(n / 1024 / 1024).toFixed(2)} MB`;
console.log(`HTML: ${kb(totals.html)}`);
console.log(`JS:   ${kb(totals.js)} (${kb(totals.jsGzip)} gzip)`);
console.log(`CSS:  ${kb(totals.css)}`);
console.log(`WebP: ${mb(totals.webp)}`);
console.log(`Total dist: ${mb(totals.html + totals.js + totals.css + totals.webp + totals.other)}`);
