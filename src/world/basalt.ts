import { noise3 } from './noise.ts';

/**
 * The rock of the great chasm: flows of basalt, one on top of the other. The lower part of every flow has cooled into upright six-sided columns,
 * broken off at different heights; the upper part is a close mass of thin bent ones; and between two flows runs a band of earth baked red.
 * The mesh is cut along the joints of the columns and the picture draws the same joints, so both use the one grid below: whole numbers and
 * sines only, which come out alike in the bake and on the graphics card.
 */
export const WIDE = 1.7, FLOW = 15, BASE = -40.5, CROWN = 0.62;
const ROW = WIDE * 0.8660254;
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v), ss = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mod = (a: number, n: number): number => a - Math.floor(a / n) * n, perm = (v: number): number => mod((34 * v + 1) * v, 289);
/** Chance by column: 0 to 1, the same every time. */
export const chance = (i: number, j: number, k: number): number => perm(perm(perm(mod(i, 289)) + mod(j, 289)) + k) / 289;
/** Which flow, counted from the one whose columns stand below the rims, and how far up in it, 0 to 1. */
export function flowAt(x: number, y: number, z: number): [number, number] {
  const q = (y + 1.7 * Math.sin(x * 0.043 + 0.6) + 1.5 * Math.sin(z * 0.051 + x * 0.017 + 2.1) - BASE) / FLOW, k = Math.floor(q); return [k, q - k];
}
/** Columns are not quite straight. */
const leanX = (y: number, z: number): number => 0.34 * Math.sin(y * 0.085 + z * 0.06), leanZ = (x: number, y: number): number => 0.34 * Math.sin(y * 0.074 + x * 0.07 + 1.3);
const seed = (i: number, j: number): [number, number] => [(i + 0.5 * mod(j, 2) + (chance(i, j, 0) - 0.5) * 0.44) * WIDE, (j + (chance(i, j, 1) - 0.5) * 0.44) * ROW];
/** How far column i, j stands back at this height (positive opens space): it changes wherever the column has broken. */
function back(i: number, j: number, y: number, most: number): number {
  const tall = 3.2 + 5 * chance(i, j, 2), s = Math.floor(y / tall + chance(i, j, 3) * 7), h = chance(i, j, 10 + mod(s, 200)); return (h * h * 2.1 - 0.62) * most;
}
export type Memo = Map<number, number>;
/**
 * The face of the rock at a place, positive inside, cut along whole columns: `deep` says how deep a point x, z at the height y lies in the rock as it was.
 * Seen from a column's middle it is either rock or not, and the face runs along the joints between the two kinds. `least` is how little a column has to stand back at a height.
 */
export function columns(x: number, y: number, z: number, deep: (x: number, y: number, z: number) => number, memo: Memo, most = 1, least: (y: number) => number = () => -9): number {
  const q = Math.round(y / 0.6), Y = q * 0.6, u = x + leanX(y, z), v = z + leanZ(x, y), j0 = Math.round(v / ROW); let rx = 0, rz = 0, ox = 0, oz = 0, a = 1e9, b = 1e9;
  for (let j = j0 - 1; j <= j0 + 1; j++) { const i0 = Math.round(u / WIDE - 0.5 * mod(j, 2)); for (let i = i0 - 1; i <= i0 + 1; i++) {
    const [sx, sz] = seed(i, j), d = (u - sx) ** 2 + (v - sz) ** 2, key = ((i + 200) * 400 + j + 200) * 800 + q + 300; let s = memo.get(key);
    if (s === undefined) { s = deep(sx - leanX(Y, sz), Y, sz - leanZ(sx, Y)) - Math.max(back(i, j, Y, most), least(Y)); memo.set(key, s); }
    if (s > 0) { if (d < a) { a = d; rx = sx; rz = sz; } } else if (d < b) { b = d; ox = sx; oz = sz; }
  } }
  return a > 1e8 ? -1.2 : b > 1e8 ? 1.2 : (b - a) / (2 * Math.hypot(rx - ox, rz - oz));
}
/** The upper part of a flow: lumps and thin columns in all directions, standing out over the ones below. */
export function crown(x: number, y: number, z: number, f: number): number {
  const lip = ss(CROWN - 0.02, CROWN + 0.05, f) * (1 - ss(0.86, 1, f)); return -0.75 * lip + noise3(x * 0.42, y * 0.3, z * 0.42) * 0.7 + (1 - Math.abs(noise3(x * 0.95 + 4, y * 0.5, z * 0.95)) * 2) * 0.22 + 0.9 * ss(0.93, 0.985, f);
}
/** How much of this height belongs to the upper part, 0 to 1. */
export const crowned = (f: number): number => ss(CROWN - 0.02, CROWN + 0.02, f);
/** What hangs from the roof: the broken ends of columns, none of one length. */
export function hanging(x: number, y: number, z: number): number {
  const u = x + leanX(y, z), v = z + leanZ(x, y), j0 = Math.round(v / ROW); let best = 1e9, h = 0; for (let j = j0 - 1; j <= j0 + 1; j++) { const i0 = Math.round(u / WIDE - 0.5 * mod(j, 2)); for (let i = i0 - 1; i <= i0 + 1; i++) { const [sx, sz] = seed(i, j), d = (u - sx) ** 2 + (v - sz) ** 2; if (d < best) { best = d; h = chance(i, j, 4); } } } return (0.45 - h * h) * 3.4;
}

/** The same grid for the picture: nearest column, the next joint beside it, and the flow. `skip` is the side the face looks to: the joint there is the face itself. */
export const BASALT_GLSL = /* glsl */`
float bMod(float a, float n) { return a - floor(a / n) * n; }
float bPerm(float v) { return bMod((34.0 * v + 1.0) * v, 289.0); }
float bChance(float i, float j, float k) { return bPerm(bPerm(bPerm(bMod(i, 289.0)) + bMod(j, 289.0)) + k) / 289.0; }
vec2 bFlow(vec3 p) { float q = (p.y + 1.7 * sin(p.x * 0.043 + 0.6) + 1.5 * sin(p.z * 0.051 + p.x * 0.017 + 2.1) - ${BASE.toFixed(1)}) / ${FLOW.toFixed(1)}; return vec2(floor(q), fract(q)); }
// id of the column, distance to the next joint, and where that joint lies
void bCell(vec3 p, vec2 skip, float size, out vec2 id, out float joint, out vec2 to) {
  vec2 g = (p.xz + 0.34 * vec2(sin(p.y * 0.085 + p.z * 0.06), sin(p.y * 0.074 + p.x * 0.07 + 1.3))) / size, s[9], n[9]; float j0 = floor(g.y / 0.8660254 + 0.5), best = 1e9; int at = 0, m = 0;
  for (int a = -1; a <= 1; a++) { float j = j0 + float(a), i0 = floor(g.x - 0.5 * bMod(j, 2.0) + 0.5); for (int b = -1; b <= 1; b++) { float i = i0 + float(b); s[m] = vec2(i + 0.5 * bMod(j, 2.0) + (bChance(i, j, 0.0) - 0.5) * 0.44, (j + (bChance(i, j, 1.0) - 0.5) * 0.44) * 0.8660254); n[m] = vec2(i, j); vec2 q = g - s[m]; float d = dot(q, q); if (d < best) { best = d; at = m; } m++; } }
  id = n[at]; joint = 9.0; to = vec2(0.0); for (int k = 0; k < 9; k++) if (k != at) { vec2 w = s[k] - s[at], q = g - s[k]; float l = length(w), e = (dot(q, q) - best) / (2.0 * l) * size; e += smoothstep(0.30, 0.80, dot(w, skip) / l) * size * 0.6; if (e < joint) { joint = e; to = w / l; } }
}`;
