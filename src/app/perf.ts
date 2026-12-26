import type { FrameStats } from '../render/stage.ts';
/** Development overlay. Only created with ?dev in the address; ordinary players never see it. */
export class PerfOverlay {
  private readonly el = document.createElement('pre'); private readonly ms = new Float32Array(240); private n = 0; private t = 0; private sim = 0; private draw = 0;
  constructor() { this.el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;margin:0;padding:6px 8px;font:11px/1.35 monospace;color:#cfe;background:#000a;pointer-events:none;white-space:pre'; this.el.dataset.dev = 'perf'; document.body.append(this.el); }
  add(frame: number, sim: number, draw: number): void { this.ms[this.n++ % this.ms.length] = frame; this.sim += (sim - this.sim) * 0.1; this.draw += (draw - this.draw) * 0.1; }
  show(dt: number, s: FrameStats, extra: string): void {
    this.t += dt; if (this.t < 0.25) return; this.t = 0; const k = Math.min(this.n, this.ms.length), a = [...this.ms.subarray(0, k)].sort((x, y) => x - y), avg = a.reduce((x, y) => x + y, 0) / Math.max(1, k), p95 = a[Math.floor(k * 0.95)] ?? 0;
    this.el.textContent = `${(1000 / avg).toFixed(0)} fps  ${avg.toFixed(1)} ms  p95 ${p95.toFixed(1)}\nsim ${this.sim.toFixed(2)} ms  submit ${this.draw.toFixed(2)} ms\n${s.calls} draws  ${(s.tris / 1000).toFixed(0)}k tris  ${s.particles} particles\n${s.programs} programs  ${s.textures} textures  ${s.geometries} geometries\n${extra}`;
  }
}
