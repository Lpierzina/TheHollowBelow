import type { Object3D } from 'three';
import type { Animator } from './types';
import { swing } from '../../sim/jaws';
import { bump, Ch, Quadruped, clip, commonClips, commonSpecial, sat, smooth, type Gait, type QuadSpec } from './quadruped';

// Fen, gray wolf: built to cover ground. The head is carried level with the back, every paw is set on one line under the body, and nothing moves that need not:
// a long loose walk with rolling shoulders, a floating trot that leaves the back still, a low stretched run with the tail streaming out behind.
const walk: Gait = {
  fall: [0.25, 0.75, 0, 0.5], duty: 0.60, s0: 0.52, s1: 0.40, liftF: 0.072, liftH: 0.052,
  bob1: 0, bob1p: 0, bob2: 0.008, bob2p: 0.07, pitch1: 0, pitch1p: 0, pitch2: 0.010, pitch2p: 0.20, flex1: 0, flex1p: 0,
  roll: 0.040, rollp: 0.82, sway: 0.018, bend: 0.085, bendp: 0.02, nod2: 0.050, nod2p: 0.32, twist: 0.065, twistp: 0.55, flick: 0.22, track: 0.62, neck: -0.40, head: 0.27, body: -0.022, tail: -0.04, tailc: -0.02,
};
const trot: Gait = {
  fall: [0.5, 0, 0, 0.5], duty: 0.41, s0: 0.72, s1: 0.30, liftF: 0.105, liftH: 0.075,
  bob1: 0, bob1p: 0, bob2: 0.015, bob2p: 0.46, pitch1: 0, pitch1p: 0, pitch2: 0.007, pitch2p: 0.1, flex1: 0, flex1p: 0,
  roll: 0.020, rollp: 0.8, sway: 0.006, bend: 0.045, bendp: 0.0, nod2: 0.022, nod2p: 0.62, twist: 0.045, twistp: 0.5, flick: 0.12, track: 0.80, neck: -0.38, head: 0.25, body: -0.018, tail: 0.24, tailc: -0.045,
};
const gallop: Gait = {
  fall: [0.56, 0.44, 0.0, 0.12], duty: 0.235, s0: 1.12, s1: 0.285, liftF: 0.17, liftH: 0.095,
  bob1: 0.036, bob1p: 0.90, bob2: 0.018, bob2p: 0.40, pitch1: 0.118, pitch1p: 0.33, pitch2: 0, pitch2p: 0, flex1: 0.52, flex1p: 0.93,
  roll: 0.03, rollp: 0.1, sway: 0.004, bend: 0.035, bendp: 0.2, nod1: 0.085, nod1p: 0.06, track: 0.45, neck: -0.44, head: 0.17, body: -0.050, tail: 0.60, tailc: -0.095,
};
const plan = { cy: 0.817, lie: 0.165, sitDrop: -0.315, sitPitch: 0.86, restDrop: -0.475 };
const SPEC: QuadSpec = {
  H: 0.82, gaits: [walk, trot, gallop], v1: 1.9, v2: 4.7, maxReach: 0.56,
  surge: 1.3, supple: 1.2,
  scapRise: 0.040, scapSwing: 0.016, headSize: 1.13, neckLen: 0.90, lope: 0.62, jawOpen: 0.62,
  tail: { k: 10.5, z: 0.40, pitch: -0.02, curl: 0.02, sway: 0.08, swayRate: 1.2, inertia: 1.0 },
  neckRest: 0.02, headRest: 0, eyeYaw: 0.54, wallZ: 0.40, climbHeight: 0.80, climbHug: 0.33, climbStride: 0.48, spring: 15, idleSway: 1, breath: 0.014, breathRate: 0.42,
  crouch: clip({ BY: [0, -0.17], NECKP: [0, -0.42], HEADP: [0, 0.30], EARP: [0, 0.05], PITCH: [0, -0.02], TAILP: [0, -0.02], SCL: [0, 0.018], SCR: [0, 0.018] }),
  clips: {
    ...commonClips(plan),
    // the bite: haunches load, the whole forehand springs at the throat, jaws snap shut and the head tears sideways as the paws land
    bite: clip({
      BZ: [0, 0, 0.75, -0.17, 0.95, -0.15, 1.42, 0.40, 2, 0.24, 3, 0], BY: [0, 0, 0.75, -0.17, 0.95, -0.16, 1.22, 0.06, 1.5, 0.02, 1.9, -0.14, 2.4, -0.07, 3, 0],
      PITCH: [0, 0, 0.8, 0.02, 1.18, 0.27, 1.5, 0.08, 1.9, -0.11, 2.4, -0.05, 3, 0], FLEX: [0, 0, 0.85, 0.32, 1.3, -0.34, 1.9, 0.10, 2.4, 0.04, 3, 0],
      NECKP: [0, 0, 0.8, 0.16, 1.15, 0.10, 1.42, -0.28, 1.9, -0.24, 2.4, -0.12, 3, 0], HEADP: [0, 0, 0.8, -0.16, 1.15, 0.22, 1.42, -0.12, 1.9, -0.10, 3, 0],
      HEADR: [0, 0, 1.38, 0, 1.85, 0.52, 2.28, -0.40, 2.62, 0.14, 3, 0], HEADY: [0, 0, 1.40, 0, 1.85, 0.20, 2.28, -0.20, 2.7, 0], NECKY: [0, 0, 0.8, -0.14, 1.35, 0.06, 1.85, 0.26, 2.28, -0.24, 2.7, 0], ROLL: [0, 0, 1.4, 0, 1.85, -0.08, 2.28, 0.07, 3, 0],
      JAW: [0, 0, 0.4, 0.20, 0.9, 0.80, 1.22, 1.12, 1.42, 0.10, 2.2, 0.14, 2.5, 0.34, 3, 0], EARP: [0, 0, 0.5, 0.85, 2.3, 0.75, 3, 0], TAILP: [0, 0, 0.8, 0.10, 1.4, 0.75, 2.2, 0.35, 3, 0], LID: [0, 0, 0.8, 0.12, 1.40, 0.50, 2.2, 0.3, 3, 0],
      'F.w': [0.90, 0, 1.02, 1, 1.80, 1, 2.05, 0], 'FL.y': [0.90, 0, 1.22, 0.30, 1.5, 0.22, 1.82, 0], 'FR.y': [0.90, 0, 1.16, 0.22, 1.42, 0.15, 1.72, 0], 'FL.z': [0.90, 0, 1.25, 0.26, 1.55, 0.52, 1.82, 0.40, 2.05, 0.3], 'FR.z': [0.90, 0, 1.2, 0.18, 1.5, 0.38, 1.72, 0.28, 2.05, 0.2],
      'F.m': [0.9, 0, 1.15, 1.10, 1.5, -0.10, 1.82, 0], 'F.p': [0.9, 0, 1.15, 1.35, 1.5, -0.45, 1.82, 0], 'F.x': [0.9, 0, 1.5, 0.05, 2, 0.02],
    }),
    // two snaps in one breath: the forehand hops across to one side and shuts, bounces off its paws and shuts again on the other
    snap: clip({
      BZ: [0, 0, 0.7, -0.14, 0.9, -0.08, 1.10, 0.26, 1.30, 0.13, 1.58, 0.31, 1.85, 0.22, 2.4, 0.08, 3, 0], BX: [0, 0, 0.7, -0.05, 1.10, 0.08, 1.30, 0.02, 1.58, -0.08, 2.2, -0.03, 3, 0],
      BY: [0, 0, 0.7, -0.15, 0.95, 0.00, 1.08, 0.00, 1.24, -0.11, 1.44, 0.01, 1.58, -0.02, 1.88, -0.14, 2.4, -0.05, 3, 0], PITCH: [0, 0, 0.7, 0.03, 0.94, 0.20, 1.14, -0.05, 1.24, -0.03, 1.44, 0.16, 1.62, -0.07, 1.95, -0.09, 2.5, -0.02, 3, 0],
      YAW: [0, 0, 0.7, -0.12, 1.10, 0.15, 1.28, 0.05, 1.58, -0.17, 2.1, -0.08, 3, 0], BEND: [0, 0, 0.7, -0.14, 1.12, 0.17, 1.30, 0.03, 1.60, -0.19, 2.2, -0.06, 3, 0], ROLL: [0, 0, 0.7, 0.05, 1.12, -0.09, 1.60, 0.10, 2.3, 0.02, 3, 0], FLEX: [0, 0, 0.7, 0.26, 1.10, -0.20, 1.26, 0.12, 1.58, -0.20, 2.0, 0.08, 3, 0],
      NECKP: [0, 0, 0.7, 0.24, 0.92, 0.16, 1.10, -0.24, 1.32, 0.12, 1.42, 0.10, 1.60, -0.28, 2.0, -0.16, 3, 0], HEADP: [0, 0, 0.6, -0.10, 0.92, 0.26, 1.10, -0.14, 1.36, 0.24, 1.46, 0.18, 1.60, -0.16, 2.2, -0.04, 3, 0],
      NECKY: [0, 0, 0.7, -0.24, 1.08, 0.42, 1.20, 0.38, 1.38, -0.08, 1.58, -0.38, 1.85, -0.28, 2.5, 0, 3, 0], HEADY: [0, 0, 0.7, 0.10, 1.08, 0.18, 1.24, 0.14, 1.58, -0.15, 1.9, -0.10, 2.5, 0], HEADR: [0, 0, 0.75, -0.12, 1.08, 0.38, 1.28, 0.10, 1.58, -0.42, 1.95, -0.14, 2.5, 0],
      JAW: [0, 0, 0.45, 0.40, 0.84, 1.10, 1.00, 1.02, 1.12, 0, 1.18, 0.05, 1.36, 1.10, 1.50, 1.02, 1.62, 0, 1.9, 0.04, 2.2, 0.28, 3, 0], EARP: [0, 0, 0.4, 0.85, 2.2, 0.75, 3, 0], LID: [0, 0, 0.9, 0.10, 1.10, 0.55, 1.34, 0.12, 1.60, 0.55, 2.1, 0.15, 3, 0],
      TAILP: [0, 0, 0.8, 0.15, 1.2, 0.55, 1.9, 0.60, 3, 0], TAILY: [0, 0, 0.8, 0.10, 1.1, -0.40, 1.6, 0.45, 2.3, -0.08, 3, 0],
      'F.w': [0.66, 0, 0.82, 1, 1.78, 1, 2.05, 0], 'FL.x': [0.66, 0, 1.08, 0.10, 1.24, 0.09, 1.60, -0.05, 2.05, 0], 'FR.x': [0.66, 0, 1.08, -0.04, 1.24, -0.03, 1.60, 0.11, 2.05, 0],
      'FL.y': [0.66, 0, 0.90, 0.20, 1.10, 0, 1.22, 0, 1.42, 0.17, 1.70, 0], 'FR.y': [0.66, 0, 0.92, 0.26, 1.16, 0.02, 1.24, 0.01, 1.42, 0.13, 1.60, 0], 'FL.z': [0.66, 0, 0.95, 0.22, 1.10, 0.30, 1.24, 0.24, 1.50, 0.30, 1.72, 0.28, 2.05, 0.14], 'FR.z': [0.66, 0, 0.95, 0.16, 1.16, 0.24, 1.24, 0.22, 1.50, 0.38, 1.62, 0.36, 2.05, 0.20],
      'F.m': [0.66, 0, 0.88, 1.0, 1.08, 0, 1.24, 0.1, 1.40, 0.75, 1.62, 0], 'F.p': [0.66, 0, 0.88, 1.2, 1.06, -0.2, 1.12, 0, 1.24, 0.2, 1.40, 0.95, 1.56, -0.15, 1.66, 0],
    }),
    // the worry: jaws close on a leg or a throat and stay closed while neck and shoulders crack it from side to side
    shake: clip({
      BZ: [0, 0, 0.7, -0.18, 0.88, -0.12, 1.05, 0.32, 1.25, 0.16, 1.40, 0.18, 1.58, 0.08, 1.74, 0.10, 1.95, 0.00, 2.3, 0.02, 3, 0], BY: [0, 0, 0.7, -0.18, 0.92, 0.00, 1.05, -0.01, 1.22, -0.06, 1.95, -0.06, 2.4, -0.03, 3, 0], BX: [0, 0, 0.95, 0, 1.14, -0.05, 1.48, 0.05, 1.82, -0.05, 2.2, 0.01, 3, 0],
      PITCH: [0, 0, 0.7, 0.03, 0.94, 0.20, 1.10, -0.06, 1.3, -0.03, 2.4, 0, 3, 0], FLEX: [0, 0, 0.7, 0.32, 1.02, -0.32, 1.25, 0.10, 2.5, 0.04, 3, 0],
      YAW: [0, 0, 0.85, -0.06, 1.14, 0.13, 1.48, -0.14, 1.82, 0.13, 2.2, -0.03, 3, 0], BEND: [0, 0, 0.85, -0.10, 1.14, 0.24, 1.48, -0.26, 1.82, 0.24, 2.2, -0.05, 3, 0], ROLL: [0, 0, 0.9, 0, 1.12, -0.13, 1.46, 0.14, 1.80, -0.13, 2.2, 0.03, 3, 0], TWIST: [0, 0, 0.9, 0, 1.10, 0.16, 1.44, -0.18, 1.78, 0.16, 2.2, 0, 3, 0],
      NECKP: [0, 0, 0.7, 0.16, 0.92, 0.10, 1.05, -0.34, 1.29, -0.20, 1.44, -0.38, 1.63, -0.20, 1.78, -0.38, 2.1, -0.10, 3, 0], HEADP: [0, 0, 0.6, -0.12, 0.90, 0.26, 1.05, -0.12, 1.29, 0.04, 1.46, -0.12, 1.63, 0.04, 1.80, -0.12, 2.2, 0.06, 3, 0],
      NECKY: [0, 0, 0.7, 0.06, 0.92, -0.16, 1.12, 0.64, 1.18, 0.62, 1.46, -0.70, 1.52, -0.68, 1.80, 0.64, 1.88, 0.58, 2.2, -0.14, 2.5, 0.04, 3, 0], HEADY: [0, 0, 0.92, -0.10, 1.15, 0.42, 1.20, 0.40, 1.49, -0.46, 1.54, -0.44, 1.83, 0.42, 2.2, -0.08, 2.6, 0], HEADR: [0, 0, 0.92, -0.10, 1.14, 0.62, 1.20, 0.58, 1.48, -0.66, 1.54, -0.62, 1.82, 0.62, 2.22, -0.18, 2.6, 0],
      JAW: [0, 0, 0.45, 0.35, 0.84, 1.12, 0.98, 1.04, 1.08, 0.20, 1.86, 0.18, 2.05, 0.62, 2.4, 0.22, 3, 0], EARP: [0, 0, 0.4, 0.85, 2.2, 0.80, 3, 0], LID: [0, 0, 0.9, 0.10, 1.06, 0.75, 1.9, 0.65, 2.3, 0.15, 3, 0],
      TAILP: [0, 0, 0.8, 0.10, 1.1, 0.60, 1.9, 0.45, 3, 0], TAILY: [0, 0, 0.9, 0, 1.16, -0.50, 1.50, 0.55, 1.84, -0.50, 2.3, 0.10, 3, 0],
      'F.w': [0.66, 0, 0.82, 1, 1.10, 1, 1.35, 0], 'FL.y': [0.66, 0, 0.90, 0.24, 1.10, 0], 'FR.y': [0.66, 0, 0.88, 0.18, 1.05, 0], 'F.x': [0.66, 0, 1.1, 0.09], 'FL.z': [0.66, 0, 0.92, 0.22, 1.10, 0.34], 'FR.z': [0.66, 0, 0.92, 0.18, 1.05, 0.26], 'F.m': [0.66, 0, 0.86, 1.0, 1.06, -0.05], 'F.p': [0.66, 0, 0.86, 1.2, 1.02, -0.3, 1.10, 0],
    }),
    // the stance under it: forelegs propped out in front, hind paws taking a fresh grip against every pull
    shakeStand: clip({
      BY: [1.0, 0, 1.25, -0.11, 1.95, -0.12, 2.4, -0.03, 3, 0], PITCH: [1.1, 0, 1.95, 0.04, 2.4, 0], FLEX: [1.1, 0, 1.95, 0.14, 2.5, 0],
      'F.w': [0.90, 0, 1.0, 1, 2.05, 1, 2.45, 0], 'F.x': [0, 0.09], 'FL.z': [1, 0.34], 'FR.z': [1, 0.26], 'FL.y': [2.05, 0, 2.2, 0.06, 2.45, 0], 'FR.y': [1.95, 0, 2.1, 0.06, 2.3, 0], 'F.m': [1.05, -0.05, 1.3, -0.10, 2, -0.10, 2.3, 0.2, 2.45, 0],
      'H.w': [1.0, 0, 1.16, 1, 2.10, 1, 2.50, 0], 'H.x': [0, 0.07], 'HL.z': [1.36, -0.04, 1.50, -0.15], 'HR.z': [1.70, -0.02, 1.84, -0.14], 'HL.y': [1.0, 0, 1.08, 0.05, 1.18, 0, 1.36, 0, 1.43, 0.06, 1.50, 0, 2.15, 0, 2.3, 0.04, 2.45, 0], 'HR.y': [1.02, 0, 1.09, 0.04, 1.16, 0, 1.70, 0, 1.77, 0.06, 1.84, 0, 2.2, 0, 2.35, 0.04, 2.5, 0],
    }),
    guard: clip({ BY: [0, -0.07], NECKP: [0, -0.18], HEADP: [0, 0.14], EARP: [0, 0.35], JAW: [0, 0.16], TAILP: [0, 0.35] }),
  },
  special(q, a, v) {
    if (a === 'shake') { // he only props himself once the rush has stopped; carried on, the legs keep running under the shaking head
      q.play(q.spec.clips.shake, v.phase, 1, q.flip); q.play(q.spec.clips.shakeStand, v.phase, 1 - smooth(0.8, 4.2, q.speed), q.flip);
      return true;
    }
    if (a === 'seize' || a === 'drag' || a === 'grip') { jaws(q, a, v); return true; }
    if (a !== 'howl') return commonSpecial(q, a, v);
    // a breath with the head low, then the muzzle swings up in one long arc and stays there, lips rounded, eyes shut; the note sags once and is caught again
    const t = v.phase, H = q.spec.H, inh = smooth(0, 0.10, t) * (1 - smooth(0.10, 0.24, t)), w = smooth(0.09, 0.30, t) * (1 - smooth(0.76, 1, t)), voice = smooth(0.13, 0.20, t) * (1 - smooth(0.74, 0.90, t));
    const sag = smooth(0.42, 0.50, t) * (1 - smooth(0.50, 0.60, t)), strain = Math.sin(q.time * 29) * voice;
    q.add(Ch.NECKP, 0.86 * w - 0.34 * inh - 0.10 * sag); q.add(Ch.HEADP, 0.44 * w - 0.05 * inh - 0.12 * sag + 0.006 * strain); q.add(Ch.HEADY, 0.07 * Math.sin(q.time * 1.9) * w); q.add(Ch.HEADR, 0.05 * Math.sin(q.time * 1.3 + 1) * w);
    q.add(Ch.JAW, 0.10 * inh + voice * (0.46 - 0.10 * sag + 0.02 * Math.sin(q.time * 11)));
    q.add(Ch.PITCH, 0.13 * w - 0.03 * inh); q.add(Ch.BY, (-0.050 * w - 0.03 * inh) * H); q.add(Ch.BZ, -0.055 * w * H); q.add(Ch.FLEX, 0.07 * inh - 0.05 * w);
    q.add(Ch.EARP, 0.85 * w); q.add(Ch.LID, 0.85 * w); q.add(Ch.TAILP, 0.16 * w); q.add(Ch.BREATH, 0.045 * inh + 0.02 * w - 0.045 * smooth(0.2, 0.75, t) * w);
    return true;
  },
  idle(q, v, w) {
    // open-mouthed panting after a run, hackled stillness when alert, a slow happy tail otherwise
    const eff = sat(q.speed / 6);
    q.add(Ch.JAW, 0.13 * eff + 0.04 * eff * Math.sin(q.time * 15));
    q.add(Ch.TAILY, 0.10 * Math.sin(q.time * 6.5) * w * smooth(-0.2, 0.6, Math.sin(q.time * 0.33)) * (1 - v.alert));
    q.add(Ch.TAILP, 0.28 * v.alert * w);
  },
};

/** Everything he does with somebody in his teeth, or about to have them there. Lengths in shoulder heights. */
function jaws(q: Quadruped, a: string, v: Parameters<NonNullable<QuadSpec['special']>>[2]): void {
  const H = q.spec.H, t = v.phase, T = v.extra.rideT ?? 0;
  if (a === 'seize') { // one long flat bound, stretched from nose to hind toes, and the jaws already wide
    const w = smooth(0, 0.3, t), shut = smooth(0.86, 1, t); q.add(Ch.FLEX, -0.24 * w * (1 - shut)); q.add(Ch.PITCH, 0.10 * (1 - t) - 0.05 * shut); q.add(Ch.NECKP, -0.20 * w - 0.12 * shut); q.add(Ch.HEADP, 0.16 * w - 0.06 * shut);
    q.add(Ch.JAW, 1.05 * smooth(0.08, 0.55, t) * (1 - shut) + 0.2 * shut); q.add(Ch.EARP, 0.9 * w); q.add(Ch.LID, 0.2 * w + 0.4 * shut); q.add(Ch.TAILP, 0.3 * w); return;
  }
  const on = smooth(0, 0.12, T);
  if (a === 'drag') { // backwards on braced legs, chest low, the whole forehand cracking from side to side; the chest starts each shake and the head ends it
    const s = swing(T, 0), b = swing(T, -0.7), c = Math.abs(s);
    q.add(Ch.NECKY, 0.52 * s); q.add(Ch.HEADY, 0.32 * s); q.add(Ch.HEADR, 0.50 * s); q.add(Ch.BEND, 0.20 * b); q.add(Ch.YAW, 0.11 * b); q.add(Ch.ROLL, -0.10 * b); q.add(Ch.TWIST, 0.14 * b); q.add(Ch.BX, -0.035 * b * H);
    q.add(Ch.BY, (-0.12 + 0.02 * c) * on * H); q.add(Ch.BZ, -0.07 * on * H); q.add(Ch.PITCH, 0.05 * on); q.add(Ch.FLEX, 0.12 * on); q.add(Ch.NECKP, (-0.16 - 0.10 * c) * on); q.add(Ch.HEADP, (0.06 - 0.05 * c) * on);
    q.add(Ch.JAW, 0.24 * on); q.add(Ch.EARP, 0.9 * on); q.add(Ch.LID, 0.6 * on); q.add(Ch.TAILP, 0.35 * on); q.add(Ch.TAILY, -0.45 * b); return;
  }
  // hanging on: forelegs propped out ahead, weight thrown back on the haunches, and every so often a wrench that goes through all of him
  const beat = [0.06, 0.78, 1.5, 2.2]; let j = 0, side = 1; for (let i = 0; i < 4; i++) { const u = (T - beat[i] + 0.05) / 0.46; if (u > 0 && u < 1) { j = bump(u, 0.35); side = i & 1 ? -1 : 1; } }
  const tug = Math.sin(T * 11) * 0.5 + Math.sin(T * 17.3) * 0.5, up = v.extra.high ?? 0;
  q.add(Ch.BY, (-0.13 - 0.05 * j) * on * H); q.add(Ch.BZ, (-0.09 - 0.10 * j + 0.012 * tug) * on * H); q.add(Ch.PITCH, (0.07 + 0.05 * j + 0.12 * up) * on); q.add(Ch.FLEX, (0.14 + 0.08 * j) * on); q.add(Ch.BEND, 0.14 * j * side); q.add(Ch.ROLL, -0.07 * j * side + 0.012 * tug * on); q.add(Ch.TWIST, 0.10 * j * side);
  q.add(Ch.NECKP, (0.58 + 0.24 * up - 0.14 * j) * on); q.add(Ch.HEADP, (-0.16 - 0.02 * up + 0.05 * j) * on); q.add(Ch.NECKY, (0.24 * j * side + 0.03 * tug) * on); q.add(Ch.HEADR, (0.40 * j * side + 0.05 * tug) * on); q.add(Ch.HEADY, 0.16 * j * side * on);
  q.add(Ch.JAW, (0.30 - 0.10 * j) * on); q.add(Ch.EARP, 0.95 * on); q.add(Ch.LID, (0.45 + 0.3 * j) * on); q.add(Ch.TAILP, (0.25 + 0.3 * j) * on); q.add(Ch.TAILY, 0.20 * Math.sin(T * 5) * on);
  q.setFoot(0, on, 0.06 * H, 0, 0.20 * H, -0.12); q.setFoot(1, on, -0.06 * H, 0, 0.15 * H, -0.10); q.setFoot(2, on, 0.05 * H, 0, 0.10 * H); q.setFoot(3, on, -0.05 * H, 0, 0.02 * H);
}

export function createFenAnimator(root: Object3D): Animator { return new Quadruped(root, SPEC, 11); }
