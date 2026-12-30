import { clamp, lerp, type Vec3 } from './math.ts';
import type { Physics } from './physics.ts';

const sm = (x: number): number => { const c = clamp(x, 0, 1); return c * c * (3 - 2 * c); };
/** How far up a climb onto a ledge has come, 0..1, and how far the edge is still ahead, in metres. The clips in tools/assets/anim/moves_climb.py are keyed around these two curves. */
export const rise = (p: number): number => 0.56 * sm((p - 0.13) / 0.39) + 0.44 * sm((p - 0.44) / 0.32);
export const gap = (p: number): number => 0.37 - 0.71 * sm((p - 0.47) / 0.53);
/** Part of the climb in which somebody comes off a ladder: there is nothing to catch any more. */
export const OFF = 0.15;

/** The way up onto a ledge: where from, the edge itself, how high it is above the start. */
export interface Haul { x: number; y: number; z: number; dx: number; dz: number; /** Distance from the start to the edge. */ far: number; /** Height of the edge above the start. */ h: number; /** Feet when it is done. */ end: number; /** Reach beyond the edge at the end. */ on: number; t: number; dur: number; /** Climbing down over the edge instead: the same thing backwards. */ down?: boolean; /** Seconds left of turning round before that. */ turn?: number }

/** Where along `far` metres of the way ahead the ground first comes up to `top`: the edge a hand can hold. */
export function edge(phys: Physics, p: Vec3, dx: number, dz: number, top: number, far: number): number {
  for (let d = 0.08; d < far; d += 0.06) { const y = phys.ground(p.x + dx * d, p.y, p.z + dz * d, top - p.y + 0.4, 0.5); if (y > top - 0.14 && y < top + 0.3) return d; } return far;
}
/** Feet of the climber at p 0..1. */
export function haulAt(m: Haul, p: number, out: Vec3): Vec3 {
  const hang = m.far - 0.37, w = sm(p / 0.13), o = sm((p - 0.47) / 0.53), s = lerp(lerp(m.down || m.t < 0 ? hang : 0, hang, w), m.far + m.on, o), dip = p < 0.3 && !m.down ? 0.045 * Math.sin(Math.PI * clamp(p / 0.3, 0, 1)) * clamp(m.h - 0.5, 0, 1) : 0;
  out.x = m.x + m.dx * s; out.z = m.z + m.dz * s; out.y = m.y + rise(p) * m.h - dip + sm((p - 0.7) / 0.3) * (m.end - m.y - m.h); return out;
}
