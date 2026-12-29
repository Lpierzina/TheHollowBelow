import { Box3, BufferAttribute, BufferGeometry, Euler, Group, Matrix3, Matrix4, Mesh, Quaternion, Vector3, type Material, type Object3D } from 'three';
import type { RegionId } from '../../world/layout.ts';
import { CLIMBS } from '../../world/entities.ts';
import type { Placed } from '../../world/props.ts';
import type { MaterialLibrary } from '../materials.ts';
import { touches, type RegionSet } from './terrain.ts';

export interface PropPart { mat: string; geo: BufferGeometry; m: Matrix4 }
/** Props by name, as flat lists of primitives for merging, or as cloneable node trees for moving things. */
export class PropKit {
  private readonly nodes = new Map<string, Object3D>(); private readonly parts = new Map<string, PropPart[]>(); private readonly lib: MaterialLibrary;
  constructor(scenes: Object3D[], lib: MaterialLibrary) {
    this.lib = lib; for (const s of scenes) for (const n of [...s.children]) { n.removeFromParent(); n.updateMatrixWorld(true); this.nodes.set(n.name, n); }
  }
  /** Swaps a prop's shape for one made at start-up. */
  replace(name: string, parts: PropPart[]): void { this.parts.set(name, parts); }
  has(name: string): boolean { return this.nodes.has(name); }
  names(): string[] { return [...this.nodes.keys()]; }
  list(name: string): PropPart[] {
    let l = this.parts.get(name); if (l) return l; l = []; const n = this.nodes.get(name);
    if (n) { const inv = new Matrix4().copy(n.matrixWorld).invert(); n.traverse((o) => { const m = o as Mesh; if (m.isMesh) l!.push({ mat: (m.material as Material).name, geo: m.geometry, m: new Matrix4().multiplyMatrices(inv, m.matrixWorld) }); }); }
    this.parts.set(name, l); return l;
  }
  /** Independent instance whose named children can be animated. */
  spawn(name: string, variant = '', opt: Parameters<MaterialLibrary['get']>[2] = {}): Object3D {
    const src = this.nodes.get(name); if (!src) { console.warn('missing prop', name); return new Group(); }
    const c = src.clone(true); c.position.set(0, 0, 0); c.quaternion.identity(); c.scale.set(1, 1, 1);
    c.traverse((o) => { const m = o as Mesh; if (m.isMesh) { m.material = this.lib.get((m.material as Material).name, variant, opt); m.castShadow = m.receiveShadow = true; } }); return c;
  }
}

const V = new Vector3(), N = new Vector3(), N3 = new Matrix3(), M = new Matrix4();
export const matrixOf = (q: Placed, out = new Matrix4()): Matrix4 => out.compose(new Vector3(...q.p), new Quaternion().setFromEuler(new Euler(q.r[0], q.r[1], q.r[2], 'YXZ')), new Vector3(...q.s));

/** Bakes many placed primitives of one material into a single mesh. */
export function merge(items: { part: PropPart; m: Matrix4 }[], origin: Vector3): BufferGeometry {
  let nv = 0, ni = 0; for (const { part } of items) { nv += part.geo.attributes.position.count; ni += part.geo.index!.count; }
  const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), uv = new Float32Array(nv * 2), col = new Uint8Array(nv * 4), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, t = 0;
  for (const { part, m } of items) {
    const g = part.geo, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color, ix = g.index!; M.multiplyMatrices(m, part.m); N3.getNormalMatrix(M); const flip = M.determinant() < 0;
    for (let i = 0; i < p.count; i++) {
      V.fromBufferAttribute(p, i); const h = V.y; V.applyMatrix4(M).sub(origin); N.fromBufferAttribute(n, i).applyMatrix3(N3).normalize(); const o = v + i;
      pos[o * 3] = V.x; pos[o * 3 + 1] = V.y; pos[o * 3 + 2] = V.z; nor[o * 4] = N.x * 127; nor[o * 4 + 1] = N.y * 127; nor[o * 4 + 2] = N.z * 127;
      if (u) { uv[o * 2] = u.getX(i); uv[o * 2 + 1] = u.getY(i); }
      col[o * 4] = c ? Math.min(255, c.getX(i) * 255) : 255; col[o * 4 + 1] = c ? Math.min(255, c.getY(i) * 255) : 255; col[o * 4 + 2] = c ? Math.min(255, c.getZ(i) * 255) : 255; col[o * 4 + 3] = Math.min(255, Math.max(0, h * 32)); // wind weight
    }
    for (let i = 0; i < ix.count; i += 3) { idx[t + i] = v + ix.getX(i); idx[t + i + 1] = v + ix.getX(i + (flip ? 2 : 1)); idx[t + i + 2] = v + ix.getX(i + (flip ? 1 : 2)); }
    v += p.count; t += ix.count;
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 4, true)); g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setAttribute('color', new BufferAttribute(col, 4, true)); g.setIndex(new BufferAttribute(idx, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}

/** Props that only matter up close; hidden beyond the detail distance. */
const SMALL = new Set(['pebbles', 'fern_cave', 'fern', 'glow_moss', 'bones_small', 'bucket', 'pickaxe', 'shovel', 'rope_coil', 'miner_helmet', 'lantern_broken', 'bandage_box', 'journal', 'stool', 'cookpot', 'backpack', 'bedroll', 'grass_tuft', 'shroom_a', 'candles', 'scatter_papers', 'bottle_crate', 'offerings', 'urn_shards', 'nest', 'drop_rope', 'drop_rod']);
const CELL = 22;
/** Placed props that move or glow on their own. */
const LIVE = new Set(['wheel', 'gears', 'cw', 'machine', 'warden_gate', 'overhead', 'seal', 'ring']);
/** Merges all static dressing per region, cell and material. Returns the props that carry an id or a flag for individual handling. */
export function buildProps(placed: Placed[], kit: PropKit, lib: MaterialLibrary, out: RegionSet[]): { group: Group; special: Placed[] } {
  const group = new Group(); group.name = 'props'; const special: Placed[] = [], bins = new Map<string, { region: RegionId; mat: string; small: boolean; items: { part: PropPart; m: Matrix4 }[] }>();
  for (const q of placed) {
    if (q.on || q.off || (q.id && LIVE.has(q.id))) { special.push(q); continue; }
    const small = SMALL.has(q.prop), m = matrixOf(q), cell = q.region === 'stonehaven' || q.region === 'chasm' ? CELL * 1.4 : CELL;
    for (const part of kit.list(q.prop)) {
      const k = `${q.region}|${part.mat}|${small ? 1 : 0}|${Math.floor(q.p[0] / cell)}|${Math.floor(q.p[2] / cell)}`; let b = bins.get(k); if (!b) { b = { region: q.region as RegionId, mat: part.mat, small, items: [] }; bins.set(k, b); } b.items.push({ part, m });
    }
  }
  for (const b of bins.values()) {
    const g = merge(b.items, new Vector3()), mesh = new Mesh(g, lib.get(b.mat)); mesh.matrixAutoUpdate = false; mesh.castShadow = b.mat !== 'glow' && !b.small; mesh.receiveShadow = true; mesh.name = `${b.region}:${b.mat}`; group.add(mesh);
    const box = g.boundingBox ?? new Box3(), rs = touches(box.min.toArray(), box.max.toArray(), -0.5); rs.add(b.region); out.push({ mesh, regions: rs, near: b.small, box });
  }
  return { group, special };
}
/** Climbable faces, for the panther's night eyes. */
export const climbBoxes = (): { p: Vector3; n: Vector3; w: number; h: number }[] => CLIMBS.map((c) => ({ p: new Vector3(c.p[0] + c.n[0] * c.out, c.p[1], c.p[2] + c.n[1] * c.out), n: new Vector3(c.n[0], 0, c.n[1]), w: c.hw, h: c.top - c.p[1] }));
