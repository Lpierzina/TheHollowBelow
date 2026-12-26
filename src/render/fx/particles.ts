import { AdditiveBlending, BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NormalBlending, ShaderMaterial, type Texture } from 'three';
import { U, VOL_GLSL } from '../lit.ts';

export interface Burst {
  n: number; x: number; y: number; z: number;
  /** Spawn radius, speed, upward bias, cone direction. */
  r?: number; v?: number; vy?: number; dx?: number; dy?: number; dz?: number; cone?: number;
  life?: number; size?: number; grow?: number; g?: number; drag?: number; spin?: number;
  cell: number; c: readonly [number, number, number]; c2?: readonly [number, number, number]; a?: number;
  /** Additive sparks glow; others take light from the baked volume. */
  add?: boolean; stretch?: number; fadeIn?: number;
}
const FLOATS = 16;
/** A fixed pool of camera-facing sprites. Two draw calls: lit smoke and dust, and additive light. */
class Pool {
  readonly mesh: Mesh; private readonly d: Float32Array; private readonly cap: number; private readonly st: Float32Array; private n = 0; private readonly buf: InstancedBufferAttribute[];
  constructor(cap: number, tex: Texture, add: boolean) {
    this.cap = cap; this.d = new Float32Array(cap * FLOATS); this.st = new Float32Array(cap * 8); const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.buf = [0, 1, 2].map((i) => { const a = new InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(DynamicDrawUsage); g.setAttribute('i' + i, a); return a; }); g.instanceCount = 0;
    const m = new ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? AdditiveBlending : NormalBlending, uniforms: { t: { value: tex }, uVol: U.uVol, uVolMin: U.uVolMin, uVolInv: U.uVolInv, uTime: U.uTime, uBake: U.uBake, uGloss: U.uGloss },
      vertexShader: /* glsl */`attribute vec4 i0, i1, i2; varying vec2 vU; varying vec4 vC; varying vec3 vP;
        void main() { vC = i1; vP = i0.xyz; float cell = floor(i2.x); vec2 q = position.xy; vec4 mv = viewMatrix * vec4(i0.xyz, 1.0);
          if (i2.w > 0.0) { vec3 v = mat3(viewMatrix) * vec3(i2.y, i2.z, fract(i2.x) * 40.0 - 20.0); vec2 d = length(v.xy) > 1e-3 ? normalize(v.xy) : vec2(0, 1); mv.xy += (vec2(d.y, -d.x) * q.x * 0.22 + d * q.y * i2.w) * i0.w; }
          else { float c = cos(i2.y), s = sin(i2.y); mv.xy += mat2(c, s, -s, c) * q * i0.w; }
          vU = (vec2(mod(cell, 4.0), 3.0 - floor(cell / 4.0)) + (q * 0.48 + 0.5)) / 4.0; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D t; varying vec2 vU; varying vec4 vC; varying vec3 vP; ${VOL_GLSL}\nvoid main() { float a = texture2D(t, vU).a * vC.a; if (a < 0.004) discard; vec3 c = vC.rgb; ${add ? '' : 'c *= volAt(vP).rgb * uBake * 0.42 + 0.012;'} gl_FragColor = vec4(c${add ? ' * 1.6' : ''}, a); }` });
    this.mesh = new Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = add ? 6 : 5;
  }
  // d: x y z size | vx vy vz spin | r g b a | life t cell stretch ; st: grow g drag fadeIn rot c2r c2g c2b
  emit(b: Burst): void {
    const R = Math.random; for (let i = 0; i < b.n; i++) {
      const k = this.n < this.cap ? this.n++ : (R() * this.cap) | 0, o = k * FLOATS, s = k * 8, d = this.d, st = this.st, r = b.r ?? 0; let ux = R() - 0.5, uy = R() - 0.5, uz = R() - 0.5; const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l; const q = Math.cbrt(R()) * r;
      d[o] = b.x + ux * q; d[o + 1] = b.y + uy * q; d[o + 2] = b.z + uz * q; d[o + 3] = (b.size ?? 0.1) * (0.6 + R() * 0.8); const v = (b.v ?? 0) * (0.35 + R() * 0.9), cone = b.cone ?? 1;
      if (b.dx !== undefined) { d[o + 4] = (b.dx + ux * cone) * v; d[o + 5] = ((b.dy ?? 0) + uy * cone) * v; d[o + 6] = ((b.dz ?? 0) + uz * cone) * v; } else { d[o + 4] = ux * v; d[o + 5] = uy * v; d[o + 6] = uz * v; } d[o + 5] += (b.vy ?? 0) * (0.6 + R() * 0.7);
      d[o + 7] = (b.spin ?? 0) * (R() - 0.5) * 2; d[o + 8] = b.c[0]; d[o + 9] = b.c[1]; d[o + 10] = b.c[2]; d[o + 11] = b.a ?? 1; d[o + 12] = (b.life ?? 1) * (0.6 + R() * 0.7); d[o + 13] = 0; d[o + 14] = b.cell; d[o + 15] = b.stretch ?? 0;
      const c2 = b.c2 ?? b.c; st[s] = b.grow ?? 0; st[s + 1] = b.g ?? 0; st[s + 2] = b.drag ?? 0; st[s + 3] = b.fadeIn ?? 0.05; st[s + 4] = R() * 6.283; st[s + 5] = c2[0]; st[s + 6] = c2[1]; st[s + 7] = c2[2];
    }
  }
  update(dt: number): void {
    const d = this.d, st = this.st, [A, B, C] = this.buf.map((b) => b.array as Float32Array);
    for (let k = 0; k < this.n; k++) {
      const o = k * FLOATS, s = k * 8; d[o + 13] += dt; if (d[o + 13] >= d[o + 12]) { const e = --this.n; if (e !== k) { d.copyWithin(o, e * FLOATS, e * FLOATS + FLOATS); st.copyWithin(s, e * 8, e * 8 + 8); } k--; continue; }
      const f = Math.exp(-st[s + 2] * dt); d[o + 4] *= f; d[o + 5] = d[o + 5] * f - st[s + 1] * dt; d[o + 6] *= f; d[o] += d[o + 4] * dt; d[o + 1] += d[o + 5] * dt; d[o + 2] += d[o + 6] * dt; d[o + 3] += st[s] * dt; st[s + 4] += d[o + 7] * dt;
      const t = d[o + 13] / d[o + 12], a = d[o + 11] * Math.min(1, d[o + 13] / Math.max(0.001, st[s + 3])) * (1 - t * t), q = k * 4; A[q] = d[o]; A[q + 1] = d[o + 1]; A[q + 2] = d[o + 2]; A[q + 3] = d[o + 3]; B[q] = d[o + 8] + (st[s + 5] - d[o + 8]) * t; B[q + 1] = d[o + 9] + (st[s + 6] - d[o + 9]) * t; B[q + 2] = d[o + 10] + (st[s + 7] - d[o + 10]) * t; B[q + 3] = a;
      const w = d[o + 15]; if (w > 0) { C[q] = d[o + 14] + Math.min(0.999, Math.max(0, (d[o + 6] + 20) / 40)); C[q + 1] = d[o + 4]; C[q + 2] = d[o + 5]; } else { C[q] = d[o + 14] + 0.5; C[q + 1] = st[s + 4]; C[q + 2] = 0; } C[q + 3] = w;
    }
    const g = this.mesh.geometry as InstancedBufferGeometry; g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) for (const b of this.buf) { b.clearUpdateRanges(); b.addUpdateRange(0, this.n * 4); b.needsUpdate = true; }
  }
  clear(): void { this.n = 0; }
  get count(): number { return this.n; }
}
export class Particles {
  readonly soft: Pool; readonly glow: Pool; private readonly scale: number;
  constructor(cap: number, tex: Texture) { this.soft = new Pool(Math.round(cap * 0.5), tex, false); this.glow = new Pool(Math.round(cap * 0.5), tex, true); this.scale = Math.min(1, cap / 1200); }
  burst(b: Burst): void { const n = b.n >= 1 ? Math.max(1, Math.round(b.n * this.scale)) : Math.random() < b.n * this.scale ? 1 : 0; if (n) (b.add ? this.glow : this.soft).emit({ ...b, n }); }
  update(dt: number): void { this.soft.update(dt); this.glow.update(dt); }
  clear(): void { this.soft.clear(); this.glow.clear(); }
  get count(): number { return this.soft.count + this.glow.count; }
}
