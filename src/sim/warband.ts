import type { Spawn } from '../world/entities.ts';
import type { Actor } from './actor.ts';
import { Archer, type Jeer } from './archer.ts';
import type { Projectile } from './combat.ts';
import { Enemy } from './enemy.ts';
import { angDiff, clamp, dist, distXZ, yawTo, type Vec3 } from './math.ts';
import type { Physics } from './physics.ts';
import { Raider } from './raider.ts';
import type { Sim } from './sim.ts';

const STRUTS: Jeer[] = [['strut', 2.3, '_taunt'], ['beckon', 1.7, '_laugh'], ['laugh', 1.6, '_laugh']];
/**
 * The archer the others send out where everybody can see her, and she makes the most of it: hand on the hip, a wave, a laugh, while the rest of them
 * get round behind. Taller than any of them and a better shot, and whoever does reach her meets the heel of her boot.
 */
export class Thornshot extends Archer {
  protected override get jeers(): Jeer[] { return STRUTS; }
  /** That was a good shot, and there is time enough to be admired for it. */
  protected override pose(sim: Sim, T: Actor, near: Actor | null): boolean { const d = distXZ(this.p, T.p); if (near || sim.gang.phase !== 'loose' || d < 7.5 || d > 20 || Math.random() > 0.45 + 0.2 * (1 - this.nerve) || !this.clear(sim, this.p, T)) return false; this.mock(sim); return true; }
}

/** A raider with a cooking pot on her head, a cleaver and the lid of the pot. The pot is a weapon too. */
export class PotHelm extends Raider {
  protected override get ring(): string { return 'pot_ring'; }
}

/** The women of the orc clan: each carries more than one way to fight, and changes over when it suits her. */
abstract class Warrior extends Enemy {
  /** Seconds the one she means to change to has made sense already. */ protected swayT = 0; /** And for how long the second has been out. */ protected heavyT = 0; private boast = 4 + Math.random() * 7; private cried = -99;
  constructor(sp: Spawn, phys: Physics) { super(sp, phys); this.patience = 10; this.leash = 30; this.extra.other = 0; this.extra.gone = 0; }
  /** The second of her weapons is out. */ get other(): boolean { return this.extra.other === 1; }
  protected override able(k: { anim: string; arm?: 0 | 1 }): boolean { return k.arm === undefined || k.arm === (this.other ? 1 : 0); }
  /** Puts one weapon away and takes out the other. */
  protected change(sim: Sim, to: 0 | 1): void { this.swayT = 0; this.heavyT = 0; this.guarding = false; this.begin(to ? 'draw' : 'stow', 0.62); sim.sfx(this.kind + '_wrench', this.p, 0.5); }
  protected override act(sim: Sim, dt: number): void {
    const a = this.action!; if ((a.name === 'draw' || a.name === 'stow') && a.t > a.dur * 0.45) this.extra.other = a.name === 'draw' ? 1 : 0;
    if (!a.atk && !a.ward && this.target && this.stagger <= 0 && a.name !== 'buck') this.face(yawTo(this.p, this.target.p), this.def.turn, dt); super.act(sim, dt);
  }
  /** She lets everybody know that she has seen them. */
  override alarm(sim: Sim, who: Actor, spread: boolean): void { const was = this.state; super.alarm(sim, who, spread); if (was === 'chase' || this.state !== 'chase' || this.action || !spread || sim.time - this.cried < 25) return; this.cried = sim.time; this.begin('taunt', 1.7); }
  /** Whether there is nothing between them at the height of her arm. */ protected clear(sim: Sim, T: Actor, from: Vec3 = this.p): boolean { return sim.phys.sees({ x: from.x, y: from.y + this.height * 0.76, z: from.z }, T.chest()); }
  protected gap(T: Actor): number { return distXZ(this.p, T.p) - T.radius - this.radius * 0.6; }
  /** When it is somebody else's turn she has a few words for them from a safe distance. */
  protected brag(sim: Sim, gap: number, dt: number): boolean { if ((this.boast -= dt) > 0 || gap < 3.2 || gap > 9 || sim.mayAttack(this)) return false; this.boast = 9 + Math.random() * 10; this.begin('taunt', 1.7); sim.sfx(this.kind + '_alert', this.p, 0.7); return true; }
}

/** Nearer than this she wants her knives, and how long they have to be out of reach before she takes the bow again. */
const CLOSE = 3.5, FAR = 6.2, WHILE = 2.2;
/**
 * She shoots a bow as tall as she is, and what it throws is nearer a spear than an arrow. It takes her a long breath to draw, and she stands still for it.
 * Close to, she has a knife for each hand, and an iron ball in the end of her braid that goes round once like a flail, or over her head and down.
 */
export class Warbraid extends Warrior {
  private shiftT = 0; private side = 1; private seekT = 0; private spot: Vec3 | null = null;
  constructor(sp: Spawn, phys: Physics) { super(sp, phys); this.patience = 14; }
  protected override chase(sim: Sim, dt: number, visible: Actor | null): void {
    if (this.other) {
      super.chase(sim, dt, visible); const T = this.target; if (this.action || !T || this.state !== 'chase') { this.swayT = 0; return; }
      const gap = this.gap(T); this.swayT = gap > FAR || !this.reachable(T) ? this.swayT + dt : Math.max(0, this.swayT - dt * 2); if (this.swayT > WHILE) this.change(sim, 0); else this.brag(sim, gap, dt); return;
    }
    this.crouch = false; const T = this.quarry(sim, dt, visible); if (!T || this.astray(sim, T, dt)) return;
    const d = this.def, gap = this.gap(T), yaw = yawTo(this.p, T.p), off = Math.abs(angDiff(yaw, this.yaw)), los = this.clear(sim, T), can = sim.mayAttack(this); this.look = T.chest(); this.chatter(sim); this.shiftT -= dt;
    if (gap < CLOSE && los && this.reachable(T)) { // the ball first, if there is a moment for it, and then the knives
      if (can && off < 0.7 && this.did.past.at(-1) !== 'attack3' && this.did.past.at(-1) !== 'attack4' && Math.random() < 0.5) { const k = this.option(gap, off); if (k && !k.proj) { this.launch(sim, k, yaw); return; } }
      this.change(sim, 1); return;
    }
    if (los && gap < d.attacks[4].max) {
      this.spot = null; if (can && off < 0.25 && this.shiftT <= 0) { const k = this.option(gap, off); if (k?.proj) { this.launch(sim, k, yaw); this.shiftT = k.windup + k.active + k.recover + 0.5 + Math.random() * 0.9; this.side = Math.random() < 0.5 ? -1 : 1; if (T === sim.actor) sim.hint('greatbow'); return; } }
      if (this.brag(sim, gap, dt)) return; const r = clamp((gap - 9.5) / 3, -1, 1); // between two shots she does not stand where the last one came from
      if (this.shiftT > 0) this.steer(sim, yaw + this.side * (Math.PI / 2) * (1 - r * 0.55), d.walk * 1.6, dt, yaw); else { this.walkMove(0, 0, d.accel, dt); this.face(yaw, d.turn, dt); } return;
    }
    if ((this.seekT -= dt) <= 0) { this.seekT = 2.2; this.spot = this.vantage(sim, T); } if (this.go(sim, this.spot ?? T.p, d.run * 0.85, dt)) { this.spot = null; this.seekT = Math.min(this.seekT, 0.4); this.walkMove(0, 0, d.accel, dt); this.face(yaw, d.turn, dt); }
  }
  /** Somewhere not far off from which there is a clear line to them. */
  private vantage(sim: Sim, T: Actor): Vec3 | null {
    let best: Vec3 | null = null, bs = 1e9; const a0 = Math.random() * 6.28; for (let i = 0; i < 26; i++) { const r = 1.5 + 9 * Math.sqrt((i + 0.5) / 26), a = a0 + i * 2.39996, q = sim.nav.nearest(this.navKind, { x: this.p.x + Math.cos(a) * r, y: this.p.y, z: this.p.z + Math.sin(a) * r }, 0.8); if (!q) continue; const far = distXZ(q, T.p); if (far < 5 || far > 18 || !this.clear(sim, T, q)) continue; const s = distXZ(q, this.p) + Math.abs(far - 11) * 0.5; if (s < bs && sim.nav.path(this.navKind, this.p, q).complete) { bs = s; best = q; } }
    return best;
  }
}

/** How far off she runs her circles, and the seconds she keeps it up. */
const RING = 4.5;
/** The fastest thing down here on two legs. She comes in, strikes, is away again, runs round whoever it was at full speed and comes down on them out of the air with the maul. */
export class Skullmother extends Warrior {
  private ringT = 0; private side = 1; private jam = 0;
  /** On her way round them. */ get circling(): boolean { return this.ringT > 0 && !this.action; }
  protected override launch(...o: Parameters<Enemy['launch']>): void { super.launch(...o); const again = Math.random() < 0.34 - 0.2 * this.nerve; this.ringT = again ? 0 : 1 + Math.random() * 1.1; this.side = Math.random() < 0.5 ? -1 : 1; }
  protected override chase(sim: Sim, dt: number, visible: Actor | null): void {
    const T = this.target, can = sim.mayAttack(this); if (!T?.alive || (this.ringT <= 0 && can) || !this.reachable(T) || distXZ(this.p, T.p) > 8) { if (this.ringT > 0) this.ringT -= dt; super.chase(sim, dt, visible); return; }
    if (!this.quarry(sim, dt, visible) || this.astray(sim, T, dt)) return; this.crouch = false; this.look = T.chest(); this.chatter(sim); this.ringT -= dt; const gap = this.gap(T), yaw = yawTo(this.p, T.p), d = this.def; if (this.brag(sim, gap, dt)) return;
    // all the way round, and whenever it suits her, in
    if (can && this.ringT <= 0.25 && sim.phys.sees(this.eye(), T.chest())) { const k = d.attacks.find((m) => m.anim === 'attack7')!; if (gap > k.min && gap < k.max && this.cds[d.attacks.indexOf(k)] <= 0 && this.level(sim, T.p, dt)) { this.launch(sim, k, yaw); return; } }
    const r = clamp((gap - RING) / 1.6, -1, 1); this.jam = this.speed < 1.4 ? this.jam + dt : 0; if (this.jam > 0.3) { this.jam = 0; this.side = -this.side; }
    this.steer(sim, yaw + this.side * (Math.PI / 2) * (1 - r * 0.62), can ? d.run * 0.95 : d.run * 0.6, dt, null);
  }
}

/** How far she goes for an axe that lies about, and how near to it somebody else must not be. */
const FETCH = 13, TAKEN = 2;
/**
 * The smallest of them and the strongest. Two hand axes, which she throws one after the other, and which she wants back: when nobody presses her she runs
 * to where they lie and picks them up. With both of them gone, or somebody in her face, she takes the great axe of the guards from her back.
 */
export class Champion extends Warrior {
  private want: Projectile | null = null; private took = false; private throwT = 0; /** Seconds she will go for her axes whoever is at her heels. */ private bentT = 0;
  /** She has seen them, and lets the others have their turn first. */ watching = false; private struck = false; private cheer = 1.5;
  /** She does not share a fight: as long as more than one of the others is at it, she stands by, beats her axes together and laughs. Whoever strikes her has her at once. */
  private others(sim: Sim): boolean { let n = 0; for (const f of sim.foes) if (f !== this && f.alive && f.engaged && !f.echo && distXZ(f.p, this.p) < 26) n++; return n > 1 || !!sim.ambush.on?.groups.includes(this.spawn.group); }
  override alarm(sim: Sim, who: Actor, spread: boolean): void { if (this.state !== 'chase' && !this.struck && !this.band && !this.harried && this.others(sim)) { if (!this.watching) this.cheer = 1 + Math.random(); this.watching = true; this.goal = null; return; } this.watching = false; super.alarm(sim, who, spread); }
  override take(...o: Parameters<Enemy['take']>): ReturnType<Enemy['take']> { this.struck = true; return super.take(...o); }
  protected override idle(sim: Sim, dt: number): void {
    if (this.brawl(sim)) this.stand(sim, dt); else super.idle(sim, dt);
  }
  protected override investigate(sim: Sim, dt: number): void { if (this.brawl(sim)) this.stand(sim, dt); else super.investigate(sim, dt); }
  /** Nobody fights behind her back without her turning round for it. */
  private brawl(sim: Sim): boolean { if (!this.watching && this.others(sim)) { const T = sim.party.find((a) => a.alive && distXZ(a.p, this.p) < 16 && sim.phys.sees(this.eye(), a.chest())); if (T) this.alarm(sim, T, false); } return this.watching; }
  private stand(sim: Sim, dt: number): void {
    const T = sim.party.reduce((a, b) => (distXZ(a.p, this.p) < distXZ(b.p, this.p) ? a : b)), far = distXZ(T.p, this.p);
    if (far > 30 || !T.alive) { this.watching = false; return; } if (!this.others(sim)) { this.alarm(sim, T, true); return; } // her turn
    this.crouch = false; this.look = T.chest(); this.walkMove(0, 0, this.def.accel, dt); this.face(yawTo(this.p, T.p), this.def.turn, dt); if (far < 2.2) { this.struck = true; return; } // too near
    if ((this.cheer -= dt) <= 0) { this.cheer = 5 + Math.random() * 5; const a = ['taunt', 'laugh', 'beckon'][Math.floor(Math.random() * 3)]; this.begin(a, a === 'taunt' ? 1.7 : 1.5); sim.sfx(this.kind + '_idle', this.p, 0.8); }
  }
  /** Her axes that lie or stick somewhere. */
  strewn(sim: Sim): Projectile[] { return sim.combat.projectiles.filter((q) => q.kind === 'axe' && q.owner === this && q.rest !== undefined && q.rest >= 0 && q.dead === 0); }
  protected override able(k: { anim: string; arm?: 0 | 1 }): boolean { const g = this.extra.gone; return super.able(k) && !((g & 1 && (k.anim === 'throw_r' || k.anim === 'attack1')) || (g & 2 && (k.anim === 'throw_l' || k.anim === 'attack2')) || (g && (k.anim === 'attack3' || k.anim === 'attack4' || k.anim === 'parry'))); }
  protected override act(sim: Sim, dt: number): void {
    const a = this.action!; if (this.other) this.heavyT += dt; super.act(sim, dt); if (a.fired && (a.name === 'throw_r' || a.name === 'throw_l')) { this.extra.gone |= a.name === 'throw_r' ? 1 : 2; this.throwT = 3.5 + Math.random() * 4; }
    if (a.name === 'fetch' && !this.took && a.t > a.dur * 0.5) { this.took = true; const q = this.want; this.want = null; if (q && q.dead === 0 && dist(q.p, this.p) < 2.6) { q.dead = 1; this.extra.gone &= q.k.anim === 'throw_r' ? ~1 : ~2; sim.sfx('champion_wrench', this.p, 0.8); } }
  }
  protected override chase(sim: Sim, dt: number, visible: Actor | null): void {
    const T = this.target, gone = this.extra.gone; if (!T?.alive) { this.want = null; super.chase(sim, dt, visible); return; }
    const gap = this.gap(T), near = gap < 2.8 && this.reachable(T); this.throwT -= dt;
    if (this.other) { this.heavyT += dt; this.swayT = !gone && gap > 4.4 ? this.swayT + dt : Math.max(0, this.swayT - dt); if (this.swayT > 0.9 || (!gone && this.heavyT > 10 + this.nerve * 4)) { this.change(sim, 0); this.throwT = 0; return; } }
    else if (gone === 3 || (gone && near && Math.random() < dt * 0.35)) { this.change(sim, 1); return; } else if (near) { if ((this.swayT += dt) > 8 + this.nerve * 6) { this.change(sim, 1); return; } }
    else if (!gone && this.throwT <= 0 && gap < 11 && sim.mayAttack(this) && this.clear(sim, T)) { // room enough for an axe
      const y = yawTo(this.p, T.p), hand = Math.random() < 0.7 ? 'throw_r' : 'throw_l', k = this.def.attacks.find((m) => m.anim === hand)!; if (gap > k.min) { this.walkMove(0, 0, this.def.accel, dt); this.face(y, this.def.turn, dt); this.look = T.chest(); if (Math.abs(angDiff(y, this.yaw)) < 0.2) this.launch(sim, k, y); return; }
    }
    if (gone && near && Math.random() < dt * 0.9) { const q = this.strewn(sim).find((o) => dist(o.p, this.p) < 1.7); if (q) { this.want = q; this.took = false; this.begin('fetch', 0.85); return; } } // it lies at her feet, and she takes the chance
    if (this.other && gone && this.heavyT > 8 + this.nerve * 5) { this.bentT = 5; this.heavyT = 0; } this.bentT = gone ? this.bentT - dt : 0;
    if (gone && (gap > 3.4 || this.bentT > 0)) { // while nobody is at her, or because she has had enough of doing without them
      if (!this.want || this.want.dead > 0) { let b: Projectile | null = null, bd = FETCH; for (const q of this.strewn(sim)) { const l = dist(q.p, this.p); if (l < bd && distXZ(q.p, T.p) > TAKEN && sim.party.every((p) => !p.alive || distXZ(p.p, q.p) > TAKEN * 0.8)) { const at = sim.nav.nearest(this.navKind, q.p, 1.4); if (at && sim.nav.path(this.navKind, this.p, at).complete) { bd = l; b = q; } } } this.want = b; }
      const q = this.want; if (q) { if (!this.quarry(sim, dt, visible)) { this.want = null; return; } this.crouch = this.guarding = false; this.look = q.p; if (distXZ(q.p, T.p) < TAKEN * 0.8) { this.want = null; return; } if (distXZ(q.p, this.p) < 0.85 || this.go(sim, sim.nav.nearest(this.navKind, q.p, 1.4) ?? q.p, this.def.run, dt)) { if (dist(q.p, this.p) > 2.6) { q.dead = 1; this.extra.gone &= q.k.anim === 'throw_r' ? ~1 : ~2; this.want = null; return; } this.took = false; this.begin('fetch', 0.85); if (T === sim.actor) sim.hint('axes'); } return; }
    } else this.want = null;
    super.chase(sim, dt, visible); if (!this.action && this.state === 'chase') this.brag(sim, gap, dt);
  }
}
