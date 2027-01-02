/** Per-hero tuning and the mapping from action names to clips. */
import type { HumanClip, HumanClipLibrary } from './human_clips.ts';

/** The women of the other side, and the hunters of the clan. They are built like the adventurers and move with the same body. */
export type WarStyle = 'thornshot' | 'pothelm' | 'warbraid' | 'skullmother' | 'champion' | 'longbow';
export type HumanStyle = 'kael' | 'nyra' | 'bram' | 'elara' | 'npc' | WarStyle;
/** How each of them stands ready and carries what she has, and how with the other weapon; whose way she has of getting up a ledge. */
export const WAR: Record<WarStyle, { ready: string; carry: string; other?: string; haul: string; /** The left hand holds something too. */ left: boolean }> = {
  thornshot: { ready: 'nyra_ready', carry: 'nyra_carry', haul: 'nyra', left: true }, pothelm: { ready: 'bram_ready', carry: 'bram_carry', haul: 'bram', left: true },
  warbraid: { ready: 'kael_ready', carry: 'kael_carry', other: 'wb_twin', haul: 'kael', left: true }, longbow: { ready: 'kael_ready', carry: 'kael_carry', other: 'wb_twin', haul: 'kael', left: true }, skullmother: { ready: 'wb_great_ready', carry: 'wb_great_carry', haul: 'kael', left: false },
  champion: { ready: 'wb_twin_ready', carry: 'wb_twin_carry', other: 'wb_great', haul: 'bram', left: true },
};
export const warlike = (s: HumanStyle): s is WarStyle => s in WAR;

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
  /** What a blow on the guard does to the body: how far each arm is driven in, how much the chest turns, the hips go back and the knees dip; how stiffly it all comes back out. */
  give: { l: number; r: number; turn: number; back: number; dip: number; stiff: number };
}

export const TUNING: Record<HumanStyle, StyleTuning> = {
  kael: { drop: 0, pitch: 0, stance: 0, arms: 0, sway: 1, carryR: 0.75, carryL: 0, lean: 1, idleSway: 0.55, give: { l: 0.35, r: 1, turn: 1, back: 1, dip: 0.8, stiff: 230 } },
  nyra: { drop: 0.035, pitch: 0.07, stance: -0.012, arms: 0.05, sway: 1.1, carryR: 0.8, carryL: 0.8, lean: 1.3, idleSway: 0.8, give: { l: -0.2, r: 0, turn: 1, back: 1.5, dip: 1.3, stiff: 300 } },
  bram: { drop: 0.02, pitch: 0.02, stance: 0.035, arms: 0.14, sway: 1.35, carryR: 0.95, carryL: 0.9, lean: 0.7, idleSway: 0.45, give: { l: 0.9, r: 0.2, turn: 0.55, back: 0.6, dip: 1.4, stiff: 125 } },
  elara: { drop: 0, pitch: -0.045, stance: -0.018, arms: -0.02, sway: 0.85, carryR: 0.92, carryL: 0, lean: 0.8, idleSway: 0.4, give: { l: 1, r: 1, turn: 1.25, back: 1.7, dip: 0.5, stiff: 185 } },
  thornshot: { drop: 0.03, pitch: 0.05, stance: -0.012, arms: 0.04, sway: 1.45, carryR: 0.5, carryL: 0.6, lean: 1.3, idleSway: 0.9, give: { l: 0.4, r: 0.6, turn: 1.2, back: 1.5, dip: 1.2, stiff: 280 } },
  pothelm: { drop: 0.045, pitch: 0.05, stance: 0.03, arms: 0.1, sway: 1.3, carryR: 0.9, carryL: 0.9, lean: 1, idleSway: 0.7, give: { l: 0.9, r: 0.2, turn: 0.6, back: 0.9, dip: 1.4, stiff: 190 } },
  warbraid: { drop: 0.01, pitch: 0.02, stance: 0.01, arms: 0.07, sway: 1.3, carryR: 0.6, carryL: 0.6, lean: 0.8, idleSway: 0.5, give: { l: 0.7, r: 0.7, turn: 1, back: 0.7, dip: 1, stiff: 170 } },
  longbow: { drop: 0.01, pitch: 0.02, stance: 0.01, arms: 0.07, sway: 0.95, carryR: 0.6, carryL: 0.6, lean: 0.8, idleSway: 0.5, give: { l: 0.7, r: 0.7, turn: 1, back: 0.7, dip: 1, stiff: 170 } },
  skullmother: { drop: 0.03, pitch: 0.06, stance: 0, arms: 0.05, sway: 1.35, carryR: 1.42, carryL: 0, lean: 1.3, idleSway: 0.75, give: { l: 1, r: 1, turn: 1.1, back: 1, dip: 1, stiff: 230 } },
  champion: { drop: 0.03, pitch: 0.05, stance: 0.03, arms: 0.14, sway: 1.25, carryR: 0.9, carryL: 0.85, lean: 0.8, idleSway: 0.5, give: { l: 0.8, r: 0.8, turn: 0.6, back: 0.5, dip: 1.3, stiff: 140 } },
  npc: { drop: 0, pitch: 0.01, stance: 0, arms: 0, sway: 1, carryR: 0, carryL: 0, lean: 0.8, idleSway: 0.35, give: { l: 0.6, r: 0.6, turn: 1, back: 1, dip: 0.8, stiff: 220 } },
};

type Row = [clip: string, legs: 'own' | 'auto', hands: HandUse, left: 0 | 1, aim: number, blend: number, flags?: string];
const SHARED: Record<string, Row> = {
  stagger: ['stagger', 'own', 'auto', 1, 0, 30], stagger2: ['stagger2', 'own', 'auto', 1, 0, 30], downed: ['downed', 'own', 'auto', 1, 0, 22], revive: ['revive', 'own', 'auto', 1, 0, 16],
  interact: ['interact', 'auto', 'free', 0, 0, 14], lever: ['lever', 'auto', 'free', 1, 0, 14], crank: ['crank', 'auto', 'free', 1, 0, 12, 'loop'], kneel_aid: ['kneel_aid', 'own', 'free', 1, 0, 11, 'loop'],
  drink: ['drink', 'auto', 'free', 0, 0, 13], command: ['command', 'auto', 'auto', 1, 0.4, 15], jump: ['jump', 'own', 'auto', 0, 0, 24], land: ['land', 'auto', 'auto', 0, 0, 26],
  mantle: ['kael_haul2', 'own', 'free', 1, 0, 26],
  talk: ['talk', 'auto', 'free', 1, 0, 9, 'loop'], work: ['work', 'own', 'weapon', 1, 0, 8, 'loop'], cheer: ['cheer', 'auto', 'free', 1, 0, 14], sit: ['sit', 'own', 'free', 1, 0, 9, 'loop'], hurt: ['sit', 'own', 'free', 1, 0, 9, 'loop'],
};
/** What all the women of the other side do alike. */
const BAND: Record<string, Row> = {
  hop_b: ['wb_hop_b', 'own', 'auto', 1, 0, 32], hop_l: ['wb_hop_l', 'own', 'auto', 1, 0, 32], hop_r: ['wb_hop_r', 'own', 'auto', 1, 0, 32], duck: ['wb_duck', 'own', 'auto', 1, 0, 30], leap: ['wb_leap', 'own', 'auto', 1, 0, 24], emerge: ['wb_leap', 'own', 'auto', 1, 0, 24],
  swat: ['wb_swat', 'auto', 'auto', 1, 0, 20], buck: ['wb_buck', 'own', 'auto', 1, 0, 18, 'loop'], gripped: ['wb_gripped', 'own', 'auto', 1, 0, 20, 'loop'], dragged: ['wb_dragged', 'own', 'auto', 1, 0, 22, 'loop'],
  strut: ['wb_strut', 'own', 'auto', 1, 0, 10], beckon: ['wb_beckon', 'auto', 'auto', 1, 0, 11], laugh: ['wb_laugh', 'auto', 'auto', 1, 0, 11], whistle: ['wb_beckon', 'auto', 'auto', 1, 0, 11], howl: ['wb_howl', 'own', 'weapon', 1, 0, 14], draw: ['draw_hip', 'auto', 'weapon', 0, 0, 16], stow: ['draw_back', 'auto', 'weapon', 0, 0, 16], fetch: ['wb_fetch', 'own', 'weapon', 1, 0, 18],
};
const OWN: Record<HumanStyle, Record<string, Row>> = {
  thornshot: {
    ...BAND, attack1: ['wb_kick', 'own', 'weapon', 1, 0, 26], attack2: ['kael_shoot', 'auto', 'bow', 1, 1, 18], attack3: ['kael_shoot', 'auto', 'bow', 1, 1, 18], attack4: ['kael_light3', 'auto', 'weapon', 0, 0, 30], attack5: ['kael_shoot', 'auto', 'bow', 1, 1, 24], attack7: ['kael_shoot', 'auto', 'bow', 1, 1, 24],
    taunt: ['wb_laugh', 'auto', 'auto', 1, 0, 11],
  },
  pothelm: {
    ...BAND, attack1: ['bram_light1', 'auto', 'weapon', 1, 0, 26], attack2: ['bram_light2', 'auto', 'weapon', 1, 0, 26], attack3: ['bram_light6', 'own', 'weapon', 1, 0, 24], attack4: ['bram_bash', 'auto', 'weapon', 1, 0, 28], attack5: ['bram_light4', 'auto', 'weapon', 1, 0, 26], attack6: ['wb_headbutt', 'own', 'weapon', 1, 0, 28],
    guard: ['bram_guard', 'auto', 'weapon', 1, 0, 20, 'hold'], parry: ['bram_guard2', 'auto', 'weapon', 1, 0, 34, 'hold'], taunt: ['wb_bang', 'auto', 'weapon', 1, 0, 16],
  },
  warbraid: {
    ...BAND, attack1: ['kael_shoot', 'auto', 'bow', 1, 1, 14], attack2: ['kael_shoot', 'auto', 'bow', 1, 1, 22], attack3: ['wb_braid1', 'own', 'weapon', 1, 0, 22], attack4: ['wb_braid2', 'own', 'weapon', 1, 0, 22], attack5: ['wb_cross', 'auto', 'weapon', 1, 0, 28], attack6: ['nyra_light1', 'auto', 'weapon', 1, 0, 30], attack7: ['nyra_light2', 'auto', 'weapon', 1, 0, 30], attack8: ['nyra_dash', 'own', 'weapon', 1, 0, 26], attack9: ['wb_kick', 'own', 'weapon', 1, 0, 24],
    parry: ['nyra_guard', 'auto', 'weapon', 1, 0, 30, 'hold'], taunt: ['wb_braidup', 'own', 'auto', 1, 0, 12],
  },
  longbow: {
    ...BAND, attack1: ['kael_shoot', 'auto', 'bow', 1, 1, 14], attack2: ['kael_shoot', 'auto', 'bow', 1, 1, 22], attack5: ['wb_cross', 'auto', 'weapon', 1, 0, 28], attack6: ['nyra_light1', 'auto', 'weapon', 1, 0, 30], attack7: ['nyra_light2', 'auto', 'weapon', 1, 0, 30], attack8: ['nyra_dash', 'own', 'weapon', 1, 0, 26], attack9: ['wb_kick', 'own', 'weapon', 1, 0, 24],
    parry: ['nyra_guard', 'auto', 'weapon', 1, 0, 30, 'hold'], taunt: ['wb_howl', 'own', 'auto', 1, 0, 14],
  },
  skullmother: {
    ...BAND, attack1: ['wb_great1', 'own', 'weapon', 1, 0, 24], attack2: ['wb_great2', 'own', 'weapon', 1, 0, 22], attack3: ['wb_great3', 'own', 'weapon', 1, 0, 24], attack4: ['wb_great4', 'own', 'weapon', 1, 0, 26], attack5: ['wb_great5', 'auto', 'weapon', 1, 0, 30], attack6: ['wb_great6', 'own', 'weapon', 1, 0, 24], attack7: ['wb_great7', 'own', 'weapon', 1, 0, 24], attack8: ['wb_kick', 'own', 'weapon', 1, 0, 26],
    parry: ['wb_great_guard', 'auto', 'weapon', 1, 0, 32, 'hold'], guard: ['wb_great_guard', 'auto', 'weapon', 1, 0, 24, 'hold'], taunt: ['wb_howl', 'own', 'weapon', 1, 0, 14],
  },
  champion: {
    ...BAND, throw_r: ['wb_throw_r', 'own', 'weapon', 1, 0.6, 22], throw_l: ['wb_throw_l', 'own', 'weapon', 1, 0.6, 22], attack1: ['nyra_light1', 'auto', 'weapon', 1, 0, 26], attack2: ['nyra_light2', 'auto', 'weapon', 1, 0, 26], attack3: ['wb_cross', 'auto', 'weapon', 1, 0, 26], attack4: ['nyra_heavy2', 'own', 'weapon', 1, 0, 24], attack5: ['bram_dash', 'auto', 'weapon', 1, 0, 24], attack6: ['wb_headbutt', 'own', 'weapon', 1, 0, 26],
    great1: ['wb_great1', 'own', 'weapon', 1, 0, 20], great2: ['wb_great2', 'own', 'weapon', 1, 0, 18], great3: ['wb_great3', 'own', 'weapon', 1, 0, 20], great4: ['wb_great4', 'own', 'weapon', 1, 0, 20], great5: ['wb_great5', 'auto', 'weapon', 1, 0, 26],
    parry: ['nyra_guard', 'auto', 'weapon', 1, 0, 30, 'hold'], guard: ['nyra_guard', 'auto', 'weapon', 1, 0, 22, 'hold'], guard2: ['wb_great_guard', 'auto', 'weapon', 1, 0, 22, 'hold'], taunt: ['wb_clash', 'auto', 'weapon', 1, 0, 14], draw: ['draw_back', 'auto', 'weapon', 1, 0, 16],
  },
  kael: {
    mood: ['kael_mood', 'auto', 'free', 0, 0, 7],
    dodge: ['kael_roll', 'own', 'auto', 1, 0, 36],
    light1: ['kael_light1', 'auto', 'weapon', 0, 0.35, 30], light2: ['kael_light2', 'auto', 'weapon', 0, 0.35, 30], light3: ['kael_light3', 'auto', 'weapon', 0, 0.35, 28], heavy: ['kael_heavy', 'own', 'weapon', 1, 0.2, 22],
    shoot: ['kael_shoot', 'auto', 'bow', 1, 1, 20], aim: ['kael_aim', 'auto', 'bow', 1, 1, 18, 'hold'], guard: ['kael_guard', 'auto', 'weapon', 0, 0.2, 24, 'hold'], cast: ['kael_light3', 'auto', 'weapon', 0, 0.35, 28], bash: ['kael_light2', 'auto', 'weapon', 0, 0.2, 28],
    light4: ['kael_light4', 'auto', 'weapon', 0, 0.35, 30], light5: ['kael_light5', 'auto', 'weapon', 0, 0.35, 30], light6: ['kael_light6', 'own', 'weapon', 0, 0.35, 28], heavy2: ['kael_heavy2', 'own', 'weapon', 1, 0, 24],
    dash: ['kael_dash', 'auto', 'weapon', 0, 0.2, 30], riposte: ['kael_riposte', 'own', 'weapon', 0, 0.2, 34], parry: ['kael_parry', 'auto', 'weapon', 0, 0.2, 34], guard2: ['kael_guard2', 'auto', 'weapon', 0, 0.2, 24, 'hold'],
  },
  nyra: {
    mood: ['nyra_mood', 'auto', 'free', 0, 0, 7],
    dodge: ['nyra_dive', 'own', 'auto', 1, 0, 34],
    light1: ['nyra_light1', 'auto', 'weapon', 1, 0.3, 36], light2: ['nyra_light2', 'auto', 'weapon', 1, 0.3, 36], light3: ['nyra_light3', 'own', 'weapon', 1, 0, 32], heavy: ['nyra_heavy', 'own', 'weapon', 1, 0, 24],
    shoot: ['nyra_shoot', 'auto', 'knives', 1, 0.8, 26], aim: ['nyra_aim', 'auto', 'knives', 1, 0.8, 22, 'hold'], guard: ['nyra_guard', 'auto', 'weapon', 1, 0, 24, 'hold'], cast: ['nyra_shoot', 'auto', 'knives', 1, 0.8, 26], bash: ['nyra_light2', 'auto', 'weapon', 1, 0.3, 32],
    light4: ['nyra_light4', 'auto', 'weapon', 1, 0.3, 36], light5: ['nyra_light5', 'own', 'weapon', 1, 0, 34], light6: ['nyra_light6', 'own', 'weapon', 1, 0, 32], heavy2: ['nyra_heavy2', 'own', 'weapon', 1, 0, 28],
    dash: ['nyra_dash', 'own', 'weapon', 1, 0, 30], riposte: ['nyra_riposte', 'own', 'weapon', 1, 0.2, 36], guard2: ['nyra_guard2', 'auto', 'weapon', 1, 0, 24, 'hold'],
    leap_on: ['nyra_leap', 'own', 'weapon', 1, 0, 30], stab_on: ['nyra_stab', 'own', 'weapon', 1, 0, 40], vault_off: ['nyra_vault', 'own', 'weapon', 1, 0, 30],
  },
  bram: {
    mood: ['bram_mood', 'auto', 'free', 0, 0, 7],
    dodge: ['bram_ram', 'own', 'weapon', 1, 0, 30],
    light1: ['bram_light1', 'auto', 'weapon', 1, 0.2, 18], light2: ['bram_light2', 'auto', 'weapon', 1, 0.2, 20], light3: ['bram_light3', 'own', 'weapon', 1, 0.2, 20], heavy: ['bram_heavy', 'own', 'weapon', 1, 0, 16], bash: ['bram_bash', 'auto', 'weapon', 1, 0.2, 24],
    guard: ['bram_guard', 'auto', 'weapon', 1, 0.3, 20, 'hold'], aim: ['bram_guard2', 'auto', 'weapon', 1, 0.3, 18, 'hold'], hurl: ['bram_light5', 'auto', 'weapon', 1, 0.4, 24], cast: ['bram_cast', 'own', 'weapon', 1, 0, 18], shoot: ['bram_cast', 'own', 'weapon', 1, 0, 18],
    light4: ['bram_light4', 'auto', 'weapon', 1, 0.2, 20], light5: ['bram_light5', 'auto', 'weapon', 1, 0.2, 24], light6: ['bram_light6', 'own', 'weapon', 1, 0, 20], heavy2: ['bram_heavy2', 'own', 'weapon', 1, 0, 17],
    dash: ['bram_dash', 'auto', 'weapon', 1, 0.2, 22], riposte: ['bram_riposte', 'auto', 'weapon', 1, 0.2, 28], guard2: ['bram_guard2', 'auto', 'weapon', 1, 0.3, 18, 'hold'],
  },
  elara: {
    mood: ['elara_mood', 'auto', 'weapon', 1, 0, 7],
    dodge: ['elara_blink', 'own', 'weapon', 1, 0, 32],
    light1: ['elara_light1', 'auto', 'weapon', 1, 0.8, 26], light2: ['elara_light2', 'auto', 'weapon', 1, 0.8, 26], light3: ['elara_light3', 'auto', 'weapon', 1, 0.7, 24], heavy: ['elara_heavy', 'auto', 'weapon', 1, 0.4, 20], cast: ['elara_cast', 'auto', 'weapon', 1, 0, 18],
    guard: ['elara_guard', 'auto', 'weapon', 1, 0.4, 20, 'hold'], aim: ['elara_aim', 'auto', 'weapon', 1, 0.8, 18, 'hold'], shoot: ['elara_light1', 'auto', 'weapon', 1, 0.8, 26], bash: ['elara_light3', 'auto', 'weapon', 1, 0.5, 24],
    light4: ['elara_light4', 'auto', 'weapon', 1, 0.8, 26], light5: ['elara_light5', 'auto', 'weapon', 1, 0.8, 26], light6: ['elara_light6', 'own', 'weapon', 1, 0.7, 24], heavy2: ['elara_heavy2', 'own', 'weapon', 1, 0, 20],
    dash: ['elara_dash', 'auto', 'weapon', 1, 0.2, 26], riposte: ['elara_riposte', 'own', 'weapon', 1, 0.4, 28], guard2: ['elara_guard2', 'auto', 'weapon', 1, 0.4, 20, 'hold'],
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
export interface ActionTable { get(action: string): ActionDef | undefined; /** The way up onto a low, a middling and a high ledge. */ haul: HumanClip[]; dead: ActionDef; air: HumanClip; climb: HumanClip }

export function buildActions(style: HumanStyle, lib: HumanClipLibrary): ActionTable {
  const map = new Map<string, ActionDef>();
  const def = (name: string, r: Row): ActionDef => {
    const clip = lib.clips[r[0]]; if (!clip) throw new Error('human clips: missing ' + r[0]);
    return { name, clip, legs: r[1], hands: r[2], left: r[3] === 1, aim: r[4], blend: r[5], loop: r[6] === 'loop', hold: r[6] === 'hold' };
  };
  for (const t of [SHARED, OWN[style]]) for (const k in t) map.set(k, def(k, t[k]));
  return {
    get: (a) => map.get(a), haul: [0, 1, 2].map((i) => lib.clips[`${style === 'npc' ? 'kael' : warlike(style) ? WAR[style].haul : style}_haul${i}`]),
    dead: def('dead', ['dead', 'own', 'auto', 1, 0, 12]), air: lib.clips.air, climb: lib.clips.climb,
  };
}

/** Phases of the "work" clip at which the hammer lands, and its length in seconds (tools/assets/anim/moves_shared.py). */
export const BLOWS = [0.155, 0.345, 0.535], WORK = 6.4;
