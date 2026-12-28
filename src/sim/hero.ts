import type { HeroDef } from '../data/heroes.ts';
import { Actor, type Action, type Intent } from './actor.ts';
import { angDiff, clamp, copy, dist, lerp, yawTo, type Vec3 } from './math.ts';
import type { Physics } from './physics.ts';
import type { Sim } from './sim.ts';

const STAND = 1.76, CROUCH = 1.25;

/** The adventurer. Driven by an Intent, whether it comes from the player or from the partner AI. */
export class Hero extends Actor {
  readonly foe = false;
  readonly def: HeroDef;
  stamina: number; maxStamina: number; staminaWait = 0; exhausted = false;
  focus = 3; focusMeter = 0;
  combo = 0; comboT = 0; private queued: 'light' | 'heavy' | 'signature' | 'shot' | null = null; private queueT = 0;
  /** Which of the two quick strings this is, and what was done before it. */
  private string = 0; private last = 0; private opened = 0;
  /** Seconds left in which a blow that was just stopped can be answered, and seconds since a roll during which a strike carries on out of it. */
  counterT = 0; private rolledT = 0;
  /** 0 visible .. 1 veiled (Nyra). */
  veil = 0; private ambush = 0;
  private coyote = 0; private jumpBuf = 0; private rollBuf = 0; private stepD = 0;
  /** How much of Elara is there while she blinks: 1 whole, 0 gone. */
  solid = 1;
  /** Looking along the camera; and with something in hand to loose, because nobody is at arm's length. */
  aiming = false; ready = false;
  /** The last place on her way with firm ground under it. She comes back there and nowhere else. */
  private readonly foot = { x: 0, y: 0, z: 0 };
  /** Pulling up onto a ledge: start, end and progress. */
  private mantle: { a: Vec3; b: Vec3; t: number } | null = null; private mantleCd = 0;
  constructor(def: HeroDef, phys: Physics) {
    super(def.id, phys, 0.34, STAND, 0.42);
    this.def = def; this.hp = this.maxHp = def.hp; this.stamina = this.maxStamina = def.stamina;
  }
  get busy(): boolean { return (!!this.action && !this.action.soft) || !!this.errand; }

  update(sim: Sim, it: Intent, dt: number): void {
    const d = this.def, regen = d.staminaRegen * (1 + sim.bonus('stamina'));
    this.iframes = Math.max(0, this.iframes - dt); this.comboT -= dt; this.queueT -= dt; this.jumpBuf -= dt; this.rollBuf -= dt; this.staminaWait -= dt; this.ambush -= dt; this.counterT -= dt; this.rolledT -= dt;
    const e = this.extra; e.jolt = Math.max(0, (e.jolt ?? 0) - dt / 0.3); e.tired = clamp((e.tired ?? 0) + (Math.max(1 - this.stamina / (this.maxStamina * 0.4), this.hp < this.maxHp * 0.3 ? 0.7 : 0) - (e.tired ?? 0)) * Math.min(1, dt * 2.5), 0, 1);
    this.coyote = this.body.grounded ? 0.12 : this.coyote - dt;
    this.mantleCd -= dt; if (this.mantle) { this.pull(sim, dt); return; }
    if (this.action?.name !== 'dodge') this.solid = 1; this.sights(sim, it);
    if (this.mode === 'downed' || this.mode === 'dead') { this.guarding = false; this.errand = null; this.walkMove(0, 0, 30, dt); return; }
    if (this.stagger > 0) { this.stagger -= dt; this.guarding = false; this.errand = null; this.walkMove(0, 0, 22, dt); this.recover(regen * 0.5, dt); return; }
    if (this.errand || this.action?.job) { this.guarding = false; this.queued = null; this.crouch = this.setCrouch(false, sim); const a = this.action; if (this.errand) this.approach(dt, d.run); else if (this.labour(dt)) a!.done?.(); this.recover(regen, dt); return; }

    // ---- actions
    if (it.light) { this.queued = this.ready && this.counterT <= 0 ? 'shot' : 'light'; this.queueT = 0.35; }
    if (it.heavy) { this.queued = 'heavy'; this.queueT = 0.35; }
    if (it.signature) { this.queued = 'signature'; this.queueT = 0.35; }
    if (it.jump) this.jumpBuf = 0.14; if (it.dodge) this.rollBuf = 0.2;
    const a = this.action, wish = Math.hypot(it.mx, it.mz);
    const cancel = !a || a.soft || (a.atk === d.shot && this.rollBuf > 0 && !a.fired) || (a.atk && a.t > a.atk.windup + a.atk.active + a.atk.recover * 0.35);
    if (this.rollBuf > 0 && cancel && this.body.grounded && this.stamina > 4) this.evade(sim, it, wish);
    else if (this.queued && this.queueT > 0 && cancel && (this.body.grounded || this.queued === 'light')) this.swing(sim, it);
    if (d.roll.kind === 'blink' && this.action?.name === 'dodge') { this.blink(sim, it, dt); this.recover(regen, dt); return; }
    // ---- guard
    const wantGuard = it.guard && !this.extra.bare && !this.busy && this.body.grounded && !this.exhausted;
    if (wantGuard && !this.guarding) { this.guardT = 0; if (Math.random() < 0.7) e.stance = 1 - (e.stance ?? 0); sim.sfx('guard_' + d.guard.kind, this.p); }
    this.guarding = wantGuard; this.guardT += dt;
    if (this.guarding && (d.guard.kind === 'veil' || d.guard.kind === 'barrier')) this.spend(d.guard.drain * dt, 0.35);
    if (d.guard.kind === 'veil') {
      this.veil = clamp(this.veil + (this.guarding ? dt * 4 : -dt * 3), 0, 1);
      if (this.veil > 0.6) this.ambush = 0.7;
    }
    // ---- locomotion
    const cur = this.action;
    this.crouch = this.setCrouch(it.crouch || (this.guarding && d.guard.kind === 'veil'), sim);
    let sprint = it.sprint && wish > 0.4 && !this.crouch && !this.guarding && !this.busy && !this.exhausted;
    if (sprint && !this.spend(dt * 11, 0.5)) sprint = false;
    let speed = (it.walk ? d.walk : sprint ? d.sprint : d.run) * Math.min(1, wish);
    if (this.crouch) speed = Math.min(speed, 2.2); else if (this.guarding) speed = Math.min(speed, d.guard.kind === 'shield' ? 1.9 : 2.3);
    let wx = 0, wz = 0, accel = d.accel;
    if (it.pace !== null && !this.crouch) speed = Math.min(it.pace, sprint ? d.sprint : d.run * 1.05);
    if (wish > 0.05) { wx = (it.mx / wish) * speed; wz = (it.mz / wish) * speed; }
    if (cur && !cur.soft) {
      if (cur.atk && cur.aimed && !cur.fired) { const y = this.bearing(sim, it); this.face(y, 16, dt); cur.dirX = Math.sin(y); cur.dirZ = Math.cos(y); cur.aimY = it.aimPitch; }
      if (cur.atk && cur.atk === d.shot) { const s = Math.min(speed, 2.3); if (wish > 0.05) { wx = (it.mx / wish) * s; wz = (it.mz / wish) * s; } }
      else if (cur.name === 'dodge') { const s = this.pace(cur.t / cur.dur); wx = cur.dirX * s; wz = cur.dirZ * s; accel = 90; }
      else if (cur.atk) {
        const t = cur.t, k = cur.atk, drive = t > k.windup * 0.55 && t < k.windup + k.active ? (k.lunge ?? 0) : 0;
        const tgt = sim.foeById(sim.assistId);
        const near = tgt ? Math.hypot(tgt.p.x - this.p.x, tgt.p.z - this.p.z) - tgt.radius - this.radius : 9;
        const s = near < 0.55 ? 0 : drive;
        wx = cur.dirX * s; wz = cur.dirZ * s; accel = 60;
        if (t < k.windup && tgt && near < 6) { this.face(yawTo(this.p, tgt.p), 9, dt); cur.dirX = Math.sin(this.yaw); cur.dirZ = Math.cos(this.yaw); }
      } else { wx = wz = 0; }
    } else if (cur?.soft && wish > 0.2) this.action = null;
    if (this.jumpBuf > 0 && this.coyote > 0 && !this.busy && !this.crouch) {
      this.jumpBuf = 0; this.coyote = 0; this.vel.y = d.jump; this.body.grounded = false; this.airT = 0.06; sim.sfx('jump', this.p, 0.5); sim.noise(this.p, 4 * d.noise, this);
    }
    if (!this.body.grounded && this.airT > 0.12 && wish > 0.3 && !this.busy && this.mantleCd <= 0 && this.reach(sim, it.mx / wish, it.mz / wish)) return;
    const wasAir = this.airT, vy = this.vel.y;
    this.walkMove(wx, wz, accel, dt);
    if (this.body.grounded && wasAir > 0.28) { sim.sfx('land', this.p, clamp(-vy / 9, 0.3, 1)); sim.noise(this.p, 5 * d.noise, this); if (vy < -13) sim.hurtActor(this, (-vy - 12) * 6, null, { poise: 30, env: true }); if (!this.action) this.begin('land', 0.3, { soft: true }); }
    this.mode = this.body.grounded || this.airT < 0.12 ? 'ground' : 'air';
    // ---- facing
    if (!this.busy) {
      if (it.face !== null) this.face(it.face, 12, dt);
      else if (wish > 0.08) this.face(Math.atan2(it.mx, it.mz), this.body.grounded ? 13 : 5, dt);
    }
    else if (cur?.name === 'dodge') this.turnInto(cur, it, dt);
    // ---- action clock
    if (cur && this.action === cur) { if (cur.name === 'dodge') this.tumble(sim, cur); this.tick(sim, dt, it); }
    this.recover(regen, dt);
    // ---- footsteps
    if (this.body.grounded) { this.stepD += this.speed * dt; const stride = this.crouch ? 1.1 : sprint ? 2.1 : 1.45; if (this.stepD > stride) { this.stepD = 0; sim.step_(this, (this.crouch ? 0.25 : sprint ? 1 : 0.6)); sim.noise(this.p, (this.crouch ? 1.2 : sprint ? 11 : it.walk ? 3 : 6.5) * d.noise, this); } }
  }
  /** Looks for a standable edge 0.45 to 1.6 m above the feet, straight ahead. */
  private reach(sim: Sim, dx: number, dz: number): boolean {
    const p = this.p, near = sim.phys.cast(p.x, p.y + 0.35, p.z, dx, 0, dz, 0.75); if (near < 0 && sim.phys.cast(p.x, p.y + 0.9, p.z, dx, 0, dz, 0.75) < 0) return false;
    for (const f of [0.62, 0.85]) {
      const x = p.x + dx * f, z = p.z + dz * f, g = sim.phys.ground(x, p.y, z, 2, 1.7), h = g - p.y; if (!(h > 0.45 && h < 1.6) || sim.phys.normal.y < 0.75) continue;
      if (sim.phys.cast(p.x, p.y + 1, p.z, 0, 1, 0, h + 0.8) >= 0 || sim.phys.cast(x, g + 0.1, z, 0, 1, 0, STAND) >= 0) continue; const n = sim.nav.nearest('human', { x: x + dx * 0.3, y: g, z: z + dz * 0.3 }, 0.6); if (!n || Math.abs(n.y - g) > 0.5) continue;
      this.mantle = { a: { x: p.x, y: p.y, z: p.z }, b: { x: x + dx * 0.12, y: g + 0.03, z: z + dz * 0.12 }, t: 0 }; this.yaw = Math.atan2(dx, dz); this.vel.x = this.vel.y = this.vel.z = 0; this.begin('mantle', 0.55); sim.sfx('mantle', p, 0.7); return true;
    }
    return false;
  }
  private pull(sim: Sim, dt: number): void {
    const m = this.mantle!; m.t = Math.min(1, m.t + dt / 0.55); const up = clamp(m.t / 0.68, 0, 1), on = clamp((m.t - 0.45) / 0.55, 0, 1), u = up * up * (3 - 2 * up), f = on * on * (3 - 2 * on);
    this.body.teleport(lerp(m.a.x, m.b.x, f), lerp(m.a.y, m.b.y, u), lerp(m.a.z, m.b.z, f)); this.mode = 'air'; if (this.action) this.action.t = m.t * this.action.dur;
    if (m.t >= 1) { this.mantle = null; this.mantleCd = 0.3; this.action = null; this.airT = 0; this.mode = 'ground'; this.body.setSnap(true); sim.sfx('land', this.p, 0.3); }
  }
  cancelMantle(): void { this.mantle = null; }
  private recover(rate: number, dt: number): void {
    if (this.staminaWait <= 0) this.stamina = Math.min(this.maxStamina, this.stamina + rate * dt);
    if (this.exhausted && this.stamina > this.maxStamina * 0.3) this.exhausted = false;
  }
  spend(n: number, wait = 0.7): boolean {
    if (this.stamina <= 0.5) return false;
    this.stamina -= n; this.staminaWait = Math.max(this.staminaWait, wait);
    if (this.stamina <= 0) { this.stamina = 0; this.exhausted = true; this.staminaWait = 1.1; }
    return true;
  }
  private setCrouch(want: boolean, sim: Sim): boolean {
    if (want) { this.body.setHeight(CROUCH); return true; }
    if (this.body.h < STAND - 0.01) {
      if (sim.phys.cast(this.p.x, this.p.y + 0.6, this.p.z, 0, 1, 0, STAND - 0.55) >= 0) return true;
      this.body.setHeight(STAND);
    }
    return false;
  }
  // ---- rolls
  private evade(sim: Sim, it: Intent, wish: number): void {
    const d = this.def.roll; this.spend(d.cost); this.queued = null; this.combo = 0; this.rollBuf = 0; this.guarding = false;
    // with no direction held they go where they look; facing an enemy they back away from it, except for Bram, who does not
    const yaw = wish > 0.1 ? Math.atan2(it.mx, it.mz) : it.face === null ? this.yaw : it.face + (d.kind === 'ram' ? 0 : Math.PI);
    this.begin('dodge', d.time, { dirX: Math.sin(yaw), dirZ: Math.cos(yaw) }); this.iframes = d.iframes;
    sim.sfx(d.ram?.sfx ?? 'dodge', this.p, d.kind === 'blink' ? 0.35 : 0.7); sim.noise(this.p, (d.kind === 'ram' ? 9 : d.kind === 'blink' ? 2 : 4) * this.def.noise, this); if (d.kind !== 'blink') sim.fx('dust', this.p, 0.7);
  }
  /** Speed over the course of a roll. */
  private pace(k: number): number {
    const d = this.def.roll, v = d.speed;
    if (d.kind === 'dive') return k < 0.08 ? v * 0.7 : k < 0.5 ? v : v * (0.72 - (k - 0.5) * 0.5);
    if (d.kind === 'ram') return k < 0.43 ? v : v * (0.7 - (k - 0.43) * 0.5);
    return k < 0.7 ? v : v * (1 - (k - 0.7) * 1.5);
  }
  /** The body swings round into the direction of travel, and back to the enemy on the way out. */
  private turnInto(a: Action, it: Intent, dt: number): void { if (a.t < a.dur * 0.8) this.face(Math.atan2(a.dirX, a.dirZ), 32, dt); else if (it.face !== null) this.face(it.face, 14, dt); }
  /** What happens on the way: dust, the landing, and Bram's shoulder. */
  private tumble(sim: Sim, a: Action): void {
    const d = this.def.roll, land = a.dur * (d.kind === 'roll' ? 0.3 : d.kind === 'dive' ? 0.5 : 0.52), k = d.ram;
    if (!a.fired && a.t >= land) { a.fired = true; sim.fx('dust', this.p, d.kind === 'ram' ? 1.3 : 0.9); if (d.kind !== 'roll') sim.sfx('dodge', this.p, 0.5); if (d.kind === 'ram') sim.sfx('land', this.p, 0.8); }
    if (!k || a.t < k.windup || a.t > k.windup + k.active) return;
    const had = new Set(a.hits); sim.combat.melee(this, k, a); if (!had.size && a.hits.size) sim.sfx('block_shield', this.p, 0.9);
    // the shoulder turns them out of his path, to whichever side they already stand on; the big ones only give a little
    for (const t of a.hits) if (!had.has(t) && t.kind !== 'warden') { const off = (t.p.x - this.p.x) * a.dirZ - (t.p.z - this.p.z) * a.dirX, P = (off < -0.05 ? -1 : 1) * (t.radius > 0.6 ? 5 : 12); t.push.x += a.dirZ * P; t.push.z -= a.dirX * P; }
    if ((a.t * 60) % 4 < 1) sim.fx('step_dust', this.p, 1.2);
    // stone does not give way: he stops dead against it
    if (a.t > k.windup + 0.08 && this.body.wallX * a.dirX + this.body.wallZ * a.dirZ < -0.75 && this.speed < 3) { sim.sfx('block_shield', this.p, 0.7); sim.fx('dust', { x: this.p.x + a.dirX * 0.4, y: this.p.y + 0.9, z: this.p.z + a.dirZ * 0.4 }, 0.9); if (sim.actor === this) sim.emit({ t: 'shake', amt: 0.3 }); this.iframes = Math.min(this.iframes, 0.1); this.begin('land', 0.35, { soft: true }); }
  }
  /** Elara folds away, crosses the ground unseen in a tenth of a second, and is back. Stops at walls and at the edge of a drop. */
  private blink(sim: Sim, it: Intent, dt: number): void {
    const a = this.action!, b = this.body, fade = 0.06, go = 0.14, on = 0.24, was = a.t; a.t += dt; this.mode = 'ground'; this.crouch = this.setCrouch(false, sim);
    this.solid = clamp(a.t < go ? 1 - (a.t - 0.04) / (go - 0.05) : a.t < on ? 0 : (a.t - on) / 0.14, 0, 1);
    if (was < fade && a.t >= fade) { sim.fx('blink_out', this.p, 1); sim.sfx('blink', this.p, 0.9); if (sim.actor === this) sim.emit({ t: 'rumble', strong: 0.1, weak: 0.4, time: 0.12 }); }
    if (was < go && a.t >= go) copy(this.foot, this.p);
    if (a.t >= go && a.t < on && !a.fired) {
      this.vel.x = this.vel.z = 0; const far = (this.def.roll.speed * dt) / (on - go), n = Math.ceil(far / 0.25), step = far / n; b.setSnap(true);
      for (let i = 0; i < n && !a.fired; i++) {
        const x = this.p.x, z = this.p.z; b.move(a.dirX * step, -0.02, a.dirZ * step);
        const g = sim.phys.ground(this.p.x, this.p.y, this.p.z, 0.4, 0.6), firm = sim.phys.normal.y > 0.74; if (Number.isFinite(g) && !b.grounded) b.move(0, g - this.p.y - 0.02, 0);
        if (!Number.isFinite(g) || Math.hypot(this.p.x - x, this.p.z - z) < step * 0.35) a.fired = true; // a drop or a wall
        else if (firm && Number.isFinite(sim.phys.ground(this.p.x + a.dirX * 0.4, this.p.y, this.p.z + a.dirZ * 0.4, 0.8, 0.9))) copy(this.foot, this.p);
      }
    } else this.walkMove(0, 0, 60, dt);
    if (was < on && a.t >= on) { if (dist(this.p, this.foot) > 0.3) b.teleport(this.foot.x, this.foot.y, this.foot.z); sim.fx('blink_in', this.p, 1); sim.noise(this.p, 3 * this.def.noise, this); }
    if (a.t < go) this.face(Math.atan2(a.dirX, a.dirZ), 22, dt); else if (it.face !== null) this.face(it.face, 26, dt);
    if (a.t >= a.dur) { this.action = null; this.solid = 1; this.rolledT = 0.22; }
  }
  private swing(sim: Sim, it: Intent): void {
    const q = this.queued!; this.queued = null;
    const d = this.def, stealth = this.ambush > 0 || (this.crouch && !sim.foesAware());
    let k = d.lights[0], mult = 1; const near = sim.pickTarget(this, it.aimYaw, it.mx, it.mz, 4), fast = this.speed > d.run * 1.12 || this.rolledT > 0;
    if (q === 'light') {
      // an answer to what was just stopped, a strike out of the shadows, one that carries on out of a run or a roll, or the next of the string
      if (this.counterT > 0 || (stealth && d.guard.kind === 'veil' && near)) { k = d.riposte; this.combo = -1; }
      else if (fast && this.comboT <= 0 && this.stamina > (k.stamina ?? 0) + 2) { k = d.dash; this.spend(k.stamina ?? 8, 0.4); this.combo = 0; this.string = Math.random() < 0.5 ? 0 : 1; }
      else {
        this.combo = this.comboT > 0 ? (this.combo + 1) % d.lights.length : 0;
        if (!this.combo) { this.string = Math.random() < (this.opened > 1 ? 0.95 : 0.7) ? 1 - this.string : this.string; this.opened = this.string === this.last ? this.opened + 1 : 1; this.last = this.string; }
        k = (this.combo === 2 && Math.random() < 0.4 ? this.string : !this.string) ? d.lights[this.combo] : d.others[this.combo];
      }
    } else if (q === 'shot' && d.shot) { k = d.shot; this.combo = -1; if (!this.spend(k.stamina ?? 8, 0.5)) return; if (d.guard.kind === 'veil' && this.ambush > 0) mult = 1.5;
    } else if (q === 'heavy') { k = this.comboT > 0 && this.combo >= 0 ? d.swing : d.heavy; this.combo = -1; if (!this.spend(k.stamina ?? 20)) return; }
    else { k = d.signature; this.combo = -1; if (this.focus < 1) { sim.sfx('denied', this.p, 0.5); sim.emit({ t: 'toast', text: 'Not enough focus', sub: 'Land hits or rest to restore it' }); return; } this.focus--; }
    this.counterT = this.rolledT = 0;
    if (stealth && !k.proj) { mult = d.guard.kind === 'veil' ? (k === d.riposte ? 2.2 : 3) : 1.8; }
    this.ambush = 0;
    const aimed = !!k.proj && !!sim.aim && sim.actor === this, tgt = aimed ? null : sim.pickTarget(this, it.aimYaw, it.mx, it.mz, k.proj ? 26 : 5.5);
    sim.assistId = tgt?.uid ?? 0;
    const yaw = aimed ? this.bearing(sim, it) : tgt ? yawTo(this.p, tgt.p) : k.proj ? it.aimYaw : Math.hypot(it.mx, it.mz) > 0.1 ? Math.atan2(it.mx, it.mz) : it.face ?? this.yaw;
    this.yaw += clamp(angDiff(yaw, this.yaw), -2.6, 2.6);
    const a = this.attack(k, { dirX: Math.sin(yaw), dirZ: Math.cos(yaw), aimY: it.aimPitch, mult: mult * (this.body.grounded ? 1 : 0.9), aimed, drawn: 0 });
    this.comboT = k === d.signature || k === d.heavy || k === d.swing ? 0 : a.dur + 0.5;
    if (k.proj || k.windup > 0.4) sim.sfx('ready_' + d.id, this.p, 0.35);
  }
  private bearing(sim: Sim, it: Intent): number { const m = sim.aim; return m && m.far > 1.2 ? yawTo(this.p, m) : it.aimYaw; }
  /** Whether there is a bow, a knife or a spark ready: it goes away when somebody comes close, and back up once they are gone. */
  private sights(sim: Sim, it: Intent): void {
    const k = this.def.shot, a = this.action, loosing = !!a?.atk && a.atk === k; this.aiming = it.aiming && this.mode === 'ground' && a?.name !== 'dodge' && !this.errand && !a?.job || loosing;
    this.extra.bare = sim.combat.away(this) ? 1 : 0;
    if (!this.aiming || !k || this.extra.bare) this.ready = false; else if (!loosing) { const near = this.ready ? 1.9 : 2.7; this.ready = sim.aim || sim.lockId ? !sim.foes.some((f) => sim.visible(f) && Math.abs(f.p.y - this.p.y) < 2 && Math.hypot(f.p.x - this.p.x, f.p.z - this.p.z) - f.radius < near) : false; }
  }
  private tick(sim: Sim, dt: number, it: Intent): void {
    const a = this.action!, k = a.atk;
    if (k?.draw && !a.fired && it.hold && a.t + dt >= k.windup * 0.94 && this.stamina > 1 && a.t < k.windup) { // drawn and held: the longer, the harder it flies
      const was = a.drawn ?? 0; a.drawn = Math.min(1, was + dt / k.draw); a.t = k.windup * 0.94; this.spend(dt * 5, 0.4); if (was < 1 && a.drawn === 1) { sim.sfx('ready_' + this.def.id, this.p, 0.5); if (sim.actor === this) sim.emit({ t: 'rumble', strong: 0, weak: 0.35, time: 0.08 }); } return;
    }
    a.t += dt;
    if (k) {
      if (k.draw && a.drawn && !a.fired && a.t >= k.windup) a.mult = (a.mult ?? 1) * (1 + a.drawn * (k.gain ?? 1));
      if (this.strikes(a)) {
        sim.sfx(k.sfx, this.p, 0.8); sim.noise(this.p, 9 * this.def.noise, this);
        if (k.proj) sim.shoot(this, k, a);
        if (k.blast && !k.proj) { const f = k === this.def.riposte ? 0 : 1.3; sim.blast(this, { x: this.p.x + a.dirX * f, y: this.p.y + 0.3, z: this.p.z + a.dirZ * f }, k, a); }
      }
      if (k.range && a.t >= k.windup + (k.beats ? 0 : k.active * 0.35) && a.t < k.windup + k.active) sim.melee(this, k, a); // when the edge gets there, not when it sets off
    }
    if (a.t >= a.dur) { if (this.action === a) this.action = null; if (a.name === 'dodge') this.rolledT = 0.22; a.done?.(); }
  }
  /** A blow landed on the guard. `side` is where it came from, -1 right to 1 left; `clean` when it was turned aside at the last moment. */
  held(side: number, clean: boolean): void { this.extra.jolt = 1; this.extra.joltX = side; this.counterT = clean ? 1.1 : 0.6; if (clean && this.def.guard.kind === 'parry') this.begin('parry', 0.32, { soft: true }); }
  /** Called on every landed hit. */
  onHit(sim: Sim): void { this.focusMeter += 1 + sim.bonus('focus'); if (this.focusMeter >= 5) { this.focusMeter = 0; if (this.focus < 3) { this.focus++; sim.sfx('focus', this.p, 0.4); } } }
}
