import type { CompanionDef } from '../data/companions.ts';
import type { AttackDef } from '../data/heroes.ts';
import { CLIMBS, type ClimbDef } from '../world/entities.ts';
import { Actor, type Intent } from './actor.ts';
import { edge } from './haul.ts';
import { leapDown, plank, rim, type Leap, arc } from './leap.ts';
import { angDiff, clamp, damp, distXZ, lerp, yawTo } from './math.ts';
import type { Vec3 } from './math.ts';
import { Repertoire } from './moves.ts';
import { Fury } from './fury.ts';
import { Jaws } from './jaws.ts';
import { Flurry } from './flurry.ts';
import type { Hero } from './hero.ts';
import { SHOULDER } from './wits.ts';
import type { Pickup } from '../world/entities.ts';
import { Prowl } from './prowl.ts';
import type { Physics } from './physics.ts';
import type { Sim } from './sim.ts';

/** The animal partner. Four species share this body; flight and climbing are extra modes. */
export class Companion extends Actor {
  readonly foe = false;
  readonly def: CompanionDef;
  stamina = 100; maxStamina = 100; private wait = 0;
  distractCd = 0; downT = 0; carrying = '';
  /** What she is bringing somebody, and whose shoulder she sits on. */ loot: Pickup | null = null; perched: Hero | null = null;
  sensing = false; senseAmt = 0;
  climb: ClimbDef | null = null; private climbCd = 0;
  private jumpBuf = 0; private stepD = 0; private coyote = 0; /** Seconds until it may settle on the floor again. */ landT = 0; private flapT = 0;
  idleT = 0; private readonly did = new Repertoire();
  /** What it can do besides biting and scratching: the way it takes hold of somebody. */ readonly prowl: Prowl | null; /** Seconds until it can slip out from under a blow again. */ private slipCd = 0;
  /** Rate of the turn it is in, rad/s: it builds up and dies away. */ private turnV = 0; /** Seconds for which it goes where it is pointed, wall or no wall. */ private bold = 0;
  /** On its way down from an edge: first it gathers itself (`coil` seconds), then it flies. */ private drop: { l: Leap; coil: number; full: number; t: number } | null = null; private dropCd = 0; private perchCd = 0; private aside = 0; private asideT = 0;
  constructor(def: CompanionDef, phys: Physics) { super(def.id, phys, def.radius, def.height, 0.4); this.def = def; this.hp = this.maxHp = def.hp; this.lip = 0.95; this.prowl = def.flies ? new Flurry(this) : def.fury ? new Fury(this) : !def.stalk ? null : def.climbs ? new Prowl(this, def.stalk.reach) : new Jaws(this); }
  get busy(): boolean { return (!!this.action && !this.action.soft) || !!this.errand || !!this.prowl?.ride; }
  get flying(): boolean { return this.mode === 'fly'; }

  update(sim: Sim, it: Intent, dt: number): void {
    const d = this.def;
    this.iframes = Math.max(0, this.iframes - dt); this.distractCd -= dt; this.jumpBuf -= dt; this.wait -= dt; this.climbCd -= dt; this.landT -= dt; this.dropCd -= dt; this.perchCd -= dt; this.bold -= dt; this.extra.coil = damp(this.extra.coil ?? 0, 0, 16, dt);
    this.coyote = this.body.grounded && this.slideT === 0 ? 0.12 : this.coyote - dt;
    if (this.wait <= 0) this.stamina = Math.min(this.maxStamina, this.stamina + 24 * dt);
    const h = d.hardy; this.slipCd -= dt; if (h && this.alive && this.hurt > 4 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + h.mend * dt); // licks his wounds as he goes
    this.sensing = it.guard && this.alive; this.senseAmt = damp(this.senseAmt, this.sensing ? 1 : 0, 7, dt);
    this.sneak = it.crouch; this.stalking = false; this.extra.stalk = damp(this.extra.stalk ?? 0, 0, 5, dt);
    if (this.mode === 'downed') {
      this.errand = null;
      this.downT -= dt * (sim.has('den_token') ? 2 : 1); this.walkMove(0, 0, 30, dt); this.mode = 'downed';
      if (this.downT <= 0) this.rise(sim, h?.up ?? 0.5);
      return;
    }
    if (this.perched) { // goes where the shoulder goes
      const h = this.perched, s = Math.sin(h.yaw), c = Math.cos(h.yaw); if (sim.actor === this || sim.order === 'stay' || !h.alive || h.stagger > 0 || this.stagger > 0 || sim.partner !== this) { this.perched = null; this.takeOff(sim); }
      else { this.body.teleport(h.p.x + c * SHOULDER.left - s * SHOULDER.back, h.p.y + SHOULDER.up, h.p.z - s * SHOULDER.left - c * SHOULDER.back); this.mode = 'perch'; this.body.grounded = true; this.airT = 0; this.vel.x = this.vel.y = this.vel.z = 0; this.yaw = h.yaw; this.pitch = this.roll = 0; this.extra.grip = 1; this.extra.seat = 1; if (this.action && (this.action.t += dt) >= this.action.dur) this.action = null; return; }
    } this.extra.seat = 0; if (this.def.flies) this.extra.grip = 0;
    if (this.prowl) { this.prowl.watch(sim, it, dt); if (this.prowl.ride) { this.stagger = 0; this.errand = null; this.prowl.hold(sim, it, dt); return; } }
    if (this.stagger > 0) { this.stagger -= dt * (h ? 1.6 : 1); this.errand = null; if (this.mode === 'fly') this.fly(sim, it, dt, true); else this.walkMove(0, 0, 24, dt); return; }
    if (this.errand || this.action?.job) { this.toil(sim, dt); return; }
    if (it.jump) this.jumpBuf = 0.15;
    const wish = Math.hypot(it.mx, it.mz), a = this.action;
    const free = !a || a.soft || (a.atk && a.t > a.atk.windup + a.atk.active + a.atk.recover * 0.4);
    if (free && this.mode !== 'climb') {
      if (it.dodge && !d.flies && this.body.grounded && this.stamina > 6) this.dodge(sim, it, wish);
      else if (it.ability && this.distractCd <= 0) this.distract(sim);
      else if (it.light || it.heavy) this.strike(sim, it, it.heavy);
    }
    if (this.over && this.mode !== 'climb') { this.over = null; this.extra.over = 0; }
    if (this.mode === 'climb') { if (this.over) this.climbOver(sim, dt); else if (this.climb) this.climbMove(sim, it, dt); else this.mode = 'air'; this.clock(sim, dt); return; }
    if (this.mode === 'fly') { this.fly(sim, it, dt, false); this.clock(sim, dt); return; }

    const low = (k: number): boolean => sim.phys.cast(this.p.x + (wish > 0 ? (it.mx / wish) * k : 0), this.p.y + this.height * 0.5, this.p.z + (wish > 0 ? (it.mz / wish) * k : 0), 0, 1, 0, 1.05) >= 0;
    // head down before the shoulders reach what hangs low, not once they are under it
    this.crouch = (d.id === 'onyx' && (it.crouch || (it.guard && wish > 0))) || it.crouch || low(0) || (wish > 0.05 && low(this.radius + 0.15));
    this.stalking = !!d.stalk && this.body.grounded && !this.busy && (it.crouch || (it.guard && wish > 0)); if (this.stalking) this.extra.stalk = damp(this.extra.stalk ?? 0, 1, 9, dt);
    const sprint = it.sprint && wish > 0.4 && !this.sensing && !it.crouch && this.stamina > 1;
    if (sprint) { this.stamina -= dt * 6; this.wait = 0.4; }
    let speed = (this.stalking ? d.stalk!.pace * (it.walk ? 0.6 : 1) : it.walk || this.sensing || it.crouch ? d.walk * 1.35 : sprint ? d.sprint : d.run) * Math.min(1, wish), accel = d.accel, wx = 0, wz = 0;
    if (it.pace !== null && !it.crouch && !this.sensing) speed = Math.min(it.pace, sprint ? d.sprint : d.run * 1.05);
    if (wish > 0.05) { wx = (it.mx / wish) * speed; wz = (it.mz / wish) * speed; }
    const cur = this.action;
    if (cur && !cur.soft) {
      if (cur.name === 'dodge' || cur.name === 'hop') { const s = (cur.name === 'hop' ? (cur.t < 0.05 ? 0 : 9.4) : 8.4) * (1 - Math.max(0, cur.t / cur.dur - 0.6)); wx = cur.dirX * s; wz = cur.dirZ * s; accel = 90; }
      else if (cur.fly) { // through the air at somebody who has not seen it
        const l = cur.fly, t0 = cur.atk!.windup * 0.8; if (cur.t >= t0 && cur.t < t0 + l.t) { if (cur.t - dt < t0) { this.body.setSnap(false); this.body.grounded = false; this.airT = 0.1; this.vel.y = l.vy; sim.sfx('pounce', this.p, 0.35); } wx = l.vx; wz = l.vz; } accel = this.body.grounded ? 40 : 1200; }
      else if (cur.atk) { const k = cur.atk, into = cur.t - k.windup, s = into > -k.windup * 0.3 && into < (k.anim === 'shake' ? 0.1 : k.active) ? k.lunge ?? 0 : 0; const tg = sim.foeById(cur.aimY), n = tg ? Math.hypot(tg.p.x - this.p.x, tg.p.z - this.p.z) - tg.radius - this.radius : 9; const v = n > 0.4 ? s : k.anim === 'barrel' ? s * 0.3 : 0; wx = cur.dirX * v; wz = cur.dirZ * v; /* a rolling badger keeps shoving */ accel = 80; }
      else speed = 0, wx = wz = 0;
    } else if (cur?.name === 'plunge') { const u = cur.t / cur.dur, most = lerp(2.3, d.sprint, clamp((u - 0.42) * 2, 0, 1)), l = Math.hypot(wx, wz); if (l > most) { wx *= most / l; wz *= most / l; } if (u > 0.58 && wish > 0.2) this.action = null; } // the forepaws have the weight: no running on before the hind legs are down
    else if (cur?.soft && wish > 0.2) this.action = null;
    if (this.drop && this.dropping(sim, dt)) { this.clock(sim, dt); return; }
    // ---- jump, leap, take-off, climb
    if (this.jumpBuf > 0 && !this.busy) {
      if (d.flies) { this.takeOff(sim); return; }
      if (this.coyote > 0) {
        this.jumpBuf = 0; this.coyote = 0; this.body.grounded = false; this.airT = 0.06;
        const leap = sprint && this.speed > d.run * 0.9;
        this.vel.y = leap ? Math.min(d.jump, 6.9) : d.jump;
        if (leap) { const l = this.speed || 1; this.vel.x = (this.vel.x / l) * d.leapSpeed; this.vel.z = (this.vel.z / l) * d.leapSpeed; sim.sfx('leap', this.p, 0.7); } else sim.sfx('jump_paw', this.p, 0.5);
      }
    }
    if (d.climbs && this.climbCd <= 0 && wish > 0.3 && !this.busy) for (const c of CLIMBS) {
      const dx = this.p.x - c.p[0], dz = this.p.z - c.p[2], off = dx * c.n[0] + dz * c.n[1], lat = Math.abs(dx * c.n[1] - dz * c.n[0]);
      if (off > -0.4 && off < c.out + 0.7 && lat < c.hw && this.p.y > c.p[1] - 0.8 && this.p.y < c.top - 0.3 && (it.mx * c.n[0] + it.mz * c.n[1]) / wish < -0.45) { this.mode = 'climb'; this.climb = c; this.extra.ly = c.logs[0]; this.extra.lh = c.logs[1]; this.extra.lt = c.top; this.extra.over = 0; this.vel.x = this.vel.y = this.vel.z = 0; sim.sfx('climb', this.p, 0.7); sim.hintDone('climb'); return; }
    }
    if (!this.body.grounded && this.airT > 0.08 && wish > 0.3 && !this.busy && this.climbCd <= 0 && this.claw(sim, it.mx / wish, it.mz / wish)) return;
    if (!this.body.grounded && !cur?.atk) { const s = this.speed; if (s > speed && wish > 0.1) { wx = this.vel.x * 0.995 + (it.mx / wish) * 0.3; wz = this.vel.z * 0.995 + (it.mz / wish) * 0.3; const l = Math.hypot(wx, wz); if (l > s) { wx *= s / l; wz *= s / l; } } }
    if (this.body.grounded && !d.flies && !this.busy) {
      if (this.edgeAhead(sim, it, wish)) { this.clock(sim, dt); return; }
      [wx, wz] = this.stride(sim, wx, wz, dt); accel = 400; if (this.asideT > 0) { this.asideT -= dt; if (wish > 0.05) { const a = Math.atan2(it.mx, it.mz) + this.aside, v = Math.min(3, Math.max(1, speed)); wx = Math.sin(a) * v; wz = Math.cos(a) * v; } }
    } else this.turnV = this.yawRate;
    const wasAir = this.airT, vy = this.vel.y, bx = this.p.x, bz = this.p.z; speed = Math.hypot(wx, wz);
    this.walkMove(wx, wz, accel, dt);
    // leaning on a lip of rock that the ground goes on above: up it goes, without having to be told to leap
    this.balk = wish > 0.3 && !d.flies && !this.busy && this.airT < 0.25 && Math.abs(angDiff(Math.atan2(it.mx, it.mz), this.yaw)) < 0.7 && ((this.p.x - bx) * it.mx + (this.p.z - bz) * it.mz) / wish < Math.max(speed, 0.8) * dt * 0.25 ? this.balk + dt : Math.min(0, this.balk + dt);
    if (this.balk > 0.16) { this.balk = -0.4; this.bold = 0.8; this.aside = this.round(it.mx / wish, it.mz / wish); if (this.aside) { this.asideT = 0.16; this.balk = 0; } if (this.climbCd <= 0 && this.claw(sim, it.mx / wish, it.mz / wish, 0.62)) return; }
    // off a rounded lip without a leap: it comes down where it can stand, not wherever it happens to roll
    if (!this.body.grounded && !d.flies && !this.drop && !this.busy && this.coyote > 0 && this.airT > 0.03 && this.vel.y <= 0 && this.slideT === 0 && !Number.isFinite(sim.phys.ground(this.p.x, this.p.y, this.p.z, 0.2, 1))) {
      const v = Math.hypot(this.vel.x, this.vel.z), ux = v > 0.4 ? this.vel.x / v : Math.sin(this.yaw), uz = v > 0.4 ? this.vel.z / v : Math.cos(this.yaw), l = leapDown(sim.phys, sim.nav, this.p, ux, uz, this.radius, this.height, 3.2, 0.8, undefined, 0, v); if (l) { this.vel.y = 0; this.aloft(l); }
    }
    if (this.body.grounded && wasAir > 0.25) { sim.sfx('land_paw', this.p, clamp(-vy / 9, 0.3, 1)); if (!this.action) this.begin('land', 0.26, { soft: true }); }
    const still = this.speed < 0.2 && this.body.grounded; this.idleT = still ? this.idleT + dt : 0;
    this.mode = this.body.grounded || this.airT < 0.12 ? (d.flies && this.idleT > 0.4 ? 'perch' : 'ground') : 'air';
    if (d.flies && this.airT > 0.35) this.takeOff(sim);
    if (cur && !cur.soft && (cur.atk || cur.name === 'dodge')) this.face(Math.atan2(cur.dirX, cur.dirZ), 22, dt); // round in a few frames, not in none
    else if (!this.busy) { if (it.face !== null && wish < 0.1) this.face(it.face, 9, dt); else if (wish > 0.08 && (d.flies || !this.body.grounded)) this.face(Math.atan2(it.mx, it.mz), this.body.grounded ? 11 : 3.5, dt); }
    this.pitch = damp(this.pitch, 0, 10, dt); this.roll = damp(this.roll, 0, 10, dt);
    this.clock(sim, dt);
    if (this.body.grounded) { this.stepD += this.speed * dt; const s = d.id === 'rune' ? 0.5 : sprint ? 1.9 : 0.95; if (this.stepD > s) { this.stepD = 0; sim.step_(this, (this.crouch ? 0.2 : 0.5) * d.noise * 1.4); sim.noise(this.p, (this.crouch ? 0.6 : sprint ? 7 : 4) * d.noise, this); } }
  }

  /**
   * Four legs go where the body points: it turns into the new way, gives up speed for a sharp turn, and pushes off again, instead
   * of sliding round. Takes the wished velocity, turns the body, and returns the one it really gets.
   */
  private stride(sim: Sim, wx: number, wz: number, dt: number): [number, number] {
    const d = this.def, want = Math.hypot(wx, wz), sp = this.speed;
    if (want < 0.05) { this.turnV = damp(this.turnV, 0, 16, dt); this.yaw += this.turnV * dt; const l = Math.max(0, sp - (d.brake ?? 26) * dt) / (sp || 1); return [this.vel.x * l, this.vel.z * l]; }
    let to = Math.atan2(wx, wz), room = 9; if (this.bold <= 0) [to, room] = this.nose(sim, to);
    const off = angDiff(to, this.yaw), most = lerp(d.turn?.[0] ?? 11, d.turn?.[1] ?? 4.8, clamp((sp - 1.5) / (d.sprint - 1.5), 0, 1));
    this.turnV += clamp(clamp(off * 13, -most, most) - this.turnV, -110 * dt, 110 * dt); this.yaw += Math.abs(this.turnV * dt) > Math.abs(off) && this.turnV * off > 0 ? off : this.turnV * dt;
    const left = angDiff(to, this.yaw), sharp = clamp((Math.abs(left) - 0.45) / 1.5, 0, 1), dir = this.yaw + clamp(left, -0.5, 0.5), ux = Math.sin(dir), uz = Math.cos(dir);
    const go = Math.min(want * (1 - 0.86 * sharp), Math.max(0, room * 7)), now = Math.max(0, this.vel.x * ux + this.vel.z * uz), up = now < d.run ? d.accel * 0.8 : d.accel * 0.45, v = now + clamp(go - now, -34 * dt, up * dt);
    if (room < 0) { const b = Math.max(-1.6, room * 9); return [ux * v + Math.sin(this.yaw) * b, uz * v + Math.cos(this.yaw) * b]; }
    return [ux * v, uz * v];
  }
  /** Caught on a corner: which way round it, as a turn from where it wants to go, or 0 when no way leads on. Feels for it: a step aside or back, then two on. */
  private round(dx: number, dz: number): number {
    const b = this.body, p = this.p, x = p.x, y = p.y, z = p.z, g = b.grounded; let best = 0, bs = 0.07;
    for (const a of [0.5, -0.5, 1, -1, 1.6, -1.6, 2.1, -2.1]) {
      const s = Math.sin(a), c = Math.cos(a), ux = dx * c + dz * s, uz = dz * c - dx * s; for (let i = 0; i < 5; i++) b.move(i < 3 ? ux * 0.08 : dx * 0.1, -0.03, i < 3 ? uz * 0.08 : dz * 0.1);
      const gain = (p.x - x) * dx + (p.z - z) * dz - Math.max(0, -c) * 0.02; if (gain > bs) { bs = gain; best = a; } b.teleport(x, y, z);
    }
    b.grounded = g; return best;
  }
  /** Keeps the head out of the rock. It reaches well beyond the body that is held by the floor: along a wall it turns with it, and before one it stops. */
  private nose(sim: Sim, to: number): [number, number] {
    const p = this.p, ph = sim.phys, L = this.def.nose, y = p.y + this.height * 0.8, s = Math.sin(this.yaw), c = Math.cos(this.yaw), o = { x: p.x, y, z: p.z }, e = ph.ground(p.x + s * L, p.y, p.z + c * L, 0.6, 0.9), up = Number.isFinite(e) ? clamp((e - p.y) / L, -1, 0.8) : 0, m = ph.wall(o, s, up, c, 0.12, L); if (m >= L) return [to, 9];
    const f = m + 0.2, g = ph.ground(p.x + s * f, p.y, p.z + c * f, 0.7, 0.2); if (g - p.y > 0.08) return [to, 9]; // something to step up on
    const n = [0.3, -0.3].map((a) => ph.wall(o, Math.sin(this.yaw + a), up, Math.cos(this.yaw + a), 0.12, L + 0.35)), side = n[0] >= n[1] ? 1 : -1, off = angDiff(to, this.yaw);
    // the way along the wall, on whichever side it is open; straight at it there is none
    if (Math.max(n[0], n[1]) > m + 0.04 && off * side > -0.9) return [this.yaw + side * clamp(0.35 + (L - m) * 1.5, 0.35, 1.2), Math.max(0.12, m - this.radius)];
    return Math.abs(off) < 0.9 ? [to, m - L + 0.06] : [to, Math.max(0.1, m - L + 0.3)];
  }
  /** Comes to an edge: leaps down where there is somewhere to come down, unless it is keeping low, when it stops at the rim. */
  private edgeAhead(sim: Sim, it: Intent, wish: number): boolean {
    const p = this.p, ph = sim.phys, d = this.def, s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    if (this.speed < 0.6 && this.perchCd <= 0 && this.dropCd <= 0) { // on top of a fence, or of whatever else nobody could stand on for long
      this.perchCd = 0.25; const a = plank(ph, p, this.radius), n = a === null ? null : sim.nav.nearest('small', p, 0.45);
      if (a !== null && !(n && Math.abs(n.y - p.y) < 0.35)) { const y = wish > 0.1 ? Math.atan2(it.mx, it.mz) : this.yaw, side = Math.abs(angDiff(a, y)) < Math.PI / 2 ? a : a + Math.PI; const l = leapDown(ph, sim.nav, p, Math.sin(side), Math.cos(side), this.radius, this.height, 3.4, 0.5, [0, 0.5, -0.5, 1, -1, Math.PI, 2.6, -2.6, 1.6, -1.6]); if (l) { this.leapOff(l, 0.12); return true; } }
    }
    if (wish < 0.3 || this.dropCd > 0) return false; const mx = it.mx / wish, mz = it.mz / wish; if (mx * s + mz * c < 0.55) return false;
    const ahead = this.radius + 0.1 + this.speed * 0.05, slow = it.crouch || it.walk; if (!rim(ph, p, mx, mz, ahead, slow ? 0.42 : 0.6) || Number.isFinite(ph.ground(p.x + mx * (ahead + 0.7), p.y, p.z + mz * (ahead + 0.7), 0.35, 1.05))) return false;
    if (slow) { // looks over the edge
      this.vel.x = this.vel.z = 0; this.walkMove(0, 0, 60, 1 / 60); this.face(Math.atan2(mx, mz), 6, 1 / 60); this.mode = 'ground'; this.idleT = 0; if (sim.actor === this) sim.hint('brink'); return true;
    }
    this.dropCd = 0.12; const far = clamp(1.8 + this.speed * 0.5, 2.4, d.leapSpeed * 0.45), l = leapDown(ph, sim.nav, p, mx, mz, this.radius, this.height, far, 0.8, undefined, 0.16, this.speed); if (!l) return false;
    this.leapOff(l, this.speed > 3.6 ? 0.08 : this.def.climbs ? 0.24 : 0.17); sim.hintDone('brink'); return true;
  }
  /** In the air already. */ aloft(l: Leap): void { this.drop = { l, coil: 0, full: 0, t: 0 }; this.action = null; this.dropCd = 0.5; }
  private leapOff(l: Leap, coil: number): void { this.drop = { l, coil, full: coil, t: 0 }; this.action = null; this.dropCd = 0.5; }
  /** Gathers itself, flies, comes down on its forepaws. */
  private dropping(sim: Sim, dt: number): boolean {
    const q = this.drop!, l = q.l, yaw = Math.atan2(l.vx, l.vz), e = this.extra; if (this.stagger > 0 || (this.action && !this.action.soft)) { this.drop = null; return false; }
    if (q.coil > 0) { // weight back on the haunches, eyes on the place
      q.coil -= dt; e.coil = damp(e.coil ?? 0, 1, 26, dt); this.face(yaw, 13, dt); const k = Math.exp(-14 * dt); this.vel.x *= k; this.vel.z *= k; if (!rim(sim.phys, this.p, Math.sin(yaw), Math.cos(yaw), 0.1, 0.5)) this.walkMove(this.vel.x, this.vel.z, 60, dt); this.mode = 'ground';
      if (q.coil <= 0) { const n = arc(this.p, l.to, 0.16), v = this.vel; v.x = n.vx; v.y = n.vy; v.z = n.vz; q.l = n; this.body.setSnap(false); this.body.grounded = false; this.airT = 0.06; sim.sfx('leap', this.p, 0.45); }
      return true;
    }
    q.t += dt; const vy = this.vel.y; this.body.grounded = false; this.airT = Math.max(this.airT, 0.06); this.walkMove(l.vx, l.vz, 400, dt); this.face(yaw, 9, dt); this.mode = 'air'; e.drop = clamp(q.t / l.t, 0, 1);
    if (this.body.grounded && q.t > 0.08) {
      this.drop = null; e.drop = 0; this.mode = 'ground'; const h = clamp(-vy / 9, 0.3, 1.2), k = 0.55; this.vel.x *= k; this.vel.z *= k; sim.sfx('land_paw', this.p, Math.min(1, h)); sim.fx('step_dust', this.p, 0.4 + 0.5 * h); sim.noise(this.p, 3.5 * this.def.noise, this); this.begin(this.def.climbs ? 'plunge' : 'land', (this.def.climbs ? 0.34 : 0.24) + 0.12 * h, { soft: true });
    } else if (q.t > l.t + 0.7) { this.drop = null; e.drop = 0; }
    return true;
  }

  /** Goes to a mechanism and works it. The raven flies there and settles on it. */
  private toil(sim: Sim, dt: number): void {
    const e = this.errand, a = this.action; this.crouch = false; this.jumpBuf = 0; this.pitch = damp(this.pitch, 0, 8, dt); this.roll = damp(this.roll, 0, 8, dt);
    if (e && !Number.isNaN(e.y)) { // on the wing
      const dx = e.x - this.p.x, dy = e.y - this.p.y, dz = e.z - this.p.z, h = Math.hypot(dx, dz), d = Math.hypot(h, dy); e.t += dt; if (d < 0.1 || e.t > 1.5) { this.errand = null; e.go(d < 0.6); return; }
      const v = Math.min(d / dt, clamp(d / 0.2, 0.9, clamp(e.far / 0.5, 2.4, 7))), arc = Math.min(1, h) * 0.9 * (d > 0.4 ? 1 : 0), k = 1 - Math.exp(-14 * dt); if (this.mode !== 'fly') { this.mode = 'fly'; sim.sfx('wing', this.p, 0.7); } this.body.grounded = false; this.airT = 0;
      this.vel.x += ((dx / d) * v - this.vel.x) * k; this.vel.y += ((dy / d) * v + arc - this.vel.y) * k; this.vel.z += ((dz / d) * v - this.vel.z) * k; this.body.teleport(this.p.x + this.vel.x * dt, this.p.y + this.vel.y * dt, this.p.z + this.vel.z * dt); this.face(h > 0.5 ? Math.atan2(dx, dz) : e.yaw, 11, dt); return;
    }
    if (e) { this.approach(dt, this.def.run); return; }
    const sits = this.def.flies; this.mode = sits ? 'perch' : 'ground'; if (!this.labour(dt)) return;
    if (sits && !(this.p.y - sim.phys.ground(this.p.x, this.p.y, this.p.z, 0.1, 0.6) < 0.3)) { this.takeOff(sim); } a!.done?.();
  }

  // ---- raven flight ------------------------------------------------------------------------------------------
  takeOff(sim: Sim): void {
    this.mode = 'fly'; this.jumpBuf = 0; this.body.setSnap(false); this.body.grounded = false; this.vel.y = 3.4; this.airT = 0; this.landT = 0.45; this.idleT = 0;
    this.begin('takeoff', 0.35, { soft: true }); sim.sfx('wing', this.p, 0.8);
  }
  private fly(sim: Sim, it: Intent, dt: number, limp: boolean): void {
    const wish = limp ? 0 : Math.min(1, Math.hypot(it.mx, it.mz)), cur = this.action;
    let sp = (it.sprint ? 12.5 : it.walk || it.guard ? 4 : 8) * wish, climb = 0;
    // look direction steers pitch while moving; explicit rise and descend always work
    const fwd = wish > 0.1 ? Math.max(0, Math.cos(angDiff(Math.atan2(it.mx, it.mz), it.aimYaw))) : 0;
    climb = Math.sin(clamp(it.aimPitch, -1.1, 1.1)) * sp * 0.75 * fwd;
    if (it.jumpHeld) climb += 5.2; if (it.dodgeHeld || it.crouch) climb -= 5.6;
    let wx = 0, wz = 0;
    if (wish > 0.05) { const l = Math.hypot(it.mx, it.mz); wx = (it.mx / l) * sp; wz = (it.mz / l) * sp; }
    if (cur?.atk) { const k = cur.atk, on = cur.t > k.windup * 0.6 && cur.t < k.windup + k.active, tg = sim.foeById(cur.aimY); if (on) { wx = cur.dirX * (k.lunge ?? 0); wz = cur.dirZ * (k.lunge ?? 0); climb = tg ? clamp((tg.p.y + tg.height * 0.7 - this.p.y) * 5, -11, 6) : -3; } }
    if (limp) climb = -3;
    if (wish < 0.05 && !it.jumpHeld && !it.dodgeHeld) climb += Math.sin((this.flapT += dt * 6)) * 0.25;
    const r = 1 - Math.exp(-(cur?.atk ? 14 : 3.6) * dt), ry = 1 - Math.exp(-5 * dt);
    this.vel.x += (wx - this.vel.x) * r; this.vel.z += (wz - this.vel.z) * r; this.vel.y += (climb - this.vel.y) * ry;
    if (this.p.y > sim.ceilingFor(this.p) && this.vel.y > 0) this.vel.y = 0;
    this.body.setSnap(false);
    this.body.move((this.vel.x + this.push.x) * dt, this.vel.y * dt, (this.vel.z + this.push.z) * dt);
    const k = Math.exp(-7 * dt); this.push.x *= k; this.push.z *= k;
    if (this.body.wallX || this.body.wallZ) { const n = this.vel.x * this.body.wallX + this.vel.z * this.body.wallZ; if (n < 0) { this.vel.x -= n * this.body.wallX; this.vel.z -= n * this.body.wallZ; } }
    if (this.body.headHit && this.vel.y > 0) this.vel.y = 0;
    const was = this.yaw;
    if (this.speed > 0.6) this.face(Math.atan2(this.vel.x, this.vel.z), 4.6, dt); else if (it.face !== null) this.face(it.face, 4, dt);
    const turn = angDiff(this.yaw, was) / dt;
    this.roll = damp(this.roll, clamp(-turn * 0.32, -0.95, 0.95), 6, dt);
    this.pitch = damp(this.pitch, clamp(Math.atan2(this.vel.y, Math.max(this.speed, 2.5)), -1, 0.8), 6, dt);
    if (this.body.grounded && this.landT <= 0 && !it.jumpHeld && this.vel.y <= 0.5) {
      this.mode = 'ground'; this.vel.x *= 0.3; this.vel.z *= 0.3; this.vel.y = 0; this.airT = 0; this.body.setSnap(true); if (!cur?.atk) this.begin('land', 0.4, { soft: true }); sim.sfx('perch', this.p, 0.6);
    }
  }
  // ---- panther climbing --------------------------------------------------------------------------------------
  private climbMove(sim: Sim, it: Intent, dt: number): void {
    const c = this.climb!, up = -(it.mx * c.n[0] + it.mz * c.n[1]), side = it.mx * c.n[1] - it.mz * c.n[0];
    this.yaw = Math.atan2(-c.n[0], -c.n[1]);
    this.vel.y += (up * (it.sprint ? 3.9 : 2.7) - this.vel.y) * Math.min(1, dt * 11); const vy = this.vel.y, vs = side * 1.8;
    const dx = this.p.x - c.p[0], dz = this.p.z - c.p[2], lat = dx * c.n[1] - dz * c.n[0], off = dx * c.n[0] + dz * c.n[1], hold = c.out + this.radius + 0.06;
    const lx = clamp(lat + vs * dt, -c.hw, c.hw) - lat;
    this.vel.x = c.n[1] * vs; this.vel.z = -c.n[0] * vs;
    this.body.teleport(this.p.x + c.n[1] * lx + c.n[0] * (hold - off) * Math.min(1, dt * 12), this.p.y + vy * dt, this.p.z - c.n[0] * lx + c.n[1] * (hold - off) * Math.min(1, dt * 12));
    if (Math.abs(vy) > 0.5) { this.stepD += Math.abs(vy) * dt; if (this.stepD > 0.55) { this.stepD = 0; sim.sfx('claw_climb', this.p, 0.5); } }
    if (this.p.y >= c.top - this.lip && up > 0) { // head and forepaws are over the edge
      const X = c.p[0] + c.n[1] * lat - c.n[0] * 0.75, Z = c.p[2] - c.n[0] * lat - c.n[1] * 0.75, n = sim.nav.nearest('small', { x: X, y: c.top, z: Z }, 1.1), ok = n && Math.abs(n.y - c.top) < 0.9; this.climb = null;
      this.scramble(sim, ok ? n : { x: X, y: c.top, z: Z }, c.p[0] + c.n[1] * lat, c.top, c.p[2] - c.n[0] * lat, 0.52, 1);
    } else if (this.jumpBuf > 0 || it.dodge) { this.mode = 'air'; this.climb = null; this.climbCd = 0.6; this.jumpBuf = 0; this.vel.x = c.n[0] * 4; this.vel.z = c.n[1] * 4; this.vel.y = 3.4; this.airT = 0.2; this.yaw = Math.atan2(c.n[0], c.n[1]); }
    else if (this.p.y <= c.p[1] + 0.02 && up < 0) { this.mode = 'ground'; this.climb = null; this.climbCd = 0.5; }
  }
  /** How far below the edge the feet still are when an animal hanging upright has its forepaws on top. */
  private readonly lip: number;
  /** For how long it has been walking without getting anywhere. */
  private balk = 0;
  /** On the way over an edge: from where, to where. The pose follows `extra.over`, 0..1. */
  private over: { x: number; y: number; z: number; to: Vec3; /** The highest ground on the way. */ peak: number; t: number; dur: number } | null = null;
  private scramble(sim: Sim, to: Vec3, x: number, y: number, z: number, dur: number, steep: number): void {
    const p = this.p, e = this.extra; let peak = to.y; for (let i = 3; i <= 10; i++) { const g = sim.phys.ground(p.x + ((to.x - p.x) * i) / 10, y, p.z + ((to.z - p.z) * i) / 10, 0.6, 0.6); if (g > peak) peak = g; }
    this.over = { x: p.x, y: p.y, z: p.z, to: { x: to.x, y: to.y + 0.03, z: to.z }, peak: peak + 0.03, t: 0, dur }; e.lx = x; e.ly = y; e.lz = z; e.steep = steep; e.over = 0.001; this.mode = 'climb'; this.action = null; this.yaw = Math.atan2(to.x - p.x, to.z - p.z); sim.sfx('climb', p, 0.35 + 0.35 * steep);
  }
  private climbOver(sim: Sim, dt: number): void {
    const o = this.over!, p = this.p, sm = (k: number): number => { const c = clamp(k, 0, 1); return c * c * (3 - 2 * c); }; o.t = Math.min(1, o.t + dt / o.dur); const u = sm(o.t / 0.6), s = sm((o.t - 0.26) / 0.74), x = o.x + (o.to.x - o.x) * s, y = o.y + (o.peak - o.y) * u + (o.to.y - o.peak) * sm((o.t - 0.7) / 0.3), z = o.z + (o.to.z - o.z) * s;
    this.vel.x = (x - p.x) / dt; this.vel.y = (y - p.y) / dt; this.vel.z = (z - p.z) / dt; this.body.teleport(x, y, z); this.airT = 0; this.extra.over = o.t; if (o.t < 1 && this.stagger <= 0) return;
    this.over = null; this.extra.over = 0; this.mode = 'ground'; this.climbCd = 0.4; this.body.grounded = true; this.body.setSnap(true); this.vel.y = 0; this.vel.x = Math.sin(this.yaw) * 2.4; this.vel.z = Math.cos(this.yaw) * 2.4; sim.sfx('land_paw', p, 0.45);
  }
  /** An edge a leap did not quite clear: forepaws onto it, and the rest after them. */
  private claw(sim: Sim, dx: number, dz: number, most = this.def.reach): boolean {
    const p = this.p, ph = sim.phys, r = this.radius, H = this.def.reach; if (ph.cast(p.x, p.y + 0.16, p.z, dx, 0, dz, r + 0.3) < 0 && ph.cast(p.x, p.y + H * 0.6, p.z, dx, 0, dz, r + 0.3) < 0) return false;
    const f = r + 0.42, g = ph.ground(p.x + dx * f, p.y, p.z + dz * f, H + 0.3, 0.2), h = g - p.y; if (!(h > 0.12 && h < Math.min(H, most)) || ph.normal.y < 0.75 || ph.cast(p.x, p.y + 0.3, p.z, 0, 1, 0, h + this.height) >= 0) return false;
    const to = { x: p.x + dx * (f + 0.25), y: g, z: p.z + dz * (f + 0.25) }, n = sim.nav.nearest('small', to, 0.45); if (!n || Math.abs(n.y - g) > 0.35 || !sim.nav.connected('small', n)) return false;
    const far = edge(ph, p, dx, dz, g, f); this.scramble(sim, n, p.x + dx * far, g, p.z + dz * far, 0.3 + 0.2 * (h / H), clamp(h / H, 0.25, 0.8)); return true;
  }
  // ---- actions -----------------------------------------------------------------------------------------------
  private dodge(sim: Sim, it: Intent, wish: number): void {
    // away from what it is looking at it springs backwards without turning its back on it; any other way it throws itself round
    const yaw = wish > 0.1 ? Math.atan2(it.mx, it.mz) : this.yaw + Math.PI, back = Math.abs(angDiff(yaw, this.yaw)) > 2.4; if (back) wish = 0;
    this.stamina -= this.def.hardy ? 12 : 16; this.wait = 0.6; this.iframes = this.def.hardy ? 0.42 : 0.34; this.begin(back ? 'hop' : 'dodge', 0.42, { dirX: Math.sin(yaw), dirZ: Math.cos(yaw) }); sim.sfx('dodge', this.p, 0.5);
  }
  strike(sim: Sim, it: Intent, heavy: boolean): void {
    const o = this.prowl?.opening; if (o && (heavy || (o.kind === 'takedown' && this.stalking)) && this.prowl!.spring(sim, it)) return;
    const k = this.choose(sim, it, heavy);
    if (heavy) { if (this.stamina < 8) return; this.stamina -= k.stamina ?? 20; this.wait = 0.8; }
    const tgt = sim.pickTarget(this, it.aimYaw, it.mx, it.mz, heavy ? 8 : 4);
    const yaw = tgt ? yawTo(this.p, tgt.p) : Math.hypot(it.mx, it.mz) > 0.1 ? Math.atan2(it.mx, it.mz) : this.yaw;
    const stalk = !!this.def.stalk && this.crouch && !sim.foesAware();
    this.attack(k, { dirX: Math.sin(yaw), dirZ: Math.cos(yaw), aimY: tgt?.uid ?? 0, mult: stalk ? 2.4 : 1 });
  }
  /** Takes turns between what it can do, and leans towards what suits the moment: round itself when surrounded, a long leap when far off, a hold on something small. */
  private choose(sim: Sim, it: Intent, heavy: boolean): AttackDef {
    const d = this.def, [a, b] = heavy ? [d.heavy, d.heavy2] : [d.light, d.light2], t = sim.pickTarget(this, it.aimYaw, it.mx, it.mz, heavy ? 8 : 4), gap = t ? distXZ(t.p, this.p) - t.radius - this.radius : 9;
    let n = 0; for (const f of sim.foes) if (f.alive && distXZ(f.p, this.p) - f.radius < 2.6) n++;
    if (this.crouch && !sim.foesAware() && heavy) return a; if (gap > (b.range ?? 2) + (b.lunge ?? 0) * 0.2) return a;
    const w = b.anim === 'whirl' ? (n > 1 ? 2.5 : 0.7) : b.anim === 'gust' ? (n > 1 ? 2 : 0.8) : b.anim === 'shake' ? (t && t.radius < 0.45 ? 1.8 : 0.4) : b.anim === 'barrel' ? (gap > 1.2 ? 1.6 : 0.9) : 0.9;
    return this.did.pick([{ id: a.anim, w: 1 }, { id: b.anim, w }]) === b.anim ? (this.did.note(b.anim), b) : (this.did.note(a.anim), a);
  }
  /** A blow is on its way to him: now and then it finds nothing but the place where he was. */
  slips(sim: Sim, from: Vec3): boolean {
    const h = this.def.hardy; if (!h || this.slipCd > 0 || this.stagger > 0 || !this.body.grounded || this.errand || this.action?.job || this.action?.name === 'brace' || Math.random() > h.slip) return false; this.slipCd = 1; this.iframes = 0.3;
    if (this.action?.atk) return true; const a = yawTo(from, this.p), s = Math.random() < 0.5 ? 1 : -1, way = [a + s * 1.1, a - s * 1.1, a].find((y) => Number.isFinite(sim.phys.ground(this.p.x + Math.sin(y) * 1.6, this.p.y, this.p.z + Math.cos(y) * 1.6, 0.5, 0.7))); if (way !== undefined) { this.begin('dodge', 0.36, { dirX: Math.sin(way), dirZ: Math.cos(way) }); sim.sfx('dodge', this.p, 0.5); } return true;
  }
  distract(sim: Sim): void {
    const k = this.def.distract; this.distractCd = k.cooldown;
    const a = this.begin(k.anim, k.time); sim.sfx(k.sfx, this.p, 1); if (!k.delay) { a.fired = true; sim.distract(this, k.radius, k.stun); }
  }
  private clock(sim: Sim, dt: number): void {
    const a = this.action; if (!a) return;
    a.t += dt; const k = a.atk, call = this.def.distract;
    if (!k && a.name === call.anim && call.delay) { // the call lands when the jaws open; once the note is out, any step ends it
      if (!a.fired && a.t >= call.delay) { a.fired = true; sim.distract(this, call.radius, call.stun); }
      if (a.t > call.delay + 0.75) a.soft = true;
    }
    if (k) {
      if (this.strikes(a)) { sim.sfx(k.sfx, this.p, a.takedown ? 0.4 : 0.7); if (a.name === 'gust') sim.emit({ t: 'fx', id: 'gust', x: this.p.x + a.dirX * 0.6, y: this.p.y + 0.5, z: this.p.z + a.dirZ * 0.6, dx: a.dirX, dy: 0, dz: a.dirZ }); sim.noise(this.p, a.takedown ? 1 : 6, this); if (k.blast) sim.blast(this, { x: this.p.x + a.dirX * 0.5, y: this.p.y + 0.2, z: this.p.z + a.dirZ * 0.5 }, k, a); }
      if (k.range && a.t >= k.windup && a.t < k.windup + k.active) sim.melee(this, k, a);
    }
    if (a.t >= a.dur) { if (this.action === a) this.action = null; a.done?.(); }
  }
  down(sim: Sim): void { this.prowl?.leave(sim, null); this.drop = null; this.mode = 'downed'; this.hp = 0; this.downT = this.def.hardy?.down ?? 14; this.action = null; this.climb = null; this.carrying = this.carrying; sim.sfx('companion_down', this.p); }
  rise(sim: Sim, frac: number): void { this.hp = Math.round(this.maxHp * frac); this.mode = 'ground'; this.iframes = 1.5; this.begin('revive', 0.9); sim.sfx('companion_up', this.p); }
}
