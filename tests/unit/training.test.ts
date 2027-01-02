/** The pilgrim stones: every lesson can be learned, by every pair, with nothing but the buttons; the echo hurts nobody and counts for nothing; and what has been learned stays learned. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { HEROES } from '../../src/data/heroes.ts';
import { movesOf, NOTES, stoneBoxes, STONES, type Deed, type StoneDef } from '../../src/data/lessons.ts';
import { BARKS, HINTS } from '../../src/data/quest.ts';
import { ACTIONS } from '../../src/input/actions.ts';
import type { Echo } from '../../src/sim/echo.ts';
import type { Foe } from '../../src/sim/enemy.ts';
import type { SimEvent } from '../../src/sim/events.ts';
import { emptyInput, type PlayerInput } from '../../src/sim/input.ts';
import { angDiff, distXZ, yawTo, type Vec3 } from '../../src/sim/math.ts';
import { parseSave } from '../../src/sim/save.ts';
import { DT, Sim, type SimWorld } from '../../src/sim/sim.ts';
import { DIGS, DOORS, INTERACTS, LADDERS, LIFT, PICKUPS, ROUTES, SPAWNS, WAYLIGHTS, type HeroId } from '../../src/world/entities.ts';
import { loadWorld } from '../world.ts';

let world: SimWorld, sim: Sim | null = null; beforeAll(async () => { world = await loadWorld(); }, 60000); afterEach(() => { sim?.dispose(); sim = null; });
const ALL = Object.keys(HEROES) as HeroId[];
const put = (a: Sim['comp'] | Sim['hero'] | Foe, p: Vec3, yaw = 0): void => { a.body.teleport(p.x, p.y + 0.05, p.z); a.vel.x = a.vel.y = a.vel.z = 0; a.yaw = a.prevYaw = yaw; Object.assign(a.prev, a.p); };
const fixture = (h: HeroId, at = 'quest_complete'): string => JSON.stringify(JSON.parse(readFileSync(new URL(`../fixtures/${h}.json`, import.meta.url), 'utf8'))[at]);
/** Before a stone, with the way there open and nobody else about. */
const begin = (h: HeroId, q: StoneDef): Sim => {
  sim?.dispose(); const s = (sim = new Sim(world, h)); s.load(parseSave(fixture(h))!); for (const f of [...s.flags]) if (f.startsWith('knows_') || STONES.some((x) => x.id === f)) s.flags.delete(f); s.hints.clear(); if (q.need) s.flags.add(q.need); for (const f of s.foes) f.dispose(); s.foes.length = 0; s.order = 'follow'; s.switchTo('human', true);
  const a = q.yaw * Math.PI / 180, x = q.p[0] + Math.sin(a) * 1.3, z = q.p[2] + Math.cos(a) * 1.3, y = s.phys.ground(x, q.p[1], z, 1, 2), at = { x, y, z }; put(s.hero, at, a + Math.PI); put(s.comp, s.nav.nearest('small', { x: x + Math.cos(a) * 1.4, y, z: z - Math.sin(a) * 1.4 }, 2) ?? at, a + Math.PI); s.drain(); return s;
};
const tick = (s: Sim, i: Partial<PlayerInput> = {}): SimEvent[] => { s.cine = null; s.dialogue = null; (s as unknown as { spawnT: number }).spawnT = 1e9; s.tick({ ...emptyInput(), ...i }); return s.drain(); };
const touch = (s: Sim, q: StoneDef): void => { for (let i = 0; i < 12; i++) tick(s); expect(s.prompt?.kind ?? 'none').toBe('stone'); tick(s, { interact: true }); for (let i = 0; i < 90 && s.training.lesson?.stone !== q; i++) tick(s); expect(s.training.lesson?.stone.id).toBe(q.id); };

/** Somebody at the buttons who knows what the card asks for. Gives the input for this tick. */
class Pupil {
  private t = 0; private step = ''; private k = 0; readonly seen: string[] = [];
  constructor(private readonly s: Sim) {}
  input(): Partial<PlayerInput> {
    const s = this.s, T = s.training, L = T.lesson!, e = T.echo; if (L.rest > 0 || !e || e.deaf) { this.t = 0; return { camYaw: e ? yawTo(s.actor.p, e.p) : s.actor.yaw }; }
    const k = L.steps[L.i], key = `${L.stone.id}:${L.i}`; if (key !== this.step) { this.step = key; this.t = 0; this.k = 0; this.seen.push(k.deed); } this.t++; if (T.swap) { this.t = 0; return { switch: this.k++ % 30 === 0, camYaw: yawTo(s.actor.p, e.p) }; }
    const deed: Deed = k.mix ? (['heavy', 'string', 'dash', 'swing'] as Deed[]).find((d) => !L.mix.has(d))! : k.deed; return (this as unknown as Record<string, (e: Echo) => Partial<PlayerInput>>)['do_' + deed](e);
  }
  // ---- helpers
  private gap(e: Foe): number { return distXZ(this.s.actor.p, e.p) - e.radius - this.s.actor.radius; }
  private yaw(e: Foe): number { return yawTo(this.s.actor.p, e.p); }
  /** Walks to a place. */ private go(p: Vec3, e: Foe, run = false): Partial<PlayerInput> { const yaw = yawTo(this.s.actor.p, p); return { camYaw: yaw, my: 1, sprint: run }; void e; }
  private close(e: Foe, d = 0.9): Partial<PlayerInput> | null { return this.gap(e) > d ? this.go(e.p, e) : null; }
  /** Behind it, by way of its side. */
  private behind(e: Foe, d: number, sneak = false): Partial<PlayerInput> | null {
    const a = this.s.actor, off = Math.abs(angDiff(yawTo(e.p, a.p), e.yaw)), g = this.gap(e); if (off > 2.3 && g < d) return null; const side = Math.sign(angDiff(yawTo(e.p, a.p), e.yaw)) || 1, to = off > 2.1 ? 2.9 : Math.min(2.9, off + 0.7), r = e.radius + d + (off > 2.1 ? -0.1 : 1.3), p = { x: e.p.x + Math.sin(e.yaw + side * to) * r, y: e.p.y, z: e.p.z + Math.cos(e.yaw + side * to) * r }; return { ...this.go(p, e), crouch: sneak };
  }
  private lights(e: Foe): Partial<PlayerInput> { return { camYaw: this.yaw(e), light: this.t % 8 === 0 }; }
  private free(): boolean { return !this.s.actor.busy; }
  /** When a blow of its is about to land: seconds to go, or 9. */
  private due(e: Foe): number { const a = e.action; return a?.atk && !a.fired ? a.atk.windup - a.t : 9; }
  // ---- the moves
  do_string(e: Echo): Partial<PlayerInput> { return (this.s.hero.def.id === 'elara' ? null : this.close(e)) ?? this.lights(e); }
  do_heavy(e: Echo): Partial<PlayerInput> { return this.close(e, 1) ?? { camYaw: this.yaw(e), heavy: this.free() && this.t % 20 === 0 }; }
  do_stun(e: Echo): Partial<PlayerInput> { return this.do_heavy(e); }
  do_break(e: Echo): Partial<PlayerInput> { return this.close(e, 1) ?? { camYaw: this.yaw(e), heavy: this.free() && e.guarding }; }
  do_swing(e: Echo): Partial<PlayerInput> { const c = this.close(e, 1); if (c) return c; const h = this.s.hero; return { camYaw: this.yaw(e), light: this.free() && this.t % 30 === 0, heavy: !!h.action?.atk && h.action.atk !== h.def.swing && h.action.t > 0.1 && this.t % 3 === 0 }; }
  do_dash(e: Echo): Partial<PlayerInput> { const h = this.s.hero; if (this.k <= 0) { if (this.gap(e) < 4 && this.t < 240) { const q = this.s.training.lesson!.stone, a = this.s.training.echo!.home; return this.go({ x: a.x + (q.p[0] - a.x) * 0.2 + Math.sin(this.t < 120 ? 2 : 4) * 6, y: a.y, z: a.z + Math.cos(this.t < 120 ? 2 : 4) * 6 }, e); } this.k = 1; } if (this.t > 500) { this.t = 0; this.k = 0; } return { ...this.go(e.p, e, true), light: h.speed > h.def.run * 1.08 && this.gap(e) < 2 && this.t % 6 === 0, dodge: this.gap(e) > 3.4 && this.free() && this.t % 50 === 0 }; }
  do_evade(e: Echo): Partial<PlayerInput> { const q = this.due(e), r = this.s.hero.def.roll.kind === 'ram'; if (r) return { ...this.go(e.p, e), dodge: this.free() && this.gap(e) < 2.6 && this.s.hero.stamina > 40 && this.t % 30 === 0 }; return this.close(e, 0.8) ?? { camYaw: this.yaw(e), dodge: q < 0.14, mx: q < 0.14 ? 1 : 0 }; }
  do_guard(e: Echo): Partial<PlayerInput> { return (this.gap(e) > 1.6 ? this.close(e) : null) ?? { camYaw: this.yaw(e), guard: true }; }
  do_counter(e: Echo): Partial<PlayerInput> { const h = this.s.hero; return (this.gap(e) > 1.3 ? this.close(e) : null) ?? { camYaw: this.yaw(e), guard: this.due(e) < 0.3 || h.counterT > 0, light: h.counterT > 0 && this.t % 4 === 0 }; }
  do_veil(e: Echo): Partial<PlayerInput> { if (this.gap(e) > 6) return this.go(e.p, e); const h = this.s.hero; return { camYaw: this.yaw(e), guard: this.t % 120 < 45, light: this.t % 120 === 48 || (h.guarding && this.gap(e) < 1.4 && this.t % 9 === 0), my: this.gap(e) > 1 && this.t % 120 > 20 ? 1 : 0 }; }
  /** Over the right shoulder, at so much of its height. */
  private aim(e: Foe, frac: number): Partial<PlayerInput> { const a = this.s.hero, y = this.yaw(e), eye = { x: a.p.x - Math.sin(y) * 1.9 - Math.cos(y) * 0.55, y: a.p.y + 1.75, z: a.p.z - Math.cos(y) * 1.9 + Math.sin(y) * 0.55 }, dx = e.p.x - eye.x, dy = e.p.y + e.height * frac - eye.y, dz = e.p.z - eye.z; return { eye, camYaw: Math.atan2(dx, dz), camPitch: Math.atan2(dy, Math.hypot(dx, dz)), guard: true }; }
  do_aim(e: Echo): Partial<PlayerInput> { return { ...this.aim(e, 0.55), light: this.s.hero.ready && this.t % 60 === 30 }; }
  do_draw(e: Echo): Partial<PlayerInput> { const p = this.t % 200; return { ...this.aim(e, 0.55), light: this.s.hero.ready && p === 30, lightHeld: p >= 30 && p < 150 }; }
  do_head(e: Echo): Partial<PlayerInput> { return { ...this.aim(e, 0.9), light: this.s.hero.ready && this.t % 60 === 30 }; }
  do_signature(e: Echo): Partial<PlayerInput> { return { ...this.aim(e, 0.5), signature: this.free() && this.t % 60 === 30 }; }
  do_turned(e: Echo): Partial<PlayerInput> { return this.behind(e, 0.9) ?? this.lights(e); }
  do_duo(e: Echo): Partial<PlayerInput> { return this.s.hero.prowl?.opening ? { camYaw: this.yaw(e), heavy: this.t % 2 === 0 } : this.behind(e, 1.4) ?? { camYaw: this.yaw(e) }; }
  do_joint(e: Echo): Partial<PlayerInput> { const on = e.caught || e.harried || this.s.comp.prowl?.ride?.on; return this.close(e, 1.1) ?? (on ? this.lights(e) : { camYaw: this.yaw(e) }); }
  do_takedown(e: Echo): Partial<PlayerInput> { return this.s.comp.prowl?.opening?.kind === 'takedown' ? { camYaw: this.yaw(e), crouch: true, heavy: this.t % 2 === 0 } : this.behind(e, 1, true) ?? { ...this.go(e.p, e), crouch: true }; }
  private spring(e: Echo, d: number): Partial<PlayerInput> { return this.s.comp.prowl?.opening ? { camYaw: this.yaw(e), heavy: this.t % 2 === 0 } : this.close(e, d) ?? { camYaw: this.yaw(e) }; }
  do_drag(e: Echo): Partial<PlayerInput> { return this.spring(e, 0.6); } do_arm(e: Echo): Partial<PlayerInput> { return this.spring(e, 0.8); } do_rage(e: Echo): Partial<PlayerInput> { return this.spring(e, 1); } do_harry(e: Echo): Partial<PlayerInput> { return this.spring(e, 1.2); }
  do_spring(e: Echo): Partial<PlayerInput> { return this.s.comp.prowl?.opening ? { camYaw: this.yaw(e), heavy: this.t % 2 === 0 } : this.behind(e, 1.2) ?? { camYaw: this.yaw(e) }; }
  do_call(e: Echo): Partial<PlayerInput> { return { camYaw: this.yaw(e), ability: this.t % 60 === 5 }; }
}
interface Learned { time: number; hurt: number; comp: number; steps: string[]; ev: SimEvent[] }
const learn = (s: Sim, q: StoneDef, max = 100): Learned => { touch(s, q); const p = new Pupil(s), hp = s.hero.hp, chp = s.comp.hp, ev: SimEvent[] = []; let low = hp, clow = chp, i = 0; for (; i < max / DT && s.training.lesson; i++) { ev.push(...tick(s, p.input())); low = Math.min(low, s.hero.hp); clow = Math.min(clow, s.comp.hp); } return { time: i * DT, hurt: hp - low, comp: chp - clow, steps: p.seen, ev }; };

describe('the pilgrim stones', () => {
  for (const q of STONES) it.each(ALL)(`${q.title}: %s learns it`, (h) => {
    const s = begin(h, q), xp = s.xp, kills = s.stats.kills, dealt = s.stats.damage, r = learn(s, q);
    expect(s.training.lesson).toBe(null); expect(s.flags.has(q.id)).toBe(true); expect(r.hurt + r.comp).toBeLessThan(0.01); expect(s.stats.kills).toBe(kills); expect(s.stats.damage).toBe(dealt); expect(s.xp).toBe(xp + 12); for (const k of q.steps[h]) if (!k.mix) expect(s.training.knows(k.deed), k.deed).toBe(true);
    for (let i = 0; i < 60; i++) tick(s); expect(s.foes.length).toBe(0);
  }, 60000);
});

describe('what an echo is', () => {
  const at = (id: string): StoneDef => STONES.find((q) => q.id === id)!;
  it('strikes without doing any harm, and says so with a sound of its own', () => {
    const s = begin('kael', at('stone_hall')), T = s.training; for (const d of ['string', 'heavy'] as Deed[]) s.flags.add('knows_' + d); touch(s, at('stone_hall')); T.lesson!.i = 2; (T as unknown as { summon(): void }).summon(); let touched = 0; s.hero.hp = s.hero.maxHp;
    for (let i = 0; i < 14 / DT && !touched; i++) { const e = T.echo; for (const v of tick(s, e && !e.deaf && distXZ(e.p, s.hero.p) > 1.5 ? { my: 1, camYaw: yawTo(s.hero.p, e.p) } : {})) if (v.t === 'sfx' && v.id === 'echo_touch') touched++; }
    expect(touched).toBeGreaterThan(0); expect(s.hero.hp).toBe(s.hero.maxHp); expect(s.hero.stagger).toBeLessThanOrEqual(0); expect(s.stats.falls ?? 0).toBe(0);
  }, 30000);
  it('is left to the player: the partner does not fight it, and nothing in the mine takes notice', () => {
    const s = begin('kael', at('stone_hall')); touch(s, at('stone_hall')); const e = s.training.echo!; for (let i = 0; i < 8 / DT; i++) tick(s); expect(s.training.echo).toBe(e); expect(e.hp).toBe(e.maxHp); expect(s.comp.action?.atk ?? null).toBe(null); expect(s.combatT).toBeLessThanOrEqual(0); expect(s.status).not.toBe('fight');
  }, 30000);
  it('goes when the stone is touched again, or they walk off, and the stone remembers how far they got', () => {
    const q = at('stone_hall'), s = begin('kael', q), T = s.training; touch(s, q); const p = new Pupil(s); for (let i = 0; i < 40 / DT && T.lesson!.i < 1; i++) tick(s, p.input()); expect(T.lesson!.i).toBe(1);
    T.use(q); expect(T.lesson).toBe(null); for (let i = 0; i < 90; i++) tick(s); expect(s.foes.length).toBe(0); T.use(q); expect(T.lesson!.i).toBe(1);
    put(s.hero, { x: q.p[0] - 30, y: s.hero.p.y, z: q.p[2] }); for (let i = 0; i < 200; i++) { s.hero.hp = s.hero.maxHp; (T as unknown as { update(dt: number): void }).update(DT); } expect(T.lesson).toBe(null);
  }, 60000);
  it('makes way for anything real', () => {
    const q = at('stone_hall'), s = begin('kael', q), T = s.training; touch(s, q); const real = { echo: false, engaged: true, alive: true, p: { ...s.hero.p, x: s.hero.p.x + 6 }, uid: -7, dispose: () => undefined } as unknown as Foe; s.foes.push(real); T.update(DT); s.foes.splice(s.foes.indexOf(real), 1); expect(T.lesson).toBe(null); expect(s.drain().some((e) => e.t === 'toast' && e.text === 'The echo is gone')).toBe(true);
  }, 30000);
});

describe('what has been learned', () => {
  it('goes into the save and comes back out of it, with the stones', () => {
    const q = STONES[0], s = begin('nyra', q); learn(s, q); expect(s.training.known).toBeGreaterThan(2); const raw = JSON.stringify(s.capture(0)), known = s.training.moves.filter((m) => s.training.knows(m.id)).map((m) => m.id), t = new Sim(world, 'nyra'); t.load(parseSave(raw)!);
    expect(t.training.moves.filter((m) => t.training.knows(m.id)).map((m) => m.id)).toEqual(known); expect(t.training.stoneDone(q.id)).toBe(true); expect(t.training.lesson).toBe(null); expect(t.foes.every((f) => !f.echo)).toBe(true); t.dispose();
  }, 60000);
  it('the last of the seven stones gives the cord, once', () => {
    const q = STONES[0], s = begin('kael', q); delete s.items.relic_cord; for (const o of STONES) if (o !== q) s.flags.add(o.id); learn(s, q); for (let i = 0; i < 2.5 / DT; i++) tick(s); expect(s.items.relic_cord).toBe(1); const xp = s.xp; put(s.hero, { x: q.p[0] + Math.sin(q.yaw * Math.PI / 180) * 1.3, y: q.p[1], z: q.p[2] + Math.cos(q.yaw * Math.PI / 180) * 1.3 }); learn(s, q); for (let i = 0; i < 2.5 / DT; i++) tick(s); expect(s.training.lesson).toBe(null); expect(s.items.relic_cord).toBe(1); expect(s.xp).toBe(xp);
  }, 90000);
  it('a game saved before there were any stones loads, and knows nothing yet', () => { for (const h of ALL) { const s = new Sim(world, h), d = JSON.parse(fixture(h, 'quest_complete')); d.flags = (d.flags as string[]).filter((f) => !f.startsWith('knows_') && !STONES.some((q) => q.id === f)); s.load(parseSave(JSON.stringify(d))!); expect(s.training.known).toBe(0); expect(s.training.moves.length).toBeGreaterThan(16); s.dispose(); } }, 30000);
});

describe('notes that come back', () => {
  const mine = (s: Sim, id: string): number => s.drain().filter((e) => e.t === 'hint' && e.id === id).length;
  it('return while the move has not been done, not too soon and not for ever', () => {
    const s = begin('kael', STONES[0]); let n = 0; s.hint('distract'); n += mine(s, 'distract'); expect(n).toBe(1); s.hint('distract'); expect(mine(s, 'distract')).toBe(0); for (let k = 0; k < 9; k++) { s.time += 90; s.hint('distract'); n += mine(s, 'distract'); } expect(n).toBe(4);
  });
  it('stop as soon as it has been', () => { const s = begin('kael', STONES[0]); s.hint('chain'); s.training.deed('dash'); s.time += 200; s.drain(); s.hint('chain'); expect(mine(s, 'chain')).toBe(1); s.training.deed('swing'); s.time += 200; s.hint('chain'); expect(mine(s, 'chain')).toBe(0); });
  it('all others are shown once', () => { const s = begin('kael', STONES[0]); s.hint('waylight'); s.time += 500; s.hint('waylight'); expect(mine(s, 'waylight')).toBe(1); });
});

describe('texts and places', () => {
  const known = new Set<string>([...ACTIONS, 'move', 'look', 'h', 'c']), ok = (t: string): boolean => [...t.matchAll(/\{(\w+)\}/g)].every((m) => known.has(m[1]));
  it('every note, move and stone has its words, and names only controls there are', () => {
    for (const id of [...Object.keys(NOTES), 'stone']) expect(HINTS[id], id).toBeTruthy(); for (const [id, t] of Object.entries(HINTS)) expect(ok(t), id).toBe(true); expect(BARKS.stone && BARKS.stones_all).toBeTruthy();
    for (const h of ALL) { const m = movesOf(h), ids = m.map((x) => x.id); expect(new Set(ids).size).toBe(ids.length); for (const x of m) { expect(x.name && x.text && x.keys, x.id).toBeTruthy(); expect(ok(x.name + x.text + x.keys), x.id).toBe(true); } for (const q of STONES) for (const k of q.steps[h]) expect(ids, `${q.id} ${h}`).toContain(k.deed); for (const ds of Object.values(NOTES)) for (const d of ds) expect(ALL.some((o) => movesOf(o).some((x) => x.id === d)), d).toBe(true); }
  });
  it('stones stand on the floor, out of everybody\'s way, where both of them can get to', () => {
    const s = begin('kael', STONES[0]), from = WAYLIGHTS.find((w) => w.id === 'wl_entrance')!.p; (s.nav as unknown as { isOpen: () => boolean }).isOpen = () => true;
    for (const q of STONES) {
      const a = q.yaw * Math.PI / 180, f = { x: q.p[0] + Math.sin(a) * 1.3, y: q.p[1], z: q.p[2] + Math.cos(a) * 1.3 }, g = s.phys.ground(f.x, f.y, f.z, 1, 2); expect(Math.abs(g - q.p[1]), q.id).toBeLessThan(0.35);
      for (const w of ['human', 'small'] as const) { const r = s.nav.path(w, { x: from[0], y: from[1], z: from[2] }, { ...f, y: g }); expect(r.complete, `${q.id} ${w}`).toBe(true); }
      for (const o of [...INTERACTS, ...WAYLIGHTS, ...DIGS, ...LADDERS, ...PICKUPS, ...DOORS]) if (Math.abs(o.p[1] - q.p[1]) < 2.5) expect(Math.hypot(o.p[0] - q.p[0], o.p[2] - q.p[2]), `${q.id} ${'id' in o ? o.id : ''}`).toBeGreaterThan(1.9);
      for (const [id, r] of Object.entries(ROUTES)) for (const c of ['fen', 'onyx', 'bristle', 'rune'] as const) for (let i = 0; i + 1 < r[c].length; i++) { const [u, v] = [r[c][i], r[c][i + 1]]; for (let k = 0; k <= 8; k++) { const m = [0, 1, 2].map((j) => u[j] + ((v[j] - u[j]) * k) / 8); if (Math.abs(m[1] - q.p[1]) < 2.2) expect(Math.hypot(m[0] - q.p[0], m[2] - q.p[2]), `${q.id} in ${c}'s way through ${id}`).toBeGreaterThan(1.7); } }
      for (const b of stoneBoxes(q)) expect(Math.abs(b.c[0] - LIFT.x) > LIFT.half + 0.6 || Math.abs(b.c[2] - LIFT.z) > LIFT.half + 0.6, `${q.id} in the shaft`).toBe(true);
      for (const h of ALL) for (const k of q.steps[h]) { const p = s.training.place(q, k), n = s.nav.nearest('human', p, 1); expect(n && distXZ(n, p) < 0.3, `${q.id} ${h} ${k.deed}`).toBe(true); } expect(SPAWNS.some((v) => Math.hypot(v.p[0] - q.p[0], v.p[2] - q.p[2]) < 1 && Math.abs(v.p[1] - q.p[1]) < 2), q.id).toBe(false);
    }
  });
});
