/** Feet on bare rock: whoever drops beside a wall comes down, and a low step with level ground on it is walked up. */
import { expect, test } from 'vitest';
import { Body } from '../../src/sim/physics.ts';
import { REGIONS } from '../../src/world/layout.ts';
import { rng } from '../../src/world/noise.ts';
import { loadWorld } from '../world.ts';

test('nobody is left hanging on a lip of rock', async () => {
  const w = await loadWorld(), r = rng(3), b = new Body(w.phys.w, 0.34, 1.7, 0.38), held: string[] = []; w.phys.w.step(); let drops = 0;
  for (const g of REGIONS) for (let k = 0, n = 0; k < 4000 && n < 110; k++) {
    const q = w.nav.nearest('human', { x: g.box[0] + r() * (g.box[3] - g.box[0]), y: g.box[1] + r() * (g.box[4] - g.box[1]), z: g.box[2] + r() * (g.box[5] - g.box[2]) }, 2); if (!q) continue;
    // a little over the floor, straight on until something is in the way, and then down
    const a = r() * 6.283; b.teleport(q.x, q.y + 0.35, q.z); b.setSnap(false); let hit = false; for (let i = 0; i < 90 && !hit; i++) { const x = b.p.x, z = b.p.z; b.move(Math.sin(a) * 0.05, 0, Math.cos(a) * 0.05); hit = Math.hypot(b.p.x - x, b.p.z - z) < 0.02; }
    if (!hit) continue; n++; drops++; b.setSnap(true); let v = 0, still = 0; for (let t = 0; t < 120 && !b.grounded; t++) { v = Math.max(-20, v - 22 / 60); const y = b.p.y; b.move(0, v / 60, 0); if (!b.grounded && v < -1 && y - b.p.y < 0.002) still++; }
    if (still > 12) held.push(`${g.id} ${b.p.x.toFixed(1)} ${b.p.y.toFixed(1)} ${b.p.z.toFixed(1)}`);
  }
  expect(drops).toBeGreaterThan(900); expect(held.length).toBeLessThan(3); b.dispose();
}, 90_000);

test('the side of a low ramp in the rock is stepped onto, and a wall is not', async () => {
  const w = await loadWorld(), b = new Body(w.phys.w, 0.33, 0.84, 0.3); w.phys.w.step();
  const walk = (x: number, z: number, y: number, dz: number): number => { b.teleport(x, y, z); for (let i = 0; i < 40; i++) b.move(0, -0.05, 0); for (let i = 0; i < 90; i++) b.move(0, -0.02, dz); return b.p.y; };
  expect(walk(4.8, -46, -5.6, -0.04)).toBeGreaterThan(-5.99); const over = walk(1.3, -46, -5.6, -0.04); expect(over).toBeLessThan(-5.5); b.dispose();
}, 30_000);
