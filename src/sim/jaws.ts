import type { Intent } from './actor.ts';
import type { Companion } from './companion.ts';
import { Enemy, type Foe } from './enemy.ts';
import { rim } from './leap.ts';
import { angDiff, clamp, distXZ, yawTo, type Vec3 } from './math.ts';
import { big, frail, Prowl, type Hold, type Way } from './prowl.ts';
import type { Sim } from './sim.ts';

/** How far ahead of his middle his teeth are with the neck stretched out. */
export const TEETH = 0.86;
/** The same with his weight thrown back on his haunches. */
const BRACED = 0.52;
/** The arm that carries the weapon, where he hangs on to it: metres to the right of its middle and ahead of it; and which way he pulls from there. */
export const ARMS: Record<string, { right: number; ahead: number; pull: [number, number] }> = { orc: { right: 0.76, ahead: 0.48, pull: [0.98, 0.18] }, warbraid: { right: 0.62, ahead: 0.3, pull: [0.98, 0.18] }, longbow: { right: 0.66, ahead: 0.36, pull: [0.98, 0.18] }, skullmother: { right: 0.58, ahead: 0.3, pull: [0.98, 0.18] }, champion: { right: 0.58, ahead: 0.3, pull: [0.98, 0.18] }, warden: { right: 1.74, ahead: 0.82, pull: [1, 0.05] } };
/** From the neck he has it by to the middle of its body, and whether it hangs there face down with its head to him, or on its back. */
const HANG: Record<string, [number, number]> = { goblin: [0.32, 0], raider: [0.32, 0], thornshot: [0.4, 0], pothelm: [0.3, 0], stalker: [0.66, Math.PI], skitterer: [0.1, Math.PI] };
/** Shakes a second, and how far the prey swings behind the head that shakes it. */
export const SHAKES = 3.1;
export const swing = (t: number, lag = 0): number => Math.sin(Math.max(0, t) * SHAKES * 6.2832 - lag) * clamp(t / 0.14, 0, 1);

const none = { windup: 0, active: 9, recover: 0, push: 0 };
const DRAG: Way = { hold: 1.8, beats: [0.1, 0.42, 0.74, 1.06, 1.38, 1.68], again: 5, cost: 16, cut: { anim: 'worry', ...none, dmg: 9, poise: 4, sfx: 'bite' }, last: { anim: 'worry', ...none, dmg: 9, poise: 4, sfx: 'bite' }, part: { anim: 'worry', ...none, dmg: 12, poise: 20, sfx: 'pounce' } };
const ARM: Way = { hold: 2.7, beats: [0.06, 0.78, 1.5, 2.2], again: 9, cost: 20, cut: { anim: 'worry', ...none, dmg: 8, poise: 6, sfx: 'bite' }, last: { anim: 'worry', ...none, dmg: 8, poise: 6, sfx: 'bite' }, part: { anim: 'worry', ...none, dmg: 10, poise: 16, sfx: 'bite' } };

/**
 * How the wolf fights beside somebody: whatever is small he takes by the neck, hauls it away from his partner and shakes it till it hangs limp;
 * whatever is too big for that he takes by the arm that holds the weapon, and hangs on to it while the blows of the other one fall. Then he is gone.
 */
export class Jaws extends Prowl {
  /** Which way he is hauling, and seconds until he looks round for a better one. */ private way_ = 0; private wayT = 0; private room = 0; private slip = 0; private dustT = 0; private angle = 0;
  override readonly sits = false;
  constructor(me: Companion) { super(me, me.def.stalk!.reach); }
  private of(kind: Hold): Way { return kind === 'drag' ? DRAG : ARM; }

  protected override hands(sim: Sim, f: Foe, gap: number, dy: number, unaware: boolean): Hold | null {
    const me = this.me; if (unaware || this.cd > 0 || f.caught || f.deaf || f.action?.name === 'emerge' || !me.body.grounded) return null;
    if (big(f.kind)) return f.stagger <= 0 && me.stamina >= ARM.cost && gap < 4.2 && Math.abs(dy) < 1.1 && this.spot(sim, f) ? 'arm' : null;
    return f instanceof Enemy && frail(f) && me.stamina >= DRAG.cost && gap < 3.2 && Math.abs(dy) < 0.7 ? 'drag' : null;
  }
  /** Where he stands with the arm in his teeth: floor under him, and nothing between. */
  private spot(sim: Sim, f: Foe): Vec3 | null {
    const q = ARMS[f.kind], s = Math.sin(f.yaw), c = Math.cos(f.yaw), ph = sim.phys;
    for (const a of this.ride?.on ? [this.angle] : [0, 0.45, -0.45, 0.9, -0.9]) {
      const u = -q.pull[0] * Math.cos(a) + q.pull[1] * Math.sin(a), v = q.pull[1] * Math.cos(a) + q.pull[0] * Math.sin(a), lx = -q.right + u * BRACED, lz = q.ahead + v * BRACED, x = f.p.x + lx * c + lz * s, z = f.p.z - lx * s + lz * c, d = Math.hypot(x - f.p.x, z - f.p.z);
      const y = ph.ground(x, f.p.y, z, 0.6, 0.6); if (!Number.isFinite(y)) { if (this.ride?.on) return { x, y: this.me.p.y, z }; continue; }
      if (!this.ride?.on && ph.cast(f.p.x, f.p.y + 0.6, f.p.z, (x - f.p.x) / d, 0, (z - f.p.z) / d, d + this.me.radius) >= 0) continue; this.angle = a; return { x, y, z };
    }
    return null;
  }
  /** How far it goes on that way from a point before a wall or an edge, up to `far`. */
  private open(sim: Sim, p: Vec3, yaw: number, far: number): number {
    const x = Math.sin(yaw), z = Math.cos(yaw), w = sim.phys.cast(p.x, p.y + 0.5, p.z, x, 0, z, far + 0.5), to = w < 0 ? far : Math.max(0, w - 0.5); let y = p.y;
    for (let d = 0.5; d <= to; d += 0.5) { const g = sim.phys.ground(p.x + x * d, y, p.z + z * d, 0.5, 0.6); if (!Number.isFinite(g)) return Math.max(0, d - 0.8); y = g; } return to;
  }
  /** The way with the most room, as near to the wanted one as may be. */
  private best(sim: Sim, p: Vec3, want: number, far: number, turns: readonly number[]): [number, number] {
    let yaw = want, room = 0, bs = -9; for (const a of turns) { const d = this.open(sim, p, want + a, far), s = d - Math.abs(a) * far * 0.22; if (s > bs) { bs = s; yaw = want + a; room = d; } } return [yaw, room];
  }
  /** Away from the partner, if there is one about; else wherever his own stick points, or simply backwards. */
  private wish(sim: Sim, it: Intent | null, f: Foe): number {
    const me = this.me, o = me === sim.hero ? sim.comp : sim.hero; if (it && sim.actor === me && Math.hypot(it.mx, it.mz) > 0.4) return Math.atan2(it.mx, it.mz);
    return o.alive && distXZ(o.p, f.p) < 12 ? yawTo(o.p, f.p) : yawTo(f.p, me.p);
  }

  protected override mount(sim: Sim, f: Foe, kind: Hold, it: Intent): void {
    const me = this.me, w = this.of(kind); if (kind === 'drag') { [this.way_, this.room] = this.best(sim, f.p, this.wish(sim, it, f), 5, [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7, 2.3, -2.3, 3]); this.wayT = 0.5; }
    const to = kind === 'arm' ? this.spot(sim, f)! : this.near(f), a0 = yawTo(f.p, me.p), r0 = distXZ(f.p, me.p), len = Math.hypot(distXZ(f.p, to) - r0, Math.abs(angDiff(yawTo(f.p, to), a0)) * Math.max(r0, 1)), time = clamp(len / 10.5, 0.17, 0.55);
    me.stamina -= w.cost; this.opening = null; this.ride = { foe: f, kind, t: 0, on: false, from: { ...me.p }, time, beat: 0, first: 1 }; this.cd = w.again * (sim.actor === me ? 1 : 1.5); this.slip = 0;
    me.begin('seize', time); me.body.setSnap(false); sim.hintDone(kind === 'arm' ? 'arm' : 'drag'); sim.sfx('leap', me.p, 0.5); sim.sfx('pounce', me.p, 0.6);
  }
  /** Before somebody small, on the side he comes from. */
  private near(f: Foe): Vec3 { const a = yawTo(f.p, this.ride?.from ?? this.me.p), d = TEETH + f.radius * 0.35; return { x: f.p.x + Math.sin(a) * d, y: f.p.y, z: f.p.z + Math.cos(a) * d }; }

  override hold(sim: Sim, it: Intent, dt: number): void {
    if (!sim.foes.includes(this.ride!.foe)) { this.cancel(); return; } // gone from the world, and its body with it
    const me = this.me, r = this.ride!, f = r.foe, p = me.p, w = this.of(r.kind), x0 = p.x, y0 = p.y, z0 = p.z; r.t += dt; me.iframes = Math.max(me.iframes, 0.1); me.push.x = me.push.z = 0; me.crouch = false; if (me.action) me.action.t = Math.min(r.t, me.action.dur * 0.999);
    if (!r.on) {
      const to = r.kind === 'arm' ? this.spot(sim, f) : this.near(f); if (!f.alive || f.deaf || !to) { this.leave(sim, it); return; }
      // in one bound, round its body and not through it
      const u = clamp(r.t / r.time, 0, 1), a0 = yawTo(f.p, r.from), a = a0 + angDiff(yawTo(f.p, to), a0) * u, d0 = distXZ(f.p, r.from), d1 = distXZ(f.p, to), d = Math.max(d0 + (d1 - d0) * u, Math.min(d0, d1, f.radius + me.radius + 0.1)), s = u * u * (3 - 2 * u);
      me.body.teleport(f.p.x + Math.sin(a) * d, r.from.y + (to.y - r.from.y) * s + Math.sin(Math.PI * u) * Math.min(0.42, r.time), f.p.z + Math.cos(a) * d); me.mode = 'air'; me.airT = 0.2; me.face(r.kind === 'arm' ? this.bite(f) : yawTo(p, f.p), 18, dt);
      me.vel.x = (p.x - x0) / dt; me.vel.y = (p.y - y0) / dt; me.vel.z = (p.z - z0) / dt; if (u >= 1) this.close(sim); return;
    }
    if (!f.alive || f.deaf || f.caught?.by !== me) { this.leave(sim, it); return; } me.extra.rideT = r.t; me.extra.high = f.kind === 'warden' ? 1 : 0;
    if (r.kind === 'arm') this.hang(sim, f, dt); else this.haul(sim, it, f, dt);
    while (this.ride && r.beat < w.beats.length && r.t >= w.beats[r.beat]) { r.beat++; if (r.kind === 'drag' && f.hp < 2) { sim.sfx('bite', me.p, 0.7); sim.fx('hit', f.chest(), 0.6, f.kind); } else this.tear(sim, f, w.cut, 1); } // whatever is left of it goes with the last jerk
    if (this.ride && (r.t >= w.hold || !f.alive || this.slip > 0.16 || (sim.actor === me && (it.jump || it.dodge) && r.t > 0.25))) this.leave(sim, it);
  }
  /** His teeth have met. */
  private close(sim: Sim): void {
    const me = this.me, r = this.ride!, f = r.foe, w = this.of(r.kind); r.on = true; r.t = 0; me.mode = 'ground'; me.airT = 0; me.body.grounded = true; me.body.setSnap(true); me.vel.x = me.vel.y = me.vel.z = 0; me.begin(r.kind === 'arm' ? 'grip' : 'drag', w.hold); f.seize(sim, me, r.kind === 'arm' ? 'arm' : 'drag', w.hold);
    sim.sfx('bite', me.p, 1); sim.sfx(r.kind === 'arm' ? 'fen_tug' : 'fen_worry', me.p, 1); sim.noise(me.p, 5, me); if (sim.actor === me) sim.emit({ t: 'rumble', strong: 0.5, weak: 0.4, time: 0.14 });
  }
  /** The way his nose points with the arm in his teeth. */
  private bite(f: Foe): number { const q = ARMS[f.kind], a = this.angle; return f.yaw + Math.atan2(q.pull[0] * Math.cos(a) - q.pull[1] * Math.sin(a), -q.pull[1] * Math.cos(a) - q.pull[0] * Math.sin(a)); }
  /** All four paws braced, hanging on. */
  private hang(sim: Sim, f: Foe, dt: number): void {
    const me = this.me, to = this.spot(sim, f) ?? me.p, k = 1 - Math.exp(-16 * dt), p = me.p, x = p.x, z = p.z; me.body.teleport(x + (to.x - x) * k, p.y + (to.y - p.y) * k, z + (to.z - z) * k); me.body.grounded = true; me.airT = 0; me.mode = 'ground'; me.face(this.bite(f), 12, dt);
    me.vel.x = (p.x - x) / dt; me.vel.z = (p.z - z) / dt; me.vel.y = 0; f.look = me.chest(); f.yaw += Math.sin(this.ride!.t * 5.1) * 0.22 * dt; // it wrenches at him, and gets nowhere
  }
  /** Backwards, step after step, with somebody hanging from his jaws and flung from side to side. */
  private haul(sim: Sim, it: Intent, f: Foe, dt: number): void {
    const me = this.me, r = this.ride!, p = me.p, mine = sim.actor === me; if ((this.wayT -= dt) <= 0) { this.wayT = 0.25; const q = mine && Math.hypot(it.mx, it.mz) > 0.4 ? Math.atan2(it.mx, it.mz) : this.way_; [this.way_, this.room] = this.best(sim, p, q, 2, [0, 0.5, -0.5, 1, -1, 1.6, -1.6]); }
    const nose = this.way_ + Math.PI, off = Math.abs(angDiff(nose, me.yaw)); me.face(nose, 7.5, dt); const sx = Math.sin(this.way_), sz = Math.cos(this.way_), go = this.room > 0.5 && !rim(sim.phys, p, sx, sz, 0.45, 0.6) ? 3.9 * clamp(r.t / 0.3, 0.15, 1) * (0.72 + 0.28 * Math.abs(swing(r.t, 1.2))) * (1 - 0.5 * clamp(off / 2, 0, 1)) : 0;
    const [hang, turned] = HANG[f.kind] ?? [f.radius * 0.35, 0], k = clamp(r.t / 0.3, 0, 1), L = TEETH + f.radius * 0.35 * (1 - k) + hang * k, at = yawTo(f.p, p), turn = angDiff(this.way_, at), tail = me.yaw + turned + swing(r.t, 1.1) * 0.7;
    const arc = clamp(turn, -8.5 * dt, 8.5 * dt), floor = (a: number): boolean => Number.isFinite(sim.phys.ground(f.p.x + Math.sin(a) * L, p.y, f.p.z + Math.cos(a) * L, 0.6, 0.7));
    if (Math.abs(turn) > 0.5 && r.t < 0.55 && this.room > 1.2 && floor(at + arc) && floor(at + arc + Math.sign(turn) * 0.35)) { // with the neck in his teeth he swings himself round to the far side of it first, so that he has only to walk backwards from there
      const a = at + arc, x = f.p.x + Math.sin(a) * L - p.x, z = f.p.z + Math.cos(a) * L - p.z, bx = p.x, bz = p.z; me.body.setSnap(true); me.body.move(x, -6 * dt, z); me.vel.x = (p.x - bx) / dt; me.vel.z = (p.z - bz) / dt; me.vel.y = 0; me.airT = 0; me.mode = 'ground'; me.yaw = yawTo(p, f.p);
      f.vel.x = f.vel.z = 0; f.yaw += clamp(angDiff(tail, f.yaw), -14 * dt, 14 * dt); return;
    }
    me.walkMove(sx * go, sz * go, 40, dt); me.mode = 'ground';
    // the other one comes along at the end of his neck, a little behind every shake
    const a = me.yaw + swing(r.t, 0.9) * 0.5, l = L, x = p.x + Math.sin(a) * l - f.p.x, z = p.z + Math.cos(a) * l - f.p.z, d = Math.hypot(x, z) || 1, v = Math.min(d, 9 * dt), bx = f.p.x, bz = f.p.z; f.body.setSnap(true); f.body.move((x / d) * v, -6 * dt, (z / d) * v);
    f.vel.x = (f.p.x - bx) / dt; f.vel.z = (f.p.z - bz) / dt; f.vel.y = 0; f.yaw += clamp(angDiff(tail, f.yaw), -14 * dt, 14 * dt); this.slip = d - v > 0.55 || !Number.isFinite(sim.phys.ground(p.x, p.y, p.z, 0.3, 0.7)) ? this.slip + dt : 0;
    if ((this.dustT -= dt) <= 0) { this.dustT = 0.16; sim.fx('step_dust', f.p, 0.7); }
  }
  override cancel(): void { const r = this.ride; if (!r) return; this.ride = null; r.foe.caught = null; if (r.on && r.foe.alive) r.foe.action = null; this.me.body.setSnap(true); if (this.me.mode === 'air') this.me.mode = 'ground'; this.me.action = null; }
  /** Opens his jaws and is out of reach with one spring backwards. */
  override leave(sim: Sim, _it: Intent | null): void {
    const me = this.me, r = this.ride; if (!r) return; const f = r.foe; this.ride = null; me.action = null; me.mode = 'ground'; me.body.setSnap(true);
    if (r.on) { if (f.alive && !f.deaf && f.caught?.by === me) { const way = swing(r.t, 0.2) > 0 ? 1.1 : -1.1, floor = (a: number, far: number): boolean => { for (let d = 0.4; d <= far; d += 0.4) if (!Number.isFinite(sim.phys.ground(f.p.x + Math.sin(a) * d, f.p.y, f.p.z + Math.cos(a) * d, 0.5, 0.7))) return false; return true; }, s = [way, -way, 0].map((a) => me.yaw + a).find((a) => floor(a, 2.4)); if (!floor(Math.atan2(f.vel.x, f.vel.z), 3.2)) f.vel.x = f.vel.z = f.push.x = f.push.z = 0; this.tear(sim, f, this.of(r.kind).part, 1); if (r.kind === 'drag' && f.alive && s !== undefined) { /* never over an edge */ f.push.x += Math.sin(s) * 5; f.push.z += Math.cos(s) * 5; } } f.freed(sim, r.kind === 'drag' ? 1.5 : 0); }
    if (!me.alive) return; const [yaw, room] = this.best(sim, me.p, me.yaw + Math.PI, 3, [0, 0.35, -0.35, 0.7, -0.7]); me.iframes = 0.65; if (room > 1.2) { me.begin('hop', 0.42, { dirX: Math.sin(yaw), dirZ: Math.cos(yaw) }); sim.sfx('dodge', me.p, 0.6); }
  }
}
