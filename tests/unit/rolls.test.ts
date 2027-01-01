/** What each adventurer's roll promises: how far, how safe, what it does to creatures, and where it stops. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { parseSettings } from '../../src/app/settings.ts';
import { HEROES } from '../../src/data/heroes.ts';
import { Enemy } from '../../src/sim/enemy.ts';
import { emptyInput, type PlayerInput } from '../../src/sim/input.ts';
import { distXZ, yawTo, type Vec3 } from '../../src/sim/math.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import type { HeroId } from '../../src/world/entities.ts';
import { REGIONS } from '../../src/world/layout.ts';
import { loadWorld } from '../world.ts';

const HERO: HeroId[] = ['kael', 'nyra', 'bram', 'elara'], AT = { x: 2.5, y: -0.32, z: 59 }, OPEN = Math.PI; // the lower square of the village, looking up the street
let world: SimWorld, sim: Sim | null = null; beforeAll(async () => { world = await loadWorld(); }); afterEach(() => { sim?.dispose(); sim = null; });
const at = (h: HeroId, step = 'quest_started'): Sim => { sim?.dispose(); sim = new Sim(world, h); sim.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL(`../fixtures/${h}.json`, import.meta.url), 'utf8'))[step]))); sim.order = 'stay'; put(sim, AT); run(sim, 20); return sim; };
const run = (s: Sim, n: number, i: Partial<PlayerInput> = {}): void => { for (let k = 0; k < n; k++) { s.tick({ ...emptyInput(), ...i }); s.drain(); } };
const put = (s: Sim, p: Vec3): void => { const h = s.hero; h.body.teleport(p.x, p.y + 0.04, p.z); h.vel.x = h.vel.y = h.vel.z = 0; h.action = null; h.airT = 0; h.stamina = h.maxStamina; Object.assign(h.prev, h.p); };
/** Rolls once and lets it finish. Returns how far it went and for how many ticks it lasted. */
const roll = (s: Sim, yaw: number, i: Partial<PlayerInput> = { my: 1 }, each?: () => void): { far: number; ticks: number } => { const p = { ...s.hero.p }; run(s, 1, { ...i, camYaw: yaw, dodge: true }); expect(s.hero.action?.name).toBe('dodge'); let ticks = 1; for (; s.hero.action?.name === 'dodge' && ticks < 120; ticks++) { each?.(); run(s, 1); } return { far: distXZ(s.hero.p, p), ticks }; };
const beast = (s: Sim, d: number, yaw = OPEN, kind: 'skitterer' | 'stalker' = 'stalker'): Enemy => { const e = new Enemy({ id: 'test', kind, p: [s.hero.p.x + Math.sin(yaw) * d, s.hero.p.y, s.hero.p.z + Math.cos(yaw) * d], region: 'stonehaven' } as unknown as ConstructorParameters<typeof Enemy>[0], s.phys); s.foes.push(e); return e; };

describe('every roll', () => {
  it.each(HERO)('%s: covers ground, costs breath and shrugs off blows', (h) => {
    const s = at(h), d = HEROES[h].roll, before = s.hero.stamina, r = roll(s, OPEN); expect(r.far).toBeGreaterThan(3); expect(r.far).toBeLessThan(5.8); expect(Math.abs(r.ticks / 60 - d.time)).toBeLessThan(0.05); expect(s.hero.stamina).toBeLessThan(before);
    put(s, AT); const hp = s.hero.hp; run(s, 1, { my: 1, camYaw: OPEN, dodge: true }); run(s, 6); s.hurtActor(s.hero, 30, null, {}); expect(s.hero.hp).toBe(hp); run(s, 90); s.hurtActor(s.hero, 30, null, {}); expect(s.hero.hp).toBeLessThan(hp);
  });
  it.each(HERO)('%s: goes where the stick points, turns into it, and goes forward without one', (h) => {
    const s = at(h); for (const y of [OPEN, OPEN + 0.8, OPEN - 0.8]) { put(s, AT); run(s, 3); const p = { ...s.hero.p }; roll(s, y); const q = s.hero.p, a = Math.atan2(q.x - p.x, q.z - p.z); expect(Math.cos(a - y)).toBeGreaterThan(0.97); expect(Math.cos(s.hero.yaw - y)).toBeGreaterThan(0.95); }
    put(s, AT); run(s, 3); s.hero.yaw = OPEN; const p = { ...s.hero.p }; roll(s, 0, {}); expect(p.z - s.hero.p.z).toBeGreaterThan(3);
  });
  it.each(HERO)('%s: can be mashed for a minute without harm', (h) => { const s = at(h); s.god = true; for (let n = 0; n < 3600; n++) run(s, 1, { my: 1, camYaw: n / 40, dodge: n % 5 === 0, light: n % 23 === 0, jump: n % 37 === 0, guard: n % 90 > 70 }); expect(Number.isFinite(s.hero.p.x + s.hero.p.y + s.hero.p.z)).toBe(true); expect(s.hero.solid).toBeGreaterThanOrEqual(0); run(s, 60); expect(s.hero.solid).toBe(1); expect(s.stats.falls).toBe(0); });
});
describe('their differences', () => {
  it('Kael is back on his feet first and Nyra goes further than he does', () => { const t = Object.fromEntries(HERO.map((h) => [h, HEROES[h].roll.time])); expect(Math.min(...Object.values(t))).toBe(t.kael); const k = roll(at('kael'), OPEN).far, n = roll(at('nyra'), OPEN).far; expect(n).toBeGreaterThan(k + 1.2); });
  it('Kael can roll twice while Bram rolls once', () => { const s = at('kael'); run(s, 1, { my: 1, camYaw: OPEN, dodge: true }); let rolls = 1, was: unknown = s.hero.action; for (let n = 1; n < HEROES.bram.roll.time * 60; n++) { run(s, 1, { my: 1, camYaw: OPEN, dodge: n % 6 === 0 }); const a = s.hero.action as { name: string } | null; if (a?.name === 'dodge' && a !== was) { rolls++; was = a; } } expect(rolls).toBeGreaterThanOrEqual(2); });
  it('Bram rams creatures aside, once each, and comes out the other side', () => { const s = at('bram'), e = beast(s, 1.9), hp = e.hp, z = e.p.z; let most = 0, hits = 0, last = hp; roll(s, OPEN, { my: 1 }, () => { if (e.hp < last) { hits++; last = e.hp; } most = Math.max(most, e.stagger); }); expect(hits).toBe(1); expect(hp - e.hp).toBeGreaterThan(8); expect(most).toBeGreaterThan(0); expect(z - e.p.z).toBeGreaterThan(0.4); expect(Math.abs(e.p.x - s.hero.p.x), 'out of his path').toBeGreaterThan(0.9); expect(s.hero.p.z, 'past it').toBeLessThan(e.p.z - 0.8); });
  it.each(['kael', 'nyra', 'elara'] as const)('%s hurts nobody by rolling', (h) => { const s = at(h), e = beast(s, 1.9), hp = e.hp; roll(s, OPEN); expect(e.hp).toBe(hp); });
  it('facing an enemy without a direction, Bram goes at it and the others away from it', () => { for (const h of HERO) { const s = at(h), e = beast(s, 3.4), d = () => distXZ(s.hero.p, e.p); s.lockId = e.uid; const was = d(); run(s, 1, { dodge: true, camYaw: OPEN }); let near = was; for (let n = 0; n < 24; n++) { run(s, 1); near = Math.min(near, d()); } if (h === 'bram') expect(near, h).toBeLessThan(was - 1.2); else expect(d(), h).toBeGreaterThan(was + 0.8); } });
  it('Elara is gone for a moment, passes through a creature and never touches the ground between', () => { const s = at('elara'), e = beast(s, 2.4); let gone = 0; const r = roll(s, OPEN, { my: 1 }, () => { if (s.hero.solid === 0) gone++; }); expect(gone).toBeGreaterThan(3); expect(gone).toBeLessThan(10); expect(r.far).toBeGreaterThan(4.6); expect(s.hero.p.z).toBeLessThan(e.p.z - 1); expect(s.hero.solid).toBe(1); });
});
describe('Elara blinks', () => {
  it('only to places she could have walked to, from anywhere in the mountain', () => {
    const s = at('elara', 'quest_complete'); s.god = true; let n = 0, moved = 0; const seed = { v: 7 }, rnd = () => { seed.v = (seed.v * 16807) % 2147483647; return seed.v / 2147483647; }, bad: string[] = [];
    for (let k = 0; k < 9000 && n < 700; k++) {
      const b = REGIONS[k % REGIONS.length].box, g = s.nav.nearest('human', { x: b[0] + rnd() * (b[3] - b[0]), y: b[1] + rnd() * (b[4] - b[1]), z: b[2] + rnd() * (b[5] - b[2]) }, 2.5); if (!g) continue;
      for (const f of s.foes) f.dispose(); s.foes = []; put(s, g); for (let i = 0; i < 20 && !s.hero.body.grounded; i++) run(s, 1); run(s, 3); if (!s.hero.body.grounded || s.hero.action) continue; const from = { ...s.hero.p }, falls = s.stats.falls, camYaw = rnd() * 6.283; n++; s.hero.stamina = 99; run(s, 1, { my: 1, camYaw, dodge: true }); run(s, 40);
      const p = s.hero.p, d = distXZ(p, from), way = s.nav.path('human', from, p); let len = 0; for (let i = 1; i < way.pts.length; i++) len += distXZ(way.pts[i], way.pts[i - 1]); if (d > 1) moved++;
      let why = s.stats.falls > falls ? 'fell' : !s.hero.body.grounded ? 'in the air' : '';
      // no short way round on foot: then simply walking that way, or a step to one side round what stands there, has to lead there too
      if (!why && d > 1 && (!way.complete || len > d * 1.7 + 1.5)) { const to = { ...p }; let near = 99; for (const side of [0, 0.7, -0.7]) { if (near <= 1.2) break; put(s, from); for (let i = 0; i < 240; i++) { run(s, 1, { my: 1, camYaw: !side ? camYaw : i < 60 ? camYaw + side : yawTo(s.hero.p, to) }); near = Math.min(near, distXZ(s.hero.p, to)); } } if (near > 1.2) why = `${near.toFixed(1)} m short on foot`; }
      if (why) bad.push(`${from.x.toFixed(1)} ${from.y.toFixed(1)} ${from.z.toFixed(1)}, ${d.toFixed(1)} m: ${why}`);
    }
    expect(n).toBeGreaterThan(400); expect(moved).toBeGreaterThan(250); expect(bad).toEqual([]);
  }, 180_000);
});
it('gives the new key to players who never changed the old one', () => {
  const keys = (k: Record<string, string[]>) => parseSettings(JSON.stringify({ input: { keys: k } })).input.keys.dodge; expect(keys({ dodge: ['AltLeft'] })).toEqual(['KeyV', 'AltLeft']); expect(keys({ dodge: ['KeyB'] })).toEqual(['KeyB']); expect(keys({ dodge: ['AltLeft'], map: ['KeyV'] })).toEqual(['AltLeft']);
});
