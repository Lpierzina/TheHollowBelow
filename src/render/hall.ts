import { AmbientLight, BoxGeometry, BufferAttribute, Color, Data3DTexture, Group, LinearFilter, Mesh, PerspectiveCamera, PlaneGeometry, PointLight, RGBAFormat, Scene, SpotLight, UnsignedByteType, Vector3, type BufferGeometry } from 'three';
import { HEROES, HERO_IDS, type AttackDef } from '../data/heroes.ts';
import { COMPANIONS } from '../data/companions.ts';
import { LIGHT_SCALE } from '../world/light.ts';
import type { HeroId } from '../world/entities.ts';
import { damp } from '../sim/math.ts';
import type { CharacterLibrary, Model } from './actors.ts';
import { Particles } from './fx/particles.ts';
import { U } from './lit.ts';
import type { Quality } from './quality.ts';
import { spriteSheet } from './textures.ts';
import type { WorldView } from './world/world.ts';

export type HallMove = 'attack' | 'guard' | 'signature' | 'companion' | 'sense';
const GAP = 7, STEP = [-1.5, -0.5, 0.5, 1.5].map((k) => k * GAP), D = Math.PI / 180;
/** Lamps: x, y, z, reach, strength, colour. */
const WARM: [number, number, number] = [1, 0.56, 0.24], COOL: [number, number, number] = [0.35, 0.55, 0.75], LAMPS: [number, number, number, number, [number, number, number]][] = [...STEP.flatMap((x): [number, number, number, number, [number, number, number]][] => [[x - 1.9, 2.5, -1.4, 0.8, WARM], [x + 1.7, 2.35, -2.5, 0.75, WARM]]), [0, 4, 6, 0.2, COOL]];
interface Play { name: string; atk: AttackDef | null; time: number; t: number; who: 'h' | 'c'; guard?: boolean }
/** `rest`: seconds until the next small gesture, `gaze`: seconds left of the present glance, `at`: whom the pair is looking at. */
interface Station { id: HeroId; spin: Group; h: Model | null; c: Model | null; yaw: number; q: Play[]; rest: number; gaze: number; at: 'you' | 'other' | 'away' }
const MOOD: Record<HeroId, number> = { kael: 5.4, nyra: 5.2, bram: 5, elara: 5.2 };

/** The lodge's expedition hall: four pairs waiting by lamplight, one camera walking between them. */
export class Hall {
  readonly scene = new Scene(); readonly cam = new PerspectiveCamera(33, 1.6, 0.1, 80); private readonly parts: Particles; private readonly st: Station[]; private i = 0; private x = STEP[0]; private t = 0; private readonly key = new SpotLight(0xffb878, 95, 14, 0.5, 0.75, 1.5); private readonly rim = new PointLight(0x9cc4e8, 9, 5, 1.8); private readonly low = new PointLight(0xa8c8ee, 0, 6, 1.6); private dark = 0; private readonly lib: CharacterLibrary; private readonly q: Quality; private save: { vol: Data3DTexture | null; min: Vector3; inv: Vector3; med: Data3DTexture | null; mmin: Vector3; minv: Vector3; ut: number } | null = null; private readonly vol: Data3DTexture; private readonly med: Data3DTexture; private readonly fires: Vector3[] = [];
  constructor(w: WorldView, lib: CharacterLibrary, q: Quality) {
    this.lib = lib; this.q = q; const s = this.scene, kit = w.kit, put = (n: string, x: number, y: number, z: number, yaw = 0, k = 1): void => { if (!kit.has(n)) return; const o = kit.spawn(n); o.position.set(x, y, z); o.rotation.y = yaw * D; o.scale.setScalar(k); s.add(o); };
    const plane = (g: BufferGeometry, mat: string, uv: number, shade: [number, number, number]): Mesh => { const p = g.getAttribute('position'), t = g.getAttribute('uv'); for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) * uv, t.getY(i) * uv); g.setAttribute('color', new BufferAttribute(new Float32Array(p.count * 3).map((_, i) => shade[i % 3]), 3)); const m = new Mesh(g, w.lib.get(mat, 'hall')); m.receiveShadow = true; m.castShadow = false; s.add(m); return m; };
    // room shell: board floor, plastered stone, a dark beamed ceiling
    const L = GAP * 4 + 8, floor = plane(new PlaneGeometry(L, 12), 'wood_planks', 1, [0.62, 0.55, 0.5]); { const t = floor.geometry.getAttribute('uv'), p = floor.geometry.getAttribute('position'); for (let i = 0; i < t.count; i++) t.setXY(i, p.getX(i), p.getY(i)); } floor.rotation.x = -Math.PI / 2;
    const wall = (g: PlaneGeometry, mat: string, shade: [number, number, number]): Mesh => { const m = plane(g, mat, 1, shade), t = m.geometry.getAttribute('uv'), p = m.geometry.getAttribute('position'); for (let i = 0; i < t.count; i++) t.setXY(i, p.getX(i), p.getY(i)); return m; };
    wall(new PlaneGeometry(L, 1.5), 'masonry', [0.55, 0.53, 0.52]).position.set(0, 0.75, -3.9); wall(new PlaneGeometry(L, 4), 'wood_aged', [0.62, 0.5, 0.4]).position.set(0, 3.5, -4); for (const e of [-1, 1]) { const m = wall(new PlaneGeometry(12, 6), 'masonry', [0.45, 0.45, 0.46]); m.position.set((e * L) / 2, 3, 1); m.rotation.y = -e * Math.PI / 2; }
    const beam = (x: number, y: number, z: number, a: number, b: number, c: number): void => { const g = new BoxGeometry(a, b, c), m = plane(g, 'wood_aged', Math.max(a, b, c), [0.5, 0.44, 0.38]); m.position.set(x, y, z); m.castShadow = true; };
    beam(0, 1.56, -3.86, L, 0.16, 0.2); beam(0, 4.5, -3.8, L, 0.34, 0.34); beam(0, 4.5, 0.6, L, 0.34, 0.34); for (let i = 0; i <= 4; i++) { const x = (i - 2) * GAP; beam(x, 2.4, -3.75, 0.34, 4.8, 0.34); beam(x, 4.78, -1.6, 0.3, 0.3, 6);  }
    const X = STEP; for (const x of X) { put('hanging_lamp', x - 1.9, 3.5, -1.4, x * 31, 1); put('hanging_lamp', x + 1.7, 3.35, -2.5, x * 17, 1); put('banner', x - 0.1, 0, -3.55, 0, 0.95); }
    // what each pair would keep nearby
    put('tool_rack', X[0] + 1.6, 0, -3.5, 0); put('crate_a', X[0] - 1.8, 0, -3, 12); put('rope_coil', X[0] - 1.8, 0.87, -3, 40); put('backpack', X[0] - 0.9, 0, -3.1, 20); put('firewood', X[0] - 3.1, 0, -3.1, 0, 0.8);
    put('shelf', X[1] + 1.5, 0, -3.5, 0); put('barrel', X[1] - 1.9, 0, -3.1, 0); put('barrel', X[1] - 2.6, 0, -2.6, 70, 0.95); put('sack_pile', X[1] - 1, 0, -3.2, 10); put('bedroll', X[1] + 0.4, 0, -3.2, 82);
    put('workbench', X[2] + 1.5, 0, -3.2, 0); put('ore_pile', X[2] - 2, 0, -3, 30, 0.7); put('miner_helmet', X[2] + 1.9, 0.92, -3.15, 210); put('pickaxe', X[2] - 1, 0, -3.55, 0); put('crate_b', X[2] - 2.7, 0, -3.2, 8);
    put('map_crate', X[3] - 1.7, 0, -3, 10); put('camp_table', X[3] + 1.6, 0, -3.1, 4); put('journal', X[3] + 1.5, 0.78, -3.05, 24); put('crystal_small_a', X[3] + 2.1, 0.76, -3.15, 0, 0.9); put('shelf', X[3] - 0.2, 0, -3.55, 0);
    this.parts = new Particles(300, spriteSheet()); s.add(this.parts.soft.mesh, this.parts.glow.mesh); this.st = HERO_IDS.map((id, i) => { const spin = new Group(); spin.position.set(X[i], 0, 0); s.add(spin); return { id, spin, h: null, c: null, yaw: 0, q: [], rest: 1.8, gaze: 3, at: 'you' }; });
    const pd = this.kitStand(w); pd.position.set(X[3] + 0.82, 0, 0.1); this.st[3].spin.attach(pd); s.add(pd); this.st[3].spin.attach(pd);
    const k = this.key; k.castShadow = true; k.shadow.mapSize.set(1024, 1024); k.shadow.bias = -0.0006; k.shadow.normalBias = 0.03; k.shadow.camera.near = 1; s.add(k, k.target, this.rim, this.low, new AmbientLight(0x2a3444, 0.5));
    // a small light volume and haze of its own, so everything keeps using the same materials
    const X0 = -L / 2, n = [48, 14, 24], c = [L / n[0], 6 / n[1], 13 / n[2]], b = new Uint8Array(n[0] * n[1] * n[2] * 4); for (let kz = 0, o = 0; kz < n[2]; kz++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++, o += 4) { const x = X0 + (i + 0.5) * c[0], y = (j + 0.5) * c[1], z = -4.5 + (kz + 0.5) * c[2], v = [0.012, 0.014, 0.02]; for (const [lx, ly, lz, p, col] of LAMPS) { const d = (x - lx) ** 2 + (y - ly) ** 2 + (z - lz) ** 2, f = (p * 0.55) / (0.7 + d); for (let a = 0; a < 3; a++) v[a] += col[a] * f; } for (let a = 0; a < 3; a++) b[o + a] = Math.min(255, Math.sqrt(v[a] / LIGHT_SCALE) * 255); }
    const tx = (d: Uint8Array, x: number, y: number, z: number): Data3DTexture => { const t = new Data3DTexture(d as Uint8Array<ArrayBuffer>, x, y, z); t.format = RGBAFormat; t.type = UnsignedByteType; t.minFilter = t.magFilter = LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; }; this.vol = tx(b, n[0], n[1], n[2]); this.med = tx(new Uint8Array([200, 160, 120, 90]), 1, 1, 1); this.dim = { min: new Vector3(X0, 0, -4.5), inv: new Vector3(1 / L, 1 / 6, 1 / 13) }; this.fires.length = 0;
  }
  private readonly v = new Vector3(); private readonly dim: { min: Vector3; inv: Vector3 };
  /** A turned post with a crossbar for the raven. */
  private kitStand(w: WorldView): Group { const g = new Group(), m = w.lib.get('wood_aged', 'hall'), box = (a: number, b: number, c: number, y: number): void => { const geo = new BoxGeometry(a, b, c); geo.setAttribute('color', new BufferAttribute(new Float32Array(geo.getAttribute('position').count * 3).fill(0.6), 3)); const o = new Mesh(geo, m); o.position.y = y; o.castShadow = o.receiveShadow = true; g.add(o); }; box(0.07, 1.12, 0.07, 0.56); box(0.5, 0.05, 0.05, 1.12); box(0.4, 0.05, 0.4, 0.025); return g; }
  /** Fills any station whose models have arrived. */
  private fill(): void { for (const s of this.st) { const c = HEROES[s.id].companion; if (!s.h && this.lib.has(s.id) && this.lib.clips) { s.h = this.lib.make(s.id, this.q, 1, false); if (s.h) s.spin.add(s.h.root); } if (!s.c && this.lib.has(c)) { s.c = this.lib.make(c, this.q, 1, false); if (s.c) s.spin.add(s.c.root); } } }
  get index(): number { return this.i; }
  focus(i: number): void { if (i !== this.i) { const s = this.st[i]; s.yaw = 0; s.rest = 1.8; s.at = 'you'; s.gaze = 3.5; } this.i = Math.max(0, Math.min(3, i)); }
  turn(r: number): void { this.st[this.i].yaw += r; }
  play(m: HallMove): void {
    const s = this.st[this.i], h = HEROES[s.id], c = COMPANIONS[h.companion], atk = (a: AttackDef, who: 'h' | 'c'): Play => ({ name: a.anim, atk: a, time: a.windup + a.active + a.recover, t: 0, who });
    s.q = m === 'attack' ? [...h.lights, h.heavy].map((a) => atk(a, 'h')) : m === 'signature' ? [atk(h.signature, 'h')] : m === 'guard' ? [{ name: '', atk: null, time: 1.8, t: 0, who: 'h', guard: true }] : m === 'companion' ? [atk(c.light, 'c'), atk(c.heavy, 'c')] : [{ name: c.distract.anim, atk: null, time: c.distract.time, t: 0, who: 'c' }];
  }
  /** Swaps the shared light volume for the hall's own, and back. */
  enter(): void { if (this.save) return; const c = (v: { value: Vector3 }): Vector3 => v.value.clone(); this.save = { vol: U.uVol.value, min: c(U.uVolMin), inv: c(U.uVolInv), med: U.uMed.value, mmin: c(U.uMedMin), minv: c(U.uMedInv), ut: 0 }; U.uVol.value = this.vol; U.uVolMin.value.copy(this.dim.min); U.uVolInv.value.copy(this.dim.inv); U.uMed.value = this.med; U.uMedMin.value.copy(this.dim.min); U.uMedInv.value.copy(this.dim.inv); this.x = STEP[this.i]; }
  leave(): void { const s = this.save; if (!s) return; this.save = null; U.uVol.value = s.vol; U.uVolMin.value.copy(s.min); U.uVolInv.value.copy(s.inv); U.uMed.value = s.med; U.uMedMin.value.copy(s.mmin); U.uMedInv.value.copy(s.minv); }
  update(dt: number, aspect: number): void {
    this.t += dt; this.fill(); const t = this.t, goal = STEP[this.i]; this.x = damp(this.x, goal, 3.2, dt); const x = this.x, moving = Math.min(1, Math.abs(goal - x) / 3);
    for (let i = 0; i < 4; i++) {
      const s = this.st[i], near = Math.abs(STEP[i] - x) < GAP * 1.35; s.spin.visible = near; if (!near) continue; s.spin.rotation.y = damp(s.spin.rotation.y, s.yaw, 9, dt); const p = s.q[0]; if (p) { p.t += dt; if (p.t >= p.time) s.q.shift(); }
      const ph = p ? (p.atk ? (p.t < p.atk.windup ? p.t / p.atk.windup : p.t < p.atk.windup + p.atk.active ? 1 + (p.t - p.atk.windup) / p.atk.active : 2 + Math.min(1, (p.t - p.atk.windup - p.atk.active) / p.atk.recover)) : p.t / p.time) : 0;
      // left to themselves they look at you, at each other, around the room, and now and then do something of their own
      const here = i === this.i && moving < 0.2; if (here && !s.q.length && (s.rest -= dt) < 0) { s.rest = 7 + Math.random() * 6; s.q.push({ name: 'mood', atk: null, time: MOOD[s.id], t: 0, who: 'h' }); }
      if ((s.gaze -= dt) < 0) { const r = Math.random(); s.at = s.at !== 'you' ? 'you' : r < 0.55 ? 'other' : 'away'; s.gaze = s.at === 'you' ? 3.5 + r * 4 : 1.4 + r * 1.4; }
      const a = -s.spin.rotation.y, ex = x - STEP[i] + Math.sin(t * 0.3) * 0.3, local = (wx: number, y: number, z: number): { x: number; y: number; z: number } => ({ x: wx * Math.cos(a) + z * Math.sin(a), y, z: -wx * Math.sin(a) + z * Math.cos(a) }), eye = local(ex, 1.6, 5.6), bird = s.id === 'elara', them = bird ? { x: 0.82, y: 1.35, z: 0.1 } : { x: 0.62, y: s.id === 'bram' ? 0.4 : 0.8, z: 0.7 }, face = { x: -0.5, y: 1.62, z: 0.05 }, mood = p?.name === 'mood';
      for (const who of ['h', 'c'] as const) {
        const m = s[who]; if (!m) continue; const v = m.view, mine = p?.who === who; v.action = mine ? p.name : ''; v.phase = mine ? ph : 0; v.guard = !!(mine && p.guard); v.alert = who === 'c' ? 0.15 : 0; v.hurt = 99;
        v.look = !here ? null : who === 'h' ? (s.at === 'other' ? them : s.at === 'you' ? eye : null) : mood || s.at === 'other' ? face : s.at === 'away' ? eye : null;
        if (who === 'h') { v.x = -0.5; v.z = 0; v.yaw = 0.2; v.extra.lantern = 1; v.extra.groundY = 0; } else if (bird) { v.x = 0.82; v.y = 1.145; v.z = 0.1; v.yaw = -0.35; v.mode = 'perch'; } else { v.x = 0.6; v.z = 0.42; v.yaw = -0.55; } m.update(dt);
      }
      if (mood && bird && s.h && ph > 0.3 && ph < 0.72 && Math.random() < dt * 60) { const o = s.h.bone('sock_hand_l'); if (o) { o.getWorldPosition(this.v); this.parts.burst({ n: 1, x: this.v.x, y: this.v.y + 0.09, z: this.v.z, r: 0.03, v: 0.12, vy: 0.22, life: 0.9, size: 0.035, cell: 0, c: [0.45, 0.75, 1], a: 0.9, add: true }); } }
    }
    const k = this.key; k.position.set(x - 2.4, 4.1, 3.6); k.target.position.set(x + 0.1, 0.9, 0); this.rim.position.set(x + 2, 2.5 - 0.5 * this.dark, -2.2 + 0.7 * this.dark);
    // black fur against a dark wall: moonlight from behind and a little from below, only where the panther stands
    this.dark += ((HEROES[this.st[this.i].id].companion === 'onyx' ? 1 : 0) - this.dark) * (1 - Math.exp(-3 * dt)); this.rim.intensity = 9 + 30 * this.dark; this.low.intensity = 9 * this.dark; this.low.position.set(x + 2.5, 1.0, 2.2);
    if (Math.random() < dt * 12) this.parts.burst({ n: 1, x: x + (Math.random() - 0.5) * 6, y: Math.random() * 3.4, z: (Math.random() - 0.5) * 5, v: 0.1, vy: 0.03, life: 6, size: 0.012, cell: 0, c: [1, 0.72, 0.4], a: 0.6, add: true, fadeIn: 1.5 }); this.parts.update(dt);
    const c = this.cam, wide = Math.min(1.25, aspect / (16 / 9)); c.aspect = aspect; c.position.set(x + Math.sin(t * 0.23) * 0.12, 1.42 + Math.sin(t * 0.31) * 0.03, 5.75 + moving * 0.5 + (wide < 1 ? (1 / wide - 1) * 4 : 0)); c.lookAt(x, 1.02, 0); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
}
