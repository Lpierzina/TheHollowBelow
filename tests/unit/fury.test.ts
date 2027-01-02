/** The badger's own ways: whoever has been stunned gets a storm of claws and teeth, the big ones are crawled all over; his growl turns every back to Bram; and he is hard to hit, hard to hurt and soon up again. */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { hatch } from '../../src/sim/ambush.ts';
import { Enemy, type Foe } from '../../src/sim/enemy.ts';
import type { SimEvent } from '../../src/sim/events.ts';
import { emptyInput, type PlayerInput } from '../../src/sim/input.ts';
import { angDiff, dist, distXZ, yawTo, type Vec3 } from '../../src/sim/math.ts';
import { crawls, spot, track } from '../../src/sim/crawl.ts';
import { Orc } from '../../src/sim/orc.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import { Warden } from '../../src/sim/warden.ts';
import { ARENA, SPAWNS, type Spawn } from '../../src/world/entities.ts';
import { rock } from '../../src/world/sdf.ts';
import { loadWorld } from '../world.ts';

let world: SimWorld, sim: Sim | null = null; beforeAll(async () => { world = await loadWorld(); }); afterEach(() => { sim?.dispose(); sim = null; });
const begin = (on: 'human' | 'companion' = 'companion', h: 'kael' | 'bram' = 'bram'): Sim => {
  sim?.dispose(); const s = (sim = new Sim(world, h)); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL(`../fixtures/${h}.json`, import.meta.url), 'utf8')).quest_complete))!); s.order = on === 'human' ? 'follow' : 'stay'; s.switchTo(on, true); for (const f of s.foes) f.dispose(); s.foes.length = 0; s.drain(); return s;
};
const tick = (s: Sim, i: Partial<PlayerInput> = {}): SimEvent[] => { s.cine = null; s.dialogue = null; (s as unknown as { spawnT: number }).spawnT = 1e9; s.tick({ ...emptyInput(), ...i }); return s.drain(); };
const put = (a: Sim['comp'] | Sim['hero'] | Foe, p: Vec3, yaw = 0): void => { a.body.teleport(p.x, p.y + 0.05, p.z); a.vel.x = a.vel.y = a.vel.z = 0; a.yaw = a.prevYaw = yaw; Object.assign(a.prev, a.p); };
/** Level ground with room all round: the floor of the Warden's hall. */
const FIELD: Vec3 = { x: ARENA.c[0], y: ARENA.c[1], z: ARENA.c[2] };
const make = (s: Sim, kind: string, at = FIELD): Foe => { const q = { ...SPAWNS.find((x) => x.kind === kind && x.group !== 'ambush')!, hidden: false, p: [at.x, at.y, at.z] } as Spawn, e = hatch(q, s.phys); s.foes.push(e); return e; };
const near = (s: Sim, p: Vec3, a: number, d: number): Vec3 => s.nav.nearest('small', { x: p.x + Math.sin(a) * d, y: p.y, z: p.z + Math.cos(a) * d }, 2) ?? p;
const warden = (s: Sim): Warden => { const b = new Warden(s.phys); s.foes.push(b); (s as unknown as { warden: Warden }).warden = b; s.temp.add('boss_on'); b.asleep = false; return b; };

const crawlable = (k: string): boolean => crawls(k);
const swings = (f: Foe): boolean => !!f.action?.atk;
const ride = (s: Sim): string => (s.comp.prowl?.ride?.on ? s.comp.prowl.ride.kind : '');
const stun = (f: Foe, t: number): void => { if (f instanceof Enemy) f.reel(t); else { f.stagger = t; f.begin('stagger', t); } };
/** Stands before somebody stunned for so long, and goes for him. */
const meet = (s: Sim, kind: string, a = 0, d = 2.6, t = 2): Foe => { const e = kind === 'warden' ? warden(s) : make(s, kind), o = near(s, FIELD, 0, 0); put(e, o, 0.3); put(s.comp, near(s, o, a, d + e.radius), yawTo(near(s, o, a, d + e.radius), o)); put(s.hero, near(s, o, a + 2.5, 7)); if (e instanceof Enemy) e.alarm(s, s.hero, false); e.action = null; stun(e, t); return e; };
interface Run { on: number; kind: string; beats: number; lost: number; far: number; end: number; hurt: number; blows: number; off: number; gap: number }
const go = (s: Sim, e: Foe, press: Partial<PlayerInput> = { heavy: true }): Run => {
  const c = s.comp, r: Run = { on: 0, kind: '', beats: 0, lost: 0, far: 0, end: 0, hurt: 0, blows: 0, off: 0, gap: 0 }, hp = e.hp, mine = c.hp; let was = false;
  for (let i = 0; i < 300; i++) {
    const q = c.prowl!.ride; tick(s, { camYaw: yawTo(c.p, e.p), ...(i < 90 && !was && c.prowl!.opening && i % 2 === 0 ? press : {}) }); const n = c.prowl!.ride; if (n) { was = true; r.kind = n.kind; r.beats = Math.max(r.beats, n.beat); if (n.on) { r.on++; r.far = Math.max(r.far, distXZ(c.p, e.p) - e.radius); } }
    if (e.action?.atk && was && n) r.blows++; if (was && q && !n) { r.end = i; r.lost = hp - e.hp; } if (r.end && i > r.end + 55) break;
  }
  r.off = distXZ(c.p, e.p) - e.radius; r.hurt = mine - c.hp; return r;
};

describe('whoever is stunned', () => {
  it.each(['goblin', 'raider', 'skitterer', 'stalker', 'thornshot', 'pothelm', 'warbraid', 'skullmother', 'champion', 'longbow'])('%s: nine blows from three sides, and he is off again unhurt', (kind) => {
    for (const a of [0, 1.6, 3.1, -1.6]) {
      const s = begin(), e = meet(s, kind, a); e.hp = e.maxHp = 900; const r = go(s, e), at = `${kind} from ${a}`; expect(r.kind, at).toBe('maul'); expect(r.beats, at).toBe(9); expect(r.on / 60, at).toBeGreaterThan(1.5); expect(r.on / 60, at).toBeLessThan(2.1);
      expect(r.lost, at).toBeGreaterThan(60); expect(r.far, at).toBeLessThan(1); expect(r.blows, at).toBe(0); expect(r.hurt, at).toBeLessThanOrEqual(0); expect(r.off, at).toBeGreaterThan(1.5); expect(s.comp.mode).toBe('ground');
    }
  });
  it('on the ramp in the chasm, uphill, downhill and across: never under the floor', () => {
    const bad: string[] = []; let rides = 0; for (const kind of ['warbraid', 'goblin']) for (const [x, z] of [[-64, -127.8], [-63, -127.8], [-62, -128], [-65, -127.6]]) for (let a = 0; a < 6; a++) {
      const s = begin(), e = make(s, kind, { x, y: -30, z }), o = s.nav.nearest('small', { x, y: -31, z }, 2)!; put(e, o, a); put(s.comp, near(s, o, a * 1.05, 2), yawTo(near(s, o, a * 1.05, 2), o)); put(s.hero, near(s, o, a + 2.5, 7)); if (e instanceof Enemy) e.alarm(s, s.hero, false); e.action = null; stun(e, 2); let deep = 0, on = false; for (let i = 0; i < 150; i++) { tick(s, { camYaw: yawTo(s.comp.p, e.p), heavy: !!s.comp.prowl!.opening && i < 90 && i % 2 === 0 && !on }); on ||= !!s.comp.prowl!.ride?.on; deep = Math.max(deep, rock(s.comp.p.x, s.comp.p.y + s.comp.height / 2, s.comp.p.z)); } if (on) rides++; if (deep > 0.45) bad.push(`${kind} ${x} ${z} ${a} ${deep.toFixed(2)}`);
    } expect(bad).toEqual([]); expect(rides).toBeGreaterThan(20);
  }, 30000);
  it('small ones do not live through it', () => { for (const kind of ['goblin', 'raider', 'skitterer']) { const s = begin(), e = meet(s, kind); go(s, e); expect(e.alive, kind).toBe(false); } });
  it.each(['orc', 'warden', 'crawler'])('%s: he crawls all over it, and leaps off', (kind) => {
    for (const a of [0, 1.6, 3.1, -1.6]) {
      const s = begin(), e = meet(s, kind, a); if (kind !== 'warden') e.hp = e.maxHp = 2000; const seen: Vec3[] = [], c = s.comp, at = `${kind} from ${a}`; const hp = c.hp, was = e.hp; let on = 0, top = 0, blows = 0, left = -1, air = 0; const act = (): string => (e.action?.atk ? e.action.name : '');
      for (let i = 0; i < 360 && (left < 0 || i < left + 70); i++) {
        tick(s, { camYaw: yawTo(c.p, e.p), heavy: left < 0 && !on && !!c.prowl!.opening && i % 2 === 0 }); const q = c.prowl!.ride;
        if (q?.on) { on++; expect(q.kind, at).toBe('crawl'); expect(c.mode, at).toBe('climb'); top = Math.max(top, c.p.y - e.p.y); const S = Math.sin(e.yaw), C = Math.cos(e.yaw), x = c.p.x - e.p.x, z = c.p.z - e.p.z; seen.push({ x: x * C - z * S, y: c.p.y - e.p.y, z: x * S + z * C }); if (act()) blows++; } else if (on && left < 0) left = i; if (left >= 0 && c.mode === 'air') air++;
      }
      let way = 0; for (let i = 1; i < seen.length; i++) way += dist(seen[i], seen[i - 1]); expect(on / 60, at).toBeGreaterThan(2.3); expect(on / 60, at).toBeLessThan(3); expect(blows, at).toBe(0); expect(was - e.hp, at).toBeGreaterThan(70); expect(c.hp, at).toBeGreaterThanOrEqual(hp);
      const z = seen.map((p) => p.z), lo = Math.min(...z), hi = Math.max(...z); expect(hi - lo, `${at}: before it and behind it`).toBeGreaterThan(0.4); if (kind === 'warden') { const y = seen.map((p) => p.y); expect(Math.max(...y) - Math.min(...y), `${at}: up and down it`).toBeGreaterThan(1.5); } expect(way, at).toBeGreaterThan(kind === 'warden' ? 4 : kind === 'orc' ? 2 : 1.3); if (kind !== 'crawler') expect(top, at).toBeGreaterThan(1.5);
      expect(air, at).toBeGreaterThan(8); expect(distXZ(c.p, e.p) - e.radius, at).toBeGreaterThan(1.3); expect(c.mode, at).toBe('ground');
    }
  });
  it('nobody who has his wits about him, nobody merely growled at, and nobody a second time at once', () => {
    for (const kind of ['goblin', 'orc']) {
      const s = begin(), e = meet(s, kind, 0, 2.6, 0.01), c = s.comp; for (let i = 0; i < 30; i++) { tick(s, { camYaw: yawTo(c.p, e.p) }); expect(c.prowl!.opening, kind).toBeNull(); }
      e.action = null; c.distract(s); expect(e.lured, kind).toBe(true); for (let i = 0; i < 30; i++) { tick(s, { camYaw: yawTo(c.p, e.p) }); expect(c.prowl!.opening, kind).toBeNull(); }
      const t = begin(), f = meet(t, kind); f.hp = f.maxHp = 2000; expect(go(t, f).beats).toBeGreaterThan(8); stun(f, 3); put(t.comp, near(t, f.p, 0, 3), yawTo(near(t, f.p, 0, 3), f.p)); for (let i = 0; i < 20; i++) { tick(t, { camYaw: yawTo(t.comp.p, f.p) }); expect(t.comp.prowl!.opening, kind).toBeNull(); }
    }
  });
  it('lets go at a word, when the world is changed under him, and when the other one is gone from it', () => {
    for (const kind of ['goblin', 'orc']) for (const how of ['jump', 'respawn', 'load', 'gone'] as const) {
      const s = begin(), e = meet(s, kind), c = s.comp, at = `${kind} ${how}`; e.hp = e.maxHp = 2000; for (let i = 0; i < 90 && !c.prowl!.ride?.on; i++) tick(s, { camYaw: yawTo(c.p, e.p), heavy: !!c.prowl!.opening && i % 2 === 0 }); const riding = (): boolean => !!s.comp.prowl!.ride?.on; expect(riding(), at).toBe(true); for (let i = 0; i < 20; i++) tick(s);
      if (how === 'jump') tick(s, { jump: true }); else if (how === 'respawn') s.respawn(); else if (how === 'load') s.load(parseSave(JSON.stringify(s.capture(0)))!); else { e.dispose(); s.foes.length = 0; }
      for (let i = 0; i < 90; i++) tick(s); expect(s.comp.prowl!.ride, at).toBeNull(); expect(s.comp.mode, at).toBe('ground'); expect(s.comp.extra.ride ?? 0, at).toBe(0); for (let i = 0; i < 60; i++) tick(s, { my: 1, camYaw: 0 }); expect(s.comp.speed, at).toBeGreaterThan(2);
    }
  });
  it('keeps to the floor and out of the walls, whatever stands behind whoever he is at', () => {
    for (const kind of ['orc', 'goblin']) for (let k = 0; k < 8; k++) {
      const s = begin(), a = (k / 8) * 6.283, R = s.phys.cast(FIELD.x, FIELD.y + 0.6, FIELD.z, Math.sin(a), 0, Math.cos(a), 40), o = near(s, FIELD, a, Math.max(2, R - 1)), e = make(s, kind), c = s.comp; put(e, o, a + Math.PI + 0.6); const q = near(s, o, a + Math.PI, 2.6); put(c, q, yawTo(q, o)); put(s.hero, near(s, FIELD, 0, 0)); (e as Enemy).alarm(s, s.hero, false); e.action = null; e.hp = e.maxHp = 3000; stun(e, 2); const r = go(s, e); expect(r.beats, `${kind} ${k}`).toBeGreaterThan(5);
      const n = s.nav.nearest('small', c.p, 0.6); expect(n && Math.abs(n.y - c.p.y) < 0.5, `${kind} ${k}: ${JSON.stringify(c.p)}`).toBe(true);
    }
  });
  it('on the Warden he stays on the side from which he is watched, and leaps off towards it', () => {
    for (const [cam, ahead] of [[Math.PI, true], [0, false]] as const) for (const a of [0, 1.6, 3.1, -1.6]) {
      const s = begin(), e = meet(s, 'warden', a), c = s.comp, at = `watched from ${ahead ? 'the front' : 'behind'}, he comes from ${a}`; let on = 0, good = 0; const n = { x: 0, y: 0, z: 0 }, p = { ...n };
      for (let i = 0; i < 300; i++) { const q = c.prowl!.ride; tick(s, { camYaw: e.yaw + cam, heavy: !on && !!c.prowl!.opening && i % 2 === 0 }); if (c.prowl!.ride?.on) { on++; spot('warden', c.extra.crawl, p, n); if (ahead ? n.z > -0.35 : n.z < 0.65) good++; } else if (on && q) break; }
      expect(on, at).toBeGreaterThan(130); expect(good / on, at).toBeGreaterThan(0.9);
    }
  });
  it('whoever he is on stays where it is, and can do no more than try to shake him off', () => {
    for (const kind of ['orc', 'crawler']) for (const a of [0, 2, -2]) {
      const s = begin(), e = meet(s, kind, a), c = s.comp, at = `${kind} from ${a}`; e.hp = e.maxHp = 3000; const o = { ...e.p }; let on = 0;
      for (let i = 0; i < 260; i++) { tick(s, { camYaw: yawTo(c.p, e.p), heavy: !on && !!c.prowl!.opening && i % 2 === 0 }); if (c.prowl!.ride?.on) { on++; expect(distXZ(o, e.p), at).toBeLessThan(0.6); expect(swings(e), at).toBe(false); if (kind === 'crawler') expect(e.stagger, at).toBeGreaterThan(0); } else if (on) break; } expect(on, at).toBeGreaterThan(130);
    }
  });
  it('the way over them lies on the skin of the models as they are now', () => {
    const now = execFileSync(process.execPath, ['--import', 'tsx', 'tools/check/crawl.ts'], { encoding: 'utf8', cwd: new URL('../..', import.meta.url) }); expect(now.trim(), 'run tools/check/crawl.ts again').toBe(readFileSync(new URL('../../src/data/crawl.ts', import.meta.url), 'utf8').trim());
  }, 60_000);
  it('the way over each of them is closed, and never jumps', () => {
    for (const kind of ['orc', 'warden', 'crawler']) { const t = track(kind), a = { x: 0, y: 0, z: 0 }, n = { ...a }, b = { ...a }; spot(kind, 0, a, n); for (let s = 0.02; s < t.len * 2; s += 0.02) { spot(kind, s, b, n); expect(dist(a, b), `${kind} ${s}`).toBeLessThan(0.07); expect(Math.hypot(n.x, n.y, n.z)).toBeCloseTo(1, 3); Object.assign(a, b); } }
  });
});

describe('his growl', () => {
  it.each(['goblin', 'raider', 'orc', 'stalker', 'warden', 'thornshot', 'pothelm', 'warbraid', 'skullmother', 'champion', 'longbow'])('%s turns to him, its back to Bram, and strikes at nobody for a while', (kind) => {
    const s = begin('human'), e = kind === 'warden' ? warden(s) : make(s, kind), o = near(s, FIELD, 0, 0); put(e, o, 0); put(s.hero, near(s, o, 0, 2.6 + e.radius), Math.PI); put(s.comp, near(s, o, Math.PI, 3.4 + e.radius), 0); if (e instanceof Enemy) e.alarm(s, s.hero, false); e.target = s.hero; e.action = null; s.order = 'stay'; s.god = true;
    if (e instanceof Warden) Object.assign(e, { phase_: 1 }); tick(s, { ability: true }); let calm = 0, turned = 0; for (let i = 0; i < 150; i++) { tick(s); if (swings(e)) break; calm++; if (!turned && Math.abs(angDiff(yawTo(e.p, s.comp.p), e.yaw)) < 0.5) turned = i; }
    expect(e.target).toBe(s.comp); expect(calm / 60).toBeGreaterThan(2.3); expect(turned / 60).toBeGreaterThan(0); expect(turned / 60).toBeLessThan(1.7); const k = e.take(s, 20, 0, 0, s.hero, s.hero.p); expect(k.crit).toBe(true); expect(k.dmg).toBeGreaterThan(24);
  });
  it('whoever is turned to him can still be stunned by Bram', () => {
    const s = begin('human'), e = make(s, 'goblin') as Enemy; put(e, near(s, FIELD, 0, 0), 0); e.hp = e.maxHp = 900; put(s.hero, near(s, e.p, 0, 2)); put(s.comp, near(s, e.p, 3, 3)); e.alarm(s, s.hero, false); e.action = null; s.order = 'stay'; tick(s, { ability: true }); tick(s); expect(e.lured).toBe(true); expect(e.dazed).toBe(false); e.take(s, 10, 40, 0, s.hero, s.hero.p); expect(e.dazed).toBe(true);
  });
  it('a growl from another one only draws the Warden on, as before', () => { const s = begin('companion', 'kael'), b = warden(s); put(b, near(s, FIELD, 0, 0)); b.distractBy(s, s.comp, 1.6); expect(b.heed).toBe(0); expect(b.target).toBe(s.comp); });
});

describe('hard to hit, and soon up again', () => {
  const beat = (h: 'bram' | 'kael', n: number): { lost: number; hit: number } => { const s = begin('companion', h), c = s.comp; let hit = 0, lost = 0; for (let i = 0; i < n; i++) { c.hp = c.maxHp; c.iframes = 0; c.stagger = 0; c.action = null; c.body.grounded = true; for (let k = 0; k < 75; k++) { c.hurt = 0; tick(s); } c.iframes = 0; const was = c.hp; s.hurtActor(c, 20, null, { from: { x: c.p.x + 1, y: c.p.y, z: c.p.z } }); if (c.hp < was) { hit++; lost += was - c.hp; } } return { lost: lost / Math.max(hit, 1), hit: hit / n }; };
  it('now and then a blow finds nothing, and the others hurt him less', () => { const b = beat('bram', 90), k = beat('kael', 20); expect(k.hit).toBe(1); expect(b.hit).toBeGreaterThan(0.5); expect(b.hit).toBeLessThan(0.9); expect(b.lost).toBeCloseTo(k.lost * 0.85, 1); });
  it('a light blow does not stop him', () => { for (const [h, name] of [['bram', null], ['kael', 'hit']] as const) { const s = begin('companion', h), c = s.comp; for (let i = 0; i < 40; i++) tick(s); c.iframes = 0; Object.assign(c, { slipCd: 9 }); s.hurtActor(c, 8, null, { poise: 18, from: { x: c.p.x + 1, y: c.p.y, z: c.p.z } }); expect(c.hp).toBeLessThan(c.maxHp); expect(c.action?.name ?? null, h).toBe(name); } });
  it('beaten, he is up again in eight seconds with two thirds of his strength; the wolf lies there for fourteen', () => {
    const up = (h: 'bram' | 'kael'): [number, number] => { const s = begin('human', h), c = s.comp; s.order = 'stay'; s.hurtActor(c, 9999, null, { env: true }); expect(c.mode).toBe('downed'); let i = 0; while (c.mode === 'downed' && i < 1200) { tick(s); i++; } return [i / 60, c.hp / c.maxHp]; };
    const [t, k] = up('bram'), [T] = up('kael'); expect(t).toBeGreaterThan(3.5); expect(t).toBeLessThan(8.3); expect(k).toBeGreaterThan(0.6); expect(T / t).toBeGreaterThan(1.6);
  });
  it('wounds close by themselves once he is left alone', () => { const s = begin('human'), c = s.comp; s.order = 'stay'; c.hp = 40; c.hurt = 0; const fight = (n: number): void => { for (let i = 0; i < n; i++) { s.combatT = 5; tick(s); } }; fight(180); expect(c.hp).toBe(40); fight(660); expect(c.hp).toBeGreaterThan(55); expect(c.hp).toBeLessThan(65); });
});

describe('by himself, beside Bram', () => {
  it('is on whoever Bram has stunned at once, and growls when they crowd Bram', () => {
    const got = { maul: 0, crawl: 0 }, want = { maul: 0, crawl: 0 }; let waits = 0;
    for (const kind of ['goblin', 'stalker', 'orc', 'crawler', 'pothelm', 'champion']) for (let k = 0; k < 3; k++) {
      const s = begin('human'), e = make(s, kind) as Enemy, how = crawlable(kind) ? 'crawl' : 'maul'; put(e, near(s, FIELD, 0, 0), 0); put(s.hero, near(s, e.p, k, 2)); put(s.comp, near(s, e.p, k + 1.5, 3.4)); e.alarm(s, s.hero, false); e.action = null; e.hp = e.maxHp = 2000; s.god = true; for (let i = 0; i < 20; i++) tick(s); if (ride(s)) continue; e.reel(e.def.staggerTime); want[how]++;
      for (let i = 0; i < 120; i++) { tick(s); if (ride(s)) { expect(ride(s)).toBe(how); got[how]++; waits += i / 60; break; } }
    }
    expect(got.maul).toBeGreaterThanOrEqual(want.maul - 1); expect(got.crawl).toBeGreaterThanOrEqual(want.crawl - 1); expect(waits / (got.maul + got.crawl)).toBeLessThan(1);
    let growls = 0; for (let k = 0; k < 4; k++) { const s = begin('human'); s.god = true; const pack = [0, 1].map((i) => { const e = make(s, 'skitterer') as Enemy; put(e, near(s, FIELD, i * 2 + k, 1), 0); e.hp = e.maxHp = 900; return e; }); put(s.hero, near(s, FIELD, 0, 0)); put(s.comp, near(s, FIELD, 1, 2.5)); for (const e of pack) e.alarm(s, s.hero, false); for (let i = 0; i < 600; i++) { const ev = tick(s); for (const e of pack) { e.target = s.hero; } if (ev.some((x) => x.t === 'sfx' && x.id === 'growl')) { growls++; expect(s.comp.distractCd).toBeLessThan(3.1); break; } } } expect(growls).toBeGreaterThanOrEqual(3);
  }, 60_000);
  it('Bram, left to himself, stuns an orc often enough for the player to loose Bristle on it', () => {
    let furies = 0; for (let k = 0; k < 3; k++) { const s = begin(), e = make(s, 'orc') as Orc, c = s.comp; s.order = 'follow'; put(e, near(s, FIELD, 0, 0), 0); put(s.hero, near(s, e.p, 0, 2.6)); put(c, near(s, e.p, 2, 3.4), yawTo(near(s, e.p, 2, 3.4), e.p)); e.alarm(s, s.hero, false); e.hp = e.maxHp = 3000; s.god = true; for (let i = 0; i < 1800; i++) { tick(s, { camYaw: yawTo(c.p, e.p), heavy: !!c.prowl!.opening && i % 2 === 0, ability: i % 60 === 30 && !e.dazed }); if (c.prowl!.ride?.on) { furies++; break; } } } expect(furies).toBeGreaterThanOrEqual(2);
  }, 60_000);
});
