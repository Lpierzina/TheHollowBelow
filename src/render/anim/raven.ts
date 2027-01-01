import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Object3D } from 'three';
import type { ActorView, Animator } from './types';
import { BOUT, BOUTS, FIRST, PECK, PECKS } from '../../sim/bout.ts';
import { TAU, bump, clamp, damp, fract, mix, sat, smooth, wrapPi } from './quadruped';

/*
 * Raven animation: strut, hop, perch and flapping, gliding, diving flight, all on one continuous pose vector.
 *
 * Each wing folds inside its own plane: arm bones and every quill have an open and a closed angle, so feathers slide
 * over each other like a fan. The shoulder then lays the closed plane against the flank or beats it through the air.
 * The caller sets root position and heading only; `pitch` and `roll` of the view are applied here, to the body.
 *
 * Optional extras: `extra.alt` height above ground (feet reach early when landing), `extra.grip` 0..1 toes close
 * round a branch or arm, `extra.carry` something is held (in the feet when flying, in the bill on the ground).
 */

const C_ = {
  BX: 0, BY: 1, BZ: 2, PITCH: 3, ROLL: 4, YAW: 5, NP: 6, NY: 7, HP: 8, HY: 9, HR: 10, JAW: 11, LID: 12,
  TP: 13, TY: 14, TF: 15, TR: 16,
} as const;
const WING = 17, WS = 9; // per wing
const FOLD = 0, PRESS = 1, EL = 2, SW = 3, PR = 4, HAND = 5, HN = 6, FLX = 7, LIFT = 8;
const LEG = WING + WS * 2, LS = 10; // per leg: ground target x, y, z, tarsus pitch, toe pitch, free weight, three joint angles, curl
const LX = 0, LY = 1, LZ = 2, LM = 3, LP = 4, LT = 5, A1 = 6, A2 = 7, A3 = 8, CURL = 9;
const NCH = LEG + LS * 2;
const DEG = Math.PI / 180;

// open and closed angle of every arm bone and quill in the wing plane, from outwards (0) to backwards (90)
const ARM_OPEN = [18.4, -16.5, 13.4], ARM_SHUT = [112, -66, 82];
const PRI_OPEN = [78, 71, 63, 55, 47, 39, 31, 24, 17, 10], SEC_OPEN = [82, 83.5, 85, 86, 87, 88, 89, 90, 91, 92], TER_OPEN = [95, 99, 104];
const PRI_SHUT = [93, 93.4, 93.8, 94, 94.2, 94.3, 94.4, 94.5, 94.6, 94.7], SEC_SHUT = [84, 85, 86, 87, 88, 89.5, 91, 92.5, 94, 95.5], TER_SHUT = [97, 99, 101];
const REC_OPEN = [1.5, 6, 10.5, 15, 19.5, 24];
const TOE_A = [-26, 4, 34, 184];
const TOES = ['toe_in', 'toe_mid', 'toe_out', 'toe_back'];
const EYE_YAW = 66 * DEG;

const X = new Vector3(1, 0, 0);
const _a = new Vector3(), _v = new Vector3(), _d = new Vector3(), _n = new Vector3(), _p = new Vector3(), _e = new Vector3(), _e2 = new Vector3(), _t = new Vector3(), _c = new Vector3(), _c2 = new Vector3();
const _q = new Quaternion(), _q2 = new Quaternion(), _q3 = new Quaternion(), _qb = new Quaternion(), _qs = new Quaternion(), _qo = new Quaternion(), _qh = new Quaternion();
const _m = new Matrix4();

function euler(out: Quaternion, pitch: number, yaw: number, roll: number): Quaternion {
  const cx = Math.cos(-pitch / 2), sx = Math.sin(-pitch / 2), cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cz = Math.cos(roll / 2), sz = Math.sin(roll / 2);
  return out.set(sx * cy * cz + cx * sy * sz, cx * sy * cz - sx * cy * sz, cx * cy * sz - sx * sy * cz, cx * cy * cz + sx * sy * sz);
}
/** Orientation whose Y axis is `d` and whose Z axis leans towards `pole`. */
function basis(out: Quaternion, d: Vector3, pole: Vector3): Quaternion {
  _c.crossVectors(d, pole).normalize(); _c2.crossVectors(_c, d);
  return out.setFromRotationMatrix(_m.makeBasis(_c, d, _c2));
}
/** Turn in the wing plane, then lift the outer part out of it. */
function hinge(b: Object3D, yaw: number, up: number): void {
  const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cz = Math.cos(up / 2), sz = Math.sin(up / 2);
  b.quaternion.set(sy * sz, sy * cz, cy * sz, cy * cz);
}
/** Keyed curve t, v, t, v... with monotone cubic easing. */
function key(x: number, k: readonly number[]): number {
  const n = k.length;
  if (x <= k[0]) return k[1];
  if (x >= k[n - 2]) return k[n - 1];
  let i = 0;
  while (x > k[i + 2]) i += 2;
  const h = k[i + 2] - k[i], d = (k[i + 3] - k[i + 1]) / h, u = (x - k[i]) / h, u2 = u * u, u3 = u2 * u;
  let m0 = 0, m1 = 0;
  if (i > 0) { const e = (k[i + 1] - k[i - 1]) / (k[i] - k[i - 2]); m0 = e * d <= 0 ? 0 : (2 * e * d) / (e + d); }
  if (i + 4 < n) { const e = (k[i + 5] - k[i + 3]) / (k[i + 4] - k[i + 2]); m1 = e * d <= 0 ? 0 : (2 * e * d) / (e + d); }
  return k[i + 1] * (2 * u3 - 3 * u2 + 1) + k[i + 3] * (3 * u2 - 2 * u3) + h * (m0 * (u3 - 2 * u2 + u) + m1 * (u3 - u2));
}

const NAMES = ['body', 'neck1', 'neck2', 'head', 'jaw', 'eye_l', 'eye_r', 'lid_l', 'lid_r', 'tail',
  'thigh_l', 'shin_l', 'foot_l', 'thigh_r', 'shin_r', 'foot_r', 'wing_l', 'wing_elbow_l', 'wing_wrist_l', 'wing_tip_l', 'wing_r', 'wing_elbow_r', 'wing_wrist_r', 'wing_tip_r'] as const;
const B = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<(typeof NAMES)[number], number>;
const PARENT = [-1, 0, 1, 2, 3, 3, 3, 3, 3, 0, 0, 10, 11, 0, 13, 14, 0, 16, 17, 18, 0, 20, 21, 22];

interface Quill { b: Object3D; open: number; shut: number; host: number; ax: number; az: number; bend: number; n: number }
interface Wing { side: number; quills: Quill[] }
interface Leg {
  side: number; b1: number; b2: number; b3: number; l1: number; l2: number; l3: number; inv1: Quaternion; inv2: Quaternion; meta: Vector3;
  toes: Object3D[]; toes2: Object3D[]; axes: Vector3[]; hx: number; hy: number; hz: number;
  phase: number; swing: boolean; done: boolean; u: number; tsw: number; m0: number; wx: number; wz: number; wyaw: number; sx: number; sz: number; syaw: number; yaw: number;
}

export class Raven implements Animator {
  readonly root: Object3D;
  private readonly bones: Object3D[] = [];
  private readonly rp: Vector3[] = [];
  private readonly rl: Vector3[] = [];
  private readonly mq: Quaternion[] = [];
  private readonly mp: Vector3[] = [];
  private readonly wings: Wing[] = [];
  private readonly legs: Leg[] = [];
  private readonly rect: Object3D[][] = [[], []];
  private readonly shut = [new Quaternion(), new Quaternion()];

  private readonly C = new Float64Array(NCH);
  private readonly out = new Float64Array(NCH);
  private readonly prev = new Float64Array(NCH);
  private readonly off = new Float64Array(NCH);
  private readonly vel = new Float64Array(NCH);
  private blendT = 1; private blendD = 0.2; private kMode = ''; private kAction = ''; private kPhase = 0; private kicks = 0; private started = false;

  private seed = 4111;
  private time = 0; private actT = 0; private actions = 0;
  private lvx = 0; private lvz = 0; private acc = 0; private turn = 0; private speed = 0; private rollRate = 0; private lastRoll = 0;
  private phase = 0; private hop = 0; private px = 0; private pz = 0;
  private flap = 0; private power = 0; private gliding = false; private glideT = 1.5;
  private readonly look = new Float64Array(6); private glanceT = 0.8; private readonly glance = new Float64Array(3);
  private blinkT = 2; private blink = 0; private shuffleT = 3; private shuffle = 0; private flickT = 2; private flick = 0; private calmT = 0; private preenT = 0; private preenSide = 1;
  private bodyY = 0; private bodyV = 0; private pitchS = 0; private pitchV = 0; private rollS = 0; private rollV = 0; private lastHurt = 99; private airV = 0; private wasFly = false;
  private readonly tail = new Float64Array(6);

  constructor(root: Object3D) {
    this.root = root;
    const need = (n: string): Object3D => { const b = root.getObjectByName(n); if (!b) throw new Error(`raven rig is missing bone ${n}`); return b; };
    for (const n of NAMES) {
      const b = need(n), p = new Vector3();
      for (let o: Object3D | null = b; o && o !== root && o.name !== 'root'; o = o.parent) p.add(o.position);
      this.bones.push(b); this.rp.push(p); this.rl.push(b.position.clone()); this.mq.push(new Quaternion()); this.mp.push(p.clone());
    }
    for (const [i, s] of ['l', 'r'].entries()) {
      const side = i ? -1 : 1, quills: Quill[] = [];
      const add = (name: string, open: number, shut: number, host: number, bend: number, n: number) =>
        quills.push({ b: need(`${name}_${s}`), open: open * DEG, shut: shut * DEG, host, ax: Math.sin(open * DEG), az: Math.cos(open * DEG), bend, n });
      for (let k = 0; k < 10; k++) add(`pri${k}`, PRI_OPEN[k], PRI_SHUT[k], 2, 0.35 + 0.075 * k, k);
      for (let k = 0; k < 10; k++) add(`sec${k}`, SEC_OPEN[k], SEC_SHUT[k], 1, 0.30, k + 11);
      for (let k = 0; k < 3; k++) add(`ter${k}`, TER_OPEN[k], TER_SHUT[k], 0, 0.15, k + 22);
      for (let k = 0; k < 3; k++) add(`hum${k}`, 100, 98, 0, 0.1, k + 26);
      this.wings.push({ side, quills });
      for (let k = 0; k < 6; k++) this.rect[i].push(need(`rect${k}_${s}`));

      const b1 = B[`thigh_${s}` as 'thigh_l'], b2 = B[`shin_${s}` as 'shin_l'], b3 = B[`foot_${s}` as 'foot_l'];
      const A = this.rp[b1], E = this.rp[b2], T = this.rp[b3], toes = TOES.map((n) => need(`${n}_${s}`));
      const F = new Vector3(0.034 * side, 0.0125, 0.004); // ball of the foot
      const pole = E.clone().sub(A.clone().lerp(T, 0.5)).normalize(), nrm = new Vector3().crossVectors(T.clone().sub(A), pole).normalize();
      const d1 = E.clone().sub(A).normalize(), d2 = T.clone().sub(E).normalize();
      this.legs.push({
        side, b1, b2, b3, l1: A.distanceTo(E), l2: E.distanceTo(T), l3: T.distanceTo(F), meta: F.clone().sub(T),
        inv1: basis(new Quaternion(), d1, new Vector3().crossVectors(nrm, d1)).invert(), inv2: basis(new Quaternion(), d2, new Vector3().crossVectors(nrm, d2)).invert(),
        toes, toes2: TOES.map((n) => need(`${n}2_${s}`)), axes: TOE_A.map((a) => new Vector3(Math.cos(a * DEG), 0, -Math.sin(a * DEG) * side)),
        hx: 0.032 * side, hy: F.y, hz: 0.012, phase: 0, swing: false, done: true, u: 0, tsw: 0.2, m0: 0, wx: 0, wz: 0, wyaw: 0, sx: 0, sz: 0, syaw: 0, yaw: 0,
      });
    }
    // closed wing plane: outer edge hangs down the flank, trailing end converges over the tail
    euler(this.shut[0], -0.03, 0.13, 0).multiply(_q.setFromAxisAngle(_v.set(0, 0, 1), -1.30));
    this.shut[1].set(this.shut[0].x, -this.shut[0].y, -this.shut[0].z, this.shut[0].w);
  }

  private rnd(a: number, b: number): number { this.seed = (this.seed * 16807) % 2147483647; return a + (b - a) * (this.seed / 2147483647); }

  /** Add to a wing channel on both sides; `anti` adds with opposite sign on the right. */
  private wing(ch: number, v: number, anti = 0): void { this.C[WING + ch] += v + anti; this.C[WING + WS + ch] += v - anti; }
  private setWing(ch: number, v: number, w = 1): void { const C = this.C; C[WING + ch] = mix(C[WING + ch], v, w); C[WING + WS + ch] = mix(C[WING + WS + ch], v, w); }
  private setLeg(ch: number, v: number, w = 1): void { const C = this.C; C[LEG + ch] = mix(C[LEG + ch], v, w); C[LEG + LS + ch] = mix(C[LEG + LS + ch], v, w); }
  private free(w: number, a1: number, a2: number, a3: number, curl: number): void { this.setLeg(LT, 1, w); this.setLeg(A1, a1, w); this.setLeg(A2, a2, w); this.setLeg(A3, a3, w); this.setLeg(CURL, curl, w); }
  /** One leg on its own: k = 0 drawn up under the belly with a loose fist, 1 shot out in front with the claws spread; grip closes them. */
  private kick(i: number, w: number, k: number, grip: number): void {
    const C = this.C, o = LEG + i * LS;
    C[o + LT] = mix(C[o + LT], 1, w); C[o + A1] = mix(C[o + A1], mix(-0.62, -0.45, k), w); C[o + A2] = mix(C[o + A2], mix(0.92, -0.55, k), w); C[o + A3] = mix(C[o + A3], mix(-0.35, -0.95, k), w); C[o + CURL] = mix(C[o + CURL], mix(0.75, -0.25, k) + grip, w);
  }

  // ---------------------------------------------------------------- update

  update(dt: number, v: ActorView): void {
    dt = clamp(dt, 0, 0.1);
    const C = this.C, out = this.out;
    this.time += dt;
    C.fill(0);
    const cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), k = damp(14, dt), pz = this.lvz;
    this.lvx += (v.vx * cy - v.vz * sy - this.lvx) * k; this.lvz += (v.vx * sy + v.vz * cy - this.lvz) * k;
    if (dt > 0) { this.acc += (clamp((this.lvz - pz) / dt, -20, 20) - this.acc) * damp(8, dt); this.rollRate += (clamp((v.roll - this.lastRoll) / dt, -8, 8) - this.rollRate) * damp(12, dt); }
    this.lastRoll = v.roll;
    this.turn += (clamp(v.turnRate, -7, 7) - this.turn) * damp(9, dt);
    this.speed = Math.hypot(this.lvx, this.lvz);
    const down = v.mode === 'downed' || v.mode === 'dead', fly = v.mode === 'fly' || v.mode === 'air';
    if (!this.started) this.plant(v);
    if (fly && !this.wasFly) { this.flap = v.action === 'takeoff' ? 0.86 : 0.7; this.power = 1; this.gliding = false; this.glideT = 1.4; } // first beat starts with the wings going up
    if (!fly && this.wasFly) { this.plant(v); this.bodyV += clamp(this.airV, -6, 0) * 0.13 - 0.10; }
    if (fly) this.airV = v.vy;
    this.wasFly = fly;
    const again = v.action !== '' && v.action === this.kAction && v.phase < this.kPhase - 0.25; this.kPhase = v.phase; // the same move straight after itself is a new move
    if (v.action !== this.kAction) { this.actT = 0; this.actions++; } else this.actT += dt;
    if (v.action === 'talons' && (again || this.kAction !== 'talons')) this.kicks++; // the other foot leads next time

    if (fly) this.flight(dt, v);
    else this.ground(dt, v, down);
    this.life(dt, v, down, fly);
    if (down && v.action !== 'revive') this.lie(1);
    if (v.action) this.act(v, fly, down);

    if (!this.started) { out.set(C); this.prev.set(C); this.kMode = v.mode; this.kAction = v.action; this.started = true; }
    const calmSwap = (v.mode === 'perch' && this.kMode === 'ground') || (v.mode === 'ground' && this.kMode === 'perch');
    if ((v.mode !== this.kMode && !calmSwap) || v.action !== this.kAction || again) {
      for (let i = 0; i < NCH; i++) { this.off[i] = out[i] - C[i]; this.vel[i] = dt > 1e-4 ? clamp((out[i] - this.prev[i]) / dt, -14, 14) * 0.6 : 0; }
      const m0 = this.kMode, was = this.kAction, f0 = m0 === 'fly' || m0 === 'air';
      this.blendT = 0;
      this.blendD = v.action === 'hit' ? 0.08 : v.action === 'preen' || was === 'preen' ? 0.45 : fly !== f0 ? (fly ? 0.16 : 0.24) : down ? 0.35 : v.action === '' ? 0.26 : 0.12;
    }
    this.kMode = v.mode; this.kAction = v.action;
    this.prev.set(out);
    if (this.blendT < this.blendD) {
      this.blendT = Math.min(this.blendT + dt, this.blendD);
      const T = this.blendD, u = this.blendT / T, h0 = 1 - u * u * (3 - 2 * u), h1 = T * u * (1 - u) * (1 - u);
      for (let i = 0; i < NCH; i++) out[i] = C[i] + this.off[i] * h0 + this.vel[i] * h1;
    } else out.set(C);
    this.solve(dt, fly);
    this.px = v.x; this.pz = v.z;
  }

  // ---------------------------------------------------------------- flight

  private flight(dt: number, v: ActorView): void {
    const C = this.C, sp = this.speed, t = this.time;
    const hov = 1 - smooth(1.2, 5.5, sp), rise = smooth(0.3, 3.0, v.vy), sink = smooth(0.8, 3.2, -v.vy), fast = smooth(8.5, 12.5, sp);
    const push = smooth(1.5, 8, this.acc), brake = smooth(2, 9, -this.acc) * (1 - hov * 0.5), stoop = smooth(3.5, 7.5, -v.vy) * smooth(3, 7, sp);
    const alt = v.extra.alt, flare = Math.max(smooth(0.5, 1.8, -v.vy) * smooth(0.45, 0.95, hov), alt === undefined ? 0 : (1 - smooth(0.15, 0.8, alt)) * smooth(0, 0.8, -v.vy));
    // beat when lift or thrust is needed, otherwise flap a while, then glide a while
    this.glideT -= dt;
    if (this.glideT < 0) { this.gliding = !this.gliding; this.glideT = this.gliding ? this.rnd(0.9, 1.9) : this.rnd(1.1, 2.3); }
    let need = Math.max(hov * (1 - 0.25 * sink), rise * 0.9, push * 0.85, (this.gliding ? 0 : 0.40) * (1 - sink), fast * 0.52 * (1 - sink));
    need = Math.max(need * (1 - stoop), brake * 0.6, flare * 0.8);
    if (this.power < 0.03 && need > 0.12) this.flap = 0.52; // out of a glide the wings rise first
    this.power += (need - this.power) * damp(need > this.power ? 8 : 4, dt);
    const P = this.power, hard = Math.max(hov, rise, push);
    this.flap = fract(this.flap + mix(3.25, 5.0, hard) * dt * sat(P * 10));
    // downstroke is a little slower than the recovery stroke
    const f = this.flap, w = f < 0.55 ? (f / 0.55) * 0.5 : 0.5 + ((f - 0.55) / 0.45) * 0.5;
    const c = Math.cos(TAU * w), s = Math.sin(TAU * w), dn = s > 0 ? s * s : 0, up = s < 0 ? s * s : 0;
    const A = mix(0.34, 0.92, P) * sat(P * 3.2), drift = Math.sin(t * 1.7) * 0.5 + Math.sin(t * 2.9 + 1) * 0.5, still = 1 - sat(P * 3);

    C[C_.PITCH] = 0.05 + 0.60 * hov + v.pitch * mix(0.92, 0.30, hov) + 0.42 * brake + 0.16 * flare - 0.10 * push - 0.045 * A * c + 0.02 * drift * still;
    C[C_.ROLL] = v.roll + 0.03 * Math.sin(t * 1.13 + 2) * still;
    C[C_.BY] = 0.012 - 0.017 * A * Math.sin(TAU * (w - 0.04));
    C[C_.BZ] = 0.006 * A * c;
    C[C_.NP] = -0.04 + 0.12 * hov; C[C_.HP] = v.pitch * 0.45 - 0.05 - 0.10 * hov; C[C_.HR] = v.roll * 0.22; C[C_.HY] = clamp(this.turn * 0.10, -0.3, 0.3); C[C_.NY] = C[C_.HY] * 0.6;
    C[C_.TF] = 0.24 + 0.75 * hov + 0.8 * Math.max(brake, flare) + 0.55 * Math.min(Math.abs(v.roll), 1) - 0.12 * stoop;
    C[C_.TP] = -0.10 * hov - 0.28 * Math.max(brake, flare) + 0.10 * A * Math.sin(TAU * (w - 0.12)) + 0.03 * drift * still;
    C[C_.TY] = -clamp(this.turn * 0.12, -0.3, 0.3); C[C_.TR] = -v.roll * 0.35 + 0.08 * drift * still;

    const trim = clamp(this.rollRate * 0.05, -0.18, 0.18); // the rising wing bites harder while rolling
    for (let i = 0; i < 2; i++) {
      const o = WING + i * WS, q = i ? -1 : 1, bank = clamp(v.roll * q, -1, 1);
      C[o + FOLD] = 0.05 + 0.15 * fast + 0.06 * sink * (1 - hov) + 0.62 * stoop + A * 0.30 * up + 0.05 * Math.max(0, -bank);
      C[o + HAND] = A * 0.66 * up + 0.06 * fast + 0.05 * still * Math.max(0, -bank);
      C[o + PRESS] = 0.22 * stoop;
      C[o + EL] = 0.10 + 0.10 * hov + 0.10 * Math.max(brake, flare) + A * (c > 0 ? 1.08 * c + 0.10 : 0.74 * c + 0.10) - 0.16 * stoop + (0.03 * drift * still + trim) * 1 + 0.012 * Math.sin(t * 5.3 + i * 2) * still;
      C[o + SW] = 0.06 - 0.26 * fast + A * 0.30 * -c * (0.7 + 0.7 * hov) + 0.32 * Math.max(brake, flare) - 0.25 * stoop;
      C[o + PR] = A * (0.26 * dn - 0.52 * up) - 0.18 * Math.max(brake, flare) - 0.06 * still + trim * -0.6 + 0.02 * Math.sin(t * 7.1 + i * 3) * still;
      C[o + HN] = 0.05 + 0.10 * still + A * (0.20 * dn - 0.72 * up);
      C[o + FLX] = 0.05 + 0.16 * still * (1 - stoop) + A * (0.42 * dn - 0.20 * up);
      C[o + LIFT] = 0;
    }
    // undercarriage: tucked at speed, dangling when slow, thrown forward to land
    const low = smooth(0.35, 0.95, hov) * (1 - flare), carry = sat(v.extra.carry ?? 0), hang = Math.max(low, carry * 0.8), sw = Math.sin(TAU * (w + 0.1)) * 0.06 * A;
    for (let i = 0; i < 2; i++) {
      const o = LEG + i * LS, L = this.legs[i], lag = i ? 0.05 : -0.05;
      C[o + LX] = L.hx; C[o + LY] = L.hy; C[o + LZ] = L.hz; C[o + LT] = 1;
      C[o + A1] = mix(mix(-0.55, -0.02, hang), -0.72, flare) + sw + lag; C[o + A2] = mix(mix(0.98, 0.10, hang), -0.30, flare) + sw + lag; C[o + A3] = mix(mix(-1.02, 0.42, hang), -0.55, flare) + sw * 1.5 - lag;
      C[o + CURL] = mix(mix(1.05, 0.62, hang), -0.18, flare) + 0.4 * carry * (1 - flare);
      L.yaw *= 1 - damp(10, dt); L.swing = false; L.done = true;
    }
  }

  // ---------------------------------------------------------------- strutting and hopping

  private slope(v: ActorView, x: number, z: number): number {
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw), nx = v.nx * c - v.nz * s, nz = v.nx * s + v.nz * c;
    return clamp(-(nx * x + nz * z) / Math.max(v.ny, 0.35), -0.2, 0.2);
  }

  private plant(v: ActorView): void {
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
    for (const L of this.legs) { L.wx = v.x + L.hx * c + L.hz * s; L.wz = v.z - L.hx * s + L.hz * c; L.wyaw = v.yaw; L.swing = false; L.done = true; L.u = 0; }
    this.px = v.x; this.pz = v.z;
  }

  private ground(dt: number, v: ActorView, down: boolean): void {
    const C = this.C, sp = this.speed, ve = Math.max(sp, Math.abs(this.turn) * 0.05);
    if (Math.hypot(v.x - this.px - v.vx * dt, v.z - this.pz - v.vz * dt) > 0.8) this.plant(v);
    const wantHop = sp > 1.45 || (this.hop > 0.5 && sp > 1.2) ? 1 : 0;
    this.hop += (wantHop - this.hop) * damp(9, dt);
    const hop = this.hop, moving = ve > 0.05 && !down, amt = sat((ve - 0.03) / 0.35);
    const duty = mix(0.62, 0.40, hop), stride = 0.15 + ve * mix(0.19, 0.155, hop), c = Math.cos(v.yaw), s = Math.sin(v.yaw);
    let restless = false;
    for (const L of this.legs) {
      const ax = L.wx - v.x, az = L.wz - v.z;
      if (L.swing || Math.hypot(ax * c - az * s - L.hx, ax * s + az * c - L.hz) > 0.016 || Math.abs(wrapPi(L.wyaw - v.yaw)) > 0.35) restless = true;
    }
    let f = moving ? ve / stride : 0;
    if (restless) f = Math.max(f, 2.0);
    this.phase = fract(this.phase + f * dt);
    const T = f > 0 ? 1 / f : 1, ph = this.phase, ahead = duty * T * 0.5;
    for (let i = 0; i < 2; i++) {
      const L = this.legs[i], o = LEG + i * LS;
      L.phase = fract(ph - (i ? mix(0.5, 0.07, hop) : 0));
      const st = L.phase < duty;
      if (st && !L.swing) L.done = false;
      const fvx = this.lvx + this.turn * L.hz, fvz = this.lvz - this.turn * L.hx, ax = L.wx - v.x, az = L.wz - v.z;
      let mx = ax * c - az * s, mz = ax * s + az * c, h = 0, m = 0, p = 0, curl = 0;
      const dev = Math.hypot(mx - L.hx, mz - L.hz);
      const late = dev > ahead * sp + 0.085; // left behind: hurry, but land in step again
      if (!L.swing && !down && ((!st && !L.done) || late)) {
        if (moving || dev > 0.012 || Math.abs(wrapPi(L.wyaw - v.yaw)) > 0.25) { L.swing = true; L.u = 0; L.sx = L.wx; L.sz = L.wz; L.syaw = L.wyaw; L.tsw = clamp((late ? 1 - L.phase : 1 - duty) * T, 0.08, 0.26); }
        else L.done = true;
      }
      if (L.swing) {
        L.u += dt / L.tsw;
        const u = Math.min(L.u, 1), left = (1 - u) * L.tsw, ang = v.yaw + this.turn * left, ca = Math.cos(ang), sa = Math.sin(ang);
        const tx = L.hx * (1 - 0.25 * amt * (1 - hop)) + clamp(fvx * ahead, -0.10, 0.10), tz = L.hz + clamp(fvz * ahead, -0.11, 0.115);
        const e = u * u * (3 - 2 * u);
        const wx = mix(L.sx, v.x + v.vx * left + tx * ca + tz * sa, e), wz = mix(L.sz, v.z + v.vz * left - tx * sa + tz * ca, e), bx = wx - v.x, bz = wz - v.z;
        mx = bx * c - bz * s; mz = bx * s + bz * c;
        h = mix(0.030, 0.050, amt) * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.85)), 1.2);
        m = 0.85 * (0.4 + 0.6 * amt) * bump(u, 0.35) - 0.25 * amt * smooth(0.6, 0.9, u) * (1 - smooth(0.92, 1, u)) + L.m0 * (1 - smooth(0, 0.35, u));
        p = 0.95 * amt * bump(u, 0.28) - 0.22 * amt * smooth(0.55, 0.85, u) * (1 - smooth(0.9, 1, u)); curl = 0.75 * bump(u, 0.42);
        L.wyaw = L.syaw + wrapPi(ang - L.syaw) * e;
        if (L.u >= 0.999) { L.swing = false; L.done = true; L.wx = wx; L.wz = wz; L.wyaw = ang; h = m = p = curl = 0; }
      } else m = L.m0 = 0.42 * amt * smooth(0.5, 1, sat(L.phase / duty)) * (moving ? 1 : 0);
      L.yaw = wrapPi(L.wyaw - v.yaw);
      C[o + LX] = mx; C[o + LY] = L.hy + this.slope(v, mx, mz) + h; C[o + LZ] = mz; C[o + LM] = m; C[o + LP] = p; C[o + CURL] = curl + sat(v.extra.grip ?? 0) * 0.62 * (1 - bump(sat(L.u), 0.4) * (L.swing ? 1 : 0));
    }
    const wk = amt * (1 - hop) * (moving ? 1 : 0), hp = hop * amt, two = 2 * TAU * ph;
    // posture: upright and proud when alert, level and quick when moving
    C[C_.PITCH] = mix(0.46, 0.72, v.alert) - 0.07 * wk - 0.20 * hp + clamp(-this.slope(v, 0, -0.1) * 5, -0.4, 0.4) * 0.6;
    C[C_.NP] = 0.24 + 0.16 * v.alert - 0.20 * hp; C[C_.HP] = -0.07; C[C_.TP] = 0.06 + 0.16 * v.alert; C[C_.TF] = 0.10;
    C[C_.BY] = -0.004 + 0.004 * v.alert;
    this.setWing(FOLD, 1); this.setWing(PRESS, 1);
    // strut: roll over the standing foot, head held still against the ground then thrust forward
    C[C_.ROLL] += 0.105 * wk * Math.cos(TAU * (ph - 0.30)); C[C_.BX] += 0.010 * wk * Math.cos(TAU * (ph - 0.32)); C[C_.YAW] += 0.09 * wk * Math.sin(TAU * (ph - 0.30));
    C[C_.BY] += wk * (0.0045 * Math.cos(two - 1.9) - 0.006);
    const b = fract(ph * 2 + 0.15), saw = b < 0.68 ? 1 - 2 * smooth(0, 1, b / 0.68) * 0.5 - (b / 0.68) * 1.0 : -1 + 2 * smooth(0.68, 1, b);
    C[C_.NP] += wk * 0.20 * saw; C[C_.HP] -= wk * 0.05 * saw; C[C_.TY] += wk * 0.05 * Math.sin(TAU * ph);
    // bounding hop: both feet leave together, wings flick open for balance
    const air = Math.sin(Math.PI * sat((ph - duty * 0.9) / (1 - duty * 0.9))), load = Math.sin(Math.PI * sat(ph / (duty * 0.95)));
    C[C_.BY] += hp * (0.044 * air - 0.030 * load + 0.004); C[C_.PITCH] += hp * (0.16 * Math.cos(TAU * (ph - duty - 0.02)));
    C[C_.TP] += hp * (0.12 + 0.18 * Math.cos(TAU * (ph - 0.1))); C[C_.NP] -= hp * 0.10 * Math.cos(TAU * (ph - duty)); C[C_.YAW] += hp * 0.10;
    const open = hp * smooth(1.6, 3.0, sp) * (0.10 + 0.24 * bump(fract(ph - duty * 0.6 + 1), 0.4));
    this.wing(FOLD, -open * 0.75); this.wing(PRESS, -open * 1.1); this.wing(EL, open * 0.8);
    C[C_.ROLL] += clamp(-this.turn * sp * 0.05, -0.22, 0.22); C[C_.PITCH] += clamp(this.acc * 0.016, -0.14, 0.14);
    C[C_.NY] += clamp(this.turn * 0.10, -0.4, 0.4); C[C_.HY] += clamp(this.turn * 0.16, -0.6, 0.6); C[C_.TY] -= clamp(this.turn * 0.05, -0.2, 0.2);
  }

  // ---------------------------------------------------------------- small living movements

  private life(dt: number, v: ActorView, down: boolean, fly: boolean): void {
    const C = this.C, t = this.time, G = this.glance, K = this.look;
    const calm = fly ? 0 : 1 - sat(this.speed / 0.5), busy = v.action !== '' && v.action !== 'perch' && v.action !== 'land';
    const br = Math.sin(t * TAU * 0.62);
    if (!fly && !down) { C[C_.BY] += 0.0016 * br * calm; C[C_.PITCH] += 0.010 * br * calm; C[C_.TP] += 0.030 * Math.sin(t * TAU * 0.62 - 0.9) * calm; this.wing(LIFT, 0.0016 * br); }
    // birds look in quick jumps with still pauses, one eye at a time
    let ty = 0, tp = 0, tr = 0;
    if (v.look && !down) {
      const c = Math.cos(v.yaw), s = Math.sin(v.yaw), dx = v.look.x - v.x, dz = v.look.z - v.z, mx = dx * c - dz * s, mz = dx * s + dz * c - 0.12;
      const yaw = Math.atan2(mx, mz), wl = 1 - smooth(2.2, 3.0, Math.abs(yaw));
      ty = clamp(yaw, -1.5, 1.5) * wl; tp = clamp(Math.atan2(v.look.y - v.y - 0.34, Math.max(Math.hypot(mx, mz), 0.15)), -0.9, 0.8) * wl;
    }
    this.glanceT -= dt;
    if (this.glanceT < 0) {
      this.glanceT = this.rnd(0.35, fly ? 2.6 : 1.7) * (1 - 0.45 * v.alert);
      const wide = v.look ? 0.18 : fly ? 0.35 : 1, tilt = this.rnd(0, 1) < 0.38 ? 1 : 0.15;
      G[0] = this.rnd(-1.05, 1.05) * wide; G[1] = this.rnd(-0.30, 0.22) * wide; G[2] = this.rnd(-0.55, 0.55) * tilt * (fly ? 0.3 : 1);
    }
    const w = busy || down ? 0 : fly ? 1 : mix(0.35, 1, calm);
    ty += G[0] * w; tp += G[1] * w; tr = G[2] * w;
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, om = 24;
    for (let k = 0; k < n; k++) {
      K[3] += (om * om * (ty - K[0]) - 2 * om * K[3]) * h; K[0] += K[3] * h; K[4] += (om * om * (tp - K[1]) - 2 * om * K[4]) * h; K[1] += K[4] * h; K[5] += (om * om * (tr - K[2]) - 2 * om * K[5]) * h; K[2] += K[5] * h;
      this.bodyV += (-300 * this.bodyY - 17 * this.bodyV) * h; this.bodyY += this.bodyV * h;
      this.pitchV += (-240 * this.pitchS - 12 * this.pitchV) * h; this.pitchS += this.pitchV * h; this.rollV += (-240 * this.rollS - 12 * this.rollV) * h; this.rollS += this.rollV * h;
    }
    C[C_.HY] += K[0]; C[C_.NY] += K[0] * 0.55; C[C_.HP] += K[1]; C[C_.NP] += K[1] * 0.35; C[C_.HR] += K[2];
    this.blinkT -= dt;
    if (this.blinkT < 0) { this.blinkT = this.rnd(1.1, 4.2); this.blink = 1; }
    this.blink = Math.max(0, this.blink - dt / 0.12);
    C[C_.LID] += Math.sin(Math.PI * this.blink);

    // tail flicks, wing shuffles and, when nothing happens for a while, a spot of preening
    this.flickT -= dt; this.shuffleT -= dt;
    if (this.flickT < 0) { this.flickT = this.rnd(1.6, 5); this.flick = 1; }
    if (this.shuffleT < 0) { this.shuffleT = this.rnd(5, 12); this.shuffle = 1; }
    this.flick = Math.max(0, this.flick - dt / 0.30); this.shuffle = Math.max(0, this.shuffle - dt / 0.55);
    if (!fly && !down) {
      const fl = Math.sin(Math.PI * this.flick), sh = Math.sin(Math.PI * this.shuffle) ** 2, sh2 = Math.sin(TAU * 2 * this.shuffle) * sh;
      C[C_.TP] -= 0.20 * fl * calm; C[C_.TF] += 0.18 * fl * calm;
      if (!busy) { this.wing(FOLD, -0.10 * sh * calm, 0.05 * sh2 * calm); this.wing(PRESS, -0.10 * sh * calm, 0.06 * sh2 * calm); this.wing(EL, 0.12 * sh * calm); C[C_.BY] += 0.004 * sh * calm; C[C_.TY] += 0.12 * sh2 * calm; }
      C[C_.ROLL] += 0.030 * Math.sin(t * 0.47) * calm; C[C_.BX] -= 0.005 * Math.sin(t * 0.47) * calm;
    }
    const idle = calm > 0.98 && !busy && !down && !v.look && v.alert < 0.45;
    this.calmT = idle ? this.calmT + dt : 0;
    if (this.calmT > 7) { this.calmT = this.rnd(-14, -4); this.preenT = 3.2; this.preenSide = this.rnd(0, 1) < 0.5 ? -1 : 1; }
    if (this.preenT > 0) { this.preenT = idle ? this.preenT - dt : Math.min(this.preenT - dt * 4, 0.45); this.preen(smooth(0, 0.45, this.preenT) * smooth(3.2, 2.75, this.preenT), t, this.preenSide); }

    if (v.hurt < this.lastHurt - 0.05 && v.hurt < 0.2) { this.rollV += (this.rnd(0, 1) < 0.5 ? -1 : 1) * 4; this.pitchV += 3.5; this.bodyV -= 0.25; }
    this.lastHurt = v.hurt;
    if (!down) { C[C_.BY] += clamp(this.bodyY, -0.075, 0.02) * (fly ? 0.4 : 1); C[C_.PITCH] += this.pitchS; C[C_.ROLL] += this.rollS; }
  }

  /** Head turned right round to run the bill through the shoulder feathers. */
  private preen(w: number, t: number, side: number): void {
    const C = this.C, nib = Math.sin(t * TAU * 5.5) * (Math.sin(t * 2.1) > -0.3 ? 1 : 0.2), pull = Math.sin(t * 2.1);
    if (w <= 0) return;
    C[C_.NP] = mix(C[C_.NP], 0.30, w); C[C_.NY] = mix(C[C_.NY], side * 1.35, w); C[C_.HY] = mix(C[C_.HY], side * (2.55 + 0.06 * pull), w);
    C[C_.HP] = mix(C[C_.HP], -0.62 + 0.10 * pull + 0.05 * nib, w); C[C_.HR] = mix(C[C_.HR], side * -0.25, w); C[C_.JAW] += w * (0.10 + 0.10 * nib); C[C_.LID] += 0.45 * w;
    C[C_.ROLL] -= side * 0.10 * w; C[C_.PITCH] += 0.06 * w;
    const o = WING + (side > 0 ? 0 : WS); // the wing being preened eases away from the body
    C[o + PRESS] -= 0.16 * w; C[o + FOLD] -= 0.08 * w; C[o + EL] += (0.12 + 0.03 * pull) * w; C[o + LIFT] += 0.006 * w;
  }

  /** Belly down with drooping wings, breathing. */
  private lie(w: number): void {
    const C = this.C, b = Math.sin(this.time * TAU * 0.8);
    C[C_.BY] = mix(C[C_.BY], -0.150 + 0.0022 * b, w); C[C_.BZ] = mix(C[C_.BZ], 0.01, w); C[C_.PITCH] = mix(C[C_.PITCH], 0.02 + 0.012 * b, w); C[C_.ROLL] = mix(C[C_.ROLL], 0.20, w); C[C_.YAW] = mix(C[C_.YAW], 0.08, w);
    C[C_.NP] = mix(C[C_.NP], -0.38, w); C[C_.NY] = mix(C[C_.NY], -0.35, w); C[C_.HY] = mix(C[C_.HY], -0.75, w); C[C_.HP] = mix(C[C_.HP], -0.12 + 0.01 * b, w); C[C_.HR] = mix(C[C_.HR], 0.42, w);
    C[C_.LID] += 0.55 * w; C[C_.JAW] += (0.10 + 0.05 * b) * w; C[C_.TP] = mix(C[C_.TP], 0.02, w); C[C_.TF] = mix(C[C_.TF], 0.5, w); C[C_.TY] = mix(C[C_.TY], 0.1, w);
    for (let i = 0; i < 2; i++) {
      const o = WING + i * WS;
      C[o + FOLD] = mix(C[o + FOLD], i ? 0.60 : 0.42, w); C[o + PRESS] = mix(C[o + PRESS], 0.04, w); C[o + EL] = mix(C[o + EL], (i ? -0.02 : -0.36) + 0.012 * b, w); C[o + SW] = mix(C[o + SW], -0.10, w); C[o + PR] = mix(C[o + PR], -0.05, w); C[o + HN] = mix(C[o + HN], i ? 0.04 : 0.10, w);
    }
    this.free(w, 0.55, 1.35, 1.20, 0.75);
  }

  // ---------------------------------------------------------------- actions

  private act(v: ActorView, fly: boolean, down: boolean): void {
    const C = this.C, x = v.phase, g = fly ? 0 : 1, side = this.actions & 1 ? 1 : -1;
    switch (v.action) {
      case 'peck': { // coil, stab, shake off
        const k = key(x, [0, 0, 0.75, -1, 1, -0.85, 1.45, 1, 2, 0.85, 3, 0]), coil = Math.max(0, -k), hit = Math.max(0, k);
        C[C_.PITCH] += 0.28 * coil - (0.52 * g + 0.30) * hit; C[C_.NP] += 0.50 * coil - 0.42 * hit; C[C_.HP] += 0.16 * coil - 0.34 * hit; C[C_.HY] *= 1 - 0.8 * Math.max(coil, hit); C[C_.NY] *= 1 - 0.8 * Math.max(coil, hit);
        C[C_.HR] += side * (0.14 * coil - 0.30 * hit); C[C_.BZ] += -0.020 * coil + 0.050 * hit; C[C_.BY] += -0.012 * coil * g + 0.004 * hit; C[C_.JAW] += key(x, [0, 0, 0.8, 0.12, 1.15, 0.75, 1.42, 0.60, 1.58, 0, 3, 0]);
        C[C_.TP] += 0.25 * coil - 0.18 * hit; C[C_.TF] += 0.5 * Math.max(coil, hit);
        if (!fly) { const o = 0.30 * hit + 0.12 * coil; this.wing(FOLD, -o); this.wing(PRESS, -o * 1.35); this.wing(EL, 0.55 * hit); }
        break;
      }
      case 'dive': { // rear up, fold and drop, talons first, beat away
        const up = key(x, [0, 0, 0.7, 1, 1, 0.7, 1.25, 0, 3, 0]), tuck = key(x, [0.8, 0, 1.15, 1, 1.5, 0.75, 1.8, 0, 3, 0]), strike = key(x, [1.2, 0, 1.6, 1, 2.05, 1, 2.6, 0, 3, 0]), beat = key(x, [2, 0, 2.4, 1, 3, 0]);
        const on = Math.max(up, tuck, strike, beat * 0.8), o2 = fly ? 1 : on;
        C[C_.PITCH] = mix(C[C_.PITCH], 0.60, up) - 0.62 * tuck + 0.0; C[C_.PITCH] = mix(C[C_.PITCH], 0.62, strike * 0.9); C[C_.NP] += -0.10 * tuck + 0.12 * strike; C[C_.HP] += 0.10 * up - 0.42 * tuck - 0.28 * strike;
        C[C_.JAW] += 0.5 * key(x, [0.9, 0, 1.2, 1, 1.8, 0.9, 2.3, 0]); C[C_.BY] += g * (0.13 * key(x, [0, -0.15, 0.4, -0.25, 1, 1, 1.6, 0.9, 2.2, 0.5, 2.8, 0, 3, 0]));
        this.setWing(PRESS, 0.18 * tuck, o2); this.setWing(FOLD, 0.05 + 0.62 * tuck, o2); this.setWing(HAND, 0.05 * tuck, o2);
        this.setWing(EL, 0.95 * up - 0.10 * tuck + 0.62 * strike - 0.95 * bump(sat((x - 2.05) / 0.75), 0.45), on); this.setWing(SW, 0.10 * up - 0.35 * tuck + 0.42 * strike, on); this.setWing(PR, -0.10 * up - 0.45 * strike + 0.25 * beat, on);
        this.setWing(HN, 0.12 + 0.12 * strike, on); this.setWing(FLX, 0.10 + 0.32 * Math.max(strike, beat), on);
        C[C_.TF] = mix(C[C_.TF], 0.25 * tuck + 1.45 * strike + 0.8 * up, on); C[C_.TP] -= 0.38 * strike;
        this.free(o2, -0.45 * up - 0.45 * tuck - 1.02 * strike, 0.20 * up + 0.85 * tuck - 0.72 * strike, 0.2 * up - 0.75 * tuck - 1.05 * strike, 0.35 * up + 0.8 * tuck - 0.25 * strike + 0.9 * key(x, [1.7, 0, 1.9, 1, 2.6, 0.3, 3, 0]));
        break;
      }
      case 'talons': { // up on half-open wings, one foot shoots out, closes and is pulled back as the other follows
        const on = key(x, [0, 0, 0.55, 1, 2.1, 1, 2.8, 0]), up = key(x, [0, 0, 0.45, -0.30, 1.0, 1, 1.5, 0.92, 2.2, 0, 3, 0]), lead = this.kicks & 1 ? 0 : 1, way = lead ? -1 : 1;
        const a = key(x, [0.80, 0, 1.06, 1, 1.18, 0.92, 1.42, 0, 3, 0]), b = key(x, [1.28, 0, 1.56, 1, 1.68, 0.92, 1.98, 0, 3, 0]), w = key(x, fly ? [0, 0, 0.6, 1, 2.3, 1, 3, 0] : [0.45, 0, 0.72, 1, 1.98, 1, 2.36, 0]), sway = way * (a - b);
        C[C_.PITCH] += (fly ? 0.22 : 0.40) * Math.max(up, 0) - 0.16 * Math.max(-up, 0) * 3 + 0.10 * Math.max(a, b); C[C_.ROLL] += 0.15 * sway; C[C_.YAW] -= 0.16 * sway; C[C_.BZ] += -0.020 * Math.max(up, 0) + 0.022 * Math.max(a, b);
        C[C_.BY] += (fly ? 0.012 : 0.085) * up + 0.008 * Math.max(a, b); C[C_.NP] += -0.10 * on + 0.10 * Math.max(a, b); C[C_.HP] -= 0.22 * on; C[C_.HY] *= 1 - 0.8 * on; C[C_.NY] *= 1 - 0.8 * on; C[C_.HR] += 0.16 * sway;
        C[C_.JAW] += 0.75 * Math.max(a, b); C[C_.TF] += 1.0 * on; C[C_.TP] -= 0.30 * on; C[C_.TY] -= 0.14 * sway;
        this.kick(lead, w, a, 1.0 * key(x, [1.04, 0, 1.16, 1, 1.4, 0])); this.kick(1 - lead, w, b, 1.0 * key(x, [1.54, 0, 1.66, 1, 1.95, 0]));
        if (!fly) { // each kick rides on a short beat
          this.setWing(FOLD, 0.40, on); this.setWing(PRESS, 0.06, on); this.setWing(EL, key(x, [0, 0.2, 0.62, 1.05, 1.02, 0.30, 1.30, 0.92, 1.56, 0.28, 1.95, 0.85, 2.4, 0.35, 3, 0.2]), on); this.setWing(SW, 0.10 + 0.16 * Math.max(a, b), on); this.setWing(PR, -0.22, on); this.setWing(HN, 0.10, on); this.setWing(FLX, 0.12 + 0.22 * Math.max(a, b), on);
          this.wing(EL, 0, 0.16 * sway);
        }
        break;
      }
      case 'gust': { // rear up with both wings high and wide, then throw all the air in them forward in one beat and be pushed back by it
        const on = key(x, [0, 0, 0.40, 1, 2.25, 1, 2.95, 0]), low = key(x, [0, 0, 0.28, 1, 0.55, 0, 3, 0]), rear = key(x, [0.22, 0, 0.90, 1, 1.30, 0.85, 1.75, 0.20, 2.4, 0, 3, 0]), beat = key(x, [0.88, 0, 1.36, 1, 2.05, 0.86, 2.7, 0]), rush = key(x, [0.86, 0, 1.08, 1, 1.45, 0.15, 2, 0]), back = key(x, [1.0, 0, 1.5, 1, 2.1, 0.7, 2.9, 0]);
        C[C_.PITCH] += (fly ? 0.42 : 0.52) * rear - 0.22 * low * g; C[C_.BY] += (-0.030 * low + 0.022 * rear) * (g + 0.4); C[C_.BZ] += 0.012 * rear - (fly ? 0.055 : 0.042) * back;
        C[C_.NP] += 0.22 * rear - 0.34 * beat; C[C_.HP] += 0.12 * rear - 0.14 * beat; C[C_.HY] *= 1 - 0.85 * on; C[C_.NY] *= 1 - 0.85 * on; C[C_.JAW] += 0.7 * key(x, [0.9, 0, 1.15, 1, 1.7, 0.7, 2.2, 0]); C[C_.LID] += 0.35 * rush;
        C[C_.TF] = mix(C[C_.TF], 1.6, Math.max(rear, back)); C[C_.TP] += 0.22 * rear * g - 0.10 * rear * (1 - g) - (0.32 - 0.30 * g) * back;
        this.setWing(FOLD, 0.02 + 0.30 * low * g + 0.22 * key(x, [1.7, 0, 2.3, 1, 3, 1]), on); this.setWing(HAND, 0.10 * key(x, [1.7, 0, 2.3, 1, 3, 1]), on); this.setWing(PRESS, 0, on);
        this.setWing(EL, key(x, [0, 0.25, 0.30, 0.45, 0.78, 0.92, 0.88, 0.92, 1.34, fly ? -0.62 : -0.42, 1.85, fly ? -0.50 : -0.30, 2.4, 0.45, 3, 0.2]), on); this.setWing(SW, key(x, [0, 0, 0.30, -0.10, 0.84, 0.44, 1.30, 0.62, 1.8, 0.42, 2.6, 0.05, 3, 0]), on);
        this.setWing(PR, 0.12 * rear * (1 - beat) + 0.22 * rush - 0.34 * key(x, [1.4, 0, 1.8, 1, 2.6, 0]), on); this.setWing(HN, 0.06 + 0.34 * rush - 0.20 * key(x, [1.8, 0, 2.2, 1, 2.8, 0]), on); this.setWing(FLX, 0.10 + 0.62 * rush, on);
        if (fly) this.free(0.8 * on, -0.40 - 0.45 * back, 0.30 - 0.55 * back, 0.10 - 0.6 * back, 0.5 - 0.6 * back);
        break;
      }
      case 'swoop': { // flat out at a face: one long beat, and then up in front of it, feet first
        const rear = smooth(0.62, 1, x), rush = 1 - rear;
        C[C_.PITCH] = mix(C[C_.PITCH], -0.12 * rush + 0.95 * rear, 0.9); C[C_.HP] -= 0.12 * rush + 0.45 * rear; C[C_.JAW] += 0.6 * smooth(0.3, 0.6, x); C[C_.TF] += 1.2 * rear; C[C_.TP] -= 0.3 * rear; this.free(1, -0.5 - 0.5 * rear, 0.7 - 1.1 * rear, -0.5 - 0.3 * rear, 0.5 - 0.7 * rear);
        break;
      }
      case 'flurry': { // bolt upright in the air on a storm of wings, and the bill goes in and out like a needle; then off to the side of the head, and again
        const t = v.extra.rideT ?? x * (BOUT * BOUTS - 0.08), n = Math.min(BOUTS - 1, Math.floor(t / BOUT)), q = t - n * BOUT - FIRST, i = clamp(Math.round(q / PECK), 0, PECKS - 1), d = q - i * PECK;
        const hit = d < 0 ? smooth(-0.075, 0, d) : 1 - smooth(0, 0.095, d), coil = bump(sat((d + 0.13) / 0.09), 0.5), hop = smooth(0.50, 0.58, t - n * BOUT) * (1 - smooth(0.78, 0.86, t - n * BOUT)), odd = (i + n) & 1 ? 1 : -1, end = smooth(BOUT * BOUTS - 0.34, BOUT * BOUTS - 0.1, t);
        C[C_.PITCH] = 0.92 + 0.10 * coil - 0.20 * hit - 0.25 * hop + 0.25 * end; C[C_.YAW] += 0.10 * odd * hit; C[C_.ROLL] += 0.30 * hop * (n & 1 ? 1 : -1); C[C_.BZ] += -0.02 * coil + 0.055 * hit; C[C_.BY] += 0.012 * coil;
        C[C_.NP] = -0.34 + 0.34 * coil - 0.42 * hit; C[C_.HP] = -0.52 + 0.24 * coil - 0.34 * hit; C[C_.HR] += 0.24 * odd * hit; C[C_.HY] *= 0.2; C[C_.NY] *= 0.2; C[C_.JAW] += 0.55 * bump(sat((d + 0.08) / 0.16), 0.45) + 0.4 * hop + 0.7 * end; C[C_.LID] += 0.4 * hit;
        C[C_.TF] = 1.35; C[C_.TP] = -0.42 + 0.14 * hit; const b = Math.sin(TAU * t * 7.6), c = Math.cos(TAU * t * 7.6);
        this.setWing(FOLD, 0.10 + 0.16 * Math.max(0, -c), 1); this.setWing(HAND, 0.22 * Math.max(0, -c), 1); this.setWing(PRESS, 0, 1); this.setWing(EL, 0.42 + 0.78 * b, 1); this.setWing(SW, 0.30 + 0.34 * -b, 1); this.setWing(PR, -0.18 + 0.28 * Math.max(0, -c) - 0.34 * Math.max(0, c), 1); this.setWing(HN, 0.10 - 0.4 * Math.max(0, c), 1); this.setWing(FLX, 0.16 + 0.4 * Math.max(0, -c), 1);
        const tread = Math.sin(TAU * t * 5.8) * (1 - end); this.free(1, -1.05 - 0.15 * end, -0.35 - 0.35 * end, -0.75, -0.25 + 0.5 * bump(sat((t - BOUT * BOUTS + 0.2) / 0.2), 0.6)); C[LEG + A1] += 0.34 * tread; C[LEG + LS + A1] -= 0.34 * tread;
        break;
      }
      case 'bow': { // this way, please: twice down to her toes with the wings a little open
        const a = bump(sat(x / 0.46), 0.5), b = bump(sat((x - 0.44) / 0.46), 0.45), k = Math.max(a, b), env = key(x, [0, 0, 0.1, 1, 0.85, 1, 1, 0]); if (fly) { C[C_.HP] -= 0.3 * k; break; }
        C[C_.PITCH] -= 0.62 * k; C[C_.NP] -= 0.20 * k; C[C_.HP] += 0.24 * k - 0.05 * env; C[C_.BY] -= 0.022 * k; C[C_.TF] += 0.9 * k; C[C_.TP] += 0.34 * k; C[C_.JAW] += 0.35 * bump(sat((x - 0.5) / 0.3), 0.4); C[C_.HY] *= 1 - 0.8 * env; C[C_.NY] *= 1 - 0.8 * env; C[C_.LID] += 0.6 * k;
        const o = 0.20 * k; this.wing(FOLD, -o); this.wing(PRESS, -o * 1.3); this.wing(EL, 0.5 * o); break;
      }
      case 'mimic': { // head on one side, throat puffed out, and something that is not a raven comes out of it
        const env = key(x, [0, 0, 0.14, 1, 0.80, 1, 1, 0]), k = Math.max(bump(sat((x - 0.16) / 0.16), 0.4), bump(sat((x - 0.38) / 0.16), 0.4), bump(sat((x - 0.60) / 0.16), 0.4));
        C[C_.HR] += side * 0.62 * env; C[C_.HY] = mix(C[C_.HY], side * 0.25, env * 0.6); C[C_.NP] += 0.20 * env - 0.08 * k; C[C_.HP] += 0.05 * env - 0.16 * k; C[C_.JAW] += 0.30 * k; C[C_.TF] += 0.35 * env; C[C_.BY] += 0.006 * env; C[C_.PITCH] += 0.10 * env - 0.04 * k; C[C_.LID] += 0.5 * k; break;
      }
      case 'caw': { // lean out and mock, two short calls and a long one
        const env = key(x, [0, 0, 0.12, 1, 0.86, 1, 1, 0]), a = bump(sat((x - 0.10) / 0.20), 0.35), b = bump(sat((x - 0.34) / 0.20), 0.35), c = bump(sat((x - 0.58) / 0.36), 0.25), k = Math.max(a, b, c);
        const rasp = Math.sin(this.time * TAU * 17) * k;
        C[C_.JAW] += 0.85 * k + 0.05 * rasp; C[C_.HP] += env * 0.10 + 0.16 * k; C[C_.HY] *= 1 - 0.7 * env; C[C_.LID] += 0.35 * k;
        if (fly) { C[C_.NP] -= 0.1 * k; break; }
        C[C_.PITCH] += -0.24 * env - 0.14 * k; C[C_.NP] += 0.10 * env - 0.24 * k; C[C_.BZ] += 0.018 * k; C[C_.BY] -= 0.010 * env; C[C_.TF] += 0.5 * env + 0.35 * k; C[C_.TP] += 0.10 * env - 0.16 * k;
        const o = 0.13 * env + 0.13 * k; this.wing(FOLD, -o); this.wing(PRESS, -o * 1.2); this.wing(EL, 0.35 * o + 0.02 * rasp);
        break;
      }
      case 'grab': case 'drop': case 'interact': {
        const reach = key(x, [0, 0, 0.12, -0.18, 0.42, 1, 0.60, 1, 1, 0]), drop = v.action === 'drop';
        if (fly) { // talons down, clutch or let go
          const r = Math.max(0, reach); this.free(r, -0.30, -0.12, 0.05, v.action === 'grab' ? key(x, [0.3, -0.25, 0.48, -0.2, 0.60, 1.15, 1, 1]) : key(x, [0, 1.1, 0.42, 0.9, 0.55, -0.3, 1, 0.3]));
          C[C_.PITCH] += 0.28 * r; C[C_.HP] -= 0.55 * r; C[C_.TF] += 0.6 * r; break;
        }
        const r = Math.max(0, reach), back = Math.max(0, -reach);
        C[C_.PITCH] += 0.2 * back - (drop ? 0.62 : 0.86) * r; C[C_.NP] += 0.3 * back - (drop ? 0.35 : 0.52) * r; C[C_.HP] += -(drop ? 0.45 : 0.72) * r; C[C_.HY] *= 1 - 0.85 * r; C[C_.NY] *= 1 - 0.85 * r; C[C_.BY] -= 0.026 * r; C[C_.BZ] += 0.004 * r;
        C[C_.TP] -= 0.22 * r; C[C_.HR] += side * 0.25 * r;
        C[C_.JAW] += drop ? key(x, [0, 0.10, 0.40, 0.10, 0.52, 0.55, 0.75, 0.1, 1, 0]) : key(x, [0, 0, 0.28, 0.1, 0.42, 0.55, 0.54, v.action === 'grab' ? 0.12 : 0, 1, v.action === 'grab' ? 0.10 : 0]);
        if (v.action === 'interact') { const tug = Math.sin(TAU * 3 * sat((x - 0.44) / 0.30)) * r * (1 - smooth(0.70, 0.78, x)); C[C_.HR] += 0.35 * tug; C[C_.BZ] -= 0.010 * Math.abs(tug); C[C_.PITCH] += 0.06 * Math.abs(tug); }
        break;
      }
      case 'hit': {
        const k = key(x, [0, 0, 0.18, 1, 0.5, 0.5, 1, 0]);
        C[C_.PITCH] += 0.30 * k * (fly ? 1 : 0.7); C[C_.ROLL] += side * (fly ? 0.75 : 0.30) * k; C[C_.HP] += 0.30 * k; C[C_.HR] += side * 0.4 * k; C[C_.JAW] += 0.6 * k; C[C_.LID] += 0.8 * bump(x, 0.2); C[C_.BY] -= 0.018 * k; C[C_.BZ] -= 0.03 * k; C[C_.TF] += 0.8 * k;
        if (fly) { this.wing(FOLD, 0.35 * k, side * 0.18 * k); this.wing(EL, 0.35 * k, side * -0.3 * k); } else { this.wing(FOLD, -0.42 * k, side * 0.08 * k); this.wing(PRESS, -0.62 * k); this.wing(EL, 0.40 * k); }
        break;
      }
      case 'downed': if (!down) this.lie(smooth(0, 0.6, x)); break;
      case 'revive': { // gather the wings, push up, rouse and shake
        const on = 1 - smooth(0.18, 0.52, x), rouse = smooth(0.52, 0.62, x) * (1 - smooth(0.84, 0.98, x)), sh = Math.sin(TAU * 4.5 * x) * rouse;
        this.lie(on);
        const heave = bump(sat(x / 0.5), 0.55); this.wing(EL, 0.55 * heave * on); C[C_.HP] += 0.25 * heave; C[C_.NP] += 0.2 * heave; C[C_.HR] += 0.45 * sh; C[C_.ROLL] += 0.16 * sh; C[C_.TY] += 0.25 * sh; C[C_.TF] += 0.7 * rouse; C[C_.LID] += 0.5 * rouse;
        this.wing(FOLD, -0.30 * rouse, 0.08 * sh); this.wing(PRESS, -0.42 * rouse, 0.10 * sh); this.wing(EL, 0.25 * rouse); C[C_.BY] += 0.010 * rouse;
        break;
      }
      case 'preen': this.preen(1, this.time, side); break;
      case 'perch': C[C_.PITCH] += 0.05; C[C_.BY] -= 0.012; break;
      case 'takeoff': { // legs fire straight down behind the first beat
        const k = 1 - smooth(0.25, 1, x);
        if (fly) { this.free(k, 0.20, 0.40, 0.55, 0.45); C[C_.PITCH] += 0.22 * k; C[C_.NP] += 0.10 * k; this.wing(EL, 0.18 * k); }
        else { const cr = bump(x, 0.45); C[C_.BY] -= 0.055 * cr; C[C_.PITCH] -= 0.18 * cr; this.wing(FOLD, -0.7 * smooth(0.3, 1, x)); this.wing(PRESS, -smooth(0.3, 1, x)); this.wing(EL, 1.0 * smooth(0.35, 1, x)); }
        break;
      }
      case 'land': { // braking beat, settle, then stow one wing after the other
        if (fly) break;
        const a = 1 - smooth(0.30, 0.86, x), b = 1 - smooth(0.42, 1, x);
        for (let i = 0; i < 2; i++) { const o = WING + i * WS, w = i ? b : a; C[o + FOLD] = mix(C[o + FOLD], 0.10, w); C[o + PRESS] = mix(C[o + PRESS], 0, w); C[o + EL] = mix(C[o + EL], key(x, [0, 0.95, 0.22, 0.10, 0.5, 0.55, 1, 0.3]), w); C[o + SW] += 0.35 * w; C[o + PR] -= 0.28 * w; C[o + FLX] += 0.25 * w; }
        C[C_.PITCH] += 0.26 * a - 0.10 * bump(x, 0.45); C[C_.TF] += 1.1 * a; C[C_.TP] -= 0.26 * a; C[C_.BY] -= 0.022 * bump(x, 0.32);
        break;
      }
    }
  }

  // ---------------------------------------------------------------- bones

  private place(i: number, q: Quaternion, ox = 0, oy = 0, oz = 0): void {
    const pa = PARENT[i], b = this.bones[i], r = this.rl[i], P = this.mp[i];
    b.position.set(r.x + ox, r.y + oy, r.z + oz);
    P.copy(this.rp[i]).sub(this.rp[pa]); P.x += ox; P.y += oy; P.z += oz;
    P.applyQuaternion(this.mq[pa]).add(this.mp[pa]);
    b.quaternion.copy(this.mq[pa]).conjugate().multiply(q);
    this.mq[i].copy(q);
  }

  private solve(dt: number, fly: boolean): void {
    const O = this.out, mq = this.mq, K = this.look;
    euler(mq[0], O[C_.PITCH], O[C_.YAW], O[C_.ROLL]);
    this.mp[0].copy(this.rp[0]); this.mp[0].x += O[C_.BX]; this.mp[0].y += O[C_.BY]; this.mp[0].z += O[C_.BZ];
    this.bones[0].position.set(this.rl[0].x + O[C_.BX], this.rl[0].y + O[C_.BY], this.rl[0].z + O[C_.BZ]);
    this.bones[0].quaternion.copy(mq[0]);

    // the head holds its own attitude; the neck bridges body and head
    euler(_qh, clamp(O[C_.HP], -1.7, 1.2), O[C_.HY], O[C_.HR]);
    euler(_q, O[C_.NP] * 0.62, O[C_.NY] * 0.42, -O[C_.ROLL] * 0.25);
    this.place(B.neck1, _q2.copy(mq[0]).multiply(_q));
    euler(_q, O[C_.NP] * 0.20, O[C_.NY] * 0.30, 0);
    this.place(B.neck2, _q2.copy(mq[B.neck1]).multiply(_q).slerp(_qh, 0.42));
    this.place(B.head, _qh);
    this.bones[B.jaw].quaternion.setFromAxisAngle(X, clamp(O[C_.JAW], 0, 1) * 0.60);
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1;
      euler(_q, clamp(K[4] * 0.012, -0.12, 0.12), clamp(K[3] * 0.012, -0.18, 0.18), 0);
      this.bones[B.eye_l + i].quaternion.copy(_q);
      this.bones[B.lid_l + i].quaternion.setFromAxisAngle(_v.set(Math.cos(EYE_YAW), 0, -s * Math.sin(EYE_YAW)), clamp(O[C_.LID], 0, 1) * 1.55);
    }

    // tail: lags a little behind the body, rectrices slide like a hand of cards
    const T = this.tail, kt = damp(fly ? 16 : 20, dt);
    T[0] += (O[C_.TP] - T[0]) * kt; T[1] += (O[C_.TY] - T[1]) * kt; T[2] += (O[C_.TR] - T[2]) * kt; T[3] += (O[C_.TF] - T[3]) * kt;
    euler(_q, -T[0], T[1], T[2]);
    this.place(B.tail, _q2.copy(mq[0]).multiply(_q));
    for (let i = 0; i < 2; i++) for (let k = 0; k < 6; k++) {
      const s = i ? -1 : 1, a = REC_OPEN[k] * DEG * (1 - clamp(T[3], 0, 1.7)) * s * 0.92;
      this.rect[i][k].quaternion.set(0, Math.sin(a / 2), 0, Math.cos(a / 2));
    }
    for (let i = 0; i < 2; i++) this.solveWing(i);
    for (let i = 0; i < 2; i++) this.solveLeg(i);
  }

  private solveWing(i: number): void {
    const O = this.out, o = WING + i * WS, W = this.wings[i], s = W.side, first = i ? B.wing_r : B.wing_l;
    const f = clamp(O[o + FOLD], -0.02, 1.04), fh = clamp(O[o + FOLD] + O[o + HAND], -0.02, 1.04), pr = clamp(O[o + PRESS], 0, 1.03);
    // stroke: elevation, then sweep, then pronation; mirrored for the right wing
    _qo.setFromAxisAngle(_v.set(0, 0, 1), O[o + EL] * s).multiply(_q.setFromAxisAngle(_v.set(0, 1, 0), -O[o + SW] * s)).multiply(_q.setFromAxisAngle(X, O[o + PR]));
    _qs.copy(_qo).slerp(this.shut[i], pr);
    const h = (ARM_SHUT[0] - ARM_OPEN[0]) * DEG * f, u = (ARM_SHUT[1] - ARM_OPEN[1]) * DEG * f, w = (ARM_SHUT[2] - ARM_OPEN[2]) * DEG * fh, bend = O[o + HN];
    const b = this.bones[first], r = this.rl[first], lift = O[o + LIFT];
    b.position.set(r.x + s * (0.004 * pr + lift), r.y - 0.004 * pr, r.z - 0.018 * pr);
    b.quaternion.copy(_qs).multiply(_q.set(0, Math.sin((h * s) / 2), 0, Math.cos(h / 2)));
    hinge(this.bones[first + 1], (u - h) * s, bend * 0.25 * s); hinge(this.bones[first + 2], (w - u) * s, bend * 0.55 * s); hinge(this.bones[first + 3], 0, bend * 0.45 * s);
    const flex = O[o + FLX], fl = this.wasFly ? 0.006 + 0.0012 * Math.min(this.speed, 14) : 0;
    for (let k = 0; k < W.quills.length; k++) {
      const q = W.quills[k], ff = q.host === 2 ? fh : f, host = q.host === 2 ? w : q.host === 1 ? u : h;
      const a = ((q.shut - q.open) * ff - host) * s, e = flex * q.bend * (1 - 0.8 * ff) + fl * Math.sin(this.time * (23 + q.n * 0.7) + q.n * 1.9) * q.bend;
      // yaw in the plane, then bend about the axis across the quill
      const cy = Math.cos(a / 2), sy = Math.sin(a / 2), ce = Math.cos(e / 2), se = Math.sin(e / 2), x = q.ax * se, z = q.az * se * s;
      q.b.quaternion.set(cy * x + sy * z, sy * ce, cy * z - sy * x, cy * ce);
    }
  }

  private solveLeg(i: number): void {
    const O = this.out, o = LEG + i * LS, L = this.legs[i], mq = this.mq, mp = this.mp, free = clamp(O[o + LT], 0, 1);
    let m = O[o + LM];
    _v.copy(this.rp[L.b1]).sub(this.rp[0]).applyQuaternion(mq[0]).add(mp[0]); // hip
    _a.set(O[o + LX], O[o + LY], O[o + LZ]);
    if (free > 0) { // when blending out of a free pose the foot aim follows the body instead of the ground
      _t.set(L.hx, L.hy, L.hz).sub(this.rp[0]).applyQuaternion(mq[0]).add(mp[0]); _a.lerp(_t, free);
    }
    euler(_q, 0, L.yaw, 0);
    const max = (L.l1 + L.l2) * 0.985;
    _t.copy(L.meta).applyQuaternion(_q2.copy(_q).multiply(_q3.setFromAxisAngle(X, m))).negate();
    _e.copy(_v).sub(_a);
    const R = _e.length();
    let d = Math.hypot(_a.x + _t.x - _v.x, _a.y + _t.y - _v.y, _a.z + _t.z - _v.z);
    if (d > max) { // over-reached: the heel comes up
      const want = Math.acos(clamp((R * R + L.l3 * L.l3 - max * max) / (2 * R * L.l3), -1, 1)), have = Math.acos(clamp(_e.dot(_t) / (R * L.l3), -1, 1));
      const sg = _p.crossVectors(_t, _e).dot(_n.set(1, 0, 0).applyQuaternion(_q)) >= 0 ? 1 : -1;
      m += sg * Math.min(have - want, 1.3);
      _t.copy(L.meta).applyQuaternion(_q2.copy(_q).multiply(_q3.setFromAxisAngle(X, m))).negate();
    }
    _t.add(_a); _d.copy(_t).sub(_v); d = Math.max(_d.length(), 1e-5); _d.multiplyScalar(1 / d);
    d = clamp(d, Math.abs(L.l1 - L.l2) * 1.05 + 0.004, max);
    _n.set(-1, 0, L.side * 0.14).applyQuaternion(mq[0]); _n.addScaledVector(_d, -_n.dot(_d)).normalize();
    const ca = clamp((L.l1 * L.l1 + d * d - L.l2 * L.l2) / (2 * L.l1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
    _p.crossVectors(_n, _d); _e.copy(_d).multiplyScalar(ca).addScaledVector(_p, sa);
    _t.copy(_d).multiplyScalar(d).add(_v);
    basis(_q2, _e, _p.crossVectors(_n, _e)).multiply(L.inv1);
    if (free > 0) _q2.slerp(_qb.copy(mq[0]).multiply(_q3.setFromAxisAngle(X, O[o + A1])), free);
    this.place(L.b1, _q2);
    _e2.copy(_v).addScaledVector(_e, L.l1).sub(_t).multiplyScalar(-1).normalize();
    basis(_q2, _e2, _p.crossVectors(_n, _e2)).multiply(L.inv2);
    if (free > 0) _q2.slerp(_qb.copy(mq[0]).multiply(_q3.setFromAxisAngle(X, O[o + A2])), free);
    this.place(L.b2, _q2);
    _q2.copy(_q).multiply(_q3.setFromAxisAngle(X, m));
    if (free > 0) _q2.slerp(_qb.copy(mq[0]).multiply(_q3.setFromAxisAngle(X, O[o + A3])), free);
    this.place(L.b3, _q2);
    // toes stay flat under load and curl about their own knuckles
    _q3.setFromAxisAngle(X, O[o + LP]); _q.multiply(_q3).slerp(mq[L.b3], free);
    _qb.copy(mq[L.b3]).conjugate().multiply(_q);
    const c = O[o + CURL];
    for (let k = 0; k < 4; k++) {
      const a = L.axes[k];
      L.toes[k].quaternion.copy(_qb).multiply(_q3.setFromAxisAngle(a, c * 0.62));
      L.toes2[k].quaternion.setFromAxisAngle(a, Math.max(c, -0.2) * 0.95);
    }
  }
}

/** Raven companion. `root` is the loaded glTF scene or any ancestor of its `root` bone. */
export function createRavenAnimator(root: Object3D): Animator { return new Raven(root); }
