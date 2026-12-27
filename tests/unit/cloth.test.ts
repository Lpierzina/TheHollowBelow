import { describe, expect, it } from 'vitest';
import { clothReport } from '../../tools/check/cloth.ts';

/** Cloth against the body it hangs on, measured on the shipped models. Two limits, because either alone can be cheated: no body showing through, and no cloth floating off. */
const LIMITS: Record<string, { stand: number; moves: number }> = { nyra: { stand: 2, moves: 2 }, kael: { stand: 4, moves: 4 }, bram: { stand: 1, moves: 1 }, elara: { stand: 1.5, moves: 3 } };

describe('cloth', () => {
  for (const [who, lim] of Object.entries(LIMITS)) it(`${who}: the body stays under cape and coat, and they hang down`, async () => {
    for (const r of await clothReport(who, 'stand')) { expect(r.mean, `${r.what} shows body`).toBeLessThan(lim.stand); expect(r.lift, `${r.what} floats`).toBeLessThan(0.2); }
    for (const what of ['startstop', 'combo', 'crouch', 'dodge']) for (const r of await clothReport(who, what)) { expect(r.mean, `${r.what} shows body`).toBeLessThan(lim.moves); expect(r.lift, `${r.what} floats`).toBeLessThan(0.45); }
  }, 60_000);
});
