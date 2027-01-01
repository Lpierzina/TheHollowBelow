import { Color, DirectionalLight, Group, InstancedMesh, Matrix4, Mesh, Object3D, PerspectiveCamera, PointLight, Scene, Vector3 } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { regionAt, type RegionId } from '../../world/layout.ts';
import { decodeLight, sampleLight, SUN_DIR, type LightVolume } from '../../world/light.ts';
import type { Placed } from '../../world/props.ts';
import type { TerrainChunk } from '../../world/terrain.ts';
import { buffer, hbz } from '../files.ts';
import { initVolumes, U } from '../lit.ts';
import { MaterialLibrary } from '../materials.ts';
import type { Quality } from '../quality.ts';
import { TextureBank } from '../textures.ts';
import { buildProps, matrixOf, PropKit } from './props.ts';
import { makeCity, makeGrass, makeMountains, makeSky } from './sky.ts';
import { CREEPERS, greenery } from './foliage.ts';
import { buildScree } from './scree.ts';
import { buildTerrain, terrainMaterial, TERRAIN_SETS, type RegionSet } from './terrain.ts';
import { WaterWorld } from './water.ts';
import { decodeFalls } from '../../world/falls.ts';

/** Which regions can be seen from where. Everything else is hidden, since rock separates them. */
const SEES: Record<RegionId, RegionId[]> = {
  stonehaven: ['stonehaven', 'entrance'], entrance: ['entrance', 'stonehaven', 'upper_works'], upper_works: ['upper_works', 'entrance', 'collapsed', 'lift', 'camp'], collapsed: ['collapsed', 'upper_works', 'camp'],
  camp: ['camp', 'collapsed', 'grotto', 'upper_works'], grotto: ['grotto', 'camp', 'den', 'waterworks'], den: ['den', 'grotto'], waterworks: ['waterworks', 'grotto', 'lift'], lift: ['lift', 'waterworks', 'upper_works', 'chasm'],
  chasm: ['chasm', 'lift', 'workshop', 'warden'], workshop: ['workshop', 'chasm'], warden: ['warden', 'chasm', 'seal', 'workshop'], seal: ['seal', 'warden'],
};
export const gltf = (() => { const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); return l; })();
export const glb = async (path: string): Promise<GLTF> => gltf.parseAsync(await buffer(path), '');
export const KITS = ['mine', 'camp', 'village', 'cave', 'ancient', 'machines', 'detail', 'pilgrim'];

/** Everything that never changes: rock, dressing, water, sky, sun, and the rules for what is worth drawing. */
export class WorldView {
  readonly scene = new Scene(); readonly sets: RegionSet[] = []; bank!: TextureBank; lib!: MaterialLibrary; kit!: PropKit; light!: LightVolume; water!: WaterWorld; special: Placed[] = [];
  /** Lantern position: underground only rock and props around it are worth drawing into its shadow map. */
  readonly lamp = new Vector3();
  readonly sun = new DirectionalLight(0xffb878, 11); readonly outdoors = new Group(); readonly city = new Group(); private grass: Group | null = null; private seen = ''; private visible = new Set<RegionId>(); private chunks: TerrainChunk[] = [];
  private readonly tmp = [0, 0, 0, 0]; exposure = 1; private q: Quality; sunny = true;
  constructor(q: Quality) { this.q = q; this.scene.background = null; this.scene.matrixWorldAutoUpdate = true; }
  async load(chunks: TerrainChunk[], placed: Placed[], step: (label: string, f: number) => void): Promise<void> {
    const q = this.q, s = this.scene; this.chunks = chunks; this.bank = new TextureBank(q.texSize, q.aniso); this.lib = new MaterialLibrary(this.bank);
    step('Lighting the lamps', 0.1); this.light = decodeLight(await hbz('world/light.hbz')); initVolumes(this.light);
    step('Carving the stone', 0.25); const [arr, ...kits] = await Promise.all([this.bank.array(TERRAIN_SETS, q.groundSize), ...KITS.map((k) => glb(`props/${k}.glb`))]);
    this.kit = new PropKit(kits.map((k) => k.scene), this.lib); for (const [n, l] of Object.entries(greenery())) if (this.kit.has(n)) this.kit.replace(n, l); for (const [n, l] of Object.entries(CREEPERS)) if (this.kit.has(n)) this.kit.replace(n, [...this.kit.list(n).filter((p) => p.mat !== 'bark'), ...l]); U.uDetail.value = this.bank.get('detail_nrm', false); s.add(buildTerrain(chunks, terrainMaterial(arr, false, q.richTerrain), terrainMaterial(arr, true, q.richTerrain), this.sets));
    step('Shoring the tunnels', 0.55); await tick(); const p = buildProps(placed, this.kit, this.lib, this.sets); s.add(p.group, buildScree(chunks, this.lib, this.sets, q.scree)); this.special = p.special;
    step('Filling the channels', 0.75); const falls = decodeFalls(await hbz('world/falls.hbz')); this.water = new WaterWorld(this.sets, falls, this.bank.get('waterfall', false), q.falls); s.add(this.water.group);
    this.outdoors.add(makeSky(), makeMountains()); s.add(this.outdoors); this.city.add(makeCity(this.lib)); s.add(this.city); this.setGrass(q.grass);
    const sun = this.sun; sun.castShadow = q.sun > 0; sun.shadow.mapSize.set(q.sun, q.sun); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; const c = sun.shadow.camera; c.left = c.bottom = -34; c.right = c.top = 34; c.near = 1; c.far = 150; sun.shadow.radius = 2.4; s.add(sun, sun.target);
    step('Hanging the lanterns', 0.85); await this.bank.ready();
  }
  setGrass(n: number): void { if (this.grass) { this.grass.removeFromParent(); for (const m of this.grass.children as InstancedMesh[]) { m.geometry.dispose(); m.dispose(); } this.grass = null; } if (n > 0) { this.grass = makeGrass(this.chunks, n, this.lib); this.scene.add(this.grass); } }
  setQuality(q: Quality): void { this.q = q; this.sun.castShadow = q.sun > 0; this.sun.shadow.mapSize.set(q.sun || 512, q.sun || 512); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.setGrass(q.grass); }
  /** Matrix of a special prop, for the dynamic layer. */
  matrix(q: Placed): Matrix4 { return matrixOf(q); }
  isVisible(r: RegionId): boolean { return this.visible.has(r); }
  /** Chooses what to draw from the camera and the followed character, and settles exposure for the local light level. */
  update(cam: PerspectiveCamera, focus: Vector3, dt: number, cut = false): void {
    const p = cam.position, a = regionAt(p.x, p.y, p.z).id, b = regionAt(focus.x, focus.y + 0.6, focus.z).id, key = a + b;
    if (key !== this.seen) { this.seen = key; this.visible = new Set([...SEES[a], ...SEES[b]]); const out = this.visible.has('stonehaven'); this.outdoors.visible = out; this.city.visible = this.visible.has('chasm'); if (this.grass) this.grass.visible = out; this.sunny = out; }
    const d2 = this.q.detail * this.q.detail, out = this.outdoors.visible; for (const s of this.sets) { let v = false; for (const r of s.regions) if (this.visible.has(r)) { v = true; break; } if (v && s.near) v = s.box.distanceToPoint(p) ** 2 < d2; s.mesh.visible = v; if (v) { s.cast ??= s.mesh.castShadow; s.mesh.castShadow = s.cast && (out || s.box.distanceToPoint(this.lamp) < 7.5); } }
    // shadow window follows the player, snapped to texels so edges do not crawl
    const S = this.sun, k = 68 / Math.max(1, S.shadow.mapSize.x), f = focus; S.target.position.set(Math.round(f.x / k) * k, f.y, Math.round((f.z - (f.z > 20 ? 6 : 0)) / k) * k); S.position.copy(S.target.position).add(new Vector3(...SUN_DIR).normalize().multiplyScalar(80)); S.shadow.autoUpdate = this.sunny && this.q.sun > 0;
    // eye adaptation from the baked volume: cheap, stable, and never needs a read-back
    const T = this.tmp; let l = 0; const fw = new Vector3(0, 0, -1).applyQuaternion(cam.quaternion); for (const [t, w] of [[0.5, 0.3], [4, 0.4], [11, 0.3]]) { sampleLight(this.light, p.x + fw.x * t, p.y + fw.y * t, p.z + fw.z * t, T); l += w * (T[0] * 0.3 + T[1] * 0.55 + T[2] * 0.15 + T[3] * 0.9); }
    const want = Math.min(3, Math.max(0.5, a === 'stonehaven' ? 1.12 / (l + 0.12) ** 0.5 : 1.04 / (l + 0.12) ** 0.6)); this.exposure = cut ? want : this.exposure + (want - this.exposure) * (1 - Math.exp(-dt * 1.4));
    U.uPlayer.value.copy(focus);
  }
  /** Baked light level at a point, 0..n, for UI and AI-free effects. */
  brightness(p: { x: number; y: number; z: number }): number { sampleLight(this.light, p.x, p.y, p.z, this.tmp); return this.tmp[0] * 0.3 + this.tmp[1] * 0.55 + this.tmp[2] * 0.15 + this.tmp[3]; }
}
const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
export { Color, Mesh, Object3D, PointLight };
