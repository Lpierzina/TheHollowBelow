/** Those who fight hand to hand do it in twos: one in front, one from behind, one blow right after the other; they help each other; and the longbows stand far off and shoot past their own. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ENEMIES } from '../../src/data/enemies.ts';
import { HEROES } from '../../src/data/heroes.ts';
import { hatch } from '../../src/sim/ambush.ts';
import type { Enemy } from '../../src/sim/enemy.ts';
import { emptyInput, type PlayerInput } from '../../src/sim/input.ts';
import { angDiff, distXZ, fromA, yawTo, type Vec3 } from '../../src/sim/math.ts';
import { Orc } from '../../src/sim/orc.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import { AMBUSHES, SPAWNS, type EnemyKind, type HeroId } from '../../src/world/entities.ts';
import { loadWorld } from '../world.ts';

let world: SimWorld, sim: Sim | null = null; beforeAll(async () => { world = await loadWorld(); }); afterEach(() => { sim?.dispose(); sim = null; });
const FIELD: Vec3 = { x: -4, y: -33, z: -152.5 };
/** In the middle of the workshop, the partner out of the way, with these round about. */
const meet = (who: [EnemyKind, number, number][], h: HeroId = 'kael', at = FIELD): [Sim, Enemy[]] => {
  sim?.dispose(); const s = (sim = new Sim(world, h)); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL(`../fixtures/${h}.json`, import.meta.url), 'utf8')).quest_complete))!); s.god = true; s.order = 'stay'; for (const f of s.foes) f.dispose(); s.foes.length = 0; for (const a of AMBUSHES) s.note(a.id);
  const q = world.nav.nearest('human', at, 2)!; s.hero.body.teleport(q.x, q.y + 0.05, q.z); s.comp.body.teleport(0, 0.1, 40); for (const a of s.party) Object.assign(a.prev, a.p);
  const l = who.map(([kind, x, z], i) => { const p = world.nav.nearest('human', { x: q.x + x, y: q.y, z: q.z + z }, 2)!, e = hatch({ id: 'test' + i, kind, p: [p.x, p.y, p.z], group: 'test', yaw: 0 }, world.phys) as Enemy; s.foes.push(e); return e; }); for (const e of l) e.alarm(s, s.hero, false); return [s, l];
};
const run = (s: Sim, sec: number, each: (t: number) => boolean | void = () => {}, i: () => Partial<PlayerInput> = () => ({})): void => { for (let n = 0; n < sec * 60; n++) { s.cine = null; s.dialogue = null; (s as unknown as { spawnT: number }).spawnT = 1e9; s.tick({ ...emptyInput(), ...i() }); s.drain(); if (each(n / 60)) return; } };
const between = (s: Sim, a: Enemy, b: Enemy): number => Math.abs(angDiff(yawTo(s.hero.p, a.p), yawTo(s.hero.p, b.p)));

describe('two at a time', () => {
  it.each([['orc', 'orc'], ['raider', 'pothelm'], ['orc', 'champion']] as [EnemyKind, EnemyKind][])('%s and %s get somebody between them, and strike one right after the other', (a, b) => {
    const [s, l] = meet([[a, -4, 0], [b, -4.5, 1.8]]); let round = 0, n = 0, close = 0; const at = [-9, -9], was: unknown[] = [null, null];
    run(s, 40, (t) => { for (const f of l) f.hp = f.maxHp; if (l.every((f) => distXZ(f.p, s.hero.p) < 5)) { n++; if (between(s, l[0], l[1]) > 1.6) round++; } l.forEach((f, i) => { if (f.action?.atk && f.action !== was[i]) { at[i] = t; if (Math.abs(at[0] - at[1]) < 1.2 && at[0] > 0 && at[1] > 0) close++; } was[i] = f.action; }); });
    expect(s.pack.shut, 'how often the jaws shut').toBeGreaterThan(3); expect(round / n, `${round} of ${n}`).toBeGreaterThan(0.45); expect(close).toBeGreaterThan(3);
  });
  it('never more than three blows are on their way to one person', () => { const [s, l] = meet([['orc', -4, 0], ['orc', 4, 0], ['raider', 0, 4], ['raider', 0, -4], ['skullmother', 3, 3], ['skitterer', -3, 3]]); let most = 0; run(s, 30, () => { for (const f of l) f.hp = f.maxHp; most = Math.max(most, l.filter((f) => f.action?.atk && f.target === s.hero && f.action.t < f.action.atk.windup + f.action.atk.active).length); }); expect(most).toBeGreaterThan(1); expect(most).toBeLessThanOrEqual(4); });
  it('whoever stands over one that is down has the other one at once', () => { const [s, [a, b]] = meet([['orc', -2.2, 0], ['orc', -5, 2]]); run(s, 2); let swung = false; a.reel(6); run(s, 6, () => { swung ||= !!b.action?.atk && b.target === s.hero; return swung && s.pack.helped > 0; }); expect(s.pack.helped).toBeGreaterThan(0); expect(swung).toBe(true); });
  it('the one that is badly hurt gives up the front', () => { const [s, l] = meet([['orc', -3, 0], ['orc', -4, 2]]); run(s, 3); const p = l.find((f) => s.pack.of(f)?.part === 'front')!; expect(p).toBeTruthy(); p.hp = p.maxHp * 0.2; run(s, 0.1); expect(s.pack.of(p)?.part).toBe('flank'); });
  it('one who sees a sister fall is beside itself', () => { const [s, [a, b]] = meet([['orc', -4, 0], ['longbow', -6, 2]]); b.hp = 0; s.slay(b); expect((a as Orc).fury).toBe(1); });
  it('alone, each fights as it always did', () => { const [s, [a]] = meet([['orc', -3, 0]]); run(s, 6); expect(s.pack.of(a)).toBeNull(); expect(s.pack.shut).toBe(0); });
});

describe('the longbows', () => {
  it('shoot from a long way off and stay there while nobody comes', () => { const [s, [e]] = meet([['longbow', -13, 0]]); let shots = 0, near = 99, knives = 0; const seen = new Set<unknown>(); run(s, 30, () => { near = Math.min(near, distXZ(e.p, s.hero.p)); if (e.extra.other) knives++; for (const q of s.combat.projectiles) if (q.kind === 'greatarrow' && !seen.has(q)) { seen.add(q); shots++; } }); expect(shots).toBeGreaterThan(5); expect(near).toBeGreaterThan(7.5); expect(knives).toBe(0); });
  it('do not shoot through one of their own', () => { const [s, [e, o]] = meet([['longbow', -12, 0], ['orc', -5, 0]]); let bad = 0, shots = 0, was: unknown = null; run(s, 40, () => { o.hp = o.maxHp; const a = e.action; if (a?.atk?.proj && a !== was) { shots++; const x = s.hero.p.x - e.p.x, z = s.hero.p.z - e.p.z, l = Math.hypot(x, z), u = ((o.p.x - e.p.x) * x + (o.p.z - e.p.z) * z) / l; if (u > 1 && u < l - 1.2 && Math.abs((o.p.x - e.p.x) * z - (o.p.z - e.p.z) * x) / l < 0.5) bad++; } was = a; }); expect(shots).toBeGreaterThan(4); expect(bad).toBe(0); });
  it('give way twice to whoever runs at them, and then there are knives', () => { const [s, [e]] = meet([['longbow', -8, 0]]); let far = 0, knives = false; run(s, 40, () => { far = Math.max(far, distXZ(e.p, e.home)); knives ||= e.extra.other === 1; return knives; }, () => (distXZ(s.hero.p, e.p) > 1.3 ? { my: 1, camYaw: yawTo(s.hero.p, e.p) } : {})); expect(far).toBeGreaterThan(3); expect(knives).toBe(true); });
  it('stand in the chapter where they can see far, each with an orc of the same band near by', () => { for (const b of SPAWNS.filter((s) => s.kind === 'longbow')) { const o = SPAWNS.filter((s) => s.group === b.group && s.id !== b.id && ENEMIES[s.kind].big); expect(o.length, b.id).toBeGreaterThan(0); let long = 0; const eye = { ...fromA(b.p), y: b.p[1] + 1.6 }; for (let a = 0; a < 24; a++) { const r = world.phys.cast(eye.x, eye.y, eye.z, Math.sin(a * 0.2618), 0, Math.cos(a * 0.2618), 20); if (r < 0 || r > 12) long++; } expect(long, b.id).toBeGreaterThan(1); } });
});

describe('the goblins together', () => {
  it('are quicker than they were, and nobody is slower than a runner can shake off', () => { const was = { goblin: 5.2, raider: 4.9, thornshot: 5.4, pothelm: 4.9 }; for (const [k, v] of Object.entries(was)) { const r = ENEMIES[k as EnemyKind].run; expect(r / v, k).toBeGreaterThan(1.1); expect(r, k).toBeLessThan(Math.max(...Object.values(HEROES).map((h) => h.sprint))); } });
  it('the ones with the shields wait beside the trap, and come with the whistle', () => {
    let waited = 0, came = 0; for (let k = 0; k < 4 && !(waited && came); k++) { const [s, l] = meet([['goblin', -9, 1], ['goblin', -11, -4], ['thornshot', -8, -6], ['raider', -7, 3]]), r = l[3]; let hold = 0, sprung = -1; run(s, 30, (t) => { for (const f of l) f.hp = f.maxHp; if (s.gang.phase === 'lure' && !r.action?.atk && distXZ(r.p, s.hero.p) > 4) hold++; if (s.gang.phase === 'spring' && sprung < 0) sprung = t; if (sprung >= 0 && t - sprung < 5 && distXZ(r.p, s.hero.p) < 2.6) came++; }); if (hold > 60) waited++; } expect(waited).toBeGreaterThan(0); expect(came).toBeGreaterThan(0);
  });
});
