import { BufferAttribute, BufferGeometry, Group, InterleavedBuffer, InterleavedBufferAttribute, Mesh, MeshStandardMaterial, Sphere, Vector3, Vector4, Box3 } from 'three';
import type { DataArrayTexture } from 'three';
import { REGIONS, type RegionId } from '../../world/layout.ts';
import type { TerrainChunk } from '../../world/terrain.ts';
import { lit, U } from '../lit.ts';
import { addPatch } from '../shaderPatch.ts';

/** Array layers, in the order the bake writes vertex weights. */
export const TERRAIN_SETS = ['rock_cave', 'gravel', 'masonry', 'paving', 'rock_cliff', 'dirt_path', 'grass', 'cobble'];

/** Layers 0 and 2 are walls (triplanar, two strongest axes), 1 and 3 are floors (projected from above). */
const GLSL = /* glsl */`
uniform highp sampler2DArray tCol, tNrm; uniform float uBaseL; uniform vec4 uTile; uniform float uGrass;
varying vec4 vW; varying float vWet, vAO; varying vec3 vN0;
struct Sm { vec4 c; vec4 n; };
void tap(inout vec3 alb, inout float rough, inout vec3 nn, inout float ao, inout float metal, inout float sum, vec2 uv, vec2 dx, vec2 dy, float layer, float w, vec3 axU, vec3 axV) {
  vec4 c = textureGrad(tCol, vec3(uv, layer), dx, dy), n = textureGrad(tNrm, vec3(uv, layer), dx, dy);
  float k = w * (0.25 + n.z * n.z); // crevices give way first, so blends follow the stones
  vec2 t = n.xy * 2.0 - 1.0;
  alb += c.rgb * c.rgb * k; rough += c.a * k; ao += n.z * k; metal += n.w * k; nn += (axU * t.x + axV * t.y) * k; sum += k;
}
`;
export function terrainMaterial(arr: { col: DataArrayTexture; nrm: DataArrayTexture }, surface: boolean, rich: boolean): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 1, metalness: 0 }); m.name = surface ? 'terrain_surface' : 'terrain_cave';
  const uni = { tCol: { value: arr.col }, tNrm: { value: arr.nrm }, uBaseL: { value: surface ? 4 : 0 }, uTile: { value: surface ? new Vector4(6, 2, 2.2, 2) : new Vector4(2.9, 2, 2.4, 2.4) }, uGrass: { value: surface ? 1 : 0 } };
  addPatch(m, `terrain:${rich ? 1 : 0}`, (s) => {
    Object.assign(s.uniforms, uni); s.uniforms.uNoise = U.uNoise;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aW; attribute float aWet, aAO; varying vec4 vW; varying float vWet, vAO; varying vec3 vN0;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = aW; vWet = aWet; vAO = aAO; vN0 = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GLSL}\n float tRough, tAO; vec3 tN;`)
      .replace('#include <map_fragment>', /* glsl */`
      vec3 P = vLitW, N0 = normalize(vN0), dPx = dFdx(P), dPy = dFdy(P);
      vec3 an = abs(N0), bw = pow(an, vec3(4.0)); bw /= bw.x + bw.y + bw.z;
      vec4 w = vW / max(dot(vW, vec4(1.0)), 1e-3);
      // floors only where the ground is level; the bake already separated them, this keeps projection stretch away
      vec3 alb = vec3(0.0), nn = vec3(0.0); float ro = 0.0, ao = 0.0, me = 0.0, sum = 0.0;
      vec3 mac = texture(uNoise, P * 0.021).rgb; float mid = texture(uNoise, P * 0.11).g;
      vec2 warp = (texture(uNoise, P * 0.06).rg - 0.5) * 0.5;
      for (int i = 0; i < 4; i++) {
        float wi = w[i]; if (wi < 0.02) continue; float L = uBaseL + float(i), T = 1.0 / uTile[i];
        if (i == 1 || i == 3) { vec2 u = P.xz * T + warp * (i == 1 ? 1.0 : 0.0); tap(alb, ro, nn, ao, me, sum, u, dPx.xz * T, dPy.xz * T, L, wi, vec3(1, 0, 0), vec3(0, 0, -1)); }
        else {
          vec2 wr = i == 0 ? warp * 0.7 : vec2(0.0);
          if (bw.x > 0.12) { float sg = N0.x > 0.0 ? -1.0 : 1.0; vec2 k = vec2(sg, -1.0) * T; tap(alb, ro, nn, ao, me, sum, P.zy * k + wr, dPx.zy * k, dPy.zy * k, L, wi * bw.x, vec3(0, 0, sg), vec3(0, 1, 0)); }
          if (bw.z > 0.12) { float sg = N0.z > 0.0 ? 1.0 : -1.0; vec2 k = vec2(sg, -1.0) * T; tap(alb, ro, nn, ao, me, sum, P.xy * k + wr, dPx.xy * k, dPy.xy * k, L, wi * bw.z, vec3(sg, 0, 0), vec3(0, 1, 0)); }
          if (bw.y > 0.12) { vec2 u = P.xz * T + wr; tap(alb, ro, nn, ao, me, sum, u, dPx.xz * T, dPy.xz * T, L, wi * bw.y, vec3(1, 0, 0), vec3(0, 0, -1)); }
        }
      }
      alb /= sum; if (uGrass > 0.5) alb = mix(alb, mix(vec3(dot(alb, vec3(0.3, 0.55, 0.15))), alb, 0.42), w.x); ro /= sum; ao /= sum; me /= sum; nn /= sum;
      ${rich ? `// close-up grain for the big rock faces
      { float d = length(vViewPosition), f = (w.x + w.z * 0.4) * smoothstep(9.0, 2.0, d); if (f > 0.01) { vec2 u = (an.x > an.z ? P.zy : P.xy) * 1.35; if (an.y > 0.6) u = P.xz * 1.35; vec4 g = texture(tNrm, vec3(u, uBaseL)); nn += vec3(g.x - 0.5, g.y - 0.5, g.x - 0.5) * f * 0.7; alb *= mix(1.0, 0.55 + 0.75 * g.z, f * 0.6); } }` : ''}
      // seen from afar, cliffs read by their strata and gullies rather than by the texture repeat
      if (uGrass > 0.5 && w.x > 0.05) { float d = length(vViewPosition), f = smoothstep(14.0, 46.0, d) * w.x; vec2 u = (an.x > an.z ? P.zy : P.xy) * vec2(1.0, -1.0) / 23.0 + (mac.rb - 0.5) * 0.05; vec4 a = textureLod(tCol, vec3(u, 4.0), 1.0), b = textureLod(tNrm, vec3(u, 4.0), 1.0);
        float st = texture(uNoise, vec3(P.x * 0.006, P.y * 0.075 + (mac.g - 0.5) * 0.7, P.z * 0.006)).r, st2 = texture(uNoise, vec3(P.x * 0.012, P.y * 0.24 + mac.g * 0.5, 0.4)).g, gul = texture(uNoise, vec3((P.x + P.z) * 0.055, P.y * 0.009, 0.8)).r;
        // two larger layers, one turned, take over from the near tile so no single repeat survives the distance
        vec2 u2 = mat2(0.985, 0.174, -0.174, 0.985) * u * vec2(1.37, 1.83) + 0.37; vec3 avg = textureLod(tCol, vec3(0.5, 0.5, 4.0), 9.0).rgb; avg *= avg; vec4 a2 = textureLod(tCol, vec3(u2, 4.0), 0.5), b2 = textureLod(tNrm, vec3(u2, 4.0), 0.5);
        vec3 big = avg * clamp(a.rgb * a.rgb / avg, 0.35, 1.9) * clamp(a2.rgb * a2.rgb / avg, 0.4, 1.7) * mix(vec3(1.0), clamp(alb / avg, 0.5, 1.5), 0.3 - 0.2 * f); alb = mix(alb, big, f * 0.94);
        nn = mix(nn, vec3((b.xy * 2.0 - 1.0) * 1.3 + (b2.xy * 2.0 - 1.0) * 1.5, 0.0) + nn * 0.2, f * 0.9); ao = mix(ao, b.z * (0.4 + 0.6 * b2.z), f * 0.9);
        alb *= mix(vec3(1.0), mix(vec3(0.44, 0.46, 0.50), vec3(0.98, 0.93, 0.88), smoothstep(0.3, 0.7, st)) * (0.78 + 0.44 * smoothstep(0.35, 0.65, st2)) * (0.72 + 0.5 * smoothstep(0.3, 0.62, gul)), w.x); }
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
      diffuseColor.rgb = alb; tRough = ro; tAO = ao; tN = nn;`)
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
    const base = new BufferGeometry(); base.setAttribute('position', new BufferAttribute(c.positions, 3));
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
