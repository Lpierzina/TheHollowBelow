export interface Vec3 { x: number; y: number; z: number }
export const v3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
export const fromA = (a: readonly [number, number, number]): Vec3 => ({ x: a[0], y: a[1], z: a[2] });
export const copy = (o: Vec3, a: Vec3): Vec3 => { o.x = a.x; o.y = a.y; o.z = a.z; return o; };
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const dist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const distXZ = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);
/** Exponential approach, independent of tick rate. */
export const damp = (a: number, b: number, rate: number, dt: number) => b + (a - b) * Math.exp(-rate * dt);
export const wrap = (a: number) => { a = (a + Math.PI) % (Math.PI * 2); return a < 0 ? a + Math.PI : a - Math.PI; };
export const angDiff = (to: number, from: number) => wrap(to - from);
export const turnTo = (a: number, b: number, max: number) => wrap(a + clamp(angDiff(b, a), -max, max));
export const yawTo = (a: Vec3, b: Vec3) => Math.atan2(b.x - a.x, b.z - a.z);
export const inBox = (p: Vec3, b: readonly number[]) => p.x >= b[0] && p.y >= b[1] && p.z >= b[2] && p.x <= b[3] && p.y <= b[4] && p.z <= b[5];
