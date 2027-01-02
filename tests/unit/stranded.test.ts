/** Wherever a creature is knocked, thrown or squeezed to, it finds its way back: a fight that has to be won can always be won. */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { hatch } from '../../src/sim/ambush.ts';
import type { Enemy } from '../../src/sim/enemy.ts';
import { emptyInput } from '../../src/sim/input.ts';
import type { Vec3 } from '../../src/sim/math.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import { SPAWNS, type Spawn } from '../../src/world/entities.ts';
import { rock } from '../../src/world/sdf.ts';
import { loadWorld } from '../world.ts';

let w: SimWorld, s: Sim;
beforeAll(async () => { w = await loadWorld(); s = new Sim(w, 'kael'); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync('tests/fixtures/kael.json', 'utf8')).quest_complete))!); s.god = true; s.order = 'stay'; });
const make = (q: Spawn): Enemy => hatch(q, s.phys);
const kindOf = (e: Enemy) => e.def.height > 0.95 ? 'human' as const : 'small' as const;
const home = (q: Spawn): Vec3 => ({ x: q.p[0], y: q.p[1], z: q.p[2] });
/** On the walkable floor with a way home from there. */
function back(e: Enemy): boolean { const k = kindOf(e), m = s.nav.nearest(k, e.p, 0.8); return !e.alive || (!!m && Math.abs(m.y - e.p.y) < 1 && s.nav.path(k, m, e.home).complete); }
/** Sets creatures down with an adventurer standing at their home, and returns those that have not come back in time. */
function lost(q: Spawn, at: Vec3[], seconds = 15): string[] {
  for (const f of s.foes) f.dispose(); s.foes.length = 0; const h = home(q);
  for (const [a, x] of [[s.hero, 0], [s.comp, 0.8]] as const) { a.body.teleport(h.x + x, h.y + 0.1, h.z); Object.assign(a.prev, a.p); a.mode = 'ground'; }
  const es = at.map((p) => { const e = make(q); e.body.teleport(p.x, p.y + 0.1, p.z); Object.assign(e.prev, e.p); s.foes.push(e); return e; });
  for (let i = 0; i < seconds * 60; i++) {
    (s as unknown as { spawnT: number }).spawnT = 1e9; s.dialogue = null; s.cine = null; s.hero.hp = s.hero.maxHp; s.comp.hp = s.comp.maxHp; s.tick(emptyInput()); s.drain();
    if (i === 2) for (const e of es) e.alarm(s, s.hero, false); if (i > 60 && i % 40 === 0 && es.every(back)) break;
  }
  return es.flatMap((e, i) => back(e) ? [] : [`${q.id} ${q.kind} set down at ${at[i].x.toFixed(1)} ${at[i].y.toFixed(1)} ${at[i].z.toFixed(1)} stands at ${e.p.x.toFixed(1)} ${e.p.y.toFixed(1)} ${e.p.z.toFixed(1)}`]);
}

describe('creatures and the ground', () => {
  it('comes down from ledges that no way leads down from', () => {
    const out: string[] = [];
    for (const [id, x, y, z] of [['camp1', 63.1, -5.6, -58.2], ['camp2', 63.1, -5.6, -58.2], ['camp3', 63.4, -5.6, -58.6], ['camp1', 62, -8.4, -57], ['go1', 13, -4.5, -45], ['go3', 44, -17.5, -107], ['li1', -44, -26.5, -63], ['wk1', 9, -31.5, -158]] as const) out.push(...lost(SPAWNS.find((q) => q.id === id)!, [{ x, y, z }]));
    expect(out).toEqual([]);
  }, 180000);
  it.each([0, 1, 2])('gets out from between and off the top of whatever stands round its home (every third, from %i)', (third) => {
    let n = 0; const out: string[] = [];
    SPAWNS.forEach((q, qi) => {
      if (qi % 3 !== third) return;
      const h = home(q), probe = make(q), k = kindOf(probe), r = probe.radius; probe.dispose(); const at: Vec3[] = [];
      for (let i = 0; i < 260 && at.length < 6; i++) {
        const a = i * 2.39996 + qi, d = 1.5 + 7 * Math.sqrt(((i * 0.7548777 + qi * 0.31) % 1)), x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d, y = s.phys.ground(x, h.y + 1.4, z, 0, 3);
        if (!Number.isFinite(y) || Math.abs(y - h.y) > 1.6 || rock(x, y + 0.5, z) > -0.15 || at.some((o) => Math.hypot(o.x - x, o.z - z) < r * 2 + 0.5)) continue;
        const m = s.nav.nearest(k, { x, y, z }, 0.35); if (m && Math.abs(m.y - y) < 0.4 && s.nav.path(k, m, h).complete) continue; at.push({ x, y, z });
      }
      n += at.length; out.push(...lost(q, at));
    });
    console.log(`${n} creatures set down off the walkable floor, ${out.length} not back in time`); expect(n).toBeGreaterThan(60); expect(out.length, out.join('\n')).toBeLessThanOrEqual(1);
  }, 300000);
});

describe('falling is always over at some point', () => {
  const fall = (who: 'hero' | 'comp', at: Vec3, seconds: number): { falls: number; last: number } => {
    const a = s[who], from = s.stats.falls; let last = 0, was = from; a.body.teleport(at.x, at.y + 0.05, at.z); Object.assign(a.prev, a.p); a.mode = 'ground'; a.action = null;
    for (let i = 0; i < seconds * 60; i++) { for (const f of s.foes) f.dispose(); s.foes.length = 0; (s as unknown as { spawnT: number }).spawnT = 1e9; s.dialogue = null; s.cine = null; s.tick(emptyInput()); s.drain(); if (s.stats.falls > was) { was = s.stats.falls; last = i / 60; } } return { falls: was - from, last };
  };
  it('the bank of the mill race never counts as safe ground, wherever somebody comes to stand on it', () => {
    let n = 0; for (const who of ['hero', 'comp'] as const) for (let x = -7.6; x < -5.4; x += 0.2) for (const z of [-100.9, -100.5, -100.1, -99.8]) {
      const g = s.phys.ground(x, -25.6, z, 0.2, 3); if (!Number.isFinite(g)) continue; n++; const r = fall(who, { x, y: g, z }, 3); expect(r.falls, `${who} ${x.toFixed(1)} ${z}`).toBeLessThanOrEqual(3); expect(r.last, `${who} ${x.toFixed(1)} ${z}`).toBeLessThan(2);
    }
    expect(n).toBeGreaterThan(40);
  }, 60_000);
  it('a save made down there by an earlier version leads out again', () => {
    const d = s.capture(1), bad = parseSave(JSON.stringify({ ...d, pos: [-6.9, -27.5, -100.5], compPos: [-7.1, -27.6, -100.5], control: 'human' }))!; s.load(bad); const from = s.stats.falls;
    for (let i = 0; i < 300; i++) { for (const f of s.foes) f.dispose(); s.foes.length = 0; s.tick(emptyInput()); s.drain(); } expect(s.stats.falls).toBe(from); expect(s.hero.body.grounded).toBe(true); expect(s.hero.p.y).toBeGreaterThan(-27.3);
  });
  it('and if even the last safe place gives way, it ends at the waylight', () => {
    (s as unknown as { safePos: { h: Vec3 } }).safePos.h = { x: -9, y: -27.9, z: -108 }; const r = fall('hero', { x: -9, y: -27.9, z: -108 }, 5); expect(r.falls).toBeGreaterThan(1); expect(r.last).toBeLessThan(2.5); expect(s.hero.p.y).toBeGreaterThan(-27); expect(s.hero.body.grounded).toBe(true);
  });
});

describe('under the floor', () => {
  it.each(['hero', 'comp'] as const)('the %s is back on it before anybody has missed him', (who) => {
    const a = s[who], tick = (): void => { s.cine = null; s.dialogue = null; (s as unknown as { spawnT: number }).spawnT = 1e9; s.tick({ ...emptyInput() }); s.drain(); }; for (const f of s.foes) f.dispose(); s.foes.length = 0;
    for (const [x, z] of [[-46.1, -157.2], [-50, -155], [0, -156]]) {
      const q = s.nav.nearest('human', { x, y: z === -156 ? -33 : -30.5, z }, 2)!; for (const b of [s.hero, s.comp]) { b.body.teleport(q.x, q.y + 0.06, q.z); b.vel.x = b.vel.y = b.vel.z = 0; } for (let i = 0; i < 90; i++) tick();
      const top = a.p.y; a.body.teleport(a.p.x, top - 1.2, a.p.z); a.vel.y = -1; let n = 0; while (n < 300 && a.p.y < top - 0.4) { tick(); n++; } expect(n, `${x}, ${z}: seconds below`).toBeLessThan(60); for (let i = 0; i < 60; i++) tick(); expect(Math.abs(a.p.y - top)).toBeLessThan(0.5);
    }
  });
});
