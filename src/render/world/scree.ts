import { BufferAttribute, Color, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Quaternion, Vector3, Box3 } from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noise3, rng } from '../../world/noise.ts';
import type { TerrainChunk } from '../../world/terrain.ts';
import type { MaterialLibrary } from '../materials.ts';
import { touches, type RegionSet } from './terrain.ts';

/** Loose stones where walls meet floors and here and there in the open. Small enough to walk over, so they stay out of the simulation. */
export function buildScree(chunks: TerrainChunk[], lib: MaterialLibrary, out: RegionSet[], perM2: number): Group {
  const g = new Group(); g.name = 'scree'; if (perM2 <= 0) return g;
  const shapes = [3, 8, 14].map((seed) => { const s = mergeVertices(new IcosahedronGeometry(1, 1).deleteAttribute('uv').deleteAttribute('normal'), 1e-3), p = s.attributes.position as BufferAttribute, uv = new Float32Array(p.count * 2), col = new Float32Array(p.count * 4).fill(1); for (let i = 0; i < p.count; i++) { const v = new Vector3().fromBufferAttribute(p, i), k = 0.78 + 0.5 * noise3(v.x * 1.3 + seed, v.y * 1.3, v.z * 1.3); v.multiplyScalar(k); v.y = Math.max(-0.45, v.y); uv[i * 2] = v.x * 0.1 + v.y * 0.05 + seed * 0.13; uv[i * 2 + 1] = v.z * 0.1 - v.y * 0.05 + seed * 0.29; const q = 0.6 + 0.4 * Math.min(1, Math.max(0, v.y + 0.45)); col.set([q, q, q, 0], i * 4); p.setXYZ(i, v.x, v.y * 0.8, v.z); } s.setAttribute('uv', new BufferAttribute(uv, 2)); s.setAttribute('color', new BufferAttribute(col, 4)); s.computeVertexNormals(); return s; });
  const M = new Matrix4(), Q = new Quaternion(), Q2 = new Quaternion(), T = new Vector3(), S = new Vector3(), n = new Vector3(), UP = new Vector3(0, 1, 0), c0 = new Color(); let ci = 0;
  for (const c of chunks) {
    if (c.far) continue; ci++; const mine = c.surface ? 0 : c.max[1] > -13 && c.min[0] > -36 && c.min[2] > -72 && c.max[2] < 24 ? 1 : c.min[2] > -130 && c.max[2] < -40 && c.min[1] > -52 ? 0.7 : 0; /* the first two levels, where the walls have shed most */ const r = rng(7000 + ci * 13), P = c.positions, spots: number[] = [], box = new Box3();
    for (let i = 0; i < c.indices.length; i += 3) { const [a, b, d] = [c.indices[i], c.indices[i + 1], c.indices[i + 2]], ny = c.normals[a * 4 + 1] / 127; if (ny < 0.82) continue; const grass = c.surface ? (c.weights[a * 4 + 2] + c.weights[a * 4 + 3]) / 255 : 0; if (grass > 0.5) continue;
      const ux = P[b * 3] - P[a * 3], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[d * 3] - P[a * 3], vz = P[d * 3 + 2] - P[a * 3 + 2], area = Math.abs(ux * vz - uz * vx) / 2, open = c.ao[a] / 255, edge = Math.min(1, Math.max(0, (0.72 - open) / 0.4)), patch = Math.max(0, noise3(P[a * 3] * 0.35, 3.1, P[a * 3 + 2] * 0.35) + 0.25), want = area * perM2 * (0.12 + (3.4 + 0.8 * mine) * edge * edge) * patch;
      for (let k = Math.floor(want + r()); k > 0; k--) { let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; } spots.push(P[a * 3] + ux * u + vx * v, P[a * 3 + 1] + (P[b * 3 + 1] - P[a * 3 + 1]) * u + (P[d * 3 + 1] - P[a * 3 + 1]) * v, P[a * 3 + 2] + uz * u + vz * v, edge, c.normals[a * 4], c.normals[a * 4 + 1], c.normals[a * 4 + 2]); } }
    const N = spots.length / 7; if (!N) continue; const wet = !c.surface, rs = touches(c.min, c.max, 1.5); if (!rs.size) continue; if (c.surface) rs.add('stonehaven');
    for (let s = 0; s < 3; s++) { const list = Array.from({ length: Math.ceil((N - s) / 3) }, (_, i) => (i * 3 + s) * 7); if (!list.length) continue; const im = new InstancedMesh(shapes[s], lib.get('rock'), list.length); list.forEach((o, i) => { const e = spots[o + 3], q = 0.012 + r() ** 3 * (0.03 + (0.085 + 0.05 * mine) * e); n.set(spots[o + 4], spots[o + 5], spots[o + 6]).normalize(); Q.setFromUnitVectors(UP, n).multiply(Q2.setFromAxisAngle(UP, r() * 6.283)); T.set(spots[o], spots[o + 1] + q * 0.1, spots[o + 2]); S.set(q * (0.8 + r() * 0.6), q * (0.6 + r() * 0.5), q * (0.8 + r() * 0.6)); im.setMatrixAt(i, M.compose(T, Q, S)); const v = 0.62 + r() * 0.5; im.setColorAt(i, wet ? c0.setRGB(v, v * 0.98, v * 0.94) : c0.setRGB(v * 0.95, v * 0.8, v * 0.64)); box.expandByPoint(T); });
      im.castShadow = false; im.receiveShadow = true; im.computeBoundingSphere(); g.add(im); out.push({ mesh: im, regions: rs, near: true, box }); }
  }
  return g;
}
