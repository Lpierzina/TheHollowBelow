import type { Bank } from './bank.ts';
import type { AudioFrame } from './engine.ts';
import { MOODS } from './tables.ts';

interface Piece { ids: string[]; out: GainNode; layers: { src: AudioBufferSourceNode; g: GainNode }[]; t0: number; end: number; bar: number; loop: boolean }
const rand = (a: number, b: number): number => a + Math.random() * (b - a);
/** How loud each synchronised layer is per boss phase. */
const PHASES = [[0, 0, 0], [1, 0, 0], [0.95, 1, 0], [0.8, 0.9, 1]];

/** Pieces worth decoding ahead because the next room or a cinematic will ask for them at once. */
const F = ['combat_a', 'combat_b'], B = ['boss_1', 'boss_2', 'boss_3'];
const SOON: Record<string, string[]> = { stonehaven: ['village'], entrance: F, upper_works: F, collapsed: F, camp: F, den: F, grotto: F, waterworks: F, lift: [...F, 'chasm'], chasm: [...F, 'chasm'], workshop: [...F, 'origin'], warden: [...B, 'seal'], seal: ['seal'] };

/** Decides what the score is doing: places have their piece and long silences between, danger has layers, big moments have cues. */
export class Director {
  /** Everything except stingers, so those can push it aside. */
  private readonly under: GainNode; private place: Piece | null = null; private fight: Piece | null = null; private boss: Piece | null = null;
  private mood = ''; private cand = ''; private candT = 0; private next = 0; private turn = 0; private scene = ''; private cine = ''; private phase = 0; private lastFight = -99; private fightT = 0; private placeOn = true; private hush = 0; private stingAt = -9; private stingEnd = 0; private victory = 0; private pend = ''; private pendT = 0; private readonly heard = new Map<string, number>(); private readonly left = new Map<string, number>();
  constructor(private readonly c: AudioContext, private readonly bank: Bank, private readonly bus: AudioNode) { this.under = c.createGain(); this.under.connect(bus); }

  stinger(id: string): void {
    const d = this.bank.man?.stingers[id], now = this.c.currentTime; if (!d || now - (this.heard.get(id) ?? -99) < (id === 'victory' ? 15 : 2)) return; const b = this.bank.get(d.f); if (!b) return; this.heard.set(id, now);
    const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; g.gain.value = d.g; s.connect(g).connect(this.bus); s.onended = () => g.disconnect(); const at = Math.max(now, this.stingAt + 1.6); s.start(at); this.stingAt = at; this.stingEnd = Math.max(this.stingEnd, at + d.d); this.duck(0.22, at - now + d.d * 0.7); // two at once would only be a smear
  }
  duck(to: number, hold: number): void { const now = this.c.currentTime, p = this.under.gain; p.cancelScheduledValues(now); p.setTargetAtTime(to, now, 0.12); p.setTargetAtTime(1, now + hold, 0.9); }
  playing(): string[] { return [this.place, this.fight, this.boss].flatMap((p) => p?.ids ?? []); }
  stop(): void { for (const p of [this.place, this.fight, this.boss]) this.fade(p, 0.05); this.place = this.fight = this.boss = null; }

  update(f: AudioFrame): void {
    const now = this.c.currentTime, play = f.scene === 'play' || f.scene === 'pause', want = f.scene === 'ending' ? 'menu' : play ? (MOODS[f.region]?.music ?? '') : 'menu';
    if (f.cine !== this.cine) { this.cine = f.cine; this.cue(f.cine, now); }
    if (this.victory && now > this.victory) { this.victory = 0; this.stinger('victory'); }
    if (this.pend && (now > this.pendT || this.go(this.pend))) this.pend = '';
    if (play) for (const k of SOON[f.region] ?? []) { const d = this.bank.man?.music[k]; if (d) this.bank.get(d.f); }
    this.danger(f, now, play);
    // Standing on a border should not make the score flicker, but a change of scene is immediate.
    const kind = play ? 'play' : f.scene === 'ending' ? 'ending' : 'menu', cut = kind !== this.scene; this.scene = kind; if (want !== this.cand) { this.cand = want; this.candT = now; }
    const held = this.place?.ids[0] === 'origin' && now < this.place.end;
    if (!held && this.cand !== this.mood && (cut || !this.mood || now - this.candT > 2.5)) { if (this.mood) this.left.set(this.mood, now); this.fade(this.place, cut ? 1.4 : 3); this.place = null; this.mood = this.cand; this.next = Math.max(now + (cut ? 0.6 : 1.5), this.stingEnd - 2, kind === 'play' ? (this.left.get(this.mood) ?? -99) + 25 : 0); }
    if (this.place && now >= this.place.end) { const r = this.bank.man?.music[this.place.ids[0]].rest ?? [2, 3]; this.place = null; this.next = now + rand(r[0], r[1]); }
    const calm = !this.fight && !this.boss && now >= this.hush;
    if (this.place && calm !== this.placeOn) { if (!calm && !this.place.loop) { this.fade(this.place, 1.6); this.place = null; } else this.place.out.gain.setTargetAtTime(calm ? 1 : 0, now, calm ? 1.4 : 0.5); }
    if (calm && !this.placeOn) this.next = Math.max(this.next, now + (this.place ? 0 : rand(6, 14))); this.placeOn = calm;
    if (!this.place && calm && this.mood && now >= this.next) { const id = this.pick(this.mood); if (id) this.place = this.start([id], this.bank.man!.music[id].resume ?? 0, 0.5); }
  }

  private pick(group: string): string { const m = this.bank.man?.music ?? {}, all = Object.keys(m).filter((k) => k === group || m[k].group === group); if (!all.length) return ''; const id = all[this.turn % all.length]; if (this.bank.gone(m[id].f)) { this.turn++; return ''; } if (this.bank.get(m[id].f)) { this.turn++; return id; } return ''; }
  /** Puts a piece on from its first bar. False while it is still being decoded. */
  private go(piece: string): boolean { const d = this.bank.man?.music[piece]; if (!d || this.bank.gone(d.f)) return true; if (!this.bank.get(d.f)) return false; this.hush = 0; this.fade(this.place, 0.5); this.place = this.start([piece], 0, 0.02); if (piece !== 'origin') this.mood = this.cand = piece; this.placeOn = true; return true; }
  /** Story moments the score is written to. A piece that is not ready may come in up to two seconds late. */
  private cue(id: string, now: number): void {
    const piece = id === 'chasm' || id === 'seal' || id === 'origin' ? id : id === 'intro' ? 'village' : ''; if (piece) { this.pend = piece; this.pendT = now + 2; }
    else if (id === 'warden_wake') { this.hush = now + 7; this.fade(this.fight, 1); this.fight = null; } else if (id === 'warden_fall') { this.hush = now + 16; this.fade(this.boss, 0.9); this.boss = null; this.victory = now + 4.2; }
  }

  private danger(f: AudioFrame, now: number, play: boolean): void {
    const phase = play && this.cine !== 'warden_fall' ? Math.max(0, Math.min(3, Math.round(f.boss))) : 0;
    if (phase && !this.boss) { this.boss = this.start(['boss_1', 'boss_2', 'boss_3'], 0, 0.05, PHASES[phase]); if (this.boss) { this.phase = phase; this.fade(this.fight, 0.8); this.fight = null; } }
    else if (!phase && this.boss && f.scene !== 'pause') { this.fade(this.boss, 2.5); this.boss = null; }
    else if (this.boss && phase && phase !== this.phase) { this.phase = phase; this.level(this.boss, PHASES[phase], now); }
    if (f.scene === 'pause') { if (this.fight) this.lastFight = now; return; }
    if (play && !phase && !f.cine && f.combat > 0.35) this.lastFight = now;
    const on = play && !this.boss && !phase && now - this.lastFight < 4.5;
    if (on && !this.fight && now - this.lastFight < 0.5) { this.fight = this.start(['combat_a', 'combat_b'], 0, 0.3, [1, 0]); this.fightT = now; if (this.fight) this.phase = 0; }
    else if (on && this.fight && !this.phase && now - this.fightT > 9) { this.phase = 1; this.level(this.fight, [1, 1], now); }
    else if (!on && this.fight) { this.fade(this.fight, 3.2); this.fight = null; }
  }

  /** Layers enter and leave on the next bar line. */
  private level(p: Piece, g: number[], now: number): void { const at = p.t0 + Math.ceil((now - p.t0) / p.bar) * p.bar; p.layers.forEach((l, i) => l.g.gain.setTargetAtTime((g[i] ?? 0) * this.bank.man!.music[p.ids[i]].g, at, 0.35)); }

  private start(ids: string[], from: number, attack: number, levels: number[] = [1]): Piece | null {
    const m = this.bank.man?.music; if (!m) return null; const live = ids.filter((k) => m[k] && !this.bank.gone(m[k].f)), bufs = live.map((k) => this.bank.get(m[k].f)); if (!live.length || bufs.some((b) => !b)) return null;
    const c = this.c, d = m[live[0]], out = c.createGain(), t0 = c.currentTime + 0.05, loop = !!d.loop; out.gain.setValueAtTime(0, t0); out.gain.setTargetAtTime(1, t0, attack / 3); out.connect(this.under); this.bank.pin(live.map((k) => m[k].f), true);
    const layers = live.map((k, i) => { const e = m[k], src = c.createBufferSource(), g = c.createGain(); src.buffer = bufs[i]; g.gain.value = e.g * (levels[ids.indexOf(k)] ?? 0); if (loop) { src.loop = true; src.loopStart = e.s; src.loopEnd = e.e; } src.connect(g).connect(out); src.start(t0, e.s + from); return { src, g }; });
    layers[0].src.onended = () => { out.disconnect(); this.bank.pin(live.map((k) => m[k].f), false); }; return { ids: live, out, layers, t0, end: loop ? Infinity : t0 + d.e - d.s - from, bar: (d.e - d.s) / 12, loop };
  }
  private fade(p: Piece | null, s: number): void { if (!p) return; const now = this.c.currentTime; p.out.gain.cancelScheduledValues(now); p.out.gain.setTargetAtTime(0, now, s / 4); for (const l of p.layers) try { l.src.stop(now + s * 1.4); } catch { /* already over */ } }
}
