import type { Object3D } from 'three';
import type { Animator } from './types';
import { Ch, Quadruped, clip, commonClips, commonSpecial, sat, smooth, type Gait, type QuadSpec } from './quadruped';

// Fen, gray wolf: alert and economical. A long swinging walk, a springy floating trot, an open rolling gallop.
const walk: Gait = {
  fall: [0.25, 0.75, 0, 0.5], duty: 0.64, s0: 0.50, s1: 0.42, liftF: 0.085, liftH: 0.065,
  bob1: 0, bob1p: 0, bob2: 0.007, bob2p: 0.07, pitch1: 0, pitch1p: 0, pitch2: 0.012, pitch2p: 0.20, flex1: 0, flex1p: 0,
  roll: 0.022, rollp: 0.82, sway: 0.010, bend: 0.060, bendp: 0.02, neck: -0.05, head: 0, body: -0.004, tail: 0,
};
const trot: Gait = {
  fall: [0.5, 0, 0, 0.5], duty: 0.42, s0: 0.72, s1: 0.29, liftF: 0.13, liftH: 0.095,
  bob1: 0, bob1p: 0, bob2: 0.020, bob2p: 0.46, pitch1: 0, pitch1p: 0, pitch2: 0.010, pitch2p: 0.1, flex1: 0, flex1p: 0,
  roll: 0.012, rollp: 0.8, sway: 0.004, bend: 0.030, bendp: 0.0, neck: 0.02, head: 0, body: 0.004, tail: 0.32,
};
const gallop: Gait = {
  fall: [0.56, 0.44, 0.0, 0.12], duty: 0.25, s0: 1.25, s1: 0.255, liftF: 0.18, liftH: 0.10,
  bob1: 0.034, bob1p: 0.90, bob2: 0.018, bob2p: 0.40, pitch1: 0.125, pitch1p: 0.33, pitch2: 0, pitch2p: 0, flex1: 0.46, flex1p: 0.93,
  roll: 0.03, rollp: 0.1, sway: 0.004, bend: 0.03, bendp: 0.2, neck: -0.30, head: 0.06, body: -0.030, tail: 0.75,
};
const plan = { cy: 0.817, lie: 0.165, sitDrop: -0.315, sitPitch: 0.86, restDrop: -0.475 };
const SPEC: QuadSpec = {
  H: 0.82, gaits: [walk, trot, gallop], v1: 1.9, v2: 4.7, maxReach: 0.56,
  scapRise: 0.012, scapSwing: 0.006, jawOpen: 0.62,
  tail: { k: 13, z: 0.42, pitch: 0.02, curl: 0.03, sway: 0.09, swayRate: 1.5, inertia: 1.0 },
  neckRest: 0.02, headRest: 0, eyeYaw: 0.54, wallZ: 0.40, climbHeight: 0.80, climbHug: 0.33, climbStride: 0.48, spring: 15, idleSway: 1, breath: 0.014, breathRate: 0.42,
  crouch: clip({ BY: [0, -0.17], NECKP: [0, -0.42], HEADP: [0, 0.30], EARP: [0, 0.05], PITCH: [0, -0.02], TAILP: [0, -0.02], SCL: [0, 0.018], SCR: [0, 0.018] }),
  clips: {
    ...commonClips(plan),
    guard: clip({ BY: [0, -0.07], NECKP: [0, -0.18], HEADP: [0, 0.14], EARP: [0, 0.35], JAW: [0, 0.16], TAILP: [0, 0.35] }),
  },
  special: commonSpecial,
  idle(q, v, w) {
    // open-mouthed panting after a run, hackled stillness when alert, a slow happy tail otherwise
    const eff = sat(q.speed / 6);
    q.add(Ch.JAW, 0.13 * eff + 0.04 * eff * Math.sin(q.time * 15));
    q.add(Ch.TAILY, 0.10 * Math.sin(q.time * 6.5) * w * smooth(-0.2, 0.6, Math.sin(q.time * 0.33)) * (1 - v.alert));
    q.add(Ch.TAILP, 0.28 * v.alert * w);
  },
};

export function createFenAnimator(root: Object3D): Animator { return new Quadruped(root, SPEC, 11); }
