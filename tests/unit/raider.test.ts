/** The goblins with the shields: what strikes the shield rings, what goes round it or straight through it does not, and it does not hide behind it for ever. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ENEMIES } from '../../src/data/enemies.ts';
import { hatch } from '../../src/sim/ambush.ts';
import type { Enemy } from '../../src/sim/enemy.ts';
import type { SimEvent } from '../../src/sim/events.ts';
import { emptyInput, type PlayerInput } from '../../src/sim/input.ts';
import { distXZ, yawTo, type Vec3 } from '../../src/sim/math.ts';
import { Raider } from '../../src/sim/raider.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import type { EnemyKind, HeroId } from '../../src/world/entities.ts';
import { loadWorld } from '../world.ts';

let world: SimWorld, sim: Sim | null = null; beforeAll(async () => { world = await loadWorld(); }); afterEach(() => { sim?.dispose(); sim = null; });
const FIELD: Vec3 = { x: -4, y: -33, z: -152.5 };
/** One of a kind, awake, in front of an adventurer who cannot die of it; the partner waits out of the way. */
const duel = (kind: EnemyKind = 'raider', h: HeroId = 'kael', gap = 2): [Sim, Enemy] => {
  sim?.dispose(); const s = (sim = new Sim(world, h)); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL(`../fixtures/${h}.json`, import.meta.url), 'utf8')).quest_complete))!); s.god = true; s.order = 'stay'; for (const f of s.foes) f.dispose(); s.foes.length = 0; (s as unknown as { spawnT: number }).spawnT = 1e9;
  const q = world.nav.nearest('human', FIELD, 2)!; s.hero.body.teleport(q.x, q.y + 0.05, q.z); s.comp.body.teleport(q.x + 9, q.y + 0.05, q.z - 9); for (const a of [s.hero, s.comp]) Object.assign(a.prev, a.p); const e = hatch({ id: 'test', kind, p: [q.x - gap, q.y, q.z], group: 'test', yaw: 90 }, world.phys); s.foes.push(e); s.hero.yaw = s.hero.prevYaw = yawTo(s.hero.p, e.p); e.alarm(s, s.hero, false); return [s, e];
};
const run = (s: Sim, sec: number, each: (e: SimEvent[], t: number) => boolean | void = () => {}, i: () => Partial<PlayerInput> = () => ({})): void => { for (let n = 0; n < sec * 60; n++) { s.cine = null; s.dialogue = null; (s as unknown as { spawnT: number }).spawnT = 1e9; s.tick({ ...emptyInput(), ...i() }); if (each(s.drain(), n / 60)) return; } };
const before = (e: Enemy, d = 1.5): Vec3 => ({ x: e.p.x + Math.sin(e.yaw) * d, y: e.p.y, z: e.p.z + Math.cos(e.yaw) * d });
const covered = (s: Sim, e: Enemy): void => { run(s, 20, () => e.guarding && !e.action); expect(e.guarding).toBe(true); };

describe('a raider', () => {
  it('comes up behind its shield, and lowers it again and again', () => { const [s, e] = duel('raider', 'kael', 6); let up = 0, down = 0, n = 0; run(s, 40, () => { n++; if (e.action || distXZ(e.p, s.hero.p) > 5) return; if (e.guarding) up++; else down++; }); expect(up / n).toBeGreaterThan(0.12); expect(down / n).toBeGreaterThan(0.08); });
  it('what strikes the shield rings; from behind it meets goblin', () => {
    const [s, e] = duel(); covered(s, e); const a = e.take(s, 20, 8, 0, null, before(e)); expect(a.blocked).toBe(true); expect(a.dmg).toBeLessThan(5); expect(e.stagger).toBe(0); covered(s, e); const b = e.take(s, 20, 8, 0, null, before(e, -1.5)); expect(b.blocked).toBe(false); expect(b.dmg).toBeGreaterThan(20);
  });
  it('a heavy blow beats the shield down, and there it stands', () => { const [s, e] = duel(); covered(s, e); const r = e.take(s, 30, 30, 0.3, null, before(e)); expect(r.blocked).toBe(false); expect(r.dmg).toBeGreaterThanOrEqual(30); expect(e.stagger).toBeGreaterThan(1); expect(e.guarding).toBe(false); });
  it('whoever goes on hammering on it gets it in the face', () => { let n = 0; for (let k = 0; k < 4; k++) { const [s, e] = duel('raider', 'kael', 1.4); let t = 0; run(s, 14, () => { t++; e.hp = e.maxHp; if (t % 22 === 0 && e.guarding && !e.action) e.take(s, 8, 3, 0, s.hero, before(e)); if (e.action?.name === 'attack4') { n++; return true; } }); } expect(n).toBeGreaterThanOrEqual(3); });
  it('never strikes from behind the shield', () => { const [s, e] = duel(); run(s, 30, () => { if (e.action?.atk) expect(e.guarding).toBe(false); }); });
  it('has six ways of striking and uses them', () => { const used = new Set<string>(); for (let k = 0; k < 5 && used.size < 5; k++) { const [s, e] = duel('raider', 'kael', 2 + k); run(s, 25, () => { if (e.action?.atk) used.add(e.action.name); if (k % 2 && distXZ(e.p, s.hero.p) < 2) s.hero.push.x += 0.6; }); } expect(ENEMIES.raider.attacks).toHaveLength(6); expect(used.size).toBeGreaterThanOrEqual(5); });
  it('is a raider and not an archer', () => { const [, e] = duel(); expect(e).toBeInstanceOf(Raider); expect(e.def.name).toBe('Goblin Raider'); });
});

describe('the new moves of the others', () => {
  const force = (s: Sim, e: Enemy, anim: string): void => { e.action = null; e.stagger = 0; (e as unknown as { launch(s: Sim, k: unknown, yaw: number): void }).launch(s, e.def.attacks.find((k) => k.anim === anim), yawTo(e.p, s.hero.p)); };
  const struck = (kind: EnemyKind, anim: string, gap: number, away = false): number => { let n = 0; for (let k = 0; k < 4; k++) { const [s, e] = duel(kind, 'kael', gap); s.god = false; s.hero.hp = s.hero.maxHp; (e as unknown as { wardT: number }).wardT = 99; e.yaw = yawTo(e.p, s.hero.p); force(s, e, anim); if (away) s.hero.iframes = 9; run(s, 3.2, () => s.hero.hp < s.hero.maxHp); if (s.hero.hp < s.hero.maxHp) n++; } return n; };
  it.each([['skitterer', 'attack6', 1.4], ['skitterer', 'attack7', 3.6], ['stalker', 'attack5', 2], ['stalker', 'attack6', 2], ['crawler', 'attack4', 5], ['crawler', 'attack5', 1.9], ['orc', 'attack6', 1.6], ['orc', 'attack7', 2], ['goblin', 'attack6', 7], ['goblin', 'attack7', 7], ['raider', 'attack3', 3.6], ['raider', 'attack5', 1.5]] as const)('%s %s lands on whoever stands still, and not on whoever rolls', (kind, anim, gap) => {
    expect(struck(kind, anim, gap)).toBeGreaterThanOrEqual(3); expect(struck(kind, anim, gap, true)).toBe(0);
  });
  it('the spikes run along the floor, one after the other, and stop at a wall', () => { const [s, e] = duel('crawler', 'kael', 6); s.hero.iframes = 99; force(s, e, 'attack4'); const at: Vec3[] = [], from = { ...e.p }; run(s, 4, (ev) => { s.hero.iframes = 9; e.hold = 9; /* one row of them, not a second from somewhere else */ for (const x of ev) if (x.t === 'fx' && x.id === 'rift') at.push({ x: x.x, y: x.y, z: x.z }); }); expect(at.length).toBeGreaterThan(6); for (let i = 1; i < at.length; i++) { expect(distXZ(at[i], from)).toBeGreaterThan(distXZ(at[i - 1], from) - 0.3); expect(Math.abs(at[i].y - at[i - 1].y)).toBeLessThan(0.7); } expect(s.combat.projectiles.some((q) => q.kind === 'rift')).toBe(false); });
  it('the orc sways back or catches a blow now and then, and goes on fighting', () => { const seen = new Set<string>(); let blows = 0; for (let k = 0; k < 8 && seen.size < 2; k++) { const [s, e] = duel('orc', 'kael', 1.8); s.order = 'stay'; let t = 0; run(s, 24, () => { t++; e.hp = e.maxHp; if (e.action?.ward) seen.add(e.action.name); if (e.action?.atk && e.action.t < 1 / 30) blows++; }, () => ({ camYaw: yawTo(s.hero.p, e.p), my: distXZ(s.hero.p, e.p) > 2 ? 1 : 0, light: t % 40 === 0 })); } expect([...seen].sort()).toEqual(['catch', 'sway']); expect(blows).toBeGreaterThan(5); });
});
