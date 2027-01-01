import RAPIER from '@dimforge/rapier3d-compat';
import type { TerrainChunk } from '../world/terrain.ts';
import { stoneBoxes, STONES } from '../data/lessons.ts';
import { placedBoxes, type Placed, type PropTable, type WorldBox } from '../world/props.ts';
import { DIGS, DOORS, LIFT, NO_FOOTING, SHUT, WAYLIGHTS, INTERACTS } from '../world/entities.ts';
import { PLAYFIELD } from '../world/layout_play.ts';
import { clamp, type Vec3 } from './math.ts';

export const G = { TERRAIN: 1, PROP: 2, DOOR: 4, BOUND: 8, ACTOR: 16, /** Only people are held back by these. */ FOLK: 32 } as const;
export const SOLID = G.TERRAIN | G.PROP | G.DOOR;
const groups = (member: number, filter: number) => ((member << 16) | filter) >>> 0;
const query = (mask: number) => groups(0xffff, mask);

let ready: Promise<void> | null = null;
export const initPhysics = (): Promise<void> => (ready ??= RAPIER.init() as unknown as Promise<void>);

/** Kinematic capsule. `p` is the feet position. */
export class Body {
  readonly p: Vec3 = { x: 0, y: 0, z: 0 };
  grounded = false;
  /** Horizontal wall contact normal from the last move (0 when free). */
  wallX = 0; wallZ = 0;
  headHit = false;
  /** What this body is stopped by. */
  wall = SOLID | G.BOUND;
  private col: RAPIER.Collider;
  private kcc: RAPIER.KinematicCharacterController;
  private snap = true;
  private readonly w: RAPIER.World;
  r: number; h: number; private readonly up: number;
  constructor(w: RAPIER.World, r: number, h: number, step: number) {
    this.w = w; this.r = r; this.h = h; this.up = step;
    this.col = w.createCollider(RAPIER.ColliderDesc.capsule(Math.max(0.01, h / 2 - r), r).setCollisionGroups(groups(G.ACTOR, 0)));
    this.kcc = w.createCharacterController(0.025);
    this.kcc.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    this.kcc.setMinSlopeSlideAngle((54 * Math.PI) / 180);
    this.kcc.enableAutostep(step, 0.12, false);
    this.kcc.enableSnapToGround(0.32);
    this.kcc.setApplyImpulsesToDynamicBodies(false);
  }
  setHeight(h: number): void { if (Math.abs(h - this.h) < 1e-3) return; this.h = h; this.col.setHalfHeight(Math.max(0.01, h / 2 - this.r)); this.sync(); }
  setSnap(on: boolean): void { if (on === this.snap) return; this.snap = on; if (on) this.kcc.enableSnapToGround(0.32); else this.kcc.disableSnapToGround(); }
  private sync(): void { this.col.setTranslation({ x: this.p.x, y: this.p.y + this.h / 2, z: this.p.z }); }
  teleport(x: number, y: number, z: number): void { this.p.x = x; this.p.y = y; this.p.z = z; this.grounded = false; this.sync(); }
  /** Sweeps from an offset and says how far it got. */
  private sweep(ox: number, oy: number, oz: number, x: number, y: number, z: number, mask: number): RAPIER.Vector {
    this.col.setTranslation({ x: this.p.x + ox, y: this.p.y + oy + this.h / 2, z: this.p.z + oz });
    this.kcc.computeColliderMovement(this.col, { x, y, z }, undefined, query(mask)); return this.kcc.computedMovement();
  }
  /**
   * Up, over and down again onto a low edge. The controller's own step now and then catches on one, above all where the ground
   * before it is uneven, and whoever walks there would stand against a plank for good. For made things, and for bare rock only
   * where it is level on top: else an animal would cling to a lip that it ought to slide from.
   */
  private stepUp(dx: number, dz: number, mask: number): boolean {
    const d = Math.hypot(dx, dz), f = Math.max(d, this.r * 0.24 + 0.07) / d, x = dx * f, z = dz * f, snap = this.snap;
    this.setSnap(false);
    try {
      const u = this.sweep(0, 0, 0, 0, this.up, 0, mask).y; if (!(u > 0.05)) return false;
      const m = this.sweep(0, u, 0, x, 0, z, mask); if (m.x * x + m.z * z < (x * x + z * z) * 0.8 || Math.abs(m.y) > 0.05) return false;
      const n = this.sweep(m.x, u + m.y, m.z, 0, -u - m.y, 0, mask), gain = u + m.y + n.y; if (!this.kcc.computedGrounded() || gain < 0.04 || Math.hypot(n.x, n.z) > 0.03) return false;
      this.p.x += m.x + n.x; this.p.y += gain; this.p.z += m.z + n.z; return true;
    } finally { this.setSnap(snap); this.sync(); }
  }
  /** Whether the rock ahead is a low step with level ground on it, and not the foot of a slope. */
  private shelf(dx: number, dz: number, mask: number): boolean {
    const d = Math.hypot(dx, dz), top = this.up + 0.06, hs: number[] = [];
    for (const far of [this.r + 0.1, this.r + 0.28]) { const h = this.w.castRayAndGetNormal(new RAPIER.Ray({ x: this.p.x + (dx / d) * far, y: this.p.y + top, z: this.p.z + (dz / d) * far }, { x: 0, y: -1, z: 0 }), top, true, undefined, query(mask), this.col); if (!h || h.normal.y < 0.85) return false; hs.push(top - h.timeOfImpact); }
    return hs[0] > 0.05 && hs[0] < this.up && Math.abs(hs[1] - hs[0]) < 0.12;
  }
  /**
   * A single steep facet of rock, a hand high, met head-on stops a foot dead although there is level ground right behind it. So the foot is
   * lifted over it, but only where it comes down on something one can stand on: on a slope that is steep all the way nobody gains a step.
   */
  private lip(dx: number, dz: number, mask: number): boolean {
    const d = Math.hypot(dx, dz), f = Math.max(d, 0.05) / d, x = dx * f, z = dz * f, snap = this.snap, { x: px, y: py, z: pz } = this.p; this.setSnap(false);
    try {
      for (const up of [0.06, 0.13]) {
        const u = this.sweep(0, 0, 0, 0, up, 0, mask).y; if (!(u > up * 0.8)) return false; const m = this.sweep(0, u, 0, x, 0, z, mask); if (!(m.x * x + m.z * z > (x * x + z * z) * 0.7) || m.y > 0.03) continue;
        const n = this.sweep(m.x, u + m.y, m.z, 0, -u - m.y - 0.02, 0, mask), gain = u + m.y + n.y; if (!this.kcc.computedGrounded() || gain < -0.03 || gain > up || Math.hypot(n.x, n.z) > 0.03) continue;
        this.p.x += m.x + n.x; this.p.y += gain; this.p.z += m.z + n.z; if (this.probe((this.toe ??= new RAPIER.Ball(this.r * 0.4)), mask, 0.68)) return true; this.p.x = px; this.p.y = py; this.p.z = pz;
      }
      return false;
    } finally { this.setSnap(snap); this.sync(); }
  }
  /**
   * Resting exactly on a corner, the controller sometimes finds no way at all where there is one along the side, and whoever
   * leans on it is held for good. A hair's breadth away from the corner it slides past as it should.
   */
  private freed(dx: number, dy: number, dz: number, mask: number): boolean {
    const l = Math.hypot(this.wallX, this.wallZ), nx = this.wallX / l, nz = this.wallZ / l, into = dx * nx + dz * nz, x = dx - nx * Math.min(0, into), z = dz - nz * Math.min(0, into), along = x * x + z * z;
    if (along < (dx * dx + dz * dz) * 0.1) return false; const m = this.sweep(nx * 0.012, 0, nz * 0.012, x, dy, z, mask), ok = Number.isFinite(m.x + m.y + m.z) && m.x * x + m.z * z > along * 0.3;
    if (ok) { this.grounded = this.kcc.computedGrounded(); this.p.x += nx * 0.012 + m.x; this.p.y += m.y; this.p.z += nz * 0.012 + m.z; this.grounded &&= this.footing(mask); } this.sync(); return ok;
  }
  /**
   * Falling, with a steep lip of rock under one side: nothing to stand on, yet the controller takes it for ground and holds whoever
   * touches it where they are. So they come away from it a little, and go on down.
   */
  private slip(x: number, z: number, dy: number, mask: number): void {
    const l = Math.hypot(x, z), a = Math.atan2(x, z);
    // straight away from it first; wedged between two, whichever way is open
    for (let i = l < 0.02 ? 1 : 0; i <= 8; i++) {
      const t = i ? a + i * 0.7854 : a, out = i ? 0.07 : 0.03, m = this.sweep(0, 0, 0, Math.sin(t) * out, 0, Math.cos(t) * out, mask); if (!Number.isFinite(m.x + m.y + m.z)) continue;
      const d = this.sweep(m.x, 0, m.z, 0, dy, 0, mask); if (!Number.isFinite(d.x + d.y + d.z) || d.y > dy * 0.4) continue;
      this.p.x += m.x + d.x; this.p.y += d.y; this.p.z += m.z + d.z; this.grounded = this.kcc.computedGrounded() && this.footing(mask); this.sync(); return;
    }
    this.grounded = l < 0.35; this.sync(); // held on all sides: then that is where they stand
  }
  /**
   * Whether there is something under the feet. To the controller every wall that leans back by a hair is ground as well, and with a
   * fresh jump from each touch anybody could hop up a cliff.
   */
  private footing(mask: number): boolean { return this.probe((this.ball ??= new RAPIER.Ball(this.r * 0.9)), mask) || this.probe((this.toe ??= new RAPIER.Ball(this.r * 0.4)), mask); }
  /** A wide ball finds the edges people stand on; a narrow one the floor where something leans against them. */
  private probe(b: RAPIER.Ball, mask: number, flat = 0.34): boolean {
    const h = this.w.castShape({ x: this.p.x, y: this.p.y + b.radius + 0.08, z: this.p.z }, { x: 0, y: 0, z: 0, w: 1 }, { x: 0, y: -1, z: 0 }, b, 0, 0.34, false, undefined, query(mask), this.col);
    return !!h && h.normal1.y > flat;
  }
  private ball: RAPIER.Ball | null = null; private toe: RAPIER.Ball | null = null;
  move(dx: number, dy: number, dz: number, mask = this.wall): void {
    const stood = this.grounded; this.sync();
    this.kcc.computeColliderMovement(this.col, { x: dx, y: dy, z: dz }, undefined, query(mask));
    const m = this.kcc.computedMovement();
    this.grounded = this.kcc.computedGrounded();
    this.wallX = 0; this.wallZ = 0; this.headHit = false; let made = false, offX = 0, offZ = 0, off = 0;
    for (let i = 0; i < this.kcc.numComputedCollisions(); i++) {
      const c = this.kcc.computedCollision(i), n = c?.normal1;
      if (!n) continue; offX += n.x; offZ += n.z; off++;
      if (Math.abs(n.y) < 0.95 && c.collider && ((c.collider.collisionGroups() >>> 16) & (G.PROP | G.DOOR))) made = true;
      if (Math.abs(n.y) < 0.5) { this.wallX += n.x; this.wallZ += n.z; } else if (n.y < -0.5) this.headHit = true;
    }
    const l = Math.hypot(this.wallX, this.wallZ); if (l > 1) { this.wallX /= l; this.wallZ /= l; }
    const want = dx * dx + dz * dz, ran = m.x * dx + m.z * dz;
    if (stood && this.snap && want > 1e-4 && ran < want * 0.3 && m.y < 0.05 && (made || this.shelf(dx, dz, mask)) && this.stepUp(dx, dz, mask)) { this.grounded = true; this.wallX = this.wallZ = 0; return; }
    if (l > 0.3 && want > 1e-6 && m.x * m.x + m.z * m.z < want * 0.02 && this.freed(dx, dy, dz, mask)) return;
    if (l < 0.3 && stood && this.snap && !this.headHit && want > 1e-5 && m.x * m.x + m.z * m.z < want * 0.02 && this.lip(dx, dz, mask)) { this.grounded = true; return; }
    if (Number.isFinite(m.x + m.y + m.z)) { this.p.x += m.x; this.p.y += m.y; this.p.z += m.z; }
    this.grounded &&= this.footing(mask); this.sync(); if (!this.grounded && dy < -0.005 && m.y > dy * 0.2) this.slip(offX / Math.max(1, off), offZ / Math.max(1, off), dy, mask);
  }
  dispose(): void { this.w.removeCollider(this.col, false); this.w.removeCharacterController(this.kcc); }
}

interface Dyn { col: RAPIER.Collider; enabled: boolean }

export class Physics {
  readonly w: RAPIER.World;
  private flagged: { on?: string; off?: string; col: RAPIER.Collider }[] = [];
  private dyn = new Map<string, Dyn>();
  readonly boxes: WorldBox[] = [];
  private lift!: RAPIER.Collider; private liftRails: RAPIER.Collider[] = [];
  private ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  constructor(terrain: TerrainChunk[], placed: Placed[], table: PropTable) {
    this.w = new RAPIER.World({ x: 0, y: 0, z: 0 });
    for (const c of terrain) if (!(c.far && c.max[1] < -58)) this.w.createCollider(RAPIER.ColliderDesc.trimesh(c.positions, c.indices).setCollisionGroups(groups(G.TERRAIN, 0xffff)));
    for (const q of placed) for (const b of placedBoxes(q, table)) {
      this.boxes.push(b);
      const col = this.box(b.c, b.h, b.yaw, G.PROP);
      if (b.on || b.off) this.flagged.push({ on: b.on, off: b.off, col });
    }
    const D = Math.PI / 180;
    for (const d of DOORS) this.dyn.set(d.id, { col: this.box([d.p[0], d.p[1] + d.lift, d.p[2]], d.half, d.yaw * D, G.DOOR), enabled: true });
    for (const d of DIGS) if (d.id !== 'dug_arena_b') this.dyn.set(d.id, { col: this.box([d.p[0], d.p[1] + 0.6, d.p[2]], [0.95, 0.75, 0.45], d.yaw * D, G.DOOR), enabled: true });
    for (const d of SHUT) { const col = this.box([d.p[0], d.p[1] + 0.6, d.p[2]], [0.95, 0.75, 0.45], d.yaw * D, G.DOOR); col.setEnabled(false); this.dyn.set(d.id, { col, enabled: false }); }
    for (const l of WAYLIGHTS) this.box([l.p[0], l.p[1] + 0.6, l.p[2]], [0.34, 0.7, 0.34], 0, G.PROP);
    for (const q of STONES) for (const b of stoneBoxes(q)) this.box(b.c, b.h, b.yaw, G.PROP);
    for (const i of INTERACTS) if (i.prop && table[i.prop] && !['claw_marks', 'pressure_drum'].includes(i.prop)) for (const b of placedBoxes({ prop: i.prop, p: i.p, r: [0, (i.yaw ?? 0) * D, 0], s: [1, 1, 1], region: i.region, solid: true }, table)) this.box(b.c, b.h, b.yaw, G.PROP);
    // lift platform with railings on the shaft sides
    this.lift = this.box([LIFT.x, LIFT.bottom - 0.15, LIFT.z], [LIFT.half, 0.15, LIFT.half], 0, G.DOOR);
    for (const s of [-1, 1]) this.liftRails.push(this.box([LIFT.x + s * LIFT.half, LIFT.bottom + 0.6, LIFT.z], [0.08, 0.6, LIFT.half], 0, G.DOOR));
    // closes the shaft at the upper landing while the platform is elsewhere
    this.dyn.set('lift_gate', { col: this.box([LIFT.x, LIFT.top + 1.1, LIFT.z + 2.85], [2.4, 1.6, 0.12], 0, G.DOOR), enabled: true });
    const [x0, z0, x1, z1] = PLAYFIELD, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    for (const [c, h] of [[[x0 - 0.5, 4, cz], [0.5, 30, 40]], [[x1 + 0.5, 4, cz], [0.5, 30, 40]], [[cx, 4, z1 + 0.5], [44, 30, 0.5]], [[-24, 14, z0 - 1.5], [18.5, 30, 0.5]], [[24, 14, z0 - 1.5], [18.5, 30, 0.5]]] as [[number, number, number], [number, number, number]][]) this.box(c, h, 0, G.BOUND);
    for (const b of NO_FOOTING) this.box([(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2], [(b[3] - b[0]) / 2, (b[4] - b[1]) / 2, (b[5] - b[2]) / 2], 0, G.FOLK);
    this.w.step();
  }
  private box(c: readonly number[], h: readonly number[], yaw: number, g: number): RAPIER.Collider {
    return this.w.createCollider(RAPIER.ColliderDesc.cuboid(Math.max(h[0], 0.02), Math.max(h[1], 0.02), Math.max(h[2], 0.02)).setTranslation(c[0], c[1], c[2]).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }).setCollisionGroups(groups(g, 0xffff)));
  }
  setFlags(has: (f: string) => boolean): void {
    for (const f of this.flagged) f.col.setEnabled((!f.on || has(f.on)) && (!f.off || !has(f.off)));
  }
  setBlocked(id: string, on: boolean): void { const d = this.dyn.get(id); if (d && d.enabled !== on) { d.enabled = on; d.col.setEnabled(on); } }
  setLift(y: number): void {
    this.lift.setTranslation({ x: LIFT.x, y: y - 0.15, z: LIFT.z });
    this.liftRails.forEach((r, i) => r.setTranslation({ x: LIFT.x + (i ? 1 : -1) * LIFT.half, y: y + 0.6, z: LIFT.z }));
  }
  step(): void { this.w.step(); }
  body(r: number, h: number, step: number): Body { return new Body(this.w, r, h, step); }
  /** Distance to the first hit, or -1. */
  cast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, mask: number = SOLID): number {
    this.ray.origin.x = ox; this.ray.origin.y = oy; this.ray.origin.z = oz; this.ray.dir.x = dx; this.ray.dir.y = dy; this.ray.dir.z = dz;
    const h = this.w.castRay(this.ray, max, true, undefined, query(mask));
    return h ? h.timeOfImpact : -1;
  }
  readonly normal: Vec3 = { x: 0, y: 1, z: 0 };
  /** Ground height below a point, or NaN. Leaves the surface normal in `normal`. */
  ground(x: number, y: number, z: number, up = 1, down = 6, mask: number = SOLID): number {
    this.ray.origin.x = x; this.ray.origin.y = y + up; this.ray.origin.z = z; this.ray.dir.x = 0; this.ray.dir.y = -1; this.ray.dir.z = 0;
    const h = this.w.castRayAndGetNormal(this.ray, up + down, true, undefined, query(mask));
    if (!h) return NaN;
    this.normal.x = h.normal.x; this.normal.y = h.normal.y; this.normal.z = h.normal.z;
    return y + up - h.timeOfImpact;
  }
  sees(a: Vec3, b: Vec3, mask: number = SOLID): boolean {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz);
    if (l < 0.3) return true;
    const t = this.cast(a.x, a.y, a.z, dx / l, dy / l, dz / l, l - 0.2, mask);
    return t < 0;
  }
  /** Swept sphere for the camera boom and thick projectiles. Returns travel distance up to max. */
  /** Like `sweep`, but only what stands upright counts: neither floor that rises nor a roof that comes down. */
  wall(o: Vec3, dx: number, dy: number, dz: number, r: number, max: number): number {
    const s = this.w.castShape({ x: o.x, y: o.y, z: o.z }, { x: 0, y: 0, z: 0, w: 1 }, { x: dx, y: dy, z: dz }, new RAPIER.Ball(r), 0, max, true, undefined, query(SOLID)); return s && Math.abs(s.normal1.y) < 0.5 ? s.time_of_impact : max;
  }
  sweep(o: Vec3, dx: number, dy: number, dz: number, r: number, max: number, mask: number = SOLID): number {
    const s = this.w.castShape({ x: o.x, y: o.y, z: o.z }, { x: 0, y: 0, z: 0, w: 1 }, { x: dx, y: dy, z: dz }, new RAPIER.Ball(r), 0, max, true, undefined, query(mask));
    return s ? clamp(s.time_of_impact, 0, max) : max;
  }
}
