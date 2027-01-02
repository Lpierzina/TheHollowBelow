import type { Spawn } from '../world/entities.ts';
import type { Actor } from './actor.ts';
import { Enemy } from './enemy.ts';
import type { Role } from './gang.ts';
import { angDiff, damp, dist, distXZ, yawTo, type Vec3 } from './math.ts';
import type { Physics } from './physics.ts';
import type { Sim } from './sim.ts';

export type Tactic = 'shoot' | 'flee' | 'hide' | 'jeer';
/** A way of mocking whoever is after it, how long that takes, and what it sounds like. */
export type Jeer = [string, number, string];
const JEERS: Jeer[] = [['taunt', 1.5, '_taunt'], ['moon', 2, '_rude'], ['beckon', 1.7, '_laugh']];
const GOLDEN = 2.39996;

/**
 * A goblin with a bow. It looks for a clear line, takes one shot, runs until rock stands between it and its target,
 * squats there for a moment and then comes out somewhere to do it again. Anyone who gets close makes it run early;
 * chased too often in a row it loses its nerve and stands, which is the time to hit it. The shot is one long draw, two short
 * ones, or three arrows from a flat bow; up close it has an arrow in the fist and the stave across the shins. Out of sight it does
 * not simply wait: it puts its head round the edge, looks, and pulls it back. What it does among others of its kind, see `Gang`.
 */
export class Archer extends Enemy {
  tactic: Tactic = 'shoot'; /** Where it is running to, or the place it means to shoot from. */ spot: Vec3 | null = null;
  /** Seconds left of standing its ground after being chased too often. */ winded = 0;
  /** Round the edge for a look: which side, where from, where to, and for how long already. */
  peek: { side: number; home: Vec3; at: Vec3; t: number; long: number } | null = null; private peekT = 1; private jeerT = 0; private cheek = 0; private hushT = 0;
  private t = 0; private slow = 0; private flights = 0; private loosed = false; private scared = false; private think = 0;
  /** Hiding places it could not get to, and where it was a moment ago while running. */
  private readonly shun: Vec3[] = []; private ranAt: Vec3 = { x: 0, y: 0, z: 0 }; private ranT = 0;
  constructor(sp: Spawn, phys: Physics) { super(sp, phys); this.patience = 12; }
  override get far(): boolean { return true; }
  protected get jeers(): Jeer[] { return JEERS; }
  /** Something to do after a shot other than running. */ protected pose(_sim: Sim, _T: Actor, _near: Actor | null): boolean { return false; }

  protected override chase(sim: Sim, dt: number, visible: Actor | null): void {
    const T = this.quarry(sim, dt, visible), role = sim.gang.of(this); if (this.tactic !== 'hide' || !T) this.peek = null; this.extra.peek = damp(this.extra.peek ?? 0, this.peek && this.peek.t > 0 ? this.peek.side : 0, 11, dt); if (T && role?.part !== 'lurk' && this.astray(sim, T, dt)) return; this.crouch = false; this.winded -= dt; this.think -= dt; this.care = this.winded > 0 ? 0.45 : 1; // out of breath it is no longer so nimble
    if (!T) { this.tactic = 'shoot'; this.spot = null; this.flights = 0; this.winded = 0; return; }
    this.look = T.chest(); this.chatter(sim);
    const near = this.nearest(sim); if (role && this.play(sim, dt, T, near, visible, role)) return;
    if (this.loosed) { this.loosed = false; this.flights = 0; if (!this.pose(sim, T, near)) this.run(sim, T); }
    else if (this.scared) { this.scared = false; if (this.tactic !== 'flee') this.run(sim, T); }
    switch (this.tactic) {
      case 'shoot': this.aim(sim, dt, T, near); break;
      case 'flee': this.flee(sim, dt, T); break;
      case 'hide': this.hide(sim, dt, T, near, visible); break;
      case 'jeer': this.tactic = 'shoot'; break;
    }
  }
  // ---- among others
  /** One of them sees you, all of them know. */
  protected override quarry(sim: Sim, dt: number, visible: Actor | null): Actor | null { if (!visible && sim.gang.size > 1 && sim.gang.of(this)) this.lost = Math.min(this.lost, sim.gang.unseen); return super.quarry(sim, dt, visible); }
  /** For how long it has not seen anybody. */
  get blind(): number { return this.lost; }
  /** Something new to do: whatever it was about, it forgets. */
  orders(_sim: Sim): void { this.spot = null; this.path.clear(); this.t = 0; this.slow = 0; this.flights = 0; this.loosed = this.scared = false; this.jeerT = 0.3 + Math.random() * 0.5; this.cheek = 0; this.tactic = 'shoot'; this.think = 0; if (this.action && !this.action.atk && this.stagger <= 0) this.action = null; }
  /** Away, and down. */
  bolt(sim: Sim): void { const T = this.target; this.winded = 0; this.flights = 0; this.loosed = this.scared = false; if (!T || !this.alive || this.caught || this.stagger > 0) return; if (this.action?.atk && this.action.t > this.action.atk.windup * 0.6) { this.scared = true; return; } this.action = null; this.run(sim, T); }
  /** Its part in the game with the bait. False: as if it were alone. */
  private play(sim: Sim, dt: number, T: Actor, near: Actor | null, visible: Actor | null, r: Role): boolean {
    const hit = this.scared, shot = this.loosed; switch (r.part) {
      case 'bait': {
        this.scared = this.loosed = false; if (!r.led && (hit || (this.tactic === 'jeer' && distXZ(T.p, this.p) < 6.2) || (near && distXZ(near.p, this.p) < 4))) { r.led = true; r.ledT = 0; this.spot = null; this.path.clear(); sim.sfx(this.kind + '_laugh', this.p, 1); }
        if (r.led) { // after me, after me
          if (!r.post) { r.post = this.cover(sim, T) ?? { ...this.home }; } if (this.tactic !== 'hide') { this.tactic = 'flee'; if (this.go(sim, r.post, this.def.run, dt)) this.squat(r.post); else if (this.exposed(sim, T, this.p) && distXZ(T.p, this.p) > 7.5 && distXZ(this.p, r.post) > 3) this.look = T.chest(); return true; }
          this.lie(sim, dt, T, visible, true); return true;
        }
        if (this.tactic !== 'jeer') { if (this.tactic === 'hide') this.peek = null; if (this.go(sim, r.stage!, this.def.run * 0.8, dt) || (distXZ(this.p, r.stage!) < 3.5 && this.clear(sim, this.p, T))) { this.tactic = 'jeer'; this.jeerT = 0.15; } else { this.tactic = 'shoot'; } return true; }
        this.jeer(sim, dt, T); return true;
      }
      case 'lurk': {
        this.loosed = false; if (hit) { this.scared = false; sim.gang.found(sim, this); return true; } if (this.tactic !== 'hide') { if (!r.post && this.think <= 0) { this.think = 0.7; r.post = this.cover(sim, T); } this.tactic = 'flee'; if (!r.post) { this.crouch = true; this.walkMove(0, 0, this.def.accel, dt); this.face(yawTo(this.p, T.p), this.def.turn, dt); return true; } if (this.go(sim, r.post, this.def.run * 0.9, dt)) this.squat(r.post); return true; }
        if (this.lie(sim, dt, T, visible, true) && this.think <= 0) { this.think = 1.2; const to = this.cover(sim, T); if (to) { r.post = to; this.tactic = 'flee'; this.path.clear(); } } return true; // seen where it squats: somewhere else, then
      }
      case 'rush': {
        if (r.late > 0) { this.scared = this.loosed = false; this.look = T.chest(); this.walkMove(0, 0, this.def.accel, dt); this.face(yawTo(this.p, T.p), this.def.turn, dt); this.extra.peek = 0; return true; }
        if (shot) { this.loosed = false; r.blows++; } if (r.blows >= 2 || hit) { r.part = 'rest'; this.scared = false; this.winded = 0; this.flights = 0; this.run(sim, T); return true; }
        this.tactic = 'shoot'; this.winded = Math.max(this.winded, 0.3); if (!r.knife) return false; // stands and shoots, and does not run from anybody until it is over
        const gap = distXZ(this.p, T.p) - T.radius - this.radius * 0.6, yaw = yawTo(this.p, T.p), off = Math.abs(angDiff(yaw, this.yaw)); if (gap > 9 || !this.reachable(T)) { r.knife = false; return false; }
        if (gap < 1.55) { this.face(yaw, this.def.turn, dt); const k = sim.mayAttack(this) && off < 0.7 ? this.option(gap, off) : null; if (k && !k.proj) { r.blows++; this.launch(sim, k, yaw); } else this.steer(sim, yaw + r.side * 1.5, this.def.walk * 1.5, dt, yaw); return true; }
        if (this.clear(sim, this.p, T) && gap < 6) this.steer(sim, yaw + r.side * Math.min(0.9, gap * 0.2), this.def.run * 0.95, dt); else this.go(sim, T.p, this.def.run, dt); return true;
      }
      case 'rest': if (this.tactic !== 'hide') return false; this.scared = this.loosed = false; if (hit || (near && distXZ(near.p, this.p) < (near.crouch ? 1.8 : 3) && this.slow > 0.25)) { this.run(sim, near ?? T); return true; } this.lie(sim, dt, T, visible, false); return true;
    }
  }
  private squat(at: Vec3): void { this.tactic = 'hide'; this.slow = 0; this.spot = { ...at }; this.peek = null; this.peekT = 0.5 + Math.random() * 1.1; }
  /** In plain sight and very pleased with itself. An arrow now and then, so that nobody gets the idea of just waiting. */
  private jeer(sim: Sim, dt: number, T: Actor): void {
    const yaw = yawTo(this.p, T.p), flat = distXZ(this.p, T.p); this.walkMove(0, 0, this.def.accel, dt); this.face(yaw, this.def.turn, dt); if ((this.jeerT -= dt) > 0 || Math.abs(angDiff(yaw, this.yaw)) > 0.35) return;
    if (!this.clear(sim, this.p, T)) { this.tactic = 'shoot'; this.jeerT = 0.2; const r = sim.gang.of(this), v = this.vantage(sim, T); if (r && v) r.stage = v; return; }
    if (this.cheek >= 2 && flat > 5 && flat < 14 && sim.mayAttack(this)) { const k = this.option(flat, 0); if (k?.proj) { this.cheek = 0; this.jeerT = 0.5; this.launch(sim, k, yaw); return; } }
    this.mock(sim); if (T === sim.actor || flat < 12) sim.gang.mocked(sim, this);
  }
  protected mock(sim: Sim): void { const J = this.jeers, j = J[(this.cheek + this.uid + Math.floor(Math.random() * 2)) % J.length]; this.cheek++; this.begin(j[0], j[1]); sim.sfx(this.kind + j[2], this.p, 1); this.jeerT = 0.35 + Math.random() * 0.8; }
  /** Out of sight, with a look round the edge every now and then. True when it can be seen where it sits. */
  private lie(sim: Sim, dt: number, T: Actor, visible: Actor | null, keen: boolean): boolean {
    this.crouch = true; this.slow += dt; const yaw = yawTo(this.p, T.p), p = this.peek; this.hushT -= dt;
    if (p) {
      p.t += dt; const out = p.t > 0 && p.t < p.long, to = out ? p.at : p.home, d = distXZ(this.p, to); if (d > 0.06) this.steer(sim, yawTo(this.p, to), Math.min(2.2, d * 7), dt, yaw); else this.walkMove(0, 0, this.def.accel, dt); this.face(yaw, this.def.turn, dt);
      if (out && p.t > 0.45 && distXZ(T.p, this.p) < 14 && Math.abs(angDiff(yawTo(T.p, this.p), T === sim.actor ? sim.camYaw : T.yaw)) < 0.16 && this.clear(sim, this.p, T)) { p.t = p.long; if (this.hushT <= 0) { this.hushT = 5; sim.sfx(this.kind + '_curious', this.p, 0.6); } } // they are looking straight at it
      if (p.t > p.long + 0.4) { this.peek = null; this.peekT = (keen ? 0.9 : 1.3) + Math.random() * 1.6; } return false;
    }
    this.walkMove(0, 0, this.def.accel, dt); this.face(yaw, this.def.turn * 0.6, dt); if ((this.peekT -= dt) <= 0 && this.slow > 0.3) { this.peek = this.edge(sim, T); if (!this.peek) this.peekT = 1.4; } return !!visible && this.slow > 0.5;
  }
  /** How far it has to lean, and to which side, to get one eye past whatever it sits behind. */
  private edge(sim: Sim, T: Actor): Archer['peek'] {
    const y = yawTo(this.p, T.p), lx = Math.cos(y), lz = -Math.sin(y), eye = { x: T.p.x, y: T.p.y + T.height * 0.92, z: T.p.z }, first = Math.random() < 0.5 ? 1 : -1; let best: Archer['peek'] = null, bd = 9;
    for (const s of [first, -first]) for (let k = 0.3; k < Math.min(1.5, bd); k += 0.2) {
      const x = this.p.x + lx * s * k, z = this.p.z + lz * s * k; if (sim.phys.cast(this.p.x, this.p.y + 0.5, this.p.z, lx * s, 0, lz * s, k + this.radius * 0.7) >= 0) break; const g = sim.phys.ground(x, this.p.y + 0.4, z, 0.2, 1.1); if (!Number.isFinite(g)) break;
      if (!sim.phys.sees(eye, { x, y: this.p.y + 0.92, z })) continue; const go = Math.max(0, k - 0.2); best = { side: s, home: { ...this.p }, at: { x: this.p.x + lx * s * go, y: this.p.y, z: this.p.z + lz * s * go }, t: -0.05, long: 0.85 + Math.random() * 0.7 }; bd = k; break;
    }
    return best;
  }
  // ---- alone
  /** Whoever is close enough to be frightening. */
  private nearest(sim: Sim): Actor | null { let b: Actor | null = null, d = 1e9; for (const a of sim.party) if (a.alive && sim.visibility(a) > 0 && Math.abs(a.p.y - this.p.y) < 2.4) { const q = distXZ(a.p, this.p); if (q < d) { d = q; b = a; } } return d < 4.4 ? b : null; }
  protected clear(sim: Sim, from: Vec3, T: Actor): boolean { return sim.phys.sees({ x: from.x, y: from.y + this.height * 0.8, z: from.z }, T.chest()); }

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
    this.tactic = 'flee'; this.spot = to; this.t = 6; this.ranT = 0; this.ranAt = { ...this.p }; if (Math.random() < 0.6) sim.sfx(this.kind + '_flee', this.p, 0.9);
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
      this.squat(this.p); this.peekT = 0.35 + Math.random() * 0.5; this.t = 1.6 + Math.random() * 1.7; this.face(yawTo(this.p, T.p), this.def.turn, dt); }
  }
  private hide(sim: Sim, dt: number, T: Actor, near: Actor | null, visible: Actor | null): void {
    this.t -= dt; const open = this.lie(sim, dt, T, visible, false);
    if (near && distXZ(near.p, this.p) < (near.crouch ? 1.8 : 3.4) && this.slow > 0.25) { this.run(sim, near); return; } // footsteps round the corner
    if ((this.t <= 0 && !this.peek) || open) { this.peek = null; this.tactic = 'shoot'; this.spot = null; this.think = 0; if (this.cheek < 1 && !near && distXZ(T.p, this.p) > 6 && this.clear(sim, this.p, T)) this.mock(sim); else this.cheek = Math.random() < 0.4 ? 0 : 1; }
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
  exposed(sim: Sim, a: Actor, p: Vec3): boolean { const e = { x: a.p.x, y: a.p.y + a.height * 0.92, z: a.p.z }; return sim.phys.sees(e, { x: p.x, y: p.y + 0.95, z: p.z }) || sim.phys.sees(e, { x: p.x, y: p.y + 0.4, z: p.z }); }
  /** The handiest place that `from` cannot see, not even the tips of its ears. */
  cover(sim: Sim, from: Actor): Vec3 | null {
    const other = sim.party.find((a) => a !== from && a.alive), list: { p: Vec3; s: number }[] = [], ux = (this.p.x - from.p.x), uz = (this.p.z - from.p.z), ul = Math.hypot(ux, uz) || 1;
    for (const p of this.around(sim, 34, 2.2, 13)) {
      const far = distXZ(p, from.p); if (far < 4.5 || this.shun.some((q) => distXZ(q, p) < 3) || this.exposed(sim, from, p)) continue; const sx = (p.z - from.p.z) / far * 0.4, sz = -(p.x - from.p.x) / far * 0.4, edge = this.exposed(sim, from, { x: p.x + sx, y: p.y, z: p.z + sz }) || this.exposed(sim, from, { x: p.x - sx, y: p.y, z: p.z - sz }), sill = !edge && (this.exposed(sim, from, { x: p.x + sx * 2.5, y: p.y, z: p.z + sz * 2.5 }) || this.exposed(sim, from, { x: p.x - sx * 2.5, y: p.y, z: p.z - sz * 2.5 })); /* something to look past */
      const d = distXZ(p, this.p), toward = ((p.x - this.p.x) * ux + (p.z - this.p.z) * uz) / (ul * (d || 1));
      list.push({ p, s: d + Math.max(0, 9 - far) + (toward < -0.3 ? 6 : 0) + (edge ? 5 : sill ? -2.5 : 0) + (sim.foes.some((f) => f !== this && f instanceof Archer && f.alive && f.spot && distXZ(f.spot, p) < 2.2) ? 5 : 0) + (other && sim.phys.sees(other.chest(), { x: p.x, y: p.y + 0.9, z: p.z }) ? 4 : 0) + Math.random() * 2 });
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
    const a = this.action!, k = a.atk; if (!k || k.proj) this.crouch = false; if (!k && this.target && this.jeers.some((j) => j[0] === a.name) && distXZ(this.target.p, this.p) < 5.6) { this.action = null; this.jeerT = 0; return; } // here they come
    // someone is nearly on top of it and the arrow is not away yet: all but the bold ones think again
    if (k?.proj && !a.fired && a.t < k.windup * 0.85 && this.winded <= 0 && !this.brave(a)) { const n = this.nearest(sim); if (n && distXZ(n.p, this.p) < 2.6 + this.nerve * 1.6) { this.action = null; this.run(sim, n); return; } }
    if (!k && this.target && this.stagger <= 0) { const y = yawTo(this.p, this.target.p), u = a.t / a.dur; if (a.name === 'moon') this.face(u > 0.04 && u < 0.72 ? y + Math.PI : y, 11, dt); else if (a.name === 'taunt' || a.name === 'beckon' || a.name === 'whistle') this.face(y, 9, dt); }
    if (a.name === 'attack7' && !a.fired && this.target) { const y = yawTo(this.p, this.target.p); a.dirX = Math.sin(y); a.dirZ = Math.cos(y); this.face(y, 9, dt); }
    super.act(sim, dt);
    if (a.name === 'attack7' && k && !a.fired && a.t >= k.windup * 0.8 && a.t - dt < k.windup * 0.8 && this.body.grounded) { const s = this.extra.flip ? 1 : -1; for (const q of [s, -s]) { const x = Math.cos(this.yaw) * q, z = -Math.sin(this.yaw) * q; if (sim.phys.cast(this.p.x, this.p.y + 0.5, this.p.z, x, 0, z, 1.9) >= 0 || !Number.isFinite(sim.phys.ground(this.p.x + x * 1.5, this.p.y, this.p.z + z * 1.5, 0.7, 0.8))) continue; this.push.x += x * 5.5; this.push.z += z * 5.5; break; } this.vel.y = 3.6; this.body.grounded = false; sim.sfx(this.kind + '_tumble', this.p, 0.5); } // up and sideways, and the string goes in the air
    if (a.atk?.proj && a.fired && this.action !== a) this.loosed = true;
  }
  protected override launch(...o: Parameters<Enemy['launch']>): void { super.launch(...o); o[0].gang.struck(o[0]); }
  override take(...o: Parameters<Enemy['take']>): ReturnType<Enemy['take']> {
    const a = this.action, drawing = !!a?.atk?.proj && !a.fired, r = super.take(...o); this.scared = this.winded <= 0;
    if (this.jeers.some((j) => j[0] === a?.name) && this.action === a) this.action = null; // that wiped the grin off its face
    if (drawing && this.action === a && this.stagger <= 0) this.begin('hit', 0.32); // any blow spoils its aim
    return r;
  }
}
