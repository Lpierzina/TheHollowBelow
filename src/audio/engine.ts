import { Bank } from './bank.ts';
import { Director } from './director.ts';
import { Reverb } from './rooms.ts';
import { MOODS, NOWHERE, SCENERY, SPECIES, TELLS, type LoopDef, type Mood, type ShotDef } from './tables.ts';

export interface AudioVolumes { master: number; music: number; sfx: number; ambience: number } // 0..1
export interface AudioFrame {
  x: number; y: number; z: number; fx: number; fy: number; fz: number; // listener position and forward
  region: string; scene: 'menu' | 'select' | 'play' | 'pause' | 'ending';
  combat: number; /** 0 none, 1..3 Warden phase. */ boss: number; cine: string; sensing: boolean; lowHp: number; /** Raven airspeed 0..1. */ flying: number;
  loops: { id: string; x: number; y: number; z: number; vol: number }[];
}
export interface SfxOptions { x?: number; y?: number; z?: number; vol?: number; pitch?: number }
type Ui = 'move' | 'confirm' | 'back' | 'tab' | 'open' | 'close' | 'error' | 'begin';
type Sting = 'quest' | 'secret' | 'level' | 'region' | 'defeat' | 'victory' | 'complete';

interface Voice { id: string; src: AudioBufferSourceNode; lp: BiquadFilterNode; dry: GainNode; wet: GainNode; pan: StereoPannerNode; x: number; y: number; z: number; flat: boolean; ref: number; far: number; base: number; send: number; prio: number; heard: number; dying: boolean }
interface Bed { src: AudioBufferSourceNode; g: GainNode; gone: boolean }
type Bus = 'sfx' | 'amb' | 'head';

/** Sources sounding at once, counting positional loops and beds but not the score. */
export const MAX_VOICES = 40;
export const MAX_LOOPS = 8;
/** The camera hangs behind the hero; that much distance costs nothing. */
const CLOSE = 3.5;
const TRIM = { sfx: 1, amb: 1.7, head: 1, music: 1 };
const curve = (v: number): number => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0)) ** 1.5;
const db = (v: number): number => 10 ** (v / 20);
/** Throats that are like somebody else's, only bigger or smaller, and things that sound like other things. */
const VOICES: Record<string, [string, number]> = { raider: ['goblin', 0.82], thornshot: ['goblin', 1.26], pothelm: ['goblin', 1.1], warbraid: ['orc', 1.2], longbow: ['orc', 1.08], skullmother: ['orc', 1.38], champion: ['orc', 1.28] };
const LIKE: Record<string, [string, number]> = { stalker_shriek: ['stalker_alert', 0.74], warbraid_shoot: ['goblin_shoot', 0.66], longbow_shoot: ['goblin_shoot', 0.58], pot_ring: ['clang', 1.16], axe_wall: ['knife_wall', 0.62], greatarrow_wall: ['arrow_wall', 0.74] };
/** What to play for a sound that has no recording of its own, and how much higher. */
export const borrowed = (id: string): readonly [string, number] | null => { if (LIKE[id]) return LIKE[id]; const cut = id.indexOf('_'), v = cut > 0 ? VOICES[id.slice(0, cut)] : undefined; return v ? [v[0] + id.slice(cut), v[1]] : null; };
const DEV = import.meta.env?.DEV ?? false;

/** Plays the whole soundtrack. If anything about audio is missing or broken it stays silent instead of failing. */
export class AudioEngine {
  /** Who travels with the hero, so shared ids get that animal's voice. Learned from its calls if never set. */
  companion = '';
  private readonly bank: Bank; private vol: AudioVolumes = { master: 0.8, music: 0.6, sfx: 0.9, ambience: 0.7 }; private readonly told = new Set<string>(); private waking = 0; private hidden = false; private dead = false;
  private ctx: AudioContext | null = null; private out!: GainNode; private bus!: Record<Bus | 'music', GainNode>; private wetBus!: Record<'sfx' | 'amb', GainNode>; private world!: BiquadFilterNode; private worldGain!: GainNode; private room!: Reverb; private score!: Director;
  private readonly shots = new Set<Voice>(); private readonly loops = new Set<Voice>(); private readonly beds = new Map<string, Bed>(); private readonly head = new Map<string, { src: AudioBufferSourceNode; g: GainNode }>(); private readonly lastAt = new Map<string, number>(); private readonly lastVar = new Map<string, number>(); private spots: { id: string; mean: number; at: number }[] = []; private spotFor: Mood | null = null;
  private f: AudioFrame = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: -1, region: '', scene: 'menu', combat: 0, boss: 0, cine: '', sensing: false, lowHp: 0, flying: 0, loops: [] }; private rx = 1; private rz = 0; private tick = 0; private beat = 0; private now = 0;

  constructor(read: (name: string) => Promise<ArrayBuffer>) { this.bank = new Bank(read); }

  /** Resolves once effects, stingers and the title theme are ready; beds and the rest of the score keep arriving behind it. */
  async load(onProgress?: (f: number) => void): Promise<void> {
    try {
      if (typeof OfflineAudioContext === 'undefined') { onProgress?.(1); return; }
      await this.bank.open(); const files = this.bank.man!.files, of = (...k: string[]): string[] => Object.keys(files).filter((n) => k.includes(files[n].kind));
      await this.bank.fetch([...of('sfx', 'sting'), 'mus_menu'], true, onProgress); void this.bank.fetch(of('bed'), true).then(() => this.bank.fetch(of('music'), false)).catch(() => undefined);
    } catch (e) { this.warn('load', e); onProgress?.(1); }
  }

  /** Call from any user gesture, as often as you like. */
  async unlock(): Promise<void> {
    if (this.dead) return;
    try { if (!this.ctx) this.build(); const c = this.ctx!; if (c.state !== 'running' && !this.hidden) { this.waking = performance.now(); await c.resume(); } } catch (e) { this.warn('unlock', e); }
  }

  setVolumes(v: AudioVolumes): void { this.vol = { ...v }; this.guard(() => this.applyVolumes(0.05)); }

  sfx(id: string, o: SfxOptions = {}): void {
    this.guard(() => {
      const as = borrowed(id); if (as) { id = as[0]; o = { ...o, pitch: (o.pitch ?? 1) * as[1] }; }
      if (id === 'secret' || id === 'level') { this.score.stinger(id); return; } // these two are musical
      const cut = id.indexOf('_'), who = TELLS[id] ?? (cut > 0 ? id.slice(0, cut) : ''); if (this.f.scene === 'play' && SPECIES.includes(who)) this.companion = who;
      const all = this.bank.man?.sfx, key = this.companion && all?.[id + '_' + this.companion] ? id + '_' + this.companion : id, d = all?.[key]; if (!all) return; if (!d) { this.warn('no sound for ' + id); return; }
      this.play(key, d, o, id.startsWith('drip_') ? 'amb' : 'sfx'); if (d.prio >= 3) this.score.duck(0.55, 0.9);
    });
  }
  ui(id: Ui): void { this.guard(() => { const d = this.bank.man?.sfx['ui_' + id]; if (d) this.play('ui_' + id, d, {}, 'head'); else if (this.bank.man) this.warn('no sound for ui ' + id); }); }
  stinger(id: Sting): void { this.guard(() => { if (this.bank.man && !this.bank.man.stingers[id]) this.warn('no stinger ' + id); this.score.stinger(id); }); }

  update(dt: number, f: AudioFrame): void {
    this.guard(() => {
      const c = this.ctx!, now = (this.now = c.currentTime); this.f = { ...f, loops: f.loops }; const h = Math.hypot(f.fx, f.fz); if (h > 1e-4) { this.rx = -f.fz / h; this.rz = f.fx / h; }
      this.score.update(f); this.tick -= dt; if (this.tick > 0) return; this.tick = 0.033; // ears do not need sixty updates a second
      const play = f.scene === 'play' || f.scene === 'pause', mood = (play && MOODS[f.region]) || NOWHERE, low = play ? Math.min(1, Math.max(0, f.lowHp)) : 0;
      const cut = Math.min(f.sensing ? 850 : 2e4, f.scene === 'pause' ? 2200 : 2e4, 2e4 * (1 - low) ** 1.5 + 1900 * low); this.world.frequency.setTargetAtTime(cut, now, 0.12); this.worldGain.gain.setTargetAtTime((f.sensing ? 0.6 : 1) * (f.scene === 'pause' ? 0.5 : 1) * (1 - 0.25 * low), now, 0.15);
      this.room.set(mood.room); this.bedsFor(mood); this.spotsFor(mood, now); this.sources(f);
      this.inHead('sense_bed', f.sensing ? 1 : 0); this.inHead('wind_rush', play ? Math.min(1, Math.max(0, f.flying)) ** 1.6 : 0);
      if (low > 0.02 && f.scene === 'play' && now >= this.beat) { this.beat = now + 1.02 - 0.36 * low; const d = this.bank.man?.sfx.heartbeat; if (d) this.play('heartbeat', d, { vol: 0.35 + 0.65 * low }, 'head'); }
      for (const v of this.shots) if (!v.dying) this.place(v, 0.03); for (const v of this.loops) if (!v.dying) this.place(v, 0.12);
    });
  }

  /** Tab hidden: everything freezes where it is. */
  setPaused(p: boolean): void { this.hidden = p; const c = this.ctx; if (!c || this.dead) return; (p ? c.suspend() : c.resume()).catch(() => undefined); }

  dispose(): void { this.dead = true; this.bank.dispose(); const c = this.ctx; this.ctx = null; if (c) { try { this.score.stop(); for (const v of [...this.shots, ...this.loops]) v.src.stop(); } catch { /* going away regardless */ } c.close().catch(() => undefined); } this.shots.clear(); this.loops.clear(); this.beds.clear(); this.head.clear(); }

  /** For tests and the performance overlay. */
  stats(): { state: string; shots: number; loops: number; beds: number; music: string[]; companion: string } { return { state: this.ctx?.state ?? 'none', shots: this.shots.size, loops: this.loops.size, beds: this.beds.size, music: this.ctx ? this.score.playing() : [], companion: this.companion }; }

  // ------------------------------------------------------------------------------------------------------------------
  private build(): void {
    const C = window.AudioContext; if (!C) throw new Error('no Web Audio');
    // The shortest possible buffer runs dry when the machine is busy drawing, and every gap is a crackle. 40 ms is still well under what a hand notices.
    const c = new C({ latencyHint: 0.04 }), gain = (to: AudioNode, v = 1): GainNode => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    // Safety: a compressor for the big moments, then a curve that cannot pass 0.96. By the spec's own formula these settings add 6.3 dB of make-up.
    const top = c.createWaveShaper(), n = 4097, k = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 4 - 2, a = Math.abs(x); k[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.26 * Math.tanh((a - 0.7) / 0.26)); } top.curve = k; const half = c.createGain(); half.gain.value = 0.5; half.connect(top).connect(c.destination);
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -12; comp.knee.value = 0; comp.ratio.value = 8; comp.attack.value = 0.004; comp.release.value = 0.22; comp.connect(half); this.out = gain(comp, 0);
    this.worldGain = gain(this.out); this.world = c.createBiquadFilter(); this.world.type = 'lowpass'; this.world.Q.value = 0.4; this.world.frequency.value = 2e4; this.world.connect(this.worldGain); this.room = new Reverb(c, this.world); this.room.warm();
    this.bus = { sfx: gain(this.world), amb: gain(this.world), head: gain(this.out), music: gain(this.out) }; this.wetBus = { sfx: gain(this.room.input), amb: gain(this.room.input) }; this.ctx = c; this.score = new Director(c, this.bank, this.bus.music); this.applyVolumes(0.2);
  }
  private applyVolumes(tc: number): void {
    const v = this.vol, now = this.ctx!.currentTime, s = curve(v.sfx), a = curve(v.ambience), set = (g: GainNode, x: number): void => { g.gain.setTargetAtTime(x, now, tc); };
    set(this.out, curve(v.master) * 1.33); set(this.bus.sfx, s * TRIM.sfx); set(this.wetBus.sfx, s * TRIM.sfx); set(this.bus.amb, a * TRIM.amb); set(this.wetBus.amb, a * TRIM.amb); set(this.bus.head, s * TRIM.head); set(this.bus.music, curve(v.music) * TRIM.music);
  }
  private guard(fn: () => void): void { if (!this.ctx || this.dead || this.hidden || (this.ctx.state !== 'running' && performance.now() - this.waking > 1500)) return; try { fn(); } catch (e) { this.warn('playback', e); } }
  private warn(what: string, e?: unknown): void { if (!DEV || this.told.has(what)) return; this.told.add(what); console.warn('audio:', what, e ?? ''); }

  // ------------------------------------------------------------------------------------------------------------------
  /** Level at the listener, 0..1, before the sound's own gain. */
  private fall(x: number, y: number, z: number, ref: number, far: number): number { const d = Math.max(0, Math.hypot(x - this.f.x, y - this.f.y, z - this.f.z) - CLOSE); if (d >= far) return 0; const e = 1 - (d / far) ** 2; return (ref / Math.max(ref, d)) * e * e; }

  private play(id: string, d: ShotDef, o: SfxOptions, bus: Bus): Voice | null {
    const c = this.ctx!, now = c.currentTime, buf = this.bank.get(d.f); if (!buf) return null; if (now - (this.lastAt.get(id) ?? -9) < d.cd) return null;
    const flat = !!d.flat || bus === 'head' || !Number.isFinite(o.x) || !Number.isFinite(o.y) || !Number.isFinite(o.z), x = flat ? 0 : o.x!, y = flat ? 0 : o.y!, z = flat ? 0 : o.z!, vol = Math.min(1.6, Math.max(0, o.vol ?? 1)), att = flat ? 1 : this.fall(x, y, z, d.ref, d.far), base = d.g * vol * db((Math.random() * 2 - 1) * d.vg); if (base * att < 0.0015) return null;
    let same = 0, first: Voice | null = null; for (const v of this.shots) if (v.id === id && !v.dying) { same++; first ??= v; } if (same >= d.poly && first) this.drop(first, 0.02);
    const heard = 20 * Math.log10(base * att) + d.prio * 9; if (!this.make(heard)) return null;
    let i = Math.floor(Math.random() * d.v.length); if (d.v.length > 1 && i === this.lastVar.get(id)) i = (i + 1 + Math.floor(Math.random() * (d.v.length - 1))) % d.v.length; this.lastVar.set(id, i); this.lastAt.set(id, now);
    const [at, dur] = d.v[i], rate = Math.min(3, Math.max(0.3, (o.pitch && Number.isFinite(o.pitch) ? o.pitch : 1) * (1 + (Math.random() * 2 - 1) * d.vp))), v = this.voice(id, buf, bus, { x, y, z, flat, ref: d.ref, far: d.far, base, send: d.send ?? 1, prio: d.prio, heard });
    v.src.playbackRate.value = rate; this.shots.add(v); v.src.onended = () => { this.shots.delete(v); this.unplug(v); }; this.place(v, 0); v.src.start(0, at + this.bank.shift(d.f), dur); return v;
  }

  /** Room for one more voice: at the limit the least audible one gives way, unless that would be the newcomer. */
  private make(heard: number): boolean {
    let n = this.loops.size + this.beds.size + this.head.size, worst: Voice | null = null; for (const v of this.shots) { n++; if (!v.dying && (!worst || v.heard < worst.heard)) worst = v; }
    if (n < MAX_VOICES) return true; if (!worst || worst.heard >= heard) return false; this.shots.delete(worst); worst.src.onended = null; try { worst.src.stop(); } catch { /* already over */ } this.unplug(worst); return true;
  }

  private voice(id: string, buffer: AudioBuffer, bus: Bus, p: Pick<Voice, 'x' | 'y' | 'z' | 'flat' | 'ref' | 'far' | 'base' | 'send' | 'prio' | 'heard'>): Voice {
    const c = this.ctx!, src = c.createBufferSource(), lp = c.createBiquadFilter(), dry = c.createGain(), wet = c.createGain(), pan = c.createStereoPanner(); src.buffer = buffer; lp.type = 'lowpass'; lp.Q.value = 0.3; dry.gain.value = wet.gain.value = 0;
    src.connect(lp); lp.connect(dry).connect(pan).connect(this.bus[bus]); if (bus !== 'head') lp.connect(wet).connect(this.wetBus[bus]); return { id, src, lp, dry, wet, pan, dying: false, ...p };
  }
  private unplug(v: Voice): void { v.src.disconnect(); v.lp.disconnect(); v.dry.disconnect(); v.wet.disconnect(); v.pan.disconnect(); }
  private drop(v: Voice, s: number): void { if (v.dying) return; v.dying = true; const now = this.ctx!.currentTime; for (const g of [v.dry.gain, v.wet.gain]) { g.cancelScheduledValues(now); g.setTargetAtTime(0, now, s / 3); } try { v.src.stop(now + s * 2); } catch { /* already over */ } }

  /** Level, tone and direction for where the listener stands now. Far things are duller and wetter. */
  private place(v: Voice, tc: number): void {
    const now = this.ctx!.currentTime, f = this.f, set = (p: AudioParam, x: number): void => { if (tc) p.setTargetAtTime(x, now, tc); else if (p === v.dry.gain || p === v.wet.gain) { p.setValueAtTime(0, now); p.linearRampToValueAtTime(x, now + 0.0015); } else p.setValueAtTime(x, now); }; // sprites open with 2 ms of air, so this ramp hides codec residue and never touches the attack
    if (v.flat) { if (!tc) { set(v.dry.gain, v.base); set(v.wet.gain, v.base * v.send * 0.4); set(v.lp.frequency, 2e4); } return; }
    const dx = v.x - f.x, dz = v.z - f.z, dist = Math.hypot(dx, v.y - f.y, dz), a = this.fall(v.x, v.y, v.z, v.ref, v.far), side = dist > 0.01 ? (dx * this.rx + dz * this.rz) / dist : 0, d = Math.max(0, dist - CLOSE) / v.far, behind = dist > 0.01 && dx * f.fx + dz * f.fz < 0 ? 0.8 : 1;
    set(v.dry.gain, v.base * a); set(v.wet.gain, v.base * v.send * Math.sqrt(a) * Math.min(1, 0.55 + d) * (a > 0 ? 1 : 0)); set(v.lp.frequency, Math.max(700, 2e4 * Math.exp(-2.6 * d) * behind)); set(v.pan.pan, Math.max(-0.85, Math.min(0.85, side * Math.min(1, dist / (CLOSE + v.ref * 0.5)))));
  }

  // ------------------------------------------------------------------------------------------------------------------
  /** Keeps the nearest few looping sources sounding. A source that moves, or hands over to its neighbour, glides. */
  private sources(f: AudioFrame): void {
    const defs = this.bank.man?.loops; if (!defs) return; const want: { l: AudioFrame['loops'][number]; d: LoopDef; a: number }[] = [];
    for (const l of f.loops) { const d = defs[l.id]; if (!d) { this.warn('no loop ' + l.id); continue; } if (!Number.isFinite(l.x + l.y + l.z + l.vol)) continue; const a = d.g * Math.max(0, l.vol) * this.fall(l.x, l.y, l.z, d.ref, d.far); if (a > 0.001) want.push({ l, d, a }); }
    want.sort((p, q) => q.a - p.a); want.length = Math.min(want.length, MAX_LOOPS); const free = new Set([...this.loops].filter((v) => !v.dying));
    for (const { l, d } of want) {
      let v: Voice | null = null, bd = Infinity; for (const q of free) if (q.id === l.id) { const e = (q.x - l.x) ** 2 + (q.y - l.y) ** 2 + (q.z - l.z) ** 2; if (e < bd) { bd = e; v = q; } }
      if (v) { free.delete(v); v.x = l.x; v.y = l.y; v.z = l.z; v.base = d.g * Math.min(1.5, l.vol); continue; }
      const b = this.bank.get(d.f); if (!b) continue; const s = d.s + this.bank.shift(d.f), n = this.voice(l.id, b, SCENERY.has(l.id) ? 'amb' : 'sfx', { x: l.x, y: l.y, z: l.z, flat: false, ref: d.ref, far: d.far, base: d.g * Math.min(1.5, l.vol), send: 0.7, prio: 9, heard: 99 });
      n.src.loop = true; n.src.loopStart = s; n.src.loopEnd = s + d.e - d.s; n.src.onended = () => { this.loops.delete(n); this.unplug(n); }; this.loops.add(n); n.src.start(0, s + Math.random() * (d.e - d.s) * 0.98);
    }
    for (const v of free) this.drop(v, 0.5);
  }

  /** A quiet loop at the listener's own ears. */
  private inHead(id: string, to: number): void {
    const now = this.now, h = this.head.get(id), d = this.bank.man?.loops[id]; if (h) { h.g.gain.setTargetAtTime(to * (d?.g ?? 0), now, 0.18); if (to <= 0.001 && h.g.gain.value < 0.0008) { h.src.stop(); h.src.disconnect(); h.g.disconnect(); this.head.delete(id); } return; }
    if (to <= 0.001 || !d) return; const b = this.bank.get(d.f); if (!b) return; const src = this.ctx!.createBufferSource(), g = this.ctx!.createGain(), s = d.s + this.bank.shift(d.f); src.buffer = b; src.loop = true; src.loopStart = s; src.loopEnd = s + d.e - d.s; g.gain.value = 0; g.gain.setTargetAtTime(to * d.g, now, 0.18); src.connect(g).connect(this.bus.head); src.start(0, s); this.head.set(id, { src, g });
  }

  private bedsFor(m: Mood): void {
    const now = this.now, defs = this.bank.man?.beds; if (!defs) return; const d = defs[m.bed];
    if (d && !this.beds.has(m.bed)) { const b = this.bank.get(d.f); if (b) { const src = this.ctx!.createBufferSource(), g = this.ctx!.createGain(); src.buffer = b; src.loop = true; src.loopStart = d.s; src.loopEnd = d.e; g.gain.value = 0; src.connect(g).connect(this.bus.amb); src.start(0, d.s + Math.random() * (d.e - d.s) * 0.98); this.beds.set(m.bed, { src, g, gone: false }); } }
    for (const [id, b] of this.beds) { const on = id === m.bed; b.g.gain.setTargetAtTime(on ? d.g * m.g : 0, now, 0.8); if (!on && b.g.gain.value < 0.0008 && b.gone) { b.src.stop(); b.src.disconnect(); b.g.disconnect(); this.beds.delete(id); } b.gone = !on; }
  }

  /** Small far-off events, somewhere around the listener, at irregular times. */
  private spotsFor(m: Mood, now: number): void {
    const wait = (mean: number): number => now + mean * (0.35 - 0.8 * Math.log(1 - Math.random() * 0.95)); if (this.spotFor !== m) { this.spotFor = m; this.spots = m.spots.map(([id, mean]) => ({ id, mean, at: wait(mean * 0.7) })); }
    for (const s of this.spots) if (now >= s.at) { s.at = wait(s.mean); const d = this.bank.man?.sfx[s.id]; if (!d) continue; const a = Math.random() * 6.283, r = CLOSE + d.ref * (0.6 + Math.random() * 1.4); this.play(s.id, d, { x: this.f.x + Math.cos(a) * r, y: this.f.y + Math.random() * 3, z: this.f.z + Math.sin(a) * r, vol: 0.6 + Math.random() * 0.5 }, 'amb'); }
  }
}
