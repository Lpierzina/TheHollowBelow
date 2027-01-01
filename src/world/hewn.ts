import { CALM_SPOTS, HITCHES } from './calm.ts';
import { hash3, noise3 } from './noise.ts';

/**
 * The rock of the first level, from the mouth of the mine to the lost camp: beds of stone that jut out and step back, upright joints that break
 * them into blocks, tall clefts, and a roof from which slabs have come down. The galleries between are cut by hand, so theirs is a smaller unevenness.
 */
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v), ss = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** How much of it there is at this place, 0 to 1: none beyond the first level, nor where something hangs on the wall or somebody has to find their footing. */
export function rugged(x: number, y: number, z: number): number {
  const k = ss(-33.5, -30.5, x) * ss(80, 78, x) * ss(-14.6, -12.8, y) * ss(19.5, 15, z) * ss(-70, -68, z); if (k <= 0) return 0; let near = 1;
  for (const c of spots(x, z)) { const d = Math.hypot(x - c[0], (y - c[1]) * 0.85, z - c[2]) - c[3]; if (d < 1.3) near = Math.min(near, ss(0, 1.3, d)); if (near <= 0) return 0; }
  return k * near;
}
/** The quiet places by the square of four metres they may reach into, so that not all of them are asked every time. */
const CELL = 4, grid = new Map<number, (readonly [number, number, number, number])[]>(), at = (i: number, j: number): number => (i + 500) * 1000 + j + 500, NONE: (readonly [number, number, number, number])[] = [];
for (const c of CALM_SPOTS) { const r = c[3] + 1.4; for (let i = Math.floor((c[0] - r) / CELL); i <= Math.floor((c[0] + r) / CELL); i++) for (let j = Math.floor((c[2] - r) / CELL); j <= Math.floor((c[2] + r) / CELL); j++) { const k = at(i, j), l = grid.get(k); if (l) l.push(c); else grid.set(k, [c]); } }
const spots = (x: number, z: number): (readonly [number, number, number, number])[] => grid.get(at(Math.floor(x / CELL), Math.floor(z / CELL))) ?? NONE;

/**
 * How far the wall stands back from its plain line (positive opens space, in metres). `plain` is the soft unevenness it had without this, and `up` the height over the floor:
 * up to a little over head height the rock never comes further in than that, and there is no step low down to catch a foot on.
 */
export function hewn(cave: boolean, x: number, y: number, z: number, up: number, plain: number): number {
  const k = rugged(x, y, z); if (k <= 0) return plain;
  const Y = up < 2.2 ? y - up + 1.76 + Math.max(up, 0) * 0.2 : y, W = cave ? 1 : 0.62; // low down the wall goes nearly straight
  const lie = Y + x * 0.07 - z * 0.05 + noise3(x * 0.07, Y * 0.05, z * 0.07) * 1.7, b = (lie * 0.78 + noise3(3.7, lie * 0.21, 8.3) * 0.9) / W, i = Math.floor(b), f = b - i;
  const block = (q: number): number => {
    const u = (x * 0.52 + noise3(x * 0.23, q * 1.7, z * 0.23) * 0.7) / W + q * 3.17, v = (z * 0.52 + noise3(z * 0.23, q * 2.3, x * 0.23) * 0.7) / W - q * 1.93, a = Math.floor(u), c = Math.floor(v), p = u - a, s = v - c, e = Math.min(p, 1 - p, s, 1 - s), h = hash3(a, q, c);
    return (hash3(q, 17, 5) - 0.5) * 0.62 + (h - 0.5) * 0.95 + (p - 0.5) * (hash3(a, q + 11, c) - 0.5) * 0.7 + (s - 0.5) * (hash3(a, q + 23, c) - 0.5) * 0.7 + 0.34 * (1 - clamp(e / 0.14)) * (hash3(a, q + 41, c) > 0.4 ? 1 : 0);
  };
  // the top of a bed slopes back into the one above, its underside is cut in sharply
  const t = clamp((f - 0.7) / 0.3); let n = block(i) * (1 - t * t) + block(i + 1) * t * t + 0.24 * clamp(1 - f / 0.18);
  if (cave) {
    // wide bays and noses, and tall clefts that open from above head height
    n = n * (0.6 + 0.85 * ss(-0.25, 0.25, noise3(x * 0.09, y * 0.08, z * 0.09 + 40))) + noise3(x * 0.13, Y * 0.06, z * 0.13 + 9) * 1.15;
    const c = Math.abs(noise3(x * 0.15 + 31, Y * 0.035, z * 0.15)) / 0.075; if (c < 1) n += 1.15 * Math.pow(1 - c, 0.7) * ss(0.9, 2.8, up);
  } else n = n * 0.42 + noise3(x * 0.2, Y * 0.1, z * 0.2 + 9) * 0.3 + 0.06;
  const low = 1 - ss(1.9, 3.1, up), hi = cave ? -1.05 : -0.16; n = clamp(n, hi, cave ? 1.7 : 0.66); n = Math.max(n, plain * low + hi * (1 - low));
  // no room behind the posts of a timber frame for an animal to squeeze into
  if (n > plain && up < 3) for (const c of HITCHES) { const d = Math.hypot(x - c[0], z - c[2]); if (d < 3.9 && Math.abs(y - c[1]) < 4) n = plain + (n - plain) * Math.max(ss(3, 3.9, d), ss(1.9, 2.9, up)); }
  return plain + (n - plain) * k;
}
