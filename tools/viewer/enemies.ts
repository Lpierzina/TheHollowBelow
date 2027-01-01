// Enemy animation bench. Open /tools/viewer/enemies.html?kind=stalker to play with it, or let enemies.mjs render film strips.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Hide } from '../../src/render/hide';
import { U, initNoise } from '../../src/render/lit';
import { restView, type ActorView, type Animator } from '../../src/render/anim/types';

type Seg = { a?: string; from?: number; to?: number; t: number; speed?: number; turn?: number; label?: string; set?: Partial<ActorView>; extra?: Record<string, number>; hop?: number };
const q = new URLSearchParams(location.search), kind = q.get('kind') ?? 'skitterer', cave = q.get('light') !== 'studio';
const makers: Record<string, () => Promise<(r: THREE.Object3D) => Animator>> = {
  skitterer: async () => (await import('../../src/render/anim/skitterer')).createSkittererAnimator,
  stalker: async () => (await import('../../src/render/anim/stalker')).createStalkerAnimator,
  crawler: async () => (await import('../../src/render/anim/crawler')).createCrawlerAnimator,
  goblin: async () => (await import('../../src/render/anim/goblin')).createGoblinAnimator,
  raider: async () => (await import('../../src/render/anim/goblin')).createRaiderAnimator,
  orc: async () => (await import('../../src/render/anim/orc')).createOrcAnimator,
  warden: async () => (await import('../../src/render/anim/warden')).createWardenAnimator,
};
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; document.body.append(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(cave ? 0x0a1a1f : 0x444b52); scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = cave ? .22 : .55;
const big = kind === 'warden' ? 1 : 0, key = new THREE.DirectionalLight(cave ? 0x8fe0de : 0xfff2e0, cave ? 1.9 : 2.2), lamp = new THREE.PointLight(0xffa04a, cave ? (big ? 55 : 7) : 0, 40, 2); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); const sh = big ? 7 : 2.4; Object.assign(key.shadow.camera, { left: -sh, right: sh, top: sh, bottom: -sh, far: 40 }); key.shadow.normalBias = .02;
scene.add(key, key.target, lamp, new THREE.HemisphereLight(cave ? 0x3f8f98 : 0xcfdfff, 0x2a2320, cave ? .9 : .9));
const g = document.createElement('canvas'); g.width = g.height = 128; const gx = g.getContext('2d')!; gx.fillStyle = cave ? '#2a3436' : '#6a7077'; gx.fillRect(0, 0, 128, 128); gx.strokeStyle = cave ? '#4d6266' : '#8d949b'; gx.lineWidth = 3; gx.strokeRect(0, 0, 128, 128);
const grid = new THREE.CanvasTexture(g); grid.wrapS = grid.wrapT = THREE.RepeatWrapping; grid.colorSpace = THREE.SRGBColorSpace; const cell = big ? 1 : .25; grid.repeat.set(80 / cell, 80 / cell); grid.anisotropy = 8;
const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ map: grid, roughness: .9 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const cam = new THREE.PerspectiveCamera(30, 1, .05, 100), root = (await new GLTFLoader().loadAsync(`/public/assets/chars/${kind === 'raider' ? 'goblin' : kind}.glb`)).scene;
root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } }); const holder = new THREE.Group(); holder.add(root); scene.add(holder);   // as in the game: the holder is moved, the animator owns what is inside
U.uDetail.value = await new THREE.TextureLoader().loadAsync('/public/assets/tex/detail_nrm.webp'); U.uDetail.value.wrapS = U.uDetail.value.wrapT = THREE.RepeatWrapping; const make = await makers[kind](), fresh = root.clone; void fresh;
const anim: Animator = make(root); const v = restView(kind); v.alert = 1; let yawRate = 0;
initNoise(); const skins = new Set<THREE.Material>(); root.traverse((o) => { const m = (o as THREE.Mesh).material; if (m) for (const x of Array.isArray(m) ? m : [m]) skins.add(x); }); const hide = Hide.of(kind, skins);

function step(dt: number, seg: Seg, k: number): void {
  Object.assign(v, seg.set ?? {}); Object.assign(v.extra, seg.extra ?? {}); v.action = seg.a ?? ''; v.phase = (seg.from ?? 0) + ((seg.to ?? 1) - (seg.from ?? 0)) * k; const sp = seg.speed ?? 0; v.speed += (sp - v.speed) * (1 - Math.exp(-dt / .09)); if (v.speed < .02) v.speed = 0; yawRate += ((seg.turn ?? 0) - yawRate) * (1 - Math.exp(-dt / .08)); v.turnRate = Math.abs(yawRate) < .01 ? 0 : yawRate;
  v.yaw += v.turnRate * dt; v.vx = Math.sin(v.yaw) * v.speed; v.vz = Math.cos(v.yaw) * v.speed; v.x += v.vx * dt; v.z += v.vz * dt; v.y = seg.hop ? seg.hop * 4 * k * (1 - k) : 0; v.localMoveZ = v.speed > .05 ? 1 : 0; v.mode = seg.set?.mode ?? (seg.hop ? 'air' : 'ground');
  holder.position.set(v.x, v.y, v.z); holder.rotation.y = v.yaw; hide?.update(dt, v); anim.update(dt, v);
}
const size: Record<string, [number, number]> = { skitterer: [.28, 2.9], stalker: [.8, 6.2], crawler: [.45, 5.0], goblin: [.66, 4.2], raider: [.66, 4.2], orc: [1.1, 6.6], warden: [2.1, 15] };
function aim(az: number, el: number, dist?: number, ty?: number, fix?: boolean): void {
  const [h, d0] = size[kind], a = (az * Math.PI) / 180 + (fix ? 0 : v.yaw), e = (el * Math.PI) / 180, d = dist ?? d0, c = new THREE.Vector3(v.x, ty ?? h, v.z); cam.position.set(c.x + Math.sin(a) * Math.cos(e) * d, c.y + Math.sin(e) * d, c.z + Math.cos(a) * Math.cos(e) * d); cam.lookAt(c);
  key.target.position.copy(c); key.position.set(c.x + 3 * (1 + big), c.y + 7 * (1 + big), c.z + 4 * (1 + big)); lamp.position.set(c.x + Math.sin(a - .7) * (big ? 5 : 1.7), big ? 2.6 : 1.2, c.z + Math.cos(a - .7) * (big ? 5 : 1.7));
}
declare global { interface Window { film: (o: { segs: Seg[]; shots: number; cols: number; w: number; h: number; az: number; el: number; dist?: number; ty?: number; fps?: number; pre?: Seg[]; fix?: boolean }) => void; audit: (segs: Seg[], feet: string[], fps: number) => unknown; READY: boolean } }
window.film = (o) => {
  const fps = o.fps ?? 60, rows = Math.ceil(o.shots / o.cols); renderer.setPixelRatio(1); renderer.setSize(o.cols * o.w, rows * o.h); renderer.setScissorTest(true); cam.aspect = o.w / o.h; cam.updateProjectionMatrix(); document.querySelectorAll('.lab').forEach((e) => e.remove()); document.getElementById('ui')!.style.display = 'none';
  Object.assign(v, restView(kind), { alert: 1, extra: {} }); yawRate = 0; for (const s of o.pre ?? [{ t: 1.2 }]) { const n = Math.round(s.t * fps); for (let i = 0; i < n; i++) step(1 / fps, s, (i + 1) / n); }
  const total = o.segs.reduce((a, s) => a + s.t, 0), frames = Math.round(total * fps); let shot = 0, si = 0, st = 0;
  for (let f = 0; f <= frames && shot < o.shots; f++) {
    const s = o.segs[si]; st += f ? 1 / fps : 0; step(f ? 1 / fps : 0, s, Math.min(1, st / s.t));
    if (f >= (shot * frames) / Math.max(1, o.shots - 1) - .5) {
      const cx = shot % o.cols, cy = Math.floor(shot / o.cols); aim(o.az, o.el, o.dist, o.ty, o.fix); renderer.setViewport(cx * o.w, (rows - 1 - cy) * o.h, o.w, o.h); renderer.setScissor(cx * o.w, (rows - 1 - cy) * o.h, o.w, o.h); renderer.render(scene, cam);
      const lo = q.has('low') ? ` y${new THREE.Box3().setFromObject(root, true).min.y.toFixed(2)}` : ''; const l = document.createElement('div'); l.className = 'lab'; l.style.left = `${cx * o.w}px`; l.style.top = `${cy * o.h}px`; l.textContent = `${s.label ?? s.a ?? 'move'} ${v.action ? v.phase.toFixed(2) : v.speed.toFixed(1) + 'm/s'}${lo}`; document.body.append(l); shot++;
    }
    if (st >= s.t - 1e-6 && si < o.segs.length - 1) { si++; st = 0; }
  }
};
// Numbers instead of eyes: foot sliding while planted, and the largest one-frame jump of any bone.
window.audit = (segs, feet, fps) => {
  Object.assign(v, restView(kind), { alert: 1, extra: {} }); const bones: THREE.Object3D[] = []; root.traverse((b) => { if ((b as THREE.Bone).isBone) bones.push(b); }); const prev = bones.map(() => new THREE.Vector3()), cur = new THREE.Vector3(), slide: Record<string, number> = {}, last: Record<string, THREE.Vector3> = {}; const worst: { d: number; bone: string; at: string }[] = []; let was = ''; let first = true, nan = 0, age = 0, bad = 0, n0 = 0; const at: Record<string, string> = {}; const rest: Record<string, number> = {}, tip: Record<string, THREE.Vector3> = {}; for (const f of feet) tip[f] = new THREE.Vector3(...((f.split(':')[1] ?? '0,0,0').split(',').map(Number) as [number, number, number])); const inv = new THREE.Matrix4(); let log: number[] = []; const tr: unknown[] = [], names = bones.map((b) => b.name);
  for (const s of segs) { const n = Math.max(1, Math.round(s.t * fps)); for (let i = 0; i < n; i++) {
    step(1 / fps, s, (i + 1) / n); root.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert();
    let top = { d: 0, bone: '', at: '' }; bones.forEach((b, j) => { cur.setFromMatrixPosition(b.matrixWorld).applyMatrix4(inv); if (Number.isNaN(cur.x)) nan++; const d = cur.distanceTo(prev[j]); if (q.has('trace')) log.push(+cur.x.toFixed(3), +cur.y.toFixed(3), +cur.z.toFixed(3)); if (!first && d > top.d && b.name !== 'arrow') top = { d: +d.toFixed(3), bone: b.name, at: `${was || 'move'} > ${s.a ?? 'move'} ${v.phase.toFixed(2)} f${i}` }; prev[j].copy(cur); }); if (q.has('trace')) { const pick = (n: string): number[] => log.slice(names.indexOf(n) * 3, names.indexOf(n) * 3 + 3); tr.push([top.at, top.d, ...q.get('trace')!.split(',').map((n) => pick(n).join(' '))]); log = []; } if (!(s.a === 'emerge' && !i)) worst.push(top);
    for (const f of feet) { const b = root.getObjectByName(f.split(':')[0])!, p = b.localToWorld(tip[f].clone()); if (last[f] && !v.action) { const h = Math.hypot(p.x - last[f].x, p.z - last[f].z) * fps; const low = Math.abs(p.y - last[f].y) * fps < .02 && Math.abs(p.y - rest[f]) < .012; if (low && v.speed > .1) { if (h > (slide[f] ?? 0)) { slide[f] = h; at[f] = `${was || 'move'} > ${s.a ?? 'move'} f${i} sp${v.speed.toFixed(1)} y${p.y.toFixed(3)}`; } if (h > .4) bad++; } if (low && v.speed > .1) n0++; } last[f] = p; } age += 1 / fps; first = age < .5; if (first) for (const f of feet) rest[f] = last[f].y;
  } was = s.a ?? ''; }
  worst.sort((a, b) => b.d - a.d); return { worst: worst.slice(0, 6).map((o) => `${o.d} ${o.bone} [${o.at}]`), slide, at, bad: `${bad}/${n0}`, nan, tr };
};
Object.assign(window, { bench: { step, root, v, THREE } }); window.READY = true;
if (!q.has('film')) {
  const ACTS: Record<string, string[]> = { skitterer: ['attack1', 'attack2', 'taunt', 'hit', 'stagger', 'death', 'emerge'], stalker: ['attack1', 'attack2', 'special', 'taunt', 'hit', 'stagger', 'death', 'emerge'], crawler: ['attack1', 'attack2', 'special', 'taunt', 'hit', 'stagger', 'death', 'emerge'], goblin: ['attack1', 'attack2', 'taunt', 'hit', 'stagger', 'death', 'emerge'], orc: ['attack1', 'attack2', 'special', 'taunt', 'hit', 'stagger', 'death'], warden: ['sleep', 'rise', 'slam', 'sweep', 'stomp', 'charge', 'beam', 'summon', 'stagger', 'roar', 'hit', 'guard', 'death'] };
  let cur: Seg = { t: 1 }, t = 0, sp = 0, az = 35; const ui = document.getElementById('ui')!, btn = (n: string, f: () => void): void => { const b = document.createElement('button'); b.textContent = n; b.onclick = f; ui.append(b); }; const attack = /attack|special|slam|sweep|stomp|charge|beam|summon/;
  for (const a of ACTS[kind]) btn(a, () => { const at = attack.test(a), loop = /sleep|guard/.test(a) || (kind === 'warden' && a === 'stagger'); cur = { a, t: loop ? 6 : at ? (big ? 3.4 : 1.8) : 1.6, to: loop ? 6 : at ? 3 : 1 }; t = 0; });
  for (const x of [0, 1, 3, 6]) btn(`${x} m/s`, () => { sp = x; }); btn('crouch', () => { v.crouch = !v.crouch; }); btn('break armour', () => { v.extra.armor = Math.max(0, (v.extra.armor ?? 1) - .34); }); btn('core', () => { v.extra.core = v.extra.core ? 0 : 1; }); btn('rage', () => { v.extra.rage = v.extra.rage ? 0 : 1; }); btn('guard', () => { v.guard = !v.guard; }); btn('guise', () => { v.extra.guise = v.extra.guise ? 0 : 1; }); btn('calm', () => { v.alert = v.alert ? 0 : 1; }); btn('eyes', () => { v.extra.eyes = v.extra.eyes === 0 ? 1 : 0; });
  addEventListener('mousemove', (e) => { if (e.buttons) az -= e.movementX * .4; }); let then = performance.now();
  const loop = (now: number): void => { const dt = Math.min(.05, (now - then) / 1000); then = now; t += dt; if (cur.a && t > cur.t && cur.a !== 'death') { cur = { t: 1 }; t = 0; } renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); step(dt, { ...cur, speed: cur.a ? 0 : sp }, Math.min(1, t / cur.t)); aim(az, 12, undefined, undefined, true); renderer.render(scene, cam); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
