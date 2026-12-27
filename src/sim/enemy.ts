import { ENEMIES, type EnemyDef } from '../data/enemies.ts';
import type { AttackDef } from '../data/heroes.ts';
import type { Spawn } from '../world/entities.ts';
import { Actor } from './actor.ts';
import { angDiff, clamp, copy, dist, distXZ, fromA, v3, yawTo, type Vec3 } from './math.ts';
import { PathFollower } from './nav.ts';
import type { Physics } from './physics.ts';
import type { Sim } from './sim.ts';

export type FoeState = 'hidden' | 'idle' | 'look' | 'chase' | 'return' | 'dead';

/** Shared base so targeting, damage and rendering treat ordinary creatures and the Warden alike. */
export abstract class Foe extends Actor {
  readonly foe = true;
  abstract readonly name: string;
  abstract readonly xp: number;
  target: Actor | null = null;
  /** Seconds this foe stays highlighted for the player. */
  revealed = 0;
  abstract update(sim: Sim, dt: number): void;
  /** Adjusts incoming damage for armour and weak points. */
  abstract take(sim: Sim, dmg: number, poise: number, armorBreak: number, src: Actor | null, from: Vec3): { dmg: number; crit: boolean; blocked: boolean };
  abstract hear(sim: Sim, at: Vec3, loud: number, who: Actor): void;
  abstract distractBy(sim: Sim, who: Actor, stun: number): void;
  abstract get engaged(): boolean;
  abstract die(sim: Sim): void;
}

export class Enemy extends Foe {
  readonly def: EnemyDef; readonly spawn: Spawn; readonly home: Vec3;
  state: FoeState = 'idle'; protected seen = 0; private lost = 0; protected lookT = 0; private wanderT = 1; protected goal: Vec3 | null = null;
  /** Seconds without a sight of anyone before the hunt is given up. */ protected patience = 7; /** How far from home it will follow. */ protected leash = 26;
  readonly name: string; readonly xp: number;
  armor = 0; deadT = 0; protected cds: number[]; protected path = new PathFollower(); private lockT = 0; private strafe = 1; private strafeT = 0; private stepD = 0; private stuck = 0; private readonly mark: Vec3 = v3(); private slog = 0; private hops = 0; private voice = 0; private pace = 1;
  constructor(sp: Spawn, phys: Physics) {
    const d = ENEMIES[sp.kind]; super(sp.kind, phys, Math.min(d.radius, 0.62), Math.max(d.height, d.radius * 1.3), 0.42);
    this.def = d; this.spawn = sp; this.home = fromA(sp.p); this.name = d.name; this.xp = d.xp; this.hp = this.maxHp = d.hp; this.armor = d.armor ?? 0;
    this.cds = d.attacks.map(() => 0.6 + Math.random()); this.body.teleport(sp.p[0], sp.p[1] + 0.05, sp.p[2]); copy(this.prev, this.p); this.yaw = this.prevYaw = (sp.yaw ?? Math.random() * 360) * Math.PI / 180;
    if (sp.hidden) this.state = 'hidden';
    if (sp.group === 'ambush') { this.state = 'chase'; this.alert = 1; }
    this.extra = { armor: this.armor, eyes: sp.hidden ? 0.15 : 0.5 };
  }
  get engaged(): boolean { return this.state === 'chase' && this.alive; }

  update(sim: Sim, dt: number): void {
    const d = this.def;
    this.revealed -= dt; this.voice -= dt;
    if (this.state === 'dead') { this.deadT += dt; this.walkMove(0, 0, 20, dt); if (this.action) this.action.t += dt; return; }
    for (let i = 0; i < this.cds.length; i++) this.cds[i] -= dt;
    this.extra.armor = this.armor; this.extra.eyes = clamp((this.extra.eyes ?? 0) + (this.state === 'hidden' ? -dt : dt) * 1.5, this.state === 'hidden' ? 0.12 : 0, 0.5 + this.alert * 0.5);
    if (this.stagger > 0) { this.stagger -= dt; if (this.stagger <= 0) { this.poise = 0; this.action = null; } else if (this.action) this.action.t += dt; this.walkMove(0, 0, 18, dt); return; }
    this.poise = Math.max(0, this.poise - dt * d.poise * 0.12);
    // ---- senses
    let best: Actor | null = null, bs = 0;
    for (const a of sim.party) { const s = this.see(sim, a); if (s > bs) { bs = s; best = a; } }
    this.seen = clamp(this.seen + (bs > 0 ? bs * dt * 2.4 : -dt * 0.35), 0, 1.2);
    if (this.state !== 'chase' && this.seen >= 1 && best) this.alarm(sim, best, true);
    this.alert = this.state === 'chase' ? 1 : this.state === 'look' ? 0.5 : this.seen * 0.5;
    if (this.action) { this.act(sim, dt); return; }
    switch (this.state) {
      case 'hidden': case 'idle': this.idle(sim, dt); break;
      case 'look': this.investigate(sim, dt); break;
      case 'return': if (this.go(sim, this.home, d.walk * 1.6, dt)) { this.state = this.spawn.hidden ? 'hidden' : 'idle'; this.hp = this.maxHp; } break;
      case 'chase': this.chase(sim, dt, bs > 0 ? best : null); break;
    }
  }
  /** Visibility of an actor, 0..1 per second scale. */
  private see(sim: Sim, a: Actor): number {
    if (!a.alive) return 0;
    const stealth = sim.visibility(a); if (stealth <= 0) return 0;
    const d = this.def, dd = dist(this.p, a.p), range = d.sight * (this.state === 'chase' ? 1.7 : this.state === 'hidden' ? 0.55 : 1) * stealth;
    if (dd > range) return 0;
    const off = Math.abs(angDiff(yawTo(this.p, a.p), this.yaw)) * 57.3;
    if (off > d.fov / 2 && this.state !== 'chase' && dd > 1.7) return 0;
    if (!sim.phys.sees(this.eye(), a.chest())) return 0;
    return clamp(1.4 - dd / range, 0.25, 1);
  }
  protected eye(): Vec3 { return { x: this.p.x, y: this.p.y + this.height * 0.85, z: this.p.z }; }
  hear(sim: Sim, at: Vec3, loud: number, who: Actor): void {
    if (!this.alive || this.state === 'chase') return;
    const dd = dist(this.p, at) / this.def.hearing; if (dd > loud) return;
    // solid rock muffles
    if (dd > loud * 0.45 && !sim.phys.sees(this.eye(), { x: at.x, y: at.y + 0.8, z: at.z })) return;
    if (dd < loud * 0.22 && dd < 3.4 && sim.visibility(who) > 0) { this.alarm(sim, who, true); return; }
    this.seen = Math.min(0.9, this.seen + 0.14);
    if (this.state === 'hidden' && dd > 5) return;
    if (this.state !== 'look') { this.lookT = 4.5; sim.sfx(this.kind + '_curious', this.p, 0.6); }
    this.state = 'look'; this.goal = { ...at };
  }
  alarm(sim: Sim, who: Actor, spread: boolean): void {
    if (!this.alive) return;
    const was = this.state; this.state = 'chase'; this.target ??= who; if (was !== 'chase') this.target = who; this.lost = 0; this.seen = 1.2;
    if (was !== 'chase') {
      sim.sfx(this.kind + '_alert', this.p, 1); sim.fx('alert', this.chest());
      if (was === 'hidden') { this.begin('emerge', 0.8); sim.fx('dust', this.p, 0.8); }
      if (this.cds.length > 1) this.cds[1] = Math.max(this.cds[1], 1.4);
      sim.enterCombat();
    }
    if (spread) for (const f of sim.foes) if (f !== this && f instanceof Enemy && f.alive && f.state !== 'chase' && dist(f.p, this.p) < (f.spawn.group === this.spawn.group ? 16 : 7)) f.alarm(sim, who, false);
  }
  distractBy(sim: Sim, who: Actor, stun: number): void {
    if (this.state === 'hidden') { this.alarm(sim, who, false); return; }
    this.state = 'chase'; this.target = who; this.lockT = 5; this.alert = 1; this.lost = 0;
    if (!this.action || this.action.t < (this.action.atk?.windup ?? 0)) { this.stagger = stun; this.begin('taunt', stun + 0.05); }
  }
  // ---- calm behaviour
  protected idle(sim: Sim, dt: number): void {
    if (this.state === 'hidden') { this.crouch = true; this.walkMove(0, 0, 10, dt); return; }
    this.crouch = false; this.wanderT -= dt;
    if (this.goal) { if (this.go(sim, this.goal, this.def.walk, dt) || this.wanderT < -7) { this.goal = null; this.wanderT = 1.5 + Math.random() * 4; } return; }
    this.walkMove(0, 0, 10, dt);
    if (this.wanderT <= 0) { const a = Math.random() * 6.28, r = 1.2 + Math.random() * 2.6; this.goal = sim.nav.nearest(this.navKind, { x: this.home.x + Math.cos(a) * r, y: this.home.y, z: this.home.z + Math.sin(a) * r }); this.wanderT = 0; if (Math.random() < 0.4) sim.sfx(this.kind + '_idle', this.p, 0.5); }
  }
  protected investigate(sim: Sim, dt: number): void {
    this.crouch = false; this.lookT -= dt; if (this.goal) this.look = this.goal;
    const there = !this.goal || this.go(sim, this.goal, this.def.walk * 1.5, dt);
    if (there) { this.walkMove(0, 0, 10, dt); this.yaw += Math.sin(sim.time * 1.7 + this.uid) * dt * 1.4; }
    if (this.lookT <= 0) { this.state = 'return'; this.look = null; this.goal = null; this.seen = 0; }
  }
  protected get navKind(): 'human' | 'small' { return this.def.height > 0.95 ? 'human' : 'small'; }
  /** Paths to a point. Returns true on arrival. */
  protected go(sim: Sim, to: Vec3, speed: number, dt: number): boolean {
    // running on the spot against a low bank: hop it, and after a few tries take this for the end of the road
    this.slog += dt; if (dist(this.p, this.mark) > 0.6 || this.slog > 2.5) { copy(this.mark, this.p); this.slog = 0; this.hops = 0; }
    else if (this.slog > 0.6 && this.kind !== 'crawler' && this.body.grounded) { this.slog = 0; if (++this.hops > 3) { this.hops = 0; this.path.clear(); return true; } this.vel.y = 4.3; this.body.grounded = false; }
    if (distXZ(this.p, to) < 0.7) { this.walkMove(0, 0, this.def.accel, dt); return true; }
    const c = this.path.update(sim.nav, this.navKind, this.p, to, dt, 0.9);
    if (!c || (this.path.blocked && this.path.i >= this.path.pts.length - 1)) { this.walkMove(0, 0, this.def.accel, dt); this.stuck += dt; if (this.stuck > 2) { this.stuck = 0; return true; } return false; }
    this.steer(sim, Math.atan2(c.x - this.p.x, c.z - this.p.z), speed, dt);
    return false;
  }
  protected steer(sim: Sim, yaw: number, speed: number, dt: number, face: number | null = null): void {
    let ax = Math.sin(yaw), az = Math.cos(yaw);
    for (const f of sim.foes) if (f !== this && f.alive) { const dx = this.p.x - f.p.x, dz = this.p.z - f.p.z, l = Math.hypot(dx, dz), m = this.radius + f.radius + 0.5; if (l < m && l > 0.01 && Math.abs(f.p.y - this.p.y) < 1.5) { const k = (m - l) / m * 1.6; ax += (dx / l) * k; az += (dz / l) * k; } }
    const l = Math.hypot(ax, az) || 1; ax /= l; az /= l;
    const g = sim.phys.ground(this.p.x + ax * 0.9, this.p.y, this.p.z + az * 0.9, 1.1, 2.6); if (!Number.isFinite(g) && this.body.grounded) speed = 0;
    this.walkMove(ax * speed, az * speed, this.def.accel, dt); this.face(face ?? Math.atan2(ax, az), this.def.turn, dt);
    this.stepD += this.speed * dt; if (this.stepD > (this.kind === 'skitterer' || this.kind === 'goblin' ? 0.7 : this.kind === 'crawler' ? 0.95 : 1.4)) { this.stepD = 0; sim.sfx(this.kind + '_step', this.p, 0.45); }
  }
  // ---- fighting
  private pickTarget(sim: Sim, visible: Actor | null, dt: number): void {
    this.lockT -= dt;
    if (this.target && this.target.alive && this.lockT > 0) return;
    let best: Actor | null = null, bs = -1e9;
    for (const a of sim.party) { if (!a.alive || sim.visibility(a) <= 0) continue; const s = -dist(a.p, this.p) + (a === this.target ? 2.4 : 0) + (a === sim.hero ? 1.5 : 0) + (a === visible ? 2 : 0) - (this.reachable(a) ? 0 : 12); if (s > bs) { bs = s; best = a; } }
    if (best && best !== this.target) { this.target = best; this.lockT = 1.5; }
    if (!best) this.target = null;
  }
  protected reachable(a: Actor): boolean { return a.p.y - this.p.y < 1.9 && this.p.y - a.p.y < 2.6 && a.mode !== 'climb'; }
  /** Chooses whom to go after and how long to keep at it. Returns null when the hunt is over. */
  protected quarry(sim: Sim, dt: number, visible: Actor | null): Actor | null {
    this.pickTarget(sim, visible, dt);
    const t = this.target;
    if (visible) this.lost = 0; else this.lost += dt;
    if (!t || this.lost > this.patience || distXZ(this.p, this.home) > (this.spawn.group === 'ambush' ? 60 : this.leash)) { if (this.spawn.group === 'ambush' && sim.has('camp_secured') === false) { this.target = sim.hero; this.lost = 0; } else { this.state = 'return'; this.target = null; this.look = null; this.seen = 0; this.path.clear(); return null; } }
    return this.target;
  }
  protected chase(sim: Sim, dt: number, visible: Actor | null): void {
    this.crouch = false; const T = this.quarry(sim, dt, visible); if (!T) return;
    const d = this.def, flat = distXZ(this.p, T.p), gap = flat - T.radius - this.radius * 0.6, yaw = yawTo(this.p, T.p), off = Math.abs(angDiff(yaw, this.yaw)), los = sim.phys.sees(this.eye(), T.chest());
    this.look = T.p;
    this.chatter(sim);
    if (los && this.reachable(T)) for (let i = d.attacks.length - 1; i >= 0; i--) {
      const k = d.attacks[i];
      if (this.cds[i] > 0 || gap < k.min || gap > k.max || off > (k.proj ? 0.5 : 0.6) || !sim.mayAttack(this)) continue;
      this.cds[i] = k.cd * (0.85 + Math.random() * 0.5); for (let j = 0; j < this.cds.length; j++) if (j !== i) this.cds[j] = Math.max(this.cds[j], 0.5);
      this.attack(k, { dirX: Math.sin(yaw), dirZ: Math.cos(yaw) }); sim.sfx(this.kind + '_windup', this.p, 0.8); return;
    }
    const near = d.attacks[0].max * 0.8;
    if (gap < near || (!sim.mayAttack(this) && gap < 3.6 && los)) { // hold the ring and circle until an opening
      this.strafeT -= dt; if (this.strafeT <= 0) { this.strafeT = 1 + Math.random() * 1.8; this.strafe = Math.random() < 0.5 ? -1 : 1; this.pace = 0.5 + Math.random() * 0.6; }
      const want = near + (sim.mayAttack(this) ? -0.2 : 1.5), r = clamp((gap - want) * 1.2, -1, 1);
      if (this.kind === 'crawler' || (Math.abs(r) < 0.12 && this.kind === 'stalker')) { this.walkMove(0, 0, d.accel, dt); this.face(yaw, d.turn, dt); return; }
      this.steer(sim, yaw + this.strafe * (Math.PI / 2) * (1 - r * 0.7), d.walk * 1.7 * this.pace, dt, yaw); return;
    }
    if (los && flat < 9 && Math.abs(T.p.y - this.p.y) < 0.8) this.steer(sim, yaw, d.run, dt);
    else if (this.go(sim, T.p, d.run, dt) || (this.path.blocked && !los)) { this.walkMove(0, 0, d.accel, dt); this.face(yaw, d.turn, dt); }
  }
  protected chatter(sim: Sim): void { if (this.voice <= 0) { this.voice = 3 + Math.random() * 4; sim.sfx(this.kind + '_idle', this.p, 0.7); } }
  protected act(sim: Sim, dt: number): void {
    const a = this.action!, k = a.atk as (AttackDef & { charge?: boolean }) | undefined; a.t += dt;
    let wx = 0, wz = 0;
    if (k) {
      const active = a.t >= k.windup && a.t < k.windup + k.active, T = this.target;
      if (a.t < k.windup * 0.8 && T) { const y = yawTo(this.p, T.p); this.face(y, this.def.turn * (k.charge ? 1.6 : 0.8), dt); a.dirX = Math.sin(this.yaw); a.dirZ = Math.cos(this.yaw); }
      if (active || (k.lunge && !k.charge && a.t > k.windup * 0.86 && a.t < k.windup)) { wx = a.dirX * (k.lunge ?? 0); wz = a.dirZ * (k.lunge ?? 0); if (T && !k.charge && distXZ(this.p, T.p) < T.radius + this.radius + 0.25) wx = wz = 0; }
      if (!a.fired && a.t >= k.windup) { a.fired = true; sim.sfx(k.sfx, this.p, 0.9); if (k.proj) sim.shoot(this, k, a); if (k.blast) sim.blast(this, this.p, k, a); if (this.kind === 'skitterer' && a.name === 'attack2') { this.vel.y = 3; this.body.grounded = false; } }
      if (k.range && active) sim.melee(this, k, a);
      const bx = this.p.x, bz = this.p.z;
      this.walkMove(wx, wz, 70, dt);
      if (k.charge && active) { const mv = Math.hypot(this.p.x - bx, this.p.z - bz) / dt; const ahead = sim.phys.ground(this.p.x + a.dirX, this.p.y, this.p.z + a.dirZ, 1, 2.5); if (!Number.isFinite(ahead)) a.t = k.windup + k.active;
        if (a.t > k.windup + 0.12 && mv < 2.4 && (this.body.wallX || this.body.wallZ)) { sim.sfx('crystal_crack', this.p, 1); sim.fx('crystal', this.chest(), 1.4); sim.emit({ t: 'shake', amt: 0.5, x: this.p.x, y: this.p.y, z: this.p.z }); this.armor = Math.max(0, this.armor - 0.6); this.reel(this.def.staggerTime); return; } }
    } else this.walkMove(0, 0, 20, dt);
    if (a.t >= a.dur && this.action === a) { this.action = null; }
  }
  reel(time: number): void { this.stagger = time; this.poise = 0; this.begin('stagger', time); }
  take(sim: Sim, dmg: number, poise: number, armorBreak: number, src: Actor | null, from: Vec3): { dmg: number; crit: boolean; blocked: boolean } {
    let crit = false, blocked = false; const a = this.action, k = a?.atk;
    if (this.armor > 0) {
      this.armor = Math.max(0, this.armor - armorBreak - (this.stagger > 0 ? 0.12 : 0.02));
      if (this.armor <= 0) { sim.sfx('crystal_break', this.p, 1); sim.fx('crystal', this.chest(), 2); this.reel(this.def.staggerTime); } else { sim.fx('crystal', this.chest(), 0.4); blocked = true; dmg *= 0.3; poise *= 0.35; }
    } else if (this.def.armor) dmg *= 1.25;
    if (this.stagger > 0) { dmg *= 1.5; crit = true; }
    else if (this.kind === 'skitterer' && Math.abs(angDiff(yawTo(this.p, from), this.yaw)) > 2) { dmg *= 1.6; crit = true; }
    else if (this.kind === 'stalker' && k && a!.name === 'attack2' && a!.t < k.windup) { dmg *= 1.6; poise *= 3; crit = true; }
    if (this.state === 'hidden' || this.state === 'idle') { dmg *= 1.25; }
    this.poise += poise;
    if (this.stagger <= 0 && this.poise >= this.def.poise) this.reel(this.def.staggerTime);
    else if (this.stagger <= 0 && poise > this.def.poise * 0.35 && (!k || a!.t < k.windup * 0.6) && this.kind !== 'crawler' && this.kind !== 'orc') this.begin('hit', 0.32);
    if (src) { if (this.state !== 'chase') this.alarm(sim, src, true); if (this.lockT < 1 && Math.random() < 0.6) { this.target = src; this.lockT = 2.5; } }
    return { dmg, crit, blocked };
  }
  die(sim: Sim): void { this.state = 'dead'; this.mode = 'dead'; this.hp = 0; this.stagger = 0; this.target = null; this.look = null; this.alert = 0; this.begin('death', 1.4); sim.sfx(this.kind + '_death', this.p, 1); sim.fx('dust', this.p, 0.8); }
}
export const zero = v3;
