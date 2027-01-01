import type { Object3D } from 'three';
import { channels, clamp, Clip, ease, Feet, glow, individual, lerp, Limb, Motion, ownMaterials, qeuler, qmul, qrot, Rig, slope, smooth, Trail, twitch, wobble, type Gait } from './skitterer';
import type { ActorView, Animator } from './types';

/*
 * Goblin archer. Shuffles about hunched, bolts with its ears pinned back, squats behind cover with the bow hugged to its
 * chest. attack2 is the shot (quiver, nock, draw, loose), attack1 a jab with an arrow held like a dagger.
 * The bow hangs from the left hand and lies along +Z in rest, string up; pitched by -90 degrees it points straight ahead.
 */
const S = channels('x', 'y', 'z', 'pitch', 'yaw', 'roll', 'sp', 'sy', 'cp', 'cy', 'cr', 'np', 'hp', 'hy', 'hr', 'jaw', 'ear', 'eb', 'live', 'shake', 'eyes', 'st',
  'lw', 'lx', 'ly', 'lz', 'lp', 'lh', 'lt', 'lr', 'le', 'rw', 'rx', 'ry', 'rz', 're', 'rf', 'dr', 'nk', 'ar', 'ap', 'ay', 'ag', 'aim', 'kw', 'kx', 'ky', 'kz');
type P = Partial<Record<Exclude<keyof typeof S, 'count'>, number>>;
const HOME = [[.130, 0, .080], [-.130, 0, .080]], ANKLE = [-.015, .085, -.115], FIST = [.243, .428, .055], BRACE = .118, PULL = .27, CHEST = [0, .80, -.035];
/** Bow hand: wrist position in the actor's frame (carried along with the chest) and its absolute heading. */
const L = (w: number, x = .24, y = .56, z = .12, p = -.3, h = 0, t = 0, r = 0, e = 0): P => ({ lw: w, lx: x, ly: y, lz: z, lp: p, lh: h, lt: t, lr: r, le: e });
/** Arrow hand: wrist position; the hand simply follows the forearm. `e` lifts the elbow. */
const R_ = (w: number, x = -.24, y = .56, z = .12, e = 0): P => ({ rw: w, rx: x, ry: y, rz: z, re: e });
const H = (w: number, x = 0, y = 0, z = 0): P => ({ kw: w, kx: x, ky: y, kz: z });
const ZERO: P = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, sp: 0, sy: 0, cp: 0, cy: 0, cr: 0, np: 0, hp: 0, hy: 0, hr: 0, jaw: 0, ear: 0, eb: 0, live: 0, shake: 0, eyes: 0, st: 0, rf: 0, dr: 0, nk: 0, ar: 0, ap: 0, ay: 0, ag: 0, aim: 0, ...L(0), ...R_(0), ...H(0) };
const AIM = -1.571, CANT = -.38, FLAT = -1.42;

const ST: Record<string, Clip> = {
  // jab: the arrow comes up beside the ear and goes straight in
  attack1: Clip.of(S, [
    [0, ZERO], [.12, { ar: 0 }], [.16, { ar: 1, ag: .23, ap: .5, ay: .1 }],
    [.55, { z: -.05, y: -.05, yaw: .22, sp: -.02, cp: -.08, cy: .42, cr: .05, hy: -.5, hr: .12, jaw: .5, ear: .3, eb: .4, st: -.6, live: -.4, ap: .05, ay: .15, ag: .23, ...R_(1, -.30, .98, -.12, .7), ...L(1, .24, .74, .24, -1.1, .3, -.5) }],
    [1.0, { z: -.07, y: -.06, yaw: .28, cy: .50, hy: -.6, jaw: .7, ap: .0, ...R_(1, -.31, 1.00, -.17, .8) }],
    [1.35, { z: .15, y: -.11, yaw: -.22, pitch: .10, sp: .10, cp: .12, cy: -.45, cr: -.06, hy: .45, jaw: 1, st: .9, ap: .05, ay: -.05, ...R_(1, -.05, .88, .47, .3), ...L(1, .33, .66, -.10, -.5, -.3, -.3) }],
    [2.0, { z: .14, y: -.12, yaw: -.20, cy: -.38, hy: .4, jaw: .6, ...R_(1, -.06, .84, .43, .2), ...L(1, .33, .64, -.08, -.5, -.3, -.3) }],
    [2.35, { ar: 1 }], [2.42, { ar: 0, ap: .4, z: .03, y: -.04, yaw: -.05, cy: -.10, jaw: .1, ...R_(0, -.22, .66, .2), ...L(0) }], [3, ZERO]]),
  // the shot: over the shoulder for an arrow, nock, draw to the chin, loose
  attack2: Clip.of(S, [
    [0, ZERO],
    [.17, { y: -.04, yaw: -.12, cy: -.10, cr: -.12, cp: -.04, hy: .15, ear: .5, st: .55, live: -.4, ...R_(1, -.20, 1.12, -.08, 1.4), ...L(1, .18, .72, .27, -.95, 0, -.3) }],
    [.23, { ar: 0, rf: 0, ...R_(1, -.19, 1.09, -.11, 1.5) }], [.25, { ar: 1, ap: 1.75, ay: 0, rf: .6 }],
    [.34, { ap: 1.0, cr: .02, ...R_(1, -.21, 1.18, .06, 1.2), ...L(1, .13, .84, .36, -1.35, 0, -.35) }],
    [.40, { nk: 0 }], [.49, { ap: 0, nk: 1, dr: 0, yaw: -.22, cy: -.18, hy: .28, aim: .8, st: 1, ...R_(1, -.02, .92, .27, .5), ...L(1, .08, .925, .41, AIM, 0, CANT) }],
    [.56, { dr: .05 }],
    [.82, { y: -.07, z: -.03, dr: .97, yaw: -.36, sy: -.10, cy: -.36, cr: .08, cp: -.05, hy: .62, hr: .20, hp: .04, jaw: .15, eyes: .5, ear: .7, aim: 1, shake: .2, ...R_(1, .01, .92, .08, .9), ...L(1, .055, .945, .475, AIM, 0, CANT) }],
    [1.0, { y: -.075, z: -.035, nk: 1, ar: 1, dr: 1.03, shake: .7, eyes: .9, hr: .22, ...R_(1, .01, .92, .07, .9) }], [1.02, { ar: 0 }],
    [1.12, { nk: 0, dr: -.10, shake: 0, jaw: .6, ear: .2, ...R_(1, -.10, .95, -.02, .9) }], [1.4, { dr: .04 }],
    [1.7, { dr: 0, y: -.05, z: .01, yaw: -.34, cy: -.40, hy: .62, hr: .05, jaw: .9, rf: -.5, ...R_(1, -.26, .96, -.10, .8), ...L(1, .05, .95, .49, AIM - .25, 0, CANT - .1) }],
    [2.25, { yaw: -.20, cy: -.20, hy: .35, jaw: .5, aim: .4, rf: 0, ear: 0, eyes: 0, ...R_(1, -.27, .80, .05, .3), ...L(1, .13, .80, .40, -1.25, 0, -.2) }],
    [2.7, { y: -.03, st: 0, aim: 0, live: -.1, ...R_(0), ...L(0, .22, .60, .18, -.5) }], [3, ZERO]]),
  // two in one breath: the second is out of the quiver before the first has landed, and neither is drawn as far
  attack3: Clip.of(S, [
    [0, ZERO], [.17, { y: -.06, yaw: -.12, cy: -.10, cr: -.12, cp: -.04, hy: .15, ear: .5, st: .6, live: -.4, ...R_(1, -.20, 1.12, -.08, 1.4), ...L(1, .18, .72, .27, -.95, 0, -.3) }],
    [.23, { ar: 0, rf: 0, ...R_(1, -.19, 1.09, -.11, 1.5) }], [.25, { ar: 1, ap: 1.75, ay: 0, rf: .6 }], [.34, { ap: 1.0, cr: .02, ...R_(1, -.21, 1.18, .06, 1.2), ...L(1, .13, .84, .36, -1.35, 0, -.35) }],
    [.42, { nk: 0 }], [.52, { ap: 0, nk: 1, dr: 0, yaw: -.24, cy: -.20, hy: .32, aim: .8, st: 1.1, ...R_(1, -.02, .90, .27, .5), ...L(1, .08, .905, .41, AIM, 0, CANT) }],
    [.86, { y: -.11, z: .02, dr: .68, yaw: -.32, sy: -.08, cy: -.30, cp: .02, hy: .54, hr: .15, jaw: .4, eyes: .5, ear: .7, aim: 1, ...R_(1, .0, .90, .13, .8), ...L(1, .06, .925, .47, AIM, 0, CANT) }],
    [1.0, { dr: .74, nk: 1, ar: 1, shake: .3 }], [1.02, { ar: 0 }], [1.09, { nk: 0, dr: -.08, shake: 0, jaw: .9, ...R_(1, -.12, .98, .0, .9) }], [1.24, { dr: 0, cr: -.08, ...R_(1, -.19, 1.13, -.09, 1.5) }],
    [1.27, { ar: 0, ap: 1.75 }], [1.29, { ar: 1 }], [1.40, { ap: .9, nk: 0, cr: .04, ...R_(1, -.18, 1.12, .10, 1.1) }], [1.55, { ap: 0, nk: 1, dr: 0, ...R_(1, -.02, .90, .27, .5) }],
    [1.78, { dr: .62, ...R_(1, .0, .90, .13, .8) }], [1.86, { nk: 1, ar: 1, dr: .68, y: -.12, hy: .56 }], [1.88, { ar: 0 }], [1.98, { nk: 0, dr: -.08, jaw: 1.0, ...R_(1, -.14, .97, -.04, .9) }],
    [2.25, { dr: 0, y: -.07, yaw: -.24, sy: 0, cy: -.24, hy: .40, hr: .05, aim: .4, eyes: 0, ear: 0, jaw: .5, rf: 0, ...R_(1, -.27, .84, .02, .4), ...L(1, .12, .82, .42, -1.3, 0, -.25) }], [2.7, { y: -.03, st: 0, aim: 0, live: -.1, ...R_(0), ...L(0, .22, .60, .18, -.5) }], [3, ZERO]]),
  // the stave swung across the shins of whoever got too near
  attack4: Clip.of(S, [
    [0, ZERO], [.55, { y: -.06, z: -.05, yaw: .22, cy: .45, cr: .05, hy: -.50, jaw: .5, ear: .4, eb: .3, st: .5, live: -.5, ...L(1, .47, .84, .02, -.25, 1.25, 0), ...R_(1, -.26, .84, .26, .3) }],
    [1.0, { y: -.08, z: -.07, yaw: .30, cy: .58, hy: -.62, jaw: .8, ...L(1, .48, .90, -.06, -.30, 1.65, 0) }], [1.35, { y: -.12, z: .09, yaw: -.02, pitch: .08, sp: .06, cp: .08, cy: -.02, cr: -.05, hy: .05, jaw: 1.1, st: -.5, ...L(1, .22, .64, .44, .18, .15, 0), ...R_(1, -.38, .92, .02, .6) }],
    [1.75, { yaw: -.28, cy: -.50, hy: .55, ...L(1, -.16, .66, .38, .10, -1.25, 0), ...R_(1, -.44, .98, -.06, .7) }], [2.15, { z: .06, yaw: -.26, cy: -.46, jaw: .5, hy: .5, ...L(1, -.18, .68, .34, .05, -1.35, 0) }],
    [2.6, { y: -.04, z: .0, pitch: 0, sp: 0, cp: 0, yaw: -.05, cy: -.08, hy: .1, st: 0, ear: 0, live: -.2, ...L(0, .22, .62, .20, -.4), ...R_(0) }], [3, ZERO]]),
  // three on the string, the bow held flat, squinting along all of them
  attack5: Clip.of(S, [
    [0, ZERO], [.14, { y: -.04, yaw: -.12, cy: -.10, cr: -.12, cp: -.04, hy: .15, ear: .5, st: .55, live: -.4, ...R_(1, -.20, 1.12, -.08, 1.4), ...L(1, .18, .72, .27, -.95, 0, -.5) }],
    [.20, { ar: 0, rf: 0, ...R_(1, -.19, 1.09, -.11, 1.5) }], [.22, { ar: 1, ap: 1.75, ay: 0, rf: .6 }], [.31, { ap: 1.0, cr: .02, ...R_(1, -.21, 1.16, .08, 1.2), ...L(1, .13, .80, .36, -1.35, 0, -.9) }],
    [.40, { nk: 0 }], [.52, { ap: 0, nk: 1, dr: 0, y: -.10, yaw: -.20, cy: -.16, hy: .26, aim: .8, st: 1.1, ...R_(1, -.05, .84, .27, .3), ...L(1, .08, .84, .43, AIM, 0, FLAT) }],
    [.84, { y: -.16, z: -.02, dr: .90, yaw: -.32, sy: -.08, cy: -.32, cp: .06, sp: .05, hy: .56, hr: .24, jaw: .3, eyes: .8, ear: .9, aim: 1, shake: .3, ...R_(1, -.02, .85, .10, .5), ...L(1, .055, .855, .475, AIM, 0, FLAT) }],
    [1.0, { y: -.165, nk: 1, ar: 1, dr: .98, shake: 1, eyes: 1.1 }], [1.02, { ar: 0 }], [1.14, { nk: 0, dr: -.10, shake: 0, jaw: 1.1, ear: .2, ...R_(1, -.16, .88, -.02, .6) }], [1.5, { dr: 0 }],
    [2.0, { y: -.10, yaw: -.28, cy: -.32, hy: .5, hr: 0, jaw: .8, ...R_(1, -.30, .92, -.04, .6), ...L(1, .07, .86, .47, AIM - .15, 0, FLAT + .3) }], [2.4, { sp: 0, cp: 0, yaw: -.14, sy: 0, cy: -.14, hy: .25, aim: .3, eyes: 0, ear: 0, jaw: .3, rf: 0, ...R_(1, -.27, .78, .06, .2), ...L(1, .14, .78, .38, -1.2, 0, -.4) }],
    [2.75, { y: -.03, st: 0, aim: 0, live: -.1, ...R_(0), ...L(0, .22, .60, .18, -.5) }], [3, ZERO]]),
  // heels over head, and up again with the bow still in hand
  tumble: Clip.of(S, [
    [0, ZERO], [.10, { y: -.20, sp: .25, cp: .25, np: .25, hp: .3, ear: -.8, live: -1, roll: .25, jaw: .3, ...H(0) }], [.26, { y: -.24, sp: .45, cp: .45, np: .45, hp: .5, roll: 1.75, ear: -1, eyes: -.6, ...H(1, -.02, .22, .16) }],
    [.46, { y: -.27, sp: .45, cp: .45, np: .45, roll: 4.0, ...H(1, -.02, .24, .18) }], [.64, { y: -.20, sp: .28, cp: .25, np: .2, hp: .1, roll: 5.9, eyes: 0, ...H(1, .03, .08, .06) }],
    [.74, { y: -.22, sp: .14, cp: .16, np: 0, hp: -.15, roll: 6.283, jaw: .7, ear: .5, eyes: .5, live: -.6, ...H(0) }], [1, { ...ZERO, roll: 6.283 }]]),
  // down behind its own elbows
  duck: Clip.of(S, [
    [0, ZERO], [.15, { y: -.27, z: -.02, sp: .26, cp: .30, np: .2, hp: .25, hr: .12, jaw: -.0, ear: -1.2, eb: .5, eyes: -.9, live: -.9, shake: .8, ...L(1, .15, 1.13, .10, -.2, -.9, -.4, .3), ...R_(1, -.12, 1.14, .12, .7) }],
    [.68, { y: -.285, sp: .28, cp: .32, np: .2, hp: .25, hr: -.10, ear: -1.1, eyes: -.8, shake: 1, live: -.9, ...L(1, .15, 1.13, .10, -.2, -.9, -.4, .3), ...R_(1, -.12, 1.14, .12, .7) }], [.82, { y: -.16, np: 0, hp: -.25, eyes: .6, ear: .7, eb: .1, shake: 0, ...L(0, .22, .7, .2, -.4), ...R_(0, -.2, .7, .2) }], [1, ZERO]]),
  // cackling, bow shaken over its head
  taunt: Clip.of(S, [
    [0, ZERO], [.16, { y: -.10, cp: .12, sp: .06, hp: .15, ear: -.3, live: -.5, ...L(1, .30, .80, .20, -1.0) }],
    [.34, { y: .03, z: -.03, pitch: -.08, sp: -.12, cp: -.16, hp: -.30, hr: .16, jaw: 1.2, ear: .9, eyes: .8, shake: 1.6, ...L(1, .30, 1.27, .08, -2.7, 0, .2), ...R_(1, -.17, .70, .15, .2) }],
    [.52, { hr: -.18, jaw: .8, ...L(1, .24, 1.22, .16, -2.3, 0, .2) }], [.68, { hr: .14, jaw: 1.25, shake: 1.6, ...L(1, .32, 1.28, .06, -2.8, 0, .2) }],
    [.82, { y: .0, sp: -.06, cp: -.06, hp: -.12, hr: 0, jaw: .6, ear: .3, eyes: .2, shake: .4 }], [1, ZERO]]),
  // turned round and bent over: a hand for its own backside, three times, and a grin over the shoulder (the turning is done by its feet)
  moon: Clip.of(S, [
    [0, ZERO], [.14, { y: -.04, jaw: .4, ear: .4, live: -.3, ...L(1, .26, .62, .16, -.5) }], [.28, { y: -.07, pitch: .44, sp: .30, cp: .20, hp: -.20, jaw: .9, ear: .9, eyes: .6, st: .2, live: -.5, rf: -.4, ...L(1, .30, .62, .20, -.4, .2), ...R_(1, -.28, .74, -.42, .3) }],
    [0.36, { x: .06, roll: .10, hr: 0.1, ...R_(1, -.30, .80, -.60, .5) }], [0.42, { x: -.06, roll: -.10, hr: -0.08, ...R_(1, -.13, .70, -.40, .1) }], [0.49, { x: .06, roll: .10, hr: 0.1, ...R_(1, -.30, .80, -.60, .5) }], [0.55, { x: -.06, roll: -.10, hr: -0.08, ...R_(1, -.13, .70, -.40, .1) }], [0.62, { x: .06, roll: .10, hr: 0.1, ...R_(1, -.32, .84, -.62, .5) }], [0.68, { x: -.06, roll: -.10, hr: -0.08, ...R_(1, -.13, .70, -.40, .1) }], [.76, { x: 0, roll: 0, y: -.02, pitch: .05, sp: .02, cp: .0, hp: -.05, hr: 0, jaw: 1, ear: .5, ...R_(0, -.24, .66, .0) }], [1, ZERO]]),
  // come on, then: a crooked arm, three times, and a hop for each
  beckon: Clip.of(S, [
    [0, ZERO], [.12, { hr: .22, hp: -.10, ear: .7, eyes: .5, live: -.3, rf: -.5, ...L(1, .30, .66, .06, -.5, .5), ...R_(1, -.26, .96, .24, .4) }], [0.24, { y: -0.01, cp: -0.06, jaw: .9, ...R_(1, -.27, 1.10, .34, .5) }], [0.36, { y: -0.05, cp: 0.1, jaw: .5, ...R_(1, -.20, 1.02, .12, .7) }], [0.46, { y: 0.01, cp: -0.06, jaw: 1.1, ...R_(1, -.27, 1.12, .36, .5) }], [0.57, { y: -0.05, cp: 0.1, jaw: .5, ...R_(1, -.20, 1.02, .12, .7) }], [0.67, { y: 0.01, cp: -0.06, jaw: 1.2, ...R_(1, -.27, 1.12, .36, .5) }], [0.77, { y: -0.05, cp: 0.1, jaw: .6, ...R_(1, -.20, 1.02, .12, .7) }], [.88, { y: 0, cp: 0, hr: -.12, jaw: .5, ...L(0), ...R_(0) }], [1, ZERO]]),
  // two fingers between its teeth
  whistle: Clip.of(S, [
    [0, ZERO], [.26, { y: -.05, cp: .06, hp: .06, ear: -.4, live: -.6, rf: .5, ...R_(1, -.04, .97, .22, .9) }], [.42, { y: .02, z: -.02, sp: -.08, cp: -.14, hp: -.26, ear: .9, eyes: .9, jaw: .25, shake: 1, ...R_(1, -.03, 1.01, .19, 1) }], [.78, { shake: 1, hp: -.28 }], [1, ZERO]]),
  hit: Clip.of(S, [
    [0, { ...ZERO }], [.16, { y: -.05, z: -.12, pitch: -.12, yaw: .20, roll: .08, sp: -.12, cp: -.18, cy: .35, cr: .14, hp: -.22, hy: .2, hr: .30, jaw: 1, ear: -.9, eb: .5, eyes: -.5, ...R_(1, -.34, .82, .16, .5), ...L(1, .38, .72, .10, -.7, .4) }],
    [.5, { y: -.09, z: -.06, cy: .05, hp: .12, hr: -.05, ear: -.5, ...R_(0, -.28, .62, .14), ...L(0, .28, .62, .12, -.4) }], [1, ZERO]]),
  // the bird again: ducks, both arms over its ears, and hits out without looking
  swat: Clip.of(S, [
    [0, ZERO], [.10, { y: -.10, z: -.04, pitch: .04, sp: .10, cp: .12, hp: .30, hr: .18, hy: .12, jaw: .9, ear: -1, eb: .6, eyes: -1, live: -.6, ...L(1, .13, 1.10, .20, -1.9, 0, .2), ...R_(1, -.24, .92, .22, .6) }], [.21, { hr: -.16, hy: -.14, hp: .16, jaw: .5 }], [.31, { y: -.13, hr: .18, hy: .12, hp: .32, jaw: 1 }], [.42, { hr: -.10, hy: -.08, hp: .14 }],
    [.56, { y: -.05, cy: .32, yaw: .14, sp: .02, cp: 0, hp: .1, hy: -.1, hr: .1, jaw: .8, ...L(1, .42, 1.16, .02, -2.2, 0, .2, 0, .4) }], [.72, { y: -.06, z: .05, cy: -.42, yaw: -.18, hy: .30, hr: -.1, hp: 0, jaw: 1.2, ...L(1, -.10, 1.08, .34, -1.5, 0, .2, 0, .4) }], [.84, { cy: -.36, ...L(1, -.12, .92, .26, -1.2, 0, .2) }], [1, { ...ZERO, ...L(0), ...R_(0) }]]),
  // seeing stars: knees knocking, bow dragging
  stagger: Clip.of(S, [
    [0, ZERO], [.09, { z: -.12, y: -.03, pitch: -.22, sp: -.16, cp: -.22, cy: .3, hp: -.35, hr: .35, jaw: 1.2, ear: -.6, eb: .4, eyes: -.5, live: -1, ...R_(1, -.40, .96, .08, .6), ...L(1, .42, .84, .10, -1, .3) }],
    [.22, { z: .02, y: -.17, pitch: .10, roll: .06, sp: .18, cp: .24, cy: .10, np: .30, hp: .22, hr: .30, jaw: .8, ear: -1.2, eb: .1, eyes: -.7, ...R_(1, -.12, .98, .17, .3), ...L(1, .30, .56, .16, .1, .2) }],
    [.40, { roll: -.06, hr: -.28, x: .02 }], [.60, { roll: .06, hr: .26, x: -.02 }], [.80, { z: .02, y: -.16, pitch: .10, roll: -.03, sp: .16, cp: .22, np: .26, hp: .20, hr: -.15, jaw: .6, ear: -1, eyes: -.6, live: -.9, ...R_(1, -.12, .98, .17, .3), ...L(1, .30, .56, .16, .1, .2) }],
    [.92, { y: -.04, np: 0, hp: -.05, hr: .1, ear: .4, eyes: .3, ...R_(0, -.22, .70, .16), ...L(0, .26, .60, .14, -.3) }], [1, ZERO]]),
  // by the scruff: lies back against the pull, heels trailing, arms everywhere at first and then hardly at all
  dragged: Clip.of(S, [
    [0, ZERO], [.05, { y: -.10, pitch: -.60, sp: -.10, cp: -.14, np: .10, hp: .20, jaw: 1.3, ear: .6, eb: .4, eyes: .8, live: -1, shake: .5, ar: 0, nk: 0, ...R_(1, -.46, 1.08, .10, .6), ...L(1, .48, 1.02, .16, -1.2, .5), ...H(1, .03, .02, .02) }],
    [.14, { y: -.17, pitch: -.98, roll: .10, sp: -.04, cp: -.06, np: .18, hp: .30, hr: .2, ...R_(1, -.20, 1.14, .02, .7), ...L(1, .52, .84, .34, -.8, .6), ...H(1, .06, .02, .08) }],
    [.27, { roll: -.12, hr: -.25, jaw: .8, ...R_(1, -.52, .90, .30, .5), ...L(1, .30, 1.16, .08, -1.4, .2), ...H(1, .02, .09, .02) }], [.40, { roll: .12, hr: .28, jaw: 1.2, ...R_(1, -.24, 1.12, .00, .7), ...L(1, .54, .80, .30, -.7, .6), ...H(1, .08, .02, .10) }],
    [.53, { roll: -.10, hr: -.35, jaw: .7, shake: .3, ...R_(1, -.54, .78, .26, .2), ...L(1, .36, 1.02, .14, -1.1, .2), ...H(1, .03, .04, .04) }], [.68, { roll: .10, hr: .42, jaw: .5, eyes: 0, ear: -.4, ...R_(1, -.48, .72, .10, 0), ...L(1, .54, .72, .12, -.3, .5), ...H(1, .07, .01, .06) }],
    [.84, { roll: -.10, hr: -.48, jaw: .6, shake: 0, eyes: -.5, ear: -1, ...R_(1, -.54, .66, .12, 0), ...L(1, .48, .66, .14, 0, .3) }], [1, { y: -.17, pitch: -.98, roll: .06, hr: .5, eyes: -.6, ...R_(1, -.52, .66, .10, 0), ...L(1, .52, .66, .12, 0, .4) }]]),
  // spun half round, off its feet and flat on its back
  death: Clip.of(S, [
    [0, ZERO], [.12, { y: .01, z: -.10, pitch: -.25, yaw: .25, sp: -.22, cp: -.26, cy: .45, hp: -.40, hr: .3, jaw: 1.3, ear: -.4, eb: .5, eyes: .6, live: -1, ...R_(1, -.42, 1.12, .06, .6), ...L(1, .46, 1.00, .10, -1.3, .5) }],
    [.30, { y: -.10, z: -.24, pitch: -.80, yaw: .40, roll: .10, sp: -.10, cp: -.08, hp: -.10, ...R_(1, -.38, 1.10, .20, .4), ...L(1, .44, .98, .22, -1.2, .6), ...H(.6, .02, .10, .14) }],
    [.46, { y: -.425, z: -.34, pitch: -1.50, yaw: .45, roll: .22, sp: .05, cp: .08, hp: .30, jaw: .9, ...H(1, .03, .10, .16) }], [.54, { y: -.39, pitch: -1.44, hp: .10, ...H(1, .04, .03, .10) }],
    [.64, { y: -.430, z: -.35, pitch: -1.50, roll: .24, cp: .05, hp: -.05, hr: .5, eyes: -.6, ear: -.9, ...R_(1, -.44, .88, -.14, 0), ...L(1, .47, .78, -.10, .1, .5, 0, -1.4), ...H(1, .05, .0, .03) }],
    [1, { x: 0, y: -.432, z: -.35, pitch: -1.51, yaw: .45, roll: .24, sp: .04, sy: 0, cp: .04, cy: .10, cr: 0, np: 0, hp: -.08, hy: 0, hr: .62, jaw: .7, ear: -1.1, eb: 0, live: -1, eyes: -1, shake: 0, ...R_(1, -.45, .87, -.15, 0), ...L(1, .48, .77, -.11, .1, .5, 0, -1.45), ...H(1, .06, .0, .02) }]]),
  // up out of the dark like a jack-in-the-box
  emerge: Clip.of(S, [
    [0, { ...ZERO, y: -.30, pitch: .30, sp: .30, cp: .30, np: -.2, hp: -.30, ear: -1, eb: .6, eyes: -.8, live: -1, ...L(1, .16, .72, .18, -.6), ...R_(1, -.12, .72, .20) }],
    [.30, { y: -.33, hp: -.45, ear: .6, eb: 0, eyes: .5 }], [.45, { y: -.34, sp: .32, eyes: 1 }],
    [.64, { y: .16, pitch: -.12, sp: -.14, cp: -.18, hp: -.12, jaw: 1.3, ear: 1.1, ...L(1, .42, 1.05, .12, -1.6, .4), ...R_(1, -.42, 1.02, .10, .5), ...H(.8, .05, .10, .04) }],
    [.80, { y: -.13, pitch: .08, sp: .10, cp: .10, hp: .02, jaw: .5, ear: .3, eyes: .2, ...L(1, .30, .66, .20, -.6), ...R_(1, -.30, .66, .20), ...H(0, .05, .02, .02) }], [1, ZERO]]),
};

export function createGoblinAnimator(root: Object3D): Animator {
  const rig = new Rig(root), mats = ownMaterials(root), m = new Motion(S.count), V = new Float32Array(3), W = new Float32Array(3), Q = new Float32Array(4), Q2 = new Float32Array(4), Q3 = new Float32Array(4), SL = new Float32Array(2), i = (n: string): number => rig.i(n);
  const hips = i('hips'), spine = i('spine'), chest = i('chest'), neck = i('neck'), head = i('head'), jaw = i('jaw'), ears = [i('ear_l'), i('ear_r')], bow = i('bow'), bowU = i('bow_u'), bowD = i('bow_d'), string = i('string'), arrow = i('arrow'), quiver = i('quiver');
  const limb = (a: string, b: string, c: string): Limb => { const h = i(c) * 3; return new Limb(rig, i(a), i(b), rig.rest[h], rig.rest[h + 1], rig.rest[h + 2]); };
  const arms = ['l', 'r'].map((s) => ({ side: s === 'l' ? 1 : -1, clav: i('clav_' + s), hand: i('hand_' + s), fing: i('fing_' + s), limb: limb('uarm_' + s, 'farm_' + s, 'hand_' + s) }));
  const legs = ['l', 'r'].map((s) => ({ side: s === 'l' ? 1 : -1, foot: i('foot_' + s), toe: i('toe_' + s), limb: limb('thigh_' + s, 'shin_' + s, 'foot_' + s) }));
  const tails = [new Trail(rig, i('tail1'), 0, -.025, -.09, 3.0, .38, .01, .6), new Trail(rig, i('tail2'), 0, -.105, -.063, 2.3, .28, .03, 1)];
  const capeB = i('cape_b'), skF = i('skirt_f'), skB = i('skirt_b'), cape = new Trail(rig, capeB, 0, -.20, -.09, 2.4, .36, .02, .8), skirtF = new Trail(rig, skF, 0, -.20, .05, 2.8, .40, .01, .5), skirtB = new Trail(rig, skB, 0, -.20, -.05, 2.6, .38, .01, .7);
  const feet = new Feet(HOME, [0, .5]), gait: Gait = { duty: .62, stride: .7, lift: .07, settle: .22, slack: .09 }, seed = Math.random() * 50;
  let time = seed, low = 0, lookY = 0, lookP = 0, eyes = 1, lean = 0, lastSpeed = 0, turn = 0, sP = 0, aimP = 0, was = '', wasPh = 0, dir = 1, rock = 0, back = 0, met = false; m.round = [S.pitch, S.roll];

  return {
    root,
    update(rawDt: number, v: ActorView): void {
      const dt = clamp(rawDt, 0, .1), k = root.scale.x || 1; time += dt; const dead = v.mode === 'dead', act = dead ? 'death' : v.action, ph = dead && v.action !== 'death' ? 1 : v.phase, T = m.target;
      if (act === 'hit' && (was !== act || ph < wasPh - .5)) dir = Math.random() < .5 ? -1 : 1; was = act; wasPh = ph;
      m.begin(); ST[act]?.add(T, ph); if (act === 'hit' && dir < 0) for (const c of [S.yaw, S.roll, S.cy, S.cr, S.hy, S.hr]) T[c] *= -1; if (act === 'swat' && v.extra.flail) for (const c of [S.hy, S.hr, S.roll]) T[c] *= -1;
      if (act === 'tumble') { const way = v.extra.way ?? 0; if (way) T[S.roll] *= -way; else { T[S.pitch] -= T[S.roll]; T[S.roll] = 0; } } if (!met) { met = true; individual(mats, 'goblin_body', v); }
      m.resolve(dt, act, ph, act === 'hit' ? 24 : act === 'tumble' || act === 'duck' ? 26 : act ? 15 : 10, act === 'emerge'); const c = m.v, live = clamp(1 + c[S.live]);
      const sp = v.speed, run = smooth(2.2, 4.6, sp), walk = smooth(.05, .5, sp) * (1 - run); low += ((v.crouch && !dead ? 1 : 0) * (1 - run * .7) - low) * ease(dt, .16); const pk = clamp(v.extra.peek ?? 0, -1, 1) * live * (1 - run), flat = low * live * (1 - .3 * Math.abs(pk));
      // ---- gait: a rolling shuffle that turns into an all-out scamper
      gait.stride = lerp(clamp(.42 + sp * .24, .4, .95), .75 + sp * .17, run); gait.duty = lerp(.62, .28, run); gait.lift = lerp(.06, .16, run); feet.home[2] = .08 + c[S.st] * .13; feet.home[5] = .08 - c[S.st] * .11; feet.home[0] = .130 + .035 * flat + .02 * Math.abs(c[S.st]); feet.home[3] = -feet.home[0];
      feet.frame(v, k); feet.update(dt, v, gait, v.mode === 'air');
      const acc = dt > 0 ? clamp((sp - lastSpeed) / dt, -20, 20) : 0; lastSpeed = sp; lean += (clamp(acc * .014, -.22, .22) - lean) * ease(dt, .1); turn += (clamp(v.turnRate, -4, 4) - turn) * ease(dt, .1); slope(SL, v); sP += (SL[0] * .35 - sP) * ease(dt, .2);
      const cyc = feet.cycle * 6.2832, sw = Math.sin(cyc + 1.1), bob = Math.cos(cyc * 2 + .6), br = Math.sin(time * (1.7 + 1.5 * v.alert)), trem = c[S.shake] * Math.sin(time * 38) * .008, calm = live * (1 - run); rock += ((feet.up[0] - feet.up[1]) - rock) * ease(dt, .06);
      const sway = wobble(time * .8, 2) * calm, jit = twitch(time * .7, 4) * calm * v.alert;
      rig.reset();
      rig.move(hips, c[S.x] + .13 * pk + sway * .012 - rock * .022 * walk + jit * .012 + Math.sin(time * 1.1) * .035 * flat, c[S.y] + trem - (.055 * run + .012 * walk + .235 * flat + .02 * v.alert) * live + (br * .004 + bob * (.012 * walk + .034 * run)) * live, c[S.z] - .05 * flat);
      rig.rot(hips, c[S.pitch] + (sP + .08 + .20 * run + .24 * flat + lean) * live, c[S.yaw] - sw * (.10 * walk + .16 * run) + turn * .03, c[S.roll] - .16 * pk + (rock * .06 * walk - turn * .05 * run) * live);
      rig.rot(spine, c[S.sp] + (.07 + .08 * run + .16 * flat) * live, c[S.sy] + turn * .04, -rock * .04 * walk - .22 * pk); rig.rot(chest, c[S.cp] + (.10 + .06 * run + .14 * flat + br * .014) * live + trem * 2, c[S.cy] + sw * (.14 * walk + .30 * run) + turn * .05, c[S.cr] - .24 * pk - rock * .05 * walk);
      // ---- head: always on whoever it is afraid of, even over its shoulder
      let ly = 0, lp = 0, want = 0;
      if (v.look) { const dx = v.look.x - v.x, dz = v.look.z - v.z, cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), lx = dx * cy - dz * sy, lz = dx * sy + dz * cy, d = Math.hypot(lx, lz) + .3, a = Math.atan2(lx, lz); if (Math.abs(a) < 2.4) back = Math.sign(a) || 1; ly = clamp(Math.abs(a) > 2.4 ? back * Math.abs(a) : a, -1.25, 1.25) * (1 - .35 * run); want = Math.atan2(v.look.y - v.y - .95, d); lp = clamp(-want, -.5, .5); }
      else { ly = twitch(time * .55, 3) * .7 * calm; lp = twitch(time * .4, 8) * .14 * calm; }
      lookY += (ly * live - lookY) * ease(dt, .09); lookP += (lp * live - lookP) * ease(dt, .12); aimP += (clamp(want, -.7, .8) * c[S.aim] - aimP) * ease(dt, .07);
      rig.rot(neck, c[S.np] - (.10 + .12 * run + .30 * flat) * live, lookY * .35, 0); rig.rot(head, 0, 0, 0); rig.fkAll();
      const free = clamp(Math.abs(c[S.pitch]) - .4) + clamp(Math.abs(c[S.roll]) - .5) + clamp(c[S.np] * 3), tilt = twitch(time * .5, 6) * .18 * calm;   // fallen or dazed, the head goes with the body
      qeuler(Q, 0, c[S.hp] + lookP + (.04 + .10 * run - .06 * flat) * live + trem * 4, c[S.yaw] + c[S.cy] + c[S.sy] + c[S.hy] + lookY, c[S.hr] - .30 * pk + tilt * (1 - Math.abs(pk)) + trem * 5); rig.setModel(head, Q, 0, .92 * (1 - clamp(free)));
      if (free > .01) rig.add(head, c[S.hp] * clamp(free), 0, c[S.hr] * clamp(free)); rig.fk(head); rig.rot(jaw, Math.max(0, c[S.jaw]) * .42 + Math.max(0, twitch(time * 2.6, 9)) * .10 * live + c[S.shake] * Math.abs(Math.sin(time * 26)) * .10 + run * .12 * live, 0, 0);
      const flick = twitch(time * 1.6, 11) * .22 * calm; for (let e = 0; e < 2; e++) { const s = e ? -1 : 1; rig.rot(ears[e], 0, s * (c[S.eb] * .5 + (.75 * run + .28 * flat) * live - .10 * v.alert), s * (c[S.ear] * .42 + (.12 * v.alert - .10 * run - .30 * flat + bob * .10 * run + (e ? flick : -flick * .6)) * live)); }
      // ---- arms: swinging freely, taken over by the hands' targets when they have work to do
      const cb = chest * 3, ox = rig.mp[cb] - CHEST[0], oy = rig.mp[cb + 1] - CHEST[1], oz = rig.mp[cb + 2] - CHEST[2], ca = Math.cos(aimP), sa = Math.sin(aimP);
      const place = (o: number): void => { const y = c[o + 1] - .92, z = c[o + 2]; V[0] = c[o] + ox; V[1] = .92 + y * ca + z * sa + oy + trem; V[2] = z * ca - y * sa + oz; };
      for (let a = 0; a < 2; a++) {
        const A = arms[a], s = A.side, o = a ? S.rx : S.lx, w = clamp(c[o - 1]), pump = (a ? 1 : -.45) * sw * (.30 * walk + .95 * run); place(o); let x = V[0], y = V[1], z = V[2]; const nk = a ? clamp(c[S.nk]) : 0, el = c[a ? S.re : S.le];
        if (nk > 0) { rig.point(W, string, FIST[0], FIST[1] + BRACE, FIST[2]); x = lerp(x, W[0] - .020, nk); y = lerp(y, W[1] - .012, nk); z = lerp(z, W[2] - .064, nk); }
        const reach = clamp((c[o + 1] - .95) * 3) * w; rig.rot(A.clav, -reach * .1, 0, s * reach * .30); rig.fk(A.clav);
        rig.rot(A.limb.a, (.20 + .10 * walk + .35 * run) * live - .55 * flat + pump, 0, s * (.10 + .10 * v.alert + .14 * run - .10 * flat) * live); rig.fk(A.limb.a);
        rig.rot(A.limb.b, (-.45 - .15 * v.alert - (a ? .75 : .30) * run - 1.05 * flat) * live - Math.max(0, -pump) * .5, 0, -s * (.12 + .35 * flat) * live); rig.fk(A.limb.b);
        if (w > .001) { qrot(W, 0, rig.mq, chest * 4, s * .8, -.7 + el * 1.0, -.55); A.limb.solve(x, y, z, W[0], W[1], W[2], w, 0); }
        rig.rot(A.hand, .10, 0, s * -.12 * run); rig.fk(A.hand);
        if (!a) { qeuler(Q, 0, c[S.lp] - aimP, c[S.lh], 0); qeuler(Q2, 0, 0, c[S.lt], c[S.lr]); qmul(Q3, 0, Q, 0, Q2, 0); if (w > .001) rig.setModel(A.hand, Q3, 0, w); rig.rot(A.fing, 0, 0, 0); rig.fk(A.fing); rig.fk(bow); const d = c[S.dr], bend = d * .34; rig.rot(bowU, -bend, 0, 0); rig.rot(bowD, bend, 0, 0); rig.fk(bowU); rig.fk(bowD); rig.move(string, 0, d * PULL, 0); rig.fk(string); }
        else { rig.rot(A.fing, 0, 0, clamp(-c[S.rf], 0, 1) * -.7 - .25 * calm * (1 - w)); rig.fk(A.fing); }
      }
      // ---- the arrow in its fingers, then on the string
      const show = c[S.ar] > .5 && !dead, nk = clamp(c[S.nk]); rig.s[arrow] = show ? 1 : .0001;
      if (show) {
        rig.point(V, bow, FIST[0] + .017, FIST[1], FIST[2] + .024); const vx = V[0], vy = V[1], vz = V[2]; rig.point(W, string, FIST[0], FIST[1] + BRACE, FIST[2] + .010); const dx = vx - W[0], dy = vy - W[1], dz = vz - W[2];
        const yaw = lerp(c[S.ay], Math.atan2(dx, dz), nk), pit = lerp(c[S.ap], -Math.atan2(dy, Math.hypot(dx, dz)), nk); qeuler(Q, 0, pit, yaw, 0); rig.point(V, arms[1].hand, -FIST[0], FIST[1], FIST[2]); qrot(Q2, 0, Q, 0, 0, 0, -c[S.ag]);
        const a = arrow * 3; rig.move(arrow, lerp(V[0] + Q2[0], W[0], nk) - rig.off[a], lerp(V[1] + Q2[1], W[1], nk) - rig.off[a + 1], lerp(V[2] + Q2[2], W[2], nk) - rig.off[a + 2]); rig.fk(arrow); rig.setModel(arrow, Q, 0);
      }
      // ---- legs
      const kw = clamp(c[S.kw]), hb = hips * 3; let fwd = 0, aft = 0;
      for (let l = 0; l < 2; l++) {
        const G = legs[l], f = l * 3, up = feet.up[l], st = feet.step[l]; let x = feet.pos[f], y = feet.pos[f + 1], z = feet.pos[f + 2], pitch = up * lerp(.75 + .55 * run, -.30, smooth(.25, .85, st)); const trail = z - rig.mp[hb + 2] - .10; pitch += clamp(-trail - .10, 0, .5) * 1.6;
        if (kw > .001) { qrot(V, 0, rig.mq, hips * 4, HOME[l][0] + c[S.kx] * G.side - rig.rest[hb], c[S.ky] - rig.rest[hb + 1], HOME[l][2] + c[S.kz] * (l ? .4 : 1) - rig.rest[hb + 2]); x = lerp(x, V[0] + rig.mp[hb], kw); y = lerp(y, Math.max(V[1] + rig.mp[hb + 1], .03), kw); z = lerp(z, V[2] + rig.mp[hb + 2], kw); pitch = lerp(pitch, c[S.pitch] * .8, kw); if (kw > .6) feet.anchor(l, x, z); }
        qeuler(Q, 0, pitch, G.side * .10, 0); qrot(V, 0, Q, 0, ANKLE[0] * G.side, ANKLE[1], ANKLE[2]); rig.fk(G.limb.a); qrot(W, 0, rig.mq, hips * 4, G.side * (.28 + .5 * flat), .1, 1); G.limb.solve(x + V[0], y + V[1], z + V[2], W[0], W[1], W[2], 1, 0);
        rig.setModel(G.foot, Q, 0); rig.fk(G.foot); qeuler(Q, 0, up > 0 ? pitch * .35 : Math.min(pitch * .1, .2), G.side * .10, 0); if (kw < .5) rig.setModel(G.toe, Q, 0, .9);
        const kn = G.limb.b * 3, a = rig.mp[kn + 2] - rig.mp[hb + 2]; fwd = Math.max(fwd, a - .06); aft = Math.max(aft, -a - .02);
      }
      // ---- cloth
      const drop = dead ? .02 : .10; for (const t of tails) t.update(dt, v, k, 0, 0, 0, drop); rig.rot(capeB, .10 * run + wobble(time, 5) * .03, 0, 0); cape.update(dt, v, k, 0, 0, 0, drop);
      rig.rot(skF, -clamp(fwd * 3.2, 0, 1.0), 0, 0); skirtF.update(dt, v, k, 0, 0, 0, .04); rig.rot(skB, clamp(aft * 2.4, 0, .8), 0, 0); skirtB.update(dt, v, k, 0, 0, 0, .04); rig.rot(quiver, Math.sin(cyc * 2) * .05 * run + trem, 0, sw * .04 * run);
      rig.apply();
      // ---- eyes in the dark
      const open = clamp(v.extra.eyes ?? 1, 0, 1); eyes += (open - eyes) * ease(dt, .10); const blink = twitch(time * 1.1, 12) > .84 ? .15 : 1; glow(mats.get('goblin_eye'), Math.max(0, eyes * (1 + c[S.eyes]) * lerp(1, blink, live)) * (.95 + .05 * Math.sin(time * 5)));
    },
  };
}
