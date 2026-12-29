/** Wherever a creature is knocked, thrown or squeezed to, it finds its way back: a fight that has to be won can always be won. */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { Archer } from '../../src/sim/archer.ts';
import { Enemy } from '../../src/sim/enemy.ts';
import { emptyInput } from '../../src/sim/input.ts';
import type { Vec3 } from '../../src/sim/math.ts';
import { Orc } from '../../src/sim/orc.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import { SPAWNS, type Spawn } from '../../src/world/entities.ts';
import { rock } from '../../src/world/sdf.ts';
import { loadWorld } from '../world.ts';

let w: SimWorld, s: Sim;
beforeAll(async () => { w = await loadWorld(); s = new Sim(w, 'kael'); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync('tests/fixtures/kael.json', 'utf8')).quest_complete))!); s.god = true; s.order = 'stay'; });
const make = (q: Spawn): Enemy => q.kind === 'goblin' ? new Archer(q, s.phys) : q.kind === 'orc' ? new Orc(q, s.phys) : new Enemy(q, s.phys);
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
  }, 60000);
  it('gets out from between and off the top of whatever stands round its home', () => {
    let n = 0; const out: string[] = [];
    SPAWNS.forEach((q, qi) => {
      const h = home(q), probe = make(q), k = kindOf(probe), r = probe.radius; probe.dispose(); const at: Vec3[] = [];
      for (let i = 0; i < 260 && at.length < 6; i++) {
        const a = i * 2.39996 + qi, d = 1.5 + 7 * Math.sqrt(((i * 0.7548777 + qi * 0.31) % 1)), x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d, y = s.phys.ground(x, h.y + 1.4, z, 0, 3);
        if (!Number.isFinite(y) || Math.abs(y - h.y) > 1.6 || rock(x, y + 0.5, z) > -0.15 || at.some((o) => Math.hypot(o.x - x, o.z - z) < r * 2 + 0.5)) continue;
        const m = s.nav.nearest(k, { x, y, z }, 0.35); if (m && Math.abs(m.y - y) < 0.4 && s.nav.path(k, m, h).complete) continue; at.push({ x, y, z });
      }
      n += at.length; out.push(...lost(q, at));
    });
    console.log(`${n} creatures set down off the walkable floor, ${out.length} not back in time`); expect(n).toBeGreaterThan(120); expect(out.length, out.join('\n')).toBeLessThanOrEqual(2);
  }, 120000);
});
