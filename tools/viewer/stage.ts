// The real simulation and picture without the interface, driven by a script: node tools/viewer/stage_shot.mjs OUT [--hero kael] shot=...
import { Vector3 } from 'three';
import { asset, hbz, json } from '../../src/render/files.ts';
import { Stage } from '../../src/render/stage.ts';
import type { QualityName } from '../../src/render/quality.ts';
import { emptyInput, type PlayerInput } from '../../src/sim/input.ts';
import { initNav, Nav } from '../../src/sim/nav.ts';
import { initPhysics, Physics } from '../../src/sim/physics.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim } from '../../src/sim/sim.ts';
import type { HeroId } from '../../src/world/entities.ts';
import { decodeMap } from '../../src/world/map.ts';
import type { Placed, PropTable } from '../../src/world/props.ts';
import { decodeTerrain } from '../../src/world/terrain.ts';
const q = new URLSearchParams(location.search), W = Number(q.get('w') ?? 960), H = Number(q.get('h') ?? 540), canvas = document.getElementById('c') as HTMLCanvasElement;
canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; const st = new Stage(canvas, { quality: (q.get('q') ?? 'medium') as QualityName, scale: 1, brightness: 1, fov: 62, shake: 1 }); st.resize(W, H); void asset;
await Promise.all([initPhysics(), initNav()]); const [t, placed, cols, nh, ns, map] = await Promise.all([hbz('world/terrain.hbz'), json<Placed[]>('world/placed.json'), json<PropTable>('world/colliders.json'), hbz('world/nav_human.hbz'), hbz('world/nav_small.hbz'), hbz('world/map.hbz')]);
const chunks = decodeTerrain(t), world = { phys: new Physics(chunks, placed, cols), nav: new Nav(nh, ns), map: decodeMap(map) }; await st.load(chunks, placed, world.phys, () => {});
let sim: Sim | null = null; const IDLE = { dx: 0, dy: 0, busy: true, zoom: 0 };
const G = { st, sim: () => sim, world,
  async start(hero: HeroId, save?: string): Promise<void> { sim?.dispose(); st.actors.clear(); st.fx.clear(); st.dyn.reset(); sim = new Sim(world, hero); if (save) sim.load(parseSave(save)); else sim.newGame(); await st.chars.load([hero, sim.comp.def.id, 'elder', 'smith', 'merchant', 'miner', 'skitterer', 'stalker', 'crawler', 'goblin', 'orc', 'warden']); st.rig.reset(sim.actor.yaw); },
  /** Advances n ticks, updating the picture's state every `every` ticks without drawing. */
  run(n: number, i: Partial<PlayerInput> = {}, held: Partial<PlayerInput> = {}): unknown { const s = sim!; for (let k = 0; k < n; k++) { s.tick({ ...emptyInput(), camYaw: st.rig.yaw, camPitch: st.rig.pitch, ...held, ...(k === 0 ? i : {}) }); st.events(s.drain()); if (k % 2 === 1) G.soft(1 / 30); } return { p: s.actor.p, region: s.region.id, mode: s.actor.mode, prompt: s.prompt?.label, foes: s.foes.length, dlg: s.dialogue?.id, cine: s.cine?.id }; },
  soft(dt: number): void { const s = sim!; st.actors.update(s, 1, dt, { camPitch: st.rig.pitch }, { npcs: true }); st.fx.update(s, st.actors, dt, 1); st.rig.update(s, 1, dt, IDLE, 0); st.world.update(st.rig.cam, new Vector3(s.actor.p.x, s.actor.p.y, s.actor.p.z), dt, false); st.dyn.update(s, dt, st.fx.parts, st.rig.cam.position); },
  put(x: number, y: number, z: number, yaw = 0, cx?: number, cy?: number, cz?: number): void { const s = sim!; s.hero.body.teleport(x, y + 0.05, z); s.hero.yaw = s.hero.prevYaw = yaw; s.comp.body.teleport(cx ?? x + 1, (cy ?? y) + 0.05, cz ?? z + 0.4); s.comp.yaw = s.comp.prevYaw = yaw; for (const a of s.party) Object.assign(a.prev, a.p); st.rig.reset(yaw); },
  /** Free camera when v is given, otherwise the player's. */
  shot(v?: number[]): unknown { const s = sim!; st.rig.fixed = v ? (_t, p, at) => { p.set(v[0], v[1], v[2]); at.set(v[3], v[4], v[5]); return v[6] ?? 60; } : null; const t0 = performance.now(); st.render(s, 1, 1 / 60, IDLE); st.render(s, 1, 1 / 60, IDLE); st.gl.getContext().finish(); return { ...st.stats, ms: Math.round((performance.now() - t0) / 2), exp: st.world.exposure.toFixed(2), region: s.region.id }; },
  hall(i: number, m?: string, t = 0): unknown { st.hall.focus(i); if (m) st.hall.play(m as 'attack'); for (let k = 0; k < 60 + t * 60; k++) { st.hall.enter(); st.hall.update(1 / 60, W / H); st.hall.leave(); } st.renderHall(1 / 60); return st.stats; },
};
(window as unknown as Record<string, unknown>).G = G; (window as unknown as Record<string, unknown>).READY = true;
