import { ENEMIES, type Defence, type EnemyDef, type Move } from '../data/enemies.ts';
import type { EnemyKind, Spawn } from '../world/entities.ts';
import { Actor, type Action } from './actor.ts';
import { angDiff, clamp, copy, dist, distXZ, fromA, v3, yawTo, type Vec3 } from './math.ts';
import { inReach, quirk, Repertoire, timed } from './moves.ts';
import { PathFollower } from './nav.ts';
import type { Physics } from './physics.ts';
import type { Sim } from './sim.ts';

export type FoeState = 'hidden' | 'idle' | 'look' | 'chase' | 'return' | 'dead';

/** Shared base so targeting, damage and rendering treat ordinary creatures and the Warden alike. */
export abstract class Foe extends Actor {
  readonly foe = true;
  /** A likeness called up by a pilgrim stone, to practise on: nobody is in danger from it, and it counts for nothing. */ readonly echo: boolean = false;
  abstract readonly name: string;
  abstract readonly xp: number;
  target: Actor | null = null;
  /** Seconds this foe stays highlighted for the player. */
  revealed = 0;
  abstract update(sim: Sim, dt: number): void;
  /** Adjusts incoming damage for armour and weak points. */
  abstract take(sim: Sim, dmg: number, poise: number, armorBreak: number, src: Actor | null, from: Vec3): { dmg: number; crit: boolean; blocked: boolean };
  abstract hear(sim: Sim, at: Vec3, loud: number, who: Actor): void;
  /** Somebody calls: it turns to him. `rapt`: and forgets everybody else, so that whatever hits it then shakes it twice as badly. */
  abstract distractBy(sim: Sim, who: Actor, stun: number, rapt?: boolean): void;
  abstract get engaged(): boolean;
  abstract die(sim: Sim): void;
  /** Something is on its back: it tries to throw it off, unless it is in the middle of a blow. */
  mounted(sim: Sim, time: number): void { const a = this.action; if (this.stagger > 0 || (a?.atk && a.t > a.atk.windup * 0.6)) return; this.guarding = false; this.begin('buck', time + 0.25); sim.sfx(this.kind === 'warden' ? 'warden_groan' : this.kind + '_alert', this.p, 0.8); }
  dismounted(): void { if (this.action?.name === 'buck') this.action = null; }
  /** In somebody's jaws: dragged along by the neck, or held fast by one arm. It can do nothing then. */ caught: { by: Actor; how: 'drag' | 'arm' } | null = null;
  seize(sim: Sim, by: Actor, how: 'drag' | 'arm', time: number): void { this.caught = { by, how }; this.guarding = this.crouch = false; this.stagger = 0; this.begin(how === 'drag' ? 'dragged' : 'gripped', time); sim.sfx(this.kind === 'warden' ? 'warden_groan' : this.kind + '_alert', this.p, 0.9); }
  /** Let go of again, and perhaps in no state to do anything for some seconds. */
  freed(_sim: Sim, _daze: number): void { this.caught = null; if (this.alive) this.action = null; }
  /** Turned to whoever growled at it, and minding nothing else. */ get lured(): boolean { return this.stagger > 0 && this.action?.name === 'taunt'; }
  /** Knocked silly: it cannot do anything, and knows it. */ get dazed(): boolean { return this.stagger > 0 && !this.lured; }
  /** It stays in the state it is in for at least that much longer. */
  pin(time: number): void { if (this.stagger <= 0 || this.stagger >= time) return; const a = this.action; if (a) { const u = Math.min(0.72, a.t / a.dur); // it lies where it is, and has not begun to get up
    a.dur = time / (1 - u); a.t = u * a.dur; } this.stagger = time; }
  /** Somebody is at its eyes: it turns after him and strikes at the air, and has no thought for anybody else. */ harried: { by: Actor; t: number } | null = null;
  /** In its face, for so much longer. A blow that is on its way still lands. */
  harass(sim: Sim, by: Actor, time: number): void {
    if (!this.alive || this.deaf || this.caught) return; if (this.harried) { this.harried.t = time; return; } this.harried = { by, t: time }; const a = this.action; this.guarding = this.crouch = false; if (a && !(a.atk && a.t > a.atk.windup * 0.8 && a.t < a.atk.windup + a.atk.active) && this.stagger <= 0) this.action = null; this.hear(sim, by.p, 20, by);
  }
  released(): void { if (this.harried) this.harried.t = Math.min(this.harried.t, 0.45); }
  /** Cannot be hurt just now. */ get deaf(): boolean { return false; }
}

/** Metres from one footfall to the next. */
const STRIDE: Partial<Record<EnemyKind, number>> = { skitterer: 0.7, goblin: 0.7, raider: 0.7, pothelm: 0.66, thornshot: 0.9, crawler: 0.95, skullmother: 1.25, champion: 1.05, warbraid: 1.25, longbow: 1.3 };
/** What a blow must have to go straight through a guard: every hero's heavy strike does. */
const THROUGH = 0.25;
/** The deepest step down, in metres, that anything takes of its own accord. */
const DROP = 1.1;

export class Enemy extends Foe {
  readonly def: EnemyDef; readonly spawn: Spawn; readonly home: Vec3; protected override readonly shy = true;
  state: FoeState = 'idle'; protected seen = 0; protected lost = 0; protected lookT = 0; private wanderT = 1; protected goal: Vec3 | null = null;
  /** Seconds without a sight of anyone before the hunt is given up. */ protected patience = 7; /** How far from home it will follow. */ protected leash = 26;
  readonly name: string; readonly xp: number; /** Where whoever it hunts was seen last. */ private readonly spoor: Vec3 = { x: 0, y: 0, z: 0 };
  /** How far it has got with noticing somebody, 0..1. */ get wary(): number { return this.state === 'chase' ? 1 : this.state === 'look' ? Math.max(0.5, Math.min(0.95, this.seen)) : Math.min(0.95, this.seen); }
  /** Called to the side of the Stone Warden, or come with an ambush: neither gives up nor goes home. */ band: 'watch' | 'swarm' | 'wave' | null = null;
  /** Looks on from where it stands, until it has been called or provoked. */ waiting = false; called = false;
  /** Seconds for which it goes round with the others before it strikes at anybody. */ hold = 0;
  /** On its way down into the fight. */ private descent: { from: Vec3; to: Vec3; t: number; dur: number; rise: number } | null = null; private coil = 0;
  get arriving(): boolean { return !!this.descent; }
  override get deaf(): boolean { return this.waiting || !!this.descent; }
  armor = 0; deadT = 0; protected cds: number[]; protected path = new PathFollower(); private lockT = 0; private strafe = 1; private strafeT = 0; private stepD = 0; private stuck = 0; private readonly mark: Vec3 = v3(); private slog = 0; private hops = 0; private voice = 0; private pace = 1;
  /** What it did lately: blows and ways out of them. */ readonly did = new Repertoire(); protected readonly evaded = new Repertoire();
  /** 0 bold, 1 wary. The same creature is always the same. */ readonly nerve: number;
  /** Seconds until it can look after itself again; how much it has been knocked about in the last moments; seconds of standing off after a blow. */
  protected wardT = 0.2; /** Scales how often it does. */ protected care = 1; private wards: number[]; protected battered = 0; private easeT = 0;
  /** What it goes straight on to, and the blows and shots it has already made up its mind about. */
  private next: string | null = null; private readonly weighed = new WeakSet<object>();
  constructor(sp: Spawn, phys: Physics) {
    const d = ENEMIES[sp.kind]; super(sp.kind, phys, Math.min(d.radius, 0.62), Math.max(d.height, d.radius * 1.3), 0.42);
    this.def = d; this.spawn = sp; this.home = fromA(sp.p); copy(this.safe, this.home); this.name = d.name; this.xp = d.xp; this.hp = this.maxHp = d.hp; this.armor = d.armor ?? 0;
    this.cds = d.attacks.map(() => 0.6 + Math.random()); this.body.teleport(sp.p[0], sp.p[1] + 0.05, sp.p[2]); copy(this.prev, this.p); this.yaw = this.prevYaw = (sp.yaw ?? Math.random() * 360) * Math.PI / 180;
    if (sp.hidden) this.state = 'hidden';
    if (sp.group === 'ambush') { this.state = 'chase'; this.alert = 1; }
    this.nerve = quirk(sp.p, 1); this.wards = (d.defend ?? []).map(() => Math.random() * 0.6);
    this.extra = { armor: this.armor, eyes: sp.hidden ? 0.15 : 0.5, build: quirk(sp.p, 2), hue: quirk(sp.p, 3), nerve: this.nerve, flip: 0, guise: sp.guise ?? Math.floor(quirk(sp.p, 4) * 2.999) };
  }
  get engaged(): boolean { return this.state === 'chase' && this.alive; }
  /** Fights hand to hand and with others of its kind at its side, see `Pack`; or shoots, and then it waits for other shots and not for blows. */
  get melee(): boolean { return false; } get far(): boolean { return false; }
  /** Goes for this one and for nobody else for a while. */
  focus(T: Actor): void { if (!this.alive || this.deaf) return; this.target = T; this.lockT = 2.5; this.lost = 0; }
  /** That one first, and at once. */
  urge(T: Actor): void { this.focus(T); for (let i = 0; i < this.cds.length; i++) this.cds[i] = Math.min(this.cds[i], 0.08); this.easeT = 0; }
  private roundT = 0; private jamT = 0;
  /** Round to the side of them where the other one is not. False when it stands there, or has nothing to do there, or there is no way. */
  protected round(sim: Sim, dt: number, T: Actor, gap: number, R: number): boolean {
    this.roundT -= dt; const p = sim.pack.of(this); if (p?.part !== 'flank' || gap > 9 || this.roundT > 0 || Math.abs(T.p.y - this.p.y) > 0.8) return false; const at = yawTo(T.p, this.p), d = angDiff(yawTo(T.p, p.front.p) + Math.PI + p.side * 0.4, at); if (Math.abs(d) < 0.5) { this.jamT = 0; return false; }
    this.jamT = this.speed < this.def.run * 0.25 ? this.jamT + dt : 0; if (this.jamT > 0.7) { this.jamT = 0; this.roundT = 3; return false; }
    const r = clamp((distXZ(this.p, T.p) - R) / 1.5, -1, 1); this.steer(sim, at + Math.sign(d) * (Math.PI / 2) * (1 + r * 0.55), this.def.run, dt, gap < 4 ? yawTo(this.p, T.p) : null); return true;
  }

  update(sim: Sim, dt: number): void {
    const d = this.def;
    this.revealed -= dt; this.voice -= dt;
    if (this.state === 'dead') { this.deadT += dt; this.walkMove(0, 0, 20, dt); if (this.action) this.action.t += dt; return; }
    for (let i = 0; i < this.cds.length; i++) this.cds[i] -= dt; for (let i = 0; i < this.wards.length; i++) this.wards[i] -= dt; this.wardT -= dt; this.easeT -= dt; this.extra.jolt = Math.max(0, (this.extra.jolt ?? 0) - dt / 0.22); this.battered = Math.max(0, this.battered - dt * 0.55);
    this.extra.armor = this.armor; this.extra.eyes = clamp((this.extra.eyes ?? 0) + (this.state === 'hidden' ? -dt : dt) * 1.5, this.state === 'hidden' ? 0.12 : 0, 0.5 + this.alert * 0.5);
    this.hold -= dt; if (this.descent) { this.arrive(sim, dt); return; } if (this.waiting) { this.lookOn(sim, dt); return; }
    if (this.caught) { this.seen = 1.2; this.alert = 1; if (this.action) this.action.t += dt; if (this.caught.how === 'arm') this.walkMove(0, 0, 18, dt); return; }
    if (this.stagger > 0) { const l = this.lured; this.stagger -= dt; if (this.stagger <= 0) { if (!l) this.poise = 0; this.action = null; } else if (this.action) this.action.t += dt; this.walkMove(0, 0, 18, dt); if (l && this.target) { this.look = this.target.chest(); this.face(yawTo(this.p, this.target.p), 5, dt); } return; }
    if (this.harried) { this.flail(sim, dt); return; }
    this.poise = Math.max(0, this.poise - dt * d.poise * (this.hurt < 1.3 ? 0.06 : 0.12)); // no time to find its feet between two blows
    // ---- senses
    let best: Actor | null = null, bs = 0;
    for (const a of sim.party) { const s = this.see(sim, a); if (s > bs) { bs = s; best = a; } }
    this.seen = clamp(this.seen + (bs > 0 ? bs * dt * 2.4 : -dt * 0.35), 0, 1.2);
    if (this.state !== 'chase' && this.seen >= 1 && best) this.alarm(sim, best, true);
    this.alert = this.state === 'chase' ? 1 : this.state === 'look' ? 0.5 : this.seen * 0.5;
    if (this.def.defend && this.state === 'chase') this.watch(sim);
    if (this.state !== 'hidden' && this.clamber(sim, dt)) return;
    if (this.action) { this.act(sim, dt); return; }
    switch (this.state) {
      case 'hidden': case 'idle': this.idle(sim, dt); break;
      case 'look': this.investigate(sim, dt); break;
      case 'return': if (this.go(sim, this.home, d.walk * 1.6, dt)) { this.state = this.spawn.hidden ? 'hidden' : 'idle'; this.hp = this.maxHp; } break;
      case 'chase': this.chase(sim, dt, bs > 0 ? best : null); break;
    }
  }
  /** Turns after whoever is at its eyes, and hits nothing. */
  private flail(sim: Sim, dt: number): void {
    const h = this.harried!, a = this.action; h.t -= dt; if (this.state !== 'chase') this.alarm(sim, h.by, true); this.alert = 1; this.seen = 1.2; this.lost = 0; this.look = h.by.chest(); this.guarding = this.crouch = false; this.next = null;
    if (a?.atk) { this.act(sim, dt); if (this.action?.atk) return; } else if (a && (a.t += dt) >= a.dur) this.action = null;
    if (!this.action && h.t > 0.3) { this.extra.flail = this.extra.flail ? 0 : 1; this.begin('swat', 0.86); if (Math.random() < 0.5) sim.sfx(this.kind + '_curious', this.p, 0.7); }
    const y = yawTo(this.p, h.by.p); this.face(y, 4.2, dt); this.walkMove(-Math.sin(y) * 0.45, -Math.cos(y) * 0.45, 6, dt);
    if (h.t > 0 && h.by.alive && this.alive) return; this.harried = null; if (this.action?.name === 'swat') this.action = null; this.target = h.by; this.lockT = 0.7; for (let i = 0; i < this.cds.length; i++) this.cds[i] = Math.max(this.cds[i], 0.35);
  }
  /** Leaps, or lets go, and comes down at `to`: `coil` seconds of gathering itself, `dur` in the air, `rise` metres up first. */
  descend(to: Vec3, coil: number, dur: number, rise: number): void { this.waiting = this.guarding = false; this.stagger = 0; this.look = null; this.descent = { from: { ...this.p }, to: { ...to }, t: -coil, dur, rise }; this.coil = coil; this.begin('leap', coil + dur); }
  private arrive(sim: Sim, dt: number): void {
    const w = this.descent!, p = this.p, x0 = p.x, y0 = p.y, z0 = p.z, was = w.t; w.t += dt; this.stagger = 0; if (this.action?.name !== 'leap') this.begin('leap', this.coil + w.dur); this.action!.t = Math.min(this.coil + w.t, this.action!.dur * 0.999); this.face(yawTo(w.from, w.to), 6, dt);
    if (w.t < 0) { this.walkMove(0, 0, 20, dt); return; } if (was < 0) { w.from = { ...p }; sim.sfx(this.def.big ? this.kind + '_leap' : this.kind === 'skitterer' ? 'skitterer_leap' : this.kind + '_alert', p, 0.9); }
    const u = Math.min(1, w.t / w.dur), h = Math.max(0, w.from.y - w.to.y), a = 2 * w.rise + 2 * Math.sqrt(w.rise * (w.rise + h)); this.body.setSnap(false); this.body.teleport(w.from.x + (w.to.x - w.from.x) * u, w.from.y + a * u - (a + h) * u * u, w.from.z + (w.to.z - w.from.z) * u);
    this.mode = 'air'; this.body.grounded = false; this.vel.x = (p.x - x0) / dt; this.vel.y = (p.y - y0) / dt; this.vel.z = (p.z - z0) / dt; if (u < 1) return;
    this.descent = null; this.mode = 'ground'; this.body.grounded = true; this.body.setSnap(true); this.vel.x = this.vel.y = this.vel.z = 0; this.airT = 0; copy(this.safe, w.to); this.landed(sim);
  }
  /** Down among them, and it knows what it came for. */
  protected landed(sim: Sim): void { copy(this.home, this.p); copy(this.safe, this.p); this.led = true; this.pitT = 0; /* no way leads back up to where it came from: it belongs down here now */ this.state = 'chase'; this.target = sim.hero; this.alert = 1; this.seen = 1.2; this.lost = 0; this.begin('land', 0.42); sim.fx('dust', this.p, 0.7); sim.sfx(this.def.big ? this.kind + '_land' : this.kind === 'skitterer' ? 'skitter_hop' : 'goblin_tumble', this.p, 0.9); }
  /** Up there it only watches them. */
  protected lookOn(sim: Sim, dt: number): void { this.state = 'idle'; this.alert = 0.15; this.seen = 0; this.look = sim.hero.chest(); this.walkMove(0, 0, this.def.accel, dt); if (this.action && (this.action.t += dt) >= this.action.dur) this.action = null; }
  /** Visibility of an actor, 0..1 per second scale. */
  protected see(sim: Sim, a: Actor): number {
    if (!a.alive) return 0;
    const stealth = sim.visibility(a); if (stealth <= 0) return 0;
    const d = this.def, dd = dist(this.p, a.p), range = d.sight * (this.state === 'chase' ? 1.7 : this.state === 'hidden' ? 0.55 : 1) * stealth;
    if (dd > range) return 0;
    const off = Math.abs(angDiff(yawTo(this.p, a.p), this.yaw)) * 57.3;
    if (off > d.fov / 2 && this.state !== 'chase' && dd > 1.7) return 0;
    if (!sim.phys.sees(this.eye(), a.chest())) return 0;
    return clamp(1.4 - dd / range, 0.25, 1);
  }
  protected eye(): Vec3 { return { x: this.p.x, y: this.p.y + this.height * 0.85, z: this.p.z }; }
  hear(sim: Sim, at: Vec3, loud: number, who: Actor): void {
    if (!this.alive || this.deaf || this.state === 'chase') return;
    const dd = dist(this.p, at) / this.def.hearing; if (dd > loud) return;
    // solid rock muffles
    if (dd > loud * 0.45 && !sim.phys.sees(this.eye(), { x: at.x, y: at.y + 0.8, z: at.z })) return;
    if (dd < loud * 0.22 && dd < 3.4 && sim.visibility(who) > 0) { this.alarm(sim, who, true); return; }
    this.seen = Math.min(0.9, this.seen + 0.14);
    if (this.state === 'hidden' && dd > 5) return;
    if (this.state !== 'look') { this.lookT = 4.5; sim.sfx(this.kind + '_curious', this.p, 0.6); }
    this.state = 'look'; this.goal = { ...at };
  }
  alarm(sim: Sim, who: Actor, spread: boolean): void {
    if (!this.alive) return; if (this.deaf) { this.called = true; return; }
    const was = this.state; this.state = 'chase'; this.target ??= who; if (was !== 'chase') this.target = who; this.lost = 0; this.seen = 1.2;
    if (was !== 'chase') {
      sim.sfx(this.kind + '_alert', this.p, 1); sim.fx('alert', this.chest());
      if (was === 'hidden') { this.begin('emerge', 0.8); sim.fx('dust', this.p, 0.8); }
      if (this.cds.length > 1) this.cds[1] = Math.max(this.cds[1], 1.4);
      sim.enterCombat();
    }
    if (spread) for (const f of sim.foes) if (f !== this && f instanceof Enemy && f.alive && f.state !== 'chase' && dist(f.p, this.p) < (f.spawn.group === this.spawn.group ? (this.def.big && f.def.big ? 26 : 16) : 7)) f.alarm(sim, who, false);
  }
  private rapt = false;
  distractBy(sim: Sim, who: Actor, stun: number, rapt = false): void {
    if (this.deaf) { this.called = true; return; } this.rapt = rapt; if (this.state === 'hidden') { this.alarm(sim, who, false); return; }
    this.state = 'chase'; this.target = who; this.lockT = 3.5 + stun; this.alert = 1; this.lost = 0; this.guarding = false;
    if (!this.action || this.action.t < (this.action.atk?.windup ?? 0)) { this.stagger = stun; this.begin('taunt', stun + 0.05); }
  }
  // ---- calm behaviour
  protected idle(sim: Sim, dt: number): void {
    if (this.state === 'hidden') { this.crouch = true; this.walkMove(0, 0, 10, dt); return; }
    this.crouch = false; this.wanderT -= dt;
    if (this.goal) { if (this.go(sim, this.goal, this.def.walk, dt) || this.wanderT < -7) { this.goal = null; this.wanderT = 1.5 + Math.random() * 4; } return; }
    this.walkMove(0, 0, 10, dt);
    if (this.wanderT <= 0) { const a = Math.random() * 6.28, r = 1.2 + Math.random() * 2.6; this.goal = sim.nav.nearest(this.navKind, { x: this.home.x + Math.cos(a) * r, y: this.home.y, z: this.home.z + Math.sin(a) * r }); this.wanderT = 0; if (Math.random() < 0.4) sim.sfx(this.kind + '_idle', this.p, 0.5); }
  }
  protected investigate(sim: Sim, dt: number): void {
    this.crouch = false; this.lookT -= dt; if (this.goal) this.look = this.goal;
    const there = !this.goal || this.go(sim, this.goal, this.def.walk * 1.5, dt);
    if (there) { this.walkMove(0, 0, 10, dt); this.yaw += Math.sin(sim.time * 1.7 + this.uid) * dt * 1.4; }
    if (this.lookT <= 0) { this.state = 'return'; this.look = null; this.goal = null; this.seen = 0; }
  }
  protected get navKind(): 'human' | 'small' { return this.def.height > 0.95 ? 'human' : 'small'; }
  /** Paths to a point. Returns true on arrival. */
  protected go(sim: Sim, to: Vec3, speed: number, dt: number): boolean {
    // running on the spot against a low bank: hop it, and after a few tries take this for the end of the road
    this.slog += dt; if (dist(this.p, this.mark) > 0.6 || this.slog > 2.5) { copy(this.mark, this.p); this.slog = 0; this.hops = 0; }
    else if (this.slog > 0.6 && this.kind !== 'crawler' && this.body.grounded) { this.slog = 0; if (++this.hops > 3) { this.hops = 0; this.path.clear(); return true; } this.vel.y = 4.3; this.body.grounded = false; }
    if (distXZ(this.p, to) < 0.7) { this.walkMove(0, 0, this.def.accel, dt); return true; }
    const c = this.path.update(sim.nav, this.navKind, this.p, to, dt, 0.9);
    if (!c || (this.path.blocked && this.path.i >= this.path.pts.length - 1)) { this.walkMove(0, 0, this.def.accel, dt); this.stuck += dt; if (this.stuck > 2) { this.stuck = 0; return true; } return false; }
    this.steer(sim, Math.atan2(c.x - this.p.x, c.z - this.p.z), speed, dt, null, Math.min(0.9, distXZ(this.p, c) + 0.05));
    return false;
  }
  /** On its feet with nothing to step on ahead: a rush ends here. */
  protected brink(sim: Sim, x: number, z: number): boolean { const l = this.radius + 0.45; return this.body.grounded && !Number.isFinite(sim.phys.ground(this.p.x + x * l, this.p.y, this.p.z + z * l, 1.1, DROP)); }
  /** Whether there is floor all the way to someone close by, looked up a few times a second. */
  protected level(sim: Sim, to: Vec3, dt: number): boolean {
    if ((this.levelT -= dt) > 0) return this.flat; this.levelT = 0.25; const l = distXZ(this.p, to), n = Math.ceil(l / 0.7); let y = this.p.y; this.flat = true;
    for (let i = 1; i < n && this.flat; i++) { const g = sim.phys.ground(this.p.x + (to.x - this.p.x) * i / n, y, this.p.z + (to.z - this.p.z) * i / n, 0.8, DROP); if (Number.isFinite(g)) y = g; else this.flat = false; }
    return this.flat;
  }
  /** Whether a way leads home from here. A ledge or the top of a crate can be walked on and still lead nowhere. */
  private rooted(sim: Sim, at: Vec3): boolean { return sim.nav.path(this.navKind, at, this.home).complete; }
  /** Fallen into a channel, or come to stand on a crate or ledge that no path leads away from: gathers itself and scrambles back. True while it is at it. */
  private clamber(sim: Sim, dt: number): boolean {
    if (this.p.y < -62) { this.climb = null; this.putBack(sim); return false; } // below everything there is
    const c = this.climb;
    if (c) {
      c.t += dt; const x = c.to.x - this.p.x, z = c.to.z - this.p.z, l = Math.hypot(x, z) || 1, v = Math.min(3.6, l * 8); this.face(Math.atan2(x, z), this.def.turn * 2, dt); this.walkMove(x / l * v, z / l * v, 400, dt);
      if (c.t > 1.8 || (c.t > 0.2 && this.body.grounded && l < 0.3) || (c.t > 0.3 && this.p.y < c.from + 0.3 && c.to.y > c.from - 0.5)) { this.climb = null; this.pitT = 0; this.levelT = 0; this.path.clear(); } return true;
    }
    if ((this.meshT -= dt) <= 0) { this.meshT = 0.2; this.held = dist(this.p, this.was) < 0.03; copy(this.was, this.p); } // held: wedged between two things, feet on neither
    if (this.meshT === 0.2 && (this.body.grounded || this.held)) {
      const q = sim.nav.nearest(this.navKind, this.p, 0.6);
      const on = !!q && Math.abs(q.y - this.p.y) < 0.6;
      if (on && ((this.rootT -= 0.2) <= 0 || Math.abs(this.p.y - this.safe.y) > 0.6)) { this.rootT = 0.8; this.led = this.rooted(sim, q!); }
      if (on && this.led) { copy(this.safe, this.p); this.pitT = 0; this.falls = 0; } else this.pitT += 0.2;
    }
    if (this.pitT < 0.6 || this.action || !(this.body.grounded || this.held)) return false;
    if (this.falls++ > 2) { this.putBack(sim); return false; } // no way up at all
    let near: Vec3 | null = null; // up out of a pit, else down from a height, and only to where a way leads on
    for (const up of [1.6, -0.6, -2.2]) { const q = sim.nav.nearest(this.navKind, { x: this.p.x, y: this.p.y + up, z: this.p.z }, 2.6); if (q && dist(q, this.p) > 0.5 && this.rooted(sim, q)) { near = q; break; } }
    const to = near && this.falls < 2 ? near : { ...this.safe };
    { const x = to.x - this.p.x, z = to.z - this.p.z, l = Math.hypot(x, z) || 1, inner = sim.nav.nearest(this.navKind, { x: to.x + x / l * this.radius, y: to.y, z: to.z + z / l * this.radius }, 0.3); if (inner && Math.abs(inner.y - to.y) < 0.5) { to.x = inner.x; to.y = inner.y; to.z = inner.z; } } // well clear of the rim
    this.climb = { to, t: 0, from: this.p.y }; this.vel.y = Math.sqrt(30 * (Math.max(0, to.y - this.p.y) + 0.45)); this.body.grounded = false; sim.fx('dust', this.p, 0.7); sim.sfx(this.kind + '_step', this.p, 0.8); return true;
  }
  /** Back to the last place that was good to stand on. */
  private putBack(sim: Sim): void { this.falls = 0; this.pitT = 0; this.vel.y = 0; this.body.teleport(this.safe.x, this.safe.y + 0.05, this.safe.z); copy(this.prev, this.p); sim.fx('dust', this.p, 1); }
  private climb: { to: Vec3; t: number; from: number } | null = null; private readonly safe: Vec3 = v3(); private readonly was: Vec3 = v3(); private held = false; private rootT = 0; private led = true; private pitT = 0; private meshT = 0; private falls = 0; private levelT = 0; private flat = true;
  protected steer(sim: Sim, yaw: number, speed: number, dt: number, face: number | null = null, ahead = 0.9): void {
    let ax = Math.sin(yaw), az = Math.cos(yaw);
    for (const f of sim.foes) if (f !== this && f.alive) { const dx = this.p.x - f.p.x, dz = this.p.z - f.p.z, l = Math.hypot(dx, dz), m = this.radius + f.radius + 0.5; if (l < m && l > 0.01 && Math.abs(f.p.y - this.p.y) < 1.5) { const k = (m - l) / m * 1.6; ax += (dx / l) * k; az += (dz / l) * k; } }
    const l = Math.hypot(ax, az) || 1; ax /= l; az /= l;
    const g = sim.phys.ground(this.p.x + ax * ahead, this.p.y, this.p.z + az * ahead, 1.1, DROP); if (!Number.isFinite(g) && this.body.grounded) speed = 0;
    this.walkMove(ax * speed, az * speed, this.def.accel, dt); this.face(face ?? Math.atan2(ax, az), this.def.turn, dt);
    this.stepD += this.speed * dt; if (this.stepD > (STRIDE[this.spawn.kind] ?? 1.4)) { this.stepD = 0; sim.sfx(this.kind + '_step', this.p, 0.45); }
  }
  // ---- fighting
  private pickTarget(sim: Sim, visible: Actor | null, dt: number): void {
    this.lockT -= dt;
    if (this.target && this.target.alive && this.lockT > 0) return;
    let best: Actor | null = null, bs = -1e9;
    for (const a of sim.party) { if (!a.alive || sim.visibility(a) <= 0) continue; const s = -dist(a.p, this.p) + (a === this.target ? 2.4 : 0) + (a === sim.hero ? (!this.band ? 1.5 : sim.control === 'companion' ? 7 : 3.5) : 0) - (this.band && a.p.y > this.p.y + 2.5 ? 12 : 0) + (a === visible ? 2 : 0) - (this.reachable(a) ? 0 : 12); if (s > bs) { bs = s; best = a; } }
    if (best && best !== this.target) { this.target = best; this.lockT = 1.5; }
    if (!best) this.target = null;
  }
  protected reachable(a: Actor): boolean { return a.p.y - this.p.y < 1.9 && this.p.y - a.p.y < 2.6 && a.mode !== 'climb'; }
  /** Chooses whom to go after and how long to keep at it. Returns null when the hunt is over. */
  protected quarry(sim: Sim, dt: number, visible: Actor | null): Actor | null {
    this.pickTarget(sim, visible, dt);
    const t = this.target;
    if (visible) this.lost = 0; else this.lost += dt; if (t && !this.lostTrack(t)) copy(this.spoor, t.p); else if (t) this.lost += dt * 1.3;
    if (this.band) { this.lost = 0; if (!t) this.walkMove(0, 0, 12, dt); return t; } // it has been called, and here it stays
    if (!t || this.lost > this.patience || distXZ(this.p, this.home) > (this.spawn.group === 'ambush' || this.band ? 60 : this.leash)) { if (this.spawn.group === 'ambush' && sim.has('camp_secured') === false) { this.target = sim.hero; this.lost = 0; } else { this.state = 'return'; this.target = null; this.look = null; this.seen = 0; this.path.clear(); return null; } }
    return this.target;
  }
  /** It keeps so low that nobody knows where it is any more. */
  private lostTrack(t: Actor): boolean { return t.stalking && this.lost > 0.6; }
  /** Goes to where it saw them last and looks about. */
  protected astray(sim: Sim, T: Actor, dt: number): boolean {
    if (!this.lostTrack(T)) return false; this.guarding = false; this.look = this.spoor; if (this.go(sim, this.spoor, this.def.walk * 1.7, dt)) { this.walkMove(0, 0, 12, dt); this.yaw += Math.sin(sim.time * 1.9 + this.uid) * dt * 1.8; } return true;
  }
  /** How close it stands when it waits for an opening. */ protected get near(): number { return this.def.attacks[0].max * 0.8; }
  protected chase(sim: Sim, dt: number, visible: Actor | null): void {
    this.crouch = false; const T = this.quarry(sim, dt, visible); if (!T || this.astray(sim, T, dt)) return;
    const d = this.def, flat = distXZ(this.p, T.p), gap = flat - T.radius - this.radius * 0.6, yaw = yawTo(this.p, T.p), off = Math.abs(angDiff(yaw, this.yaw)), los = sim.phys.sees(this.eye(), T.chest());
    this.look = T.p;
    this.chatter(sim);
    const level = gap < 1 ? (this.flat = true) : this.level(sim, T.p, dt); // a gap in the floor between them: no rushing across, no waiting at the rim either
    if (los && this.reachable(T) && sim.mayAttack(this)) { const k = this.option(gap, off); if (k) { this.launch(sim, k, yaw); return; } }
    if (los && level && this.round(sim, dt, T, gap, this.near + T.radius + this.radius + 1.1)) return; const near = this.near;
    if (level && (gap < near || ((!sim.mayAttack(this) || this.easeT > 0) && gap < 3.6 && los))) { // hold the ring and circle until an opening
      this.strafeT -= dt; if (this.strafeT <= 0) { this.strafeT = 1 + Math.random() * 1.8; this.strafe = Math.random() < 0.5 ? -1 : 1; this.pace = 0.5 + Math.random() * 0.6; }
      const want = near + (sim.mayAttack(this) ? (this.easeT > 0 ? 1.1 : -0.2) : 1.5), r = clamp((gap - want) * 1.2, -1, 1);
      if (this.kind === 'crawler' || (Math.abs(r) < 0.12 && this.kind === 'stalker')) { this.walkMove(0, 0, d.accel, dt); this.face(yaw, d.turn, dt); return; }
      this.steer(sim, yaw + this.strafe * (Math.PI / 2) * (1 - r * 0.7), d.walk * 1.7 * this.pace, dt, yaw); return;
    }
    // straight at them is only one way of arriving: each comes in on a curve of its own, so a pack closes from several sides
    if (los && flat < 9 && Math.abs(T.p.y - this.p.y) < 0.8 && level) this.steer(sim, yaw + (this.kind === 'crawler' ? 0 : (this.extra.build - 0.5) * 1.3 * clamp((gap - 1.6) / 4, 0, 1)), d.run, dt);
    else if (this.go(sim, T.p, d.run, dt) || (this.path.blocked && !los)) { this.walkMove(0, 0, d.accel, dt); this.face(yaw, d.turn, dt); }
  }
  /** Whether it has in hand what a move takes. */
  protected able(_k: { anim: string; arm?: 0 | 1 }): boolean { return true; }
  /** Something it can do from here, preferably not what it did last. */
  protected option(gap: number, off: number, not = ''): Move | null {
    const A = this.def.attacks, n = this.nerve, worn = this.did.worn, fits = (k: Move): boolean => k.anim !== not && this.able(k) && inReach(k, gap, off) && (this.flat || !!k.proj || !((k.lunge ?? 0) > 2)) && (!k.wide || off > 0.6 || Math.random() < 0.35); let can = A.filter((k, i) => this.cds[i] <= 0 && fits(k));
    if (worn && can.length && can.every((k) => k.anim === worn)) { const other = A.filter((k) => k.anim !== worn && fits(k)); if (other.length) can = other; } // rather something it has only just done than the same a third time
    const id = this.did.pick(can.map((k) => ({ id: k.anim, w: (k.w ?? 1) * (k.proj ? 0.6 + 0.8 * n : (k.lunge ?? 0) > 6 ? 1.4 - 0.8 * n : k.wide && off > 0.9 ? 3 : 1) }))); return can.find((k) => k.anim === id) ?? null;
  }
  /** Starts a move, or the pretence of one. `quick` shortens the wind-up of something that follows straight on. */
  protected launch(sim: Sim, k: Move, yaw: number, quick = 1): void {
    const A = this.def.attacks, i = A.indexOf(k), slow = 0.85 + 0.35 * this.nerve, rest = (0.55 + Math.random() * 0.85) * slow, at = { dirX: Math.sin(yaw), dirZ: Math.cos(yaw) };
    this.cds[i] = k.cd * (0.85 + Math.random() * 0.5) * slow * (this.did.past.at(-1) === k.anim ? 1.9 : 1); // twice running is enough
    for (let j = 0; j < A.length; j++) if (j !== i) this.cds[j] = Math.max(this.cds[j], k.windup + k.active + k.recover + rest);
    this.did.note(k.anim); if (Math.random() < 0.75) this.extra.flip = 1 - (this.extra.flip ?? 0); this.next = null; sim.sfx(this.kind + '_windup', this.p, 0.8);
    const f = k.feint; if (f && quick === 1 && Math.random() < f.p) { const a = this.begin(f.anim, f.time, at); a.done = () => { const T = this.target; if (!T) return; const y = yawTo(this.p, T.p), o = this.option0(sim, T, k.anim); if (o) this.launch(sim, o, y, 0.85); }; return; }
    this.attack(timed(k, quick), at); let r = Math.random() * (0.7 + 0.6 * this.nerve); for (const [n, p] of k.then ?? []) { if (n === this.did.worn) continue; r -= p; if (r < 0) { this.next = n; break; } }
    this.easeT = Math.random() < 0.3 + 0.35 * this.nerve ? k.windup + k.active + k.recover + 0.7 + Math.random() : 0;
  }
  /** Any move that reaches `T` now, whether or not it has rested from it. */
  private option0(sim: Sim, T: Actor, not: string): Move | null {
    if (!sim.mayAttack(this)) return null; const gap = distXZ(this.p, T.p) - T.radius - this.radius * 0.6, off = Math.abs(angDiff(yawTo(this.p, T.p), this.yaw)), can = this.def.attacks.filter((k) => k.anim !== not && this.able(k) && inReach(k, gap, off, 0.3));
    const id = this.did.pick(can.map((k) => ({ id: k.anim, w: k.w ?? 1 }))); return can.find((k) => k.anim === id) ?? null;
  }
  /** Goes straight on to a named move if it would still reach. */
  protected follow(sim: Sim, name: string, quick: number): boolean {
    const T = this.target, k = this.def.attacks.find((m) => m.anim === name); if (!T?.alive || !k || !this.able(k) || !this.reachable(T) || !sim.mayAttack(this) || !sim.phys.sees({ x: this.p.x, y: this.p.y + this.height * 0.8, z: this.p.z }, T.chest())) return false;
    const yaw = yawTo(this.p, T.p), gap = distXZ(this.p, T.p) - T.radius - this.radius * 0.6; if (!inReach(k, gap, Math.abs(angDiff(yaw, this.yaw)) * (k.wide ? 1 : 0.6), 0.6)) return false;
    this.action = null; this.launch(sim, k, yaw, quick); return true;
  }

  // ---- looking after itself
  /** Sees a blow or a shot on its way and decides, once for each, whether to do something about it. */
  protected watch(sim: Sim): void {
    const a = this.action; if (this.wardT > 0 || (a && !(a.atk && this.phase > 2.55))) return;
    for (const p of sim.party) {
      const b = p.action, k = b?.atk; if (!b || !k || k.proj || b.fired || !p.alive || this.weighed.has(b) || b.t < Math.min(0.09, k.windup * 0.4)) continue; this.weighed.add(b);
      const gap = distXZ(this.p, p.p) - this.radius - p.radius, to = yawTo(p.p, this.p); if (gap > Math.max(k.range ?? 0, k.blast ?? 0) + (k.lunge ?? 0) * 0.12 + 0.2 || sim.visibility(p) <= 0 || !this.faces(p.p)) continue;
      if ((k.arc ?? 360) < 300 && Math.abs(angDiff(to, Math.atan2(b.dirX, b.dirZ))) > 0.9) continue; if (this.consider(sim, p, p.p, false, (k.armorBreak ?? 0) >= THROUGH)) return;
    }
    for (const q of sim.combat.projectiles) {
      if (q.owner.foe || q.dead > 0 || q.rest !== undefined || this.weighed.has(q)) continue; const dx = this.p.x - q.p.x, dz = this.p.z - q.p.z, d = Math.hypot(dx, dz), v = Math.hypot(q.v.x, q.v.z) || 1, along = (dx * q.v.x + dz * q.v.z) / v;
      if (along <= 0 || along / v > 0.34 || Math.abs(dx * q.v.z - dz * q.v.x) / v > this.radius + 0.6 || Math.abs(q.p.y - this.p.y) > 2.4) continue; this.weighed.add(q); if (d > 0.8 && this.faces(q.p) && this.consider(sim, q.owner, q.p, true, false)) return;
    }
  }
  private faces(at: Vec3): boolean { return Math.abs(angDiff(yawTo(this.p, at), this.yaw)) < 1.45; }
  private consider(sim: Sim, who: Actor, at: Vec3, shot: boolean, heavy: boolean): boolean {
    const D = this.def.defend!, can = D.filter((d, i) => this.wards[i] <= 0 && this.able(d) && ((shot ? d.shot : d.p) ?? 0) > 0).map((d) => ({ id: d.anim, w: (shot ? d.shot! : d.p) * (heavy && d.kind !== 'hop' ? 0.35 : 1) }));
    // the wary, and those who have just been hit again and again, look after themselves more; nobody does it every time
    const P = this.care * can.reduce((s, c) => s + c.w, 0) * (0.8 + 0.5 * this.nerve) * (1 + 0.35 * Math.min(2, this.battered)) * (who === sim.actor ? 1 : 0.55) * clamp(0.55 + 0.45 * sim.difficulty, 0.7, 1.25); if (Math.random() > Math.min(0.6, P)) return false;
    const id = this.evaded.pick(can), d = D.find((x) => x.anim === id); return !!d && this.ward(sim, d, at);
  }
  /** Does it. False when there is no room. */
  ward(sim: Sim, d: Defence, at: Vec3): boolean {
    const yaw = yawTo(this.p, at); let dir = yaw + Math.PI, side = 0;
    if (d.speed) { const found = this.room(sim, d, yaw); if (!found) return false; [dir, side] = found; }
    this.wards[this.def.defend!.indexOf(d)] = d.cd * (0.8 + Math.random() * 0.5); this.wardT = d.time + 1 + Math.random() * (1.4 - this.nerve); this.evaded.note(d.anim); this.next = null; this.battered = 0;
    const a = this.begin(d.anim, d.time, { dirX: Math.sin(dir), dirZ: Math.cos(dir) }); a.ward = d; this.extra.flip = side ? (side > 0 ? 1 : 0) : Math.random() < 0.5 ? 1 : 0; this.extra.way = side; sim.sfx(d.sfx, this.p, 0.9); return true;
  }
  /** Which way there is floor and nothing in the way: a heading, and -1, 0 or 1 for its right, straight back or its left. */
  private room(sim: Sim, d: Defence, yaw: number): [number, number] | null {
    const far = d.speed! * d.time * 0.62, s = Math.random() < 0.5 ? 1 : -1, ways: [number, number][] = []; if (d.ways?.includes('side')) ways.push([yaw + s * 1.75, s], [yaw - s * 1.75, -s]); if (d.ways?.includes('back')) ways.splice(ways.length && Math.random() < 0.6 ? ways.length : 0, 0, [yaw + Math.PI, 0]);
    for (const w of ways) { const x = Math.sin(w[0]), z = Math.cos(w[0]); if (sim.phys.cast(this.p.x, this.p.y + 0.45, this.p.z, x, 0, z, far + this.radius) >= 0) continue; let y = this.p.y, ok = true; for (const f of [0.35, 0.7, 1.1]) { const g = sim.phys.ground(this.p.x + x * far * f, y, this.p.z + z * far * f, 0.7, 0.8); if (!Number.isFinite(g)) { ok = false; break; } y = g; } if (ok) return w; }
    return null;
  }
  private get warding(): boolean { const a = this.action, w = a?.ward; return !!w && a!.t >= w.time * w.from && a!.t < w.time * w.to; }
  /** Not where the blow lands any more. */
  evades(k: { blast?: number }): boolean { const w = this.action?.ward; if (!w || w.kind !== 'hop' || !this.warding || (!w.speed && k.blast)) return false; this.action!.stopped = true; return true; }
  private dodge(sim: Sim, a: Action, dt: number): void {
    const d = a.ward!, u = a.t / d.time, was = (a.t - dt) / d.time, on = u >= d.from && u < d.to; let v = 0;
    if (d.speed) { v = on ? d.speed * (1 - 0.35 * ((u - d.from) / (d.to - d.from))) : 0; if (was < d.from && u >= d.from && this.body.grounded) { const lift = this.kind === 'stalker' ? (d.anim === 'special' ? 3.3 : 1.2) : this.kind === 'skitterer' ? 1.9 : d.anim === 'flip' ? 2.6 : 0; if (lift) { this.vel.y = lift; this.body.grounded = false; } } }
    if (d.kind !== 'hop') this.guarding = on; const T = this.target; if (T) this.face(yawTo(this.p, T.p), this.def.turn * (d.kind === 'hop' ? 0.9 : 0.5), dt); this.walkMove(a.dirX * v, a.dirZ * v, 95, dt);
    // a blow knocked aside is answered at once, anything else when it is done
    if (a.t >= a.dur || (d.kind === 'parry' && a.stopped && u > 0.45)) { this.guarding = false; const ok = a.stopped; this.action = null; if (ok) { let r = Math.random() * (0.65 + 0.7 * this.nerve); for (const [n, p] of d.answer ?? []) { r -= p; if (r < 0) { this.follow(sim, n, 0.85); break; } } } }
  }
  protected chatter(sim: Sim): void { if (this.voice <= 0) { this.voice = 3 + Math.random() * 4; sim.sfx(this.kind + '_idle', this.p, 0.7); } }
  protected act(sim: Sim, dt: number): void {
    const a = this.action!, k = a.atk as Move | undefined; a.t += dt; if (a.ward) { this.dodge(sim, a, dt); return; }
    let wx = 0, wz = 0;
    if (k) {
      const active = a.t >= k.windup && a.t < k.windup + k.active, T = this.target;
      if (a.t < k.windup * 0.8 && T) { const y = yawTo(this.p, T.p); this.face(y, this.def.turn * (k.charge ? 1.6 : 0.8), dt); a.dirX = Math.sin(this.yaw); a.dirZ = Math.cos(this.yaw); }
      if (active || (k.lunge && !k.charge && a.t > k.windup * 0.86 && a.t < k.windup)) { wx = a.dirX * (k.lunge ?? 0); wz = a.dirZ * (k.lunge ?? 0); if ((T && !k.charge && distXZ(this.p, T.p) < T.radius + this.radius + 0.25) || this.brink(sim, a.dirX, a.dirZ)) wx = wz = 0; }
      if (this.strikes(a)) { sim.sfx(k.sfx, this.p, 0.9); if (k.proj) sim.shoot(this, k, a); if (k.blast && !k.proj) sim.blast(this, this.p, k, a); if ((this.kind === 'skitterer' && a.name === 'attack2') || ((this.kind === 'raider' || this.kind === 'pothelm') && a.name === 'attack3')) { this.vel.y = 3; this.body.grounded = false; } }
      if (k.range && active) sim.melee(this, k, a);
      if (this.next && this.phase > 2.3) { const n = this.next; this.next = null; if (this.follow(sim, n, 0.8)) return; }
      const bx = this.p.x, bz = this.p.z;
      this.walkMove(wx, wz, 70, dt);
      if (k.charge && active) { const mv = Math.hypot(this.p.x - bx, this.p.z - bz) / dt; if (this.brink(sim, a.dirX, a.dirZ)) a.t = k.windup + k.active;
        if (a.t > k.windup + 0.12 && mv < 2.4 && (this.body.wallX || this.body.wallZ)) { sim.sfx('crystal_crack', this.p, 1); sim.fx('crystal', this.chest(), 1.4); sim.emit({ t: 'shake', amt: 0.5, x: this.p.x, y: this.p.y, z: this.p.z }); this.armor = Math.max(0, this.armor - 0.6); this.reel(this.def.staggerTime); return; } }
    } else this.walkMove(0, 0, 20, dt);
    if (a.t >= a.dur && this.action === a) { this.action = null; a.done?.(); }
  }
  override freed(sim: Sim, daze: number): void { const by = this.caught?.by; super.freed(sim, daze); if (!this.alive) return; this.wardT = Math.max(this.wardT, 0.5); if (by) { this.target = by; this.lockT = 2.5; } const t = Math.max(daze, this.poise >= this.def.poise ? this.def.staggerTime : 0); if (t) this.reel(t); }
  reel(time: number): void { if (this.caught) return; this.stagger = time; this.poise = 0; this.guarding = false; this.next = null; this.wardT = Math.max(this.wardT, time + 0.12); this.begin('stagger', time); }
  take(sim: Sim, dmg: number, poise: number, armorBreak: number, src: Actor | null, from: Vec3): { dmg: number; crit: boolean; blocked: boolean } {
    if (this.deaf) { this.called = true; return { dmg, crit: false, blocked: false }; }
    let crit = false, blocked = false; const a = this.action, k = a?.atk, w = a?.ward; this.battered += 1;
    if (w && w.kind !== 'hop' && this.warding && this.stagger <= 0 && Math.abs(angDiff(yawTo(this.p, from), this.yaw)) < 1.4) {
      if (armorBreak >= THROUGH) { sim.sfx('guard_break', this.p, 0.9); sim.fx('block', this.chest(), 1.2); poise = 0; this.reel(Math.min(1.3, this.def.staggerTime)); } // a heavy blow goes straight through a guard
      else {
        a!.stopped = true; const through = w.kind === 'parry' ? 0.08 : w.through ?? 0.4; if (src && this.lockT < 1) { this.target = src; this.lockT = 2.5; }
        if (w.kind === 'parry') { sim.sfx('parry', this.p, 0.8); sim.fx('parry', this.chest(), 0.9); if (src && dist(src.p, this.p) < 3.6) sim.rebound(src); } else sim.sfx(w.sfx, this.p, 0.8);
        this.extra.jolt = 1; sim.guarded(this); return { dmg: dmg * through, crit: false, blocked: true };
      }
    }
    if (this.armor > 0) {
      this.armor = Math.max(0, this.armor - armorBreak - (this.stagger > 0 ? 0.12 : 0.02));
      if (this.armor <= 0) { sim.sfx('crystal_break', this.p, 1); sim.fx('crystal', this.chest(), 2); if (this.dazed) this.pin(this.def.staggerTime); else this.reel(this.def.staggerTime); } else { sim.fx('crystal', this.chest(), 0.4); blocked = true; dmg *= 0.3; poise *= 0.35; }
    } else if (this.def.armor) dmg *= 1.25;
    if (this.stagger > 0 || (this.caught && src !== this.caught.by)) { dmg *= 1.5; crit = true; }
    else if (this.harried && src !== this.harried.by) { dmg *= 1.35; poise *= 1.3; crit = true; }
    else if (this.kind === 'skitterer' && Math.abs(angDiff(yawTo(this.p, from), this.yaw)) > 2) { dmg *= 1.6; crit = true; }
    else if (this.kind === 'stalker' && ((k && a!.name === 'attack2' && a!.t < k.windup) || a?.name === 'feint')) { dmg *= 1.6; poise *= 3; crit = true; }
    if (this.state === 'hidden' || this.state === 'idle') { dmg *= 1.25; }
    if (!this.dazed) this.poise += poise * (this.rapt && this.lured && src !== this.target ? 1.7 : 1);
    if (this.caught) { if (src && this.state !== 'chase') this.alarm(sim, src, true); return { dmg, crit, blocked }; }
    if (!this.dazed && this.poise >= this.def.poise) this.reel(this.def.staggerTime);
    else if (this.stagger <= 0 && poise > this.def.poise * 0.35 && (!k || a!.t < k.windup * 0.6) && this.kind !== 'crawler' && this.kind !== 'orc' && !(w && this.warding)) { this.next = null; this.begin('hit', 0.26 + Math.random() * 0.14); }
    if (src) { if (this.state !== 'chase') this.alarm(sim, src, true); if (this.lockT < 1 && Math.random() < 0.6) { this.target = src; this.lockT = 2.5; } }
    return { dmg, crit, blocked };
  }
  die(sim: Sim): void { this.descent = null; this.waiting = false; this.body.setSnap(true); this.state = 'dead'; this.mode = 'dead'; this.hp = 0; this.stagger = 0; this.target = null; this.look = null; this.alert = 0; this.begin('death', 1.4); sim.sfx(this.kind + '_death', this.p, 1); sim.fx('dust', this.p, 0.8); }
}
export const zero = v3;
