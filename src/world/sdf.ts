import { BUILT } from './built.ts';
import { HITCHES } from './calm.ts';
import { mountain } from './cliff.ts';
import { hewn, ribs } from './hewn.ts';
import { OPS, type Face, type Op, type Style } from './layout.ts';
import { fbm3, hash3, noise3 } from './noise.ts';

/**
 * Rock field. value > 0 inside rock, < 0 in open space, roughly metric near the surface.
 * The bake tool meshes the zero level set, so visible rock and collision are the same surface.
 */
export interface Prim {
  op: Op | { k: 'built'; box: [number, number, number, number, number, number] };
  carve: boolean;
  style: Style;
  box: [number, number, number, number, number, number];
  d: (x: number, y: number, z: number) => number;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
/** Smooth max: rounds the junction between walls and floors. */
const smax = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };

const WALL: Record<Style, { amp: number; f: number; amp2: number; round: number; floor: number }> = {
  cave: { amp: 1.15, f: 0.16, amp2: 0.42, round: 1.5, floor: 0.1 },
  mine: { amp: 0.34, f: 0.32, amp2: 0.16, round: 0.7, floor: 0.045 },
  masonry: { amp: 0.0, f: 0.3, amp2: 0.03, round: 0.12, floor: 0.012 },
  crawl: { amp: 0.09, f: 0.5, amp2: 0.05, round: 0.4, floor: 0.03 },
  terrain: { amp: 0, f: 0.1, amp2: 0, round: 0, floor: 0 },
};

/** Positive pushes the wall outward (more open), scaled per style. Carves only ever grow near walls by a bounded amount. */
export function wallNoise(st: Style, x: number, y: number, z: number): number {
  const w = WALL[st];
  let n = 0;
  if (w.amp) {
    const v = noise3(x * w.f, y * w.f * 0.8, z * w.f);
    const ridge = 1 - Math.abs(noise3(x * w.f * 1.9 + 7, y * w.f * 2.6, z * w.f * 1.9 - 3)) * 2;
    n += w.amp * (0.65 * v + 0.35 * ridge);
  }
  if (w.amp2) n += w.amp2 * noise3(x * 0.9, y * 1.15, z * 0.9);
  return n;
}
/** Where people and animals stand and walk in the chasm: the relief is held back here so rims, doorways and paths keep their shape. */
const CALM: readonly (readonly [number, number, number, number, number, number])[] = [
  [-68, -31, -111, -36, -25.6, -90], [-70, -33, -164, -34, -26, -149.5], [-61, -31, -138, -43, -26, -121], [-37, -24, -136.5, -26, -18, -117.5], [-81, -35.5, -131, -57, -28, -117], [-46, -37.5, -152, -34.5, -30, -135.5],
];
/**
 * Relief of the great cliffs: uneven beds that jut out and step back, broken by upright joints into blocks, with a
 * shadowed undercut below each lip. Positive opens space, in metres, about -1.2 to 1.2.
 */
function crag(x: number, y: number, z: number): number {
  let near = 1e9; for (const b of CALM) { const dx = Math.max(b[0] - x, 0, x - b[3]), dy = Math.max(b[1] - y, 0, y - b[4]), dz = Math.max(b[2] - z, 0, z - b[5]); near = Math.min(near, dx * dx + dy * dy + dz * dz); }
  const calm = 0.3 + 0.7 * clamp((Math.sqrt(near) - 0.4) / 3, 0, 1);
  // beds dip and wander; their thickness runs from about one metre to four
  const lie = y + (x * 0.6 - z) * 0.07 + noise3(x * 0.045, y * 0.03, z * 0.045) * 2.4, b = lie * 0.40 + noise3(3.7, lie * 0.13, 8.3) * 1.1, k = Math.floor(b), f = b - k;
  const step = (i: number): number => { // how far bed i, and the block of it at this place, stands back
    const u = x * 0.36 + noise3(x * 0.2, i * 1.7, z * 0.2) * 0.7 + i * 3.17, v = z * 0.36 + noise3(z * 0.2, i * 2.3, x * 0.2) * 0.7 - i * 1.93, a = Math.floor(u), c = Math.floor(v), p = u - a, q = v - c, e = Math.min(p, 1 - p, q, 1 - q);
    return (hash3(i, 17, 5) - 0.5) * 1.5 + (hash3(a, i, c) - 0.5) * 1.15 + 0.42 * (1 - clamp(e / 0.13, 0, 1)) * (hash3(a, i + 41, c) > 0.35 ? 1 : 0);
  };
  // the top of a bed slopes back into the one above, its underside is cut in sharply
  const t = clamp((f - 0.72) / 0.28, 0, 1), s = step(k) * (1 - t * t) + step(k + 1) * t * t + 0.35 * clamp(1 - f / 0.16, 0, 1);
  return s * calm;
}
const floorNoise = (st: Style, x: number, z: number) => WALL[st].floor * (noise3(x * 0.55, 3.3, z * 0.55) + 0.5 * noise3(x * 1.4, 8.1, z * 1.4));

function boxDist(px: number, pz: number, hx: number, hz: number, r: number): number {
  const qx = Math.abs(px) - hx + r, qz = Math.abs(pz) - hz + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
}

function build(op: Op): Prim {
  switch (op.k) {
    case 'terrain':
      return {
        op, carve: true, style: 'terrain', box: [-90, -80, -24, 90, 60, 130],
        d: (x, y, z) => (mountain(x, y, z) + 0.35 * fbm3(x * 0.35, y * 0.3, z * 0.35, 2) * clamp((26 - z) / 6 + Math.max(0, (Math.abs(x) - 34) / 8), 0, 2)) * 0.55,
      };
    case 'room': {
      const { c, hx, hz, h, r, style } = op, w = WALL[style], rot = ((op.rot ?? 0) * Math.PI) / 180, cs = Math.cos(rot), sn = Math.sin(rot), dome = op.dome ?? 0, face: Face | null = op.face ?? (c[1] > -12 && (style === 'cave' || style === 'mine') ? style : null);
      return {
        op, carve: true, style, box: [c[0] - hx - 2.5, c[1] - 1, c[2] - hz - 2.5, c[0] + hx + 2.5, c[1] + h + dome + 2.5, c[2] + hz + 2.5],
        d: (x, y, z) => {
          const lx = (x - c[0]) * cs - (z - c[2]) * sn, lz = (x - c[0]) * sn + (z - c[2]) * cs;
          const soft = wallNoise(style, x, y, z), n = op.even ? soft * 0.15 : face ? hewn(face, x, y, z, y - c[1], soft) : soft;
          const side = boxDist(lx, lz, hx, hz, r) - n * (style === 'cave' ? 1 : 0.8);
          const e = clamp(1 - (lx * lx) / (hx * hx) * 0.8 - (lz * lz) / (hz * hz) * 0.8, 0, 1);
          const top = y - (c[1] + h + dome * e + n * 1.1);
          const floor = c[1] + floorNoise(style, x, z) - y;
          return Math.max(smax(side, top, w.round + 0.6), floor > -w.round && side > -w.round ? smax(side, floor, w.round * 0.7) : floor);
        },
      };
    }
    case 'void': {
      const { c, hx, hz, y0, y1, r, style } = op, rough = op.crag ?? 0;
      const big = style === 'cave';
      return {
        op, carve: true, style, box: [c[0] - hx - 7, y0 - 1, c[2] - hz - 7, c[0] + hx + 7, y1 + 7, c[2] + hz + 7],
        d: (x, y, z) => {
          const n = big ? noise3(x * 0.055, y * 0.045, z * 0.055) * 3 + noise3(x * 0.17, y * 0.11, z * 0.17) * 1.7 + (1 - Math.abs(noise3(x * 0.3, y * 0.75, z * 0.3)) * 2) * (rough ? 0.2 : 0.35) + (rough ? crag(x, y, z) * rough : 0) : wallNoise(style, x, y, z);
          return smax(smax(boxDist(x - c[0], z - c[2], hx, hz, r) - n, y - y1 - n, style === 'cave' ? 5 : 0.3), y0 - y, 0.3);
        },
      };
    }
    case 'tunnel': {
      const { p, w, h, style } = op, W = WALL[style], hw = w / 2;
      let a = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (const q of p) for (let i = 0; i < 3; i++) { a[i] = Math.min(a[i], q[i]); a[i + 3] = Math.max(a[i + 3], q[i]); } const face: Face | null = op.face ?? (style === 'mine' && a[4] > -12 && a[0] > -34 ? style : null), way = p.map(() => 0); for (let i = 1; i < p.length; i++) way[i] = way[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]);
      return {
        op, carve: true, style, box: [a[0] - hw - 1.5, a[1] - 1, a[2] - hw - 1.5, a[3] + hw + 1.5, a[4] + h + 1.5, a[5] + hw + 1.5],
        d: (x, y, z) => {
          // nearest segment wins, so floors stay continuous through bends and changes of slope
          let lat = 1e9, fy = 0, s = 0;
          for (let i = 0; i + 1 < p.length; i++) {
            const A = p[i], B = p[i + 1], bx = B[0] - A[0], bz = B[2] - A[2];
            const t = clamp(((x - A[0]) * bx + (z - A[2]) * bz) / (bx * bx + bz * bz), 0, 1);
            const l = Math.hypot(x - A[0] - bx * t, z - A[2] - bz * t);
            if (l < lat) { lat = l; fy = A[1] + (B[1] - A[1]) * t; s = way[i] + (way[i + 1] - way[i]) * t; }
          }
          const soft = wallNoise(style, x, y, z) * (style === 'cave' ? 0.6 : 1), n = face === 'ribs' ? soft + ribs(x, y, z, y - fy, s) : face === 'karst' ? soft + (hewn(face, x, y, z, y - fy, soft) - soft) * 0.6 : face ? hewn(face, x, y, z, y - fy, soft) : soft;
          const u = Math.min(lat / hw, 1), arch = style === 'masonry' ? 0 : h * (style === 'crawl' ? 0.16 : 0.2) * u * u;
          const side = lat - hw - n, top = y - (fy + h - arch + n * 0.8), floor = fy + floorNoise(style, x, z) - y;
          return Math.max(smax(side, top, W.round), floor > -1 && side > -1 ? smax(side, floor, W.round * 0.5) : floor);
        },
      };
    }
    case 'ledge': {
      const { c, hx, hz, top, bottom, r, style } = op, rough = op.crag ?? 0, rot = ((op.rot ?? 0) * Math.PI) / 180, cs = Math.cos(rot), sn = Math.sin(rot), taper = op.taper ?? 0;
      const pad = Math.max(0, taper * (top - bottom)) + 2;
      return {
        op, carve: false, style, box: [c[0] - hx - pad, bottom - 1, c[2] - hz - pad, c[0] + hx + pad, top + 1, c[2] + hz + pad],
        d: (x, y, z) => {
          const lx = (x - c[0]) * cs - (z - c[2]) * sn, lz = (x - c[0]) * sn + (z - c[2]) * cs;
          const below = Math.max(top - y, 0), n = (rough ? wallNoise(style, x, y, z) * 0.6 - crag(x, y, z) * rough * clamp((below - 0.5) / 2, 0, 1) : wallNoise(style, x, y, z)) * clamp(below / 1.5, 0.12, 1);
          const side = boxDist(lx, lz, hx, hz, r) + taper * Math.min(below, 26) * (below > 0.8 ? 1 : below / 0.8) * 0.9 - n;
          return Math.max(smax(side, y - top - floorNoise(style, x, z), WALL[style].round * 0.25 + 0.02), bottom - y);
        },
      };
    }
    case 'ramp': {
      const { a: A, b: B, w, bottom, style } = op, hw = w / 2, bx = B[0] - A[0], bz = B[2] - A[2], L = Math.hypot(bx, bz);
      const lo = Math.min(A[1], B[1]), hi = Math.max(A[1], B[1]);
      return {
        op, carve: false, style,
        box: [Math.min(A[0], B[0]) - hw - 2, bottom - 1, Math.min(A[2], B[2]) - hw - 2, Math.max(A[0], B[0]) + hw + 2, hi + 1, Math.max(A[2], B[2]) + hw + 2],
        d: (x, y, z) => {
          const s = ((x - A[0]) * bx + (z - A[2]) * bz) / L, lat = Math.abs((x - A[0]) * bz - (z - A[2]) * bx) / L, t = clamp(s / L, 0, 1);
          const topY = A[1] + (B[1] - A[1]) * t, below = Math.max(topY - y, 0);
          const n = wallNoise(style, x, y, z) * clamp(below / 2, 0.05, 0.8);
          const side = Math.max(lat - hw - Math.min(below, 14) * 0.12 - n, -s - (A[1] > B[1] ? 1.4 : 0.5), s - L - (B[1] > A[1] ? 1.4 : 0.5));
          void lo;
          return Math.max(smax(side, (y - topY - floorNoise(style, x, z)) * 0.95, 0.15), bottom - y);
        },
      };
    }
    case 'pillar': {
      const { c, r, y0, y1, flare, style } = op, rough = op.crag ?? 0, R = r + flare * (y1 - y0) + 3;
      return {
        op, carve: false, style, box: [c[0] - R, y0 - 1, c[2] - R, c[0] + R, y1 + 1, c[2] + R],
        d: (x, y, z) => {
          const below = Math.max(y1 - y, 0), n = (rough ? wallNoise(style, x, y, z) * 0.6 - crag(x, y, z) * rough * clamp((below - 0.5) / 2, 0, 1) : wallNoise(style, x, y, z)) * clamp(below / 1.6, 0.1, 1.5);
          return Math.max(smax(Math.hypot(x - c[0], z - c[2]) - r - flare * below - n, y - y1 - floorNoise(style, x, z), 0.3), y0 - y);
        },
      };
    }
  }
}

/** The notches cut into the walls for the timber frames in the galleries, so that the posts stand before the rock and not in it. */
const CUT: Op[] = HITCHES.map(([x, y, z, rot]) => ({ k: 'room', c: [x, y + 0.08, z], hx: 2.44, hz: 0.5, h: 4.08, r: 0.2, style: 'mine', rot, even: true }));
export const PRIMS: Prim[] = [...[...OPS, ...CUT].map(build), ...BUILT.map((b): Prim => ({ op: { k: 'built', box: b.box }, ...b }))];

export function primsIn(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Prim[] {
  return PRIMS.filter((p) => p.box[0] <= x1 && p.box[3] >= x0 && p.box[1] <= y1 && p.box[4] >= y0 && p.box[2] <= z1 && p.box[5] >= z0);
}

let lastStyle: Style = 'cave';
/** Style of the op that produced the last `rock()` value. */
export const hitStyle = () => lastStyle;

export function rock(x: number, y: number, z: number, prims: Prim[] = PRIMS): number {
  let f = 4;
  lastStyle = 'cave';
  for (const p of prims) {
    const b = p.box;
    if (x < b[0] || x > b[3] || y < b[1] || y > b[4] || z < b[2] || z > b[5]) continue;
    const d = p.d(x, y, z);
    if (p.carve) { if (d < f) { f = d; lastStyle = p.style; } }
    else if (-d > f) { f = -d; lastStyle = p.style; }
  }
  return f;
}
