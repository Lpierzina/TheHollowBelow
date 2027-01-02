/** The first ones in a big room are not all there are: more come when most of them are down, once, from above or out of the dark, and a third time deeper in. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ENEMIES } from '../../src/data/enemies.ts';
import { GAP, WARN } from '../../src/sim/ambush.ts';
import { Enemy } from '../../src/sim/enemy.ts';
import type { SimEvent } from '../../src/sim/events.ts';
import { emptyInput } from '../../src/sim/input.ts';
import { distXZ, fromA, type Vec3 } from '../../src/sim/math.ts';
import { parseSave, type SaveData } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import { AMBUSHES, SPAWNS, type AmbushDef, type HeroId } from '../../src/world/entities.ts';
import { regionAt } from '../../src/world/layout.ts';
import { loadWorld } from '../world.ts';

let world: SimWorld, sim: Sim | null = null; beforeAll(async () => { world = await loadWorld(); }); afterEach(() => { sim?.dispose(); sim = null; });
const AT: Record<string, Vec3> = { amb_upper: { x: 8, y: -6, z: -36 }, amb_grotto: { x: 48, y: -19, z: -94 }, amb_water: { x: -4, y: -26, z: -104 }, amb_chasm: { x: -56, y: -30.6, z: -154 }, amb_work: { x: -4, y: -33, z: -152.5 }, amb_machine: { x: -4, y: -33, z: -152.5 } };
const KEEP = AMBUSHES.filter((a) => a.fell);
/** In the middle of a room, with nobody in it but what comes. */
const room = (d: AmbushDef, h: HeroId = 'kael', save = 'warden_gate'): Sim => {
  sim?.dispose(); const s = (sim = new Sim(world, h)); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL(`../fixtures/${h}.json`, import.meta.url), 'utf8')).warden_gate))!); if (save !== 'warden_gate') s.flags.delete('warden_gate'); else if (d.id !== 'amb_machine') s.note('amb_machine'); s.god = true; for (const f of s.foes) f.dispose(); s.foes.length = 0; const q = world.nav.nearest('human', AT[d.id], 3)!; for (const [a, x] of [[s.hero, 0], [s.comp, 0.9]] as const) { a.body.teleport(q.x + x, q.y + 0.05, q.z); Object.assign(a.prev, a.p); } return s;
};
const fell = (s: Sim, d: AmbushDef, n = d.fell): void => { for (const q of SPAWNS.filter((x) => d.groups.includes(x.group)).slice(0, n)) s.note(q.id); };
const run = (s: Sim, sec: number, each: (e: SimEvent[], t: number) => boolean | void = () => {}): void => { for (let n = 0; n < sec * 60; n++) { s.cine = null; s.dialogue = null; (s as unknown as { spawnT: number }).spawnT = 1e9; s.tick(emptyInput()); if (each(s.drain(), n / 60)) return; } };
const mob = (s: Sim): Enemy[] => s.foes.filter((f): f is Enemy => f instanceof Enemy && f.band === 'wave');

describe('the big rooms', () => {
  it('hold at least half as many again as they did, goblins and orcs above all', () => { const late = /^(ra\d+|uw[67]|gr6|ww4|ch[56]|wk4|wb1|sm1|pc1|go(1[6-9]|2\d)|or[3-6]|lb\d)$/; const gob = SPAWNS.filter((s) => ['goblin', 'thornshot', 'raider', 'pothelm'].includes(s.kind)); expect(gob.length).toBe(41); /* 27 before */ expect(SPAWNS.filter((s) => s.kind === 'longbow').length).toBe(4); for (const id of ['upper_works', 'grotto', 'waterworks', 'lift', 'chasm', 'workshop']) { const all = SPAWNS.filter((s) => regionAt(s.p[0], s.p[1] + 0.5, s.p[2]).id === id), n = all.filter((s) => !late.test(s.id)).length; expect(all.length / n, id).toBeGreaterThanOrEqual(1.5); } });
  it('everybody stands on the floor, apart from the others and with a way home', () => { for (const s of SPAWNS) { const q = world.nav.nearest('human', fromA(s.p), 0.8) ?? world.nav.nearest('small', fromA(s.p), 0.8); expect(q, s.id).toBeTruthy(); expect(Math.abs(q!.y - s.p[1]), s.id).toBeLessThan(0.7); for (const o of SPAWNS) if (o !== s) expect(Math.hypot(o.p[0] - s.p[0], o.p[1] - s.p[1], o.p[2] - s.p[2]), `${s.id} ${o.id}`).toBeGreaterThan(1.2); } });
  it('all of them have a second wave, and in every second wave come two orcs or more', () => { for (const d of AMBUSHES) { expect(d.waves.length, d.id).toBeGreaterThan(1); expect(d.waves.reduce((n, w) => n + w.who.length, 0), d.id).toBeGreaterThanOrEqual(9); if (d.id !== 'amb_upper') expect(d.waves[1].who.filter((k) => ENEMIES[k].big).length, d.id).toBeGreaterThanOrEqual(2); } });
  it('near the end there are three waves', () => { const third = AMBUSHES.filter((a) => a.waves.length > 2).map((a) => a.id); expect(third).toContain('amb_chasm'); expect(AMBUSHES.find((a) => a.id === 'amb_machine')!.box).toEqual(AMBUSHES.find((a) => a.id === 'amb_work')!.box); });
});

describe('an ambush', () => {
  it.each(KEEP.map((a) => a.id))('%s: a warning first, then all of them, on free floor and not on top of anybody', (id) => {
    const d = AMBUSHES.find((a) => a.id === id)!; for (const h of ['kael', 'nyra'] as const) {
      const s = room(d, h); fell(s, d); let warned = -1, first = -1, bark = 0; const seen = new Map<Enemy, Vec3>(); run(s, 16, (e, t) => {
        for (const x of e) { if (x.t === 'bark') bark++; if (x.t === 'sfx' && (x.id === 'swarm_stir' || x.id === 'goblin_signal') && warned < 0) warned = t; } if (s.ambush.wave > 0) return true; for (const f of mob(s)) { if (first < 0) first = t; f.hp = f.maxHp; if (!f.arriving && !seen.has(f)) { seen.set(f, { ...f.p }); expect(distXZ(f.p, s.hero.p), f.kind).toBeGreaterThan(0.7); expect(world.nav.nearest('human', f.p, 1.2), f.kind).toBeTruthy(); } }
      }); expect(warned).toBeGreaterThan(0.5); expect(first - warned).toBeGreaterThan(WARN - 0.1); expect(first - warned).toBeLessThan(WARN + GAP + 0.2); expect(bark).toBeGreaterThan(0); expect([...seen.keys()].map((f) => f.kind).sort(), id).toEqual([...d.waves[0].who].sort()); for (const f of seen.keys()) { if (f.alive) expect(f.engaged, f.kind).toBe(true); expect(f.maxHp).toBeLessThan(f.def.hp); }
    }
  }, 60000);
  it('not before most of the others are down, and not in an empty room', () => { const d = AMBUSHES[1], s = room(d); run(s, 5); expect(mob(s)).toHaveLength(0); fell(s, d, d.fell - 1); run(s, 6); expect(mob(s)).toHaveLength(0); });
  it('the third wave follows the second, and then there is something for it, once', () => {
    const d = AMBUSHES.find((a) => a.id === 'amb_chasm')!, s = room(d); fell(s, d); const all: Set<number>[] = []; let toast = 0, d0 = 0, quiet = 0; s.items.draught = 0; run(s, 80, (e) => { for (const x of e) if (x.t === 'toast' && x.text === 'Ambush beaten') { toast++; d0 = s.items.draught; } const w = s.ambush.wave, m = mob(s); if (s.ambush.on) { all[w] ??= new Set(); for (const f of m) if (!all.slice(0, w).some((o) => o.has(f.uid))) all[w].add(f.uid); if (all[w].size >= d.waves[w].who.length && m.every((f) => !f.arriving)) for (const f of m) if (f.alive) { f.hp = 0; s.slay(f); } } if (!s.ambush.on && toast) return ++quiet > 400; }); const sizes = all.map((o) => o.size);
    expect(sizes).toEqual(d.waves.map((w) => w.who.length)); expect(toast).toBe(1); expect(d0).toBeGreaterThanOrEqual(1); expect(mob(s).filter((f) => f.alive)).toHaveLength(0);
  });
  it('gives somebody who is badly hurt a moment to see to it, and no longer', () => { const d = AMBUSHES[1]; const first = (hp: number): number => { const s = room(d); fell(s, d); let at = -1; run(s, 20, (_, t) => { s.hero.hp = s.hero.maxHp * hp; if (mob(s).length) { at = t; return true; } }); return at; }; const well = first(1), hurt = first(0.3); expect(well).toBeGreaterThan(0); expect(hurt - well).toBeGreaterThan(5); expect(hurt).toBeLessThan(18); });
  it('does not follow anybody into the next room', () => { const d = AMBUSHES.find((a) => a.id === 'amb_chasm')!, s = room(d); fell(s, d); run(s, 1.2); expect(s.ambush.on).toBe(d); const q = world.nav.nearest('human', AT.amb_work, 3)!; for (const a of [s.hero, s.comp]) { a.body.teleport(q.x, q.y + 0.05, q.z); Object.assign(a.prev, a.p); } run(s, 27); expect(mob(s)).toHaveLength(0); expect(s.ambush.on).toBeNull(); });
  it('is written down, and does not come again out of a save', () => { const d = AMBUSHES[1], s = room(d); fell(s, d); run(s, 8); expect(mob(s).length).toBeGreaterThan(0); const q = parseSave(JSON.stringify(s.capture(0)))! as SaveData; expect(q.slain[d.id]).toBeDefined(); });
  it('the old machine brings a third one into the workshop, with an orc', () => { const d = AMBUSHES.find((a) => a.id === 'amb_machine')!, s = room(d); run(s, 12); expect(mob(s).map((f) => f.kind).sort()).toEqual(['orc', 'pothelm', 'raider', 'warbraid']); const t = room(d, 'kael', 'before'); run(t, 6); expect(mob(t)).toHaveLength(0); });
  it('they do not all strike at once', () => { const d = AMBUSHES.find((a) => a.id === 'amb_grotto')!, s = room(d); s.order = 'stay'; fell(s, d); let most = 0, blows = 0; const was = new Map<Enemy, unknown>(); run(s, 30, () => { let n = 0; for (const f of mob(s)) { f.hp = f.maxHp; const a = f.action, k = a?.atk; if (k && a!.t < k.windup + k.active && f.target === s.hero) n++; if (k && was.get(f) !== a) blows++; was.set(f, a); } most = Math.max(most, n); }); expect(blows).toBeGreaterThan(8); expect(most).toBeLessThanOrEqual(3); });
});
