/** The panther's own ways: down from ledges in one leap, unseen up to its prey, onto the backs of the big ones; and for every pair a mark on what lies behind the partner's passage. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { GOALS } from '../../src/data/quest.ts';
import { Archer } from '../../src/sim/archer.ts';
import { Enemy } from '../../src/sim/enemy.ts';
import type { SimEvent } from '../../src/sim/events.ts';
import { emptyInput, type PlayerInput } from '../../src/sim/input.ts';
import { angDiff, dist, distXZ, yawTo, type Vec3 } from '../../src/sim/math.ts';
import { Orc } from '../../src/sim/orc.ts';
import { SEATS } from '../../src/sim/prowl.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import { Warden } from '../../src/sim/warden.ts';
import { INTERACTS, ROUTES, SHUT, SPAWNS, type HeroId, type RouteId } from '../../src/world/entities.ts';
import { loadWorld } from '../world.ts';

const HERO: HeroId[] = ['kael', 'nyra', 'bram', 'elara'];
let world: SimWorld, sim: Sim | null = null; beforeAll(async () => { world = await loadWorld(); }); afterEach(() => { sim?.dispose(); sim = null; });
const bare = (s: Sim): void => { for (const f of s.foes) f.dispose(); s.foes.length = 0; };
const begin = (h: HeroId, at = 'quest_complete'): Sim => {
  sim?.dispose(); const s = (sim = new Sim(world, h)); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL(`../fixtures/${h}.json`, import.meta.url), 'utf8'))[at]))!); s.order = 'stay'; s.switchTo('companion', true); bare(s); s.drain(); return s;
};
const tick = (s: Sim, i: Partial<PlayerInput>): SimEvent[] => { s.cine = null; s.dialogue = null; (s as unknown as { spawnT: number }).spawnT = 1e9; s.tick({ ...emptyInput(), ...i }); return s.drain(); };
const put = (a: Sim['comp'] | Sim['hero'] | Enemy, p: Vec3, yaw = 0): void => { a.body.teleport(p.x, p.y + 0.05, p.z); a.vel.x = a.vel.y = a.vel.z = 0; a.yaw = a.prevYaw = yaw; Object.assign(a.prev, a.p); };
/** Above the drop of the collapsed tunnel, facing out over it. */
const LEDGE: Vec3 = { x: 39, y: -2.6, z: -46.6 }, OUT = Math.atan2(3.5, 1);

describe('leaping down', () => {
  const s0 = (h: HeroId = 'nyra'): Sim => { const s = begin(h); put(s.comp, LEDGE, OUT); for (let i = 0; i < 10; i++) tick(s, {}); return s; };
  it('runs off a ledge in one leap, lands on its feet and runs on', () => {
    const s = s0(), c = s.comp, y0 = c.p.y; let air = 0, low = 9, hurt = false; const hp = c.hp;
    for (let i = 0; i < 90; i++) { tick(s, { my: 1, camYaw: OUT }); if (!c.body.grounded) air++; low = Math.min(low, c.p.y); if (c.hp < hp) hurt = true; }
    expect(y0 - c.p.y).toBeGreaterThan(1.2); expect(air).toBeGreaterThan(15); expect(air).toBeLessThan(70); expect(c.body.grounded).toBe(true); expect(hurt).toBe(false); expect(c.p.x).toBeGreaterThan(43);
  });
  it('comes down forepaws first, and is away again before the landing has run its course', () => {
    const s = s0(), c = s.comp; let down = 0, run = 0; for (let i = 0; i < 135; i++) { tick(s, { my: 1, camYaw: OUT }); if (c.action?.name === 'plunge') { down++; expect(c.speed).toBeLessThan(6); } else if (down && !run && c.speed > 4) run = i; }
    expect(down).toBeGreaterThan(10); expect(down).toBeLessThan(30); expect(run).toBeGreaterThan(0);
  });
  it('stops at the edge while creeping, and does not slip over it', () => {
    const s = s0(), c = s.comp, y0 = c.p.y; for (let i = 0; i < 260; i++) tick(s, { my: 1, camYaw: OUT, crouch: true }); expect(Math.abs(c.p.y - y0)).toBeLessThan(0.4); expect(c.body.grounded).toBe(true); expect(c.p.x).toBeGreaterThan(40);
  });
  it('keeps its head out of the rock, whichever way it runs', () => {
    const s = s0(), c = s.comp; let in_ = 0, n = 0;
    for (const [x, y, z] of [[43.9, -8, -45.2], [41, -4.7, -45.1], [-24, -21, -106]]) for (let a = 0; a < 8; a++) {
      const at = s.nav.nearest('small', { x, y, z }, 2); if (!at) continue; put(c, at, a * 0.785); for (let i = 0; i < 70; i++) { tick(s, { my: 1, camYaw: a * 0.785 }); if (c.mode !== 'ground' || c.climb) continue; n++; const h = c.p.y + c.height * 0.8, d = s.phys.cast(c.p.x, h, c.p.z, Math.sin(c.yaw), 0, Math.cos(c.yaw), 0.45); if (d >= 0 && Math.abs(s.phys.normal.y) < 0.5) in_++; }
    }
    expect(n).toBeGreaterThan(900); expect(in_ / n).toBeLessThan(0.05);
  });
});

describe('the hunt', () => {
  /** Puts one of them before the panther, unaware, on open ground. */
  const prey = (s: Sim, kind: string, k = 0): Enemy => { const q = SPAWNS.filter((x) => x.kind === kind && !x.hidden && x.group !== 'ambush')[k], e = kind === 'orc' ? new Orc(q, s.phys) : kind === 'goblin' ? new Archer(q, s.phys) : new Enemy(q, s.phys); s.foes.push(e); return e; };
  const stalk = (s: Sim, e: Enemy, from: number, far: number, crouch: boolean): { noticed: boolean; seen: SimEvent[] } => {
    const c = s.comp, a = e.yaw + from, at = s.nav.nearest('small', { x: e.p.x + Math.sin(a) * far, y: e.p.y, z: e.p.z + Math.cos(a) * far }, 2.5); if (!at) return { noticed: false, seen: [] }; put(c, at, yawTo(at, e.p)); put(s.hero, { x: -26, y: -6, z: -34 }); let noticed = false; const seen: SimEvent[] = [], hp = e.hp;
    for (let i = 0; i < 540 && e.hp === hp; i++) { const o = c.prowl!.opening; seen.push(...tick(s, { my: 1, camYaw: yawTo(c.p, e.p), crouch: crouch && !c.crouch, heavy: !!o && i % 2 === 0 })); if (e.engaged && e.hp === hp) noticed = true; }
    for (let i = 0; i < 20; i++) seen.push(...tick(s, {})); return { noticed, seen };
  };
  it('looking up while the cat is in the air already is too late', () => {
    let n = 0; for (const [kind, k] of [['goblin', 0], ['goblin', 1], ['goblin', 2], ['skitterer', 0]] as const) {
      const s = begin('nyra'), e = prey(s, kind, k), c = s.comp, at = s.nav.nearest('small', { x: e.p.x - Math.sin(e.yaw) * 3.4, y: e.p.y, z: e.p.z - Math.cos(e.yaw) * 3.4 }, 1.5)!; put(c, at, yawTo(at, e.p)); put(s.hero, { x: -26, y: -6, z: -34 });
      for (let i = 0; i < 40 && !c.action?.takedown; i++) tick(s, { camYaw: yawTo(c.p, e.p), crouch: i === 0, heavy: i > 12 && i % 2 === 0 }); if (!c.action?.takedown) continue; n++;
      for (let i = 0; i < 90 && e.alive; i++) { if (c.mode === 'air' || !c.body.grounded) e.alarm(s, c, true); tick(s, {}); } expect(e.alive).toBe(false);
    } expect(n).toBeGreaterThanOrEqual(2);
  });
  it('growls at whoever has seen it, not at those it hunts', () => {
    const s = begin('nyra'), e = prey(s, 'orc'), c = s.comp, at = s.nav.nearest('small', { x: e.p.x + Math.sin(e.yaw) * 6, y: e.p.y, z: e.p.z + Math.cos(e.yaw) * 6 }, 2.5)!; put(c, at, yawTo(at, e.p)); s.god = true;
    const heard = (on: boolean): number => { let k = 0; for (let i = 0; i < 420; i++) { put(c, at, yawTo(at, e.p)); if (on) e.alarm(s, c, true); else (e as unknown as { state: string }).state = 'idle'; for (const v of tick(s, { camYaw: c.yaw, crouch: !on && i === 0 })) if (v.t === 'sfx' && v.id === 'onyx_growl') k++; } return k; };
    expect(heard(true)).toBe(2); expect(heard(false)).toBe(0);
  });
  it('one leap from the dark brings down what has not noticed it', () => {
    let kills = 0, reached = 0, noticed = 0;
    for (const kind of ['skitterer', 'goblin']) for (let k = 0; k < 5; k++) { const s = begin('nyra'), e = prey(s, kind, k), hp = e.hp, r = stalk(s, e, Math.PI, 7, true); if (e.hp < hp) reached++; if (!e.alive) kills++; if (r.noticed) noticed++; }
    expect(reached).toBeGreaterThan(5); expect(kills).toBeGreaterThanOrEqual(reached - 1); expect(noticed).toBeLessThanOrEqual(4); // about one in fourteen, over a hundred hunts
  }, 60_000);
  it('only the panther can: the others have no such opening', () => { for (const h of ['kael', 'bram', 'elara'] as const) expect(begin(h).comp.prowl?.opening ?? null).toBeNull(); });
  it('leaps onto the back of an orc, tears at it, and gets away unhurt', () => {
    const posts = SPAWNS.filter((x) => x.kind === 'orc').length, near: string[] = []; let rides = 0;
    for (let k = 0; k < posts; k++) for (const from of [1.5, -1.5]) {
      const s = begin('nyra'), e = prey(s, 'orc', k), c = s.comp, hp = e.hp, mine = c.hp, side = s.nav.nearest('small', { x: e.p.x + Math.sin(e.yaw + from) * 3.4, y: e.p.y, z: e.p.z + Math.cos(e.yaw + from) * 3.4 }, 2.5)!; put(c, side, yawTo(side, e.p)); put(s.hero, { x: -26, y: -6, z: -34 }); let on = 0, off = -1, max = 0;
      for (let i = 0; i < 480 && !(off >= 0 && i > off + 30); i++) {
        const r = c.prowl!.ride; if (r?.on) { on++; max = Math.max(max, dist(c.p, { x: e.p.x - Math.sin(e.yaw) * SEATS.onyx.orc.back, y: e.p.y + SEATS.onyx.orc.h, z: e.p.z - Math.cos(e.yaw) * SEATS.onyx.orc.back })); } else if (on && off < 0 && c.body.grounded) { off = i; if (distXZ(c.p, e.p) < 2.5) near.push(`post ${k} from ${from}: down ${distXZ(c.p, e.p).toFixed(1)} m away`); }
        tick(s, { my: on && off < 0 ? 0 : 1, camYaw: on ? yawTo(e.p, c.p) : yawTo(c.p, e.p), heavy: !on && !!c.prowl!.opening && i % 2 === 0 });
      }
      if (!on) continue; rides++; expect(on).toBeGreaterThan(60); expect(max).toBeLessThan(0.45); expect(hp - e.hp).toBeGreaterThan(60); expect(off).toBeGreaterThan(0); expect(c.hp, `post ${k}`).toBe(mine); if (distXZ(c.p, e.p) < 3.5) near.push(`post ${k} from ${from}: only ${distXZ(c.p, e.p).toFixed(1)} m away after half a second`);
    }
    expect(rides).toBeGreaterThanOrEqual(posts); expect(near).toEqual([]);
  }, 60_000);
  it('gets onto the Warden from behind in each phase, hurts it, and is out of its reach before it turns', () => {
    for (const phase of [1, 2, 3]) {
      const s = begin('nyra', 'warden_gate'), c = s.comp, b = new Warden(s.phys); s.foes.push(b); (s as unknown as { warden: Warden }).warden = b; b.wake(s); for (let i = 0; i < 240; i++) tick(s, {}); b.phase_ = phase as 1; s.god = true; const hp = b.hp; put(c, { x: b.p.x - Math.sin(b.yaw) * 5, y: b.p.y, z: b.p.z - Math.cos(b.yaw) * 5 }, b.yaw); put(s.hero, { x: b.p.x + Math.sin(b.yaw) * 6, y: b.p.y, z: b.p.z + Math.cos(b.yaw) * 6 }); let on = 0, gone = 0;
      for (let i = 0; i < 1300 && !gone; i++) {
        const o = c.prowl!.opening, r = c.prowl!.ride, t = { x: b.p.x - Math.sin(b.yaw) * 4, y: b.p.y, z: b.p.z - Math.cos(b.yaw) * 4 }; if (r?.on) on++; else if (on && c.body.grounded) { gone = i; break; }
        tick(s, { my: r || on ? 0 : 1, camYaw: o ? yawTo(c.p, b.p) : yawTo(c.p, t), heavy: !!o && i % 2 === 0 });
      }
      expect(on, `phase ${phase}`).toBeGreaterThan(20); expect(gone, `phase ${phase}`).toBeGreaterThan(0); expect(hp - b.hp, `phase ${phase}`).toBeGreaterThan(20); expect(distXZ(c.p, b.p), `phase ${phase}`).toBeGreaterThan(3); expect(s.nav.nearest('small', c.p, 0.8), `phase ${phase}`).not.toBeNull();
    }
  }, 60_000);
});

describe('the two of them', () => {
  /** Somebody large with the panther before it and her partner at its side. */
  const pair = (s: Sim, e: Enemy | Warden, from: number, far: number): boolean => {
    s.switchTo('human', true); const at = (a: number, d: number, who: 'human' | 'small'): Vec3 | null => s.nav.nearest(who, { x: e.p.x + Math.sin(e.yaw + a) * d, y: e.p.y, z: e.p.z + Math.cos(e.yaw + a) * d }, 1.6), h = at(from, far, 'human'), c = at(0, far, 'small') ?? at(0.7, far, 'small'); if (!h || !c) return false;
    put(s.hero, h, yawTo(h, e.p)); put(s.comp, c, yawTo(c, e.p)); s.hero.stamina = 100; return true;
  };
  const eye = (e: Enemy, a: Sim['comp'] | Sim['hero']): void => { e.state = 'chase'; e.target = a; };
  it('she leaps only onto the large ones, only while they mind the panther, and nobody else does', () => {
    const got: Record<string, boolean> = {};
    for (const [kind, on] of [['orc', 'comp'], ['orc', 'hero'], ['goblin', 'comp'], ['skitterer', 'comp']] as const) {
      const s = begin('nyra'), q = SPAWNS.find((x) => x.kind === kind && !x.hidden && x.group !== 'ambush')!, e = kind === 'orc' ? new Orc(q, s.phys) : kind === 'goblin' ? new Archer(q, s.phys) : new Enemy(q, s.phys); s.foes.push(e); expect(pair(s, e, 2.4, 3)).toBe(true);
      let seen = false; for (let i = 0; i < 20; i++) { eye(e, s[on]); e.yaw = yawTo(e.p, s.comp.p); tick(s, { camYaw: yawTo(s.hero.p, e.p) }); if (s.hero.prowl!.opening) seen = true; } got[`${kind} at ${on}`] = seen;
    }
    expect(got).toEqual({ 'orc at comp': true, 'orc at hero': false, 'goblin at comp': false, 'skitterer at comp': false }); for (const h of ['kael', 'bram', 'elara'] as const) expect(begin(h).hero.prowl).toBeNull();
  });
  it('she rides an orc at every post from either side, hurts it, and lands on her feet out of its reach, unhurt', () => {
    const posts = SPAWNS.filter((x) => x.kind === 'orc'), bad: string[] = []; let rides = 0;
    for (const [k, q] of posts.entries()) for (const from of [2.2, -2.2]) {
      const s = begin('nyra'), e = new Orc(q, s.phys), h = s.hero; s.foes.push(e); if (!pair(s, e, from, 3.2)) continue; const hp = e.hp, mine = h.hp; let on = 0, off = -1, max = 0;
      for (let i = 0; i < 400 && !(off >= 0 && i > off + 30); i++) {
        const r = h.prowl!.ride, seat = h.prowl!.seat(e); if (r?.on) { on++; max = Math.max(max, dist(h.p, seat)); } else if (on && off < 0 && h.body.grounded) off = i; if (!on) eye(e, s.comp);
        tick(s, { my: on || h.prowl!.opening ? 0 : 1, camYaw: yawTo(h.p, e.p), heavy: !on && !!h.prowl!.opening && i % 2 === 0 });
      }
      const where = `post ${k} from ${from}`; if (!on) { bad.push(`${where}: never got up`); continue; } rides++; if (on < 60) bad.push(`${where}: on it for ${on} ticks`); if (max > 0.45) bad.push(`${where}: ${max.toFixed(2)} m off its seat`); if (hp - e.hp < 60) bad.push(`${where}: only ${hp - e.hp} damage`);
      if (off < 0) bad.push(`${where}: never came down`); if (h.hp < mine) bad.push(`${where}: hurt, ${mine - h.hp}`); if (distXZ(h.p, e.p) < 2.4) bad.push(`${where}: ${distXZ(h.p, e.p).toFixed(1)} m away`); if (!s.nav.nearest('human', h.p, 0.8)) bad.push(`${where}: stands nowhere`); if (h.busy) bad.push(`${where}: still busy`);
    }
    expect(bad).toEqual([]); expect(rides).toBeGreaterThanOrEqual(posts.length);
  }, 60_000);
  it('a roar turns the Warden to the panther, and she is up on its back and away again, in each phase', () => {
    for (const phase of [1, 2, 3]) {
      const s = begin('nyra', 'warden_gate'), h = s.hero, b = new Warden(s.phys); s.foes.push(b); (s as unknown as { warden: Warden }).warden = b; b.wake(s); for (let i = 0; i < 240; i++) tick(s, {}); b.phase_ = phase as 1; s.god = true; const hp = b.hp; expect(pair(s, b, 2.4, 6)).toBe(true); let on = 0, gone = false;
      for (let i = 0; i < 1500 && !gone; i++) {
        const o = h.prowl!.opening, r = h.prowl!.ride, t = { x: b.p.x - Math.sin(b.yaw) * 4, y: b.p.y, z: b.p.z - Math.cos(b.yaw) * 4 }; if (r?.on) on++; else if (on && h.body.grounded && !h.busy) { gone = true; break; } else if (on && i % 60 === 0) h.stamina = 100;
        tick(s, { my: r || on ? 0 : 1, camYaw: o ? yawTo(h.p, b.p) : yawTo(h.p, t), heavy: !!o && i % 2 === 0, ability: !on && i % 240 === 1 });
      }
      expect(on, `phase ${phase}`).toBeGreaterThan(20); expect(gone, `phase ${phase}`).toBe(true); expect(hp - b.hp, `phase ${phase}`).toBeGreaterThan(20); expect(distXZ(h.p, b.p), `phase ${phase}`).toBeGreaterThan(3); expect(s.nav.nearest('human', h.p, 0.8), `phase ${phase}`).not.toBeNull();
    }
  }, 60_000);
  it('a defeat or a loaded save takes her off it for good', () => {
    for (const who of ['human', 'companion'] as const) for (const how of ['respawn', 'load'] as const) for (const late of [3, 40, 100]) {
      const s = begin('nyra'), e = new Orc(SPAWNS.find((x) => x.kind === 'orc')!, s.phys), a = who === 'human' ? s.hero : s.comp, o = who === 'human' ? s.comp : s.hero; s.foes.push(e); expect(pair(s, e, 2.2, 3.2)).toBe(true); if (who === 'companion') { const p = { ...s.comp.p }, q = { ...s.hero.p }; s.switchTo('companion', true); put(s.comp, q, yawTo(q, e.p)); put(s.hero, p, yawTo(p, e.p)); }
      let n = -1; for (let i = 0; i < 300 && n !== 0; i++) { if (n < 0) eye(e, o); tick(s, { my: a.prowl!.opening ? 0 : 1, camYaw: yawTo(a.p, e.p), heavy: !!a.prowl!.opening && i % 2 === 0 }); if (n > 0) n--; else if (a.prowl!.ride) n = late; } expect(n).toBe(0);
      if (how === 'respawn') s.respawn(); else s.load(parseSave(JSON.stringify(s.capture(0)))!); const at = { ...a.p }; expect(a.prowl!.ride).toBeNull(); for (let i = 0; i < 40; i++) tick(s, {}); expect(distXZ(a.p, at), `${who} ${how} ${late}`).toBeLessThan(0.6); expect(a.mode).toBe('ground'); expect(a.busy).toBe(false);
    }
  });
  it('she does it of her own accord while the player holds its eye as the panther', () => {
    let rides = 0; const n = 4;
    for (let k = 0; k < n; k++) {
      const s = begin('nyra'), q = SPAWNS.filter((x) => x.kind === 'orc'), e = new Orc(q[k % q.length], s.phys); s.foes.push(e); if (!pair(s, e, 2.4, 4)) continue; s.switchTo('companion', true); s.order = 'follow'; s.god = true; e.maxHp = e.hp = 5000; let was = false;
      for (let i = 0; i < 1800 && !was; i++) { eye(e, s.comp); s.comp.hp = s.comp.maxHp; tick(s, { camYaw: yawTo(s.comp.p, e.p) }); if (s.hero.prowl!.ride?.on) was = true; } if (was) rides++;
    }
    expect(rides).toBeGreaterThanOrEqual(3);
  }, 60_000);
});

describe('behind the passage', () => {
  const STAGE: Record<Exclude<RouteId, 'den' | 'arena'>, string> = { gate1: 'quest_started supplies entered_mines learned_switch', collapse: 'quest_started entered_mines gate1_open learned_switch seen_upper clue_claws clue_note', camp: 'quest_started entered_mines gate1_open learned_switch clue_claws clue_note gate2_open seen_camp', intake: 'quest_started entered_mines gate1_open learned_switch clue_claws clue_note gate2_open miner_rescued camp_secured seen_grotto seen_water', brake: 'quest_started entered_mines gate1_open learned_switch clue_claws clue_note gate2_open miner_rescued camp_secured seen_grotto seen_water ww_pin ww_flow', chasm: 'quest_started entered_mines gate1_open learned_switch clue_claws clue_note gate2_open miner_rescued camp_secured seen_grotto seen_water ww_pin ww_flow ww_brake ww_power lift_on seen_chasm', relic: 'quest_started entered_mines gate1_open learned_switch clue_claws clue_note gate2_open miner_rescued camp_secured seen_grotto seen_water ww_pin ww_flow ww_brake ww_power lift_on seen_chasm chasm_open chasm_crossed seen_workshop' };
  const at = (h: HeroId, flags: string): Sim => { const s = begin(h); s.flags.clear(); for (const f of flags.split(' ')) s.flags.add(f); return s; };
  it('every pair is shown the thing itself, by name, with a trail that ends there', () => {
    const bad: string[] = []; let n = 0;
    for (const h of HERO) for (const id of Object.keys(STAGE) as (keyof typeof STAGE)[]) {
      const s = at(h, STAGE[id]), c = s.comp, g = GOALS[id]!, i = INTERACTS.find((x) => x.id === g.id)!, r = ROUTES[id][c.def.id], end = r[r.length - 1], where = `${id} ${h}`; const first = s.story.goal(); if (!first || first.route !== id) { bad.push(`${where}: no goal, step ${s.story.step.id}`); continue; }
      put(c, { x: r[0][0], y: r[0][1], z: r[0][2] }); tick(s, {}); if (s.story.goal()!.through) bad.push(`${where}: through before setting out`);
      put(c, { x: end[0], y: end[1], z: end[2] }); for (let k = 0; k < 20; k++) tick(s, {}); const o = s.objective(), t = s.story.trail(), last = t[t.length - 1]; n++;
      if (!s.story.goal()!.through) { bad.push(`${where}: not through at the far end`); continue; } if (Math.hypot(o.at.x - i.p[0], o.at.z - i.p[2]) > 0.1) bad.push(`${where}: marks something else`); if (!o.hint) bad.push(`${where}: says nothing`); if (/\{\w\}/.test(o.text + o.hint)) bad.push(`${where}: ${o.text}`);
      if (!last || Math.hypot(last.x - i.p[0], last.z - i.p[2]) > 0.6) bad.push(`${where}: trail ends elsewhere`);
    }
    expect(bad).toEqual([]); expect(n).toBe(28);
  }, 60_000);
  it('the far ends of other passages are shut, and never the one just used', () => {
    for (const h of HERO) { const s = begin(h), c = s.comp; for (const q of SHUT) { const a = (q.yaw * Math.PI) / 180, d = s.phys.cast(q.p[0] - Math.sin(a) * 0.9, q.p[1] + 0.6, q.p[2] - Math.cos(a) * 0.9, Math.sin(a), 0, Math.cos(a), 1); if (q.who.includes(c.def.id)) expect(d, `${q.id} ${h}`).toBe(-1); else expect(d, `${q.id} ${h}`).toBeGreaterThan(-1); } }
  });
  it('whoever is on the wrong side of the rubble in an older save stands before it', () => {
    const s = begin('nyra'); const q = SHUT.find((x) => x.id === 'shut_collapse_f')!, r = ROUTES.collapse.fen, m = r[r.length - 2], d = JSON.parse(JSON.stringify(s.capture(0))); d.pos = [44, -8, -45]; d.compPos = m; d.control = 'companion'; d.order = 'stay'; s.load(parseSave(JSON.stringify(d))!); const out = s.nav.path('small', s.comp.p, { x: 44, y: -8, z: -45 }); expect(out.complete && !out.blocked, q.id).toBe(true);
  });
});

describe('told once and shown to the end', () => {
  it('whoever is knocked down sinks to the ground instead of freezing in the first moment of it', () => {
    for (const h of HERO) { const s = begin(h); s.switchTo('human', true); for (let i = 0; i < 5; i++) tick(s, {}); s.combat.hurt(s.hero, 9999, null, { env: true }); expect(s.hero.mode).toBe('downed'); const t0 = s.hero.action?.t ?? 0; for (let i = 0; i < 45; i++) tick(s, {}); if (s.hero.mode === 'downed') expect((s.hero.action?.t ?? 99) - t0).toBeGreaterThan(0.6); }
  });
  it('an arrow does not stop anybody from helping the other up, a heavy blow does', () => {
    for (const [dmg, poise, up] of [[6, 24, true], [6, 90, false]] as const) {
      const s = begin('nyra'); s.switchTo('human', true); const at = s.nav.nearest('human', { x: 40, y: -19, z: -97 }, 3)!; put(s.hero, at); put(s.comp, { x: at.x + 0.9, y: at.y, z: at.z }); s.combat.hurt(s.comp, 9999, null, { env: true }); for (let i = 0; i < 20; i++) tick(s, {}); expect(s.comp.mode).toBe('downed'); s.comp.downT = 99;
      tick(s, { interact: true }); for (let i = 0; i < 40; i++) tick(s, {}); s.combat.hurt(s.hero, dmg, null, { poise }); for (let i = 0; i < 70; i++) tick(s, {}); expect(s.comp.alive).toBe(up);
    }
  });
  it('the way to the Waterworks is one instruction all over the grotto, and changes once at their door', () => {
    for (const h of HERO) {
      const s = begin(h, 'seen_grotto'); s.switchTo('human', true); const said = new Set<string>(); let was = '', turns = 0;
      const hear = (x: number, y: number, z: number): void => { const at = s.nav.nearest('human', { x, y, z }, 4); if (!at) return; put(s.hero, at); tick(s, {}); const o = s.objective().text; said.add(o); if (o !== was) turns++; was = o; };
      for (let k = 0; k < 4; k++) for (const z of [-84, -87, -89, -92, -96, -90, -86]) hear(38 - k * 3, -19, z); expect(said.size).toBe(1);
      for (const x of [24, 18, 14, 10, 7, 4, 7, 10, 12]) hear(x, -21, -101); expect(turns).toBe(2);
    }
  });
});
