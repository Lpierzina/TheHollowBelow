/** Bakes the irradiance volume: static lights with soft shadows, multi-bounce glow, ambient openness and sun visibility. */
import { Worker } from 'node:worker_threads';
import { BOUNDS, regionAt, WATERS } from '../../src/world/layout.ts';
import { LOOSE_LIGHTS, PROP_LIGHTS } from '../../src/world/placements.ts';
import { placedBoxes } from '../../src/world/props.ts';
import { SUN_DIR, LIGHT_SCALE, encodeLight } from '../../src/world/light.ts';
import { placed, propTable, save } from './common.ts';
import { rock } from '../../src/world/sdf.ts';
import type { LightDef } from './lightWorker.ts';

const t0 = Date.now(), vox = 0.6, lvox = 1.2, org = [...BOUNDS.min];
const size = BOUNDS.max.map((v, i) => v - BOUNDS.min[i]);
const dim = size.map((s) => Math.ceil(s / vox) + 1), ldim = size.map((s) => Math.ceil(s / lvox));
const n = ldim[0] * ldim[1] * ldim[2];
const grid = new SharedArrayBuffer(dim[0] * dim[1] * dim[2]), direct = new SharedArrayBuffer(n * 12), open = new SharedArrayBuffer(n * 2);
const props = placed(), table = propTable(), lights: LightDef[] = [];
for (const q of props) {
  const l = PROP_LIGHTS[q.prop];
  if (!l || q.on) continue;
  const cs = Math.cos(q.r[1]), sn = Math.sin(q.r[1]), x = l.o[0] * q.s[0], y = l.o[1] * q.s[1], z = l.o[2] * q.s[2], k = Math.min(q.s[0], 3);
  lights.push({ p: [q.p[0] + x * cs + z * sn, q.p[1] + y, q.p[2] - x * sn + z * cs], c: l.c, i: l.i * k ** 1.5, r: l.r * Math.max(0.7, k) });
}
for (const l of LOOSE_LIGHTS) lights.push({ p: [...l.p] as [number, number, number], c: l.c, i: l.i, r: l.r });
for (const w of WATERS) if (w.kind === 'abyss') lights.push({ p: [-60, -60, -129], c: [0.1, 0.62, 0.72], i: 260, r: 46 });
const occ = props.filter((q) => q.region === 'stonehaven').flatMap((q) => placedBoxes(q, table)).filter((b) => b.h[1] > 1);
const W = Number(process.argv[2] ?? 4);
const pool = Array.from({ length: W }, () => new Worker(new URL('./lightWorker.ts', import.meta.url), { execArgv: ['--import', 'tsx'], workerData: { grid, dim, org, vox, lights, occ, ldim, lvox, direct, open, sun: SUN_DIR, region: null } }));
async function run(t: 'fill' | 'shade', total: number, step: number): Promise<void> {
  let at = 0;
  await Promise.all(pool.map((w) => new Promise<void>((done, fail) => { const next = () => { if (at >= total) { w.off('message', next); done(); return; } const a = at; at = Math.min(total, at + step); w.postMessage({ t, a, b: at }); }; w.on('message', next); w.once('error', fail); next(); })));
}
await run('fill', dim[2], 6); const t1 = Date.now();
await run('shade', ldim[2], 3); const t2 = Date.now();
for (const w of pool) void w.terminate();
// bounce: light diffuses through open cells, tinted by rock albedo
const D = new Float32Array(direct), O = new Uint8Array(open), nx = ldim[0], nxy = nx * ldim[1], cells: number[] = [];
for (let i = 0; i < n; i++) if (O[i * 2]) cells.push(i);
let cur = new Float32Array(n * 3), nxt = new Float32Array(n * 3);
const alb = [0.19, 0.17, 0.16], NB = [1, -1, nx, -nx, nxy, -nxy];
for (let it = 0; it < 14; it++) {
  for (const c of cells) for (let a = 0; a < 3; a++) {
    let s = 0, w = 0;
    for (const d of NB) { const q = c + d; if (q >= 0 && q < n && O[q * 2]) { s += cur[q * 3 + a] + Math.min(D[q * 3 + a], 3) * alb[a] * 0.4; w++; } }
    nxt[c * 3 + a] = w ? (s / w) * 0.93 : 0;
  }
  [cur, nxt] = [nxt, cur];
}
/** Share of open sky overhead, so the mine mouth is dark instead of day-lit. */
function sky(x: number, y: number, z: number): number { if (z > 40) return 1; let s = 0; for (const [dx, dz] of [[0, 0], [0, 0.22], [0.4, 0.1], [-0.4, 0.1]]) { let hit = false; for (let h = 1.5; h < 24 && !hit; h += 1.5) hit = rock(x + dx * h, y + h, z + dz * h) > 0; if (!hit) s++; } return 0.07 + 0.93 * (s / 4); }
const out = new Uint8Array(n * 4);
for (const c of cells) {
  const i = c % nx, j = Math.floor(c / nx) % ldim[1], k = Math.floor(c / nxy), r = regionAt(org[0] + (i + 0.5) * lvox, org[1] + (j + 0.5) * lvox, org[2] + (k + 0.5) * lvox), o = O[c * 2] / 255, am = (0.35 + 0.65 * Math.min(1, o * 1.35)) * (r.id === 'stonehaven' ? sky(org[0] + (i + 0.5) * lvox, org[1] + (j + 0.5) * lvox, org[2] + (k + 0.5) * lvox) : 1);
  for (let a = 0; a < 3; a++) out[c * 4 + a] = Math.max(1, Math.min(255, Math.round(Math.sqrt((D[c * 3 + a] + cur[c * 3 + a] * 1.5 + r.ambient[a] * am) / LIGHT_SCALE) * 255)));
  out[c * 4 + 3] = O[c * 2 + 1];
}
// dilate two cells into rock so trilinear filtering at walls never pulls in black
for (let pass = 0; pass < 2; pass++) {
  const src = out.slice();
  for (let i = nxy; i < n - nxy; i++) {
    if (src[i * 4] || src[i * 4 + 1]) continue;
    let w = 0; const s = [0, 0, 0, 0];
    for (const d of NB) { const q = (i + d) * 4; if (src[q] || src[q + 1]) { for (let a = 0; a < 4; a++) s[a] += src[q + a]; w++; } }
    if (w) for (let a = 0; a < 4; a++) out[i * 4 + a] = Math.round(s[a] / w);
  }
}
const z = save('light.hbz', encodeLight(ldim as [number, number, number], org as [number, number, number], lvox, out));
console.log(`light: ${lights.length} lights, ${cells.length} open cells, volume ${ldim.join('x')}, ${(z / 1e6).toFixed(2)} MB gz; fill ${((t1 - t0) / 1000).toFixed(1)} s, shade ${((t2 - t1) / 1000).toFixed(1)} s, total ${((Date.now() - t0) / 1000).toFixed(1)} s`);
