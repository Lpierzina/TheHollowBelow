import { clamp } from '../sim/math.ts';

/** How far a body reaches ahead of and behind its middle, and how thick it is, for those that go on four legs or wings. */
const LONG: Record<string, [number, number]> = { fen: [0.55, 0.22], onyx: [0.55, 0.2], bristle: [0.34, 0.24], rune: [0.14, 0.1], skitterer: [0.28, 0.26], stalker: [0.6, 0.32], crawler: [0.6, 0.5] };
/** How much of a figure may be drawn with the camera where it is: all of it from a step away, none once the lens would be inside the body. */
export function room(kind: string, v: { x: number; y: number; z: number; yaw: number }, h: number, cam: { x: number; y: number; z: number }): number {
  const g = LONG[kind], r = g ? g[1] : kind === 'orc' ? 0.42 : kind === 'warbraid' || kind === 'longbow' || kind === 'champion' ? 0.32 : 0.27; let x = cam.x - v.x, y = cam.y - v.y, z = cam.z - v.z;
  if (g) { const s = Math.sin(v.yaw), c = Math.cos(v.yaw), t = clamp(x * s + z * c, -g[0], g[0]); x -= s * t; z -= c * t; y -= h * 0.6; } else y -= clamp(y, 0.3, h - 0.15);
  return clamp((Math.hypot(x, y, z) - r - 0.2) / 0.2, 0, 1);
}
