/** The wolf's own ways: whatever is small is hauled off by the neck, whatever is big is held by the arm while his partner strikes. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { hatch } from '../../src/sim/ambush.ts';
import { Enemy, type Foe } from '../../src/sim/enemy.ts';
import type { SimEvent } from '../../src/sim/events.ts';
import { emptyInput, type PlayerInput } from '../../src/sim/input.ts';
import { dist, distXZ, yawTo, type Vec3 } from '../../src/sim/math.ts';
import { Orc } from '../../src/sim/orc.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import { Warden } from '../../src/sim/warden.ts';
import { ARENA, SPAWNS, type Spawn } from '../../src/world/entities.ts';
import { loadWorld } from '../world.ts';

let world: SimWorld, sim: Sim | null = null; beforeAll(async () => { world = await loadWorld(); }); afterEach(() => { sim?.dispose(); sim = null; });
const begin = (on: 'human' | 'companion' = 'companion', h: 'kael' | 'bram' = 'kael'): Sim => {
  sim?.dispose(); const s = (sim = new Sim(world, h)); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL(`../fixtures/${h}.json`, import.meta.url), 'utf8')).quest_complete))!); s.order = on === 'human' ? 'follow' : 'stay'; s.switchTo(on, true); for (const f of s.foes) f.dispose(); s.foes.length = 0; s.drain(); return s;
};
const tick = (s: Sim, i: Partial<PlayerInput> = {}): SimEvent[] => { s.cine = null; s.dialogue = null; (s as unknown as { spawnT: number }).spawnT = 1e9; s.tick({ ...emptyInput(), ...i }); return s.drain(); };
const put = (a: Sim['comp'] | Sim['hero'] | Foe, p: Vec3, yaw = 0): void => { a.body.teleport(p.x, p.y + 0.05, p.z); a.vel.x = a.vel.y = a.vel.z = 0; a.yaw = a.prevYaw = yaw; Object.assign(a.prev, a.p); };
/** Level ground with room all round: the floor of the Warden's hall. */
const FIELD: Vec3 = { x: ARENA.c[0], y: ARENA.c[1], z: ARENA.c[2] };
const make = (s: Sim, kind: string, at = FIELD): Foe => { const q = { ...SPAWNS.find((x) => x.kind === kind && x.group !== 'ambush')!, hidden: false, p: [at.x, at.y, at.z] } as Spawn, e = hatch(q, s.phys); s.foes.push(e); return e; };
const near = (s: Sim, p: Vec3, a: number, d: number): Vec3 => s.nav.nearest('small', { x: p.x + Math.sin(a) * d, y: p.y, z: p.z + Math.cos(a) * d }, 2) ?? p;
/** Somebody small between him and his partner, wide awake. */
const meet = (s: Sim, kind: string, at = FIELD, a = 0, d = 2.6): Foe => { const e = make(s, kind, at), o = near(s, at, 0, 0); put(e, o, a); put(s.comp, near(s, o, a, d), a + Math.PI); put(s.hero, near(s, o, a, d + 1.2), a + Math.PI); (e as Enemy).alarm(s, s.hero, false); return e; };
const warden = (s: Sim): Warden => { const b = new Warden(s.phys); s.foes.push(b); (s as unknown as { warden: Warden }).warden = b; s.temp.add('boss_on'); b.asleep = false; return b; };

describe('small ones', () => {
  it.each(['skitterer', 'goblin', 'raider', 'stalker', 'thornshot', 'pothelm'])('hauls a %s away from Kael, shakes it, and springs back unharmed', (kind) => {
    for (const a of [0, 1.57, 3.14, 4.71]) {
      const s = begin(), e = meet(s, kind, FIELD, a), c = s.comp, hp = c.hp, e0 = e.hp, k0 = { ...s.hero.p }, d0 = distXZ(e.p, k0); let on = 0, blows = 0, bites = 0, last = e.hp, far = 0;
      for (let i = 0; i < 300; i++) { put(s.hero, k0, a + Math.PI); const o = c.prowl!.opening; tick(s, { camYaw: yawTo(c.p, e.p), heavy: !on && !!o && i % 2 === 0 }); if (c.prowl!.ride?.on) { on++; far = distXZ(e.p, k0); if (e.action?.atk) blows++; if (e.hp < last) bites++; } last = e.hp; if (on && !c.prowl!.ride && !c.busy) break; }
      const what = `${kind} from ${a}`; expect(on, what).toBeGreaterThan(30); expect(blows, what).toBe(0); expect(far - d0, what).toBeGreaterThan(1.5); expect(bites, what).toBeGreaterThanOrEqual(2); expect(c.hp, what).toBe(hp); expect(e0 - e.hp, what).toBeGreaterThan(35); expect(distXZ(c.p, e.p), what).toBeGreaterThan(2); expect(e.caught, what).toBeNull(); expect(c.mode).toBe('ground');
    }
  });
  it('whoever has been dragged lies dazed for a moment, and then goes for the wolf', () => {
    const s = begin(), e = meet(s, 'stalker') as Enemy, c = s.comp, k0 = { ...s.hero.p }; e.hp = e.maxHp = 400; let was = false; for (let i = 0; i < 300 && !(was && !c.prowl!.ride); i++) { put(s.hero, k0); tick(s, { camYaw: yawTo(c.p, e.p), heavy: !was && !!c.prowl!.opening && i % 2 === 0 }); if (c.prowl!.ride?.on) was = true; }
    expect(was).toBe(true); expect(e.alive).toBe(true); expect(e.stagger).toBeGreaterThan(1); expect(e.target).toBe(c); expect(e.action?.name).toBe('stagger');
  });
  it('goes where it is steered, stops short of walls and edges, and nobody falls', () => {
    const spots: Vec3[] = [{ x: 39, y: -2.6, z: -46.6 }, { x: -24, y: -21, z: -106 }, { x: 50, y: -18.95, z: -97 }]; let n = 0;
    for (const at of spots) for (let k = 0; k < 6; k++) {
      const s = begin(), a = k * 1.047, e = meet(s, k % 2 ? 'goblin' : 'skitterer', at, a, 1.9), c = s.comp; s.god = true; let on = 0, fall = 0, apart = 0, run = 0; e.hp = e.maxHp = 900;
      for (let i = 0; i < 200; i++) { tick(s, { camYaw: on ? a * 2 : yawTo(c.p, e.p), my: on ? 1 : 0, heavy: !on && !!c.prowl!.opening && i % 2 === 0 }); if (c.prowl!.ride?.on) { on++; apart = Math.max(apart, distXZ(c.p, e.p)); } else if (on && !c.busy) break; if (on) { const up = [c, e].some((q) => q.p.y - s.phys.ground(q.p.x, q.p.y, q.p.z, 0.3, 9) > 0.45); run = up ? run + 1 : 0; fall = Math.max(fall, run); } }
      if (!on) continue; n++; expect(fall, `${at.x} ${k}`).toBeLessThan(12); expect(apart, `${at.x} ${k}`).toBeLessThan(2.2);
    } expect(n).toBeGreaterThan(10);
  });
  it('the others have no such jaws', () => { const s = begin('companion', 'bram'); meet(s, 'goblin'); for (let i = 0; i < 20; i++) tick(s); expect(s.comp.prowl!.opening).toBeNull(); tick(s, { heavy: true }); expect(s.comp.prowl!.ride).toBeNull(); });
});

describe('big ones', () => {
  const hold = (s: Sim, e: Foe, from: number, each?: () => void): { on: number; blows: number; left: number } => {
    const c = s.comp; put(c, near(s, e.p, e.yaw + from, 4), e.yaw + from + Math.PI); let on = 0, blows = 0, left = -1;
    for (let i = 0; i < 400; i++) { tick(s, { camYaw: yawTo(c.p, e.p), heavy: !on && !!c.prowl!.opening && i % 2 === 0 }); if (c.prowl!.ride?.on) { on++; if (e.action?.atk) blows++; each?.(); } else if (on && !c.busy) { left = distXZ(c.p, e.p); break; } }
    return { on, blows, left };
  };
  it('hangs on to the arm of an orc for two to three seconds, from wherever he comes, and is gone', () => {
    for (const from of [0, 1.2, -1.2, 2.4, -2.4, 3.14]) {
      const s = begin(), e = make(s, 'orc') as Orc, c = s.comp, hp = c.hp; put(e, near(s, FIELD, 0, 0), 0.4); put(s.hero, near(s, e.p, 0.4, 6)); e.alarm(s, s.hero, false); e.action = null; const r = hold(s, e, from);
      expect(r.on / 60, `from ${from}`).toBeGreaterThan(2); expect(r.on / 60, `from ${from}`).toBeLessThan(3); expect(r.blows, `from ${from}`).toBe(0); expect(r.left, `from ${from}`).toBeGreaterThan(2.6); expect(c.hp, `from ${from}`).toBe(hp); expect(e.caught).toBeNull();
    }
  });
  it('blows struck meanwhile count for more, and none of them glances off the axe', () => {
    const worth = (held: boolean): number => { const s = begin(), e = make(s, 'orc') as Orc; put(e, near(s, FIELD, 0, 0), 0); e.alarm(s, s.hero, false); e.action = null; if (held) e.seize(s, s.comp, 'arm', 2); else e.guarding = true; const from = { x: e.p.x, y: e.p.y, z: e.p.z + 2 }; return e.take(s, 20, 10, 0, s.hero, from).dmg; };
    expect(worth(true)).toBeCloseTo(30, 0); expect(worth(false)).toBeLessThan(8);
  });
  it('holds the Warden as well, whose sealed stone gives a little while he does', () => {
    const s = begin(), b = warden(s); put(s.hero, near(s, b.p, 0, 9)); s.god = true; const r = hold(s, b, 0.6); expect(r.on / 60).toBeGreaterThan(2); expect(r.blows).toBe(0); expect(r.left).toBeGreaterThan(3);
    b.caught = { by: s.comp, how: 'arm' }; Object.assign(b, { invuln: 0, phase_: 2 }); const held = b.take(s, 100, 0, 0, s.hero, s.hero.p).dmg; b.caught = null; const not = b.take(s, 100, 0, 0, s.hero, s.hero.p).dmg; expect(held).toBeGreaterThan(not * 2); expect(held).toBeLessThan(60);
  });
  it('lets go at a word, when his partner calls him elsewhere, and when a game is loaded', () => {
    for (const how of ['jump', 'respawn', 'load'] as const) {
      const s = begin(), e = make(s, 'orc') as Orc, c = s.comp; put(e, near(s, FIELD, 0, 0), 0); put(s.hero, near(s, e.p, 0, 5)); e.alarm(s, s.hero, false); e.action = null; put(c, near(s, e.p, -1, 3), 2.14); for (let i = 0; i < 90 && !c.prowl!.ride?.on; i++) tick(s, { camYaw: yawTo(c.p, e.p), heavy: !!c.prowl!.opening && i % 2 === 0 }); expect(c.prowl!.ride?.on, how).toBe(true); for (let i = 0; i < 24; i++) tick(s);
      if (how === 'jump') tick(s, { jump: true }); else if (how === 'respawn') s.respawn(); else s.load(parseSave(JSON.stringify(s.capture(0)))!); expect(c.prowl!.ride, how).toBeNull(); expect(s.comp.prowl!.ride, how).toBeNull(); expect(e.caught, how).toBeNull(); for (let i = 0; i < 60; i++) tick(s); expect(s.comp.mode, how).toBe('ground');
    }
  });
});

describe('whoever he holds is taken out of the world', () => {
  it.each(['goblin', 'orc', 'pothelm', 'warbraid', 'skullmother', 'champion', 'longbow'])('%s: his jaws are empty, and he goes on', (kind) => {
    const s = begin(), e = make(s, kind), c = s.comp, o = near(s, FIELD, 0, 0); put(e, o, 0); put(s.hero, near(s, o, 0, 5)); (e as Enemy).alarm(s, s.hero, false); e.action = null; put(c, near(s, o, -1, 2.4), 2.14); for (let i = 0; i < 90 && !c.prowl!.ride?.on; i++) tick(s, { camYaw: yawTo(c.p, e.p), heavy: !!c.prowl!.opening && i % 2 === 0 }); expect(c.prowl!.ride?.on).toBe(true);
    e.dispose(); s.foes.length = 0; for (let i = 0; i < 120; i++) tick(s, { my: 1, camYaw: 0 }); expect(c.prowl!.ride).toBeNull(); expect(c.mode).toBe('ground'); expect(c.speed).toBeGreaterThan(2);
  });
});

describe('by himself, beside Kael', () => {
  it('drags off small ones that go for Kael, and holds an orc for him', () => {
    const got: Record<string, number> = { drag: 0, arm: 0 }, runs: Record<string, number> = { drag: 0, arm: 0 };
    for (const [kind, n] of [['goblin', 3], ['skitterer', 3], ['stalker', 3], ['orc', 4]] as const) for (let k = 0; k < n; k++) {
      const s = begin('human'), e = make(s, kind) as Enemy, how = kind === 'orc' ? 'arm' : 'drag'; put(e, near(s, FIELD, k, 1), 0); put(s.hero, near(s, e.p, k, 3)); put(s.comp, near(s, e.p, k + 0.5, 4)); e.alarm(s, s.hero, false); s.god = true; e.hp = e.maxHp = 900; runs[how]++;
      for (let i = 0; i < 900; i++) { tick(s, { camYaw: yawTo(s.hero.p, e.p) }); if (s.comp.prowl!.ride?.on) { expect(s.comp.prowl!.ride.kind).toBe(how); got[how]++; break; } }
    }
    expect(got.drag).toBeGreaterThanOrEqual(runs.drag - 2); expect(got.arm).toBeGreaterThanOrEqual(runs.arm - 1);
  }, 60_000);
  it('Kael, left to himself, makes use of it', () => {
    const s = begin(), e = make(s, 'orc') as Orc, c = s.comp; s.order = 'follow'; put(e, near(s, FIELD, 0, 0), 0); put(s.hero, near(s, e.p, 0, 3)); e.alarm(s, s.hero, false); e.action = null; s.god = true; put(c, near(s, e.p, -1, 3), 2.14); let hits = 0, last = e.hp, on = 0, mine = 0;
    for (let i = 0; i < 400 && !(on && !c.prowl!.ride); i++) { const f = c.prowl!.ride?.beat ?? 0; tick(s, { camYaw: yawTo(c.p, e.p), heavy: !on && !!c.prowl!.opening && i % 2 === 0 }); if (c.prowl!.ride?.on) { on++; if (e.hp < last) { if ((c.prowl!.ride.beat) !== f) mine++; else hits++; } } last = e.hp; }
    expect(on).toBeGreaterThan(100); expect(mine).toBe(4); expect(hits).toBeGreaterThanOrEqual(2);
  });
});
