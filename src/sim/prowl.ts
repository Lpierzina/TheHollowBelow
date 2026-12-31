import type { AttackDef } from '../data/heroes.ts';
import type { Intent } from './actor.ts';
import type { Companion } from './companion.ts';
import { Enemy, type Foe } from './enemy.ts';
import { arc, clear, leapDown, type Leap } from './leap.ts';
import { angDiff, clamp, dist, distXZ, yawTo, type Vec3 } from './math.ts';
import type { Sim } from './sim.ts';
import { Warden } from './warden.ts';

/** Where a panther sits on somebody's back: height of its feet above the floor, and distance behind the middle. */
export const SEATS: Record<string, { h: number; back: number }> = { warden: { h: 1.95, back: 1.24 }, orc: { h: 0.32, back: 0.75 } };
/** What it may do to whom at this moment: bring down somebody who does not know, or get onto a broad back. */
export interface Opening { kind: 'takedown' | 'back'; foe: Foe }

/** Seconds of holding on, when the claws tear, and what it does: four rakes, and a kick of both hind legs in parting. */
export const HOLD = 1.62;
export const BEATS = [0.2, 0.55, 0.9, 1.25];
const TEAR: AttackDef = { anim: 'maul', windup: 0, active: 9, recover: 0, dmg: 12, poise: 7, push: 0, sfx: 'swipe_cat' };
const KICK: AttackDef = { anim: 'maul', windup: 0, active: 9, recover: 0, dmg: 20, poise: 34, push: 2.5, sfx: 'pounce' };
/** Seconds until it tries a back again. */
const AGAIN = 7;

/** How the panther hunts: unseen up to its prey and onto it in one leap, or up on the back of whatever is too big for that, and away before it can be caught. */
export class Prowl {
  opening: Opening | null = null; private lookT = 0; cd = 0; private readonly me: Companion;
  /** On somebody's back, or on the way there. */
  ride: { foe: Foe; t: number; on: boolean; from: Vec3; time: number; beat: number; first: number } | null = null;
  constructor(me: Companion) { this.me = me; }

  /** Looks for an opening a few times a second. */
  watch(sim: Sim, it: Intent, dt: number): void {
    this.cd -= dt; this.lookT -= dt; const me = this.me;
    if (this.ride || me.busy || !me.alive || !me.body.grounded) { if (this.lookT < -0.4 || this.ride) this.opening = null; return; }
    if (this.lookT > 0) return; this.lookT = 0.12; this.opening = this.find(sim, it);
  }
  private find(sim: Sim, it: Intent): Opening | null {
    const me = this.me, s = me.def.stalk; if (!s) return null; const mine = sim.actor === me, wish = Math.hypot(it.mx, it.mz), yaw = mine ? it.aimYaw : it.face ?? me.yaw; let best: Opening | null = null, bs = 1e9;
    for (const f of sim.foes) {
      if (!sim.visible(f) || !f.alive) continue; const flat = distXZ(f.p, me.p), gap = flat - f.radius - me.radius, dy = f.p.y - me.p.y; if (gap > s.reach || dy > 1.6 || dy < -5.5) continue;
      const big = f.kind in SEATS, to = yawTo(me.p, f.p), off = Math.min(Math.abs(angDiff(to, yaw)), wish > 0.2 ? Math.abs(angDiff(to, Math.atan2(it.mx, it.mz))) : 9, Math.abs(angDiff(to, me.yaw))); if (off > 1) continue;
      const unaware = f instanceof Enemy && !f.engaged, back = big && this.cd <= 0 && me.stamina >= 16 && gap < 5 && Math.abs(dy) < 2 && (Math.abs(angDiff(yawTo(f.p, me.p), f.yaw)) > (unaware ? 1.2 : 1.75) || f.stagger > 0);
      if (!back && !(unaware && gap > -0.1)) continue; const c = gap + off * 3 + (f.uid === sim.lockId ? -6 : 0); if (c >= bs) continue;
      if (!sim.phys.sees(me.chest(), f instanceof Warden ? { x: f.p.x, y: f.p.y + 2.6, z: f.p.z } : f.chest())) continue; if (!back && !this.onto(sim, f)) continue; bs = c; best = { kind: back ? 'back' : 'takedown', foe: f };
    }
    return best;
  }
  /** The leap that ends on somebody, if nothing is in the way. */
  private onto(sim: Sim, f: Foe): Leap | null {
    const me = this.me, d = distXZ(me.p, f.p) || 1, near = Math.max(0.1, d - f.radius - me.radius * 0.4), k = near / d, to = { x: me.p.x + (f.p.x - me.p.x) * k, y: f.p.y + Math.min(0.35, f.height * 0.3), z: me.p.z + (f.p.z - me.p.z) * k };
    const T = clamp(near / 11.5, 0.2, 0.62), drop = me.p.y - to.y, low = arc(me.p, to, 0.06), l: Leap = drop > 1 ? low : { to, vx: (to.x - me.p.x) / T, vz: (to.z - me.p.z) / T, vy: (to.y - me.p.y) / T + 7.5 * T, t: T };
    return clear(sim.phys, me.p, l, me.radius * 0.7, me.height) ? l : null;
  }
  /** Goes for it. False when there is nothing to go for. */
  spring(sim: Sim, it: Intent): boolean {
    const o = (this.opening = this.find(sim, it)); if (!o) return false; const me = this.me, h = me.def.heavy;
    if (o.kind === 'back') { me.stamina -= 16; this.mount(sim, o.foe); return true; }
    const l = this.onto(sim, o.foe); if (!l) return false; const yaw = Math.atan2(l.vx, l.vz), k: AttackDef = { ...h, windup: 0.14, active: l.t + 0.12, recover: 0.38, lunge: 0, armorBreak: 0.6, range: 1.5, arc: 200 };
    me.attack(k, { dirX: Math.sin(yaw), dirZ: Math.cos(yaw), aimY: o.foe.uid, takedown: true, fly: l }); this.opening = null; return true;
  }

  // ---- on the back of the big ones
  private mount(sim: Sim, f: Foe): void {
    const me = this.me; me.action = null; this.opening = null; const d = dist(me.p, this.seat(f)); this.ride = { foe: f, t: 0, on: false, from: { ...me.p }, time: clamp(d / 11, 0.24, 0.5), beat: 0, first: f.engaged ? 1 : 1.8 };
    this.cd = AGAIN * (sim.actor === me ? 1 : 1.9); me.body.setSnap(false); sim.sfx('leap', me.p, 0.8); sim.sfx('pounce', me.p, 0.7); sim.hintDone('spring');
  }
  seat(f: Foe): Vec3 { const q = SEATS[f.kind]; return { x: f.p.x - Math.sin(f.yaw) * q.back, y: f.p.y + q.h, z: f.p.z - Math.cos(f.yaw) * q.back }; }
  /** One tick of it. */
  hold(sim: Sim, it: Intent, dt: number): void {
    const me = this.me, r = this.ride!, f = r.foe, to = this.seat(f), p = me.p, x0 = p.x, y0 = p.y, z0 = p.z, e = me.extra; r.t += dt; me.iframes = Math.max(me.iframes, 0.1); me.push.x = me.push.z = 0; me.crouch = false; me.airT = 0; me.body.grounded = false;
    if (!r.on) { // in the air, homing on the back as it turns
      const u = clamp(r.t / r.time, 0, 1), h = Math.max(0.25, 0.55 - (to.y - r.from.y) * 0.15), x = r.from.x + (to.x - r.from.x) * u, z = r.from.z + (to.z - r.from.z) * u, y = r.from.y + (to.y - r.from.y) * (1 - (1 - u) * (1 - u)) + Math.sin(Math.PI * u) * h * (1 - u);
      me.body.teleport(x, y, z); me.mode = 'air'; me.face(f.yaw + clamp(angDiff(yawTo(p, f.p), f.yaw), -1.6, 1.6) * (1 - u * u), 16, dt); if (u >= 1) { r.on = true; r.t = 0; me.mode = 'climb'; me.yaw = f.yaw; e.ride = 1; e.rideT = 0; sim.sfx('claw_climb', p, 1); if (sim.actor === me) sim.emit({ t: 'rumble', strong: 0.4, weak: 0.5, time: 0.14 }); f.mounted(sim, HOLD); }
    } else {
      me.body.teleport(to.x, to.y, to.z); me.mode = 'climb'; me.yaw = f.yaw; e.rideT = r.t;
      while (r.beat < BEATS.length && r.t >= BEATS[r.beat]) { this.tear(sim, f, TEAR, r.beat ? 1 : r.first); r.beat++; if (!this.ride) return; }
    }
    me.vel.x = (p.x - x0) / dt; me.vel.y = (p.y - y0) / dt; me.vel.z = (p.z - z0) / dt;
    if (r.on && (r.t >= HOLD || !f.alive || f.deaf || ((it.jump || it.dodge) && r.t > 0.25))) this.leave(sim, it);
  }
  private tear(sim: Sim, f: Foe, k: AttackDef, mult: number): void {
    const me = this.me; if (!f.alive) return; const a = { name: 'maul', t: 0, dur: 1, hits: new Set<never>(), fired: true, dirX: Math.sin(me.yaw), dirZ: Math.cos(me.yaw), aimY: f.uid, beat: 0, mult };
    sim.sfx(k.sfx, me.p, 0.9); sim.rend(me, f, k, a);
  }
  /** Off again with a kick, as far away as one bound carries it. */
  leave(sim: Sim, it: Intent | null): void {
    const me = this.me, r = this.ride; if (!r) return; const f = r.foe, was = r.on && r.t > 0.2; this.ride = null; me.extra.ride = 0; me.extra.rideT = 0; me.mode = 'air'; me.airT = 0.1; me.body.setSnap(false);
    if (was && f.alive && !f.deaf) this.tear(sim, f, KICK, 1); f.dismounted();
    const wish = it ? Math.hypot(it.mx, it.mz) : 0, away = wish > 0.4 ? Math.atan2(it!.mx, it!.mz) : f.yaw + Math.PI, off = angDiff(away, f.yaw + Math.PI), yaw = f.yaw + Math.PI + clamp(off, -1.7, 1.7), p = me.p; me.iframes = 0.65;
    const l = leapDown(sim.phys, sim.nav, p, Math.sin(yaw), Math.cos(yaw), me.radius, me.height, 6, -0.4, [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3], 0.55, 0, 4.2);
    if (l) { me.vel.x = l.vx; me.vel.y = l.vy; me.vel.z = l.vz; me.aloft(l); } else { me.vel.x = Math.sin(yaw) * 3; me.vel.z = Math.cos(yaw) * 3; me.vel.y = 2.4; }
    sim.sfx('leap', p, 0.7);
  }
}
