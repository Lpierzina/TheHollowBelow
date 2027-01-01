import { PICKUPS, type Pickup } from '../world/entities.ts';
import type { Intent } from './actor.ts';
import { Archer } from './archer.ts';
import type { Companion } from './companion.ts';
import { Enemy, type Foe } from './enemy.ts';
import { Flurry } from './flurry.ts';
import { Hero } from './hero.ts';
import { angDiff, clamp, dist, distXZ, fromA, yawTo, type Vec3 } from './math.ts';
import { big } from './prowl.ts';
import type { Sim } from './sim.ts';

/** What she is about: on a lookout, off to get something, showing the way, or on her partner's shoulder. */
interface Plan { kind: 'perch' | 'fetch' | 'show' | 'shoulder'; p: Vec3; t: number; there: number; item?: Pickup; said?: boolean; /** Seconds on the way round some corner, after a whistle. */ round?: number }
/** Where she sits on the shoulder: to the left, above the floor, and behind the middle. */
export const SHOULDER = { left: 0.2, up: 1.36, back: 0.02 };
/** What she has learned to sound like. */
const MIMIC = ['rune_mimic_knock', 'rune_mimic_drip', 'rune_mimic_goblin', 'rune_mimic_latch'];
/** Where she flies when there is nothing to sit on: how far ahead, how far to the side, how high up; the first of them that is free. */
const AHEAD = [[5.4, 1.3, 2.1], [5.4, -1.3, 1.9], [4.2, 0.3, 1.7], [3.2, 1.2, 2], [3, -1, 1.7], [1.8, 0.8, 1.9]];
const COUNT = ['', 'One ahead, {c} says.', 'Two of them ahead, {c} says.', 'Three ahead. {c} can count.', 'A whole pack ahead, {c} says.'];

/**
 * What goes on in the raven's head while nobody tells her what to do. She is never just there: she flies ahead from one lookout to the next and
 * waits for the slow one, counts what lies in wait and says how many, fetches what glitters, shows the way to somebody who has lost it, and mocks
 * everything she has ever heard. In a fight she looks for the one moment at which ten small pecks are worth more than a blow.
 */
export class Wits {
  plan: Plan | null = null; private think = 0; private still = 0; private blind = 0; private dull = 9; private shown = 0; private readonly seen = new Map<string, number>(); private readonly told = new Set<string>(); private look = 0; private gaze: Vec3 | null = null; private last: Vec3 | null = null;
  private decide = 0; private pick: Foe | null = null; private wait = 0; private warnT = 0; private dartT = 1; private callT = 6; private spoke = 0; private side = 1; private sideT = 0;
  reset(): void { this.plan = this.last = null; this.blind = this.still = 0; }
  /** Somebody whistles for her: to the shoulder. */
  called(lead: Hero): void { this.plan = { kind: 'shoulder', p: { ...lead.p }, t: 0, there: 0 }; }

  // ---- flying
  private fly(me: Companion, t: Vec3, it: Intent, fast: boolean, near = 2.2): void {
    if (!me.flying) { it.jump = true; return; } const dx = t.x - me.p.x, dz = t.z - me.p.z, d = Math.hypot(dx, dz), dy = t.y - me.p.y, k = Math.min(1, d / near);
    if (d > 0.1) { it.mx = (dx / d) * k; it.mz = (dz / d) * k; } it.sprint = fast && d > 4; it.aimYaw = Math.atan2(dx, dz); it.aimPitch = 0; if (dy > 0.4) it.jumpHeld = true; else if (dy < -0.5) it.dodgeHeld = true;
  }
  /** Comes in from above and sets down on the very spot. True once she sits there. */
  private alight(sim: Sim, me: Companion, t: Vec3, it: Intent): boolean {
    const d = distXZ(me.p, t), dy = me.p.y - t.y; if (!me.flying) { if (d < 0.5 && Math.abs(dy) < 0.5) return true; if (me.body.grounded) it.jump = true; return false; }
    if (d > 0.3) this.fly(me, { x: t.x, y: t.y + clamp(d * 0.35, 0.45, 1.6), z: t.z }, it, d > 6, 2.8); else { it.mx = (t.x - me.p.x) * 1.2; it.mz = (t.z - me.p.z) * 1.2; it.dodgeHeld = true; it.walk = true; } void sim; return false;
  }
  private sees(sim: Sim, a: Vec3, b: Vec3, up = 0.35): boolean { return sim.phys.sees({ x: a.x, y: a.y + up, z: a.z }, { x: b.x, y: b.y + up, z: b.z }); }
  /** Something to sit on, up out of the way, in that direction: a crate, a ledge, a broken pillar. */
  lookout(sim: Sim, me: Companion, lead: Vec3, yaw: number, from = 4, to = 10.5): Vec3 | null {
    let best: Vec3 | null = null, bs = 1e9; const eye = { x: lead.x, y: lead.y + 1.2, z: lead.z };
    for (let i = 0; i < 16; i++) {
      const a = yaw + (Math.random() - 0.5) * 2.3, r = from + Math.random() * (to - from), x = lead.x + Math.sin(a) * r, z = lead.z + Math.cos(a) * r, y = sim.phys.ground(x, lead.y + 3.9, z, 0, 4.6), n = sim.phys.normal; if (!Number.isFinite(y) || n.y < 0.84) continue;
      const h = y - lead.y; if (h < 0.35 || h > 3.6 || sim.phys.cast(x, y + 0.1, z, 0, 1, 0, 0.8) >= 0) continue; const q = { x, y, z }, s = Math.abs(h - 1.5) + Math.abs(r - 7) * 0.25 + Math.abs(angDiff(a, yaw)) * 1.2 + Math.random(); if (s >= bs || !sim.phys.sees({ x, y: y + 0.4, z }, eye) || !this.sees(sim, me.p, q, 0.4)) continue; bs = s; best = q;
    }
    return best;
  }

  // ---- when all is quiet
  /** Out and about with whoever leads. False when she should simply keep up. */
  roam(sim: Sim, me: Companion, lead: Hero, it: Intent, dt: number): boolean {
    this.think -= dt; this.dull -= dt; this.look -= dt; this.callT -= dt; const d = dist(me.p, lead.p), moving = lead.speed > 0.7; this.still = moving || lead.busy ? 0 : this.still + dt; this.blind = this.sees(sim, me.p, lead.p, 0.9) ? 0 : this.blind + dt; if (moving) this.shown = Math.max(0, this.shown - dt * 0.05);
    for (const [k, t] of this.seen) if (t < sim.time - 40) this.seen.delete(k);
    if (lead.mode !== 'ground' && lead.mode !== 'air') { this.plan = null; return false; } if (this.blind === 0) this.last = { x: lead.p.x, y: lead.p.y + 1.3, z: lead.p.z }; const gone = d > 17 || this.blind > (this.plan?.kind === 'fetch' ? 5 : 0.3);
    // whistled for from behind a corner: the way round it first, as far as it takes to see the shoulder
    { const P = this.plan; if (P?.kind === 'shoulder' && !P.there && this.blind > 0.3 && d < 17 && (P.round = (P.round ?? 0) + dt) < 10) return false; }
    if (gone && this.last && this.blind > 0 && this.blind < 5 && dist(me.p, this.last) > 1 && this.sees(sim, me.p, this.last, 0.1)) { this.drop(sim, me); this.plan = null; this.fly(me, this.last, it, true, 1.2); return true; } // out of sight round some corner: to where she saw them last
    if (d > 17 || this.blind > (this.plan?.kind === 'fetch' ? 5 : 1.6)) { this.drop(sim, me); this.plan = null; return false; }
    this.count(sim, me, lead); const P = this.plan; if (P) P.t += dt;
    if (P?.kind === 'shoulder') { const f = P.there > 1.5 ? this.glitter(sim, me, lead, dt) : null; if (!f) return this.ride(sim, me, lead, it); this.off(sim, me); this.plan = { kind: 'fetch', p: fromA(f.p), t: 0, there: 0, item: f }; return true; }
    if (P?.kind === 'fetch') return this.fetch(sim, me, lead, P, it);
    if (P?.kind === 'show') return this.show(sim, me, lead, P, it);
    const f = this.glitter(sim, me, lead, dt); if (f) { this.plan = { kind: 'fetch', p: fromA(f.p), t: 0, there: 0, item: f }; return true; }
    const yaw = moving ? Math.atan2(lead.vel.x, lead.vel.z) : lead.yaw;
    if (P) { // on a lookout, or on the way to one
      const dx = P.p.x - lead.p.x, dz = P.p.z - lead.p.z, past = dx * Math.sin(yaw) + dz * Math.cos(yaw), far = Math.hypot(dx, dz); if (!P.there && (P.t > 7 || (moving && past < 1.2 && far > 1.5))) { this.plan = null; this.think = 0; return true; } // too late for that one
      if (!this.alight(sim, me, P.p, it)) { if (P.there) this.plan = null; return true; } P.there += dt; this.idle(sim, me, lead);
      it.face = yawTo(me.p, this.gaze ?? lead.p); me.look = this.gaze ?? lead.chest();
      if (moving ? far > 12 || (past < -0.6 && far > 2.5) || (past < 1.5 && P.there > 0.6) : far > 8) { this.plan = null; this.think = 0; } else if (!moving && this.still > 7 && P.there > 3) { this.plan = null; this.leisure(sim, me, lead); }
      return true;
    }
    if (this.think <= 0) { this.think = 0.45; if (!moving && this.still > 7) { this.leisure(sim, me, lead); if (this.plan) return true; } const p = this.lookout(sim, me, lead.p, yaw, moving ? 6.5 : 2.5, moving ? 13 : 7); if (p) { this.plan = { kind: 'perch', p, t: 0, there: 0 }; return true; } }
    if (!moving) return false;
    // nothing to sit on: a little way ahead of them, where they can see her
    const s = Math.sin(yaw), c = Math.cos(yaw); for (const [go, side, up] of AHEAD) { if (go > 4 && lead.speed < 3) continue; const t = { x: lead.p.x + s * go + c * side, y: lead.p.y + up + Math.sin(sim.time * 1.3) * 0.2, z: lead.p.z + c * go - s * side }; if (!sim.phys.sees(lead.chest(), t) || !sim.phys.sees(me.chest(), t)) continue; this.fly(me, t, it, true, 1.6); if (distXZ(me.p, t) > 2.4 && lead.speed > 3) it.sprint = true; return true; } return false;
  }
  /** Her partner stands about: onto the shoulder; or, when that goes on, let us get on with it. */
  private leisure(sim: Sim, me: Companion, lead: Hero): void {
    if (this.still > 13 && this.shown < 2 && !sim.dialogue && !sim.region.id.startsWith('stone')) { const g = this.ahead(sim, me, lead); if (g) { this.shown++; this.plan = { kind: 'show', p: g, t: 0, there: 0 }; return; } }
    if (!lead.busy && lead.body.grounded) this.plan = { kind: 'shoulder', p: { ...lead.p }, t: 0, there: 0 };
  }
  /** A place on the way to whatever has to be done next, in sight from here. */
  private ahead(sim: Sim, me: Companion, lead: Hero): Vec3 | null {
    const pts = sim.story.trail(); let best: Vec3 | null = null; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = dist(a, b); for (let k = 0; k <= l; k += 1) { const u = l ? k / l : 0, q = { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u }, d = distXZ(q, lead.p); if (d > 9.5) return best; if (d < 3.5) continue; const g = sim.phys.ground(q.x, q.y + 0.3, q.z, 0.3, 1.5); if (!Number.isFinite(g) || sim.phys.normal.y < 0.75) continue; q.y = g; if (this.sees(sim, lead.p, q, 0.9) && this.sees(sim, me.p, q, 0.6)) best = q; } } return best;
  }
  private show(sim: Sim, me: Companion, lead: Hero, P: Plan, it: Intent): boolean {
    if (!this.alight(sim, me, P.p, it)) { if (P.t > 7) this.plan = null; return true; } P.there += 1 / 60; me.look = lead.chest(); it.face = yawTo(me.p, lead.p);
    if (!P.said && P.there > 0.4) { P.said = true; sim.sfx('rune_call', me.p, 1); me.begin('bow', 1.5, { soft: true }); sim.emit({ t: 'fx', id: 'notice', x: me.p.x, y: me.p.y + 0.7, z: me.p.z }); } if (distXZ(me.p, lead.p) < 2.6 || P.there > 9 || (lead.speed > 1 && P.there > 1.6)) { this.plan = null; this.still = 0; this.think = 0; } return true;
  }
  /** On the shoulder: goes along with every step, and off again as soon as there is something to do. */
  private ride(sim: Sim, me: Companion, lead: Hero, it: Intent): boolean {
    const P = this.plan!, s = Math.sin(lead.yaw), c = Math.cos(lead.yaw), at = { x: lead.p.x + c * SHOULDER.left - s * SHOULDER.back, y: lead.p.y + SHOULDER.up, z: lead.p.z - s * SHOULDER.left - c * SHOULDER.back };
    if (lead.busy || lead.guarding || !lead.body.grounded || lead.speed > 4.6 || lead.stagger > 0 || (P.there > 0 && P.t > 75) || (!P.there && P.t > 6)) { this.off(sim, me); return true; }
    if (!P.there) { const d = dist(me.p, at); if (d > 0.3 || !me.flying) { this.fly(me, { x: at.x, y: at.y + clamp(distXZ(me.p, at) * 0.35, 0, 0.8), z: at.z }, it, false, 1.8); if (d < 1.2) { it.walk = true; if (distXZ(me.p, at) < 0.35 && me.p.y > at.y + 0.12) it.dodgeHeld = true; } return true; } P.there = 0.01; me.perched = lead; sim.sfx('perch', me.p, 0.7); me.look = null; return true; }
    P.there += 1 / 60; if (lead.speed < 0.4 && this.look <= 0) { this.look = 2.5 + Math.random() * 4; this.gaze = Math.random() < 0.5 ? null : { x: me.p.x + (Math.random() - 0.5) * 8, y: me.p.y + Math.random() - 0.3, z: me.p.z + (Math.random() - 0.5) * 8 }; } me.look = this.gaze; this.mimic(sim, me); if (P.there > 9 && lead.speed < 0.4 && this.shown < 2 && this.still > 16 && this.callT < 0) { this.callT = 5; const g = this.ahead(sim, me, lead); if (g) { this.off(sim, me); this.shown++; this.plan = { kind: 'show', p: g, t: 0, there: 0 }; } } return true;
  }
  private off(sim: Sim, me: Companion): void { this.plan = null; this.think = 0.2; if (me.perched) { me.perched = null; me.takeOff(sim); } }

  /** What lies in wait ahead: she says how many, once, and keeps an eye on them. */
  private count(sim: Sim, me: Companion, lead: Hero): void {
    if (this.warnT > sim.time) return; this.warnT = sim.time + 0.5; const by = new Map<string, Enemy[]>();
    for (const f of sim.foes) if (f instanceof Enemy && f.alive && !f.engaged && !f.deaf && !f.echo && !this.told.has(f.spawn.group) && distXZ(f.p, lead.p) < 19 && dist(f.p, me.p) < 15 && (this.sees(sim, me.p, f.p, 0.4) || (f.state === 'hidden' && dist(f.p, me.p) < 8))) { const g = by.get(f.spawn.group) ?? []; g.push(f); by.set(f.spawn.group, g); }
    for (const [g, list] of by) { this.told.add(g); const n = Math.min(4, sim.foes.filter((f) => f instanceof Enemy && f.alive && f.spawn.group === g).length); me.look = this.gaze = { ...list[0].p }; for (const f of sim.foes) if (f instanceof Enemy && f.spawn.group === g) f.revealed = 7; for (let i = 0; i < n; i++) sim.after(i * 0.3, () => sim.sfx('rune_count', me.p, 1)); me.begin('caw', 0.5 + n * 0.3, { soft: true }); sim.emit({ t: 'fx', id: 'warn', x: me.p.x, y: me.p.y + 0.7, z: me.p.z }); if (sim.time > this.spoke) sim.emit({ t: 'bark', who: sim.story.fill('{h}'), text: sim.story.fill(COUNT[n]) }); this.spoke = sim.time + 20; return; }
  }

  // ---- whatever glitters
  /** Something worth having that the other one is about to walk past. */
  private glitter(sim: Sim, me: Companion, lead: Hero, _dt: number): Pickup | null {
    for (const k of PICKUPS) { if (k.secret || sim.has(k.id)) continue; const p = fromA(k.p), d = distXZ(p, lead.p); if (d > 11 || Math.abs(p.y - lead.p.y) > 4) continue; if (!this.seen.has(k.id)) { if (dist(p, me.p) < 13 && this.sees(sim, me.p, p, 0.35)) this.seen.set(k.id, sim.time); continue; } if (sim.time - this.seen.get(k.id)! > 2.5 && d > 2.8 && this.sees(sim, me.p, p, 0.35)) return k; } return null;
  }
  private fetch(sim: Sim, me: Companion, lead: Hero, P: Plan, it: Intent): boolean {
    const k = P.item!; if (!me.loot) { if (sim.has(k.id) || P.t > 8) { this.plan = null; return true; } if (distXZ(me.p, P.p) < 0.55 && Math.abs(me.p.y - P.p.y) < 0.9) { me.loot = k; sim.sfx('rune_soft', me.p, 0.7); sim.story.take(k, true); me.begin('grab', 0.4, { soft: true }); P.t = 0; return true; } this.fly(me, { x: P.p.x, y: P.p.y + clamp(distXZ(me.p, P.p) * 0.3, 0.3, 1.5), z: P.p.z }, it, true, 2.4); return true; }
    const s = Math.sin(lead.yaw), c = Math.cos(lead.yaw), t = { x: lead.p.x + s * 0.9 + c * 0.35, y: lead.p.y + 1.1, z: lead.p.z + c * 0.9 - s * 0.35 }; if (dist(me.p, t) < 0.9 || P.t > 6) { this.drop(sim, me); this.plan = null; return true; } this.fly(me, t, it, true, 1.8); return true;
  }
  /** Hands over what she carries. */
  drop(sim: Sim, me: Companion): void { const k = me.loot; if (!k) return; me.loot = null; sim.boast(k.item, k.n); sim.sfx('rune_soft', me.p, 0.8); if (!this.told.has('gift')) { this.told.add('gift'); sim.emit({ t: 'bark', who: sim.story.fill('{h}'), text: sim.story.fill('For me? Clever girl, {c}.') }); } }

  /** Whether she is on her way to get it, and will bring it over herself. */
  wants(k: Pickup): boolean { return this.plan?.item === k; }

  // ---- and nothing at all
  private idle(sim: Sim, me: Companion, lead: Hero): void {
    if (this.look <= 0) { this.look = 1.4 + Math.random() * 2.6; const r = Math.random(); this.gaze = r < 0.5 ? null : { x: me.p.x + (Math.random() - 0.5) * 10, y: me.p.y + (Math.random() - 0.6) * 2, z: me.p.z + (Math.random() - 0.5) * 10 }; if (r > 0.86 && lead.speed < 0.5 && !me.busy) me.begin(Math.random() < 0.5 ? 'preen' : 'bow', 1.5, { soft: true }); } this.mimic(sim, me);
  }
  /** Something she heard once, and now says at the worst moment. */
  private mimic(sim: Sim, me: Companion): void { if (this.dull > 0 || sim.dialogue) return; this.dull = 17 + Math.random() * 20; sim.sfx(MIMIC[Math.floor(Math.random() * MIMIC.length)], me.p, 0.8); if (!me.busy) me.begin('mimic', 1.1, { soft: true }); }

  // ---- in a fight
  fight(sim: Sim, me: Companion, lead: Hero | Companion, near: Foe, it: Intent, dt: number): void {
    if (this.plan) { this.drop(sim, me); if (me.perched) { me.perched = null; me.takeOff(sim); } this.plan = null; } this.still = 0;
    const pr = me.prowl as Flurry; this.decide -= dt; this.wait -= dt; this.dartT -= dt; this.sideT -= dt; if (this.decide <= 0) { this.decide = 0.15; const was = this.pick; this.pick = this.whom(sim, me, lead) ?? near; if (this.pick !== was) this.wait = Math.max(this.wait, 0.12 + Math.random() * 0.16); this.warn(sim, me, lead); }
    const f = this.pick && this.pick.alive ? this.pick : near, boss = f.kind === 'warden'; me.look = f.chest(); it.face = yawTo(me.p, f.p); pr.want = f; const at = f.target === me, a = f.action, arm = f.kind === 'warden' ? 6.5 : 3.4;
    if (this.worth(sim, lead, f) && this.wait <= 0 && pr.can(sim, f)) { it.aimYaw = yawTo(me.p, f.p); if (pr.opening?.foe === f) { it.heavy = true; return; } }
    const busy = sim.foes.filter((g) => g.alive && g.engaged && !g.deaf && !g.harried && g.target === lead && distXZ(g.p, lead.p) < 7).length; if (me.distractCd <= 0 && pr.cd > 1.5 && !me.busy && (busy > 1 || (busy && lead.hp < lead.maxHp * 0.45)) && dist(me.p, lead.p) < 9) { it.ability = true; return; }
    // ---- out of reach and behind it, so that it has to choose between the two of them
    if (this.sideT <= 0) { this.sideT = 2 + Math.random() * 2; this.side = Math.random() < 0.5 ? -1 : 1; }
    const duck = at && !!a?.atk && a.t < a.atk.windup + a.atk.active, back = yawTo(lead.p, f.p) + this.side * (0.5 + 0.35 * Math.sin(sim.time * 0.9)), away = duck ? arm + 1.2 : boss ? 4.6 : 3, high = boss ? (duck ? 5.2 : 4) : duck ? 3.4 : 2.1;
    // in for a peck when it is looking the other way, or has just missed
    const miss = !!a?.atk && a.t > a.atk.windup + a.atk.active, turned = Math.abs(angDiff(yawTo(f.p, me.p), f.yaw)) > 1.5; if (this.dartT <= 0 && !duck && (miss || turned || !at)) {
      const d = dist(me.p, f.p) - f.radius, h = Flurry.face(f); if (d < 1.9 + (boss ? 1.6 : 0) && !me.busy) { it.aimYaw = yawTo(me.p, f.p); if (Math.random() < 0.25) it.heavy = pr.cd > 2; if (!it.heavy) it.light = true; this.dartT = boss ? 3 : 1.5 + Math.random() * 0.7; } this.fly(me, { x: h.x, y: h.y + 0.1, z: h.z }, it, true, 1.5); return; }
    const t = { x: f.p.x + Math.sin(back) * away, y: f.p.y + high, z: f.p.z + Math.cos(back) * away }; this.fly(me, sim.phys.sees(Flurry.face(f), t) ? t : { x: lead.p.x, y: lead.p.y + 2.3, z: lead.p.z }, it, true);
  }
  /** Whoever it does the most good to bother. */
  private whom(sim: Sim, me: Companion, lead: Hero | Companion): Foe | null {
    let best: Foe | null = null, bs = -1e9; const pr = me.prowl as Flurry;
    for (const f of sim.foes) {
      if (!f.alive || !f.engaged || f.deaf || sim.training.off(f) || dist(f.p, lead.p) > 19) continue; const d = dist(f.p, me.p), a = f.action, k = a?.atk, on = f.target === lead, gap = distXZ(f.p, lead.p) - f.radius; let s = -d * 0.3 + (f === this.pick ? 1.5 : 0) + (f.uid === sim.lockId ? 3 : 0) + (on ? 2 : 0) + (big(f.kind) ? 2 : 0) + (f.hp < 16 ? -3 : 0) + (f.stagger > 0.5 ? -5 : 0);
      if (k && on && a!.t < k.windup * 0.75 && (k.proj || gap < 5) && k.windup - a!.t > clamp(d / 13, 0.18, 0.6)) s += k.proj ? 7 : 8; // that blow will never fall
      if (f instanceof Archer) s += 2; if (on && gap < 6 && Math.abs(angDiff(yawTo(lead.p, f.p), lead.yaw)) > 1.6) s += 4; if (pr.cd <= 0 && !pr.can(sim, f)) s -= 4; if (s > bs) { bs = s; best = f; }
    }
    return best;
  }
  /** Whether it is time for her best trick: somebody is after the other one, and the other one is near enough to make use of it. */
  private worth(sim: Sim, lead: Hero | Companion, f: Foe): boolean { if (f.stagger > 0.3 || f.caught || f.hp < 8) return false; const reach = lead instanceof Hero && lead.def.lights[0].proj ? 15 : 6.5; return lead.alive && distXZ(lead.p, f.p) < reach && (f.target === lead || f.uid === sim.lockId || lead.busy); }
  /** Behind you! */
  private warn(sim: Sim, me: Companion, lead: Hero | Companion): void {
    if (this.warnT > sim.time || !lead.alive) return; for (const f of sim.foes) { const a = f.action, k = a?.atk; if (!f.alive || !k || f.target !== lead || a!.t > k.windup * 0.6 || distXZ(f.p, lead.p) > (k.proj ? 18 : 5.5) || Math.abs(angDiff(yawTo(lead.p, f.p), sim.camYaw)) < 1.25) continue; this.warnT = sim.time + 3.5; f.revealed = Math.max(f.revealed, 1.4); sim.sfx('rune_warn', me.p, 1); sim.fx('alert', f.chest()); return; }
  }
}
