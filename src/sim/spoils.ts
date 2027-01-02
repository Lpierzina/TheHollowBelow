import { DRINK, FIRE, PIT, SPOIL_IDS, SPOILS, STORM, type SpoilId } from '../data/spoils.ts';
import type { AttackDef } from '../data/heroes.ts';
import { SPAWNS } from '../world/entities.ts';
import type { Actor } from './actor.ts';
import { Enemy, type Foe } from './enemy.ts';
import { clamp, dist, distXZ, fromA, type Vec3 } from './math.ts';
import type { SaveData } from './save.ts';
import type { Sim } from './sim.ts';
import { Warden } from './warden.ts';

/** One that stands in the floor, or is still on its way there. */
export interface Lying { id: SpoilId; p: Vec3; from: Vec3; /** Seconds since it came loose; it lands at `FLIGHT`. */ t: number; yaw: number }
export const FLIGHT = 0.75;
const HEAVY = new Set(['heavy', 'heavy2', 'cast']);

/**
 * Some of the orcs carry a weapon that was never theirs. Whoever brings one of them down finds it standing in the floor beside the body,
 * made for the very hands that take it; from then on it can be changed for the hero's own at any time.
 */
export class Spoils {
  /** In hand; '' is the hero's own weapon. */ wield: SpoilId | '' = ''; lying: Lying[] = [];
  /** Who is on fire. */ readonly fires = new Map<number, { f: Foe; t: number; rate: number; tick: number }>();
  /** Blows landed since the last lightning. */ charge = 0; private readonly sim: Sim;
  constructor(sim: Sim) { this.sim = sim; }

  owns(id: SpoilId): boolean { return (this.sim.items['spoil_' + id] ?? 0) > 0; }
  get owned(): SpoilId[] { return SPOIL_IDS.filter((i) => this.owns(i)); }
  /** What somebody has on its back that the hero could use. */
  carriedBy(f: Actor): SpoilId | null { if (!(f instanceof Enemy) || f.echo || f.band || !f.alive) return null; const id = SPOIL_IDS.find((i) => SPOILS[i].by === f.spawn.id); return id && !this.owns(id) && !this.lying.some((l) => l.id === id) ? id : null; }
  /** The weapon's name in this hero's hands; the hero's own for ''. */
  title(id: SpoilId | '' = this.wield): string { const s = this.sim, d = s.hero.def; return id ? SPOILS[id].name[d.id] : s.items.weapon_t2 ? d.weaponT2 : d.weaponName; }
  take(id: SpoilId | ''): boolean { if (id && !this.owns(id)) return false; if (this.wield === id) return true; this.wield = id; this.charge = 0; this.sim.recalc(); return true; }

  // ---- from its back to the floor ----------------------------------------------------------------------------
  /** Somebody has been slain. */
  fell(f: Enemy): void { const id = SPOIL_IDS.find((i) => SPOILS[i].by === f.spawn.id); if (id) this.drop(id, f); }
  private drop(id: SpoilId, f: Enemy): void {
    const s = this.sim; if (this.owns(id) || this.lying.some((l) => l.id === id)) return;
    const from = { x: f.p.x - Math.sin(f.yaw) * 0.25, y: f.p.y + f.height * 0.72, z: f.p.z - Math.cos(f.yaw) * 0.25 }; this.lying.push({ id, p: this.spot(f), from, t: 0, yaw: Math.random() * 6.28 });
    s.sfx('spoil_loose', from, 0.9); s.after(FLIGHT, () => { const l = this.lying.find((x) => x.id === id); if (!l) return; s.sfx('spoil_land', l.p, 1); s.emit({ t: 'fx', id: 'spoil_land', ...l.p, s: 1, kind: id }); if (dist(l.p, s.actor.p) < 7) s.emit({ t: 'shake', amt: 0.12 }); });
    s.requestSave(true);
  }
  /** A place on firm ground beside it that can be walked to, and never over an edge. */
  private spot(f: Enemy): Vec3 {
    const s = this.sim, home = this.home(f.spawn.id), ok = (q: Vec3 | null): q is Vec3 => !!q && Math.abs(q.y - f.p.y) < 1.2 && s.nav.path('human', home, q).complete; let best: Vec3 | null = null, bd = 1e9;
    for (let i = 0; i < 8; i++) { const a = f.yaw + 1.2 + i * 0.785, c = { x: f.p.x + Math.sin(a) * 1.25, y: f.p.y, z: f.p.z + Math.cos(a) * 1.25 }, q = s.nav.nearest('human', c, 0.6); if (!ok(q)) continue; const d = distXZ(q, c) * 3 + Math.abs(distXZ(q, s.hero.p) - 1.6) * 0.3; if (d < bd) { bd = d; best = q; } }
    if (!best) { const q = s.nav.nearest('human', f.p, 3); best = ok(q) ? q : home; } return this.floor(best);
  }
  private home(spawn: string): Vec3 { const p = fromA(SPAWNS.find((x) => x.id === spawn)!.p); return this.sim.nav.nearest('human', p, 2.5) ?? p; }
  private floor(p: Vec3): Vec3 { const g = this.sim.phys.ground(p.x, p.y, p.z, 0.5, 1.2); return { x: p.x, y: Number.isFinite(g) ? g : p.y, z: p.z }; }

  /** What the hero is standing in front of. */
  near(a: Actor): { l: Lying; d: number } | null { let b: { l: Lying; d: number } | null = null; for (const l of this.lying) { if (l.t < FLIGHT) continue; const d = distXZ(a.p, l.p); if (d < 1.75 && Math.abs(a.p.y - l.p.y) < 1.5 && (!b || d < b.d)) b = { l, d }; } return b; }
  pick(id: SpoilId): void {
    const s = this.sim, i = this.lying.findIndex((l) => l.id === id); if (i < 0) return; const l = this.lying[i], first = !this.owned.length; this.lying.splice(i, 1); s.items['spoil_' + id] = 1; this.take(id);
    s.emit({ t: 'toast', text: this.title(id), icon: 'spoil', sub: SPOILS[id].power }); s.sfx('spoil_take', l.p, 1); s.emit({ t: 'fx', id: 'spoil_take', x: l.p.x, y: l.p.y + 0.7, z: l.p.z, s: 1, kind: id }); s.emit({ t: 'rumble', strong: 0.3, weak: 0.5, time: 0.25 });
    if (first) { s.story.bark('spoil_taken'); s.after(5, () => s.hint('spoil')); } s.requestSave(true);
  }

  // ---- in hand -----------------------------------------------------------------------------------------------
  /** Arrows, knives and the shield are the hero's own, whatever the other hand holds; only Elara shoots with her weapon itself. */
  private mine(src: Actor, k: AttackDef): boolean { const h = this.sim.hero; return !!this.wield && src === h && (!k.proj || h.def.id === 'elara') && k.anim !== 'dodge'; }
  weight(src: Actor, k: AttackDef): number { return this.wield === 'pit' && this.mine(src, k) ? PIT.poise : 1; }
  crack(src: Actor, k: AttackDef): number { const n = k.armorBreak ?? 0; return this.wield === 'pit' && this.mine(src, k) ? n * PIT.crack + PIT.plus : n; }
  /** A blow of the hero's has landed and done so much. */
  struck(t: Foe, k: AttackDef, dmg: number, at: Vec3): void {
    const s = this.sim, h = s.hero; if (t.echo || dmg < 0.5 || !this.mine(h, k)) return;
    if (this.wield === 'red') { if (h.alive && h.hp < h.maxHp) { h.hp = Math.min(h.maxHp, h.hp + dmg * DRINK); s.emit({ t: 'fx', id: 'spoil_drink', ...at, dx: h.p.x - at.x, dy: h.p.y + 1.1 - at.y, dz: h.p.z - at.z, s: clamp(dmg / 30, 0.4, 1.4) }); if (dmg > 14) s.sfx('spoil_drink', h.p, 0.5); } }
    else if (this.wield === 'ember') { if (t.alive && HEAVY.has(k.anim)) { const o = this.fires.get(t.uid), rate = (dmg * FIRE.share) / FIRE.time; if (!o) s.sfx('spoil_fire', at, 0.9); this.fires.set(t.uid, { f: t, t: FIRE.time, rate: Math.max(rate, o?.rate ?? 0), tick: o?.tick ?? 0.5 }); s.emit({ t: 'fx', id: 'spoil_fire', ...at, s: 1 }); } }
    else if (this.wield === 'storm' && ++this.charge >= STORM.every) { this.charge = 0; this.lightning(t, dmg, at); }
  }
  /** Out of the one that was hit into those next to it; if nobody else is near, it stays where it is. */
  private lightning(t: Foe, dmg: number, at: Vec3): void {
    const s = this.sim, n = Math.max(6, dmg * STORM.share), eye = t.chest(), near = s.foes.filter((f) => f !== t && f.alive && !f.echo && (f as Enemy).state !== 'hidden' && !(f instanceof Warden && f.asleep) && dist(f.p, t.p) < STORM.reach + f.radius && s.phys.sees(eye, f.chest())).sort((a, b) => dist(a.p, t.p) - dist(b.p, t.p)).slice(0, STORM.most);
    s.sfx('spoil_arc', at, 1); let o = at; if (!near.length) { s.emit({ t: 'fx', id: 'spoil_arc', x: at.x, y: at.y + 2.4, z: at.z, dx: 0, dy: -2.4, dz: 0, s: 1 }); s.combat.sear(t, n, at); }
    for (const f of near) { const c = f.chest(); s.emit({ t: 'fx', id: 'spoil_arc', ...o, dx: c.x - o.x, dy: c.y - o.y, dz: c.z - o.z, s: 1 }); o = c; if (f instanceof Enemy) { f.alarm(s, s.hero, true); if (!f.def.big && f.kind !== 'crawler') f.reel(0.55); } s.combat.sear(f, n, c); }
  }

  update(dt: number): void {
    const s = this.sim; for (const l of this.lying) l.t += dt;
    for (const [id, b] of this.fires) { if (!b.f.alive || b.t <= 0) { this.fires.delete(id); continue; } b.t -= dt; b.tick -= dt; if (b.tick <= 0) { b.tick += 0.5; s.combat.sear(b.f, b.rate * 0.5, b.f.chest()); } }
    if (!s.hints.has('spoil_seen')) for (const f of s.foes) if (dist(f.p, s.hero.p) < 13 && this.carriedBy(f) && s.phys.sees(s.hero.chest(), f.chest())) { s.hints.add('spoil_seen'); s.story.bark('spoil_seen'); break; }
  }
  /** After a defeat: nothing burns any more, but what lies there goes on lying there. */
  reset(): void { this.fires.clear(); this.charge = 0; }
  save(): Pick<SaveData, 'wield' | 'lying'> { const r = (n: number): number => Math.round(n * 100) / 100; return { wield: this.wield, lying: this.lying.map((l) => ({ id: l.id, p: [r(l.p.x), r(l.p.y), r(l.p.z)] })) }; }
  /** Whoever brought a carrier down before it carried anything, or has lost sight of what fell, finds it where the orc stood. */
  load(wield: SpoilId | '' | undefined, lying: SaveData['lying'] | undefined, slain: ReadonlyMap<string, number>): void {
    this.reset(); this.wield = wield && this.owns(wield) ? wield : ''; this.lying = []; const put = (id: SpoilId, p: Vec3): void => { this.lying.push({ id, p, from: p, t: 9, yaw: p.x * 3.7 }); };
    for (const l of lying ?? []) if (!this.owns(l.id)) { const p = fromA(l.p), q = this.sim.nav.nearest('human', p, 1.2); put(l.id, q && Math.abs(q.y - p.y) < 1.2 ? p : this.floor(this.home(SPOILS[l.id].by))); }
    for (const id of SPOIL_IDS) if (slain.has(SPOILS[id].by) && !this.owns(id) && !this.lying.some((l) => l.id === id)) put(id, this.floor(this.home(SPOILS[id].by)));
  }
}
