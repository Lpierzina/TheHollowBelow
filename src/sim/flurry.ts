import type { Intent } from './actor.ts';
import { BOUT, BOUTS, FIRST, PECK, PECKS } from './bout.ts';
import type { Companion } from './companion.ts';
import { Enemy, type Foe } from './enemy.ts';
import { angDiff, clamp, dist, distXZ, turnTo, yawTo, type Vec3 } from './math.ts';
import { Prowl, WAYS, type Hold, type Opening } from './prowl.ts';
import type { Sim } from './sim.ts';

const none = { windup: 0, active: 9, recover: 0, push: 0 };
WAYS.rune = {
  hold: BOUT * BOUTS - 0.08, beats: Array.from({ length: PECKS * BOUTS }, (_, i) => FIRST + Math.floor(i / PECKS) * BOUT + (i % PECKS) * PECK), again: 6, cost: 16,
  cut: { anim: 'peck', ...none, dmg: 4, poise: 4, sfx: 'peck' }, last: { anim: 'peck', ...none, dmg: 4, poise: 4, sfx: 'peck' }, part: { anim: 'peck', ...none, dmg: 12, poise: 14, push: 1, sfx: 'rune_rake' },
};
/** Where somebody keeps its eyes: height, how far in front of the middle, and how close she can get to them. */
const FACES: Record<string, { h: number; fwd: number; r: number }> = { skitterer: { h: 0.42, fwd: 0.2, r: 0.42 }, stalker: { h: 1.24, fwd: 0.5, r: 0.5 }, crawler: { h: 0.55, fwd: 0.6, r: 0.5 }, goblin: { h: 1.04, fwd: 0.05, r: 0.44 }, raider: { h: 1.04, fwd: 0.05, r: 0.46 }, orc: { h: 1.78, fwd: 0.1, r: 0.52 }, thornshot: { h: 1.4, fwd: 0.05, r: 0.44 }, pothelm: { h: 1.06, fwd: 0.05, r: 0.44 }, warbraid: { h: 1.76, fwd: 0.06, r: 0.48 }, longbow: { h: 1.94, fwd: 0.06, r: 0.48 }, skullmother: { h: 1.62, fwd: 0.06, r: 0.5 }, champion: { h: 1.45, fwd: 0.06, r: 0.48 }, warden: { h: 3.6, fwd: 0.34, r: 0.85 } };
/** Where she goes round the head, seen from the side that is turned away from her partner. */
const TURNS = [0, 1.05, -0.6];

/**
 * How the raven fights beside somebody. She does no great harm, and knows it. She flies in somebody's face, pecks at its eyes, is somewhere else
 * before the paw comes up, and pecks again. Always from the side that turns its back on whoever she is with.
 */
export class Flurry extends Prowl {
  override readonly sits = false; protected override readonly hunts = false;
  /** Whom she means to go for, when she decides for herself. */ want: Foe | null = null;
  private a = 0; private a0 = 0; private from = 0; private turn = 1; private bout = 0; private lift = 0;
  constructor(me: Companion) { super(me, 9); }

  protected override get poised(): boolean { return true; }
  protected override threaten(): void {}
  /** The middle of its face. */
  static face(f: Foe): Vec3 { const q = FACES[f.kind] ?? FACES.goblin; return { x: f.p.x + Math.sin(f.yaw) * q.fwd, y: f.p.y + q.h, z: f.p.z + Math.cos(f.yaw) * q.fwd }; }
  private near(f: Foe, a: number): Vec3 { const q = FACES[f.kind] ?? FACES.goblin, h = Flurry.face(f); return { x: h.x + Math.sin(a) * q.r, y: h.y - 0.24, z: h.z + Math.cos(a) * q.r }; }
  /** Whether there is air to fly in on that side of it. */
  private open(sim: Sim, f: Foe, a: number): boolean { const h = Flurry.face(f), q = FACES[f.kind] ?? FACES.goblin; return sim.phys.cast(h.x, h.y, h.z, Math.sin(a), 0, Math.cos(a), q.r + 0.4) < 0; }
  /** The side of it from which it has to turn its back on her partner; or the one she comes from. With a player it is as far round as can still be seen from where they are. */
  private side(sim: Sim, f: Foe): number {
    const o = sim.hero, mate = o.alive && distXZ(o.p, f.p) < 15, come = yawTo(f.p, this.me.p), away = mate ? yawTo(o.p, f.p) : come, want = sim.actor === this.me ? come + clamp(angDiff(away, come), -1, 1) : away; for (const d of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI]) if (this.open(sim, f, want + d)) return want + d; return come;
  }
  /** Whether she can go for this one from here. */
  can(sim: Sim, f: Foe): boolean {
    const me = this.me; if (this.cd > 0 || this.ride || !me.alive || me.stamina < this.way.cost || !f.alive || f.deaf || f.caught || f.harried || !sim.visible(f) || (f instanceof Enemy && f.state === 'hidden') || dist(f.p, me.p) - f.radius > 9) return false;
    const h = Flurry.face(f); return sim.phys.sees(me.chest(), { x: h.x, y: h.y + 0.1, z: h.z });
  }
  protected override find(sim: Sim, it: Intent): Opening | null {
    const me = this.me; if (sim.actor !== me) { const f = this.want; return f && this.can(sim, f) ? { kind: 'harry', foe: f } : null; }
    let best: Opening | null = null, bs = 1e9;
    for (const f of sim.foes) { if (!f.engaged || !this.can(sim, f)) continue; const d = distXZ(f.p, me.p), off = Math.abs(angDiff(yawTo(me.p, f.p), it.aimYaw)); if (off > (d < 1.5 ? 2.2 : 0.95)) continue; const s = d + off * 4 + (f.uid === sim.lockId ? -8 : 0); if (s < bs) { bs = s; best = { kind: 'harry', foe: f }; } }
    return best;
  }

  protected override mount(sim: Sim, f: Foe, kind: Hold, _it: Intent): void {
    const me = this.me as Companion, w = this.way; this.opening = null; this.a = this.a0 = this.side(sim, f); this.turn = Math.random() < 0.5 ? 1 : -1; this.bout = 0; this.lift = 0; if (me.mode !== 'fly') me.takeOff(sim);
    const time = clamp(dist(me.p, this.near(f, this.a)) / 13, 0.18, 0.62); me.stamina -= w.cost; this.ride = { foe: f, kind, t: 0, on: false, from: { ...me.p }, time, beat: 0, first: 1 }; this.cd = w.again * (f.kind === 'warden' ? 1.9 : 1) * (sim.actor === me ? 1 : 1.3);
    me.action = null; me.begin('swoop', time); me.body.setSnap(false); sim.hintDone('harry'); sim.sfx('wing', me.p, 0.9); sim.sfx('rune_scold', me.p, 1);
  }
  override hold(sim: Sim, it: Intent, dt: number): void {
    const r = this.ride!, f = r.foe, me = this.me as Companion, w = this.way, p = me.p, e = me.extra, x0 = p.x, y0 = p.y, z0 = p.z; if (!sim.foes.includes(f)) { this.cancel(); return; }
    r.t += dt; me.iframes = Math.max(me.iframes, 0.12); me.push.x = me.push.z = 0; me.crouch = false; me.mode = 'fly'; me.airT = 0; me.body.grounded = false; if (!f.alive || f.deaf) { this.leave(sim, it); return; }
    let to: Vec3; const h = Flurry.face(f);
    if (!r.on) { // in under its chin and up into its face
      const u = clamp(r.t / r.time, 0, 1), k = u * u * (3 - 2 * u), g = this.near(f, this.a), far = dist(r.from, g); to = { x: r.from.x + (g.x - r.from.x) * k, y: r.from.y + (g.y - r.from.y) * k - Math.sin(Math.PI * u) * Math.min(0.5, far * 0.08), z: r.from.z + (g.z - r.from.z) * k }; const low = sim.phys.ground(to.x, Math.max(p.y, to.y) + 0.35, to.z, 0.1, 1.4); if (Number.isFinite(low)) to.y = Math.max(to.y, low + 0.14);
      if (u >= 1) { r.on = true; r.t = 0; me.begin('flurry', w.hold); e.rideT = 0; f.harass(sim, me, w.hold + 0.1); if (sim.actor === me) sim.emit({ t: 'rumble', strong: 0.15, weak: 0.5, time: 0.12 }); }
    } else {
      const n = Math.min(BOUTS - 1, Math.floor((r.t + 0.3) / BOUT)); // a third of a second before the next bout she is off to the other side
      if (n > this.bout) { this.bout = n; this.from = this.a; const t = this.a0 + TURNS[n] * this.turn; this.next = this.open(sim, f, t) ? t : this.open(sim, f, this.a0 - TURNS[n] * this.turn) ? this.a0 - TURNS[n] * this.turn : this.a; this.hop = 0; if (f.alive) sim.sfx('wing', p, 0.5); }
      if (this.hop < 1) { this.hop = Math.min(1, this.hop + dt / 0.28); const k = this.hop * this.hop * (3 - 2 * this.hop); this.a = this.from + angDiff(this.next, this.from) * k; this.lift = Math.sin(Math.PI * this.hop) * 0.42; } else this.lift = 0;
      to = this.near(f, this.a); to.y += this.lift + Math.sin(r.t * 17) * 0.025; if (me.action) me.action.t = Math.min(r.t, me.action.dur * 0.999); e.rideT = r.t; f.harass(sim, me, w.hold - r.t + 0.1);
      while (this.ride && r.beat < w.beats.length && r.t >= w.beats[r.beat] && f.alive) { const i = r.beat++; f.extra.jolt = 1; if (i % PECKS === 0) sim.sfx('rune_scold', p, 0.7); this.tear(sim, f, w.cut, 1); if (!this.ride) return; }
    }
    if (!this.fits(sim, f, to, r.on)) { this.leave(sim, it); return; }
    me.body.teleport(to.x, to.y, to.z); me.yaw = turnTo(me.yaw, yawTo(p, h), 22 * dt); me.vel.x = (p.x - x0) / dt; me.vel.y = (p.y - y0) / dt; me.vel.z = (p.z - z0) / dt; me.pitch = me.roll = 0; me.look = h;
    if (this.ride && r.on && (r.t >= w.hold || (sim.actor === me && (it.jump || it.dodge) && r.t > 0.25))) this.leave(sim, it);
  }
  private next = 0; private hop = 1;
  /** Keeps her out of whatever it has backed up against. False when there is no way through to it at all. */
  private fits(sim: Sim, f: Foe, to: Vec3, on: boolean): boolean {
    const p = this.me.p, y = Flurry.face(f).y, o = on ? { x: f.p.x, y, z: f.p.z } : { x: p.x, y: p.y + 0.1, z: p.z }, dx = to.x - o.x, dy = to.y + 0.1 - o.y, dz = to.z - o.z, l = Math.hypot(dx, dy, dz); if (l < 1e-4) return true; const hit = sim.phys.cast(o.x, o.y, o.z, dx / l, dy / l, dz / l, l + 0.3); if (hit < 0) return true; if (!on) return hit > l + 0.1;
    const k = Math.max(0, hit - 0.3) / l; to.x = o.x + dx * k; to.y = o.y + dy * k - 0.1; to.z = o.z + dz * k; return hit > 0.3;
  }
  override cancel(): void { const r = this.ride; if (!r) return; this.ride = null; this.me.extra.rideT = 0; this.me.action = null; r.foe.released(); if (this.me.mode === 'climb') this.me.mode = 'fly'; }
  /** A last rake with both feet, and up and away over its head. */
  override leave(sim: Sim, _it: Intent | null): void {
    const me = this.me as Companion, r = this.ride; if (!r) return; const f = r.foe; this.ride = null; me.extra.rideT = 0; me.action = null; if (r.on && r.t > 0.5 && f.alive && !f.deaf) this.tear(sim, f, this.way.part, 1); f.released(); if (!me.alive) return;
    if (!f.alive) this.cd = Math.min(this.cd, 2.5); me.mode = 'fly'; me.landT = 0.6; me.iframes = 0.6; const a = this.a; me.vel.x = Math.sin(a) * 4.6; me.vel.z = Math.cos(a) * 4.6; me.vel.y = 4.4; sim.sfx('wing', me.p, 0.8);
  }
}
