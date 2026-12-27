/**
 * Working eyelids for the human heads. The models are sculpted with open eyes; this derives a "blink" shape from the sculpt when a head is
 * loaded. Around each eyeball the skin is read as a height field over (azimuth, elevation) seen from the eye's centre. The gap in that
 * field is the opening. Closing slides the upper lid down along the ball, stretching the skin between brow and lid, lifts the lower lid
 * a little and takes the lashes along. Skin that ends up beside the opening stays on the original surface, so nothing else changes.
 */
import { BufferAttribute, Matrix4, Vector3, type BufferGeometry, type Object3D, type SkinnedMesh } from 'three';

export const BLINK = 'blink';
const DEG = Math.PI / 180, NA = 281, NE = 321, STEP = 0.5 * DEG, A0 = -70 * DEG, E0 = -80 * DEG;
/** Reach of the stretched skin above and below the opening. */
const ABOVE = 26 * DEG, BELOW = 16 * DEG;

interface Eye { c: Vector3; r: number; upper: Float32Array; lower: Float32Array; field: Float32Array }

const spot = (p: Vector3, c: Vector3): [number, number, number] => { const x = p.x - c.x, y = p.y - c.y, z = p.z - c.z, d = Math.hypot(x, y, z) || 1e-6; return [Math.asin(Math.max(-1, Math.min(1, x / d))), Math.atan2(y, z), d]; };
const smooth = (x: number): number => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

/** Highest skin surface over the eye for every direction, 0 where there is none. */
function heights(q: [number, number, number][], tri: number[]): Float32Array {
  const f = new Float32Array(NA * NE);
  for (let t = 0; t < tri.length; t += 3) {
    const [a, b, c] = [q[tri[t]], q[tri[t + 1]], q[tri[t + 2]]], ax = (a[0] - A0) / STEP, ay = (a[1] - E0) / STEP, bx = (b[0] - A0) / STEP, by = (b[1] - E0) / STEP, cx = (c[0] - A0) / STEP, cy = (c[1] - E0) / STEP;
    const det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(det) < 1e-6) continue;
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), x1 = Math.min(NA - 1, Math.floor(Math.max(ax, bx, cx))), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))), y1 = Math.min(NE - 1, Math.floor(Math.max(ay, by, cy)));
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const v = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / det, w = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / det; if (v < -1e-3 || w < -1e-3 || v + w > 1.001) continue;
      const d = a[2] + (b[2] - a[2]) * v + (c[2] - a[2]) * w, k = x * NE + y; if (d > f[k]) f[k] = d;
    }
  }
  return f;
}
/** Traces the opening from its middle outwards; angles in radians per azimuth step, upper = lower where the eye is closed anyway. */
function opening(field: Float32Array): Pick<Eye, 'upper' | 'lower'> | null {
  const up = new Float32Array(NA), lo = new Float32Array(NA), mid = (NA - 1) / 2; let seed = -1, best = 0;
  for (let y = 60; y < NE - 60; y++) { let n = 0; while (y + n < NE - 60 && !field[mid * NE + y + n]) n++; if (n > best) { best = n; seed = y + (n >> 1); } y += n; }
  if (best < 12) return null;
  const run = (x: number, y: number): [number, number] | null => { // the empty stretch of column x that reaches closest to y
    let s = y, k = 0; while (field[x * NE + s]) { k = k <= 0 ? 1 - k : -k; s = y + k; if (Math.abs(k) > 5 || s < 1 || s > NE - 2) return null; }
    let a = s, b = s; while (a > 0 && !field[x * NE + a - 1]) a--; while (b < NE - 1 && !field[x * NE + b + 1]) b++; return [a, b];
  };
  for (const dir of [1, -1]) {
    let y = seed, open = true, least = 999;
    for (let x = dir > 0 ? mid : mid - 1; x >= 0 && x < NA; x += dir) {
      const r = open ? run(x, y) : null, w = r ? r[1] - r[0] : 0; if (!r || w < 3 || w > least + 5) { open = false; up[x] = lo[x] = E0 + y * STEP; continue; } // where the gap widens again it is no longer the eye
      least = Math.min(least, w); y = (r[0] + r[1]) >> 1; lo[x] = E0 + (r[0] - 0.5) * STEP; up[x] = E0 + (r[1] + 0.5) * STEP;
    }
  }
  const soft = (a: Float32Array): Float32Array => { const o = a.slice(); for (let x = 3; x < NA - 3; x++) { let s = 0; for (let k = -3; k <= 3; k++) s += a[x + k]; o[x] = s / 7; } return o; };
  return { upper: soft(up), lower: soft(lo) };
}
const col = (a: Float32Array, az: number): number => { const x = Math.max(0, Math.min(NA - 1.001, (az - A0) / STEP)), i = Math.floor(x); return a[i] + (a[i + 1] - a[i]) * (x - i); };
function surface(e: Eye, az: number, el: number): number {
  const x = Math.max(0, Math.min(NA - 1.001, (az - A0) / STEP)), y = Math.max(0, Math.min(NE - 1.001, (el - E0) / STEP)), i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j; let s = 0, w = 0;
  for (const [k, m] of [[i * NE + j, (1 - u) * (1 - v)], [(i + 1) * NE + j, u * (1 - v)], [i * NE + j + 1, (1 - u) * v], [(i + 1) * NE + j + 1, u * v]] as const) if (e.field[k]) { s += e.field[k] * m; w += m; }
  return w > 1e-3 ? s / w : 0;
}
/** Where a point on the lids goes when the eye closes: new elevation and distance. */
function close(e: Eye, az: number, el: number, d: number): [number, number] {
  const U = col(e.upper, az), L = col(e.lower, az), gap = U - L; if (gap < 0.5 * DEG) return [el, d];
  const L1 = L + gap * 0.14, U1 = L1 + 0.4 * DEG, ball = e.r * 1.062 + 0.0005, up = el > (U + L) / 2, inner = d < e.r * 1.01; let to = el;
  if (up) { const k = (el - U) / ABOVE; if (k >= 1) return [el, d]; to = k <= 0 ? el + U1 - U : U1 + k * (U + ABOVE - U1); } else { const k = (L - el) / BELOW; if (k >= 1) return [el, d]; to = k <= 0 ? el + L1 - L : L1 - k * (L1 - L + BELOW); }
  if (inner) return [to, Math.min(d, e.r * 0.97)]; // the inside of the lid stays behind the ball
  const own = surface(e, az, to), rim = Math.max(ball, Math.min(d, e.r * 1.09)), k = up ? smooth((to - U + 1.5 * DEG) / (7 * DEG)) : smooth((L + 1.5 * DEG - to) / (7 * DEG));
  const over = own ? d + own - (surface(e, az, el) || d) : rim, corner = smooth((gap - 0.5 * DEG) / (9 * DEG)) * smooth((0.036 - d) / 0.01); // relative, because folds (the root of the nose) hide each other from the eye
  return [el + (to - el) * corner, d + (rim + (Math.max(over, rim) - rim) * k - d) * corner];
}

/** Adds the "blink" shape to every mesh of the head that takes part (skin and lashes). Copies of a model share the shape; false when there are no eyes. */
export function addEyelids(root: Object3D): boolean {
  root.updateMatrixWorld(true); const meshes: SkinnedMesh[] = []; root.traverse((o) => { const m = o as SkinnedMesh; if (m.isSkinnedMesh) meshes.push(m); });
  const ready = meshes.filter((m) => m.geometry.morphAttributes.position?.[0]?.name === BLINK); if (ready.length) { for (const m of ready) arm(m); return true; }
  const load = meshes.map((m) => ({ m, share: eyeShare(m) })), head = load.find((l) => l.share.some((w) => w > 0.5)); if (!head) return false;
  const bones = head.m.skeleton.bones, eyes: Eye[] = [], at = points(head.m), index = head.m.geometry.index!;
  for (const name of ['eye_l', 'eye_r']) {
    const b = bones.findIndex((x) => x.name === name); if (b < 0) return false; const c = new Vector3().setFromMatrixPosition(new Matrix4().copy(head.m.skeleton.boneInverses[b]).invert());
    let r = 1; for (let i = 0; i < at.length; i++) if (head.share[i] > 0.5) { const d = at[i].distanceTo(c); if (d < 0.03 && at[i].z - c.z < d * 0.75) r = Math.min(r, d); } if (r > 0.03) return false;
    const q = at.map((p) => spot(p, c)), tri: number[] = []; for (let t = 0; t < index.count; t += 3) { const f = [index.getX(t), index.getX(t + 1), index.getX(t + 2)]; if (f.every((i) => head.share[i] < 0.5 && q[i][2] < 0.045 && at[i].z > c.z - 0.004)) tri.push(...f); }
    const field = heights(q, tri), o = opening(field); if (!o) return false; eyes.push({ c, r, field, ...o });
  }
  const span = 0.045, lash = 0.032;
  for (const { m, share } of load) {
    const isHead = m === head.m, p = isHead ? at : points(m), back = new Matrix4().copy(m.bindMatrix).invert(), g = m.geometry as BufferGeometry, pos = g.getAttribute('position'), n = p.length, dp = new Float32Array(n * 3), to = new Vector3(), from = new Vector3(), moved: number[] = [];
    for (let i = 0; i < n; i++) {
      if (share[i] > 0.5) continue; const e = eyes.reduce((a, b) => (p[i].distanceToSquared(a.c) < p[i].distanceToSquared(b.c) ? a : b)), [az, el, d] = spot(p[i], e.c);
      if (d > (isHead ? span : lash) || p[i].z < e.c.z - 0.004) continue; let a: [number, number];
      if (isHead) a = close(e, az, el, d); else { const U = col(e.upper, az), L = col(e.lower, az); a = [el - Math.max(0, U - L) * 0.86, d]; } // lashes turn with the edge of the lid
      if (Math.abs(a[0] - el) + Math.abs(a[1] - d) * 50 < 1e-4) continue;
      const r = a[1] * Math.cos(az); to.set(e.c.x + a[1] * Math.sin(az), e.c.y + r * Math.sin(a[0]), e.c.z + r * Math.cos(a[0])).applyMatrix4(back); from.fromBufferAttribute(pos as BufferAttribute, i); to.sub(from); dp[i * 3] = to.x; dp[i * 3 + 1] = to.y; dp[i * 3 + 2] = to.z; moved.push(i);
    }
    if (!moved.length) continue; g.morphAttributes.position = [new BufferAttribute(dp, 3)]; g.morphAttributes.normal = [normals(g, dp)]; g.morphTargetsRelative = true; g.morphAttributes.position[0].name = BLINK; arm(m);
  }
  return true;
}
const arm = (m: SkinnedMesh): void => { m.morphTargetDictionary = { [BLINK]: 0 }; m.morphTargetInfluences = [0]; };
/** Share of each vertex that turns with an eyeball. */
function eyeShare(m: SkinnedMesh): Float32Array {
  const ids = m.skeleton.bones.map((b, i) => (b.name === 'eye_l' || b.name === 'eye_r' ? i : -1)).filter((i) => i >= 0), si = m.geometry.getAttribute('skinIndex'), sw = m.geometry.getAttribute('skinWeight'), o = new Float32Array(si.count);
  for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) if (ids.includes(si.getComponent(i, k))) o[i] += sw.getComponent(i, k); return o;
}
const points = (m: SkinnedMesh): Vector3[] => { const a = m.geometry.getAttribute('position') as BufferAttribute; return Array.from({ length: a.count }, (_, i) => new Vector3().fromBufferAttribute(a, i).applyMatrix4(m.bindMatrix)); };
/** Change of the shading normals: difference between the smooth normals of the closed and of the open shape, so seams stay hidden. */
function normals(g: BufferGeometry, dp: Float32Array): BufferAttribute {
  const pos = g.getAttribute('position'), ix = g.index!, n = pos.count, key = new Map<string, number>(), id = new Int32Array(n); // corners split along texture seams count as one
  for (let i = 0; i < n; i++) { const k = `${Math.round(pos.getX(i) * 1e5)},${Math.round(pos.getY(i) * 1e5)},${Math.round(pos.getZ(i) * 1e5)}`; let j = key.get(k); if (j === undefined) { j = i; key.set(k, i); } id[i] = j; }
  const sum = (w: number): Float32Array => { const o = new Float32Array(n * 3), p = (i: number, k: number): number => pos.getComponent(i, k) + dp[i * 3 + k] * w; for (let t = 0; t < ix.count; t += 3) { const a = ix.getX(t), b = ix.getX(t + 1), c = ix.getX(t + 2), ux = p(b, 0) - p(a, 0), uy = p(b, 1) - p(a, 1), uz = p(b, 2) - p(a, 2), vx = p(c, 0) - p(a, 0), vy = p(c, 1) - p(a, 1), vz = p(c, 2) - p(a, 2), x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const i of [a, b, c]) { const j = id[i] * 3; o[j] += x; o[j + 1] += y; o[j + 2] += z; } } for (let i = 0; i < n; i++) { const l = Math.hypot(o[i * 3], o[i * 3 + 1], o[i * 3 + 2]) || 1; o[i * 3] /= l; o[i * 3 + 1] /= l; o[i * 3 + 2] /= l; } return o; };
  const a = sum(0), b = sum(1), o = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) o[i * 3 + k] = b[id[i] * 3 + k] - a[id[i] * 3 + k]; return new BufferAttribute(o, 3);
}
