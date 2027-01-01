/** Who stands with the Stone Warden: two orcs who look on from the gallery and leap down when they are needed, and, for whoever brought the badger, what lives in the roof. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Enemy } from '../../src/sim/enemy.ts';
import type { SimEvent } from '../../src/sim/events.ts';
import { emptyInput, type PlayerInput } from '../../src/sim/input.ts';
import { dist, distXZ, type Vec3 } from '../../src/sim/math.ts';
import { RING, RUSH } from '../../src/sim/muster.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import type { Warden } from '../../src/sim/warden.ts';
import { ARENA, type HeroId } from '../../src/world/entities.ts';
import { loadWorld } from '../world.ts';

let world: SimWorld, sim: Sim | null = null; beforeAll(async () => { world = await loadWorld(); }); afterEach(() => { sim?.dispose(); sim = null; });
const C: Vec3 = { x: ARENA.c[0], y: ARENA.c[1], z: ARENA.c[2] };
/** In the hall with the Warden awake. Nobody can die of it. */
const hall = (h: HeroId): { s: Sim; w: Warden; band: () => Enemy[]; orcs: () => Enemy[] } => {
  sim?.dispose(); const s = (sim = new Sim(world, h)); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL(`../fixtures/${h}.json`, import.meta.url), 'utf8')).warden_gate))!); s.god = true; const w = (s as unknown as { ensureWarden(): Warden }).ensureWarden();
  for (const [a, x] of [[s.hero, -3], [s.comp, -5]] as const) { a.body.teleport(C.x + x, C.y + 0.05, C.z + 5); Object.assign(a.prev, a.p); } s.temp.add('boss_on'); s.temp.add('warden_met'); w.asleep = false; w.phase_ = 1; w.target = s.hero; return { s, w, band: () => s.foes.filter((f): f is Enemy => f instanceof Enemy && !!f.band), orcs: () => s.muster!.watch as unknown as Enemy[] };
};
const run = (s: Sim, sec: number, each: (e: SimEvent[], t: number) => boolean | void = () => {}, i: Partial<PlayerInput> = {}): void => { for (let n = 0; n < sec * 60; n++) { s.cine = null; s.dialogue = null; s.tick({ ...emptyInput(), ...i }); if (each(s.drain(), n / 60)) return; } };
const biting = (f: Enemy): boolean => !!f.action?.atk && f.action.t < f.action.atk.windup + f.action.atk.active;

describe('the two orcs', () => {
  it('look on from the gallery, out of it, for as long as the Warden does without them', () => {
    const { s, w, orcs } = hall('kael'); expect(orcs()).toHaveLength(2); const at = orcs().map((o) => ({ ...o.p })); let said = 0; run(s, 25, (e) => { w.hp = w.maxHp; said += e.filter((x) => x.t === 'bark').length; for (const o of orcs()) expect(o.action?.atk).toBeFalsy(); });
    orcs().forEach((o, i) => { expect(o.waiting).toBe(true); expect(o.p.y).toBeGreaterThan(C.y + 5); expect(dist(o.p, at[i])).toBeLessThan(0.5); expect(o.hp).toBe(o.maxHp); }); expect(said).toBeGreaterThan(0);
  });
  it('one leaps down when the core is sealed, the other when the roof comes down: on free floor, in the hall, with a roar first', () => {
    for (let k = 0; k < 4; k++) {
      const { s, w, orcs } = hall('kael'); w.hp = w.maxHp * 0.6; const heard: string[] = []; let down = -1; run(s, 14, (e, t) => { w.hp = w.maxHp * 0.6; for (const x of e) if (x.t === 'sfx' && /^orc_(alert|leap|land)$/.test(x.id)) heard.push(x.id); const o = orcs()[0]; if (down < 0 && !o.waiting && !o.arriving) { down = t; expect(distXZ(o.p, C)).toBeLessThan(ARENA.r - 1.5); expect(Math.abs(o.p.y - C.y)).toBeLessThan(0.6); for (const a of s.party) expect(distXZ(a.p, o.p)).toBeGreaterThan(1); } });
      expect(heard.slice(0, 3)).toEqual(['orc_alert', 'orc_leap', 'orc_land']); expect(down).toBeGreaterThan(3); expect(down).toBeLessThan(9); expect(orcs()[1].waiting).toBe(true); expect(orcs()[0].engaged).toBe(true);
      w.hp = w.maxHp * 0.2; run(s, 12, () => { w.hp = w.maxHp * 0.2; }); expect(w.phase_).toBe(3); expect(orcs()[1].waiting).toBe(false); expect(Math.abs(orcs()[1].p.y - C.y)).toBeLessThan(0.6);
    }
  });
  it('comes down at once when somebody goes for him up there', () => { const { s, orcs } = hall('nyra'), o = orcs()[1]; s.order = 'stay'; s.hero.body.teleport(o.p.x, o.p.y + 0.05, o.p.z + 2.6); Object.assign(s.hero.prev, s.hero.p); run(s, 3.5); expect(o.waiting).toBe(false); expect(o.p.y).toBeLessThan(C.y + 1); expect(orcs()[0].waiting).toBe(true); });
  it('they take turns, and keep out from under the hammer', () => {
    const { s, w, orcs } = hall('kael'); w.hp = w.maxHp * 0.3; let both = 0, under = 0, blows = 0; const was = new Map<Enemy, unknown>(); run(s, 45, () => {
      w.hp = w.maxHp * 0.3; for (const o of orcs()) { o.hp = o.maxHp; const a = o.action?.atk ? o.action : null; if (a && was.get(o) !== a) { blows++; const k = w.action?.atk, t = w.action?.t ?? 0; if (k && t > k.windup * 0.4 && t < k.windup + k.active && distXZ(o.p, w.p) < 6) under++; } was.set(o, a); } if (orcs().every(biting)) both++;
    }); expect(blows).toBeGreaterThan(4); expect(both).toBe(0); expect(under).toBe(0);
  });
  it('the Warden does not look where it treads, and the burst out of its core blinds them too', () => {
    const { s, w, orcs } = hall('kael'); w.hp = w.maxHp * 0.3; run(s, 12, () => { w.hp = w.maxHp * 0.3; for (const o of orcs()) o.hp = o.maxHp; }); const o = orcs()[0]; expect(o.waiting).toBe(false); for (let i = 0; i < 40 && o.caught; i++) run(s, 0.25, () => { o.hp = o.maxHp; w.hp = w.maxHp * 0.3; }); /* not while Fen has it by the arm */ o.stagger = 0; o.action = null; s.muster!.trample(s, o.p, 2, 20, null); expect(o.hp).toBe(o.maxHp - 20); expect(o.stagger).toBeGreaterThan(1);
    o.stagger = 0; o.body.teleport(w.p.x + 4, C.y + 0.05, w.p.z); s.muster!.dazzle(s); expect(o.stagger).toBeGreaterThan(2);
  });
  it('fall with it, and are all there again when the fight begins anew', () => {
    const { s, w, band } = hall('bram'); w.hp = w.maxHp * 0.3; run(s, 12, () => { w.hp = w.maxHp * 0.3; }); expect(band().length).toBeGreaterThan(2); s.muster!.fall(s); expect(band().every((f) => !f.alive)).toBe(true);
    const t = hall('bram').s; run(t, 3); t.respawn(); expect(t.muster).toBeNull(); expect(t.foes.some((f) => f instanceof Enemy && f.band)).toBe(false);
  });
});

describe('what lives in the roof', () => {
  it('nobody but the badger has to do with it', () => { for (const h of ['kael', 'nyra', 'elara'] as const) { const { s, w, band } = hall(h); run(s, 30, () => { w.hp = w.maxHp * 0.95; }); expect(band().filter((f) => f.band === 'swarm'), h).toHaveLength(0); } });
  it('lets them settle down to the fight first, then scratches, then falls, one after another, in a ring', () => {
    for (let k = 0; k < 3; k++) {
      const { s, w, band } = hall('bram'); const fell = new Map<Enemy, { t: number; d: number }>(), landed = new Map<Enemy, number>(); let stir = -1, first = -1; const bite = new Map<Enemy, number>();
      run(s, 24, (e, t) => {
        w.hp = w.maxHp * 0.95; for (const x of e) if (x.t === 'sfx' && x.id === 'swarm_stir' && stir < 0) stir = t;
        for (const f of band()) if (f.band === 'swarm') { f.hp = f.maxHp; if (!fell.has(f)) fell.set(f, { t, d: distXZ(f.p, s.hero.p) }); if (!f.arriving && !landed.has(f)) landed.set(f, t); if (biting(f) && !bite.has(f)) { bite.set(f, t); if (first < 0) first = t; } }
      });
      const t = [...fell.values()]; expect(stir).toBeGreaterThan(8); expect(stir).toBeLessThan(15); expect(t).toHaveLength(3); expect(t[0].t - stir).toBeGreaterThan(1.5); for (let i = 1; i < t.length; i++) expect(t[i].t - t[i - 1].t).toBeGreaterThan(0.2); for (const q of t) expect(q.d).toBeGreaterThan(3);
      const last = Math.max(...landed.values()); expect(landed.size).toBe(3); expect(first - last).toBeGreaterThan(RING * 0.5); const b = [...bite.values()].sort((x, y) => x - y); expect(b.length).toBeGreaterThan(1); expect(b[1] - b[0]).toBeGreaterThan(Math.min(0.2, RUSH * 0.6)); for (const f of fell.keys()) expect(distXZ(f.p, C)).toBeLessThan(ARENA.r + 1);
    }
  });
  it('comes again and again, but never while the last ones are still about, and never more than three at once bite', () => {
    const { s, w, band } = hall('bram'); w.hp = w.maxHp * 0.3; let waves = 0, most = 0, four = 0; const seen = new Set<Enemy>(); run(s, 75, (e, t) => {
      w.hp = w.maxHp * 0.3; waves += e.filter((x) => x.t === 'sfx' && x.id === 'swarm_stir').length; const sw = band().filter((f) => f.band === 'swarm' && f.alive); for (const f of sw) seen.add(f); most = Math.max(most, sw.length); if (sw.filter(biting).length > 3) four++; if (t > 20 && t % 1 < 0.02) for (const f of sw) s.slay(f);
    }); expect(waves).toBe(2); expect(seen.size).toBe(10); expect(most).toBeLessThanOrEqual(6); expect(four).toBe(0);
  });
});
