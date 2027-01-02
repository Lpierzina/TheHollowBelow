import type { AttackDef } from '../data/heroes.ts';
import type { Action, Actor } from './actor.ts';
import { Companion } from './companion.ts';
import { Enemy, Foe } from './enemy.ts';
import { Hero } from './hero.ts';
import { angDiff, clamp, copy, dist, distXZ, yawTo, type Vec3 } from './math.ts';
import type { Sim } from './sim.ts';
import { frail } from './prowl.ts';
import { Warden } from './warden.ts';

export interface Projectile { id: number; kind: string; p: Vec3; prev: Vec3; v: Vec3; owner: Actor; k: AttackDef; mult: number; life: number; g: number; home: Actor | null; hits: Set<Actor>; dead: number; /** Sent by the player's own aim: where on the body it lands counts. `up` is the height it was meant for. */ aimed?: boolean; up?: number; /** Drawn all the way. */ full?: boolean; /** On its way home to the arm it came from. */ back?: boolean; /** Metres since the floor last stood up. */ gone?: number; /** A thrown axe that has struck something: below 0 it is still falling, from 0 on it lies or sticks where it is, until somebody comes for it; `flat` when that is on the floor and not in a wall. */ rest?: number; flat?: boolean }
export interface HitOpts { poise?: number; push?: number; env?: boolean; from?: Vec3; armorBreak?: number; kind?: string; light?: boolean }
/** How much more a strong blow does while the partner is at it too. */
const JOINT = 1.25;

/** Hit detection, damage rules and projectiles. */
export class Combat {
  projectiles: Projectile[] = []; private pid = 1; private readonly sim: Sim;
  constructor(sim: Sim) { this.sim = sim; }
  private targets(src: Actor): Actor[] { return src.foe ? this.sim.party : this.sim.foes; }

  /** Player or partner damage after gear and level bonuses. */
  private scale(src: Actor, k: AttackDef, a: Action | null): number {
    const s = this.sim; let d = k.dmg * (a?.mult ?? 1); if (src.foe) return src instanceof Enemy && src.band ? d * (src.band === 'watch' ? 0.58 : src.band === 'wave' ? 0.8 : 0.72) : d; /* those who are called in a hurry are no guards on a full night's sleep */
    d *= 1 + (s.level - 1) * 0.05; if (src instanceof Hero) d *= 1 + s.bonus('damage'); else d *= 1 + s.bonus('companion');
    return s.actor === src ? d : d * 0.65;
  }
  melee(src: Actor, k: AttackDef, a: Action): void {
    const s = this.sim;
    for (const t of this.targets(src)) {
      if (a.hits.has(t) || !t.alive || t === src) continue;
      const dx = t.p.x - src.p.x, dz = t.p.z - src.p.z, d = Math.hypot(dx, dz) - t.radius; if (d > k.range! + src.radius * 0.4) continue;
      const dy = t.p.y - src.p.y, up = k.reachY ?? 1.9; if (dy > up || dy + t.height < -0.7) continue;
      if (d > 0.35 && Math.abs(angDiff(Math.atan2(dx, dz), Math.atan2(a.dirX, a.dirZ))) * 57.3 > (k.arc ?? 100) / 2 + 8) continue;
      if (!s.phys.sees(src.chest(), t instanceof Warden ? { x: t.p.x, y: t.p.y + 1.4, z: t.p.z } : t.chest())) continue;
      a.hits.add(t); if (!(a.takedown && t.uid === a.aimY) && this.missed(t, k)) continue; this.apply(src, t, k, this.scale(src, k, a), a);
    }
    if (!src.foe && !a.hits.size && a.t > k.windup + k.active * 0.5 && !(a as { rang?: boolean }).rang) { // blade meets stone
      const h = src.p.y + src.height * 0.6, w = s.phys.cast(src.p.x, h, src.p.z, a.dirX, 0, a.dirZ, k.range! * 0.72); if (w > 0) { (a as { rang?: boolean }).rang = true; s.fx('spark', { x: src.p.x + a.dirX * w, y: h, z: src.p.z + a.dirZ * w }, 0.5); s.sfx('clang', src.p, 0.35); }
    }
  }
  /** It is not there any more: nothing but air. */
  private missed(t: Actor, k: AttackDef): boolean { if (!(t instanceof Enemy) || !t.evades(k)) return false; this.sim.fx('dodge', t.chest(), 0.7, t.kind); this.sim.sfx('foe_miss', t.p, 0.6); return true; }
  /** A blow was knocked aside: whoever struck it is thrown off balance for a moment. */
  rebound(a: Actor): void { const s = this.sim; if (a.foe || !a.alive || !a.action?.atk) return; a.stagger = 0.26; a.begin('hit', 0.3); a.push.x -= Math.sin(a.yaw) * 3; a.push.z -= Math.cos(a.yaw) * 3; if (a === s.actor) { s.emit({ t: 'hitstop', time: 0.06 }); s.emit({ t: 'rumble', strong: 0.5, weak: 0.4, time: 0.15 }); } }
  /** Nyra's and Elara's strong blows bite deeper into whoever has the partner on top of it or at its eyes at that moment. */
  private jointly(src: Actor, t: Foe, k: AttackDef): number {
    if (!(src instanceof Hero) || !src.def.roll.nimble || (k !== src.def.heavy && k !== src.def.swing && k !== src.def.signature)) return 1; const r = this.sim.comp.prowl?.ride; return r?.on && r.foe === t ? JOINT : 1;
  }
  private apply(src: Actor, t: Actor, k: AttackDef, dmg: number, a: Action | null, from: Vec3 = src.p): void {
    const s = this.sim;
    if (t instanceof Foe) {
      const cat = src instanceof Companion ? src.def.stalk : undefined, blind = !!a?.takedown && t instanceof Enemy && (!t.engaged || t.uid === a.aimY), small = blind && frail(t as Enemy); // never knew what hit it: looking up while the cat is in the air already is too late
      if (blind && !small) dmg *= 3; else if (cat && t.engaged && t.target !== src && !(t instanceof Warden)) dmg *= cat.flank; // while it minds somebody else
      const both = this.jointly(src, t, k); dmg *= both;
      const was = t.dazed, minds = t.target === s.comp, shut = t.guarding; const r = small ? { dmg: t.hp + dmg * 0.5, crit: true, blocked: false } : t.take(s, dmg, (k.poise ?? 8) * (a?.mult && a.mult > 1.5 ? 2 : 1) * both * s.spoils.weight(src, k), s.spoils.crack(src, k), src, from); if (a?.head && !r.blocked) r.crit = true; const at = this.contact(src, t, k);
      if (k.anim === 'worry' && src instanceof Companion && src.prowl?.ride?.kind === 'drag') r.dmg = Math.min(r.dmg, Math.max(0, t.hp - 1)); // not dead before he has done with it
      t.hp -= r.dmg; if (!(r.blocked && t.guarding)) { t.sting = Math.max(t.hurt < 0.12 ? t.sting : 0, t instanceof Foe ? clamp(r.dmg / 11, 0.18, 1) : 1); t.hurt = 0; } if (r.dmg > 0.5 && !t.echo) s.stats.damage += r.dmg;
      const yaw = yawTo(from, t.p), P = (k.push ?? 2) * (t instanceof Warden ? 0 : t.radius > 0.6 ? 0.35 : 1); t.push.x += Math.sin(yaw) * P; t.push.z += Math.cos(yaw) * P;
      s.fx(r.blocked ? 'spark' : r.crit ? 'hit_crit' : 'hit', at, k.anim === 'peck' && dmg < 5 ? 0.15 : clamp(dmg / 22, 0.5, 1.8), (t as Enemy).echo ? 'echo' : t.kind); s.sfx(r.blocked ? 'hit_stone' : (t as Enemy).echo ? 'echo_hit' : r.crit ? 'hit_crit' : 'hit_flesh', at, 0.9); s.damageText(at, r.dmg, r.crit, r.blocked);
      if (src === s.actor) { s.emit({ t: 'hitstop', time: clamp(dmg / 700, 0.025, 0.085) }); s.emit({ t: 'rumble', strong: clamp(dmg / 60, 0.1, 0.7), weak: 0.3, time: 0.12 }); if (k.shake) s.emit({ t: 'shake', amt: k.shake }); }
      if (src instanceof Hero) src.onHit(s); s.training.struck(src, t, k, a, was, blind, minds, shut && !r.blocked);
      if (t.hp <= 0 && t.mode !== 'dead') { t.hp = 0; s.slay(t); } if (src === s.hero) s.spoils.struck(t, k, r.dmg, at);
    } else this.hurt(t, dmg, src, { poise: k.poise, push: k.push, from });
  }
  /** Harm out of a weapon's own nature, not from its edge: no guard and no shell helps against it, and only the Warden's seal does. */
  sear(t: Foe, n: number, at: Vec3): void { const s = this.sim; if (!t.alive || t.echo) return; if (t instanceof Warden) n = t.take(s, n, 0, 0, null, s.hero.p).dmg; if (t.caught) n = Math.min(n, t.hp - 1); if (n < 0.3) return; t.hp -= n; s.stats.damage += n; t.sting = Math.max(t.sting, 0.2); s.damageText(at, n, false, false); if (t.hp <= 0) { t.hp = 0; s.slay(t); } }
  /** Claws in somebody's back. */
  rend(src: Actor, t: Foe, k: AttackDef, a: Action): void { const y = t.yaw + Math.PI; this.apply(src, t, k, this.scale(src, k, a), a, { x: t.p.x + Math.sin(y) * 2, y: t.p.y, z: t.p.z + Math.cos(y) * 2 }); }
  private contact(src: Actor, t: Actor, k: AttackDef): Vec3 { const y = yawTo(t.p, src.p), r = t.radius * 0.8; return { x: t.p.x + Math.sin(y) * r, y: k.anim === 'rage' ? src.p.y + 0.35 : k.anim === 'maul' ? src.p.y + 1.1 : t instanceof Warden ? (k.proj ? t.p.y + 2.6 : src.p.y + 1.2) : t.p.y + t.height * 0.6, z: t.p.z + Math.cos(y) * r }; }

  /** Damage to the player's party, with guards, dodges and downed states. */
  hurt(t: Actor, dmg: number, src: Actor | null, o: HitOpts = {}): void {
    const s = this.sim; if (!t.alive || s.cine || s.god) return;
    if (t.iframes > 0 && !o.env) { if (t === s.actor) s.fx('dodge', t.chest(), 0.6); s.training.dodged(t, src); if (t instanceof Hero && src) t.slipped(s); return; }
    const from = o.from ?? src?.p ?? t.p, yaw = yawTo(t.p, from); let poise = o.poise ?? 10;
    if (t instanceof Companion && !o.env && t.slips(s, from)) { s.fx('dodge', t.chest(), 0.7); s.sfx('foe_miss', t.p, 0.5); return; }
    dmg *= s.difficulty; if (t !== s.actor && !o.env) dmg *= 0.42;
    if (t instanceof Hero) {
      const g = t.def.guard;
      if (t.guarding && g.kind !== 'veil' && !o.env && Math.abs(angDiff(yaw, t.yaw)) * 57.3 < g.arc / 2) { s.training.stopped(t, src);
        if (g.kind === 'parry' && t.guardT < 0.22 && src && !(src instanceof Warden)) { s.sfx('parry', t.p, 1); s.fx('parry', { x: t.p.x + Math.sin(yaw) * 0.6, y: t.p.y + 1.3, z: t.p.z + Math.cos(yaw) * 0.6 }, 1.2); s.emit({ t: 'hitstop', time: 0.09 }); if (src instanceof Foe && dist(src.p, t.p) < 4) (src as Foe & { reel?: (n: number) => void }).reel?.(1.9); t.focusMeter += 2; t.held(clamp(Math.sin(angDiff(yaw, t.yaw)) * 1.6, -1, 1), true); return; }
        t.spend(dmg * (g.kind === 'shield' ? 0.45 : 0.75), 0.6); s.sfx('block_' + g.kind, t.p, 0.9); s.fx('block', { x: t.p.x + Math.sin(yaw) * 0.6, y: t.p.y + 1.2, z: t.p.z + Math.cos(yaw) * 0.6 }, 1, g.kind);
        t.push.x -= Math.sin(yaw) * (o.push ?? 2) * 0.4; t.push.z -= Math.cos(yaw) * (o.push ?? 2) * 0.4;
        if (t.exhausted) { t.stagger = 0.9; t.guarding = false; t.begin('stagger', 0.9); s.sfx('guard_break', t.p, 1); } dmg *= 1 - g.block; poise = 0; if (!t.exhausted && t === s.actor) s.hint('counter'); if (!t.exhausted) t.held(clamp(Math.sin(angDiff(yaw, t.yaw)) * 1.6, -1, 1), false);
      }
      dmg *= 1 - t.def.armor - s.bonus('armor');
    } else if (t instanceof Companion) { if (!o.env) dmg *= 1 - (t.def.hardy?.hide ?? 0); if (t.action?.name === 'brace') { dmg *= 0.25; poise = 0; } }
    if (src instanceof Foe && src.echo) { if (poise > 0) { t.push.x -= Math.sin(yaw) * 1.6; t.push.z -= Math.cos(yaw) * 1.6; s.training.touched(t); } return; }
    if (dmg < 0.5) return;
    t.hp -= dmg; t.hurt = 0; t.sting = 1; s.fx('hurt', { x: t.p.x, y: t.p.y + t.height * 0.6, z: t.p.z }, 1); s.sfx(t instanceof Hero ? 'hero_hurt' : 'companion_hurt', t.p, 0.8);
    if (t === s.actor) { s.emit({ t: 'rumble', strong: 0.6, weak: 0.5, time: 0.2 }); s.emit({ t: 'shake', amt: clamp(dmg / 45, 0.15, 0.6) }); s.stats.hurt += dmg; }
    if (!o.env) { t.push.x -= Math.sin(yaw) * (o.push ?? 2); t.push.z -= Math.cos(yaw) * (o.push ?? 2); }
    if (t.hp <= 0) { t.hp = 0; s.downed(t); return; }
    const aid = t.action?.name === 'kneel_aid' || t.action?.name === 'nuzzle', lim = (t instanceof Hero ? t.def.poise : (t as Companion).def.hardy?.poise ?? 14) * (aid ? 2 : 1); /* whoever is helping the other up grits their teeth: an arrow does not stop them */ if (poise > lim && !(t.action?.atk && t.phase >= 1 && t.phase < 2)) { const big = poise > lim * 1.8; t.stagger = big ? 0.75 : 0.34; t.begin(big ? (t instanceof Hero && Math.random() < 0.5 ? 'stagger2' : 'stagger') : 'hit', t.stagger); }
    s.enterCombat();
  }
  blast(src: Actor, at: Vec3, k: AttackDef, a: Action | null): void {
    const s = this.sim; s.fx(k.sfx === 'stalker_shriek' ? 'shriek' : src.foe ? 'slam' : k.anim === 'cast' && !k.proj ? 'quake' : k.sfx === 'barrier_burst' ? 'barrier_burst' : 'slam', at, (k.blast ?? 2) / 2.4); if (k.shake) s.emit({ t: 'shake', amt: k.shake * 0.7, x: at.x, y: at.y, z: at.z });
    for (const t of this.targets(src)) { if (!t.alive || a?.hits.has(t)) continue; if (distXZ(t.p, at) - t.radius > k.blast! || Math.abs(t.p.y - at.y) > 2.6) continue; if (!s.phys.sees({ x: at.x, y: at.y + 0.9, z: at.z }, t.chest())) continue; a?.hits.add(t); if (this.missed(t, k)) continue; this.apply(src, t, k, this.scale(src, k, a), a, at); }
  }
  shoot(src: Actor, k: AttackDef, a: Action): void {
    const s = this.sim, n = k.count ?? 1, aim = a.aimed && src === s.actor ? s.aim : null, tgt = src.foe ? (src as Foe).target : aim ? aim.foe : s.foeById(s.assistId);
    const o = { x: src.p.x + a.dirX * 0.55, y: src.p.y + src.height * 0.74, z: src.p.z + a.dirZ * 0.55 };
    // keep the muzzle out of walls
    if (!s.phys.sees(src.chest(), o)) { o.x = src.p.x; o.z = src.p.z; }
    let yaw = Math.atan2(a.dirX, a.dirZ), pitch = src.foe ? 0 : a.aimY; const sp = (k.speed ?? 20) * (1 + (a.drawn ?? 0) * 0.35), g = k.proj === 'arrow' ? 3 : k.proj === 'knife' ? 4 : k.proj === 'shard' ? 5 : k.proj === 'pot' ? 11 : k.proj === 'greatarrow' ? 2 : k.proj === 'axe' ? 5 : 0; if (k.proj === 'rift') { this.projectiles.push({ id: this.pid++, kind: 'rift', p: { x: src.p.x + a.dirX * 0.9, y: src.p.y, z: src.p.z + a.dirZ * 0.9 }, prev: { ...src.p }, v: { x: a.dirX * k.speed!, y: 0, z: a.dirZ * k.speed! }, owner: src, k, mult: 1, life: 1.05, g: 0, home: null, hits: new Set(), dead: 0, gone: 0 }); return; }
    if (aim) { // to the very spot, allowing for the drop, and for most of the way a creature gets meanwhile
      const t = Math.hypot(aim.x - o.x, aim.y - o.y, aim.z - o.z) / sp, v = aim.foe?.vel, X = aim.x + (v ? v.x * t * 0.8 : 0) - o.x, Z = aim.z + (v ? v.z * t * 0.8 : 0) - o.z, d = Math.hypot(X, Z); if (d > 0.4) { yaw = Math.atan2(X, Z); pitch = Math.atan2(aim.y - o.y + 0.5 * g * t * t, d); }
    } else if (tgt?.alive) { const c = tgt instanceof Warden ? { x: tgt.p.x, y: tgt.p.y + 3, z: tgt.p.z } : tgt.chest(), d = Math.hypot(c.x - o.x, c.z - o.z), t = d / sp, lead = src.foe ? 0.35 : 0.75; const X = c.x + tgt.vel.x * t * lead, Z = c.z + tgt.vel.z * t * lead; if (!src.foe || d < (k.proj === 'arrow' || k.proj === 'greatarrow' ? 24 : 14)) { if (!src.foe) yaw = Math.atan2(X - o.x, Z - o.z); pitch = Math.atan2(c.y - o.y + 0.5 * g * t * t, Math.max(d, 0.5)); } }
    for (let i = 0; i < n; i++) {
      const y = yaw + (n > 1 ? (i - (n - 1) / 2) * (k.spread ?? 0.1) : 0), c = Math.cos(pitch);
      this.projectiles.push({ id: this.pid++, kind: k.proj!, p: { ...o }, prev: { ...o }, v: { x: Math.sin(y) * c * sp, y: Math.sin(pitch) * sp, z: Math.cos(y) * c * sp }, owner: src, k, mult: a.mult ?? 1, life: k.proj === 'shield' ? 0.5 + 0.35 * (a.drawn ?? 0) : 2.4, g, home: k.proj === 'bolt' || k.proj === 'ember' ? tgt ?? null : null, hits: new Set(), dead: 0, full: a.drawn === 1, aimed: !!aim, up: aim?.foe ? aim.y - aim.foe.p.y : undefined });
    }
  }
  /** Runs along the floor, up and down with it, and throws it up in spikes. Whoever has both feet off the ground, or is already past, is none the worse for it. */
  private rift(q: Projectile, dt: number): void {
    const s = this.sim; copy(q.prev, q.p); if (q.dead > 0) { q.dead += dt; return; } q.life -= dt; const sp = Math.hypot(q.v.x, q.v.z), dx = q.v.x / sp, dz = q.v.z / sp, l = sp * dt, wall = s.phys.cast(q.p.x, q.p.y + 0.45, q.p.z, dx, 0, dz, l + 0.2), x = q.p.x + dx * l, z = q.p.z + dz * l, y = s.phys.ground(x, q.p.y, z, 0.6, 0.9);
    if (q.life <= 0 || wall >= 0 || !Number.isFinite(y)) { q.dead = 0.01; if (wall >= 0) s.fx('crystal', { x: q.p.x, y: q.p.y + 0.4, z: q.p.z }, 1); return; } q.p.x = x; q.p.y = y; q.p.z = z; q.gone! += l;
    if (q.gone! > 0.62) { q.gone = 0; const w = (Math.random() - 0.5) * 0.5; s.emit({ t: 'fx', id: 'rift', x: x - dz * w, y, z: z + dx * w, dx, dy: 0, dz, s: 0.75 + Math.random() * 0.45, kind: String(q.owner.extra.guise ?? 0) }); if (Math.random() < 0.5) s.sfx('crystal_crack', q.p, 0.4); }
    const fake = { mult: q.mult, hits: q.hits } as unknown as Action; for (const t of this.targets(q.owner)) if (t.alive && !q.hits.has(t) && distXZ(t.p, q.p) < t.radius + 0.55 && t.p.y - y < 0.5 && t.p.y - y > -0.8) { q.hits.add(t); this.apply(q.owner, t, q.k, this.scale(q.owner, q.k, fake), fake, { x: q.p.x - dx, y, z: q.p.z - dz }); }
  }
  /** Whether somebody's shield is in the air. */
  away(a: Actor): boolean { return this.projectiles.some((q) => q.kind === 'shield' && q.owner === a); }
  /** A thrown shield turns round when it has struck something or has gone far enough, and flies straight back to his arm. */
  private home(q: Projectile, dt: number): void {
    const s = this.sim, a = q.owner, c = a.chest(), dx = c.x - q.p.x, dy = c.y - q.p.y, dz = c.z - q.p.z, l = Math.hypot(dx, dy, dz) || 1, sp = Math.min(24, 9 + (q.life += dt) * 60); copy(q.prev, q.p);
    if (l < 0.6 + sp * dt || q.life > 3) { q.dead = 1; if (a.alive) { s.sfx('block_shield', a.p, 0.35); if (a === s.actor) s.emit({ t: 'rumble', strong: 0.15, weak: 0.25, time: 0.08 }); } return; }
    q.v.x = (dx / l) * sp; q.v.y = (dy / l) * sp; q.v.z = (dz / l) * sp; q.p.x += q.v.x * dt; q.p.y += q.v.y * dt; q.p.z += q.v.z * dt;
  }
  /** An axe that has struck somebody: off them, and to the floor. */
  private drop(q: Projectile, dx: number, dz: number): void { q.dead = 0; q.rest = -1; q.v.x = -dx * 1.6; q.v.y = 2.2; q.v.z = -dz * 1.6; q.g = 13; }
  private lie(q: Projectile, dt: number): void {
    const s = this.sim; copy(q.prev, q.p); if (q.dead > 0) { q.dead += dt; return; } if (q.rest! >= 0) { q.rest! += dt; if (!q.owner.alive && q.rest! > 14) q.dead = 0.01; return; }
    if (q.v.y < -40) { q.dead = 0.01; return; } q.v.y -= q.g * dt; const sp = Math.hypot(q.v.x, q.v.y, q.v.z) || 1, l = sp * dt, w = s.phys.cast(q.p.x, q.p.y, q.p.z, q.v.x / sp, q.v.y / sp, q.v.z / sp, l + 0.06);
    if (w >= 0 && q.v.y < 0 && s.phys.cast(q.p.x, q.p.y, q.p.z, 0, -1, 0, 0.4) >= 0) { q.rest = 0; q.flat = true; q.v.y = -1; s.sfx('axe_wall', q.p, 0.5); return; } if (w >= 0) { q.v.x *= -0.3; q.v.z *= -0.3; return; } q.p.x += q.v.x * dt; q.p.y += q.v.y * dt; q.p.z += q.v.z * dt;
  }
  update(dt: number): void {
    const s = this.sim;
    for (const q of this.projectiles) {
      if (q.back) { this.home(q, dt); continue; } if (q.kind === 'rift') { this.rift(q, dt); continue; } if (q.rest !== undefined) { this.lie(q, dt); continue; }
      copy(q.prev, q.p); if (q.dead > 0) { q.dead += dt; continue; } q.life -= dt; if (q.life <= 0) { if (q.kind === 'shield') { q.back = true; q.life = 0; } else q.dead = 0.01; continue; }
      if (q.home?.alive) { const c = q.up !== undefined ? { x: q.home.p.x, y: q.home.p.y + q.up, z: q.home.p.z } : q.home instanceof Warden ? { x: q.home.p.x, y: q.home.p.y + 3, z: q.home.p.z } : q.home.chest(), sp = Math.hypot(q.v.x, q.v.y, q.v.z), dx = c.x - q.p.x, dy = c.y - q.p.y, dz = c.z - q.p.z, l = Math.hypot(dx, dy, dz) || 1, r = Math.min(1, dt * 5); q.v.x += ((dx / l) * sp - q.v.x) * r; q.v.y += ((dy / l) * sp - q.v.y) * r; q.v.z += ((dz / l) * sp - q.v.z) * r; }
      q.v.y -= q.g * dt; const sp = Math.hypot(q.v.x, q.v.y, q.v.z), step = sp * dt, dx = q.v.x / sp, dy = q.v.y / sp, dz = q.v.z / sp, wall = s.phys.cast(q.p.x, q.p.y, q.p.z, dx, dy, dz, step + 0.05); const reach = wall >= 0 ? wall : step;
      let hit: Actor | null = null, hd = reach;
      for (const t of this.targets(q.owner)) { if (!t.alive || q.hits.has(t)) continue; const R = t.radius + (q.kind === 'ember' ? 0.3 : 0.16), cx = t.p.x - q.p.x, cz = t.p.z - q.p.z, along = clamp(cx * dx + cz * dz, 0, reach); const ex = q.p.x + dx * along - t.p.x, ez = q.p.z + dz * along - t.p.z, ey = q.p.y + dy * along; if (ex * ex + ez * ez < R * R && ey > t.p.y - 0.1 && ey < t.p.y + t.height + 0.15 && along <= hd) { hit = t; hd = along; } }
      q.p.x += dx * (hit ? hd : reach); q.p.y += dy * (hit ? hd : reach); q.p.z += dz * (hit ? hd : reach);
      if (hit || wall >= 0) {
        const src = q.owner, fake = { mult: q.mult, hits: q.hits, drawn: q.full ? 1 : 0 } as unknown as Action;
        if (q.k.blast) { s.sfx('ember_burst', q.p, 1); s.fx('ember_burst', q.p, 1.4); this.blast(src, { x: q.p.x, y: q.p.y - 0.8, z: q.p.z }, q.k, fake); q.dead = 0.01; }
        else if (hit && this.missed(hit, q.k)) { q.hits.add(hit); }
        else if (hit) { q.hits.add(hit); fake.head = !!q.aimed && hit instanceof Enemy && q.p.y > hit.p.y + hit.height * 0.76; if (fake.head) fake.mult = q.mult * 1.5; if (src === s.actor && hit instanceof Foe) { s.mark.t = 0.28; s.mark.crit = fake.head; } this.apply(src, hit, q.k, this.scale(src, q.k, fake), fake, src.p); q.dead = 0.01; if (q.kind === 'bolt') s.fx('bolt_hit', q.p, 0.7); else if (q.kind === 'spit') s.fx('spit_hit', q.p, 0.9); else if (q.kind === 'axe') this.drop(q, dx, dz); }
        else if (q.kind === 'axe') { s.fx('spark', q.p, 1); s.sfx('axe_wall', q.p, 0.9); s.noise(q.p, 8, src); q.rest = 0; q.flat = s.phys.cast(q.p.x - dx * 0.05, q.p.y - dy * 0.05 + 0.05, q.p.z - dz * 0.05, 0, -1, 0, 0.3) >= 0; }
        else { q.dead = 0.01; s.fx(q.kind === 'bolt' ? 'bolt_hit' : q.kind === 'spit' ? 'spit_hit' : 'spark', q.p, 0.5); if (q.kind !== 'shield') s.sfx(q.kind + '_wall', q.p, 0.5); s.noise(q.p, 6, src); if (q.kind === 'arrow' || q.kind === 'knife' || q.kind === 'greatarrow') s.emit({ t: 'fx', id: 'stuck_' + (q.kind === 'knife' ? 'knife' : 'arrow'), x: q.p.x, y: q.p.y, z: q.p.z, dx, dy, dz, kind: src.kind }); }
      }
    }
    for (const q of this.projectiles) if (q.kind === 'shield' && q.dead > 0 && !q.back) { q.dead = 0; q.back = true; q.life = 0; s.sfx('block_shield', q.p, 0.9); s.fx('spark', q.p, 0.8); }
    this.projectiles = this.projectiles.filter((q) => q.dead < 0.12);
  }
}
