import { ACTIONS } from '../input/actions.ts';
import { defaultInput, type InputSettings } from '../input/input.ts';
import type { QualityName } from '../render/quality.ts';

export interface Settings {
  video: { quality: QualityName; scale: number; brightness: number; fov: number; shake: number; fpsCap: 0 | 30 | 60 | 120; /** Lowers the internal resolution for a while when frames run long. */ adaptive: boolean };
  audio: { master: number; music: number; sfx: number; ambience: number };
  game: { difficulty: 'story' | 'standard' | 'hard'; subtitles: boolean; textScale: number; hints: boolean; damageNumbers: boolean; markers: boolean; autoCamera: boolean; crosshair: boolean; /** Camera over the left shoulder instead of the right. */ leftShoulder: boolean };
  input: InputSettings;
}
export const defaults = (): Settings => ({
  video: { quality: 'medium', scale: 1, brightness: 1, fov: 62, shake: 1, fpsCap: 0, adaptive: true }, audio: { master: 0.8, music: 0.6, sfx: 0.9, ambience: 0.7 },
  game: { difficulty: 'standard', subtitles: true, textScale: 1, hints: true, damageNumbers: true, markers: true, autoCamera: true, crosshair: true, leftShoulder: false }, input: defaultInput(),
});
const RANGE: Record<string, [number, number]> = { scale: [0.5, 1.25], brightness: [0.7, 1.5], fov: [50, 85], shake: [0, 1], master: [0, 1], music: [0, 1], sfx: [0, 1], ambience: [0, 1], textScale: [0.85, 1.4], mouse: [0.2, 3], stick: [0.3, 2.5], deadzone: [0.05, 0.4] };
/** Reads stored settings, keeping only known keys of the right type and range. */
export function parseSettings(text: string | null): Settings {
  const d = defaults(); let r: unknown; try { r = JSON.parse(text ?? '{}'); } catch { return d; } if (typeof r !== 'object' || !r) return d;
  for (const g of ['video', 'audio', 'game', 'input'] as const) { const src = (r as Record<string, unknown>)[g] as Record<string, unknown> | undefined, dst = d[g] as unknown as Record<string, unknown>; if (!src || typeof src !== 'object') continue; for (const k of Object.keys(dst)) { const v = src[k], c = dst[k]; if (k === 'keys' || k === 'pad' || typeof v !== typeof c) continue; if (typeof v === 'number') { const [a, b] = RANGE[k] ?? [0, 1000]; if (Number.isFinite(v)) dst[k] = Math.min(b, Math.max(a, v)); } else dst[k] = v; } }
  if (!['low', 'medium', 'high', 'ultra'].includes(d.video.quality)) d.video.quality = 'medium'; if (!['story', 'standard', 'hard'].includes(d.game.difficulty)) d.game.difficulty = 'standard'; if (![0, 30, 60, 120].includes(d.video.fpsCap)) d.video.fpsCap = 0;
  const inp = (r as { input?: { keys?: Record<string, unknown>; pad?: Record<string, unknown> } }).input; for (const a of ACTIONS) { const k = inp?.keys?.[a], p = inp?.pad?.[a]; if (Array.isArray(k) && k.every((c) => typeof c === 'string' && c.length < 24)) d.input.keys[a] = k.slice(0, 2) as string[]; if (typeof p === 'number' && Number.isInteger(p) && p >= -1 && p < 32) d.input.pad[a] = p; }
  // rolling used to sit on Left Alt alone: whoever never changed that gets the new key as well
  const K = d.input.keys; if (K.dodge.join() === 'AltLeft' && !ACTIONS.some((a) => K[a].includes('KeyV'))) K.dodge = ['KeyV', 'AltLeft'];
  return d;
}
