/**
 * Human character animator: blend tree + action layer + inertial cross-fades + procedural layers (foot locking and IK, look-at, aim,
 * leans, breathing, flinch, lantern arm, two-hand grip) + cloth. Clips are authored in tools/assets/anim, see human_clips.ts.
 *
 *   const lib = await loadHumanClips('assets/anim/human.bin');
 *   const anim = createHumanAnimator(gltf.scene, 'kael', lib);
 *   anim.equip(gearGltf.scene);                       // optional: weapons/lantern are parented to the right sockets automatically
 *   each frame: place anim.root from the view (x, y, z, yaw), then anim.update(dt, view)
 *
 * Extras read from ActorView.extra (all optional): lantern (0/1), aimPitch (rad, + = up), hitX / hitZ (direction the blow travels, local:
 * x = right, z = forward), stance (1: the second way of holding the guard), jolt (1 as a blow lands on the guard, falling to 0) with joltX (-1..1, side it came from,
 * + = left), tired (0..1, out of breath), windX / windZ (m/s, world), groundY (world floor height for cloth), listen (0/1, nods along to a speaker), speak (0/1, moves mouth and head without the gestures),
 * lids (0..1, holds the eyelids; for the viewer), lx ly lz lh (a point on the edge being climbed and its height over the start; on a ladder
 * the foot of its rungs and its length).
 */
import type { Object3D } from 'three';
import { createClothSim, type ClothOpts, type ClothSim } from './cloth.ts';
import { BONES, C_CONTACT_L, C_FINGERS, C_HANDDIST, C_LOCK, C_LOOK, C_TWOHAND, CH, HIPS, NB, NC, PARENT, STRIDE, addSample, beginBlend, decodeHumanClips, endBlend, loadHumanClips, phaseTime, sample, type HumanClip, type HumanClipLibrary } from './human_clips.ts';
import { HumanGear } from './human_gear.ts';
import { approach, clamp, clamp01, damp, len2, len3, mix, qbetween, qcopy, qexpmul, qinvmul, qlog, qmul, qmulinv, qnlerp, qrot, qscale, qypr, smooth01, wrapPi, type Arr } from './human_math.ts';
import { HumanRig } from './human_rig.ts';
import { TALKS, TUNING, WAR, buildActions, warlike, type ActionDef, type ActionTable, type HandUse, type HumanStyle, type StyleTuning, type WarStyle } from './human_style.ts';
import { addEyelids } from './eyelids.ts';
import type { ActorView, Animator } from './types.ts';
import { LADDER } from '../../world/entities.ts';

export { decodeHumanClips, loadHumanClips };
export type { HumanClipLibrary, HumanStyle };

export interface HumanAnimator extends Animator {
  readonly rig: HumanRig;
  readonly cloth: ClothSim;
  /** True while the weapon is in the hand (otherwise it sits on its back / hip socket). */
  readonly armed: boolean;
  /** What the hands are doing right now. */
  readonly hands: HandUse;
  /** True while the lantern is held out in the left hand (otherwise it hangs on the belt). */
  readonly lanternInHand: boolean;
  /** Called on every foot plant with the world position and an intensity 0..1. */
  onStep: ((foot: 0 | 1, x: number, y: number, z: number, strength: number) => void) | null;
  /** Clones the weapons this hero uses out of the gear scene and keeps them on the right sockets. tier 2 uses `*_t2` nodes when present. */
  equip(gear: Object3D, tier?: number, made?: string): void;
  /** A copy of something carried, for when it leaves the hand. */
  spare(key: string): Object3D | null;
  /** Diagnostics: contact weight 0..1 and lock mode (0 free, 1 planted, 2 stepping, 3 gait stance) of the left (0) / right (1) foot. */
  footState(i: number): { readonly contact: number; readonly mode: number };
  /** Forget all history (teleport, respawn, cut). */
  reset(): void;
}

interface Foot {
  thigh: number; calf: number; foot: number; toe: number; side: number;
  /** 0 free, 1 planted, 2 stepping to the animated position, 3 stance phase of a gait. */
  mode: number;
  ax: number; az: number; ayaw: number; sx: number; sz: number; syaw: number; t: number; dur: number; settle: number; lift: number;
  /** Offset final - animated (world), and the last final placement. */
  ox: number; oz: number; oyaw: number; lx: number; lz: number; lyaw: number; valid: boolean;
  /** Animated ankle in character space, flat-ground corrected, and its rotation. */
  p: Float64Array; q: Float64Array; contact: number; down: boolean;
}

/** Ledges the three clips of a climb were made for (tools/assets/anim/moves_climb.py), and the part of the cycle on a ladder after which a hand or foot lets go to reach for the next rung. */
const HAULS = [0.55, 1, 1.55], SWING = 0.64;
const fract = (x: number): number => x - Math.floor(x);

const foot = (l: boolean): Foot => ({
  thigh: l ? 14 : 18, calf: l ? 15 : 19, foot: l ? 16 : 20, toe: l ? 17 : 21, side: l ? 1 : -1, mode: 0, ax: 0, az: 0, ayaw: 0, sx: 0, sz: 0, syaw: 0, t: 0, dur: 0.2, settle: 0, lift: 0,
  ox: 0, oz: 0, oyaw: 0, lx: 0, lz: 0, lyaw: 0, valid: false, p: new Float64Array(3), q: new Float64Array(4), contact: 1, down: true,
});

const PI = Math.PI;
const mixIn = (acc: Arr, c: HumanClip, phase: number, w: number): void => { if (w > 1e-3) addSample(acc, c, phase * c.dur, w); };
const slew = (cur: number, to: number, dt: number): number => (to > cur ? Math.min(to, cur + dt * 11) : Math.max(to, cur - dt * 6));
/** Kael's arm length: authored two-hand grip distances are scaled by it. */
const REF_ARM = 0.538;

class Impl implements HumanAnimator {
  readonly rig: HumanRig;
  readonly cloth: ClothSim;
  armed = false;
  hands: HandUse = 'auto';
  lanternInHand = false;
  onStep: HumanAnimator['onStep'] = null;

  private readonly tune: StyleTuning;
  private readonly actions: ActionTable;
  private readonly c: Record<'idle' | 'walk' | 'run' | 'sprint' | 'crouch' | 'crouchIdle' | 'back' | 'left' | 'right' | 'sway' | 'ready' | 'carry' | 'lantern' | 'draw', HumanClip>;
  private readonly idles: HumanClip[]; private readonly lib: HumanClipLibrary;
  private talks: { clip: HumanClip; time: number }[] = []; private talkI = 0; private talkT = 0; private wasTalk = -9; private talkW = 0; private listenW = 0;
  private gear: HumanGear | null = null;

  // poses
  private readonly A = new Float64Array(STRIDE);
  private readonly L = new Float64Array(STRIDE);
  private readonly T = new Float64Array(STRIDE);
  private readonly X = new Float64Array(STRIDE);
  private readonly F = new Float64Array(STRIDE);
  private cur = new Float64Array(STRIDE);
  private prev = new Float64Array(STRIDE);
  private readonly ready: Float64Array; private readonly carry: Float64Array; private readonly lantern: Float64Array;
  // inertial cross-fade
  private readonly x0 = new Float64Array(NB * 3 + 3 + NC);
  private readonly v0 = new Float64Array(NB * 3 + 3 + NC);
  private readonly T0 = new Float64Array(STRIDE); private prime = false; private it = 9; private rate = 14; private dtPrev = 1 / 60;
  // state
  private def: ActionDef | null = null;
  private base = 0; // 0 ground, 1 air, 2 climb
  private phase = 0; private deadT = 0;
  private first = true;
  private sm = 0; private slow = 0; private dx = 0; private dz = 1; private cyc = 0.1; private moveW = 0; private wl = 1; private psi = 0; private crouchW = 0; private readyW = 0; private armedW = 0; private lanternW = 0; private aimW = 0; /** Hands were on a machine a moment ago: the lantern stays on the belt, or it would swing through the handle. */ private workT = 0;
  private combat = 0; private tall = 0; private drawT = -1; private drawTo = false;
  private time = 0; private idleT = 0;
  private idleA = 0; private idleB = 0; private idleMix = 0; private idleNext = 9; private seed: number;
  private lvx = 0; private lvz = 0; private leanP = 0; private leanR = 0;
  private hipG = 0; private imp = 0; private impV = 0; private fall = 0; private shiftX = 0; private shiftZ = 0;
  private lookY = 0; private lookP = 0; private lookW = 0; private glanceY = 0; private glanceP = 0; private glanceT = 2; private eyeY = 0; private eyeP = 0; private sacY = 0; private sacP = 0; private sacT = 0;
  private lastHurt = 99; private hitYaw = 0; private hitPitch = -1; private exert = 0; private breath = 0; private jaw = 0;
  private give = 0; private giveV = 0; private giveX = 0; private lastJolt = 0; private spent = 0;
  private grip = new Float32Array(4); private gripSg = 0; private gripK = 0;
  private lastX = NaN; private lastY = 0; private lastZ = 0;
  private readonly feet = [foot(true), foot(false)];
  private readonly q = new Float64Array(16); private readonly v = new Float64Array(12); private readonly goal = new Float64Array(6);
  private readonly wind: ClothOpts = { windX: 0, windY: 0, windZ: 0, groundY: undefined };
  private readonly blink: { mesh: { morphTargetInfluences?: number[] }; i: number }[] = []; private blinkT = 2; private lid = 0; private gazeP = 0;

  constructor(readonly root: Object3D, readonly style: HumanStyle, lib: HumanClipLibrary) {
    this.rig = new HumanRig(root); this.cloth = createClothSim(root); this.tune = TUNING[style]; this.actions = buildActions(style, lib);
    const k = lib.clips, war = (this.war = warlike(style) ? WAR[style] : null), stance = war ?? { ready: `${style === 'npc' ? 'kael' : style}_ready`, carry: `${style === 'npc' ? 'kael' : style}_carry` };
    this.c = { idle: k.idle, walk: k.walk, run: k.run, sprint: k.sprint, crouch: k.crouch_walk, crouchIdle: k.crouch_idle, back: k.back, left: k.strafe_l, right: k.strafe_r, sway: k.sway, ready: k[stance.ready], carry: k[stance.carry], lantern: k.lantern, draw: style === 'kael' || style === 'nyra' ? k.draw_hip : k.draw_back };
    this.idles = style === 'npc' ? [k.idle, k.idle_folded, k.idle_shift, k.idle_hips] : [k.idle, k.idle_shift]; this.lib = lib;
    const pose = (c: HumanClip) => { const p = new Float64Array(STRIDE); sample(p, c, 0); return p; };
    this.ready = pose(this.c.ready); this.carry = pose(this.c.carry); this.lantern = pose(this.c.lantern);
    if (war?.other) this.other = { clip: k[war.other + '_ready'], ready: [this.ready, pose(k[war.other + '_ready'])], carry: [this.carry, pose(k[war.other + '_carry'])], w: 0 }; if (this.other) { this.ready = new Float64Array(this.ready); this.carry = new Float64Array(this.carry); }
    let h = 7; for (const ch of root.uuid) h = (h * 31 + ch.charCodeAt(0)) % 9973; this.seed = h / 9973; this.idleT = this.seed * 6; this.breath = this.seed * 6; this.idleA = this.idleB = Math.floor(this.seed * this.idles.length);
    addEyelids(root); root.traverse((o) => { const d = (o as { morphTargetDictionary?: Record<string, number> }).morphTargetDictionary; if (d) for (const n in d) if (/blink|eyes?_?clos/i.test(n)) this.blink.push({ mesh: o as never, i: d[n] }); });
    this.armed = style === 'elara' || !!war; this.armedW = this.armed ? 1 : 0;
  }

  spare(key: string): Object3D | null { return this.gear?.copy(key) ?? null; }
  equip(gear: Object3D, tier = 1, made = ''): void { this.gear?.dispose(); this.gear = new HumanGear(this.rig, this.style, gear, tier, made); }

  footState(i: number): Foot { return this.feet[i]; }

  reset(): void {
    this.first = true; this.cloth.reset(); this.gear?.reset();
    for (const f of this.feet) { f.mode = 0; f.ox = f.oz = f.oyaw = 0; f.valid = false; }
    this.sm = this.slow = this.leanP = this.leanR = this.hipG = this.imp = this.impV = this.shiftX = this.shiftZ = this.lookY = this.lookP = 0; this.lastX = NaN; this.combat = this.exert = this.readyW = this.give = this.giveV = this.lastJolt = this.spent = 0; this.drawT = -1; this.armed = this.style === 'elara' || !!this.war; this.def = null; this.base = 0; this.lastHurt = 99;
  }

  // --- base layer --------------------------------------------------------------------------------------------------------
  private locomotion(dt: number, v: ActorView, speed: number, psi: number): void {
    const { L, c, rig } = this, leg = rig.leg * rig.scale, vn = this.sm / leg;
    const turn = Math.cos(psi), tsin = Math.sin(psi), x = this.dx * turn - this.dz * tsin, z = this.dx * tsin + this.dz * turn; // travel direction in the turned hip frame
    let f = z > 0 ? z : 0, b = z < 0 ? -z : 0, s = Math.abs(x);
    const wantMove = vn < 0.02 ? 0 : Math.sqrt(clamp01(vn / (c.walk.vz * 0.8)));
    if (this.moveW < 0.03 && wantMove > 0.03 && speed > 0.05) this.cyc = x > 0.7 ? 0.62 : 0.12; // set off with the leg that is free to swing
    this.moveW = this.first ? wantMove : Math.max(wantMove, this.moveW - dt * 5.5); const m = this.moveW, cr = this.crouchW;
    const t = clamp01((vn - c.walk.vz) / (c.run.vz - c.walk.vz)), wr1 = smooth01((t - 0.12) / 0.66), ws1 = smooth01((vn - c.run.vz * 1.04) / (c.sprint.vz - c.run.vz * 1.04));
    const first = this.first, wr = (this.wRun = first ? wr1 : slew(this.wRun, wr1, dt)), ws = (this.wSprint = first ? ws1 : slew(this.wSprint, ws1, dt));
    // Stride length per direction; weights are chosen so that the blended displacement points exactly along the travel direction.
    const side = x > 0 ? c.left : c.right, SF = (1 - cr) * ((1 - wr) * c.walk.vz * c.walk.dur + wr * ((1 - ws) * c.run.vz * c.run.dur + ws * c.sprint.vz * c.sprint.dur)) + cr * c.crouch.vz * c.crouch.dur;
    const SB = (1 - cr) * -c.back.vz * c.back.dur + cr * c.crouch.vz * c.crouch.dur, SS = Math.abs(side.vx) * side.dur; f /= SF; b /= SB; s /= SS; const n = f + b + s || 1; f /= n; b /= n; s /= n;
    const fw = f * (1 - cr) * (1 - wr), fr = f * (1 - cr) * wr * (1 - ws), fs = f * (1 - cr) * wr * ws, fc = (f + b) * cr, bk = b * (1 - cr), stride = m / n;
    if (stride > 1e-4) { let r = Math.min(speed / leg / stride, 3.4); if (cr > 0.5 && b > f) r = -r; this.cyc += r * dt; this.cyc -= Math.floor(this.cyc); }
    const p = this.cyc; beginBlend(L);
    mixIn(L, c.walk, p, m * fw); mixIn(L, c.run, p, m * fr); mixIn(L, c.sprint, p, m * fs); mixIn(L, c.crouch, p, m * fc); mixIn(L, c.back, p, m * bk); mixIn(L, side, p, m * s);
    const i = 1 - m;
    if (i > 1e-3) {
      const calm = i * (1 - cr) * (1 - this.readyW), rd = i * (1 - cr) * this.readyW, k = this.idleMix;
      if (calm > 1e-3) { if (k < 1) addSample(L, this.idles[this.idleA], this.idleT, calm * (1 - k)); if (k > 0) addSample(L, this.idles[this.idleB], this.idleT, calm * k); }
      if (rd > 1e-3) { const o = this.other?.w ?? 0; if (o < 1) addSample(L, c.ready, 0, rd * (1 - o)); if (o > 0) addSample(L, this.other!.clip, 0, rd * o); } if (i * cr > 1e-3) addSample(L, c.crouchIdle, 0, i * cr);
    }
    endBlend(L); let sum = 0; sum = m * (fw + fr + fs + fc + bk + s) + i; if (sum > 0) for (let j = HIPS; j < STRIDE; j++) L[j] /= sum;
    L[HIPS + 1] -= 0.15 * cr * m * s;
    // side steps in a guard-like posture keep the arms quiet
    if (psi) this.turnLower(L, psi);
    const run = smooth01((this.sm - 1.6) / 2.4), up = this.readyW * (1 - run) * 0.7 * m * (1 - cr);
    if (up > 0.01) for (let j = 1; j < 14; j++) qnlerp(L, j * 4, L, j * 4, this.ready, j * 4, j < 6 ? up * 0.6 : up);
    if (this.war && up > 0.01) { const w = up / 0.7; L[C_TWOHAND] = mix(L[C_TWOHAND], this.ready[C_TWOHAND], w); L[C_HANDDIST] = mix(L[C_HANDDIST], this.ready[C_HANDDIST], w); } // both fists stay on the haft while she goes round somebody
    this.runW = run;
  }
  /** What she is, if she is one of the other side; and how she stands with her other weapon. */ private readonly war: (typeof WAR)[WarStyle] | null; private readonly other: { clip: HumanClip; ready: [Float64Array, Float64Array]; carry: [Float64Array, Float64Array]; w: number } | null = null;
  private changeOver(dt: number, want: number): void {
    const o = this.other!; if (o.w === want) return; o.w = this.first ? want : slew(o.w, want, dt * 1.4); for (const [to, [a, b]] of [[this.ready, o.ready], [this.carry, o.carry]] as const) { for (let j = 0; j < HIPS; j += 4) qnlerp(to, j, a, j, b, j, o.w); for (let j = HIPS; j < STRIDE; j++) to[j] = mix(a[j], b[j], o.w); }
  }
  private runW = 0; private wRun = 0; private wSprint = 0;

  /** Yaw the hips and legs under an upper body that keeps facing forward. */
  private turnLower(P: Arr, a: number): void {
    const q = this.q; const s = Math.sin(a), co = Math.cos(a), x = P[HIPS], z = P[HIPS + 2]; P[HIPS] = x * co + z * s; P[HIPS + 2] = -x * s + z * co;
    qypr(q, 0, a, 0, 0); qmul(P, 0, q, 0, P, 0); qypr(q, 0, -a * 0.27, 0, 0); for (let j = 1; j < 4; j++) qmul(P, j * 4, q, 0, P, j * 4);
  }

  /** T = action pose A with legs taken from the base pose L by weight wl; the chest keeps the orientation the action authored. */
  private compose(wl: number): void {
    const { A, L, T, q } = this;
    if (wl < 0.002) { T.set(A); return; }
    qnlerp(T, 0, A, 0, L, 0, wl); for (let i = 0; i < 3; i++) T[HIPS + i] = mix(A[HIPS + i], L[HIPS + i], wl);
    // global chest of the action, redistributed over the spine from the blended hips
    qcopy(q, 0, A, 0); for (let j = 1; j < 4; j++) qmul(q, 0, q, 0, A, j * 4);
    qinvmul(q, 4, T, 0, q, 0); qscale(q, 8, q, 4, 0.3); qscale(q, 12, q, 4, 0.34);
    for (let j = 1; j < 4; j++) { if (j < 3) qcopy(T, j * 4, q, j === 1 ? 8 : 12); else { qmul(q, 8, q, 8, q, 12); qinvmul(T, 12, q, 8, q, 4); } }
    if (wl < 1) { // near standing the authored spine curve wins
      for (let j = 1; j < 4; j++) qnlerp(T, j * 4, A, j * 4, T, j * 4, smooth01(wl * 3));
    }
    for (let j = 4; j < 14; j++) qcopy(T, j * 4, A, j * 4);
    for (let j = 14; j < NB; j++) qnlerp(T, j * 4, A, j * 4, L, j * 4, wl);
    for (let j = CH; j < STRIDE; j++) T[j] = A[j]; T[C_CONTACT_L] = mix(A[C_CONTACT_L], L[C_CONTACT_L], wl); T[C_CONTACT_L + 1] = mix(A[C_CONTACT_L + 1], L[C_CONTACT_L + 1], wl); T[C_LOCK] = mix(A[C_LOCK], L[C_LOCK], wl);
  }

  private startFade(rate: number): void {
    const { cur, prev, T, x0, v0, q } = this, k = 0.55 / Math.max(this.dtPrev, 1 / 240);
    for (let b = 0; b < NB; b++) {
      const i = b * 4, j = b * 3; qmulinv(q, 0, cur, i, T, i); qlog(x0, j, q, 0); qmulinv(q, 0, cur, i, prev, i); qlog(v0, j, q, 0);
      const l = len3(v0[j], v0[j + 1], v0[j + 2]) * k, m = l > 9 ? (9 / l) * k : k; v0[j] *= m; v0[j + 1] *= m; v0[j + 2] *= m;
    }
    for (let i = 0; i < 3 + NC; i++) { const j = NB * 3 + i; x0[j] = cur[HIPS + i] - T[HIPS + i]; v0[j] = i < 3 ? clamp((cur[HIPS + i] - prev[HIPS + i]) * k, -2, 2) : 0; }
    this.it = 0; this.rate = rate; this.T0.set(T); this.prime = true;
  }
  private fade(dt: number): void {
    if (this.prime && this.it > 0) { // first step after a change: the target may start at full speed (chained attacks), so ease into its velocity as well
      this.prime = false; const { T, T0, v0, q } = this; for (let b = 0; b < NB; b++) { const j = b * 3; qmulinv(q, 0, T, b * 4, T0, b * 4); qlog(q, 4, q, 0); const l = len3(q[4], q[5], q[6]) / dt, k = Math.min(1, 32 / (l + 1e-6)) / dt; v0[j] -= q[4] * k; v0[j + 1] -= q[5] * k; v0[j + 2] -= q[6] * k; }
    }
    const out = this.prev, T = this.T; this.it += dt; const e = Math.exp(-this.rate * this.it), a = (1 + this.rate * this.it) * e, b = this.it * e; // out: recycled buffer
    if (a < 0.0015) out.set(T);
    else {
      const { x0, v0 } = this;
      for (let i = 0, j = 0; i < HIPS; i += 4, j += 3) qexpmul(out, i, x0[j] * a + v0[j] * b, x0[j + 1] * a + v0[j + 1] * b, x0[j + 2] * a + v0[j + 2] * b, T, i);
      for (let i = 0; i < 3 + NC; i++) { const j = NB * 3 + i; out[HIPS + i] = T[HIPS + i] + x0[j] * a + v0[j] * b; }
    }
    this.prev = this.cur; this.cur = out;
  }

  // --- helpers on the working pose F and the global arrays D, P ------------------------------------------------------------
  /** Applies a character-space rotation to bone b on top of its pose. */
  private twist(b: number, yaw: number, pitch: number, roll: number): void { const q = this.q; qypr(q, 0, yaw, pitch, roll); this.rotG(b, 0); }
  private rotG(b: number, o: number): void {
    const D = this.rig.D, F = this.F, i = b * 4, p = PARENT[b]; qmul(D, i, this.q, o, D, i);
    if (p < 0) qcopy(F, i, D, i); else qinvmul(F, i, D, p * 4, D, i);
  }

  /** Two-bone IK: joints a (root), b (mid), c (end) with bone lengths la, lb to `goal` (target xyz, bend direction xyz in the upper bone's frame). Works on globals; keeps the bend direction. */
  private ik(a: number, b: number, c: number, la: number, lb: number): void {
    const { D, P, off } = this.rig, q = this.q, v = this.v, g = this.goal, tx = g[0], ty = g[1], tz = g[2], fx = g[3], fy = g[4], fz = g[5], ai = a * 3, ci = c * 3;
    const ax = P[ai], ay = P[ai + 1], az = P[ai + 2]; let dx = tx - ax, dy = ty - ay, dz = tz - az; let d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6; dx /= d; dy /= d; dz /= d;
    const L = la + lb, soft = L * 0.985, end = L * 0.9985; if (d > soft) d = soft + (end - soft) * (1 - Math.exp(-(d - soft) / (end - soft))); d = Math.max(d, Math.abs(la - lb) + 0.02 * L);
    // swing the current limb onto the target line, then use its bend direction as pole
    qbetween(q, 0, P[ci] - ax, P[ci + 1] - ay, P[ci + 2] - az, dx, dy, dz); qmul(q, 4, q, 0, D, a * 4); qmul(q, 8, q, 0, D, b * 4);
    qrot(v, 0, q, 4, fx, fy, fz); let px = v[0], py = v[1], pz = v[2]; const k = px * dx + py * dy + pz * dz; px -= dx * k; py -= dy * k; pz -= dz * k; const pl = Math.sqrt(px * px + py * py + pz * pz) || 1; px /= pl; py /= pl; pz /= pl;
    const x = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(la * la - x * x, 0));
    const kx = dx * x + px * h, ky = dy * x + py * h, kz = dz * x + pz * h, bi = b * 3; P[bi] = ax + kx; P[bi + 1] = ay + ky; P[bi + 2] = az + kz;
    qrot(v, 0, q, 4, off[bi], off[bi + 1], off[bi + 2]); qbetween(q, 0, v[0], v[1], v[2], kx, ky, kz); qmul(D, a * 4, q, 0, q, 4);
    const ex = ax + dx * d, ey = ay + dy * d, ez = az + dz * d; qmul(q, 8, q, 0, q, 8); qrot(v, 0, q, 8, off[ci], off[ci + 1], off[ci + 2]);
    qbetween(q, 0, v[0], v[1], v[2], ex - P[bi], ey - P[bi + 1], ez - P[bi + 2]); qmul(D, b * 4, q, 0, q, 8); P[ci] = ex; P[ci + 1] = ey; P[ci + 2] = ez;
  }

  update(dt: number, v: ActorView): void {
    if (!(dt > 0)) dt = 1e-4; const real = dt; if (dt > 0.1) dt = 0.1;
    const { rig, tune, T, F } = this, { D, P } = rig, leg = rig.leg, cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), S = this.root.scale.y || 1;
    this.time += dt;
    const jump = len3(v.x - this.lastX, v.y - this.lastY, v.z - this.lastZ); if (!(jump < 1.5 + real * 14)) this.reset();

    // ---- movement in the character frame
    let mx = v.vx * cy - v.vz * sy, mz = v.vx * sy + v.vz * cy, speed = len2(mx, mz);
    if (speed < 0.02 && v.speed > 0.05) { speed = v.speed; mx = -v.localMoveX * speed; mz = v.localMoveZ * speed; }
    if (this.first) { this.sm = this.slow = speed; if (speed > 0.1) { this.dx = mx / speed; this.dz = mz / speed; } this.lvx = v.vx; this.lvz = v.vz; }
    this.sm += (speed - this.sm) * damp(speed > this.sm ? 11 : 15, dt); if (this.sm < 0.01) this.sm = 0; this.slow += (speed - this.slow) * damp(8, dt);
    if (speed > 0.12) { const k = damp(13, dt); this.dx += (mx / speed - this.dx) * k; this.dz += (mz / speed - this.dz) * k; const l = len2(this.dx, this.dz); if (l > 0.05) { this.dx /= l; this.dz /= l; } else { this.dx = mx / speed; this.dz = mz / speed; } }

    // ---- which action
    let def: ActionDef | null = null, phase = v.phase; const act = v.action, mantle = act === 'mantle', off = act === 'leap_on' || act === 'stab_on' || (act === 'vault_off' && v.mode === 'air'), base = mantle || off || act === 'dodge' ? 0 : v.mode === 'air' ? 1 : v.mode === 'climb' ? 2 : 0;
    if (v.mode === 'dead') { def = this.actions.dead; this.deadT = this.def === def ? this.deadT + dt : 0; phase = this.deadT; }
    else if (v.mode === 'downed' && act !== 'revive') { def = this.actions.get('downed')!; if (act !== 'downed') phase = 1; }
    else if (act) def = this.actions.get(act === 'hop' ? (v.extra.way ? (v.extra.way > 0 ? 'hop_l' : 'hop_r') : 'hop_b') : act) ?? null;
    if (def && base === 1 && def.name === 'jump') { if (phase > 0.97) def = null; else phase = 0.45 + phase * 0.55; }
    if (def && base === 1 && def.name === 'land') def = null;
    if (!def && v.guard && base === 0 && v.mode === 'ground') def = this.actions.get(v.extra.ready ? 'aim' : v.extra.stance === 1 ? 'guard2' : 'guard') ?? null;
    const changed = def !== this.def || base !== this.base || (!!def && !def.loop && !def.hold && phase < this.phase - 0.25);

    // ---- slow state variables
    const attack = !!def && !def.hold && def.clip.marks.length > 2, fresh = v.hurt < this.lastHurt - 0.02 && v.hurt < 0.5;
    const fighting = !!def && (def.hands === 'weapon' || def.hands === 'bow' || def.hands === 'knives');
    if (fighting || v.alert > 0.35) this.combat = 4; else this.combat = Math.max(0, this.combat - dt); if (v.mode !== 'ground' && v.mode !== 'air' && !off) this.combat = 0;
    this.readyW = approach(this.readyW, this.combat > 0 && this.style !== 'npc' ? 1 : 0, 6, dt); this.crouchW = approach(this.crouchW, v.crouch ? 1 : 0, 9, dt); this.aimW = approach(this.aimW, def ? def.aim : 0, 12, dt);
    if (this.other) this.changeOver(dt, v.extra.other ? 1 : 0); this.updateArmed(dt, def, fighting, base === 2);
    const leftBusy = (!!def && def.left && !(def.hands === 'auto' && def.name === 'jump') && !v.grip) || (this.workT = v.grip ? 0.9 : Math.max(0, this.workT - dt)) > 0 || (this.armed && (this.style === 'nyra' || this.style === 'bram' || !!this.war)) || v.mode === 'downed' || v.mode === 'dead' || base === 2;
    this.lanternInHand = !!v.extra.lantern && !leftBusy; this.lanternW = approach(this.lanternW, this.lanternInHand ? 1 : 0, 10, dt);
    this.idleT += dt; this.updateIdles(dt, v);

    // ---- sample action, base, compose
    if (def?.name === 'talk') this.speak(dt, v.kind); else if (def) sample(this.A, def.clip, def.loop ? phase : def.hold ? 0 : phaseTime(def.clip, phase));
    if (mantle && def) { // between the two clips whose ledges are next to this one in height
      const h = clamp(v.extra.lh ?? 1, HAULS[0], HAULS[2]), i = h > HAULS[1] ? 1 : 0, w = (h - HAULS[i]) / (HAULS[i + 1] - HAULS[i]), X = this.X, [a, b] = [this.actions.haul[i], this.actions.haul[i + 1]];
      sample(this.A, a, phaseTime(a, phase)); sample(X, b, phaseTime(b, phase)); for (let j = 0; j < HIPS; j += 4) qnlerp(this.A, j, this.A, j, X, j, w); for (let j = HIPS; j < STRIDE; j++) this.A[j] = mix(this.A[j], X[j], w); this.fall = 0;
    }
    let psiT = 0; const auto = !def || def.legs === 'auto';
    if (def && auto && base === 0) psiT = clamp(wrapPi(2 * Math.atan2(this.A[1], this.A[3])) * 0.62, -0.62, 0.62);
    if (base === 0 && auto && this.sm > 1.2) { const a = Math.atan2(this.dx, this.dz), aa = Math.abs(a) < 1.9 ? clamp(a, -0.95, 0.95) : clamp(wrapPi(a - PI), -0.7, 0.7); psiT = mix(psiT, aa, smooth01((this.sm - 1.4) / 2)); }
    this.psi = this.first ? psiT : approach(this.psi, psiT, 9, dt);
    if (base === 1) sample(this.L, this.actions.air, clamp01(0.5 - v.vy / 9));
    else if (base === 2) { this.rungAt(dt, v); this.cyc = fract(this.rungC); sample(this.L, this.actions.climb, this.cyc * this.actions.climb.dur); }
    else this.locomotion(dt, v, speed, this.psi);
    let want = !def ? 1 : def.legs === 'own' && base === 0 ? 0 : base !== 0 ? 1 : smooth01((this.slow - 0.4) / 0.9);
    if (attack && want > this.wl && phase > 0.85 && phase < 2.2) want = this.wl; // a lunge inside a cut is not a run
    this.wl = changed || this.first ? want : approach(this.wl, want, 9, dt);
    if (!def) T.set(this.L); else this.compose(this.wl);
    if (def && v.grip) for (let s = 0; s < 2; s++) if (!v.grip[s * 4 + 3] && v.grip[(1 - s) * 4 + 3]) for (let j = 6 + s * 4; j < 10 + s * 4; j++) qnlerp(T, j * 4, T, j * 4, this.L, j * 4, 0.85); // the hand that has nothing to do hangs at ease
    this.overlayArms(!def ? 1 : 0, base);
    if (this.drawT >= 0) { // draw / stow gesture; part of the target pose, so an interrupting action cross-fades out of it
      const X = this.X, w = smooth01(Math.sin(PI * clamp01(this.drawT / 0.5)) * 1.5); sample(X, this.c.draw, (this.drawT / 0.5) * this.c.draw.dur); for (let j = 10; j < 14; j++) qnlerp(T, j * 4, T, j * 4, X, j * 4, w); if (this.style === 'nyra') this.mirrorArm(X, w);
    }
    if (this.first) { this.cur.set(T); this.prev.set(T); this.it = 9; } else if (changed) this.startFade(def ? def.blend : base === 1 ? 18 : this.base === 1 ? 24 : this.def && this.def.hold ? 16 : 11);
    this.fade(dt); this.dtPrev = dt;
    const grounded = base === 0 && v.mode !== 'dead' && !mantle && !off;

    // ---- working copy: additive layers in local space
    F.set(this.cur); const c = this.c, L = this.lantern;
    const still = 1 - this.moveW * this.wl, calm = def && !def.hold ? 0.25 : 1, sway = tune.idleSway * (this.readyW * 0.6 + 0.4) * calm * still * (grounded && F[C_LOCK] > 0.4 ? 1 : 0);
    if (sway > 0.02 && (!def || def.hold || def.legs === 'auto')) { const X = this.X; sample(X, c.sway, this.idleT * 0.8); for (let j = 1; j < 14; j++) { qscale(this.q, 0, X, j * 4, sway); qmul(F, j * 4, this.q, 0, F, j * 4); } for (let j = 0; j < 3; j++) F[HIPS + j] += X[HIPS + j] * sway; }
    if (this.lanternW > 0.01) {
      const w = this.lanternW, bob = Math.sin(this.cyc * 4 * PI) * 0.05 * this.moveW + Math.sin(this.time * 1.7) * 0.012;
      for (let j = 6; j < 10; j++) qnlerp(F, j * 4, F, j * 4, L, j * 4, w); qypr(this.q, 0, 0, bob * w, 0); qmul(F, 28, this.q, 0, F, 28); for (let j = 0; j < 3; j++) F[C_FINGERS + j] = mix(F[C_FINGERS + j], L[C_FINGERS + j], w);
    }
    // ---- feet of the animated pose (before any body offset)
    rig.fk(F); this.feetTargets(dt, v, cy, sy, S, grounded, def, phase); if (base === 2) this.feetOnRungs(v, cy, sy, S); else if (mantle) this.feetOnEdge(v, cy, sy, S);

    // ---- body offsets
    const ax = this.first ? 0 : (v.vx - this.lvx) / dt, az = this.first ? 0 : (v.vz - this.lvz) / dt; this.lvx = v.vx; this.lvz = v.vz;
    const lax = clamp(ax * cy - az * sy, -25, 25), laz = clamp(ax * sy + az * cy, -25, 25), upright = grounded && auto ? 1 : 0;
    this.leanP = approach(this.leanP, clamp(laz * 0.016, -0.2, 0.24) * tune.lean * upright, 7, dt); this.leanR = approach(this.leanR, clamp(lax * -0.010 - v.turnRate * speed * 0.022, -0.26, 0.26) * tune.lean * upright, 7, dt);
    if (base === 1) this.fall = Math.min(v.vy, 0); else if (this.base === 1 && this.fall < -1.5) { this.impV += this.fall * 0.34; this.fall = 0; }
    this.impV += (-190 * this.imp - 21 * this.impV) * Math.min(dt, 0.03); this.imp = clamp(this.imp + this.impV * Math.min(dt, 0.03), -0.3, 0.05);
    let nx = 0, nz = 0; if (grounded && v.ny > 0.3) { nx = (v.nx * cy - v.nz * sy) / v.ny; nz = (v.nx * sy + v.nz * cy) / v.ny; const l = len2(nx, nz); if (l > 0.9) { nx *= 0.9 / l; nz *= 0.9 / l; } }
    const gl = this.ground(0, nx, nz), gr = this.ground(1, nx, nz), up = this.wl;
    this.hipG = approach(this.hipG, grounded ? Math.min(gl, gr) : 0, 12, dt);
    const holdDrop = def && auto && base === 0 ? Math.max(0, -this.A[HIPS + 1]) * 0.7 * up * leg : 0, coil = Math.max(this.readyW, this.moveW * 0.8), /* the fighter's bent knees belong to moving and fighting; at ease everybody stands up straight */ drop = (tune.drop * leg * (def ? up * 0.5 : coil) * (grounded ? 1 : 0)) + holdDrop - 0.013 * leg * (this.tall = approach(this.tall, grounded && !attack && !def?.hold ? (1 - coil) * (1 - this.crouchW) : 0, 6, dt));
    const h1 = Math.sin(this.leanP), h2 = Math.sin(this.leanR); let ox = this.feet[0].ox + this.feet[1].ox, oz = this.feet[0].oz + this.feet[1].oz; { const wx = ox * cy - oz * sy; oz = ox * sy + oz * cy; ox = wx; }
    this.shiftX = approach(this.shiftX, clamp(ox * 0.32 / S, -0.14, 0.14), 12, dt); this.shiftZ = approach(this.shiftZ, clamp(oz * 0.32 / S, -0.14, 0.14), 12, dt);
    F[HIPS] += (-h2 * 0.6 * leg + this.shiftX) / leg; F[HIPS + 1] += (this.hipG - drop) / leg + this.imp; F[HIPS + 2] += (h1 * 0.6 * leg + this.shiftZ) / leg;

    // ---- a blow on the guard: driven in, turned away from it, and pushed back out; and the slump of someone out of breath
    const G = tune.give, gv = this.recoil(dt, v, def), tw = (this.spent = approach(this.spent, def && !def.hold ? 0 : clamp01(v.extra.tired ?? 0) * (def ? 0.35 : 1) * (1 - 0.7 * this.moveW) * (v.mode === 'ground' ? 1 : 0), def && !def.hold ? 16 : 3, dt));
    F[HIPS + 1] -= Math.abs(gv) * G.dip * 0.085 + tw * 0.018; F[HIPS + 2] -= gv * G.back * 0.085;

    // ---- spine: leans, breathing, flinch, aim
    const hw = this.flinch(dt, v, act, fresh, def); this.exert = approach(this.exert, clamp01((this.sm - 2.5) / 3.5) + (attack ? 0.5 : 0), this.exert < 0.5 ? 0.5 : 0.25, dt);
    const ex = clamp01(this.exert) * 0.8 + (v.mode === 'downed' ? 0.8 : 0) + (1 - clamp01(v.hp * 2.5)) * 0.5 + tw * 0.75; this.breath += dt * (1.5 + ex * 3.2); const br = Math.sin(this.breath) * (0.012 + ex * 0.024) * (v.mode === 'dead' ? 0 : 1);
    const aim = clamp((v.extra.aimPitch ?? 0), -1.1, 1.1) * this.aimW, hy = this.hitYaw * hw, hp = this.hitPitch * hw, tp = tune.pitch * (def ? up * 0.4 : tune.pitch > 0 ? 0.25 + 0.75 * coil : 1) * (1 - this.runW * 0.5) - nz * 0.16 * this.moveW, sw = (tune.sway - 1) * this.moveW * up;
    const gy = gv * G.turn * (this.giveX * 0.34 + (G.l - G.r) * 0.14), gp = gv * G.back * -0.12, heave = tw * (0.03 + 0.03 * Math.sin(this.breath)), sp = tw * 0.1; // recoil: the side that was hit goes back; breath: chest sunk and working
    const legs = this.moveW * up; const roll = Math.sin(this.cyc * 2 * PI + 0.6) * 0.045 * sw;
    P[0] = rig.hipX + F[HIPS] * leg; P[1] = rig.hipY + F[HIPS + 1] * leg; P[2] = rig.hipZ + F[HIPS + 2] * leg;
    qcopy(D, 0, F, 0); this.twist(0, 0, this.leanP + hp * 0.2, this.leanR + roll);
    rig.fkBone(F, 1); this.twist(1, gy * 0.3, tp * 0.4 - aim * 0.16 + hp * 0.3 + gp * 0.4 + sp * 0.3, -roll * 0.9 - this.leanR * 0.2);
    rig.fkBone(F, 2); this.twist(2, hy * 0.3 + gy * 0.35, tp * 0.4 - aim * 0.26 + hp * 0.4 + gp * 0.3 + sp * 0.4 - br * 0.5, gv * this.giveX * 0.05);
    rig.fkBone(F, 3); this.twist(3, hy * 0.7 + gy * 0.35, tp * 0.2 - aim * 0.33 + hp * 0.5 + gp * 0.3 + sp * 0.6 - br, gv * this.giveX * 0.07 - roll * 0.7);
    rig.fkBone(F, 4); this.twist(4, -hy * 0.4 - gy * 0.8, br * 0.9 - tp * 0.6 - aim * 0.1 - hp * 0.5 - gp * 0.2 - sp * 0.5 - this.leanP * 0.5, -this.leanR * 0.4);
    rig.fkBone(F, 5); if (this.downW > 0.01 && base === 2) this.twist(5, 0.5 * this.downW, 0.75 * this.downW, 0); this.lookAt(dt, v, cy, sy, F[C_LOOK] * (v.mode === 'dead' ? 0 : 1), hp);
    const carryA = tune.arms * (def ? 0 : 1) * (0.4 + 0.6 * legs);
    for (let a = 6; a < 14; a += 4) {
      const sd = a === 6 ? 1 : -1; rig.fkBone(F, a); this.twist(a, 0, 0, sd * (br * 0.9 - hp * 0.12 - heave));
      const in_ = gv * (sd > 0 ? G.l : G.r) * 0.72; rig.fkBone(F, a + 1); if (carryA || hw || in_) this.twist(a + 1, 0, in_, sd * (carryA + hw * 0.12)); // elbow back, forearm kept level: the fist comes in towards the chest
      rig.fkBone(F, a + 2); if (in_ || tw) this.twist(a + 2, 0, in_ * -1.2 + tw * 0.07 * this.readyW, 0); rig.fkBone(F, a + 3);
    }
    const two = F[C_TWOHAND]; if (two > 0.02) this.gripLeft(dt, clamp01(two), F[C_HANDDIST] * (rig.arm / REF_ARM)); else this.gripSg = 0;

    this.holdOn(dt, v, cy, sy, S, base === 2 ? this.handsOnRungs(v, cy, sy, S) : mantle ? this.handsOnEdge(v, cy, sy, S) : v.grip ?? null);

    // ---- legs
    this.solveLegs(dt, v, cy, sy, S, grounded, nx, nz, def);
    this.fingers(def, base);
    rig.write(F);
    this.faceUpdate(dt, v, act);
    this.gear?.update(dt, this, def, phase, v);
    if (this.cloth.active) { const w = this.wind; w.windX = v.extra.windX ?? 0; w.windZ = v.extra.windZ ?? 0; w.groundY = v.extra.groundY ?? (base === 0 && !off && !(mantle && phase < 0.8) ? v.y : undefined); if (this.style === 'warbraid') this.whip(w, def, phase, cy, sy); this.cloth.update(real, w); }

    this.def = def; this.base = base; this.phase = phase; this.lastHurt = v.hurt; this.lastX = v.x; this.lastY = v.y; this.lastZ = v.z; this.first = false;
  }

  /** Her braid goes where she throws it: round on a spin, back over the head and down in front on the other. */
  private whip(w: ClothOpts, def: ActionDef | null, phase: number, cy: number, sy: number): void {
    const a = (w.fling ??= [0, 0, 0]); a[0] = a[1] = a[2] = 0; if (def?.name !== 'attack3' && def?.name !== 'attack4') return; const up = def.name === 'attack4', { D } = this.rig, t = this.v; let x = 0, y = 0, z = 0;
    if (up) { if (phase < 0.45 || phase > 2.45) return; if (phase < 0.85) { y = 46; z = -26; } else { const g = Math.min(1, (phase - 0.85) / 0.75) * 2.35, k = phase > 2 ? 60 : 210; y = Math.cos(g) * k; z = Math.sin(g) * k; } }
    else { if (phase < 0.75 || phase > 2.15) return; const k = phase < 1 ? 30 : phase < 2 ? 105 : 40; qrot(t, 0, D, 12, 0, -0.12, -1); x = t[0] * k; y = t[1] * k; z = t[2] * k; }
    a[0] = x * cy + z * sy; a[1] = y; a[2] = -x * sy + z * cy;
  }
  // --- pieces --------------------------------------------------------------------------------------------------------------
  private updateArmed(dt: number, def: ActionDef | null, fighting: boolean, rungs: boolean): void {
    this.hands = def ? def.hands : rungs ? 'free' : 'auto'; const free = this.hands === 'free';
    const want = this.style === 'npc' ? fighting : free ? false : this.style === 'elara' || this.war ? true : this.combat > 0;
    if (fighting || free) { this.armed = want; this.drawT = -1; } else if (this.drawT < 0 && want !== this.armed) { this.drawT = 0; this.drawTo = want; }
    if (this.drawT >= 0) { this.drawT += dt; if (this.drawT > 0.25) this.armed = this.drawTo; if (this.drawT >= 0.5) this.drawT = -1; }
    this.armedW += ((this.armed ? 1 : 0) - this.armedW) * damp(9, dt);
  }

  private updateIdles(dt: number, v: ActorView): void {
    if (this.idles.length < 2) return;
    if (this.idleB !== this.idleA) { this.idleMix += dt / 0.9; if (this.idleMix >= 1) { this.idleA = this.idleB; this.idleMix = 0; } } else if (v.speed < 0.05 && !v.action) { this.idleNext -= dt; if (this.idleNext < 0) { this.idleNext = 7 + ((this.time * 7.13 + this.seed * 31) % 9); this.idleB = (this.idleA + 1) % this.idles.length; this.idleMix = 0; } }
  }

  /** Weapon carry on the arms while no action owns them. */
  private overlayArms(w: number, base: number): void {
    if (!w || base === 2 || this.armedW < 0.01) return; const { T, tune } = this, idle = (1 - this.moveW) * (1 - this.readyW) + this.moveW, k = this.armedW * (base === 1 ? 0.35 : idle) * (1 - this.readyW * (1 - this.runW) * 0.75);
    const r = Math.min(1, (this.style === 'champion' && this.other!.w > 0.5 ? 1.42 : tune.carryR) * k * (1 - this.runW * 0.3)), l = tune.carryL * k * (1 - this.runW * 0.3);
    if (r > 0.01) for (let j = 10; j < 14; j++) qnlerp(T, j * 4, T, j * 4, this.carry, j * 4, r);
    if (l > 0.01) for (let j = 6; j < 10; j++) qnlerp(T, j * 4, T, j * 4, this.carry, j * 4, l);
  }

  /** Copies the mirrored right arm of X onto the left arm of the target pose. */
  private mirrorArm(X: Arr, w: number): void {
    const q = this.q; for (let j = 0; j < 4; j++) { const i = (10 + j) * 4; q[0] = X[i]; q[1] = -X[i + 1]; q[2] = -X[i + 2]; q[3] = X[i + 3]; qnlerp(this.T, (6 + j) * 4, this.T, (6 + j) * 4, q, 0, w); }
  }

  private feetTargets(dt: number, v: ActorView, cy: number, sy: number, S: number, grounded: boolean, def: ActionDef | null, phase: number): void {
    const { rig, F, tune } = this, { D, P, off } = rig, t = this.v, leg = rig.leg, k = leg / 0.92;
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i], fi = f.foot, o = this.feet[1 - i]; let x = P[fi * 3], y = P[fi * 3 + 1], z = P[fi * 3 + 2]; qcopy(f.q, 0, D, fi * 4);
      const con = grounded ? clamp01(F[C_CONTACT_L + i]) : 0; if (!def || this.wl > 0.5) x += f.side * tune.stance * leg;
      // keep the sole on the floor
      qrot(t, 0, f.q, 0, 0, -rig.ankleH, -0.045 * k); const heel = y + t[1]; qrot(t, 0, f.q, 0, off[f.toe * 3], off[f.toe * 3 + 1], off[f.toe * 3 + 2]); const ball = y + t[1] - 0.046 * k, m = Math.min(heel, ball);
      if (grounded && m < 0) y -= m; else if (m > 0 && con > 0) y -= Math.min(m, 0.25) * con;
      f.p[0] = x; f.p[1] = y; f.p[2] = z; f.contact = con;
      // world placement and locking
      const fx = off[f.toe * 3], fz = off[f.toe * 3 + 2]; qrot(t, 0, f.q, 0, fx, 0, fz); const yaw = v.yaw + Math.atan2(t[0], t[2]) - Math.atan2(fx, fz), wx = v.x + (x * cy + z * sy) * S, wz = v.z + (-x * sy + z * cy) * S;
      const lock = grounded && F[C_LOCK] > 0.5 && con > 0.55; f.lift = 0;
      if (lock) {
        if (f.mode === 0 || f.mode === 3) { f.mode = 1; f.settle = 0; if (f.valid && len2(f.lx - wx, f.lz - wz) < 0.55 * leg * S) { f.ax = f.lx; f.az = f.lz; f.ayaw = f.lyaw; } else { f.ax = wx; f.az = wz; f.ayaw = yaw; } }
        if (f.mode === 1 && heel - ball > 0.03 * k && def?.legs === 'own' && def.clip.marks.length > 2) {
          // up on the ball of the foot, the foot turns with the hips: about the ball, which stays where it is, not about the ankle that the lock holds
          const d = wrapPi(yaw - f.ayaw), r = len2(t[0], t[2]) * S, w = f.ayaw + Math.atan2(fx, fz), e = Math.abs(d) > 0.3 ? d - Math.sign(d) * 0.3 : 0; if (e) { f.ax += r * (Math.sin(w) - Math.sin(w + e)); f.az += r * (Math.cos(w) - Math.cos(w + e)); f.ayaw += e; }
        }
        const ex = wx - f.ax, ez = wz - f.az, err = len2(ex, ez) / S, ye = Math.abs(wrapPi(yaw - f.ayaw));
        if (f.mode === 1) {
          f.settle += dt; const active = def && !def.hold && phase > 0.8 && phase < 2.4 && def.clip.marks.length > 2, tol = active ? 0.34 : mix(0.15, 0.04, smooth01((f.settle - 0.1) / 0.5));
          if (((err > tol || ye > 0.42) && o.mode !== 2) || err > 0.55 || ye > 1.1) { f.mode = 2; f.t = 0; f.sx = f.ax; f.sz = f.az; f.syaw = f.ayaw; f.dur = clamp(0.17 + err * 0.22, 0.17, 0.3); }
        }
        if (f.mode === 2) {
          f.t += dt / f.dur; const u = smooth01(f.t); f.ax = mix(f.sx, wx, u); f.az = mix(f.sz, wz, u); f.ayaw = f.syaw + wrapPi(yaw - f.syaw) * u; f.lift = Math.sin(PI * clamp01(f.t)) * (0.03 + 0.12 * Math.min(len2(wx - f.sx, wz - f.sz), 0.6));
          if (f.t >= 1) { f.mode = 1; f.settle = 0.6; f.ax = wx; f.az = wz; f.ayaw = yaw; }
        }
        f.ox = f.ax - wx; f.oz = f.az - wz; f.oyaw = wrapPi(f.ayaw - yaw);
      } else if (grounded && con > 0.8 && this.moveW > 0.2 && (!def || this.wl > 0.5)) {
        // stance phase of the gait: pin the foot where it came down, drag it only beyond a small tolerance
        if (f.mode !== 3) { f.mode = 3; const near = f.valid && len2(f.lx - wx, f.lz - wz) < 0.3 * leg * S; f.ax = near ? f.lx : wx; f.az = near ? f.lz : wz; f.ayaw = near ? f.lyaw : yaw; }
        const ex = f.ax - wx, ez = f.az - wz, e = len2(ex, ez), tol = 0.13 * leg * S, dyaw = wrapPi(f.ayaw - yaw); if (e > tol) { f.ax = wx + (ex * tol) / e; f.az = wz + (ez * tol) / e; } if (Math.abs(dyaw) > 0.5) f.ayaw = yaw + Math.sign(dyaw) * 0.5;
        f.ox = f.ax - wx; f.oz = f.az - wz; f.oyaw = wrapPi(f.ayaw - yaw);
      } else { f.mode = 0; const e = Math.exp(-(this.moveW > 0.3 ? 13 : 9) * dt); f.ox *= e; f.oz *= e; f.oyaw *= e; }
      f.lx = wx + f.ox; f.lz = wz + f.oz; f.lyaw = yaw + f.oyaw; f.valid = true;
      const down = grounded && con > 0.5 && f.lift < 0.01; if (down && !f.down && this.onStep) this.onStep(i as 0 | 1, f.lx, v.y, f.lz, clamp01(0.25 + this.sm / 7)); f.down = down;
    }
  }

  /** Ground height under foot i relative to the actor origin, from the ground normal (character space slope nx/ny, nz/ny). */
  private ground(i: number, nx: number, nz: number): number { const p = this.feet[i].p; return -(nx * p[0] + nz * p[2]); }

  private solveLegs(dt: number, v: ActorView, cy: number, sy: number, S: number, grounded: boolean, nx: number, nz: number, def: ActionDef | null): void {
    const { rig, F, q } = this, { D, P } = rig; void dt; void v; void def;
    const slope = len2(nx, nz);
    // positions of the targets, then lower the hips a little further if a planted leg cannot reach
    let over = 0; const t = this.X; // scratch
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i], x = f.p[0] + (f.ox * cy - f.oz * sy) / S, z = f.p[2] + (f.ox * sy + f.oz * cy) / S, y = f.p[1] + f.lift + (grounded ? -(nx * x + nz * z) : 0); t[i * 3] = x; t[i * 3 + 1] = y; t[i * 3 + 2] = z;
      const b = f.thigh; rig.fkBone(F, b); const hx = x - P[b * 3], hz = z - P[b * 3 + 2], r = (rig.thighLen + rig.calfLen) * 0.992, hv = hx * hx + hz * hz;
      if (grounded && f.contact > 0.3) over = Math.max(over, (P[b * 3 + 1] - y - Math.sqrt(Math.max(r * r - hv, 0.01))) * f.contact);
    }
    if (over > 0) { over = Math.min(over, 0.2); F[HIPS + 1] -= over / rig.leg; for (let b = 0; b < 14; b++) P[b * 3 + 1] -= over; }
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i], b = f.thigh; rig.fkBone(F, b); rig.fkBone(F, b + 1); rig.fkBone(F, b + 2);
      // foot keeps its animated orientation, turned by the lock and laid onto the slope
      const o = f.foot * 4, g = this.goal; qypr(q, 0, f.oyaw, 0, 0); qmul(D, o, q, 0, f.q, 0); let lift = 0;
      if (slope > 0.01 && grounded) {
        qbetween(q, 0, 0, 1, 0, nx, 1, nz); qscale(q, 0, q, 0, 0.7 + 0.3 * f.contact); qmul(D, o, q, 0, D, o);
        // uphill the toes meet the ground first: raise the foot until ball and heel clear the slope
        const k = rig.leg / 0.92, w = this.v, ti = f.toe * 3; qrot(w, 0, D, o, rig.off[ti], rig.off[ti + 1], rig.off[ti + 2]); const ball = t[i * 3 + 1] + w[1] - 0.046 * k + nx * (t[i * 3] + w[0]) + nz * (t[i * 3 + 2] + w[2]);
        qrot(w, 0, D, o, 0, -rig.ankleH, -0.045 * k); const heel = t[i * 3 + 1] + w[1] + nx * (t[i * 3] + w[0]) + nz * (t[i * 3 + 2] + w[2]); lift = clamp(-Math.min(ball, heel), 0, 0.2);
      }
      const dx = D[o], dy = D[o + 1], dz = D[o + 2], dw = D[o + 3]; g[0] = t[i * 3]; g[1] = t[i * 3 + 1] + lift; g[2] = t[i * 3 + 2]; g[3] = g[4] = 0; g[5] = 1; this.ik(b, b + 1, b + 2, rig.thighLen, rig.calfLen); D[o] = dx; D[o + 1] = dy; D[o + 2] = dz; D[o + 3] = dw;
      qinvmul(F, b * 4, D, 0, D, b * 4); qinvmul(F, b * 4 + 4, D, b * 4, D, b * 4 + 4); qinvmul(F, f.foot * 4, D, b * 4 + 4, D, f.foot * 4);
    }
  }

  /** Left hand onto the weapon held in the right hand. */
  private gripLeft(dt: number, w: number, dist: number): void {
    const { rig, q, v: t, F } = this, { D, P } = rig, R = rig.sockR, Lk = rig.sockL;
    qrot(t, 0, D, 13 * 4, R.ox, R.oy, R.oz); const gx = P[39] + t[0], gy = P[40] + t[1], gz = P[41] + t[2];
    qmul(q, 0, D, 13 * 4, R.q, 0); qrot(t, 3, q, 0, 0, 1, 0); qmul(q, 0, D, 9 * 4, Lk.q, 0); qrot(t, 6, q, 0, 0, 1, 0); // handle direction, current left thumb direction
    const sg = t[3] * t[6] + t[4] * t[7] + t[5] * t[8] < 0 ? -1 : 1; qbetween(q, 0, t[6], t[7], t[8], t[3] * sg, t[4] * sg, t[5] * sg); qscale(q, 0, q, 0, w);
    if (sg !== this.gripSg) { this.gripK = this.gripSg ? 1 : 0; this.gripSg = sg; } // the weapon swung past square to the hand: the fist turns over to take it the other way up, it does not jump there
    if (this.gripK > 0) { this.gripK = Math.max(0, this.gripK - dt / 0.12); const u = this.gripK; qnlerp(q, 0, q, 0, this.grip, 0, u * u * (3 - 2 * u)); } else qcopy(this.grip, 0, q, 0);
    qmul(q, 12, q, 0, D, 9 * 4);
    qrot(t, 6, q, 12, Lk.ox, Lk.oy, Lk.oz); const x = gx + t[3] * dist - t[6], y = gy + t[4] * dist - t[7], z = gz + t[5] * dist - t[8], hx = q[12], hy = q[13], hz = q[14], hw = q[15];
    const nx = mix(P[27], x, w), ny = mix(P[28], y, w), nz = mix(P[29], z, w);
    // bend direction: elbow relative to the shoulder-wrist line, taken from the pose (upper arm local flexion side)
    const ex = P[24] - (P[21] + P[27]) / 2, ey = P[25] - (P[22] + P[28]) / 2, ez = P[26] - (P[23] + P[29]) / 2; q[4] = -D[28]; q[5] = -D[29]; q[6] = -D[30]; q[7] = D[31]; qrot(t, 0, q, 4, ex, ey, ez);
    const g = this.goal; g[0] = nx; g[1] = ny; g[2] = nz; g[3] = t[0]; g[4] = t[1]; g[5] = t[2]; this.ik(7, 8, 9, rig.upperLen, rig.foreLen);
    D[36] = hx; D[37] = hy; D[38] = hz; D[39] = hw; qinvmul(F, 28, D, 24, D, 28); qinvmul(F, 32, D, 28, D, 32); qinvmul(F, 36, D, 32, D, 36);
  }

  /** Puts the hands on what is being worked, palm to the bar and fingers round it, and takes them off again without a jump. */
  private holdOn(dt: number, v: ActorView, cy: number, sy: number, S: number, G: Float32Array | null): void {
    const { rig, q, v: t, F, goal: g, held: H } = this, { D, P } = rig;
    for (let s = 0; s < 2; s++) {
      const o = s * 7, want = G ? G[s * 4 + 3] : 0, w0 = this.holdW[s] = approach(this.holdW[s], want, want ? 11 : 9, dt); if (w0 < 0.01) { this.holdW[s] = 0; continue; }
      if (G) { const x = G[s * 4] - v.x, z = G[s * 4 + 2] - v.z; H[o] = (x * cy - z * sy) / S; H[o + 1] = (G[s * 4 + 1] - v.y) / S; H[o + 2] = (x * sy + z * cy) / S; H[o + 3] = G[8] * cy - G[10] * sy; H[o + 4] = G[9]; H[o + 5] = G[8] * sy + G[10] * cy; }
      const w = smooth01(w0), a = s ? 11 : 7, h = a + 2, K = s ? rig.sockR : rig.sockL, i = h * 3, sh = a * 3, el = sh + 3, up = a - 1;
      const ex = P[el] - (P[sh] + P[i]) / 2, ey = P[el + 1] - (P[sh + 1] + P[i + 1]) / 2 - 0.02, ez = P[el + 2] - (P[sh + 2] + P[i + 2]) / 2; q[4] = -D[a * 4]; q[5] = -D[a * 4 + 1]; q[6] = -D[a * 4 + 2]; q[7] = D[a * 4 + 3]; qrot(t, 0, q, 4, ex, ey, ez); g[3] = t[0]; g[4] = t[1]; g[5] = t[2];
      qcopy(q, 12, D, h * 4); const bar = Math.abs(H[o + 3]) + Math.abs(H[o + 4]) + Math.abs(H[o + 5]) > 0.1;
      if (bar) { qmul(q, 0, D, h * 4, K.q, 0); qrot(t, 6, q, 0, 0, 1, 0); const l = Math.hypot(H[o + 3], H[o + 4], H[o + 5]), sg = (t[6] * H[o + 3] + t[7] * H[o + 4] + t[8] * H[o + 5] < 0 ? -1 : 1) / l; qbetween(q, 0, t[6], t[7], t[8], H[o + 3] * sg, H[o + 4] * sg, H[o + 5] * sg); qscale(q, 0, q, 0, w); qmul(q, 12, q, 0, D, h * 4); }
      qrot(t, 6, q, 12, K.ox, K.oy, K.oz); g[0] = mix(P[i], H[o] - t[6], w); g[1] = mix(P[i + 1], H[o + 1] - t[7], w); g[2] = mix(P[i + 2], H[o + 2] - t[8], w);
      const hx = q[12], hy = q[13], hz = q[14], hw = q[15]; this.ik(a, a + 1, h, rig.upperLen, rig.foreLen); D[h * 4] = hx; D[h * 4 + 1] = hy; D[h * 4 + 2] = hz; D[h * 4 + 3] = hw;
      qinvmul(F, a * 4, D, up * 4, D, a * 4); qinvmul(F, a * 4 + 4, D, a * 4, D, a * 4 + 4); qinvmul(F, h * 4, D, a * 4 + 4, D, h * 4); for (let j = 0; j < 3; j++) F[C_FINGERS + s * 3 + j] = mix(F[C_FINGERS + s * 3 + j], bar ? 0.95 : 0.4, w);
    }
  }
  private readonly holdW = [0, 0]; private readonly held = new Float64Array(14);

  // --- ledges and ladders: hands and feet on the real edge and the real rungs ------------------------------------------------
  private readonly own = new Float32Array(11); private rungC = 0; private restW = 0; private downW = 0;
  /** Both hands on the edge until it is down at the hips. */
  private handsOnEdge(v: ActorView, cy: number, sy: number, S: number): Float32Array | null {
    const g = this.own, e = v.extra; if (e.lx === undefined) return null; const hold = (e.ly - v.y) / S > 0.5 ? 1 : 0, w = (this.style === 'bram' ? 0.29 : 0.2) * S;
    for (let s = 0; s < 2; s++) { const x = s ? -w : w, o = s * 4; g[o] = e.lx + x * cy + 0.05 * sy; g[o + 1] = e.ly + 0.035; g[o + 2] = e.lz - x * sy + 0.05 * cy; g[o + 3] = hold; } g[8] = g[9] = g[10] = 0; return g;
  }
  /** No foot goes through the rock: below the edge it stays in front of it, beyond the edge on top of it. */
  private feetOnEdge(v: ActorView, cy: number, sy: number, S: number): void {
    const e = v.extra, t = this.v; if (e.lx === undefined) return; const ez = ((e.lx - v.x) * sy + (e.lz - v.z) * cy) / S, ey = (e.ly - v.y) / S, k = this.rig.leg / 0.92;
    for (const f of this.feet) {
      qrot(t, 0, f.q, 0, this.rig.off[f.toe * 3], this.rig.off[f.toe * 3 + 1], this.rig.off[f.toe * 3 + 2]); const ball = f.p[2] + t[2] + 0.05 * k, low = Math.min(f.p[1] + t[1] - 0.046 * k, f.p[1] - this.rig.ankleH);
      if (low > ey) continue; if (f.p[2] > ez - 0.06 * k) f.p[1] += ey - low; else if (ball > ez) f.p[2] -= ball - ez;
    }
  }
  /** Where on the ladder: whole numbers are pairs of rungs. */
  private rungAt(dt: number, v: ActorView): void {
    this.rungC = (v.y - v.extra.ly) / (LADDER.gap * 2 * (v.extra.lh / LADDER.h)); const go = Math.abs(v.vy) > 0.12; this.restW = this.base !== 2 ? 1 : approach(this.restW, go ? 0 : 1, go ? 9 : 7, dt); this.downW = approach(this.downW, v.vy < -0.25 ? 1 : 0, 6, dt);
  }
  /** Height in the world of hand or foot on the ladder, and how far it is off the rungs 0..1 while it moves on to the next. `lag` is its place in the cycle, `at` how high above the root it takes hold. */
  private limb(v: ActorView, lag: number, at: number): [y: number, off: number] {
    const e = v.extra, sv = e.lh / LADDER.h, gap = LADDER.gap * sv, first = LADDER.first * sv, c = this.rungC + lag, n = Math.floor(c), u = c - n, o = Math.round((at - first - 2 * gap * lag) / gap), y = (i: number) => (i < 0 ? e.ly : e.ly + first + Math.min(i, LADDER.rungs - 1) * gap), a = y(2 * n + o), b = y(2 * n + 2 + o);
    if (u < SWING) return [a, 0]; const w = smooth01((u - SWING) / (1 - SWING)), r = this.restW, h = mix(a, b, w); return [mix(h, w > 0.5 ? b : a, r), Math.sin(PI * w) * (1 - r)];
  }
  private handsOnRungs(v: ActorView, cy: number, sy: number, S: number): Float32Array {
    const g = this.own, e = v.extra; for (let s = 0; s < 2; s++) { const [y, off] = this.limb(v, s ? 0.5 : 0, 2.03 * this.rig.leg * S), x = (s ? -0.17 : 0.17) * S, z = -0.03 - 0.09 * off, o = s * 4; g[o] = e.lx + x * cy + z * sy; g[o + 1] = y; g[o + 2] = e.lz - x * sy + z * cy; g[o + 3] = 1; }
    g[8] = cy; g[9] = 0; g[10] = -sy; return g;
  }
  private feetOnRungs(v: ActorView, cy: number, sy: number, S: number): void {
    const e = v.extra, t = this.v, k = this.rig.leg / 0.92, ez = ((e.lx - v.x) * sy + (e.lz - v.z) * cy) / S, ex = ((e.lx - v.x) * cy - (e.lz - v.z) * sy) / S;
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i], [y, off] = this.limb(v, i ? 0.1 : 0.6, 0.42 * k * S); qypr(f.q, 0, f.side * 0.16, -0.10 + 0.35 * off, 0); qrot(t, 0, f.q, 0, this.rig.off[f.toe * 3], this.rig.off[f.toe * 3 + 1], this.rig.off[f.toe * 3 + 2]);
      f.p[0] = ex + f.side * 0.12 - t[0]; f.p[1] = (y - v.y) / S + 0.075 * k - t[1]; f.p[2] = ez - 0.10 * off - t[2]; f.ox = f.oz = f.oyaw = f.lift = f.contact = 0; f.mode = 0; f.valid = false;
    }
  }

  /** How far the guard is driven in right now: a sprung mass that every blow kicks. Runs past zero on the way out, so that the arms push back. */
  private recoil(dt: number, v: ActorView, def: ActionDef | null): number {
    const j = v.extra.jolt ?? 0, k = this.tune.give.stiff, h = Math.min(dt, 0.03), held = !!def?.hold && v.guard;
    if (j > this.lastJolt + 0.05 && held) { this.giveV += j * Math.sqrt(k) * 1.9; this.giveX = clamp(v.extra.joltX ?? 0, -1, 1); } this.lastJolt = j;
    if (!this.give && !this.giveV) return 0;
    this.giveV += (-k * this.give - (held ? 1.05 : 2) * Math.sqrt(k) * this.giveV) * h; this.give = clamp(this.give + this.giveV * h, -0.35, 1.3);
    if (Math.abs(this.give) < 1e-3 && Math.abs(this.giveV) < 0.02) this.give = this.giveV = 0; return this.give;
  }

  private flinch(dt: number, v: ActorView, act: string, fresh: boolean, def: ActionDef | null): number {
    if (fresh) {
      const x = v.extra.hitX ?? 0, z = v.extra.hitZ ?? 0;
      if (x || z) { this.hitPitch = z >= 0.2 ? 0.9 : -1; this.hitYaw = clamp(x, -1, 1) * -0.9 || 0.35; } else { this.hitPitch = -1; this.hitYaw = this.hitYaw > 0 ? -0.55 : 0.55; }
      this.impV -= 0.35;
    }
    void dt; let t = v.hurt, k = 0.26; if (act === 'hit') { t = Math.min(t, v.phase * 0.5); k = 0.42; }
    if (t > 0.6 || t < 0) return 0; const u = t / 0.055; return k * u * Math.exp(1 - u) * (def && def.legs === 'own' ? 0.45 : 1) * (t < 0.6 ? 1 : 0);
  }

  /** Hands of a speaker: works through the gestures of the character, each blending into the next. */
  private speak(dt: number, kind: string): void {
    if (!this.talks.length) { this.talks = (TALKS[kind] ?? TALKS.hero).map(([n, time]) => ({ clip: this.lib.clips[n], time })); this.talkI = this.talks.length - 1; }
    if (this.time - this.wasTalk > 0.5) { this.talkI = (this.talkI + 1) % this.talks.length; this.talkT = 0; } this.wasTalk = this.time; this.talkT += dt;
    const FADE = 0.7, at = (g: { clip: HumanClip; time: number }, t: number): number => (g.clip.loop ? t : Math.min(t, g.clip.dur)); let g = this.talks[this.talkI], n = this.talks[(this.talkI + 1) % this.talks.length];
    if (this.talkT > g.time) { this.talkI = (this.talkI + 1) % this.talks.length; this.talkT -= g.time - FADE; g = n; n = this.talks[(this.talkI + 1) % this.talks.length]; }
    const k = smooth01((this.talkT - (g.time - FADE)) / FADE); beginBlend(this.A); addSample(this.A, g.clip, at(g, this.talkT), 1 - k); if (k > 0) addSample(this.A, n.clip, at(n, this.talkT - (g.time - FADE)), k); endBlend(this.A);
  }

  private lookAt(dt: number, v: ActorView, cy: number, sy: number, allow: number, hp: number): void {
    const { rig, v: t, q } = this, { D, P } = rig; qrot(t, 0, D, 20, 0, 0, 1); const hy = Math.atan2(t[0], t[2]), hpi = -Math.asin(clamp(t[1], -1, 1)); qrot(t, 0, D, 12, 0, 0, 1); const chest = Math.atan2(t[0], t[2]), S = this.root.scale.y || 1;
    let wy = 0, wp = 0, w = 0;
    if (v.look) {
      const dx = v.look.x - v.x, dz = v.look.z - v.z, x = (dx * cy - dz * sy) / S - P[15], z = (dx * sy + dz * cy) / S - P[17], y = (v.look.y - v.y) / S - P[16] - 0.08, r = len2(x, z);
      if (r > 0.15) { const a = wrapPi(Math.atan2(x, z) - chest); w = smooth01((2.3 - Math.abs(a)) / 0.5); wy = chest + clamp(a, -1.2, 1.2); wp = clamp(-Math.atan2(y, r), -0.75, 0.75); }
    } else if (allow > 0.8 && !v.action && this.moveW < 0.3 && this.readyW < 0.3) { // idle glances
      this.glanceT -= dt; if (this.glanceT < 0) { const r = Math.sin(this.time * 91.7 + this.seed * 50); this.glanceT = 1.6 + 2.4 * Math.abs(r); this.glanceY = r * 0.42 * (Math.abs(r) > 0.3 ? 1 : 0); this.glanceP = Math.sin(this.time * 37.3) * 0.08; if (Math.abs(r) > 0.45 && this.blinkT > 0.05) this.blinkT = 0.05; }
      w = 0.7; wy = chest + this.glanceY; wp = hpi + this.glanceP;
    }
    w *= allow; this.lookW = w; const ty = wrapPi(wy - hy) * w, tp = (wp - hpi) * w, k = damp(v.look ? 8 : 4.5, dt); if (this.first) { this.lookY = ty; this.lookP = tp; }
    this.lookY += (ty - this.lookY) * k; this.lookP += (tp - this.lookP) * k; const y = this.lookY, p = this.lookP - hp * 0.35;
    // speech lives in the head: small nods on the stress, a tilt that drifts; a listener nods now and then
    const talking = v.action === 'talk' || !!v.extra.speak, t0 = this.time + this.seed * 40; this.talkW = approach(this.talkW, talking ? 1 : 0, 5, dt); this.listenW = approach(this.listenW, v.extra.listen && !talking ? 1 : 0, 4, dt); const nod = (t0 / 3.1) % 1, tw = this.talkW, lw = this.listenW;
    const np = this.spent * (0.09 + 0.025 * Math.sin(this.breath)) + tw * (0.055 * Math.sin(t0 * 3.3) * Math.sin(t0 * 0.83) + 0.10 * this.jaw * Math.max(0, Math.sin(t0 * 5.1))) + lw * (nod < 0.26 ? 0.10 * Math.sin((nod / 0.26) * PI * 2) ** 2 : 0), ny = tw * (0.10 * Math.sin(t0 * 0.77) + 0.045 * Math.sin(t0 * 2.1)), nr = tw * 0.075 * Math.sin(t0 * 0.59) + lw * 0.06 * Math.sin(t0 * 0.31);
    qypr(q, 8, -hy, 0, 0); qypr(q, 4, hy + y * 0.42, p * 0.35, 0); qmul(q, 0, q, 4, q, 8); this.rotG(4, 0); rig.fkBone(this.F, 5);
    qypr(q, 8, -hy, 0, 0); qypr(q, 4, hy + y * 0.58 + ny, p * 0.65 + np, nr); qmul(q, 0, q, 4, q, 8); this.rotG(5, 0);
    // eyes cover what the head has not reached yet, plus small saccades
    this.sacT -= dt; if (this.sacT < 0) { this.sacT = 0.5 + 1.6 * Math.abs(Math.sin(this.time * 53.1)); this.sacY = Math.sin(this.time * 17.7) * 0.07; this.sacP = Math.sin(this.time * 29.3) * 0.035; }
    const ey = clamp((w > 0 ? wrapPi(wy - hy) - y : 0) + this.sacY - ny, -0.42, 0.42), ep = clamp((w > 0 ? wp - hpi - this.lookP : 0) + this.sacP - np, -0.3, 0.3), ke = damp(30, dt); this.eyeY += (ey - this.eyeY) * ke; this.eyeP += (ep - this.eyeP) * ke;
  }

  private faceUpdate(dt: number, v: ActorView, act: string): void {
    let j = 0; if (act === 'talk' || v.extra.speak) j = clamp01(Math.sin(this.time * 17) * 0.5 + Math.sin(this.time * 9.3) * 0.5) * (Math.sin(this.time * 1.9 + this.seed * 9) > -0.55 ? 0.6 : 0); else if (act === 'cheer') j = 0.7; else if (v.hurt < 0.35 || (act === 'stagger' || act === 'stagger2')) j = 0.45; else if (this.exert > 0.6) j = 0.2; if (v.kind === 'thornshot') j = 0; /* her scarf is tied over it */
    this.jaw += (j - this.jaw) * damp(18, dt); this.rig.face(this.eyeY, this.eyeP, this.jaw);
    if (!this.blink.length) return;
    // lids: shut within 70 ms, open again within 150; every few seconds, sometimes twice, and with most big glances. Between blinks the upper lid follows the gaze
    this.blinkT -= dt; const t = -this.blinkT; if (t > 0.24) { const r = Math.abs(Math.sin(this.time * 71.3 + this.seed * 40)); this.blinkT = r > 0.86 ? 0.12 : 1.4 + 3.4 * r; }
    this.gazeP += (this.eyeP - this.gazeP) * damp(12, dt); const shut = v.mode === 'dead' || v.mode === 'downed' ? 0.92 : t > 0 ? (t < 0.07 ? smooth01(t / 0.07) : 1 - smooth01((t - 0.09) / 0.15)) : 0, rest = clamp(0.05 + this.gazeP * 0.9, 0, 0.35) + (v.hurt < 0.25 || (act === 'stagger' || act === 'stagger2') ? 0.55 : 0);
    const want = v.extra.lids ?? clamp01(rest + shut * (1 - rest)); this.lid += (want - this.lid) * (this.first || t > 0 ? 1 : damp(14, dt)); for (const m of this.blink) if (m.mesh.morphTargetInfluences) m.mesh.morphTargetInfluences[m.i] = this.lid;
  }

  private fingers(def: ActionDef | null, base: number): void {
    const F = this.F, w = this.armedW * (def && (def.hands !== 'auto' || base === 2) ? 0 : 1); if (w < 0.01) return;
    const left = this.style === 'nyra' || this.style === 'bram' || (!!this.war?.left && !(this.style === 'champion' && this.other!.w > 0.5)); for (let i = 0; i < 6; i++) if (i > 2 || left) F[C_FINGERS + i] = mix(F[C_FINGERS + i], 1, w);
  }
}

export function createHumanAnimator(root: Object3D, style: HumanStyle, lib: HumanClipLibrary): HumanAnimator { return new Impl(root, style, lib); }
export const HUMAN_BONES = BONES;
