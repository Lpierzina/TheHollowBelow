/** Allocation-free quaternion / vector helpers on flat arrays: (array, offset) pairs, quaternions as x, y, z, w. */
export type Arr = Float32Array | Float64Array;

export const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth01 = (x: number): number => { x = clamp01(x); return x * x * (3 - 2 * x); };
export const wrapPi = (a: number): number => a - Math.PI * 2 * Math.floor((a + Math.PI) / (Math.PI * 2));
/** Frame-rate independent exponential approach factor. */
/** Euclidean lengths without the boxing of Math.hypot. */
export const len2 = (x: number, y: number): number => Math.sqrt(x * x + y * y);
export const len3 = (x: number, y: number, z: number): number => Math.sqrt(x * x + y * y + z * z);
/** Exponential approach that lands exactly on its target. */
export const approach = (cur: number, to: number, rate: number, dt: number): number => { const n = cur + (to - cur) * (1 - Math.exp(-rate * dt)), d = n - to; return d < 1e-3 && d > -1e-3 ? to : n; };
/** Frame-rate independent blend factor. */
export const damp = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

/** o = a * b (o may alias a or b). */
export function qmul(o: Arr, i: number, a: Arr, j: number, b: Arr, k: number): void {
  const ax = a[j], ay = a[j + 1], az = a[j + 2], aw = a[j + 3], bx = b[k], by = b[k + 1], bz = b[k + 2], bw = b[k + 3];
  o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
/** o = inverse(a) * b */
export function qinvmul(o: Arr, i: number, a: Arr, j: number, b: Arr, k: number): void {
  const ax = -a[j], ay = -a[j + 1], az = -a[j + 2], aw = a[j + 3], bx = b[k], by = b[k + 1], bz = b[k + 2], bw = b[k + 3];
  o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
/** o = a * inverse(b) */
export function qmulinv(o: Arr, i: number, a: Arr, j: number, b: Arr, k: number): void {
  const ax = a[j], ay = a[j + 1], az = a[j + 2], aw = a[j + 3], bx = -b[k], by = -b[k + 1], bz = -b[k + 2], bw = b[k + 3];
  o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
export function qset(o: Arr, i: number, x: number, y: number, z: number, w: number): void { o[i] = x; o[i + 1] = y; o[i + 2] = z; o[i + 3] = w; }
export function qcopy(o: Arr, i: number, a: Arr, j: number): void { o[i] = a[j]; o[i + 1] = a[j + 1]; o[i + 2] = a[j + 2]; o[i + 3] = a[j + 3]; }
export function qnorm(o: Arr, i: number): void {
  const l = 1 / (Math.sqrt(o[i] * o[i] + o[i + 1] * o[i + 1] + o[i + 2] * o[i + 2] + o[i + 3] * o[i + 3]) || 1);
  o[i] *= l; o[i + 1] *= l; o[i + 2] *= l; o[i + 3] *= l;
}
/** Shortest-path normalised lerp. */
export function qnlerp(o: Arr, i: number, a: Arr, j: number, b: Arr, k: number, t: number): void {
  const s = a[j] * b[k] + a[j + 1] * b[k + 1] + a[j + 2] * b[k + 2] + a[j + 3] * b[k + 3] < 0 ? -t : t, r = 1 - t;
  o[i] = a[j] * r + b[k] * s; o[i + 1] = a[j + 1] * r + b[k + 1] * s; o[i + 2] = a[j + 2] * r + b[k + 2] * s; o[i + 3] = a[j + 3] * r + b[k + 3] * s;
  qnorm(o, i);
}
/** Scales the angle of a rotation (from identity), good for t in 0..1. */
export function qscale(o: Arr, i: number, a: Arr, j: number, t: number): void {
  const s = a[j + 3] < 0 ? -1 : 1, x = a[j] * s, y = a[j + 1] * s, z = a[j + 2] * s, w = a[j + 3] * s;
  const l = Math.sqrt(x * x + y * y + z * z);
  if (l < 1e-7) { qset(o, i, 0, 0, 0, 1); return; }
  const h = Math.atan2(l, w) * t, k = Math.sin(h) / l;
  qset(o, i, x * k, y * k, z * k, Math.cos(h));
}
/** Rotation about a unit axis. */
export function qaxis(o: Arr, i: number, x: number, y: number, z: number, ang: number): void {
  const s = Math.sin(ang / 2); qset(o, i, x * s, y * s, z * s, Math.cos(ang / 2));
}
/** Euler in the order yaw * pitch * roll (Y, X, Z). */
export function qypr(o: Arr, i: number, yaw: number, pitch: number, roll: number): void {
  const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cx = Math.cos(pitch / 2), sx = Math.sin(pitch / 2), cz = Math.cos(roll / 2), sz = Math.sin(roll / 2);
  o[i] = cy * sx * cz + sy * cx * sz; o[i + 1] = sy * cx * cz - cy * sx * sz; o[i + 2] = cy * cx * sz - sy * sx * cz; o[i + 3] = cy * cx * cz + sy * sx * sz;
}
/** Shortest rotation between two directions (need not be unit length). */
export function qbetween(o: Arr, i: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number): void {
  const la = Math.sqrt(ax * ax + ay * ay + az * az) || 1, lb = Math.sqrt(bx * bx + by * by + bz * bz) || 1, l = la * lb;
  const w = l + ax * bx + ay * by + az * bz;
  if (w < 1e-6 * l) { if (Math.abs(ax) < 0.9 * la) qset(o, i, 0, az, -ay, 0); else qset(o, i, -az, 0, ax, 0); qnorm(o, i); return; }
  o[i] = ay * bz - az * by; o[i + 1] = az * bx - ax * bz; o[i + 2] = ax * by - ay * bx; o[i + 3] = w; qnorm(o, i);
}
/** o = q * v */
export function qrot(o: Arr, i: number, q: Arr, j: number, x: number, y: number, z: number): void {
  const qx = q[j], qy = q[j + 1], qz = q[j + 2], qw = q[j + 3];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  o[i] = x + qw * tx + qy * tz - qz * ty; o[i + 1] = y + qw * ty + qz * tx - qx * tz; o[i + 2] = z + qw * tz + qx * ty - qy * tx;
}
/** Rotation vector (short way). */
export function qlog(o: Arr, i: number, q: Arr, j: number): void {
  const s = q[j + 3] < 0 ? -1 : 1, x = q[j] * s, y = q[j + 1] * s, z = q[j + 2] * s, l = Math.sqrt(x * x + y * y + z * z);
  const k = l > 1e-7 ? (2 * Math.atan2(l, q[j + 3] * s)) / l : 2;
  o[i] = x * k; o[i + 1] = y * k; o[i + 2] = z * k;
}
/** o = exp(rotation vector) * q */
export function qexpmul(o: Arr, i: number, vx: number, vy: number, vz: number, q: Arr, j: number): void {
  const a = Math.sqrt(vx * vx + vy * vy + vz * vz), k = a > 1e-6 ? Math.sin(a / 2) / a : 0.5, w = Math.cos(a / 2);
  const ax = vx * k, ay = vy * k, az = vz * k, bx = q[j], by = q[j + 1], bz = q[j + 2], bw = q[j + 3];
  o[i] = w * bx + ax * bw + ay * bz - az * by; o[i + 1] = w * by - ax * bz + ay * bw + az * bx;
  o[i + 2] = w * bz + ax * by - ay * bx + az * bw; o[i + 3] = w * bw - ax * bx - ay * by - az * bz;
}
