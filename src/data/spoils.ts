import type { HeroId } from '../world/entities.ts';

/** Weapons that orcs have taken from others who came down here before, and carry on their backs until somebody takes them back. */
export type SpoilId = 'ember' | 'red' | 'storm' | 'pit';
export const SPOIL_IDS: readonly SpoilId[] = ['ember', 'red', 'storm', 'pit'];
export interface SpoilDef {
  /** The spawn that carries it. */ by: string;
  /** What it is called in each hero's hands. */ name: Record<HeroId, string>;
  /** What it does besides cutting. */ power: string; /** In two or three words, for a small space. */ brief: string; story: string;
  /** Its light, in the air and on the floor. */ glow: readonly [number, number, number];
}
export const SPOILS: Record<SpoilId, SpoilDef> = {
  ember: {
    by: 'or2', name: { kael: 'Cinderbrand', nyra: 'Twin cinder fangs', bram: 'The Furnace', elara: 'The Ember Cage' }, glow: [1, 0.36, 0.07],
    power: 'Heavy strikes set fire to whatever they hit.', brief: 'Heavy strikes burn', story: 'Black iron with the forge still in it. It was never let go cold.',
  },
  red: {
    by: 'sm1', name: { kael: 'Redfang', nyra: 'Twin redfangs', bram: 'The Red Ram', elara: 'Bloodhorn' }, glow: [1, 0.1, 0.11],
    power: 'Every blow that lands gives you back a little health.', brief: 'Blows restore health', story: 'The Skullmother bound it in horn and bone, and it has been thirsty since.',
  },
  storm: {
    by: 'wb1', name: { kael: 'Stormsplitter', nyra: 'Twin storm forks', bram: 'Thunderhead', elara: 'Stormfork' }, glow: [0.2, 0.55, 1],
    power: 'Every fourth blow that lands throws lightning into the enemies near by.', brief: 'Every fourth blow: lightning', story: 'Blue steel, forked like the sky it fell from. The hair on your arms stands up.',
  },
  pit: {
    by: 'pc1', name: { kael: "The Pit King's cleaver", nyra: 'Twin pit carvers', bram: 'The Strongbox', elara: 'The Wheel of the Pit' }, glow: [1, 0.72, 0.26],
    power: 'The heaviest of them all: it staggers sooner and breaks guards and shells faster.', brief: 'Breaks guards and shells', story: 'Won in the pit, gilded in the pit, and far too big for anybody sensible.',
  },
};
/** Every how many landed blows the lightning comes, how far it leaps and how much of the blow it carries. */
export const STORM = { every: 4, reach: 6.5, share: 0.55, most: 2 };
/** How long it burns and how much of the heavy blow it does in that time, once more. */
export const FIRE = { time: 3, share: 0.5 };
/** How much of each blow comes back as health. */
export const DRINK = 0.07;
export const PIT = { poise: 1.5, crack: 1.5, plus: 0.05 };
/** What one more of the same kind adds to the damage of every blow. */
export const WHET = 0.06;
