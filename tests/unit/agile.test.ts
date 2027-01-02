/** Nyra and Elara: light on their feet, sharper after a near miss, and stronger together with Onyx and Rune. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { HEROES } from '../../src/data/heroes.ts';
import { hatch } from '../../src/sim/ambush.ts';
import type { Enemy } from '../../src/sim/enemy.ts';
import { emptyInput, type PlayerInput } from '../../src/sim/input.ts';
import type { Vec3 } from '../../src/sim/math.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import { AMBUSHES, type HeroId } from '../../src/world/entities.ts';
import { loadWorld } from '../world.ts';

let world: SimWorld, sim: Sim | null = null; beforeAll(async () => { world = await loadWorld(); }); afterEach(() => { sim?.dispose(); sim = null; });
const FIELD: Vec3 = { x: -4, y: -33, z: -152.5 }, LIGHT = ['nyra', 'elara'] as const, STEADY = ['kael', 'bram'] as const;
const run = (s: Sim, n: number, i: Partial<PlayerInput> = {}): void => { for (let k = 0; k < n; k++) { s.cine = null; s.dialogue = null; (s as unknown as { spawnT: number }).spawnT = 1e9; s.tick({ ...emptyInput(), ...i }); s.drain(); } };
/** In the middle of the workshop, one orc that only stands there. */
const at = (h: HeroId, d = 2.2): [Sim, Enemy] => {
  sim?.dispose(); const s = (sim = new Sim(world, h)); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL(`../fixtures/${h}.json`, import.meta.url), 'utf8')).quest_complete))!); s.order = 'stay'; for (const f of s.foes) f.dispose(); s.foes.length = 0; for (const a of AMBUSHES) s.note(a.id);
  const q = world.nav.nearest('human', FIELD, 2)!; s.hero.body.teleport(q.x, q.y + 0.05, q.z); s.comp.body.teleport(0, 0.1, 40); for (const a of s.party) Object.assign(a.prev, a.p); s.hero.yaw = s.hero.prevYaw = Math.PI;
  const e = hatch({ id: 'test', kind: 'orc', p: [q.x, q.y, q.z - d], group: 'test', yaw: 0 }, world.phys) as Enemy; e.update = () => {}; s.foes.push(e); run(s, 20, { camYaw: Math.PI }); s.hero.stamina = s.hero.maxStamina; return [s, e];
};
const dodging = (s: Sim): boolean => s.hero.action?.name === 'dodge';

describe('out of the way', () => {
  it.each(LIGHT)('%s breaks off a blow to get away, also in the middle of it', (h) => { for (const wait of [3, 12, 22]) { const [s] = at(h); run(s, 1, { heavy: true, camYaw: Math.PI }); run(s, wait); expect(s.hero.action?.atk, `${wait}`).toBeTruthy(); run(s, 1, { dodge: true, my: 1 }); expect(dodging(s), `${wait}`).toBe(true); } });
  it.each(STEADY)('%s has to see it through', (h) => { const [s] = at(h); run(s, 1, { heavy: true, camYaw: Math.PI }); run(s, 8); run(s, 1, { dodge: true, my: 1 }); expect(dodging(s)).toBe(false); });
  it.each(LIGHT)('%s is not held by a light knock, but by a heavy one', (h) => { const [s, e] = at(h); s.combat.hurt(s.hero, 5, e, { poise: HEROES[h].poise + 2 }); expect(s.hero.action?.name).toBe('hit'); run(s, 1, { dodge: true, my: 1 }); run(s, 9); expect(dodging(s)).toBe(true); const [t, f] = at(h); t.combat.hurt(t.hero, 5, f, { poise: 99 }); run(t, 1, { dodge: true, my: 1 }); run(t, 9); expect(dodging(t)).toBe(false); });
  it.each(LIGHT)('%s does it four times running, and nothing touches her for most of it', (h) => { const d = HEROES[h].roll; expect(d.cost * 4).toBeLessThan(HEROES[h].stamina); expect(d.iframes / d.time).toBeGreaterThan(0.75); expect(d.iframes, 'never for all of it').toBeLessThan(d.time + 0.001); });
});
describe('after a near miss', () => {
  const miss = (h: HeroId): [Sim, Enemy, number] => { const [s, e] = at(h); run(s, 1, { dodge: true, mx: 1, camYaw: Math.PI }); run(s, 4); const b = s.hero.stamina, hp = s.hero.hp; s.combat.hurt(s.hero, 30, e); expect(s.hero.hp).toBe(hp); return [s, e, s.hero.stamina - b]; };
  it.each(LIGHT)('%s has some breath back and one sharper blow, once', (h) => { const [s, e, back] = miss(h); expect(back).toBeGreaterThan(5); expect(s.hero.sharpT).toBeGreaterThan(1); s.combat.hurt(s.hero, 30, e); run(s, 46); run(s, 1, { heavy: true }); run(s, 2); expect(s.hero.action?.mult).toBeGreaterThanOrEqual(1.4); expect(s.hero.sharpT).toBeLessThanOrEqual(0); });
  it.each(STEADY)('%s has nothing of the kind', (h) => { const [s] = miss(h); expect(s.hero.sharpT).toBeLessThanOrEqual(0); });
  it('rolling about with nobody near gives nothing', () => { const [s] = at('nyra'); run(s, 1, { dodge: true, my: 1 }); run(s, 30); expect(s.hero.sharpT).toBeLessThanOrEqual(0); });
});
describe('together', () => {
  const blow = (h: HeroId, on: boolean, k: 'heavy' | 'swing' | 'signature'): number => { const [s, e] = at(h); if (on) s.comp.prowl!.ride = { foe: e, kind: 'back', t: 0, on: true, from: { ...e.p }, time: 1, beat: 9, first: 0 }; const hp = e.hp, a = s.hero.attack(HEROES[h][k]); s.combat.rend(s.hero, e, HEROES[h][k], a); return hp - e.hp; };
  it.each(LIGHT)('%s strikes a quarter harder while the partner is at it', (h) => { for (const k of ['heavy', 'swing', 'signature'] as const) expect(blow(h, true, k) / blow(h, false, k), k).toBeCloseTo(1.25, 1); });
  it('the strong ones are stronger than the quick ones, and nobody beats Bram at it', () => { for (const h of LIGHT) { const d = HEROES[h]; expect(d.heavy.dmg).toBeGreaterThan(d.lights[2].dmg * 1.9); expect(d.heavy.dmg).toBeLessThan(HEROES.bram.heavy.dmg); } });
});
