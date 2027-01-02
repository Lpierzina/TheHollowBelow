/** What the two orcs at the vault gate promise: they stand guard, they are slow, they hit terribly hard, and what they guard is worth it. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ENEMIES } from '../../src/data/enemies.ts';
import { HEROES } from '../../src/data/heroes.ts';
import { RECIPES } from '../../src/data/items.ts';
import { emptyInput, type PlayerInput } from '../../src/sim/input.ts';
import { angDiff, distXZ, fromA, yawTo, type Vec3 } from '../../src/sim/math.ts';
import { Orc } from '../../src/sim/orc.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import { INTERACTS, SPAWNS, type HeroId } from '../../src/world/entities.ts';
import { regionAt } from '../../src/world/layout.ts';
import { loadWorld } from '../world.ts';

let world: SimWorld, sim: Sim | null = null; beforeAll(async () => { world = await loadWorld(); }); afterEach(() => { sim?.dispose(); sim = null; });
const ROAD: Vec3 = { x: -40, y: -28, z: -76 };
const GUARDS = SPAWNS.filter((s) => s.group === 'vault'), HALL: Vec3 = { x: -60.5, y: -28.5, z: -79.5 }, GATE: Vec3 = { x: -67, y: -28.5, z: -79.5 }, IN: Vec3 = { x: -74.6, y: -28.5, z: -79.5 };
const place = (s: Sim, p: Vec3): void => { const q = world.nav.nearest('human', p, 3)!; for (const [a, o] of [[s.hero, 0], [s.comp, 0.9]] as const) { a.body.teleport(q.x, q.y + 0.05, q.z + o); Object.assign(a.prev, a.p); a.vel.x = a.vel.y = a.vel.z = 0; } };
/** Someone who has just started the lift, standing at `p`, with the partner told to wait. */
const at = (p: Vec3, h: HeroId = 'kael'): Sim => { sim?.dispose(); const s = sim = new Sim(world, h); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL(`../fixtures/${h}.json`, import.meta.url), 'utf8')).lift_on))); s.order = 'stay'; place(s, p); return s; };
const orcs = (s: Sim): Orc[] => s.foes.filter((f): f is Orc => f instanceof Orc && (f.spawn.group === 'vault' || f.spawn.group === 'test'));
/** Comes in from the road, as everyone must, so that both guards are at their post; then steps to `p`. */
const meet = (s: Sim, p: Vec3): Orc[] => { place(s, ROAD); run(s, 4, {}, () => orcs(s).length === 2); const o = orcs(s); expect(o).toHaveLength(2); place(s, p); return o; };
const run = (s: Sim, sec: number, i: Partial<PlayerInput> | (() => Partial<PlayerInput>) = {}, each?: () => boolean | void): string[] => { const o: string[] = []; for (let n = 0; n < sec * 60; n++) { s.tick({ ...emptyInput(), ...(typeof i === 'function' ? i() : i) }); for (const e of s.drain()) if (e.t === 'sfx') o.push(e.id); if (each?.()) break; } return o; };
/** One guard, awake, a few steps in front of the adventurer; the other is out of the way and so is the partner. */
const duel = (h: HeroId = 'kael', gap = 2.6): [Sim, Orc] => {
  const s = at(HALL, h); (s as unknown as { spawnT: number }).spawnT = 1e9; for (const f of s.foes) f.dispose(); s.foes.length = 0; s.comp.body.teleport(-52, -28.4, -80.5); Object.assign(s.comp.prev, s.comp.p);
  const e = new Orc({ id: 'test', kind: 'orc', p: [s.hero.p.x - gap, s.hero.p.y, s.hero.p.z], yaw: 90, group: 'test' }, world.phys); s.foes.push(e); s.hero.yaw = s.hero.prevYaw = yawTo(s.hero.p, e.p); s.hero.hp = s.hero.maxHp; e.alarm(s, s.hero, false); return [s, e];
};
const hit = (s: Sim, e: Orc, from: Vec3): { dmg: number; crit: boolean; blocked: boolean } => e.take(s, 20, 4, 0, null, from);
const fell = (s: Sim, e: Orc): void => { e.hp = 0; s.slay(e); };
/** Presses the interact button once the named prompt is up, and waits for it to be done. */
const use = (s: Sim, id: string, sec = 3): void => { run(s, 4, {}, () => s.prompt?.id === id); expect(s.prompt?.id).toBe(id); run(s, 1 / 60, { interact: true }); run(s, sec); };

describe('the orc guards', () => {
  it('stand either side of the gate, facing whoever comes, and do not wander off', () => {
    const s = at({ x: -40, y: -28, z: -76 }); s.god = true; run(s, 2); expect(orcs(s)).toHaveLength(2); const [a, b] = orcs(s); let far = 0, turned = 0;
    run(s, 40, {}, () => { for (const e of [a, b]) { far = Math.max(far, distXZ(e.p, e.home)); turned = Math.max(turned, Math.abs(angDiff(e.yaw, Math.PI / 2))); expect(e.state).toBe('idle'); } }); expect(far).toBeLessThan(0.5); expect(turned).toBeLessThan(0.1); expect(Math.sign(a.p.z - GATE.z)).toBe(-Math.sign(b.p.z - GATE.z));
    for (const g of GUARDS) { expect(world.nav.nearest('human', fromA(g.p), 0.6), g.id).toBeTruthy(); expect(regionAt(...g.p).id).toBe('lift'); }
  });
  it('leave travellers on the road to the chasm alone', () => {
    const s = at({ x: -38.6, y: -28, z: -75 }); s.god = true; s.order = 'follow'; const way = world.nav.path('human', s.hero.p, { x: -52, y: -29, z: -101 }); expect(way.complete).toBe(true); let k = 1, seen = false;
    run(s, 30, () => { const c = way.pts[Math.min(k, way.pts.length - 1)]; if (distXZ(s.hero.p, c) < 0.8 && k < way.pts.length) k++; return { my: 1, camYaw: yawTo(s.hero.p, c), light: s.playSeconds % 1 < 0.02 }; }, () => { seen ||= orcs(s).some((e) => e.engaged); return s.hero.p.z < -100; }); expect(s.hero.p.z).toBeLessThan(-100); expect(seen).toBe(false);
  });
  it('are slow: anyone can run away from them, even beside themselves with rage, and every heavy blow is announced well ahead', () => {
    const d = ENEMIES.orc; for (const h of Object.values(HEROES)) { expect(d.run).toBeLessThan(h.run * 0.9); expect(d.run * 1.25).toBeLessThan(h.sprint * 0.75); }; expect(d.attacks.filter((k) => k.dmg > 30).every((k) => k.windup >= 0.83)).toBe(true);
    const [s, e] = duel('kael', 6); s.god = true; let top = 0; const heard = run(s, 25, {}, () => { const a = e.action, k = a?.atk; if (!k || a!.t < k.windup || a!.t > k.windup + k.active + 0.2) top = Math.max(top, e.speed); }); expect(top).toBeLessThan(4.2); for (const k of d.attacks) expect((k.lunge ?? 0) * k.active).toBeLessThan(2.5); expect(heard).toContain('orc_windup'); expect(heard.some((x) => x === 'orc_chop' || x === 'orc_sweep')).toBe(true);
  });
  it.each(['kael', 'nyra', 'bram', 'elara'] as HeroId[])('hit %s for a third of their health or more', (h) => {
    let worst = 0; for (let n = 0; n < 10 && worst < 0.33; n++) { const [s, e] = duel(h, 2.4); let hp = s.hero.hp; run(s, 14, {}, () => { if (s.hero.hp < hp - 0.5) { if (e.action?.name !== 'special') worst = Math.max(worst, (hp - s.hero.hp) / s.hero.maxHp); hp = s.hero.hp; } return worst > 0.33; }); }
    // Bram wears plate: for him it is a quarter
    expect(worst).toBeGreaterThan(h === 'bram' ? 0.24 : 0.33); expect(worst).toBeLessThan(0.75);
  });
  it('miss whoever rolls at the right moment', () => {
    for (const h of ['kael', 'nyra', 'bram', 'elara'] as HeroId[]) { const [s, e] = duel(h, 2.2), hp = s.hero.hp; let swings = 0, was = false; run(s, 25, () => { const a = e.action, k = a?.atk, now = !!k && a!.t > k.windup - 0.16 && a!.t < k.windup + k.active; return { camYaw: yawTo(e.p, s.hero.p) + 1.2, my: now ? 1 : 0, dodge: now }; }, () => { const n = !!e.action?.atk && e.action.fired; if (n && !was) swings++; was = n; return swings > 3; }); expect(swings).toBeGreaterThan(2); expect(hp - s.hero.hp, h).toBeLessThan(s.hero.maxHp * 0.36); }
  });
  it('turn blows from in front aside on the blade, and suffer for those from behind or when the axe is stuck', () => {
    const [s, e] = duel('kael', 6); s.god = true; run(s, 6, {}, () => e.guarding && !e.action); expect(e.guarding).toBe(true); const f = { x: e.p.x + Math.sin(e.yaw) * 3, y: e.p.y, z: e.p.z + Math.cos(e.yaw) * 3 }, b = { x: e.p.x * 2 - f.x, y: e.p.y, z: e.p.z * 2 - f.z };
    const front = hit(s, e, f), back = hit(s, e, b); expect(front.blocked).toBe(true); expect(front.dmg).toBeLessThan(6); expect(back.blocked).toBe(false); expect(back.crit).toBe(true); expect(back.dmg).toBeGreaterThan(25); expect(e.extra.clank).toBeGreaterThan(0.5);
    const heard = run(s, 60, { }, () => e.pinned); expect(e.pinned).toBe(true); expect(heard).toContain('orc_chop'); const st = hit(s, e, { x: e.p.x + Math.sin(e.yaw) * 2, y: e.p.y, z: e.p.z + Math.cos(e.yaw) * 2 }); expect(st.blocked).toBe(false); expect(st.crit).toBe(true); expect(st.dmg).toBeGreaterThan(28); expect(run(s, 1.6)).toContain('orc_wrench');
  });
  it('go back to their post when left alone, and mend', () => {
    const s = at(ROAD); s.god = true; const [a, b] = meet(s, HALL); run(s, 6, {}, () => a.engaged && b.engaged); expect(a.engaged && b.engaged).toBe(true); a.hp = 50; place(s, { x: -38.6, y: -28, z: -70 }); let far = 0; run(s, 60, {}, () => { far = Math.max(far, distXZ(a.p, a.home), distXZ(b.p, b.home)); return a.state === 'idle' && b.state === 'idle'; });
    expect(a.state).toBe('idle'); expect(b.state).toBe('idle'); expect(far).toBeLessThan(18); expect(a.hp).toBe(a.maxHp); run(s, 6); for (const e of [a, b]) { expect(distXZ(e.p, e.home)).toBeLessThan(1); expect(Math.abs(angDiff(e.yaw, Math.PI / 2))).toBeLessThan(0.2); }
  });
  it('the second one takes the death of the first badly', () => { const s = at(ROAD); s.god = true; const [a, b] = meet(s, HALL); expect(b.fury).toBe(0); fell(s, a); expect(b.fury).toBe(1); expect(b.engaged).toBe(true); expect(s.items.vault_key ?? 0).toBe(0); });
});

describe('the vault', () => {
  it('stays shut until both guards are down, then pays out once and for good', () => {
    let s = at(ROAD); s.god = true; const [a, b] = meet(s, GATE); run(s, 0.6); expect(world.nav.path('human', s.hero.p, IN).complete && !world.nav.path('human', s.hero.p, IN).blocked).toBeFalsy();
    fell(s, a); expect(s.has('vault_key')).toBe(false); fell(s, b); expect(s.items.vault_key).toBe(1); run(s, 5); expect(s.spoils.lying.map((l) => l.id)).toEqual(['ember']); { const l = s.spoils.lying[0]; place(s, { x: l.p.x, y: l.p.y, z: l.p.z }); use(s, 'spoil_ember'); expect(s.spoils.wield).toBe('ember'); } place(s, GATE); use(s, 'vault_unlock', 5); expect(s.has('vault_open')).toBe(true); expect(world.nav.path('human', s.hero.p, IN).blocked).toBeFalsy();
    const was = { ...s.items }, hp = s.hero.maxHp, dmg = s.bonus('damage'), xp = s.xp; place(s, IN); use(s, 'vault_chest'); expect(s.items.war_belt).toBe(1); expect(s.hero.maxHp).toBeGreaterThanOrEqual(hp + 35); expect(s.bonus('damage')).toBeCloseTo(dmg + 0.15); expect(s.xp).toBeGreaterThan(xp);
    for (const [k, n] of Object.entries(RECIPES.weapon_t2.cost)) expect(s.items[k] - (was[k] ?? 0), k).toBeGreaterThanOrEqual(n); expect(s.items.draught).toBe(8); run(s, 1); expect(s.prompt?.id).not.toBe('vault_chest');
    // and all of it survives a reload
    const d = JSON.stringify(s.capture(1)); sim!.dispose(); s = sim = new Sim(world, 'kael'); s.load(parseSave(d)); expect(s.items.war_belt).toBe(1); expect(s.items.draught).toBe(8); place(s, ROAD); run(s, 3); expect(orcs(s)).toHaveLength(0); place(s, IN); run(s, 1); expect(s.prompt?.id).not.toBe('vault_chest'); expect(world.nav.path('human', s.hero.p, HALL).blocked).toBeFalsy();
  });
  it('keeps count of the guards across a defeat, and does not bring them back with a rest', () => {
    const s = at(ROAD); s.god = true; fell(s, meet(s, HALL)[0]); s.respawn(); run(s, 8); place(s, ROAD); run(s, 2); expect(orcs(s).filter((e) => e.alive)).toHaveLength(1); fell(s, orcs(s).find((e) => e.alive)!); expect(s.items.vault_key).toBe(1); s.rest('wl_lift'); run(s, 8); place(s, ROAD); run(s, 3); expect(orcs(s)).toHaveLength(0);
  });
  it('can be walked to from the lift, and every part of it has a floor', () => { const from = { x: -38, y: -28, z: -72 }, p = world.nav.path('human', from, HALL); expect(p.complete).toBe(true); for (const i of INTERACTS.filter((x) => x.id.startsWith('vault'))) expect(world.nav.nearest('human', fromA(i.p), 1.6), i.id).toBeTruthy(); });
});
