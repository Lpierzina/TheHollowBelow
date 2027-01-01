import { ARENA, type Spawn } from '../world/entities.ts';
import type { V3 } from '../world/layout.ts';
import type { AttackDef } from '../data/heroes.ts';
import type { Action } from './actor.ts';
import { Enemy } from './enemy.ts';
import { angDiff, clamp, dist, distXZ, fromA, yawTo, type Vec3 } from './math.ts';
import { Orc } from './orc.ts';
import type { Sim } from './sim.ts';
import type { Warden } from './warden.ts';

/** Where the two orcs look on from: the edge of the gallery, high up on the east side of the hall. */
const POSTS: V3[] = [[-37.5, -25.6, -192.3], [-37.5, -25.6, -199.9]];
/** What is left of an orc's strength by the time it is needed here: the Warden is enough to do on its own. */
const WATCH_HP = 0.55, SWARM_HP = 0.75;
/** Seconds into each phase until the roof comes alive, and how many fall out of it. */
const SWARM: Record<number, { at: number; n: number; most: number }> = { 1: { at: 13, n: 3, most: 2 }, 2: { at: 10, n: 4, most: 2 }, 3: { at: 7, n: 5, most: 2 } };
/** Seconds from the first scratching overhead to the first of them falling, between two of them, on the way down, going round in a ring before the first rushes in, and between one rush and the next. */
export const STIR = 1.9, PATTER = 0.26, FALL = 1.2, RING = 1.5, RUSH = 0.5;
/** Seconds after the last wave before there can be another one, and from one bite to the next. */
const AGAIN = 34, BITE = 0.36;

/**
 * Who comes when the Warden calls. Two orcs stand on the gallery and look on. The first leaps down when the Warden seals its core, the second when
 * the roof starts to fall, when the first one is dead, or when somebody goes for it up there. Whoever brought the badger has more to do: for them
 * the roof itself comes alive, again and again. Skitterers patter down, go round them in a ring, and rush in one after another.
 */
export class Muster {
  readonly watch: Orc[] = []; private readonly w: Warden; private phase = 0; private t = 0; private n = 0;
  /** Seconds until each of the two hears the call, and until it is done answering it. */ private readonly call = [Infinity, Infinity]; private readonly roar = [Infinity, Infinity];
  private waves = 0; private due = Infinity; /** Still to fall, and seconds until the next one does. */ private left = 0; private drop = 0; private of = 0; private told = 0; private turn = 0;
  constructor(sim: Sim, w: Warden) {
    this.w = w;
    for (const [i, p] of POSTS.entries()) { const g = sim.phys.ground(p[0], p[1], p[2], 0.8, 1.4), o = new Orc({ id: 'watch' + i, kind: 'orc', p: [p[0], Number.isFinite(g) ? g : p[1], p[2]], yaw: -90, group: 'watch', guise: i }, sim.phys); o.band = 'watch'; o.waiting = true; o.hp = o.maxHp = Math.round(o.maxHp * WATCH_HP); this.watch.push(o); sim.foes.push(o); }
  }
  /** All of them, dead ones too. */
  private band(sim: Sim): Enemy[] { return sim.foes.filter((f): f is Enemy => f instanceof Enemy && (f.band === 'watch' || f.band === 'swarm')); }
  /** Still on its feet and in the fight. */
  get swarming(): boolean { return this.left > 0; }

  update(sim: Sim, dt: number): void {
    const w = this.w; if (!w.engaged) return;
    if (w.phase_ !== this.phase) {
      this.phase = w.phase_; this.t = 0; this.waves = 0; this.due = sim.comp.def.fury ? SWARM[this.phase]?.at ?? Infinity : Infinity;
      if (this.phase === 2) this.call[0] = Math.min(this.call[0], 3); if (this.phase === 3) this.call[0] = this.call[1] = 2.4;
    }
    this.t += dt; if (this.phase === 1 && this.told === 0 && this.t > 5) { this.told = 1; sim.story.bark('watch'); }
    for (const [i, o] of this.watch.entries()) {
      if (!o.alive || !o.waiting) continue; if (sim.party.some((a) => a.alive && dist(a.p, o.p) < 4.2)) o.called = true; if (o.called) this.call[i] = Math.min(this.call[i], 0.25);
      if (this.roar[i] === Infinity) { this.call[i] -= dt; if (this.call[i] <= 0) { this.roar[i] = o.called ? 0.5 : 1.55; if (!o.called) { o.begin('taunt', 1.6); } sim.sfx('orc_alert', o.p, 1); sim.fx('alert', o.chest()); if (i === 0 || this.watch[0].waiting) sim.story.bark('watch_comes'); } continue; }
      if ((this.roar[i] -= dt) <= 0) o.descend(this.foot(sim, o.p), 0.34, 1.02, 0.55);
    }
    this.swarm(sim, dt);
  }
  /** Where somebody who leaps off the gallery comes down: towards the adventurer, but short of them. */
  private foot(sim: Sim, p: Vec3): Vec3 {
    const h = sim.hero.p, to = yawTo(p, h), d = clamp(distXZ(p, h) - 2.8, 4.4, 7.6); let best: Vec3 = { x: p.x - 5.2, y: ARENA.c[1], z: p.z }, bs = 1e9;
    for (const a of [0, 0.35, -0.35, 0.7, -0.7]) for (const l of [d, 5.2]) { const y = -Math.PI / 2 + clamp(angDiff(to, -Math.PI / 2), -0.9, 0.9) + a, q = this.floor(sim, p.x + Math.sin(y) * l, p.z + Math.cos(y) * l, 'human'); if (!q) continue; const s = Math.abs(a) + Math.abs(l - d) * 0.2 + sim.party.reduce((n, m) => n + (distXZ(m.p, q) < 2.2 ? 3 : 0), 0) + (distXZ(this.w.p, q) < 3 ? 2 : 0); if (s < bs) { bs = s; best = q; } }
    return best;
  }
  private floor(sim: Sim, x: number, z: number, k: 'human' | 'small'): Vec3 | null { if (Math.hypot(x - ARENA.c[0], z - ARENA.c[2]) > ARENA.r - 2.6) return null; const q = sim.nav.nearest(k, { x, y: ARENA.c[1], z }, 0.6); return q && Math.abs(q.y - ARENA.c[1]) < 0.5 ? q : null; }

  // ---- out of the roof
  private swarm(sim: Sim, dt: number): void {
    const S = SWARM[this.phase]; if (!S || !sim.comp.def.fury) return; const h = sim.hero;
    if (this.left > 0) { this.drop -= dt; if (this.drop <= 0) { this.drop = PATTER; this.fall_(sim, this.of - this.left); if (--this.left === 0) { this.due = this.waves < S.most ? AGAIN : Infinity; } } return; }
    const alive = this.band(sim).filter((f) => f.band === 'swarm' && f.alive).length; if (alive > 1) this.due = Math.max(this.due, 6); // not before these have been dealt with
    this.due -= dt; if (this.phase === 1 && !this.waves && this.w.hp < this.w.maxHp * 0.88) this.due = Math.min(this.due, 1); if (this.due > 0) return; this.waves++; this.left = this.of = S.n; this.drop = STIR; this.turn = Math.random() * 6.28;
    sim.sfx('swarm_stir', { x: h.p.x, y: ARENA.c[1] + 9, z: h.p.z }, 1); sim.emit({ t: 'shake', amt: 0.25 }); if (this.told < 2) { this.told = 2; sim.story.bark('swarm'); } for (let i = 0; i < 5; i++) { const a = this.turn + i * 1.257; sim.fx('dust', { x: h.p.x + Math.sin(a) * 5, y: ARENA.c[1] + 5 + i, z: h.p.z + Math.cos(a) * 5 }, 0.9); }
  }
  /** The `i`-th of a wave lets go of the roof, somewhere round the adventurer. */
  private fall_(sim: Sim, i: number): void {
    const h = sim.hero.p; let at: Vec3 | null = null; for (let k = 0; k < 14 && !at; k++) { const a = this.turn + (i / this.of) * 6.283 + (k & 1 ? 1 : -1) * k * 0.13 + Math.random() * 0.3, r = 5.2 + Math.random() * 2 - k * 0.12; at = this.floor(sim, h.x + Math.sin(a) * r, h.z + Math.cos(a) * r, 'small'); } at ??= { ...fromA(ARENA.c) };
    const sp: Spawn = { id: `swarm${this.n++}`, kind: 'skitterer', p: [at.x, at.y, at.z], group: 'swarm' }, f = new Enemy(sp, sim.phys); f.band = 'swarm'; f.hp = f.maxHp = Math.round(f.maxHp * SWARM_HP);
    f.hold = (this.of - 1 - i) * PATTER + FALL + RING + i * RUSH; f.body.teleport(at.x + (Math.random() - 0.5), ARENA.c[1] + 12.6, at.z + (Math.random() - 0.5)); f.prev.x = f.p.x; f.prev.y = f.p.y; f.prev.z = f.p.z; f.yaw = f.prevYaw = yawTo(at, h); sim.foes.push(f); f.descend(at, 0, FALL, 0.01);
  }

  // ---- in the thick of it
  /** Whether one of them may strike now: nobody steps under the hammer, the orcs take turns, and the small ones come one after another. */
  may(sim: Sim, f: Enemy): boolean {
    const t = f.target; if (!t || f.hold > 0) return false; const w = this.w, a = w.action; if (a?.atk && a.t > a.atk.windup * 0.35 && a.t < a.atk.windup + a.atk.active && distXZ(w.p, f.p) < 6.5 && (w.target === t || f.band === 'watch')) return false;
    let n = 0; for (const o of sim.foes) { if (o === f || !(o instanceof Enemy) || o.band !== f.band || !o.alive) continue; const b = o.action; if (!b?.atk || b.t >= b.atk.windup + b.atk.active) continue; if (f.band === 'watch') return false; if (b.t < BITE || ++n > 2) return false; }
    return true;
  }
  /** The Warden does not look where it treads: whoever is under its blows goes flying, friend or not. */
  trample(sim: Sim, at: Vec3, r: number, dmg: number, a: Action | null, dir?: { yaw: number; arc: number }): void {
    for (const f of this.band(sim)) {
      if (!f.alive || f.waiting || f.arriving || f.stagger > 0.6 || a?.hits.has(f)) continue; const d = distXZ(f.p, at) - f.radius; if (d > r || Math.abs(f.p.y - at.y) > 2.5 || (dir && d > 0.4 && Math.abs(angDiff(yawTo(at, f.p), dir.yaw)) * 57.3 > dir.arc / 2)) continue;
      a?.hits.add(f); const y = yawTo(at, f.p), k = f.band === 'swarm' ? 7 : 2.6; f.push.x += Math.sin(y) * k; f.push.z += Math.cos(y) * k; f.hp -= dmg; f.hurt = 0; f.sting = 1; sim.fx('hit', f.chest(), 1.2, f.kind); sim.sfx('hit_stone', f.p, 0.8); if (f.hp <= 0) { f.hp = 0; sim.slay(f); } else if (!f.caught) f.reel(f.band === 'swarm' ? 1.4 : 1.5);
    }
  }
  /** One of its blows, as far as it concerns those who stand with it. */
  swung(sim: Sim, k: AttackDef, a: Action): void { this.trample(sim, this.w.p, k.range! + 0.4, k.dmg * 0.8, a, { yaw: Math.atan2(a.dirX, a.dirZ), arc: k.arc ?? 120 }); }
  /** Light bursts out of the core: for a moment none of them sees anything. */
  dazzle(sim: Sim): void { for (const f of this.band(sim)) if (f.alive && !f.waiting && !f.arriving && !f.caught && distXZ(f.p, this.w.p) < 13) { f.reel(f.band === 'swarm' ? 2.2 : 2.6); sim.fx('alert', f.chest()); } }
  /** With the Warden falls whatever held them here. */
  fall(sim: Sim): void { for (const f of this.band(sim)) if (f.alive) { f.caught = null; f.waiting = false; sim.slay(f); } this.left = 0; this.due = Infinity; }
}
