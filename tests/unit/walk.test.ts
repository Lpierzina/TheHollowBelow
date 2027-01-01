/** Nobody catches on the furniture: short walks between spots round every solid piece, without a single jump. */
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { emptyInput } from '../../src/sim/input.ts';
import { distXZ, yawTo, type Vec3 } from '../../src/sim/math.ts';
import { PathFollower } from '../../src/sim/nav.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim } from '../../src/sim/sim.ts';
import type { Placed, PropTable } from '../../src/world/props.ts';
import { loadWorld } from '../world.ts';

const at = (f: string): unknown => JSON.parse(readFileSync(new URL(`../../public/assets/world/${f}`, import.meta.url), 'utf8'));
/** Where a leap is asked for: the beam that teaches it, the broken bridge, the rim of the stream, the mount of the great machine, the hillside over the mine, the edge of the village. */
const LEAP: [number, number, number][] = [[0, 12, 2], [-52, -144, 5], [51, -103, 4], [34.6, -102.2, 2], [39.6, -99.8, 1.5], [36.4, -104.4, 1.5], [-4, -160, 4], [-7, 25.5, 3]];
const leap = (p: Vec3): boolean => LEAP.some(([x, z, r]) => Math.hypot(p.x - x, p.z - z) < r) || (p.z > 20 && (Math.abs(p.x) > 32 || p.z > 95));

for (const [hero, kind] of [['bram', 'human'], ['kael', 'companion']] as const) test(`${kind === 'human' ? 'a person' : 'the wolf'} never catches on the furniture`, async () => {
  let seed = 11; const rnd = (): number => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const s = new Sim(await loadWorld(), hero), k = kind === 'human' ? 'human' : 'small', C = at('colliders.json') as PropTable, solid = (at('placed.json') as Placed[]).filter((q) => q.solid !== false && C[q.prop]?.boxes?.length), stuck: string[] = []; let walks = 0;
  s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL(`../fixtures/${hero}.json`, import.meta.url), 'utf8')).quest_complete))!); s.order = 'stay'; s.switchTo(kind, true);
  for (const q of solid) {
    const a = rnd() * 6.283, d = 0.7 + rnd() * 1.2, e = a + Math.PI + (rnd() - 0.5) * 1.4, w = 1.6 + rnd() * 1.6;
    const from = s.nav.nearest(k, { x: q.p[0] + Math.sin(e) * w, y: q.p[1] + 0.3, z: q.p[2] + Math.cos(e) * w }, 0.7), to = s.nav.nearest(k, { x: q.p[0] + Math.sin(a) * d, y: q.p[1] + 0.3, z: q.p[2] + Math.cos(a) * d }, 0.7); if (!from || !to) continue;
    const way = s.nav.path(k, from, to); if (!way.complete || way.blocked) continue; let len = 0; for (let i = 1; i < way.pts.length; i++) len += distXZ(way.pts[i - 1], way.pts[i]); if (len > 14) continue;
    const c = s.actor, path = new PathFollower(); c.body.teleport(from.x, from.y + 0.1, from.z); Object.assign(c.prev, c.p); Object.assign(c.vel, { x: 0, y: 0, z: 0 }); c.mode = 'ground'; walks++; let was = { ...c.p }; const falls = s.stats.falls;
    for (let n = 1; n < 720 && distXZ(c.p, to) > 0.5; n++) {
      for (const f of s.foes) f.dispose(); s.foes = []; c.hp = c.maxHp; const g = path.update(s.nav, k, c.p, to, 1 / 60); s.tick({ ...emptyInput(), my: 1, camYaw: g ? yawTo(c.p, g) : c.yaw, interact: !!s.dialogue && n % 20 === 0, skip: !!s.cine }); s.drain(); if (s.stats.falls > falls) break; // over an edge and brought back: not caught on anything
      if (n % 75 === 0) { if (distXZ(c.p, was) < 0.2 && !s.dialogue && !s.cine) { if (!leap(c.p)) stuck.push(`${q.prop} at ${q.p.map((v) => v.toFixed(1)).join(' ')}: stands at ${c.p.x.toFixed(1)} ${c.p.y.toFixed(1)} ${c.p.z.toFixed(1)}`); break; } was = { ...c.p }; }
    }
  }
  expect(walks).toBeGreaterThan(250); expect(stuck).toEqual([]); s.dispose();
}, 180_000);
