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
  it('one leap from the dark brings down what has not noticed it', () => {
    let kills = 0, reached = 0, noticed = 0;
    for (const kind of ['skitterer', 'goblin']) for (let k = 0; k < 5; k++) { const s = begin('nyra'), e = prey(s, kind, k), hp = e.hp, r = stalk(s, e, Math.PI, 7, true); if (e.hp < hp) reached++; if (!e.alive) kills++; if (r.noticed) noticed++; }
    expect(reached).toBeGreaterThan(5); expect(kills).toBeGreaterThanOrEqual(reached - 1); expect(noticed).toBeLessThanOrEqual(2);
  }, 60_000);
  it('only the panther can: the others have no such opening', () => { for (const h of ['kael', 'bram', 'elara'] as const) expect(begin(h).comp.prowl?.opening ?? null).toBeNull(); });
  it('leaps onto the back of an orc, tears at it, and gets away unhurt', () => {
    const posts = SPAWNS.filter((x) => x.kind === 'orc').length, near: string[] = []; let rides = 0;
    for (let k = 0; k < posts; k++) for (const from of [1.5, -1.5]) {
      const s = begin('nyra'), e = prey(s, 'orc', k), c = s.comp, hp = e.hp, mine = c.hp, side = s.nav.nearest('small', { x: e.p.x + Math.sin(e.yaw + from) * 3.4, y: e.p.y, z: e.p.z + Math.cos(e.yaw + from) * 3.4 }, 2.5)!; put(c, side, yawTo(side, e.p)); put(s.hero, { x: -26, y: -6, z: -34 }); let on = 0, off = -1, max = 0;
      for (let i = 0; i < 480 && !(off >= 0 && i > off + 30); i++) {
        const r = c.prowl!.ride; if (r?.on) { on++; max = Math.max(max, dist(c.p, { x: e.p.x - Math.sin(e.yaw) * SEATS.orc.back, y: e.p.y + SEATS.orc.h, z: e.p.z - Math.cos(e.yaw) * SEATS.orc.back })); } else if (on && off < 0 && c.body.grounded) { off = i; if (distXZ(c.p, e.p) < 2.5) near.push(`post ${k} from ${from}: down ${distXZ(c.p, e.p).toFixed(1)} m away`); }
        tick(s, { my: on && off < 0 ? 0 : 1, camYaw: on ? yawTo(e.p, c.p) : yawTo(c.p, e.p), heavy: !on && !!c.prowl!.opening && i % 2 === 0 });
      }
      if (!on) continue; rides++; expect(on).toBeGreaterThan(60); expect(max).toBeLessThan(0.35); expect(hp - e.hp).toBeGreaterThan(60); expect(off).toBeGreaterThan(0); expect(c.hp, `post ${k}`).toBe(mine); if (distXZ(c.p, e.p) < 3.5) near.push(`post ${k} from ${from}: only ${distXZ(c.p, e.p).toFixed(1)} m away after half a second`);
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
