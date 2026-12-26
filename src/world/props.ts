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

/** World-space collision boxes for a placed prop. */
export function placedBoxes(q: Placed, table: PropTable): WorldBox[] {
  const info = table[q.prop];
  if (!q.solid || !info) return [];
  const cs = Math.cos(q.r[1]), sn = Math.sin(q.r[1]);
  return info.boxes.map((b) => {
    const x = b.c[0] * q.s[0], y = b.c[1] * q.s[1], z = b.c[2] * q.s[2];
    return {
      c: [q.p[0] + x * cs + z * sn, q.p[1] + y, q.p[2] - x * sn + z * cs] as V3,
      h: [b.h[0] * q.s[0], b.h[1] * q.s[1], b.h[2] * q.s[2]] as V3,
      yaw: q.r[1] + b.yaw, region: q.region, on: q.on, off: q.off, prop: q.prop,
    };
  });
}
