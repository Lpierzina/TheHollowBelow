import { Matrix4, Vector3, type Object3D, type Quaternion, type SkinnedMesh } from 'three';
import { between, through, track } from '../sim/crawl.ts';

/** Half of the badger's stance, metres: how far before and behind his middle he feels for the ground. */
export const FEEL = 0.2;
const M = new Matrix4(), B = new Matrix4(), X = new Vector3(), Y = new Vector3(), Z = new Vector3(), F = new Vector3(), H = new Vector3(), T = new Vector3();

/** His way over somebody's body as it is posed at this very moment: every knot goes along with the bone that carries it. */
export class Skin {
  private readonly p: Vector3[]; private readonly n: Vector3[]; private readonly bones: { o: Object3D; inv: Matrix4 }[]; private readonly kind: string;
  constructor(root: Object3D, kind: string) {
    this.kind = kind; const k = track(kind).knots; this.p = k.map(() => new Vector3()); this.n = k.map(() => new Vector3()); const meshes: SkinnedMesh[] = []; root.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) meshes.push(o as SkinnedMesh); });
    this.bones = k.map((q) => { for (const m of meshes) { const i = m.skeleton.bones.findIndex((b) => b.name === q.on); if (i >= 0) return { o: m.skeleton.bones[i], inv: m.skeleton.boneInverses[i] }; } throw new Error(`${kind} has no bone ${q.on}`); });
  }
  /** Takes the pose the body has now. The matrices of its bones must be up to date. */
  pose(): this { const k = track(this.kind).knots; for (let i = 0; i < k.length; i++) { const b = this.bones[i]; M.multiplyMatrices(b.o.matrixWorld, b.inv); this.p[i].set(...k[i].p).applyMatrix4(M); this.n[i].set(...k[i].n).transformDirection(M); } return this; }
  private at(s: number, P: Vector3, N?: Vector3): void {
    const t = track(this.kind), [i, f] = between(t, s), L = this.p.length, a = (i + L - 1) % L, c = (i + 1) % L, d = (i + 2) % L, g = (v: Vector3[], o: Vector3): void => { o.set(through(v[a].x, v[i].x, v[c].x, v[d].x, f), through(v[a].y, v[i].y, v[c].y, v[d].y, f), through(v[a].z, v[i].z, v[c].z, v[d].z, f)); }; g(this.p, P); if (N) { g(this.n, N); N.normalize(); }
  }
  /** Where he is `s` metres along, going one way or the other: his place, how he is turned, and how far the body falls away before him and behind him. */
  cling(s: number, way: number, pos: Vector3, rot: Quaternion): [number, number] {
    this.at(s, pos, Y); this.at(s + FEEL * way, F); this.at(s - FEEL * way, H); T.subVectors(F, H); Z.copy(T).addScaledVector(Y, -T.dot(Y)); if (Z.lengthSq() < 1e-6) Z.set(0, 1, 0).addScaledVector(Y, -Y.y); Z.normalize(); X.crossVectors(Y, Z); B.makeBasis(X, Y, Z); rot.setFromRotationMatrix(B);
    const a = Math.max(-0.3, Math.min(0.15, F.sub(pos).dot(Y))), b = Math.max(-0.3, Math.min(0.15, H.sub(pos).dot(Y))); return [a, b];
  }
}
