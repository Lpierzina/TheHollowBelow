/** In a fight, whoever is led by the game keeps out of the mill race and off the edge of the chasm, however much the enemy on the far side annoys them. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { hatch } from '../../src/sim/ambush.ts';
import type { Enemy } from '../../src/sim/enemy.ts';
import { emptyInput } from '../../src/sim/input.ts';
import type { Vec3 } from '../../src/sim/math.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import { AMBUSHES, type HeroId } from '../../src/world/entities.ts';
import { loadWorld } from '../world.ts';

let world: SimWorld, sim: Sim | null = null; beforeAll(async () => { world = await loadWorld(); }); afterEach(() => { sim?.dispose(); sim = null; });
const PLACES: [string, [Vec3, Vec3][]][] = [
  ['the mill race', [[{ x: -5, y: -26, z: -103 }, { x: -11.5, y: -26, z: -100.5 }], [{ x: -5, y: -26, z: -97 }, { x: -12.5, y: -26, z: -94 }], [{ x: -6, y: -26, z: -105 }, { x: -12, y: -26, z: -108 }]]],
  ['the edge of the chasm', [[{ x: -56, y: -30.5, z: -153 }, { x: -55, y: -30.5, z: -150.6 }], [{ x: -66, y: -30.5, z: -153 }, { x: -62, y: -30.5, z: -150.6 }], [{ x: -58, y: -30.5, z: -152 }, { x: -60, y: -30.5, z: -150.6 }]]],
];
const PAIRS = [['kael', 'comp'], ['kael', 'hero'], ['nyra', 'comp'], ['nyra', 'hero'], ['bram', 'comp'], ['bram', 'hero']] as [HeroId, 'hero' | 'comp'][];
/** Half a minute each of fighting at three spots on the very edge, by three pairs, led by the game once as hero and once as companion. Before they looked where a lunge ends it was some eighty falls at the race and five at the chasm. */
describe.each(PLACES)('fighting beside %s', (_, spots) => {
  it('hardly anyone ever falls', () => { let drops = 0; for (const [h, who] of PAIRS) {
    const s = (sim = new Sim(world, h)); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL(`../fixtures/${h}.json`, import.meta.url), 'utf8')).quest_complete))!); s.god = true; for (const a of AMBUSHES) s.note(a.id); if (who === 'hero') s.control = 'companion'; 
    for (const [at, foe] of spots) {
      for (const f of s.foes) f.dispose(); s.foes.length = 0; const me = who === 'hero' ? s.hero : s.comp, you = who === 'hero' ? s.comp : s.hero, p = world.nav.nearest('small', at, 2)!, q = world.nav.nearest('human', foe, 2)!;
      for (const a of [me, you]) { a.body.teleport(p.x + (a === you ? 0.8 : 0), p.y + 0.05, p.z + (a === you ? 0.8 : 0)); a.action = null; a.vel.x = a.vel.z = 0; Object.assign(a.prev, a.p); }
      const e = hatch({ id: 'test', kind: 'pothelm', p: [q.x, q.y, q.z], group: 'test', yaw: 0 }, world.phys) as Enemy; s.foes.push(e); e.alarm(s, me, false); e.update = () => {}; const was = s.stats.falls;
      for (let i = 0; i < 60 * 12; i++) { s.cine = null; s.dialogue = null; e.hp = e.maxHp; (s as unknown as { spawnT: number }).spawnT = 1e9; s.tick(emptyInput()); s.drain(); }
      drops += s.stats.falls - was;
    }
    s.dispose(); sim = null; }
    expect(drops).toBeLessThanOrEqual(2);
  }, 60000);
});

describe('the passage behind the return gate', () => {
  it.each(['hero', 'comp'] as const)('does not keep the %s before the gate is open', (who) => {
    const s = (sim = new Sim(world, 'kael')); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL('../fixtures/kael.json', import.meta.url), 'utf8')).gate2_open))!); const a = who === 'hero' ? s.hero : s.comp; for (let i = 0; i < 120; i++) { s.tick(emptyInput()); s.drain(); }
    s.cine = null; s.dialogue = null; a.body.teleport(58.3, -9.75, -37.7); Object.assign(a.prev, a.p); for (let i = 0; i < 90; i++) { s.cine = null; s.dialogue = null; s.tick(emptyInput()); s.drain(); } expect(world.nav.path('small', a.p, { x: 60, y: -10, z: -50 }).blocked).toBeNull(); expect(s.hero.alive).toBe(true);
  });
  it('is open ground once it is', () => {
    const s = (sim = new Sim(world, 'kael')); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL('../fixtures/kael.json', import.meta.url), 'utf8')).quest_complete))!); s.hero.body.teleport(58.3, -9.75, -37.7); s.comp.body.teleport(58.3, -9.75, -36.7); for (const a of s.party) Object.assign(a.prev, a.p); const was = { ...s.hero.p }; for (let i = 0; i < 120; i++) { s.tick(emptyInput()); s.drain(); } expect(Math.hypot(s.hero.p.x - was.x, s.hero.p.z - was.z)).toBeLessThan(0.6);
  });
});
