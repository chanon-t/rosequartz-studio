/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** RoseQuartz backend origin, e.g. http://localhost:8080. */
  readonly VITE_API_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
