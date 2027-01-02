import { Bone, BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, Quaternion, SkinnedMesh, Vector3, type Material } from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Actor } from '../sim/actor.ts';
import { big, SEATS } from '../sim/prowl.ts';
import { crawls } from '../sim/crawl.ts';
import { Skin } from './crawl.ts';
import { Companion } from '../sim/companion.ts';
import { Echo } from '../sim/echo.ts';
import { Enemy } from '../sim/enemy.ts';
import { Hero } from '../sim/hero.ts';
import { angDiff } from '../sim/math.ts';
import { travel } from '../sim/work.ts';
import type { Sim } from '../sim/sim.ts';
import type { NpcView } from '../sim/story.ts';
import { room } from './room.ts';
import type { SpoilId } from '../data/spoils.ts';
import type { HeroId } from '../world/entities.ts';
import { createBristleAnimator } from './anim/bristle.ts';
import { BLOWS, WORK, warlike } from './anim/human_style.ts';
import { createCrawlerAnimator } from './anim/crawler.ts';
import { createFenAnimator } from './anim/fen.ts';
import { createGoblinAnimator, createRaiderAnimator } from './anim/goblin.ts';
import { createHumanAnimator, decodeHumanClips, type HumanAnimator, type HumanClipLibrary, type HumanStyle } from './anim/human.ts';
import { createOnyxAnimator } from './anim/onyx.ts';
import { createRavenAnimator } from './anim/raven.ts';
import { createSkittererAnimator } from './anim/skitterer.ts';
import { createStalkerAnimator } from './anim/stalker.ts';
import { restView, type ActorView, type Animator } from './anim/types.ts';
import { createWardenAnimator } from './anim/warden.ts';
import { createOrcAnimator } from './anim/orc.ts';
import { buffer } from './files.ts';
import { createFur, FUR_PRESETS, type Fur } from './fur.ts';
import { Hide } from './hide.ts';
import { layered } from './layers.ts';
import { sling, spoilNode } from './spoils.ts';
import { lit } from './lit.ts';
import type { Quality } from './quality.ts';
import { glb } from './world/world.ts';

const HUMANS: Record<string, HumanStyle> = { kael: 'kael', nyra: 'nyra', bram: 'bram', elara: 'elara', elder: 'npc', smith: 'npc', merchant: 'npc', miner: 'npc', thornshot: 'thornshot', pothelm: 'pothelm', warbraid: 'warbraid', longbow: 'longbow', skullmother: 'skullmother', champion: 'champion' };
const BEASTS: Record<string, (r: Object3D) => Animator> = {
  fen: createFenAnimator, onyx: createOnyxAnimator, bristle: createBristleAnimator, rune: createRavenAnimator, skitterer: createSkittererAnimator, stalker: createStalkerAnimator, crawler: createCrawlerAnimator, goblin: createGoblinAnimator, raider: createRaiderAnimator, orc: createOrcAnimator, warden: createWardenAnimator,
};
/** Two trades, one body: the kit it does not use is put away by its animator. */
const WEARS: Record<string, string> = { raider: 'goblin' };
/** Loaded character sources, shared by every instance. */
export class CharacterLibrary {
  private readonly src = new Map<string, Object3D>(); private readonly wait = new Map<string, Promise<void>>(); clips: HumanClipLibrary | null = null; gear: Object3D | null = null; /** What the women of the other side fight with. */ arms: Object3D | null = null;
  async load(kinds: Iterable<string>): Promise<void> {
    const jobs = [...new Set([...kinds].map((k) => WEARS[k] ?? k))].map((k) => { let w = this.wait.get(k); if (!w) { w = glb(`chars/${k}.glb`).then((g) => { this.src.set(k, g.scene); }, (e) => { console.error(`character ${k} missing`, e); }); this.wait.set(k, w); } return w; });
    let c = this.wait.get('#clips'); if (!c) { c = Promise.all([buffer('anim/human.bin').then((b) => { this.clips = decodeHumanClips(b); }), glb('chars/gear.glb').then((g) => { this.gear = g.scene; }, (e) => { console.error('gear missing', e); }), glb('chars/wargear.glb').then((g) => { this.arms = g.scene; }, (e) => { console.error('wargear missing', e); })]).then(() => undefined); this.wait.set('#clips', c); } await Promise.all([...jobs, c]);
  }
  has(k: string): boolean { return this.src.has(WEARS[k] ?? k); }
  make(kind: string, q: Quality, tier = 1, hero = false): Model | null { const s = this.src.get(WEARS[kind] ?? kind); return s ? new Model(kind, s, this, q, tier, hero) : null; }
  /** A plundered weapon made for a hero's hands, once `spoils_<hero>` has been loaded. */ spoil(h: HeroId, id: SpoilId): Object3D | null { return this.src.get('spoils_' + h)?.getObjectByName(spoilNode(h, id)) ?? null; }
  gearNode(name: string): Object3D | null { return this.gear?.getObjectByName(name) ?? null; }
}

/** A cross-peen hammer in the right hand, tongs with a glowing bar in the left. */
function smithTools(body: Object3D): [Object3D, Object3D] {
  const steel = new MeshStandardMaterial({ color: 0x4a4d52, metalness: 0.85, roughness: 0.42 }), wood = new MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.8 }), hot = new MeshStandardMaterial({ color: 0x401004, emissive: new Color(1, 0.26, 0.05), emissiveIntensity: 5, roughness: 0.7 }); hot.name = 'smith_glow';
  const part = (g: BufferGeometry, m: Material, x: number, y: number, z: number, to: Object3D): Mesh => { const o = new Mesh(g, m); o.position.set(x, y, z); to.add(o); return o; }, hammer = new Group(), tongs = new Group();
  part(new CylinderGeometry(0.013, 0.016, 0.40, 8), wood, 0, 0.11, 0, hammer); part(new BoxGeometry(0.046, 0.05, 0.10), steel, 0, 0.30, -0.012, hammer); const peen = part(new CylinderGeometry(0.008, 0.03, 0.06, 4), steel, 0, 0.30, 0.065, hammer); peen.rotation.set(Math.PI / 2, Math.PI / 4, 0);
  for (const s of [-1, 1]) { const a = part(new CylinderGeometry(0.006, 0.007, 0.46, 6), steel, s * 0.012, 0.12, 0, tongs); a.rotation.z = s * 0.05; } part(new BoxGeometry(0.03, 0.17, 0.014), hot, 0, 0.41, 0, tongs);
  body.getObjectByName('sock_hand_r')?.add(hammer); body.getObjectByName('sock_hand_l')?.add(tongs); return [hammer, tongs];
}
/** Where she lays the hammer down, seen from her feet while she works: head on the anvil's face, handle towards her. */
const ON_ANVIL = new Vector3(0.268, 0.822, 0.556);

const ONE_OF_EACH = { elder: 1, smith: 1, merchant: 1, miner: 1, skitterer: 1, stalker: 1, crawler: 1, goblin: 1, raider: 1, orc: 1, warden: 1, thornshot: 1, pothelm: 1, warbraid: 1, longbow: 1, skullmother: 1, champion: 1 };
/** What a better weapon has after its name. */
const MADE = /_(t2|ember|red|storm|pit)$/;
/** From where to where along the weapon it cuts, or hits. */
const EDGES: Record<string, [number, number]> = { kael_sword: [0.3, 0.92], nyra_blade: [0.14, 0.56], bram_hammer: [0.42, 0.82], elara_staff: [0.45, 0.95], thorn_arrow: [0.3, 0.62], pot_cleaver: [0.1, 0.355], war_knife: [0.07, 0.315], skull_maul: [0.72, 0.96], pit_axe: [0.22, 0.43], pit_great: [0.56, 0.985] };
/** The loader gives every part of a body a skeleton of its own, of the same bones: one for all of them goes to the card once a frame, not once for each part. */
function oneSkeleton(body: Object3D): void {
  const all: SkinnedMesh['skeleton'][] = [];
  body.traverse((n) => {
    const m = n as SkinnedMesh; if (!m.isSkinnedMesh) return;
    const s = all.find((x) => x.bones.length === m.skeleton.bones.length && x.bones.every((b, i) => b === m.skeleton.bones[i] && x.boneInverses[i]!.equals(m.skeleton.boneInverses[i]!)));
    if (s) m.skeleton = s; else all.push(m.skeleton);
  });
}
/** One animated character in the scene. */
export class Model {
  readonly root: Object3D; readonly anim: Animator; readonly human: HumanAnimator | null = null; readonly fur: Fur[] = []; readonly flash = { value: 0 }; /** A pale light round the badger's edges while he is on somebody made of stone, as he is himself. */ readonly lift = { value: 0 }; readonly dissolve = { value: 0 }; /** Light without a body. */ readonly ghost = { value: 0 }; readonly glow = { value: 1 }; /** Distance at which single parts give way to the lens. */ readonly near = { value: 0.42 }; /** How much of the figure is drawn at all: it comes and goes as a whole, never piece by piece. */ readonly solid = { value: 1 }; readonly view: ActorView; readonly kind: string; lantern: Object3D | null = null; /** Hammer and tongs of a smith. */ tools: [Object3D, Object3D] | null = null; /** Where `solid` is heading while somebody steps out of the view. */ wish = 1;
  constructor(kind: string, src: Object3D, lib: CharacterLibrary, q: Quality, tier: number, hero: boolean) {
    this.kind = kind; this.view = restView(kind); this.root = new Group(); const body = cloneSkinned(src); oneSkeleton(body); body.name = kind; this.root.name = `actor:${kind}`; const style = HUMANS[kind], gear = new Set<Object3D>();
    // instances glow, flash and dissolve on their own, so each owns its materials
    const mats = this.mats; const own = this.own = (o: Object3D): void => o.traverse((n) => { const m = n as Mesh; if (!m.isMesh || (n as unknown as { isInstancedMesh?: boolean }).isInstancedMesh) return; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; const f = (x: Material) => { let c = mats.get(x); if (!c) { c = x.clone(); mats.set(x, c); } return c; }; m.material = Array.isArray(m.material) ? m.material.map(f) : f(m.material); });
    own(body); this.root.add(body);
    if (kind === 'warden') this.near.value = 4.2; if (kind === 'smith') { this.tools = smithTools(body); own(this.tools[0]); own(this.tools[1]); }
    if (style) {
      const a = createHumanAnimator(body, style, lib.clips!); this.human = a; this.anim = a; const kit = warlike(style) ? lib.arms : style === 'npc' ? null : lib.gear; if (kit) { const g = kit.clone(true); g.traverse((n) => gear.add(n)); own(g); a.equip(g, tier); this.kit = g; }
    } else this.anim = BEASTS[kind](body);
    const seen = this.seen; const patch = (o: Object3D): void => o.traverse((n) => { const m = n as Mesh; if (!m.isMesh) return; for (const x of Array.isArray(m.material) ? m.material : [m.material]) { if (seen.has(x) || !(x as MeshStandardMaterial).isMeshStandardMaterial) continue; seen.add(x); layered(x, m.geometry); lit(x, { rim: hero ? 0.55 : 0.4, flash: this.flash, lift: kind === 'bristle' ? this.lift : undefined, ghost: hero ? undefined : this.ghost, dissolve: this.dissolve, nearFade: this.near, solid: this.solid }); } });
    const preset = FUR_PRESETS[kind as keyof typeof FUR_PRESETS]; if (preset) { const ms: SkinnedMesh[] = []; body.traverse((n) => { const s = n as SkinnedMesh; if (s.isSkinnedMesh && s.geometry.getAttribute('_fur')) ms.push(s); }); for (const s of ms) this.fur.push(createFur(s, { ...preset, shells: q.fur })); }
    patch(body); this.pal = hero; this.polish();
    if (!style) this.hide = Hide.of(kind, [...seen].filter((x) => (x as MeshStandardMaterial).isMeshStandardMaterial));
  }
  private readonly mats = new Map<Material, Material>(); private readonly seen = new Set<Material>(); private readonly own: (o: Object3D) => void; private readonly kit: Object3D | null = null; private readonly pal: boolean;
  /** Gear gets its light here, whenever some is added. */
  private polish(): void { for (const m of this.mats.values()) if (!this.seen.has(m) && (m as MeshStandardMaterial).isMeshStandardMaterial) { this.seen.add(m); lit(m, { rim: 0.35, flash: this.flash, ghost: this.pal ? undefined : this.ghost, dissolve: this.dissolve, nearFade: this.near, solid: this.solid }); } }
  /** Puts another weapon into the hero's hands: one that an orc had, or ('') the hero's own. */
  arm(lib: CharacterLibrary, tier: number, id: SpoilId | ''): void { if (!this.kit || !this.human) return; const h = this.kind as HeroId, src = id ? lib.spoil(h, id) : null; if (src && !this.kit.getObjectByName(src.name)) { const o = src.clone(true); this.own(o); this.kit.add(o); this.polish(); } this.human.equip(this.kit, tier, src ? id : ''); }
  /** What it has taken from somebody, on its back; null once it has it no longer. */
  slung: Group | null = null; private has = '';
  carry(lib: CharacterLibrary, h: HeroId, id: SpoilId | null): void { const k = id ?? ''; if (k === this.has) return; this.has = k; this.slung?.removeFromParent(); this.slung = null; const src = id && lib.spoil(h, id); if (!src) return; this.slung = sling(this.root, this.kind, src, h === 'nyra'); if (this.slung) { this.own(this.slung); this.polish(); this.slung.traverse((n) => { const m = (n as Mesh).material as MeshStandardMaterial | undefined; if (m?.isMeshStandardMaterial) m.emissiveIntensity = 2.6; }); } }
  /** Coat and wounds, for those who have them. */ private readonly hide: Hide | null = null;
  /** How strongly it lights up when it is hit: a hail of small blows must not turn it into a lamp. */ soft = 1;
  update(dt: number): void { const v = this.view; this.root.position.set(v.x, v.y, v.z); this.root.rotation.set(0, v.yaw, 0); if (this.kind === 'rune') { /* the raven animator owns pitch and roll */ } this.flash.value = Math.max(0, 1 - v.hurt / 0.16) * (this.kind === 'warden' ? 0.22 : v.action === 'dragged' ? 0.2 : v.action === 'gripped' ? 0.4 : 0.58) * this.soft; this.hide?.update(dt, v); this.anim.update(dt, v); }
  /** Melts into the dark: everything but the eyes. */
  dark(k: number): void {
    if (Math.abs(k - this.dim) < 0.004) return; this.dim = k; if (!this.coats) { this.coats = []; const seen = new Set<Material>(); this.root.traverse((n) => { const m = n as Mesh; if (m.isMesh) for (const x of (Array.isArray(m.material) ? m.material : [m.material]) as MeshStandardMaterial[]) if (x.color && !seen.has(x) && !/eye/i.test(x.name + n.name)) { seen.add(x); this.coats!.push([x, x.color.clone()]); } }); }
    for (const [m, c] of this.coats) m.color.copy(c).multiplyScalar(1 - 0.5 * k);
  }
  private dim = 0; private coats: [MeshStandardMaterial, MeshStandardMaterial['color']][] | null = null;
  private shade = true;
  /** The lantern hangs at the adventurer's side; underground they would mostly shadow their own light. */
shadows(on: boolean): void { if (on === this.shade && (on || this.tick++ % 24)) return; this.shade = on; this.root.traverse((n) => { const m = n as Mesh; if (m.isMesh) { m.userData.cast ??= m.castShadow; m.castShadow = on && !!m.userData.cast; } }); }
  private tick = 0;
  bone(name: string): Object3D | null { return this.root.getObjectByName(name) ?? null; }
  dispose(): void { this.root.removeFromParent(); for (const f of this.fur) f.dispose(); this.root.traverse((n) => { const m = n as Mesh; if (m.isMesh) for (const x of Array.isArray(m.material) ? m.material : [m.material]) x.dispose(); const s = n as SkinnedMesh; if (s.isSkinnedMesh) s.skeleton.dispose(); }); }
}

/** Where the chest is in the rest pose: height, and how far forward. */
const CHEST: Record<string, [number, number]> = { warden: [2.6, 0], orc: [1.38, -0.06], warbraid: [1.39, 0], longbow: [1.53, 0], skullmother: [1.3, 0], champion: [1.13, 0] };
/** Between the wolf's teeth, seen from his head; and where the small ones are bitten: bone and offset. */
const MUZZLE = new Vector3(0, -0.055, 0.17), NECK: Record<string, [string, number, number, number]> = { goblin: ['neck', 0, 0.03, -0.05], raider: ['neck', 0, 0.03, -0.05], thornshot: ['neck', 0, 0.02, -0.05], pothelm: ['neck', 0, 0.02, -0.05], stalker: ['neck2', 0, 0.02, 0.03], skitterer: ['body', 0, 0.05, 0.08] };
const Q = new Quaternion(), UP = new Vector3(0, 1, 0), P = new Vector3(), S = new Vector3(), N = new Vector3();
/** Mirrors simulated actors into the scene, interpolated between ticks. */
export class ActorsView {
  readonly group = new Group(); private readonly lib: CharacterLibrary; private q: Quality; private readonly models = new Map<number | string, Model>(); private readonly blobs: InstancedMesh; private held = '';
  constructor(lib: CharacterLibrary, q: Quality) {
    this.lib = lib; this.q = q; this.group.name = 'actors'; const g = new PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    const m = new MeshBasicMaterial({ color: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vB; varying float vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vB = position.xz * 2.0; vO = instanceMatrix[3][3];').replace('#include <project_vertex>', 'mat4 im = instanceMatrix; im[3][3] = 1.0; vec4 mvPosition = modelViewMatrix * im * vec4(transformed, 1.0); gl_Position = projectionMatrix * mvPosition;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vB; varying float vO;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\n float r = length(vB); gl_FragColor = vec4(0.0, 0.0, 0.0, pow(max(1.0 - r, 0.0), 1.5) * vO);'); };
    this.blobs = new InstancedMesh(g, m, 24); this.blobs.count = 0; this.blobs.frustumCulled = false; this.blobs.renderOrder = 1; this.group.add(this.blobs);
  }
  model(a: Actor): Model | undefined { return this.models.get(a.uid); }
  setQuality(q: Quality): void { this.q = q; for (const m of this.models.values()) for (const f of m.fur) f.setQuality(q.fur); }
  private ensure(key: number | string, kind: string, tier: number, hero: boolean): Model | null { let m = this.models.get(key); if (!m) { const n = this.lib.make(kind, this.q, tier, hero); if (!n) return null; m = n; this.models.set(key, m); this.group.add(m.root); } return m; }
  /** Fills the animator's view of an actor. */
  private fill(v: ActorView, a: Actor, k: number, sim: Sim): void {
    const p = a.p, q = a.prev, far = Math.abs(p.x - q.x) + Math.abs(p.z - q.z) > 2.5, t = far ? 1 : k; v.x = q.x + (p.x - q.x) * t; v.y = q.y + (p.y - q.y) * t; v.z = q.z + (p.z - q.z) * t; v.yaw = a.prevYaw + angDiff(a.yaw, a.prevYaw) * k; v.pitch = a.pitch; v.roll = a.roll;
    v.vx = a.vel.x; v.vy = a.mode === 'ground' ? 0 : a.vel.y; v.vz = a.vel.z; v.speed = Math.hypot(v.vx, v.vz); v.turnRate = a.yawRate; if (v.speed > 0.05) { const s = Math.sin(a.yaw), c = Math.cos(a.yaw); v.localMoveZ = (v.vx * s + v.vz * c) / v.speed; v.localMoveX = (-v.vx * c + v.vz * s) / v.speed; } else v.localMoveX = v.localMoveZ = 0;
    v.mode = a.mode; v.crouch = a.crouch; v.action = a.action?.name ?? ''; v.phase = a.phase; v.hurt = a.hurt; v.guard = a.guarding; v.alert = a.alert; v.look = a.look; v.nx = a.groundN.x; v.ny = a.groundN.y; v.nz = a.groundN.z; v.hp = a.hp / a.maxHp; Object.assign(v.extra, a.extra); this.hands(v, a, k);
    if (a.extra.ride) v.look = null; const h = Math.hypot(a.push.x, a.push.z); if (h > 0.2) { v.extra.hitX = a.push.x / h; v.extra.hitZ = a.push.z / h; } const out = sim.region.level === 0; v.extra.windX = out ? 0.9 : 0.12; v.extra.windZ = out ? 0.6 : 0.06;
  }
  /** Hands on the mechanism somebody works; animals keep their eyes and muzzle on it. */
  private hands(v: ActorView, a: Actor, k: number): void {
    const c = a.action, j = c?.job; if (!c || !j) { v.grip = null; return; } const g = (this.grips.get(a.uid) ?? this.grips.set(a.uid, new Float32Array(11)).get(a.uid)!), t = travel(Math.max(0, c.t - (1 - k) / 60) / c.dur, j.jam);
    if (!j.hands) { j.grip(t, 0, this.at); v.look = { x: this.at.x, y: this.at.y, z: this.at.z }; v.grip = null; return; }
    for (const s of [0, 1] as const) { const w = j.grip(t, s, this.at); g[s * 4] = this.at.x; g[s * 4 + 1] = this.at.y; g[s * 4 + 2] = this.at.z; g[s * 4 + 3] = j.hands & (1 << s) ? w * (c.dur - c.t < 0.14 ? 0 : 1) : 0; if (j.hands & (1 << s)) v.look = { x: this.at.x, y: this.at.y, z: this.at.z }; }
    j.bar(t, this.at); g[8] = this.at.x; g[9] = this.at.y; g[10] = this.at.z; v.grip = g;
  }
  private readonly grips = new Map<number, Float32Array>(); private readonly at = { x: 0, y: 0, z: 0 };
  update(sim: Sim, alpha: number, dt: number, input: { camPitch: number }, show: { npcs: boolean }): void {
    this.alpha = alpha; const live = new Set<number | string>(), tier = sim.items.weapon_t2 ? 2 : 1, hid = sim.hero.def.id, near = sim.actor.p; let nb = 0;
    { const m = this.models.get(sim.hero.uid), k = `${sim.hero.uid}:${tier}:${sim.spoils.wield}`; if (m && k !== this.held) { this.held = k; m.arm(this.lib, tier, sim.spoils.wield); } }
    const blob = (x: number, y: number, z: number, r: number, o: number, n: { x: number; y: number; z: number }): void => { if (nb >= 24 || o < 0.02) return; const M = new Matrix4().compose(P.set(x, y + 0.025, z), Q.setFromUnitVectors(UP, N.set(n.x, n.y, n.z)), S.set(r * 2, 1, r * 2)); M.elements[15] = o; this.blobs.setMatrixAt(nb++, M); };
    const under = (a: Hero | Companion): Actor | null => (a.prowl?.ride?.on && (a.prowl.ride.kind === 'back' || a.prowl.ride.kind === 'crawl') ? a.prowl.ride.foe : null), ha = under(sim.hero), ca = under(sim.comp); // whoever carries somebody moves first
    const r = sim.comp.prowl?.ride, prey = r?.on && (r.kind === 'drag' || r.kind === 'arm') ? r.foe : null, T = this.teeth; if (prey && T.uid !== prey.uid) { T.uid = prey.uid; T.arm = r!.kind === 'arm'; T.hold = T.left = 0; } T.hold = prey ? Math.min(1, T.hold + dt / (T.arm ? 0.16 : 0.1)) : 0; if (prey) T.left = 1; else if (T.left > 0) T.left = Math.max(0, T.left - dt / 0.26); else T.uid = -1;
    const raging = sim.comp.def.fury && sim.comp.prowl?.ride?.on ? sim.comp.prowl.ride : null; const harried = sim.comp.def.flies && sim.comp.prowl?.ride?.on ? sim.comp.prowl.ride.foe : null;
    for (const a of [ha, ca, sim.hero, sim.comp, ...sim.foes.filter((f) => f !== ha && f !== ca)] as (Actor | null)[]) {
      if (!a) continue;
      const pal = a instanceof Hero || a instanceof Companion, d = Math.hypot(a.p.x - near.x, a.p.z - near.z); if (!pal && (d > 62 || (a instanceof Enemy && a.state === 'dead' && a.deadT > 5.9))) continue;
      const m = this.ensure(a.uid, a.kind, tier, pal); if (!m) continue; live.add(a.uid); const v = m.view; this.fill(v, a, alpha, sim); m.soft = raging && raging.foe === a ? 0.08 : harried === a && a.sting < 0.62 ? 0.1 : a.sting; /* a peck is a peck; only a blow lights it up */
      if (a instanceof Hero) m.shadows(sim.region.level === 0); if (a instanceof Hero) { v.extra.lantern = sim.lantern ? 1 : 0; const m_ = a === sim.actor ? sim.aim : null; v.extra.aimPitch = m_ && m_.far > 1.2 ? Math.atan2(m_.y - a.p.y - a.height * 0.8, Math.hypot(m_.x - a.p.x, m_.z - a.p.z)) : sim.control === 'human' ? input.camPitch : 0; v.extra.ready = a.ready ? 1 : 0; m.dissolve.value = Math.max(a === sim.actor ? 0 : a.veil * 0.62, 1 - a.solid); this.converse(v, a, sim, dt); }
      if (a instanceof Companion) { v.extra.carry = a.carrying ? 1 : 0; if (a.def.stalk) m.dark(a.extra.stalk ?? 0); }
      if (a instanceof Enemy && a.kind !== 'warden') m.root.children[0].scale.setScalar(0.93 + 0.14 * (a.extra.build ?? 0.5));   // no two the same size
      if (a instanceof Enemy) m.dissolve.value = a.state === 'dead' ? Math.max(0, (a.deadT - 3.2) / 2.6) : 0; if (a instanceof Enemy) m.carry(this.lib, hid, sim.spoils.carriedBy(a)); if (a instanceof Echo) { m.ghost.value = 1; m.dissolve.value = 1 - a.form; }
      if (prey && a === prey && T.arm) { // what is in his teeth, as its own body sees it
        const k = 1 / (m.root.children[0].scale.x * m.root.scale.x || 1), x = T.at.x - v.x, z = T.at.z - v.z, c = Math.cos(v.yaw), s = Math.sin(v.yaw); v.extra.gw = T.hold * T.hold * (3 - 2 * T.hold); v.extra.gx = (x * c - z * s) * k; v.extra.gy = (T.at.y - v.y) * k; v.extra.gz = (x * s + z * c) * k;
        if (m.human) { const g = this.grips.get(a.uid) ?? this.grips.set(a.uid, new Float32Array(11)).get(a.uid)!; g[3] = 0; g[4] = T.at.x; g[5] = T.at.y; g[6] = T.at.z; g[7] = v.extra.gw; g[8] = T.at.x; g[9] = T.at.y; g[10] = T.at.z; v.grip = g; }
      }
      m.root.visible = !(a instanceof Hero) || a.solid > 0.01; m.update(d > 34 && !pal ? dt : dt); if (pal && a.prowl) { if (a.prowl.sits) this.seat(a, m, a === sim.hero ? ha : ca, dt, a === sim.hero ? 0 : 1, !!ha || !!ca); else if (a instanceof Companion && a.def.fury) this.swarm(a, m, ca, dt); } if (a instanceof Companion && a.def.flies) this.shoulder(a, m, dt);
      if (prey && a === sim.comp) { const b = m.bone('head'); if (b) { b.updateWorldMatrix(true, false); T.at.copy(MUZZLE).applyMatrix4(b.matrixWorld); } }
      if (a.uid === T.uid && !T.arm && T.left > 0) this.dangle(m, T, !!prey);
      const g = a.body.grounded ? v.y : sim.phys.ground(v.x, v.y, v.z, 0.3, 6), hgt = Number.isFinite(g) ? v.y - g : 9, w = a.kind === 'warden' ? 2.4 : a.kind === 'crawler' ? 1.3 : a.kind === 'stalker' || a.kind === 'orc' ? 0.95 : a instanceof Enemy && a.def.big ? 0.72 : a instanceof Hero ? 0.52 : a.kind === 'rune' ? 0.3 : 0.62; if (hgt < 5) blob(v.x, Number.isFinite(g) ? g : v.y, v.z, w * (1 + hgt * 0.15), 0.62 * Math.max(0, 1 - hgt / 5) * (1 - m.dissolve.value), a.groundN);
    }
    if (show.npcs) for (const n of sim.npcs()) { const d = Math.hypot(n.p.x - near.x, n.p.z - near.z); if (d > 60) continue; const m = this.ensure('npc:' + n.id, n.kind, 1, false); if (!m) continue; live.add('npc:' + n.id); this.npc(m, n, sim, dt); m.update(dt); blob(n.p.x, n.p.y, n.p.z, 0.5, 0.55, { x: 0, y: 1, z: 0 }); }
    this.blobs.count = nb; this.blobs.instanceMatrix.needsUpdate = true; for (const [k, m] of this.models) if (!live.has(k)) { m.dispose(); this.models.delete(k); }
  }
  /** On somebody's shoulder: goes along with it, and keeps her own balance. */
  private shoulder(a: Companion, m: Model, dt: number): void {
    const g = this.sat, b = a.perched && this.models.get(a.perched.uid)?.bone('upperarm_l'), q = g.at; g.k = b ? Math.min(1, g.k + dt / 0.22) : Math.max(0, g.k - dt / 0.16); const w = g.k * g.k * (3 - 2 * g.k); if (w <= 0) return;
    if (b) { b.updateWorldMatrix(true, false); P.setFromMatrixPosition(b.matrixWorld); const y = a.perched!.yaw, s = Math.sin(y), c = Math.cos(y); P.x += c * 0.022 - s * 0.03; P.z += -s * 0.022 - c * 0.03; P.y += 0.066; q.subVectors(P, m.root.position); } m.root.position.addScaledVector(q, w);
  }
  private readonly sat = { k: 0, at: new Vector3() };
  /** What the wolf has in his teeth: whose it is, how firmly, and where his teeth are. */
  private readonly teeth = { uid: -1, arm: false, hold: 0, left: 0, at: new Vector3(), slip: new Vector3() };
  /** Somebody small hangs from his jaws by the neck, and falls out of them. */
  private dangle(m: Model, T: ActorsView['teeth'], held: boolean): void {
    const n = NECK[m.kind], b = n && m.bone(n[0]); if (!b) return; const w = held ? T.hold * T.hold * (3 - 2 * T.hold) : T.left * T.left;
    if (held) { b.updateWorldMatrix(true, false); T.slip.copy(T.at).sub(P.set(n[1], n[2], n[3]).applyMatrix4(b.matrixWorld)); } m.root.position.addScaledVector(T.slip, w);
  }
  /** Sits on the back of whoever it has leapt on: goes along with every move of the chest, and lets go of it gently. */
  private seat(a: Hero | Companion, m: Model, on: Actor | null, dt: number, i: 0 | 1, any: boolean): void {
    const g = this.grasp[i], c = on && this.models.get(on.uid), b = c?.bone('chest'), q = g.slip; if (c && on.kind === 'warden') c.near.value = 2.2; else if (!any) for (const o of this.models.values()) if (o.kind === 'warden') o.near.value = 4.2;
    if (on && b && big(on.kind)) {
      const s = SEATS[a.def.id][on.kind], r = CHEST[on.kind]; b.updateWorldMatrix(true, false); b.matrixWorld.decompose(P, Q, S); N.set(0, s.h - r[0], -s.back - r[1]).multiply(S).applyQuaternion(Q).add(P); g.hold = Math.min(1, g.hold + dt / 0.14); const w = g.hold * g.hold * (3 - 2 * g.hold);
      q.p.subVectors(N, m.root.position).multiplyScalar(w); this.turned.copy(m.root.quaternion).slerp(Q, w); q.q.copy(m.root.quaternion).invert().premultiply(this.turned); const k = this.clinch[i]; k.p.set(0, i ? 1.12 : 1.38, i ? 0.2 : 0.45).applyQuaternion(Q).add(N); k.on = on.kind; m.root.position.add(q.p); m.root.quaternion.copy(this.turned); g.left = 1;
    } else { g.hold = 0; if (!on) this.clinch[i].on = ''; if (g.left > 0) { g.left = Math.max(0, g.left - dt / 0.22); const w = g.left * g.left; m.root.position.addScaledVector(q.p, w); this.turned.identity().slerp(q.q, w); m.root.quaternion.premultiply(this.turned); } }
  }
  /** All over somebody: where he is on the skin of it, and turned the way the skin is there. His paws feel how it falls away (next frame). */
  private swarm(a: Companion, m: Model, on: Actor | null, dt: number): void {
    const glow = a.extra.ride && a.prowl?.ride?.foe.kind === 'warden' ? 0.55 : 0; m.lift.value += (glow - m.lift.value) * (1 - Math.exp(-7 * dt)); if (m.lift.value < 0.002) m.lift.value = 0;
    const g = this.grasp[1], c = on && this.models.get(on.uid), q = g.slip, e = a.extra, k = this.clinch[1]; if (c && on.kind === 'warden') c.near.value = 2.2; else for (const o of this.models.values()) if (o.kind === 'warden') o.near.value = 4.2;
    if (on && c && crawls(on.kind)) {
      let s = this.skins.get(c); if (!s) this.skins.set(c, (s = new Skin(c.root, on.kind))); c.root.updateMatrixWorld(true); const [f, h] = s.pose().cling(e.crawl0 + (e.crawl - e.crawl0) * this.alpha, e.crawlV || 1, N, Q), K = 1 - Math.exp(-22 * dt); m.view.extra.cf = (m.view.extra.cf ?? 0) + (f - (m.view.extra.cf ?? 0)) * K; m.view.extra.ch = (m.view.extra.ch ?? 0) + (h - (m.view.extra.ch ?? 0)) * K;
      if (g.hold === 0) this.facing.copy(m.root.quaternion); else this.facing.slerp(Q, 1 - Math.exp(-16 * dt)); g.hold = Math.min(1, g.hold + dt / 0.14); const w = g.hold * g.hold * (3 - 2 * g.hold); // no faster round a corner than a body can turn
      q.p.subVectors(N, m.root.position).multiplyScalar(w); m.root.position.add(q.p); this.turned.copy(m.root.quaternion).slerp(this.facing, w); q.q.copy(m.root.quaternion).invert().premultiply(this.turned); m.root.quaternion.copy(this.turned); k.p.set(0, 0.16, 0.4).applyQuaternion(this.turned).add(m.root.position); k.on = on.kind; g.left = 1;
    } else { g.hold = 0; k.on = ''; if (g.left > 0) { g.left = Math.max(0, g.left - dt / 0.26); const w = g.left * g.left * (3 - 2 * g.left); m.root.position.addScaledVector(q.p, w); this.turned.identity().slerp(q.q, w); m.root.quaternion.premultiply(this.turned); } }
  }
  private readonly skins = new WeakMap<Model, Skin>(); private readonly facing = new Quaternion(); private alpha = 1;
  /** Where the blades (first) and the claws (second) are, while they are in somebody's back, and in whose. */
  readonly clinch = [0, 1].map(() => ({ on: '', p: new Vector3() }));
  private readonly grasp = [0, 1].map(() => ({ hold: 0, left: 0, slip: { p: new Vector3(), q: new Quaternion() } })); private readonly turned = new Quaternion();
  private npc(m: Model, n: NpcView, sim: Sim, dt: number): void {
    const v = m.view, a = sim.hero, d = Math.hypot(a.p.x - n.p.x, a.p.z - n.p.z), still = n.anim === 'sit' || n.anim === 'hurt' || n.anim === 'work', want = d < 4.5 && !still ? Math.atan2(a.p.x - n.p.x, a.p.z - n.p.z) : n.yaw, off = angDiff(want, v.yaw);
    v.x = n.p.x; v.y = n.p.y; v.z = n.p.z; v.turnRate = Math.abs(off) > 0.5 || v.speed ? Math.max(-2, Math.min(2, off * 3)) : 0; v.yaw += v.turnRate * dt; if (v.phase === 0 && v.action === '') v.yaw = n.yaw; const act = n.anim === 'idle' ? '' : n.anim; if (act !== v.action) { v.action = act; v.phase = 0; } v.phase += dt;
    if (m.tools) { // the hammer rings on the anvil, and lies on it while she has a guest
      const t0 = ((v.phase - dt) / WORK) % 1, t1 = (v.phase / WORK) % 1; if (act === 'work' && d < 34) for (const b of BLOWS) if (t0 < b && t1 >= b) { m.tools[0].localToWorld(P.set(0, 0.3, -0.05)); this.struck.push(P.clone()); } m.tools[1].visible = act === 'work';
      const hammer = m.tools[0], hand = act === 'work' ? m.root.getObjectByName('sock_hand_r')! : m.root; if (hammer.parent !== hand) { hand.add(hammer); hammer.position.set(0, 0, 0); hammer.rotation.set(0, 0, 0); } if (hand === m.root) { const turn = n.yaw - v.yaw; hammer.position.copy(ON_ANVIL).applyAxisAngle(UP, turn); hammer.rotation.set(0, 0.5 + turn, Math.PI / 2); } // she may turn round, the anvil does not
    }
    v.look = d < 7 ? this.face(a) : null; v.extra.listen = sim.dialogue && d < 4.5 && !n.speaks ? 1 : 0; v.extra.speak = n.speaks ? 1 : 0; v.extra.windX = sim.region.level === 0 ? 0.9 : 0;
  }
  /** Places where a hammer has just hit; the stage turns them into sparks and sound. */
  readonly struck: Vector3[] = [];
  private readonly eyes = { x: 0, y: 0, z: 0 }; private spoken = 0;
  /** Where to look when looking someone in the eye. */
  private face(a: Actor): { x: number; y: number; z: number } { const e = this.eyes; e.x = a.p.x; e.y = a.p.y + a.height * 0.92; e.z = a.p.z; return e; }
  /** The adventurer's side of a conversation: speaks their own lines, nods along to the others. */
  private converse(v: ActorView, a: Hero, sim: Sim, dt: number): void {
    const line = sim.dialogue?.lines[sim.dialogue.i], mine = !!line && line.who === a.def.name.split(' ')[0]; v.extra.listen = line && !mine ? 1 : 0; if (!line || v.mode !== 'ground' || v.speed > 0.3) { this.spoken = 0; return; }
    let near: NpcView | null = null, best = 4.5; for (const n of sim.npcs()) { const d = Math.hypot(n.p.x - a.p.x, n.p.z - a.p.z); if (d < best) { best = d; near = n; } } if (near) v.look = { x: near.p.x, y: near.p.y + (near.anim === 'hurt' || near.anim === 'sit' ? 0.8 : 1.55), z: near.p.z };
    if (mine && near && !v.action) { this.spoken += dt; v.action = 'talk'; v.phase = this.spoken; } else this.spoken = 0;
  }
  /** Thins out whoever the camera is about to enter, and whoever stands between it and the character being played. */
  clearView(sim: Sim, cam: Vector3, dt: number): void {
    const a = sim.actor, b = sim.partner, free = !sim.cine && !sim.dialogue, k = 1 - Math.exp(-dt * 9), dx = a.p.x - cam.x, dy = a.p.y + a.height * 0.8 - cam.y, dz = a.p.z - cam.z, l = Math.hypot(dx, dy, dz) || 1;
    const show = (m: Model | undefined, p: { x: number; y: number; z: number }, h: number, r: number, most: number, aside: boolean): void => {
      if (!m || m.kind === 'warden') return; const close = room(m.kind, m.view, h, cam); let want = most;
      if (aside && free) { const px = p.x - cam.x, py = Math.max(-0.1, Math.min(h, cam.y - p.y)) + p.y - cam.y, pz = p.z - cam.z, t = (px * dx + py * dy + pz * dz) / l, off = Math.hypot(px - (dx / l) * t, pz - (dz / l) * t); if (t > -0.4 && t < l + 0.1 && off < r + 0.55) want = 0; }
      m.wish += (want - m.wish) * k; m.solid.value = Math.min(m.wish, close);
    };
    show(this.models.get(a.uid), a.p, a.height, a.radius, a === sim.hero ? 1 - sim.hero.veil * 0.43 : 1, false); // under the veil the player still sees the ghost of her
    show(this.models.get(b.uid), b.p, b.height, b.radius, 1, !(b instanceof Companion && b.perched)); for (const n of sim.npcs()) show(this.models.get('npc:' + n.id), n.p, 1.8, 0.35, 1, true); for (const f of sim.foes) show(this.models.get(f.uid), f.p, f.height, f.radius, 1, false);
  }
  reset(): void { for (const m of this.models.values()) m.human?.reset(); }
  /** One of every villager and creature, kept out of sight for good: while it exists its shaders and textures stay on the graphics card, and the first one met costs nothing. */
  private readonly stock = new Map<string, Model>();
  /** Puts the stock into the scene, or takes it out again. */
  lineUp(on: boolean, h?: HeroId): void { for (const k of Object.keys(ONE_OF_EACH)) { let m = this.stock.get(k); if (!m && on) { const n = this.lib.make(k, this.q, 1, false); if (!n) continue; m = n; this.stock.set(k, m); } if (on && h) m!.carry(this.lib, h, 'ember'); if (on) this.group.add(m!.root); else m?.root.removeFromParent(); } }
  clear(): void { for (const m of this.models.values()) m.dispose(); this.models.clear(); this.held = ''; this.blobs.count = 0; }
  /** Bram's shield or the Champion's axe as they carry it, for the flight. */
  shield(a: Actor): Object3D | null { return this.models.get(a.uid)?.human?.spare(a.kind === 'champion' ? 'knifeR' : 'off') ?? null; }
  /** World position of a named node of an actor, or null. */
  node(a: Actor, name: string, out: Vector3): Vector3 | null { const o = this.models.get(a.uid)?.bone(name); if (!o) return null; o.updateWorldMatrix(true, false); return out.setFromMatrixPosition(o.matrixWorld); }
  /** Where the edge that does the damage is: its near end and its point. `side` is the hand. False when that hand holds nothing of the kind. */
  edge(a: Actor, side: 'r' | 'l', near: Vector3, tip: Vector3): boolean {
    const m = this.models.get(a.uid); if (!m) return false;
    if (a.kind === 'orc') { const o = side === 'r' ? m.bone('axe') : null; if (!o) return false; o.updateWorldMatrix(true, false); near.set(0, 0, 0.45).applyMatrix4(o.matrixWorld); tip.set(0, 0, 1.08).applyMatrix4(o.matrixWorld); return true; }
    if (a.kind === 'raider') { const o = side === 'r' ? m.bone('blade') : null; if (!o) return false; o.updateWorldMatrix(true, false); near.set(0, 0, 0.2).applyMatrix4(o.matrixWorld); tip.set(0, 0, 0.56).applyMatrix4(o.matrixWorld); return true; }
    if (a.kind === 'stalker' || a.kind === 'warden') { // claws, and the hammer it has for a hand
      const w = a.kind === 'warden', u = m.bone((w ? 'farm_' : 'hand_') + side), v = m.bone((w ? 'hand_' : 'fing2_') + side); if (!u || !v || (w && side === 'l')) return false; v.updateWorldMatrix(true, false); near.setFromMatrixPosition(u.matrixWorld); tip.setFromMatrixPosition(v.matrixWorld); const x = tip.x - near.x, y = tip.y - near.y, z = tip.z - near.z, f = w ? 0.45 : 0.7; tip.x += x * f; tip.y += y * f; tip.z += z * f; const n = w ? 0.45 : 0.1; near.x += x * n; near.y += y * n; near.z += z * n; return true;
    }
    const o = m.bone('sock_hand_' + side)?.children.find((c) => EDGES[c.name.replace(MADE, '')]); if (!o) return false; const [n, l] = EDGES[o.name.replace(MADE, '')]; o.updateWorldMatrix(true, false); near.set(0, n, 0).applyMatrix4(o.matrixWorld); tip.set(0, l, 0).applyMatrix4(o.matrixWorld); return true;
  }
}
void Bone; void BufferGeometry; void Float32BufferAttribute;
