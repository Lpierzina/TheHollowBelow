import type { SpoilId } from '../data/spoils.ts';
import { cineTime } from '../data/cinematics.ts';
import { BARKS, DIALOGUE, DOCS, DUG, GOALS, HINTS, QUEST, STUCK, WATER_STAGES, type Line, type QuestStep } from '../data/quest.ts';
import { RECIPES, VAULT } from '../data/items.ts';
import { STONES } from '../data/lessons.ts';
import { ARENA, DIGS, INTERACTS, LIFT, PICKUPS, ROUTES, TRIGGERS, WAYLIGHTS, type DigDef, type InteractDef, type Pickup, type RouteId } from '../world/entities.ts';
import type { Actor } from './actor.ts';
import { dist, distXZ, fromA, inBox, type Vec3 } from './math.ts';
import type { Sim } from './sim.ts';
import { jobAt, type Errand, type Place } from './work.ts';

export interface Prompt { id: string; kind: 'interact' | 'dig' | 'rest' | 'revive' | 'info' | 'stone' | 'spoil'; label: string; p: Vec3; def?: InteractDef }
export interface Objective { id: string; title: string; text: string; hint: string; at: Vec3; who: 'human' | 'companion' | 'any' }
export interface NpcView { id: string; kind: string; p: Vec3; yaw: number; anim: 'idle' | 'talk' | 'sit' | 'hurt' | 'work'; speaks?: boolean }
/** Behind the anvil, with the hearth at her back; and against the rock where the injured miner is found. */
const SMITH: Vec3 = { x: 21.565, y: 0.03, z: 48.2 }, JOSS: Vec3 = { x: 70.2, y: -10, z: -65.5 };
const D = Math.PI / 180;
/** How far a point is from the stretch between two others. */
function toSegment(p: Vec3, a: Vec3, b: Vec3): number { const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.y - a.y) * y + (p.z - a.z) * z) / (x * x + y * y + z * z || 1))); return Math.hypot(p.x - a.x - x * t, p.y - a.y - y * t, p.z - a.z - z * t); }

/** Quest logic: interactions, triggers, dialogue and objectives. All progress is stored as named flags. */
export class Story {
  private readonly sim: Sim; private stepId = ''; private readonly inside = new Set<string>(); private hintQ: { id: string; t: number }[] = [];
  constructor(sim: Sim) { this.sim = sim; }
  fill(t: string): string { const s = this.sim; return t.replaceAll('{h}', s.hero.def.name.split(' ')[0]).replaceAll('{c}', s.comp.def.name); }
  /** The first step still ahead. One that was walked past no longer counts, so it can never hide the way on. */
  get step(): QuestStep { const f = this.sim.flags; return QUEST.find((q) => !q.passed?.some((x) => f.has(x)) && !this.did(q)) ?? QUEST[QUEST.length - 1]; }
  did(q: QuestStep): boolean { return q.done.every((f) => this.sim.flags.has(f)); }
  get finished(): boolean { return this.sim.flags.has('quest_complete'); }
  /** The partner's own way that the current step hangs on. None any more once what is at the end of it has been used. */
  private get way(): RouteId | null { const s = this.sim, q = this.step, r = q.id === 'water' ? WATER_STAGES.find((x) => !s.flags.has(x.until))?.route : q.route, i = r && GOALS[r] ? INTERACTS.find((x) => x.id === GOALS[r]!.id) : null; return r && (!i || this.avail(i)) ? r : null; }
  private readonly end = { key: '', t: -1, through: false, pts: [] as Vec3[] };
  /** What the partner is on its way to, and whether it is through already: on the same side, with open floor all the way there. */
  goal(): { route: RouteId; name: string; id: string; p: Vec3; through: boolean; pts: Vec3[] } | null {
    const s = this.sim, w = this.way, g = w && GOALS[w]; if (!w || !g) return null; const i = INTERACTS.find((x) => x.id === g.id)!, p = fromA(i.p), e = this.end, c = s.comp;
    if (e.key !== w || Math.abs(s.time - e.t) > 0.25) {
      e.key = w; e.t = s.time; const r = ROUTES[w][c.def.id].map(fromA), y = c.def.flies && c.mode === 'fly' ? s.phys.ground(c.p.x, c.p.y, c.p.z, 0.1, 8) : c.p.y, from = { x: c.p.x, y: Number.isFinite(y) ? y : c.p.y, z: c.p.z };
      const n = s.nav.path('small', from, p), pts = [...n.pts, p]; let on = 0, bd = 1e9; r.forEach((q, k) => { const d = dist(q, c.p); if (d < bd) { bd = d; on = k; } });
      const inside = bd < 3 && on > 0 && on < r.length - 1, back = r.slice(1, -1).some((q) => pts.some((a, k) => k > 0 && toSegment(q, pts[k - 1], a) < 1.4)); e.through = dist(from, p) < i.r + 0.6 || (n.complete && !n.blocked && !inside && !back); e.pts = pts;
    }
    return { route: w, name: g.name, id: g.id, p, through: e.through, pts: e.pts };
  }
  /** Not down at the Waterworks yet, or off again: decided at its doors, with room between coming and going, so that nobody in the grotto next to it is told two things in turn. */
  private off = true;
  private get away(): boolean { const { x, y } = this.sim.hero.p; if (x > 20 || y > -14) this.off = true; else if (x < 9) this.off = false; return this.off; }
  objective(): Objective {
    const s = this.sim, q = this.step, c = s.comp.def.id, g = this.finished ? null : this.goal();
    if (g?.through) { const G = GOALS[g.route]!, me = s.control === 'companion'; return { id: q.id === 'water' ? g.id : q.id, title: q.title, text: this.fill(me ? G.text : `Go as {c}, who has reached ${G.from}`), hint: me ? this.fill(G.hint) : '', at: g.p, who: 'companion' }; }
    if (this.finished) return { id: 'done', title: 'Echoes Beneath Stonehaven', text: 'The chapter is complete. Stonehaven and the mines remain open.', hint: '', at: fromA(q.at), who: 'any' };
    if (q.id === 'water') { const w = WATER_STAGES.find((x) => !s.flags.has(x.until)) ?? WATER_STAGES[3]; const far = this.away; return { id: w.until, title: q.title, text: this.fill(far ? 'Go down through the grotto to the Ancient Waterworks' : w.text), hint: far ? '' : this.fill(w.hint?.[c] ?? ''), at: far ? { x: 8, y: -23, z: -101 } : this.lead(w.route) ?? g?.p ?? fromA(w.at), who: far ? 'any' : w.who }; }
    if (q.id === 'upper') { const at = !s.flags.has('clue_claws') ? q.at : [-27.4, -6, -34.6] as const; const n = +s.flags.has('clue_claws') + +s.flags.has('clue_note'); return { id: q.id, title: q.title, text: `${q.text} (${n}/2)`, hint: s.flags.has('clue_claws') ? 'The foreman kept a ledger in the west store' : 'Something scored the timbers at the back of the hall', at: fromA(at), who: 'any' }; }
    if (q.id === 'warden' && !s.temp.has('boss_on')) return { id: q.id, title: q.title, text: s.hero.p.z < -160 ? 'Enter the Warden\'s hall' : 'Go north through the open gate', hint: '', at: { x: -52, y: -32, z: -184 }, who: 'any' };
    if (q.id === 'warden') {
      const w = s.warden, k = this.conduit(), human = s.control === 'human', open = !!w && w.phase_ >= 2 && w.exposed > 0;
      if (k) return { id: q.id, title: q.title, text: this.fill(human ? 'The core is sealed. Go as {c} and trigger the conduit' : 'The core is sealed. Trigger the conduit'), hint: (k.dug && DUG[c]) || this.fill(q.hint?.[c] ?? ''), at: k.at, who: 'companion' };
      return { id: q.id, title: q.title, text: open ? 'The core is open. Strike now.' : q.text, hint: open && !human ? this.fill('Go on as {h}: a heavy arm does the most harm') : '', at: w ? w.p : fromA(q.at), who: 'any' };
    }
    if (q.id === 'secure') return { id: q.id, title: q.title, text: q.text, hint: '', at: fromA(q.at), who: 'any' };
    if (q.route && !g) return { id: q.id, title: q.title, text: q.id === 'chasm' ? 'Cross the bridge together' : this.fill(q.text), hint: '', at: fromA(q.at), who: 'any' };
    return { id: q.id, title: q.title, text: this.fill(q.text), hint: this.fill(q.hint?.[c] ?? ''), at: (q.id !== 'camp' && this.lead(q.route)) || g?.p || fromA(q.at), who: q.route ? 'companion' : 'any' };
  }
  /** The next point on the partner's own way: first the opening, then on through the passage bend by bend, so that the marker never points into solid rock. Null once the goal itself is ahead. */
  private lead(route?: RouteId): Vec3 | null {
    if (!route) return null; const c = this.sim.comp, r = ROUTES[route][c.def.id].map(fromA), last = r.length - 1; let bi = 0, bd = 1e9; r.forEach((p, i) => { const d = dist(p, c.p); if (d < bd) { bd = d; bi = i; } }); if (bi === last) return null;
    const on = bd < 1.4 || dist(c.p, r[bi + 1]) < dist(r[bi], r[bi + 1]), k = bi > 1 && bd > 6 ? 1 : Math.max(1, on ? bi + 1 : bi); return k === last ? null : { x: r[k].x, y: r[k].y - 1.2, z: r[k].z };
  }
  /** While the Warden's core is sealed: the partner's conduit, and the next point worth walking to, which is the conduit itself unless a passage leads there. Null at any other time. */
  conduit(): { p: Vec3; at: Vec3; ready: boolean; dug: boolean; rest: Vec3[] | null } | null {
    const s = this.sim, w = s.warden; if (!w || !w.engaged || !w.sealed || !s.temp.has('boss_on')) return null;
    const c = s.comp, id = c.def.id, i = INTERACTS.find((x) => x.script === 'conduit' && x.only?.includes(id)); if (!i) return null;
    const p = fromA(i.p), r = ROUTES.arena[id].map(fromA); let on = -1; for (let k = 0; k + 1 < r.length; k++) if (toSegment(c.p, r[k], r[k + 1]) < 1.6) on = k;
    const rest = on < 0 ? null : [...r.slice(on + 1), p]; return { p, at: id !== 'fen' ? p : rest ? rest[0] : r[0], ready: w.conduitCd <= 0, dug: DIGS.some((g) => g.region === 'warden' && g.who === id && s.has(g.id)), rest };
  }
  /** Points the scent trail follows from the companion to the current goal. */
  trail(): Vec3[] {
    const k = this.conduit(); if (k) { const c = this.sim.comp, r = ROUTES.arena[c.def.id].map(fromA); return k.rest ? [{ ...c.p }, ...k.rest] : c.def.flies ? [{ ...c.p }, k.p] : [...this.sim.nav.path('small', c.p, r[0]).pts, ...r.slice(1), k.p]; }
    const s = this.sim, c = s.comp, o = this.objective(), route = this.way, g = this.goal(); if (g?.through) return [{ ...c.p }, ...g.pts.slice(1)];
    if (route) { const r = ROUTES[route][c.def.id].map(fromA); let bi = 0, bd = 1e9; r.forEach((p, i) => { const d = dist(p, c.p); if (d < bd) { bd = d; bi = i; } }); const lead = bd > 4 && bi === 0 ? s.nav.path('small', c.p, r[0]).pts : [{ ...c.p }]; const last = r[r.length - 1], end = g ? s.nav.path('small', { ...last, y: Number.isFinite(s.phys.ground(last.x, last.y, last.z, 0.4, 6)) ? s.phys.ground(last.x, last.y, last.z, 0.4, 6) : last.y }, g.p) : null; // right up to what has to be used, not just out of the passage
      return [...lead, ...r.slice(Math.min(bi + (bd < 1.5 ? 1 : 0), r.length - 1)), ...(end?.complete ? end.pts.slice(1, -1) : []), ...(g ? [g.p] : [])]; }
    return s.nav.path('small', c.p, o.at).pts;
  }

  // ---- interaction prompts -----------------------------------------------------------------------------------
  private avail(i: InteractDef): boolean { const s = this.sim; return (i.need ?? []).every((f) => s.has(f)) && !(i.not ?? []).some((f) => s.has(f)); }
  prompt(a: Actor): Prompt | null {
    const s = this.sim, human = a === s.hero, other = human ? s.comp : s.hero; if (!a.alive || a.mode === 'climb' || a.action?.atk || s.combatT > 5.5 && !s.temp.has('boss_on')) return null;
    let best: Prompt | null = null, bd = 1e9; const put = (p: Prompt, d: number) => { if (d < bd) { bd = d; best = p; } };
    if (other.mode === 'downed' && dist(a.p, other.p) < 2.2) put({ id: 'revive', kind: 'revive', label: human ? `Help ${s.comp.def.name} up` : `Rouse ${s.hero.def.name.split(' ')[0]}`, p: other.chest() }, 0);
    for (const i of INTERACTS) {
      const dy = Math.abs(i.p[1] - a.p.y); if (dy > (a.mode === 'fly' ? 2.6 : 1.7)) continue; const d = Math.hypot(i.p[0] - a.p.x, i.p[2] - a.p.z); if (d > i.r || !this.avail(i)) continue;
      if (i.only && !i.only.includes(s.comp.def.id)) continue; const p = { x: i.p[0], y: i.p[1] + 1.1, z: i.p[2] };
      if (i.id.startsWith('lift') && s.liftMoving) continue; if (i.id === 'lift_ride' && !s.liftAt('bottom')) continue; if (i.id === 'lift_call_bottom' && s.liftAt('bottom')) continue; if (i.id === 'lift_call_top' && s.liftAt('top')) continue;
      if (i.script === 'conduit') { const w = s.warden; if (!w || w.asleep || !w.alive) continue; if (w.phase_ < 2) { put({ id: i.id, kind: 'info', label: 'The conduit is cold. The core is not yet sealed', p }, d); continue; } if (w.exposed > 0 || w.conduitCd > 0) { put({ id: i.id, kind: 'info', label: w.exposed > 0 ? 'The core is open. Strike now!' : 'The conduit is gathering charge', p }, d); continue; } }
      if (i.who !== 'any' && (i.who === 'human') !== human) { if (i.wrong) put({ id: i.id, kind: 'info', label: this.fill(i.wrong), p }, d + 2); continue; }
      put({ id: i.id, kind: 'interact', label: this.fill(i.label), p, def: i }, d);
    }
    if (s.liftAt('top') && !s.liftMoving && s.has('lift_on') && s.onLift(a)) put({ id: 'lift_down', kind: 'interact', label: 'Ride the lift', p: { x: LIFT.x, y: LIFT.top + 1.1, z: LIFT.z } }, 0.5);
    if (!human) for (const g of DIGS) { if (g.who !== s.comp.def.id || s.has(g.id) || Math.abs(g.p[1] - a.p.y) > 1.6) continue; const d = Math.hypot(g.p[0] - a.p.x, g.p[2] - a.p.z); if (d < 1.9) put({ id: g.id, kind: 'dig', label: g.label, p: { x: g.p[0], y: g.p[1] + 0.7, z: g.p[2] } }, d); }
    if (human) for (const g of DIGS) { if (g.who !== s.comp.def.id || s.has(g.id)) continue; const d = Math.hypot(g.p[0] - a.p.x, g.p[2] - a.p.z); if (d < 3.4 && Math.abs(g.p[1] - a.p.y) < 1.6) put({ id: g.id, kind: 'info', label: `${s.comp.def.name} could get through here`, p: { x: g.p[0], y: g.p[1] + 0.9, z: g.p[2] } }, d + 3); }
    for (const w of WAYLIGHTS) { if (w.need && !s.has(w.need)) continue; const d = Math.hypot(w.p[0] - a.p.x, w.p[2] - a.p.z); if (d < 2 && Math.abs(w.p[1] - a.p.y) < 1.6) put({ id: w.id, kind: 'rest', label: 'Rest at the waylight', p: { x: w.p[0], y: w.p[1] + 1.4, z: w.p[2] } }, d + 0.4); }
    const st = s.training.within(a); if (st) { const q = st.stone.p; put({ id: st.stone.id, kind: 'stone', label: s.training.lesson?.stone === st.stone ? 'Let the echo go' : s.training.stoneDone(st.stone.id) ? 'Practise once more at the pilgrim stone' : 'Touch the pilgrim stone', p: { x: q[0], y: q[1] + 1.5, z: q[2] } }, st.d + 0.2); }
    const sp = s.spoils.near(a); if (sp) { const p = { x: sp.l.p.x, y: sp.l.p.y + 1.25, z: sp.l.p.z }; if (human) put({ id: 'spoil_' + sp.l.id, kind: 'spoil', label: `Pick up ${s.spoils.title(sp.l.id).replace(/^(The|Twin) /, (w) => w.toLowerCase())}`, p }, sp.d * 0.6); else put({ id: 'spoil_' + sp.l.id, kind: 'info', label: this.fill('{h} could make use of this'), p }, sp.d + 3); }
    return best;
  }
  use(a: Actor, q: Prompt): void {
    const s = this.sim, human = a === s.hero; if (q.kind === 'info') { s.sfx('denied', a.p, 0.4); return; }
    const turn = (): void => { a.yaw = Math.atan2(q.p.x - a.p.x, q.p.z - a.p.z); a.vel.x = a.vel.z = 0; }; if (q.kind !== 'dig' && !q.def?.time) turn();
    if (q.kind === 'revive') { a.begin(human ? 'kneel_aid' : 'nuzzle', 1.6, { loop: human, done: () => s.revive(a === s.hero ? s.comp : s.hero, 0.5) }); return; }
    if (q.kind === 'rest') { s.rest(q.id); return; }
    if (q.kind === 'spoil') { const id = q.id.slice(6) as SpoilId; a.begin('interact', 0.55, { done: () => s.spoils.pick(id) }); return; }
    if (q.kind === 'stone') { const stone = STONES.find((x) => x.id === q.id)!; a.begin('interact', 0.7, { done: () => { const first = !s.hints.has('stone_touched'); s.training.use(stone); if (first) { s.hints.add('stone_touched'); this.bark('stone'); } } }); return; }
    if (q.kind === 'dig') { this.atPlug(a, DIGS.find((d) => d.id === q.id)!, () => {
      const g = DIGS.find((d) => d.id === q.id)!, time = g.prop === 'mineral_wall' ? 2 : 2.4; s.sfx('dig', a.p, 0.45); s.digging = { id: g.id, t: 0, dur: time };
      a.begin(g.prop === 'mineral_wall' ? 'scrabble' : 'dig', time, { loop: true, done: () => { s.digging = null; this.set(g.id); s.sfx(g.prop === 'mineral_wall' ? 'crystal_break' : 'dig_done', q.p, 1); s.fx(g.prop === 'mineral_wall' ? 'crystal' : 'dig_burst', q.p, 1.6); s.hintDone('dig'); s.training.deed('dig'); s.addXp(4); if (g.id === 'dug_arena_b') s.sfx('conduit_hum', q.p, 0.8); } });
    }); return; }
    if (q.id === 'lift_down') { s.rideLift('bottom'); return; }
    const i = q.def!; const go = () => { for (const f of i.set ?? []) this.set(f); if (i.script) this.run(i.script, i); };
    if (!i.time) { go(); return; }
    const jam = this.jammed(i.id), time = jam ? 1.5 : i.time, w = jobAt(i, a.kind, a.p, s.phys, jam) ?? jobAt(i, a.kind, a.p, s.phys, jam, true), job = w?.job;
    const start = (there: boolean): void => {
      if (!this.avail(i)) return; if (!there && i.prop && (Math.hypot(i.p[0] - a.p.x, i.p[2] - a.p.z) > 1.35 || Math.abs(i.p[1] - a.p.y) > 0.9)) { s.sfx('denied', a.p, 0.4); return; } // nobody pulls a lever that is out of reach
      const up = a.kind === 'bristle' && i.anim === 'interact' && i.prop !== 'pressure_drum', loop = up || i.anim === 'crank' || i.anim === 'kneel_aid', act = a.begin(up ? 'scrabble' : i.anim ?? 'interact', time, { loop, job: there && job ? job : undefined, done: () => { if (m) { m.t = 1; m.done = true; } go(); } });
      const m = i.motion ? { t: 0, dur: time, done: false, jam, spring: i.spring || jam, by: () => a.action === act } : null; if (m) s.mech.set(i.mech ?? i.id, m); s.sfx(jam ? 'stuck' : i.sfx ?? (i.motion === 'spin' ? 'winch' : i.motion === 'pull' ? 'lever' : 'rustle'), a.p, 0.8);
    };
    if (!job) { turn(); start(false); return; } const o = this.spot; job.path(0, o); this.sendTo(a, { ...o, t: 0, far: 0, via: w!.via, go: start });
  }
  private readonly spot: Place = { x: 0, y: 0, z: 0, yaw: 0 };
  /** Off to a spot close by, or straight there on the wing. */
  private sendTo(a: Actor, e: Errand): void {
    const fly = a.kind === 'rune'; if (fly && Number.isNaN(e.y)) e.y = this.sim.phys.ground(e.x, a.p.y, e.z, 0.4, 4); const air = !Number.isNaN(e.y); let l = 0, p: Vec3 = a.p; for (const q of e.via ?? []) { l += Math.hypot(q.x - p.x, q.z - p.z); p = q; }
    e.far = l + Math.hypot(e.x - p.x, e.z - p.z, air ? e.y - p.y : 0); a.action = null; a.errand = e;
  }
  /** Pinned or braked: it gives a little and no more. */
  private jammed(id: string): boolean { const s = this.sim; return (id === 'ww_crank' && !s.has('ww_pin')) || (id === 'ww_lever' && (!s.has('ww_flow') || !s.has('ww_brake'))); }
  /** Digging starts with the paws on the earth, not a body's length away from it. */
  private atPlug(a: Actor, g: DigDef, go: () => void): void {
    const c = Math.cos(g.yaw * D), n = Math.sin(g.yaw * D), dx = a.p.x - g.p[0], dz = a.p.z - g.p[2], side = dx * n + dz * c < 0 ? -1 : 1, lat = Math.max(-0.35, Math.min(0.35, dx * c - dz * n)), f = side * (0.5 + a.radius + (a.kind === 'fen' ? 0.32 : 0.1)), x = g.p[0] + lat * c + f * n, z = g.p[2] - lat * n + f * c;
    this.sendTo(a, { x, y: NaN, z, yaw: Math.atan2(g.p[0] - x, g.p[2] - z), t: 0, far: 0, go });
  }
  set(f: string): void { const s = this.sim; if (s.flags.has(f)) return; s.flags.add(f); s.flagsChanged(f); if (f === 'ww_pin' || f === 'ww_brake') { this.bark(f); if (s.control === 'companion') { s.temp.delete('did_back'); s.emit({ t: 'hint', id: 'back' }); } } }
  /** A machine that only the partner can free: says who and where, and which button makes the change. */
  private stuck(k: 'ww_pin' | 'ww_brake'): void { const s = this.sim; s.emit({ t: 'bark', who: this.fill('{h}'), text: this.fill(STUCK[k][s.comp.def.id]) }); if (s.control === 'human') { s.temp.delete('did_become'); s.emit({ t: 'hint', id: 'become' }); s.temp.add('nudged'); } }

  // ---- scripts -----------------------------------------------------------------------------------------------
  say(id: string, then?: () => void): void { const s = this.sim; s.dialogue = { id, lines: (DIALOGUE[id] as Line[]).map((l) => ({ who: this.fill(l.who), text: this.fill(l.text) })), i: 0, t: 0, then }; s.emit({ t: 'sfx', id: 'dialogue', vol: 0.3 }); }
  bark(id: string): void { const b = BARKS[id]; if (b) this.sim.emit({ t: 'bark', who: this.fill(b.who), text: this.fill(b.text) }); }
  /** Whoever finds it has it; `quiet`: and has not shown it to anybody yet. */
  take(k: Pickup, quiet = false): void { this.set(k.id); this.sim.give(k.item, k.n, quiet); }
  play(id: string, then?: () => void): void { const s = this.sim; s.cine = { id, t: 0, dur: cineTime(id), then }; s.emit({ t: 'cinematic', id, time: s.cine.dur }); }
  run(id: string, i?: InteractDef): void {
    const s = this.sim, has = (f: string) => s.flags.has(f);
    if (id.startsWith('read:')) { const d = id.slice(5); if (DOCS[d]) { s.emit({ t: 'doc', id: d }); s.readDocs.add(d); this.set('read_' + d); s.sfx('paper', s.actor.p, 0.6); } if (d.startsWith('tablet') || d === 'machine') s.sfx('runes', s.actor.p, 0.5); return; }
    switch (id) {
      case 'talk_elder':
        if (!has('quest_started') && !has('seal_seen')) this.say('elder_start', () => { this.set('quest_started'); });
        else if (has('seal_seen') && !has('quest_complete')) this.say('elder_end', () => { s.give('mantle', 1); this.set('quest_complete'); s.addXp(120); s.emit({ t: 'achievement', id: 'ACH_CHAPTER_ONE' }); s.emit({ t: 'complete' }); });
        else this.say(has('quest_complete') ? 'elder_after' : has('joss_home') ? 'elder_joss' : 'elder_wait'); break;
      case 'talk_merchant':
        if ((has('quest_started') || has('entered_mines')) && !has('supplies')) this.say('merchant_first', () => { this.set('supplies'); s.give('draught', 2); s.lantern = true; });
        else this.say('merchant', () => s.emit({ t: 'shop', id: 'merchant' })); break;
      case 'talk_smith': this.say(s.items.weapon_t2 ? 'smith_done' : has('met_smith') ? 'smith' : 'smith_first', () => { this.set('met_smith'); if (!s.items.weapon_t2) s.emit({ t: 'shop', id: 'smith' }); }); break;
      case 'talk_joss_home': this.say('joss_home'); break;
      case 'rest': s.rest('wl_village'); break;
      case 'find_miner': this.say('joss_found', () => { this.set('miner_found'); s.addXp(25); }); break;
      case 'aid_miner': this.say('joss_aid', () => { this.set('miner_rescued'); s.addXp(30); this.set('ambush'); s.sfx('stalker_alert', { x: 52, y: -10, z: -50 }, 1); s.emit({ t: 'shake', amt: 0.25 }); s.hint('combat'); s.emit({ t: 'achievement', id: 'ACH_FIRST_RESCUE' }); }); break;
      case 'ww_crank': if (!has('ww_pin')) { this.stuck('ww_pin'); break; } this.set('ww_flow'); this.play('water_flow'); break;
      case 'ww_lever': if (!has('ww_flow')) { s.emit({ t: 'bark', who: this.fill('{h}'), text: 'No water, no wheel. The sluice comes first.' }); break; } if (!has('ww_brake')) { this.stuck('ww_brake'); break; } this.set('ww_power'); s.addXp(40); this.play('gears'); break;
      case 'lift_ride': s.rideLift('top'); break;
      case 'lift_call_top': s.callLift('top'); break;
      case 'lift_call_bottom': s.callLift('bottom'); break;
      case 'take_relic': s.give('heartstone', 1); break;
      case 'install_relic': s.items.heartstone = 0; this.play('origin', () => { this.set('warden_gate'); }); this.say('origin'); s.sfx('machine_start', s.actor.p, 1); s.addXp(40); break;
      case 'conduit': if (i && s.warden) { s.warden.expose(s, 11.5); s.coreOpened(); s.sfx('conduit_fire', fromA(i.p), 1); s.beamFx = { from: fromA(i.p), t: 1.6 }; s.emit({ t: 'rumble', strong: 0.6, weak: 0.8, time: 0.5 }); } break;
      // ---- the guarded vault
      case 'vault_locked': s.sfx('vault_locked', s.actor.p, 0.9); s.emit({ t: 'bark', who: this.fill('{h}'), text: 'Locked. One of those two has a ring of keys on its belt.' }); break;
      case 'vault_key': s.give('vault_key', 1); this.bark(id); s.requestSave(true); break;
      case 'vault_unlock': s.items.vault_key = 0; s.sfx('lever', s.actor.p, 0.8); break;
      case 'vault_chest': s.addXp(60); for (const [k, n] of VAULT) s.give(k, n); s.sfx('secret', s.actor.p, 0.9); this.bark(id); s.requestSave(true); break;
      // ---- volumes
      case 'enter_mines': this.bark(has('supplies') ? id : 'no_supplies'); s.hint('lantern'); break;
      case 'seen_hall': s.hint('switch'); break;
      case 'seen_water': this.bark(has('miner_rescued') ? id : 'left_camp'); break;
      case 'seen_grotto': case 'seen_lift': case 'seen_camp': case 'seen_workshop': case 'seen_upper': case 'seen_collapse': case 'chasm_crossed': case 'seen_vault': this.bark(id); break;
      case 'seen_chasm': this.play('chasm', () => this.bark('seen_chasm')); s.emit({ t: 'achievement', id: 'ACH_THE_DEEP' }); break;
      case 'start_boss': if (!s.temp.has('boss_on')) s.startBoss(); break;
      case 'seal_awakens': this.play('seal', () => s.emit({ t: 'achievement', id: 'ACH_FIRST_SEAL' })); this.say('seal'); s.sfx('seal_open', { x: -52, y: -30, z: -248 }, 1); break;
      case 'returned': s.emit({ t: 'bark', who: this.fill('{h}'), text: 'Daylight. I had started to doubt it.' }); break;
    }
  }
  update(dt: number): void {
    const s = this.sim;
    for (const t of TRIGGERS) {
      if (!(t.need ?? []).every((f) => s.has(f)) || (t.not ?? []).some((f) => s.has(f))) continue;
      const h = inBox(s.hero.p, t.box), c = inBox(s.comp.p, t.box); if (!(t.who === 'human' ? h : t.who === 'companion' ? c : t.who === 'both' ? h && c : h || c)) { this.inside.delete(t.id); continue; }
      if (this.inside.has(t.id) && !t.set) continue; if (s.cine || s.dialogue) continue; this.inside.add(t.id); for (const f of t.set ?? []) this.set(f); if (t.script) this.run(t.script);
    }
    if (s.has('seal_seen') === false && s.has('warden_dead') && distXZ(s.hero.p, { x: -52, y: 0, z: -238 }) < 5 && s.actor === s.hero && distXZ(s.comp.p, s.hero.p) > 9) s.bringPartner(true);
    // pickups are collected by touch, by either partner
    for (const k of PICKUPS) { if (s.flags.has(k.id)) continue; for (const a of s.party) if (a.alive && !(a === s.comp && s.aiComp.raven.wants(k)) && Math.hypot(a.p.x - k.p[0], a.p.z - k.p[2]) < 1.15 + (a === s.actor ? 0 : -0.5) && Math.abs(a.p.y - k.p[1]) < (a.mode === 'fly' ? 2 : 1.5)) { this.take(k); if (k.secret) { s.stats.secrets++; s.sfx('secret', a.p, 0.9); s.addXp(20); } break; } }
    // the survivor walks home once nobody is watching
    if (s.has('return_open') && !s.has('joss_home') && dist(s.actor.p, { x: 62, y: -10, z: -48 }) > 30) this.set('joss_home');
    if (s.has('ambush') && !s.has('camp_secured') && s.ambushCleared()) { this.set('camp_secured'); s.addXp(20); setTimeoutSim(s, 1.4, () => this.say('joss_safe')); }
    const q = this.step; if (q.id !== this.stepId) { const first = this.stepId === ''; this.stepId = q.id; s.emit({ t: 'quest', step: q.id, title: q.title }); if (!first) { s.requestSave(true); s.refreshTrail(); } }
    for (const h of this.hintQ) h.t -= dt;
  }
  /** Height of the ground under everybody who stands somewhere, by place. */
  private readonly feet = new Map<number, number>();
  npcs(): NpcView[] {
    const s = this.sim, busy = s.dialogue?.lines[s.dialogue.i]?.who ?? '';
    const n: NpcView[] = [
      { id: 'elder', kind: 'elder', p: { x: 3.2, y: 0, z: 57.5 }, yaw: 200 * D, anim: busy === 'Elder Maren' ? 'talk' : 'idle' },
      { id: 'merchant', kind: 'merchant', p: { x: 16.2, y: 0, z: 67 }, yaw: 250 * D, anim: busy === 'Tobin' ? 'talk' : 'idle' },
      { id: 'smith', kind: 'smith', p: SMITH, yaw: 288 * D, anim: busy === 'Hesta' ? 'talk' : 'work', speaks: busy === 'Hesta' },
    ];
    if (s.has('joss_home')) n.push({ id: 'miner', kind: 'miner', p: { x: -9.5, y: 0, z: 71 }, yaw: 120 * D, anim: busy === 'Joss' ? 'talk' : 'idle' });
    else n.push({ id: 'miner', kind: 'miner', p: JOSS, yaw: 0, anim: s.has('camp_secured') ? (busy === 'Joss' ? 'talk' : 'idle') : 'hurt', speaks: busy === 'Joss' });
    for (const p of n) { let y = this.feet.get(p.p.x); if (y === undefined) { const g = s.phys.ground(p.p.x, p.p.y + 0.8, p.p.z, 0.1, 3); y = Number.isFinite(g) ? g : p.p.y; this.feet.set(p.p.x, y); } p.p = { x: p.p.x, y, z: p.p.z }; }
    return n;
  }
  reset(): void { this.stepId = this.step.id; this.inside.clear(); this.hintQ = []; }
}
export function setTimeoutSim(s: Sim, t: number, f: () => void): void { s.timers.push({ t, f }); }
export const HINT_TEXT = HINTS;
export const RECIPE_LIST = RECIPES;
export const BOSS_CENTRE = ARENA.c;
