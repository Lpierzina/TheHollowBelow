// Companion inspection stage: loads one companion with fur (and later its animator) in game-like or studio light.
// Driven by tools/viewer/companions.mjs. Open companions.html?name=fen in a browser for a live turntable.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createFur, FUR_PRESETS } from '../../src/render/fur';
import { restView, type ActorView, type Animator } from '../../src/render/anim/types';
import { createFenAnimator } from '../../src/render/anim/fen';
import { createOnyxAnimator } from '../../src/render/anim/onyx';
import { createBristleAnimator } from '../../src/render/anim/bristle';
import { createRavenAnimator } from '../../src/render/anim/raven';
import { SCENES, type Scene as Take } from './companions.scenes';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
const W = num('w', 900), H = num('h', 700), name = q.get('name') ?? 'fen';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
const light = q.get('light') ?? 'studio', cave = light === 'cave';
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = cave ? 0.12 : 0.55;
scene.background = new THREE.Color(cave ? 0x08171b : 0x3b4148);
const key = new THREE.DirectionalLight(cave ? 0x59c8c8 : 0xfff2e0, cave ? 1.4 : 2.2);
key.position.set(3, 6, 4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = 0.02;
key.shadow.camera.left = key.shadow.camera.bottom = -3; key.shadow.camera.right = key.shadow.camera.top = 3;
scene.add(key, key.target, new THREE.HemisphereLight(cave ? 0x2f7f88 : 0xcfdfff, 0x2a2320, cave ? 0.7 : 0.9));
if (cave) { const l = new THREE.PointLight(0xffa04a, 14, 12, 2); l.position.set(-1.3, 1.1, 1.3); scene.add(l); }
const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.MeshStandardMaterial({ color: cave ? 0x20282a : 0x595f66, roughness: 0.85 }));
{ // half-metre checks make foot sliding obvious
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#c4c8cc'; g.fillRect(0, 0, 32, 32); g.fillRect(32, 32, 32, 32);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(120, 120); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; floor.material.map = t;
}
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; if (!q.has('nofloor')) scene.add(floor);
const cam = new THREE.PerspectiveCamera(num('fov', 32), W / H, 0.01, 400);

const gltf = await new GLTFLoader().loadAsync(q.get('glb') ?? `/public/assets/chars/${name}.glb`);
const actor = new THREE.Group();
actor.add(gltf.scene);
scene.add(actor);
const shells = num('shells', 20);
const furs: { setQuality(n: number): void }[] = [];
const skinned: THREE.SkinnedMesh[] = [];
gltf.scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; skinned.push(o as THREE.SkinnedMesh); } });
if (name in FUR_PRESETS && shells > 0) for (const m of skinned) if (m.geometry.getAttribute('_fur')) furs.push(createFur(m, { ...FUR_PRESETS[name as 'fen'], shells }));

const wall = new THREE.Mesh(new THREE.BoxGeometry(6, 8, 0.05), new THREE.MeshStandardMaterial({ map: floor.material.map, roughness: 0.95 }));
wall.position.set(0, 4, { fen: 0.40, onyx: 0.39, bristle: 0.34 }[name] ?? 0.4); wall.position.z += 0.025; wall.visible = false; wall.receiveShadow = true; scene.add(wall);

const make: Record<string, (r: THREE.Object3D) => Animator> = { fen: createFenAnimator, onyx: createOnyxAnimator, bristle: createBristleAnimator, rune: createRavenAnimator };
const anim: Animator | null = q.has('raw') || !make[name] ? null : make[name](actor);

export interface Shot { az?: number; el?: number; dist?: number; x?: number; y?: number; z?: number }
const aim = ({ az = 90, el = 6, dist = 2.6, x = 0, y = 0.5, z = 0 }: Shot) => {
  const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
  cam.position.set(x + Math.sin(a) * Math.cos(e) * dist, y + Math.sin(e) * dist, z + Math.cos(a) * Math.cos(e) * dist);
  cam.lookAt(x, y, z);
};

/** Plays a take at 60 Hz, moving the root as the simulation would, and lays frames out as a contact sheet. */
function strip(take: Take, o: { cols: number; rows: number; w: number; h: number; from: number; to: number; az: number; el: number; dist: number; y: number; fps: number }) {
  const sheet = document.createElement('canvas');
  sheet.width = o.cols * o.w; sheet.height = o.rows * o.h;
  const g = sheet.getContext('2d')!, n = o.cols * o.rows;
  renderer.setSize(o.w, o.h); cam.aspect = o.w / o.h; cam.updateProjectionMatrix();
  const v: ActorView = restView(name), dt = 1 / o.fps;
  actor.position.set(0, 0, 0); actor.rotation.set(0, 0, 0);
  const paws = ['paw_f_l', 'paw_f_r', 'paw_h_l', 'paw_h_r'].map((k) => actor.getObjectByName(k)).filter(Boolean) as THREE.Object3D[];
  const all: THREE.Object3D[] = []; actor.traverse((b) => { if ((b as THREE.Bone).isBone) all.push(b); });
  const last = paws.map(() => new THREE.Vector3(0, 9, 0)), prevB = all.map(() => new THREE.Vector3()), prevV = all.map(() => new THREE.Vector3()), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  let k = 0, t = 0, slip = 0, slipN = 0, slipMax = 0, pop = 0, popAt = '', cost = 0, frames = 0, low = 9;
  const every = (o.to - o.from) / Math.max(1, n - 1);
  if (anim) { anim.update(dt, { ...restView(name), x: 99 }); if ('actionCount' in anim) anim.actionCount = num('flip', 0); } // every take starts afresh on all fours; flip=1 shows one-sided moves on the other side
  while (k < n && t < 60) {
    take(t, v, dt);
    v.x += v.vx * dt; v.z += v.vz * dt; if (v.mode === 'air' || v.mode === 'climb' || v.mode === 'fly') v.y += v.vy * dt;
    v.yaw += v.turnRate * dt; v.speed = Math.hypot(v.vx, v.vz);
    actor.position.set(v.x, v.y, v.z); actor.rotation.y = v.yaw;
    const c0 = performance.now(); anim?.update(dt, v); cost += performance.now() - c0; frames++;
    actor.updateMatrixWorld(true);
    paws.forEach((p, i) => {
      tmp.setFromMatrixPosition(p.matrixWorld);
      const down = v.mode === 'ground' && v.action === '' && Math.abs(tmp.y - last[i].y) < 0.0016 && tmp.y < 0.075;
      if (down && t > 0.3) { const d = Math.hypot(tmp.x - last[i].x, tmp.z - last[i].z) / dt; slip += d; slipN++; if (d > slipMax) slipMax = d; }
      last[i].copy(tmp); low = Math.min(low, tmp.y);
    });
    all.forEach((b, i) => { // pops: sudden change of velocity in actor space
      tmp.setFromMatrixPosition(b.matrixWorld); actor.worldToLocal(tmp);
      tmp2.copy(tmp).sub(prevB[i]); const j = tmp2.distanceTo(prevV[i]);
      if (frames > 3 && t > 0.2 && j > pop) { pop = j; popAt = `${b.name}@${t.toFixed(2)}`; }
      prevV[i].copy(tmp2); prevB[i].copy(tmp);
    });
    if (t >= o.from + k * every - 1e-6) {
      const x = v.x, z = v.z;
      aim({ az: o.az + (q.has('chase') ? (v.yaw * 180) / Math.PI : 0), el: o.el, dist: o.dist, x, y: v.y + o.y, z });
      key.position.set(x + 3, 6 + v.y, z + 4); key.target.position.set(x, v.y, z); key.target.updateMatrixWorld();
      renderer.render(scene, cam);
      const cx = (k % o.cols) * o.w, cyy = Math.floor(k / o.cols) * o.h;
      g.drawImage(renderer.domElement, cx, cyy, o.w, o.h);
      g.fillStyle = '#fff'; g.font = '11px sans-serif'; g.fillText(`${t.toFixed(2)}s ${v.action} ${v.action ? v.phase.toFixed(2) : ''} ${v.speed.toFixed(1)}m/s`, cx + 6, cyy + 14);
      k++;
    }
    t += dt;
  }
  return { png: sheet.toDataURL('image/png'), slipAvg: slip / Math.max(1, slipN), slipMax, pop, popAt, msPerUpdate: cost / frames, lowestPaw: low };
}

const stage = { THREE, scene, cam, renderer, gltf, actor, furs, key, W, H, anim,
  shot(s: Shot) { aim(s); renderer.render(scene, cam); },
  strip(take: string, o: Parameters<typeof strip>[1]) { wall.visible = take.startsWith('climb'); return strip(SCENES[take] ?? SCENES.idle, o); } };
declare global { interface Window { stage: typeof stage; STAGE_READY: boolean } }
window.stage = stage;
if (anim && !q.has('raw')) anim.update(0.016, restView(name));
stage.shot({});
window.STAGE_READY = true;
if (q.has('live')) { // interactive: ?live&take=gallop
  const v = restView(name), take = SCENES[q.get('take') ?? 'tour'], clock = new THREE.Clock(); let t = 0;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05); t += dt; take(t, v, dt);
    v.x += v.vx * dt; v.z += v.vz * dt; v.yaw += v.turnRate * dt; if (v.mode !== 'ground') v.y += v.vy * dt; v.speed = Math.hypot(v.vx, v.vz);
    actor.position.set(v.x, v.y, v.z); actor.rotation.y = v.yaw; anim?.update(dt, v);
    stage.shot({ az: 60 + t * 6, el: 10, dist: 3, x: v.x, y: v.y + 0.45, z: v.z });
  });
}
