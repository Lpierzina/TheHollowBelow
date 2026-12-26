import type { Object3D } from 'three';
import type { Animator } from './types';
import { Ch, Quadruped, clip, commonClips, commonSpecial, smooth, type Gait, type QuadSpec } from './quadruped';

// Onyx, black panther: weight carried low between rolling shoulder blades, head level as if on rails.
const walk: Gait = {
  fall: [0.24, 0.74, 0, 0.5], duty: 0.68, s0: 0.52, s1: 0.44, liftF: 0.080, liftH: 0.055,
  bob1: 0, bob1p: 0, bob2: 0.006, bob2p: 0.07, pitch1: 0, pitch1p: 0, pitch2: 0.010, pitch2p: 0.20, flex1: 0, flex1p: 0,
  roll: 0.030, rollp: 0.82, sway: 0.014, bend: 0.095, bendp: 0.02, neck: -0.06, head: 0, body: -0.030, tail: 0,
};
const trot: Gait = {
  fall: [0.5, 0, 0, 0.5], duty: 0.48, s0: 0.78, s1: 0.29, liftF: 0.105, liftH: 0.080,
  bob1: 0, bob1p: 0, bob2: 0.011, bob2p: 0.46, pitch1: 0, pitch1p: 0, pitch2: 0.008, pitch2p: 0.1, flex1: 0, flex1p: 0,
  roll: 0.018, rollp: 0.8, sway: 0.006, bend: 0.050, bendp: 0.0, neck: -0.05, head: 0, body: -0.020, tail: 0.15,
};
const gallop: Gait = {
  fall: [0.55, 0.45, 0.0, 0.10], duty: 0.24, s0: 1.45, s1: 0.27, liftF: 0.17, liftH: 0.09,
  bob1: 0.036, bob1p: 0.90, bob2: 0.016, bob2p: 0.40, pitch1: 0.115, pitch1p: 0.33, pitch2: 0, pitch2p: 0, flex1: 0.60, flex1p: 0.93,
  roll: 0.03, rollp: 0.1, sway: 0.004, bend: 0.04, bendp: 0.2, neck: -0.14, head: 0.04, body: -0.040, tail: 0.55,
};
const plan = { cy: 0.809, lie: 0.185, sitDrop: -0.320, sitPitch: 0.84, restDrop: -0.470 };
const common = commonClips(plan);
const SPEC: QuadSpec = {
  H: 0.72, gaits: [walk, trot, gallop], v1: 2.1, v2: 4.4, maxReach: 0.64,
  scapRise: 0.034, scapSwing: 0.012, jawOpen: 0.66,
  tail: { k: 8.5, z: 0.36, pitch: 0.0, curl: 0.03, sway: 0.13, swayRate: 1.05, inertia: 1.7 },
  neckRest: -0.02, headRest: 0, eyeYaw: 0.44, wallZ: 0.39, climbHeight: 0.86, climbHug: 0.32, climbStride: 0.54, spring: 13, idleSway: 0.8, breath: 0.012, breathRate: 0.33,
  // the stalk: belly near the ground, blades above the spine, head carried below them
  crouch: clip({ BY: [0, -0.235], NECKP: [0, -0.34], HEADP: [0, 0.30], EARP: [0, 0.10], PITCH: [0, -0.035], FLEX: [0, 0.05], TAILP: [0, 0.10], TAILC: [0, 0.03], SCL: [0, 0.052], SCR: [0, 0.052], LID: [0, 0.10] }),
  clips: {
    ...common,
    guard: clip({ BY: [0, -0.12], NECKP: [0, -0.16], HEADP: [0, 0.12], EARP: [0, 0.8], JAW: [0, 0.35], TAILP: [0, 0.1], SCL: [0, 0.03], SCR: [0, 0.03] }),
  },
  special(q, a, v) {
    if (a === 'howl') { // cats do not howl: a rolling, head-low roar in the same slot
      const t = v.phase, w = smooth(0, 0.24, t) * (1 - smooth(0.78, 1, t)), o = smooth(0.16, 0.30, t) * (1 - smooth(0.70, 0.90, t));
      q.add(Ch.NECKP, 0.16 * w); q.add(Ch.HEADP, 0.16 * w + 0.03 * Math.sin(q.time * 24) * o); q.add(Ch.JAW, 0.95 * o); q.add(Ch.BY, -0.05 * w); q.add(Ch.EARP, 0.95 * w); q.add(Ch.LID, 0.35 * w); q.add(Ch.BREATH, -0.02 * o); q.add(Ch.BZ, 0.05 * w);
      return true;
    }
    return commonSpecial(q, a, v);
  },
  idle(q, v, w) {
    // the tail tip never quite rests
    q.add(Ch.TAILY, 0.05 * Math.sin(q.time * 2.6) * (0.4 + 0.6 * v.alert) * w);
    q.add(Ch.TAILC, 0.05 * Math.sin(q.time * 1.3 + 0.8) * w);
    q.add(Ch.LID, 0.10 * w * (1 - v.alert));
  },
};

export function createOnyxAnimator(root: Object3D): Animator { return new Quadruped(root, SPEC, 23); }
