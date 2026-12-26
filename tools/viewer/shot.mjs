// Contact-sheet screenshots of a GLB as three.js will actually draw it.
//   node tools/viewer/shot.mjs public/assets/chars/fen.glb out.png --views 0,90,180,30 [--light cave] [--w 500 --h 600]
//   optional: --el 8 --dist 3 --ty 1 --node name --clip walk --t 0.3 --fov 32
// Views are azimuths in degrees (0 = looking at the front, model faces +Z).
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const [glb, out, ...rest] = process.argv.slice(2);
const a = {}; for (let i = 0; i < rest.length; i += 2) a[rest[i].slice(2)] = rest[i + 1];
const root = path.resolve(import.meta.dirname, '../..');
const server = await createServer({ root, configFile: false, logLevel: 'error', server: { port: 0, hmr: false, watch: null }, optimizeDeps: { include: ['three'] }, cacheDir: path.join(root, 'node_modules/.vite-viewer') });
await server.listen();
const base = server.resolvedUrls.local[0];
const views = (a.views ?? '0,90,180,35').split(',').map(Number);
const w = Number(a.w ?? 500), h = Number(a.h ?? 600);
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: w * views.length, height: h } });
page.on('console', (m) => { if (m.type() === 'error') console.error(m.text()); });
page.on('pageerror', (e) => console.error(String(e)));
const qs = new URLSearchParams({ glb: '/' + path.relative(root, path.resolve(glb)), w, h, ...a }); qs.set('w', w); qs.set('h', h);
await page.goto(`${base}tools/viewer/index.html?${qs}`);
await page.waitForFunction('window.READY===true', null, { timeout: 60000 });
const shots = [];
for (const v of views) {
  shots.push(await page.evaluate(([v, a]) => {
    const n = (k) => (a[k] === undefined ? undefined : Number(a[k]));
    window.shot({ az: v, el: n('el'), dist: n('dist'), ty: n('ty'), tx: n('tx'), tz: n('tz') });
    return window.viewer.renderer.domElement.toDataURL('image/png');
  }, [v, a]));
}
await page.setContent(`<body style="margin:0;display:flex">${shots.map((s) => `<img src="${s}">`).join('')}</body>`);
await page.screenshot({ path: out });
await browser.close(); await server.close();
console.log('wrote', out);
