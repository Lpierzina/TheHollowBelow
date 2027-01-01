import { Box3, Vector3, type Mesh, type Object3D } from 'three';
import { channels, clamp, Clip, ease, Feet, glow, individual, lerp, Limb, Motion, ownMaterials, qeuler, qrot, Rig, slope, smooth, Trail, twitch, wobble, type Gait } from './skitterer';
import type { ActorView, Animator } from './types';

/*
 * Crystal-backed Crawler. Four heavy legs in a rolling walk; the weight of the shell leads every motion.
 * extra.armor 1..0 sheds the plates: shell_c below 2/3, shell_b below 1/3, shell_a at 0 (they tumble off and fade).
 * extra.glow multiplies the amber underside light.
 */
const S = channels('x', 'y', 'z', 'pitch', 'yaw', 'roll', 'cp', 'cy', 'cr', 'np', 'ny', 'hp', 'hy', 'hr', 'jaw', 'tp', 'live', 'glow', 'cry', 'flare', 'burst', 'shake', 'limp', 'spin', 'shy',
  'w0', 'w1', 'w2', 'w3', 'x0', 'x1', 'x2', 'x3', 'y0', 'y1', 'y2', 'y3', 'z0', 'z1', 'z2', 'z3');
type P = Partial<Record<Exclude<keyof typeof S, 'count'>, number>>;
const HOME = [[.590, 0, .460], [-.590, 0, .460], [.550, 0, -.545], [-.550, 0, -.545]], ANKLE = [.130, .130, .115, .115];
/** Foot offsets from the stance, carried with the body: front pair, hind pair, or everything lifted at once. */
const F = (w: number, x = 0, y = 0, z = 0): P => ({ w0: w, w1: w, x0: x, x1: x, y0: y, y1: y, z0: z, z1: z });
const B = (w: number, x = 0, y = 0, z = 0): P => ({ w2: w, w3: w, x2: x, x3: x, y2: y, y3: y, z2: z, z3: z });
const Z: P = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, cp: 0, cy: 0, cr: 0, np: 0, ny: 0, hp: 0, hy: 0, hr: 0, jaw: 0, tp: 0, live: 0, glow: 0, cry: 0, flare: 0, burst: 0, shake: 0, limp: 0, spin: 0, shy: 0, ...F(0), ...B(0) };

const CR: Record<string, Clip> = {
  // tucks the ram behind the front plate, paws once, then everything goes forward
  attack1: Clip.of(S, [
    [0, Z], [.30, { z: -.12, y: -.05, pitch: .05, cp: .05, np: .08, hp: .14, live: -.6, tp: -.2, w0: 1, x0: 0, y0: .10, z0: .06 }],
    [.48, { z: -.17, w0: 1, y0: .02, z0: -.16, x0: 0 }], [.60, { w0: 0, y0: 0, z0: 0 }],
    [.86, { z: -.24, y: -.10, pitch: .09, cp: .06, np: .08, hp: .16, tp: -.35, cry: .5, shake: .5, live: -1 }], [1.0, { z: -.25, y: -.11, shake: .9 }],
    [1.14, { z: .12, y: -.03, pitch: .05, cp: .02, np: .0, hp: .16, jaw: 0, tp: .25, shake: .2, cry: .9 }], [1.70, { z: .15, y: -.04, pitch: .06, np: .0, hp: .16, shake: .3 }],
    [1.92, { z: .20, y: -.02, pitch: -.06, cp: -.10, np: -.16, hp: -.30, jaw: .4, tp: .1 }], [2.18, { z: .05, y: -.10, pitch: .08, np: .14, hp: .16, hr: .18, jaw: .3, cry: .2, shake: 0 }], [2.38, { hr: -.16 }], [2.56, { hr: .08, live: -.4 }], [3, Z]]),
  // heaves the whole front half up, belly light showing, and lets it fall
  attack2: Clip.of(S, [
    [0, Z], [.22, { y: -.10, z: .03, pitch: .08, cp: .05, np: .10, live: -.8, ...F(0) }],
    [.62, { y: .15, z: -.10, pitch: -.44, cp: -.16, np: -.18, hp: .20, jaw: .4, tp: .5, glow: .9, cry: .4, ...F(1, .0, .02, .02) }], [.92, { y: .19, z: -.13, pitch: -.53, cp: -.20, np: -.20, hp: .10, jaw: .8, tp: .6, glow: 1.2, cry: .8, shake: .4, ...F(1, .04, .06, .05) }],
    [1.0, { y: .19, pitch: -.54, shake: .6, ...F(1, .04, .07, .06) }], [1.14, { y: -.02, z: .02, pitch: -.02, cp: .02, np: .10, shake: 0, ...F(1, .06, -.02, .05) }], [1.18, { ...F(0) }],
    [1.26, { y: -.17, z: .06, pitch: .12, cp: .05, np: -.02, hp: .0, jaw: .1, tp: -.3, flare: .5, cry: 1.6 }], [1.48, { y: -.05, pitch: -.02, flare: -.05 }], [1.72, { y: -.11, pitch: .05, np: .02, hp: .04, flare: 0, cry: .4, glow: .2 }], [2.3, { y: -.06, live: -.4 }], [3, Z]]),
  // hunkers, plates lifting and ringing, then throws a ring of shards
  special: Clip.of(S, [
    [0, Z], [.35, { y: -.13, np: .08, hp: .12, tp: -.3, live: -.8, cry: .8, flare: .15, shake: .3 }], [.85, { y: -.19, cp: .04, np: .06, hp: .14, tp: -.4, cry: 2.2, flare: .45, shake: .9, live: -1 }], [1.0, { y: -.20, cry: 3, flare: .5, burst: 0, shake: 1 }],
    [1.10, { y: .07, cp: -.06, np: -.12, hp: -.15, jaw: .7, tp: .4, cry: 4, flare: 1.25, burst: 1, shake: 0 }], [1.30, { y: .02, flare: 1.0, cry: 1.6, burst: 1 }], [1.70, { y: -.06, np: .06, hp: .06, jaw: .3, flare: .35, cry: .1, burst: 1 }],
    [2.1, { y: -.10, cp: .02, np: .12, hp: .12, tp: -.1, flare: .05, cry: -.5, burst: .9, glow: .4 }], [2.6, { y: -.04, burst: .4, cry: -.2, live: -.3 }], [3, Z]]),
  // plants itself, leans away, and brings the whole shell round
  attack3: Clip.of(S, [
    [0, Z], [.45, { y: -.09, cy: .22, hy: .25, np: .06, roll: .04, tp: -.2, spin: -.26, live: -.7, cry: .6, shake: .2 }], [1.0, { y: -.13, cy: .30, hy: .34, roll: .08, tp: -.35, spin: -.42, live: -.9, cry: 1.2, shake: .7, ...F(0), ...B(0) }],
    [1.20, { y: .02, cy: .05, hy: .15, np: -.08, hp: -.1, jaw: .6, roll: -.10, tp: .4, spin: .55, shake: .2, flare: .3, ...F(1, .06, .05, .0), ...B(1, .06, .05, .0) }], [2.0, { y: .03, cy: -.18, hy: -.20, roll: -.16, spin: 4.6, flare: .45, cry: 1.6, ...F(1, .08, .04, .0), ...B(1, .08, .04, .0) }],
    [2.42, { y: -.15, cy: -.10, hy: 0, np: .08, hp: .06, jaw: .2, roll: .10, tp: -.1, spin: 6.283, flare: .1, cry: .2, shake: .4, ...F(0), ...B(0) }], [2.62, { y: -.07, roll: -.04, cy: 0, shake: 0, live: -.4 }], [3, { ...Z, spin: 6.283 }]]),
  // ploughs its horn into the floor and tears it open in front of it
  attack4: Clip.of(S, [
    [0, Z], [.30, { y: -.07, z: -.08, np: .10, hp: .10, live: -.7, cry: .5 }], [.75, { y: .07, z: -.20, pitch: -.26, cp: -.14, np: -.24, hp: -.14, jaw: .6, tp: .3, cry: 1.6, glow: .6, shake: .4, live: -.9, ...F(1, .03, .10, .0) }], [1.0, { y: .09, z: -.23, pitch: -.30, np: -.28, cry: 2.4, shake: .9, ...F(1, .04, .13, .0) }],
    [1.16, { y: -.20, z: .20, pitch: .20, cp: .10, np: .22, hp: .34, jaw: .1, tp: -.4, cry: 3.4, flare: .8, shake: .3, ...F(0) }], [1.45, { y: -.18, z: .26, pitch: .17, np: .20, hp: .30, flare: .4, cry: 2, shake: .8 }], [1.90, { y: -.16, z: .24, pitch: .15, np: .18, hp: .28, flare: .2, cry: 1, shake: .4 }],
    [2.25, { y: -.02, z: .10, pitch: -.08, cp: -.06, np: -.16, hp: -.16, hr: .18, jaw: .4, flare: 0, cry: .2, shake: 0 }], [2.45, { hr: -.16 }], [2.62, { hr: 0, live: -.4 }], [3, Z]]),
  // no run-up at all: the horn goes under them and up
  attack5: Clip.of(S, [
    [0, Z], [.55, { y: -.09, z: -.10, pitch: .07, cp: .05, np: .14, hp: .26, jaw: 0, tp: -.2, live: -.8, cry: .5 }], [1.0, { y: -.11, z: -.14, pitch: .09, np: .16, hp: .30, cry: .9, shake: .3 }],
    [1.35, { y: .0, z: .18, pitch: -.02, cp: -.04, np: .0, hp: .05, shake: 0 }], [1.75, { y: .08, z: .20, pitch: -.24, cp: -.12, np: -.34, hp: -.40, hr: .14, jaw: .7, tp: .4, cry: 1.5, flare: .3, ...F(.5, 0, .06, .04) }], [2.15, { y: -.04, z: .10, pitch: -.04, np: -.06, hp: -.05, hr: 0, jaw: .2, flare: 0, cry: .3, ...F(0) }], [2.5, { y: -.05, pitch: .03, live: -.3 }], [3, Z]]),
  // meets it with the horn
  brace: Clip.of(S, [
    [0, Z], [.12, { y: -.10, z: -.06, pitch: .05, np: .10, hp: .20, live: -.9, cry: 1, shake: .2 }], [.45, { y: -.10, z: -.05, np: .10, hp: .20, cry: 1.6 }], [.62, { y: .02, z: .12, pitch: -.10, cp: -.06, np: -.16, hp: -.18, hr: .16, jaw: .5, cry: 2.6, flare: .35, shake: 0 }], [.80, { y: -.03, z: .04, hr: 0, cry: .5, flare: 0 }], [1, Z]]),
  // everything soft goes in under the shell
  tuck: Clip.of(S, [
    [0, Z], [.05, { y: .03 }], [.12, { y: -.27, z: -.03, pitch: .02, cp: .02, np: .06, hp: .16, jaw: 0, tp: -1.1, live: -1, cry: .7, shake: .3, shy: 1, ...F(1, .04, .0, -.24), ...B(1, .03, .0, .24) }], [.20, { y: -.255, shake: 0, cry: .3 }],
    [.70, { y: -.26, cry: .5 }], [.84, { y: -.26, cry: 1.6, shake: .7, tp: -1, live: -1, np: .06, hp: .16, z: -.03, shy: 1, ...F(1, .04, .0, -.24), ...B(1, .03, .0, .24) }], [.93, { y: .02, np: -.08, hp: -.1, jaw: .5, flare: .4, tp: .2, shake: .3, ...F(0), ...B(0) }], [1, Z]]),
  taunt: Clip.of(S, [
    [0, Z], [.22, { y: -.07, z: -.06, np: .16, hp: .2, live: -.7 }], [.44, { y: .06, z: -.04, pitch: -.16, cp: -.10, np: -.26, hp: -.22, jaw: 1, tp: .5, cry: 1.6, flare: .35, shake: .5, glow: .5 }], [.58, { hr: .16, jaw: 1.1, shake: .7 }], [.74, { y: .05, pitch: -.15, np: -.26, hr: -.14, jaw: .9, cry: 1.4, flare: .3 }], [.88, { y: -.08, pitch: .05, np: .08, hp: .1, hr: 0, jaw: 0, flare: 0, shake: 0 }], [1, Z]]),
  hit: Clip.of(S, [[0, Z], [.14, { y: -.05, z: -.10, pitch: -.05, roll: .09, yaw: .08, np: -.10, hp: -.18, hr: .22, jaw: .7, flare: .4, cry: .8, glow: .9, tp: .3 }], [.42, { y: -.07, z: -.04, roll: -.03, np: .10, hp: .12, hr: -.06, jaw: .1, flare: 0, glow: .4 }], [1, Z]]),
  // draws its head in at every peck, and then heaves itself up and snaps
  swat: Clip.of(S, [
    [0, Z], [.10, { y: -.06, z: -.05, np: .10, hp: .22, hr: .20, ny: .10, jaw: -.1, shy: .6, live: -.6, glow: .6, cry: .5 }], [.20, { hr: -.16, ny: -.12, hp: .05, jaw: .6 }], [.30, { hr: .20, ny: .12, hp: .22, jaw: 0 }], [.42, { hr: -.1, ny: -.05, hp: .1, jaw: .3 }],
    [.56, { y: -.08, z: -.08, pitch: .04, np: .12, hp: .1, shy: .4, hr: 0, ny: 0 }], [.70, { y: .07, z: .10, pitch: -.24, cp: -.10, np: -.36, hp: -.22, jaw: 1.2, shy: 0, flare: .4, cry: 1.2, glow: 1, ...F(1, -.02, .20, .06) }], [.78, { jaw: -.1 }], [.90, { y: -.08, pitch: .04, np: 0, hp: 0, jaw: 0, flare: 0, ...F(0) }], [1, Z]]),
  // rolled over the edge of its own shell; legs row the air until it finds the ground again
  stagger: Clip.of(S, [
    [0, Z], [.06, { y: .10, roll: -.55, pitch: -.12, w0: 1, w2: 1, y0: .06, y2: .06, live: -.8, jaw: .8, glow: .8 }], [.13, { y: .30, x: .10, roll: -1.55, ...F(1, -.02, .02, 0), ...B(1, -.02, .02, 0), glow: 1.6 }],
    [.20, { x: .16, y: .15, roll: -2.80, pitch: .03, np: -.25, hp: -.35, hr: .2, jaw: .6, tp: .4, live: -1, glow: 2.4, limp: 1, cry: -.3, ...F(1, -.12, .10, .02), ...B(1, -.12, .10, -.02) }], [.25, { roll: -2.50 }], [.30, { roll: -2.70 }], [.38, { roll: -2.56 }], [.50, { roll: -2.74, hr: .15 }], [.62, { roll: -2.54 }],
    [.74, { x: .16, y: .15, roll: -2.70, pitch: .03, np: -.25, hp: -.35, hr: -.1, jaw: .5, tp: .4, glow: 2.2, limp: 1, live: -1, ...F(1, -.12, .10, .02), ...B(1, -.12, .10, -.02) }], [.80, { roll: -2.95, limp: .4 }], [.89, { x: .10, y: .30, roll: -1.25, limp: 0, ...F(1, .02, .02, 0), ...B(1, .02, .02, 0), glow: 1 }],
    [.95, { x: 0, y: -.12, roll: .08, pitch: .03, np: .1, hp: .1, flare: .3, ...F(0), ...B(0) }], [1, Z]]),
  death: Clip.of(S, [
    [0, Z], [.10, { y: .07, z: -.05, pitch: -.24, cp: -.12, np: -.30, hp: -.35, jaw: 1.2, tp: .5, glow: 2, cry: 2.5, flare: .5, shake: 1, live: -1 }], [.24, { y: -.02, roll: .14, pitch: .02, np: .05, hp: .1, hr: .3, jaw: .6, cry: 1, flare: .15 }],
    [.36, { y: -.10, roll: -.10, cp: .08, shake: .5, w0: .6, x0: .10, z0: .06, y0: 0 }], [.48, { y: -.25, z: .05, roll: .05, pitch: .03, np: .06, hp: .06, jaw: .2, flare: .6, glow: .8, cry: .2, shake: 0, tp: -.3, ...F(1, .22, .0, .12), ...B(1, .20, .0, -.08) }], [.54, { y: -.195, flare: .05 }], [.60, { y: -.25, flare: .15 }],
    [.80, { hr: .26, hp: .02, np: .04, jaw: .30, glow: -.1, cry: -.6 }], [1, { x: 0, y: -.26, z: .05, yaw: 0, pitch: .03, roll: .06, cp: .05, cy: 0, cr: 0, np: .03, hp: 0, hr: .28, jaw: .30, tp: -.35, live: -1, glow: -.27, cry: -.92, flare: .10, burst: 0, shake: 0, limp: 0, ...F(1, .24, .0, .12), ...B(1, .22, .0, -.08) }]]),
  // the ground swells, then the plates surface and shake off the stone
  emerge: Clip.of(S, [
    [0, { ...Z, y: -.98, pitch: -.42, np: .2, hp: .3, live: -1, cry: 1.5, ...F(1, -.10, .10, -.05), ...B(1, -.10, .16, .05) }], [.16, { y: -.80, roll: .07, yaw: .06, shake: 1 }], [.30, { y: -.66, roll: -.08, yaw: -.06, pitch: -.40, cry: 2.2 }], [.42, { y: -.50, roll: .06, ...F(1, .02, .26, .12) }],
    [.54, { y: -.34, pitch: -.36, np: -.1, hp: 0, jaw: .5, roll: -.04, yaw: 0, shake: .5, ...F(0) }], [.72, { y: -.10, pitch: -.12, roll: .03, jaw: .7, cry: 1.2, ...B(1, .0, .12, .05) }], [.82, { y: -.13, pitch: .06, np: .1, jaw: .1, flare: .1, shake: .9, ...B(0) }], [.90, { flare: .4, shake: .8, roll: 0 }], [1, Z]]),
};

type Shell = { node: Object3D; crystal: Object3D | undefined; bone: number; at: number; state: number; t: number; base: Float32Array; c: Float32Array; out: Float32Array; p: Float32Array; u: Float32Array; q: Float32Array; w: Float32Array; r: number };

export function createCrawlerAnimator(root: Object3D): Animator {
  const rig = new Rig(root), mats = ownMaterials(root), m = new Motion(S.count), V = new Float32Array(3), Q = new Float32Array(4), Q2 = new Float32Array(4), SL = new Float32Array(2), PO = new Float32Array(3), i = (n: string): number => rig.i(n);
  const body = i('body'), chest = i('chest'), neck = i('neck'), head = i('head'), jaw = i('jaw'), t1 = i('tail1'), t2 = i('tail2');
  const legs = ['f_l', 'f_r', 'h_l', 'h_r'].map((n, k) => { const [r, s] = n.split('_'), a = i(`leg_${r}3_${s}`); return { side: s === 'l' ? 1 : -1, par: k < 2 ? chest : body, foot: a, limb: new Limb(rig, i(`leg_${r}1_${s}`), i(`leg_${r}2_${s}`), rig.rest[a * 3], rig.rest[a * 3 + 1], rig.rest[a * 3 + 2]) }; });
  const tails = [new Trail(rig, t1, 0, -.04, -.14, 2.6, .4, .004, .5), new Trail(rig, t2, 0, -.05, -.16, 2.1, .32, .006, .6)];
  const box = new Box3(), vv = new Vector3();
  const shells: Shell[] = (['shell_a', 'shell_b', 'shell_c'] as const).map((n, k) => {
    const node = root.getObjectByName(n)!, bone = k ? body : chest; box.makeEmpty(); node.traverse((o) => { const g = (o as Mesh).geometry; if (g) { g.computeBoundingBox(); box.union(g.boundingBox!); } }); box.getCenter(vv);
    const c = new Float32Array([vv.x, vv.y, vv.z]); box.getSize(vv); const o = new Float32Array([0, .8, k === 0 ? .45 : k === 1 ? 0 : -.55]);
    return { node, crystal: node.children.find((x) => x.name.includes('crystal')), bone, at: [.001, .334, .667][k], state: 0, t: 0, base: new Float32Array(node.position.toArray()), c, out: o, p: new Float32Array(3), u: new Float32Array(3), q: new Float32Array([0, 0, 0, 1]), w: new Float32Array(3), r: Math.min(vv.x, vv.y, vv.z) * .42 };
  });
  const feet = new Feet(HOME, [.0, .5, .75, .25]), gait: Gait = { duty: .74, stride: .7, lift: .1, settle: .42, slack: .13 }, seed = Math.random() * 50;
  let time = seed, lookY = 0, lookP = 0, turn = 0, lean = 0, last = 0, sP = 0, sR = 0, was = '', wasPh = 0, dir = 1, sway = 0, thud = 0, thudV = 0, bare = 0, met = false; m.round = [S.spin];

  /** Loose plates are simulated in world space and written back into the bone's frame. */
  const shed = (s: Shell, dt: number, v: ActorView, k: number): void => {
    const cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), b = s.bone;
    if (s.state === 0) {
      qrot(V, 0, rig.mq, b * 4, s.c[0] + s.base[0], s.c[1] + s.base[1], s.c[2] + s.base[2]); const x = V[0] + rig.mp[b * 3], y = V[1] + rig.mp[b * 3 + 1], z = V[2] + rig.mp[b * 3 + 2]; s.p[0] = v.x + (x * cy + z * sy) * k; s.p[1] = v.y + y * k; s.p[2] = v.z + (z * cy - x * sy) * k;
      qeuler(Q, 0, 0, v.yaw, 0); mul(s.q, Q, 0, rig.mq, b * 4); const sd = Math.random() < .5 ? -1 : 1, lx = sd * (1.2 + Math.random() * .6), lz = s.out[2] * 2.2; s.u[0] = v.vx * .5 + (lx * cy + lz * sy) * k; s.u[1] = (2.3 + Math.random() * .6) * k; s.u[2] = v.vz * .5 + (lz * cy - lx * sy) * k; s.w[0] = lz * 2.2; s.w[1] = Math.random() * 3 - 1.5; s.w[2] = -lx * 2.6; s.state = 1; s.t = 0;
    }
    s.t += dt; const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
    for (let a = 0; a < n; a++) {
      s.u[1] -= 9.8 * h; for (let j = 0; j < 3; j++) s.p[j] += s.u[j] * h; const fl = v.y + s.r * k; if (s.p[1] < fl) { s.p[1] = fl; if (s.u[1] < -.5) { s.u[1] *= -.28; for (let j = 0; j < 3; j++) s.w[j] *= .55; } else s.u[1] = 0; const f = Math.exp(-7 * h); s.u[0] *= f; s.u[2] *= f; for (let j = 0; j < 3; j++) s.w[j] *= f; }
      const wx = s.w[0] * h * .5, wy = s.w[1] * h * .5, wz = s.w[2] * h * .5, q = s.q, x = q[0], y = q[1], z = q[2], w = q[3]; q[0] += wx * w + wy * z - wz * y; q[1] += wy * w + wz * x - wx * z; q[2] += wz * w + wx * y - wy * x; q[3] += -wx * x - wy * y - wz * z; const l = Math.hypot(q[0], q[1], q[2], q[3]); for (let j = 0; j < 4; j++) q[j] /= l;
    }
    const fade = 1 - smooth(2.6, 3.4, s.t); if (fade <= .01) { s.state = 2; s.node.visible = false; return; }
    const dx = (s.p[0] - v.x) / k, dz = (s.p[2] - v.z) / k, my = (s.p[1] - v.y) / k - (1 - fade) * .12; qeuler(Q, 0, 0, -v.yaw, 0); mul(Q2, Q, 0, s.q, 0); inv(Q, rig.mq, b * 4); qrot(V, 0, Q, 0, dx * cy - dz * sy - rig.mp[b * 3], my - rig.mp[b * 3 + 1], dx * sy + dz * cy - rig.mp[b * 3 + 2]);
    const px = V[0], py = V[1], pz = V[2]; mul(Q, Q, 0, Q2, 0); s.node.quaternion.set(Q[0], Q[1], Q[2], Q[3]); qrot(V, 0, Q, 0, s.c[0], s.c[1], s.c[2]); s.node.scale.setScalar(fade); s.node.position.set(px - V[0] * fade, py - V[1] * fade, pz - V[2] * fade);
  };

  return {
    root,
    update(rawDt: number, v: ActorView): void {
      const dt = clamp(rawDt, 0, .1), k = root.scale.x || 1; time += dt; const dead = v.mode === 'dead', act = dead ? 'death' : v.action, ph = dead && v.action !== 'death' ? 1 : v.phase, T = m.target, armor = clamp(v.extra.armor ?? 1);
      if ((act === 'hit' || act === 'stagger') && (was !== act || ph < wasPh - .5)) dir = Math.random() < .5 ? -1 : 1; was = act; wasPh = ph;
      m.begin(); CR[act]?.add(T, ph);
      if (act === 'hit') { const s = lerp(1, .28, armor); for (let a = 0; a <= S.tp; a++) T[a] *= s; T[S.flare] *= armor; }
      if ((act === 'hit' || act === 'stagger') && dir < 0) { for (const c of MIRROR) T[c] *= -1; for (let a = S.w0; a < S.z3; a += 2) { const t = T[a]; T[a] = T[a + 1]; T[a + 1] = t; } }
      if (act === 'attack3' && v.extra.flip) for (const c of MIRROR) T[c] *= -1; if (/^(attack[45]|brace)$/.test(act) && v.extra.flip) T[S.hr] *= -1; if (!met) { met = true; individual(mats, 'crawler_body', v, .8); }
      m.resolve(dt, act, ph, act === 'hit' ? 20 : act ? 12 : 8, act === 'emerge'); const c = m.v, spin = c[S.spin], jolt = v.extra.jolt ?? 0; v.yaw += spin; root.rotation.y = spin; const live = clamp(1 + c[S.live]), sp = v.speed, walk = smooth(.05, .4, sp), run = smooth(1.8, 4, sp), limp = clamp(c[S.limp]);
      gait.stride = lerp(clamp(.40 + sp * .14, .42, .60), .92 + sp * .06, run); gait.duty = lerp(.72, .36, run); gait.lift = lerp(.095, .13, run); const pp = feet.phase as number[]; pp[2] = lerp(.75, .55, run); pp[3] = lerp(.25, .05, run); feet.frame(v, k); feet.update(dt, v, gait, v.mode === 'air');
      if (feet.landed >= 0 && sp > .1) thudV -= .22 + .2 * run; { const w = 24, e = Math.exp(-w * .45 * dt), x = thud, u = thudV; thud = e * (x + (u + w * .45 * x) * dt); thudV = e * (u - (w * w * x + w * .45 * u) * dt); }
      const acc = dt > 0 ? clamp((sp - last) / dt, -12, 12) : 0; last = sp; lean += (clamp(acc * .012, -.10, .10) - lean) * ease(dt, .2); turn += (clamp(v.turnRate, -2, 2) - turn) * ease(dt, .2); slope(SL, v); sP += (SL[0] * .9 - sP) * ease(dt, .25); sR += (SL[1] * .9 - sR) * ease(dt, .25);
      sway += ((feet.up[0] + feet.up[2] - feet.up[1] - feet.up[3]) * .5 - sway) * ease(dt, .16); const br = Math.sin(time * 1.1), cyc = feet.cycle * 6.2832, sh = c[S.shake] + jolt * 1.6, jx = Math.sin(time * 47) * .010 * sh, jy = Math.sin(time * 61 + 1) * .008 * sh, pull = Math.sin(cyc * 2) * walk * (1 - run);
      const over = smooth(.7, 1.5, Math.abs(c[S.roll]));   // on its back it settles deeper as plates go missing
      // ---- the shell is the heaviest thing here: it sinks on every footfall and rolls toward the planted side
      rig.reset(); rig.move(body, c[S.x] + jx - sway * .045 * live, c[S.y] + jy - over * (.10 + bare * .17) + (br * .008 + thud * .9 + Math.sin(cyc) * .05 * run) * live, c[S.z] + pull * .012 - jolt * .05);
      rig.rot(body, c[S.pitch] + (sP - thud * .5 - lean + Math.sin(cyc + 1) * .06 * run) * live, c[S.yaw] + sway * .05 * live, c[S.roll] + (sR - sway * .075 + wobble(time * .5, 2) * .01) * live + jx * 1.5);
      rig.rot(chest, c[S.cp] + (br * .008 + pull * .012) * live, c[S.cy] + turn * .10 - sway * .04 * live, c[S.cr] + sway * .03 * live);
      let ly = 0, lp = 0; if (v.look) { const dx = v.look.x - v.x, dz = v.look.z - v.z, cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), lx = dx * cy - dz * sy, lz = dx * sy + dz * cy; ly = clamp(Math.atan2(lx, Math.max(lz, .1)), -.7, .7); lp = clamp(-Math.atan2(v.look.y - v.y - .4, Math.hypot(lx, lz) + .4), -.3, .3); } else ly = wobble(time * .35, 4) * .35 * (1 - walk * .6);
      lookY += (ly * live - lookY) * ease(dt, .28); lookP += (lp * live - lookP) * ease(dt, .28);
      rig.rot(neck, c[S.np] + (lookP * .5 + br * .015 - pull * .03 + thud * .8) * live, c[S.ny] + lookY * .5 + turn * .08, 0); rig.move(neck, 0, -.02 * c[S.shy], -.15 * c[S.shy]); rig.rot(head, c[S.hp] + (lookP * .5 + .03 * walk + thud) * live, c[S.hy] + lookY * .45 + turn * .08 + jx * 3, c[S.hr] + wobble(time * .4, 8) * .04 * live);
      rig.rot(jaw, Math.max(0, c[S.jaw]) * .42 + (.02 + .02 * br) * live + Math.max(0, twitch(time * 1.3, 5)) * .10 * live, 0, 0); rig.rot(t1, -c[S.tp] * .5 + thud * live, sway * .10 * live, 0); rig.rot(t2, -c[S.tp] * .5, 0, 0);
      rig.fkAll(); for (const t of tails) t.update(dt, v, k, 0, 0, 0, .05);
      // ---- legs

      for (let l = 0; l < 4; l++) {
        const L = legs[l], f = l * 3, up = feet.up[l], w = Math.max(clamp(c[S.w0 + l]), over), kick = Math.sin(time * (5.2 + l * .37) + l * 1.9) * limp; let x = feet.pos[f], y = feet.pos[f + 1] + ANKLE[l], z = feet.pos[f + 2];
        if (w > .001) {
          qrot(V, 0, rig.mq, body * 4, HOME[l][0] + (c[S.x0 + l] - Math.abs(kick) * .05) * L.side - rig.rest[body * 3], ANKLE[l] + c[S.y0 + l] + kick * .14 - rig.rest[body * 3 + 1], HOME[l][2] + c[S.z0 + l] + Math.cos(time * 4.6 + l * 2.3) * .15 * limp - rig.rest[body * 3 + 2]);
          x = lerp(x, V[0] + rig.mp[body * 3], w); y = lerp(y, V[1] + rig.mp[body * 3 + 1], w); z = lerp(z, V[2] + rig.mp[body * 3 + 2], w); y = Math.max(y, ANKLE[l] - .01 + Math.min(0, rig.mp[body * 3 + 1] - .16) * 4 - over); if (over < .5) y += w * (1 - w) * .28; if (w > .6) feet.anchor(l, x, z);
        }
        rig.fk(L.par); rig.fk(L.limb.a); qrot(PO, 0, rig.mq, body * 4, L.side * .55, 1, l < 2 ? .15 : -.15); L.limb.solve(x, y, z, PO[0], PO[1], PO[2]); rig.fk(L.foot);
        qeuler(Q, 0, up * lerp(.5, -.25, smooth(.3, .8, feet.step[l])), 0, 0); rig.setModel(L.foot, Q, 0, (1 - over) * (1 - .5 * w));
      }
      rig.apply();
      // ---- plates and crystals
      const fl = Math.max(0, c[S.flare]), shrink = 1 - .72 * clamp(c[S.burst]); let on = 0;
      for (let a = 0; a < 3; a++) {
        const s = shells[a], keep = a === 0 ? armor > .001 : armor >= s.at; if (keep) { if (s.state) { s.state = 0; s.node.visible = true; } on++; const r = Math.sin(time * 53 + a * 2) * .006 * sh + (thud * .10 * (a + 1)) * live, o = fl * .085; s.node.scale.setScalar(1); s.node.quaternion.set((a - 1) * -fl * .055, 0, r * .8, 1).normalize(); s.node.position.set(s.base[0], s.base[1] + s.out[1] * o + r, s.base[2] + s.out[2] * o); if (s.crystal) s.crystal.scale.setScalar(shrink); }
        else if (s.state < 2) shed(s, dt, v, k);
      }
      bare += ((3 - on) / 3 - bare) * ease(dt, .4);
      glow(mats.get('crawler_body'), Math.max(0, .30 + bare * .55 + c[S.glow] * (.92 + .08 * Math.sin(time * 5.3))) * (v.extra.glow ?? 1)); glow(mats.get('crawler_crystal'), Math.max(.04, .85 + .12 * Math.sin(time * 1.7) + c[S.cry] + jolt * 1.2)); v.yaw -= spin;
    },
  };
}
const MIRROR = [S.x, S.yaw, S.roll, S.cy, S.cr, S.ny, S.hy, S.hr, S.spin];
function mul(o: Float32Array, a: Float32Array, ai: number, b: Float32Array, bi: number): void {
  const x = a[ai], y = a[ai + 1], z = a[ai + 2], w = a[ai + 3], X = b[bi], Y = b[bi + 1], Zz = b[bi + 2], W = b[bi + 3];
  o[0] = w * X + x * W + y * Zz - z * Y; o[1] = w * Y - x * Zz + y * W + z * X; o[2] = w * Zz + x * Y - y * X + z * W; o[3] = w * W - x * X - y * Y - z * Zz;
}
function inv(o: Float32Array, a: Float32Array, i: number): void { o[0] = -a[i]; o[1] = -a[i + 1]; o[2] = -a[i + 2]; o[3] = a[i + 3]; }
