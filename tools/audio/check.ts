/**
 * Fails when the game can ask for a sound that does not exist: `npx tsx tools/audio/check.ts`
 * Ids are read out of the sources, so a new sfx('...') call is covered without touching this file.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HEROES } from '../../src/data/heroes.ts';
import { COMPANIONS } from '../../src/data/companions.ts';
import * as ENEMY_DATA from '../../src/data/enemies.ts';
import { CINEMATICS } from '../../src/data/cinematics.ts';
import { DOORS, SPAWNS } from '../../src/world/entities.ts';
import { REGIONS } from '../../src/world/layout.ts';
import { borrowed } from '../../src/audio/engine.ts';
import { MOODS, SCENERY, SPECIES, TELLS, type Manifest } from '../../src/audio/tables.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..'), dir = process.env.AUDIO_DIR ?? join(root, 'public/assets/audio'), bad: string[] = [], need = new Map<string, string>();
const man = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as Manifest;
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.ts') ? [p] : []; });
const gather = (o: unknown, key: string, out: Set<string>, seen = new Set<unknown>()): Set<string> => { if (o && typeof o === 'object' && !seen.has(o)) { seen.add(o); for (const [k, v] of Object.entries(o)) { if (k === key && typeof v === 'string') out.add(v); else gather(v, key, out, seen); } } return out; };
const data = [HEROES, COMPANIONS, ENEMY_DATA], species = Object.keys(COMPANIONS), heroes = Object.values(HEROES), kinds = [...new Set(SPAWNS.map((s) => s.kind))], projectiles = gather(data, 'proj', new Set<string>());
const files = walk(join(root, 'src')).filter((p) => !p.includes(join('src', 'audio'))), text = new Map(files.map((p) => [relative(root, p), readFileSync(p, 'utf8')]));
// Every projectile kind the sim can spawn, including ones named only in code.
for (const [p, s] of text) if (p.startsWith('src/sim')) for (const m of s.matchAll(/\b(?:fire|shoot|spawn|launch)\w*\(\s*'([a-z]+)'/g)) projectiles.add(m[1]);

/** What a non-literal piece of a composed id can be. */
const WHO: Record<string, string[]> = { 'src/sim/archer.ts': ['goblin', 'thornshot'], 'src/sim/raider.ts': ['raider', 'pothelm'], 'src/sim/warband.ts': ['warbraid', 'longbow', 'skullmother', 'champion'] }; // these files are about these creatures only
const FAMILY: [RegExp, (file: string) => Iterable<string>][] = [
  [/^this\.def\.big \?/, () => kinds.filter((k) => ENEMY_DATA.ENEMIES[k].big)],
  [/^'door_' \+/, () => DOORS.map((d) => d.sound)], [/^'(guard|block)_' \+/, () => heroes.map((h) => h.guard.kind)], [/^'ready_' \+/, () => heroes.map((h) => h.id)],
  [/^'step_' \+/, () => { const body = /step_\(a: Actor[\s\S]*?this\.emit/.exec(text.get('src/sim/sim.ts') ?? '')?.[0] ?? ''; return new Set([...body.matchAll(/'(stone|dirt|gravel|wood|water|[a-z]+)'(?=\s*(?:[;:)]|$))/g)].map((m) => m[1]).filter((w) => !REGIONS.some((r) => r.id === w) && !['pool', 'stream'].includes(w))); }],
  [/\bdef\.id \+/, () => species], [/^q\.kind \+/, () => [...projectiles].filter((k) => !['shield', 'rift', 'pot'].includes(k))] /* a thrown shield turns round before it strikes a wall; rifts run under it, pots burst */, [/\bkind \+/, (file) => WHO[file] ?? kinds],
];
const strip = (e: string): string => e.replace(/[=!]==? *'[^']*'/g, '').replace(/\[[^\]]*\]\.includes\([^)]*\)/g, ''), lits = (e: string): string[] => [...strip(e).matchAll(/'([a-z][a-z0-9_]*|_[a-z0-9_]+)'/g)].map((m) => m[1]);
function arg(s: string, i: number): string { let d = 0, q = ''; const a = i; for (; i < s.length; i++) { const c = s[i]; if (q) { if (c === q) q = ''; } else if (c === "'" || c === '`' || c === '"') q = c; else if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) { if (!d--) break; } else if (c === ',' && !d) break; } return s.slice(a, i).trim(); }
function resolve(e: string, where: string): string[] {
  const fam = FAMILY.find(([re]) => re.test(e)); if (fam) { const vals = [...fam[1](where.replace(/:\d+$/, ''))]; if (!vals.length) bad.push(`${where}: nothing known for ${e}`); const l = lits(e), pre = l.filter((x) => x.endsWith('_')), post = l.filter((x) => x.startsWith('_')); return [...vals.flatMap((v) => (pre.length ? pre.map((p) => p + v) : post.map((p) => v + p))), ...(/^this\.def\.big/.test(e) ? l.filter((x) => /^[a-z]+_[a-z]/.test(x)) : [])]; }
  const own = /^this\.(ring)$/.exec(e); if (own) return [...[...text.values()].join('\n').matchAll(new RegExp(`get ${own[1]}\\(\\)[^{]*\\{ return '(\\w+)'`, 'g'))].map((m) => m[1]); // a getter each of them may have her own of
  const list = /^(MIMIC|j)\[/.exec(e); if (list) { const all = new RegExp(`const ${list[1] === 'j' ? 'JEERS' : list[1]}\\b.*`).exec([...text.values()].join('\n'))?.[0] ?? ''; return lits(all).filter((x) => x.includes('_')); } // picked out of a table of them
  if (/^[\w.]+\.sfx$/.test(e)) return []; // attack data, gathered below
  const l = lits(e); if (!l.length || /\+|`/.test(e)) bad.push(`${where}: cannot tell what ${e} may be`); return l;
}
for (const [p, s] of text) {
  const line = (i: number): string => `${p}:${s.slice(0, i).split('\n').length}`;
  for (const m of s.matchAll(/(?:\bsfx\(|t: ?'sfx', ?id: ?)/g)) { const i = m.index + m[0].length, e = arg(s, i), w = line(m.index); if (/^(id|e\.id|id: string|string)$/.test(e)) continue; // the emitter itself, or a type
    for (const id of resolve(e, w)) need.set(id, w); }
  for (const m of s.matchAll(/\bsfx: ?('[^,}]*)/g)) for (const id of resolve(arg(m[1], 0), line(m.index))) need.set(id, line(m.index)); // attack tables, wherever they live
  for (const m of s.matchAll(/(?:\.sound|\.ui)\(/g)) { const e = arg(s, m.index + m[0].length); for (const id of lits(e)) if (/^(host|this|g|h)?/.test(e) && ['move', 'confirm', 'back', 'tab', 'open', 'close', 'error', 'begin'].includes(id)) need.set('ui_' + id, line(m.index)); }
  for (const m of s.matchAll(/stinger\('([a-z]+)'/g)) if (!man.stingers[m[1]]) bad.push(`${line(m.index)}: no stinger ${m[1]}`);
  if (p.startsWith('src/app')) for (const m of s.matchAll(/(?:near\(|id: ?|\? ?|: ?)'([a-z]+_[a-z]+|campfire|brazier|forge|lamp|gears|digging|waterfall)'/g)) if (SCENERY.has(m[1]) || /_motor|_beam|gears|digging/.test(m[1])) { if (!man.loops[m[1]]) bad.push(`${line(m.index)}: no loop ${m[1]}`); }
}
for (const id of gather(data, 'sfx', new Set<string>())) need.set(id, 'attack data');

for (const id of ['move', 'confirm', 'back', 'tab', 'open', 'close', 'error', 'begin']) need.set('ui_' + id, 'interface');
for (const [id, w] of need) if (!man.sfx[borrowed(id)?.[0] ?? id] && !((id === 'level' || id === 'secret') && man.stingers[id])) bad.push(`${w}: no sound for '${id}'`);
for (const id of ['quest', 'secret', 'level', 'region', 'defeat', 'victory', 'complete']) if (!man.stingers[id]) bad.push(`no stinger ${id}`);
for (const id of ['water_stream', 'waterfall', 'campfire', 'forge', 'lamp', 'water_wheel', 'gears', 'lift_motor', 'crystal_hum', 'seal_hum', 'warden_beam', 'warden_core', 'digging', 'brazier', 'wind_chasm', 'wind_rush', 'sense_bed', ...SCENERY]) if (!man.loops[id]) bad.push(`no loop ${id}`);
for (const r of REGIONS) { const m = MOODS[r.id]; if (!m) { bad.push(`region ${r.id} has no mood`); continue; } if (!man.beds[m.bed]) bad.push(`${r.id}: no bed ${m.bed}`); for (const [id] of m.spots) if (!man.sfx[id]) bad.push(`${r.id}: no spot ${id}`); if (m.music && !Object.entries(man.music).some(([k, t]) => k === m.music || t.group === m.music)) bad.push(`${r.id}: no music ${m.music}`); }
for (const id of ['menu', 'combat_a', 'combat_b', 'boss_1', 'boss_2', 'boss_3', 'origin', 'chasm', 'seal']) if (!man.music[id]) bad.push(`no music ${id}`);
for (const id of ['intro', 'chasm', 'origin', 'warden_wake', 'warden_fall', 'seal']) if (!(id in CINEMATICS)) bad.push(`the score waits for cinematic '${id}', which no longer exists`);
for (const [id, who] of Object.entries(TELLS)) if (!SPECIES.includes(who) || !man.sfx[id]) bad.push(`tell ${id} is stale`);
if (species.join() !== SPECIES.join()) bad.push(`companions are ${species.join()}, the engine knows ${SPECIES.join()}`);

let bytes = statSync(join(dir, 'manifest.json')).size;
for (const [k, f] of Object.entries(man.files)) { const p = join(dir, f.url); if (!existsSync(p)) { bad.push(`missing file ${f.url}`); continue; } const n = statSync(p).size; bytes += n; if (n !== f.bytes) bad.push(`${f.url} is ${n} bytes, the manifest says ${f.bytes}`); if (!n) bad.push(`${k} is empty`); }
for (const [tab, all] of [['sfx', man.sfx], ['loops', man.loops], ['beds', man.beds], ['music', man.music], ['stingers', man.stingers]] as const) for (const [id, e] of Object.entries(all)) if (!man.files[e.f]) bad.push(`${tab} ${id} points at unknown file ${e.f}`);
for (const n of readdirSync(dir)) if (n !== 'manifest.json' && !Object.values(man.files).some((f) => f.url === n)) bad.push(`${n} is shipped but not used`);
if (bytes > 16.5e6) bad.push(`${(bytes / 1e6).toFixed(2)} MB is over the 16.5 MB budget`); // music at 44.1 kHz: at lower rates its quiet high end turned to grit
const asked = new Set([...need.keys()].map((id) => borrowed(id)?.[0] ?? id)), idle = Object.keys(man.sfx).filter((k) => !asked.has(k) && !k.startsWith('amb_') && k !== 'heartbeat' && !SPECIES.some((s) => k.endsWith('_' + s)));

if (process.argv.includes('-v')) console.log([...need].map(([k, w]) => `${k.padEnd(20)} ${w}`).sort().join('\n'));
console.log(`${need.size} ids the game can ask for, ${Object.keys(man.sfx).length} sounds, ${Object.keys(man.files).length} files, ${(bytes / 1e6).toFixed(2)} MB`); if (idle.length) console.log('made but not asked for yet:', idle.join(' '));
if (bad.length) { console.error(bad.map((b) => '  ' + b).join('\n')); process.exit(1); } console.log('all sounds present');
