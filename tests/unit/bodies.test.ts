/** How people and animals carry themselves: clothing in the right order, paws that behave, feet on the ground. */
import { Group, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { gaitReport, type Beast } from '../../tools/check/gait.ts';
import { layerReport } from '../../tools/check/layers.ts';
import { bytes, loadBare } from '../../tools/check/skin.ts';
import { ENEMIES } from '../../src/data/enemies.ts';
import { BLOWS, WORK } from '../../src/render/anim/human_style.ts';
import { createHumanAnimator } from '../../src/render/anim/human.ts';
import { restView } from '../../src/render/anim/types.ts';
import { decodeHumanClips } from '../../src/render/anim/human_clips.ts';
import { emptyInput } from '../../src/sim/input.ts';
import { DT, Sim, type SimWorld } from '../../src/sim/sim.ts';
import type { HeroId } from '../../src/world/entities.ts';
import { loadWorld } from '../world.ts';

describe('the women of the warband', () => {
  it.each(['thornshot', 'pothelm', 'warbraid', 'skullmother', 'champion', 'longbow'] as const)('%s is all there through each of her attacks, with either weapon', async (who) => {
    const body = await loadBare(`chars/${who}.glb`), clips = decodeHumanClips(bytes('anim/human.bin')), q = new Vector3();
    for (const other of [0, 1]) for (const k of ENEMIES[who].attacks) {
      const anim = createHumanAnimator(body, who, clips), v = restView(who); v.extra.other = other; for (let i = 0; i < 20; i++) anim.update(1 / 60, v);
const all = (at: string): void => { body.updateMatrixWorld(true); body.traverse((b) => { b.getWorldPosition(q); if (!(q.length() < 4) || !b.matrixWorld.elements.every(Number.isFinite)) throw new Error(`${who} ${k.anim} ${other}, ${at}: ${b.name} at ${q.toArray()}`); }); };
      v.action = k.anim; for (let t = 0; t < k.windup + k.active + (k.recover ?? 0.3); t += 1 / 60) { v.phase = t < k.windup ? t / k.windup : t < k.windup + k.active ? 1 + (t - k.windup) / k.active : 2 + (t - k.windup - k.active) / (k.recover ?? 0.3); anim.update(1 / 60, v); all(v.phase.toFixed(2)); }
    }
  }, 60_000);
});

describe('clothing', () => {
  /** Largest share of the outer clothing, in percent, that something hidden may show through. */
  const LIMITS: Record<string, [move: string, limit: number]> = { kael: ['combo', 2.2], nyra: ['combo', 1.7], bram: ['combo', 0.6], elara: ['combo', 0.4], elder: ['talk', 1], merchant: ['talk', 0.35], smith: ['talk', 0.9], miner: ['talk', 0.1] };
  for (const [who, [move, limit]] of Object.entries(LIMITS)) it(`${who}: what is worn underneath stays underneath`, async () => {
    for (const r of await layerReport(who, [move], 20)) expect(r.mean, `${r.what} shows a hidden layer`).toBeLessThan(limit);
  }, 60_000);
});

describe('companions', () => {
  /** Highest knee as a share of hip height, and the largest hitch of a joint in millimetres. */
  const LIMITS: Record<Beast, [knee: number, jump: number]> = { fen: [0.86, 62], onyx: [0.84, 68], bristle: [0.97, 70] };
  for (const [who, [knee, jump]] of Object.entries(LIMITS) as [Beast, [number, number]][]) it(`${who} walks and trots without high knees, sliding paws or hitches`, async () => {
    for (const what of ['walk', 'trot']) { const r = await gaitReport(who, what); expect(r.knee, `${what}: knee`).toBeLessThan(knee); expect(r.jump, `${what}: ${r.joint}`).toBeLessThan(jump); expect(r.slip, `${what}: slip`).toBeLessThan(0.25); }
  }, 60_000);
  it('bristle runs on paws that grip, and rolls along without hitches', async () => {
    for (const [what, slip, jump] of [['lope', 0.1, 95], ['gallop', 0.3, 175]] as const) { const r = await gaitReport('bristle', what); expect(r.slip, `${what}: slip`).toBeLessThan(slip); expect(r.jump, `${what}: ${r.joint}`).toBeLessThan(jump); }
  }, 60_000);
});

describe('in the world', () => {
  let world: SimWorld; beforeAll(async () => { world = await loadWorld(); });
  it('everyone in the village and the mine stands on the ground', () => {
    const s = new Sim(world, 'kael'); for (const flags of [[], ['joss_home']]) { for (const f of flags) s.flags.add(f); for (const n of s.npcs()) expect(Math.abs(n.p.y - s.phys.ground(n.p.x, n.p.y + 0.6, n.p.z, 0.1, 3)), n.id).toBeLessThan(0.02); } s.dispose();
  });
  it('a companion behind a running adventurer keeps a steady gait', () => {
    for (const who of ['kael', 'nyra'] as HeroId[]) {
      const s = new Sim(world, who), a = s.nav.nearest('human', { x: 2, y: 0, z: 62 }, 4)!, b = s.nav.nearest('human', { x: 4, y: 0, z: 63.5 }, 4)!; s.god = true; s.hero.body.teleport(a.x, a.y + 0.05, a.z); s.comp.body.teleport(b.x, b.y + 0.05, b.z);
      let gait = 0, changes = 0; const T = 16, walk = who === 'kael' ? 1.9 : 2.1, trot = who === 'kael' ? 4.7 : 4.4;
      for (let i = 0; i < T / DT; i++) {
        s.cine = null; s.dialogue = null; s.tick({ ...emptyInput(), my: 1, camYaw: Math.PI + (Math.floor((i * DT) / 5) % 4) * (Math.PI / 2) }); s.drain(); const v = Math.hypot(s.comp.vel.x, s.comp.vel.z), was = gait;
        if (gait === 0 && v > walk * 1.06) gait = 1; if (gait === 1 && v > trot * 1.05) gait = 2; if (gait === 2 && v < trot * 0.9) gait = 1; if (gait === 1 && v < walk * 0.88) gait = 0; if (gait !== was) changes++;
      }
      expect((changes / T) * 60, `${who}: gait changes a minute`).toBeLessThan(90); s.dispose();
    }
  }, 60_000);
  it('the smith strikes her anvil, not the air above it', async () => {
    const s = new Sim(world, 'kael'), n = s.npcs().find((q) => q.id === 'smith')!; s.dispose();
    const forge = (JSON.parse(new TextDecoder().decode(bytes('world/placed.json'))) as { prop: string; p: number[]; r: number[] }[]).find((q) => q.prop === 'smithy')!, face = new Vector3(0.77, 0.83, 0.35).applyAxisAngle(new Vector3(0, 1, 0), forge.r[1]).add(new Vector3(...forge.p));
    const body = await loadBare('chars/smith.glb'), at = new Group(); at.add(body); at.position.set(n.p.x, n.p.y, n.p.z); at.rotation.y = n.yaw; const anim = createHumanAnimator(body, 'npc', decodeHumanClips(bytes('anim/human.bin'))), v = restView('smith'); v.action = 'work';
    const low: number[] = []; for (let i = 0; i < 60 * WORK * 2; i++) { v.phase = i / 60; anim.update(1 / 60, v); if (v.phase < WORK) continue; const t = (v.phase / WORK) % 1; for (const b of BLOWS) if (Math.abs(t - b) < 0.5 / 60 / WORK) { at.updateMatrixWorld(true); const h = body.getObjectByName('sock_hand_r')!.localToWorld(new Vector3(0, 0.3, -0.05)); low.push(h.y - face.y); expect(Math.hypot(h.x - face.x, h.z - face.z)).toBeLessThan(0.2); } }
    expect(low.length).toBe(BLOWS.length); for (const y of low) { expect(y).toBeGreaterThan(-0.02); expect(y).toBeLessThan(0.08); }
  }, 60_000);
});
