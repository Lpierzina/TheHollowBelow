/**
 * Keeps frame time steady by nudging the internal resolution. It reacts quickly to long frames, recovers slowly, and
 * remembers a level that failed so the picture does not pulse between two sizes.
 */
export class Governor {
  scale = 1; private sum = 0; private n = 0; private calm = 0; private ceiling = 1; private hold = 0;
  constructor(readonly min = 0.55) {}
  reset(): void { this.scale = this.ceiling = 1; this.sum = this.n = this.calm = this.hold = 0; }
  /** Feed one frame in milliseconds; true when the scale changed. `target` is the budget, usually 16.7. */
  add(ms: number, target: number): boolean {
    if (ms > 250) { this.sum = this.n = 0; return false; }
    this.sum += ms; this.n++; if (this.sum < 700 || this.n < 8) return false;
    const avg = this.sum / this.n, was = this.scale, t = this.sum / 1000; this.sum = this.n = 0;
    if (avg > target * 1.14) { this.calm = 0; if (this.hold > 0) this.ceiling = Math.max(this.min, was - 0.05); this.scale = Math.max(this.min, was * Math.max(0.8, Math.sqrt(target / avg))); this.hold = 0; }
    else { this.hold = Math.max(0, this.hold - t); this.calm += t; if (this.calm > 30) { this.ceiling = Math.min(1, this.ceiling + 0.05); this.calm = 6; } if (this.calm > 5 && was < this.ceiling) { this.scale = Math.min(this.ceiling, was + 0.05); this.hold = 4; this.calm = 0; } }
    return Math.abs(this.scale - was) > 0.005;
  }
}
/** First-run preset from the graphics adapter's name; players can change it at any time. */
export function suggestQuality(renderer: string): 'low' | 'medium' | 'high' {
  if (/swiftshader|llvmpipe|software|basic render|mali-4|adreno \(tm\) [345]|powervr/i.test(renderer)) return 'low';
  if (/(rtx|rx [67-9]\d{3}|gtx 1[06][678]0|gtx 16|arc a[57]|apple m\d|radeon pro)/i.test(renderer)) return 'high';
  return 'medium';
}
