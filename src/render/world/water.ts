import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Vector3, Box3 } from 'three';
import { FALLS, WATERS, type Fall, type Water } from '../../world/layout.ts';
import { lit, U, VOL_GLSL } from '../lit.ts';
import { addPatch } from '../shaderPatch.ts';
import { touches, type RegionSet } from './terrain.ts';

/** Flowing, reflective surface: two scrolling noise layers for ripples, foam along the banks, body colour by view angle. */
function waterMaterial(w: Water, level: { value: number }): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: new Color(...w.color), roughness: 0.05, metalness: 0, transparent: true, opacity: w.kind === 'pool' ? 0.72 : 0.86, depthWrite: true });
  const speed = { stream: 0.55, channel: 1.5, pool: 0.02, abyss: 0.05, fall: 1 }[w.kind], scale = w.kind === 'abyss' ? 0.05 : w.kind === 'pool' ? 0.5 : 0.42;
  addPatch(m, `water:${w.kind}`, (s) => {
    s.uniforms.uNoise = U.uNoise; s.uniforms.uLevel = level;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vFlow = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFlow; uniform float uLevel;')
      .replace('#include <normal_fragment_maps>', /* glsl */`
      { float sp = ${speed.toFixed(3)} * uTime; vec2 a = vec2(vFlow.x * 1.2, vFlow.y - sp) * ${scale.toFixed(3)}, b = vec2(vFlow.x * 0.7 + 3.1, vFlow.y * 1.3 - sp * 1.35) * ${(scale * 2.3).toFixed(3)};
        float e = 0.03; float t = uTime * 0.05;
        #define WH(p, q) (texture(uNoise, vec3(p, t)).r * 0.65 + texture(uNoise, vec3(q, t * 1.7 + 0.4)).r * 0.35)
        float h0 = WH(a, b), hx = WH(a + vec2(e, 0.0), b + vec2(e, 0.0)), hy = WH(a + vec2(0.0, e), b + vec2(0.0, e));
        vec2 g = vec2(h0 - hx, h0 - hy) / e * ${w.kind === 'pool' ? '0.05' : w.kind === 'abyss' ? '0.12' : '0.24'};
        normal = normalize((viewMatrix * vec4(normalize(vec3(g.x, 1.0, g.y)), 0.0)).xyz);
        ${w.kind === 'stream' || w.kind === 'channel' ? `float edge = abs(vFlow.x) / ${(w.w / 2).toFixed(2)}, lace = texture(uNoise, vec3(vFlow.x * 0.9, (vFlow.y - sp * 1.1) * 0.55, t * 3.0)).a; float foam = smoothstep(0.80, 1.02, edge + (h0 - 0.5) * 0.7) * smoothstep(0.35, 0.62, lace) * 0.7 + smoothstep(0.60, 0.72, h0) * smoothstep(0.52, 0.7, lace) * 0.4; diffuseColor.rgb *= mix(0.22, 0.75, edge * edge); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.78, 0.78), foam * uLevel); diffuseColor.a = mix(diffuseColor.a, 0.95, foam); roughnessFactor = mix(roughnessFactor, 0.6, foam);` : ''}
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

const FALL_FRAG = /* glsl */`
uniform highp sampler3D uNoise; uniform float uFlow, uH; uniform vec3 uTint; varying vec2 vUv; varying vec3 vP; ${VOL_GLSL}
void main() {
  float y = vUv.y * uH, sp = uTime * (3.4 + 2.2 * sqrt(max(uH - y, 0.0) / uH));
  float n = texture(uNoise, vec3(vUv.x * 1.3, (y + sp) * 0.055, 0.2)).r, m = texture(uNoise, vec3(vUv.x * 3.7 + 0.3, (y + sp * 1.25) * 0.035, 0.7)).a, s = texture(uNoise, vec3(vUv.x * 7.0, (y + sp * 1.1) * 0.012, 0.4)).r;
  float edge = smoothstep(0.0, 0.22, vUv.x + (n - 0.5) * 0.3) * smoothstep(1.0, 0.78, vUv.x + (m - 0.5) * 0.3);
  float a = edge * (0.28 + 0.55 * smoothstep(0.35, 0.75, n * 0.45 + m * 0.3 + s * 0.35)) * mix(0.55, 1.0, vUv.y);
  a *= smoothstep(0.0, 0.05, vUv.y) * uFlow; vec3 e = volAt(vP + vec3(0.0, 0.3, 0.0)).rgb * uBake;
  vec3 c = uTint * (e * (0.12 + 0.3 * s * m) + 0.004); gl_FragColor = vec4(c, a);
}`;
export class WaterWorld {
  readonly group = new Group(); readonly flow = { value: 0 }; private channel: Mesh | null = null; private sheets: { m: ShaderMaterial; f: Fall }[] = []; private chan: Water | null = null;
  constructor(out: RegionSet[]) {
    this.group.name = 'water';
    for (const w of WATERS) {
      let g: BufferGeometry; const level = w.flag ? this.flow : { value: 1 };
      if (w.kind === 'stream' || w.kind === 'channel') g = ribbon(w.kind === 'stream' ? curve(w.p) : w.p, w.w);
      else { const l = w.l ?? w.w; g = new PlaneGeometry(w.w * (w.kind === 'pool' ? 1.25 : 1), l * (w.kind === 'pool' ? 1.25 : 1), 1, 1); g.rotateX(-Math.PI / 2); g.translate(...w.p[0]); const uv = g.attributes.uv as BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, w.kind === 'pool' ? uv.getX(i) * 2 - 1 : uv.getX(i) * w.w, w.kind === 'pool' ? uv.getY(i) * 2 - 1 : uv.getY(i) * l); }
      const m = new Mesh(g, waterMaterial(w, level)); m.receiveShadow = false; m.renderOrder = 2; m.name = w.id; this.group.add(m); if (w.flag) { this.channel = m; this.chan = w; }
      g.computeBoundingBox(); const b = g.boundingBox!, rs = touches(b.min.toArray(), b.max.toArray(), 0); rs.add(w.region); out.push({ mesh: m, regions: rs, box: b });
    }
    for (const f of FALLS) {
      const h = f.top[1] - f.bottom, m = new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uVol: U.uVol, uVolMin: U.uVolMin, uVolInv: U.uVolInv, uTime: U.uTime, uBake: U.uBake, uGloss: U.uGloss, uNoise: U.uNoise, uFlow: f.flag ? this.flow : { value: 1 }, uH: { value: h }, uTint: { value: new Color(0.78, 0.95, 1) } },
        vertexShader: `varying vec2 vUv; varying vec3 vP; uniform float uH; void main() { vUv = uv; vec3 p = position; p.z += (1.0 - uv.y) * (1.0 - uv.y) * 0.0 + sqrt(max(1.0 - uv.y, 0.0)) * 0.9 + sin(uv.x * 3.14159) * 0.35; vec4 w = modelMatrix * vec4(p, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: FALL_FRAG });
      const g = new PlaneGeometry(f.w, h, 8, 12); g.translate(0, -h / 2, 0); const q = new Mesh(g, m); q.position.set(...f.top); q.rotation.y = (f.yaw * Math.PI) / 180; q.renderOrder = 3; this.group.add(q); this.sheets.push({ m, f });
      const box = new Box3().setFromCenterAndSize(new Vector3(f.top[0], f.top[1] - h / 2, f.top[2]), new Vector3(f.w + 2, h, f.w + 2)); out.push({ mesh: q, regions: new Set([f.region, ...touches(box.min.toArray(), box.max.toArray(), 0)]), box });
    }
  }
  /** Raises the channel once the sluice opens. */
  update(running: boolean, dt: number): void {
    const f = this.flow; f.value += ((running ? 1 : 0) - f.value) * Math.min(1, dt * 0.45); if (this.channel && this.chan) { this.channel.position.y = (this.chan.off ?? 0) * (1 - f.value); this.channel.visible = f.value > 0.02 || !running; }
  }
}
export { AdditiveBlending };
