import { defineConfig } from 'vite';

// Relative base so the build can be dropped into any folder or static host.
export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 700 },
});
