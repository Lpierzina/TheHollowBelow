import type { MeshStandardMaterial, Object3D } from 'three';
import { addPatch } from '../shaderPatch';
import { channels, clamp, Clip, ease, Feet, glow, lerp, Limb, Motion, ownMaterials, qeuler, qmul, qrot, Rig, slope, smooth, twitch, wobble, type Gait } from './skitterer';
import type { ActorView, Animator } from './types';

/*
 * The Warden. Hammer-fist on its right (-X), slab shield on its left (+X).
 * extra.wake 0..1 light spreading out from the core (defaults to 0 while asleep, 1 otherwise)
 * extra.core 0..1 opens the chest shutters; stagger, beam and death open them by themselves
 * extra.rage 0..1 corrupted cracks flare, stones jitter
 * `stagger`, `sleep` and `guard` take seconds and hold; every other action uses the shared phase convention.
 */
const S = channels('x', 'y', 'z', 'pitch', 'yaw', 'roll', 'sp', 'sy', 'sr', 'cp', 'cy', 'cr', 'np', 'ny', 'hp', 'hy', 'hr', 'jaw', 'live', 'shake', 'core', 'teal', 'sick', 'heart', 'spin', 'float',
  'rw', 'rx', 'ry', 'rz', 'rp', 'rr', 'lw', 'lx', 'ly', 'lz', 'sa', 'st', 'sl', 'grip', 'aw', 'ax', 'ay', 'az', 'ap', 'bw', 'bx', 'by', 'bz', 'bp');
type P = Partial<Record<Exclude<keyof typeof S, 'count'>, number>>;
const HOME = [[.66, 0, -.04], [-.66, 0, -.04]], ANKLE = .31;
/** Hammer wrist position in the actor's frame; `p` swings the head of the hammer (0 down, -PI/2 forward, -PI up), `r` rolls it. */
const Hm = (w: number, x = -1.93, y = 1.40, z = .26, p = 0, r = 0): P => ({ rw: w, rx: x, ry: y, rz: z, rp: p, rr: r });
/** Shield wrist position; `a` turns the slab about the vertical from its carried angle, `t` tilts it, `l` rolls it flat. */
const Sh = (w: number, x = 1.70, y = 1.56, z = .28, a = 0, t = 0, l = 0): P => ({ lw: w, lx: x, ly: y, lz: z, sa: a, st: t, sl: l });
/** Feet as offsets from the stance: left then right. */
const Lf = (w: number, x = 0, y = 0, z = 0, p = 0): P => ({ aw: w, ax: x, ay: y, az: z, ap: p });
const Rf = (w: number, x = 0, y = 0, z = 0, p = 0): P => ({ bw: w, bx: x, by: y, bz: z, bp: p });
const Z: P = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, sp: 0, sy: 0, sr: 0, cp: 0, cy: 0, cr: 0, np: 0, ny: 0, hp: 0, hy: 0, hr: 0, jaw: 0, live: 0, shake: 0, core: 0, teal: 0, sick: 0, heart: 0, spin: 0, float: 0, grip: 0, ...Hm(0), ...Sh(0), ...Lf(0), ...Rf(0) };
const KNEEL: P = { x: 0, y: -.80, z: -.10, pitch: .10, yaw: 0, roll: 0, sp: .16, cp: .20, np: .22, hp: .34, live: -1, ...Hm(1, -1.42, 1.25, 1.12, -.06), ...Sh(1, 1.62, 1.18, .72, -.35), ...Lf(1, .08, 0, .80), ...Rf(1, .03, .10, -.90, 1.12) };

const WD: Record<string, Clip> = {
  sleep: Clip.of(S, [[0, { ...Z, ...KNEEL }], [1, { ...Z, ...KNEEL }]]),
  // light first, then dust, then the hammer takes the weight
  rise: Clip.of(S, [
    [0, { ...Z, ...KNEEL }], [.16, { hp: .36, np: .24, shake: 0 }], [.26, { hp: .05, np: .05, shake: .5, sick: .8 }], [.36, { y: -.78, sp: .16, cp: .16, hr: .12, shake: 1 }],
    [.50, { y: -.74, z: .16, pitch: .22, sp: .22, cp: .18, hr: 0, shake: .5, ...Hm(1, -1.36, 1.22, 1.16, -.04), ...Rf(1, .03, .12, -.88, 1.1) }], [.60, { y: -.62, z: .28, x: .16, pitch: .26, roll: -.05, ...Rf(1, .02, .34, -.30, .5) }],
    [.68, { y: -.55, z: .24, x: .06, ...Rf(1, 0, 0, .02, 0), ...Sh(1, 1.66, 1.40, .70, -.2) }], [.80, { y: -.22, z: .16, x: -.12, pitch: .10, roll: .04, sp: .08, cp: .06, shake: .2, ...Hm(1, -1.72, 1.30, .84, 0), ...Lf(1, .06, .20, .40, .2), ...Rf(0) }],
    [.86, { y: -.14, x: -.02, roll: 0, ...Lf(1, 0, 0, 0) }], [.93, { y: .03, z: 0, pitch: -.04, sp: -.05, cp: -.12, hp: -.10, shake: .1, sick: .3, ...Hm(0), ...Sh(0), ...Lf(0) }], [1, Z]]),
  // ---- hammer-fist overhead: impact at phase 1.26
  slam: Clip.of(S, [
    [0, Z], [.28, { y: -.16, z: -.06, yaw: -.16, sy: -.14, cy: -.22, cp: .06, live: -.8, ...Hm(1, -2.36, 1.75, .62, -.55, -.1), ...Sh(1, 1.72, 1.80, .72, -.2) }],
    [.60, { y: .0, z: -.04, pitch: -.08, sp: -.12, cp: -.16, cy: -.26, sick: .5, ...Hm(1, -2.02, 3.75, .92, -1.95, -.1), ...Sh(1, 1.60, 2.15, 1.10, -.35) }],
    [.84, { y: .05, z: -.10, pitch: -.14, yaw: -.18, sy: -.12, sp: -.18, cp: -.24, cy: -.20, np: .10, hp: .12, shake: .3, sick: 1, live: -1, ...Hm(1, -1.18, 4.86, .02, -3.30, 0), ...Sh(1, 1.50, 2.30, 1.30, -.45), ...Lf(0) }],
    [1.0, { y: .06, z: -.14, pitch: -.17, sp: -.21, cp: -.28, shake: .6, sick: 1.4, ...Hm(1, -1.06, 4.86, -.22, -3.62, 0), ...Lf(0) }], [1.12, { y: -.12, z: .28, pitch: .06, yaw: .02, sp: .10, cp: .10, cy: .02, ...Hm(1, -.98, 4.50, 1.72, -2.30, 0), ...Lf(1, .02, .22, .42, -.15) }], [1.19, { ...Hm(1, -.84, 3.05, 2.86, -1.32, 0) }],
    [1.26, { y: -.60, z: .50, pitch: .26, yaw: .08, sy: .06, sp: .30, cp: .34, cy: .16, np: -.18, hp: -.20, jaw: .6, shake: 1, sick: 2, ...Hm(1, -.62, 1.02, 2.62, -.46, 0), ...Sh(1, 2.06, 1.72, .30, .1), ...Lf(1, .04, 0, .72) }],
    [1.36, { y: -.53, cp: .30, shake: .4 }], [1.52, { y: -.60, cp: .34, shake: .1, ...Hm(1, -.62, 1.02, 2.60, -.46, 0) }], [2.05, { y: -.58, z: .48, pitch: .25, sp: .30, cp: .32, sick: .3, shake: 0, jaw: .1, ...Hm(1, -.64, 1.04, 2.56, -.44, 0), ...Lf(1, .04, 0, .72) }],
    [2.38, { y: -.34, z: .30, pitch: .12, sp: .12, cp: .10, cy: 0, np: 0, hp: 0, ...Hm(1, -1.20, 1.45, 1.50, -.35, 0), ...Lf(1, .04, 0, .70) }], [2.58, { ...Lf(1, .02, .18, .32, .2) }], [2.72, { y: -.08, ...Lf(1, 0, 0, 0) }], [2.76, { ...Lf(0) }], [3, Z]]),
  // ---- backhand with the slab, right to left across the whole front
  sweep: Clip.of(S, [
    [0, Z], [.40, { y: -.14, yaw: -.20, sy: -.22, cy: -.34, cp: .06, cr: -.04, live: -.8, ...Sh(1, .20, 1.86, 1.42, -.45), ...Hm(1, -2.24, 1.70, -.10, .25, -.1) }],
    [.86, { y: -.44, x: -.14, z: -.06, yaw: -.34, sy: -.34, cy: -.52, cp: .14, cr: -.06, hy: .75, np: .05, sick: .7, shake: .3, live: -1, grip: 1, ...Sh(1, -.62, 1.50, 1.42, -.80), ...Hm(1, -2.24, 1.90, -.62, .55, -.2) }], [1.0, { x: -.16, yaw: -.36, cy: -.56, hy: .8, shake: .5, ...Sh(1, -.70, 1.50, 1.36, -.86) }],
    [1.16, { x: -.02, y: -.62, z: .34, pitch: .10, cp: .20, cr: -.14, yaw: -.10, sy: -.08, cy: -.12, hy: .2, jaw: .5, ...Sh(1, .80, 1.10, 2.10, .10) }], [1.32, { x: .14, y: -.60, z: .32, pitch: .10, cp: .18, cr: -.18, yaw: .20, sy: .22, cy: .32, hy: -.3, shake: 0, ...Sh(1, 2.50, 1.10, 1.42, 1.10) }], [1.50, { x: .20, z: .18, y: -.50, pitch: .05, cp: .12, yaw: .32, sy: .34, cy: .52, hy: -.5, cr: -.14, sick: .3, ...Sh(1, 2.74, 1.18, .26, 1.95), ...Hm(1, -2.0, 1.60, .92, -.4, -.1) }],
    [1.80, { x: .16, y: -.38, z: .08, pitch: .02, cp: .08, cr: -.06, yaw: .34, sy: .36, cy: .56, hy: -.4, grip: 1, ...Sh(1, 2.66, 1.36, -.12, 2.20) }], [2.30, { x: .04, y: -.14, yaw: .16, sy: .14, cy: .22, hy: 0, live: -.4, jaw: 0, grip: .3, ...Sh(1, 2.24, 1.60, .20, .9), ...Hm(0) }], [2.70, { ...Sh(0) }], [3, Z]]),
  // ---- the hammer brought round flat from its right to its left, at the height of a man
  hook: Clip.of(S, [
    [0, Z], [.38, { y: -.14, yaw: -.18, sy: -.16, cy: -.26, cp: .04, live: -.8, ...Hm(1, -2.62, 1.95, .30, -.30, -.35), ...Sh(1, 1.62, 1.86, .92, -.35) }],
    [.86, { y: -.36, x: -.12, z: -.10, yaw: -.36, sy: -.32, cy: -.48, cp: .10, cr: .08, hy: .75, sick: .8, shake: .3, live: -1, ...Hm(1, -2.95, 2.10, -.78, -.55, -1.0), ...Sh(1, 1.30, 1.90, 1.30, -.60) }], [1.0, { x: -.14, z: -.12, yaw: -.38, cy: -.52, hy: .8, sick: 1.2, shake: .6, ...Hm(1, -2.95, 2.12, -.95, -.55, -1.05) }],
    [1.18, { x: .0, y: -.52, z: .34, pitch: .10, yaw: -.06, sy: -.04, cy: -.06, cp: .20, cr: .10, hy: .15, jaw: .6, ...Hm(1, -1.70, 1.35, 2.50, -1.35, -.35), ...Sh(1, 2.20, 1.70, .40, .2) }], [1.36, { x: .12, y: -.54, z: .34, yaw: .24, sy: .24, cy: .34, hy: -.35, shake: .8, ...Hm(1, .15, 1.28, 2.62, -1.45, .35), ...Sh(1, 2.55, 1.66, -.20, .7) }],
    [1.62, { x: .16, y: -.46, z: .24, pitch: .06, yaw: .38, sy: .36, cy: .54, cr: .02, hy: -.5, shake: .1, sick: .3, ...Hm(1, .95, 1.55, 2.05, -1.35, .75) }], [2.0, { yaw: .38, cy: .55, jaw: .1, ...Hm(1, .95, 1.62, 1.98, -1.30, .75), ...Sh(1, 2.55, 1.66, -.20, .7) }],
    [2.45, { x: .02, y: -.20, z: .08, pitch: 0, yaw: .12, sy: .10, cy: .16, cp: .06, hy: 0, live: -.4, ...Hm(1, -1.25, 1.62, 1.55, -.55, .1), ...Sh(1, 2.0, 1.62, .30, .1) }], [2.76, { ...Hm(0), ...Sh(0) }], [3, Z]]),
  // ---- the slab driven straight out from the chest with a step behind it
  shove: Clip.of(S, [
    [0, Z], [.42, { y: -.22, z: -.18, yaw: .10, sy: .06, cy: .12, cp: .08, live: -.7, grip: .6, ...Sh(1, .72, 1.95, 1.10, -.80), ...Hm(1, -2.10, 1.68, -.30, .30, -.1) }], [1.0, { y: -.38, z: -.36, yaw: .20, sy: .10, cy: .24, pitch: .04, cp: .12, sick: 1, shake: .5, live: -.9, grip: 1, ...Sh(1, .78, 1.85, .92, -.88), ...Hm(1, -2.10, 1.72, -.50, .40, -.1) }],
    [1.28, { y: -.36, z: .46, pitch: .22, yaw: -.16, sy: -.08, cy: -.20, sp: .08, cp: .12, np: -.14, hp: -.12, jaw: .7, shake: .7, ...Sh(1, .62, 1.85, 2.35, -.92, -.10), ...Hm(1, -2.25, 1.60, -.45, .35, -.2), ...Lf(1, .04, 0, .62) }], [1.95, { y: -.36, z: .42, pitch: .20, shake: .1, sick: .3, ...Sh(1, .64, 1.82, 2.28, -.92, -.10), ...Lf(1, .04, 0, .62) }],
    [2.40, { y: -.22, z: .20, pitch: .06, yaw: 0, sy: 0, cy: 0, sp: 0, cp: .04, np: 0, hp: 0, jaw: 0, live: -.4, grip: .3, ...Sh(1, 1.45, 1.66, 1.05, -.40), ...Lf(1, .03, .16, .30, .15), ...Hm(0) }], [2.66, { ...Lf(1, 0, 0, 0) }], [2.72, { ...Lf(0), ...Sh(0) }], [3, Z]]),
  // ---- right foot, straight down: impact at phase 1.12
  stomp: Clip.of(S, [
    [0, Z], [.24, { y: -.14, x: .12, live: -.8, ...Rf(0) }], [.40, { x: .30, y: -.05, roll: -.05, ...Rf(1, 0, .12, .04, .2) }], [.78, { x: .40, y: .02, z: -.06, pitch: -.10, roll: -.12, sr: .08, cr: .10, cp: -.08, hp: .16, sick: .6, ...Rf(1, .02, 1.16, .60, -.10), ...Hm(1, -2.62, 2.25, .30, -.2, -.45), ...Sh(1, 2.32, 2.05, .42, .15) }],
    [.94, { x: .41, y: .05, pitch: -.12, shake: .4, sick: 1, ...Rf(1, .02, 1.28, .64, -.14) }], [1.0, { ...Rf(1, .02, 1.26, .62, -.1) }], [1.12, { x: .02, y: -.36, z: .14, pitch: .16, roll: .03, sr: 0, cr: 0, cp: .16, sp: .08, hp: -.10, jaw: .5, shake: 1.2, teal: 1.2, ...Rf(1, -.02, 0, .42, 0), ...Hm(1, -2.30, 1.42, .52, -.1, -.2), ...Sh(1, 2.12, 1.55, .50, .1) }],
    [1.22, { y: -.27, shake: .5 }], [1.38, { y: -.34, shake: .1 }], [1.9, { y: -.28, x: 0, z: .12, pitch: .12, cp: .10, shake: 0, teal: 0, sick: .2, ...Rf(1, -.02, 0, .42, 0) }], [2.35, { y: -.10, z: .06, x: .10, pitch: .03, ...Rf(1, 0, .16, .18, .15), ...Hm(0), ...Sh(0) }], [2.55, { x: 0, ...Rf(1, 0, 0, 0) }], [2.60, { ...Rf(0) }], [3, Z]]),
  // ---- shield shoulder first; the simulation carries the run
  charge: Clip.of(S, [
    [0, Z], [.36, { y: -.20, z: -.16, yaw: -.22, sy: -.08, cy: -.16, pitch: .12, cp: .12, np: -.10, live: -.6, ...Sh(1, .62, 1.96, 1.34, -.74), ...Hm(1, -2.10, 1.62, -.62, .45, -.1) }], [.90, { y: -.36, z: -.30, yaw: -.30, sy: -.12, cy: -.20, pitch: .22, sp: .08, cp: .16, np: -.18, hp: -.10, sick: 1, shake: .5, ...Sh(1, .36, 1.86, 1.36, -.86), ...Hm(1, -2.02, 1.72, -.92, .70, -.1) }],
    [1.0, { z: -.32, shake: .8 }], [1.14, { y: -.26, z: .20, pitch: .36, sp: .12, cp: .16, yaw: -.46, np: -.22, jaw: .5, shake: .3, ...Sh(1, .18, 1.70, 1.92, -.90, .12), ...Hm(1, -2.10, 1.75, -.55, .55, -.1) }], [1.90, { y: -.26, z: .22, pitch: .38, sp: .12, cp: .16, yaw: -.46, sick: 1.2, ...Sh(1, .18, 1.68, 1.94, -.90, .12), ...Hm(1, -2.10, 1.75, -.55, .55, -.1) }],
    [2.12, { y: -.34, z: -.10, pitch: -.10, sp: -.04, cp: -.10, yaw: -.10, sy: 0, cy: 0, np: 0, hp: .1, jaw: .1, ...Sh(1, 1.35, 1.60, 1.35, -.40), ...Hm(1, -2.20, 1.45, .40, 0, -.2) }], [2.45, { y: -.16, z: .04, pitch: .08, cp: .06, sick: .2, shake: 0, ...Sh(0), ...Hm(0) }], [3, Z]]),
  // ---- the core opens and the whole torso turns the beam from its right to its left (chest yaw, -.75 to +.75)
  beam: Clip.of(S, [
    [0, Z], [.36, { y: -.24, sp: .16, cp: .30, hp: .24, np: .10, live: -.8, core: .25, heart: .8, spin: 3, ...Hm(1, -1.05, 1.85, 1.10, -.2, .2), ...Sh(1, 1.10, 1.92, 1.05, -.3) }],
    [.84, { y: -.20, z: -.10, yaw: -.10, sy: -.25, cy: -.40, pitch: -.03, sp: -.08, cp: -.12, np: -.10, hp: -.18, hy: .35, jaw: .6, core: 1, heart: 2.6, spin: 9, teal: 1, shake: .5, live: -1, float: .4, ...Hm(1, -2.62, 2.20, -.62, .35, -.5), ...Sh(1, 2.42, 2.25, -.40, .55) }], [1.0, { z: -.12, yaw: -.10, sy: -.25, cy: -.40, heart: 3.2, spin: 12, shake: .8 }],
    [1.12, { z: -.16, yaw: -.10, sy: -.22, cy: -.34, heart: 4.5, spin: 16, cp: -.06, shake: .9 }], [1.88, { z: -.16, yaw: .10, sy: .23, cy: .37, hy: -.35, heart: 4.5, spin: 16, shake: .9, core: 1, ...Hm(1, -2.62, 2.20, -.62, .35, -.5), ...Sh(1, 2.42, 2.25, -.40, .55) }], [2.0, { yaw: .10, sy: .25, cy: .40, heart: 2 }],
    [2.24, { y: -.42, z: .02, yaw: .04, sy: .10, cy: .14, pitch: .10, sp: .16, cp: .30, np: .20, hp: .20, hy: 0, jaw: .2, core: 1, heart: -.3, spin: .5, teal: -.3, shake: 0, float: 0, ...Hm(1, -1.85, 1.36, .82, 0, 0), ...Sh(1, 1.85, 1.50, .70, 0) }], [2.55, { y: -.38, core: .8, cp: .26 }], [2.85, { y: -.08, core: .1, heart: 0, teal: 0, ...Hm(0), ...Sh(0) }], [3, Z]]),
  // ---- arms rise and the stones rise with them
  summon: Clip.of(S, [
    [0, Z], [.40, { y: -.34, z: .06, sp: .14, cp: .20, hp: .16, live: -.8, teal: .5, float: -.2, ...Hm(1, -2.05, 1.30, .92, -.2, -.1), ...Sh(1, 1.95, 1.42, .92, -.1) }], [.95, { y: -.38, cp: .24, shake: .6, teal: 1.4, spin: 4, heart: .8, float: .1, ...Hm(1, -2.12, 1.28, .98, -.35, -.15), ...Sh(1, 2.02, 1.40, .98, -.05) }],
    [1.30, { y: -.06, sp: -.06, cp: -.12, np: -.10, hp: -.18, float: 1, ...Hm(1, -2.72, 2.90, .92, -1.5, -.3), ...Sh(1, 2.52, 2.70, .82, .3) }], [1.62, { y: .04, z: -.05, pitch: -.05, sp: -.10, cp: -.22, np: -.18, hp: -.26, jaw: .8, teal: 2, spin: 8, heart: 1.6, float: 1.7, shake: .7, ...Hm(1, -2.36, 4.45, .55, -2.75, -.2), ...Sh(1, 2.30, 4.10, .50, .5, -.5) }], [2.05, { y: .04, cp: -.22, hp: -.24, jaw: .6, teal: 1.8, float: 1.8, shake: .5, ...Hm(1, -2.36, 4.45, .55, -2.75, -.2), ...Sh(1, 2.30, 4.10, .50, .5, -.5) }],
    [2.40, { y: -.18, sp: .08, cp: .12, np: .10, hp: .10, jaw: 0, float: .6, shake: .1, ...Hm(1, -2.35, 1.90, 1.00, -.6, -.1), ...Sh(1, 2.20, 1.90, .90, 0) }], [2.70, { ...Hm(0), ...Sh(0) }], [3, Z]]),
  roar: Clip.of(S, [
    [0, Z], [.20, { y: -.26, z: .04, sp: .14, cp: .22, np: .16, hp: .24, live: -.8, ...Hm(1, -1.70, 1.50, .95, -.2, 0), ...Sh(1, 1.60, 1.70, .92, -.2) }], [.38, { y: .02, z: -.06, pitch: -.08, sp: -.14, cp: -.26, np: -.20, hp: -.32, jaw: 1.3, sick: 2.6, teal: .8, heart: 1, core: .35, spin: 6, shake: 1.1, float: .8, ...Hm(1, -2.72, 2.10, .10, -.15, -.6), ...Sh(1, 2.50, 2.25, .10, .6) }],
    [.56, { hr: .10, hy: .16, jaw: 1.4, shake: 1.3 }], [.74, { y: .02, cp: -.24, hp: -.28, hr: -.08, hy: -.12, jaw: 1.2, sick: 2.2, core: .3, shake: .9, float: .7, ...Hm(1, -2.70, 2.05, .12, -.15, -.6), ...Sh(1, 2.48, 2.20, .12, .6) }], [.90, { y: -.12, sp: .04, cp: .08, hp: .08, hr: 0, hy: 0, jaw: .1, core: 0, shake: .1, float: 0, ...Hm(0), ...Sh(0) }], [1, Z]]),
  hit: Clip.of(S, [[0, Z], [.16, { y: -.05, z: -.08, pitch: -.03, sp: -.05, sy: .08, cp: -.09, cy: .16, cr: .04, hp: -.12, hy: .14, jaw: .4, sick: 1.8, teal: -.4, shake: .5 }], [.50, { y: -.08, cp: .05, cy: -.03, hp: .06, sick: .4, shake: 0 }], [1, Z]]),
  // seconds: drops to one knee, propped on the hammer, the core wide open; holds until released
  stagger: Clip.of(S, [
    [0, Z], [.20, { y: .02, z: -.18, pitch: -.12, sp: -.14, cp: -.22, cy: .14, hp: -.30, jaw: 1, core: .7, sick: 1.5, teal: -.5, shake: 1, live: -1, ...Hm(1, -2.42, 1.90, -.10, .1, -.3), ...Sh(1, 2.30, 1.90, -.10, .4), ...Rf(1, 0, .06, -.20, .2) }],
    [.62, { y: -.52, z: -.08, pitch: .06, sp: .04, cp: .02, cy: .04, hp: .1, core: 1, ...Hm(1, -1.82, 1.32, .98, -.2, -.1), ...Sh(1, 2.02, 1.32, .52, .1), ...Lf(1, .04, .06, .52), ...Rf(1, .02, .14, -.78, .8) }],
    [.84, { y: -.90, z: -.06, pitch: .10, roll: .03, sp: .06, cp: .04, cr: -.03, np: .20, hp: .30, hy: .20, hr: .16, jaw: .5, shake: .9, ...Hm(1, -1.62, 1.18, 1.02, -.12, -.05), ...Sh(1, 1.95, 1.02, .62, .05, .06, -.06), ...Lf(1, .10, 0, .82), ...Rf(1, .02, .05, -.88, 1.15) }], [.96, { y: -.84, shake: .3 }],
    [1.20, { y: -.87, z: -.06, pitch: .10, roll: .03, sp: .06, cp: .05, cy: .04, cr: -.03, np: .16, hp: .20, hy: .26, hr: .18, jaw: .4, core: 1, sick: .8, teal: -.55, heart: 1.5, spin: -.4, shake: 0, live: -1, ...Hm(1, -1.62, 1.22, 1.02, -.12, -.05), ...Sh(1, 1.95, 1.04, .62, .05, .06, -.06), ...Lf(1, .10, 0, .82), ...Rf(1, .02, .06, -.88, 1.15) }]]),
  // seconds: slab square to the front, hammer cocked behind it
  guard: Clip.of(S, [[0, Z], [.22, { y: -.12, yaw: -.06, ...Sh(1, 1.0, 2.0, 1.20, -.6), ...Hm(1, -2.10, 1.60, -.10, .2, -.1) }], [.48, { y: -.32, z: -.06, pitch: .06, yaw: -.12, sy: -.06, cy: -.10, cp: .08, np: -.02, hp: .02, live: -.55, ...Sh(1, .42, 2.0, 1.36, -.92), ...Hm(1, -2.10, 1.78, -.42, .45, -.1) }], [.60, { y: -.29 }], [.75, { y: -.31, z: -.06, pitch: .06, yaw: -.12, sy: -.06, cy: -.10, cp: .08, np: -.02, hp: .02, live: -.55, ...Sh(1, .42, 2.0, 1.36, -.92), ...Hm(1, -2.10, 1.78, -.42, .45, -.1) }]]),
  // the shutters blow open, it goes to its knees, and what held the stones together stops
  death: Clip.of(S, [
    [0, Z], [.06, { y: .03, z: -.16, pitch: -.12, sp: -.14, cp: -.22, hp: -.35, jaw: 1.3, core: 1, heart: 3, sick: 2.5, spin: 10, shake: 1.4, float: .6, live: -1, ...Hm(1, -2.50, 2.05, .10, -.1, -.5), ...Sh(1, 2.35, 2.10, .0, .5) }], [.18, { y: -.18, cp: -.10, hp: .05, heart: 2, sick: 3, shake: .8, ...Rf(1, 0, .06, -.30, .3), ...Lf(1, 0, 0, .30) }],
    [.28, { y: -.94, z: -.04, pitch: .08, sp: .06, cp: .06, np: .20, hp: .30, jaw: .7, heart: 4, shake: 1.2, ...Hm(1, -1.75, 1.10, .92, -.1, -.05), ...Sh(1, 1.95, 1.05, .62, .05), ...Lf(1, .10, 0, .82), ...Rf(1, .02, .06, -.88, 1.15) }], [.38, { y: -.92, cp: -.08, np: -.10, hp: -.35, heart: 6, teal: 2, sick: 3.5, shake: 1.8, spin: 18, float: 1.2 }],
    [.46, { heart: 2, teal: -.2, sick: 1.5, spin: 2, float: 0 }], [.70, { heart: -.2, teal: -.7, sick: 0, spin: 0 }], [1, { ...Z, y: -.92, z: -.04, core: 1, teal: -1, sick: -1, heart: -.94, live: -1, ...Hm(1, -1.75, 1.10, .92, -.1, -.05), ...Sh(1, 1.95, 1.05, .62, .05), ...Lf(1, .10, 0, .82), ...Rf(1, .02, .06, -.88, 1.15) }]]),
};

/** Rubble: bone, moment it lets go, fall time (both in death phase), resting place and attitude, extra hop. Parents first. */
const FALL: [string, number, number, number, number, number, number, number, number, number][] = [
  ['hips', .52, .20, .06, .85, .10, .34, .22, .10, 0], ['spine', .50, .20, -.10, .42, -.30, -1.0, .1, .2, 0], ['chest', .46, .26, -.04, .71, -.62, -1.18, .16, .06, .10],
  ['neck', .47, .18, .55, .20, -.10, 1.3, .6, .4, .1], ['head', .45, .30, .42, .26, 1.62, .42, -.55, .52, .45], ['core_shutter_l', .40, .24, 1.35, .04, 1.15, 1.45, .5, 0, .7], ['core_shutter_r', .39, .26, -1.05, .02, 1.95, 1.62, -.7, 0, .9],
  ['clav_l', .48, .22, 1.30, .73, -.62, -.35, .4, -.62, .2], ['uarm_l', .46, .20, 1.55, .45, .10, .1, .7, 1.42, .1], ['farm_l', .43, .20, 1.72, .54, 2.05, 1.35, .9, .2, .1], ['hand_l', .43, .20, 1.10, .28, 2.35, 1.2, .5, .3, .15], ['shield', .42, .34, 2.75, .25, .50, -1.36, .30, 0, 0],
  ['clav_r', .50, .22, -1.36, 1.12, -.72, -.45, -.5, .70, .2], ['uarm_r', .47, .20, -1.62, .51, -.05, .2, -.6, -1.45, .1], ['farm_r', .44, .20, -1.85, .61, .72, 1.40, -.4, .1, .05], ['hand_r', .41, .30, -2.30, .64, 1.75, -1.18, -.62, .22, .05],
  ['frag1', .44, .24, .95, .09, -1.35, .5, 1, .4, .2], ['frag2', .42, .28, .20, .06, -1.85, .2, .4, 1.4, .3], ['frag3', .45, .24, 1.60, .03, -1.10, 1.2, .3, .4, .2], ['frag4', .43, .26, 2.35, .03, -.30, .4, .8, .3, .2],
  ['thigh_l', .54, .18, .62, .38, .30, -1.30, .45, 0, 0], ['shin_l', .52, .20, 1.02, .53, 1.05, -.55, .3, 1.25, 0], ['thigh_r', .55, .18, -.55, .35, .22, -1.36, -.35, 0, 0], ['shin_r', .56, .18, -.98, .36, .30, 1.42, .5, .1, 0],
  ['foot_l', .55, .16, .82, .26, .98, 0, .22, 0, 0], ['foot_r', .57, .18, -.86, .41, -1.02, .1, -.5, 1.35, .1],
];

const NOISE = /* glsl */`
varying vec3 vBind; uniform vec4 uGlow; uniform float uWTime;
float wH(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float wN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(wH(i), wH(i + vec3(1, 0, 0)), f.x), mix(wH(i + vec3(0, 1, 0)), wH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(wH(i + vec3(0, 0, 1)), wH(i + vec3(1, 0, 1)), f.x), mix(wH(i + vec3(0, 1, 1)), wH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`;
/** Splits the emissive map into its two hues (teal seams, corrupted cracks), lets the light spread from the core, and adds stone grain up close. */
function wardenGlow(m: MeshStandardMaterial | undefined): { g: { x: number; y: number; z: number; w: number }; t: { value: number } } {
  const g = { x: 1, y: 1, z: 1, w: 0 }, t = { value: 0 };
  if (m) addPatch(m, 'wardenGlow', (s) => {
    s.uniforms.uGlow = { value: g }; s.uniforms.uWTime = t;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace('#include <roughnessmap_fragment>', /* glsl */`#include <roughnessmap_fragment>
        float wNear = 1. - smoothstep(4., 11., length(vViewPosition)); if (wNear > 0.) { float n = wN(vBind * 46.) * .6 + wN(vBind * 118.) * .4 - .5; diffuseColor.rgb *= 1. + n * .34 * wNear; roughnessFactor = clamp(roughnessFactor + n * .22 * wNear, .05, 1.); }`)
      .replace('#include <emissivemap_fragment>', /* glsl */`
        vec3 wE = texture2D(emissiveMap, vEmissiveMapUv).rgb; float wSick = smoothstep(-.18, .18, (wE.r - wE.b) / (wE.r + wE.b + .02)), wD = distance(vBind, vec3(0., 2.98, .22));
        float wFront = uGlow.z * 5.4, wOn = smoothstep(wFront, wFront - .9, wD), wEdge = wOn * (1. - smoothstep(0., .9, abs(wD - wFront + .5))) * step(.01, uGlow.z) * step(uGlow.z, .995);
        float wPulse = .86 + .14 * sin(wD * 3.2 - uWTime * 2.1), wFlick = .80 + .30 * wN(vec3(vBind.xy * 2.3, uWTime * (1.1 + uGlow.w * 5.)));
        totalEmissiveRadiance *= wE * mix(uGlow.x * wPulse, uGlow.y * wFlick, wSick) * (wOn + wEdge * 2.5);`);
  });
  return { g, t };
}

export function createWardenAnimator(root: Object3D): Animator {
  const rig = new Rig(root), mats = ownMaterials(root), light = wardenGlow(mats.get('warden_body')), m = new Motion(S.count), V = new Float32Array(3), Q = new Float32Array(4), Q2 = new Float32Array(4), SL = new Float32Array(2), i = (n: string): number => rig.i(n);
  const hips = i('hips'), spine = i('spine'), chest = i('chest'), neck = i('neck'), head = i('head'), jaw = i('jaw'), pivot = i('core_pivot'), ring = i('key_ring'), keys = [1, 2, 3, 4, 5, 6].map((n) => i('key' + n)), frags = [1, 2, 3, 4].map((n) => i('frag' + n)), sL = i('core_shutter_l'), sR = i('core_shutter_r'), shield = i('shield'), slab = i('farm_l');
  const limb = (a: string, b: string, e: string): Limb => { const h = i(e) * 3; return new Limb(rig, i(a), i(b), rig.rest[h], rig.rest[h + 1], rig.rest[h + 2]); };
  const arms = [{ side: 1, clav: i('clav_l'), hand: i('hand_l'), limb: limb('uarm_l', 'farm_l', 'hand_l'), o: S.lw }, { side: -1, clav: i('clav_r'), hand: i('hand_r'), limb: limb('uarm_r', 'farm_r', 'hand_r'), o: S.rw }];
  const legs = [{ side: 1, foot: i('foot_l'), toe: i('toe_l'), limb: limb('thigh_l', 'shin_l', 'foot_l'), o: S.aw }, { side: -1, foot: i('foot_r'), toe: i('toe_r'), limb: limb('thigh_r', 'shin_r', 'foot_r'), o: S.bw }];
  const fall = FALL.map(([n, at, dur, x, y, z, a, b, c, hop]) => { const q = new Float32Array(4); qeuler(q, 0, a, b, c); if (n === 'shield') { const y = new Float32Array(4); qeuler(y, 0, 0, -1.012, 0); qmul(q, 0, q, 0, y, 0); } return { b: i(n), at, dur, x, y, z, hop, q, p0: new Float32Array(3), q0: new Float32Array([0, 0, 0, 1]) }; });
  const feet = new Feet(HOME, [0, .5]), gait: Gait = { duty: .64, stride: 1.5, lift: .28, settle: .62, slack: .30 }, seed = Math.random() * 40;
  let time = seed, spinA = 0, spinV = .3, lookY = 0, lookP = 0, turn = 0, lean = 0, last = 0, slP = 0, slR = 0, sway = 0, thud = 0, thudV = 0, wake = -1, core = 0, rage = 0, fl = 0, prev = '', slow = 0;

  /** Put a bone at a model-space transform regardless of what its parent is doing. */
  const place = (b: number, x: number, y: number, z: number, q: Float32Array): void => {
    const p = rig.par[b]; let px = 0, py = 0, pz = 0; Q2[0] = Q2[1] = Q2[2] = 0; Q2[3] = 1; if (p >= 0) { Q2[0] = -rig.mq[p * 4]; Q2[1] = -rig.mq[p * 4 + 1]; Q2[2] = -rig.mq[p * 4 + 2]; Q2[3] = rig.mq[p * 4 + 3]; px = rig.mp[p * 3]; py = rig.mp[p * 3 + 1]; pz = rig.mp[p * 3 + 2]; }
    qrot(V, 0, Q2, 0, x - px, y - py, z - pz); rig.move(b, V[0] - rig.off[b * 3], V[1] - rig.off[b * 3 + 1], V[2] - rig.off[b * 3 + 2]); rig.fk(b); rig.setModel(b, q, 0); rig.fk(b);
  };

  return {
    root,
    update(rawDt: number, v: ActorView): void {
      const dt = clamp(rawDt, 0, .1), k = root.scale.x || 1; time += dt; const dead = v.mode === 'dead', act = dead ? 'death' : v.action || (v.guard ? 'guard' : ''), ph = dead && v.action !== 'death' ? 1 : v.action ? v.phase : v.guard ? 9 : 0;
      if (act !== prev) { slow = prev === 'stagger' || prev === 'sleep' ? 1 : 0; prev = act; }
      m.begin(); WD[act]?.add(m.target, ph); m.resolve(dt, act, ph, slow ? 4 : act === 'hit' ? 18 : act === 'death' || act === 'stagger' ? 12 : act ? 8 : 6, act === 'sleep'); const c = m.v, live = clamp(1 + c[S.live]), jolt = v.extra.jolt ?? 0, sp = v.speed, walk = smooth(.05, .6, sp), run = smooth(2.4, 5, sp);
      const wantWake = clamp(v.extra.wake ?? (act === 'sleep' ? 0 : act === 'rise' ? ph * 1.6 : 1)); wake = wake < 0 ? wantWake : wake + (wantWake - wake) * ease(dt, .12); rage += (clamp(v.extra.rage ?? 0) - rage) * ease(dt, .3); core += (Math.max(clamp(v.extra.core ?? 0), clamp(c[S.core])) - core) * ease(dt, .10); const on = smooth(0, .6, wake);
      gait.stride = lerp(clamp(.95 + sp * .42, 1, 1.9), 2.3 + sp * .16, run); gait.duty = lerp(.64, .42, run); gait.lift = lerp(.24, .40, run); feet.frame(v, k); feet.update(dt, v, gait, v.mode === 'air');
      if (feet.landed >= 0) thudV -= .55 + run * .6; { const w = 17, e = Math.exp(-w * .5 * dt), x = thud, u = thudV; thud = e * (x + (u + w * .5 * x) * dt); thudV = e * (u - (w * w * x + w * .5 * u) * dt); }
      const acc = dt > 0 ? clamp((sp - last) / dt, -10, 10) : 0; last = sp; lean += (clamp(acc * .014, -.12, .12) - lean) * ease(dt, .3); turn += (clamp(v.turnRate, -2, 2) - turn) * ease(dt, .3); slope(SL, v); slP += (SL[0] * .4 - slP) * ease(dt, .3); slR += (SL[1] * .4 - slR) * ease(dt, .3);
      // weight travels onto the planted foot before the other one leaves the ground
      const cyc = feet.cycle * 6.2832, over = Math.sin(cyc - .55) * walk; sway += (over - sway) * ease(dt, .07); const br = Math.sin(time * .9) * on, sh = c[S.shake] + rage * .22 * live + jolt * 1.2, jx = Math.sin(time * 43) * .012 * sh, jy = Math.sin(time * 57 + 1) * .010 * sh, bob = Math.cos(cyc * 2 + .3) * walk, arm = Math.sin(cyc + .25) * walk;
      rig.reset(); const dip = (-.05 - .035 * walk - .12 * run) * live;
      rig.move(hips, c[S.x] + jx - sway * .20 * live * (1 - run * .6), c[S.y] + dip + jy + (thud * .55 + bob * .035 + br * .008) * live, c[S.z] - jolt * .10);
      rig.rot(hips, c[S.pitch] + (slP + lean + .03 * walk + .10 * run - thud * .10) * live, c[S.yaw] + arm * .10 * live, c[S.roll] + (slR + sway * .055) * live);
      rig.rot(spine, c[S.sp] + (.02 * walk + br * .006) * live, c[S.sy] - arm * .08 * live + turn * .08, c[S.sr] - sway * .03 * live); rig.rot(chest, c[S.cp] + (br * .012 - thud * .22 + .02 * walk) * live, c[S.cy] - arm * .12 * live + turn * .10, c[S.cr] - sway * .035 * live + jx * .4);
      let ly = 0, lp = 0; if (v.look) { const dx = v.look.x - v.x, dz = v.look.z - v.z, cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), lx = dx * cy - dz * sy, lz = dx * sy + dz * cy; ly = clamp(Math.atan2(lx, Math.max(lz, .1)), -.8, .8); lp = clamp(-Math.atan2(v.look.y - v.y - 3.7 * k, Math.hypot(lx, lz) + .6), -.2, .55); } else ly = wobble(time * .22, 3) * .22;
      const eye = Math.max(live, act === 'guard' || act === 'charge' ? .8 : 0); lookY += (ly * eye - lookY) * ease(dt, .38); lookP += (lp * eye - lookP) * ease(dt, .38);
      rig.rot(neck, c[S.np] + lookP * .35, c[S.ny] + lookY * .4 + turn * .10, 0); rig.rot(head, c[S.hp] + lookP * .6 - (thud * .25 + .02 * walk) * live + jy, c[S.hy] + lookY * .55 + turn * .12 + twitch(time * .6, 7) * rage * .12 * live, c[S.hr] + sway * .03 * live + jx * .8); rig.move(jaw, 0, -Math.max(0, c[S.jaw]) * .055, 0); rig.rot(jaw, Math.max(0, c[S.jaw]) * .30, 0, 0);
      // ---- machinery of the chest
      spinV += ((.25 + c[S.spin] + core * .9 + rage * .8) * on - spinV) * ease(dt, .35); spinA = (spinA + spinV * dt) % 6.28318530718; rig.rot(sL, 0, core * 1.92 + jx * core, 0); rig.rot(sR, 0, -core * 1.92 + jy * core, 0); rig.rot(ring, 0, 0, spinA); rig.rot(pivot, 0, 0, Math.sin(time * .7) * .06);
      for (let a = 0; a < 6; a++) { const b = 30 + a * 60, r = (.035 * core + .02 * Math.sin(time * 1.6 + a * 2.1) + .03 * clamp(c[S.heart], 0, 3)) * on; rig.move(keys[a], Math.cos(b * .0174533) * r, Math.sin(b * .0174533) * r, Math.sin(time * 1.2 + a) * .015 * on + .05 * core); rig.rot(keys[a], 0, 0, Math.sin(time * .9 + a * 1.7) * .12 * on); }
      fl += (c[S.float] - fl) * ease(dt, .25);
      for (let a = 0; a < 4; a++) { const h = Math.sin(time * (.8 + a * .13) + a * 1.9), up = lerp(-.30 - .10 * (a === 1 ? 1 : 0), 0, smooth(.3, 1, wake)); rig.move(frags[a], wobble(time * .3, a) * .05 * on + fl * (a - 1.5) * .10, up + h * .05 * on + fl * (.45 + .12 * a) + thud * .3 * live, wobble(time * .27, a + 5) * .04 * on - fl * .08); rig.rot(frags[a], wobble(time * .33, a + 9) * .3 * on + fl * .6, time * .12 * (a & 1 ? 1 : -1) * on, h * .10 * on); }
      // ---- arms swing on their hinges, then the action's own targets take over
      for (const A of arms) { const w = clamp(c[A.o]), sw = arm * A.side; rig.rot(A.clav, (br * .01 + thud * .10) * live, 0, A.side * (thud * .25 * live + Math.max(0, c[A.o + 2] - 2.6) * .13 * w)); rig.rot(A.limb.a, (sw * .30 + .05 * run) * (1 - w * .5), 0, A.side * (.02 + .02 * br - .05 * run)); rig.rot(A.limb.b, (Math.min(0, sw) * .22 - .06 - .16 * run + thud * .25) * (1 - w * .5), 0, 0); if (A.side < 0) rig.rot(A.hand, -sw * .10 + thud * .2, 0, 0); }
      rig.fkAll();
      for (const A of arms) {
        const o = A.o, w = clamp(c[o]); if (A.side > 0) { Q[0] = Q[1] = Q[2] = 0; Q[3] = 1; rig.setModel(shield, Q, 0, .7 * live); }   // the slab hangs plumb while the arm swings
        if (w <= .001) continue; const hx = c[o + 1] + jx * 1.5, hy = c[o + 2] + jy * 1.5 + thud * .1, hz = c[o + 3];
        rig.fk(A.clav); rig.fk(A.limb.a); A.limb.solve(hx, hy, hz, A.side, A.side < 0 ? .15 : -.35, A.side < 0 ? -.20 : -.55, w); rig.fk(A.hand);
        if (A.side < 0) { qeuler(Q, 0, c[S.rp], 0, c[S.rr]); rig.setModel(A.hand, Q, 0, w); } else { rig.fk(shield); qeuler(Q, 0, c[S.st], c[S.sa], c[S.sl]); rig.setModel(shield, Q, 0, w); const gr = clamp(c[S.grip]) * w; if (gr > .001) { rig.fk(shield); const h = A.hand * 3, s3 = shield * 3, f4 = slab * 4, cs = Math.cos(c[S.sa]), sn = Math.sin(c[S.sa]), gx = rig.mp[h] + .18 * cs - .08 * sn - rig.mp[s3], gy = rig.mp[h + 1] + .30 - rig.mp[s3 + 1], gz = rig.mp[h + 2] - .18 * sn - .08 * cs - rig.mp[s3 + 2]; Q2[0] = -rig.mq[f4]; Q2[1] = -rig.mq[f4 + 1]; Q2[2] = -rig.mq[f4 + 2]; Q2[3] = rig.mq[f4 + 3]; qrot(V, 0, Q2, 0, gx * gr, gy * gr, gz * gr); rig.move(shield, V[0], V[1], V[2]); } }
      }
      // ---- legs
      for (let l = 0; l < 2; l++) {
        const G = legs[l], f = l * 3, o = G.o, w = clamp(c[o]), up = feet.up[l], st = feet.step[l]; let x = feet.pos[f], y = feet.pos[f + 1], z = feet.pos[f + 2], pitch = up * lerp(.42 + .2 * run, -.22, smooth(.25, .85, st)); const back = z - rig.mp[hips * 3 + 2]; pitch += clamp(-back - .45, 0, .6) * .5 * live;
        if (w > .001) { x = lerp(x, HOME[l][0] + c[o + 1] * G.side, w); y = lerp(y, c[o + 2], w) + w * (1 - w) * .35; z = lerp(z, HOME[l][2] + c[o + 3], w); pitch = lerp(pitch, c[o + 4], w); if (w > .6) feet.anchor(l, x, z); }
        // ankle sits above the sole; the block pivots on its front edge when the heel lifts
        qeuler(Q, 0, pitch, 0, 0); qrot(V, 0, Q, 0, 0, ANKLE, pitch > 0 ? -.45 : 0); if (pitch > 0) V[2] += .45; rig.fk(G.limb.a); G.limb.solve(x, y + V[1], z + V[2], G.side * .22, 0, 1); rig.fk(G.foot); rig.setModel(G.foot, Q, 0); rig.fk(G.foot); if (pitch > 0) { qeuler(Q, 0, pitch * .35, 0, 0); rig.setModel(G.toe, Q, 0); }
      }
      // ---- coming apart
      if (act === 'death') {
        for (const r of fall) {
          rig.fk(r.b); const b3 = r.b * 3, b4 = r.b * 4;
          if (ph < r.at) { for (let j = 0; j < 3; j++) r.p0[j] = rig.mp[b3 + j]; for (let j = 0; j < 4; j++) r.q0[j] = rig.mq[b4 + j]; continue; }
          const t = clamp((ph - r.at) / r.dur), drop = t < .66 ? (t / .66) ** 2 : 1 - .10 * Math.sin(Math.PI * (t - .66) / .34) * (1 - t) * 2, side = 1 - (1 - Math.min(1, t / .85)) ** 1.7, e = smooth(0, .8, t); let d = 0; for (let j = 0; j < 4; j++) d += r.q0[j] * r.q[j]; const sg = d < 0 ? -1 : 1; let n = 0; for (let j = 0; j < 4; j++) { Q[j] = lerp(r.q0[j], r.q[j] * sg, e); n += Q[j] * Q[j]; } n = Math.sqrt(n) || 1; for (let j = 0; j < 4; j++) Q[j] /= n;
          place(r.b, lerp(r.p0[0], r.x, side), lerp(r.p0[1], r.y, drop) + r.hop * Math.sin(Math.PI * Math.min(1, t / .66)), lerp(r.p0[2], r.z, side), Q);
        }
      }
      rig.apply();
      // ---- light
      const beat = Math.pow(.5 + .5 * Math.sin(time * (2.0 + rage * 2.2)), 3); light.t.value = time; light.g.z = wake; light.g.w = rage; light.g.x = Math.max(0, 1 + c[S.teal]) * lerp(1, .55, rage); light.g.y = Math.max(0, .75 + rage * 1.5 + c[S.sick]);
      glow(mats.get('warden_body'), 1); glow(mats.get('warden_core'), Math.max(.02, (.35 + .45 * core + .22 * beat + c[S.heart]) * smooth(0, .25, wake)));
    },
  };
}
