import { Group, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { restView } from '../../src/render/anim/types.ts';
import { createWardenAnimator } from '../../src/render/anim/warden.ts';
import { clothReport } from '../../tools/check/cloth.ts';
import { loadBare } from '../../tools/check/skin.ts';

/** Cloth against the body it hangs on, measured on the shipped models. Two limits, because either alone can be cheated: no body showing through, and no cloth floating off. */
const LIMITS: Record<string, { stand: number; moves: number }> = { nyra: { stand: 2, moves: 2 }, kael: { stand: 4, moves: 4 }, bram: { stand: 1, moves: 1 }, elara: { stand: 1.5, moves: 3 } };

/** Nobody holds quite still twice in the same way, and a single walk through a fight differs by half a point either way: the middle one of three. */
const middle = async (who: string, what: string): Promise<{ what: string; mean: number; lift: number }[]> => { const all = [await clothReport(who, what), await clothReport(who, what), await clothReport(who, what)], mid = (v: number[]): number => v.sort((a, b) => a - b)[1]; return all[0].map((r, i) => ({ what: r.what, mean: mid(all.map((a) => a[i].mean)), lift: mid(all.map((a) => a[i].lift)) })); };

describe('cloth', () => {
  for (const [who, lim] of Object.entries(LIMITS)) it(`${who}: the body stays under cape and coat, and they hang down`, async () => {
    for (const r of await clothReport(who, 'stand')) { expect(r.mean, `${r.what} shows body`).toBeLessThan(lim.stand); expect(r.lift, `${r.what} floats`).toBeLessThan(0.2); }
    for (const what of ['startstop', 'combo', 'crouch', 'dodge']) for (const r of await middle(who, what)) { expect(r.mean, `${r.what} shows body`).toBeLessThan(lim.moves); expect(r.lift, `${r.what} floats`).toBeLessThan(0.45); }
  }, 60_000);
});

describe('what hangs on the Stone Warden', () => {
  const world = async (): Promise<{ v: ReturnType<typeof restView>; play: (act: string, n: number, to: number, each?: () => void) => void; at: (n: string) => Vector3; size: (n: string) => number }> => {
    const body = await loadBare('chars/warden.glb'), g = new Group(); g.add(body); const an = createWardenAnimator(body), v = restView('warden'); v.alert = 1; Object.assign(v.extra, { wake: 1, rage: 1, broken: 0 });
    const play = (act: string, n: number, to: number, each?: () => void): void => { for (let i = 0; i < n; i++) { v.action = act; v.phase = (i / n) * to; if (act === 'death') v.mode = 'dead'; g.position.set(v.x, v.y, v.z); g.rotation.y = v.yaw; an.update(1 / 60, v); g.updateMatrixWorld(true); each?.(); } };
    return { v, play, at: (n) => body.getObjectByName(n)!.getWorldPosition(new Vector3()), size: (n) => body.getObjectByName(n)!.scale.x };
  };
  it('its chains hang whole, swing with every blow, fall back within half a second and never go through the floor', async () => {
    const w = await world(), C = ['a', 'b', 'c'].map((c) => Array.from({ length: c === 'a' ? 4 : 3 }, (_, i) => `chain_${c}${i + 1}`)); let swung = 0;
    const whole = (): void => { for (const c of C) { const p = c.map(w.at); for (let i = 1; i < p.length; i++) expect(Math.abs(p[i].distanceTo(p[i - 1]) - 0.424)).toBeLessThan(0.05); expect(Math.min(...p.map((q) => q.y))).toBeGreaterThan(-0.01); swung = Math.max(swung, p.at(-1)!.y - p[0].y + (p.length - 1) * 0.424); } };
    for (const act of ['slam', 'sweep', 'stomp', 'charge', 'hook', 'shove']) { w.play(act, 180, 3, whole); w.play('', 30, 0, whole); for (const c of C) expect(w.at(c.at(-1)!).y - w.at(c[0]).y, `${act} ${c[0]}`).toBeLessThan(-0.7); }
    expect(swung).toBeGreaterThan(0.3); w.play('death', 270, 1, whole);
  });
  it('armour that is off stays off, and what is under it grows', async () => {
    const w = await world(); w.play('', 30, 0); const before = [w.size('brk_pauldron_r1'), w.size('grow2')]; expect(before[0]).toBe(1); expect(before[1]).toBeLessThan(0.01);
    w.v.extra.broken = 2; w.play('', 200, 0); expect(w.size('brk_pauldron_r1')).toBeLessThan(0.01); expect(w.size('brk_pauldron_l1')).toBe(1); expect(w.size('grow2')).toBeGreaterThan(0.7); w.v.extra.broken = 3; w.play('', 200, 0); expect(w.size('brk_pauldron_l1')).toBeLessThan(0.01); expect(w.size('grow1')).toBeGreaterThan(0.9);
  });
});
