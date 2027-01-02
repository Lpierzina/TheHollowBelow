import { HERO_IDS } from '../data/heroes.ts';
import { ITEMS } from '../data/items.ts';
import { SPOIL_IDS, type SpoilId } from '../data/spoils.ts';
import { WAYLIGHTS, type HeroId } from '../world/entities.ts';

export const SAVE_VERSION = 3;
export type P3 = [number, number, number];
export interface SaveData {
  v: number; hero: HeroId; time: number; savedAt: number;
  flags: string[]; items: Record<string, number>; charms: string[];
  xp: number; hp: number; compHp: number; focus: number; wind: boolean;
  waylight: string; pos: P3; yaw: number; compPos: P3; control: 'human' | 'companion'; order: 'follow' | 'stay';
  slain: Record<string, number>; lift: 'top' | 'bottom'; map: string; markers: { x: number; z: number; level: number; icon: number }[];
  hints: string[]; lantern: boolean;
  /** Which of the weapons taken from the orcs is in hand ('' for the hero's own), and those that still lie where they fell. */ wield: SpoilId | ''; lying: { id: SpoilId; p: P3 }[];
  stats: Stats;
  /** Shown on the slot card. */
  meta: { region: string; step: string; level: number; secrets: number };
}
export interface Stats { kills: number; deaths: number; damage: number; hurt: number; switches: number; secrets: number; falls: number; unwedged: number }
export const newStats = (): Stats => ({ kills: 0, deaths: 0, damage: 0, hurt: 0, switches: 0, secrets: 0, falls: 0, unwedged: 0 });

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, d: number, a = -1e9, b = 1e9): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
const strs = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((s): s is string => typeof s === 'string' && s.length < 64))] : []);
const p3 = (v: unknown, d: P3): P3 => (Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1000) ? (v as P3) : d);

/** Upgrades an older save in place, one version at a time. */
const MIGRATIONS: Record<number, (d: Raw) => void> = {
  // v1 kept a single equipped charm
  1: (d) => { d.charms = typeof d.charm === 'string' ? [d.charm] : []; delete d.charm; },
  // v2 did not track the second wind or journal markers
  2: (d) => { d.wind = false; d.markers ??= []; },
};
export class SaveError extends Error {}

/** Parses, migrates and validates untrusted save text. Throws SaveError with a readable reason. */
export function parseSave(text: string): SaveData {
  let d: unknown; try { d = JSON.parse(text); } catch { throw new SaveError('This save is damaged and cannot be read.'); }
  if (!isObj(d) || typeof d.v !== 'number' || !Number.isInteger(d.v) || d.v < 1) throw new SaveError('This is not a Hollowbound save.');
  if (d.v > SAVE_VERSION) throw new SaveError('This save was made by a newer version of the game.');
  while ((d.v as number) < SAVE_VERSION) { MIGRATIONS[d.v as number]?.(d); d.v = (d.v as number) + 1; }
  if (!HERO_IDS.includes(d.hero as HeroId)) throw new SaveError('This save names an unknown adventurer.');
  const wl = WAYLIGHTS.find((w) => w.id === d.waylight) ?? WAYLIGHTS[0], home: P3 = [wl.p[0] + 1.2, wl.p[1] + 0.1, wl.p[2] + 1.2];
  const items: Record<string, number> = {}; if (isObj(d.items)) for (const [k, v] of Object.entries(d.items)) if (ITEMS[k]) items[k] = Math.floor(num(v, 0, 0, (ITEMS[k].max ?? 999) + (k === 'draught' && d.items.war_belt ? 2 : 0)));
  const slain: Record<string, number> = {}; if (isObj(d.slain)) for (const [k, v] of Object.entries(d.slain)) slain[k] = num(v, 0, 0);
  const st = isObj(d.stats) ? d.stats : {}, stats = newStats(); for (const k of Object.keys(stats) as (keyof Stats)[]) stats[k] = num(st[k], 0, 0);
  const meta = isObj(d.meta) ? d.meta : {};
  return {
    v: SAVE_VERSION, hero: d.hero as HeroId, time: num(d.time, 0, 0), savedAt: num(d.savedAt, 0, 0, 1e15), flags: strs(d.flags), items, charms: strs(d.charms).filter((c) => ITEMS[c]?.kind === 'charm' && items[c] > 0).slice(0, 2),
    xp: num(d.xp, 0, 0, 1e6), hp: num(d.hp, 100, 1), compHp: num(d.compHp, 80, 1), focus: num(d.focus, 3, 0, 3), wind: d.wind === true, waylight: wl.id,
    pos: p3(d.pos, home), yaw: num(d.yaw, Math.PI), compPos: p3(d.compPos, home), control: d.control === 'companion' ? 'companion' : 'human', order: d.order === 'stay' ? 'stay' : 'follow',
    slain, lift: d.lift === 'top' ? 'top' : 'bottom', map: typeof d.map === 'string' ? d.map : '', markers: Array.isArray(d.markers) ? d.markers.filter((m): m is Raw => isObj(m) && Number.isFinite(m.x) && Number.isFinite(m.z)).slice(0, 40).map((m) => ({ x: num(m.x, 0), z: num(m.z, 0), level: num(m.level, 0, 0, 3), icon: num(m.icon, 0, 0, 5) })) : [],
    hints: strs(d.hints), lantern: d.lantern !== false, stats,
    wield: SPOIL_IDS.find((k) => k === d.wield && items['spoil_' + k] > 0) ?? '', lying: Array.isArray(d.lying) ? SPOIL_IDS.flatMap((id) => { const l = (d.lying as unknown[]).find((x): x is Raw => isObj(x) && x.id === id), p = p3(l?.p, [NaN, 0, 0]); return l && !(items['spoil_' + id] > 0) && Number.isFinite(p[0]) ? [{ id, p }] : []; }) : [],
    meta: { region: String(meta.region ?? wl.name).slice(0, 60), step: String(meta.step ?? '').slice(0, 80), level: num(meta.level, 1, 1, 20), secrets: num(meta.secrets, 0, 0, 99) },
  };
}
