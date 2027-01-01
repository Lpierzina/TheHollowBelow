import type { EchoMode } from '../data/lessons.ts';
import type { Move } from '../data/enemies.ts';
import type { EnemyKind } from '../world/entities.ts';
import type { Actor } from './actor.ts';
import { Enemy } from './enemy.ts';
import { angDiff, clamp, copy, distXZ, yawTo, type Vec3 } from './math.ts';
import { timed } from './moves.ts';
import type { Physics } from './physics.ts';
import type { Sim } from './sim.ts';

/** Seconds it takes to gather, and to come apart. */
const GATHER = 0.9, PART = 0.45;

/**
 * What a pilgrim stone calls up: the likeness of a creature, made of stone-light. It can be struck, thrown about and brought down like the real
 * thing, and is back a moment later. Its own blows are true in everything but the harm they do.
 */
export class Echo extends Enemy {
  override readonly echo = true;
  /** How much of it is there, 0..1. */ form = 0; /** Nothing is left of it. */ gone = false; /** Comes apart for good. */ private leaving = false; private pause = 0;
  private way: EchoMode; /** Who is meant to deal with it. */ private doer: 'hero' | 'comp'; private blowT = 1.4; private coverT = 0.5; private upT = 0.8; private mindT = 0; private startled = 0; private turn = 0; private back = false; private spotT = 0;
  constructor(kind: EnemyKind, at: Vec3, yaw: number, way: EchoMode, doer: 'hero' | 'comp', phys: Physics) {
    super({ id: 'echo', kind, p: [at.x, at.y, at.z], yaw: yaw * 180 / Math.PI, group: 'echo' }, phys); this.way = way; this.doer = doer; this.state = way === 'aside' ? 'idle' : 'chase'; this.extra.echo = 1; this.extra.guise = 0; this.alert = way === 'aside' ? 0 : 1;
  }
  /** Carries itself differently from now on. */
  bear(way: EchoMode, doer: 'hero' | 'comp'): void { if (way === this.way && doer === this.doer) return; this.way = way; this.doer = doer; this.blowT = 1.2; this.coverT = 0.5; this.upT = 0.6; this.mindT = 0; this.startled = 0; if (!this.caught && !this.harried) { this.action = null; this.stagger = 0; } this.guarding = false; }
  override get deaf(): boolean { return this.form < 0.95; }
  override get engaged(): boolean { return this.state === 'chase' && this.alive; }
  /** Comes apart and does not come back. */
  leave(sim: Sim): void { if (this.leaving) return; this.leaving = true; if (this.form > 0.1) { sim.fx('echo', this.chest(), 1, this.kind); sim.sfx('echo_fade', this.p, 0.7); } }
  /** Comes apart where it stands, and gathers again a moment later where it belongs. */
  crumble(sim: Sim, pause = 1): void { if (this.pause > 0 || this.leaving) return; this.pause = pause + PART; this.action = null; this.caught = null; this.harried = null; this.stagger = 0; this.guarding = false; this.hp = this.maxHp; this.startled = 0; sim.fx('echo', this.chest(), 1.2, this.kind); sim.sfx('echo_fade', this.p, 0.8); }

  override update(sim: Sim, dt: number): void {
    this.hp = this.maxHp; this.revealed -= dt;
    if (this.leaving) { this.form -= dt / PART; if (this.form <= 0) this.gone = true; this.walkMove(0, 0, 20, dt); return; }
    if (this.pause > 0) { // in pieces
      this.pause -= dt; this.form = Math.max(0, this.form - dt / PART); this.walkMove(0, 0, 20, dt); if (this.pause > 0) return;
      this.body.teleport(this.home.x, this.home.y + 0.05, this.home.z); copy(this.prev, this.p); this.vel.x = this.vel.y = this.vel.z = 0; this.form = 0; this.poise = 0; this.blowT = 1.2; this.settleYaw(sim);
    }
    if (this.form < 1) { if (this.form <= 0) { this.settleYaw(sim); sim.sfx('echo_rise', this.p, 0.7); } this.form = Math.min(1, this.form + dt / GATHER); this.extra.eyes = 0.5; this.walkMove(0, 0, 20, dt); this.look = null; return; }
    this.state = this.way === 'aside' ? 'idle' : 'chase'; this.seen = 0; this.lost = 0; this.target = this.whom(sim); super.update(sim, dt);
    if (this.way === 'aside') this.alert = this.startled > 0 ? 1 : this.spotT; else this.alert = 1;
  }
  /** Turned to whoever it is about, or away from them when it is to notice nothing. */
  private settleYaw(sim: Sim): void { const a = this.doer === 'hero' ? sim.hero : sim.comp, y = yawTo(this.p, a.p); this.yaw = this.prevYaw = this.turn = this.way === 'aside' ? y + Math.PI : y; }
  /** Whom it has eyes for. */
  private whom(sim: Sim): Actor { const a = this.doer === 'hero' ? sim.hero : sim.comp, b = a === sim.hero ? sim.comp : sim.hero; return this.mindT > 0 && sim.comp.alive ? sim.comp : this.way === 'minds' && b.alive ? b : a; }
  protected override see(): number { return 0; }
  protected override watch(): void {}
  override hear(): void {}
  override alarm(sim: Sim): void { if (this.way === 'aside' && !this.deaf) this.startle(sim); }
  override distractBy(sim: Sim, who: Actor, stun: number, rapt = false): void { if (this.deaf || this.way === 'aside') return; super.distractBy(sim, who, stun, rapt); this.mindT = stun + 4; this.blowT = Math.max(this.blowT, stun + 1.5); }

  /** Stands with its back to them and suspects nothing, as long as nobody runs up or walks about in front of it. */
  protected override idle(sim: Sim, dt: number): void {
    this.crouch = this.guarding = false; this.walkMove(0, 0, this.def.accel, dt);
    if (this.startled > 0) { const a = this.doer === 'hero' ? sim.hero : sim.comp; this.face(yawTo(this.p, a.p), this.def.turn, dt); this.look = a.chest(); if ((this.startled -= dt) <= 0) this.crumble(sim, 0.5); return; }
    if (distXZ(this.p, this.home) > 0.8) { this.go(sim, this.home, this.def.walk, dt); return; } this.face(this.turn + Math.sin(sim.time * 0.6) * 0.25, 1.5, dt); this.look = null;
    const a = this.doer === 'hero' ? sim.hero : sim.comp, d = distXZ(a.p, this.p), low = a.crouch || (a as { stalking?: boolean }).stalking || sim.visibility(a) < 0.3, off = Math.abs(angDiff(yawTo(this.p, a.p), this.yaw)), loud = a.speed > 4.4 && !low && !a.busy && d < 3.2, seen = d < (low ? 1.6 : 6) && off < 1.1;
    this.spotT = clamp(this.spotT + (loud || seen ? dt * 1.6 : -dt), 0, 1); if (this.spotT >= 0.95) this.startle(sim);
  }
  /** It has noticed: nothing to be done but try again. */
  private startle(sim: Sim): void { if (this.startled > 0 || this.pause > 0) return; this.startled = 1.1; this.spotT = 0; sim.fx('alert', this.chest()); sim.sfx(this.kind + '_curious', this.p, 0.7); sim.training.noticed(); }

  protected override chase(sim: Sim, dt: number): void {
    const T = this.target!, d = this.def, flat = distXZ(this.p, T.p), gap = flat - T.radius - this.radius * 0.6, yaw = yawTo(this.p, T.p), out = distXZ(this.p, this.home); this.crouch = false; this.look = T.chest(); this.mindT -= dt; this.blowT -= dt; this.coverT -= dt;
    if (out > (this.way === 'strike' ? 4.5 : 2)) this.back = true; if (this.back) { if (out < 0.6) this.back = false; else { this.go(sim, this.home, d.walk * 2.2, dt); return; } }
    if (this.way === 'dazed') { if ((this.upT -= dt) <= 0) { this.upT = 1.1; this.reel(3.4); return; } }
    if (this.way === 'ward' && this.coverT <= 0 && gap < 5) { const w = d.defend?.find((q) => q.kind !== 'hop'); this.coverT = 3.5; if (w && this.ward(sim, { ...w, time: 2.7, answer: undefined }, T.p)) return; }
    if (this.way === 'strike' && this.blowT <= 0 && T.alive) {
      const k = this.blow(gap); if (k && Math.abs(angDiff(yaw, this.yaw)) < 0.5) { this.blowT = 2.7; this.attack(timed(k, k.windup < 0.8 ? 1.75 : 1), { dirX: Math.sin(yaw), dirZ: Math.cos(yaw) }); sim.sfx(this.kind + '_windup', this.p, 0.8); return; }
      if (gap > 0.9 && distXZ(this.home, T.p) < 6.5) { this.steer(sim, yaw, d.walk * 1.8, dt, yaw); return; }
    }
    this.walkMove(0, 0, d.accel, dt); this.face(yaw, d.turn, dt);
  }
  private n = 0;
  /** The plainest blows it has, in turns. */
  private blow(gap: number): Move | null { const A = this.def.attacks.filter((k) => !k.proj && (k.w ?? 1) >= 0.9 && !k.charge && gap >= k.min && gap < k.max * 0.85); return A.length ? A[this.n++ % A.length] : null; }
}
