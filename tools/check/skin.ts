/** Loads a shipped character into plain Node, without textures or a graphics card, so that checks can look at the real skinned mesh. */
import fs from 'node:fs';
import { Matrix4, Vector3, type Object3D, type SkinnedMesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const ROOT = new URL('../../public/assets/', import.meta.url);
export const bytes = (path: string): ArrayBuffer => { const b = fs.readFileSync(new URL(path, ROOT)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };

/** The scene of a .glb with every material reduced to its name. */
export async function loadBare(path: string): Promise<Object3D> {
  const g = Buffer.from(bytes(path)), n = g.readUInt32LE(12), j = JSON.parse(g.subarray(20, 20 + n).toString()) as Record<string, unknown> & { materials?: { name: string }[] };
  j.materials = j.materials?.map((m) => ({ name: m.name })); for (const k of ['textures', 'images', 'samplers', 'extensionsUsed', 'extensionsRequired']) delete j[k];
  let s = JSON.stringify(j); while (s.length % 4) s += ' '; const js = Buffer.from(s), head = Buffer.alloc(20), rest = g.subarray(20 + n); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + js.length + rest.length, 8); head.writeUInt32LE(js.length, 12); head.write('JSON', 16);
  const out = Buffer.concat([head, js, rest]); return (await new GLTFLoader().parseAsync(out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer, '')).scene;
}

/** World positions and normals of a skinned mesh in its current pose. Matrices must be up to date. */
export class Posed {
  readonly n: number; readonly p: Float32Array; readonly nr: Float32Array; private readonly m: Float32Array; private readonly t = new Matrix4();
  constructor(readonly mesh: SkinnedMesh) { this.n = mesh.geometry.attributes.position.count; this.p = new Float32Array(this.n * 3); this.nr = new Float32Array(this.n * 3); this.m = new Float32Array(mesh.skeleton.bones.length * 16); }
  update(): this {
    const { mesh, m, t, p, nr } = this, g = mesh.geometry.attributes, bones = mesh.skeleton.bones; bones.forEach((b, i) => t.multiplyMatrices(b.matrixWorld, mesh.skeleton.boneInverses[i]).multiply(mesh.bindMatrix).toArray(m, i * 16));
    const P = g.position, N = g.normal, I = g.skinIndex, W = g.skinWeight; p.fill(0); nr.fill(0);
    for (let i = 0; i < this.n; i++) for (let k = 0; k < 4; k++) {
      const w = W.getComponent(i, k); if (w <= 0) continue; const o = I.getComponent(i, k) * 16, x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = N.getX(i), b = N.getY(i), c = N.getZ(i), q = i * 3;
      p[q] += w * (m[o] * x + m[o + 4] * y + m[o + 8] * z + m[o + 12]); p[q + 1] += w * (m[o + 1] * x + m[o + 5] * y + m[o + 9] * z + m[o + 13]); p[q + 2] += w * (m[o + 2] * x + m[o + 6] * y + m[o + 10] * z + m[o + 14]);
      nr[q] += w * (m[o] * a + m[o + 4] * b + m[o + 8] * c); nr[q + 1] += w * (m[o + 1] * a + m[o + 5] * b + m[o + 9] * c); nr[q + 2] += w * (m[o + 2] * a + m[o + 6] * b + m[o + 10] * c);
    }
    for (let i = 0; i < this.n; i++) { const q = i * 3, l = Math.hypot(nr[q], nr[q + 1], nr[q + 2]) || 1; nr[q] /= l; nr[q + 1] /= l; nr[q + 2] /= l; } return this;
  }
  /** Summed weight per vertex of the bones whose name matches. */
  weight(re: RegExp): Float32Array { const hit = this.mesh.skeleton.bones.map((b) => re.test(b.name)), I = this.mesh.geometry.attributes.skinIndex, W = this.mesh.geometry.attributes.skinWeight, out = new Float32Array(this.n); for (let i = 0; i < this.n; i++) for (let k = 0; k < 4; k++) if (hit[I.getComponent(i, k)]) out[i] += W.getComponent(i, k); return out; }
}

export const skinned = (root: Object3D): SkinnedMesh[] => { const l: SkinnedMesh[] = []; root.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) l.push(o as SkinnedMesh); }); return l; };
export const at = (o: Object3D, v = new Vector3()): Vector3 => v.setFromMatrixPosition(o.matrixWorld);
