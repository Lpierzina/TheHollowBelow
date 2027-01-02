import type { Defence } from '../data/enemies.ts';
import type { AttackDef } from '../data/heroes.ts';
import type { Leap } from './leap.ts';
import type { Body, Physics } from './physics.ts';
import { clamp, copy, lerp, turnTo, v3, type Vec3 } from './math.ts';
import { travel, type Errand, type Job, type Place } from './work.ts';

export type Mode = 'ground' | 'air' | 'climb' | 'fly' | 'perch' | 'downed' | 'dead';
export interface Action {
  name: string; t: number; dur: number;
  atk?: AttackDef; hits: Set<Actor>; fired: boolean;
  dirX: number; dirZ: number; aimY: number;
  /** Working a mechanism: the body goes along with it, starting from where it stood. */
  job?: Job; x0?: number; y0?: number; z0?: number;
  /** Phase reported in seconds rather than 0..1. */
  loop?: boolean;
  /** Interruptible by movement. */
  soft?: boolean;
  done?: () => void;
  mult?: number;
  /** Goes where the player's crosshair is, and how far it was drawn (0..1). */
  aimed?: boolean; drawn?: number;
  /** Struck the head. */
  head?: boolean;
  /** Strikes made so far. */
  beat: number;
  /** Onto somebody who did not see it coming, along this path through the air. */
  takedown?: boolean; fly?: Leap;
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
  /** Taking aim along the camera, and keeping the string drawn. */
  aiming: boolean; hold: boolean;
  face: number | null;
  /** Wanted speed in m/s, for whoever keeps pace with someone; null = as fast as the gait allows. */
  pace: number | null;
}
export const idle = (): Intent => ({ mx: 0, mz: 0, sprint: false, walk: false, crouch: false, jump: false, jumpHeld: false, dodge: false, dodgeHeld: false, light: false, heavy: false, guard: false, signature: false, ability: false, aimYaw: 0, aimPitch: 0, aiming: false, hold: false, face: null, pace: null });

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
  hurt = 99; /** How hard the last blow was, for how brightly it shows. */ sting = 1; iframes = 0; stagger = 0; poise = 0;
  alert = 0; look: Vec3 | null = null;
  airT = 0; protected slideT = 0; /** Seconds a slide has led nowhere. */ private wedged = 0; groundN: Vec3 = v3(0, 1, 0);
  /** Scales incoming motion for hit reactions. */
  readonly push: Vec3 = v3();
  extra: Record<string, number> = {};
  /** Keeps low on purpose, so as not to be noticed; and low on the ground in the way of a hunter, all but invisible. */ sneak = false; stalking = false;
  /** On the way to something that is about to be used. */
  errand: Errand | null = null;
  abstract readonly foe: boolean;
  protected readonly phys: Physics;
  constructor(kind: string, phys: Physics, r: number, h: number, step: number) { this.kind = kind; this.phys = phys; this.body = phys.body(r, h, step); }
  get p(): Vec3 { return this.body.p; }
  get radius(): number { return this.body.r; }
  /** Whether whoever stands over a steep face with its top at `y` has level ground right behind them. Creatures take a step back onto it. */
  private rim(y: number): boolean {
    const n = this.groundN, l = Math.hypot(n.x, n.z); if (l < 0.3) return false; const x = -n.x / l, z = -n.z / l, r = this.body.r * 0.8, g = this.phys.ground(this.p.x + x * r, this.p.y, this.p.z + z * r, 0.25, 0.35, 7);
    if (!Number.isFinite(g) || g < y - 0.05 || this.phys.normal.y < 0.85) return false; if (this.shy) { this.vel.x = x * 1.8; this.vel.z = z * 1.8; this.body.move(x * 0.03, -0.01, z * 0.03); } return true;
  }
  /** Steps back from a rim of its own accord. */
  protected readonly shy: boolean = false;
  get height(): number { return this.body.h; }
  get speed(): number { return Math.hypot(this.vel.x, this.vel.z); }
  get alive(): boolean { return this.hp > 0 && this.mode !== 'dead' && this.mode !== 'downed'; }
  chest(): Vec3 { return { x: this.p.x, y: this.p.y + this.height * 0.62, z: this.p.z }; }

  begin(name: string, dur: number, o: Partial<Action> = {}): Action {
    this.errand = null;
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
  /** Walks up to a mechanism. Gives up after a moment if something is in the way. */
  protected approach(dt: number, run: number): void {
    const e = this.errand!, p = this.p, left = Math.hypot(e.x - p.x, e.z - p.z); e.t += dt; let c = e.via?.[0]; while (c && (Math.hypot(c.x - p.x, c.z - p.z) < 0.25 || (e.via!.length === 1 && left < 0.24))) { e.via!.shift(); c = e.via![0]; }
    if ((!c && left < 0.24) || (left < 0.5 && e.t > 0.2 && Math.hypot(p.x - this.prev.x, p.z - this.prev.z) < 0.004) || e.t > 1 + e.far * 0.5) { this.errand = null; e.go(left < 0.55); return; } // the last bit goes into taking hold of it
    const dx = (c ?? e).x - p.x, dz = (c ?? e).z - p.z, d = Math.hypot(dx, dz) || 1, v = clamp(e.far / 0.45, 1.7, run); this.walkMove((dx / d) * v, (dz / d) * v, 40, dt); this.face(left > 0.6 ? Math.atan2(dx, dz) : e.yaw, 13, dt); this.mode = 'ground';
  }
  /** One tick of working a mechanism: the body is where the moving part wants it. True when the work is done. */
  protected labour(dt: number): boolean {
    const a = this.action!, j = a.job!, q = Actor.spot, p = this.p; a.t += dt; a.x0 ??= p.x; a.y0 ??= p.y; a.z0 ??= p.z; j.path(travel(a.t / a.dur, j.jam), q); const on = clamp(a.t / 0.28, 0, 1), s = on * on * (3 - 2 * on), x = lerp(a.x0, q.x, s), z = lerp(a.z0, q.z, s), g = Number.isNaN(q.y) ? this.phys.ground(x, p.y, z, 0.4, 0.8) : lerp(a.y0, q.y, s), y = Number.isNaN(q.y) ? p.y + clamp((Number.isFinite(g) ? g : p.y) - p.y, -0.03, 0.03) : g;
    this.vel.x = (x - p.x) / dt; this.vel.z = (z - p.z) / dt; this.vel.y = 0; this.body.teleport(x, y, z); this.body.grounded = true; this.airT = 0; this.groundN.x = this.groundN.z = 0; this.groundN.y = 1; this.face(q.yaw, 11, dt); this.push.x = this.push.z = 0;
    if (a.t < a.dur) return false; this.vel.x = this.vel.z = 0; if (this.action === a) this.action = null; return true;
  }
  private static readonly spot: Place = { x: 0, y: 0, z: 0, yaw: 0 };
  beginTick(): void { copy(this.prev, this.p); this.prevYaw = this.yaw; this.hurt += 1 / 60; }
  face(yaw: number, rate: number, dt: number): void { this.yaw = turnTo(this.yaw, yaw, rate * dt); }

  /** Set for whoever the game itself leads: says whether a step to there would end over an edge or in racing water. The last word on it, after every lunge, drag and leftover speed. */
  abyss: ((x: number, z: number) => boolean) | null = null;
  /** Ground and air integration with acceleration, gravity, slopes and knock-back. */
  walkMove(wx: number, wz: number, accel: number, dt: number, gravity = 15): void {
    const v = this.vel, g = this.body.grounded, a = accel * (g ? 1 : 0.32) * dt;
    const dx = wx - v.x, dz = wz - v.z, l = Math.hypot(dx, dz);
    if (l > a) { v.x += (dx / l) * a; v.z += (dz / l) * a; } else { v.x = wx; v.z = wz; }
    if (g && v.y <= 0) v.y = -1.2; else v.y = Math.max(v.y - gravity * dt, -26);
    this.body.setSnap(v.y <= 0 && (g || this.airT < 0.05));
    if (this.abyss && g && v.y <= 0) { const sx = v.x + this.push.x, sz = v.z + this.push.z, sp = Math.hypot(sx, sz); if (sp > 0.15) { const d = 0.3 + sp * 0.06; if (this.abyss(this.p.x + (sx / sp) * d, this.p.z + (sz / sp) * d)) v.x = v.z = this.push.x = this.push.z = 0; } }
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
      // (on a rim the middle is already over the drop while the feet still have level ground behind them: that is standing, not sliding)
      if (this.slideT > 0.05 && this.rim(y)) this.slideT = 0;
      if (this.slideT > 0.12) { const n = this.groundN, l = Math.hypot(n.x, n.z) || 1, k = 5.5; v.x = (n.x / l) * k; v.z = (n.z / l) * k; this.body.setSnap(false); this.body.move(v.x * dt, -k * dt, v.z * dt);
        // wedged between the face and something behind: whoever is thrown back again and again there never gets out, so they may walk for a moment
        this.wedged = ((this.p.x - bx) * n.x + (this.p.z - bz) * n.z) / l < k * dt * 0.5 ? this.wedged + dt : 0; if (this.wedged > 0.06) { this.wedged = 0; this.slideT = -0.4; }
      } else if (this.slideT === 0) this.wedged = 0;
    } else { this.airT += dt; this.slideT = 0; }
  }
  dispose(): void { this.body.dispose(); }
}
