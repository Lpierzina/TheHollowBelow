import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Sphere, Vector3, Vector4, type Texture } from 'three';
import type { FallMesh } from '../../world/falls.ts';
import { rng } from '../../world/noise.ts';
import { FALLS, WATERS, type Fall, type Water } from '../../world/layout.ts';
import { WHEEL } from '../../world/mill.ts';
import { lit, U, VOL_GLSL } from '../lit.ts';
import { STONES } from '../../world/waterSpots.ts';
import { makeDrips } from './drips.ts';
import { makeMill, wheelWater } from './mill.ts';
import { addPatch } from '../shaderPatch.ts';
import { touches, type RegionSet } from './terrain.ts';

/** Flowing, reflective surface: two scrolling noise layers for ripples, foam along the banks, body colour by view angle. */
function waterMaterial(w: Water, level: { value: number }, lands: Vector4[], stones: Vector4[], map: Texture): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: new Color(...w.color), roughness: { stream: 0.26, channel: 0.12, pool: 0.05, abyss: 0.05, fall: 0.05 }[w.kind], metalness: 0, transparent: true, opacity: w.kind === 'pool' ? 0.72 : 0.86, depthWrite: true });
  const speed = { stream: 0.55, channel: 1.5, pool: 0.02, abyss: 0.05, fall: 1 }[w.kind], scale = w.kind === 'abyss' ? 0.05 : w.kind === 'pool' ? 0.5 : 0.42;
  addPatch(m, `water:${w.kind}:${lands.length}:${stones.length}`, (s) => {
    s.uniforms.tFall = { value: map }; if (lands.length) s.uniforms.uLand = { value: lands };
    if (stones.length) s.uniforms.uStone = { value: stones };
    s.uniforms.uNoise = U.uNoise; s.uniforms.uLevel = level; s.uniforms.uRun = wheelWater.run;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vFlow = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vFlow; uniform float uLevel, uRun;${stones.length ? ` uniform vec4 uStone[${stones.length}];` : ''}${lands.length ? ` uniform vec4 uLand[${lands.length}];` : ''} uniform sampler2D tFall;`)
      .replace('#include <normal_fragment_maps>', /* glsl */`
      { float sp = ${speed.toFixed(3)} * uTime; vec2 a = vec2(vFlow.x * 1.2, vFlow.y - sp) * ${scale.toFixed(3)}, b = vec2(vFlow.x * 0.7 + 3.1, vFlow.y * 1.3 - sp * 1.35) * ${(scale * 2.3).toFixed(3)};
        float e = 0.03; float t = uTime * 0.05;
        #define WH(p, q) (texture(uNoise, vec3(p, t)).r * 0.65 + texture(uNoise, vec3(q, t * 1.7 + 0.4)).r * 0.35${w.kind === 'stream' || w.kind === 'channel' ? ' + (texture(uNoise, vec3(q * 2.7 + 0.2, t * 2.6 + 0.8)).r - 0.5) * 0.16' : ''})
        float h0 = WH(a, b), hx = WH(a + vec2(e, 0.0), b + vec2(e, 0.0)), hy = WH(a + vec2(0.0, e), b + vec2(0.0, e));
        vec2 g = vec2(h0 - hx, h0 - hy) / e * ${w.kind === 'pool' ? '0.05' : w.kind === 'abyss' ? '0.12' : w.kind === 'stream' ? '0.20' : '0.24'};
        // no ripple is steeper than water stands, and none turns its back on the eye: that would shade as a black hole
        g /= sqrt(1.0 + dot(g, g) * 5.0); vec3 up = normalize(vec3(g.x, 1.0, g.y)), eye = normalize(cameraPosition - vLitW); up = normalize(up + eye * max(0.0, 0.16 - dot(up, eye)));
        normal = normalize((viewMatrix * vec4(up, 0.0)).xyz);
        ${w.kind === 'stream' || w.kind === 'channel' ? `float edge = abs(vFlow.x) / ${(w.w / 2).toFixed(2)}; vec2 run = vec2(vFlow.x, vFlow.y - sp * 1.05); float fine = texture2D(tFall, run * vec2(0.52, 0.24)).b * 0.6 + texture2D(tFall, run * vec2(1.1, 0.62) + 0.37).b * 0.4;
        // dark where it is deep, clear over the shallows, a broken white line along the banks and, in the stream, a fleck here and there
        float bank = smoothstep(0.84, 1.0, edge + (h0 - 0.5) * 0.45), foam = bank * smoothstep(0.50, 0.78, fine + 0.12) * 0.7${w.kind === 'stream' ? ' + smoothstep(0.60, 0.74, h0) * smoothstep(0.55, 0.85, fine) * 0.45' : ''};
        diffuseColor.rgb *= mix(${w.kind === 'stream' ? '0.13, 0.62' : '0.18, 0.60'}, edge * edge); diffuseColor.a = mix(0.93, ${w.kind === 'stream' ? '0.50' : '0.80'}, smoothstep(0.55, 1.0, edge)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.78, 0.78), foam * uLevel); diffuseColor.a = mix(diffuseColor.a, 0.95, foam); roughnessFactor = mix(roughnessFactor, 0.6, foam);` : ''}
        ${lands.length ? `// where a fall comes down: a boil of white that spreads outward and breaks up
        for (int i = 0; i < ${lands.length}; i++) { vec2 d = vLitW.xz - uLand[i].xy; float R = uLand[i].z, r = length(d) / R; if (r > 2.6) continue; vec2 o = d / max(length(d), 0.05); float p0 = fract(uTime * 0.45), p1 = fract(p0 + 0.5), k = abs(p0 * 2.0 - 1.0), z = 1.1 / sqrt(R);
          float fr = mix(texture2D(tFall, (vLitW.xz - o * p0 * R * 0.8) * z * 0.5).b, texture2D(tFall, (vLitW.xz - o * p1 * R * 0.8) * z * 0.5 + 0.37).b, k), rings = 0.5 + 0.5 * sin(r * 13.0 - uTime * 7.0 + h0 * 5.0);
          float boil = smoothstep(1.5, 0.35, r + (h0 - 0.5) * 0.9), lace = boil * smoothstep(0.62 - boil * 0.55, 0.9 - boil * 0.35, fr + 0.12) + smoothstep(2.5, 1.0, r) * smoothstep(0.80, 1.0, rings) * 0.16; lace *= uLevel;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.66, 0.82, 0.83), min(lace, 1.0) * 0.9); diffuseColor.a = mix(diffuseColor.a, 0.96, min(lace, 1.0)); roughnessFactor = mix(roughnessFactor, 0.7, min(lace, 1.0)); }` : ''}
        ${stones.length ? `// it piles up against whatever stands in it, slips round the sides and closes again behind
        { float foam = 0.0; for (int i = 0; i < ${stones.length}; i++) { vec2 d = vFlow + (vec2(h0, hx + hy - h0) - 0.5) * 0.7 - uStone[i].xy, h = uStone[i].zw * 0.96; vec2 o = max(abs(d) - h, 0.0); float q = length(o); if (q > 3.2) continue;
            float collar = smoothstep(0.34, 0.02, q + (h0 - 0.5) * 0.36) * (d.y < 0.0 ? 1.0 : 0.72), tail = d.y - h.y, trail = smoothstep(0.0, 0.25, tail) * exp(-max(tail, 0.0) / (0.5 + h.x)) * smoothstep(0.30, 0.05, abs(abs(d.x) - h.x * exp(-max(tail, 0.0) * 0.55)) + (h0 - 0.5) * 0.30) * smoothstep(3.2, 2.0, q);
            foam = max(foam, max(collar, trail * 0.85)); }
          float cut = texture2D(tFall, (vFlow - vec2(0.0, sp * 0.8)) * 0.62).b * 0.55 + texture2D(tFall, (vFlow - vec2(0.0, sp * 0.8)) * 1.3 + 0.21).b * 0.45, fleck = foam * smoothstep(0.72 - foam * 0.52, 0.95 - foam * 0.35, cut + 0.10) * uLevel;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.64, 0.80, 0.80), fleck * 0.85); diffuseColor.a = mix(diffuseColor.a, 0.96, fleck); roughnessFactor = mix(roughnessFactor, 0.65, fleck); }` : ''}
        ${w.kind === 'channel' && lands.length ? `// the wheel beats the race white where its paddles go in, and drags a wake behind it
        { float down = (vLitW.z - ${WHEEL.z.toFixed(2)}) * ${WHEEL.flow.toFixed(1)}, off = abs(vLitW.x - ${WHEEL.x.toFixed(2)}), beat = 0.75 + 0.25 * sin(uTime * ${(WHEEL.speed * WHEEL.paddles).toFixed(2)});
          float wake = smoothstep(1.4, 2.7, down) * exp(-max(down - 3.0, 0.0) / 6.5) * smoothstep(1.5 + 0.04 * down, 0.3, off + (h0 - 0.5) * 0.8), dip = smoothstep(1.3, 0.2, length(vec2(down + 2.6, off * 0.8)) + (h0 - 0.5) * 0.7) * beat, churn = max(wake, dip) * uRun;
          vec2 q = vec2(off * sign(vLitW.x - ${WHEEL.x.toFixed(2)}), vFlow.y - sp * 1.15); float fr = texture2D(tFall, q * 0.45).b * 0.6 + texture2D(tFall, q * 0.95 + 0.4).b * 0.4, lace = churn * smoothstep(0.70 - churn * 0.55, 0.95 - churn * 0.35, fr + 0.10);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.64, 0.80, 0.81), min(lace, 1.0) * 0.9); diffuseColor.a = mix(diffuseColor.a, 0.96, min(lace, 1.0)); roughnessFactor = mix(roughnessFactor, 0.7, min(lace, 1.0)); }` : ''}
        ${w.kind === 'pool' ? 'float r = length(vFlow); diffuseColor.a *= smoothstep(1.0, 0.72, r + (h0 - 0.5) * 0.5);' : ''} }`);
  });
  lit(m); return m;
}
function ribbon(p: readonly (readonly [number, number, number])[], w: number): BufferGeometry {
  const P: number[] = [], T: number[] = [], I: number[] = []; let d = 0; const N = 4;
  for (let i = 0; i < p.length; i++) {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1; if (i) d += Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]);
    for (let k = 0; k <= N; k++) { const s = (k / N - 0.5) * w; P.push(p[i][0] - (dz / l) * s, p[i][1], p[i][2] + (dx / l) * s); T.push(s, d); if (i && k) { const q = i * (N + 1) + k; I.push(q - 1 - N - 1, q - N - 1, q - 1, q - N - 1, q, q - 1); } }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(T), 2)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
/** Smooth a polyline so streams bend instead of kinking. */
function curve(p: readonly (readonly [number, number, number])[], n = 6): [number, number, number][] {
  const o: [number, number, number][] = []; for (let i = 0; i + 1 < p.length; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push([0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3)) as [number, number, number]); } } o.push([...p[p.length - 1]] as [number, number, number]); return o;
}

/** Where something stands, told the way the water sees it: across the course, along it, and half its size in both directions. */
function onCourse(p: readonly (readonly [number, number, number])[], [x, z, across, along]: readonly number[]): Vector4 {
  let run = 0, near = 1e9, at = [0, 0]; for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, t = Math.max(0, Math.min(l, ((x - a[0]) * dx + (z - a[2]) * dz) / l)), ox = x - a[0] - (dx / l) * t, oz = z - a[2] - (dz / l) * t, d = Math.hypot(ox, oz); if (d < near) { near = d; at = [(-ox * dz + oz * dx) / l, run + t]; } run += l; }
  const k = across > 1.2 ? 0.78 : 1; return new Vector4(at[0], at[1], across * k, along * k); // great rocks are narrower at the water than their boxes
}

/** Everything a fall shares: its look at a moment is only a matter of when the water passed the lip. */
const TIME = 'float now = mod(uTime, 1000.0);';
const SHEET_VERT = /* glsl */`
attribute vec4 aInfo; attribute vec3 aLane; uniform highp sampler3D uNoise; uniform float uTime; uniform vec3 uOut; varying vec4 vI; varying vec3 vL, vP, vN;
void main() {
  vI = aInfo; vL = aLane; ${TIME} float t = aInfo.x, k = min(t, 3.0); vec3 n = dot(normal, uOut) < 0.0 ? -normal : normal; vN = n;
  // the outer veil hangs off the sheet; both billow, always away from the rock
  vec3 q = texture(uNoise, vec3(aLane.x * 0.21 + aLane.z * 0.4, (t - now) * 0.16, aLane.z * 0.3)).rgb;
  vec3 p = position + n * (aLane.z * (0.07 + 0.10 * k + 0.16 * aInfo.y) + (0.03 + 0.10 * k) * q.r) + vec3(uOut.z, 0.0, -uOut.x) * (q.g - 0.5) * 0.16 * k;
  vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const SHEET_FRAG = /* glsl */`
uniform sampler2D tFall; uniform highp sampler3D uNoise; uniform float uFlow, uWide; varying vec4 vI; varying vec3 vL, vP, vN; ${VOL_GLSL}
void main() {
  ${TIME} float t = vI.x, s = vL.x, foam = vI.y, veil = vL.z;
  vec3 a = texture2D(tFall, vec2(s * 0.43 + veil * 0.37, (t - now) * 1.05)).rgb, b = texture2D(tFall, vec2(s * 0.71 + 0.31 - veil * 0.2, (t - now * 0.93) * 1.6 + 0.4)).rgb;
  float froth = texture2D(tFall, vec2(s * 0.55, t * 2.6 - now * 2.2)).b, surge = texture(uNoise, vec3(s * 0.05, (t - now) * 0.21, 0.3 + veil * 0.2)).g;
  float body = a.r * 0.50 + b.r * 0.26 + b.g * 0.24, dense = body + (surge - 0.5) * 0.7;
  // clear and whole at the lip, then it tears into strands, soonest at the sides and where it is pulled wide
  float side = min(vL.y, 1.0 - vL.y) * uWide, rag = 1.0 - smoothstep(0.0, 0.10 + 0.16 * min(t, 3.0), side - (0.62 - body) * (0.25 + 0.12 * min(t, 3.0)));
  float gone = mix(0.06, 0.46, smoothstep(0.1, 2.2, t)) + clamp(vI.z - 1.15, 0.0, 2.5) * 0.20 - foam * 0.13 + rag * 0.55 + veil * 0.20 + (1.0 - uFlow) * 0.8;
  float cover = smoothstep(gone - 0.10, gone + 0.30, dense) * vI.w * smoothstep(0.0, 0.25, t) * min(1.0, uFlow * 3.0);
  float white = clamp(foam * (0.35 + 0.85 * body) + a.g * 0.16 * min(t, 1.0) + froth * foam * 0.45, 0.0, 1.0);
  float alpha = cover * mix(0.42, 0.92, white) * (1.0 - 0.45 * veil); if (alpha < 0.006) discard;
  vec3 e = volAt(vP + vN * 0.5).rgb * uBake; e /= 1.0 + 0.24 * max(e.r, max(e.g, e.b)); float relief = 0.30 + 1.05 * (a.r * 0.45 + b.g * 0.35 + a.g * 0.2) - 0.28 * (1.0 - froth) * foam;
  vec3 c = mix(vec3(0.10, 0.30, 0.33), vec3(0.70, 0.90, 0.97), white) * relief * (e * 0.68 + 0.004) + e * 0.30 * smoothstep(0.80, 0.98, a.g * 0.5 + b.r * 0.5);
  gl_FragColor = vec4(c, alpha);
}`;
/** Spray: soft clouds that rise and drift off from wherever the water strikes. */
const MIST_VERT = /* glsl */`
attribute vec4 iA, iB; uniform float uTime, uFlow; uniform vec3 uOut; varying vec2 vQ; varying float vA; varying vec3 vP, vS;
void main() {
  ${TIME} float f = fract(now / (3.4 + 2.2 * iB.y) + iB.x), r = iA.w * (0.45 + 0.75 * f); vec3 c = iA.xyz + uOut * iA.w * (0.15 + 0.55 * f) + vec3(0.0, iA.w * (0.10 + 0.55 * f * (1.0 - 0.4 * f)), 0.0) + vec3(uOut.z, 0.0, -uOut.x) * (iB.y - 0.5) * iA.w * (0.6 + 0.8 * f);
  vec4 m = viewMatrix * vec4(c, 1.0); float near = smoothstep(0.5, 2.6, -m.z - r * 0.25), w = iB.x * 6.28 + (iB.y - 0.5) * f, cs = cos(w), sn = sin(w);
  vA = iB.z * uFlow * near * smoothstep(0.0, 0.22, f) * (1.0 - smoothstep(0.35, 1.0, f)); vQ = position.xy; vP = c; vS = vec3(position.xy * 0.5 * r, f * 1.5) * 0.22 + iB.x * 7.0;
  m.xy += mat2(cs, sn, -sn, cs) * position.xy * r * step(0.004, vA); gl_Position = projectionMatrix * m;
}`;
const MIST_FRAG = /* glsl */`
uniform highp sampler3D uNoise; varying vec2 vQ; varying float vA; varying vec3 vP, vS; ${VOL_GLSL}
void main() { float d = 1.0 - dot(vQ, vQ); if (d <= 0.0) discard; float n = texture(uNoise, vS).r * 0.6 + texture(uNoise, vS * 2.1).g * 0.4, a = vA * d * d * smoothstep(0.22, 0.75, n * 0.8 + d * 0.25); gl_FragColor = vec4(vec3(0.80, 0.93, 0.96) * (min(volAt(vP).rgb * uBake, vec3(1.6)) * 0.34 + 0.003), a); }`;
/** Loose drops: thrown out by each blow, and shaken off the sheet on its way down. */
const DROP_VERT = /* glsl */`
attribute vec4 iA, iB; uniform float uTime, uFlow; varying vec2 vQ; varying float vA; varying vec3 vP;
void main() {
  ${TIME} float life = iB.w, t = fract(now / life + iA.w) * life; vec3 v = iB.xyz - vec3(0.0, 9.8 * t, 0.0), c = iA.xyz + iB.xyz * t - vec3(0.0, 4.9 * t * t, 0.0);
  vec4 m = viewMatrix * vec4(c, 1.0); vec2 d = (mat3(viewMatrix) * v).xy; float l = length(d); d = l > 1e-3 ? d / l : vec2(0.0, 1.0); float px = -m.z * 0.0011, w = max(0.005 + 0.006 * fract(iA.w * 17.0), px);
  vA = 0.62 * uFlow * min(1.0, 0.008 / px) * smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(life * 0.7, life, t)) * smoothstep(34.0, 20.0, -m.z); m.xy += (vec2(d.y, -d.x) * position.x * w + d * position.y * (w + l * 0.022)) * step(0.004, vA); vQ = position.xy; vP = c; gl_Position = projectionMatrix * m;
}`;
const DROP_FRAG = /* glsl */`
varying vec2 vQ; varying float vA; varying vec3 vP; ${VOL_GLSL}
void main() { float a = vA * (1.0 - vQ.x * vQ.x) * (1.0 - vQ.y * vQ.y); gl_FragColor = vec4(vec3(0.82, 0.95, 0.98) * (volAt(vP).rgb * uBake * 0.75 + 0.004), a); }`;

export class WaterWorld {
  readonly group = new Group(); readonly flow = { value: 0 };
  /** Where falling water strikes rock or water within earshot, and how hard. */
  readonly strikes: { fall: Fall; x: number; y: number; z: number; v: number }[] = []; private channel: Mesh | null = null; private chan: Water | null = null;
  constructor(out: RegionSet[], courses: FallMesh[], map: Texture, rich: number) {
    this.group.name = 'water';
    for (const w of WATERS) {
      let g: BufferGeometry; const line = w.kind === 'stream' ? curve(w.p) : w.p, stones = (STONES[w.id] ?? []).map((q) => onCourse(line, q)), level = w.flag ? this.flow : { value: 1 };
      if (w.kind === 'stream' || w.kind === 'channel') g = ribbon(line, w.w);
      else { const l = w.l ?? w.w; g = new PlaneGeometry(w.w * (w.kind === 'pool' ? 1.25 : 1), l * (w.kind === 'pool' ? 1.25 : 1), 1, 1); g.rotateX(-Math.PI / 2); g.translate(...w.p[0]); const uv = g.attributes.uv as BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, w.kind === 'pool' ? uv.getX(i) * 2 - 1 : uv.getX(i) * w.w, w.kind === 'pool' ? uv.getY(i) * 2 - 1 : uv.getY(i) * l); }
      // falls that come down in this water churn it up
      g.computeBoundingBox(); const b = g.boundingBox!, y = w.p[0][1] + (w.flag ? 0 : 0), lands = w.kind === 'pool' ? [] : FALLS.flatMap((f, i) => { const c = courses[i]; if (!c || Math.abs(f.bottom - y) > 0.6) return []; const last = (c.rows - 1) * c.cols, q = [0, 0, 0]; let n = 0; for (let k = 0; k < c.cols; k++) if (Math.abs(c.pos[(last + k) * 3 + 1] - f.bottom) < 0.6) { n++; q[0] += c.pos[(last + k) * 3]; q[1] += c.pos[(last + k) * 3 + 2]; } return n ? [new Vector4(q[0] / n, q[1] / n, f.w * 0.5 + (f.top[1] - f.bottom > 30 ? 4 : 0.7), 1)] : []; });
      const m = new Mesh(g, waterMaterial(w, level, lands, stones, map)); m.receiveShadow = false; m.renderOrder = 2; m.name = w.id; this.group.add(m); if (w.flag) { this.channel = m; this.chan = w; }
      const rs = touches(b.min.toArray(), b.max.toArray(), 0); rs.add(w.region); out.push({ mesh: m, regions: rs, box: b });
    }
    this.group.add(makeMill(map, rich, out), makeDrips(out));
    FALLS.forEach((f, i) => { if (courses[i]) this.fall(f, courses[i], map, rich, out, i); });
  }
  private fall(f: Fall, c: FallMesh, map: Texture, rich: number, out: RegionSet[], no: number): void {
    const { cols: C, rows: R, pos, info } = c, a = (f.yaw * Math.PI) / 180, away = new Vector3(Math.sin(a), 0, Math.cos(a)), flow = f.flag ? this.flow : { value: 1 }, n = C * R, g = new BufferGeometry(), P = new Float32Array(n * 6), I = new Float32Array(n * 8), L = new Float32Array(n * 6), X: number[] = [];
    for (let l = 0; l < 2; l++) for (let r = 0; r < R; r++) for (let k = 0; k < C; k++) { const s = r * C + k, o = l * n + s; P.set(pos.subarray(s * 3, s * 3 + 3), o * 3); I.set(info.subarray(s * 4, s * 4 + 4), o * 4); I[o * 4 + 3] *= Math.min(1, (R - 1 - r) / 3); L.set([(k / (C - 1) - 0.5) * f.w + no * 3.7, k / (C - 1), l], o * 3); if (r && k) X.push(o - C - 1, o - 1, o - C, o - C, o - 1, o); }
    g.setAttribute('position', new BufferAttribute(P, 3)); g.setAttribute('aInfo', new BufferAttribute(I, 4)); g.setAttribute('aLane', new BufferAttribute(L, 3)); g.setIndex(X); g.computeVertexNormals(); g.computeBoundingBox(); const box = g.boundingBox!.clone().expandByScalar(1.5); g.boundingSphere = box.getBoundingSphere(new Sphere());
    const uni = { uVol: U.uVol, uVolMin: U.uVolMin, uVolInv: U.uVolInv, uTime: U.uTime, uBake: U.uBake, uGloss: U.uGloss, uNoise: U.uNoise, uFlow: flow, tFall: { value: map }, uWide: { value: f.w }, uOut: { value: away } }, regions = touches(box.min.toArray(), box.max.toArray(), 0); regions.add(f.region);
    const add = (geo: BufferGeometry, v: string, p: string, order: number, name: string): void => { const m = new Mesh(geo, new ShaderMaterial({ name: `fall_${name}`, transparent: true, depthWrite: false, side: DoubleSide, uniforms: uni, vertexShader: v, fragmentShader: p })); m.name = `${f.id}_${name}`; m.renderOrder = order; m.matrixAutoUpdate = false; this.group.add(m); out.push({ mesh: m, regions, box }); };
    add(g, SHEET_VERT, SHEET_FRAG, 3, 'sheet');
    // spray and drops, from the same places every time
    const rnd = rng(911 + no * 13), H = c.hits, clouds: number[][] = [], drops: number[][] = [], tall = f.top[1] - f.bottom > 30, side = [away.z, -away.x];
    for (let h = 0; h < H.length; h += 5) { const [x, y, z, v, room] = H.subarray(h, h + 5), deep = tall && y < f.bottom + 3; if (!deep && v > 4) this.strikes.push({ fall: f, x, y, z, v }); const r = deep ? 5.5 : Math.min(room * 1.15, 0.5 + v * 0.16), N = deep ? 3 : r > 1 ? 3 : 2; for (let k = 0; k < N; k++) clouds.push([x + side[0] * (rnd() - 0.5) * r * 0.6, y, z + side[1] * (rnd() - 0.5) * r * 0.6, r * (0.75 + rnd() * 0.5), (k + rnd() * 0.6) / N, rnd(), Math.min(0.42, (deep ? 0.34 : 0.10 + v * 0.018)), 0]); if (!deep) for (let k = 0; k < 14 * rich; k++) { const u = 0.25 + v * 0.10; drops.push([x + side[0] * (rnd() - 0.5) * 0.8, y + 0.05, z + side[1] * (rnd() - 0.5) * 0.8, rnd(), away.x * u * (0.5 + rnd() * 1.3) + side[0] * (rnd() - 0.5) * u * 1.8, u * (0.8 + rnd() * 1.6), away.z * u * (0.5 + rnd() * 1.3) + side[1] * (rnd() - 0.5) * u * 1.8, 0.45 + rnd() * 0.6]); } }
    for (let k = 0; k < 60 * rich * Math.min(1.5, (f.top[1] - f.bottom) / 30); k++) { const r = Math.floor((0.12 + rnd() * 0.6) * R), q = r * C + Math.floor(rnd() * C), b = Math.min(n - 1, q + C), dt = Math.max(0.02, info[b * 4] - info[q * 4]); drops.push([pos[q * 3] + away.x * 0.25, pos[q * 3 + 1], pos[q * 3 + 2] + away.z * 0.25, rnd(), away.x * (0.2 + rnd() * 0.7) + side[0] * (rnd() - 0.5) * 0.9, (pos[b * 3 + 1] - pos[q * 3 + 1]) / dt * 0.75, away.z * (0.2 + rnd() * 0.7) + side[1] * (rnd() - 0.5) * 0.9, 0.5 + rnd() * 0.5]); }
    for (const [list, v, p, order, name] of [[clouds, MIST_VERT, MIST_FRAG, 5, 'mist'], [drops, DROP_VERT, DROP_FRAG, 4, 'drops']] as const) {
      if (!list.length) continue; const q = new InstancedBufferGeometry(); q.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.instanceCount = list.length;
      q.setAttribute('iA', new InstancedBufferAttribute(new Float32Array(list.flatMap((e) => e.slice(0, 4))), 4)); q.setAttribute('iB', new InstancedBufferAttribute(new Float32Array(list.flatMap((e) => e.slice(4, 8))), 4)); q.boundingBox = box; q.boundingSphere = g.boundingSphere; add(q, v, p, order, name);
    }
  }
  /** Raises the channel once the sluice opens. */
  update(running: boolean, dt: number): void {
    const f = this.flow; f.value += ((running ? 1 : 0) - f.value) * Math.min(1, dt * 0.45); if (this.channel && this.chan) { this.channel.position.y = (this.chan.off ?? 0) * (1 - f.value); this.channel.visible = f.value > 0.02 || !running; }
  }
}
