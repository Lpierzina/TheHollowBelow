import { ENEMIES } from '../data/enemies.ts';
import { AMBUSHES, SPAWNS, type AmbushDef, type EnemyKind, type Spawn, type WaveDef } from '../world/entities.ts';
import { Archer } from './archer.ts';
import { Enemy } from './enemy.ts';
import { angDiff, dist, distXZ, yawTo, type Vec3 } from './math.ts';
import { Orc } from './orc.ts';
import type { Physics } from './physics.ts';
import { Raider } from './raider.ts';
import type { Sim } from './sim.ts';
import { Champion, Longbow, PotHelm, Skullmother, Thornshot, Warbraid } from './warband.ts';

/** Whatever a place in the list of creatures calls for. */
export const hatch = (s: Spawn, phys: Physics): Enemy => new (BORN[s.kind] ?? Enemy)(s, phys);
const BORN: Partial<Record<EnemyKind, new (s: Spawn, phys: Physics) => Enemy>> = { goblin: Archer, raider: Raider, orc: Orc, thornshot: Thornshot, pothelm: PotHelm, warbraid: Warbraid, skullmother: Skullmother, champion: Champion, longbow: Longbow };

/** Seconds from the first sound of it to the first of them, and between two of them. */
export const WARN = 1.9, GAP = 0.34;
/** Seconds it takes to drop from overhead, and the most metres it drops. */
const FALL = 0.95, HIGH = 9;
/** Seconds somebody who is badly hurt gets to drink something first, and seconds out of the room after which the next wave gives up waiting. */
const REST = 9, GONE = 25;
/** Seconds after which those who fell in a room no longer count as the first of an ambush, for how long all has to be quiet before the next wave, and how long a beaten ambush keeps away. */
const FRESH = 200, LULL = 1.6, AWAY = 900;
/** They are in a hurry, and fewer things were eaten that day: what is left of their strength. */
const HP: Record<EnemyKind, number> = { skitterer: 0.75, goblin: 0.8, raider: 0.75, stalker: 0.65, crawler: 0.6, orc: 0.55, longbow: 0.6, thornshot: 0.75, pothelm: 0.75, warbraid: 0.58, skullmother: 0.6, champion: 0.65 };
/** Those that come down from above, and those the floor feels. */
const DROPS: EnemyKind[] = ['skitterer', 'raider', 'orc', 'pothelm', 'skullmother', 'champion'], heavy = (k: EnemyKind): boolean => !!ENEMIES[k].big;

/**
 * The first ones in a big room are not all there are. When most of them lie on the floor something stirs overhead or answers out of the dark, and a
 * moment later the next wave is there: the small ones and the raiders drop from the roof round the adventurer, everybody else comes running from where
 * nobody could see them. Deeper down a third wave follows. Each ambush is sprung once; it stays away as long as the rest of the room would.
 */
export class Ambush {
  /** The one going on, and which of its waves is due. */ on: AmbushDef | null = null; wave = 0; private stage: 'warn' | 'pour' | 'fight' | 'lull' = 'warn'; private t = 0; private left: EnemyKind[] = []; private of = 0; private n = 0; private look = 0; private turn = 0; private tries = 0; private gone = 0;
  get alive(): number { return this.mob.filter((f) => f.alive).length; }
  private mob: Enemy[] = [];

  private inside(d: AmbushDef, p: Vec3): boolean { const b = d.box; return p.x > b[0] && p.y > b[1] && p.z > b[2] && p.x < b[3] && p.y < b[4] && p.z < b[5]; }
  private busy(sim: Sim): boolean { return !!sim.cine || !!sim.dialogue || sim.inputLocked || !sim.hero.alive || sim.comp.mode === 'downed' || !!sim.warden?.engaged; }
  /** Whether enough of those who belong to the room have just been beaten. */
  private ripe(sim: Sim, d: AmbushDef): boolean {
    if ((d.need ?? []).some((f) => !sim.has(f)) || (d.not ?? []).some((f) => sim.has(f))) return false; const at = sim.fallen(d.id); if (at !== undefined) { if (sim.time - at > AWAY) sim.forget(d.id); return false; }
    let n = 0; for (const s of SPAWNS) if (d.groups.includes(s.group)) { const t = sim.fallen(s.id); if (t !== undefined && sim.time - t < FRESH) n++; } return n >= d.fell;
  }
  update(sim: Sim, dt: number): void {
    const d = this.on;
    if (!d) {
      if ((this.look -= dt) > 0) return; this.look = 0.5; if (this.busy(sim)) return;
      for (const a of AMBUSHES) if (this.inside(a, sim.hero.p) && this.ripe(sim, a) && this.crowd(sim) <= 2) { this.on = a; this.wave = 0; this.mob = []; sim.note(a.id); this.stage = 'lull'; this.t = LULL; break; } return;
    }
    this.t -= dt; const w = d.waves[this.wave]; if (sim.defeatT > 0 || (this.stage !== 'lull' && !this.inside(d, sim.hero.p) && !this.alive && !this.left.length)) { this.end(); return; }
    switch (this.stage) {
      case 'lull': // a breath, and not while somebody lies on the floor or has something to listen to
        if (!this.inside(d, sim.hero.p)) { if ((this.gone += dt) > GONE) this.end(); return; } this.gone = 0; if (this.t > 0 || this.busy(sim)) { if (this.t < -150) this.end(); return; } if (sim.hero.hp < sim.hero.maxHp * 0.45 && this.t > -REST) return; if ((w.need ?? []).some((f) => !sim.has(f)) || this.crowd(sim) > 2) return;
        this.stage = 'warn'; this.t = WARN; this.warn(sim, w); return;
      case 'warn': if (this.t > 0) return; this.stage = 'pour'; this.left = [...w.who]; this.tries = 0; this.of = w.who.length; this.turn = Math.random() * 6.28; this.t = 0; return;
      case 'pour': if (this.t > 0) return; this.t = GAP; this.come(sim, this.left.shift()!, this.of - this.left.length - 1); if (!this.left.length) this.stage = 'fight'; return;
      case 'fight': {
        const last = this.wave === d.waves.length - 1; for (const f of this.mob) if (f.alive && Math.min(distXZ(f.p, sim.hero.p), distXZ(f.p, sim.comp.p)) > 46) { f.dispose(); sim.foes.splice(sim.foes.indexOf(f), 1); f.hp = 0; f.mode = 'dead'; }
        if (this.alive > (last ? 0 : 1)) return; if (!last) { this.wave++; this.stage = 'lull'; this.t = LULL + 1; return; }
        sim.emit({ t: 'toast', text: 'Ambush beaten', sub: d.waves.length > 1 ? 'That was the last of them' : undefined }); sim.give('draught', 1); sim.addXp(20 * d.waves.length); sim.requestSave(true); this.end();
      }
    }
  }
  /** Nothing of it is left. Whoever is still about carries on alone. */
  end(): void { this.on = null; this.mob = []; this.left = []; this.wave = 0; this.look = 2; }
  /** How many are at them already. */
  private crowd(sim: Sim): number { let n = 0; for (const f of sim.foes) if (f.alive && f.engaged && !f.echo && distXZ(f.p, sim.hero.p) < 22) n++; return n; }

  private warn(sim: Sim, w: WaveDef): void {
    const h = sim.hero.p, up = w.who.includes('skitterer'); sim.sfx(up ? 'swarm_stir' : 'goblin_signal', { x: h.x, y: h.y + 6, z: h.z }, 1); if (w.bark) sim.story.bark(w.bark); sim.emit({ t: 'shake', amt: w.who.some(heavy) ? 0.45 : 0.2 }); if (w.who.includes('orc')) sim.sfx('orc_alert', { x: h.x + 8, y: h.y + 1, z: h.z }, 1);
    for (let i = 0; i < 6; i++) { const a = i * 1.047; sim.fx('dust', { x: h.x + Math.sin(a) * 4.5, y: h.y + 3 + (i % 3), z: h.z + Math.cos(a) * 4.5 }, 0.8); }
  }
  private come(sim: Sim, kind: EnemyKind, i: number): void {
    const roof = DROPS.includes(kind), at = (roof && this.under(sim, kind, i)) || null, p = at?.to ?? this.dark(sim, kind); if (!p) { if (this.tries++ < 12) this.left.push(kind); return; } // no room just now: somebody else first
    const f = hatch({ id: `wave_${this.on!.id}_${this.n++}`, kind, p: [p.x, p.y, p.z], group: 'wave', guise: this.n % (kind === 'orc' ? 2 : 3) }, sim.phys); f.band = 'wave'; f.hp = f.maxHp = Math.round(f.maxHp * HP[kind]); f.yaw = f.prevYaw = yawTo(p, sim.hero.p); this.mob.push(f); sim.foes.push(f);
    if (at) { f.hold = FALL + 0.9 + i * 0.35; f.body.teleport(at.from.x, at.from.y, at.from.z); f.prev.x = f.p.x; f.prev.y = f.p.y; f.prev.z = f.p.z; f.descend(p, 0, FALL, 0.01); } else { f.hold = 0.8; f.alarm(sim, sim.hero, false); }
  }
  /** A place on the floor a few metres from the adventurer with enough height above it to drop from. */
  private under(sim: Sim, kind: EnemyKind, i: number): { from: Vec3; to: Vec3 } | null {
    const h = sim.hero.p, nav = kind === 'skitterer' ? 'small' as const : 'human' as const; for (let k = 0; k < 24; k++) {
      const a = this.turn + (i / this.of) * 6.283 + (k & 1 ? 1 : -1) * k * 0.16, r = (heavy(kind) ? 6 : 4.6) + Math.random() * 2.4 - (k > 12 ? 1 : 0), q = sim.nav.nearest(nav, { x: h.x + Math.sin(a) * r, y: h.y, z: h.z + Math.cos(a) * r }, 0.6); if (!q || Math.abs(q.y - h.y) > 1.2 || distXZ(q, h) < 2.6 || !this.inside(this.on!, { x: q.x, y: q.y + 0.5, z: q.z })) continue;
      if (this.mob.some((f) => f.alive && f.arriving && distXZ(f.home, q) < 1.3) || !sim.nav.path(nav, q, h).complete) continue; const up = sim.phys.cast(q.x, q.y + 0.6, q.z, 0, 1, 0, HIGH + 2), high = Math.min(HIGH, (up < 0 ? HIGH + 2 : up + 0.6) - 1.6); if (high < 3) continue;
      return { to: q, from: { x: q.x + (Math.random() - 0.5) * 0.6, y: q.y + high, z: q.z + (Math.random() - 0.5) * 0.6 } };
    }
    return null;
  }
  /** Somewhere near by that neither of them can see, or at least behind the player's back. */
  private dark(sim: Sim, kind: EnemyKind): Vec3 | null {
    const nav = 'human' as const, h = sim.hero, a0 = Math.random() * 6.28; let best: Vec3 | null = null, bs = 1e9;
    for (let k = 0; k < 46; k++) {
      const r = 7 + 10 * Math.sqrt((k + 0.5) / 46), a = a0 + k * 2.39996, q = sim.nav.nearest(nav, { x: h.p.x + Math.cos(a) * r, y: h.p.y, z: h.p.z + Math.sin(a) * r }, 1); if (!q || distXZ(q, h.p) < 6.5 || !this.inside(this.on!, { x: q.x, y: q.y + 0.5, z: q.z }) || this.mob.some((f) => f.alive && dist(f.p, q) < 1.6)) continue;
      const head = { x: q.x, y: q.y + 1.2, z: q.z }, seen = sim.party.some((m) => sim.phys.sees({ x: m.p.x, y: m.p.y + m.height * 0.9, z: m.p.z }, head)), behind = Math.abs(angDiff(yawTo(sim.actor.p, q), sim.camYaw)) > 1.7, s = (seen ? (behind ? 30 : 60) - distXZ(q, h.p) : 0) + Math.abs(distXZ(q, h.p) - (kind === 'longbow' || kind === 'warbraid' ? 16 : 10)) * 0.5; if (s >= bs || !sim.nav.path(nav, q, h.p).complete) continue; bs = s; best = q;
    }
    return best;
  }
}
