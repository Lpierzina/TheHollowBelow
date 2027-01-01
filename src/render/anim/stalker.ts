import type { Object3D } from 'three';
import { channels, clamp, Clip, ease, Feet, glow, individual, lerp, Limb, Motion, ownMaterials, qeuler, qrot, Rig, slope, smooth, Trail, twitch, wobble, type Gait } from './skitterer';
import type { ActorView, Animator } from './types';

/*
 * Hollow Stalker. Knuckle-walks low and slow, sprints on all fours, rears up to strike (which bares the pale throat).
 * extra.eyes 0..1 dims the eyes (default 1). extra.throat adds to the throat glow. Hands and feet are world-anchored.
 */
const S = channels('x', 'y', 'z', 'pitch', 'yaw', 'roll', 's1', 's2', 'cp', 'cy', 'cr', 'np', 'ny', 'hp', 'hy', 'hr', 'hang', 'jaw', 'live', 'flare', 'throat', 'eyes', 'shake', 'spin',
  'lw', 'lx', 'ly', 'lz', 'lp', 'lf', 'rw', 'rx', 'ry', 'rz', 'rp', 'rf', 'kw', 'kx', 'ky', 'kz');
type P = Partial<Record<Exclude<keyof typeof S, 'count'>, number>>;
// contact points: hands (knuckles) then feet (toes)
const HOME = [[.312, 0, .52], [-.312, 0, .52], [.186, 0, -.35], [-.186, 0, -.35]];
/** Hand targets are absolute wrist positions in the actor's frame; `f` curls (+) or splays (-) the claws. */
const L = (w: number, x = .305, y = .175, z = .40, p = 0, f = 0): P => ({ lw: w, lx: x, ly: y, lz: z, lp: p, lf: f });
const R_ = (w: number, x = -.305, y = .175, z = .40, p = 0, f = 0): P => ({ rw: w, rx: x, ry: y, rz: z, rp: p, rf: f });
/** Hind feet as offsets from their stance, carried with the hips. */
const H = (w: number, x = 0, y = 0, z = 0): P => ({ kw: w, kx: x, ky: y, kz: z });
const ZERO: P = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, s1: 0, s2: 0, cp: 0, cy: 0, cr: 0, np: 0, ny: 0, hp: 0, hy: 0, hr: 0, hang: 0, jaw: 0, live: 0, flare: 0, throat: 0, eyes: 0, shake: 0, spin: 0, ...L(0), ...R_(0), ...H(0) };

const ST: Record<string, Clip> = {
  // right claw across, then left; the torso winds like a spring
  attack1: Clip.of(S, [
    [0, ZERO],
    [.35, { y: -.10, z: -.12, pitch: -.12, s1: -.10, s2: -.12, cp: -.10, cy: -.35, live: -.5, hp: .10, ...R_(1, -.55, .75, .15, -.3, -.3), ...L(0) }],
    [.80, { y: -.06, z: -.22, pitch: -.26, yaw: -.18, s1: -.22, s2: -.24, cp: -.22, cy: -.62, cr: .18, np: .10, hp: .05, jaw: .25, flare: .7, throat: .15, eyes: .5, live: -.8, ...R_(1, -.74, 1.42, -.08, -1.2, -.7), ...L(.0, .33, .40, .45) }],
    [1.0, { z: -.25, yaw: -.22, cy: -.74, cr: .22, flare: .8, ...R_(1, -.76, 1.52, -.16, -1.4, -.8), ...L(1, .42, .70, .42, -.2, -.3) }],
    [1.18, { z: .10, yaw: .12, pitch: -.12, s1: -.10, s2: -.05, cp: .02, cy: .30, cr: -.10, jaw: .7, ...R_(1, -.20, 1.02, 1.12, .1, .5), ...L(1, .66, 1.15, .10, -.8, -.5) }],
    [1.36, { z: .12, yaw: .24, cy: .60, cr: -.18, flare: .4, ...R_(1, .36, .62, .74, .7, .7), ...L(1, .76, 1.46, -.12, -1.3, -.8) }],
    [1.60, { z: .26, yaw: -.05, pitch: -.04, s1: .0, s2: .05, cp: .12, cy: -.15, cr: .10, jaw: .9, ...R_(1, .05, .45, .60, .3, .4), ...L(1, .22, 1.0, 1.18, .1, .5) }],
    [1.80, { z: .28, y: -.16, yaw: -.22, cy: -.55, cr: .18, flare: .2, ...R_(1, -.30, .20, .62, 0, 0), ...L(1, -.34, .58, .82, .7, .7) }],
    [2.15, { z: .22, y: -.20, yaw: -.14, cy: -.30, cr: .06, jaw: .2, np: .15, hp: .15, throat: 0, eyes: 0, ...R_(0, -.30, .175, .50), ...L(1, .02, .30, .72, .3, .3) }],
    [2.60, { z: .06, y: -.08, cy: -.05, yaw: 0, live: -.2, ...L(0, .31, .20, .42) }], [3, ZERO]]),
  // the overhead rake: tall, slow, throat exposed
  attack2: Clip.of(S, [
    [0, ZERO],
    [.18, { y: -.16, z: .02, s1: .10, s2: .10, cp: .10, np: .15, live: -.6, ...L(0), ...R_(0) }],
    [.55, { y: .06, z: -.02, pitch: -.45, s1: -.34, s2: -.34, cp: -.22, np: -.22, hp: -.10, jaw: .5, flare: .9, throat: .8, ...L(1, .62, 1.35, .35, -1.0, -.5), ...R_(1, -.62, 1.35, .35, -1.0, -.5) }],
    [.85, { y: .12, z: .0, pitch: -.52, s1: -.42, s2: -.40, cp: -.30, np: -.24, hp: .02, jaw: 1.0, flare: 1.2, throat: 1.25, eyes: 1, live: -.9, shake: .6, ...L(1, .46, 2.12, -.02, -2.2, -.9), ...R_(1, -.46, 2.12, -.02, -2.2, -.9) }],
    [1.0, { y: .13, z: -.03, pitch: -.55, s1: -.45, s2: -.43, cp: -.34, np: -.26, hp: .0, shake: 1, throat: 1.3, ...L(1, .44, 2.16, -.12, -2.4, -1), ...R_(1, -.44, 2.16, -.12, -2.4, -1) }],
    [1.16, { y: .02, z: .14, pitch: -.28, s1: -.10, s2: .02, cp: .10, np: .10, hp: .05, shake: 0, flare: .5, ...L(1, .28, 1.45, 1.05, -.6, .1), ...R_(1, -.28, 1.45, 1.05, -.6, .1) }],
    [1.34, { y: -.26, z: .30, pitch: .10, s1: .16, s2: .20, cp: .22, np: .05, hp: .18, jaw: .6, throat: .2, flare: .1, ...L(1, .24, .33, 1.02, .3, .6), ...R_(1, -.24, .33, 1.02, .3, .6) }],
    [1.60, { y: -.30, z: .28, cp: .26, ...L(1, .25, .30, .92, .2, .7), ...R_(1, -.25, .30, .92, .2, .7) }],
    [2.15, { y: -.26, z: .20, pitch: .06, s1: .14, s2: .16, cp: .16, np: .20, hp: .10, jaw: .15, live: -.5, throat: 0, eyes: 0, ...L(1, .27, .175, .66), ...R_(1, -.27, .175, .66) }],
    [2.60, { y: -.10, z: .06, ...L(0, .30, .175, .46), ...R_(0, -.30, .175, .46) }], [3, ZERO]]),
  // the pounce: gathered on its haunches, then stretched out flat behind both hands
  attack3: Clip.of(S, [
    [0, ZERO], [.35, { y: -.28, z: -.08, s1: .10, s2: .12, cp: .06, np: -.12, hp: -.12, live: -.7, eyes: .8, flare: -.2 }],
    [.85, { y: -.42, z: -.24, pitch: -.03, s1: .16, s2: .20, cp: .08, np: -.22, hp: -.14, jaw: .5, live: -.9, eyes: 1.3, shake: .5, ...L(0), ...R_(0), ...H(0) }], [1.0, { y: -.44, z: -.28, shake: .8, flare: -.1 }],
    [1.16, { y: -.02, z: .06, pitch: -.18, s1: -.10, s2: -.12, cp: -.06, np: -.05, hp: 0, jaw: 1.0, shake: 0, flare: 1.2, ...L(1, .30, 1.02, 1.00, -.5, -.8), ...R_(1, -.30, 1.02, 1.00, -.5, -.8), ...H(1, .02, .10, -.34) }],
    [1.50, { y: .02, z: .14, pitch: .04, s1: -.04, s2: -.04, cp: .04, jaw: 1.2, flare: 1.4, ...L(1, .26, .88, 1.16, -.3, -.5), ...R_(1, -.26, .88, 1.16, -.3, -.5), ...H(1, .03, .18, -.36) }],
    [1.82, { y: -.10, z: .16, pitch: .18, s1: .08, s2: .10, cp: .14, np: .05, hp: .05, flare: .7, ...L(1, .20, .42, 1.06, .3, .6), ...R_(1, -.20, .42, 1.06, .3, .6), ...H(1, .05, .12, .0) }],
    [2.08, { y: -.38, z: .12, pitch: .12, s1: .12, s2: .16, cp: .12, np: -.05, jaw: .5, flare: .1, eyes: .2, ...L(1, .28, .175, .74), ...R_(1, -.28, .175, .74), ...H(0) }], [2.5, { y: -.20, z: .04, jaw: .1, live: -.4, eyes: 0, ...L(0, .30, .175, .50), ...R_(0, -.30, .175, .50) }], [3, ZERO]]),
  // drops flat and goes once round behind one long arm
  attack4: Clip.of(S, [
    [0, ZERO], [.50, { y: -.32, z: -.04, pitch: .04, cp: .06, cy: -.42, cr: .10, np: -.05, hp: -.05, live: -.7, eyes: .7, spin: -.45, ...R_(1, -.72, .60, .02, -.3, -.4), ...L(0) }],
    [1.0, { y: -.42, z: -.06, pitch: .08, cy: -.62, cr: .14, jaw: .5, live: -.9, eyes: 1, spin: -.80, ...R_(1, -.76, .52, -.16, -.4, -.8), ...L(1, .32, .175, .34), ...H(0) }],
    [1.12, { y: -.40, cy: -.35, jaw: .9, flare: .8, spin: .1, ...R_(1, -.84, .36, .18, -.1, -.2), ...H(1, .05, .02, 0) }], [1.96, { y: -.38, cy: .10, cr: -.06, flare: 1.5, spin: 5.0, ...R_(1, -.80, .30, .40, .1, .3), ...L(1, .26, .22, .30), ...H(1, .07, .02, 0) }],
    [2.24, { y: -.38, z: 0, cy: .38, cr: -.10, jaw: .4, flare: .3, eyes: .2, spin: 6.283, ...R_(1, -.05, .26, .76, .3, .5), ...L(1, .32, .175, .42), ...H(0) }], [2.6, { y: -.18, cy: .08, cr: 0, live: -.3, spin: 6.283, ...R_(0, -.28, .175, .52), ...L(0) }], [3, { ...ZERO, spin: 6.283 }]]),
  // three times over, one hand after the other and then both, coming on all the while
  attack5: Clip.of(S, [
    [0, ZERO], [.40, { y: -.06, z: -.10, pitch: -.20, s1: -.14, s2: -.14, cp: -.10, cy: -.28, np: -.05, jaw: .5, live: -.7, flare: .5, eyes: .6, shake: .3, ...R_(1, -.62, 1.15, .05, -.9, -.7), ...L(1, .56, .92, .30, -.7, -.6) }],
    [1.0, { y: -.04, z: -.20, pitch: -.28, yaw: -.14, s1: -.20, s2: -.20, cp: -.18, cy: -.55, cr: .14, jaw: .9, flare: .9, throat: .3, eyes: 1, shake: .8, live: -.9, ...R_(1, -.72, 1.44, -.10, -1.3, -.8), ...L(1, .60, 1.05, .22, -.9, -.8) }],
    [1.12, { z: .10, yaw: .10, pitch: -.14, cy: .34, cr: -.12, shake: 0, jaw: 1.1, ...R_(1, .02, .92, 1.08, .2, .6), ...L(1, .72, 1.38, .0, -1.2, -.8) }], [1.24, { z: .12, cy: .50, ...R_(1, .34, .58, .72, .6, .6), ...L(1, .74, 1.46, -.10, -1.3, -.8) }],
    [1.42, { z: .22, yaw: -.10, cy: -.34, cr: .12, ...R_(1, -.50, .95, .42, -.5, -.3), ...L(1, -.02, .92, 1.10, .2, .6) }], [1.54, { z: .24, cy: -.46, ...R_(1, -.62, 1.44, .18, -1.2, -.8), ...L(1, -.20, .70, .84, .5, .6) }],
    [1.66, { z: .22, y: .04, pitch: -.34, yaw: 0, s1: -.20, s2: -.18, cy: 0, cr: 0, cp: -.20, jaw: 1.2, throat: .8, flare: 1.2, ...R_(1, -.46, 1.78, .20, -1.7, -.9), ...L(1, .46, 1.72, .24, -1.6, -.9) }],
    [1.82, { z: .36, y: -.18, pitch: .04, s1: .08, s2: .12, cp: .16, throat: .2, flare: .3, ...R_(1, -.24, .48, 1.08, .3, .6), ...L(1, .24, .48, 1.08, .3, .6) }], [2.10, { z: .30, y: -.28, pitch: .06, cp: .18, jaw: .3, ...R_(1, -.27, .19, .80, .1, .4), ...L(1, .27, .19, .80, .1, .4) }],
    [2.60, { z: .08, y: -.12, live: -.3, throat: 0, eyes: 0, ...R_(0, -.30, .175, .48), ...L(0, .30, .175, .48) }], [3, ZERO]]),
  // spreads everything it has and screams
  attack6: Clip.of(S, [
    [0, ZERO], [.45, { y: -.26, z: -.08, pitch: .06, s1: .12, s2: .14, cp: .12, np: .18, hp: .22, live: -.8, flare: -.3, eyes: -.5, ...L(1, .24, .30, .52, .2, .5), ...R_(1, -.24, .30, .52, .2, .5) }], [.90, { y: -.30, z: -.12, np: .22, hp: .26, throat: .6, shake: .5, eyes: -.2 }], [1.0, { y: -.29, throat: .9, shake: .8 }],
    [1.18, { y: .10, z: .06, pitch: -.42, s1: -.30, s2: -.28, cp: -.26, np: -.18, hp: -.06, jaw: 1.5, flare: 1.7, throat: 2.0, eyes: 1.6, shake: 1, ...L(1, .92, 1.22, .22, -.9, -1), ...R_(1, -.92, 1.22, .22, -.9, -1) }],
    [1.55, { hr: .10, jaw: 1.35, shake: 1.2 }], [1.95, { y: .08, z: .08, pitch: -.40, s1: -.28, s2: -.28, cp: -.24, np: -.20, hr: -.08, jaw: 1.5, flare: 1.6, throat: 1.9, eyes: 1.5, shake: 1, ...L(1, .94, 1.28, .18, -1, -1), ...R_(1, -.94, 1.28, .18, -1, -1) }],
    [2.25, { y: -.14, pitch: -.10, hr: 0, jaw: .4, flare: .5, throat: .5, eyes: .2, shake: .2, ...L(1, .50, .50, .46, -.3, -.3), ...R_(1, -.50, .50, .46, -.3, -.3) }], [2.6, { y: -.10, live: -.3, ...L(0, .32, .175, .44), ...R_(0, -.32, .175, .44) }], [3, ZERO]]),
  // wraps the mantle about itself and lets them beat on that
  veil: Clip.of(S, [
    [0, ZERO], [.13, { y: -.16, z: -.10, pitch: -.20, s1: .10, s2: .16, cp: .20, np: .10, hp: .46, live: -.9, flare: -.6, eyes: -.5, ...L(1, -.10, 1.00, .66, -1.6, .6), ...R_(1, .10, .88, .72, -1.6, .6) }],
    [.84, { y: -.18, z: -.10, pitch: -.20, s1: .10, s2: .16, cp: .22, np: .10, hp: .48, live: -.85, flare: -.6, eyes: -.5, ...L(1, -.10, .98, .66, -1.6, .6), ...R_(1, .10, .86, .72, -1.6, .6) }],
    [.93, { y: -.06, z: .04, pitch: -.18, cp: -.06, hp: 0, jaw: .8, flare: 1.5, eyes: .6, ...L(1, .72, .98, .40, -.6, -.7), ...R_(1, -.72, .98, .40, -.6, -.7) }], [1, ZERO]]),
  // flat on the floor before it arrives, and looking up
  duck: Clip.of(S, [
    [0, ZERO], [.16, { y: -.50, z: -.06, pitch: .06, s1: .10, s2: .10, cp: .10, np: -.20, hp: -.24, live: -.9, flare: .4, eyes: .5, ...L(1, .56, .175, .58, 0, .1), ...R_(1, -.56, .175, .58, 0, .1) }],
    [.62, { y: -.52, z: -.08, pitch: .05, np: -.26, hp: -.26, jaw: .5, flare: .1, eyes: 1, ...L(1, .58, .175, .56, 0, .2), ...R_(1, -.58, .175, .56, 0, .2) }], [.80, { y: -.24, z: .04, jaw: .2, ...L(0, .34, .175, .46), ...R_(0, -.34, .175, .46) }], [1, ZERO]]),
  // up on its hind legs, throat glowing, as for the great rake, and then something else entirely
  feint: Clip.of(S, [
    [0, ZERO], [.30, { y: -.04, z: -.02, pitch: -.26, s1: -.18, s2: -.18, cp: -.10, np: -.10, jaw: .4, live: -.7, flare: .5, throat: .5, ...L(1, .56, 1.05, .40, -.8, -.4), ...R_(1, -.56, 1.05, .40, -.8, -.4) }],
    [.68, { y: .06, z: -.03, pitch: -.44, s1: -.32, s2: -.32, cp: -.20, np: -.20, hp: -.06, jaw: .8, flare: 1.0, throat: 1.0, eyes: .8, shake: .3, ...L(1, .52, 1.70, .20, -1.6, -.7), ...R_(1, -.52, 1.70, .20, -1.6, -.7) }],
    [1, { y: -.08, z: -.06, pitch: -.24, s1: -.14, s2: -.14, cp: -.06, cy: -.20, np: -.05, jaw: .4, flare: .4, throat: .2, shake: 0, ...L(1, .46, 1.05, .38, -.7, -.4), ...R_(1, -.62, 1.30, .05, -1, -.6) }]]),
  // not there any more: under the blow and out to the side
  slip: Clip.of(S, [
    [0, ZERO], [.10, { y: -.20, live: -.6, roll: -.05 }], [.30, { y: -.20, roll: .30, s1: .06, cr: .22, cy: -.15, np: -.1, hr: -.25, jaw: .4, flare: 1.1, eyes: -.5, ...L(1, .50, .48, .42, -.3, -.4), ...R_(1, -.34, .24, .50, 0, 0), ...H(.7, .02, .07, .02) }],
    [.60, { y: -.28, roll: .12, cr: .08, flare: .7, eyes: -.2, ...L(1, .38, .22, .50), ...H(.3, .02, .02, 0) }], [.78, { y: -.30, roll: -.05, hr: 0, flare: 0, eyes: .4, ...L(0, .33, .175, .46), ...R_(0, -.33, .175, .46), ...H(0) }], [1, ZERO]]),
  // takes the blow on its forearm and throws it aside
  parry: Clip.of(S, [
    [0, ZERO], [.15, { y: .0, z: -.04, pitch: -.26, s1: -.18, s2: -.18, cp: -.10, cy: .40, cr: -.10, np: -.06, hp: .12, hy: -.2, live: -.8, eyes: .5, flare: .5, ...R_(1, .06, 1.36, .62, -1.7, .5), ...L(1, .52, .80, .25, -.5, -.4) }],
    [.40, { z: -.06, cy: .44, ...R_(1, .06, 1.38, .60, -1.7, .5) }], [.60, { y: -.02, z: .06, pitch: -.18, cy: -.42, cr: .14, hy: .2, jaw: .8, flare: .9, ...R_(1, -.82, 1.22, .40, -.9, -.6), ...L(1, .46, .84, .40, -.6, -.6) }], [.76, { cy: -.46, ...R_(1, -.86, 1.12, .24, -.8, -.6) }], [1, ZERO]]),
  // backward leap; the simulation carries the arc, eyes go dark in flight
  special: Clip.of(S, [
    [0, ZERO], [.60, { y: -.36, z: .10, pitch: -.02, s1: .08, s2: .12, cp: .10, np: -.12, hp: -.12, live: -.8, eyes: .4, jaw: .3 }],
    [1.0, { y: -.42, z: .16, s2: .16, flare: -.4, eyes: .2, ...L(0), ...R_(0), ...H(0) }],
    [1.18, { y: .02, z: -.10, pitch: -.34, s1: -.12, s2: -.10, np: .25, hp: .30, flare: 1.4, eyes: -.5, ...L(1, .34, .62, .72, -.5, -.5), ...R_(1, -.34, .62, .72, -.5, -.5), ...H(.6, .02, .08, .10) }],
    [1.55, { y: .05, pitch: -.20, s1: .12, s2: .16, cp: .16, flare: 1.5, eyes: -1, ...L(1, .30, .55, .55, .2, .3), ...R_(1, -.30, .55, .55, .2, .3), ...H(1, .03, .26, .26) }],
    [1.92, { y: -.05, z: -.06, pitch: .02, s1: .05, flare: .8, ...L(1, .36, .26, .52), ...R_(1, -.36, .26, .52), ...H(1, .05, .06, -.04) }],
    [2.10, { y: -.46, z: -.10, pitch: .04, s1: .08, s2: .10, cp: .06, np: -.10, hp: -.10, eyes: -.9, flare: .1, ...L(0, .34, .175, .44), ...R_(0, -.34, .175, .44), ...H(0) }],
    [2.55, { y: -.40, z: -.04, eyes: -.3, live: -.4 }], [3, ZERO]]),
  taunt: Clip.of(S, [
    [0, ZERO], [.20, { y: -.12, z: -.06, np: .25, hp: .25, hr: -.20, live: -.6, eyes: -.5 }],
    [.42, { y: .04, z: -.05, pitch: -.32, s1: -.24, s2: -.22, cp: -.18, np: -.15, hp: -.05, hr: .30, jaw: .8, flare: 1.3, throat: .7, eyes: 1.2, shake: .5, ...L(1, .82, 1.05, .30, -.7, -1), ...R_(1, -.82, 1.05, .30, -.7, -1) }],
    [.58, { hr: -.35, jaw: 1.1, shake: 1 }], [.74, { y: .04, z: -.05, pitch: -.32, s1: -.24, s2: -.22, cp: -.18, np: -.18, hr: .10, jaw: 1, flare: 1.2, throat: .8, eyes: 1.4, shake: .8, ...L(1, .86, 1.12, .26, -.8, -1), ...R_(1, -.86, 1.12, .26, -.8, -1) }], [1, ZERO]]),
  hit: Clip.of(S, [
    [0, { ...ZERO }], [.16, { y: -.06, z: -.16, pitch: -.12, yaw: .12, roll: .08, s2: -.12, cp: -.18, cy: .34, cr: .15, np: -.25, ny: .30, hp: -.20, hr: .45, jaw: .9, flare: .8, throat: .5, eyes: -.6, ...L(1, .46, .62, .50, -.4, -.7), ...R_(0) }],
    [.45, { y: -.16, z: -.10, cy: -.10, np: .15, hr: -.10, eyes: .6, ...L(0, .33, .20, .44) }], [1, ZERO]]),
  // snaps at the thing in front of its face, and misses; paws at it, and misses
  swat: Clip.of(S, [
    [0, ZERO], [.10, { y: -.05, z: -.08, pitch: -.08, cp: -.08, np: -.22, ny: .20, hp: .10, hr: .30, jaw: .3, eyes: -.9, flare: .6, throat: .3, live: -.6 }], [.20, { np: .06, ny: -.24, hr: -.25, hp: -.1, jaw: 1.1 }], [.26, { jaw: -.05 }], [.34, { np: -.26, ny: .22, hr: .30, hp: .12, jaw: 1, flare: .9 }], [.42, { ny: -.05, hr: 0, jaw: 0 }],
    [.55, { y: .02, z: -.06, pitch: -.26, s1: -.14, s2: -.16, cp: -.10, cy: .24, np: -.05, ny: -.1, jaw: .8, throat: .6, shake: .3, ...L(1, .48, 1.10, .46, -.9, -.9) }], [.70, { z: .10, pitch: -.14, cy: -.30, np: .05, ny: .28, hr: .15, jaw: 1.2, shake: 0, ...L(1, -.06, 1.16, .92, -.3, -.9) }], [.82, { pitch: -.04, cy: -.20, ...L(1, -.02, .55, .78, 0, -.5) }], [1, ZERO]]),
  // sags onto its elbows, head hanging sideways, throat glowing
  stagger: Clip.of(S, [
    [0, ZERO], [.08, { z: -.14, y: .02, pitch: -.30, s1: -.15, s2: -.20, cp: -.25, cy: .25, np: -.36, hp: -.12, hr: .5, jaw: 1.1, throat: 1.2, eyes: -.6, live: -1, ...L(1, .62, .95, .40, -.6, -.9), ...R_(1, -.50, .60, .48, -.4, -.8) }],
    [.20, { z: .06, y: -.44, pitch: .14, roll: .10, s1: .12, s2: .16, cp: .16, cy: .12, cr: .16, np: -.35, hp: -.42, hr: .55, hang: .8, jaw: .7, flare: .3, throat: 1.3, eyes: -.75, ...L(1, .46, .17, .56, .2, .4), ...R_(1, -.42, .16, .60, .2, .4) }],
    [.50, { y: -.47, roll: .07, cr: .10, hr: .45, np: -.30, throat: 1.3 }], [.78, { z: .06, y: -.45, pitch: .14, roll: .10, s1: .12, s2: .16, cp: .16, cy: .10, cr: .14, np: -.35, hp: -.40, hr: .52, hang: .8, jaw: .6, throat: 1.2, eyes: -.7, live: -.9, ...L(1, .46, .17, .56, .2, .4), ...R_(1, -.42, .16, .60, .2, .4) }],
    [.90, { y: -.20, roll: .02, np: .10, hp: .1, hr: -.25, hang: .1, throat: .3, eyes: .5, ...L(0, .33, .175, .44), ...R_(0, -.33, .175, .44) }], [1, ZERO]]),
  // by the neck: dragged along on its belly, long arms snatching at the floor
  dragged: Clip.of(S, [
    [0, ZERO], [.06, { y: -.16, z: .06, pitch: .10, s2: .06, cp: .10, np: .25, hp: -.35, hr: .3, jaw: 1.2, flare: 1, throat: 1, eyes: .8, shake: .6, live: -1, ...L(1, .60, .70, .55, -.6, -.8), ...R_(1, -.56, .30, .30, -.2, -.6), ...H(1, .04, .04, -.14) }],
    [.18, { y: -.36, pitch: .04, roll: .14, cr: .12, np: .30, hp: -.45, hr: -.3, ...L(1, .50, .12, .66, 0, .6), ...R_(1, -.66, .60, .34, -.7, -.8), ...H(1, .08, .02, -.30) }],
    [.34, { roll: -.16, cr: -.12, hr: .35, jaw: .8, ...L(1, .66, .56, .30, -.7, -.8), ...R_(1, -.48, .12, .68, 0, .6), ...H(1, .04, .06, -.22) }], [.50, { roll: .14, cr: .10, hr: -.35, jaw: 1.1, ...L(1, .52, .12, .60, 0, .6), ...R_(1, -.64, .46, .20, -.5, -.6), ...H(1, .09, .02, -.32) }],
    [.68, { roll: -.12, hr: .5, hang: .5, jaw: .6, throat: 1.4, shake: .2, eyes: -.3, ...L(1, .56, .20, .16, .1, .2), ...R_(1, -.52, .12, .34, .1, .3), ...H(1, .06, .02, -.32) }], [1, { y: -.40, pitch: .02, roll: .08, hr: -.5, hang: .8, jaw: .6, throat: 1, eyes: -.7, shake: 0, ...L(1, .54, .14, .06, .2, .4), ...R_(1, -.56, .14, .02, .2, .4), ...H(1, .08, .02, -.34) }]]),
  // rears as if to strike, then the frame gives way and folds onto its side
  death: Clip.of(S, [
    [0, ZERO], [.14, { y: .05, z: -.10, pitch: -.42, s1: -.30, s2: -.30, cp: -.30, cy: .30, np: -.40, hp: -.14, hr: .35, jaw: 1.3, flare: 1.2, throat: 1.8, eyes: 1.5, live: -1, ...L(1, .60, 1.55, .30, -1.2, -1), ...R_(1, -.72, 1.10, .20, -.8, -1) }],
    [.30, { y: -.22, z: .0, pitch: -.18, roll: -.18, s1: -.05, s2: -.05, cp: .05, cy: -.10, cr: -.20, np: -.10, hp: .10, hr: -.30, hang: .6, eyes: -.2, throat: 1, ...L(1, .30, .85, .75, .2, .2), ...R_(1, -.55, .20, .55, .2, .3) }],
    [.46, { y: -.60, z: .06, pitch: .06, roll: -.75, s1: .10, s2: .08, cp: .12, cr: -.25, np: .20, hp: .30, hang: 1, jaw: .8, flare: .5, ...L(1, .10, .55, .90, .4, .3), ...R_(1, -.66, .12, .62, .1, .3), ...H(.5, -.10, .05, .10) }],
    [.58, { y: -.69, roll: -1.22, z: .10, np: .30, hr: -.65, eyes: -.75, throat: .3, ...L(1, .52, .16, 1.22, .3, .4), ...R_(1, -.80, .06, .52, .0, .4), ...H(1, -.02, .06, .16) }], [.64, { y: -.665, roll: -1.17 }],
    [.74, { y: -.70, roll: -1.25, hr: -.70 }], [1, { x: 0, y: -.705, z: .10, pitch: .06, roll: -1.26, s1: .16, s2: .14, cp: .18, cr: -.20, np: .42, hp: .40, hr: -.72, hang: 1, jaw: .55, flare: 0, throat: -1, eyes: -1, live: -1, ...L(1, .66, .10, 1.36, .1, .5), ...R_(1, -.84, .06, .40, .0, .6), ...H(1, .0, .08, .24) }]]),
  // long hands first, then the mask, then everything else
  emerge: Clip.of(S, [
    [0, { ...ZERO, y: -1.55, z: -.35, pitch: -.95, s1: -.1, s2: -.05, np: .4, hp: .5, eyes: -1, live: -1, flare: -.3, ...L(1, .30, -.25, .10, -.6, -.4), ...R_(1, -.30, -.40, .10, -.6, -.4), ...H(1, 0, .2, .1) }],
    [.14, { y: -1.45, ...L(1, .34, .42, .30, -.9, -.9), ...R_(1, -.30, -.20, .15, -.6, -.5) }], [.22, { ...L(1, .38, .17, .52, 0, .5), ...R_(1, -.36, .40, .34, -.9, -.9) }], [.32, { y: -1.25, np: .1, hp: .1, eyes: -1, ...R_(1, -.36, .17, .56, 0, .5) }],
    [.46, { y: -.95, pitch: -.80, np: -.25, hp: -.10, hr: .35, eyes: .2 }], [.54, { y: -.92, hr: -.25, eyes: .6 }],
    [.72, { y: -.40, z: -.20, pitch: -.40, s1: .0, s2: .05, np: -.10, hr: .15, jaw: .7, flare: .5, ...L(1, .36, .17, .52, 0, .4), ...R_(1, -.36, .17, .56, 0, .4), ...H(1, .06, .16, .12) }],
    [.84, { y: -.34, z: -.06, pitch: -.06, np: .1, hr: 0, jaw: .3, ...L(0, .33, .175, .46), ...R_(0, -.33, .175, .46), ...H(0) }], [1, ZERO]]),
};

export function createStalkerAnimator(root: Object3D): Animator {
  const rig = new Rig(root), mats = ownMaterials(root), m = new Motion(S.count), V = new Float32Array(3), Q = new Float32Array(4), SL = new Float32Array(2), i = (n: string): number => rig.i(n);
  const hips = i('hips'), quills = [1, 2, 3, 4].map((n) => i(`mane${n}`)), s1 = i('spine1'), s2 = i('spine2'), chest = i('chest'), n1 = i('neck1'), n2 = i('neck2'), head = i('head'), jaw = i('jaw');
  const arms = ['l', 'r'].map((s) => { const h = i('hand_' + s) * 3; return { side: s === 'l' ? 1 : -1, clav: i('clav_' + s), hand: i('hand_' + s), f1: i('fing1_' + s), f2: i('fing2_' + s), limb: new Limb(rig, i('uarm_' + s), i('farm_' + s), rig.rest[h], rig.rest[h + 1], rig.rest[h + 2]) }; });
  const legs = ['l', 'r'].map((s) => { const h = i('foot_' + s) * 3; return { side: s === 'l' ? 1 : -1, foot: i('foot_' + s), toe: i('toe_' + s), limb: new Limb(rig, i('thigh_' + s), i('shin_' + s), rig.rest[h], rig.rest[h + 1], rig.rest[h + 2]) }; });
  const strip = (k: string, a: number[], b: number[], c: number[], f: number): { b1: number; t: Trail[] } => ({ b1: i(`mant_${k}1`), t: [new Trail(rig, i(`mant_${k}1`), a[0], a[1], a[2], f * 1.25, .42, .015, .7), new Trail(rig, i(`mant_${k}2`), b[0], b[1], b[2], f, .34, .05, .8), new Trail(rig, i(`mant_${k}3`), c[0], c[1], c[2], f * .85, .28, .09, 1)] });
  const mantle = [strip('c', [0, -.04, -.26], [0, -.11, -.26], [0, -.22, -.36], 2.4), strip('l', [.13, -.15, -.08], [.08, -.22, -.08], [.06, -.24, -.06], 2.2), strip('r', [-.13, -.15, -.08], [-.08, -.22, -.08], [-.06, -.24, -.06], 2.2)];
  const feet = new Feet(HOME, [.25, .75, 0, .5]), gait: Gait = { duty: .68, stride: .8, lift: .1, settle: .32, slack: .16 }, seed = Math.random() * 50, side = { dir: 1 };
  let time = seed, low = 0, lookY = 0, lookP = 0, eyes = 1, lean = 0, lastSpeed = 0, turn = 0, sP = 0, sR = 0, was = '', wasPh = 0, rock = 0, met = false, raised = 0; m.round = [S.spin];
  /** The same thing from the other side. */
  const mirror = (T: Float32Array): void => { for (const c of [S.x, S.yaw, S.roll, S.cy, S.cr, S.ny, S.hy, S.hr, S.spin]) T[c] *= -1; const a = S.lw, b = S.rw; for (let j = 0; j < 6; j++) { const t = T[a + j]; T[a + j] = T[b + j]; T[b + j] = t; } T[S.lx] *= -1; T[S.rx] *= -1; };

  return {
    root,
    update(rawDt: number, v: ActorView): void {
      const dt = clamp(rawDt, 0, .1), k = root.scale.x || 1; time += dt; const dead = v.mode === 'dead', act = dead ? 'death' : v.action, raw = dead && v.action !== 'death' ? 1 : v.phase, T = m.target;
      const ph = act !== 'special' ? raw : raw < .2 ? raw * 5 : raw < .7 ? 1 + (raw - .2) * 2 : 2 + (raw - .7) / .3; if (!met) { met = true; individual(mats, 'stalker_body', v); }   // the leap is timed as a dodge: gather, fly, land
      if (act === 'hit' && (was !== act || ph < wasPh - .5)) side.dir = Math.random() < .5 ? -1 : 1; was = act; wasPh = ph;
      m.begin(); ST[act]?.add(T, ph);
      if (act === 'hit' ? side.dir < 0 : act === 'slip' ? (v.extra.way ?? 1) > 0 : v.extra.flip && /^(attack1|attack4|attack5|parry|feint)$/.test(act)) mirror(T);
      m.resolve(dt, act, ph, act === 'hit' ? 22 : act === 'slip' ? 26 : act === 'parry' ? 19 : act ? 13 : 9, act === 'emerge'); const c = m.v, spin = c[S.spin], jolt = v.extra.jolt ?? 0; v.yaw += spin; root.rotation.y = spin; const live = clamp(1 + c[S.live]);
      const sp = v.speed, run = smooth(2.0, 5.2, sp), walk = smooth(.05, .5, sp) * (1 - run); low += ((v.crouch && !dead ? 1 : 0) * (1 - run * .7) - low) * ease(dt, .28); const flat = low * clamp(1 - Math.abs(c[S.flare]) * .8);
      // ---- gait: lateral stalk blending into a bounding gallop
      gait.stride = lerp(clamp(.55 + sp * .22, .5, 1.1) * (1 - .25 * low), 1.5 + sp * .22, run); gait.duty = lerp(.70, .40, run); gait.lift = lerp(.11 - .03 * low, .20, run) * (1 - .75 * clamp(-c[S.y] * 2.2)); const ph4 = feet.phase as number[]; ph4[0] = lerp(.25, .48, run); ph4[1] = lerp(.75, .62, run); ph4[2] = 0; ph4[3] = lerp(.5, .13, run);
      feet.frame(v, k); feet.update(dt, v, gait, v.mode === 'air');
      const acc = dt > 0 ? clamp((sp - lastSpeed) / dt, -20, 20) : 0; lastSpeed = sp; lean += (clamp(acc * .010, -.16, .16) - lean) * ease(dt, .12); turn += (clamp(v.turnRate, -3, 3) - turn) * ease(dt, .12); slope(SL, v); sP += (SL[0] * .6 - sP) * ease(dt, .2); sR += (SL[1] * .4 - sR) * ease(dt, .2);
      const cyc = feet.cycle * 6.2832, bound = Math.sin(cyc), bound2 = Math.cos(cyc), br = Math.sin(time * 1.5), tremble = c[S.shake] * Math.sin(time * 41) * .012, calm = live * (1 - run); rock += (((feet.up[0] - feet.up[1]) * .5 + (feet.up[2] - feet.up[3])) * .5 - rock) * ease(dt, .09);
      const drop = -.60 * flat - .10 * run - .03 * walk;
      rig.reset();
      rig.move(hips, c[S.x] + tremble - rock * .035 * walk, c[S.y] + drop * live + (br * .008 + Math.sin(cyc * 2) * .018 * walk) * live + bound2 * .075 * run, c[S.z] + .05 * flat - jolt * .09);
      rig.rot(hips, c[S.pitch] + (sP - .02 * flat + .10 * run + bound * .20 * run + lean) * live, c[S.yaw] + rock * .06 * walk + turn * .04, c[S.roll] + (sR - rock * .07 * walk - turn * .06 * run));
      const flex = -bound * .26 * run + .06 * run; rig.rot(s1, c[S.s1] + (flex * .6 + .05 * flat) * live, turn * .05, rock * .04 * walk); rig.rot(s2, c[S.s2] + (flex * .5 + .04 * flat) * live, turn * .06 - rock * .05 * walk, 0);
      rig.rot(chest, c[S.cp] + (br * .012 - bound * .12 * run + .04 * flat - .03) * live, c[S.cy] + turn * .06 - rock * .10 * walk, c[S.cr] + rock * .12 * walk);
      // ---- the mask stays level and on target while the body moves underneath it
      let ly = 0, lp = 0; if (v.look) { const dx = v.look.x - v.x, dz = v.look.z - v.z, cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), lx = dx * cy - dz * sy, lz = dx * sy + dz * cy; ly = clamp(Math.atan2(lx, Math.max(lz, .1)), -.9, .9); lp = clamp(-Math.atan2(v.look.y - v.y - lerp(1.1, .65, flat), Math.hypot(lx, lz) + .4), -.5, .6); }
      else { ly = twitch(time * .5, 3) * .45 * (1 - v.alert * .7) * calm; } lookY += (ly * live - lookY) * ease(dt, .10); lookP += (lp * live - lookP) * ease(dt, .14);
      const tilt = twitch(time * .45, 6) * .22 * calm * (.4 + .6 * v.alert); rig.rot(n1, c[S.np] * .6 + (.10 * walk - .10 * flat - .16 * run - .06) * live, c[S.ny] * .5 + lookY * .3, 0); rig.rot(n2, c[S.np] * .4 + (-.10 * flat - .10 * run) * live, c[S.ny] * .5 + lookY * .25, 0); rig.rot(head, c[S.hp], 0, 0);
      raised += (clamp((v.alert > .8 ? .35 : .05) + c[S.flare] * .55 + Math.max(0, .5 - v.hurt) + c[S.shake] * .3, 0, 1.25) - raised) * ease(dt, .09); for (let q = 0; q < 4; q++) rig.rot(quills[q], .12 - raised * (.62 + .10 * q) + Math.sin(time * 31 + q * 2) * .05 * c[S.shake], 0, 0);   // the quills stand up when it is angry
      rig.fkAll();
      const free = clamp(c[S.hang]); qeuler(Q, 0, c[S.hp] + lookP + .12 * run * live + (.10 + .02 * br) * live + tremble * 3, lookY + c[S.hy] + c[S.ny] * .5 + c[S.yaw] + c[S.cy] * .35, c[S.hr] + tilt + tremble * 4); rig.setModel(head, Q, 0, (1 - free) * .92 * (1 - .55 * clamp(-c[S.np] * 1.6))); if (free > .01) { rig.add(head, 0, 0, c[S.hr] * free); rig.fk(head); }
      rig.rot(jaw, Math.max(0, c[S.jaw]) * .52 + Math.max(0, twitch(time * 2.2, 9)) * .07 * live + c[S.shake] * Math.abs(Math.sin(time * 33)) * .10, 0, 0);
      // ---- limbs
      const hb = hips * 3, fallen = smooth(.6, 1.2, Math.abs(c[S.roll]));   // lying down, elbows point up instead of into the floor
      for (let a = 0; a < 2; a++) {
        const A = arms[a], o = a ? S.rw : S.lw, w = clamp(c[o]), f = a * 3, up = feet.up[a], st = feet.step[a]; const lift = up * (.35 + .5 * run); let x = feet.pos[f], y = feet.pos[f + 1], z = feet.pos[f + 2], pitch = up > 0 ? lift * lerp(1.3, -.4, smooth(.25, .85, st)) : 0;
        qeuler(Q, 0, pitch, 0, 0); qrot(V, 0, Q, 0, A.side * -.007, .175, -.12); x += V[0]; y += V[1]; z += V[2];
        if (w > .001) { x = lerp(x, c[o + 1], w); y = lerp(y, c[o + 2] + tremble, w); z = lerp(z, c[o + 3], w); pitch = lerp(pitch, c[o + 4], w); if (w > .6) feet.anchor(a, x + A.side * .007, z + .12); }
        const reach = clamp((y - .6) * .8, 0, 1) * w; rig.rot(A.clav, -reach * .25, 0, A.side * reach * .35); rig.fk(A.clav); rig.fk(A.limb.a); A.limb.solve(x, y, z, A.side * (.8 * flat + 1.6 * reach), .7 * flat - .7 * reach + 3 * fallen, -.6 * reach, 1, 1);
        qeuler(Q, 0, pitch, A.side * .12 * flat, 0); rig.setModel(A.hand, Q, 0); const cl = c[o + 5] * w, fl = up * .5; rig.fk(A.hand); rig.rot(A.f1, cl * .55 + fl * .7, 0, 0); rig.fk(A.f1); rig.rot(A.f2, cl * .70 + fl * .5, 0, 0); rig.fk(A.f2);
      }
      const kw = clamp(c[S.kw]);
      for (let l = 0; l < 2; l++) {
        const G = legs[l], f = (l + 2) * 3, up = feet.up[l + 2], st = feet.step[l + 2]; let x = feet.pos[f], y = feet.pos[f + 1], z = feet.pos[f + 2], pitch = up * lerp(.7 + .4 * run, -.25, smooth(.25, .8, st)) - .10 * flat;
        const back = z - rig.mp[hb + 2]; pitch += clamp(-back - .10, 0, .6) * .9 * (.3 + .7 * run);   // heel peels up as the leg trails
        if (kw > .001) { qrot(V, 0, rig.mq, hips * 4, HOME[l + 2][0] + c[S.kx] * G.side - rig.rest[hb], c[S.ky] - rig.rest[hb + 1], HOME[l + 2][2] + c[S.kz] - rig.rest[hb + 2]); x = lerp(x, V[0] + rig.mp[hb], kw); y = lerp(y, Math.max(V[1] + rig.mp[hb + 1], Math.min(.02, (rig.mp[hb + 1] - .35) * 2.5)), kw); z = lerp(z, V[2] + rig.mp[hb + 2], kw); y += kw * (1 - kw) * .3; pitch = lerp(pitch, .35, kw); if (kw > .6) feet.anchor(l + 2, x, z); }
        qeuler(Q, 0, pitch, 0, 0); qrot(V, 0, Q, 0, -.011 * G.side, .28 - .02, -.15); rig.fk(G.limb.a); const sink = clamp((.92 - rig.mp[G.limb.a * 3 + 1]) / .35); G.limb.solve(x + V[0], y + V[1] + .02, z + V[2], G.side * .9 * sink, 1.5 * sink, .8 * sink, 1, 1 - .5 * sink);   // folded legs keep the knee up and out
        rig.setModel(G.foot, Q, 0); rig.fk(G.foot); qeuler(Q, 0, up > 0 ? pitch * .4 + .25 * up : 0, 0, 0); rig.setModel(G.toe, Q, 0, .9);
      }
      // ---- mantle
      const wind = run * .06, fl = c[S.flare], ground = Math.max(.04, .16 - .1 * flat);
      for (let q = 0; q < 3; q++) {
        const M = mantle[q], sd = q === 0 ? 0 : q === 1 ? 1 : -1, flut = Math.sin(time * 9 + q * 2) * wind + wobble(time, q) * .03; rig.rot(M.b1, q === 0 ? -fl * .55 - .10 * run + .10 * flat + flut : -fl * .15, 0, sd * (fl * .75 + .18 * flat + flut)); rig.add(M.t.length ? M.b1 : 0, 0, 0, 0);
        for (let j = 0; j < 3; j++) M.t[j].update(dt, v, k, 0, 0, 0, ground);
      }
      rig.apply();
      // ---- light
      const want = clamp((v.extra.eyes ?? 1) * (dead ? 1 : 1), 0, 1); eyes += (want - eyes) * ease(dt, .10); const blink = twitch(time * .9, 12) > .82 ? .25 : 1; glow(mats.get('stalker_eye'), Math.max(0, eyes * (1 + c[S.eyes]) * (dead || act === 'death' ? 1 : lerp(1, blink, live))) * (.92 + .08 * Math.sin(time * 7)));
      glow(mats.get('stalker_body'), Math.max(0, .22 + c[S.throat] * (1.1 + .25 * Math.sin(time * 6)) + (v.extra.throat ?? 0))); v.yaw -= spin;
    },
  };
}
