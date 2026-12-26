import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { decodeTerrain, type TerrainChunk } from '../../src/world/terrain.ts';
import type { BoxCollider, Placed, PropTable } from '../../src/world/props.ts';
import type { V3 } from '../../src/world/layout.ts';

export const OUT = 'public/assets/world';
export function save(name: string, data: Uint8Array): number { mkdirSync(OUT, { recursive: true }); const z = gzipSync(data, { level: 9 }); writeFileSync(`${OUT}/${name}`, z); return z.length; }
export const load = (name: string): Uint8Array => new Uint8Array(gunzipSync(readFileSync(`${OUT}/${name}`)));
export const terrain = (): TerrainChunk[] => decodeTerrain(load('terrain.hbz'));
export const placed = (): Placed[] => JSON.parse(readFileSync(`${OUT}/placed.json`, 'utf8'));

const box = (c: V3, h: V3, yaw = 0): BoxCollider => ({ c, h, yaw });
/** Conservative stand-ins, used only for props the art kits have not described yet. */
const FALLBACK: Record<string, [number, number, number]> = { barrel: [0.35, 0.5, 0.35], crate_a: [0.5, 0.5, 0.5], crate_b: [0.4, 0.4, 0.4], minecart: [0.6, 0.6, 0.9], minecart_full: [0.6, 0.7, 0.9], boulder_a: [0.6, 0.5, 0.6], boulder_b: [0.8, 0.6, 0.8], boulder_c: [1, 0.8, 1], boulder_d: [1.2, 1, 1.2], pillar: [0.8, 3.5, 0.8], pillar_broken: [0.8, 1.5, 0.8], rubble_large: [2.6, 1.7, 1.2], shroom_giant: [0.5, 2.5, 0.5], crystal_giant: [1.3, 3, 1.3], crystal_a: [0.6, 1, 0.6], crystal_b: [0.7, 1, 0.7], crystal_c: [0.6, 0.8, 0.6], timber_beam: [2, 0.15, 0.15], machine_core: [1.9, 2.5, 1.9], bridge_deck: [2, 0.3, 2], bridge_deck_broken: [2, 0.3, 1.9], water_wheel: [1.2, 3, 3], workbench: [0.9, 0.45, 0.4], brazier_ancient: [0.4, 0.7, 0.4], statue_pair: [1.4, 1.7, 0.9], well: [0.9, 0.6, 0.9] };
const TOP0 = new Set(['bridge_deck', 'bridge_deck_broken']);

export function propTable(): PropTable {
  const t: PropTable = {};
  for (const [k, h] of Object.entries(FALLBACK)) { const top = TOP0.has(k); t[k] = { min: [-h[0], top ? -h[1] * 2 : 0, -h[2]], max: [h[0], top ? 0 : h[1] * 2, h[2]], boxes: [box([0, top ? -h[1] : h[1], 0], h)] }; }
  for (const f of ['tools/assets/env_a/props.json', 'tools/assets/env_b/props.json', 'tools/world/props.override.json']) if (existsSync(f)) {
    const j = JSON.parse(readFileSync(f, 'utf8')) as Record<string, Record<string, unknown>>;
    const src = (j.props ?? j) as Record<string, Record<string, unknown>>;
    for (const [k, v] of Object.entries(src)) {
      if (!v || typeof v !== 'object') continue;
      const ab = (v.aabb ?? v) as Record<string, V3> | V3[];
      const min = (Array.isArray(ab) ? ab[0] : ab.min) ?? t[k]?.min ?? [0, 0, 0], max = (Array.isArray(ab) ? ab[1] : ab.max) ?? t[k]?.max ?? [0, 0, 0];
      const cs = (v.colliders ?? v.boxes ?? []) as Record<string, unknown>[];
      t[k] = { min, max, boxes: cs.map((c) => box((c.c ?? c.center ?? c.centre) as V3, (c.h ?? c.half ?? c.half_extents ?? c.halfExtents) as V3, Number(c.yaw ?? 0) * (v.yawUnit === 'deg' || (j.yaw_unit as unknown) === 'deg' ? Math.PI / 180 : 1))) };
    }
  }
  return t;
}
