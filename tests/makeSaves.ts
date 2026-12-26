/** Plays each pair headlessly and stores a save shortly after every milestone: tsx tests/makeSaves.ts [hero…] */
import { mkdirSync, writeFileSync } from 'node:fs';
import { HERO_IDS } from '../src/data/heroes.ts';
import type { HeroId } from '../src/world/entities.ts';
import { Bot } from './bot.ts';
import { loadWorld } from './world.ts';
const AT = ['quest_started', 'learned_switch', 'gate1_open', 'gate2_open', 'miner_rescued', 'camp_secured', 'seen_grotto', 'seen_water', 'ww_power', 'lift_on', 'seen_chasm', 'chasm_crossed', 'relic_taken', 'warden_gate', 'warden_dead', 'seal_seen', 'returned', 'quest_complete'];
const w = await loadWorld(), dir = new URL('./fixtures/', import.meta.url).pathname; mkdirSync(dir, { recursive: true });
for (const h of (process.argv.slice(2).length ? process.argv.slice(2) : HERO_IDS) as HeroId[]) {
  const b = new Bot(w, h), out: Record<string, unknown> = {}, due: string[] = []; const seen = new Set<string>();
  b.onTick = () => { const s = b.sim; for (const f of AT) if (!seen.has(f) && s.flags.has(f)) { seen.add(f); due.push(f); } if (due.length && !s.inputLocked && !s.temp.has('boss_on')) for (const f of due.splice(0)) out[f] = s.capture(1_700_000_000_000); };
  b.chapter({ secrets: true }); b.sim.dispose(); writeFileSync(`${dir}${h}.json`, JSON.stringify(out)); console.log(h, Object.keys(out).length, 'saves');
}
