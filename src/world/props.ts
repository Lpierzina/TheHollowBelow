import type { V3 } from './layout.ts';

export interface BoxCollider { c: V3; h: V3; yaw: number }
export interface PropInfo { min: V3; max: V3; boxes: BoxCollider[] }
export type PropTable = Record<string, PropInfo>;

/** Placement after baking: snapped to the ground, scale folded in. */
export interface Placed {
  prop: string; p: V3; r: V3; s: V3; region: string;
  on?: string; off?: string; id?: string; solid: boolean;
}
export interface WorldBox { c: V3; h: V3; yaw: number; region: string; on?: string; off?: string; prop: string; pitch?: number; roll?: number }

/** A box of a prop that leans or lies on its side, as upright boxes: cut along its longest side so that a slanting beam stays slender. */
function leaning(b: BoxCollider, q: Placed): BoxCollider[] {
  const h = [b.h[0] * q.s[0], b.h[1] * q.s[1], b.h[2] * q.s[2]], c = [b.c[0] * q.s[0], b.c[1] * q.s[1], b.c[2] * q.s[2]], k = h.indexOf(Math.max(...h)), n = Math.max(1, Math.min(8, Math.round(h[k] / 0.3)));
  const cx = Math.cos(q.r[0]), sx = Math.sin(q.r[0]), cz = Math.cos(q.r[2]), sz = Math.sin(q.r[2]), cy = Math.cos(b.yaw), sy = Math.sin(b.yaw), out: BoxCollider[] = [];
  // the prop's own turning order: roll, then pitch; its heading is added by placedBoxes
  const turn = (x: number, y: number, z: number): V3 => { const X = x * cz - y * sz, Y = x * sz + y * cz; return [X, Y * cx - z * sx, Y * sx + z * cx]; };
  const ax = [turn(cy, 0, -sy), turn(0, 1, 0), turn(sy, 0, cy)];
  for (let i = 0; i < n; i++) {
    const at: number[] = [...turn(c[0], c[1], c[2])], e = [...h], off = h[k] * ((2 * i + 1) / n - 1); e[k] = h[k] / n; for (let j = 0; j < 3; j++) at[j] += ax[k][j] * off;
    out.push({ c: at as unknown as V3, h: [0, 1, 2].map((j) => Math.abs(ax[0][j]) * e[0] + Math.abs(ax[1][j]) * e[1] + Math.abs(ax[2][j]) * e[2]) as unknown as V3, yaw: 0 });
  }
  return out;
}
/** World-space collision boxes for a placed prop. */
export function placedBoxes(q: Placed, table: PropTable): WorldBox[] {
  const info = table[q.prop];
  if (!q.solid || !info) return [];
  const cs = Math.cos(q.r[1]), sn = Math.sin(q.r[1]), tilted = Math.abs(q.r[0]) + Math.abs(q.r[2]) > 0.02, list = tilted ? info.boxes.flatMap((b) => leaning(b, q)) : info.boxes, [kx, ky, kz] = tilted ? [1, 1, 1] : q.s;
  return list.map((b) => {
    const x = b.c[0] * kx, y = b.c[1] * ky, z = b.c[2] * kz;
    return {
      c: [q.p[0] + x * cs + z * sn, q.p[1] + y, q.p[2] - x * sn + z * cs] as V3,
      h: [b.h[0] * kx, b.h[1] * ky, b.h[2] * kz] as V3,
      yaw: q.r[1] + b.yaw, region: q.region, on: q.on, off: q.off, prop: q.prop,
    };
  });
}
