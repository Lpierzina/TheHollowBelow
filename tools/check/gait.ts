/**
 * How naturally an animal's legs move: how high the knees come, whether loaded paws slide, how far a joint jumps from frame to frame.
 *   npx tsx tools/check/gait.ts [fen,onyx,bristle] [walk,trot,lope,gallop,...]
 */
import { Group, Vector3, type Object3D } from 'three';
import { createBristleAnimator } from '../../src/render/anim/bristle.ts';
import { createFenAnimator } from '../../src/render/anim/fen.ts';
import { createOnyxAnimator } from '../../src/render/anim/onyx.ts';
import type { Quadruped } from '../../src/render/anim/quadruped.ts';
import { restView } from '../../src/render/anim/types.ts';
import { SCENES } from '../viewer/companions.scenes.ts';
import { at, loadBare } from './skin.ts';

const MAKE = { fen: createFenAnimator, onyx: createOnyxAnimator, bristle: createBristleAnimator };
export type Beast = keyof typeof MAKE;
export interface GaitReport {
  who: Beast; what: string;
  /** Highest the thigh gets above the line from hip straight down, in degrees below the horizontal of the pelvis (negative = above it). */
  thigh: number;
  /** Highest knee, as a share of the hip's height above the ground. */
  knee: number;
  /** Mean speed of a paw that stands on the ground, m/s. */
  slip: number;
  /** Largest step of any leg joint against its own path in one frame at 60 a second, millimetres. */
  jump: number; joint: string;
}

export async function gaitReport(who: Beast, what: string, from = 1, to = 3): Promise<GaitReport> {
  const root = await loadBare(`chars/${who}.glb`), holder = new Group(); holder.add(root); const an = MAKE[who](root), v = restView(who), dt = 1 / 60;
  const b = (n: string): Object3D => { const o = root.getObjectByName(n); if (!o) throw new Error(`${who} has no ${n}`); return o; };
  const legs = ['l', 'r'].map((s) => ({ hip: b(`femur_${s}`), knee: b(`tibia_${s}`) })), paws = ['paw_f_l', 'paw_f_r', 'paw_h_l', 'paw_h_r'].map((n) => ({ o: b(n), down: false, last: new Vector3() }));
  const names = ['humerus', 'radius', 'carpus', 'paw_f', 'femur', 'tibia', 'tarsus', 'paw_h'].flatMap((n) => [`${n}_l`, `${n}_r`]), J = names.map((n) => ({ n, o: b(n), a: new Vector3(), b: new Vector3() }));
  const out: GaitReport = { who, what, thigh: 90, knee: 0, slip: 0, jump: 0, joint: '' }, H = new Vector3(), K = new Vector3(), D = new Vector3(); let slips = 0, n = 0;
  for (let i = 0; i < to / dt; i++) {
    const t = i * dt; SCENES[what](t, v, dt); v.speed = Math.hypot(v.vx, v.vz); v.yaw += v.turnRate * dt; v.x += v.vx * dt; v.z += v.vz * dt; if (v.mode !== 'ground' || v.y > 0) v.y += v.vy * dt;
    an.update(dt, v); holder.position.set(v.x, v.y, v.z); holder.rotation.y = v.yaw; holder.updateMatrixWorld(true);
    if (t >= from) {
      for (const l of legs) { at(l.hip, H); at(l.knee, K); D.copy(K).sub(H).normalize(); const f = D.x * Math.sin(v.yaw) + D.z * Math.cos(v.yaw); if (f > 0) out.thigh = Math.min(out.thigh, (Math.asin(-D.y) * 180) / Math.PI); out.knee = Math.max(out.knee, (K.y - v.y) / (H.y - v.y)); }
      paws.forEach((p, k) => { const down = !(an as Quadruped).legs[k].swing; if (down && p.down) { at(p.o, K); slips += Math.hypot(K.x - p.last.x, K.y - p.last.y, K.z - p.last.z) / dt; n++; } p.down = down; });
      for (const j of J) { at(j.o, K); const e = Math.hypot(K.x - 2 * j.b.x + j.a.x, K.y - 2 * j.b.y + j.a.y, K.z - 2 * j.b.z + j.a.z) * 1000; if (e > out.jump) { out.jump = e; out.joint = `${j.n}@${t.toFixed(2)}`; } }
    }
    for (const p of paws) at(p.o, p.last); for (const j of J) { j.a.copy(j.b); at(j.o, j.b); }
  }
  out.slip = slips / Math.max(n, 1); return out;
}

if (process.argv[1]?.endsWith('gait.ts')) {
  const who = (process.argv[2] ?? 'fen,onyx,bristle').split(',') as Beast[], what = (process.argv[3] ?? 'walk,trot,lope,gallop').split(',');
  for (const w of who) for (const s of what) { const r = await gaitReport(w, s); console.log(`${w.padEnd(8)}${s.padEnd(10)} thigh ${r.thigh.toFixed(0).padStart(4)}° below level   knee ${(r.knee * 100).toFixed(0).padStart(4)} % of hip height   slip ${r.slip.toFixed(3)} m/s   jump ${r.jump.toFixed(0).padStart(4)} mm ${r.joint}`); }
}
