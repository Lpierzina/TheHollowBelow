import { SEAMS } from './seams.ts';
import { COURT, FORGE, onRound, SANCTUM, WATCH, WATCHERS } from './built.ts';
import { LEDGES } from './ledges.ts';
import { DRESSING } from './dressing.ts';
import type { RegionId, V3 } from './layout.ts';
import { CLIMBS, LADDER, LADDERS } from './entities.ts';
import { rng } from './noise.ts';

/** Static set dressing. y is a guess that the bake snaps to the ground below unless `fix` is set. */
export interface Placement {
  prop: string; p: V3; yaw: number; s: number; region: RegionId;
  fix?: boolean;
  /** Pitch / roll in degrees for toppled things. */
  tx?: number; tz?: number;
  /** Non-uniform scale multiplier. */
  sv?: V3;
  /** Visible only while flag is set / unset. */
  on?: string; off?: string;
  solid?: boolean;
  /** Sink into the ground. */
  sink?: number;
  id?: string;
  /** Let the bake fit it: flat on the wall behind it, on the floor with its back to that wall, or up under the roof. */
  seat?: 'wall' | 'by' | 'roof';
}

/** Lights carried by props: offset, linear colour, intensity (candela-like), range. */
export interface PropLight { o: V3; c: V3; i: number; r: number; flicker?: number }
const AMBER: V3 = [1, 0.56, 0.22], TEAL: V3 = [0.16, 0.92, 0.9], GREEN: V3 = [0.28, 1, 0.62], BLUE: V3 = [0.32, 0.66, 1];
export const PROP_LIGHTS: Record<string, PropLight> = {
  hanging_lamp: { o: [0, -1.35, 0], c: AMBER, i: 15, r: 13, flicker: 0.12 },
  wall_lamp: { o: [0, 0, 0.45], c: AMBER, i: 9, r: 10, flicker: 0.12 },
  lamp_post: { o: [0, 3, 0], c: AMBER, i: 9, r: 10, flicker: 0.08 },
  campfire: { o: [0, 0.6, 0], c: [1, 0.45, 0.14], i: 14, r: 12, flicker: 0.3 },
  fire_basket: { o: [0, 1.5, 0], c: [1, 0.47, 0.16], i: 26, r: 14, flicker: 0.3 },
  brazier_ancient: { o: [0, 1.6, 0], c: GREEN, i: 13, r: 13, flicker: 0.2 },
  crystal_a: { o: [0, 1.4, 0], c: TEAL, i: 9, r: 11 }, crystal_b: { o: [0, 1.6, 0], c: TEAL, i: 12, r: 12 }, crystal_c: { o: [0, 1.2, 0], c: BLUE, i: 8, r: 10 },
  crystal_small_a: { o: [0, 0.6, 0], c: TEAL, i: 2.6, r: 5 }, crystal_small_b: { o: [0, 0.6, 0], c: BLUE, i: 2.6, r: 5 },
  crystal_giant: { o: [0, 3.4, 0], c: TEAL, i: 46, r: 24 },
  shroom_giant: { o: [0, 3.9, 0], c: [0.2, 0.96, 0.8], i: 30, r: 17 },
  shroom_a: { o: [0, 0.7, 0], c: GREEN, i: 2.2, r: 5 }, shroom_b: { o: [0, 1, 0], c: TEAL, i: 3.6, r: 6 }, shroom_c: { o: [0, 1.3, 0], c: TEAL, i: 4, r: 7 },
  shroom_shelf: { o: [0, 0.2, 0.5], c: GREEN, i: 2, r: 4.5 },
  tulip_glow: { o: [0, 1.5, 0], c: BLUE, i: 4.4, r: 7 },
  glow_moss: { o: [0, 0.3, 0], c: GREEN, i: 1.2, r: 3.6 },
  candles: { o: [0, 0.35, 0], c: AMBER, i: 1.9, r: 4.5, flicker: 0.25 }, wall_shelf: { o: [0.2, 0.25, 0.35], c: AMBER, i: 1.5, r: 4.2, flicker: 0.25 },
  lamp_crate: { o: [0.1, 0.95, 0], c: AMBER, i: 6.5, r: 8.5, flicker: 0.12 }, table_meal: { o: [-0.16, 1.05, 0], c: AMBER, i: 1.9, r: 4.6, flicker: 0.25 }, desk_ledger: { o: [-0.52, 1.15, 0.2], c: AMBER, i: 2.2, r: 5, flicker: 0.25 },
  lantern_ancient: { o: [0, -1.25, 0], c: TEAL, i: 9, r: 10 }, shrine_niche: { o: [0, 0.35, 0.6], c: [0.9, 0.72, 0.4], i: 3, r: 5.5, flicker: 0.2 }, offerings: { o: [0, 0.3, -0.1], c: AMBER, i: 1.8, r: 4.4, flicker: 0.25 },
  vein_crystal: { o: [0, 0, 0.6], c: TEAL, i: 4, r: 7 }, vein_crystal_b: { o: [0, 0, 0.6], c: TEAL, i: 4, r: 7 }, glow_strings: { o: [0, -1.5, 0], c: TEAL, i: 2.6, r: 6 },
  machine_core: { o: [0, 2.6, 0], c: TEAL, i: 20, r: 15 },
  first_seal: { o: [0, 6, 1.5], c: [0.2, 1, 0.72], i: 34, r: 24 },
  pillar: { o: [0, 3.2, 1.1], c: [0.18, 0.9, 0.66], i: 1.6, r: 5 },
  warden_gate: { o: [0, 7.6, 1.8], c: [0.2, 1, 0.68], i: 20, r: 18 },
  smithy: { o: [0, 1.4, 0], c: [1, 0.42, 0.12], i: 18, r: 11, flicker: 0.25 },
  lodge: { o: [0, 2.6, 6.4], c: AMBER, i: 16, r: 13 },
};
/** Extra lights that belong to no prop (shafts of daylight, distant city). */
export const LOOSE_LIGHTS: { p: V3; c: V3; i: number; r: number }[] = [
  { p: [0, 2.6, 18.5], c: [1, 0.74, 0.46], i: 3.5, r: 13 },
  { p: [-52, -6, -130], c: [0.42, 0.72, 1], i: 380, r: 60 },
  { p: [-56, -24, -146], c: [0.3, 0.7, 0.9], i: 60, r: 30 },
  { p: [-112, -30, -128], c: [0.16, 0.86, 0.8], i: 520, r: 62 }, { p: [-134, -36, -136], c: [0.2, 0.9, 0.72], i: 420, r: 56 },
  { p: [-92, -44, -140], c: [0.14, 0.7, 0.75], i: 260, r: 48 },
  // the falls stand in their own pale light, and the cliffs above the road are not left black
  { p: [-66.6, -10.5, -153.5], c: [0.55, 0.86, 1], i: 90, r: 26 }, { p: [-68.6, -24.6, -153.6], c: [0.4, 0.82, 0.95], i: 26, r: 16 }, { p: [-68.6, -46, -155], c: [0.2, 0.7, 0.8], i: 60, r: 22 },
  { p: [-34.6, -16, -141.4], c: [0.5, 0.85, 1], i: 44, r: 20 }, { p: [-33.4, -33, -141.4], c: [0.3, 0.8, 0.9], i: 24, r: 14 }, { p: [-75, -14, -111], c: [0.5, 0.85, 1], i: 46, r: 20 }, { p: [-75, -31, -111], c: [0.3, 0.8, 0.9], i: 24, r: 15 }, { p: [-73.6, -9, -141], c: [0.5, 0.85, 1], i: 40, r: 20 },
  { p: [-41, -13, -150], c: [0.36, 0.62, 0.95], i: 60, r: 26 }, { p: [-38, -12, -107], c: [0.36, 0.62, 0.95], i: 50, r: 24 }, { p: [-66, -10, -108], c: [0.34, 0.62, 0.95], i: 50, r: 24 },
  { p: [-52, -18, -196], c: [0.24, 0.78, 0.74], i: 70, r: 30 },
  { p: [-9, -15, -104], c: [0.36, 0.7, 0.85], i: 46, r: 22 },
  { p: [46, -8, -98], c: [0.18, 0.74, 0.78], i: 60, r: 28 },
  { p: [-4, -24, -158], c: [0.2, 0.72, 0.66], i: 26, r: 18 },
  { p: [-75.0, -26.5, -79.5], c: [1, 0.62, 0.26], i: 17, r: 7 },
  { p: [-38, -20, -67], c: [0.4, 0.62, 0.72], i: 16, r: 15 },
  // fire bowls and hanging lamps of the Waterworks throw their warm light up the walls, and a cold light stands behind the arches of the far side
  { p: [5, -20.8, -100.2], c: [1, 0.62, 0.30], i: 30, r: 13 }, { p: [-15.6, -23.6, -103.4], c: [1, 0.62, 0.30], i: 26, r: 12 }, { p: [-4.4, -19.2, -95.4], c: [1, 0.66, 0.36], i: 26, r: 13 }, { p: [7.6, -18.8, -113.6], c: [1, 0.66, 0.36], i: 24, r: 12 }, { p: [-15.4, -18.6, -95], c: [1, 0.66, 0.36], i: 22, r: 12 },
  { p: [-4, -17.6, -113.4], c: [0.34, 0.74, 1], i: 26, r: 13 }, { p: [-4, -14.4, -104], c: [0.40, 0.66, 0.90], i: 30, r: 16 },
  // far down between the columns of the chasm; under the pairs in the hall of the Warden; before the slits of the chamber of the seal; and the bronze in the workshop
  ...([[-58, -56, -116], [-44, -58, -132], [-64, -58, -146], [-76, -54, -128], [-50, -56, -150]] as V3[]).map((p) => ({ p, c: [0.10, 0.90, 0.78] as V3, i: 60, r: 24 })),
  ...WATCHERS.map((q) => ({ p: [q.x - q.nx * 2.6, COURT.y + 10.4, q.z - q.nz * 2.6] as V3, c: (q.a % 90 ? [0.30, 0.90, 0.80] : [1, 0.70, 0.38]) as V3, i: 15, r: 9 })),
  ...[20, 58, 80, 110, 150, 210, 250, 280, 302, 340].map((a) => { const q = onRound(SANCTUM, a); return { p: [q.x - q.nx * 1.8, SANCTUM.y + 8.5, q.z - q.nz * 1.8] as V3, c: [0.26, 0.92, 0.94] as V3, i: 15, r: 10 }; }), { p: [SANCTUM.x, SANCTUM.y + 17.5, SANCTUM.z], c: [0.28, 0.46, 1], i: 46, r: 20 },
  ...([[-4, -22.8, -148.6], [-15.4, -22.8, -158], [7.4, -22.8, -152.4], [-4, -22.8, -167.4]] as V3[]).map((p) => ({ p, c: [1, 0.66, 0.34] as V3, i: 17, r: 11 })), { p: [-4, -20.6, -159.6], c: [1, 0.72, 0.42], i: 24, r: 13 },
  // the passage from there to the old lift
  { p: [-22.6, -24.4, -90.4], c: [1, 0.64, 0.32], i: 7, r: 8 }, { p: [-28.4, -25.2, -82.4], c: [1, 0.64, 0.32], i: 7, r: 8 }, { p: [-30.2, -25.8, -74.8], c: [1, 0.64, 0.32], i: 6, r: 8 },
  // crystal in the rock of the second level
  ...SEAMS.map((s) => ({ p: s.from, c: s.c, i: s.i, r: s.r * 2.6 })),
];

export const PLACEMENTS: Placement[] = [];
let region: RegionId = 'stonehaven';
function put(prop: string, x: number, y: number, z: number, yaw = 0, o: Partial<Placement> = {}): Placement {
  const q: Placement = { prop, p: [x, y, z], yaw, s: 1, region, ...o };
  PLACEMENTS.push(q);
  return q;
}
const hang = (prop: string, x: number, y: number, z: number, yaw = 0, o: Partial<Placement> = {}) => put(prop, x, y, z, yaw, { fix: true, ...o });
/** Compass for wall pieces: the way one looks when facing that wall. */
const N = 180, S = 0, E = 90, W = 270;
/** Hangs a piece on the wall seen from (x, y, z) in the direction `dir`; the bake finds the rock and its slope. */
let grown = 0;
const wall = (prop: string, x: number, y: number, z: number, dir: number, o: Partial<Placement> = {}) => put((prop === 'wall_growth' || prop === 'vein_crystal') && grown++ % 2 ? `${prop}_b` : prop, x, y, z, dir + 180, { seat: 'wall', ...o });
/** Stands a piece on the floor with its back pushed against that wall. */
const by = (prop: string, x: number, y: number, z: number, dir: number, o: Partial<Placement> = {}) => put(prop, x, y, z, dir + 180, { seat: 'by', ...o });
/** The timber frame round the mouth of an animal passage, set on the passage's own floor and roomy enough for the largest animal. */
/** Climbing timbers for a high wall: a second set lashed on top of the first. */
const timbers = (x: number, y: number, z: number, yaw: number, sx: number, sy: number) => { for (let i = 0; i < 2; i++) hang('climb_timbers', x, y + 4 * sy * i, z, yaw, { sv: [sx, sy, 1] }); };
const mouth = (x: number, y: number, z: number, yaw: number) => put('crawl_frame', x, y - 0.03, z, yaw, { fix: true, sv: [1.08, 1.28, 1] });
/** Hangs a piece from the roof above (x, y, z). */
const roof = (prop: string, x: number, y: number, z: number, yaw = 0, o: Partial<Placement> = {}) => put(prop, x, y, z, yaw, { solid: false, seat: 'roof', ...o });

/** Props spaced along a floor polyline. */
function along(pts: V3[], step: number, fn: (p: V3, yawDeg: number, i: number) => void, offset = 0): void {
  let carry = offset, n = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[2] - a[2]), yaw = (Math.atan2(b[0] - a[0], b[2] - a[2]) * 180) / Math.PI;
    for (; carry < L; carry += step) { const t = carry / L; fn([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], yaw, n++); }
    carry -= L;
  }
}
/** How deep the track lies in the floor; its rails stand 0.183 above their own base. */
const BED = 0.09;
function rails(pts: V3[], end = false): void {
  // bedded in the floor, so that feet meet sleepers and rails at ground level; the bake lays each length from joint to joint
  along(pts, 2, (p, yaw) => put('rail_straight', p[0], p[1], p[2], yaw, { solid: false, sink: BED }));
  if (end) { const b = pts[pts.length - 1], a = pts[pts.length - 2]; put('rail_end', b[0], b[1], b[2], (Math.atan2(b[0] - a[0], b[2] - a[2]) * 180) / Math.PI); }
}
function frames(pts: V3[], step: number, lampEvery = 0, lampY = 3.05, off = 1): void {
  along(pts, step, (p, yaw, i) => {
    put(i % 3 === 1 ? 'timber_frame_b' : 'timber_frame_a', p[0], p[1], p[2], yaw);
    if (lampEvery && i % lampEvery === 0) hang('hanging_lamp', p[0] + 0.5, p[1] + lampY, p[2], yaw, { s: 0.8 });
  }, off);
}

// ---- Stonehaven ---------------------------------------------------------------------------------------------
region = 'stonehaven';
put('mine_portal', 0, 0, 27.2, 0);
put('lodge', -26, 0, 81, 62); put('elder_house', -25, 0, 53, 82); put('smithy', 21, 0, 47.6, -72); put('shop', 19, 0, 67.4, -100);
put('quarters', 25, 0, 84, -118); put('rest_shelter', -14.6, 0, 88.6, 170);
put('house_a', -29, 0, 67, 96); put('house_b', 28, 0, 58, -84); put('house_c', 9, 0, 93, 184); put('house_a', -3, 0, 95.5, 172, { s: 0.95 }); put('house_b', -28, 0, 39.5, 118, { s: 0.92 }); put('house_c', 29, 0, 72, -95, { s: 0.94 });
put('well', 5.6, 0, 61.5, 15); put('banner', -4.2, 0, 30.6, 0); put('banner', 4.2, 0, 30.6, 0);
for (const [x, z, a] of [[-3.4, 44, 90], [3.6, 52, -90], [-5.2, 65, 90], [4.2, 73, -90], [12.6, 60.4, 200], [-15, 56, 20], [13.4, 78, 200], [-10.4, 80, 30]]) put('lamp_post', x, 0, z, a);
put('hand_cart', 8.4, 0, 46.8, 32); put('hay_pile', -17.6, 0, 90.6, 0); put('hay_pile', 20.6, 0, 91, 40, { s: 0.8 }); put('firewood', -31, 0, 60.4, 85); put('firewood', 24.4, 0, 52.6, -80); put('firewood', -15.2, 0, 74.6, 60);
put('bench', 2.2, 0, 63.6, 190); put('bench', -13.2, 0, 72, 60); put('trough', -9.6, 0, 88.6, 80); put('cookpot', 9.4, 0, 82, 0);
for (const [p, x, z, a] of [['barrel', 14.6, 70.6, 0], ['barrel', 15.6, 71.4, 40], ['crate_a', 14.4, 63.6, 20], ['crate_b', 15.2, 62.4, 65], ['sack_pile', 16.4, 72.6, 90], ['crate_a', -14.6, 80.4, 10], ['barrel', 16.2, 44.6, 0], ['ore_pile', 18.8, 43.6, 0], ['crate_b', -4.6, 33.4, 12], ['minecart', 4.4, 36, 15], ['wheelbarrow', -5.4, 37, 130], ['tool_rack', -4.2, 40.6, 90], ['plank_pile', 5.6, 41, 80], ['hand_cart', -20, 62.4, 200]] as [string, number, number, number][]) put(p, x, 0, z, a);
along([[-37, 0, 34], [-37.6, 0, 46], [-37, 0, 64], [-37, 0, 79], [-36.6, 0, 84], [-30.6, 0, 93.4]], 2.02, (p, yaw) => put('fence_wood', p[0], 0, p[2], yaw + 90));
along([[34.6, 0, 33], [35.4, 0, 48], [35.8, 0, 64], [35, 0, 80], [31, 0, 92], [20, 0, 98.4], [4, 0, 100.4], [-14, 0, 99.6], [-28, 0, 95.4]], 2.02, (p, yaw, i) => put(i % 9 < 6 ? 'stone_wall' : 'fence_wood', p[0], 0, p[2], yaw + 90));
{
  const r = rng(11);
  for (let i = 0; i < 74; i++) {
    const a = r() * Math.PI * 2, d = 42 + r() * 26, x = Math.sin(a) * d * 1.02, z = 64 + Math.cos(a) * d * 0.86;
    if (z < 22 || z > 120 || (Math.abs(x) < 12 && z < 46) || x > 66) continue;
    const yaw = r() * 360, s = 0.8 + r() * 0.5; if ([[-28, 39.5, 5], [31.4, 90.9, 1.4], [-59.4, 82.2, 1]].some(([a, b, d]) => Math.hypot(x - a, z - b) < d)) continue; // not through a house, nor through the wall, nor inside the mountain
    put(['pine_a', 'pine_b', 'pine_small'][i % 3], x, 0, z, yaw, { s, sink: 0.25 });
  }
  for (const [x, z] of [[-12, 34], [12, 33], [-20, 31], [22, 34], [-32, 47], [31, 41], [-33, 74], [14, 97], [-18, 97]]) put(r() > 0.5 ? 'pine_a' : 'pine_b', x, 0, z, r() * 360, { s: 0.75 + r() * 0.3, sink: 0.2 });
  for (const [x, y, z, s, k] of LEDGES) put(['pine_a', 'pine_b', 'pine_small', 'bush', 'fern'][k], x, y, z, (x * 137 + z * 61) % 360, { s, sink: k < 3 ? 0.18 : 0.06, solid: false });
  for (let i = 0; i < 30; i++) { const x = -34 + r() * 68, z = 30 + r() * 68; if (Math.abs(x) < 4 || Math.hypot(x, z - 58) < 9) continue; put(r() > 0.4 ? 'bush' : 'fern', x, 0, z, r() * 360, { s: 0.7 + r() * 0.7, solid: false }); }
  for (const [x, z, s] of [[-9, 26.4, 1.5], [9.6, 26, 1.7], [-14, 28.4, 1.1], [16, 28.6, 1.3], [-26, 30, 1.6], [28, 30.6, 1.5], [33, 50, 1.1]]) put(['boulder_a', 'boulder_b', 'boulder_c', 'boulder_d'][Math.floor(r() * 4)], x, 0, z, r() * 360, { s, sink: 0.3 });
}
rails([[0, 0, 34], [0, -0.1, 22], [0, -1.05, 14.4]]);

// washing day, a stall, wood to split, a wheel to grind on
put('market_stall', 11.8, 0, 69.2, -133); put('bottle_crate', 9.6, 0, 70.8, 30); put('clothes_line', 18.4, 0, 76.6, 8); put('clothes_line', -22.4, 0, 70, 97); put('chopping_block', -17.4, 0, 72.4, 20); put('chopping_block', 22.4, 0, 54.4, 140); put('grindstone', 16.9, 0, 47, 50); put('water_butt', 23.6, 0, 44, 0); put('tarp_pile', 6.4, 0, 32.6, 80);

// ---- Entrance -----------------------------------------------------------------------------------------------
region = 'entrance';
frames([[0, -0.3, 21], [0, -1.6, 7.4]], 4.4, 1, 3.05, 1.2);
// fallen beams across the tunnel: the first jump
put('timber_beam', 0, -1.18, 12, 0, { s: 1.32, fix: true, sv: [1, 1.15, 1.5], id: 'hop_beam' });
put('timber_post', -1.7, -1.2, 12.3, 20, { tx: 0, tz: 24 }); put('rubble_small', 2, -1.2, 11.4, 40);
rails([[0, -1.6, 9.4], [0, -2, 6], [0, -2, -7.6]]);
put('minecart', -2.6, -2, 3.4, 70); put('crate_a', 5.4, -2, 4, 15); put('crate_b', 6.3, -2, 3, 50); put('barrel', 5.9, -2, 1.7, 0); put('barrel_broken', -5.9, -2, 4.2, 30); put('sack_pile', -4.6, -2, 5.2, 200);
put('climb_timbers', CLIMBS[0].p[0], -2, -7.85, 0, { sv: [1, 0.81, 1] });
hang('vent_frame', 4.6, 1.95, -6.95, 0, { solid: false, sv: [1.5, 1.5, 1] });
mouth(-9.68, -2.11, -3.86, -122); mouth(9.04, -2.14, -3.46, 122);
put('timber_frame_large', 0, -2, 1.6, 0); hang('hanging_lamp', 2.6, 3.4, 1.4, 0); hang('hanging_lamp', -4.4, 2.4, -3.6, 0, { s: 0.85 });
put('sign_board', 3.1, -2, -5.4, 200); put('boulder_b', -7, -2, 5.2, 80, { s: 0.7 }); put('stalactite_a', -3, 0, 2, 0, { fix: true, off: '_never' }).p = [-3.4, 3.8, 3];
put('timber_frame_a', 0, -3, -18.4, 0); put('crate_a', 3.9, -3, -18.1, 24); put('rope_coil', 3.8, -3, -16.6, 0, { solid: false }); put('shovel', 4.3, -3, -17.2, 200, { solid: false }); hang('hanging_lamp', 0, 1.3, -15.4, 0, { s: 0.9 });
put('counterweight', 1.9, 0.3, -12.1, 0, { fix: true, s: 0.7, solid: false });

// where the shifts signed on: clerk's desk and pegs to the west, tools and goods to the east
by('desk_ledger', -6.6, -2, 0.6, W); wall('wall_pegs', -6, -0.2, 3, W); put('stool', -6.6, -2, 0.8, 0); put('scatter_papers', -5.4, -2, 1.7, 30); wall('vein_ore', 6.4, 0.7, -5.4, E, { s: 1.1 });
wall('wall_tools', 6, -0.35, -0.2, E); by('lamp_crate', -6.6, -2, 2, W); hang('hanging_lamp', 5.4, 2.2, 0.2, 0, { s: 0.95 }); by('grindstone', 6.6, -2, -0.3, E); by('tarp_pile', 5.2, -2, 5, S); roof('ceiling_ropes', -4.6, 0, -0.6, 90); hang('ceiling_tackle', 1.9, 2.9, 1.6); wall('vein_ore', -4, 0.4, -5.4, W, { s: 1.2 });
by('bunk', -3.5, -3, -13, S); by('water_butt', 3.6, -3, -15.4, E); wall('wall_shelf', 3.4, -1.5, -16.8, E); hang('candles', 3.9, -2.13, -18.1, 0); put('miner_helmet', -2.2, -3, -12.6, 60, { solid: false });

for (const l of LADDERS) { region = l.region; put('ladder', l.p[0], l.p[1], l.p[2], Math.atan2(l.n[0], l.n[1]) * 180 / Math.PI, { sv: [1, (l.top + 0.02 - l.p[1]) / LADDER.h, 1], fix: true }); }

// ---- Upper Works --------------------------------------------------------------------------------------------
region = 'upper_works';
frames([[0, -3.3, -19.6], [0, -5.8, -27.4]], 3.8, 2, 3.05, 0.4);
rails([[0, -3, -9.4], [0, -3, -18], [0, -6, -28], [2, -6, -34], [7, -6, -39.5], [13, -6, -42.3], [25, -6.4, -44], [32, -6.9, -44]]);
rails([[-15.6, -6, -36.5], [-6, -6, -36.5], [1.6, -6, -33.4]], false);
for (const [x, z, a] of [[-8, -31, 0], [8, -31, 0], [-8, -41, 0], [9.6, -45, 0]]) put('timber_frame_large', x, -6, z, a);
for (const [x, y, z] of [[-6, 1.6, -31], [6.4, 1.6, -34.6], [-9, 1.8, -40.4], [11.6, 1.2, -43], [-1, 2.6, -47], [-14, 1.2, -36]]) hang('hanging_lamp', x, y, z, 0, { s: 1.1 });
put('minecart_full', 4.07, -6, -36.28, 138, { sink: BED - 0.183 }); put('minecart', -9.6, -6, -36.5, 90, { sink: BED - 0.183 }); put('minecart', 12.6, -5.5, -37, 10, { tz: 82 });
for (const [p, x, z, a] of [['ore_pile', 14.4, -36, 0], ['ore_pile', -15.6, -40, 80], ['plank_pile', -14, -29.6, 100], ['crate_a', -4.4, -27.6, 10], ['crate_b', -5.6, -28.4, 60], ['barrel', 5.5, -27.6, 0], ['barrel', 6.2, -27.9, 0], ['tool_rack', 15.8, -30.2, -70], ['workbench', 12.4, -27.6, 180], ['wheelbarrow', 2.6, -43.6, 130], ['rubble_small', -17, -46, 0], ['boulder_a', 16.6, -47, 30], ['boulder_c', -16.8, -28.2, 0], ['winch', 10.4, -28.4, 200], ['barrel_broken', -2, -45, 0], ['stool', 11, -28.8, 30]] as [string, number, number, number][]) put(p, x, -6, z, a);
put('crate_a', -14.2, -2.9, -49.6, 30); put('barrel', -8.6, -2.9, -49.4, 0); put('rope_coil', -12, -2.9, -47.2, 0, { solid: false });
// storage (west) and tool room (east)
put('timber_frame_a', -20.4, -6, -33.8, 90); put('timber_frame_a', 20.4, -6, -31.9, 78);
for (const [p, x, z, a] of [['shelf', -30.6, -33, 90], ['shelf', -26.4, -28.9, 180], ['crate_a', -23, -29.6, 0], ['crate_b', -29.4, -36.6, 40], ['barrel', -24, -37, 0], ['barrel', -25, -37.3, 0], ['workbench', -27.8, -35.4, 0], ['stool', -26.6, -33.6, 0], ['shelf', 25.6, -26.4, 180], ['tool_rack', 29.6, -29.4, -90], ['workbench', 24.2, -33.4, 0], ['crate_broken', 28.6, -33, 0], ['bucket', 22.8, -28, 0]] as [string, number, number, number][]) put(p, x, -6, z, a);
hang('hanging_lamp', -26, -2.1, -33, 0, { s: 0.8 }); hang('hanging_lamp', 25.4, -2.3, -30, 0, { s: 0.8 });
frames([[-18.4, -6, -43.9], [-32, -6, -50.8]], 4.6, 2, 3.05, 1.5);

// hoists on the great frames, a crew's table, washing and sorting along the walls
for (const [x, z, a] of [[8, -31, 0], [-8, -41, 0], [9.6, -45, 0]]) hang('ceiling_tackle', x + 0.9, -0.95, z, a, { s: 1.15 });
put('table_meal', -9.4, -6, -28.8, 6); put('stool', -9.9, -6, -27.7, 0); put('stool', -8.8, -6, -29.9, 60); hang('hanging_lamp', -9.4, -1.6, -28.8, 0, { s: 0.95 }); put('bottle_crate', -7.6, -6, -28, 30);
by('wall_lagging', -11.4, -6, -28.4, S); by('wall_lagging', 8.1, -6, -28, S); by('wall_lagging', 13.8, -6, -48, N); wall('wall_tools', 10.9, -4.35, -27.6, S);
put('ore_washer', -14.2, -6, -42.4, 70); wall('vein_ore', -15.6, -3.9, -40, W, { s: 1.5 }); wall('vein_ore', 16, -4.2, -48.2, E, { s: 1.1 });
by('tarp_pile', 16.6, -6, -38.6, E); wall('wall_pegs', 16.6, -4.2, -35.2, E); put('grindstone', 15.2, -6, -28.2, -40); put('lamp_crate', 14, -6, -46.6, 200); put('water_butt', 6.9, -6, -28.7, 0);
put('lamp_crate', -10.4, -2.9, -49.6, 160); wall('vein_ore', -13, -0.9, -49, N, { s: 1.3 });
// storage
wall('wall_pegs', -27, -4.2, -36.6, N); by('tarp_pile', -22.4, -6, -36.4, N); by('bottle_crate', -30, -6, -30.6, W); by('sack_pile', -29.2, -6, -30, S); wall('wall_shelf', -23, -4.4, -30, S); roof('ceiling_ropes', -26, -5, -35.4, 0); roof('ceiling_tackle', -23.6, -5, -31.6, 30); put('scatter_papers', -28.8, -6, -33.8, 60); by('lamp_crate', -22, -6, -29.9, E); put('candles', -25.6, -6, -36.3, 0);
// tool room
wall('wall_tools', 24.2, -4.35, -32.4, N); wall('wall_tools', 22.4, -4.35, -27.6, S); wall('wall_pegs', 27.4, -4.2, -32.4, N); by('grindstone', 28.6, -6, -27.4, S); by('water_butt', 22, -6, -27.4, S); by('bottle_crate', 27.3, -6, -27.4, S); by('lamp_crate', 22, -6, -28.7, W); roof('ceiling_tackle', 27.4, -5, -31.6, 60); roof('ceiling_ropes', 23.8, -5, -29.8, 80); put('scatter_papers', 26.6, -6, -28.2, 0);

// ---- Collapsed Tunnel ---------------------------------------------------------------------------------------
region = 'collapsed';
frames([[19.4, -6.15, -43.2], [26, -6.5, -44]], 3.4, 2, 3.05, 0.4);
// what came down: heaped against the blocked way from both sides, between the climb, the mouth of the burrow and the vent
put('rubble_large', 36.9, -7.05, -43.25, -90, { sv: [0.42, 0.78, 0.55], fix: true }); put('rubble_large', 39.2, -8.1, -43.7, 90, { sv: [0.42, 0.62, 0.52], fix: true });
put('timber_frame_broken', 32.5, -6.9, -44, 88); put('timber_beam', 32.6, -6.7, -42.4, 40, { tz: 16 });
put('climb_timbers', 35.85, -6.95, -45.9, -90, { sv: [0.9, 1.12, 1], fix: true });
hang('vent_frame', 35.6, -1.85, -43.2, -90, { solid: false, sv: [1.4, 1.4, 1] });
mouth(29.22, -6.98, -48.17, 167); mouth(36.11, -7.4, -40.93, 56);
put('minecart_full', 30.4, -6.8, -44, 90, { sink: BED - 0.183 }); hang('hanging_lamp', 29, -1.4, -43.4, 0, { s: 0.9 }); hang('hanging_lamp', 45.6, -3.2, -45, 0, { s: 0.9 });
put('boulder_a', 42, -8, -47, 40, { s: 0.7 }); put('crate_broken', 48, -8.2, -46.6, 20); put('miner_helmet', 33.6, -6.9, -43.2, 30, { solid: false });
frames([[29.2, -7, -36.2], [36, -7.6, -33.6], [43.5, -8.2, -36.5]], 4.8, 2, 2.9, 3.2);
put('timber_frame_a', 50.4, -9.2, -45.7, 74);

by('wall_lagging', 32.6, -6.9, -45.6, N); by('wall_lagging', 32.4, -6.9, -42.6, S); put('rubble_small', 31.4, -6.9, -46.2, 80); put('pickaxe', 30.6, -6.86, -42, 40, { tx: 84 }); wall('vein_ore', 27, -5.1, -46, N, { s: 1.2 });
by('wall_lagging', 45.8, -8, -46.4, N); put('lamp_crate', 42.9, -8, -41.7, 200); wall('vein_ore', 42, -5.2, -46.2, N, { s: 1.1 }); put('backpack', 41.4, -8, -43.3, 70); put('scatter_papers', 42.8, -8, -44.8, 0); roof('ceiling_ropes', 43.4, -7, -44, 70);

// ---- Lost Camp ----------------------------------------------------------------------------------------------
region = 'camp';
put('campfire', 59.4, -10, -49.6); put('cookpot', 60.6, -10, -50.4, 0); put('tent_a', 64.6, -10, -51.6, -60); put('tent_torn', 55.8, -10, -49.8, 70); put('tent_torn', 65.8, -10, -44.2, -120);
for (const [p, x, z, a] of [['bedroll', 61.8, -47.4, 40], ['bedroll_bloody_none', 58, -51.4, 110], ['bedroll', 57.2, -46.2, 170], ['camp_table', 58.8, -46.6, 15], ['stool', 60.2, -46.4, 0], ['stool', 57.6, -45.4, 0], ['map_crate', 62.6, -42.4, 30], ['crate_a', 66.8, -42.6, 0], ['crate_broken', 53.4, -46, 50], ['barrel_broken', 67.5, -46.5, 0], ['backpack', 61, -52.6, 70], ['backpack', 56, -43, 210], ['lantern_broken', 60.6, -44.4, 0], ['miner_helmet', 63.6, -49, 10], ['bandage_box', 57.4, -47.2, 0], ['pickaxe', 64.2, -47, 100], ['tool_rack', 69.4, -43.8, -100], ['claw_marks', 52.2, -54.2, 60], ['boulder_b', 70, -53.6, 0], ['plank_pile', 68.2, -52.4, 30]] as [string, number, number, number][]) put(p, x, -10, z, a, { solid: ['bedroll', 'lantern', 'miner_h', 'pickaxe'].some((k) => p.startsWith(k)) ? false : undefined });
put('climb_timbers', 62.6, -10.05, -56.95, 0, { sv: [1, 1.12, 1], fix: true }); hang('vent_frame', 69.5, -4.85, -56.6, 0, { solid: false, sv: [1.4, 1.4, 1] });
mouth(57.22, -10.03, -56.57, 178); mouth(73.28, -10.15, -51.69, 127);
hang('hanging_lamp', 65.6, -4.2, -47.4, 0, { s: 0.9 });
put('barrel', 67.6, -10, -60.6, 0); put('barrel', 67.4, -10, -61.8, 0); put('crate_b', 72.6, -10, -64.2, 20); put('bedroll', 71, -10, -64.6, 95, { solid: false }); put('lantern_broken', 69, -10, -64.6, 0, { solid: false }); hang('wall_lamp', 73.4, -7.6, -62, -90);
frames([[57.9, -9.55, -33], [45, -8.2, -22.5], [28, -7, -19], [14.5, -6, -22.5]], 6.2, 2, 2.95, 1);

// the camp as they left it
put('table_meal', 67.2, -10, -49.4, 82); put('stool', 66.1, -10, -49.6, 0); put('stool', 68.3, -10, -48.3, 40); hang('hanging_lamp', 67.2, -5.4, -49.4, 0, { s: 0.95 }); hang('hanging_lamp', 55.4, -5.2, -46.8, 0, { s: 0.95 }); hang('hanging_lamp', 60.2, -4.8, -53.6, 0, { s: 0.95 });
put('lamp_crate', 62.7, -10, -53.6, 160); put('lamp_crate', 53.4, -10, -48.4, 60); put('scatter_papers', 58, -10, -45.6, 30); put('bottle_crate', 67.6, -10, -45.3, 50); hang('candles', 58.4, -9.26, -46.7, 0, { s: 0.8 });
by('wall_lagging', 66.4, -10, -42, S); by('water_butt', 70, -10, -42, S); wall('wall_pegs', 55.2, -8.2, -42, S); by('wall_lagging', 70, -10, -46, E); by('tarp_pile', 69.6, -10, -54.6, N); wall('vein_crystal', 59.4, -7.6, -54.6, N, { s: 1.2 }); wall('vein_ore', 53.6, -7.8, -54.6, N, { s: 1.3 }); wall('wall_tools', 64.9, -8.35, -55, N, { s: 0.9 });
wall('wall_pegs', 71.4, -8.2, -60.6, S); by('bottle_crate', 71.9, -10, -60.6, S); wall('wall_shelf', 72.6, -8.5, -64, E); put('candles', 69.2, -10, -65.4, 0); put('scatter_papers', 68.2, -10, -62.8, 100); by('wall_lagging', 70, -10, -64, N); roof('ceiling_ropes', 70, -9, -62.4, 0);

// lamps on the walls, so that the rock shows
for (const [g, x, y, z, a] of [['entrance', -5.5, 0.5, -3.4, W], ['entrance', 5.6, 0.4, 2.8, E], ['entrance', 2.6, 0.5, -4.6, N], ['upper_works', -14.6, -3.5, -39, W], ['upper_works', 15, -3.5, -37.2, E], ['upper_works', 4, -3.3, -46, N], ['upper_works', -3.4, -3.4, -28.6, S], ['collapsed', 33.3, -4.3, -45.8, N], ['collapsed', 45, -5.4, -46, N], ['camp', 57.4, -7.4, -53.4, N], ['camp', 69.6, -7.4, -49.6, E], ['camp', 64, -7.1, -42.4, S]] as [RegionId, number, number, number, number][]) { region = g; wall('wall_lamp', x, y, z, a); }
// loose rock along the walls of the first level, dripstone and roots under its roof
for (const [p, x, y, z, a, s, g, solid] of DRESSING) PLACEMENTS.push({ prop: p, p: [x, y, z], yaw: a, s, region: g, fix: true, solid: !!solid, id: 'dressing' });

// ---- Crystal Grotto -----------------------------------------------------------------------------------------
region = 'grotto';
{
  const r = rng(5);
  put('shroom_giant', 41, -19, -92.4, 20, { s: 1.1 }); put('shroom_giant', 54, -19, -98.4, 160, { s: 1.35 }); put('shroom_giant', 34.6, -19, -98.8, 70, { s: 0.8 }); put('shroom_giant', 62.6, -19, -99.4, 0, { s: 0.9 });
  put('crystal_giant', 61.8, -14.6, -85.6, 200, { s: 0.7 }); put('crystal_giant', 31.6, -19, -107.4, 40, { s: 0.8 });
  // two flat stones make a step up the knee-high shelf in the east of the grotto
  put('slab_a', 51.6, -19.6, -105.75, 27, { sv: [1.15, 0.8, 0.9] }); put('slab_a', 54.2, -19.55, -107.2, 31, { sv: [1, 0.62, 0.9] });
  for (const [p, x, y, z, s] of [['crystal_a', 50.6, -19, -84.4, 1], ['crystal_b', 28.6, -19, -94.4, 1.1], ['crystal_c', 45.4, -19, -107.6, 1.2], ['crystal_a', 65, -19, -107, 1.1], ['crystal_b', 56.8, -14.6, -85.6, 0.8], ['crystal_c', 38.4, -19, -85.4, 0.9], ['crystal_a', 52.6, -19, -109, 0.8]] as [string, number, number, number, number][]) put(p, x, y, z, r() * 360, { s });
  for (let i = 0; i < 40; i++) { const x = 28 + r() * 38, z = -109 + r() * 26; put(['shroom_a', 'shroom_b', 'shroom_c', 'tulip_glow', 'glow_moss', 'crystal_small_a', 'crystal_small_b', 'fern_cave'][i % 8], x, -19, z, r() * 360, { s: 0.7 + r() * 0.7, solid: false }); }
  for (const [x, z, s] of [[44, -89, 1.1], [49.4, -101.6, 0.8], [36, -102, 0.9], [59, -95, 1.2], [30.6, -88.6, 1], [40, -108, 1.2]]) put(['boulder_a', 'boulder_b', 'boulder_c', 'boulder_d'][Math.floor(r() * 4)], x, -19, z, r() * 360, { s, sink: 0.25 });
  for (const [x, z, s] of [[33, -86, 1.2], [48, -95.6, 0.9], [57, -106, 1], [27.6, -104.6, 1.1]]) put(['stalagmite_a', 'stalagmite_b', 'stalagmite_c'][Math.floor(r() * 3)], x, -19, z, r() * 360, { s });
  for (let i = 0; i < 16; i++) hang(['stalactite_a', 'stalactite_b', 'stalactite_c'][i % 3], 30 + r() * 32, -4.6, -107 + r() * 22, r() * 360, { s: 1 + r() * 0.9, id: 'ceil' });
  put('column_rock', 44.6, -19, -103.6, 0, { s: 1.6 }); hang('root_curtain', 30.6, -15.6, -88.9, 65, { solid: false, id: 'ceil' }); hang('root_curtain', 47.6, -14.6, -84, 10, { solid: false, id: 'ceil', s: 1.2 });
  put('root_a', 41.8, -18.6, -83, 30); timbers(30.6, -18.89, -82.65, 180, 1, 0.936); mouth(35.47, -18.74, -80.97, -45); mouth(18.54, -20.47, -100.79, -17);
  for (const [x, y, z] of [[43.2, -13.4, -63], [43, -16.4, -72], [44.4, -18.4, -80], [21, -20.4, -102], [13, -22, -103.4]]) { put('shroom_b', x + 1.5, y, z, r() * 360, { solid: false }); put('crystal_small_a', x - 1.5, y, z, r() * 360, { solid: false }); }
}
region = 'den';
put('shroom_c', 24.6, -17, -76.6, 0, { solid: false }); put('shroom_a', 31.4, -17, -76.4, 0, { solid: false }); put('tulip_glow', 25, -17, -72.6, 60, { solid: false }); put('crystal_small_b', 32, -17, -73.6, 0, { solid: false }); put('bones_small', 28.4, -17, -72, 30, { solid: false }); put('glow_moss', 27, -17, -76, 0, { solid: false }); put('root_b', 29.3, -17, -70.9, 80); put('hay_pile', 26.4, -17, -71.5, 0, { s: 0.7 }); put('climb_timbers', 29.8, -17, -79.8, 0, { sv: [0.9, 0.985, 1] });

put('nest', 28.4, -17, -75.2, 0); wall('vein_crystal', 24, -15, -74, W, { s: 1.3 }); wall('vein_crystal', 29.6, -14.8, -73, S, { s: 1.2 }); wall('wall_growth', 31.4, -15, -75.4, E, { s: 1.3 }); wall('wall_growth', 26.6, -14.8, -77.6, N, { s: 1.3 }); roof('glow_strings', 27.4, -16, -73.6); roof('glow_strings', 30.8, -16, -76.8, 60); roof('glow_strings', 25.4, -16, -77.2, 120, { s: 0.8 });
region = 'grotto';
for (const [x, z, s] of [[36, -103.4, 2.4], [49.6, -91, 2.2], [58.4, -103, 2.4], [44.6, -97, 2.6], [30, -97.4, 2.2], [62.8, -105, 2.2], [38.4, -89, 2.4], [52.6, -106.4, 2]]) roof('glow_strings', x, -16, z, x * 40, { s });
for (const [x, y, z, d, s] of [[30, -16.2, -92, W, 1.9], [47, -16, -107, N, 2.2], [36, -16.4, -108, N, 1.9], [64, -16, -101, E, 2], [52.4, -16.2, -90, E, 1.8]]) wall('vein_crystal', x, y, z, d, { s });
for (const [x, y, z, d, s] of [[30, -16.6, -96.4, W, 2], [42, -16.4, -107, N, 2.2], [56.6, -16.4, -107, N, 2.2], [64, -16.4, -99.4, E, 1.8], [52.4, -16.6, -87, E, 1.8], [49.4, -16.4, -85, S, 2.2], [33.6, -16.6, -86, S, 1.9]]) wall('wall_growth', x, y, z, d, { s });
put('offerings', 45.6, -19, -99.6, 40);

// ---- Waterworks ---------------------------------------------------------------------------------------------
region = 'waterworks';
put('water_wheel', -9, -28.2, -104, 0, { id: 'wheel', sv: [1, 1, 1] });
for (const [x, z] of [[-14.4, -98], [-14.4, -110], [2.6, -98.6], [2.6, -110.6], [-14.4, -92.85], [2.6, -92.85], [-2.6, -115.4]]) put('pillar', x, -26, z, 0, { s: 1.35 });
hang('gear_wall', -18.9, -20.4, -98.6, 90, { id: 'gears' }); put('gear_large', -17.3, -25.9, -108.4, 0, { tx: -90 }); put('gear_small', -4.1, -26, -93.2, 0, { tx: 80 });
for (const z of [-93, -100.8, -107, -114.4]) { put('channel_edge', -7.1, -26, z, 90, { solid: false }); put('channel_edge', -10.9, -26, z, 90, { solid: false }); }
put('pump_column', 8.6, -26, -94, 0); put('valve', 0.6, -26, -116.4, 0); hang('pipe_straight', -16.8, -18, -116.8, 0); hang('pipe_straight', -12.6, -18, -116.8, 0); hang('counterweight_ancient', -5.4, -21.4, -115.8, 0, { id: 'cw' });
put('statue_pair', 9.4, -26, -108.6, -70, { s: 0.9 }); put('statue_broken', 9, -26, -97.4, -110); put('block_a', 4.6, -26, -101.6, 30); put('block_b', -17, -26, -92.2, 70); put('block_c', 6, -26, -112, 10);
timbers(-14.2, -26.01, -117.05, 0, 1, 0.85); put('climb_timbers', -19.05, -26, -106, 90, { sv: [1, 1.15, 1] });
hang('vent_frame', 1.4, -16.6, -117.1, 0, { solid: false, sv: [1.5, 1.6, 1] });
mouth(-18.01, -25.82, -117.37, -165); mouth(10.09, -25.65, -117.43, 157); mouth(-19.59, -25.69, -98.06, -70); mouth(-19.6, -25.68, -113.41, -109);
put('brazier_ancient', 5, -23, -100.2, 0); put('brazier_ancient', -15.6, -26, -103.6, 0, { s: 0.9 }); put('brazier_ancient', -1.4, -20, -122.6, 0, { s: 0.7 }); put('brazier_ancient', -20.4, -21.4, -108.4, 0, { s: 0.6 });
put('root_a', 5, -26, -103.5, 6); hang('root_curtain', 10.6, -14, -100, -90, { solid: false, id: 'ceil' }); hang('vine_hanging', -18.6, -14, -93, 90, { solid: false }); put('shroom_b', 9.6, -26, -91.8, 0, { solid: false }); put('shroom_a', -18, -26, -95.8, 0, { solid: false }); put('fern_cave', 1.6, -26, -91.6, 0, { solid: false });
put('arch', -18.6, -26, -94, 74, { s: 0.72 });

// the engineers' hall: half pillars, dials, animals over the doors, jars nobody came back for
by('pilaster', 3.6, -26, -115.6, N, { s: 1.5 }); by('pilaster', 7.2, -26, -115.6, N, { s: 1.5 }); wall('frieze', 5.4, -22, -115.6, N, { s: 0.68 }); by('pilaster', -4.4, -26, -92.6, S, { s: 1.5 }); by('pilaster', 5, -26, -92.6, S, { s: 1.5 }); wall('frieze', -1.7, -21.6, -92.6, S); by('bench_stone', -2, -26, -92.6, S);
wall('gauge_board', -5.2, -24.1, -115.6, N); wall('gauge_board', -16.6, -24.1, -108, W, { s: 0.95 }); by('tablet_shelf', 9.6, -26, -113.2, E); by('urn_group', 7, -26, -92.6, S); by('urn_group', 5.6, -26, -115.4, N); wall('wall_chains', -17, -22.6, -102.4, W, { s: 1.2 }); by('fallen_bricks', 9.6, -26, -110.6, E); wall('wall_growth', 9.6, -23.2, -92.6, E, { s: 1.6 }); wall('wall_growth', -16.6, -22.6, -111.6, W, { s: 1.6 });
wall('banner_ancient', 9.6, -17.6, -107.7, E, { s: 1.2 }); wall('banner_ancient', 9.6, -17.6, -99.9, E, { s: 1.2 }); by('urn_tall', 9.6, -23, -107.4, E); by('urn_squat', 9.6, -23, -99.6, E); put('offerings', 8.4, -23, -106.9, 90);
// what came down where the mountain looks in
put('rubble_small', 10, -26, -92.5, 30, { s: 0.55 }); put('block_c', 5.4, -26, -94, 65, { s: 0.8 }); by('fallen_bricks', -16.6, -26, -110.9, W); put('block_b', 2.3, -26, -115.3, 40, { s: 0.8 });
hang('lantern_ancient', -4.4, -19.4, -98.4, 0, { s: 1.2 }); hang('lantern_ancient', -14.4, -19.8, -104, 0, { s: 1.2 }); hang('lantern_ancient', 6.4, -19.4, -112.4, 0, { s: 1.2 }); put('urn_shards', 6.8, -26, -100.4, 0); put('candles', 7.6, -26, -95.6, 0);
// the pin room, the brake room
for (const x of [-6.9, -1.1]) { by('pilaster', x, -20, -125.4, N); by('pilaster', x, -20, -122.4, S); }
wall('frieze', -4, -17.4, -125, N); by('tablet_shelf', -4, -20, -122.6, S); by('urn_group', -0.8, -20, -126.2, E, { s: 0.9 }); by('urn_squat', -7.4, -20, -126.2, W); roof('lantern_ancient', -4, -19, -123.4, 0, { s: 0.8 }); put('offerings', -5.6, -20, -124, 0);
by('pilaster', -21, -21.4, -107.6, N); by('pilaster', -24, -21.4, -107.6, N); by('pilaster', -21, -21.4, -104.4, S); by('pilaster', -24, -21.4, -104.4, S); wall('gauge_board', -22.5, -19.5, -104.4, S, { s: 0.9 }); wall('wall_chains', -22.5, -19.1, -107.6, N); by('bench_stone', -22.5, -21.4, -104.4, S, { s: 0.9 }); roof('lantern_ancient', -22.6, -20.4, -106, 0, { s: 0.75 });

// ---- Lift station -------------------------------------------------------------------------------------------
region = 'lift';
put('lift_headframe', -38, -6, -62, 0, { fix: true });
// a timber apron around the lift: without it there is a knee-deep slot between the platform and the rock that swallows people
for (const s of [-1, 1]) { for (const k of [-1, 0, 1]) put('plank_walkway', -38 + s * 2.75, -28, -62 + k * 2.13, 0, { fix: true, sv: [0.37, 1, 1.065] }); for (const k of [-1, 1]) put('plank_walkway', -38 + k * 1.14, -28, -62 + s * 2.75, 90, { fix: true, sv: [0.37, 1, 1.14] }); }
for (const y of [-28, -24, -20, -16, -12, -8]) for (const sx of [-1, 1]) hang('lift_rail', -38 + sx * 2.5, y, -62, 90);
for (const [x, z, a] of [[-44, -67.15, 90], [-31.6, -68.6, 90]]) put('timber_frame_large', x, -28, z, a);
for (const [p, x, y, z, a] of [['crate_a', -29.3, -28, -71.3, 4], ['crate_b', -29.4, -28, -72.7, 96], ['barrel', -45.4, -28, -60.6, 0], ['plank_pile', -45.4, -28, -68.4, 90], ['winch', -33.4, -28, -60.4, 200], ['ore_pile', -30.6, -28, -60, 0], ['workbench', -42.6, -6, -51.6, 40], ['tool_rack', -44, -6, -55, 90], ['crate_a', -33.2, -6, -57.6, 0], ['barrel', -43, -6, -57.8, 0]] as [string, number, number, number, number][]) put(p, x, y, z, a);
hang('hanging_lamp', -38, -20.3, -69.6, 0, { s: 1.1 }); hang('hanging_lamp', -45, -21.6, -65, 0); hang('hanging_lamp', -31.4, -21.6, -65, 0); hang('hanging_lamp', -41.6, -0.6, -54, 0); hang('hanging_lamp', -35, -0.6, -54, 0);
rails([[-31, -6, -50.8], [-38, -6, -53.6], [-38, -6, -58.6]]);
frames([[-38.6, -28, -75], [-44, -28.4, -84], [-50, -29, -94]], 5, 2, 3.05, 4);
along([[-41, -28.2, -79], [-50, -29, -94]], 5, (p, _y, i) => put(i % 2 ? 'shroom_a' : 'crystal_small_a', p[0] + (i % 2 ? 1.6 : -1.6), p[1], p[2], i * 77, { solid: false }));

// the hoist crew's corner below, the winding house above
by('desk_ledger', -45.4, -28, -65.4, W); put('stool', -45.7, -28, -65.2, 0); wall('wall_pegs', -45.4, -26.2, -72.2, W); by('wall_lagging', -44.2, -28, -72.6, N); by('wall_lagging', -43.2, -28, -60.6, S); by('wall_lagging', -33.4, -28, -60.6, S); by('tarp_pile', -30.8, -28, -66, E); by('bunk', -30.8, -28, -68.8, E); wall('wall_tools', -30.8, -26.3, -62.6, E); wall('wall_shelf', -30.8, -26.4, -72.4, E);
by('water_butt', -36.6, -28, -72.6, N); by('grindstone', -34.9, -28, -72.6, N); hang('ceiling_tackle', -44, -23, -66.2, 90, { s: 1.15 }); hang('ceiling_tackle', -31.6, -23, -67.8, 90, { s: 1.15 }); put('lamp_crate', -44.4, -28, -60.2, 30); put('scatter_papers', -44.6, -28, -66.8, 0); wall('wall_growth', -36, -24.8, -72.6, N, { s: 1.5 });
by('desk_ledger', -39.8, -6, -51.4, S); put('stool', -39.6, -6, -51.8, 0); wall('wall_pegs', -37, -4.2, -51.4, S); by('bunk', -33, -6, -55, E); by('lamp_crate', -33, -6, -53.4, E); wall('wall_tools', -42.6, -4.3, -57.4, N); wall('wall_shelf', -43, -4.4, -52.8, W); roof('ceiling_tackle', -36.8, -5, -52.2, 40); roof('ceiling_ropes', -41.4, -5, -56, 0); put('scatter_papers', -38.6, -6, -52.4, 50); by('bottle_crate', -43.4, -6, -56.9, W);

// the guarded vault. Firelight and a rag on a pole at the mouth say who lives here before anyone has to find out
put('orc_banner', -47.5, -28.4, -84.8, 50, { tz: 4 }); put('bones_small', -47.4, -28.4, -81.7, 30, { solid: false }); put('miner_helmet', -49.6, -28.4, -83.3, 210, { solid: false });
put('fire_basket', -51.6, -28.5, -79.6, 0); put('arch', -54.3, -28.5, -79.5, 90, { s: 0.84 });
for (const s of [-1, 1]) {
  put('fire_basket', -63.4, -28.5, -79.5 + s * 5.4, s * 40); put('orc_banner', -67.3, -28.5, -79.5 + s * 3.35, 90, { tx: s * -2 }); put('pillar', -60.6, -28.5, -79.5 + s * 4.1, 0, { s: 0.94 });
}
put('campfire', -56.7, -28.5, -74.9, 20); put('cookpot', -56.7, -28.5, -74.9, 60); put('stool', -57.9, -28.5, -75.4, 110); put('sack_pile', -54.5, -28.5, -73.6, 200); put('bones_small', -58.2, -28.5, -74.2, 100, { solid: false });
put('barrel', -55.0, -28.5, -84.9, 0); put('barrel_broken', -56.2, -28.5, -85.2, 60); put('crate_broken', -58.4, -28.5, -85.2, 15); put('bones_small', -62.4, -28.5, -84.8, 250, { solid: false }); put('rubble_small', -64.6, -28.5, -85.2, 0); put('bedroll', -62.8, -28.5, -74.3, 86, { solid: false });
hang('vine_hanging', -58.6, -22.6, -76.4, 30, { solid: false, id: 'ceil' }); hang('root_curtain', -63.4, -22.4, -82.6, 80, { solid: false, id: 'ceil' });
put('wall_panel_glyph', -77.35, -26.9, -79.5, 90, { fix: true }); put('brazier_ancient', -76.7, -28.5, -77.1, 0, { s: 0.62 }); put('brazier_ancient', -76.7, -28.5, -81.9, 0, { s: 0.62 });
put('crate_b', -73.6, -28.5, -76.7, 6); put('barrel', -72.4, -28.5, -76.9, 0); put('ore_pile', -73.2, -28.5, -82.2, 40, { s: 0.8 }); put('crystal_small_a', -75.0, -28.5, -82.3, 0, { solid: false }); put('sack_pile', -71.9, -28.5, -82.2, 160, { s: 0.85 });

// what the orcs could not carry off the walls
wall('frieze', -64.6, -25.7, -83, N); wall('frieze', -64.6, -25.7, -76, S); wall('frieze', -57.2, -25.7, -83, N); by('fallen_bricks', -66, -28.5, -76.4, S); by('water_butt', -55.6, -28.5, -83.2, E); put('urn_shards', -59.6, -28.5, -83.4, 0); put('bottle_crate', -58.9, -28.5, -76.6, 60); wall('wall_chains', -55.6, -25.4, -76, E);
wall('frieze', -74.4, -26.1, -81, N); wall('banner_ancient', -75.6, -25.2, -78, S, { s: 0.95 }); by('urn_tall', -75, -28.5, -78, S); roof('lantern_ancient', -74.4, -27.5, -79.5, 0, { s: 0.75 });

// ---- Chasm --------------------------------------------------------------------------------------------------
region = 'chasm';
put('bridge_deck_broken', -52, -29.1, -111.5, 180, { fix: true, id: 'bridge' }); put('bridge_deck_broken', -52, -29.1, -120.8, 0, { fix: true, id: 'bridge' }); put('bridge_deck', -52, -29.13, -124.7, 0, { fix: true, id: 'bridge', sv: [1.012, 1, 1] });
put('bridge_deck', -52, -29.32, -138.2, 0, { fix: true, id: 'bridge', sv: [1.012, 1, 1] }); put('bridge_deck_broken', -52, -29.36, -142.2, 180, { fix: true, id: 'bridge' }); put('bridge_deck_broken', -52, -29.95, -145.4, 0, { fix: true, id: 'bridge' }); put('bridge_deck', -52, -30.2, -149.3, 0, { fix: true, id: 'bridge', sv: [1.012, 1, 1] }); put('bridge_deck', -52, -30.55, -152.4, 0, { fix: true, id: 'bridge' });
for (const [z, y] of [[-111, -29.7], [-121.6, -29.7], [-139.6, -29.9], [-149, -30.8]]) hang('bridge_pier', -52, y + 0.6, z, 0, { sv: [0.92, 4.6, 0.8], id: 'bridge' });
for (const [x, y, z] of [[-55.6, -29, -108.6], [-48.4, -29, -108.6], [-55.4, -30.6, -152.6], [-48.6, -30.6, -152.6]]) put('pillar_broken', x, y, z, x * 7);
put('pillar', -58, -29.2, -128, 40, { s: 0.9 }); put('pillar_broken', -46.6, -29.2, -126.4, 0); put('statue_broken', -57, -29.2, -124.6, 60); put('block_a', -47, -29.2, -133.4, 20); put('block_c', -46.2, -29.2, -131.6, 70);
put('arch', -52, -29, -98.6, 0, { s: 0.92 }); put('brazier_ancient', -44.6, -29, -99, 0); put('brazier_ancient', -59.6, -29, -100.6, 0); put('crystal_b', -40, -29, -101, 60); put('crystal_a', -65.4, -29, -104.6, 120, { s: 0.8 }); put('tulip_glow', -41.6, -29, -105.8, 0, { solid: false }); put('shroom_b', -61, -29, -107.6, 0, { solid: false });
put('arch', -52, -30.6, -161.2, 0, { s: 1.05 }); put('arch', -39.4, -30.6, -156, 85, { s: 0.9 }); put('brazier_ancient', -54.9, -30.6, -157.5, 0); put('brazier_ancient', -40.4, -30.6, -159, 0); put('statue_pair', -62.4, -30.6, -154, 60); put('crystal_b', -66.3, -30.6, -152.6, 0, { s: 0.8 });
put('crystal_giant', -76.6, -33, -120.4, 30, { s: 0.7 }); put('shroom_b', -71, -33, -121, 0, { solid: false }); put('tulip_glow', -76, -33, -127, 0, { solid: false });
put('crystal_c', -37.4, -35.5, -138.8, 0); put('shroom_c', -43, -35.5, -139, 0, { solid: false }); put('shroom_giant', -41.6, -35.5, -144, 0, { s: 0.6 });
put('statue_pair', -30.4, -22, -131.6, -90, { s: 0.9 }); put('brazier_ancient', -34.4, -22, -122.6, 0); put('bench', -33.4, -22, -126, 90, { solid: false, off: '_never' });
// the pilgrims' side: benches, cloths by the ways in, lights left behind
by('bench_stone', -47.4, -29, -100.6, S); put('offerings', -46, -29, -101.2, 200); wall('vein_crystal', -61, -26, -100.6, S, { s: 1.7 }); wall('vein_crystal', -43, -25.6, -101.6, S, { s: 1.6 }); put('urn_group', -42.4, -29, -101.6, 200); wall('wall_growth', -56.6, -25.8, -101, S, { s: 1.7 }); put('urn_shards', -58.4, -29, -103.4, 0);
wall('banner_ancient', -57, -25, -155.6, N, { s: 1.35 }); wall('banner_ancient', -47, -25, -155.6, N, { s: 1.35 }); by('bench_stone', -58.6, -30.6, -156, N); put('offerings', -60.4, -30.6, -156, 0); put('urn_group', -42.2, -30.6, -159.6, 20); wall('vein_crystal', -62.4, -26.4, -156, N, { s: 1.6 }); wall('vein_crystal', -40.6, -27, -158, N, { s: 1.6 }); by('bench_stone', -31, -22, -124, E); put('offerings', -32, -22, -122.4, 90);
// what grows and stands on the shelves of the cliffs, out of everybody's reach
put('statue_broken', -44.5, -18.2, -158.5, 12, { s: 0.9, solid: false }); put('shroom_c', -42.9, -18.2, -158.7, 40, { solid: false }); put('crystal_a', -43, -18.2, -160.1, 0, { solid: false });
put('shroom_giant', -79, -22.4, -122.6, 0, { s: 0.62, solid: false }); put('crystal_b', -78.6, -22.4, -118.6, 70, { solid: false }); put('fern_cave', -77.6, -22.4, -120.6, 0, { solid: false });
put('crystal_b', -30.5, -19, -109.3, 200, { solid: false }); put('shroom_c', -28.8, -19, -111.6, 0, { solid: false }); put('rock_cluster_a', -29.3, -19, -111, 80, { solid: false });
put('shroom_giant', -40.6, -17.4, -99.2, 30, { s: 0.7, solid: false }); put('crystal_c', -37, -17.4, -99.6, 0, { s: 0.8, solid: false }); put('shroom_b', -38.8, -17.4, -98.4, 0, { solid: false });
put('crystal_b', -65.6, -14.6, -98.6, 120, { solid: false }); put('shroom_b', -62.8, -14.6, -98.4, 0, { solid: false }); put('crystal_giant', -38, -14.4, -156.2, 20, { s: 0.55, solid: false }); put('shroom_c', -36.5, -14.4, -155.7, 0, { solid: false });
for (const [x, y, z, a] of [[-46, -21.6, -157.6, 0], [-41.8, -21, -158.6, 40], [-77, -26, -121.6, 90], [-31.2, -23, -110.8, 90], [-35.4, -18, -155, 20]]) { hang('root_curtain', x, y, z, a, { solid: false, id: 'ceil', s: 0.9 }); hang('vine_hanging', x + 1.1, y, z + 0.3, a, { solid: false, id: 'ceil', s: 1.3 }); }
hang('vine_hanging', -35.6, -25.6, -131, 90, { solid: false, id: 'ceil', s: 1.5 }); hang('root_curtain', -35.5, -25.6, -125.4, 90, { solid: false, id: 'ceil' });
// a slab at the mouth of the animals' tunnel: whoever leaps back across needs somewhere to land
put('slab_a', -82.2, -33.52, -120.35, 28, { s: 1.35, fix: true });
// the far city: colossal facades across the void, seen only from a distance
for (const [x, y, z, s, a] of [[-140, -58, -140, 4.4, 80], [-141, -58, -124, 5, 92], [-134, -58, -149, 3.8, 50], [-132, -58, -114, 4, 118]]) hang('warden_gate', x, y, z, a, { s, solid: false, id: 'far' });
for (let i = 0; i < 9; i++) hang('pillar', -118 - (i % 3) * 7, -62, -116 - i * 3.6, 0, { s: 4.4 + (i % 2) * 1.4, solid: false, id: 'far' });
for (const [x, y, z, s] of [[-112, -61, -122, 3], [-122, -61, -142, 3.6], [-96, -60, -133, 2.6]]) hang('shroom_giant', x, y, z, 0, { s, solid: false, id: 'far' });
for (const [x, y, z, s] of [[-104, -61, -146, 2.6], [-128, -61, -119, 3.2], [-88, -59, -130, 2]]) hang('crystal_giant', x, y, z, 0, { s, solid: false, id: 'far' });
{
  const r = rng(31);
  for (let i = 0; i < 26; i++) hang(['stalactite_a', 'stalactite_b', 'stalactite_c'][i % 3], -78 + r() * 48, 3.4, -156 + r() * 54, r() * 360, { s: 1.6 + r() * 2.2, id: 'ceil', solid: false });
  for (let i = 0; i < 26; i++) hang('shroom_shelf', 0, 0, 0, 0, { s: 1.2 + r() * 1.8, id: `wall:${(r() * 360).toFixed(0)}:${(-50 + r() * 34).toFixed(1)}`, solid: false });
}

// ---- Workshop -----------------------------------------------------------------------------------------------
region = 'workshop';
put('machine_core', -4, -33, -159.6, 0, { id: 'machine' });
for (const [x, z] of [[-13, -152], [5, -152], [-13, -165], [5, -165]]) put('pillar', x, -33, z, 0, { s: 1.45 });
put('workbench_ancient', 6.6, -33, -156.6, -90); put('workbench_ancient', -8.6, -33, -149, 0); hang('gear_wall', 8.7, -26.6, -160, -90); put('gear_large', -15.95, -33, -151.35, 90, { tx: -11 }); put('pedestal', -4, -28, -175, 0); put('climb_timbers', -4, -33, -168.85, 0, { sv: [1.1, 1.255, 1] });
hang('wall_panel_glyph', 2.4, -31.4, -168.8, 0); hang('wall_panel_glyph', -10.4, -31.4, -168.8, 0); hang('wall_panel_glyph', -4, -31.2, -147.3, 180);
put('brazier_ancient', 1.6, -33, -149.6, 0); put('brazier_ancient', -15.2, -33, -163, 0); put('brazier_ancient', 4.8, -33, -167, 0, { s: 0.8 }); put('brazier_ancient', -1.6, -28, -173, 0, { s: 0.6 });
mouth(7.91, -32.77, -169.09, 168); mouth(-15.9, -32.77, -169.04, -168);
put('block_a', 3.2, -33, -166.6, 10); put('block_b', -11.6, -33, -167, 60); put('statue_broken', 8.65, -33, -153.6, -90); put('pump_column', -15.6, -33, -160.6, 0, { solid: true }); hang('root_curtain', -10, -21.6, -147.6, 180, { solid: false, id: 'ceil' }); put('shroom_b', 0.4, -33, -168, 0, { solid: false }); put('arch', -17.2, -33, -157.6, 88, { s: 0.86 });

// a place of work and learning, left in the middle of the day
for (const x of [-7.4, -0.6]) by('pilaster', x, -33, -167, N, { s: 1.5 }); by('pilaster', 0.8, -33, -149, S, { s: 1.5 }); by('pilaster', 6.8, -33, -165, E, { s: 1.5 }); by('pilaster', -15, -33, -163.4, W, { s: 1.5 });
by('tablet_shelf', 6.8, -33, -161.2, E); by('tablet_shelf', 3.9, -33, -149, S);  by('urn_group', -15, -33, -165.8, W); by('urn_tall', -5.4, -33, -167, N); by('urn_squat', -6.2, -33, -167, N); wall('gauge_board', -8.6, -31, -149, S); wall('gauge_board', 6.8, -31, -158, E, { s: 0.9 });
wall('banner_ancient', -15, -27.6, -152.6, W, { s: 1.5 }); wall('banner_ancient', -7.4, -26.2, -149, S, { s: 1.5 }); wall('banner_ancient', -0.6, -26.2, -149, S, { s: 1.5 }); wall('frieze', -14, -29.4, -167, N); wall('frieze', 6, -29.4, -167, N);
hang('lantern_ancient', -10, -26.4, -157, 0, { s: 1.3 }); hang('lantern_ancient', 2, -26.4, -157, 0, { s: 1.3 }); hang('lantern_ancient', -4, -26.4, -151, 0, { s: 1.3 }); hang('lantern_ancient', -4, -26.4, -165.4, 0, { s: 1.3 }); put('offerings', -10.4, -33, -167.6, 0); put('candles', 7.4, -33, -151.4, 0); put('urn_shards', 6.8, -33, -167.4, 0);
// the relic chamber
for (const x of [-6.7, -1.3]) by('pilaster', x, -28, -174.6, N); wall('frieze', -4, -25.3, -174.6, N); wall('banner_ancient', -7, -24.4, -173, S, { s: 1.05 }); wall('banner_ancient', -1, -24.4, -173, S, { s: 1.05 }); by('urn_group', -7, -28, -172.6, W, { s: 0.9 }); by('urn_tall', -1, -28, -176, E); roof('lantern_ancient', -4, -27, -173.4, 0, { s: 0.8 }); put('offerings', -5.4, -28, -175.8, 0); put('candles', -2.7, -28, -175.9, 0);

// ---- Warden's Gate ------------------------------------------------------------------------------------------
region = 'warden';
put('warden_gate', -52, -32, -214.4, 0, { id: 'warden_gate', fix: true }); // the stones left and right of the leaves are solid, or one could walk round the closed door
 put('floor_ring', -52, -32, -196, 0, { fix: true, solid: false, s: 1.5, id: 'ring' });
for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; put('pillar', -52 + Math.sin(a) * 17, -32, -196 + Math.cos(a) * 16, (a * 180) / Math.PI + 180, { s: 1.7 }); }
for (const [x, z] of [[-61, -180.2], [-43, -180.2], [-67.6, -187.4], [-67.6, -204.6], [-40.4, -186.4]]) put('brazier_ancient', x, -32, z, 0);
put('statue_pair', -63.02, -32, -213.04, 33, { s: 1.4 }); put('statue_pair', -40.98, -32, -213.04, -33, { s: 1.4 }); // with their backs against the wall: nobody gets caught behind them
timbers(-38.1, -32.03, -196, -90, 1.1, 0.8); mouth(-72.38, -32.13, -203.38, -103); put('brazier_ancient', -73.8, -32, -193.8, 0, { s: 0.6 });
for (const q of WATCHERS) hang('statue_pair', q.x + q.nx * 0.42, COURT.y + WATCH.up - 0.02, q.z + q.nz * 0.42, q.a + 180, { s: 1.25, solid: false, id: 'watch' }); // the pairs who stood here before, each in a niche
// what has come down out of the breaches lies at the foot of the wall
for (const [h, a, s] of [[FORGE, 50, 0.9], [COURT, 112.5, 0.9], [COURT, 337.5, 0.75], [COURT, 202.5, 0.8], [SANCTUM, 127, 0.95], [SANCTUM, 233, 0.8]] as const) { region = h === FORGE ? 'workshop' : h === COURT ? 'warden' : 'seal'; const q = onRound(h, a); hang('rubble_small', q.x - q.nx * 0.55, h.y, q.z - q.nz * 0.55, a * 3, { s }); const b = onRound(h, a + 4); hang('boulder_a', b.x - b.nx * 0.5, h.y, b.z - b.nz * 0.5, a * 5, { s: s * 0.45, solid: false }); }
region = 'warden';
put('pillar_fallen', -63, -32, -201, 40); put('block_a', -45.6, -32, -184.6, 0); put('block_b', -58.6, -32, -206.4, 45); put('block_c', -65.4, -32, -192.6, 10); put('arch', -52, -31.4, -176.6, 0, { s: 1.15 });
put('brazier_ancient', -50, -30.8, -164, 0, { s: 0.8 }); put('wall_panel_glyph', -49.6, -31.4, -168.5, -90, { s: 0.8 }); put('wall_panel_glyph', -54.4, -31.4, -168.5, 90, { s: 0.8 });
hang('gear_wall', -52, -15.4, -196, 0, { id: 'overhead', tx: 90, solid: false, s: 1.1 }); hang('perch_lever', -52, -19.4, -196, 0, { id: 'overhead', s: 1.4, solid: false }); hang('counterweight_ancient', -52, -18.05, -196, 0, { id: 'overhead', solid: false });

// the long threshold, the walls of the ring, the wolf's chapel
wall('shrine_niche', -51.4, -30.2, -164.9, E); roof('lantern_ancient', -52, -30, -169.8, 0, { s: 0.9 }); roof('lantern_ancient', -52, -30, -163.4, 0, { s: 0.9 }); put('offerings', -53.6, -30.9, -167.4, 90);
for (const a of [45, 135, 225, 247, 293, 315]) wall('banner_ancient', -52 + Math.sin(a * Math.PI / 180) * 13, -23.4, -196 + Math.cos(a * Math.PI / 180) * 12, a, { s: 2 }); for (const a of [38, 145, 214, 262, 322]) by('fallen_bricks', -52 + Math.sin(a * Math.PI / 180) * 13, -32, -196 + Math.cos(a * Math.PI / 180) * 12, a, { s: 1.3 });
wall('shrine_niche', -76, -31, -197.4, W); wall('frieze', -76, -29.4, -195.6, E, { s: 0.95 }); by('urn_group', -76, -32, -194, W, { s: 0.85 }); by('bench_stone', -76, -32, -194.6, S, { s: 0.9 }); roof('lantern_ancient', -76, -31, -196.6, 0, { s: 0.7 }); by('urn_shards', -74, -32, -197.8, E, { solid: false });

// ---- First Seal ---------------------------------------------------------------------------------------------
region = 'seal';
put('first_seal', -52, -33, -245.5, 0, { id: 'seal', s: 1.0, fix: true }); put('floor_ring', -52, -33, -236, 0, { solid: false, id: 'ring' });
for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * Math.PI * 2; put('pillar', -52 + Math.sin(a) * 14.4, -33, -238 + Math.cos(a) * 13, (a * 180) / Math.PI + 180, { s: 1.9 }); }
for (const [x, z, s] of [[-64, -232, 1.1], [-40, -232, 1], [-63, -246, 1.3], [-41, -246.4, 1.2]]) put('shroom_giant', x, -33, z, x, { s });
for (const [x, z] of [[-60, -229], [-44, -229], [-61.4, -244.2], [-42.6, -244.2]]) put('brazier_ancient', x, -33, z, 0);
{ const r = rng(77); for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = 9.5 + r() * 6; put(['shroom_a', 'shroom_b', 'shroom_c', 'tulip_glow', 'glow_moss', 'fern_cave'][i % 6], -52 + Math.sin(a) * d, -33, -238 + Math.cos(a) * d * 0.9, r() * 360, { s: 0.8 + r() * 0.8, solid: false }); } }
hang('root_curtain', -60, -17, -250, 20, { solid: false, id: 'ceil', s: 2 }); hang('root_curtain', -44, -17, -250, -20, { solid: false, id: 'ceil', s: 2 });
// offerings round the steps, lights over the floor, cloths between the pillars
for (const [x, z, a] of [[-55.4, -240.2, 20], [-48.4, -240, 200], [-52.4, -231.4, 100]]) put('offerings', x, -32.94, z, a, { s: 1.2, fix: true });
for (const [x, z] of [[-59.4, -238], [-44.6, -238], [-52, -229.6]]) hang('lantern_ancient', x, -24.6, z, 0, { s: 1.6 });
for (const a of [30, 90, 270, 330]) wall('banner_ancient', -52 + Math.sin(a * Math.PI / 180) * 12, -24.2, -238 + Math.cos(a * Math.PI / 180) * 11, a, { s: 2 });
put('urn_group', -63.4, -33, -235.4, 60); put('urn_group', -40.6, -33, -235.4, -60); put('urn_shards', -61.4, -33, -241.4, 0); put('bench_stone', -57.4, -33, -228.6, 25); put('bench_stone', -46.6, -33, -228.6, -25);
