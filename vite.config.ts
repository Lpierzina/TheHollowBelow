import { defineConfig } from 'vite';
import { writeNotices } from './tools/notices.mjs';
import { packFolder } from './tools/pack.mjs';

let out = 'dist';
// Relative base: the build can be dropped on any static host or sub-path, or loaded by a desktop shell.
export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 7000, sourcemap: false },
  server: { host: true },
  preview: { host: true },
  plugins: [{
    name: 'pack-models', apply: 'build', configResolved(c) { out = c.build.outDir; },
    async closeBundle() { writeNotices(import.meta.dirname, out); const { was, now } = await packFolder(out); console.log(`models packed: ${(was / 1e6).toFixed(1)} MB to ${(now / 1e6).toFixed(1)} MB`); },
  }],
});
