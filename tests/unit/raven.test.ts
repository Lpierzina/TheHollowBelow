/** The raven's own ways: ten small pecks in somebody's face, so that it turns its back on Elara; and everything that goes on in that head while nobody tells her what to do. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { hatch } from '../../src/sim/ambush.ts';
import { BOUTS, PECKS } from '../../src/sim/bout.ts';
import { Enemy, type Foe } from '../../src/sim/enemy.ts';
import type { SimEvent } from '../../src/sim/events.ts';
import { emptyInput, type PlayerInput } from '../../src/sim/input.ts';
import { angDiff, dist, distXZ, yawTo, type Vec3 } from '../../src/sim/math.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import { Warden } from '../../src/sim/warden.ts';
import { SHOULDER, type Wits } from '../../src/sim/wits.ts';
import { AMBUSHES, ARENA, LIFT, PICKUPS, SPAWNS, type Spawn } from '../../src/world/entities.ts';
import { rock } from '../../src/world/sdf.ts';
import { loadWorld } from '../world.ts';

let world: SimWorld, sim: Sim | null = null; beforeAll(async () => { world = await loadWorld(); }); afterEach(() => { sim?.dispose(); sim = null; });
const FIELD: Vec3 = { x: ARENA.c[0], y: ARENA.c[1], z: ARENA.c[2] }, KINDS = ['goblin', 'raider', 'skitterer', 'stalker', 'crawler', 'orc', 'warden', 'thornshot', 'pothelm', 'warbraid', 'skullmother', 'champion', 'longbow'];
const at = (flag: string, on: 'human' | 'companion' = 'human'): Sim => { sim?.dispose(); const s = (sim = new Sim(world, 'elara')); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL('../fixtures/elara.json', import.meta.url), 'utf8'))[flag]))!); for (const a of AMBUSHES) s.note(a.id); s.order = 'follow'; s.switchTo(on, true); tick(s); for (const f of s.foes) f.dispose(); s.foes.length = 0; return s; };
const tick = (s: Sim, i: Partial<PlayerInput> = {}): SimEvent[] => { s.cine = null; s.dialogue = null; (s as unknown as { spawnT: number }).spawnT = 1e9; s.tick({ ...emptyInput(), ...i }); return s.drain(); };
const put = (a: Sim['comp'] | Sim['hero'] | Foe, p: Vec3, yaw = 0): void => { a.body.teleport(p.x, p.y + 0.05, p.z); a.vel.x = a.vel.y = a.vel.z = 0; a.yaw = a.prevYaw = yaw; Object.assign(a.prev, a.p); };
const make = (s: Sim, kind: string, p = FIELD): Foe => {
  if (kind === 'warden') { const b = new Warden(s.phys); s.foes.push(b); (s as unknown as { warden: Warden }).warden = b; s.temp.add('boss_on'); b.asleep = false; b.phase_ = 1; b.target = s.hero; return b; }
  const q = { ...SPAWNS.find((x) => x.kind === kind && x.group !== 'ambush')!, hidden: false, p: [p.x, p.y, p.z] } as Spawn, e = hatch(q, s.phys); s.foes.push(e); return e;
};
const near = (s: Sim, p: Vec3, a: number, d: number): Vec3 => s.nav.nearest('human', { x: p.x + Math.sin(a) * d, y: p.y, z: p.z + Math.cos(a) * d }, 2) ?? p;
/** Somebody big enough not to die of it, after Elara, with Rune in the air on one side of it. */
const face = (on: 'human' | 'companion', kind: string, a: number, d = 4): { s: Sim; e: Foe } => { const s = at('quest_complete', on), e = make(s, kind), o = near(s, FIELD, 0, 0); e.hp = e.maxHp = 3000; put(e, o, a); const c = near(s, o, a, d + e.radius), h = near(s, o, a + 2.4, 5 + e.radius); put(s.comp, { ...c, y: c.y + 1.6 }, yawTo(c, o)); s.comp.takeOff(s); put(s.hero, h, yawTo(h, o)); if (e instanceof Enemy) e.alarm(s, s.hero, false); e.target = s.hero; s.comp.stamina = s.comp.maxStamina; if (on === 'companion') { s.order = 'stay'; put(s.hero, { x: 0, y: 0, z: 40 }); e.target = s.comp; } /* nobody else has a hand in it */ return { s, e }; };
const wits = (s: Sim): Wits => s.aiComp.raven;

describe('the flurry', () => {
  it.each(KINDS)('%s: nine pecks from three sides and a rake to finish, from wherever she comes', (kind) => {
    for (const a of [0, 1.6, 3.1, -1.6]) {
      const { s, e } = face('companion', kind, a), c = s.comp, label = `${kind} from ${a}`, hp = e.hp, mine = c.hp; let was = false, end = 0, on = 0, struck = 0, far = 0; const spots: number[] = [], steps: number[] = []; let last = e.hp, blows = 0;
      let due: unknown = null; // a blow that was on its way when she came still lands
      for (let i = 0; i < 360; i++) {
        tick(s, { camYaw: yawTo(c.p, e.p), heavy: !was && !!c.prowl!.opening && i % 2 === 0 }); const r = c.prowl!.ride; if (r) { was = true; if (r.on) { on++; spots.push(yawTo(e.p, c.p)); far = Math.max(far, distXZ(c.p, e.p) - e.radius); if (on === 1) due = e.action; if (e.action?.atk && e.action !== due) blows++; } } else if (was && !end) end = i;
        if (e.hp < last) { struck++; steps.push(last - e.hp); last = e.hp; } if (end && i > end + 40) break;
      }
      expect(was, label).toBe(true); expect(struck, label).toBe(PECKS * BOUTS + 1); expect(hp - e.hp, label).toBeGreaterThan(15); expect(hp - e.hp, label).toBeLessThan(145); expect(Math.max(...steps.slice(0, 9)), 'each of them is small').toBeLessThan(13); expect(on / 60, label).toBeGreaterThan(2.1); expect(on / 60, label).toBeLessThan(2.9);
      expect(far, label).toBeLessThan(kind === 'warden' ? 2.2 : 1.3); expect(blows, `${label}: it does not get a blow in`).toBe(0); expect(c.hp, label).toBeGreaterThanOrEqual(mine); const round = spots.reduce((m, y) => Math.max(m, Math.abs(angDiff(y, spots[0]))), 0); expect(round, `${label}: from more than one side`).toBeGreaterThan(0.5); expect(c.mode, label).toBe('fly'); expect(distXZ(c.p, e.p) - e.radius, label).toBeGreaterThan(kind === 'orc' ? 0.1 : 0.6); /* it comes after her */
    }
  });
  it.each(KINDS)('%s: it forgets Elara, turns its back on her, and every blow of hers does more', (kind) => {
    let back = 0, n = 0; for (const a of [0.8, 2.4, -2]) {
      const { s, e } = face('human', kind, a), mine = s.hero.hp; s.god = false; let on = 0, hit = 0, last = e.hp; for (let i = 0; i < 480 && on < 150; i++) {
        tick(s, { camYaw: yawTo(s.hero.p, e.p), camPitch: 0, light: i % 20 === 0 }); if (s.comp.prowl!.ride?.on && e.harried) { on++; n++; if (e.stagger > 0 || Math.abs(angDiff(yawTo(e.p, s.hero.p), e.yaw)) > 1.35) back++; if (last - e.hp > 8) hit++; } last = e.hp;
      } expect(on, `${kind} from ${a}: she goes for it of her own accord`).toBeGreaterThan(90); expect(hit, `${kind} from ${a}: Elara strikes again and again`).toBeGreaterThanOrEqual(2); if (kind !== 'goblin') expect(s.hero.hp).toBeGreaterThan(mine * 0.4);
    } expect(back / n, `${kind}: back turned`).toBeGreaterThan(0.55);
  });
  it('not twice in a row, not when she is tired, and not on somebody who cannot be got at', () => {
    for (const how of ['again', 'tired', 'held'] as const) { const { s, e } = face('companion', 'orc', 0), c = s.comp; if (how === 'tired') c.stamina = 5; if (how === 'held') (e as Enemy).caught = { by: s.hero, hold: 0 } as never; if (how === 'again') { for (let i = 0; i < 300 && !c.prowl!.ride; i++) tick(s, { camYaw: yawTo(c.p, e.p), heavy: i % 2 === 0 }); for (let i = 0; i < 300 && c.prowl!.ride; i++) tick(s); } for (let i = 0; i < 20; i++) { if (how === 'tired') c.stamina = 5; tick(s, { camYaw: yawTo(c.p, e.p) }); expect(c.prowl!.opening, how).toBeNull(); } }
  });
  it('lets go at a jump, and is never carried into the rock by somebody with its nose to the wall', () => {
    { const { s, e } = face('companion', 'orc', 0), c = s.comp; for (let i = 0; i < 200 && !c.prowl!.ride?.on; i++) tick(s, { camYaw: yawTo(c.p, e.p), heavy: !!c.prowl!.opening && i % 2 === 0 }); for (let i = 0; i < 25; i++) tick(s); expect(c.prowl!.ride?.on).toBe(true); tick(s, { jump: true }); expect(c.prowl!.ride).toBeNull(); expect(e.harried!.t).toBeLessThan(0.5); }
    let rides = 0; for (const kind of ['crawler', 'stalker', 'goblin']) for (const id of ['uw3', 'ww2', 'go5', 'go9', 'go1', 'go8']) {
      const q = SPAWNS.find((x) => x.id === id)!, s = at('quest_complete'), o = world.nav.nearest('human', { x: q.p[0], y: q.p[1], z: q.p[2] }, 3)!, e = make(s, kind, o); e.hp = e.maxHp = 900; let wy = 0, wd = 7; for (let j = 0; j < 16; j++) { const y = j * 0.3927, c = s.phys.cast(o.x, o.y + 0.9, o.z, Math.sin(y), 0, Math.cos(y), 7); if (c >= 0 && c < wd) { wd = c; wy = y; } } const go = Math.max(0, wd - e.radius - 0.12), p = { x: o.x + Math.sin(wy) * go, y: o.y, z: o.z + Math.cos(wy) * go }; put(e, p, wy);
      const h = near(s, p, wy + 3, 4); put(s.hero, h, yawTo(h, p)); put(s.comp, h); s.god = true; (e as Enemy).alarm(s, s.hero, false); let was = false; for (let i = 0; i < 360; i++) { tick(s, { camYaw: yawTo(s.hero.p, e.p) }); const on = !!s.comp.prowl!.ride; if (on && !was) rides++; was = on; expect(rock(s.comp.p.x, s.comp.p.y + s.comp.height / 2, s.comp.p.z), `${kind} at ${id}`).toBeLessThan(0.3); }
    } expect(rides).toBeGreaterThan(9);
  });
});

describe('a clever bird', () => {
  const walk = (s: Sim, to: Vec3, sec: number, each: (e: SimEvent[]) => boolean | void): void => { const way = s.nav.path('human', s.hero.p, to).pts.slice(1).map((p) => ({ ...p })); for (let i = 0; i < sec * 60; i++) { while (way.length && distXZ(way[0], s.hero.p) < 0.6) way.shift(); if (each(tick(s, way.length ? { my: 1, camYaw: yawTo(s.hero.p, way[0]) } : {}))) return; } };
  it('flies ahead from lookout to lookout and waits there for the slow one', () => {
    let ahead = 0, high = 0, moving = 0; const spots = new Set<string>(); for (const [a, b] of [[{ x: 20, y: -6, z: -40 }, { x: -24, y: -6, z: -34 }], [{ x: 40, y: -19, z: -84 }, { x: 60, y: -19, z: -104 }], [{ x: 0, y: -2, z: 2 }, { x: 0, y: -6, z: -44 }]]) { const s = at('quest_complete'), o = world.nav.nearest('human', a, 3)!; put(s.hero, o); put(s.comp, o); walk(s, world.nav.nearest('human', b, 3)!, 16, () => { const P = wits(s).plan; if (s.hero.speed > 1) { moving++; const d = { x: s.comp.p.x - s.hero.p.x, z: s.comp.p.z - s.hero.p.z }; if (d.x * s.hero.vel.x + d.z * s.hero.vel.z > 0) ahead++; } if (P?.kind === 'perch' && P.there > 0) { spots.add(`${P.p.x.toFixed(1)},${P.p.z.toFixed(1)}`); if (s.comp.p.y > s.hero.p.y + 0.3) high++; } }); }
    expect(moving).toBeGreaterThan(300); expect(ahead / moving).toBeGreaterThan(0.5); expect(spots.size).toBeGreaterThan(1); expect(high).toBeGreaterThan(60);
  });
  it('comes onto the shoulder when Elara stands about or whistles, goes along with every step, and is off at the first sign of trouble', () => {
    const s = at('camp_secured'), o = world.nav.nearest('human', { x: 0, y: -6, z: -34 }, 3)!; put(s.hero, o); put(s.comp, near(s, o, 1, 4)); let t = 0; for (; t < 60 * 20 && !s.comp.perched; t++) tick(s); expect(s.comp.perched).toBe(s.hero); expect(t / 60).toBeGreaterThan(4);
    for (let i = 0; i < 90; i++) { tick(s, { my: 0.45, camYaw: i * 0.02 }); if (!s.comp.perched) break; expect(s.comp.p.y - s.hero.p.y).toBeCloseTo(SHOULDER.up, 1); expect(distXZ(s.comp.p, s.hero.p)).toBeLessThan(0.5); } expect(s.comp.perched).toBe(s.hero); const e = make(s, 'skitterer', near(s, s.hero.p, 0, 6)) as Enemy; e.alarm(s, s.hero, false); for (let i = 0; i < 40; i++) tick(s); expect(s.comp.perched).toBeNull(); expect(s.comp.flying).toBe(true);
    const u = at('camp_secured'); put(u.hero, o); put(u.comp, near(u, o, 1, 6)); for (let i = 0; i < 30; i++) tick(u); tick(u, { recall: true }); let k = 0; for (; k < 360 && !u.comp.perched; k++) tick(u); expect(u.comp.perched).toBe(u.hero); expect(k / 60).toBeLessThan(5);
  });
  it('says how many lie in wait, once', () => {
    const s = at('learned_switch'), g = world.nav.nearest('human', { x: 14, y: -6, z: -40 }, 3)!, o = near(s, g, -1.57, 11); put(s.hero, o, 1.57); put(s.comp, near(s, g, -1.57, 8)); const list = [0, 1, 2].map((i) => { const e = make(s, 'skitterer', near(s, g, i * 2.1, 1.4)) as Enemy; (e.spawn as { group: string }).group = 'pack'; return e; }); let n = 0, said = '', shown = false; for (let i = 0; i < 60 * 9; i++) { for (const e of list) { e.state = 'idle'; e.alert = 0; e.target = null; } for (const x of tick(s)) if (x.t === 'sfx' && x.id === 'rune_count') { n++; shown ||= list.every((e) => e.revealed > 5); } else if (x.t === 'bark' && /ahead/.test(x.text)) said += x.text; } expect(n).toBe(3); expect(said).toBe('Three ahead. Rune can count.'); expect(shown).toBe(true);
  });
  it('fetches what glitters and puts it in her hand, and nothing is counted twice', () => {
    const k = PICKUPS.find((p) => p.id.endsWith('gr_crystal1'))!, s = at('seen_grotto'), _gone = s.foes.splice(0).forEach((f) => f.dispose()), p = { x: k.p[0], y: k.p[1], z: k.p[2] }, o = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => near(s, p, i * 0.785, 6)).find((q) => distXZ(q, p) > 4.5 && distXZ(q, p) < 8 && s.phys.sees({ x: q.x, y: q.y + 1, z: q.z }, { x: p.x, y: p.y + 0.35, z: p.z }))!; for (const q of PICKUPS) s.flags.add(q.id); s.flags.delete(k.id); put(s.hero, o, 0); put(s.comp, o); expect(s.has(k.id)).toBe(false); const was = s.items[k.item] ?? 0; let carried = 0, gift = ''; for (let i = 0; i < 60 * 20; i++) { for (const e of tick(s)) if (e.t === 'bark') gift += e.text; if (s.comp.loot) carried++; else if (carried) break; } expect(carried).toBeGreaterThan(15); expect(s.has(k.id)).toBe(true); expect((s.items[k.item] ?? 0) - was).toBe(k.n); expect(gift).toContain('Clever girl, Rune.'); expect(distXZ(s.hero.p, o)).toBeLessThan(0.5);
  });
  it('shows the way to somebody who does not get on with it', () => { const s = at('ww_power'); let bow = 0, call = 0, p: Vec3 | null = null; for (let i = 0; i < 60 * 45 && !bow; i++) { for (const e of tick(s)) if (e.t === 'sfx' && e.id === 'rune_call') call++; if (s.comp.action?.name === 'bow' && wits(s).plan?.kind === 'show') { bow++; p = { ...s.comp.p }; } } expect(bow).toBe(1); expect(call).toBeGreaterThan(0); const way = s.story.trail(); let d = 99; for (let i = 1; i < way.length; i++) for (let u = 0; u <= 1; u += 0.05) d = Math.min(d, Math.hypot(way[i - 1].x + (way[i].x - way[i - 1].x) * u - p!.x, way[i - 1].z + (way[i].z - way[i - 1].z) * u - p!.z)); expect(d).toBeLessThan(1.6); });
  it('warns of whoever strikes from behind', () => { const { s, e } = face('human', 'orc', 0, 3); put(s.hero, near(s, e.p, 2, 2.6)); s.god = true; let warned = 0; (s.comp.prowl as unknown as { cd: number }).cd = 99; for (let i = 0; i < 60 * 14 && !warned; i++) for (const x of tick(s, { camYaw: yawTo(e.p, s.hero.p) })) if (x.t === 'sfx' && x.id === 'rune_warn') warned++; expect(warned).toBe(1); });
  it('is not left behind by the lift, in the air or on the ground', () => { for (const up of [0, 1.2]) { const s = at('chasm_crossed'); expect(s.has('lift_on')).toBe(true); const top = s.liftAt('top'), y = top ? LIFT.top : LIFT.bottom; put(s.hero, { x: LIFT.x, y, z: LIFT.z }); put(s.comp, { x: LIFT.x + 1, y: y + up, z: LIFT.z }); if (up) s.comp.takeOff(s); s.rideLift(top ? 'bottom' : 'top'); for (let i = 0; i < 60 * 25 && s.liftMoving; i++) tick(s); expect(s.liftAt(top ? 'bottom' : 'top')).toBe(true); expect(Math.abs(s.comp.p.y - s.liftY)).toBeLessThan(1); expect(dist(s.comp.p, s.hero.p)).toBeLessThan(3); } });
});
