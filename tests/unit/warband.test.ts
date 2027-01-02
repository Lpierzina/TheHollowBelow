/** The five women of the goblins and the orcs: each fights the way she should, with everything she carries, and every companion knows what to do with her. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { borrowed } from '../../src/audio/engine.ts';
import { ENEMIES } from '../../src/data/enemies.ts';
import { hatch } from '../../src/sim/ambush.ts';
import { Archer } from '../../src/sim/archer.ts';
import type { Enemy } from '../../src/sim/enemy.ts';
import type { SimEvent } from '../../src/sim/events.ts';
import { emptyInput, type PlayerInput } from '../../src/sim/input.ts';
import { distXZ, yawTo, type Vec3 } from '../../src/sim/math.ts';
import { big, frail } from '../../src/sim/prowl.ts';
import { Raider } from '../../src/sim/raider.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import { Champion, Skullmother } from '../../src/sim/warband.ts';
import { AMBUSHES, SPAWNS, type EnemyKind, type HeroId } from '../../src/world/entities.ts';
import { loadWorld } from '../world.ts';

let world: SimWorld, sim: Sim | null = null; beforeAll(async () => { world = await loadWorld(); }); afterEach(() => { sim?.dispose(); sim = null; });
const FIVE = ['thornshot', 'pothelm', 'warbraid', 'skullmother', 'champion'] as const, FIELD: Vec3 = { x: -4, y: -33, z: -152.5 };
const duel = <T extends Enemy = Enemy>(kind: EnemyKind, gap = 6, h: HeroId = 'kael'): [Sim, T] => {
  sim?.dispose(); const s = (sim = new Sim(world, h)); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL(`../fixtures/${h}.json`, import.meta.url), 'utf8')).quest_complete))!); s.god = true; s.order = 'stay'; for (const f of s.foes) f.dispose(); s.foes.length = 0; for (const a of AMBUSHES) s.note(a.id);
  const q = world.nav.nearest('human', FIELD, 2)!; s.hero.body.teleport(q.x, q.y + 0.05, q.z); s.comp.body.teleport(q.x + 9, q.y + 0.05, q.z - 9); for (const a of [s.hero, s.comp]) Object.assign(a.prev, a.p); const e = hatch({ id: 'test', kind, p: [q.x - gap, q.y, q.z], group: 'test', yaw: 90 }, world.phys) as T; s.foes.push(e); s.hero.yaw = s.hero.prevYaw = yawTo(s.hero.p, e.p); e.alarm(s, s.hero, false); return [s, e];
};
const run = (s: Sim, sec: number, each: (e: SimEvent[], t: number) => boolean | void = () => {}, i: () => Partial<PlayerInput> = () => ({})): void => { for (let n = 0; n < sec * 60; n++) { s.cine = null; s.dialogue = null; (s as unknown as { spawnT: number }).spawnT = 1e9; s.tick({ ...emptyInput(), ...i() }); if (each(s.drain(), n / 60)) return; } };
/** Runs after her, or away from her. */
const after = (s: Sim, e: Enemy, near: number) => (): Partial<PlayerInput> => (distXZ(s.hero.p, e.p) > near ? { my: 1, camYaw: yawTo(s.hero.p, e.p) } : {});
const moves = (e: Enemy, into: Set<string>): void => { const n = e.action?.name; if (n) into.add(n); };

describe('the five', () => {
  it.each(FIVE)('%s strikes in more ways than one, and looks after herself', (kind) => {
    const d = ENEMIES[kind]; expect(d.attacks.length).toBeGreaterThanOrEqual(6); expect(d.defend!.length).toBeGreaterThanOrEqual(2); const used = new Set<string>();
    for (let k = 0; k < 3 && used.size < 5; k++) { const [s, e] = duel(kind, 7); run(s, 25, () => { moves(e, used); }, k === 1 ? () => ({}) : after(s, e, 1.5)); } expect([...used].filter((n) => d.attacks.some((a) => a.anim === n)).length, [...used].join(' ')).toBeGreaterThanOrEqual(4);
  }, 40000);
  it.each(FIVE)('%s can be beaten', (kind) => { const [s, e] = duel(kind, 3); e.hp = 5; let t = 0; run(s, 40, () => !e.alive, () => ({ ...after(s, e, 1.4)(), light: ++t % 24 === 0 })); expect(e.alive).toBe(false); });
  it('tallest to shortest, fastest and strongest as they should be', () => {
    const h = (k: EnemyKind): number => ENEMIES[k].height; expect(h('warbraid')).toBeGreaterThan(h('skullmother')); expect(h('skullmother')).toBeGreaterThan(h('champion')); expect(h('thornshot')).toBeGreaterThan(h('goblin')); expect(h('pothelm')).toBeLessThanOrEqual(h('goblin'));
    for (const k of FIVE) if (k !== 'skullmother') expect(ENEMIES.skullmother.run).toBeGreaterThan(ENEMIES[k].run); for (const k of ['warbraid', 'skullmother'] as const) { expect(ENEMIES.champion.hp).toBeGreaterThan(ENEMIES[k].hp); expect(Math.max(...ENEMIES.champion.attacks.map((a) => a.dmg))).toBeGreaterThan(Math.max(...ENEMIES[k].attacks.map((a) => a.dmg))); }
  });
  it('the orc women are climbed on and held by the arm, the goblins dragged off', () => { for (const k of ['warbraid', 'skullmother', 'champion']) expect(big(k)).toBe(true); for (const k of ['thornshot', 'pothelm']) expect(big(k)).toBe(false); const [, e] = duel('skullmother'); expect(frail(e)).toBe(false); });
  it('each of them lives somewhere in the chapter', () => { for (const k of FIVE) expect(SPAWNS.some((x) => x.kind === k) || AMBUSHES.some((a) => a.waves.some((w) => w.who.includes(k))), k).toBe(true); });
  it('every sound they make exists', () => {
    const have = (JSON.parse(readFileSync(new URL('../../public/assets/audio/manifest.json', import.meta.url), 'utf8')) as { sfx: Record<string, unknown> }).sfx, ask = new Set<string>();
    for (const k of FIVE) { for (const x of ['idle', 'step', 'curious', 'alert', 'windup', 'death']) ask.add(`${k}_${x}`); for (const a of [...ENEMIES[k].attacks, ...ENEMIES[k].defend!]) ask.add(a.sfx); } for (const k of ['warbraid', 'skullmother', 'champion']) for (const x of ['wrench', 'leap', 'land']) ask.add(`${k}_${x}`); for (const x of ['taunt', 'laugh', 'flee', 'tumble']) ask.add('thornshot_' + x); for (const x of ['pothelm_taunt', 'axe_wall', 'greatarrow_wall', 'pot_ring']) ask.add(x);
    for (const id of ask) expect(have[borrowed(id)?.[0] ?? id], id).toBeDefined();
  });
});
describe('Thornshot', () => {
  it('shoots, struts about in between and mocks whoever is far enough away', () => { const [s, e] = duel('thornshot', 11); expect(e).toBeInstanceOf(Archer); const did = new Set<string>(); let shots = 0; for (let k = 0; k < 2; k++) run(s, 40, (ev) => { moves(e, did); for (const x of ev) if (x.t === 'sfx' && x.id === 'thornshot_shoot') shots++; }); expect(shots).toBeGreaterThan(3); expect(['strut', 'beckon', 'laugh'].filter((n) => did.has(n)).length, [...did].join(' ')).toBeGreaterThan(0); }, 20000);
});
describe('Pot-Helm', () => {
  it('has the lid up, and what strikes it rings like a pot', () => { const [s, e] = duel('pothelm', 5); expect(e).toBeInstanceOf(Raider); run(s, 20, () => e.guarding && !e.action); expect(e.guarding).toBe(true); const hp = e.hp; const r = e.take(s, 20, 10, 0, s.hero, { x: e.p.x + Math.sin(e.yaw), y: e.p.y, z: e.p.z + Math.cos(e.yaw) }); expect(r.blocked).toBe(true); expect(r.dmg).toBeLessThan(5); expect(e.hp).toBe(hp); expect(s.drain().some((x) => x.t === 'sfx' && x.id === 'pot_ring')).toBe(true); });
});
describe('Warbraid', () => {
  it('keeps to the bow from afar, and the heavy arrow throws people back', () => { const [s, e] = duel('warbraid', 9); let big_ = 0, knives = 0; run(s, 30, () => { if (s.combat.projectiles.some((q) => q.kind === 'greatarrow')) big_++; if (e.extra.other) knives++; }); expect(big_).toBeGreaterThan(5); expect(knives).toBe(0); });
  it('takes the knives when somebody is at her, and the bow again when they are gone', () => {
    const [s, e] = duel('warbraid', 3); const did = new Set<string>(); run(s, 30, () => { moves(e, did); return e.extra.other === 1 && did.size > 4; }, after(s, e, 1.3)); expect(e.extra.other).toBe(1); expect([...did].some((n) => ['attack5', 'attack6', 'attack7', 'attack8'].includes(n))).toBe(true);
    const q = world.nav.nearest('human', { x: e.p.x + 9, y: e.p.y, z: e.p.z }, 4) ?? e.p; run(s, 20, () => { s.hero.body.teleport(q.x, q.y + 0.05, q.z); if (distXZ(s.hero.p, e.p) < 7) e.body.teleport(q.x - 9, q.y + 0.05, q.z); return e.extra.other === 0; }); expect(e.extra.other).toBe(0);
  });
  it('the ball in the braid comes all the way round', () => { const k = ENEMIES.warbraid.attacks.find((a) => a.anim === 'attack3')!; expect(k.arc).toBe(360); expect(k.arm).toBeUndefined(); });
});
describe('Skullmother', () => {
  it('runs rings round people between two blows', () => { const [s, e] = duel<Skullmother>('skullmother', 5); let ring = 0, fast = 0, leap = 0; run(s, 40, () => { if (e.circling) { ring++; if (e.speed > 4.5) fast++; } if (e.action?.name === 'attack7') leap++; }); expect(ring).toBeGreaterThan(90); expect(fast).toBeGreaterThan(30); expect(leap).toBeGreaterThan(0); });
});
describe('the Pit Champion', () => {
  /** Lets her throw one axe, and gives back the axe where it lies. */
  const thrown = (): [Sim, Champion] => { for (let k = 0; k < 4; k++) { const [s, e] = duel<Champion>('champion', 8); run(s, 25, () => e.strewn(s).length > 0 && !e.action); if (e.strewn(s).length) return [s, e]; } throw new Error('she has thrown nothing'); };
  it('lets the others go first, unless somebody strikes her', () => {
    const scene = (): [Sim, Champion, Enemy[]] => { const [s, e] = duel<Champion>('champion', 9); e.state = 'idle'; e.target = null; e.action = null; (e as unknown as { seen: number }).seen = 1.2; e.yaw = e.prevYaw = yawTo(e.p, s.hero.p); const q = s.hero.p, o = [2, 3].map((d, i) => hatch({ id: 'o' + i, kind: 'raider', p: [q.x + d, q.y, q.z + 2], group: 'o', yaw: 0 }, world.phys)); s.foes.push(...o); for (const f of o) f.alarm(s, s.hero, false); return [s, e, o]; };
    const [s, e, o] = scene(), did = new Set<string>(); let stood = 0; run(s, 14, () => { for (const f of o) f.hp = f.maxHp; if (e.watching) { stood++; moves(e, did); } return e.engaged; }); expect(e.engaged).toBe(false); expect(stood).toBeGreaterThan(200); expect(['taunt', 'laugh', 'beckon'].some((n) => did.has(n)), [...did].join(' ')).toBe(true); for (const f of o) { f.hp = 0; s.slay(f); } run(s, 8, () => e.engaged); expect(e.engaged).toBe(true);
    const [t, f] = scene(); run(t, 5, () => f.watching); expect(f.watching).toBe(true); f.take(t, 8, 4, 0, t.hero, t.hero.p); run(t, 1, () => f.engaged); expect(f.engaged).toBe(true);
  }, 20000);
  it('throws an axe, and it is out of her hand and lies where it fell', () => { const [s, e] = thrown(), q = e.strewn(s)[0]; expect(e.extra.gone & (q.k.anim === 'throw_r' ? 1 : 2)).not.toBe(0); const at = { ...q.p }; run(s, 0.5); if (q.dead === 0) expect(distXZ(q.p, at)).toBeLessThan(0.01); });
  it('fetches it when nobody is near', () => { let took = false; for (let k = 0; k < 3 && !took; k++) { const [s, e] = thrown(); let was = e.extra.gone; run(s, 30, () => { const q = e.strewn(s)[0]; if (q) { const a = Math.atan2(q.p.x - s.hero.p.x, q.p.z - s.hero.p.z), h = world.nav.nearest('human', { x: q.p.x + Math.sin(a) * 7, y: q.p.y, z: q.p.z + Math.cos(a) * 7 }, 5); if (h && distXZ(s.hero.p, q.p) < 4) s.hero.body.teleport(h.x, h.y + 0.05, h.z); } if (e.extra.gone < was && e.action?.name === 'fetch') took = true; was = e.extra.gone; return took; }); } expect(took).toBe(true); }, 40000);
  it('with both of them gone she takes the great axe', () => { const [s, e] = duel<Champion>('champion', 3); e.extra.gone = 3; run(s, 6, () => e.extra.other === 1); expect(e.extra.other).toBe(1); const did = new Set<string>(); run(s, 20, () => { moves(e, did); }, after(s, e, 1.5)); expect([...did].some((n) => n.startsWith('great'))).toBe(true); expect([...did].some((n) => n.startsWith('throw'))).toBe(false); });
  it('her axes do not lie about for ever once she is dead', () => { const [s, e] = thrown(); e.hp = 0; s.slay(e); run(s, 16); expect(s.combat.projectiles.length).toBe(0); });
});
