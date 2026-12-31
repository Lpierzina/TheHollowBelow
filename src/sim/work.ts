import type { InteractDef } from '../world/entities.ts';
import type { Physics } from './physics.ts';
import { clamp, lerp, type Vec3 } from './math.ts';

/**
 * How a mechanism is worked: where somebody stands for it, how they move along with it, and what their hands, or the muzzle or
 * the claws of an animal, are on while it moves. The rules place the body by it and the picture places the hands, so both agree.
 */
export interface Place { x: number; y: number; z: number; yaw: number }
export interface Job {
  id: string; /** Will not give: pinned or braked. */ jam: boolean; /** Bit 1 the left hand, bit 2 the right. Animals use their mouths. */ hands: number;
  /** Where the body is when the mechanism has come `k` of its way. `y` stays NaN when the floor decides. */
  path(k: number, o: Place): void;
  /** What the hand on `side` (0 left, 1 right) is on by then; returns how firmly, 0..1. */
  grip(k: number, side: 0 | 1, o: Vec3): number;
  /** Direction of the bar in the hands; zero when it is no bar. */
  bar(k: number, o: Vec3): void;
}
/** On the way to a mechanism: the spot, the heading there, the corners before it, and what happens on arrival. */
export interface Errand { x: number; y: number; z: number; yaw: number; t: number; far: number; via?: Vec3[]; go: (there: boolean) => void }
/** State of a moving part. `by` is asked whether the work still goes on; a part that is let go of too soon falls back. */
export interface Mech { t: number; dur: number; done: boolean; jam?: boolean; spring?: boolean; back?: boolean; by?: () => boolean }

const D = Math.PI / 180, smooth = (t: number): number => t * t * (3 - 2 * t);
/** How far a part has come after a share `t` of the time. Something that is stuck gives a finger's breadth and shakes. */
export const travel = (t: number, jam = false): number => (jam ? Math.sin(Math.PI * clamp(t, 0, 1)) * (0.055 + 0.012 * Math.sin(t * 70)) : smooth(clamp(t, 0, 1)));

/** One way of standing at a thing, in its own frame: x to its left, z to its front. Headings in degrees, 180 faces it from the front. */
interface Station { hands: number; path: (k: number) => [x: number, z: number, turn: number, y?: number]; grip: (k: number, side: 0 | 1) => [x: number, y: number, z: number, w?: number]; bar?: (k: number) => [x: number, y: number, z: number] }
/** Swing of a hand lever, and how far from its hinge it is held. */
export const LEVER = { from: -40, to: 40 }, CAPSTAN = 5.2;
const lever = (k: number, l: number): [number, number, number] => { const a = (LEVER.from + (LEVER.to - LEVER.from) * k) * D; return [0, 0.2 + l * Math.cos(a), l * Math.sin(a)]; };

function stations(prop: string, x: number, z: number, kind: string): Station[] {
  const az = Math.atan2(x, z), sin = Math.sin(az), cos = Math.cos(az);
  /** Anywhere round it, as near as possible to where they are already. */
  const ring = (r: number, grip: (a: number, k: number) => [number, number, number], hands = 2): Station[] => [0, 25, -25, 50, -50, 80, -80, 120, -120, 180].map((o) => { const a = az + o * D; return { hands, path: () => [Math.sin(a) * r, Math.cos(a) * r, a / D + 180], grip: (k) => grip(a, k) }; });
  if (kind === 'rune') { // settles on it, or on the part that has to move
    const on = (path: Station['path'], grip: Station['grip']): Station[] => [{ hands: 0, path, grip }];
    switch (prop) {
      case 'lever': return on((k) => { const [, y, t] = lever(k, 1.08); return [0, t, 180, y]; }, (k) => lever(k, 0.8));
      case 'winch': return on(() => [0.86, 0, 180, 1.7], () => [0.86, 1.6, 0.35]);
      case 'pressure_drum': return on((k) => [0, 0, az / D + 180, 0.24 - 0.08 * k], () => [-sin * 0.4, 0.2, -cos * 0.4]);
      case 'perch_lever': return on((k) => { const a = 40 * D * k; return [0, 0.225 + 0.42 * Math.cos(a), 180, -0.02 - 0.42 * Math.sin(a)]; }, () => [0, 0.1, 0.1]);
      case 'conduit': return on(() => [sin * 0.1, cos * 0.1, az / D + 180, 1.22], () => [-sin * 0.3, 1.05, -cos * 0.3]);
      case 'pedestal': return on(() => [sin * 0.3, cos * 0.3, az / D + 180, 1.03], () => [0, 1.3, 0]);
      case 'joss': return ring(0.62, () => [0, 0.72, 0], 0);
      default: return [];
    }
  }
  if (kind === 'fen' || kind === 'onyx' || kind === 'bristle') { // the muzzle is this far ahead of the middle of the body
    const m = kind === 'bristle' ? 0.46 : 0.78, h = kind === 'bristle' ? 0.55 : 0.8;
    switch (prop) {
      case 'lever': return [1, -1].map((s) => ({ hands: 0, path: (k) => { const [, , t] = lever(k, h); return [s * 0.46, t + m * 0.8, 180 + s * 24]; }, grip: (k) => lever(k, h) }));
      case 'winch': return [{ hands: 0, path: () => [0.84, 0.5 + m, 180], grip: (k) => [0.86, 0.72 + 0.12 * Math.sin(k * 25), 0.6] }];
      case 'pressure_drum': return [{ hands: 0, path: (k) => [sin * 0.25 * (1 - k), cos * 0.25 * (1 - k), az / D + 180, 0.24 - 0.08 * k], grip: () => [-sin * 0.55, 0.2, -cos * 0.55] }];
      case 'perch_lever': return [{ hands: 0, path: (k) => [0, 0.5 + m - 0.1 * k, 180], grip: (k) => { const a = 40 * D * k; return [0, -0.07 - 0.45 * Math.sin(a), 0.225 + 0.45 * Math.cos(a)]; } }];
      case 'conduit': return ring(0.26 + m, (a, k) => [Math.sin(a + 0.5 * k) * 0.26, 0.84, Math.cos(a + 0.5 * k) * 0.26], 0);
      case 'pedestal': return ring(0.3 + m, () => [0, 1.25, 0], 0);
      case 'joss': return ring(0.28 + m, () => [0, 0.72, 0], 0);
      default: return [];
    }
  }
  switch (prop) {
    // beside the lever, on whichever side is nearer, and two steps back with it
    case 'lever': return [-1, 1].sort((a, b) => Math.abs(x - a) - Math.abs(x - b)).map((s) => ({ hands: s < 0 ? 2 : 1, path: (k) => [s * 0.58, lerp(-0.2, 0.64, k), 180 + s * 16], grip: (k) => lever(k, 0.98), bar: (k) => { const [, y, t] = lever(k, 1); return [0, y - 0.2, t]; } }));
    // hands on one of the six bars and round with it
    case 'crank_wheel': { const lag = 0.62, bar = Math.round((az + lag) / D / 60 - 0.5) * 60 + 30; return [{ hands: 3, path: (k) => { const a = bar * D - lag + CAPSTAN * k; return [Math.sin(a) * 0.84, Math.cos(a) * 0.84, a / D + 90]; }, grip: (k, side) => { const a = bar * D + CAPSTAN * k, r = side ? 0.7 : 0.44; return [Math.sin(a) * r, 1.07, Math.cos(a) * r]; }, bar: (k) => { const a = bar * D + CAPSTAN * k; return [Math.sin(a), 0, Math.cos(a)]; } }]; }
    // under the edge of the lid, and let go once it falls back of its own accord
    case 'vault_chest': return [{ hands: 3, path: () => [0, 0.82, 180], grip: (k, side) => { const a = -104 * D * k, y = -0.05, z = 0.8; return [side ? 0.26 : -0.26, 0.56 + y * Math.cos(a) - z * Math.sin(a), -0.39 + y * Math.sin(a) + z * Math.cos(a), 1 - smooth(clamp((k - 0.45) / 0.25, 0, 1))]; } }];
    case 'pedestal': return ring(0.78, (_a, k) => [0, 1.08 - 0.04 * k, 0]).map((q) => ({ hands: 2, grip: q.grip, path: (k) => { const [x, z, turn] = q.path(k); return [x, z, turn + 26]; } })); // the right shoulder towards it
    case 'joss': return [{ hands: 0, path: () => [x < 0 ? -0.72 : 0.72, 0.42, x < 0 ? 120 : -120], grip: () => [0, 0.6, 0.1] }];
    default: return [];
  }
}

const P: Place = { x: 0, y: 0, z: 0, yaw: 0 };
/** How `kind` works this mechanism from where they are now, or null when there is nothing to stand at or no room for it. */
export function jobAt(i: InteractDef, kind: string, from: Vec3, phys: Physics, jam: boolean, /** Down from wherever they are perched, straight at it. */ blunt = false): { job: Job; via: Vec3[] } | null {
  const [px, py, pz] = i.at ?? i.p, yaw = (i.yaw ?? 0) * D, c = Math.cos(yaw), s = Math.sin(yaw), dx = from.x - px, dz = from.z - pz, make = (hands: number, path: Job['path'], grip: Job['grip'], bar: Job['bar'] = (_k, o) => { o.x = o.y = o.z = 0; }): Job => ({ id: i.id, jam, hands, path, grip, bar });
  const reach = (job: Job): { job: Job; via: Vec3[] } | null => { job.path(0, P); if (!Number.isNaN(P.y)) return { job, via: [] }; const via = wayRound(phys, from, P, px, pz, kind === 'bristle' ? 0.31 : 0.24); return via ? { job, via } : blunt ? { job, via: [] } : null; };
  if (i.stand && kind !== 'rune') { const [x, z, a] = i.stand, t = i.touch; return reach(make(t ? 2 : 0, (_k, o) => { o.x = x; o.y = NaN; o.z = z; o.yaw = a * D; }, (_k, _side, o) => { if (!t) return 0; o.x = t[0]; o.y = t[1]; o.z = t[2]; return 1; })); }
  for (const q of stations(i.work ?? i.prop ?? '', dx * c - dz * s, dx * s + dz * c, kind)) {
    const j = make(q.hands, (k, o) => { const [x, z, turn, y] = q.path(k); o.x = px + x * c + z * s; o.z = pz - x * s + z * c; o.y = y === undefined ? NaN : py + y; o.yaw = yaw + turn * D; }, (k, side, o) => { const [x, y, z, w] = q.grip(k, side); o.x = px + x * c + z * s; o.y = py + y; o.z = pz - x * s + z * c; return w ?? 1; }, q.bar && ((k, o) => { const [x, y, z] = q.bar!(k); o.x = x * c + z * s; o.y = y; o.z = z * c - x * s; }));
    if ([0, 0.25, 0.5, 0.75, 1].every((k) => { j.path(jam ? 0 : k, P); return !Number.isNaN(P.y) || room(phys, P, py, from.y); })) { const r = reach(j); if (r) return r; }
  }
  return null;
}
/** Floor to stand on and nothing at chest height. */
function room(phys: Physics, p: Place, y0: number, y1: number): boolean {
  const g = phys.ground(p.x, Math.min(y0, y1), p.z, 0.9, 1.2); if (!(Math.min(Math.abs(g - y0), Math.abs(g - y1)) < 0.3)) return false;
  for (let k = 0; k < 8; k++) if (phys.cast(p.x, g + 0.75, p.z, Math.sin(k * 45 * D), 0, Math.cos(k * 45 * D), 0.26) >= 0) return false; return true;
}
/** The shortest way over the floor to a spot beside something, round that thing itself. Null when there is no way within a few steps. */
function wayRound(phys: Physics, from: Vec3, to: Place, cx: number, cz: number, wide: number): Vec3[] | null {
  const floor = (x: number, z: number): Vec3 => { const y = phys.ground(x, from.y, z, 0.7, 1); return { x, y, z }; }, far = Math.max(1.05, Math.hypot(to.x - cx, to.z - cz) + 0.1), o = { x: 0, y: 0, z: 0 };
  const open = (a: Vec3, b: Vec3, short = 0): boolean => { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz), n = l - short; if (n < 0.05) return true; o.x = a.x; o.y = a.y + 0.2 + wide; o.z = a.z; return phys.sweep(o, dx / l, dy / l, dz / l, wide, n) >= n - 0.01; };
  const N: Vec3[] = [{ ...from }, floor(to.x, to.z)]; if (Number.isNaN(N[1].y)) return null; for (const r of [far, far + 0.6]) for (let k = 0; k < 12; k++) { const p = floor(cx + Math.sin(k * 30 * D) * r, cz + Math.cos(k * 30 * D) * r); if (!Number.isNaN(p.y)) N.push(p); }
  const cost = N.map(() => Infinity), back = N.map(() => -1), done = N.map(() => false); cost[0] = 0;
  for (;;) {
    let i = -1; for (let k = 0; k < N.length; k++) if (!done[k] && cost[k] < Infinity && (i < 0 || cost[k] < cost[i])) i = k; if (i < 0 || cost[i] > 5) return null; if (i === 1) break; done[i] = true;
    for (let k = 1; k < N.length; k++) { if (done[k]) continue; const c = cost[i] + Math.hypot(N[k].x - N[i].x, N[k].z - N[i].z) + 0.05; if (c < cost[k] && open(N[i], N[k], k === 1 ? 0.24 : 0)) { cost[k] = c; back[k] = i; } }
  }
  const out: Vec3[] = []; for (let k = back[1]; k > 0; k = back[k]) out.unshift(N[k]); return out;
}
