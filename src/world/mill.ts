import { WATERS } from './layout.ts';

/**
 * The great wheel of the Waterworks, turned by the race it stands in. Angles run the way the water pushes: 0 is a paddle straight
 * down, a quarter turn is the side where paddles rise out of the water. All water about the wheel hangs on these numbers.
 */
const race = WATERS.find((w) => w.id === 'channel')!, [a, b] = [race.p[0], race.p[1]];
export const WHEEL = {
  x: -9, y: -28.2 + 3.15, z: -104, /** Outer edge of the paddles, and half their width. */ r: 2.98, half: 0.55, paddles: 16,
  /** Radians per second at full flow. */ speed: 0.75, /** Which way the race runs along z. */ flow: Math.sign(b[2] - a[2]),
  /** Water level at the wheel, against its axle. */ level: a[1] + ((b[1] - a[1]) * (-104 - a[2])) / (b[2] - a[2]) + 28.2 - 3.15,
} as const;
/** Turning the rotor about x by this for every radian travelled moves the paddles in the water along with the current. */
export const TURN = -WHEEL.flow;
