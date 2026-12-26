import type { HeroDef } from '../data/heroes.ts';
import { Actor, type Intent } from './actor.ts';
import { angDiff, clamp, lerp, yawTo, type Vec3 } from './math.ts';
import type { Physics } from './physics.ts';
import type { Sim } from './sim.ts';

const STAND = 1.76, CROUCH = 1.25;

/** The adventurer. Driven by an Intent, whether it comes from the player or from the partner AI. */
export class Hero extends Actor {
  readonly foe = false;
  readonly def: HeroDef;
  stamina: number; maxStamina: number; staminaWait = 0; exhausted = false;
  focus = 3; focusMeter = 0;
  combo = 0; comboT = 0; private queued: 'light' | 'heavy' | 'signature' | null = null; private queueT = 0;
  /** 0 visible .. 1 veiled (Nyra). */
  veil = 0; private ambush = 0;
  private coyote = 0; private jumpBuf = 0; private stepD = 0;
  /** Pulling up onto a ledge: start, end and progress. */
  private mantle: { a: Vec3; b: Vec3; t: number } | null = null; private mantleCd = 0;
  constructor(def: HeroDef, phys: Physics) {
    super(def.id, phys, 0.34, STAND, 0.42);
    this.def = def; this.hp = this.maxHp = def.hp; this.stamina = this.maxStamina = def.stamina;
  }
  get busy(): boolean { return !!this.action && !this.action.soft; }

  update(sim: Sim, it: Intent, dt: number): void {
    const d = this.def, regen = d.staminaRegen * (1 + sim.bonus('stamina'));
    this.iframes = Math.max(0, this.iframes - dt); this.comboT -= dt; this.queueT -= dt; this.jumpBuf -= dt; this.staminaWait -= dt; this.ambush -= dt;
    this.coyote = this.body.grounded ? 0.12 : this.coyote - dt;
    this.mantleCd -= dt; if (this.mantle) { this.pull(sim, dt); return; }
    if (this.mode === 'downed' || this.mode === 'dead') { this.guarding = false; this.walkMove(0, 0, 30, dt); return; }
    if (this.stagger > 0) { this.stagger -= dt; this.guarding = false; this.walkMove(0, 0, 22, dt); this.recover(regen * 0.5, dt); return; }

    // ---- actions
    if (it.light) { this.queued = 'light'; this.queueT = 0.35; }
    if (it.heavy) { this.queued = 'heavy'; this.queueT = 0.35; }
    if (it.signature) { this.queued = 'signature'; this.queueT = 0.35; }
    if (it.jump) this.jumpBuf = 0.14;
    const a = this.action, wish = Math.hypot(it.mx, it.mz);
    const cancel = !a || a.soft || (a.atk && a.t > a.atk.windup + a.atk.active + a.atk.recover * 0.35);
    if (it.dodge && cancel && this.body.grounded && this.stamina > 4) this.dodge(sim, it, wish);
    else if (this.queued && this.queueT > 0 && cancel && (this.body.grounded || this.queued === 'light')) this.swing(sim, it);
    // ---- guard
    const wantGuard = it.guard && !this.busy && this.body.grounded && !this.exhausted;
    if (wantGuard && !this.guarding) { this.guardT = 0; sim.sfx('guard_' + d.guard.kind, this.p); }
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
    if (wish > 0.05) { wx = (it.mx / wish) * speed; wz = (it.mz / wish) * speed; }
    if (cur && !cur.soft) {
      if (cur.name === 'dodge') { const k = cur.t / cur.dur, s = d.dodge.speed * (k < 0.7 ? 1 : 1 - (k - 0.7) * 2.4); wx = cur.dirX * s; wz = cur.dirZ * s; accel = 90; }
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
    // ---- action clock
    if (cur && this.action === cur) this.tick(sim, dt);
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
  private dodge(sim: Sim, it: Intent, wish: number): void {
    const d = this.def.dodge;
    this.spend(d.cost); this.queued = null; this.combo = 0;
    const yaw = wish > 0.1 ? Math.atan2(it.mx, it.mz) : this.yaw + Math.PI;
    this.begin('dodge', d.time, { dirX: Math.sin(yaw), dirZ: Math.cos(yaw) });
    if (wish > 0.1 && it.face === null) this.yaw = yaw;
    this.iframes = d.iframes; sim.sfx('dodge', this.p, 0.7); sim.noise(this.p, 4 * this.def.noise, this);
  }
  private swing(sim: Sim, it: Intent): void {
    const q = this.queued!; this.queued = null;
    const d = this.def, stealth = this.ambush > 0 || (this.crouch && !sim.foesAware());
    let k = d.lights[0], mult = 1;
    if (q === 'light') { this.combo = this.comboT > 0 ? (this.combo + 1) % d.lights.length : 0; k = d.lights[this.combo]; }
    else if (q === 'heavy') { k = d.heavy; this.combo = 0; if (!this.spend(k.stamina ?? 20)) return; }
    else { k = d.signature; this.combo = 0; if (this.focus < 1) { sim.sfx('denied', this.p, 0.5); sim.emit({ t: 'toast', text: 'Not enough focus', sub: 'Land hits or rest to restore it' }); return; } this.focus--; }
    if (stealth && !k.proj) { mult = d.guard.kind === 'veil' ? 3 : 1.8; }
    this.ambush = 0;
    const tgt = sim.pickTarget(this, it.aimYaw, it.mx, it.mz, k.proj ? 26 : 5.5);
    sim.assistId = tgt?.uid ?? 0;
    const yaw = tgt ? yawTo(this.p, tgt.p) : k.proj ? it.aimYaw : Math.hypot(it.mx, it.mz) > 0.1 ? Math.atan2(it.mx, it.mz) : it.face ?? this.yaw;
    this.yaw += clamp(angDiff(yaw, this.yaw), -2.6, 2.6);
    const a = this.attack(k, { dirX: Math.sin(yaw), dirZ: Math.cos(yaw), aimY: it.aimPitch, mult: mult * (this.body.grounded ? 1 : 0.9) });
    this.comboT = a.dur + 0.5;
    if (k.proj || k.windup > 0.4) sim.sfx('ready_' + d.id, this.p, 0.35);
  }
  private tick(sim: Sim, dt: number): void {
    const a = this.action!, k = a.atk;
    a.t += dt;
    if (k) {
      if (!a.fired && a.t >= k.windup) {
        a.fired = true; sim.sfx(k.sfx, this.p, 0.8); sim.noise(this.p, 9 * this.def.noise, this);
        if (k.proj) sim.shoot(this, k, a);
        if (k.blast && !k.proj) sim.blast(this, { x: this.p.x + a.dirX * 1.3, y: this.p.y + 0.3, z: this.p.z + a.dirZ * 1.3 }, k, a);
      }
      if (k.range && a.t >= k.windup && a.t < k.windup + k.active) sim.melee(this, k, a);
    }
    if (a.t >= a.dur) { if (this.action === a) this.action = null; a.done?.(); }
  }
  /** Called on every landed hit. */
  onHit(sim: Sim): void { this.focusMeter += 1 + sim.bonus('focus'); if (this.focusMeter >= 5) { this.focusMeter = 0; if (this.focus < 3) { this.focus++; sim.sfx('focus', this.p, 0.4); } } }
}
