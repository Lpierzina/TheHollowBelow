import { AdditiveBlending, Box3, Color, CylinderGeometry, DoubleSide, Group, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, ShaderMaterial, Vector3, type Object3D, type SkinnedMesh } from 'three';
import { HEROES } from '../data/heroes.ts';
import { SPOILS, type SpoilId } from '../data/spoils.ts';
import type { Sim } from '../sim/sim.ts';
import { FLIGHT } from '../sim/spoils.ts';
import type { HeroId } from '../world/entities.ts';
import type { ActorsView } from './actors.ts';
import type { Particles } from './fx/particles.ts';
import { lit, U } from './lit.ts';

/** The node of a plundered weapon in spoils_<hero>.glb. */
export const spoilNode = (hero: HeroId, id: SpoilId): string => `${HEROES[hero].weapon}_${id}`;
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), T = new Matrix4(), R = new Matrix4(), Q = new Quaternion(), P = new Vector3(), N = new Vector3(), C = new Vector3();
const size = (o: Object3D): Box3 => { const b = new Box3(); o.updateMatrixWorld(true); const inv = o.matrixWorld.clone().invert(); o.traverse((n) => { const m = n as Mesh; if (!m.isMesh) return; m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox!.clone().applyMatrix4(T.copy(inv).multiply(m.matrixWorld))); }); return b; };

/** Where a weapon is slung on a back: how high, and its lean to the side (degrees), away from whatever else is carried there. In the rest pose, in metres. */
const SLUNG: Record<string, { y: number; lean: number; out?: number }> = { orc: { y: 1.5, lean: 40 }, skullmother: { y: 1.26, lean: 38 }, warbraid: { y: 1.34, lean: -38, out: 0.03 }, longbow: { y: 1.5, lean: -38, out: 0.05 }, champion: { y: 1.12, lean: -38, out: 0.05 } };
const GAP = 0.055, backs = new Map<string, [number, number]>();
/** How far back the body reaches between the shoulders and below them, hair and loose cloth aside. */
function back(body: Object3D, kind: string, y: number): [number, number] {
  const had = backs.get(kind); if (had) return had; const r: [number, number] = [0, 0]; body.traverse((n) => { const m = n as SkinnedMesh; if (!m.isSkinnedMesh || /hair|mane|cloth|skirt/.test(m.name + (m.parent?.name ?? ''))) return; const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i++) { P.fromBufferAttribute(a, i).applyMatrix4(m.bindMatrix); if (Math.abs(P.x) > 0.2) continue; for (const k of [0, 1]) if (Math.abs(P.y - (k ? y - 0.22 : y + 0.16)) < 0.06) r[k] = Math.min(r[k], P.z); } }); backs.set(kind, r); return r;
}
/** One weapon, or a crossed pair of them, hung on somebody's back by the bone that carries it. */
export function sling(body: Object3D, kind: string, src: Object3D, pair: boolean): Group | null {
  const s = SLUNG[kind]; if (!s) return null; let inv: Matrix4 | null = null, bone: Object3D | null = null;
  body.traverse((n) => { const m = n as SkinnedMesh; if (bone || !m.isSkinnedMesh) return; const i = m.skeleton.bones.findIndex((b) => b.name === 'chest'); if (i >= 0) { bone = m.skeleton.bones[i]; inv = m.skeleton.boneInverses[i]; } }); if (!bone || !inv) return null;
  const g = new Group(), b = size(src), c = b.getCenter(new Vector3()), long = b.max.y - b.min.y, k = long > 1.5 ? 0.82 : 1, [hi, lo] = back(body, kind, s.y), tilt = Math.max(-0.3, Math.min(0.3, Math.atan2(hi - lo, 0.38))), z = Math.min(hi, lo) * 0.5 + (hi + lo) * 0.25 - GAP - (s.out ?? 0) - b.max.x, y = s.y - 0.03 + (long > 1.5 ? 0.2 : 0); g.name = 'slung'; g.applyMatrix4(inv);
  for (const side of pair ? [1, -1] : [1]) { // points down, flat against the back, the grip over a shoulder
    const o = src.clone(true), M = new Matrix4().makeTranslation(0, y, z - (side < 0 ? 0.045 : 0)).multiply(R.makeRotationAxis(X, tilt)).multiply(new Matrix4().makeRotationAxis(Z, Math.PI + s.lean * side * Math.PI / 180)).multiply(new Matrix4().makeRotationAxis(Y, Math.PI / 2)).multiply(new Matrix4().makeScale(k, k, k)).multiply(new Matrix4().makeTranslation(-c.x, -c.y, -c.z)); M.decompose(o.position, o.quaternion, o.scale); g.add(o);
  }
  (bone as Object3D).add(g); return g;
}

/** How each hero's weapon stands in the floor: points down or foot down, how deep, how far it leans (radians). */
const STAND: Record<HeroId, { down: boolean; deep: number; lean: number }> = { kael: { down: true, deep: 0.17, lean: 0.14 }, nyra: { down: true, deep: 0.11, lean: 0.24 }, bram: { down: true, deep: 0.03, lean: 0.09 }, elara: { down: false, deep: 0.14, lean: 0.1 } };
interface Shown { g: Group; mats: MeshStandardMaterial[]; halo: ShaderMaterial; shaft: ShaderMaterial; aura: Group; top: number }

/** Plundered weapons that have come loose: through the air, into the floor, and alight there until somebody takes them. */
export class SpoilsView {
  readonly group = new Group(); private readonly shown = new Map<string, Shown>(); private readonly lib: { spoil(h: HeroId, id: SpoilId): Object3D | null }; private t = 0;
  private readonly disc = new PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2); private readonly tube = new CylinderGeometry(0.5, 0.34, 3.4, 18, 1, true).translate(0, 1.7, 0);
  constructor(lib: { spoil(h: HeroId, id: SpoilId): Object3D | null }) { this.lib = lib; this.group.name = 'spoils'; }
  private glow(c: readonly number[], frag: string): ShaderMaterial { return new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms: { c: { value: new Color(c[0], c[1], c[2]) }, a: { value: 0 }, uTime: U.uTime, uNoise: U.uNoise }, vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main() { vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: `uniform vec3 c; uniform float a, uTime; uniform highp sampler3D uNoise; varying vec2 vUv; varying vec3 vN, vV; void main() { ${frag} }` }); }
  private make(h: HeroId, id: SpoilId): Shown | null {
    const src = this.lib.spoil(h, id); if (!src) return null; const s = STAND[h], g = new Group(), b = size(src), mats: MeshStandardMaterial[] = [], own = new Map<unknown, MeshStandardMaterial>();
    for (const side of h === 'nyra' ? [1, -1] : [1]) { const o = src.clone(true), q = new Group(); if (s.down) { o.rotation.z = Math.PI; o.position.set(0, b.max.y - s.deep, 0); } else o.position.set(0, -b.min.y - s.deep, 0); q.add(o); q.rotation.set(0.05 * side, side > 0 ? 0 : 0.7, s.lean * side); q.position.x = h === 'nyra' ? 0.13 * side : 0; g.add(q); }
    g.traverse((n) => { const m = n as Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; const f = m.material as MeshStandardMaterial; let c = own.get(f); if (!c) { c = lit(f.clone(), { rim: 0.35, nearFade: 0.42 }); own.set(f, c); mats.push(c); } m.material = c; });
    const col = SPOILS[id].glow, halo = this.glow(col, 'float r = length(vUv - 0.5) * 2.0, n = texture(uNoise, vec3(vUv * 1.3, uTime * 0.05)).r; gl_FragColor = vec4(c * (0.5 + n), a * pow(max(1.0 - r, 0.0), 2.2));'), shaft = this.glow(col, 'float f = abs(dot(normalize(vN), normalize(vV))), n = texture(uNoise, vec3(vUv.x * 2.0, vUv.y * 0.7 - uTime * 0.12, uTime * 0.05)).r, h = 1.0 - vUv.y; gl_FragColor = vec4(c * (0.4 + n), a * smoothstep(0.0, 0.9, f) * h * h * (0.3 + 0.7 * n) * smoothstep(0.0, 0.05, vUv.y));');
    const aura = new Group(), d = new Mesh(this.disc, halo), t = new Mesh(this.tube, shaft); d.position.y = 0.05; d.renderOrder = 4; t.renderOrder = 6; aura.add(d, t); return { g, mats, halo, shaft, aura, top: b.max.y - b.min.y - s.deep };
  }
  private drop(k: string): void { const s = this.shown.get(k); if (!s) return; s.g.removeFromParent(); s.aura.removeFromParent(); for (const m of [...s.mats, s.halo, s.shaft]) m.dispose(); this.shown.delete(k); }
  /** Everything drawn once, for the graphics card to know it. */
  lineUp(on: boolean, h: HeroId): void { const k = h + ':ember:warm'; if (on) { const s = this.make(h, 'ember'); if (s) { this.shown.set(k, s); this.group.add(s.g, s.aura); } } else this.drop(k); }

  update(sim: Sim, dt: number, b: Particles, cam: Vector3): void {
    this.t += dt; const h = sim.hero.def.id, live = new Set<string>(), t = this.t;
    for (const l of sim.spoils.lying) {
      const far = Math.hypot(l.p.x - cam.x, l.p.y - cam.y, l.p.z - cam.z); if (far > 60) continue; const k = `${h}:${l.id}`; let s = this.shown.get(k); if (!s) { const n = this.make(h, l.id); if (!n) continue; s = n; this.shown.set(k, s); this.group.add(s.g, s.aura); } live.add(k);
      const u = Math.min(1, l.t / FLIGHT), since = l.t - FLIGHT, c = SPOILS[l.id].glow, g = s.g; g.position.set(l.from.x + (l.p.x - l.from.x) * u, l.from.y + (l.p.y - l.from.y) * u + Math.sin(u * Math.PI) * 1.05 - (u < 1 ? s.top * 0.5 * Math.sin(u * Math.PI) : 0), l.from.z + (l.p.z - l.from.z) * u);
      g.quaternion.setFromAxisAngle(Y, l.yaw); if (u < 1) g.quaternion.multiply(Q.setFromAxisAngle(Z, (1 - u) * -Math.PI * 4)); else if (since < 0.5) g.quaternion.multiply(Q.setFromAxisAngle(Z, Math.sin(since * 46) * 0.07 * (1 - since / 0.5) ** 2)); // quivers where it has struck
      const on = Math.max(0, Math.min(1, since / 0.6)), beat = 0.82 + 0.18 * Math.sin(t * 2.1 + l.yaw), close = Math.max(0, 1 - Math.hypot(sim.hero.p.x - l.p.x, sim.hero.p.z - l.p.z) / 4); for (const m of s.mats) m.emissiveIntensity = 1.5 + on * beat * (1.1 + close);
      s.aura.position.set(l.p.x, l.p.y, l.p.z); s.halo.uniforms.a.value = on * beat * (0.4 + close * 0.18); s.shaft.uniforms.a.value = on * beat * 0.34 * (1 - close * 0.45); if (far > 26) continue;
      if (u < 1) b.burst({ n: 2, x: g.position.x, y: g.position.y + s.top * 0.4, z: g.position.z, r: 0.3, v: 0.4, life: 0.5, size: 0.06, cell: 0, c, add: true }); else if (Math.random() < dt * 16) motes(b, l.id, P.set(l.p.x, l.p.y + Math.random() * s.top * 0.9, l.p.z), 0.24, 1);
    }
    for (const k of this.shown.keys()) if (!live.has(k) && !k.endsWith(':warm')) this.drop(k);
  }
  /** What comes off the one in the hero's hand, and off those that are still on somebody's back. */
  aura(sim: Sim, actors: ActorsView, dt: number, b: Particles, cam: Vector3): void {
    const h = sim.hero, w = sim.spoils.wield; if (w && h.solid > 0.5) for (const side of ['r', 'l'] as const) if ((side === 'r' || h.def.id === 'nyra') && Math.random() < dt * (h.def.id === 'nyra' ? 6 : 10) && actors.edge(h, side, C, N)) motes(b, w, P.copy(C).lerp(N, Math.random()), 0.03, 0.7);
    for (const { f } of sim.spoils.fires.values()) if (Math.hypot(f.p.x - cam.x, f.p.z - cam.z) < 30) { const r = f.radius * 0.8, y = f.p.y + f.height * (0.25 + Math.random() * 0.6); b.burst({ n: Math.min(3, dt * 45), x: f.p.x, y, z: f.p.z, r, vy: 1.1, v: 0.25, life: 0.5, size: 0.3, grow: -0.25, cell: 6, c: [1, 0.5, 0.12], c2: [1, 0.12, 0.02], add: true, a: 0.7, fadeIn: 0.15 }); if (Math.random() < dt * 9) b.burst({ n: 1, x: f.p.x, y: y + 0.3, z: f.p.z, r, vy: 1.6, v: 0.5, life: 1.1, size: 0.035, cell: 0, c: [1, 0.45, 0.1], add: true }); }
    for (const f of sim.foes) { const id = sim.spoils.carriedBy(f); if (!id || Math.hypot(f.p.x - cam.x, f.p.z - cam.z) > 30 || !actors.node(f, 'slung', C)) continue; const y = f.p.y + f.height * 0.72, x = f.p.x - Math.sin(f.yaw) * (f.radius + 0.1), z = f.p.z - Math.cos(f.yaw) * (f.radius + 0.1); if (Math.random() < dt * 9) motes(b, id, P.set(x, y, z), 0.34, 1); if (Math.random() < dt * 5) b.burst({ n: 1, x, y, z, r: 0.06, life: 0.9, size: 0.95, cell: 0, c: SPOILS[id].glow, a: 0.13, add: true, fadeIn: 0.45 }); }
  }
}
/** Embers, drops, sparks or flecks of gold, after the weapon's nature. */
function motes(b: Particles, id: SpoilId, p: Vector3, r: number, k: number): void {
  const at = { n: 1, x: p.x, y: p.y, z: p.z, r, add: true, c: SPOILS[id].glow as [number, number, number] };
  if (id === 'ember') b.burst({ ...at, vy: 0.75 * k, v: 0.22, drag: 0.4, life: 1.1, size: 0.032, cell: 0, c2: [0.7, 0.05, 0.01] }); else if (id === 'red') b.burst({ ...at, vy: -0.1, g: 1.4, life: 0.75, size: 0.036, cell: 0, c2: [0.35, 0, 0.02] }); else if (id === 'storm') b.burst({ ...at, v: 1.5 * k, drag: 4, life: 0.24, size: 0.07, cell: 2, stretch: 1.3, c: [0.5, 0.78, 1] }); else b.burst({ ...at, vy: 0.16, v: 0.08, life: 1.3, size: 0.05, cell: 7, spin: 1.5, fadeIn: 0.3 });
}
