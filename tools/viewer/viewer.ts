// Asset inspection page: renders one GLB in game-like or studio light. Driven by tools/viewer/shot.mjs.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
const W = num('w', 700), H = num('h', 900);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
const cave = (q.get('light') ?? 'studio') === 'cave';
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = env;
scene.environmentIntensity = cave ? 0.12 : 0.55;
scene.background = new THREE.Color(cave ? 0x08171b : 0x3b4148);
const key = new THREE.DirectionalLight(cave ? 0x59c8c8 : 0xfff2e0, cave ? 1.4 : 2.2);
key.position.set(3, 6, 4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = 0.02;
scene.add(key, new THREE.HemisphereLight(cave ? 0x2f7f88 : 0xcfdfff, 0x2a2320, cave ? 0.7 : 0.9));
if (cave) { const l = new THREE.PointLight(0xffa04a, 14, 12, 2); l.position.set(-1.3, 1.1, 1.3); scene.add(l); }
const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshStandardMaterial({ color: cave ? 0x20282a : 0x595f66, roughness: 0.85 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; if (!q.has('nofloor')) scene.add(floor);
const cam = new THREE.PerspectiveCamera(num('fov', 32), W / H, 0.01, 400);

declare global { interface Window { shot: (o: { az?: number; el?: number; dist?: number; ty?: number; tx?: number; tz?: number }) => void; READY: boolean; viewer: unknown; } }
const gltf = await new GLTFLoader().loadAsync(q.get('glb')!);
const obj = q.has('node') ? gltf.scene.getObjectByName(q.get('node')!)! : gltf.scene;
if (q.has('node')) { obj.position.set(0, 0, 0); }
obj.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
scene.add(obj);
const mixer = new THREE.AnimationMixer(obj);
if (q.has('clip')) { const c = gltf.animations.find((a) => a.name === q.get('clip')); if (c) mixer.clipAction(c).play(); mixer.setTime(num('t', 0)); }
const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
window.viewer = { THREE, scene, cam, renderer, gltf, obj, mixer };
window.shot = ({ az = 0, el = 8, dist, ty, tx, tz }) => {
  const fit = Math.max(size.y, Math.hypot(size.x, size.z) / cam.aspect) / (2 * Math.tan((cam.fov * Math.PI) / 360)) * 1.15 + Math.max(size.x, size.z) * 0.4;
  const d = dist ?? fit, a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
  const c = new THREE.Vector3(tx ?? mid.x, ty ?? mid.y, tz ?? mid.z);
  cam.position.set(c.x + Math.sin(a) * Math.cos(e) * d, c.y + Math.sin(e) * d, c.z + Math.cos(a) * Math.cos(e) * d);
  cam.lookAt(c); renderer.render(scene, cam);
};
window.shot({}); window.READY = true;
