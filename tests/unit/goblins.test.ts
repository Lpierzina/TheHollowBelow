/** What a goblin archer promises: it needs a clear line, it shoots, it runs, it hides, it comes back, and it can be caught. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ENEMIES } from '../../src/data/enemies.ts';
import { Archer } from '../../src/sim/archer.ts';
import { emptyInput, type PlayerInput } from '../../src/sim/input.ts';
import { distXZ, fromA, yawTo, type Vec3 } from '../../src/sim/math.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import { DOORS, INTERACTS, SPAWNS, type HeroId } from '../../src/world/entities.ts';
import { regionAt } from '../../src/world/layout.ts';
import { loadWorld } from '../world.ts';

let world: SimWorld, sim: Sim | null = null; beforeAll(async () => { world = await loadWorld(); }); afterEach(() => { sim?.dispose(); sim = null; });
const GOBLINS = SPAWNS.filter((s) => s.kind === 'goblin'), quiet = (s: Sim): void => { (s as unknown as { spawnT: number }).spawnT = 1e9; };
/** An adventurer who cannot die, alone in a finished mine, standing at `p`. */
const at = (p: Vec3, h: HeroId = 'kael'): Sim => {
  sim?.dispose(); const s = sim = new Sim(world, h); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL(`../fixtures/${h}.json`, import.meta.url), 'utf8')).quest_complete))); s.order = 'stay'; quiet(s);
  const q = world.nav.nearest('human', p, 3)!; for (const a of [s.hero, s.comp]) { a.body.teleport(q.x, q.y + 0.05, q.z); Object.assign(a.prev, a.p); a.vel.x = a.vel.y = a.vel.z = 0; } for (const f of s.foes) f.dispose(); s.foes.length = 0; return s;
};
const goblin = (s: Sim, p: Vec3, awake = true): Archer => { const q = world.nav.nearest('human', p, 3)!, e = new Archer({ id: 'test', kind: 'goblin', p: [q.x, q.y, q.z], group: 'test' }, world.phys); e.yaw = yawTo(e.p, s.hero.p); s.foes.push(e); if (awake) e.alarm(s, s.hero, false); return e; };
interface Seen { shots: number; sfx: string[] }
const run = (s: Sim, sec: number, i: Partial<PlayerInput> | (() => Partial<PlayerInput>) = {}, each?: () => boolean | void): Seen => { const o: Seen = { shots: 0, sfx: [] }; for (let n = 0; n < sec * 60; n++) { s.tick({ ...emptyInput(), ...(typeof i === 'function' ? i() : i) }); quiet(s); for (const e of s.drain()) if (e.t === 'sfx') { o.sfx.push(e.id); if (e.id === 'goblin_shoot') o.shots++; } if (each?.()) break; } return o; };
/** Whether the adventurer has any part of it in view. */
const inSight = (s: Sim, e: Archer): boolean => [0.4, 0.95].some((h) => world.phys.sees({ x: s.hero.p.x, y: s.hero.p.y + s.hero.height * 0.92, z: s.hero.p.z }, { x: e.p.x, y: e.p.y + h, z: e.p.z }));
// a spot in each place where goblins live, with one of them some way off
const PLACES: [string, Vec3, Vec3][] = [
  ['Upper Works', { x: 0, y: -6, z: -30 }, { x: -2, y: -6, z: -44 }], ['Crystal Grotto', { x: 40, y: -19, z: -90 }, { x: 50, y: -19, z: -100 }], ['Ancient Waterworks', { x: 4, y: -26, z: -104 }, { x: -7, y: -26, z: -98 }],
  ['Ancient Workshop', { x: 0, y: -33, z: -153 }, { x: -6, y: -33, z: -164 }], ['Deep Chasm', { x: -50, y: -30.6, z: -157 }, { x: -60, y: -30.6, z: -155 }],
];

describe('a goblin archer', () => {
  it.each(PLACES)('%s: shoots, runs out of sight, and comes back to shoot again', (_n, h, g) => {
    const s = at(h); s.god = true; const e = goblin(s, g); let hides = 0, hid = 0, seen = 0, was = e.tactic, far = 0; const got = run(s, 45, {}, () => {
      expect(e.p.y).toBeGreaterThan(e.home.y - 4); far = Math.max(far, distXZ(e.p, e.home)); if (e.tactic === 'hide') { if (was !== 'hide') hides++; hid++; if (inSight(s, e)) seen++; } was = e.tactic;
    });
    expect(got.shots).toBeGreaterThanOrEqual(3); expect(hides).toBeGreaterThanOrEqual(3); expect(seen / hid).toBeLessThan(0.25); expect(far).toBeLessThan(28); expect(got.sfx).toContain('goblin_windup');
  });
  it('never looses an arrow without a clear line, and always gives a second of warning', () => {
    const s = at(PLACES[3][1]); s.god = true; const e = goblin(s, PLACES[3][2]); let t = 0; run(s, 40, {}, () => { const a = e.action; if (a?.name === 'attack2' && !a.fired) { if (t === 0) expect(world.phys.sees({ x: e.p.x, y: e.p.y + e.height * 0.8, z: e.p.z }, e.target!.chest())).toBe(true); t++; } else { if (t) expect(t / 60).toBeGreaterThan(0.9); t = 0; } });
  });
  const line = (): [Sim, Archer] => { const s = at(PLACES[4][1]), e = goblin(s, PLACES[4][2]); s.hero.hp = s.hero.maxHp; s.hero.yaw = s.hero.prevYaw = yawTo(s.hero.p, e.p); return [s, e]; };
  it('hurts whoever stands still, less so behind a guard, and not at all through a roll', () => {
    let worth = 1; const loss = (i: (s: Sim, e: Archer) => Partial<PlayerInput>): number => { const [s, e] = line(), hp = s.hero.hp; run(s, 12, () => ({ camYaw: yawTo(s.hero.p, e.p), ...i(s, e) }), () => { worth = s.combat.projectiles.at(-1)?.k.dmg ?? worth; return e.tactic === 'hide' || s.hero.hp < hp - 0.01; }); return (hp - s.hero.hp) / worth; };
    // one long draw, two short ones or three at once: each arrow is worth something else, so compare with that
    const still = loss(() => ({})), full = worth; expect(still * full).toBeGreaterThan(3); expect(still * full).toBeLessThan(20); const guard = loss((s) => ({ guard: s.playSeconds >= 0 })); expect(guard).toBeLessThan(still * 0.6);
    const roll = loss((s) => ({ mx: 1, dodge: s.combat.projectiles.some((p) => !p.dead && distXZ(p.p, s.hero.p) < 4) })); expect(roll).toBe(0);
  });
  it('any blow spoils its aim', () => {
    const [s, e] = line(); run(s, 40, {}, () => e.action?.name === 'attack2' && e.action.t > 0.7); expect(e.action?.name).toBe('attack2'); const hp = e.hp, aim = e.action; s.combat.projectiles.push({ id: 9999, kind: 'arrow', p: e.chest(), prev: e.chest(), v: { x: 1, y: 0, z: 0 }, owner: s.hero, k: { anim: 'light', windup: 0, active: 0, recover: 0, dmg: 6, poise: 1, sfx: '' }, mult: 1, life: 1, g: 0, home: null, hits: new Set(), dead: 0 });
    const got = run(s, 0.6); expect(e.hp).toBeLessThan(hp); expect(got.shots).toBe(0); expect(e.action).not.toBe(aim); // it may draw again at once, but from the start
  });
  it('bolts when someone walks up to it, but can be run down and beaten', () => {
    // some see the shot through, most do not wait that long
    let fled = 0, close = 0; for (let n = 0; n < 6; n++) {
      const s = at(PLACES[3][1]); s.god = true; const e = goblin(s, { ...PLACES[3][2], x: PLACES[3][2].x + n * 0.4 }); let ran = false; const chase = (): Partial<PlayerInput> => { const d = distXZ(s.hero.p, e.p), c = world.nav.path('human', s.hero.p, e.p).pts[1] ?? e.p; return { my: d > 1.2 ? 1 : 0, sprint: true, camYaw: yawTo(s.hero.p, d > 3 ? c : e.p), light: d < 2.2 && s.playSeconds % 0.4 < 0.05 }; };
      run(s, 60, chase, () => { if (e.tactic === 'flee' && distXZ(e.p, s.hero.p) < 6) ran = true; if (distXZ(e.p, s.hero.p) < 2.4) close++; return !e.alive; }); expect(e.alive).toBe(false); if (ran) fled++;
    }
    expect(fled).toBeGreaterThanOrEqual(2); expect(close).toBeGreaterThan(0);
  });
  it('gives up and goes home when everyone has left', () => {
    const s = at(PLACES[0][1]); s.god = true; const e = goblin(s, PLACES[0][2]); run(s, 5); const q = world.nav.nearest('human', { x: 0, y: -2, z: 1 }, 3)!; for (const a of s.party) { a.body.teleport(q.x, q.y + 0.05, q.z); Object.assign(a.prev, a.p); } run(s, 40, {}, () => e.state === 'idle'); expect(e.state).toBe('idle'); expect(distXZ(e.p, e.home)).toBeLessThan(5);
  });
  it('takes turns: unless they have sprung a trap, two of them never draw on the same adventurer together', () => {
    const s = at(PLACES[3][1]); s.god = true; const a = goblin(s, PLACES[3][2]), b = goblin(s, { x: -10, y: -33, z: -159 }); let shots = 0, was = ''; const draw = (e: Archer): boolean => e.action?.name === 'attack2' && !e.action.fired; shots = run(s, 42, {}, () => { if (s.gang.phase !== 'spring' && was !== 'spring') expect(draw(a) && draw(b) && a.target === b.target && a.target === s.hero).toBe(false); if (s.gang.phase !== 'scatter') was = s.gang.phase; }).shots; expect(shots).toBeGreaterThan(4);
  });
});
describe('where goblins live', () => {
  it('there are several, spread over the mine, each on ground it can walk and leave', () => {
    expect(GOBLINS.length).toBeGreaterThanOrEqual(8); expect(new Set(GOBLINS.map((g) => regionAt(g.p[0], g.p[1] + 0.5, g.p[2]).id)).size).toBeGreaterThanOrEqual(5);
    for (const g of GOBLINS) { const p = fromA(g.p), q = world.nav.nearest('human', p, 0.6); expect(q, g.id).toBeTruthy(); expect(Math.abs(q!.y - p.y), g.id).toBeLessThan(0.6); for (const d of DOORS) expect(distXZ(p, fromA(d.p)) > 4 || Math.abs(d.p[1] - p.y) > 3, `${g.id} ${d.id}`).toBe(true); for (const i of INTERACTS) expect(distXZ(p, fromA(i.p)) > 2 || Math.abs(i.p[1] - p.y) > 3, `${g.id} ${i.id}`).toBe(true); }
  });
  it('each finds cover from someone who walks in on it', () => { for (const g of GOBLINS) { let ok = 0, n = 0; for (let k = 0; k < 8; k++) { const a = k * 0.785, q = world.nav.nearest('human', { x: g.p[0] + Math.sin(a) * 8, y: g.p[1], z: g.p[2] + Math.cos(a) * 8 }, 1); if (!q || distXZ(q, fromA(g.p)) < 6) continue; const s = at(q), e = goblin(s, fromA(g.p)); if (!world.phys.sees(s.hero.chest(), e.chest())) continue; for (let r = 0; r < 10; r++) { n++; if (e.cover(s, s.hero)) ok++; } } expect(ok, `${g.id} ${ok}/${n}`).toBeGreaterThanOrEqual(Math.ceil(n * 0.6)); } });
  it('has a name, a weakness and arrows that do not kill in a few hits', () => { const d = ENEMIES.goblin; expect(d.weak.length).toBeGreaterThan(30); expect(d.attacks[1].proj).toBe('arrow'); expect(d.attacks[1].dmg).toBeLessThan(85 / 5); });
});
