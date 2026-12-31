import { Box3, BufferAttribute, BufferGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Sphere, Vector3, Vector4, type Texture } from 'three';
import { WHEEL } from '../../world/mill.ts';
import { rng } from '../../world/noise.ts';
import { U, VOL_GLSL } from '../lit.ts';
import { touches, type RegionSet } from './terrain.ts';

/** How far the wheel has turned (radians), how fast it turns, and how much of its full speed that is. */
export const wheelWater = { turn: { value: 0 }, spin: { value: 0 }, run: { value: 0 } };

const HEAD = /* glsl */`
uniform float uTurn, uSpin, uRun, uTime; uniform vec4 uHub, uRim; // hub xyz and flow direction; radius, half width, level, angle between paddles
vec3 onRim(float a, float r, float x) { return uHub.xyz + vec3(x, -cos(a) * r, sin(a) * r * uHub.w); }
vec3 rimSpeed(float a, float r) { return vec3(0.0, sin(a), cos(a) * uHub.w) * r * uSpin; }`;
/** Water running off a paddle's edge: every point left the edge a moment ago, where the edge was then, and has been falling since. */
const VEIL_VERT = /* glsl */`
attribute vec3 aV; varying vec3 vP; varying vec4 vS; ${HEAD}
void main() {
  float a = mod(uTurn + aV.z * uRim.w, 6.2831853), t = aV.y, was = a - uSpin * t; vec3 p = onRim(was, uRim.x, aV.x * uRim.y * (1.0 + 0.10 * t)) + rimSpeed(was, uRim.x) * t - vec3(0.0, 4.9 * t * t, 0.0);
  float wet = acos(clamp(-uRim.z / uRim.x, -1.0, 1.0)), full = smoothstep(wet, wet + 0.12, was) * (1.0 - smoothstep(wet + 0.55, wet + 1.55, was));
  vS = vec4(aV.x, t, full * uRun, aV.z); vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const VEIL_FRAG = /* glsl */`
uniform sampler2D tFall; uniform float uFloor; varying vec3 vP; varying vec4 vS; ${VOL_GLSL}
void main() {
  if (vP.y < uFloor) discard; float now = mod(uTime, 1000.0), t = vS.y; vec2 q = vec2(vS.x * 0.30 + vS.w * 0.37, (t - now) * 0.9);
  vec3 a = texture2D(tFall, q).rgb, b = texture2D(tFall, q * vec2(2.3, 1.7) + 0.31).rgb; float body = a.r * 0.5 + b.r * 0.25 + b.g * 0.25, edge = smoothstep(1.0, 0.72, abs(vS.x) + (0.6 - body) * 0.4);
  float gone = 0.30 + 0.75 * t + (1.0 - vS.z) * 0.6, cover = smoothstep(gone - 0.1, gone + 0.3, body + 0.12) * edge * smoothstep(0.0, 0.05, vS.z), white = clamp(0.35 + t * 0.6 + a.g * 0.3, 0.0, 1.0), alpha = cover * mix(0.45, 0.85, white); if (alpha < 0.006) discard;
  vec3 e = volAt(vP).rgb * uBake; e /= 1.0 + 0.24 * max(e.r, max(e.g, e.b)); gl_FragColor = vec4(mix(vec3(0.12, 0.33, 0.36), vec3(0.72, 0.90, 0.95), white) * (0.35 + 0.9 * body) * (e * 0.7 + 0.004), alpha);
}`;
/** Drops shaken off as a paddle rises (iB.w 0), or thrown up where one goes in (iB.w 1). Every paddle does the same a step later. */
const SPRAY_VERT = /* glsl */`
attribute vec4 iA, iB; varying vec2 vQ; varying float vA; varying vec3 vP; ${HEAD}
void main() {
  float a = iA.y, r = uRim.x * iA.w, w = max(uSpin, 0.15), t = mod(uTurn - iA.z, uRim.w * 2.0) / w; vec3 s = onRim(a, r, iA.x * uRim.y), v = rimSpeed(a, r) * (iB.w > 0.5 ? 0.25 : 1.0) + iB.xyz * (iB.w > 0.5 ? smoothstep(0.1, 0.7, uSpin) : 1.0);
  float h = s.y - uHub.y - uRim.z, end = (v.y + sqrt(max(v.y * v.y + 19.6 * max(h, 0.0), 0.0))) / 9.8; vec3 c = s + v * t - vec3(0.0, 4.9 * t * t, 0.0), now = v - vec3(0.0, 9.8 * t, 0.0);
  vec4 m = viewMatrix * vec4(c, 1.0); vec2 d = (mat3(viewMatrix) * now).xy; float l = length(d); d = l > 1e-3 ? d / l : vec2(0.0, 1.0); float px = -m.z * 0.0011, k = max(0.006 + 0.008 * fract(iA.z * 7.3), px);
  vA = 0.66 * uRun * min(1.0, 0.010 / px) * step(t, end) * smoothstep(0.0, 0.05, t) * smoothstep(30.0, 18.0, -m.z); m.xy += (vec2(d.y, -d.x) * position.x * k + d * position.y * (k + l * 0.022)) * step(0.004, vA); vQ = position.xy; vP = c; gl_Position = projectionMatrix * m;
}`;
const SPRAY_FRAG = /* glsl */`
varying vec2 vQ; varying float vA; varying vec3 vP; ${VOL_GLSL}
void main() { float a = vA * (1.0 - vQ.x * vQ.x) * (1.0 - vQ.y * vQ.y); gl_FragColor = vec4(vec3(0.82, 0.95, 0.98) * (volAt(vP).rgb * uBake * 0.75 + 0.004), a); }`;
/** Fine spray that hangs over the churned water behind the wheel. */
const HAZE_VERT = /* glsl */`
attribute vec4 iA, iB; varying vec2 vQ; varying float vA; varying vec3 vP, vS; ${HEAD}
void main() {
  float now = mod(uTime, 1000.0), f = fract(now / (3.0 + 2.0 * iB.y) + iB.x), r = iA.w * (0.5 + 0.8 * f); vec3 c = iA.xyz + vec3((iB.y - 0.5) * f, 0.15 + 0.8 * f, uHub.w * (0.4 + 1.3 * f)); vec4 m = viewMatrix * vec4(c, 1.0);
  vA = 0.13 * uRun * smoothstep(0.5, 2.4, -m.z - r * 0.25) * smoothstep(0.0, 0.2, f) * (1.0 - smoothstep(0.35, 1.0, f)); vQ = position.xy; vP = c; vS = vec3(position.xy * 0.5 * r, f * 1.5) * 0.24 + iB.x * 7.0; m.xy += position.xy * r * step(0.003, vA); gl_Position = projectionMatrix * m;
}`;
const HAZE_FRAG = /* glsl */`
uniform highp sampler3D uNoise; varying vec2 vQ; varying float vA; varying vec3 vP, vS; ${VOL_GLSL}
void main() { float d = 1.0 - dot(vQ, vQ); if (d <= 0.0) discard; float n = texture(uNoise, vS).r * 0.6 + texture(uNoise, vS * 2.1).g * 0.4; gl_FragColor = vec4(vec3(0.80, 0.93, 0.96) * (min(volAt(vP).rgb * uBake, vec3(1.6)) * 0.34 + 0.003), vA * d * d * smoothstep(0.22, 0.75, n * 0.8 + d * 0.25)); }`;

/** Everything the great wheel does to the water: curtains off the rising paddles, drops, splashes and spray. */
export function makeMill(map: Texture, rich: number, out: RegionSet[]): Group {
  const W = WHEEL, group = new Group(), step = (Math.PI * 2) / W.paddles, wet = Math.acos(-W.level / W.r), r = rng(4711); group.name = 'mill';
  const box = new Box3(new Vector3(W.x - 2.2, W.y - 3.4, W.z - 5), new Vector3(W.x + 2.2, W.y + 4, W.z + 6)), ball = box.getBoundingSphere(new Sphere()), regions = touches(box.min.toArray(), box.max.toArray(), 0); regions.add('waterworks');
  const uni = { uVol: U.uVol, uVolMin: U.uVolMin, uVolInv: U.uVolInv, uTime: U.uTime, uBake: U.uBake, uGloss: U.uGloss, uNoise: U.uNoise, tFall: { value: map }, uTurn: wheelWater.turn, uSpin: wheelWater.spin, uRun: wheelWater.run, uFloor: { value: W.y + W.level }, uHub: { value: new Vector4(W.x, W.y, W.z, W.flow) }, uRim: { value: new Vector4(W.r, W.half, W.level, step) } };
  const add = (g: BufferGeometry, v: string, f: string, order: number, name: string): void => { g.boundingBox = box; g.boundingSphere = ball; const m = new Mesh(g, new ShaderMaterial({ name: `mill_${name}`, transparent: true, depthWrite: false, side: DoubleSide, uniforms: uni, vertexShader: v, fragmentShader: f })); m.name = `mill_${name}`; m.renderOrder = order; m.matrixAutoUpdate = false; group.add(m); out.push({ mesh: m, regions, box }); };
  const V: number[] = [], X: number[] = [], C = 7, R = 12; for (let k = 0; k < W.paddles; k++) for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const n = V.length / 3; V.push((i / (C - 1)) * 2 - 1, (j / (R - 1)) ** 1.3 * 0.85, k); if (i && j) X.push(n - C - 1, n - 1, n - C, n - C, n - 1, n); }
  const veil = new BufferGeometry(); veil.setAttribute('position', new BufferAttribute(new Float32Array(V.length), 3)); veil.setAttribute('aV', new BufferAttribute(new Float32Array(V), 3)); veil.setIndex(X); add(veil, VEIL_VERT, VEIL_FRAG, 3, 'veil');
  const quads = (list: number[][]): InstancedBufferGeometry => { const q = new InstancedBufferGeometry(); q.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.instanceCount = list.length; q.setAttribute('iA', new InstancedBufferAttribute(new Float32Array(list.flatMap((e) => e.slice(0, 4))), 4)); q.setAttribute('iB', new InstancedBufferAttribute(new Float32Array(list.flatMap((e) => e.slice(4, 8))), 4)); return q; };
  const drops: number[][] = []; for (let i = 0; i < 420 * rich; i++) drops.push([r() * 2 - 1, wet + 0.05 + 1.6 * r() ** 1.7, r() * step * 2, 0.84 + r() * 0.16, (r() - 0.5) * 0.5, (r() - 0.5) * 0.4, (r() - 0.3) * 0.5 * W.flow, 0]);
  for (let i = 0; i < 260 * rich; i++) { const back = r() < 0.4; drops.push([(r() * 2 - 1) * 1.15, back ? wet - 0.02 : -wet + r() * 0.05, r() * 0.25 * step + (r() < 0.5 ? step : 0), 1, (r() - 0.5) * 1.8, 0.9 + r() * 2, (back ? 0.2 + r() : r() * 1.6 - 1.1) * W.flow, 1]); }
  add(quads(drops), SPRAY_VERT, SPRAY_FRAG, 4, 'spray');
  const haze: number[][] = []; for (let i = 0; i < 9; i++) haze.push([W.x + (r() - 0.5) * 1.4, W.y + W.level, W.z + W.flow * (i < 3 ? -2.8 + r() * 0.5 : 2.2 + r() * 1.6), 0.7 + r() * 0.5, (i + r() * 0.6) / 9, r(), 0, 0]); add(quads(haze), HAZE_VERT, HAZE_FRAG, 5, 'haze');
  return group;
}
