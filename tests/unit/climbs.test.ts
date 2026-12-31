/** Who gets up where. People pull themselves onto ledges and use ladders, but no wall meant for a partner; and the quest never points back at what is already behind them. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { STUCK } from '../../src/data/quest.ts';
import type { SimEvent } from '../../src/sim/events.ts';
import { emptyInput, type PlayerInput } from '../../src/sim/input.ts';
import type { Vec3 } from '../../src/sim/math.ts';
import { PathFollower } from '../../src/sim/nav.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import { CLIMBS, INTERACTS, LADDERS, ROUTES, type HeroId } from '../../src/world/entities.ts';
import { loadWorld } from '../world.ts';

const HERO: HeroId[] = ['kael', 'nyra', 'bram', 'elara'];
let world: SimWorld, sim: Sim | null = null; beforeAll(async () => { world = await loadWorld(); }); afterEach(() => { sim?.dispose(); sim = null; });
const begin = (h: HeroId, at = 'quest_complete'): Sim => { sim?.dispose(); sim = new Sim(world, h); sim.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL(`../fixtures/${h}.json`, import.meta.url), 'utf8')).quest_complete))!); if (at !== 'quest_complete') { sim.flags.clear(); for (const f of at.split(' ')) sim.flags.add(f); } sim.order = 'stay'; sim.god = true; return sim; };
const tick = (s: Sim, i: Partial<PlayerInput>): SimEvent[] => { for (const f of s.foes) f.dispose(); s.foes.length = 0; s.combatT = 0; s.cine = null; s.dialogue = null; s.tick({ ...emptyInput(), ...i }); return s.drain(); };
const put = (s: Sim, a: Sim['hero'] | Sim['comp'], p: Vec3): void => { if (a === s.hero) s.hero.cancelMantle(); a.body.teleport(p.x, p.y + 0.04, p.z); a.vel.x = a.vel.y = a.vel.z = 0; a.action = null; a.errand = null; a.mode = 'ground'; Object.assign(a.prev, a.p); };

describe('climbing', () => {
  for (const h of HERO) it(`${h} gets up no wall that is meant for a partner`, () => {
    const s = begin(h), out: string[] = [];
    for (const c of CLIMBS) { let best = 0;
      for (const side of [-0.9, 0, 0.9]) for (const skew of [-0.5, 0.5]) {
        put(s, s.hero, { x: c.p[0] + c.n[0] * 1.6 + c.n[1] * side, y: c.p[1] + 0.12, z: c.p[2] + c.n[1] * 1.6 - c.n[0] * side });
        for (let i = 0; i < 260; i++) { s.hero.stamina = s.hero.maxStamina; tick(s, { my: 1, jump: i % 26 < 2, camYaw: Math.atan2(-c.n[0], -c.n[1]) + skew }); best = Math.max(best, s.hero.p.y - c.p[1]); }
      }
      if (best > c.top - c.p[1] - 0.5) out.push(`${c.id}: ${best.toFixed(1)} of ${(c.top - c.p[1]).toFixed(1)} m`);
    }
    expect(out).toEqual([]);
  }, 60_000);

  for (const h of HERO) it(`${h} goes up and down every ladder, and lets go of it`, () => {
    const s = begin(h);
    for (const l of LADDERS) {
      const up = Math.atan2(-l.n[0], -l.n[1]), x = l.p[0] + l.n[0] * 1.5, z = l.p[2] + l.n[1] * 1.5, foot = { x, y: s.phys.ground(x, l.p[1] + 0.3, z, 0.5, 2), z }; put(s, s.hero, foot); let i = 0, held = 0;
      const on = (): boolean => (s.hero.mode as string) === 'climb', stands = (): boolean => (s.hero.mode as string) === 'ground' && !s.hero.climbing;
      for (; i < 480 && !(held && stands()); i++) { tick(s, { my: 1, camYaw: up }); if (on()) held++; } expect(held, `${l.id} taken hold of`).toBeGreaterThan(30); expect(s.hero.p.y, `${l.id} top`).toBeGreaterThan(l.top - 0.3);
      // slowly over the edge and down again
      held = 0; for (i = 0; i < 40; i++) tick(s, { my: 1, camYaw: up }); for (i = 0; i < 900 && !(held && stands()); i++) { tick(s, { my: 0.45, camYaw: Math.atan2(l.p[0] + l.n[0] * 0.5 - s.hero.p.x, l.p[2] + l.n[1] * 0.5 - s.hero.p.z) }); if (on()) held++; }
      expect(held, `${l.id} from above`).toBeGreaterThan(30); expect(Math.abs(s.hero.p.y - foot.y), `${l.id} foot`).toBeLessThan(0.5);
      // half way up: stop, hang on, let go
      put(s, s.hero, foot); for (i = 0; i < 70; i++) tick(s, { my: 1, camYaw: up }); const y = s.hero.p.y; for (i = 0; i < 60; i++) tick(s, {}); expect(on(), `${l.id} hangs on`).toBe(true); expect(Math.abs(s.hero.p.y - y)).toBeLessThan(0.15); tick(s, { jump: true }); for (i = 0; i < 90; i++) tick(s, {}); expect(on()).toBe(false); expect(s.hero.p.y).toBeLessThan(foot.y + 0.4);
    }
  }, 60_000);

  for (const h of HERO.filter((x) => x !== 'elara')) it(`${h}'s partner walks up the steep bank of the stream without having to leap`, () => {
    const s = begin(h); s.order = 'stay'; s.switchTo('companion', true); const c = s.comp, held: string[] = []; let walks = 0;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * 6.283, near = (k: number): Vec3 | null => s.nav.nearest('small', { x: 31.3 + Math.sin(a) * k, y: -19.4, z: -105.7 + Math.cos(a) * k }, 0.7), from = near(2.2), to = near(-2.2); if (!from || !to) continue; const w = s.nav.path('small', from, to); if (!w.complete || w.blocked) continue;
      put(s, c, from); const way = new PathFollower(); walks++; let n = 0;
      for (; n < 480 && Math.hypot(c.p.x - to.x, c.p.z - to.z) > 0.5; n++) { for (const f of s.foes) f.dispose(); s.foes = []; const g = way.update(s.nav, 'small', c.p, to, 1 / 60); tick(s, { my: 1, camYaw: g ? Math.atan2(g.x - c.p.x, g.z - c.p.z) : c.yaw }); }
      if (n >= 480) held.push(`${from.x.toFixed(1)} ${from.z.toFixed(1)}: ${c.p.x.toFixed(1)} ${c.p.y.toFixed(1)} ${c.p.z.toFixed(1)}`);
    }
    expect(walks).toBeGreaterThan(15); expect(held).toEqual([]);
  });
  it('a ladder never is the only way: both ends can be walked to', () => { for (const l of LADDERS) { const a = world.nav.nearest('human', { x: l.p[0] + l.n[0], y: l.p[1] + 0.2, z: l.p[2] + l.n[1] }, 1.5)!, b = world.nav.nearest('human', { x: l.p[0] - l.n[0], y: l.top, z: l.p[2] - l.n[1] }, 1.5)!, r = world.nav.path('human', a, b); expect(r.complete, l.id).toBe(true); expect(Math.abs(a.y - l.p[1])).toBeLessThan(1); expect(Math.abs(b.y - l.top)).toBeLessThan(1); } });
});

describe('the way on', () => {
  it('is never behind you, however you came past it', () => {
    const s = begin('elara', 'quest_started supplies entered_mines learned_switch gate1_open seen_upper seen_grotto seen_water'); expect(s.story.step.id).toBe('water');
    s.flags.delete('seen_water'); expect(s.story.step.id).toBe('camp'); s.flags.delete('seen_grotto'); expect(s.story.step.id).toBe('upper');
    s.flags.add('gate2_open'); expect(s.story.step.id).toBe('camp'); s.flags.add('lift_on').add('ww_power').add('seen_water').add('seen_chasm').add('relic_taken'); expect(s.story.step.id).toBe('origin');
  });
  it('leads the partner to the opening and through the passage, bend by bend', () => {
    for (const h of HERO) for (const [id, stage] of [['intake', 'gate1_open seen_water'], ['brake', 'gate1_open seen_water ww_pin ww_flow']] as const) {
      const s = begin(h, `quest_started entered_mines ${stage}`), c = s.comp, r = ROUTES[id][c.def.id]; put(s, s.hero, { x: -4.4, y: -26, z: -110.6 }); put(s, c, { x: -3, y: -26, z: -108 }); const goal = id === 'intake' ? [-4, -125] : [-25.96, -106];
      const o = s.objective(); expect(o.who).toBe('companion'); expect(o.hint).not.toBe(''); expect(Math.hypot(o.at.x - r[1][0], o.at.z - r[1][2])).toBeLessThan(0.1);
      for (let i = 1; i < r.length; i++) { put(s, c, { x: r[i][0], y: r[i][1], z: r[i][2] }); const at = s.objective().at, n = i + 1 < r.length - 1 ? [r[i + 1][0], r[i + 1][2]] : goal; expect(Math.hypot(at.x - n[0], at.z - n[1]), `${id} ${h} ${i}`).toBeLessThan(0.1); }
    }
  });
  it('is told at the machine: who can help, where, and with which button', () => {
    for (const h of HERO) { const s = begin(h, 'quest_started entered_mines gate1_open learned_switch seen_water'); put(s, s.hero, { x: -4.4, y: -26, z: -110.9 }); const seen: SimEvent[] = []; for (let i = 0; i < 420; i++) seen.push(...tick(s, { interact: i === 20 }));
      const say = seen.find((e) => e.t === 'bark'), hint = seen.filter((e) => e.t === 'hint').map((e) => (e as { id: string }).id); expect(say && 'text' in say ? say.text : '').toBe(s.story.fill(STUCK.ww_pin[s.comp.def.id])); expect(hint).toContain('become'); expect(INTERACTS.some((i) => i.id === 'ww_crank')).toBe(true);
      s.switchTo('companion'); expect(s.drain().some((e) => e.t === 'hint' && e.id === { kael: 'dig', bram: 'dig', nyra: 'climb', elara: 'fly' }[h])).toBe(true); s.story.set('ww_pin'); expect(s.drain().some((e) => e.t === 'hint' && e.id === 'back')).toBe(true); expect(s.objective().id).toBe('ww_flow'); expect(s.objective().who).toBe('human'); }
  });
});
