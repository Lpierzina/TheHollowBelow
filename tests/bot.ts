import { WATER_STAGES } from '../src/data/quest.ts';
import type { Foe } from '../src/sim/enemy.ts';
import { emptyInput, type PlayerInput } from '../src/sim/input.ts';
import { clamp, dist, distXZ, fromA, yawTo, type Vec3 } from '../src/sim/math.ts';
import { PathFollower } from '../src/sim/nav.ts';
import { parseSave } from '../src/sim/save.ts';
import { DT, Sim, type SimWorld } from '../src/sim/sim.ts';
import type { SimEvent } from '../src/sim/events.ts';
import { rock } from '../src/world/sdf.ts';
import { ARENA, INTERACTS, JUMP_LINKS, PICKUPS, ROUTES, type HeroId, type RouteId } from '../src/world/entities.ts';

export class BotError extends Error {}
/** Plays through PlayerInput only: it can press what a player can press and see what the HUD shows. */
export class Bot {
  sim: Sim; readonly world: SimWorld; readonly log: string[] = []; events: SimEvent[] = []; ticks = 0; private path = new PathFollower(); private atk = 0; verbose = false; private side = 1; private sideT = 0; deaths = 0; fightTicks = 0; /** How many times slower than it can it strikes, and how often it is caught napping by a blow: somebody at home, not a machine. */ pace = 1; nap = 0; private dozing = false; private readonly seenBlow = { a: null as unknown }; onTick: (() => void) | null = null;
  constructor(world: SimWorld, hero: HeroId, sim?: Sim) { this.world = world; this.sim = sim ?? new Sim(world, hero); }
  get s(): Sim { return this.sim; }
  note(t: string): void { const m = `${(this.ticks * DT).toFixed(0).padStart(5)}s ${t}`; this.log.push(m); if (this.verbose) console.log(m); }
  tick(i: Partial<PlayerInput> = {}): void {
    this.sim.tick({ ...emptyInput(), ...i }); this.ticks++; this.onTick?.();
    for (const e of this.sim.drain()) { this.events.push(e); if (e.t === 'quest') this.note(`quest: ${e.title}`); if (e.t === 'gameover') { this.deaths++; this.note('DEFEAT'); } } if (this.events.length > 5000) this.events.splice(0, 2500);
    const p = this.sim.actor.p; if (!Number.isFinite(p.x + p.y + p.z)) throw new BotError('position is not finite');
    if (this.ticks % 20 === 0) for (const a of this.sim.party) { /* the game has four seconds to put right whoever went through the floor or into a wall: it does so after three */ if (a === this.sim.hero && this.sim.party.every((q) => rock(q.p.x, q.p.y + q.height / 2, q.p.z) <= 0.45)) this.rocky = 0; const d = rock(a.p.x, a.p.y + a.height / 2, a.p.z); if (d > 0.45 && this.rocky++ > 11) throw new BotError(`${a.kind} is inside solid rock (${d.toFixed(2)} m) at ${a.p.x.toFixed(1)},${a.p.y.toFixed(1)},${a.p.z.toFixed(1)}`); }
  }
  wait(t: number): void { for (let i = 0; i < t / DT; i++) this.scene(); }
  /** Advances dialogue and scenes the way an impatient reader would. */
  scene(): void { const s = this.s; if (s.dialogue) this.tick({ interact: s.dialogue.t > 0.4 }); else if (s.cine) this.tick({ skip: s.cine.t > 1 }); else this.tick(); }
  settle(): void { let n = 0; while ((this.s.dialogue || this.s.cine || this.s.inputLocked) && n++ < 9000) this.scene(); if (n >= 9000) throw new BotError(`scene never ended: ${this.s.dialogue?.id ?? this.s.cine?.id}`); }
  as(who: 'human' | 'companion'): void { this.settle(); let n = 0; while (this.s.control !== who) { this.tick({ switch: n % 20 === 0 }); if (n++ > 1500) throw new BotError(`cannot switch to ${who}`); } }
  private move(yaw: number, o: Partial<PlayerInput> = {}): void { this.tick({ my: 1, camYaw: yaw, ...o }); }
  private threat(): Foe | null { let b: Foe | null = null, d = 1e9; for (const f of this.s.foes) { if (!f.alive || !f.engaged) continue; const q = dist(f.p, this.s.actor.p); if (q < d) { d = q; b = f; } } return d < 9 ? b : null; }

  /** One tick of ordinary fighting. */
  fight(f: Foe): void {
    this.fightTicks++; const s = this.s, a = s.actor, d = distXZ(a.p, f.p) - f.radius - a.radius, yaw = yawTo(a.p, f.p), k = f.action?.atk, hero = a === s.hero, ranged = hero && !!s.hero.def.lights[0].proj; this.atk -= DT; this.sideT -= DT; if (this.sideT <= 0) { this.sideT = 2; this.side = Math.random() < 0.5 ? -1 : 1; }
    const i: Partial<PlayerInput> = { camYaw: yaw, my: d > (ranged ? 7 : 0.9) ? 1 : ranged && d < 3 ? -1 : 0, mx: this.side * 0.4, sprint: d > 6 };
    if (s.lockId !== f.uid && this.ticks % 30 === 0) i.lock = true;
    if (a.hp < a.maxHp * 0.42 && (s.items.draught ?? 0) > 0) i.heal = this.ticks % 20 === 0;
    const windup = k && f.action!.t < k.windup ? k.windup - f.action!.t : 9; const boss = f.kind === 'warden'; if (k && this.seenBlow.a !== f.action) { this.seenBlow.a = f.action; this.dozing = Math.random() < this.nap; }
    if (windup < 0.24 && !this.dozing && d < (boss ? 7 : 3.4) && f.target === a) { i.mx = this.side; i.my = -0.5; i.dodge = this.ticks % 4 === 0; i.sprint = false; this.tick(i); return; }
    if (this.atk <= 0 && d < (ranged ? 13 : 1.7)) { this.atk = (hero ? (ranged ? 0.4 : 0.34) : 0.55) * this.pace; if (hero && s.hero.stamina > 45 && Math.random() < 0.22) i.heavy = true; else i.light = true; if (hero && s.hero.focus > 0 && Math.random() < 0.12) { i.light = i.heavy = false; i.signature = true; } }
    if (!s.phys.sees(a.chest(), f.chest()) && a.mode !== 'fly') { const c = this.path.update(s.nav, hero ? 'human' : 'small', a.p, f.p, DT); if (c) { i.camYaw = yawTo(a.p, c); i.my = 1; i.mx = 0; } }
    this.tick(i);
  }
  /** Fights until it is quiet; defeated, it comes back from the waylight to where it stood, as anybody would. */
  /** Weapons that orcs have dropped: whoever plays picks them up once it is quiet. */
  private rocky = 0; private looting = false;
  loot(): void { const s = this.s; if (this.looting || s.actor !== s.hero) return; this.looting = true; try { for (const l of [...s.spoils.lying]) { if (dist(l.p, s.hero.p) > 22) continue; this.settle(); this.go(l.p, 1.1); for (let n = 0; n < 6 / DT && s.spoils.lying.includes(l); n++) { if (n === 150) this.go(l.p, 0.35); /* a lever or a mate lying closer is offered first: step right onto it */ if (this.threat()) { this.looting = false; this.clear(); this.looting = true; this.go(l.p, 1.1); } this.tick({ interact: s.prompt?.id === 'spoil_' + l.id && !s.hero.busy }); } if (s.spoils.lying.includes(l)) throw new BotError(`could not pick up ${l.id}`); } } finally { this.looting = false; } }
  clear(max = 60): void { let n = 0, dead = this.deaths; const at = { ...this.s.actor.p }; for (;;) { const f = this.threat(); if (this.deaths !== dead) { dead = this.deaths; n = 0; this.settle(); this.go(at, 1.5); continue; } if (!f || f.kind === 'warden') { this.loot(); return; } this.fight(f); if (n++ > max / DT) throw new BotError(`fight never ended: ${f.name} hp ${f.hp.toFixed(0)}`); if (this.s.inputLocked) this.settle(); } }

  /** Walks the controlled character along the navigation mesh. */
  go(to: Vec3, near = 0.9, o: { fight?: boolean; max?: number; sprint?: boolean } = {}): void {
    const s = this.s; let n = 0, still = 0, last = { ...s.actor.p }, dead = this.deaths; this.path.clear();
    for (;;) {
      if (this.deaths !== dead) { dead = this.deaths; n = 0; if (dead > 8) throw new BotError('defeated over and over'); }
      if (s.inputLocked) { this.settle(); this.path.clear(); } const a = s.actor, k = a === s.hero ? 'human' as const : 'small' as const;
      if (distXZ(a.p, to) < near && Math.abs(a.p.y - to.y) < 1.9) return;
      const f = o.fight === false ? null : this.threat(); if (f && dist(f.p, a.p) < 6.5) { this.fight(f); continue; }
      if (n++ > (o.max ?? 120) / DT) throw new BotError(`could not reach ${to.x.toFixed(1)},${to.y.toFixed(1)},${to.z.toFixed(1)} from ${a.p.x.toFixed(1)},${a.p.y.toFixed(1)},${a.p.z.toFixed(1)} as ${a.kind} (${a.mode}; blocked ${this.path.blocked}; complete ${this.path.complete})`);
      const c = this.path.update(s.nav, k, a.p, to, DT); if (!c) { const q = s.nav.nearest(k, a.p, 5); if (q) this.move(yawTo(a.p, q) + Math.sin(this.ticks / 40), { my: 1 }); else this.tick(); continue; } // no path from a corner behind a bench: out of it first
      let jump = false, yaw = yawTo(a.p, c); const probe = s.phys.ground(a.p.x + Math.sin(yaw) * 0.6, a.p.y, a.p.z + Math.cos(yaw) * 0.6, 0.8, 1.6);
      if (!Number.isFinite(probe) && a.body.grounded) jump = true; if (still > 20) { jump = still === 21 || this.ticks % 30 === 0; if (still > 48) yaw += this.side * 0.9; if (still > 70) { still = 0; this.side *= -1; } }
      for (const l of JUMP_LINKS) for (const [u, v] of [[l.a, l.b], [l.b, l.a]]) { const lx = v[0] - u[0], lz = v[2] - u[2], L = Math.hypot(lx, lz), al = ((a.p.x - u[0]) * lx + (a.p.z - u[2]) * lz) / L; if (Math.abs(a.p.y - u[1]) < 0.9 && al > -0.5 && al < 0.6 && Math.abs(a.p.x - u[0]) < 2.4 && (Math.sin(yaw) * lx + Math.cos(yaw) * lz) / L > 0.5 && a.body.grounded) { jump = this.ticks % 4 === 0; } }
      const end = distXZ(a.p, to); this.move(yaw, { my: end < 1.2 ? 0.7 : 1, sprint: o.sprint ?? true, jump }); if (Math.hypot(a.p.x - last.x, a.p.z - last.z) < 0.012) still++; else still = Math.max(0, still - 1); last = { ...a.p };
    }
  }
  /** Steers straight through authored waypoints, using jump, climb, dig and flight as the species allows. */
  route(id: RouteId, from = 0): void {
    for (let n = 0; n < 900 && (this.s.defeatT > 0 || this.s.inputLocked); n++) { this.tick(); if (this.s.inputLocked && this.s.defeatT <= 0) this.settle(); } // beaten a moment ago: first wake at the light
    const s = this.s, pts = ROUTES[id][s.comp.def.id].map(fromA), dead = this.deaths, from0 = { ...s.hero.p }; this.as('companion'); const c = s.comp; if (from === 0 && !c.def.flies && dist(c.p, pts[0]) > 2.5 && s.nav.path('small', c.p, pts[0]).complete) this.go(pts[0], 0.9, { max: 40 });
    if (from === 0 && c.def.flies && distXZ(s.hero.p, pts[0]) > 11) { const g = s.phys.ground(pts[0].x, pts[0].y, pts[0].z, 0, 16), q = Number.isFinite(g) ? s.nav.nearest('human', { x: pts[0].x, y: g, z: pts[0].z }, 3) : null, w = q && s.nav.path('human', s.hero.p, q); if (q && w!.complete && !w!.blocked) { this.as('human'); this.go(q, 3); this.recall(); this.as('companion'); } } // driven off in a fight: both go back there first, and do not fly at the wall in between
    if (from === 0 && c.def.flies && dist(c.p, s.hero.p) > 5 && dist(c.p, pts[0]) > 6) { this.as('human'); this.recall(); for (let n = 0; n < 12 / DT && dist(c.p, s.hero.p) > 4; n++) this.tick(); this.as('companion'); } // left behind in a fight: called back first, as anybody would
    for (let i = from; i < pts.length; i++) { const p = pts[i]; let n = 0, still = 0, last = { ...c.p }, leave = 0;
      for (;;) {
        if (s.inputLocked) this.settle(); if (this.deaths !== dead) { this.as('human'); this.go(from0, 1.5); this.recall(); return this.route(id); } if (s.control !== 'companion') { this.wait(1); this.as('companion'); }
        const air = c.mode === 'fly', d = distXZ(c.p, p), dy = p.y - c.p.y; if (d < (c.def.flies ? 1 : i === pts.length - 1 ? 0.8 : 0.75) && Math.abs(dy) < (c.def.flies ? 1.1 : 1.6)) break;
        const q = pts[i + 1]; if (q && c.body.grounded && dist(c.p, q) < dist(p, q) * 0.85) break;
        if (n === Math.round(6 / DT) && !air && Math.abs(dy) < 1.6 && s.nav.path('small', c.p, p).complete) { n++; this.go(p, 0.7, { max: 15 }); continue; } // something is in the way: walk round it, as anybody would
        if (n++ > 25 / DT) throw new BotError(`${c.def.name} stuck on route ${id} point ${i} (${p.x},${p.y},${p.z}) at ${c.p.x.toFixed(1)},${c.p.y.toFixed(1)},${c.p.z.toFixed(1)} ${c.mode}`);
        if (s.prompt?.kind === 'dig' && !c.busy) { this.tick({ interact: true }); continue; } if (c.action?.name === 'dig' || (c.action?.name === 'claw' && s.digging)) { this.tick(); continue; }
        const f = this.threat(); if (f && dist(f.p, c.p) < 3.2 && !c.def.flies && c.mode !== 'climb') { this.fight(f); continue; }
        if (d < 1 && dy < -1.6 && c.body.grounded && leave <= 0) leave = 70; const yaw = leave-- > 0 ? Math.floor(n / 71) * 1.7 : yawTo(c.p, p); if (c.def.flies) { this.tick({ my: clamp(d / 1.5, 0.25, 1), camYaw: yaw, jump: !air && this.ticks % 20 === 0, jumpHeld: air && dy > 0.3, dodgeHeld: air && dy < -0.35 }); }
        else { const wall = c.mode === 'climb', gap = !wall && c.body.grounded && !Number.isFinite(s.phys.ground(c.p.x + Math.sin(yaw) * 0.55, c.p.y, c.p.z + Math.cos(yaw) * 0.55, 0.8, 1.9)); this.tick({ my: 1, camYaw: yaw, sprint: d > 6 || gap || c.airT > 0, jump: (gap && d > 2 && dy > -1.6) || (still > 25 && !wall && this.ticks % 25 === 0) }); }
        if (dist(c.p, last) < 0.01) still++; else still = 0; last = { ...c.p };
      } }
  }
  use(id: string, done?: () => boolean, max = 12): void {
    const s = this.s, i = INTERACTS.find((x) => x.id === id); let n = 0, fights = 0, still = 0, last = { ...s.actor.p }; const ok = done ?? (() => (i?.set ?? []).every((f) => s.flags.has(f))); // time spent chasing somebody off does not count, up to a point
    while (!ok()) { if (n++ > max / DT) throw new BotError(`interaction ${id} did not finish; prompt ${s.prompt?.id ?? 'none'} (${s.prompt?.label ?? ''}) at ${JSON.stringify(s.actor.p)}`); if (s.dialogue || s.cine) { this.scene(); continue; } const f = this.threat(); if (f && dist(f.p, s.actor.p) < 5 && !(f.kind === 'warden')) { this.clear(); if (fights++ < 10) n = -10 / DT; continue; } if (s.prompt?.id === id && !s.actor.busy) this.tick({ interact: true }); else if (i && !s.actor.busy && distXZ(s.actor.p, fromA(i.p)) > i.r * 0.6) { const c = distXZ(s.actor.p, fromA(i.p)) > 2.5 ? this.path.update(s.nav, s.actor === s.hero ? 'human' : 'small', s.actor.p, fromA(i.p), DT) : null; still = dist(s.actor.p, last) < 0.01 ? still + 1 : Math.max(0, still - 0.2); last = { ...s.actor.p }; const out = still > 40 ? s.nav.nearest(s.actor === s.hero ? 'human' : 'small', s.actor.p, 1.5) : null; /* caught on a corner: back to open floor first */ this.move(yawTo(s.actor.p, out ?? c ?? fromA(i.p)), { my: 0.7 }); } else this.tick(); }
    this.settle();
  }
  goUse(id: string, done?: () => boolean): void { const i = INTERACTS.find((x) => x.id === id)!; this.go(fromA(i.p), i.r * 0.75); this.use(id, done); }
  recall(): void { let n = 0; while (n++ < 5) this.tick({ recall: n === 2 }); }
  /** Saves, throws the whole simulation away and loads it again from text. */
  reload(tag = ''): void { this.settle(); const text = JSON.stringify(this.s.capture(1)); const at = { ...this.s.hero.p }, hero = this.s.hero.def.id; this.sim.dispose(); this.sim = new Sim(this.world, hero); this.sim.load(parseSave(text)); this.path.clear(); this.note(`reload ${tag}: hero moved ${dist(at, this.sim.hero.p).toFixed(1)} m`); this.wait(0.3); }

  // ---- the chapter -------------------------------------------------------------------------------------------
  chapter(o: { reloads?: boolean; secrets?: boolean; until?: string } = {}): void {
    const s = () => this.s, R = (t: string) => { if (o.reloads) this.reload(t); }, stop = (f: string) => o.until === f;
    s().newGame(); this.settle(); this.as('human'); this.goUse('elder', () => s().has('quest_started')); this.goUse('merchant', () => s().has('supplies')); R('village');
    this.go({ x: 0, y: -0.4, z: 22 }); this.go({ x: 0, y: -2, z: 1 }); this.route('gate1'); this.use('gate1_release'); if (stop('gate1_open')) return; R('gate1'); this.as('human'); this.recall(); this.wait(3);
    this.go({ x: 0, y: -3, z: -15 }); this.go({ x: 9.5, y: -6, z: -47 }); this.clear(); this.use('clue_claws'); this.go({ x: -26, y: -6, z: -34 }); this.clear(); this.use('clue_note'); if (o.secrets) { this.grab('got_uw_draught'); this.grab('got_uw_tools'); }
    this.go({ x: 32, y: -6.9, z: -44.6 }); this.clear(); this.route('collapse'); this.use('gate2_release'); this.as('human'); this.recall(); R('gate2'); if (stop('gate2_open')) return;
    this.go({ x: 45, y: -8, z: -44.6 }); this.clear(); this.go({ x: 60, y: -10, z: -50 }); this.route('camp'); this.use('survivor', () => s().has('miner_found')); R('found'); this.as('human'); this.go({ x: 69.4, y: -10, z: -62 }, 1.4); this.use('aid_miner', () => s().has('miner_rescued'));
    this.secure(); R('secured'); if (stop('camp_secured')) return; this.as('human'); this.goUse('gate3_lever'); if (o.secrets) { this.grab('got_camp_draught'); this.grab('got_camp_ore'); }
    this.go({ x: 47, y: -19, z: -97 }); this.clear(); if (o.secrets) { this.grab('got_gr_crystal1'); this.grab('got_gr_crystal2'); this.grab('got_gr_alcove'); this.den(); }
    this.go({ x: 6, y: -23, z: -101 }, 1.4); this.go({ x: -4, y: -26, z: -104 }); this.clear(); for (const w of WATER_STAGES) { if (w.who === 'companion') { this.as('human'); if (dist(s().comp.p, s().hero.p) > 9) this.recall(); this.route(w.route!); this.use(w.until); } else { this.as('human'); const id = w.until === 'ww_flow' ? 'ww_crank' : 'ww_lever'; this.goUse(id, () => s().has(w.until)); } R(w.until); } if (stop('ww_power')) return;
    this.as('human'); this.recall(); this.go({ x: -34, y: -28, z: -64 }, 1.2); this.clear(); this.use('lift_start'); R('lift'); this.lift(); this.lift(); if (stop('lift_on')) return;
    this.as('human'); this.go({ x: -52, y: -29.1, z: -103 }); this.settle(); this.recall(); this.wait(1); this.route('chasm'); this.use('chasm_mech'); R('bridge'); this.as('human'); this.recall(); this.wait(6); this.go({ x: -52, y: -29.2, z: -130 }); this.clear(); this.go({ x: -52, y: -30.6, z: -155 }); this.clear(); if (stop('chasm_crossed')) return;
    this.go({ x: 1, y: -33, z: -156 }, 1.5); this.clear(); if (dist(s().comp.p, s().hero.p) > 9) this.recall(); this.route('relic'); this.use('relic'); R('relic'); this.as('human'); this.recall(); this.goUse('relic_install', () => s().has('warden_gate')); R('origin'); if (stop('warden_gate')) return;
    this.go({ x: -53, y: -31, z: -164 }, 1.4); this.clear(); this.wait(0.6); this.boss(); if (stop('warden_dead')) return; R('boss');
    this.as('human'); if (dist(s().comp.p, s().hero.p) > 9) this.recall(); this.go({ x: -52, y: -33, z: -238 }, 1.6); let n = 0; while (!s().has('seal_seen')) { this.scene(); if (n++ > 1800) throw new BotError('the seal did not answer to both partners'); if (n % 300 === 299) this.recall(); } this.settle(); R('seal');
    this.go({ x: -37, y: -28, z: -63.4 }, 1.6, { max: 300 }); this.lift(); this.go({ x: 0, y: 0, z: 40 }, 2, { max: 300 }); this.goUse('elder', () => s().has('quest_complete')); this.wait(1); R('end'); this.note(`complete, deaths ${this.deaths}, level ${s().level}`);
  }
  grab(id: string): void { const k = PICKUPS.find((p) => p.id === id)!; this.as('human'); this.go(fromA(k.p), 0.9); this.wait(0.1); if (!this.s.has(id)) throw new BotError(`pickup ${id} not collected`); }
  den(): void { this.as('human'); if (dist(this.s.comp.p, this.s.hero.p) > 9) this.recall(); const c = this.s.comp.def.id; const p = ROUTES.den[c][0]; this.go({ x: p[0], y: -19, z: p[2] - (c === 'rune' ? 3 : 0) }, 2.2); this.clear(); this.recall(); this.wait(1); this.route('den'); const k = PICKUPS.find((q) => q.id === 'got_den_gift')!; this.go(fromA(k.p), 0.8); this.wait(0.2); if (!this.s.has('got_den_gift')) throw new BotError('den gift not collected'); this.as('human'); this.recall(); this.wait(0.5); }
  secure(): void { let n = 0; this.as('human'); while (!this.s.has('camp_secured')) { const s = this.s; if (n++ > 200 / DT) throw new BotError('camp ambush never resolved'); if (s.inputLocked) { this.scene(); continue; } const f = s.foes.filter((x) => x.alive).sort((a, b) => dist(a.p, s.actor.p) - dist(b.p, s.actor.p))[0]; if (f && dist(f.p, s.actor.p) < 14) this.fight(f); else if (f && dist(f.p, s.hero.p) < 40) { const c = this.path.update(s.nav, 'human', s.hero.p, f.p, DT); if (c) this.move(yawTo(s.hero.p, c)); else this.tick(); } else if (distXZ(s.hero.p, { x: 60, y: 0, z: -49 }) > 3) { const c = this.path.update(s.nav, 'human', s.hero.p, { x: 60, y: -10, z: -49 }, DT); if (c) this.move(yawTo(s.hero.p, c), { sprint: true }); else this.tick(); } else this.tick(); } this.wait(1.6); this.settle(); }
  lift(): void { const s = this.s, top = s.liftAt('top'), id = top ? 'lift_down' : 'lift_ride'; if (!top) { if (dist(s.hero.p, { x: -36.4, y: -28, z: -63.6 }) > 1.4) this.go({ x: -36.6, y: -28, z: -63.4 }, 1); } let n = 0; const y0 = s.liftY; while (s.liftY === y0) { if (n++ > 900) throw new BotError(`lift did not start; prompt ${s.prompt?.id}`); this.tick({ interact: s.prompt?.id === id && n % 10 === 0 }); } n = 0; while (s.liftMoving) { this.tick(); if (n++ > 3000) throw new BotError('lift never arrived'); } if (Math.abs(s.hero.p.y - s.liftY) > 0.6 || Math.abs(s.comp.p.y - s.liftY) > 1.5) throw new BotError(`lift left somebody behind: hero ${s.hero.p.y.toFixed(1)}, companion ${s.comp.p.y.toFixed(1)}, platform ${s.liftY}`); }
  boss(): void {
    const s = this.s; let tries = 0, n = 0, conduits = 0; this.note('boss: start'); const id = `conduit_${s.comp.def.id}`;
    while (!s.has('warden_dead')) {
      if (n++ > 900 / DT) throw new BotError(`boss took too long; phase ${s.warden?.phase_} hp ${s.warden?.hp.toFixed(0)}`); if (s.inputLocked) { this.scene(); continue; }
      const w = s.warden; if (!w || w.asleep) { if (s.has('boss_on')) { this.tick(); continue; } this.as('human'); if (tries++ > 12) throw new BotError('lost to the Warden too often'); if (dist(s.comp.p, s.hero.p) > 10) this.recall(); this.go({ x: -52, y: -32, z: -184 }, 1.5); this.wait(0.2); continue; }
      if (w.sealed && w.conduitCd <= 1 && s.comp.alive && w.action?.name !== 'roar') { this.as('companion'); try { const pts = ROUTES.arena[s.comp.def.id]; if (dist(s.comp.p, fromA(pts[0])) > 3 && !s.comp.def.flies && s.comp.def.id !== 'bristle') this.go(fromA(pts[0]), 1.2, { fight: false, max: 25 }); if (s.warden !== w) continue; this.route('arena'); if (!s.has('dug_arena_b') && s.comp.def.id === 'bristle') { let q = 0; while (!s.has('dug_arena_b') && q++ < 900) this.tick({ interact: s.prompt?.kind === 'dig' && !s.comp.busy }); } let q = 0; while (w.exposed <= 0 && q++ < 900 && s.control === 'companion' && s.warden === w) this.tick({ interact: s.prompt?.id === id && !s.comp.busy }); if (w.exposed > 0) conduits++; } catch (e) { this.note(`conduit attempt failed: ${(e as Error).message}`); if (tries++ > 12) throw e; } if (s.hero.alive) this.as('human'); continue; }
      if (s.control !== 'human' && s.hero.alive) { this.as('human'); continue; } const by = this.threat(); this.fight(by && by !== w && w.exposed <= 0 && dist(by.p, s.actor.p) < 4.5 ? by : w); // whoever has come to help it is dealt with first, unless its core is open
      if (w.stones.some((q) => q.t > 0.4 && q.t < q.dur && distXZ(q, s.actor.p) < q.r + 0.8)) this.tick({ mx: 1, camYaw: yawTo(s.actor.p, fromA(ARENA.c)), dodge: true });
    }
    this.note(`boss: down in ${(n * DT).toFixed(0)}s, conduits ${conduits}`); this.settle();
  }
}
