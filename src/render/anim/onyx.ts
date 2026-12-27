import type { Object3D } from 'three';
import type { Animator } from './types';
import { Ch, Quadruped, clip, commonClips, commonSpecial, smooth, type Gait, type QuadSpec } from './quadruped';

// Onyx, black panther: weight carried low between rolling shoulder blades, head level as if on rails.
const walk: Gait = {
  fall: [0.24, 0.74, 0, 0.5], duty: 0.63, s0: 0.42, s1: 0.33, liftF: 0.075, liftH: 0.050,
  bob1: 0, bob1p: 0, bob2: 0.006, bob2p: 0.07, pitch1: 0, pitch1p: 0, pitch2: 0.010, pitch2p: 0.20, flex1: 0, flex1p: 0,
  roll: 0.046, rollp: 0.82, sway: 0.022, bend: 0.115, bendp: 0.02, nod2: 0.040, nod2p: 0.34, twist: 0.080, twistp: 0.55, flick: 0.26, neck: -0.04, head: 0, body: -0.016, tail: 0,
};
const trot: Gait = {
  fall: [0.5, 0, 0, 0.5], duty: 0.48, s0: 0.58, s1: 0.255, liftF: 0.10, liftH: 0.070,
  bob1: 0, bob1p: 0, bob2: 0.011, bob2p: 0.46, pitch1: 0, pitch1p: 0, pitch2: 0.008, pitch2p: 0.1, flex1: 0, flex1p: 0,
  roll: 0.028, rollp: 0.8, sway: 0.009, bend: 0.065, bendp: 0.0, nod2: 0.030, nod2p: 0.62, twist: 0.06, twistp: 0.5, flick: 0.16, neck: -0.06, head: 0, body: -0.014, tail: 0.15,
};
const gallop: Gait = {
  fall: [0.55, 0.45, 0.0, 0.10], duty: 0.24, s0: 1.08, s1: 0.275, liftF: 0.17, liftH: 0.09,
  bob1: 0.036, bob1p: 0.90, bob2: 0.016, bob2p: 0.40, pitch1: 0.115, pitch1p: 0.33, pitch2: 0, pitch2p: 0, flex1: 0.54, flex1p: 0.93,
  roll: 0.03, rollp: 0.1, sway: 0.004, bend: 0.04, bendp: 0.2, nod1: 0.075, nod1p: 0.06, neck: -0.20, head: 0.05, body: -0.030, tail: 0.55,
};
const plan = { cy: 0.809, lie: 0.185, sitDrop: -0.320, sitPitch: 0.84, restDrop: -0.470 };
const common = commonClips(plan);
const SPEC: QuadSpec = {
  H: 0.72, gaits: [walk, trot, gallop], v1: 2.1, v2: 4.4, maxReach: 0.64,
  scapRise: 0.046, scapSwing: 0.018, headSize: 1.07, neckLen: 0.86, lope: 0.58, jawOpen: 0.66,
  tail: { k: 8.5, z: 0.36, pitch: 0.0, curl: 0.03, sway: 0.13, swayRate: 1.05, inertia: 1.7 },
  neckRest: -0.02, headRest: 0, eyeYaw: 0.44, wallZ: 0.39, climbHeight: 0.86, climbHug: 0.32, climbStride: 0.54, spring: 13, idleSway: 0.8, breath: 0.012, breathRate: 0.33,
  // the stalk: belly near the ground, blades above the spine, head carried below them
  crouch: clip({ BY: [0, -0.235], NECKP: [0, -0.34], HEADP: [0, 0.30], EARP: [0, 0.10], PITCH: [0, -0.035], FLEX: [0, 0.05], TAILP: [0, 0.10], TAILC: [0, 0.03], SCL: [0, 0.052], SCR: [0, 0.052], LID: [0, 0.10] }),
  clips: {
    ...common,
    // the swipe: weight rolls onto one side, the other forepaw cocks high and wide, then hooks down and across with the whole shoulder behind it
    claw: clip({
      ROLL: [0, 0, 0.8, -0.24, 1.35, 0.14, 2, 0.06, 3, 0], YAW: [0, 0, 0.85, -0.26, 1.42, 0.34, 2, 0.20, 3, 0], PITCH: [0, 0, 0.85, 0.30, 1.2, 0.20, 1.5, -0.08, 2, -0.09, 3, 0],
      BZ: [0, 0, 0.8, -0.12, 1.42, 0.26, 2.1, 0.14, 3, 0], BY: [0, 0, 0.8, -0.02, 1.4, -0.14, 2.1, -0.11, 3, 0], BX: [0, 0, 0.8, 0.08, 1.45, -0.02, 3, 0], TWIST: [0, 0, 0.9, -0.26, 1.42, 0.30, 2.2, 0.08, 3, 0], FLEX: [0, 0, 0.85, -0.12, 1.45, 0.20, 2.2, 0.08, 3, 0],
      NECKP: [0, 0, 0.9, -0.12, 1.4, -0.20, 2.1, -0.12, 3, 0], NECKY: [0, 0, 0.8, 0.22, 1.4, -0.22, 2.1, -0.10, 3, 0], HEADP: [0, 0, 0.8, 0.06, 1.4, 0.22, 2.2, 0.10, 3, 0], HEADR: [0, 0, 0.8, 0.16, 1.45, -0.22, 3, 0],
      EARP: [0, 0, 0.4, 0.95, 2.3, 0.85, 3, 0], JAW: [0, 0, 0.6, 0.60, 1.2, 1.0, 1.9, 0.8, 2.6, 0.2, 3, 0], LID: [0, 0, 0.6, 0.30, 2.2, 0.30, 3, 0], TAILY: [0, 0, 0.9, 0.30, 1.5, -0.36, 2.3, -0.1, 3, 0], TAILP: [0, 0, 1.2, 0.35, 3, 0], SCR: [0, 0, 0.8, 0.05, 1.5, 0.02, 2.2, 0], SCL: [0, 0, 0.9, 0.04, 2.2, 0.03, 3, 0],
      'FR.w': [0, 0, 0.35, 1, 2.10, 1, 2.80, 0], 'FR.x': [0, 0, 0.55, 0.20, 0.95, 0.38, 1.20, 0.18, 1.55, -0.48, 2.10, -0.30, 2.80, 0], 'FR.y': [0, 0, 0.55, 0.46, 0.95, 0.86, 1.20, 0.72, 1.55, 0.22, 2.10, 0.0, 2.7, 0],
      'FR.z': [0, 0, 0.55, 0.06, 0.95, 0.14, 1.20, 0.60, 1.55, 0.62, 2.10, 0.30, 2.80, 0], 'FR.m': [0, 0, 0.5, 1.2, 0.95, 0.75, 1.20, -0.70, 1.55, 0.25, 2.1, 0.0, 2.8, 0], 'FR.p': [0, 0, 0.55, 1.1, 0.95, 0.0, 1.20, -1.25, 1.55, 0.45, 2.1, 0.0, 2.8, 0],
    }),
    guard: clip({ BY: [0, -0.12], NECKP: [0, -0.16], HEADP: [0, 0.12], EARP: [0, 0.8], JAW: [0, 0.35], TAILP: [0, 0.1], SCL: [0, 0.03], SCR: [0, 0.03] }),
  },
  special(q, a, v) {
    if (a === 'howl') { // cats do not howl: a rolling, head-low roar in the same slot
      // sinks behind the shoulders growling, then drives the open jaws forward, sweeps them across whoever is watching, and closes them on two rasping breaths
      const t = v.phase, inh = smooth(0, 0.13, t) * (1 - smooth(0.13, 0.24, t)), w = smooth(0.12, 0.25, t) * (1 - smooth(0.84, 1, t)), o = smooth(0.15, 0.22, t) * (1 - smooth(0.60, 0.80, t)) + 0.30 * smooth(0.82, 0.85, t) * (1 - smooth(0.88, 0.97, t)) + 0.22 * smooth(0, 0.06, t) * (1 - smooth(0.12, 0.16, t));
      const sweep = Math.sin((t - 0.24) * 6.2) * w, rasp = (Math.sin(q.time * 47) * 0.6 + Math.sin(q.time * 71)) * o, H = q.spec.H;
      q.add(Ch.BZ, (0.13 * w - 0.09 * inh) * H); q.add(Ch.BY, (-0.17 * w - 0.06 * inh) * H); q.add(Ch.PITCH, 0.03 * w); q.add(Ch.FLEX, 0.14 * inh - 0.10 * w); q.add(Ch.ROLL, -0.05 * sweep);
      q.add(Ch.NECKP, 0.24 * inh - 0.16 * w); q.add(Ch.NECKY, 0.24 * sweep); q.add(Ch.HEADP, -0.16 * inh + 0.40 * w + 0.012 * rasp); q.add(Ch.HEADR, 0.20 * sweep + 0.010 * rasp);
      q.add(Ch.JAW, 0.12 * inh + 1.12 * o + 0.02 * rasp); q.add(Ch.EARP, 1.0 * Math.max(w, inh)); q.add(Ch.LID, 0.34 * w); q.add(Ch.BREATH, 0.03 * inh - 0.025 * o);
      q.add(Ch.SCL, 0.045 * w); q.add(Ch.SCR, 0.045 * w); q.add(Ch.TAILY, 0.45 * Math.sin(q.time * 8.5) * w); q.add(Ch.TAILP, 0.25 * w);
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
