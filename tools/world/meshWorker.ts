import { parentPort } from 'node:worker_threads';
import { MeshoptSimplifier } from 'meshoptimizer';
import { existsSync } from 'node:fs';
import { decodeFalls } from '../../src/world/falls.ts';
import { load } from './common.ts';
import { PATHS, WATERS } from '../../src/world/layout.ts';
import { noise3, fbm3 } from '../../src/world/noise.ts';
import { primsIn, rock } from '../../src/world/sdf.ts';
import type { TerrainChunk } from '../../src/world/terrain.ts';
import { meshChunk, STYLES, VOX } from './mesher.ts';

/** Points along every waterfall and the reach of its water: the rock around them is soaked. */
const COURSE: [number, number, number, number][] = existsSync('public/assets/world/falls.hbz') ? decodeFalls(load('falls.hbz')).flatMap((f) => Array.from({ length: Math.ceil(f.rows / 2) }, (_, r) => { const a = r * 2 * f.cols * 3, b = a + (f.cols - 1) * 3, p = f.pos; return [(p[a] + p[b]) / 2, (p[a + 1] + p[b + 1]) / 2, (p[a + 2] + p[b + 2]) / 2, Math.min(4, Math.hypot(p[a] - p[b], p[a + 2] - p[b + 2]) / 2 + 0.4)] as [number, number, number, number]; })) : [];
let SOAKED = COURSE;
const SUB = 32, S = SUB * VOX;
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const ss = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
function segDist(px: number, pz: number, a: readonly number[], b: readonly number[], ix = 0, iz = 1): number {
  const dx = b[ix] - a[ix], dz = b[iz] - a[iz], t = clamp(((px - a[ix]) * dx + (pz - a[iz]) * dz) / (dx * dx + dz * dz || 1));
  return Math.hypot(px - a[ix] - dx * t, pz - a[iz] - dz * t);
}

function materials(x: number, y: number, z: number, ny: number, style: string, out: number[]): void {
  const n = fbm3(x * 0.4, y * 0.4, z * 0.4, 2), up = ss(0.55, 0.82, ny + n * 0.12);
  let r = 0, g = 0, m = 0, p = 0, wet = 0;
  if (style === 'terrain') {
    let path = 0, cob = 0;
    for (const q of PATHS) for (let i = 0; i + 1 < q.p.length; i++) {
      const d = segDist(x, z, q.p[i], q.p[i + 1]), k = 1 - ss(q.w - 0.5, q.w + 0.9, d + n * 0.9);
      if (q.cobble) cob = Math.max(cob, k); else path = Math.max(path, k);
    }
    const flat = ss(0.62, 0.86, ny + n * 0.2);
    r = 1 - flat; p = flat * cob; g = flat * (1 - cob) * Math.max(path, ss(0.35, 0.6, noise3(x * 0.11, 2, z * 0.11)) * 0.7); m = flat - p - g;
  } else if (style === 'masonry') {
    const broken = ss(0.42, 0.62, noise3(x * 0.16 + 9, y * 0.2, z * 0.16) + n * 0.2);
    p = up * (1 - broken); g = up * broken; m = (1 - up) * (1 - broken); r = (1 - up) * broken;
    wet = 0.25;
  } else {
    g = up; r = 1 - up; wet = style === 'cave' ? 0.35 : 0.18;
  }
  wet += ss(0.15, 0.6, noise3(x * 0.13, y * 0.05 + 4, z * 0.13)) * 0.45;
  for (const w of WATERS) {
    if (w.kind === 'abyss') { wet = Math.max(wet, ss(-58, -70, y)); continue; }
    if (Math.abs(y - w.p[0][1]) > 2.5) continue;
    const d = w.p.length > 1 ? Math.min(...w.p.slice(1).map((b, i) => segDist(x, z, w.p[i], b, 0, 2))) - w.w / 2 : Math.hypot((x - w.p[0][0]) / w.w, (z - w.p[0][2]) / (w.l ?? w.w)) * 2 - 1;
    wet = Math.max(wet, 1 - ss(0, 1.6, d + n * 0.5));
  }
  for (const q of SOAKED) { const d = Math.hypot(x - q[0], (y - q[1]) * 0.8, z - q[2]); if (d < q[3] + 3.4) wet = Math.max(wet, 1 - ss(q[3], q[3] + 3.4, d + n * 1.6)); }
  out[0] = r; out[1] = g; out[2] = m; out[3] = p; out[4] = clamp(wet);
}

export function group(ox: number, oy: number, oz: number, subs: number): TerrainChunk | null {
  const P: number[] = [], N: number[] = [], St: number[] = [], I: number[] = [], weld = new Map<string, number>();
  // the open sky ends at the edge of the carved volume; that edge is not rock
  const lid = (i: number) => (P[i * 3 + 2] > 8 || P[i * 3 + 1] > 18) && P[i * 3 + 1] > -50 && (P[i * 3 + 1] > 59.4 || (P[i * 3 + 2] < -23.4 && P[i * 3 + 1] > 18) || Math.abs(P[i * 3]) > 89.4 || P[i * 3 + 2] > 129.4);
  for (let k = 0; k < subs; k++) for (let j = 0; j < subs; j++) for (let i = 0; i < subs; i++) {
    const m = meshChunk(ox + i * S, oy + j * S, oz + k * S, SUB);
    if (!m) continue;
    const map = new Uint32Array(m.pos.length / 3);
    for (let q = 0; q < map.length; q++) {
      const x = m.pos[q * 3], y = m.pos[q * 3 + 1], z = m.pos[q * 3 + 2], key = `${Math.round(x * 512)},${Math.round(y * 512)},${Math.round(z * 512)}`;
      let id = weld.get(key);
      if (id === undefined) { id = P.length / 3; weld.set(key, id); P.push(x, y, z); N.push(m.nrm[q * 3], m.nrm[q * 3 + 1], m.nrm[q * 3 + 2]); St.push(m.style[q]); }
      map[q] = id;
    }
    for (let q = 0; q < m.idx.length; q += 3) { const a = map[m.idx[q]], b = map[m.idx[q + 1]], c = map[m.idx[q + 2]]; if (a !== b && b !== c && a !== c && !(lid(a) && lid(b) && lid(c))) I.push(a, b, c); }
  }
  if (!I.length) return null;
  SOAKED = COURSE.filter((q) => [ox, oy, oz].every((o, a) => q[a] > o - 8 && q[a] < o + subs * S + 8));
  const n = P.length / 3, pos = new Float32Array(P), attr = new Float32Array(n * 6), mat: number[] = [], W = new Float32Array(n * 5);
  for (let q = 0; q < n; q++) {
    materials(P[q * 3], P[q * 3 + 1], P[q * 3 + 2], N[q * 3 + 1], STYLES[St[q]], mat);
    W.set(mat, q * 5);
    attr.set([N[q * 3], N[q * 3 + 1], N[q * 3 + 2], mat[1], mat[2], mat[3]], q * 6);
  }
  const cx = ox + (subs * S) / 2, cy = oy + (subs * S) / 2, cz = oz + (subs * S) / 2;
  const far = cx < -92 || cy < -58 || cy > 24 || (cz > 21 && (Math.abs(cx) > 52 || cz > 112));
  const high = cx < -26 && cz < -90 && cz > -166 && (cy < -40 || cy > -20), err = far ? 0.16 : high ? 0.085 : 0.045, wN = far ? 0.12 : high ? 0.08 : 0.05, wM = far ? 0.12 : 0.09;
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(I), pos, 3, attr, 6, [wN, wN, wN, wM, wM, wM], null, 0, err, ['LockBorder', 'ErrorAbsolute']);
  const [remap, cnt] = MeshoptSimplifier.compactMesh(idx);
  const o: TerrainChunk = { surface: cz > 21 && cy > -40, far, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], positions: new Float32Array(cnt * 3), normals: new Int8Array(cnt * 4), weights: new Uint8Array(cnt * 4), ao: new Uint8Array(cnt), indices: idx };
  const pr = primsIn(ox - 5, oy - 5, oz - 5, ox + subs * S + 5, oy + subs * S + 5, oz + subs * S + 5);
  for (let q = 0; q < n; q++) {
    const t = remap[q]; if (t === 0xffffffff) continue;
    let s = 0;
    const x = P[q * 3], y = P[q * 3 + 1], z = P[q * 3 + 2], nx = N[q * 3], ny = N[q * 3 + 1], nz = N[q * 3 + 2];
    for (let a = 0; a < 3; a++) { const v = P[q * 3 + a]; o.positions[t * 3 + a] = v; o.min[a] = Math.min(o.min[a], v); o.max[a] = Math.max(o.max[a], v); }
    o.normals.set([Math.round(nx * 127), Math.round(ny * 127), Math.round(nz * 127), Math.round(W[q * 5 + 4] * 127)], t * 4);
    for (let a = 0; a < 4; a++) { o.weights[t * 4 + a] = Math.round(clamp(W[q * 5 + a]) * 255); }
    // distance-field ambient occlusion along the normal
    let occ = 0, wgt = 0;
    for (const d of [0.35, 0.8, 1.6, 2.8]) { const f = -rock(x + nx * d, y + ny * d, z + nz * d, pr); occ += Math.max(0, d - Math.max(f, 0)) / d / (1 + d * 0.5); wgt += 1 / (1 + d * 0.5); s++; }
    o.ao[t] = Math.round(clamp(1 - (occ / wgt) * 1.15) * 255);
  }
  return o;
}

parentPort?.on('message', async (m: { id: number; x: number; y: number; z: number; subs: number }) => {
  await MeshoptSimplifier.ready;
  parentPort!.postMessage({ id: m.id, chunk: group(m.x, m.y, m.z, m.subs) });
});
