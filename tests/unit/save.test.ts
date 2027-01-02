import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { defaults, parseSettings } from '../../src/app/settings.ts';
import { Governor, suggestQuality } from '../../src/app/governor.ts';
import { SaveSlots } from '../../src/app/saves.ts';
import type { Platform } from '../../src/platform/platform.ts';
import { parseSave, SAVE_VERSION, SaveError, type SaveData } from '../../src/sim/save.ts';

const fixtures = (h: string): Record<string, SaveData> => JSON.parse(readFileSync(new URL(`../fixtures/${h}.json`, import.meta.url), 'utf8')) as Record<string, SaveData>;
const base = (): SaveData => structuredClone(fixtures('kael').camp_secured);
const parse = (d: unknown): SaveData => parseSave(JSON.stringify(d));

describe('save files', () => {
  it.each(['kael', 'nyra', 'bram', 'elara'])('reads every stage saved by %s without changing it', (h) => { for (const [k, d] of Object.entries(fixtures(h))) expect(parse(d), k).toEqual({ wield: '', lying: [], ...(d as object) }); }); // these are from before there were plundered weapons
  it('upgrades version 1, which had one charm and no markers', () => { const { charms: _c, wind: _w, markers: _m, ...d } = base(); void _c; void _w; void _m; const s = parse({ ...d, v: 1, charm: 'charm_iron' }); expect(s.v).toBe(SAVE_VERSION); expect(s.wind).toBe(false); expect(s.markers).toEqual([]); });
  it('refuses text that is not a save, and saves from a newer game', () => { for (const t of ['', 'null', '[]', '{"v":"3"}', '{"v":0}', '{bad']) expect(() => parseSave(t)).toThrow(SaveError); expect(() => parse({ ...base(), v: SAVE_VERSION + 1 })).toThrow(/newer/); });
  it('refuses an unknown adventurer', () => { expect(() => parse({ ...base(), hero: 'gandalf' })).toThrow(SaveError); });
  it('repairs damaged numbers and drops unknown items', () => {
    const s = parse({ ...base(), pos: [1, null, 3], hp: -50, xp: 'lots', items: { draught: 9999, sword_of_nowhere: 3, ore: -4 }, waylight: 'nowhere', charms: ['draught', 'nothing'], markers: [{ x: 'a' }] });
    expect(s.pos.every(Number.isFinite)).toBe(true); expect(s.hp).toBeGreaterThan(0); expect(Number.isFinite(s.xp)).toBe(true); expect(s.items.sword_of_nowhere).toBeUndefined(); expect(s.items.draught).toBeLessThan(100); expect(s.items.ore ?? 0).toBeGreaterThanOrEqual(0); expect(s.charms).toEqual([]); expect(s.markers).toEqual([]);
  });
});

const platform = (m: Map<string, string>): Platform => ({ name: 'browser', persistent: true, storage: { read: async (k: string) => m.get(k) ?? null, write: async (k: string, t: string) => { m.set(k, t); }, remove: async (k: string) => { m.delete(k); } }, cloud: { available: false, sync: async () => {} } }) as unknown as Platform;
describe('save slots', () => {
  it('keeps four slots apart and finds the latest', async () => { const s = new SaveSlots(platform(new Map())); await s.refresh(); expect(s.list.length).toBe(4); await s.write(1, { ...base(), savedAt: 5 }); await s.write(3, { ...base(), savedAt: 9 }); expect(s.latest()?.slot).toBe(3); await s.remove(3); expect(s.latest()?.slot).toBe(1); });
  it('falls back to the previous save when the newest is damaged', async () => { const m = new Map<string, string>(), a = new SaveSlots(platform(m)); await a.refresh(); await a.write(2, { ...base(), xp: 100 }); await a.write(2, { ...base(), xp: 200 }); m.set('slot2', m.get('slot2')!.slice(0, 60)); const b = new SaveSlots(platform(m)); await b.refresh(); expect(b.get(2)?.xp).toBe(100); });
  it('reports a slot that cannot be recovered instead of hiding it', async () => { const s = new SaveSlots(platform(new Map([['slot1', '{oops']]))); await s.refresh(); expect(s.list[0].data).toBeNull(); expect(s.list[0].error).toMatch(/damaged/); });
});

describe('settings', () => {
  it('survives rubbish', () => { for (const t of [null, '', '[]', '7', '{"video":7}', '{"video":{"quality":"insane","fov":"wide"},"input":{"keys":{"jump":[1,2]}}}']) expect(parseSettings(t)).toEqual(defaults()); });
  it('clamps ranges and keeps valid choices', () => { const s = parseSettings('{"video":{"fov":500,"quality":"ultra","adaptive":false},"audio":{"music":-3},"input":{"keys":{"jump":["KeyJ"]},"pad":{"jump":3}}}'); expect(s.video.fov).toBe(85); expect(s.video.quality).toBe('ultra'); expect(s.video.adaptive).toBe(false); expect(s.audio.music).toBe(0); expect(s.input.keys.jump).toEqual(['KeyJ']); expect(s.input.pad.jump).toBe(3); });
  it('round trips', () => { const d = defaults(); d.video.scale = 0.8; d.game.difficulty = 'hard'; expect(parseSettings(JSON.stringify(d))).toEqual(d); });
});

describe('frame governor', () => {
  const feed = (g: Governor, ms: number, seconds: number): void => { for (let t = 0; t < seconds * 1000; t += ms) g.add(ms, 16.7); };
  it('drops resolution under load, never below its floor', () => { const g = new Governor(); feed(g, 30, 2); expect(g.scale).toBeLessThan(0.9); feed(g, 60, 30); expect(g.scale).toBeCloseTo(0.55); });
  it('recovers when frames are short again', () => { const g = new Governor(); feed(g, 24, 3); const low = g.scale; feed(g, 16.6, 60); expect(g.scale).toBeGreaterThan(low); });
  it('ignores a single long pause, such as a hidden tab', () => { const g = new Governor(); g.add(5000, 16.7); expect(g.scale).toBe(1); });
  it('picks a first preset from the adapter name', () => { expect(suggestQuality('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060)')).toBe('high'); expect(suggestQuality('Google SwiftShader')).toBe('low'); expect(suggestQuality('Intel(R) UHD Graphics 620')).toBe('medium'); expect(suggestQuality('')).toBe('medium'); });
});
