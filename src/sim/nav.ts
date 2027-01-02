import { init, importNavMesh, NavMeshQuery, QueryFilter, type NavMesh } from '@recast-navigation/core';
import { DIGS, DOORS, LIFT, SHUT } from '../world/entities.ts';
import type { Vec3 } from './math.ts';

let ready: Promise<void> | null = null;
export const initNav = (): Promise<void> => (ready ??= init());

interface Block { id: string; x: number; y: number; z: number; hx: number; hy: number; hz: number; cs: number; sn: number }
/** The other way, for gates that can be walked round, from behind them on: the passage behind the return gate is open at its upper end; and past the rubble there are passages that belong to another companion, and beside them the gate. */
const ROUND: Record<string, Vec3[]> = { gate3: [{ x: 24, y: -6, z: -32.4 }, { x: 9.5, y: -6, z: -46 }, { x: 38, y: -7.6, z: -35.3 }] }; for (const c of ['f', 'b']) ROUND['shut_collapse_' + c] = [{ x: 38, y: -7.6, z: -35.3 }];
export interface PathResult { pts: Vec3[]; /** Path reaches the goal. */ complete: boolean; /** First closed door or dig plug on the way, if any. */ blocked: string | null }

/** Path queries over the baked navigation meshes. Doors are tested against the path instead of re-cutting the mesh. */
export class Nav {
  private meshes: Record<'human' | 'small', { nav: NavMesh; q: NavMeshQuery }>;
  private blocks: Block[] = [];
  private filter = new QueryFilter();
  isOpen: (id: string) => boolean = () => false;
  constructor(human: Uint8Array, small: Uint8Array) {
    const mk = (d: Uint8Array) => { const { navMesh } = importNavMesh(d); return { nav: navMesh, q: new NavMeshQuery(navMesh, { maxNodes: 6000 }) }; };
    this.meshes = { human: mk(human), small: mk(small) };
    this.filter.includeFlags = 0xffff; this.filter.excludeFlags = 0;
    const D = Math.PI / 180;
    for (const d of DOORS) this.blocks.push({ id: d.id, x: d.p[0], y: d.p[1] + (d.bridge ? 0 : d.lift), z: d.p[2], hx: d.half[0] + 0.2, hy: d.half[1] + (d.bridge ? 2 : 0.6), hz: d.half[2] + 0.15, cs: Math.cos(d.yaw * D), sn: Math.sin(d.yaw * D) });
    for (const d of DIGS) if (d.id !== 'dug_arena_b') this.blocks.push({ id: d.id, x: d.p[0], y: d.p[1] + 0.6, z: d.p[2], hx: 1, hy: 1, hz: 0.55, cs: Math.cos(d.yaw * D), sn: Math.sin(d.yaw * D) });
    for (const d of SHUT) this.blocks.push({ id: d.id, x: d.p[0], y: d.p[1] + 0.6, z: d.p[2], hx: 1, hy: 1, hz: 0.55, cs: Math.cos(d.yaw * D), sn: Math.sin(d.yaw * D) });
    for (const w of ['top', 'bottom'] as const) this.blocks.push({ id: 'lift_' + w, x: LIFT.x, y: LIFT[w] + 0.6, z: LIFT.z, hx: LIFT.half, hy: 1.2, hz: LIFT.half, cs: 1, sn: 0 });
  }
  nearest(k: 'human' | 'small', p: Vec3, ext = 1.5): Vec3 | null {
    const r = this.meshes[k].q.findNearestPoly(p, { halfExtents: { x: ext, y: 1.6, z: ext }, filter: this.filter });
    return r.nearestRef ? { x: r.nearestPoint.x, y: r.nearestPoint.y, z: r.nearestPoint.z } : null;
  }
  /** Whether someone standing here could walk or drop down to ground that is part of the world's paths. */
  connected(k: 'human' | 'small', p: Vec3): boolean {
    return !!this.meshes[k].q.findNearestPoly({ x: p.x, y: p.y - 3, z: p.z }, { halfExtents: { x: 2.2, y: 4, z: 2.2 }, filter: this.filter }).nearestRef;
  }
  /** The way from here to there. The shortest one may lead through a gate that is still shut although there is another way round: then that one. */
  path(k: 'human' | 'small', a: Vec3, b: Vec3): PathResult {
    const r = this.straight(k, a, b), via = r.complete && r.blocked ? ROUND[r.blocked] : undefined; if (!via) return r;
    const go = (l: Vec3[]): PathResult | null => { const pts: Vec3[] = []; for (let i = 0; i + 1 < l.length; i++) { const q = this.straight(k, l[i], l[i + 1]); if (!q.complete || q.blocked) return null; pts.push(...(i ? q.pts.slice(1) : q.pts)); } return { pts, complete: true, blocked: null }; };
    return go([a, ...via, b]) ?? go([a, ...[...via].reverse(), b]) ?? r;
  }
  private straight(k: 'human' | 'small', a: Vec3, b: Vec3): PathResult {
    const r = this.meshes[k].q.computePath(a, b, { halfExtents: { x: 1.4, y: 2, z: 1.4 }, filter: this.filter, maxPathPolys: 512, maxStraightPathPoints: 256 });
    if (!r.success || !r.path.length) return { pts: [], complete: false, blocked: null };
    const pts = r.path.map((p) => ({ x: p.x, y: p.y, z: p.z })), e = pts[pts.length - 1];
    let blocked: string | null = null;
    for (let i = 0; i + 1 < pts.length && !blocked; i++) blocked = this.hit(pts[i], pts[i + 1]);
    return { pts, complete: Math.hypot(e.x - b.x, e.z - b.z) < 1.3 && Math.abs(e.y - b.y) < 2.2, blocked };
  }
  private hit(a: Vec3, b: Vec3): string | null {
    for (const o of this.blocks) {
      if (Math.min(a.x, b.x) > o.x + 4 || Math.max(a.x, b.x) < o.x - 4 || Math.min(a.z, b.z) > o.z + 4 || Math.max(a.z, b.z) < o.z - 4) continue;
      if (this.isOpen(o.id)) continue;
      // slab test in door space
      const L = (p: Vec3) => { const dx = p.x - o.x, dz = p.z - o.z; return [dx * o.cs - dz * o.sn, p.y + 0.6 - o.y, dx * o.sn + dz * o.cs]; };
      const s = L(a), e = L(b), h = [o.hx, o.hy, o.hz]; let t0 = 0, t1 = 1, ok = true;
      for (let i = 0; i < 3; i++) { const d = e[i] - s[i]; if (Math.abs(d) < 1e-6) { if (Math.abs(s[i]) > h[i]) { ok = false; break; } continue; } let u = (-h[i] - s[i]) / d, v = (h[i] - s[i]) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) { ok = false; break; } }
      if (ok) return o.id;
    }
    return null;
  }
}

/** Follows a computed path with periodic refresh. */
export class PathFollower {
  pts: Vec3[] = []; i = 0; complete = false; blocked: string | null = null;
  private timer = 0; private goal: Vec3 = { x: 1e9, y: 0, z: 0 };
  private readonly tip: Vec3 = { x: 0, y: 0, z: 0 };
  clear(): void { this.pts = []; this.i = 0; this.timer = 0; this.goal.x = 1e9; }
  /** Returns the current corner to steer toward, or null when there is nowhere to go. */
  update(nav: Nav, k: 'human' | 'small', from: Vec3, to: Vec3, dt: number, refresh = 0.6): Vec3 | null {
    this.timer -= dt;
    if (this.timer <= 0 || Math.hypot(this.goal.x - to.x, this.goal.z - to.z) > 1.2) {
      const r = nav.path(k, from, to);
      this.pts = r.pts; this.i = r.pts.length > 1 ? 1 : 0; this.complete = r.complete; this.blocked = r.blocked;
      this.goal.x = to.x; this.goal.y = to.y; this.goal.z = to.z; this.timer = refresh * (0.8 + Math.random() * 0.4);
    }
    while (this.i < this.pts.length - 1 && Math.hypot(this.pts[this.i].x - from.x, this.pts[this.i].z - from.z) < 0.45 && Math.abs(this.pts[this.i].y - from.y) < 1.6) this.i++;
    const c = this.pts[this.i] ?? null;
    // on the last stretch, follow the goal as it moves instead of running to where it was
    if (c && this.complete && this.i === this.pts.length - 1) { this.tip.x = c.x + to.x - this.goal.x; this.tip.y = c.y; this.tip.z = c.z + to.z - this.goal.z; return this.tip; }
    return c;
  }
}
