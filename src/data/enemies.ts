import type { EnemyKind } from '../world/entities.ts';
import type { AttackDef } from './heroes.ts';
/** One thing an enemy can do to someone. */
export type Move = AttackDef & {
  /** How near and how far its target may be. */
  min: number; max: number; cd: number; charge?: boolean;
  /** How often it comes up beside the others (1 when not given), and whether it also catches those at the side and behind. */
  w?: number; wide?: boolean;
  /** What it may go straight on to, and how likely that is. */
  then?: [string, number][];
  /** It may start out as this one and turn into another half way: the name of the show it puts on, how often, and for how long. */
  feint?: { anim: string; p: number; time: number };
  /** For those who carry two: only with the first (0) or the second (1) of their weapons in hand. */
  arm?: 0 | 1;
};
/** One way of not being hit. */
export interface Defence {
  anim: string; /** Gets out of the way, takes it on something hard, or knocks it aside. */ kind: 'hop' | 'block' | 'parry';
  /** Seconds in all; the part of it (0..1) during which it works; seconds before it can do it again. */
  time: number; from: number; to: number; cd: number;
  /** Chance of it when a blow is seen coming, and when a shot is. */
  p: number; shot?: number;
  /** For a hop: speed in m/s and the ways it may go. */
  speed?: number; ways?: ('back' | 'side')[];
  /** For a block: the share of the damage that still gets through. */
  through?: number;
  /** Only with this weapon in hand, see `Move`. */ arm?: 0 | 1;
  /** What it does straight after, when it worked. */
  answer?: [string, number][];
  sfx: string;
}
export interface EnemyDef {
  kind: EnemyKind; name: string; hp: number; poise: number; staggerTime: number;
  walk: number; run: number; accel: number; turn: number; radius: number; height: number;
  sight: number; fov: number; hearing: number;
  attacks: Move[]; defend?: Defence[];
  xp: number; drops: { item: string; chance: number }[];
  /** Shell integrity: damage passes through scaled until broken. */
  armor?: number;
  hides?: boolean;
  /** Too heavy to be knocked over by a rush from behind, and broad enough to be climbed on. */ big?: boolean;
  weak: string;
}
export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  skitterer: {
    kind: 'skitterer', name: 'Cave Skitterer', hp: 42, poise: 20, staggerTime: 1.5, walk: 1.6, run: 5.4, accel: 34, turn: 9, radius: 0.42, height: 0.55, sight: 8, fov: 200, hearing: 1.35,
    attacks: [
      { anim: 'attack1', windup: 0.42, active: 0.14, recover: 0.5, dmg: 9, poise: 8, range: 1.45, arc: 90, lunge: 4, push: 1.5, sfx: 'skitter_bite', min: 0, max: 1.6, cd: 1.5 },
      { anim: 'attack2', windup: 0.55, active: 0.34, recover: 0.6, dmg: 12, poise: 14, range: 1.3, arc: 120, lunge: 9, push: 2.5, sfx: 'skitter_leap', min: 2.2, max: 4.6, cd: 4 },
      // two quick snaps, left and right
      { anim: 'attack3', windup: 0.38, active: 0.42, recover: 0.55, dmg: 6, poise: 5, range: 1.5, arc: 110, lunge: 2.6, push: 1.2, beats: [0, 0.55], sfx: 'skitter_bite', min: 0, max: 1.5, cd: 3 },
      // the lamp comes up over its back and throws a gob of burning light
      { anim: 'attack4', windup: 0.66, active: 0.12, recover: 0.6, dmg: 7, poise: 6, proj: 'spit', speed: 11, push: 1, sfx: 'skitter_spit', min: 3.2, max: 7.5, cd: 6, w: 0.8 },
      // whips round for whoever got behind it
      { anim: 'attack5', windup: 0.44, active: 0.2, recover: 0.55, dmg: 8, poise: 12, range: 1.35, arc: 360, push: 4, sfx: 'skitter_leap', min: 0, max: 1.2, cd: 4.5, w: 0.7, wide: true },
      // rears up, and both forelegs come down like spikes, one after the other
      { anim: 'attack6', windup: 0.6, active: 0.46, recover: 0.6, dmg: 8, poise: 11, range: 1.6, arc: 80, lunge: 2.4, push: 1.6, beats: [0.16, 0.6], sfx: 'skitter_bite', min: 0, max: 1.6, cd: 4.5, w: 0.8 },
      // flat to the floor with its jaws wide open, straight through whoever stands there
      { anim: 'attack7', windup: 0.58, active: 0.5, recover: 0.7, dmg: 11, poise: 18, range: 1.15, arc: 120, lunge: 7.6, push: 4.5, sfx: 'skitter_leap', min: 2, max: 4.8, cd: 6, w: 0.9 },
    ],
    defend: [
      { anim: 'hop', kind: 'hop', time: 0.42, from: 0.06, to: 0.62, cd: 2.6, p: 0.3, shot: 0.3, speed: 6.4, ways: ['side', 'back'], answer: [['attack1', 0.3], ['attack2', 0.3]], sfx: 'skitter_hop' },
      { anim: 'block', kind: 'block', time: 0.85, from: 0.12, to: 0.9, cd: 4, p: 0.2, through: 0.35, answer: [['attack3', 0.5], ['attack5', 0.3]], sfx: 'skitter_guard' },
      { anim: 'parry', kind: 'parry', time: 0.6, from: 0.08, to: 0.6, cd: 5, p: 0.12, answer: [['attack6', 0.4], ['attack1', 0.4]], sfx: 'skitter_guard' },
    ],
    xp: 12, drops: [{ item: 'ore', chance: 0.18 }, { item: 'draught', chance: 0.05 }], weak: 'Its glowing abdomen: strike from behind, or while it lies stunned on its back.',
  },
  stalker: {
    kind: 'stalker', name: 'Hollow Stalker', hp: 104, poise: 34, staggerTime: 2, walk: 1.2, run: 6, accel: 24, turn: 6, radius: 0.5, height: 1.5, sight: 13, fov: 130, hearing: 1, hides: true,
    attacks: [
      { anim: 'attack1', windup: 0.5, active: 0.2, recover: 0.55, dmg: 16, poise: 18, range: 2.2, arc: 120, lunge: 4, push: 3, sfx: 'stalker_swipe', min: 0, max: 2.4, cd: 2, then: [['attack1', 0.22], ['attack4', 0.2]] },
      { anim: 'attack2', windup: 0.85, active: 0.2, recover: 0.8, dmg: 27, poise: 34, range: 2.6, arc: 70, lunge: 3, push: 5, sfx: 'stalker_rake', min: 0, max: 2.8, cd: 5.5, feint: { anim: 'feint', p: 0.26, time: 0.5 } },
      // from out of reach, flat and long, both hands first
      { anim: 'attack3', windup: 0.62, active: 0.36, recover: 0.75, dmg: 19, poise: 26, range: 1.7, arc: 100, lunge: 10.5, push: 5, sfx: 'stalker_pounce', min: 2.6, max: 5.6, cd: 5.5 },
      // drops low and reaps the legs all the way round
      { anim: 'attack4', windup: 0.56, active: 0.24, recover: 0.65, dmg: 15, poise: 24, range: 2.35, arc: 320, reachY: 1.2, push: 3.5, sfx: 'stalker_swipe', min: 0, max: 2.1, cd: 4.5, w: 0.8, wide: true },
      // left, right, and both
      { anim: 'attack5', windup: 0.58, active: 0.84, recover: 0.8, dmg: 9, poise: 12, range: 2.15, arc: 110, lunge: 2.6, push: 2.2, beats: [0.1, 0.42, 0.82], sfx: 'stalker_swipe', min: 0, max: 2.3, cd: 6, w: 0.85 },
      // throws its mantle open and screams: it hurts little, but it sends people reeling
      { anim: 'attack6', windup: 0.9, active: 0.3, recover: 0.8, dmg: 5, poise: 32, blast: 3.3, push: 8, sfx: 'stalker_shriek', min: 0, max: 2.9, cd: 11, w: 0.6, wide: true, then: [['attack3', 0.5]] },
    ],
    defend: [
      { anim: 'special', kind: 'hop', time: 0.8, from: 0.2, to: 0.7, cd: 5, p: 0.24, speed: 8.6, ways: ['back'], answer: [['attack3', 0.6]], sfx: 'stalker_leap' },
      { anim: 'slip', kind: 'hop', time: 0.46, from: 0.05, to: 0.6, cd: 3.4, p: 0.24, shot: 0.45, speed: 5.6, ways: ['side'], answer: [['attack1', 0.45], ['attack4', 0.2]], sfx: 'stalker_leap' },
      { anim: 'parry', kind: 'parry', time: 0.62, from: 0.08, to: 0.75, cd: 4.5, p: 0.26, answer: [['attack1', 0.45], ['attack5', 0.35]], sfx: 'stalker_parry' },
      { anim: 'veil', kind: 'block', time: 0.95, from: 0.12, to: 0.85, cd: 6, p: 0.16, shot: 0.16, through: 0.3, answer: [['attack4', 0.5], ['attack6', 0.3]], sfx: 'stalker_parry' },
      { anim: 'duck', kind: 'hop', time: 0.52, from: 0.1, to: 0.68, cd: 4.5, p: 0.14, shot: 0.2, speed: 0, answer: [['attack4', 0.7]], sfx: 'stalker_leap' },
    ],
    xp: 34, drops: [{ item: 'glowquartz', chance: 0.5 }, { item: 'draught', chance: 0.2 }], weak: 'It bares its pale throat when it rears up. Hit it then.',
  },
  crawler: {
    kind: 'crawler', name: 'Crystal Crawler', hp: 130, poise: 70, staggerTime: 4, walk: 0.9, run: 2.1, accel: 8, turn: 2.4, radius: 0.8, height: 1, sight: 9, fov: 150, hearing: 0.8, armor: 1,
    attacks: [
      { anim: 'attack1', windup: 0.8, active: 0.9, recover: 0.9, dmg: 24, poise: 44, range: 1.7, arc: 80, lunge: 8, push: 8, sfx: 'crawler_ram', min: 2.4, max: 7, cd: 6, charge: true },
      { anim: 'attack2', windup: 0.7, active: 0.14, recover: 0.7, dmg: 18, poise: 30, blast: 2.9, sfx: 'crawler_stomp', min: 0, max: 2.6, cd: 3, then: [['attack2', 0.3]] },
      { anim: 'special', windup: 1, active: 0.12, recover: 0.9, dmg: 10, poise: 10, proj: 'shard', count: 7, spread: 0.32, speed: 13, sfx: 'crawler_shards', min: 3.5, max: 10, cd: 9 },
      // swings the whole shell round, for whoever thought its flank was safe
      { anim: 'attack3', windup: 0.78, active: 0.32, recover: 0.85, dmg: 17, poise: 34, range: 1.55, arc: 360, push: 8, sfx: 'crawler_whirl', min: 0, max: 1.5, cd: 5, wide: true },
      // ploughs its horn through the floor, and the stone in front of it stands up in spikes
      { anim: 'attack4', windup: 0.95, active: 0.12, recover: 1, dmg: 17, poise: 30, proj: 'rift', speed: 9, push: 4, sfx: 'crawler_shards', min: 2, max: 8, cd: 8, w: 0.9 },
      // one short hook of the horn
      { anim: 'attack5', windup: 0.46, active: 0.16, recover: 0.6, dmg: 12, poise: 20, range: 1.5, arc: 80, lunge: 2.4, push: 4.5, sfx: 'crawler_ram', min: 0, max: 1.5, cd: 3.4, w: 0.8, then: [['attack2', 0.25]] },
    ],
    defend: [
      { anim: 'tuck', kind: 'block', time: 1.7, from: 0.12, to: 0.88, cd: 8, p: 0.22, shot: 0.12, through: 0.25, answer: [['special', 0.45], ['attack3', 0.4]], sfx: 'crawler_tuck' },
      { anim: 'brace', kind: 'parry', time: 0.75, from: 0.1, to: 0.7, cd: 6, p: 0.2, answer: [['attack5', 0.8]], sfx: 'crawler_tuck' },
    ],
    xp: 48, drops: [{ item: 'glowquartz', chance: 1 }, { item: 'ore', chance: 0.6 }], weak: 'Heavy blows crack its crystal shell. Let it charge into stone and it will tip over.',
  },
  orc: {
    kind: 'orc', name: 'Orc Guard', hp: 360, poise: 120, staggerTime: 2, walk: 1.4, run: 3.3, accel: 13, turn: 3, radius: 0.62, height: 2.05, sight: 12.5, fov: 170, hearing: 0.75, big: true,
    attacks: [
      { anim: 'attack1', windup: 0.97, active: 0.2, recover: 1.05, dmg: 48, poise: 40, range: 2.5, arc: 160, lunge: 1.6, push: 8, sfx: 'orc_sweep', min: 0, max: 2.3, cd: 3.4, shake: 0.2, then: [['attack3', 0.4]] },
      { anim: 'attack2', windup: 1.28, active: 0.14, recover: 1.75, dmg: 66, poise: 60, push: 7, blast: 1.25, sfx: 'orc_chop', min: 0.5, max: 2.5, cd: 5, shake: 0.9 },
      { anim: 'special', windup: 0.53, active: 0.16, recover: 0.6, dmg: 16, poise: 30, range: 1.35, arc: 110, lunge: 2.4, push: 9, sfx: 'orc_shove', min: 0, max: 0.75, cd: 5.5, then: [['attack2', 0.3]] },
      // the same road back again with the other edge
      { anim: 'attack3', windup: 0.84, active: 0.2, recover: 1.1, dmg: 36, poise: 38, range: 2.5, arc: 160, lunge: 1.4, push: 8, sfx: 'orc_sweep', min: 0, max: 2.3, cd: 4.5, w: 0.7, shake: 0.2 },
      // the butt of the haft, straight into the ribs
      { anim: 'attack4', windup: 0.48, active: 0.14, recover: 0.7, dmg: 19, poise: 26, range: 2.35, arc: 44, lunge: 2.4, push: 6, sfx: 'orc_jab', min: 0.4, max: 2.2, cd: 5, w: 0.8, then: [['attack3', 0.3]] },
      // three strides and everything behind the edge
      { anim: 'attack5', windup: 0.88, active: 0.34, recover: 1.25, dmg: 50, poise: 46, range: 2.1, arc: 110, lunge: 6.4, push: 9, sfx: 'orc_sweep', min: 2.4, max: 4.6, cd: 8, shake: 0.4 },
      // the sole of its boot, for whoever thought to stand under the haft
      { anim: 'attack6', windup: 0.44, active: 0.16, recover: 0.65, dmg: 17, poise: 36, range: 1.5, arc: 70, lunge: 1.6, push: 11, sfx: 'orc_shove', min: 0, max: 1.1, cd: 6, w: 0.9, then: [['attack5', 0.45]] },
      // from behind its heel, up past somebody's chin
      { anim: 'attack7', windup: 0.88, active: 0.2, recover: 1, dmg: 40, poise: 48, range: 2.35, arc: 70, lunge: 2.2, push: 9, sfx: 'orc_sweep', min: 0.3, max: 2.3, cd: 5.5, w: 0.8, shake: 0.2, then: [['attack2', 0.3]] },
    ],
    defend: [
      { anim: 'catch', kind: 'parry', time: 0.75, from: 0.06, to: 0.6, cd: 7, p: 0.16, answer: [['attack4', 0.5], ['attack6', 0.4]], sfx: 'orc_block' },
      { anim: 'sway', kind: 'hop', time: 0.62, from: 0.08, to: 0.62, cd: 5, p: 0.16, shot: 0.12, speed: 3.4, ways: ['back'], answer: [['attack7', 0.5], ['attack5', 0.3]], sfx: 'orc_step' },
    ],
    xp: 90, drops: [{ item: 'draught', chance: 1 }, { item: 'ore', chance: 1 }], weak: 'They guard in twos: while you look at one the other walks round behind you, so keep both in front of you. The flat of the axe stops whatever comes from in front, so step round behind it, or roll through the great overhead chop: the blade sticks fast in the floor, and then it is yours.',
  },
  goblin: {
    kind: 'goblin', name: 'Goblin Archer', hp: 48, poise: 20, staggerTime: 1.7, walk: 1.5, run: 6, accel: 30, turn: 9, radius: 0.36, height: 1.2, sight: 16, fov: 150, hearing: 1.2,
    attacks: [
      { anim: 'attack1', windup: 0.45, active: 0.12, recover: 0.5, dmg: 8, poise: 8, range: 1.5, arc: 80, lunge: 3, push: 2, sfx: 'goblin_stab', min: 0, max: 1.6, cd: 1.6 },
      { anim: 'attack2', windup: 1, active: 0.12, recover: 0.4, dmg: 12, poise: 10, push: 2, proj: 'arrow', speed: 21, sfx: 'goblin_shoot', min: 3, max: 14, cd: 1.2 },
      // two arrows in one breath, neither drawn as far
      { anim: 'attack3', windup: 0.95, active: 0.55, recover: 0.4, dmg: 7, poise: 7, push: 1.5, proj: 'arrow', speed: 18, beats: [0, 0.86], sfx: 'goblin_shoot', min: 3, max: 13.5, cd: 3, w: 0.7 },
      // the stave across the shins of whoever is too near
      { anim: 'attack4', windup: 0.4, active: 0.15, recover: 0.5, dmg: 7, poise: 14, range: 1.65, arc: 190, push: 5.5, sfx: 'goblin_swat', min: 0, max: 1.5, cd: 2.8 },
      // three on the string at once, the bow held flat
      { anim: 'attack5', windup: 1.2, active: 0.12, recover: 0.5, dmg: 7, poise: 8, push: 2, proj: 'arrow', count: 3, spread: 0.17, speed: 19, sfx: 'goblin_shoot', min: 3, max: 11, cd: 4.5, w: 0.6 },
      // a clay pot with fire in it, lobbed over whatever stands in between
      { anim: 'attack6', windup: 0.95, active: 0.12, recover: 0.7, dmg: 13, poise: 16, push: 4, proj: 'pot', speed: 10.5, blast: 1.9, sfx: 'goblin_swat', min: 4, max: 11, cd: 9, w: 0.6 },
      // up and sideways, and looses in the air
      { anim: 'attack7', windup: 0.9, active: 0.14, recover: 0.5, dmg: 10, poise: 9, push: 2, proj: 'arrow', speed: 21, sfx: 'goblin_shoot', min: 3, max: 12, cd: 4, w: 0.7 },
    ],
    defend: [
      { anim: 'tumble', kind: 'hop', time: 0.55, from: 0.05, to: 0.7, cd: 3, p: 0.32, shot: 0.35, speed: 6, ways: ['side', 'back'], answer: [['attack3', 0.35]], sfx: 'goblin_tumble' },
      { anim: 'duck', kind: 'hop', time: 0.5, from: 0.14, to: 0.72, cd: 3, p: 0.18, shot: 0.15, speed: 0, answer: [['attack1', 0.4], ['attack4', 0.4]], sfx: 'goblin_tumble' },
      { anim: 'flip', kind: 'hop', time: 0.62, from: 0.08, to: 0.68, cd: 4, p: 0.2, shot: 0.1, speed: 6.6, ways: ['back'], answer: [['attack2', 0.3], ['attack5', 0.25]], sfx: 'goblin_tumble' },
    ],
    xp: 18, drops: [{ item: 'ore', chance: 0.35 }, { item: 'draught', chance: 0.15 }], weak: 'It shoots, then runs for cover. Roll through the arrow or guard against it, then chase it down before it can hide. Any blow spoils its aim.',
  },
  raider: {
    kind: 'raider', name: 'Goblin Raider', hp: 66, poise: 26, staggerTime: 1.6, walk: 1.5, run: 5.7, accel: 28, turn: 7, radius: 0.38, height: 1.25, sight: 12, fov: 160, hearing: 1.1,
    attacks: [
      { anim: 'attack1', windup: 0.46, active: 0.16, recover: 0.5, dmg: 10, poise: 10, range: 1.55, arc: 110, lunge: 3.2, push: 2, sfx: 'goblin_stab', min: 0, max: 1.6, cd: 1.8, then: [['attack2', 0.45]] },
      { anim: 'attack2', windup: 0.5, active: 0.16, recover: 0.55, dmg: 11, poise: 12, range: 1.55, arc: 110, lunge: 3.2, push: 2.5, sfx: 'goblin_stab', min: 0, max: 1.6, cd: 2.4, then: [['attack4', 0.25]] },
      // off both feet, cleaver first
      { anim: 'attack3', windup: 0.66, active: 0.34, recover: 0.8, dmg: 17, poise: 24, range: 1.35, arc: 80, lunge: 8.4, push: 4, sfx: 'goblin_swat', min: 2.2, max: 4.6, cd: 5.5 },
      // the boss of the shield
      { anim: 'attack4', windup: 0.4, active: 0.16, recover: 0.5, dmg: 6, poise: 26, range: 1.3, arc: 90, lunge: 4, push: 7, sfx: 'block_shield', min: 0, max: 1.3, cd: 4, w: 0.8, then: [['attack1', 0.35]] },
      // at the shins
      { anim: 'attack5', windup: 0.48, active: 0.18, recover: 0.6, dmg: 9, poise: 16, range: 1.7, arc: 190, reachY: 0.9, push: 2.5, sfx: 'goblin_swat', min: 0, max: 1.5, cd: 4, w: 0.7 },
      // over the rim of the shield, straight and far
      { anim: 'attack6', windup: 0.54, active: 0.14, recover: 0.55, dmg: 12, poise: 11, range: 1.95, arc: 44, lunge: 4.4, push: 2, sfx: 'goblin_stab', min: 0.6, max: 2.3, cd: 3.2, w: 0.9 },
    ],
    defend: [
      { anim: 'parry', kind: 'parry', time: 0.58, from: 0.06, to: 0.66, cd: 5, p: 0.16, answer: [['attack1', 0.45], ['attack4', 0.4]], sfx: 'block_shield' },
      { anim: 'tumble', kind: 'hop', time: 0.55, from: 0.05, to: 0.7, cd: 3.4, p: 0.2, shot: 0.1, speed: 5.8, ways: ['side', 'back'], answer: [['attack5', 0.4], ['attack6', 0.3]], sfx: 'goblin_tumble' },
      { anim: 'flip', kind: 'hop', time: 0.62, from: 0.08, to: 0.68, cd: 6, p: 0.1, speed: 6.2, ways: ['back'], answer: [['attack3', 0.6]], sfx: 'goblin_tumble' },
    ],
    xp: 24, drops: [{ item: 'ore', chance: 0.4 }, { item: 'draught', chance: 0.15 }], weak: 'What strikes its shield from in front does little. Break the guard with a heavy blow, go round it, or wait: behind its own swing it stands open.',
  },
  thornshot: {
    kind: 'thornshot', name: 'Thornshot', hp: 68, poise: 28, staggerTime: 1.5, walk: 1.6, run: 6.2, accel: 30, turn: 9, radius: 0.34, height: 1.55, sight: 17, fov: 160, hearing: 1.25,
    attacks: [
      // the heel of her boot, for whoever gets within reach of a long leg
      { anim: 'attack1', windup: 0.42, active: 0.14, recover: 0.55, dmg: 9, poise: 24, range: 1.6, arc: 80, lunge: 2.2, push: 7.5, sfx: 'thornshot_swat', min: 0, max: 1.6, cd: 2.4 },
      { anim: 'attack2', windup: 0.92, active: 0.12, recover: 0.4, dmg: 13, poise: 11, push: 2, proj: 'arrow', speed: 24, sfx: 'thornshot_shoot', min: 3, max: 15, cd: 1.2 },
      // three from a flat bow
      { anim: 'attack3', windup: 1.15, active: 0.12, recover: 0.5, dmg: 9, poise: 9, push: 2, proj: 'arrow', count: 3, spread: 0.15, speed: 21, sfx: 'thornshot_shoot', min: 3, max: 12, cd: 4.5, w: 0.8 },
      // the arrow in her fist
      { anim: 'attack4', windup: 0.38, active: 0.13, recover: 0.5, dmg: 10, poise: 10, range: 1.6, arc: 70, lunge: 3, push: 2, sfx: 'thornshot_stab', min: 0, max: 1.6, cd: 2 },
      // one and another straight after it
      { anim: 'attack5', windup: 0.85, active: 0.55, recover: 0.4, dmg: 9, poise: 8, push: 1.5, proj: 'arrow', speed: 21, beats: [0, 0.86], sfx: 'thornshot_shoot', min: 3, max: 14, cd: 3, w: 0.8 },
      // off her feet and sideways, and looses in the air
      { anim: 'attack7', windup: 0.86, active: 0.14, recover: 0.5, dmg: 12, poise: 10, push: 2, proj: 'arrow', speed: 23, sfx: 'thornshot_shoot', min: 3, max: 13, cd: 4, w: 0.8 },
    ],
    defend: [
      { anim: 'hop', kind: 'hop', time: 0.5, from: 0.06, to: 0.68, cd: 2.8, p: 0.36, shot: 0.4, speed: 6.2, ways: ['side', 'back'], answer: [['attack1', 0.35], ['attack5', 0.3]], sfx: 'thornshot_tumble' },
      { anim: 'duck', kind: 'hop', time: 0.5, from: 0.14, to: 0.72, cd: 3, p: 0.18, shot: 0.18, speed: 0, answer: [['attack4', 0.5], ['attack1', 0.4]], sfx: 'thornshot_tumble' },
    ],
    xp: 34, drops: [{ item: 'ore', chance: 0.6 }, { item: 'draught', chance: 0.3 }], weak: 'She struts where you can see her because the others are where you cannot. Do not stand and stare. Keep off the line of her bow, and when she has shot, run her down.',
  },
  pothelm: {
    kind: 'pothelm', name: 'Pot-Helm', hp: 80, poise: 30, staggerTime: 1.5, walk: 1.5, run: 5.6, accel: 28, turn: 7.5, radius: 0.36, height: 1.2, sight: 12, fov: 160, hearing: 0.9,
    attacks: [
      { anim: 'attack1', windup: 0.44, active: 0.16, recover: 0.5, dmg: 10, poise: 11, range: 1.55, arc: 110, lunge: 3.2, push: 2, sfx: 'pothelm_stab', min: 0, max: 1.6, cd: 1.8, then: [['attack2', 0.45]] },
      { anim: 'attack2', windup: 0.48, active: 0.16, recover: 0.55, dmg: 11, poise: 13, range: 1.55, arc: 110, lunge: 3.2, push: 2.5, sfx: 'pothelm_stab', min: 0, max: 1.6, cd: 2.4, then: [['attack6', 0.35]] },
      // off both feet, cleaver first
      { anim: 'attack3', windup: 0.64, active: 0.34, recover: 0.8, dmg: 17, poise: 26, range: 1.35, arc: 80, lunge: 8.4, push: 4, sfx: 'pothelm_swat', min: 2.2, max: 4.6, cd: 5.5 },
      // the lid, flat in the teeth
      { anim: 'attack4', windup: 0.38, active: 0.16, recover: 0.5, dmg: 7, poise: 28, range: 1.3, arc: 90, lunge: 4, push: 7.5, sfx: 'pot_ring', min: 0, max: 1.3, cd: 4, w: 0.8, then: [['attack1', 0.4]] },
      // at the shins
      { anim: 'attack5', windup: 0.48, active: 0.18, recover: 0.6, dmg: 11, poise: 17, range: 1.65, arc: 190, reachY: 0.9, push: 2.5, sfx: 'pothelm_swat', min: 0, max: 1.5, cd: 4, w: 0.7 },
      // and that is what the pot is for
      { anim: 'attack6', windup: 0.6, active: 0.2, recover: 0.7, dmg: 13, poise: 38, range: 1.2, arc: 70, lunge: 6, push: 9, sfx: 'pot_ring', min: 0, max: 2.1, cd: 5, w: 0.9, shake: 0.2 },
    ],
    defend: [
      { anim: 'parry', kind: 'parry', time: 0.58, from: 0.06, to: 0.66, cd: 4.6, p: 0.2, answer: [['attack6', 0.45], ['attack1', 0.4]], sfx: 'pot_ring' },
      { anim: 'hop', kind: 'hop', time: 0.46, from: 0.05, to: 0.66, cd: 3.4, p: 0.2, shot: 0.12, speed: 5.8, ways: ['side', 'back'], answer: [['attack5', 0.4], ['attack3', 0.3]], sfx: 'pothelm_tumble' },
      { anim: 'duck', kind: 'hop', time: 0.5, from: 0.14, to: 0.72, cd: 5, p: 0.1, shot: 0.14, speed: 0, answer: [['attack6', 0.7]], sfx: 'pothelm_tumble' },
    ],
    xp: 36, drops: [{ item: 'ore', chance: 0.7 }, { item: 'draught', chance: 0.25 }], weak: 'Everything from in front rings off the lid, and the pot has a harder head in it than yours. A heavy blow beats the lid down, or go round her while she swings.',
  },
  warbraid: {
    kind: 'warbraid', name: 'Warbraid', hp: 230, poise: 76, staggerTime: 1.7, walk: 1.5, run: 4, accel: 18, turn: 5, radius: 0.46, height: 1.92, sight: 21, fov: 160, hearing: 0.9, big: true,
    attacks: [
      // a knife in each hand: one, the other, and both across each other
      { anim: 'attack6', arm: 1, windup: 0.39, active: 0.14, recover: 0.42, dmg: 15, poise: 12, range: 1.75, arc: 110, lunge: 2.8, push: 2, sfx: 'swing_dagger', min: 0, max: 1.8, cd: 1.4, then: [['attack7', 0.6]] },
      { anim: 'attack7', arm: 1, windup: 0.37, active: 0.14, recover: 0.45, dmg: 15, poise: 12, range: 1.75, arc: 110, lunge: 2.8, push: 2, sfx: 'swing_dagger', min: 0, max: 1.8, cd: 1.8, then: [['attack5', 0.45]] },
      { anim: 'attack5', arm: 1, windup: 0.51, active: 0.22, recover: 0.6, dmg: 24, poise: 24, range: 1.75, arc: 130, lunge: 3.4, push: 4, sfx: 'warbraid_shove', min: 0, max: 1.9, cd: 3.4 },
      // out of a run, the long way in
      { anim: 'attack8', arm: 1, windup: 0.46, active: 0.28, recover: 0.7, dmg: 21, poise: 22, range: 1.6, arc: 70, lunge: 8.6, push: 4, sfx: 'swing_dagger', min: 2.2, max: 4.6, cd: 5 },
      // a shaft as long as a spear, drawn all the way back: it goes through a guard's strength like a hammer
      { anim: 'attack1', arm: 0, windup: 1.24, active: 0.12, recover: 0.75, dmg: 34, poise: 42, push: 8, proj: 'greatarrow', speed: 31, sfx: 'warbraid_shoot', min: 5, max: 24, cd: 2.6 },
      { anim: 'attack2', arm: 0, windup: 0.78, active: 0.12, recover: 0.5, dmg: 18, poise: 16, push: 3, proj: 'greatarrow', speed: 26, sfx: 'warbraid_shoot', min: 3.4, max: 17, cd: 2.2, w: 0.7 },
      // the ball goes round at the end of the braid, and everything near her had better be elsewhere
      { anim: 'attack3', windup: 0.64, active: 0.5, recover: 0.7, dmg: 27, poise: 36, range: 2.3, arc: 360, push: 9, sfx: 'warbraid_sweep', min: 0, max: 2.1, cd: 5, w: 1.1, shake: 0.25 },
      // over her head and down on theirs
      { anim: 'attack4', windup: 0.78, active: 0.24, recover: 0.95, dmg: 40, poise: 48, range: 2.5, arc: 46, push: 6, sfx: 'warbraid_chop', min: 0.5, max: 2.4, cd: 6, w: 0.9, shake: 0.6 },
      { anim: 'attack9', windup: 0.42, active: 0.14, recover: 0.6, dmg: 13, poise: 32, range: 1.7, arc: 70, lunge: 2, push: 11, sfx: 'warbraid_shove', min: 0, max: 1.5, cd: 4.5, w: 0.8 },
    ],
    defend: [
      { anim: 'parry', arm: 1, kind: 'parry', time: 0.62, from: 0.06, to: 0.68, cd: 4.5, p: 0.24, answer: [['attack5', 0.5], ['attack3', 0.3]], sfx: 'parry' },
      { anim: 'hop', kind: 'hop', time: 0.52, from: 0.07, to: 0.66, cd: 4, p: 0.18, shot: 0.22, speed: 5.4, ways: ['back', 'side'], answer: [['attack4', 0.4], ['attack2', 0.3]], sfx: 'warbraid_step' },
      { anim: 'duck', kind: 'hop', time: 0.55, from: 0.14, to: 0.7, cd: 6, p: 0.1, shot: 0.16, speed: 0, answer: [['attack3', 0.7]], sfx: 'warbraid_step' },
    ],
    xp: 80, drops: [{ item: 'draught', chance: 1 }, { item: 'ironwood', chance: 1 }], weak: 'From afar she is at her worst, and she keeps it that way: the long draw is your warning, so step aside when she holds still. Chase her down, and she must put the bow away for her knives. When the braid goes back over her shoulder, roll; while she hauls the ball in again she is yours.',
  },  longbow: {
    kind: 'longbow', name: 'Orc Longbow', hp: 210, poise: 76, staggerTime: 1.7, walk: 1.5, run: 4, accel: 18, turn: 5, radius: 0.46, height: 2.12, sight: 25, fov: 160, hearing: 0.9, big: true,
    attacks: [
      // a knife in each hand: one, the other, and both across each other
      { anim: 'attack6', arm: 1, windup: 0.39, active: 0.14, recover: 0.42, dmg: 15, poise: 12, range: 1.75, arc: 110, lunge: 2.8, push: 2, sfx: 'swing_dagger', min: 0, max: 1.8, cd: 1.4, then: [['attack7', 0.6]] },
      { anim: 'attack7', arm: 1, windup: 0.37, active: 0.14, recover: 0.45, dmg: 15, poise: 12, range: 1.75, arc: 110, lunge: 2.8, push: 2, sfx: 'swing_dagger', min: 0, max: 1.8, cd: 1.8, then: [['attack5', 0.45]] },
      { anim: 'attack5', arm: 1, windup: 0.51, active: 0.22, recover: 0.6, dmg: 24, poise: 24, range: 1.75, arc: 130, lunge: 3.4, push: 4, sfx: 'longbow_shove', min: 0, max: 1.9, cd: 3.4 },
      // out of a run, the long way in
      { anim: 'attack8', arm: 1, windup: 0.46, active: 0.28, recover: 0.7, dmg: 21, poise: 22, range: 1.6, arc: 70, lunge: 8.6, push: 4, sfx: 'swing_dagger', min: 2.2, max: 4.6, cd: 5 },
      // a shaft as long as a spear, drawn all the way back: it goes through a guard's strength like a hammer
      { anim: 'attack1', arm: 0, windup: 1.24, active: 0.12, recover: 0.75, dmg: 34, poise: 42, push: 8, proj: 'greatarrow', speed: 31, sfx: 'longbow_shoot', min: 5, max: 27, cd: 2.6 },
      { anim: 'attack2', arm: 0, windup: 0.78, active: 0.12, recover: 0.5, dmg: 18, poise: 16, push: 3, proj: 'greatarrow', speed: 26, sfx: 'longbow_shoot', min: 3.4, max: 20, cd: 2.2, w: 0.7 },
      { anim: 'attack9', windup: 0.42, active: 0.14, recover: 0.6, dmg: 13, poise: 32, range: 1.7, arc: 70, lunge: 2, push: 11, sfx: 'longbow_shove', min: 0, max: 1.5, cd: 4.5, w: 0.8 },
    ],
    defend: [
      { anim: 'parry', arm: 1, kind: 'parry', time: 0.62, from: 0.06, to: 0.68, cd: 4.5, p: 0.24, answer: [['attack5', 0.5], ['attack9', 0.3]], sfx: 'parry' },
      { anim: 'hop', kind: 'hop', time: 0.52, from: 0.07, to: 0.66, cd: 4, p: 0.18, shot: 0.22, speed: 5.4, ways: ['back', 'side'], answer: [['attack2', 0.5]], sfx: 'longbow_step' },
      { anim: 'duck', kind: 'hop', time: 0.55, from: 0.14, to: 0.7, cd: 6, p: 0.1, shot: 0.16, speed: 0, answer: [['attack9', 0.6]], sfx: 'longbow_step' },
    ],
    xp: 75, drops: [{ item: 'draught', chance: 1 }, { item: 'ironwood', chance: 1 }], weak: 'He stands as far away as he can see and high up if he can, and the others keep you busy for him. Put stone between the two of you, or one of his own: he does not shoot through them. Run at him and he gives way twice; the third time he has only his knives.',
  },
  skullmother: {
    kind: 'skullmother', name: 'Skullmother', hp: 180, poise: 58, staggerTime: 1.7, walk: 1.7, run: 6.8, accel: 30, turn: 7, radius: 0.42, height: 1.75, sight: 14, fov: 170, hearing: 1.2, big: true,
    attacks: [
      { anim: 'attack1', windup: 0.57, active: 0.2, recover: 0.6, dmg: 25, poise: 28, range: 2.2, arc: 150, lunge: 3, push: 6, sfx: 'skullmother_sweep', min: 0, max: 2.2, cd: 2.2, shake: 0.2, then: [['attack4', 0.4]] },
      { anim: 'attack2', windup: 0.78, active: 0.16, recover: 0.95, dmg: 38, poise: 46, range: 2.1, arc: 60, push: 6, blast: 1.2, sfx: 'skullmother_chop', min: 0.4, max: 2.2, cd: 5, shake: 0.6 },
      // once all the way round on one foot
      { anim: 'attack3', windup: 0.61, active: 0.42, recover: 0.7, dmg: 24, poise: 32, range: 2.25, arc: 360, push: 8, sfx: 'skullmother_sweep', min: 0, max: 2, cd: 5, w: 0.8, wide: true },
      { anim: 'attack4', windup: 0.52, active: 0.2, recover: 0.65, dmg: 27, poise: 34, range: 2.1, arc: 90, lunge: 2.4, push: 7, sfx: 'skullmother_sweep', min: 0.2, max: 2.2, cd: 4, w: 0.8, shake: 0.2 },
      // the haft, straight into the chest
      { anim: 'attack5', windup: 0.37, active: 0.14, recover: 0.5, dmg: 11, poise: 24, range: 1.7, arc: 60, lunge: 3, push: 7, sfx: 'skullmother_jab', min: 0, max: 1.5, cd: 3, then: [['attack1', 0.45]] },
      // hooks a leg and pulls
      { anim: 'attack6', windup: 0.46, active: 0.2, recover: 0.6, dmg: 16, poise: 40, range: 2.1, arc: 90, reachY: 1, push: -3, sfx: 'skullmother_wrench', min: 0.5, max: 2.2, cd: 6, w: 0.7, then: [['attack2', 0.6]] },
      // off both feet from a long way out
      { anim: 'attack7', windup: 0.57, active: 0.34, recover: 0.85, dmg: 36, poise: 44, range: 1.9, arc: 90, lunge: 11, push: 7, sfx: 'skullmother_chop', min: 2.6, max: 5.8, cd: 4.5, w: 1.3, shake: 0.6 },
      { anim: 'attack8', windup: 0.37, active: 0.14, recover: 0.5, dmg: 12, poise: 26, range: 1.7, arc: 70, lunge: 2.4, push: 9, sfx: 'skullmother_shove', min: 0, max: 1.5, cd: 3.6, w: 0.9 },
    ],
    defend: [
      { anim: 'hop', kind: 'hop', time: 0.48, from: 0.05, to: 0.68, cd: 2.4, p: 0.34, shot: 0.4, speed: 6.8, ways: ['side', 'back'], answer: [['attack7', 0.3], ['attack8', 0.3], ['attack1', 0.3]], sfx: 'skullmother_step' },
      { anim: 'parry', kind: 'parry', time: 0.6, from: 0.06, to: 0.66, cd: 5, p: 0.18, answer: [['attack5', 0.5], ['attack4', 0.4]], sfx: 'skullmother_block' },
      { anim: 'duck', kind: 'hop', time: 0.5, from: 0.12, to: 0.7, cd: 5, p: 0.12, shot: 0.16, speed: 0, answer: [['attack6', 0.7]], sfx: 'skullmother_step' },
    ],
    xp: 80, drops: [{ item: 'draught', chance: 1 }, { item: 'glowquartz', chance: 1 }], weak: 'Nobody outruns her, so do not try. She strikes, circles and comes in again with a leap: wait for the leap, step out from under it, and hit her while the maul is down.',
  },
  champion: {
    kind: 'champion', name: 'Pit Champion', hp: 340, poise: 110, staggerTime: 1.8, walk: 1.5, run: 4.4, accel: 20, turn: 5.5, radius: 0.48, height: 1.62, sight: 15, fov: 170, hearing: 1, big: true,
    attacks: [
      { anim: 'attack1', arm: 0, windup: 0.42, active: 0.16, recover: 0.45, dmg: 19, poise: 20, range: 1.75, arc: 110, lunge: 3.2, push: 3, sfx: 'champion_shove', min: 0, max: 1.8, cd: 1.6, then: [['attack2', 0.6]] },
      { anim: 'attack2', arm: 0, windup: 0.39, active: 0.16, recover: 0.5, dmg: 19, poise: 20, range: 1.75, arc: 110, lunge: 3.2, push: 3, sfx: 'champion_shove', min: 0, max: 1.8, cd: 2, then: [['attack3', 0.5]] },
      { anim: 'attack3', arm: 0, windup: 0.52, active: 0.24, recover: 0.65, dmg: 26, poise: 34, range: 1.75, arc: 130, lunge: 3.4, push: 5, sfx: 'champion_sweep', min: 0, max: 1.9, cd: 4 },
      { anim: 'attack4', arm: 0, windup: 0.64, active: 0.34, recover: 0.8, dmg: 25, poise: 32, range: 1.9, arc: 200, lunge: 3, push: 6, sfx: 'champion_sweep', min: 0, max: 2, cd: 5, w: 0.8 },
      // her shoulder, and all of her behind it
      { anim: 'attack5', windup: 0.52, active: 0.4, recover: 0.75, dmg: 22, poise: 46, range: 1.3, arc: 90, lunge: 9, push: 11, sfx: 'champion_shove', min: 2.2, max: 5, cd: 6.5, shake: 0.3 },
      { anim: 'attack6', windup: 0.4, active: 0.16, recover: 0.6, dmg: 18, poise: 40, range: 1.35, arc: 70, lunge: 3.4, push: 8, sfx: 'champion_jab', min: 0, max: 1.3, cd: 4.5, w: 0.8, then: [['attack1', 0.4]] },
      // one axe, and the other after it
      { anim: 'throw_r', arm: 0, windup: 0.57, active: 0.1, recover: 0.5, dmg: 22, poise: 30, push: 6, proj: 'axe', speed: 17, sfx: 'swing_heavy', min: 3, max: 12, cd: 1.6, w: 1.4, then: [['throw_l', 0.55]] },
      { anim: 'throw_l', arm: 0, windup: 0.53, active: 0.1, recover: 0.5, dmg: 22, poise: 30, push: 6, proj: 'axe', speed: 17, sfx: 'swing_heavy', min: 3, max: 12, cd: 1.6, w: 1.2 },
      // the same great axe the guards carry, and she is stronger than they are
      { anim: 'great1', arm: 1, windup: 0.75, active: 0.2, recover: 0.8, dmg: 34, poise: 42, range: 2.3, arc: 160, lunge: 2.2, push: 8, sfx: 'champion_sweep', min: 0, max: 2.3, cd: 2.6, shake: 0.25, then: [['great4', 0.4]] },
      { anim: 'great2', arm: 1, windup: 1.01, active: 0.16, recover: 1.3, dmg: 52, poise: 60, range: 2.2, arc: 50, push: 7, blast: 1.3, sfx: 'champion_chop', min: 0.4, max: 2.4, cd: 5, shake: 0.9 },
      { anim: 'great3', arm: 1, windup: 0.78, active: 0.42, recover: 0.9, dmg: 28, poise: 42, range: 2.3, arc: 360, push: 9, sfx: 'champion_sweep', min: 0, max: 2.1, cd: 6, w: 0.8, wide: true },
      { anim: 'great4', arm: 1, windup: 0.69, active: 0.2, recover: 0.85, dmg: 29, poise: 46, range: 2.2, arc: 80, lunge: 2.4, push: 9, sfx: 'champion_sweep', min: 0.2, max: 2.3, cd: 4.5, w: 0.8, shake: 0.2 },
      { anim: 'great5', arm: 1, windup: 0.39, active: 0.14, recover: 0.6, dmg: 13, poise: 32, range: 1.8, arc: 60, lunge: 3, push: 8, sfx: 'champion_jab', min: 0, max: 1.6, cd: 3.4, then: [['great1', 0.45]] },
    ],
    defend: [
      { anim: 'parry', arm: 0, kind: 'parry', time: 0.62, from: 0.06, to: 0.68, cd: 4.5, p: 0.24, answer: [['attack6', 0.35], ['attack3', 0.4]], sfx: 'parry' },
      { anim: 'guard2', arm: 1, kind: 'parry', time: 0.7, from: 0.06, to: 0.64, cd: 5, p: 0.24, answer: [['great5', 0.5], ['great4', 0.35]], sfx: 'champion_block' },
      { anim: 'hop', kind: 'hop', time: 0.5, from: 0.06, to: 0.64, cd: 4.5, p: 0.14, shot: 0.2, speed: 5, ways: ['side', 'back'], answer: [['attack5', 0.4], ['throw_r', 0.3]], sfx: 'champion_step' },
    ],
    xp: 130, drops: [{ item: 'draught', chance: 1 }, { item: 'bronze', chance: 1 }, { item: 'glowquartz', chance: 1 }], weak: 'An axe she has thrown is an axe she wants back. Stand between her and it, or strike while she bends down for it. With both gone she takes the great axe from her back: slower, heavier, and stuck in the floor for a moment after the big chop.',
  },
};
/** Ordinary creatures return after resting at a waylight, or this many seconds after the area was last visited. */
export const RESPAWN_SECONDS = 900;
