/** Goblins together: one of them makes a fool of itself in the open, the others squat round the corner and peek, there is a whistle, and then nobody is there any more. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Archer } from '../../src/sim/archer.ts';
import { emptyInput, type PlayerInput } from '../../src/sim/input.ts';
import { distXZ, yawTo, type Vec3 } from '../../src/sim/math.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import { SPAWNS } from '../../src/world/entities.ts';
import { loadWorld } from '../world.ts';

let world: SimWorld, sim: Sim | null = null; beforeAll(async () => { world = await loadWorld(); }); afterEach(() => { sim?.dispose(); sim = null; });
/** Where they live together, and where somebody comes in on them. */
const PLACES: [string, string[], Vec3][] = [
  ['Upper Works', ['go1', 'go11'], { x: 4, y: -6, z: -34 }], ['Crystal Grotto', ['go3', 'go4', 'go12'], { x: 46, y: -19, z: -79 }], ['Ancient Waterworks', ['go5', 'go13'], { x: 5, y: -26, z: -103 }],
  ['Deep Chasm', ['go8', 'go14'], { x: -52, y: -30.6, z: -157 }], ['Ancient Workshop', ['go9', 'go10', 'go15'], { x: 0, y: -33, z: -150 }],
];
const quiet = (s: Sim): void => { (s as unknown as { spawnT: number }).spawnT = 1e9; s.cine = null; s.dialogue = null; };
const meet = (ids: string[], at: Vec3, h: 'kael' | 'nyra' = 'kael'): { s: Sim; g: Archer[] } => {
  sim?.dispose(); const s = (sim = new Sim(world, h)); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL(`../fixtures/${h}.json`, import.meta.url), 'utf8')).quest_complete))!); s.god = true; s.order = 'stay'; for (const f of s.foes) f.dispose(); s.foes.length = 0; quiet(s);
  const q = world.nav.nearest('human', at, 3)!; s.hero.body.teleport(q.x, q.y + 0.05, q.z); s.comp.body.teleport(0, 0.1, 40); for (const a of s.party) Object.assign(a.prev, a.p); s.hero.yaw = Math.PI;
  const g = ids.map((id) => { const f = new Archer({ ...SPAWNS.find((x) => x.id === id)!, hidden: false }, s.phys); s.foes.push(f); f.alarm(s, s.hero, false); return f; }); return { s, g };
};
interface Seen { sfx: string[]; phases: [number, string][] }
const run = (s: Sim, sec: number, each: (t: number) => boolean | void = () => {}, input: () => Partial<PlayerInput> = () => ({})): Seen => {
  const o: Seen = { sfx: [], phases: [] }; let was = ''; for (let n = 0; n < sec * 60; n++) { quiet(s); s.tick({ ...emptyInput(), ...input() }); for (const e of s.drain()) if (e.t === 'sfx') o.sfx.push(e.id); if (s.gang.phase !== was) { was = s.gang.phase; o.phases.push([n / 60, was]); } if (each(n / 60)) break; } return o;
};
/** Goes after whoever makes fun of them, and stands still when nobody does. */
const chase = (s: Sim): (() => Partial<PlayerInput>) => { let way: Vec3[] = [], n = 0; return () => { const b = s.gang.phase === 'lure' ? s.gang.bait : null; if (!b || distXZ(b.p, s.hero.p) < 1.2) { way = []; return {}; } if (n++ % 15 === 0 || !way.length) way = s.nav.path('human', s.hero.p, b.p).pts.slice(1).map((p) => ({ ...p })); while (way.length > 1 && distXZ(way[0], s.hero.p) < 0.6) way.shift(); return { my: 1, camYaw: yawTo(s.hero.p, way[0] ?? b.p) }; }; };
const shooting = (f: Archer): boolean => !!f.action?.atk && f.action.t < f.action.atk.windup + f.action.atk.active;

describe('goblins', () => {
  it('there are half as many again as there were, and hardly one of them is alone', () => { const all = SPAWNS.filter((s) => s.kind === 'goblin' || s.kind === 'thornshot'); expect(all).toHaveLength(24); const mates = all.filter((g) => all.some((o) => o !== g && o.group === g.group)); expect(mates.length).toBeGreaterThanOrEqual(17); expect(all.filter((g) => !SPAWNS.some((o) => o !== g && o.group === g.group && ['goblin', 'thornshot', 'raider', 'pothelm'].includes(o.kind))).map((g) => g.id).length).toBeLessThanOrEqual(3); for (const g of mates) expect(Math.min(...all.filter((o) => o !== g && o.group === g.group).map((o) => Math.hypot(o.p[0] - g.p[0], o.p[2] - g.p[2])))).toBeLessThan(15); });

  it.each(PLACES)('%s: whoever runs after the one that laughs at them runs into the others', (_n, ids, at) => {
    let traps = 0, close = 0, together = 0, gone = 0, scatters = 0; for (let k = 0; k < 5; k++) {
      const { s, g } = meet(ids, at); let sprung = 0, out = new Set<Archer>(), hid = 0, was = ''; const o = run(s, 32, () => {
        const ph = s.gang.phase; if (ph !== was) { if (ph === 'spring') { traps++; out = new Set(); if (g.filter((f) => distXZ(f.p, s.hero.p) < 11).length === g.length) close++; } if (ph === 'scatter') { scatters++; if (out.size > 1) together++; hid = 0; } if (was === 'scatter' && hid) gone++; was = ph; }
        if (ph === 'spring') for (const f of g) if (shooting(f)) out.add(f); if (ph === 'scatter' && g.filter((f) => !f.exposed(s, s.hero, f.p)).length >= Math.ceil(g.length / 2)) hid = 1; if (s.gang.sprung > sprung) sprung = s.gang.sprung;
      }, chase(s)); expect(sprung, `${ids}`).toBeGreaterThan(0); expect(o.sfx.filter((x) => x === 'goblin_signal')).toHaveLength(sprung); expect(o.sfx.some((x) => /(goblin|thornshot)_(taunt|laugh|rude)/.test(x)), 'somebody makes fun of them').toBe(true);
    }
    expect(close / traps, `close ${close} of ${traps}`).toBeGreaterThanOrEqual(0.5); expect(together / scatters, `together ${together} of ${scatters}`).toBeGreaterThan(0.6); expect(gone, `out of sight ${gone} of ${scatters}`).toBeGreaterThan(0);
  });
  it('the others keep out of sight until then, and now and then put one eye past the edge: on the open side', () => {
    let peeks = 0, right = 0, seen = 0, all = 0; for (const [, ids, at] of PLACES) {
      const { s, g } = meet(ids, at), was = new Map<Archer, boolean>(); run(s, 24, () => {
        for (const f of g) { const p = f.peek, on = !!p && p.t > 0; if (on && !was.get(f)) { peeks++; const y = f.yaw, eye = { x: s.hero.p.x, y: s.hero.p.y + s.hero.height * 0.92, z: s.hero.p.z }, side = (k: number): boolean => s.phys.sees(eye, { x: p!.at.x + Math.cos(y) * k, y: p!.at.y + 0.92, z: p!.at.z - Math.sin(y) * k }); if (side(p!.side * 0.3) || side(p!.side * 0.5)) right++; } was.set(f, on); if (s.gang.phase === 'lure' && s.gang.of(f)?.part === 'lurk' && f.tactic === 'hide' && !p) { all++; if (f.exposed(s, s.hero, f.p)) seen++; } }
      });
    } expect(peeks).toBeGreaterThan(6); expect(right / peeks, `${right} of ${peeks}`).toBeGreaterThan(0.8); expect(all).toBeGreaterThan(200); expect(seen / all, `${seen} of ${all}`).toBeLessThan(0.2);
  });
  it('nobody has to be followed: after a while they come anyway, and two at a time loose, never in the same breath', () => {
    for (const [, ids, at] of PLACES.filter((p) => p[1].length > 2)) { const { s, g } = meet(ids, at); let most = 0, last = -9, gap = 9; const was = new Map<Archer, unknown>(); const o = run(s, 40, (t) => { if (s.gang.phase !== 'spring') return; most = Math.max(most, g.filter(shooting).length); for (const f of g) { const a = f.action?.atk ? f.action : null; if (a && was.get(f) !== a) { gap = Math.min(gap, t - last); last = t; } was.set(f, a); } }); const at_ = o.phases.find((p) => p[1] === 'spring')?.[0] ?? 99; expect(at_, `${ids}`).toBeLessThan(18); expect(most).toBeLessThanOrEqual(2); expect(gap).toBeGreaterThan(0.3); }
  });
  it('when one of them falls, the others run', () => { const { s, g } = meet(PLACES[1][1], PLACES[1][2]); run(s, 30, () => s.gang.phase === 'spring', chase(s)); expect(s.gang.phase).toBe('spring'); run(s, 0.5); s.slay(g[0]); run(s, 0.1); expect(s.gang.phase).toBe('scatter'); const rest = g.slice(1), d = rest.map((f) => ({ ...f.p })), off = rest.map(() => false); run(s, 3, () => { rest.forEach((f, k) => { off[k] ||= distXZ(f.p, d[k]) > 1.5 || !f.exposed(s, s.hero, f.p); }); return off.every(Boolean); }); rest.forEach((f, k) => expect(off[k], `${f.spawn.id} stays where it is`).toBe(true)); });
  it('one alone peeks, shoots and hides as ever, and a new day finds none of it', () => { const { s, g } = meet(['go2'], { x: -16, y: -6, z: -44 }); const o = run(s, 20); expect(o.phases.map((p) => p[1])).toEqual(['loose']); expect(o.sfx).toContain('goblin_shoot'); expect(g[0].alive).toBe(true); const t = meet(PLACES[1][1], PLACES[1][2]).s; run(t, 4); t.respawn(); expect(t.gang.size).toBe(0); expect(t.gang.phase).toBe('loose'); });
});
