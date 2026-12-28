// Stills and film strips of the companions as the game draws them (fur included).
//   node tools/viewer/companions.mjs fen out.png --shots "90,4,2.6,0,0.5,0;35,4,2.6,0,0.5,0" [--glb path] [--light cave] [--shells 20] [--w 800 --h 600]
// A shot is az,el,dist,x,y,z. Several outputs in one run: --shots "...|...": rows separated by '|'.
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const [name, out, ...rest] = process.argv.slice(2);
const a = {}; for (let i = 0; i < rest.length; i += 2) a[rest[i].slice(2)] = rest[i + 1];
const root = path.resolve(import.meta.dirname, '../..');
const server = await createServer({ root, configFile: false, logLevel: 'error', server: { port: 0, hmr: false, watch: null, fs: { strict: false } }, optimizeDeps: { include: ['three'] }, cacheDir: path.join(root, 'node_modules/.vite-companions') });
await server.listen();
const w = Number(a.w ?? 800), h = Number(a.h ?? 600);
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const strips = a.strip ? a.strip.split(',') : null; // --strip gallop,bite [--cols 6 --rows 2 --from 1 --to 2 --az 90 --el 5 --dist 2.6 --y 0.45 --fps 60 --flip 1]; take:from:to:az overrides one of them
const rows = (a.shots ?? '90;35;0;180').split('|').map((r) => r.split(';').map((s) => s.split(',').map(Number)));
const page = await browser.newPage({ viewport: { width: w * Math.max(...rows.map((r) => r.length)), height: h * rows.length } });
page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && !m.text().includes('GPU stall'))) console.error(m.text().slice(0, 1500)); });
page.on('pageerror', (e) => console.error(String(e)));
const qs = new URLSearchParams({ name, ...a, w, h });
if (a.glb) qs.set('glb', '/@fs' + path.resolve(a.glb));
try {
  await page.goto(`${server.resolvedUrls.local[0]}tools/viewer/companions.html?${qs}`);
  await page.waitForFunction('window.STAGE_READY===true', null, { timeout: 50000 });
  const imgs = [];
  if (strips) {
    const n = (k, d) => (a[k] === undefined ? d : Number(a[k]));
    const cols = n('cols', 6), rws = n('rows', 2);
    let ty = 0; const sheets = [];
    for (const s of strips) {
      const [take, from, to, az] = s.split(':');
      const r = await page.evaluate(([t, o]) => window.stage.strip(t, o), [take, { cols, rows: rws, w, h, from: Number(from ?? n('from', 1)), to: Number(to ?? n('to', 2)), az: Number(az ?? n('az', 90)), el: n('el', 5), dist: n('dist', 2.6), y: n('y', 0.42), fps: n('fps', 60) }]);
      sheets.push(r.png); ty += h * rws;
      console.log(take, 'slip avg', r.slipAvg.toFixed(3), 'max', r.slipMax.toFixed(2), 'm/s  pop', (r.pop * 1000).toFixed(1), 'mm', r.popAt, ' cost', r.msPerUpdate.toFixed(3), 'ms  low paw', r.lowestPaw.toFixed(3));
    }
    await page.setViewportSize({ width: w * cols, height: ty });
    await page.setContent(`<body style="margin:0;background:#000">${sheets.map((s) => `<img src="${s}" style="display:block">`).join('')}</body>`);
    await page.screenshot({ path: out }); console.log('wrote', out);
    await browser.close(); await server.close(); process.exit(0);
  }
  for (const r of rows) for (const [az, el, dist, x, y, z] of r)
    imgs.push(await page.evaluate((s) => { window.stage.shot(s); return window.stage.renderer.domElement.toDataURL('image/png'); }, { az, el, dist, x, y, z }));
  await page.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;background:#000">${imgs.map((s) => `<img src="${s}" width="${w}" height="${h}">`).join('')}</body>`);
  await page.screenshot({ path: out });
  console.log('wrote', out);
} finally { await browser.close(); await server.close(); }
