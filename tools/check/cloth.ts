/**
 * How much of the body shows through the cloth. Plays scripted moves on the real meshes; every body point that the cape or coat covers in the
 * modelled pose has to stay behind it:   npx tsx tools/check/cloth.ts [hero,...] [scenario,...]
 */
import { Group, Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { createHumanAnimator, type HumanStyle } from '../../src/render/anim/human.ts';
import { decodeHumanClips } from '../../src/render/anim/human_clips.ts';
import { SCENARIOS, Sim } from '../viewer/human.scn.ts';
import { bytes, loadBare, Posed, skinned } from './skin.ts';

export interface ClothReport { who: string; what: string; /** Share of covered body points that poke out, in percent: mean and worst frame. */ mean: number; worst: number; at: number; /** Deepest point in metres. */ depth: number; /** Share of what is worn over the cloth that it has slipped over, in percent. */ under: number; /** Mean speed of the cloth's tips over the character's own, m/s. */ stir: number; /** How far the tips are from where the modelled shape would hang, in metres: cloth that floats off the body scores high. */ lift: number; where: string }
const TIP = new Vector3(), lib = decodeHumanClips(bytes('anim/human.bin'));

/** Signed distances of points to the sheet in front of or behind them; NaN where there is none. Positive is outside. */
function heights(P: Posed, tris: Int32Array, pts: number[], lo: number, hi: number, out: Float32Array): void {
  const p = P.p, n = tris.length / 3, c = new Float32Array(n * 12), reach = Math.max(hi, -lo);
  for (let t = 0; t < n; t++) {
    const a = tris[t * 3] * 3, b = tris[t * 3 + 1] * 3, d = tris[t * 3 + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const cx = (p[a] + p[b] + p[d]) / 3, cy = (p[a + 1] + p[b + 1] + p[d + 1]) / 3, cz = (p[a + 2] + p[b + 2] + p[d + 2]) / 3, r = Math.max(Math.hypot(p[a] - cx, p[a + 1] - cy, p[a + 2] - cz), Math.hypot(p[b] - cx, p[b + 1] - cy, p[b + 2] - cz), Math.hypot(p[d] - cx, p[d + 1] - cy, p[d + 2] - cz)) + reach; c.set([cx, cy, cz, r * r, nx, ny, nz, 0], t * 12);
  }
  for (let i = 0; i < pts.length; i++) {
    const q = pts[i] * 3, x = p[q], y = p[q + 1], z = p[q + 2]; let best = NaN;
    for (let t = 0; t < n; t++) {
      const o = t * 12, dx = x - c[o], dy = y - c[o + 1], dz = z - c[o + 2]; if (dx * dx + dy * dy + dz * dz > c[o + 3]) continue; const nx = c[o + 4], ny = c[o + 5], nz = c[o + 6], h = dx * nx + dy * ny + dz * nz; if (h < lo || h > hi || Math.abs(h) >= Math.abs(best)) continue;
      const fx = x - h * nx, fy = y - h * ny, fz = z - h * nz; let inside = true; for (let e = 0; e < 3 && inside; e++) { const a = tris[t * 3 + e] * 3, b = tris[t * 3 + ((e + 1) % 3)] * 3, ex = p[b] - p[a], ey = p[b + 1] - p[a + 1], ez = p[b + 2] - p[a + 2], gx = fx - p[a], gy = fy - p[a + 1], gz = fz - p[a + 2]; inside = (ey * gz - ez * gy) * nx + (ez * gx - ex * gz) * ny + (ex * gy - ey * gx) * nz >= -1e-7; } if (inside) best = h;
    } out[i] = best;
  }
}

/** Where a strand's tip would be with every bone of the strand at its modelled angle. */
const restQ = new Map<string, Quaternion>(), RT = new Vector3(), RM = new Matrix4(), RL = new Matrix4(), ONE = new Vector3(1, 1, 1);
function tipRest(t: Object3D): Vector3 { const up: Object3D[] = []; let o: Object3D = t; while (/^(cloak|coat)_/.test(o.name)) { up.unshift(o); o = o.parent!; } RM.copy(o.matrixWorld); for (const b of up) RM.multiply(RL.compose(b.position, restQ.get(b.uuid)!, ONE)); return RT.set(0, t.position.length(), 0).applyMatrix4(RM); }

export async function clothReport(who: string, what: string, fps = 30, every = 5): Promise<ClothReport[]> {
  const root = await loadBare(`chars/${who}.glb`), holder = new Group(); holder.add(root); root.traverse((o) => { if (/^(cloak|coat)_/.test(o.name)) restQ.set(o.uuid, o.quaternion.clone()); }); const style = (['kael', 'nyra', 'bram', 'elara'].includes(who) ? who : 'npc') as HumanStyle, anim = createHumanAnimator(root, style, lib);
  const mesh = skinned(root).sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count)[0], P = new Posed(mesh); holder.updateMatrixWorld(true); P.update(); const P0 = Float32Array.from(P.p);
  const T = mesh.geometry.index!, names = mesh.skeleton.bones.map((b) => b.name), I = mesh.geometry.attributes.skinIndex, W = mesh.geometry.attributes.skinWeight, bone = (i: number): string => { let b = 0; for (let k = 1; k < 4; k++) if (W.getComponent(i, k) > W.getComponent(i, b)) b = k; return names[I.getComponent(i, b)]; };
  const cape = P.weight(/^cloak_/), coat = P.weight(/^coat_/), groups = (['cloak', 'coat'] as const).map((g) => {
    const w = g === 'cloak' ? cape : coat, tris: number[] = []; let body: number[] = [];
    for (let t = 0; t < T.count; t += 3) { const v = [T.getX(t), T.getX(t + 1), T.getX(t + 2)]; if (v.every((i) => w[i] > 0.5 && P.nr[i * 3] * P.p[i * 3] + P.nr[i * 3 + 2] * (P.p[i * 3 + 2] + 0.02) > 0)) tris.push(...v); } // the outer side only
    for (let i = 0; i < P.n; i++) if (cape[i] < 0.02 && (g === 'cloak' || coat[i] < 0.02) && !/arm|hand|clavicle|thumb|index|grip/.test(bone(i))) body.push(i);
    const s = new Int32Array(tris), h = new Float32Array(body.length); heights(P, s, body, -0.16, 0.05, h); const h2 = new Float32Array(body.length); heights(P, s, body, -0.05, 0.16, h2); const worn = body.filter((b, i) => h2[i] > 0.02 && /chest|spine/.test(bone(b))); body = body.filter((_, i) => h[i] < 0.001); const tips: Object3D[] = []; root.traverse((o) => { if (new RegExp(`^${g}_.*[2-9]$`).test(o.name) && !o.children.some((c) => /_[a-z]+\d$/.test(c.name))) tips.push(o); }); return { g, tris: s, body, worn, h: new Float32Array(body.length), h2: new Float32Array(worn.length), tips, last: tips.map(() => new Vector3()) };
  }).filter((g) => g.tris.length > 90 && g.body.length > 30);
  const acc = groups.map((g) => ({ g, sum: 0, n: 0, worst: 0, at: 0, depth: 0, under: 0, stir: 0, lift: 0, w: new Map<string, number>() }));
  anim.reset(); const sim = new Sim(SCENARIOS[what], lib); let f = 0;
  while (sim.t < SCENARIOS[what].dur) {
    const v = sim.step(1 / fps); holder.position.set(v.x, v.y, v.z); holder.rotation.y = v.yaw; anim.update(1 / fps, v);
    for (const a of acc) a.g.tips.forEach((t, i) => { const p = t.localToWorld(TIP.set(0, t.position.length(), 0)).sub(holder.position); if (f > 30) a.stir += (p.distanceTo(a.g.last[i]) * fps) / a.g.tips.length; a.g.last[i].copy(p); a.lift += tipRest(t).distanceTo(t.localToWorld(TIP.set(0, t.position.length(), 0))) / a.g.tips.length; }); if (f++ % every) continue; holder.updateMatrixWorld(true); P.update();
    for (const a of acc) { heights(P, a.g.tris, a.g.body, -0.06, 0.08, a.g.h); let poke = 0; a.g.body.forEach((b, i) => { const h = a.g.h[i]; if (h > 0.004) { poke++; if (h > a.depth) a.depth = h; const k = process.env.MAP ? `${P0[b * 3].toFixed(1)}/${P0[b * 3 + 1].toFixed(1)}` : bone(b); a.w.set(k, (a.w.get(k) ?? 0) + 1); } }); const s = (100 * poke) / a.g.body.length; a.sum += s; heights(P, a.g.tris, a.g.worn, -0.3, 0.05, a.g.h2); a.under += a.g.worn.length ? (100 * a.g.h2.reduce((q, h) => q + (h < -0.004 ? 1 : 0), 0)) / a.g.worn.length : 0; a.n++; if (s > a.worst) { a.worst = s; a.at = sim.t; } }
  }
  return acc.map((a) => ({ who, what: `${what}/${a.g.g}`, mean: a.sum / a.n, worst: a.worst, at: a.at, depth: a.depth, under: a.under / a.n, stir: a.stir / Math.max(1, f - 31), lift: a.lift / Math.max(1, f), where: [...a.w].sort((x, y) => y[1] - x[1]).slice(0, process.env.MAP ? 14 : 4).map((x) => x[0] + ':' + Math.round(x[1] / a.n)).join(' ') }));
}

if (process.argv[1]?.endsWith('cloth.ts')) {
  const [h = 'nyra,kael,bram,elara', s = 'stand,startstop,turn,combo,heavy,dodge,crouch,hit,jump'] = process.argv.slice(2); let tot = 0, n = 0;
  for (const who of h.split(',')) for (const what of s.split(',')) for (const r of await clothReport(who, what)) { tot += r.mean; n++; console.log(`${r.who.padEnd(6)} ${r.what.padEnd(16)} through ${r.mean.toFixed(1).padStart(5)} %  worst ${r.worst.toFixed(1).padStart(5)} % at ${r.at.toFixed(2)}  depth ${(r.depth * 1000).toFixed(0).padStart(3)} mm  over the pack ${r.under.toFixed(1).padStart(4)} %  stir ${r.stir.toFixed(2)}  lift ${r.lift.toFixed(3)}  ${r.where}`); }
  console.log('mean', (tot / n).toFixed(2), '%');
}
