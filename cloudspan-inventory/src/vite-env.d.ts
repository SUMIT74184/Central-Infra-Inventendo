/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** API gateway base URL; empty string = same origin (Docker/nginx). */
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
