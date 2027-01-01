import type { Style, V3 } from './layout.ts';
import { hash3, noise3 } from './noise.ts';

/**
 * What the engineers built below the mountain. Their hall in the Waterworks: a ground storey of great dressed stones, a string course, tall blind arches, a cornice, and a ceiling
 * in coffers. Further down the workshop, the hall of the Warden and the chamber of the First Seal. Every panel goes back into the wall and never
 * into the room, and keeps clear of whatever hangs or opens there.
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

/** A hall with rounded corners: middle, half extents, corner, floor, height at the wall, and how much the ceiling rises from there. */
export interface Round { x: number; z: number; hx: number; hz: number; r: number; y: number; h: number; dome: number }
export const FORGE: Round = { x: -4, z: -158, hx: 13, hz: 11, r: 0.8, y: -33, h: 12.5, dome: 1.4 };
export const COURT: Round = { x: -52, z: -196, hx: 20, hz: 19, r: 10, y: -32, h: 17, dome: 3 };
export const SANCTUM: Round = { x: -52, z: -238, hx: 18, hz: 16.5, r: 12, y: -33, h: 18, dome: 4 };
/** How far beyond the plain wall of a hall. */
const beyondOf = (h: Round, x: number, z: number): number => { const a = Math.abs(x - h.x) - h.hx + h.r, b = Math.abs(z - h.z) - h.hz + h.r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - h.r; };
/** How far above the plain ceiling. */
const aboveOf = (h: Round, x: number, y: number, z: number): number => y - h.y - h.h - h.dome * clamp(1 - ((x - h.x) / h.hx) ** 2 * 0.8 - ((z - h.z) / h.hz) ** 2 * 0.8, 0, 1);
/** Point on the wall, seen from the middle in a direction (degrees, 0 is south, 90 east), and the way out of the room there. */
export function onRound(h: Round, deg: number): { x: number; z: number; nx: number; nz: number } {
  const a = (deg * Math.PI) / 180, dx = Math.sin(a), dz = Math.cos(a); let lo = 0, hi = 60; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (beyondOf(h, h.x + dx * m, h.z + dz * m) < 0) lo = m; else hi = m; }
  return facing(h, h.x + dx * lo, h.z + dz * lo);
}
const facing = (h: Round, x: number, z: number): { x: number; z: number; nx: number; nz: number } => { const e = 0.01, gx = beyondOf(h, x + e, z) - beyondOf(h, x - e, z), gz = beyondOf(h, x, z + e) - beyondOf(h, x, z - e), l = Math.hypot(gx, gz) || 1; return { x, z, nx: gx / l, nz: gz / l }; };
type Spot = ReturnType<typeof onRound>;
/** A recess: how wide, from and to above the floor, how deep, and whether it ends level, in a round arch, in a pointed one, or is a round opening. */
const niche = (h: Round, q: Spot, wide: number, lo: number, hi: number, deep: number, top: 'level' | 'round' | 'pointed' | 'eye'): Part => {
  const hw = wide / 2, y0 = h.y + lo, y1 = h.y + hi, out = hw + deep + 1.2;
  return { carve: true, style: 'masonry', box: [q.x - out, y0 - 1, q.z - out, q.x + out, y1 + 1, q.z + out], d: (x, y, z) => {
    const u = (x - q.x) * q.nz - (z - q.z) * q.nx, e = beyondOf(h, x, z); let t = Math.abs(u) - hw;
    if (top === 'level') t = Math.max(t, y - y1); else if (top === 'eye') t = Math.hypot(u, y - (y0 + y1) / 2) - hw;
    else if (top === 'round') { const s = y1 - hw; if (y > s) t = Math.hypot(u, y - s) - hw; } else { const s = y1 - wide * 0.866; if (y > s) t = Math.hypot(Math.abs(u) + hw, y - s) - wide; }
    return Math.max(t, y0 - y, e - deep, -0.6 - e);
  } };
};
/** A band of stone that runs round the whole hall, but for the gaps: degrees and half width. */
const band = (h: Round, lo: number, high: number, out: number, gaps: readonly (readonly [number, number])[] = []): Part => {
  const g = gaps.map(([a, w]) => ({ q: onRound(h, a), w })); return { carve: false, style: 'masonry', box: [h.x - h.hx - 1, h.y + lo - 0.6, h.z - h.hz - 1, h.x + h.hx + 1, h.y + lo + high + 0.4, h.z + h.hz + 1], d: (x, y, z) => {
    const e = beyondOf(h, x, z), up = y - h.y - lo; let d = Math.max(-up + Math.max(0, -e) * 0.35, up - high, -e - out, e - 0.6); if (d < 1) for (const { q, w } of g) if (Math.hypot(x - q.x, z - q.z) < w + 2) d = Math.max(d, w - Math.abs((x - q.x) * q.nz - (z - q.z) * q.nx)); return d;
  } };
};
const breach = (h: Round, deg: number, up: number, r: number): Part => { const q = onRound(h, deg), y0 = h.y + up; return { carve: true, style: 'cave', box: [q.x - r - 1.5, y0 - r - 1.5, q.z - r - 1.5, q.x + r + 1.5, y0 + r + 1.5, q.z + r + 1.5], d: (x, y, z) => {
  const row = Math.floor(y / 0.6), cell = Math.floor((x + z) / 1.2 + (row & 1) * 0.5), bite = (hash3(cell, row, 7) - 0.5) * 1.5, l = Math.hypot(x - q.x, (y - y0) * 0.92, z - q.z); return l - r + bite * clamp(1 - l / (r * 1.2), 0.25, 1) + noise3(x * 0.8, y * 0.9, z * 0.8) * 0.5;
} }; };

/** The workshop: round windows that look on nothing, with a gear inlaid in each; a toothed band; and rings in the ceiling for the courses of the planets. */
export const EYE = { up: 9.85, r: 1.3, step: 3.7 } as const, RINGS: readonly (readonly [number, number])[] = [[2.4, 3.9], [5, 6.4], [7.6, 9]], ORRERY = { x: -4, z: -159.6 } as const;
const eyes: Spot[] = [-3, -2, -1, 0, 1, 2, 3].flatMap((k) => [facing(FORGE, FORGE.x + k * EYE.step, FORGE.z - FORGE.hz), facing(FORGE, FORGE.x + k * EYE.step, FORGE.z + FORGE.hz)]).concat([-2, -1, 0, 1, 2].map((k) => facing(FORGE, FORGE.x - FORGE.hx, FORGE.z + k * EYE.step)), [-2, 1, 2].map((k) => facing(FORGE, FORGE.x + FORGE.hx, FORGE.z + k * EYE.step)));
const forge: Part[] = [
  ...eyes.map((q) => niche(FORGE, q, EYE.r * 2, EYE.up - EYE.r, EYE.up + EYE.r, 0.5, 'eye')),
  ...RINGS.map(([a, b]): Part => ({ carve: true, style: 'masonry', box: [ORRERY.x - b - 0.5, FORGE.y + FORGE.h - 1.6, ORRERY.z - b - 0.5, ORRERY.x + b + 0.5, FORGE.y + FORGE.h + 2.6, ORRERY.z + b + 0.5], d: (x, y, z) => { const l = Math.hypot(x - ORRERY.x, z - ORRERY.z), up = aboveOf(FORGE, x, y, z); return Math.max(a - l, l - b, -1.2 - up, up - 0.55, beyondOf(FORGE, x, z) + 0.7); } })),
  niche(FORGE, facing(FORGE, -12.4, -147), 2.6, 0.75, 4.5, 0.5, 'level'), niche(FORGE, facing(FORGE, 6.9, -147), 2.4, 0.75, 4.5, 0.5, 'level'), niche(FORGE, facing(FORGE, 9, -149.6), 2.4, 0.75, 4.5, 0.5, 'level'),
  band(FORGE, 7.25, 0.5, 0.34, [[180, 2], [98.7, 2.2]]), band(FORGE, 11.6, 0.6, 0.5), breach(FORGE, 50, 9.6, 2.6), breach(FORGE, 232, 7.2, 2),
];
/** The hall of the Warden: between the pillars, high over the floor, the pairs who came before look down; their names stand in the tall panels below; the dome is coffered in three rings. */
export const WATCH = { up: 10.2, wide: 4, high: 5, deep: 1.5 } as const, WATCHERS = [0, 45, 90, 135, 180, 225, 270, 315].map((a) => ({ a, ...onRound(COURT, a) })), NAMES = [16.5, 27.5, 36.5, 56, 65, 115, 124, 143.5, 152.5, 207.5, 216.5, 237, 303, 323.5, 332.5, 343.5] as const;
const DOME: readonly (readonly [number, number])[] = [[4.4, 7.2], [8, 11], [11.8, 15.2]];
const court: Part[] = [
  ...WATCHERS.map((q) => niche(COURT, q, WATCH.wide, WATCH.up, WATCH.up + WATCH.high, WATCH.deep, 'round')), ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => niche(COURT, onRound(COURT, 22.5 + k * 45), 1.5, WATCH.up + 0.3, WATCH.up + WATCH.high - 0.2, 0.55, 'pointed')),
  ...WATCHERS.map((q): Part => ({ carve: false, style: 'masonry', box: [q.x - 3.4, COURT.y + WATCH.up - 1.4, q.z - 3.4, q.x + 3.4, COURT.y + WATCH.up + 0.4, q.z + 3.4], d: (x, y, z) => { const u = Math.abs((x - q.x) * q.nz - (z - q.z) * q.nx), e = beyondOf(COURT, x, z), up = y - COURT.y - WATCH.up; return Math.max(u - 2.25, up, -up - 0.75 + Math.max(0, -e) * 0.7, -e - 0.8, e - 0.4); } })),
  ...NAMES.map((a) => niche(COURT, onRound(COURT, a), 2.4, 0.8, 7.6, 0.5, 'round')),
  ...DOME.flatMap(([a, b]) => Array.from({ length: 16 }, (_, k): Part => {
    const t = (k * Math.PI) / 8, m = (a + b) / 2, cx = COURT.x + Math.sin(t) * m, cz = COURT.z + Math.cos(t) * m, R = Math.hypot((b - a) / 2, b * 0.2) + 1, top = COURT.y + COURT.h + COURT.dome;
    return { carve: true, style: 'masonry', box: [cx - R, top - 4.4, cz - R, cx + R, top + 1.4, cz + R], d: (x, y, z) => { const dx = x - COURT.x, dz = z - COURT.z, f = dx * Math.sin(t) + dz * Math.cos(t), g = Math.abs(dx * Math.cos(t) - dz * Math.sin(t)), l = Math.hypot(dx, dz), up = aboveOf(COURT, x, y, z), in_ = up > 0.45 ? 0.4 : 0; return Math.max(a - l + in_, l - b + in_, g - f * 0.1989 + 0.3 + in_, -1.2 - up, up - 0.95); } };
  })),
  band(COURT, 8.95, 0.5, 0.34, [[180, 6.3]]), band(COURT, 15.6, 0.7, 0.5), breach(COURT, 112.5, 12.2, 2.6), breach(COURT, 337.5, 11.6, 2.3), breach(COURT, 202.5, 12.6, 2.4),
];
/** The chamber of the First Seal: tall slits with light in them all round, and ribs that run up into the sky of its dome. */
export const SLITS = [16, 45, 54, 63, 72, 80, 100, 109, 118, 136, 145, 154, 163, 172, 188, 197, 206, 215, 224, 242, 251, 260, 280, 288, 297, 306, 315, 344] as const;
const sanctum: Part[] = [
  ...SLITS.map((a) => niche(SANCTUM, onRound(SANCTUM, a), 1.2, 1, 14.8, 0.5, 'pointed')), band(SANCTUM, 15.4, 0.7, 0.5),
  ...[0, 1, 2, 3, 4, 5].map((k): Part => { const t = ((k * 30 + 15) * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), top = SANCTUM.y + SANCTUM.h; return { carve: false, style: 'masonry', box: [SANCTUM.x - 18, top - 0.6, SANCTUM.z - 17, SANCTUM.x + 18, top + 5, SANCTUM.z + 17], d: (x, y, z) => { const dx = x - SANCTUM.x, dz = z - SANCTUM.z, up = aboveOf(SANCTUM, x, y, z); return Math.max(Math.abs(dx * c - dz * s) - 0.24, -up - 0.4, up - 0.8, 2.7 - Math.hypot(dx, dz)); } }; }),
  { carve: false, style: 'masonry', box: [SANCTUM.x - 4, SANCTUM.y + SANCTUM.h + 2, SANCTUM.z - 4, SANCTUM.x + 4, SANCTUM.y + SANCTUM.h + 5, SANCTUM.z + 4], d: (x, y, z) => { const l = Math.hypot(x - SANCTUM.x, z - SANCTUM.z), up = aboveOf(SANCTUM, x, y, z); return Math.max(Math.abs(l - 2.8) - 0.3, -up - 0.5, up - 0.8); } },
  breach(SANCTUM, 127, 11, 2.8), breach(SANCTUM, 233, 8.6, 2.4),
];
export const BUILT: readonly Part[] = [...panels, ...coffers, ...bars, ...breaches, ...forge, ...court, ...sanctum];
