import { AdditiveBlending, Box3, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Object3D, OctahedronGeometry, PlaneGeometry, PointLight, Quaternion, RingGeometry, ShaderMaterial, SphereGeometry, Vector3, type Texture } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Actor } from '../../sim/actor.ts';
import type { SimEvent } from '../../sim/events.ts';
import type { Sim } from '../../sim/sim.ts';
import type { Projectile } from '../../sim/combat.ts';
import type { ActorsView } from '../actors.ts';
import { lit, U } from '../lit.ts';
import type { PropKit } from '../world/props.ts';
import { climbBoxes } from '../world/props.ts';
import { ARENA, ROUTES } from '../../world/entities.ts';
import { Debris, Fissures } from './debris.ts';
import { Ribbon } from './ribbon.ts';
import { Particles } from './particles.ts';

type RGB = [number, number, number];
const TEAL: RGB = [0.16, 1, 0.78], AMBER: RGB = [1, 0.52, 0.16], EMBER: RGB = [1, 0.32, 0.08], FROST: RGB = [0.45, 0.8, 1], DUST: RGB = [0.62, 0.55, 0.46], PALE: RGB = [0.9, 0.92, 1], BLOOD: RGB = [0.24, 0.6, 0.5], GOLD: RGB = [1, 0.8, 0.4];
const SPIN = new Quaternion(), Q = new Quaternion(), V = new Vector3(), W = new Vector3(), M = new Matrix4(), Z = new Vector3(0, 0, 1), Y = new Vector3(0, 1, 0), S1 = new Vector3(1, 1, 1);
/** Short-lived lights borrowed from a fixed pool, so the shader's light count never changes. */
export class LightPool {
  readonly lights: PointLight[]; private readonly s: { t: number; life: number; k: number }[];
  constructor(n: number) { this.lights = Array.from({ length: n }, () => { const l = new PointLight(0xffffff, 0, 9, 1.7); l.castShadow = false; return l; }); this.s = this.lights.map(() => ({ t: 1, life: 0, k: 0 })); }
  flash(p: { x: number; y: number; z: number }, c: RGB, k: number, life: number, r = 9): void { let b = 0, bv = 1e9; this.s.forEach((s, i) => { const v = s.life > 0 ? s.k * (1 - s.t / s.life) : -1; if (v < bv) { bv = v; b = i; } }); const l = this.lights[b]; l.position.set(p.x, p.y, p.z); l.color.setRGB(...c); l.distance = r; this.s[b] = { t: 0, life, k }; l.intensity = k; }
  update(dt: number): void { this.s.forEach((s, i) => { if (s.life <= 0) return; s.t += dt; const f = 1 - s.t / s.life; if (f <= 0) { s.life = 0; this.lights[i].intensity = 0; } else this.lights[i].intensity = s.k * f * f; }); }
}
export interface NumberLabel { x: number; y: number; z: number; text: string; kind: string; t: number }

/** A splinter of ice, six-sided, long in front and short behind. Flies along +Z. */
function iceShard(): BufferGeometry {
  const tip = new ConeGeometry(0.062, 0.36, 6, 1, true); tip.rotateX(Math.PI / 2); tip.translate(0, 0, 0.18); const back = new ConeGeometry(0.062, 0.15, 6, 1, true); back.rotateX(-Math.PI / 2); back.translate(0, 0, -0.075);
  const g = mergeGeometries([tip.toNonIndexed(), back.toNonIndexed()]); g.computeVertexNormals(); return g;
}
/** What a skitterer spits: a heavy drop with a tail and two that came loose from it. Flies along +Z. */
function spitDrop(): BufferGeometry {
  const drop = (r: number, tail: number, x: number, y: number, z: number): BufferGeometry => { const g = new IcosahedronGeometry(r, 3), p = g.attributes.position as BufferAttribute; for (let i = 0; i < p.count; i++) { const v = p.getZ(i) / r, k = v < 0 ? 1 - 0.75 * v * v : 1; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, v < 0 ? v * r * tail : v * r); } g.computeVertexNormals(); return g.translate(x, y, z); };
  return mergeGeometries([drop(0.07, 2.6, 0, 0, 0), drop(0.03, 2, 0.045, 0.03, -0.2), drop(0.022, 2, -0.035, -0.02, -0.27)]);
}
/** Thick, glowing amber: bright where it is deep, dark orange at the rim, with a wet glint. */
const SPIT = (): ShaderMaterial => new ShaderMaterial({ uniforms: { uTime: U.uTime },
  vertexShader: 'uniform float uTime; varying vec3 vN, vV; varying float vZ; void main() { vec3 p = position; p.xy *= 1.0 + 0.14 * sin(uTime * 31.0 + p.z * 38.0); vZ = p.z; vec4 m = modelViewMatrix * vec4(p, 1.0); vN = normalMatrix * normal; vV = -m.xyz; gl_Position = projectionMatrix * m; }',
  fragmentShader: 'varying vec3 vN, vV; varying float vZ; void main() { vec3 n = normalize(vN), v = normalize(vV); float d = clamp(dot(n, v), 0.0, 1.0), g = pow(clamp(dot(n, normalize(v + vec3(0.25, 0.8, 0.2))), 0.0, 1.0), 48.0); vec3 c = mix(vec3(0.34, 0.07, 0.01), vec3(1.9, 0.72, 0.08), pow(d, 1.6)) + vec3(0.9, 0.8, 0.5) * g; gl_FragColor = vec4(c, 1.0); }' });

/** A small clay pot with a rag in its neck. */
function firePot(): BufferGeometry {
  const body = new IcosahedronGeometry(0.1, 2), neck = new CylinderGeometry(0.045, 0.05, 0.07, 10, 1).toNonIndexed(), rag = new ConeGeometry(0.035, 0.11, 7, 1).toNonIndexed(); body.scale(1, 0.9, 1); neck.translate(0, 0.105, 0); rag.translate(0, 0.17, 0);
  const g = mergeGeometries([body, neck, rag]), n = g.attributes.position.count, k = body.attributes.position.count + neck.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const q = i < k ? [0.24, 0.1, 0.05] : [0.5, 0.36, 0.2]; c.set(q, i * 3); } g.setAttribute('color', new BufferAttribute(c, 3)); return g;
}
/** A handful of spikes that have just come up through a floor, leaning the way the blow went (+Z). */
function spikes(): BufferGeometry {
  const all: BufferGeometry[] = []; for (const [x, z, h, r, lean, side] of [[0, 0, 0.78, 0.115, 0.42, 0], [0.17, -0.1, 0.52, 0.085, 0.3, 0.3], [-0.19, 0.03, 0.58, 0.09, 0.5, -0.34], [0.08, 0.2, 0.4, 0.07, 0.72, 0.14], [-0.1, -0.2, 0.34, 0.065, 0.2, -0.2]]) { const g = new ConeGeometry(r, h, 5, 1, true).toNonIndexed(); g.translate(0, h / 2 - 0.06, 0); g.rotateY(x * 17); g.rotateX(lean); g.rotateZ(-side); g.translate(x, 0, z); all.push(g); } const g = mergeGeometries(all); g.computeVertexNormals(); return g;
}
/** As the crawlers wear them: teal, amethyst, amber. */
const GEMS: RGB[] = [[0.10, 0.62, 0.55], [0.42, 0.16, 0.78], [0.86, 0.42, 0.07]];

/** A goblin's arrow: crooked shaft, flint head and three red vanes, long enough to be seen coming. */
function goblinArrow(): BufferGeometry {
  const tint = (g: BufferGeometry, r: number, gr: number, b: number): BufferGeometry => { const n = g.index ? g.toNonIndexed() : g, c = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) { c[i] = r; c[i + 1] = gr; c[i + 2] = b; } n.setAttribute('color', new BufferAttribute(c, 3)); return n; };
  const shaft = new CylinderGeometry(0.0085, 0.0085, 0.62, 5); shaft.rotateX(Math.PI / 2); const head = new ConeGeometry(0.024, 0.085, 4); head.rotateX(Math.PI / 2); head.scale(1, 0.45, 1); head.translate(0, 0, 0.345); const parts = [tint(shaft, 0.2, 0.11, 0.05), tint(head, 0.34, 0.37, 0.4)];
  for (let i = 0; i < 3; i++) { const v = new PlaneGeometry(0.036, 0.13); v.rotateX(Math.PI / 2); v.translate(0.024, 0, -0.235); v.rotateZ(i * 2.0944 + 1.57); parts.push(tint(v, 0.5, 0.09, 0.05)); }
  return mergeGeometries(parts);
}
/** How a blow is drawn through the air: how far the arc is tipped (0 flat, negative from high on the right), whether it runs from left to right, its height, and whether it goes all the way round. */
type Arc = { tilt: number; back?: boolean; y?: number; round?: boolean; c?: RGB; /** How far into the blow the edge starts to move. */ at?: number };
const BONE: RGB = [0.5, 0.42, 0.34], GLOW: RGB = [0.75, 0.42, 0.12], STEEL: RGB = [0.62, 0.6, 0.55], STONE: RGB = [0.5, 0.42, 0.26];
const FOE_ARCS: Record<string, Arc> = { 'skitterer:attack5': { tilt: 0.05, y: 0.3, round: true, c: GLOW }, 'crawler:attack3': { tilt: 0, y: 0.5, round: true, c: [0.16, 0.5, 0.46] }, 'goblin:attack4': { tilt: 0.12, back: true, y: 0.6, c: BONE }, 'raider:attack5': { tilt: 0.02, y: 0.3, c: BONE } };
/** Those with red blood in them. */
const BLEEDS = new Set(['goblin', 'raider', 'orc', 'thornshot', 'pothelm', 'warbraid', 'skullmother', 'champion']), BOWS: Record<string, string> = { goblin: 'bow', thornshot: 'sock_hand_l', warbraid: 'sock_hand_l' };
/** The others leave a streak where the edge itself went: colour, brightness, how long it hangs, and the speeds between which it shows. */
const EDGE: Record<string, [RGB, number, number, number, number]> = { hero: [PALE, 1.05, 0.15, 5, 13], elara: [FROST, 1, 0.18, 4, 11], stalker: [BONE, 2, 0.16, 2.5, 7], orc: [STEEL, 1.25, 0.2, 4, 11], raider: [STEEL, 1.1, 0.13, 3, 9], thornshot: [STEEL, 0.9, 0.12, 3, 9], pothelm: [STEEL, 1.1, 0.13, 3, 9], warbraid: [STEEL, 1.15, 0.14, 3, 10], skullmother: [BONE, 1.5, 0.18, 4, 12], champion: [STEEL, 1.25, 0.18, 4, 11], warden: [STONE, 1, 0.26, 5, 13] };
/** Shoulders, elbows, waist, hips and knees of the Warden, in its own frame. */
/** From the grip of a thrown axe to the middle of its head. */
const HEAD = 0.34;
const JOINTS = [[1.27, 3.2, 0], [-1.38, 3.2, 0], [1.58, 2.4, 0.1], [-1.76, 2.3, 0.1], [0, 2.25, 0.3], [0.5, 1.9, 0], [-0.5, 1.9, 0], [0.6, 1.08, 0.2], [-0.6, 1.08, 0.2], [0, 3.6, 0.4]] as const;
const CORAL: RGB = [0.72, 0.86, 0.12];
/** Turns simulation events into light, sparks and motion, and draws the transient things no actor owns. */
export class Effects {
  readonly group = new Group(); readonly parts: Particles; readonly pool: LightPool; readonly numbers: NumberLabel[] = []; shake = 0; stop = 0; private t = 0;
  private samples: Mesh[] = [];
  /** One of everything that flies or stands up out of a floor, for the graphics card to get ready while loading. */
  lineUp(on: boolean): void { for (const m of this.samples) m.removeFromParent(); this.samples = on ? [...Object.entries(this.mats).flatMap(([k, m]) => (k in this.geo ? [new Mesh(this.geo[k as keyof typeof this.geo], m)] : [])), new Mesh(this.geo.spikes, this.gems[0])] : []; for (const m of this.samples) this.group.add(m); }
  /** Spikes standing in the floor, and what they are made of. */ private readonly risen: { m: Mesh; t: number; s: number }[] = []; private readonly gems: MeshStandardMaterial[];
  private readonly rings: { m: Mesh; t: number; life: number; r: number }[] = []; private readonly shots = new Map<number, Object3D>(); private whirl = 0; /** Gives the thrown shield its looks. */ shield: ((a: Actor) => Object3D | null) | null = null; private readonly stuck: { m: Mesh; t: number; k: number }[] = []; /** Which way a thrown axe flew when it struck. */ private readonly lies = new Map<number, number>(); private readonly geo: Record<string, BufferGeometry>; private readonly mats: Record<string, MeshStandardMaterial | ShaderMaterial>;
  private readonly shafts: Mesh[]; private lure = 0; private readonly beam: Mesh; private readonly bossBeam: Mesh; private readonly bossRing: Mesh; private readonly marks: InstancedMesh; private readonly stones: InstancedMesh; private readonly shell: Mesh; private readonly trail: Mesh; private readonly trailBehind: { value: number }; private readonly paths: InstancedMesh; private readonly ribbons: { r: Ribbon; key: string }[] = []; private readonly arcs: { m: Mesh; t: number; of: unknown; foe: number }[] = []; private readonly fullArc: BufferGeometry; private readonly fanArc: BufferGeometry; private readonly climb: Group; private readonly climbs = climbBoxes();
  private readonly debris = new Debris(); private readonly cracks = new Fissures(8); private crumb = 0;
  constructor(cap: number, tex: Texture, kit: PropKit, lights: number) {
    this.group.add(this.debris.group, this.cracks.group);
    this.group.name = 'fx'; this.parts = new Particles(cap, tex); this.pool = new LightPool(lights); this.group.add(this.parts.soft.mesh, this.parts.glow.mesh, ...this.pool.lights);
    const glowMat = (c: RGB, k = 1, a = 1, cut = 0): ShaderMaterial => new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms: { c: { value: new Color(...c).multiplyScalar(k) }, a: { value: a }, cut: { value: cut }, uTime: U.uTime, uNoise: U.uNoise }, vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 p = viewMatrix * w; vN = normalize(mat3(viewMatrix) * mat3(modelMatrix) * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform vec3 c; uniform float a, cut; varying vec2 vUv; varying vec3 vN, vV; void main() { float d = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(c * mix(1.0, 0.16 + 0.9 * d * d * d, cut), a); }' });
    const arrow = new CylinderGeometry(0.008, 0.008, 0.74, 5); arrow.rotateX(Math.PI / 2); const knife = new ConeGeometry(0.03, 0.26, 4); knife.rotateX(Math.PI / 2); knife.scale(1, 0.35, 1); const ember = new IcosahedronGeometry(0.17, 1), shard = new OctahedronGeometry(0.13, 0); shard.scale(0.6, 0.6, 2);
    const spit = spitDrop(); this.geo = { arrow, knife, bolt: iceShard(), ember, shard, spit, goblin: goblinArrow(), pot: firePot(), spikes: spikes() }; this.gems = GEMS.map((c) => lit(new MeshStandardMaterial({ color: new Color(...c).multiplyScalar(0.55), roughness: 0.16, metalness: 0.05, emissive: new Color(...c), emissiveIntensity: 0.55, side: DoubleSide }), { nearFade: 1.1 }) as MeshStandardMaterial); const steel = lit(new MeshStandardMaterial({ color: 0x9a8f80, roughness: 0.4, metalness: 0.6 }), { nearFade: 1.1 }) as MeshStandardMaterial;
    this.mats = { arrow: steel, knife: steel, bolt: glowMat([0.32, 0.72, 1], 2.1, 1, 1), ember: glowMat(EMBER, 3.2), shard: glowMat(TEAL, 2.2, 1, 1), spit: SPIT(), pot: lit(new MeshStandardMaterial({ vertexColors: true, roughness: 0.75, emissive: new Color(1, 0.3, 0.05), emissiveIntensity: 0.35 }), { nearFade: 1.1 }) as MeshStandardMaterial, goblin: lit(new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: DoubleSide }), { nearFade: 1.1 }) as MeshStandardMaterial };
    // conduit beam and the Warden's own beam: a hot core with drifting noise around it
    const beamGeo = new CylinderGeometry(1, 1, 1, 14, 1, true); beamGeo.translate(0, 0.5, 0); beamGeo.rotateX(Math.PI / 2);
    const beamMat = (c: RGB): ShaderMaterial => { const m = glowMat(c, 2.6); m.fragmentShader = 'uniform vec3 c; uniform float a, uTime; uniform highp sampler3D uNoise; varying vec2 vUv; varying vec3 vN, vV, vW; void main() { float f = abs(dot(normalize(vN), normalize(vV))); float n = texture(uNoise, vec3(vUv.x * 2.0, vUv.y * 3.0 - uTime * 2.4, uTime * 0.3)).r; gl_FragColor = vec4(c * (pow(f, 2.2) * 1.4 + pow(f, 9.0) * 3.0) * (0.55 + n), a * f); }'; return m; };
    this.beam = new Mesh(beamGeo, beamMat(TEAL)); this.bossBeam = new Mesh(beamGeo, beamMat([0.35, 0.95, 1])); const rg = new RingGeometry(0.86, 1, 72, 1); rg.rotateX(-Math.PI / 2); this.bossRing = new Mesh(rg, glowMat(TEAL, 1.6, 0.8));
    const mk = new RingGeometry(0.78, 1, 40); mk.rotateX(-Math.PI / 2); this.marks = new InstancedMesh(mk, glowMat([1, 0.28, 0.1], 1.7, 0.75), 12); this.stones = new InstancedMesh(kit.list('boulder_c')[0]?.geo ?? new IcosahedronGeometry(0.5, 0), lit(new MeshStandardMaterial({ color: 0x5b5850, roughness: 0.95 })), 12); for (const m of [this.marks, this.stones]) { m.count = 0; m.frustumCulled = false; }
    const sh = glowMat([0.45, 0.62, 1], 0.9); sh.fragmentShader = 'uniform vec3 c; uniform float a, uTime; uniform highp sampler3D uNoise; varying vec2 vUv; varying vec3 vN, vV, vW; void main() { float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4); float n = texture(uNoise, vW * 0.35 + vec3(0.0, uTime * 0.16, 0.0)).r; gl_FragColor = vec4(c * (f * 1.4 + smoothstep(0.52, 0.6, n) * 0.35), a * (f + 0.1)); }'; this.shell = new Mesh(new IcosahedronGeometry(1.15, 12), sh);
    // scent ribbon
    const tg = new BufferGeometry(); tg.setAttribute('position', new BufferAttribute(new Float32Array(400 * 6), 3)); tg.setAttribute('uv', new BufferAttribute(new Float32Array(400 * 4), 2)); const ix: number[] = []; for (let i = 0; i < 399; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); tg.setIndex(ix);
    const tm = glowMat(GOLD, 1.5); tm.fragmentShader = 'uniform vec3 c; uniform float a, uTime; uniform highp sampler3D uNoise; varying vec2 vUv; varying vec3 vN, vV, vW; void main() { float e = 1.0 - abs(vUv.x * 2.0 - 1.0); float n = texture(uNoise, vec3(vUv.x * 0.5, vUv.y * 0.10 - uTime * 0.16, uTime * 0.05)).r, p = smoothstep(0.55, 1.0, sin(vUv.y * 1.1 - uTime * 4.2) * 0.5 + 0.5), near = smoothstep(0.9, 2.6, vUv.y) * smoothstep(1.4, 4.2, distance(vW, cameraPosition)); gl_FragColor = vec4(c * (0.45 + p * 1.1), a * near * pow(e, 1.6) * smoothstep(0.3, 0.75, n + p * 0.25)); }'; this.trail = new Mesh(tg, tm); this.trail.frustumCulled = false; this.trail.renderOrder = 7;
    // it starts ahead of the animal, and is only a hint where something solid is in front of it: rock, or the animal itself
    const th = tm.clone(); th.uniforms = { ...tm.uniforms, a: { value: 0 } }; th.depthTest = false; const behind = new Mesh(tg, th); behind.frustumCulled = false; behind.renderOrder = 7; this.trail.add(behind); this.trailBehind = th.uniforms.a;
    const pg = new PlaneGeometry(0.3, 0.3); pg.rotateX(-Math.PI / 2); this.paths = new InstancedMesh(pg, glowMat(GOLD, 1), 1); this.paths.count = 0;
    // weapon arc
    const sg = new BufferGeometry(), sp: number[] = [], su: number[] = [], si: number[] = []; for (let i = 0; i <= 24; i++) { const a = -1.15 + (i / 24) * 2.3; sp.push(Math.sin(a) * 0.75, 0, Math.cos(a) * 0.75, Math.sin(a), 0, Math.cos(a)); su.push(i / 24, 0, i / 24, 1); if (i) { const k = i * 2; si.push(k - 2, k - 1, k, k - 1, k + 1, k); } } sg.setAttribute('position', new BufferAttribute(new Float32Array(sp), 3)); sg.setAttribute('uv', new BufferAttribute(new Float32Array(su), 2)); sg.setIndex(si); sg.computeVertexNormals();
    const sm = glowMat(PALE, 0.8); sm.fragmentShader = 'uniform vec3 c; uniform float a; varying vec2 vUv; varying vec3 vN, vV; void main() { float h = a, t = smoothstep(h - 0.75, h, vUv.x) * step(vUv.x, h); gl_FragColor = vec4(c, t * pow(vUv.y, 2.6) * smoothstep(1.7, 1.0, h) * 0.8); }'; for (let i = 0; i < 6; i++) { const r = new Ribbon(); this.group.add(r.mesh); this.ribbons.push({ r, key: '' }); }
    const fg = new BufferGeometry(), fp: number[] = [], fu: number[] = [], fi: number[] = []; for (let i = 0; i <= 48; i++) { const a = (i / 48) * 6.2832; fp.push(Math.sin(a) * 0.72, 0, Math.cos(a) * 0.72, Math.sin(a), 0, Math.cos(a)); fu.push(i / 48, 0, i / 48, 1); if (i) { const k = i * 2; fi.push(k - 2, k - 1, k, k - 1, k + 1, k); } } fg.setAttribute('position', new BufferAttribute(new Float32Array(fp), 3)); fg.setAttribute('uv', new BufferAttribute(new Float32Array(fu), 2)); fg.setIndex(fi); fg.computeVertexNormals(); this.fullArc = fg; this.fanArc = sg;
    for (let i = 0; i < 4; i++) { const m = new Mesh<BufferGeometry, ShaderMaterial>(sg, sm.clone()); m.visible = m.frustumCulled = false; this.group.add(m); this.arcs.push({ m, t: 9, of: null, foe: 0 }); }
    this.climb = new Group(); for (const c of this.climbs) { const g = new PlaneGeometry(c.w * 2, c.h), m = glowMat([0.75, 0.86, 1], 0.7); m.depthTest = false; m.fragmentShader = 'uniform vec3 c; uniform float a, uTime; varying vec2 vUv; varying vec3 vN, vV; void main() { vec2 e = min(vUv, 1.0 - vUv); float b = smoothstep(0.0, 0.12, e.x) * smoothstep(0.0, 0.05, e.y), l = smoothstep(0.8, 1.0, sin(vUv.y * 26.0 - uTime * 3.0)); gl_FragColor = vec4(c * (0.25 + l), a * b * 0.6); }'; const q = new Mesh(g, m); q.position.copy(c.p).addScaledVector(c.n, 0.1); q.position.y += c.h / 2; q.lookAt(V.copy(q.position).add(c.n)); this.climb.add(q); }
    // a shaft of light over the conduit that can open the Warden's core, and one over the way in where a passage leads there
    const shaftGeo = new CylinderGeometry(1, 0.62, 1, 20, 1, true); shaftGeo.translate(0, 0.5, 0); const shaftMat = glowMat(TEAL, 1.5, 0);
    shaftMat.fragmentShader = 'uniform vec3 c; uniform float a, uTime; uniform highp sampler3D uNoise; varying vec2 vUv; varying vec3 vN, vV, vW; void main() { float f = abs(dot(normalize(vN), normalize(vV))), n = texture(uNoise, vec3(vUv.x * 2.0, vUv.y * 0.6 - uTime * 0.10, uTime * 0.04)).r, h = 1.0 - vUv.y; gl_FragColor = vec4(c * (0.55 + 0.9 * n), a * smoothstep(0.0, 0.9, f) * h * h * (0.35 + 0.65 * n) * smoothstep(0.0, 0.03, vUv.y)); }';
    this.shafts = [0, 1].map(() => { const m = new Mesh(shaftGeo, shaftMat); m.visible = false; m.renderOrder = 6; this.group.add(m); return m; });
    this.group.add(this.beam, this.bossBeam, this.bossRing, this.marks, this.stones, this.shell, this.trail, this.climb); for (const m of [this.beam, this.bossBeam, this.bossRing, this.shell, this.trail]) m.visible = false; void SphereGeometry;
  }
  private ring(p: { x: number; y: number; z: number }, r: number, c: RGB, life = 0.5): void { const m = new Mesh((this.bossRing.geometry), (this.bossRing.material as ShaderMaterial).clone()); (m.material as ShaderMaterial).uniforms.c.value = new Color(...c).multiplyScalar(1.6); m.position.set(p.x, p.y + 0.08, p.z); this.group.add(m); this.rings.push({ m, t: 0, life, r }); }
  /** Returns sound-free visual response to an event. */
  event(e: SimEvent, cam: Vector3): void {
    const near = (x?: number, y?: number, z?: number): number => x === undefined ? 1 : Math.max(0, 1 - Math.hypot(x - cam.x, (y ?? 0) - cam.y, (z ?? 0) - cam.z) / 30);
    if (e.t === 'shake') { this.shake = Math.min(1.2, Math.max(this.shake, e.amt * near(e.x, e.y, e.z))); return; } if (e.t === 'hitstop') { this.stop = Math.max(this.stop, e.time); return; } if (e.t !== 'fx') return;
    const { x, y, z } = e, s = e.s ?? 1, b = this.parts, p = { x, y, z }; if (Math.hypot(x - cam.x, z - cam.z) > 60) return;
    switch (e.id) {
      case 'number': if (this.numbers.length < 24) this.numbers.push({ x: x + (Math.random() - 0.5) * 0.4, y, z: z + (Math.random() - 0.5) * 0.4, text: String(s), kind: e.kind ?? '', t: 0 }); break;
      case 'spark': case 'block': case 'bolt_hit': { const c = e.id === 'bolt_hit' ? FROST : e.kind === 'ember' ? EMBER : e.id === 'block' ? GOLD : e.kind === 'crystal' ? TEAL : PALE; b.burst({ n: 12 * s, ...p, v: 6, vy: 1.4, g: 9, drag: 2, life: 0.32, size: 0.12, cell: 2, stretch: 1, c, add: true }); b.burst({ n: 1, ...p, life: 0.12, size: 0.5 * s, cell: 7, c, add: true, spin: 6 }); if (e.id !== 'block') b.burst({ n: 5, ...p, v: 1.4, life: 0.5, size: 0.12, grow: 0.5, cell: 1, c: e.id === 'spark' ? BLOOD : c, a: 0.4 }); this.pool.flash(p, c, 7 * s, 0.16, 6); break; }
      case 'hit': case 'hit_crit': { // a cut or a blow that lands: a flick of light, what comes off, and a little dust
        const hard = e.kind === 'warden' || e.kind === 'crawler', big = e.id === 'hit_crit' ? 1.5 : 1, k = s < 0.3 ? 0.4 : Math.min(1.7, 0.6 + s * 0.6) * big, wet: RGB = e.kind === 'echo' ? TEAL : BLEEDS.has(e.kind ?? '') ? [0.34, 0.05, 0.03] : [0.05, 0.22, 0.19];
        b.burst({ n: 5 * k, ...p, v: 5.5, vy: 0.8, g: 7, drag: 3, life: 0.2, size: 0.085, cell: 2, stretch: 1.3, c: hard ? [1, 0.74, 0.42] : [0.95, 0.86, 0.72], add: true }); b.burst({ n: 1, ...p, life: 0.09, size: 0.3 * k, cell: 7, c: big > 1 ? [1, 0.82, 0.5] : [0.7, 0.66, 0.6], add: true, spin: 7 });
        if (hard) { b.burst({ n: 7 * k, ...p, r: 0.08, v: 3, vy: 1.3, g: 10, life: 0.7, size: 0.05, cell: 4, spin: 9, c: e.kind === 'crawler' ? [0.42, 0.9, 0.8] : DUST }); b.burst({ n: 3, ...p, r: 0.08, v: 0.9, vy: 0.2, drag: 2.4, life: 0.6, size: 0.15 * k, grow: 0.7, cell: 1, c: [0.42, 0.39, 0.34], a: 0.32 }); }
        else { b.burst({ n: 9 * k, ...p, r: 0.05, v: 3.1, vy: 1.2, g: 10, drag: 0.8, life: 0.5, size: 0.042, cell: 0, stretch: 0.5, c: wet, a: 0.95 }); b.burst({ n: 2, ...p, r: 0.05, v: 0.7, drag: 3, life: 0.34, size: 0.12 * k, grow: 0.6, cell: 1, c: wet, a: 0.4 }); }
        if (big > 1) this.pool.flash(p, [1, 0.72, 0.42], 5 * s, 0.12, 5); break;
      }
      case 'quake': b.burst({ n: 12 * s, x, y: y + 0.1, z, r: 0.5 * s, v: 3.6, vy: 0.7, drag: 3, life: 0.9, size: 0.3, grow: 0.8, cell: 1, c: [0.4, 0.36, 0.3], a: 0.4 }); b.burst({ n: 10 * s, x, y: y + 0.1, z, r: 0.4 * s, v: 3.4, vy: 2.6, g: 10, life: 0.7, size: 0.06, cell: 4, spin: 9, c: DUST }); this.ring(p, 2.4 * s, DUST, 0.32); break;
      case 'dodge': b.burst({ n: 5 * s, x, y: y - 0.55, z, r: 0.25, v: 1.6, vy: 0.3, drag: 2.6, life: 0.6, size: 0.17, grow: 0.5, cell: 1, c: DUST, a: 0.34 }); b.burst({ n: 5 * s, ...p, r: 0.3, v: 2.4, drag: 4, life: 0.22, size: 0.09, cell: 2, stretch: 1.4, c: [0.5, 0.55, 0.55], add: true }); break;
      case 'parry': b.burst({ n: 1, ...p, life: 0.16, size: 0.95 * s, cell: 7, c: GOLD, add: true, spin: 3 }); b.burst({ n: 20 * s, ...p, v: 7.5, vy: 1.2, g: 9, drag: 2, life: 0.4, size: 0.12, cell: 2, stretch: 1.2, c: [1, 0.86, 0.55], add: true }); this.pool.flash(p, GOLD, 16 * s, 0.22, 7); break;
      case 'spit_hit': b.burst({ n: 14 * s, ...p, r: 0.08, v: 3, vy: 1.4, g: 8, drag: 1.4, life: 0.6, size: 0.1, cell: 0, c: [1, 0.62, 0.16], c2: EMBER, add: true }); b.burst({ n: 4, ...p, v: 1, vy: 0.4, drag: 2, life: 0.7, size: 0.2, grow: 0.5, cell: 1, c: [0.4, 0.26, 0.12], a: 0.4 }); this.pool.flash(p, AMBER, 9 * s, 0.25, 6); break;
      case 'barrier_burst': b.burst({ n: 34, x, y: y + 0.8, z, r: 0.8, v: 6.5, vy: 0.5, drag: 3, life: 0.6, size: 0.1, cell: 2, stretch: 1, c: FROST, c2: TEAL, add: true }); b.burst({ n: 10, x, y: y + 0.2, z, r: 0.7, v: 4, vy: 0.3, drag: 3, life: 0.7, size: 0.35, grow: 0.8, cell: 1, c: [0.24, 0.5, 0.8], a: 0.5, add: true }); this.ring(p, 3.1, FROST, 0.45); this.ring({ x, y: y + 0.8, z }, 2.4, FROST, 0.3); this.pool.flash({ x, y: y + 1, z }, FROST, 26, 0.4, 9); break;
      case 'gust': b.burst({ n: 16, ...p, r: 0.3, dx: e.dx ?? 0, dy: 0, dz: e.dz ?? 1, cone: 0.55, v: 8, drag: 3, life: 0.5, size: 0.26, grow: 0.8, cell: 1, c: [0.55, 0.58, 0.6], a: 0.3 }); b.burst({ n: 10, ...p, r: 0.4, dx: e.dx ?? 0, dy: 0, dz: e.dz ?? 1, cone: 0.4, v: 9, drag: 3, life: 0.3, size: 0.1, cell: 2, stretch: 1.6, c: [0.4, 0.44, 0.5], add: true }); break;
      case 'crystal': b.burst({ n: 9 * s, ...p, r: 0.35, v: 3, vy: 1.8, g: 8, life: 0.8, size: 0.09, cell: 4, spin: 9, c: [0.5, 1, 0.9] }); b.burst({ n: 6 * s, ...p, r: 0.3, v: 2.2, vy: 1, g: 4, life: 0.6, size: 0.07, cell: 0, c: TEAL, add: true }); break;
      case 'claw_spark': if (e.kind === 'warden') { b.burst({ n: 12, ...p, r: 0.12, v: 4.6, vy: 1.6, g: 9, drag: 1.2, life: 0.45, size: 0.075, cell: 2, stretch: 1.4, c: [1, 0.78, 0.36], c2: EMBER, add: true }); b.burst({ n: 5, ...p, r: 0.14, v: 2, vy: 0.9, g: 8, life: 0.7, size: 0.07, cell: 4, spin: 9, c: DUST }); } b.burst({ n: 3, ...p, r: 0.14, v: 1, vy: 0.3, drag: 2, life: 0.6, size: 0.2, grow: 0.6, cell: 1, c: DUST, a: 0.3 }); this.pool.flash(p, GOLD, 13 * s, 0.24, 4.5); break; // claws on stone: and one can see where he is
      case 'dig': case 'dig_burst': if (e.dx !== undefined) { b.burst({ n: 7, ...p, r: 0.1, dx: e.dx, dy: e.dy ?? 0.5, dz: e.dz ?? 0, cone: 0.34, v: 4.4, g: 9.5, life: 0.75, size: 0.07, cell: 4, spin: 10, c: DUST }); b.burst({ n: 2, ...p, r: 0.12, dx: e.dx, dy: 0.3, dz: e.dz ?? 0, cone: 0.4, v: 1.9, drag: 1.8, life: 0.9, size: 0.2, grow: 0.6, cell: 1, c: DUST, a: 0.34 }); break; } b.burst({ n: 6, ...p, r: 0.4, v: 2.6, vy: 2.6, g: 9, life: 0.7, size: 0.075, cell: 4, spin: 8, c: DUST }); b.burst({ n: 2, ...p, r: 0.4, v: 0.7, vy: 0.5, drag: 1.5, life: 1, size: 0.28, grow: 0.5, cell: 1, c: DUST, a: 0.4 }); break;
      case 'dust': case 'step_dust': b.burst({ n: e.id === 'dust' ? 8 * s : 1.5, x, y: y + 0.08, z, r: 0.25 * s, v: 1.1, vy: 0.35, drag: 2.4, life: 0.9, size: (e.id === 'dust' ? 0.2 : 0.11) * s, grow: 0.5, cell: 1, c: DUST, a: 0.33 }); break;
      case 'slam': case 'stomp': case 'rockfall': b.burst({ n: 20 * s, x, y: y + 0.15, z, r: 0.7 * s, v: 4.5, vy: 1, drag: 2.8, life: 1.3, size: 0.42 * s, grow: 0.9, cell: 1, c: DUST, a: 0.5 }); b.burst({ n: 14 * s, x, y: y + 0.2, z, r: 0.5 * s, v: 4.5, vy: 4.5, g: 12, life: 0.9, size: 0.12, cell: 4, spin: 9, c: DUST }); if (e.id !== 'rockfall' && e.kind !== 'warden') this.ring(p, 3.4 * s, e.id === 'stomp' ? TEAL : GOLD);
        if (e.id === 'rockfall') { this.debris.burst(p, 9, 0.62, 3.6, 4.6, y, 0.5); this.cracks.add(p, 1.5, [0.5, 0.4, 0.2], 7); } else if (e.kind === 'warden') { this.debris.burst(p, 12, 0.36, 4.6, 6.4, y, 1); this.cracks.add(p, e.id === 'slam' ? 3.5 : 4.4, e.id === 'slam' ? [1, 0.38, 0.06] : [0.08, 0.8, 0.7], 12); this.pool.flash({ x, y: y + 0.8, z }, e.id === 'slam' ? GOLD : TEAL, 26, 0.35, 11); } break;
      case 'shed': this.debris.burst(p, 11, 0.7 * s, 3.2, 2.4, ARENA.c[1], 0.45 * s); b.burst({ n: 26 * s, ...p, r: 0.5 * s, v: 3.2, vy: 0.6, g: 1.2, drag: 2, life: 1.5, size: 0.34 * s, grow: 0.8, cell: 1, c: [0.4, 0.37, 0.32], a: 0.34 }); b.burst({ n: 22 * s, ...p, r: 0.4 * s, v: 5, vy: 2.4, g: 12, life: 0.9, size: 0.1, cell: 4, spin: 9, c: DUST }); b.burst({ n: 16 * s, ...p, r: 0.4, v: 4, vy: 1.4, g: 5, life: 0.9, size: 0.1, cell: 2, stretch: 1, c: AMBER, c2: CORAL, add: true }); this.pool.flash(p, AMBER, 30 * s, 0.4, 9); break;
      case 'growth_break': for (let i = 0; i < 9; i++) { const a = i * 0.7, q = { x: x + Math.cos(a) * 1.2, y: y - 1.6 + (i % 4) * 0.8, z: z + Math.sin(a) * 1.1 }; b.burst({ n: 9 * s, ...q, r: 0.25, v: 4.2, vy: 1.8, g: 8, life: 1, size: 0.12, cell: 4, spin: 9, c: [0.9, 0.86, 0.3] }); b.burst({ n: 7 * s, ...q, r: 0.3, v: 2.6, vy: 1.2, g: 2, drag: 1, life: 1.2, size: 0.1, cell: 0, c: CORAL, c2: AMBER, add: true }); } break;
      case 'splash': b.burst({ n: 9 * s, x, y: y + 0.05, z, r: 0.2, v: 1.6, vy: 2.4, g: 9, life: 0.5, size: 0.06, cell: 0, c: [0.75, 0.95, 1], a: 0.8 }); this.ring({ x, y: y - 0.02, z }, 0.8 * s + 0.3, [0.12, 0.2, 0.22], 0.7); break;
      case 'echo': { // light goes back into the stone, or comes out of it, or runs up against somebody
        if (e.kind === 'stone') { b.burst({ n: 34, ...p, r: 0.5, v: 1.3, vy: 1.5, drag: 1.1, life: 2.1, size: 0.06, cell: 0, c: TEAL, c2: PALE, add: true }); b.burst({ n: 1, ...p, life: 0.8, size: 1.1, grow: 1.4, cell: 0, c: TEAL, a: 0.4, add: true }); this.ring({ x, y: y - 0.95, z }, 2.2, TEAL, 0.9); this.pool.flash(p, TEAL, 16, 0.9, 9); break; }
        if (e.kind === 'touch') { b.burst({ n: 12, ...p, r: 0.3, v: 2.2, vy: 0.4, drag: 3.4, life: 0.55, size: 0.05, cell: 0, c: TEAL, add: true }); b.burst({ n: 1, ...p, life: 0.22, size: 0.8, cell: 7, c: TEAL, a: 0.45, add: true }); break; }
        const h = e.kind === 'orc' ? 0.95 : BLEEDS.has(e.kind ?? '') ? 0.5 : 0.3; for (let i = -2; i <= 2; i++) b.burst({ n: 5 * s, x, y: y + (i * h) / 2, z, r: h * 0.5, v: 0.5, vy: 0.55, drag: 1, life: 1.2, size: 0.05, cell: 0, c: TEAL, add: true }); this.pool.flash(p, TEAL, 5 * s, 0.4, 5); break;
      }
      case 'heal': b.burst({ n: 18, ...p, r: 0.55, v: 0.4, vy: 1.5, drag: 0.6, life: 1.1, size: 0.09, cell: 7, c: [1, 0.72, 0.3], c2: [0.5, 1, 0.4], add: true }); this.pool.flash(p, AMBER, 9, 0.7, 7); break;
      case 'stuck_arrow': case 'stuck_knife': { // stays in the wall for a while
        const g = e.id === 'stuck_knife' ? 'knife' : e.kind === 'goblin' ? 'goblin' : 'arrow', m = new Mesh(this.geo[g], this.mats[g]), grand = e.kind === 'warbraid', d = V.set(e.dx ?? 0, e.dy ?? 0, e.dz ?? 1).normalize(), out = g === 'knife' ? 0.06 : grand ? 0.4 : 0.26;
        m.position.set(x - d.x * out, y - d.y * out, z - d.z * out); m.quaternion.setFromUnitVectors(Z, d); this.group.add(m); this.stuck.push({ m, t: 0, k: grand ? 1.5 : 1 }); break;
      }
      case 'rift': { // stone stands up where the blow runs along the floor, and sinks back in a moment later
        const c = GEMS[(Number(e.kind) || 0) % 3], m = new Mesh(this.geo.spikes, this.gems[(Number(e.kind) || 0) % 3]); m.position.set(x, y, z); m.rotation.y = Math.atan2(e.dx ?? 0, e.dz ?? 1); m.scale.set(s, 0.01, s); this.group.add(m); this.risen.push({ m, t: 0, s }); this.pool.flash({ x, y: y + 0.4, z }, c, 7, 0.3, 5);
        b.burst({ n: 7, x, y: y + 0.1, z, r: 0.22, v: 2.4, vy: 2.6, g: 10, life: 0.6, size: 0.06, cell: 4, spin: 9, c: DUST }); b.burst({ n: 6, x, y: y + 0.25, z, r: 0.2, v: 1.8, vy: 1.6, g: 5, life: 0.5, size: 0.06, cell: 0, c, add: true }); b.burst({ n: 2, x, y: y + 0.1, z, r: 0.2, v: 0.8, vy: 0.3, drag: 2, life: 0.8, size: 0.24, grow: 0.5, cell: 1, c: DUST, a: 0.35 }); break;
      }
      case 'shriek': for (const k of [0, 1, 2]) this.ring({ x, y: y + 0.25 + k * 0.55, z }, (3.3 - k * 0.5) * s * 0.95, [0.30, 0.46, 0.36], 0.34 + k * 0.1); b.burst({ n: 26 * s, x, y: y + 0.9, z, r: 0.4, v: 7, vy: 0.2, drag: 3.2, life: 0.55, size: 0.24, grow: 0.9, cell: 1, c: [0.16, 0.18, 0.15], a: 0.4 }); b.burst({ n: 16 * s, x, y: y + 1, z, r: 0.3, v: 8, drag: 3, life: 0.35, size: 0.1, cell: 2, stretch: 1.5, c: [0.6, 0.8, 0.55], add: true }); this.pool.flash({ x, y: y + 1.1, z }, [0.5, 0.8, 0.45], 9, 0.3, 7); break;
      case 'hurt': b.burst({ n: 8, ...p, v: 3.4, vy: 0.8, g: 6, life: 0.4, size: 0.1, cell: 2, stretch: 0.8, c: [1, 0.25, 0.14], add: true }); break;
      case 'kindle': b.burst({ n: 34, x, y: y + 0.9, z, r: 0.25, v: 1.6, vy: 2.2, drag: 1, life: 1.6, size: 0.08, cell: 0, c: AMBER, c2: EMBER, add: true }); this.ring(p, 4, AMBER, 1); this.pool.flash({ x, y: y + 1.4, z }, AMBER, 30, 1.4, 14); break;
      case 'ember_burst': b.burst({ n: 40 * s, ...p, r: 0.2, v: 7, vy: 1.5, g: 5, drag: 1.6, life: 0.8, size: 0.13, cell: 0, c: [1, 0.62, 0.2], c2: EMBER, add: true }); b.burst({ n: 10, ...p, r: 0.4, v: 1.8, vy: 0.8, drag: 1.6, life: 1.1, size: 0.5, grow: 0.8, cell: 1, c: [0.3, 0.26, 0.24], a: 0.55 }); this.pool.flash(p, EMBER, 46, 0.5, 13); this.ring(p, 2.8, EMBER, 0.35); break;
      case 'core_burst': b.burst({ n: 60 * s, ...p, r: 0.6, v: 9, vy: 1, drag: 1.8, life: 0.9, size: 0.09, cell: 0, c: TEAL, c2: [0.1, 0.4, 1], add: true }); b.burst({ n: 24, ...p, r: 0.5, v: 11, life: 0.5, size: 0.3, cell: 2, stretch: 1.2, c: TEAL, add: true }); this.pool.flash(p, TEAL, 80 * s, 0.9, 20); this.ring({ x, y: y - 3.2, z }, 9 * s, TEAL, 0.8); break;
      case 'alert': b.burst({ n: 1, x, y: y + 0.5, z, life: 0.45, size: 0.4, cell: 7, c: [1, 0.35, 0.12], add: true }); break;
      case 'blink_out': b.burst({ n: 26, x, y: y + 0.95, z, r: 0.5, v: 0.7, vy: 1.3, drag: 1.2, life: 0.75, size: 0.075, cell: 0, c: FROST, c2: TEAL, add: true }); b.burst({ n: 5, x, y: y + 0.9, z, r: 0.35, v: 0.4, vy: 0.5, life: 0.6, size: 0.42, grow: 0.6, cell: 1, c: [0.24, 0.5, 0.75], a: 0.5, add: true }); this.ring(p, 0.9, FROST, 0.4); this.pool.flash({ x, y: y + 1, z }, FROST, 10, 0.35, 6); break;
      case 'blink_in': b.burst({ n: 30, x, y: y + 0.9, z, r: 0.25, v: 3.2, vy: 0.7, drag: 3, life: 0.7, size: 0.08, cell: 0, c: FROST, c2: TEAL, add: true }); b.burst({ n: 8, x, y: y + 0.15, z, r: 0.3, v: 2.2, vy: 0.2, drag: 3, life: 0.6, size: 0.3, grow: 0.6, cell: 1, c: [0.24, 0.5, 0.75], a: 0.5, add: true }); this.ring(p, 1.7, FROST, 0.5); this.pool.flash({ x, y: y + 1, z }, FROST, 16, 0.5, 8); break;
      case 'arrive': b.burst({ n: 16, x, y: y + 0.4, z, r: 0.4, v: 0.8, vy: 0.6, life: 0.8, size: 0.09, cell: 0, c: AMBER, add: true }); break;
      case 'call_ring': this.ring(p, 8 * s, e.kind === 'rune' ? [0.5, 0.6, 1] : GOLD, 0.7); break;
      case 'claw_climb': b.burst({ n: 3, ...p, v: 1.4, vy: -0.4, g: 7, life: 0.6, size: 0.05, cell: 4, c: DUST }); break;
      default: b.burst({ n: 4, ...p, v: 1.2, vy: 0.3, drag: 2, life: 0.5, size: 0.12, grow: 0.6, cell: 1, c: DUST, a: 0.3 });
    }
  }
  private readonly flared = new Set<Sim['foes'][number]['uid']>();
  update(sim: Sim, actors: ActorsView, dt: number, alpha: number): void {
    this.t += dt; this.shake = Math.max(0, this.shake - dt * (1.4 + this.shake * 1.6)); this.pool.update(dt); const b = this.parts;
    for (let i = this.numbers.length - 1; i >= 0; i--) { const n = this.numbers[i]; n.t += dt; n.y += dt * (0.9 - n.t * 0.6); if (n.t > 0.95) this.numbers.splice(i, 1); }
    for (let i = this.rings.length - 1; i >= 0; i--) { const r = this.rings[i]; r.t += dt; const f = r.t / r.life; if (f >= 1) { r.m.removeFromParent(); (r.m.material as ShaderMaterial).dispose(); this.rings.splice(i, 1); continue; } const s = r.r * (1 - (1 - f) ** 3); r.m.scale.set(s, 1, s); (r.m.material as ShaderMaterial).uniforms.a.value = (1 - f) ** 2 * 0.8; }
    this.projectiles(sim.combat.projectiles, dt, alpha); this.warden(sim, dt); this.debris.update(dt); this.cracks.update(dt);
    const h = sim.hero, B = sim.beamFx; this.beam.visible = !!B && !!sim.warden; if (B && sim.warden) { const w = sim.warden.p; V.set(B.from.x, B.from.y, B.from.z); W.set(w.x, w.y + 3.4, w.z); this.stretch(this.beam, V, W, 0.17 + Math.sin(this.t * 40) * 0.03); if (Math.random() < 0.7) b.burst({ n: 2, x: W.x, y: W.y, z: W.z, r: 0.3, v: 5, life: 0.4, size: 0.1, cell: 2, stretch: 1, c: TEAL, add: true }); }
    // guard and weapon trails
    const g = h.def.guard.kind, up = h.guarding && h.alive; this.shell.visible = up && g === 'barrier'; if (this.shell.visible) { this.shell.position.set(h.p.x, h.p.y + 0.95, h.p.z); (this.shell.material as ShaderMaterial).uniforms.a.value = h.aiming ? 0.3 : 0.8; }
    if (h.veil > 0.2 && Math.random() < 0.5) b.burst({ n: 1, x: h.p.x, y: h.p.y + 0.8, z: h.p.z, r: 0.6, v: 0.3, vy: 0.3, life: 0.8, size: 0.35, cell: 1, c: [0.16, 0.14, 0.24], a: 0.35 });
    if (h.solid <= 0.01) for (const f of [0, 0.5]) b.burst({ n: 3, x: h.p.x + (h.prev.x - h.p.x) * f, y: h.p.y + 0.95, z: h.p.z + (h.prev.z - h.p.z) * f, r: 0.42, v: 0.5, vy: 0.4, life: 0.5, size: 0.09, cell: 0, c: FROST, c2: TEAL, add: true });
    const a = h.action; this.edges(sim, actors, alpha);
    if (h.def.id === 'elara' && a?.name === 'heavy' && a.atk && a.t > a.atk.windup && a.t < a.atk.windup + a.atk.active) b.burst({ n: 8, x: h.p.x, y: h.p.y + 1.1, z: h.p.z, dx: Math.sin(h.yaw), dy: 0, dz: Math.cos(h.yaw), cone: 0.5, v: 11, drag: 2, life: 0.55, size: 0.2, grow: 0.5, cell: 1, c: [0.3, 0.6, 0.9], add: true });
    this.foeArcs(sim, dt); this.senses(sim, dt); this.draws(sim, actors, dt);
    b.update(dt);
  }
  /** Streaks behind the weapons and claws of everyone who is striking. */
  private edges(sim: Sim, actors: ActorsView, alpha: number): void {
    const t = sim.time + alpha / 60; for (const a of [sim.hero, ...sim.foes]) {
      const c = a.action, k = c?.atk, hero = a === sim.hero; if (!c || !k || k.proj || c.t < k.windup * 0.55 || c.t > k.windup + k.active + Math.min(0.16, k.recover * 0.5)) continue; const e = EDGE[hero ? (sim.hero.def.id === 'elara' ? 'elara' : 'hero') : a.kind]; if (!e || Math.hypot(a.p.x - sim.actor.p.x, a.p.z - sim.actor.p.z) > 22) continue;
      for (const side of ['r', 'l'] as const) if (actors.edge(a, side, V, W)) {
        const key = `${a.uid}${side}`; let o = this.ribbons.find((x) => x.key === key); if (!o) { o = this.ribbons.reduce((b, x) => x.r.idleSince < b.r.idleSince ? x : b); o.key = key; o.r.clear(); }
        o.r.begin(hero && sim.items.weapon_t2 && e[0] === PALE ? TEAL : e[0], e[1], e[2]); o.r.push(V, W, t, e[3], e[4]);
      }
    }
    for (const o of this.ribbons) o.r.update(t);
  }
  /** The blows of the other side, drawn more dimly than the player's own. */
  private foeArcs(sim: Sim, dt: number): void {
    for (const f of sim.foes) {
      const a = f.action, k = a?.atk, d = a && FOE_ARCS[`${f.kind}:${a.name}`]; if (!a || !k?.range || !d || a.t < k.windup * 0.97 + k.active * (d.at ?? 0) || a.t > k.windup + k.active || this.arcs.some((o) => o.of === a.hits)) continue;
      const o = this.arcs.reduce((b, c) => c.t > b.t ? c : b), back = !!d.back !== !!(f.extra.flip && f.kind === 'stalker'), r = f.radius * 0.5 + k.range * 0.86; o.of = a.hits; o.t = 0; o.foe = f.uid; o.m.geometry = d.round ? this.fullArc : this.fanArc;
      o.m.scale.set((d.round ? !!f.extra.flip : back) ? -r : r, 1, r); o.m.rotation.set(0, f.yaw, back ? -d.tilt : d.tilt, 'YXZ'); (o.m.material as ShaderMaterial).uniforms.c.value.setRGB(...(d.c ?? BONE)); o.m.position.set(f.p.x, f.p.y + (d.y ?? 1), f.p.z);
    }
    for (const o of this.arcs) { o.t += dt; const f = sim.foes.find((x) => x.uid === o.foe), u = o.t / (o.m.geometry === this.fullArc ? 0.32 : 0.22); o.m.visible = u < 1.7; if (o.m.visible) { if (f) { o.m.position.x = f.p.x; o.m.position.z = f.p.z; } (o.m.material as ShaderMaterial).uniforms.a.value = u; } }
  }
  /** An archer's arrowhead catches the light as the bow bends and flares just before the string goes: the moment to roll or raise a guard. */
  private draws(sim: Sim, actors: ActorsView, dt: number): void {
    for (const e of sim.foes) {
      const a = e.action; if (e.kind === 'goblin' && a?.atk?.proj === 'pot' && !a.fired && a.t > a.atk.windup * 0.25) { const o = actors.node(e, 'hand_r', V); if (o) { this.parts.burst({ n: Math.min(2, dt * 90), x: o.x, y: o.y + 0.08, z: o.z, r: 0.04, v: 0.5, vy: 0.9, life: 0.35, size: 0.11, cell: 6, c: EMBER, add: true }); if (Math.random() < dt * 8) this.pool.flash(o, EMBER, 5, 0.18, 5); } continue; } if (!BOWS[e.kind] || !a?.atk?.proj || a.fired || a.t < a.atk.windup * 0.45) { this.flared.delete(e.uid); continue; }
      const o = actors.node(e, BOWS[e.kind], V); if (!o) continue; const T = e.target?.p ?? sim.actor.p, far = Math.hypot(T.x - o.x, T.z - o.z) || 1, x = o.x + (T.x - o.x) / far * 0.36, z = o.z + (T.z - o.z) / far * 0.36, k = Math.min(1, (a.t / a.atk.windup - 0.45) / 0.4), big = 0.6 + Math.min(1.4, far / 10);
      this.parts.burst({ n: Math.min(1, dt * 60), x, y: o.y, z, life: 0.08, size: (0.05 + 0.09 * k) * big, cell: 0, c: AMBER, a: 0.35 + 0.6 * k, add: true });
      if (k >= 0.6 && !this.flared.has(e.uid)) { this.flared.add(e.uid); this.parts.burst({ n: 2, x, y: o.y, z, life: 0.28, size: 0.17 * big, grow: -0.3, cell: 0, c: AMBER, c2: GOLD, add: true }); this.parts.burst({ n: 6, x, y: o.y, z, v: 1.6, drag: 3, life: 0.3, size: 0.07 * big, cell: 2, stretch: 1, c: GOLD, add: true }); this.pool.flash({ x, y: o.y, z }, AMBER, 5, 0.25, 6); }
    }
  }
  private stretch(m: Mesh, a: Vector3, z: Vector3, r: number): void { const d = z.clone().sub(a), l = d.length(); m.position.copy(a); m.quaternion.setFromUnitVectors(Z, d.divideScalar(l || 1)); m.scale.set(r, r, l); }
  private projectiles(list: Projectile[], dt: number, alpha: number): void {
    const live = new Set<number>(); for (const p of list) {
      live.add(p.id); let m = this.shots.get(p.id); if (!m && p.kind === 'axe') { m = new Group(); const d = this.shield?.(p.owner); if (d) { d.position.set(0, -HEAD, 0); m.add(d); } this.shots.set(p.id, m); this.group.add(m); }
      if (!m && p.kind === 'shield') { m = new Group(); const d = this.shield?.(p.owner); if (d) { const b = new Box3().setFromObject(d), c = b.getCenter(new Vector3()), z = b.getSize(new Vector3()), thin = z.x < z.y && z.x < z.z ? new Vector3(1, 0, 0) : z.y < z.z ? new Vector3(0, 1, 0) : new Vector3(0, 0, 1), t = new Group(); d.position.sub(c); t.add(d); t.quaternion.setFromUnitVectors(thin, new Vector3(0, 1, 0)); m.add(t); } this.shots.set(p.id, m); this.group.add(m); }
      if (!m) { const g = p.kind === 'greatarrow' ? 'arrow' : p.kind === 'arrow' && p.owner.kind === 'goblin' ? 'goblin' : this.geo[p.kind] ? p.kind : 'bolt'; m = new Mesh(this.geo[g], this.mats[g]); if (p.kind === 'greatarrow') m.scale.set(2, 2, 1.5); this.shots.set(p.id, m); this.group.add(m); }
      m.position.set(p.prev.x + (p.p.x - p.prev.x) * alpha, p.prev.y + (p.p.y - p.prev.y) * alpha, p.prev.z + (p.p.z - p.prev.z) * alpha); const l = Math.hypot(p.v.x, p.v.y, p.v.z) || 1; if (p.kind === 'shield') { const y = Math.atan2(p.v.x, p.v.z); m.quaternion.setFromAxisAngle(V.set(Math.cos(y), 0, -Math.sin(y)), 0.32).multiply(SPIN.setFromAxisAngle(V.set(0, 1, 0), (this.whirl += dt) * 19)); }
      else if (p.kind === 'axe') { const y = Math.atan2(p.v.x, p.v.z), flying = p.rest === undefined, turn = flying ? -(2.4 - p.life) * 17 : p.rest! < 0 ? this.t * -7 : p.flat ? 2 : 0.25; m.quaternion.setFromAxisAngle(V.set(0, 1, 0), p.rest !== undefined && !(p.rest < 0) ? (this.lies.get(p.id) ?? y) : y).multiply(SPIN.setFromAxisAngle(W.set(1, 0, 0), flying ? -turn : turn)); if (flying) this.lies.set(p.id, y); }
      else if (!p.dead) m.quaternion.setFromUnitVectors(Z, V.set(p.v.x / l, p.v.y / l, p.v.z / l)); m.visible = !(p.dead > 0 && p.kind !== 'arrow' && p.kind !== 'knife');
      if (!p.dead) { const c = p.kind === 'ember' ? EMBER : p.kind === 'shard' ? TEAL : p.kind === 'bolt' ? FROST : p.kind === 'spit' ? AMBER : null; if (c) { this.parts.burst({ n: 1.5, x: m.position.x, y: m.position.y, z: m.position.z, r: 0.05, v: 0.5, life: 0.3, size: p.kind === 'ember' ? 0.2 : 0.11, cell: p.kind === 'ember' ? 6 : 0, c, add: true }); if (Math.random() < 0.3) this.pool.flash(m.position, c, p.kind === 'ember' ? 14 : 5, 0.12, 7); } else if (p.rest !== undefined) { if (Math.random() < dt * 1.2) this.parts.burst({ n: 1, x: m.position.x, y: m.position.y + 0.12, z: m.position.z, r: 0.1, life: 0.35, size: 0.12, cell: 0, c: GOLD, add: true }); } else if (p.owner.foe) for (const f of [0, 0.5]) this.parts.burst({ n: 1, x: m.position.x - p.v.x * dt * f, y: m.position.y - p.v.y * dt * f, z: m.position.z - p.v.z * dt * f, dx: p.v.x / l, dy: p.v.y / l, dz: p.v.z / l, cone: 0, v: 1, life: 0.3, size: 0.11, cell: 0, stretch: 3.2, c: AMBER, a: 0.75, add: true }); else this.parts.burst({ n: 0.6, x: m.position.x, y: m.position.y, z: m.position.z, life: 0.16, size: 0.05, cell: 0, c: PALE, a: 0.3, add: true }); }
    }
    for (const [id, m] of this.shots) if (!live.has(id)) { m.removeFromParent(); this.shots.delete(id); this.lies.delete(id); }
    for (let i = this.risen.length - 1; i >= 0; i--) { const q = this.risen[i], t = (q.t += dt), up = t < 0.09 ? t / 0.09 : t < 0.16 ? 1.12 - 0.12 * (t - 0.09) / 0.07 : t < 0.75 ? 1 : 1 - (t - 0.75) / 0.35; if (up <= 0) { q.m.removeFromParent(); this.risen.splice(i, 1); } else q.m.scale.y = q.s * Math.max(0.01, up); }
    for (let i = this.stuck.length - 1; i >= 0; i--) { const s = this.stuck[i]; s.t += dt; if (s.t > 16 || this.stuck.length - i > 24) { s.m.removeFromParent(); this.stuck.splice(i, 1); } else s.m.scale.setScalar(Math.min(1, (16 - s.t) * 2) * s.k); }
  }
  /** Shows where the core can be opened, for as long as it is sealed, and what the partner has come through to use. */
  private lures(sim: Sim, dt: number): void {
    const g = sim.control === 'companion' && !sim.story.finished ? sim.story.goal() : null, k = sim.story.conduit() ?? (g?.through ? { p: g.p, ready: true } : null), c = k && 'dug' in k ? sim.comp.def.id : ''; this.lure += ((k ? (k.ready ? 1 : 0.35) : 0) - this.lure) * Math.min(1, dt * 2.5); const on = this.lure > 0.01; if (on) (this.shafts[0].material as ShaderMaterial).uniforms.a.value = this.lure * (0.62 + 0.14 * Math.sin(this.t * 2.2));
    const foot = c === 'fen' || c === 'onyx' ? ROUTES.arena[c][0] : null, at = k ? [k.p, foot && { x: foot[0], y: foot[1], z: foot[2] }] : null;
    this.shafts.forEach((m, i) => { if (!on) { m.visible = false; return; } if (!at) return; const p = at[i]; m.visible = !!p; if (!p) return; const down = c === 'rune'; m.position.set(p.x, down ? p.y + 0.6 : p.y - 0.05, p.z); m.scale.set(down ? 1 : 0.8, down ? -9 : i ? 4.2 : 6.5, down ? 1 : 0.8);
      if (Math.random() < dt * 9 * this.lure) this.parts.burst({ n: 1, x: p.x, y: down ? p.y - 1 : p.y + 0.2, z: p.z, r: 0.6, v: 0.1, vy: down ? -0.7 : 0.9, life: 2.4, size: 0.055, cell: 0, c: TEAL, a: 0.9, add: true }); });
  }
  private warden(sim: Sim, dt: number): void {
    this.lures(sim, dt);
    const w = sim.warden, bb = this.bossBeam, r = this.bossRing; bb.visible = !!w && w.beamLen > 0; r.visible = !!w && w.ringR > 0; let n = 0;
    if (w) {
      if (bb.visible) { const o = w.beamFrom, d = w.beamDir; V.set(o.x, o.y, o.z); W.set(o.x + d.x * w.beamLen, o.y + d.y * w.beamLen, o.z + d.z * w.beamLen); this.stretch(bb, V, W, 0.34 + Math.sin(this.t * 36) * 0.05); this.parts.burst({ n: 3, x: W.x, y: W.y, z: W.z, r: 0.2, v: 5, vy: 2, g: 7, life: 0.5, size: 0.1, cell: 2, stretch: 1, c: FROST, add: true }); if (Math.random() < 0.4) this.pool.flash(W, TEAL, 22, 0.2, 10); }
      if (r.visible) { r.position.set(w.p.x, w.p.y + 0.12, w.p.z); r.scale.set(w.ringR, 1, w.ringR); (r.material as ShaderMaterial).uniforms.a.value = Math.max(0, 1 - w.ringR / 12) * 0.9; for (let i = 0; i < 4; i++) { const a = Math.random() * 6.283; this.parts.burst({ n: 1, x: w.p.x + Math.cos(a) * w.ringR, y: w.p.y + 0.1, z: w.p.z + Math.sin(a) * w.ringR, v: 0.6, vy: 1.6, g: 4, life: 0.5, size: 0.17, cell: 1, c: DUST, a: 0.5 }); } }
      if (w.engaged && (this.crumb -= dt) <= 0) { // grit runs out of its joints whenever it moves, and sparks of what is in it rise through the cracks
        const busy = w.speed > 0.3 || (w.action && w.action.name !== 'stagger'), c = Math.cos(w.yaw), n = Math.sin(w.yaw), J = JOINTS[Math.floor(Math.random() * JOINTS.length)], x = w.p.x + J[0] * c + J[2] * n, y = w.p.y + J[1], z = w.p.z - J[0] * n + J[2] * c; this.crumb = busy ? 0.06 : 0.22;
        this.parts.burst({ n: 2, x, y, z, r: 0.22, v: 0.5, vy: -0.4, g: 8, life: 0.9, size: 0.05, cell: 4, spin: 7, c: DUST }); this.parts.burst({ n: 0.7, x, y, z, r: 0.2, v: 0.25, vy: -0.5, g: 0.5, life: 1.4, size: 0.2, grow: 0.6, cell: 1, c: DUST, a: 0.26 });
        if (w.phase_ > 1) this.parts.burst({ n: w.phase_ === 3 ? 2.4 : 1.2, x: w.p.x + (Math.random() - 0.5) * 2.6, y: w.p.y + 1 + Math.random() * 3.4, z: w.p.z + (Math.random() - 0.5) * 1.4, r: 0.3, v: 0.35, vy: 0.9, drag: 0.4, life: 1.6, size: 0.075, cell: 0, c: AMBER, c2: CORAL, add: true });
      }
      for (const s of w.stones) { if (n >= 12) break; const f = Math.min(1, s.t / s.dur), k = s.r * (1.5 - 0.5 * f); M.compose(V.set(s.x, s.y + 0.07, s.z), Q.identity(), W.set(k, 1, k)); this.marks.setMatrixAt(n, M); const hgt = s.t < s.dur ? (1 - f * f) * 15 : 0, sc = s.t < s.dur ? 0.95 : Math.max(0.01, 0.95 - (s.t - s.dur) * 1.6); M.compose(V.set(s.x, s.y + hgt, s.z), Q.setFromAxisAngle(Y, s.x + s.t * 2), W.set(sc, sc, sc)); this.stones.setMatrixAt(n, M); n++; }
      if (w.exposed > 0 && w.alive) this.parts.burst({ n: 1.2, x: w.p.x + Math.sin(w.yaw) * 0.9, y: w.p.y + 3.2, z: w.p.z + Math.cos(w.yaw) * 0.9, r: 0.4, v: 0.8, vy: 1.4, life: 0.8, size: 0.1, cell: 7, c: TEAL, add: true });
    }
    this.marks.count = this.stones.count = n; this.marks.visible = this.stones.visible = n > 0; if (n) { this.marks.instanceMatrix.needsUpdate = this.stones.instanceMatrix.needsUpdate = true; } void dt;
  }
  private sense = 0; private climbT = 0; private readonly climbSeen: { on: boolean; a: number }[] = []; private readonly foeT = new Map<number, number>();
  /** What the companion perceives, drawn only while its sense is held. */
  private senses(sim: Sim, dt: number): void {
    const c = sim.comp; this.sense = sim.control === 'companion' || c.sensing ? c.senseAmt : Math.max(0, this.sense - dt * 4); const k = this.sense, tr = this.trail, id = c.def.id, tm = tr.material as ShaderMaterial; tr.visible = k > 0.02 && sim.trail.length > 1; tm.uniforms.a.value = k * 0.8; this.trailBehind.value = k * 0.24; tm.uniforms.c.value.setRGB(...({ fen: [1, 0.72, 0.28], onyx: [0.72, 0.84, 1], bristle: [1, 0.55, 0.3], rune: [0.5, 0.75, 1] }[id] as RGB)).multiplyScalar(2.6);
    if (tr.visible) this.ribbon(sim.trail, c.p); this.climb.visible = k > 0.02 && id === 'onyx'; const g = this.climb.visible ? sim.story.goal() : null, done = g?.through ? ROUTES[g.route][id][0] : null; /* up there already */ if (this.climb.visible) { const look = (this.climbT -= dt) <= 0; if (look) this.climbT = 0.2; for (const [i, m] of this.climb.children.entries()) { // only where it has them before its eyes: through solid rock they would be panes of light in the wall
      const q = this.climbs[i], s = this.climbSeen[i] ??= { on: false, a: 0 }; if (look) { const d = q.p.distanceTo(V.set(c.p.x, c.p.y, c.p.z)), E = { x: c.p.x, y: c.p.y + c.height * 0.8, z: c.p.z }; s.on = d < 30 && !(done && q.p.distanceTo(W.set(done[0], done[1], done[2])) < 6) && [0.25, 0.6, 0.95].some((u) => sim.phys.sees(E, { x: q.p.x + q.n.x * 0.5, y: q.p.y + q.h * u, z: q.p.z + q.n.z * 0.5 })); }
      s.a += ((s.on ? 1 : 0) - s.a) * (1 - Math.exp(-dt * 7)); m.visible = s.a > 0.02; ((m as Mesh).material as ShaderMaterial).uniforms.a.value = k * s.a; } }
    for (const f of sim.foes) if (f.alive && f.revealed > 0) { const t = (this.foeT.get(f.uid) ?? 0) - dt; if (t <= 0) { this.parts.burst({ n: 2, x: f.p.x, y: f.p.y + f.height * 0.5, z: f.p.z, r: f.radius, v: 0.25, vy: 0.6, life: 0.9, size: 0.2, cell: 0, c: [1, 0.24, 0.12], a: 0.6, add: true }); this.foeT.set(f.uid, 0.07); } else this.foeT.set(f.uid, t); }
    void S1;
  }
  private ribbon(pts: { x: number; y: number; z: number }[], from: { x: number; y: number; z: number }): void {
    const g = this.trail.geometry, P = g.attributes.position as BufferAttribute, T = g.attributes.uv as BufferAttribute; let n = 0, d = 0; const line = [from, ...pts]; let px = from.x, py = from.y + 0.3, pz = from.z;
    for (let i = 0; i + 1 < line.length && n < 398; i++) { const a = line[i], b = line[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), m = Math.max(1, Math.ceil(l / 0.5)); for (let k = 1; k <= m && n < 398; k++) { const t = k / m, w = Math.sin(d * 0.9) * 0.12, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t + 0.3 + Math.sin(d * 1.4 + this.t) * 0.07, z = a.z + (b.z - a.z) * t, dx = x - px, dz = z - pz, q = Math.hypot(dx, dz) || 1, r = 0.17, tilt = 0.12; d += Math.hypot(dx, y - py, dz); P.setXYZ(n * 2, x - (dz / q) * (r - w), y + tilt, z + (dx / q) * (r - w)); P.setXYZ(n * 2 + 1, x + (dz / q) * (r + w), y - tilt, z - (dx / q) * (r + w)); T.setXY(n * 2, 0, d); T.setXY(n * 2 + 1, 1, d); n++; px = x; py = y; pz = z; } }
    P.needsUpdate = T.needsUpdate = true; g.setDrawRange(0, Math.max(0, (n - 1) * 6));
  }
  clear(): void { this.lure = 0; for (const m of this.shafts) m.visible = false; for (const o of this.ribbons) { o.r.clear(); o.key = ''; } for (const o of this.arcs) { o.t = 9; o.m.visible = false; } this.parts.clear(); this.debris.clear(); this.cracks.clear(); this.numbers.length = 0; for (const r of this.rings) r.m.removeFromParent(); this.rings.length = 0; for (const m of this.shots.values()) m.removeFromParent(); this.shots.clear(); for (const s of this.stuck) s.m.removeFromParent(); this.stuck.length = 0; this.shake = this.stop = 0; }
}
