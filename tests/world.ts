import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { initNav, Nav } from '../src/sim/nav.ts';
import { initPhysics, Physics } from '../src/sim/physics.ts';
import type { SimWorld } from '../src/sim/sim.ts';
import { decodeMap } from '../src/world/map.ts';
import type { Placed } from '../src/world/props.ts';
import { decodeTerrain } from '../src/world/terrain.ts';
import { propTable } from '../tools/world/common.ts';

const DIR = new URL('../public/assets/world/', import.meta.url).pathname;
const gz = (n: string) => new Uint8Array(gunzipSync(readFileSync(DIR + n)));
/** Loads the shipped world data exactly as the browser does, minus rendering. */
export async function loadWorld(): Promise<SimWorld> {
  await Promise.all([initPhysics(), initNav()]);
  const placed = JSON.parse(readFileSync(DIR + 'placed.json', 'utf8')) as Placed[];
  return { phys: new Physics(decodeTerrain(gz('terrain.hbz')), placed, propTable()), nav: new Nav(gz('nav_human.hbz'), gz('nav_small.hbz')), map: decodeMap(gz('map.hbz')) };
}
