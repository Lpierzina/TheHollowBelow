import type { AttackDef } from '../data/heroes.ts';
import type { Intent } from './actor.ts';
import type { Companion } from './companion.ts';
import type { Hero } from './hero.ts';
import { Enemy, type Foe } from './enemy.ts';
import { arc, clear, leapDown, type Leap } from './leap.ts';
import { angDiff, clamp, damp, dist, distXZ, yawTo, type Vec3 } from './math.ts';
import type { Sim } from './sim.ts';
import { Warden } from './warden.ts';

/** The ones big enough to be ridden, and where a rider's feet are on their backs: height above the floor, and distance behind the middle. */
export const SEATS: Record<string, Record<string, { h: number; back: number }>> = {
  onyx: { warden: { h: 1.95, back: 1.24 }, orc: { h: 0.32, back: 0.75 }, warbraid: { h: 0.28, back: 0.66 }, longbow: { h: 0.3, back: 0.66 }, skullmother: { h: 0.16, back: 0.62 }, champion: { h: 0.08, back: 0.66 } },
  nyra: { warden: { h: 1.7, back: 1.2 }, orc: { h: 0.5, back: 0.64 }, warbraid: { h: 0.42, back: 0.5 }, longbow: { h: 0.46, back: 0.54 }, skullmother: { h: 0.3, back: 0.46 }, champion: { h: 0.2, back: 0.5 } },
};
export const big = (kind: string): boolean => kind in SEATS.onyx;
/** What it may do to whom at this moment: bring down somebody who does not know, get onto a broad back, drag off somebody small, hang on to an arm, tear into somebody stunned, round it or all over it, or fly in its face. */
export type Hold = 'back' | 'drag' | 'arm' | 'maul' | 'crawl' | 'harry';
export interface Opening { kind: 'takedown' | Hold; foe: Foe }
/** Somebody who has been leapt at: on the way there, and then held on to. */
export interface Ride { foe: Foe; kind: Hold; t: number; on: boolean; from: Vec3; time: number; beat: number; first: number }

const none = { windup: 0, active: 9, recover: 0 };
/** Seconds of holding on, the moments that hurt, and what they do; what parting does; and seconds until the next try. */
export interface Way { hold: number; beats: number[]; cut: AttackDef; last: AttackDef; part: AttackDef; again: number; cost: number }
export const WAYS: Record<string, Way> = {
  // four rakes, and a kick of both hind legs in parting
  onyx: { hold: 1.62, beats: [0.2, 0.55, 0.9, 1.25], again: 7, cost: 16, cut: { anim: 'maul', ...none, dmg: 15, poise: 8, push: 0, sfx: 'swipe_cat' }, last: { anim: 'maul', ...none, dmg: 15, poise: 8, push: 0, sfx: 'swipe_cat' }, part: { anim: 'maul', ...none, dmg: 25, poise: 42, push: 2.5, sfx: 'pounce' } },
  // both blades with the landing, right, left, both once more, and over backwards
  nyra: { hold: 1.5, beats: [0.05, 0.52, 0.86, 1.24], again: 8, cost: 22, cut: { anim: 'maul', ...none, dmg: 17, poise: 10, push: 0, sfx: 'swing_dagger' }, last: { anim: 'maul', ...none, dmg: 33, poise: 34, push: 0, armorBreak: 0.2, sfx: 'swing_heavy' }, part: { anim: 'maul', ...none, dmg: 9, poise: 18, push: 2, sfx: 'swing_dagger' } },
};

/** Small and soft enough to go down in one pounce. */
export const frail = (f: Enemy): boolean => f.radius < 0.6 && !f.def.armor && !big(f.kind);

/**
 * How the panther hunts: unseen up to its prey and onto it in one leap, or up on the back of whatever is too big for that, and away before it can
 * be caught. Her partner has learned the second part of it from her, and does it while she holds their eye.
 */
export class Prowl {
  /** Whether it goes up onto their backs. */ readonly sits: boolean = true; /** Whether it takes those who have not seen it. */ protected readonly hunts: boolean = true;
  opening: Opening | null = null; private lookT = 0; private growlT = 1.2; private growls = 0; cd = 0; protected readonly me: Companion | Hero; protected readonly way: Way; private readonly reach: number;
  /** Only the big ones, and only those that mind the partner. */ private readonly duo: boolean;
  /** On somebody's back, or on the way there. */
  ride: Ride | null = null;
  constructor(me: Companion | Hero, reach: number, duo = false) { this.me = me; this.reach = reach; this.duo = duo; this.way = WAYS[me.def.id]; }

  /** Whether it has whatever it needs under its feet. */ protected get poised(): boolean { return this.me.body.grounded; }
  /** Looks for an opening a few times a second. */
  watch(sim: Sim, it: Intent, dt: number): void {
    this.cd -= dt; this.lookT -= dt; const me = this.me; if (!this.duo) this.threaten(sim, dt);
    if (this.ride || me.busy || !me.alive || !this.poised) { if (this.lookT < -0.4 || this.ride) this.opening = null; return; }
    if (this.lookT > 0) return; this.lookT = 0.12; this.opening = this.find(sim, it);
  }
  /** Lips back and a growl from deep down, as long as somebody who has seen her is in front of her and nothing else is going on. */
  protected threaten(sim: Sim, dt: number): void {
    const me = this.me, e = me.extra; this.growlT -= dt; const at = me.alive && !me.busy && !this.ride && !me.sneak ? sim.foes.find((f) => f.alive && f.engaged && distXZ(f.p, me.p) - f.radius < 9 && Math.abs(f.p.y - me.p.y) < 4 && Math.abs(angDiff(yawTo(me.p, f.p), me.yaw)) < 1.5) : undefined;
    e.snarl = damp(e.snarl ?? 0, at ? 1 : 0, at ? 7 : 2.5, dt); if (!at) { this.growlT = Math.max(this.growlT, 0.35); return; }
    if (this.growlT > 0) return; this.growlT = 5.2 + 1.3 * (this.growls++ % 3); sim.sfx(this.sits ? 'onyx_growl' : this.hunts ? 'fen_growl' : 'bristle_growl', me.p, sim.actor === me ? 1 : 0.75);
  }
  /** Whether it can take hold of somebody from here, and how. */
  protected hands(sim: Sim, f: Foe, gap: number, dy: number, unaware: boolean): Hold | null {
    const me = this.me; return big(f.kind) && this.cd <= 0 && me.stamina >= this.way.cost && gap < 5 && Math.abs(dy) < 2 && (Math.abs(angDiff(yawTo(f.p, me.p), f.yaw)) > (unaware ? 1.2 : this.duo ? 1.35 : 1.75) || f.stagger > 0) ? 'back' : null;
  }
  protected find(sim: Sim, it: Intent): Opening | null {
    const me = this.me, mine = sim.actor === me, wish = Math.hypot(it.mx, it.mz), yaw = mine ? it.aimYaw : it.face ?? me.yaw; let best: Opening | null = null, bs = 1e9;
    for (const f of sim.foes) {
      if (!sim.visible(f) || !f.alive || (f instanceof Enemy && f.deaf) || (this.duo && !this.busyWith(sim, f)) || this.taken(sim, f)) continue; const flat = distXZ(f.p, me.p), gap = flat - f.radius - me.radius, dy = f.p.y - me.p.y; if (gap > this.reach || dy > 1.6 || dy < -5.5) continue;
      const to = yawTo(me.p, f.p), off = Math.min(Math.abs(angDiff(to, yaw)), wish > 0.2 ? Math.abs(angDiff(to, Math.atan2(it.mx, it.mz))) : 9, Math.abs(angDiff(to, me.yaw))); if (off > 1) continue;
      const unaware = f instanceof Enemy && !f.engaged, hold = this.hands(sim, f, gap, dy, unaware);
      if (!hold && (this.duo || !this.hunts || !(unaware && gap > -0.1))) continue; const c = gap + off * 3 + (f.uid === sim.lockId ? -6 : 0); if (c >= bs) continue;
      if (!sim.phys.sees(me.chest(), f instanceof Warden ? { x: f.p.x, y: f.p.y + 2.6, z: f.p.z } : f.chest())) continue; if (!hold && !this.onto(sim, f)) continue; bs = c; best = { kind: hold ?? 'takedown', foe: f };
    }
    return best;
  }
  /** Its eyes are on the partner, and on nobody else. */
  busyWith(sim: Sim, f: Foe): boolean { const o = this.me === sim.hero ? sim.comp : sim.hero; return big(f.kind) && f.engaged && !f.deaf && f.target === o && o.alive; }
  private taken(sim: Sim, f: Foe): boolean { return sim.party.some((a) => a !== this.me && (a as Companion | Hero).prowl?.ride?.foe === f); }
  /** The leap that ends on somebody, if nothing is in the way. */
  private onto(sim: Sim, f: Foe): Leap | null {
    const me = this.me, d = distXZ(me.p, f.p) || 1, near = Math.max(0.1, d - f.radius - me.radius * 0.4), k = near / d, to = { x: me.p.x + (f.p.x - me.p.x) * k, y: f.p.y + Math.min(0.35, f.height * 0.3), z: me.p.z + (f.p.z - me.p.z) * k };
    const T = clamp(near / 11.5, 0.2, 0.62), drop = me.p.y - to.y, low = arc(me.p, to, 0.06), l: Leap = drop > 1 ? low : { to, vx: (to.x - me.p.x) / T, vz: (to.z - me.p.z) / T, vy: (to.y - me.p.y) / T + 7.5 * T, t: T };
    return clear(sim.phys, me.p, l, me.radius * 0.7, me.height) ? l : null;
  }
  /** Goes for it. False when there is nothing to go for. */
  spring(sim: Sim, it: Intent): boolean {
    const o = (this.opening = this.find(sim, it)); if (!o) return false; const me = this.me as Companion, h = me.def.heavy;
    if (o.kind !== 'takedown') { this.mount(sim, o.foe, o.kind, it); return true; }
    const l = this.onto(sim, o.foe); if (!l) return false; const yaw = Math.atan2(l.vx, l.vz), k: AttackDef = { ...h, windup: 0.14, active: l.t + 0.12, recover: 0.38, lunge: 0, armorBreak: 0.6, range: 1.5, arc: 200 };
    me.attack(k, { dirX: Math.sin(yaw), dirZ: Math.cos(yaw), aimY: o.foe.uid, takedown: true, fly: l }); this.opening = null; return true;
  }

  // ---- on the back of the big ones
  protected mount(sim: Sim, f: Foe, kind: Hold, _it: Intent): void {
    const me = this.me, d = dist(me.p, this.seat(f)), time = clamp(d / 11, 0.24, 0.5); me.stamina -= this.way.cost; me.action = null; this.opening = null; this.ride = { foe: f, kind, t: 0, on: false, from: { ...me.p }, time, beat: 0, first: f.engaged ? 1 : 1.8 };
    this.cd = this.way.again * (sim.actor === me ? 1 : 1.9); me.body.setSnap(false); sim.hintDone(this.duo ? 'duo' : 'spring');
    if (this.duo) { me.guarding = false; me.begin('leap_on', time); sim.sfx('jump', me.p, 0.8); sim.sfx('swing_heavy', me.p, 0.5); } else { sim.sfx('leap', me.p, 0.8); sim.sfx('pounce', me.p, 0.7); }
  }
  /** Lets go at once, without a leap: somebody has moved the rider elsewhere. */
  cancel(): void { const r = this.ride; if (!r) return; this.ride = null; this.me.extra.ride = this.me.extra.rideT = 0; r.foe.dismounted(); if (this.me.mode === 'climb') this.me.mode = 'air'; this.me.action = null; }
  seat(f: Foe): Vec3 { const q = SEATS[this.me.def.id][f.kind]; return { x: f.p.x - Math.sin(f.yaw) * q.back, y: f.p.y + q.h, z: f.p.z - Math.cos(f.yaw) * q.back }; }
  /** One tick of it. */
  hold(sim: Sim, it: Intent, dt: number): void {
    if (!sim.foes.includes(this.ride!.foe)) { this.cancel(); return; } // gone from the world, and its body with it
    const me = this.me, w = this.way, r = this.ride!, f = r.foe, to = this.seat(f), p = me.p, x0 = p.x, y0 = p.y, z0 = p.z, e = me.extra; r.t += dt; me.iframes = Math.max(me.iframes, 0.1); me.push.x = me.push.z = 0; me.crouch = false; me.airT = 0; me.body.grounded = false;
    if (!r.on) { // in the air, homing on the back as it turns
      const u = clamp(r.t / r.time, 0, 1), h = Math.max(0.25, 0.55 - (to.y - r.from.y) * 0.15), x = r.from.x + (to.x - r.from.x) * u, z = r.from.z + (to.z - r.from.z) * u, y = r.from.y + (to.y - r.from.y) * (1 - (1 - u) * (1 - u)) + Math.sin(Math.PI * u) * h * (1 - u);
      me.body.teleport(x, y, z); me.mode = 'air'; me.face(f.yaw + clamp(angDiff(yawTo(p, f.p), f.yaw), -1.6, 1.6) * (1 - u * u), 16, dt); if (u >= 1) { r.on = true; r.t = 0; me.mode = 'climb'; me.yaw = f.yaw; e.ride = 1; e.rideT = 0; if (this.duo) { me.begin('stab_on', w.hold); sim.sfx('mantle', p, 0.8); } else sim.sfx('claw_climb', p, 1); if (sim.actor === me) sim.emit({ t: 'rumble', strong: 0.4, weak: 0.5, time: 0.14 }); f.mounted(sim, w.hold); }
    } else {
      me.body.teleport(to.x, to.y, to.z); me.mode = 'climb'; me.yaw = f.yaw; e.rideT = r.t;
      while (r.beat < w.beats.length && r.t >= w.beats[r.beat]) { this.tear(sim, f, r.beat === w.beats.length - 1 ? w.last : w.cut, r.beat ? 1 : r.first); r.beat++; if (!this.ride) return; }
    }
    me.vel.x = (p.x - x0) / dt; me.vel.y = (p.y - y0) / dt; me.vel.z = (p.z - z0) / dt;
    if (this.duo && me.action) me.action.t = Math.min(r.t, me.action.dur * 0.999);
    if (r.on && (r.t >= w.hold || !f.alive || f.deaf || ((it.jump || it.dodge) && r.t > 0.25))) this.leave(sim, it);
  }
  protected tear(sim: Sim, f: Foe, k: AttackDef, mult: number): void {
    const me = this.me; if (!f.alive) return; const a = { name: 'maul', t: 0, dur: 1, hits: new Set<never>(), fired: true, dirX: Math.sin(me.yaw), dirZ: Math.cos(me.yaw), aimY: f.uid, beat: 0, mult };
    sim.sfx(k.sfx, me.p, 0.9); sim.rend(me, f, k, a);
  }
  /** Which way it springs off when nobody says: behind whoever it was on. */
  protected off(f: Foe): number { return f.yaw + Math.PI; }
  /** Off again with a kick, as far away as one bound carries it. */
  leave(sim: Sim, it: Intent | null): void {
    const me = this.me, r = this.ride; if (!r) return; const f = r.foe, was = r.on && r.t > 0.2; this.ride = null; me.extra.ride = 0; me.extra.rideT = 0; me.mode = 'air'; me.airT = 0.1; me.body.setSnap(false);
    if (was && f.alive && !f.deaf) this.tear(sim, f, this.way.part, 1); f.dismounted();
    const wish = it ? Math.hypot(it.mx, it.mz) : 0, back = this.off(f), away = wish > 0.4 ? Math.atan2(it!.mx, it!.mz) : back, yaw = back + clamp(angDiff(away, back), -1.7, 1.7), p = me.p; me.iframes = 0.65;
    const l = leapDown(sim.phys, sim.nav, p, Math.sin(yaw), Math.cos(yaw), me.radius, me.height, 6, -0.6, [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3], this.duo ? 0.8 : 0.55, 0, 4.2, this.duo ? 'human' : 'small');
    if (this.duo) me.action = null; if (l) { me.vel.x = l.vx; me.vel.y = l.vy; me.vel.z = l.vz; me.aloft(l); } else { me.vel.x = Math.sin(yaw) * 3; me.vel.z = Math.cos(yaw) * 3; me.vel.y = 2.4; }
    if (this.duo) { sim.sfx('jump', p, 0.8); return; }
    sim.sfx('leap', p, 0.7);
  }
}
