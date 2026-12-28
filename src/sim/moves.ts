import type { AttackDef } from '../data/heroes.ts';
import type { Move } from '../data/enemies.ts';

/**
 * Remembers what a fighter did last, so that it does not keep doing it. The move just used is all but out of the running
 * while there is anything else to do, and the one before that comes up less often.
 */
export class Repertoire {
  readonly past: string[] = [];
  /** Picks one of the names by weight. `null` only for an empty list. */
  pick(of: readonly { id: string; w: number }[]): string | null {
    if (!of.length) return null; let sum = 0; const w = of.map((o) => { const k = Math.max(0, o.w) * this.taste(o.id) + 1e-6; sum += k; return k; });
    let r = Math.random() * sum; for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return of[i].id; } return of[of.length - 1].id;
  }
  taste(id: string): number { const n = this.past.length, i = this.past.lastIndexOf(id); return i < 0 ? 1 : i === n - 1 ? (n > 1 && this.past[n - 2] === id ? 0.02 : 0.14) : i === n - 2 ? 0.6 : 1; }
  note(id: string): void { this.past.push(id); if (this.past.length > 4) this.past.shift(); }
  /** The move it has done twice running, if any: high time for another. */
  get worn(): string | null { const p = this.past, l = p.at(-1); return l !== undefined && p.at(-2) === l ? l : null; }
  clear(): void { this.past.length = 0; }
}

/** A steady number 0..1 for a creature, from where it lives: the same one is always the same size, colour and temper. */
export function quirk(p: readonly number[], n: number): number { const s = Math.sin(p[0] * 12.9898 + p[2] * 78.233 + p[1] * 3.7 + n * 37.719) * 43758.5453; return s - Math.floor(s); }

/** The same blow, a little sooner or later than the last time. Now and then it is held back for a moment, which catches whoever moves too early. */
export function timed<T extends AttackDef>(k: T, quick = 1): T { const held = Math.random() < 0.16; return { ...k, windup: k.windup * quick * (held ? 1.3 : 0.92 + Math.random() * 0.2) }; }

/** Whether a move can be made against someone this far off and this far to the side. */
export const inReach = (k: Move, gap: number, off: number, slack = 0): boolean => gap >= k.min - slack && gap <= k.max + slack && off < (k.wide ? 3.2 : k.proj ? 0.5 : 0.6);
