import type { Object3D } from 'three';
import type { Animator } from './types';
import { Ch, Quadruped, clip, commonClips, commonSpecial, type Gait, type QuadSpec } from './quadruped';

// Bristle, stoneback badger: all mass and purpose. Rolls from side to side as he walks, bounds when he must.
const walk: Gait = {
  fall: [0.25, 0.75, 0, 0.5], duty: 0.64, s0: 0.27, s1: 0.30, liftF: 0.040, liftH: 0.034,
  bob1: 0, bob1p: 0, bob2: 0.006, bob2p: 0.07, pitch1: 0, pitch1p: 0, pitch2: 0.018, pitch2p: 0.20, flex1: 0, flex1p: 0,
  roll: 0.085, rollp: 0.84, sway: 0.014, bend: 0.13, bendp: 0.02, neck: -0.04, head: 0, body: 0, tail: 0,
};
const trot: Gait = {
  fall: [0.5, 0.0, 0, 0.5], duty: 0.48, s0: 0.42, s1: 0.20, liftF: 0.055, liftH: 0.045,
  bob1: 0, bob1p: 0, bob2: 0.011, bob2p: 0.46, pitch1: 0, pitch1p: 0, pitch2: 0.020, pitch2p: 0.1, flex1: 0, flex1p: 0,
  roll: 0.060, rollp: 0.8, sway: 0.010, bend: 0.09, bendp: 0.0, neck: 0, head: 0, body: 0, tail: 0.15,
};
const bound: Gait = {
  fall: [0.52, 0.46, 0.0, 0.05], duty: 0.30, s0: 0.72, s1: 0.165, liftF: 0.075, liftH: 0.05,
  bob1: 0.030, bob1p: 0.90, bob2: 0.010, bob2p: 0.40, pitch1: 0.20, pitch1p: 0.33, pitch2: 0, pitch2p: 0, flex1: 0.46, flex1p: 0.93,
  roll: 0.05, rollp: 0.1, sway: 0.006, bend: 0.04, bendp: 0.2, neck: 0.02, head: 0, body: 0, tail: 0.35,
};
const plan = { cy: 0.606, lie: 0.36, sitDrop: -0.165, sitPitch: 0.62, restDrop: -0.21 };
const SPEC: QuadSpec = {
  H: 0.45, gaits: [walk, trot, bound], v1: 1.25, v2: 2.7, maxReach: 0.52,
  scapRise: 0.010, scapSwing: 0.005, jawOpen: 0.60,
  tail: { k: 17, z: 0.5, pitch: 0.0, curl: 0.0, sway: 0.06, swayRate: 1.9, inertia: 0.8 },
  neckRest: 0, headRest: 0, eyeYaw: 0.63, wallZ: 0.34, climbHeight: 0.48, climbHug: 0.24, climbStride: 0.34, spring: 18, idleSway: 1.2, breath: 0.016, breathRate: 0.5,
  crouch: clip({ BY: [0, -0.10], NECKP: [0, -0.22], HEADP: [0, 0.16], EARP: [0, 0.3], PITCH: [0, -0.02] }),
  clips: {
    ...commonClips(plan),
    // braced: wide stance, head tucked behind the claws, plates presented forward
    guard: clip({
      BY: [0, -0.15], PITCH: [0, -0.16], BZ: [0, -0.03], NECKP: [0, -0.42], HEADP: [0, -0.10], EARP: [0, 0.7], FLEX: [0, 0.34], LID: [0, 0.35],
      'A.w': [0, 1], 'F.x': [0, 0.08], 'H.x': [0, 0.06], 'F.z': [0, 0.10], 'H.z': [0, -0.08],
    }),
    brace: clip({
      BY: [0, 0, 0.22, 0.03, 0.42, -0.19, 1, -0.15], PITCH: [0, 0, 0.22, 0.08, 0.42, -0.18, 1, -0.16], BZ: [0, 0, 0.3, -0.05, 1, -0.03], NECKP: [0, 0, 0.42, -0.46, 1, -0.42], HEADP: [0, 0, 0.42, -0.12, 1, -0.10], EARP: [0, 0, 0.3, 0.7, 1, 0.7], FLEX: [0, 0, 0.42, 0.38, 1, 0.34], LID: [0, 0, 0.42, 0.5, 1, 0.35],
      'A.w': [0, 0, 0.10, 1], 'F.x': [0, 0, 0.35, 0.08], 'H.x': [0, 0, 0.35, 0.06], 'F.z': [0, 0, 0.35, 0.10], 'H.z': [0, 0, 0.35, -0.08], 'F.y': [0, 0, 0.20, 0.12, 0.38, 0], 'H.y': [0, 0, 0.24, 0.06, 0.38, 0], 'F.m': [0, 0, 0.2, 0.6, 0.38, 0], 'F.p': [0, 0, 0.2, 0.6, 0.38, 0],
    }),
  },
  special: commonSpecial,
  idle(q, v, w) {
    // nose always working
    q.add(Ch.HEADP, 0.035 * Math.max(0, Math.sin(q.time * 13)) * w * (Math.sin(q.time * 0.7) > 0.2 ? 1 : 0));
    q.add(Ch.NECKP, 0.05 * Math.sin(q.time * 0.5) * w * (1 - v.alert));
  },
};

export function createBristleAnimator(root: Object3D): Animator { return new Quadruped(root, SPEC, 37); }
