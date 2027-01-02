import { ARENA, CLIMBS, DIGS, JUMP_LINKS } from '../world/entities.ts';
import { idle, type Actor, type Intent } from './actor.ts';
import { Companion } from './companion.ts';
import { Enemy, type Foe } from './enemy.ts';
import { Hero } from './hero.ts';
import { angDiff, clamp, dist, distXZ, yawTo, type Vec3 } from './math.ts';
import { PathFollower } from './nav.ts';
import { Fury } from './fury.ts';
import { Jaws } from './jaws.ts';
import { big } from './prowl.ts';
import type { Sim } from './sim.ts';
import { Warden } from './warden.ts';
import { Wits } from './wits.ts';

/** Drives whichever partner the player is not controlling. Produces the same Intent a player would. */
export class PartnerAI {
  readonly path = new PathFollower();
  /** Why the partner is standing still, shown on the HUD. */
  status: 'follow' | 'wait' | 'stay' | 'fight' | 'help' = 'follow';
  private stuck = 0; private last: Vec3 = { x: 0, y: 0, z: 0 }; private atkCd = 1; private strafe = 1; private strafeT = 0; private dodgeCd = 0; private react = 0; private reacted: object | null = null; /** Seconds until he growls of his own accord again, and until he has taken in that somebody is stunned. */ private growlCd = 0.8; private wits = 0.2; /** How it means to answer: get clear, take it on the guard, step out of reach, or raise the guard at the last moment. */ private how: 'dodge' | 'guard' | 'step' | 'late' = 'dodge'; private holdT = 0; private voice = 6; private far = 0; private side = 1; private perchT = 0; private settled = false; private pace = 0; private head: number | null = null;
  /** What the raven makes up for herself. */ readonly raven = new Wits();
  /** Leading the player to a place (scent trail, recall). */
  goal: Vec3 | null = null;

  think(sim: Sim, me: Hero | Companion, lead: Hero | Companion, dt: number): Intent {
    const it = idle(); this.atkCd -= dt; this.dodgeCd -= dt; this.strafeT -= dt; this.voice -= dt;
    me.look = lead.chest();
    if (!me.alive) return it;
    if (lead.mode === 'downed') { this.status = 'help'; this.goTo(sim, me, lead.p, it, 1.3, true, dt); return it; }
    const foe = this.pickFoe(sim, me, lead);
    if (foe || sim.order === 'stay') { this.pace = me.speed; this.head = null; }
    this.heat = false; if (foe) { this.status = 'fight'; this.fight(sim, me, lead, foe, it, dt); this.safe(sim, me, it); return it; }
    if (me instanceof Companion) this.curiosity(sim, me);
    if (sim.order === 'stay') { this.status = 'stay'; if (me instanceof Companion && me.flying) it.dodgeHeld = true; return it; }
    this.follow(sim, me, lead, it, dt); this.safe(sim, me, it);
    return it;
  }
  private follow(sim: Sim, me: Hero | Companion, lead: Hero | Companion, it: Intent, dt: number): void {
    const d = distXZ(me.p, lead.p), dy = Math.abs(me.p.y - lead.p.y), bird = me instanceof Companion && me.def.flies, start = bird ? 5.5 : 3.4, stop = 2.1;
    this.status = 'follow';
    // whoever leads keeps low, so the other one does too, and hangs back while somebody is near who has not noticed yet
    if (lead.sneak) { it.crouch = true; if (lead instanceof Companion && lead.stalking && d < 11 && dy < 3 && sim.foes.some((f) => f instanceof Enemy && f.alive && !f.engaged && sim.visible(f) && dist(f.p, lead.p) < 13)) { this.status = 'wait'; this.pace = 0; this.head = null; this.path.clear(); it.face = yawTo(me.p, lead.p); return; } }
    if (bird && lead instanceof Hero && !lead.sneak && this.raven.roam(sim, me as Companion, lead, it, dt)) { this.far = 0; this.path.clear(); return; }
    const moving = lead.speed > 0.6, s = Math.sin(lead.yaw), c = Math.cos(lead.yaw), lat = (me.p.x - lead.p.x) * c - (me.p.z - lead.p.z) * s; if (this.strafeT <= 0 && Math.abs(lat) > 0.5) { this.strafeT = 1.5; this.side = Math.sign(lat); } // stay on the side one is on already
    // somewhere beside and behind the leader rather than at their heels
    const t = { x: lead.p.x - s * 1.3 + c * 1.1 * this.side, y: lead.p.y, z: lead.p.z - c * 1.3 - s * 1.1 * this.side }, gap = distXZ(me.p, t);
    if (moving && (d > stop || gap > 1)) this.settled = false; else if (d < stop && lead.speed < 0.4) this.settled = true;
    if ((this.settled && d < start) || (d < start && !moving && dy < 1.4 && this.pace < 0.8) || (d < 0.8 && gap < 1.2)) { this.far = 0; this.pace = Math.min(this.pace, lead.speed); this.head = null; this.path.clear(); if (bird) this.settle(sim, me as Companion, lead, it, dt); else if (d < 1 && me.speed < 0.1 && lead.speed > 0.6) { const y = yawTo(lead.p, me.p); it.mx = Math.sin(y); it.mz = Math.cos(y); it.walk = true; } return; }
    if (bird && sim.phys.sees(me.chest(), { x: lead.p.x, y: lead.p.y + 1.5, z: lead.p.z })) { this.flyTo(me as Companion, { x: lead.p.x - Math.sin(lead.yaw) * 1.4 + Math.cos(lead.yaw) * 1.2 * this.side, y: lead.p.y + 1.9, z: lead.p.z - Math.cos(lead.yaw) * 1.4 - Math.sin(lead.yaw) * 1.2 * this.side }, it, d > 9); this.far = 0; return; }
    const ok = this.goTo(sim, me, d > 5 ? lead.p : t, it, 0.3, d > 8 || lead.speed > 5.4, dt);
    if (ok && !bird) this.keepPace(me, lead, it, d > 5 ? d - 1.7 : gap, dt);
    if (!ok && this.far > 0.5 && this.down(sim, me, lead.p, it, dt)) { this.far += dt; return; }
    if (!ok) { this.status = 'wait'; it.mx = it.mz = 0; it.face = yawTo(me.p, lead.p); this.far += dt; if (me instanceof Companion) { if (me.flying) it.dodgeHeld = true; /* animals know their own way back */ if (this.far > 5 && !lead.busy && sim.combatT <= 0 && sim.bringPartner(true)) { this.far = 0; sim.sfx(me.def.id + '_soft', me.p, 0.5); } } }
    else {
      if (d > 26 || this.stuck > 3.2) { this.far += dt; if (this.far > 2 || this.stuck > 3.2) { if (sim.bringPartner(true)) { this.stuck = 0; this.far = 0; } else this.stuck = 1; } } else this.far = 0;
    }
  }
  /** Speed that closes the gap and then matches the leader, changed gently, and a heading without corners: animals flow, they do not stutter. */
  private keepPace(me: Hero | Companion, lead: Actor, it: Intent, gap: number, dt: number): void {
    const l = Math.hypot(it.mx, it.mz); if (it.jump || l < 0.05) { if (l < 0.05) this.pace = Math.max(0, this.pace - 8 * dt); it.pace = it.jump ? null : this.pace; if (l < 0.05 && this.pace > 0.4 && this.head !== null) { it.mx = Math.sin(this.head); it.mz = Math.cos(this.head); } return; }
    const d = me.def, want = clamp(lead.speed * 0.98 + 1.15 * (gap - 0.35), gap > 0.45 ? 0.7 : 0, gap > 5 || lead.speed > d.run ? d.sprint : d.run * 1.12), up = want > this.pace;
    this.pace += clamp((want - this.pace) * (1 - Math.exp(-dt * (up ? 4.5 : 3.2))), -9 * dt, 12 * dt); it.pace = this.pace; it.sprint = this.pace > d.run * 1.02;
    const y = Math.atan2(it.mx, it.mz); this.head = this.head === null ? y : this.head + angDiff(y, this.head) * (1 - Math.exp(-dt * 9)); it.mx = Math.sin(this.head); it.mz = Math.cos(this.head);
  }
  private settle(sim: Sim, me: Companion, lead: Actor, it: Intent, dt: number): void {
    if (!me.flying) { it.face = yawTo(me.p, lead.p) + 0.7; return; }
    this.perchT -= dt; const g = sim.phys.ground(me.p.x, me.p.y, me.p.z, 0.2, 9); if (Number.isFinite(g) && sim.phys.normal.y > 0.7) it.dodgeHeld = me.p.y - g > 0.05; else { it.mx = lead.p.x - me.p.x; it.mz = lead.p.z - me.p.z; const l = Math.hypot(it.mx, it.mz) || 1; it.mx /= l; it.mz /= l; it.walk = true; }
  }
  private flyTo(me: Companion, t: Vec3, it: Intent, fast: boolean): void {
    if (!me.flying) { it.jump = true; return; }
    const dx = t.x - me.p.x, dz = t.z - me.p.z, d = Math.hypot(dx, dz), dy = t.y - me.p.y, k = Math.min(1, d / 2.2);
    if (d > 0.3) { it.mx = (dx / d) * k; it.mz = (dz / d) * k; } it.sprint = fast; it.aimYaw = Math.atan2(dx, dz); it.aimPitch = 0;
    if (dy > 0.5) it.jumpHeld = true; else if (dy < -0.7) it.dodgeHeld = true;
  }
  /** Walks a navmesh path. Returns false when the way is closed or does not exist. */
  private astrayT = 0;
  /** Somewhere no path leads, a corner behind a bench for instance: out of it the way one came in, towards the nearest one, and after some seconds of trying simply there. */
  private regain(sim: Sim, me: Hero | Companion, it: Intent, dt: number): void {
    const k = me instanceof Hero ? 'human' as const : 'small' as const, n = me.mode === 'ground' && me.body.grounded && !this.path.pts.length ? sim.nav.nearest(k, me.p, 5) : null; if (!n || Math.abs(n.y - me.p.y) > 1.2 || sim.swept(n)) { this.astrayT = 0; return; }
    if ((this.astrayT += dt) > 4) { this.astrayT = 0; me.body.teleport(n.x, n.y + 0.08, n.z); me.vel.x = me.vel.z = 0; this.path.clear(); return; } const y = yawTo(me.p, n) + (this.astrayT > 1.5 ? Math.sin(this.astrayT * 2.5) : 0); it.mx = Math.sin(y) * 0.7; it.mz = Math.cos(y) * 0.7;
  }
  goTo(sim: Sim, me: Hero | Companion, to: Vec3, it: Intent, stop: number, fast: boolean, dt: number): boolean {
    const kind = me instanceof Hero ? 'human' as const : 'small' as const, bird = me instanceof Companion && me.def.flies;
    if (distXZ(me.p, to) < stop && Math.abs(me.p.y - to.y) < 1.6) { this.stuck = 0; return true; }
    let from: Vec3 = me.p;
    if (me instanceof Companion && me.flying) { const g = sim.phys.ground(me.p.x, me.p.y, me.p.z, 0.2, 14); if (Number.isFinite(g)) from = { x: me.p.x, y: g, z: me.p.z }; }
    const c = this.path.update(sim.nav, kind, from, to, dt); if (!c) { if (!bird) this.regain(sim, me, it, dt); return false; } this.astrayT = 0;
    if (this.path.blocked || !this.path.complete) return false;
    const y = Math.atan2(c.x - me.p.x, c.z - me.p.z), d = Math.hypot(c.x - me.p.x, c.z - me.p.z), end = this.path.i >= this.path.pts.length - 1;
    if (bird) { this.flyTo(me as Companion, { x: c.x, y: c.y + 1.25, z: c.z }, it, fast); }
    else { const k = end ? clamp(d / 0.8, 0.35, 1) : 1; it.mx = Math.sin(y) * k; it.mz = Math.cos(y) * k; it.sprint = fast; this.links(me, it); }
    // progress watch
    const mv = Math.hypot(me.p.x - this.last.x, me.p.z - this.last.z); this.last.x = me.p.x; this.last.z = me.p.z;
    if (mv < 0.012) { this.stuck += dt; if (!bird && this.stuck > 0.7 && Math.random() < 0.05) it.jump = true; if (this.stuck > 1.4) { it.mx += Math.cos(y) * 0.8 * this.side; it.mz -= Math.sin(y) * 0.8 * this.side; } } else this.stuck = Math.max(0, this.stuck - dt * 2);
    return true;
  }
  private links(me: Actor, it: Intent): void {
    for (const l of JUMP_LINKS) for (const [a, b] of [[l.a, l.b], [l.b, l.a]] as const) { const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz), ox = me.p.x - a[0], oz = me.p.z - a[2], along = (ox * dx + oz * dz) / L; if (Math.abs(me.p.y - a[1]) < 0.9 && along > -0.55 && along < 0.4 && Math.abs(ox * dz - oz * dx) / L < 2.2 && (it.mx * dx + it.mz * dz) / L > 0.5) { it.jump = true; it.sprint = true; it.mx = dx / L; it.mz = dz / L; } }
  }
  /** Up on something with no way down but the one a beast takes: over the edge, where there is floor below it. */
  private down(sim: Sim, me: Hero | Companion, to: Vec3, it: Intent, dt: number): boolean {
    if (!(me instanceof Companion) || me.def.flies || me.mode !== 'ground' || to.y > me.p.y - 1.8) return false; this.edgeT -= dt;
    if (this.edgeT <= 0) { this.edgeT = 0.4; this.edge = null; const y = yawTo(me.p, to), p = me.p; let best = 1e9;
      for (let i = 0; i < 12; i++) { const o = (i & 1 ? 1 : -1) * Math.ceil(i / 2) * 0.5, sx = Math.sin(y + o), sz = Math.cos(y + o), free = sim.phys.cast(p.x, p.y + 0.5, p.z, sx, 0, sz, 6.5); let h = p.y;
        for (let d = 0.4; d < 5.5; d += 0.3) { if (free >= 0 && d + 0.9 > free) break; const g = sim.phys.ground(p.x + sx * d, h, p.z + sz * d, 0.5, 0.9); if (Number.isFinite(g)) { h = g; continue; } const q = sim.phys.ground(p.x + sx * (d + 0.9), h, p.z + sz * (d + 0.9), 0.3, 8.5), s = d + Math.abs(o) * 2; if (Number.isFinite(q) && q < h - 0.9 && sim.nav.nearest('small', { x: p.x + sx * (d + 0.9), y: q, z: p.z + sz * (d + 0.9) }, 0.7) && s < best) { best = s; this.edge = y + o; } break; } } }
    if (this.edge === null) return false; it.mx = Math.sin(this.edge); it.mz = Math.cos(this.edge); it.face = null; this.over = true; return true;
  }
  /** Steering straight at or round somebody, not along a path. */ private heat = false;
  /** Floor to stand on, and not under water that carries everything away. */
  private firm(sim: Sim, x: number, y: number, z: number, drop: number): boolean { const g = sim.phys.ground(x, y, z, 1, drop); return Number.isFinite(g) && !sim.swept({ x, y: g, z }); }
  /** Whether a lunge that way would end in the water or over the edge. */
  private plunge(sim: Sim, me: Actor, yaw: number, far: number): boolean { const s = Math.sin(yaw), c = Math.cos(yaw); for (let d = 0.6; d <= far; d += 0.5) if (!this.firm(sim, me.p.x + s * d, me.p.y, me.p.z + c * d, 1 + d * 0.3)) return sim.phys.cast(me.p.x, me.p.y + 0.5, me.p.z, s, 0, c, d) < 0; return false; }
  private leaping = false;
  /** For `Actor.abyss`: no step off an edge. On a path, a ledge with a floor below is a way down; a slope that runs out into the abyss or the water never is. */
  abyss(sim: Sim, me: Actor): ((x: number, z: number) => boolean) | null {
    if (this.leaping || me.mode !== 'ground' || (me instanceof Companion && me.def.flies)) return null;
    if (!this.heat && JUMP_LINKS.some((l) => Math.hypot(me.p.x - l.a[0], me.p.z - l.a[2]) < 3 || Math.hypot(me.p.x - l.b[0], me.p.z - l.b[2]) < 3)) return null;
    return (x, z) => {
      const y0 = me.p.y, a = sim.phys.ground(x, y0, z, 1, 2.6); if (Number.isFinite(a) && a > y0 - 0.12) return false; if (!Number.isFinite(a) || sim.swept({ x, y: a, z }) || (this.heat && a < y0 - 0.9)) return true;
      const l = Math.hypot(x - me.p.x, z - me.p.z) || 1, ux = (x - me.p.x) / l, uz = (z - me.p.z) / l; let y = a; for (let d = 0.35; d < 1.3; d += 0.35) { const g = sim.phys.ground(x + ux * d, y, z + uz * d, 1, 2.6); if (!Number.isFinite(g)) return sim.phys.cast(x, y + 0.5, z, ux, 0, uz, d) < 0; if (sim.swept({ x: x + ux * d, y: g, z: z + uz * d })) return true; y = g; } return false;
    };
  }
  private edge: number | null = null; private edgeT = 0; private over = false;
  /** Do not walk off ledges the path did not ask for. */
  private safe(sim: Sim, me: Hero | Companion, it: Intent): void {
    this.leaping = this.over || !!it.jump; if (this.over) { this.over = false; return; } if (me.mode !== 'ground' || (me instanceof Companion && me.def.flies)) return;
    if ((it.heavy || it.light) && it.face !== null && !me.prowl?.opening && !(me instanceof Hero && me.def.lights[0].proj) && this.plunge(sim, me, it.face, it.heavy ? 3.4 : 1.7)) it.heavy = it.light = false;
    const l = Math.hypot(it.mx, it.mz); if (l < 0.05 || it.jump) return;
    const low = this.heat ? 0.9 : 2.6; // on a path a ledge is a way down; in a fight it is where the slope to the abyss begins
    const probe = (x: number, z: number) => this.firm(sim, me.p.x + x, me.p.y, me.p.z + z, low); const nx = it.mx / l, nz = it.mz / l;
    const far = 0.35 + me.speed * 0.17; // in the heat of a fight nobody stops dead at an edge
    if (probe(nx * 0.75, nz * 0.75) && (!this.heat || far < 0.8 || this.firm(sim, me.p.x + nx * far, me.p.y, me.p.z + nz * far, low + 0.3))) return;
    if (!this.heat) for (const l2 of JUMP_LINKS) if (Math.hypot(me.p.x - l2.a[0], me.p.z - l2.a[2]) < 3 || Math.hypot(me.p.x - l2.b[0], me.p.z - l2.b[2]) < 3) return;
    for (const a of [0.7, -0.7, 1.4, -1.4]) { const x = nx * Math.cos(a) - nz * Math.sin(a), z = nx * Math.sin(a) + nz * Math.cos(a); if (probe(x * 0.75, z * 0.75)) { it.mx = x * l; it.mz = z * l; return; } }
    it.mx = it.mz = 0; it.dodge = false;
  }
  /** A direction near the wanted one with floor for the whole length of a roll, or null. */
  private wayOut(sim: Sim, me: Actor, want: number, far = 5.7): number | null {
    for (const o of [0, 0.7, -0.7, 1.4, -1.4]) { const s = Math.sin(want + o), c = Math.cos(want + o); let y = me.p.y, ok = true; for (let d = 0.8; d < far && ok; d += 0.8) { const g = sim.phys.ground(me.p.x + s * d, y, me.p.z + c * d, 1, 1.6); if (Number.isFinite(g) && !sim.swept({ x: me.p.x + s * d, y: g, z: me.p.z + c * d })) y = g; else ok = sim.phys.cast(me.p.x, me.p.y + 1, me.p.z, s, 0, c, d) >= 0; } if (ok) return want + o; }
    return null;
  }
  /** Their friend has gone on without them: no more fighting of one's own, after them. */ private behind = false;
  private pickFoe(sim: Sim, me: Actor, lead: Actor): Foe | null {
    const apart = distXZ(me.p, lead.p); this.behind = sim.order !== 'stay' && apart > (this.behind ? 11 : 19);
    let best: Foe | null = null, bs = 1e9; const leash = sim.order === 'stay' ? 6 : 13, rage = me instanceof Companion && me.prowl instanceof Fury ? me.prowl : null;
    for (const f of sim.foes) { if (!f.alive || !f.engaged || sim.training.off(f)) continue; const d = dist(f.p, me.p), dl = dist(f.p, lead.p); if (d > leash && !(f instanceof Warden)) continue; if ((dl > 20 && d > 6) || (this.behind && dl > 12 && !(f instanceof Warden))) continue; const s = d + (f.target === lead ? -2 : 0) + (rage?.ready(f) ? -7 : 0) + (f.uid === sim.lockId ? -4 : 0) + (f.harried ? -6 : 0) + (f.caught ? (f.caught.how === 'arm' ? -8 : 6) : 0); // whoever is held fast is there for the taking; whoever is being dragged off is somebody else's affair
      if (s < bs) { bs = s; best = f; } }
    return best;
  }
  private fight(sim: Sim, me: Hero | Companion, lead: Actor, f: Foe, it: Intent, dt: number): void {
    const boss = f instanceof Warden, d = distXZ(me.p, f.p), gap = d - f.radius - me.radius, yaw = yawTo(me.p, f.p), hero = me instanceof Hero, bird = me instanceof Companion && me.def.flies;
    it.face = yaw; it.aimYaw = yaw; me.look = f.chest();
    // ---- answer telegraphs: read the swing once, decide once
    const a = f.action;
    if (a?.atk && a !== this.reacted && a.t > a.atk.windup * 0.45 && (f.target === me || boss)) { this.reacted = a; this.react = Math.random() < (boss ? 0.86 : 0.7) + (!hero && me.def.hardy ? 0.12 : 0) ? Math.max(0.05, a.atk.windup - a.t - 0.12) : -1; this.how = this.answer(me, boss, gap); if (this.how === 'late' && this.react > 0) this.react = Math.max(0.05, a.atk.windup - a.t - 0.06); }
    this.holdT -= dt; if (hero && this.holdT > 0) { it.guard = true; if (this.holdT < 0.15 && (me as Hero).counterT > 0) { it.guard = false; it.light = true; this.holdT = 0; } return; }
    if (this.react > 0 && this.reacted === a) {
      this.react -= dt; const reach = boss ? (a!.name === 'charge' ? 14 : a!.name === 'beam' ? 18 : 6.2) : ((a!.atk as { max?: number }).max ?? 3) + 0.8;
      if (this.react > 0 && this.how === 'step' && gap < reach) { const y = this.wayOut(sim, me, yaw + Math.PI + this.strafe * 0.5) ?? yaw + Math.PI; it.mx = Math.sin(y); it.mz = Math.cos(y); return; }
      if (this.react <= 0 && gap < reach && (this.how === 'guard' || this.how === 'late')) { this.holdT = this.how === 'late' ? 0.5 : 0.75; it.guard = true; return; }
      if (this.react <= 0 && gap < reach && this.dodgeCd <= 0 && this.how !== 'step') { const s = boss && a!.name !== 'charge' ? 0 : this.strafe * 1.35, y = yaw + Math.PI + (a!.name === 'charge' || a!.name === 'beam' ? this.strafe * (Math.PI / 2) : s * 0.6); this.dodgeCd = 1.1;
        const r = hero ? (me as Hero).def.roll : null, out = r ? this.wayOut(sim, me, r.kind === 'ram' && !boss ? yaw : y) : bird ? y : this.wayOut(sim, me, y, 4); if (out === null || (r && (me as Hero).stamina < r.cost + 2)) { it.guard = hero; return; } it.mx = Math.sin(out); it.mz = Math.cos(out); it.dodge = true; return; }
    }
    if (hero && a?.atk && a.t < a.atk.windup + a.atk.active && gap < 4 && f.target === me && this.dodgeCd > 0.4) it.guard = true;
    // ---- the boss is the player's fight: harass, keep moving, stay out of its reach while the player works the conduit
    const alone = boss && sim.control === 'companion', held = f.caught?.how === 'arm', opening = held || !!f.harried || (boss ? (f as Warden).exposed > 0 || f.stagger > 0 : f.stagger > 0); if (held) this.atkCd = Math.min(this.atkCd, 0.35);
    if (this.strafeT <= 0) { this.strafeT = 1.4 + Math.random() * 1.6; this.strafe = Math.random() < 0.5 ? -1 : 1; }
    const ranged = hero && !!(me as Hero).def.lights[0].proj;
    let want = ranged ? 7 : boss ? (opening ? 0.4 : alone ? 9 : 5.5) : this.atkCd > 0.5 ? 2.4 : 0.5;
    if (me.hp < me.maxHp * 0.3) want = Math.max(want, boss ? 10 : 6);
    if (bird) { this.raven.fight(sim, me as Companion, lead as Hero, f, it, dt); return; }
    const pr = me.prowl, busy = !!pr && !(pr instanceof Fury) && pr.cd <= 0 && big(f.kind) && !f.deaf && (pr instanceof Jaws ? lead.alive && distXZ(lead.p, f.p) < 9 : f.target !== me); if (busy && !ranged && me.hp > me.maxHp * 0.3) want = Math.min(want, hero ? 1.8 : 2.6); // close enough to get up on its back while it minds the other one
    if (pr instanceof Fury) { // the moment the other one has knocked somebody silly he is on it; and when they crowd the other one, he makes them look round
      this.growlCd -= dt; if (pr.opening) { this.wits -= dt; if (this.wits <= 0) it.heavy = true; if (it.heavy || this.wits > 0) { this.atkCd = Math.max(this.atkCd, 0.5); if (it.heavy) return; } } else this.wits = 0.1 + Math.random() * 0.2; if (pr.ready(f)) { want = 0.4; this.atkCd = Math.max(this.atkCd, 0.4); }
      const c = me as Companion, k = c.def.distract; if (this.growlCd <= 0 && c.distractCd <= 0 && !c.busy && lead.alive && lead === sim.hero) {
        const on = sim.foes.filter((g) => g.alive && g.engaged && g.target === lead && !g.dazed && !g.lured && !g.deaf && distXZ(g.p, lead.p) - g.radius < 4.5 && dist(g.p, c.p) < k.radius * 0.85); if (on.length > 1 || (on.length && (lead.hp < lead.maxHp * 0.5 || on.some((g) => big(g.kind))))) { c.distract(sim); c.distractCd = 3; this.growlCd = (on.some((g) => g.kind === 'warden') ? 22 : 13) + Math.random() * 5; return; } // the other one can still ask for it soon
      }
    }
    const o = pr?.opening; if (!(pr instanceof Fury) && o && o.kind !== 'takedown' && this.atkCd < 0.6 && (o.kind !== 'arm' || (lead.alive && distXZ(lead.p, o.foe.p) < 9)) && (!alone || opening || Math.random() < 0.02)) { it.heavy = true; this.atkCd = 2.6; return; }
    if (me.p.y > f.p.y + 2.4 && !hero && !bird && this.down(sim, me, f.p, it, dt)) return; // not much to be done from up here
    const err = gap - want, los = d < 11 && Math.abs(f.p.y - me.p.y) < 1.2 && (d < 2.5 || boss || sim.phys.sees(me.chest(), f.chest()));
    if (Math.abs(err) > 0.35) {
      if (err > 0 && !los) { if (!this.goTo(sim, me, f.p, it, 0.5, err > 5, dt)) this.down(sim, me, f.p, it, dt); it.face = null; }
      else { this.heat = true; const y = yaw + (err > 0 ? 0 : Math.PI) + this.strafe * (err > 0 ? 0.28 : 0.75); it.mx = Math.sin(y); it.mz = Math.cos(y); it.sprint = (err > 4 || (boss && err < -3)) && (!hero || (me as Hero).stamina > 35); if (it.sprint) it.face = null; }
    } else { this.heat = true; const y = yaw + (this.strafe * Math.PI) / 2; it.mx = Math.sin(y) * 0.55; it.mz = Math.cos(y) * 0.55; }
    if (boss) { const nx = me.p.x + it.mx * 1.6, nz = me.p.z + it.mz * 1.6; if (Math.hypot(nx - ARENA.c[0], nz - ARENA.c[2]) > ARENA.r - 1.5) { const y = yawTo(me.p, { x: ARENA.c[0], y: 0, z: ARENA.c[2] }) + this.strafe * 0.9; it.mx = Math.sin(y); it.mz = Math.cos(y); } }
    if (this.atkCd <= 0 && sim.order !== 'stay' || (this.atkCd <= 0 && gap < 2)) {
      if (ranged ? d < 15 && sim.phys.sees(me.chest(), f.chest()) : gap < (hero ? 1.5 : 1.2)) { const loose = hero && sim.comp.prowl instanceof Fury && sim.comp.prowl.cd <= 0; /* one good blow, and the badger has something to do */ if (Math.random() < (opening ? (loose && f.lured ? 0.75 : 0.4) : loose ? 0.32 : 0.14)) it.heavy = true; else it.light = true; this.atkCd = (hero ? 0.62 : 0.9) + Math.random() * (opening ? 0.2 : 1.1) + (ranged && !f.harried ? 0.5 : 0); }
      else if (!hero && !boss && gap > 2 && gap < 4.4) { it.heavy = true; this.atkCd = 2.4; }
    }
    if (hero && me.hp < me.maxHp * 0.28 && !boss && Math.random() < 0.004) sim.partnerHeal();
  }
  /** Everyone has their own way of not being hit, but nobody does the same thing every time. */
  private answer(me: Hero | Companion, boss: boolean, gap: number): 'dodge' | 'guard' | 'step' | 'late' {
    const r = Math.random(); if (!(me instanceof Hero)) return r < 0.25 && gap > 0.8 ? 'step' : 'dodge'; if (boss || me.stamina < 25) return 'dodge';
    switch (me.def.guard.kind) { case 'shield': return r < 0.62 ? 'guard' : 'dodge'; case 'parry': return r < 0.3 ? 'late' : r < 0.48 ? 'guard' : r < 0.62 ? 'step' : 'dodge'; case 'barrier': return r < 0.38 ? 'guard' : r < 0.5 ? 'step' : 'dodge'; default: return r < 0.3 ? 'step' : 'dodge'; }
  }
  /** Idle companions notice what their species notices: a soft call and a look toward the thing. */
  private curiosity(sim: Sim, me: Companion): void {
    if (this.voice > 0) { return; } this.voice = 2.2;
    const at = (x: number, y: number, z: number) => ({ x, y, z });
    for (const f of sim.foes) if (f instanceof Enemy && f.state === 'hidden' && f.revealed <= 0 && dist(f.p, me.p) < (me.def.id === 'fen' ? 13 : 7)) { f.revealed = 6; me.look = f.p; sim.sfx(me.def.id + '_warn', me.p, 1); sim.emit({ t: 'fx', id: 'warn', x: me.p.x, y: me.p.y + me.height + 0.3, z: me.p.z }); this.voice = 9; return; }
    const spots: Vec3[] = []; for (const g of DIGS) if (g.who === me.def.id && !sim.has(g.id)) spots.push(at(g.p[0], g.p[1], g.p[2]));
    if (me.def.id === 'onyx') for (const c of CLIMBS) spots.push(at(c.p[0], c.p[1], c.p[2]));
    for (const s of spots) if (dist(s, me.p) < 7) { me.look = s; sim.sfx(me.def.id + '_note', me.p, 0.6); sim.emit({ t: 'fx', id: 'notice', x: s.x, y: s.y + 0.7, z: s.z }); this.voice = 14; return; }
  }
  reset(): void { this.raven.reset(); this.path.clear(); this.stuck = 0; this.far = 0; this.goal = null; }
}
export const _ad = angDiff;
