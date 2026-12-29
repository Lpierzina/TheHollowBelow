import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { bundleAssets } from './tools/bundleAssets.mjs';
import { writeNotices } from './tools/notices.mjs';
import { packFolder } from './tools/pack.mjs';

let out = 'dist';
// Relative base: the build can be dropped on any static host or sub-path, or loaded by a desktop shell.
export default defineConfig({
  base: './',
  define: { __VERSION__: JSON.stringify(JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version) },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 7000, sourcemap: false, rolldownOptions: { output: { hashCharacters: 'hex' } } }, // hosts recognise a hex hash and let browsers keep the file
  optimizeDeps: { entries: ['index.html'] }, // not the committed build in site/
  server: { host: true },
  preview: { host: true },
  plugins: [{
    name: 'pack-models', apply: 'build', configResolved(c) { out = c.build.outDir; },
    async closeBundle() { writeNotices(import.meta.dirname, out); const { was, now } = await packFolder(out); console.log(`models packed: ${(was / 1e6).toFixed(1)} MB to ${(now / 1e6).toFixed(1)} MB`); const b = bundleAssets(out); console.log(`${b.files} files in ${b.packs} bundles: ${(b.boot / 1e6).toFixed(1)} MB for the title, ${(b.all / 1e6).toFixed(1)} MB in all`); },
  }],
});
