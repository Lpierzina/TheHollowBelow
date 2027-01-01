/**
 * Finds things that stand inside one another: npx tsx tools/check/overlap.ts [--all] [part of a name or region]
 * Every prop, mechanism, door (shut and open), pickup and waylight is tried against its neighbours and, for what moves or is used, against the rock.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Box3, Matrix4, Object3D, Quaternion, Vector3, type Material, type Mesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { matrixOf } from '../../src/render/world/props.ts';
import { DOORS, INTERACTS, PICKUPS, WAYLIGHTS } from '../../src/world/entities.ts';
import { rock } from '../../src/world/sdf.ts';
import type { Placed } from '../../src/world/props.ts';

const A = path.resolve(import.meta.dirname, '../../public/assets'), D = Math.PI / 180;
/** Things that grow, hang or lie about: they may touch what they are on. */
const LOOSE = /moss|vine|root|shroom|crystal|stalac|stalag|rock|pebble|gravel|rubble|debris|bricks|bush|grass|fern|flower|ivy|cobweb|shards|soft_earth|roots|tree|hedge|lichen|puddle|straw|hay|leaf|leaves|column_drip|vein/;
const SKIP = new Set(['leaf', 'moss', 'glow', 'grass', 'foliage', 'shroom_cap', 'shroom_stem']);
interface Shape { tri: Float32Array; box: Box3; grid?: Map<number, number[]>[] }
export interface Thing { name: string; prop: string; region: string; /** Used or moving. */ key: boolean; m: Matrix4; part?: string; p: readonly number[] }
export interface Overlap { a: Thing; b: Thing | null; area: number; at: number[] }

async function shapes(): Promise<Map<string, Shape>> {
  const l = new GLTFLoader(), out = new Map<string, Shape>(); l.setMeshoptDecoder(MeshoptDecoder); (globalThis as { self?: unknown }).self ??= globalThis; const a = new Vector3();
  const take = (o: Object3D, inv: Matrix4): Shape => { const v: number[] = [], box = new Box3(); o.traverse((q) => { const m = q as Mesh; if (!m.isMesh || SKIP.has((m.material as Material).name)) return; const M = new Matrix4().multiplyMatrices(inv, m.matrixWorld), p = m.geometry.attributes.position, ix = m.geometry.index!; for (let i = 0; i < ix.count; i++) { a.fromBufferAttribute(p, ix.getX(i)).applyMatrix4(M); v.push(a.x, a.y, a.z); box.expandByPoint(a); } }); return { tri: Float32Array.from(v), box }; };
  for (const k of ['mine', 'camp', 'village', 'cave', 'ancient', 'machines', 'detail', 'pilgrim']) {
    const b = readFileSync(path.join(A, `props/${k}.glb`)), g = await l.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, ''); g.scene.updateMatrixWorld(true);
    for (const n of g.scene.children) { const inv = n.matrixWorld.clone().invert(); out.set(n.name, take(n, inv)); n.traverse((c) => { if (c !== n && c.name) out.set(n.name + '/' + c.name, take(c, inv)); }); }
  }
  return out;
}
/** Everything that stands somewhere, as the player finds it. */
export function things(): Thing[] {
  const placed = JSON.parse(readFileSync(path.join(A, 'world/placed.json'), 'utf8')) as Placed[], T: Thing[] = placed.map((q) => ({ name: q.id ?? q.prop, prop: q.prop, region: q.region, key: false, m: matrixOf(q), p: q.p }));
  const at = (p: readonly number[], yaw: number, s = 1): Matrix4 => new Matrix4().compose(new Vector3(...(p as [number, number, number])), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw * D), new Vector3(s, s, s));
  for (const i of INTERACTS) if (i.prop) T.push({ name: i.id, prop: i.prop, region: i.region, key: true, m: at(i.p, i.yaw ?? 0), p: i.p });
  for (const d of DOORS) if (d.id !== 'warden_door') { T.push({ name: d.id, prop: d.prop, region: 'door', key: true, m: at(d.p, d.yaw), p: d.p }); if (d.part && d.motion.kind === 'up') T.push({ name: d.id + ' open', prop: d.prop, part: d.part, region: 'door', key: true, m: at([d.p[0], d.p[1] + d.motion.dist, d.p[2]], d.yaw), p: d.p }); }
  for (const p of PICKUPS) if (p.prop) T.push({ name: p.id, prop: p.prop, region: p.region, key: true, m: at(p.p, p.p[0] * 3.7 / D), p: p.p }); for (const l of WAYLIGHTS) T.push({ name: l.id, prop: 'waylight', region: l.region, key: true, m: at(l.p, l.yaw), p: l.p });
  return T;
}
const CELL = 0.12;
/** The triangles of a shape sorted by where they lie across each of three directions, so a line only meets the few in its way. */
function sorted(s: Shape): Map<number, number[]>[] {
  const g = s.grid; if (g) return g; const out: Map<number, number[]>[] = [new Map(), new Map(), new Map()], t = s.tri;
  for (let i = 0; i < t.length; i += 9) for (let d = 0; d < 3; d++) { const u = (d + 1) % 3, w = (d + 2) % 3, lo = (k: number): number => Math.floor(Math.min(t[i + k], t[i + 3 + k], t[i + 6 + k]) / CELL), hi = (k: number): number => Math.floor(Math.max(t[i + k], t[i + 3 + k], t[i + 6 + k]) / CELL); for (let a = lo(u); a <= hi(u); a++) for (let b = lo(w); b <= hi(w); b++) { const k = a * 4096 + b, l = out[d].get(k); if (l) l.push(i); else out[d].set(k, [i]); } }
  return (s.grid = out);
}
/** Is a point inside a closed surface? Counted along three lines, each crossing weighed by the side it is seen from; two of three decide. */
function inside(s: Shape, p: readonly [number, number, number]): boolean {
  const g = sorted(s), t = s.tri; let yes = 0; for (let d = 0; d < 3 && yes < 2 && yes + 3 - d >= 2; d++) {
    const u = (d + 1) % 3, w = (d + 2) % 3, pu = p[u], pw = p[w]; let n = 0; for (const i of g[d].get(Math.floor(pu / CELL) * 4096 + Math.floor(pw / CELL)) ?? []) {
      const au = t[i + u] - pu, aw = t[i + w] - pw, bu = t[i + 3 + u] - pu, bw = t[i + 3 + w] - pw, cu = t[i + 6 + u] - pu, cw = t[i + 6 + w] - pw, x = bu * cw - bw * cu, y = cu * aw - cw * au, z = au * bw - aw * bu; if ((x < 0 || y < 0 || z < 0) && (x > 0 || y > 0 || z > 0)) continue; const det = x + y + z; if (Math.abs(det) < 1e-12) continue;
      if ((x * t[i + d] + y * t[i + 3 + d] + z * t[i + 6 + d]) / det > p[d]) n += det > 0 ? 1 : -1;
    }
    if (n > 0) yes++;
  }
  return yes >= 2;
}
export async function overlaps(like = ''): Promise<Overlap[]> {
  const S = await shapes(), T = things().map((t) => ({ ...t, s: S.get(t.part ? t.prop + '/' + t.part : t.prop)! })).filter((t) => t.s?.tri.length), W = T.map((t) => t.s.box.clone().applyMatrix4(t.m)), out: Overlap[] = [], v = new Vector3(), a = new Vector3(), e = new Vector3(), f = new Vector3(), hit = new Box3(); let seed = 11; const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  /** Area of `i` that lies within `j`. */
  const within = (i: number, j: number | null): { area: number; at: Vector3 } => {
    const A = T[i], tri = A.s.tri, M = A.m, c = new Vector3(); let area = 0; const B = j === null ? null : T[j], inv = B?.m.clone().invert(); if (B) hit.copy(W[i]).intersect(W[j!]);
    for (let k = 0; k < tri.length; k += 9) {
      a.set(tri[k], tri[k + 1], tri[k + 2]).applyMatrix4(M); e.set(tri[k + 3], tri[k + 4], tri[k + 5]).applyMatrix4(M).sub(a); f.set(tri[k + 6], tri[k + 7], tri[k + 8]).applyMatrix4(M).sub(a); if (B) { v.set(Math.min(a.x, a.x + e.x, a.x + f.x), Math.min(a.y, a.y + e.y, a.y + f.y), Math.min(a.z, a.z + e.z, a.z + f.z)); if (v.x > hit.max.x || v.y > hit.max.y || v.z > hit.max.z) continue; v.set(Math.max(a.x, a.x + e.x, a.x + f.x), Math.max(a.y, a.y + e.y, a.y + f.y), Math.max(a.z, a.z + e.z, a.z + f.z)); if (v.x < hit.min.x || v.y < hit.min.y || v.z < hit.min.z) continue; }
      const ar = v.crossVectors(e, f).length() / 2, want = ar / 0.012, n = Math.floor(want) + (rnd() < want % 1 ? 1 : 0), each = 0.012; for (let q = 0; q < n; q++) {
        let u = rnd(), w = rnd(); if (u + w > 1) { u = 1 - u; w = 1 - w; } v.copy(a).addScaledVector(e, u).addScaledVector(f, w); if (B) { if (!hit.containsPoint(v)) continue; const x = v.x, y = v.y, z = v.z; v.applyMatrix4(inv!); if (inside(B.s, [v.x, v.y, v.z])) { area += each; c.x += x * each; c.y += y * each; c.z += z * each; } }
        else if (rock(v.x, v.y, v.z) > 0.05) { area += each; c.addScaledVector(v, each); } }
    }
    return { area, at: c.divideScalar(area || 1) };
  };
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) {
    const A = T[i], B = T[j]; if (LOOSE.test(A.prop) || LOOSE.test(B.prop) || A.region === 'none' || B.region === 'none' || !W[i].intersectsBox(W[j]) || (A.name === B.name.replace(' open', '') && B.name.endsWith(' open')) || (like && ![A.name, A.prop, A.region, B.name, B.prop, B.region].some((x) => x.includes(like)))) continue;
    const p = within(i, j), q = within(j, i); if (p.area + q.area > 0.03) out.push({ a: A, b: B, area: p.area + q.area, at: (p.area > q.area ? p.at : q.at).toArray().map((x) => +x.toFixed(2)) });
  }
  T.forEach((t, i) => { if (!t.key || (like && ![t.name, t.prop, t.region].some((x) => x.includes(like)))) return; const p = within(i, null); if (p.area > 0.03) out.push({ a: t, b: null, area: p.area, at: p.at.toArray().map((x) => +x.toFixed(2)) }); });
  return out.sort((x, y) => y.area - x.area);
}
if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const like = process.argv.slice(2).find((x) => !x.startsWith('--')) ?? '', all = process.argv.includes('--all'), r = await overlaps(like), P = (p: readonly number[]): string => p.map((x) => x.toFixed(1)).join(' ');
  for (const o of r) if (all || o.a.key || o.b?.key || o.area > 0.15) console.log(`${o.area.toFixed(2).padStart(6)} m2  ${(o.a.key ? '*' : ' ') + o.a.name} (${o.a.prop}) at ${P(o.a.p)}  in  ${o.b ? `${(o.b.key ? '*' : ' ') + o.b.name} (${o.b.prop}) at ${P(o.b.p)}` : 'ROCK'}   around ${P(o.at)}  [${o.a.region}]`);
  console.log(`${r.length} overlaps`);
}
