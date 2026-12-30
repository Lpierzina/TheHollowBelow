/**
 * Can a person get where only an animal should, or past a gate that is still shut? From every spot near a wall or an edge somebody runs
 * at it, jumping, pulling up, rolling (for Elara: blinking), and goes on from wherever that leads.
 *   npx tsx tools/check/reach.ts [hero] [place ...] [--part 0/4]
 */
import { readFileSync } from 'node:fs';
import { emptyInput } from '../../src/sim/input.ts';
import type { Vec3 } from '../../src/sim/math.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import type { HeroId } from '../../src/world/entities.ts';

type P = [number, number, number];
export interface Place { id: string; save: string; from: P; /** x0, z0, x1, z1, y0, y1 to search. */ box: [number, number, number, number, number, number]; /** Where nobody on two legs may get to. */ no: Record<string, P> }
export const PLACES: Place[] = [
  { id: 'entrance', save: 'learned_switch', from: [0, -2, 1], box: [-14, -10, 14, 22, -4, 3], no: { 'behind gate 1': [0, -3, -14] } },
  { id: 'upper', save: 'gate1_open', from: [9.5, -6, -46], box: [-41, -58, 32, -14, -8.5, 1], no: { 'behind the cave-in': [45, -8, -44.6], 'lift shaft': [-34, -28, -64] } },
  { id: 'camp', save: 'gate2_open', from: [60, -10, -50], box: [44, -68, 80, -36, -12, -3], no: { 'powder store': [69.4, -10, -62] } },
  { id: 'grotto', save: 'seen_grotto', from: [47, -19, -97], box: [16, -112, 60, -78, -22, -10], no: { den: [28, -17, -75] } },
  { id: 'waterworks', save: 'seen_water', from: [-4, -26, -104], box: [-22, -118, 14, -88, -29, -17], no: { 'intake chamber': [-4, -20, -123.5], 'west loft': [-22.6, -21.4, -106] } },
  { id: 'lift', save: 'ww_power', from: [-34, -28, -66], box: [-49, -80, -30, -50, -29.5, -20], no: { 'chasm gate': [-52, -28.5, -100], vault: [-75, -28.5, -79.5] } },
  { id: 'chasm', save: 'lift_on', from: [-52, -28.5, -103], box: [-72, -122, -30, -78, -34, -20], no: { 'far side': [-52, -30.6, -155], vault: [-75, -28.5, -79.5] } },
  { id: 'workshop', save: 'seen_workshop', from: [1, -33, -156], box: [-24, -172, 14, -142, -34.5, -24], no: { 'relic alcove': [-4, -28, -174], 'warden hall': [-52, -32, -184] } },
];
export interface Leak { place: string; to: string; hero: HeroId; from: Vec3; at: Vec3; /** Every perch on the way. */ way: Vec3[] }
const V = (p: P): Vec3 => ({ x: p[0], y: p[1], z: p[2] }), KEYS = ['learned_switch', 'gate1_open', 'gate2_open', 'miner_rescued', 'camp_secured', 'seen_grotto', 'seen_water', 'ww_power', 'lift_on', 'seen_chasm', 'chasm_crossed', 'relic_taken'];

/** `share` of `of` of the starting spots, so that several processes can divide the work; `grid` is the distance between spots. */
export function reach(w: SimWorld, hero: HeroId, pl: Place, share = 0, of = 1, grid = 0.9, seconds = 1e9): { leaks: Leak[]; spots: number; perches: number } {
  const all = JSON.parse(readFileSync(new URL(`../../tests/fixtures/${hero}.json`, import.meta.url), 'utf8')) as Record<string, unknown>;
  const s = new Sim(w, hero), save = all[pl.save] ?? all[KEYS[KEYS.length - 1]]; s.load(parseSave(JSON.stringify(save))!); s.god = true; s.order = 'stay'; const h = s.hero, inner = s as unknown as { spawnT: number }, t0 = Date.now();
  if (pl.id === 'workshop') s.flags.delete('ws_hidden');
  const home = V(pl.from), open = (a: Vec3, b: Vec3): boolean => { const r = s.nav.path('human', a, b); return r.complete && !r.blocked; }, [x0, z0, x1, z1, y0, y1] = pl.box, key = (p: Vec3): string => `${Math.round(p.x / 0.8)},${Math.round(p.y / 0.6)},${Math.round(p.z / 0.8)}`;
  const known = new Set<string>(), queue: { p: Vec3; dirs: number[]; way: Vec3[] }[] = [], leaks: Leak[] = [], inside = (p: Vec3): boolean => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1 && p.y > y0 && p.y < y1; let k = 0, spots = 0, perches = 0;
  const near = (p: Vec3, d: number): boolean => { const a = d * Math.PI / 4, dx = Math.sin(a), dz = Math.cos(a), t = s.phys.cast(p.x, p.y + 0.9, p.z, dx, 0, dz, 1.5), low = s.phys.cast(p.x, p.y + 0.35, p.z, dx, 0, dz, 1.5); return t >= 0 || low >= 0 || !Number.isFinite(s.phys.ground(p.x + dx * 1.1, p.y, p.z + dz * 1.1, 0.5, 0.8)); };
  for (let x = x0; x <= x1; x += grid) for (let z = z0; z <= z1; z += grid) for (let y = y0 + 1; y <= y1; y += 2.4) {
    const q = s.nav.nearest('human', { x, y, z }, 0.3); if (!q || Math.abs(q.y - y) > 1.3 || known.has(key(q)) || !open(home, q)) continue; known.add(key(q)); if (k++ % of !== share) continue; const dirs = [0, 1, 2, 3, 4, 5, 6, 7].filter((d) => near(q, d)); if (dirs.length) queue.push({ p: q, dirs, way: [q] });
  }
  const step = (i: Parameters<Sim['tick']>[0]): void => { for (const f of s.foes) f.dispose(); s.foes.length = 0; inner.spawnT = 1e9; s.dialogue = null; s.cine = null; h.stamina = h.maxStamina; h.hp = h.maxHp; s.tick(i); s.drain(); };
  for (let n = 0; n < queue.length && Date.now() - t0 < seconds * 1000; n++) {
    const { p, dirs, way } = queue[n]; spots++;
    for (const d of dirs) for (const roll of n % 2 ? [false] : [false, true]) {
      h.cancelMantle(); h.body.teleport(p.x, p.y + 0.06, p.z); Object.assign(h.prev, h.p); h.vel.x = h.vel.y = h.vel.z = 0; h.airT = 0; h.mode = 'ground'; h.action = null; const yaw = d * Math.PI / 4;
      for (let i = 0; i < 64; i++) step({ ...emptyInput(), my: 1, camYaw: yaw, sprint: true, jump: i > 3 && i % 14 < 2, dodge: roll && i === 16 });
      for (let i = 0; i < 40 && !(h.body.grounded && h.mode === 'ground' && !h.action && i > 4); i++) step({ ...emptyInput(), camYaw: yaw });
      if (!h.body.grounded) continue; const at = { ...h.p }, id = key(at); if (known.has(id)) continue; known.add(id); const q = s.nav.nearest('human', at, 0.5); if (q && Math.abs(q.y - at.y) < 0.5 && open(home, q)) continue; // ordinary ground
      let bad = false; if (q && Math.abs(q.y - at.y) < 0.6) for (const [to, v] of Object.entries(pl.no)) if (open(q, V(v))) { leaks.push({ place: pl.id, to, hero, from: way[0], at, way: [...way, at] }); bad = true; }
      if (bad || !inside(at) && Math.abs(at.y - p.y) > 6) continue; perches++; if (perches < 4000) queue.push({ p: at, dirs: [0, 1, 2, 3, 4, 5, 6, 7], way: [...way, at] });
    }
  }
  s.dispose(); return { leaks, spots, perches };
}

if (process.argv[1]?.endsWith('reach.ts')) {
  const { loadWorld } = await import('../../tests/world.ts'), a = process.argv.slice(2), part = a.includes('--part') ? a[a.indexOf('--part') + 1].split('/').map(Number) : [0, 1], names = a.filter((x, i) => !x.startsWith('--') && a[i - 1] !== '--part'), hero = (['kael', 'nyra', 'bram', 'elara'].includes(names[0]) ? names.shift() : 'elara') as HeroId, w = await loadWorld(); let bad = 0;
  for (const pl of PLACES) {
    if (names.length && !names.includes(pl.id)) continue; const t = Date.now(), r = reach(w, hero, pl, part[0], part[1]); bad += r.leaks.length;
    console.log(`${pl.id} ${hero}: ${r.spots} spots, ${r.perches} places off the floor, ${r.leaks.length} leaks [${((Date.now() - t) / 1000).toFixed(0)} s]`); const f = (v: Vec3): string => [v.x, v.y, v.z].map((c) => c.toFixed(1)).join(' '); for (const l of r.leaks.slice(0, 6)) console.log(`  ${l.to}: ${l.way.map(f).join(' > ')}`);
  }
  process.exitCode = bad ? 1 : 0;
}
