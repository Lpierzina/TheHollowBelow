// Film-strip contact sheets of human animation.
//   node tools/viewer/human_shot.mjs out.png --rows "walk;run@90;kael_light1" [--n 8] [--w 200 --h 260] [--az 30] [--glb path] [--dist 5]
//   node tools/viewer/human_shot.mjs out.png --style bram --scn "combo@40:0.4-2;strafe" --n 12     (animator, scripted input: human.scn.ts)
//   node tools/viewer/human_shot.mjs - --style bram --metrics combo,strafe [--fps 60]               (pops, foot sliding, cost)
// Each row: clip[@azimuth][#phaseFrom-phaseTo]. Loops are sampled over one cycle, actions over their phases.
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const [out, ...rest] = process.argv.slice(2); const a = {}; for (let i = 0; i < rest.length; i += 2) a[rest[i].slice(2)] = rest[i + 1];
const root = path.resolve(import.meta.dirname, '../..');
const server = await createServer({ root, configFile: false, logLevel: 'error', server: { port: 0, hmr: false, watch: null, fs: { strict: false } }, optimizeDeps: { include: ['three'] }, cacheDir: path.join(root, 'node_modules/.vite-human') });
await server.listen(); const base = server.resolvedUrls.local[0];
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'log') console.error(m.text()); }); page.on('pageerror', (e) => console.error(String(e)));
const qs = new URLSearchParams(); if (a.glb) qs.set('glb', '/@fs' + path.resolve(a.glb)); if (a.lib) qs.set('lib', '/@fs' + path.resolve(a.lib)); if (a.style) qs.set('style', a.style); if (a.cloak) qs.set('cloak', '1'); qs.set('shot', '1');
await page.goto(`${base}tools/viewer/human.html?${qs}`); await page.waitForFunction('window.READY===true', null, { timeout: 60000 });
const w = Number(a.w ?? 200), h = Number(a.h ?? 260), n = Number(a.n ?? 8);
const save = (url) => fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
if (a.metrics) for (const s of a.metrics.split(',')) console.log(JSON.stringify(await page.evaluate(([s, f]) => window.metrics(s, f), [s, Number(a.fps ?? 60)])));
else if (a.scn) save(await page.evaluate(([s, w, h, a]) => window.scenario(s, w, h, a), [a.scn, w, h, a]));
else {
  const info = Object.fromEntries((await page.evaluate(() => window.clipInfo())).map((c) => [c.name, c]));
  const rows = a.rows.split(';').map((r) => {
    const m = r.match(/^(\w+)(?:@(-?\d+))?(?:#([\d.]+)-([\d.]+))?$/), c = info[m[1]]; if (!c) throw new Error('unknown clip ' + r);
    const az = Number(m[2] ?? a.az ?? 30), k = c.marks.length - 1, p0 = Number(m[3] ?? 0), p1 = Number(m[4] ?? k);
    return Array.from({ length: n }, (_, i) => ({ clip: m[1], az, el: Number(a.el ?? 8), dist: Number(a.dist ?? 5), ty: Number(a.ty ?? 0.95), ...(c.loop && !m[3] ? { t: (c.dur * i) / n } : { phase: p0 + ((p1 - p0) * i) / (n - 1) }) }));
  });
  save(await page.evaluate(([r, w, h]) => window.strip(r, w, h), [rows, w, h]));
}
await browser.close(); await server.close(); if (!a.metrics) console.log('wrote', out);
