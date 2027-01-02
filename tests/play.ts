/** Headless playthrough: tsx tests/play.ts <hero|all> [--reload] [--secrets] [-v] [--until=flag] */
import type { HeroId } from '../src/world/entities.ts';
import { Bot } from './bot.ts';
import { loadWorld } from './world.ts';
const t0 = Date.now(), w = await loadWorld(), arg = process.argv.slice(2), who = (arg[0] === 'all' ? ['kael', 'nyra', 'bram', 'elara'] : [arg[0] ?? 'kael']) as HeroId[];
console.log(`world loaded in ${Date.now() - t0} ms`); let bad = 0;
for (const h of who) { const t = Date.now(), b = new Bot(w, h); b.verbose = arg.includes('-v'); try { b.chapter({ reloads: arg.includes('--reload'), secrets: arg.includes('--secrets'), until: arg.find((a) => a.startsWith('--until='))?.slice(8) }); console.log(`PASS ${h}: ${(b.ticks / 3600).toFixed(1)} min of play, ${b.deaths} defeats, level ${b.s.level}, plunder ${b.s.spoils.owned.join('+') || 'none'} (${b.s.spoils.wield || 'own weapon'} in hand), ${b.s.stats.kills} kills [${((Date.now() - t) / 1000).toFixed(0)} s, ${(b.ticks / ((Date.now() - t) / 1000)).toFixed(0)} ticks/s]`); } catch (e) { bad++; console.log(`FAIL ${h}: ${(e as Error).stack?.split('\n').slice(0, 6).join('\n')}\n  last: ${b.log.slice(-6).join('\n        ')}\n  hero ${JSON.stringify(b.s.hero.p)} comp ${JSON.stringify(b.s.comp.p)} [${((Date.now() - t) / 1000).toFixed(0)} s]`); } b.s.dispose(); }
process.exit(bad ? 1 : 0);
