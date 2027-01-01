import type { AttackDef } from '../data/heroes.ts';
import { movesOf, NOTES, STONES, type Deed, type MoveDef, type StoneDef, type Step } from '../data/lessons.ts';
import type { Action, Actor } from './actor.ts';
import { Companion } from './companion.ts';
import { Echo } from './echo.ts';
import type { Foe } from './enemy.ts';
import { Hero } from './hero.ts';
import { angDiff, dist, distXZ, fromA, yawTo, type Vec3 } from './math.ts';
import type { Ride } from './prowl.ts';
import type { Sim } from './sim.ts';

interface Lesson { stone: StoneDef; steps: Step[]; i: number; n: number; mix: Set<Deed>; /** Seconds of taking a breath before the next step; `over` once it was the last one. */ rest: number; over: boolean; away: number }
export interface StepView { move: MoveDef; text: string; n: number; of: number; state: 'done' | 'now' | 'next' }
/** Blows, in contrast to not being there, or looking about. */
const BLOWS: readonly Deed[] = ['string', 'heavy', 'swing', 'dash', 'counter', 'veil', 'aim', 'draw', 'signature', 'duo', 'takedown', 'drag', 'arm', 'spring', 'rage', 'harry'];
const RIDES = { back: 'spring', drag: 'drag', arm: 'arm', maul: 'rage', crawl: 'rage', harry: 'harry' } as const;
/** Seconds before the same note comes back, before any other does, and how often one is shown in all. */
const AGAIN = 85, APART = 20, TIMES = 4;

/**
 * Teaches by doing: knows which moves the player has made, in a fight or at a pilgrim stone, brings back the notes about those they have not,
 * and runs the lessons of the stones.
 */
export class Training {
  lesson: Lesson | null = null; echo: Echo | null = null; /** Goes up whenever there is something new to show. */ rev = 0;
  readonly moves: MoveDef[]; private readonly sim: Sim; private readonly left = new Map<string, number>(); private pressed = -9; private senseT = 0; private readonly last = new Map<Deed, number>(); private ridden: (Ride | null)[] = [null, null]; private readonly told = new Map<string, number>(); private noteT = -1e9;
  constructor(sim: Sim) { this.sim = sim; this.moves = movesOf(sim.hero.def.id); }
  reset(): void { this.lesson = this.echo = null; this.ridden = [null, null]; this.pressed = -9; this.rev++; }

  // ---- what has been learned
  knows(d: Deed): boolean { return this.sim.flags.has('knows_' + d); }
  get known(): number { return this.moves.filter((m) => this.knows(m.id)).length; }
  stoneDone(id: string): boolean { return this.sim.flags.has(id); }
  /** The stone that teaches a move. */
  teacher(d: Deed): StoneDef | null { const h = this.sim.hero.def.id; return STONES.find((s) => s.steps[h].some((k) => k.deed === d && !k.mix)) ?? null; }
  /** The player has done it; `foe`: to this one. */
  deed(d: Deed, foe: Foe | null = null): void {
    const s = this.sim; if (!this.moves.some((m) => m.id === d)) return;
    if (!this.knows(d)) { s.flags.add('knows_' + d); this.rev++; for (const [id, of] of Object.entries(NOTES)) if (of.includes(d) && of.every((x) => this.knows(x) || !this.moves.some((m) => m.id === x))) s.hintDone(id); }
    const t = this.last.get(d) ?? -9; if (s.time - t < 0.3) return; this.last.set(d, s.time); // two blades in one strike are still one strike
    const L = this.lesson; if (!L || L.rest > 0 || (foe && foe !== this.echo)) return; const k = L.steps[L.i];
    if (k.mix) { if (!foe || !BLOWS.includes(d) || L.mix.has(d)) return; L.mix.add(d); L.n = L.mix.size; } else if (k.deed === d) L.n++; else return;
    this.rev++; if (L.n >= k.n) { L.rest = 1.1; L.over = L.i === L.steps.length - 1; s.sfx('lesson_step', undefined, 0.8); if (this.echo) s.fx('echo', this.echo.chest(), 0.5, this.echo.kind); }
  }
  /** One of the player's blows has landed. `was`: whether it was stunned already; `blind`: it never saw it coming; `minds`: it had eyes for the companion; `through`: it was covering itself, and that did not help. */
  struck(src: Actor, t: Foe, k: AttackDef, a: Action | null, was: boolean, blind: boolean, minds: boolean, through: boolean): void {
    const s = this.sim; if (src !== s.actor) return;
    if (src instanceof Companion) { if (blind) this.deed('takedown', t); return; } if (!(src instanceof Hero)) return; const d = src.def;
    if (k === d.riposte) this.deed(d.guard.kind === 'veil' ? 'veil' : 'counter', t); else if (k === d.dash) this.deed('dash', t); else if (k === d.heavy) this.deed('heavy', t); else if (k === d.swing) this.deed('swing', t); else if (k === d.signature) this.deed('signature', t); else if (k === d.lights[2] || k === d.others[2]) this.deed('string', t); else if (k === d.roll.ram) this.deed('evade', t);
    if (k === d.shot) { this.deed('aim', t); if (a?.drawn === 1) this.deed('draw', t); } if (a?.head) this.deed('head', t);
    if (through && (k.armorBreak ?? 0) >= 0.25) this.deed('break', t); if (!was && t.dazed) this.deed('stun', t); const r = s.comp.prowl?.ride;
    if (t.caught || t.harried || (r?.on && r.foe === t)) this.deed('joint', t); if (minds && Math.abs(angDiff(yawTo(t.p, src.p), t.yaw)) > 1.6) this.deed('turned', t);
  }
  /** A blow went through where somebody had just been. */ dodged(t: Actor, src: Actor | null): void { if (t === this.sim.actor && t === this.sim.hero && src?.foe && t.action?.name === 'dodge') this.deed('evade', src as Foe); }
  /** ... or was stopped on a guard. */ stopped(t: Actor, src: Actor | null): void { if (t === this.sim.actor && src?.foe) this.deed('guard', src as Foe); }
  /** An echo's blow has got through to somebody: nothing but a cold breath. */
  touched(t: Actor): void { const s = this.sim, L = this.lesson; s.fx('echo', t.chest(), 0.7, 'touch'); s.sfx('echo_touch', t.p, 0.8); if (t !== s.actor) return; s.emit({ t: 'rumble', strong: 0.2, weak: 0.4, time: 0.12 }); if (L && L.steps[L.i].mix && L.rest <= 0 && L.n) { L.mix.clear(); L.n = 0; this.rev++; } }
  /** The echo has seen them coming. */ noticed(): void { this.rev++; }
  /** The button for the call was pressed. */ press(): void { this.pressed = this.sim.time; }
  /** The companion has called, and so many have turned round. */
  called(n: number, echo: boolean): void { if (n && this.sim.time - this.pressed < 1.6) this.deed('call', echo ? this.echo : null); }

  // ---- the stones
  /** Near enough to touch, for either of them. */
  within(a: Actor): { stone: StoneDef; d: number } | null { let best: { stone: StoneDef; d: number } | null = null; for (const q of STONES) { if (q.need && !this.sim.has(q.need)) continue; const d = Math.hypot(q.p[0] - a.p.x, q.p[2] - a.p.z); if (d < 1.9 && Math.abs(q.p[1] - a.p.y) < 1.6 && (!best || d < best.d)) best = { stone: q, d }; } return best; }
  use(stone: StoneDef): void {
    const s = this.sim; if (this.lesson) { const same = this.lesson.stone === stone; this.end(); if (same) return; }
    const steps = stone.steps[s.hero.def.id], i = this.left.get(stone.id) ?? 0; this.lesson = { stone, steps, i: i < steps.length ? i : 0, n: 0, mix: new Set(), rest: 0, over: false, away: 0 }; this.rev++; s.hintDone('stone'); s.sfx('stone_wake', fromA(stone.p), 1); s.fx('echo', { x: stone.p[0], y: stone.p[1] + 1, z: stone.p[2] }, 1.4, 'stone'); this.summon();
  }
  /** Where the echo of a step stands. */
  place(stone: StoneDef, k: Step): Vec3 { const a = stone.yaw * Math.PI / 180, p = k.mode === 'far' && stone.far ? fromA(stone.far) : { x: stone.p[0] + Math.sin(a) * stone.out, y: stone.p[1], z: stone.p[2] + Math.cos(a) * stone.out }, g = this.sim.phys.ground(p.x, p.y, p.z, 1, 2); if (Number.isFinite(g)) p.y = g; return p; }
  private who(k: Step): 'hero' | 'comp' { return this.moves.find((m) => m.id === k.deed)?.who ?? 'hero'; }
  private summon(): void {
    const s = this.sim, L = this.lesson!, k = L.steps[L.i], at = this.place(L.stone, k), e = this.echo; if (e && e.kind === k.as && !e.gone && distXZ(e.home, at) < 0.5) { e.bear(k.mode, this.who(k)); return; }
    e?.leave(s); const n = new Echo(k.as, at, 0, k.mode, this.who(k), s.phys); this.echo = n; s.foes.push(n);
  }
  /** Whether a partner keeps out of it: the echo is for the player to practise on, except where two are needed. */
  off(f: Foe): boolean { return f.echo && !(this.lesson && f === this.echo && this.lesson.steps[this.lesson.i].joint); }
  /** The one who should be played for this step, when it is the other one. */
  get swap(): 'hero' | 'comp' | null { const L = this.lesson; if (!L || L.steps[L.i].mix) return null; const w = this.who(L.steps[L.i]); return (w === 'hero') === (this.sim.control === 'human') ? null : w; }
  get view(): { title: string; text: string; steps: StepView[] } | null {
    const L = this.lesson; if (!L) return null;
    return { title: L.stone.title, text: L.stone.text, steps: L.steps.map((k, i) => ({ move: this.moves.find((m) => m.id === k.deed)!, text: k.text ?? '', n: i < L.i ? k.n : i === L.i ? Math.min(L.n, k.n) : 0, of: k.n, state: i < L.i || (i === L.i && L.rest > 0) ? 'done' : i === L.i ? 'now' : 'next' })) };
  }
  /** Lets go of the echo. The stone remembers how far they have got. */
  end(): void { const L = this.lesson, s = this.sim; if (!L) return; if (!L.over) this.left.set(L.stone.id, L.i + (L.rest > 0 ? 1 : 0)); else this.left.delete(L.stone.id); this.lesson = null; this.rev++; this.echo?.leave(s); this.echo = null; }
  private finish(): void {
    const s = this.sim, L = this.lesson!, q = L.stone, first = !this.stoneDone(q.id); this.end(); s.flags.add(q.id); s.sfx('lesson_done', undefined, 1); s.fx('echo', { x: q.p[0], y: q.p[1] + 1, z: q.p[2] }, 2, 'stone');
    s.hero.hp = s.hero.maxHp; if (s.comp.alive) s.comp.hp = s.comp.maxHp; s.hero.focus = 3; s.hero.stamina = s.hero.maxStamina; s.fx('heal', s.hero.chest(), 1); s.fx('heal', s.comp.chest(), 1); const n = STONES.filter((x) => this.stoneDone(x.id)).length;
    s.emit({ t: 'toast', text: q.title, icon: 'moves', sub: first ? `The stone's light goes into both of you. ${n} of ${STONES.length} stones` : 'The stone\'s light goes into both of you' });
    if (first) { s.addXp(12); if (n === STONES.length) s.after(1.6, () => { s.give('relic_cord', 1); s.story.bark('stones_all'); }); s.requestSave(true); }
  }

  // ---- the tick
  update(dt: number): void {
    const s = this.sim, a = s.actor, c = s.comp; this.look(dt); for (let i = s.foes.length - 1; i >= 0; i--) { const f = s.foes[i]; if (f.echo && (f as Echo).gone) { f.dispose(); s.foes.splice(i, 1); if (f.uid === s.lockId) s.lockId = this.echo?.uid ?? 0; } }
    const L = this.lesson; if (!L) return; const k = L.steps[L.i], at = fromA(L.stone.p);
    if (s.foes.some((f) => !f.echo && f.engaged && dist(f.p, a.p) < 24)) { this.end(); s.emit({ t: 'toast', text: 'The echo is gone', sub: 'Something real is coming. The stone remembers how far you got' }); return; }
    if (!s.hero.alive || !c.alive) { this.end(); return; } const near = distXZ(a.p, at) < 17 && Math.abs(a.p.y - at.y) < 4.5; L.away = near ? 0 : L.away + dt; if (L.away > 1.5) { this.end(); return; }
    if (L.rest > 0) { if (s.inputLocked || (L.rest -= dt) > 0) return; if (L.over) { this.finish(); return; } L.i++; L.n = 0; L.mix.clear(); this.rev++; this.summon(); return; }
    // nobody waits for their breath here, and nobody stands about
    for (const p of [s.hero.prowl, c.prowl]) if (p && p.cd > 1.2) p.cd = 1.2; c.distractCd = Math.min(c.distractCd, 1.5); if (k.deed === 'signature' || k.mix) s.hero.focus = Math.max(1, s.hero.focus);
    if ((k.joint || this.who(k) === 'comp' || k.deed === 'call') && dist(s.partner.p, a.p) > 15) s.bringPartner(true); if (k.joint && s.order === 'stay') s.order = 'follow';
  }
  /** Things that are done rather than struck. */
  private look(dt: number): void {
    const s = this.sim, c = s.comp, mine = s.control === 'companion', rides = [s.hero.prowl?.ride ?? null, c.prowl?.ride ?? null];
    for (const i of [0, 1] as const) { const r = rides[i]; if (r?.on && r !== this.ridden[i]) { this.ridden[i] = r; if (i === 0 && !mine) this.deed('duo', r.foe); if (i === 1 && mine) this.deed(RIDES[r.kind], r.foe); } else if (!r) this.ridden[i] = null; }
    if (!mine) { this.senseT = 0; return; } this.senseT = c.sensing ? this.senseT + dt : 0; if (this.senseT > 0.5) this.deed('sense'); if (c.flying) this.deed('fly'); if (c.mode === 'climb' && c.climb && !rides[1]) this.deed('climb');
  }

  // ---- notes that come back
  /** Whether a note may be shown: new ones always, others again and again until what they speak of has been done. */
  may(id: string): boolean {
    const s = this.sim, of = NOTES[id], first = !s.hints.has(id); if (!of) { if (!first) return false; } else {
      if (this.lesson) return false; if (of.every((d) => this.knows(d) || !this.moves.some((m) => m.id === d))) { s.hints.add(id); return false; }
      if (!first) { let n = 2; while (n <= TIMES && s.hints.has(`${id}#${n}`)) n++; if (n > TIMES || s.time - (this.told.get(id) ?? -1e9) < AGAIN || s.time - this.noteT < APART) return false; s.hints.add(`${id}#${n}`); s.temp.delete('did_' + id); } }
    s.hints.add(id); this.told.set(id, s.time); this.noteT = s.time; return true;
  }
  /** In a fight, a few times a second: the plainest thing that would help now and has not been done yet. */
  coach(): void {
    const s = this.sim, h = s.hero; if (s.control !== 'human' || this.lesson || s.stats.kills < 1 || s.time - this.noteT < APART || s.temp.has('boss_on')) return; const on = s.foes.filter((f) => f.alive && f.engaged && !f.echo), d = (f: Foe): number => distXZ(f.p, h.p) - f.radius, near = on.filter((f) => d(f) < 3.2 && Math.abs(f.p.y - h.p.y) < 1.5).length, far = on.length ? Math.min(...on.map(d)) : 99, blow = on.some((f) => f.target === h && f.action?.atk && !f.action.fired && d(f) < 6);
    const tell = (id: string, when: boolean): boolean => when && NOTES[id].some((x) => !this.knows(x) && this.moves.some((m) => m.id === x)) && s.hint(id);
    if (tell('n_evade', blow) || tell('n_guard', blow && this.knows('evade')) || tell('n_string', near > 0) || tell('n_veil', far > 3 && far < 9) || tell('n_swing', near > 1) || tell('n_turned', on.some((f) => f.target === s.comp && d(f) < 5)) || tell('n_dash', far > 4 && far < 9) || tell('n_draw', far > 5 && this.knows('aim'))) return; tell('n_head', far > 5 && this.knows('draw'));
  }
}
