import type { Manifest } from './tables.ts';

const KEEP = 6;

/** Fetches and decodes the shipped files. Effects stay decoded; music is decoded when wanted and only the last few pieces are kept. */
export class Bank {
  man: Manifest | null = null;
  private readonly raw = new Map<string, ArrayBuffer>(); private readonly pcm = new Map<string, AudioBuffer>(); private readonly busy = new Set<string>(); private readonly failed = new Set<string>(); private readonly off = new Map<string, number>(); private readonly used: string[] = []; private readonly pins = new Set<string>(); private dead = false;
  /** `read` hands over a file of the audio folder by name. */
  constructor(private readonly read: (name: string) => Promise<ArrayBuffer>) {}

  async open(): Promise<void> { this.man = JSON.parse(new TextDecoder().decode(await this.read('manifest.json'))) as Manifest; }

  /** Downloads files a few at a time; one that fails is simply missing. */
  async fetch(ids: string[], decode: boolean, onProgress?: (f: number) => void): Promise<void> {
    const list = ids.filter((k) => this.man?.files[k] && !this.raw.has(k) && !this.pcm.has(k)); const total = list.reduce((a, k) => a + this.man!.files[k].bytes, 0) || 1; let done = 0, i = 0;
    const worker = async (): Promise<void> => {
      while (i < list.length && !this.dead) {
        const k = list[i++], f = this.man!.files[k];
        try { this.raw.set(k, await this.read(f.url)); if (decode) await this.decode(k); } catch { this.failed.add(k); }
        done += f.bytes; onProgress?.(done / total);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
  }

  /** Decoded audio if it is there; otherwise starts decoding and returns null, so ask again next frame. */
  get(k: string): AudioBuffer | null {
    const b = this.pcm.get(k); if (!b) { if (this.raw.has(k)) void this.decode(k); return null; }
    if (this.man?.files[k]?.kind === 'music' && this.used[0] !== k) { const i = this.used.indexOf(k); if (i >= 0) this.used.splice(i, 1); this.used.unshift(k); this.trim(); }
    return b;
  }
  has(k: string): boolean { return this.pcm.has(k); }
  /** True when a file will never arrive, so nobody waits for it. */
  gone(k: string): boolean { return this.failed.has(k); }
  /** Pieces in use must survive trimming. */
  pin(ks: string[], on: boolean): void { for (const k of ks) if (on) this.pins.add(k); else this.pins.delete(k); if (!on) this.trim(); }
  /** What the decoder put in front of a marked file, in seconds. */
  shift(k: string): number { return this.off.get(k) ?? 0; }
  dispose(): void { this.dead = true; this.raw.clear(); this.pcm.clear(); }

  private trim(): void { for (let i = this.used.length - 1; i >= KEEP; i--) if (!this.pins.has(this.used[i])) { this.pcm.delete(this.used[i]); this.used.splice(i, 1); } }
  private async decode(k: string): Promise<void> {
    const raw = this.raw.get(k), f = this.man?.files[k]; if (!raw || !f || this.busy.has(k) || this.pcm.has(k)) return; this.busy.add(k);
    try {
      // Decoding outside the live context needs no user gesture, and the soft material keeps its own lower rate to save memory.
      // The score is unpacked at the usual rate of sound hardware: browsers convert rates on the fly by drawing straight lines between samples, which adds grit.
      const crisp = f.kind === 'sfx' && /foley|combat|moves|ui/.test(k), score = f.kind === 'music' || f.kind === 'sting', c = new OfflineAudioContext(1, 1, score ? 48000 : crisp ? 44100 : 32000), b = await c.decodeAudioData(raw.slice(0)); if (this.dead) return;
      if (f.mark) { const d = b.getChannelData(0), n = Math.min(d.length, Math.round(b.sampleRate * 0.15)); let p = 0; for (let i = 0; i < n; i++) if (Math.abs(d[i]) > Math.abs(d[p])) p = i; this.off.set(k, Math.abs(d[p]) > 0.2 ? p / b.sampleRate - this.man!.mark : 0); }
      this.pcm.set(k, b); if (f.kind !== 'music') this.raw.delete(k);
    } catch { this.failed.add(k); this.raw.delete(k); } finally { this.busy.delete(k); }
  }
}
