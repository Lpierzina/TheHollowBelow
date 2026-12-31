import { Box3, BufferAttribute, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Sphere, Vector3 } from 'three';
import { DRIPS, RING, type Drip } from '../../world/drips.ts';
import { rng } from '../../world/noise.ts';
import { U, VOL_GLSL } from '../lit.ts';
import { touches, type RegionSet } from './terrain.ts';

/** iA: x, top, z, floor. iB: period, head start, kind (0 the drop, 1 ring, 2.. crown), in water. */
const VERT = /* glsl */`
attribute vec4 iA, iB; attribute vec3 iV; uniform float uTime; varying vec3 vP; varying vec4 vQ;
void main() {
  // the round ends with the ring: letting go and landing are counted back from there
  float every = iB.x, s = mod(mod(uTime, 1000.0) + iB.y * every + ${RING.toFixed(1)}, every), h = iA.y - iA.w, fall = sqrt(h / 4.9), go = every - fall; vec3 c = vec3(iA.x, iA.w, iA.z); vec4 clip = vec4(0.0, 0.0, 2.0, 1.0); vQ = vec4(position.xy, 0.0, iB.z);
  if (iB.z < 0.5) { // gathers at the tip, then falls
    float t = max(s - go, 0.0), grow = smoothstep(0.0, 1.0, s / max(go, 0.1)); c.y = iA.y - 4.9 * t * t - 0.012 * grow; vec4 m = viewMatrix * vec4(c, 1.0); float px = -m.z * 0.0011, w = max(0.011 * (0.35 + 0.65 * grow), px), l = w * (1.0 + 0.4 * grow) + 9.8 * t * 0.010; vec2 d = normalize((mat3(viewMatrix) * vec3(0.0, 1.0, 0.0)).xy + vec2(1e-4, 0.0));
    vQ.z = min(1.0, 0.016 / px) * smoothstep(26.0, 14.0, -m.z) * 0.95; m.xy += vec2(d.y, -d.x) * position.x * w + d * position.y * l; clip = projectionMatrix * m;
  } else if (iB.z < 1.5) { // rings on water, a damp gleam on stone
    float t = s / ${RING.toFixed(1)}; float r = iB.w > 0.5 ? 0.62 : 0.26; if (t < 1.0 || iB.w < 0.5) { c.xz += position.xy * r; c.y += iB.w > 0.5 ? 0.012 : 0.008; vec4 m = viewMatrix * vec4(c, 1.0); vQ.z = smoothstep(24.0, 12.0, -m.z); vQ.w = iB.w > 0.5 ? 1.0 + min(t, 1.0) * 0.99 : 3.0; clip = projectionMatrix * m; }
  } else { // the crown it throws up
    float life = 2.0 * iV.y / 9.8; if (s < life) { c += vec3(iV.x * s, iV.y * s - 4.9 * s * s + 0.01, iV.z * s); vec4 m = viewMatrix * vec4(c, 1.0); float px = -m.z * 0.0011, w = max(0.0055, px); vQ.z = 0.85 * min(1.0, 0.009 / px) * smoothstep(16.0, 8.0, -m.z); m.xy += position.xy * w; clip = projectionMatrix * m; } vQ.w = 0.0;
  }
  vP = c; gl_Position = clip;
}`;
const FRAG = /* glsl */`
varying vec3 vP; varying vec4 vQ; ${VOL_GLSL}
void main() {
  float r = length(vQ.xy), a = 0.0; vec3 e = volAt(vP + vec3(0.0, 0.1, 0.0)).rgb * uBake; e /= 1.0 + 0.24 * max(e.r, max(e.g, e.b)); vec3 c = vec3(0.82, 0.95, 0.98) * (e * 0.8 + 0.006);
  if (vQ.w < 0.5) a = (1.0 - vQ.x * vQ.x) * (1.0 - vQ.y * vQ.y);
  else if (vQ.w < 2.0) { float t = (vQ.w - 1.0) / 0.99, k = 1.0 - t; for (int i = 0; i < 3; i++) { float q = t * 1.15 - float(i) * 0.13; if (q > 0.0) a += smoothstep(0.045 + 0.04 * t, 0.0, abs(r - q * 0.85)) * (1.0 - 0.28 * float(i)); } a *= k * k * 0.55 * step(r, 1.0); }
  else { a = smoothstep(1.0, 0.45, r + 0.18 * sin(atan(vQ.y, vQ.x) * 3.0 + vP.x * 9.0)) * 0.42; c *= 0.20; }
  a *= vQ.z; if (a < 0.004) discard; gl_FragColor = vec4(c, a);
}`;

/** Drops that gather on the roof, fall, and ring where they land. One draw per region. */
export function makeDrips(out: RegionSet[]): Group {
  const group = new Group(), by = new Map<string, Drip[]>(), r = rng(808); group.name = 'drips'; for (const d of DRIPS) by.set(d.region, [...(by.get(d.region) ?? []), d]);
  const mat = new ShaderMaterial({ name: 'drips', transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uVol: U.uVol, uVolMin: U.uVolMin, uVolInv: U.uVolInv, uTime: U.uTime, uBake: U.uBake, uGloss: U.uGloss }, vertexShader: VERT, fragmentShader: FRAG });
  for (const [region, list] of by) {
    const A: number[] = [], B: number[] = [], V: number[] = [], box = new Box3();
    for (const d of list) { box.expandByPoint(new Vector3(d.x, d.top, d.z)).expandByPoint(new Vector3(d.x, d.floor, d.z)); for (let k = 0; k < 9; k++) { A.push(d.x, d.top, d.z, d.floor); B.push(d.every, d.off, k, d.wet ? 1 : 0); const a = r() * 6.283, v = 0.25 + r() * (d.wet ? 0.3 : 0.7); V.push(Math.cos(a) * v, (d.wet ? 1.1 : 0.7) + r() * 0.9, Math.sin(a) * v); } }
    const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = A.length / 4; g.setAttribute('iA', new InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iB', new InstancedBufferAttribute(new Float32Array(B), 4)); g.setAttribute('iV', new InstancedBufferAttribute(new Float32Array(V), 3));
    box.expandByScalar(0.8); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new Sphere()); const m = new Mesh(g, mat), regions = touches(box.min.toArray(), box.max.toArray(), 0); regions.add(list[0].region); m.name = `drips_${region}`; m.renderOrder = 4; m.matrixAutoUpdate = false; group.add(m); out.push({ mesh: m, regions, box });
  }
  return group;
}
