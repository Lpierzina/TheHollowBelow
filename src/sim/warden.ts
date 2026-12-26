import type { AttackDef } from '../data/heroes.ts';
import { ARENA, LIFT } from '../world/entities.ts';
import type { Actor } from './actor.ts';
import { Foe } from './enemy.ts';
import { angDiff, clamp, copy, dist, distXZ, turnTo, yawTo, type Vec3 } from './math.ts';
import type { Physics } from './physics.ts';
import type { Sim } from './sim.ts';

const W = (a: Partial<AttackDef> & { anim: string; windup: number; active: number; recover: number; dmg: number }): AttackDef => ({ poise: 40, sfx: 'warden_slam', ...a });
const MOVES = {
  slam: W({ anim: 'slam', windup: 1.05, active: 0.16, recover: 1.0, dmg: 30, blast: 3.3, push: 8, shake: 0.8 }),
  sweep: W({ anim: 'sweep', windup: 0.85, active: 0.42, recover: 0.8, dmg: 22, range: 5.6, arc: 210, reachY: 3, push: 9, sfx: 'warden_sweep' }),
  stomp: W({ anim: 'stomp', windup: 0.95, active: 0.14, recover: 0.9, dmg: 18, push: 6, shake: 1, sfx: 'warden_stomp' }),
  charge: W({ anim: 'charge', windup: 1.15, active: 1.5, recover: 0.9, dmg: 28, range: 2.9, arc: 130, reachY: 3, lunge: 11, push: 12, sfx: 'warden_charge' }),
  beam: W({ anim: 'beam', windup: 1.3, active: 2.7, recover: 0.8, dmg: 13, sfx: 'warden_beam' }),
};
export const WARDEN_HP = 1050;
/** Where the Warden kneels before it wakes. */
export const WARDEN_HOME: Vec3 = { x: -52, y: -32, z: -206.6 };
export interface FallingStone { x: number; y: number; z: number; t: number; dur: number; r: number }

/**
 * The Stone Warden. Phase 1: heavy but honest blows. Phase 2: the core seals and only the partner's conduit opens it.
 * Phase 3: as phase 2, faster, with the beam and falling stone.
 */
export class Warden extends Foe {
  readonly name = 'The Stone Warden'; readonly xp = 180;
  phase_ = 0; exposed = 0; asleep = true; private cd = 1.6; private next = 0; private pace = 0; beamYaw = 0; private beamHit = 0; private invuln = 0; private stepD = 0; private wakeT = 0; private pending = 0; private lastHint = 0; ringR = -1; private ringHits = new Set<Actor>();
  /** Seconds until each conduit can fire again. */
  conduitCd = 0; stones: FallingStone[] = []; private stoneCd = 9;
  constructor(phys: Physics) {
    super('warden', phys, 1.5, 5.2, 0.5); this.hp = this.maxHp = WARDEN_HP; this.body.teleport(WARDEN_HOME.x, WARDEN_HOME.y + 0.05, WARDEN_HOME.z); copy(this.prev, this.p); this.begin('sleep', 1e9, { loop: true });
    this.extra = { core: 0, rage: 0, wake: 0, beam: 0, beamYaw: 0, beamPitch: 0 };
  }
  get engaged(): boolean { return !this.asleep && this.alive; }
  hear(): void { /* The Warden hears everything already. */ }
  distractBy(sim: Sim, who: Actor): void { if (this.engaged) { this.target = who; this.pending = 4; sim.sfx('warden_groan', this.p, 0.7); } }
  wake(sim: Sim): void { this.asleep = false; this.begin('rise', 3.6); this.invuln = 3.6; this.wakeT = 0; this.phase_ = 1; this.target = sim.hero; sim.sfx('warden_wake', this.p, 1); }
  get sealed(): boolean { return this.phase_ >= 2 && this.exposed <= 0; }

  expose(sim: Sim, time: number): void {
    this.exposed = time; this.conduitCd = time + 7; this.ringR = -1; this.begin('stagger', Math.min(time, 6.5)); this.stagger = Math.min(time, 6.5);
    sim.sfx('core_open', this.p, 1); sim.emit({ t: 'shake', amt: 0.7, x: this.p.x, y: this.p.y, z: this.p.z }); sim.fx('core_burst', { x: this.p.x, y: this.p.y + 3.4, z: this.p.z }, 1.6);
  }
  update(sim: Sim, dt: number): void {
    this.revealed -= dt; const e = this.extra;
    this.conduitCd = Math.max(0, this.conduitCd - dt); this.invuln -= dt;
    if (this.mode === 'dead') { if (this.action) this.action.t += dt; e.core = Math.max(0, e.core - dt * 0.4); return; }
    if (this.asleep) { e.wake = clamp(1 - distXZ(sim.hero.p, this.p) / 26, 0, 0.3); if (this.action) this.action.t += dt; return; }
    e.wake = Math.min(1, e.wake + dt * 0.5); this.alert = 1;
    this.exposed = Math.max(0, this.exposed - dt);
    const open = this.phase_ === 1 ? 0.35 : this.exposed > 0 ? 1 : 0; e.core += clamp(open - e.core, -dt * 2, dt * 3); e.rage += clamp((this.phase_ === 3 ? 1 : this.phase_ === 2 ? 0.45 : 0) - e.rage, -dt, dt);
    this.rings(sim, dt); this.fallStones(sim, dt);
    const f = this.hp / this.maxHp;
    if (this.phase_ === 1 && f <= 0.7) this.shift(sim, 2); else if (this.phase_ === 2 && f <= 0.34 && this.exposed <= 0) this.shift(sim, 3);
    if (this.stagger > 0) { this.stagger -= dt; if (this.action) this.action.t += dt; this.walkMove(0, 0, 10, dt); if (this.stagger <= 0) this.action = null; return; }
    if (this.action) { this.act(sim, dt); return; }
    // ---- choose
    this.pending -= dt; this.cd -= dt;
    if (!this.target?.alive || this.pending <= 0) { this.pending = 3.2; this.target = this.choose(sim); }
    const T = this.target ?? sim.hero, flat = distXZ(this.p, T.p), yaw = yawTo(this.p, T.p), gap = flat - 1.5, off = Math.abs(angDiff(yaw, this.yaw));
    this.look = T.chest();
    const fast = this.phase_ === 3 ? 0.72 : this.phase_ === 2 ? 0.88 : 1;
    if (this.cd <= 0 && off < 0.7 && T.p.y - this.p.y < 4.5) {
      const r = Math.random(); let m: keyof typeof MOVES | null = null;
      if (gap < 3.4) m = r < 0.4 ? 'slam' : r < 0.75 ? 'sweep' : 'stomp';
      else if (gap < 7) m = r < 0.45 ? 'stomp' : this.phase_ === 3 && r < 0.75 ? 'beam' : r < 0.8 ? 'charge' : null;
      else m = this.phase_ === 3 && r < 0.45 ? 'beam' : r < 0.7 ? 'charge' : null;
      if (m) { const k = MOVES[m]; this.attack({ ...k, windup: k.windup * fast, recover: k.recover * fast }, { dirX: Math.sin(yaw), dirZ: Math.cos(yaw) }); this.action!.name = m; sim.sfx('warden_windup', this.p, 0.9); if (m === 'beam') this.beamYaw = yaw - 0.9 * (this.next = Math.random() < 0.5 ? 1 : -1); return; }
      this.cd = 0.4;
    }
    this.pace = clamp((gap - 1.6) * 0.8, 0, this.phase_ === 3 ? 3.1 : 2.3); if (off > 0.9) this.pace *= 0.2;
    const c = ARENA.c, nx = this.p.x + Math.sin(this.yaw) * 2, nz = this.p.z + Math.cos(this.yaw) * 2; if (Math.hypot(nx - c[0], nz - c[2]) > ARENA.r - 2.6) this.pace = 0;
    this.walkMove(Math.sin(this.yaw) * this.pace, Math.cos(this.yaw) * this.pace, 6, dt); this.face(yaw, 1.5 / fast, dt);
    this.stepD += this.speed * dt; if (this.stepD > 1.9) { this.stepD = 0; sim.sfx('warden_step', this.p, 0.8); sim.emit({ t: 'shake', amt: 0.18, x: this.p.x, y: this.p.y, z: this.p.z }); }
  }
  /** Prefers whoever the player drives a little less while they work a mechanism, so the switch is readable, not cruel. */
  private choose(sim: Sim): Actor | null {
    const h = sim.hero, c = sim.comp; if (!h.alive) return c.alive ? c : null; if (!c.alive || c.p.y - this.p.y > 4) return h;
    return Math.random() < (sim.control === 'companion' ? 0.72 : 0.7) ? h : c;
  }
  private shift(sim: Sim, n: number): void {
    this.phase_ = n; this.exposed = 0; this.stagger = 0; this.conduitCd = Math.min(this.conduitCd, 2); this.begin('roar', 2.6); this.invuln = 2.6; this.cd = 1.2;
    sim.wardenPhase(n); sim.sfx('warden_roar', this.p, 1); sim.emit({ t: 'shake', amt: 1, x: this.p.x, y: this.p.y, z: this.p.z }); sim.fx('core_burst', { x: this.p.x, y: this.p.y + 3.4, z: this.p.z }, 1);
  }
  private act(sim: Sim, dt: number): void {
    const a = this.action!, k = a.atk; a.t += dt; let v = 0;
    if (k) {
      const T = this.target ?? sim.hero, on = a.t >= k.windup, active = on && a.t < k.windup + k.active;
      if (a.t < k.windup * 0.78 && a.name !== 'beam') { this.face(yawTo(this.p, T.p), a.name === 'charge' ? 2.4 : 1.5, dt); a.dirX = Math.sin(this.yaw); a.dirZ = Math.cos(this.yaw); }
      if (on && !a.fired) {
        a.fired = true; sim.sfx(k.sfx, this.p, 1); if (k.shake) sim.emit({ t: 'shake', amt: k.shake, x: this.p.x, y: this.p.y, z: this.p.z });
        if (a.name === 'slam') { const at = { x: this.p.x + a.dirX * 3.1, y: this.p.y, z: this.p.z + a.dirZ * 3.1 }; sim.blast(this, at, k, a); sim.fx('slam', at, 1.6); }
        if (a.name === 'stomp') { this.ringR = 1.2; this.ringHits.clear(); sim.fx('stomp', this.p, 2); }
      }
      if (k.range && active) sim.melee(this, k, a);
      if (a.name === 'charge' && active) {
        v = k.lunge!; const c = ARENA.c, nx = this.p.x + a.dirX * 2.4, nz = this.p.z + a.dirZ * 2.4, out = Math.hypot(nx - c[0], nz - c[2]) > ARENA.r - 1.4;
        if (out || (a.t > k.windup + 0.25 && (this.body.wallX || this.body.wallZ) && this.speed < 5)) { a.t = k.windup + k.active; v = 0; this.vel.x = this.vel.z = 0; sim.emit({ t: 'shake', amt: 0.8, x: this.p.x, y: this.p.y, z: this.p.z }); sim.sfx('warden_crash', this.p, 1); sim.fx('dust', { x: nx, y: this.p.y + 1, z: nz }, 2); if (this.phase_ === 1) { this.stagger = 2.6; this.begin('stagger', 2.6); return; } }
      }
      if (a.name === 'beam') this.beam(sim, a.t, k, dt, active);
    }
    this.walkMove(a.dirX * v, a.dirZ * v, v ? 30 : 14, dt);
    if (a.t >= a.dur && this.action === a) { this.action = null; this.cd = (this.phase_ === 3 ? 0.7 : this.phase_ === 2 ? 1.1 : 1.5) * (0.8 + Math.random() * 0.5); }
  }
  beamLen = 0; beamFrom: Vec3 = { x: 0, y: 0, z: 0 }; beamDir: Vec3 = { x: 0, y: 0, z: 1 };
  private beam(sim: Sim, t: number, k: AttackDef, dt: number, active: boolean): void {
    const e = this.extra; this.yaw = turnTo(this.yaw, this.beamYaw, 2.2 * dt); this.beamHit -= dt;
    if (!active) { e.beam = 0; this.beamLen = 0; if (t < k.windup && t > k.windup - 0.5) e.beam = 0.15; return; }
    this.beamYaw += this.next * dt * 0.78; e.beam = 1; e.beamYaw = this.beamYaw;
    const o = this.beamFrom, d = this.beamDir; o.x = this.p.x + Math.sin(this.yaw) * 1.1; o.y = this.p.y + 3.4; o.z = this.p.z + Math.cos(this.yaw) * 1.1;
    const el = -0.27, h = Math.cos(el); d.x = Math.sin(this.beamYaw) * h; d.y = Math.sin(el); d.z = Math.cos(this.beamYaw) * h; e.beamPitch = el;
    const l = sim.phys.cast(o.x, o.y, o.z, d.x, d.y, d.z, 30); this.beamLen = l < 0 ? 30 : l;
    if (this.beamHit > 0) return;
    for (const a of sim.party) { const c = a.chest(), vx = c.x - o.x, vz = c.z - o.z, along = vx * Math.sin(this.beamYaw) + vz * Math.cos(this.beamYaw), side = Math.abs(vx * Math.cos(this.beamYaw) - vz * Math.sin(this.beamYaw)); if (along > 0 && along < 17 && side < 0.75 + a.radius && a.p.y < this.p.y + 4.2 && sim.phys.sees(o, c)) { sim.hurtActor(a, k.dmg, this, { poise: 10, push: 2 }); this.beamHit = 0.42; } }
  }
  private rings(sim: Sim, dt: number): void {
    if (this.ringR < 0) return; const r0 = this.ringR; this.ringR += dt * 9.5; this.extra.ring = this.ringR;
    for (const a of sim.party) { const d = distXZ(a.p, this.p); if (!this.ringHits.has(a) && d > r0 - 0.5 && d < this.ringR + 0.2) { this.ringHits.add(a); if (a.p.y - this.p.y < 0.45 && a.mode !== 'fly') sim.hurtActor(a, MOVES.stomp.dmg, this, { poise: 30, push: 6 }); } }
    if (this.ringR > 11) { this.ringR = -1; this.extra.ring = -1; }
  }
  private fallStones(sim: Sim, dt: number): void {
    for (const s of this.stones) { const was = s.t; s.t += dt; if (was < s.dur && s.t >= s.dur) { sim.sfx('rock_impact', s, 1); sim.fx('rockfall', s, 1); sim.emit({ t: 'shake', amt: 0.35, x: s.x, y: s.y, z: s.z }); for (const a of sim.party) if (distXZ(a.p, s) < s.r + a.radius && a.p.y - s.y < 3) sim.hurtActor(a, 17, this, { poise: 26, push: 4, from: s }); } }
    this.stones = this.stones.filter((s) => s.t < s.dur + 0.6);
    if (this.phase_ < 3 || this.stagger > 0) return; this.stoneCd -= dt; if (this.stoneCd > 0) return; this.stoneCd = 7.5 + Math.random() * 3;
    const T = sim.actor; for (let i = 0; i < 5; i++) { const a = Math.random() * 6.28, r = i ? 1.5 + Math.random() * 5 : 0, x = T.p.x + Math.cos(a) * r, z = T.p.z + Math.sin(a) * r; if (Math.hypot(x - ARENA.c[0], z - ARENA.c[2]) < ARENA.r - 1) this.stones.push({ x, y: ARENA.c[1], z, t: -i * 0.22, dur: 1.35, r: 1.25 }); }
    sim.sfx('rock_warn', T.p, 0.8);
  }
  take(sim: Sim, dmg: number, poise: number, _ab: number, src: Actor | null): { dmg: number; crit: boolean; blocked: boolean } {
    if (this.asleep || this.invuln > 0) return { dmg: 0, crit: false, blocked: true };
    const comp = src === sim.comp;
    if (this.exposed > 0) return { dmg: dmg * 2.1, crit: true, blocked: false };
    if (this.phase_ === 1) { this.poise += poise; if (this.poise > 260) { this.poise = 0; this.stagger = 2.2; this.begin('stagger', 2.2); } return { dmg: dmg * (this.stagger > 0 ? 1.5 : 1), crit: this.stagger > 0, blocked: false }; }
    if (sim.time - this.lastHint > 9 && !comp) { this.lastHint = sim.time; sim.wardenSealedHint(); }
    return { dmg: dmg * (this.phase_ === 3 ? 0.22 : 0.12), crit: false, blocked: true };
  }
  die(sim: Sim): void { this.mode = 'dead'; this.hp = 0; this.stagger = 0; this.ringR = -1; this.extra.ring = -1; this.extra.beam = 0; this.beamLen = 0; this.stones = []; this.begin('death', 4.5); sim.sfx('warden_death', this.p, 1); }
}
export const _unused = [dist, LIFT];
