import { parentPort, workerData } from 'node:worker_threads';
import { primsIn, rock, type Prim } from '../../src/world/sdf.ts';
import type { WorldBox } from '../../src/world/props.ts';
export interface LightDef { p: [number, number, number]; c: readonly [number, number, number]; i: number; r: number }
const { grid, dim, org, vox, lights, occ, ldim, lvox, direct, open, sun, region } = workerData as {
  grid: SharedArrayBuffer; dim: number[]; org: number[]; vox: number; lights: LightDef[]; occ: WorldBox[]; ldim: number[]; lvox: number; direct: SharedArrayBuffer; open: SharedArrayBuffer; sun: number[]; region: null;
};
void region;
const G = new Int8Array(grid), L = new Float32Array(direct), O = new Uint8Array(open);
const K = 30; // 1 unit = 1/30 m, clamped to about 4 m
function fill(kz0: number, kz1: number): void {
  const [nx, ny] = dim, B = 6;
  for (let bz = kz0; bz < kz1; bz += B) for (let by = 0; by < ny; by += B) for (let bx = 0; bx < nx; bx += B) {
    const x0 = org[0] + bx * vox, y0 = org[1] + by * vox, z0 = org[2] + bz * vox, s = B * vox;
    const pr: Prim[] = primsIn(x0, y0, z0, x0 + s, y0 + s, z0 + s);
    const oc = occ.filter((b) => Math.abs(b.c[0] - x0 - s / 2) < b.h[0] + b.h[2] + s && Math.abs(b.c[1] - y0 - s / 2) < b.h[1] + s && Math.abs(b.c[2] - z0 - s / 2) < b.h[0] + b.h[2] + s);
    let flat = NaN;
    if (!pr.some((p) => p.carve)) flat = 4;
    else if (!oc.length) { const c = rock(x0 + s / 2, y0 + s / 2, z0 + s / 2, pr); if (Math.abs(c) > s * 1.6 + 0.6) flat = c; }
    for (let k = bz; k < Math.min(bz + B, kz1); k++) for (let j = by; j < Math.min(by + B, ny); j++) for (let i = bx; i < Math.min(bx + B, nx); i++) {
      const x = org[0] + i * vox, y = org[1] + j * vox, z = org[2] + k * vox;
      let v = Number.isNaN(flat) ? rock(x, y, z, pr) : flat;
      for (const b of oc) {
        const cs = Math.cos(b.yaw), sn = Math.sin(b.yaw), dx = x - b.c[0], dz = z - b.c[2], lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
        const d = Math.max(Math.abs(lx) - b.h[0], Math.abs(y - b.c[1]) - b.h[1], Math.abs(lz) - b.h[2]);
        v = Math.max(v, -d);
      }
      G[i + nx * (j + ny * k)] = Math.max(-120, Math.min(120, Math.round(v * K)));
    }
  }
}
function field(x: number, y: number, z: number): number {
  const fx = (x - org[0]) / vox, fy = (y - org[1]) / vox, fz = (z - org[2]) / vox, i = fx | 0, j = fy | 0, k = fz | 0;
  if (i < 0 || j < 0 || k < 0 || i >= dim[0] - 1 || j >= dim[1] - 1 || k >= dim[2] - 1) return y > 30 ? -4 : 4;
  const u = fx - i, v = fy - j, w = fz - k, nx = dim[0], a = i + nx * (j + dim[1] * k), nz = nx * dim[1];
  const x0 = G[a] + (G[a + 1] - G[a]) * u, x1 = G[a + nx] + (G[a + nx + 1] - G[a + nx]) * u;
  const x2 = G[a + nz] + (G[a + nz + 1] - G[a + nz]) * u, x3 = G[a + nz + nx] + (G[a + nz + nx + 1] - G[a + nz + nx]) * u;
  const y0 = x0 + (x1 - x0) * v, y1 = x2 + (x3 - x2) * v;
  return (y0 + (y1 - y0) * w) / K;
}
/** Soft visibility along a segment. */
function visible(ax: number, ay: number, az: number, bx: number, by: number, bz: number, soft: number): number {
  const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz) || 1;
  let t = 0.5, vis = 1;
  while (t < len - 0.6) {
    const f = -field(ax + (dx * t) / len, ay + (dy * t) / len, az + (dz * t) / len);
    if (f < 0.02) return 0;
    vis = Math.min(vis, (f * soft) / Math.min(t, len - t) + 0.12);
    t += Math.max(0.35, f * 0.9);
  }
  return Math.min(1, vis);
}
const DIRS: number[][] = [];
for (let i = 0; i < 20; i++) { const y = 1 - (2 * (i + 0.5)) / 20, r = Math.sqrt(1 - y * y), a = i * 2.39996; DIRS.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
function shade(kz0: number, kz1: number): void {
  const [nx, ny] = ldim;
  for (let k = kz0; k < kz1; k++) {
    const z = org[2] + (k + 0.5) * lvox, near = lights.filter((l) => Math.abs(l.p[2] - z) < l.r);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = org[0] + (i + 0.5) * lvox, y = org[1] + (j + 0.5) * lvox, id = i + nx * (j + ny * k);
      let px = x, py = y, pz = z, f = field(px, py, pz);
      if (f > 0.75) { O[id * 2] = 0; continue; }
      if (f > -0.25) { // cell centre is in or at rock: nudge into the open so walls sample valid light
        const e = 0.6, gx = field(x + e, y, z) - field(x - e, y, z), gy = field(x, y + e, z) - field(x, y - e, z), gz = field(x, y, z + e) - field(x, y, z - e), gl = Math.hypot(gx, gy, gz) || 1, m = f + 0.4;
        px -= (gx / gl) * m; py -= (gy / gl) * m; pz -= (gz / gl) * m; f = field(px, py, pz);
        if (f > 0.05) { O[id * 2] = 0; continue; }
      }
      let r = 0, g = 0, b = 0;
      for (const l of near) {
        const d2 = (l.p[0] - px) ** 2 + (l.p[1] - py) ** 2 + (l.p[2] - pz) ** 2;
        if (d2 > l.r * l.r) continue;
        const w = 1 - (d2 / (l.r * l.r)) ** 2, a = (l.i / (d2 + 1.2)) * w * w;
        if (a < 0.0015) continue;
        const v = visible(px, py, pz, l.p[0], l.p[1], l.p[2], 5) * a;
        r += l.c[0] * v; g += l.c[1] * v; b += l.c[2] * v;
      }
      let o = 0;
      for (const d of DIRS) { let t = 0.4, ok = 1; while (t < 5) { const q = -field(px + d[0] * t, py + d[1] * t, pz + d[2] * t); if (q < 0.05) { ok = t / 5; break; } t += Math.max(0.4, q); } o += ok; }
      L[id * 3] = r; L[id * 3 + 1] = g; L[id * 3 + 2] = b;
      O[id * 2] = Math.max(1, Math.round((o / DIRS.length) * 255));
      let sv = 0;
      if (pz > 0 && py > -8) sv = visible(px, py, pz, px + sun[0] * 90, py + sun[1] * 90, pz + sun[2] * 90, 14);
      O[id * 2 + 1] = Math.round(sv * 255);
    }
  }
}
parentPort!.on('message', (m: { t: 'fill' | 'shade'; a: number; b: number }) => { if (m.t === 'fill') fill(m.a, m.b); else shade(m.a, m.b); parentPort!.postMessage(0); });
