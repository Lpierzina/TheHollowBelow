import type { Intent } from './actor.ts';
import type { Companion } from './companion.ts';
import { crawls, spot, track } from './crawl.ts';
import type { Foe } from './enemy.ts';
import { angDiff, clamp, dist, distXZ, yawTo, type Vec3 } from './math.ts';
import { Prowl, WAYS, type Hold, type Way } from './prowl.ts';
import type { Sim } from './sim.ts';
import { Warden } from './warden.ts';

const none = { windup: 0, active: 9, recover: 0, push: 0 }, beats = (n: number, from: number, gap: number): number[] => Array.from({ length: n }, (_, i) => from + i * gap);
/** Seconds between two bites; he scratches and bites in turns. */
export const GAP = 0.19;
/** On the ground, round and round somebody of his own size. */
const MAUL: Way = { hold: 1.78, beats: beats(9, 0.06, GAP), again: 5, cost: 16, cut: { anim: 'rage', ...none, dmg: 6, poise: 2, armorBreak: 0.08, sfx: 'claw' }, last: { anim: 'rage', ...none, dmg: 6, poise: 2, armorBreak: 0.08, sfx: 'bite' }, part: { anim: 'rage', ...none, dmg: 10, poise: 20, push: 4, sfx: 'claw' } };
/** All over somebody far too big for him: bites and scratches, eleven of them, and off with a kick. */
export const CRAWL_GAP = 0.23;
WAYS.bristle = { hold: 2.62, beats: beats(11, 0.1, CRAWL_GAP), again: 6, cost: 20, cut: { anim: 'rage', ...none, dmg: 7, poise: 4, armorBreak: 0.08, sfx: 'claw' }, last: { anim: 'rage', ...none, dmg: 7, poise: 4, armorBreak: 0.08, sfx: 'bite' }, part: { anim: 'rage', ...none, dmg: 14, poise: 24, push: 2, sfx: 'claw' } };
/** How far round it he darts from one place to the next, how many blows he deals at each, and how long a dart takes. */
const ROUND = 1.35, EACH = 3, DART = 0.17;
/** How far over a loop he goes before he has had enough, in metres, and the knot he likes to leave from. */
const RUN: Record<string, [number, number]> = { orc: [3.6, 1], warden: [7.4, 2], crawler: [2.6, 0] };
/** On the Warden he would be out of sight for half of a round: there he keeps to the side from which he is watched, hip to shoulder and back, so many metres from bite to bite. Knots: in front, behind. */
const SIDES: Record<string, { front: [number, number]; back: [number, number]; step: number }> = { warden: { front: [4, 9], back: [9, 4], step: 0.52 } };
const P: Vec3 = { x: 0, y: 0, z: 0 }, N: Vec3 = { x: 0, y: 0, z: 0 };

/**
 * How the badger fights beside somebody. He is no hunter: he waits till the other one has knocked the sense out of them, and then he is on them like
 * a landslide. Round the small ones in a storm of claws and teeth; up and over the big ones, biting and scratching all the way, and off again.
 */
export class Fury extends Prowl {
  override readonly sits = false; protected override readonly hunts = false;
  /** Where on the loop he is at every bite, in metres. */ private stops: number[] = [0];
  /** Round the small ones: where he stands, which way round, and how many places he has been at. */ private a0 = 0; private side = 1; private place = 0; private dart = 9; private blocked = 0;
  constructor(me: Companion) { super(me, me.def.fury!.reach); }

  protected override hands(_sim: Sim, f: Foe, gap: number, dy: number): Hold | null {
    const me = this.me; if (this.cd > 0 || !f.dazed || f.stagger < 0.3 || f.caught || f.deaf || !me.body.grounded) return null;
    if (crawls(f.kind)) return me.stamina >= this.way.cost && Math.abs(dy) < 1.6 ? 'crawl' : null; return me.stamina >= MAUL.cost && Math.abs(dy) < 0.8 && gap < 4.2 ? 'maul' : null;
  }
  /** In the world, as it stands and looks now. */
  private place_(f: Foe, s: number, p: Vec3, n: Vec3): void { spot(f.kind, s, p, n); const S = Math.sin(f.yaw), C = Math.cos(f.yaw); for (const v of [p, n]) { const x = v.x, z = v.z; v.x = x * C + z * S; v.z = z * C - x * S; } p.x += f.p.x; p.y += f.p.y; p.z += f.p.z; }
  /** Where he is after so many seconds: from one bite to the next in a scuttle, and for an instant still while his teeth are in it. */
  private gone(t: number): number { const w = this.way.beats, u = (t - w[0]) / CRAWL_GAP, i = Math.floor(u), f = u - i, e = clamp((f - 0.18) / 0.74, 0, 1); const n = clamp(i + e * e * (3 - 2 * e), 0, w.length - 1); const x = this.me.extra, j = Math.min(Math.floor(n), w.length - 2), a = this.stops[j], b = this.stops[j + 1]; x.crawlN = n; x.crawlV = Math.sign(b - a) || 1; return a + (b - a) * (n - j); }

  protected override mount(sim: Sim, f: Foe, kind: Hold, _it: Intent): void {
    const me = this.me, w = kind === 'crawl' ? this.way : MAUL, p = me.p; this.opening = null; let to: Vec3;
    if (kind === 'crawl') { // onto whatever of it is nearest, and from there the way that ends on its back
      const t = track(f.kind), [want, at] = RUN[f.kind], n = w.beats.length - 1, side = SIDES[f.kind]; let bd = 1e9, exit = at, s0 = 0, lo = -1e9, hi = 1e9, run = 0;
      if (side) { const [a, b] = Math.sin(f.yaw) * Math.sin(sim.camYaw) + Math.cos(f.yaw) * Math.cos(sim.camYaw) < 0 ? side.front : side.back; lo = t.at[a]; hi = t.at[b]; if (lo > hi) lo -= t.len; }
      for (const s_ of t.at) for (const s of side ? [s_, s_ - t.len] : [s_]) { if (s < lo - 0.01 || s > hi + 0.01) continue; this.place_(f, s, P, N); const d = Math.hypot(P.x - p.x, (P.y - p.y) * 0.6, P.z - p.z); if (d < bd) { bd = d; s0 = s; } }
      if (!side && sim.actor === me) { let bo = -1e9; t.at.forEach((s, i) => { this.place_(f, s, P, N); const o = -(N.x * Math.sin(sim.camYaw) + N.z * Math.cos(sim.camYaw)) - Math.max(0, 0.9 - (P.y - f.p.y)); if (o > bo) { bo = o; exit = i; } }); } // off towards whoever is watching, not away behind it
      let bs = 1e9; for (const way of [1, -1]) { let d = (((t.at[exit] - s0) * way) % t.len + t.len) % t.len; while (d < want - t.len / 2) d += t.len; if (Math.abs(d - want) < bs) { bs = Math.abs(d - want); run = d * way; } }
      let d = side ? side.step * (hi - s0 > s0 - lo ? 1 : -1) : run / n; this.stops = [s0]; for (let i = 0, s = s0; i < n; i++) { if (s + d > hi + 0.2 || s + d < lo - 0.2) d = -d; this.stops.push((s += d)); }
      this.place_(f, s0, P, N); to = { ...P };
    } else { this.a0 = yawTo(f.p, p); this.side = Math.random() < 0.5 ? 1 : -1; this.place = 0; this.dart = 9; this.blocked = 0; to = this.beside(sim, f, this.a0); }
    const time = clamp(dist(p, to) / 10, 0.16, 0.5); me.stamina -= w.cost; this.ride = { foe: f, kind, t: 0, on: false, from: { ...p }, time, beat: 0, first: 1 }; this.cd = w.again * (f.kind === 'warden' ? 2 : 1) * (sim.actor === me ? 1 : 1.25); /* the boss has to have its turn as well */
    me.action = null; me.begin('rush', time); me.body.setSnap(false); sim.hintDone('rage'); sim.sfx('leap', p, 0.5); sim.sfx('bristle_fury', p, 1);
  }
  /** Beside somebody small, near enough to bite. */
  private by(f: Foe, a: number): Vec3 { const d = f.radius + 0.46; return { x: f.p.x + Math.sin(a) * d, y: f.p.y, z: f.p.z + Math.cos(a) * d }; }
  /** The same with his feet on the floor, which on a slope is not as high there as where the other one stands. */
  private beside(sim: Sim, f: Foe, a: number): Vec3 { const q = this.by(f, a), y = sim.phys.ground(q.x, f.p.y, q.z, 1, 1); if (Number.isFinite(y)) q.y = y + 0.03; return q; }

  override hold(sim: Sim, it: Intent, dt: number): void {
    if (!sim.foes.includes(this.ride!.foe)) { this.cancel(); return; }
    const me = this.me, r = this.ride!, f = r.foe, p = me.p, e = me.extra, crawl = r.kind === 'crawl', w = crawl ? this.way : MAUL, x0 = p.x, y0 = p.y, z0 = p.z; r.t += dt; me.iframes = Math.max(me.iframes, 0.1); me.push.x = me.push.z = 0; me.crouch = false; if (me.action) me.action.t = Math.min(r.t, me.action.dur * 0.999);
    if (!r.on) {
      if (!f.alive || f.deaf) { this.leave(sim, it); return; } const u = clamp(r.t / r.time, 0, 1); let to: Vec3; if (crawl) { this.place_(f, this.stops[0], P, N); to = P; } else to = this.beside(sim, f, this.a0);
      const rise = Math.max(0, to.y - r.from.y), up = 1 - (1 - u) * (1 - u); me.body.teleport(r.from.x + (to.x - r.from.x) * u, r.from.y + (to.y - r.from.y) * (rise ? up : u) + Math.sin(Math.PI * u) * (rise ? 0.3 * (1 - u) : 0.28), r.from.z + (to.z - r.from.z) * u); me.mode = 'air'; me.airT = 0.2; me.body.grounded = false; me.face(yawTo(r.from, f.p), 18, dt);
      me.vel.x = (p.x - x0) / dt; me.vel.y = (p.y - y0) / dt; me.vel.z = (p.z - z0) / dt; if (u >= 1) this.land(sim); return;
    }
    e.rideT = r.t; if (crawl) this.crawl(sim, f, dt); else this.worry(sim, f, dt);
    while (this.ride && r.beat < w.beats.length && r.t >= w.beats[r.beat] && f.alive) { const bite = r.beat % 3 === 2, n = r.beat++; if (n % 4 === 1) sim.sfx('bristle_fury', p, 0.8); if (!crawl) { const s = f.yaw + (n & 1 ? 1.4 : -1.4); f.push.x += Math.sin(s) * 0.8; f.push.z += Math.cos(s) * 0.8; } f.extra.jolt = 1; if (crawl) sim.fx('claw_spark', p, f.kind === 'warden' ? 1 : 0.4, f.kind); this.tear(sim, f, bite ? w.last : w.cut, 1); }
    me.vel.x = (p.x - x0) / dt; me.vel.y = (p.y - y0) / dt; me.vel.z = (p.z - z0) / dt;
    if (this.ride && (r.t >= w.hold || !f.alive || f.deaf || (crawl && f.kind === 'crawler' && f.stagger <= 0.15) || this.blocked > 0.2 || (sim.actor === me && (it.jump || it.dodge) && r.t > 0.25))) this.leave(sim, it);
  }
  private land(sim: Sim): void {
    const me = this.me, r = this.ride!, f = r.foe; r.on = true; r.t = 0; sim.sfx('bite', me.p, 1); sim.noise(me.p, 7, me); if (sim.actor === me) sim.emit({ t: 'rumble', strong: 0.5, weak: 0.5, time: 0.14 });
    if (r.kind === 'crawl') { me.mode = 'climb'; me.action = null; me.extra.ride = 1; me.extra.rideT = 0; me.extra.crawl = me.extra.crawl0 = this.stops[0]; me.extra.crawlN = 0; me.extra.crawlV = Math.sign(this.stops[1] - this.stops[0]); me.extra.crawlD = Math.abs(this.stops[1] - this.stops[0]); sim.sfx('claw_climb', me.p, 0.9); if (f.kind === 'crawler') f.pin(this.way.hold + 0.3); else f.mounted(sim, this.way.hold); return; }
    me.mode = 'ground'; me.body.grounded = true; me.airT = 0; me.body.setSnap(true); me.begin('rage', MAUL.hold); me.extra.rideT = 0; f.pin(MAUL.hold + 0.45); // it does not get its wits back while he is at it
  }
  /** Over the body of it. */
  private crawl(sim: Sim, f: Foe, dt: number): void {
    const me = this.me, r = this.ride!, e = me.extra, s = this.gone(r.t); e.crawl0 = e.crawl; e.crawl = s; this.place_(f, s, P, N); const n = { ...N }, to = { ...P };
    const y = clamp(to.y, f.p.y + 0.4, f.p.y + f.height), d = Math.hypot(to.x - f.p.x, to.z - f.p.z); if (d > 0.05) { const c = sim.phys.cast(f.p.x, y, f.p.z, (to.x - f.p.x) / d, 0, (to.z - f.p.z) / d, d + me.radius); if (c >= 0) { const k = Math.max(0, c - me.radius) / d; to.x = f.p.x + (to.x - f.p.x) * k; to.z = f.p.z + (to.z - f.p.z) * k; } } // it stands against a wall
    const v = { x: to.x - me.p.x, z: to.z - me.p.z }; me.body.teleport(to.x, to.y, to.z); me.body.grounded = false; me.airT = 0; me.mode = 'climb'; if (Math.hypot(v.x, v.z) > 0.01) me.face(Math.atan2(v.x, v.z), 9, dt); this.out = Math.hypot(n.x, n.z) > 0.25 ? Math.atan2(n.x, n.z) : f.yaw + Math.PI;
    if (f.alive && f.stagger <= 0 && !f.action && this.way.hold - r.t > 0.25) f.mounted(sim, this.way.hold - r.t); // its head is clear again: now it tries to get rid of him
  }
  private out = 0;
  protected override off(): number { return this.out; }
  /** Three blows from here, a dart round it, three more from there. */
  private worry(sim: Sim, f: Foe, dt: number): void {
    const me = this.me, r = this.ride!, p = me.p, n = Math.min(2, Math.floor((r.t - MAUL.beats[0] + GAP * 0.45) / (GAP * EACH))); this.dart += dt;
    if (n > this.place) { this.place = n; const ok = (s: number): boolean => { for (const k of [0.5, 1]) { const q = this.by(f, this.a0 + s * ROUND * k); if (!Number.isFinite(sim.phys.ground(q.x, f.p.y, q.z, 0.5, 0.5)) || sim.phys.cast(f.p.x, f.p.y + 0.35, f.p.z, (q.x - f.p.x) / (f.radius + 0.46), 0, (q.z - f.p.z) / (f.radius + 0.46), f.radius + 0.46 + me.radius) >= 0) return false; } return true; }; const s = ok(this.side) ? this.side : ok(-this.side) ? -this.side : 0; if (s) { this.side = s; this.dart = 0; } }
    if (this.dart < DART) this.a0 += this.side * ROUND * (dt / DART);
    const to = this.by(f, this.a0), x = to.x - p.x, z = to.z - p.z, d = Math.hypot(x, z) || 1, v = Math.min(d, 9.5 * dt), bx = p.x, bz = p.z; me.body.setSnap(true); me.body.move((x / d) * v, -6 * dt, (z / d) * v); me.body.grounded = true; me.airT = 0; me.mode = 'ground'; me.vel.y = 0;
    me.face(yawTo(p, f.p), 20, dt); this.blocked = distXZ(p, f.p) > f.radius + 1.3 || !Number.isFinite(sim.phys.ground(p.x, p.y, p.z, 0.3, 0.7)) ? this.blocked + dt : 0; if (v > 0.05 && Math.hypot(p.x - bx, p.z - bz) > 0.04 && Math.random() < 0.4) sim.fx('step_dust', p, 0.6);
  }
  override cancel(): void { const r = this.ride; if (!r) return; const maul = r.kind === 'maul'; super.cancel(); this.me.extra.crawl = 0; if (maul) { this.me.body.setSnap(true); if (this.me.mode === 'air') this.me.mode = 'ground'; } }
  /** Off it with a kick; or one bound back from somebody small. */
  override leave(sim: Sim, it: Intent | null): void {
    const me = this.me, r = this.ride; if (!r) return; const f = r.foe; if (!f.alive) this.cd = Math.min(this.cd, 2); // on to the next
    if (r.kind === 'crawl') { if (!r.on) this.out = yawTo(f.p, me.p); me.action = null; super.leave(sim, it); if (me.alive) sim.sfx('bristle_warn', me.p, 0.7); return; }
    this.ride = null; me.action = null; me.mode = 'ground'; me.body.setSnap(true); me.extra.rideT = 0; if (r.on && f.alive && !f.deaf) this.tear(sim, f, MAUL.part, 1); if (!me.alive) return; me.iframes = 0.5;
    const back = me.yaw + Math.PI, room = [0, 0.5, -0.5, 1, -1].find((a) => { const s = Math.sin(back + a), c = Math.cos(back + a); return sim.phys.cast(me.p.x, me.p.y + 0.3, me.p.z, s, 0, c, 1.9) < 0 && [0.8, 1.6, 2.3].every((d) => Number.isFinite(sim.phys.ground(me.p.x + s * d, me.p.y, me.p.z + c * d, 0.5, 0.6))); });
    if (room !== undefined) { me.begin('hop', 0.42, { dirX: Math.sin(back + room), dirZ: Math.cos(back + room) }); sim.sfx('dodge', me.p, 0.5); }
  }
  /** Whether somebody near by is worth running to: stunned, and he is ready. */
  ready(f: Foe): boolean { return this.cd <= 0 && f.dazed && !f.deaf && !f.caught && f.stagger > (f instanceof Warden ? 0.6 : 0.4); }
  /** The turn from where he is to the way off, for whoever aims the camera. */
  get heading(): number { return angDiff(this.out, this.me.yaw); }
}
