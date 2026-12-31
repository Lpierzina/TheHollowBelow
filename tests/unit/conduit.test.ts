/** While the Warden's core is sealed, nobody is left to guess: the trail, the marker and the words all lead to the conduit the partner can reach. */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { HINTS } from '../../src/data/quest.ts';
import { emptyInput } from '../../src/sim/input.ts';
import type { Vec3 } from '../../src/sim/math.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import { CLIMBS, INTERACTS, type HeroId } from '../../src/world/entities.ts';
import { rock } from '../../src/world/sdf.ts';
import { loadWorld } from '../world.ts';

let w: SimWorld; beforeAll(async () => { w = await loadWorld(); });
const HERO: HeroId[] = ['kael', 'nyra', 'bram', 'elara'];
const put = (s: Sim, a: Sim['hero'] | Sim['comp'], p: Vec3): void => { a.body.teleport(p.x, p.y + 0.06, p.z); Object.assign(a.prev, a.p); a.action = null; a.vel.x = a.vel.y = a.vel.z = 0; };
/** The fight, at the moment the core seals. */
function sealed(h: HeroId): { s: Sim; said: { t: string; id?: string; text?: string }[] } {
  const s = new Sim(w, h), said: { t: string; id?: string; text?: string }[] = []; s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(`tests/fixtures/${h}.json`, 'utf8')).warden_gate))!); s.god = true;
  put(s, s.hero, { x: -52, y: -32, z: -186 }); put(s, s.comp, { x: -51, y: -32, z: -185 }); for (let i = 0; i < 2400 && !(s.warden?.engaged && s.temp.has('boss_on') && !s.cine); i++) { s.tick(emptyInput()); s.drain(); }
  expect(s.story.conduit()).toBeNull(); for (let i = 0; i < 900 && s.warden!.phase_ < 2; i++) { s.warden!.hp = Math.min(s.warden!.hp, s.warden!.maxHp * 0.64); s.tick(emptyInput()); said.push(...(s.drain() as never[])); }
  return { s, said };
}
const gap = (a: Vec3, b: readonly number[]): number => Math.hypot(a.x - b[0], a.y - b[1], a.z - b[2]);

describe('the way to the conduit', () => {
  for (const h of HERO) it(`${h}: from anywhere in the hall the trail ends at the conduit and never runs through rock`, () => {
    const { s } = sealed(h), id = s.comp.def.id, to = INTERACTS.find((i) => i.id === `conduit_${id}`)!.p, k = s.story.conduit()!; expect(k).not.toBeNull(); expect(gap(k.p, to)).toBeLessThan(0.01);
    for (const [x, z] of [[-52, -186], [-52, -207], [-66, -196], [-38, -188], [-66, -207], [-42, -196], [-60, -183]]) {
      put(s, s.comp, { x, y: -32, z }); const t = s.story.trail(); expect(t.length, `${x} ${z}`).toBeGreaterThan(1); expect(gap(t[t.length - 1], to), `${x} ${z}`).toBeLessThan(0.01); expect(Math.hypot(t[0].x - x, t[0].z - z)).toBeLessThan(1.5);
      for (let i = 0; i + 1 < t.length; i++) { const a = t[i], b = t[i + 1], n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.4); for (let j = 0; j <= n; j++) { const f = j / n, p: Vec3 = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f + 0.45, z: a.z + (b.z - a.z) * f }; if (CLIMBS.some((c) => c.region === 'warden' && Math.hypot(c.p[0] - p.x, c.p[2] - p.z) < 3.2)) continue; expect(rock(p.x, p.y, p.z), `${x} ${z} at ${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}`).toBeLessThan(0.05); } }
    }
    // the marker: the conduit itself, or the mouth of the passage and then on bend by bend
    put(s, s.comp, { x: -52, y: -32, z: -196 }); const m = s.story.conduit()!.at; if (id === 'fen') { expect(gap(m, to)).toBeGreaterThan(5); expect(rock(m.x, m.y + 1, m.z)).toBeLessThan(0); put(s, s.comp, { x: -75.4, y: -32.2, z: -202.5 }); expect(gap(s.story.conduit()!.at, to)).toBeLessThan(4); } else expect(gap(m, to)).toBeLessThan(0.01);
    expect(s.objective().at).toEqual(s.story.conduit()!.at); s.dispose();
  });
  it('the words name no compass direction, for the compass is gone during the fight', () => {
    for (const h of HERO) { const { s } = sealed(h); for (const c of ['human', 'companion'] as const) { s.switchTo(c, true); const o = s.objective(), all = `${o.text} ${o.hint}`; expect(all).not.toMatch(/\b(north|south|east|west)/i); expect(o.hint.length).toBeGreaterThan(20); expect(o.text).toContain('conduit'); } s.dispose(); }
  });
  it('says which button brings the partner in, then how to follow the trail, and says it again later', () => {
    const { s, said } = sealed('bram'); const ids = (): string[] => said.filter((e) => e.t === 'hint').map((e) => e.id!), run = (n: number): void => { for (let i = 0; i < n * 60; i++) { s.tick(emptyInput()); said.push(...(s.drain() as never[])); } };
    expect(ids()).toContain('conduit'); expect(said.some((e) => e.t === 'bark' && e.text!.includes('conduit'))).toBe(true); s.order = 'stay'; said.length = 0; run(30); expect(ids().filter((x) => x === 'conduit').length).toBe(1);
    said.length = 0; s.switchTo('companion', true); said.push(...(s.drain() as never[])); expect(ids()).toEqual(['scent']); for (const id of ['conduit', 'scent', 'strike']) expect(HINTS[id]).toMatch(/\{(switch|guard)\}/);
  });
  it('Bristle can do it by following what is on the screen: trail, dig, trigger; then the core opens and the trail ends there', () => {
    const { s } = sealed('bram'); s.switchTo('companion', true); s.drain(); const press = (): void => { const i = emptyInput(); i.interact = true; s.tick(i); for (let n = 0; n < 240; n++) s.tick(emptyInput()); };
    put(s, s.warden as never, { x: -52, y: -32, z: -186 }); const t = s.story.trail(), last = t[t.length - 1]; put(s, s.comp, { x: last.x - 0.9, y: -32, z: last.z + 1 }); s.tick(emptyInput()); expect(s.prompt?.label).toContain('Uncover'); expect(s.objective().hint).toContain('Loose earth');
    const say: { t: string; id?: string }[] = []; const i = emptyInput(); i.interact = true; s.tick(i); for (let n = 0; n < 240 && !s.has('dug_arena_b'); n++) s.tick(emptyInput()); expect(s.has('dug_arena_b')).toBe(true); expect(s.objective().hint).toContain('you dug up');
    for (let n = 0; n < 6 && !(s.warden!.exposed > 0); n++) { put(s, s.comp, { x: last.x - 0.9, y: -32, z: last.z + 1 }); press(); say.push(...(s.drain() as never[])); } expect(s.warden!.exposed).toBeGreaterThan(0); expect(say.some((e) => e.t === 'hint' && e.id === 'strike')).toBe(true); expect(s.story.conduit()).toBeNull(); expect(s.objective().text).toContain('Strike now'); s.dispose();
  });
});
