import type { Object3D } from 'three';
import type { Animator } from './types';
import { Ch, Quadruped, clip, commonClips, commonSpecial, sat, smooth, type Gait, type QuadSpec } from './quadruped';

// Fen, gray wolf: alert and economical. A long swinging walk, a springy floating trot, an open rolling gallop.
const walk: Gait = {
  fall: [0.25, 0.75, 0, 0.5], duty: 0.61, s0: 0.46, s1: 0.37, liftF: 0.080, liftH: 0.060,
  bob1: 0, bob1p: 0, bob2: 0.007, bob2p: 0.07, pitch1: 0, pitch1p: 0, pitch2: 0.012, pitch2p: 0.20, flex1: 0, flex1p: 0,
  roll: 0.036, rollp: 0.82, sway: 0.014, bend: 0.075, bendp: 0.02, nod2: 0.060, nod2p: 0.32, twist: 0.055, twistp: 0.55, flick: 0.20, neck: -0.10, head: 0, body: -0.004, tail: 0,
};
const trot: Gait = {
  fall: [0.5, 0, 0, 0.5], duty: 0.42, s0: 0.62, s1: 0.27, liftF: 0.12, liftH: 0.085,
  bob1: 0, bob1p: 0, bob2: 0.020, bob2p: 0.46, pitch1: 0, pitch1p: 0, pitch2: 0.010, pitch2p: 0.1, flex1: 0, flex1p: 0,
  roll: 0.018, rollp: 0.8, sway: 0.005, bend: 0.040, bendp: 0.0, nod2: 0.035, nod2p: 0.62, twist: 0.04, twistp: 0.5, flick: 0.10, neck: -0.08, head: 0, body: 0.004, tail: 0.32,
};
const gallop: Gait = {
  fall: [0.56, 0.44, 0.0, 0.12], duty: 0.25, s0: 1.02, s1: 0.270, liftF: 0.18, liftH: 0.10,
  bob1: 0.034, bob1p: 0.90, bob2: 0.018, bob2p: 0.40, pitch1: 0.125, pitch1p: 0.33, pitch2: 0, pitch2p: 0, flex1: 0.46, flex1p: 0.93,
  roll: 0.03, rollp: 0.1, sway: 0.004, bend: 0.03, bendp: 0.2, nod1: 0.085, nod1p: 0.06, neck: -0.34, head: 0.06, body: -0.030, tail: 0.75,
};
const plan = { cy: 0.817, lie: 0.165, sitDrop: -0.315, sitPitch: 0.86, restDrop: -0.475 };
const SPEC: QuadSpec = {
  H: 0.82, gaits: [walk, trot, gallop], v1: 1.9, v2: 4.7, maxReach: 0.56,
  scapRise: 0.021, scapSwing: 0.009, headSize: 1.13, lope: 0.62, jawOpen: 0.62,
  tail: { k: 13, z: 0.42, pitch: 0.02, curl: 0.03, sway: 0.09, swayRate: 1.5, inertia: 1.0 },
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
    guard: clip({ BY: [0, -0.07], NECKP: [0, -0.18], HEADP: [0, 0.14], EARP: [0, 0.35], JAW: [0, 0.16], TAILP: [0, 0.35] }),
  },
  special(q, a, v) {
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

export function createFenAnimator(root: Object3D): Animator { return new Quadruped(root, SPEC, 11); }
