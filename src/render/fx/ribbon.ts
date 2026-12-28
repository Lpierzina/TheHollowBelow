import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, ShaderMaterial, Vector3 } from 'three';

const MAX = 26, SUB = 6, ROWS = (MAX - 1) * SUB + 1;
interface Sample { a: Vector3; b: Vector3; t: number; k: number }
const cr = (p0: number, p1: number, p2: number, p3: number, u: number): number => 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u * u * u);

/**
 * The streak an edge leaves in the air. It is laid through where the edge really was, frame by frame, with a smooth curve
 * between, so it fits any blow at any frame rate and hangs still while the picture holds its breath on a hit.
 */
export class Ribbon {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>; private readonly pos = new Float32Array(ROWS * 6); private readonly age = new Float32Array(ROWS * 6); private readonly list: Sample[] = []; private readonly spare: Sample[] = []; private life = 0.15; private used = -9;
  constructor() {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage)); g.setAttribute('trail', new BufferAttribute(this.age, 3).setUsage(DynamicDrawUsage));
    const ix: number[] = []; for (let i = 0; i < ROWS - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix); g.setDrawRange(0, 0);
    const m = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms: { c: { value: new Color(1, 1, 1) } },
      vertexShader: 'attribute vec3 trail; varying vec3 vT; void main() { vT = trail; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // x: how old, 0 at the edge itself; y: 0 near the hand, 1 at the point; z: how fast it was going
      fragmentShader: 'uniform vec3 c; varying vec3 vT; void main() { float u = clamp(1.0 - vT.x, 0.0, 1.0), v = vT.y, streak = 0.78 + 0.22 * sin(v * 47.0) * sin(v * 19.0 + 1.3); gl_FragColor = vec4(c, u * u * vT.z * (pow(v, 1.8) * 0.5 * streak + smoothstep(0.84, 0.97, v) * smoothstep(1.0, 0.985, v) * 0.55 * u)); }',
    });
    this.mesh = new Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 4;
  }
  get idleSince(): number { return this.used; }
  begin(c: readonly [number, number, number], k: number, life: number): void { this.mesh.material.uniforms.c.value.setRGB(...c).multiplyScalar(k); this.life = life; }
  /** The edge is here now. `slow` and `fast` are the speeds of its point, in m/s, between which it starts to show. */
  push(a: Vector3, b: Vector3, t: number, slow: number, fast: number): void {
    const l = this.list, p = l[l.length - 1]; let k = 0; if (p) { const dt = t - p.t; if (dt < 1e-4) return; if (dt > 0.12 || b.distanceToSquared(p.b) > 9) this.clear(); else { const v = b.distanceTo(p.b) / dt; k = Math.min(1, Math.max(0, (v - slow) / (fast - slow))); k = k * k * (3 - 2 * k); } }
    const s = l.length >= MAX ? l.shift()! : this.spare.pop() ?? { a: new Vector3(), b: new Vector3(), t: 0, k: 0 }; s.a.copy(a); s.b.copy(b); s.t = t; s.k = k; l.push(s); this.used = t;
  }
  clear(): void { while (this.list.length) this.spare.push(this.list.pop()!); this.mesh.visible = false; }
  update(t: number): void {
    const l = this.list; if (l.length && t < l[l.length - 1].t - 1) this.clear(); while (l.length && t - l[0].t > this.life) this.spare.push(l.shift()!); if (l.length < 2) { this.mesh.visible = false; if (l.length && t - l[0].t > this.life) this.clear(); return; }
    const P = this.pos, A = this.age; let n = 0; const put = (i: number, u: number): void => {
      const p0 = l[Math.max(0, i - 1)], p1 = l[i], p2 = l[Math.min(l.length - 1, i + 1)], p3 = l[Math.min(l.length - 1, i + 2)], o = n * 6, age = (t - (p1.t + (p2.t - p1.t) * u)) / this.life, k = p1.k + (p2.k - p1.k) * u;
      P[o] = cr(p0.a.x, p1.a.x, p2.a.x, p3.a.x, u); P[o + 1] = cr(p0.a.y, p1.a.y, p2.a.y, p3.a.y, u); P[o + 2] = cr(p0.a.z, p1.a.z, p2.a.z, p3.a.z, u); P[o + 3] = cr(p0.b.x, p1.b.x, p2.b.x, p3.b.x, u); P[o + 4] = cr(p0.b.y, p1.b.y, p2.b.y, p3.b.y, u); P[o + 5] = cr(p0.b.z, p1.b.z, p2.b.z, p3.b.z, u);
      A[o] = A[o + 3] = age; A[o + 1] = 0; A[o + 4] = 1; A[o + 2] = A[o + 5] = k; n++;
    };
    for (let i = 0; i < l.length - 1; i++) for (let j = 0; j < SUB; j++) put(i, j / SUB); put(l.length - 1, 0);
    const g = this.mesh.geometry; g.setDrawRange(0, (n - 1) * 6); g.attributes.position.needsUpdate = g.attributes.trail.needsUpdate = true; this.mesh.visible = true;
  }
}
