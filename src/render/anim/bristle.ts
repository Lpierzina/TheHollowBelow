import type { Object3D } from 'three';
import type { Animator } from './types';
import { Ch, Quadruped, clip, commonClips, commonSpecial, hopKeys, smooth, TAU, type Gait, type QuadSpec } from './quadruped';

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
  neckRest: 0, headRest: 0, eyeYaw: 0.63, wallZ: 0.34, climbHeight: 0.47, climbHug: 0.23, climbStride: 0.34, spring: 18, idleSway: 1.2, breath: 0.016, breathRate: 0.5,
  crouch: clip({ BY: [0, -0.10], NECKP: [0, -0.22], HEADP: [0, 0.16], EARP: [0, 0.3], PITCH: [0, -0.02] }),
  clips: {
    ...commonClips(plan),
    // a heavy animal's hop: short, square, nose tucked away under the plates, and down with a thump
    hop: clip({
      ...hopKeys,
      BY: [0, 0, 0.12, -0.12, 0.38, 0.20, 0.52, 0.15, 0.74, -0.17, 0.90, -0.13, 1, -0.08], PITCH: [0, 0, 0.10, -0.06, 0.34, 0.26, 0.55, 0.18, 0.76, -0.04, 1, 0], FLEX: [0, 0, 0.12, 0.24, 0.34, 0.02, 0.55, 0.12, 0.78, 0.34, 1, 0.14], ROLL: [0, 0, 0.36, 0.13, 0.76, -0.08, 1, 0],
      NECKP: [0, 0, 0.12, -0.16, 0.4, -0.18, 0.76, -0.16, 1, -0.10], HEADP: [0, 0, 0.4, 0, 0.76, 0.14, 1, 0.05], LID: [0, 0, 0.3, 0.3, 0.76, 0.6, 1, 0.2], 'F.p': [0.04, 0, 0.18, 0.5, 0.45, 0.30, 0.75, -0.15, 0.85, 0], 'H.p': [0.06, 0, 0.18, 0.3, 0.45, 0.3, 0.70, 0],
    }),
    // the toss: snout and claws go in low under the enemy, then hind legs, back and neck all straighten at once
    toss: clip({
      BZ: [0, 0, 0.72, -0.22, 0.98, 0.04, 1.40, 0.30, 1.9, 0.26, 2.4, 0.06, 3, 0], BY: [0, 0, 0.72, -0.14, 1.02, -0.10, 1.55, 0.22, 1.95, 0.18, 2.36, -0.12, 2.7, -0.02, 3, 0], PITCH: [0, 0, 0.72, -0.16, 1.02, -0.20, 1.55, 0.74, 1.95, 0.70, 2.36, -0.08, 2.7, -0.02, 3, 0],
      FLEX: [0, 0, 0.72, 0.36, 1.04, 0.26, 1.60, -0.40, 2.0, -0.26, 2.4, 0.18, 3, 0], ROLL: [0, 0, 0.8, 0.10, 1.5, -0.16, 2.0, -0.10, 2.5, 0.02, 3, 0], YAW: [0, 0, 0.8, -0.14, 1.5, 0.16, 2.1, 0.08, 3, 0], TWIST: [0, 0, 0.8, -0.12, 1.5, 0.20, 2.2, 0.04, 3, 0],
      NECKP: [0, 0, 0.72, -0.22, 1.04, -0.34, 1.50, 0.62, 1.9, 0.52, 2.36, -0.14, 2.8, 0, 3, 0], HEADP: [0, 0, 0.72, 0.14, 1.04, -0.10, 1.35, 0.40, 1.65, 0.62, 2.0, 0.40, 2.5, 0, 3, 0], HEADR: [0, 0, 0.8, 0.16, 1.5, -0.36, 2.0, -0.24, 2.6, 0, 3, 0], NECKY: [0, 0, 0.8, 0.12, 1.5, -0.14, 2.2, -0.04, 3, 0],
      JAW: [0, 0, 0.8, 0.40, 1.04, 0.15, 1.5, 0.85, 2.1, 0.5, 2.7, 0, 3, 0], EARP: [0, 0, 0.5, 0.8, 2.3, 0.6, 3, 0], LID: [0, 0, 0.9, 0.5, 1.4, 0.2, 3, 0], TAILP: [0, 0, 0.8, 0.45, 1.5, -0.15, 2.3, 0.4, 3, 0],
      'FR.w': [0.40, 0, 0.62, 1, 2.30, 1, 2.65, 0], 'FL.w': [0.52, 0, 0.74, 1, 2.22, 1, 2.60, 0], 'F.x': [0.4, 0, 1.0, -0.06, 1.5, 0.02, 2.3, 0.04, 2.6, 0], 'FR.y': [0.40, 0, 0.70, 0.12, 1.00, 0.05, 1.22, 0.55, 1.50, 1.42, 1.90, 1.24, 2.30, 0], 'FL.y': [0.52, 0, 0.76, 0.09, 1.04, 0.05, 1.28, 0.42, 1.56, 1.16, 1.90, 1.02, 2.22, 0],
      'FR.z': [0.40, 0, 0.70, 0.06, 1.00, 0.52, 1.24, 0.78, 1.50, 0.66, 1.90, 0.60, 2.30, 0.26, 2.65, 0.08], 'FL.z': [0.52, 0, 0.76, 0.06, 1.04, 0.44, 1.30, 0.70, 1.56, 0.62, 1.90, 0.58, 2.22, 0.36, 2.60, 0.14],
      'F.m': [0.40, 0, 0.70, 0.7, 1.00, -0.30, 1.50, -0.85, 1.95, -0.5, 2.25, 0], 'F.p': [0.40, 0, 0.55, 0.25, 0.75, 0.05, 1.00, -0.25, 1.25, -1.05, 1.55, -1.75, 1.95, -0.9, 2.25, 0],
    }),
    // the barrel: he drops his nose between his paws, shuts himself up in his plates and goes over twice before the feet come out again
    barrelTurn: clip({ SPIN: [0, 0, 0.70, 0, 1.0, -1.50, 2.0, -10.9, 2.34, -2 * TAU, 3, -2 * TAU] }),
    barrel: clip({
      BY: [0, 0, 0.35, 0.12, 0.66, 0.02, 0.82, 0.20, 0.98, 0, 2.00, 0, 2.11, 0.35, 2.18, 0.33, 2.42, -0.03, 2.65, -0.12, 3, 0], BZ: [0, 0, 0.45, -0.22, 0.8, 0, 2, 0, 2.3, 0.10, 3, 0], PITCH: [0, 0, 0.35, 0.20, 0.72, -0.10, 1.0, 0, 2.1, 0, 2.4, 0.06, 3, 0],
      FLEX: [0, 0, 0.35, 0.02, 0.72, 0.60, 1.0, 1.65, 2.02, 1.65, 2.36, 0.40, 2.7, 0.10, 3, 0], NECKP: [0, 0, 0.35, 0.18, 0.70, -0.50, 0.86, -1.20, 1.0, -2.05, 2.00, -2.05, 2.36, -0.24, 3, 0], HEADP: [0, 0, 0.35, 0.05, 0.72, -0.20, 1.0, -1.00, 2.00, -1.00, 2.36, 0, 3, 0],
      EARP: [0, 0, 0.5, 1.0, 2.2, 1.0, 3, 0], LID: [0, 0, 0.7, 0.9, 2.1, 0.9, 2.5, 0.1, 3, 0], TAILP: [0, 0, 0.35, 0.3, 0.9, -1.6, 1.8, -1.6, 2.1, 0.6, 3, 0], TAILC: [0.5, 0, 0.9, -0.2, 1.8, -0.2, 2.0, 0], ROLL: [0, 0, 1.0, 0.08, 1.5, -0.06, 2.0, 0.05, 2.4, 0],
      'A.w': [0.60, 0, 0.88, 1, 2.14, 1, 2.42, 0], 'A.y': [0.60, 0, 0.95, 0.34, 2.02, 0.34, 2.26, 0], 'F.z': [0.60, 0, 0.95, -0.22, 2.02, -0.22, 2.30, 0.1], 'H.z': [0.60, 0, 0.95, 0.24, 2.02, 0.24, 2.30, 0.02], 'F.x': [0.6, 0, 1, -0.08, 2, -0.08, 2.3, 0], 'H.x': [0.6, 0, 1, -0.06, 2, -0.06, 2.3, 0],
      'F.m': [0.60, 0, 0.95, 1.3, 2.02, 1.3, 2.30, 0], 'F.p': [0.60, 0, 0.95, 1.8, 2.02, 1.8, 2.30, 0], 'H.m': [0.60, 0, 0.95, 0.4, 2.02, 0.4, 2.26, 0], 'H.p': [0.60, 0, 0.95, 1.2, 2.02, 1.2, 2.26, 0],
    }, { body: true }),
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
  special(q, a, v) {
    if (a !== 'barrel') return commonSpecial(q, a, v);
    const x = v.phase, H = q.spec.H, w = smooth(0.78, 1, x) * (1 - smooth(2.04, 2.28, x));
    q.play(q.spec.clips.barrelTurn, x);
    for (let i = 0; i <= Ch.HEADR; i++) q.C[i] *= 1 - w; // nothing of the gallop is left in the ball
    // the rolled-up body is a lopsided ball: turn it about its own middle and carry it as high as the side that is underneath
    const t = q.C[Ch.SPIN], s = Math.sin(t), c = Math.cos(t);
    q.add(Ch.BY, w * H * (0.030 - 0.050 * Math.cos(2 * t) + 0.034 * Math.sin(2 * t) - 0.110 * c - 0.035 * s)); q.add(Ch.BZ, w * H * (0.110 * s - 0.035 * c));
    q.play(q.spec.clips.barrel, x);
    return true;
  },
  idle(q, v, w) {
    // nose always working
    q.add(Ch.HEADP, 0.035 * Math.max(0, Math.sin(q.time * 13)) * w * (Math.sin(q.time * 0.7) > 0.2 ? 1 : 0));
    q.add(Ch.NECKP, 0.05 * Math.sin(q.time * 0.5) * w * (1 - v.alert));
  },
};

export function createBristleAnimator(root: Object3D): Animator { return new Quadruped(root, SPEC, 37); }
