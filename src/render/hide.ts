import { Color, type Material } from 'three';
import type { ActorView } from './anim/types';
import { U } from './lit';
import { addPatch } from './shaderPatch';

/**
 * Coats and wounds. One model serves every creature of a kind, so what sets a breed apart is painted on here: a tint, markings that
 * belong to the body (they are laid out in its rest pose and move with the skin), the colour of whatever glows in it, and the dye of its
 * cloth. And a creature that has been hurt shows it: gashes open one after another as its strength runs out.
 */
interface Coat {
  /** Multiplies the skin; only where it is darker than `upto`, so that a pale mask keeps its own colour. */ tint?: number[]; upto?: number;
  /** Markings: colour, strength, and how much they are bands across the body rather than blotches. */ mark?: number[]; amt?: number; band?: number;
  /** Colour of its light. */ glow?: number[];
  /** What red cloth and red paint are dyed with. */ dye?: number[];
}
interface Breed { /** How fine the markings are, and how many bands go to the metre. */ grain: number; bands: number; /** Inside. */ blood: number[]; /** Light that comes out of the gashes. */ ember?: number[]; coats: Coat[] }
const BREEDS: Record<string, Breed> = {
  skitterer: { grain: 2.3, bands: 44, blood: [0.10, 0.045, 0.01], ember: [1, 0.42, 0.08], coats: [
    { mark: [0.17, 0.09, 0.045], amt: 0.62, band: 0.6 },
    { tint: [0.30, 0.21, 0.19], mark: [0.20, 0.026, 0.010], amt: 0.85, band: 0.75, glow: [1, 0.20, 0.035] },
    { tint: [0.34, 0.47, 0.35], mark: [0.02, 0.055, 0.045], amt: 0.8, band: 0.25, glow: [0.10, 0.95, 0.66] }] },
  stalker: { grain: 1.1, bands: 17, blood: [0.05, 0.012, 0.016], coats: [
    { mark: [0.008, 0.008, 0.010], amt: 0.55, band: 0.5, upto: 0.20 },
    { tint: [2.1, 1.12, 0.62], mark: [0.012, 0.007, 0.006], amt: 0.9, band: 0.85, upto: 0.20, glow: [1, 0.50, 0.07] },
    { tint: [4.2, 4.0, 3.7], mark: [0.025, 0.027, 0.035], amt: 0.85, band: 0.15, upto: 0.20, glow: [0.42, 0.85, 1] }] },
  crawler: { grain: 1.0, bands: 9, blood: [0.03, 0.02, 0.016], ember: [1, 0.52, 0.14], coats: [
    { mark: [0.035, 0.045, 0.05], amt: 0.4, band: 0.3 },
    { tint: [0.74, 0.66, 0.86], mark: [0.035, 0.022, 0.05], amt: 0.6, band: 0.3, glow: [0.58, 0.20, 1] },
    { tint: [1.12, 0.84, 0.62], mark: [0.07, 0.035, 0.018], amt: 0.6, band: 0.4, glow: [1, 0.50, 0.09] }] },
  goblin: { grain: 2.0, bands: 30, blood: [0.13, 0.008, 0.006], coats: [{}, { dye: [0.42, 0.25, 0.05] }, { dye: [0.085, 0.15, 0.22] }] },
  raider: { grain: 2.0, bands: 30, blood: [0.13, 0.008, 0.006], coats: [{ tint: [0.84, 0.92, 0.70], upto: 0.5 }, { dye: [0.055, 0.050, 0.055], tint: [1.12, 0.92, 0.62], upto: 0.5 }, { dye: [0.25, 0.135, 0.03], tint: [0.70, 0.82, 0.86], upto: 0.5 }] },
  orc: { grain: 1.0, bands: 12, blood: [0.13, 0.008, 0.006], coats: [{}, { tint: [0.86, 0.88, 0.96], upto: 0.5 }] },
};
/** How many coats a kind comes in. */
export const coatsOf = (kind: string): number => BREEDS[kind]?.coats.length ?? 1;
const C = (c: number[] | undefined, d = 1): Color => new Color(...((c ?? [d, d, d]) as [number, number, number]));

export class Hide {
  private readonly u = { uHTint: { value: C(undefined) }, uHMark: { value: C(undefined, 0) }, uHGlow: { value: C(undefined) }, uHDye: { value: C(undefined, 0) }, uHBlood: { value: C(undefined, 0) }, uHEmber: { value: C(undefined, 0) }, /** markings, bands, upto, grain */ uHA: { value: [0, 0, 9, 1] }, /** own light, dye, wounds, seed */ uHB: { value: [0, 0, 0, 0] }, uHBands: { value: 1 } };
  private coat = -1; private hurt = 0;
  private constructor(private readonly breed: Breed, mats: Iterable<Material>) {
    const b = breed; this.u.uHBlood.value.copy(C(b.blood)); this.u.uHEmber.value.copy(C(b.ember, 0)); this.u.uHBands.value = b.bands; this.u.uHA.value[3] = b.grain;
    for (const m of mats) this.paint(m, /crystal/.test(m.name) ? 'stone' : /eye/.test(m.name) ? 'eye' : /_(gear|kit)$/.test(m.name) ? 'gear' : 'skin');
  }
  static of(kind: string, mats: Iterable<Material>): Hide | null { const b = BREEDS[kind]; return b ? new Hide(b, mats) : null; }
  private paint(m: Material, part: 'stone' | 'eye' | 'gear' | 'skin'): void {
    const u = this.u; addPatch(m, `hide:${part}`, (s) => {
      Object.assign(s.uniforms, u, { uNoise: U.uNoise }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vRest = position;');
      let f = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRest; uniform vec3 uHTint, uHMark, uHGlow, uHDye, uHBlood, uHEmber; uniform float uHA[4], uHB[4], uHBands; float hGash = 0.0;${/uniform highp sampler3D uNoise/.test(s.fragmentShader) ? '' : '\nuniform highp sampler3D uNoise;'}`);
      f = f.replace('#include <map_fragment>', `#include <map_fragment>
        { float hl = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)); vec3 hq = vRest * uHA[3] + uHB[3];
          ${part === 'stone' ? 'diffuseColor.rgb = mix(diffuseColor.rgb, uHGlow * hl * 1.6, uHB[0]);' : part === 'eye' ? '' : `
          float hred = smoothstep(0.35, 0.62, (diffuseColor.r - max(diffuseColor.g, diffuseColor.b)) / (diffuseColor.r + 0.004)) * uHB[1]; diffuseColor.rgb = mix(diffuseColor.rgb, uHDye * (0.25 + 5.0 * diffuseColor.r), hred);
          ${part === 'gear' ? '' : `float hk = 1.0 - smoothstep(uHA[2], uHA[2] * 1.9, hl); diffuseColor.rgb *= mix(vec3(1.0), uHTint, hk);
          float n1 = texture(uNoise, hq * 0.55).r, n2 = texture(uNoise, hq * 1.45 + 0.37).g, n3 = texture(uNoise, hq * 3.1).r;
          float bl = smoothstep(0.50, 0.60, n1 * 0.62 + n2 * 0.38), bd = smoothstep(0.15, 0.65, sin(vRest.z * uHBands + vRest.y * uHBands * 0.35 + (n1 - 0.5) * 9.0) + (n2 - 0.5) * 1.6);
          diffuseColor.rgb = mix(diffuseColor.rgb, uHMark * (0.55 + 0.9 * n3) + diffuseColor.rgb * 0.18, mix(bl, bd, uHA[1]) * uHA[0] * hk);
          // gashes: long and thin, across the grain of the body, each opening at its own time
          float g1 = texture(uNoise, vec3(hq.x * 0.7 + hq.y * 0.4, hq.y * 1.9 - hq.z * 0.8, hq.z * 1.9) + 0.61).r, g2 = texture(uNoise, hq * 0.62 + 0.17).g, open = smoothstep(0.0, 0.15, uHB[2]), zone = smoothstep(0.0, 0.09, g2 - mix(0.66, 0.40, uHB[2])) * open;
          float ln = abs(g1 - 0.5); hGash = smoothstep(0.016 + 0.014 * zone, 0.006, ln) * zone; float halo = smoothstep(0.075, 0.01, ln) * zone;
          diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.45 * halo), uHBlood, max(hGash, halo * 0.35));`}`} }`);
      f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.22, hGash * 0.85);');
      f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { float he = max(totalEmissiveRadiance.r, max(totalEmissiveRadiance.g, totalEmissiveRadiance.b)); totalEmissiveRadiance = mix(totalEmissiveRadiance, uHGlow * he, uHB[0]); totalEmissiveRadiance += mix(uHEmber, uHGlow * step(0.001, uHEmber.r), uHB[0]) * smoothstep(0.55, 1.0, hGash) * 0.30; }');
      s.fragmentShader = f;
    });
  }
  /** Puts on the coat the creature came with, and opens its wounds. */
  update(dt: number, v: ActorView): void {
    const u = this.u, A = u.uHA.value, B = u.uHB.value, n = Math.round(v.extra.guise ?? 0);
    if (n !== this.coat) { this.coat = n; const L = this.breed.coats, c = L[((n % L.length) + L.length) % L.length]; u.uHTint.value.copy(C(c.tint)); u.uHMark.value.copy(C(c.mark, 0)); u.uHGlow.value.copy(C(c.glow)); u.uHDye.value.copy(C(c.dye, 0)); A[0] = c.amt ?? 0; A[1] = c.band ?? 0; A[2] = c.upto ?? 9; B[0] = c.glow ? 1 : 0; B[1] = c.dye ? 1 : 0; B[3] = (v.extra.hue ?? 0.5) * 7.3; this.hurt = 1 - v.hp; }
    this.hurt += (Math.max(0, Math.min(1, 1 - v.hp)) - this.hurt) * (1 - Math.exp(-5 * dt)); B[2] = this.hurt;
  }
}
