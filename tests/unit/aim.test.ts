import { beforeAll, describe, expect, it } from 'vitest';
import { HEROES } from '../../src/data/heroes.ts';
import { Archer } from '../../src/sim/archer.ts';
import { Enemy, type Foe } from '../../src/sim/enemy.ts';
import { emptyInput, type PlayerInput } from '../../src/sim/input.ts';
import type { Vec3 } from '../../src/sim/math.ts';
import { DT, Sim, type SimWorld } from '../../src/sim/sim.ts';
import type { HeroId } from '../../src/world/entities.ts';
import { loadWorld } from '../world.ts';

/** The crosshair: what is under it is what gets hit, by whatever each of the four has to throw. */
let world: SimWorld; beforeAll(async () => { world = await loadWorld(); }, 60000);
const AT = [-60.5, -28.4, -79.5] as const, ALL = Object.keys(HEROES) as HeroId[];
interface Range { s: Sim; foe: Foe; eye: () => Vec3; tick: (i?: Partial<PlayerInput>, n?: number) => void; at: (frac: number) => Partial<PlayerInput> }
/** The hall by the lift (its rail is at 8 m), a goblin some way down it, and a camera over the right shoulder. */
function range(hero: HeroId, gap = 7, kind: 'goblin' | 'stalker' = 'goblin'): Range {
  const s = new Sim(world, hero); s.newGame(); s.cine = null; s.dialogue = null; s.god = true; s.order = 'stay'; const quiet = s as unknown as { spawnT: number }, put = (a: { body: { teleport(x: number, y: number, z: number): void } }, x: number, z: number): void => a.body.teleport(x, AT[1], z);
  for (const f of ['orders', 'entered_mines', 'seen_hall', 'gate1_open', 'gate2_open', 'lift_on', 'chasm_gate_open']) s.flags.add(f); for (const f of s.foes) f.dispose(); s.foes.length = 0; put(s.hero, AT[0], AT[2]); put(s.comp, AT[0] - 3, AT[2] + 3); s.hero.yaw = Math.PI / 2;
  const def = { id: 'range', kind, p: [AT[0] + gap, AT[1], AT[2]] as [number, number, number], group: 'range' }, foe = kind === 'goblin' ? new Archer(def as never, s.phys) : new Enemy(def as never, s.phys); s.foes.push(foe); (foe as unknown as { evades: () => boolean }).evades = () => false; // stands still for it
  const eye = (): Vec3 => ({ x: s.hero.p.x - 1.9, y: s.hero.p.y + 1.75, z: s.hero.p.z + 0.62 });
  const at = (frac: number): Partial<PlayerInput> => { const e = eye(), dx = foe.p.x - e.x, dy = foe.p.y + foe.height * frac - e.y, dz = foe.p.z - e.z; return { eye: e, camYaw: Math.atan2(dx, dz), camPitch: Math.atan2(dy, Math.hypot(dx, dz)) }; };
  const tick = (i: Partial<PlayerInput> = {}, n = 1): void => { for (let k = 0; k < n; k++) { quiet.spawnT = 1e9; foe.stagger = 0; /* nor does it lean out of the way in the middle of a blow of its own */ foe.action = null; Object.assign(foe, { rest: 9, state: 'chase', target: s.hero }); put(foe, AT[0] + gap, AT[2]); s.tick({ ...emptyInput(), eye: eye(), camYaw: Math.PI / 2, ...i }); } };
  tick({}, 20); return { s, foe, eye, tick, at };
}
describe('taking aim', () => {
  it.each(ALL)('%s hits what is under the crosshair, and misses what is not', (id) => {
    for (const [off, hits] of [[0, true], [0.16, false]] as const) {
      const r = range(id), i = { ...r.at(0.55), guard: true }; i.camYaw = i.camYaw! + off; r.tick(i, 25); expect(r.s.hero.aiming).toBe(true); expect(r.s.hero.ready).toBe(true); expect(!!r.s.aim?.foe).toBe(hits);
      const hp = r.foe.hp, st = r.s.hero.stamina; r.tick({ ...i, light: true }); r.tick(i, 70); expect(r.foe.hp < hp, `${id} ${off}`).toBe(hits); expect(r.s.hero.stamina).toBeLessThan(st + 1);
    }
  });
  it.each(ALL)('%s: held longer it lands harder, and the head counts for more', (id) => {
    const shot = (frac: number, hold: number): number => { const r = range(id), hp0 = 4000; r.foe.maxHp = r.foe.hp = hp0; const i = { ...r.at(frac), guard: true }; r.tick(i, 25); r.tick({ ...i, light: true, lightHeld: hold > 0 }); r.tick({ ...i, lightHeld: true }, Math.round(hold / DT)); r.tick(i, 80); return hp0 - r.foe.hp; };
    const tap = shot(0.5, 0), full = shot(0.5, 1.8), head = shot(0.9, 0), k = HEROES[id].shot!; expect(tap).toBeGreaterThan(0); expect(full / tap).toBeCloseTo(1 + k.gain!, 1); expect(head / tap).toBeCloseTo(1.5, 1);
  });
  it('puts the bow away for somebody at arm\'s length, and strikes instead', () => {
    const r = range('kael', 1.9, 'stalker'), i = { ...r.at(0.5), guard: true }; r.tick(i, 25); expect(r.s.hero.aiming).toBe(true); expect(r.s.hero.ready).toBe(false); r.tick({ ...i, light: true }); r.tick(i, 3); expect(r.s.hero.action?.atk?.proj).toBeUndefined(); expect(r.s.hero.action?.atk?.range).toBeGreaterThan(0);
  });
  it('sends Elara\'s bolts and every signature shot to the crosshair without the guard as well', () => {
    for (const [id, press] of [['elara', { light: true }], ['kael', { signature: true }], ['elara', { signature: true }], ['nyra', { signature: true }]] as const) { const r = range(id), i = r.at(0.5); r.s.hero.focus = 3; const hp = r.foe.hp; r.tick(i, 10); r.tick({ ...i, ...press }); r.tick(i, 90); expect(r.foe.hp, id).toBeLessThan(hp); }
    const r = range('elara'), i = r.at(0.5); i.camYaw = i.camYaw! + 0.25; const hp = r.foe.hp; r.tick(i, 10); r.tick({ ...i, light: true }); r.tick(i, 60); expect(r.foe.hp).toBe(hp); // it does not swerve onto somebody the player was not aiming at
  });
  it('leaves Bram without a shield until it is back on his arm', () => {
    const r = range('bram'), i = { ...r.at(0.55), guard: true }, h = r.s.hero; r.tick(i, 25); expect(h.guarding).toBe(true); r.tick({ ...i, light: true }); let out = 0, back = -1; for (let k = 0; k < 200; k++) { r.tick(i); if (r.s.combat.away(h)) { out++; expect(h.guarding && k > 30 && out > 1).toBe(false); } else if (out && back < 0) back = k; }
    expect(out * DT).toBeGreaterThan(0.4); expect(out * DT).toBeLessThan(2.2); expect(back).toBeGreaterThan(0); expect(h.guarding).toBe(true); expect(h.ready).toBe(true);
    // into the wall, and into nothing: it comes back from both
    for (const yaw of [0, Math.PI, 2.4]) { r.tick({ guard: true, camYaw: yaw, camPitch: 0.3 }, 20); r.tick({ guard: true, camYaw: yaw, camPitch: 0.3, light: true }); r.tick({ guard: true, camYaw: yaw, camPitch: 0.3 }, 240); expect(r.s.combat.away(h)).toBe(false); expect(h.ready).toBe(true); }
  });
  it('lets go of the string when he rolls or is hit, and can walk while drawing', () => {
    const r = range('kael'), i = { ...r.at(0.5), guard: true }; r.tick(i, 25); r.tick({ ...i, light: true, lightHeld: true }); r.tick({ ...i, lightHeld: true }, 50); expect(r.s.hero.action?.drawn).toBeGreaterThan(0.3); const x = r.s.hero.p.z; r.tick({ ...i, lightHeld: true, mx: 1 }, 30); expect(Math.abs(r.s.hero.p.z - x)).toBeGreaterThan(0.3);
    r.tick({ ...i, dodge: true, lightHeld: true }); r.tick({ ...i }, 2); expect(r.s.hero.action?.name).toBe('dodge'); expect(r.s.combat.projectiles.filter((q) => q.owner === r.s.hero).length).toBe(0);
  });
  it('looks past whoever is playing, and never at something behind them', () => {
    const r = range('kael'), i = r.at(0.5); r.foe.body.teleport(AT[0] - 1.2, AT[1], AT[2] + 0.4); r.s.tick({ ...emptyInput(), ...i }); expect(r.s.aim).not.toBeNull(); expect(r.s.aim!.foe).toBeNull(); expect(r.s.aim!.x).toBeGreaterThan(r.s.hero.p.x);
  });
  it('is not there for the animals, in a scene, or while locked on', () => {
    const r = range('kael'), i = r.at(0.5); r.tick(i); expect(r.s.aim).not.toBeNull(); r.s.lockId = r.foe.uid; r.tick(i); expect(r.s.aim).toBeNull(); const hp = r.foe.hp; r.tick({ ...i, guard: true }, 25); r.tick({ ...i, guard: true, light: true }); r.tick({ ...i, guard: true }, 70); expect(r.foe.hp).toBeLessThan(hp);
    r.s.lockId = 0; r.s.switchTo('companion'); r.tick(i, 2); expect(r.s.aim).toBeNull();
  });
});
