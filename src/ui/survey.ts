import type { Sim } from '../sim/sim.ts';
import { DIGS, DOORS, JUMP_LINKS, LIFT, ROUTES, SHUT, SPAWN_POINT, WAYLIGHTS, type RouteId } from '../world/entities.ts';
import { PATHS, REGIONS, WATERS, type RegionId, type V3 } from '../world/layout.ts';
import type { WorldMap } from '../world/map.ts';
import { seeded } from './paper.ts';

/**
 * Turns the walkable raster into an inked survey sheet.
 *
 * What may be drawn is decided first and separately (`knownCells`): a cell must be discovered, lie in a visited region, and be
 * connected to somewhere the party has really been. Discovery marks a radius, walls included, so the last rule is what keeps
 * rooms behind a wall, a closed gate or an undisturbed heap of rubble off the page.
 */
export interface Sheet { cv: HTMLCanvasElement; x0: number; z0: number; w: number; h: number; s: number; /** Known cells of this page, in raster coordinates. */ cells: number }
type P2 = [number, number];
const DONE: Record<RouteId, string> = { gate1: 'gate1_open', collapse: 'gate2_open', camp: 'miner_found', den: 'den_token', intake: 'ww_pin', brake: 'ww_brake', chasm: 'chasm_crossed', relic: 'relic_taken', arena: 'warden_dead' };
const VOID = { x: -55, z: -129, hx: 27, hz: 31, r: 17 };
const inVoid = (x: number, z: number, m = 0): boolean => { const dx = Math.max(0, Math.abs(x - VOID.x) - VOID.hx + VOID.r), dz = Math.max(0, Math.abs(z - VOID.z) - VOID.hz + VOID.r); return Math.hypot(dx, dz) < VOID.r + m; };

// ---- what is known -------------------------------------------------------------------------------------------------
const trails = new WeakMap<Sim, Set<number>>();
const near = (m: WorldMap, x: number, y: number, z: number, r = 2.5): number => {
  let best = -1, bd = 1e9; const cx = Math.floor(x - m.x0), cz = Math.floor(z - m.z0), R = Math.ceil(r);
  for (let l = 0; l < m.levels; l++) for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const X = cx + i, Z = cz + j; if (X < 0 || Z < 0 || X >= m.w || Z >= m.h) continue; const k = X + m.w * (Z + m.h * l); if (!m.kind[k]) continue; const dy = Math.abs(m.y[k] / 2 - y), d = i * i + j * j + dy * dy * 2; if (dy < 3.2 && d < bd) { bd = d; best = k; } }
  return best;
};
/** Remembers where the party has walked this session; called a few times a second during play. */
export function track(s: Sim): void { let t = trails.get(s); if (!t) trails.set(s, (t = new Set())); for (const a of s.party) { const k = near(s.map, a.p.x, a.p.y, a.p.z, 1); if (k >= 0) t.add(k); } }
export const visited = (s: Sim, r: RegionId): boolean => r === 'stonehaven' || s.flags.has('visited_' + r);
export function knownCells(s: Sim): Uint8Array {
  const m = s.map, W = m.w, H = m.h, N = W * H * m.levels, out = new Uint8Array(N), vis = REGIONS.map((r) => visited(s, r.id)), shut = new Uint8Array(N);
  const stop = (x: number, y: number, z: number, hx: number, hz: number, yaw: number, only2: boolean): void => {
    const c = Math.cos(yaw), n = Math.sin(yaw), R = Math.ceil(Math.hypot(hx, hz)) + 1, cx = Math.floor(x - m.x0), cz = Math.floor(z - m.z0);
    for (let l = 0; l < m.levels; l++) for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const X = cx + i, Z = cz + j; if (X < 0 || Z < 0 || X >= W || Z >= H) continue; const k = X + W * (Z + H * l); if (!m.kind[k] || (only2 && m.kind[k] !== 2) || Math.abs(m.y[k] / 2 - y) > 2.2) continue; const dx = X + 0.5 + m.x0 - x, dz = Z + 0.5 + m.z0 - z; if (Math.abs(dx * c - dz * n) <= hx && Math.abs(dx * n + dz * c) <= hz) shut[k] = 1; }
  };
  for (const d of DIGS) if (!s.flags.has(d.id)) stop(d.p[0], d.p[1], d.p[2], 1.4, 1.4, 0, true);
  for (const d of SHUT) if (!d.who.includes(s.comp.def.id)) stop(d.p[0], d.p[1], d.p[2], 1.4, 1.4, 0, true);
  for (const d of DOORS) if (!d.bridge && !s.flags.has(d.flag)) stop(d.p[0], d.p[1], d.p[2], d.half[0] + 0.9, 0.95, (d.yaw * Math.PI) / 180, false);
  const open = (k: number): boolean => m.kind[k] > 0 && !shut[k] && !out[k] && vis[m.region[k] - 1] && disc(k), disc = (k: number): boolean => { const l = Math.floor(k / (W * H)), r = k - l * W * H, z = Math.floor(r / W); return s.disc.has(l, r - z * W + m.x0 + 0.5, z + m.z0 + 0.5); };
  const q: number[] = [], seed = (x: number, y: number, z: number, r?: number): void => { const k = near(m, x, y, z, r); if (k >= 0 && open(k)) { out[k] = 1; q.push(k); } };
  seed(...SPAWN_POINT); for (const a of s.party) seed(a.p.x, a.p.y, a.p.z); for (const w of WAYLIGHTS) if (s.flags.has('kindled_' + w.id)) seed(...w.p, 3);
  if (s.flags.has('lift_on')) { seed(LIFT.x, LIFT.bottom, LIFT.z + 4, 4); seed(LIFT.x, LIFT.top, LIFT.z + 5, 4); }
  for (const [r, f] of Object.entries(DONE)) if (s.flags.has(f) || s.items[f]) for (const p of ROUTES[r as RouteId][s.comp.def.id]) seed(...p, 1.5);
  if (s.flags.has('chasm_crossed')) for (const p of [[-52, -29.1, -110], [-52, -29.2, -126], [-52, -30.6, -152]] as V3[]) seed(...p, 3); for (const j of JUMP_LINKS) if (s.flags.has('chasm_crossed') || j.a[2] > 0) { seed(...j.a, 2); seed(...j.b, 2); }
  for (const k of trails.get(s) ?? []) if (open(k)) { out[k] = 1; q.push(k); }
  while (q.length) {
    const k = q.pop()!, l = Math.floor(k / (W * H)), r = k - l * W * H, z = Math.floor(r / W), x = r - z * W;
    for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + i, Z = z + j; if (X < 0 || Z < 0 || X >= W || Z >= H) continue; for (let L = 0; L < m.levels; L++) { const n = X + W * (Z + H * L); if (open(n) && Math.abs(m.y[n] - m.y[k]) <= 3) { out[n] = 1; q.push(n); } } }
  }
  return out;
}

// ---- outlines ------------------------------------------------------------------------------------------------------
const blur = (f: Float32Array, w: number, h: number, n = 1): Float32Array => { let a = f; for (let p = 0; p < n; p++) { const t = new Float32Array(w * h), o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; t[i] = (a[x ? i - 1 : i] + 2 * a[i] + a[x < w - 1 ? i + 1 : i]) / 4; } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; o[i] = (t[y ? i - w : i] + 2 * t[i] + t[y < h - 1 ? i + w : i]) / 4; } a = o; } return a; };
const sample = (f: Float32Array, w: number, h: number, x: number, y: number): number => { const u = Math.max(0, Math.min(w - 1.001, x - 0.5)), v = Math.max(0, Math.min(h - 1.001, y - 0.5)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * w + i; return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + w] * (1 - a) + f[k + w + 1] * a) * b; };
/** Closed outlines of a field at a threshold, in cell units, softened as if drawn by hand. */
function outlines(f: Float32Array, w: number, h: number, t: number): P2[][] {
  const next = new Map<number, number>(), pt = new Map<number, P2>(), H = (i: number, j: number): number => 2 * (j * w + i), V = (i: number, j: number): number => 2 * (j * w + i) + 1;
  const e = (k: number): number => { if (!pt.has(k)) { const c = k >> 1, i = c % w, j = Math.floor(c / w), a = f[c], b = k & 1 ? f[c + w] : f[c + 1], q = Math.min(0.95, Math.max(0.05, (t - a) / (b - a || 1e-6))); pt.set(k, k & 1 ? [i + 0.5, j + 0.5 + q] : [i + 0.5 + q, j + 0.5]); } return k; }, add = (a: number, b: number): void => { next.set(e(a), e(b)); };
  for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
    const c = j * w + i, n = (f[c] >= t ? 1 : 0) | (f[c + 1] >= t ? 2 : 0) | (f[c + w + 1] >= t ? 4 : 0) | (f[c + w] >= t ? 8 : 0); if (!n || n === 15) continue; const T = H(i, j), R = V(i + 1, j), B = H(i, j + 1), L = V(i, j);
    switch (n) { case 1: add(T, L); break; case 2: add(R, T); break; case 3: add(R, L); break; case 4: add(B, R); break; case 5: add(T, L); add(B, R); break; case 6: add(B, T); break; case 7: add(B, L); break; case 8: add(L, B); break; case 9: add(T, B); break; case 10: add(R, T); add(L, B); break; case 11: add(R, B); break; case 12: add(L, R); break; case 13: add(T, R); break; case 14: add(L, T); break; }
  }
  const out: P2[][] = []; while (next.size) { const s = next.keys().next().value as number; let k = s; const c: P2[] = []; while (next.has(k)) { c.push(pt.get(k)!); const n = next.get(k)!; next.delete(k); k = n; } if (c.length < 6) continue; let p = c; for (let r = 0; r < 2; r++) { const q: P2[] = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } p = q; } out.push(p.map(([x, y]) => [x + Math.sin(x * 2.1 + y * 0.7) * 0.07 + Math.sin(y * 3.3) * 0.04, y + Math.sin(y * 1.9 - x * 0.9) * 0.07 + Math.sin(x * 3.7) * 0.04])); }
  return out;
}
const path = (c: P2[][]): Path2D => { const p = new Path2D(); for (const l of c) { l.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); } return p; };

// ---- the drawing ---------------------------------------------------------------------------------------------------
const WASH: Record<RegionId, [number, number, number]> = { stonehaven: [164, 168, 112], entrance: [196, 172, 126], upper_works: [205, 163, 104], collapsed: [186, 152, 120], camp: [206, 150, 96], den: [150, 172, 118], grotto: [120, 172, 164], waterworks: [128, 164, 176], lift: [168, 162, 142], chasm: [150, 158, 166], workshop: [198, 168, 92], warden: [184, 140, 118], seal: [132, 178, 158] };
const INK = '#2f1e0f', PAPER = '#e6d6b0';
const canvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return [c, c.getContext('2d')!]; };
export function drawSheet(s: Sim, level: number, known: Uint8Array, S = 14): Sheet | null {
  const m = s.map, W = m.w, H = m.h, o = W * H * level; let ax = 1e9, az = 1e9, bx = -1, bz = -1, cells = 0; for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (known[o + z * W + x]) { cells++; ax = Math.min(ax, x); bx = Math.max(bx, x); az = Math.min(az, z); bz = Math.max(bz, z); } if (cells < 6) return null;
  const M = 6; ax -= M; az -= M; bx += M + 1; bz += M + 1; const w = bx - ax, h = bz - az, n = w * h, at = (i: number, j: number): number => { const X = i + ax, Z = j + az; return X < 0 || Z < 0 || X >= W || Z >= H ? -1 : o + Z * W + X; }, wx = ax + m.x0, wz = az + m.z0;
  // known cells, plus two steps past the edge of knowledge so passages run off into the blank instead of ending in a wall
  const K = new Uint8Array(n), D = new Uint8Array(n), kind = new Uint8Array(n), y = new Float32Array(n), reg = new Uint8Array(n); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = at(i, j), c = j * w + i; if (k < 0) continue; kind[c] = m.kind[k]; y[c] = m.y[k] / 2; reg[c] = m.region[k]; if (known[k]) K[c] = D[c] = 1; }
  const barred = (i: number, j: number): boolean => { const x = i + wx + 0.5, z = j + wz + 0.5, Y = y[j * w + i]; for (const d of DIGS) if (!s.flags.has(d.id) && Math.hypot(d.p[0] - x, d.p[2] - z) < 2.4 && Math.abs(d.p[1] - Y) < 3) return true; for (const d of DOORS) if (!d.bridge && !s.flags.has(d.flag) && Math.hypot(d.p[0] - x, d.p[2] - z) < d.half[0] + 1.6 && Math.abs(d.p[1] - Y) < 3) return true; return false; };
  for (let r = 0; r < 2; r++) { const add: number[] = []; for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const c = j * w + i; if (D[c] || !kind[c]) continue; for (const q of [c - 1, c + 1, c - w, c + w]) if (D[q] && Math.abs(y[q] - y[c]) <= 1.5) { if (!barred(i, j)) add.push(c); break; } } for (const c of add) D[c] = 1; }
  const F = new Float32Array(n), A = new Float32Array(n); for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const c = j * w + i; if (!D[c]) continue; if (kind[c] === 1) { F[c] = 1; continue; } let q = 0; for (const e of [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1]) if (D[c + e] && kind[c + e] === 1 && Math.abs(y[c + e] - y[c]) < 1.6) q++; if (q >= 2) F[c] = 1; else A[c] = 1; }
  // slivers where the floor is merely awkward for boots belong to the room around them
  { const done = new Uint8Array(n); for (let c = 0; c < n; c++) { if (!A[c] || done[c]) continue; const q = [c]; done[c] = 1; let rim = 0; for (let i = 0; i < q.length; i++) for (const e of [q[i] - 1, q[i] + 1, q[i] - w, q[i] + w]) if (F[e]) rim++; else if (A[e] && !done[e]) { done[e] = 1; q.push(e); } if (q.length <= 9 && rim >= q.length * 0.8) for (const e of q) { F[e] = 1; A[e] = 0; } } }
  // mouths: the passage reaches one step into the room it opens from
  { const add: number[] = []; for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const c = j * w + i; if (F[c] && kind[c] === 2 && [c - 1, c + 1, c - w, c + w].some((e) => A[e] && Math.abs(y[e] - y[c]) < 1.6)) add.push(c); } for (const c of add) A[c] = 1; }
  const fb = blur(F, w, h), ab = blur(A, w, h), both = new Float32Array(n); for (let c = 0; c < n; c++) both[c] = Math.max(F[c], A[c]); const reach = blur(both, w, h, 3), floor = outlines(fb, w, h, 0.4), crawl = outlines(ab, w, h, 0.24), fp = path(floor), cp = path(crawl), rnd = seeded(31 + level);
  const [cv, g] = canvas(w * S, h * S); g.scale(S, S); g.lineCap = g.lineJoin = 'round'; const chasm = level === 3 && visited(s, 'chasm'), V = (i: number, j: number, e = 0): boolean => chasm && inVoid(i + wx, j + wz, e);
  // the open dark
  if (chasm) {
    g.save(); const p = new Path2D(), x = VOID.x - VOID.hx - wx, z = VOID.z - VOID.hz - wz; p.roundRect(x, z, VOID.hx * 2, VOID.hz * 2, VOID.r); g.fillStyle = '#8f9a98'; g.fill(p); g.clip(p);
    for (let i = 1; i < 11; i++) { g.strokeStyle = `rgba(38,50,54,${0.34 - i * 0.012})`; g.lineWidth = 0.07; g.beginPath(); g.roundRect(x + i * 1.5 + Math.sin(i) * 0.3, z + i * 1.7, VOID.hx * 2 - i * 3, VOID.hz * 2 - i * 3.4, Math.max(1, VOID.r - i * 1.1)); g.stroke(); }
    g.restore(); g.strokeStyle = INK; g.lineWidth = 0.14; g.stroke(p);
  }
  // rock: loose clusters of strokes around everything walkable
  g.strokeStyle = 'rgba(47,30,15,.78)'; g.lineWidth = 0.075; g.beginPath();
  for (let v = 0; v < h; v += 0.62) for (let u = 0; u < w; u += 0.62) { const x = u + rnd() * 0.5, z = v + rnd() * 0.5, r = sample(reach, w, h, x, z), a = rnd() * Math.PI, l = 0.34 + rnd() * 0.16; if (r < 0.085 || r > 0.62 || V(x, z, 0.4)) continue; const c = Math.cos(a), q = Math.sin(a); for (let i = -1; i < 2; i++) { const ox = -q * i * 0.19, oz = c * i * 0.19; g.moveTo(x + ox - c * l, z + oz - q * l); g.lineTo(x + ox + c * l, z + oz + q * l); } } g.stroke();
  // ledges over the dark: hachures falling away from the edge
  if (chasm) { g.beginPath(); for (const c of floor) for (let i = 0; i < c.length; i++) { const a = c[i], b = c[(i + 1) % c.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L; if (sample(fb, w, h, a[0] + nx * 0.4, a[1] + nz * 0.4) > 0.4) { nx = -nx; nz = -nz; } if (!V(a[0] + nx, a[1] + nz)) continue; const t = 0.7 + rnd() * (i % 3 ? 0.5 : 1.5); g.moveTo(a[0], a[1]); g.lineTo(a[0] + nx * t, a[1] + nz * t); } g.lineWidth = 0.06; g.strokeStyle = 'rgba(30,34,34,.6)'; g.stroke(); }
  // floor, tinted by region and lifted by height
  g.fillStyle = PAPER; g.fill(fp, 'evenodd'); g.save(); g.clip(fp, 'evenodd');
  { const [t, q] = canvas(w, h), im = q.createImageData(w, h); let lo = 1e9, hi = -1e9; for (let c = 0; c < n; c++) if (D[c]) { lo = Math.min(lo, y[c]); hi = Math.max(hi, y[c]); } const col = new Float32Array(n * 3), wt = new Float32Array(n); for (let c = 0; c < n; c++) if (D[c] && reg[c]) { const p = WASH[REGIONS[reg[c] - 1].id], e = 0.86 + 0.24 * ((y[c] - lo) / Math.max(6, hi - lo)); for (let i = 0; i < 3; i++) col[c * 3 + i] = p[i] * e; wt[c] = 1; } const wb = blur(wt, w, h, 2); for (let i = 0; i < 3; i++) { const f = new Float32Array(n); for (let c = 0; c < n; c++) f[c] = col[c * 3 + i]; const b = blur(f, w, h, 2); for (let c = 0; c < n; c++) im.data[c * 4 + i] = wb[c] > 0.01 ? b[c] / wb[c] : 0; } for (let c = 0; c < n; c++) im.data[c * 4 + 3] = wb[c] > 0.01 ? 118 : 0; q.putImageData(im, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, 0, w, h); }
  g.strokeStyle = 'rgba(94,62,28,.13)'; for (const l of [2.6, 1.5, 0.7]) { g.lineWidth = l; g.stroke(fp); }
  for (let i = 0; i < n * 0.02; i++) { const x = rnd() * w, z = rnd() * h, r = 0.6 + rnd() * 2.4; g.fillStyle = rnd() < 0.5 ? 'rgba(90,60,26,.035)' : 'rgba(250,240,210,.07)'; g.beginPath(); g.ellipse(x, z, r, r * (0.4 + rnd() * 0.5), rnd() * 3, 0, 7); g.fill(); }
  if (level === 0) for (const p of PATHS) { g.beginPath(); p.p.forEach(([x, z], i) => (i ? g.lineTo(x - wx, z - wz) : g.moveTo(x - wx, z - wz))); g.strokeStyle = p.cobble ? 'rgba(205,184,142,.75)' : 'rgba(202,176,124,.7)'; g.lineWidth = p.w * (p.cobble ? 1.5 : 1.5); g.stroke(); if (p.cobble) { const [x, z] = p.p[0], [, z1] = p.p[1]; g.strokeStyle = 'rgba(84,60,32,.36)'; g.lineWidth = 0.07; for (let q = 1; q < 6; q++) for (let a = 0; a < 6.28; a += 0.8 / q) { g.beginPath(); g.ellipse(x - wx + Math.cos(a) * q, (z + z1) / 2 - wz + Math.sin(a) * q * 1.12, 0.26, 0.19, a + 1.57, 0, 7); g.stroke(); } } else { g.setLineDash([0.5, 0.5]); g.strokeStyle = 'rgba(84,56,26,.34)'; g.lineWidth = 0.1; g.stroke(); g.setLineDash([]); } }
  if (level === 0) { g.strokeStyle = 'rgba(70,72,32,.5)'; g.lineWidth = 0.09; g.beginPath(); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (K[j * w + i] && rnd() < 0.03 && !PATHS.some((p) => p.p.some(([x, z], q) => { const b = p.p[q + 1]; if (!b) return false; const dx = b[0] - x, dz = b[1] - z, f = Math.max(0, Math.min(1, ((i + wx - x) * dx + (j + wz - z) * dz) / (dx * dx + dz * dz))); return Math.hypot(i + wx - x - dx * f, j + wz - z - dz * f) < p.w + 1.4; }))) { const x = i + rnd(), z = j + rnd(); g.moveTo(x - 0.4, z - 0.3); g.lineTo(x - 0.14, z + 0.1); g.moveTo(x, z - 0.5); g.lineTo(x, z + 0.1); g.moveTo(x + 0.4, z - 0.3); g.lineTo(x + 0.14, z + 0.1); } g.stroke(); }
  // height: a line every metre where the ground runs smoothly, ticks where it breaks
  g.strokeStyle = 'rgba(84,54,24,.4)'; g.lineWidth = 0.055; g.beginPath(); const cliffs: [number, number, number, number][] = [];
  for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
    const c = j * w + i, q = [c, c + 1, c + w + 1, c + w]; if (K[c] && K[c + 1] && Math.abs(y[c] - y[c + 1]) >= 1.5) cliffs.push([i + 1, j + 0.5, y[c] > y[c + 1] ? 1 : -1, 0]); if (K[c] && K[c + w] && Math.abs(y[c] - y[c + w]) >= 1.5) cliffs.push([i + 0.5, j + 1, 0, y[c] > y[c + w] ? 1 : -1]);
    if (!q.every((k) => D[k])) continue; const v = q.map((k) => y[k]), lo = Math.min(...v), hi = Math.max(...v); if (hi - lo > 1.5 || hi === lo) continue;
    for (let t = Math.floor(lo) + 0.75; t < hi; t += 1) { if (t <= lo) continue; const p: P2[] = [], P: P2[] = [[i + 0.5, j + 0.5], [i + 1.5, j + 0.5], [i + 1.5, j + 1.5], [i + 0.5, j + 1.5]]; for (let k = 0; k < 4; k++) { const a = v[k], b = v[(k + 1) % 4]; if ((a < t) !== (b < t)) { const f = (t - a) / (b - a); p.push([P[k][0] + (P[(k + 1) % 4][0] - P[k][0]) * f, P[k][1] + (P[(k + 1) % 4][1] - P[k][1]) * f]); } } for (let k = 0; k + 1 < p.length; k += 2) { g.moveTo(...p[k]); g.lineTo(...p[k + 1]); } }
  } g.stroke();
  // water
  for (const a of WATERS) {
    if (a.kind === 'abyss' || REGIONS.find((r) => r.id === a.region)!.level !== level || !visited(s, a.region)) continue; const dry = !!a.flag && !s.flags.has(a.flag);
    if (a.kind === 'pool') { const [x, , z] = a.p[0]; g.fillStyle = 'rgba(74,120,128,.42)'; g.beginPath(); g.ellipse(x - wx, z - wz, a.w / 2, (a.l ?? a.w) / 2, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(40,74,82,.5)'; g.lineWidth = 0.07; g.stroke(); continue; }
    const p = new Path2D(); a.p.forEach(([x, , z], i) => (i ? p.lineTo(x - wx, z - wz) : p.moveTo(x - wx, z - wz))); g.strokeStyle = dry ? 'rgba(96,80,58,.3)' : 'rgba(66,118,128,.5)'; g.lineWidth = a.w * 0.82; g.stroke(p); if (dry) continue;
    g.strokeStyle = 'rgba(32,70,80,.45)'; g.lineWidth = 0.08; for (let i = 0; i + 1 < a.p.length; i++) { const A0 = a.p[i], B0 = a.p[i + 1], L = Math.hypot(B0[0] - A0[0], B0[2] - A0[2]), dx = (B0[0] - A0[0]) / L, dz = (B0[2] - A0[2]) / L; for (let t = 0.4; t < L; t += 0.9) { const off = (rnd() - 0.5) * a.w * 0.6, x = A0[0] + dx * t - dz * off - wx, z = A0[2] + dz * t + dx * off - wz; g.beginPath(); g.moveTo(x - dx * 0.4, z - dz * 0.4); g.quadraticCurveTo(x + dz * 0.12, z - dx * 0.12, x + dx * 0.4, z + dz * 0.4); g.stroke(); } }
  }
  g.restore();
  // walls, drawn twice with a slightly restless hand
  g.strokeStyle = INK; g.lineWidth = 0.21; g.stroke(fp); g.save(); g.translate(0.05, -0.06); g.globalAlpha = 0.45; g.lineWidth = 0.07; g.stroke(fp); g.restore();
  g.strokeStyle = INK; g.lineWidth = 0.09; g.beginPath(); for (const [x, z, dx, dz] of cliffs) { for (let i = -1; i < 2; i++) { const t = i * 0.33, l = 0.55 + rnd() * 0.4; g.moveTo(x + dz * t, z + dx * t); g.lineTo(x + dz * t + dx * l, z + dx * t + dz * l); } g.moveTo(x - dz * 0.5, z - dx * 0.5); g.lineTo(x + dz * 0.5, z + dx * 0.5); } g.stroke();
  // ways only an animal can take
  if (crawl.length) { g.fillStyle = PAPER; g.fill(cp, 'evenodd'); g.fillStyle = 'rgba(70,142,130,.38)'; g.fill(cp, 'evenodd'); g.setLineDash([0.42, 0.34]); g.strokeStyle = '#1f4a43'; g.lineWidth = 0.14; g.stroke(cp); g.setLineDash([]); }
  if (level === 3 && s.flags.has('chasm_bridge')) { g.fillStyle = PAPER; g.strokeStyle = INK; g.lineWidth = 0.12; g.fillRect(-54 - wx, -120.6 - wz, 4, 8.8); g.beginPath(); for (let z = -120.6; z <= -111.8; z += 0.88) { g.moveTo(-54 - wx, z - wz); g.lineTo(-50 - wx, z - wz); } g.stroke(); g.strokeRect(-54 - wx, -120.6 - wz, 4, 8.8); }
  // everything not known fades back into the paper
  { const f = new Float32Array(n); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = j * w + i; if (D[c]) { f[c] = K[c]; continue; } if (kind[c]) continue; let v = 0; for (let b = -2; b <= 2 && !v; b++) for (let a = -2; a <= 2; a++) { const X = i + a, Z = j + b; if (X >= 0 && Z >= 0 && X < w && Z < h && K[Z * w + X]) { v = 1; break; } } if (!v && V(i + 0.5, j + 0.5, 1) && s.disc.has(level, i + wx + 0.5, j + wz + 0.5)) v = 0.9; f[c] = v; } const b = blur(f, w, h, 1), [t, q] = canvas(w, h), im = q.createImageData(w, h); for (let c = 0; c < n; c++) im.data[c * 4 + 3] = 255 * Math.min(1, b[c] * 1.15); q.putImageData(im, 0, 0); g.globalCompositeOperation = 'destination-in'; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, 0, w, h); g.globalCompositeOperation = 'source-over'; }
  return { cv, x0: wx, z0: wz, w, h, s: S, cells };
}
