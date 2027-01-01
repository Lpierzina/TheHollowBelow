import { CRAWL, type Knot } from '../data/crawl.ts';
import type { Vec3 } from './math.ts';

/** A closed way over somebody's body: the knots, how many metres along it each of them lies, and how long it is. */
export interface Track { knots: Knot[]; at: number[]; len: number }
const tracks = new Map<string, Track>();
export const crawls = (kind: string): boolean => kind in CRAWL;
export function track(kind: string): Track {
  let t = tracks.get(kind); if (t) return t; const knots = CRAWL[kind], at = [0]; for (let i = 0; i < knots.length; i++) { const a = knots[i].p, b = knots[(i + 1) % knots.length].p; at.push(at[i] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])); }
  tracks.set(kind, (t = { knots, len: at.pop()!, at })); return t;
}
/** The knot before a point `s` metres along, and how far it is from there to the next one, 0..1. */
export function between(t: Track, s: number): [number, number] {
  const m = ((s % t.len) + t.len) % t.len; let i = t.at.length - 1; while (i > 0 && t.at[i] > m) i--; const end = i + 1 < t.at.length ? t.at[i + 1] : t.len; return [i, (m - t.at[i]) / (end - t.at[i] || 1)];
}
/** Through b and c, with a before and d after them. */
export const through = (a: number, b: number, c: number, d: number, f: number): number => b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
/** The place on the body, and the way out from it, in the frame of somebody standing in the rest pose: x to its left, y up, z ahead. */
export function spot(kind: string, s: number, p: Vec3, n: Vec3): void {
  const t = track(kind), [i, f] = between(t, s), N = t.knots.length, k = [(i + N - 1) % N, i, (i + 1) % N, (i + 2) % N].map((j) => t.knots[j]), up = kind === 'crawler'; // that one lies on its back
  const c = (q: 'p' | 'n', j: number): number => through(k[0][q][j], k[1][q][j], k[2][q][j], k[3][q][j], f); p.x = c('p', 0); p.y = c('p', 1); p.z = c('p', 2); n.x = c('n', 0); n.y = c('n', 1); n.z = c('n', 2); const l = Math.hypot(n.x, n.y, n.z) || 1; n.x /= l; n.y /= l; n.z /= l;
  if (up) { p.x = -p.x; p.y = 0.86 - p.y; n.x = -n.x; n.y = -n.y; }
}
