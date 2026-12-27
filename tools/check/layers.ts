/**
 * Do layers of clothing keep their order? Whatever lies under a layer in the modelled pose has to stay under it while the character moves:
 *   npx tsx tools/check/layers.ts [name,...] [scenario,...]
 */
import { Group } from 'three';
import { createHumanAnimator, type HumanStyle } from '../../src/render/anim/human.ts';
import { decodeHumanClips } from '../../src/render/anim/human_clips.ts';
import { SCENARIOS, Sim } from '../viewer/human.scn.ts';
import { LAYER, LAYER_UNITS } from '../../src/render/layers.ts';
import { bytes, loadBare, Posed, skinned } from './skin.ts';

export interface LayerReport { who: string; what: string; /** Share of the outer clothing that something hidden shows through, percent: mean and worst frame. */ mean: number; worst: number; at: number; where: string }
const lib = decodeHumanClips(bytes('anim/human.bin')), REACH = 0.045, FRONT = 0.03, SPOTS = [[0.33, 0.33], [0.66, 0.17], [0.17, 0.66], [0.17, 0.17]];

export async function layerReport(who: string, scenarios: string[], every = 7): Promise<LayerReport[]> {
  const root = await loadBare(`chars/${who}.glb`), holder = new Group(); holder.add(root); const style = (['kael', 'nyra', 'bram', 'elara'].includes(who) ? who : 'npc') as HumanStyle, anim = createHumanAnimator(root, style, lib);
  const mesh = skinned(root).sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count)[0], P = new Posed(mesh), idx = mesh.geometry.index!.array, nT = idx.length / 3, p = P.p; holder.updateMatrixWorld(true); P.update();
  // pieces: what hangs together by position
  const seen = new Map<string, number>(), par: number[] = [], id = new Int32Array(P.n), find = (x: number): number => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
  for (let i = 0; i < P.n; i++) { const k = `${p[i * 3].toFixed(4)},${p[i * 3 + 1].toFixed(4)},${p[i * 3 + 2].toFixed(4)}`; let j = seen.get(k); if (j === undefined) { j = par.length; par.push(j); seen.set(k, j); } id[i] = j; }
  for (let t = 0; t < nT; t++) { const a = find(id[idx[t * 3]]); par[find(id[idx[t * 3 + 1]])] = a; par[find(id[idx[t * 3 + 2]])] = a; }
  const piece = new Int32Array(nT); for (let t = 0; t < nT; t++) piece[t] = find(id[idx[t * 3]]);
  const legW = P.weight(/^(calf|foot|toe)/), coat = P.weight(/^coat_/), torso = P.weight(/^(coat|hips|spine|thigh)/), leg = new Set<number>(); for (let i = 0; i < P.n; i++) if (legW[i] > 0.5) leg.add(find(id[i]));
  // the renderer draws covered layers deeper (src/render/layers.ts); a slanted view still has to be safe
  const la = process.env.RAW ? undefined : mesh.geometry.attributes._layer, deep = (t: number): number => (la ? (la.getX(idx[t * 3]) + la.getX(idx[t * 3 + 1]) + la.getX(idx[t * 3 + 2])) / 3 : 0);
  const G = new Float32Array(nT * 13); // corner, two edges, normal, bounding radius
  const pose = (): void => { for (let t = 0; t < nT; t++) { const o = t * 13, a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3; for (let k = 0; k < 3; k++) { G[o + k] = p[a + k]; G[o + 3 + k] = p[b + k] - p[a + k]; G[o + 6 + k] = p[c + k] - p[a + k]; } const nx = G[o + 4] * G[o + 8] - G[o + 5] * G[o + 7], ny = G[o + 5] * G[o + 6] - G[o + 3] * G[o + 8], nz = G[o + 3] * G[o + 7] - G[o + 4] * G[o + 6], l = Math.hypot(nx, ny, nz) || 1; G[o + 9] = nx / l; G[o + 10] = ny / l; G[o + 11] = nz / l; G[o + 12] = Math.max(Math.hypot(G[o + 3], G[o + 4], G[o + 5]), Math.hypot(G[o + 6], G[o + 7], G[o + 8])); } };
  /** Calls back with every outward-looking triangle within `reach` along the normal (dir 1) or against it (dir -1) of a spot on triangle t. */
  const look = (t: number, spot: number[], dir: number, reach: number, list: Int32Array, hit: (s: number, d: number) => void): void => {
    const o = t * 13, nx = G[o + 9] * dir, ny = G[o + 10] * dir, nz = G[o + 11] * dir, x = G[o] + G[o + 3] * spot[0] + G[o + 6] * spot[1], y = G[o + 1] + G[o + 4] * spot[0] + G[o + 7] * spot[1], z = G[o + 2] + G[o + 5] * spot[0] + G[o + 8] * spot[1];
    for (const s of list) {
      const q = s * 13, dx = x - G[q], dy = y - G[q + 1], dz = z - G[q + 2], r = G[q + 12] + reach; if (dx * dx + dy * dy + dz * dz > r * r || s === t) continue; const facing = G[q + 9] * nx * dir + G[q + 10] * ny * dir + G[q + 11] * nz * dir; if (facing < 0.05) continue;
      const hx = ny * G[q + 8] - nz * G[q + 7], hy = nz * G[q + 6] - nx * G[q + 8], hz = nx * G[q + 7] - ny * G[q + 6], det = G[q + 3] * hx + G[q + 4] * hy + G[q + 5] * hz; if (Math.abs(det) < 1e-13) continue; const u = (dx * hx + dy * hy + dz * hz) / det; if (u < 0 || u > 1) continue;
      const kx = dy * G[q + 5] - dz * G[q + 4], ky = dz * G[q + 3] - dx * G[q + 5], kz = dx * G[q + 4] - dy * G[q + 3], v = (nx * kx + ny * ky + nz * kz) / det; if (v < 0 || u + v > 1) continue; const d = (G[q + 6] * kx + G[q + 7] * ky + G[q + 8] * kz) / det; if (d > 2e-4 && d < reach) hit(s, d);
    }
  };
  pose(); const near: number[] = [], outer: number[] = []; let area = 0;
  for (let t = 0; t < nT; t++) { const v = [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]], o = t * 13; if (v.every((i) => torso[i] > 0.6)) near.push(t); if (v.every((i) => torso[i] > 0.9) && !leg.has(piece[t]) && G[o + 9] * p[v[0] * 3] + G[o + 11] * (p[v[0] * 3 + 2] + 0.02) > 0) outer.push(t); }
  // only what is hidden and lies within a hand's breadth can come through a spot
  const around = (t: number, s: number[], under: Set<number>): Int32Array => { const o = t * 13, x = [0, 1, 2].map((k) => G[o + k] + G[o + 3 + k] * s[0] + G[o + 6 + k] * s[1]); return list.filter((h) => { if (!under.has(piece[h])) return false; const q = h * 13; return Math.hypot(x[0] - G[q], x[1] - G[q + 1], x[2] - G[q + 2]) < G[q + 12] + 0.12; }); };
  const list = Int32Array.from(near), spots: { t: number; s: number[]; w: number; near: Int32Array }[] = [];
  for (const t of outer) { const o = t * 13, w = Math.hypot(G[o + 4] * G[o + 8] - G[o + 5] * G[o + 7], G[o + 5] * G[o + 6] - G[o + 3] * G[o + 8], G[o + 3] * G[o + 7] - G[o + 4] * G[o + 6]) / 2 / SPOTS.length; for (const s of SPOTS) { let open = true; look(t, s, 1, REACH, list, () => { open = false; }); if (!open) continue; const under = new Set<number>(); look(t, s, -1, REACH * 1.6, list, (h) => { if (piece[h] !== piece[t]) under.add(piece[h]); }); if (under.size) { spots.push({ t, s, w, near: around(t, s, under) }); area += w; } } }
  const out: LayerReport[] = [];
  for (const what of scenarios) {
    anim.reset(); const sim = new Sim(SCENARIOS[what], lib); let f = 0, sum = 0, n = 0, worst = 0, at = 0; const by = new Map<string, number>();
    while (sim.t < SCENARIOS[what].dur) {
      const v = sim.step(1 / 30); holder.position.set(v.x, v.y, v.z); holder.rotation.y = v.yaw; anim.update(1 / 30, v); if (++f % every) continue; holder.updateMatrixWorld(true); P.update(); pose(); let bad = 0;
      for (const q of spots) { let s = -1; look(q.t, q.s, 1, FRONT, q.near, (h, d) => { if (d / 0.7 > (deep(h) - deep(q.t)) * (LAYER / LAYER_UNITS)) s = h; }); if (s >= 0) { bad += q.w; const k = `${leg.has(piece[s]) ? 'leg' : coat[idx[s * 3]] > 0.2 ? 'cloth' : 'body'}`; by.set(k, (by.get(k) ?? 0) + q.w); } }
      const share = (bad / area) * 100; sum += share; n++; if (share > worst) { worst = share; at = sim.t; }
    }
    out.push({ who, what, mean: sum / n, worst, at, where: [...by].sort((a, b) => b[1] - a[1]).map(([k, w]) => `${k} ${((w / area / n) * 100).toFixed(2)}`).join(', ') });
  }
  return out;
}

if (process.argv[1]?.endsWith('layers.ts')) {
  const [h = 'nyra,kael,bram,elara', s = 'stand,startstop,combo,heavy,dodge,crouch,jump'] = process.argv.slice(2);
  for (const who of h.split(',')) { const r = await layerReport(who, s.split(',')); for (const x of r) console.log(`${x.who.padEnd(8)} ${x.what.padEnd(10)} hidden layers show through ${x.mean.toFixed(2).padStart(5)} %  worst ${x.worst.toFixed(2).padStart(5)} % at ${x.at.toFixed(2)}  ${x.where}`); console.log(`${who.padEnd(8)} mean ${(r.reduce((a, x) => a + x.mean, 0) / r.length).toFixed(2)} %`); }
}
