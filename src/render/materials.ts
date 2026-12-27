import { Color, DoubleSide, MeshBasicMaterial, MeshStandardMaterial, Vector2, type Material } from 'three';
import { addPatch } from './shaderPatch.ts';
import { lit, U, type LitOpts } from './lit.ts';
import type { TextureBank } from './textures.ts';
import { foliageAtlas } from './world/foliage.ts';

/** Metres covered by one repeat of each tiling set. */
const TILE: Record<string, number> = { rock_cave: 2.5, rock_cliff: 6, rock: 2, masonry: 2.4, paving: 2.4, stone_carved: 2, crystal: 1.2, wood_planks: 1, dirt_path: 2, gravel: 2, cobble: 2, grass: 2 };
const SETS = new Set(['bark', 'bronze', 'canvas', 'cobble', 'crystal', 'dirt_path', 'grass', 'gravel', 'iron_worn', 'leaf', 'masonry', 'moss', 'paving', 'plaster', 'rock', 'rock_cave', 'rock_cliff', 'roof_shingle', 'rope', 'shroom_cap', 'shroom_stem', 'stone_carved', 'straw', 'wood_aged', 'wood_planks']);
const DOUBLE = new Set(['canvas', 'leaf', 'grass', 'moss', 'straw']);
/** Weathering strength: moss and grime that ties props to the rock around them. */
const WEATHER: Record<string, number> = { rock: 0.9, stone_carved: 0.55, masonry: 0.6, rock_cave: 0.8, bark: 0.4, wood_aged: 0.12, roof_shingle: 0.5 };

/** How strongly the fine surface shows up close. Cloth, leaves and crystal have their own grain. */
const DETAIL: Record<string, number> = { rock: 0.8, rock_cave: 0.8, rock_cliff: 0.8, masonry: 0.75, paving: 0.7, stone_carved: 0.4, plaster: 0.5, cobble: 0.6, bronze: 0.3, iron_worn: 0.45, wood_aged: 0.3, wood_planks: 0.3, bark: 0.4, roof_shingle: 0.4 };

/** Art-direction multipliers over the albedo sets. */
const TINT: Record<string, [number, number, number]> = { wood_aged: [0.56, 0.54, 0.53], wood_planks: [0.7, 0.68, 0.66], shroom_cap: [0.8, 0.86, 0.9], shroom_stem: [0.78, 0.8, 0.8] };
/** Soft or thin dressing without colliders: fades instead of filling the screen when the camera brushes it. */
const FADE = new Set(['shroom_cap', 'shroom_stem', 'leaf', 'bark', 'moss', 'rope', 'crystal', 'canvas', 'straw']);

/** Shared, named material library used by every prop kit. */
export class MaterialLibrary {
  private readonly cache = new Map<string, Material>(); private readonly bank: TextureBank;
  constructor(bank: TextureBank) { this.bank = bank; }
  /** `variant` gives an independent copy, for parts whose glow or dissolve changes on its own. */
  get(name: string, variant = '', o: LitOpts = {}): Material {
    const key = name + '|' + variant; const hit = this.cache.get(key); if (hit) return hit;
    const m = this.make(name, o); m.name = name; this.cache.set(key, m); return m;
  }
  private make(name: string, o: LitOpts): Material {
    if (name === 'glow') return this.glow(o); if (name === 'foliage') return this.foliage();
    if (name === 'water_plain') return lit(new MeshStandardMaterial({ color: 0x0c2226, roughness: 0.05, metalness: 0, vertexColors: true }), o);
    const src = name === 'glyph' ? 'stone_carved' : name;
    if (!SETS.has(src)) { console.warn('unknown prop material', name); return lit(new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), o); }
    const rep = name === 'glyph' ? 1.7 : 1 / (TILE[src] ?? 1), m = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
    m.map = this.bank.get(src + '_albedo', true, rep); m.normalMap = name === 'glyph' ? this.bank.get('glyphs_nrm', false, 1) : this.bank.get(src + '_nrm', false, rep); m.normalScale = new Vector2(1, -1);
    const orm = this.bank.get(src + '_orm', false, rep); m.roughnessMap = m.metalnessMap = orm; if (DOUBLE.has(src)) m.side = DoubleSide; const tn = TINT[src]; if (tn) m.color.setRGB(tn[0], tn[1], tn[2]);
    if (name === 'crystal' || name === 'shroom_cap') { m.emissive = new Color(1, 1, 1); m.emissiveMap = m.map; m.emissiveIntensity = name === 'crystal' ? 1.5 : 1.25; o = { emissiveByColor: true, ...o }; }
    if (name === 'glyph') { m.emissive = new Color(0x35ffd0); m.emissiveMap = this.bank.get('glyphs_mask', false, 1); m.emissiveIntensity = 2.0; o = { emissiveByColor: true, ...o }; }
    if (name === 'leaf') { m.roughness = 0.9; o = { wind: 0.3, ...o }; } if (name === 'grass') o = { wind: 1.5, ...o };
    if (name === 'crystal') m.roughness = 0.55;
    if (FADE.has(src)) o = { nearFade: 1.15, ...o };
    if (DETAIL[src] && name !== 'glyph') o = { detail: [(TILE[src] ?? 1) / 0.5, DETAIL[src]], ...o };
    if (WEATHER[src]) o = { weather: WEATHER[src], ...o };
    return lit(m, o);
  }
  /** Unlit light sources: lamp glass, embers, windows. Pushed over 1 so the bloom picks them up. */
  private glow(o: LitOpts): Material {
    const m = new MeshBasicMaterial({ vertexColors: true }), g = o.glow ?? { value: 1 };
    addPatch(m, 'glow', (s) => { s.uniforms.uTime = U.uTime; s.uniforms.uGlow = g; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGw;').replace('#include <project_vertex>', '#include <project_vertex>\n vGw = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime, uGlow; varying vec3 vGw;').replace('#include <opaque_fragment>', 'float gw = clamp((outgoingLight.r - outgoingLight.b) / (outgoingLight.r + 0.01), 0.0, 1.0); outgoingLight *= 3.4 * uGlow * (1.0 + gw * 0.16 * sin(uTime * 11.0 + vGw.x * 3.0) * sin(uTime * 6.1 + vGw.z * 5.0));\n#include <opaque_fragment>'); });
    return m;
  }
  /** Cut-out leaves: shaded as a round crown, thinned less with distance, and lit through from behind by a low sun. */
  private foliage(): Material {
    const t = foliageAtlas(this.bank.aniso), m = new MeshStandardMaterial({ map: t, vertexColors: true, roughness: 0.82, metalness: 0, side: DoubleSide, alphaTest: 0.4, alphaToCoverage: true });
    addPatch(m, 'foliage', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n { vec2 q = vMapUv * 1024.0; float lod = 0.5 * log2(max(dot(dFdx(q), dFdx(q)), dot(dFdy(q), dFdy(q)))); diffuseColor.a *= 1.0 + max(0.0, lod) * 0.28; }').replace('#include <color_fragment>', 'diffuseColor.rgb *= clamp(vColor.rgb, 0.0, 1.5); // not its alpha, which carries the wind\n').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n #if NUM_DIR_LIGHTS > 0\n reflectedLight.directDiffuse += directionalLights[0].color * litSun * diffuseColor.rgb * vec3(1.0, 1.05, 0.45) * pow(saturate(dot(geometryViewDir, -directionalLights[0].direction)), 3.0) * 0.14;\n #endif'); });
    return lit(m, { wind: 0.12, nearFade: 1.15 });
  }
  dispose(): void { for (const m of this.cache.values()) m.dispose(); this.cache.clear(); }
}
