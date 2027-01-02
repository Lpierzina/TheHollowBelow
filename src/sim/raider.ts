import type { Spawn } from '../world/entities.ts';
import type { Actor } from './actor.ts';
import { Enemy } from './enemy.ts';
import { angDiff, clamp, distXZ, yawTo } from './math.ts';
import type { Physics } from './physics.ts';
import type { Sim } from './sim.ts';

/** How much heavier than a plain blow one has to be to beat the shield down, and how many it takes on it before it shoves back. */
const BREAKS = 0.25, ENOUGH = 3;

/**
 * A goblin with a cleaver and a round shield, the one the archers send ahead. It comes up behind the shield and stays behind it, and what strikes it
 * from in front only rings. It cannot do so for ever: the arm grows tired and sinks for a second, and while it swings, and for a moment after, it
 * stands quite open. A heavy blow beats the shield down, whoever gets round it meets nothing at all, and whoever goes on hammering on it gets it in the face.
 */
export class Raider extends Enemy {
  private dropT = 0.4; private holdT = 2; private rung = 0; private riled = false; private dareT = 3 + Math.random() * 6;
  constructor(sp: Spawn, phys: Physics) { super(sp, phys); this.patience = 9; this.extra.clank = 0; }

  override update(sim: Sim, dt: number): void {
    this.extra.clank = Math.max(0, (this.extra.clank ?? 0) - dt * 4); this.rung = Math.max(0, this.rung - dt * 0.45); this.dareT -= dt;
    if ((this.action && !this.action.ward) || this.stagger > 0 || !this.engaged || this.deaf || this.caught || this.harried) this.guarding = false; super.update(sim, dt);
  }
  override get melee(): boolean { return true; }
  /** While the archers lie in wait it does not spoil it for them: beside the trap, behind its shield, until the whistle goes. */
  private screen(sim: Sim, dt: number, visible: Actor | null): boolean {
    const g = sim.gang, T = this.target; if (g.phase !== 'lure' || !g.den || !T?.alive || g.prey !== T || !this.reachable(T) || g.age > 7.5 || distXZ(this.p, g.den) > 18 || this.fended(sim)) return false; /* not for ever, and not for whoever is being hit */
    if (!this.quarry(sim, dt, visible)) return true; const a = yawTo(T.p, g.den), s = this.uid % 2 ? 1 : -1, q = sim.nav.nearest(this.navKind, { x: g.den.x + Math.cos(a) * 3.6 * s, y: g.den.y, z: g.den.z - Math.sin(a) * 3.6 * s }, 1.2); this.look = T.chest(); this.crouch = false; this.chatter(sim); this.guarding = true; if (distXZ(this.p, T.p) < 3) { this.steer(sim, yawTo(T.p, this.p), this.def.walk * 1.7, dt, yawTo(this.p, T.p)); return true; }
    if (!q || distXZ(q, this.p) < 0.9 || this.go(sim, q, this.def.run * 0.8, dt)) { this.walkMove(0, 0, this.def.accel, dt); this.face(yawTo(this.p, T.p), this.def.turn, dt); if (this.dareT <= 0) { this.dareT = 6 + Math.random() * 6; this.guarding = false; this.begin('taunt', 1.5); sim.sfx(this.kind + '_taunt', this.p, 0.9); } } return true;
  }
  /** Somebody has struck it just now. */ private fended(sim: Sim): boolean { return sim.time - this.hitAt < 3; } private hitAt = -9;
  protected override chase(sim: Sim, dt: number, visible: Actor | null): void {
    if (this.screen(sim, dt, visible)) return; super.chase(sim, dt, visible); const T = this.target; if (this.action || !T || this.state !== 'chase') return;
    const gap = distXZ(this.p, T.p) - T.radius - this.radius * 0.6, off = Math.abs(angDiff(yawTo(this.p, T.p), this.yaw)); this.dropT -= dt; if (gap < 4) this.holdT -= dt;
    if (this.holdT <= 0) { this.dropT = 1 + Math.random() * 0.7; this.holdT = 1.8 + Math.random() * 2 + this.nerve * 1.4; } this.guarding = gap < 7 && off < 1.1 && this.dropT <= 0;
    if (this.riled && gap < 1.5) { this.riled = false; this.rung = 0; if (this.follow(sim, 'attack4', 0.85)) return; }
    if (this.dareT <= 0 && gap > 2.4 && gap < 7 && off < 0.5 && !sim.mayAttack(this)) { this.dareT = 9 + Math.random() * 9; this.guarding = false; this.begin('taunt', 1.5); sim.sfx(this.kind + '_taunt', this.p, 0.9); } // its turn has not come, but it wants to be noticed
  }
  protected override launch(...o: Parameters<Enemy['launch']>): void { super.launch(...o); this.guarding = false; this.dropT = 0.3 + Math.random() * 0.3; const calm = 0.5 + Math.random() * 1.1; for (let i = 0; i < this.cds.length; i++) this.cds[i] += calm; /* back behind it first */ }
  override take(...o: Parameters<Enemy['take']>): ReturnType<Enemy['take']> {
    this.hitAt = o[0].time; const [sim, dmg, poise, brk, src, from] = o, off = Math.abs(angDiff(yawTo(this.p, from), this.yaw));
    if (this.guarding && !this.action?.ward && !this.deaf && this.stagger <= 0 && off < 1.05) {
      if (brk >= BREAKS) { const r = super.take(...o); sim.sfx('guard_break', this.p, 0.9); sim.fx('block', this.chest(), 1.2); sim.guarded(this); this.dropT = 1.6; this.reel(1.3); return r; }
      const r = super.take(sim, dmg * 0.14, Math.min(poise * 0.3, 5), brk, src, from); this.extra.clank = 1; this.extra.jolt = 1; sim.sfx(this.ring, this.p, 0.75); sim.guarded(this); this.rung += src === sim.actor ? 1 : 0.5; if (this.rung >= ENOUGH - this.nerve) this.riled = true; if (src === sim.actor) sim.hint('shield'); return { ...r, blocked: true };
    }
    return super.take(sim, off > 2 && this.stagger <= 0 ? dmg * 1.25 : dmg, poise, brk, src, from);
  }
  /** What the shield sounds like when it is struck. */ protected get ring(): string { return 'block_shield'; }
  /** How far the shield is up, for whoever wants to know whether to go round. */
  get covered(): number { return this.guarding ? 1 : clamp(1 - this.dropT, 0, 1); }
}
