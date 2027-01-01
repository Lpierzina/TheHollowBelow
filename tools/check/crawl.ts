/**
 * Lays Bristle's way over the big ones onto their real skin and prints it for src/data/crawl.ts: for every knot of the closed loop the spot on the
 * skin, the way out from it, and the bone that carries it. Run it again when one of the three models changes.
 *   npx tsx tools/check/crawl.ts > src/data/crawl.ts
 */
import { Mesh, MeshBasicMaterial, BufferGeometry, BufferAttribute, DoubleSide, Raycaster, Vector3 } from 'three';
import { Posed, loadBare, skinned } from './skin.ts';

type P3 = [number, number, number];
/** Loose and breakable parts do not carry him: what they hang on does. */
const FIRM: Record<string, string> = { fur_b: 'chest', skirt_b: 'hips', core_shutter_l: 'chest', core_shutter_r: 'chest', thigh_r: 'hips', thigh_l: 'hips', brk_tasset_r: 'hips', brk_pectoral_l: 'chest', brk_flank_l: 'chest', clav_l: 'chest', clav_r: 'chest' };
/** From a point inside, the way out through the skin: that is where he goes. */
const GUIDE: Record<string, { skip?: RegExp; foot: number; over: [P3, P3][] }> = {
  // up the small of the back, over the left shoulder, across under the chin, back over the right one
  orc: { foot: 0.13, over: [[[0, 1.14, -0.05], [0, 0, -1]], [[0.13, 1.36, -0.05], [0.15, 0.05, -1]], [[0.17, 1.5, -0.05], [0.2, 0.7, -0.7]], [[0.17, 1.5, 0], [0.2, 0.9, 0.35]], [[0.12, 1.42, 0], [0.25, 0.25, 1]], [[-0.1, 1.4, 0], [-0.2, 0.2, 1]], [[-0.18, 1.5, 0], [-0.25, 0.9, 0.35]], [[-0.18, 1.5, -0.05], [-0.2, 0.6, -0.75]], [[-0.13, 1.33, -0.05], [-0.15, 0, -1]]] },
  // from the right hip up across the back, over the left shoulder, down over the core and round the hip again
  warden: { skip: /growth/, foot: 0.2, over: [[[-0.4, 1.8, 0], [-0.25, 0, -1]], [[-0.1, 2.3, 0], [0, 0, -1]], [[0.28, 2.75, 0], [0.1, 0, -1]], [[0.5, 3.15, 0], [0.1, 0.25, -1]], [[0.66, 3.3, 0], [0.05, 1, -0.3]], [[0.62, 3.2, 0], [0.05, 0.6, 1]], [[0.42, 2.95, 0], [0.1, 0.1, 1]], [[0.02, 2.65, 0], [0, -0.05, 1]], [[-0.3, 2.2, 0], [-0.15, 0, 1]], [[-0.5, 1.85, 0], [-0.75, 0, 0.7]]] },
  // round and round on the soft side of it, which is up while it lies on its back
  crawler: { foot: 0.1, over: [[[0.1, 0.43, -0.3], [0, -1, 0]], [[0.15, 0.43, -0.08], [0, -1, 0]], [[0.1, 0.43, 0.14], [0, -1, 0]], [[-0.1, 0.43, 0.14], [0, -1, 0]], [[-0.15, 0.43, -0.08], [0, -1, 0]], [[-0.1, 0.43, -0.3], [0, -1, 0]]] },
};
const r3 = (n: number): number => Math.round(n * 1000) / 1000 + 0, out: string[] = [];
for (const [kind, g] of Object.entries(GUIDE)) {
  const root = await loadBare(`chars/${kind}.glb`); root.updateMatrixWorld(true); const list: { m: Mesh; bone: (i: number) => string }[] = [];
  for (const s of skinned(root)) { if (g.skip?.test(s.name)) continue; const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Posed(s).update().p, 3)); geo.setIndex(s.geometry.index); const I = s.geometry.attributes.skinIndex, W = s.geometry.attributes.skinWeight; list.push({ m: new Mesh(geo, new MeshBasicMaterial({ side: DoubleSide })), bone: (i) => { let b = 0; for (let k = 1; k < 4; k++) if (W.getComponent(i, k) > W.getComponent(i, b)) b = k; return s.skeleton.bones[I.getComponent(i, b)].name; } }); }
  const ray = new Raycaster(), meshes = list.map((l) => l.m), d = new Vector3(), o = new Vector3(), a = new Vector3(), u = new Vector3(), w = new Vector3(), knots: string[] = [];
  for (const [A, D] of g.over) {
    d.set(...D).normalize(); u.set(0, 1, 0); if (Math.abs(d.y) > 0.8) u.set(0, 0, 1); u.addScaledVector(d, -u.dot(d)).normalize(); w.crossVectors(d, u); const far: number[] = [], votes: Record<string, number> = {}, n = new Vector3();
    // a whole footprint of rays: he lies on what sticks out, not in the cracks between
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { a.set(...A).addScaledVector(u, i * 0.5 * g.foot).addScaledVector(w, j * 0.5 * g.foot); o.copy(a).addScaledVector(d, 2.5); ray.set(o, w.clone().set(-d.x, -d.y, -d.z)); w.crossVectors(d, u); const h = ray.intersectObjects(meshes, false)[0]; if (!h || h.distance > 2.45) continue; far.push(2.5 - h.distance); const b0 = list[meshes.indexOf(h.object as Mesh)].bone(h.face!.a), b = FIRM[b0] ?? b0; votes[b] = (votes[b] ?? 0) + 1; n.add(h.face!.normal.clone().multiplyScalar(Math.sign(h.face!.normal.dot(d)) || 1)); }
    far.sort((x, y) => y - x); const s = far[Math.floor(far.length * 0.25)], bone = Object.entries(votes).sort((x, y) => y[1] - x[1])[0][0]; n.normalize().add(d).normalize(); a.set(...A).addScaledVector(d, s);
    knots.push(`{ p: [${[a.x, a.y, a.z].map(r3).join(', ')}], n: [${[n.x, n.y, n.z].map(r3).join(', ')}], on: '${bone}' }`);
  }
  out.push(`  ${kind}: [\n    ${knots.join(',\n    ')},\n  ],`);
}
console.log(`/** One spot on somebody's skin as it stands in its rest pose, the way out from it, and the bone that carries it. */
export interface Knot { p: [number, number, number]; n: [number, number, number]; on: string }
/** Where the badger goes on the big ones: a closed loop over each of them. Measured on the models by tools/check/crawl.ts, not written by hand. */
export const CRAWL: Record<string, Knot[]> = {
${out.join('\n')}
};`);
