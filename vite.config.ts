import { defineConfig } from 'vite';

// Relative asset paths, so the built game works from any folder on any static host
// (a domain root, a sub-folder, GitHub Pages, itch.io).
export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 800 },
});
