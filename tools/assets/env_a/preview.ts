// Contact sheets of prop kits with the tiling sets bound by material name. Driven by preview.mjs.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

type Opt = { nodes?: string[]; cols?: number; cell?: [number, number]; az?: number; el?: number; light?: 'cave' | 'day' | 'dusk'; man?: boolean; zoom?: number; target?: [number, number, number]; dist?: number; clay?: boolean; colliders?: boolean; pose?: Record<string, [number, number, number, number, number, number]> };
declare global { interface Window { sheet: (o: Opt) => string; READY: boolean } }
const q = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.append(renderer.domElement);
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

const has = new Set((q.get('sets') ?? '').split(','));
const tl = new THREE.TextureLoader();
// glTF convention: V grows downwards, so textures are bound unflipped and normal Y is negated (as GLTFLoader does).
const tex = (n: string, srgb = false) => { const t = tl.load(`/public/assets/tex/${n}.webp`); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
const lib = new Map<string, THREE.Material>();
function material(name: string): THREE.Material {
  if (lib.has(name)) return lib.get(name)!;
  let m: THREE.Material;
  if (name === 'glow') m = new THREE.MeshBasicMaterial({ vertexColors: true });
  else if (has.has(name)) {
    const orm = tex(name + '_orm');
    m = new THREE.MeshStandardMaterial({ map: tex(name + '_albedo', true), normalMap: tex(name + '_nrm'), normalScale: new THREE.Vector2(1, -1), roughnessMap: orm, metalnessMap: orm, aoMap: orm, roughness: 1, metalness: 1, vertexColors: true });
  } else m = new THREE.MeshStandardMaterial({ color: ({ rock: 0x77736e, masonry: 0x827a70, stone_carved: 0x858078, bronze: 0xa06a38, water_plain: 0x1a4a50, grass: 0x66733c } as Record<string, number>)[name] ?? 0xff00ff, roughness: 0.85, metalness: name === 'bronze' ? 0.7 : 0, vertexColors: true });
  lib.set(name, m);
  return m;
}
// collider and pose data for the 'colliders' overlay
const info = await fetch('/tools/assets/env_a/props.json').then((r) => r.json()).catch(() => ({ props: {} }));
const nodes = new Map<string, THREE.Object3D>();
for (const f of q.get('glb')!.split(',')) {
  const g = await new GLTFLoader().loadAsync(f);
  for (const n of [...g.scene.children]) {
    n.traverse((o) => { const k = o as THREE.Mesh; if (k.isMesh) { k.material = material((k.material as THREE.Material).name); k.castShadow = k.receiveShadow = true; } });
    nodes.set(n.name, n);
  }
}
const clay = new THREE.MeshStandardMaterial({ color: 0xb0a89c, roughness: 0.9, vertexColors: true });
const man = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.24, 6, 12).translate(0, 0.9, 0), new THREE.MeshStandardMaterial({ color: 0x40606a, roughness: 0.8 }));
man.castShadow = true;
await new Promise<void>((r) => { if (![...has].filter(Boolean).length) r(); THREE.DefaultLoadingManager.onLoad = () => r(); setTimeout(r, 25000); });

window.sheet = (o) => {
  const names = o.nodes?.length ? o.nodes : [...nodes.keys()];
  const [w, h] = o.cell ?? [420, 380], cols = Math.min(o.cols ?? 4, names.length), rows = Math.ceil(names.length / cols);
  renderer.setSize(cols * w, rows * h);
  renderer.setScissorTest(true);
  const mode = o.light ?? 'cave';
  names.forEach((name, i) => {
    const src = nodes.get(name); if (!src) { console.error('no node ' + name); return; }
    const scene = new THREE.Scene(), obj = src.clone(true);
    for (const [n, p] of Object.entries(o.pose ?? {})) { const c = obj.getObjectByName(n); if (c) { c.position.add(new THREE.Vector3(p[0], p[1], p[2])); c.rotation.set(...(p.slice(3).map((d) => (d * Math.PI) / 180) as [number, number, number])); } }
    if (o.colliders) for (const c of info.props[obj.name]?.colliders ?? []) {
      const g = new THREE.BoxGeometry(c.h[0] * 2, c.h[1] * 2, c.h[2] * 2);
      const b = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: c.walk ? 0x30ff60 : 0xff3050 }));
      b.position.set(...(c.c as [number, number, number])); b.rotation.y = ((c.yaw ?? 0) * Math.PI) / 180; obj.add(b);
    }
    if (o.clay) obj.traverse((m) => { if ((m as THREE.Mesh).isMesh) (m as THREE.Mesh).material = clay; });
    scene.add(obj); obj.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    const R = size.length() / 2;
    scene.environment = env; scene.environmentIntensity = mode === 'cave' ? 0.16 : 0.4;
    scene.background = new THREE.Color(mode === 'cave' ? 0x0a1c20 : mode === 'day' ? 0x9db4c4 : 0x2a3442);
    const key = new THREE.DirectionalLight(mode === 'cave' ? 0x59c8c8 : mode === 'day' ? 0xffe2b8 : 0xff9a52, mode === 'cave' ? 1.1 : mode === 'day' ? 3.2 : 1.6);
    key.position.copy(mid).add(new THREE.Vector3(0.75, 1.1, 0.7).multiplyScalar(R * 2.4)); key.target.position.copy(mid); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
    const sc = key.shadow.camera; sc.left = sc.bottom = -R * 1.25; sc.right = sc.top = R * 1.25; sc.near = 0.05; sc.far = R * 7; key.shadow.normalBias = 0.012 * Math.max(1, R * 0.5);
    scene.add(key, key.target, new THREE.HemisphereLight(mode === 'cave' ? 0x2f8a94 : 0xb8d0f0, mode === 'cave' ? 0x1c1a18 : 0x5a5040, mode === 'cave' ? 1.0 : mode === 'day' ? 1.0 : 0.9));
    if (mode !== 'day') { const d = R * 1.5, l = new THREE.PointLight(0xff9a3c, (mode === 'cave' ? 8 : 5) * d * d, 0, 2); l.position.copy(mid).add(new THREE.Vector3(-0.62, 0.35, 0.95).normalize().multiplyScalar(d)); scene.add(l); }
    const fy = Math.min(0, box.min.y);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(R * 6 + 6, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: mode === 'cave' ? 0x2a2c2c : 0x5d6048, roughness: 0.95 }));
    floor.position.y = fy - 0.002; floor.receiveShadow = true; scene.add(floor);
    if (o.man) { man.position.set(box.max.x + 0.45, fy, mid.z + 0.2); scene.add(man); }
    const cam = new THREE.PerspectiveCamera(32, w / h, 0.02, 500), t = Math.tan((16 * Math.PI) / 180);
    const c = o.target ? new THREE.Vector3(...o.target) : mid, a = ((o.az ?? 32) * Math.PI) / 180, e = ((o.el ?? 14) * Math.PI) / 180;
    const vw = Math.abs(Math.cos(a)) * size.x + Math.abs(Math.sin(a)) * size.z, vh = size.y * Math.cos(e) + Math.hypot(size.x, size.z) * Math.sin(e);
    const dist = o.dist ?? (Math.max(vh / (2 * t), vw / (2 * t * cam.aspect)) * 1.12 + Math.hypot(size.x, size.z) * 0.36) / (o.zoom ?? 1);
    cam.position.set(c.x + Math.sin(a) * Math.cos(e) * dist, c.y + Math.sin(e) * dist, c.z + Math.cos(a) * Math.cos(e) * dist); cam.lookAt(c);
    const x = (i % cols) * w, y = (rows - 1 - Math.floor(i / cols)) * h;
    renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h);
    renderer.render(scene, cam);
    key.dispose(); floor.geometry.dispose();
  });
  return renderer.domElement.toDataURL('image/png');
};
window.READY = true;
