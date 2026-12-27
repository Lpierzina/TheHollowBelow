import type { AttackDef } from '../data/heroes.ts';
import type { Spawn } from '../world/entities.ts';
import type { Actor } from './actor.ts';
import { Enemy } from './enemy.ts';
import { angDiff, clamp, dist, distXZ, yawTo } from './math.ts';
import type { Physics } from './physics.ts';
import type { Sim } from './sim.ts';

/** How far ahead of its feet the overhead chop lands. */
const REACH = 1.75;

/**
 * An orc set to guard something. It stands at its post and does not stray far from it. It is slow at everything and every
 * blow is a disaster for whoever is under it, but each one is announced well ahead. Coming on, it carries the axe across
 * itself and whatever strikes it from in front glances off; the way in is round the back, or while it swings, or in the
 * second and a half after the great chop when the blade is stuck in the floor.
 */
export class Orc extends Enemy {
  /** Set when the other guard falls: a little quicker, and no longer careful. */ fury = 0;
  private readonly post: number; private roared = -99; private struck = false; private grunt = 4 + Math.random() * 8; private wrench = 0; private rest = 0; private side = 1; private sideT = 0; private steady = 0;
  constructor(sp: Spawn, phys: Physics) { super(sp, phys); this.patience = 6; this.leash = 15; this.post = this.yaw; this.extra.guise = sp.guise ?? 0; this.extra.clank = 0; }

  /** Nothing much stops it once the axe is on its way up. */
  private get heaving(): boolean { const k = this.action?.atk; return !!k && !this.pinned && this.action!.t < k.windup + k.active; }
  /** The blade has bitten into the floor and it is not coming out yet. */
  get pinned(): boolean { const a = this.action; return a?.name === 'attack2' && this.phase >= 1.4 && this.phase < 2.6; }

  override update(sim: Sim, dt: number): void {
    this.extra.clank = Math.max(0, (this.extra.clank ?? 0) - dt * 3.6); this.rest -= dt; if (this.stagger > 0) this.steady = 6; else this.steady -= dt; if (this.action || this.stagger > 0 || !this.engaged) this.guarding = false;
    if (this.state === 'return') this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.1 * dt);
    super.update(sim, dt);
  }

  // ---- at its post
  protected override idle(sim: Sim, dt: number): void {
    this.crouch = this.guarding = false; this.look = null; if (distXZ(this.p, this.home) > 0.8) { this.go(sim, this.home, this.def.walk, dt); return; }
    this.walkMove(0, 0, this.def.accel, dt); this.face(this.post, this.def.turn * 0.45, dt); this.grunt -= dt; if (this.grunt <= 0) { this.grunt = 9 + Math.random() * 12; sim.sfx('orc_idle', this.p, 0.5); }
  }
  /** It turns to look, but it was told to stand here. */
  protected override investigate(_sim: Sim, dt: number): void {
    this.lookT -= dt; this.look = this.goal; this.walkMove(0, 0, this.def.accel, dt); if (this.goal) this.face(yawTo(this.p, this.goal), this.def.turn * 0.6, dt);
    if (this.lookT <= 0) { this.state = 'return'; this.look = this.goal = null; this.seen = 0; }
  }
  override alarm(sim: Sim, who: Actor, spread: boolean): void {
    // on its way back it is not drawn out again by someone waving from the tunnel
    if (this.state === 'return' && !this.struck && distXZ(this.p, this.home) > 6 && distXZ(who.p, this.home) > this.leash - 2) { this.seen = 0; return; }
    const was = this.state; super.alarm(sim, who, spread); if (was === 'chase' || this.state !== 'chase' || !this.alive) return;
    this.rest = 0.7 + Math.random() * 0.5; if (!this.struck && spread && sim.time - this.roared > 25) { this.roared = sim.time; this.begin('taunt', 1.9); }
  }
  /** The other one is dead. */
  enrage(sim: Sim): void { if (!this.alive || this.fury) return; this.fury = 1; if (this.state !== 'chase') this.alarm(sim, sim.actor, false); if (!this.action?.atk && this.stagger <= 0) { this.roared = sim.time; this.begin('taunt', 1.6); sim.sfx('orc_alert', this.p, 1); } }

  // ---- fighting
  protected override chase(sim: Sim, dt: number, visible: Actor | null): void {
    this.crouch = false; const T = this.quarry(sim, dt, visible); if (!T) { this.guarding = false; return; }
    const d = this.def, flat = distXZ(this.p, T.p), gap = flat - T.radius - this.radius * 0.6, yaw = yawTo(this.p, T.p), off = Math.abs(angDiff(yaw, this.yaw)), los = sim.phys.sees(this.eye(), T.chest()), turn = d.turn * (1 + this.fury * 0.2), can = sim.mayAttack(this);
    this.look = T.chest(); this.chatter(sim); this.guarding = gap < 9 && los;
    if (los && can && this.rest <= 0 && this.reachable(T)) { const i = this.choose(gap, off); if (i >= 0) { this.strike(sim, i, yaw); return; } }
    // close enough: it turns with whoever is in front of it and lets them come, or gives the other one room
    const hold = can ? 1.5 : 3.1;
    if (los && gap < hold && Math.abs(T.p.y - this.p.y) < 1.4) {
      this.sideT -= dt; if (this.sideT <= 0) { this.sideT = 1.4 + Math.random() * 1.6; this.side = Math.random() < 0.5 ? -1 : 1; }
      if (off > 0.7 || (can && gap > 0.5)) { this.walkMove(0, 0, d.accel, dt); this.face(yaw, turn, dt); return; }
      this.steer(sim, yaw + this.side * Math.PI * (gap < hold - 0.7 ? 0.8 : 0.5), d.walk * 0.75, dt, yaw); return;
    }
    const pace = (gap < 4.5 ? d.walk * 1.35 : d.run) * (1 + this.fury * 0.25);
    if (los && flat < 10 && Math.abs(T.p.y - this.p.y) < 0.8) { if (off > 1.1) { this.walkMove(0, 0, d.accel, dt); this.face(yaw, turn, dt); } else this.steer(sim, yaw, pace, dt, yaw); }
    else if (this.go(sim, T.p, pace, dt) || (this.path.blocked && !los)) { this.walkMove(0, 0, d.accel, dt); this.face(yaw, turn, dt); }
  }
  /** The shove for whoever crowds it, the chop for whoever stands straight in front, the sweep for the rest. */
  private choose(gap: number, off: number): number {
    const A = this.def.attacks, ok = (i: number, w: number): boolean => this.cds[i] <= 0 && gap >= A[i].min && gap <= A[i].max && off < w;
    if (ok(2, 0.7)) return 2; if (ok(1, 0.3)) return 1; return ok(0, 0.9) ? 0 : -1;
  }
  private strike(sim: Sim, i: number, yaw: number): void {
    const k = this.def.attacks[i]; this.cds[i] = k.cd * (0.85 + Math.random() * 0.4); for (let j = 0; j < this.cds.length; j++) if (j !== i) this.cds[j] = Math.max(this.cds[j], 0.4);
    this.guarding = false; this.wrench = 0; this.rest = k.windup + k.active + k.recover + (0.55 + Math.random() * 0.6) * (this.fury ? 0.4 : 1); this.attack(k, { dirX: Math.sin(yaw), dirZ: Math.cos(yaw) }); sim.sfx('orc_windup', this.p, 1);
  }
  protected override act(sim: Sim, dt: number): void {
    const a = this.action!, k = a.atk as AttackDef | undefined, T = this.target; a.t += dt;
    if (!k) { if (a.name === 'taunt' && T) this.face(yawTo(this.p, T.p), this.def.turn * 0.6, dt); this.walkMove(0, 0, 12, dt); if (a.t >= a.dur && this.action === a) this.action = null; return; }
    // it follows its mark while the axe goes up, then commits; a step aside in the last moment is enough
    const sure = k.anim === 'attack2' ? 0.66 : 0.72; if (a.t < k.windup * sure && T) { this.face(yawTo(this.p, T.p), this.def.turn * 0.75, dt); a.dirX = Math.sin(this.yaw); a.dirZ = Math.cos(this.yaw); }
    const active = a.t >= k.windup && a.t < k.windup + k.active, push = active || (k.anim === 'attack2' && a.t > k.windup * 0.8 && a.t < k.windup); let w = push ? k.lunge ?? 0 : 0; if (T && distXZ(this.p, T.p) < T.radius + this.radius + 0.3) w = 0;
    if (!a.fired && a.t >= k.windup) {
      a.fired = true; sim.sfx(k.sfx, this.p, 1);
      if (k.blast) { const r = REACH, wall = sim.phys.cast(this.p.x, this.p.y + 0.6, this.p.z, a.dirX, 0, a.dirZ, r), f = wall >= 0 ? wall : r; sim.blast(this, { x: this.p.x + a.dirX * f, y: this.p.y, z: this.p.z + a.dirZ * f }, k, a); }
    }
    if (k.range && active) sim.melee(this, k, a);
    if (k.anim === 'attack2') { const at = [2.12, 2.4][this.wrench]; if (at && this.phase > at) { this.wrench++; sim.sfx('orc_wrench', this.p, 0.8); } }
    this.walkMove(a.dirX * w, a.dirZ * w, 40, dt); if (a.t >= a.dur && this.action === a) this.action = null;
  }
  override take(...o: Parameters<Enemy['take']>): ReturnType<Enemy['take']> {
    const [sim, dmg, poise, brk, src, from] = o, off = Math.abs(angDiff(yawTo(this.p, from), this.yaw)); let d = dmg, p = poise, crit = false;
    const up = this.guarding && this.stagger <= 0 && off < 1.05;
    if (up) { const heavy = clamp(brk / 0.3, 0, 1); d *= 0.22 + heavy * 0.3; p *= 0.4 + heavy * 0.4; this.extra.clank = 1; sim.sfx('orc_block', this.p, 0.9); }
    else if (this.pinned) { d *= 1.5; p *= 1.3; crit = true; } else if (off > 2) { d *= 1.35; crit = true; }
    // it cannot be battered out of a swing, nor knocked silly twice running
    p = Math.min(p, 32); if (!up && this.heaving) { d *= 0.8; p *= 0.3; } if (this.steady > 0) p *= 0.35;
    this.struck = true; const r = super.take(sim, d, p, brk, src, from); this.struck = false;
    if (!up && !this.action && this.stagger <= 0 && poise > this.def.poise * 0.35) this.begin('hit', 0.45);
    return { dmg: r.dmg, crit: r.crit || crit, blocked: r.blocked || up };
  }
  override die(sim: Sim): void {
    super.die(sim); this.guarding = false; this.extra.clank = 0; if (this.action) this.action.dur = 2; for (const f of sim.foes) if (f instanceof Orc && f !== this && f.spawn.group === this.spawn.group && dist(f.p, this.p) < 40) f.enrage(sim);
  }
}
