import type { Action, Device, PadStyle } from '../input/actions.ts';
import { InputManager } from '../input/input.ts';
import { createPlatform, type Platform } from '../platform/platform.ts';
import { buffer, hbz, json, preload } from '../render/files.ts';
import { cardOf, GpuTimer } from '../render/gpu_timer.ts';
import { Stage } from '../render/stage.ts';
import { HEROES } from '../data/heroes.ts';
import { emptyInput, type PlayerInput } from '../sim/input.ts';
import { initNav, Nav } from '../sim/nav.ts';
import { initPhysics, Physics } from '../sim/physics.ts';
import { DT, Sim, type SimWorld } from '../sim/sim.ts';
import type { SimEvent } from '../sim/events.ts';
import { createUI } from '../ui/ui.ts';
import type { GameUI, NumberTag, Screen, SlotInfo, UIHost } from '../ui/types.ts';
import type { HeroId } from '../world/entities.ts';
import { decodeMap } from '../world/map.ts';
import type { Placed, PropTable } from '../world/props.ts';
import { decodeTerrain } from '../world/terrain.ts';
import { Governor, suggestQuality } from './governor.ts';
import { PerfOverlay } from './perf.ts';
import { SaveSlots } from './saves.ts';
import { defaults, parseSettings, type Settings } from './settings.ts';
import { Soundscape } from './soundscape.ts';
/** From package.json, put in by the build. */
declare const __VERSION__: string;

const DIFFICULTY = { story: 0.55, standard: 1, hard: 1.45 };
const TITLE_SCREENS: Screen[] = ['title', 'slots-new', 'slots-load', 'credits', 'settings'];
/** Screens that sit on top of a running game. */
const OVER_PLAY: Screen[] = ['pause', 'settings', 'inventory', 'journal', 'map', 'shop', 'doc', 'summary', 'padlost'];

/** Owns the loop and wires simulation, picture, sound, input, saves and interface together. */
export class Game implements UIHost {
  readonly platform: Platform = createPlatform(); settings: Settings = defaults(); sim: Sim | null = null; readonly dev = new URLSearchParams(location.search).has('dev'); readonly input: InputManager; ui!: GameUI; stage!: Stage; readonly saves: SaveSlots; readonly sound: Soundscape['ui']; readonly audio: Soundscape;
  private world!: SimWorld; private readonly canvas: HTMLCanvasElement; private mode: 'boot' | 'title' | 'hall' | 'play' = 'boot'; private slot = 0; private acc = 0; private last = 0; private due = 0; private errors = 0; private perf: PerfOverlay | null = null; private busy = false; private stop = 0; private pending: Screen | null = null; private readonly heroes: HeroId[] = ['kael', 'nyra', 'bram', 'elara'];
  /** Development and test hook: simulated seconds per real second. */
  speed = 1; paused = false; /** Test hook: draw only every nth frame, for machines without a graphics card. */ drawEvery = 1; drawn = 0; private free = 0;
  constructor(canvas: HTMLCanvasElement) { window.addEventListener('keydown', (e) => { if (e.code !== 'F3') return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.togglePerf(); }, { capture: true }); this.canvas = canvas; this.saves = new SaveSlots(this.platform); this.input = new InputManager(canvas, this.settings.input); this.audio = new Soundscape((name) => buffer('audio/' + name)); this.sound = (id) => this.audio.ui(id); }

  async boot(root: HTMLElement): Promise<void> {
    const stored = await this.platform.storage.read('settings').catch(() => null), first = !stored; this.settings = parseSettings(stored); this.input.settings = this.settings.input; const u = new URLSearchParams(location.search), forced = u.get('quality'); if (this.dev && forced) this.settings.video.quality = forced as Settings['video']['quality'];
    this.ui = createUI(root, this); this.ui.show('boot'); this.input.onNav = (n) => { this.audio.unlock(); this.ui.nav(n); }; this.input.onDevice = () => { document.documentElement.dataset.device = this.input.device; this.ui.deviceChanged(); }; this.input.onMenu = (a) => this.menu(a); this.input.onPadLost = () => { if (this.mode === 'play') this.open('padlost'); }; this.input.onUnlock = () => { if (this.mode === 'play' && this.ui.screen === 'play') this.open('pause'); };
    for (const t of ['pointerdown', 'keydown'] as const) window.addEventListener(t, () => this.audio.unlock(), { capture: true }); document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'play' && this.ui.screen === 'play' && !this.dev) this.open('pause'); this.audio.setPaused(document.hidden); });
    this.platform.onPause(() => { if (this.mode === 'play' && this.ui.screen === 'play' && !this.dev) this.open('pause'); }); if (this.platform.name === 'desktop') this.audio.unlock();
    this.fit(); this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.paused = true; }); this.canvas.addEventListener('webglcontextrestored', () => { this.paused = false; });
    if (first && !forced) this.settings.video.quality = suggestQuality(adapter());
    try { this.stage = new Stage(this.canvas, this.stageOptions()); this.stage.heard = (e) => this.audio.event(e); } catch (e) { console.error(e); this.ui.fail('This device cannot draw the Hollow', 'Hollowbound needs WebGL 2. Try a current version of Chrome, Edge, Firefox or Safari with hardware acceleration turned on.'); return; }
    this.stage.resize(innerWidth, innerHeight);
    try {
      const wake = (f: number): void => this.ui.progress('Waking the mountain', 0.03 + f * 0.62); wake(0); const PHYS = initPhysics(), NAV = initNav(); await preload(wake); const [, , terrain, placed, cols, nh, ns, map] = await Promise.all([PHYS, NAV, hbz('world/terrain.hbz'), json<Placed[]>('world/placed.json'), json<PropTable>('world/colliders.json'), hbz('world/nav_human.hbz'), hbz('world/nav_small.hbz'), hbz('world/map.hbz'), this.saves.refresh()]);
      const chunks = decodeTerrain(terrain); this.world = { phys: new Physics(chunks, placed, cols), nav: new Nav(nh, ns), map: decodeMap(map) };
      const chars = this.stage.chars.load(['kael', 'fen']); await this.stage.load(chunks, placed, this.world.phys, (l, f) => this.ui.progress(l, 0.65 + f * 0.3)); await chars; this.ui.progress('Calling the others', 0.96); void this.stage.chars.load(['nyra', 'onyx', 'bram', 'bristle', 'elara', 'rune', 'elder', 'smith', 'merchant', 'miner', 'skitterer', 'stalker', 'crawler', 'goblin', 'orc', 'warden', 'thornshot', 'pothelm', 'warbraid', 'longbow', 'skullmother', 'champion']); void this.audio.load(); this.audio.volumes(this.settings.audio);
    } catch (e) { console.error(e); this.ui.fail('The way down is blocked', 'Some of the game files did not arrive. Check the connection and reload the page.'); return; }
    if (this.dev) { (window as unknown as { __hb: Game }).__hb = this; } this.toTitle(); this.last = performance.now(); requestAnimationFrame(this.frame);
  }

  // ---- loop --------------------------------------------------------------------------------------------------
  private readonly frame = (now: number): void => {
    requestAnimationFrame(this.frame); const cap = this.settings.video.fpsCap; if (cap && now < this.due - 1) return; this.due = Math.max(now, this.due + 1000 / (cap || 1000)); const raw = now - this.last, dt = Math.min(0.1, raw / 1000); this.last = now; if (this.paused) return;
    try { this.step(dt, raw); this.errors = 0; } catch (e) { console.error(e); if (++this.errors === 5) { this.paused = true; this.ui.fail('Something gave way', 'The game ran into a problem it could not climb out of. Your last save is safe. Reload the page to continue.'); } }
  };
  /** Keeps the picture the size of the window, to the exact screen pixel where the browser can say what that is. */
  private fit(): void {
    const size = (): void => this.stage?.resize(innerWidth, innerHeight);
    try { new ResizeObserver(([e]) => { const b = e.devicePixelContentBoxSize?.[0]; if (!this.stage || !b) return; this.stage.exact = { w: b.inlineSize, h: b.blockSize }; size(); }).observe(this.canvas, { box: 'device-pixel-content-box' }); }
    catch { /* not every browser measures in screen pixels: rounded sizes then */ window.addEventListener('resize', size); }
  }
  /** F3: the performance display, on every screen once the picture is there. */
  private togglePerf(): void { if (!this.stage) return; if (!this.perf) { const gl = this.stage.gl.getContext() as WebGL2RenderingContext; this.timer = new GpuTimer(gl); this.perf = new PerfOverlay(cardOf(gl), this.timer.available, this.platform.gpu); } this.perf.toggle(); }
  private timer: GpuTimer | null = null;
  private step(dt: number, raw: number): void {
    this.input.poll(dt); const ui = this.ui, scr = ui.screen; this.route(scr); const t0 = performance.now(), sim = this.sim, live = this.mode === 'play' && scr === 'play'; let t1 = t0;
    // browsers sometimes refuse to capture the mouse, for instance right after Escape; say how to get it back
    this.free = live && this.input.device === 'keyboard' && !this.input.locked && !sim?.cine && !sim?.dialogue ? this.free + dt : 0; if (this.free > 1.2 !== !!document.documentElement.dataset.free) { if (this.free > 1.2) document.documentElement.dataset.free = '1'; else delete document.documentElement.dataset.free; }
    if (this.stage && this.dev) this.stage.skip = ++this.drawn % this.drawEvery !== 0;
    if (this.mode === 'hall') { const turn = this.input.turn; if (turn) this.stage.hall.turn(turn * dt * 2.6); if (this.perf?.on) this.timer?.begin(); this.stage.renderHall(dt); this.timer?.end(); }
    else if (sim) {
      const running = live || this.mode === 'title'; if (this.input.playing !== live) this.input.setPlaying(live); this.stop = Math.max(0, this.stop - dt); const rig = this.stage.rig, look = live ? this.input.look(dt) : IDLE;
      if (running) { this.acc += Math.min(0.1, dt) * (this.stop > 0 ? 0.06 : 1) * this.speed; let n = 0; while (this.acc >= DT && n < 6 * Math.max(1, this.speed)) { this.acc -= DT; n++; sim.tick(live ? { ...this.input.sample(rig.yaw, rig.pitch), eye: rig.eye } : IDLE_INPUT); this.pump(sim, live); if (this.sim !== sim || this.ui.screen !== scr) { this.acc = 0; break; } } if (this.acc > DT) this.acc = 0; }
      if (live && !sim.cine) this.govern(raw);
      t1 = performance.now(); if (this.sim === sim) { if (this.perf?.on) this.timer?.begin(); this.stage.render(sim, running ? this.acc / DT : 1, dt, look, !running); this.timer?.end(); }
    }
    ui.update(dt); if (this.stage) this.audio.update(dt, this.mode, scr, this.sim, this.stage); if (this.perf?.on && this.stage) { const st = this.stage, v = this.settings.video, buf = st.pixels; this.perf.add(raw, t1 - t0, performance.now() - t1, this.timer?.read() ?? null); this.perf.show(raw / 1000, { stats: st.stats, width: buf.w, height: buf.h, scale: v.scale * st.dynamic, quality: v.quality, cap: v.fpsCap, place: this.sim && this.mode === 'play' ? this.sim.region.id : '', version: __VERSION__ }); }
  }
  private readonly governor = new Governor();
  private govern(ms: number): void { const v = this.settings.video; if (!v.adaptive) { this.stage.setDynamic(1); return; } if (this.governor.add(ms, v.fpsCap === 30 ? 33.3 : 16.7)) this.stage.setDynamic(this.governor.scale); }
  /** Test hook: advances play by one tick with the given input while the loop is paused, and draws a frame when asked. */
  pilot(i: Partial<PlayerInput>, frame = 0): void {
    const sim = this.sim; if (!sim || this.mode !== 'play') return; if (this.ui.screen === 'play') { sim.tick({ ...IDLE_INPUT, camYaw: this.stage.rig.yaw, camPitch: this.stage.rig.pitch, eye: this.stage.rig.eye, ...i }); this.pump(sim, true); this.route(this.ui.screen); }
    if (frame) { this.stage.skip = false; if (this.sim === sim) this.stage.render(sim, 1, frame, IDLE); this.ui.update(frame); this.audio.update(frame, this.mode, this.ui.screen, this.sim, this.stage); }
  }
  /** Handles everything the simulation reported this tick. */
  private pump(sim: Sim, live: boolean): void {
    const ev = sim.drain(); if (ev.length) { this.stage.events(ev); if (live) for (const e of ev) this.event(e); } if (this.stage.fx.stop > 0) { this.stop = Math.max(this.stop, this.stage.fx.stop); this.stage.fx.stop = 0; }
    if (sim.wantSave) { const w = sim.wantSave; sim.wantSave = null; if (live) void this.store(w.auto); }
  }
  private event(e: SimEvent): void {
    this.audio.event(e); if (e.t === 'rumble') this.input.rumble(e.strong, e.weak, e.time); else if (e.t === 'doc') this.open('doc', e.id); else if (e.t === 'shop') this.open('shop', e.id); else if (e.t === 'achievement') this.platform.achievements.unlock(e.id); else if (e.t === 'complete') { void this.store(true); this.pending = 'summary'; } this.ui.event(e);
  }
  /** Follows the interface into and out of the hall and the title view. */
  private route(s: Screen): void {
    if (this.pending && this.sim && !this.sim.inputLocked && s === 'play') { const p = this.pending; this.pending = null; this.open(p); }
    if (this.mode === 'title' || this.mode === 'hall') { if (s === 'select' && this.mode !== 'hall') { this.mode = 'hall'; void this.stage.chars.load(['kael', 'fen', 'nyra', 'onyx', 'bram', 'bristle', 'elara', 'rune']); } else if (TITLE_SCREENS.includes(s) && this.mode !== 'title') this.mode = 'title'; }
  }

  // ---- lifecycle ---------------------------------------------------------------------------------------------
  private drop(): void { this.sim?.dispose(); this.sim = null; this.stage.actors.clear(); this.stage.fx.clear(); this.stage.dyn.reset(); this.acc = 0; this.stop = 0; this.pending = null; }
  toTitle(): void {
    if (this.mode === 'play' && this.sim) this.saveNow(true); this.drop(); this.input.setPlaying(false); const last = this.saves.latest()?.data?.hero ?? 'kael', hero = this.stage.chars.has(last) && this.stage.chars.has(HEROES[last].companion) ? last : 'kael'; const s = new Sim(this.world, hero); s.newGame(); s.cine = null; s.hints.add('move').add('sprint'); s.drain(); this.sim = s; this.mode = 'title';
    // both of them look up at the mountain, side by side
    { const h = s.hero, c = s.comp; c.body.teleport(h.p.x + 1.15, h.p.y + 0.06, h.p.z - 0.25); c.p.x = c.prev.x = h.p.x + 1.15; c.p.z = c.prev.z = h.p.z - 0.25; c.yaw = c.prevYaw = h.yaw + 0.12; s.order = 'stay'; }
    this.stage.rig.fixed = (t, p, at) => { const h = s.hero.p; p.set(h.x + 1.5 + Math.sin(t * 0.11) * 0.35, h.y + 1.3 + Math.sin(t * 0.17) * 0.06, h.z + 4.7); at.set(h.x - 0.9 + Math.sin(t * 0.11) * 0.2, h.y + 5.2, h.z - 14); return 54; }; this.ui.show('title');
  }
  private async enter(make: () => Sim, title: string): Promise<void> {
    if (this.busy) return; this.busy = true; this.input.setPlaying(false); this.ui.show('loading', title); this.mode = 'boot'; this.drop();
    try {
      await frame(); const s = make(); s.difficulty = DIFFICULTY[this.settings.game.difficulty]; this.ui.progress('Lighting the lantern', 0.3); this.stage.hero = s.hero.def.id; await this.stage.chars.load([s.hero.def.id, s.comp.def.id, 'spoils_' + s.hero.def.id, 'elder', 'smith', 'merchant', 'miner', 'skitterer', 'stalker', 'crawler', 'goblin', 'orc', 'warden', 'thornshot', 'pothelm', 'warbraid', 'longbow', 'skullmother', 'champion']); this.ui.progress('Checking the ropes', 0.8); await this.audio.ready(); await this.stage.warm();
      this.sim = s; this.stage.rig.fixed = null; this.stage.rig.reset(s.actor.yaw); this.input.setPlaying(false); await frame(); this.stage.render(s, 1, 0, IDLE, true); this.ui.progress('Down we go', 1); await frame(); this.mode = 'play'; this.last = performance.now(); this.ui.show('play'); this.audio.unlock();
    } catch (e) { console.error(e); this.ui.fail('The way down is blocked', 'The expedition could not start. Reload the page and try again.'); } finally { this.busy = false; }
  }
  newGame(slot: number, hero: HeroId): void { this.slot = slot; void this.enter(() => { const s = new Sim(this.world, hero); s.newGame(); return s; }, hero).then(() => this.store(true)); }
  loadGame(slot: number): void { const d = this.saves.get(slot); if (!d) return; this.slot = slot; void this.enter(() => { const s = new Sim(this.world, d.hero); s.load(d); return s; }, d.hero); }
  slots(): SlotInfo[] { return this.saves.list; }
  deleteSlot(n: number): void { void this.saves.remove(n); const i = this.saves.list.findIndex((s) => s.slot === n); if (i >= 0) this.saves.list[i] = { slot: n, data: null }; }
  private saveNow(auto: boolean): void { void this.store(auto); }
  private async store(auto: boolean): Promise<boolean> { const s = this.sim; if (!s || !this.slot || this.mode !== 'play' || s.temp.has('boss_on')) return false; try { await this.saves.write(this.slot, s.capture(Date.now())); this.ui.event({ t: 'saved', auto }); return true; } catch (e) { console.warn('save failed', e); this.ui.event({ t: 'toast', text: 'Could not save', sub: 'This browser is not keeping data for this page' }); return false; } }
  async save(): Promise<{ ok: boolean; reason?: string }> { const s = this.sim; if (!s || !this.slot) return { ok: false, reason: 'There is nothing to save yet.' }; if (s.temp.has('boss_on')) return { ok: false, reason: 'Not while the Warden stands.' }; if (s.foesAware()) return { ok: false, reason: 'Not while you are being hunted.' }; return (await this.store(false)) ? { ok: true } : { ok: false, reason: 'This browser is not keeping data for this page.' }; }

  // ---- interface requests ------------------------------------------------------------------------------------
  private open(s: Screen, arg?: string): void { this.input.setPlaying(false); this.ui.show(s, arg); }
  private menu(a: 'pause' | 'map' | 'journal' | 'inventory'): void { if (this.mode !== 'play' || this.busy) return; const c = this.ui.screen; if (c === 'play') { if (this.sim?.cine || this.sim?.dialogue) { if (a !== 'pause') return; } this.open(a); } else if (c === a) this.resume(); else if (OVER_PLAY.includes(c) && a !== 'pause' && c !== 'doc' && c !== 'shop' && c !== 'summary') this.open(a); }
  resume(): void { if (this.mode !== 'play') return; this.ui.show('play'); this.last = performance.now(); this.input.setPlaying(true); }
  lastWaylight(): void { this.sim?.respawn(); this.stage.rig.reset(this.sim!.actor.yaw); this.resume(); }
  quit(): void { this.saveNow(true); this.platform.display.quit(); }
  setFullscreen(on: boolean): void { void this.platform.display.setFullscreen(on); }
  get fullscreen(): boolean { return this.platform.display.fullscreen; } get canQuit(): boolean { return this.platform.display.canQuit; } get persistent(): boolean { return this.platform.persistent; } get version(): string { return this.platform.version; } get device(): Device { return this.input.device; } get padStyle(): PadStyle { return this.input.padStyle; }
  private stageOptions() { const v = this.settings.video; return { quality: v.quality, scale: v.scale, brightness: v.brightness, fov: v.fov, shake: v.shake }; }
  applySettings(): void { this.input.settings = this.settings.input; this.stage?.setOptions(this.stageOptions()); if (this.stage?.rig) { this.stage.rig.autoFollow = this.settings.game.autoCamera; this.stage.rig.hand = this.settings.game.leftShoulder ? -1 : 1; } this.audio.volumes(this.settings.audio); if (this.sim) this.sim.difficulty = DIFFICULTY[this.settings.game.difficulty]; void this.platform.storage.write('settings', JSON.stringify(this.settings)).catch(() => {}); }
  resetSettings(g: 'video' | 'audio' | 'game' | 'keys' | 'pad'): void { const d = defaults(); if (g === 'keys') this.settings.input.keys = d.input.keys; else if (g === 'pad') this.settings.input.pad = d.input.pad; else Object.assign(this.settings[g], d[g]); this.applySettings(); }
  readonly hall = { focus: (i: number): void => { this.stage.hall.focus(i); }, turn: (r: number): void => { this.stage.hall.turn(r); }, play: (a: 'attack' | 'guard' | 'signature' | 'companion' | 'sense'): void => { this.stage.hall.play(a); this.audio.preview(this.heroes[this.stage.hall.index], a); } };
  rebind(a: Action, pad: boolean, done: (ok: boolean) => void): void {
    this.input.listen((code, isPad) => { if (code === null || isPad !== pad) { done(false); return; } const k = this.settings.input; if (pad) { const n = Number(code), o = (Object.keys(k.pad) as Action[]).find((x) => x !== a && k.pad[x] === n); if (o) k.pad[o] = k.pad[a]; k.pad[a] = n; } else { for (const o of Object.keys(k.keys) as Action[]) if (o !== a && k.keys[o].includes(code)) { k.keys[o] = k.keys[o].filter((c) => c !== code); if (!k.keys[o].length && k.keys[a][0]) k.keys[o] = [k.keys[a][0]]; } k.keys[a] = [code]; } this.applySettings(); done(true); });
  }
  project(x: number, y: number, z: number, out: { x: number; y: number; d: number }): boolean { return this.stage.project(x, y, z, out); }
  numbers(): readonly NumberTag[] { return this.stage.fx.numbers; }
  camYaw(): number { return this.stage.rig.yaw; }
}
/** Name of the graphics adapter, or an empty string when the browser hides it. */
const adapter = (): string => { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return ''; const x = g.getExtension('WEBGL_debug_renderer_info'), n = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER) ?? ''); g.getExtension('WEBGL_lose_context')?.loseContext(); return n; };
const IDLE = { dx: 0, dy: 0, busy: true, zoom: 0 }, IDLE_INPUT = emptyInput(), frame = (): Promise<void> => new Promise((r) => { requestAnimationFrame(() => r()); });

