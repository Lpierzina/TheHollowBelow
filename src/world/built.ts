import type { Style, V3 } from './layout.ts';
import { hash3, noise3 } from './noise.ts';

/**
 * The engineers' hall in the Waterworks: a ground storey of great dressed stones, a string course, tall blind arches, a cornice, and a ceiling
 * in coffers. Every panel goes back into the wall and never into the room, and keeps clear of whatever hangs or opens there.
 */
export interface Part { box: [number, number, number, number, number, number]; carve: boolean; style: Style; d: (x: number, y: number, z: number) => number }
/** Middle, half extents and floor of the hall. */
export const HALL = { x: -4, z: -104, hx: 15.2, hz: 13.2, y: -26, h: 14 } as const;
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

type Side = 'N' | 'S' | 'W' | 'E';
/** Wall, middle along it, width, from and to in height over the floor, and whether an arch closes it. */
export const PANELS: readonly (readonly [Side, number, number, number, number, 0 | 1])[] = [
  ['S', -16.1, 3.3, 6, 10.5, 1], ['S', -11.4, 3.3, 6, 10.5, 1], ['S', -6.7, 3.3, 6, 10.5, 1], ['S', -2.05, 3.3, 6, 10.5, 1], ['S', 2.65, 3.3, 6, 10.5, 1], ['S', 7.7, 3.3, 6, 10.5, 1],
  ['N', -9, 3.3, 6, 10.5, 1], ['N', -4.9, 3.1, 6, 10.5, 1], ['N', -1.1, 2.6, 6, 10.5, 1], ['N', 5.4, 3, 6, 10.5, 1], ['N', 9, 2.5, 6, 10.5, 1],
  ['W', -94.2, 3.3, 6, 10.5, 1],
  ['E', -113.6, 3.3, 6, 10.5, 1], ['E', -108.4, 3.2, 6, 10.5, 1], ['E', -104, 2.8, 8, 10.5, 1], ['E', -99.3, 2.8, 6, 10.5, 1], ['E', -94.4, 3.3, 6, 10.5, 1],
  ['S', -13.7, 3.4, 0.7, 4.5, 0], ['S', 2.4, 3.2, 0.7, 4.5, 0], ['N', -1.7, 2.8, 0.7, 4.5, 0], ['E', -95.2, 3, 0.7, 4.5, 0],
];
const DEEP = 0.55;
/** Bars of stone that stand out from the wall, high over everybody: wall, from and to along it, height, how high, how far out. */
const BARS: readonly (readonly [Side, number, number, number, number, number])[] = [
  ['N', -12.3, 11.2, 5.05, 0.5, 0.34], ['S', -19.2, 11.2, 5.05, 0.5, 0.34], ['W', -117.2, -109.6, 5.05, 0.5, 0.34], ['W', -102.4, -90.8, 5.05, 0.5, 0.34], ['E', -117.2, -106.7, 5.05, 0.5, 0.34], ['E', -101.3, -90.8, 5.05, 0.5, 0.34],
  ['N', -19.2, 11.2, 11.3, 0.62, 0.5], ['S', -19.2, 11.2, 11.3, 0.62, 0.5], ['W', -117.2, -90.8, 11.3, 0.62, 0.5], ['E', -117.2, -90.8, 11.3, 0.62, 0.5],
];
/** Where the masonry has come down and the mountain looks in: middle and reach. */
export const BREACHES: readonly (readonly [number, number, number, number])[] = [[8.9, -19.6, -90.8, 2.5], [-19.2, -16.2, -113.9, 2.1], [11, -12.6, -98.6, 3], [-17.6, -19.2, -90.8, 2.2], [3.4, -12.2, -117.2, 2.6]];

/** Along the wall, and how far beyond its face. */
const onWall = (w: Side, x: number, z: number): [number, number] => (w === 'N' ? [x, HALL.z - HALL.hz - z] : w === 'S' ? [x, z - HALL.z - HALL.hz] : w === 'W' ? [z, HALL.x - HALL.hx - x] : [z, x - HALL.x - HALL.hx]);
const boxAt = (w: Side, a: number, b: number, y0: number, y1: number, out: number, into: number): Part['box'] => {
  const f = w === 'N' ? HALL.z - HALL.hz : w === 'S' ? HALL.z + HALL.hz : w === 'W' ? HALL.x - HALL.hx : HALL.x + HALL.hx, s = w === 'N' || w === 'W' ? -1 : 1, p = Math.min(f + s * out, f - s * into) - 1, q = Math.max(f + s * out, f - s * into) + 1;
  return w === 'N' || w === 'S' ? [a - 1, y0 - 1, p, b + 1, y1 + 1, q] : [p, y0 - 1, a - 1, q, y1 + 1, b + 1];
};

const panels = PANELS.map(([w, s, wide, lo, hi, arch]): Part => {
  const hw = wide / 2, y0 = HALL.y + lo, y1 = HALL.y + hi;
  return { carve: true, style: 'masonry', box: boxAt(w, s - hw, s + hw, y0, y1, DEEP, 0.6), d: (x, y, z) => {
    const [a, beyond] = onWall(w, x, z), u = a - s, spring = y1 - hw, top = arch && y > spring ? Math.hypot(u, y - spring) - hw : Math.max(Math.abs(u) - hw, arch ? -1 : y - y1);
    return Math.max(top, y0 - y, beyond - DEEP, -0.6 - beyond);
  } };
});
const bars = BARS.map(([w, a, b, lo, high, out]): Part => ({ carve: false, style: 'masonry', box: boxAt(w, a, b, HALL.y + lo, HALL.y + lo + high, 0.6, out), d: (x, y, z) => {
  const [s, beyond] = onWall(w, x, z), up = y - HALL.y - lo;
  return Math.max(a - s, s - b, -up + Math.max(0, -beyond) * 0.35, up - high, -beyond - out, beyond - 0.6); // a little sloped below, like a moulding
} }));
/** Six by five coffers between the ribs of the ceiling; they follow its curve. */
const coffers: Part[] = []; for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) {
  const cx = HALL.x + (i - 2.5) * 4.9, cz = HALL.z + (j - 2) * 5.05, hx = 1.85, hz = 1.95, y = HALL.y + HALL.h;
  coffers.push({ carve: true, style: 'masonry', box: [cx - hx - 1, y - 2, cz - hz - 1, cx + hx + 1, y + 3.7, cz + hz + 1], d: (px, py, pz) => { const up = py - y - 1.2 * clamp(1 - ((px - HALL.x) / HALL.hx) ** 2 * 0.8 - ((pz - HALL.z) / HALL.hz) ** 2 * 0.8, 0, 1), step = up > 0.75 ? 0.5 : 0; return Math.max(Math.abs(px - cx) - hx + step, Math.abs(pz - cz) - hz + step, -1.4 - up, up - 1.5); } });
}
const breaches = BREACHES.map(([bx, by, bz, r]): Part => ({ carve: true, style: 'cave', box: [bx - r - 1.5, by - r - 1.5, bz - r - 1.5, bx + r + 1.5, by + r + 1.5, bz + r + 1.5], d: (x, y, z) => {
  // the edge follows the stones that are still there, the ground of it is the rock behind
  const row = Math.floor(y / 0.52), along = x + z, cell = Math.floor(along / 1.04 + (row & 1) * 0.5), bite = (hash3(cell, row, 7) - 0.5) * 1.5, l = Math.hypot(x - bx, (y - by) * 0.92, z - bz);
  return l - r + bite * clamp(1 - l / (r * 1.2), 0.25, 1) + noise3(x * 0.8, y * 0.9, z * 0.8) * 0.5;
} }));
export const BUILT: readonly Part[] = [...panels, ...coffers, ...bars, ...breaches];
