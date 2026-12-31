import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DRIPS, landed, RING } from '../../src/world/drips.ts';
import { WATERS } from '../../src/world/layout.ts';
import { TURN, WHEEL } from '../../src/world/mill.ts';
import { emptyInput } from '../../src/sim/input.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim } from '../../src/sim/sim.ts';
import { rock } from '../../src/world/sdf.ts';
import { STONES } from '../../src/world/waterSpots.ts';
import { loadWorld } from '../world.ts';

describe('the great wheel', () => {
  it('turns with the race: paddles under water move the way the water runs', () => {
    const race = WATERS.find((w) => w.id === 'channel')!, runs = Math.sign(race.p[1][2] - race.p[0][2]), turn = TURN * 0.01, z = -WHEEL.r * Math.sin(turn); // a paddle hanging straight down, turned a little about x
    expect(Math.sign(z)).toBe(runs); expect(WHEEL.flow).toBe(runs);
  });
  it('stands in the water with its paddles, not with its axle', () => { expect(WHEEL.level).toBeLessThan(-0.5); expect(-WHEEL.level).toBeLessThan(WHEEL.r - 0.5); });
  it('lets the race break on both of its piers', () => { expect(STONES.channel).toHaveLength(2); for (const s of STONES.channel) expect(Math.abs(s[1] - WHEEL.z)).toBeLessThan(0.1); });
});

describe('drips', () => {
  it('fall free from the roof to water or stone', () => {
    expect(DRIPS.length).toBeGreaterThan(60);
    for (const d of DRIPS) {
      const at = `${d.region} ${d.x} ${d.z}`; for (let y = d.floor + 0.15; y < d.top - 0.15; y += 0.1) expect(rock(d.x, y, d.z), at).toBeLessThan(0);
      if (d.wet) { const levels = WATERS.filter((w) => w.region === d.region).flatMap((w) => w.p.map((p) => p[1])); expect(Math.min(...levels.map((y) => Math.abs(y - d.floor))), at).toBeLessThan(0.05); } else expect(rock(d.x, d.floor - 0.12, d.z), at).toBeGreaterThan(-0.02);
      expect(d.every - d.fall, `${at} has time to gather`).toBeGreaterThan(1);
    }
  });
  it('are heard once for every drop, at the moment it is seen to land', () => {
    for (const d of DRIPS.slice(0, 12)) { let last = landed(d, 100), n = 0; for (let t = 100; t < 160; t += 1 / 60) { const k = landed(d, t); if (k === last) continue; expect(k).toBe(last + 1); last = k; n++; const s = ((t % 1000) + d.off * d.every + RING) % d.every; expect(s).toBeLessThan(0.02); } expect(Math.abs(n - 60 / d.every)).toBeLessThanOrEqual(1); }
  });
});

describe('wading', () => {
  it('throws its spray up from the surface of the stream, not from the bed', async () => {
    const s = new Sim(await loadWorld(), 'kael'); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync('tests/fixtures/kael.json', 'utf8')).seen_water))!); s.god = true; s.order = 'stay'; s.foes.forEach((f) => f.dispose()); s.foes = [];
    const h = s.hero, level = -19.2, spray: number[] = []; h.body.teleport(41.4, -19.1, -100.7); Object.assign(h.prev, h.p); let deepest = 0;
    for (let i = 0; i < 180; i++) { const q = emptyInput(); q.camYaw = Math.atan2(-7, -4); q.my = i > 40 ? 1 : 0; s.tick(q); deepest = Math.max(deepest, level - h.p.y); for (const e of s.drain()) if (e.t === 'fx' && e.id === 'splash') spray.push(e.y); }
    expect(deepest, 'the bed lies under the water').toBeGreaterThan(0.2); expect(spray.length).toBeGreaterThan(1); for (const y of spray) expect(Math.abs(y - level)).toBeLessThan(0.12);
  });
});
