import type { CompanionId, HeroId } from '../world/entities.ts';

/** One swing, shot or cast. Times in seconds; phases drive both damage and animation. */
export interface AttackDef {
  anim: string; windup: number; active: number; recover: number;
  dmg: number; poise: number;
  /** Melee arc. */
  range?: number; arc?: number; reachY?: number;
  /** Forward drive during the swing (m/s) and hit push. */
  lunge?: number; push?: number;
  stamina?: number; focus?: number;
  proj?: 'arrow' | 'knife' | 'bolt' | 'ember' | 'shard' | 'spit' | 'shield' | 'pot' | 'rift' | 'greatarrow' | 'axe';
  count?: number; spread?: number; speed?: number;
  /** Seconds the attack may be held back for more, and how much more that is (1 = twice as hard). */
  draw?: number; gain?: number;
  /** Radial blast at the feet or impact. */
  blast?: number;
  armorBreak?: number;
  /** Moments within the active part (0..1) at which the move strikes afresh: a flurry, a second turn, a second arrow. */
  beats?: number[];
  sfx: string; shake?: number;
}
/** Getting out of the way: one button, four temperaments. */
export interface RollDef {
  kind: 'roll' | 'dive' | 'ram' | 'blink'; name: string; text: string;
  /** Seconds from start to finish, top speed (m/s; for a blink the reach in metres), seconds during which nothing can touch them, stamina. */
  time: number; speed: number; iframes: number; cost: number;
  /** Light on her feet: gets out of a blow she has begun and out of a light knock, has the roll remembered for longer, and is sharper for a moment when something went through where she had just been. */
  nimble?: boolean;
  /** What the charge does to whoever stands in the way. `windup` and `active` say when. */
  ram?: AttackDef;
}
export interface HeroDef {
  id: HeroId; name: string; title: string; companion: CompanionId; gender: 'male' | 'female';
  hp: number; stamina: number; staminaRegen: number; armor: number; poise: number;
  walk: number; run: number; sprint: number; accel: number; jump: number;
  /** How long it takes to get up onto a ledge or along a ladder, 1 = as long as Kael takes. */
  climb: number;
  /** Footstep loudness multiplier. */
  noise: number;
  /** The quick string, and another that takes turns with it. */
  /** Loosed at the crosshair while taking aim. */
  shot?: AttackDef;
  lights: AttackDef[]; others: AttackDef[]; heavy: AttackDef; signature: AttackDef;
  /** A heavy blow that follows straight on from a quick one, a strike out of a sprint or a roll, and the answer to a blow that was stopped. */
  swing: AttackDef; dash: AttackDef; riposte: AttackDef;
  signatureName: string; signatureText: string;
  /** Gets up on the back of the largest enemies while they mind somebody else, from this far off. */
  backs?: { reach: number };
  guard: { kind: 'parry' | 'veil' | 'shield' | 'barrier'; block: number; drain: number; arc: number; name: string; text: string };
  roll: RollDef;
  weapon: string; weaponName: string; weaponT2: string;
  style: string; blurb: string; traits: string[];
  scale: number;
}
const A = (a: AttackDef): AttackDef => a;
export const HEROES: Record<HeroId, HeroDef> = {
  kael: {
    id: 'kael', name: 'Kael Thornwood', title: 'The Ranger', companion: 'fen', gender: 'male', scale: 1,
    hp: 110, stamina: 100, staminaRegen: 26, armor: 0.08, poise: 24, walk: 1.8, run: 4.5, sprint: 6.7, accel: 26, jump: 5.7, climb: 1, noise: 0.85,
    lights: [
      A({ anim: 'light1', windup: 0.2, active: 0.13, recover: 0.27, dmg: 14, poise: 11, range: 2.25, arc: 120, lunge: 2.6, push: 2.2, sfx: 'swing_sword' }),
      A({ anim: 'light2', windup: 0.17, active: 0.13, recover: 0.28, dmg: 14, poise: 11, range: 2.25, arc: 130, lunge: 2.4, push: 2.2, sfx: 'swing_sword' }),
      A({ anim: 'light3', windup: 0.27, active: 0.14, recover: 0.42, dmg: 22, poise: 20, range: 2.55, arc: 100, lunge: 3.6, push: 4, sfx: 'swing_sword' }),
    ],
    others: [
      A({ anim: 'light4', windup: 0.21, active: 0.13, recover: 0.27, dmg: 14, poise: 11, range: 2.25, arc: 130, lunge: 2.4, push: 2.2, sfx: 'swing_sword' }),
      A({ anim: 'light5', windup: 0.18, active: 0.14, recover: 0.28, dmg: 13, poise: 12, range: 2.35, arc: 170, lunge: 2.2, push: 2.6, sfx: 'swing_sword' }),
      A({ anim: 'light6', windup: 0.28, active: 0.13, recover: 0.42, dmg: 24, poise: 18, range: 2.95, arc: 60, lunge: 5, push: 4.5, armorBreak: 0.1, sfx: 'swing_sword' }),
    ],
    heavy: A({ anim: 'heavy', windup: 0.52, active: 0.16, recover: 0.5, dmg: 38, poise: 40, range: 2.8, arc: 90, lunge: 4.6, push: 5, stamina: 22, armorBreak: 0.35, sfx: 'swing_heavy', shake: 0.3 }),
    swing: A({ anim: 'heavy2', windup: 0.42, active: 0.22, recover: 0.5, dmg: 33, poise: 34, range: 2.65, arc: 320, lunge: 2.6, push: 5, stamina: 20, armorBreak: 0.3, sfx: 'swing_heavy', shake: 0.25 }),
    dash: A({ anim: 'dash', windup: 0.16, active: 0.18, recover: 0.36, dmg: 20, poise: 20, range: 2.5, arc: 150, lunge: 7.5, push: 4, stamina: 8, sfx: 'swing_sword' }),
    riposte: A({ anim: 'riposte', windup: 0.13, active: 0.14, recover: 0.34, dmg: 30, poise: 30, range: 2.5, arc: 120, lunge: 3.4, push: 4.5, armorBreak: 0.2, sfx: 'swing_sword', shake: 0.2 }),
    signature: A({ anim: 'shoot', windup: 0.46, active: 0.08, recover: 0.36, dmg: 40, poise: 26, proj: 'arrow', speed: 44, focus: 1, armorBreak: 0.25, sfx: 'bow' }),
    shot: A({ anim: 'shoot', windup: 0.4, active: 0.07, recover: 0.3, dmg: 15, poise: 10, proj: 'arrow', speed: 34, stamina: 9, draw: 0.75, gain: 1, armorBreak: 0.08, sfx: 'bow' }),
    signatureName: 'Longshot', signatureText: 'A heavy arrow, loosed in a heartbeat and without drawing for long. Breaks armour.',
    guard: { kind: 'parry', block: 0.65, drain: 15, arc: 150, name: 'Sword guard', text: 'Turn blades aside. A guard raised at the last moment staggers the attacker. With nobody at arm\'s length, he takes up the bow instead.' },
    roll: { kind: 'roll', name: 'Quick roll', text: 'Tumbles low and is back up at once, ready to roll or strike again.', time: 0.42, speed: 9.4, iframes: 0.3, cost: 14 },
    weapon: 'kael_sword', weaponName: 'Wayfinder blade', weaponT2: 'Thornsong blade',
    style: 'Balanced sword and bow', blurb: 'A tracker who has never lost a trail, and has never walked one without Fen.',
    traits: ['Balanced sword strings', 'Bow for distant threats', 'Tracks and trails glow brighter'],
  },
  nyra: {
    id: 'nyra', backs: { reach: 4.6 }, name: 'Nyra Voss', title: 'The Shadowblade', companion: 'onyx', gender: 'female', scale: 0.96,
    hp: 90, stamina: 115, staminaRegen: 32, armor: 0.02, poise: 16, walk: 2, run: 5, sprint: 7.4, accel: 34, jump: 6, climb: 0.8, noise: 0.45,
    lights: [
      A({ anim: 'light1', windup: 0.13, active: 0.1, recover: 0.19, dmg: 10, poise: 7, range: 2, arc: 130, lunge: 3, push: 1.4, sfx: 'swing_dagger' }),
      A({ anim: 'light2', windup: 0.12, active: 0.1, recover: 0.19, dmg: 10, poise: 7, range: 2, arc: 130, lunge: 3, push: 1.4, sfx: 'swing_dagger' }),
      A({ anim: 'light3', windup: 0.18, active: 0.2, recover: 0.32, dmg: 19, poise: 14, range: 2.2, arc: 260, lunge: 3.4, push: 2.6, sfx: 'swing_dagger' }),
    ],
    others: [
      A({ anim: 'light4', windup: 0.13, active: 0.1, recover: 0.19, dmg: 11, poise: 8, range: 1.95, arc: 100, lunge: 3.2, push: 1.4, sfx: 'swing_dagger' }),
      A({ anim: 'light5', windup: 0.13, active: 0.11, recover: 0.2, dmg: 10, poise: 8, range: 2.05, arc: 180, lunge: 2.6, push: 1.8, sfx: 'swing_dagger' }),
      A({ anim: 'light6', windup: 0.21, active: 0.16, recover: 0.34, dmg: 20, poise: 17, range: 2.3, arc: 90, lunge: 6, push: 2.6, armorBreak: 0.08, sfx: 'swing_dagger' }),
    ],
    heavy: A({ anim: 'heavy', windup: 0.32, active: 0.16, recover: 0.4, dmg: 40, poise: 34, range: 2.5, arc: 100, lunge: 8, push: 3.4, stamina: 20, armorBreak: 0.25, sfx: 'swing_heavy', shake: 0.2 }),
    swing: A({ anim: 'heavy2', windup: 0.27, active: 0.34, recover: 0.38, dmg: 21, poise: 19, range: 2.3, arc: 360, lunge: 3, push: 2.6, stamina: 20, armorBreak: 0.12, beats: [0, 0.5], sfx: 'swing_dagger', shake: 0.15 }),
    dash: A({ anim: 'dash', windup: 0.12, active: 0.2, recover: 0.32, dmg: 17, poise: 12, range: 2.1, arc: 200, lunge: 10.5, push: 2, stamina: 7, sfx: 'swing_dagger' }),
    riposte: A({ anim: 'riposte', windup: 0.16, active: 0.16, recover: 0.34, dmg: 14, poise: 14, range: 2.2, arc: 90, lunge: 6, push: 2, armorBreak: 0.12, beats: [0, 0.5], sfx: 'swing_dagger', shake: 0.15 }),
    signature: A({ anim: 'shoot', windup: 0.22, active: 0.08, recover: 0.28, dmg: 17, poise: 12, proj: 'knife', count: 3, spread: 0.12, speed: 27, focus: 1, armorBreak: 0.08, sfx: 'knives' }),
    shot: A({ anim: 'shoot', windup: 0.22, active: 0.07, recover: 0.26, dmg: 13, poise: 8, proj: 'knife', speed: 27, stamina: 8, draw: 0.5, gain: 0.6, armorBreak: 0.05, sfx: 'knives' }),
    signatureName: 'Fan of knives', signatureText: 'Throw three knives in a tight fan.',
    guard: { kind: 'veil', block: 0.35, drain: 26, arc: 360, name: 'Shadow veil', text: 'Fade from sight while stamina lasts. Strikes from the veil hit for triple damage, thrown knives half as hard again.' },
    roll: { kind: 'dive', name: 'Diving roll', text: 'Throws herself flat through the air and rolls out of the landing. The longest of the leaps aside, and she can break off a blow to do it. Whoever strikes at where she was is open to a harder blow.', time: 0.76, speed: 9.2, iframes: 0.62, cost: 13, nimble: true },
    weapon: 'nyra_blade', weaponName: 'Twin duskfangs', weaponT2: 'Twin nightglass fangs',
    style: 'Fast twin blades and ambush', blurb: 'She learned silence from a panther. The panther learned patience from her.',
    traits: ['Quick twin-blade chains', 'Quiet, with triple damage from hiding', 'Leaps on the backs of giants while Onyx holds their eye'],
  },
  bram: {
    id: 'bram', name: 'Bram Stoneheart', title: 'The Guardian', companion: 'bristle', gender: 'male', scale: 1.05,
    hp: 145, stamina: 105, staminaRegen: 24, armor: 0.2, poise: 60, walk: 1.6, run: 4, sprint: 5.9, accel: 19, jump: 5.4, climb: 1.2, noise: 1.2,
    lights: [
      A({ anim: 'light1', windup: 0.3, active: 0.15, recover: 0.33, dmg: 21, poise: 22, range: 2.4, arc: 130, lunge: 2, push: 4, armorBreak: 0.12, sfx: 'swing_hammer' }),
      A({ anim: 'light2', windup: 0.28, active: 0.15, recover: 0.36, dmg: 21, poise: 22, range: 2.4, arc: 140, lunge: 2, push: 4, armorBreak: 0.12, sfx: 'swing_hammer' }),
      A({ anim: 'light3', windup: 0.38, active: 0.15, recover: 0.5, dmg: 31, poise: 36, range: 2.6, arc: 110, lunge: 2.6, push: 6, armorBreak: 0.2, sfx: 'swing_hammer', shake: 0.25 }),
    ],
    others: [
      A({ anim: 'light4', windup: 0.3, active: 0.15, recover: 0.33, dmg: 22, poise: 24, range: 2.35, arc: 110, lunge: 2, push: 4.5, armorBreak: 0.14, sfx: 'swing_hammer' }),
      A({ anim: 'light5', windup: 0.22, active: 0.12, recover: 0.31, dmg: 15, poise: 30, range: 1.95, arc: 90, lunge: 3, push: 5.5, armorBreak: 0.08, sfx: 'shield_punch' }),
      A({ anim: 'light6', windup: 0.4, active: 0.16, recover: 0.5, dmg: 32, poise: 34, range: 2.6, arc: 190, lunge: 2.2, push: 7, armorBreak: 0.2, sfx: 'swing_hammer', shake: 0.25 }),
    ],
    heavy: A({ anim: 'heavy', windup: 0.66, active: 0.14, recover: 0.62, dmg: 52, poise: 70, range: 2.6, arc: 120, lunge: 2.4, push: 7, stamina: 26, blast: 2.6, armorBreak: 0.6, sfx: 'slam', shake: 0.6 }),
    swing: A({ anim: 'heavy2', windup: 0.56, active: 0.22, recover: 0.62, dmg: 44, poise: 60, range: 2.85, arc: 260, lunge: 2.4, push: 10, stamina: 24, armorBreak: 0.45, sfx: 'swing_hammer', shake: 0.5 }),
    dash: A({ anim: 'dash', windup: 0.24, active: 0.17, recover: 0.46, dmg: 29, poise: 40, range: 2.4, arc: 110, lunge: 6, push: 7, stamina: 10, armorBreak: 0.2, sfx: 'swing_hammer', shake: 0.3 }),
    riposte: A({ anim: 'riposte', windup: 0.15, active: 0.12, recover: 0.36, dmg: 18, poise: 55, range: 2.05, arc: 120, lunge: 4.5, push: 8, armorBreak: 0.15, sfx: 'shield_punch', shake: 0.3 }),
    signature: A({ anim: 'cast', windup: 0.5, active: 0.12, recover: 0.55, dmg: 26, poise: 80, focus: 1, blast: 5, push: 9, armorBreak: 0.5, sfx: 'quake', shake: 0.8 }),
    shot: A({ anim: 'hurl', windup: 0.32, active: 0.08, recover: 0.34, dmg: 19, poise: 46, proj: 'shield', speed: 22, stamina: 13, draw: 0.7, gain: 0.7, push: 6, armorBreak: 0.15, sfx: 'swing_hammer' }),
    signatureName: 'Deepquake', signatureText: 'Strike the ground. Everything nearby is thrown back and staggered.',
    guard: { kind: 'shield', block: 0.92, drain: 9, arc: 170, name: 'Shield wall', text: 'Brace behind the shield. Almost nothing gets through from the front. With nobody at arm\'s length he can hurl it, and it comes back to his arm.' },
    roll: { kind: 'ram', name: 'Ram and roll', text: 'Drives his shield shoulder through whatever is in the way, then rolls on over it.', time: 0.9, speed: 8.4, iframes: 0.6, cost: 26,
      ram: A({ anim: 'dodge', windup: 0.07, active: 0.32, recover: 0.51, dmg: 16, poise: 42, range: 1.05, arc: 150, push: 7.5, armorBreak: 0.2, sfx: 'ram', shake: 0.3 }) },
    weapon: 'bram_hammer', weaponName: 'Lodebreaker', weaponT2: 'Lodebreaker, rune-bound',
    style: 'Shield and warhammer', blurb: 'He held a collapsing tunnel open for nine hours. Bristle dug the last man out.',
    traits: ['Crushing, armour-breaking blows', 'The strongest guard', 'Hard to stagger'],
  },
  elara: {
    id: 'elara', name: 'Elara Moonveil', title: 'The Arcanist', companion: 'rune', gender: 'female', scale: 0.97,
    hp: 85, stamina: 100, staminaRegen: 28, armor: 0, poise: 14, walk: 1.8, run: 4.4, sprint: 6.4, accel: 26, jump: 5.7, climb: 1.05, noise: 0.8,
    lights: [
      A({ anim: 'light1', windup: 0.22, active: 0.06, recover: 0.24, dmg: 12, poise: 8, proj: 'bolt', speed: 24, sfx: 'bolt' }),
      A({ anim: 'light2', windup: 0.2, active: 0.06, recover: 0.24, dmg: 12, poise: 8, proj: 'bolt', speed: 24, sfx: 'bolt' }),
      A({ anim: 'light3', windup: 0.3, active: 0.08, recover: 0.38, dmg: 11, poise: 12, proj: 'bolt', count: 2, spread: 0.09, speed: 26, sfx: 'bolt' }),
    ],
    others: [
      A({ anim: 'light4', windup: 0.22, active: 0.06, recover: 0.24, dmg: 12, poise: 8, proj: 'bolt', speed: 24, sfx: 'bolt' }),
      A({ anim: 'light5', windup: 0.2, active: 0.06, recover: 0.24, dmg: 12, poise: 9, proj: 'bolt', speed: 28, sfx: 'bolt' }),
      A({ anim: 'light6', windup: 0.34, active: 0.1, recover: 0.4, dmg: 8, poise: 9, proj: 'bolt', count: 3, spread: 0.15, speed: 23, sfx: 'bolt' }),
    ],
    heavy: A({ anim: 'heavy', windup: 0.42, active: 0.18, recover: 0.44, dmg: 38, poise: 42, range: 5, arc: 86, push: 6, stamina: 22, armorBreak: 0.3, sfx: 'frost', shake: 0.2 }),
    swing: A({ anim: 'heavy2', windup: 0.4, active: 0.2, recover: 0.46, dmg: 33, poise: 46, range: 3.6, arc: 360, push: 7, stamina: 22, armorBreak: 0.25, sfx: 'frost', shake: 0.25 }),
    dash: A({ anim: 'dash', windup: 0.18, active: 0.16, recover: 0.34, dmg: 15, poise: 24, range: 2.4, arc: 170, lunge: 5, push: 6, stamina: 7, sfx: 'swing_staff' }),
    riposte: A({ anim: 'riposte', windup: 0.15, active: 0.12, recover: 0.36, dmg: 17, poise: 45, blast: 2.8, push: 9, armorBreak: 0.1, sfx: 'barrier_burst', shake: 0.25 }),
    signature: A({ anim: 'cast', windup: 0.48, active: 0.1, recover: 0.4, dmg: 47, poise: 54, proj: 'ember', speed: 22, blast: 3.1, focus: 1, armorBreak: 0.45, sfx: 'ember', shake: 0.4 }),
    shot: A({ anim: 'shoot', windup: 0.24, active: 0.06, recover: 0.26, dmg: 14, poise: 10, proj: 'bolt', speed: 30, stamina: 6, draw: 0.8, gain: 1.2, armorBreak: 0.05, sfx: 'bolt' }),
    signatureName: 'Ember lance', signatureText: 'Hurl a lance of old fire that bursts on impact.',
    guard: { kind: 'barrier', block: 0.85, drain: 13, arc: 360, name: 'Moonveil barrier', text: 'A shell of light that absorbs blows from every side.' },
    roll: { kind: 'blink', name: 'Blink', text: 'Is not there any more, and is a few strides on. Passes through creatures, never through stone. She can break off a spell to do it, and the next one strikes harder if something just missed her.', time: 0.52, speed: 5.4, iframes: 0.52, cost: 15, nimble: true },
    weapon: 'elara_staff', weaponName: 'Wayfarer staff', weaponT2: 'Staff of the first moon',
    style: 'Ranged elemental magic', blurb: 'She reads what the old people left behind. Rune finds where they hid it.',
    traits: ['Attacks from range', 'Frost cone and ember lance', 'Reads ancient runes'],
  },
};
export const HERO_IDS: HeroId[] = ['kael', 'nyra', 'bram', 'elara'];
