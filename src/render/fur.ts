import {
  Color, Data3DTexture, DoubleSide, FrontSide, Group, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Matrix4,
  MeshStandardMaterial, RepeatWrapping, RGFormat, SkinnedMesh, Sphere, UnsignedByteType, Vector2, Vector3,
} from 'three';
import type { BufferAttribute, ColorRepresentation, Object3D } from 'three';
import { addPatch } from './shaderPatch';

export interface FurOptions {
  /** Shell layers drawn: 16-24 high, 8 low, 0 off. */
  shells: number;
  /** Fur length in metres where the `_fur` attribute is 1. */
  length: number;
  /** Strands per metre (default 420). */
  density?: number;
  /** 0 = even pile, 1 = strongly separated pointed locks. */
  clump?: number;
  /** How far strands lie along the comb direction: 0 upright, 1 flat. */
  lay?: number;
  /** Brightness multiplier at the root and at the tip. */
  root?: number; tip?: number;
  /** Rim colour; its strength multiplies incoming light, so it never glows in the dark. */
  rim?: ColorRepresentation; rimStrength?: number; rimPower?: number;
  roughness?: number;
  /** Strength of the glossy reflection, 1 = plain dielectric. Dark coats need less, or they read as rubber. */
  specular?: number;
  /** Base-colour luminance of the unmarked coat; darker markings are then left out of the rim, so they show at grazing angles. */
  mark?: number;
  /** Faint edge light that stays on in the dark, in scene units, to keep a black coat readable. */
  lift?: number;
  /** Response to movement; 0 disables the bend. */
  sway?: number;
  /** Fraction of strand coverage at the root, 0..1. */
  cover?: number;
}

export interface Fur {
  /** Already attached next to the source mesh; shares its skeleton. */
  group: Object3D;
  setQuality(shells: number): void;
  dispose(): void;
}

let strandTex: Data3DTexture | null = null;
let strandUsers = 0;

/** Tiling volume of cone-shaped strand profiles (R) and soft clump cells (G), sampled at rest position. */
function strandVolume(): Data3DTexture {
  if (strandTex) return strandTex;
  const N = 64, C = 16, cell = N / C;
  let seed = 1337;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const pts = new Float32Array(C * C * C * 4);
  for (let i = 0; i < pts.length; i += 4) {
    pts[i] = 0.12 + 0.76 * rnd(); pts[i + 1] = 0.12 + 0.76 * rnd(); pts[i + 2] = 0.12 + 0.76 * rnd(); pts[i + 3] = 0.55 + 0.45 * rnd();
  }
  const data = new Uint8Array(N * N * N * 2);
  for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o += 2) {
    const px = (x + 0.5) / cell, py = (y + 0.5) / cell, pz = (z + 0.5) / cell;
    const ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz);
    let best = 0, near = 9;
    for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const jx = ix + a, jy = iy + b, jz = iz + c;
      const k = ((((jz + C) % C) * C + ((jy + C) % C)) * C + ((jx + C) % C)) * 4;
      const dx = jx + pts[k] - px, dy = jy + pts[k + 1] - py, dz = jz + pts[k + 2] - pz;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const h = pts[k + 3] * (1 - d / 0.98);
      if (h > best) best = h;
      if (d < near) near = d;
    }
    data[o] = Math.min(255, Math.max(0, best) * 1.18 * 255);
    data[o + 1] = Math.max(0, 1 - near * 0.95) * 255;
  }
  const t = new Data3DTexture(data, N, N, N);
  t.format = RGFormat; t.type = UnsignedByteType;
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter;
  t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true;
  return (strandTex = t);
}

const VERT_PARS = /* glsl */`
attribute float _fur;
attribute vec3 _comb;
uniform float uFurShells, uFurLen, uFurLay;
uniform vec3 uFurBend;
varying vec3 vFurP, vFurC;
varying float vFurT, vFurL;
float furT_, furL_;
`;

// Strands leave the skin along the normal and lay down along the comb direction towards the tip.
const VERT_OFFSET = /* glsl */`
#include <begin_vertex>
furT_ = 1.0 - float(gl_InstanceID) / uFurShells;
furL_ = _fur * uFurLen;
vFurP = position; vFurT = furT_; vFurL = _fur;
{
  vec3 furC = _comb - objectNormal * dot(_comb, objectNormal);
  furC /= max(length(furC), 1e-3);
  float furA = uFurLay * furT_;
  // half the slide between neighbouring shells, in rest space
  vFurC = furC * (furL_ * uFurLay * 0.62 / uFurShells);
  transformed += furL_ * (objectNormal * furT_ * (1.0 - 0.45 * furA) + furC * (0.25 + 0.75 * furT_) * furA);
}
`;

const VERT_BEND = /* glsl */`
#include <skinning_vertex>
transformed += uFurBend * (furL_ * furT_ * furT_);
`;

const FRAG_PARS = /* glsl */`
uniform highp sampler3D uFurTex;
uniform float uFurDensity, uFurClump, uFurCover, uFurRoot, uFurTip, uFurRimPow, uFurSpec, uFurMark, uFurLift;
uniform vec3 uFurRim, uFurRimCol;
varying vec3 vFurP, vFurC;
varying float vFurT, vFurL;
float furMark = 1.0;
`;

const FRAG_MAP = /* glsl */`
#include <map_fragment>
{
  if (uFurMark > 0.0) furMark = mix(0.40, 1.0, smoothstep(0.55, 0.95, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) / uFurMark));
  vec3 q = vFurP * uFurDensity;
  // keep strands about a pixel and a half wide at any distance by stepping octaves
  float lod = max(0.0, log2(max(length(dFdx(q)), length(dFdy(q))) * 1.35 + 1e-5));
  float l0 = floor(lod), s0 = exp2(-l0);
  // two taps along the lay close the gaps between shells, so long fur reads as strands and not as dotted steps
  vec3 slide = vFurC * uFurDensity;
  vec3 qa = (q - slide * 0.5) / 16.0, qb = (q + slide * 0.5) / 16.0;
  float st = mix(max(texture(uFurTex, qa * s0).r, texture(uFurTex, qb * s0).r), max(texture(uFurTex, qa * s0 * 0.5 + 0.31).r, texture(uFurTex, qb * s0 * 0.5 + 0.31).r), lod - l0);
  float cl = texture(uFurTex, q * (0.135 / 16.0) + 0.57).g;
  float cl2 = texture(uFurTex, q * (0.31 / 16.0) + 0.13).g;
  float lock = smoothstep(0.10, 0.62, cl * 0.62 + cl2 * 0.38);
  float h = st * mix(1.0, 0.35 + 0.95 * lock, uFurClump) * uFurCover;
  if (h < vFurT * 0.92 + 0.06) discard;
  float tone = 0.88 + 0.30 * st;
  float shade = mix(uFurRoot, uFurTip, vFurT * (0.55 + 0.45 * lock)) * tone;
  diffuseColor.rgb *= mix(1.0, shade, smoothstep(0.02, 0.12, vFurL));
}
`;

const FRAG_SPEC = /* glsl */`
#include <lights_physical_fragment>
material.specularColor *= uFurSpec; material.specularColorBlended *= uFurSpec; material.specularF90 *= uFurSpec;
`;

const FRAG_RIM = /* glsl */`
#include <lights_fragment_end>
{
  float furV = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
  vec3 furE = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(diffuseColor.rgb, vec3(0.012));
  // bellies and groins are self-shadowed; without this, light far behind the animal shines through as a pale patch
  float furO = 1.0 - 0.7 * saturate(-inverseTransformDirection(normal, viewMatrix).y);
  float furF = furMark * (0.25 + 0.75 * vFurT) * furO;
  reflectedLight.indirectSpecular *= mix(0.35, 1.0, uFurSpec) * furO;
  reflectedLight.directDiffuse += furE * uFurRim * (pow(furV, uFurRimPow) * furF) + uFurRimCol * (uFurLift * (0.15 + 0.85 * furV * furV) * furF);
}
`;

/** Hairs never draw thinner than a pixel: they widen to one and fade by the same amount, then drop out altogether. */
function fadeWhiskers(m: SkinnedMesh): void {
  const mat = m.material as MeshStandardMaterial, uHairPx = { value: 540 };
  mat.transparent = true; mat.depthWrite = false; m.castShadow = false;
  addPatch(mat, 'whisker', (s) => {
    s.uniforms.uHairPx = uHairPx;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uHairPx;\nvarying float vHair;')
      .replace('#include <project_vertex>', /* glsl */`#include <project_vertex>
      { float px = 2.0 * gl_Position.w / (projectionMatrix[1][1] * uHairPx); // metres per pixel at this depth
        vHair = 0.65 * smoothstep(0.24, 1.0, ${(2 * WHISKER_R).toFixed(5)} / px);
        mvPosition.xyz += normalize(transformedNormal) * max(0.0, 0.5 * px - ${WHISKER_R.toFixed(5)});
        gl_Position = vHair > 0.02 ? projectionMatrix * mvPosition : vec4(0.0, 0.0, 2.0, 1.0); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHair;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vHair;');
  });
  m.onBeforeRender = (r) => { uHairPx.value = r.getRenderTarget()?.height ?? r.domElement.height; };
}
const WHISKER_R = 0.0005;

const tmpM = new Matrix4(), tmpV = new Vector3(), tmpG = new Vector3();

/**
 * Shell-textured fur sharing the skeleton, base colour and normal map of a skinned mesh that carries `_fur` (0..1)
 * and `_comb` (rest-space direction). All shells are one instanced draw call, alpha-tested, outermost first, so
 * there is no sorting and later layers are rejected by depth.
 */
export function createFur(mesh: SkinnedMesh, opts: FurOptions): Fur {
  const src = mesh.geometry;
  const furAttr = src.getAttribute('_fur') as BufferAttribute | undefined;
  for (const o of mesh.parent?.children ?? []) if (o.name.endsWith('_whisker') && (o as SkinnedMesh).isSkinnedMesh) fadeWhiskers(o as SkinnedMesh);
  const group = new Group();
  group.name = `${mesh.name}_fur`;
  if (!furAttr) return { group, setQuality() { /* nothing to draw */ }, dispose() { /* nothing to free */ } };

  const geo = new InstancedBufferGeometry();
  for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight', '_fur', '_comb']) {
    const a = src.getAttribute(k);
    if (a) geo.setAttribute(k, a);
  }
  // only triangles that grow fur
  const idx = src.getIndex()!, keep: number[] = [];
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
    if (furAttr.getX(a) + furAttr.getX(b) + furAttr.getX(c) > 0.045) keep.push(a, b, c);
  }
  geo.setIndex(keep);
  geo.boundingSphere = new Sphere(new Vector3(0, 0.5, 0), 2.5);

  const base = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as MeshStandardMaterial;
  const mat = new MeshStandardMaterial({
    map: base.map, normalMap: base.normalMap, color: base.color, roughness: opts.roughness ?? 0.85, metalness: 0,
    envMapIntensity: base.envMapIntensity, side: base.side === DoubleSide ? DoubleSide : FrontSide,
  });
  if (base.normalMap) mat.normalScale = new Vector2(base.normalScale.x * 0.75, base.normalScale.y * 0.75);
  mat.name = `${base.name}_fur`;
  strandUsers++;
  const U = {
    uFurShells: { value: 1 }, uFurLen: { value: opts.length }, uFurLay: { value: opts.lay ?? 0.75 }, uFurBend: { value: new Vector3() },
    uFurTex: { value: strandVolume() }, uFurDensity: { value: opts.density ?? 420 }, uFurClump: { value: opts.clump ?? 0.7 },
    uFurCover: { value: opts.cover ?? 1.15 }, uFurRoot: { value: opts.root ?? 0.45 }, uFurTip: { value: opts.tip ?? 1.12 },
    uFurSpec: { value: opts.specular ?? 1 }, uFurMark: { value: opts.mark ?? 0 }, uFurLift: { value: opts.lift ?? 0 }, uFurRimCol: { value: new Color(opts.rim ?? 0xffffff) },
    uFurRim: { value: new Color(opts.rim ?? 0xffffff).multiplyScalar(opts.rimStrength ?? 0.12) }, uFurRimPow: { value: opts.rimPower ?? 3 },
  };
  addPatch(mat, 'fur', (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <begin_vertex>', VERT_OFFSET).replace('#include <skinning_vertex>', VERT_BEND);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <map_fragment>', FRAG_MAP).replace('#include <lights_physical_fragment>', FRAG_SPEC).replace('#include <lights_fragment_end>', FRAG_RIM);
  });

  const shells = new SkinnedMesh(geo, mat);
  shells.name = `${mesh.name}_shells`;
  shells.castShadow = false;
  shells.receiveShadow = mesh.receiveShadow;
  shells.frustumCulled = mesh.frustumCulled;
  shells.boundingSphere = new Sphere(new Vector3(0, 0.5, 0), 2.5);
  shells.position.copy(mesh.position); shells.quaternion.copy(mesh.quaternion); shells.scale.copy(mesh.scale);
  shells.bind(mesh.skeleton, mesh.bindMatrix);
  shells.raycast = () => { /* picking uses the base mesh */ };

  // Tips lag behind movement and sag a little. Driven from the draw call so callers need no per-frame hook.
  const sway = opts.sway ?? 1;
  const last = new Vector3(), vel = new Vector3(), bend = new Vector3();
  let t0 = -1;
  const ref = mesh.skeleton.bones[Math.min(4, mesh.skeleton.bones.length - 1)];
  shells.onBeforeRender = () => {
    const now = performance.now() / 1000, dt = now - t0;
    if (dt < 0.002) return;
    tmpV.setFromMatrixPosition(ref.matrixWorld);
    if (t0 < 0 || dt > 0.25) { last.copy(tmpV); vel.set(0, 0, 0); } else {
      tmpG.copy(tmpV).sub(last).divideScalar(dt).clampLength(0, 9);
      vel.lerp(tmpG, 1 - Math.exp(-dt * 9));
      last.copy(tmpV);
    }
    t0 = now;
    bend.copy(vel).multiplyScalar(-0.075 * sway);
    bend.y -= 0.14;
    bend.clampLength(0, 0.6);
    // world to mesh-local direction, matching the space `transformed` is in after skinning
    tmpM.copy(shells.matrixWorld).invert();
    U.uFurBend.value.copy(bend).transformDirection(tmpM).multiplyScalar(bend.length());
  };
  group.add(shells);
  mesh.parent?.add(group);

  const setQuality = (n: number) => {
    const c = Math.max(0, Math.min(32, Math.round(n)));
    group.visible = shells.visible = c > 0;
    geo.instanceCount = c;
    U.uFurShells.value = Math.max(1, c);
  };
  setQuality(opts.shells);

  return {
    group, setQuality,
    dispose() {
      group.removeFromParent();
      // attributes are shared with the source mesh, so only the private index and material are released
      for (const k of Object.keys(geo.attributes)) geo.deleteAttribute(k);
      geo.dispose(); mat.dispose();
      if (--strandUsers === 0) { strandTex?.dispose(); strandTex = null; }
    },
  };
}

/** Tuned coats for the companions; the raven has none. */
export const FUR_PRESETS: Record<'fen' | 'onyx' | 'bristle', Omit<FurOptions, 'shells'>> = {
  fen: { length: 0.050, density: 430, clump: 0.75, lay: 0.85, root: 0.50, tip: 1.14, rim: 0xe8eef6, rimStrength: 0.08, rimPower: 2.6, roughness: 0.88 },
  onyx: { length: 0.018, density: 520, clump: 0.45, lay: 0.95, root: 0.45, tip: 1.45, rim: 0xc9cfdc, rimStrength: 0.055, rimPower: 1.9, roughness: 0.92, specular: 0.25, mark: 0.0102, lift: 0.010, sway: 0.4 },
  bristle: { length: 0.046, density: 300, clump: 0.8, lay: 0.95, root: 0.45, tip: 1.2, rim: 0xe6dfd2, rimStrength: 0.09, rimPower: 2.8, roughness: 0.8 },
};
