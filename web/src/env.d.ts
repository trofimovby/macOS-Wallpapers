/// <reference types="astro/client" />

interface ImportMetaEnv {
  /** Base URL that serves original wallpapers (defaults to raw.githubusercontent.com). */
  readonly PUBLIC_ORIGINALS_BASE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
