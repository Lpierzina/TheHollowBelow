/** A closed door is closed: nobody, on two legs or four, finds a way past it on foot. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SimWorld } from '../../src/sim/sim.ts';
import { DOORS } from '../../src/world/entities.ts';
import { loadWorld } from '../world.ts';

let w: SimWorld; beforeAll(async () => { w = await loadWorld(); });
const STEP = 0.2, SPAN = 9, TURN = Array.from({ length: 12 }, (_, i) => [Math.sin(i * Math.PI / 6), Math.cos(i * Math.PI / 6)]);
/** Floods the floor in front of a door and says where that leads to behind it, if anywhere. */
function wayRound(d: (typeof DOORS)[number], r: number): string | null {
  const a = d.yaw * Math.PI / 180, nx = Math.sin(a), nz = Math.cos(a), [px, py, pz] = d.p, free = (x: number, y: number, z: number): boolean => [0.5, 1.1].every((h) => TURN.every(([s, c]) => w.phys.cast(x, y + h, z, s, 0, c, r) < 0));
  for (const off of [1.2, 1.7, 2.3]) {
    const sx = px + nx * off, sz = pz + nz * off, g0 = w.phys.ground(sx, py + 0.4, sz, 0.6, 2); if (!Number.isFinite(g0) || !free(sx, g0, sz)) continue;
    const seen = new Set(['0,0']), q: [number, number, number][] = [[0, 0, g0]];
    for (let n = 0; n < q.length; n++) for (const [i, k] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ii = q[n][0] + i, kk = q[n][1] + k, id = `${ii},${kk}`; if (seen.has(id)) continue; seen.add(id);
      const x = sx + ii * STEP, z = sz + kk * STEP, dx = x - px, dz = z - pz; if (Math.hypot(dx, dz) > SPAN) continue; const y = w.phys.ground(x, q[n][2], z, 0.5, 0.6); if (!Number.isFinite(y) || !free(x, y, z)) continue;
      const f = dx * nx + dz * nz; if (f < -0.9 && f > -3 && Math.abs(dx * nz - dz * nx) < d.half[0]) return `${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`; q.push([ii, kk, y]);
    }
    expect(q.length, 'floor in front of it').toBeGreaterThan(60); return null;
  }
  throw new Error('no room in front of it');
}
describe('closed doors', () => {
  it.each(DOORS.filter((d) => !d.bridge).map((d) => [d.id, d] as const))('%s: no way round it', (_id, d) => { expect(wayRound(d, 0.33), 'a person gets to').toBeNull(); expect(wayRound(d, 0.24), 'an animal gets to').toBeNull(); });
  it.each(DOORS.filter((d) => !d.bridge).map((d) => [d.id, d] as const))('%s: a way through once it is open', (_id, d) => { w.phys.setBlocked(d.id, false); w.phys.step(); try { expect(wayRound(d, 0.33)).not.toBeNull(); } finally { w.phys.setBlocked(d.id, true); w.phys.step(); } });
});
