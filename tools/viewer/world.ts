// Look around the finished world without the game:  node tools/viewer/world_shot.mjs out.png "x,y,z,tx,ty,tz[,fov]" ...
import { PerspectiveCamera, PointLight, Vector3, WebGLRenderer, NoToneMapping, PCFShadowMap, Color } from 'three';
import { decodeTerrain } from '../../src/world/terrain.ts';
import type { Placed } from '../../src/world/props.ts';
import { hbz, json } from '../../src/render/files.ts';
import { U } from '../../src/render/lit.ts';
import { Pipeline } from '../../src/render/post/pipeline.ts';
import { QUALITY, type QualityName } from '../../src/render/quality.ts';
import { WorldView } from '../../src/render/world/world.ts';
import { wheelWater } from '../../src/render/world/mill.ts';
import { TURN, WHEEL } from '../../src/world/mill.ts';
const q = new URLSearchParams(location.search), Q = { ...QUALITY[(q.get('q') ?? 'medium') as QualityName] }, w = Number(q.get('w') ?? 960), h = Number(q.get('h') ?? 540);
const gl = new WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }); gl.setSize(w, h); gl.toneMapping = NoToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = PCFShadowMap; document.body.append(gl.domElement);
const world = new WorldView(Q), pipe = new Pipeline(gl, Q); pipe.resize(w, h);
await world.load(decodeTerrain(await hbz('world/terrain.hbz')), await json<Placed[]>('world/placed.json'), (l, f) => console.log(l, f));
for (const s of world.special) { const o = world.kit.spawn(s.prop); world.matrix(s).decompose(o.position, o.quaternion, o.scale); world.scene.add(o); }
const lamp = new PointLight(0xffa04a, 0, 16, 1.6); lamp.castShadow = Q.lantern > 0; lamp.shadow.mapSize.set(Q.lantern || 256, Q.lantern || 256); lamp.shadow.bias = -0.004; lamp.shadow.normalBias = 0.05; world.scene.add(lamp);
const cam = new PerspectiveCamera(60, w / h, 0.1, 600);
(window as unknown as Record<string, unknown>).shot = (v: number[], o: { lamp?: number[]; k?: number; t?: number; flow?: boolean; exp?: number } = {}) => {
  U.uTime.value = v[7] ?? o.t ?? 3; cam.position.set(v[0], v[1], v[2]); cam.fov = v[6] ?? 60; cam.updateProjectionMatrix(); cam.lookAt(v[3], v[4], v[5]); cam.updateMatrixWorld(); const f = new Vector3(v[0], v[1] - 1, v[2]);
  if (o.lamp) { lamp.position.set(o.lamp[0], o.lamp[1], o.lamp[2]); lamp.intensity = o.k ?? 14; pipe.lights[0] = { x: o.lamp[0], y: o.lamp[1], z: o.lamp[2], r: 13, c: new Color(1, 0.55, 0.22), k: 0.5 }; } else { lamp.intensity = 0; pipe.lights.length = 0; }
  const run = o.flow ? 1 : 0, turn = run * WHEEL.speed * U.uTime.value; wheelWater.run.value = run; wheelWater.spin.value = run * WHEEL.speed; wheelWater.turn.value = turn % (Math.PI * 2); const rotor = world.scene.getObjectByName('water_wheel_rotor'); if (rotor) rotor.rotation.x = TURN * turn;
  world.water.flow.value = run; world.water.update(!!o.flow, 0); world.update(cam, f, 1, true); pipe.look.exposure = o.exp ?? world.exposure; gl.info.reset(); gl.info.autoReset = false; const t = performance.now(); pipe.render(world.scene, cam); gl.getContext().finish(); gl.info.autoReset = true;
  return { calls: gl.info.render.calls, tris: gl.info.render.triangles, ms: Math.round(performance.now() - t), exp: world.exposure.toFixed(2), programs: gl.info.programs?.length };
};
(window as unknown as Record<string, unknown>).READY = true;
