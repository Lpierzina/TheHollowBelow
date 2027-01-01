import { FALLS, WATERS } from '../world/layout.ts';
import { DRIPS, landed, type Drip } from '../world/drips.ts';
import { LIFT } from '../world/entities.ts';
import { WHEEL } from '../world/mill.ts';
import { U } from '../render/lit.ts';
import { HEROES } from '../data/heroes.ts';
import { COMPANIONS } from '../data/companions.ts';
import type { HeroId } from '../world/entities.ts';
import type { SimEvent } from '../sim/events.ts';
import type { Sim } from '../sim/sim.ts';
import type { Stage } from '../render/stage.ts';
import type { Screen } from '../ui/types.ts';
import type { AudioEngine, AudioFrame } from '../audio/engine.ts';
import type { Settings } from './settings.ts';

type Loop = AudioFrame['loops'][number];
/** Fixed sources worth hearing from a distance. */
const STREAM = WATERS.flatMap((w) => (w.kind === 'stream' ? w.p : []));

const RACE = WATERS.find((w) => w.id === 'channel')!;

/** Turns game state into sound: one-shot events, looping sources near the listener, and the mood the score follows. */
export class Soundscape {
  private e: AudioEngine | null = null; private loaded: Promise<void> | null = null; private readonly f: AudioFrame = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: -1, region: 'stonehaven', scene: 'menu', combat: 0, boss: 0, cine: '', sensing: false, lowHp: 0, flying: 0, loops: [] }; private lamp = 0;
  constructor(private readonly read: (name: string) => Promise<ArrayBuffer>) {}
  load(): Promise<void> { return (this.loaded ??= (async () => { const m = await import('../audio/engine.ts'); this.e = new m.AudioEngine(this.read); if (this.v) this.volumes(this.v); await this.e.load(); })().catch((e: unknown) => { console.warn('sound is unavailable', e); })); }
  /** Waits for sound only briefly: a slow download should not hold up the game. */
  async ready(): Promise<void> { await Promise.race([this.load(), new Promise<void>((r) => setTimeout(r, 4000))]); }
  unlock(): void { void this.e?.unlock(); }
  private v: Settings['audio'] | null = null;
  volumes(v: Settings['audio']): void { this.v = v; this.e?.setVolumes({ master: v.master, music: v.music, sfx: v.sfx, ambience: v.ambience }); }
  setPaused(on: boolean): void { this.e?.setPaused(on); }
  readonly ui = (id: 'move' | 'confirm' | 'back' | 'tab' | 'open' | 'close' | 'error' | 'begin'): void => { this.e?.ui(id); };
  event(e: SimEvent): void {
    if (e.t === 'sfx') this.e?.sfx(e.id, { x: e.x, y: e.y, z: e.z, vol: e.vol, pitch: e.pitch });
    else if (e.t === 'quest') this.e?.stinger('quest'); else if (e.t === 'region') this.e?.stinger('region'); else if (e.t === 'gameover') this.e?.stinger('defeat'); else if (e.t === 'complete') this.e?.stinger('complete');
  }
  preview(h: HeroId, a: 'attack' | 'guard' | 'signature' | 'companion' | 'sense'): void { const d = HEROES[h], c = COMPANIONS[d.companion]; const id = a === 'attack' ? d.lights[0].sfx : a === 'signature' ? d.signature.sfx : a === 'companion' ? c.light.sfx : a === 'sense' ? c.distract.sfx : ''; if (id) this.e?.sfx(id, { vol: 0.6 }); }
  /** Drops are heard as they are seen to land, and only close by. */
  private race = 0; private readonly drops = new Map<Drip, number>();
  private drips(): void {
    const f = this.f; for (const d of DRIPS) { const l = Math.hypot(d.x - f.x, d.floor - f.y, d.z - f.z); if (l > 16) { this.drops.delete(d); continue; } const n = landed(d, U.uTime.value), was = this.drops.get(d); this.drops.set(d, n); if (was !== undefined && n === was + 1) this.e?.sfx(d.wet ? 'drip_water' : 'drip_stone', { x: d.x, y: d.floor, z: d.z, vol: 0.55 + 0.45 * Math.abs(Math.sin(n * 7.1 + d.off * 40)) }); }
  }
  private readonly heard = new Map<string, number>();
  /**
   * A fall sounds along its whole height, so the ear follows the nearest part of it. The big ones carry a roar a long way, all have
   * their own rush close by, and where the water strikes something there is the plunge. Rock between two regions swallows most of it.
   */
  private water(dt: number, sim: Sim, st: Stage, L: Loop[]): void {
    const p = this.f, all = FALLS.map((f) => {
      const on = !f.flag || sim.has(f.flag), want = on ? (f.region === sim.region.id ? 1 : 0.28) : 0, k = (this.heard.get(f.id) ?? want) + (want - (this.heard.get(f.id) ?? want)) * Math.min(1, dt * 1.6); this.heard.set(f.id, k);
      const a = (f.yaw * Math.PI) / 180, x = f.top[0] + Math.sin(a) * 1.4, z = f.top[2] + Math.cos(a) * 1.4, y = Math.min(f.top[1] - 1, Math.max(f.bottom + 0.5, p.y - 1)); return { f, x, y, z, k, d: Math.hypot(x - p.x, y - p.y, z - p.z) };
    }).filter((q) => q.k > 0.02 && q.d < 110).sort((a, b) => a.d - b.d);
    for (const q of all.slice(0, 3)) if (q.d < 48) L.push({ id: 'waterfall', x: q.x, y: q.y, z: q.z, vol: q.k * Math.min(1.1, 0.42 + q.f.w * 0.13) });
    const big = all.filter((q) => q.f.top[1] - q.f.bottom > 30).sort((a, b) => b.f.w / (b.d + 12) - a.f.w / (a.d + 12)); for (const q of big.slice(0, 2)) L.push({ id: 'waterfall_deep', x: q.x, y: q.y, z: q.z, vol: q.k * Math.min(1.1, 0.35 + q.f.w * 0.12) });
    let bd = 26, best = null; for (const h of st.world.water?.strikes ?? []) { const d = Math.hypot(h.x - p.x, h.y - p.y, h.z - p.z); if (d < bd) { bd = d; best = h; } } if (best) L.push({ id: 'waterfall_splash', x: best.x, y: best.y, z: best.z, vol: (this.heard.get(best.fall.id) ?? 0) * Math.min(1, 0.35 + best.v * 0.05) });
  }
  update(dt: number, mode: string, screen: Screen, sim: Sim | null, st: Stage): void {
    const f = this.f, L: Loop[] = (f.loops = []); f.scene = mode === 'play' ? (screen === 'summary' ? 'ending' : screen === 'play' ? 'play' : 'pause') : mode === 'hall' ? 'select' : 'menu'; if (mode === 'hall' || !sim || !st.rig) { f.combat = f.boss = f.lowHp = f.flying = 0; f.sensing = false; f.cine = ''; f.region = ''; this.e?.update(dt, f); return; }
    if (this.e) this.e.companion = sim.comp.def.id;
    const c = st.rig.cam, a = sim.actor, p = c.position, w = c.matrixWorld.elements; f.x = p.x; f.y = p.y; f.z = p.z; f.fx = -w[8]; f.fy = -w[9]; f.fz = -w[10]; f.region = sim.region.id; const quiet = screen !== 'play' && mode === 'play';
    f.combat = !quiet && sim.foesAware() ? 1 : 0; f.boss = sim.warden && !sim.warden.asleep && sim.warden.alive ? sim.warden.phase_ : 0; f.cine = sim.cine?.id ?? ''; f.sensing = sim.control === 'companion' && sim.comp.senseAmt > 0.4; f.lowHp = a.alive ? Math.max(0, 1 - a.hp / a.maxHp / 0.35) : 0; f.flying = sim.control === 'companion' && sim.comp.flying ? Math.min(1, sim.comp.speed / 9) : 0;
    const near = (id: string, x: number, y: number, z: number, vol: number, r: number): void => { const d = Math.hypot(x - p.x, y - p.y, z - p.z); if (d < r) L.push({ id, x, y, z, vol }); };
    let bs = 1e9, s = STREAM[0]; for (const q of STREAM) { const d = (q[0] - p.x) ** 2 + ((q[1] - p.y) * 1.5) ** 2 + (q[2] - p.z) ** 2; if (d < bs) { bs = d; s = q; } } near('water_stream', s[0], s[1], s[2], 0.75, 22); this.water(dt, sim, st, L); if (!quiet) this.drips();
    // the race sounds from the nearest reach of it, once the sluice is open
    { const [q0, , q2] = RACE.p, on = sim.has('ww_flow') ? 1 : 0; this.race += (on - this.race) * Math.min(1, dt * 0.5); if (this.race > 0.02) near('water_race', q0[0], q0[1], Math.max(q0[2], Math.min(q2[2], p.z)), 0.8 * this.race, 30); }
    let bd = 1e9, br: { p: { x: number; y: number; z: number }; cold: boolean } | null = null; for (const q of st.dyn.fireSpots()) { const d = q.p.distanceToSquared(p); if (d < bd) { bd = d; br = q; } } if (br) near(br.cold ? 'brazier' : 'campfire', br.p.x, br.p.y, br.p.z, 0.7, 18);
    near('forge', 21, 1.4, 47.6, 0.6, 20); if (sim.has('ww_brake') && sim.has('ww_flow')) near('water_wheel', WHEEL.x, WHEEL.y + WHEEL.level + 0.6, WHEEL.z, 0.95, 34); if (sim.has('ww_power')) near('gears', -14, -24, -103, 0.7, 28); if (sim.liftMoving) near('lift_motor', LIFT.x, sim.liftY + 2, LIFT.z, 1, 40); if (sim.region.id === 'grotto' || sim.region.id === 'den') L.push({ id: 'crystal_hum', x: p.x, y: p.y, z: p.z - 4, vol: 0.35 });
    if (sim.digging) near(sim.comp.def.id === 'bristle' ? 'digging_badger' : 'digging', sim.comp.p.x, sim.comp.p.y + 0.2, sim.comp.p.z, 0.9, 30);
    near('seal_hum', -52, -30, -247, sim.has('seal_seen') ? 1 : 0.5, 46); if (sim.region.id === 'chasm') L.push({ id: 'wind_chasm', x: -80, y: -26, z: -126, vol: 0.8 }); if (sim.warden && sim.warden.beamLen > 0) near('warden_beam', sim.warden.p.x, sim.warden.p.y + 2.6, sim.warden.p.z, 1, 60); if (sim.warden?.alive && !sim.warden.asleep) near('warden_core', sim.warden.p.x, sim.warden.p.y + 3, sim.warden.p.z, sim.warden.exposed > 0 ? 1.1 : 0.45 + 0.2 * sim.warden.phase_, 42); if (sim.digging) L.push({ id: 'digging', x: a.p.x, y: a.p.y, z: a.p.z, vol: 0.8 });
    if (sim.lantern) { this.lamp = 0.18; L.push({ id: 'lamp', x: sim.hero.p.x, y: sim.hero.p.y + 1, z: sim.hero.p.z, vol: this.lamp }); } this.e?.update(dt, f);
  }
}
