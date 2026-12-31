import { BufferAttribute, CustomBlending, DynamicDrawUsage, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, Quaternion, ShaderMaterial, Vector3, type BufferGeometry } from 'three';
import { lit, U } from '../lit.ts';
import { addPatch } from '../shaderPatch.ts';

const V = new Vector3(), W = new Vector3(), Q = new Quaternion(), M = new Matrix4(), MAX = 56, KINDS = 3;
interface Bit { p: Vector3; v: Vector3; q: Quaternion; axis: Vector3; w: number; r: number; t: number; life: number; floor: number; rest: boolean }

/** A dressed stone with its corners knocked off, or a splinter of one. Colour per vertex: pale where it broke, dark where it weathered. */
function shard(seed: number, x: number, y: number, z: number): BufferGeometry {
  const g = new IcosahedronGeometry(1, 2), p = g.attributes.position as BufferAttribute, c = new Float32Array(p.count * 3); let s = seed; const r = (): number => ((s = (s * 16807) % 2147483647) / 2147483647);
  const cuts = Array.from({ length: 5 }, () => { const n = V.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize().clone(); return { n, d: 0.62 + r() * 0.3 }; });
  for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); const m = Math.max(Math.abs(V.x), Math.abs(V.y), Math.abs(V.z)); V.divideScalar(m * 0.86 + V.length() * 0.14); for (const k of cuts) { const o = V.dot(k.n) - k.d; if (o > 0) V.addScaledVector(k.n, -o); } p.setXYZ(i, V.x * x, V.y * y, V.z * z); }
  for (let i = 0; i < p.count; i += 3) { V.fromBufferAttribute(p, i); const f = cuts.some((k) => Math.abs((V.x / x) * k.n.x + (V.y / y) * k.n.y + (V.z / z) * k.n.z - k.d) < 0.03), b = (f ? 0.17 : 0.1) * (0.85 + r() * 0.3); for (let k = 0; k < 3; k++) { c[(i + k) * 3] = b; c[(i + k) * 3 + 1] = b * 0.96; c[(i + k) * 3 + 2] = b * 0.82; } }
  g.setAttribute('color', new BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}

/** The same pitted, scratched stone as the Warden itself, laid on from three sides and as fine on a small piece as on a large one. */
function grained(m: MeshStandardMaterial): MeshStandardMaterial {
  addPatch(m, 'debrisGrain', (s) => {
    s.uniforms.uDetail = U.uDetail;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vChip, vChipN;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vChip = position; vChipN = normal;
      #ifdef USE_INSTANCING
        vChip = position * length(instanceMatrix[0].xyz) + fract(float(gl_InstanceID) * vec3(.37, .71, .53));
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vChip, vChipN; uniform sampler2D uDetail;
      float chip(vec3 p, vec3 a, vec3 dx, vec3 dy, float s) { return a.y > max(a.x, a.z) ? textureGrad(uDetail, p.xz * s, dx.xz * s, dy.xz * s).b : a.x > a.z ? textureGrad(uDetail, p.zy * s, dx.zy * s, dy.zy * s).b : textureGrad(uDetail, p.xy * s, dx.xy * s, dy.xy * s).b; }
      float chipH(vec3 p, vec3 a, vec3 dx, vec3 dy) { return chip(p, a, dx, dy, 2.1) * .012 + chip(p + .37, a, dx, dy, .62) * .034; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 cA = abs(normalize(vChipN)), cX = dFdx(vChip), cY = dFdy(vChip); float c1 = chip(vChip, cA, cX, cY, 2.1), c2 = chip(vChip + .37, cA, cX, cY, .62); float c3 = chip(vChip + .71, cA, cX * .5, cY * .5, .23); diffuseColor.rgb *= (.30 + 1.40 * c1) * (.50 + 1.0 * c2) * mix(.45, 1.5, smoothstep(.38, .62, c3));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection, h0 = chipH(vChip, cA, cX, cY), hx = chipH(vChip + cX, cA, cX, cY) - h0, hy = chipH(vChip + cY, cA, cX, cY) - h0; normal = normalize(abs(det) * normal - .8 * sign(det) * (hx * r1 + hy * r2)); }`);
  });
  return m;
}

/** Stone that breaks loose, tumbles, comes to rest on the floor and sinks into it after a while. */
export class Debris {
  readonly group = new Group(); private readonly meshes: InstancedMesh[]; private readonly bits: Bit[][] = [];
  constructor() {
    const mat = grained(lit(new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), { nearFade: 0.5 }) as MeshStandardMaterial);
    this.meshes = ([[11, 1, 0.62, 0.8], [23, 0.8, 0.8, 0.7], [37, 1.1, 0.4, 0.6]] as const).map(([s, x, y, z]) => { const m = new InstancedMesh(shard(s, x, y, z), mat, MAX); m.count = 0; m.visible = m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.instanceMatrix.setUsage(DynamicDrawUsage); this.group.add(m); this.bits.push([]); return m; });
  }
  get count(): number { return this.bits.reduce((n, b) => n + b.length, 0); }
  /** `n` pieces from around `p`, up to `size` metres across, thrown at speed `v`, lifted by `up`. */
  burst(p: { x: number; y: number; z: number }, n: number, size: number, v: number, up: number, floor: number, spread = 0.4): void {
    for (let i = 0; i < n; i++) {
      const b = this.bits[Math.floor(Math.random() * KINDS)], a = Math.random() * 6.283, k = 0.35 + Math.random() * 0.65; if (b.length >= MAX) b.shift();
      b.push({ p: new Vector3(p.x + Math.cos(a) * spread * Math.random(), p.y + (Math.random() - 0.3) * spread, p.z + Math.sin(a) * spread * Math.random()), v: new Vector3(Math.cos(a) * v * k, up * (0.4 + Math.random() * 0.8), Math.sin(a) * v * k), q: new Quaternion().setFromAxisAngle(W.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), Math.random() * 6), axis: new Vector3(Math.sin(a), Math.random() * 0.6 - 0.3, -Math.cos(a)).normalize(), w: 3 + Math.random() * 7, r: size * 0.5 * (i < n * 0.25 ? 0.75 + Math.random() * 0.25 : 0.12 + Math.random() * 0.34), t: 0, life: 7 + Math.random() * 6, floor, rest: false });
    }
  }
  update(dt: number): void {
    this.bits.forEach((list, n) => {
      const m = this.meshes[n]; for (let i = list.length - 1; i >= 0; i--) if (list[i].t > list[i].life) list.splice(i, 1);
      list.forEach((b, i) => {
        b.t += dt; const low = b.floor + b.r * 0.5;
        if (!b.rest) { b.v.y -= 15 * dt; b.p.addScaledVector(b.v, dt); b.q.premultiply(Q.setFromAxisAngle(b.axis, b.w * dt)); if (b.p.y < low) { b.p.y = low; if (b.v.y < -1.6) { b.v.y *= -0.26; b.v.x *= 0.55; b.v.z *= 0.55; b.w *= 0.45; } else { b.v.set(b.v.x * Math.exp(-dt * 9), 0, b.v.z * Math.exp(-dt * 9)); b.w *= Math.exp(-dt * 12); if (Math.abs(b.v.x) + Math.abs(b.v.z) < 0.06) b.rest = true; } } }
        const out = Math.max(0, b.t - b.life + 1.4) / 1.4; M.compose(W.set(b.p.x, b.p.y - out * b.r * 1.7, b.p.z), b.q, V.setScalar(b.r)); m.setMatrixAt(i, M);
      });
      m.count = list.length; m.visible = list.length > 0; if (m.visible) m.instanceMatrix.needsUpdate = true;
    });
  }
  clear(): void { for (const b of this.bits) b.length = 0; this.update(0); }
}

/** Cracks a heavy blow leaves in the floor: they glow for a moment, stay open for a while and fill with dust again. */
export class Fissures {
  readonly group = new Group(); private readonly list: { m: Mesh<BufferGeometry, ShaderMaterial>; t: number; life: number }[] = []; private next = 0;
  constructor(n: number) {
    const g = new PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2);
    const mat = new ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: { seed: { value: 0 }, open: { value: 0 }, fade: { value: 0 }, hot: { value: 0 }, c: { value: new Vector3() } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`uniform float seed, open, fade, hot; uniform vec3 c; varying vec2 vP;
        float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        vec2 h2(vec2 p) { float n = h1(p); return vec2(n, h1(p + n + 7.3)); }
        float edge(vec2 x) { vec2 n = floor(x), f = fract(x), mr = vec2(0.), mg = vec2(0.); float md = 8.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j), r = g + h2(n + g + seed) - f; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } }
          md = 8.; for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec2 g = mg + vec2(i, j), r = g + h2(n + g + seed) - f; if (dot(mr - r, mr - r) > 1e-5) md = min(md, dot(.5 * (mr + r), normalize(r - mr))); } return md; }
        float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          float r = length(vP); if (r > 1.) discard; vec2 q = vP + .10 * (vec2(vn(vP * 5. + seed), vn(vP * 5. + seed + 31.)) - .5) + .035 * (vec2(vn(vP * 23. + seed), vn(vP * 23. - seed)) - .5); float rq = length(q), a = atan(q.y, q.x) / 6.28318;
          float n = 7., k = a * n + .5 + 1.1 * (vn(vec2(rq * 4., seed)) - .5) + .5 * (vn(vec2(rq * 13., seed + 9.)) - .5), id = mod(floor(k), n), off = (h1(vec2(id, seed + 2.)) - .5) * .7, len = .35 + .62 * h1(vec2(id, seed));  // a few long cracks run out from the blow, none of them straight
          float o = clamp(open * 1.5 - r * .5, 0., 1.), ray = abs(fract(k) - .5 - off * .5) / n * 6.28318 * rq, wr = .011 * max(0., 1. - r / len) * (.4 + 1.1 * vn(q * 14. + seed)) * o;
          float net = edge(q * 7.), wn = .040 * smoothstep(.55, .04, r) * (.3 + 1.2 * vn(q * 9.)) * o;                                                    // round it the floor breaks into plates
          float l = max((1. - smoothstep(wr * .4, wr + .002, ray)) * step(.0005, wr), (1. - smoothstep(wn * .35, wn + .006, net)) * step(.001, wn));
          float dust = smoothstep(.5, .0, r) * .22 * vn(vP * 34. + seed); vec3 e = c * hot * l * l * smoothstep(.9, .0, r); gl_FragColor = vec4(e * fade + vec3(.05, .046, .04) * dust * fade, max(l * .9, dust * .5) * fade); }` });
    for (let i = 0; i < n; i++) { const m = new Mesh(g, mat.clone()); m.visible = false; m.renderOrder = 1; this.group.add(m); this.list.push({ m, t: 9, life: 0 }); }
  }
  add(p: { x: number; y: number; z: number }, r: number, c: readonly [number, number, number], life = 9): void {
    const f = this.list[this.next = (this.next + 1) % this.list.length], u = f.m.material.uniforms; f.t = 0; f.life = life; f.m.position.set(p.x, p.y + 0.025, p.z); f.m.scale.set(r, 1, r); f.m.rotation.y = Math.random() * 6.28; u.seed.value = Math.floor(Math.random() * 97); (u.c.value as Vector3).set(...c); f.m.visible = true;
  }
  update(dt: number): void { for (const f of this.list) { if (!f.m.visible) continue; f.t += dt; const u = f.m.material.uniforms; u.open.value = Math.min(1, f.t * 9); u.hot.value = 1.5 * Math.exp(-f.t * 2.2); u.fade.value = Math.min(1, (f.life - f.t) / 2); if (f.t >= f.life) f.m.visible = false; } }
  clear(): void { for (const f of this.list) f.m.visible = false; }
}
