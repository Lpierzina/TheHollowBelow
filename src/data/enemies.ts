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
    ],
    defend: [
      { anim: 'hop', kind: 'hop', time: 0.42, from: 0.06, to: 0.62, cd: 2.6, p: 0.3, shot: 0.3, speed: 6.4, ways: ['side', 'back'], answer: [['attack1', 0.3], ['attack2', 0.3]], sfx: 'skitter_hop' },
      { anim: 'block', kind: 'block', time: 0.85, from: 0.12, to: 0.9, cd: 4, p: 0.2, through: 0.35, answer: [['attack3', 0.5], ['attack5', 0.3]], sfx: 'skitter_guard' },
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
    ],
    defend: [
      { anim: 'special', kind: 'hop', time: 0.8, from: 0.2, to: 0.7, cd: 5, p: 0.24, speed: 8.6, ways: ['back'], answer: [['attack3', 0.6]], sfx: 'stalker_leap' },
      { anim: 'slip', kind: 'hop', time: 0.46, from: 0.05, to: 0.6, cd: 3.4, p: 0.24, shot: 0.45, speed: 5.6, ways: ['side'], answer: [['attack1', 0.45], ['attack4', 0.2]], sfx: 'stalker_leap' },
      { anim: 'parry', kind: 'parry', time: 0.62, from: 0.08, to: 0.75, cd: 4.5, p: 0.26, answer: [['attack1', 0.75]], sfx: 'stalker_parry' },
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
    ],
    defend: [
      { anim: 'tuck', kind: 'block', time: 1.7, from: 0.12, to: 0.88, cd: 8, p: 0.22, shot: 0.12, through: 0.25, answer: [['special', 0.45], ['attack3', 0.4]], sfx: 'crawler_tuck' },
    ],
    xp: 48, drops: [{ item: 'glowquartz', chance: 1 }, { item: 'ore', chance: 0.6 }], weak: 'Heavy blows crack its crystal shell. Let it charge into stone and it will tip over.',
  },
  orc: {
    kind: 'orc', name: 'Orc Guard', hp: 360, poise: 120, staggerTime: 2, walk: 1.15, run: 2.5, accel: 10, turn: 2.5, radius: 0.62, height: 2.05, sight: 12.5, fov: 170, hearing: 0.75,
    attacks: [
      { anim: 'attack1', windup: 1.1, active: 0.2, recover: 1.05, dmg: 40, poise: 40, range: 2.5, arc: 160, lunge: 1.6, push: 8, sfx: 'orc_sweep', min: 0, max: 2.3, cd: 3.4, shake: 0.2, then: [['attack3', 0.4]] },
      { anim: 'attack2', windup: 1.45, active: 0.14, recover: 1.75, dmg: 62, poise: 60, push: 7, blast: 1.25, sfx: 'orc_chop', min: 0.5, max: 2.5, cd: 5, shake: 0.9 },
      { anim: 'special', windup: 0.6, active: 0.16, recover: 0.6, dmg: 13, poise: 30, range: 1.35, arc: 110, lunge: 2.4, push: 9, sfx: 'orc_shove', min: 0, max: 0.75, cd: 5.5, then: [['attack2', 0.3]] },
      // the same road back again with the other edge
      { anim: 'attack3', windup: 0.95, active: 0.2, recover: 1.1, dmg: 30, poise: 38, range: 2.5, arc: 160, lunge: 1.4, push: 8, sfx: 'orc_sweep', min: 0, max: 2.3, cd: 4.5, w: 0.7, shake: 0.2 },
      // the butt of the haft, straight into the ribs
      { anim: 'attack4', windup: 0.55, active: 0.14, recover: 0.7, dmg: 16, poise: 26, range: 2.35, arc: 44, lunge: 2.4, push: 6, sfx: 'orc_jab', min: 0.4, max: 2.2, cd: 5, w: 0.8, then: [['attack3', 0.3]] },
      // three strides and everything behind the edge
      { anim: 'attack5', windup: 1, active: 0.34, recover: 1.25, dmg: 42, poise: 46, range: 2.1, arc: 110, lunge: 6.4, push: 9, sfx: 'orc_sweep', min: 2.4, max: 4.6, cd: 8, shake: 0.4 },
    ],
    xp: 90, drops: [{ item: 'draught', chance: 1 }, { item: 'ore', chance: 1 }], weak: 'Slow, and proud of it. The flat of the axe stops whatever comes from in front, so step round behind it, or roll through the great overhead chop: the blade sticks fast in the floor, and then it is yours.',
  },
  goblin: {
    kind: 'goblin', name: 'Goblin Archer', hp: 48, poise: 20, staggerTime: 1.7, walk: 1.5, run: 5.2, accel: 30, turn: 9, radius: 0.36, height: 1.2, sight: 16, fov: 150, hearing: 1.2,
    attacks: [
      { anim: 'attack1', windup: 0.45, active: 0.12, recover: 0.5, dmg: 8, poise: 8, range: 1.5, arc: 80, lunge: 3, push: 2, sfx: 'goblin_stab', min: 0, max: 1.6, cd: 1.6 },
      { anim: 'attack2', windup: 1, active: 0.12, recover: 0.4, dmg: 12, poise: 10, push: 2, proj: 'arrow', speed: 21, sfx: 'goblin_shoot', min: 3, max: 14, cd: 1.2 },
      // two arrows in one breath, neither drawn as far
      { anim: 'attack3', windup: 0.95, active: 0.55, recover: 0.4, dmg: 7, poise: 7, push: 1.5, proj: 'arrow', speed: 18, beats: [0, 0.86], sfx: 'goblin_shoot', min: 3, max: 13.5, cd: 3, w: 0.7 },
      // the stave across the shins of whoever is too near
      { anim: 'attack4', windup: 0.4, active: 0.15, recover: 0.5, dmg: 7, poise: 14, range: 1.65, arc: 190, push: 5.5, sfx: 'goblin_swat', min: 0, max: 1.5, cd: 2.8 },
      // three on the string at once, the bow held flat
      { anim: 'attack5', windup: 1.2, active: 0.12, recover: 0.5, dmg: 7, poise: 8, push: 2, proj: 'arrow', count: 3, spread: 0.17, speed: 19, sfx: 'goblin_shoot', min: 3, max: 11, cd: 4.5, w: 0.6 },
    ],
    defend: [
      { anim: 'tumble', kind: 'hop', time: 0.55, from: 0.05, to: 0.7, cd: 3, p: 0.32, shot: 0.35, speed: 6, ways: ['side', 'back'], answer: [['attack3', 0.35]], sfx: 'goblin_tumble' },
      { anim: 'duck', kind: 'hop', time: 0.5, from: 0.14, to: 0.72, cd: 3, p: 0.18, shot: 0.15, speed: 0, answer: [['attack1', 0.4], ['attack4', 0.4]], sfx: 'goblin_tumble' },
    ],
    xp: 18, drops: [{ item: 'ore', chance: 0.35 }, { item: 'draught', chance: 0.15 }], weak: 'It shoots, then runs for cover. Roll through the arrow or guard against it, then chase it down before it can hide. Any blow spoils its aim.',
  },
};
/** Ordinary creatures return after resting at a waylight, or this many seconds after the area was last visited. */
export const RESPAWN_SECONDS = 900;
