import type { Material, Mesh, Object3D } from 'three';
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
  // something in a clay pot, lit at its belt and lobbed over the shoulder
  attack6: Clip.of(S, [
    [0, ZERO], [.30, { y: -.08, sp: .10, cp: .12, cy: .20, hp: .25, hy: -.25, jaw: .2, ear: .6, eyes: .6, live: -.5, ...R_(1, .02, .66, .22, .5), ...L(1, .26, .70, .18, -.4) }], [.55, { y: -.05, z: -.04, yaw: -.20, sp: -.04, cp: -.04, cy: -.34, hp: 0, hy: .45, jaw: .6, st: -.5, ...R_(1, -.34, 1.02, -.02, .9), ...L(1, .26, .86, .30, -.7) }],
    [1.0, { y: -.07, z: -.09, yaw: -.32, sp: -.10, cp: -.16, cy: -.56, cr: -.06, hp: .1, hy: .70, jaw: 1, ear: 1, eyes: .9, shake: .4, ...R_(1, -.36, 1.20, -.20, 1), ...L(1, .20, .98, .38, -.9) }],
    [1.25, { y: 0, z: .12, yaw: .12, pitch: .10, sp: .10, cp: .12, cy: .30, cr: .04, hp: -.05, hy: -.2, jaw: 1.3, st: .9, shake: 0, ...R_(1, -.12, 1.26, .38, .6), ...L(1, .36, .72, .0, -.3) }], [1.7, { y: -.08, z: .12, yaw: .24, sp: .16, cy: .46, hy: -.4, ...R_(1, .08, .74, .42, .2), ...L(1, .38, .66, -.04, -.3) }],
    [2.2, { y: -.10, z: .04, yaw: .05, pitch: 0, sp: .06, cp: .04, cy: .10, cr: 0, hy: -.1, hp: -.2, jaw: 1.1, ear: .9, eyes: .5, ...R_(1, -.20, .72, .26, .3), ...L(1, .26, .72, .18, -.5) }], [2.6, { hp: -.3, jaw: 1.2, y: -.06, ...R_(0), ...L(0, .22, .60, .18, -.5) }], [3, ZERO]]),
  // up and sideways, and the string goes while it is still in the air
  attack7: Clip.of(S, [
    [0, ZERO], [.20, { y: -.06, yaw: -.12, cy: -.12, cr: -.10, hy: .15, ear: .5, st: .55, live: -.4, ...R_(1, -.20, 1.12, -.08, 1.4), ...L(1, .18, .72, .27, -.95, 0, -.3) }], [.28, { ar: 1, ap: 1.75, ay: 0, rf: .6, ...R_(1, -.19, 1.09, -.11, 1.5) }], [.42, { nk: 0, ap: 1.0, ...R_(1, -.21, 1.16, .06, 1.2), ...L(1, .13, .80, .36, -1.35, 0, -.35) }],
    [.58, { ap: 0, nk: 1, dr: .05, y: -.24, yaw: -.22, sp: .10, cp: .10, cy: -.18, hy: .3, aim: .8, st: .9, jaw: .3, ...R_(1, -.02, .74, .27, .5), ...L(1, .08, .75, .41, AIM, 0, CANT) }], [.76, { y: -.27, dr: .55, ...R_(1, 0, .70, .18, .7), ...L(1, .06, .73, .46, AIM, 0, CANT) }],
    [.86, { y: .05, dr: .9, yaw: -.34, sp: -.06, cp: -.04, sy: -.10, cy: -.34, hy: .6, hr: .20, eyes: .7, ear: -.6, ...R_(1, .01, 1.00, .09, .9), ...L(1, .055, 1.02, .475, AIM, 0, CANT), ...H(1, .05, .16, .10) }], [1.0, { nk: 1, ar: 1, dr: 1.03, shake: .5, eyes: .9 }], [1.02, { ar: 0 }],
    [1.14, { nk: 0, dr: -.10, shake: 0, jaw: 1, ear: .8, ...R_(1, -.12, 1.02, -.02, .9) }], [1.6, { dr: 0, ...H(.9, .07, .10, -.04) }], [2.0, { y: -.22, sp: .14, cp: .10, hr: 0, jaw: .6, yaw: -.16, cy: -.18, hy: .3, ...R_(1, -.28, .72, .02, .5), ...L(1, .16, .74, .40, -1.1, 0, -.3), ...H(0) }],
    [2.5, { y: -.06, sp: .04, cp: .02, sy: 0, yaw: -.05, cy: -.05, hy: .1, aim: .1, eyes: 0, ear: 0, jaw: .2, rf: 0, st: .2, live: -.2, ...R_(0), ...L(0, .22, .60, .18, -.5) }], [3, ZERO]]),
  // backwards over its own heels, and a grin at the end of it
  flip: Clip.of(S, [
    [0, ZERO], [.10, { y: -.20, sp: .12, cp: .10, hp: -.2, ear: -.6, live: -1, pitch: .10, ...L(1, .28, .60, -.06, -.3), ...R_(1, -.28, .60, -.06, .3), ...H(0) }], [.24, { y: .26, sp: -.28, cp: -.28, hp: .35, pitch: -1.2, jaw: .6, ...L(1, .24, 1.14, .10, -1.2), ...R_(1, -.24, 1.14, .10, .9), ...H(1, .02, .16, .10) }],
    [.42, { y: .34, sp: .30, cp: .30, np: .2, pitch: -3.3, ...L(1, .20, .72, .26, -.6), ...R_(1, -.20, .72, .26, .4), ...H(1, -.01, .28, .18) }], [.60, { y: .14, pitch: -5.3, sp: .14, cp: .12, ...H(1, .03, .14, .08) }],
    [.72, { y: -.24, pitch: -6.283, sp: .18, cp: .14, np: 0, hp: -.2, jaw: 1, ear: .8, eyes: .6, ...L(1, .32, .56, .14, -.5), ...R_(1, -.30, .56, .14, .3), ...H(0, .05, .02, .02) }], [1, { ...ZERO, pitch: -6.283 }]]),
  // off a ledge with everything spread, and down on all it has got
  leap: Clip.of(S, [
    [0, ZERO], [.16, { y: -.24, sp: .20, cp: .16, hp: -.25, jaw: .5, ear: -.4, live: -1, ...L(1, .30, .56, -.08, -.3), ...R_(1, -.30, .56, -.08, .4), ...H(0) }], [.30, { y: .04, pitch: -.14, sp: -.16, cp: -.16, hp: -.05, jaw: 1.3, ear: 1, eyes: .7, ...L(1, .44, 1.16, .10, -1.3), ...R_(1, -.44, 1.16, .10, .9), ...H(1, .06, .18, .04) }],
    [.75, { pitch: .10, sp: .06, cp: .04, ...L(1, .46, 1.06, .18, -1.1), ...R_(1, -.46, 1.06, .18, .8), ...H(1, .07, .12, .10) }], [1, { y: -.06, pitch: .06, sp: .12, hp: -.15, ...L(1, .40, .80, .20, -.7), ...R_(1, -.40, .80, .20, .5), ...H(1, .05, .03, .08) }]]),
  land: Clip.of(S, [
    [0, { ...ZERO, y: -.20, sp: .26, cp: .20, hp: -.35, ear: -.6, jaw: .6, live: -1, ...L(1, .36, .46, .20, -.4), ...R_(1, -.34, .46, .20, .3) }], [.25, { y: -.29, sp: .32 }], [.65, { y: -.12, sp: .08, cp: .04, hp: -.15, jaw: 1.1, ear: 1, eyes: .6, ...L(0, .30, .62, .16, -.5), ...R_(0, -.28, .64, .18, .3) }], [1, ZERO]]),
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

/* The raider: the same small body under an iron cap, with a cleaver in its right fist and a round shield on its left arm.
 * The shield's face is the outside of that hand, so a heading of -90 degrees turns it to the front. The cleaver lies along +Z in rest, edge down:
 * ap tips its point down, ay turns it to the goblin's left, ag rolls the edge toward its left. */
const RB = (w: number, x: number, y: number, z: number, e = 0, ap = 0, ay = 0, ag = 0): P => ({ rw: w, rx: x, ry: y, rz: z, re: e, ap, ay, ag });
const FACE = -1.5;
const RT: Record<string, Clip> = {
  // across, from its right to its left
  attack1: Clip.of(S, [
    [0, ZERO], [.50, { y: -.05, z: -.05, yaw: -.24, cy: -.46, cr: -.06, hy: .55, jaw: .4, ear: .4, st: -.6, live: -.5, ...RB(1, -.45, 1.00, -.04, .7, -.9, -1.1, .4), ...L(1, .15, .80, .30, 0, FACE) }],
    [1.0, { y: -.06, z: -.08, yaw: -.34, cy: -.62, hy: .74, jaw: .7, shake: .2, ...RB(1, -.46, 1.05, -.13, .9, -1.0, -1.9, .9), ...L(1, .13, .82, .32, 0, FACE) }],
    [1.35, { z: .14, y: -.11, yaw: .02, pitch: .08, sp: .06, cp: .08, cy: .12, hy: -.05, jaw: 1.1, st: .9, shake: 0, ...RB(1, -.08, .86, .50, .4, .05, .05, 1.5), ...L(1, .26, .78, .18, 0, -1.1) }],
    [1.75, { yaw: .28, cy: .55, hy: -.6, ...RB(1, .24, .74, .36, .2, .15, 1.35, 1.55), ...L(1, .38, .76, -.02, .1, -.5) }], [2.2, { z: .10, yaw: .24, cy: .46, hy: -.5, jaw: .5, ...RB(1, .24, .70, .30, .2, .25, 1.5, 1.4) }],
    [2.65, { y: -.03, z: .02, yaw: .05, pitch: 0, sp: 0, cp: 0, cy: .08, hy: -.1, st: 0, live: -.2, ...RB(0, -.24, .70, .22, .2, -.5, .3, .2), ...L(0, .22, .74, .24, 0, -1) }], [3, ZERO]]),
  // and back again the same way
  attack2: Clip.of(S, [
    [0, ZERO], [.50, { y: -.06, yaw: .18, cy: .38, hy: -.45, jaw: .4, st: .3, live: -.5, ...RB(1, .16, .94, .30, .7, -.35, 1.3, -.8), ...L(1, .34, .66, .04, 0, -.7) }], [1.0, { y: -.07, z: -.04, yaw: .28, cy: .52, hy: -.62, jaw: .7, ...RB(1, .20, 1.00, .22, .9, -.5, 1.9, -1.2) }],
    [1.35, { z: .14, y: -.10, yaw: -.02, pitch: .06, sp: .05, cy: -.05, hy: 0, jaw: 1.1, st: -.7, ...RB(1, -.10, .88, .50, .5, .0, .1, -1.5), ...L(1, .32, .70, -.04, 0, -.4) }],
    [1.75, { yaw: -.26, cy: -.50, hy: .55, ...RB(1, -.44, .86, .18, .6, .05, -1.35, -1.55), ...L(1, .22, .78, .18, 0, -1.1) }], [2.2, { z: .10, cy: -.42, jaw: .5, ...RB(1, -.44, .78, .12, .4, .2, -1.4, -1.2) }],
    [2.65, { y: -.03, z: .02, yaw: -.05, pitch: 0, sp: 0, cy: -.08, hy: .1, st: 0, live: -.2, ...RB(0, -.26, .70, .20, .2, -.5, .1, -.1), ...L(0, .22, .74, .24, 0, -1) }], [3, ZERO]]),
  // off both feet with the cleaver behind its head, and down on somebody's
  attack3: Clip.of(S, [
    [0, ZERO], [.45, { y: -.18, z: -.06, sp: .12, cp: .14, hp: -.25, jaw: .5, ear: -.3, st: .5, live: -.8, ...RB(1, -.34, .96, -.06, .8, -1.2, -.3, 0), ...L(1, .18, .74, .32, 0, FACE) }], [1.0, { y: -.24, z: -.10, sp: .10, cp: .04, hp: -.35, jaw: .9, shake: .6, eyes: .6, ...RB(1, -.22, 1.24, -.16, 1, -2.1, -.1, 0), ...H(0) }],
    [1.18, { y: .06, z: .06, pitch: -.20, sp: -.14, cp: -.22, hp: -.05, jaw: 1.3, ear: 1, shake: 0, ...RB(1, -.15, 1.34, -.14, 1, -2.5, 0, 0), ...L(1, .34, .96, .22, -.2, -1.0), ...H(1, .03, .16, -.12) }],
    [1.55, { y: .03, pitch: .10, sp: .08, cp: .10, ...RB(1, -.10, 1.16, .36, .6, -.9, 0, 0), ...H(1, .05, .16, .06) }], [1.85, { y: -.10, z: .12, pitch: .22, sp: .22, cp: .24, hp: -.1, jaw: .8, ...RB(1, -.07, .62, .50, .2, .55, .05, 0), ...L(1, .36, .72, .0, .1, -.6), ...H(.6, .05, .04, .05) }],
    [2.1, { y: -.28, z: .12, pitch: .16, sp: .24, cp: .22, st: .8, ear: 0, ...RB(1, -.06, .46, .48, .1, .75, .05, 0), ...H(0) }], [2.5, { y: -.14, z: .04, pitch: .04, sp: .08, cp: .06, jaw: .2, eyes: 0, st: .2, live: -.3, ...RB(0, -.24, .64, .24, .2, -.3, .2, 0), ...L(0, .22, .74, .24, 0, -1) }], [3, ZERO]]),
  // the boss of the shield, with everything it weighs behind it
  attack4: Clip.of(S, [
    [0, ZERO], [.50, { y: -.10, z: -.08, yaw: .20, cy: .34, sp: .06, hy: -.4, jaw: .3, ear: -.5, st: -.4, live: -.6, ...L(1, .18, .84, .14, 0, FACE), ...RB(1, -.38, .72, -.06, .3, -.3, -.6, 0) }], [1.0, { y: -.14, z: -.12, yaw: .30, cy: .44, hy: -.55, shake: .3, ...L(1, .20, .84, .06, 0, FACE + .1) }],
    [1.45, { y: -.04, z: .22, pitch: .14, yaw: -.20, sp: .08, cp: .06, cy: -.36, hy: .42, jaw: 1.2, ear: .6, st: 1.1, shake: 0, ...L(1, .02, .90, .50, -.1, FACE - .15), ...RB(1, -.44, .76, -.14, .4, -.2, -1.2, 0) }], [1.9, { z: .22, ...L(1, .02, .92, .50, -.15, FACE - .15) }],
    [2.5, { y: -.05, z: .05, pitch: .02, yaw: 0, sp: 0, cp: 0, cy: 0, hy: 0, jaw: .3, st: 0, live: -.2, ...L(0, .18, .78, .30, 0, FACE), ...RB(0, -.26, .68, .14, .2, -.4, 0, 0) }], [3, ZERO]]),
  // down on its haunches and at the shins
  attack5: Clip.of(S, [
    [0, ZERO], [.50, { y: -.22, z: -.04, yaw: -.26, sp: .14, cp: .16, cy: -.42, hy: .55, hp: -.2, jaw: .4, ear: -.4, st: .4, live: -.7, ...RB(1, -.46, .50, .0, .2, .0, -1.4, 1.1), ...L(1, .14, .84, .32, -.2, FACE) }], [1.0, { y: -.29, z: -.05, yaw: -.36, cy: -.58, hy: .75, jaw: .8, ...RB(1, -.46, .44, -.08, .2, .0, -2.0, 1.4) }],
    [1.4, { y: -.30, z: .10, yaw: .02, sp: .20, cp: .18, cy: .10, hy: 0, jaw: 1.1, ...RB(1, -.10, .32, .50, .1, .05, .0, 1.57), ...L(1, .28, .92, .20, -.3, -1.1) }], [1.8, { y: -.28, z: .10, yaw: .32, cy: .60, hy: -.7, ...RB(1, .28, .34, .34, .1, .0, 1.4, 1.57), ...L(1, .38, .86, .0, 0, -.5) }],
    [2.25, { y: -.20, cy: .42, hy: -.45, jaw: .4, ...RB(1, .24, .46, .28, .1, .1, 1.3, 1.3) }], [2.65, { y: -.05, z: .01, yaw: .05, sp: .02, cp: .02, cy: .05, hy: 0, hp: 0, st: 0, ear: 0, live: -.2, ...RB(0, -.24, .66, .22, .2, -.5, .3, .1), ...L(0, .22, .74, .24, 0, -1) }], [3, ZERO]]),
  // straight over the rim of the shield
  attack6: Clip.of(S, [
    [0, ZERO], [.55, { y: -.10, z: -.08, yaw: -.20, cy: -.38, hy: .5, sp: .06, jaw: .2, ear: -.6, eyes: .5, st: -.6, live: -.6, ...L(1, .08, .84, .36, 0, FACE), ...RB(1, -.32, .96, -.12, .9, .05, .05, -1.2) }], [1.0, { y: -.12, z: -.12, yaw: -.26, cy: -.46, hy: .6, shake: .4, ...RB(1, -.32, .98, -.20, 1, .05, .08, -1.4) }],
    [1.4, { y: -.10, z: .20, pitch: .14, yaw: .20, sp: .10, cp: .08, cy: .40, hy: -.5, jaw: 1.1, st: 1.1, shake: 0, ...L(1, .24, .76, .16, 0, -1.1), ...RB(1, -.06, .96, .56, .6, .0, -.05, -1.4) }], [1.8, { z: .20, ...RB(1, -.06, .95, .56, .6, .05, -.05, -1.4) }],
    [2.5, { y: -.04, z: .04, pitch: 0, yaw: 0, sp: 0, cp: 0, cy: 0, hy: 0, jaw: .3, ear: 0, eyes: 0, st: 0, live: -.2, ...L(0, .18, .78, .28, 0, -1.3), ...RB(0, -.26, .72, .18, .3, -.5, .1, -.3) }], [3, ZERO]]),
  // flings the blow aside with the whole shield
  parry: Clip.of(S, [
    [0, ZERO], [.16, { y: -.09, z: -.03, yaw: -.16, cy: -.30, hy: .35, sp: .06, hp: .1, ear: -.7, live: -.7, ...L(1, -.02, .92, .36, -.1, FACE - .3), ...RB(1, -.38, .74, -.04, .4, -.6, -.5, 0) }], [.40, { cy: -.34, ...L(1, -.03, .94, .36, -.1, FACE - .3) }],
    [.60, { y: -.05, z: .05, yaw: .18, cy: .42, hy: -.45, jaw: 1, ear: .7, ...L(1, .48, 1.00, .20, -.2, -.35), ...RB(1, -.40, .96, -.08, .8, -1.0, -1.0, .4) }], [.80, { cy: .34, ...L(1, .46, .92, .14, -.1, -.3) }], [1, ZERO]]),
  // beats the flat of the blade on the rim: come on, then
  taunt: Clip.of(S, [
    [0, ZERO], [.14, { y: -.10, sp: .05, cp: .05, cy: .15, hp: -.05, jaw: .4, live: -.6, st: .6, ...L(1, .10, .90, .34, -.1, -1.2), ...RB(1, -.34, 1.02, .22, .8, -1.1, .3, 0) }], [.24, { jaw: 1, ear: .8, ...RB(1, -.06, 1.02, .40, .6, -.5, 1.0, .2), ...L(1, .12, .88, .33, -.1, -1.25) }], [.34, { jaw: .4, ...RB(1, -.34, 1.04, .22, .8, -1.1, .3, 0), ...L(1, .10, .92, .35, -.1, -1.2) }],
    [.44, { jaw: 1.1, hr: .12, ...RB(1, -.06, 1.02, .40, .6, -.5, 1.0, .2), ...L(1, .12, .88, .33, -.1, -1.25) }], [.54, { jaw: .5, hr: 0, ...RB(1, -.34, 1.04, .22, .8, -1.1, .3, 0), ...L(1, .10, .92, .35, -.1, -1.2) }], [.64, { jaw: 1.1, hr: -.12, ...RB(1, -.06, 1.02, .40, .6, -.5, 1.0, .2), ...L(1, .12, .88, .33, -.1, -1.25) }],
    [.80, { y: .02, sp: -.12, cp: -.14, hp: -.25, hr: 0, cy: 0, jaw: 1.3, ear: 1, eyes: .8, shake: 1.2, ...RB(1, -.40, 1.26, .06, .9, -1.5, -.3, 0), ...L(1, .42, .90, .14, 0, -.8) }], [1, ZERO]]),
  // a roll over the shoulder with the shield tucked in
  tumble: Clip.of(S, [
    [0, ZERO], [.10, { y: -.20, sp: .25, cp: .25, np: .25, hp: .3, ear: -.8, live: -1, roll: .25, ...L(1, .12, .74, .24, 0, FACE + .2), ...RB(1, -.22, .72, .14, .1, 1.2, .2, 0), ...H(0) }], [.26, { y: -.24, sp: .45, cp: .45, np: .45, hp: .5, roll: 1.75, ear: -1, eyes: -.6, ...H(1, -.02, .22, .16) }],
    [.46, { y: -.27, sp: .45, cp: .45, np: .45, roll: 4.0, ...H(1, -.02, .24, .18) }], [.64, { y: -.20, sp: .28, cp: .25, np: .2, hp: .1, roll: 5.9, eyes: 0, ...H(1, .03, .08, .06) }],
    [.78, { y: -.20, sp: .14, cp: .16, np: 0, hp: -.15, roll: 6.283, jaw: .7, ear: .5, eyes: .5, live: -.6, ...L(1, .14, .80, .30, 0, FACE), ...RB(1, -.32, .74, .08, .4, -.4, -.2, 0), ...H(0) }], [1, { ...ZERO, roll: 6.283 }]]),
};

export const createRaiderAnimator = (root: Object3D): Animator => createGoblinAnimator(root, true);
export function createGoblinAnimator(root: Object3D, raider = false): Animator {
  const rig = new Rig(root), mats = ownMaterials(root), m = new Motion(S.count), V = new Float32Array(3), W = new Float32Array(3), Q = new Float32Array(4), Q2 = new Float32Array(4), Q3 = new Float32Array(4), SL = new Float32Array(2), i = (n: string): number => rig.i(n);
  const hips = i('hips'), spine = i('spine'), chest = i('chest'), neck = i('neck'), head = i('head'), jaw = i('jaw'), ears = [i('ear_l'), i('ear_r')], bow = i('bow'), bowU = i('bow_u'), bowD = i('bow_d'), string = i('string'), arrow = i('arrow'), quiver = i('quiver'), shield = i('shield'), blade = i('blade'), kit = [shield, blade, i('cap'), i('pauld')], E = new Float32Array(S.count), clips = raider ? { ...ST, ...RT } : ST; root.traverse((o) => { if ((o as Mesh).isMesh && /kit/.test(((o as Mesh).material as Material).name)) o.visible = raider; });
  for (const b of raider ? [bow, quiver] : kit) rig.s[b] = .0001;
  const limb = (a: string, b: string, c: string): Limb => { const h = i(c) * 3; return new Limb(rig, i(a), i(b), rig.rest[h], rig.rest[h + 1], rig.rest[h + 2]); };
  const arms = ['l', 'r'].map((s) => ({ side: s === 'l' ? 1 : -1, clav: i('clav_' + s), hand: i('hand_' + s), fing: i('fing_' + s), limb: limb('uarm_' + s, 'farm_' + s, 'hand_' + s) }));
  const legs = ['l', 'r'].map((s) => ({ side: s === 'l' ? 1 : -1, foot: i('foot_' + s), toe: i('toe_' + s), limb: limb('thigh_' + s, 'shin_' + s, 'foot_' + s) }));
  const tails = [new Trail(rig, i('tail1'), 0, -.025, -.09, 3.0, .38, .01, .6), new Trail(rig, i('tail2'), 0, -.105, -.063, 2.3, .28, .03, 1)];
  const capeB = i('cape_b'), skF = i('skirt_f'), skB = i('skirt_b'), cape = new Trail(rig, capeB, 0, -.20, -.09, 2.4, .36, .02, .8), skirtF = new Trail(rig, skF, 0, -.20, .05, 2.8, .40, .01, .5), skirtB = new Trail(rig, skB, 0, -.20, -.05, 2.6, .38, .01, .7);
  const feet = new Feet(HOME, [0, .5]), gait: Gait = { duty: .62, stride: .7, lift: .07, settle: .22, slack: .09 }, seed = Math.random() * 50;
  let time = seed, low = 0, lookY = 0, lookP = 0, eyes = 1, lean = 0, lastSpeed = 0, turn = 0, sP = 0, aimP = 0, was = '', wasPh = 0, dir = 1, rock = 0, back = 0, met = false, guard = 0, ready = 0, clank = 0; m.round = [S.pitch, S.roll];

  /** Between blows the raider's hands are never empty: shield before it when it means to stand, low at its side when it runs. */
  const carry = (q: Float32Array, v: ActorView, dt: number, live: number): Float32Array => {
    E.set(q); const run = smooth(2.4, 4.6, v.speed), b = Math.sin(time * 2.1) * .008 * live; guard += ((v.guard ? 1 : 0) - guard) * ease(dt, .07); ready += ((v.mode === 'dead' ? 0 : .45 + .55 * v.alert) - ready) * ease(dt, .15); clank = Math.max(0, v.extra.clank ?? 0); const g = guard * (1 - run * .6), k = ready;
    const pose = (o: number, n: number, ...to: number[]): void => { const w = clamp(E[o]); for (let j = 0; j < n; j++) E[o + 1 + j] = lerp(to[j], E[o + 1 + j], w); E[o] = Math.max(w, k); };
    const lw = clamp(q[S.lw]), rw = clamp(q[S.rw]); pose(S.lw, 8, lerp(lerp(.27, .32, run), .06, g), lerp(lerp(.70, .74, run), .90, g) + b - clank * .05, lerp(lerp(.24, .06, run), .36, g) - clank * .10, lerp(0, -.08, g) + clank * .12, lerp(lerp(-.95, -.35, run), FACE, g), 0, 0, 0);
    pose(S.rw, 4, lerp(lerp(-.30, -.38, run), -.36, g), lerp(lerp(.66, .78, run), .82, g) - b, lerp(lerp(.20, -.02, run), -.02, g), lerp(.2, .7, g)); const to = [lerp(lerp(-.35, -.9, run), -.75, g), lerp(lerp(.25, -.5, run), .15, g), .1]; for (let j = 0; j < 3; j++) E[S.ap + j] = lerp(to[j], q[S.ap + j], rw);
    E[S.y] -= .05 * g * (1 - lw); E[S.sp] += .05 * g * (1 - lw); E[S.cy] -= .12 * g * (1 - lw); E[S.st] += .5 * k * (1 - run) * (1 - Math.max(lw, rw)); return E;
  };

  return {
    root,
    update(rawDt: number, v: ActorView): void {
      const dt = clamp(rawDt, 0, .1), k = root.scale.x || 1; time += dt; const dead = v.mode === 'dead', act = dead ? 'death' : v.action, ph = dead && v.action !== 'death' ? 1 : v.phase, T = m.target;
      if (act === 'hit' && (was !== act || ph < wasPh - .5)) dir = Math.random() < .5 ? -1 : 1; was = act; wasPh = ph;
      m.begin(); clips[act]?.add(T, ph); if (act === 'hit' && dir < 0) for (const c of [S.yaw, S.roll, S.cy, S.cr, S.hy, S.hr]) T[c] *= -1; if (act === 'swat' && v.extra.flail) for (const c of [S.hy, S.hr, S.roll]) T[c] *= -1;
      if (act === 'tumble') { const way = v.extra.way ?? 0; if (way) T[S.roll] *= -way; else { T[S.pitch] -= T[S.roll]; T[S.roll] = 0; } } if (!met) { met = true; individual(mats, 'goblin_body', v); }
      m.resolve(dt, act, ph, act === 'hit' ? 24 : act === 'tumble' || act === 'duck' ? 26 : act ? 15 : 10, act === 'emerge'); const live = clamp(1 + m.v[S.live]), c = raider ? carry(m.v, v, dt, live) : m.v;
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
      if (raider) { const h = arms[1].hand; qeuler(Q, 0, c[S.ap], c[S.ay], c[S.ag]); const w = clamp(c[S.rw]); if (w > .01) { rig.setModel(h, Q, 0, .55 * w); rig.fk(h); rig.fk(arms[1].fing); rig.fk(blade); rig.setModel(blade, Q, 0, w); } else rig.fk(blade); }
      const show = !raider && c[S.ar] > .5 && !dead, nk = clamp(c[S.nk]); rig.s[arrow] = show ? 1 : .0001;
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
