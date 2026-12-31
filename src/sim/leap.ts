import type { Vec3 } from './math.ts';
import type { Nav } from './nav.ts';
import type { Physics } from './physics.ts';

/** Gravity of `walkMove`, for working out where a leap ends. */
const G = 15;
/** Off from here with this speed, in the air for `t` seconds, down at `to`. */
export interface Leap { to: Vec3; vx: number; vy: number; vz: number; t: number }

/** Whether the ground stops within the next steps that way: how far down it goes on, or 0 while there is floor. */
export function rim(ph: Physics, p: Vec3, dx: number, dz: number, ahead: number, deep: number): boolean {
  for (const f of [ahead, ahead + 0.3]) if (Number.isFinite(ph.ground(p.x + dx * f, p.y, p.z + dz * f, 0.35, deep))) return false;
  return true;
}
/** Speeds that carry somebody from one point to another, going up by `rise` first. */
export function arc(a: Vec3, b: Vec3, rise: number): Leap {
  const vy = Math.sqrt(2 * G * Math.max(0, rise)), t = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * G * (a.y - b.y)))) / G || 0.1;
  return { to: b, vx: (b.x - a.x) / t, vy, vz: (b.z - a.z) / t, t };
}
/** Nothing in the way of a body as wide as `r` along the whole flight. */
export function clear(ph: Physics, p: Vec3, l: Leap, r: number, h: number): boolean {
  const n = 7, a = { x: p.x, y: p.y + h / 2 + 0.06, z: p.z };
  for (let i = 1; i <= n; i++) {
    const t = (l.t * i) / n * 0.97, x = p.x + l.vx * t, y = p.y + h / 2 + 0.06 + l.vy * t - (G / 2) * t * t, z = p.z + l.vz * t, dx = x - a.x, dy = y - a.y, dz = z - a.z, d = Math.hypot(dx, dy, dz);
    if (ph.sweep(a, dx / d, dy / d, dz / d, r, d) < d - 1e-3) return false; a.x = x; a.y = y; a.z = z;
  }
  return true;
}
/**
 * Where an animal comes down when it leaps off an edge: open, level ground that leads on, with room for the whole body and
 * nothing in the way. As straight ahead as possible, and about as far out as the drop is deep, or as far as `want`.
 */
export function leapDown(ph: Physics, nav: Nav, p: Vec3, dx: number, dz: number, r: number, h: number, far: number, least: number, turns: readonly number[] = [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1], rise = 0.16, pace = 0, want = 0, who: 'human' | 'small' = 'small'): Leap | null {
  let best: Leap | null = null, bs = 1e9;
  for (const a of turns) {
    const s = Math.sin(a), c = Math.cos(a), ux = dx * c + dz * s, uz = dz * c - dx * s;
    for (let d = 1.1; d <= far; d += 0.35) {
      const x = p.x + ux * d, z = p.z + uz * d, g = ph.ground(x, p.y, z, Math.max(0.1, -least), 7.5), drop = p.y - g; if (!(drop >= least && drop < 7) || ph.normal.y < 0.8) continue;
      const cost = Math.abs(a) * 2.2 + Math.abs(d - Math.min(far, Math.max(want, 1.3 + drop * 0.42, pace * Math.sqrt(Math.max(0, drop) / 7.5) * 0.9))); if (cost >= bs) continue;
      let ok = true; for (let i = 0; i < 6 && ok; i++) { const q = i * Math.PI / 3, k = ph.ground(x + Math.cos(q) * (r + 0.06), g, z + Math.sin(q) * (r + 0.06), 0.6, 0.6); ok = Math.abs(k - g) < 0.3; } if (!ok) continue;
      const to = { x, y: g, z }, n = nav.nearest(who, to, 0.4); if (!n || Math.abs(n.y - g) > 0.4 || !nav.connected(who, n)) continue;
      if (ph.cast(x, g + h * 0.7, z, ux, 0, uz, r + 0.55) >= 0) continue; // room for the head as well
      const l = arc(p, to, rise); if (!clear(ph, p, l, r * 0.85, h)) continue; bs = cost; best = l;
    }
  }
  return best;
}
/** Standing on something no wider than a plank, with nothing under it on either side: the way it runs, or null. */
export function plank(ph: Physics, p: Vec3, r: number): number | null {
  const w = r * 0.9, deep = (a: number): boolean => !Number.isFinite(ph.ground(p.x + Math.sin(a) * w, p.y, p.z + Math.cos(a) * w, 0.25, 0.75));
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 6; if (deep(a) && deep(a + Math.PI)) return a; } return null;
}
