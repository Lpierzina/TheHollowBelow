// node tools/assets/env_a/preview.mjs GLB[,GLB] OUT.png '{"nodes":["crate_a"],"az":30,"light":"cave"}' [OUT2.png '{...}' ...]
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const [glb, ...jobs] = process.argv.slice(2);
const root = path.resolve(import.meta.dirname, '../../..');
const cacheDir = process.env.PREVIEW_CACHE ?? path.join(root, 'node_modules/.vite-env_a');
const server = await createServer({ root, configFile: false, logLevel: 'error', publicDir: false, server: { port: 0, hmr: false, watch: null, fs: { strict: false } }, optimizeDeps: { include: ['three', 'three/examples/jsm/loaders/GLTFLoader.js', 'three/examples/jsm/environments/RoomEnvironment.js'] }, cacheDir });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
page.on('console', (m) => { if (m.type() === 'error') console.error(m.text()); });
page.on('pageerror', (e) => console.error(String(e)));
const tdir = path.join(root, 'public/assets/tex');
const sets = fs.readdirSync(tdir).filter((f) => f.endsWith('_orm.webp')).map((f) => f.slice(0, -9)).filter((s) => ['albedo', 'nrm'].every((k) => fs.existsSync(path.join(tdir, `${s}_${k}.webp`))));
const used = new Set();
for (const g of glb.split(',')) { const b = fs.readFileSync(g); JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()).materials.forEach((m) => used.add(m.name)); }
const qs = new URLSearchParams({ glb: glb.split(',').map((g) => '/@fs' + path.resolve(g)).join(','), sets: sets.filter((s) => used.has(s)).join(',') });
await page.goto(`${base}tools/assets/env_a/preview.html?${qs}`);
await page.waitForFunction('window.READY===true', null, { timeout: 90000 });
for (let i = 0; i < jobs.length; i += 2) {
  const url = await page.evaluate((o) => window.sheet(o), JSON.parse(jobs[i + 1] ?? '{}'));
  fs.writeFileSync(jobs[i], Buffer.from(url.split(',')[1], 'base64'));
  console.log('wrote', jobs[i]);
}
await browser.close(); await server.close();
