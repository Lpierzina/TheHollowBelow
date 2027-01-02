/**
 * Spring-bone simulation for cloak_*, coat_*, hair* and braid* chains.
 *
 * Particles live in world space (so root motion produces inertia for free) and are integrated in small sub-steps; every chain is
 * re-projected from its anchor outwards, which makes it inextensible and unconditionally stable. Forces: gravity, air drag against the
 * wind, a soft pull towards the modelled rest shape and a cone limit around it. Collisions have the last word: the body's real outline
 * (cloth_body.ts) against points along the chains and between neighbouring ones, arms as capsules, and the ground.
 * Usage: pose the skeleton (and move the root) first, then call update().
 */
import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { bodyUnder, radius, top, type Body, type BodyPart } from './cloth_body.ts';
import { len2 } from './human_math.ts';

export interface ClothOpts {
  /** Wind velocity in m/s, world space. */
  windX?: number; windY?: number; windZ?: number;
  /** World height of the floor under the character. */
  groundY?: number;
  /** What throws a braid about, m/s², world space. */ fling?: [number, number, number];
}
export interface ClothSim {
  readonly active: boolean;
  update(dt: number, opts?: ClothOpts): void;
  reset(): void;
}

/** stiff: pull towards the rest shape (1/s^2); drag against the air, damp: internal friction (1/s); cone: limit around the rest direction, bend: limit between segments (rad). */
interface Kind { stiff: number; drag: number; damp: number; gravity: number; cone: number; bend: number; radius: number; /** Distance the chain keeps from the body unless it was modelled closer. */ gap: number; /** How deep it may lie where it was modelled inside the body's rounded outline. */ sink: number; /** Hangs in wide sheets, so the cloth between the strands is checked as well. */ wide: boolean }
const KINDS: [RegExp, Kind][] = [
  [/^cloak_/, { stiff: 14, drag: 2.2, damp: 4.5, gravity: 9.8, cone: 1.2, bend: 0.5, radius: 0.02, gap: 0.045, sink: -0.02, wide: true }],
  // front flaps lie on the thighs: they may lift with a knee but not flip over
  [/^coat_f/, { stiff: 110, drag: 1.4, damp: 11, gravity: 12, cone: 0.62, bend: 0.4, radius: 0.015, gap: 0.02, sink: -1, wide: false }],
  [/^coat_/, { stiff: 70, drag: 2.0, damp: 7, gravity: 9, cone: 0.9, bend: 0.55, radius: 0.015, gap: 0.02, sink: -1, wide: false }],
  // a rope of hair with an iron ball at the end of it
  [/^braid/, { stiff: 60, drag: 1, damp: 10, gravity: 20, cone: 0.75, bend: 0.5, radius: 0.03, gap: 0.04, sink: -1, wide: false }],
  [/^hair_/, { stiff: 60, drag: 1.4, damp: 5, gravity: 9, cone: 0.95, bend: 0.6, radius: 0.02, gap: 0.02, sink: -1, wide: false }],
  [/^hair/, { stiff: 150, drag: 2.0, damp: 7, gravity: 7, cone: 0.7, bend: 0.5, radius: 0.02, gap: 0.03, sink: -1, wide: false }],
];

/** The same braid while she throws it. */
const FLUNG: Kind = { ...KINDS.find((k) => k[0].test('braid'))![1], stiff: 6, damp: 2.6, cone: 2.6, bend: 0.75 };

interface Chain {
  name: string; kind: Kind; parent: Object3D; bones: Object3D[]; n: number;
  /** Rest: local offset of the first bone in the parent, local rest quaternions, segment lengths. */
  restQ: Quaternion[]; restP: Vector3[]; len: Float64Array;
  /** n + 1 particles (0 = anchor): position and velocity. */
  p: Float64Array; vel: Float64Array; old: Float64Array;
  /** Position before anything was in the way. */
  free: Float64Array;
  /** So many particles are held down by a pack worn over the cloth; whether the next segment still starts out under it. */
  under: number; tight: boolean;
  /** How far every bone has turned from the modelled pose, in the world. */
  turn: Quaternion[]; bind: Quaternion[];
  /** Where the particles would be if the cloth were stiff, and how far the anchor travelled this frame. */
  rest: Float64Array; move: Float64Array;
  phase: number;
}
/** A place on the cloth: a weighted mean of particles, plus what sticks out sideways from the bones and turns with them, and how close it may come to each part of the body. */
interface Spot { p: Float64Array[]; k: number[]; w: number[]; /** Weights again, zero for what cannot move. */ m: number[]; share: number; /** Share of a correction made at once: strands take it all, the cloth between them gives way more gently. */ soft: number; off: { v: Vector3; turn: Quaternion }[]; o: Float64Array; near: Float64Array; /** Modelled position. */ at: Vector3; /** Position when it was last asked for. */ now: Float64Array }
/** Neighbouring particles that stay about as far apart as they were made. */
interface Link { a: Float64Array; b: Float64Array; k: number; d: number }
/** A cape over a coat: `over` stays outside `under` by at least `d`, outside being the direction `out`, which turns with the coat. */
interface Layer { over: Spot; under: Spot; out: Vector3; o: Float64Array; d: number }
/** One garment: its chains, the body under it and everything that is checked against it. */
interface Garment { chains: Chain[]; body: Body | null; bones: Object3D[]; /** World to bone, nine numbers and the origin per part. */ m: Float64Array; spots: Spot[]; links: Link[]; layers: Layer[]; kind: Kind; /** Undoes the modelled rotation of the bone the garment hangs from. */ turn: Quaternion }
/** Capsule between two bones, radius in metres at scale 1. */
interface Capsule { a: Object3D; b: Object3D; r0: number; r1: number; w: Float64Array }

const H = 1 / 75, MAX_STEPS = 7, TELEPORT = 1.2, VMAX = 11, SETTLE = 90, PAIRS = [['cloak_l', 'cloak_c'], ['cloak_c', 'cloak_r'], ['coat_b_l', 'coat_b_r'], ['coat_f_l', 'coat_f_r']];

export function createClothSim(root: Object3D): ClothSim {
  const groups = new Map<string, Object3D[]>();
  root.traverse((b) => { const m = /^((?:cloak|coat)_[a-z_]+|hair(?:_[lr])?|braid)(\d)$/.exec(b.name); if (m) { const l = groups.get(m[1]) ?? []; l[Number(m[2]) - 1] = b; groups.set(m[1], l); } });
  const chains: Chain[] = [];
  for (const [name, list] of groups) {
    const bones = list.filter(Boolean), n = bones.length; if (!n || !bones[0].parent) continue;
    const len = new Float64Array(n); for (let i = 0; i < n; i++) len[i] = i + 1 < n ? bones[i + 1].position.length() : (n > 1 ? bones[n - 1].position.length() : 0.12);
    chains.push({ name, kind: KINDS.find((k) => k[0].test(name))![1], parent: bones[0].parent, bones, n, restQ: bones.map((b) => b.quaternion.clone()), restP: bones.map((b) => b.position.clone()), len, p: new Float64Array((n + 1) * 3), old: new Float64Array((n + 1) * 3), free: new Float64Array((n + 1) * 3), under: 0, tight: false, turn: bones.map(() => new Quaternion()), bind: bones.map(() => new Quaternion()), vel: new Float64Array((n + 1) * 3), rest: new Float64Array((n + 1) * 3), move: new Float64Array(3), phase: chains.length * 0.9 });
  }
  const g = (n: string) => root.getObjectByName(n), scaleOf = new Vector3();
  const garments: Garment[] = [];
  for (const prefix of ['coat_', 'cloak_', 'hair', 'braid']) {
    const own = chains.filter((c) => c.name.startsWith(prefix)); if (!own.length) continue; const body = bodyUnder(root, prefix), parts = body?.parts ?? [], kind = own[0].kind, by = (n: string) => own.find((c) => c.name === n);
    const G: Garment = { chains: own, body, bones: parts.map((p) => g(p.bone)!), m: new Float64Array(parts.length * 12), spots: [], links: [], layers: [], kind, turn: new Quaternion() }; garments.push(G); if (body) { const m = body.inverse.get(own[0].parent.name); if (m) G.turn.setFromRotationMatrix(new Matrix4().extractRotation(m)); }
    // where every particle is in the pose the character was modelled in
    const at = new Map<Float64Array, Vector3[]>(); if (body) for (const c of own) { const l = c.bones.map((b) => new Vector3().setFromMatrixPosition(new Matrix4().copy(body.inverse.get(b.name)!).invert())); l.push(new Vector3(0, c.len[c.n - 1], 0).applyMatrix4(new Matrix4().copy(body.inverse.get(c.bones[c.n - 1].name)!).invert())); at.set(c.p, l); c.bones.forEach((b, i) => c.bind[i].setFromRotationMatrix(new Matrix4().extractRotation(body.inverse.get(b.name)!))); }
    if (body?.worn.length) { // a pack holds the cloth against the back; a hood or collar holds nothing
      const W = body.worn, h = new Vector3().setFromMatrixPosition(new Matrix4().copy(body.inverse.get('hips')!).invert()), mid = new Vector3(); let low = 9; for (let i = 1; i < W.length; i += 3) low = Math.min(low, W[i]);
      const covered = (q: Vector3): boolean => { const l = Math.hypot(q.x - h.x, q.z - h.z) || 1, ox = (q.x - h.x) / l, oz = (q.z - h.z) / l; for (let i = 0; i < W.length; i += 3) { const x = W[i] - q.x, z = W[i + 2] - q.z, e = x * ox + z * oz; if (e > 0 && e < 0.2 && Math.abs(W[i + 1] - q.y) < 0.07 && Math.hypot(x - ox * e, z - oz * e) < 0.07) return true; } return false; };
      if (low < at.get(own[0].p)![0].y - 0.3) { for (const c of own) { const l = at.get(c.p)!; while (c.under < c.n - 1 && covered(l[c.under + 1])) c.under++; c.tight = covered(mid.addVectors(l[c.under], l[c.under + 1]).multiplyScalar(0.5)); } }
    }
    const spot = (gap: number, off: Spot['off'], ...q: [Chain, number, number][]): void => { // the closest it may come is what it was given, but never farther than the modelled distance
      const near = new Float64Array(parts.length), o = new Vector3(), d = new Vector3(); if (body) { for (const [c, i, w] of q) o.addScaledVector(at.get(c.p)![i], w); for (const x of off) o.add(x.v); parts.forEach((p, k) => { d.copy(o).applyMatrix4(body.inverse.get(p.bone)!); near[k] = Math.max(kind.sink, Math.min(gap, clearance(p, d.x, d.y, d.z))); }); } const m = q.map((x) => (x[1] > x[0].under ? x[2] : 0)), share = m.reduce((s, x) => s + x * x, 0); if (share > (off.length ? 0.4 : 0.01)) /* cloth close to where it is fastened has no leverage: moving it would fling the strand */ G.spots.push({ p: q.map((x) => x[0].p), k: q.map((x) => x[1] * 3), w: q.map((x) => x[2]), m, share, soft: off.length ? 0.5 : 1, off, o: new Float64Array(3), near, at: o, now: new Float64Array(3) });
    };
    for (const c of own) for (let i = 1; i <= c.n; i++) { spot(kind.gap, [], [c, i, 1]); spot(kind.gap, [], [c, i, 0.5], [c, i - 1, 0.5]); }
    if (body && kind.wide) for (const e of body.patches) {
      const q: [Chain, number, number][] = [], off: Spot['off'] = []; for (const x of e.by) { const c = own.find((y) => y.bones.some((b) => b.name === x.bone)); if (!c) continue; const i = c.bones.findIndex((b) => b.name === x.bone); for (const [k, w] of [[i, x.w * (1 - x.t)], [i + 1, x.w * x.t]]) { const y = q.find((z) => z[0] === c && z[1] === k); if (y) y[2] += w; else if (w > 0.01) q.push([c, k, w]); } off.push({ v: x.off.clone().multiplyScalar(x.w), turn: c.turn[i] }); }
      if (q.length) spot(0.014, off, ...q);
    }
    for (const [x, y] of PAIRS) { const a = by(x), b = by(y); if (!a || !b) continue; for (let i = 1; i <= Math.min(a.n, b.n); i++) { spot(kind.gap, [], [a, i, 0.5], [b, i, 0.5]); spot(kind.gap, [], [a, i, 0.25], [b, i, 0.25], [a, i - 1, 0.25], [b, i - 1, 0.25]); if (i > a.under && i > b.under) G.links.push({ a: a.p, b: b.p, k: i * 3, d: body ? at.get(a.p)![i].distanceTo(at.get(b.p)![i]) : 0 }); } }
  }
  { // the cape and the coat tails it covers
    const cape = garments.find((x) => x.chains[0].name.startsWith('cloak')), coat = garments.find((x) => x.chains[0].name.startsWith('coat')), hips = cape?.body?.inverse.get('hips'); if (cape && coat && hips) {
      const h = new Vector3().setFromMatrixPosition(new Matrix4().copy(hips).invert()), side = new Vector3(), e = new Vector3(); for (const under of coat.spots) {
        const out = new Vector3(under.at.x - h.x, 0, under.at.z - h.z).normalize(), l: [number, Layer][] = []; if (out.z > 0.2) continue;
        for (const over of cape.spots) { e.subVectors(over.at, under.at); const d = e.dot(out); side.copy(e).addScaledVector(out, -d); if (d > -0.03 && side.length() < 0.12) l.push([side.length(), { over, under, out, o: new Float64Array(3), d: Math.min(0.025, d) }]); } cape.layers.push(...l.sort((x, y) => x[0] - y[0]).slice(0, 3).map((x) => x[1]));
      }
    }
  }
  const caps: Capsule[] = [];
  const cap = (a: string, b: string, r0: number, r1: number) => { const x = g(a), y = g(b); if (x && y) caps.push({ a: x, b: y, r0, r1, w: new Float64Array(6) }); };
  cap('upperarm_l', 'forearm_l', 0.055, 0.045); cap('upperarm_r', 'forearm_r', 0.055, 0.045);
  if (garments.some((x) => !x.body)) { cap('thigh_l', 'calf_l', 0.095, 0.07); cap('thigh_r', 'calf_r', 0.095, 0.07); cap('calf_l', 'foot_l', 0.07, 0.055); cap('calf_r', 'foot_r', 0.07, 0.055); cap('hips', 'chest', 0.125, 0.13); cap('chest', 'neck', 0.13, 0.07); }
  const parents = [...new Set(chains.map((c) => c.parent))];

  const pq = new Quaternion(), wq = new Quaternion(), dq = new Quaternion(), lq = new Quaternion(), pp = new Vector3(), ps = new Vector3(), v = new Vector3(), d = new Vector3();
  let fresh = true; const none: ClothOpts = {};
  /** scale, time, ground height, wind: kept in a typed array so that updating them never boxes numbers. */
  const st = new Float64Array(6), pull = new Float64Array(3); st[0] = 1; const s3 = new Float64Array(3);

  /** World anchor and the rest-shape particle positions of a chain, given the current parent pose. */
  function shape(c: Chain): void {
    const rest = c.rest; c.parent.matrixWorld.decompose(pp, pq, ps); wq.copy(pq); v.copy(c.restP[0]).multiply(ps).applyQuaternion(pq).add(pp);
    rest[0] = v.x; rest[1] = v.y; rest[2] = v.z;
    for (let i = 0; i < c.n; i++) { wq.multiply(c.restQ[i]); d.set(0, c.len[i] * st[0], 0).applyQuaternion(wq); v.add(d); rest[i * 3 + 3] = v.x; rest[i * 3 + 4] = v.y; rest[i * 3 + 5] = v.z; }
  }

  /** Moves the point s3 out of the body, the arms and the floor. True if it had to. */
  function clear(G: Garment, near: Float64Array): boolean {
    const scale = st[0]; let hit = false;
    if (G.body) for (let n = 0; n < G.body.parts.length; n++) {
      const p = G.body.parts[n], m = G.m, o = n * 12, x = s3[0] - m[o + 9], y = s3[1] - m[o + 10], z = s3[2] - m[o + 11], reach = p.max + near[n] + 0.001;
      // in the bone's frame: along its axis, then across it
      const lx = (m[o] * x + m[o + 1] * y + m[o + 2] * z), ly = (m[o + 3] * x + m[o + 4] * y + m[o + 5] * z), lz = (m[o + 6] * x + m[o + 7] * y + m[o + 8] * z), t = lx * p.ax + ly * p.ay + lz * p.az, px = lx * p.ux + ly * p.uy + lz * p.uz, py = lx * p.vx + ly * p.vy + lz * p.vz, l = px * px + py * py;
      if (l > reach * reach) continue; const end = top(p), over = t < p.t0 ? p.t0 - t : t > end ? t - end : 0; if (over > 0.06) continue;
      const len = Math.sqrt(l) || 1e-6, r = radius(p, px, py, t) + near[n] - over * 2.5; if (len >= r) continue;
      const q = ((r - len) / len) * scale * scale, a = px * q, b = py * q, dx = p.ux * a + p.vx * b, dy = p.uy * a + p.vy * b, dz = p.uz * a + p.vz * b;
      // m is rotation / scale, so its transpose times scale squared turns back into the world
      s3[0] += m[o] * dx + m[o + 3] * dy + m[o + 6] * dz; s3[1] += m[o + 1] * dx + m[o + 4] * dy + m[o + 7] * dz; s3[2] += m[o + 2] * dx + m[o + 5] * dy + m[o + 8] * dz; hit = true;
    }
    const rad = G.kind.radius * scale;
    for (let n = 0; n < caps.length; n++) {
      const c = caps[n], w = c.w, ax = w[0], ay = w[1], az = w[2], bx = w[3] - ax, by = w[4] - ay, bz = w[5] - az;
      const t0 = ((s3[0] - ax) * bx + (s3[1] - ay) * by + (s3[2] - az) * bz) / (bx * bx + by * by + bz * bz + 1e-9), t = t0 < 0 ? 0 : t0 > 1 ? 1 : t0;
      const dx = s3[0] - ax - bx * t, dy = s3[1] - ay - by * t, dz = s3[2] - az - bz * t, r = (c.r0 + (c.r1 - c.r0) * t) * scale + rad, l = dx * dx + dy * dy + dz * dz;
      if (l < r * r && l > 1e-10) { const m = Math.sqrt(l), q = (r - m) / m; s3[0] += dx * q; s3[1] += dy * q; s3[2] += dz * q; hit = true; }
    }
    if (s3[1] < st[2] + rad) { s3[1] = st[2] + rad; hit = true; } return hit;
  }

  function where(S: Spot): Float64Array { let x = S.o[0], y = S.o[1], z = S.o[2]; for (let j = 0; j < S.w.length; j++) { const p = S.p[j], k = S.k[j], w = S.w[j]; x += p[k] * w; y += p[k + 1] * w; z += p[k + 2] * w; } S.now[0] = x; S.now[1] = y; S.now[2] = z; return S.now; }
  function push(S: Spot, x: number, y: number, z: number): void { const f = S.soft / S.share; for (let j = 0; j < S.m.length; j++) { const w = S.m[j] * f; if (!w) continue; const p = S.p[j], k = S.k[j]; p[k] += x * w; p[k + 1] += y * w; p[k + 2] += z * w; } }

  /** Body, neighbours, lengths: the body is asked first and last. */
  function solve(G: Garment): void {
    const scale = st[0];
    for (let it = 0; it < 3; it++) {
      if (it < 2) for (let i = 0; i < G.links.length; i++) {
        const L = G.links[i], { a, b, k } = L, dx = a[k] - b[k], dy = a[k + 1] - b[k + 1], dz = a[k + 2] - b[k + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, want = L.d * scale; if (!want) continue; const e = l < want * 0.8 ? want * 0.8 - l : l > want * 1.3 ? want * 1.3 - l : 0;
        if (e) { const q = (e * 0.4) / l; a[k] += dx * q; a[k + 1] += dy * q; a[k + 2] += dz * q; b[k] -= dx * q; b[k + 1] -= dy * q; b[k + 2] -= dz * q; }
      }
      for (let i = 0; i < G.spots.length; i++) {
        const S = G.spots[i], a = where(S); s3[0] = a[0]; s3[1] = a[1]; s3[2] = a[2]; if (clear(G, S.near)) push(S, s3[0] - a[0], s3[1] - a[1], s3[2] - a[2]);
      }
      for (let i = 0; i < G.layers.length; i++) { // the coat has moved already this step
        const L = G.layers[i], a = where(L.over), b = it ? L.under.now : where(L.under), x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2], o = L.o, d = x * o[0] + y * o[1] + z * o[2]; if (d >= L.d * scale || d < -0.2 * scale) continue; const sx = x - o[0] * d, sy = y - o[1] * d, sz = z - o[2] * d; if (sx * sx + sy * sy + sz * sz > 0.0081 * scale * scale) continue;
        const e = L.d * scale - d; push(L.over, o[0] * e, o[1] * e, o[2] * e);
      }
      for (let q = 0; q < G.chains.length; q++) { const { p, n, len, under } = G.chains[q]; for (let i = under + 1; i <= n; i++) { const k = i * 3, j = k - 3; let dx = p[k] - p[j], dy = p[k + 1] - p[j + 1], dz = p[k + 2] - p[j + 2]; const l = (len[i - 1] * scale) / (Math.sqrt(dx * dx + dy * dy + dz * dz) || 1); dx *= l; dy *= l; dz *= l; p[k] = p[j] + dx; p[k + 1] = p[j + 1] + dy; p[k + 2] = p[j + 2] + dz; } }
    }
  }

  function reset(): void { fresh = true; }
  function sides(G: Garment): void { for (const S of G.spots) if (S.off.length) { let x = 0, y = 0, z = 0; for (let i = 0; i < S.off.length; i++) { v.copy(S.off[i].v).applyQuaternion(S.off[i].turn); x += v.x; y += v.y; z += v.z; } S.o[0] = x * st[0]; S.o[1] = y * st[0]; S.o[2] = z * st[0]; } }
  function hold(c: Chain): void {
    const { p, rest, n } = c, hips = garments[0].bones[0]; p.set(rest); if (!hips) return; const e = hips.matrixWorld.elements; let ox = rest[n * 3] - e[12], oz = rest[n * 3 + 2] - e[14]; const l = Math.hypot(ox, oz) || 1; ox /= l; oz /= l;
    for (let i = 1; i <= n; i++) { const k = i * 3, L = c.len[i - 1] * st[0]; d.set(rest[k] - rest[k - 3], rest[k + 1] - rest[k - 2], rest[k + 2] - rest[k - 1]).divideScalar(L); if (i > c.under + (c.tight ? 1 : 0)) { d.x += ox * 0.9; d.z += oz * 0.9; } d.normalize(); p[k] = p[k - 3] + d.x * L; p[k + 1] = p[k - 2] + d.y * L; p[k + 2] = p[k - 1] + d.z * L; }
  }

  /** One sub-step of a chain; `left` is the share of the frame still to come. */
  function fly(c: Chain, h: number, left: number, span: number): void {
    const on = c.name === 'braid' ? 1 : 0, gx = pull[0] * on, gy = pull[1] * on, gz = pull[2] * on, flung = gx * gx + gy * gy + gz * gz > 1;
    const { p, vel, rest, old, n } = c, K = flung ? FLUNG : c.kind, scale = st[0], mx = c.move[0], my = c.move[1], mz = c.move[2], ux = st[3], wy = st[4], uz = st[5], time = st[1]; old.set(p);
    p[0] = rest[0] - mx * left; p[1] = rest[1] - my * left; p[2] = rest[2] - mz * left; // the anchor glides through the frame
    const dr = Math.exp(-K.drag * h), dm = 1 - Math.exp(-K.damp * h), avx = mx / span, avy = my / span, avz = mz / span;
    // turbulence grows with the relative air speed
    const air = Math.min(len2(ux - avx, uz - avz), 8), tb = 0.16 * air, ph = c.phase, wx = ux + tb * Math.sin(time * 5.1 + ph), wz = uz + tb * Math.sin(time * 4.3 + ph * 1.7);
    vel[0] = avx; vel[1] = avy; vel[2] = avz;
    for (let i = 1; i <= n; i++) {
      const k = i * 3, j = k - 3; if (i <= c.under) { p[k] = rest[k] - mx * left; p[k + 1] = rest[k + 1] - my * left; p[k + 2] = rest[k + 2] - mz * left; vel[k] = avx; vel[k + 1] = avy; vel[k + 2] = avz; continue; }
      const L = c.len[i - 1] * scale, ks = K.stiff * (i === 1 ? 2.2 : i === 2 ? 1.2 : 0.8) * h * h, s1 = ks / (1 + ks);
      vel[k] += (vel[j] - vel[k]) * dm; vel[k + 1] += (vel[j + 1] - vel[k + 1]) * dm; vel[k + 2] += (vel[j + 2] - vel[k + 2]) * dm;
      p[k] += (wx + (vel[k] - wx) * dr + gx * h) * h; p[k + 1] += (wy + (vel[k + 1] - wy) * dr + (gy - K.gravity) * h) * h; p[k + 2] += (wz + (vel[k + 2] - wz) * dr + gz * h) * h;
      // rest direction of this segment, carried by the parent pose
      const rx = rest[k] - rest[j], ry = rest[k + 1] - rest[j + 1], rz = rest[k + 2] - rest[j + 2];
      p[k] += (p[j] + rx - p[k]) * s1; p[k + 1] += (p[j + 1] + ry - p[k + 1]) * s1; p[k + 2] += (p[j + 2] + rz - p[k + 2]) * s1;
      let dx = p[k] - p[j], dy = p[k + 1] - p[j + 1], dz = p[k + 2] - p[j + 2]; const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= l; dy /= l; dz /= l;
      // cone limit around the rest direction
      const cs = (dx * rx + dy * ry + dz * rz) / L, cl = Math.cos(c.tight && i === c.under + 1 ? 0.16 : K.cone + i * 0.12);
      if (cs < cl) {
        let tx = dx - (rx / L) * cs, ty = dy - (ry / L) * cs, tz = dz - (rz / L) * cs; const tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1, sn = Math.sqrt(1 - cl * cl); tx /= tl; ty /= tl; tz /= tl;
        dx = (rx / L) * cl + tx * sn; dy = (ry / L) * cl + ty * sn; dz = (rz / L) * cl + tz * sn;
      }
      if (i > 1) { // no sharp creases: limited bend against the previous segment
        const Lp = c.len[i - 2] * scale, bx = (p[j] - p[j - 3]) / Lp, by = (p[j + 1] - p[j - 2]) / Lp, bz = (p[j + 2] - p[j - 1]) / Lp, cb = dx * bx + dy * by + dz * bz, lim = Math.cos(K.bend);
        if (cb < lim) { let tx = dx - bx * cb, ty = dy - by * cb, tz = dz - bz * cb; const tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1, sn = Math.sin(K.bend); tx /= tl; ty /= tl; tz /= tl; dx = bx * lim + tx * sn; dy = by * lim + ty * sn; dz = bz * lim + tz * sn; }
      }
      p[k] = p[j] + dx * L; p[k + 1] = p[j + 1] + dy * L; p[k + 2] = p[j + 2] + dz * L;
    }
  }
  /** Speed comes from the free flight. Whatever got in the way only takes speed away, so that lying against a body never builds up energy. */
  function speeds(c: Chain, h: number): void {
    const { p, vel, old, free, n } = c;
    for (let k = c.under * 3 + 3; k <= n * 3; k += 3) {
      let x = (free[k] - old[k]) / h, y = (free[k + 1] - old[k + 1]) / h, z = (free[k + 2] - old[k + 2]) / h; const cx = p[k] - free[k], cy = p[k + 1] - free[k + 1], cz = p[k + 2] - free[k + 2], l = cx * cx + cy * cy + cz * cz;
      if (l > 1e-10) { const q = (x * cx + y * cy + z * cz) / l; if (q < 0) { x -= cx * q; y -= cy * q; z -= cz * q; } x *= 0.96; y *= 0.96; z *= 0.96; }
      const u = Math.sqrt(x * x + y * y + z * z), most = c.name === 'braid' ? VMAX * 1.9 : VMAX, m = u > most ? most / u : 1; vel[k] = x * m; vel[k + 1] = y * m; vel[k + 2] = z * m;
    }
  }

  function update(dt: number, opts: ClothOpts = none): void {
    if (!chains.length || !(dt > 0)) return;
    root.getWorldScale(scaleOf); const scale = (st[0] = scaleOf.y);
    for (const p of parents) p.updateWorldMatrix(true, false);
    for (const c of caps) {
      c.a.updateWorldMatrix(true, false); c.b.updateWorldMatrix(true, false); const a = c.a.matrixWorld.elements, b = c.b.matrixWorld.elements;
      c.w[0] = a[12]; c.w[1] = a[13]; c.w[2] = a[14]; c.w[3] = b[12]; c.w[4] = b[13]; c.w[5] = b[14];
    }
    for (const G of garments) for (let i = 0; i < G.bones.length; i++) { // columns divided by scale squared: a point in the world turns into metres of the unscaled bone
      const b = G.bones[i], o = i * 12, m = G.m; if (G === garments[0]) b.updateWorldMatrix(true, false); const e = b.matrixWorld.elements, k = 1 / (scale * scale); for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) m[o + c * 3 + r] = e[c * 4 + r] * k; m[o + 9] = e[12]; m[o + 10] = e[13]; m[o + 11] = e[14];
    }
    st[2] = opts.groundY ?? -1e9; st[3] = opts.windX ?? 0; st[4] = opts.windY ?? 0; st[5] = opts.windZ ?? 0; for (let i = 0; i < 3; i++) pull[i] = opts.fling?.[i] ?? 0; st[1] = (st[1] + dt) % 1000;
    // a long frame (stall, tab switch) is simulated as a short one
    let steps = Math.min(MAX_STEPS, Math.ceil(dt / H)), h = Math.min(dt, MAX_STEPS * H) / steps;
    const skip = 1 - Math.min(1, (h * steps) / dt); // share of a long frame that is not simulated: the cloth is simply carried along
    for (const c of chains) {
      shape(c); const { p, rest, move, n } = c; let mx = rest[0] - p[0], my = rest[1] - p[1], mz = rest[2] - p[2];
      if (!(mx * mx + my * my + mz * mz < TELEPORT * TELEPORT)) fresh = true;
      else if (skip > 0 && !fresh) { const x = mx * skip, y = my * skip, z = mz * skip; for (let i = 0; i <= n; i++) { p[i * 3] += x; p[i * 3 + 1] += y; p[i * 3 + 2] += z; } mx -= x; my -= y; mz -= z; }
      move[0] = mx; move[1] = my; move[2] = mz;
    }
    for (const G of garments) { G.chains[0].parent.getWorldQuaternion(wq).multiply(G.turn); if (fresh) for (const c of G.chains) for (const t of c.turn) t.copy(wq); sides(G); for (const L of G.layers) { v.copy(L.out).applyQuaternion(dq); L.o[0] = v.x; L.o[1] = v.y; L.o[2] = v.z; } dq.copy(wq); }
    // Somebody who has just appeared wears cloth that hangs already. It is held out from the body first and falls against it from outside.
    if (fresh) { for (const c of chains) { hold(c); c.vel.fill(0); c.move.fill(0); } steps = SETTLE; h = H; fresh = false; }
    for (let s = 0; s < steps; s++) { const left = 1 - (s + 1) / steps; for (let i = 0; i < garments.length; i++) { const G = garments[i], l = G.chains; for (let q = 0; q < l.length; q++) { fly(l[q], h, left, steps * h); l[q].free.set(l[q].p); } solve(G); for (let q = 0; q < l.length; q++) speeds(l[q], h); } }
    // bones: swing each rest frame so that +Y follows the particles
    for (const c of chains) {
      const p = c.p; c.parent.matrixWorld.decompose(pp, pq, ps);
      for (let i = 0; i < c.n; i++) {
        const k = i * 3; wq.copy(pq).multiply(c.restQ[i]); const x = wq.x, y = wq.y, z = wq.z, w = wq.w, ax = 2 * (x * y - z * w), ay = 1 - 2 * (x * x + z * z), az = 2 * (y * z + x * w); // +Y axis of the rest frame
        let ex = p[k + 3] - p[k], ey = p[k + 4] - p[k + 1], ez = p[k + 5] - p[k + 2]; const l = Math.sqrt(ex * ex + ey * ey + ez * ez); if (l > 1e-6) {
          ex /= l; ey /= l; ez /= l; const r = 1 + ax * ex + ay * ey + az * ez; if (r > 1e-5) { dq.set(ay * ez - az * ey, az * ex - ax * ez, ax * ey - ay * ex, r).normalize(); wq.premultiply(dq); }
        }
        lq.copy(pq).invert().multiply(wq); c.bones[i].quaternion.copy(lq); pq.copy(wq); c.turn[i].copy(wq).multiply(c.bind[i]);
      }
    }
  }
  return { active: chains.length > 0, update, reset };
}

/** Free space between a point in a bone's frame and the surface around that bone; large where the bone does not reach. */
function clearance(p: BodyPart, x: number, y: number, z: number): number {
  const t = x * p.ax + y * p.ay + z * p.az, px = x * p.ux + y * p.uy + z * p.uz, py = x * p.vx + y * p.vy + z * p.vz, e = top(p), over = t < p.t0 ? p.t0 - t : t > e ? t - e : 0; return over > 0.06 ? 1 : Math.hypot(px, py) - radius(p, px, py, t) + over * 2.5;
}
