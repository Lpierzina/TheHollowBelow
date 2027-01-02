// Human animation viewer. Interactive when opened in a browser; tools/viewer/human_shot.mjs drives `window.strip` for contact sheets.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { STRIDE, loadHumanClips, phaseTime, sample } from '../../src/render/anim/human_clips.ts';
import { createHumanAnimator, type HumanStyle } from '../../src/render/anim/human.ts';
import { HumanRig } from '../../src/render/anim/human_rig.ts';
import { warlike } from '../../src/render/anim/human_style.ts';
import { layered } from '../../src/render/layers.ts';
import { standInGear } from './human.gear.ts';
import { doing, SCENARIOS, Sim } from './human.scn.ts';

const q = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true; renderer.toneMapping = THREE.ACESFilmicToneMapping; document.body.append(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x39424a);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.45;
const key = new THREE.DirectionalLight(0xfff0dc, 2.4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.normalBias = 0.02;
key.shadow.camera.left = key.shadow.camera.bottom = -3; key.shadow.camera.right = key.shadow.camera.top = 3; scene.add(key, key.target, new THREE.HemisphereLight(0xcfe4ff, 0x2a2320, 0.8));
const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g2 = cv.getContext('2d')!; g2.fillStyle = '#5c646b'; g2.fillRect(0, 0, 128, 128); g2.fillStyle = '#525a61'; g2.fillRect(0, 0, 64, 64); g2.fillRect(64, 64, 64, 64);
const ft = new THREE.CanvasTexture(cv); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(100, 100); ft.colorSpace = THREE.SRGBColorSpace; ft.anisotropy = 8;
const floor = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 200);

const lib = await loadHumanClips('/assets/anim/human.bin'); if (q.get('lib')) Object.assign(lib.clips, (await loadHumanClips(q.get('lib')!)).clips); // ?lib= adds or replaces clips
const gltf = await new GLTFLoader().loadAsync(q.get('glb') ?? '/assets/chars/kael.glb');
const actor = gltf.scene; actor.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; const m = o as THREE.Mesh; if (!q.has('nolayers')) layered(m.material as THREE.Material, m.geometry); } });
const holder = new THREE.Group(); holder.add(actor); scene.add(holder);

// --- raw clip playback (no animator) -------------------------------------------------------------------------------------
const style = (q.get('style') ?? 'kael') as HumanStyle, anim = createHumanAnimator(actor, style, lib);
const rig = new HumanRig(actor), pose = new Float32Array(STRIDE), leg = rig.leg;
function applyRaw(name: string, t: number): void { const c = lib.clips[name]; if (!c) throw new Error('no clip ' + name); sample(pose, c, t); rig.write(pose); }

const kit = warlike(style) && !q.has('standin') ? (await new GLTFLoader().loadAsync('/assets/chars/wargear.glb')).scene : null; kit?.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; layered(m.material as THREE.Material, m.geometry); } });
const gear = standInGear();
/** Weapons shown for raw clips, by clip name prefix: [right hand, left hand]. */
const RAW: Record<string, [string, string]> = { kael: ['kael_sword', ''], kaelb: ['kael_arrow', 'kael_bow'], nyra: ['nyra_blade', 'nyra_blade'], nyrak: ['nyra_knife', 'nyra_knife'], bram: ['bram_hammer', 'bram_shield'], elara: ['elara_staff', ''] };
const held: Record<string, THREE.Object3D[]> = {};
for (const [k, v] of Object.entries(RAW)) held[k] = v.map((n, i) => { if (!n) return new THREE.Group(); const o = gear.getObjectByName(n)!.clone(); actor.getObjectByName(i ? 'sock_hand_l' : 'sock_hand_r')!.add(o); return o; });
function rawGear(clip: string): void {
  const k = /shoot|aim/.test(clip) && clip.startsWith('kael') ? 'kaelb' : /shoot|aim/.test(clip) && clip.startsWith('nyra') ? 'nyrak' : clip.split('_')[0];
  for (const n in held) for (const o of held[n]) o.visible = n === k;
}

interface Cell { clip?: string; t?: number; phase?: number; az?: number; el?: number; dist?: number; ty?: number; head?: boolean; label?: string }
declare global { interface Window { strip: (cells: Cell[][], w: number, h: number) => string; scenario: (s: string, w: number, h: number, a: Record<string, string>) => string; metrics: (s: string, fps: number) => unknown; READY: boolean; clipInfo: () => unknown } }
const over = document.createElement('canvas'), octx = over.getContext('2d')!;
function shoot(c: Cell, px: number, py: number, w: number, h: number, H: number): void {
  const az = ((c.az ?? 30) * Math.PI) / 180, el = ((c.el ?? 10) * Math.PI) / 180, d = c.dist ?? 5, hd = c.head ? actor.getObjectByName('head') : undefined, p = hd ? hd.getWorldPosition(new THREE.Vector3()) : holder.position, y = p.y + (hd ? 0.07 : c.ty ?? 0.95);
  cam.aspect = w / h; cam.updateProjectionMatrix();
  cam.position.set(p.x + Math.sin(az) * Math.cos(el) * d, y + Math.sin(el) * d, p.z + Math.cos(az) * Math.cos(el) * d); cam.lookAt(p.x, y, p.z);
  drawSheets(); key.position.set(p.x + 2.5, p.y + 6, p.z + 3.5); key.target.position.copy(p); key.target.updateMatrixWorld();
  renderer.setViewport(px, H - py - h, w, h); renderer.setScissor(px, H - py - h, w, h); renderer.render(scene, cam);
}
window.strip = (rows, w, h) => {
  const W = w * Math.max(...rows.map((r) => r.length)), H = h * rows.length; renderer.setPixelRatio(1); renderer.setSize(W, H); renderer.setScissorTest(true); over.width = W; over.height = H;
  octx.font = '11px sans-serif'; const labels: [string, number, number][] = [];
  rows.forEach((r, j) => r.forEach((c, i) => {
    const clip = lib.clips[c.clip!], t = c.phase !== undefined ? phaseTime(clip, c.phase) : c.t ?? 0; applyRaw(c.clip!, t); rawGear(c.clip!); holder.position.set(clip.vx * leg * t, 0, clip.vz * leg * t);
    shoot(c, i * w, j * h, w, h, H); labels.push([c.label ?? `${c.clip} ${c.phase !== undefined ? 'p' + c.phase.toFixed(2) : t.toFixed(2)}`, i * w + 4, j * h + 13]);
  }));
  octx.drawImage(renderer.domElement, 0, 0); octx.fillStyle = '#ffe9b0'; for (const [s, x, y] of labels) octx.fillText(s, x, y);
  return over.toDataURL('image/png');
};
window.clipInfo = () => Object.values(lib.clips).map((c) => ({ name: c.name, dur: c.dur, marks: c.marks, loop: c.loop, vx: c.vx, vz: c.vz }));

// --- animator scenarios ----------------------------------------------------------------------------------------------------
/** Stand-in cloth drawn from the chain bones (?cloak=1), for meshes that do not wear any yet. */
const sheets: { rows: THREE.Object3D[][]; geo: THREE.BufferGeometry; tip: number[] }[] = [];
if (q.get('cloak')) for (const names of [['cloak_l', 'cloak_c', 'cloak_r'], ['coat_b_l', 'coat_b_r'], ['coat_f_l', 'coat_f_r']]) {
  const rows = names.map((n) => [1, 2, 3, 4].map((i) => actor.getObjectByName(n + i)!).filter(Boolean)).filter((r) => r.length); if (!rows.length) continue; const m = rows[0].length + 1, idx: number[] = [];
  for (let c = 0; c + 1 < rows.length; c++) for (let i = 0; i + 1 < m; i++) { const a = c * m + i; idx.push(a, a + 1, a + m, a + 1, a + m + 1, a + m); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rows.length * m * 3), 3)); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: names[0].startsWith('cloak') ? 0x8c2f2a : 0x35506b, side: THREE.DoubleSide, roughness: 0.9, flatShading: true })); mesh.frustumCulled = false; mesh.castShadow = true; scene.add(mesh); sheets.push({ rows, geo, tip: rows.map((r) => r[r.length - 1].position.length()) });
}
function drawSheets(): void {
  const p = new THREE.Vector3(); for (const s of sheets) { const a = s.geo.attributes.position as THREE.BufferAttribute, m = s.rows[0].length + 1; s.rows.forEach((r, c) => { r.forEach((b, i) => { b.updateWorldMatrix(true, false); p.setFromMatrixPosition(b.matrixWorld); a.setXYZ(c * m + i, p.x, p.y, p.z); }); p.set(0, s.tip[c], 0); r[r.length - 1].localToWorld(p); a.setXYZ(c * m + m - 1, p.x, p.y, p.z); }); a.needsUpdate = true; s.geo.computeVertexNormals(); }
}
const ledge = new THREE.Mesh(new THREE.BoxGeometry(3, 4, 3), new THREE.MeshStandardMaterial({ color: 0x6d6357, roughness: 1 })); ledge.receiveShadow = true; ledge.visible = false; scene.add(ledge);
const footRest = ['foot_l', 'foot_r'].map((n) => { actor.updateMatrixWorld(true); return actor.getObjectByName(n)!.getWorldQuaternion(new THREE.Quaternion()).invert(); });
let equipped = false;
function begin(name: string): Sim {
  if (name.startsWith('do_')) doing(name); if (!SCENARIOS[name]) throw new Error('no scenario ' + name); for (const n in held) for (const o of held[n]) o.removeFromParent(); if (!equipped) { anim.equip(kit ?? gear); equipped = true; } anim.reset(); return new Sim(SCENARIOS[name], lib);
}
function frame(sim: Sim, dt: number): number {
  const v = sim.step(dt); holder.position.set(v.x, v.y, v.z); holder.rotation.y = v.yaw; const t0 = performance.now(); anim.update(dt, v); const ms = performance.now() - t0;
  floor.position.set(v.x, sim.ledge ? 0 : v.y, v.z); ledge.visible = !!sim.ledge; if (sim.ledge) ledge.position.set(0, sim.ledge.y0 + sim.ledge.h - 2, sim.ledge.z0 + .42 + 1.5); floor.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(v.nx, v.ny, v.nz)); ft.offset.set((v.x * 1) % 1, (-v.z * 1) % 1); return ms;
}
/** Rows "scenario@az:from-to" separated by ';', n cells each. */
window.scenario = (spec, w, h, a) => {
  const n = Number(a.n ?? 10), fps = Number(a.fps ?? 60), rows = spec.split(';'), W = w * n, H = h * rows.length; renderer.setPixelRatio(1); renderer.setSize(W, H); renderer.setScissorTest(true); over.width = W; over.height = H; octx.font = '11px sans-serif';
  const labels: [string, number, number][] = [];
  rows.forEach((r, j) => {
    const m = /^([\w.]+)(?:@(-?\d+))?(?::([\d.]+)-([\d.]+))?$/.exec(r)!, sim = begin(m[1]), t0 = Number(m[3] ?? 0), t1 = Number(m[4] ?? SCENARIOS[m[1]].dur); let i = 0;
    while (i < n) { frame(sim, 1 / fps); const want = t0 + ((t1 - t0) * i) / Math.max(n - 1, 1); if (sim.t >= want) { shoot({ az: Number(m[2] ?? a.az ?? 40), el: Number(a.el ?? 8), dist: Number(a.dist ?? 5), ty: Number(a.ty ?? 0.95), head: !!a.head }, i * w, j * h, w, h, H); labels.push([`${m[1]} ${sim.t.toFixed(2)} ${sim.v.action}${sim.v.action ? ' ' + sim.v.phase.toFixed(2) : ''}`, i * w + 4, j * h + 13]); i++; } }
  });
  octx.drawImage(renderer.domElement, 0, 0); octx.fillStyle = '#ffe9b0'; for (const [s, x, y] of labels) octx.fillText(s, x, y); return over.toDataURL('image/png');
};
/** Objective checks: pops (change of angular velocity between frames), foot sliding while planted, floor penetration, cost. */
window.metrics = (name, fps) => {
  const sim = begin(name), dt = 1 / fps, R = anim.rig, N = R.bones.length, prev = R.bones.map((b) => b.quaternion.clone()), rate = new Float64Array(N * 3), d = new THREE.Quaternion(), pops: { t: number; bone: string; j: number; act: string }[] = [];
  const toes = [actor.getObjectByName('toe_l')!, actor.getObjectByName('toe_r')!], feet = [actor.getObjectByName('foot_l')!, actor.getObjectByName('foot_r')!], lp = [new THREE.Vector3(), new THREE.Vector3()], p = new THREE.Vector3(), low = [false, false]; let slide = 0, slideN = 0, over = 0, worst = 0, worstT = 0, pen = 0, penT = 0, ms = 0, nf = 0, bad = 0, max = 0;
  const cloth: THREE.Object3D[] = []; actor.traverse((o) => { if (/^(cloak|coat|hair)/.test(o.name) && (o as THREE.Bone).isBone) cloth.push(o); });
  while (sim.t < SCENARIOS[name].dur) {
    const c = frame(sim, dt); if (sim.t > 0.3) { ms += c; nf++; max = Math.max(max, c); } holder.updateMatrixWorld(true);
    R.bones.forEach((b, i) => { d.copy(prev[i]).invert().multiply(b.quaternion); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); const x = d.x * 2, y = d.y * 2, z = d.z * 2, j = Math.hypot(x - rate[i * 3], y - rate[i * 3 + 1], z - rate[i * 3 + 2]) * 57.3; if (sim.t > 0.1 && j > 1) pops.push({ t: +sim.t.toFixed(2), bone: b.name, j: Math.round(j), act: sim.v.action + sim.v.phase.toFixed(1) }); rate[i * 3] = x; rate[i * 3 + 1] = y; rate[i * 3 + 2] = z; prev[i].copy(b.quaternion); if (!Number.isFinite(b.quaternion.x)) bad++; });
    for (const o of cloth) if (!Number.isFinite(o.quaternion.x)) bad++;
    for (let i = 0; i < 2; i++) {
      p.setFromMatrixPosition(toes[i].matrixWorld); const g = sim.v.y - (sim.v.nx * (p.x - sim.v.x) + sim.v.nz * (p.z - sim.v.z)) / sim.v.ny, hgt = p.y - g; const F = anim.footState(i), isLow = F.contact > 0.9 && F.mode !== 2 && sim.v.mode === 'ground'; 
      const hp = new THREE.Vector3(0, -R.ankleH, -0.045).applyQuaternion(feet[i].getWorldQuaternion(new THREE.Quaternion()).multiply(footRest[i])).add(new THREE.Vector3().setFromMatrixPosition(feet[i].matrixWorld)), sole = Math.min(hgt - 0.046 * (R.ankleH / 0.1186), hp.y - (sim.v.y - (sim.v.nx * (hp.x - sim.v.x) + sim.v.nz * (hp.z - sim.v.z)) / sim.v.ny)); if (sole < pen && sim.v.mode === 'ground' && sim.v.action !== 'mantle') { pen = sole; penT = sim.t; }
      if (isLow && low[i] && sim.t > 0.1) { const s = Math.hypot(p.x - lp[i].x, p.z - lp[i].z) / dt; slide += s; slideN++; if (s > 0.25) over++; if (s > worst) { worst = s; worstT = sim.t; } } low[i] = isLow; lp[i].copy(p);
    }
  }
  pops.sort((a, b) => b.j - a.j); return { name, ms: +(ms / nf).toFixed(3), max: +max.toFixed(2), slide: +(slide / Math.max(slideN, 1)).toFixed(3), over: Math.round((100 * over) / Math.max(slideN, 1)) + '%', worst: +worst.toFixed(2) + '@' + worstT.toFixed(2), pen: +pen.toFixed(3) + '@' + penT.toFixed(2), bad, pops: pops.slice(0, 6).map((q) => `${q.bone} ${q.j}@${q.t}(${q.act})`).join(' ') };
};
if (!q.has('shot')) {
  const bar = document.createElement('div'); bar.style.cssText = 'position:fixed;left:8px;top:8px;display:flex;gap:4px;flex-wrap:wrap;font:12px sans-serif'; document.body.append(bar); let sim = begin(q.get('scn') ?? 'startstop'), cur = q.get('scn') ?? 'startstop', last = performance.now(), az = 40;
  for (const s of ['kael', 'nyra', 'bram', 'elara', 'npc']) { const b = document.createElement('button'); b.textContent = s; b.onclick = () => { q.set('style', s); location.search = String(q); }; bar.append(b); }
  for (const s in SCENARIOS) { const b = document.createElement('button'); b.textContent = s; b.onclick = () => { cur = s; sim = begin(s); }; bar.append(b); }
  addEventListener('pointermove', (e) => { if (e.buttons) az -= e.movementX * 0.5; });
  const tick = (now: number) => { const dt = Math.min(0.1, (now - last) / 1000); last = now; if (sim.t > SCENARIOS[cur].dur) sim = begin(cur); if (dt > 0) frame(sim, dt); const w = innerWidth, h = innerHeight; renderer.setSize(w, h); shoot({ az }, 0, 0, w, h, h); requestAnimationFrame(tick); }; requestAnimationFrame(tick);
}
window.READY = true;
