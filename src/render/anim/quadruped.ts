import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Object3D } from 'three';
import { LOG_GAP, LOGS, logAt } from '../../world/entities';
import type { ActorView, Animator } from './types';

/*
 * Procedural quadruped animation.
 *
 * Every frame a flat vector of pose channels is produced (locomotion, then mode, then action on top), made
 * continuous across any state change by inertialisation, and finally turned into bones: spine forward kinematics,
 * analytic leg IK, spring tail and ears. Feet are planted in world space, so they cannot slide while loaded.
 *
 * Rig convention: at bind time all bones are world aligned (identity rotation), Y up, facing +Z, left = +X.
 * Pose convention: pitch + = nose up, yaw + = towards the animal's left (+X), roll + = top leans to its right (-X).
 * SPIN is pitch the head does not make up for: whole turns head over heels. YAW and SPIN may end on a full turn.
 */

export const HALF_PI = Math.PI / 2, TAU = Math.PI * 2;
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const sat = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const fract = (x: number) => x - Math.floor(x);
export const wrapPi = (a: number) => a - TAU * Math.floor((a + Math.PI) / TAU);
/** Smooth rise to 1 at `pk`, smooth fall to 0 at 1. */
export const bump = (u: number, pk: number) => (u < pk ? smooth(0, pk, u) : 1 - smooth(pk, 1, u));
export const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);

// ------------------------------------------------------------------ channels

export const Ch = {
  BX: 0, BY: 1, BZ: 2, PITCH: 3, ROLL: 4, YAW: 5, FLEX: 6, BEND: 7, TWIST: 8,
  NECKP: 9, NECKY: 10, HEADP: 11, HEADY: 12, HEADR: 13, JAW: 14, EARP: 15, EARY: 16, LID: 17,
  TAILP: 18, TAILC: 19, TAILY: 20, SCL: 21, SCR: 22, BREATH: 23, HANG: 24, SPIN: 25,
} as const;
const FEET = 26, FS = 7; // per foot: x, y, z, metapodial pitch, paw pitch, roll and yaw carried from the body
const NCH = FEET + FS * 4;
export type ChannelName = keyof typeof Ch;

/** Keyframed action: channel values over phase, monotone-cubic. Lengths are in shoulder heights, angles in radians. */
export interface Clip { tracks: Track[]; body: boolean; feet: boolean }
interface Track { kind: 0 | 1; ch: number; foot: number; comp: number; sx: number; n: number; t: Float32Array; v: Float32Array; m: Float32Array; length: boolean }
const COMP: Record<string, number> = { x: 0, y: 1, z: 2, m: 3, p: 4, w: 5 };
const SETS: Record<string, number[]> = { FL: [0], FR: [1], HL: [2], HR: [3], F: [0, 1], H: [2, 3], A: [0, 1, 2, 3], D1: [0, 3], D2: [1, 2] };
const LENGTH_CH = new Set<number>([Ch.BX, Ch.BY, Ch.BZ, Ch.SCL, Ch.SCR]);

/** keys: `PITCH: [t, v, t, v...]` or `FL.x`, `F.w`, `A.y` for feet (offset from home; w = weight over locomotion). */
export function clip(keys: Record<string, number[]>, opt: { body?: boolean } = {}): Clip {
  const tracks: Track[] = [];
  let feet = false;
  for (const [k, a] of Object.entries(keys)) {
    const n = a.length / 2, t = new Float32Array(n), v = new Float32Array(n), m = new Float32Array(n);
    for (let i = 0; i < n; i++) { t[i] = a[i * 2]; v[i] = a[i * 2 + 1]; }
    for (let i = 1; i < n - 1; i++) { // monotone tangents: no overshoot between keys
      const d0 = (v[i] - v[i - 1]) / (t[i] - t[i - 1]), d1 = (v[i + 1] - v[i]) / (t[i + 1] - t[i]);
      m[i] = d0 * d1 <= 0 ? 0 : (2 * d0 * d1) / (d0 + d1);
    }
    const dot = k.indexOf('.');
    if (dot < 0) {
      const ch = Ch[k as ChannelName];
      tracks.push({ kind: 0, ch, foot: 0, comp: 0, sx: 1, n, t, v, m, length: LENGTH_CH.has(ch) });
    } else {
      feet = true;
      const comp = COMP[k.slice(dot + 1)];
      for (const f of SETS[k.slice(0, dot)]) tracks.push({ kind: 1, ch: 0, foot: f, comp, sx: comp === 0 && f % 2 === 1 ? -1 : 1, n, t, v, m, length: comp < 3 });
    }
  }
  return { tracks, body: opt.body ?? false, feet };
}

function sampleTrack(k: Track, x: number): number {
  const { t, v, m, n } = k;
  if (x <= t[0]) return v[0];
  if (x >= t[n - 1]) return v[n - 1];
  let i = 0;
  while (x > t[i + 1]) i++;
  const h = t[i + 1] - t[i], u = (x - t[i]) / h, u2 = u * u, u3 = u2 * u;
  return v[i] * (2 * u3 - 3 * u2 + 1) + v[i + 1] * (3 * u2 - 2 * u3) + h * (m[i] * (u3 - 2 * u2 + u) + m[i + 1] * (u3 - u2));
}

// ------------------------------------------------------------------ species description

export interface Gait {
  /** Footfall times in the cycle: front left, front right, hind left, hind right. */
  fall: [number, number, number, number];
  duty: number;
  /** Stride length = s0 + s1 * speed (metres). */
  s0: number; s1: number;
  /** Swing height front/hind (metres). */
  liftF: number; liftH: number;
  /** Body wave amplitudes with the cycle phase of their maximum. 1 = once per stride, 2 = twice. */
  bob1: number; bob1p: number; bob2: number; bob2p: number;
  pitch1: number; pitch1p: number; pitch2: number; pitch2p: number;
  flex1: number; flex1p: number;
  roll: number; rollp: number; sway: number; bend: number; bendp: number;
  /** Neck nod (radians) and pelvis twist against the ribs. nod1 once, nod2 twice per stride. */
  /** Each joint of the tail against the next: below 0 it streams out flat. */
  tailc?: number;
  nod1?: number; nod1p?: number; nod2?: number; nod2p?: number; twist?: number; twistp?: number;
  /** Extra wrist and hock fold in the swing. */
  flick?: number;
  /** How far the paws are set towards the line under the body: 0 as wide as it stands, 1 all on one line. */
  track?: number;
  /** The back held arched (radians) and the rump carried higher than the shoulders while in this gait. */
  arch?: number; rump?: number;
  /** Posture offsets while in this gait. */
  neck: number; head: number; body: number; tail: number;
}

export interface QuadSpec {
  /** Shoulder height, the unit for clip lengths. */
  H: number;
  gaits: [Gait, Gait, Gait];
  /** Upper speed limits of walk and trot (m/s). */
  v1: number; v2: number;
  maxReach: number;
  /** Shoulder blade rise under load and swing drop (metres), and how much the blade follows the limb. */
  scapRise: number; scapSwing: number;
  jawOpen: number;
  tail: { k: number; z: number; pitch: number; curl: number; sway: number; swayRate: number; inertia: number };
  neckRest: number; headRest: number;
  /** How far ahead of their standing place the forepaws work while walking, in shoulder heights. */
  foreReach?: number;
  /** Proportions corrected on the rig: size of the head, length of the neck (1 = as modelled). */
  headSize?: number; neckLen?: number;
  /** Big cats burst away: hind legs drive first, forelimbs reach. How much the body rears and sinks with a change of speed (1 = like a dog). */
  surge?: number;
  /** How far the spine gives in a turn (1 = like a dog). */
  supple?: number;
  /** How much of the back's arching is left at the slow end of the gallop. */
  lope?: number;
  /** Outward yaw of the eyes; eyelids hinge about the eye's own horizontal axis. */
  eyeYaw: number;
  crouch: Clip;
  /** Wall distance in front of the root while climbing. */
  wallZ: number; climbHeight: number; climbHug: number; climbStride: number;
  spring: number;
  idleSway: number;
  breath: number; breathRate: number;
  clips: Record<string, Clip>;
  /** Extra pose code for looping or parametric actions; returns true when it handled the action. */
  special?: (q: Quadruped, action: string, v: ActorView) => boolean;
  air?: (q: Quadruped, v: ActorView) => void;
  idle?: (q: Quadruped, v: ActorView, w: number) => void;
  /** On somebody's body, for whoever does not simply hang on to its back. */
  ride?: (q: Quadruped, v: ActorView) => void;
}

interface Leg {
  front: boolean; side: number;
  b0: number; b1: number; b2: number; b3: number; b4: number; // scapula|hips, humerus|femur, radius|tibia, carpus|tarsus, paw
  l1: number; l2: number; l3: number;
  inv1: Quaternion; inv2: Quaternion; meta: Vector3;
  hx: number; hy: number; hz: number;
  phase: number; load: number; m0: number; swing: boolean; u: number; done: boolean; tsw: number;
  wx: number; wy: number; wz: number; wyaw: number; // locked position, world
  sx: number; sy: number; sz: number; syaw: number; // lift-off position, world
  x: number; y: number; z: number; yaw: number; m: number; p: number; // locomotion result, model space
  n: number; // which of the logs it holds, counted in bounds
  cor: number; // extra fold of the foot that keeps the limb within its reach
}

/** Where a gait says nothing about it: trotting and running set the paws a little narrower than standing. */
const TRACK = [0, 0.10, 0.18];
const NAMES = ['hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2', 'head', 'jaw', 'ear_l', 'ear_r', 'eye_l', 'eye_r', 'lid_l', 'lid_r',
  'tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6',
  'scapula_l', 'humerus_l', 'radius_l', 'carpus_l', 'paw_f_l', 'scapula_r', 'humerus_r', 'radius_r', 'carpus_r', 'paw_f_r',
  'femur_l', 'tibia_l', 'tarsus_l', 'paw_h_l', 'femur_r', 'tibia_r', 'tarsus_r', 'paw_h_r'];
const B = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<string, number>;

const _q = new Quaternion(), _q2 = new Quaternion(), _q3 = new Quaternion(), _qa = new Quaternion(), _q4 = new Quaternion();
const _v = new Vector3(), _v2 = new Vector3(), _v3 = new Vector3(), _d = new Vector3(), _n = new Vector3(), _p = new Vector3(), _e = new Vector3(), _a = new Vector3(), _t = new Vector3(), _e2 = new Vector3(), _r1 = new Vector3(), _r2 = new Vector3(), _r3 = new Vector3();
const _m = new Matrix4();
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);

/** Pitch(+up), yaw, roll to quaternion: yaw, then pitch, then roll in the animal's own frame. */
function euler(out: Quaternion, pitch: number, yaw: number, roll: number): Quaternion {
  const cx = Math.cos(-pitch / 2), sx = Math.sin(-pitch / 2), cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cz = Math.cos(roll / 2), sz = Math.sin(roll / 2);
  return out.set(sx * cy * cz + cx * sy * sz, cx * sy * cz - sx * cy * sz, cx * cy * sz - sx * sy * cz, cx * cy * cz + sx * sy * sz);
}

/** Orientation whose Y axis is `d` and whose Z axis leans towards `pole`. */
function basis(out: Quaternion, d: Vector3, pole: Vector3): Quaternion {
  _v3.crossVectors(d, pole).normalize();
  _e.crossVectors(_v3, d);
  _m.makeBasis(_v3, d, _e);
  return out.setFromRotationMatrix(_m);
}

class Noise {
  private s: number;
  constructor(seed: number) { this.s = (seed * 7919) % 2147483647 || 1; }
  next(): number { this.s = (this.s * 16807) % 2147483647; return this.s / 2147483647; }
  range(a: number, b: number): number { return a + (b - a) * this.next(); }
}

/** Poses that tuck the legs under the body on purpose. */
const LOW = new Set(['sit', 'rest', 'downed', 'revive', 'climb', 'dig', 'scrabble', 'slam', 'barrel']);
/** Actions that leave the forelimbs alone. */
const CALM = new Set(['howl', 'shake', 'shakeoff', 'hit', 'stagger', 'sniff', 'nuzzle', 'brace']);
/** One-sided moves: every second one is done on the other side. */
const SIDED = new Set(['claw', 'bite', 'dodge', 'hit', 'hop', 'snap', 'shake', 'rake', 'whirl', 'toss']);
/** Moves fought off the hind legs with the haunches low: hocks stay where the paws put them instead of being held clear of the belly. */
const HAUNCH = new Set(['snap', 'shake', 'rake', 'whirl', 'toss', 'barrel', 'hop']);

export class Quadruped implements Animator {
  readonly root: Object3D;
  readonly spec: QuadSpec;
  readonly C = new Float64Array(NCH);
  readonly legs: Leg[] = [];
  /** Seconds since creation, stride phase, smoothed speed and gait weights: available to species hooks. */
  time = 0; phase = 0; speed = 0; gw = [1, 0, 0];
  readonly rnd: Noise;
  actionCount = 0; flip = false; private floor = true;

  private readonly bones: Object3D[] = [];
  private readonly parent: number[] = [];
  private readonly rp: Vector3[] = [];
  private readonly rl: Vector3[] = [];
  private readonly mq: Quaternion[] = [];
  private readonly mp: Vector3[] = [];
  private jawShut = 0; private readonly fold = [1, 1]; private dt = 0;
  private readonly center = new Vector3();
  private readonly out = new Float64Array(NCH);
  private readonly off = new Float64Array(NCH);
  private readonly vel = new Float64Array(NCH);
  private readonly prev = new Float64Array(NCH);
  private blendT = 1; private blendD = 0.2;
  private kMode = 'ground'; private kAction = ''; private kPhase = 0; private again = false; private kFlags = 0; private started = false;
  private readonly fall = [0, 0.5, 0.75, 0.25];
  private gait = 0; private lvx = 0; private lvz = 0; private acc = 0; private turn = 0;
  private bodyY = 0; private bodyV = 0; private rollS = 0; private rollV = 0; private pitchS = 0; private pitchV = 0;
  private readonly ta = new Float64Array(6); private readonly tv = new Float64Array(6);
  private readonly tb = new Float64Array(6); private readonly tw = new Float64Array(6);
  private readonly ear = new Float64Array(4); private earT = 1.5; private earSide = 0; private earK = 0;
  private lookY = 0; private lookP = 0; private lookYv = 0; private lookPv = 0; private glanceT = 2; private glanceY = 0; private glanceP = 0;
  private blinkT = 2; private blink = 0; private lastHurt = 99; private lastMode = 'ground'; private airV = 0; private restHind = 0; private restW = 0;
  private readonly footW = new Float64Array(4);
  private readonly footV = new Float64Array(4 * FS);
  private climbN = 0; private surgeT = 0; private fell = 1; private bound = false; private climbB = 0; private goneOver = false; private px = 0; private pz = 0;

  constructor(root: Object3D, spec: QuadSpec, seed = 1) {
    this.root = root; this.spec = spec; this.rnd = new Noise(seed);
    const map = new Map<Object3D, number>();
    for (let i = 0; i < NAMES.length; i++) {
      let b = root.getObjectByName(NAMES[i]);
      if (!b) { // tolerate rigs without eyelids
        if (!NAMES[i].startsWith('lid')) throw new Error(`quadruped rig is missing bone ${NAMES[i]}`);
        b = root.getObjectByName('eye' + NAMES[i].slice(3))!.clone(false);
      }
      this.bones.push(b); map.set(b, i);
      const p = new Vector3(), l = b.position.clone();
      for (let o: Object3D | null = b; o && o !== root && o.name !== 'root'; o = o.parent) p.add(o.position);
      this.rp.push(p); this.rl.push(l);
      this.mq.push(new Quaternion()); this.mp.push(p.clone());
    }
    for (let i = 0; i < NAMES.length; i++) this.parent.push(map.get(this.bones[i].parent!) ?? (NAMES[i].startsWith('lid') ? B.head : -1));
    const nl = spec.neckLen ?? 1;
    if (nl !== 1) { // slide neck2 and head back along the neck; everything the head carries follows
      const d = new Vector3();
      for (const i of [B.neck2, B.head]) { d.addScaledVector(this.rl[i], nl - 1); this.rl[i].multiplyScalar(nl); this.rp[i].add(d); }
    }
    if (spec.headSize) this.bones[B.head].scale.setScalar(spec.headSize);
    this.jawShut = 2 * Math.atan2(this.bones[B.jaw].quaternion.x, this.bones[B.jaw].quaternion.w);
    this.center.copy(this.rp[B.hips]).add(this.rp[B.chest]).multiplyScalar(0.5);
    for (const [front, s] of [[true, 'l'], [true, 'r'], [false, 'l'], [false, 'r']] as const) {
      const n = front ? [`scapula_${s}`, `humerus_${s}`, `radius_${s}`, `carpus_${s}`, `paw_f_${s}`] : ['hips', `femur_${s}`, `tibia_${s}`, `tarsus_${s}`, `paw_h_${s}`];
      const [b0, b1, b2, b3, b4] = n.map((k) => B[k]);
      const A = this.rp[b1], E = this.rp[b2], T = this.rp[b3], F = this.rp[b4];
      const pole = E.clone().sub(A.clone().lerp(T, 0.5)).normalize();
      const nrm = new Vector3().crossVectors(T.clone().sub(A), pole).normalize();
      const d1 = E.clone().sub(A).normalize(), d2 = T.clone().sub(E).normalize();
      const inv1 = basis(new Quaternion(), d1, new Vector3().crossVectors(nrm, d1)).invert();
      const inv2 = basis(new Quaternion(), d2, new Vector3().crossVectors(nrm, d2)).invert();
      this.legs.push({ front, side: s === 'l' ? 1 : -1, b0, b1, b2, b3, b4, l1: A.distanceTo(E), l2: E.distanceTo(T), l3: T.distanceTo(F), inv1, inv2, meta: F.clone().sub(T),
        hx: F.x, hy: F.y, hz: F.z, phase: 0, load: 1, m0: 0, swing: false, u: 0, done: true, tsw: 0.3, wx: 0, wy: 0, wz: 0, wyaw: 0, sx: 0, sy: 0, sz: 0, syaw: 0,
        x: F.x, y: F.y, z: F.z, yaw: 0, m: 0, p: 0, n: 0, cor: 0 });
    }
  }

  // ---------------------------------------------------------------- pose helpers for species code

  add(ch: number, v: number): void { this.C[ch] += v; }

  /** Blend one foot to an offset from its home position (metres), in model space or carried by the body. */
  setFoot(i: number, w: number, x: number, y: number, z: number, m = 0, p = 0, body = false, yaw = 0): void {
    const L = this.legs[i], C = this.C, o = FEET + i * FS;
    _t.set(L.hx + x, L.hy + y, L.hz + z);
    let r = 0;
    if (body) {
      const t = C[Ch.PITCH] + (C[Ch.SPIN] ? wrapPi(C[Ch.SPIN]) : 0);
      this.bodyPoint(_t); m -= t; p -= t; r = C[Ch.ROLL]; yaw += C[Ch.YAW];
      if (this.floor) _t.y = Math.max(_t.y, L.hy * 0.85);
    }
    C[o] = mix(C[o], _t.x, w); C[o + 1] = mix(C[o + 1], _t.y, w); C[o + 2] = mix(C[o + 2], _t.z, w);
    C[o + 3] = mix(C[o + 3], m, w); C[o + 4] = mix(C[o + 4], p, w); C[o + 5] = mix(C[o + 5], r, w); C[o + 6] = mix(C[o + 6], yaw ? wrapPi(yaw) : 0, w);
  }

  /** Carry a rest-pose point with the current body channels. */
  bodyPoint(p: Vector3): Vector3 {
    const C = this.C;
    euler(_qa, C[Ch.PITCH] + C[Ch.SPIN], C[Ch.YAW], C[Ch.ROLL]);
    return p.sub(this.center).applyQuaternion(_qa).add(this.center).add(_v2.set(C[Ch.BX], C[Ch.BY], C[Ch.BZ]));
  }

  /** Apply a clip at phase x with weight w; mirrored swaps left and right. */
  play(c: Clip, x: number, w = 1, mirror = false): void {
    const C = this.C, H = this.spec.H, fw = this.footW, fv = this.footV;
    if (c.feet) { fw.fill(0); fv.fill(0); }
    for (let i = 0; i < c.tracks.length; i++) {
      const k = c.tracks[i];
      let y = sampleTrack(k, x) * (k.length ? H : 1);
      if (k.kind === 0) {
        let ch = k.ch;
        if (mirror) {
          if (ch === Ch.ROLL || ch === Ch.YAW || ch === Ch.BX || ch === Ch.BEND || ch === Ch.TWIST || ch === Ch.NECKY || ch === Ch.HEADY || ch === Ch.HEADR || ch === Ch.TAILY) y = -y;
          else if (ch === Ch.SCL) ch = Ch.SCR; else if (ch === Ch.SCR) ch = Ch.SCL;
        }
        C[ch] += y * w;
      } else {
        const f = mirror ? k.foot ^ 1 : k.foot;
        if (k.comp === 5) fw[f] = y; else fv[f * FS + k.comp] = k.comp === 0 ? (mirror ? -y : y) * k.sx : y;
      }
    }
    if (c.feet) for (let f = 0; f < 4; f++) if (fw[f] > 0) this.setFoot(f, fw[f] * w, fv[f * FS], fv[f * FS + 1], fv[f * FS + 2], fv[f * FS + 3], fv[f * FS + 4], c.body);
  }

  // ---------------------------------------------------------------- update

  update(dt: number, v: ActorView): void {
    dt = clamp(dt, 0, 0.1);
    this.time += dt;
    const C = this.C, S = this.spec;
    C.fill(0);
    C[Ch.HANG] = 0;
    const cy = Math.cos(v.yaw), sy = Math.sin(v.yaw);
    const lx = v.vx * cy - v.vz * sy, lz = v.vx * sy + v.vz * cy;
    const k = damp(14, dt), pz = this.lvz;
    this.lvx += (lx - this.lvx) * k; this.lvz += (lz - this.lvz) * k;
    if (dt > 0) this.acc += (clamp((this.lvz - pz) / dt, -14, 14) - this.acc) * damp(7, dt);
    this.turn += (clamp(v.turnRate, -7, 7) - this.turn) * damp(9, dt);
    this.speed = Math.hypot(this.lvx, this.lvz);

    const down = v.mode === 'downed' || v.mode === 'dead';
    const climb = v.mode === 'climb', air = v.mode === 'air' || v.mode === 'fly';
    if (!this.started) { this.plantAll(v); this.px = v.x; this.pz = v.z; }
    if (air && this.lastMode !== 'air') this.airV = v.vy;
    if (!air && this.lastMode === 'air' && v.mode === 'ground') { // touchdown compresses the legs
      this.bodyV += clamp(this.airV, -14, 0) * 0.16 * S.H; this.pitchV += 1.1; this.plantAll(v, true);
    }
    if (air) this.airV = v.vy;
    if (this.lastMode === 'climb' && !climb) this.plantAll(v, true);
    if (climb && this.lastMode !== 'climb') this.climbPlant(v);
    this.lastMode = air ? 'air' : v.mode;

    this.floor = !air && !climb;
    this.again = v.action !== '' && v.action === this.kAction && v.phase < this.kPhase - 0.25; this.kPhase = v.phase; // the same move straight after itself is a new move
    if (this.floor && (v.action !== this.kAction || this.again || v.mode !== this.kMode)) this.replant(v);
    if (climb && v.extra.ride) { if (S.ride) S.ride(this, v); else this.onBack(v); }
    else if (climb) this.climb(dt, v);
    else if (air) this.airborne(v);
    else this.locomotion(dt, v, down);
    this.life(dt, v, down, climb, air);
    if (v.crouch && !climb && !air && !down) this.play(S.crouch, 1);
    const coil = air || climb || down ? 0 : v.extra.coil ?? 0; if (coil > 0.01) { // gathers itself at the edge: haunches under, chin over the drop, eyes on where it will land
      const C = this.C; C[Ch.BY] -= 0.19 * S.H * coil; C[Ch.BZ] -= 0.10 * S.H * coil; C[Ch.PITCH] -= (S.surge ? 0.20 : 0.13) * coil; C[Ch.FLEX] += 0.40 * coil; C[Ch.NECKP] -= 0.24 * coil; C[Ch.HEADP] -= 0.10 * coil; C[Ch.EARP] += 0.15 * coil; C[Ch.TAILP] += 0.30 * coil; C[Ch.SCL] += 0.04 * coil; C[Ch.SCR] += 0.04 * coil;
    }
    if (down && v.action !== 'revive') this.play(S.clips.downed, this.time);
    if (v.action) this.act(v, down);
    if (v.guard && S.clips.guard && v.action === '') this.play(S.clips.guard, 1);

    // any discrete change of state restarts the inertial blend
    const flags = (v.crouch ? 1 : 0) + (v.guard ? 2 : 0), out = this.out, off = this.off;
    if (!this.started) { out.set(C); this.prev.set(C); this.kMode = v.mode; this.kAction = v.action; this.kFlags = flags; this.started = true; }
    if (v.mode !== this.kMode || v.action !== this.kAction || this.again || flags !== this.kFlags) {
      const m0 = this.kMode, a0 = this.kAction;
      this.kMode = v.mode; this.kAction = v.action; this.kFlags = flags;
      for (const c of [Ch.YAW, Ch.SPIN]) { const n = TAU * Math.round((out[c] - C[c]) / TAU); out[c] -= n; this.prev[c] -= n; } // a full turn is no turn: nothing to unwind
      for (let i = 0; i < NCH; i++) { off[i] = out[i] - C[i]; this.vel[i] = dt > 1e-4 ? clamp((out[i] - this.prev[i]) / dt, -12, 12) * 0.6 : 0; }
      this.blendT = 0;
      this.blendD = v.action === 'hit' ? 0.09 : v.mode !== m0 ? (v.extra.over > 0 && m0 !== 'climb' ? 0.16 : climb || m0 === 'climb' ? 0.32 : air ? 0.14 : down ? 0.42 : 0.20)
        : v.action === 'sit' || v.action === 'rest' || a0 === 'sit' || a0 === 'rest' ? 0.55 : v.action === '' ? 0.28 : 0.16;
    }
    this.prev.set(out);
    if (this.blendT < this.blendD) {
      this.blendT = Math.min(this.blendT + dt, this.blendD);
      const T = this.blendD, u = this.blendT / T, h0 = 1 - u * u * (3 - 2 * u), h1 = T * u * (1 - u) * (1 - u);
      for (let i = 0; i < NCH; i++) out[i] = C[i] + off[i] * h0 + this.vel[i] * h1;
    } else out.set(C);
    this.solve(dt, v);
    this.px = v.x; this.pz = v.z;
  }

  private act(v: ActorView, down: boolean): void {
    const S = this.spec, a = v.action;
    if (this.kAction !== a || this.again) { this.actionCount++; this.flip = (this.actionCount & 1) === 0; }
    if (HAUNCH.has(a)) for (const L of this.legs) if (!L.front) L.load = Math.max(L.load, smooth(0.4, 0.8, v.phase));
    if (a === 'plunge') { this.plunge(v, this.kAction !== a || this.again); return; }
    if (S.special?.(this, a, v)) return;
    const c = S.clips[a];
    if (!c) return;
    if (a === 'downed' && down) return;
    this.play(c, v.phase, 1, this.flip && SIDED.has(a));
  }

  // ---------------------------------------------------------------- walking, trotting, running

  private ground(v: ActorView, x: number, z: number): number {
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
    const nx = v.nx * c - v.nz * s, nz = v.nx * s + v.nz * c;
    return clamp(-(nx * x + nz * z) / Math.max(v.ny, 0.35), -0.6, 0.6);
  }

  private plantAll(v: ActorView, keep = false): void {
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
    for (let i = 0; i < 4; i++) {
      const L = this.legs[i], o = FEET + i * FS;
      const x = keep ? clamp(this.out[o], L.hx - 0.25, L.hx + 0.25) : L.hx, z = keep ? clamp(this.out[o + 2], L.hz - this.spec.H * 0.5, L.hz + this.spec.H * 0.5) : L.hz;
      L.wx = v.x + x * c + z * s; L.wz = v.z - x * s + z * c; L.wy = v.y; L.wyaw = v.yaw;
      L.swing = false; L.done = true; L.u = 0;
    }
  }

  /** When control returns from an action, keep feet where the action left them; they then step home instead of sliding. */
  private replant(v: ActorView): void {
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw), O = this.out;
    for (let i = 0; i < 4; i++) {
      const L = this.legs[i], o = FEET + i * FS, x = O[o], z = O[o + 2];
      if (O[o + 1] > L.hy + this.ground(v, x, z) + 0.012 || Math.hypot(x - L.hx, z - L.hz) > 0.75 * this.spec.H) continue;
      if (L.swing && L.u < 0.5) continue;
      L.wx = v.x + x * c + z * s; L.wz = v.z - x * s + z * c; L.swing = false; L.done = L.phase > 0.6;
    }
  }

  private locomotion(dt: number, v: ActorView, still: boolean): void {
    const S = this.spec, C = this.C, G = S.gaits;
    const sp = this.speed, turnV = Math.abs(this.turn) * S.H * 0.42, ve = Math.max(sp, turnV);
    // gait choice with hysteresis
    const v1 = S.v1 * (v.crouch ? 1.4 : 1); // the stalk stays a walk, however quick
    if (this.gait === 0 && sp > v1 * 1.06) this.gait = 1;
    if (this.gait === 1 && sp > S.v2 * 1.05) this.gait = 2;
    if (this.gait === 2 && sp < S.v2 * 0.90) this.gait = 1;
    if (this.gait === 1 && sp < v1 * 0.88) this.gait = 0;
    const back = this.lvz < -0.15;
    this.surgeT -= dt;
    if (S.surge && !back && !v.crouch && this.surgeT < -0.25 && sp < 2 && Math.hypot(v.vx, v.vz) - sp > 1.3) { // away from a standstill: both hind paws still hold the ground and drive, the forepaws are off it first
      this.surgeT = 0.45; this.phase = 0.05; this.gw[0] = this.gw[1] = 0; this.gw[2] = 1; for (let i = 0; i < 4; i++) this.fall[i] = G[2].fall[i];
    }
    if (this.surgeT > 0) this.gait = 2;
    const gi = back ? Math.min(this.gait, 1) : this.gait, g = G[gi], kg = damp(6.5, dt), w = this.gw;
    let duty = 0, stride = 0, liftF = 0, liftH = 0, flick = 0, track = 0;
    for (let i = 0; i < 3; i++) {
      w[i] += ((i === gi ? 1 : 0) - w[i]) * kg;
      duty += w[i] * G[i].duty; stride += w[i] * (G[i].s0 + G[i].s1 * ve); liftF += w[i] * G[i].liftF; liftH += w[i] * G[i].liftH; flick += w[i] * (G[i].flick ?? 0); track += w[i] * (G[i].track ?? TRACK[i]);
    }
    for (let i = 0; i < 4; i++) { let d = g.fall[i] - this.fall[i]; d -= Math.round(d); this.fall[i] = fract(this.fall[i] + d * damp(5.5, dt)); }

    if (Math.hypot(v.x - this.px - v.vx * dt, v.z - this.pz - v.vz * dt) > 1.2) this.plantAll(v); // teleported
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
    const moving = ve > 0.07 && !still;
    let restless = false;
    for (let i = 0; i < 4; i++) {
      const L = this.legs[i];
      const ax = L.wx - v.x, az = L.wz - v.z, mx = ax * c - az * s, mz = ax * s + az * c;
      if (L.swing || Math.hypot(mx - L.hx, mz - L.hz) > S.H * 0.055 || Math.abs(wrapPi(L.wyaw - v.yaw)) > 0.3) restless = true;
    }
    let f = moving ? ve / Math.max(stride, 0.12) : 0;
    if (restless) f = Math.max(f, 0.95 / Math.sqrt(S.H));
    this.phase = fract(this.phase + f * dt);
    const T = f > 0 ? 1 / f : 1, ph = this.phase;
    const amt = sat((ve - 0.05) / (0.45 * S.v1)), fwd = smooth(-0.2, 0.5, this.lvz / Math.max(ve, 0.05));
    // a hind paw meets the ground with the hock trailing well behind it; upright hocks would drive the knees up into the flanks
    const trail = (0.55 * (w[0] + w[1]) + 0.42 * w[2]) * amt * fwd;

    for (let i = 0; i < 4; i++) {
      const L = this.legs[i];
      L.phase = fract(ph - this.fall[i]);
      const st = L.phase < duty;
      if (st && !L.swing) L.done = false;
      // velocity of the ground under this foot, including turning
      const fvx = this.lvx + this.turn * L.hz, fvz = this.lvz - this.turn * L.hx;
      const ax = L.wx - v.x, az = L.wz - v.z;
      let mx = ax * c - az * s, mz = ax * s + az * c, h = 0, m = 0, p = 0;
      const dev = Math.hypot(mx - L.hx, mz - L.hz);
      if (!st && !L.swing && !L.done && !still) {
        if (moving || dev > S.H * 0.045 || Math.abs(wrapPi(L.wyaw - v.yaw)) > 0.22) {
          L.swing = true; L.u = 0; L.sx = L.wx; L.sz = L.wz; L.syaw = L.wyaw; L.tsw = clamp((1 - (this.surgeT > 0 ? Math.max(L.phase, duty) : duty)) * T, 0.13, 0.55);
        } else L.done = true;
      } else if (!L.swing && moving) { // a foot left far behind (sudden start, landing out of step) hurries to catch up
        const vv = fvx * fvx + fvz * fvz, behind = vv > 1e-4 ? -((mx - L.hx) * fvx + (mz - L.hz) * fvz) / Math.sqrt(vv) : 0;
        if (behind > Math.min(Math.sqrt(vv) * duty * T * 0.5, S.maxReach * S.H) + 0.22 * S.H) {
          L.swing = true; L.u = 0; L.sx = L.wx; L.sz = L.wz; L.syaw = L.wyaw;
          L.tsw = clamp((1 - L.phase) * T, 0.14, L.phase > 0.4 * duty ? 0.5 : 0.16); // land in step with the gait again
        }
      }
      if (!L.swing && !still) { // a paw the body has turned away from, or stopped short of, steps straight back under it: the other one of the pair holds meanwhile
        const q = moving && st ? 0.5 - L.phase / duty : 0, ex = mx - L.hx - fvx * q * duty * T, ez = mz - L.hz - fvz * q * duty * T, side = Math.abs(mx - L.hx);
        if ((side > 0.17 * S.H || Math.hypot(ex, ez * 0.6) > (0.30 + 0.9 * this.gw[2] * (1 - sat(Math.abs(this.turn) / 2.5))) * S.H) && !this.legs[i ^ 1].swing) { L.swing = true; L.u = 0; L.sx = L.wx; L.sz = L.wz; L.syaw = L.wyaw; L.tsw = 0.12; }
      }
      if (L.swing) {
        L.u += dt / L.tsw;
        const u = Math.min(L.u, 1), left = (1 - u) * L.tsw;
        const ahead = duty * T * 0.5;
        let ox = fvx * ahead, oz = fvz * ahead;
        const r = Math.hypot(ox, oz), mr = S.maxReach * S.H;
        if (r > mr) { ox *= mr / r; oz *= mr / r; }
        // where home will be when the foot lands
        const ang = v.yaw + this.turn * left, ca = Math.cos(ang), sa = Math.sin(ang);
        const tx = L.hx * (1 - track * mix(1, fwd * amt, sat(track * 3))) + ox, tz = L.hz + oz + (L.front ? (S.foreReach ?? 0.06) * S.H * amt * fwd * (1 - w[2]) : 0); // forelimbs work a little ahead of where they stand
        const gx = v.x + v.vx * left + tx * ca + tz * sa, gz = v.z + v.vz * left - tx * sa + tz * ca;
        const e = u * u * (3 - 2 * u), e2 = mix(mix(e, u * u * u * (u * (6 * u - 15) + 10), 0.5), u, 0.30 * w[2] * smooth(0.45, 1, u)); // a running paw is still travelling when it touches down
        const wx = mix(L.sx, gx, e2), wz = mix(L.sz, gz, e2);
        const bx = wx - v.x, bz = wz - v.z;
        mx = bx * c - bz * s; mz = bx * s + bz * c;
        const over = mz - (L.hz + Math.max(oz, 0)), room = 0.10 * S.H; // no reaching past where it is about to land
        if (over > 0) mz -= (over - room * (1 - Math.exp(-over / room))) * smooth(0.25, 0.60, u);
        const lift = (L.front ? liftF : liftH) * (0.35 + 0.65 * Math.max(amt, moving ? 0.25 : 0));
        h = lift * 1.18 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.84)), 1.25);
        const gk = (0.55 + 0.35 * w[1] + 0.95 * w[2] + flick) * (0.4 + 0.6 * amt), keep = 1 - smooth(0, 0.35, u);
        if (L.front) m = 1.45 * (gk - 0.40 * w[2] * amt) * bump(u, 0.36) - 0.20 * smooth(0.72, 1, u) * (1 - smooth(0.94, 1, u)) * (0.3 + w[1] + w[2]) + L.m0 * keep;
        else m = 0.55 * gk * bump(u, 0.24) - trail * smooth(0.24, 0.86, u) + L.m0 * keep;
        p = (L.front ? 1.60 : 1.05) * gk * bump(u, 0.27) - 0.34 * smooth(0.60, 0.88, u) * (1 - smooth(0.90, 1, u)) * (0.4 + 0.6 * amt);
        L.wyaw = mix(L.syaw, L.syaw + wrapPi(ang - L.syaw), e);
        L.load = Math.max(0, L.load - dt * 12);
        if (L.u >= 0.999) { L.swing = false; L.done = true; L.wx = wx; L.wz = wz; L.wyaw = ang; h = 0; m = L.front ? 0 : -trail; p = 0; }
      } else {
        // push-off: heel rises over the planted toes in late stance
        // (a foot that landed a frame or two before its stance begins must not push off again)
        const q = moving && (st || !L.done) ? sat(L.phase / duty) : 0;
        m = L.m0 = (L.front ? 0.62 : 0.40) * smooth(L.front ? 0.45 : 0.55, 1, q) * amt * (0.8 + 0.3 * w[2]);
        if (!L.front) m -= trail * (1 - smooth(0, 0.62, q));
        L.load = Math.min(1, L.load + dt * 14);
      }
      { // legs do not straddle: whipping round, a paw skids along rather than being left out to the side
        const most = 0.20 * S.H + Math.abs(this.lvx) * duty * T * 0.5, x = clamp(mx, L.hx - most, L.hx + most);
        if (x !== mx) { if (!L.swing) { L.wx += (x - mx) * c; L.wz -= (x - mx) * s; } mx = x; }
      }
      L.x = mx; L.z = mz; L.y = L.hy + this.ground(v, mx, mz) + h; L.yaw = wrapPi(L.wyaw - v.yaw); L.m = m; L.p = p;
      const o = FEET + i * FS;
      C[o] = L.x; C[o + 1] = L.y; C[o + 2] = L.z; C[o + 3] = L.m; C[o + 4] = L.p;
    }

    // body waves, blended by gait weight
    const wob = moving ? amt : 0;
    for (let i = 0; i < 3; i++) {
      const q = G[i], a = w[i] * wob, b = i === 2 ? a * mix(S.lope ?? 1, 1, sat((ve - S.v2) / 4)) : a;
      if (a < 0.004) continue;
      C[Ch.BY] += b * (q.bob1 * Math.cos(TAU * (ph - q.bob1p)) + q.bob2 * Math.cos(2 * TAU * (ph - q.bob2p))) + a * q.body;
      C[Ch.PITCH] += b * (q.pitch1 * Math.cos(TAU * (ph - q.pitch1p)) + q.pitch2 * Math.cos(2 * TAU * (ph - q.pitch2p)));
      C[Ch.FLEX] += b * q.flex1 * Math.cos(TAU * (ph - q.flex1p));
      C[Ch.ROLL] += a * q.roll * Math.cos(TAU * (ph - q.rollp));
      C[Ch.BX] += a * q.sway * Math.cos(TAU * (ph - q.rollp));
      C[Ch.BEND] += a * q.bend * Math.cos(TAU * (ph - q.bendp));
      C[Ch.FLEX] += a * (q.arch ?? 0); C[Ch.PITCH] -= a * (q.rump ?? 0); C[Ch.NECKP] += a * q.neck; C[Ch.HEADP] += a * q.head; C[Ch.TAILP] += a * q.tail; C[Ch.TAILC] += a * (q.tailc ?? 0);
      C[Ch.HEADP] -= b * 0.35 * q.pitch1 * Math.cos(TAU * (ph - q.pitch1p - 0.06));
      // the head nods with the shoulders, and swings back against the curve of the spine so the eyes stay on the way ahead
      const nod = a * ((q.nod1 ?? 0) * Math.cos(TAU * (ph - (q.nod1p ?? 0))) + (q.nod2 ?? 0) * Math.cos(2 * TAU * (ph - (q.nod2p ?? 0))));
      C[Ch.NECKP] += nod; C[Ch.HEADP] -= nod * 0.7;
      C[Ch.NECKY] -= a * q.bend * 0.42 * Math.cos(TAU * (ph - q.bendp));
      C[Ch.TWIST] += a * (q.twist ?? 0) * Math.cos(TAU * (ph - (q.twistp ?? 0)));
    }
    // shoulder blades: pushed up by the loaded limb, dropping as it swings
    C[Ch.SCL] += (S.scapRise * this.legs[0].load * (0.35 + 0.65 * this.scapWave(0, duty)) - S.scapSwing * (1 - this.legs[0].load)) * (0.08 + 0.92 * wob);
    C[Ch.SCR] += (S.scapRise * this.legs[1].load * (0.35 + 0.65 * this.scapWave(1, duty)) - S.scapSwing * (1 - this.legs[1].load)) * (0.08 + 0.92 * wob);
    // slope, turning and acceleration
    const run = sat(sp / S.v2);
    const px = this.ground(v, 0, this.rp[B.chest].z), pz = this.ground(v, 0, this.rp[B.hips].z);
    C[Ch.PITCH] += Math.atan2(px - pz, this.rp[B.chest].z - this.rp[B.hips].z) * 0.92 + (this.acc > 0 || !S.surge ? clamp(this.acc * 0.010, -0.10, 0.11) * (S.surge ?? 1) : clamp(this.acc * 0.006, -0.06, 0));
    if (S.surge) { const br = sat(-this.acc / 12) * smooth(0.3, 2, sp); C[Ch.FLEX] += 0.20 * br; C[Ch.BY] -= 0.06 * S.H * br; C[Ch.NECKP] += 0.10 * br; C[Ch.BY] -= 0.05 * S.H * sat(this.acc / 12); }
    C[Ch.ROLL] += Math.atan2(this.ground(v, 0.1, 0) - this.ground(v, -0.1, 0), 0.2) * 0.45;
    C[Ch.ROLL] -= clamp(this.turn * sp * 0.030, -0.34, 0.34);
    C[Ch.BY] -= Math.abs(this.turn) * run * 0.012 + clamp(-this.acc, 0, 10) * 0.004 * S.H;
    { const u = S.supple ?? 1; C[Ch.BEND] += clamp(this.turn * 0.085, -0.30, 0.30) * u; C[Ch.TWIST] -= clamp(this.turn * sp * 0.012, -0.14, 0.14) * (u - 1); }
    C[Ch.NECKY] += clamp(this.turn * 0.11, -0.42, 0.42);
    C[Ch.HEADR] += clamp(this.turn * 0.02, -0.12, 0.12);
  }

  private scapWave(i: number, duty: number): number {
    const L = this.legs[i];
    return L.swing ? 0 : Math.sin(Math.PI * sat(L.phase / duty));
  }

  // ---------------------------------------------------------------- in the air

  private airborne(v: ActorView): void {
    const C = this.C, S = this.spec, H = S.H;
    for (let i = 0; i < 4; i++) {
      const L = this.legs[i], o = FEET + i * FS;
      C[o] = L.hx; C[o + 1] = L.hy; C[o + 2] = L.hz; C[o + 3] = 0; C[o + 4] = 0; L.load = 0; L.swing = false; L.done = true;
      L.yaw = 0;
    }
    if (S.air) { S.air(this, v); return; }
    const up = smooth(0, 4.5, v.vy), dn = smooth(0, 5.5, -v.vy), mid = 1 - Math.max(up, dn);
    C[Ch.PITCH] += 0.42 * up - 0.34 * dn + 0.04 * mid;
    C[Ch.FLEX] += -0.42 * up + 0.30 * mid + 0.10 * dn;
    C[Ch.NECKP] += -0.05 * up + 0.26 * dn; C[Ch.HEADP] += -0.18 * up + 0.10 * dn;
    C[Ch.TAILP] += 0.35 * up + 0.95 * dn + 0.55 * mid; C[Ch.EARP] += 0.12;
    C[Ch.BY] += 0.05 * H;
    { const deep = smooth(5.5, 11, -v.vy); C[Ch.PITCH] -= 0.20 * deep; C[Ch.NECKP] += 0.16 * deep; C[Ch.FLEX] += 0.14 * deep; } // a long way down: forepaws first
    for (let i = 0; i < 2; i++) {
      const s = i ? 0.02 : -0.02; // legs never move as one
      this.setFoot(i, 1, 0, (0.26 * up + 0.24 * mid + 0.02 * dn) * H, (0.30 * up + 0.10 * mid + 0.36 * dn + s) * H, 1.35 * up + 1.5 * mid - 0.25 * dn, 1.7 * up + 1.9 * mid + 0.15 * dn, true);
      this.setFoot(i + 2, 1, 0, (0.05 * up + 0.22 * mid + 0.16 * dn) * H, (-0.52 * up - 0.02 * mid + 0.24 * dn - s) * H, 0.95 * up + 0.35 * mid - 0.1 * dn, 1.5 * up + 0.8 * mid + 0.3 * dn, true);
    }
  }

  /**
   * Down from a height: one forepaw after the other takes the weight, the chest sinks between the shoulder blades, the back folds and
   * the hind paws come down ahead of where the forepaws stood; from there it uncoils into the next stride. Paws stay where they touch.
   */
  private plunge(v: ActorView, fresh: boolean): void {
    const C = this.C, S = this.spec, H = S.H, t = v.phase, c = Math.cos(v.yaw), s = Math.sin(v.yaw), lead = this.actionCount & 1;
    const key = (a: number[]): number => { let i = 2; while (i < a.length - 2 && t > a[i]) i += 2; const k = smooth(a[i - 2], a[i], t); return mix(a[i - 1], a[i + 1], k); };
    if (fresh) this.fell = 0.45 + 0.55 * smooth(3.5, 7.5, -this.airV); const f = this.fell;
    C[Ch.PITCH] += f * key([0, -0.62, 0.20, -0.40, 0.44, 0.0, 0.64, 0.10, 1, 0]); C[Ch.BY] += f * H * key([0, 0.10, 0.22, -0.05, 0.44, -0.14, 0.72, -0.05, 1, 0]); C[Ch.BZ] += H * key([0, 0, 0.3, 0.05, 0.7, -0.03, 1, 0]);
    C[Ch.FLEX] += f * key([0, 0.02, 0.22, 0.16, 0.44, 0.56, 0.72, 0.10, 0.86, -0.10, 1, 0]); C[Ch.NECKP] += f * key([0, 0.14, 0.20, 0.42, 0.5, 0.04, 1, 0]); C[Ch.HEADP] += f * key([0, 0.05, 0.20, 0.12, 0.6, 0.02, 1, 0]);
    C[Ch.TAILP] += f * key([0, 0.80, 0.3, 0.55, 0.7, 0.10, 1, 0]); C[Ch.TAILC] += key([0, -0.05, 0.5, -0.03, 1, 0]); C[Ch.EARP] += key([0, 0.35, 0.5, 0.25, 1, 0]); const sc = 0.055 * key([0, 0, 0.16, 1, 0.45, 1, 0.7, 0, 1, 0]); C[Ch.SCL] += sc; C[Ch.SCR] += sc; C[Ch.ROLL] += (lead ? 1 : -1) * key([0, 0.05, 0.2, -0.04, 0.5, 0, 1, 0]);
    for (let i = 0; i < 4; i++) {
      const L = this.legs[i], o = FEET + i * FS, first = (i & 1) === lead;
      if (fresh) { const z = L.front ? clamp(this.out[o + 2], L.hz + 0.18 * H, L.hz + 0.44 * H) + (first ? 0 : 0.12 * H) : 1e9; L.sx = v.x + this.out[o] * c + z * s; L.sz = v.z - this.out[o] * s + z * c; L.sy = this.out[o + 1]; }
      let x: number, y: number, z: number, m = 0, p = 0, load = 1;
      if (L.front) {
        const rx = (L.sx - v.x) * c - (L.sz - v.z) * s, rz = Math.max((L.sx - v.x) * s + (L.sz - v.z) * c, L.hz - 0.42 * H), a = first ? 0.46 : 0.56, b = smooth(a, a + 0.34, t), down = smooth(0, first ? 0.05 : 0.14, t);
        const tz = L.hz + 0.20 * H * (1 - t); x = mix(rx, L.hx, b); z = mix(rz, tz, b); y = mix(Math.max(L.sy, L.hy), L.hy + this.ground(v, x, z), down) + Math.sin(Math.PI * b) * 0.13 * H;
        m = -0.15 * (1 - down) + 0.55 * smooth(a - 0.22, a, t) * (1 - b) + 1.1 * bump(b, 0.4); p = -0.45 * (1 - down) + 1.3 * bump(b, 0.35); load = down * (1 - Math.sin(Math.PI * b));
      } else {
        const tl = first ? 0.40 : 0.47, b = smooth(0.04, tl, t), tz = L.hz + (first ? 0.42 : 0.34) * H;
        if (t < tl || L.sz > 1e8) { x = mix(L.hx * 0.8, L.hx * 1.15, b); z = mix(L.hz + 0.10 * H, tz, b); y = L.hy + mix(0.36, 0, smooth(0.35, 1, b)) * H + this.ground(v, x, z); m = mix(0.55, -0.42, b); p = mix(1.0, -0.2, b); load = 0; if (t >= tl) { L.sx = v.x + x * c + z * s; L.sz = v.z - x * s + z * c; } }
        else { x = (L.sx - v.x) * c - (L.sz - v.z) * s; z = Math.max((L.sx - v.x) * s + (L.sz - v.z) * c, L.hz - 0.5 * H); y = L.hy + this.ground(v, x, z); m = mix(-0.42, 0.25, smooth(0.5, 1, t)); }
      }
      C[o] = x; C[o + 1] = y; C[o + 2] = z; C[o + 3] = m; C[o + 4] = p; C[o + 5] = 0; C[o + 6] = 0; L.load = load; L.yaw = 0;
    }
  }

  // ---------------------------------------------------------------- on somebody's back
  /** Holds on with all fours, body against the back, and tears at it with one forepaw after the other. The root goes with the back; `extra.rideT` is the time on it, in seconds. */
  private onBack(v: ActorView): void {
    const S = this.spec, C = this.C, H = S.H, t = v.extra.rideT ?? 0, wall = S.wallZ; let rake = 0, side = 0, bite = 0;
    for (let i = 0; i < 4; i++) { const b = 0.2 + 0.35 * i, k = Math.max(0, 1 - Math.abs(t - b - 0.02) / 0.17); if (k > rake) { rake = k; side = i & 1 ? 1 : -1; } bite = Math.max(bite, Math.max(0, 1 - Math.abs(t - b - 0.05) / 0.13)); }
    const land = Math.exp(-t * 9), sh = Math.sin(t * 7.5 + 0.6), tw = Math.sin(t * 15);
    C[Ch.PITCH] = HALF_PI - 0.20 - 0.16 * bite - 0.25 * land; C[Ch.BY] = S.climbHeight - this.center.y - 0.09 * H * land + 0.03 * H * sh; C[Ch.BZ] = wall - S.climbHug * 0.86 - this.center.z - 0.05 * H * rake; C[Ch.YAW] = 0; C[Ch.BX] = 0.035 * H * sh;
    C[Ch.FLEX] = 0.16 + 0.22 * land + 0.10 * tw * 0.4; C[Ch.BEND] = 0.13 * sh - 0.10 * side * rake; C[Ch.ROLL] = 0.10 * sh + 0.12 * side * rake; C[Ch.TWIST] += 0.14 * side * rake;
    C[Ch.NECKP] = 0.30 - 0.62 * bite; C[Ch.HEADP] = 0.10 - 0.34 * bite; C[Ch.HEADR] = 0.24 * sh * bite; C[Ch.NECKY] = -0.18 * side * rake; C[Ch.JAW] = Math.max(0.35, 1 - 0.9 * smooth(0.55, 1, bite)); C[Ch.EARP] = 0.95; C[Ch.LID] = 0.3;
    C[Ch.TAILP] = 0.75 + 0.35 * sh; C[Ch.TAILY] = 0.5 * Math.sin(t * 6); C[Ch.TAILC] = 0.05; C[Ch.HANG] = 0.7;
    for (let i = 0; i < 4; i++) {
      const L = this.legs[i], o = FEET + i * FS, x = L.side * (L.front ? 0.27 : 0.24) * H, y = this.climbHomeY(L); let ax = 0, ay = 0, az = 0;
      if (L.front) { let k = 0, u = 0; for (let n = 0; n < 4; n++) if ((n & 1 ? 1 : -1) === L.side) { const d = t - (0.2 + 0.35 * n); if (d > -0.17 && d < 0.17) { k = Math.cos((d / 0.17) * HALF_PI); u = d; } } const cut = smooth(-0.05, 0.05, u); ax = -L.side * 0.22 * H * k * cut; ay = (0.34 * (1 - cut) - 0.34 * cut) * H * k; az = -0.42 * H * k * (1 - cut); }
      else { const push = 0.05 * H * Math.sin(t * 9 + i * 2); ay = push - 0.06 * H * land; }
      C[o] = x + ax; C[o + 1] = y + ay; C[o + 2] = wall + 0.02 * H + az; C[o + 3] = -HALF_PI - (L.front ? 0.75 : 0.60) + (az ? 0.8 : 0); C[o + 4] = -HALF_PI + 0.12 + (az ? 0.5 : 0); L.load = 1; L.swing = false; L.done = true;
    }
    C[Ch.SCL] += 0.03; C[Ch.SCR] += 0.03;
  }

  // ---------------------------------------------------------------- climbing a vertical wall in front of the root

  /** Which log each paw holds. Climbing steadily, left and right take turns, a forepaw with the hind paw of the other side; in a hurry both forepaws reach together and both hind paws push half a bound later. */
  private grip(L: Leg, v: ActorView): { home: number; first: number; gap: number } {
    const gap = LOG_GAP * (v.extra.lh || 1), f = this.climbHomeY(this.legs[0]), h = this.climbHomeY(this.legs[2]), k = Math.round((f - h) / gap), d = (k * gap - f + h) / 2;
    const other = (L.side < 0) !== !L.front; return { home: L.front ? f + d : h - d, first: this.bound ? (L.front ? 0 : (k + 1) & 1) : L.front ? (other ? 1 : 0) : (k & 1) ^ (other ? 1 : 0), gap };
  }
  private climbPlant(v: ActorView): void {
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw), S = this.spec, wz = v.extra.wall ?? S.wallZ;
    this.climbN = 0; this.goneOver = false;
    for (const L of this.legs) {
      const g = this.grip(L, v), x = L.side * (L.front ? 0.29 : 0.31) * S.H; L.n = Math.round((v.y - (v.extra.ly || 0) + g.home - LOGS[0] * (v.extra.lh || 1) - g.first * g.gap) / (2 * g.gap));
      L.wx = v.x + x * c + wz * s; L.wz = v.z - x * s + wz * c; L.wy = this.logY(L, v, g.first); L.swing = false; L.done = true;
    }
  }
  private logY(L: Leg, v: ActorView, first: number): number { const i = 2 * L.n + first, k = v.extra.lh || 1, b = v.extra.ly || 0; return i < 0 ? b + 0.04 : Math.min(b + logAt(i) * k + 0.03, (v.extra.lt || 1e9) - 0.06); }

  private climbHomeY(L: Leg): number {
    const z = this.rp[L.b1].z - this.center.z, l = L.l1 + L.l2;
    return this.spec.climbHeight + z + (L.front ? 0.60 : -0.58) * l;
  }

  /** Up the timbers in bounds: both forepaws reach, the back gathers, both hind paws are set and drive the body up. Every paw stays on the log it has taken until the body has gone past. */
  private climb(dt: number, v: ActorView): void {
    const S = this.spec, C = this.C, H = S.H, wall = v.extra.wall ?? S.wallZ, vy = v.vy;
    if (v.extra.over > 0) { this.clamber(v); return; }
    if (Math.abs(vy) > 3.35) this.bound = true; else if (Math.abs(vy) < 2.95) this.bound = false;
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw), g0 = this.grip(this.legs[0], v), D = 2 * g0.gap, rel = v.y - (v.extra.ly || 0), go = sat(Math.abs(vy) / 1.6);
    const ph = (rel + g0.home - LOGS[0] * (v.extra.lh || 1)) / D, w = TAU * ph; // whole numbers: the left forepaw is level with where it works best
    this.climbN += (go - this.climbN) * damp(9, dt); this.climbB += ((this.bound ? 1 : 0) - this.climbB) * damp(9, dt); const k = this.climbN * this.climbB, h = this.climbN * (1 - this.climbB), q = Math.sin(w), q2 = Math.cos(2 * w);
    // hand over hand: the shoulder of the reaching limb goes up with it, the hips the other way, and the whole back swings like a snake between them
    C[Ch.PITCH] = HALF_PI - 0.13 - 0.10 * k * Math.cos(w - 2.4) - 0.035 * h * q2;
    C[Ch.BY] = S.climbHeight - this.center.y + 0.045 * H * k * Math.sin(w + 0.5) + 0.022 * H * h * Math.sin(2 * w + 0.4);
    C[Ch.BZ] = wall - S.climbHug - this.center.z - 0.05 * H * k * (0.5 - 0.5 * Math.cos(w - 2.6)) - 0.02 * H * h * (1 + q2);
    C[Ch.BX] += 0.055 * H * h * q; C[Ch.YAW] = 0;
    C[Ch.FLEX] = 0.10 + 0.40 * k * Math.cos(w - 0.6) + 0.10 * h * q2;
    C[Ch.BEND] = -clamp(this.lvx * 0.14, -0.28, 0.28) + 0.05 * k * Math.sin(w / 2) + 0.34 * h * q;
    C[Ch.ROLL] = 0.05 * k * Math.sin(w / 2) + 0.13 * h * q; C[Ch.TWIST] += 0.20 * h * q;
    C[Ch.NECKP] = 0.20 - 0.14 * k * Math.cos(w - 0.6); C[Ch.NECKY] -= 0.24 * h * q; C[Ch.HEADP] = -0.02 - 0.10 * k * Math.cos(w - 0.9) + (vy < -0.3 ? -0.25 : 0);
    C[Ch.TAILP] = 0.42 + 0.30 * k * Math.sin(w - 0.4); C[Ch.TAILY] += 0.20 * h * Math.sin(w - 1.1); C[Ch.TAILC] = 0.02; C[Ch.HANG] = 1; C[Ch.EARP] += 0.10 * Math.max(k, h);
    for (let i = 0; i < 4; i++) {
      const L = this.legs[i], o = FEET + i * FS, g = this.grip(L, v), duty = L.front ? 0.54 : 0.50, x = L.side * (L.front ? 0.29 : 0.31) * H, late = (i === 1 ? 0.06 : i === 2 ? 0.045 : 0) * (this.bound ? 1 : 0.5);
      const at = (rel + g.home - LOGS[0] * (v.extra.lh || 1) - g.first * g.gap) / D - late * Math.sign(vy); // body height in bounds, 0 at the middle of the hold n = 0
      const ax0 = L.wx - v.x, az0 = L.wz - v.z, side = ax0 * c - az0 * s - x;
      if (!L.swing) {
        const n = vy > 0.15 ? Math.max(L.n, Math.ceil(at - duty / 2)) : vy < -0.15 ? Math.min(L.n, Math.floor(at + duty / 2)) : Math.abs(at - L.n) > 0.56 ? Math.round(at) : L.n, drift = Math.abs(side) > 0.17 * H && !this.legs[i ^ 1].swing;
        if (n !== L.n || drift) { L.n = n; L.swing = true; L.u = 0; L.sx = L.wx; L.sy = L.wy; L.sz = L.wz; L.tsw = clamp(((1 - duty) * D) / Math.max(Math.abs(vy), 0.6), 0.1, 0.26); }
      }
      let lift = 0, m = -HALF_PI - (L.front ? 0.75 : 0.60), p = -HALF_PI + 0.12;
      if (L.swing) {
        L.u += dt / L.tsw;
        const u = Math.min(L.u, 1), e = u * u * (3 - 2 * u), tx = x + clamp(this.lvx * 0.12, -0.16, 0.16) * H, ty = this.logY(L, v, g.first);
        L.wx = mix(L.sx, v.x + tx * c + wall * s, e); L.wz = mix(L.sz, v.z - tx * s + wall * c, e); L.wy = mix(L.sy, ty, e) + Math.sin(Math.PI * u) * 0.05 * H;
        lift = Math.sin(Math.PI * u) * (L.front ? 0.20 : 0.13) * H; m += (L.front ? 0.9 : 0.5) * bump(u, 0.4); p += 0.9 * bump(u, 0.3) - 0.4 * smooth(0.6, 0.95, u) * (1 - smooth(0.95, 1, u));
        L.load = Math.max(0, L.load - dt * 12); if (u >= 1) { L.swing = false; L.done = true; L.wy = ty; }
      } else L.load = Math.min(1, L.load + dt * 12);
      const ax = L.wx - v.x, az = L.wz - v.z; L.yaw = 0;
      C[o] = clamp(ax * c - az * s, x - 0.35 * H, x + 0.35 * H); C[o + 1] = clamp(L.wy - v.y, g.home - 0.66 * H, g.home + 0.66 * H); C[o + 2] = wall - 0.045 * H - lift; C[o + 3] = m; C[o + 4] = p;
    }
    C[Ch.SCL] += S.scapRise * this.legs[0].load * (k + h); C[Ch.SCR] += S.scapRise * this.legs[1].load * (k + h);
  }

  /** Over an edge: the forepaws hook it and pull, the hind paws push off the wall, come up under the belly onto the edge and carry the body on. `extra.over` runs 0..1, `steep` says how upright it begins. */
  private clamber(v: ActorView): void {
    const S = this.spec, C = this.C, H = S.H, t = v.extra.over, st = v.extra.steep ?? 1, c = Math.cos(v.yaw), s = Math.sin(v.yaw), lx = (v.extra.lx - v.x) * c - (v.extra.lz - v.z) * s, lz = (v.extra.lx - v.x) * s + (v.extra.lz - v.z) * c, ly = v.extra.ly - v.y;
    if (!this.goneOver) { this.goneOver = true; for (let i = 0; i < 4; i++) { const L = this.legs[i], o = FEET + i * FS, up = st > 0.9; // where the paws are as it begins
      const x = up ? C[o] || this.out[o] : L.side * 0.2 * H, y = up ? this.out[o + 1] : L.front ? ly : Math.max(0.12 * H, ly - 0.75 * H), z = up ? this.out[o + 2] : L.front ? lz + 0.02 : lz - 0.03; L.sx = v.x + (up ? this.out[o] : x) * c + z * s; L.sz = v.z - (up ? this.out[o] : x) * s + z * c; L.sy = v.y + y; } }
    const pitch0 = mix(0.55, HALF_PI - 0.13, st), up = 1 - smooth(0.18, 0.86, t), hang = 1 - smooth(0.05, 0.8, t);
    C[Ch.PITCH] += pitch0 * up - 0.10 * bump(sat((t - 0.62) / 0.38), 0.5); C[Ch.BY] += (S.climbHeight - this.center.y) * mix(0.2, 1, st) * hang + 0.05 * H * bump(sat(t / 0.9), 0.55); C[Ch.BZ] += (S.wallZ - S.climbHug - this.center.z) * st * hang - (st < 0.9 ? 0.30 * H * (1 - smooth(0.05, 0.5, t)) : 0); // the head stays out of the rock until it is above it
    C[Ch.FLEX] += -0.22 * bump(sat(t / 0.4), 0.5) + 0.46 * bump(sat((t - 0.25) / 0.6), 0.5); C[Ch.NECKP] += 0.18 * up - 0.12 * bump(t, 0.6); C[Ch.HEADP] += -0.28 * up; C[Ch.TAILP] += 0.5 * bump(t, 0.5); C[Ch.EARP] += 0.12 * (1 - t); C[Ch.HANG] = up;
    for (let i = 0; i < 4; i++) {
      const L = this.legs[i], o = FEET + i * FS, d = (i === 1 || i === 2 ? 0.07 : 0), x0 = (L.sx - v.x) * c - (L.sz - v.z) * s, z0 = (L.sx - v.x) * s + (L.sz - v.z) * c, y0 = L.sy - v.y;
      // from the wall to the edge, from there to where it will stand
      const a = L.front ? smooth(0.06 + d, 0.30 + d, t) : smooth(0.34 + d, 0.60 + d, t), b = L.front ? smooth(0.56 + d, 0.80 + d, t) : smooth(0.70 + d, 0.93 + d, t), ex = lx + L.side * (L.front ? 0.17 : 0.2) * H, ez = lz + (L.front ? 0.16 : 0.03) * H, ey = ly + L.hy;
      const x = mix(mix(x0, ex, a), L.hx, b), y = mix(mix(y0, ey, a), L.hy, b) + (Math.sin(Math.PI * a) * (1 - b) * 0.12 + Math.sin(Math.PI * b) * 0.14) * H, z = mix(mix(z0, ez, a), L.hz, b) - Math.sin(Math.PI * a) * (1 - b) * 0.10 * H, w = (1 - a) * (st > 0.9 ? 1 : 0.7);
      C[o] = x; C[o + 1] = y; C[o + 2] = z; C[o + 3] = (-HALF_PI - (L.front ? 0.75 : 0.6)) * w + (L.front ? 0.9 : 0.7) * (bump(a, 0.5) + bump(b, 0.45)) * (1 - w); C[o + 4] = (-HALF_PI + 0.12) * w + 0.9 * bump(b, 0.35); L.yaw = 0; L.swing = false; L.done = true; L.load = a > 0.98 || b > 0.98 ? 1 : 0.4;
    }
  }

  // ---------------------------------------------------------------- breathing, looking, ears, blinking

  private life(dt: number, v: ActorView, down: boolean, climb: boolean, air: boolean): void {
    const C = this.C, S = this.spec, t = this.time, R = this.rnd;
    const calm = 1 - sat((this.speed + Math.abs(this.turn) * 0.35) / (S.v1 * 0.8)), busy = v.action !== '' && v.action !== 'rest' && v.action !== 'sit';
    const effort = sat(this.speed / (S.v2 * 1.6));
    C[Ch.BREATH] += Math.sin(t * TAU * S.breathRate * (1 + (down ? 0.35 : 0))) * S.breath * (1 + 0.4 * effort) * (down ? 1.8 : 1);
    if (!down) C[Ch.BY] += Math.sin(t * TAU * S.breathRate - 0.5) * 0.0035 * S.H * calm;
    C[Ch.NECKP] += S.neckRest + Math.sin(t * TAU * S.breathRate - 1.1) * 0.012 * calm + 0.10 * (v.alert - 0.3) * (climb ? 0 : 1);
    C[Ch.HEADP] += S.headRest;

    // slow weight shifts, sometimes easing one hind leg
    if (!climb && !air && !down && !busy) {
      const sw = Math.sin(t * 0.43) * 0.6 + Math.sin(t * 0.171 + 1.3) * 0.4, w = calm * S.idleSway;
      C[Ch.BX] += sw * 0.022 * S.H * w; C[Ch.ROLL] -= sw * 0.018 * w; C[Ch.BEND] += Math.sin(t * 0.21 + 0.7) * 0.05 * w;
      const want = calm > 0.95 && v.alert < 0.5 && Math.abs(sw) > 0.45 ? 1 : 0;
      if (want && this.restW < 0.02) this.restHind = sw > 0 ? 3 : 2;
      this.restW += (want - this.restW) * damp(want ? 1.8 : 5, dt);
      if (this.restW > 0.01 && v.action === '') {
        const L = this.legs[this.restHind], w2 = smooth(0, 1, this.restW) * calm;
        this.setFoot(this.restHind, w2 * 0.9, 0, (0.012 + 0.14 * w2 * (1 - w2)) * S.H + L.y - L.hy, 0.07 * S.H, 0.30, 0.34);
        C[Ch.ROLL] += (this.restHind === 2 ? 1 : -1) * 0.022 * w2;
      }
    } else this.restW *= 1 - damp(8, dt);

    // look target or idle glances
    let ty = 0, tp = 0, wl = 0;
    const loose = !down && (!busy || v.action === 'interact');
    if (v.look && loose) {
      const c = Math.cos(v.yaw), s = Math.sin(v.yaw), dx = v.look.x - v.x, dz = v.look.z - v.z;
      const mx = dx * c - dz * s, mz = dx * s + dz * c - this.rp[B.neck1].z, my = v.look.y - v.y - this.rp[B.head].y;
      const yaw = Math.atan2(mx, mz);
      wl = 1 - smooth(1.9, 2.8, Math.abs(yaw));
      ty = clamp(yaw, -1.25, 1.25) * wl; tp = clamp(Math.atan2(my, Math.max(Math.hypot(mx, mz), 0.25)), -0.75, 0.7) * wl;
      if (climb) { ty *= 0.4; tp = 0; }
    } else if (loose) {
      this.glanceT -= dt;
      if (this.glanceT < 0) {
        this.glanceT = R.range(1.6, 5.5) * (1 - 0.4 * v.alert);
        const go = R.next() < 0.65 ? 1 : 0;
        this.glanceY = go * R.range(-0.75, 0.75); this.glanceP = go * R.range(-0.16, 0.14);
      }
      ty = this.glanceY * calm * (climb ? 0.3 : 1); tp = this.glanceP * calm;
    }
    // critically damped head motion
    const om = v.look ? 9 : 5.5, n = Math.max(1, Math.ceil(dt * 90)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.lookYv += (om * om * (ty - this.lookY) - 2 * om * this.lookYv) * h; this.lookY += this.lookYv * h;
      this.lookPv += (om * om * (tp - this.lookP) - 2 * om * this.lookPv) * h; this.lookP += this.lookPv * h;
    }
    C[Ch.NECKY] += this.lookY * 0.50; C[Ch.HEADY] += this.lookY * 0.50; C[Ch.HEADR] -= this.lookY * 0.10;
    C[Ch.NECKP] += this.lookP * 0.42; C[Ch.HEADP] += this.lookP * 0.58;

    // ears stand up at rest and on the move, prick when alert, lie back only when badly hurt; hits and attacks flatten them below
    C[Ch.EARP] += -0.10 * v.alert - 0.05 * sat(this.speed) + 0.09 * effort + (down ? 0.45 : 0.40 * (1 - smooth(0.12, 0.35, v.hp)));
    this.earT -= dt;
    if (this.earT < 0) { this.earT = R.range(0.9, 4.5); this.earSide = R.next() < 0.5 ? 0 : 1; this.earK = 1; }
    this.earK = Math.max(0, this.earK - dt * 5.5);

    // blinking; injured animals squint
    this.blinkT -= dt;
    if (this.blinkT < 0) { this.blinkT = R.next() < 0.2 ? 0.25 : R.range(1.8, 5.2); this.blink = 1; }
    this.blink = Math.max(0, this.blink - dt / 0.17);
    C[Ch.LID] += Math.sin(Math.PI * this.blink) * 1.05 + (down ? 0.62 : 0) + 0.10 * (1 - v.alert) * calm + 0.10 * v.alert;
    if (S.idle && !climb && !air && !down) S.idle(this, v, calm);
    const sn = down || busy || climb ? 0 : v.extra.snarl ?? 0; if (sn > 0.01) { const q = 0.5 + 0.5 * Math.sin(t * 1.9); C[Ch.JAW] += (0.24 + 0.14 * q) * sn; C[Ch.EARP] += 0.75 * sn; C[Ch.LID] += 0.16 * sn; C[Ch.NECKP] -= 0.12 * sn; C[Ch.HEADP] += 0.10 * sn; C[Ch.BY] -= 0.05 * S.H * sn; C[Ch.SCL] += 0.02 * sn; C[Ch.SCR] += 0.02 * sn; C[Ch.TAILY] += 0.22 * Math.sin(t * 3.1) * sn; }

    // being hit rocks the body even without a hit action
    if (v.hurt < this.lastHurt - 0.05 && v.hurt < 0.2) { this.rollV += (R.next() < 0.5 ? -1 : 1) * 2.0; this.pitchV += 1.6; this.bodyV -= 0.5 * S.H; }
    this.lastHurt = v.hurt;
    const hurt = 1 - smooth(0.05, 0.5, v.hurt);
    C[Ch.EARP] += 0.5 * hurt; C[Ch.LID] += 0.6 * hurt * (1 - smooth(0.12, 0.3, v.hurt));
    const ks = S.spring;
    for (let i = 0; i < n; i++) {
      this.bodyV += (-ks * ks * this.bodyY - 2 * 0.52 * ks * this.bodyV) * h; this.bodyY += this.bodyV * h;
      this.rollV += (-196 * this.rollS - 11 * this.rollV) * h; this.rollS += this.rollV * h;
      this.pitchV += (-196 * this.pitchS - 12 * this.pitchV) * h; this.pitchS += this.pitchV * h;
    }
    if (!air) C[Ch.BY] += clamp(this.bodyY, -0.34 * S.H, 0.08 * S.H);
    C[Ch.ROLL] += this.rollS; C[Ch.PITCH] += this.pitchS; C[Ch.NECKP] -= this.pitchS * 0.8;
  }

  // ---------------------------------------------------------------- bones

  /** Place bone i with model rotation q, offset from its rest position by (ox, oy, oz) in the parent's frame. */
  private place(i: number, q: Quaternion, ox = 0, oy = 0, oz = 0): void {
    const pa = this.parent[i], b = this.bones[i], r = this.rl[i], P = this.mp[i];
    if (pa < 0) return;
    b.position.set(r.x + ox, r.y + oy, r.z + oz);
    P.copy(this.rp[i]).sub(this.rp[pa]);
    P.x += ox; P.y += oy; P.z += oz;
    P.applyQuaternion(this.mq[pa]).add(this.mp[pa]);
    b.quaternion.copy(this.mq[pa]).conjugate().multiply(q);
    this.mq[i].copy(q);
  }

  private joint(i: number, pitch: number, yaw: number, roll: number): void {
    euler(_q3, pitch, yaw, roll);
    _q2.copy(this.mq[this.parent[i]]).multiply(_q3);
    this.place(i, _q2);
  }

  private solve(dt: number, v: ActorView): void {
    const O = this.out, S = this.spec, mq = this.mq, mp = this.mp, rp = this.rp;
    const flex = O[Ch.FLEX], bend = O[Ch.BEND], tw = O[Ch.TWIST];
    // spine: arch and lateral curve are shared between pelvis, loin and ribcage, centred on the body midpoint
    euler(_qa, O[Ch.PITCH] + O[Ch.SPIN], O[Ch.YAW], O[Ch.ROLL]);
    const hq = mq[B.hips];
    euler(_q, flex * 0.62, -bend * 0.62, -tw * 0.5);
    hq.copy(_qa).multiply(_q);
    const hb = this.bones[B.hips], hp = mp[B.hips];
    hp.set(0, 0, 0);
    this.joint(B.spine1, -flex * 0.36, bend * 0.36, tw * 0.3);
    this.joint(B.spine2, -flex * 0.42, bend * 0.44, tw * 0.4);
    this.joint(B.chest, -flex * 0.46, bend * 0.44, tw * 0.3);
    // midpoint of pelvis and chest should sit where the rigid body would put it, lifted by the arch
    const arch = Math.abs(flex) * flex * 0.02, spin = O[Ch.SPIN];
    _v.copy(this.center).add(_v2.set(O[Ch.BX], O[Ch.BY] + arch * Math.cos(spin), O[Ch.BZ] - arch * Math.sin(spin)));
    _v.addScaledVector(mp[B.chest], -0.5);
    hp.copy(_v);
    for (let i = B.spine1; i <= B.chest; i++) mp[i].add(hp);
    hb.position.copy(this.rl[B.hips]).add(_v.copy(hp).sub(rp[B.hips]));
    hb.quaternion.copy(hq);
    // ribcage breathing without scaling the limbs
    const br = 1 + O[Ch.BREATH];
    this.bones[B.spine2].scale.set(br, 1 + O[Ch.BREATH] * 0.7, 1); this.bones[B.chest].scale.set(1 / br, 1 / (1 + O[Ch.BREATH] * 0.7), 1);

    // the head stays level while the body pitches and rolls under it
    const carry = O[Ch.HANG] > 0.5 ? 0.25 : 0.62 + 0.26 * this.gw[2] * sat(this.speed);
    const bodyP = (O[Ch.PITCH] - flex * 0.62) * carry;
    const np = O[Ch.NECKP] - bodyP, hd = O[Ch.HEADP] - (O[Ch.PITCH] - flex * 0.62 - bodyP) * (O[Ch.HANG] > 0.5 ? 0 : 0.35);
    this.joint(B.neck1, np * 0.55, O[Ch.NECKY] * 0.45, -O[Ch.ROLL] * 0.2);
    this.joint(B.neck2, np * 0.45, O[Ch.NECKY] * 0.55, -O[Ch.ROLL] * 0.25 + O[Ch.HEADR] * 0.3);
    this.joint(B.head, hd, O[Ch.HEADY], -O[Ch.ROLL] * 0.2 + O[Ch.HEADR] * 0.7);
    _q.setFromAxisAngle(X, this.jawShut + clamp(O[Ch.JAW], -0.05, 1.15) * S.jawOpen);
    this.bones[B.jaw].quaternion.copy(_q);

    // ears spring towards their pose with a quick flick now and then
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, fl = this.earSide === i ? Math.sin(this.earK * Math.PI * 3) * this.earK * 0.38 : 0;
      this.ear[i] += (O[Ch.EARP] + fl - this.ear[i]) * damp(20, dt);
      this.ear[i + 2] += (O[Ch.EARY] + fl * 0.8 + O[Ch.EARP] * 0.45 - this.ear[i + 2]) * damp(16, dt);
      euler(_q, this.ear[i], this.ear[i + 2] * s, -this.ear[i] * 0.42 * s);
      this.bones[B.ear_l + i].quaternion.copy(_q);
      const ey = clamp(this.lookY * 0.28 + this.lookYv * 0.05, -0.30, 0.30), ep = clamp(this.lookP * 0.2 + this.lookPv * 0.03, -0.18, 0.18);
      euler(_q, ep, ey, 0);
      this.bones[B.eye_l + i].quaternion.copy(_q);
      _q.setFromAxisAngle(_v.set(Math.cos(S.eyeYaw), 0, -s * Math.sin(S.eyeYaw)), clamp(O[Ch.LID], 0, 1) * 1.55);
      this.bones[B.lid_l + i].quaternion.copy(_q);
    }
    this.tail(dt, v); this.dt = dt;
    const free = v.mode === 'climb' || v.mode === 'downed' || v.mode === 'dead' || LOW.has(v.action);
    const reach = v.action !== '' && !CALM.has(v.action) || v.mode === 'air';
    this.fold[0] += ((free || reach ? 0 : 1) - this.fold[0]) * damp(reach ? 30 : 9, dt); this.fold[1] += ((free ? 0 : 1) - this.fold[1]) * damp(9, dt);
    for (let i = 0; i < 4; i++) this.leg(i);
  }

  private tail(dt: number, v: ActorView): void {
    const O = this.out, T = this.spec.tail, a = this.ta, b = this.tb, av = this.tv, bv = this.tw;
    const steps = Math.max(1, Math.ceil(dt * 120)), h = dt / steps, hang = O[Ch.HANG];
    const sw = Math.sin(this.time * T.swayRate) * 0.7 + Math.sin(this.time * T.swayRate * 0.37 + 1.1) * 0.5;
    const run = sat(this.speed / this.spec.v2);
    const drive = clamp(this.turn, -5, 5) * T.inertia * 0.12 * (0.4 + run), lift = clamp(-v.vy * 0.05, -0.3, 0.3) * T.inertia;
    for (let i = 0; i < 6; i++) {
      const f = i / 5, w = T.k * (1 - 0.34 * f), c = 2 * T.z * w;
      const wave = Math.sin(TAU * (this.phase * (this.gw[2] > 0.5 ? 1 : 2) - 0.12 * i)) * run * 0.075;
      const ga = (i === 0 ? T.pitch + O[Ch.TAILP] : (O[Ch.TAILP] * 0.12 + T.curl * (i > 2 ? 1 : 0.2)) + O[Ch.TAILC]) + wave + lift * (i === 0 ? 1 : 0.4);
      const gb = (O[Ch.TAILY] + sw * T.sway * (0.4 + f) * (1 - 0.6 * run)) * (i === 0 ? 0.6 : 1) + drive * (0.6 + f) - O[Ch.BEND] * 0.25 * (hang > 0.5 ? 0 : 1);
      for (let k = 0; k < steps; k++) {
        av[i] += (w * w * (ga - a[i]) - c * av[i]) * h; a[i] += av[i] * h;
        bv[i] += (w * w * (gb - b[i]) - c * bv[i]) * h; b[i] += bv[i] * h;
      }
      // the base swings free of pelvis pitch so the tail does not whip with every bound
      const free = i === 0 ? (O[Ch.PITCH] + O[Ch.FLEX] * 0.62) * (hang > 0.5 ? 0.0 : 0.55) : 0;
      // positive tail pitch raises the tail: it points backwards, so the sign flips
      this.joint(B.tail1 + i, -(a[i] + free), -b[i], 0);
    }
  }

  /** How far the thigh or upper arm would rise above square to the body (sine) with the foot folded by m. Uses _v (hip or shoulder) and _a (paw). */
  private rise(L: Leg, base: number, m: number, roll: number, yaw: number): number {
    euler(_q3, 0, yaw, roll);
    _r1.copy(L.meta).applyQuaternion(_q2.copy(_q3).multiply(_q4.setFromAxisAngle(X, m))).negate().add(_a).sub(_v);
    const q = this.mq[base], d = clamp(_r1.length(), Math.abs(L.l1 - L.l2) * 1.08 + 0.01, (L.l1 + L.l2) * 0.988);
    _r1.normalize();
    _r2.set(L.front ? 1 : -1, 0, L.side * (L.front ? 0.10 : 0.22)).applyQuaternion(q); _r2.addScaledVector(_r1, -_r2.dot(_r1)).normalize();
    const ca = clamp((L.l1 * L.l1 + d * d - L.l2 * L.l2) / (2 * L.l1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
    _r3.crossVectors(_r2, _r1).multiplyScalar(sa).addScaledVector(_r1, ca);
    return _r3.dot(_r2.set(0, 1, 0).applyQuaternion(q));
  }

  private leg(i: number): void {
    const L = this.legs[i], O = this.out, o = FEET + i * FS, rp = this.rp, mq = this.mq, mp = this.mp;
    const m0 = O[o + 3]; let m = m0;
    const p = O[o + 4], roll = O[o + 5], yaw = L.yaw + O[o + 6];
    _a.set(O[o], O[o + 1], O[o + 2]); // paw joint
    const base = L.front ? B.chest : B.hips;
    if (L.front) { // shoulder blade glides over the ribs and swings with the limb
      _v.copy(_a).sub(mp[B.chest]).applyQuaternion(_q.copy(mq[B.chest]).conjugate());
      const sx = rp[L.b0].x - rp[B.chest].x, sy = rp[L.b0].y - rp[B.chest].y, sz = rp[L.b0].z - rp[B.chest].z;
      const rest = Math.atan2(L.hz - rp[L.b0].z, rp[L.b0].y - L.hy);
      let ang = Math.atan2(_v.z - sz, Math.max(sy - _v.y, 0.02)) - rest;
      const reach = Math.hypot(_v.x - sx, _v.y - sy, _v.z - sz) / (rp[L.b0].y - L.hy);
      ang = clamp(ang * 0.46 + (1 - Math.min(reach, 1)) * 0.18, -0.52, 0.62);
      const out = clamp((_v.x - rp[L.b4].x) * 0.8, -0.18, 0.35);
      euler(_q3, ang, 0, out);
      _q2.copy(mq[B.chest]).multiply(_q3);
      const lift = O[L.side > 0 ? Ch.SCL : Ch.SCR];
      this.place(L.b0, _q2, 0, lift, ang * 0.03);
      _v.copy(rp[L.b1]).sub(rp[L.b0]).applyQuaternion(mq[L.b0]).add(mp[L.b0]);
    } else _v.copy(rp[L.b1]).sub(rp[B.hips]).applyQuaternion(mq[B.hips]).add(mp[B.hips]);
    // _v = hip or shoulder joint, _t = carpus or hock target; heels rise when the limb is over-reached
    const max = (L.l1 + L.l2) * 0.988;
    euler(_q, 0, yaw, roll);
    _t.copy(L.meta).applyQuaternion(_q2.copy(_q).multiply(_q3.setFromAxisAngle(X, m))).negate();
    _e.copy(_v).sub(_a); // paw to hip
    const R = _e.length();
    let d = Math.hypot(_a.x + _t.x - _v.x, _a.y + _t.y - _v.y, _a.z + _t.z - _v.z);
    if (d > max) { // open the paw's hinge just enough to close the gap
      const want = Math.acos(clamp((R * R + L.l3 * L.l3 - max * max) / (2 * R * L.l3), -1, 1)), have = Math.acos(clamp(_e.dot(_t) / (R * L.l3), -1, 1));
      // only the part of the angle that lies in the hinge plane can be closed; using all of it flips the paw on sideways reaches
      const s = _v2.crossVectors(_t, _e).dot(_v3.set(1, 0, 0).applyQuaternion(_q)), plane = Math.atan2(s, _t.dot(_e) - _t.dot(_v3) * _e.dot(_v3));
      m += Math.sign(plane) * Math.min(Math.abs(plane), have - want, 1.25);
      _t.copy(L.meta).applyQuaternion(_q2.copy(_q).multiply(_q3.setFromAxisAngle(X, m))).negate();
    }
    else if (!L.front) { // deep crouch: the hock drops back towards the ground instead of the stifle rising over the back
      const comf = (L.l1 + L.l2) * 0.70, k = (1 - sat(Math.abs(m) / 0.5)) * (1 - sat((O[Ch.FLEX] - 1) / 0.4)); // (not when rolled up)
      if (d < comf && k > 0) {
        const have = Math.acos(clamp(_e.dot(_t) / (R * L.l3), -1, 1)), want = Math.acos(clamp((R * R + L.l3 * L.l3 - comf * comf) / (2 * R * L.l3), -1, 1));
        m -= k * clamp(want - have, 0, 1.15);
        _t.copy(L.meta).applyQuaternion(_q2.copy(_q).multiply(_q3.setFromAxisAngle(X, m))).negate();
      }
    }
    // knees and elbows keep below the flank: fold the foot further rather than lift the thigh or upper arm out of the body
    const fold = this.fold[L.front ? 0 : 1];
    if (fold > 0.01) {
      const gal = this.gw[2] * sat(this.speed / 3), low = clamp(-O[Ch.BY] / this.spec.H - 0.05, 0, 0.4) * 3.2;
      const lim = mix(1.1, (L.front ? mix(-0.44, -0.26, gal) : mix(-0.60, -0.30, gal)) + low, fold);
      let e0 = this.rise(L, base, m, roll, yaw);
      if (e0 > lim) {
        const step = L.front ? 0.17 : -0.17; let best = 0, be = e0;
        for (let k = 1; k < 8; k++) {
          const e1 = this.rise(L, base, m + step * k, roll, yaw);
          if (e1 <= lim) { best = step * (k - 1 + (e0 - lim) / Math.max(e0 - e1, 1e-6)); break; }
          if (e1 < be) { be = e1; best = step * k; }
          e0 = e1;
        }
        m += L.front ? best : clamp(best, -Math.max(m + 0.95, 0), 0); // never lay the hock flat on the ground
      }
    }
    // corrections follow a loaded foot at once and a swinging one with a little give, so no joint snaps
    L.cor += (m - m0 - L.cor) * mix(damp(38, this.dt), 1, L.load > 0.98 ? 1 : 0); m = m0 + L.cor;
    _t.copy(L.meta).applyQuaternion(_q2.copy(_q).multiply(_q3.setFromAxisAngle(X, m))).negate();
    _t.add(_a);
    const lifted = L.front ? 1 : 1 - L.load;
    if (lifted > 0.01) { // a wrist or hock passing close to the shoulder or hip would whip the elbow or stifle over: keep it on the belly side
      _d.set(0, -1, 0).applyQuaternion(mq[base]);
      const k = (L.front ? 0.24 + 0.08 * O[Ch.HANG] : 0.36 * lifted) * (L.l1 + L.l2), depth = _e2.copy(_t).sub(_v).dot(_d), q = Math.max(depth / k, 0);
      if (q < 2) _t.addScaledVector(_d, k * (1 + (q * q) / 4) - depth);
    }
    d = _t.distanceTo(_v);
    _d.copy(_t).sub(_v);
    const min = Math.abs(L.l1 - L.l2) * 1.08 + 0.01;
    if (d < 1e-5) d = 1e-5;
    _d.multiplyScalar(1 / d);
    d = clamp(d, min, max);
    // elbows bend backwards, stifles forwards and a little outwards
    // the hinge axis comes from the girdle, not from a pole target, so a leg stretched flat out can never flip
    _n.set(L.front ? 1 : -1, 0, L.side * ((L.front ? 0.10 : 0.22) + 0.55 * O[Ch.HANG])).applyQuaternion(mq[base]);
    _n.addScaledVector(_d, -_n.dot(_d)).normalize();
    const ca = clamp((L.l1 * L.l1 + d * d - L.l2 * L.l2) / (2 * L.l1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
    _p.crossVectors(_n, _d); // unit, towards the bend
    // upper segment
    _e.copy(_d).multiplyScalar(ca).addScaledVector(_p, sa);
    const ex = _e.x, ey = _e.y, ez = _e.z;
    _v2.crossVectors(_n, _e);
    basis(_q2, _e2.set(ex, ey, ez), _v2).multiply(L.inv1);
    _t.copy(_d).multiplyScalar(d).add(_v); // reachable target
    this.place(L.b1, _q2);
    // lower segment
    _e2.set(_v.x + ex * L.l1, _v.y + ey * L.l1, _v.z + ez * L.l1);
    _e2.sub(_t).multiplyScalar(-1 / L.l2).normalize();
    _v2.crossVectors(_n, _e2);
    basis(_q2, _e2, _v2).multiply(L.inv2);
    this.place(L.b2, _q2);
    euler(_q, 0, yaw, roll);
    this.place(L.b3, _q2.copy(_q).multiply(_q3.setFromAxisAngle(X, m)));
    this.place(L.b4, _q2.copy(_q).multiply(_q3.setFromAxisAngle(X, p)));
  }
}

// ------------------------------------------------------------------ shared repertoire

/** Lying on the right side; lengths in shoulder heights. cy = body centre height, lie = its height when down. */
const downedKeys = (cy: number, lie: number) => ({
  ROLL: [0, 1.42], BY: [0, lie - cy], BX: [0, 0.10], FLEX: [0, 0.16], BEND: [0, 0.10], NECKP: [0, -0.10], NECKY: [0, -0.12], HEADY: [0, -0.10], TAILP: [0, 0.35], TAILY: [0, -0.10],
  'A.w': [0, 1], 'FL.x': [0, -0.06], 'HL.x': [0, -0.04], 'FR.x': [0, -0.06], 'HR.x': [0, -0.06], 'FL.y': [0, 0.13], 'FR.y': [0, 0.06], 'HL.y': [0, 0.10], 'HR.y': [0, 0.05],
  'FL.z': [0, 0.10], 'FR.z': [0, 0.24], 'HL.z': [0, 0.22], 'HR.z': [0, 0.04], 'FL.m': [0, 0.55], 'FR.m': [0, 0.30], 'F.p': [0, 0.7], 'H.m': [0, 0.25], 'H.p': [0, 0.6],
});

/** Getting up: roll onto the chest, gather the legs, push up, small shake-off. */
const reviveKeys = (cy: number, lie: number) => ({
  ROLL: [0, 1.42, 0.12, 1.30, 0.34, 0.30, 0.5, 0.04, 1, 0], BX: [0, 0.10, 0.36, 0.02, 1, 0],
  BY: [0, lie - cy, 0.30, lie - cy + 0.02, 0.50, lie - cy + 0.12, 0.62, -0.26, 0.80, 0.03, 1, 0], PITCH: [0, 0, 0.36, 0.04, 0.58, 0.20, 0.74, 0.05, 1, 0],
  FLEX: [0, 0.16, 0.4, 0.22, 0.7, 0.05, 1, 0], BEND: [0, 0.10, 0.4, 0, 1, 0], NECKP: [0, -0.10, 0.2, 0.10, 0.45, 0.28, 0.75, -0.05, 1, 0],
  NECKY: [0, -0.12, 0.2, 0.2, 0.5, 0, 1, 0], HEADY: [0, -0.10, 0.3, 0, 1, 0], HEADR: [0, 0, 0.80, 0, 0.85, 0.22, 0.90, -0.20, 0.95, 0.10, 1, 0], LID: [0, 0.62, 0.15, 0.7, 0.35, 0, 1, 0],
  EARP: [0, 0.45, 0.4, 0.2, 1, 0], TAILP: [0, 0.35, 0.5, -0.1, 1, 0],
  'F.w': [0, 1, 0.55, 1, 0.72, 0], 'H.w': [0, 1, 0.60, 1, 0.78, 0],
  'FL.x': [0, -0.06, 0.36, 0.02, 1, 0], 'HL.x': [0, -0.04, 0.36, 0.05, 1, 0], 'FR.x': [0, -0.06, 0.36, 0.02, 1, 0], 'HR.x': [0, -0.06, 0.36, 0.05, 1, 0],
  'FL.y': [0, 0.13, 0.34, 0.50, 0.55, 0.30, 0.72, 0], 'FR.y': [0, 0.06, 0.34, 0.50, 0.55, 0.30, 0.72, 0], 'HL.y': [0, 0.10, 0.34, 0.48, 0.55, 0.34, 0.78, 0], 'HR.y': [0, 0.05, 0.34, 0.48, 0.55, 0.34, 0.78, 0],
  'FL.z': [0, 0.10, 0.36, 0.22, 0.55, 0.10, 0.72, 0], 'FR.z': [0, 0.24, 0.36, 0.26, 0.55, 0.12, 0.72, 0], 'HL.z': [0, 0.22, 0.36, 0.26, 0.55, 0.12, 0.78, 0], 'HR.z': [0, 0.04, 0.36, 0.20, 0.55, 0.10, 0.78, 0],
  'FL.m': [0, 0.55, 0.36, 0.2, 0.6, 0], 'FR.m': [0, 0.30, 0.36, 0.2, 0.6, 0], 'F.p': [0, 0.7, 0.36, 0.1, 0.6, 0], 'H.m': [0, 0.25, 0.4, 0.1, 0.7, 0], 'H.p': [0, 0.6, 0.4, 0.1, 0.7, 0],
});

/** The other way out of trouble: all four legs fire at once and carry the animal straight back, forehand high, into a low skid with the eyes still on the enemy. */
export const hopKeys: Record<string, number[]> = {
  BY: [0, 0, 0.09, -0.12, 0.36, 0.17, 0.55, 0.11, 0.78, -0.20, 0.90, -0.18, 1, -0.11], PITCH: [0, 0, 0.08, -0.05, 0.32, 0.30, 0.55, 0.22, 0.78, 0.04, 1, 0.01], FLEX: [0, 0, 0.10, 0.22, 0.32, -0.16, 0.60, 0.06, 0.80, 0.30, 1, 0.14], BZ: [0, 0, 0.12, -0.08, 0.5, -0.02, 0.80, -0.12, 1, -0.05],
  ROLL: [0, 0, 0.35, 0.05, 0.8, -0.03, 1, 0], YAW: [0, 0, 0.35, 0.08, 0.8, -0.06, 1, 0], NECKP: [0, 0, 0.10, -0.06, 0.4, -0.10, 0.80, -0.20, 1, -0.10], HEADP: [0, 0, 0.4, 0.06, 0.8, 0.14, 1, 0.06], EARP: [0, 0, 0.2, 0.75, 1, 0.5], JAW: [0, 0, 0.3, 0.35, 1, 0.2], TAILP: [0, 0, 0.3, -0.10, 0.6, 0.55, 1, 0.2],
  'A.w': [0.03, 0, 0.14, 1, 0.90, 1, 1, 0.6], 'FL.y': [0.04, 0, 0.32, 0.30, 0.55, 0.20, 0.80, 0], 'FR.y': [0.04, 0, 0.32, 0.33, 0.58, 0.22, 0.85, 0], 'HL.y': [0.06, 0, 0.36, 0.19, 0.56, 0.12, 0.70, 0], 'HR.y': [0.06, 0, 0.36, 0.17, 0.56, 0.10, 0.73, 0],
  'FL.z': [0.04, 0, 0.14, 0.14, 0.40, 0.28, 0.80, 0.24, 1, 0.12], 'FR.z': [0.04, 0, 0.14, 0.12, 0.40, 0.24, 0.85, 0.16, 1, 0.08], 'HL.z': [0.06, 0.02, 0.16, 0.20, 0.45, 0.02, 0.70, -0.16, 1, -0.04], 'HR.z': [0.06, 0.02, 0.16, 0.18, 0.45, -0.02, 0.73, -0.10, 1, 0], 'F.x': [0.04, 0, 0.8, 0.07], 'H.x': [0.06, 0, 0.7, 0.05],
  'F.m': [0.04, 0, 0.18, 0.5, 0.45, 0.15, 0.85, 0], 'F.p': [0.04, 0, 0.18, 0.9, 0.45, 0.45, 0.75, -0.15, 0.85, 0], 'H.m': [0.06, 0, 0.2, -0.2, 0.45, 0.2, 0.73, 0], 'H.p': [0.06, 0, 0.18, 0.5, 0.45, 0.5, 0.73, 0],
};

export interface BodyPlan { cy: number; lie: number; sitDrop: number; sitPitch: number; restDrop: number }

/** Clips every quadruped understands. Species spread this and replace what defines their character. */
export function commonClips(b: BodyPlan): Record<string, Clip> {
  return {
    downed: clip(downedKeys(b.cy, b.lie), { body: true }),
    revive: clip(reviveKeys(b.cy, b.lie), { body: true }),
    bite: clip({
      BZ: [0, 0, 0.75, -0.15, 1, -0.15, 1.35, 0.28, 2, 0.14, 3, 0], BY: [0, 0, 0.8, -0.13, 1.05, -0.12, 1.3, -0.02, 2, -0.06, 3, 0],
      PITCH: [0, 0, 0.8, 0.07, 1.3, -0.09, 2, -0.04, 3, 0], FLEX: [0, 0, 0.85, 0.20, 1.3, -0.16, 2, 0, 3, 0],
      NECKP: [0, 0, 0.85, 0.34, 1.28, -0.30, 1.9, -0.18, 3, 0], HEADP: [0, 0, 0.8, -0.12, 1.15, 0.30, 1.42, -0.18, 2, -0.06, 3, 0],
      HEADR: [0, 0, 1.2, 0, 1.5, 0.30, 1.7, -0.26, 1.95, 0.14, 2.4, 0], HEADY: [0, 0, 1.4, 0, 1.55, 0.16, 1.8, -0.14, 2.1, 0],
      JAW: [0, 0, 0.5, 0.25, 0.95, 0.90, 1.2, 1.0, 1.40, 0.02, 1.9, 0.06, 2.4, 0.12, 3, 0], EARP: [0, 0, 0.6, 0.75, 2.2, 0.65, 3, 0], TAILP: [0, 0, 0.9, 0.18, 1.4, 0.35, 3, 0],
      LID: [0, 0, 0.8, 0.18, 1.35, 0.45, 2.0, 0.1, 3, 0],
    }),
    claw: clip({
      ROLL: [0, 0, 0.8, -0.13, 1.35, 0.06, 2, 0.03, 3, 0], YAW: [0, 0, 0.85, -0.17, 1.4, 0.24, 2, 0.12, 3, 0], PITCH: [0, 0, 0.85, 0.17, 1.4, -0.02, 2, -0.05, 3, 0],
      BZ: [0, 0, 0.8, -0.08, 1.4, 0.14, 2.1, 0.06, 3, 0], BY: [0, 0, 0.8, -0.03, 1.4, -0.09, 2.1, -0.05, 3, 0], BX: [0, 0, 0.8, 0.05, 2, 0.02, 3, 0], TWIST: [0, 0, 0.9, -0.14, 1.4, 0.18, 2.2, 0.04, 3, 0],
      NECKP: [0, 0, 0.9, 0.08, 1.4, -0.10, 3, 0], NECKY: [0, 0, 0.8, 0.16, 1.4, -0.10, 3, 0], EARP: [0, 0, 0.6, 0.9, 2.2, 0.7, 3, 0], JAW: [0, 0, 0.8, 0.55, 1.5, 0.75, 2.2, 0.2, 3, 0], TAILY: [0, 0, 0.9, 0.12, 1.5, -0.16, 3, 0],
      'FR.w': [0, 0, 0.40, 1, 2.05, 1, 2.75, 0], 'FR.x': [0, 0, 0.55, 0.10, 0.95, 0.22, 1.25, 0.02, 1.6, -0.34, 2.05, -0.20, 2.75, 0], 'FR.y': [0, 0, 0.55, 0.34, 0.95, 0.60, 1.25, 0.52, 1.6, 0.20, 2.05, 0.10, 2.6, 0],
      'FR.z': [0, 0, 0.55, 0.08, 0.95, 0.12, 1.25, 0.52, 1.6, 0.44, 2.05, 0.26, 2.75, 0], 'FR.m': [0, 0, 0.55, 1.1, 0.95, 0.9, 1.22, -0.55, 1.6, 0.25, 2.1, 0.2, 2.75, 0], 'FR.p': [0, 0, 0.6, 1.0, 0.95, 0.3, 1.22, -1.05, 1.6, 0.35, 2.1, 0.1, 2.75, 0],
    }),
    pounce: clip({
      BY: [0, 0, 0.55, -0.24, 0.92, -0.29, 1.12, -0.02, 1.5, 0.12, 1.9, 0.0, 2.12, -0.22, 2.5, -0.05, 3, 0], BZ: [0, 0, 0.9, -0.17, 1.2, 0.10, 1.6, 0.08, 2.1, 0.05, 3, 0],
      PITCH: [0, 0, 0.8, -0.04, 1.14, 0.42, 1.5, 0.08, 1.88, -0.36, 2.12, -0.10, 2.6, 0.02, 3, 0], FLEX: [0, 0, 0.85, 0.42, 1.18, -0.44, 1.5, 0.0, 1.85, 0.20, 2.2, 0.25, 3, 0],
      NECKP: [0, 0, 0.8, -0.14, 1.15, -0.16, 1.8, 0.16, 2.2, -0.12, 3, 0], HEADP: [0, 0, 0.8, 0.12, 1.8, 0.05, 3, 0], EARP: [0, 0, 0.5, -0.12, 1.2, 0.8, 2.2, 0.5, 3, 0], JAW: [0, 0, 1.0, 0.1, 1.6, 0.85, 1.95, 0.7, 2.1, 0.0, 3, 0],
      ROLL: [0, 0, 0.45, 0, 0.55, 0.035, 0.65, -0.035, 0.75, 0.03, 0.85, -0.02, 0.95, 0], TAILP: [0, 0, 0.8, 0.05, 1.2, 0.5, 1.8, 0.9, 2.3, 0.2, 3, 0],
      'F.w': [0.98, 0, 1.08, 1, 1.86, 1, 2.05, 0], 'F.y': [0.98, 0, 1.2, 0.28, 1.5, 0.30, 1.9, 0.03, 2.05, 0], 'F.z': [0.98, 0, 1.2, 0.30, 1.6, 0.50, 1.9, 0.38, 2.05, 0.1], 'F.m': [1, 0, 1.15, 1.3, 1.5, 0.2, 1.8, -0.35, 2.05, 0], 'F.p': [1, 0, 1.15, 1.5, 1.5, -0.2, 1.8, -0.6, 2.05, 0],
      'FL.x': [1, 0, 1.5, 0.05, 2, 0.02], 'FR.x': [1, 0, 1.5, 0.05, 2, 0.02],
      'H.w': [1.04, 0, 1.20, 1, 1.80, 1, 2.10, 0], 'H.y': [1.04, 0, 1.25, 0.04, 1.6, 0.20, 1.9, 0.12, 2.1, 0], 'H.z': [1.04, -0.05, 1.22, -0.50, 1.6, -0.12, 1.9, 0.26, 2.1, 0.18], 'H.m': [1.04, 0.3, 1.25, 0.95, 1.6, 0.5, 2.1, 0], 'H.p': [1.04, 0.2, 1.25, 1.5, 1.6, 0.9, 2.1, 0],
    }, { body: true }),
    slam: clip({
      PITCH: [0, 0, 0.35, -0.10, 0.86, 0.86, 1.0, 0.88, 1.38, -0.16, 1.6, -0.06, 2, -0.05, 3, 0], BY: [0, 0, 0.35, -0.12, 0.95, 0.20, 1.38, -0.20, 1.6, -0.12, 2.1, -0.12, 3, 0], BZ: [0, 0, 0.35, 0.02, 0.95, -0.20, 1.38, 0.10, 2, 0.05, 3, 0],
      FLEX: [0, 0, 0.9, -0.22, 1.38, 0.34, 2.1, 0.14, 3, 0], NECKP: [0, 0, 0.9, -0.10, 1.38, -0.30, 1.6, 0.02, 3, 0], HEADP: [0, 0, 0.9, -0.25, 1.3, 0.1, 3, 0], JAW: [0, 0, 0.9, 0.7, 1.3, 0.3, 1.6, 0, 3, 0], EARP: [0, 0, 0.6, 0.6, 2.2, 0.5, 3, 0],
      'F.w': [0.30, 0, 0.45, 1, 1.40, 1, 1.5, 0], 'F.x': [0, 0, 0.9, 0.06, 1.3, 0.05], 'F.y': [0.3, 0.0, 0.88, 0.26, 1.02, 0.26, 1.38, 0.10], 'F.z': [0.3, 0, 0.92, 0.26, 1.05, 0.32, 1.38, 0.14], 'F.m': [0.3, 0, 0.7, 1.2, 1.0, 0.7, 1.35, 0], 'F.p': [0.3, 0, 0.7, 1.3, 1.0, 0.4, 1.35, 0],
    }, { body: true }),
    interact: clip({
      BZ: [0, 0, 0.4, 0.07, 0.65, 0.07, 1, 0], BY: [0, 0, 0.4, -0.05, 0.7, -0.05, 1, 0], NECKP: [0, 0, 0.35, -0.40, 0.7, -0.36, 1, 0], HEADP: [0, 0, 0.35, 0.22, 0.48, 0.02, 0.6, 0.26, 1, 0], HEADR: [0, 0, 0.45, 0.14, 0.7, -0.08, 1, 0], JAW: [0, 0, 0.4, 0.18, 0.55, 0.02, 1, 0], TAILY: [0, 0, 0.3, 0.12, 0.6, -0.12, 1, 0],
    }),
    nuzzle: clip({
      BZ: [0, 0, 0.3, 0.09, 0.8, 0.09, 1, 0], BX: [0, 0, 0.4, 0.05, 0.7, 0.05, 1, 0], NECKP: [0, 0, 0.25, 0.10, 0.5, 0.26, 0.75, 0.12, 1, 0], HEADP: [0, 0, 0.25, -0.12, 0.5, 0.22, 0.75, -0.05, 1, 0],
      HEADR: [0, 0, 0.3, 0.42, 0.55, 0.20, 0.75, 0.46, 1, 0], NECKY: [0, 0, 0.3, 0.26, 0.55, 0.08, 0.75, 0.28, 1, 0], LID: [0, 0, 0.25, 0.8, 0.78, 0.8, 1, 0], EARP: [0, 0, 0.3, 0.50, 0.8, 0.50, 1, 0],
      BEND: [0, 0, 0.4, 0.14, 0.8, 0.10, 1, 0], TAILP: [0, 0, 0.3, 0.30, 0.8, 0.3, 1, 0],
    }),
    dodge: clip({
      BY: [0, 0, 0.14, -0.15, 0.45, 0.07, 0.78, -0.14, 1, 0], ROLL: [0, 0, 0.2, -0.10, 0.5, 0.12, 1, 0], YAW: [0, 0, 0.3, -0.18, 0.7, -0.08, 1, 0], FLEX: [0, 0, 0.15, 0.22, 0.45, -0.20, 0.8, 0.18, 1, 0], NECKP: [0, 0, 0.3, 0.08, 1, 0], NECKY: [0, 0, 0.3, 0.25, 0.8, 0.12, 1, 0], EARP: [0, 0, 0.3, 0.5, 1, 0],
      'A.w': [0.12, 0, 0.24, 1, 0.62, 1, 0.80, 0], 'F.y': [0.12, 0, 0.42, 0.17, 0.78, 0], 'H.y': [0.12, 0, 0.45, 0.13, 0.80, 0], 'F.x': [0.12, 0, 0.45, 0.05, 0.8, 0.06], 'H.x': [0.12, 0, 0.45, 0.05, 0.8, 0.06], 'F.m': [0.12, 0, 0.4, 0.9, 0.7, 0], 'F.p': [0.12, 0, 0.4, 1.2, 0.7, -0.1, 0.8, 0], 'H.m': [0.12, 0.2, 0.4, 0.5, 0.75, 0], 'H.p': [0.12, 0.2, 0.4, 0.9, 0.75, 0],
    }),
    hop: clip(hopKeys),
    hit: clip({
      BZ: [0, 0, 0.18, -0.13, 0.5, -0.06, 1, 0], BY: [0, 0, 0.2, -0.09, 1, 0], ROLL: [0, 0, 0.16, 0.17, 0.45, -0.05, 1, 0], YAW: [0, 0, 0.16, 0.16, 1, 0], PITCH: [0, 0, 0.16, 0.10, 0.5, -0.03, 1, 0], FLEX: [0, 0, 0.2, 0.24, 1, 0],
      NECKP: [0, 0, 0.14, 0.30, 0.4, -0.10, 1, 0], NECKY: [0, 0, 0.15, -0.45, 0.5, -0.12, 1, 0], HEADR: [0, 0, 0.15, 0.40, 0.45, -0.10, 1, 0], EARP: [0, 0, 0.12, 0.95, 0.7, 0.5, 1, 0], LID: [0, 0, 0.1, 1, 0.3, 0.5, 0.6, 0], JAW: [0, 0, 0.14, 0.45, 0.5, 0.05, 1, 0], TAILP: [0, 0, 0.2, -0.3, 1, 0],
    }),
    land: clip({
      BY: [0, -0.10, 0.22, -0.24, 0.6, -0.03, 1, 0], PITCH: [0, -0.10, 0.25, 0.02, 0.6, 0.03, 1, 0], FLEX: [0, 0.16, 0.25, 0.26, 0.7, -0.03, 1, 0], NECKP: [0, 0.12, 0.25, -0.16, 0.65, 0.04, 1, 0], TAILP: [0, 0.6, 0.4, 0.1, 1, 0], EARP: [0, 0.3, 0.4, 0.2, 1, 0], SCL: [0, 0, 0.2, 0.03, 0.7, 0], SCR: [0, 0, 0.2, 0.03, 0.7, 0],
    }),
    climb: clip({ // clambering over a ledge
      PITCH: [0, 1.25, 0.35, 0.85, 0.65, 0.42, 0.85, -0.04, 1, 0], BY: [0, 0.10, 0.4, 0.06, 0.7, -0.10, 0.85, -0.12, 1, 0], BZ: [0, -0.10, 0.4, 0.0, 1, 0], FLEX: [0, -0.1, 0.4, 0.35, 0.75, 0.30, 1, 0], NECKP: [0, 0.1, 0.5, 0.15, 1, 0], TAILP: [0, 0.4, 0.5, 0.8, 1, 0], BEND: [0, 0.1, 0.35, -0.16, 0.6, 0.12, 1, 0],
      'F.w': [0, 1, 0.55, 1, 0.75, 0], 'F.y': [0, 0.55, 0.3, 0.42, 0.6, 0.02, 0.75, 0], 'F.z': [0, 0.20, 0.3, 0.32, 0.6, 0.12, 0.75, 0], 'F.m': [0, -0.4, 0.3, 0.2, 0.6, 0.4, 0.75, 0], 'F.p': [0, -0.6, 0.3, 0, 0.75, 0],
      'HL.w': [0, 1, 0.62, 1, 0.86, 0], 'HR.w': [0, 1, 0.70, 1, 0.92, 0], 'HL.y': [0, -0.2, 0.35, 0.10, 0.62, 0.20, 0.86, 0], 'HR.y': [0, -0.35, 0.35, -0.15, 0.62, 0.22, 0.80, 0.16, 0.92, 0], 'H.z': [0, 0.1, 0.4, 0.18, 0.7, 0.24, 0.92, 0], 'H.m': [0, 0.1, 0.5, 0.6, 0.9, 0], 'H.p': [0, 0.1, 0.5, 0.9, 0.9, 0],
    }),
    sit: clip({
      PITCH: [0, b.sitPitch], BY: [0, b.sitDrop], BZ: [0, 0.09], FLEX: [0, 0.30], NECKP: [0, 0.10], HEADP: [0, -0.08], TAILP: [0, 0.85], TAILC: [0, 0.10], TAILY: [0, 0.16], BEND: [0, 0.05],
      'H.w': [0, 1], 'H.z': [0, 0.30], 'H.x': [0, 0.07], 'H.y': [0, 0], 'H.m': [0, -0.95], 'F.w': [0, 1], 'F.z': [0, 0.02],
    }),
    rest: clip({
      BY: [0, b.restDrop], PITCH: [0, 0.03], FLEX: [0, 0.10], BEND: [0, 0.10], ROLL: [0, 0.05], NECKP: [0, 0.12], HEADP: [0, -0.10], TAILP: [0, 0.45], TAILC: [0, 0.08], TAILY: [0, 0.22],
      'F.w': [0, 1], 'FL.z': [0, 0.34], 'FR.z': [0, 0.28], 'F.x': [0, 0.02], 'F.m': [0, -1.15], 'H.w': [0, 1], 'H.z': [0, 0.26], 'H.x': [0, 0.08], 'H.m': [0, -1.05],
    }),
    brace: clip({
      BY: [0, 0, 0.3, -0.16, 1, -0.16], PITCH: [0, 0, 0.3, -0.05, 1, -0.05], BZ: [0, 0, 0.3, -0.04, 1, -0.04], NECKP: [0, 0, 0.3, -0.30, 1, -0.30], HEADP: [0, 0, 0.3, 0.22, 1, 0.22], EARP: [0, 0, 0.3, 0.7, 1, 0.7], FLEX: [0, 0, 0.3, 0.16, 1, 0.16],
      'A.w': [0, 0, 0.15, 1], 'F.x': [0, 0, 0.3, 0.09], 'H.x': [0, 0, 0.3, 0.07], 'F.z': [0, 0, 0.3, 0.09], 'H.z': [0, 0, 0.3, -0.07], 'F.y': [0, 0, 0.12, 0.06, 0.3, 0], 'H.y': [0, 0, 0.18, 0.05, 0.3, 0],
    }),
    stagger: clip({ BZ: [0, 0, 0.3, -0.12, 1, 0], ROLL: [0, 0, 0.25, 0.22, 0.6, -0.14, 1, 0], BY: [0, 0, 0.3, -0.14, 1, 0], NECKP: [0, 0, 0.3, -0.35, 1, 0], HEADR: [0, 0, 0.3, 0.35, 0.65, -0.25, 1, 0], EARP: [0, 0, 0.2, 0.8, 1, 0.1], LID: [0, 0, 0.2, 0.7, 1, 0] }),
  };
}

/** Looping and oscillating actions shared by all species. */
export function commonSpecial(q: Quadruped, a: string, v: ActorView): boolean {
  const C = q.C, H = q.spec.H, t = v.phase;
  switch (a) {
    case 'howl': { // timed 0..1: breathe in, throw the head back, hold with a fading tremor
      const w = smooth(0.0, 0.26, t) * (1 - smooth(0.80, 1, t)), inh = smooth(0, 0.12, t) * (1 - smooth(0.12, 0.28, t));
      q.add(Ch.NECKP, 0.72 * w - 0.22 * inh); q.add(Ch.HEADP, 0.62 * w - 0.10 * inh); q.add(Ch.JAW, (0.50 + 0.05 * Math.sin(q.time * 17)) * smooth(0.18, 0.34, t) * (1 - smooth(0.74, 0.92, t)));
      q.add(Ch.PITCH, 0.10 * w); q.add(Ch.BY, -0.035 * H * w); q.add(Ch.EARP, 0.75 * w); q.add(Ch.LID, 0.75 * w); q.add(Ch.TAILP, -0.12 * w);
      q.add(Ch.BREATH, 0.035 * inh - 0.02 * w); q.add(Ch.HEADY, Math.sin(q.time * 2.1) * 0.06 * w);
      return true;
    }
    case 'dig': { // looping seconds: forepaws rake alternately, spoil flies back under the belly
      const r = 2.7, on = smooth(0, 0.35, t);
      q.add(Ch.PITCH, -0.20 * on); q.add(Ch.BY, -0.13 * H * on); q.add(Ch.BZ, 0.04 * H * on); q.add(Ch.FLEX, 0.12 * on);
      q.add(Ch.NECKP, -0.62 * on + 0.06 * Math.sin(t * TAU * r * 2)); q.add(Ch.HEADP, 0.14 * on); q.add(Ch.EARP, 0.35 * on); q.add(Ch.LID, 0.35 * on); q.add(Ch.TAILP, 0.30 * on);
      const s = Math.sin(t * TAU * r);
      q.add(Ch.ROLL, 0.07 * s * on); q.add(Ch.YAW, 0.06 * s * on); q.add(Ch.TAILY, 0.12 * s * on); q.add(Ch.BX, 0.012 * s * H * on);
      for (let i = 0; i < 2; i++) {
        const u = fract(t * r + (i ? 0.5 : 0)), rake = smooth(0.42, 0.92, u), up = u < 0.42 ? Math.sin((u / 0.42) * Math.PI) : 0;
        const z = mix(0.36, -0.20, rake) * (u < 0.42 ? 0 : 1) + (u < 0.42 ? mix(-0.20, 0.36, smooth(0, 0.42, u)) : 0);
        q.setFoot(i, on, 0, (0.24 * up - 0.02 * Math.sin(Math.PI * rake)) * H, z * H, 1.15 * up - 0.25 * (1 - rake) + 0.75 * smooth(0.55, 1, rake), 1.2 * up + 0.9 * rake);
      }
      q.setFoot(2, on, 0.05 * H, 0, -0.05 * H); q.setFoot(3, on, -0.05 * H, 0, -0.05 * H);
      return true;
    }
    case 'scrabble': { // looping seconds: up on the hind legs, forepaws hauling at something in front in turns
      const r = 2.2, on = smooth(0, 0.3, t), s = Math.sin(t * TAU * r);
      q.add(Ch.PITCH, (0.66 + 0.03 * s) * on); q.add(Ch.BY, 0.16 * H * on); q.add(Ch.BZ, 0.10 * H * on); q.add(Ch.FLEX, -0.12 * on); q.add(Ch.ROLL, 0.09 * s * on); q.add(Ch.YAW, 0.07 * s * on); q.add(Ch.TWIST, 0.10 * s * on);
      q.add(Ch.NECKP, -0.30 * on + 0.07 * Math.sin(t * TAU * r * 2)); q.add(Ch.HEADP, -0.16 * on); q.add(Ch.HEADR, 0.08 * s * on); q.add(Ch.EARP, 0.3 * on); q.add(Ch.JAW, 0.12 * on); q.add(Ch.TAILP, 0.15 * on);
      for (let i = 0; i < 2; i++) {
        const u = fract(t * r + (i ? 0.5 : 0)), pull = smooth(0.40, 0.95, u), back = 1 - smooth(0, 0.40, u), y = u < 0.40 ? mix(1.45, 0.78, back) : mix(1.45, 0.78, pull), z = u < 0.40 ? mix(0.62, 0.42, back) + -0.16 * Math.sin((u / 0.40) * Math.PI) : mix(0.62, 0.42, pull);
        q.setFoot(i, on, 0, y * H, z * H, 0.9 - 0.5 * pull, 0.7 + 0.5 * pull);
      }
      q.setFoot(2, on, 0.07 * H, 0, 0.02 * H); q.setFoot(3, on, -0.07 * H, 0, 0.10 * H); return true;
    }
    case 'sniff': { // looping seconds
      const on = smooth(0, 0.4, t), s = Math.sin(t * 1.7), sn = Math.max(0, Math.sin(t * TAU * 2.6)) * (Math.sin(t * 2.3) > -0.3 ? 1 : 0);
      q.add(Ch.PITCH, -0.13 * on); q.add(Ch.BY, -0.06 * H * on); q.add(Ch.NECKP, (-0.92 + 0.05 * sn) * on); q.add(Ch.HEADP, (0.30 - 0.07 * sn) * on);
      q.add(Ch.NECKY, 0.26 * s * on); q.add(Ch.HEADY, 0.16 * Math.sin(t * 1.7 + 0.5) * on); q.add(Ch.TAILY, 0.05 * Math.sin(t * 5)); q.add(Ch.EARP, -0.08 * on); q.add(Ch.BX, 0.012 * s * H * on);
      return true;
    }
    case 'shake': case 'shakeoff': { // timed 0..1, shaking the coat out: starts at the head and runs out through the tail
      const e = (d: number) => smooth(0.05 + d, 0.22 + d, t) * (1 - smooth(0.62 + d, 0.86 + d, t)), w = t * TAU * 7;
      q.add(Ch.HEADR, 0.72 * Math.sin(w) * e(0)); q.add(Ch.TWIST, 0.34 * Math.sin(w - 1.0) * e(0.04)); q.add(Ch.ROLL, 0.12 * Math.sin(w - 1.7) * e(0.07)); q.add(Ch.TAILY, 0.24 * Math.sin(w - 3.0) * e(0.14));
      q.add(Ch.EARY, 0.5 * Math.sin(w - 0.6) * e(0)); q.add(Ch.EARP, 0.4 * e(0)); q.add(Ch.LID, 0.95 * e(0)); q.add(Ch.NECKP, -0.16 * e(0)); q.add(Ch.BY, -0.04 * H * e(0)); q.add(Ch.PITCH, -0.04 * e(0));
      for (let i = 0; i < 4; i++) { const L = q.legs[i]; q.setFoot(i, e(0) * 0.9, L.side * 0.03 * H, 0, (L.front ? 0.03 : -0.03) * H); }
      return true;
    }
    default: return false;
  }
}
