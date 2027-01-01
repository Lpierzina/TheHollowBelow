/** The rock of the first level and what lies about in it. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CALM_SPOTS } from '../../src/world/calm.ts';
import { DRESSING } from '../../src/world/dressing.ts';
import { hewn, rugged } from '../../src/world/hewn.ts';
import { rng } from '../../src/world/noise.ts';
import type { Placed, PropTable } from '../../src/world/props.ts';
import { buried, seen } from '../../tools/check/free.ts';
import { loadWorld } from '../world.ts';

const at = (f: string): never => JSON.parse(readFileSync(new URL(`../../public/assets/world/${f}`, import.meta.url), 'utf8')) as never, placed = at('placed.json') as Placed[], table = at('colliders.json') as PropTable;

describe('the rock of the first level', () => {
  it('never comes further into a room than the plain wall, up to above head height', () => {
    const r = rng(5); for (let i = 0; i < 20000; i++) { const x = -30 + r() * 105, y = -11 + r() * 12, z = -65 + r() * 78, up = r() * 1.9, plain = (r() - 0.5) * 0.9; for (const cave of [true, false]) expect(hewn(cave, x, y, z, up, plain)).toBeGreaterThanOrEqual(plain - 1e-9); }
  });
  it('has a shape of its own, but stays as it was where something hangs or somebody climbs, and beyond the first level', () => {
    const r = rng(9), d: number[] = []; for (let i = 0; i < 4000; i++) { const x = -14 + r() * 28, z = -49 + r() * 22; if (rugged(x, -2, z) > 0.99) d.push(hewn(true, x, -2, z, 4, 0)); }
    const mean = d.reduce((a, b) => a + b, 0) / d.length, dev = Math.sqrt(d.reduce((a, b) => a + (b - mean) ** 2, 0) / d.length); expect(d.length).toBeGreaterThan(800); expect(dev).toBeGreaterThan(0.25); expect(Math.max(...d)).toBeGreaterThan(0.9); expect(Math.min(...d)).toBeLessThan(-0.5);
    for (const [x, y, z] of CALM_SPOTS) expect(hewn(true, x, y, z, 1.5, 0.123)).toBe(0.123);
    for (const [x, y, z] of [[46, -17, -96], [-38, -20, -62], [-55, -30, -129], [0, 2, 24]]) expect(rugged(x, y, z)).toBe(0);
  });
  it('leaves every place on the first level within reach', async () => {
    const { nav } = await loadWorld(), home = { x: 0, y: -2, z: -2 }; for (const p of [[0, -3, -15], [0, -6, -38], [-26, -6, -33], [25, -6, -30], [-31, -6, -50], [31, -6.9, -44], [43.6, -8, -44.6], [62, -10, -48], [70, -10, -62]]) expect(nav.path('human', home, { x: p[0], y: p[1], z: p[2] }).complete, p.join(' ')).toBe(true);
  });
});

describe('what lies and hangs about', () => {
  it('is nowhere swallowed by the rock', () => { expect(buried(placed, table, 0.15).map((b) => `${b.prop} at ${b.p.join(' ')}`)).toEqual([]); });
  it('the tunnel has come down where the story says so: a heap on either side of the blockage', () => { const heaps = placed.filter((q) => q.prop === 'rubble_large' && q.region === 'collapsed'); expect(heaps.length).toBe(2); for (const q of heaps) { expect(Math.abs(q.p[1] + 7.5)).toBeLessThan(1); expect(seen(q, table)).toBeGreaterThan(0.3); } expect(heaps[0].p[0]).toBeLessThan(37.5); expect(heaps[1].p[0]).toBeGreaterThan(38.5); });
  it('the loose rock of the first level lies in the open and out of the way', async () => {
    expect(DRESSING.length).toBeGreaterThan(100); const { nav } = await loadWorld(), way = nav.path('human', { x: 0, y: -1.4, z: 11 }, { x: 62, y: -10, z: -48 }); expect(way.complete).toBe(true);
    for (const [prop, x, y, z, yaw, s, , solid] of DRESSING) { expect(seen({ prop, p: [x, y, z], r: [0, (yaw * Math.PI) / 180, 0], s: [s, s, s], region: '', solid: false }, table), `${prop} at ${x} ${y} ${z}`).toBeGreaterThan(0.4); if (solid) for (const q of way.pts) expect(Math.hypot(q.x - x, q.z - z) > 0.8 || Math.abs(q.y - y) > 2, `${prop} at ${x} ${y} ${z}`).toBe(true); }
  });
});
