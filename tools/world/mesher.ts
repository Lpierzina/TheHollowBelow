import { primsIn, rock, hitStyle, type Prim } from '../../src/world/sdf.ts';
import type { Style } from '../../src/world/layout.ts';

export const VOX = 0.3;
const B = 8;

export interface RawMesh { pos: Float32Array; nrm: Float32Array; style: Uint8Array; idx: Uint32Array }
export const STYLES: Style[] = ['cave', 'mine', 'masonry', 'crawl', 'terrain'];

/** Samples the rock field on a lattice, skipping blocks that are far from the surface. */
export function sampleGrid(ox: number, oy: number, oz: number, nx: number, ny: number, nz: number, vox: number, extra?: (x: number, y: number, z: number, f: number) => number): Float32Array | null {
  const all = primsIn(ox - 4, oy - 4, oz - 4, ox + nx * vox + 4, oy + ny * vox + 4, oz + nz * vox + 4);
  if (!all.some((p) => p.carve)) return null;
  const g = new Float32Array(nx * ny * nz);
  const half = (B * vox) / 2, rad = half * 1.733;
  let any = false;
  for (let bz = 0; bz < nz; bz += B) for (let by = 0; by < ny; by += B) for (let bx = 0; bx < nx; bx += B) {
    const x0 = ox + bx * vox, y0 = oy + by * vox, z0 = oz + bz * vox, s = B * vox;
    const ex = Math.min(bx + B, nx), ey = Math.min(by + B, ny), ez = Math.min(bz + B, nz);
    const pr: Prim[] = all.filter((p) => p.box[0] <= x0 + s && p.box[3] >= x0 && p.box[1] <= y0 + s && p.box[4] >= y0 && p.box[2] <= z0 + s && p.box[5] >= z0);
    let fill = NaN;
    if (!pr.some((p) => p.carve)) fill = 4;
    else {
      const c = rock(x0 + half, y0 + half, z0 + half, pr);
      if (Math.abs(c) > rad * 1.5 + 0.5) {
        // confirm with corners before trusting the skip
        let ok = true;
        for (let k = 0; k < 8 && ok; k++) { const v = rock(x0 + (k & 1 ? s : 0), y0 + (k & 2 ? s : 0), z0 + (k & 4 ? s : 0), pr); if (v > 0 !== c > 0 || Math.abs(v) < 0.4) ok = false; }
        if (ok) fill = c;
      }
    }
    for (let k = bz; k < ez; k++) for (let j = by; j < ey; j++) for (let i = bx; i < ex; i++) {
      const X = ox + i * vox, Y = oy + j * vox, Z = oz + k * vox;
      let v = Number.isNaN(fill) ? rock(X, Y, Z, pr) : fill;
      if (extra) v = extra(X, Y, Z, v);
      g[i + nx * (j + ny * k)] = v;
      if (v < 0) any = true;
    }
  }
  return any ? g : null;
}

/** Naive surface nets over one chunk. Cells [0, n) are owned; a one-cell skirt keeps neighbours watertight. */
export function meshChunk(ox: number, oy: number, oz: number, n: number): RawMesh | null {
  const m = n + 2, gx = ox - VOX, gy = oy - VOX, gz = oz - VOX;
  const g = sampleGrid(gx, gy, gz, m, m, m, VOX);
  if (!g) return null;
  const at = (i: number, j: number, k: number) => g[i + m * (j + m * k)];
  const vid = new Int32Array((m - 1) ** 3).fill(-1), c = m - 1;
  const pos: number[] = [], idx: number[] = [];
  for (let k = 0; k < c; k++) for (let j = 0; j < c; j++) for (let i = 0; i < c; i++) {
    let mask = 0;
    const v = [at(i, j, k), at(i + 1, j, k), at(i, j + 1, k), at(i + 1, j + 1, k), at(i, j, k + 1), at(i + 1, j, k + 1), at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1)];
    for (let q = 0; q < 8; q++) if (v[q] < 0) mask |= 1 << q;
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, cnt = 0;
    const edge = (a: number, b: number) => {
      const va = v[a], vb = v[b];
      if (va < 0 === vb < 0) return;
      const t = va / (va - vb);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t; cnt++;
    };
    edge(0, 1); edge(2, 3); edge(4, 5); edge(6, 7); edge(0, 2); edge(1, 3); edge(4, 6); edge(5, 7); edge(0, 4); edge(1, 5); edge(2, 6); edge(3, 7);
    vid[i + c * (j + c * k)] = pos.length / 3;
    pos.push(gx + (i + sx / cnt) * VOX, gy + (j + sy / cnt) * VOX, gz + (k + sz / cnt) * VOX);
  }
  const V = (i: number, j: number, k: number) => vid[i + c * (j + c * k)];
  const quad = (a: number, b: number, d: number, e: number, flip: boolean) => { if (flip) idx.push(a, d, b, b, d, e); else idx.push(a, b, d, b, e, d); };
  // each lattice edge owned by this chunk emits one quad
  for (let k = 1; k <= n; k++) for (let j = 1; j <= n; j++) for (let i = 1; i <= n; i++) {
    const s = at(i, j, k) < 0;
    if (s !== at(i + 1, j, k) < 0) quad(V(i, j - 1, k - 1), V(i, j, k - 1), V(i, j - 1, k), V(i, j, k), s);
    if (s !== at(i, j + 1, k) < 0) quad(V(i - 1, j, k - 1), V(i - 1, j, k), V(i, j, k - 1), V(i, j, k), s);
    if (s !== at(i, j, k + 1) < 0) quad(V(i - 1, j - 1, k), V(i, j - 1, k), V(i - 1, j, k), V(i, j, k), s);
  }
  if (!idx.length) return null;
  // compact
  const map = new Int32Array(pos.length / 3).fill(-1), P: number[] = [];
  for (let q = 0; q < idx.length; q++) { const o = idx[q]; if (map[o] < 0) { map[o] = P.length / 3; P.push(pos[o * 3], pos[o * 3 + 1], pos[o * 3 + 2]); } idx[q] = map[o]; }
  const cnt = P.length / 3, nrm = new Float32Array(P.length), style = new Uint8Array(cnt);
  const pr = primsIn(ox - 2, oy - 2, oz - 2, ox + n * VOX + 2, oy + n * VOX + 2, oz + n * VOX + 2), e = 0.12;
  for (let q = 0; q < cnt; q++) {
    const x = P[q * 3], y = P[q * 3 + 1], z = P[q * 3 + 2];
    const dx = rock(x + e, y, z, pr) - rock(x - e, y, z, pr), dy = rock(x, y + e, z, pr) - rock(x, y - e, z, pr), dz = rock(x, y, z + e, pr) - rock(x, y, z - e, pr);
    const l = Math.hypot(dx, dy, dz) || 1;
    nrm[q * 3] = -dx / l; nrm[q * 3 + 1] = -dy / l; nrm[q * 3 + 2] = -dz / l;
    rock(x, y, z, pr); style[q] = STYLES.indexOf(hitStyle());
  }
  return { pos: new Float32Array(P), nrm, style, idx: new Uint32Array(idx) };
}
