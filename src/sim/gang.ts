import type { Actor } from './actor.ts';
import { Archer } from './archer.ts';
import { dist, distXZ, type Vec3 } from './math.ts';
import { Raider } from './raider.ts';
import type { Sim } from './sim.ts';

/** What one of them has to do: show itself and be followed; wait out of sight; come out all at once; keep its head down. */
export type Part = 'bait' | 'lurk' | 'rush' | 'rest';
export interface Role {
  part: Part; /** Its hiding place, or where it runs when it is followed. */ post: Vec3 | null; /** Where it makes a fool of itself. */ stage: Vec3 | null;
  /** Seconds until it comes out after the whistle, so that they do not all loose at once. */ late: number; /** Goes in with an arrow in its fist instead of shooting. */ knife: boolean; /** The side it comes from. */ side: number; /** How often it has struck in this rush. */ blows: number; /** Is running for the trap. */ led: boolean; ledT: number;
}
interface Scheme { den: Vec3; stage: Vec3; posts: Vec3[] }
/** How long the whole game with the bait goes on, how long it waits to be followed, how long the attack lasts and how long they stay down after it. */
const LURE = 11.5, FOLLOW = 5.5, RUSH = 4.4, REST = 2.8;

/**
 * Goblins are not brave, and together they are clever. One of them comes out into the open, waves, turns its back and slaps it, and runs as soon as
 * anybody comes: round the corner where the others squat and look past the edge. There is a whistle, they are everywhere at once for a few
 * seconds, and then nobody is there any more. Whoever sees through it takes them one by one; losing one makes the rest run.
 */
export class Gang {
  phase: 'loose' | 'lure' | 'spring' | 'scatter' = 'loose'; /** Where they want somebody to stand. */ den: Vec3 | null = null; bait: Archer | null = null; prey: Actor | null = null;
  /** How often the trap has shut. */ sprung = 0; private t = 0; private again = 0.25; private was = 0; private lastShot = -9; private plan: Generator<void, Scheme | null> | null = null; private readonly roles = new Map<Archer, Role>();

  of(f: Archer): Role | null { return this.roles.get(f) ?? null; }
  /** Seconds since the game they are playing now began. */ get age(): number { return this.t; }
  get size(): number { return this.roles.size; }
  /** For how long none of them has seen anybody. */ unseen = 0;
  /** Two at a time while the trap is shut, and never in the same breath. */
  may(sim: Sim, f: Archer): boolean { let n = 0; for (const o of this.roles.keys()) if (o !== f && o.alive && o.action?.atk && o.action.t < o.action.atk.windup + o.action.atk.active) n++; return n < (this.roles.size > 3 ? 3 : 2) && sim.time - this.lastShot > 0.34; }
  struck(sim: Sim): void { this.lastShot = sim.time; }
  reset(): void { this.phase = 'loose'; this.roles.clear(); this.plan = null; this.bait = this.den = this.prey = null; this.again = 0.25; this.t = 0; }

  update(sim: Sim, dt: number): void {
    let n = 0, fell = false; for (const f of sim.foes) if (f instanceof Archer && f.engaged && f.target) { n++; if (!this.roles.has(f)) this.roles.set(f, this.role(this.phase === 'lure' ? 'lurk' : 'rest')); }
    if (!this.roles.size) return;
    for (const f of this.roles.keys()) if (!f.engaged || !f.target || !sim.foes.includes(f)) { this.roles.delete(f); fell ||= !f.alive; if (f === this.bait) this.bait = null; }
    if (n < 2) { const was = this.phase; this.reset(); if (fell && was !== 'loose') for (const f of sim.foes) if (f instanceof Archer && f.engaged) f.bolt(sim); return; }
    this.unseen = 1e9; for (const f of this.roles.keys()) this.unseen = Math.min(this.unseen, f.blind); this.t += dt; this.again -= dt; if (fell && this.phase !== 'loose') { this.scatter(sim); return; }
    switch (this.phase) {
      case 'loose': {
        if (!this.plan) { if (this.again > 0) return; const c = this.crew(), T = this.pick(c); if (!T) return; this.prey = T; this.plan = this.scheme(sim, c, T); }
        const r = this.plan.next(); if (!r.done) return; this.plan = null; if (!r.value || !this.prey) { this.again = 3.5; return; } this.set(sim, r.value); break;
      }
      case 'lure': this.lure(sim, dt); break;
      case 'spring': for (const r of this.roles.values()) r.late -= dt; if (this.t > RUSH || [...this.roles.values()].every((r) => r.part === 'rest')) this.scatter(sim); break;
      case 'scatter': if (this.t > REST) { this.phase = 'loose'; this.again = 0; } break;
    }
  }
  private role(part: Part): Role { return { part, post: null, stage: null, late: 0, knife: false, side: 1, blows: 0, led: false, ledT: 0 }; }
  private crew(): Archer[] { return [...this.roles.keys()]; }
  /** Whoever most of them are after. */
  private pick(c: Archer[]): Actor | null { let b: Actor | null = null, k = 0; for (const f of c) { const n = c.filter((o) => o.target === f.target).length; if (f.target && n > k) { k = n; b = f.target; } } return b; }

  /** Looks for a place that is worth luring somebody to: open in the middle and with something to squat behind all round. A little of it every tick. */
  private *scheme(sim: Sim, c: Archer[], T: Actor): Generator<void, Scheme | null> {
    const m = { x: 0, y: 0, z: 0 }; for (const f of c) { m.x += f.p.x / c.length; m.y += f.p.y / c.length; m.z += f.p.z / c.length; } const a0 = Math.random() * 6.28, lead = c[0]; let best: (Scheme & { s: number }) | null = null; const near = (q: Vec3): boolean => c.some((f) => distXZ(q, f.home) < 17);
    for (let i = 0; i < 14; i++) {
      yield; if (!T.alive) return null; const r = 9.5 * Math.sqrt((i + 0.5) / 14), a = a0 + i * 2.39996, q = sim.nav.nearest('human', { x: m.x + Math.cos(a) * r, y: m.y, z: m.z + Math.sin(a) * r }, 0.9); if (!q || Math.abs(q.y - m.y) > 1.6) continue;
      const d = distXZ(q, T.p); if (d < 6.5 || d > 17 || !near(q)) continue; const posts: Vec3[] = [], b0 = Math.random() * 6.28; let stage: Vec3 | null = lead.exposed(sim, T, q) ? q : null;
      for (let j = 0; j < 14; j++) {
        if (j === 7) yield; const rr = 2.8 + 4 * ((j * 0.618) % 1), b = b0 + (j / 14) * 6.28, p = sim.nav.nearest('human', { x: q.x + Math.cos(b) * rr, y: q.y, z: q.z + Math.sin(b) * rr }, 0.6); if (!p || Math.abs(p.y - q.y) > 1.3 || distXZ(p, T.p) < 5.5) continue;
        if (lead.exposed(sim, T, p)) { if (!stage && distXZ(p, T.p) > 6.5) stage = p; continue; }
        if (posts.every((o) => distXZ(o, p) > 2.1) && sim.phys.sees({ x: p.x, y: p.y + 1, z: p.z }, { x: q.x, y: q.y + 1, z: q.z })) posts.push(p);
      }
      if (!stage || !posts.length) continue; const s = Math.min(posts.length, c.length) * 4 - Math.abs(d - 10.5) * 0.35 - distXZ(q, m) * 0.2; if (!best || s > best.s) best = { den: q, stage, posts, s };
    }
    return best;
  }
  /** Everybody to their places. */
  private set(sim: Sim, s: Scheme): void {
    const c = this.crew(), T = this.prey!; this.phase = 'lure'; this.t = 0; this.den = s.den; let b: Archer | null = null, bs = 1e9; for (const f of c) { const k = distXZ(f.p, s.stage) + (f.uid === this.was ? 7 : 0) + (f.hp < f.maxHp * 0.5 ? 4 : 0); if (k < bs) { bs = k; b = f; } }
    this.bait = b; this.was = b!.uid; const free = [...s.posts].sort((a, q) => distXZ(q, T.p) - distXZ(a, T.p)); const r = this.role('bait'); r.stage = s.stage; r.post = free.shift() ?? null; this.roles.set(b!, r); b!.orders(sim); // the one that runs has the furthest to run, so that whoever comes after it passes all the others
    for (const f of c) if (f !== b) { const q = this.role('lurk'); let k = -1, kd = 1e9; free.forEach((p, i) => { const d = distXZ(p, f.p); if (d < kd) { kd = d; k = i; } }); if (k >= 0) q.post = free.splice(k, 1)[0]; this.roles.set(f, q); f.orders(sim); }
  }
  private lure(sim: Sim, dt: number): void {
    const T = this.prey!, b = this.bait, r = b && this.roles.get(b); if (!T.alive || !this.den) { this.scatter(sim); return; } if (!b || !r) { this.spring(sim); return; }
    if (r.led && (r.ledT += dt) > FOLLOW && distXZ(T.p, this.den) > 7.5) { r.led = false; r.ledT = 0; } // nobody came. Once more, then
    const set = this.t > 6 || this.crew().some((f) => f !== b && f.tactic === 'hide'), on = this.t > 1.2 && ((set && distXZ(T.p, this.den) < 3.9) || this.crew().some((f) => f !== b && f.tactic === 'hide' && sim.party.some((a) => a.alive && sim.visibility(a) > 0 && Math.abs(a.p.y - f.p.y) < 2 && distXZ(a.p, f.p) < (a === T ? 4.2 : 2.6)))); if (on || this.t > LURE) this.spring(sim);
  }
  /** The first time somebody is laughed at: what to make of it. */
  mocked(sim: Sim, _f: Archer): void { if (sim.temp.has('said_bait')) return; sim.temp.add('said_bait'); sim.story.bark('bait'); sim.hint('bait'); }
  /** Somebody has been found out: then now. */
  found(sim: Sim, f: Archer): void { if (this.phase === 'lure' && f !== this.bait && this.t > 0.6) this.spring(sim); }
  /** The whistle. */
  private spring(sim: Sim): void {
    const T = this.prey!, c = this.crew(), w = this.bait ?? c[0]; this.phase = 'spring'; this.t = 0; this.sprung++; sim.sfx('goblin_signal', w.p, 1); c.sort((a, b) => dist(a.p, T.p) - dist(b.p, T.p));
    c.forEach((f, i) => { const r = this.roles.get(f)!; r.part = 'rush'; f.focus(T); r.late = 0.15 + i * 0.24; r.blows = 0; r.side = i % 2 ? 1 : -1; r.knife = i < Math.ceil(c.length / 2) && distXZ(f.p, T.p) < 8; f.orders(sim); }); if (!w.action && w.stagger <= 0) { w.begin('whistle', 0.55); const r = this.roles.get(w); if (r) r.late = Math.max(r.late, 0.5); }
    for (const f of sim.foes) if (f instanceof Raider && f.engaged && distXZ(f.p, T.p) < 13) f.urge(T); // and the ones with the shields from the side
    if (!sim.temp.has('said_trap') && c.some((f) => distXZ(f.p, T.p) < 9)) { sim.temp.add('said_trap'); sim.story.bark('trap'); }
  }
  /** And nobody is there any more. */
  private scatter(sim: Sim): void { this.phase = 'scatter'; this.t = 0; this.bait = null; for (const [f, r] of this.roles) { r.part = 'rest'; f.bolt(sim); } }
}
