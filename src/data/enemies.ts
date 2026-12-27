import type { EnemyKind } from '../world/entities.ts';
import type { AttackDef } from './heroes.ts';
export interface EnemyDef {
  kind: EnemyKind; name: string; hp: number; poise: number; staggerTime: number;
  walk: number; run: number; accel: number; turn: number; radius: number; height: number;
  sight: number; fov: number; hearing: number;
  attacks: (AttackDef & { min: number; max: number; cd: number; charge?: boolean })[];
  xp: number; drops: { item: string; chance: number }[];
  /** Shell integrity: damage passes through scaled until broken. */
  armor?: number;
  hides?: boolean;
  weak: string;
}
export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  skitterer: {
    kind: 'skitterer', name: 'Cave Skitterer', hp: 32, poise: 14, staggerTime: 1.5, walk: 1.6, run: 5.4, accel: 34, turn: 9, radius: 0.42, height: 0.55, sight: 8, fov: 200, hearing: 1.35,
    attacks: [
      { anim: 'attack1', windup: 0.42, active: 0.14, recover: 0.5, dmg: 9, poise: 8, range: 1.45, arc: 90, lunge: 4, push: 1.5, sfx: 'skitter_bite', min: 0, max: 1.6, cd: 1.5 },
      { anim: 'attack2', windup: 0.55, active: 0.34, recover: 0.6, dmg: 12, poise: 14, range: 1.3, arc: 120, lunge: 9, push: 2.5, sfx: 'skitter_leap', min: 2.2, max: 4.6, cd: 4 },
    ],
    xp: 12, drops: [{ item: 'ore', chance: 0.18 }, { item: 'draught', chance: 0.05 }], weak: 'Its glowing abdomen: strike from behind, or while it lies stunned on its back.',
  },
  stalker: {
    kind: 'stalker', name: 'Hollow Stalker', hp: 78, poise: 34, staggerTime: 2, walk: 1.2, run: 6, accel: 24, turn: 6, radius: 0.5, height: 1.5, sight: 13, fov: 130, hearing: 1, hides: true,
    attacks: [
      { anim: 'attack1', windup: 0.5, active: 0.2, recover: 0.55, dmg: 16, poise: 18, range: 2.2, arc: 120, lunge: 4, push: 3, sfx: 'stalker_swipe', min: 0, max: 2.4, cd: 2 },
      { anim: 'attack2', windup: 0.85, active: 0.2, recover: 0.8, dmg: 27, poise: 34, range: 2.6, arc: 70, lunge: 3, push: 5, sfx: 'stalker_rake', min: 0, max: 2.8, cd: 5.5 },
    ],
    xp: 34, drops: [{ item: 'glowquartz', chance: 0.5 }, { item: 'draught', chance: 0.2 }], weak: 'It bares its pale throat when it rears up. Hit it then.',
  },
  crawler: {
    kind: 'crawler', name: 'Crystal Crawler', hp: 120, poise: 70, staggerTime: 4, walk: 0.9, run: 2.1, accel: 8, turn: 2.4, radius: 0.8, height: 1, sight: 9, fov: 150, hearing: 0.8, armor: 1,
    attacks: [
      { anim: 'attack1', windup: 0.8, active: 0.9, recover: 0.9, dmg: 24, poise: 44, range: 1.7, arc: 80, lunge: 8, push: 8, sfx: 'crawler_ram', min: 2.4, max: 7, cd: 6, charge: true },
      { anim: 'attack2', windup: 0.7, active: 0.14, recover: 0.7, dmg: 18, poise: 30, blast: 2.9, sfx: 'crawler_stomp', min: 0, max: 2.6, cd: 3 },
      { anim: 'special', windup: 1, active: 0.12, recover: 0.9, dmg: 10, poise: 10, proj: 'shard', count: 7, spread: 0.32, speed: 13, sfx: 'crawler_shards', min: 3.5, max: 10, cd: 9 },
    ],
    xp: 48, drops: [{ item: 'glowquartz', chance: 1 }, { item: 'ore', chance: 0.6 }], weak: 'Heavy blows crack its crystal shell. Let it charge into stone and it will tip over.',
  },
  orc: {
    kind: 'orc', name: 'Orc Guard', hp: 360, poise: 120, staggerTime: 2, walk: 1.15, run: 2.5, accel: 10, turn: 2.5, radius: 0.62, height: 2.05, sight: 12.5, fov: 170, hearing: 0.75,
    attacks: [
      { anim: 'attack1', windup: 1.1, active: 0.2, recover: 1.05, dmg: 38, poise: 40, range: 2.5, arc: 160, lunge: 1.6, push: 8, sfx: 'orc_sweep', min: 0, max: 2.3, cd: 3.4, shake: 0.2 },
      { anim: 'attack2', windup: 1.45, active: 0.14, recover: 1.75, dmg: 62, poise: 60, push: 7, blast: 1.25, sfx: 'orc_chop', min: 0.5, max: 2.5, cd: 5, shake: 0.9 },
      { anim: 'special', windup: 0.6, active: 0.16, recover: 0.6, dmg: 13, poise: 30, range: 1.35, arc: 110, lunge: 2.4, push: 9, sfx: 'orc_shove', min: 0, max: 0.75, cd: 5.5 },
    ],
    xp: 90, drops: [{ item: 'draught', chance: 1 }, { item: 'ore', chance: 1 }], weak: 'Slow, and proud of it. The flat of the axe stops whatever comes from in front, so step round behind it, or roll through the great overhead chop: the blade sticks fast in the floor, and then it is yours.',
  },
  goblin: {
    kind: 'goblin', name: 'Goblin Archer', hp: 40, poise: 16, staggerTime: 1.7, walk: 1.5, run: 5.2, accel: 30, turn: 9, radius: 0.36, height: 1.2, sight: 16, fov: 150, hearing: 1.2,
    attacks: [
      { anim: 'attack1', windup: 0.45, active: 0.12, recover: 0.5, dmg: 8, poise: 8, range: 1.5, arc: 80, lunge: 3, push: 2, sfx: 'goblin_stab', min: 0, max: 1.6, cd: 1.6 },
      { anim: 'attack2', windup: 1, active: 0.12, recover: 0.4, dmg: 12, poise: 10, push: 2, proj: 'arrow', speed: 21, sfx: 'goblin_shoot', min: 3, max: 14, cd: 1.2 },
    ],
    xp: 18, drops: [{ item: 'ore', chance: 0.35 }, { item: 'draught', chance: 0.15 }], weak: 'It shoots, then runs for cover. Roll through the arrow or guard against it, then chase it down before it can hide. Any blow spoils its aim.',
  },
};
/** Ordinary creatures return after resting at a waylight, or this many seconds after the area was last visited. */
export const RESPAWN_SECONDS = 900;
