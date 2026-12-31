import type { RegionId } from './layout.ts';
import { DRIP_SPOTS } from './waterSpots.ts';

/** A place where water drips: from `top` down to `floor`, onto water or stone, once every `every` seconds. */
export interface Drip { region: RegionId; x: number; z: number; top: number; floor: number; wet: boolean; every: number; /** Seconds the fall takes. */ fall: number; /** Head start, so no two keep time. */ off: number }
export const DRIPS: Drip[] = DRIP_SPOTS.map(([region, x, z, top, floor, wet, every], i) => ({ region, x, z, top, floor, wet: wet === 1, every, fall: Math.sqrt((top - floor) / 4.9), off: (i * 0.618034) % 1 }));
/** The ring spreads for this long before the round starts again. */
export const RING = 1.7;
/** Which drop is the last to have landed at a moment. The picture and the sound both go by this, so a drop is heard when it is seen to land. */
export const landed = (d: Drip, time: number): number => Math.floor(((time % 1000) + d.off * d.every + RING) / d.every);
