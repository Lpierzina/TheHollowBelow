/**
 * What cloth lies on: the shape of a character as distances from its bones, read off the mesh it wears.
 *
 * Every torso and leg bone gets a table of radii around its axis (direction x height). Only what is under the cloth in the modelled pose counts,
 * so a pack worn over a cape does not push the cape away, and pouches, skirts and boots under it do.
 */
import { Matrix4, Vector3, type BufferAttribute, type Object3D, type SkinnedMesh } from 'three';

const NA = 24, DT = 0.03, SPREAD = 0.085, AXES: [string, string][] = [['hips', 'spine1'], ['spine1', 'spine2'], ['spine2', 'chest'], ['chest', 'neck'], ['thigh_l', 'calf_l'], ['calf_l', 'foot_l'], ['thigh_r', 'calf_r'], ['calf_r', 'foot_r']];

/** Radii around one bone, in the bone's own frame (metres at scale 1). */
export interface BodyPart { bone: string; ax: number; ay: number; az: number; ux: number; uy: number; uz: number; vx: number; vy: number; vz: number; t0: number; nt: number; r: Float32Array; max: number }
/** A point of the cloth itself, as its bones carry it: weight, how far along the bone, then sideways by `off` (modelled pose, metres). */
export interface Patch { at: Vector3; by: { bone: string; w: number; t: number; off: Vector3 }[] }
/** All parts, points all over the garment, and where the cloth chains start out: bind-pose position of every bone. */
export interface Body { parts: BodyPart[]; patches: Patch[]; /** Points of what is worn over the cloth, such as a pack: x, y, z in the modelled pose. */ worn: number[]; inverse: Map<string, Matrix4> }

const cache = new WeakMap<object, Map<string, Body>>();

/** `kind`: the cloth this is for, by the prefix of its bones. */
export function bodyUnder(root: Object3D, kind: string): Body | null {
  let mesh: SkinnedMesh | null = null; root.traverse((o) => { const m = o as SkinnedMesh; if (m.isSkinnedMesh && m.geometry.index && (!mesh || m.geometry.attributes.position.count > mesh.geometry.attributes.position.count)) mesh = m; }); if (!mesh) return null;
  const g = (mesh as SkinnedMesh).geometry; let k = cache.get(g); if (!k) { k = new Map(); cache.set(g, k); } let b = k.get(kind); if (!b) { b = measure(mesh, kind); k.set(kind, b); } return b;
}

function measure(mesh: SkinnedMesh, kind: string): Body {
  const { bones, boneInverses } = mesh.skeleton, g = mesh.geometry.attributes, P = g.position as BufferAttribute, I = g.skinIndex as BufferAttribute, W = g.skinWeight as BufferAttribute, n = P.count, T = mesh.geometry.index!, tris = T.count / 3;
  const inverse = new Map(bones.map((b, i) => [b.name, boneInverses[i]])), v = new Vector3(), id = new Map(bones.map((b, i) => [b.name, i])), cloth = bones.map((b) => /^(cloak|coat)_/.test(b.name)), mine = bones.map((b) => b.name.startsWith(kind));
  const pos = new Float32Array(n * 3), dom = new Int16Array(n), isCloth = new Uint8Array(n), isMine = new Uint8Array(n);
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(mesh.bindMatrix).toArray(pos, i * 3); let best = 0, c = 0, m = 0; for (let q = 0; q < 4; q++) { const w = W.getComponent(i, q), b = I.getComponent(i, q); if (w > best) { best = w; dom[i] = b; } if (cloth[b]) c += w; if (mine[b]) m += w; } isCloth[i] = c > 0.04 ? 1 : 0; isMine[i] = m > 0.5 ? 1 : 0; }

  // how far out the cloth itself hangs, seen from the upright axis through the hips
  const at = (name: string, o = new Vector3()): Vector3 => o.setFromMatrixPosition(new Matrix4().copy(inverse.get(name)!).invert()), hip = at('hips'), SA = 48, SY = 0.03, H = 80, far = new Float32Array(SA * H).fill(1e9);
  const cell = (x: number, y: number, z: number): number => Math.min(H - 1, Math.max(0, Math.floor(y / SY))) * SA + (Math.floor((Math.atan2(x - hip.x, z - hip.z) / (2 * Math.PI) + 1) * SA) % SA), s = [0, 0, 0];
  const samples = (keep: (i: number) => boolean, f: (x: number, y: number, z: number, i: number) => void): void => {
    for (let t = 0; t < tris; t++) { const a = T.getX(t * 3), b = T.getX(t * 3 + 1), c = T.getX(t * 3 + 2); if (!keep(a) || !keep(b) || !keep(c)) continue; for (const [p, q, r] of MIX) { for (let e = 0; e < 3; e++) s[e] = pos[a * 3 + e] * p + pos[b * 3 + e] * q + pos[c * 3 + e] * r; f(s[0], s[1], s[2], p >= q && p >= r ? a : q >= r ? b : c); } }
  };
  samples((i) => isMine[i] === 1, (x, y, z) => { const c = cell(x, y, z), r = Math.hypot(x - hip.x, z - hip.z); if (r < far[c]) far[c] = r; });

  const parts: (BodyPart & { hit: Float32Array })[] = [], of = new Int8Array(bones.length).fill(-1), a = new Vector3(), u = new Vector3(), w = new Vector3();
  for (const [name, child] of AXES) {
    const i = id.get(name); if (i === undefined || !id.has(child)) continue; const inv = boneInverses[i]; at(child, a).applyMatrix4(inv); const len = a.length(); a.normalize(); u.set(0, 0, 1).transformDirection(inv); u.addScaledVector(a, -u.dot(a)).normalize(); w.crossVectors(a, u);
    const t0 = name === 'hips' ? -0.18 : -0.05, nt = Math.ceil((len + 0.05 - t0) / DT) + 1; of[i] = parts.length; parts.push({ bone: name, ax: a.x, ay: a.y, az: a.z, ux: u.x, uy: u.y, uz: u.z, vx: w.x, vy: w.y, vz: w.z, t0, nt, r: new Float32Array(NA * nt), hit: new Float32Array(NA * nt), max: 0 });
  }
  const worn: number[] = [], trunk = /^(chest|spine\d)$/;
  samples((i) => !isCloth[i] && of[dom[i]] >= 0, (x, y, z, i) => {
    const r0 = Math.hypot(x - hip.x, z - hip.z), lim = far[cell(x, y, z)]; if (lim < 1e8 && r0 > lim + 0.012) { if (r0 > lim + 0.03 && trunk.test(bones[dom[i]].name)) worn.push(x, y, z); return; } if (lim > 1e8 && r0 > 0.3) return; // worn over the cloth, or hanging off to the side
    const p = parts[of[dom[i]]]; v.set(x, y, z).applyMatrix4(boneInverses[dom[i]]); const t = v.x * p.ax + v.y * p.ay + v.z * p.az, q = Math.round((t - p.t0) / DT); if (q < 0 || q >= p.nt) return;
    const px = v.x * p.ux + v.y * p.uy + v.z * p.uz, py = v.x * p.vx + v.y * p.vy + v.z * p.vz, d = Math.hypot(px, py), c = (Math.round((Math.atan2(py, px) / (2 * Math.PI)) * NA) + NA) % NA; if (d > p.hit[q * NA + c]) p.hit[q * NA + c] = d;
  });
  for (const p of parts) {
    for (let q = 0; q < p.nt; q++) for (let c = 0; c < NA; c++) { // gaps take the nearest direction that has something, then every cell the largest of its neighbours
      let m = 0; for (let d = 0; d <= 4 && !m; d++) m = Math.max(p.hit[q * NA + ((c + d) % NA)], p.hit[q * NA + ((c + NA - d) % NA)]); p.r[q * NA + c] = m;
    }
    p.hit.set(p.r); for (let q = 0; q < p.nt; q++) for (let c = 0; c < NA; c++) { let m = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const y = q + i; if (y >= 0 && y < p.nt) m = Math.max(m, p.hit[y * NA + ((c + j + NA) % NA)]); } p.r[q * NA + c] = m; if (m > p.max) p.max = m; }
  }
  // points all over the garment, a hand's breadth apart, those farthest from the strands first so that hems and side edges are in
  const axis = bones.map((b, i) => {
    if (!mine[i]) return null; const m = new Matrix4().copy(boneInverses[i]).invert(), a0 = new Vector3().setFromMatrixPosition(m), next = bones.find((q) => q.parent === b && mine[bones.indexOf(q)]), dir = next ? at(next.name).sub(a0) : new Vector3(0, b.position.length(), 0).applyMatrix4(m).sub(a0), l = dir.length() || 1; return { a0, dir: dir.divideScalar(l), l };
  });
  const cut = (i: number, b: number, o: Vector3): number => { const x = axis[b]!; o.fromArray(pos, i * 3).sub(x.a0); const t = Math.min(x.l, Math.max(0, o.dot(x.dir))); o.addScaledVector(x.dir, -t); return t / x.l; };
  const list: [number, number][] = []; for (let i = 0; i < n; i++) if (isMine[i] && mine[dom[i]]) { cut(i, dom[i], v); list.push([i, v.length()]); } list.sort((x, y) => y[1] - x[1]);
  const patches: Patch[] = []; for (const [i] of list) {
    v.fromArray(pos, i * 3); let near = false; for (const q of patches) if (q.at.distanceToSquared(v) < SPREAD * SPREAD) { near = true; break; } if (near) continue;
    const q: Patch = { at: v.clone(), by: [] }; let sum = 0; for (let k = 0; k < 4; k++) { const b = I.getComponent(i, k), wt = W.getComponent(i, k); if (wt > 0.05 && mine[b]) { const off = new Vector3(), t = cut(i, b, off); q.by.push({ bone: bones[b].name, w: wt, t, off }); sum += wt; } } for (const x of q.by) x.w /= sum; patches.push(q);
  }
  return { parts, patches, worn, inverse };
}
const MIX = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [0.34, 0.33, 0.33]];

/** Radius of a part in the direction (px, py) at height t, between the cells of its table. */
export function radius(p: BodyPart, px: number, py: number, t: number): number {
  const a = (Math.atan2(py, px) / (2 * Math.PI)) * NA + NA, y = Math.max(0, Math.min(p.nt - 1.001, (t - p.t0) / DT)), a0 = Math.floor(a), y0 = Math.floor(y), fa = a - a0, fy = y - y0, i = a0 % NA, j = (a0 + 1) % NA, r = p.r, k = y0 * NA;
  return (r[k + i] * (1 - fa) + r[k + j] * fa) * (1 - fy) + (r[k + NA + i] * (1 - fa) + r[k + NA + j] * fa) * fy;
}
/** Height of the top of a part's table. */
export const top = (p: BodyPart): number => p.t0 + (p.nt - 1) * DT;
