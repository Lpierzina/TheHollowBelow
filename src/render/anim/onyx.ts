import type { Object3D } from 'three';
import type { Animator } from './types';
import { Ch, Quadruped, clip, commonClips, commonSpecial, hopKeys, smooth, TAU, type Gait, type QuadSpec } from './quadruped';

// Onyx, black panther: weight carried low between rolling shoulder blades, head level as if on rails.
const walk: Gait = {
  fall: [0.24, 0.74, 0, 0.5], duty: 0.63, s0: 0.42, s1: 0.33, liftF: 0.075, liftH: 0.050,
  bob1: 0, bob1p: 0, bob2: 0.006, bob2p: 0.07, pitch1: 0, pitch1p: 0, pitch2: 0.010, pitch2p: 0.20, flex1: 0, flex1p: 0,
  roll: 0.060, rollp: 0.82, sway: 0.026, bend: 0.135, bendp: 0.02, nod2: 0.045, nod2p: 0.34, twist: 0.095, twistp: 0.55, flick: 0.30, neck: -0.25, head: 0.20, body: -0.048, tail: -0.02, tailc: -0.015,
};
const trot: Gait = {
  fall: [0.5, 0, 0, 0.5], duty: 0.48, s0: 0.58, s1: 0.255, liftF: 0.10, liftH: 0.070,
  bob1: 0, bob1p: 0, bob2: 0.011, bob2p: 0.46, pitch1: 0, pitch1p: 0, pitch2: 0.008, pitch2p: 0.1, flex1: 0, flex1p: 0,
  roll: 0.040, rollp: 0.8, sway: 0.012, bend: 0.085, bendp: 0.0, nod2: 0.030, nod2p: 0.62, twist: 0.06, twistp: 0.5, flick: 0.20, neck: -0.24, head: 0.18, body: -0.056, tail: 0.10, tailc: -0.05,
};
const gallop: Gait = {
  fall: [0.55, 0.45, 0.0, 0.10], duty: 0.24, s0: 1.08, s1: 0.275, liftF: 0.17, liftH: 0.09,
  bob1: 0.036, bob1p: 0.90, bob2: 0.016, bob2p: 0.40, pitch1: 0.115, pitch1p: 0.33, pitch2: 0, pitch2p: 0, flex1: 0.54, flex1p: 0.93,
  roll: 0.03, rollp: 0.1, sway: 0.004, bend: 0.04, bendp: 0.2, nod1: 0.075, nod1p: 0.06, neck: -0.26, head: 0.12, body: -0.056, tail: 0.34, tailc: -0.085,
};
const plan = { cy: 0.809, lie: 0.185, sitDrop: -0.320, sitPitch: 0.84, restDrop: -0.470 };
const common = commonClips(plan);
const SPEC: QuadSpec = {
  H: 0.72, gaits: [walk, trot, gallop], v1: 2.1, v2: 4.4, maxReach: 0.64,
  surge: 1.8, supple: 1.45,
  scapRise: 0.060, scapSwing: 0.022, headSize: 1.07, neckLen: 0.86, lope: 0.58, jawOpen: 0.66,
  tail: { k: 8.5, z: 0.36, pitch: 0.0, curl: 0.03, sway: 0.13, swayRate: 1.05, inertia: 0.95 },
  neckRest: -0.02, headRest: 0, eyeYaw: 0.44, wallZ: 0.39, climbHeight: 0.86, climbHug: 0.305, climbStride: 0.54, spring: 13, idleSway: 0.8, breath: 0.012, breathRate: 0.33,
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
    // up like a startled cat: back arched, tail bristling, one forepaw held ready, and down again flat behind the shoulder blades
    hop: clip({
      ...hopKeys,
      BY: [0, 0, 0.09, -0.16, 0.36, 0.30, 0.55, 0.20, 0.80, -0.27, 0.92, -0.24, 1, -0.16], PITCH: [0, 0, 0.08, -0.06, 0.32, 0.32, 0.55, 0.24, 0.80, 0.02, 1, 0.01], FLEX: [0, 0, 0.10, 0.26, 0.34, 0.36, 0.58, 0.34, 0.82, 0.12, 1, 0.08], NECKP: [0, 0, 0.10, -0.06, 0.4, -0.22, 0.80, -0.26, 1, -0.16], HEADP: [0, 0, 0.4, 0.16, 0.8, 0.24, 1, 0.12],
      EARP: [0, 0, 0.16, 1.0, 1, 0.8], JAW: [0, 0, 0.2, 0.85, 0.75, 0.80, 1, 0.35], LID: [0, 0, 0.3, 0.25, 1, 0.2], TAILP: [0, 0, 0.25, 0.30, 0.6, 1.0, 1, 0.5], TAILY: [0, 0, 0.35, 0.30, 0.8, -0.40, 1, -0.2], SCL: [0.6, 0, 0.82, 0.05, 1, 0.04], SCR: [0.6, 0, 0.82, 0.05, 1, 0.04],
      'FR.y': [0.04, 0, 0.32, 0.52, 0.55, 0.48, 0.85, 0], 'FR.z': [0.04, 0, 0.14, 0.12, 0.40, 0.34, 0.60, 0.40, 0.85, 0.20, 1, 0.10], 'FR.m': [0.04, 0, 0.2, 0.9, 0.5, 0.2, 0.85, 0], 'FR.p': [0.04, 0, 0.2, 1.2, 0.5, -0.3, 0.85, 0], 'HL.y': [0.06, 0, 0.36, 0.26, 0.56, 0.18, 0.72, 0], 'HR.y': [0.06, 0, 0.36, 0.24, 0.56, 0.15, 0.75, 0],
    }),
    // two rakes from half off the ground: up on the haunches, one forepaw hooks down across, the shoulders roll over and the other follows from its own side
    rake: clip({
      BZ: [0, 0, 0.7, -0.16, 1.06, 0.08, 1.30, 0.02, 1.56, 0.14, 1.9, 0.12, 2.4, 0.05, 3, 0], BY: [0, 0, 0.6, -0.16, 0.95, 0.09, 1.20, 0.03, 1.42, 0.08, 1.70, -0.02, 2.05, -0.15, 2.5, -0.06, 3, 0], BX: [0, 0, 0.8, 0.07, 1.16, -0.02, 1.34, -0.07, 1.68, 0.03, 2.4, 0, 3, 0],
      PITCH: [0, 0, 0.55, 0.02, 0.92, 0.40, 1.20, 0.25, 1.42, 0.36, 1.72, 0.12, 2.05, -0.10, 2.5, -0.04, 3, 0], FLEX: [0, 0, 0.6, 0.22, 0.95, -0.16, 1.22, 0.10, 1.42, -0.14, 1.72, 0.18, 2.3, 0.10, 3, 0],
      ROLL: [0, 0, 0.82, -0.22, 1.16, 0.14, 1.36, 0.22, 1.68, -0.15, 2.2, -0.04, 3, 0], YAW: [0, 0, 0.84, -0.24, 1.18, 0.24, 1.34, 0.26, 1.68, -0.26, 2.1, -0.14, 3, 0], TWIST: [0, 0, 0.84, -0.24, 1.18, 0.26, 1.34, 0.24, 1.68, -0.28, 2.3, -0.06, 3, 0],
      NECKP: [0, 0, 0.8, -0.10, 1.15, -0.20, 1.36, -0.08, 1.65, -0.22, 2.1, -0.12, 3, 0], HEADP: [0, 0, 0.8, 0.08, 1.15, 0.20, 1.65, 0.20, 2.3, 0.08, 3, 0], NECKY: [0, 0, 0.8, 0.22, 1.16, -0.18, 1.34, -0.24, 1.66, 0.20, 2.2, 0.08, 3, 0], HEADR: [0, 0, 0.8, 0.14, 1.16, -0.20, 1.36, -0.16, 1.66, 0.20, 2.4, 0, 3, 0],
      EARP: [0, 0, 0.4, 0.95, 2.3, 0.85, 3, 0], JAW: [0, 0, 0.6, 0.65, 1.0, 1.0, 1.24, 0.55, 1.5, 1.0, 1.9, 0.75, 2.6, 0.15, 3, 0], LID: [0, 0, 0.6, 0.30, 2.2, 0.30, 3, 0], TAILY: [0, 0, 0.84, 0.35, 1.2, -0.45, 1.36, -0.40, 1.7, 0.50, 2.4, 0.05, 3, 0], TAILP: [0, 0, 1.0, 0.35, 2.0, 0.30, 3, 0], SCR: [0, 0, 0.8, 0.05, 1.2, 0.01, 2.0, 0.02, 2.6, 0], SCL: [0, 0, 1.36, 0.05, 1.7, 0.01, 2.6, 0],
      'FR.w': [0, 0, 0.40, 1, 2.14, 1, 2.70, 0], 'FR.x': [0, 0, 0.55, 0.18, 0.84, 0.36, 1.00, 0.18, 1.22, -0.42, 1.45, -0.10, 1.8, 0.04, 2.70, 0], 'FR.y': [0, 0, 0.55, 0.50, 0.84, 1.02, 1.00, 0.92, 1.22, 0.40, 1.40, 0.36, 1.80, 0.20, 2.12, 0, 2.7, 0],
      'FR.z': [0, 0, 0.55, 0.08, 0.84, 0.20, 1.02, 0.72, 1.22, 0.68, 1.45, 0.26, 1.80, 0.24, 2.12, 0.30, 2.70, 0.08], 'FR.m': [0, 0, 0.5, 1.2, 0.84, 0.75, 1.02, -0.70, 1.22, 0.25, 1.45, 1.0, 1.80, 0.6, 2.1, 0.0, 2.7, 0], 'FR.p': [0, 0, 0.55, 1.1, 0.84, 0.0, 1.02, -1.25, 1.22, 0.45, 1.45, 1.2, 1.80, 0.6, 2.1, 0.0, 2.7, 0],
      'FL.w': [0.74, 0, 0.94, 1, 2.05, 1, 2.60, 0], 'FL.x': [0.74, 0, 1.00, 0.06, 1.34, 0.34, 1.50, 0.18, 1.72, -0.42, 2.05, -0.16, 2.60, 0], 'FL.y': [0.74, 0, 1.00, 0.34, 1.34, 0.98, 1.50, 0.90, 1.72, 0.34, 2.05, 0, 2.6, 0],
      'FL.z': [0.74, 0, 1.00, 0.10, 1.34, 0.22, 1.52, 0.74, 1.72, 0.70, 2.05, 0.40, 2.60, 0.12], 'FL.m': [0.74, 0.2, 1.00, 1.2, 1.34, 0.75, 1.52, -0.70, 1.72, 0.25, 2.05, 0, 2.6, 0], 'FL.p': [0.74, 0.4, 1.00, 1.4, 1.34, 0.0, 1.52, -1.25, 1.72, 0.45, 2.05, 0, 2.6, 0],
    }),
    // the whirl: wound up low with the eyes still on the enemy, she comes round once on her hind legs behind one long flat swipe and lands facing where she began
    whirlTurn: clip({ YAW: [0, 0, 0.3, -0.12, 0.76, -0.70, 1.0, 0.12, 1.5, 2.95, 2.0, 5.10, 2.42, TAU, 3, TAU] }),
    whirl: clip({
      BY: [0, 0, 0.74, -0.27, 1.04, 0.00, 1.45, 0.06, 1.95, 0.01, 2.34, -0.21, 2.65, -0.06, 3, 0], PITCH: [0, 0, 0.74, -0.05, 1.04, 0.42, 1.55, 0.44, 1.95, 0.24, 2.30, -0.09, 2.65, -0.02, 3, 0], FLEX: [0, 0, 0.74, 0.38, 1.08, -0.18, 1.6, 0.04, 2.3, 0.26, 3, 0],
      ROLL: [0, 0, 0.74, 0.14, 1.12, -0.24, 1.8, -0.18, 2.34, 0.06, 3, 0], BEND: [0, 0, 0.74, -0.28, 1.08, 0.06, 1.5, 0.34, 2.05, 0.18, 2.5, 0], TWIST: [0, 0, 0.76, -0.20, 1.08, 0.24, 1.7, 0.10, 2.4, 0],
      NECKP: [0, 0, 0.74, -0.06, 1.1, -0.16, 2.3, -0.20, 3, 0], HEADP: [0, 0, 0.74, 0.16, 1.1, 0.14, 2.3, 0.16, 3, 0], NECKY: [0, 0, 0.74, 0.48, 1.0, 0.02, 1.4, 0.46, 2.0, 0.42, 2.45, 0], HEADY: [0, 0, 0.74, 0.26, 1.0, 0.0, 1.4, 0.32, 2.0, 0.28, 2.45, 0], HEADR: [0, 0, 0.74, -0.08, 1.2, 0.18, 2.0, 0.12, 2.5, 0],
      EARP: [0, 0, 0.4, 0.95, 2.3, 0.90, 3, 0], JAW: [0, 0, 0.5, 0.35, 0.95, 1.0, 1.7, 0.85, 2.5, 0.2, 3, 0], LID: [0, 0, 0.6, 0.30, 2.2, 0.30, 3, 0], TAILY: [0, 0, 0.74, -0.45, 1.0, 0.30, 1.3, 1.00, 1.85, 1.10, 2.25, 0.10, 2.5, -0.45, 3, 0], TAILP: [0, 0, 0.74, 0.28, 1.2, 0.45, 2.0, 0.40, 3, 0], SCL: [0, 0, 0.7, 0.05, 1.1, 0.01, 2.3, 0.04, 3, 0], SCR: [0, 0, 0.7, 0.05, 1.1, 0.01, 2.3, 0.04, 3, 0],
      'FR.w': [0.34, 0, 0.56, 1, 2.30, 1, 2.62, 0], 'FR.x': [0.34, 0, 0.78, 0.36, 1.00, 0.34, 1.25, 0.02, 1.65, -0.26, 2.05, -0.06, 2.3, 0.02], 'FR.y': [0.34, 0, 0.50, 0.30, 0.78, 0.56, 1.00, 0.52, 1.25, 0.36, 1.65, 0.24, 2.05, 0.16, 2.30, 0], 'FR.z': [0.34, 0, 0.78, 0.14, 1.00, 0.66, 1.25, 0.84, 1.65, 0.60, 2.05, 0.24, 2.30, 0.10],
      'FR.m': [0.34, 0, 0.60, 1.1, 0.80, 0.7, 1.00, -0.55, 1.25, -0.30, 1.65, 0.4, 2.05, 0.5, 2.30, 0], 'FR.p': [0.34, 0, 0.60, 0.7, 0.80, 0.1, 1.00, -1.10, 1.25, -0.60, 1.65, 0.6, 2.05, 0.5, 2.30, 0],
      'FL.w': [0.80, 0, 0.98, 1, 2.20, 1, 2.52, 0], 'FL.x': [0.80, 0, 1.2, 0.10, 1.9, 0.08, 2.2, 0.03], 'FL.y': [0.80, 0, 1.10, 0.32, 1.60, 0.34, 1.95, 0.16, 2.20, 0], 'FL.z': [0.80, 0, 1.10, 0.20, 1.60, 0.30, 2.2, 0.16], 'FL.m': [0.80, 0.2, 1.10, 1.3, 1.60, 0.9, 2.2, 0], 'FL.p': [0.80, 0.4, 1.10, 1.6, 1.60, 1.1, 2.2, 0],
    }, { body: true }),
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
    if (a === 'whirl') {
      const x = v.phase, H = q.spec.H, k = q.flip ? -1 : 1;
      q.play(q.spec.clips.whirlTurn, x, 1, q.flip);
      const th = q.C[Ch.YAW], r = 0.37 * H, pz = -0.77 * H, w = smooth(0.80, 0.96, x) * (1 - smooth(2.25, 2.55, x)); // the body swings about a point between her hind feet
      q.add(Ch.BX, r * Math.sin(th)); q.add(Ch.BZ, r * (Math.cos(th) - 1));
      q.play(q.spec.clips.whirl, x, 1, q.flip);
      for (let i = 2; i < 4; i++) { // hind paws come round in three quick steps each, the inner one first
        const L = q.legs[i], ph = 3 * th + (L.side === k ? Math.PI : 0), at = th - 0.27 * Math.sin(ph), up = Math.max(0, -Math.cos(ph)), hx = L.hx * 1.25, dz = L.hz - pz;
        q.setFoot(i, w, hx * Math.cos(at) + dz * Math.sin(at) - L.hx, 0.10 * H * up, pz + dz * Math.cos(at) - hx * Math.sin(at) - L.hz, 0.4 * up, 0.6 * up, false, at);
      }
      return true;
    }
    return commonSpecial(q, a, v);
  },
  air(q, v) {
    const H = q.spec.H, d = v.extra.drop ?? 0, C = q.C;
    if (d > 0) { // down from an edge: stretched out behind the push, gathered over the top, then forepaws first with the whole body behind them
      const st = 1 - smooth(0, 0.40, d), re = smooth(0.40, 0.86, d), ga = Math.max(0, 1 - st - re), way = Math.atan2(v.vy, Math.max(Math.hypot(v.vx, v.vz), 2.4));
      C[Ch.PITCH] += Math.max(-0.74, Math.min(0.12, way * 0.66)); C[Ch.BY] += 0.05 * H; C[Ch.FLEX] += -0.46 * st + 0.30 * ga - 0.06 * re; C[Ch.NECKP] += -0.10 * st + 0.10 * re; C[Ch.HEADP] += -0.10 * st + 0.05 * re;
      C[Ch.TAILP] += 0.10 * st + 0.42 * ga + 0.74 * re; C[Ch.TAILC] += -0.07; C[Ch.TAILY] += 0.10 * Math.sin(d * 7); C[Ch.EARP] += 0.20; C[Ch.SCL] += 0.02 * re; C[Ch.SCR] += 0.02 * re;
      for (let i = 0; i < 2; i++) {
        const s = i ? 0.05 : -0.05, out = (i ? -1 : 1) * 0.05 * H; // one forepaw is always ahead of the other
        q.setFoot(i, 1, out, (0.20 * st + 0.24 * ga + 0.07 * re) * H, (0.34 * st + 0.20 * ga + 0.40 * re + s) * H, 0.5 * st + 1.15 * ga - 0.20 * re, 0.8 * st + 1.5 * ga - 0.30 * re, true);
        q.setFoot(i + 2, 1, out * 0.6, (-0.02 * st + 0.20 * ga + 0.27 * re) * H, (-0.66 * st - 0.10 * ga + 0.12 * re - s) * H, 1.0 * st + 0.45 * ga + 0.20 * re, 1.6 * st + 0.95 * ga + 0.60 * re, true);
      }
      return;
    }
    const up = smooth(0, 4.2, v.vy), dn = smooth(0, 5.5, -v.vy), mid = 1 - Math.max(up, dn), far = smooth(6, 9.5, Math.hypot(v.vx, v.vz)), deep = smooth(5.5, 11, -v.vy);
    C[Ch.PITCH] += 0.40 * up - 0.36 * dn + 0.03 * mid - 0.22 * deep; C[Ch.FLEX] += -0.50 * up + (0.26 - 0.46 * far) * mid + 0.10 * dn + 0.12 * deep; C[Ch.BY] += 0.05 * H;
    C[Ch.NECKP] += -0.14 * up - 0.10 * mid + 0.20 * dn + 0.14 * deep; C[Ch.HEADP] += -0.12 * up + 0.10 * dn; C[Ch.TAILP] += 0.12 * up + 0.34 * mid + 0.70 * dn; C[Ch.TAILC] += -0.07; C[Ch.EARP] += 0.16;
    for (let i = 0; i < 2; i++) {
      const s = i ? 0.04 : -0.04;
      q.setFoot(i, 1, 0, (0.27 * up + (0.24 - 0.04 * far) * mid + 0.02 * dn) * H, (0.34 * up + (0.12 + 0.30 * far) * mid + 0.38 * dn + s) * H, 1.25 * up + (1.45 - 0.9 * far) * mid - 0.22 * dn, 1.6 * up + (1.8 - 0.9 * far) * mid - 0.10 * dn, true);
      q.setFoot(i + 2, 1, 0, (0.02 * up + (0.22 - 0.10 * far) * mid + 0.18 * dn) * H, (-0.62 * up + (-0.04 - 0.42 * far) * mid + 0.24 * dn - s) * H, 1.0 * up + (0.35 + 0.45 * far) * mid - 0.1 * dn, 1.6 * up + (0.8 + 0.6 * far) * mid + 0.3 * dn, true);
    }
  },
  idle(q, v, w) {
    // the tail tip never quite rests
    q.add(Ch.TAILY, 0.05 * Math.sin(q.time * 2.6) * (0.4 + 0.6 * v.alert) * w);
    q.add(Ch.TAILC, 0.05 * Math.sin(q.time * 1.3 + 0.8) * w);
    q.add(Ch.LID, 0.10 * w * (1 - v.alert));
  },
};

export function createOnyxAnimator(root: Object3D): Animator { return new Quadruped(root, SPEC, 23); }
