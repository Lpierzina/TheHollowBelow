import type { Actor } from './actor.ts';
import type { Foe } from './enemy.ts';
import { clamp, type Vec3 } from './math.ts';
import type { Sim } from './sim.ts';

/** Where the middle of the screen points: a place on the rock, or on a creature. */
export interface Aim extends Vec3 { foe: Foe | null; /** Metres from the shooter. */ far: number; /** Nothing stands between the shooter's hands and that place. */ clear: boolean }

const REACH = 60;
/**
 * Follows the player's line of sight from the camera. The camera stands behind and to the side, so everything up to the
 * shooter is passed over. `kind` is how far off a creature may be (radians) and still be meant.
 */
export function sight(sim: Sim, a: Actor, eye: Vec3, yaw: number, pitch: number, kind: number): Aim {
  const c = Math.cos(pitch), dx = Math.sin(yaw) * c, dy = Math.sin(pitch), dz = Math.cos(yaw) * c, my = a.p.y + a.height * 0.74;
  const past = Math.max(0, (a.p.x - eye.x) * dx + (my - eye.y) * dy + (a.p.z - eye.z) * dz) + a.radius + 0.15, ox = eye.x + dx * past, oy = eye.y + dy * past, oz = eye.z + dz * past;
  const wall = sim.phys.cast(ox, oy, oz, dx, dy, dz, REACH), end = wall < 0 ? REACH : wall, d = Math.max(end, 2); const o: Aim = { x: ox + dx * d, y: oy + dy * d, z: oz + dz * d, foe: null, far: 0, clear: true };
  let best = kind; for (const f of sim.foes) {
    if (!sim.visible(f)) continue; const fx = f.p.x - ox, fz = f.p.z - oz, flat = dx * dx + dz * dz; if (flat < 1e-4) continue;
    // nearest the line comes to the creature's upright axis, then up or down onto its body
    const s = (fx * dx + fz * dz) / flat; if (s < 0 || s > end + f.radius + 0.6) continue; const y = clamp(oy + dy * s, f.p.y + 0.12, f.p.y + f.height), off = Math.hypot(ox + dx * s - f.p.x, oz + dz * s - f.p.z), up = Math.abs(oy + dy * s - y), miss = Math.max(0, Math.hypot(Math.max(0, off - f.radius), up)), ang = Math.atan2(miss, s + past);
    if (ang >= best || !sim.phys.sees({ x: ox, y: oy, z: oz }, { x: f.p.x, y, z: f.p.z })) continue; best = Math.max(ang, 1e-5); o.foe = f; o.x = f.p.x; o.y = y; o.z = f.p.z;
  }
  const hx = o.x - a.p.x, hy = o.y - my, hz = o.z - a.p.z, l = Math.hypot(hx, hy, hz) || 1; o.far = l; const gap = l - (o.foe ? o.foe.radius + 0.1 : 0.35); if (gap > 0.3) { const w = sim.phys.cast(a.p.x, my, a.p.z, hx / l, hy / l, hz / l, gap); o.clear = w < 0; }
  return o;
}
