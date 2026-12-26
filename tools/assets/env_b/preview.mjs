// node tools/assets/env_b/preview.mjs out.png --glb a.glb[,b.glb] [--nodes a,b] [--cols 4 --w 420 --h 420 --az 28 --el 14 --zoom .93 --light day --man 1 --clay ao --pose '{"node":["z",0.4]}']
import { createServer } from 'vite'; import { createRequire } from 'node:module'; import path from 'node:path';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const [out, ...rest] = process.argv.slice(2), a = {}; for (let i = 0; i < rest.length; i += 2) a[rest[i].slice(2)] = rest[i + 1];
const root = path.resolve(import.meta.dirname, '../../..');
const server = await createServer({ root, configFile: false, logLevel: 'error', server: { port: 0, hmr: false, watch: null, fs: { strict: false } }, optimizeDeps: { include: ['three'] }, cacheDir: path.join(root, 'node_modules/.vite-env-b') });
await server.listen(); const base = server.resolvedUrls.local[0];
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) console.error(m.text()); }); page.on('pageerror', (e) => console.error(String(e)));
a.glb = (a.glb ?? 'cave').split(',').map((g) => (g.includes('.') ? (path.relative(root, path.resolve(g)).startsWith('..') ? '/@fs' + path.resolve(g) : '/' + path.relative(root, path.resolve(g))) : `/public/assets/props/${g}.glb`)).join(',');
await page.goto(`${base}tools/assets/env_b/preview.html?${new URLSearchParams(a)}`);
await page.waitForFunction('window.READY', null, { timeout: 110000 });
const [width, height] = await page.evaluate('window.READY'); await page.setViewportSize({ width, height });
await page.screenshot({ path: out }); await browser.close(); await server.close(); console.log('wrote', out, width, height);
