import type { Spawn } from '../world/entities.ts';
import type { Actor } from './actor.ts';
import { Enemy } from './enemy.ts';
import { angDiff, dist, distXZ, yawTo, type Vec3 } from './math.ts';
import type { Physics } from './physics.ts';
import type { Sim } from './sim.ts';

export type Tactic = 'shoot' | 'flee' | 'hide';
const GOLDEN = 2.39996;

/**
 * A goblin with a bow. It looks for a clear line, takes one shot, runs until rock stands between it and its target,
 * squats there for a moment and then comes out somewhere to do it again. Anyone who gets close makes it run early;
 * chased too often in a row it loses its nerve and stands, which is the time to hit it. The shot is one long draw, two short
 * ones, or three arrows from a flat bow; up close it has an arrow in the fist and the stave across the shins.
 */
export class Archer extends Enemy {
  tactic: Tactic = 'shoot'; /** Where it is running to, or the place it means to shoot from. */ spot: Vec3 | null = null;
  /** Seconds left of standing its ground after being chased too often. */ winded = 0;
  private t = 0; private slow = 0; private flights = 0; private loosed = false; private scared = false; private think = 0;
  /** Hiding places it could not get to, and where it was a moment ago while running. */
  private readonly shun: Vec3[] = []; private ranAt: Vec3 = { x: 0, y: 0, z: 0 }; private ranT = 0;
  constructor(sp: Spawn, phys: Physics) { super(sp, phys); this.patience = 12; }

  protected override chase(sim: Sim, dt: number, visible: Actor | null): void {
    const T = this.quarry(sim, dt, visible); if (T && this.astray(sim, T, dt)) return; this.crouch = false; this.winded -= dt; this.think -= dt; this.care = this.winded > 0 ? 0.45 : 1; // out of breath it is no longer so nimble
    if (!T) { this.tactic = 'shoot'; this.spot = null; this.flights = 0; this.winded = 0; return; }
    this.look = T.chest(); this.chatter(sim);
    const near = this.nearest(sim);
    if (this.loosed) { this.loosed = false; this.flights = 0; this.run(sim, T); }
    else if (this.scared) { this.scared = false; if (this.tactic !== 'flee') this.run(sim, T); }
    switch (this.tactic) {
      case 'shoot': this.aim(sim, dt, T, near); break;
      case 'flee': this.flee(sim, dt, T); break;
      case 'hide': this.hide(sim, dt, T, near, visible); break;
    }
  }
  /** Whoever is close enough to be frightening. */
  private nearest(sim: Sim): Actor | null { let b: Actor | null = null, d = 1e9; for (const a of sim.party) if (a.alive && sim.visibility(a) > 0 && Math.abs(a.p.y - this.p.y) < 2.4) { const q = distXZ(a.p, this.p); if (q < d) { d = q; b = a; } } return d < 4.4 ? b : null; }
  private clear(sim: Sim, from: Vec3, T: Actor): boolean { return sim.phys.sees({ x: from.x, y: from.y + this.height * 0.8, z: from.z }, T.chest()); }

  private aim(sim: Sim, dt: number, T: Actor, near: Actor | null): void {
    const d = this.def, shot = d.attacks[1], flat = distXZ(this.p, T.p), yaw = yawTo(this.p, T.p), los = this.clear(sim, this.p, T);
    if (near) {
      const gap = distXZ(this.p, near.p) - near.radius - this.radius * 0.6, y = yawTo(this.p, near.p), sees = this.clear(sim, this.p, near);
      if (sees && this.winded <= 0) { this.run(sim, near); return; }
      const k = sees ? this.option(gap, Math.min(0.5, Math.abs(angDiff(y, this.yaw)))) : null;
      if (k && !k.proj) { this.face(y, d.turn, dt); if (Math.abs(angDiff(y, this.yaw)) < 0.6 && sim.mayAttack(this)) { this.target = near; this.launch(sim, k, y); } else this.walkMove(0, 0, d.accel, dt); return; }
      if (sees && gap < 2.6) { this.steer(sim, y + Math.PI, d.walk, dt, y); return; } // backing off, bow held out in front
    }
    if (los && flat > shot.min && flat < (this.did.worn ? shot.max - 1.5 : shot.max)) { // after two of the same it comes near enough for its other shots
      this.spot = null; this.walkMove(0, 0, d.accel, dt); this.face(yaw, d.turn, dt);
      const off = Math.abs(angDiff(yaw, this.yaw)); if (off < 0.25 && sim.mayAttack(this)) { const k = this.option(flat, off); if (k?.proj) { this.launch(sim, k, yaw); if (T === sim.actor) sim.hint('archer'); } }
      return;
    }
    // no clear shot from here: creep to somewhere that has one
    if (!this.spot || this.think <= 0) { this.think = 2.5 + Math.random(); this.spot = this.vantage(sim, T) ?? { ...T.p }; }
    if (this.go(sim, this.spot, d.run * 0.72, dt)) { this.spot = null; this.think = Math.min(this.think, 0.6); this.face(yaw, d.turn, dt); }
  }
  /** Bolts for cover, or stands its ground when there is none to be had or it has been hounded for too long. */
  private run(sim: Sim, from: Actor): void {
    const to = this.flights >= 2 ? null : this.cover(sim, from); this.flights++; this.path.clear(); this.slow = 0;
    if (!to) { this.tactic = 'shoot'; this.spot = null; this.winded = 3.2; this.flights = 0; return; }
    this.tactic = 'flee'; this.spot = to; this.t = 6; this.ranT = 0; this.ranAt = { ...this.p }; if (Math.random() < 0.6) sim.sfx('goblin_flee', this.p, 0.9);
  }
  private flee(sim: Sim, dt: number, T: Actor): void {
    this.t -= dt; this.slow = this.speed < 0.8 ? this.slow + dt : 0;
    if (!this.spot || this.t <= 0 || this.slow > 0.7) { this.tactic = 'shoot'; this.spot = null; return; }
    if ((this.ranT += dt) > 0.8) { // running without getting anywhere: that place is no good, take another
      if (distXZ(this.p, this.ranAt) < 1 && distXZ(this.p, this.spot) > 1.2) { this.shun.push(this.spot); if (this.shun.length > 4) this.shun.shift(); this.flights = Math.max(0, this.flights - 1); this.run(sim, T); return; }
      this.ranT = 0; this.ranAt = { ...this.p };
    }
    if (this.go(sim, this.spot, this.def.run, dt)) {
      if (this.t > 0.8 && distXZ(this.p, this.spot) > 0.25 && this.exposed(sim, T, this.p)) { this.t = Math.min(this.t, 1.8); this.steer(sim, yawTo(this.p, this.spot), 1.8, dt); return; } // tuck in the last elbow
      this.tactic = 'hide'; this.t = 1.3 + Math.random() * 1.7; this.slow = 0; this.face(yawTo(this.p, T.p), this.def.turn, dt); }
  }
  private hide(sim: Sim, dt: number, T: Actor, near: Actor | null, visible: Actor | null): void {
    this.crouch = true; this.t -= dt; this.slow += dt; this.walkMove(0, 0, this.def.accel, dt); this.face(yawTo(this.p, T.p), this.def.turn * 0.6, dt);
    if (near && distXZ(near.p, this.p) < (near.crouch ? 1.8 : 3.4) && this.slow > 0.25) { this.run(sim, near); return; } // footsteps round the corner
    if (this.t <= 0 || (visible && this.slow > 0.5)) { this.tactic = 'shoot'; this.spot = null; this.think = 0; }
  }

  /** Ground around a point that is part of the walkable world, on a loose spiral. */
  private *around(sim: Sim, n: number, r0: number, r1: number): Generator<Vec3> {
    const a0 = Math.random() * 6.28;
    for (let i = 0; i < n; i++) { const r = r0 + (r1 - r0) * Math.sqrt((i + 0.5) / n), a = a0 + i * GOLDEN, q = sim.nav.nearest(this.navKind, { x: this.p.x + Math.cos(a) * r, y: this.p.y, z: this.p.z + Math.sin(a) * r }, 0.8); if (q && distXZ(q, this.home) < 22 && distXZ(q, this.p) > r0 * 0.7) yield q; }
  }
  /** Length of an open way to a place, or Infinity. Never leads past the one it is running from. */
  private way(sim: Sim, to: Vec3, shy: Actor | null): number {
    const r = sim.nav.path(this.navKind, this.p, to); if (!r.complete || r.blocked) return Infinity; let l = 0; const was = shy ? distXZ(shy.p, this.p) : 0;
    for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i]; l += dist(a, b); if (shy) for (let k = 0.25; k <= 1; k += 0.25) { const x = a.x + (b.x - a.x) * k - shy.p.x, z = a.z + (b.z - a.z) * k - shy.p.z; if (Math.hypot(x, z) < Math.min(3, was * 0.8)) return Infinity; } }
    return l;
  }
  private pick(sim: Sim, list: { p: Vec3; s: number }[], max: number, shy: Actor | null): Vec3 | null { list.sort((a, b) => a.s - b.s); for (const c of list.slice(0, 5)) if (this.way(sim, c.p, shy) < max) return c.p; return null; }
  /** Whether someone could see any part of it standing at `p`. */
  private exposed(sim: Sim, a: Actor, p: Vec3): boolean { const e = { x: a.p.x, y: a.p.y + a.height * 0.92, z: a.p.z }; return sim.phys.sees(e, { x: p.x, y: p.y + 0.95, z: p.z }) || sim.phys.sees(e, { x: p.x, y: p.y + 0.4, z: p.z }); }
  /** The handiest place that `from` cannot see, not even the tips of its ears. */
  cover(sim: Sim, from: Actor): Vec3 | null {
    const other = sim.party.find((a) => a !== from && a.alive), list: { p: Vec3; s: number }[] = [], ux = (this.p.x - from.p.x), uz = (this.p.z - from.p.z), ul = Math.hypot(ux, uz) || 1;
    for (const p of this.around(sim, 34, 2.2, 13)) {
      const far = distXZ(p, from.p); if (far < 4.5 || this.shun.some((q) => distXZ(q, p) < 3) || this.exposed(sim, from, p)) continue; const sx = (p.z - from.p.z) / far * 0.4, sz = -(p.x - from.p.x) / far * 0.4, edge = this.exposed(sim, from, { x: p.x + sx, y: p.y, z: p.z + sz }) || this.exposed(sim, from, { x: p.x - sx, y: p.y, z: p.z - sz });
      const d = distXZ(p, this.p), toward = ((p.x - this.p.x) * ux + (p.z - this.p.z) * uz) / (ul * (d || 1));
      list.push({ p, s: d + Math.max(0, 9 - far) + (toward < -0.3 ? 6 : 0) + (edge ? 5 : 0) + (other && sim.phys.sees(other.chest(), { x: p.x, y: p.y + 0.9, z: p.z }) ? 4 : 0) + Math.random() * 2 });
    }
    return this.pick(sim, list, 21, from);
  }
  /** A nearby place with a clear line to the target, at a comfortable distance from it. */
  vantage(sim: Sim, T: Actor): Vec3 | null {
    const list: { p: Vec3; s: number }[] = [], max = this.def.attacks[1].max - 1.5;
    for (const p of this.around(sim, 34, 1, 12)) { const far = distXZ(p, T.p); if (far < 5 || far > max || !this.clear(sim, p, T)) continue; list.push({ p, s: distXZ(p, this.p) + Math.abs(far - 9.5) * 0.6 + Math.random() * 2 }); }
    return this.pick(sim, list, 24, T);
  }
  /** Whether it means to see this shot through whoever comes at it; made up afresh for every arrow, and less likely for the wary. */
  private brave(a: object): boolean { if (this.shotOf !== a) { this.shotOf = a; this.dare = Math.random() < 0.42 - 0.5 * this.nerve; } return this.dare; }
  private shotOf: object | null = null; private dare = false;
  protected override act(sim: Sim, dt: number): void {
    const a = this.action!, k = a.atk;
    // someone is nearly on top of it and the arrow is not away yet: all but the bold ones think again
    if (k?.proj && !a.fired && a.t < k.windup * 0.85 && this.winded <= 0 && !this.brave(a)) { const n = this.nearest(sim); if (n && distXZ(n.p, this.p) < 2.6 + this.nerve * 1.6) { this.action = null; this.run(sim, n); return; } }
    super.act(sim, dt);
    if (a.atk?.proj && a.fired && this.action !== a) this.loosed = true;
  }
  override take(...o: Parameters<Enemy['take']>): ReturnType<Enemy['take']> {
    const a = this.action, drawing = !!a?.atk?.proj && !a.fired, r = super.take(...o); this.scared = this.winded <= 0;
    if (drawing && this.action === a && this.stagger <= 0) this.begin('hit', 0.32); // any blow spoils its aim
    return r;
  }
}
