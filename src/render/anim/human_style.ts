/** Per-hero tuning and the mapping from action names to clips. */
import type { HumanClip, HumanClipLibrary } from './human_clips.ts';

export type HumanStyle = 'kael' | 'nyra' | 'bram' | 'elara' | 'npc';

/** What the hands hold while an action plays. 'auto' = whatever is currently carried. */
export type HandUse = 'auto' | 'weapon' | 'free' | 'bow' | 'knives';

export interface ActionDef {
  name: string;
  clip: HumanClip;
  /** 'own': the clip drives the legs; 'auto': legs follow locomotion as soon as the actor really moves. */
  legs: 'own' | 'auto';
  hands: HandUse;
  /** Left hand is needed: no lantern overlay. */
  left: boolean;
  /** Share of extra.aimPitch applied to the torso. */
  aim: number;
  /** Cross-fade rate into the action (1/s, critically damped): 14 soft .. 34 snappy. */
  blend: number;
  /** v.phase counts seconds. */
  loop: boolean;
  /** Static hold pose. */
  hold: boolean;
}

export interface StyleTuning {
  /** Hip lowering in leg lengths, extra torso pitch (rad), stance widening per foot (leg lengths), arm abduction (rad). */
  drop: number; pitch: number; stance: number; arms: number;
  /** Multiplier for hip roll / sway and stride frequency feel. */
  sway: number;
  /** Weight of the weapon carry pose on the arms while walking / sprinting. */
  carryR: number; carryL: number;
  /** Reaction of the body to acceleration and turning. */
  lean: number;
  /** Combat body sway amplitude. */
  idleSway: number;
}

export const TUNING: Record<HumanStyle, StyleTuning> = {
  kael: { drop: 0, pitch: 0, stance: 0, arms: 0, sway: 1, carryR: 0.75, carryL: 0, lean: 1, idleSway: 0.55 },
  nyra: { drop: 0.035, pitch: 0.07, stance: -0.012, arms: 0.05, sway: 1.1, carryR: 0.8, carryL: 0.8, lean: 1.3, idleSway: 0.8 },
  bram: { drop: 0.02, pitch: 0.02, stance: 0.035, arms: 0.14, sway: 1.35, carryR: 0.95, carryL: 0.9, lean: 0.7, idleSway: 0.45 },
  elara: { drop: 0, pitch: -0.045, stance: -0.018, arms: -0.02, sway: 0.85, carryR: 0.92, carryL: 0, lean: 0.8, idleSway: 0.4 },
  npc: { drop: 0, pitch: 0.01, stance: 0, arms: 0, sway: 1, carryR: 0, carryL: 0, lean: 0.8, idleSway: 0.35 },
};

type Row = [clip: string, legs: 'own' | 'auto', hands: HandUse, left: 0 | 1, aim: number, blend: number, flags?: string];
const SHARED: Record<string, Row> = {
  stagger: ['stagger', 'own', 'auto', 1, 0, 30], downed: ['downed', 'own', 'auto', 1, 0, 22], revive: ['revive', 'own', 'auto', 1, 0, 16],
  interact: ['interact', 'auto', 'free', 0, 0, 14], lever: ['lever', 'own', 'free', 1, 0, 14], crank: ['crank', 'own', 'free', 1, 0, 12, 'loop'], kneel_aid: ['kneel_aid', 'own', 'free', 1, 0, 11, 'loop'],
  drink: ['drink', 'auto', 'free', 0, 0, 13], command: ['command', 'auto', 'auto', 1, 0.4, 15], jump: ['jump', 'own', 'auto', 0, 0, 24], land: ['land', 'auto', 'auto', 0, 0, 26],
  mantle: ['mantle_high', 'own', 'free', 1, 0, 26],
  talk: ['talk', 'auto', 'free', 1, 0, 9, 'loop'], work: ['work', 'own', 'weapon', 1, 0, 8, 'loop'], cheer: ['cheer', 'auto', 'free', 1, 0, 14], sit: ['sit', 'own', 'free', 1, 0, 9, 'loop'], hurt: ['sit', 'own', 'free', 1, 0, 9, 'loop'],
};
const OWN: Record<HumanStyle, Record<string, Row>> = {
  kael: {
    mood: ['kael_mood', 'auto', 'free', 0, 0, 7],
    dodge: ['kael_roll', 'own', 'auto', 1, 0, 36],
    light1: ['kael_light1', 'auto', 'weapon', 0, 0.35, 30], light2: ['kael_light2', 'auto', 'weapon', 0, 0.35, 30], light3: ['kael_light3', 'auto', 'weapon', 0, 0.35, 28], heavy: ['kael_heavy', 'own', 'weapon', 1, 0.2, 22],
    shoot: ['kael_shoot', 'auto', 'bow', 1, 1, 20], aim: ['kael_aim', 'auto', 'bow', 1, 1, 18, 'hold'], guard: ['kael_guard', 'auto', 'weapon', 0, 0.2, 24, 'hold'], cast: ['kael_light3', 'auto', 'weapon', 0, 0.35, 28], bash: ['kael_light2', 'auto', 'weapon', 0, 0.2, 28],
  },
  nyra: {
    mood: ['nyra_mood', 'auto', 'free', 0, 0, 7],
    dodge: ['nyra_dive', 'own', 'auto', 1, 0, 34],
    light1: ['nyra_light1', 'auto', 'weapon', 1, 0.3, 36], light2: ['nyra_light2', 'auto', 'weapon', 1, 0.3, 36], light3: ['nyra_light3', 'own', 'weapon', 1, 0, 32], heavy: ['nyra_heavy', 'own', 'weapon', 1, 0, 24],
    shoot: ['nyra_shoot', 'auto', 'knives', 1, 0.8, 26], aim: ['nyra_aim', 'auto', 'knives', 1, 0.8, 22, 'hold'], guard: ['nyra_guard', 'auto', 'weapon', 1, 0, 24, 'hold'], cast: ['nyra_shoot', 'auto', 'knives', 1, 0.8, 26], bash: ['nyra_light2', 'auto', 'weapon', 1, 0.3, 32],
  },
  bram: {
    mood: ['bram_mood', 'auto', 'free', 0, 0, 7],
    dodge: ['bram_ram', 'own', 'weapon', 1, 0, 30],
    light1: ['bram_light1', 'auto', 'weapon', 1, 0.2, 18], light2: ['bram_light2', 'auto', 'weapon', 1, 0.2, 20], light3: ['bram_light3', 'own', 'weapon', 1, 0.2, 20], heavy: ['bram_heavy', 'own', 'weapon', 1, 0, 16], bash: ['bram_bash', 'auto', 'weapon', 1, 0.2, 24],
    guard: ['bram_guard', 'auto', 'weapon', 1, 0.3, 20, 'hold'], aim: ['bram_guard', 'auto', 'weapon', 1, 0.3, 20, 'hold'], cast: ['bram_cast', 'own', 'weapon', 1, 0, 18], shoot: ['bram_cast', 'own', 'weapon', 1, 0, 18],
  },
  elara: {
    mood: ['elara_mood', 'auto', 'weapon', 1, 0, 7],
    dodge: ['elara_blink', 'own', 'weapon', 1, 0, 32],
    light1: ['elara_light1', 'auto', 'weapon', 1, 0.8, 26], light2: ['elara_light2', 'auto', 'weapon', 1, 0.8, 26], light3: ['elara_light3', 'auto', 'weapon', 1, 0.7, 24], heavy: ['elara_heavy', 'auto', 'weapon', 1, 0.4, 20], cast: ['elara_cast', 'auto', 'weapon', 1, 0, 18],
    guard: ['elara_guard', 'auto', 'weapon', 1, 0.4, 20, 'hold'], aim: ['elara_aim', 'auto', 'weapon', 1, 0.8, 18, 'hold'], shoot: ['elara_light1', 'auto', 'weapon', 1, 0.8, 26], bash: ['elara_light3', 'auto', 'weapon', 1, 0.5, 24],
  },
  npc: {},
};
OWN.npc = OWN.kael;

/** What a speaker does with the hands, in order: [clip, seconds]. Everyone starts somewhere else in their own list. */
export const TALKS: Record<string, [string, number][]> = {
  elder: [['talk_think', 4.6], ['talk', 5], ['talk_point', 4.2], ['talk', 4]],
  smith: [['talk_beat', 4.4], ['talk', 4.5], ['talk_point', 4.2]],
  merchant: [['talk_tell', 5.5], ['talk_beat', 4.4], ['talk_show', 6.1], ['talk_think', 4.6]],
  miner: [['talk_show', 6.1], ['talk_point', 4.2], ['talk_tell', 5.5], ['talk_beat', 4.4]],
  hero: [['talk', 5], ['talk_point', 4.2], ['talk_beat', 4.4]],
};
export interface ActionTable { get(action: string): ActionDef | undefined; mantleLow: HumanClip; dead: ActionDef; air: HumanClip; climb: HumanClip }

export function buildActions(style: HumanStyle, lib: HumanClipLibrary): ActionTable {
  const map = new Map<string, ActionDef>();
  const def = (name: string, r: Row): ActionDef => {
    const clip = lib.clips[r[0]]; if (!clip) throw new Error('human clips: missing ' + r[0]);
    return { name, clip, legs: r[1], hands: r[2], left: r[3] === 1, aim: r[4], blend: r[5], loop: r[6] === 'loop', hold: r[6] === 'hold' };
  };
  for (const t of [SHARED, OWN[style]]) for (const k in t) map.set(k, def(k, t[k]));
  return {
    get: (a) => map.get(a), mantleLow: lib.clips.mantle_low,
    dead: def('dead', ['dead', 'own', 'auto', 1, 0, 12]), air: lib.clips.air, climb: lib.clips.climb,
  };
}

/** Phases of the "work" clip at which the hammer lands, and its length in seconds (tools/assets/anim/moves_shared.py). */
export const BLOWS = [0.155, 0.345, 0.535], WORK = 6.4;
