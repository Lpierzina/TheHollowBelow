import type { Actor } from './actor.ts';
import { Enemy } from './enemy.ts';
import { angDiff, distXZ, yawTo } from './math.ts';
import type { Sim } from './sim.ts';

/** One stands in front of somebody and is looked at; the others go round. */
export interface Place { part: 'front' | 'flank'; front: Enemy; /** Which side of straight behind it takes. */ side: number }
interface Team { front: Enemy; all: Enemy[]; /** Seconds left in which all of them come, each once; seconds until they may do so again. */ open: number; calm: number; struck: Set<Enemy>; /** For how long those at the back have been waiting for it. */ waited: number }
/** How long the jaws stay open, the seconds between one blow and the next, how long somebody waits behind them for the other before it strikes alone, and how often one runs to another's help. */
const SHUT = 1.9, BEAT = 0.34, ALONE = 3.6, HELP = 5;

/**
 * Those who fight hand to hand do it in twos. As soon as a second one goes for the same target, one of them takes the front, guard up and in no hurry, and the
 * other walks round behind; when both are there they strike one right after the other, so that a guard held against the first is open to the second.
 * Then they change over. The one that is hurt gives up the front, and whoever stands over one that is down has the other at his throat.
 */
export class Pack {
  private readonly teams = new Map<Actor, Team>(); private readonly places = new Map<Enemy, Place>(); private readonly urgent = new Map<Enemy, number>(); private helpAt = 0;
  /** How often they have come from two sides at once, and to somebody's help. */ shut = 0; helped = 0;
  of(f: Enemy): Place | null { return this.places.get(f) ?? null; }
  reset(): void { this.teams.clear(); this.places.clear(); this.urgent.clear(); this.helpAt = 0; }
  /** Whether it may strike now; null when it is on its own, or has the front to itself, and the common rule holds. */
  may(sim: Sim, f: Enemy): boolean | null {
    if ((this.urgent.get(f) ?? 0) > sim.time) return true; const p = this.places.get(f), t = p && f.target ? this.teams.get(f.target) : undefined; if (!p || !t) return null;
    if (t.open > 0) return !t.struck.has(f) && !t.all.some((o) => o !== f && o.action?.atk && o.action.t < BEAT); return p.part === 'front' || t.waited > ALONE ? null : false;
  }
  update(sim: Sim, dt: number): void {
    this.places.clear(); const by = new Map<Actor, Enemy[]>(); for (const f of sim.foes) if (f instanceof Enemy && f.engaged && f.melee && !f.deaf && !f.caught && !f.harried && !f.echo && f.hold <= 0 && f.band !== 'watch' && f.band !== 'swarm' && f.target) { const l = by.get(f.target); if (l) l.push(f); else by.set(f.target, [f]); }
    for (const T of this.teams.keys()) if ((by.get(T)?.length ?? 0) < 2) this.teams.delete(T);
    for (const [T, all] of by) if (all.length > 1) this.lead(T, all, dt);
    if (sim.time > this.helpAt) this.help(sim, by); for (const [f, t] of this.urgent) if (t < sim.time || !f.alive) this.urgent.delete(f);
  }
  private lead(T: Actor, all: Enemy[], dt: number): void {
    let t = this.teams.get(T); if (!t) this.teams.set(T, (t = { front: this.best(T, all, null), all, open: 0, calm: 0.5, struck: new Set(), waited: 0 })); t.all = all; const was = t.front;
    if (!all.includes(was) || was.stagger > 0 || (was.hp < was.maxHp * 0.35 && all.some((o) => o.stagger <= 0 && o.hp / o.maxHp > 0.5))) t.front = this.best(T, all, was);
    const F = t.front, a = yawTo(T.p, F.p); all.filter((f) => f !== F).forEach((f, i) => this.places.set(f, { part: 'flank', front: F, side: i % 2 ? 1 : -1 })); this.places.set(F, { part: 'front', front: F, side: 0 });
    for (const f of all) if (f.action?.atk) t.struck.add(f);
    if (t.open > 0) { t.open -= dt; if (t.open <= 0 || all.every((f) => t!.struck.has(f))) { t.open = 0; t.calm = 1.1 + Math.random() * 1.3; t.waited = 0; if (Math.random() < 0.55) t.front = this.best(T, all, F); } return; }
    t.calm -= dt; const back = all.find((f) => f !== F && f.stagger <= 0 && !f.action?.atk && distXZ(f.p, T.p) < 4.4 && Math.abs(angDiff(yawTo(T.p, f.p), a)) > 1.75); if (!back) { t.waited = Math.max(0, t.waited - dt * 0.5); return; }
    t.waited += dt; if (t.calm <= 0 && F.stagger <= 0 && distXZ(F.p, T.p) < 4.6) { t.open = SHUT; t.struck.clear(); this.shut++; }
  }
  /** The nearest that is fit for it. */
  private best(T: Actor, all: Enemy[], not: Enemy | null): Enemy { let b = all[0], s = 1e9; for (const f of all) { const k = distXZ(f.p, T.p) + (f === not ? 50 : 0) + (f.stagger > 0 ? 20 : 0) + (1 - f.hp / f.maxHp) * 4; if (k < s) { s = k; b = f; } } return b; }
  /** One of theirs is down, or somebody has hold of it. */
  private help(sim: Sim, by: Map<Actor, Enemy[]>): void {
    for (const v of sim.foes) {
      if (!(v instanceof Enemy) || !v.alive || v.echo || (v.stagger <= 0 && !v.caught && !v.harried) || v.deaf) continue; const who = v.caught?.by ?? v.harried?.by ?? sim.party.filter((p) => p.alive && distXZ(p.p, v.p) < 3.4).sort((a, b) => distXZ(a.p, v.p) - distXZ(b.p, v.p))[0]; if (!who) continue;
      let h: Enemy | null = null, d = 9; for (const l of by.values()) for (const f of l) if (f !== v && !f.action && f.stagger <= 0 && Math.abs(f.p.y - v.p.y) < 1.5) { const k = distXZ(f.p, v.p); if (k < d) { d = k; h = f; } }
      if (!h) continue; this.helpAt = sim.time + HELP; this.urgent.set(h, sim.time + 2.2); this.helped++; h.urge(who); sim.sfx(h.kind + '_alert', h.p, 0.8); return;
    }
  }
}
