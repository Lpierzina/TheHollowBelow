import type { AttackDef } from '../data/heroes.ts';
import { ARENA, LIFT } from '../world/entities.ts';
import type { Actor } from './actor.ts';
import { Companion } from './companion.ts';
import { Foe } from './enemy.ts';
import { angDiff, clamp, copy, dist, distXZ, turnTo, yawTo, type Vec3 } from './math.ts';
import { Repertoire, timed } from './moves.ts';
import type { Physics } from './physics.ts';
import type { Sim } from './sim.ts';

const W = (a: Partial<AttackDef> & { anim: string; windup: number; active: number; recover: number; dmg: number }): AttackDef => ({ poise: 40, sfx: 'warden_slam', ...a });
const MOVES = {
  slam: W({ anim: 'slam', windup: 1.05, active: 0.16, recover: 1.0, dmg: 30, blast: 3.3, push: 8, shake: 0.8 }),
  sweep: W({ anim: 'sweep', windup: 0.85, active: 0.42, recover: 0.8, dmg: 22, range: 5.6, arc: 210, reachY: 3, push: 9, sfx: 'warden_sweep' }),
  stomp: W({ anim: 'stomp', windup: 0.95, active: 0.14, recover: 0.9, dmg: 18, push: 6, shake: 1, sfx: 'warden_stomp' }),
  charge: W({ anim: 'charge', windup: 1.15, active: 1.5, recover: 0.9, dmg: 28, range: 2.9, arc: 130, reachY: 3, lunge: 11, push: 12, sfx: 'warden_charge' }),
  // the hammer brought round flat, right to left, and the slab driven straight out at whoever crowds it
  hook: W({ anim: 'hook', windup: 0.95, active: 0.32, recover: 0.95, dmg: 24, range: 5.4, arc: 170, reachY: 3, push: 10, sfx: 'warden_sweep' }),
  shove: W({ anim: 'shove', windup: 0.7, active: 0.2, recover: 0.75, dmg: 15, poise: 44, range: 4.1, arc: 110, reachY: 3, push: 15, lunge: 3, sfx: 'warden_shove' }),
  summon: W({ anim: 'summon', windup: 1.3, active: 0.4, recover: 0.9, dmg: 17, sfx: 'warden_groan', shake: 0.5 }),
  beam: W({ anim: 'beam', windup: 1.3, active: 2.7, recover: 0.8, dmg: 13, sfx: 'warden_beam' }),
};
type Name = keyof typeof MOVES;
/** What one blow may run on into, and how likely that is at most. */
const THEN: Partial<Record<Name, [Name, number][]>> = { sweep: [['hook', 0.4], ['slam', 0.15]], hook: [['sweep', 0.35]], slam: [['stomp', 0.3]], shove: [['slam', 0.35], ['hook', 0.2]] };
/** Where the armour sits that goes with the second and with the third phase, and how much of it. */
const LOOSE = [[[-1.35, 3.8, 0, 1.3], [-0.6, 3.3, 0.55, 0.7], [-0.9, 1.7, 0, 0.8]], [[-0.3, 4.4, -0.6, 1.1], [1.25, 3.75, 0, 1.1], [0.95, 2.9, 0.1, 0.8], [0.6, 3.3, 0.55, 0.7]]] as const;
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
  phase_ = 0; exposed = 0; asleep = true; private cd = 1.6; private next = 0; private pace = 0; beamYaw = 0; private beamHit = 0; private invuln = 0; private stepD = 0; private foot = 1; private wakeT = 0; private pending = 0; private lastHint = 0; ringR = -1; private ringHits = new Set<Actor>();
  /** Seconds until each conduit can fire again. */
  conduitCd = 0; stones: FallingStone[] = []; private stoneCd = 9; private readonly did = new Repertoire(); private on: Name | null = null; private beaten = 0; private guardCd = 6; /** Seconds left behind the slab, and how often that has been struck. */ private shield = 0; private rung = 0; /** Seconds until loosened armour falls. */ private loose = 0; /** Seconds for which it minds nobody but whoever growled at it. */ heed = 0;
  constructor(phys: Physics) {
    super('warden', phys, 1.5, 5.2, 0.5); this.hp = this.maxHp = WARDEN_HP; this.body.teleport(WARDEN_HOME.x, WARDEN_HOME.y + 0.05, WARDEN_HOME.z); copy(this.prev, this.p); this.begin('sleep', 1e9, { loop: true });
    this.extra = { core: 0, rage: 0, wake: 0, beam: 0, beamYaw: 0, beamPitch: 0, wound: 0, broken: 0 };
  }
  get engaged(): boolean { return !this.asleep && this.alive; }
  override get deaf(): boolean { return this.asleep || this.invuln > 0; }
  hear(): void { /* The Warden hears everything already. */ }
  /** Even that head can be pecked at: for as long as it lasts it has eyes for nothing else. */
  override harass(sim: Sim, by: Actor, time: number): void { if (!this.engaged || this.deaf || this.caught || this.stagger > 0) return; if (!this.harried) { sim.sfx('warden_groan', this.p, 0.7); this.distractBy(sim, by, time, true); } this.harried = { by, t: time }; this.heed = Math.max(this.heed, time); this.target = by; }
  override released(): void { super.released(); this.heed = Math.min(this.heed, 0.5); }
  distractBy(sim: Sim, who: Actor, stun: number, rapt = false): void {
    if (!this.engaged) return; this.target = who; this.pending = 4; sim.sfx('warden_groan', this.p, 0.7); if (!rapt || this.deaf) return;
    const a = this.action; if (a?.atk && a.t < a.atk.windup * 0.5) this.action = null; this.heed = stun; this.shield = 0; this.guarding = false; this.on = null; // turns its back on everybody else
  }
  wake(sim: Sim): void { this.asleep = false; this.begin('rise', 3.6); this.invuln = 3.6; this.wakeT = 0; this.phase_ = 1; this.target = sim.hero; sim.sfx('warden_wake', this.p, 1); }
  get sealed(): boolean { return this.phase_ >= 2 && this.exposed <= 0; }

  expose(sim: Sim, time: number): void {
    this.shield = 0; this.guarding = false; this.on = null; this.exposed = time; this.conduitCd = time + 7; this.ringR = -1; sim.muster?.dazzle(sim); this.begin('stagger', Math.min(time, 6.5)); this.stagger = Math.min(time, 6.5);
    sim.sfx('core_open', this.p, 1); sim.emit({ t: 'shake', amt: 0.7, x: this.p.x, y: this.p.y, z: this.p.z }); sim.fx('core_burst', { x: this.p.x, y: this.p.y + 3.4, z: this.p.z }, 1.6);
  }
  update(sim: Sim, dt: number): void {
    this.revealed -= dt; const e = this.extra;
    this.conduitCd = Math.max(0, this.conduitCd - dt); this.invuln -= dt;
    if (this.stagger > 0 || this.mode === 'dead' || this.action) this.guarding = false; this.guardCd -= dt; this.extra.jolt = Math.max(0, (this.extra.jolt ?? 0) - dt / 0.25); this.beaten = Math.max(0, this.beaten - dt * 9);
    if (this.mode === 'dead') { if (this.action) this.action.t += dt; e.core = Math.max(0, e.core - dt * 0.4); return; }
    if (this.asleep) { e.wake = clamp(1 - distXZ(sim.hero.p, this.p) / 26, 0, 0.3); if (this.action) this.action.t += dt; return; }
    e.wake = Math.min(1, e.wake + dt * 0.5); this.alert = 1;
    this.exposed = Math.max(0, this.exposed - dt);
    const open = this.phase_ === 1 ? 0.35 : this.exposed > 0 ? 1 : 0; e.core += clamp(open - e.core, -dt * 2, dt * 3); e.rage += clamp((this.phase_ === 3 ? 1 : this.phase_ === 2 ? 0.45 : 0) - e.rage, -dt, dt);
    this.rings(sim, dt); this.fallStones(sim, dt);
    const f = this.hp / this.maxHp; e.wound = 1 - f; if (this.loose > 0 && (this.loose -= dt) <= 0) this.shed(sim);
    if (this.phase_ === 1 && f <= 0.7) this.shift(sim, 2); else if (this.phase_ === 2 && f <= 0.34 && this.exposed <= 0) this.shift(sim, 3);
    if (this.caught) { if (this.action) this.action.t += dt; this.walkMove(0, 0, 14, dt); return; }
    if (this.stagger > 0) { this.stagger -= dt; if (this.action) this.action.t += dt; this.walkMove(0, 0, 10, dt); if (this.stagger <= 0) this.action = null; return; }
    if (this.harried) { const h = this.harried; h.t -= dt; if (h.t <= 0 || !h.by.alive || this.deaf) { this.harried = null; if (this.action?.name === 'swat') this.action = null; } else if (!this.action && h.t > 0.4) { this.extra.flail = this.extra.flail ? 0 : 1; this.begin('swat', 1.15); } }
    if (this.action?.name === 'swat') { const a = this.action, T = this.target; this.heed -= dt; this.cd = Math.max(this.cd, 0.35); this.walkMove(0, 0, 8, dt); if (T) { this.look = T.chest(); this.face(yawTo(this.p, T.p), 1.8, dt); } if ((a.t += dt) >= a.dur) this.action = null; return; }
    if (this.action) { this.act(sim, dt); return; }
    this.pending -= dt; this.cd -= dt;
    if (this.heed > 0) { this.heed -= dt; const T = this.target; if (T?.alive) { this.cd = Math.max(this.cd, 0.35); this.look = T.chest(); this.walkMove(0, 0, 8, dt); this.face(yawTo(this.p, T.p), 2.1, dt); if (this.heed <= 0) this.pending = 0; return; } this.heed = this.pending = 0; } // then it remembers who has been hammering on it
    // ---- choose
    if (!this.target?.alive || this.pending <= 0) { this.pending = 3.2; this.target = this.choose(sim); }
    const T = this.target ?? sim.hero, flat = distXZ(this.p, T.p), yaw = yawTo(this.p, T.p), gap = flat - 1.5, off = Math.abs(angDiff(yaw, this.yaw));
    this.look = T.chest();
    const fast = this.phase_ === 3 ? 0.72 : this.phase_ === 2 ? 0.88 : 1;
    if (this.shield > 0) { this.behind(sim, dt, yaw, gap, fast); return; }
    if (this.cd <= 0 && off < 0.7 && T.p.y - this.p.y < 4.5) {
      const m = this.move(gap); if (m) { this.go(sim, m, yaw, fast); return; }
      this.cd = 0.4;
    }
    this.pace = clamp((gap - 1.6) * 0.8, 0, this.phase_ === 3 ? 3.1 : 2.3); if (off > 0.9) this.pace *= 0.2;
    const c = ARENA.c, nx = this.p.x + Math.sin(this.yaw) * 2, nz = this.p.z + Math.cos(this.yaw) * 2; if (Math.hypot(nx - c[0], nz - c[2]) > ARENA.r - 2.6) this.pace = 0;
    this.walkMove(Math.sin(this.yaw) * this.pace, Math.cos(this.yaw) * this.pace, 6, dt); this.face(yaw, 1.5 / fast, dt);
    this.stepD += this.speed * dt; if (this.stepD > 1.9) { this.stepD = 0; sim.sfx('warden_step', this.p, 0.8); { const m = (this.foot = -this.foot) * 0.66; sim.fx('dust', { x: this.p.x + Math.cos(this.yaw) * m, y: this.p.y, z: this.p.z - Math.sin(this.yaw) * m }, 1.6); } sim.emit({ t: 'shake', amt: 0.18, x: this.p.x, y: this.p.y, z: this.p.z }); }
  }
  /** What suits the distance, and is not what it has just done. */
  private move(gap: number): Name | null {
    const p = this.phase_, all: [Name, number][] = gap < 2.4 ? [['slam', 3], ['sweep', 2.5], ['stomp', 2], ['hook', 2.2], ['shove', 2.6]] : gap < 3.6 ? [['slam', 3], ['sweep', 2.8], ['stomp', 2], ['hook', 2.8]] : gap < 7 ? [['stomp', 4], ['charge', 2.6], ['beam', p === 3 ? 2.8 : 0], ['summon', p > 1 ? 1.4 : 0], ['slam', 0]] : [['charge', 3.4], ['beam', p === 3 ? 4 : 0], ['summon', p > 1 ? 2 : 0]];
    if (gap > 3.6 && Math.random() < 0.22) return null; return this.did.pick(all.filter((o) => o[1] > 0).map(([id, w]) => ({ id, w }))) as Name | null;
  }
  private go(sim: Sim, m: Name, yaw: number, fast: number): void {
    const k = timed(MOVES[m], fast); this.did.note(m); this.attack({ ...k, recover: k.recover * fast }, { dirX: Math.sin(yaw), dirZ: Math.cos(yaw) }); this.action!.name = m; sim.sfx('warden_windup', this.p, 0.9); if (m === 'beam') this.beamYaw = yaw - 0.9 * (this.next = Math.random() < 0.5 ? 1 : -1);
    this.on = null; let r = Math.random() * (this.phase_ === 1 ? 2.2 : this.phase_ === 2 ? 1.4 : 1); for (const [n, p] of THEN[m] ?? []) { r -= p; if (r < 0) { this.on = n; break; } }
  }
  /** Behind the slab: it turns with whoever is in front, lets them hammer on stone, and drives it into them. Striking from the side or behind gets past it. */
  private behind(sim: Sim, dt: number, yaw: number, gap: number, fast: number): void {
    this.shield -= dt; this.guarding = true; this.walkMove(0, 0, 10, dt); this.face(yaw, 0.95, dt); if (this.shield > 0 && this.rung < 3) return;
    this.shield = 0; this.guarding = false; const near = gap < 2.8; this.cd = 0.5; if (near || (this.rung && gap < 4)) this.go(sim, near ? 'shove' : 'hook', yaw, fast * 0.85);
  }
  /** Prefers whoever the player drives a little less while they work a mechanism, so the switch is readable, not cruel. */
  private choose(sim: Sim): Actor | null {
    const h = sim.hero, c = sim.comp; if (!h.alive) return c.alive ? c : null; if (!c.alive || c.p.y - this.p.y > 4) return h;
    return Math.random() < (sim.control === 'companion' ? 0.72 : 0.7) ? h : c;
  }
  private shift(sim: Sim, n: number): void {
    this.phase_ = n; this.caught = null; this.exposed = 0; this.shield = 0; this.guarding = false; this.on = null; this.stagger = this.heed = 0; this.conduitCd = Math.min(this.conduitCd, 2); this.begin('roar', 2.6); this.invuln = 2.6; this.cd = 1.2; this.loose = 0.62;
    sim.wardenPhase(n); sim.sfx('warden_roar', this.p, 1); sim.emit({ t: 'shake', amt: 1, x: this.p.x, y: this.p.y, z: this.p.z }); sim.fx('core_burst', { x: this.p.x, y: this.p.y + 3.4, z: this.p.z }, 1);
  }
  /** The roar shakes off what the blows have loosened. */
  private shed(sim: Sim): void {
    this.extra.broken = this.phase_; const c = Math.cos(this.yaw), n = Math.sin(this.yaw); sim.sfx('warden_break', this.p, 1); sim.emit({ t: 'shake', amt: 0.55, x: this.p.x, y: this.p.y, z: this.p.z });
    for (const [x, y, z, k] of LOOSE[this.phase_ === 2 ? 0 : 1]) sim.fx('shed', { x: this.p.x + x * c + z * n, y: this.p.y + y, z: this.p.z - x * n + z * c }, k);
  }
  private act(sim: Sim, dt: number): void {
    const a = this.action!, k = a.atk; a.t += dt; let v = 0; if (a.name === 'buck') this.yaw += Math.sin(a.t * 4.6) * 1.5 * dt; // turns on the spot after what it cannot reach
    if (k && this.on && this.phase > 2.35) { // straight on into the next, with a shorter swing back
      const n = this.on, T = this.target ?? sim.hero, y = yawTo(this.p, T.p); this.on = null; if (T.alive && distXZ(this.p, T.p) < (n === 'stomp' ? 9 : 6.4) && Math.abs(angDiff(y, this.yaw)) < 1.3) { this.action = null; this.go(sim, n, y, this.phase_ === 3 ? 0.58 : 0.68); return; }
    }
    if (k) {
      const T = this.target ?? sim.hero, on = a.t >= k.windup, active = on && a.t < k.windup + k.active;
      if (a.t < k.windup * 0.78 && a.name !== 'beam' && a.name !== 'summon') { this.face(yawTo(this.p, T.p), a.name === 'charge' ? 2.4 : 1.5, dt); a.dirX = Math.sin(this.yaw); a.dirZ = Math.cos(this.yaw); }
      if (on && !a.fired) {
        a.fired = true; sim.sfx(k.sfx, this.p, 1); if (k.shake) sim.emit({ t: 'shake', amt: k.shake, x: this.p.x, y: this.p.y, z: this.p.z });
        if (a.name === 'slam') { const at = { x: this.p.x + a.dirX * 3.1, y: this.p.y, z: this.p.z + a.dirZ * 3.1 }; sim.blast(this, at, k, a); sim.muster?.trample(sim, at, k.blast!, k.dmg * 0.8, a); sim.fx('slam', at, 1.6, 'warden'); }
        if (a.name === 'summon') this.quarry(sim, true);
        if (a.name === 'stomp') { this.ringR = 1.2; this.ringHits.clear(); sim.fx('stomp', this.p, 2, 'warden'); }
      }
      if (k.range && active) { sim.melee(this, k, a); sim.muster?.swung(sim, k, a); } if (a.name === 'shove' && active) v = k.lunge!;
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
    for (const s of this.stones) { const was = s.t; s.t += dt; if (was < s.dur && s.t >= s.dur) { sim.sfx('rock_impact', s, 1); sim.fx('rockfall', s, 1); sim.emit({ t: 'shake', amt: 0.35, x: s.x, y: s.y, z: s.z }); for (const a of sim.party) if (distXZ(a.p, s) < s.r + a.radius && a.p.y - s.y < 3) sim.hurtActor(a, 17, this, { poise: 26, push: 4, from: s }); sim.muster?.trample(sim, s, s.r, 15, null); } }
    this.stones = this.stones.filter((s) => s.t < s.dur + 0.6);
    if (this.phase_ < 3 || this.stagger > 0) return; this.stoneCd -= dt; if (this.stoneCd > 0) return; this.stoneCd = 7.5 + Math.random() * 3; this.quarry(sim, false);
  }
  /** Shakes the roof loose: around someone, in a line across their way, or in a ring that closes on them. */
  private quarry(sim: Sim, called: boolean): void {
    const T = sim.actor, kind = Math.floor(Math.random() * 3), n = called ? 6 : 5, put = (x: number, z: number, i: number): void => { if (Math.hypot(x - ARENA.c[0], z - ARENA.c[2]) < ARENA.r - 1) this.stones.push({ x, y: ARENA.c[1], z, t: -i * 0.22, dur: 1.35, r: 1.25 }); };
    const a0 = Math.random() * 6.28, run = Math.hypot(T.vel.x, T.vel.z) > 1 ? Math.atan2(T.vel.x, T.vel.z) : a0;
    for (let i = 0; i < n; i++) {
      if (kind === 0) { const a = Math.random() * 6.28, r = i ? 1.5 + Math.random() * 5 : 0; put(T.p.x + Math.cos(a) * r, T.p.z + Math.sin(a) * r, i); }
      else if (kind === 1) { const d = i * 2.3; put(T.p.x + Math.sin(run) * d, T.p.z + Math.cos(run) * d, i); }
      else { const a = a0 + (i / n) * 6.283, r = i === n - 1 ? 0 : 3.4; put(T.p.x + Math.cos(a) * r, T.p.z + Math.sin(a) * r, i === n - 1 ? n + 1 : i * 0.5); }
    }
    sim.sfx('rock_warn', T.p, 0.8);
  }
  take(sim: Sim, dmg: number, poise: number, ab: number, src: Actor | null, from: Vec3): { dmg: number; crit: boolean; blocked: boolean } {
    if (this.asleep || this.invuln > 0) return { dmg: 0, crit: false, blocked: true };
    const comp = src === sim.comp;
    if (this.exposed > 0) return { dmg: dmg * 2.1, crit: true, blocked: false };
    if (src && 'prowl' in src && (src as Companion).prowl?.ride?.foe === this) { this.poise += this.phase_ === 1 ? poise : 0; return { dmg: dmg * (this.phase_ === 1 ? 1.25 : 0.5), crit: true, blocked: false }; } // between the stones, where neither slab nor armour reaches
    if (this.caught) { const mine = src === this.caught.by; this.poise += this.phase_ === 1 ? poise * 0.5 : 0; return { dmg: dmg * (this.phase_ === 1 ? (mine ? 1 : 1.5) : mine ? 0.35 : 0.45), crit: !mine, blocked: false }; } // one arm pinned, it is open on that side: blows find the joints
    // hammered on for long enough it puts the slab between itself and them
    this.beaten += dmg; if (this.shield > 0 && Math.abs(angDiff(yawTo(this.p, from), this.yaw)) < 1.1) {
      if (ab >= 0.3) { this.shield = 0; this.guarding = false; sim.sfx('guard_break', this.p, 1); sim.fx('block', this.chest(), 2); this.stagger = 1.3; this.begin('hit', 1.3); return { dmg: dmg * 0.8, crit: false, blocked: false }; }
      this.rung += src === sim.actor ? 1 : 0.4; sim.sfx('orc_block', this.p, 0.7); this.extra.jolt = 1; sim.guarded(this); return { dmg: dmg * 0.18, crit: false, blocked: true };
    }
    if (this.phase_ === 1 && this.guardCd <= 0 && this.beaten > 62 && !this.action && this.stagger <= 0) { this.beaten = 0; this.guardCd = 13 + Math.random() * 6; this.shield = 1.5 + Math.random() * 0.8; this.rung = 0; sim.sfx('warden_groan', this.p, 0.6); }
    if (this.phase_ === 1) { const back = this.heed > 0 && src !== this.target; this.poise += poise * (back ? 1.7 : 1); if (this.poise > 260) { this.poise = 0; this.stagger = 2.2; this.begin('stagger', 2.2); } return { dmg: dmg * (this.stagger > 0 ? 1.5 : back ? 1.3 : 1), crit: this.stagger > 0 || back, blocked: false }; }
    if (sim.time - this.lastHint > 9 && !comp) { this.lastHint = sim.time; sim.wardenSealedHint(); }
    return { dmg: dmg * (this.phase_ === 3 ? 0.22 : 0.12), crit: false, blocked: true };
  }
  die(sim: Sim): void { this.extra.wound = 1; this.mode = 'dead'; this.hp = 0; this.stagger = 0; this.ringR = -1; this.extra.ring = -1; this.extra.beam = 0; this.beamLen = 0; this.stones = []; this.begin('death', 4.5); sim.sfx('warden_death', this.p, 1); sim.fx('growth_break', { x: this.p.x, y: this.p.y + 3.2, z: this.p.z }, 1.6); }
}
export const _unused = [dist, LIFT];
