import { defineConfig } from 'vite';

// Relative base: the build can be dropped on any static host or sub-path, or loaded by a desktop shell.
export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 4000, sourcemap: false },
  server: { host: true },
  preview: { host: true },
});
