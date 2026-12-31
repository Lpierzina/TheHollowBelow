/** Every lever, wheel, plate and lid: whoever may use it can walk up to it from wherever the prompt shows, takes hold of it, and it does what it says. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { HEROES } from '../../src/data/heroes.ts';
import { emptyInput, type PlayerInput } from '../../src/sim/input.ts';
import { dist, distXZ, type Vec3 } from '../../src/sim/math.ts';
import { parseSave } from '../../src/sim/save.ts';
import { Sim, type SimWorld } from '../../src/sim/sim.ts';
import { travel } from '../../src/sim/work.ts';
import { DOORS, INTERACTS, type HeroId, type InteractDef } from '../../src/world/entities.ts';
import { loadWorld } from '../world.ts';

const HERO: HeroId[] = ['kael', 'nyra', 'bram', 'elara'], AFTER = ['conduit_fen', 'conduit_onyx', 'conduit_bristle', 'conduit_rune'];
let world: SimWorld, sim: Sim | null = null; beforeAll(async () => { world = await loadWorld(); }); afterEach(() => { sim?.dispose(); sim = null; });
const begin = (h: HeroId): Sim => { sim?.dispose(); sim = new Sim(world, h); sim.load(parseSave(JSON.stringify(JSON.parse(readFileSync(new URL(`../fixtures/${h}.json`, import.meta.url), 'utf8')).quest_started))); sim.order = 'stay'; sim.god = true; return sim; };
const run = (s: Sim, n: number, i: Partial<PlayerInput> = {}): void => { for (let k = 0; k < n; k++) { s.tick({ ...emptyInput(), ...i }); s.drain(); for (const f of s.foes) f.dispose(); s.foes.length = 0; s.combatT = 0; } };
const put = (s: Sim, a: Sim['hero'] | Sim['comp'], p: Vec3): void => { a.body.teleport(p.x, p.y + 0.04, p.z); a.vel.x = a.vel.y = a.vel.z = 0; a.action = null; a.errand = null; a.airT = 0; if (a.mode !== 'ground') a.mode = 'ground'; Object.assign(a.prev, a.p); };
/** The state of the world just before a mechanism is due. */
function ready(s: Sim, i: InteractDef, less: string[] = []): void {
  s.flags.clear(); s.temp.clear(); s.mech.clear(); s.dialogue = null; s.cine = null; const story = [...new Set(INTERACTS.flatMap((x) => x.set ?? []))], order = INTERACTS.findIndex((x) => x.id === i.id);
  for (const x of INTERACTS.slice(0, order)) for (const f of [...(x.need ?? []), ...(x.set ?? [])]) s.flags.add(f); for (const f of ['quest_started', 'miner_found', 'ww_flow', 'ww_power', 'ww_brake', 'ww_pin', 'warden_gate', 'vault_open', 'dug_arena_b']) if (!i.not?.includes(f)) s.flags.add(f);
  for (const f of i.need ?? []) if (f === 'vault_key') s.items.vault_key = 1; else s.flags.add(f); for (const f of [...(i.not ?? []), ...(i.set ?? []), ...less]) s.flags.delete(f); expect(story.length).toBeGreaterThan(5);
  s.liftY = i.id === 'lift_call_bottom' ? -6 : -28; Object.assign(s, { liftGoal: s.liftY, liftHold: 0 }); (s as unknown as { syncWorld(b: boolean): void }).syncWorld(true);
}
/** Places round about a mechanism where the prompt shows and somebody can really stand. */
function spots(s: Sim, i: InteractDef, human: boolean): Vec3[] {
  const a = human ? s.hero : s.comp, out: Vec3[] = [];
  for (const r of [0.92, 0.7]) for (let k = 0; k < 16; k++) {
    const w = (k * Math.PI) / 8, n = world.nav.nearest(human ? 'human' : 'small', { x: i.p[0] + Math.sin(w) * i.r * r, y: i.p[1], z: i.p[2] + Math.cos(w) * i.r * r }, 1); if (!n || !world.nav.connected(human ? 'human' : 'small', n) || out.some((o) => distXZ(o, n) < 0.5)) continue;
    put(s, a, n); run(s, 14); if (distXZ(a.p, n) > 0.25 || !a.body.grounded || s.story.prompt(a)?.def?.id !== i.id) continue; out.push({ ...n });
  }
  return out;
}
const CASES = INTERACTS.filter((i) => i.time && !AFTER.includes(i.id)).flatMap((i) => HERO.flatMap((h) => (i.who === 'any' ? ['human', 'companion'] : [i.who]).map((who) => [`${i.id}: ${who === 'human' ? h : HEROES[h].companion}`, i, h, who === 'human'] as const)));

describe('working a mechanism', () => {
  it.each(CASES)('%s', (_n, i, h, human) => {
    const s = begin(h); s.control = human ? 'human' : 'companion'; const a = human ? s.hero : s.comp, o = { x: 0, y: 0, z: 0 }; ready(s, i); put(s, human ? s.comp : s.hero, { x: 0, y: 0, z: 70 }); const from = spots(s, i, human).slice(0, 6); expect(from.length, 'places to use it from').toBeGreaterThan(0);
    for (const p of from) {
      ready(s, i); put(s, a, p); run(s, 6); const q = s.story.prompt(a); expect(q?.def?.id).toBe(i.id); s.story.use(a, q!); let n = 0; while (a.errand && n++ < 120) run(s, 1); const at = `from ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`;
      expect(a.action?.job, `${at}: walks up to it (stopped at ${a.p.x.toFixed(2)}, ${a.p.z.toFixed(2)})`).toBeDefined(); expect(n / 60).toBeLessThan(2.2); const j = a.action!.job!; let far = 0, jump = 0, last = { ...a.p }, seen = 0;
      while (a.action?.job && seen++ < 400) { const k = travel(a.action.t / a.action.dur); if (a.action.t > 0.3) for (const side of [0, 1] as const) if ((j.hands ? j.hands & (1 << side) : side === 0) && j.grip(k, side, o) > 0.9) far = Math.max(far, Math.hypot(o.x - a.p.x, o.z - a.p.z)); run(s, 1); jump = Math.max(jump, dist(a.p, last)); last = { ...a.p }; }
      expect(far, `${at}: reach`).toBeLessThan(human ? 0.95 : 1.2); expect(jump, `${at}: moves smoothly`).toBeLessThan(0.16); for (const f of i.set ?? []) expect(s.has(f), f).toBe(true); if (i.motion && !i.spring) expect(s.mech.get(i.mech ?? i.id)?.t).toBe(1);
      const ground = world.phys.ground(a.p.x, a.p.y, a.p.z, 0.5, 3); expect(Number.isFinite(ground), `${at}: ends up on the floor`).toBe(true);
    }
  });
});
describe('what they do', () => {
  it('every door has something that opens it', () => { const by = new Set([...INTERACTS.flatMap((i) => i.set ?? []), 'miner_found', 'ww_flow', 'warden_gate', 'warden_dead']); for (const d of DOORS) expect(by.has(d.flag), d.id).toBe(true); });
  it('a lever that springs back can be pulled again', () => {
    const s = begin('kael'), i = INTERACTS.find((x) => x.id === 'lift_call_top')!; ready(s, i); const p = spots(s, i, true)[0]; ready(s, i); put(s, s.hero, p); run(s, 6); s.story.use(s.hero, s.story.prompt(s.hero)!); let back = false; for (let n = 0; n < 300; n++) { run(s, 1); back ||= !!s.mech.get(i.id)?.back; } expect(back).toBe(true); expect(s.mech.has(i.id)).toBe(false); expect(s.liftAt('bottom')).toBe(false);
  });
  it.each([['ww_crank', 'ww_flow', ['ww_pin']], ['ww_lever', 'ww_power', ['ww_brake']]] as const)('%s gives a little while it is held fast, and no more', (id, flag, less) => {
    const s = begin('kael'), i = INTERACTS.find((x) => x.id === id)!; ready(s, i, [...less]); const p = spots(s, i, true)[0]; ready(s, i, [...less]); put(s, s.hero, p); run(s, 6); s.story.use(s.hero, s.story.prompt(s.hero)!); let most = 0; for (let n = 0; n < 200; n++) { run(s, 1); const m = s.mech.get(id); if (m) most = Math.max(most, travel(m.t, m.jam)); }
    expect(most).toBeGreaterThan(0.02); expect(most).toBeLessThan(0.1); expect(s.mech.has(id)).toBe(false); expect(s.has(flag)).toBe(false);
  });
  it('let go of halfway, a mechanism falls back and nothing opens', () => {
    const s = begin('kael'), i = INTERACTS.find((x) => x.id === 'gate3_lever')!; ready(s, i); const p = spots(s, i, true)[0]; ready(s, i); put(s, s.hero, p); run(s, 6); s.story.use(s.hero, s.story.prompt(s.hero)!); let n = 0; while (!(s.mech.get(i.id)?.t ?? 0 > 0.5) && n++ < 200) run(s, 1); run(s, 20); s.hero.action = null; s.hero.stagger = 0.4; run(s, 90); expect(s.mech.has(i.id)).toBe(false); expect(s.has('return_open')).toBe(false);
    put(s, s.hero, p); s.hero.stagger = 0; run(s, 6); s.story.use(s.hero, s.story.prompt(s.hero)!); run(s, 200); expect(s.has('return_open')).toBe(true);
  });
  it('from on top of a crate or a winch they climb down and walk to it; a lever out of reach is never pulled', () => {
    const s = begin('nyra'), i = INTERACTS.find((x) => x.id === 'lift_start')!; ready(s, i); put(s, s.hero, { x: -34.15, y: -26.96, z: -60.9 }); run(s, 4); const o = { x: 0, y: 0, z: 0 }; let far = 0, jobs = 0;
    for (let t = 0; t < 4 && !s.has('lift_on'); t++) { const q = s.story.prompt(s.hero); if (q?.def?.id !== i.id) { put(s, s.hero, { x: -34.15, y: -26.96, z: -62.84 }); run(s, 2); continue; } s.story.use(s.hero, q); for (let n = 0; n < 300 && (s.hero.errand || s.hero.action); n++) { const a = s.hero.action; if (a?.name === 'lever' && a.t > 0.3) { jobs++; expect(a.job).toBeDefined(); a.job!.path(0, { x: 0, y: 0, z: 0, yaw: 0 }); const side = a.job!.hands & 1 ? 0 : 1; if (a.job!.grip(travel(a.t / a.dur), side, o) > 0.9) far = Math.max(far, Math.hypot(o.x - s.hero.p.x, o.z - s.hero.p.z)); } run(s, 1); } }
    expect(jobs).toBeGreaterThan(20); expect(far).toBeLessThan(0.95); expect(s.has('lift_on')).toBe(true);
  });
  it('a saved game remembers what has been worked', () => { const s = begin('kael'); for (const f of ['gate1_open', 'ww_flow', 'ww_power', 'vault_looted', 'lift_on', 'ws_hidden']) s.flags.add(f); const d = parseSave(JSON.stringify(s.capture(1))), t = new Sim(world, 'kael'); try { t.load(d); for (const id of ['gate1_release', 'ww_crank', 'ww_lever', 'vault_chest', 'hidden_switch']) expect(t.mech.get(id)?.t, id).toBe(1); expect(t.mech.has('lift_start')).toBe(false); expect(t.doorT.get('gate1')).toBe(1); } finally { t.dispose(); } });
});
