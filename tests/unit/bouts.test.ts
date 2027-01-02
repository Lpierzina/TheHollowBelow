/** What a fight promises: nobody keeps doing the same thing, everything is announced, and no defence is a wall. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { hatch } from '../../src/sim/ambush.ts';
import { COMPANIONS } from '../../src/data/companions.ts';
import { ENEMIES } from '../../src/data/enemies.ts';
import { HEROES } from '../../src/data/heroes.ts';
import { Enemy } from '../../src/sim/enemy.ts';
import { emptyInput, type PlayerInput } from '../../src/sim/input.ts';
import { distXZ, yawTo } from '../../src/sim/math.ts';
import { Repertoire, quirk, timed } from '../../src/sim/moves.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import type { EnemyKind, HeroId } from '../../src/world/entities.ts';
import { WARDEN_HOME, Warden } from '../../src/sim/warden.ts';
import { loadWorld } from '../world.ts';

let world: SimWorld, sim: Sim | null = null; beforeAll(async () => { world = await loadWorld(); }); afterEach(() => { sim?.dispose(); sim = null; });
const HALL = { x: -60.5, y: -28.5, z: -79.5 }, quiet = (s: Sim): void => { (s as unknown as { spawnT: number }).spawnT = 1e9; };
/** One adventurer and one creature on open floor, `gap` metres apart, nobody else about. */
function bout(h: HeroId, kind: EnemyKind, gap = 3, alone = true): [Sim, Enemy] {
  sim?.dispose(); const s = sim = new Sim(world, h); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL(`../fixtures/${h}.json`, import.meta.url), 'utf8')).lift_on))); s.order = 'stay'; quiet(s);
  const q = world.nav.nearest('human', HALL, 3)!; for (const [a, o] of [[s.hero, 0], [s.comp, alone ? 14 : 1.5]] as const) { const r = world.nav.nearest('human', { x: q.x + 1.5 + o, y: q.y, z: q.z + (o > 3 ? 0 : o) }, 6)!; a.body.teleport(r.x, r.y + 0.05, r.z); Object.assign(a.prev, a.p); a.vel.x = a.vel.y = a.vel.z = 0; }
  for (const f of s.foes) f.dispose(); s.foes.length = 0; const e = hatch({ id: 'test', kind, p: [q.x + 1.5 - gap, q.y, q.z], group: 'test' }, world.phys); s.foes.push(e); e.yaw = yawTo(e.p, s.hero.p); s.hero.hp = s.hero.maxHp; s.hero.yaw = s.hero.prevYaw = yawTo(s.hero.p, e.p); e.alarm(s, s.hero, false); return [s, e];
}
const run = (s: Sim, sec: number, i: () => Partial<PlayerInput>, each?: () => boolean | void): string[] => { const o: string[] = []; for (let n = 0; n < sec * 60; n++) { s.tick({ ...emptyInput(), ...i() }); quiet(s); for (const e of s.drain()) if (e.t === 'sfx') o.push(e.id); if (each?.()) break; } return o; };
/** Collects the names of what somebody starts to do. */
const log = (of: () => { action: { name: string } | null }): [string[], () => void] => { const seen: string[] = []; let was: unknown = null; return [seen, () => { const a = of().action; if (a && a !== was) seen.push(a.name); was = a; }]; };
const KINDS: EnemyKind[] = ['skitterer', 'stalker', 'crawler', 'goblin', 'raider', 'orc'], ALL: EnemyKind[] = [...KINDS, 'thornshot', 'pothelm', 'warbraid', 'skullmother', 'champion', 'longbow'], PAIRS: HeroId[] = ['kael', 'nyra', 'bram', 'elara'];
const most = (l: string[]): number => { let b = 0, n = 0; l.forEach((x, i) => { n = i && l[i - 1] === x ? n + 1 : 1; b = Math.max(b, n); }); return b; };

describe('what they do', () => {
  it('remembers what it did last and does something else', () => {
    const r = new Repertoire(), l: string[] = []; for (let i = 0; i < 600; i++) { const x = r.pick([{ id: 'a', w: 1 }, { id: 'b', w: 1 }, { id: 'c', w: 0.6 }])!; r.note(x); l.push(x); }
    expect(l.filter((x, i) => i && l[i - 1] === x).length / l.length).toBeLessThan(0.16); for (const x of 'abc') expect(l.filter((y) => y === x).length).toBeGreaterThan(90); expect(r.pick([])).toBeNull(); expect(r.pick([{ id: 'a', w: 0 }])).toBe('a');
  });
  it.each(KINDS)('%s: has several ways to attack, uses them, and does not repeat itself', (kind) => {
    const all = ENEMIES[kind].attacks.map((k) => k.anim); expect(all.length).toBeGreaterThanOrEqual(kind === 'crawler' ? 4 : 5 - (kind === 'stalker' ? 1 : 0)); const used = new Set<string>(); let l: string[] = [], sum = 0, n = 0;
    const least = Math.min(4, all.length - 1); // the rarer moves are given three to eight fights to turn up
    for (; n < 8 && (n < 3 || used.size < least); n++) { const [s, e] = bout('bram', kind, 3 + (n % 3) * 1.5); s.god = true; const [seen, look] = log(() => e); let t = 0; run(s, kind === 'goblin' ? 45 : 26, () => ({ camYaw: yawTo(s.hero.p, e.p), my: (t++ % 200) < 40 ? (t % 400 < 200 ? -1 : 1) : 0, mx: (t % 330) > 280 ? 1 : 0 }), look); l = seen.filter((x) => all.includes(x)); l.forEach((x) => used.add(x)); if (process.env.SAY) console.log(kind, l.join(' ')); sum += l.length; expect(l.length).toBeGreaterThan(kind === 'goblin' ? 0 : 2); expect(most(l)).toBeLessThanOrEqual(4); }
    expect(used.size).toBeGreaterThanOrEqual(least); expect(sum / n, 'attacks in a fight, on average').toBeGreaterThan(kind === 'goblin' ? 1 : 4); // one fight may be quiet, not all of them
  });
  it('never strikes without a warning, not even in the middle of a string', () => {
    for (const d of Object.values(ENEMIES)) for (const k of d.attacks) { expect(k.windup * 0.72 * 0.92, `${d.kind} ${k.anim}`).toBeGreaterThan(0.24); for (const [n] of k.then ?? []) expect(d.attacks.some((m) => m.anim === n), n).toBe(true); if (k.feint) expect(k.feint.p).toBeLessThan(0.35); }
    const k = ENEMIES.stalker.attacks[0], t = Array.from({ length: 300 }, () => timed(k).windup / k.windup); expect(Math.min(...t)).toBeGreaterThan(0.91); expect(Math.max(...t)).toBeLessThan(1.31); expect(new Set(t.map((x) => x.toFixed(2))).size).toBeGreaterThan(10);
  });
  it('no two of a kind are quite the same, and each one stays as it is', () => {
    const at = (x: number): number => quirk([x, -6, -30], 1); expect(at(3)).toBe(at(3)); const v = Array.from({ length: 40 }, (_, i) => at(i * 1.3)); expect(Math.min(...v)).toBeLessThan(0.2); expect(Math.max(...v)).toBeGreaterThan(0.8);
  });
});

describe('how they defend themselves', () => {
  it.each(['skitterer', 'stalker', 'crawler', 'goblin', 'raider', 'thornshot', 'pothelm'] as const)('%s: gets out of the way of some blows, and most still land', (kind) => {
    const D = ENEMIES[kind].defend!, names = D.map((d) => d.anim); let swings = 0, landed = 0, wards = 0;
    // real fights, to the end: whoever is kept alive for ever spends it reeling
    for (let n = 0; n < (ENEMIES[kind].hp < 60 || kind === 'thornshot' ? 36 : 10); n++) { const [s, e] = bout(n % 2 ? 'kael' : 'nyra', kind, 1.8 + (n % 5) * 0.5); s.god = true; const [seen, look] = log(() => e), [mine, mark] = log(() => s.hero); let hp = e.hp;
      run(s, 14, () => ({ camYaw: yawTo(s.hero.p, e.p), my: distXZ(s.hero.p, e.p) > 1.5 ? 1 : 0, light: s.playSeconds % 0.5 < 0.03 }), () => { look(); mark(); if (e.hp < hp) landed++; hp = e.hp; return !e.alive; });
      swings += mine.filter((x) => /light|dash/.test(x)).length; wards += seen.filter((x) => names.includes(x)).length; }
    if (process.env.SAY) console.log(kind, 'swings', swings, 'landed', landed, 'wards', wards); expect(wards).toBeGreaterThan(3); expect(landed / swings).toBeGreaterThan(0.3); expect(wards / swings).toBeLessThan(0.45);
  });
  it('a heavy blow goes through what stops a light one', () => {
    const [s, e] = bout('bram', 'skitterer', 1.4), d = ENEMIES.skitterer.defend!.find((x) => x.kind === 'block')!, hit = (brk: number, dmg: number): number => { e.hp = e.maxHp; e.stagger = 0; const a = e.begin(d.anim, d.time); a.ward = d; a.t = d.time * (d.from + d.to) / 2; e.yaw = yawTo(e.p, s.hero.p); return e.take(s, dmg, 5, brk, s.hero, s.hero.p).dmg; };
    const light = hit(0, 10); expect(light).toBeGreaterThan(0); expect(light).toBeLessThan(6); expect(hit(0.5, 10)).toBeGreaterThan(light * 1.5);
  });
  it('nothing is dodged from behind', () => {
    let away = 0; for (let n = 0; n < 10; n++) { const [s, e] = bout('nyra', 'stalker', 1.6); e.state = 'idle'; e.target = null; e.yaw = e.prevYaw = yawTo(s.hero.p, e.p); const hp = e.hp; run(s, 0.7, () => ({ camYaw: yawTo(s.hero.p, e.p), light: s.playSeconds >= 0 }), () => e.hp < hp); if (e.hp === hp) away++; } expect(away).toBeLessThanOrEqual(1);
  });
});

describe('the adventurers', () => {
  it.each(PAIRS)('%s: two strings of blows, one out of a run, one out of a guard, two heavy ones', (h) => {
    const d = HEROES[h]; for (const k of [...d.lights, ...d.others, d.dash, d.riposte, d.swing, d.heavy]) expect(k.dmg, k.anim).toBeGreaterThan(0); expect(new Set([...d.lights, ...d.others, d.dash, d.riposte, d.heavy, d.swing].map((k) => k.anim)).size).toBe(10);
    const [s, e] = bout(h, 'crawler', 1.9); s.god = true; const [seen, look] = log(() => s.hero); run(s, 26, () => ({ camYaw: yawTo(s.hero.p, e.p), my: distXZ(s.hero.p, e.p) > 2 ? 1 : 0, light: s.playSeconds % 0.33 < 0.03 && s.playSeconds % 7 < 5.6 }), () => { look(); if (e.alive) e.hp = e.maxHp; e.stagger = 0; });
    const a = seen.filter((x) => d.lights.some((k) => k.anim === x)).length, b = seen.filter((x) => d.others.some((k) => k.anim === x)).length; expect(a).toBeGreaterThan(3); expect(b).toBeGreaterThan(3);
    run(s, 0.8, () => ({})); const [then, mark] = log(() => s.hero); s.hero.held(1, true); s.hero.action = null; run(s, 0.3, () => ({ camYaw: s.hero.yaw, light: true }), mark); expect(then[0]).toBe(d.riposte.anim);
    run(s, 2.2, () => ({})); const [fast, eye] = log(() => s.hero); s.hero.stamina = s.hero.maxStamina; run(s, 1.4, () => ({ camYaw: Math.PI / 2, my: 1, sprint: true, light: s.hero.speed > d.run * 1.15 }), () => { eye(); return fast.length > 0; }); expect(fast[0]).toBe(d.dash.anim);
  });
  it('a caught blow is answered harder than an ordinary one is struck', () => { for (const d of Object.values(HEROES)) { const n = d.riposte.beats?.length ?? 1; expect((d.riposte.dmg + d.riposte.poise) * n, d.id).toBeGreaterThan((d.lights[0].dmg + d.lights[0].poise) * 1.5); } });
  it.each(PAIRS)("%s's companion: mixes its attacks", (h) => {
    const c = COMPANIONS[HEROES[h].companion as keyof typeof COMPANIONS], own = [c.light, c.light2, c.heavy, c.heavy2].map((k) => k.anim), names = new Set<string>(); for (let n = 0; n < 6 && (n < 3 || own.filter((x) => names.has(x)).length < 3); n++) { const [s, e] = bout(h, 'crawler', 2.5, false); s.god = true; s.order = 'follow'; const [seen, look] = log(() => s.comp); run(s, 22, () => ({ camYaw: yawTo(s.hero.p, e.p) }), () => { look(); if (e.alive) e.hp = e.maxHp; }); seen.forEach((x) => names.add(x)); }
    expect(own.filter((x) => names.has(x)).length, [...names].join(' ')).toBeGreaterThanOrEqual(3);
  });
});

describe('the Stone Warden', () => {
  /** Awake, in the given phase, with an adventurer who cannot die going in and out in front of it. */
  const boss = (n: number): [Sim, Warden] => {
    sim?.dispose(); const s = sim = new Sim(world, 'bram'); s.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL('../fixtures/bram.json', import.meta.url), 'utf8')).warden_gate))); s.order = 'stay'; s.god = true; quiet(s); for (const f of s.foes) f.dispose(); s.foes.length = 0;
    const q = world.nav.nearest('human', { x: WARDEN_HOME.x, y: WARDEN_HOME.y, z: WARDEN_HOME.z + 5 }, 4)!; for (const a of [s.hero, s.comp]) { a.body.teleport(q.x, q.y + 0.05, q.z); Object.assign(a.prev, a.p); } const w = s.warden = new Warden(world.phys); s.foes.push(w); s.temp.add('boss_on'); w.wake(s); w.phase_ = n; w.hp = w.maxHp * [0, 1, 0.6, 0.3][n]; return [s, w];
  };
  it.each([[1, 5], [2, 6], [3, 7]])('phase %i: at least %i different attacks, and none three times running', (n, least) => {
    const used = new Set<string>(); for (let m = 0; m < 3 && used.size < least; m++) {
    const [s, w] = boss(n), hp = w.hp, [seen, look] = log(() => w); let t = 0; run(s, 100, () => { t++; const far = distXZ(s.hero.p, w.p), near = t % 900 < 560; return { camYaw: yawTo(s.hero.p, w.p), my: near ? (far > 3.2 ? 1 : 0) : far < 9 ? -1 : 0 }; }, () => { look(); w.hp = hp; });
    const l = seen.filter((x) => !['rise', 'roar', 'stagger', 'hit', 'sleep'].includes(x)); l.forEach((x) => used.add(x)); expect(new Set(l).size, l.join(' ')).toBeGreaterThanOrEqual(least - 1); expect(most(l), l.join(' ')).toBeLessThanOrEqual(3); }
    expect(used.size, [...used].join(' ')).toBeGreaterThanOrEqual(least);
  });
  it('takes cover behind its slab when it is hammered on, and then drives it forward', () => {
    let up = 0, shoved = 0; for (let n = 0; n < 4; n++) { const [s, w] = boss(1), hp = w.hp, [seen, look] = log(() => w); let was = false, stopped = 0, full = 0; run(s, 40, () => ({ camYaw: yawTo(s.hero.p, w.p), my: distXZ(s.hero.p, w.p) > 2.8 ? 1 : 0, light: s.playSeconds % 0.4 < 0.03 }), () => { look(); if (w.guarding && !was) up++; const lost = hp - w.hp; if (lost > 0) { if (w.guarding) stopped = Math.max(stopped, lost); else full = Math.max(full, lost); } was = w.guarding; w.hp = hp; }); if (stopped && full) expect(stopped).toBeLessThan(full); if (seen.includes('shove')) shoved++; }
    expect(up).toBeGreaterThan(1); expect(shoved).toBeGreaterThan(0);
  });
  it('loses armour with each phase, where it stands, and shows how far it has been worn down', () => {
    const [s, w] = boss(1); run(s, 4, () => ({})); const fell: number[] = [], step = (): void => { s.tick(emptyInput()); for (const e of s.drain()) if (e.t === 'fx' && e.id === 'shed') { fell.push(w.phase_); expect(Math.hypot(e.x - w.p.x, e.z - w.p.z)).toBeLessThan(2); expect(e.y - w.p.y).toBeGreaterThan(1); } };
    expect(w.extra.broken).toBe(0); w.hp = w.maxHp * 0.69; for (let i = 0; i < 90; i++) step(); expect(w.phase_).toBe(2); expect(w.extra.broken).toBe(2); expect(w.extra.wound).toBeGreaterThan(0.25);
    w.hp = w.maxHp * 0.33; w.exposed = 0; for (let i = 0; i < 90; i++) step(); expect(w.phase_).toBe(3); expect(w.extra.broken).toBe(3); expect(fell.filter((n) => n === 2).length).toBe(3); expect(fell.filter((n) => n === 3).length).toBe(4);
  });
});

describe('edges and channels', () => {
  const put = (a: { body: { teleport(x: number, y: number, z: number): void } }, x: number, y: number, z: number): void => a.body.teleport(x, y + 0.05, z);
  it.each(ALL)('%s: goes round the mill race instead of walking into it', (kind) => {
    const [s, e] = bout('bram', kind); s.god = true; put(s.hero, -13, -26, -107); put(s.comp, 4, -23, -101); put(e, -5.5, -26, -107); Object.assign(e.home, { x: -5.5, y: -26, z: -107 }); e.alarm(s, s.hero, false); let low = 0, over = false;
    run(s, 14, () => ({ camYaw: yawTo(s.hero.p, e.p) }), () => { if (!over && e.p.z < -102) low = Math.min(low, e.p.y); over ||= e.p.x < -10.9 && e.p.y > -26.6; return over; });
    expect(low).toBeGreaterThan(-26.9); if (!['goblin', 'thornshot', 'warbraid', 'longbow'].includes(kind)) expect(over).toBe(true); /* who shoots does not need to cross */
  });
  it('whoever comes to stand with the middle just over the rim steps back onto firm ground and is not thrown in', () => {
    const [s, e] = bout('bram', 'skitterer'), fell: string[] = []; s.god = true; put(s.hero, -13.4, -26, -106); put(s.comp, 4, -23, -101);
    for (const z of [-109.76, -109.3, -108.6]) for (let k = 0; k <= 16; k++) { const x = -10.84 + k * 0.02; put(e, x, -25.95, z); e.vel.x = e.vel.y = e.vel.z = 0; e.action = null; Object.assign(e.home, { x: -12.4, y: -26, z }); e.alarm(s, s.hero, false); let low = 0; run(s, 0.7, () => ({}), () => { low = Math.min(low, e.p.y); }); if (low < -26.6) fell.push(`${x.toFixed(2)} ${z}`); }
    expect(fell).toEqual([]);
  });
  it.each(ALL)('%s: climbs out again when it is knocked in', (kind) => {
    const [s, e] = bout('bram', kind); s.god = true; put(s.hero, -12.6, -26, -106); put(s.comp, 4, -23, -101); put(e, -12, -26, -108.5); Object.assign(e.home, { x: -12, y: -26, z: -108.5 }); run(s, 0.6, () => ({})); put(e, -9.6, -28.2, -108.3); let out = 99, n = 0;
    run(s, 8, () => ({}), () => { n++; if (e.body.grounded && e.p.y > -26.6) { out = Math.min(out, n / 60); } }); expect(out).toBeLessThan(kind === 'goblin' ? 7 : 5) /* one archer in twenty first keeps its head down for about five seconds */; expect(e.p.y).toBeGreaterThan(-26.6);
  });
});
