import type { MeshStandardMaterial, Object3D } from 'three';
import { U } from '../lit';
import { addPatch } from '../shaderPatch';
import { channels, clamp, Clip, ease, Feet, glow, lerp, Limb, Motion, ownMaterials, qeuler, qmul, qrot, Rig, slope, smooth, twitch, wobble, type Gait } from './skitterer';
import type { ActorView, Animator } from './types';

/*
 * The Warden. Hammer-fist on its right (-X), slab shield on its left (+X).
 * extra.wake 0..1 light spreading out from the core (defaults to 0 while asleep, 1 otherwise)
 * extra.core 0..1 opens the chest shutters; stagger, beam and death open them by themselves
 * extra.rage 0..1 corrupted cracks flare, stones jitter
 * extra.wound 0..1 share of its strength already taken: fractures spread over the stone, outward from the core
 * extra.broken 0, 2 or 3: armour that came off with that phase is gone, and what grew beneath it shows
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
  // something very small keeps hitting it in the eye: the head jerks away, and then the slab of an arm goes after it
  swat: Clip.of(S, [
    [0, Z], [.10, { y: -.04, z: -.06, sp: -.05, cp: -.08, hp: .12, hy: .22, hr: .14, jaw: .4, teal: -.5, sick: 1, live: -.7, ...Sh(1, 2.0, 2.7, .5, .4) }], [.20, { hy: -.20, hr: -.12, hp: -.05 }], [.30, { hy: .22, hr: .14, hp: .14, jaw: .7 }], [.40, { hy: -.1, hr: -.05, hp: 0 }],
    [.54, { y: -.06, z: -.10, yaw: .10, sy: .16, cy: .26, cr: .05, hy: -.20, jaw: .6, shake: .3, ...Sh(1, 2.5, 3.5, -.2, 1.0) }], [.70, { z: .12, yaw: -.10, sy: -.14, cy: -.30, cr: -.05, hy: .34, jaw: 1, shake: .5, ...Sh(1, .55, 3.55, 1.35, .5) }], [.82, { z: .10, cy: -.26, shake: .1, ...Sh(1, .45, 2.6, 1.2, .2) }], [1, { ...Z, ...Sh(0) }]]),
  // something has got onto its back: it wrenches itself from side to side, and neither hand reaches
  buck: Clip.of(S, [
    [0, Z], [.10, { y: -.16, z: .10, pitch: .10, sp: .10, cp: .14, hp: -.20, jaw: .9, sick: 1.6, shake: .5, live: -.8, ...Hm(1, -2.20, 2.20, .10, -.6, -.5), ...Sh(1, 2.10, 2.10, .10, .5) }],
    [.26, { x: .12, y: -.20, z: .06, yaw: .20, roll: .05, sy: .20, cy: .34, cr: .12, sp: .04, cp: .04, hy: .60, hr: .14, jaw: .5, shake: .3, ...Hm(1, -1.55, 4.05, -.55, -2.70, -.3), ...Sh(1, 2.45, 1.70, -.30, .9), ...Lf(1, .06, .0, .20) }],
    [.44, { x: -.12, y: -.22, yaw: -.22, roll: -.06, sy: -.22, cy: -.36, cr: -.14, hy: -.60, hr: -.14, jaw: 1, shake: .6, ...Hm(1, -2.55, 1.90, -.20, .2, -.7), ...Sh(1, 1.70, 3.10, -.35, 1.2), ...Lf(1, .0, 0, 0), ...Rf(1, .06, 0, .24) }],
    [.62, { x: .12, y: -.24, z: .12, yaw: .22, roll: .07, pitch: .14, sy: .22, cy: .36, cr: .14, hy: .62, hr: .12, jaw: .6, shake: .4, ...Hm(1, -1.50, 4.10, -.60, -2.75, -.3), ...Sh(1, 2.45, 1.70, -.30, .9), ...Rf(1, .02, 0, .10) }],
    [.80, { x: -.08, y: -.26, z: .16, yaw: -.12, roll: -.05, pitch: .20, sp: .14, sy: -.10, cy: -.18, cp: .16, cr: -.08, hy: -.3, jaw: 1.1, shake: .7, ...Hm(1, -2.30, 1.70, .40, -.2, -.3), ...Sh(1, 2.10, 1.90, .30, .4) }],
    [.92, { x: 0, y: -.10, z: .04, yaw: 0, roll: 0, pitch: .04, sy: 0, cy: 0, cr: 0, hy: 0, hr: 0, jaw: .2, shake: .1, sick: .2, ...Hm(0), ...Sh(0), ...Lf(0), ...Rf(0) }], [1, Z]]),
  // seconds: drops to one knee, propped on the hammer, the core wide open; holds until released
  stagger: Clip.of(S, [
    [0, Z], [.20, { y: .02, z: -.18, pitch: -.12, sp: -.14, cp: -.22, cy: .14, hp: -.30, jaw: 1, core: .7, sick: 1.5, teal: -.5, shake: 1, live: -1, ...Hm(1, -2.42, 1.90, -.10, .1, -.3), ...Sh(1, 2.30, 1.90, -.10, .4), ...Rf(1, 0, .06, -.20, .2) }],
    [.62, { y: -.52, z: -.08, pitch: .06, sp: .04, cp: .02, cy: .04, hp: .1, core: 1, ...Hm(1, -1.82, 1.32, .98, -.2, -.1), ...Sh(1, 2.02, 1.32, .52, .1), ...Lf(1, .04, .06, .52), ...Rf(1, .02, .14, -.78, .8) }],
    [.84, { y: -.90, z: -.06, pitch: .10, roll: .03, sp: .06, cp: .04, cr: -.03, np: .20, hp: .30, hy: .20, hr: .16, jaw: .5, shake: .9, ...Hm(1, -1.62, 1.18, 1.02, -.12, -.05), ...Sh(1, 1.95, 1.02, .62, .05, .06, -.06), ...Lf(1, .10, 0, .82), ...Rf(1, .02, .05, -.88, 1.15) }], [.96, { y: -.84, shake: .3 }],
    [1.20, { y: -.87, z: -.06, pitch: .10, roll: .03, sp: .06, cp: .05, cy: .04, cr: -.03, np: .16, hp: .20, hy: .26, hr: .18, jaw: .4, core: 1, sick: .8, teal: -.55, heart: 1.5, spin: -.4, shake: 0, live: -1, ...Hm(1, -1.62, 1.22, 1.02, -.12, -.05), ...Sh(1, 1.95, 1.04, .62, .05, .06, -.06), ...Lf(1, .10, 0, .82), ...Rf(1, .02, .06, -.88, 1.15) }]]),
  // the hammer arm held down at its side: it stoops over it, heaves, and beats the air with the slab
  gripped: Clip.of(S, [
    [0, Z], [.06, { x: -.10, y: -.56, pitch: .08, roll: .17, sp: .08, sy: -.10, sr: .06, cp: .12, cy: -.16, cr: .16, hy: -.30, hr: .14, jaw: .9, core: .3, sick: .5, shake: .5, live: -.6, ...Hm(1, -1.80, 1.12, .84, -.95, -.08), ...Sh(1, 2.10, 2.00, .20, .5), ...Lf(1, .16, 0, .34), ...Rf(1, .06, .02, -.34, .12) }],
    [.24, { x: .06, y: -.50, yaw: .08, roll: .12, cy: -.02, cr: .12, hy: -.45, jaw: .4, shake: .9, ...Sh(1, 2.05, 2.60, -.10, .8) }], [.33, { x: -.08, y: -.62, yaw: -.10, roll: .20, cy: -.56, cr: .20, cp: .18, jaw: 1, shake: .3, ...Sh(1, 1.10, 1.90, 1.25, -.5) }], [.45, { x: .06, y: -.54, yaw: .04, roll: .13, cy: -.10, cr: .14, cp: .10, jaw: .4, shake: .8, ...Sh(1, 2.00, 1.80, .40, .3) }],
    [.60, { x: .08, y: -.48, yaw: .10, cy: 0, cp: .02, ...Sh(1, 2.10, 2.70, -.10, .9) }], [.69, { x: -.08, y: -.64, yaw: -.10, roll: .21, cy: -.36, cr: .22, cp: .20, jaw: 1, shake: .4, ...Sh(1, 1.05, 1.80, 1.30, -.5) }], [.84, { x: .06, y: -.54, yaw: .04, roll: .13, cy: -.10, cr: .14, cp: .08, jaw: .5, shake: 1, ...Sh(1, 2.00, 1.80, .40, .3) }],
    [1, { x: -.06, y: -.56, roll: .17, cy: -.16, cr: .16, jaw: .9, shake: .5, ...Hm(1, -1.80, 1.12, .84, -.95, -.08), ...Lf(1, .16, 0, .34), ...Rf(1, .06, .02, -.34, .12) }]]),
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
varying vec3 vBind, vBindN; uniform vec4 uGlow; uniform float uWTime, uWound; uniform sampler2D uDetail; float wFire = 0.;
float wH(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float wN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(wH(i), wH(i + vec3(1, 0, 0)), f.x), mix(wH(i + vec3(0, 1, 0)), wH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(wH(i + vec3(0, 0, 1)), wH(i + vec3(1, 0, 1)), f.x), mix(wH(i + vec3(0, 1, 1)), wH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
vec3 wH3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
/** Distance to the nearest edge between two broken pieces, and a number that belongs to that edge. */
vec2 wBreak(vec3 x) {
  vec3 n = floor(x), f = fract(x); float a = 9., b = 9.; vec3 ca = vec3(0.), cb = vec3(0.), ia = vec3(0.), ib = vec3(0.);
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec3 g = vec3(i, j, k), o = g + wH3(n + g) - f; float d = dot(o, o); if (d < a) { b = a; cb = ca; ib = ia; a = d; ca = o; ia = n + g; } else if (d < b) { b = d; cb = o; ib = n + g; } }
  return vec2(dot(.5 * (ca + cb), normalize(cb - ca + 1e-5)), wH3(ia + ib + .5).x);
}
vec4 wDet(vec3 p, vec3 a, vec3 dx, vec3 dy, float s) { return a.y > max(a.x, a.z) ? textureGrad(uDetail, p.xz * s, dx.xz * s, dy.xz * s) : a.x > a.z ? textureGrad(uDetail, p.zy * s, dx.zy * s, dy.zy * s) : textureGrad(uDetail, p.xy * s, dx.xy * s, dy.xy * s); }
/** Height of the worn surface in metres: pits and scratches over broad dents. */
float wRough(vec3 p, vec3 a, vec3 dx, vec3 dy) { return wDet(p, a, dx, dy, 2.1).b * .010 + wDet(p + .37, a, dx, dy, .62).b * .030; }
`;
/** Splits the emissive map into its two hues (teal seams, corrupted cracks), lets the light spread from the core, and adds stone grain up close. */
function wardenGlow(m: MeshStandardMaterial | undefined): { g: { x: number; y: number; z: number; w: number }; t: { value: number }; wound: { value: number } } {
  const g = { x: 1, y: 1, z: 1, w: 0 }, t = { value: 0 }, wound = { value: 0 };
  if (m) addPatch(m, 'wardenGlow', (s) => {
    s.uniforms.uGlow = { value: g }; s.uniforms.uWTime = t; s.uniforms.uWound = wound; s.uniforms.uDetail = U.uDetail;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind, vBindN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position; vBindN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace('#include <metalnessmap_fragment>', /* glsl */`#include <metalnessmap_fragment>
        float wDist = length(vViewPosition), wNear = 1. - smoothstep(5., 15., wDist), wStone = 1. - smoothstep(.12, .45, metalnessFactor); vec3 wA = abs(normalize(vBindN)), wDx = dFdx(vBind), wDy = dFdy(vBind); float wH0 = 0.;
        if (wNear > 0.) { // close up the stone is pitted and scratched, not smooth
          float d1 = wDet(vBind, wA, wDx, wDy, 2.1).b, d2 = wDet(vBind + .37, wA, wDx, wDy, .62).b, n = wN(vBind * 46.) * .6 + wN(vBind * 118.) * .4 - .5; wH0 = d1 * .010 + d2 * .030;
          diffuseColor.rgb *= mix(1., (.42 + 1.16 * d1) * (.62 + .76 * d2), wNear * (.35 + .65 * wStone)); diffuseColor.rgb *= 1. + n * .28 * wNear; roughnessFactor = clamp(roughnessFactor + (n * .22 + (.5 - d1) * .30) * wNear, .05, 1.); }
        if (uWound > .01) { // fractures run outward from the core as it takes harm; fire shows in them
          vec3 q = vBind + .11 * vec3(wN(vBind * 4.), wN(vBind * 4. + 7.), wN(vBind * 4. + 13.)) + .034 * vec3(wN(vBind * 19.), wN(vBind * 19. + 7.), wN(vBind * 19. + 13.)); vec2 c = wBreak(q * 2.3);
          float reach = distance(vBind, vec3(0., 2.98, .22)) / 4.6, open = smoothstep(c.y * .95, c.y * .95 + .30, uWound * 1.12 - reach * .42 + .10 - .30 * wN(vBind * 1.7 + 4.)), w = .030 * open * (.25 + 1.1 * wN(q * 9.)), l = (1. - smoothstep(w * .5, w + .003, c.x)) * step(.03, open), rim = (1. - smoothstep(w, w + .05, c.x)) * open;
          l *= wStone; rim *= wStone; diffuseColor.rgb *= (1. - .45 * rim) * (1. - .80 * l); wFire = l * (.18 + .82 * smoothstep(w * .75, 0., c.x)) * open; roughnessFactor = mix(roughnessFactor, 1., rim * .5); }`)
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
        if (wNear > 0.) { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection, hx = wRough(vBind + wDx, wA, wDx, wDy) - wRough(vBind, wA, wDx, wDy), hy = wRough(vBind + wDy, wA, wDx, wDy) - wRough(vBind, wA, wDx, wDy); hx += clamp(dFdx(wFire), -1., 1.) * -.012; hy += clamp(dFdy(wFire), -1., 1.) * -.012;
          vec3 gr = sign(det) * (hx * r1 + hy * r2) * wNear * (.18 + .57 * wStone); normal = normalize(abs(det) * normal - gr); }`)
      .replace('#include <emissivemap_fragment>', /* glsl */`
        vec3 wE = texture2D(emissiveMap, vEmissiveMapUv).rgb; float wSick = smoothstep(-.18, .18, (wE.r - wE.b) / (wE.r + wE.b + .02)), wD = distance(vBind, vec3(0., 2.98, .22));
        float wFront = uGlow.z * 5.4, wOn = smoothstep(wFront, wFront - .9, wD), wEdge = wOn * (1. - smoothstep(0., .9, abs(wD - wFront + .5))) * step(.01, uGlow.z) * step(uGlow.z, .995);
        float wPulse = .86 + .14 * sin(wD * 3.2 - uWTime * 2.1), wFlick = .80 + .30 * wN(vec3(vBind.xy * 2.3, uWTime * (1.1 + uGlow.w * 5.)));
        vec3 wBase = totalEmissiveRadiance; totalEmissiveRadiance *= wE * mix(uGlow.x * wPulse, uGlow.y * wFlick, wSick) * (wOn + wEdge * 2.5);
        if (wFire > 0.) totalEmissiveRadiance += wBase * mix(vec3(.50, .34, .04), vec3(1., .26, .03), clamp(uGlow.w * .9 + .5 * wN(vBind * 2. + uWTime * .3) - .15, 0., 1.)) * wFire * wOn * (.30 + .75 * uGlow.w) * (.55 + .9 * wN(vec3(vBind.xy * 3., uWTime * 2.2)));`);
  });
  return { g, t, wound };
}

/** Armour that comes off, with the phase it goes in; and how large each cluster of crystal has grown by phase 1, 2 and 3. */
const LOST: [string, number][] = [['pauldron_r1', 2], ['pectoral_r', 2], ['tasset_r', 2], ['arch_r', 3], ['pauldron_l1', 3], ['flank_l', 3], ['pectoral_l', 3]];
const GROWN = [[.5, .72, 1.15], [0, .92, 1.1], [.6, .85, 1.1], [.45, .8, 1.1], [0, .9, 1.1], [0, 0, 1], [.6, .8, 1.1], [0, .7, 1], [0, .6, 1], [0, .9, 1], [.5, .8, 1.1], [0, .6, 1]];
const LINKS = .424;
/** Three broken chains, hung in the world from the bones of the chest. They swing with every step and lie down with the body. */
class Chains {
  private readonly set: { b: number[]; p: Float32Array; o: Float32Array }[]; private readonly chest: number; private left = 0; private fresh = true;
  constructor(private readonly rig: Rig) { this.chest = rig.i('chest'); this.set = (['a4', 'b3', 'c3'] as const).map((c) => { const n = Number(c[1]); return { b: Array.from({ length: n }, (_, i) => rig.i(`chain_${c[0]}${i + 1}`)), p: new Float32Array((n + 1) * 3), o: new Float32Array((n + 1) * 3) }; }); }
  update(dt: number, v: ActorView, place: (b: number, x: number, y: number, z: number, q: Float32Array) => void): void {
    const rig = this.rig, cs = Math.cos(v.yaw), sn = Math.sin(v.yaw), c3 = this.chest * 3, c4 = this.chest * 4, cq = rig.mq, H = 1 / 90; this.left = Math.min(this.left + dt, H * 6); const steps = Math.floor(this.left / H); this.left -= steps * H;
    for (const c of this.set) {
      const { b, p, o } = c, n = b.length, a3 = b[0] * 3; rig.fk(b[0]); const mx = rig.mp[a3], my = rig.mp[a3 + 1], mz = rig.mp[a3 + 2], ax = v.x + mx * cs + mz * sn, ay = v.y + my, az = v.z - mx * sn + mz * cs;
      if (this.fresh || Math.hypot(ax - p[0], ay - p[1], az - p[2]) > 1.6) for (let i = 0; i <= n; i++) { p[i * 3] = o[i * 3] = ax; p[i * 3 + 1] = o[i * 3 + 1] = Math.max(v.y + .05, ay - i * LINKS); p[i * 3 + 2] = o[i * 3 + 2] = az; }
      const sx = p[0], sy = p[1], sz = p[2];
      for (let s = 1; s <= steps; s++) {
        const f = s / steps; p[0] = lerp(sx, ax, f); p[1] = lerp(sy, ay, f); p[2] = lerp(sz, az, f);
        for (let i = 1; i <= n; i++) for (let k = 0; k < 3; k++) { const j = i * 3 + k, q = p[j]; p[j] += (q - o[j]) * .955 - (k === 1 ? 20 * H * H : 0); o[j] = q; }
        for (let it = 0; it < 5; it++) {
          for (let i = 0; i < n; i++) { const j = i * 3, e = j + 3, dx = p[e] - p[j], dy = p[e + 1] - p[j + 1], dz = p[e + 2] - p[j + 2], d = Math.hypot(dx, dy, dz) || 1e-6, m = (d - LINKS) / d, w = i ? .5 : 0; p[j] += dx * m * w; p[j + 1] += dy * m * w; p[j + 2] += dz * m * w; p[e] -= dx * m * (1 - w); p[e + 1] -= dy * m * (1 - w); p[e + 2] -= dz * m * (1 - w); }
          for (let i = 1; i <= n; i++) this.out(p, i * 3, v, cs, sn, c3, c4);
        }
      }
      if (!steps) { p[0] = ax; p[1] = ay; p[2] = az; }
      for (let i = 0; i < n; i++) {
        const j = i * 3; let dx = p[j + 3] - p[j], dy = p[j + 4] - p[j + 1], dz = p[j + 5] - p[j + 2]; const l = Math.hypot(dx, dy, dz) || 1, wx = dx / l, wz = dz / l; dx = wx * cs - wz * sn; dy /= l; dz = wx * sn + wz * cs;
        // turn the chest's own frame until its downward axis lies along the link
        DN[0] = 0; DN[1] = -1; DN[2] = 0; qrot(DN, 0, cq.subarray(c4, c4 + 4) as Float32Array, 0, 0, -1, 0); const d = DN[0] * dx + DN[1] * dy + DN[2] * dz; CQ[0] = DN[1] * dz - DN[2] * dy; CQ[1] = DN[2] * dx - DN[0] * dz; CQ[2] = DN[0] * dy - DN[1] * dx; CQ[3] = 1 + d; if (CQ[3] < 1e-4) { CQ[0] = 1; CQ[1] = CQ[2] = CQ[3] = 0; } const m = Math.hypot(CQ[0], CQ[1], CQ[2], CQ[3]); for (let k = 0; k < 4; k++) CQ[k] /= m; qmul(CQ, 0, CQ, 0, cq as Float32Array, c4);
        const ox = p[j] - v.x, oz = p[j + 2] - v.z; place(b[i], ox * cs - oz * sn, p[j + 1] - v.y, ox * sn + oz * cs, CQ);
      }
    }
    this.fresh = false;
  }
  /** Out of the chest, and off the floor. */
  private out(p: Float32Array, j: number, v: ActorView, cs: number, sn: number, c3: number, c4: number): void {
    const rig = this.rig, wx = p[j] - v.x, wz = p[j + 2] - v.z; IQ[0] = -rig.mq[c4]; IQ[1] = -rig.mq[c4 + 1]; IQ[2] = -rig.mq[c4 + 2]; IQ[3] = rig.mq[c4 + 3]; qrot(DN, 0, IQ, 0, wx * cs - wz * sn - rig.mp[c3], p[j + 1] - v.y - rig.mp[c3 + 1], wx * sn + wz * cs - rig.mp[c3 + 2]);
    const y = DN[1] + rig.rest[c3 + 1]; let x = DN[0], z = DN[2], hit = false; if (y > 2.2 && y < 3.7) for (const [hx, z0, z1] of BULK) if (Math.abs(x) < hx && z > z0 && z < z1) { const a = hx - Math.abs(x), b = z - z0, c = z1 - z; hit = true; if (a < b && a < c) x = Math.sign(x) * hx; else if (b < c) z = z0; else z = z1; }
    if (hit) { for (let k = 0; k < 4; k++) IQ[k] = rig.mq[c4 + k]; qrot(DN, 0, IQ, 0, x, DN[1], z); const mx = DN[0] + rig.mp[c3], mz = DN[2] + rig.mp[c3 + 2]; p[j] = v.x + mx * cs + mz * sn; p[j + 1] = v.y + DN[1] + rig.mp[c3 + 1]; p[j + 2] = v.z - mx * sn + mz * cs; }
    if (p[j + 1] < v.y + .05) p[j + 1] = v.y + .05;
  }
}
/** Crystal lit from within: hot at the root, bright where the edge is seen against the dark. */
function growthGlow(m: MeshStandardMaterial | undefined): { value: number } {
  const k = { value: 0 }; if (m) { m.roughness = .55; addPatch(m, 'growthGlow', (s) => { s.uniforms.uHeat = k; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHeat;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    { float f = 1. - abs(dot(normalize(normal), normalize(vViewPosition))), b = smoothstep(.45, 1., vEmissiveMapUv.y); totalEmissiveRadiance += uHeat * (vec3(1., .34, .05) * (.10 + .55 * f * f) + vec3(1., .24, .03) * b * .9); }`); }); }
  return k;
}
const DN = new Float32Array(3), CQ = new Float32Array(4), IQ = new Float32Array(4), BULK = [[.99, -.50, .55], [.70, -.82, 0]] as const;

export function createWardenAnimator(root: Object3D): Animator {
  const rig = new Rig(root), mats = ownMaterials(root), light = wardenGlow(mats.get('warden_body')), heat = growthGlow(mats.get('warden_growth')), m = new Motion(S.count), V = new Float32Array(3), Q = new Float32Array(4), Q2 = new Float32Array(4), SL = new Float32Array(2), i = (n: string): number => rig.i(n);
  const hips = i('hips'), spine = i('spine'), chest = i('chest'), neck = i('neck'), head = i('head'), jaw = i('jaw'), pivot = i('core_pivot'), ring = i('key_ring'), keys = [1, 2, 3, 4, 5, 6].map((n) => i('key' + n)), frags = [1, 2, 3, 4].map((n) => i('frag' + n)), lost = LOST.map(([n, at]) => ({ b: i('brk_' + n), at })), grow = GROWN.map((g, n) => ({ b: i(`grow${n + 1}`), g, s: g[0] })), chains = new Chains(rig), sL = i('core_shutter_l'), sR = i('core_shutter_r'), shield = i('shield'), slab = i('farm_l');
  const limb = (a: string, b: string, e: string): Limb => { const h = i(e) * 3; return new Limb(rig, i(a), i(b), rig.rest[h], rig.rest[h + 1], rig.rest[h + 2]); };
  const arms = [{ side: 1, clav: i('clav_l'), hand: i('hand_l'), limb: limb('uarm_l', 'farm_l', 'hand_l'), o: S.lw }, { side: -1, clav: i('clav_r'), hand: i('hand_r'), limb: limb('uarm_r', 'farm_r', 'hand_r'), o: S.rw }];
  const legs = [{ side: 1, foot: i('foot_l'), toe: i('toe_l'), limb: limb('thigh_l', 'shin_l', 'foot_l'), o: S.aw }, { side: -1, foot: i('foot_r'), toe: i('toe_r'), limb: limb('thigh_r', 'shin_r', 'foot_r'), o: S.bw }];
  const fall = FALL.map(([n, at, dur, x, y, z, a, b, c, hop]) => { const q = new Float32Array(4); qeuler(q, 0, a, b, c); if (n === 'shield') { const y = new Float32Array(4); qeuler(y, 0, 0, -1.012, 0); qmul(q, 0, q, 0, y, 0); } return { b: i(n), at, dur, x, y, z, hop, q, p0: new Float32Array(3), q0: new Float32Array([0, 0, 0, 1]) }; });
  const feet = new Feet(HOME, [0, .5]), gait: Gait = { duty: .64, stride: 1.5, lift: .28, settle: .62, slack: .30 }, seed = Math.random() * 40;
  { const b = mats.get('warden_body'); if (b) b.aoMapIntensity = .72; } // joints that are hidden until it falls apart are not black holes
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
        const g = A.side < 0 && act === 'gripped' ? clamp(v.extra.gw ?? 0) : 0; // in somebody's teeth, and it goes where they go
        if (w <= .001) continue; const hx = lerp(c[o + 1] + jx * 1.5, v.extra.gx ?? 0, g), hy = lerp(c[o + 2] + jy * 1.5 + thud * .1, v.extra.gy ?? 0, g), hz = lerp(c[o + 3], v.extra.gz ?? 0, g);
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
      // ---- what has come off, and what grows out of it
      const stage = v.extra.broken ?? 0; for (const l of lost) rig.s[l.b] = stage >= l.at ? 1e-4 : 1;
      for (const [n, e] of grow.entries()) { const to = act === 'death' ? e.g[Math.max(0, stage - 1)] * (1 - smooth(.10, .34, ph)) : e.g[Math.max(0, stage - 1)]; e.s += (to - e.s) * ease(dt, act === 'death' ? .05 : .55); rig.s[e.b] = Math.max(1e-4, e.s * (1 + .025 * Math.sin(time * (1.3 + rage) + n * 1.7) * on)); }
      chains.update(dt, v, place); rig.apply();
      // ---- light
      const beat = Math.pow(.5 + .5 * Math.sin(time * (2.0 + rage * 2.2)), 3); light.t.value = time; light.g.z = wake; light.g.w = rage; light.wound.value += (clamp(v.extra.wound ?? 0) - light.wound.value) * ease(dt, .25); light.g.x = Math.max(0, 1 + c[S.teal]) * lerp(1, .55, rage); light.g.y = Math.max(0, .75 + rage * 1.5 + c[S.sick]);
      heat.value = act === 'death' ? Math.max(.02, 1 - ph * 2.5) : .10 + (.35 + 1.1 * rage) * on * (.7 + .45 * beat); glow(mats.get('warden_body'), 1); glow(mats.get('warden_growth'), .3 + heat.value); glow(mats.get('warden_core'), Math.max(.02, (.35 + .45 * core + .22 * beat + c[S.heart]) * smooth(0, .25, wake)));
    },
  };
}
