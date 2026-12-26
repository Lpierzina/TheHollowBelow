/** Every ground passage a companion must take can be walked however tightly the corners are cut. */
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { emptyInput } from '../../src/sim/input.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim } from '../../src/sim/sim.ts';
import { ROUTES } from '../../src/world/entities.ts';
import { loadWorld } from '../world.ts';

/** How close to a corner the walker comes before it heads for the next one, in metres. */
const CUT = [0.45, 0.6, 0.75, 0.9, 1.05];
for (const [hero, comp] of [['kael', 'fen'], ['bram', 'bristle']] as const) test(`${comp} never catches on a bend`, async () => {
  const s = new Sim(await loadWorld(), hero), c = s.comp, stuck = new Set<string>();
  s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL(`../fixtures/${hero}.json`, import.meta.url), 'utf8')).quest_complete))!); s.switchTo('companion', true); s.order = 'stay';
  for (const [id, r] of Object.entries(ROUTES)) for (const back of [false, true]) for (const cut of CUT) {
    const pts = back ? [...r[comp]].reverse() : r[comp], [x, y, z] = pts[0]; c.body.teleport(x, y + 0.1, z); Object.assign(c.prev, { x, y: y + 0.1, z }); Object.assign(c.vel, { x: 0, y: 0, z: 0 }); c.mode = 'ground';
    for (let k = 1; k < pts.length; k++) {
      const q = pts[k]; const time = 90 + Math.hypot(q[0] - c.p.x, q[2] - c.p.z) * 40; let left = time, falls = s.stats.falls; const first = falls;
      while (Math.hypot(q[0] - c.p.x, q[2] - c.p.z) > cut && left-- > 0) { for (const f of s.foes) f.dispose(); s.foes = []; c.hp = c.maxHp; const yaw = Math.atan2(q[0] - c.p.x, q[2] - c.p.z), gap = c.body.grounded && !Number.isFinite(s.phys.ground(c.p.x + Math.sin(yaw) * 0.55, c.p.y, c.p.z + Math.cos(yaw) * 0.55, 0.8, 1.9));
        s.tick({ ...emptyInput(), my: 1, camYaw: yaw, sprint: gap || c.airT > 0 || id === 'chasm', jump: gap }); s.drain();
        if (s.stats.falls > falls && falls < first + 3) { falls = s.stats.falls; left = time + 240; } } // a missed leap ends on safe ground: try again
      if (left <= 0) { stuck.add(`${id}${back ? ' back' : ''}, cut ${cut}, before ${q.join(' ')} at ${c.p.x.toFixed(1)} ${c.p.y.toFixed(1)} ${c.p.z.toFixed(1)}`); break; }
    }
  }
  expect([...stuck]).toEqual([]); s.dispose();
}, 180_000);
