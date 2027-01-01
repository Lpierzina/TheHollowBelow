import type { Object3D } from 'three';
import type { ActorView, Animator } from './types';
import { CRAWL_GAP, GAP } from '../../sim/fury';
import { SPADE } from '../../data/companions';
import { FEEL } from '../crawl';
import { Ch, Quadruped, clamp, clip, commonClips, commonSpecial, hopKeys, mix, smooth, TAU, type Gait, type QuadSpec } from './quadruped';

// Bristle, stoneback badger: a low, broad wedge on short legs. The head goes along just over the ground, the back is arched and the rump is the
// highest part of him. He waddles when he walks, toes in and the whole body rolling; trots in short quick steps; and when he must be quick he
// bounds, forepaws together, hind paws together, the back closing and opening like a spring and the rump bobbing up behind.
const walk: Gait = {
  fall: [0.25, 0.75, 0, 0.5], duty: 0.64, s0: 0.25, s1: 0.27, liftF: 0.046, liftH: 0.036,
  bob1: 0, bob1p: 0, bob2: 0.008, bob2p: 0.07, pitch1: 0, pitch1p: 0, pitch2: 0.022, pitch2p: 0.20, flex1: 0, flex1p: 0,
  roll: 0.125, rollp: 0.84, sway: 0.022, bend: 0.18, bendp: 0.02, twist: 0.10, twistp: 0.10, nod2: 0.035, nod2p: 0.22, track: 0.12, arch: 0.10, rump: 0.045, neck: -0.20, head: 0.05, body: -0.018, tail: 0.05,
};
const trot: Gait = {
  fall: [0.5, 0.0, 0, 0.5], duty: 0.50, s0: 0.34, s1: 0.155, liftF: 0.056, liftH: 0.046,
  bob1: 0, bob1p: 0, bob2: 0.014, bob2p: 0.46, pitch1: 0, pitch1p: 0, pitch2: 0.026, pitch2p: 0.1, flex1: 0, flex1p: 0,
  roll: 0.095, rollp: 0.8, sway: 0.016, bend: 0.13, bendp: 0.0, twist: 0.08, twistp: 0.05, nod2: 0.03, nod2p: 0.3, track: 0.16, arch: 0.13, rump: 0.055, neck: -0.17, head: 0.05, body: -0.022, tail: 0.18,
};
const bound: Gait = {
  fall: [0.50, 0.45, 0.0, 0.045], duty: 0.205, s0: 0.62, s1: 0.185, liftF: 0.085, liftH: 0.07,
  bob1: 0.040, bob1p: 0.86, bob2: 0.012, bob2p: 0.40, pitch1: 0.27, pitch1p: 0.33, pitch2: 0, pitch2p: 0, flex1: 0.58, flex1p: 0.93,
  roll: 0.055, rollp: 0.1, sway: 0.008, bend: 0.05, bendp: 0.2, arch: 0.16, rump: 0.03, neck: -0.10, head: 0.03, body: -0.012, tail: 0.38, flick: 0.2, track: 0.1,
};
const plan = { cy: 0.606, lie: 0.36, sitDrop: -0.165, sitPitch: 0.62, restDrop: -0.21 };
/** What he does with every beat, counted from 0: claws of one side, claws of the other, teeth. */
const blow = (i: number): number => (i < 0 ? 2 : i % 3);

/** All over somebody far too big for him: flat on the hide and the paws scrabbling for hold, from one bite to the next. The root goes with the skin, `y` is out of it. */
function swarm(q: Quadruped, v: ActorView): void {
  const C = q.C, H = q.spec.H, e = v.extra, t = e.rideT ?? 0, n = e.crawlN ?? 0, D = Math.min(e.crawlD ?? 0.36, 0.62), land = Math.exp(-t * 10), b = (t - 0.1) / CRAWL_GAP, i = Math.round(b), d = (b - i) * CRAWL_GAP, u = n - Math.floor(n), go = Math.sin(Math.PI * u), c = TAU * n * 0.5;
  const kind = blow(i), near = Math.max(0, 1 - Math.abs(d) / 0.1), bite = kind === 2 ? near * near * (3 - 2 * near) : 0, side = kind === 2 ? 0 : kind === 0 ? 1 : -1, f = e.cf ?? 0, h = e.ch ?? 0, tear = bite * Math.sin(t * 46);
  C[Ch.BY] = H * (-0.20 - 0.05 * land - 0.05 * bite + 0.05 * go); C[Ch.PITCH] = clamp((f - h) * 1.6, -0.35, 0.35) - 0.10 * bite + 0.06 * go; C[Ch.FLEX] = clamp(-(f + h) * 2.2, -0.25, 0.85) + 0.22 * Math.cos(TAU * u) * (D > 0.5 ? 1.4 : 1); C[Ch.BX] = 0;
  C[Ch.ROLL] = 0.13 * Math.sin(c) + 0.15 * side * near; C[Ch.BEND] = 0.22 * Math.sin(c + 0.6) - 0.12 * side * near; C[Ch.TWIST] += 0.16 * Math.sin(c) + 0.12 * tear; C[Ch.YAW] = 0.10 * tear;
  C[Ch.NECKP] = 0.10 + clamp(f * 1.4, -0.5, 0.2) - 0.62 * bite + 0.10 * go; C[Ch.HEADP] = 0.10 - 0.30 * bite; C[Ch.HEADR] = 0.42 * tear; C[Ch.NECKY] = 0.20 * tear - 0.22 * side * near; C[Ch.JAW] = kind === 2 ? (d < 0 ? 1 : 0.12 + 0.5 * smooth(0.05, 0.12, d)) : 0.55; C[Ch.EARP] = 0.95; C[Ch.LID] = 0.28 + 0.3 * bite;
  C[Ch.TAILP] = 0.9 + 0.3 * Math.sin(c * 2); C[Ch.TAILY] = 0.4 * Math.sin(c); C[Ch.HANG] = 0;
  for (let k = 0; k < 4; k++) { // one step for every scuttle, the paws of one corner and the other in turns
    const L = q.legs[k], o = (k === 0 || k === 3 ? 0 : 0.5), a = u - o, sw = a >= 0 && a < 0.5, s = sw ? a * 2 : ((a + 1) % 1 - 0.5) * 2, z = (sw ? mix(-0.25, 0.25, s * s * (3 - 2 * s)) : mix(0.25, -0.25, s)) * D, lift = sw ? Math.sin(Math.PI * s) * 0.15 * H * Math.min(1, go * 2) : 0;
    const Z = L.hz + z - q.spec.H * 0.02, r = Z / FEEL, drop = clamp((Z > 0 ? f : h) * r * r, -0.20, 0.10), rake = L.front && L.side === side ? smooth(0.115, 0.05, Math.abs(d)) : 0;
    q.setFoot(k, 1, L.side * (L.front ? 0.17 : 0.15) * H, drop + lift, z - 0.02 * H, sw ? 0.8 * Math.sin(Math.PI * s) : 0.1, (sw ? 0.9 * Math.sin(Math.PI * s) : 0) - clamp(drop * 2, -0.5, 0.2));
    if (rake > 0) { const w = smooth(-0.06, 0.06, d); q.setFoot(k, rake, L.side * mix(0.34, -0.02, w) * H, (mix(0.48, 0.02, w)) * H + drop, mix(0.44, 0.10, w) * H, mix(0.9, 0.2, w), mix(0.1, 0.9, w)); }
    L.load = sw ? 0 : 1; L.swing = false; L.done = true; L.yaw = 0;
  }
}

/** A storm of small blows, seconds: claws left, claws right, and the teeth; the hind paws carry him round whoever it is. */
function rage(q: Quadruped, t: number): boolean {
  const H = q.spec.H, b = (t - 0.06) / GAP, i = Math.round(b), d = (b - i) * GAP, on = smooth(-0.05, 0.08, t), kind = blow(i), near = Math.max(0, 1 - Math.abs(d) / (GAP * 0.55)), k = near * near * (3 - 2 * near), bite = kind === 2 ? k : 0, side = kind === 2 ? 0 : kind === 0 ? 1 : -1, cut = smooth(-0.05, 0.05, d), tear = bite * Math.sin(t * 50), s = side * k;
  q.add(Ch.PITCH, on * (0.30 - 0.34 * bite)); q.add(Ch.BY, H * on * (-0.02 - 0.12 * bite)); q.add(Ch.BZ, H * on * (-0.02 + 0.30 * bite + 0.10 * Math.abs(s))); q.add(Ch.FLEX, on * (0.20 - 0.34 * bite)); q.add(Ch.ROLL, on * (0.20 * s * (1 - 2 * cut) + 0.08 * tear)); q.add(Ch.YAW, on * (0.26 * s * (1 - 2 * cut) + 0.10 * tear)); q.add(Ch.TWIST, on * (0.22 * s * (1 - 2 * cut) + 0.14 * tear)); q.add(Ch.BX, H * on * 0.05 * s);
  q.add(Ch.NECKP, on * (0.06 - 0.24 * bite)); q.add(Ch.HEADP, on * (-0.06 + 0.10 * bite)); q.add(Ch.HEADR, on * 0.55 * tear); q.add(Ch.NECKY, on * (0.24 * tear - 0.10 * s)); q.add(Ch.JAW, on * (kind === 2 ? (d < 0 ? 1 : 0.08 + 0.6 * smooth(0.05, 0.09, d)) : 0.6)); q.add(Ch.EARP, on * 0.95); q.add(Ch.LID, on * (0.2 + 0.35 * bite)); q.add(Ch.TAILP, on * 0.45);
  for (let f = 0; f < 2; f++) { // the one that strikes comes over and down; the other one is already on its way up
    const S = f ? -1 : 1, mine = side === S ? k : 0, w = mine * cut, y = mix(0.34, mix(0.72, 0.16, cut), mine), z = mix(0.22, mix(0.34, 0.52, 4 * cut * (1 - cut)), mine); q.setFoot(f, on, S * (mine ? mix(0.16, -0.24, cut) * mine : 0.02) * H, (bite ? mix(y, 0.40, bite) : y) * H, (bite ? mix(z, 0.52, bite) : z) * H, mix(0.9, mix(0.6, 0.1, cut), mine) * (1 - bite), mix(0.8, mix(-0.9, 0.7, cut), mine) * (1 - bite) - 0.5 * bite, false, 0); void w;
  }
  return true;
}

/** The way a badger digs: nose down the hole and rump in the air, short broad strokes with one forepaw after the other so fast they blur; then the hind paws throw it all out behind him. */
function dig(q: Quadruped, t: number): boolean {
  const H = q.spec.H, r = 2.5, on = smooth(0, 0.22, t), c = t % SPADE.cycle, out = smooth(SPADE.kick - 0.08, SPADE.kick + 0.05, c) * (1 - smooth(SPADE.cycle - 0.09, SPADE.cycle, c)), d = on * (1 - out), K = on * out, w = t * TAU * r, s = Math.sin(w), p2 = Math.sin(2 * w + 0.7), e = (c - SPADE.kick) / (SPADE.cycle - SPADE.kick);
  q.add(Ch.PITCH, -0.34 * d - 0.12 * K); q.add(Ch.BY, H * (-0.10 * d - 0.08 * K + 0.014 * p2 * d)); q.add(Ch.BZ, H * (0.10 * d + 0.02 * K + 0.025 * p2 * d)); q.add(Ch.FLEX, 0.34 * d + 0.22 * K); q.add(Ch.ROLL, 0.11 * s * d); q.add(Ch.YAW, 0.09 * s * d); q.add(Ch.TWIST, 0.16 * s * d); q.add(Ch.BX, 0.022 * s * H * d);
  q.add(Ch.NECKP, -0.52 * d - 0.20 * K + 0.06 * p2 * d); q.add(Ch.HEADP, 0.06 * d + 0.10 * K - 0.05 * p2 * d); q.add(Ch.NECKY, 0.12 * Math.sin(t * 3.1) * d); q.add(Ch.EARP, 0.55 * on); q.add(Ch.LID, 0.45 * d + 0.25 * K); q.add(Ch.TAILP, 0.45 * on); q.add(Ch.TAILY, 0.16 * s * on);
  for (let i = 0; i < 2; i++) {
    const u = ((t * r + i * 0.5) % 1), S = i ? -1 : 1, up = u < 0.34, a = up ? u / 0.34 : (u - 0.34) / 0.66, pull = up ? 0 : smooth(0, 1, a), z = up ? mix(-0.20, 0.46, smooth(0, 1, a)) : mix(0.46, -0.20, pull), y = up ? 0.17 * Math.sin(Math.PI * a) + 0.03 : 0.03 * (1 - Math.sin(Math.PI * pull));
    q.setFoot(i, d, S * (-0.06 + 0.07 * Math.sin(Math.PI * pull)) * H, y * H, z * H, up ? 1.0 * Math.sin(Math.PI * a) - 0.3 * a : -0.3 + 1.0 * pull, up ? 1.1 * (1 - a) - 0.5 * a : mix(-0.5, 1.1, pull));
    q.setFoot(i, K, S * 0.04 * H, 0, 0.20 * H);
    // two kicks with either hind paw, close to the ground and far back
    const g = clamp(e * 2 - i * 0.42, 0, 1.6) % 1, k = K * (e * 2 - i * 0.42 > 0 && e < 0.94 ? 1 : 0), z2 = g < 0.4 ? mix(0.02, 0.34, smooth(0, 0.4, g)) : mix(0.34, -0.62, smooth(0.4, 0.86, g)), y2 = g < 0.4 ? 0.10 * Math.sin((g / 0.4) * Math.PI) : 0.22 * smooth(0.5, 0.9, g);
    q.setFoot(2 + i, d, S * 0.07 * H, 0, -0.10 * H); q.setFoot(2 + i, K, S * 0.06 * H, k * y2 * H, mix(-0.08, z2, k) * H, k * (g < 0.4 ? 0.2 : 0.9 * smooth(0.4, 0.9, g)), k * (g < 0.4 ? 0.3 : 1.5 * smooth(0.45, 0.9, g)));
  }
  return true;
}

const SPEC: QuadSpec = {
  H: 0.45, gaits: [walk, trot, bound], v1: 1.25, v2: 2.7, maxReach: 0.52,
  scapRise: 0.010, scapSwing: 0.005, jawOpen: 0.60,
  tail: { k: 17, z: 0.5, pitch: 0.0, curl: 0.0, sway: 0.06, swayRate: 1.9, inertia: 0.8 },
  neckRest: -0.09, headRest: 0.03, eyeYaw: 0.63, wallZ: 0.34, climbHeight: 0.47, climbHug: 0.23, climbStride: 0.34, spring: 18, idleSway: 1.2, breath: 0.016, breathRate: 0.5,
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
    // at somebody's throat: one flat bound, claws and teeth first
    rush: clip({
      PITCH: [0, 0.34, 0.45, 0.16, 1, 0.30], FLEX: [0, -0.34, 0.5, 0.05, 1, 0.30], BY: [0, 0.02, 1, 0.04], NECKP: [0, 0.02, 0.6, 0.10, 1, 0.16], HEADP: [0, 0.05, 1, 0.22], JAW: [0, 0.3, 0.6, 1, 1, 1], EARP: [0, 0.8, 1, 0.9], LID: [0, 0.2, 1, 0.3], TAILP: [0, 0.5, 1, 0.3], ROLL: [0, 0, 0.5, 0.08, 1, -0.04],
      'F.w': [0, 1], 'F.x': [0, 0, 1, 0.10], 'F.y': [0, 0.16, 0.5, 0.30, 1, 0.36], 'F.z': [0, 0.20, 0.5, 0.44, 1, 0.50], 'F.m': [0, 0.9, 0.5, 0.1, 1, -0.35], 'F.p': [0, 0.9, 0.5, -0.3, 1, -0.95],
      'H.w': [0, 1], 'H.y': [0, 0.02, 0.5, 0.12, 1, 0.06], 'H.z': [0, -0.62, 0.5, -0.20, 1, 0.26], 'H.m': [0, 0.9, 0.5, 0.5, 1, -0.1], 'H.p': [0, 1.4, 0.5, 0.9, 1, 0],
    }, { body: true }),
    // braced: wide stance, head tucked behind the claws, plates presented forward
    guard: clip({
      BY: [0, -0.15], PITCH: [0, -0.16], BZ: [0, -0.03], NECKP: [0, -0.42], HEADP: [0, -0.10], EARP: [0, 0.7], FLEX: [0, 0.34], LID: [0, 0.35],
      'A.w': [0, 1], 'F.x': [0, 0.08], 'H.x': [0, 0.06], 'F.z': [0, 0.10], 'H.z': [0, -0.08],
    }),
    brace: clip({
      // both forepaws come down, he makes himself broad, the lips go up as it swells, and then he throws the whole of it in their faces
      BY: [0, 0, 0.10, 0.04, 0.20, -0.19, 0.66, -0.13, 0.76, -0.20, 1, -0.15], PITCH: [0, 0, 0.10, 0.10, 0.20, -0.16, 0.66, -0.06, 0.76, -0.14, 1, -0.16], BZ: [0, 0, 0.2, -0.05, 0.66, -0.12, 0.76, 0.14, 0.88, 0.06, 1, -0.03], NECKP: [0, 0, 0.20, -0.36, 0.66, -0.20, 0.76, -0.02, 0.88, -0.24, 1, -0.42], HEADP: [0, 0, 0.20, 0.10, 0.66, 0.02, 0.76, 0.16, 1, -0.10],
      HEADR: [0, 0, 0.24, 0.10, 0.36, -0.12, 0.50, 0.12, 0.64, -0.10, 0.74, 0.16, 0.82, -0.18, 0.90, 0.10, 1, 0], JAW: [0, 0, 0.16, 0.18, 0.64, 0.42, 0.75, 1, 0.84, 0.80, 0.94, 0.30, 1, 0.1], EARP: [0, 0, 0.16, 0.9, 1, 0.8], FLEX: [0, 0, 0.20, 0.38, 0.66, 0.42, 0.76, 0.06, 1, 0.34], LID: [0, 0, 0.2, 0.25, 0.8, 0.15, 1, 0.35], ROLL: [0, 0, 0.3, 0.05, 0.5, -0.05, 0.7, 0.04, 1, 0],
      'A.w': [0, 0, 0.06, 1], 'F.x': [0, 0, 0.18, 0.10], 'H.x': [0, 0, 0.18, 0.06], 'F.z': [0, 0, 0.18, 0.12], 'H.z': [0, 0, 0.18, -0.08], 'F.y': [0, 0, 0.10, 0.16, 0.19, 0], 'H.y': [0, 0, 0.12, 0.05, 0.19, 0], 'F.m': [0, 0, 0.1, 0.6, 0.19, 0], 'F.p': [0, 0, 0.1, 0.6, 0.19, 0],
    }),
  },
  ride: swarm,
  special(q, a, v) {
    if (a === 'dig') return dig(q, v.phase); if (a === 'rage') return rage(q, v.extra.rideT ?? 0);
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
