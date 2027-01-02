import type { Move } from '../data/enemies.ts';
import type { Spawn } from '../world/entities.ts';
import type { Actor } from './actor.ts';
import { Enemy } from './enemy.ts';
import { angDiff, clamp, dist, distXZ, yawTo } from './math.ts';
import { timed } from './moves.ts';
import type { Physics } from './physics.ts';
import type { Sim } from './sim.ts';

/** How far ahead of its feet the overhead chop lands. */
const REACH = 1.75;

/**
 * An orc set to guard something. It stands at its post and does not stray far from it. It is slow at everything and every
 * blow is a disaster for whoever is under it, but each one is announced well ahead. Coming on, it carries the axe across
 * itself and whatever strikes it from in front glances off; the way in is round the back, or while it swings, or in the
 * second and a half after the great chop when the blade is stuck in the floor. It tires of standing behind the axe, though,
 * and lets it sink for a breath; and whoever keeps hammering on it gets the butt of the haft for an answer.
 */
export class Orc extends Enemy {
  /** Set when the other guard falls: a little quicker, and no longer careful. */ fury = 0;
  private readonly post: number; private roared = -99; private struck = false; private grunt = 4 + Math.random() * 8; private wrench = 0; private rest = 0; private side = 1; private sideT = 0; private steady = 0; private rung = 0; private riled = false; private holdT = 3; private dropT = 0;
  constructor(sp: Spawn, phys: Physics) { super(sp, phys); this.patience = 6; this.leash = 15; this.post = this.yaw; this.extra.guise = sp.guise ?? 0; this.extra.clank = 0; }

  override get melee(): boolean { return true; }
  override urge(T: Actor): void { super.urge(T); this.rest = 0; this.guarding = false; }
  /** Nothing much stops it once the axe is on its way up. */
  private get heaving(): boolean { const k = this.action?.atk; return !!k && !this.pinned && this.action!.t < k.windup + k.active; }
  /** The blade has bitten into the floor and it is not coming out yet. */
  get pinned(): boolean { const a = this.action; return a?.name === 'attack2' && this.phase >= 1.4 && this.phase < 2.6; }

  override update(sim: Sim, dt: number): void {
    if (this.deaf) { super.update(sim, dt); return; }
    this.extra.clank = Math.max(0, (this.extra.clank ?? 0) - dt * 3.6); this.rest -= dt; if (this.stagger > 0) this.steady = 6; else this.steady -= dt; if (this.action || this.stagger > 0 || !this.engaged) this.guarding = false;
    if (this.state === 'return') this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.1 * dt);
    this.rung = Math.max(0, this.rung - dt * 0.5); super.update(sim, dt);
  }

  /** Six metres down, and the floor knows it. */
  protected override landed(sim: Sim): void {
    super.landed(sim); this.begin('land', 0.85); this.rest = 1.1; this.struck = false; sim.fx('slam', this.p, 1.1, 'orc'); sim.emit({ t: 'shake', amt: 0.75, x: this.p.x, y: this.p.y, z: this.p.z });
    for (const a of sim.party) if (a.alive && a.mode !== 'fly' && distXZ(a.p, this.p) < 1.9 && Math.abs(a.p.y - this.p.y) < 1.5) sim.hurtActor(a, 9, this, { poise: 20, push: 6 }); // whoever stands right under it is shoved aside
  }
  /** On the edge of the gallery: follows them with its eyes, turns after them, and now and then lets the axe speak. */
  protected override lookOn(sim: Sim, dt: number): void {
    super.lookOn(sim, dt); this.face(this.post + clamp(angDiff(yawTo(this.p, sim.hero.p), this.post), -0.8, 0.8), this.def.turn * 0.4, dt); this.grunt -= dt; if (this.grunt > 0 || this.action) return; this.grunt = 7 + Math.random() * 9; if (sim.warden?.engaged && Math.random() < 0.6) this.begin('taunt', 1.9); else sim.sfx('orc_idle', this.p, 0.6);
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
  enrage(sim: Sim): void { if (!this.alive || this.fury) return; this.fury = 1; if (this.deaf) { this.called = true; return; } if (this.state !== 'chase') this.alarm(sim, sim.actor, false); if (!this.action?.atk && this.stagger <= 0) { this.roared = sim.time; this.begin('taunt', 1.6); sim.sfx('orc_alert', this.p, 1); } }

  // ---- fighting
  protected override chase(sim: Sim, dt: number, visible: Actor | null): void {
    this.crouch = false; const T = this.quarry(sim, dt, visible); if (!T || this.astray(sim, T, dt)) { this.guarding = false; return; }
    const d = this.def, flat = distXZ(this.p, T.p), gap = flat - T.radius - this.radius * 0.6, yaw = yawTo(this.p, T.p), off = Math.abs(angDiff(yaw, this.yaw)), los = sim.phys.sees(this.eye(), T.chest()), turn = d.turn * (1 + this.fury * 0.2), can = sim.mayAttack(this);
    this.look = T.chest(); this.chatter(sim); this.dropT -= dt; if (gap < 4 && los) this.holdT -= dt; if (this.holdT <= 0) { this.dropT = 0.9 + Math.random() * 0.6; this.holdT = 3 + Math.random() * 4 + this.nerve * 2; this.extra.stance = Math.random() < 0.5 ? 0 : 1; } this.guarding = gap < 9 && los && this.dropT <= 0;
    // three on the flat of the axe is enough: the butt of it comes straight back
    if (this.riled && los && (can || !this.band) && gap < 2.4 && off < 0.9) { this.riled = false; this.rung = 0; const k = this.def.attacks[gap < 0.75 && this.cds[2] <= 0 ? 2 : 4]; this.strike(sim, k, yaw, 0.82); return; }
    if (los && can && this.rest <= 0 && this.reachable(T)) { const k = this.choose(gap, off); if (k) { this.strike(sim, k, yaw); return; } }
    if (los && this.level(sim, T.p, dt) && this.round(sim, dt, T, gap, 3.3)) return;
    // close enough: it turns with whoever is in front of it and lets them come, or gives the other one room
    const hold = can ? 1.5 : 3.1;
    if (los && gap < hold && Math.abs(T.p.y - this.p.y) < 1.4) {
      this.sideT -= dt; if (this.sideT <= 0) { this.sideT = 1.4 + Math.random() * 1.6; this.side = Math.random() < 0.5 ? -1 : 1; }
      if (off > 0.7 || (can && gap > 0.5)) { this.walkMove(0, 0, d.accel, dt); this.face(yaw, turn, dt); return; }
      this.steer(sim, yaw + this.side * Math.PI * (gap < hold - 0.7 ? 0.8 : 0.5), d.walk * 0.75, dt, yaw); return;
    }
    const pace = (gap < 4.5 ? d.walk * 1.35 : d.run) * (1 + this.fury * 0.25);
    if (los && flat < 10 && Math.abs(T.p.y - this.p.y) < 0.8 && this.level(sim, T.p, dt)) { if (off > 1.1) { this.walkMove(0, 0, d.accel, dt); this.face(yaw, turn, dt); } else this.steer(sim, yaw, pace, dt, yaw); }
    else if (this.go(sim, T.p, pace, dt) || (this.path.blocked && !los)) { this.walkMove(0, 0, d.accel, dt); this.face(yaw, turn, dt); }
  }
  /** The shove for whoever crowds it, the chop only for whoever stands straight in front, and otherwise whatever it has not just done. */
  private choose(gap: number, off: number): Move | null {
    const A = this.def.attacks, wide: Record<string, number> = { attack1: 0.9, attack2: 0.3, special: 0.7, attack3: 0.9, attack4: 0.35, attack5: 0.4, attack6: 0.6, attack7: 0.5 }, can = A.filter((k, i) => this.cds[i] <= 0 && gap >= k.min && gap <= k.max && off < wide[k.anim]);
    const id = this.did.pick(can.map((k) => ({ id: k.anim, w: (k.w ?? 1) * (k.anim === 'special' ? 2.5 : k.anim === 'attack2' ? 1.5 : 1) }))); return can.find((k) => k.anim === id) ?? null;
  }
  private strike(sim: Sim, k: Move, yaw: number, quick = 1): void {
    const A = this.def.attacks, i = A.indexOf(k); this.cds[i] = k.cd * (0.85 + Math.random() * 0.4); for (let j = 0; j < A.length; j++) if (j !== i) this.cds[j] = Math.max(this.cds[j], 0.4);
    this.did.note(k.anim); this.guarding = false; this.wrench = 0; const q = timed(k, quick); this.rest = q.windup + k.active + k.recover + (0.4 + Math.random() * 0.5) * (this.fury ? 0.4 : 1) * (this.band ? 2.6 : 1); this.attack(q, { dirX: Math.sin(yaw), dirZ: Math.cos(yaw) }); sim.sfx('orc_windup', this.p, 1);
    this.on = null; let r = Math.random() / (this.fury ? 1.8 : 1); for (const [n, p] of k.then ?? []) { r -= p; if (r < 0) { this.on = n; break; } }
  }
  /** Stood aside, or caught the blow: the answer is on its way already. */
  protected override follow(sim: Sim, name: string, quick: number): boolean {
    const T = this.target, k = this.def.attacks.find((m) => m.anim === name); if (!T?.alive || !k || !this.reachable(T) || (this.band && !sim.mayAttack(this))) return false; const g = distXZ(this.p, T.p) - T.radius - this.radius * 0.6, y = yawTo(this.p, T.p); if (g < k.min - 0.6 || g > k.max + 0.6 || Math.abs(angDiff(y, this.yaw)) > 1) return false;
    this.action = null; this.strike(sim, k, y, Math.max(0.9, quick)); return true;
  }
  /** What the swing it is in goes straight on to. */ private on: string | null = null;
  protected override act(sim: Sim, dt: number): void {
    if (this.action!.ward) { super.act(sim, dt); return; } const a = this.action!, k = a.atk as Move | undefined, T = this.target; a.t += dt;
    if (!k) { if (a.name === 'buck') this.yaw += Math.sin(a.t * 7.5) * 3.2 * dt; if (a.name === 'taunt' && T) this.face(yawTo(this.p, T.p), this.def.turn * 0.6, dt); this.walkMove(0, 0, 12, dt); if (a.t >= a.dur && this.action === a) this.action = null; return; }
    // it follows its mark while the axe goes up, then commits; a step aside in the last moment is enough
    const sure = k.anim === 'attack2' ? 0.66 : 0.72; if (a.t < k.windup * sure && T) { this.face(yawTo(this.p, T.p), this.def.turn * 0.75, dt); a.dirX = Math.sin(this.yaw); a.dirZ = Math.cos(this.yaw); }
    if (this.on && this.phase > 2.32) { const n = this.def.attacks.find((m) => m.anim === this.on)!; this.on = null; if (T?.alive && (!this.band || sim.mayAttack(this))) { const y = yawTo(this.p, T.p), g = distXZ(this.p, T.p) - T.radius - this.radius * 0.6; if (g >= n.min && g < n.max + 0.4 && Math.abs(angDiff(y, this.yaw)) < 1.1) { this.action = null; this.strike(sim, n, y, 0.72); return; } } }
    const active = a.t >= k.windup && a.t < k.windup + k.active, push = active || (k.anim === 'attack2' && a.t > k.windup * 0.8 && a.t < k.windup); let w = push ? k.lunge ?? 0 : 0; if (T && distXZ(this.p, T.p) < T.radius + this.radius + 0.3 || (w && this.brink(sim, a.dirX, a.dirZ))) w = 0;
    if (this.strikes(a)) {
      sim.sfx(k.sfx, this.p, 1);
      if (k.blast) { const r = REACH, wall = sim.phys.cast(this.p.x, this.p.y + 0.6, this.p.z, a.dirX, 0, a.dirZ, r), f = wall >= 0 ? wall : r; sim.blast(this, { x: this.p.x + a.dirX * f, y: this.p.y, z: this.p.z + a.dirZ * f }, k, a); }
    }
    if (k.range && active) sim.melee(this, k, a);
    if (k.anim === 'attack2') { const at = [2.12, 2.4][this.wrench]; if (at && this.phase > at) { this.wrench++; sim.sfx('orc_wrench', this.p, 0.8); } }
    this.walkMove(a.dirX * w, a.dirZ * w, 40, dt); if (a.t >= a.dur && this.action === a) this.action = null;
  }
  override take(...o: Parameters<Enemy['take']>): ReturnType<Enemy['take']> {
    const [sim, dmg, poise, brk, src, from] = o, off = Math.abs(angDiff(yawTo(this.p, from), this.yaw)); let d = dmg, p = poise, crit = false;
    const caught = this.action?.ward && this.guarding && off < 1.05 && brk < 0.25; if (caught) { this.extra.clank = 1; this.struck = true; const r = super.take(sim, dmg, poise, brk, src, from); this.struck = false; return r; }
    const up = this.guarding && this.stagger <= 0 && off < 1.05;
    if (up) { const heavy = clamp(brk / 0.3, 0, 1); d *= 0.22 + heavy * 0.3; p *= 0.4 + heavy * 0.4; this.extra.clank = 1; sim.sfx('orc_block', this.p, 0.9); sim.guarded(this); this.rung += src === sim.actor ? 1 : 0.5; if (this.rung >= 2.4 - this.nerve * 0.6 && this.cds[4] <= 1.5) this.riled = true; }
    else if (this.pinned) { d *= 1.5; p *= 1.3; crit = true; } else if (off > 2) { d *= 1.35; crit = true; }
    // it cannot be battered out of a swing, nor knocked silly twice running
    p = Math.min(p, poise >= 80 ? 64 : poise >= 60 ? 50 : 32); /* a hammer swung with both arms goes further with it than a blade */ if (!up && this.heaving) { d *= 0.8; p *= 0.3; } if (this.steady > 0) p *= 0.35;
    this.struck = true; const r = super.take(sim, d, p, brk, src, from); this.struck = false;
    if (!up && !this.action && this.stagger <= 0 && poise > this.def.poise * 0.35) this.begin('hit', 0.45);
    return { dmg: r.dmg, crit: r.crit || crit, blocked: r.blocked || up };
  }
  override die(sim: Sim): void {
    super.die(sim); this.guarding = false; this.extra.clank = 0; if (this.action) this.action.dur = 2; avenge(sim, this);
  }
}
/** Somebody of the clan has fallen: whoever stood guard with them, or sees it, is beside itself. */
export function avenge(sim: Sim, x: Enemy): void { for (const f of sim.foes) if (f instanceof Orc && f !== x && dist(f.p, x.p) < (f.spawn.group === x.spawn.group ? 40 : 11)) f.enrage(sim); }
