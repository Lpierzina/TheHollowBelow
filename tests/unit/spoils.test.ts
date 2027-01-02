/** The weapons some of the orcs have plundered: who carries them, that they can always be reached once they fall, what they do in hand, and that a save keeps them. */
import { existsSync, readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { HEROES, HERO_IDS, type AttackDef } from '../../src/data/heroes.ts';
import { ITEMS } from '../../src/data/items.ts';
import { PIT, SPOIL_IDS, SPOILS, STORM, type SpoilId } from '../../src/data/spoils.ts';
import { hatch } from '../../src/sim/ambush.ts';
import type { Enemy } from '../../src/sim/enemy.ts';
import type { SimEvent } from '../../src/sim/events.ts';
import { emptyInput, type PlayerInput } from '../../src/sim/input.ts';
import { dist, distXZ, fromA, yawTo, type Vec3 } from '../../src/sim/math.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import { FLIGHT } from '../../src/sim/spoils.ts';
import { AMBUSHES, SPAWNS, type EnemyKind, type HeroId } from '../../src/world/entities.ts';
import { loadWorld } from '../world.ts';

let world: SimWorld, sim: Sim | null = null; beforeAll(async () => { world = await loadWorld(); }); afterEach(() => { sim?.dispose(); sim = null; });
const FIELD: Vec3 = { x: -4, y: -33, z: -152.5 }, spawn = (id: SpoilId) => SPAWNS.find((s) => s.id === SPOILS[id].by)!;
/** Late in the chapter, with every way open, and nobody else about. */
const at = (p: Vec3 = FIELD, h: HeroId = 'kael', cut: (d: Record<string, unknown>) => void = () => {}): Sim => {
  sim?.dispose(); const s = (sim = new Sim(world, h)), d = JSON.parse(readFileSync(new URL(`../fixtures/${h}.json`, import.meta.url), 'utf8')).quest_complete; d.slain = {}; cut(d); s.load(parseSave(JSON.stringify(d))); s.order = 'stay'; for (const f of s.foes) f.dispose(); s.foes.length = 0; for (const a of AMBUSHES) s.note(a.id);
  const q = world.nav.nearest('human', p, 2.5)!; s.hero.body.teleport(q.x, q.y + 0.05, q.z); s.comp.body.teleport(q.x, q.y + 0.05, q.z); for (const a of [s.hero, s.comp]) Object.assign(a.prev, a.p); return s;
};
const run = (s: Sim, sec: number, each: (e: SimEvent[]) => boolean | void = () => {}, i: () => Partial<PlayerInput> = () => ({})): void => { for (let n = 0; n < sec * 60; n++) { s.cine = null; s.dialogue = null; (s as unknown as { spawnT: number }).spawnT = 1e9; s.tick({ ...emptyInput(), ...i() }); if (each(s.drain())) return; } };
const foe = (s: Sim, kind: EnemyKind, p: Vec3, id = 'test'): Enemy => { const e = hatch({ id, kind, p: [p.x, p.y, p.z], group: 'test', yaw: 0 }, world.phys) as Enemy; s.foes.push(e); return e; };
const near = (s: Sim, dx: number, dz = 0): Vec3 => { const q = world.nav.nearest('human', { x: s.hero.p.x + dx, y: s.hero.p.y, z: s.hero.p.z + dz }, 1)!; return { x: q.x, y: q.y + 0.05, z: q.z }; };
const own = (s: Sim, ...ids: SpoilId[]): void => { for (const i of ids) s.items['spoil_' + i] = 1; s.spoils.take(ids[0]); };
/** One blow of the hero's that lands on it, whatever it is doing. */
const blow = (s: Sim, e: Enemy, k: AttackDef): number => { const was = e.hp; e.action = null; e.guarding = false; (s.combat as unknown as { apply: (...a: unknown[]) => void }).apply(s.hero, e, k, 20, null); return was - e.hp; };

describe('plundered weapons', () => {
  it('each has a carrier of its own, a name for every hero, and a model for their hands', () => {
    expect(new Set(SPOIL_IDS.map((i) => SPOILS[i].by)).size).toBe(4); for (const i of SPOIL_IDS) { expect(spawn(i).once, i).toBe(true); expect(ITEMS['spoil_' + i].effect!.damage!).toBeGreaterThan(0.05); }
    expect(new Set(HERO_IDS.flatMap((h) => SPOIL_IDS.map((i) => SPOILS[i].name[h]))).size).toBe(16); for (const h of HERO_IDS) { const f = new URL(`../../public/assets/chars/spoils_${h}.glb`, import.meta.url); expect(existsSync(f), h).toBe(true); const t = readFileSync(f).toString('latin1'); for (const i of SPOIL_IDS) expect(t, `${h} ${i}`).toContain(`${HEROES[h].weapon}_${i}`); }
  });

  it('is on the back of the one who has it, and of nobody else', () => {
    const s = at(); for (const i of SPOIL_IDS) { const e = foe(s, spawn(i).kind, near(s, -5), spawn(i).id); expect(s.spoils.carriedBy(e)).toBe(i); } expect(s.spoils.carriedBy(foe(s, 'orc', near(s, 5)))).toBeNull(); expect(s.spoils.carriedBy(foe(s, 'goblin', near(s, 4)))).toBeNull();
  });

  it.each(SPOIL_IDS)('%s falls where its carrier falls, can be walked to, and is taken with the interact button', (id) => {
    const p = fromA(spawn(id).p), s = at(p); s.god = true; const e = foe(s, spawn(id).kind, { ...p, y: p.y + 0.05 }, spawn(id).id); expect(s.spoils.owned).toEqual([]); e.hp = 0; s.slay(e); expect(s.spoils.lying).toHaveLength(1); const l = s.spoils.lying[0];
    expect(l.id).toBe(id); expect(distXZ(l.p, p)).toBeLessThan(3.2); expect(world.nav.path('human', p, l.p).complete).toBe(true); expect(s.spoils.near(s.hero)).toBeNull(); run(s, FLIGHT + 0.2);
    run(s, 8, () => s.prompt?.kind === 'spoil', () => ({ my: 0.7, camYaw: yawTo(s.hero.p, l.p) })); expect(s.prompt?.id).toBe('spoil_' + id); const was = s.bonus('damage'); let told = ''; run(s, 1 / 60, () => {}, () => ({ interact: true })); run(s, 1.2, (ev) => { for (const x of ev) if (x.t === 'toast') told = x.text; });
    expect(s.spoils.wield).toBe(id); expect(s.spoils.lying).toHaveLength(0); expect(told).toBe(SPOILS[id].name.kael); expect(s.bonus('damage') - was).toBeCloseTo(ITEMS['spoil_' + id].effect!.damage!, 5);
  });

  it('never comes to lie in the chasm, even when its carrier goes over the edge', () => {
    const p = fromA(spawn('storm').p), s = at(p), e = foe(s, 'warbraid', { ...p, y: p.y + 0.05 }, 'wb1'); e.body.teleport(p.x + 12, p.y - 30, p.z + 9); e.hp = 0; s.slay(e); expect(distXZ(s.spoils.lying[0].p, p)).toBeLessThan(2.6); expect(Math.abs(s.spoils.lying[0].p.y - p.y)).toBeLessThan(0.6);
  });

  it('can be changed for another, or for the hero\'s own, at any time; what is not owned cannot be taken up', () => {
    const s = at(); delete s.items.weapon_t2; s.charms.length = 0; delete s.items.war_belt; const d = HEROES.kael; expect(s.spoils.take('pit')).toBe(false); own(s, 'storm', 'ember'); expect(s.spoils.title()).toBe('Stormsplitter'); expect(s.bonus('damage')).toBeCloseTo(0.14); s.spoils.take('ember'); expect(s.bonus('damage')).toBeCloseTo(0.12); s.spoils.take(''); expect(s.bonus('damage')).toBe(0); expect(s.spoils.title()).toBe(d.weaponName);
    s.items.weapon_t2 = 1; expect(s.spoils.title()).toBe(d.weaponT2); s.spoils.take('ember'); expect(s.bonus('damage')).toBeCloseTo(0.47); // Hesta's work is not lost
  });

  it('red gives health back, and only for blows with the weapon itself', () => {
    const s = at(), e = foe(s, 'orc', near(s, -1.6)); own(s, 'red'); s.hero.hp = 30; const n = blow(s, e, HEROES.kael.lights[0]); expect(n).toBeGreaterThan(5); expect(s.hero.hp).toBeCloseTo(30 + n * 0.07, 1); const was = s.hero.hp; blow(s, e, HEROES.kael.signature); expect(s.hero.hp).toBe(was); s.spoils.take(''); blow(s, e, HEROES.kael.lights[0]); expect(s.hero.hp).toBe(was);
  });

  it('ember sets fire with heavy strikes, for about three seconds', () => {
    const s = at(), e = foe(s, 'orc', near(s, -6)); own(s, 'ember'); s.god = true; const c = near(s, 7, 3); s.comp.hp = 1; s.comp.mode = 'downed'; s.comp.body.teleport(c.x, c.y, c.z); blow(s, e, HEROES.kael.lights[0]); expect(s.spoils.fires.size).toBe(0); const n = blow(s, e, HEROES.kael.heavy), was = e.hp; expect(s.spoils.fires.size).toBe(1); run(s, 4); expect(s.spoils.fires.size).toBe(0); expect(was - e.hp).toBeGreaterThan(n * 0.35); expect(was - e.hp).toBeLessThan(n * 0.7);
    e.hp = 1; blow(s, e, { ...HEROES.kael.heavy }); e.hp = Math.min(e.hp, 1); if (e.alive) run(s, 3); expect(e.alive).toBe(false); // and it can die of it
  });

  it('storm leaps to others every fourth blow, through nothing solid and never into somebody who has not been found', () => {
    const s = at(); s.god = true; own(s, 'storm'); const a = foe(s, 'orc', near(s, -1.8)), b = foe(s, 'goblin', near(s, -3.6, 1.2)), c = foe(s, 'goblin', near(s, -3.4, -1.4)), far = foe(s, 'goblin', near(s, 12)), hp = [b.hp, c.hp, far.hp]; let arcs = 0;
    for (let i = 1; i <= STORM.every; i++) { expect(b.hp).toBe(hp[0]); blow(s, a, HEROES.kael.lights[0]); } for (const x of s.drain()) if (x.t === 'fx' && x.id === 'spoil_arc') arcs++; expect(arcs).toBe(2); expect(b.hp).toBeLessThan(hp[0]); expect(c.hp).toBeLessThan(hp[1]); expect(far.hp).toBe(hp[2]); expect(b.stagger).toBeGreaterThan(0);
  });

  it('pit cracks armour and staggers sooner', () => {
    const s = at(), k = HEROES.bram.lights[0], e = (): Enemy => foe(s, 'orc', near(s, -2)), x = e(), y = e(); blow(s, x, HEROES.kael.lights[0]); own(s, 'pit'); blow(s, y, HEROES.kael.lights[0]); expect(y.poise).toBeCloseTo(x.poise * PIT.poise, 3); expect(s.spoils.crack(s.hero, k)).toBeCloseTo(k.armorBreak! * 1.5 + 0.05); expect(s.spoils.crack(s.comp, k)).toBe(k.armorBreak);
  });

  it('serves Elara\'s lights as well as her staff, and the partner fights on with it while the companion is played', () => {
    const s = at(FIELD, 'elara'), e = foe(s, 'orc', near(s, -4)); own(s, 'red'); s.hero.hp = 20; blow(s, e, HEROES.elara.lights[0]); expect(HEROES.elara.lights[0].proj).toBe('bolt'); expect(s.hero.hp).toBeGreaterThan(20.5); s.switchTo('companion', true); const was = s.hero.hp; blow(s, e, HEROES.elara.lights[0]); expect(s.hero.hp).toBeGreaterThan(was);
  });

  it('a save keeps the one in hand, the others, and what still lies where it fell', () => {
    const s = at(); own(s, 'red', 'ember'); const e = foe(s, 'champion', near(s, -3), 'pc1'); e.hp = 0; s.slay(e); const l = { ...s.spoils.lying[0].p }, text = JSON.stringify(s.capture(1)); const t = (sim = new Sim(world, 'kael')); s.dispose(); t.load(parseSave(text)); expect(t.spoils.wield).toBe('red'); expect(t.spoils.owned).toEqual(['ember', 'red']); expect(t.spoils.lying.map((x) => x.id)).toEqual(['pit']); expect(dist(t.spoils.lying[0].p, l)).toBeLessThan(0.05); expect(t.spoils.near({ ...t.hero, p: l } as never)?.l.id).toBe('pit');
  });

  it('whatever was missed is on the next orc, in a wave as well, and one in every pair has something', () => {
    const s = at(FIELD, 'nyra', (d) => { delete d.wield; delete d.lying; d.slain = { or2: 5, wb1: 9, sm1: 9, pc1: 9 }; }); expect(s.spoils.lying).toEqual([]); const got: string[] = [];
    for (let i = 0; i < 4; i++) { const pair = [foe(s, 'orc', near(s, -4), 'x' + i), foe(s, 'longbow', near(s, 4), 'y' + i)]; if (i % 2) for (const f of pair) f.band = 'wave'; const on = pair.map((f) => s.spoils.carriedBy(f)); expect(on.filter(Boolean), `${i}`).toHaveLength(1); for (const f of pair) { f.hp = 0; s.slay(f); } expect(s.spoils.lying).toHaveLength(1); const id = s.spoils.lying[0].id; expect(s.spoils.owns(id)).toBe(false); got.push(id); s.spoils.pick(id); for (const f of pair) f.dispose(); s.foes.length = 0; }
    expect(got.sort()).toEqual([...SPOIL_IDS].sort());
    const bad = parseSave(JSON.stringify({ ...at().capture(1), wield: 'pit', lying: [{ id: 'red', p: [NaN, 1, 2] }, { id: 'moon', p: [1, 2, 3] }, 7] })); expect(bad.wield).toBe(''); expect(bad.lying).toEqual([]);
  });
  it('what has been left behind comes back on somebody else\'s back', () => { const s = at(); for (const i of ['red', 'storm', 'pit'] as const) s.items['spoil_' + i] = 4; const e = foe(s, 'orc', near(s, 3)); e.hp = 0; s.slay(e); expect(s.spoils.lying.map((l) => l.id)).toEqual(['ember']); expect(s.spoils.carriedBy(foe(s, 'orc', near(s, 5), 'near'))).toBeNull(); const q = world.nav.nearest('human', { x: -56, y: -30.6, z: -154 }, 3)!; s.hero.body.teleport(q.x, q.y + 0.05, q.z); const f = foe(s, 'orc', { x: q.x + 1, y: q.y + 0.05, z: q.z }, 'far'); expect(s.spoils.carriedBy(f)).toBe('ember'); expect(s.spoils.lying).toEqual([]); });
  it('the champion gives hers to nobody while she stands', () => { const s = at(); for (const i of ['ember', 'red', 'storm'] as const) s.items['spoil_' + i] = 4; expect(s.spoils.carriedBy(foe(s, 'orc', near(s, 4)))).toBeNull(); s.note('pc1'); expect(s.spoils.carriedBy(foe(s, 'orc', near(s, 6), 'late'))).toBe('pit'); });
  it('another of the same kind makes the one in hand keener, three times, and a save keeps it', () => {
    const s = at(); own(s, 'ember', 'red', 'storm', 'pit'); s.charms.length = 0; const was = s.bonus('damage'); for (let i = 1; i <= 3; i++) { s.items.spoil_ember = i; const e = foe(s, 'orc', near(s, 4), 'k' + i); s.items.spoil_red = s.items.spoil_storm = s.items.spoil_pit = 4; expect(s.spoils.carriedBy(e)).toBe('ember'); e.hp = 0; s.slay(e); s.spoils.pick('ember'); expect(s.items.spoil_ember).toBe(i + 1); }
    expect(s.bonus('damage') - was).toBeCloseTo(0.18); expect(s.spoils.title()).toContain('+3'); expect(s.spoils.carriedBy(foe(s, 'orc', near(s, 5), 'last'))).toBeNull(); expect(parseSave(JSON.stringify(s.capture(0)))!.items.spoil_ember).toBe(4);
  });
  it('is picked up by walking over it, without a button, and the player is told where it fell', () => {
    const s = at(); s.god = true; const e = foe(s, 'orc', near(s, -3.4)); e.hp = 0; s.slay(e); const l = s.spoils.lying[0]; let fell = '', got = ''; run(s, 1, (ev) => { for (const x of ev) if (x.t === 'toast') fell = x.sub ?? ''; }); expect(fell).toMatch(/Walk over it/); run(s, 6, (ev) => { for (const x of ev) if (x.t === 'toast') got = x.text; return !s.spoils.lying.length; }, () => ({ my: 0.8, camYaw: yawTo(s.hero.p, l.p) })); expect(s.spoils.lying).toHaveLength(0); expect(s.spoils.wield).toBe(l.id); expect(got).toBe(SPOILS[l.id].name.kael);
  });

  it('a defeat puts the fires out and leaves the weapon lying', () => { const s = at(); own(s, 'ember'); const e = foe(s, 'champion', near(s, -3), 'pc1'), o = foe(s, 'orc', near(s, 4)); blow(s, o, HEROES.kael.heavy); e.hp = 0; s.slay(e); s.respawn(); expect(s.spoils.fires.size).toBe(0); expect(s.spoils.lying.map((l) => l.id)).toEqual(['pit']); expect(s.spoils.wield).toBe('ember'); });
});
