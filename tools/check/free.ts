import { primsIn, rock } from '../../src/world/sdf.ts';
import type { Placed, PropTable } from '../../src/world/props.ts';

const open = (x: number, y: number, z: number): boolean => rock(x, y, z, primsIn(x - 0.1, y - 0.1, z - 0.1, x + 0.1, y + 0.1, z + 0.1)) < 0;
/** The share of a piece's front and top that lies in the open. */
export function seen(q: Placed, t: PropTable): number {
  const c = t[q.prop]; if (!c) return 1; const s = q.s, [cx, cy, cz] = q.r.map(Math.cos), [sx, sy, sz] = q.r.map(Math.sin); let n = 0, all = 0;
  const look = (a: number, b: number, d: number): void => { const l = [a, b, d].map((v, m) => (c.min[m] + (c.max[m] - c.min[m]) * v) * s[m]); all++;
    const a1 = l[0] * cz - l[1] * sz, b1 = l[0] * sz + l[1] * cz, b2 = b1 * cx - l[2] * sx, d2 = b1 * sx + l[2] * cx; // roll, pitch, turn
    if (open(q.p[0] + a1 * cy + d2 * sy, q.p[1] + b2, q.p[2] - a1 * sy + d2 * cy)) n++; };
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const u = (i + 0.5) / 6, v = (j + 0.5) / 6; look(u, v, 1); look(u, 0.95, v); }
  return n / all;
}
export function buried(placed: Placed[], t: PropTable, least: number): { prop: string; p: readonly number[]; region: string; free: number }[] {
  return placed.filter((q) => q.prop !== 'rail_straight').map((q) => ({ prop: q.prop, p: q.p, region: q.region as string, free: seen(q, t) })).filter((q) => q.free < least).sort((a, b) => a.free - b.free);
}
