import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// Relative base keeps model and asset URLs working under `vite preview`,
// sub-folder hosting and the single-file offline export.
export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: { dedupe: ['three'] },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 2500,
    // Inline small SVGs only. Fonts stay as local files; VRMs stay in public/.
    assetsInlineLimit: (file) => file.endsWith('.svg'),
    // Keep third-party license headers (three.js, three-vrm) in the bundle.
    rolldownOptions: { output: { comments: { legal: true, annotation: false, jsdoc: false } } },
    license: { fileName: 'licenses/THIRD-PARTY-LICENSES.md' },
  },
  // Only scan the app entry (never the private reference HTML or offline exports).
  optimizeDeps: { entries: ['index.html'] },
  server: { port: 5173, strictPort: false },
  preview: { port: 4173, strictPort: false },
  test: {
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    environment: 'node',
  },
})
