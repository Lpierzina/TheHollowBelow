import type { CompanionId, HeroId } from '../world/entities.ts';
import type { AttackDef } from './heroes.ts';

/** The badger digs in bouts, seconds: with the forepaws first, and from `kick` on he throws the spoil out behind him with the hind ones. */
export const SPADE = { cycle: 1.25, kick: 0.8 };
export interface CompanionDef {
  id: CompanionId; name: string; species: string; hero: HeroId;
  hp: number; walk: number; run: number; sprint: number; accel: number; jump: number; leapSpeed: number;
  radius: number; height: number; noise: number;
  /** How far the nose is ahead of the middle of the body, for animals that walk. */
  nose: number;
  flies?: boolean; climbs?: boolean;
  /** Fastest turn standing and at full speed (rad/s), and how hard it can stop (m/s²), where they differ from the others. */
  turn?: [number, number]; brake?: number;
  /** Highest edge above the feet that the forepaws can hook when a leap falls short. */
  reach: number;
  light: AttackDef; heavy: AttackDef;
  /** What takes turns with them. */
  light2: AttackDef; heavy2: AttackDef;
  /** Taunt or stun used on command or with the ability button. */
  distract: { anim: string; /** Seconds until the voice breaks out and the call takes effect. */ delay?: number; /** Whoever hears it turns round to it, even the largest. */ rivets?: boolean; time: number; radius: number; stun: number; cooldown: number; name: string; sfx: string };
  sense: { name: string; text: string };
  /** Hunting unseen: pace while keeping low, how much of it is noticed then, how far it leaps at somebody unaware, and what a blow is worth to somebody who minds another. */
  stalk?: { pace: number; seen: number; reach: number; flank: number };
  /** Flies at whoever has been stunned, from so far off. */
  fury?: { reach: number };
  /** Harder to hurt than it looks: the share of a blow its hide takes, what it takes to knock it off its feet, how often a blow finds nothing, seconds on the ground when beaten, health on getting up (0..1), and health a second once nobody has touched it for a while. */
  hardy?: { hide: number; poise: number; slip: number; down: number; up: number; mend: number };
  abilities: { name: string; text: string }[];
  blurb: string;
  cam: { dist: number; height: number; fov: number };
}
export const COMPANIONS: Record<CompanionId, CompanionDef> = {
  fen: {
    id: 'fen', name: 'Fen', species: 'Gray wolf', hero: 'kael', hp: 80, walk: 1.7, run: 5.2, sprint: 9, accel: 25, turn: [9, 4.6], brake: 20, jump: 5.8, leapSpeed: 8.4, reach: 1.15, radius: 0.33, height: 0.84, noise: 0.35, nose: 0.78,
    stalk: { pace: 2.5, seen: 0.5, reach: 4.8, flank: 1.25 },
    light: { anim: 'bite', windup: 0.18, active: 0.12, recover: 0.26, dmg: 14, poise: 9, range: 1.75, arc: 110, lunge: 4, push: 1.6, sfx: 'bite' },
    heavy: { anim: 'pounce', windup: 0.32, active: 0.24, recover: 0.42, dmg: 28, poise: 34, range: 2, arc: 120, lunge: 11, push: 4, stamina: 24, sfx: 'pounce' },
    light2: { anim: 'snap', windup: 0.16, active: 0.26, recover: 0.24, dmg: 9, poise: 6, range: 1.7, arc: 120, lunge: 3.2, push: 1.2, beats: [0, 0.5], sfx: 'bite' },
    heavy2: { anim: 'shake', windup: 0.24, active: 0.5, recover: 0.34, dmg: 11, poise: 14, range: 1.75, arc: 90, lunge: 5, push: 0.6, stamina: 24, beats: [0, 0.34, 0.68], sfx: 'bite' },
    distract: { anim: 'howl', delay: 0.34, time: 2.3, radius: 11, stun: 1.6, cooldown: 9, name: 'Rallying howl', sfx: 'howl' },
    sense: { name: 'Scent', text: 'The world dims and every trail lights up: people, prey, and things left behind.' },
    abilities: [{ name: 'Scent trails', text: 'Follow the living and the missing.' }, { name: 'Seize and drag', text: 'Take a small foe by the neck, haul it away and shake it. One that has not seen him goes down in a single pounce.' }, { name: 'By the arm', text: 'Hang on to the weapon arm of a big one while Kael strikes, and be gone.' }, { name: 'Debris digging', text: 'Clear loose rubble and slip through low passages.' }, { name: 'Rallying howl', text: 'Stagger and distract enemies.' }],
    blurb: 'Patient, watchful, and never quite off duty.', cam: { dist: 2.35, height: 0.92, fov: 64 },
  },
  onyx: {
    id: 'onyx', name: 'Onyx', species: 'Black panther', hero: 'nyra', hp: 85, walk: 1.5, run: 5, sprint: 9.4, accel: 24, turn: [8.5, 4.2], brake: 19, jump: 7.4, leapSpeed: 10.6, reach: 1.5, radius: 0.33, height: 0.82, noise: 0.25, nose: 0.78, climbs: true,
    light: { anim: 'claw', windup: 0.14, active: 0.12, recover: 0.22, dmg: 15, poise: 10, range: 1.85, arc: 130, lunge: 5, push: 1.6, sfx: 'swipe_cat' },
    heavy: { anim: 'pounce', windup: 0.36, active: 0.26, recover: 0.4, dmg: 34, poise: 44, range: 2.1, arc: 120, lunge: 13, push: 5, stamina: 26, sfx: 'pounce' },
    light2: { anim: 'rake', windup: 0.2, active: 0.26, recover: 0.24, dmg: 9, poise: 8, range: 1.85, arc: 130, lunge: 4, push: 1.4, beats: [0, 0.5], sfx: 'swipe_cat' },
    heavy2: { anim: 'whirl', windup: 0.3, active: 0.24, recover: 0.38, dmg: 27, poise: 38, range: 2.1, arc: 300, lunge: 4, push: 5, stamina: 26, sfx: 'swipe_cat' },
    distract: { anim: 'howl', delay: 0.32, time: 1.7, radius: 8, stun: 1.8, cooldown: 9, name: 'Panther roar', sfx: 'roar_cat' },
    sense: { name: 'Night eyes', text: 'Darkness opens. Climbable faces and high paths stand out in silver.' },
    stalk: { pace: 2.7, seen: 0.36, reach: 6.2, flank: 1.35 },
    abilities: [{ name: 'Climbing', text: 'Scale rough timber and clawed rock.' }, { name: 'Great leap', text: 'Sprint and jump to clear chasms no one else can.' }, { name: 'Stalk', text: 'Keep low and she is all but invisible. Whoever has not seen her goes down in one pounce.' }, { name: 'On its back', text: 'Leap onto the back of the largest enemies, tear at them, and spring clear.' }],
    blurb: 'Chooses her company carefully. She chose Nyra.', cam: { dist: 2.4, height: 0.86, fov: 64 },
  },
  bristle: {
    id: 'bristle', name: 'Bristle', species: 'Stoneback badger', hero: 'bram', hp: 110, walk: 1.4, run: 4.3, sprint: 7, accel: 24, jump: 4.6, leapSpeed: 6.2, reach: 0.8, radius: 0.26, height: 0.54, noise: 0.8, nose: 0.5,
    light: { anim: 'claw', windup: 0.2, active: 0.12, recover: 0.26, dmg: 13, poise: 13, range: 1.55, arc: 120, lunge: 3, push: 1.8, armorBreak: 0.14, sfx: 'claw' },
    heavy: { anim: 'slam', windup: 0.38, active: 0.16, recover: 0.46, dmg: 24, poise: 46, range: 1.9, arc: 160, lunge: 6, push: 5, stamina: 24, armorBreak: 0.45, blast: 1.8, sfx: 'slam_small' },
    light2: { anim: 'toss', windup: 0.24, active: 0.14, recover: 0.3, dmg: 14, poise: 20, range: 1.5, arc: 90, lunge: 4, push: 3.4, armorBreak: 0.2, sfx: 'claw' },
    heavy2: { anim: 'barrel', windup: 0.36, active: 0.5, recover: 0.4, dmg: 21, poise: 44, range: 1.35, arc: 200, lunge: 8.5, push: 6, stamina: 26, armorBreak: 0.35, sfx: 'barrel' },
    distract: { anim: 'brace', rivets: true, time: 1.5, radius: 9, stun: 2.8, cooldown: 8, name: 'Stoneback growl', sfx: 'growl' },
    fury: { reach: 4.6 }, hardy: { hide: 0.15, poise: 24, slip: 0.28, down: 8, up: 0.65, mend: 2 },
    sense: { name: 'Tremor sense', text: 'Listen through the ground. Hollow spaces and buried things ring like bells.' },
    abilities: [{ name: 'Excavation', text: 'Tunnel through soft earth and break mineral crusts.' }, { name: 'Burrow paths', text: 'Squeeze through the narrowest passages.' }, { name: 'Fury', text: 'Whoever has been stunned gets all his claws and teeth at once. The big ones he crawls all over.' }, { name: 'Stoneback growl', text: 'Every enemy near turns round to him, and its back to Bram. Blows glance off him meanwhile.' }, { name: 'Thick hide', text: 'Hard to hit, hard to hurt, and soon on his feet again. Wounds close by themselves.' }],
    blurb: 'Stubborn as bedrock, and about as easy to move.', cam: { dist: 1.95, height: 0.66, fov: 64 },
  },
  rune: {
    id: 'rune', name: 'Rune', species: 'Raven', hero: 'elara', hp: 60, walk: 1.1, run: 2.4, sprint: 3, accel: 20, jump: 4, leapSpeed: 3, reach: 0, radius: 0.2, height: 0.42, noise: 0.15, nose: 0, flies: true,
    light: { anim: 'peck', windup: 0.14, active: 0.12, recover: 0.22, dmg: 9, poise: 8, range: 1.5, arc: 140, lunge: 4, push: 1, sfx: 'peck' },
    heavy: { anim: 'dive', windup: 0.24, active: 0.32, recover: 0.36, dmg: 20, poise: 30, range: 1.7, arc: 160, lunge: 13, push: 3, stamina: 24, sfx: 'dive' },
    light2: { anim: 'talons', windup: 0.16, active: 0.24, recover: 0.24, dmg: 6, poise: 5, range: 1.5, arc: 140, lunge: 3, push: 0.8, beats: [0, 0.5], sfx: 'peck' },
    heavy2: { anim: 'gust', windup: 0.34, active: 0.2, recover: 0.4, dmg: 10, poise: 38, range: 3.2, arc: 110, push: 8, stamina: 24, sfx: 'gust' },
    distract: { anim: 'caw', time: 0.8, radius: 12, stun: 1.7, cooldown: 8, name: 'Mocking call', sfx: 'caw' },
    sense: { name: 'Raven sight', text: 'From above, mechanisms, glyphs and anything that glitters shine through the gloom.' },
    abilities: [{ name: 'Flight', text: 'Cross any gap and slip through high openings.' }, { name: 'Light-fingered', text: 'Carry small objects and work delicate switches.' }, { name: 'Flurry', text: 'Ten quick pecks in the face. It thinks of nothing else, and Elara strikes as often as she likes.' }, { name: 'Mocking call', text: 'Turn every head in the room.' }, { name: 'Clever bird', text: 'Scouts ahead, counts what lies in wait, fetches what glitters and shows the way.' }],
    blurb: 'Remembers everything. Repeats some of it.', cam: { dist: 1.75, height: 0.42, fov: 66 },
  },
};
