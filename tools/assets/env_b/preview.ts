// KIT B contact sheet: binds the tiling sets by material name the way the runtime should, teal ambience plus an amber lantern.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
const TILE: Record<string, number> = { rock_cave: 2.5, rock_cliff: 6, rock: 2, masonry: 2.4, paving: 2.4, stone_carved: 2, moss: 1, bronze: 1, crystal: 1.2, shroom_cap: 1, shroom_stem: 1, bark: 1, wood_aged: 1, wood_planks: 2, dirt_path: 2, plaster: 2, leaf: 1, rope: .5 };
const loader = new THREE.TextureLoader();
const cache = new Map<string, Promise<THREE.Texture | null>>();
function tex(file: string, srgb: boolean, rep: number) {
  const key = file + rep;
  if (!cache.has(key)) cache.set(key, loader.loadAsync(`/public/assets/tex/${file}.webp`).then((t) => {
    t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
  }).catch(() => null));
  return cache.get(key)!;
}
async function bind(name: string): Promise<THREE.Material> {
  if (name === 'glow') return new THREE.MeshBasicMaterial({ vertexColors: true });
  const m = new THREE.MeshStandardMaterial({ name, vertexColors: true, roughness: 1, metalness: 1 }), src = name === 'glyph' ? 'stone_carved' : name;
  const r = name === 'glyph' ? 1.7 : 1 / (TILE[name] ?? 1);
  const [a, n, o] = await Promise.all([tex(src + '_albedo', true, r), tex(name === 'glyph' ? 'glyphs_nrm' : src + '_nrm', false, name === 'glyph' ? 1 : r), tex(src + '_orm', false, r)]);
  if (a) { m.map = a; m.normalMap = n; m.normalScale.set(1, -1); m.roughnessMap = m.metalnessMap = o; } else { m.color.set({ wood_aged: 0x6b4d33, bark: 0x5a4636, leaf: 0x4a7a3a, rope: 0x8a7350, dirt_path: 0x5c4632 }[name] ?? 0x888888); m.metalness = 0; }
  const em = { crystal: .9, shroom_cap: .9, glyph: 2.2 }[name] ?? 0;
  if (em) {
    m.emissive.set(name === 'glyph' ? 0x35ffd0 : 0xffffff); m.emissiveIntensity = em; m.emissiveMap = name === 'glyph' ? (await tex('glyphs_mask', false, 1)) : a;
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;'); };
  }
  return m;
}
const names = q.get('nodes')?.split(',') ?? [], cols = num('cols', 4), W = num('w', 420), H = num('h', 420);
const scenes: { name: string; obj: THREE.Object3D }[] = [];
const mats = new Map<string, THREE.Material>();
for (const g of q.get('glb')!.split(',')) {
  const gl = await new GLTFLoader().loadAsync(g);
  for (const c of [...gl.scene.children]) if (!names.length || names.includes(c.name)) scenes.push({ name: c.name, obj: c });
}
if (names.length) scenes.sort((a, b) => names.indexOf(a.name) - names.indexOf(b.name));
for (const s of scenes) { const l: THREE.Mesh[] = []; s.obj.traverse((o) => { if ((o as THREE.Mesh).isMesh) l.push(o as THREE.Mesh); });
  for (const m of l) { const n = (m.material as THREE.Material).name; if (!mats.has(n)) mats.set(n, await bind(n)); m.material = q.has('clay') ? new THREE.MeshStandardMaterial({ vertexColors: q.get('clay') === 'ao', roughness: .8 }) : mats.get(n)!; m.castShadow = m.receiveShadow = true; } }
const rows = Math.ceil(scenes.length / cols), renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W * cols, H * rows); renderer.shadowMap.enabled = true; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = num('exp', 1.15); document.body.append(renderer.domElement);
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
renderer.setScissorTest(true);
const day = q.get('light') === 'day', az = (num('az', 28) * Math.PI) / 180, el = (num('el', 14) * Math.PI) / 180;
const pose = JSON.parse(q.get('pose') ?? '{}') as Record<string, [string, number]>;
scenes.forEach((s, i) => {
  const sc = new THREE.Scene(); sc.background = new THREE.Color(day ? 0x59646b : 0x0a1c1f); sc.environment = env; sc.environmentIntensity = day ? .6 : .14;
  const box = new THREE.Box3().setFromObject(s.obj), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  s.obj.traverse((o) => { const p = pose[o.name]; if (p) (o.rotation as unknown as Record<string, number>)[p[0]] = p[1]; });
  if (q.has('ty')) mid.y = num('ty', 0); if (q.has('tx')) mid.x = num('tx', 0);
  const R = Math.max(size.length() / 2, .1); sc.add(s.obj);
  const k = new THREE.DirectionalLight(day ? 0xfff0dc : 0x5fd0d0, day ? 2.6 : 1.5); k.position.set(mid.x - R * .9, mid.y + R * 2, mid.z + R * 1.2); k.target.position.copy(mid); k.castShadow = true; k.shadow.mapSize.set(1024, 1024);
  const c = k.shadow.camera; c.left = c.bottom = -R * 1.2; c.right = c.top = R * 1.2; c.far = R * 6; k.shadow.normalBias = R * .006; sc.add(k, k.target, new THREE.HemisphereLight(day ? 0xcfe0ff : 0x3a98a0, 0x2a2622, day ? .9 : .75));
  if (!day) { const l = new THREE.PointLight(0xff9c45, 4.5 * R * R, R * 9, 2); l.position.set(mid.x + R * .95, mid.y + R * .15, mid.z + R * 1.05); sc.add(l); }
  if (!q.has('nofloor') && box.min.y > -.2) { const f = new THREE.Mesh(new THREE.CircleGeometry(R * 8, 48), new THREE.MeshStandardMaterial({ color: 0x2c3436, roughness: .9 })); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; sc.add(f); }
  if (q.has('man')) { const h = new THREE.Mesh(new THREE.CapsuleGeometry(.28, 1.24, 4, 12), new THREE.MeshStandardMaterial({ color: 0x9a5a3a })); h.position.set(box.max.x + .5, .9, box.max.z * .6); sc.add(h); }
  const cam = new THREE.PerspectiveCamera(num('fov', 30), W / H, .01, 500), d = (R / Math.sin((num('fov', 30) * Math.PI) / 360)) * num('zoom', .93);
  cam.position.set(mid.x + Math.sin(az) * Math.cos(el) * d, mid.y + Math.sin(el) * d, mid.z + Math.cos(az) * Math.cos(el) * d); cam.lookAt(mid);
  const x = (i % cols) * W, y = Math.floor(i / cols) * H; renderer.setViewport(x, H * rows - y - H, W, H); renderer.setScissor(x, H * rows - y - H, W, H); renderer.render(sc, cam);
  const t = document.createElement('div'); t.className = 'l'; t.style.left = x + 6 + 'px'; t.style.top = y + 4 + 'px'; t.textContent = s.name; document.body.append(t);
});
(window as unknown as { READY: number[] }).READY = [W * cols, H * rows];
