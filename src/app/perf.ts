/**
 * The performance display behind F3: frame rate, where a frame's time goes, and what the graphics card is doing. Off until asked for.
 * A browser only tells how long the card worked on a frame; load, temperature and power come from the desktop shell (electron/gpu.cjs).
 */
import type { GpuReading } from '../platform/platform.ts';
import type { FrameStats } from '../render/stage.ts';

export interface PerfScene { stats: FrameStats; width: number; height: number; scale: number; quality: string; /** Frame cap from the settings, 0 for none. */ cap: number; place: string; version: string }
/** Mean, slowest 1 % and slowest of a list of frame times in milliseconds. */
export function summary(ms: ArrayLike<number>): { avg: number; low: number; worst: number } {
  const a = Array.from(ms).sort((x, y) => x - y), n = a.length; if (!n) return { avg: 0, low: 0, worst: 0 }; const k = Math.max(1, Math.round(n / 100)); return { avg: a.reduce((x, y) => x + y, 0) / n, low: a.slice(n - k).reduce((x, y) => x + y, 0) / k, worst: a[n - 1] };
}
/** What a player could change to get more frames. `gpu` is null when the browser does not say. */
export function limit(frame: number, cpu: number, gpu: number | null, cap: number): string {
  if (cap && frame > (1000 / cap) * 0.93 && frame < (1000 / cap) * 1.08) return `the ${cap} fps limit in the settings`; if (cpu > frame * 0.85 && cpu >= (gpu ?? 0)) return 'the processor'; if (gpu === null) return frame > 18 ? 'probably the graphics card' : 'the screen'; return gpu > frame * 0.85 ? 'the graphics card' : 'the screen';
}
const N = 300, W = 296, H = 46, CSS = `position:fixed;right:12px;top:50%;transform:translateY(-50%);z-index:9999;width:${W}px;box-sizing:content-box;padding:10px 12px;font:12px/1.5 ui-monospace,Consolas,Menlo,monospace;color:#e9dcc0;background:rgba(14,11,8,.93);border:1px solid rgba(196,154,92,.4);pointer-events:none;font-variant-numeric:tabular-nums`;

export class PerfOverlay {
  private readonly el = document.createElement('div'); private readonly graph = document.createElement('canvas'); private readonly body = document.createElement('div'); private readonly big = document.createElement('div');
  private readonly ms = new Float32Array(N); private n = 0; private t = 1; private wait = 0; private sim = 0; private draw = 0; private gpu: number | null = null; private card: GpuReading | null = null; private asking = false; private asked = false; on = false;
  constructor(private readonly name: string, private readonly timed: boolean, private readonly sensors: (() => Promise<GpuReading | null>) | null) {
    const { el, graph, body, big } = this; el.style.cssText = CSS; el.dataset.perf = ''; el.setAttribute('aria-hidden', 'true'); big.style.cssText = 'font-size:20px;line-height:1.2;color:#ffe2ac'; const d = Math.min(2, globalThis.devicePixelRatio || 1); graph.width = W * d; graph.height = H * d; graph.style.cssText = `display:block;width:${W}px;height:${H}px;margin:6px 0 8px`; body.style.whiteSpace = 'pre'; el.append(big, graph, body);
  }
  toggle(): void { this.on = !this.on; if (this.on) { this.n = 0; this.t = 1; this.wait = 0; this.gpu = null; this.sim = this.draw = 0; document.body.append(this.el); } else this.el.remove(); }
  /** One frame: its whole length, then the game's rules, drawing on the processor's side, and the card's own time if known. */
  add(frame: number, sim: number, draw: number, gpu: number | null): void { const k = this.n ? 0.08 : 1; this.ms[this.n++ % N] = frame; this.sim += (sim - this.sim) * k; this.draw += (draw - this.draw) * k; if (gpu !== null) this.gpu = this.gpu === null ? gpu : this.gpu + (gpu - this.gpu) * 0.08; }
  show(dt: number, s: PerfScene): void {
    this.t += dt; this.wait -= dt; if (this.sensors && this.wait <= 0 && !this.asking) { this.wait = 1; this.asking = true; void this.sensors().catch(() => null).then((r) => { this.card = r; this.asking = false; this.asked = true; }); }
    if (this.t < 0.25 || !this.n) return; this.t = 0; const k = Math.min(this.n, N), list = this.ms.subarray(0, k), { avg, low, worst } = summary(list), c = this.card, cpu = this.sim + this.draw, mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    const row = (a: string, b: string): string => `${a.padEnd(14)}${b}\n`, of = (v: number | undefined, unit: string, digits = 0): string => (v === undefined ? '' : `${v.toFixed(digits)}${unit}`), gb = (v: number): string => (v / 1024).toFixed(1);
    this.big.textContent = `${(1000 / avg).toFixed(avg > 100 ? 1 : 0)} fps   ${avg.toFixed(1)} ms`; this.plot(k);
    let o = row('Slowest 1 %', `${(1000 / low).toFixed(0)} fps, ${low.toFixed(1)} ms`) + row('Longest', `${worst.toFixed(1)} ms`) + row('Held back by', limit(avg, cpu, this.gpu, s.cap).replace(' in the settings', ''));
    o += `\n${(c?.name ?? this.name).slice(0, 36)}\n` + row('Per frame', this.gpu === null ? (this.timed ? 'measuring' : 'not told by this browser') : `${this.gpu.toFixed(1)} ms, ${Math.min(100, (this.gpu / avg) * 100).toFixed(0)} % busy`);
    if (c) { o += row('Load', of(c.load, ' %')) + row('Temperature', of(c.temp, ' °C')); if (c.power !== undefined) o += row('Power', of(c.power, ' W')); if (c.clock !== undefined) o += row('Clock', of(c.clock, ' MHz')); if (c.memUsed !== undefined) o += row('Memory', `${gb(c.memUsed)}${c.memTotal ? ` of ${gb(c.memTotal)}` : ''} GB`); }
    else if (!this.sensors) o += row('Temperature', 'desktop version'); else if (this.asked) o += row('Temperature', 'no sensor found');
    o += '\nProcessor\n' + row('Game', `${this.sim.toFixed(1)} ms`) + row('Drawing', `${this.draw.toFixed(1)} ms`); if (mem) o += row('Memory', `${(mem.usedJSHeapSize / 1048576).toFixed(0)} MB`);
    o += '\nPicture\n' + row('Size', `${s.width} × ${s.height}`) + row('Quality', `${s.quality}, ${Math.round(s.scale * 100)} %`) + row('Draw calls', String(s.stats.calls)) + row('Triangles', `${(s.stats.tris / 1e6).toFixed(2)} million`) + row('Textures', String(s.stats.textures)); if (s.place) o += row('Place', s.place); o += `\nHollowbound ${s.version}`; this.body.textContent = o.trimEnd();
  }
  /** Frame times as bars, newest on the right, with lines at 60 and 30 frames a second. */
  private plot(k: number): void {
    const g = this.graph.getContext('2d'); if (!g) return; const w = this.graph.width, h = this.graph.height, y = (ms: number): number => h - Math.min(1, ms / 40) * h, bw = w / N; g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(196,154,92,.1)'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < k; i++) { const v = this.ms[(this.n - k + i) % N]; g.fillStyle = v < 18 ? '#9fc58b' : v < 34.5 ? '#f4b860' : '#e0673f'; g.fillRect(w - (k - i) * bw, y(v), Math.max(1, bw), h - y(v)); }
    g.fillStyle = 'rgba(255,240,210,.5)'; for (const ms of [16.7, 33.3]) g.fillRect(0, y(ms), w, 1);
  }
}
