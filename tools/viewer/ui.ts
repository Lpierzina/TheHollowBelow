/** Interface bench: the real simulation and interface with a painted still instead of the renderer. See ui_shot.mjs and ui_nav.mjs. */
import { defaults } from '../../src/app/settings.ts';
import type { Device, NavEvent, PadStyle } from '../../src/input/actions.ts';
import { emptyInput } from '../../src/sim/input.ts';
import { initNav, Nav } from '../../src/sim/nav.ts';
import { initPhysics, Physics } from '../../src/sim/physics.ts';
import { DT, Sim, type SimWorld } from '../../src/sim/sim.ts';
import { hbz, json } from '../../src/render/files.ts';
import type { NumberTag, SlotInfo, UIHost } from '../../src/ui/types.ts';
import { UI } from '../../src/ui/ui.ts';
import type { HeroId } from '../../src/world/entities.ts';
import { decodeMap } from '../../src/world/map.ts';
import { decodeTerrain } from '../../src/world/terrain.ts';
import type { Placed, PropTable } from '../../src/world/props.ts';

const log: string[] = [], bg = document.getElementById('bg') as HTMLCanvasElement;
function paint(): void {
  const W = (bg.width = innerWidth), H = (bg.height = innerHeight), g = bg.getContext('2d')!; let r = g.createLinearGradient(0, 0, 0, H); r.addColorStop(0, '#0b1013'); r.addColorStop(0.55, '#1d1a17'); r.addColorStop(1, '#2b2119'); g.fillStyle = r; g.fillRect(0, 0, W, H);
  let s = 7; const rnd = (): number => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 260; i++) { const x = rnd() * W, y = rnd() * H, w = 30 + rnd() * 220; g.fillStyle = `rgba(${rnd() < 0.5 ? '70,58,46' : '8,7,6'},${0.05 + rnd() * 0.12})`; g.beginPath(); g.ellipse(x, y, w, w * (0.2 + rnd() * 0.4), rnd() * 3, 0, 7); g.fill(); }
  for (const [x, y, k, c] of [[0.3, 0.44, 0.3, '255,170,80'], [0.52, 0.72, 0.22, '255,190,110'], [0.78, 0.36, 0.26, '90,190,190']] as const) { r = g.createRadialGradient(x * W, y * H, 0, x * W, y * H, k * W); r.addColorStop(0, `rgba(${c},.5)`); r.addColorStop(0.2, `rgba(${c},.2)`); r.addColorStop(1, `rgba(${c},0)`); g.fillStyle = r; g.fillRect(0, 0, W, H); }
}
class MockHost implements UIHost {
  settings = defaults(); sim: Sim | null = null; dev = true; device: Device = 'keyboard'; padStyle: PadStyle = 'xbox'; persistent = true; canQuit = true; version = ''; fullscreen = false; ui!: UI; yaw = Math.PI; tags: NumberTag[] = []; list: SlotInfo[] = [1, 2, 3, 4].map((slot) => ({ slot, data: null })); world!: SimWorld; live = false;
  private say(s: string): void { log.push(s); if (log.length > 400) log.shift(); }
  applySettings(): void { this.say('apply'); } resetSettings(g: 'video' | 'audio' | 'game' | 'keys' | 'pad'): void { const d = defaults(); if (g === 'keys') this.settings.input.keys = d.input.keys; else if (g === 'pad') this.settings.input.pad = d.input.pad; else Object.assign(this.settings[g], d[g]); this.say('reset ' + g); }
  slots(): SlotInfo[] { return this.list; } newGame(slot: number, hero: HeroId): void { this.say(`new ${slot} ${hero}`); this.start(hero); this.ui.show('play'); } loadGame(slot: number): void { this.say('load ' + slot); const d = this.list.find((s) => s.slot === slot)!.data!; this.start(d.hero); this.sim!.load(d); this.ui.show('play'); } deleteSlot(n: number): void { const i = this.list.findIndex((s) => s.slot === n); this.list[i] = { slot: n, data: null }; this.say('delete ' + n); }
  async save(): Promise<{ ok: boolean; reason?: string }> { this.say('save'); return { ok: true }; } resume(): void { this.say('resume'); this.ui.show('play'); } toTitle(): void { this.say('title'); this.ui.show('title'); } lastWaylight(): void { this.say('waylight'); this.sim?.respawn(); this.ui.show('play'); } quit(): void { this.say('quit'); } setFullscreen(on: boolean): void { this.fullscreen = on; }
  hall = { focus: (i: number): void => this.say('focus ' + i), turn: (r: number): void => { void r; }, play: (a: string): void => this.say('play ' + a) }; rebind(a: string, pad: boolean, done: (ok: boolean) => void): void { this.say(`rebind ${a} ${pad}`); setTimeout(() => done(true), 80); } sound(id: string): void { this.say('~' + id); }
  start(hero: HeroId): void { this.sim?.dispose(); const s = new Sim(this.world, hero); s.newGame(); s.cine = null; s.drain(); this.sim = s; }
  project(x: number, y: number, z: number, o: { x: number; y: number; d: number }): boolean { const a = this.sim!.actor.p, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), dx = x - (a.x - sy * 4.6), dy = y - a.y - 2.3, dz = z - (a.z - cy * 4.6), f = dx * sy + dz * cy, r = -dx * cy + dz * sy, k = innerHeight / 2 / Math.tan(0.54); if (f < 0.2) return false; o.x = innerWidth / 2 + (r / f) * k; o.y = innerHeight * 0.5 - (dy / f) * k; o.d = f; return true; }
  numbers(): readonly NumberTag[] { return this.tags; } camYaw(): number { return this.yaw; }
}
const host = new MockHost(), u = new URLSearchParams(location.search); paint(); addEventListener('resize', paint); if (u.has('pad')) { host.device = 'gamepad'; host.padStyle = u.get('pad') === 'ps' ? 'playstation' : 'xbox'; } if (u.has('ts')) host.settings.game.textScale = Number(u.get('ts')); if (u.has('nosave')) host.persistent = false;
const ui = (host.ui = new UI(document.getElementById('ui')!, host)); ui.show('boot'); ui.progress('Carving the tunnels', 0.42);
/** Runs the simulation with idle input and passes its events on, as the game does. */
const run = (sec: number, input: Partial<ReturnType<typeof emptyInput>> = {}): void => { const s = host.sim!; for (let i = 0; i < sec / DT; i++) { s.tick({ ...emptyInput(), camYaw: host.yaw, ...(i === 0 ? input : { mx: input.mx ?? 0, my: input.my ?? 0, guard: !!input.guard }) }); for (const e of s.drain()) { if (e.t === 'doc') ui.show('doc', e.id); else if (e.t === 'shop') ui.show('shop', e.id); ui.event(e); } } };
/** Walks the survey along recorded places, so maps can be checked at any stage of the chapter. */
const survey = (pts: [number, number, number, number][]): void => { const s = host.sim!; for (const [l, x, y, z] of pts) for (let a = 0; a < 6; a++) s.disc.mark(l, x + Math.cos(a) * 3, z + Math.sin(a) * 3, y, 9); };
Object.assign(window, { host, ui, log, run, survey, nav: (n: NavEvent) => ui.nav(n), Sim });
const [, , terrain, placed, cols, nh, ns, map] = await Promise.all([initPhysics(), initNav(), hbz('world/terrain.hbz'), json<Placed[]>('world/placed.json'), json<PropTable>('world/colliders.json'), hbz('world/nav_human.hbz'), hbz('world/nav_small.hbz'), hbz('world/map.hbz')]);
host.world = { phys: new Physics(decodeTerrain(terrain), placed, cols), nav: new Nav(nh, ns), map: decodeMap(map) }; await document.fonts.ready; let last = performance.now(); const tick = (n: number): void => { requestAnimationFrame(tick); const dt = Math.min(0.1, (n - last) / 1000); last = n; if (host.live && ui.screen === 'play') run(dt); ui.update(dt); }; requestAnimationFrame(tick); Object.assign(window, { READY: true });
