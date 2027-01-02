import { DRINK, FIRE, PIT, SPOIL_IDS, SPOILS, STORM, type SpoilId } from '../data/spoils.ts';
import type { AttackDef } from '../data/heroes.ts';
import { SPAWNS } from '../world/entities.ts';
import type { Actor } from './actor.ts';
import { Enemy, type Foe } from './enemy.ts';
import { clamp, dist, distXZ, fromA, type Vec3 } from './math.ts';
import { big } from './prowl.ts';
import type { SaveData } from './save.ts';
import type { Sim } from './sim.ts';
import { Warden } from './warden.ts';

/** One that stands in the floor, or is still on its way there. */
export interface Lying { id: SpoilId; p: Vec3; from: Vec3; /** Seconds since it came loose; it lands at `FLIGHT`. */ t: number; yaw: number }
export const FLIGHT = 0.75;
/** How often one weapon can be made better, and how near the hero has to step to one to take it along without being asked. */
export const KEENEST = 3, UNDERFOOT = 0.85;
/** As far from the hero as this a weapon has been left behind. */
const LEFT = 32;
const HEAVY = new Set(['heavy', 'heavy2', 'cast']);

/**
 * One orc in every pair carries a weapon that was never theirs. Whoever brings it down finds the weapon standing in the floor beside the body,
 * made for the very hands that take it; from then on it can be changed for the hero's own at any time.
 */
export class Spoils {
  /** In hand; '' is the hero's own weapon. */ wield: SpoilId | '' = ''; lying: Lying[] = [];
  /** Who is on fire. */ readonly fires = new Map<number, { f: Foe; t: number; rate: number; tick: number }>();
  /** Blows landed since the last lightning. */ charge = 0; private readonly sim: Sim;
  constructor(sim: Sim) { this.sim = sim; }

  owns(id: SpoilId): boolean { return (this.sim.items['spoil_' + id] ?? 0) > 0; }
  get owned(): SpoilId[] { return SPOIL_IDS.filter((i) => this.owns(i)); }
  /** How often the one the hero has has been made better by another like it. */
  edge(id: SpoilId): number { return Math.max(0, (this.sim.items['spoil_' + id] ?? 0) - 1); }

  // ---- who has one ---------------------------------------------------------------------------------------------
  /** What each orc was found to carry, by its number. */ private readonly given = new Map<number, SpoilId | null>();
  /** What somebody has on its back that the hero could use. */
  carriedBy(f: Actor): SpoilId | null { return f instanceof Enemy && f.alive && !f.echo ? this.load_(f) : null; }
  private load_(f: Enemy): SpoilId | null {
    if (!big(f.kind) || f.band === 'swarm') return null; let id = this.given.get(f.uid); if (id === undefined) { this.given.set(f.uid, (id = this.share(f))); if (id) this.lying = this.lying.filter((l) => l.id !== id); } // picked up where somebody had left it
    return id && this.free(id, f) ? id : null;
  }
  /** Nobody else carries it, it does not lie about near by, and it is still of use. What the hero has left behind somewhere, some orc finds and carries off. */
  private free(id: SpoilId, f: Enemy): boolean { return this.edge(id) < KEENEST && !this.lying.some((l) => l.id === id && (distXZ(l.p, this.sim.hero.p) < LEFT || distXZ(l.p, f.p) < LEFT)) && !this.sim.foes.some((o) => o !== f && o.alive && this.given.get(o.uid) === id); }
  /**
   * One in every pair or band of orcs has something. Each weapon has an orc it belongs to; whatever has been missed, or belonged to somebody who was beaten
   * before it was there to be had, turns up on the next back, and so nobody goes without. After that they carry a second of the same kind, to whet the first one with.
   */
  private share(f: Enemy): SpoilId | null {
    const s = this.sim, mine = SPOIL_IDS.find((i) => SPOILS[i].by === f.spawn.id); if (mine && this.free(mine, f)) return mine;
    if (s.foes.some((o) => o !== f && o instanceof Enemy && o.alive && o.spawn.group === f.spawn.group && o.band === f.band && big(o.kind) && (this.given.get(o.uid) || SPOIL_IDS.some((i) => SPOILS[i].by === o.spawn.id)))) return null;
    let best: SpoilId | null = null, b = 1e9; for (const [n, i] of SPOIL_IDS.entries()) { if (!this.free(i, f)) continue; const owner = s.fallen(SPOILS[i].by) === undefined, own = this.owns(i); if (i === 'pit' && !own && owner) continue; /* the champion gives hers to nobody */ const k = (own ? 10 + this.edge(i) * 4 : 0) + (owner && !own ? 2 : 0) + n * 0.1; if (k < b) { b = k; best = i; } } return best;
  }
  /** The weapon's name in this hero's hands; the hero's own for ''. */
  title(id: SpoilId | '' = this.wield): string { const s = this.sim, d = s.hero.def; return id ? SPOILS[id].name[d.id] + (this.edge(id) ? ` +${this.edge(id)}` : '') : s.items.weapon_t2 ? d.weaponT2 : d.weaponName; }
  take(id: SpoilId | ''): boolean { if (id && !this.owns(id)) return false; if (this.wield === id) return true; this.wield = id; this.charge = 0; this.sim.recalc(); return true; }

  // ---- from its back to the floor ----------------------------------------------------------------------------
  /** Somebody has been slain. */
  fell(f: Enemy): void { if (f.echo) return; const id = this.load_(f); this.given.delete(f.uid); if (id) this.drop(id, f); }
  private drop(id: SpoilId, f: Enemy): void {
    const s = this.sim; if (this.lying.some((l) => l.id === id)) return;
    const from = { x: f.p.x - Math.sin(f.yaw) * 0.25, y: f.p.y + f.height * 0.72, z: f.p.z - Math.cos(f.yaw) * 0.25 }; this.lying.push({ id, p: this.spot(f), from, t: 0, yaw: Math.random() * 6.28 });
    s.sfx('spoil_loose', from, 0.9); s.after(FLIGHT, () => { const l = this.lying.find((x) => x.id === id); if (!l) return; s.sfx('spoil_land', l.p, 1); s.emit({ t: 'fx', id: 'spoil_land', ...l.p, s: 1, kind: id }); if (dist(l.p, s.actor.p) < 7) s.emit({ t: 'shake', amt: 0.12 }); s.emit({ t: 'toast', text: SPOILS[id].name[s.hero.def.id], icon: 'spoil', sub: this.owns(id) ? 'It lies where the orc fell. It will make yours keener' : 'It lies where the orc fell. Walk over it to take it' }); });
    s.requestSave(true);
  }
  /** A place on firm ground beside it that can be walked to, and never over an edge. */
  private spot(f: Enemy): Vec3 {
    const s = this.sim, home = s.nav.nearest('human', f.home, 2.5) ?? f.home, ok = (q: Vec3 | null): q is Vec3 => !!q && Math.abs(q.y - f.p.y) < 1.2 && s.nav.path('human', home, q).complete; let best: Vec3 | null = null, bd = 1e9;
    for (let i = 0; i < 8; i++) { const a = f.yaw + 1.2 + i * 0.785, c = { x: f.p.x + Math.sin(a) * 1.25, y: f.p.y, z: f.p.z + Math.cos(a) * 1.25 }, q = s.nav.nearest('human', c, 0.6); if (!ok(q)) continue; const d = distXZ(q, c) * 3 + Math.abs(distXZ(q, s.hero.p) - 1.6) * 0.3; if (d < bd) { bd = d; best = q; } }
    if (!best) { const q = s.nav.nearest('human', f.p, 3); best = ok(q) ? q : home; } return this.floor(best);
  }
  private home(spawn: string): Vec3 { const p = fromA(SPAWNS.find((x) => x.id === spawn)!.p); return this.sim.nav.nearest('human', p, 2.5) ?? p; }
  private floor(p: Vec3): Vec3 { const g = this.sim.phys.ground(p.x, p.y, p.z, 0.5, 1.2); return { x: p.x, y: Number.isFinite(g) ? g : p.y, z: p.z }; }

  /** What the hero is standing in front of. */
  near(a: Actor): { l: Lying; d: number } | null { let b: { l: Lying; d: number } | null = null; for (const l of this.lying) { if (l.t < FLIGHT) continue; const d = distXZ(a.p, l.p); if (d < 1.75 && Math.abs(a.p.y - l.p.y) < 1.5 && (!b || d < b.d)) b = { l, d }; } return b; }
  pick(id: SpoilId): void {
    const s = this.sim, i = this.lying.findIndex((l) => l.id === id); if (i < 0) return; const l = this.lying[i], first = !this.owned.length, had = this.owns(id); this.lying.splice(i, 1); s.items['spoil_' + id] = Math.min(KEENEST + 1, (s.items['spoil_' + id] ?? 0) + 1); if (!had) this.take(id); else if (this.wield === id) s.recalc();
    s.emit({ t: 'toast', text: this.title(id), icon: 'spoil', sub: had ? 'Keener than before: it strikes harder' : SPOILS[id].power }); s.sfx('spoil_take', l.p, 1); s.emit({ t: 'fx', id: 'spoil_take', x: l.p.x, y: l.p.y + 0.7, z: l.p.z, s: 1, kind: id }); s.emit({ t: 'rumble', strong: 0.3, weak: 0.5, time: 0.25 });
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
    { const h = s.hero; if (h.alive && !h.busy && h.mode === 'ground' && !s.cine) { const o = this.lying.find((l) => l.t > FLIGHT + 0.35 && distXZ(l.p, h.p) < UNDERFOOT && Math.abs(l.p.y - h.p.y) < 1.2); if (o) this.pick(o.id); } } // it is enough to walk over it
    for (const [id, b] of this.fires) { if (!b.f.alive || b.t <= 0) { this.fires.delete(id); continue; } b.t -= dt; b.tick -= dt; if (b.tick <= 0) { b.tick += 0.5; s.combat.sear(b.f, b.rate * 0.5, b.f.chest()); } }
    if (!s.hints.has('spoil_seen')) for (const f of s.foes) if (dist(f.p, s.hero.p) < 13 && this.carriedBy(f) && s.phys.sees(s.hero.chest(), f.chest())) { s.hints.add('spoil_seen'); s.story.bark('spoil_seen'); break; }
  }
  /** After a defeat: nothing burns any more, but what lies there goes on lying there. */
  reset(): void { this.fires.clear(); this.charge = 0; }
  save(): Pick<SaveData, 'wield' | 'lying'> { const r = (n: number): number => Math.round(n * 100) / 100; return { wield: this.wield, lying: this.lying.map((l) => ({ id: l.id, p: [r(l.p.x), r(l.p.y), r(l.p.z)] })) }; }
  /** What lay somewhere lies there again; what the hero should have had and never found is on the back of the next orc. */
  load(wield: SpoilId | '' | undefined, lying: SaveData['lying'] | undefined): void {
    this.reset(); this.given.clear(); this.wield = wield && this.owns(wield) ? wield : ''; this.lying = [];
    for (const l of lying ?? []) { const p = fromA(l.p), q = this.sim.nav.nearest('human', p, 1.2), at = q && Math.abs(q.y - p.y) < 1.2 ? p : this.floor(this.home(SPOILS[l.id].by)); this.lying.push({ id: l.id, p: at, from: at, t: 9, yaw: at.x * 3.7 }); }
  }
}
