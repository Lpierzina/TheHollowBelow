/** Nothing passes through anything: scenery is solid where it looks solid, the camera stays out of it, claws hold on to the front of the timbers, and blocked passages look blocked. */
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { emptyInput } from '../../src/sim/input.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim } from '../../src/sim/sim.ts';
import { CLIMBS } from '../../src/world/entities.ts';
import { room } from '../../src/render/room.ts';
import { clips, gaps, lens } from '../../tools/check/clip.ts';
import { overlaps } from '../../tools/check/overlap.ts';
import { loadWorld } from '../world.ts';

test('onyx goes up every timber wall, in front of the timbers all the way', async () => {
  const s = new Sim(await loadWorld(), 'nyra'); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL('../fixtures/nyra.json', import.meta.url), 'utf8')).quest_complete))!); s.order = 'stay'; s.switchTo('companion', true); const out: string[] = [];
  for (const c of CLIMBS) {
    const a = s.actor, mode = (): string => a.mode, n = s.nav.nearest('small', { x: c.p[0] + c.n[0] * 1.6, y: c.p[1] + 0.3, z: c.p[2] + c.n[1] * 1.6 }, 1.5); if (!n) { out.push(`${c.id}: no floor in front`); continue; }
    a.body.teleport(n.x, n.y + 0.1, n.z); Object.assign(a.prev, a.p); Object.assign(a.vel, { x: 0, y: 0, z: 0 }); a.mode = 'ground'; let climbed = 0, near = 9, low = 9;
    for (let i = 0; i < 600 && !(climbed && mode() === 'ground' && a.body.grounded); i++) {
      for (const f of s.foes) f.dispose(); s.foes = []; s.tick({ ...emptyInput(), my: 1, camYaw: Math.atan2(c.p[0] - a.p.x, c.p[2] - a.p.z), skip: !!s.cine, interact: !!s.dialogue && i % 20 === 0 }); s.drain();
      if (mode() === 'climb' && a.extra.over > 0) { if ((a.p.x - c.p[0]) * c.n[0] + (a.p.z - c.p[2]) * c.n[1] < c.out) { const g = s.phys.ground(a.p.x, a.p.y + 0.35, a.p.z, 0.1, 2); if (Number.isFinite(g)) low = Math.min(low, a.p.y - g); } }
      else if (mode() === 'climb') { if (++climbed > 25) near = Math.min(near, (a.p.x - c.p[0]) * c.n[0] + (a.p.z - c.p[2]) * c.n[1] - c.out); }
    }
    const on = s.nav.nearest('small', a.p, 0.6);
    if (!climbed) out.push(`${c.id}: never took hold`); else if (!on || Math.abs(on.y - a.p.y) > 0.4) out.push(`${c.id}: ended at ${[a.p.x, a.p.y, a.p.z].map((v) => v.toFixed(1)).join(' ')}, where nobody can walk`); else if (a.p.y < c.top - 0.6) out.push(`${c.id}: ended at ${a.p.y.toFixed(1)}, the top is at ${c.top}`); else if (low < -0.12) out.push(`${c.id}: ${(-low).toFixed(2)} m under the ground while passing over the edge`); else if (near < a.radius - 0.03) out.push(`${c.id}: ${near.toFixed(2)} m from the timbers`);
  }
  expect(out).toEqual([]); s.dispose();
}, 60_000);

/** Closed doors stop people by themselves, and leaves and bones underfoot give way. */
const DOOR = new Set(['first_seal', 'warden_gate']), LOW = new Set(['fern_cave', 'crystal_small_a', 'banner']);
test('scenery is solid where it looks solid', async () => {
  const f = (await clips()).filter((x) => !DOOR.has(x.prop) && !LOW.has(x.prop)), say = (x: (typeof f)[number]): string => `${x.prop} at ${x.p.map((v) => v.toFixed(1)).join(' ')}: ${(x.human + x.small).toFixed(2)} m2`;
  expect(f.filter((x) => x.human + x.small > 0.8).map(say)).toEqual([]); expect(f.length).toBeLessThan(60);
}, 60_000);

test('the camera does not cut the scenery open', async () => {
  // three samples: ten looks are taken from every spot, so one unlucky spot beside a rail would pass for a fault
  const sum = new Map<string, number>(), part = new Map<string, string>(); let looks = 0, cuts = 0; for (const from of [5, 101, 2024]) { const r = await lens(7000, from); expect(r.looks).toBeGreaterThan(30_000); looks += r.looks; for (const c of r.cut) { if (DOOR.has(c.prop)) continue; const k = `${c.prop} at ${c.p.map((v) => v.toFixed(1)).join(' ')}`; sum.set(k, (sum.get(k) ?? 0) + c.n); part.set(k, c.part.join(' ')); cuts += c.n; } }
  expect([...sum].filter(([, n]) => n / 3 > 12).map(([k, n]) => `${k}: ${n} times, ${part.get(k)}`)).toEqual([]); expect(cuts / looks).toBeLessThan(0.004);
}, 90_000);

test('nobody sees past a blocked passage', async () => { const g = await gaps(); expect(g.length).toBeGreaterThan(16); expect(g.filter((x) => x.gap > 0.06)).toEqual([]); }, 60_000);

test('a figure goes as a whole when the camera is inside it, and is all there from a step away', () => {
  const v = { x: 0, y: 0, z: 0, yaw: 0 };
  for (const [k, h] of [['elara', 1.7], ['orc', 2.1], ['fen', 0.8], ['onyx', 0.8], ['rune', 0.4], ['stalker', 0.9]] as const) {
    const y = h * 0.6; expect(room(k, v, h, { x: 0, y, z: 0 })).toBe(0); expect(room(k, v, h, { x: 0, y, z: -1.6 })).toBe(1);
    let was = 0; for (let z = 0; z < 1.6; z += 0.05) { const r = room(k, v, h, { x: 0, y, z: -z }); expect(r).toBeGreaterThanOrEqual(was); was = r; }
  }
});

test('no lever, wheel, door or button stands inside something else, and no two pieces of scenery share one place', async () => {
  // joined on purpose: walls end to end, bridge decks on their stumps, the seal and what lies on the rings, rails under wheels, and the ruins far down that nobody gets near
  const joined = /bridge|stone_wall|fence|floor_ring|first_seal|rail_|channel_edge|^far$/, bad = (await overlaps()).filter((o) => o.b && !(joined.test(o.a.name) || joined.test(o.a.prop) || joined.test(o.b.prop) || joined.test(o.b.name)) && o.area > (o.a.key || o.b.key ? 0.08 : 0.5));
  expect(bad.map((o) => `${o.a.name} at ${o.a.p.map((x) => x.toFixed(1)).join(' ')} in ${o.b!.name}: ${o.area.toFixed(2)} m2`)).toEqual([]);
}, 90000);
