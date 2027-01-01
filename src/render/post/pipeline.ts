import {
  BufferAttribute, BufferGeometry, Camera, Color, DepthTexture, HalfFloatType, LinearFilter, Matrix4, Mesh, NearestFilter, NoBlending, PerspectiveCamera, RawShaderMaterial, RGBAFormat, Scene, UnsignedByteType, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget, GLSL3, type Texture, type IUniform,
} from 'three';
import { SUN_DIR } from '../../world/light.ts';
import { U, VOL_GLSL } from '../lit.ts';
import type { Quality } from '../quality.ts';

const VERT = 'in vec3 position; out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HEAD = 'precision highp float; precision highp sampler3D; in vec2 vUv;\n';
const pass = (frag: string, uniforms: Record<string, IUniform>, defines: Record<string, string | number> = {}) => new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: `precision highp float;\n${VERT}`, fragmentShader: HEAD + frag, uniforms, defines, depthTest: false, depthWrite: false, blending: NoBlending });

/** Haze lit by the baked volume, plus screen-space contact occlusion, in one half-resolution pass. */
const AIR = /* glsl */`
layout(location = 0) out vec4 oFog; layout(location = 1) out vec4 oAO;
uniform sampler2D tDepth; uniform mat4 uInvP, uInvV, uP; uniform vec3 uCam; uniform vec2 uRes; uniform float uFogK, uFrame;
uniform highp sampler3D uMed, uNoise; uniform vec3 uMedMin, uMedInv, uSunDir, uSunCol; uniform vec4 uL[5]; uniform vec3 uLc[5]; uniform float uSense;
${VOL_GLSL}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec3 viewPos(vec2 uv) { float d = texture(tDepth, uv).r; vec4 p = uInvP * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
void main() {
  float z = texture(tDepth, vUv).r; vec3 V = viewPos(vUv); float dist = z >= 1.0 ? 400.0 : length(V); vec3 dir = normalize((uInvV * vec4(V, 0.0)).xyz);
  float j = ign(gl_FragCoord.xy + 5.588 * mod(uFrame, 8.0) * 0.0);
  // ---- haze
  float far = min(dist, 95.0), T = 1.0; vec3 acc = vec3(0.0); float mu = dot(dir, uSunDir), ph = 0.35 + 0.65 * pow(max(mu, 0.0), 5.0) * 2.2;
  float prev = 0.0;
  for (int i = 0; i < STEPS; i++) {
    float a = (float(i) + j) / float(STEPS), t = far * (0.25 * a + 0.75 * a * a), dt = t - prev; prev = t; if (dt <= 0.0) continue; vec3 p = uCam + dir * (t - dt * 0.5);
    vec3 q = (p - uMedMin) * uMedInv; vec4 med = texture(uMed, clamp(q, 0.0, 1.0)); float n = texture(uNoise, p * vec3(0.03, 0.055, 0.03) + vec3(uTime * 0.006, uTime * 0.002, 0.0)).r;
    float dens = med.a * 0.0425 * uFogK * (0.45 + 1.15 * n * n * 1.7); vec3 uv = (p - uVolMin) * uVolInv; bool in_ = all(greaterThan(uv, vec3(0.0))) && all(lessThan(uv, vec3(1.0)));
    vec4 v = in_ ? volAt(p) : vec4(0.16, 0.13, 0.12, 1.0); vec3 tint = mix(vec3(1.0), med.rgb * 1.9, 0.36);
    vec3 L = v.rgb * 0.23 * tint + uSunCol * v.a * ph;
    for (int k = 0; k < 5; k++) { vec3 d = uL[k].xyz - p; float d2 = dot(d, d), r = uL[k].w; if (r > 0.0 && d2 < r * r) { float f = 1.0 - d2 / (r * r); L += uLc[k] * f * f / (1.0 + d2 * 1.4); } }
    float e = exp(-dens * dt); acc += T * L * (1.0 - e); T *= e;
  }
  if (z >= 1.0) { T = mix(T, 1.0, 0.75); acc *= 0.45; }
  oFog = vec4(acc, T);
  // ---- occlusion
  float ao = 1.0;
  #if AO > 0
  if (z < 1.0 && dist < 60.0) {
    vec2 px = 1.0 / uRes; vec3 r1 = viewPos(vUv + vec2(px.x, 0.0)) - V, r0 = V - viewPos(vUv - vec2(px.x, 0.0)), u1 = viewPos(vUv + vec2(0.0, px.y)) - V, u0 = V - viewPos(vUv - vec2(0.0, px.y));
    vec3 N = normalize(cross(abs(r1.z) < abs(r0.z) ? r1 : r0, abs(u1.z) < abs(u0.z) ? u1 : u0)); float R = 0.75, sr = R * uP[1][1] / -V.z * 0.5, occ = 0.0, ang = j * 6.2831853;
    sr = min(sr, 0.16);
    for (int i = 0; i < AO; i++) { float f = (float(i) + 0.5) / float(AO), a = ang + float(i) * 2.39996; f *= (i & 1) == 1 ? 0.34 : 1.15; // every other tap hugs the surface, for the dark line where things touch
      vec2 o = vec2(cos(a), sin(a) ) * f * sr; o.x *= uRes.y / uRes.x; vec3 s = viewPos(vUv + o) - V; float l2 = dot(s, s), c = dot(s, N) - 0.018 * -V.z * 0.12 - 0.012; occ += max(c, 0.0) / (l2 + 0.03) * smoothstep(R * R * 2.4, 0.0, l2); }
    ao = clamp(1.0 - occ / float(AO) * 1.3, 0.0, 1.0); ao = mix(ao, 1.0, smoothstep(35.0, 60.0, dist));
  }
  #endif
  oAO = vec4(ao, 0.0, 0.0, 1.0);
}`;
const BLUR = /* glsl */`
layout(location = 0) out vec4 oFog; layout(location = 1) out vec4 oAO; uniform sampler2D tFog, tAO, tDepth; uniform vec2 uStep; uniform float uNear, uFar;
float lin(float d) { return uNear * uFar / (uFar - d * (uFar - uNear)); }
void main() { float d0 = lin(texture(tDepth, vUv).r), W = 0.0; vec4 f = vec4(0.0); float a = 0.0;
  for (int i = -3; i <= 3; i++) { vec2 u = vUv + uStep * float(i); float d = lin(texture(tDepth, u).r), w = exp(-float(i * i) * 0.13) * exp(-abs(d - d0) / (0.06 * d0 + 0.06)) + 1e-4; f += texture(tFog, u) * w; a += texture(tAO, u).r * w; W += w; }
  oFog = f / W; oAO = vec4(a / W); }`;
/** Depth-aware upsample of the air pass onto the scene. */
const MERGE = /* glsl */`
out vec4 o; uniform sampler2D tScene, tFog, tAO, tDepth; uniform vec2 uLow; uniform float uNear, uFar;
float lin(float d) { return uNear * uFar / (uFar - d * (uFar - uNear)); }
void main() { vec4 c = texture(tScene, vUv); float d0 = lin(texture(tDepth, vUv).r); vec2 p = vUv * uLow - 0.5, b = floor(p), f = p - b; vec4 fog = vec4(0.0); float ao = 0.0, W = 0.0;
  for (int i = 0; i < 4; i++) { vec2 k = vec2(i & 1, i >> 1), u = (b + k + 0.5) / uLow; float w = (k.x > 0.5 ? f.x : 1.0 - f.x) * (k.y > 0.5 ? f.y : 1.0 - f.y), d = lin(texture(tDepth, u).r); w = w * exp(-abs(d - d0) / (0.05 * d0 + 0.05)) + 1e-5; fog += texture(tFog, u) * w; ao += texture(tAO, u).r * w; W += w; }
  fog /= W; ao /= W; vec3 h = clamp(c.rgb, 0.0, 60.0); float l = dot(h, vec3(0.3, 0.6, 0.1)); h *= mix(ao, 1.0, clamp(l * 0.35, 0.0, 0.75)); o = vec4(h * fog.a + fog.rgb, 1.0); if (any(isnan(o)) || any(isinf(o))) o = vec4(0.0, 0.0, 0.0, 1.0); }`;
const DOWN = /* glsl */`
out vec4 o; uniform sampler2D t; uniform vec2 px; uniform float uFirst;
vec3 s(vec2 d) { return texture(t, vUv + d * px).rgb; }
void main() { vec3 a = s(vec2(-2, 2)), b = s(vec2(0, 2)), c = s(vec2(2, 2)), d = s(vec2(-2, 0)), e = s(vec2(0)), f = s(vec2(2, 0)), g = s(vec2(-2, -2)), h = s(vec2(0, -2)), i = s(vec2(2, -2)), j = s(vec2(-1, 1)), k = s(vec2(1, 1)), l = s(vec2(-1, -1)), m = s(vec2(1, -1));
  vec3 r = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  if (uFirst > 0.0) { float br = max(r.r, max(r.g, r.b)); r /= 1.0 + br * 0.06; r *= smoothstep(0.55, 2.4, br * uFirst) * 0.9 + 0.1; } o = vec4(r, 1.0); }`;
const UP = /* glsl */`
out vec4 o; uniform sampler2D t, tb; uniform vec2 px; uniform float k;
void main() { vec3 r = vec3(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) r += texture(t, vUv + vec2(x, y) * px).rgb * float((2 - abs(x)) * (2 - abs(y))); o = vec4(texture(tb, vUv).rgb + r / 16.0 * k, 1.0); }`;
const FINAL = /* glsl */`
out vec4 o; uniform sampler2D t, tBloom; uniform vec2 uRes; uniform float uExp, uTime, uBloom, uSense, uKeen, uHurt, uBright, uVig, uSat, uLuma, uSharp; uniform vec3 uSenseTint, uGrade;
vec3 aces(vec3 c) { c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c; vec3 a = c * (c + 0.0245786) - 0.000090537, b = c * (0.983729 * c + 0.4329510) + 0.238081; return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * (a / b), 0.0, 1.0); }
void main() { vec2 q = vUv - 0.5; float r2 = dot(q, q); vec3 c = texture(t, vUv).rgb;
  // crisp edges, held between the neighbours so nothing gets a halo
  { vec3 a = textureOffset(t, vUv, ivec2(0, 1)).rgb, b = textureOffset(t, vUv, ivec2(0, -1)).rgb, d = textureOffset(t, vUv, ivec2(1, 0)).rgb, e = textureOffset(t, vUv, ivec2(-1, 0)).rgb, lo = min(c, min(min(a, b), min(d, e))), hi = max(c, max(max(a, b), max(d, e))); vec3 s = c + (c * 4.0 - a - b - d - e) * uSharp; c = clamp(s, lo * 0.92, hi * 1.04); }
  if (uSense > 0.01) { vec2 d = q * r2 * 0.02 * uSense; c.r = texture(t, vUv + d).r; c.b = texture(t, vUv - d).b; }
  c = (c + texture(tBloom, vUv).rgb * uBloom) * uExp; float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // keen eyes open up what is dark and leave alone what is bright
  if (uSense > 0.0) { float g = 1.0 + uKeen * uSense / (1.0 + l * 11.0); c *= g; l *= g; }
  // split tone: cool shadows, warm lights
  c *= mix(uGrade, vec3(1.045, 1.0, 0.95), smoothstep(0.02, 0.75, l)); c = mix(vec3(l), c, uSat);
  if (uSense > 0.0) { vec3 s = mix(vec3(l), c, 0.36) * uSenseTint * 1.06 + uSenseTint * 0.012; c = mix(c, s, uSense * 0.85); }
  c = aces(c * 1.12); c = pow(c, vec3(1.0 / 2.2)); c = mix(c, c * c * (3.0 - 2.0 * c), 0.16);
  float v = smoothstep(0.95, 0.18, r2 * (1.55 + uSense * 0.9) * uVig); c *= mix(0.42, 1.0, v); c = mix(c, vec3(0.42, 0.03, 0.02), uHurt * smoothstep(0.1, 0.5, r2) * 0.75);
  float g = fract(sin(dot(gl_FragCoord.xy + mod(uTime * 60.0, 97.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5; c += g * 0.014; c = pow(max(c, 0.0), vec3(1.0 / uBright)); o = vec4(c, uLuma > 0.5 ? dot(c, vec3(0.299, 0.587, 0.114)) : 1.0); }`;
const FXAA = /* glsl */`
out vec4 o; uniform sampler2D t; uniform vec2 px;
void main() { vec4 m = texture(t, vUv); float M = m.a, nw = textureOffset(t, vUv, ivec2(-1, 1)).a, ne = textureOffset(t, vUv, ivec2(1, 1)).a, sw = textureOffset(t, vUv, ivec2(-1, -1)).a, se = textureOffset(t, vUv, ivec2(1, -1)).a; float lo = min(M, min(min(nw, ne), min(sw, se))), hi = max(M, max(max(nw, ne), max(sw, se)));
  if (hi - lo < max(0.04, hi * 0.11)) { o = vec4(m.rgb, 1.0); return; } vec2 d = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se)); d.y = -d.y; d = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se)); float r = max((nw + ne + sw + se) * 0.03125, 0.0078125), k = 1.0 / (min(abs(d.x), abs(d.y)) + r); d = clamp(d * k, -8.0, 8.0) * px;
  vec4 A = 0.5 * (texture(t, vUv + d * (1.0 / 3.0 - 0.5)) + texture(t, vUv + d * (2.0 / 3.0 - 0.5))), B = A * 0.5 + 0.25 * (texture(t, vUv - d * 0.5) + texture(t, vUv + d * 0.5)); o = vec4(B.a < lo || B.a > hi ? A.rgb : B.rgb, 1.0); }`;

export interface AirLight { x: number; y: number; z: number; r: number; c: Color; k: number }
/** Owns every render target. Scene in linear HDR, air (fog + occlusion), merge, bloom, grade. */
export class Pipeline {
  readonly look = { exposure: 1, bloom: 0.11, sense: 0, /** How much an animal's sense lifts the dark. */ keen: 0, hurt: 0, bright: 1, vig: 1, sat: 1.04, grade: new Color(0.9, 1.02, 1.08), fog: 1, sunCol: new Color(1, 0.62, 0.34).multiplyScalar(0.42) };
  readonly lights: AirLight[] = [];
  private readonly gl: WebGLRenderer; private q: Quality; private w = 1; private h = 1; private frame = 0;
  private rt!: WebGLRenderTarget; get target(): WebGLRenderTarget { return this.rt; } private air!: WebGLRenderTarget; private air2!: WebGLRenderTarget; private hdr!: WebGLRenderTarget; private ldr: WebGLRenderTarget | null = null; private mips: WebGLRenderTarget[] = []; private ups: WebGLRenderTarget[] = [];
  private readonly scene = new Scene(); private readonly quad: Mesh; private readonly cam = new Camera();
  private mAir!: RawShaderMaterial; private readonly mBlur: RawShaderMaterial; private readonly mMerge: RawShaderMaterial; private readonly mDown: RawShaderMaterial; private readonly mUp: RawShaderMaterial; private readonly mFinal: RawShaderMaterial; private readonly mFxaa: RawShaderMaterial;
  constructor(gl: WebGLRenderer, q: Quality) {
    this.gl = gl; this.q = q; const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.quad = new Mesh(g); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const V = (v: unknown = null): IUniform => ({ value: v });
    this.mBlur = pass(BLUR, { tFog: V(), tAO: V(), tDepth: V(), uStep: V(new Vector2()), uNear: V(0.1), uFar: V(600) }); this.mMerge = pass(MERGE, { tScene: V(), tFog: V(), tAO: V(), tDepth: V(), uLow: V(new Vector2()), uNear: V(0.1), uFar: V(600) });
    this.mDown = pass(DOWN, { t: V(), px: V(new Vector2()), uFirst: V(0) }); this.mUp = pass(UP, { t: V(), tb: V(), px: V(new Vector2()), k: V(1) });
    this.mFinal = pass(FINAL, { t: V(), tBloom: V(), uRes: V(new Vector2()), uExp: V(1), uTime: U.uTime, uBloom: V(0.1), uSense: V(0), uKeen: V(0), uHurt: V(0), uBright: V(1), uVig: V(1), uSat: V(1), uLuma: V(0), uSharp: V(0.3), uSenseTint: U.uSenseTint, uGrade: V(new Color(1, 1, 1)) }); this.mFxaa = pass(FXAA, { t: V(), px: V(new Vector2()) });
    this.setQuality(q);
  }
  setQuality(q: Quality): void {
    this.q = q; this.mAir?.dispose(); const V = (v: unknown = null): IUniform => ({ value: v });
    this.mAir = pass(AIR, { tDepth: V(), uInvP: V(new Matrix4()), uInvV: V(new Matrix4()), uP: V(new Matrix4()), uCam: V(new Vector3()), uRes: V(new Vector2()), uFogK: V(1), uFrame: V(0), uMed: U.uMed, uMedMin: U.uMedMin, uMedInv: U.uMedInv, uNoise: U.uNoise, uSunDir: V(new Vector3(...SUN_DIR).normalize()), uSunCol: V(this.look.sunCol), uL: V(Array.from({ length: 5 }, () => new Vector4())), uLc: V(Array.from({ length: 5 }, () => new Color(0, 0, 0))), uSense: U.uSense, uVol: U.uVol, uVolMin: U.uVolMin, uVolInv: U.uVolInv, uTime: U.uTime, uBake: U.uBake, uGloss: U.uGloss }, { STEPS: q.fogSteps, AO: q.aoSamples });
    if (this.w > 1) this.resize(this.w, this.h, true);
  }
  resize(w: number, h: number, force = false): void {
    if (!force && w === this.w && h === this.h) return; this.free(); this.w = w; this.h = h; const q = this.q, half = { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false } as const;
    const d = new DepthTexture(w, h, UnsignedIntType); d.minFilter = d.magFilter = NearestFilter; this.rt = new WebGLRenderTarget(w, h, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, samples: q.msaa, depthTexture: d, depthBuffer: true });
    const lw = Math.max(1, Math.round(w * q.fogScale)), lh = Math.max(1, Math.round(h * q.fogScale)), mrt = () => { const t = new WebGLRenderTarget(lw, lh, { ...half, count: 2 }); t.textures[1].type = UnsignedByteType; return t; }; this.air = mrt(); this.air2 = mrt();
    this.hdr = new WebGLRenderTarget(w, h, half); if (q.fxaa) this.ldr = new WebGLRenderTarget(w, h, { ...half, type: UnsignedByteType });
    for (let i = 0, a = w, b = h; i < q.bloom; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push(new WebGLRenderTarget(a, b, half)); if (i < q.bloom - 1) this.ups.push(new WebGLRenderTarget(a, b, half)); }
  }
  private free(): void { this.rt?.depthTexture?.dispose(); this.rt?.dispose(); this.air?.dispose(); this.air2?.dispose(); this.hdr?.dispose(); this.ldr?.dispose(); this.ldr = null; for (const m of [...this.mips, ...this.ups]) m.dispose(); this.mips = []; this.ups = []; }
  private blit(m: RawShaderMaterial, to: WebGLRenderTarget | null): void { this.quad.material = m; this.gl.setRenderTarget(to); this.gl.render(this.scene, this.cam); }
  render(scene: Scene, cam: PerspectiveCamera): void {
    const gl = this.gl, L = this.look, dep = this.rt.depthTexture as Texture, u = this.mAir.uniforms; this.frame++;
    gl.setRenderTarget(this.rt); gl.clear(); gl.render(scene, cam);
    const auto = gl.info.autoReset; gl.info.autoReset = false; gl.shadowMap.autoUpdate = false;
    u.tDepth.value = dep; (u.uInvP.value as Matrix4).copy(cam.projectionMatrixInverse); (u.uInvV.value as Matrix4).copy(cam.matrixWorld); (u.uP.value as Matrix4).copy(cam.projectionMatrix); (u.uCam.value as Vector3).setFromMatrixPosition(cam.matrixWorld); (u.uRes.value as Vector2).set(this.air.width, this.air.height); u.uFogK.value = L.fog; u.uFrame.value = this.frame;
    for (let i = 0; i < 5; i++) { const l = this.lights[i], v = u.uL.value as Vector4[], c = u.uLc.value as Color[]; if (l && l.k > 0) { v[i].set(l.x, l.y, l.z, l.r); c[i].copy(l.c).multiplyScalar(l.k); } else v[i].set(0, 0, 0, 0); }
    this.blit(this.mAir, this.air); const b = this.mBlur.uniforms; b.tDepth.value = dep; b.uNear.value = this.mMerge.uniforms.uNear.value = cam.near; b.uFar.value = this.mMerge.uniforms.uFar.value = cam.far;
    b.tFog.value = this.air.textures[0]; b.tAO.value = this.air.textures[1]; (b.uStep.value as Vector2).set(1 / this.air.width, 0); this.blit(this.mBlur, this.air2); b.tFog.value = this.air2.textures[0]; b.tAO.value = this.air2.textures[1]; (b.uStep.value as Vector2).set(0, 1 / this.air.height); this.blit(this.mBlur, this.air);
    const m = this.mMerge.uniforms; m.tScene.value = this.rt.texture; m.tFog.value = this.air.textures[0]; m.tAO.value = this.air.textures[1]; m.tDepth.value = dep; (m.uLow.value as Vector2).set(this.air.width, this.air.height); this.blit(this.mMerge, this.hdr);
    let src = this.hdr; for (let i = 0; i < this.mips.length; i++) { const d = this.mDown.uniforms; d.t.value = src.texture; (d.px.value as Vector2).set(1 / src.width, 1 / src.height); d.uFirst.value = i ? 0 : L.exposure; this.blit(this.mDown, this.mips[i]); src = this.mips[i]; }
    for (let i = this.ups.length - 1; i >= 0; i--) { const p = this.mUp.uniforms; p.t.value = src.texture; p.tb.value = this.mips[i].texture; (p.px.value as Vector2).set(1 / src.width, 1 / src.height); this.blit(this.mUp, this.ups[i]); src = this.ups[i]; }
    const f = this.mFinal.uniforms; f.t.value = this.hdr.texture; f.tBloom.value = src.texture; (f.uRes.value as Vector2).set(this.w, this.h); f.uExp.value = L.exposure; f.uBloom.value = L.bloom; f.uSense.value = L.sense; f.uKeen.value = L.keen; f.uHurt.value = L.hurt; f.uBright.value = L.bright; f.uVig.value = L.vig; f.uSat.value = L.sat; f.uSharp.value = this.q.sharpen; (f.uGrade.value as Color).copy(L.grade);
    f.uLuma.value = this.ldr ? 1 : 0; if (this.ldr) { this.blit(this.mFinal, this.ldr); const x = this.mFxaa.uniforms; x.t.value = this.ldr.texture; (x.px.value as Vector2).set(1 / this.w, 1 / this.h); this.blit(this.mFxaa, null); } else this.blit(this.mFinal, null);
    gl.info.autoReset = auto; gl.shadowMap.autoUpdate = true;
  }
  dispose(): void { this.free(); for (const m of [this.mAir, this.mBlur, this.mMerge, this.mDown, this.mUp, this.mFinal, this.mFxaa]) m.dispose(); this.quad.geometry.dispose(); }
}
