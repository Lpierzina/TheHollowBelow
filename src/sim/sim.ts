import { COMPANIONS, SPADE } from '../data/companions.ts';
import { RESPAWN_SECONDS } from '../data/enemies.ts';
import { HEROES } from '../data/heroes.ts';
import { ITEMS, LEVELS, RECIPES } from '../data/items.ts';
import { STONES } from '../data/lessons.ts';
import type { Line } from '../data/quest.ts';
import { ARENA, DIGS, DOORS, FALL_LIMITS, INTERACTS, LADDERS, LIFT, PICKUPS, SHUT, SPAWN_POINT, SPAWNS, WAYLIGHTS, type HeroId } from '../world/entities.ts';
import { REGIONS, regionAt, WATERS, type Region } from '../world/layout.ts';
import { Discovery, type WorldMap } from '../world/map.ts';
import { sight, type Aim } from './aim.ts';
import type { AttackDef } from '../data/heroes.ts';
import { idle, type Action, type Actor, type Intent } from './actor.ts';
import { PartnerAI } from './ai.ts';
import { Combat, type HitOpts } from './combat.ts';
import { Companion } from './companion.ts';
import { Ambush, hatch } from './ambush.ts';
import { Archer } from './archer.ts';
import { Enemy, Foe } from './enemy.ts';
import type { SimEvent } from './events.ts';
import { Hero } from './hero.ts';
import type { PlayerInput } from './input.ts';
import { angDiff, clamp, copy, dist, distXZ, fromA, type Vec3, yawTo } from './math.ts';
import type { Nav } from './nav.ts';
import type { Physics } from './physics.ts';
import { newStats, SAVE_VERSION, type SaveData, type Stats } from './save.ts';
import { Story, type NpcView, type Objective, type Prompt } from './story.ts';
import { Warden, WARDEN_HP } from './warden.ts';
import { Gang } from './gang.ts';
import { Pack } from './pack.ts';
import { Spoils } from './spoils.ts';
import { WHET } from '../data/spoils.ts';
import { Muster } from './muster.ts';
import type { Echo } from './echo.ts';
import { Training } from './training.ts';
import { big } from './prowl.ts';
import type { Mech } from './work.ts';

export const DT = 1 / 60;
export interface SimWorld { phys: Physics; nav: Nav; map: WorldMap }
export interface Dialogue { id: string; lines: Line[]; i: number; t: number; then?: () => void }

/**
 * The whole game state, advanced in fixed steps. Knows nothing about rendering, the DOM or devices: it consumes a
 * PlayerInput and produces state plus SimEvents, so the same code runs in the browser and in headless playthroughs.
 */
/** Hand to hand, with a small bow, or with one as tall as an orc: each of them waits only for its own kind. */
const MOST = 3, reachOf = (f: Foe): number => (f instanceof Enemy && f.far ? (f.def.big ? 2 : 1) : 0);
export class Sim {
  time = 0;
  readonly phys: Physics; readonly nav: Nav; readonly map: WorldMap;
  readonly flags = new Set<string>(); readonly temp = new Set<string>(); items: Record<string, number> = {}; charms: string[] = [];
  readonly hero: Hero; readonly comp: Companion; readonly party: [Hero, Companion];
  foes: Foe[] = []; warden: Warden | null = null;
  control: 'human' | 'companion' = 'human'; order: 'follow' | 'stay' = 'follow'; lantern = true;
  readonly combat: Combat; readonly story: Story; readonly aiHero = new PartnerAI(); readonly aiComp = new PartnerAI(); readonly disc: Discovery;
  /** What the player has learned, and the lessons of the pilgrim stones. */ readonly training: Training; /** The weapons orcs carry off, and what they can do. */ readonly spoils: Spoils;
  /** What the player's crosshair is on, while there is one; and the last thing a shot of theirs struck. */
  aim: Aim | null = null; mark = { t: 0, crit: false };
  assistId = 0; lockId = 0; combatT = 0; difficulty = 1; god = false;
  xp = 0; stats: Stats = newStats(); markers: SaveData['markers'] = []; readonly hints = new Set<string>(); readonly readDocs = new Set<string>();
  prompt: Prompt | null = null; dialogue: Dialogue | null = null; cine: { id: string; t: number; dur: number; then?: () => void } | null = null;
  digging: { id: string; t: number; dur: number } | null = null; beamFx: { from: Vec3; t: number } | null = null;
  readonly doorT = new Map<string, number>(); readonly mech = new Map<string, Mech>();
  liftY: number = LIFT.bottom; private liftGoal: number = LIFT.bottom; private liftHold = 0; private liftWait = 0; private slain = new Map<string, number>();
  readonly timers: { t: number; f: () => void }[] = []; after(t: number, f: () => void): void { this.timers.push({ t, f }); } private events: SimEvent[] = [];
  waylight = 'wl_village'; region: Region = REGIONS[0]; wind = false; private windT = 0; private heroDownT = 0; private fadeT = 0; /** Running while a defeat is shown. */ defeatT = 0;
  private safePos: { h: Vec3; c: Vec3 } = { h: fromA(SPAWN_POINT), c: fromA(SPAWN_POINT) }; private safeT = 0; private spawnT = 0; private mapT = 0; private lightT = 0; private healT = 0; camYaw = Math.PI;
  trail: Vec3[] = []; private trailT = 0; wantSave: { auto: boolean } | null = null; private saveCd = 0; playSeconds = 0;

  constructor(world: SimWorld, hero: HeroId) {
    this.phys = world.phys; this.nav = world.nav; this.map = world.map; this.disc = new Discovery(world.map);
    const h = HEROES[hero]; this.hero = new Hero(h, this.phys); this.comp = new Companion(COMPANIONS[h.companion], this.phys); this.party = [this.hero, this.comp];
    this.combat = new Combat(this); this.story = new Story(this); this.training = new Training(this); this.spoils = new Spoils(this); this.nav.isOpen = (id) => this.passable(id);
  }
  dispose(): void { this.hero.dispose(); this.comp.dispose(); for (const f of this.foes) f.dispose(); this.foes = []; for (const d of DIGS) this.phys.setBlocked(d.id, true); for (const d of SHUT) this.phys.setBlocked(d.id, false); for (const d of DOORS) this.phys.setBlocked(d.id, !d.bridge); this.phys.setFlags(() => false); this.phys.setLift(LIFT.bottom); this.phys.setBlocked('lift_gate', true); }

  // ---- lifecycle ---------------------------------------------------------------------------------------------
  newGame(): void {
    this.placeParty(fromA(SPAWN_POINT), Math.PI); this.items = { draught: 1, ore: 0, glowquartz: 0 }; this.recalc(true); this.syncWorld(true);
    this.story.reset(); this.story.play('intro', () => { this.hint('move'); this.timers.push({ t: 7, f: () => this.hint('sprint') }, { t: 15, f: () => this.hint('roll') }); }); this.flags.add('kindled_wl_village');
  }
  load(d: SaveData): void {
    this.flags.clear(); for (const f of d.flags) this.flags.add(f); if (this.flags.has('seen_chasm')) for (const f of ['ww_pin', 'ww_flow', 'ww_brake', 'ww_power', 'lift_on']) this.flags.add(f); /* earlier versions let people climb past the works: nobody is left behind a gate that cannot be opened from there */ this.items = { ...d.items }; this.charms = [...d.charms]; this.xp = d.xp; this.wind = d.wind; this.waylight = d.waylight; this.order = d.order; this.stats = { ...d.stats }; this.markers = d.markers.map((m) => ({ ...m })); for (const h of d.hints) this.hints.add(h); this.lantern = d.lantern; this.playSeconds = d.time; this.time = d.time;
    this.slain = new Map(Object.entries(d.slain)); this.spoils.load(d.wield, d.lying); if (d.map) this.disc.load(d.map);
    this.liftY = this.liftGoal = LIFT[d.lift]; this.recalc(true); this.syncWorld(true);
    let h: Vec3 = { x: d.pos[0], y: d.pos[1], z: d.pos[2] }, c: Vec3 = { x: d.compPos[0], y: d.compPos[1], z: d.compPos[2] };
    const wl = WAYLIGHTS.find((w) => w.id === d.waylight)!, home = { x: wl.p[0], y: wl.p[1], z: wl.p[2] };
    const hs = this.nav.nearest('human', h, 2.5), cs = this.nav.nearest('small', c, 2.5);
    if (!hs || Math.abs(hs.y - h.y) > 2 || this.swept(hs) || (regionAt(h.x, h.y + 0.5, h.z).id === 'warden' && h.z < -176 && !this.flags.has('warden_dead'))) { h = this.nav.nearest('human', { x: home.x + 1.4, y: home.y, z: home.z + 1.4 }, 3) ?? home; c = { ...h }; } else h = hs;
    if (!cs || Math.abs(cs.y - c.y) > 2 || this.swept(cs)) c = { ...h }; else c = cs;
    for (const q of SHUT) if (!this.passable(q.id) && dist(c, fromA(q.p)) < 45) { const a = q.yaw * Math.PI / 180, out = { x: q.p[0] - Math.sin(a) * 1.3, y: q.p[1], z: q.p[2] - Math.cos(a) * 1.3 }, w = this.nav.path('small', c, out); if (w.complete && w.blocked === q.id && w.pts.length < 24) c = this.nav.nearest('small', out, 2) ?? { ...h }; } // was in there before there was rubble
    this.placeParty(h, d.yaw); this.comp.body.teleport(c.x, c.y + 0.08, c.z); if (distXZ(h, c) < 0.8 || (d.control === 'human' && d.order === 'follow' && distXZ(h, c) > 12)) this.bringPartner(true, true); this.settle(); this.control = d.control;
    this.hero.hp = clamp(d.hp, 1, this.hero.maxHp); this.comp.hp = clamp(d.compHp, 1, this.comp.maxHp); this.hero.focus = d.focus; this.story.reset(); this.region = regionAt(this.actor.p.x, this.actor.p.y + 0.5, this.actor.p.z);
  }
  capture(now: number): SaveData {
    const P = (v: Vec3): [number, number, number] => [v.x, v.y, v.z].map((n) => Math.round(n * 100) / 100) as [number, number, number];
    return {
      v: SAVE_VERSION, hero: this.hero.def.id, time: Math.round(this.playSeconds), savedAt: now, flags: [...this.flags], items: { ...this.items }, charms: [...this.charms], xp: this.xp, hp: Math.max(1, Math.round(this.hero.hp)), compHp: Math.max(1, Math.round(this.comp.hp)), focus: this.hero.focus, wind: this.wind,
      waylight: this.waylight, pos: P(this.safePos.h), yaw: this.hero.yaw, compPos: P(this.safePos.c), control: this.control, order: this.order, slain: Object.fromEntries(this.slain), lift: this.liftGoal === LIFT.top ? 'top' : 'bottom', map: this.disc.save(), markers: this.markers.map((m) => ({ ...m })), hints: [...this.hints], lantern: this.lantern, stats: { ...this.stats }, ...this.spoils.save(),
      meta: { region: this.region.name, step: this.story.finished ? 'Chapter complete' : this.story.step.title, level: this.level, secrets: this.stats.secrets },
    };
  }
  private placeParty(at: Vec3, yaw: number): void {
    this.hero.body.teleport(at.x, at.y + 0.06, at.z); this.hero.yaw = yaw; copy(this.hero.prev, this.hero.p); this.hero.prevYaw = yaw; this.comp.body.teleport(at.x, at.y + 0.06, at.z); this.comp.yaw = this.comp.prevYaw = yaw; this.camYaw = yaw; this.bringPartner(true, true); this.settle();
  }
  private settle(): void { this.hero.cancelMantle(); this.comp.prowl?.cancel(); this.comp.perched = null; for (const a of this.party) { a.vel.x = a.vel.y = a.vel.z = 0; copy(a.prev, a.p); a.action = null; a.stagger = 0; if (a.mode !== 'perch') a.mode = 'ground'; } this.safePos = { h: { ...this.hero.p }, c: { ...this.comp.p } }; this.comp.climb = null; }
  recalc(full = false): void {
    const lv = this.level, h = this.hero, c = this.comp, hf = h.hp / h.maxHp, cf = c.hp / c.maxHp; h.maxHp = h.def.hp + (lv - 1) * 8 + this.bonus('hp'); c.maxHp = c.def.hp + (lv - 1) * 8; h.hp = full ? h.maxHp : Math.min(h.maxHp, Math.max(h.hp, hf * h.maxHp)); c.hp = full ? c.maxHp : Math.min(c.maxHp, Math.max(c.hp, cf * c.maxHp));
  }
  /** Aligns doors, colliders and mechanisms with the flag set. */
  private syncWorld(instant: boolean): void {
    for (const d of DOORS) { const open = this.doorOpen(d.id); if (instant) this.doorT.set(d.id, open ? 1 : 0); this.phys.setBlocked(d.id, d.bridge ? open : !open); }
    for (const d of SHUT) this.phys.setBlocked(d.id, !this.passable(d.id));
    for (const d of DIGS) this.phys.setBlocked(d.id, !this.flags.has(d.id)); this.phys.setFlags((f) => this.flags.has(f)); this.phys.setLift(this.liftY); this.phys.setBlocked('lift_gate', !this.liftAt('top'));
    for (const i of INTERACTS) if (i.motion && !i.spring && ((i.set?.length && i.set.every((f) => this.flags.has(f))) || (i.id === 'ww_crank' && this.has('ww_flow')) || (i.id === 'ww_lever' && this.has('ww_power')))) this.mech.set(i.id, { t: 1, dur: 1, done: true });
    this.phys.step();
  }
  flagsChanged(f: string): void {
    this.phys.setFlags((x) => this.flags.has(x)); for (const d of DIGS) if (d.id === f) this.phys.setBlocked(f, false);
    for (const d of DOORS) if (d.flag === f) { this.sfx('door_' + d.sound, fromA(d.p), 1); if (d.sound !== 'door') this.emit({ t: 'shake', amt: 0.22, x: d.p[0], y: d.p[1], z: d.p[2] }); }
    if (f === 'chasm_bridge') this.story.play('bridge'); /* gates that open out of sight of what opens them */ if (f === 'gate2_open') this.story.play('gate2'); if (f === 'lift_on') this.story.play('chasm_gate'); if (f === 'learned_switch' || f === 'gate1_open' || f === 'gate2_open') this.addXp(10); this.trailT = 0;
  }
  private doorOpen(id: string): boolean { const d = DOORS.find((x) => x.id === id)!; if (id === 'arena_gate' && this.temp.has('boss_on')) return false; return this.flags.has(d.flag); }
  private passable(id: string): boolean { if (id.startsWith('dug_')) return this.flags.has(id); if (id.startsWith('shut_')) return SHUT.find((x) => x.id === id)!.who.includes(this.comp.def.id); if (id.startsWith('lift_')) return this.liftAt(id.slice(5) as 'top' | 'bottom'); const d = DOORS.find((x) => x.id === id); if (!d) return true; return this.doorOpen(id) && (this.doorT.get(id) ?? 0) > (d.bridge ? 0.98 : 0.62); }

  // ---- queries -----------------------------------------------------------------------------------------------
  get actor(): Hero | Companion { return this.control === 'human' ? this.hero : this.comp; }
  get partner(): Hero | Companion { return this.control === 'human' ? this.comp : this.hero; }
  get level(): number { let l = 1; while (l < LEVELS.length && this.xp >= LEVELS[l]) l++; return l; }
  has(f: string): boolean { return this.flags.has(f) || this.temp.has(f) || (this.items[f] ?? 0) > 0; }
  bonus(k: 'hp' | 'stamina' | 'focus' | 'damage' | 'companion' | 'armor'): number { let v = 0; for (const c of this.charms) v += ITEMS[c]?.effect?.[k] ?? 0; for (const g of ['weapon_t2', 'mantle', 'den_token', 'war_belt']) if (this.items[g]) v += ITEMS[g].effect?.[k] ?? 0; if (this.spoils.wield) v += (ITEMS['spoil_' + this.spoils.wield].effect?.[k] ?? 0) + (k === 'damage' ? this.spoils.edge(this.spoils.wield) * WHET : 0); return v; }
  foeById(id: number): Foe | null { return id ? this.foes.find((f) => f.uid === id && f.alive) ?? null : null; }
  foesAware(): boolean { return this.foes.some((f) => f.engaged && !f.echo); }
  objective(): Objective { return this.story.objective(); }
  npcs(): NpcView[] { return this.story.npcs(); }
  get status(): PartnerAI['status'] { return (this.control === 'human' ? this.aiComp : this.aiHero).status; }
  get inputLocked(): boolean { return !!this.dialogue || !!this.cine || this.fadeT > 0 || this.defeatT > 0; }
  /** How easily creatures notice an actor, 0..1. */
  visibility(a: Actor): number { let v = 1; if (a instanceof Hero) { if (a.veil > 0.6) return 0; if (a.crouch) v *= 0.55; if (!this.lantern && this.region.level > 0) v *= 0.8; v *= 0.6 + 0.4 * a.def.noise; } else if (a instanceof Companion) { v *= 0.55 + 0.45 * a.def.noise; v *= a.stalking ? a.def.stalk!.seen : a.crouch ? 0.6 : 1; if (a.flying) v *= 0.7; } return v; }
  ceilingFor(p: Vec3): number { return this.region.level === 0 ? 24 : p.y + 50; }
  liftAt(w: 'top' | 'bottom'): boolean { return Math.abs(this.liftY - LIFT[w]) < 0.02; }
  get liftMoving(): boolean { return this.liftY !== this.liftGoal || this.liftHold > 0; }
  /** Few enough others are striking at the same target. Archers take turns among themselves. */
  /** What the goblins are up to together. */ readonly gang = new Gang(); /** How those who fight hand to hand share out a target. */ readonly pack = new Pack(); /** Who is waiting for the first ones to fall. */ readonly ambush = new Ambush();
  /** When somebody was beaten, or an ambush sprung, if it was. */
  fallen(id: string): number | undefined { return this.slain.get(id); }
  note(id: string): void { this.slain.set(id, this.time); }
  forget(id: string): void { this.slain.delete(id); }
  mayAttack(f: Foe): boolean {
    if (f instanceof Enemy && f.hold > 0) return false; { let n = 0; for (const o of this.foes) if (o !== f && o.alive && o.target === f.target && o.action?.atk && o.action.t < o.action.atk.windup + o.action.atk.active && ++n >= MOST) return false; } // whatever they have agreed on, nobody has to look out for more than this at a time
    if (f instanceof Enemy && f.band && f.band !== 'wave' && this.muster) return this.muster.may(this, f); if (this.gang.phase === 'spring' && f instanceof Archer && this.gang.of(f)) return this.gang.may(this, f); if (f instanceof Enemy) { const q = this.pack.may(this, f); if (q !== null) return q; } const t = f.target, way = reachOf(f); let n = 0, all = 0, last = 9; for (const o of this.foes) if (o !== f && o.alive && o.target === t && reachOf(o) === way) { if (o.engaged) all++; const k = o.action; if (k?.atk && k.t < k.atk.windup + k.atk.active) { n++; last = Math.min(last, k.t); } } /* when there are many of them two may come at once, but never in the same breath */ return n < (t === this.actor ? 1 : 2) || (n === 1 && all >= 3 && last > 0.45 && way === 0);
  }
  ambushCleared(): boolean { return SPAWNS.filter((s) => s.group === 'ambush').every((s) => this.slain.has(s.id)); }
  visible(f: Foe): boolean { return f.alive && !(f instanceof Enemy && f.state === 'hidden' && f.revealed <= 0) && !(f instanceof Warden && f.asleep); }
  pickTarget(a: Actor, aimYaw: number, mx: number, mz: number, range: number, look = false): Foe | null {
    const l = this.foeById(this.lockId); if (l && a === this.actor && dist(l.p, a.p) < range * 1.6 + l.radius) return l;
    const yaw = Math.hypot(mx, mz) > 0.2 ? Math.atan2(mx, mz) : range > 12 || look ? aimYaw : a.yaw; let best: Foe | null = null, bs = 1e9;
    for (const f of this.foes) { if (!this.visible(f) || (f instanceof Enemy && f.deaf)) continue; const d = dist(f.p, a.p) - f.radius; if (d > range || Math.abs(f.p.y - a.p.y) > (range > 12 ? 14 : 3.4)) continue; const off = Math.abs(angDiff(yawTo(a.p, f.p), yaw)); if (off > (range > 12 ? 0.55 : d < 1.6 ? 2.6 : 1.3)) continue; const s = d + off * (range > 12 ? 14 : 3); if (s < bs && this.phys.sees(a.chest(), f instanceof Warden ? { x: f.p.x, y: f.p.y + 2.6, z: f.p.z } : f.chest())) { bs = s; best = f; } }
    /* standing with one's back to them, but with the eyes on them: that is whom the blow is meant for */ return best ?? (!look && range <= 12 && a === this.actor && Math.hypot(mx, mz) <= 0.2 ? this.pickTarget(a, aimYaw, 0, 0, range, true) : null);
  }

  // ---- presentation events -----------------------------------------------------------------------------------
  emit(e: SimEvent): void { if (this.events.length < 400) this.events.push(e); }
  drain(): SimEvent[] { const e = this.events; this.events = []; return e; }
  sfx(id: string, p?: Vec3, vol = 1): void { this.emit(p ? { t: 'sfx', id, x: p.x, y: p.y, z: p.z, vol } : { t: 'sfx', id, vol }); }
  fx(id: string, p: Vec3, s = 1, kind?: string): void { this.emit({ t: 'fx', id, x: p.x, y: p.y, z: p.z, s, kind }); }
  damageText(p: Vec3, n: number, crit: boolean, blocked: boolean): void { if (n >= 1) this.emit({ t: 'fx', id: 'number', x: p.x, y: p.y + 0.4, z: p.z, s: Math.round(n), kind: crit ? 'crit' : blocked ? 'blocked' : '' }); }
  step_(a: Actor, vol: number): void {
    let s: string = this.region.id === 'stonehaven' ? (Math.abs(a.p.x) < 7.6 && Math.abs(a.p.z - 58) < 7.6 ? 'stone' : 'dirt') : ['waterworks', 'chasm', 'workshop', 'warden', 'seal'].includes(this.region.id) || (this.region.id === 'lift' && a.p.x < -48) ? 'stone' : 'gravel';
    if ((this.region.id === 'lift' && a.p.x > -48) || (Math.abs(a.p.y - this.liftY) < 0.3 && Math.hypot(a.p.x - LIFT.x, a.p.z - LIFT.z) < 2.3)) s = 'wood';
    let top = a.p.y; // spray belongs on the water, not on the bed under it
    for (const w of WATERS) if (w.kind === 'pool' && Math.hypot(a.p.x - w.p[0][0], a.p.z - w.p[0][2]) < w.w * 0.55 && Math.abs(a.p.y - w.p[0][1]) < 0.4) { s = 'water'; top = Math.max(top, w.p[0][1]); } else if (w.kind === 'stream') for (let i = 0; i + 1 < w.p.length; i++) { const A = w.p[i], B = w.p[i + 1], dx = B[0] - A[0], dz = B[2] - A[2], t = clamp(((a.p.x - A[0]) * dx + (a.p.z - A[2]) * dz) / (dx * dx + dz * dz), 0, 1); if (Math.hypot(a.p.x - A[0] - dx * t, a.p.z - A[2] - dz * t) < w.w * 0.42 && a.p.y < A[1] + 0.1) { s = 'water'; top = Math.max(top, A[1] + (B[1] - A[1]) * t); } }
    this.emit({ t: 'sfx', id: 'step_' + s, x: a.p.x, y: a.p.y, z: a.p.z, vol: vol * (a instanceof Hero ? 1 : 0.5), pitch: a instanceof Hero ? (a.def.id === 'bram' ? 0.82 : 1) : 1.5 }); if (s === 'water') this.fx('splash', { x: a.p.x, y: top, z: a.p.z }, 0.5 + Math.min(0.4, (top - a.p.y) * 0.6)); else if (vol > 0.8) this.fx('step_dust', a.p, 0.4, s);
  }
  /** The player's blow was caught on something hard. */
  guarded(f: Foe): void { if (f.target) this.hint('guarded'); }
  rebound(a: Actor): void { this.combat.rebound(a); }
  rend(a: Actor, f: Foe, k: AttackDef, act: Action): void { this.combat.rend(a, f, k, act); }
  noise(p: Vec3, loud: number, who: Actor): void { if (this.training.lesson) loud *= 0.4; /* nothing but stone-light is being struck */ for (const f of this.foes) f.hear(this, p, loud, who); }
  /** Shows a note, unless it has been shown before or what it speaks of is known by now. */
  hint(id: string): boolean { if (!this.training.may(id)) return false; this.emit({ t: 'hint', id }); return true; }
  hintDone(id: string): void { this.temp.add('did_' + id); }
  wardenPhase(n: number): void { if (n === 2) { this.emit({ t: 'bark', who: this.story.fill('{h}'), text: this.story.fill('It sealed its core. {c}, get to the conduit! I will keep it busy.') }); } else if (n === 3) this.emit({ t: 'bark', who: this.story.fill('{h}'), text: 'The roof is coming down. Keep moving!' }); this.conduitHint(); }
  /** Says how the core is opened, to whoever is being played, and again after a while if nothing has come of it. */
  private conduitHint(): void { const id = this.control === 'human' ? 'conduit' : 'scent'; this.temp.delete('did_' + id); this.emit({ t: 'hint', id }); this.sealT = 0; }
  private sealT = 0;
  coreOpened(): void { this.sealT = 0; this.hintDone('conduit'); this.hintDone('scent'); if (this.control === 'companion' && this.hero.alive) { this.temp.delete('did_strike'); this.emit({ t: 'hint', id: 'strike' }); } }
  wardenSealedHint(): void { this.emit({ t: 'toast', text: 'The core is sealed', sub: this.story.objective().hint || 'Trigger a conduit with your companion' }); }

  // ---- shared actions ----------------------------------------------------------------------------------------
  melee(a: Actor, k: Parameters<Combat['melee']>[1], act: Parameters<Combat['melee']>[2]): void { this.combat.melee(a, k, act); }
  blast(a: Actor, p: Vec3, k: Parameters<Combat['blast']>[2], act: Parameters<Combat['blast']>[3]): void { this.combat.blast(a, p, k, act); }
  shoot(a: Actor, k: Parameters<Combat['shoot']>[1], act: Parameters<Combat['shoot']>[2]): void { this.combat.shoot(a, k, act); }
  hurtActor(t: Actor, n: number, src: Actor | null, o: HitOpts = {}): void { this.combat.hurt(t, n, src, o); }
  enterCombat(): void { this.combatT = 6; }
  distract(who: Actor, r: number, stun: number): void { let n = 0, echo = false; for (const f of this.foes) if (f.alive && dist(f.p, who.p) < r && (f.echo || this.phys.sees(who.chest(), f.chest()))) { f.distractBy(this, who, stun, who instanceof Companion && !!who.def.distract.rivets); n++; echo ||= f.echo; } this.training.called(n, echo); this.hintDone('distract'); this.fx('call_ring', who.p, r / 8, this.comp.def.id); }
  /** Into the bag; `quiet`: and nobody has been told yet. */
  give(id: string, n: number, quiet = false): void { if (!ITEMS[id]) return; this.items[id] = Math.min(this.room(id), (this.items[id] ?? 0) + n); if (ITEMS[id]!.kind === 'charm' && this.charms.length < 2 && !this.charms.includes(id)) this.charms.push(id); this.recalc(); if (!quiet) this.boast(id, n); }
  /** Says what has been found. */
  boast(id: string, n: number): void {
    const d = ITEMS[id]; if (!d) return; this.emit({ t: 'toast', text: n > 1 ? `${d.name} ×${n}` : d.name, icon: d.icon, sub: d.kind === 'material' ? undefined : d.text }); this.sfx(d.kind === 'material' || d.kind === 'consumable' ? 'pickup' : 'pickup_rare', this.actor.p, 0.8);
  }
  /** How many of something the two of them can carry. */
  room(id: string): number { return (ITEMS[id]?.max ?? 999) + (id === 'draught' && this.items.war_belt ? 2 : 0); }
  toggleCharm(id: string): boolean { const i = this.charms.indexOf(id); if (i >= 0) this.charms.splice(i, 1); else { if (!this.items[id] || ITEMS[id]?.kind !== 'charm') return false; if (this.charms.length >= 2) this.charms.shift(); this.charms.push(id); } this.recalc(); return true; }
  canCraft(id: keyof typeof RECIPES): boolean { const r = RECIPES[id]; return Object.entries(r.cost).every(([k, n]) => (this.items[k] ?? 0) >= n) && (this.items[id] ?? 0) < (ITEMS[id].max ? this.room(id) : 1); }
  craft(id: keyof typeof RECIPES): boolean { if (!this.canCraft(id)) return false; for (const [k, n] of Object.entries(RECIPES[id].cost)) this.items[k] -= n; this.give(id, 1); this.sfx(id === 'weapon_t2' ? 'forge' : 'brew'); if (id === 'weapon_t2') this.emit({ t: 'achievement', id: 'ACH_REFORGED' }); this.requestSave(true); return true; }
  addXp(n: number): void { const l = this.level; this.xp += n; if (this.level > l) { this.recalc(); this.hero.hp = this.hero.maxHp; this.comp.hp = Math.max(this.comp.hp, this.comp.maxHp); this.sfx('level'); this.emit({ t: 'toast', text: `Bond level ${this.level}`, icon: 'level', sub: 'Both of you grow stronger: more health and heavier strikes' }); } }
  heal(who: Hero | Companion): void {
    if (this.healT > 0 || !who.alive || who.hp >= who.maxHp - 1) return; if (!this.items.draught) { this.sfx('denied', who.p, 0.5); this.emit({ t: 'toast', text: 'No draughts left' }); return; }
    if (who instanceof Hero && who.busy) return; this.healT = 1.2; this.items.draught--; this.sfx('drink', who.p, 0.8); const go = () => { if (who.alive) { who.hp = Math.min(who.maxHp, who.hp + who.maxHp * 0.45); this.fx('heal', who.chest(), 1); } };
    if (who instanceof Hero) who.begin('drink', 0.85, { done: go, soft: false }); else go();
  }
  partnerHeal(): void { const p = this.partner; if (p.alive && this.foesAware() && p instanceof Hero && (this.items.draught ?? 0) > 1) this.heal(p); }
  slay(f: Foe): void {
    if (f.echo) { (f as Echo).crumble(this); return; }
    f.die(this); this.stats.kills++; if (f.uid === this.lockId) { this.lockId = 0; const n = this.foes.find((o) => o.alive && o.engaged && dist(o.p, this.actor.p) < 11); if (n) this.lockId = n.uid; }
    if (f instanceof Enemy) { if (!f.band) this.slain.set(f.spawn.id, this.time); this.spoils.fell(f); this.addXp(f.band === 'swarm' ? 4 : f.band === 'wave' ? Math.round(f.xp * 0.6) : f.band ? 45 : f.xp); for (const d of f.def.drops) if (Math.random() < d.chance) this.give(d.item, 1); if (f.spawn.group === 'vault' && !this.has('vault_key') && SPAWNS.every((s) => s.group !== 'vault' || this.slain.has(s.id))) this.story.run('vault_key'); } else this.wardenSlain();
  }

  // ---- downed, defeat, checkpoints ---------------------------------------------------------------------------
  downed(a: Actor): void {
    if (a === this.hero) this.hero.cancelMantle(); a.mode = 'downed'; a.guarding = false; a.stagger = 0; a.vel.x = a.vel.z = 0; this.sfx('downed', a.p, 1);
    if (a === this.comp) { this.comp.down(this); if (this.control === 'companion') { if (this.hero.alive) { this.switchTo('human', true); this.emit({ t: 'toast', text: `${this.comp.def.name} is hurt`, sub: 'Help them up, or give them a moment' }); } else this.defeat(); } else if (!this.hero.alive) this.defeat(); return; }
    this.hero.action = null; this.hero.begin('downed', 1e9, { loop: true });
    if (this.control === 'companion') { this.heroDownT = 10; this.emit({ t: 'toast', text: `${this.hero.def.name.split(' ')[0]} is down`, sub: `Rouse them as ${this.comp.def.name}` }); return; }
    if (this.comp.alive && !this.wind) { this.wind = true; this.windT = 3.4; this.emit({ t: 'bark', who: '', text: this.story.fill('{c} will not leave you.') }); if (distXZ(this.comp.p, this.hero.p) > 7) this.bringPartner(true, true); } else this.defeat();
  }
  revive(a: Hero | Companion, frac: number): void { if (a instanceof Companion) a.rise(this, frac); else { a.mode = 'ground'; a.hp = a.maxHp * frac; a.iframes = 1.6; a.stamina = a.maxStamina; a.exhausted = false; a.action = null; a.begin('revive', 0.9); this.sfx('revive', a.p, 1); this.fx('heal', a.chest(), 1); } this.heroDownT = 0; this.windT = 0; }
  private defeat(): void { if (this.defeatT > 0) return; this.defeatT = 3.2; this.stats.deaths++; this.emit({ t: 'gameover' }); this.emit({ t: 'fade', time: 3.4, text: 'The dark closes in' }); }
  /** Returns both partners to the last waylight. Progress is kept; ordinary creatures still standing recover. */
  respawn(): void {
    const w = WAYLIGHTS.find((x) => x.id === this.waylight)!; for (const f of this.foes) f.dispose(); this.foes = []; this.warden = null; this.muster = null; this.gang.reset(); this.pack.reset(); this.training.reset(); this.spoils.reset(); this.temp.clear(); this.lockId = 0; this.combatT = 0; this.combat.projectiles = []; this.digging = null; this.cine = null; this.dialogue = null; this.timers.length = 0;
    const p = this.nav.nearest('human', { x: w.p[0] + Math.sin(w.yaw * Math.PI / 180) * 1.7, y: w.p[1], z: w.p[2] + Math.cos(w.yaw * Math.PI / 180) * 1.7 }, 2.5) ?? { x: w.p[0] + 1.3, y: w.p[1], z: w.p[2] + 1.3 };
    this.hero.mode = this.comp.mode = 'ground'; this.control = 'human'; this.wind = false; this.heroDownT = this.windT = 0; this.hero.stamina = this.hero.maxStamina; this.hero.exhausted = false; this.hero.focus = 3; this.recalc(true); this.placeParty(p, yawTo(p, fromA(w.p)) + Math.PI); this.aiHero.reset(); this.aiComp.reset(); this.order = 'follow'; this.syncWorld(false); this.liftWait = 0; this.liftHold = 0; this.story.reset();
  }
  rest(id: string): void {
    this.kindle(id, true); this.emit({ t: 'fade', time: 1.8 }); this.fadeT = 1.8; this.sfx('rest', this.actor.p, 1); this.hero.begin('sit', 1.6); if (this.comp.mode !== 'downed') this.comp.begin('rest', 1.6);
    this.timers.push({ t: 0.8, f: () => { if (this.comp.mode === 'downed') this.comp.rise(this, 1); this.recalc(true); this.hero.focus = 3; this.hero.stamina = this.hero.maxStamina; this.wind = false; if ((this.items.draught ?? 0) < 1) this.items.draught = 1; for (const [k] of this.slain) if (!SPAWNS.find((s) => s.id === k)?.once) this.slain.delete(k); if (distXZ(this.hero.p, this.comp.p) > 6) this.bringPartner(true, true); this.requestSave(true); } });
  }
  private kindle(id: string, quiet = false): void { const w = WAYLIGHTS.find((x) => x.id === id)!, first = !this.flags.has('kindled_' + id); this.waylight = id; if (first) { this.flags.add('kindled_' + id); this.sfx('kindle', fromA(w.p), 1); this.fx('kindle', { x: w.p[0], y: w.p[1] + 1.4, z: w.p[2] }, 1); this.hint('waylight'); } if (!quiet) { this.emit({ t: 'toast', text: first ? 'Waylight kindled' : 'Waylight remembered', icon: 'waylight', sub: w.name }); this.requestSave(true); } }
  requestSave(auto: boolean): void { if (this.temp.has('boss_on')) return; if (this.wantSave && !this.wantSave.auto) return; this.wantSave = { auto }; }

  // ---- partner control ---------------------------------------------------------------------------------------
  switchTo(to: 'human' | 'companion', forced = false): boolean {
    if (to === this.control) return false; const t = to === 'human' ? this.hero : this.comp; if (!t.alive && !forced) { this.sfx('denied', this.actor.p, 0.5); return false; }
    const was = this.actor; was.guarding = false; this.control = to; this.stats.switches++; this.lockId = 0; this.assistId = 0; this.aiHero.reset(); this.aiComp.reset(); this.emit({ t: 'switch', to }); this.sfx('switch'); this.sfx(this.comp.def.id + (to === 'companion' ? '_call' : '_soft'), this.comp.p, 0.5); this.hintDone('switch'); this.hintDone(to === 'companion' ? 'become' : 'back'); this.hintDone(to === 'companion' ? 'conduit' : 'strike');
    if (this.flags.has('seen_hall') || this.flags.has('entered_mines')) this.story.set('learned_switch'); if (to === 'companion' && this.story.conduit()) this.conduitHint(); else if (to === 'companion') { this.hint('sense'); const way = { fen: 'dig', bristle: 'dig', onyx: 'climb', rune: 'fly' }[this.comp.def.id]; if (this.temp.delete('nudged')) this.emit({ t: 'hint', id: way }); else if (this.flags.has('seen_hall')) this.hint(way); } else if (this.comp.flying) this.comp.vel.y = 0;
    return true;
  }
  /**
   * Places the partner beside the controlled character. Companions always find their own way; the adventurer only comes
   * when an open route exists, unless `force` says the scene needs them.
   */
  bringPartner(quiet: boolean, force = false): boolean {
    const a = this.actor, b = this.partner, human = b === this.hero, k = human ? 'human' : 'small', g = this.phys.ground(a.p.x, a.p.y, a.p.z, 0.3, 14), base = { x: a.p.x, y: Number.isFinite(g) ? g : a.p.y, z: a.p.z };
    let best: Vec3 | null = null, bs = 1e9;
    for (let i = 0; i < 12; i++) { const ang = this.camYaw + Math.PI + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.52, r = i > 8 ? 1.1 : 1.9, q = this.nav.nearest(k, { x: base.x + Math.sin(ang) * r, y: base.y, z: base.z + Math.cos(ang) * r }, 0.7); if (!q || Math.abs(q.y - base.y) > 1.2 || distXZ(q, a.p) < a.radius + b.radius + 0.1) continue; if (!this.phys.sees({ x: base.x, y: base.y + 0.7, z: base.z }, { x: q.x, y: q.y + 0.7, z: q.z })) continue; const s = i + Math.abs(q.y - base.y) * 4; if (s < bs) { bs = s; best = q; } }
    if (!best) { const q = this.nav.nearest(k, base, 2.5); if (q && Math.abs(q.y - base.y) < 1.5) best = q; } if (!best) return false;
    if (human && !force) { const r = this.nav.path('human', this.hero.p, best); if (!r.complete || r.blocked) return false; }
    if (b.mode === 'downed' && !force) return false; if (b instanceof Companion) { b.prowl?.cancel(); b.perched = null; b.climb = null; if (b.mode !== 'downed') b.mode = 'ground'; } else b.cancelMantle();
    b.body.teleport(best.x, best.y + 0.06, best.z); copy(b.prev, b.p); b.vel.x = b.vel.y = b.vel.z = 0; b.airT = 0; b.yaw = b.prevYaw = yawTo(best, a.p); if (!b.busy || force) b.action = b.mode === 'downed' ? b.action : null; (human ? this.aiHero : this.aiComp).reset(); if (!quiet) this.fx('arrive', b.p, 0.8); return true;
  }
  private command(input: PlayerInput): void {
    if (input.command) { this.order = this.order === 'follow' ? 'stay' : 'follow'; this.emit({ t: 'toast', text: this.order === 'stay' ? this.story.fill(this.control === 'human' ? '{c} will wait here' : '{h} will wait here') : this.story.fill(this.control === 'human' ? '{c} is following' : '{h} is following'), icon: this.order === 'stay' ? 'stay' : 'follow' }); this.sfx('command', this.actor.p, 0.7); if (this.control === 'human' && !this.hero.busy) this.hero.begin('command', 0.6, { soft: true }); }
    if (input.recall) {
      this.order = 'follow'; this.sfx('whistle', this.actor.p, 1); const p = this.partner; if (this.control === 'human' && !this.hero.busy) this.hero.begin('command', 0.6, { soft: true });
      const far = dist(p.p, this.actor.p), k = p === this.hero ? 'human' as const : 'small' as const, r = this.nav.path(k, p.p, this.actor.p), ok = r.complete && !r.blocked && p.mode !== 'climb'; this.temp.add('did_recall');
      if (far > 14 || !ok) { if (!this.bringPartner(false)) this.emit({ t: 'toast', text: this.story.fill('{h} cannot reach you here'), sub: 'They will wait where they are' }); } else (p === this.hero ? this.aiHero : this.aiComp).reset(); if (p === this.comp && p.def.flies) this.aiComp.raven.called(this.hero);
    }
    if (input.ability) { this.training.press(); const c = this.comp; if (c.alive && c.distractCd <= 0 && c.mode !== 'climb') { if (this.control === 'human') c.distract(this); } else if (this.control === 'human') this.sfx('denied', c.p, 0.4); }
  }

  // ---- lift --------------------------------------------------------------------------------------------------
  onLift(a: Actor): boolean { return Math.abs(a.p.x - LIFT.x) < LIFT.half && Math.abs(a.p.z - LIFT.z) < LIFT.half && Math.abs(a.p.y - this.liftY) < 1.4; }
  callLift(to: 'top' | 'bottom'): void { this.liftGoal = LIFT[to]; this.liftHold = 0.3; this.sfx('lift_start', { x: LIFT.x, y: this.liftY, z: LIFT.z }, 1); }
  rideLift(to: 'top' | 'bottom'): void {
    if (this.liftMoving) return; const a = this.actor; if (!this.onLift(a)) { a.body.teleport(LIFT.x + 0.6, this.liftY + 0.05, LIFT.z + 0.2); copy(a.prev, a.p); } this.order = 'follow'; if (!this.onLift(this.partner)) { this.bringPartner(true, true); if (!this.onLift(this.partner)) { this.partner.body.teleport(LIFT.x - 0.8, this.liftY + 0.05, LIFT.z - 0.4); copy(this.partner.prev, this.partner.p); if (this.partner instanceof Companion) { this.partner.mode = 'ground'; this.partner.climb = null; } } }
    this.liftGoal = LIFT[to]; this.liftHold = 1.1; this.temp.add('riding'); this.sfx('lift_start', { x: LIFT.x, y: this.liftY, z: LIFT.z }, 1);
  }
  private lift(dt: number): void {
    if (this.liftHold > 0) { this.liftHold -= dt; return; } if (this.liftY === this.liftGoal) return;
    const d = this.liftGoal - this.liftY, s = Math.sign(d), left = Math.abs(d), v = LIFT.speed * clamp(Math.min(left, Math.abs(this.liftY - (s > 0 ? LIFT.bottom : LIFT.top)) + 0.25) / 1.6, 0.12, 1), was = this.liftY; this.liftY = left <= v * dt ? this.liftGoal : this.liftY + s * v * dt;
    const dy = this.liftY - was; for (const a of this.party) if (Math.abs(a.p.x - LIFT.x) < LIFT.half && Math.abs(a.p.z - LIFT.z) < LIFT.half && Math.abs(a.p.y - was) < (a.mode === 'fly' ? 2.4 : 1.2) && (a.mode !== 'fly' || a === this.partner)) { /* a partner in the air goes along with it and comes down on the way */ const r = LIFT.half - a.radius - 0.12; /* nobody is shoved over the edge on the way */ a.body.teleport(clamp(a.p.x, LIFT.x - r, LIFT.x + r), Math.max(a.p.y + dy, this.liftY + 0.02), clamp(a.p.z, LIFT.z - r, LIFT.z + r)); if (a.mode !== 'fly') a.body.grounded = true; }
    // whoever waits with their toes under the edge is eased back a step before it lands
    if (dy < 0) for (const a of this.party) { const x = a.p.x - LIFT.x, z = a.p.z - LIFT.z, m = Math.max(Math.abs(x), Math.abs(z)), gap = this.liftY - a.p.y; if (a.mode !== 'fly' && m >= LIFT.half && m < LIFT.half + a.radius + 0.06 && gap > 0 && gap < 3.4) { const by = Math.min(LIFT.half + a.radius + 0.06 - m, 1.2 * dt), side = Math.abs(x) > Math.abs(z); a.body.teleport(a.p.x + (side ? Math.sign(x) * by : 0), a.p.y, a.p.z + (side ? 0 : Math.sign(z) * by)); } }
    this.phys.setLift(this.liftY); this.phys.setBlocked('lift_gate', !this.liftAt('top'));
    if (this.liftY === this.liftGoal) { this.temp.delete('riding'); this.sfx('lift_stop', { x: LIFT.x, y: this.liftY, z: LIFT.z }, 1); this.requestSave(true); }
  }

  // ---- boss --------------------------------------------------------------------------------------------------
  startBoss(): void {
    this.temp.add('boss_on'); this.lockId = 0; const w = this.ensureWarden(); if (distXZ(this.hero.p, { x: ARENA.c[0], y: 0, z: ARENA.c[2] }) > ARENA.r || this.hero.p.z > -178) { this.hero.body.teleport(-52, -31.9, -184); copy(this.hero.prev, this.hero.p); }
    const c = this.comp; if (c.mode === 'downed') c.rise(this, 0.6); if (c.p.z > -176 || distXZ(c.p, this.hero.p) > 14) { const ctl = this.control; this.control = 'human'; this.bringPartner(true, true); this.control = ctl; }
    this.phys.setBlocked('arena_gate', true); this.sfx('door_stone', { x: -52, y: -31, z: -171 }, 1); this.story.play('warden_wake', () => { w.wake(this); this.combatT = 6; });
  }
  private ensureWarden(): Warden { if (!this.warden) { this.warden = new Warden(this.phys); this.foes.push(this.warden); this.muster = new Muster(this, this.warden); } return this.warden; }
  /** Whoever stands with the Warden. */ muster: Muster | null = null;
  private wardenSlain(): void {
    this.lockId = 0; this.addXp(180); this.temp.delete('boss_on'); this.story.set('warden_dead'); this.items.bronze = (this.items.bronze ?? 0) + 3; this.recalc(true); if (this.comp.mode === 'downed') this.comp.rise(this, 1); this.emit({ t: 'achievement', id: 'ACH_STONE_WARDEN' }); this.muster?.fall(this);
    this.story.play('warden_fall', () => { this.emit({ t: 'bark', who: this.story.fill('{h}'), text: 'It kept its watch longer than anyone remembered to thank it.' }); this.requestSave(true); });
  }

  // ---- the tick ----------------------------------------------------------------------------------------------
  private intent(input: PlayerInput, a: Hero | Companion): Intent {
    const it = idle(), s = Math.sin(input.camYaw), c = Math.cos(input.camYaw), l = Math.hypot(input.mx, input.my), k = l > 1 ? 1 / l : 1; it.mx = (s * input.my - c * input.mx) * k; it.mz = (c * input.my + s * input.mx) * k;
    it.sprint = input.sprint; it.walk = l < 0.5 && l > 0.05; it.crouch = input.crouch; it.jump = input.jump; it.jumpHeld = input.jumpHeld; it.dodge = input.dodge; it.dodgeHeld = input.dodgeHeld; it.light = input.light; it.guard = input.guard; it.signature = input.signature || (input.heavy && input.guard && a instanceof Hero); it.heavy = input.heavy && !it.signature; it.ability = input.ability; it.aimYaw = input.camYaw; it.aimPitch = input.camPitch; it.hold = input.lightHeld; it.aiming = input.guard && a instanceof Hero && !!input.eye;
    const lock = this.foeById(this.lockId); if (lock) { const y = yawTo(a.p, lock.p); it.aimYaw = y; if (!input.sprint || a.guarding) it.face = y; } else if (input.guard && a instanceof Hero) it.face = this.aim && this.aim.far > 1.2 ? yawTo(a.p, this.aim) : input.camYaw;
    return it;
  }
  tick(input: PlayerInput, dt = DT): void {
    this.time += dt; this.playSeconds += dt; this.camYaw = input.camYaw; const h = this.hero, c = this.comp;
    for (const a of this.party) a.beginTick(); for (const f of this.foes) f.beginTick();
    for (let i = this.timers.length - 1; i >= 0; i--) { const t = this.timers[i]; t.t -= dt; if (t.t <= 0) { this.timers.splice(i, 1); t.f(); } }
    this.combatT = Math.max(0, this.combatT - dt); this.healT -= dt; this.fadeT = Math.max(0, this.fadeT - dt); if (this.foesAware()) this.combatT = Math.max(this.combatT, 3);
    if (this.defeatT > 0) { this.defeatT -= dt; if (this.defeatT < 1.2 && this.defeatT + dt >= 1.2) this.respawn(); if (this.defeatT <= 0) this.defeatT = 0; }
    // ---- scenes. A press that closes a scene must not also act in the world.
    const wasLocked = this.inputLocked;
    if (this.dialogue) { const d = this.dialogue; d.t += dt; if ((input.interact || input.jump || input.light) && d.t > 0.25) { d.i++; d.t = 0; this.emit({ t: 'sfx', id: 'dialogue', vol: 0.25 }); if (d.i >= d.lines.length) { this.dialogue = null; d.then?.(); } } }
    else if (this.cine && input.skip && this.cine.t > 0.8) this.cine.t = this.cine.dur;
    if (this.cine) { const k = this.cine; k.t += dt; if (k.t >= k.dur && !this.dialogue) { this.cine = null; k.then?.(); } }
    const locked = wasLocked || this.inputLocked, hold = !!this.cine || this.defeatT > 1.2;
    // ---- player commands
    if (!locked) {
      if (input.switch) this.switchTo(this.control === 'human' ? 'companion' : 'human'); if (input.lantern) { this.lantern = !this.lantern; this.sfx(this.lantern ? 'lantern_on' : 'lantern_off', h.p, 0.7); }
      this.command(input); if (input.heal) this.heal(this.actor);
      if (input.lock) { if (this.lockId) this.lockId = 0; else { const t = this.pickTarget(this.actor, input.camYaw, 0, 0, 19) ?? this.foes.filter((f) => f.engaged && dist(f.p, this.actor.p) < 16).sort((a, b) => dist(a.p, this.actor.p) - dist(b.p, this.actor.p))[0]; if (t) { this.lockId = t.uid; this.sfx('lock', undefined, 0.4); } } }
      const L = this.foeById(this.lockId); if (this.lockId && (!L || dist(L.p, this.actor.p) > 26)) this.lockId = 0;
    }
    this.prompt = locked ? null : this.story.prompt(this.actor);
    if (input.interact && this.prompt && !this.actor.busy && !locked && this.dialogue === null) this.story.use(this.actor, this.prompt);
    this.mark.t = Math.max(0, this.mark.t - dt); this.aim = input.eye && this.actor === h && h.alive && !locked && !this.lockId ? sight(this, h, input.eye, input.camYaw, input.camPitch, input.help * (input.guard ? 1 : 2.5)) : null;
    // ---- partners
    const none = idle(); none.aimYaw = input.camYaw; const mine = locked ? none : this.intent(input, this.actor); const lead = this.actor, mate = this.partner;
    const theirs = hold || this.fadeT > 0 || this.temp.has('riding') ? idle() : (mate === h ? this.aiHero : this.aiComp).think(this, mate, lead, dt); if (this.temp.has('riding') && mate.mode === 'fly') theirs.dodgeHeld = true; if (locked && !hold) theirs.light = theirs.heavy = false;
    lead.abyss = null; mate.abyss = this.temp.has('riding') ? null : (mate === h ? this.aiHero : this.aiComp).abyss(this, mate);
    if (this.windT > 0) { this.windT -= dt; if (this.windT <= 0) { this.revive(h, 0.4); this.emit({ t: 'toast', text: this.story.fill('{c} pulled you back'), sub: 'Once between waylights' }); } }
    if (this.heroDownT > 0) { this.heroDownT -= dt; if (this.heroDownT <= 0) this.revive(h, 0.4); }
    h.update(this, this.control === 'human' ? mine : theirs, dt); c.update(this, this.control === 'human' ? theirs : mine, dt);
    this.wedged(h, this.control === 'human' ? mine : theirs, dt); this.wedged(c, this.control === 'human' ? theirs : mine, dt);
    this.apart(); for (const a of this.party) a.yawRate = angDiff(a.yaw, a.prevYaw) / dt;
    if (mate.alive && this.combatT <= 0 && mate.hp < mate.maxHp) mate.hp = Math.min(mate.maxHp, mate.hp + dt * 2.5);
    // ---- the world
    this.lift(dt); this.doors(dt); if (!hold) { for (const f of [...this.foes]) { f.update(this, dt); f.yawRate = angDiff(f.yaw, f.prevYaw) / dt; } this.muster?.update(this, dt); this.gang.update(this, dt); this.pack.update(this, dt); this.ambush.update(this, dt); this.combat.update(dt); this.spoils.update(dt); } else for (const f of this.foes) if (!f.alive) f.update(this, dt); /* whoever falls goes on falling while the scene looks on */
    if (this.digging) { this.digging.t += dt; if (c.action === null || c.mode === 'downed') this.digging = null; else if (c.def.id === 'bristle' && c.action.name === 'dig' && this.digging.t % SPADE.cycle > SPADE.kick + 0.04) { if (Math.random() < 0.55) { const s = Math.sin(c.yaw), k = Math.cos(c.yaw); this.emit({ t: 'fx', id: 'dig', x: c.p.x - s * 0.3, y: c.p.y + 0.14, z: c.p.z - k * 0.3, dx: -s, dy: 0.55, dz: -k, s: 1 }); } } else if (Math.random() < 0.2) { const g = DIGS.find((x) => x.id === this.digging!.id)!; this.fx(g.prop === 'mineral_wall' ? 'crystal' : 'dig', { x: g.p[0], y: g.p[1] + 0.3, z: g.p[2] }, 0.4); } }
    if (this.beamFx && (this.beamFx.t -= dt) <= 0) this.beamFx = null; this.gear(dt);
    this.story.update(dt); this.training.update(dt); this.falls(dt); this.spawner(dt); this.survey(dt); this.phys.step();
  }
  /** Moving parts: along with whoever works them, and back again when let go of too soon, when stuck, or when a spring pulls. */
  private gear(dt: number): void {
    for (const [id, m] of this.mech) {
      if (m.back) { m.t -= (dt / m.dur) * 1.6; if (m.t <= 0) this.mech.delete(id); continue; }
      if (m.done) { if (m.jam) this.mech.delete(id); else if (m.spring) { m.back = true; } continue; }
      if (m.by && !m.by()) { m.back = true; continue; } m.t = Math.min(1, m.t + dt / m.dur); if (m.t >= 1) m.done = true;
    }
  }
  private wedge = new Map<Actor, number>();
  /** Frees a character that is trying to move but cannot, so no seam in the rock can end a game. */
  private wedged(a: Actor, it: Intent, dt: number): void {
    const moved = dist(a.p, a.prev), want = Math.hypot(it.mx, it.mz) > 0.3 && !a.action?.atk && !(a as Hero).busy, hang = a.mode === 'air' && a.airT > 0.9 && moved < 0.002; let t = this.wedge.get(a) ?? 0;
    t = (want && moved < 0.0015) || hang ? t + dt : Math.max(0, t - dt * 4); if (t > (hang ? 0.6 : 1.8)) {
      const k = a === this.hero ? 'human' as const : 'small' as const, n = this.nav.nearest(k, a.p, 1), l = Math.hypot(it.mx, it.mz) || 1, wall = !hang && this.phys.cast(a.p.x, a.p.y + a.height * 0.5, a.p.z, it.mx / l, 0, it.mz / l, a.radius + 0.25) >= 0; t = 0;
      const off = !n || distXZ(n, a.p) > 0.45 || Math.abs(n.y - a.p.y) > 0.7;
      if (hang || !wall || off) { const to = n && dist(n, a.p) > 0.02 && Math.abs(n.y - a.p.y) < 1.4 && !this.swept(n) ? n : a === this.hero ? this.safePos.h : this.safePos.c; a.body.teleport(to.x, to.y + 0.08, to.z); a.vel.y = 0; a.airT = 0; this.stats.unwedged++; }
    }
    this.wedge.set(a, t);
  }
  /** Partners and foes nudge rather than block each other. */
  private apart(): void {
    const all: Actor[] = [...this.party, ...this.foes]; for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j]; if (!a.alive || !b.alive || (b instanceof Enemy && b.echo && b.deaf) || (a instanceof Companion && a.flying) || (b instanceof Companion && b.flying)) continue; const dx = b.p.x - a.p.x, dz = b.p.z - a.p.z, m = a.radius + b.radius, l = Math.hypot(dx, dz); if (l >= m || l < 1e-4 || Math.abs(a.p.y - b.p.y) > 1.2 || (a.mode === 'climb' && a.extra.ride && (a as Hero | Companion).prowl?.ride?.foe === b)) continue; /* nobody shoves what he is sitting on */ const k = (m - l) * 0.5, pair = i === 0 && j === 1, wa = pair ? (a === this.actor ? 0.05 : 0.9) : b instanceof Warden ? 1.8 : 0.8, wb = pair ? (b === this.actor ? 0.05 : 0.9) : b instanceof Warden ? 0 : 0.8; if (a.mode !== 'climb') a.body.move((-dx / l) * k * wa, 0, (-dz / l) * k * wa); if (b.mode !== 'climb') b.body.move((dx / l) * k * wb, 0, (dz / l) * k * wb); }
  }
  private doors(dt: number): void { for (const d of DOORS) { const open = this.doorOpen(d.id), t = this.doorT.get(d.id) ?? 0, g = open ? 1 : 0; if (t === g) continue; const n = clamp(t + Math.sign(g - t) * dt / d.time, 0, 1); this.doorT.set(d.id, n); if (d.bridge) this.phys.setBlocked(d.id, n > 0.98); else this.phys.setBlocked(d.id, n < 0.62); } }
  private strand = new Map<Actor, number>();
  /** Standing for a few seconds on a ledge that leads nowhere, usually after a missed leap. */
  private stranded(a: Actor, dt: number): boolean {
    let t = this.strand.get(a) ?? 0; const was = t; if (!a.body.grounded || a.mode !== 'ground' || !a.alive || this.inputLocked || this.temp.has('riding') || this.onLift(a) || (a instanceof Companion && a.def.flies)) t = 0; else { t += dt; if (Math.floor(t * 2) !== Math.floor(was * 2) && this.nav.connected(a === this.hero ? 'human' : 'small', a.p)) t = 0; }
    this.strand.set(a, t > 3 ? 0 : t); return t > 3;
  }
  /** Whether somebody here would be carried off at once: down in the mill race, or over the edge. The paths reach a little way in, for creatures climbing out. */
  swept(p: Vec3): boolean { return FALL_LIMITS.some((f) => p.x > f.box[0] - 0.2 && p.x < f.box[2] + 0.2 && p.z > f.box[1] - 0.2 && p.z < f.box[3] + 0.2 && p.y < f.y + 0.35); }
  /** Gone through the floor: that is close overhead, and nothing is below, whatever the feet may believe. */
  private under(a: Actor, dt: number): boolean {
    if ((a.mode !== 'air' && a.mode !== 'ground') || this.temp.has('riding') || this.liftMoving || Math.floor(this.time * 5) === Math.floor((this.time - dt) * 5) || Number.isFinite(this.phys.ground(a.p.x, a.p.y, a.p.z, 0.3, 8))) return false;
    const n = this.nav.nearest(a === this.hero ? 'human' : 'small', a.p, 0.5); return !!n && n.y - a.p.y > 0.7 && n.y - a.p.y < 4;
  }
  private shutInT = 0;
  /** The passage behind the return gate has no other way out. Nobody can walk in there before the gate has been raised, and whoever turns up in it all the same is set down in front of it. */
  private sealed(dt: number): void {
    if ((this.shutInT -= dt) > 0) return; this.shutInT = 1; if (this.flags.has('return_open') || this.inputLocked) return; const g = DOORS.find((d) => d.id === 'gate3')!, r = (g.yaw * Math.PI) / 180, out = { x: g.p[0] - Math.sin(r) * 1.4, y: g.p[1], z: g.p[2] - Math.cos(r) * 1.4 };
    for (const a of this.party) { if (dist(a.p, out) > 40 || (a.p.x - g.p[0]) * Math.sin(r) + (a.p.z - g.p[2]) * Math.cos(r) < 0.3) continue; const k = a === this.hero ? 'human' as const : 'small' as const, w = this.nav.path(k, a.p, out); if (!w.complete || w.blocked !== 'gate3') continue;
      const to = this.nav.nearest(k, out, 1.5) ?? out; if (a === this.hero) this.hero.cancelMantle(); a.body.teleport(to.x, to.y + 0.08, to.z); copy(a.prev, a.p); a.vel.x = a.vel.y = a.vel.z = 0; a.airT = 0; a.action = null; copy(a === this.hero ? this.safePos.h : this.safePos.c, to); if (a === this.actor) { this.emit({ t: 'fade', time: 0.8 }); this.fadeT = 0.5; } this.stats.unwedged++; }
  }
  private fell = new Map<Actor, { at: number; n: number }>();
  private falls(dt: number): void {
    this.sealed(dt); this.safeT -= dt; const ok = (a: Actor) => a.body.grounded && a.mode === 'ground' && a.alive;
    if (this.safeT <= 0) { this.safeT = 0.4; if (ok(this.hero) && !this.temp.has('riding')) { const n = this.nav.nearest('human', this.hero.p, 0.5); if (n && Math.abs(n.y - this.hero.p.y) < 0.6 && !this.swept(n)) copy(this.safePos.h, n); } if ((ok(this.comp) || this.comp.mode === 'perch') && !this.temp.has('riding')) { const n = this.nav.nearest('small', this.comp.p, 0.5); if (n && Math.abs(n.y - this.comp.p.y) < 0.6 && !this.swept(n)) copy(this.safePos.c, n); } }
    for (const a of this.party) {
      if (a instanceof Companion && (a.flying || a.mode === 'climb') && a.p.y > -58) continue; let wet = false; const lost = this.stranded(a, dt); let low = lost || a.p.y < -62 || a.airT > 4.5 || this.under(a, dt) || !Number.isFinite(a.p.y); for (const f of FALL_LIMITS) if (a.p.x > f.box[0] && a.p.x < f.box[2] && a.p.z > f.box[1] && a.p.z < f.box[3] && a.p.y < f.y) { low = true; wet = !!f.soft; } if (!low) continue; if (a instanceof Hero) a.cancelMantle();
      const last = this.fell.get(a), again = last && this.time - last.at < 2.5 ? last.n + 1 : 1, to = a === this.hero ? this.safePos.h : this.safePos.c; this.fell.set(a, { at: this.time, n: again });
      if (again > 2) { const w = WAYLIGHTS.find((x) => x.id === this.waylight)!, home = fromA(w.p); copy(to, this.nav.nearest(a === this.hero ? 'human' : 'small', { x: home.x + 1.4, y: home.y, z: home.z + 1.4 }, 3) ?? home); } // no footing where it was thought to be: back to the last light, not down the same hole for ever
      a.body.teleport(to.x, to.y + 0.08, to.z); copy(a.prev, a.p); a.vel.x = a.vel.y = a.vel.z = 0; a.airT = 0; a.action = null; if (a instanceof Companion) { a.mode = 'ground'; a.climb = null; }
      this.stats.falls++; if (a === this.actor) { this.emit({ t: 'fade', time: 1.1 }); this.fadeT = 0.7; if (a.hp > 14 && !wet && !lost) a.hp -= 12; this.sfx(wet ? 'splash_big' : 'fall', a.p, 0.9); }
    }
  }
  private spawner(dt: number): void {
    this.spawnT -= dt; for (let i = this.foes.length - 1; i >= 0; i--) { const f = this.foes[i]; if (f instanceof Enemy && f.state === 'dead' && f.deadT > 6) { f.dispose(); this.foes.splice(i, 1); } } if (this.spawnT > 0) return; this.spawnT = 0.5; const near = (p: Vec3) => Math.min(dist(p, this.hero.p), dist(p, this.comp.p));
    for (const [id, t] of this.slain) { const s = SPAWNS.find((x) => x.id === id); if (s && !s.once && this.time - t > RESPAWN_SECONDS && near(fromA(s.p)) > 60) this.slain.delete(id); }
    for (const s of SPAWNS) { if (this.slain.has(s.id) || this.foes.some((f) => f instanceof Enemy && f.spawn.id === s.id)) continue; if (!(s.need ?? []).every((f) => this.has(f)) || (s.not ?? []).some((f) => this.has(f))) continue; const d = near(fromA(s.p)); if (d > 44 || (d < 7 && s.group !== 'ambush' && this.time > 2)) continue; this.foes.push(hatch(s, this.phys)); }
    for (let i = this.foes.length - 1; i >= 0; i--) { const f = this.foes[i]; if (f instanceof Enemy && f.alive && !f.band && near(f.p) > 58 && !f.engaged) { f.dispose(); this.foes.splice(i, 1); } }
    if (this.has('warden_gate') && !this.has('warden_dead') && near({ x: -52, y: -32, z: -206 }) < 60) this.ensureWarden(); else if (this.warden && !this.temp.has('boss_on') && near(this.warden.p) > 70) { this.foes.splice(this.foes.indexOf(this.warden), 1); this.warden.dispose(); this.warden = null; for (const f of this.foes) if (f instanceof Enemy && f.band) f.dispose(); this.foes = this.foes.filter((f) => !(f instanceof Enemy && f.band)); this.muster = null; }
  }
  refreshTrail(): void { this.trailT = 0; }
  private survey(dt: number): void {
    const a = this.actor; this.mapT -= dt; this.lightT -= dt; this.trailT -= dt; this.saveCd -= dt;
    if (this.mapT <= 0) { this.mapT = 0.25; for (const q of this.party) { const r = q === a ? this.region : regionAt(q.p.x, q.p.y + 0.5, q.p.z); this.disc.mark(r.level, q.p.x, q.p.z, q.p.y, r.level === 0 ? 14 : r.id === 'chasm' || r.id === 'warden' ? 12 : 9); }
      const r = regionAt(a.p.x, a.p.y + 0.5, a.p.z); if (r !== this.region) { this.region = r; const first = !this.flags.has('visited_' + r.id); this.flags.add('visited_' + r.id); if (first || this.time - (this.lastRegion.get(r.id) ?? -1e9) > 240) this.emit({ t: 'region', id: r.id, name: r.name }); if (first) { this.addXp(8); if (r.id !== 'chasm' && r.id !== 'warden') this.requestSave(true); if (r.id === 'den') this.emit({ t: 'achievement', id: 'ACH_HIDDEN_DEN' }); } this.lastRegion.set(r.id, this.time); } }
    if (this.lightT <= 0) { this.lightT = 0.3; if (!this.temp.has('boss_on')) for (const w of WAYLIGHTS) { if (w.need && !this.has(w.need)) continue; if (dist(a.p, fromA(w.p)) < 2.9 && this.waylight !== w.id && a === this.hero) this.kindle(w.id); }
      if (a === this.comp && this.comp.prowl) { const o = this.comp.prowl.opening; if (o?.kind === 'takedown' || o?.kind === 'drag') this.hint(o.kind); if (!this.comp.def.flies && this.foes.some((f) => big(f.kind) && f.alive && dist(f.p, a.p) < 14 && !f.deaf)) this.hint(this.comp.def.climbs ? 'spring' : this.comp.def.fury ? 'rage' : 'arm'); if (o?.kind === 'maul' || o?.kind === 'crawl') this.hint('rage'); if (o?.kind === 'harry') this.hint('harry'); }
      if (a === this.hero && this.comp.def.fury) { const r = this.comp.prowl?.ride; if (r?.on) this.hint('raging'); if (this.comp.alive && this.comp.distractCd <= 0 && this.foes.filter((f) => f.alive && f.engaged && f.target === a && dist(f.p, a.p) < 7).length > 1) this.hint('growl'); }
      if (a === this.hero && this.foes.some((f) => f.caught?.how === 'arm')) this.hint('pinned'); if (a === this.hero && this.foes.some((f) => f.harried)) this.hint('harried');
      if (a === this.hero && this.hero.prowl && this.comp.alive && this.foes.some((f) => big(f.kind) && f.alive && f.engaged && dist(f.p, a.p) < 14 && !f.deaf)) this.hint('duo');
      if (this.combatT > 0) { this.hint('combat'); if (a.hp < a.maxHp * 0.55) this.hint('heal'); if (this.stats.kills > 0) this.hint('lock'); if (this.stats.kills > 0 && a === this.hero && this.foes.some((f) => f.alive && f.engaged && dist(f.p, a.p) > 6)) this.hint('aim'); if (this.stats.kills > 2) this.hint('signature'); if (this.stats.kills > 3 && this.control === 'human') this.hint('chain'); if (this.stats.kills > 4) this.hint('distract'); this.training.coach(); }
      if (this.combatT <= 0 && !this.training.lesson && STONES.some((q) => Math.hypot(a.p.x - q.p[0], a.p.z - q.p[2]) < 7 && Math.abs(a.p.y - q.p[1]) < 2 && !this.flags.has(q.id) && (!q.need || this.has(q.need)))) this.hint('stone');
      if (a === this.hero && this.hero.p.z < 17 && this.hero.p.z > 12) this.hint('jump'); if (a === this.hero && this.combatT <= 0) for (const l of LADDERS) if (Math.abs(a.p.y - l.p[1]) < 1 && Math.hypot(a.p.x - l.p[0], a.p.z - l.p[2]) < 3.2) this.hint('ladder'); if (this.control === 'companion' && this.aiHero.status === 'wait' && this.flags.has('gate1_open')) this.hint('recall'); if (this.region.id === 'upper_works' && this.has('visited_upper_works')) this.hint('approach'); }
    if (this.story.conduit()?.ready && !this.digging && !this.beamFx) { this.sealT += dt; if (this.sealT > 24) this.conduitHint(); } else this.sealT = Math.min(this.sealT, 12);
    if (this.comp.sensing) { this.hintDone('scent'); if (this.trailT <= 0) { this.trailT = 1.2; this.trail = this.story.trail(); for (const f of this.foes) if (f.alive && dist(f.p, this.comp.p) < 26) f.revealed = Math.max(f.revealed, 2.4); } } else this.trailT = Math.min(this.trailT, 0);
  }
  private lastRegion = new Map<string, number>();
  secretsTotal(): number { return PICKUPS.filter((p) => p.secret).length; }
}
export { WARDEN_HP };
