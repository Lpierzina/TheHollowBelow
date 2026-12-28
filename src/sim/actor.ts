import type { Defence } from '../data/enemies.ts';
import type { AttackDef } from '../data/heroes.ts';
import type { Body, Physics } from './physics.ts';
import { clamp, copy, turnTo, v3, type Vec3 } from './math.ts';

export type Mode = 'ground' | 'air' | 'climb' | 'fly' | 'perch' | 'downed' | 'dead';
export interface Action {
  name: string; t: number; dur: number;
  atk?: AttackDef; hits: Set<Actor>; fired: boolean;
  dirX: number; dirZ: number; aimY: number;
  /** Phase reported in seconds rather than 0..1. */
  loop?: boolean;
  /** Interruptible by movement. */
  soft?: boolean;
  done?: () => void;
  mult?: number;
  /** Strikes made so far. */
  beat: number;
  /** Set while getting out of the way of something, or stopping it; `stopped` once it has worked. */
  ward?: Defence; stopped?: boolean;
}
/** What a player or an AI wants an actor to do this tick. */
export interface Intent {
  mx: number; mz: number;
  sprint: boolean; walk: boolean; crouch: boolean;
  jump: boolean; jumpHeld: boolean; dodge: boolean; dodgeHeld: boolean;
  light: boolean; heavy: boolean; guard: boolean; signature: boolean; ability: boolean;
  aimYaw: number; aimPitch: number;
  face: number | null;
  /** Wanted speed in m/s, for whoever keeps pace with someone; null = as fast as the gait allows. */
  pace: number | null;
}
export const idle = (): Intent => ({ mx: 0, mz: 0, sprint: false, walk: false, crouch: false, jump: false, jumpHeld: false, dodge: false, dodgeHeld: false, light: false, heavy: false, guard: false, signature: false, ability: false, aimYaw: 0, aimPitch: 0, face: null, pace: null });

let nextId = 1;
export abstract class Actor {
  readonly uid = nextId++;
  readonly kind: string;
  readonly body: Body;
  readonly prev: Vec3 = v3();
  readonly vel: Vec3 = v3();
  yaw = 0; prevYaw = 0; yawRate = 0;
  pitch = 0; roll = 0;
  mode: Mode = 'ground';
  hp = 1; maxHp = 1;
  crouch = false; guarding = false; guardT = 0;
  action: Action | null = null;
  hurt = 99; iframes = 0; stagger = 0; poise = 0;
  alert = 0; look: Vec3 | null = null;
  airT = 0; private slideT = 0; groundN: Vec3 = v3(0, 1, 0);
  /** Scales incoming motion for hit reactions. */
  readonly push: Vec3 = v3();
  extra: Record<string, number> = {};
  abstract readonly foe: boolean;
  protected readonly phys: Physics;
  constructor(kind: string, phys: Physics, r: number, h: number, step: number) { this.kind = kind; this.phys = phys; this.body = phys.body(r, h, step); }
  get p(): Vec3 { return this.body.p; }
  get radius(): number { return this.body.r; }
  get height(): number { return this.body.h; }
  get speed(): number { return Math.hypot(this.vel.x, this.vel.z); }
  get alive(): boolean { return this.hp > 0 && this.mode !== 'dead' && this.mode !== 'downed'; }
  chest(): Vec3 { return { x: this.p.x, y: this.p.y + this.height * 0.62, z: this.p.z }; }

  begin(name: string, dur: number, o: Partial<Action> = {}): Action {
    this.action = { name, t: 0, dur, hits: new Set(), fired: false, beat: 0, dirX: Math.sin(this.yaw), dirZ: Math.cos(this.yaw), aimY: 0, ...o };
    return this.action;
  }
  attack(a: AttackDef, o: Partial<Action> = {}): Action { return this.begin(a.anim, a.windup + a.active + a.recover, { atk: a, ...o }); }
  /** 0..1 wind-up, 1..2 active, 2..3 recovery for attacks; 0..1 otherwise; seconds for loops. */
  get phase(): number {
    const a = this.action; if (!a) return 0;
    if (a.loop) return a.t;
    if (!a.atk) return clamp(a.t / a.dur, 0, 1);
    const k = a.atk;
    if (a.t < k.windup) return a.t / k.windup;
    if (a.t < k.windup + k.active) return 1 + (a.t - k.windup) / k.active;
    return 2 + clamp((a.t - k.windup - k.active) / k.recover, 0, 1);
  }
  get striking(): boolean { const a = this.action; return !!a?.atk && a.t >= a.atk.windup && a.t < a.atk.windup + a.atk.active; }
  /** True at the moment a move strikes, and once more at every further beat of it; whoever was hit can then be hit again. */
  protected strikes(a: Action): boolean {
    const k = a.atk!, b = k.beats, n = b?.length ?? 1; if (a.beat >= n || a.t < k.windup + (b ? b[a.beat] * k.active : 0)) return false;
    if (a.beat++) a.hits = new Set(); a.fired = true; return true;
  }
  beginTick(): void { copy(this.prev, this.p); this.prevYaw = this.yaw; this.hurt += 1 / 60; }
  face(yaw: number, rate: number, dt: number): void { this.yaw = turnTo(this.yaw, yaw, rate * dt); }

  /** Ground and air integration with acceleration, gravity, slopes and knock-back. */
  walkMove(wx: number, wz: number, accel: number, dt: number, gravity = 15): void {
    const v = this.vel, g = this.body.grounded, a = accel * (g ? 1 : 0.32) * dt;
    const dx = wx - v.x, dz = wz - v.z, l = Math.hypot(dx, dz);
    if (l > a) { v.x += (dx / l) * a; v.z += (dz / l) * a; } else { v.x = wx; v.z = wz; }
    if (g && v.y <= 0) v.y = -1.2; else v.y = Math.max(v.y - gravity * dt, -26);
    this.body.setSnap(v.y <= 0 && (g || this.airT < 0.05));
    const bx = this.p.x, bz = this.p.z;
    this.body.move((v.x + this.push.x) * dt, v.y * dt, (v.z + this.push.z) * dt);
    const k = Math.exp(-9 * dt); this.push.x *= k; this.push.z *= k;
    if (this.body.headHit && v.y > 0) v.y = 0;
    if (this.body.wallX || this.body.wallZ) { // bleed off speed into walls so animation matches
      const rx = (this.p.x - bx) / dt - this.push.x, rz = (this.p.z - bz) / dt - this.push.z, rs = Math.hypot(rx, rz), s = this.speed;
      if (rs < s) { v.x = v.x * 0.6 + rx * 0.4; v.z = v.z * 0.6 + rz * 0.4; }
    }
    if (this.body.grounded) {
      this.airT = 0; const y = this.phys.ground(this.p.x, this.p.y, this.p.z, 0.4, 0.9, 7), n = this.phys.normal;
      if (Number.isFinite(y)) copy(this.groundN, n); else { this.groundN.x = this.groundN.z = 0; this.groundN.y = 1; }
      // too steep to stand on: slide off instead of clinging to the face
      this.slideT = Number.isFinite(y) && n.y < 0.66 ? this.slideT + dt : 0;
      if (this.slideT > 0.12) { const l = Math.hypot(n.x, n.z) || 1, k = 5.5; v.x = (n.x / l) * k; v.z = (n.z / l) * k; this.body.setSnap(false); this.body.move(v.x * dt, -k * dt, v.z * dt); }
    } else { this.airT += dt; this.slideT = 0; }
  }
  dispose(): void { this.body.dispose(); }
}
