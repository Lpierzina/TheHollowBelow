/**
 * Plays the shipped game inside a browser page. The headless bot is compiled into an asynchronous twin at bundle time
 * (see bundle.mjs), so the same route through the chapter also exercises saves, interface, sound and picture.
 */
import type { Game } from '../../src/app/game.ts';
import { emptyInput, type PlayerInput } from '../../src/sim/input.ts';
import type { HeroId } from '../../src/world/entities.ts';
import { Bot } from '../bot.ts';

type Page = Window & { __hb: Game; __pilot: { log: string[]; done: string; run: typeof run; frames: number; errors: string[] } };
const w = window as unknown as Page, soon = (): Promise<void> => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
class Pilot extends Bot {
  private readonly every: number; private readonly g = w.__hb; screens = new Set<string>();
  constructor(hero: HeroId, every: number) { super(null as never, hero, (window as unknown as Page).__hb.sim!); this.every = every; }
  override get s() { return this.g.sim!; }
  override async tick(i: Partial<PlayerInput> = {}): Promise<void> {
    const g = this.g, before = g.sim; this.sim = g.sim!; let guard = 0;
    while (g.ui.screen !== 'play') { this.screens.add(g.ui.screen); g.ui.nav('back'); await soon(); g.pilot({}, 0.25); if (guard++ > 400) throw new Error(`stuck on screen ${g.ui.screen}`); }
    const draw = this.ticks % this.every === 0; g.pilot({ ...emptyInput(), ...i }, draw ? this.every / 60 : 0); this.ticks++; if (draw) { w.__pilot.frames++; await soon(); } else if (this.ticks % 60 === 0) await soon();
    if (g.sim !== before) this.sim = g.sim!; const p = g.sim!.actor.p; if (!Number.isFinite(p.x + p.y + p.z)) throw new Error('position is not finite');
  }
  /** Saves through the pause menu's own path, leaves to the title and continues from the slot. */
  override async reload(tag = ''): Promise<void> {
    await this.settle(); const g = this.g; let r = await g.save(), n = 0; while (!r.ok && n++ < 40) { await this.clear(); await this.wait(0.5); r = await g.save(); } if (!r.ok) { this.note(`save refused at ${tag}: ${r.reason}`); return; }
    const at = { ...g.sim!.hero.p }, flags = [...g.sim!.flags].length; g.toTitle(); await soon(); g.loadGame(1); const t = performance.now(); while ((g.ui.screen as string) !== 'play') { if (performance.now() - t > 40000) throw new Error('loading never finished'); await new Promise((q) => setTimeout(q, 50)); }
    this.sim = g.sim!; const p = g.sim!.hero.p, f = [...g.sim!.flags].length; if (f !== flags) throw new Error(`flags changed over reload: ${flags} to ${f}`); this.note(`reload ${tag}: hero moved ${Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z).toFixed(1)} m`); await this.wait(0.3);
  }
}
async function run(hero: HeroId, o: { reloads?: boolean; secrets?: boolean; until?: string; every?: number; /** Only the last fight, from a save made at the open gate. */ boss?: boolean }): Promise<void> {
  const S = w.__pilot, g = w.__hb, b = new Pilot(hero, o.every ?? 90); S.log = b.log; S.done = ''; g.paused = true;
  try { const s = g.sim!, keep = s.newGame; s.newGame = () => {}; if (o.boss) { await b.go({ x: -53, y: -31, z: -164 }, 1.4); await b.boss(); } else await b.chapter(o); s.newGame = keep; S.done = `ok ${b.ticks} ticks, ${b.deaths} defeats, screens ${[...b.screens].join(' ')}`; } catch (e) { S.done = 'failed ' + String((e as Error).stack ?? e).slice(0, 900); } finally { g.paused = false; }
}
w.__pilot = { log: [], done: '', run, frames: 0, errors: [] };
