import { Euler, MathUtils, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { CINEMATICS } from '../data/cinematics.ts';
import { angDiff, clamp, damp, lerp, type Vec3 } from '../sim/math.ts';
import type { Physics } from '../sim/physics.ts';
import type { Sim } from '../sim/sim.ts';
import type { Actor } from '../sim/actor.ts';

export interface LookInput { /** Radians to turn this frame. */ dx: number; dy: number; /** True when the player touched the camera recently enough to leave it alone. */ busy: boolean; zoom: number; /** Turned with a thumb rather than a mouse. */ pad?: boolean }
interface Pose { p: Vector3; q: Quaternion; fov: number }
const eyeDir = (yaw: number, pitch: number, o: Vector3): Vector3 => o.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
const dist0 = (human: boolean, sim: Sim): number => (human ? 2.9 : sim.comp.def.cam.dist);
const smooth = (t: number): number => t * t * (3 - 2 * t);

/**
 * Third-person camera with three personalities: over the right shoulder for people, with the middle of the screen left free
 * to aim at things; low and wide for animals; loose and high for the raven. Always third person; walls pull it in instead of letting it leave the level.
 */
export class CameraRig {
  readonly cam: PerspectiveCamera; yaw = Math.PI; pitch = -0.08; shakeScale = 1; fov = 62; invertY = false; autoFollow = true; /** 1 looks over the right shoulder, -1 over the left. */ hand = 1;
  /** Where the line of sight through the middle of the screen starts, while a person is being played. */ eye: Vec3 | null = null; private readonly eyeAt: Vec3 = { x: 0, y: 0, z: 0 }; private aimK = 0; private tuck = 1; private readonly eyeTry: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly phys: Physics; private boom = 3; private readonly focus = new Vector3(); private shoulder = 0.42; private blend = 1; private blendT = 0.55; private readonly from: Pose = { p: new Vector3(), q: new Quaternion(), fov: 62 }; private who = 0; private hug = 0; private swing = 0; private hugged: Actor | null = null; private idle = 0; private fovNow = 62; private t = 0; private fresh = true; private zoom = 1; private wasCine = ''; private talk = 0; private heightK = 1; private sideK = 1; private nudge = 0;
  private readonly a = new Vector3(); private readonly b = new Vector3(); private readonly d = new Vector3(); private readonly q = new Quaternion(); private readonly e = new Euler(0, 0, 0, 'YXZ'); private readonly look = new PerspectiveCamera();
  /** Camera just jumped, so adaptation and trails should not smear. */
  cut = true; letterbox = 0;
  /** Overrides everything with a framed view, for the title screen. */
  fixed: ((t: number, p: Vector3, at: Vector3) => number) | null = null;
  constructor(phys: Physics, aspect: number) { this.phys = phys; this.cam = new PerspectiveCamera(62, aspect, 0.12, 620); }
  reset(yaw: number): void { this.yaw = yaw; this.pitch = -0.08; this.fresh = true; this.blend = 1; this.who = 0; this.cut = true; }
  /** Interpolated feet position of an actor. */
  static at(a: Actor, k: number, o: Vector3): Vector3 { const far = Math.abs(a.p.x - a.prev.x) + Math.abs(a.p.z - a.prev.z) > 2.5; return far ? o.set(a.p.x, a.p.y, a.p.z) : o.set(lerp(a.prev.x, a.p.x, k), lerp(a.prev.y, a.p.y, k), lerp(a.prev.z, a.p.z, k)); }

  update(sim: Sim, k: number, dt: number, look: LookInput, shake: number): void {
    this.t += dt; const cam = this.cam, act = sim.actor, human = act === sim.hero; this.cut = false; this.eye = null;
    if (this.fixed) { const fv = this.fixed(this.t, this.a, this.b); this.look.position.copy(this.a); this.look.lookAt(this.b); this.apply(this.a, this.look.quaternion, fv, 0); this.fresh = true; this.who = 0; this.wasCine = ''; this.blend = 1; return; }
    const cine = sim.cine && CINEMATICS[sim.cine.id] ? sim.cine : null; this.letterbox = damp(this.letterbox, cine || sim.dialogue ? 1 : 0, 6, dt);
    if (cine) { this.scene(cine.id, cine.t + k / 60, dt, shake); return; }
    if (this.wasCine) { this.wasCine = ''; this.start(1.1); }
    // ---- steering
    const aiming = human && sim.hero.aiming; this.aimK = damp(this.aimK, aiming ? 1 : 0, aiming ? 13 : 8, dt);
    if (!sim.dialogue) {
      // a steadier hand while aiming, and with a thumb a little more so when somebody is under the crosshair
      const calm = (1 - this.aimK * 0.42) * (look.pad && sim.aim?.foe ? 0.6 : 1);
      this.yaw += look.dx * calm; this.pitch = clamp(this.pitch + look.dy * calm, human ? -1.15 : act === sim.comp && sim.comp.flying ? -1.2 : -0.95, human ? 0.85 : 1.05); this.zoom = clamp(this.zoom + look.zoom, 0.75, 1.45);
      this.idle = look.busy ? 0 : this.idle + dt; const lock = sim.foeById(sim.lockId);
      if (lock) { const sx = Math.cos(this.yaw) * this.sideK, sz = -Math.sin(this.yaw) * this.sideK, y = Math.atan2(lock.p.x - act.p.x + sx, lock.p.z - act.p.z + sz), f = Math.hypot(lock.p.x - act.p.x, lock.p.z - act.p.z), want = -0.1 + clamp(Math.atan2(lock.p.y + lock.height * 0.55 - act.p.y - 1.2, f), -0.5, 0.42) * 0.55; this.yaw += angDiff(y, this.yaw) * (1 - Math.exp(-dt * (look.busy ? 2.5 : 6))); this.pitch = damp(this.pitch, want, look.busy ? 1.5 : 4, dt); }
      else if (this.autoFollow && !aiming && this.idle > 1.1 && act.speed > 1.2 && act.mode !== 'climb') { const y = Math.atan2(act.vel.x, act.vel.z), o = angDiff(y, this.yaw); if (Math.abs(o) < 2.5) this.yaw += clamp(o, -1, 1) * dt * 0.9 * Math.min(1, this.idle - 1.1); this.pitch = damp(this.pitch, human ? -0.1 : -0.16, 0.7, dt); }
    }
    // ---- switching bodies: glide across when close, cut when far
    if (this.who !== act.uid) { if (this.who) { const d = cam.position.distanceTo(CameraRig.at(act, k, this.a)); if (d < 26 && this.phys.sees(cam.position, { x: act.p.x, y: act.p.y + act.height * 0.9, z: act.p.z })) this.start(0.5); else { this.fresh = true; this.cut = true; this.blend = 1; } this.yaw = angDiff(act.yaw, this.yaw) > 2.2 || angDiff(act.yaw, this.yaw) < -2.2 || d > 6 ? act.yaw : this.yaw; this.pitch = human ? -0.1 : -0.18; this.idle = 0; if (!sim.lockId) this.yaw += this.open(act, dist0(human, sim)); } this.who = act.uid; }
    // ---- pivot and boom by personality
    const boss = !!sim.warden && !sim.warden.asleep && sim.warden.alive, fight = sim.combatT > 0, fly = !human && sim.comp.flying; let h: number, dist: number, side: number, fov = this.fov;
    if (human) { h = act.crouch ? 1.14 : 1.6; dist = boss ? 4.7 : fight ? 3.5 : 2.9; side = boss ? 0.62 : fight ? 0.72 : 0.68; if (aiming) { h += 0.04; dist = boss ? 3 : 1.95; side = sim.hero.def.guard.kind === 'shield' ? 0.92 : 0.6; /* clear of the hammer */ fov -= 12 + (sim.hero.action?.drawn ?? 0) * 6; } side *= this.hand; }
    else { const c = sim.comp.def.cam; h = c.height + (fly ? 0.25 : 0); dist = (fly ? c.dist + 0.5 + sim.comp.speed * 0.07 : c.dist) + (boss ? 1.6 : fight ? 0.6 : 0); side = 0; fov += c.fov - 62; }
    const ride = act.prowl?.ride, on = ride?.foe, lockOn = !!sim.lockId; if (on && ride.kind !== 'back' && ride.kind !== 'crawl') { dist = on.kind === 'warden' ? 4 : ride.kind === 'arm' ? 3.1 : ride.kind === 'harry' ? 3.3 : 2.9; h += on.kind === 'warden' ? 0.45 : ride.kind === 'harry' ? 0.6 : 0.2; } else if (on) { const all = ride.kind === 'crawl'; side *= 0.4; dist = on.kind === 'warden' ? (human ? 4.2 : all ? 4.3 : 4.9) : human ? 3.2 : all ? 2.9 : 3.6; h += on.kind === 'warden' ? 0.5 : all ? 0.2 : 0.35; } // far enough out to see whose back that is
    if (act.mode === 'downed') { h = 0.7; dist = 3.4; }
    fov += clamp(act.speed - (human ? 4.8 : 6), 0, 4) * 1.5; this.heightK = damp(this.heightK, h, 7, dt); this.sideK = damp(this.sideK, side, aiming ? 9 : 5, dt);
    const feet = CameraRig.at(act, k, this.a), f = this.focus; this.hug = damp(this.hug, on && ride.on && ride.kind === 'crawl' ? 1 : 0, 6, dt); if (on) this.hugged = on; if (on && ride.on && (ride.kind === 'crawl' || ride.kind === 'harry') && !lockOn && !look.busy) { const y = Math.atan2(on.p.x - act.p.x, on.p.z - act.p.z); this.swing = damp(this.swing, clamp(angDiff(y, this.yaw) * 1.1, -1, 1) * 0.85, 4, dt); } else this.swing = damp(this.swing, 0, 5, dt); this.yaw += this.swing * dt; /* and comes round a little with him */ if (this.hug > 0.01 && this.hugged) { const w = this.hug * 0.75, m = CameraRig.at(this.hugged, k, this.d); feet.x = lerp(feet.x, m.x, w); feet.z = lerp(feet.z, m.z, w); feet.y = lerp(feet.y, m.y + (this.hugged.kind === 'warden' ? 0.6 : 0.05), w); } else this.hugged = null; /* round and round somebody: the eye stays on the whole of it */ if (this.fresh || Math.hypot(feet.x - f.x, feet.z - f.z) > 5) { f.copy(feet); this.heightK = h; this.sideK = side; } else { f.x = damp(f.x, feet.x, 22, dt); f.z = damp(f.z, feet.z, 22, dt); f.y = damp(f.y, feet.y, act.mode === 'ground' ? 9 : 16, dt); }
    const talk = sim.dialogue && !sim.cine ? this.talker(sim) : null; this.talk = damp(this.talk, talk ? 1 : 0, 5, dt);
    eyeDir(this.yaw, this.pitch, this.d); // the pivot climbs from the body's middle, so a low ceiling holds it down instead of swallowing it
    const mid = act.height * 0.5, pv = this.b.set(f.x, f.y + mid, f.z); if (!this.phys.sees({ x: feet.x, y: feet.y + mid, z: feet.z }, pv)) { pv.x = feet.x; pv.z = feet.z; } if (this.heightK > mid) pv.y += this.phys.sweep(pv, 0, 1, 0, 0.2, this.heightK - mid); else pv.y = f.y + this.heightK;
    const hand = this.sideK < 0 ? -1 : 1, rx = -Math.cos(this.yaw) * hand, rz = Math.sin(this.yaw) * hand;
    if (this.sideK * hand > 0.01) { const m = this.phys.sweep(pv, rx, 0, rz, 0.2, this.sideK * hand); this.shoulder = damp(this.shoulder, m, 14, dt); if (m < this.shoulder) this.shoulder = m; pv.x += rx * this.shoulder; pv.z += rz * this.shoulder; }
    if (human && this.sideK * hand > 0.3) { // a wall on that side: look past the head instead when there is more room behind it
      const back = (s: number): number => { const v = this.eyeTry; v.x = pv.x - rx * this.shoulder * (1 - s); v.y = pv.y; v.z = pv.z - rz * this.shoulder * (1 - s); return this.phys.sweep(v, -this.d.x, -this.d.y, -this.d.z, 0.24, dist); }; const full = back(1); let t = 1;
      if (full < dist * 0.72) { let b = full + 0.35; for (const s of aiming ? [0.6] : [0.6, 0.25]) { const l = back(s); if (l > b) { b = l + 0.25; t = s; } } } this.tuck = this.fresh ? t : damp(this.tuck, t, t < this.tuck ? 6 : 2.2, dt); const o = this.shoulder * (1 - this.tuck); pv.x -= rx * o; pv.z -= rz * o;
    }
    const want = dist * lerp(this.zoom, Math.min(1, this.zoom), this.aimK), hit = this.phys.sweep(pv, -this.d.x, -this.d.y, -this.d.z, 0.24, want); this.boom = this.fresh ? hit : hit < this.boom ? damp(this.boom, hit, 30, dt) : damp(this.boom, hit, this.aimK > 0.05 ? 7 : 3.4, dt); if (aiming && this.boom > hit) this.boom = damp(this.boom, hit, 14, dt); if (this.boom > hit) this.boom = hit;
    // squeezed against a wall: drift toward whichever side has room, unless the player is steering the view
    if (hit < want * 0.5 && this.idle > 0.45 && !aiming && !sim.lockId && !sim.dialogue) { let side = 0, rise = 0, room = hit + 0.35; const free = (o: number, dp: number): number => { const y = this.yaw + o, q = this.pitch + dp, c = Math.cos(q); return this.phys.sweep(pv, -Math.sin(y) * c, -Math.sin(q), -Math.cos(y) * c, 0.24, want) - Math.abs(o) * 0.25 - Math.abs(dp) * 0.5; };
      for (const o of [0.45, -0.45, 1, -1]) { const l = free(o, 0); if (l > room) { room = l; side = Math.sign(o); } } if (!side && this.pitch > -0.85 && free(0, -0.5) > room) rise = 1; this.nudge = damp(this.nudge, side * 1.5, 5, dt); this.pitch -= rise * 0.8 * dt; } else this.nudge = damp(this.nudge, 0, 6, dt); this.yaw += this.nudge * dt;
    const back = this.boom >= 0.3 ? this.boom : Math.max(this.boom, this.phys.sweep(pv, -this.d.x, -this.d.y, -this.d.z, 0.08, 0.3)); // backed against a wall: never into it
    const p = this.a.copy(pv).addScaledVector(this.d, -back); this.e.set(this.pitch, this.yaw + Math.PI, 0); this.q.setFromEuler(this.e);
    if (this.talk > 0.01) { const T = talk ?? this.lastTalk; if (T) { this.look.position.copy(T.p); this.look.lookAt(T.at); const w = smooth(this.talk); p.lerp(T.p, w); this.q.slerp(this.look.quaternion, w); fov = lerp(fov, 44, w); if (talk) this.lastTalk = talk; } }
    this.fovNow = this.fresh ? fov : damp(this.fovNow, fov, aiming ? 10 : 5, dt); this.fresh = false;
    if (this.blend < 1) { this.blend = Math.min(1, this.blend + dt / this.blendT); const w = smooth(this.blend); p.lerpVectors(this.from.p, p, w); this.q.slerpQuaternions(this.from.q, this.q, w); }
    if (this.blend < 1 && this.talk < 0.01) { const v = this.d.subVectors(p, pv), l = v.length(); if (l > 0.4) { v.divideScalar(l); const free = this.phys.sweep(pv, v.x, v.y, v.z, 0.18, l); if (free < l) p.copy(pv).addScaledVector(v, free); } }
    this.apply(p, this.q, this.fovNow, shake); if (human && this.blend >= 1 && !sim.dialogue && this.talk < 0.05) { const e = this.eyeAt; e.x = p.x; e.y = p.y; e.z = p.z; this.eye = e; }
  }
  private lastTalk: { p: Vector3; at: Vector3 } | null = null; private talkKey = '';
  /** Two-shot over the adventurer's shoulder toward whoever they are speaking with. */
  private talker(sim: Sim): { p: Vector3; at: Vector3 } | null {
    const h = sim.hero.p; let n: Vec3 | null = null, bd = 4.2, low = 0; for (const v of sim.npcs()) { const d = Math.hypot(v.p.x - h.x, v.p.z - h.z); if (d < bd) { bd = d; n = v.p; low = v.anim === 'hurt' || v.anim === 'sit' ? 0.62 : 0; } } if (!n) return null; const key = `${n.x}|${sim.dialogue!.id}`; if (key === this.talkKey && this.lastTalk) return this.lastTalk; this.talkKey = key;
    const mx = (h.x + n.x) / 2, mz = (h.z + n.z) / 2, y = Math.atan2(n.x - h.x, n.z - h.z); let best: { p: Vector3; at: Vector3 } | null = null, bs = 0; for (const s of [0.62, -0.62, 1.1, -1.1]) { const a = y + Math.PI + s, o = { x: mx, y: Math.max(h.y, n.y) + 1.5 - low * 0.5, z: mz }, dx = Math.sin(a), dz = Math.cos(a), l = this.phys.sweep(o, dx, 0.05, dz, 0.25, 2.7); if (l > bs + 0.3) { bs = l; best = { p: new Vector3(o.x + dx * l, o.y + 0.08, o.z + dz * l), at: new Vector3(mx + (n.x - mx) * 0.55, n.y + 1.32 - low, mz + (n.z - mz) * 0.55) }; } } return best;
  }
  /** Smallest turn that gives the camera room behind an actor. */
  private open(a: Actor, want: number): number {
    const o = { x: a.p.x, y: a.p.y + a.height * 0.9, z: a.p.z }, c = Math.cos(this.pitch); let best = 0, bs = -1; for (const t of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3]) { const y = this.yaw + t, l = this.phys.sweep(o, -Math.sin(y) * c, -Math.sin(this.pitch), -Math.cos(y) * c, 0.24, want), s = Math.min(l, want * 0.8) - Math.abs(t) * 0.3; if (s > bs + 0.05) { bs = s; best = t; } } return best;
  }
  private start(time: number): void { this.blend = 0; this.blendT = time; this.from.p.copy(this.cam.position); this.from.q.copy(this.cam.quaternion); this.from.fov = this.cam.fov; }
  private scene(id: string, time: number, dt: number, shake: number): void {
    const c = CINEMATICS[id]; let t = time, i = 0; while (i + 1 < c.shots.length && t > c.shots[i].t) { t -= c.shots[i].t; i++; } const key = id + i; if (key !== this.wasCine) { this.cut = true; this.wasCine = key; } const s = c.shots[i], f = clamp(t / s.t, 0, 1), k = f * 0.55 + smooth(f) * 0.45;
    const p = this.a.set(lerp(s.a[0], s.b[0], k), lerp(s.a[1], s.b[1], k), lerp(s.a[2], s.b[2], k)); this.look.position.copy(p); this.look.lookAt(lerp(s.la[0], s.lb[0], k), lerp(s.la[1], s.lb[1], k), lerp(s.la[2], s.lb[2], k)); void dt;
    this.apply(p, this.look.quaternion, s.fov ?? 50, shake * 0.6);
  }
  private apply(p: Vector3, q: Quaternion, fov: number, shake: number): void {
    const c = this.cam, s = shake * shake * 0.05 * this.shakeScale + shake * 0.006 * this.shakeScale, t = this.t * 31; c.position.copy(p); c.quaternion.copy(q);
    if (s > 1e-4) { c.rotateX(Math.sin(t * 1.13) * s); c.rotateY(Math.sin(t * 0.91 + 2) * s); c.rotateZ(Math.sin(t * 1.37 + 5) * s * 0.7); c.position.y += Math.sin(t * 1.7) * s * 0.5; }
    // keep the framing on wide and narrow windows alike: hold horizontal field of view below 16:9
    const v = c.aspect < 16 / 9 ? MathUtils.radToDeg(2 * Math.atan((Math.tan(MathUtils.degToRad(fov) / 2) * 16) / 9 / c.aspect)) : fov, w = Math.min(96, v); if (Math.abs(c.fov - w) > 0.01) { c.fov = w; c.updateProjectionMatrix(); } c.updateMatrixWorld();
  }
}
