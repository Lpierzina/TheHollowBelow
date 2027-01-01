import type { Bone, Material, Mesh, MeshStandardMaterial, Object3D } from 'three';
import { addPatch } from '../shaderPatch';
import type { ActorView, Animator } from './types';

/*
 * Cave Skitterer, plus the small procedural-rig kit shared by the four enemy animators
 * (stalker.ts, crawler.ts and warden.ts import it from here).
 *
 * Enemy skeletons are exported with identity rest rotations, so a bone's axes are the model axes in rest pose:
 * +X pitch = nose down, +Y yaw = toward the creature's left, +Z roll = left side up.
 * Everything works on typed arrays allocated once; update() never allocates.
 */

// ------------------------------------------------------------------------------------------------ maths
export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Frame-rate independent approach factor for a time constant in seconds. */
export const ease = (dt: number, tau: number): number => 1 - Math.exp(-dt / tau);
/** Smooth deterministic noise, about -1..1. */
export const wobble = (t: number, seed: number): number => Math.sin(t * 1.31 + seed * 7.1) * .5 + Math.sin(t * 2.17 + seed * 3.7) * .3 + Math.sin(t * 3.73 + seed * 11.3) * .2;
/** Random value held for a while then snapped to the next: insect-like twitching. */
export function twitch(t: number, seed: number): number {
  const i = Math.floor(t), f = t - i, h = (n: number): number => { const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  return lerp(h(i), h(i + 1), smooth(.0, .16, f));
}

type F32 = Float32Array;
const Q0 = new Float32Array(4), Q1 = new Float32Array(4), V0 = new Float32Array(3), M0 = new Float32Array(9);

export function qmul(o: F32, oi: number, a: F32, ai: number, b: F32, bi: number): void {
  const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3], bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3];
  o[oi] = aw * bx + ax * bw + ay * bz - az * by; o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
/** Rotate vector (x,y,z) by quaternion q at qi. */
export function qrot(o: F32, oi: number, q: F32, qi: number, x: number, y: number, z: number): void {
  const a = q[qi], b = q[qi + 1], c = q[qi + 2], w = q[qi + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x);
  o[oi] = x + w * tx + b * tz - c * ty; o[oi + 1] = y + w * ty + c * tx - a * tz; o[oi + 2] = z + w * tz + a * ty - b * tx;
}
/** Yaw, then pitch, then roll. */
export function qeuler(o: F32, oi: number, x: number, y: number, z: number): void {
  const a = Math.sin(x / 2), A = Math.cos(x / 2), b = Math.sin(y / 2), B = Math.cos(y / 2), c = Math.sin(z / 2), C = Math.cos(z / 2);
  o[oi] = a * B * C + A * b * c; o[oi + 1] = A * b * C - a * B * c; o[oi + 2] = A * B * c - a * b * C; o[oi + 3] = A * B * C + a * b * c;
}
function qnlerp(o: F32, oi: number, a: F32, ai: number, b: F32, bi: number, t: number): void {
  const s = a[ai] * b[bi] + a[ai + 1] * b[bi + 1] + a[ai + 2] * b[bi + 2] + a[ai + 3] * b[bi + 3] < 0 ? -t : t, r = 1 - t; let l = 0;
  for (let k = 0; k < 4; k++) { const v = a[ai + k] * r + b[bi + k] * s; o[oi + k] = v; l += v * v; }
  l = 1 / Math.sqrt(l || 1); for (let k = 0; k < 4; k++) o[oi + k] *= l;
}
export function qmat(o: F32, oi: number, m: F32): void {   // m: column-major 3x3 rotation
  const a = m[0], e = m[4], i = m[8], t = a + e + i; let x: number, y: number, z: number, w: number;
  if (t > 0) { const s = .5 / Math.sqrt(t + 1); w = .25 / s; x = (m[5] - m[7]) * s; y = (m[6] - m[2]) * s; z = (m[1] - m[3]) * s; }
  else if (a > e && a > i) { const s = 2 * Math.sqrt(1 + a - e - i); w = (m[5] - m[7]) / s; x = .25 * s; y = (m[3] + m[1]) / s; z = (m[6] + m[2]) / s; }
  else if (e > i) { const s = 2 * Math.sqrt(1 + e - a - i); w = (m[6] - m[2]) / s; x = (m[3] + m[1]) / s; y = .25 * s; z = (m[7] + m[5]) / s; }
  else { const s = 2 * Math.sqrt(1 + i - a - e); w = (m[1] - m[3]) / s; x = (m[6] + m[2]) / s; y = (m[7] + m[5]) / s; z = .25 * s; }
  o[oi] = x; o[oi + 1] = y; o[oi + 2] = z; o[oi + 3] = w;
}

// ------------------------------------------------------------------------------------------------ rig
export class Rig {
  readonly bones: Bone[] = [];
  readonly par: Int16Array; readonly off: F32; readonly rest: F32;
  /** Local rotation, local translation offset, uniform scale; model-space rotation and position. */
  readonly q: F32; readonly t: F32; readonly s: F32; readonly mq: F32; readonly mp: F32;
  private readonly ix = new Map<string, number>();

  constructor(readonly root: Object3D) {
    root.traverse((o) => { if ((o as Bone).isBone) { this.ix.set(o.name, this.bones.length); this.bones.push(o as Bone); } });
    const n = this.bones.length;
    this.par = new Int16Array(n); this.off = new Float32Array(n * 3); this.rest = new Float32Array(n * 3); this.q = new Float32Array(n * 4); this.t = new Float32Array(n * 3); this.s = new Float32Array(n).fill(1); this.mq = new Float32Array(n * 4); this.mp = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const b = this.bones[i], p = b.parent && (b.parent as Bone).isBone ? this.ix.get(b.parent.name)! : -1; this.par[i] = p; this.q[i * 4 + 3] = 1;
      this.off[i * 3] = b.position.x; this.off[i * 3 + 1] = b.position.y; this.off[i * 3 + 2] = b.position.z;
      for (let k = 0; k < 3; k++) this.rest[i * 3 + k] = this.off[i * 3 + k] + (p >= 0 ? this.rest[p * 3 + k] : 0);
    }
  }
  i(name: string): number { const i = this.ix.get(name); if (i === undefined) throw new Error(`bone ${name} missing`); return i; }
  /** Clear the pose so that every bone starts from rest this frame. */
  reset(): void { this.q.fill(0); this.t.fill(0); for (let i = 3; i < this.q.length; i += 4) this.q[i] = 1; }
  rot(i: number, x: number, y: number, z: number): void { qeuler(this.q, i * 4, x, y, z); }
  /** Post-multiply an extra local rotation. */
  add(i: number, x: number, y: number, z: number): void { qeuler(Q0, 0, x, y, z); qmul(Q1, 0, this.q, i * 4, Q0, 0); this.q.set(Q1, i * 4); }
  move(i: number, x: number, y: number, z: number): void { this.t[i * 3] = x; this.t[i * 3 + 1] = y; this.t[i * 3 + 2] = z; }
  fk(i: number): void {
    const p = this.par[i], a = i * 3, x = this.off[a] + this.t[a], y = this.off[a + 1] + this.t[a + 1], z = this.off[a + 2] + this.t[a + 2];
    if (p < 0) { this.mp[a] = x; this.mp[a + 1] = y; this.mp[a + 2] = z; for (let k = 0; k < 4; k++) this.mq[i * 4 + k] = this.q[i * 4 + k]; return; }
    qrot(this.mp, a, this.mq, p * 4, x, y, z); for (let k = 0; k < 3; k++) this.mp[a + k] += this.mp[p * 3 + k];
    qmul(this.mq, i * 4, this.mq, p * 4, this.q, i * 4);
  }
  fkAll(): void { for (let i = 0; i < this.par.length; i++) this.fk(i); }
  /** Adopt the model-space rotation in Q (at qi) for bone i, blended by w over its current one. */
  setModel(i: number, q: F32, qi: number, w = 1): void {
    if (w < 1) qnlerp(this.mq, i * 4, this.mq, i * 4, q, qi, w); else for (let k = 0; k < 4; k++) this.mq[i * 4 + k] = q[qi + k];
    const p = this.par[i]; if (p < 0) { for (let k = 0; k < 4; k++) this.q[i * 4 + k] = this.mq[i * 4 + k]; return; }
    Q1[0] = -this.mq[p * 4]; Q1[1] = -this.mq[p * 4 + 1]; Q1[2] = -this.mq[p * 4 + 2]; Q1[3] = this.mq[p * 4 + 3]; qmul(this.q, i * 4, Q1, 0, this.mq, i * 4);
  }
  /** Model-space position of a point given in rest-pose model coordinates and attached to bone i. */
  point(o: F32, i: number, x: number, y: number, z: number): void {
    const a = i * 3; qrot(o, 0, this.mq, i * 4, x - this.rest[a], y - this.rest[a + 1], z - this.rest[a + 2]); for (let k = 0; k < 3; k++) o[k] += this.mp[a + k];
  }
  apply(): void {
    for (let i = 0; i < this.bones.length; i++) {
      const b = this.bones[i], a = i * 3, c = i * 4; b.quaternion.set(this.q[c], this.q[c + 1], this.q[c + 2], this.q[c + 3]);
      b.position.set(this.off[a] + this.t[a], this.off[a + 1] + this.t[a + 1], this.off[a + 2] + this.t[a + 2]); b.scale.setScalar(this.s[i]);
    }
  }
}

/** Two-bone analytic IK. The hinge axis is taken from the rest pose, so limbs never twist. */
export class Limb {
  private readonly l1: number; private readonly l2: number; private readonly b1 = new Float32Array(9); private readonly b2 = new Float32Array(9); private readonly d0 = new Float32Array(3); private readonly bend = new Float32Array(3);
  constructor(private readonly rig: Rig, readonly a: number, readonly b: number, ex: number, ey: number, ez: number) {
    const r = rig.rest, x1 = r[b * 3] - r[a * 3], y1 = r[b * 3 + 1] - r[a * 3 + 1], z1 = r[b * 3 + 2] - r[a * 3 + 2], x2 = ex - r[b * 3], y2 = ey - r[b * 3 + 1], z2 = ez - r[b * 3 + 2];
    this.l1 = Math.hypot(x1, y1, z1); this.l2 = Math.hypot(x2, y2, z2);
    let hx = y1 * z2 - z1 * y2, hy = z1 * x2 - x1 * z2, hz = x1 * y2 - y1 * x2; const l = Math.hypot(hx, hy, hz); hx /= l; hy /= l; hz /= l;
    Limb.frame(this.b1, x1 / this.l1, y1 / this.l1, z1 / this.l1, hx, hy, hz); Limb.frame(this.b2, x2 / this.l2, y2 / this.l2, z2 / this.l2, hx, hy, hz);
    const X = x1 + x2, Y = y1 + y2, Z = z1 + z2, D = Math.hypot(X, Y, Z), k = (x1 * X + y1 * Y + z1 * Z) / (D * D); this.d0.set([X / D, Y / D, Z / D]); const bx = x1 - X * k, by = y1 - Y * k, bz = z1 - Z * k, B = Math.hypot(bx, by, bz); this.bend.set([bx / B, by / B, bz / B]);
  }
  private static frame(m: F32, x: number, y: number, z: number, hx: number, hy: number, hz: number): void {
    m[0] = x; m[1] = y; m[2] = z; m[3] = hx; m[4] = hy; m[5] = hz; m[6] = y * hz - z * hy; m[7] = z * hx - x * hz; m[8] = x * hy - y * hx;
  }
  private static readonly N = new Float32Array(9);
  private orient(i: number, rest: F32, x: number, y: number, z: number, hx: number, hy: number, hz: number, w: number): void {
    const n = Limb.N; Limb.frame(n, x, y, z, hx, hy, hz);
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) M0[c * 3 + r] = n[r] * rest[c] + n[3 + r] * rest[3 + c] + n[6 + r] * rest[6 + c];
    qmat(Q0, 0, M0); this.rig.setModel(i, Q0, 0, w);
  }
  /**
   * Reach for (tx,ty,tz) in model space, joint bending toward the pole direction. w blends over the current pose.
   * auto > 0 adds the rest-pose bend carried along with the limb direction, which has no flip point for walking legs.
   */
  solve(tx: number, ty: number, tz: number, px: number, py: number, pz: number, w = 1, auto = 0): void {
    const { rig, a, b, l1, l2 } = this; if (w <= .001) return;
    const ax = rig.mp[a * 3], ay = rig.mp[a * 3 + 1], az = rig.mp[a * 3 + 2]; let dx = tx - ax, dy = ty - ay, dz = tz - az, d = Math.hypot(dx, dy, dz) || 1e-4;
    dx /= d; dy /= d; dz /= d; const mx = l1 + l2, mn = Math.abs(l1 - l2) * 1.02 + 1e-3; d = d > mx * .96 ? mx * (.96 + .0385 * (1 - Math.exp(-(d / mx - .96) / .0385))) : Math.max(d, mn);
    if (auto > 0) { const e = this.d0, b = this.bend, c = e[0] * dx + e[1] * dy + e[2] * dz, cx = e[1] * dz - e[2] * dy, cy = e[2] * dx - e[0] * dz, cz = e[0] * dy - e[1] * dx, g = (cx * b[0] + cy * b[1] + cz * b[2]) / Math.max(1 + c, .08); px += auto * (b[0] * c + cy * b[2] - cz * b[1] + cx * g); py += auto * (b[1] * c + cz * b[0] - cx * b[2] + cy * g); pz += auto * (b[2] * c + cx * b[1] - cy * b[0] + cz * g); }
    const k = px * dx + py * dy + pz * dz; let bx = px - dx * k, by = py - dy * k, bz = pz - dz * k; const bl = Math.hypot(bx, by, bz) || 1e-4; bx /= bl; by /= bl; bz /= bl;
    const c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), s = Math.sqrt(1 - c * c), hx = by * dz - bz * dy, hy = bz * dx - bx * dz, hz = bx * dy - by * dx;
    const kx = dx * c + bx * s, ky = dy * c + by * s, kz = dz * c + bz * s; this.orient(a, this.b1, kx, ky, kz, hx, hy, hz, w); rig.fk(b);
    let ux = dx * d - kx * l1, uy = dy * d - ky * l1, uz = dz * d - kz * l1; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul; this.orient(b, this.b2, ux, uy, uz, hx, hy, hz, w);
  }
}

// ------------------------------------------------------------------------------------------------ channels and clips
export type Channels<K extends string> = { readonly [P in K]: number } & { readonly count: number };
export function channels<K extends string>(...names: K[]): Channels<K> { const o: Record<string, number> = { count: names.length }; names.forEach((n, i) => { o[n] = i; }); return o as Channels<K>; }

type Pose<K extends string> = Partial<Record<K, number>>;
/** Pose-keyed curves with overshoot-free cubic tangents. A channel missing from a key simply passes through it. */
export class Clip {
  private readonly ch: number[] = []; private readonly tm: F32[] = []; private readonly vl: F32[] = []; private readonly sl: F32[] = [];
  static of<K extends string>(C: Channels<K>, keys: [number, Pose<K>][]): Clip {
    const c = new Clip(), all = new Map<number, [number, number][]>();
    for (const [t, p] of keys) for (const n in p) { const i = (C as Record<string, number>)[n]; if (i === undefined) throw new Error(`channel ${n}`); if (!all.has(i)) all.set(i, []); all.get(i)!.push([t, p[n]!]); }
    for (const [i, k] of all) {
      const n = k.length, t = new Float32Array(n), v = new Float32Array(n), s = new Float32Array(n); k.forEach((e, j) => { t[j] = e[0]; v[j] = e[1]; });
      for (let j = 1; j < n - 1; j++) { const h0 = t[j] - t[j - 1], h1 = t[j + 1] - t[j], a = (v[j] - v[j - 1]) / h0, b = (v[j + 1] - v[j]) / h1; s[j] = a * b <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / a + (h1 + 2 * h0) / b); }
      c.ch.push(i); c.tm.push(t); c.vl.push(v); c.sl.push(s);
    }
    return c;
  }
  add(out: F32, x: number, w = 1): void {
    for (let c = 0; c < this.ch.length; c++) {
      const t = this.tm[c], v = this.vl[c], s = this.sl[c], n = t.length - 1; let r: number;
      if (x <= t[0]) r = v[0]; else if (x >= t[n]) r = v[n]; else {
        let j = 0; while (x > t[j + 1]) j++; const h = t[j + 1] - t[j], u = (x - t[j]) / h, u2 = u * u, u3 = u2 * u;
        r = (2 * u3 - 3 * u2 + 1) * v[j] + (u3 - 2 * u2 + u) * h * s[j] + (3 * u2 - 2 * u3) * v[j + 1] + (u3 - u2) * h * s[j + 1];
      }
      out[this.ch[c]] += r * w;
    }
  }
}

/**
 * Holds the pose channels. States are evaluated from scratch every frame; when the state changes, the difference
 * between what was on screen and the new target is kept as an offset that a critically damped spring removes,
 * velocity included. Any state can therefore cut to any other without a pop.
 */
export class Motion {
  readonly target: F32; readonly v: F32; private readonly vel: F32; private readonly off: F32; private readonly ov: F32;
  private key = ''; private phase = 0; private fresh = true; rate = 12;
  /** Channels that are whole turns: having gone once round is the same as not having turned, so nothing unwinds afterwards. */
  round: number[] = [];
  constructor(readonly n: number) { this.target = new Float32Array(n); this.v = new Float32Array(n); this.vel = new Float32Array(n); this.off = new Float32Array(n); this.ov = new Float32Array(n); }
  begin(): void { this.target.fill(0); }
  /** Returns true on the frame a new state starts. `hard` cuts without blending (spawning out of sight). */
  resolve(dt: number, key: string, phase: number, rate: number, hard = false): boolean {
    const { target, v, vel, off, ov } = this, cut = !this.fresh && (key !== this.key || phase < this.phase - .5);
    if (this.fresh || (cut && hard)) { v.set(target); vel.fill(0); off.fill(0); ov.fill(0); this.fresh = false; this.key = key; this.phase = phase; return cut; }
    if (cut) for (const i of this.round) v[i] -= 6.283185 * Math.round((v[i] - target[i]) / 6.283185);
    if (cut) { this.rate = rate; for (let i = 0; i < this.n; i++) { off[i] = v[i] - target[i]; ov[i] = clamp(vel[i], -14, 14); } }
    const w = this.rate, e = Math.exp(-w * dt);
    for (let i = 0; i < this.n; i++) {
      const k = (ov[i] + w * off[i]) * dt, o = (off[i] + k) * e; ov[i] = (ov[i] - w * k) * e; off[i] = o;
      const nv = target[i] + o; if (dt > 1e-5) vel[i] = (nv - v[i]) / dt; v[i] = nv;
    }
    this.key = key; this.phase = phase; return cut;
  }
}

// ------------------------------------------------------------------------------------------------ feet
export interface Gait { /** Fraction of the cycle spent on the ground. */ duty: number; /** Metres covered per cycle. */ stride: number; lift: number; /** Seconds for a corrective step at rest. */ settle: number; /** Drift allowed at rest before a foot re-steps. */ slack: number; }

/** World-anchored feet. A planted foot does not move until its next step, so it cannot slide. */
export class Feet {
  readonly n: number; readonly home: F32; readonly plant: F32; private readonly from: F32; private readonly to: F32;
  /** 1 = planted, 0..1 = progress through the current step. */
  readonly step: F32; private readonly dur: F32;
  /** Model-space result, per foot x,y,z. */
  readonly pos: F32; readonly up: F32; cycle = 0; landed = -1; private ready = false;
  private c = 1; private s = 0; private px = 0; private pz = 0; private k = 1;
  constructor(home: number[][], readonly phase: number[]) {
    this.n = home.length; this.home = new Float32Array(home.flat()); this.plant = new Float32Array(this.n * 2); this.from = new Float32Array(this.n * 2); this.to = new Float32Array(this.n * 2);
    this.step = new Float32Array(this.n).fill(1); this.dur = new Float32Array(this.n).fill(.2); this.pos = new Float32Array(this.n * 3); this.up = new Float32Array(this.n);
  }
  frame(v: ActorView, scale: number): void { this.c = Math.cos(v.yaw); this.s = Math.sin(v.yaw); this.px = v.x; this.pz = v.z; this.k = scale; }
  private wx(x: number, z: number): number { return this.px + (x * this.c + z * this.s) * this.k; }
  private wz(x: number, z: number): number { return this.pz + (z * this.c - x * this.s) * this.k; }
  /** Drop every foot straight onto its rest position. */
  snap(): void { for (let i = 0; i < this.n; i++) { const x = this.home[i * 3], z = this.home[i * 3 + 2]; this.plant[i * 2] = this.wx(x, z); this.plant[i * 2 + 1] = this.wz(x, z); this.step[i] = 1; } }
  /** Re-anchor foot i under a model-space position (used while an action holds the foot in the air). */
  anchor(i: number, x: number, z: number): void { this.plant[i * 2] = this.wx(x, z); this.plant[i * 2 + 1] = this.wz(x, z); this.step[i] = 1; }
  update(dt: number, v: ActorView, g: Gait, hold = false): void {
    if (!this.ready) { this.snap(); this.ready = true; }
    this.landed = -1; const moving = v.speed > .12, turning = Math.abs(v.turnRate) > .25, sp = Math.max(v.speed, Math.abs(v.turnRate) * .45 * this.k), T = Math.min(1.6, (g.stride * this.k) / Math.max(sp, .05)), prev = this.cycle; let busy = 0;
    for (let i = 0; i < this.n; i++) if (this.step[i] < 1) busy++;
    const run = (moving || turning) && !hold; if (run) this.cycle += dt / T;
    for (let i = 0; i < this.n; i++) {
      const hx = this.home[i * 3], hz = this.home[i * 3 + 2], a = i * 2;
      if (this.step[i] >= 1) {
        const ex = this.wx(hx, hz) - this.plant[a], ez = this.wz(hx, hz) - this.plant[a + 1], err = Math.hypot(ex, ez) / this.k;
        if (err > 4) { this.anchor(i, hx, hz); continue; }
        const p0 = prev + this.phase[i] - g.duty, p1 = this.cycle + this.phase[i] - g.duty, due = run && Math.floor(p1) > Math.floor(p0), far = err > (run ? g.stride * .75 + .1 : g.slack);
        if (!hold && (due || (far && busy < this.n / 2))) { this.step[i] = 0; this.from[a] = this.plant[a]; this.from[a + 1] = this.plant[a + 1]; this.dur[i] = run ? Math.max(.055, (1 - g.duty) * T) : g.settle; busy++; }
      }
      if (this.step[i] < 1) {
        this.step[i] = Math.min(1, this.step[i] + dt / this.dur[i]); const s = this.step[i], left = (1 - s) * this.dur[i], lead = left + (run ? g.duty * T * .5 : 0), dy = clamp(v.turnRate * lead, -.6, .6), c = Math.cos(dy), n = Math.sin(dy);
        const lx = hx * c + hz * n, lz = hz * c - hx * n; this.to[a] = this.wx(lx, lz) + v.vx * lead; this.to[a + 1] = this.wz(lx, lz) + v.vz * lead;
        const e = s * s * (3 - 2 * s); this.plant[a] = lerp(this.from[a], this.to[a], e); this.plant[a + 1] = lerp(this.from[a + 1], this.to[a + 1], e); if (s >= 1) this.landed = i;
      }
      const dx = (this.plant[a] - this.px) / this.k, dz = (this.plant[a + 1] - this.pz) / this.k, x = dx * this.c - dz * this.s, z = dx * this.s + dz * this.c; this.up[i] = this.step[i] < 1 ? Math.sin(Math.PI * Math.pow(this.step[i], .85)) : 0;
      this.pos[i * 3] = x; this.pos[i * 3 + 2] = z; this.pos[i * 3 + 1] = this.up[i] * g.lift + groundAt(v, dx, dz);
    }
  }
}
/** Height of the ground plane at a world offset from the actor. */
export const groundAt = (v: ActorView, dx: number, dz: number): number => clamp(-(v.nx * dx + v.nz * dz) / Math.max(v.ny, .4), -.6, .6);
/** Slope of the ground in the actor's own frame as pitch (x) and roll (z). */
export function slope(o: F32, v: ActorView): void { const c = Math.cos(v.yaw), s = Math.sin(v.yaw), y = Math.max(v.ny, .4); o[0] = Math.atan2(v.nx * s + v.nz * c, y); o[1] = -Math.atan2(v.nx * c - v.nz * s, y); }

// ------------------------------------------------------------------------------------------------ secondary motion
/** A bone whose tip trails behind in world space on a damped spring (cloth strips, feelers, tails). */
export class Trail {
  private readonly p = new Float32Array(3); private readonly u = new Float32Array(3); private live = false; private readonly len: number;
  constructor(private readonly rig: Rig, private readonly bone: number, private readonly tx: number, private readonly ty: number, private readonly tz: number, private readonly freq: number, private readonly damp: number, private readonly sag = 0, private readonly limit = 1.1) { this.len = Math.hypot(tx, ty, tz); }
  /** Call after the parent has been posed. Leaves the bone fully solved. */
  update(dt: number, v: ActorView, scale: number, wx = 0, wy = 0, wz = 0, floor = -9): void {
    const { rig, bone: i, p, u } = this; rig.fk(i); qrot(V0, 0, rig.mq, i * 4, this.tx, this.ty, this.tz); const c = Math.cos(v.yaw), s = Math.sin(v.yaw), ox = rig.mp[i * 3], oy = rig.mp[i * 3 + 1], oz = rig.mp[i * 3 + 2];
    let gx = ox + V0[0], gy = oy + V0[1] - this.sag, gz = oz + V0[2]; const X = v.x + (gx * c + gz * s) * scale + wx, Y = v.y + gy * scale + wy, Z = v.z + (gz * c - gx * s) * scale + wz;
    if (!this.live || Math.abs(p[0] - X) + Math.abs(p[1] - Y) + Math.abs(p[2] - Z) > 5 * this.len * scale + .5) { p[0] = X; p[1] = Y; p[2] = Z; u.fill(0); this.live = true; }
    const w = this.freq * 6.2832, z = this.damp, wd = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * dt), C = Math.cos(wd * dt), S = Math.sin(wd * dt), a = (z * w) / wd;
    for (let k = 0; k < 3; k++) { const g = k === 0 ? X : k === 1 ? Y : Z, x0 = p[k] - g, v0 = u[k]; p[k] = g + e * (x0 * (C + a * S) + (v0 / wd) * S); u[k] = e * (v0 * (C - a * S) - x0 * ((w * w) / wd) * S); }
    if (p[1] < v.y + floor) { p[1] = v.y + floor; u[1] = Math.max(u[1], 0); const f = Math.exp(-dt * 6); u[0] *= f; u[2] *= f; }
    const dx = (p[0] - v.x) / scale, dy = (p[1] - v.y) / scale, dz = (p[2] - v.z) / scale; gx = dx * c - dz * s - ox; gy = dy - oy; gz = dx * s + dz * c - oz; const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
    const ax = V0[0] / this.len, ay = V0[1] / this.len, az = V0[2] / this.len; let hx = ay * gz - az * gy, hy = az * gx - ax * gz, hz = ax * gy - ay * gx; const sn = Math.hypot(hx, hy, hz), ang = Math.min(Math.atan2(sn, ax * gx + ay * gy + az * gz), this.limit);
    if (sn > 1e-5) { const h = Math.sin(ang / 2) / sn; hx *= h; hy *= h; hz *= h; Q0[0] = hx; Q0[1] = hy; Q0[2] = hz; Q0[3] = Math.cos(ang / 2); qmul(Q1, 0, Q0, 0, rig.mq, i * 4); Q0.set(Q1); rig.setModel(i, Q0, 0); }
  }
}

// ------------------------------------------------------------------------------------------------ materials
/** Give this instance its own materials (keeping any shader patches already chained on them), keyed by material name. */
export function ownMaterials(root: Object3D): Map<string, MeshStandardMaterial> {
  const seen = new Map<Material, MeshStandardMaterial>(), by = new Map<string, MeshStandardMaterial>();
  root.traverse((o) => {
    const m = o as Mesh; if (!m.isMesh) return;
    const one = (src: Material): Material => {
      let c = seen.get(src); if (c) return c;
      const patches = (src.userData.__patches ?? []) as [string, Parameters<typeof addPatch>[2]][], keep = src.userData; src.userData = {}; c = src.clone() as MeshStandardMaterial; src.userData = keep; c.userData = { ...keep, __patches: undefined, baseEmissive: (src as MeshStandardMaterial).emissiveIntensity };
      for (const [k, f] of patches) addPatch(c, k, f);
      seen.set(src, c); by.set(c.name, c); return c;
    };
    m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material);
  });
  return by;
}
/** No two of a kind are quite alike: a little darker or paler, a little warmer or colder. */
export function individual(mats: Map<string, MeshStandardMaterial>, name: string, v: ActorView, k = 1): void {
  const m = mats.get(name), h = ((v.extra.hue ?? .5) - .5) * k, b = 1 + ((v.extra.build ?? .5) - .5) * -.34 * k; if (m) m.color.setRGB(m.color.r * b * (1 + h * .30), m.color.g * b * (1 + h * .05), m.color.b * b * (1 - h * .34));
}
export function glow(m: MeshStandardMaterial | undefined, k: number): void { if (m) m.emissiveIntensity = (m.userData.baseEmissive as number) * k; }

// ================================================================================================ skitterer
const S = channels('x', 'y', 'z', 'pitch', 'yaw', 'roll', 'ab1', 'ab2', 'aby', 'hp', 'hy', 'hr', 'jaw', 'fp', 'fy', 'rattle', 'live', 'glow', 'curl', 'spin',
  'w0', 'w1', 'w2', 'w3', 'w4', 'w5', 'x0', 'x1', 'x2', 'x3', 'x4', 'x5', 'y0', 'y1', 'y2', 'y3', 'y4', 'y5', 'z0', 'z1', 'z2', 'z3', 'z4', 'z5');
// feet order: front l/r, middle l/r, hind l/r. `x` offsets push outward, `w` lifts the foot off its world anchor into body space
const HOME = [[.315, 0, .47], [-.315, 0, .47], [.43, 0, .07], [-.43, 0, .07], [.345, 0, -.42], [-.345, 0, -.42]];
const allW = (w: number): Record<string, number> => ({ w0: w, w1: w, w2: w, w3: w, w4: w, w5: w });
const front = (w: number, x: number, y: number, z: number): Record<string, number> => ({ w0: w, w1: w, x0: x, x1: x, y0: y, y1: y, z0: z, z1: z });
const mid = (w: number, x: number, y: number, z: number): Record<string, number> => ({ w2: w, w3: w, x2: x, x3: x, y2: y, y3: y, z2: z, z3: z });
const hind = (w: number, x: number, y: number, z: number): Record<string, number> => ({ w4: w, w5: w, x4: x, x5: x, y4: y, y5: y, z4: z, z5: z });

const SK: Record<string, Clip> = {
  attack1: Clip.of(S, [
    [0, { z: 0, y: 0, pitch: 0, hp: 0, jaw: 0, fp: 0, ab2: 0, live: 0, glow: 0, ...front(0, 0, 0, 0) }],
    [.45, { z: -.12, y: -.05, pitch: -.24, hp: -.10, jaw: .5, fp: -.55, ab2: .3, live: -.8, glow: .5, ...front(1, -.02, .16, -.02) }],
    [.92, { z: -.20, y: -.10, pitch: -.46, hp: -.10, jaw: 1.05, fp: -.8, ab2: .5, live: -1, glow: .9, ...front(1, .06, .31, .02) }],
    [1.12, { z: .16, y: -.01, pitch: .06, hp: .02, jaw: 1.1, fp: -.95, ab2: -.15, ...front(1, -.10, .10, .16) }],
    [1.30, { z: .24, y: -.05, pitch: .17, hp: .22, jaw: -.08, fp: -.5, ab2: -.25, glow: .3, ...front(.3, -.08, .0, .12) }],
    [1.70, { z: .20, y: -.06, pitch: .14, hp: .16, jaw: .15, fp: -.2, ...front(0, 0, 0, 0) }],
    [2.10, { z: .08, y: -.06, pitch: .10, hp: .10, jaw: -.05, live: -.6 }], [3, { z: 0, y: 0, pitch: 0, hp: 0, jaw: 0, fp: 0, ab2: 0, live: 0, glow: 0, ...front(0, 0, 0, 0) }]]),
  attack2: Clip.of(S, [
    [0, { z: 0, y: 0, pitch: 0, hp: 0, jaw: 0, fp: 0, ab1: 0, ab2: 0, live: 0, glow: 0, ...allW(0), ...front(0, 0, 0, 0), ...mid(0, 0, 0, 0), ...hind(0, 0, 0, 0) }],
    [.55, { z: -.10, y: -.15, pitch: -.16, hp: -.05, jaw: .2, fp: -.7, ab1: -.10, ab2: -.35, live: -1, glow: .6 }],
    [.95, { z: -.14, y: -.18, pitch: -.30, hp: -.12, jaw: .4, fp: -1, ab1: -.15, ab2: -.5, glow: 1, ...allW(0) }],
    [1.12, { z: .10, y: .10, pitch: -.52, hp: .05, jaw: .9, ab1: .2, ab2: .35, ...front(1, -.02, .20, .10), ...mid(1, .02, .06, -.12), ...hind(1, -.02, .10, -.16) }],
    [1.55, { z: .14, y: .10, pitch: -.12, hp: .18, jaw: 1.15, ab1: .1, ab2: .2, ...front(1, -.06, .26, .16), ...mid(1, .06, .16, .02), ...hind(1, .0, .20, -.14) }],
    [1.92, { z: .08, y: .02, pitch: .26, hp: .10, jaw: 1.0, ab1: -.05, ab2: -.2, ...front(1, .0, .04, .10), ...mid(1, .08, .10, .06), ...hind(1, .06, .16, .02) }],
    [2.10, { z: .04, y: -.13, pitch: .16, hp: .25, jaw: -.05, ab2: -.4, fp: -.4, ...front(0, 0, 0, 0), ...mid(0, 0, 0, 0), ...hind(0, 0, 0, 0) }],
    [2.45, { z: .01, y: -.08, pitch: .02, hp: .05, ab2: .1, live: -.5 }], [3, { z: 0, y: 0, pitch: 0, hp: 0, jaw: 0, fp: 0, ab1: 0, ab2: 0, live: 0, glow: 0 }]]),
  // two quick snaps, from one side and then from the other
  attack3: Clip.of(S, [
    [0, { z: 0, y: 0, pitch: 0, yaw: 0, roll: 0, hp: 0, hy: 0, jaw: 0, fp: 0, ab2: 0, aby: 0, live: 0, glow: 0, ...front(0, 0, 0, 0) }],
    [.50, { z: -.10, y: -.06, pitch: -.14, yaw: .26, roll: -.10, hp: -.05, hy: .22, jaw: .6, fp: -.6, ab2: .25, aby: -.3, live: -.9, glow: .5, ...front(1, .03, .12, .0) }],
    [.95, { z: -.15, y: -.08, pitch: -.20, yaw: .36, roll: -.14, hy: .30, jaw: 1.0, fp: -.8, aby: -.4, glow: .8, ...front(1, .06, .18, .02) }],
    [1.10, { z: .14, y: -.03, pitch: .08, yaw: .02, roll: .04, hp: .10, hy: -.10, jaw: 1.05, ab2: -.1, aby: .1, ...front(1, -.06, .08, .14) }], [1.22, { z: .17, jaw: -.08, pitch: .12, hp: .16 }],
    [1.42, { z: .05, y: -.02, pitch: -.16, yaw: -.32, roll: .14, hp: -.05, hy: -.28, jaw: .95, aby: .35, ...front(1, .05, .17, .04) }],
    [1.62, { z: .24, y: -.03, pitch: .10, yaw: .02, roll: -.04, hp: .12, hy: .10, jaw: 1.05, aby: -.1, ...front(1, -.08, .06, .16) }], [1.74, { z: .26, y: -.05, pitch: .16, hp: .20, jaw: -.08, fp: -.4, glow: .3, ...front(.3, -.06, .0, .10) }],
    [2.10, { z: .16, y: -.06, pitch: .11, yaw: 0, roll: 0, hy: 0, jaw: .2, aby: 0, live: -.6, ...front(0, 0, 0, 0) }], [3, { z: 0, y: 0, pitch: 0, hp: 0, jaw: 0, fp: 0, ab2: 0, live: 0, glow: 0 }]]),
  // the glowing abdomen comes up over its back like a sling, and lets go
  attack4: Clip.of(S, [
    [0, { z: 0, y: 0, pitch: 0, hp: 0, jaw: 0, fp: 0, ab1: 0, ab2: 0, rattle: 0, live: 0, glow: 0 }],
    [.40, { z: -.04, y: -.05, pitch: .10, hp: -.10, jaw: .1, fp: -.7, ab1: .55, ab2: .55, live: -.8, glow: .8 }],
    [.85, { z: -.08, y: -.04, pitch: .20, hp: -.26, jaw: .3, fp: -.9, ab1: 1.00, ab2: 1.05, rattle: .3, live: -.95, glow: 1.9 }], [1.0, { z: -.09, y: -.05, ab1: 1.02, ab2: .95, rattle: .5, glow: 2.6 }],
    [1.35, { z: .08, y: .01, pitch: .26, hp: -.34, jaw: .9, ab1: 1.22, ab2: 1.75, rattle: 0, glow: 2.2 }], [1.9, { z: .05, y: -.03, pitch: .18, jaw: .5, ab1: .95, ab2: 1.25, glow: .1 }],
    [2.45, { y: -.05, pitch: .04, hp: 0, jaw: .1, fp: -.2, ab1: .15, ab2: -.05, live: -.4, glow: -.35 }], [3, { z: 0, y: 0, pitch: 0, hp: 0, jaw: 0, fp: 0, ab1: 0, ab2: 0, live: 0, glow: 0 }]]),
  // once round on the spot, the heavy end coming last
  attack5: Clip.of(S, [
    [0, { y: 0, z: 0, pitch: 0, roll: 0, hy: 0, aby: 0, jaw: 0, fp: 0, spin: 0, live: 0, glow: 0, ...allW(0), ...front(0, 0, 0, 0), ...mid(0, 0, 0, 0), ...hind(0, 0, 0, 0) }],
    [.55, { y: -.07, pitch: .04, roll: .06, hy: .35, aby: .45, jaw: .4, fp: -.6, spin: -.38, live: -.8, glow: .7 }], [1.0, { y: -.09, roll: .08, hy: .50, aby: .60, jaw: .6, spin: -.50, glow: 1.0, ...allW(0) }],
    [1.18, { y: .02, roll: -.10, hy: .30, aby: -.35, spin: .7, ...front(1, .04, .05, 0), ...mid(1, .05, .06, 0), ...hind(1, .03, .05, 0) }], [1.95, { y: .03, roll: -.14, hy: .2, aby: -.65, spin: 5.3, ...front(1, .05, .05, 0), ...mid(1, .06, .05, 0), ...hind(1, .04, .04, 0) }],
    [2.22, { y: -.07, roll: .05, hy: 0, aby: .30, jaw: .2, spin: 6.283, glow: .2, ...front(0, 0, 0, 0), ...mid(0, 0, 0, 0), ...hind(0, 0, 0, 0) }], [2.5, { y: -.03, roll: 0, aby: -.08, live: -.3 }], [3, { y: 0, z: 0, pitch: 0, aby: 0, jaw: 0, fp: 0, spin: 6.283, live: 0, glow: 0 }]]),
  // up on four legs, and down with one spear of a foreleg and then the other
  attack6: Clip.of(S, [
    [0, { z: 0, y: 0, pitch: 0, roll: 0, yaw: 0, hp: 0, jaw: 0, fp: 0, ab1: 0, ab2: 0, live: 0, glow: 0, rattle: 0, ...front(0, 0, 0, 0), ...mid(0, 0, 0, 0) }],
    [.50, { z: -.10, y: .05, pitch: -.58, hp: .24, jaw: .6, fp: -.3, ab1: .36, ab2: .30, live: -.8, glow: .6, rattle: .5, ...front(1, .04, .40, .0), ...mid(0, 0, 0, 0) }],
    [.92, { z: -.14, y: .09, pitch: -.82, hp: .42, jaw: 1.1, fp: .1, ab1: .52, ab2: .42, glow: 1.2, rattle: 1, ...front(1, .08, .52, -.02) }], [1.0, { z: -.15, pitch: -.84 }],
    [1.16, { z: .10, y: .05, pitch: -.50, yaw: -.16, roll: -.16, hp: .30, rattle: 0, ab1: .30, w0: 1, x0: -.20, y0: .02, z0: .30, w1: 1, x1: .10, y1: .52, z1: -.02 }],
    [1.36, { z: .06, pitch: -.62, yaw: .05, roll: .05, x0: -.02, y0: .34, z0: .12, x1: .10, y1: .54, z1: .0 }],
    [1.60, { z: .18, y: .03, pitch: -.38, yaw: .18, roll: .16, hp: .22, jaw: .9, x0: .05, y0: .26, z0: .06, x1: -.20, y1: .02, z1: .32 }],
    [1.95, { z: .18, y: -.02, pitch: -.14, yaw: .10, roll: .06, hp: .10, jaw: .2, fp: -.4, ab1: .08, ab2: 0, glow: .2, x0: 0, y0: .06, z0: .08, w1: 1, x1: -.10, y1: .0, z1: .22 }],
    [2.30, { y: -.08, pitch: .06, yaw: 0, roll: 0, live: -.4, ...front(0, 0, 0, 0) }], [3, { z: 0, y: 0, pitch: 0, hp: 0, jaw: 0, fp: 0, ab1: 0, ab2: 0, live: 0, glow: 0 }]]),
  // flat and straight ahead with its jaws wide open, and a toss of the head at the end of it
  attack7: Clip.of(S, [
    [0, { z: 0, y: 0, pitch: 0, hp: 0, jaw: 0, fp: 0, ab1: 0, ab2: 0, live: 0, glow: 0, rattle: 0 }],
    [.35, { z: -.10, y: -.09, pitch: .04, hp: .12, jaw: .3, fp: -.9, ab2: .3, live: -.7, glow: .5 }], [.60, { z: -.16, y: -.11, jaw: .9, rattle: .8 }], [.78, { z: -.12, jaw: .5 }], [1.0, { z: -.18, y: -.12, pitch: .07, hp: .14, jaw: 1.2, fp: -1.1, ab1: -.1, ab2: .2, rattle: 1, glow: 1 }],
    [1.15, { z: .10, y: -.07, pitch: .05, hp: .04, rattle: .3 }], [1.70, { z: .12, y: -.06, pitch: .05, hp: .06, jaw: 1.15 }], [1.90, { z: .20, y: .03, pitch: -.34, hp: -.42, jaw: -.05, fp: -.3, ab2: -.3, ...front(.6, 0, .10, .06) }],
    [2.20, { z: .10, y: -.09, pitch: .10, hp: .12, jaw: .3, ab1: 0, ab2: 0, rattle: 0, live: -.5, ...front(0, 0, 0, 0) }], [3, { z: 0, y: 0, pitch: 0, hp: 0, jaw: 0, fp: 0, live: 0, glow: 0 }]]),
  // beats the blow aside with both forelegs
  parry: Clip.of(S, [
    [0, { z: 0, y: 0, pitch: 0, yaw: 0, roll: 0, hp: 0, jaw: 0, fp: 0, ab1: 0, ab2: 0, live: 0, glow: 0, ...front(0, 0, 0, 0) }], [.14, { z: -.10, y: .02, pitch: -.42, hp: .34, jaw: .1, fp: -.9, ab1: .22, live: -.8, ...front(1, -.24, .38, .02) }], [.34, { z: -.08, pitch: -.44, glow: .6, ...front(1, -.25, .40, .05) }],
    [.52, { z: .06, y: .02, pitch: -.36, roll: .16, yaw: -.12, hp: .05, jaw: 1.1, fp: -.2, ...front(1, .24, .34, .16) }], [.72, { z: .05, pitch: -.20, roll: .05, jaw: .7, ...front(1, .20, .18, .10) }], [1, { z: 0, y: 0, pitch: 0, yaw: 0, roll: 0, hp: 0, jaw: 0, fp: 0, ab1: 0, live: 0, glow: 0, ...front(0, 0, 0, 0) }]]),
  // springs aside, all six legs off the floor
  hop: Clip.of(S, [
    [0, { y: 0, pitch: 0, roll: 0, jaw: 0, fp: 0, ab2: 0, live: 0, ...allW(0), ...front(0, 0, 0, 0), ...mid(0, 0, 0, 0), ...hind(0, 0, 0, 0) }], [.08, { y: -.09, live: -1, fp: -.8, ...allW(0) }],
    [.22, { y: .02, pitch: -.14, roll: .42, jaw: .5, fp: -.5, ab2: .3, ...front(1, -.04, .08, -.04), ...mid(1, -.08, .09, 0), ...hind(1, -.04, .08, .05) }], [.50, { y: .02, pitch: -.04, roll: .20, ab2: .1, ...front(1, .04, .05, .04), ...mid(1, .02, .05, 0), ...hind(1, .03, .05, -.04) }],
    [.68, { y: -.11, pitch: .06, roll: -.12, jaw: .1, ab2: -.3, ...front(0, 0, 0, 0), ...mid(0, 0, 0, 0), ...hind(0, 0, 0, 0) }], [1, { y: 0, pitch: 0, roll: 0, jaw: 0, fp: 0, ab2: 0, live: 0 }]]),
  // lets go of the roof: on its back at first, turns over in the air, all legs spread for the floor
  leap: Clip.of(S, [
    [0, { y: 0, pitch: -.3, roll: 3.1, jaw: .2, fp: -.9, ab1: .2, ab2: .4, live: -1, glow: .8, rattle: .4, curl: .6, ...front(1, -.14, .04, -.12), ...mid(1, -.18, .04, 0), ...hind(1, -.14, .05, .16) }], [.22, { roll: 2.5, curl: .3, jaw: .6 }],
    [.55, { pitch: .10, roll: .2, jaw: 1, fp: .2, curl: 0, rattle: 1, ...front(1, .12, .20, .10), ...mid(1, .14, .24, 0), ...hind(1, .10, .22, -.10) }], [.85, { pitch: .04, roll: -.05, ab1: .05, ab2: .2, ...front(1, .08, -.06, .08), ...mid(1, .10, -.06, 0), ...hind(1, .08, -.06, -.06) }],
    [1, { y: 0, pitch: 0, roll: 0, jaw: .8, fp: -.3, glow: 1, rattle: .6, ...front(1, .06, -.03, .06), ...mid(1, .08, -.03, 0), ...hind(1, .06, -.03, -.04) }]]),
  land: Clip.of(S, [
    [0, { y: -.10, pitch: .06, jaw: .6, fp: -.7, ab1: -.1, ab2: -.5, live: -.9, glow: 1, rattle: .5, ...allW(0), ...front(0, .05, 0, .05), ...mid(0, .07, 0, 0), ...hind(0, .05, 0, -.03) }], [.25, { y: -.16, pitch: -.02, ab2: -.6 }], [.55, { y: .01, pitch: -.18, jaw: 1, fp: .1, ab2: .3, rattle: 1 }], [1, { y: 0, pitch: 0, jaw: 0, fp: 0, ab1: 0, ab2: 0, live: 0, glow: 0, rattle: 0, ...front(0, 0, 0, 0), ...mid(0, 0, 0, 0), ...hind(0, 0, 0, 0) }]]),
  // flat to the floor behind its crossed forelegs
  block: Clip.of(S, [
    [0, { y: 0, z: 0, pitch: 0, hp: 0, jaw: 0, fp: 0, ab1: 0, ab2: 0, live: 0, glow: 0, ...front(0, 0, 0, 0) }], [.13, { y: -.13, z: -.12, pitch: -.20, hp: .50, jaw: -.05, fp: -1.1, ab1: -.15, ab2: -.4, live: -.85, glow: -.4, ...front(1, -.25, .40, -.04) }],
    [.86, { y: -.135, z: -.12, pitch: -.18, hp: .52, jaw: -.05, fp: -1.1, ab1: -.15, ab2: -.4, live: -.8, glow: -.35, ...front(1, -.25, .40, -.04) }], [1, { y: 0, z: 0, pitch: 0, hp: 0, jaw: 0, fp: 0, ab1: 0, ab2: 0, live: 0, glow: 0, ...front(0, 0, 0, 0) }]]),
  taunt: Clip.of(S, [
    [0, { y: 0, z: 0, pitch: 0, hp: 0, jaw: 0, fp: 0, fy: 0, rattle: 0, ab1: 0, ab2: 0, glow: 0, ...front(0, 0, 0, 0) }],
    [.22, { y: .03, z: -.10, pitch: -.62, hp: .22, jaw: .9, fp: .15, fy: .45, rattle: .8, ab1: .35, ab2: .5, glow: 1.2, ...front(1, .10, .26, .06) }],
    [.40, { pitch: -.70, jaw: 1.1, rattle: 1, ...front(1, .16, .30, .02) }], [.72, { y: .03, z: -.10, pitch: -.66, hp: .26, jaw: 1, fp: .2, fy: .5, rattle: 1, ab1: .35, ab2: .5, glow: 1.4, ...front(1, .08, .27, .08) }],
    [1, { y: 0, z: 0, pitch: 0, hp: 0, jaw: 0, fp: 0, fy: 0, rattle: 0, ab1: 0, ab2: 0, glow: 0, ...front(0, 0, 0, 0) }]]),
  hit: Clip.of(S, [
    [0, { z: 0, y: 0, pitch: 0, roll: 0, yaw: 0, hp: 0, jaw: 0, fp: 0, ab2: 0, ...front(0, 0, 0, 0) }],
    [.16, { z: -.13, y: .03, pitch: -.30, roll: .22, yaw: .25, hp: -.35, jaw: .8, fp: -.9, ab2: -.6, glow: 1.2, ...front(1, .04, .12, .03) }],
    [.45, { z: -.08, y: -.08, pitch: .05, roll: -.08, yaw: .10, hp: .15, jaw: .2, fp: -.6, ab2: -.2, ...front(0, 0, 0, 0) }], [1, { z: 0, y: 0, pitch: 0, roll: 0, yaw: 0, hp: 0, jaw: 0, fp: 0, ab2: 0, glow: 0 }]]),
  stagger: Clip.of(S, [
    [0, { y: 0, pitch: 0, roll: 0, hp: 0, jaw: 0, fp: 0, ab1: 0, ab2: 0, live: 0, glow: 0, curl: 0, ...allW(0), ...front(0, 0, 0, 0), ...mid(0, 0, 0, 0), ...hind(0, 0, 0, 0) }],
    [.06, { y: .10, pitch: -.45, roll: 1.0, ...allW(1) }], [.14, { y: -.02, pitch: -.12, roll: 2.7, jaw: .9 }],
    [.19, { y: -.115, pitch: .05, roll: 3.30, hp: -.3, jaw: .6, fp: -.6, ab1: .1, ab2: .18, live: -1, glow: 1.6, curl: 1, ...front(1, -.13, .04, -.16), ...mid(1, -.18, .04, .0), ...hind(1, -.14, .05, .18) }],
    [.25, { y: -.135, roll: 3.08 }], [.78, { y: -.135, pitch: 0, roll: 3.14, hp: -.3, jaw: .4, glow: 1.6, curl: 1, ...allW(1), ...front(1, -.13, .04, -.16), ...mid(1, -.18, .04, .0), ...hind(1, -.14, .05, .18) }],
    [.84, { y: -.12, roll: 2.85, curl: .4 }], [.91, { y: .03, pitch: -.15, roll: 1.1, ab1: 0, ab2: -.2, ...front(1, .02, .04, 0), ...mid(1, .02, .02, 0), ...hind(1, .02, .04, 0) }],
    [.96, { y: -.06, pitch: .04, roll: -.05, curl: 0, ...allW(0) }], [1, { y: 0, pitch: 0, roll: 0, hp: 0, jaw: 0, fp: 0, ab1: 0, ab2: 0, live: 0, glow: 0, curl: 0, ...front(0, 0, 0, 0), ...mid(0, 0, 0, 0), ...hind(0, 0, 0, 0) }]]),
  // both forelegs up against the thing above it, snapping
  swat: Clip.of(S, [
    [0, { y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, hp: 0, hy: 0, hr: 0, jaw: 0, fp: 0, ab2: 0, rattle: 0, live: 0, glow: 0, ...front(0, 0, 0, 0) }], [.10, { y: -.07, z: -.05, pitch: -.08, hp: .30, hr: .2, jaw: .2, fp: -1, rattle: .6, live: -.7, glow: .8, ...front(1, -.04, .20, .0) }], [.20, { hp: -.15, hr: -.2, jaw: 1, pitch: -.16, ...front(1, .04, .30, .04) }], [.30, { hp: .28, hr: .2, jaw: .1, pitch: -.06, ...front(1, -.06, .22, .0) }], [.42, { hp: 0, hr: 0, jaw: .8 }],
    [.56, { y: -.08, z: -.08, pitch: -.10, yaw: .16, jaw: .5, ab2: .3, ...front(1, .06, .18, -.02) }], [.70, { y: .03, z: .08, pitch: -.52, yaw: -.10, hp: -.1, jaw: 1.2, rattle: 1, ...front(1, -.10, .44, .14) }], [.84, { y: -.06, pitch: -.1, jaw: .1, ...front(.5, 0, .08, .04) }], [1, { y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, hp: 0, hy: 0, hr: 0, jaw: 0, fp: 0, ab2: 0, rattle: 0, live: 0, glow: 0, ...front(0, 0, 0, 0) }]]),
  // clean off the floor, in somebody's teeth: legs going all ways, then drawn in
  dragged: Clip.of(S, [
    [0, { y: 0, pitch: 0, roll: 0, hp: 0, jaw: 0, fp: 0, ab1: 0, ab2: 0, aby: 0, live: 0, glow: 0, curl: 0, rattle: 0, ...allW(0), ...front(0, 0, 0, 0), ...mid(0, 0, 0, 0), ...hind(0, 0, 0, 0) }],
    [.06, { y: .05, pitch: -.20, jaw: 1.1, fp: -.5, ab2: .4, live: -1, glow: 1.4, rattle: .6, ...front(1, .10, .12, .08), ...mid(1, .08, -.02, 0), ...hind(1, .06, .10, -.10) }], [.18, { roll: .35, pitch: -.35, aby: .3, ...front(1, -.10, -.04, .02), ...mid(1, .10, .14, .05), ...hind(1, -.06, -.02, -.16) }],
    [.32, { roll: -.35, aby: -.3, jaw: .6, ...front(1, .12, .14, .06), ...mid(1, -.08, -.02, -.05), ...hind(1, .08, .12, -.06) }], [.46, { roll: .35, aby: .3, jaw: 1, rattle: .9, ...front(1, -.10, -.02, .0), ...mid(1, .10, .12, .05), ...hind(1, -.06, .0, -.14) }],
    [.62, { roll: -.30, aby: -.35, jaw: .5, curl: .3, rattle: .3, ...front(1, -.04, .04, -.06), ...mid(1, -.06, .03, .0), ...hind(1, -.02, .06, -.02) }], [1, { y: .05, pitch: -.30, roll: .15, aby: .2, jaw: .3, rattle: 0, curl: 1, glow: -.3, ...front(1, -.13, .0, -.14), ...mid(1, -.16, .0, .0), ...hind(1, -.12, .02, .14) }]]),
  death: Clip.of(S, [
    [0, { z: 0, y: 0, pitch: 0, roll: 0, yaw: 0, hp: 0, jaw: 0, fp: 0, ab1: 0, ab2: 0, live: 0, glow: 0, curl: 0, ...allW(0), ...front(0, 0, 0, 0), ...mid(0, 0, 0, 0), ...hind(0, 0, 0, 0) }],
    [.10, { z: -.08, y: .07, pitch: -.65, roll: .3, hp: -.5, jaw: 1.2, fp: .4, ab2: .6, glow: 2.2, ...front(1, .10, .26, .05) }],
    [.26, { z: -.16, y: .06, pitch: -.55, roll: 1.5, hp: -.4, ...allW(1), ...mid(1, .0, .12, 0), ...hind(1, 0, .10, 0) }],
    [.42, { y: -.115, pitch: -.02, roll: 2.95, yaw: .35, jaw: .7, ab2: .2, live: -1, glow: .8 }], [.48, { y: -.09, roll: 2.80 }],
    [.56, { y: -.135, roll: 2.93, hp: -.35, fp: -.3, curl: .3, ...front(1, -.10, .02, -.12), ...mid(1, -.14, .02, .0), ...hind(1, -.10, .03, .14) }],
    [.80, { curl: .1, glow: .1, ...front(1, -.25, .10, -.22), ...mid(1, -.36, .09, .0), ...hind(1, -.27, .10, .24) }],
    [1, { z: -.16, y: -.14, pitch: 0, roll: 2.95, yaw: .35, hp: -.42, jaw: .35, fp: -.45, ab1: .1, ab2: .22, live: -1, glow: -.94, curl: 0, ...front(1, -.27, .13, -.24), ...mid(1, -.39, .12, .0), ...hind(1, -.29, .13, .26) }]]),
  emerge: Clip.of(S, [
    [0, { z: -.10, y: -.78, pitch: -1.35, roll: 0, hp: .4, jaw: 0, fp: -.9, ab1: 0, ab2: -.3, live: -1, glow: -.5, ...front(1, -.12, -.10, -.22), ...mid(1, -.22, -.05, -.05), ...hind(1, -.18, .0, .12) }],
    [.14, { y: -.62, roll: .10, ...front(1, -.10, .10, -.10) }], [.26, { y: -.50, pitch: -1.30, roll: -.08, hp: .25, fp: .1, ...front(1, -.02, .02, -.06) }],
    [.40, { y: -.44, pitch: -1.15, roll: .12, hp: -.1, fp: .3, w0: 0, w1: 0, x0: 0, x1: 0, y0: 0, y1: 0, z0: 0, z1: 0 }],
    [.60, { z: -.02, y: -.14, pitch: -.85, roll: -.10, hp: .35, jaw: .7, fp: -.2, ab1: -.2, glow: .2, ...mid(1, -.10, .05, .05) }], [.72, { z: .06, y: -.02, pitch: -.38, roll: .05, jaw: 1, ...mid(0, 0, 0, 0), ...hind(1, -.08, .04, .05) }],
    [.84, { z: .04, y: -.07, pitch: .10, hp: .05, jaw: .2, fp: .3, ab1: .1, ab2: .3, glow: .9, ...hind(0, 0, 0, 0) }], [.92, { y: .02, pitch: -.04 }], [1, { z: 0, y: 0, pitch: 0, roll: 0, hp: 0, jaw: 0, fp: 0, ab1: 0, ab2: 0, live: 0, glow: 0 }]]),
};

const FLIPS = /^(attack[356]|parry)$/;

export function createSkittererAnimator(root: Object3D): Animator {
  const rig = new Rig(root), mats = ownMaterials(root), m = new Motion(S.count), feet = new Feet(HOME, [0, .5, .5, 0, 0, .5]), P = new Float32Array(3), SL = new Float32Array(2);
  const body = rig.i('body'), ab1 = rig.i('abdomen1'), ab2 = rig.i('abdomen2'), head = rig.i('head'), up = rig.i('jaw_up'), lo = rig.i('jaw_lo'), crest = [rig.i('crest1'), rig.i('crest2'), rig.i('crest3')], growth = rig.i('growth');
  const legs: { hip: number; limb: Limb; side: number; row: number }[] = [];
  for (const k of ['f', 'm', 'h']) for (const s of ['l', 'r']) { const i = legs.length, h = HOME[i]; legs.push({ hip: rig.i(`leg_${k}1_${s}`), limb: new Limb(rig, rig.i(`leg_${k}2_${s}`), rig.i(`leg_${k}3_${s}`), h[0], .004, h[2]), side: s === 'l' ? 1 : -1, row: 'fmh'.indexOf(k) }); }
  const frond = ['l', 'r'].map((s) => { const k = s === 'l' ? 1 : -1; return { side: k, a: rig.i('frond1_' + s), t2: new Trail(rig, rig.i('frond2_' + s), .05 * k, .085, .08, 3.4, .32), t3: new Trail(rig, rig.i('frond3_' + s), .093 * k, -.005, .23, 2.6, .28) }; });
  const gait: Gait = { duty: .56, stride: .4, lift: .07, settle: .11, slack: .075 }, seed = Math.random() * 100; let time = seed, lean = 0, turn = 0, lastSpeed = 0, slopeP = 0, slopeR = 0, dir = 1, was = '', wasPh = 0, met = false; m.round = [S.spin];

  return {
    root,
    update(rawDt: number, v: ActorView): void {
      const dt = clamp(rawDt, 0, .1), k = root.scale.x || 1; time += dt; const dead = v.mode === 'dead', act = dead ? 'death' : v.action, ph = dead && v.action !== 'death' ? 1 : v.phase, clip = SK[act], T = m.target;
      if (act === 'hit' && (was !== act || ph < wasPh - .5)) dir = Math.random() < .5 ? -1 : 1; was = act; wasPh = ph;
      m.begin(); if (clip) clip.add(T, ph); if (act === 'hit') { T[S.yaw] *= dir; T[S.roll] *= dir; }
      if (!met) { met = true; individual(mats, 'skitterer_body', v); } const breed = Math.round(v.extra.guise ?? 0); for (const b of crest) rig.s[b] = breed === 1 ? 1 : .0001; rig.s[growth] = breed === 2 ? 1 : .0001;
      if (act === 'hop') { const way = v.extra.way ?? 0; T[S.roll] *= -way; if (!way) T[S.pitch] = T[S.pitch] * 2.6; } else if (v.extra.flip && FLIPS.test(act)) { for (const i of [S.yaw, S.roll, S.hy, S.aby, S.spin]) T[i] *= -1; for (const i of [S.w0, S.x0, S.y0, S.z0]) { const t = T[i]; T[i] = T[i + 1]; T[i + 1] = t; } }
      m.resolve(dt, act, ph, act === 'hit' ? 26 : act === 'hop' ? 30 : act ? 17 : 11, act === 'emerge');
      const c = m.v, spin = c[S.spin], jolt = v.extra.jolt ?? 0; v.yaw += spin; root.rotation.y = spin; const live = clamp(1 + c[S.live]), sp = v.speed, run = smooth(.3, 4, sp), calm = live * (1 - run);
      // ---- feet
      gait.stride = clamp(.20 + sp * .10, .24, .78); gait.duty = lerp(.62, .50, run); gait.lift = lerp(.05, .085, run); feet.frame(v, k); feet.update(dt, v, gait, v.mode === 'air');
      // ---- body
      const acc = dt > 0 ? clamp((sp - lastSpeed) / dt, -25, 25) : 0; lastSpeed = sp; lean += (clamp(-acc * .012, -.22, .22) - lean) * ease(dt, .08); turn += (clamp(v.turnRate, -4, 4) - turn) * ease(dt, .07);
      slope(SL, v); slopeP += (SL[0] * .85 - slopeP) * ease(dt, .12); slopeR += (SL[1] * .85 - slopeR) * ease(dt, .12);
      const beat = feet.cycle * 12.566, ts = time * lerp(1.7, 3.4, v.alert), jx = twitch(ts, 1), jy = twitch(ts * .8, 2), jr = twitch(ts * 1.3, 3), dip = v.crouch ? -.07 : 0;
      rig.reset();
      rig.move(body, c[S.x] + jx * .010 * calm, c[S.y] + dip * live + jy * .012 * calm + Math.abs(Math.sin(beat * .5)) * .012 * run * live - .02 * run * live, c[S.z] + twitch(ts * .9, 4) * .010 * calm - jolt * .07);
      rig.rot(body, c[S.pitch] + (lean + slopeP) * live + Math.sin(beat) * .035 * run * live + twitch(ts * .7, 5) * .035 * calm, c[S.yaw] + jx * .06 * calm + turn * .03 * live, c[S.roll] + (slopeR - turn * .045 + Math.sin(beat * .5) * .05 * run + jr * .03 * calm) * live);
      const breathe = Math.sin(time * 3.1) * .5 + .5, wag = Math.sin(beat * .5 + 1) * .10 * run;
      rig.rot(ab1, c[S.ab1] + .03 * breathe * live, c[S.aby] + wag * live - turn * .04, 0); rig.rot(ab2, c[S.ab2] + (.06 * breathe - .10 * run) * live, wag * 1.4 * live, 0);
      rig.s[ab2] = 1 + .018 * breathe * live + .05 * clamp(c[S.glow]) * (.5 + .5 * Math.sin(time * 17));
      // ---- head: eyeless, so it tastes the air in quick darts instead of tracking smoothly
      let ly = 0, lp = 0; if (v.look) { const dx = v.look.x - v.x, dz = v.look.z - v.z, cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), lx = dx * cy - dz * sy, lz = dx * sy + dz * cy; ly = clamp(Math.atan2(lx, Math.max(lz, .05)), -.6, .6); lp = clamp(-Math.atan2(v.look.y - v.y - .3, Math.hypot(lx, lz) + .2), -.4, .4); }
      rig.rot(head, c[S.hp] + (lp * .6 + twitch(ts * 1.1, 6) * .10 * (1 - run * .6)) * live, c[S.hy] + (ly * .8 + twitch(ts * .9, 7) * .20 * (1 - run * .7)) * live, c[S.hr] + jr * .10 * calm);
      const chew = Math.max(0, twitch(time * 5, 8)) * .22 * live * (1 - .5 * run), rat = c[S.rattle], jaw = c[S.jaw] + chew + rat * Math.sin(time * 47) * .10; rig.rot(up, -jaw * .62, 0, 0); rig.rot(lo, jaw * .58, 0, 0);
      rig.fkAll();
      for (let i = 0; i < 2; i++) {
        const f = frond[i], sw = twitch(ts * 1.4, 20 + i) * .22 * live, shake = rat * Math.sin(time * 58 + i * 1.3) * .16; rig.rot(f.a, -c[S.fp] * .9 + sw + .45 * run * live * 0 - .35 * run * live + shake * .5, (c[S.fy] * .6 + twitch(ts, 24 + i) * .12 * live) * f.side, -(c[S.fy] * .5 + shake) * f.side);
        f.t2.update(dt, v, k); f.t3.update(dt, v, k);
      }
      // ---- legs
      const bp = body * 3, kick = c[S.curl], flip = smooth(.7, 1.6, Math.abs(c[S.roll]));   // legs stay with the body while it is overturned
      for (let i = 0; i < 6; i++) {
        const l = legs[i], w = Math.max(clamp(c[S.w0 + i]), flip), a = i * 3; let x = feet.pos[a], y = feet.pos[a + 1], z = feet.pos[a + 2];
        if (w > .001) {
          const jit = kick * .075, bx = HOME[i][0] + (c[S.x0 + i] + jit * Math.sin(time * 23 + i * 2.1)) * l.side - rig.rest[bp], by = c[S.y0 + i] + jit * 1.3 * Math.sin(time * 19 + i * 1.7) - rig.rest[bp + 1], bz = HOME[i][2] + c[S.z0 + i] + jit * Math.cos(time * 27 + i) - rig.rest[bp + 2];
          qrot(P, 0, rig.mq, body * 4, bx, by, bz); P[0] += rig.mp[bp]; P[1] += rig.mp[bp + 1]; P[2] += rig.mp[bp + 2]; x = lerp(x, P[0], w); y = lerp(y, P[1], w); z = lerp(z, P[2], w); if (w > .6) feet.anchor(i, x, z);
        }
        rig.fk(l.hip); rig.fk(l.limb.a); qrot(P, 0, rig.mq, body * 4, l.side * .75, 1, (1 - l.row) * .22); l.limb.solve(x, y, z, P[0], P[1], P[2]);
      }
      rig.apply();
      const low = v.hp < .35 ? .75 + .25 * Math.sin(time * 13) : 1; glow(mats.get('skitterer_body'), Math.max(0, (.72 + .28 * Math.sin(time * 2.3) * live + c[S.glow] * .7) * low * (v.extra.glow ?? 1)) * (act === 'death' ? Math.max(.03, 1 + Math.min(0, c[S.glow])) : 1));
      glow(mats.get('skitterer_frond'), 1 + Math.max(0, c[S.rattle]) * 5); v.yaw -= spin;
    },
  };
}
