import type { Object3D } from 'three';
import { channels, clamp, Clip, ease, Feet, glow, individual, lerp, Limb, Motion, ownMaterials, qeuler, qmat, qrot, Rig, slope, smooth, Trail, twitch, wobble, type Gait } from './skitterer';
import type { ActorView, Animator } from './types';

/*
 * Orc guard. Stands at its post with the axe grounded, advances behind the flat of the blade, and puts its whole weight
 * into every swing. attack1 is a waist-high sweep, attack2 an overhead chop that sticks in the floor, special a shove.
 * The axe is posed on its own and the hands are solved onto the haft: at rest it lies along +Z from the right fist, edge
 * down; pitch -90 degrees stands it up, heading turns it to its left, roll +90 degrees leads with the edge to the left.
 */
const S = channels('x', 'y', 'z', 'pitch', 'yaw', 'roll', 'sp', 'sy', 'cp', 'cy', 'cr', 'np', 'hp', 'hy', 'hr', 'jaw', 'live', 'shake', 'eyes', 'st',
  'ax', 'ay', 'az', 'ap', 'ah', 'ar', 'rs', 'ls', 'fix', 'rw', 'lw', 'lx', 'ly', 'lz', 'le', 'rx', 'ry', 'rz', 'kw', 'kx', 'ky', 'kz');
type P = Partial<Record<Exclude<keyof typeof S, 'count'>, number>>;
const HOME = [[.225, 0, .040], [-.225, 0, .040]], ANKLE = [-.010, .135, -.085], CHEST = [0, 1.38, -.06], FIST = [.055, -.1675, .0375];
/** Where the axe is held (point under the right fist's rest grip), how it points, and how far the hands slide along it. */
const A = (x: number, y: number, z: number, p: number, h: number, r = 0, rs = 0, ls = -.36): P => ({ ax: x, ay: y, az: z, ap: p, ah: h, ar: r, rs, ls });
/** Left hand off the haft: a wrist position and how far the elbow lifts. */
const F = (x: number, y: number, z: number, e = 0): P => ({ lw: 0, lx: x, ly: y, lz: z, le: e });
const K = (w: number, x = 0, y = 0, z = 0): P => ({ kw: w, kx: x, ky: y, kz: z });
const BODY: P = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, sp: 0, sy: 0, cp: 0, cy: 0, cr: 0, np: 0, hp: 0, hy: 0, hr: 0, jaw: 0, live: 0, shake: 0, eyes: 0, st: 0, fix: 0, rw: 1, lw: 1, lx: .42, ly: 1.02, lz: .16, le: .4, rx: -.45, ry: .95, rz: .15, ...K(0) };
const READY: P = { ...BODY, cy: -.10, st: .35, ...A(-.13, 1.15, .49, -1.05, -.50, 0, .02, -.32) };
const POST: P = { ...BODY, ...A(-.60, .525, .30, -1.571, -1.35, 0, .36, -.1), ...F(.42, 1.03, .10, .9) };
const CARRY: P = { ...BODY, ...A(-.36, 1.16, .36, -2.28, .06, 0, -.10, -.36), ...F(.52, .88, .06, 0) };
const SHIELD: P = { ...BODY, y: -.05, sp: .06, cy: .22, hy: -.22, st: .55, ...A(.38, 1.04, .50, -.76, -1.52, 0, .40, -.10) };
/** The other way of standing behind the axe: the haft held up crosswise, blade out to the right. */
const BAR: P = { ...BODY, y: -.07, sp: .05, cp: .05, cy: -.06, hy: .06, hp: -.06, st: -.45, ...A(.02, 1.30, .56, -.13, -1.571, 0, .38, -.36) };
const Q90 = 1.571;

const ST: Record<string, Clip> = {
  // the sweep: wound right round behind it, then flat across everything in front
  attack1: Clip.of(S, [
    [0, READY],
    [.40, { y: -.05, z: -.05, yaw: -.18, cy: -.40, sp: .04, hy: .45, jaw: .3, st: .1, live: -.5, fix: .8, ...A(-.36, 1.20, .30, -.70, -1.30, .9) }],
    [.80, { y: -.10, z: -.09, x: -.05, yaw: -.30, cy: -.62, sp: .05, cr: -.06, hy: .80, jaw: .8, st: -.3, live: -.8, fix: 1, eyes: .5, ...A(-.50, 1.22, .06, -.16, -2.05, Q90) }],
    [1.0, { y: -.11, yaw: -.34, cy: -.68, hy: .86, jaw: 1, shake: .3, ...A(-.51, 1.22, .03, -.12, -2.18, Q90) }],
    [1.22, { x: .02, z: .10, y: -.12, yaw: -.04, sp: .10, cy: -.18, hy: .2, jaw: 1.1, shake: 0, st: .4, ...A(-.30, 1.08, .52, .10, -.86, Q90) }],
    [1.42, { x: .04, z: .15, y: -.13, yaw: .22, sp: .13, cy: .36, cr: .05, hy: -.35, st: .8, ...A(.12, 1.04, .62, .08, .55, Q90) }],
    [1.72, { x: .05, z: .14, y: -.12, yaw: .38, sp: .10, cy: .72, cr: .10, hy: -.75, jaw: .7, eyes: .2, ...A(.40, 1.14, .38, -.12, 1.75, Q90) }],
    [2.05, { yaw: .40, cy: .78, hy: -.8, jaw: .4, st: .8, ...A(.42, 1.17, .30, -.16, 2.02, Q90 + .1) }],
    [2.50, { x: .02, y: -.08, z: .06, yaw: .16, cy: .30, sp: .10, cr: .02, hy: -.3, jaw: .3, live: -.3, eyes: 0, fix: .6, ...A(.10, 1.06, .50, -.35, .50, .9) }], [3, READY]]),
  // the chop: up on its toes, everything it has, and the blade is stuck
  attack2: Clip.of(S, [
    [0, READY],
    [.30, { y: -.10, z: -.04, sp: .10, cp: .08, cy: -.12, jaw: .3, live: -.6, fix: .8, ...A(-.16, 1.06, .52, -1.0, -.20) }],
    [.72, { y: .02, z: -.08, pitch: -.10, sp: -.14, cp: -.18, cy: 0, hp: .20, jaw: .9, st: .7, live: -1, fix: 1, eyes: .6, ...A(-.11, 1.90, .26, -2.10, .0) }],
    [1.0, { y: .04, z: -.10, pitch: -.13, sp: -.18, cp: -.22, hp: .26, jaw: 1.2, shake: .5, eyes: 1, ...A(-.11, 1.99, .16, -2.52, .0) }],
    [1.14, { y: .03, z: .02, pitch: .04, sp: .02, cp: .04, hp: .05, shake: 0, ...A(-.09, 1.95, .52, -1.35, .0) }],
    [1.30, { y: -.20, z: .16, pitch: .30, sp: .24, cp: .26, hp: -.30, jaw: 1, st: 1.1, ...A(-.05, .74, .88, .50, .0) }],
    [1.36, { y: -.23, z: .16, pitch: .33, sp: .26, cp: .28, hp: -.34, ...A(-.05, .665, .88, .56, .0) }],
    [2.02, { y: -.21, pitch: .31, sp: .25, cp: .27, hp: -.36, hy: 0, jaw: .4, eyes: .1, ...A(-.05, .67, .88, .555, .0) }],
    // wrenching at it
    [2.18, { z: .08, pitch: .22, cr: .10, hr: -.12, jaw: .8, shake: .8, ...A(-.05, .69, .86, .54, .03) }], [2.30, { z: .15, pitch: .30, cr: -.02, hr: 0, jaw: .3, shake: 0, ...A(-.05, .67, .88, .555, .0) }],
    [2.46, { z: .05, pitch: .18, cr: -.10, hr: .12, jaw: .9, shake: 1, ...A(-.05, .70, .85, .53, -.03) }], [2.55, { y: -.20, z: .12, pitch: .26, cr: 0, hr: 0, shake: .4, ...A(-.05, .68, .87, .55, .0) }],
    [2.68, { y: -.10, z: -.06, pitch: .02, sp: .08, cp: .06, hp: -.05, jaw: .7, shake: 0, st: .7, fix: 1, eyes: 0, ...A(-.12, 1.02, .60, -.25, -.1) }], [3, READY]]),
  // a shove with the haft held crosswise
  special: Clip.of(S, [
    [0, READY],
    [.55, { y: -.10, z: -.12, pitch: -.04, sp: -.03, cp: -.06, cy: .05, hp: .10, jaw: .5, st: -.5, live: -.6, fix: .9, ...A(.02, 1.26, .40, -.06, -Q90, 0, .38, -.36) }],
    [1.0, { y: -.12, z: -.15, pitch: -.06, jaw: .7, shake: .2, fix: 1, ...A(.02, 1.27, .37, -.05, -Q90, 0, .38, -.36) }],
    [1.35, { y: -.10, z: .20, pitch: .16, sp: .10, cp: .10, hp: -.18, jaw: 1.1, st: .9, shake: 0, ...A(.02, 1.30, .92, -.02, -Q90, 0, .38, -.36) }],
    [2.0, { z: .18, pitch: .14, jaw: .7, ...A(.02, 1.28, .88, -.04, -Q90, 0, .38, -.36) }],
    [2.5, { y: -.05, z: .04, pitch: .04, sp: .03, cp: .02, hp: 0, jaw: .2, st: .4, live: -.2, fix: .5, ...A(-.08, 1.15, .56, -.55, -1.1, 0, .16, -.36) }], [3, READY]]),
  // the same road back again, with the other edge
  attack3: Clip.of(S, [
    [0, READY],
    [.45, { y: -.06, z: -.02, x: .03, yaw: .22, sp: .05, cy: .44, hy: -.45, jaw: .4, st: .6, live: -.5, fix: .8, ...A(.30, 1.16, .40, -.40, 1.10, -.9) }],
    [.82, { y: -.10, z: -.05, yaw: .40, cy: .78, cr: .06, hy: -.82, jaw: .8, st: .7, live: -.8, fix: 1, eyes: .5, ...A(.43, 1.19, .27, -.14, 2.00, -Q90) }], [1.0, { yaw: .43, cy: .84, hy: -.88, jaw: 1, shake: .3, ...A(.44, 1.20, .23, -.12, 2.15, -Q90) }],
    [1.22, { x: -.02, z: .10, y: -.12, yaw: .10, sp: .10, cy: .20, hy: -.2, jaw: 1.1, shake: 0, st: .2, ...A(.16, 1.06, .56, .08, .72, -Q90) }], [1.42, { x: -.04, z: .15, y: -.13, yaw: -.16, sp: .12, cy: -.30, cr: -.05, hy: .35, st: -.5, ...A(-.22, 1.04, .60, .06, -.70, -Q90) }],
    [1.74, { z: .13, y: -.12, yaw: -.32, sp: .08, cy: -.62, cr: -.08, hy: .75, jaw: .7, eyes: .2, ...A(-.48, 1.12, .30, -.10, -1.80, -Q90) }], [2.10, { yaw: -.33, cy: -.66, hy: .8, jaw: .4, ...A(-.50, 1.15, .22, -.14, -2.02, -Q90) }],
    [2.52, { x: 0, y: -.07, z: .04, yaw: -.12, cy: -.28, sp: .06, cr: 0, hy: .3, jaw: .3, live: -.3, eyes: 0, st: .1, fix: .6, ...A(-.28, 1.13, .46, -.55, -.95, -.6) }], [3, READY]]),
  // the sole of its boot, flat against whoever came too near
  attack6: Clip.of(S, [
    [0, READY], [.50, { y: -.07, z: -.07, x: .09, pitch: -.08, sp: -.06, cp: -.02, cy: -.16, hp: -.05, jaw: .4, st: .5, live: -.6, fix: .6, ...A(-.26, 1.24, .44, -1.15, -.55, 0, .06, -.34) }],
    [1.0, { y: -.05, z: -.12, x: .13, pitch: -.20, sp: -.02, cp: .10, hp: .05, jaw: .8, shake: .2, ...A(-.30, 1.27, .40, -1.2, -.6, 0, .06, -.34) }], [1.32, { y: -.07, z: .10, x: .11, yaw: .20, pitch: -.30, sp: .10, cp: .16, cy: -.26, hp: .12, jaw: 1.2, shake: 0, ...A(-.36, 1.28, .34, -1.3, -.8, 0, .06, -.34) }],
    [1.80, { z: .12, pitch: -.26, jaw: .8 }], [2.35, { y: -.10, z: .14, x: .02, yaw: .04, pitch: .08, sp: .08, cp: .05, cy: -.12, hp: -.05, jaw: .3, st: .2, live: -.3, fix: .3, ...A(-.16, 1.12, .50, -1.0, -.5, 0, .03, -.32) }], [3, READY]]),
  // low from behind its heel and up past somebody's chin
  attack7: Clip.of(S, [
    [0, READY], [.50, { y: -.12, z: -.04, yaw: -.20, sp: .12, cy: -.38, cp: .06, hy: .42, hp: -.1, jaw: .4, st: .3, live: -.6, fix: .8, ...A(-.40, .92, .34, .10, -1.1, 2.4) }],
    [1.0, { y: -.20, z: -.08, x: -.05, yaw: -.30, sp: .18, cp: .10, cy: -.58, cr: -.10, hy: .68, hp: -.2, jaw: .9, st: .2, live: -.8, shake: .3, fix: 1, eyes: .7, ...A(-.46, .78, .14, .46, -1.9, 2.7) }],
    [1.24, { y: -.14, z: .08, x: 0, yaw: 0, sp: .12, cp: .04, cy: -.10, cr: 0, hy: .1, hp: 0, jaw: 1.2, shake: 0, st: .7, ...A(-.16, .90, .62, .18, -.35, 2.9) }], [1.42, { y: -.02, z: .14, x: .03, yaw: .18, sp: -.02, cp: -.10, cy: .30, cr: .06, hy: -.25, hp: .12, st: .9, ...A(.10, 1.34, .60, -.75, .30, 2.9) }],
    [1.72, { y: .02, z: .12, yaw: .26, pitch: -.06, sp: -.10, cp: -.16, cy: .48, hy: -.45, hp: .18, jaw: .8, eyes: .2, ...A(.24, 1.70, .36, -1.55, .60, 2.8) }], [2.05, { cy: .5, ...A(.25, 1.72, .30, -1.72, .62, 2.7) }],
    [2.55, { x: 0, y: -.06, z: .04, yaw: .06, pitch: 0, sp: .04, cp: 0, cy: .08, cr: 0, hy: -.1, hp: 0, jaw: .2, eyes: 0, st: .4, live: -.3, fix: .5, ...A(-.06, 1.28, .50, -1.2, -.1, 1.0, .01, -.33) }], [3, READY]]),
  // meets the blow with the haft and heaves it away
  catch: Clip.of(S, [
    [0, READY], [.16, { y: -.10, z: -.05, sp: .04, cp: .06, cy: .05, hp: -.08, jaw: .5, st: -.5, live: -.8, fix: .8, ...A(.02, 1.50, .52, -.25, -Q90, 0, .38, -.36) }], [.42, { y: -.12, z: -.08, jaw: .7, shake: .4, fix: 1, ...A(.02, 1.50, .48, -.22, -Q90, 0, .38, -.36) }],
    [.60, { y: -.06, z: .12, yaw: -.12, sp: .06, cp: .02, cy: -.26, hy: .2, jaw: 1.2, shake: 0, st: .6, ...A(-.16, 1.46, .74, .10, -1.9, 0, .34, -.36) }], [.80, { z: .10, cy: -.28, jaw: .7, ...A(-.18, 1.40, .68, .0, -1.9, 0, .30, -.36) }], [1, READY]]),
  // leans back out of the way, which nobody expects of anything that wide
  sway: Clip.of(S, [
    [0, READY], [.20, { y: -.12, z: -.16, pitch: -.18, sp: -.18, cp: -.20, cr: .10, hp: .30, jaw: .3, st: 1.0, live: -1, fix: .4, ...A(-.28, 1.14, .36, -1.25, -.75, 0, .03, -.32) }], [.55, { y: -.14, z: -.20, pitch: -.24, sp: -.20, cp: -.22, hp: .34, jaw: .5, ...A(-.30, 1.14, .32, -1.3, -.8, 0, .03, -.32) }],
    [.80, { y: -.10, z: -.05, pitch: 0, sp: .04, cp: .04, cr: 0, hp: 0, jaw: .9, st: .6, eyes: .6, live: -.4 }], [1, READY]]),
  // the butt of the haft, straight in under the ribs
  attack4: Clip.of(S, [
    [0, READY], [.50, { y: -.07, z: -.10, yaw: -.16, cy: -.34, sp: -.02, hy: .42, jaw: .4, st: .7, live: -.6, fix: .8, ...A(-.36, 1.20, .16, -.20, -2.45, 0, .08, -.42) }],
    [1.0, { y: -.09, z: -.15, yaw: -.22, cy: -.46, hy: .58, jaw: .7, shake: .2, fix: 1, ...A(-.38, 1.20, .03, -.10, -2.92, 0, .08, -.42) }], [1.40, { y: -.10, z: .20, yaw: .12, pitch: .10, sp: .08, cy: .24, hy: -.24, jaw: 1.1, shake: 0, st: 1.1, ...A(-.14, 1.24, .62, -.05, -3.06, 0, .08, -.42) }],
    [1.95, { z: .20, yaw: .14, cy: .26, jaw: .7, ...A(-.13, 1.23, .60, -.06, -3.06, 0, .08, -.42) }], [2.45, { y: -.05, z: .04, yaw: 0, pitch: .02, sp: .02, cy: -.10, hy: .05, jaw: .2, st: .6, live: -.3, fix: .6, ...A(-.28, 1.18, .40, -.60, -1.7, 0, .05, -.38) }], [3, READY]]),
  // the axe goes back over the shoulder, three strides, and it all comes down across
  attack5: Clip.of(S, [
    [0, READY], [.40, { y: -.08, z: -.06, yaw: -.12, sp: .04, cy: -.28, hy: .3, jaw: .4, st: .2, live: -.5, fix: .7, ...A(-.40, 1.36, .30, -1.60, -.55, .5) }],
    [.85, { y: -.12, z: -.12, yaw: -.24, pitch: .04, sp: .03, cp: -.05, cy: -.52, cr: -.06, hy: .66, jaw: 1.0, st: -.4, live: -.8, fix: .5, eyes: .8, ...A(-.46, 1.66, .06, -2.35, -.40, .6) }], [1.0, { z: -.13, pitch: .06, shake: .4, jaw: 1.2, ...A(-.46, 1.68, .02, -2.45, -.40, .6) }],
    [1.32, { y: -.04, z: .06, pitch: .16, cy: -.44, hy: .50, shake: .2, live: 0, ...A(-.42, 1.72, .14, -2.20, -.35, .6) }], [1.62, { y: -.10, z: .14, yaw: -.02, pitch: .16, sp: .10, cp: .10, cy: -.05, hy: .10, shake: 0, st: .6, ...A(-.18, 1.42, .70, -.80, -.10, .6) }],
    [1.88, { y: -.20, z: .18, yaw: .20, pitch: .20, sp: .18, cp: .18, cy: .35, cr: .10, hp: -.15, hy: -.35, jaw: 1.0, st: 1.1, live: -.8, ...A(.16, .78, .74, .42, .62, .7) }], [2.10, { y: -.22, yaw: .26, cy: .46, hy: -.45, eyes: .1, ...A(.30, .72, .58, .40, 1.05, .8) }],
    [2.50, { y: -.18, yaw: .22, pitch: .18, cy: .38, jaw: .6, ...A(.29, .74, .56, .36, 1.00, .8) }], [2.78, { y: -.08, z: .04, yaw: .06, pitch: .05, sp: .06, cp: .04, cy: .05, cr: 0, hp: 0, hy: -.05, jaw: .3, live: -.3, eyes: 0, st: .6, fix: .3, ...A(.02, 1.02, .54, -.55, .10, .3) }], [3, READY]]),
  // the butt of the axe on the floor, twice, then a roar with the blade in the air
  taunt: Clip.of(S, [
    [0, { ...READY }], [.10, { fix: 1, y: 0, live: -.6, ...A(-.52, .74, .42, -1.50, -1.0, 0, .30, -.1), ...F(.50, 1.02, .16, .6) }], [.16, { y: -.03, sp: .04, ...A(-.52, .52, .42, -1.55, -1.0, 0, .30, -.1) }],
    [.24, { y: .01, ...A(-.52, .76, .42, -1.50, -1.0, 0, .30, -.1) }], [.30, { y: -.05, sp: .08, cp: .06, hp: .10, jaw: .2, st: .3, ...A(-.52, .52, .42, -1.55, -1.0, 0, .30, -.1), ...F(.50, 1.00, .20, .6) }],
    [.46, { y: -.04, z: .05, pitch: -.04, sp: -.10, cp: -.20, cy: -.14, hp: -.22, hy: .1, jaw: 1.5, shake: 1.4, eyes: 1.2, st: .8, ...A(-.66, 1.78, .18, -1.75, -.7, 0, .02, -.1), ...F(.80, 1.16, .30, .7) }],
    [.66, { pitch: -.05, hr: .10, jaw: 1.35, shake: 1.6, ...A(-.70, 1.83, .14, -1.90, -.8, 0, .02, -.1), ...F(.84, 1.20, .26, .8) }], [.78, { hr: -.08, cp: -.16, jaw: 1.4, shake: 1.1 }],
    [.90, { y: -.04, z: .02, pitch: 0, sp: 0, cp: 0, cy: -.1, hp: 0, hy: 0, hr: 0, jaw: .3, shake: 0, eyes: .3, fix: .3, ...A(-.32, 1.24, .50, -1.2, -.6, 0, .02, -.30), lx: .20, ly: .95, lz: .40 }], [1, READY]]),
  hit: Clip.of(S, [
    [0, READY], [.18, { y: -.04, z: -.10, pitch: -.08, yaw: .10, roll: .04, sp: -.06, cp: -.08, cy: .20, cr: .08, hp: -.08, hy: -.1, hr: .20, jaw: .9, eyes: -.3, ...A(-.12, 1.14, .50, -1.2, -.4) }],
    [.5, { y: -.06, z: -.05, cy: 0, hp: .10, hr: -.04, jaw: .3 }], [1, READY]]),
  // off the edge of a gallery: gathers itself, and the axe goes up on the way down
  leap: Clip.of(S, [
    [0, READY], [.14, { y: -.27, z: .02, pitch: .22, sp: .16, cp: .12, hp: -.28, jaw: .5, st: .5, live: -.8, fix: .9, eyes: .5, ...A(-.24, .92, .44, -1.1, -.5) }], [.22, { y: -.29, pitch: .25, jaw: .9, shake: .3 }],
    [.32, { y: .05, z: .05, pitch: -.02, sp: -.02, cp: -.06, hp: -.05, jaw: 1.2, shake: 0, st: .3, fix: 1, ...A(-.18, 1.52, .44, -1.55, -.1) }], [.55, { y: .03, z: 0, pitch: -.10, sp: -.12, cp: -.16, hp: .02, jaw: 1.4, eyes: 1, ...A(-.11, 1.97, .18, -2.45, .0) }],
    [.86, { y: .0, pitch: .08, sp: -.06, cp: -.14, hp: -.10, st: .55, ...A(-.11, 2.00, .15, -2.55, .0) }], [1, { y: -.02, pitch: .18, sp: .08, cp: .04, hp: -.2, ...A(-.08, 1.72, .66, -1.0, .0) }]]),
  // and the floor comes up: down on its haunches, the blade in the stone before it, and up again with a snarl
  land: Clip.of(S, [
    [0, { y: -.14, z: .08, pitch: .28, sp: .20, cp: .22, hp: -.28, jaw: 1, st: .6, live: -1, fix: 1, eyes: .8, shake: .4, ...A(-.06, 1.06, .84, .12, .0) }], [.12, { y: -.36, z: .10, pitch: .36, sp: .28, cp: .28, hp: -.40, jaw: .6, st: .6, shake: .2, ...A(-.05, .62, .88, .58, .0) }],
    [.42, { y: -.33, pitch: .33, sp: .26, cp: .25, hp: -.52, jaw: .3, shake: 0, eyes: 1.1, ...A(-.05, .64, .87, .56, .0) }], [.66, { y: -.13, z: -.04, pitch: .06, sp: .08, cp: .06, hp: -.16, jaw: 1.1, fix: .9, ...A(-.11, .98, .62, -.3, -.1) }], [.84, { y: -.04, cp: -.06, hp: -.08, jaw: 1, fix: .5, ...A(-.16, 1.06, .54, -1.0, -.4) }], [1, READY]]),
  // a beast on its back: bent under the weight, wrenching round, the free hand clutching over its shoulder at nothing
  buck: Clip.of(S, [
    [0, READY], [.10, { y: -.16, z: .06, pitch: .18, sp: .12, cp: .14, hp: -.30, jaw: 1.2, eyes: .8, live: -.8, st: .7, fix: .6, shake: .4, ...A(-.52, .95, .30, -.6, -.9), ...F(.40, 1.40, .20, .8) }],
    [.28, { x: .05, y: -.15, yaw: .24, roll: .06, sy: .16, cy: .32, cr: .10, hy: .45, hr: .15, jaw: .7, shake: .2, ...A(-.60, 1.02, .16, -.5, -1.2), ...F(.24, 1.86, -.12, 1.0) }],
    [.46, { x: -.05, y: -.18, yaw: -.24, roll: -.06, sy: -.16, cy: -.32, cr: -.10, hy: -.45, hr: -.15, jaw: 1.2, shake: .5, ...A(-.62, 1.10, -.02, -.3, -1.5), ...F(.44, 1.45, .10, .8) }],
    [.64, { x: .05, y: -.17, yaw: .22, roll: .06, sy: .16, cy: .32, cr: .10, hy: .45, hr: .12, jaw: .8, shake: .2, ...A(-.60, 1.02, .16, -.5, -1.2), ...F(.22, 1.88, -.14, 1.0) }],
    [.82, { x: 0, y: -.20, z: .10, pitch: .26, yaw: -.06, sp: .16, cp: .16, sy: 0, cy: -.05, cr: 0, hy: 0, hr: 0, hp: -.2, jaw: 1.1, shake: .5, ...A(-.46, .92, .44, -.8, -.7), ...F(.42, 1.10, .30, .8) }], [1, READY]]),
  // a bird in its face: flinches at every peck, a hand before its eyes, and then a swipe at the place where she was
  swat: Clip.of(S, [
    [0, READY], [.09, { y: -.05, z: -.05, pitch: -.06, sp: -.06, cp: -.08, cy: .06, hp: .16, hy: .10, hr: .14, jaw: .8, eyes: -.9, live: -.7, fix: .5, ...A(-.40, 1.00, .34, -.8, -.8), ...F(.30, 1.62, .46, .9) }], [.20, { hp: -.04, hy: -.16, hr: -.10, jaw: .4, ...F(.20, 1.74, .44, 1.0) }], [.30, { z: -.08, hp: .18, hy: .14, hr: .16, jaw: 1, ...F(.28, 1.66, .42, 1.0) }],
    [.40, { hp: -.02, hy: -.12, hr: -.08 }], [.50, { z: -.06, cy: .26, yaw: .10, hp: .14, hy: -.10, hr: .08, jaw: .9, ...F(.74, 1.78, .18, 1.1) }], [.60, { cy: .34, yaw: .14, shake: .3, ...F(.86, 1.86, .02, 1.2) }],
    [.74, { z: .06, y: -.07, pitch: .05, sp: .06, cp: .06, cy: -.30, yaw: -.12, hp: -.04, hy: .24, hr: -.06, jaw: 1.3, eyes: -.2, shake: 0, ...F(-.16, 1.80, .62, .8) }], [.85, { cy: -.34, ...F(-.30, 1.62, .46, .7) }], [1, READY]]),
  // somebody hangs on its right arm: bent over to that side, legs wide, hauling; the free fist threatens and does not reach
  gripped: Clip.of(S, [
    [0, READY], [.05, { x: -.06, y: -.17, yaw: -.14, roll: .14, pitch: .10, sp: .12, sy: -.08, cp: .08, cy: -.20, cr: .14, hr: .12, jaw: 1.2, live: -.3, st: .5, fix: 1, eyes: .6, shake: .4, ...A(-.74, .84, .58, .42, -.16, .5, .05), ...F(.66, 1.25, .25, .8) }],
    [.24, { x: .03, y: -.18, yaw: -.06, roll: .10, cy: -.06, cr: .16, jaw: .6, ...F(.58, 1.52, .00, 1.1) }], [.31, { x: -.03, yaw: -.24, cy: -.34, cr: .20, sp: .14, jaw: 1.2, ...F(.18, 1.16, .66, .8) }], [.42, { x: .05, y: -.20, yaw: -.04, roll: .09, cy: -.10, cr: .14, sp: .06, shake: .7, jaw: .5, ...F(.64, 1.10, .30, .7) }],
    [.56, { x: .06, yaw: .04, cp: .02, hp: -.10, ...F(.60, 1.44, .05, 1.1) }], [.63, { x: -.02, yaw: -.24, roll: .16, cy: -.36, cr: .20, sp: .15, cp: .10, hp: 0, jaw: 1.3, ...F(.14, 1.10, .68, .8) }], [.76, { x: .05, y: -.19, yaw: -.02, roll: .10, cy: -.08, sp: .05, jaw: .5, shake: .8, ...F(.66, 1.05, .28, .7) }],
    [.92, { x: -.02, y: -.18, yaw: -.16, roll: .15, cy: -.24, cr: .18, sp: .10, jaw: 1, ...F(.62, 1.20, .22, .8) }], [1, { ...A(-.74, .84, .58, .42, -.16, .5, .05) }]]),
  // on one knee behind the axe, trying to remember where it is
  stagger: Clip.of(S, [
    [0, READY], [.08, { z: -.14, y: -.02, pitch: -.18, sp: -.12, cp: -.14, cy: .25, hp: -.25, hr: .28, jaw: 1.2, eyes: -.5, live: -1, fix: .8, ...A(-.34, 1.16, .44, -1.3, -.9), ...F(.72, 1.22, .20, .8) }],
    [.22, { z: .02, y: -.24, pitch: .20, roll: .05, sp: .18, cp: .20, cy: -.05, np: .22, hp: .22, hr: .24, jaw: .6, eyes: -.7, st: 1.2, fix: 1, ...A(-.20, .535, .60, -1.55, -1.2, 0, .40, .16), lw: 1 }],
    [.42, { roll: -.04, hr: -.22, y: -.26 }], [.62, { roll: .04, hr: .20, y: -.24 }], [.80, { z: .02, y: -.23, pitch: .18, roll: -.02, sp: .16, cp: .18, np: .20, hp: .15, hr: -.12, jaw: .5, eyes: -.5, live: -.9, st: 1.1, ...A(-.20, .535, .60, -1.55, -1.2, 0, .40, .16) }],
    [.92, { y: -.10, pitch: .04, np: 0, hp: -.05, hr: .06, eyes: .3, st: .5, fix: .6, ...A(-.18, .90, .54, -1.3, -.8, 0, .12, -.20) }], [1, READY]]),
  // the axe goes first, then the knees, then all of it
  death: Clip.of(S, [
    [0, READY], [.10, { z: -.12, y: -.02, pitch: -.16, sp: -.14, cp: -.18, cy: .22, hp: -.35, hr: .2, jaw: 1.4, eyes: .5, live: -1, fix: 1, ...A(-.46, 1.10, .46, -.9, -1.0), ...F(.74, 1.20, .16, .8) }],
    [.20, { rw: 1, ...A(-.64, .92, .52, -.2, -1.2) }], [.24, { rw: 0, rx: -.60, ry: 1.05, rz: .26 }],
    [.34, { y: -.50, z: -.02, pitch: .10, sp: .10, cp: .10, cy: .05, np: .1, hp: .12, hr: .10, jaw: .6, eyes: -.4, ...A(-.72, .06, .60, .0, -1.25, 1.45), rx: -.46, ry: .62, rz: .30, ...F(.46, .62, .30, 0), ...K(1, .02, .07, -.50) }],
    [.50, { y: -.52, z: 0, pitch: .16, sp: .16, cp: .16, hp: .22, hr: -.10, ...A(-.73, .045, .60, .0, -1.27, 1.52), ...K(1, .02, .07, -.52) }],
    [.70, { y: -.70, z: .32, pitch: 1.36, sp: .05, cp: .04, np: -.1, hp: -.25, hr: 0, jaw: .9, eyes: -.8, rx: -.52, ry: .16, rz: .95, ...F(.50, .16, .98, .5), ...K(1, .05, .07, -.62) }],
    [.76, { y: -.675, pitch: 1.40, hp: -.10 }], [.84, { y: -.715, z: .34, pitch: 1.44, hp: -.2, hr: .35, jaw: .5, eyes: -1, rx: -.62, ry: .10, rz: .92, ...F(.56, .10, 1.12, .6), ...K(1, .07, .07, -.66) }],
    [1, { x: 0, y: -.72, z: .34, pitch: 1.45, yaw: 0, roll: .04, sp: .05, sy: 0, cp: .04, cy: 0, cr: 0, np: -.1, hp: -.2, hy: 0, hr: .42, jaw: .45, live: -1, eyes: -1, shake: 0, st: 0, fix: 1, rw: 0, ...A(-.73, .045, .60, .0, -1.27, 1.52), rx: -.63, ry: .10, rz: .91, ...F(.57, .10, 1.13, .6), ...K(1, .08, .07, -.67) }]]),
};
const FULL = (p: P): Float32Array => { const o = new Float32Array(S.count); for (const k in p) o[S[k as keyof typeof S]] = p[k as keyof P]!; return o; };
const STANCE = [READY, POST, CARRY, SHIELD, BAR].map(FULL);

export function createOrcAnimator(root: Object3D): Animator {
  const rig = new Rig(root), mats = ownMaterials(root), m = new Motion(S.count), V = new Float32Array(3), W = new Float32Array(3), D = new Float32Array(3), Q = new Float32Array(4), M = new Float32Array(9), SL = new Float32Array(2), i = (n: string): number => rig.i(n);
  const hips = i('hips'), spine = i('spine'), chest = i('chest'), neck = i('neck'), head = i('head'), jaw = i('jaw'), axe = i('axe'), helm = i('helm'), knot1 = i('knot1'), knot2 = i('knot2'), keys = i('keys'), skF = i('skirt_f'), skB = i('skirt_b'), fur = i('fur_b');
  const limb = (a: string, b: string, c: string): Limb => { const h = i(c) * 3; return new Limb(rig, i(a), i(b), rig.rest[h], rig.rest[h + 1], rig.rest[h + 2]); };
  const arms = ['l', 'r'].map((s) => ({ side: s === 'l' ? 1 : -1, clav: i('clav_' + s), hand: i('hand_' + s), fing: i('fing_' + s), limb: limb('uarm_' + s, 'farm_' + s, 'hand_' + s) }));
  const legs = ['l', 'r'].map((s) => ({ side: s === 'l' ? 1 : -1, foot: i('foot_' + s), toe: i('toe_' + s), limb: limb('thigh_' + s, 'shin_' + s, 'foot_' + s) }));
  const knots = [new Trail(rig, knot1, 0, .03, -.17, 2.8, .36, .01, .7), new Trail(rig, knot2, 0, -.20, -.04, 2.2, .30, .02, .9)], ring = new Trail(rig, keys, 0, -.16, .01, 2.4, .16, .02, .8), front = new Trail(rig, skF, 0, -.36, .04, 2.0, .34, .01, .6), rear = new Trail(rig, skB, 0, -.36, -.04, 1.9, .32, .01, .7), pelt = new Trail(rig, fur, 0, -.26, -.10, 2.6, .42, .01, .4);
  const feet = new Feet(HOME, [0, .5]), gait: Gait = { duty: .64, stride: 1.1, lift: .09, settle: .34, slack: .13 }, seed = Math.random() * 50, w = new Float32Array(5);
  const pull = new Float32Array(3);
  let time = seed, lookY = 0, lookP = 0, eyes = 1, turn = 0, sP = 0, rock = 0, al = 0, gd = 0, cr = 0, was = '', wasPh = 0, dir = 1, guise = -1, thud = 0, gs = 0, met = false, kick = 0;
  /** Turns a fist so that it closes round the haft with the thumb toward the blade, in line with the forearm (x, y, z). */
  const wrap = (x: number, y: number, z: number): void => {
    let k = x * D[0] + y * D[1] + z * D[2]; x -= D[0] * k; y -= D[1] * k; z -= D[2] * k; let l = Math.hypot(x, y, z); if (l < .35) { const e = (.35 - l) * 2, a = -.7, b = .7, n = a * D[1] + b * D[2]; x -= D[0] * n * e; y += (a - D[1] * n) * e; z += (b - D[2] * n) * e; l = Math.hypot(x, y, z); } k = -1 / l; x *= k; y *= k; z *= k;
    M[0] = y * D[2] - z * D[1]; M[1] = z * D[0] - x * D[2]; M[2] = x * D[1] - y * D[0]; M[3] = x; M[4] = y; M[5] = z; M[6] = D[0]; M[7] = D[1]; M[8] = D[2]; qmat(Q, 0, M);
  };

  return {
    root,
    update(rawDt: number, v: ActorView): void {
      const dt = clamp(rawDt, 0, .1), k = root.scale.x || 1; time += dt; const dead = v.mode === 'dead', act = dead ? 'death' : v.action, ph = dead && v.action !== 'death' ? 1 : v.phase, T = m.target;
      if (guise !== (v.extra.guise ?? 0)) { guise = v.extra.guise ?? 0; rig.s[helm] = guise ? .0001 : 1; rig.s[knot1] = rig.s[knot2] = guise ? 1 : .0001; rig.s[keys] = guise ? .0001 : 1; if (guise) mats.get('orc_body')?.color.setRGB(1.04, .90, .74); }
      if (act === 'hit' && (was !== act || ph < wasPh - .5)) dir = Math.random() < .5 ? -1 : 1; was = act; wasPh = ph; const sp = v.speed, run = smooth(1.5, 2.6, sp), walk = smooth(.05, .5, sp);
      // ---- how it holds itself between blows: at its post, axe on the shoulder, ready, or behind the blade
      al += ((v.alert > .5 ? 1 : 0) - al) * ease(dt, .22); gd += ((v.guard ? 1 : 0) - gd) * ease(dt, .13); cr += (walk * (v.alert > .5 ? 0 : 1) - cr) * ease(dt, .25); w[2] = cr * (1 - al); w[1] = (1 - cr) * (1 - al); gs += ((v.extra.stance ?? 0) - gs) * ease(dt, .16); w[3] = al * gd * (1 - gs); w[4] = al * gd * gs; w[0] = al * (1 - gd);
      m.begin(); if (ST[act]) ST[act].add(T, ph); else for (let s = 0; s < 5; s++) if (w[s] > .001) for (let c = 0; c < S.count; c++) T[c] += STANCE[s][c] * w[s];
      if (act === 'hit' && dir < 0) for (const c of [S.yaw, S.roll, S.cr, S.hy, S.hr]) T[c] *= -1; if (act === 'swat' && v.extra.flail) for (const c of [S.hy, S.hr, S.roll]) T[c] *= -1;
      m.resolve(dt, act, ph, act === 'hit' ? 20 : act ? 9 : 11); if (!met) { met = true; if (!guise) individual(mats, 'orc_body', v, .7); }
       const c = m.v, live = clamp(1 + c[S.live]);
      // ---- gait: heavy, wide, shoulders rolling
      gait.stride = lerp(clamp(.55 + sp * .42, .6, 1.2), .95 + sp * .30, run); gait.duty = lerp(.66, .50, run); gait.lift = lerp(.075, .13, run); const st = c[S.st]; feet.home[2] = .04 + st * .19; feet.home[5] = .04 - st * .17; feet.home[0] = .225 + .035 * Math.abs(st); feet.home[3] = -feet.home[0];
      feet.frame(v, k); feet.update(dt, v, gait, v.mode === 'air'); if (act === 'leap' && v.mode === 'air') { const tuck = smooth(.24, .48, ph) * (1 - smooth(.66, .95, ph)); for (let i = 0; i < 2; i++) { const x = feet.home[i * 3] * (1 + tuck * .25), z = feet.home[i * 3 + 2] - tuck * .10; feet.anchor(i, x, z); feet.pos[i * 3] = x; feet.pos[i * 3 + 2] = z; feet.pos[i * 3 + 1] = tuck * (i ? .30 : .42); } } kick = 0; if (act === 'attack6' && v.mode !== 'air') { const up = smooth(.45, .95, ph) * (1 - smooth(2.0, 2.45, ph)), out = smooth(1.0, 1.28, ph) * (1 - smooth(1.8, 2.3, ph)); if (up > .01) { kick = up; const x = lerp(feet.pos[3], lerp(-.16, -.02, out), up), z = lerp(feet.pos[5], lerp(.10, .86, out), up); feet.anchor(1, x, z); feet.pos[3] = x; feet.pos[5] = z; feet.pos[4] = up * lerp(.48, .74, out); } } if (feet.landed >= 0 && sp > .3) thud = 1; thud *= Math.exp(-dt / .11);
      turn += (clamp(v.turnRate, -3, 3) - turn) * ease(dt, .14); slope(SL, v); sP += (SL[0] * .3 - sP) * ease(dt, .2);
      const cyc = feet.cycle * 6.2832, sw = Math.sin(cyc + 1.1), br = Math.sin(time * (1.15 + .9 * v.alert)), trem = c[S.shake] * Math.sin(time * 31) * .007, calm = live * (1 - walk), clank = clamp(v.extra.clank ?? 0); rock += ((feet.up[0] - feet.up[1]) - rock) * ease(dt, .09);
      const sway = wobble(time * .45, 2) * calm;
      rig.reset();
      rig.move(hips, c[S.x] + sway * .022 - rock * .050 * walk, c[S.y] + trem - (.030 * walk + .02 * run + .018 * v.alert + thud * .028) * live + br * .005 * live, c[S.z] - clank * .05);
      rig.rot(hips, c[S.pitch] + (sP + .03 + .10 * run) * live - clank * .04, c[S.yaw] - sw * .13 * walk + turn * .04, c[S.roll] + (rock * .065 * walk + sway * .015) * live);
      rig.rot(spine, c[S.sp] + (.03 + .05 * run + .03 * v.alert) * live, c[S.sy] + turn * .05, -rock * .05 * walk - sway * .02); rig.rot(chest, c[S.cp] + (.02 + .05 * run + br * .016) * live + trem * 2 + thud * .02 * live, c[S.cy] + sw * .20 * walk * live + turn * .05, c[S.cr] - rock * .075 * walk * live);
      // ---- head
      let ly = 0, lp = 0;
      if (v.look) { const dx = v.look.x - v.x, dz = v.look.z - v.z, cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), lx = dx * cy - dz * sy, lz = dx * sy + dz * cy, a = Math.atan2(lx, lz); ly = Math.abs(a) > 2.3 ? 0 : clamp(a, -1.0, 1.0); lp = clamp(-Math.atan2(v.look.y - v.y - 1.8, Math.hypot(lx, lz) + .3), -.4, .5); }
      else { ly = twitch(time * .28, 3) * .55 * calm; lp = twitch(time * .2, 8) * .08 * calm; }
      lookY += (ly * live - lookY) * ease(dt, .16); lookP += (lp * live - lookP) * ease(dt, .18); rig.rot(neck, c[S.np] - .04 * run * live, lookY * .35, 0); rig.rot(head, 0, 0, 0); rig.fkAll();
      const free = clamp(Math.abs(c[S.pitch]) * 1.4 - .5) + clamp(c[S.np] * 3); qeuler(Q, 0, c[S.hp] + lookP + trem * 4 - clank * .06, c[S.yaw] + c[S.cy] + c[S.sy] + c[S.hy] + lookY, c[S.hr] + trem * 5); rig.setModel(head, Q, 0, .92 * (1 - clamp(free)));
      if (free > .01) rig.add(head, c[S.hp] * clamp(free), 0, c[S.hr] * clamp(free)); rig.fk(head); rig.rot(jaw, Math.max(0, c[S.jaw]) * .36 + (.02 + .03 * br) * live + c[S.shake] * Math.abs(Math.sin(time * 23)) * .06, 0, 0); rig.fk(jaw); rig.fk(helm); rig.fk(knot1); rig.fk(knot2);
      // ---- the axe, carried along with the chest unless it stands on or sticks in the floor
      const cb = chest * 3, ab = axe * 3, own = 1 - clamp(c[S.fix]), ground = act ? 0 : w[1]; const ox = (rig.mp[cb] - CHEST[0]) * own * (1 - ground), oy = (rig.mp[cb + 1] - CHEST[1]) * own * (1 - ground), oz = (rig.mp[cb + 2] - CHEST[2]) * own * (1 - ground);
      rig.move(axe, c[S.ax] + ox - rig.off[ab], c[S.ay] + oy + trem - rig.off[ab + 1], c[S.az] + oz - clank * .07 - rig.off[ab + 2]); rig.rot(axe, c[S.ap] + clank * .10 * Math.sin(time * 60), c[S.ah], c[S.ar]); rig.fk(axe); qrot(D, 0, rig.mq, axe * 4, 0, 0, 1);
      // an arm in somebody's teeth goes where they go, and the axe with it
      const caught = act === 'gripped' ? clamp(v.extra.gw ?? 0) : 0; if (caught > 0) { rig.move(axe, c[S.ax] + ox - rig.off[ab] + pull[0], c[S.ay] + oy + trem - rig.off[ab + 1] + pull[1], c[S.az] + oz - rig.off[ab + 2] + pull[2]); rig.fk(axe); } else pull.fill(0);
      for (let a = 0; a < 2; a++) {
        const H = arms[a], s = H.side, hold = clamp(c[a ? S.rw : S.lw]), L = H.limb, sb = L.a * 3, eb = L.b * 3, u = c[a ? S.rs : S.ls], o = a ? S.rx : S.lx, el = a ? .2 : c[S.le]; const gx = rig.mp[ab] + D[0] * u, gy = rig.mp[ab + 1] + D[1] * u, gz = rig.mp[ab + 2] + D[2] * u;
        const high = clamp((lerp(c[o + 1], gy, hold) - 1.45) * 2.2), across = clamp((lerp(c[o + 2], gz, hold) - .35) * 1.2) * (dead ? 0 : 1); rig.rot(H.clav, 0, -s * across * .22, s * high * .30); rig.fk(H.clav); rig.rot(L.a, 0, 0, 0); rig.fk(L.a); rig.rot(L.b, 0, 0, 0); rig.fk(L.b);
        const px = s * .75, py = -.75 + el * .95 + high * .55 * hold, pz = -.6 + clamp(across * 2.5) * .5 * hold, pump = (a ? 1 : -1) * sw * walk * .13 * own; qrot(W, 0, rig.mq, chest * 4, px, py, pz);
        // where the wrist has to be for the fist to close round the haft, found by letting hand and forearm settle against each other
        if (hold > .001) { let dx = gx - rig.mp[sb], dy = gy - rig.mp[sb + 1] - .25, dz = gz - rig.mp[sb + 2]; for (let n = 0; n < 3; n++) { const l = Math.hypot(dx, dy, dz) || 1; wrap(dx / l, dy / l, dz / l); qrot(V, 0, Q, 0, -s * FIST[0], FIST[1], FIST[2]); V[0] = gx - V[0]; V[1] = gy - V[1]; V[2] = gz - V[2]; if (n > 1) break; L.solve(V[0], V[1], V[2], W[0], W[1], W[2], 1, 0); dx = V[0] - rig.mp[eb]; dy = V[1] - rig.mp[eb + 1]; dz = V[2] - rig.mp[eb + 2]; } }
        if (hold < .999) { L.solve(c[o] + ox, c[o + 1] + oy, c[o + 2] + oz + pump, W[0], W[1], W[2], 1, 0); rig.rot(H.hand, 0, 0, 0); } if (hold > .001) L.solve(V[0], V[1], V[2], W[0], W[1], W[2], hold, 0);
        rig.fk(H.hand); if (hold > .001) rig.setModel(H.hand, Q, 0, hold);
        rig.rot(H.fing, 0, 0, -s * (1 - hold) * .38); rig.fk(H.fing);
      }
      if (caught > 0) { const h = arms[1].hand * 3, e = arms[1].limb.b * 3, g = [v.extra.gx, v.extra.gy, v.extra.gz]; for (let n = 0; n < 3; n++) pull[n] = clamp(pull[n] + (g[n] - lerp(rig.mp[h + n], rig.mp[e + n], .22)) * .7, -.5, .5) * caught; }
      // ---- legs
      const kw = clamp(c[S.kw]), hb = hips * 3; let fwd = 0, aft = 0;
      for (let l = 0; l < 2; l++) {
        const G = legs[l], f = l * 3, up = feet.up[l], stp = feet.step[l]; let x = feet.pos[f], y = feet.pos[f + 1], z = feet.pos[f + 2], pitch = up * lerp(.55 + .3 * run, -.28, smooth(.25, .85, stp)); const trail = z - rig.mp[hb + 2] - .06; pitch += clamp(-trail - .16, 0, .5) * 1.3; if (l && kick > 0) pitch = lerp(pitch, -.95, kick);
        if (kw > .001) { const flat = smooth(.5, 1.3, c[S.pitch]); x = lerp(x, HOME[l][0] + c[S.kx] * G.side + c[S.x], kw); y = lerp(y, c[S.ky], kw); z = lerp(z, rig.mp[hb + 2] + c[S.kz] - .22 * flat, kw); pitch = lerp(pitch, 1.35, kw); if (kw > .6) feet.anchor(l, x, z); }
        qeuler(Q, 0, pitch, G.side * .16, 0); qrot(V, 0, Q, 0, ANKLE[0] * G.side, ANKLE[1] * (1 - .6 * kw), ANKLE[2] * (1 - kw)); rig.fk(G.limb.a); qrot(W, 0, rig.mq, hips * 4, G.side * .34, .0, 1); G.limb.solve(x + V[0], y + V[1], z + V[2], W[0], W[1] - kw, W[2], 1, 0);
        rig.setModel(G.foot, Q, 0); rig.fk(G.foot); qeuler(Q, 0, up > 0 ? pitch * .35 : Math.min(pitch * .1, .2), G.side * .16, 0); if (kw < .5) rig.setModel(G.toe, Q, 0, .9);
        const kn = G.limb.b * 3, a = rig.mp[kn + 2] - rig.mp[hb + 2]; fwd = Math.max(fwd, a - .08); aft = Math.max(aft, -a - .03);
      }
      // ---- cloth, hair and keys
      const drop = dead ? .03 : .12; rig.rot(skF, -clamp(fwd * 2.3, 0, 1.0), 0, 0); front.update(dt, v, k, 0, 0, 0, drop); rig.rot(skB, clamp(aft * 1.8, 0, .7), 0, 0); rear.update(dt, v, k, 0, 0, 0, drop); pelt.update(dt, v, k, 0, 0, 0, drop); if (guise) for (const t of knots) t.update(dt, v, k, 0, 0, 0, drop); else ring.update(dt, v, k, 0, 0, 0, drop);
      rig.apply();
      const open = clamp(v.extra.eyes ?? 1, 0, 1); eyes += (open - eyes) * ease(dt, .10); const blink = twitch(time * .9, 12) > .86 ? .15 : 1; glow(mats.get('orc_eye'), Math.max(0, eyes * (.75 + .35 * v.alert + c[S.eyes]) * lerp(1, blink, live)) * (.95 + .05 * Math.sin(time * 5)));
    },
  };
}
