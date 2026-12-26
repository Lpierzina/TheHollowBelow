/** Plays the chapter with the real camera attached and reports where it loses sight of the character: tsx tests/camera.ts <hero> [-v] */
import type { HeroId } from '../src/world/entities.ts';
import { CameraRig } from '../src/render/camera.ts';
import { DT } from '../src/sim/sim.ts';
import { rock } from '../src/world/sdf.ts';
import { Bot } from './bot.ts';
import { loadWorld } from './world.ts';
export interface Seen { n: number; blocked: number; rock: number; tight: number }
/** Attaches a camera to a bot and tallies, per region, how often the view is blocked, inside rock, or squeezed close. */
export function watch(b: Bot): { regions: Record<string, Seen>; spots: Map<string, number>; jumps: number } {
  let sim = b.s, rig = new CameraRig(sim.phys, 16 / 9), n = 0; const px = { x: 0, y: 0, z: 0 }, out = { regions: {} as Record<string, Seen>, spots: new Map<string, number>(), jumps: 0 };
  const spot = (k: string, p: { x: number; y: number; z: number }): void => { const s = `${k} ${b.s.control} ${Math.round(p.x / 2) * 2},${Math.round(p.y)},${Math.round(p.z / 2) * 2}`; out.spots.set(s, (out.spots.get(s) ?? 0) + 1); };
  b.onTick = () => {
    if (b.s !== sim) { sim = b.s; rig = new CameraRig(sim.phys, 16 / 9); } if (n++ % 2) return; const s = b.s, a = s.actor; rig.update(s, 1, DT * 2, { dx: 0, dy: 0, busy: false, zoom: 0 }, 0); if (s.cine || s.dialogue || (s as unknown as { fadeT: number }).fadeT > 0) return;
    const c = rig.cam.position, r = (out.regions[s.region.id] ??= { n: 0, blocked: 0, rock: 0, tight: 0 }), h = { x: a.p.x, y: a.p.y + a.height * 0.8, z: a.p.z }; r.n++;
    if (!s.phys.sees(c, h)) { r.blocked++; spot('blocked', a.p); } if (rock(c.x, c.y, c.z) > 0.02) { r.rock++; spot('rock', a.p); } if (Math.hypot(c.x - h.x, c.y - h.y, c.z - h.z) < (s.control === 'human' ? 1.1 : 0.8)) { r.tight++; spot('tight', a.p); }
    if (!rig.cut && (rig as unknown as { blend: number }).blend >= 1 && Math.hypot(c.x - px.x, c.y - px.y, c.z - px.z) > 1.2) { out.jumps++; spot('jump', a.p); } px.x = c.x; px.y = c.y; px.z = c.z;
  };
  return out;
}
if (process.argv[1]?.endsWith('camera.ts')) {
  const hero = (process.argv[2] ?? 'kael') as HeroId, b = new Bot(await loadWorld(), hero), o = watch(b); b.chapter({ secrets: true }); console.log(hero, 'jumps', o.jumps);
  for (const [k, r] of Object.entries(o.regions)) console.log(`  ${k.padEnd(12)} ${String(r.n).padStart(5)} frames  hidden ${((r.blocked / r.n) * 100).toFixed(1)}%  in rock ${((r.rock / r.n) * 100).toFixed(1)}%  tight ${((r.tight / r.n) * 100).toFixed(1)}%`);
  if (process.argv.includes('-v')) for (const [k, c] of [...o.spots].sort((x, y) => y[1] - x[1]).slice(0, 40)) console.log('   ', c, k); process.exit(0);
}
