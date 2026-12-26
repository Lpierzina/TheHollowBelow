/**
 * Spring-bone simulation for cloak_*, coat_* and hair* chains.
 *
 * Particles live in world space (so root motion produces inertia for free) and are integrated in small sub-steps; every chain is
 * re-projected from its anchor outwards, which makes it inextensible and unconditionally stable. Forces: gravity, air drag against the
 * wind, a soft pull towards the modelled rest shape and a cone limit around it; collisions: capsules on thighs, calves and torso, plus the
 * ground plane. Usage: pose the skeleton (and move the root) first, then call update().
 */
import { Quaternion, Vector3, type Object3D } from 'three';
import { len2, len3 } from './human_math.ts';

export interface ClothOpts {
  /** Wind velocity in m/s, world space. */
  windX?: number; windY?: number; windZ?: number;
  /** World height of the floor under the character. */
  groundY?: number;
}
export interface ClothSim {
  readonly active: boolean;
  update(dt: number, opts?: ClothOpts): void;
  reset(): void;
}

/** stiff: pull towards the rest shape (1/s^2); drag against the air, damp: internal friction (1/s); cone: limit around the rest direction, bend: limit between segments (rad). */
interface Kind { stiff: number; drag: number; damp: number; gravity: number; cone: number; bend: number; radius: number }
const KINDS: [RegExp, Kind][] = [
  [/^cloak_/, { stiff: 14, drag: 2.2, damp: 4.5, gravity: 9.8, cone: 1.2, bend: 0.5, radius: 0.02 }],
  [/^coat_/, { stiff: 70, drag: 2.0, damp: 7, gravity: 9, cone: 0.9, bend: 0.55, radius: 0.015 }],
  [/^hair/, { stiff: 150, drag: 2.0, damp: 7, gravity: 7, cone: 0.7, bend: 0.5, radius: 0.02 }],
];

interface Chain {
  name: string; kind: Kind; parent: Object3D; bones: Object3D[]; n: number;
  /** Rest: local offset of the first bone in the parent, local rest quaternions, segment lengths. */
  restQ: Quaternion[]; restP: Vector3[]; len: Float64Array;
  /** n + 1 particles (0 = anchor): position and velocity. */
  p: Float64Array; vel: Float64Array;
  phase: number; side: Chain | null;
  gap: Float64Array;
}
/** Capsule between two bones, radius in metres at scale 1. */
interface Capsule { a: Object3D; b: Object3D; r0: number; r1: number; w: Float64Array }

const H = 1 / 75, MAX_STEPS = 7, TELEPORT = 1.2, VMAX = 11;

export function createClothSim(root: Object3D): ClothSim {
  const groups = new Map<string, Object3D[]>();
  root.traverse((b) => { const m = /^((?:cloak|coat)_[a-z_]+|hair)(\d)$/.exec(b.name); if (m) { const l = groups.get(m[1]) ?? []; l[Number(m[2]) - 1] = b; groups.set(m[1], l); } });
  const chains: Chain[] = [];
  for (const [name, list] of groups) {
    const bones = list.filter(Boolean), n = bones.length; if (!n || !bones[0].parent) continue;
    const len = new Float64Array(n); for (let i = 0; i < n; i++) len[i] = i + 1 < n ? bones[i + 1].position.length() : (n > 1 ? bones[n - 1].position.length() : 0.12);
    chains.push({ name, kind: KINDS.find((k) => k[0].test(name))![1], parent: bones[0].parent, bones, n, restQ: bones.map((b) => b.quaternion.clone()), restP: bones.map((b) => b.position.clone()), len, p: new Float64Array((n + 1) * 3), vel: new Float64Array((n + 1) * 3), phase: chains.length * 0.9, side: null, gap: new Float64Array(n + 1) });
  }
  const by = (n: string) => chains.find((c) => c.name === n) ?? null;
  for (const [a, b] of [['cloak_l', 'cloak_c'], ['cloak_r', 'cloak_c'], ['coat_b_l', 'coat_b_r'], ['coat_f_l', 'coat_f_r']]) { const c = by(a); if (c) c.side = by(b); }
  const g = (n: string) => root.getObjectByName(n);
  const caps: Capsule[] = [];
  const cap = (a: string, b: string, r0: number, r1: number) => { const x = g(a), y = g(b); if (x && y) caps.push({ a: x, b: y, r0, r1, w: new Float64Array(6) }); };
  cap('thigh_l', 'calf_l', 0.095, 0.07); cap('thigh_r', 'calf_r', 0.095, 0.07); cap('calf_l', 'foot_l', 0.07, 0.055); cap('calf_r', 'foot_r', 0.07, 0.055);
  cap('hips', 'chest', 0.125, 0.13); cap('chest', 'neck', 0.13, 0.07); cap('upperarm_l', 'forearm_l', 0.055, 0.045); cap('upperarm_r', 'forearm_r', 0.055, 0.045);
  const parents = [...new Set(chains.map((c) => c.parent))];

  const pq = new Quaternion(), wq = new Quaternion(), dq = new Quaternion(), lq = new Quaternion(), pp = new Vector3(), ps = new Vector3(), v = new Vector3(), d = new Vector3();
  let fresh = true; const none: ClothOpts = {};
  /** scale, time, ground height: kept in a typed array so that updating them never boxes numbers. */
  const st = new Float64Array(3); st[0] = 1;

  /** World anchor and the rest-shape particle positions of a chain, given the current parent pose. */
  const rest = new Float64Array(3 * 8);
  function shape(c: Chain): void {
    c.parent.matrixWorld.decompose(pp, pq, ps); wq.copy(pq); v.copy(c.restP[0]).multiply(ps).applyQuaternion(pq).add(pp);
    rest[0] = v.x; rest[1] = v.y; rest[2] = v.z;
    for (let i = 0; i < c.n; i++) { wq.multiply(c.restQ[i]); d.set(0, c.len[i] * st[0], 0).applyQuaternion(wq); v.add(d); rest[i * 3 + 3] = v.x; rest[i * 3 + 4] = v.y; rest[i * 3 + 5] = v.z; }
  }

  function collide(p: Float64Array, k: number, K: Kind): void {
    const scale = st[0], ground = st[2], rad = K.radius * scale;
    for (let n = 0; n < caps.length; n++) {
      const c = caps[n], w = c.w, ax = w[0], ay = w[1], az = w[2], bx = w[3] - ax, by = w[4] - ay, bz = w[5] - az;
      const t0 = ((p[k] - ax) * bx + (p[k + 1] - ay) * by + (p[k + 2] - az) * bz) / (bx * bx + by * by + bz * bz + 1e-9), t = t0 < 0 ? 0 : t0 > 1 ? 1 : t0;
      const dx = p[k] - ax - bx * t, dy = p[k + 1] - ay - by * t, dz = p[k + 2] - az - bz * t, r = (c.r0 + (c.r1 - c.r0) * t) * scale + rad, l = dx * dx + dy * dy + dz * dz;
      if (l < r * r && l > 1e-10) { const m = Math.sqrt(l), q = (r - m) / m; p[k] += dx * q; p[k + 1] += dy * q; p[k + 2] += dz * q; }
    }
    if (p[k + 1] < ground + rad) p[k + 1] = ground + rad;
  }

  function reset(): void { fresh = true; }

  function update(dt: number, opts: ClothOpts = none): void {
    if (!chains.length || !(dt > 0)) return;
    root.getWorldScale(ps); const scale = (st[0] = ps.y);
    for (const p of parents) p.updateWorldMatrix(true, false);
    for (const c of caps) {
      c.a.updateWorldMatrix(true, false); c.b.updateWorldMatrix(true, false); const a = c.a.matrixWorld.elements, b = c.b.matrixWorld.elements;
      c.w[0] = a[12]; c.w[1] = a[13]; c.w[2] = a[14]; c.w[3] = b[12]; c.w[4] = b[13]; c.w[5] = b[14];
    }
    st[2] = opts.groundY ?? -1e9; const ux = opts.windX ?? 0, wy = opts.windY ?? 0, uz = opts.windZ ?? 0; const time = (st[1] = (st[1] + dt) % 1000);
    // a long frame (stall, tab switch) is simulated as a short one
    const steps = Math.min(MAX_STEPS, Math.ceil(dt / H)), h = Math.min(dt, MAX_STEPS * H) / steps;
    const skip = 1 - Math.min(1, (h * steps) / dt); // share of a long frame that is not simulated: the cloth is simply carried along
    for (const c of chains) {
      shape(c); const { p, vel, n } = c;
      let mx = rest[0] - p[0], my = rest[1] - p[1], mz = rest[2] - p[2];
      if (fresh || !(mx * mx + my * my + mz * mz < TELEPORT * TELEPORT)) { for (let i = 0; i < (n + 1) * 3; i++) { p[i] = rest[i]; vel[i] = 0; } mx = my = mz = 0; }
      else if (skip > 0) { const x = mx * skip, y = my * skip, z = mz * skip; for (let i = 0; i <= n; i++) { p[i * 3] += x; p[i * 3 + 1] += y; p[i * 3 + 2] += z; } mx -= x; my -= y; mz -= z; }
      for (let s = 0; s < steps; s++) {
        const f = 1 - (s + 1) / steps; // the anchor glides through the frame
        p[0] = rest[0] - mx * f; p[1] = rest[1] - my * f; p[2] = rest[2] - mz * f;
        const K = c.kind, dr = Math.exp(-K.drag * h), dm = 1 - Math.exp(-K.damp * h), avx = mx / (steps * h), avy = my / (steps * h), avz = mz / (steps * h);
        // turbulence grows with the relative air speed
        const air = Math.min(len2(ux - avx, uz - avz), 8), tb = 0.16 * air, ph = c.phase, wx = ux + tb * Math.sin(time * 5.1 + ph), wz = uz + tb * Math.sin(time * 4.3 + ph * 1.7);
        vel[0] = avx; vel[1] = avy; vel[2] = avz;
        for (let i = 1; i <= n; i++) {
          const k = i * 3, j = k - 3, L = c.len[i - 1] * scale, ks = K.stiff * (i === 1 ? 2.2 : i === 2 ? 1.2 : 0.8) * h * h, s1 = ks / (1 + ks), ox = p[k], oy = p[k + 1], oz = p[k + 2];
          vel[k] += (vel[j] - vel[k]) * dm; vel[k + 1] += (vel[j + 1] - vel[k + 1]) * dm; vel[k + 2] += (vel[j + 2] - vel[k + 2]) * dm;
          p[k] += (wx + (vel[k] - wx) * dr) * h; p[k + 1] += (wy + (vel[k + 1] - wy) * dr - K.gravity * h) * h; p[k + 2] += (wz + (vel[k + 2] - wz) * dr) * h;
          // rest direction of this segment, carried by the parent pose
          const rx = rest[k] - rest[j], ry = rest[k + 1] - rest[j + 1], rz = rest[k + 2] - rest[j + 2];
          p[k] += (p[j] + rx - p[k]) * s1; p[k + 1] += (p[j + 1] + ry - p[k + 1]) * s1; p[k + 2] += (p[j + 2] + rz - p[k + 2]) * s1;
          collide(p, k, K);
          let dx = p[k] - p[j], dy = p[k + 1] - p[j + 1], dz = p[k + 2] - p[j + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= l; dy /= l; dz /= l;
          // cone limit around the rest direction
          const cs = (dx * rx + dy * ry + dz * rz) / L, cl = Math.cos(K.cone + i * 0.12);
          if (cs < cl) {
            let tx = dx - (rx / L) * cs, ty = dy - (ry / L) * cs, tz = dz - (rz / L) * cs; const tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1, sn = Math.sqrt(1 - cl * cl); tx /= tl; ty /= tl; tz /= tl;
            dx = (rx / L) * cl + tx * sn; dy = (ry / L) * cl + ty * sn; dz = (rz / L) * cl + tz * sn;
          }
          if (i > 1) { // no sharp creases: limited bend against the previous segment
            const Lp = c.len[i - 2] * scale, bx = (p[j] - p[j - 3]) / Lp, by = (p[j + 1] - p[j - 2]) / Lp, bz = (p[j + 2] - p[j - 1]) / Lp, cb = dx * bx + dy * by + dz * bz, lim = Math.cos(K.bend);
            if (cb < lim) { let tx = dx - bx * cb, ty = dy - by * cb, tz = dz - bz * cb; const tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1, sn = Math.sin(K.bend); tx /= tl; ty /= tl; tz /= tl; dx = bx * lim + tx * sn; dy = by * lim + ty * sn; dz = bz * lim + tz * sn; }
          }
          p[k] = p[j] + dx * L; p[k + 1] = p[j + 1] + dy * L; p[k + 2] = p[j + 2] + dz * L;
          const qx = (p[k] - ox) / h, qy = (p[k + 1] - oy) / h, qz = (p[k + 2] - oz) / h, u = Math.sqrt(qx * qx + qy * qy + qz * qz), m = u > VMAX ? VMAX / u : 1;
          vel[k] = qx * m; vel[k + 1] = qy * m; vel[k + 2] = qz * m;
        }
      }
      // sheets stay together: neighbouring chains keep at least part of their rest spacing
      const q = c.side; if (q && !fresh) for (let i = 1; i <= Math.min(n, q.n); i++) {
        const k = i * 3, dx = p[k] - q.p[k], dy = p[k + 1] - q.p[k + 1], dz = p[k + 2] - q.p[k + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1, want = c.gap[i] || (c.gap[i] = l);
        const e = l < want * 0.75 ? want * 0.75 - l : l > want * 1.5 ? want * 1.5 - l : 0;
        if (e) { const a = (e * 0.35) / l; p[k] += dx * a; p[k + 1] += dy * a; p[k + 2] += dz * a; }
      }
      // bones: swing each rest frame so that +Y follows the particles
      c.parent.matrixWorld.decompose(pp, pq, ps);
      for (let i = 0; i < n; i++) {
        const k = i * 3; wq.copy(pq).multiply(c.restQ[i]); const x = wq.x, y = wq.y, z = wq.z, w = wq.w, ax = 2 * (x * y - z * w), ay = 1 - 2 * (x * x + z * z), az = 2 * (y * z + x * w); // +Y axis of the rest frame
        let ex = p[k + 3] - p[k], ey = p[k + 4] - p[k + 1], ez = p[k + 5] - p[k + 2]; const l = Math.sqrt(ex * ex + ey * ey + ez * ez); if (l > 1e-6) {
          ex /= l; ey /= l; ez /= l; const r = 1 + ax * ex + ay * ey + az * ez; if (r > 1e-5) { dq.set(ay * ez - az * ey, az * ex - ax * ez, ax * ey - ay * ex, r).normalize(); wq.premultiply(dq); }
        }
        lq.copy(pq).invert().multiply(wq); c.bones[i].quaternion.copy(lq); pq.copy(wq);
      }
    }
    if (fresh) for (const c of chains) if (c.side) for (let i = 1; i <= Math.min(c.n, c.side.n); i++) { const k = i * 3; c.gap[i] = len3(c.p[k] - c.side.p[k], c.p[k + 1] - c.side.p[k + 1], c.p[k + 2] - c.side.p[k + 2]); }
    fresh = false;
  }
  return { active: chains.length > 0, update, reset };
}
