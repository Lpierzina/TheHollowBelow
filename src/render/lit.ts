import { Color, Data3DTexture, LinearFilter, RepeatWrapping, RGBAFormat, ShaderChunk, UnsignedByteType, Vector3, type Material, type Texture } from 'three';
import { BOUNDS, regionAt } from '../world/layout.ts';
import { LIGHT_SCALE, type LightVolume } from '../world/light.ts';
import { addPatch } from './shaderPatch.ts';

/** The stock light loop with the directional light scaled by baked sun visibility. */
const PATCHED_LIGHTS = ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= litSun;');
if (PATCHED_LIGHTS === ShaderChunk.lights_fragment_begin) throw new Error('three: directional light chunk changed');
// A flame is not a point: soften the falloff inside arm's length so a carried lantern does not burn out faces and nearby walls.
const NEAR = 'pow( lightDistance, decayExponent )'; if (!ShaderChunk.lights_pars_begin.includes(NEAR)) throw new Error('three: light falloff chunk changed');
ShaderChunk.lights_pars_begin = ShaderChunk.lights_pars_begin.replace(NEAR, 'pow( sqrt( lightDistance * lightDistance + 1.1 ), decayExponent )');

// On a silhouette, multisampling asks for values a little outside the triangle, where a vertex colour can fall below zero
// or shoot past one. Bloom turns a single such pixel into a burst, so colours are held in range here and light on its way out.
const TINT = /diffuseColor\.rgb \*= vColor;|diffuseColor \*= vColor;/g; if (!TINT.test(ShaderChunk.color_fragment)) throw new Error('three: colour chunk changed');
ShaderChunk.color_fragment = ShaderChunk.color_fragment.replace(TINT, (t) => t.replace('vColor', 'clamp( vColor, 0.0, 1.5 )'));
ShaderChunk.opaque_fragment = `outgoingLight = clamp( outgoingLight, vec3( 0.0 ), vec3( 60.0 ) );\n${ShaderChunk.opaque_fragment}`;
const DETAIL_NORMAL = ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy = mapN.xy * normalScale + (dtl.xy * 2.0 - 1.0) * vec2(1.0, -1.0) * dtk;');
if (DETAIL_NORMAL === ShaderChunk.normal_fragment_maps) throw new Error('three: normal map chunk changed');

/** Uniforms shared by every lit material and the fog pass. One object, so updating a value here updates the whole scene. */
export const U = {
  uVol: { value: null as Data3DTexture | null }, uVolMin: { value: new Vector3() }, uVolInv: { value: new Vector3(1, 1, 1) },
  /** Haze per region, smoothed: rgb tint, a density. */
  uMed: { value: null as Data3DTexture | null }, uMedMin: { value: new Vector3() }, uMedInv: { value: new Vector3(1, 1, 1) },
  uNoise: { value: null as Data3DTexture | null },
  /** Half a metre of worn surface: normal in rg, light and dark in b. Laid over everything seen from close by. */
  uDetail: { value: null as Texture | null },
  uTime: { value: 0 },
  /** Strength of baked light and of its reflection. */
  uBake: { value: 2.2 }, uGloss: { value: 1 },
  /** Companion senses: 0..1, and the tint of the world while active. */
  uSense: { value: 0 }, uSenseTint: { value: new Color(0.5, 0.8, 1) },
  uPlayer: { value: new Vector3() }, uWind: { value: new Vector3(0.6, 0, 0.8) },
};

const tex3 = (d: Uint8Array, x: number, y: number, z: number): Data3DTexture => {
  const t = new Data3DTexture(d as Uint8Array<ArrayBuffer>, x, y, z); t.format = RGBAFormat; t.type = UnsignedByteType; t.minFilter = t.magFilter = LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
};

export function initVolumes(L: LightVolume): void {
  U.uVol.value = tex3(L.data, ...L.dim); U.uVolMin.value.set(...L.min); U.uVolInv.value.set(1 / (L.dim[0] * L.cell), 1 / (L.dim[1] * L.cell), 1 / (L.dim[2] * L.cell));
  // medium grid
  const c = 5, dim = [0, 1, 2].map((i) => Math.ceil((BOUNDS.max[i] - BOUNDS.min[i]) / c)), [X, Y, Z] = dim, m = new Uint8Array(X * Y * Z * 4);
  for (let k = 0, o = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++, o += 4) {
    const x = BOUNDS.min[0] + (i + 0.5) * c, y = BOUNDS.min[1] + (j + 0.5) * c, z = BOUNDS.min[2] + (k + 0.5) * c, r = regionAt(x, y, z);
    m[o] = r.fog.color[0] * 255; m[o + 1] = r.fog.color[1] * 255; m[o + 2] = r.fog.color[2] * 255; m[o + 3] = Math.min(255, r.fog.density * 6000);
  }
  // blur so region borders are never visible as fog walls
  for (let pass = 0; pass < 2; pass++) for (const [d, n] of [[4, X], [4 * X, Y], [4 * X * Y, Z]] as const) {
    const s = m.slice(); for (let o = 0; o < m.length; o++) { const p = Math.floor(o / d) % n; m[o] = (s[p > 0 ? o - d : o] + 2 * s[o] + s[p < n - 1 ? o + d : o] + 2) >> 2; }
  }
  U.uMed.value = tex3(m, X, Y, Z); U.uMedMin.value.set(...BOUNDS.min); U.uMedInv.value.set(1 / (X * c), 1 / (Y * c), 1 / (Z * c));
  initNoise();
}
/** The grain that everything worn, dissolving or misty is made with. */
export function initNoise(): void {
  // tiling value noise, two octaves in rg and a slow one in b
  const N = 32, q = new Uint8Array(N * N * N * 4); let seed = 91; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const base = (n: number) => { const g = Float32Array.from({ length: n * n * n }, rnd); return (x: number, y: number, z: number) => { const f = n / N, a = x * f, b = y * f, e = z * f, i = Math.floor(a), j = Math.floor(b), k = Math.floor(e), s = (t: number) => t * t * (3 - 2 * t), u = s(a - i), v = s(b - j), w = s(e - k), G = (p: number, r: number, t: number) => g[(p % n) + n * ((r % n) + n * (t % n))]; const L2 = (p: number, r: number, t: number) => p + (r - p) * t; return L2(L2(L2(G(i, j, k), G(i + 1, j, k), u), L2(G(i, j + 1, k), G(i + 1, j + 1, k), u), v), L2(L2(G(i, j, k + 1), G(i + 1, j, k + 1), u), L2(G(i, j + 1, k + 1), G(i + 1, j + 1, k + 1), u), v), w); }; };
  const a4 = base(4), a8 = base(8), a16 = base(16), b4 = base(4), b8 = base(8), c4 = base(4);
  for (let k = 0, o = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++, o += 4) { q[o] = 255 * (a4(i, j, k) * 0.5 + a8(i, j, k) * 0.32 + a16(i, j, k) * 0.18); q[o + 1] = 255 * (b4(i, j, k) * 0.6 + b8(i, j, k) * 0.4); q[o + 2] = 255 * c4(i, j, k); q[o + 3] = 255 * a16(i, j, k); }
  const nt = tex3(q, N, N, N); nt.wrapS = nt.wrapT = nt.wrapR = RepeatWrapping; nt.needsUpdate = true; U.uNoise.value = nt;
}
export const VOL_GLSL = /* glsl */`
uniform highp sampler3D uVol; uniform vec3 uVolMin, uVolInv; uniform float uTime, uBake, uGloss;
vec4 volAt(vec3 p) {
  vec4 v = texture(uVol, (p - uVolMin) * uVolInv); v.rgb = v.rgb * v.rgb * ${LIGHT_SCALE.toFixed(1)};
  v.rgb = mix(vec3(dot(v.rgb, vec3(0.28, 0.56, 0.16))), v.rgb, 0.52); // the eye white-balances partway to coloured light
  // lamp light breathes a little; cool crystal light does not
  float warm = clamp((v.r - v.b * 1.25) / (v.r + 0.02), 0.0, 1.0);
  v.rgb *= 1.0 + warm * 0.055 * (sin(uTime * 9.1 + p.x * 0.31) * sin(uTime * 5.3 + p.z * 0.27) + 0.6 * sin(uTime * 2.3 + p.y));
  return v;
}
`;

export interface LitOpts {
  /** Rim response for characters, so silhouettes stay readable against dark stone. */
  rim?: number;
  /** Multiplies emissive by vertex colour (crystal, mushrooms, glyphs). */
  emissiveByColor?: boolean;
  /** Vertex sway in the wind; weight comes from height above the origin. */
  wind?: number;
  /** World-space moss and grime on upward faces. */
  weather?: number;
  /** Distance in metres at which the object starts to fade out in front of the camera instead of clipping through it. */
  nearFade?: number | { value: number };
  /** How much of a whole figure is there, 1 all of it and 0 none: thinned evenly over body, clothes and gear. */
  solid?: { value: number };
  /** Fine surface laid over the texture up close: repeats per texture tile, and strength. */
  detail?: [number, number];
  /** Extra emissive multiplier driven per material. */
  glow?: { value: number };
  /** Dissolve amount 0..1. */
  dissolve?: { value: number };
  /** Hit flash 0..1. */
  flash?: { value: number };
  /** A pale light round the edges 0..1, for somebody small who would be lost against what he is on. */
  lift?: { value: number };
  /** 1 for somebody who is not there: no more than light in the shape of a body, brightest at its edges, with the grain of the stone it came out of running up through it. */
  ghost?: { value: number };
}

/** Even grain between 0 and 1 over the screen, for thinning things out without blending. */
const GRAIN = 'fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))';

/** Adds baked volumetric light, reflections of it, and the usual character extras to any built-in lit material. */
export function lit<T extends Material>(mat: T, o: LitOpts = {}): T {
  const key = `lit:${o.rim ?? 0}:${o.emissiveByColor ? 1 : 0}:${o.wind ?? 0}:${o.weather ?? 0}:${typeof o.nearFade === 'object' ? 'u' : (o.nearFade ?? 0)}${o.solid ? 's' : ''}:${o.glow ? 1 : 0}:${o.dissolve ? 1 : 0}:${o.flash ? 1 : 0}${o.lift ? 'l' : ''}${o.ghost ? 'g' : ''}:${o.detail ?? ''}`;
  addPatch(mat, key, (s) => {
    Object.assign(s.uniforms, { uVol: U.uVol, uVolMin: U.uVolMin, uVolInv: U.uVolInv, uTime: U.uTime, uBake: U.uBake, uGloss: U.uGloss, uNoise: U.uNoise });
    if (typeof o.nearFade === 'object') s.uniforms.uNear = o.nearFade; if (o.solid) s.uniforms.uSolid = o.solid; if (o.glow) s.uniforms.uGlow = o.glow; if (o.dissolve) s.uniforms.uDissolve = o.dissolve; if (o.flash) s.uniforms.uFlash = o.flash; if (o.lift) s.uniforms.uLift = o.lift; if (o.ghost) s.uniforms.uGhost = o.ghost;
    let v = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vLitW;\n${o.wind ? 'uniform float uTime;' : ''}`);
    if (o.wind) v = v.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 wp = transformed;
        #ifdef USE_INSTANCING
          wp = (instanceMatrix * vec4(wp, 1.0)).xyz;
        #endif
        float g = sin(uTime * 1.1 + wp.x * 0.13 + wp.z * 0.21) * 0.6 + sin(uTime * 2.7 + wp.x * 0.61 + wp.z * 0.37) * 0.4;
        #ifdef USE_COLOR_ALPHA
          float k = color.a;
        #else
          float k = clamp(position.y, 0.0, 1.0);
        #endif
        transformed.xz += vec2(0.8, 0.5) * (0.35 + g) * k * ${(o.wind).toFixed(3)}; }`);
    v = v.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 lw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          lw = instanceMatrix * lw;
        #endif
        vLitW = (modelMatrix * lw).xyz; }`);
    s.vertexShader = v;
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLitW;\nuniform highp sampler3D uNoise;\n${VOL_GLSL}
      ${o.glow ? 'uniform float uGlow;' : ''} ${o.dissolve ? 'uniform float uDissolve;' : ''} ${o.flash ? 'uniform float uFlash;' : ''} ${o.lift ? 'uniform float uLift;' : ''} ${o.ghost ? 'uniform float uGhost;' : ''} ${typeof o.nearFade === 'object' ? 'uniform float uNear;' : o.nearFade ? `const float uNear = ${o.nearFade.toFixed(2)};` : ''} ${o.solid ? 'uniform float uSolid;' : ''}\nfloat litSun = 1.0;`);
    if (o.dissolve) f = f.replace('#include <map_fragment>', `#include <map_fragment>
      float dn = texture(uNoise, vLitW * 0.35).r * 0.7 + texture(uNoise, vLitW * 1.3).g * 0.3; if (uDissolve > 0.0 && dn < uDissolve * 1.15 - 0.08) discard;`);
    if (o.nearFade) f = f.replace('#include <map_fragment>', `#include <map_fragment>
      { float d = length(vViewPosition), g = ${GRAIN}; if (d < uNear && (d - uNear * 0.4) / (uNear * 0.6) < g) discard;${o.solid ? ' if (uSolid <= g) discard;' : ''} }`);
    if (o.detail) { s.uniforms.uDetail = U.uDetail; f = f.replace('#include <common>', '#include <common>\nuniform sampler2D uDetail;').replace('#include <map_fragment>', `#include <map_fragment>
      vec4 dtl = texture2D(uDetail, vMapUv * ${o.detail[0].toFixed(3)}); float dtk = smoothstep(8.0, 1.5, length(vViewPosition)) * ${o.detail[1].toFixed(2)}; diffuseColor.rgb *= mix(1.0, 0.45 + 1.1 * dtl.b, dtk);`).replace('#include <normal_fragment_maps>', DETAIL_NORMAL); }
    if (o.weather) f = f.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 wn = inverseTransformDirection(normalize(vNormal), viewMatrix); float n = texture(uNoise, vLitW * 0.045).r, n2 = texture(uNoise, vLitW * 0.19).g;
        diffuseColor.rgb *= 0.82 + 0.36 * n;
        float m = smoothstep(0.25, 0.85, wn.y) * smoothstep(0.47, 0.62, n * 0.55 + n2 * 0.45) * ${o.weather.toFixed(2)};
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.095, 0.04) * (0.7 + n2), m * 0.8); }`);
    if (o.emissiveByColor) f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n #ifdef USE_COLOR\n totalEmissiveRadiance *= vColor.rgb;\n #endif');
    if (o.glow) f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= uGlow;');
    if (o.dissolve) f = f.replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\n if (uDissolve > 0.0) totalEmissiveRadiance += vec3(0.1, 0.9, 0.75) * 2.2 * smoothstep(0.12, 0.0, dn - uDissolve * 1.15 + 0.08);');
    // sunlight is gated by baked visibility so it never leaks underground or past the shadow map
    f = f.replace('#include <lights_fragment_begin>', `
      vec3 litN = inverseTransformDirection(normal, viewMatrix), litG = inverseTransformDirection(normalize(vNormal), viewMatrix);
      vec4 litV = volAt(vLitW + litN * 0.75 + litG * 0.35);
      // the volume has no direction of its own, but how it changes along the bumped normal tells where the light is
      ${o.rim ? '' : `{ float a = dot(volAt(vLitW + litG * 1.1).rgb, vec3(0.3, 0.55, 0.15)), b = dot(litV.rgb, vec3(0.3, 0.55, 0.15)); litV.rgb *= clamp(pow((b + 0.012) / (a + 0.012), 5.0), 0.4, 2.1) * mix(0.66, 1.16, smoothstep(0.0, 0.5, b)); }`}
      litSun = smoothstep(0.02, 0.4, litV.a);
      ${PATCHED_LIGHTS}
      #if defined( RE_IndirectDiffuse )
        irradiance += litV.rgb * uBake;
      #endif
      #if defined( RE_IndirectSpecular )
      { vec3 R = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix); float gl = 1.0 - material.roughness;
        // the volume holds irradiance; squaring the far tap turns nearby lamps into highlights and leaves plain rock dim
        vec3 e = volAt(vLitW + litG * 0.4 + R * mix(0.8, 1.8, gl)).rgb, e2 = volAt(vLitW + litG * 0.3 + R * mix(1.6, 5.0, gl)).rgb; radiance += (e * 0.12 + e2 * e2 * 0.10) * uGloss * (0.35 + gl); }
      #endif
      ${o.rim ? `{ float fr = pow(1.0 - saturate(dot(normal, geometryViewDir)), 3.2); vec3 e = volAt(vLitW + litN * 2.2 - inverseTransformDirection(geometryViewDir, viewMatrix) * 1.2).rgb; reflectedLight.indirectSpecular += e * fr * ${o.rim.toFixed(2)} * (0.35 + 0.65 * diffuseColor.rgb); }` : ''}`);
    if (o.lift) f = f.replace('#include <opaque_fragment>', '{ float e = 1.0 - saturate(dot(normal, normalize(vViewPosition))); outgoingLight += vec3(0.66, 0.94, 1.0) * (uLift * (0.10 + 0.90 * e * e)); }\n#include <opaque_fragment>');
    if (o.ghost) f = f.replace('#include <opaque_fragment>', `if (uGhost > 0.0) { float e = 1.0 - saturate(dot(normal, normalize(vViewPosition))), l = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
        float a = texture(uNoise, vec3(vLitW.x * 0.5, vLitW.y * 0.34 - uTime * 0.11, vLitW.z * 0.5)).r, b = texture(uNoise, vec3(vLitW.x * 1.7, vLitW.y * 0.9 - uTime * 0.23, vLitW.z * 1.7)).g, w = smoothstep(0.42, 0.66, a * 0.6 + b * 0.4);
        vec3 g = vec3(0.07, 0.62, 0.5) * (0.06 + 0.5 * sqrt(l) + 0.3 * w) + vec3(0.25, 1.0, 0.84) * (1.15 * e * e * e + 0.16 * w * e); outgoingLight = mix(outgoingLight, g + outgoingLight * 0.12, uGhost); }\n#include <opaque_fragment>`);
    if (o.flash) f = f.replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(1.0, 0.32, 0.2) * 1.4, uFlash * 0.55);\n#include <opaque_fragment>');
    s.fragmentShader = f;
  });
  return mat;
}

/** Patches every material under a loaded model. */
export function litTree(root: { traverse(f: (o: unknown) => void): void }, o: LitOpts, each?: (m: Material) => void): void {
  const seen = new Set<Material>(); root.traverse((n) => { const ms = (n as { material?: Material | Material[] }).material; for (const m of Array.isArray(ms) ? ms : ms ? [ms] : []) if (!seen.has(m)) { seen.add(m); lit(m, o); each?.(m); } });
}
