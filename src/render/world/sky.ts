import { BackSide, BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { SUN_DIR } from '../../world/light.ts';
import { noise3, rng } from '../../world/noise.ts';
import { rock } from '../../world/sdf.ts';
import type { TerrainChunk } from '../../world/terrain.ts';
import { lit, U } from '../lit.ts';
import { addPatch } from '../shaderPatch.ts';
import { tuft } from './foliage.ts';
import type { MaterialLibrary } from '../materials.ts';

/** Low evening sky over the valley: haze, layered cloud, a sinking sun. */
export function makeSky(): Mesh {
  const m = new ShaderMaterial({ side: BackSide, depthWrite: false, depthTest: true, fog: false, uniforms: { uSun: { value: new Vector3(...SUN_DIR).normalize() }, uNoise: U.uNoise, uTime: U.uTime },
    vertexShader: 'uniform vec3 uSun; varying vec3 vD, vE, vS; void main() { vD = position; vE = mat3(viewMatrix) * position; vS = mat3(viewMatrix) * uSun; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */`precision highp float; uniform vec3 uSun; uniform highp sampler3D uNoise; uniform float uTime; varying vec3 vD, vE, vS;
    void main() { vec3 d = normalize(vD); float h = max(d.y, 0.0), mu = max(dot(d, uSun), 0.0);
      vec3 c = mix(vec3(0.86, 0.50, 0.27), vec3(0.30, 0.36, 0.46), smoothstep(0.0, 0.22, h)); c = mix(c, vec3(0.075, 0.13, 0.24), smoothstep(0.12, 0.8, h));
      c = mix(c, c * vec3(0.55, 0.7, 0.95), smoothstep(0.3, -0.8, dot(d.xz, uSun.xz)));
      c += vec3(1.0, 0.55, 0.24) * (pow(mu, 6.0) * 0.32 + pow(mu, 60.0) * 0.9);
      // the disc is measured on the picture, not on the sky, so a wide view does not pull it into an egg near the edge
      if (vS.z < -0.05 && vE.z < 0.0) c += vec3(1.0, 0.55, 0.24) * 14.0 * smoothstep(0.0346, 0.0200, length(vE.xy / vE.z - vS.xy / vS.z));
      if (d.y > 0.01) { vec2 p = d.xz / (d.y + 0.16); float t = uTime * 0.0012;
        float n = texture(uNoise, vec3(p * 0.16 + t, 0.1)).r * 0.6 + texture(uNoise, vec3(p * 0.43 + t * 1.6, 0.6)).r * 0.28 + texture(uNoise, vec3(p * 1.3, 0.3)).r * 0.12;
        float cl = smoothstep(0.49, 0.72, n) * smoothstep(0.02, 0.16, d.y); vec3 lit = mix(vec3(0.20, 0.21, 0.28), vec3(1.15, 0.62, 0.36), pow(mu, 2.0) * 0.8 + 0.18) * (0.65 + (n - 0.5)); c = mix(c, lit, cl * 0.78); }
      gl_FragColor = vec4(c, 1.0); }` });
  const s = new Mesh(new SphereGeometry(500, 32, 20), m); s.frustumCulled = false; s.renderOrder = -10; s.name = 'sky'; return s;
}

/** Far slopes: broken rock, dark forest low down and thin snow high up, lit by the evening sun and lost in haze with distance. */
function farSlope(haze: number, snowAt: number, near = false): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ vertexColors: !near, side: 2 }); addPatch(m, `slope:${haze}:${snowAt}:${near ? 1 : 0}`, (s) => { s.uniforms.uNoise = U.uNoise;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFar, vFarN;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vFar = position; vFarN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFar, vFarN; uniform highp sampler3D uNoise;').replace('#include <color_fragment>', /* glsl */`
      { vec3 P = vFar, n = normalize(cross(dFdx(P), dFdy(P))); if (dot(n, P - cameraPosition) > 0.0) n = -n; vec3 a = texture(uNoise, P * vec3(0.011, 0.007, 0.011)).rgb, b = texture(uNoise, P * vec3(0.041, 0.024, 0.041)).rgb, c = texture(uNoise, P * vec3(0.13, 0.08, 0.13)).rgb;
        float rough = a.r * 0.5 + b.r * 0.32 + c.r * 0.18; ${near ? `vec3 e = texture(uNoise, P * vec3(0.43, 0.21, 0.43)).rgb, sm = normalize(vFarN); rough = a.r * 0.34 + b.r * 0.24 + c.r * 0.22 + e.r * 0.20; n = normalize(mix(n, sm, 0.55)); vec3 bn = normalize(n + (b - 0.5) * 0.35 + (c - 0.5) * 0.75 + (e - 0.5) * 0.85);` : 'vec3 bn = normalize(n + (vec3(b.r, b.g, b.b) - 0.5) * 1.5 + (vec3(c.r, c.g, c.b) - 0.5) * 1.1);'} float sun = max(dot(bn, vec3(${new Vector3(...SUN_DIR).normalize().toArray().map((v) => v.toFixed(4)).join(', ')})), 0.0);
        vec3 rock = mix(vec3(0.105, 0.098, 0.096), vec3(0.24, 0.215, 0.19), smoothstep(0.3, 0.7, rough)) * (0.6 + 0.7 * smoothstep(0.32, 0.6, b.g)), wood = vec3(0.035, 0.052, 0.034) * (0.6 + 0.9 * c.r); float up = n.y + (${near ? 'c.r * 0.5 + e.r * 0.5' : 'b.r'} - 0.5) * 0.7;
        ${near ? `{ float lie = P.y * 0.30 + (P.x * 0.05 + P.z * 0.03) + (b.g - 0.5) * 2.4 + (c.g - 0.5) * 0.9, q = fract(lie), hb = fract(sin(floor(lie) * 12.9898) * 43758.5453); rock *= mix(0.72, 1.18, mix(hb, fract(sin((floor(lie) + 1.0) * 12.9898) * 43758.5453), smoothstep(0.8, 1.0, q))) * (1.0 - 0.45 * smoothstep(0.84, 0.94, q) * smoothstep(1.0, 0.95, q)); rock *= 0.62 + 0.76 * smoothstep(0.30, 0.66, e.g * 0.55 + c.b * 0.45); }` : ''}
        vec3 k = mix(rock, wood, smoothstep(0.32, 0.6, up + (18.0 - P.y) * 0.012) * smoothstep(${(snowAt - 20).toFixed(1)}, ${(snowAt - 60).toFixed(1)}, P.y + (a.g - 0.5) * 40.0)); k = mix(k, vec3(0.62, 0.66, 0.74), smoothstep(${snowAt.toFixed(1)}, ${(snowAt + 24).toFixed(1)}, P.y + (b.g - 0.5) * 34.0${near ? ' + (c.b - 0.5) * 46.0 + (e.b - 0.5) * 22.0 + n.y * 14.0 - 8.0' : ''}) * smoothstep(0.12, 0.42, up));
        diffuseColor.rgb = k * (vec3(0.52, 0.62, 0.86) * (0.55 + 0.35 * n.y) + vec3(3.0, 1.75, 0.95) * sun); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40, 0.33, 0.33), clamp(${haze.toFixed(2)} + smoothstep(30.0, -40.0, P.y) * 0.45, 0.0, 0.95)); }`); }); return m;
}
/** Ridge silhouettes around the valley, so the village sits somewhere real. */
export function makeMountains(): Group {
  const g = new Group(); g.name = 'mountains';
  for (const [r, base, amp, col, seed] of [[210, -46, 70, [0.105, 0.115, 0.135], 1], [330, -50, 118, [0.19, 0.185, 0.21], 5], [470, -54, 168, [0.32, 0.27, 0.27], 9]] as const) {
    const n = 220, rows = 7, P: number[] = [], C: number[] = [], I: number[] = [];
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); let h = 0, f = 1.6, w = 1; for (let o = 0; o < 5; o++) { h += (1 - Math.abs(noise3(x * f + seed, seed * 1.7, z * f)) * 2) * w; f *= 2.1; w *= 0.48; }
      h = base + amp * Math.max(0.12, 0.42 + h * 0.36); const east = Math.max(0, x); h -= east * amp * 0.34;
      for (let k = 0; k <= rows; k++) { const t = k / rows, y = base - 30 + (h - base + 30) * t, j = noise3(x * 9 + k, k * 0.7, z * 9) * 7 * (1 - t); P.push(x * (r - (1 - t) * 60 + j), y, z * (r - (1 - t) * 60 + j) + 60); const s = 0.8 + 0.4 * noise3(x * 14, k, z * 14), haze = Math.pow(1 - t, 1.5) * 0.7; C.push(col[0] * s + haze * 0.34, col[1] * s + haze * 0.25, col[2] * s + haze * 0.21); if (i && k) { const q = i * (rows + 1) + k; I.push(q - 1, q, q - rows - 2, q, q - rows - 1, q - rows - 2); } } }
    const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); geo.setAttribute('color', new BufferAttribute(new Float32Array(C), 3)); geo.setIndex(I);
    const m = new Mesh(geo, farSlope(r < 250 ? 0.3 : r < 400 ? 0.55 : 0.76, r < 250 ? 60 : r < 400 ? 62 : 70)); m.frustumCulled = false; m.renderOrder = -5; g.add(m);
  }
  // the massif the mine is cut into, rising behind the cliff
  { const n = 300, rows = 64, P = new Float32Array((n + 1) * (rows + 1) * 3), I: number[] = [];
    // ridges on ridges: each finer one is strong where the one before it stands out, so crests are sharp and the hollows between them smooth
    const crag = (x: number, z: number): number => { const wx = x + noise3(x * 0.013, 8.8, z * 0.013) * 16, wz = z + noise3(x * 0.013, 2.6, z * 0.013) * 16; let h = 0, f = 0.011, w = 1, k = 1; for (let o = 0; o < 7; o++) { let v = 1 - Math.abs(noise3(wx * f + 4, 3.3 + o * 1.7, wz * f)) * 1.9; v *= Math.abs(v); h += v * w * (o ? k : 1); k = Math.max(0.15, Math.min(1, v * 1.5)); f *= 2.07; w *= 0.47; } return h; };
    for (let i = 0; i <= n; i++) for (let k = 0; k <= rows; k++) { const x = (i / n - 0.5) * 420, t = k / rows, z = 6 - t * 150, h = crag(x, z) + 0.02 + 0.45 * Math.exp(-(((x + 14) / 34) ** 2)) * t;
      // beside the cliff the slope runs on down to the valley, or its lower edge would hang in the sky
      const side = Math.max(0, Math.min(1, (Math.abs(x) - 34) / 46)), end = Math.max(0, (Math.abs(x) - 120) / 90), y = 24 + (1 - Math.exp(-t * 2.6)) * (72 + h * 37) * (1 - 0.55 * Math.min(1, Math.abs(x) / 210) ** 2) - 84 * side * Math.pow(1 - t, 5) - 150 * end * end, q = i * (rows + 1) + k; P.set([x, y, z], q * 3); if (i && k) I.push(q - 1, q, q - rows - 2, q, q - rows - 1, q - rows - 2); }
    const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(P, 3)); geo.setIndex(I); geo.computeVertexNormals(); const nrm = geo.attributes.normal as BufferAttribute; for (let i = 0; i < nrm.count; i++) if (nrm.getY(i) < 0) nrm.setXYZ(i, -nrm.getX(i), -nrm.getY(i), -nrm.getZ(i));
    const m = new Mesh(geo, farSlope(0.16, 84, true)); m.frustumCulled = false; m.renderOrder = -4; g.add(m); }
  // forested valley floor far below the eastern drop
  { const n = 96, rows = 14, P: number[] = [], C: number[] = [], I: number[] = []; for (let i = 0; i <= n; i++) for (let k = 0; k <= rows; k++) { const a = (i / n) * Math.PI * 2, t = k / rows, r = 40 + t * t * 440, x = Math.sin(a) * r + 30, z = Math.cos(a) * r + 60; const q = noise3(x * 0.02, 1.1, z * 0.02), s = 0.7 + 0.5 * noise3(x * 0.09, 5, z * 0.09), haze = Math.min(1, t * 1.15); P.push(x, -47 + q * 7, z); C.push(0.05 * s * (1 - haze) + 0.33 * haze, 0.075 * s * (1 - haze) + 0.265 * haze, 0.05 * s * (1 - haze) + 0.24 * haze); if (i && k) { const w = i * (rows + 1) + k; I.push(w - 1, w, w - rows - 2, w, w - rows - 1, w - rows - 2); } }
    const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); geo.setAttribute('color', new BufferAttribute(new Float32Array(C), 3)); geo.setIndex(I); const m = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, side: 2 })); m.frustumCulled = false; m.renderOrder = -6; g.add(m); }
  return g;
}

/** Wind-blown meadow grass, seeded on the terrain triangles the bake marked as grass. */
export function makeGrass(chunks: TerrainChunk[], count: number, lib: MaterialLibrary): Group {
  const r = rng(404), spots: number[] = [], col = new Color(), pts: { a: number; c: TerrainChunk; i: number }[] = []; let area = 0;
  for (const c of chunks) { if (!c.surface || c.far) continue; for (let i = 0; i < c.indices.length; i += 3) { const a = c.indices[i], b = c.indices[i + 1], d = c.indices[i + 2], w = (c.weights[a * 4 + 2] + c.weights[b * 4 + 2] + c.weights[d * 4 + 2]) / 765, z = c.positions[a * 3 + 2], x = c.positions[a * 3]; if (w < 0.55 || z < 26 || z > 104 || Math.abs(x) > 44 || c.normals[a * 4 + 1] < 88) continue;
    const p = c.positions, ux = p[b * 3] - p[a * 3], uz = p[b * 3 + 2] - p[a * 3 + 2], vx = p[d * 3] - p[a * 3], vz = p[d * 3 + 2] - p[a * 3 + 2]; area += Math.abs(ux * vz - uz * vx) / 2; pts.push({ a: area, c, i }); } }
  for (let k = 0; k < count && pts.length; k++) { const t = r() * area; let lo = 0, hi = pts.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (pts[m].a < t) lo = m + 1; else hi = m; } const { c, i } = pts[lo]; let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const p = c.positions, [a, b, d] = [c.indices[i], c.indices[i + 1], c.indices[i + 2]], q = [0, 1, 2].map((s) => p[a * 3 + s] + (p[b * 3 + s] - p[a * 3 + s]) * u + (p[d * 3 + s] - p[a * 3 + s]) * v); if (noise3(q[0] * 0.16, 7.7, q[2] * 0.16) < -0.16 && r() < 0.8) continue; spots.push(...q); }
  // one clump: nine bent blades
  const P: number[] = [], N: number[] = [], C: number[] = [], I: number[] = [], g = new BufferGeometry();
  for (let b = 0; b < 9; b++) { const a = r() * 6.283, d = r() * 0.16, bx = Math.cos(a) * d, bz = Math.sin(a) * d, h = 0.2 + r() * 0.3, lean = 0.08 + r() * 0.16, w = 0.011 + r() * 0.008, f = r() * 6.283, fx = Math.cos(f), fz = Math.sin(f), o = P.length / 3; for (let k = 0; k <= 3; k++) { const t = k / 3, y = h * t, l = lean * t * t, ww = w * (1 - t * 0.92); for (const s of [-1, 1]) { P.push(bx + fx * l - fz * ww * s, y, bz + fz * l + fx * ww * s); N.push(fx * 0.3, 0.95, fz * 0.3); const v = 0.3 + 0.75 * t; C.push(v, v, v, Math.min(1, t * h * 2.4)); } if (k) { const q = o + k * 2; I.push(q - 2, q - 1, q, q - 1, q + 1, q); } } }
  g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(N), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(C), 4)); g.setIndex(I);
  const m = new MeshStandardMaterial({ vertexColors: true, color: 0xffffff, roughness: 0.85, metalness: 0, side: 2 }); addPatch(m, 'blade', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);'); }); lit(m, { wind: 0.55 });
  const n = spots.length / 3, im = new InstancedMesh(g, m, n), M = new Matrix4(), Q = new Quaternion(), S = new Vector3(), T = new Vector3(), Y = new Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) { const s = 0.75 + r() * 0.75; M.compose(T.set(spots[i * 3], spots[i * 3 + 1] - 0.03, spots[i * 3 + 2]), Q.setFromAxisAngle(Y, r() * 6.283), S.set(s, s * (0.8 + r() * 0.5), s)); im.setMatrixAt(i, M); const k = noise3(spots[i * 3] * 0.09, 2.2, spots[i * 3 + 2] * 0.09); im.setColorAt(i, col.setRGB(0.10 + k * 0.05 + r() * 0.03, 0.125 + k * 0.025 + r() * 0.03, 0.042 + r() * 0.015)); }
  // blades up close, and cards of meadow between them for the mass of it
  const n2 = Math.floor(n * 0.8), cards = new InstancedMesh(tuft(), lib.get('foliage'), n2); for (let i = 0; i < n2; i++) { const o = i * 3, s = 0.65 + r() * 0.7; M.compose(T.set(spots[o] + (r() - 0.5) * 0.8, spots[o + 1] - 0.05, spots[o + 2] + (r() - 0.5) * 0.8), Q.setFromAxisAngle(Y, r() * 6.283), S.set(s, s * (0.55 + r() * 0.6), s)); cards.setMatrixAt(i, M); const k = noise3(spots[o] * 0.07, 5.2, spots[o + 2] * 0.07), v = 0.62 + r() * 0.25; cards.setColorAt(i, col.setRGB(v * (1 + k * 0.35), v, v * (0.82 - k * 0.2))); }
  const g2 = new Group(); g2.name = 'grass'; for (const x of [im, cards]) { x.receiveShadow = true; x.castShadow = false; x.frustumCulled = false; g2.add(x); } return g2;
}

/** The lost city across the chasm: terraces of towers with lights still burning. Only ever seen from a distance. */
export function makeCity(lib: MaterialLibrary): Group {
  const g = new Group(); g.name = 'city'; const r = rng(1312), stone = new MeshStandardMaterial({ color: 0x46545a, roughness: 0.9 });
  addPatch(stone, 'city', (s) => { s.uniforms.uTime = U.uTime;
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
    { vec3 wn = inverseTransformDirection(normalize(vNormal), viewMatrix); if (abs(wn.y) < 0.4) { vec2 q = vec2(abs(wn.x) > abs(wn.z) ? vLitW.z : vLitW.x, vLitW.y); vec2 c = floor(q / vec2(1.15, 1.9)), f = fract(q / vec2(1.15, 1.9)); float h = fract(sin(dot(c, vec2(12.9898, 78.233)) + floor(vLitW.x * 0.12) * 3.1) * 43758.5453);
      float w = step(0.34, f.x) * step(f.x, 0.66) * step(0.25, f.y) * step(f.y, 0.62 + 0.16 * (1.0 - abs(f.x - 0.5) * 6.0)); vec3 k = h > 0.9 ? vec3(1.0, 0.62, 0.28) : vec3(0.22, 0.95, 0.72); totalEmissiveRadiance += k * w * step(0.58, h) * (1.4 + 1.2 * h) * (0.85 + 0.15 * sin(uTime * (0.5 + h) + h * 40.0)); diffuseColor.rgb *= 1.0 - 0.5 * w; diffuseColor.rgb *= 0.82 + 0.18 * step(0.08, f.y); } }`); });
  lit(stone); void lib;
  const box = new BoxGeometry(1, 1, 1), cone = new ConeGeometry(0.62, 1, 8), cyl = new CylinderGeometry(0.5, 0.56, 1, 10), B: Matrix4[] = [], K: Matrix4[] = [], Y: Matrix4[] = [], Q = new Quaternion(), up = new Vector3(0, 1, 0);
  const add = (l: Matrix4[], x: number, y: number, z: number, sx: number, sy: number, sz: number, a = 0) => { l.push(new Matrix4().compose(new Vector3(x, y + sy / 2, z), Q.setFromAxisAngle(up, a), new Vector3(sx, sy, sz))); };
  for (let i = 0; i < 90; i++) {
    const x = -103 - r() * 44, z = -132 + (r() - 0.5) * 36; if (rock(x, -30, z) > -1.5) continue; const back = (-x - 103) / 44, base = -62, top = -50 + back * 22 + r() * 13, w = 3 + r() * 3.4, d = 3 + r() * 3.4, a = (r() - 0.5) * 0.24;
    if (r() < 0.62) { add(B, x, base, z, w, top - base, d, a); add(B, x, top, z, w + 0.5, 0.5, d + 0.5, a); if (r() < 0.6) { const h = 2 + r() * 5; add(B, x, top + 0.5, z, w * 0.62, h, d * 0.62, a); add(K, x, top + 0.5 + h, z, w * 0.72, 2 + r() * 3.4, d * 0.72, a); } else add(K, x, top + 0.5, z, w * 1.1, 1.6 + r() * 2.4, d * 1.1, a); }
    else { const q = 2.4 + r() * 2; add(Y, x, base, z, q, top + 5 - base, q); add(Y, x, top + 5, z, q * 1.24, 0.6, q * 1.24); add(K, x, top + 5.6, z, q * 1.1, 3.4 + r() * 4, q * 1.1); }
  }
  for (let i = 0; i < 6; i++) { const y = -46 + i * 4.6, x = -108 - i * 6.2; add(B, x, y - 1, -132, 2.4, 1, 30 - i * 2); for (let k = -3; k <= 3; k++) add(B, x, y - 14, -132 + k * 4.4, 1.2, 13, 1.2); }
  for (const [geo, l] of [[box, B], [cone, K], [cyl, Y]] as const) { const im = new InstancedMesh(geo, stone, l.length); l.forEach((m, i) => im.setMatrixAt(i, m)); im.computeBoundingSphere(); g.add(im); }
  return g;
}
