import { BufferAttribute, BufferGeometry, Group, InterleavedBuffer, InterleavedBufferAttribute, Mesh, MeshStandardMaterial, Sphere, Vector3, Vector4, Box3 } from 'three';
import type { DataArrayTexture } from 'three';
import { BASALT_GLSL, CROWN, FLOW, WIDE } from '../../world/basalt.ts';
import { COURT, EYE, FORGE, HALL, ORRERY, SANCTUM, WATCHERS, type Round } from '../../world/built.ts';
import { REGIONS, type RegionId } from '../../world/layout.ts';
import { SEAMS } from '../../world/seams.ts';
import type { TerrainChunk } from '../../world/terrain.ts';
import { lit, U } from '../lit.ts';
import { addPatch } from '../shaderPatch.ts';

/** Array layers, in the order the bake writes vertex weights. */
export const TERRAIN_SETS = ['rock_cave', 'gravel', 'masonry', 'paving', 'rock_cliff', 'dirt_path', 'grass', 'cobble'];

/** Layers 0 and 2 are walls (triplanar, two strongest axes), 1 and 3 are floors (projected from above). */
const GLSL = /* glsl */`
uniform highp sampler2DArray tCol, tNrm; uniform sampler2D uDetail; uniform float uBaseL; uniform vec4 uTile; uniform float uGrass;
varying vec4 vW; varying float vWet, vAO; varying vec3 vN0; uniform vec4 uSeam[${SEAMS.length}]; uniform vec3 uSeamC[${SEAMS.length}];
float hash2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
struct Sm { vec4 c; vec4 n; };
void tap(inout vec3 alb, inout float rough, inout vec3 nn, inout float ao, inout float metal, inout float sum, vec2 uv, vec2 dx, vec2 dy, float layer, float w, vec3 axU, vec3 axV) {
  vec4 c = textureGrad(tCol, vec3(uv, layer), dx, dy), n = textureGrad(tNrm, vec3(uv, layer), dx, dy);
  float k = w * (0.25 + n.z * n.z); // crevices give way first, so blends follow the stones
  vec2 t = n.xy * 2.0 - 1.0;
  alb += c.rgb * c.rgb * k; rough += c.a * k; ao += n.z * k; metal += n.w * k; nn += (axU * t.x + axV * t.y) * k; sum += k;
}
// the same, but every stretch of wall takes its own piece of the texture, half of them mirrored: no two look alike and nothing lines up
void tapv(inout vec3 alb, inout float rough, inout vec3 nn, inout float ao, inout float metal, inout float sum, vec2 uv, vec2 dx, vec2 dy, float layer, float w, vec3 axU, vec3 axV, float pick) {
  float i = floor(pick), m = smoothstep(0.36, 0.64, pick - i);
  for (int q = 0; q < 2; q++) { float j = i + float(q), v = w * (q == 0 ? 1.0 - m : m); if (v < 0.03) continue; vec3 h = fract(sin(vec3(j * 12.9898, j * 78.233, j * 37.719)) * 43758.5453); vec2 s = vec2(h.z > 0.5 ? 1.0 : -1.0, 1.0); tap(alb, rough, nn, ao, metal, sum, uv * s + h.xy, dx * s, dy * s, layer, v, axU * s.x, axV); }
}
`;
const f1 = (v: number): string => v.toFixed(3), halls: Round[] = [{ ...HALL, r: 0.02, dome: 1.2 }, FORGE, COURT, SANCTUM];
/** The halls of the engineers, as the picture needs them: which one a point is in, the way round a wall with rounded corners, and their letters. */
const HALL_GLSL = /* glsl */`
${halls.map((h, i) => `const vec4 HA${i + 1} = vec4(${[h.x, h.z, h.hx, h.hz].map(f1).join(', ')}), HB${i + 1} = vec4(${[h.r, h.y, h.h, h.dome].map(f1).join(', ')});`).join('\n')}
const float EYE_STEP = ${f1(EYE.step)}, EYE_UP = ${f1(EYE.up)}; const vec2 ORRERY = vec2(${f1(ORRERY.x)}, ${f1(ORRERY.z)}); const vec4 WATCH_AT[8] = vec4[8](${WATCHERS.map((q) => `vec4(${[q.x, q.z, q.nx, q.nz].map(f1).join(', ')})`).join(', ')});
bool inHall(vec3 p, vec4 a, vec4 b, float out_) { vec2 q = abs(p.xz - a.xy) - a.zw; return max(q.x, q.y) < out_ && p.y > b.y - 0.8 && p.y < b.y + b.z + b.w + 1.8; }
int hallAt(vec3 p) { return p.z > -125.0 ? (inHall(p, HA1, HB1, 1.1) ? 1 : 0) : p.z > -172.0 ? (inHall(p, HA2, HB2, 0.9) ? 2 : 0) : inHall(p, HA3, HB3, 1.9) ? 3 : inHall(p, HA4, HB4, 1.0) ? 4 : 0; }
float roundabout(vec2 q, vec2 c, vec2 hw, float r) { float s0 = hw.y - r, s = c.x > 0.0 && c.y > 0.0 ? s0 + r * atan(c.y, c.x) : c.x > c.y ? abs(q.y) : s0 + r * 1.5707963 + hw.x - r - abs(q.x); return q.x * q.y > 0.0 ? s : -s; }
float stroke(vec2 p, vec2 a, vec2 b, float aa) { vec2 d = b - a, q = p - a; return smoothstep(0.050 + aa, 0.050 - aa, length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0))); }
// panes of thin stone in rows, set in lead: how much light comes through
float leaded(vec2 p, float px) { vec2 c = p / vec2(0.40, 0.58); c.x += 0.5 * mod(floor(c.y), 2.0); vec2 f = (0.5 - abs(fract(c) - 0.5)) * vec2(0.40, 0.58); return mix(smoothstep(0.012, 0.030 + px, min(f.x, f.y)), 0.85, smoothstep(0.03, 0.12, px)); }
// one letter in every square of side 1: a stem, and strokes that leave it
float runes(vec2 p, float aa) { vec2 i = floor(p), f = fract(p); float h = hash2(i), h2 = hash2(i + 11.3), h3 = hash2(i + 23.9), x = h < 0.5 ? 0.34 : 0.64, o = h < 0.5 ? 0.72 : 0.26; if (h3 > 0.93) return 0.0; aa = max(aa, 0.02); float n = stroke(f, vec2(x, 0.14), vec2(x, 0.86), aa);
  n = max(n, stroke(f, vec2(x, h2 < 0.5 ? 0.86 : 0.62), vec2(o, h2 < 0.3 ? 0.62 : 0.80), aa)); if (h2 > 0.25) n = max(n, stroke(f, vec2(x, 0.50), vec2(o, h3 < 0.5 ? 0.34 : 0.58), aa)); if (h3 > 0.45) n = max(n, stroke(f, vec2(x, 0.14), vec2(o, h > 0.25 ? 0.30 : 0.14), aa)); return n * smoothstep(0.34, 0.12, aa); }`;

export function terrainMaterial(arr: { col: DataArrayTexture; nrm: DataArrayTexture }, surface: boolean, rich: boolean): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 1, metalness: 0 }); m.name = surface ? 'terrain_surface' : 'terrain_cave';
  const uni = { tCol: { value: arr.col }, tNrm: { value: arr.nrm }, uBaseL: { value: surface ? 4 : 0 }, uTile: { value: surface ? new Vector4(6, 2, 2.2, 2) : new Vector4(2.9, 2, 2.4, 2.4) }, uGrass: { value: surface ? 1 : 0 }, uSeam: { value: SEAMS.map((q) => new Vector4(...q.p, q.r)) }, uSeamC: { value: SEAMS.map((q) => new Vector3(...q.c)) } };
  addPatch(m, `terrain:${rich ? 1 : 0}`, (s) => {
    Object.assign(s.uniforms, uni); s.uniforms.uNoise = U.uNoise; s.uniforms.uDetail = U.uDetail;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aW; attribute float aWet, aAO; varying vec4 vW; varying float vWet, vAO; varying vec3 vN0;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = aW; vWet = aWet; vAO = aAO; vN0 = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GLSL}\n${BASALT_GLSL}\n${HALL_GLSL}\n float tRough, tAO; vec3 tN, tGlow;`)
      .replace('#include <map_fragment>', /* glsl */`
      vec3 P = vLitW, N0 = normalize(vN0), dPx = dFdx(P), dPy = dFdy(P);
      vec3 an = abs(N0), bw = pow(an, vec3(4.0)); bw /= bw.x + bw.y + bw.z;
      vec4 w = max(vW, 0.0); w /= max(dot(w, vec4(1.0)), 1e-3);
      // floors are projected from above; where one climbs into a wall the sides take over, or it would smear into streaks
      // (the smoothed normal still reads as level there, so the slope is taken from the surface itself as well)
      vec3 fn = abs(cross(dPx, dPy)); fn /= max(length(fn), 1e-9); vec2 fs = an.xz + fn.xz; fs *= fs; float steep = 1.0 - smoothstep(0.50, 0.80, min(an.y, fn.y)), sx = fs.x / max(fs.x + fs.y, 1e-4);
      vec3 alb = vec3(0.0), nn = vec3(0.0); float ro = 0.0, ao = 0.0, me = 0.0, sum = 0.0;
      vec3 mac = texture(uNoise, P * 0.021).rgb; float mid = texture(uNoise, P * 0.11).g;
      vec2 warp = (texture(uNoise, P * 0.06).rg - 0.5) * 0.5;
      for (int i = 0; i < 4; i++) {
        float wi = w[i]; if (wi < 0.02) continue; float L = uBaseL + float(i), T = 1.0 / uTile[i];
        if (i == 1 || i == 3) {
          vec2 wr = i == 1 ? warp : vec2(0.0);
          if (steep < 0.98) { vec2 u = P.xz * T + wr; tap(alb, ro, nn, ao, me, sum, u, dPx.xz * T, dPy.xz * T, L, wi * (1.0 - steep), vec3(1, 0, 0), vec3(0, 0, -1)); }
          if (steep * sx > 0.05) { float sg = N0.x > 0.0 ? -1.0 : 1.0; vec2 k = vec2(sg, -1.0) * T; tap(alb, ro, nn, ao, me, sum, P.zy * k + wr, dPx.zy * k, dPy.zy * k, L, wi * steep * sx, vec3(0, 0, sg), vec3(0, 1, 0)); }
          if (steep * (1.0 - sx) > 0.05) { float sg = N0.z > 0.0 ? 1.0 : -1.0; vec2 k = vec2(sg, -1.0) * T; tap(alb, ro, nn, ao, me, sum, P.xy * k + wr, dPx.xy * k, dPy.xy * k, L, wi * steep * (1.0 - sx), vec3(sg, 0, 0), vec3(0, 1, 0)); }
        }
        else {
          vec2 wr = i == 0 ? warp * 0.7 : vec2(0.0);
          if (i == 0) { // bare rock
            float pick = texture(uNoise, P * 0.031 + 0.17).b * 9.0 + mac.g * 3.0;
            if (bw.x > 0.12) { float sg = N0.x > 0.0 ? -1.0 : 1.0; vec2 k = vec2(sg, -1.0) * T; tapv(alb, ro, nn, ao, me, sum, P.zy * k + wr, dPx.zy * k, dPy.zy * k, L, wi * bw.x, vec3(0, 0, sg), vec3(0, 1, 0), pick); }
            if (bw.z > 0.12) { float sg = N0.z > 0.0 ? 1.0 : -1.0; vec2 k = vec2(sg, -1.0) * T; tapv(alb, ro, nn, ao, me, sum, P.xy * k + wr, dPx.xy * k, dPy.xy * k, L, wi * bw.z, vec3(sg, 0, 0), vec3(0, 1, 0), pick + 3.0); }
            if (bw.y > 0.12) { vec2 u = P.xz * T + wr; tapv(alb, ro, nn, ao, me, sum, u, dPx.xz * T, dPy.xz * T, L, wi * bw.y, vec3(1, 0, 0), vec3(0, 0, -1), pick + 6.0); }
            continue;
          }
          if (bw.x > 0.12) { float sg = N0.x > 0.0 ? -1.0 : 1.0; vec2 k = vec2(sg, -1.0) * T; tap(alb, ro, nn, ao, me, sum, P.zy * k + wr, dPx.zy * k, dPy.zy * k, L, wi * bw.x, vec3(0, 0, sg), vec3(0, 1, 0)); }
          if (bw.z > 0.12) { float sg = N0.z > 0.0 ? 1.0 : -1.0; vec2 k = vec2(sg, -1.0) * T; tap(alb, ro, nn, ao, me, sum, P.xy * k + wr, dPx.xy * k, dPy.xy * k, L, wi * bw.z, vec3(sg, 0, 0), vec3(0, 1, 0)); }
          if (bw.y > 0.12) { vec2 u = P.xz * T + wr; tap(alb, ro, nn, ao, me, sum, u, dPx.xz * T, dPy.xz * T, L, wi * bw.y, vec3(1, 0, 0), vec3(0, 0, -1)); }
        }
      }
      alb /= sum; if (uGrass > 0.5) alb = mix(alb, mix(vec3(dot(alb, vec3(0.3, 0.55, 0.15))), alb, 0.42), w.x); ro /= sum; ao /= sum; me /= sum; nn /= sum;
      // the fine surface everything shares up close
      { float f = smoothstep(9.0, 1.5, length(vViewPosition)) * (uGrass > 0.5 ? 1.0 - 0.75 * w.z : 1.0); if (f > 0.01) { vec2 u = (an.y > 0.62 ? P.xz : an.x > an.z ? P.zy : P.xy) * 1.9; vec4 g = texture(uDetail, u); vec2 t = g.xy * 2.0 - 1.0; vec3 dn = an.y > 0.62 ? vec3(t.x, 0.0, -t.y) : an.x > an.z ? vec3(0.0, t.y, t.x) : vec3(t.x, t.y, 0.0); nn += dn * f * 0.8; alb *= mix(1.0, 0.45 + 1.1 * g.b, f * 0.8); } }
      // seen from afar, cliffs read by their strata and gullies rather than by the texture repeat
      if (uGrass > 0.5 && w.x > 0.05) { float d = length(vViewPosition), f = smoothstep(14.0, 46.0, d) * w.x; vec2 u = (an.x > an.z ? P.zy : P.xy) * vec2(1.0, -1.0) / 23.0 + (mac.rb - 0.5) * 0.05; vec4 a = textureLod(tCol, vec3(u, 4.0), 1.0), b = textureLod(tNrm, vec3(u, 4.0), 1.0);
        float st = texture(uNoise, vec3(P.x * 0.006, P.y * 0.075 + (mac.g - 0.5) * 0.7, P.z * 0.006)).r, st2 = texture(uNoise, vec3(P.x * 0.012, P.y * 0.24 + mac.g * 0.5, 0.4)).g, gul = texture(uNoise, vec3((P.x + P.z) * 0.055, P.y * 0.009, 0.8)).r;
        // two larger layers, one turned, take over from the near tile so no single repeat survives the distance; both kept soft
        vec2 u2 = mat2(0.985, 0.174, -0.174, 0.985) * u * vec2(1.37, 1.83) + 0.37; vec3 avg = textureLod(tCol, vec3(0.5, 0.5, 4.0), 9.0).rgb; avg *= avg; vec4 a2 = textureLod(tCol, vec3(u2, 4.0), 0.8), b2 = textureLod(tNrm, vec3(u2, 4.0), 0.8);
        vec3 big = avg * clamp(a.rgb * a.rgb / avg, 0.55, 1.5) * clamp(a2.rgb * a2.rgb / avg, 0.6, 1.4) * mix(vec3(1.0), clamp(alb / avg, 0.6, 1.4), 0.45 - 0.2 * f); alb = mix(alb, big, f * 0.92);
        nn = mix(nn, vec3((b.xy * 2.0 - 1.0) * 1.0 + (b2.xy * 2.0 - 1.0) * 0.9, 0.0) + nn * 0.3, f * 0.85); ao = mix(ao, b.z * (0.5 + 0.5 * b2.z), f * 0.8);
        // beds of rock: pale and dark bands with a shadowed ledge under each, broken by gullies the rain has cut
        float bed = P.y * 0.17 + sin(P.y * 0.31 + (P.x - P.z) * 0.013) * 0.42 + (mac.g - 0.5) * 1.9 + (P.x + P.z) * 0.012 + (mid - 0.5) * 0.35, k = floor(bed), q = fract(bed), hb = fract(sin(k * 12.9898) * 43758.5453), hb2 = fract(sin((k + 1.0) * 12.9898) * 43758.5453), band = mix(hb, hb2, smoothstep(0.86, 1.0, q)), lip = smoothstep(0.80, 0.93, q) * smoothstep(1.0, 0.95, q) * step(hb2, 0.62) * smoothstep(0.30, 0.62, mac.b * 0.6 + mid * 0.4);
        alb = mix(alb, vec3(dot(alb, vec3(0.3, 0.55, 0.15))) * vec3(1.02, 1.0, 0.98), w.x * 0.38); float bf = w.x * (0.35 + 0.65 * f); alb *= mix(vec3(1.0), mix(vec3(0.58, 0.60, 0.64), vec3(1.14, 1.08, 1.0), band) * (1.0 - 0.5 * lip), bf); nn.y -= lip * 1.1 * bf;
        alb *= mix(vec3(1.0), mix(vec3(0.60, 0.63, 0.68), vec3(1.0, 0.97, 0.93), smoothstep(0.3, 0.7, st)) * (0.86 + 0.28 * smoothstep(0.35, 0.65, st2)) * (0.70 + 0.5 * smoothstep(0.3, 0.62, gul)), w.x); }
      // the second level: how much of this place is limestone, and how much is the same rock as above
      vec3 glow = vec3(0.0); float deep = 0.0, karst = 0.0, chasm = 0.0; if (uGrass < 0.5) { chasm = max(smoothstep(-22.0, -30.0, P.x) * smoothstep(-86.0, -94.0, P.z), smoothstep(-131.0, -135.0, P.z)); deep = smoothstep(-40.0, -46.0, P.z) * smoothstep(-132.0, -126.0, P.z) * smoothstep(-86.0, -82.0, P.x) * (1.0 - chasm); karst = deep * smoothstep(11.0, 13.5, P.x) * (1.0 - smoothstep(-15.0, -12.5, P.y) * smoothstep(-71.0, -67.0, P.z)); }
      // the first level: beds of lighter and darker stone with a seam between them, threads of quartz, rust where water has come through, and the strokes of picks where people have cut
      if (uGrass < 0.5 && w.x > 0.05) { float fl = max(smoothstep(-34.0, -30.0, P.x) * smoothstep(-15.0, -12.5, P.y) * smoothstep(-71.0, -67.0, P.z), deep) * (1.0 - karst) * w.x; if (fl > 0.01) {
        float d = length(vViewPosition), side = 1.0 - an.y; bool ex = an.x > an.z;
        { vec2 k = vec2(1.0, -1.0) / 5.3, off = (mac.rb - 0.5) * 0.5; vec2 u = (ex ? P.zy : P.xy) * k + off, gx = (ex ? dPx.zy : dPx.xy) * k, gy = (ex ? dPy.zy : dPy.xy) * k; vec4 a = textureGrad(tCol, vec3(u, 4.0), gx, gy), b = textureGrad(tNrm, vec3(u, 4.0), gx, gy); vec3 avg = textureLod(tCol, vec3(0.5, 0.5, 4.0), 9.0).rgb; avg *= avg; vec2 t = b.xy * 2.0 - 1.0; float big = fl * side;
          alb *= mix(vec3(1.0), clamp(a.rgb * a.rgb / avg, 0.40, 1.9), big * 0.62); nn = nn * mix(1.0, 0.55, big) + (ex ? vec3(0.0, t.y, t.x) : vec3(t.x, t.y, 0.0)) * big * 1.05; ao *= mix(1.0, b.z, big * 0.6); }
        alb *= mix(1.0, mix(0.50, 1.36, smoothstep(0.28, 0.86, vAO)), fl); // worn and pale where it juts out, dark where it goes in
        float lie = P.y + P.x * 0.07 - P.z * 0.05 + (mac.g - 0.5) * 3.4 + (mid - 0.5) * 0.55, q = lie * 0.82, k = floor(q), fr = q - k, hb = fract(sin(k * 12.9898) * 43758.5453), hn = fract(sin((k + 1.0) * 12.9898) * 43758.5453), band = mix(hb, hn, smoothstep(0.88, 1.0, fr)), seam = smoothstep(0.84, 0.93, fr) * smoothstep(1.0, 0.95, fr) * smoothstep(0.38, 0.58, mid);
        alb *= mix(vec3(1.0), mix(vec3(0.64, 0.67, 0.74), vec3(1.30, 1.18, 1.02), band) * (1.0 - 0.55 * seam), fl * 0.8 * (0.35 + 0.65 * side)); nn.y -= seam * fl * side * 0.8;
        // (sheets of it run right through the rock, so that they cross a wall as straight threads, here thicker, there gone)
        vec2 sh = vec2(dot(P, vec3(0.163, 0.118, 0.094)), dot(P, vec3(-0.101, 0.171, 0.143))) + (mac.rb - 0.5) * 0.16 + (mid - 0.5) * 0.022; vec2 sd = abs(fract(sh) - 0.5); float wd = 0.0005 + 0.0075 * smoothstep(0.44, 0.66, texture(uNoise, P * 0.083 + 0.61).r), aa = 0.0016 + 0.0009 * d, th = max(smoothstep(wd + aa, wd, sd.x), 0.7 * smoothstep(wd * 0.6 + aa, wd * 0.6, sd.y)) * smoothstep(0.0012, 0.0030, wd); alb = mix(alb, vec3(0.30, 0.295, 0.275) * (0.7 + 0.6 * mid), th * fl * 0.62); ro = mix(ro, 0.38, th * fl * 0.8);
        float run = texture(uNoise, vec3((P.x + P.z * 0.8) * 0.19, P.y * 0.022 + 0.4, 0.21)).r, rust = smoothstep(0.58, 0.76, run) * smoothstep(0.42, 0.62, texture(uNoise, P * 0.037 + 0.13).g) * side; alb = mix(alb, alb * vec3(1.55, 0.86, 0.42) + vec3(0.010, 0.003, 0.0), rust * fl * 0.75);
        float cut = smoothstep(0.47, 0.56, texture(uNoise, P * vec3(0.040, 0.055, 0.040) + 0.77).r) * smoothstep(9.0, 4.0, d) * smoothstep(0.55, 0.80, side); if (cut > 0.01) {
          vec2 u = ex ? P.zy : P.xy; float turn = floor(u.x / 1.3 + (mac.r - 0.5) * 2.0), lean = 0.95 + 0.35 * sin(turn * 2.4); vec2 a = vec2(u.x * sin(lean) - u.y * cos(lean), u.x * cos(lean) + u.y * sin(lean)) + (mid - 0.5) * 0.10; float row = floor(a.x / 0.085), c = fract(a.x / 0.085) - 0.5, len = a.y / 0.34 + fract(sin(row * 78.233) * 43758.5453) * 7.0, h = fract(sin(row * 12.9898 + floor(len) * 37.719) * 43758.5453), l = fract(len);
          float s = smoothstep(0.02, 0.14, l) * smoothstep(1.0, 0.55, l) * step(0.34, h) * cut * fl, g = smoothstep(0.34, 0.0, abs(c)) * s, e = (c < 0.0 ? -1.0 : 1.0) * smoothstep(0.0, 0.12, abs(c)) * smoothstep(0.38, 0.16, abs(c)) * s; vec2 t = vec2(sin(lean), -cos(lean)) * e * 0.65; nn += ex ? vec3(0.0, t.y, t.x) : vec3(t.x, t.y, 0.0); alb *= 1.0 + 0.20 * g - 0.10 * abs(e); ao *= 1.0 - 0.15 * abs(e); }
        float dust = smoothstep(0.30, 0.68, N0.y + nn.y * 0.22 + (mid - 0.5) * 0.25) * fl; alb = mix(alb, vec3(0.135, 0.122, 0.104) * (0.65 + 0.7 * mid), dust * 0.55); ro = mix(ro, 0.95, dust * 0.7); } }
      // limestone: dark and wet where it goes in, and over it pale flowstone that hangs in fine upright folds, here cream, there stained with iron
      if (karst * w.x > 0.01) { float ka = karst * w.x, d = length(vViewPosition), side = smoothstep(0.25, 0.75, 1.0 - an.y + 0.35 * step(N0.y, 0.0)); bool ex = an.x > an.z; vec3 along = ex ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
        { vec2 k = vec2(1.0, -1.0) / 6.7, off = (mac.rb - 0.5) * 0.5; vec2 u = (ex ? P.zy : P.xy) * k + off, gx = (ex ? dPx.zy : dPx.xy) * k, gy = (ex ? dPy.zy : dPy.xy) * k; vec4 a = textureGrad(tCol, vec3(u, 4.0), gx, gy), b = textureGrad(tNrm, vec3(u, 4.0), gx, gy); vec3 avg = textureLod(tCol, vec3(0.5, 0.5, 4.0), 9.0).rgb; avg *= avg; vec2 t = b.xy * 2.0 - 1.0; float big = ka * side;
          alb *= mix(vec3(1.0), clamp(a.rgb * a.rgb / avg, 0.45, 1.7), big * 0.5); nn = nn * mix(1.0, 0.5, big) + (ex ? vec3(0.0, t.y, t.x) : vec3(t.x, t.y, 0.0)) * big * 0.7; ao *= mix(1.0, b.z, big * 0.5); }
        alb *= mix(vec3(1.0), vec3(0.60, 0.68, 0.78) * mix(0.55, 1.35, smoothstep(0.30, 0.85, vAO)), ka);
        vec3 q = vec3(P.x * 0.30, P.y * 0.020 + 0.3, P.z * 0.30) + (mac - 0.5) * 0.25, q2 = vec3(P.x * 1.05, P.y * 0.045, P.z * 1.05); float st = texture(uNoise, q).r, sf = texture(uNoise, q2).g, near = smoothstep(26.0, 9.0, d);
        float st2 = texture(uNoise, q + along * 0.030).r, sf2 = texture(uNoise, q2 + along * 0.045).g; vec3 fold = along * ((st - st2) * 5.0 + (sf - sf2) * 2.6 * near);
        float where = texture(uNoise, vec3(P.x * 0.046, P.y * 0.013 + 0.6, P.z * 0.046)).g * 0.62 + st * 0.38 + (vAO - 0.62) * 0.42, flow = smoothstep(0.44, 0.60, where) * side * ka;
        // it ends in tiers, each with a brighter wet lip and a shadow under it
        float tier = P.y * 0.42 + (texture(uNoise, vec3(P.x * 0.085, P.y * 0.03, P.z * 0.085)).b - 0.5) * 5.5 + (st - 0.5) * 1.2, tf = fract(tier), some = smoothstep(0.50, 0.66, texture(uNoise, P * vec3(0.075, 0.13, 0.075) + 0.29).r), lip = smoothstep(0.14, 0.04, tf) * smoothstep(0.0, 0.03, tf) * some, under = smoothstep(0.80, 0.98, tf) * (0.25 + 0.75 * some);
        vec3 lime = mix(vec3(0.290, 0.262, 0.212), vec3(0.235, 0.128, 0.052), smoothstep(0.50, 0.72, st * 0.45 + mac.b * 0.55)) * (0.42 + 1.05 * sf) * (1.0 + 0.45 * lip) * (1.0 - 0.45 * under); { vec2 k = vec2(1.0, -1.0) / 1.7; vec2 u = (ex ? P.zy : P.xy) * k + warp, gx = (ex ? dPx.zy : dPx.xy) * k, gy = (ex ? dPy.zy : dPy.xy) * k; vec4 a = textureGrad(tCol, vec3(u, 0.0), gx, gy), b = textureGrad(tNrm, vec3(u, 0.0), gx, gy); vec3 avg = textureLod(tCol, vec3(0.5, 0.5, 0.0), 9.0).rgb; avg *= avg; vec2 t = b.xy * 2.0 - 1.0; lime *= mix(vec3(1.0), clamp(a.rgb * a.rgb / avg, 0.45, 1.7), 0.62); fold += (ex ? vec3(0.0, t.y, t.x) : vec3(t.x, t.y, 0.0)) * 0.55 * near; ao *= mix(1.0, b.z, 0.5 * flow); }
        alb = mix(alb, lime, flow * 0.88); nn = mix(nn, nn * 0.30 + fold, flow); nn.y -= (lip * 0.5 - under * 0.3) * flow; ro = mix(ro, 0.34, flow * 0.8);
        // silt and grit on whatever looks up
        float dust = smoothstep(0.34, 0.70, N0.y + nn.y * 0.2 + (mid - 0.5) * 0.25) * ka; alb = mix(alb, vec3(0.120, 0.118, 0.106) * (0.65 + 0.7 * mid), dust * 0.5); ro = mix(ro, 0.9, dust * 0.5); }
      // crystal in the rock: lodes that cut across everything else, broken into facets, bright in the middle and bleeding a little light into the stone beside them
      if (deep * w.x > 0.05) { float near = 0.0; vec3 hue = vec3(0.0); for (int i = 0; i < ${SEAMS.length}; i++) { vec3 q = P - uSeam[i].xyz; float r = uSeam[i].w, l = dot(q, q); if (l < r * r) { float m = 1.0 - smoothstep(0.30, 1.0, sqrt(l) / r); near += m; hue += uSeamC[i] * m; } }
        if (near > 0.01) { hue /= near; near = min(near, 1.0) * deep * w.x; float d = length(vViewPosition);
          vec3 bent = P + (texture(uNoise, P * 0.07).rgb - 0.5) * 1.5 + (texture(uNoise, P * 0.37).rgb - 0.5) * 0.30; vec3 fc = vec3(dot(P, vec3(4.1, 1.8, 1.4)), dot(P, vec3(-3.1, 6.6, 3.5)), dot(P, vec3(1.5, -3.8, 7.3))), id = floor(fc); float h = hash2(id.xy + id.z * 7.31), h2 = hash2(id.yz - id.x * 3.17), thick = smoothstep(0.36, 0.66, texture(uNoise, P * 0.13 + 0.33).b); vec2 sh = vec2(dot(bent, vec3(0.13, 0.27, 0.11)), dot(bent, vec3(-0.47, 0.36, 0.41))), sd = abs(fract(sh) - 0.5) + vec2((h - 0.5) * 0.050, (h2 - 0.5) * 0.030), wd = vec2(0.115, 0.060 * smoothstep(0.20, 0.05, abs(fract(sh.x) - 0.5))) * (near * 1.25 - 0.25) * thick, aa = vec2(0.003 + 0.0012 * d);
          float core = max(smoothstep(wd.x + aa.x, wd.x - aa.x, sd.x), smoothstep(wd.y + aa.y, wd.y - aa.y, sd.y)) * step(0.012, max(wd.x, wd.y)), halo = exp(-max(sd.x - wd.x, 0.0) * 22.0) * near * thick;
          float edge = 0.0, slow = 0.82 + 0.18 * sin(uTime * 0.7 + h * 6.28 + P.x * 0.4);
          float shine = 0.0; if (core > 0.01) { bool ex = an.x > an.z; vec2 v = (an.y > 0.75 ? P.xz : ex ? P.zy : P.xy); v = vec2(v.x * 0.94 + v.y * 0.34, v.y * 0.94 - v.x * 0.34) * vec2(4.2, 8.0); vec2 vi = floor(v), vf = v - vi; float d1 = 9.0, d2 = 9.0; vec2 to = vec2(0.0), who = vec2(0.0); // broken into crystals: every one has its own slope and catches the light on one side
            for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = g + vec2(hash2(vi + g), hash2(vi + g + 31.7)) * 0.9 + 0.05 - vf; float l = dot(o, o); if (l < d1) { d2 = d1; d1 = l; to = o; who = vi + g; } else if (l < d2) d2 = l; }
            float w1 = hash2(who + 3.3), w2 = hash2(who + 8.8), rim = sqrt(d2) - sqrt(d1), turn = w1 * 6.28; vec2 lean = vec2(cos(turn), sin(turn)); float grade = clamp(0.5 + dot(to, lean) * 0.9, 0.0, 1.0); edge = smoothstep(0.10, 0.0, rim) * smoothstep(14.0, 5.0, d);
            vec3 tilt = ex ? vec3(0.0, lean.y, lean.x) : vec3(lean.x, lean.y, 0.0); nn = mix(nn, tilt * (0.35 + 0.8 * w2), core); alb = mix(alb, mix(hue, vec3(1.0), 0.15) * (0.020 + 0.060 * w2), core); ro = mix(ro, 0.07, core); ao = mix(ao, 1.0, core * 0.7); shine = (0.10 + 2.6 * grade * grade * grade * w2 * w2 + 0.45 * edge * w1 + 0.35 * smoothstep(8.0, 22.0, d)) * (0.55 + 0.45 * smoothstep(0.0, 0.05, max(wd.x - sd.x, wd.y - sd.y))); }
          glow = (mix(hue, vec3(1.0), 0.22 * shine) * core * shine + hue * halo * 0.16) * slow; } }
      // dressed stone wherever the engineers built: courses of great blocks, no two of one colour, every joint cut, lime and damp running down over them
      float lower = uGrass > 0.5 ? 0.0 : max(deep, smoothstep(-84.0, -90.0, P.z)); if (lower * w.z > 0.05) { float ma = lower * w.z, d = length(vViewPosition), px = max(length(dPx), length(dPy)); bool flat_ = an.y > 0.70, ex = an.x > an.z; int hid = hallAt(P);
        vec4 Ha = hid == 1 ? HA1 : hid == 2 ? HA2 : hid == 3 ? HA3 : HA4, Hb = hid == 1 ? HB1 : hid == 2 ? HB2 : hid == 3 ? HB3 : HB4; vec2 hq = P.xz - Ha.xy, cq = abs(hq) - Ha.zw + Hb.x, hn = hq / Ha.zw; bool hall = hid > 0;
        float up = hall ? P.y - Hb.y : P.y + 26.0, beyond = hall ? length(max(cq, 0.0)) + min(max(cq.x, cq.y), 0.0) - Hb.x : -9.0, over = hall ? up - Hb.z - Hb.w * clamp(1.0 - dot(hn, hn) * 0.8, 0.0, 1.0) : -9.0, band = hid == 1 ? 5.05 : hid == 2 ? 7.25 : hid == 3 ? 8.95 : 99.0; bool great = hall && up < band && !flat_;
        vec2 u = flat_ ? P.xz : ex ? P.zy : P.xy; vec3 aU = flat_ || !ex ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0), aV = flat_ ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
        vec2 sz = flat_ ? (hid > 2 ? vec2(1.55, 0.95) : vec2(1.23, 0.84)) : hid == 1 && great ? vec2(1.62, 0.825) : hid == 2 && great ? vec2(1.48, 0.805) : hid == 3 ? (great ? vec2(2.05, 1.118) : vec2(1.22, 0.615)) : hid == 4 ? vec2(1.36, 0.70) : vec2(1.045, 0.5225);
        // in the round halls the courses follow the wall, and the ceiling is laid in rings
        if (hid > 2) { if (flat_) { float ro_ = length(hq), th = atan(hq.x, hq.y); u = vec2(th * (floor(ro_ / sz.y) + 0.5) * sz.y, ro_); aU = vec3(cos(th), 0.0, -sin(th)); aV = vec3(sin(th), 0.0, cos(th)); } else { u = vec2(roundabout(hq, cq, Ha.zw, Hb.x), P.y); aU = normalize(vec3(N0.z, 0.0, -N0.x) + 1e-4); } }
        vec2 q = vec2(u.x, flat_ ? u.y : hall && !great && hid < 4 ? up - band - 0.5 : up) / sz; float row = floor(q.y); q.x += 0.5 * mod(row, 2.0) + (hash2(vec2(row, 3.0)) - 0.5) * 0.36; vec2 id = vec2(floor(q.x), row), f = fract(q), e = min(f, 1.0 - f) * sz; e += (mid - 0.5) * 0.016; float h = hash2(id), h2 = hash2(id + 17.3), h3 = hash2(id * 1.7 + 5.1), j = min(e.x, e.y);
        vec2 tu = u * mix(0.72, 1.05, h2) * (h3 > 0.5 ? vec2(1.0, 1.0) : vec2(-1.0, 1.0)) + vec2(h, h2) * 5.0, tx = vec2(dot(dPx, aU), dot(dPx, aV)) * 0.9, ty = vec2(dot(dPy, aU), dot(dPy, aV)) * 0.9; vec4 a = textureGrad(tCol, vec3(tu, 0.0), tx, ty), b = textureGrad(tNrm, vec3(tu, 0.0), tx, ty); vec3 avg = textureLod(tCol, vec3(0.5, 0.5, 0.0), 9.0).rgb, stone = textureLod(tCol, vec3(0.5, 0.5, 2.0), 9.0).rgb; avg *= avg; stone *= stone;
        // every hall is of its own stone: sandstone for the workshop, basalt from the chasm for the Warden, pale marble round the seal
        vec3 trim = stone; if (hid == 2) { stone *= vec3(1.22, 1.02, 0.78); trim = stone * 1.15; } else if (hid == 3) { trim = stone * vec3(1.20, 1.14, 1.0); stone *= great ? vec3(0.50, 0.58, 0.72) : vec3(0.74, 0.80, 0.90); } else if (hid == 4) { stone *= vec3(1.10, 1.20, 1.16); trim = stone * 1.2; }
        float joint = 1.0 - smoothstep(0.006, 0.020 + px, j), bevel = smoothstep(0.060, 0.016, j), chip = smoothstep(0.60, 0.72, texture(uNoise, vec3(u * 0.9, h * 3.0)).g + bevel * 0.10); vec2 sgn = sign(f - 0.5) * (e.x < e.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0)), t = b.xy * 2.0 - 1.0;
        float pit = smoothstep(0.62, 0.80, texture(uNoise, vec3(u * 1.7, h2 * 5.0)).r); vec3 face = stone * mix(vec3(1.0), clamp(a.rgb * a.rgb / avg, 0.5, 1.6), 0.42 + 0.5 * chip) * (1.0 - 0.35 * pit) * mix(0.66, 1.42, h) * mix(vec3(0.84, 0.96, 1.06), vec3(1.16, 1.02, 0.84), h2) * (1.0 - 0.30 * chip);
        // tooled margins on the great blocks below, and a raised field
        float marg = great ? smoothstep(0.085, 0.100, j) * smoothstep(0.125, 0.110, j) : 0.0; face *= 1.0 - 0.28 * marg;
        vec3 fn2 = (aU * t.x + aV * t.y) * (0.34 + 0.9 * chip) + (aU * sgn.x + aV * sgn.y) * (bevel * 0.9 + marg * 0.5) + (aU * (h - 0.5) + aV * (h3 - 0.5)) * 0.16; float sheen = 0.84 - 0.16 * h3, inl = 0.0, inlRo = 0.3; vec3 inlay = vec3(0.0); const vec3 GOLD = vec3(0.50, 0.32, 0.09);
        // glazed tiles behind the arches of the Waterworks and up in its coffers: deep blue and sea green, in rows that roll like water, with gaps where they have dropped off
        float tiled = hid == 1 ? max(smoothstep(0.28, 0.36, beyond) * smoothstep(5.9, 6.1, up) * smoothstep(0.55, 0.80, flat_ ? 0.0 : max(an.x, an.z)), flat_ ? smoothstep(0.75, 0.95, over) : 0.0) : 0.0;
        if (tiled > 0.01) { vec2 tq = u / 0.17 + vec2(0.0, 0.45 * sin(u.x * 1.9)), ti = floor(tq), tf = abs(fract(tq) - 0.5); float th1 = hash2(ti), th2 = hash2(ti + 9.1), kept = smoothstep(0.66, 0.60, texture(uNoise, vec3(u * 0.11, 0.37)).r + (th1 - 0.5) * 0.10), line = smoothstep(0.50, 0.44 - px * 3.0, max(tf.x, tf.y)), wv = sin(ti.y * 0.9 + sin(ti.x * 0.33) * 1.6); tiled *= kept * line;
          vec3 glaze = mix(vec3(0.012, 0.050, 0.110), vec3(0.030, 0.190, 0.180), smoothstep(-0.5, 0.8, wv)); glaze = mix(glaze, vec3(0.42, 0.27, 0.07), step(0.90, th2) * step(0.2, wv)) * (0.55 + 0.9 * th1); face = mix(face * mix(1.0, 0.55, smoothstep(0.28, 0.4, beyond)), glaze, tiled); fn2 = mix(fn2, aU * (th1 - 0.5) * 0.22 + aV * (th2 - 0.5) * 0.22, tiled); joint *= 1.0 - tiled; bevel *= 1.0 - tiled; sheen = mix(sheen, 0.17, tiled); }
        // the workshop: a bronze gear in every round window, and overhead the courses of the planets
        if (hid == 2 && !flat_ && beyond > 0.25 && up > 8.3 && up < 11.3) { float s = ex ? hq.y : hq.x; vec2 c = vec2(s - EYE_STEP * floor(s / EYE_STEP + 0.5), up - EYE_UP); float l = length(c), v = atan(c.y, c.x), aa = px + 0.006, teeth = 0.84 + 0.10 * smoothstep(-0.25, 0.25, sin(v * 16.0)), g = smoothstep(aa, -aa, l - teeth) * smoothstep(-aa, aa, l - 0.60); g = max(g, smoothstep(0.055 + aa, 0.055 - aa, abs(sin(v * 3.0)) * l / 3.0) * step(l, 0.62)); g = max(g, smoothstep(0.20 + aa, 0.20 - aa, l)) * smoothstep(0.08 - aa, 0.08 + aa, l); g = max(g, smoothstep(0.035 + aa, 0.035 - aa, abs(l - 1.16)));
          inl = smoothstep(0.25, 0.36, beyond); inlay = mix(vec3(0.014, 0.034, 0.050) * (0.6 + 0.8 * a.g), GOLD * (0.55 + 0.9 * a.r), g); inlRo = mix(0.55, 0.28, g); fn2 = mix(fn2, aU * c.x * 0.25 * g + aV * c.y * 0.25 * g, inl); glow += GOLD * g * inl * 0.10 * ma; }
        if (hid == 2 && flat_ && over > 0.15) { vec2 c = P.xz - ORRERY; float l = length(c), v = atan(c.y, c.x), k = l < 4.45 ? 0.0 : l < 7.0 ? 1.0 : 2.0, mid_ = k < 0.5 ? 3.15 : k < 1.5 ? 5.70 : 8.30, n = k + 2.0, aa = px + 0.008, sg = fract(v / 6.2832 * n + uTime * 0.0032 / (k + 1.0) + k * 0.37) - 0.5, pd = length(vec2(sg * 6.2832 / n * mid_, l - mid_)), pl = smoothstep(0.30 + aa, 0.30 - aa, pd), ring = smoothstep(0.022 + aa, 0.022 - aa, abs(l - mid_)) * smoothstep(0.40, 0.44, pd), halo = smoothstep(0.024 + aa, 0.024 - aa, abs(pd - 0.42)); vec2 sc = P.xz / 0.42, si = floor(sc), sf = fract(sc) - 0.5 - (vec2(hash2(si), hash2(si + 4.7)) - 0.5) * 0.7; float st = step(0.80, hash2(si + 8.3)) * smoothstep(0.07 + aa * 2.0, 0.02, length(sf));
          float g = max(max(pl, ring), max(halo, st)); inl = smoothstep(0.15, 0.40, over); inlay = mix(vec3(0.010, 0.030, 0.062) * (0.6 + 0.8 * a.g), GOLD * (0.6 + 0.9 * a.r), g); inlRo = 0.32; glow += (vec3(1.0, 0.62, 0.26) * pl * (0.30 + 0.25 * hash2(vec2(k, floor(v / 6.2832 * n)))) + GOLD * max(ring, max(st, halo)) * 0.35) * inl * ma; }
        // the hall of the Warden: names in the tall panels, a golden halo behind every pair, and stars in the coffers
        if (hid == 3 && !flat_ && beyond > 0.25 && up < 7.8) { float n = runes(vec2(u.x, up) / vec2(0.30, 0.46), px / 0.30), lit = 0.10 + 0.90 * smoothstep(0.50, 0.68, texture(uNoise, vec3(u.x * 0.10, up * 0.13 - uTime * 0.014, 0.3)).r); inl = smoothstep(0.25, 0.40, beyond); inlay = stone * 0.60 * (0.6 + 0.8 * a.g) * (1.0 - 0.6 * n); inlRo = 0.5; glow += vec3(0.08, 0.92, 0.78) * n * lit * inl * 0.75 * ma; }
        if (hid == 3 && !flat_ && beyond > 0.25 && up > 10.0) { float near_ = 99.0, s = 0.0; for (int i = 0; i < 8; i++) { vec2 v = P.xz - WATCH_AT[i].xy; float l = dot(v, v); if (l < near_) { near_ = l; s = v.x * WATCH_AT[i].w - v.y * WATCH_AT[i].z; } } if (near_ < 9.0) { vec2 c = vec2(s, up - 13.55); float l = length(c), v = atan(c.y, c.x), aa = px + 0.008, g = smoothstep(0.045 + aa, 0.045 - aa, abs(l - 1.02)); g = max(g, smoothstep(0.10, 0.10 - aa * 8.0, abs(sin(v * 12.0))) * smoothstep(1.10, 1.14, l) * smoothstep(1.62 + 0.25 * sin(v * 12.0 * 0.5), 1.55, l)); inl = smoothstep(0.30, 1.0, beyond); inlay = mix(vec3(0.012, 0.040, 0.058) * (0.6 + 0.8 * a.g), GOLD * (0.6 + 0.9 * a.r), g); inlRo = 0.34; glow += GOLD * g * inl * 0.55 * ma; } else { float l = leaded(vec2(u.x, up), px), rise = texture(uNoise, vec3(u.x * 0.2, up * 0.07 - uTime * 0.02, 0.15)).r; inl = smoothstep(0.25, 0.45, beyond); inlay = vec3(0.03, 0.07, 0.07); inlRo = 0.35; glow += mix(vec3(0.05, 0.46, 0.50), vec3(0.34, 0.92, 0.74), rise) * inl * l * (0.10 + 0.55 * smoothstep(0.40, 0.70, rise)) * smoothstep(15.4, 11.0, up) * ma; } }
        if (hid == 3 && flat_ && over > 0.25) { float l = length(hq), v = atan(hq.x, hq.y) / 0.3926991, m_ = l < 7.6 ? 5.8 : l < 11.4 ? 9.5 : 13.5; vec2 c = vec2((v - floor(v + 0.5)) * 0.3926991 * l, l - m_); float r_ = length(c), w_ = atan(c.y, c.x), big = m_ * 0.075, aa = px + 0.008, star = smoothstep(aa, -aa, r_ - big * (0.62 + 0.38 * cos(w_ * 8.0))), rim = smoothstep(0.02 + aa, 0.02 - aa, abs(r_ - big * 1.35)), g = max(star, rim); inl = smoothstep(0.55, 0.80, over); inlay = mix(vec3(0.012, 0.062, 0.066) * (0.6 + 0.8 * a.g), GOLD * (0.6 + 0.9 * a.r), g); inlRo = 0.34; glow += GOLD * g * inl * 0.30 * ma; }
        // the chamber of the seal: light stands behind thin stone in the tall slits, and the dome is a night sky
        if (hid == 4 && !flat_ && beyond > 0.18 && up < 15.0) { float lead = leaded(vec2(u.x, up), px), rise = texture(uNoise, vec3(u.x * 0.16, up * 0.055 - uTime * 0.030, 0.55)).r, ends = smoothstep(0.9, 3.0, up) * smoothstep(15.0, 11.5, up), tone = hash2(floor(vec2(u.x / 0.40 + 0.5 * mod(floor(up / 0.58), 2.0), up / 0.58))); inl = smoothstep(0.18, 0.42, beyond); inlay = vec3(0.10, 0.16, 0.15); inlRo = 0.4; glow += mix(vec3(0.06, 0.62, 0.66), vec3(0.30, 0.95, 0.80), tone * 0.6 + rise * 0.4) * inl * inl * lead * (0.55 + 0.45 * tone) * (0.40 + 1.5 * smoothstep(0.38, 0.72, rise)) * (0.30 + 0.70 * ends) * ma; }
        if (hid == 4 && over > -0.28) { vec2 c1 = P.xz / 0.55, i1 = floor(c1), f1 = fract(c1) - 0.5 - (vec2(hash2(i1), hash2(i1 + 4.7)) - 0.5) * 0.8, c2 = P.zx / 1.9, i2 = floor(c2), f2 = fract(c2) - 0.5 - (vec2(hash2(i2 + 2.1), hash2(i2 + 6.9)) - 0.5) * 0.7; float milk = smoothstep(0.42, 0.72, texture(uNoise, vec3(P.x * 0.050 + P.z * 0.035, (P.z - P.x) * 0.014, 0.21)).r) * 0.8 + 0.35 * mid * mid, aa = px * 2.0, h4 = hash2(i1 + 8.3), h5 = hash2(i2 + 3.3), tw = 0.65 + 0.35 * sin(uTime * (0.6 + h4) + h4 * 40.0), s1 = step(0.62 - 0.25 * milk, h4) * smoothstep(0.050 + aa, 0.012, length(f1)), ray = max(smoothstep(0.016 + aa * 0.5, 0.0, abs(f2.x)) * smoothstep(0.20, 0.0, abs(f2.y)), smoothstep(0.016 + aa * 0.5, 0.0, abs(f2.y)) * smoothstep(0.20, 0.0, abs(f2.x))), s2 = step(0.55, h5) * max(smoothstep(0.045 + aa * 0.5, 0.020, length(f2)), ray);
          inl = smoothstep(-0.28, -0.12, over); inlay = mix(vec3(0.006, 0.014, 0.045), vec3(0.020, 0.050, 0.090), milk) * (0.6 + 0.8 * a.g); inlay = mix(inlay, GOLD, max(s1, s2)); inlRo = 0.25; glow += (vec3(0.014, 0.030, 0.075) * (0.35 + milk) + mix(vec3(0.75, 0.90, 1.0), vec3(1.0, 0.78, 0.42), h4) * s1 * tw * 0.75 + vec3(1.0, 0.80, 0.46) * s2 * 1.1) * inl * ma; fn2 *= 1.0 - 0.7 * inl; }
        face = mix(face, inlay, inl); joint *= 1.0 - inl; bevel *= 1.0 - inl; sheen = mix(sheen, inlRo, inl);
        alb = mix(alb, face * mix(1.0, 0.16, joint), ma * 0.94); nn = mix(nn, fn2, ma * 0.94); ao = mix(ao, b.z * (1.0 - 0.55 * bevel) * (1.0 - 0.5 * joint), ma * 0.9); ro = mix(ro, sheen, ma * 0.94); me *= 1.0 - ma;
        alb *= mix(1.0, mix(0.50, 1.22, smoothstep(0.30, 0.82, vAO)), ma);
        if (!flat_) { float run = texture(uNoise, vec3((P.x + P.z) * 0.23, P.y * 0.014 + 0.2, 0.44)).r, fine = texture(uNoise, vec3((P.x + P.z) * 0.9, P.y * 0.03, 0.7)).g, damp = smoothstep(0.52, 0.70, run * 0.7 + fine * 0.3), limes = smoothstep(0.58, 0.74, texture(uNoise, vec3((P.x + P.z) * 0.31, P.y * 0.018 + 0.6, 0.12)).b * 0.7 + fine * 0.3) * (1.0 - 0.8 * inl); alb *= 1.0 - 0.50 * damp * ma; ro = mix(ro, 0.42, damp * ma * 0.7); alb = mix(alb, vec3(0.200, 0.205, 0.180) * (0.6 + 0.8 * fine), limes * ma * 0.55); }
        // the band between the storeys: waves for the water, teeth for the workshop, names for the Warden; and over everything a cornice with a row of blocks
        if (hall && !flat_ && beyond < 0.15) { float s = hid > 2 ? u.x : ex ? P.z : P.x, v = (up - band) / 0.5;
          if (v > 0.04 && v < 0.96) { alb = mix(alb, trim * 1.25, 0.5 * ma); nn = mix(nn, nn * 0.4, ma);
            if (hid == 1) { float wv = 0.24 * sin(s * 5.2), l1 = abs(v - 0.62 - wv * 0.8), l2 = abs(v - 0.38 - wv * 0.8), ln = min(l1, l2), cut = smoothstep(0.085 + px * 2.0, 0.045, ln); alb *= 1.0 - 0.75 * cut * ma; nn.y += cut * ma * (v > 0.5 ? 0.5 : -0.5); glow += vec3(0.10, 0.85, 0.72) * smoothstep(0.045 + px, 0.0, ln) * ma * 0.55 * smoothstep(0.42, 0.62, texture(uNoise, vec3(s * 0.05, 0.3, ex ? 0.2 : 0.7)).g); }
            else if (hid == 2) { float tt = abs(fract(s / 0.34) - 0.5) * 2.0, aa = px * 6.0 + 0.03, g = smoothstep(aa, -aa, abs(v - 0.5) - 0.30 * smoothstep(0.35, 0.60, tt) - 0.05); alb = mix(alb, GOLD * (0.6 + 0.9 * a.r), g * ma * 0.9); ro = mix(ro, 0.3, g * ma); glow += GOLD * g * ma * 0.07; }
            else { float n = runes(vec2(s / 0.26, (v - 0.5) * 1.05 + 0.5), px / 0.26); alb *= 1.0 - 0.7 * n * ma; glow += vec3(0.08, 0.92, 0.78) * n * ma * (0.25 + 0.75 * smoothstep(0.45, 0.62, texture(uNoise, vec3(s * 0.06 - uTime * 0.02, 0.3, 0.9)).g)); } }
          float c = hid == 1 ? (up - 11.3) / 0.62 : hid == 2 ? (up - 11.6) / 0.6 : (up - (hid == 3 ? 15.6 : 15.4)) / 0.7; if (c > 0.0 && c < 1.0) { alb = mix(alb, trim * 1.1 * (0.6 + 0.8 * a.g), 0.6 * ma); if (c < 0.55) { float g = abs(fract(s / 0.52) - 0.5) * 2.0, gap = smoothstep(0.42, 0.52, g); alb *= 1.0 - 0.78 * gap * ma; ao *= 1.0 - 0.6 * gap * ma; nn += aU * sign(fract(s / 0.52) - 0.5) * smoothstep(0.26, 0.42, g) * (1.0 - gap) * ma; } } } }
      // round the Warden and round the seal the floor is laid in rings
      if (uGrass < 0.5 && w.w > 0.05 && P.z < -176.0) { int hid = hallAt(P); if (hid > 2) { vec2 hq = P.xz - (hid == 3 ? HA3 : HA4).xy; float l = length(hq), th = atan(hq.x, hq.y), px = max(length(dPx), length(dPy)), rw = 1.30, k = floor(l / rw), n = max(6.0, floor(6.2832 * (k + 0.5) * rw / 1.9)), v = th / 6.2832 * n + 0.5 * mod(k, 2.0) + hash2(vec2(k, 1.0)); vec2 id = vec2(floor(v), k), f = vec2(fract(v), fract(l / rw)), e = min(f, 1.0 - f) * vec2(6.2832 * l / n, rw); e += (mid - 0.5) * 0.02; float j = min(e.x, e.y), h = hash2(id), h2 = hash2(id + 7.7), joint = 1.0 - smoothstep(0.010, 0.030 + px, j), bevel = smoothstep(0.075, 0.020, j);
        vec2 u = P.xz * 0.55 + vec2(h, h2) * 5.0; vec4 a = textureGrad(tCol, vec3(u, 0.0), dPx.xz * 0.55, dPy.xz * 0.55), b = textureGrad(tNrm, vec3(u, 0.0), dPx.xz * 0.55, dPy.xz * 0.55); vec3 avg = textureLod(tCol, vec3(0.5, 0.5, 0.0), 9.0).rgb, mean = textureLod(tCol, vec3(0.5, 0.5, 3.0), 9.0).rgb; avg *= avg; mean *= mean; bool dark = mod(k, 3.0) < 0.5; vec3 slab = mean * (hid == 3 ? (dark ? vec3(0.46, 0.54, 0.66) : vec3(0.92, 0.94, 0.94)) : (dark ? vec3(0.60, 0.78, 0.80) : vec3(1.14, 1.20, 1.14))) * clamp(a.rgb * a.rgb / avg, 0.5, 1.6) * mix(0.74, 1.30, h);
        vec2 side = e.x < e.y ? vec2(cos(th), -sin(th)) * sign(f.x - 0.5) : vec2(sin(th), cos(th)) * sign(f.y - 0.5), t = b.xy * 2.0 - 1.0; float k2 = w.w * lower * smoothstep(0.55, 0.8, an.y); alb = mix(alb, slab * mix(1.0, 0.18, joint), k2); nn = mix(nn, vec3(t.x, 0.0, -t.y) * 0.5 + vec3(side.x, 0.0, side.y) * bevel * 0.8 + vec3(h - 0.5, 0.0, h2 - 0.5) * 0.10, k2); ao = mix(ao, b.z * (1.0 - 0.5 * joint), k2); ro = mix(ro, 0.62 - 0.22 * h2, k2); } }
      // the great chasm: flows of basalt. Columns with open joints, each of its own shade and broken across here and there, thin bent ones in the crown above them, red earth between two flows, and on the ground their tops between the grit
      if (uGrass < 0.5 && (w.x + w.y) * chasm > 0.02) {
        float d = length(vViewPosition), f = smoothstep(5.0, 32.0, d), wall = chasm * w.x, px = max(length(dPx), length(dPy)), side = 1.0 - smoothstep(0.55, 0.85, an.y); bool ex = an.x > an.z; vec2 fl = bFlow(P); bool top = fl.y + (mid - 0.5) * 0.03 > ${CROWN.toFixed(2)} && side > 0.0;
        vec2 k = vec2(1.0, -1.0) / 9.5, off = (mac.rb - 0.5) * 0.10, gx = (ex ? dPx.zy : dPx.xy) * k, gy = (ex ? dPy.zy : dPy.xy) * k, u = (ex ? P.zy : P.xy) * k + off; vec4 a = textureGrad(tCol, vec3(u, 4.0), gx, gy), b = textureGrad(tNrm, vec3(u, 4.0), gx, gy); float turn = smoothstep(0.14, 0.0, abs(an.x - an.z) / (an.x + an.z + 1e-4)) * 0.5; if (turn > 0.01) { gx = (ex ? dPx.xy : dPx.zy) * k; gy = (ex ? dPy.xy : dPy.zy) * k; u = (ex ? P.xy : P.zy) * k + off; a = mix(a, textureGrad(tCol, vec3(u, 4.0), gx, gy), turn); b = mix(b, textureGrad(tNrm, vec3(u, 4.0), gx, gy), turn); } vec3 avg = textureLod(tCol, vec3(0.5, 0.5, 4.0), 9.0).rgb, mean = textureLod(tCol, vec3(0.5, 0.5, 0.0), 9.0).rgb; avg *= avg; mean *= mean; vec2 t = b.xy * 2.0 - 1.0;
        float size = top ? ${(WIDE * 0.4).toFixed(2)} : ${WIDE.toFixed(2)}, joint; vec2 id, to; vec3 q = P - vec3(N0.x, 0.0, N0.z) * 0.2 * size; if (top) { float h = (fl.y - ${CROWN.toFixed(2)}) * ${FLOW.toFixed(1)}; q.xz += vec2(sin(P.z * 0.19 + fl.x * 2.3) + 0.6 * sin(P.x * 0.31), sin(P.x * 0.17 + fl.x * 1.7) + 0.6 * sin(P.z * 0.27)) * h * 0.55; }
        bCell(q, N0.xz, size, id, joint, to); joint += (mid - 0.5) * 0.02 * size; float h1 = bChance(id.x, id.y, 5.0), h2 = bChance(id.x, id.y, 6.0), open_ = smoothstep(0.66, 0.90, vAO);
        float tall = mix(0.9, 2.3, h2) * (top ? 0.6 : 1.0), cy = P.y / tall + h1 * 7.0 + 0.05 * sin((P.x + P.z) * 3.0), cr = floor(cy), cf = fract(cy), cd = min(cf, 1.0 - cf) * tall, some = step(0.42, bChance(id.x + cr, id.y, 7.0)), h3 = bChance(id.x, id.y + cr, 8.0);
        float gap = 1.0 - smoothstep(0.012, 0.045 + px * 1.5, joint), cross_ = (1.0 - smoothstep(0.008, 0.028 + px * 1.5, cd)) * some * side, soft = smoothstep(0.30 * size, 0.0, joint); h1 = mix(h1, 0.45, soft * 0.75); h2 = mix(h2, 0.5, soft * 0.75);
        vec3 stone = mean * mix(vec3(0.50, 0.58, 0.72), vec3(1.34, 1.24, 1.08), h1 * 0.75 + h3 * 0.25) * mix(0.80, 1.18, h2), grain = clamp(alb / mean, 0.35, 2.2); stone *= mix(vec3(1.0), grain, 0.72 - 0.3 * f) * mix(vec3(1.0), clamp(a.rgb * a.rgb / avg, 0.4, 1.8), 0.30 + 0.25 * f);
        // iron bleeds out of the joints
        float rust = smoothstep(0.50, 0.72, texture(uNoise, vec3(P.x * 0.11, P.y * 0.035 + 0.3, P.z * 0.11)).g * 0.75 + soft * 0.22); stone = mix(stone, stone * vec3(1.75, 0.92, 0.48), rust * 0.75);
        float worn = soft * open_; stone *= (1.0 - 0.85 * gap * (1.0 - 0.8 * open_)) * (1.0 - 0.40 * soft * (1.0 - open_)) * (1.0 - 0.55 * cross_) * (1.0 + 0.45 * worn) * mix(0.55, 1.18, smoothstep(0.28, 0.80, vAO));
        vec3 nb = nn * 0.55 + (ex ? vec3(0.0, t.y, t.x) : vec3(t.x, t.y, 0.0)) * (0.25 + 0.35 * f) + vec3(to.x, 0.0, to.y) * soft * (0.55 + 0.5 * side) + vec3(h1 - 0.5, 0.0, h2 - 0.5) * 0.22 * side; nb.y += (cf > 0.5 ? 1.0 : -1.0) * smoothstep(0.10, 0.0, cd) * some * side * 0.45;
        // the earth baked between two flows
        float edge = (min(fl.y, 1.0 - fl.y) + (mid - 0.5) * 0.030 + (mac.b - 0.5) * 0.030) * ${FLOW.toFixed(1)}, red = smoothstep(0.50, 0.30, edge) * side, seam = smoothstep(0.34, 0.05, abs((fl.y - ${CROWN.toFixed(2)}) * ${FLOW.toFixed(1)} + (mid - 0.5) * 0.45 + (mac.b - 0.5) * 0.3)) * side; stone *= 1.0 - 0.55 * seam; stone = mix(stone, mean * vec3(2.3, 0.86, 0.42) * (0.55 + 0.9 * mid) * mix(vec3(1.0), grain, 0.5), red * 0.9);
        alb = mix(alb, stone, wall); nn = mix(nn, nb, wall); ao *= mix(1.0, mix(1.0, b.z, 0.5) * (1.0 - 0.6 * max(gap, cross_ * 0.6)), wall); ro = mix(ro, mix(0.78, 0.52, h3), wall * (1.0 - red));
        // lime has run down below the seeps and left pale curtains
        float run = texture(uNoise, vec3((P.x + P.z) * 0.21, P.y * 0.012 + 0.2, 0.6)).a, lime = smoothstep(0.58, 0.82, run) * smoothstep(0.45, 0.70, texture(uNoise, vec3(P.x * 0.03, P.y * 0.045, P.z * 0.03)).r + (mid - 0.5) * 0.3) * wall * side; alb = mix(alb, vec3(0.22, 0.235, 0.215) * (0.7 + 0.6 * a.g) * (1.0 - 0.5 * gap), lime * 0.55); ro = mix(ro, 0.62, lime);
        // the tops of columns, swept clean here and there
        float bare = smoothstep(0.44, 0.60, texture(uNoise, vec3(P.x * 0.085, 0.35, P.z * 0.085)).r * 0.75 + mid * 0.28) * chasm * w.y * (1.0 - side); alb = mix(alb, stone * (1.0 - 0.45 * gap) * 1.25, bare * 0.9 * (1.0 - 0.75 * gap)); nn = mix(nn, nb * 0.8 + vec3(h1 - 0.5, 0.0, h2 - 0.5) * 0.25, bare); ro = mix(ro, 0.55 + 0.25 * h3, bare);
        float dust = smoothstep(0.35, 0.75, N0.y + nn.y * 0.15 + (mid - 0.5) * 0.35) * wall; alb = mix(alb, vec3(0.150, 0.146, 0.132) * (0.65 + 0.7 * mid) * (1.0 - 0.5 * gap), dust * 0.55); ro = mix(ro, 0.95, dust * 0.7);
        // and far down something answers: light that runs along the joints
        float low = smoothstep(-34.0, -58.0, P.y) * wall * side; if (low > 0.01) { float pulse = smoothstep(0.46, 0.72, texture(uNoise, vec3(P.x * 0.030, P.y * 0.022 + uTime * 0.018, P.z * 0.030)).r), jw = max(joint, 0.0), wide = 0.045 + px * 1.4; glow += vec3(0.05, 0.86, 0.74) * low * (exp(-jw / wide) * 0.045 / wide * 1.3 + exp(-jw * 6.0) * 0.16 + 0.018) * (1.0 - open_ * 0.4) * (0.05 + pulse); } }
      // not one stone: cool grey limestone beside warm, pale scars where pieces have come away, and dark runs where the rain comes down
      if (uGrass > 0.5 && w.x > 0.05) { float side = 1.0 - smoothstep(0.35, 0.75, N0.y), kind = texture(uNoise, P * vec3(0.013, 0.019, 0.013) + 0.41).r + (mid - 0.5) * 0.18, grey = dot(alb, vec3(0.3, 0.55, 0.15));
        alb = mix(alb, mix(vec3(grey) * vec3(0.90, 0.97, 1.06), alb * vec3(1.10, 0.99, 0.84), smoothstep(0.40, 0.60, kind)), w.x * 0.8);
        float scar = smoothstep(0.60, 0.70, texture(uNoise, P * vec3(0.045, 0.06, 0.045) + 0.73).g + (mid - 0.5) * 0.12); alb = mix(alb, alb * 1.30 + 0.018, scar * side * w.x * 0.8);
        float run = texture(uNoise, vec3((P.x + P.z * 0.8) * 0.16 + (mac.r - 0.5) * 0.5, P.y * 0.014 + 0.3, 0.37)).g, fine = texture(uNoise, vec3((P.x + P.z * 0.8) * 0.62, P.y * 0.02, 0.9)).r, wetrun = smoothstep(0.55, 0.72, run * 0.72 + fine * 0.3) * side * w.x; alb *= 1.0 - 0.62 * wetrun; ro = mix(ro, 0.55, wetrun * 0.7); }
      // grass and scrub hold on wherever the cliff gives them a ledge
      if (uGrass > 0.5 && w.x > 0.05) { float hold = smoothstep(0.30, 0.62, N0.y + nn.y * 0.30 + (mid - 0.5) * 0.7 + (mac.g - 0.5) * 0.5) * w.x; vec3 gr = textureGrad(tCol, vec3(P.xz * 0.5, 6.0), dPx.xz * 0.5, dPy.xz * 0.5).rgb; alb = mix(alb, gr * gr * mix(vec3(0.62, 0.60, 0.42), vec3(0.95, 0.95, 0.6), mac.r), hold * 0.9); ro = mix(ro, 0.95, hold); }
      // broad colour variation keeps tiling out of sight
      alb *= mix(0.72, 1.24, mac.r) * mix(0.9, 1.1, mid);
      alb = mix(alb, alb * vec3(1.12, 0.97, 0.84), (mac.g - 0.35) * 0.8);
      float up = smoothstep(0.35, 0.85, N0.y);
      float mossy = uGrass > 0.5 ? 0.0 : smoothstep(0.52, 0.66, mac.b * 0.5 + mid * 0.5) * (0.3 + 0.7 * up) * smoothstep(0.05, 0.5, vWet + 0.12) * (w.x + w.z * 0.8 + w.w * 0.4);
      alb = mix(alb, vec3(0.032, 0.062, 0.030) * (0.6 + mid), mossy * 0.75); ro = mix(ro, 0.92, mossy);
      // damp stone: darker, smoother, with standing water in the low spots
      float wet = clamp(vWet * 1.25 - 0.1 + (mid - 0.5) * 0.55, 0.0, 1.0) * (1.0 - mossy * 0.6);
      float pud = up * smoothstep(0.62, 0.78, wet * 0.75 + (1.0 - ao) * 0.35 + mac.g * 0.12);
      alb *= mix(1.0, 0.52, wet); ro = mix(ro, 0.3 + ro * 0.22, wet); ro = mix(ro, 0.06, pud); nn *= mix(1.0, 0.55, wet) * (1.0 - pud * 0.94); alb *= 1.0 - 0.35 * pud;
      ${rich ? `// slow drips crawling down wet walls
      { float side = 1.0 - an.y, q = texture(uNoise, vec3(P.x * 0.9 + P.z * 0.9, P.y * 0.12 + uTime * 0.035, 0.3)).a; ro = mix(ro, 0.08, wet * side * smoothstep(0.62, 0.72, q) * 0.8); }` : ''}
      diffuseColor.rgb = alb; tRough = ro; tAO = ao; tN = nn; tGlow = glow;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += tGlow;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(tRough, 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(normalize(vN0) + tN * 1.15), 0.0)).xyz);')
      .replace('#include <aomap_fragment>', 'float ambientOcclusion = mix(0.35, 1.0, vAO) * mix(0.55, 1.0, tAO); reflectedLight.indirectDiffuse *= ambientOcclusion; reflectedLight.indirectSpecular *= ambientOcclusion * ambientOcclusion; reflectedLight.directDiffuse *= mix(1.0, ambientOcclusion, 0.45);');
  });
  return lit(m);
}

export interface RegionSet { /** Whether the mesh casts at all; filled on first use. */ cast?: boolean; mesh: Mesh; regions: Set<RegionId>; near?: boolean; box: Box3 }
const touches = (min: readonly number[], max: readonly number[], pad: number): Set<RegionId> => {
  const out = new Set<RegionId>(); for (const r of REGIONS) { const b = r.box; if (min[0] < b[3] + pad && max[0] > b[0] - pad && min[1] < b[4] + pad && max[1] > b[1] - pad && min[2] < b[5] + pad && max[2] > b[2] - pad) out.add(r.id); } return out;
};
export { touches };

/** The cliff face outside and the halls inside share chunks; each triangle takes the texture set of its own side. */
const outside = (x: number, y: number, z: number): boolean => z > 20.5 || (y > 9 && z > 11) || y > 18;

export function buildTerrain(chunks: TerrainChunk[], cave: MeshStandardMaterial, surface: MeshStandardMaterial, out: RegionSet[]): Group {
  const g = new Group(); g.name = 'terrain';
  for (const c of chunks) {
    // one lone spike on the skyline above the portal, 38 m up and out of anyone's reach, worn down to the height of its neighbours
    let pos = c.positions; if (c.max[1] > 33 && c.max[2] > 2 && c.min[0] < 20 && c.max[0] > 8) { pos = pos.slice(); for (let i = 0; i < pos.length; i += 3) { const k = (pos[i] - 13.9) / 2.6; if (pos[i + 1] > 33 && pos[i + 2] > 2 && Math.abs(k) < 3) pos[i + 1] -= Math.min(1, (pos[i + 1] - 33) / 4) * 3.6 * Math.exp(-k * k); } }
    const base = new BufferGeometry(); base.setAttribute('position', new BufferAttribute(pos, 3));
    const ib = new InterleavedBuffer(c.normals, 4); base.setAttribute('normal', new InterleavedBufferAttribute(ib, 3, 0, true)); base.setAttribute('aWet', new InterleavedBufferAttribute(ib, 1, 3, true));
    base.setAttribute('aW', new BufferAttribute(c.weights, 4, true)); base.setAttribute('aAO', new BufferAttribute(c.ao, 1, true));
    const parts: [number[] | Uint32Array, boolean][] = [];
    if (c.surface || (c.max[2] < 11 && c.max[1] < 18) || c.max[1] < -6) parts.push([c.indices, c.surface]);
    else { const a: number[] = [], b: number[] = [], P = c.positions; for (let i = 0; i < c.indices.length; i += 3) { const [u, v, w] = [c.indices[i], c.indices[i + 1], c.indices[i + 2]]; (outside((P[u * 3] + P[v * 3] + P[w * 3]) / 3, (P[u * 3 + 1] + P[v * 3 + 1] + P[w * 3 + 1]) / 3, (P[u * 3 + 2] + P[v * 3 + 2] + P[w * 3 + 2]) / 3) ? a : b).push(u, v, w); } if (a.length) parts.push([a, true]); if (b.length) parts.push([b, false]); }
    const box = new Box3(new Vector3(...c.min), new Vector3(...c.max));
    for (const [idx, open] of parts) {
      const geo = new BufferGeometry(); for (const n in base.attributes) geo.setAttribute(n, base.attributes[n]);
      geo.setIndex(new BufferAttribute(c.positions.length / 3 > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx), 1)); geo.boundingBox = box; geo.boundingSphere = box.getBoundingSphere(new Sphere());
      const m = new Mesh(geo, open ? surface : cave); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; if (c.far) m.castShadow = false; g.add(m);
      let rs = touches(c.min, c.max, 1.5); if (!rs.size) rs = c.surface ? new Set<RegionId>(['stonehaven', 'entrance']) : c.far ? new Set<RegionId>(['chasm']) : touches(c.min, c.max, 10); if (open) rs.add('stonehaven');
      if (c.far) rs.add('chasm');
      out.push({ mesh: m, regions: rs, box });
    }
  }
  return g;
}
