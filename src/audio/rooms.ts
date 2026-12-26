import type { RoomId } from './tables.ts';

/** Reverberation as rock would give it: a few early reflections, then a dense tail whose highs die first. */
interface Room { t60: number; /** Decay of lows and highs relative to t60. */ lo: number; hi: number; pre: number; /** Seconds over which reflections arrive singly, and how many. */ early: number; taps: number; tail: number; /** Return level. */ wet: number; /** Second late arrival, for a far wall. */ echo?: [number, number] }
const ROOMS: Record<Exclude<RoomId, 'none'>, Room> = {
  open: { t60: 0.7, lo: 0.8, hi: 0.5, pre: 0.028, early: 0.16, taps: 9, tail: 0.25, wet: 0.16, echo: [0.31, 0.12] },
  timber: { t60: 0.95, lo: 0.75, hi: 0.45, pre: 0.006, early: 0.05, taps: 14, tail: 0.8, wet: 0.34 },
  cavern: { t60: 2.6, lo: 1.1, hi: 0.42, pre: 0.022, early: 0.13, taps: 16, tail: 1, wet: 0.42 },
  hall: { t60: 2.1, lo: 1, hi: 0.6, pre: 0.014, early: 0.09, taps: 18, tail: 1, wet: 0.42 },
  chasm: { t60: 4.6, lo: 1.25, hi: 0.36, pre: 0.045, early: 0.3, taps: 12, tail: 0.8, wet: 0.46, echo: [0.62, 0.3] },
};

function impulse(c: BaseAudioContext, r: Room, seed: number): AudioBuffer {
  const sr = c.sampleRate, n = Math.ceil(sr * (r.pre + r.t60 * Math.max(1, r.lo) * 1.05 + (r.echo?.[0] ?? 0))), out = c.createBuffer(2, n, sr); let s = seed;
  const rnd = (): number => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const kl = 1 - Math.exp((-6.2832 * 320) / sr), kh = 1 - Math.exp((-6.2832 * 2600) / sr), per = (t: number): number => Math.exp(-6.9078 / (t * sr)), dl = per(r.t60 * r.lo), dm = per(r.t60), dh = per(r.t60 * r.hi), i0 = Math.round(r.pre * sr), build = r.early * 0.5 * sr, last = sr * 0.05;
  for (let ch = 0; ch < 2; ch++) {
    const d = out.getChannelData(ch); let a = 0, b = 0, gl = r.tail, gm = r.tail, gh = r.tail;
    for (let i = i0; i < n; i++) { const w = rnd() * 2 - 1; a += (w - a) * kl; b += (w - b) * kh; const up = 1 - Math.exp(-(i - i0) / build), end = Math.min(1, (n - i) / last); d[i] = (a * gl * 1.9 + (b - a) * gm + (w - b) * gh * 0.55) * up * end * 0.2; gl *= dl; gm *= dm; gh *= dh; }
    for (let k = 0; k < r.taps; k++) { const t = ((k + rnd()) / r.taps) ** 1.4 * r.early, g = (rnd() < 0.5 ? -1 : 1) * 0.75 * Math.exp((-2.2 * t) / r.early) * (0.6 + 0.4 * rnd()), at = i0 + Math.round(t * sr); for (let j = 0; j < 24 && at + j < n; j++) d[at + j] += g * Math.exp(-j / (3 + 5 * (t / r.early))) * 0.4; }
    if (r.echo) { const k = Math.round((r.echo[0] + ch * 0.013) * sr); for (let i = n - 1; i >= k; i--) d[i] += d[i - k] * r.echo[1]; }
  }
  return out;
}

/** Two convolvers that take turns, so one region's air melts into the next. */
export class Reverb {
  readonly input: GainNode; private readonly slots: { conv: ConvolverNode; send: GainNode; ret: GainNode }[]; private readonly made = new Map<RoomId, AudioBuffer>(); private live = 0; private room: RoomId = 'none'; private until = 0;
  constructor(private readonly c: BaseAudioContext, dest: AudioNode) {
    this.input = c.createGain(); this.slots = [0, 1].map(() => { const conv = c.createConvolver(), send = c.createGain(), ret = c.createGain(); send.gain.value = 0; ret.gain.value = 1; this.input.connect(send).connect(conv).connect(ret).connect(dest); return { conv, send, ret }; });
  }
  private build(room: Exclude<RoomId, 'none'>): AudioBuffer { let b = this.made.get(room); if (!b) { b = impulse(this.c, ROOMS[room], room.length * 7919 + room.charCodeAt(0)); this.made.set(room, b); } return b; }
  /** Works the rooms out one by one ahead of time, so walking into the chasm does not cost a frame. */
  warm(): void { const left = (Object.keys(ROOMS) as Exclude<RoomId, 'none'>[]).filter((k) => !this.made.has(k)); if (left.length && this.c.state !== 'closed') setTimeout(() => { try { this.build(left[0]); this.warm(); } catch { /* built on demand instead */ } }, 150); }
  set(room: RoomId): void {
    const now = this.c.currentTime; if (room === this.room || now < this.until) return; const fresh = this.room === 'none' && this.until === 0, old = this.slots[this.live]; this.room = room; this.live ^= 1; const s = this.slots[this.live], tc = fresh ? 0.02 : 0.45;
    if (room !== 'none') { const b = this.build(room); if (s.conv.buffer !== b) { s.conv.disconnect(); s.conv = this.c.createConvolver(); s.conv.buffer = b; s.send.disconnect(); s.send.connect(s.conv).connect(s.ret); } }
    old.send.gain.setTargetAtTime(0, now, tc); s.send.gain.setTargetAtTime(room === 'none' ? 0 : ROOMS[room].wet, now, tc); this.until = now + tc * 4;
  }
}
