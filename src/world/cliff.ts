import { terrainHeight } from './layout.ts';
import { noise3 as noise } from './noise.ts';

/**
 * The mountain over Stonehaven: what gives its face a shape of its own. Buttresses with rain-cut gullies between them, tiers that step back to
 * ledges, and angular faces broken into blocks. Everything here is in metres that the rock stands forward of, or behind, a plain wall.
 */
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v), ss = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (x: number, y: number, z: number): number => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };

/** Gullies of the north face: where they start at the foot, how they lean, how wide and deep they are, and from which height up. */
const GULLIES: readonly { x: number; lean: number; w: number; d: number; from: number }[] = [
  { x: -47, lean: 0.10, w: 5.5, d: 5.5, from: 0 }, { x: -31, lean: -0.13, w: 4.6, d: 4.6, from: 0 }, { x: -19.5, lean: 0.16, w: 3.8, d: 5.4, from: 1 }, { x: -7, lean: -0.10, w: 2.8, d: 2.6, from: 15 },
  { x: 11, lean: 0.12, w: 3.2, d: 3.4, from: 9 }, { x: 22.5, lean: -0.15, w: 4.6, d: 5.6, from: 0 }, { x: 36, lean: 0.10, w: 4.2, d: 4.4, from: 0 }, { x: 50, lean: -0.08, w: 5.2, d: 5, from: 0 },
];
/** Ledges: about how high, how far the wall steps back there, and how much that varies. */
const TIERS: readonly { y: number; back: number }[] = [{ y: 7.5, back: 1.5 }, { y: 15, back: 2.6 }, { y: 23.5, back: 2.2 }, { y: 30, back: 1.5 }];

/** Angular faces: the foremost of a handful of tilted planes, each with its own middle. `u` runs along the wall. */
function facets(u: number, y: number, w: number, h: number, seed: number): number {
  const iu = Math.floor(u / w), iy = Math.floor(y / h); let best = -9;
  for (let a = iu - 1; a <= iu + 1; a++) for (let b = iy - 1; b <= iy + 1; b++) {
    const cu = (a + 0.5 + (hash(a, b, seed) - 0.5) * 0.8) * w, cy = (b + 0.5 + (hash(a, b, seed + 1) - 0.5) * 0.7) * h, du = u - cu, dy = y - cy, e = Math.max(Math.abs(du) / w, Math.abs(dy) / h);
    best = Math.max(best, (hash(a, b, seed + 2) - 0.5) * 0.30 * w + du * (hash(a, b, seed + 3) - 0.5) * 0.9 + dy * (hash(a, b, seed + 4) - 0.62) * 0.34 - Math.max(0, e - 0.42) * w * 1.5);
  }
  return best;
}
/** How far the wall stands forward at this place along it and this high; `across` is how far into it one is, for what runs through the rock in depth. */
export function relief(u: number, y: number, across: number, face: 'north' | 'west'): number {
  const wander = noise(u * 0.05, y * 0.05, 4.4) * 3, n = noise(u * 0.11, y * 0.07, 9.1); let r = -1.1, cut = 0;
  if (face === 'north') for (const g of GULLIES) {
    const c = g.x + g.lean * y + noise(g.x, y * 0.09, 1.3) * 2.6 + noise(g.x, y * 0.31, 6.1) * 0.8, d = Math.abs(u - c), w = g.w * (0.8 + 0.5 * ss(4, 30, y)) + n * 0.8; if (d > w + 1) continue;
    const t = clamp(1 - d / w), deep = g.d * ss(g.from - 1, g.from + 7, y) * (0.72 + 0.4 * ss(0, 26, y)); cut = Math.max(cut, deep * 1.25 * Math.pow(t, 0.62));
  }
  // tiers: every ledge runs up and down a little, is deep here and gone there
  for (let i = 0; i < TIERS.length; i++) { const q = TIERS[i], at = q.y + noise(u * 0.045, i * 3.7, 2.2) * 4.2 + noise(u * 0.17, i * 5.1, 8.2) * 1.1, deep = q.back * clamp(0.75 + noise(u * 0.06, 7.7, i * 2.9) * 1.5, 0.05, 1.5); r += deep * (0.12 - ss(at - 0.1, at + 0.75, y)) + deep * 0.18 * ss(at - 2.2, at - 0.2, y) * (1 - ss(at - 0.1, at + 0.4, y)); }
  const rough = ss(-0.28, 0.3, noise(u * 0.062, y * 0.055, 12.7)); // sheer slabs beside broken ground
  r += facets(u + wander, y, 9.5, 13, face === 'north' ? 3 : 23) * 1.2 + facets(u + wander * 0.5 + 3, y + n, 3.1, 4, face === 'north' ? 9 : 29) * (0.18 + 0.52 * rough);
  // and blocks, along beds that dip a little
  const lie = y + u * 0.09 + noise(u * 0.06, y * 0.04, across * 0.06) * 2, bed = lie * 0.62 + noise(2.1, lie * 0.2, 5.5) * 0.9, k = Math.floor(bed), f = bed - k, block = (i: number): number => { const v = u * 0.52 + i * 2.37 + noise(u * 0.25, i * 1.3, 3.3) * 0.5, a = Math.floor(v), e = Math.min(v - a, 1 - v + a); return (hash(i, 7, 1) - 0.5) * 0.75 + (hash(a, i, 2) - 0.5) * 0.65 - (e < 0.09 && hash(a, i, 3) > 0.4 ? 0.28 : 0); }, t = clamp((f - 0.7) / 0.3);
  r += (block(k) * (1 - t * t) + block(k + 1) * t * t) * (0.22 + 0.72 * rough);
  const v = Math.min(r - cut, 0.15 + 0.22 * y); return v < 0 ? v * ss(2.4, 5.5, y) : v; // its foot stands on the ground: nothing hangs over low down
}
/**
 * How far the surface is above this place, in metres of height, once the rock has its shape; above nought is inside the rock. There is none of that
 * shape on the ground people walk on, nor round the gate of the mine. Near the face it never claims to be far off, so that nobody samples past it.
 */
export function mountain(x: number, y: number, z: number): number {
  const low = ss(0.3, 1.1, y), north = z < 40 && low > 0, west = x < -31 && low > 0; if (!north && !west) return terrainHeight(x, z, noise) - y;
  // no need to work it all out far from the face
  const out = terrainHeight(x - (west ? 4 : 0), z - (north ? 4 : 0), noise); if (y > out + 1.5) return out - y - 7; const back = terrainHeight(x + (west ? 9 : 0), z + (north ? 9 : 0), noise); if (y < back - 1.5) return back - y + 7;
  const a = north ? relief(x, y, z, 'north') * low * (1 - (1 - ss(7.5, 11.5, Math.abs(x))) * (1 - ss(8.6, 12.5, y))) : 0, b = west ? relief(z, y, x, 'west') * low * ss(-31, -39, x) * 0.85 : 0;
  return clamp(terrainHeight(x - b, z - a, noise) - y, -5, 5);
}
