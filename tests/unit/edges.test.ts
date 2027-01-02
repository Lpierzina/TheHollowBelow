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
  const inside = { x: 58.3, y: -9.75, z: -37.7 }, camp = { x: 60, y: -10, z: -50 }, load = (at: string): Sim => { const s = (sim = new Sim(world, 'kael')); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL('../fixtures/kael.json', import.meta.url), 'utf8'))[at]))!); for (let i = 0; i < 60; i++) { s.cine = null; s.dialogue = null; s.tick(emptyInput()); s.drain(); } return s; };
  it('is left again the way one came, by either of them, as long as the gate is shut', () => { const s = load('gate2_open'); for (const k of ['human', 'small'] as const) for (const [a, b] of [[inside, camp], [camp, inside]] as const) { const r = s.nav.path(k, a, b); expect(r.complete && !r.blocked, k).toBe(true); expect(r.pts.length).toBeGreaterThan(20); } });
  it('before the way to the camp is open there is none, and nobody is carried through the gate', () => { const s = load('gate1_open'); expect(s.nav.path('human', inside, camp).blocked).toBeTruthy(); for (const a of s.party) { a.body.teleport(inside.x, inside.y, inside.z + (a === s.comp ? 1 : 0)); Object.assign(a.prev, a.p); } for (let i = 0; i < 300; i++) { s.cine = null; s.dialogue = null; s.tick(emptyInput()); s.drain(); } expect(Math.hypot(s.hero.p.x - inside.x, s.hero.p.z - inside.z)).toBeLessThan(0.8); });
  it('is the short way once it is open', () => { const r = load('quest_complete').nav.path('human', inside, camp); expect(r.blocked).toBeNull(); expect(r.pts.length).toBeLessThan(12); });
});

describe('left behind in a fight', () => {
  it.each(['elara', 'kael', 'bram'] as HeroId[])('%s: the companion breaks off and comes after', (h) => {
    const s = (sim = new Sim(world, h)); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL(`../fixtures/${h}.json`, import.meta.url), 'utf8')).quest_complete))!); s.god = true; for (const a of AMBUSHES) s.note(a.id); for (const f of s.foes) f.dispose(); s.foes.length = 0;
    const put = (a: typeof s.hero | typeof s.comp, x: number, z: number): void => { const q = world.nav.nearest('human', { x, y: -6, z }, 3)!; a.body.teleport(q.x, q.y + 0.1, q.z); Object.assign(a.prev, a.p); }; put(s.hero, 22, -44); put(s.comp, -18, -36);
    for (let k = 0; k < 2; k++) { const q = world.nav.nearest('human', { x: -20 - k * 2, y: -6, z: -37 }, 3)!, e = hatch({ id: 't' + k, kind: 'orc', p: [q.x, q.y, q.z], group: 't', yaw: 0 }, world.phys) as Enemy; s.foes.push(e); e.alarm(s, s.comp, false); }
    let near = false; for (let i = 0; i < 60 * 20 && !near; i++) { s.cine = null; s.dialogue = null; (s as unknown as { spawnT: number }).spawnT = 1e9; for (const f of s.foes) (f as Enemy).hp = (f as Enemy).maxHp; s.tick(emptyInput()); s.drain(); near = Math.hypot(s.comp.p.x - s.hero.p.x, s.comp.p.z - s.hero.p.z) < 13; } expect(near).toBe(true);
  });
  it('gets out of a corner no path leads to', () => {
    const s = (sim = new Sim(world, 'elara')); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL('../fixtures/elara.json', import.meta.url), 'utf8')).quest_complete))!); s.god = true; for (const a of AMBUSHES) s.note(a.id); for (const f of s.foes) f.dispose(); s.foes.length = 0; s.control = 'companion';
    s.hero.body.teleport(-13.5, -32.9, -166.4); s.comp.body.teleport(-4, -32.7, -163); for (const a of s.party) Object.assign(a.prev, a.p); let ok = false; for (let i = 0; i < 60 * 12 && !ok; i++) { s.cine = null; s.dialogue = null; (s as unknown as { spawnT: number }).spawnT = 1e9; s.tick(emptyInput()); s.drain(); ok = i > 60 && Math.hypot(s.hero.p.x - s.comp.p.x, s.hero.p.z - s.comp.p.z) < 5; } expect(ok).toBe(true);
  });
});
