import { Color, NoToneMapping, PCFShadowMap, PointLight, Vector3, WebGLRenderer } from 'three';
import type { BufferGeometry, InstancedMesh, Light } from 'three';
import { INTERACTS, type HeroId } from '../world/entities.ts';
import type { Placed } from '../world/props.ts';
import type { TerrainChunk } from '../world/terrain.ts';
import { damp } from '../sim/math.ts';
import type { SimEvent } from '../sim/events.ts';
import type { Physics } from '../sim/physics.ts';
import type { Sim } from '../sim/sim.ts';
import { ActorsView, CharacterLibrary } from './actors.ts';
import { SpoilsView } from './spoils.ts';
import { CameraRig, type LookInput } from './camera.ts';
import { Dynamics } from './dynamics.ts';
import { Effects } from './fx/fx.ts';
import { Hall } from './hall.ts';
import { FungalVista } from './vista.ts';
import { U } from './lit.ts';
import { Pipeline } from './post/pipeline.ts';
import { QUALITY, type Quality, type QualityName } from './quality.ts';
import { spriteSheet } from './textures.ts';
import { WorldView } from './world/world.ts';

export interface StageOptions { quality: QualityName; scale: number; brightness: number; fov: number; shake: number }
export interface FrameStats { calls: number; tris: number; programs: number; textures: number; geometries: number; particles: number }

/** The whole picture: world, characters, effects, light, camera and post, driven once per displayed frame. */
export class Stage {
  readonly gl: WebGLRenderer; readonly world: WorldView; readonly actors: ActorsView; readonly chars = new CharacterLibrary(); fx!: Effects; dyn!: Dynamics; readonly pipe: Pipeline; rig!: CameraRig; hall!: Hall; vista!: FungalVista; readonly stats: FrameStats = { calls: 0, tris: 0, programs: 0, textures: 0, geometries: 0, particles: 0 };
  readonly lantern = new PointLight(0xffa352, 0, 20, 1.5); readonly fill = new PointLight(0x8fb4d8, 0, 8, 1.4); q: Quality; private opt: StageOptions; private frame = 0; private t = 0; private hurt = 0; private readonly v = new Vector3(); private readonly lampAt = new Vector3(); private lampK = 0; private w = 1; private h = 1;
  constructor(canvas: HTMLCanvasElement, opt: StageOptions) {
    this.opt = opt; this.q = QUALITY[opt.quality]; const gl = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false }); this.gl = gl; gl.toneMapping = NoToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = PCFShadowMap; gl.setClearColor(0x000000, 1); gl.info.autoReset = false;
    this.world = new WorldView(this.q); this.actors = new ActorsView(this.chars, this.q); this.pipe = new Pipeline(gl, this.q);
  }
  async load(terrain: TerrainChunk[], placed: Placed[], phys: Physics, step: (label: string, f: number) => void): Promise<void> {
    await this.world.load(terrain, placed, step); const s = this.world.scene; this.dyn = new Dynamics(this.world, placed); this.fx = new Effects(this.q.particles, spriteSheet(), this.world.kit, 3); this.fx.shield = (a) => this.actors.shield(a); this.rig = new CameraRig(phys, this.w / this.h); this.hall = new Hall(this.world, this.chars, this.q); this.vista = new FungalVista(this.world); s.add(this.vista.disc);
    const l = this.lantern; l.castShadow = this.q.lantern > 0; l.shadow.mapSize.set(this.q.lantern || 128, this.q.lantern || 128); l.shadow.bias = -0.003; l.shadow.normalBias = 0.06; l.shadow.radius = 2; l.shadow.camera.near = 0.12; l.shadow.autoUpdate = false; s.add(l, this.fill, this.spoils.group, this.actors.group, this.dyn.group, this.fx.group);
    this.setOptions(this.opt); this.resize(this.w, this.h);
  }
  setOptions(o: StageOptions): void { this.opt = o; this.pipe.look.bright = o.brightness; if (this.rig) { this.rig.fov = o.fov; this.rig.shakeScale = o.shake; } if (o.quality !== this.q.name) { /* texture sizes and pools need a reload; the rest changes live */ this.q = QUALITY[o.quality]; this.pipe.setQuality(this.q); this.actors.setQuality(this.q); this.world.setQuality(this.q); this.lantern.castShadow = this.q.lantern > 0; } this.resize(this.w, this.h); }
  /** The canvas in whole screen pixels, where the browser tells. At 150 % display scaling the page's own size is rounded and comes out a pixel off, which softens the whole picture. */
  exact: { w: number; h: number } | null = null;
  resize(cssW: number, cssH: number): void { this.w = Math.max(2, cssW); this.h = Math.max(2, cssH); const r = globalThis.devicePixelRatio || 1, d = Math.min(1, this.q.dpr / r) * this.opt.scale * this.dynamic, W = Math.max(2, Math.round((this.exact?.w ?? this.w * r) * d)), H = Math.max(2, Math.round((this.exact?.h ?? this.h * r) * d)); this.gl.setPixelRatio(1); this.gl.setSize(W, H, false); this.pipe.resize(W, H); this.vista?.resize(W, H); if (this.rig) { this.rig.cam.aspect = this.w / this.h; this.rig.cam.updateProjectionMatrix(); } }
  /**
   * Gets the whole chapter onto the graphics card behind the loading screen: every shader, texture and mesh, and one of each creature.
   * Everything in the world is drawn once, a single triangle of each, so that turning a corner later never stalls on something new.
   */
  async warm(): Promise<void> {
    if (this.warmed === this.q.name) return; const g = this.gl, s = this.world.scene, undo: (() => void)[] = [], cut = new Set<BufferGeometry>(); this.world.sun.visible = true; this.actors.lineUp(true, this.hero ?? undefined); this.fx.lineUp(true); if (this.hero) this.spoils.lineUp(true, this.hero);
    s.traverse((o) => {
      if ((o as Light).isLight) return; if (!o.visible) { o.visible = true; undo.push(() => { o.visible = false; }); } if (o.frustumCulled) { o.frustumCulled = false; undo.push(() => { o.frustumCulled = true; }); }
      const m = o as InstancedMesh, geo = m.geometry as BufferGeometry | undefined; if (m.isInstancedMesh) { const n = m.count; m.count = Math.min(1, n); undo.push(() => { m.count = n; }); }
      if (geo?.isBufferGeometry && !cut.has(geo)) { cut.add(geo); const { start, count } = geo.drawRange; geo.setDrawRange(start, Math.min(3, count)); undo.push(() => geo.setDrawRange(start, count)); }
    });
    const lamps = [this.world.sun, this.lantern].map((l) => l.shadow), auto = lamps.map((l) => l.autoUpdate);
    try { g.setRenderTarget(this.pipe.target); await g.compileAsync(s, this.rig.cam); for (const l of lamps) l.autoUpdate = l.needsUpdate = true; g.setRenderTarget(this.pipe.target); g.render(s, this.rig.cam); this.warmed = this.q.name; } catch { /* prepared on demand instead */ }
    lamps.forEach((l, i) => { l.autoUpdate = auto[i]; l.needsUpdate = true; }); for (const f of undo) f(); this.actors.lineUp(false); this.fx.lineUp(false); if (this.hero) this.spoils.lineUp(false, this.hero); g.setRenderTarget(null);
  }
  private warmed = ''; /** Who is being played: the plundered weapons are made for their hands. */ hero: HeroId | null = null; readonly spoils = new SpoilsView(this.chars);
  /** Size of the picture that is actually drawn. */
  get pixels(): { w: number; h: number } { const c = this.gl.domElement; return { w: c.width, h: c.height }; }
  /** Extra factor on the render scale, driven by measured frame time. */
  dynamic = 1; setDynamic(k: number): void { if (Math.abs(k - this.dynamic) < 0.01) return; this.dynamic = k; this.resize(this.w, this.h); }
  /** Sounds that belong to the scenery's own movements. */
  heard: ((e: SimEvent) => void) | null = null;
  /** Test hook: keep everything moving but draw nothing. */
  skip = false;
  events(list: SimEvent[]): void {
    for (const e of list) { for (const c of this.actors.clinch) if (c.on && e.t === 'fx' && (e.id === 'number' || e.kind === c.on) && Math.hypot(e.x - c.p.x, e.z - c.p.z) < 1.9) { e.x = c.p.x; e.y = c.p.y; e.z = c.p.z; break; } this.fx.event(e, this.rig.cam.position); } // claws tear where the claws are drawn
  }
  /** World point to CSS pixels, or null when behind the camera. */
  project(x: number, y: number, z: number, out: { x: number; y: number; d: number }): boolean { this.v.set(x, y, z); const d = this.v.distanceTo(this.rig.cam.position); this.v.project(this.rig.cam); out.x = (this.v.x * 0.5 + 0.5) * this.w; out.y = (0.5 - this.v.y * 0.5) * this.h; out.d = d; return this.v.z < 1; }

  render(sim: Sim, alpha: number, dt: number, look: LookInput, paused = false): void {
    this.frame++; const g = paused ? 0 : dt; this.t += g; U.uTime.value = this.t; const { rig, world, fx, pipe } = this, a = sim.actor, L = pipe.look;
    this.actors.update(sim, alpha, g, { camPitch: rig.pitch }, { npcs: world.isVisible('stonehaven') || world.isVisible('camp') || this.frame < 3 });
    for (const p of this.actors.struck.splice(0)) { fx.parts.burst({ n: 14, x: p.x, y: p.y, z: p.z, v: 2.6, vy: 1.6, g: 9, life: 0.45, size: 0.02, cell: 2, stretch: 0.5, c: [1, 0.62, 0.22], add: true }); this.heard?.({ t: 'sfx', id: 'amb_hammer', x: p.x, y: p.y, z: p.z, vol: 0.7 }); }
    rig.update(sim, alpha, dt, look, fx.shake); const cam = rig.cam; this.actors.clearView(sim, cam.position, dt); CameraRig.at(a, alpha, this.v); world.update(cam, this.v, dt, rig.cut || this.frame < 3);
    this.dyn.update(sim, g, fx.parts, cam.position); fx.update(sim, this.actors, g, alpha); this.spoils.update(sim, g, fx.parts, cam.position); this.spoils.aura(sim, this.actors, g, fx.parts, cam.position); this.ambient(sim, g, cam.position);
    this.light(sim, alpha, dt);
    // senses, wounds and grading
    const sense = sim.control === 'companion' ? sim.comp.senseAmt : 0; L.sense = sense; U.uSense.value = sense; U.uSenseTint.value.setRGB(...({ fen: [1.05, 0.92, 0.72], onyx: [0.8, 0.95, 1.2], bristle: [1.1, 0.86, 0.7], rune: [0.78, 0.9, 1.22] } as Record<string, [number, number, number]>)[sim.comp.def.id]);
    const low = a.alive ? Math.max(0, 0.32 - a.hp / a.maxHp) * 2.2 : 0.8; this.hurt = damp(this.hurt, a.hurt < 0.35 ? 0.85 : low * (0.75 + 0.25 * Math.sin(this.t * 4.4)), a.hurt < 0.35 ? 20 : 3, dt); L.hurt = this.hurt;
    L.keen = sim.comp.def.id === 'onyx' ? 2 : 1; L.exposure = world.exposure * (sim.control === 'companion' ? 1.14 : 1); L.bloom = 0.1; const out = sim.region.level === 0 && cam.position.z > 14; L.grade.setRGB(out ? 0.95 : 0.93, out ? 1 : 0.99, out ? 1.06 : 1.08); L.sat = out ? 1.02 : 1.08; L.fog = out ? 1.9 : 0.68;
    if (this.skip) return; this.gl.info.reset(); this.vista.render(this.gl, cam, world.isVisible('seal') ? this.dyn.eye : 0, this.t, L.exposure); pipe.render(world.scene, cam); this.count();
  }
  /** The character select hall, using the same pipeline as the world. */
  renderHall(dt: number): void {
    this.t += dt; U.uTime.value = this.t; U.uSense.value = 0; const h = this.hall, L = this.pipe.look; h.enter(); h.update(dt, this.w / this.h); this.pipe.lights.length = 0; L.exposure = 1.5; L.bloom = 0.12; L.sense = L.hurt = 0; L.sat = 1.04; L.grade.setRGB(1.02, 1, 0.97); if (!this.skip) { this.gl.info.reset(); this.pipe.render(h.scene, h.cam); this.count(); } h.leave();
  }
  private count(): void { const i = this.gl.info; this.stats.calls = i.render.calls; this.stats.tris = i.render.triangles; this.stats.programs = i.programs?.length ?? 0; this.stats.textures = i.memory.textures; this.stats.geometries = i.memory.geometries; this.stats.particles = this.fx.parts.count; }
  private light(sim: Sim, alpha: number, dt: number): void {
    const h = sim.hero, on = sim.lantern && h.mode !== 'downed', t = this.t, day = this.world.brightness({ x: h.p.x, y: h.p.y + 1, z: h.p.z }), want = on ? (sim.region.level === 0 && h.p.z > 20 ? 1.4 : 34 / (1 + day * 0.2)) : 0; this.lampK = damp(this.lampK, want, 7, dt); const l = this.lantern;
    CameraRig.at(h, alpha, this.v); const s = Math.sin(h.yaw), c = Math.cos(h.yaw), n = this.actors.model(h)?.root.getObjectByName('lantern'), tgt = this.lampAt; if (n && on) { n.updateWorldMatrix(true, false); this.v.setFromMatrixPosition(n.matrixWorld); this.v.y = Math.max(this.v.y - 0.05, h.p.y + 0.95); this.v.x += s * 0.16; this.v.z += c * 0.16; } else { this.v.x += c * 0.34 + s * 0.3; this.v.z += -s * 0.34 + c * 0.3; this.v.y += 1.05; }
    if (tgt.distanceToSquared(this.v) > 9) tgt.copy(this.v); else tgt.lerp(this.v, 1 - Math.exp(-dt * 16)); l.position.copy(tgt); this.world.lamp.copy(tgt); l.intensity = this.lampK * (1 + Math.sin(t * 11.3) * 0.025 + Math.sin(t * 7.1 + 1) * 0.03); l.shadow.autoUpdate = false; l.shadow.needsUpdate = this.q.lantern > 0 && this.lampK > 0.3 && this.frame % this.q.lanternEvery === 0;
    // a faint cool pool behind the shoulder keeps whoever is played readable
    const cp = sim.comp, far = Math.hypot(cp.p.x - h.p.x, cp.p.z - h.p.z) > 5 || !on, k = sim.region.level > 0 ? (sim.control === 'companion' ? (far ? 2 : 0.6) : 8.5) : sim.control === 'companion' ? 0 : 2.5, who = sim.control === 'companion' ? cp : h; this.fill.intensity = damp(this.fill.intensity, k, 4, dt); this.fill.color.copy(who === h ? PALE : COOL); { const bx = this.rig.cam.position.x - who.p.x, bz = this.rig.cam.position.z - who.p.z, bl = Math.hypot(bx, bz) || 1; this.fill.position.set(who.p.x + bx / bl * (who === h ? 1.5 : 0.8), who.p.y + (who === h ? 2.3 : 1.7), who.p.z + bz / bl * (who === h ? 1.5 : 0.8)); }
    const P = this.pipe.lights; P.length = 0; if (this.lampK > 0.2) P.push({ x: l.position.x, y: l.position.y, z: l.position.z, r: 11, c: WARM, k: this.lampK * 0.018 }); for (const q of this.fx.pool.lights) if (q.intensity > 0.2 && P.length < 5) P.push({ x: q.position.x, y: q.position.y, z: q.position.z, r: 8, c: q.color, k: q.intensity * 0.02 });
  }
  /** Motes, spores and drips that hang in the air around the camera. */
  private ambient(sim: Sim, dt: number, c: Vector3): void {
    const r = sim.region.id, b = this.fx.parts, R = (n: number): number => (Math.random() - 0.5) * n; if (!dt) return;
    if (Math.random() < dt * 9) { const glow = ['grotto', 'den', 'seal', 'waterworks', 'chasm'].includes(r); b.burst({ n: 1, x: c.x + R(12), y: c.y + R(6), z: c.z + R(12), v: 0.16, vy: glow ? 0.1 : 0.02, life: 6, size: glow ? 0.018 : 0.012, cell: 0, c: glow ? [0.25, 1, 0.8] : r === 'stonehaven' ? [1, 0.75, 0.4] : [0.9, 0.8, 0.65], a: glow ? 0.8 : 0.45, add: true, fadeIn: 1.4 }); }
    if (r !== 'stonehaven' && Math.random() < dt * 1.1) b.burst({ n: 1, x: c.x + R(9), y: c.y + 3 + Math.random() * 2, z: c.z + R(9), vy: -1, g: 9, life: 0.8, size: 0.09, cell: 2, stretch: 0.7, c: [0.7, 0.9, 1], a: 0.3 });
  }
  dispose(): void { this.actors.clear(); this.pipe.dispose(); this.gl.dispose(); }
}
const WARM = new Color(1, 0.56, 0.24), COOL = new Color(0x8fb4d8), PALE = new Color(0xc4ccd2);
void INTERACTS;
