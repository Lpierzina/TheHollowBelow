/**
 * AUTHORITATIVE LAYOUT of the first region: Stonehaven and the Forgotten Mines.
 *
 * Everything spatial derives from this file: the carved terrain mesh, collision, navigation meshes, baked light,
 * the journal map and quest geography. Metres, Y up, +X east, -Z north (deeper into the mountain).
 * Ops are applied in order: `carve` opens space, `solid` puts rock or masonry back.
 */
export type V3 = readonly [number, number, number];
export type Style = 'cave' | 'mine' | 'masonry' | 'crawl' | 'terrain';
/** The shape the rock of a place has: broken beds, hand-cut galleries, water-worn limestone, or masonry between ribs. */
export type Face = 'cave' | 'mine' | 'karst' | 'ribs';

export type RegionId =
  | 'stonehaven' | 'entrance' | 'upper_works' | 'collapsed' | 'camp' | 'grotto' | 'waterworks' | 'lift'
  | 'chasm' | 'den' | 'workshop' | 'warden' | 'seal';

export interface Region {
  id: RegionId;
  name: string;
  /** Journal page: 0 surface, 1 upper mine, 2 deep mine, 3 the old kingdom. */
  level: number;
  /** Bounds used for region lookup: [minX, minY, minZ, maxX, maxY, maxZ]. */
  box: readonly [number, number, number, number, number, number];
  /** Fill light so darkness stays readable (linear RGB). */
  ambient: V3;
  /** Volumetric haze: density per metre and tint. */
  fog: { density: number; color: V3 };
  label: V3;
}

export const REGIONS: Region[] = [
  { id: 'stonehaven', name: 'Stonehaven', level: 0, box: [-80, -40, 21, 90, 60, 125], ambient: [0.92, 0.98, 1.26], fog: { density: 0.0019, color: [0.95, 0.80, 0.66] }, label: [0, 0, 62] },
  { id: 'entrance', name: 'Mine Entrance', level: 1, box: [-15, -5, -19.5, 15, 6, 21], ambient: [0.060, 0.056, 0.058], fog: { density: 0.014, color: [0.42, 0.40, 0.40] }, label: [0, -2, 0] },
  { id: 'upper_works', name: 'Upper Works', level: 1, box: [-33, -9, -52, 31, 6, -15], ambient: [0.056, 0.050, 0.046], fog: { density: 0.015, color: [0.46, 0.36, 0.27] }, label: [0, -6, -38] },
  { id: 'collapsed', name: 'Collapsed Tunnel', level: 1, box: [23, -12, -57, 51, 4, -31], ambient: [0.048, 0.046, 0.048], fog: { density: 0.020, color: [0.36, 0.34, 0.33] }, label: [36, -7, -44] },
  { id: 'camp', name: 'Lost Mining Camp', level: 1, box: [49, -13, -69, 78, 0, -37], ambient: [0.050, 0.052, 0.058], fog: { density: 0.018, color: [0.32, 0.36, 0.38] }, label: [62, -10, -48] },
  { id: 'den', name: 'Hidden Den', level: 2, box: [20, -20, -81, 36, -8, -69], ambient: [0.050, 0.070, 0.062], fog: { density: 0.018, color: [0.24, 0.46, 0.36] }, label: [28, -17, -75] },
  { id: 'grotto', name: 'Crystal Grotto', level: 2, box: [12, -24, -114, 70, 0, -79], ambient: [0.046, 0.078, 0.090], fog: { density: 0.0105, color: [0.17, 0.50, 0.60] }, label: [46, -19, -96] },
  { id: 'waterworks', name: 'Ancient Waterworks', level: 2, box: [-30, -30, -130, 12, -8, -89], ambient: [0.050, 0.066, 0.076], fog: { density: 0.0105, color: [0.26, 0.45, 0.50] }, label: [-4, -26, -104] },
  { id: 'lift', name: 'Old Lift Station', level: 2, box: [-80, -32, -88, -24, 8, -48], ambient: [0.050, 0.058, 0.066], fog: { density: 0.014, color: [0.30, 0.42, 0.46] }, label: [-38, -28, -66] },
  { id: 'chasm', name: 'Deep Chasm', level: 3, box: [-160, -80, -161, -26, 14, -88], ambient: [0.036, 0.074, 0.092], fog: { density: 0.0105, color: [0.16, 0.50, 0.58] }, label: [-52, -29, -128] },
  { id: 'workshop', name: 'Ancient Workshop', level: 3, box: [-26, -36, -178, 12, -16, -140], ambient: [0.044, 0.066, 0.070], fog: { density: 0.0125, color: [0.26, 0.46, 0.45] }, label: [-4, -33, -158] },
  { id: 'warden', name: "Warden's Gate", level: 3, box: [-80, -36, -219, -28, -8, -161], ambient: [0.046, 0.064, 0.074], fog: { density: 0.0115, color: [0.22, 0.48, 0.48] }, label: [-52, -32, -194] },
  { id: 'seal', name: 'The First Seal', level: 3, box: [-74, -38, -258, -30, -8, -219], ambient: [0.040, 0.076, 0.080], fog: { density: 0.0115, color: [0.18, 0.56, 0.54] }, label: [-52, -33, -236] },
];

export type Op =
  | { k: 'terrain' }
  /** Room with a flat floor. hx/hz half extents, r corner radius, rot yaw in degrees. */
  | { k: 'room'; c: V3; hx: number; hz: number; h: number; r: number; style: Style; rot?: number; dome?: number; /** Cut to measure: none of the unevenness of a wall. */ even?: boolean; face?: Face }
  /** Passage along a polyline of floor points. */
  | { k: 'tunnel'; p: V3[]; w: number; h: number; style: Style; face?: Face }
  /** Plain vertical void (shafts, pits): box footprint from y0 to y1. */
  | { k: 'void'; c: V3; hx: number; hz: number; y0: number; y1: number; r: number; style: Style; crag?: number }
  /** Solid platform with a flat top. taper widens (+) or narrows (-) toward the bottom. */
  | { k: 'ledge'; c: V3; hx: number; hz: number; top: number; bottom: number; r: number; style: Style; rot?: number; taper?: number; crag?: number }
  /** Solid sloped bridge or ramp between two top-surface points. */
  | { k: 'ramp'; a: V3; b: V3; w: number; bottom: number; style: Style }
  /** `crag` on a void, ledge or pillar gives its faces beds, joints and blocks: 1 is the full relief of the great cliffs. */
  | { k: 'pillar'; c: V3; r: number; y0: number; y1: number; flare: number; style: Style; crag?: number };

const room = (c: V3, hx: number, hz: number, h: number, r: number, style: Style, dome = 0, rot = 0): Op => ({ k: 'room', c, hx, hz, h, r, style, dome, rot });
const tunnel = (style: Style, w: number, h: number, ...p: V3[]): Op => ({ k: 'tunnel', p, w, h, style });
const faced = (face: Face, o: Op): Op => ({ ...o, face }) as Op;
const crawl = (...p: V3[]): Op => ({ k: 'tunnel', p, w: 1.3, h: 1.2, style: 'crawl' });
/** Room to turn where a crawl bends, laid over it. */
const bend = (...p: V3[]): Op => ({ k: 'tunnel', p, w: 1.9, h: 1.45, style: 'crawl' });
const vent = (...p: V3[]): Op => ({ k: 'tunnel', p, w: 1.15, h: 1.0, style: 'crawl' });
const ledge = (c: V3, hx: number, hz: number, top: number, bottom: number, style: Style, r = 0.6, taper = 0, rot = 0): Op => ({ k: 'ledge', c, hx, hz, top, bottom, r, style, taper, rot });

/** The same platform with the relief of the great cliffs on its flanks. */
const crags = (o: Op, crag = 0.8): Op => ({ ...o, crag }) as Op;

export const OPS: Op[] = [
  { k: 'terrain' },

  // ---- B. Mine entrance -------------------------------------------------------------------------------------
  tunnel('mine', 5.2, 4.7, [0, 0, 31], [0, -0.3, 20], [0, -1.6, 9], [0, -2, 6]),
  room([0, -2, 0], 8.5, 7.5, 6.4, 2.5, 'cave', 1.6),
  tunnel('mine', 3.5, 3.15, [0, -2, -6], [0, -2.5, -11.5]),
  room([0, -3, -15], 5, 4.2, 4.6, 1.4, 'mine', 0.8),
  tunnel('mine', 4, 3.6, [0, -2.2, -8.8], [0, -3, -10.9], [0, -3, -13]),
  // four ways past the gate
  crawl([-7.5, -2, -2.5], [-11.5, -2.2, -5], [-11.5, -2.6, -11.5], [-7.5, -3, -14.5], [-4, -3, -15]),
  crawl([7.5, -2, -2.5], [11.5, -2.4, -5], [11.5, -2.8, -11], [7.5, -3, -14], [4, -3, -15]),
  crawl([-5, 1.4, -6.2], [-5.2, 1.3, -10], [-3.4, 0.4, -13.2]),
  vent([4.6, 1.9, -6.2], [4.4, 1.7, -10], [2.8, 0.4, -13.4]),

  // ---- C. Upper Works ---------------------------------------------------------------------------------------
  tunnel('mine', 4.4, 3.8, [0, -3, -17.6], [0, -6, -25.4], [0, -6, -28]),
  room([0, -6, -38], 18.5, 12.5, 9, 4, 'cave', 2.4),
  room([-26, -6, -33], 5.4, 5, 4.2, 1.2, 'mine', 0.4),
  tunnel('mine', 3.4, 3.2, [-16, -6, -34], [-23, -6, -33.5]),
  room([25.5, -6, -30], 4.8, 4.2, 4, 1.2, 'mine', 0.4),
  tunnel('mine', 3.4, 3.2, [16, -6, -33], [23, -6, -31]),
  ledge([-11, 0, -48.6], 7.5, 2.6, -2.9, -8, 'cave', 0.8),
  { k: 'ramp', a: [5.5, -6, -48.6], b: [-3.8, -2.9, -48.6], w: 3.2, bottom: -8, style: 'cave' },
  // west gallery to the head of the lift
  tunnel('mine', 4.2, 3.7, [-16, -6, -43], [-25, -6, -47.5], [-33, -6, -51.5]),

  // ---- D. Collapsed Tunnel ----------------------------------------------------------------------------------
  tunnel('mine', 4.4, 3.8, [16, -6, -42.5], [25, -6.4, -44], [31, -6.8, -44]),
  room([31, -6.9, -44], 5, 3.4, 7, 1.6, 'cave', 0.8),
  room([43.6, -8, -44.6], 4.2, 3.3, 6.2, 1.6, 'cave', 0.8),
  tunnel('mine', 4, 3.6, [46.6, -8, -44.8], [51.7, -10, -46.2], [54, -10, -46.6]),
  // maintenance passage for people, closed by a portcullis
  tunnel('mine', 3.4, 3.1, [28.6, -6.8, -42.5], [29.2, -7, -36.5], [36, -7.6, -33.6], [43.5, -8.2, -36.5], [45, -8, -42]),
  crawl([28.8, -6.9, -46.4], [30, -7.1, -51.5], [36.5, -7.6, -53], [42.5, -8, -50.5], [44, -8, -47]),
  crawl([34.8, -6.9, -41.8], [37.2, -7.8, -40.2], [40.6, -8, -40.8], [42, -8, -43]),
  crawl([34.2, -2.4, -45.8], [37.6, -2.6, -47], [40.2, -2.8, -46.6]),
  // the shelf the high route lands on
  ledge([39.6, 0, -46.3], 1.5, 1.7, -2.85, -8.6, 'cave', 0.5, 0.25),
  vent([34.6, -1.9, -43.2], [38, -2.2, -43.2], [41, -3.0, -43.6]),

  // ---- E. Lost Mining Camp ----------------------------------------------------------------------------------
  room([62, -10, -48], 10.5, 9, 7, 3.5, 'cave', 1.8),
  tunnel('mine', 2.4, 2.7, [66, -10, -55], [68.5, -10, -60]),
  room([70, -10, -62.4], 3.9, 3.6, 5.2, 1.2, 'mine', 0.4),
  crawl([57.2, -10, -56], [57.4, -10.2, -62], [62, -10.2, -66.6], [67.4, -10, -64.4]),
  crawl([70.4, -10, -49.5], [75, -10.3, -53], [75.6, -10.3, -59], [72.6, -10, -62]),
  crawl([62.6, -5.6, -56.4], [64.4, -5.8, -60.2], [68, -6.2, -62.4]),
  vent([69.4, -4.9, -55.4], [70, -5.6, -60.4]),
  // return route: one-way gate back to the Upper Works
  tunnel('mine', 3.4, 3.2, [60, -10, -41], [57.5, -9.4, -31], [45, -8.2, -22.5], [28, -7, -19], [14.5, -6, -22.5], [13, -6, -29]),

  // ---- F. Crystal Grotto ------------------------------------------------------------------------------------
  faced('karst', tunnel('cave', 4.2, 3.9, [51.5, -10, -51.5], [44.5, -12, -58.5], [42, -15, -68], [44, -18, -78], [45.2, -19, -82.4], [46, -19, -86])),
  faced('karst', room([46, -19, -96], 20, 14.5, 14, 9, 'cave', 4)),
  faced('karst', room([60, -19, -103], 8, 7.5, 9, 5, 'cave', 2)),
  ledge([61.1, 0, -87.3], 7.4, 6.7, -14.6, -24, 'cave', 2.2, 0.3), // it runs on into the wall behind, so that no gap opens between the two
  { k: 'ramp', a: [57, -19, -102.8], b: [60, -14.6, -94.6], w: 3.2, bottom: -24, style: 'cave' },
  // stream bed
  tunnel('cave', 3.4, 4, [57.5, -19.55, -108], [50, -19.7, -103.5], [42, -19.75, -100.5], [35, -19.8, -104], [30, -19.9, -109.5]),
  // the spring in the back wall, and the step its water breaks on
  tunnel('cave', 3, 2, [59, -10.2, -119], [58.6, -11.2, -113], [58.6, -11.6, -108.6]),
  ledge([58.5, 0, -110.9], 1.9, 1.35, -14.9, -20, 'cave', 0.5, 0.06),
  // alcove behind the root curtain
  tunnel('cave', 2.6, 3, [33, -19, -90], [27.5, -19, -87.5]),
  faced('karst', room([25.2, -19, -87], 2.8, 2.6, 4, 1.4, 'cave', 0.8)),
  faced('karst', room([27.7, -19, -86.5], 2.5, 2.3, 5, 1.5, 'cave', 0.6)), // its mouth is as high as it is wide: no nose of rock left hanging beside it
  faced('karst', tunnel('cave', 4, 3.9, [28, -19, -101], [19, -20.6, -103], [11.7, -23, -104], [9, -23, -104])),

  // ---- J. Hidden Den ----------------------------------------------------------------------------------------
  faced('karst', room([28, -17, -75], 5.6, 4.6, 6, 2.6, 'cave', 1.4)),
  crawl([37, -19, -82.5], [34.5, -18.6, -80], [32, -17.2, -77.5]),
  crawl([18.6, -20.5, -101], [16.5, -20, -94], [18.5, -18.6, -84], [23, -17.1, -77.5]),
  crawl([30.6, -11.4, -83.6], [30, -11.9, -80], [29.4, -12.8, -77.5]),
  vent([40, -8.4, -82.6], [36, -10, -79], [31, -12.4, -76.6]),

  // ---- G. Ancient Waterworks --------------------------------------------------------------------------------
  room([-4, -26, -104], 15.2, 13.2, 14, 0.8, 'masonry', 1.2),
  ledge([8.2, 0, -104], 3.6, 5, -23, -28, 'masonry', 0.2),
  { k: 'ramp', a: [4.7, -23, -106.4], b: [-0.6, -26, -106.4], w: 3.4, bottom: -28, style: 'masonry' },
  // main channel: intake in the north wall, past the wheel, out to the south west
  { k: 'void', c: [-9, 0, -104], hx: 1.7, hz: 15.2, y0: -28.2, y1: -24, r: 0.1, style: 'masonry' },
  tunnel('masonry', 3, 3.2, [-9, -28.2, -90.5], [-9, -28.6, -84]),
  // the mouth the water comes out of once the intake is open
  tunnel('masonry', 2.8, 1.2, [-9, -23.3, -120], [-9, -23.4, -116.8]),
  // way out of the dry channel, and two crossings
  tunnel('masonry', 1.7, 3, [-8.4, -28.2, -100.4], [-2.8, -26, -100.4]),
  ledge([-9, 0, -111.2], 2.4, 1.3, -26, -26.32, 'masonry', 0.05),
  ledge([-9, 0, -96.4], 2.4, 1.3, -26, -26.32, 'masonry', 0.05),
  // remote intake chamber (first companion mechanism)
  room([-4, -20, -124], 4.6, 3.2, 4.8, 0.6, 'masonry', 0.2),
  crawl([-17.6, -26, -115.8], [-18.6, -25.4, -119.6], [-14.8, -22.2, -124.6], [-8, -20, -124.4]),
  bend([-18.4, -25.4, -119.9], [-16.7, -23.8, -122.2], [-14.4, -22.05, -123.9], [-11.6, -20.75, -124.4]),
  crawl([9.4, -26, -115.8], [11, -25.2, -119.6], [6.6, -22.2, -124.6], [0, -20, -124.4]),
  bend([10.9, -25.2, -119.9], [8.9, -23.65, -122.2], [6.2, -21.95, -123.9], [3.4, -20.75, -124.4]),
  crawl([-14.2, -19.2, -116.4], [-13, -19.4, -120.4], [-7.6, -20, -123]),
  vent([1.4, -16.6, -116.4], [0.8, -17, -120], [-1, -18, -122.6]),
  // brake loft over the west wall (second companion mechanism)
  room([-22.4, -21.4, -106], 3.6, 3.4, 4.2, 0.6, 'masonry', 0.2),
  tunnel('masonry', 2.6, 2.6, [-21, -21.4, -106], [-18, -21.4, -106]),
  crawl([-18.4, -26, -98.5], [-22.5, -25, -97], [-26.6, -22.6, -100], [-25, -21.4, -104.6]),
  bend([-22.5, -25, -97], [-25.1, -23.5, -98.6], [-25.9, -22.4, -100.6], [-25.3, -21.55, -103]),
  crawl([-18.4, -26, -113], [-22.5, -24.9, -114.4], [-26.6, -22.6, -111.6], [-25, -21.4, -107.4]),
  bend([-22.5, -24.9, -114.4], [-25.1, -23.45, -112.9], [-25.9, -22.45, -111], [-25.3, -21.55, -109]),
  faced('ribs', tunnel('masonry', 3.8, 3.6, [-17, -26, -94], [-25, -26.6, -89.5], [-29.5, -27.6, -80], [-31, -28, -71])),

  // ---- H. Old Lift Station ----------------------------------------------------------------------------------
  faced('mine', room([-38, -28, -66.5], 9.4, 8.2, 8, 1.4, 'mine', 1)),
  room([-38, -6, -54.4], 6.8, 4.4, 6.5, 1.2, 'mine', 0.8),
  { k: 'void', c: [-38, 0, -62], hx: 2.75, hz: 2.75, y0: -28.6, y1: 3.2, r: 0.3, style: 'mine' },
  faced('mine', tunnel('mine', 4, 3.4, [-38, -6, -57], [-38, -6, -60])),
  faced('mine', tunnel('mine', 4.4, 3.9, [-38, -28, -73], [-44, -28.4, -84], [-50, -29, -94], [-52, -29, -104])),
  // the guarded vault: a hall off the way to the chasm, a gate in its far wall and a small treasury behind that
  tunnel('masonry', 4, 3.7, [-44.5, -28.45, -84.85], [-48.9, -28.45, -82.3], [-55, -28.5, -79.5]),
  room([-60.8, -28.5, -79.5], 7.2, 6.4, 6.4, 1.1, 'masonry', 0.6),
  tunnel('masonry', 3.4, 3.2, [-66.5, -28.5, -79.5], [-72.5, -28.5, -79.5]),
  room([-74.4, -28.5, -79.5], 3.4, 3.3, 4.4, 0.8, 'masonry', 0.4),

  // ---- I. Deep Chasm ----------------------------------------------------------------------------------------
  { k: 'void', c: [-55, 0, -129], hx: 27, hz: 31, y0: -76, y1: 4, r: 17, style: 'cave', crag: 1 },
  // the far side: a lost city glimpsed across the void (scenery, never reachable)
  { k: 'void', c: [-120, 0, -132], hx: 32, hz: 20, y0: -62, y1: -6, r: 15, style: 'cave', crag: 1 },
  { k: 'void', c: [-86, 0, -139], hx: 9, hz: 10.5, y0: -60, y1: -5, r: 5, style: 'cave', crag: 1 },
  crags(ledge([-52, 0, -103], 15, 7, -29, -52, 'cave', 3, 0.35)),
  crags(ledge([-52, 0, -156.6], 17, 6.4, -30.6, -56, 'cave', 3, 0.35)),
  { k: 'pillar', c: [-52, 0, -129.5], r: 7.4, y0: -78, y1: -29.2, flare: 0.1, style: 'cave', crag: 0.8 },
  { k: 'pillar', c: [-70.5, 0, -141], r: 3, y0: -78, y1: 8, flare: 0.09, style: 'cave', crag: 0.8 },
  { k: 'pillar', c: [-35.5, 0, -115], r: 2.6, y0: -78, y1: 8, flare: 0.09, style: 'cave', crag: 0.8 },
  { k: 'pillar', c: [-101, 0, -124], r: 5, y0: -78, y1: 2, flare: 0.06, style: 'cave', crag: 0.8 },
  { k: 'pillar', c: [-108, 0, -145], r: 4, y0: -78, y1: 2, flare: 0.06, style: 'cave', crag: 0.8 },
  // lower animal shelf and the stone fin that leads up to the island
  crags(ledge([-73.5, 0, -124], 6, 6, -33, -56, 'cave', 2, 0.4)),
  { k: 'ramp', a: [-69, -33, -126], b: [-59.3, -29.2, -128.7], w: 1.9, bottom: -60, style: 'cave' },
  crawl([-57.6, -29, -99], [-59.4, -29.1, -94.4], [-70, -29.8, -93.6], [-81, -31.2, -99], [-85.6, -32.4, -111], [-84.6, -33, -119], [-79, -33, -122]),
  crawl([-64.4, -29, -99], [-65.4, -29.3, -96.4], [-70, -29.8, -93.6]),
  // winding stair down to a sunken shelf
  crags(ledge([-40, 0, -141], 4.4, 4.4, -35.5, -58, 'cave', 1.8, 0.4)),
  { k: 'ramp', a: [-36.8, -30.6, -150.8], b: [-38.4, -35.5, -141], w: 2.8, bottom: -60, style: 'cave' },
  // high balcony reached from the workshop: a paved terrace on a buttress of living rock
  ledge([-31.6, 0, -127], 4.4, 8.6, -22, -24.6, 'masonry', 0.8, 0),
  crags(ledge([-29.6, 0, -127.2], 5.2, 7.4, -24.3, -58, 'cave', 2.4, 0.22), 1),
  crags(ledge([-31.4, 0, -131.6], 2.4, 2.6, -24.4, -36, 'cave', 1.4, 0.3), 0.7), crags(ledge([-31.8, 0, -122.8], 2.6, 2.2, -24.4, -33, 'cave', 1.4, 0.34), 0.7),
  // the corner behind the pilgrims' statues has fallen away; the great fall goes down through the gap
  { k: 'void', c: [-70.4, 0, -159.4], hx: 5.2, hz: 5.4, y0: -76, y1: -26, r: 2.6, style: 'cave', crag: 0.7 },
  // springs: where the water leaves the rock
  tunnel('cave', 6.4, 3.4, [-69.4, -5.4, -170], [-68.4, -6.2, -161], [-68, -6.6, -156]),
  tunnel('cave', 3.8, 2.6, [-18, -10.6, -141.6], [-24, -11.4, -141.4], [-31, -12, -141.2]),
  tunnel('cave', 3.4, 2.6, [-92, -7.6, -112], [-86, -8.4, -111.4], [-78, -9, -111]),
  tunnel('cave', 6, 2.8, [-94, -1.2, -141], [-86, -2, -141], [-77, -2.6, -141]),
  tunnel('cave', 13, 5, [-168, -9, -124], [-158, -10, -124], [-148, -11, -124]),
  // shelves that break the water, and others that only carry what grows there
  crags(ledge([-67.6, 0, -160.6], 3.6, 3.1, -16.4, -21, 'cave', 1.3, 0.4, 8), 0.6), crags(ledge([-71.6, 0, -159.8], 2.6, 3.4, -23.2, -30, 'cave', 1.2, 0.35, -14), 0.6), crags(ledge([-68.4, 0, -163], 3.4, 3.2, -39, -47, 'cave', 1.4, 0.3), 0.6),
  crags(ledge([-29.4, 0, -141.8], 2.6, 2.4, -20.4, -26, 'cave', 1.1, 0.4, 20), 0.6), crags(ledge([-79.6, 0, -111.4], 2.4, 2.3, -19.6, -25, 'cave', 1.1, 0.4, 12), 0.6), crags(ledge([-80.4, 0, -110], 3.2, 2.6, -41, -50, 'cave', 1.2, 0.3), 0.6),
  crags(ledge([-46, 0, -160.6], 4.2, 2.9, -18.2, -23, 'cave', 1.4, 0.5, -6), 0.8), crags(ledge([-79.6, 0, -121], 3, 4.6, -22.4, -28, 'cave', 1.3, 0.45, 8), 0.8), crags(ledge([-29.7, 0, -110], 2.3, 4, -19, -25, 'cave', 1.2, 0.45), 0.8), crags(ledge([-39, 0, -99.6], 4.4, 2.8, -17.4, -22.4, 'cave', 1.3, 0.5, 10), 0.8), crags(ledge([-64, 0, -99.4], 4, 2.6, -14.6, -20, 'cave', 1.2, 0.5, -12), 0.8), crags(ledge([-36.4, 0, -157.6], 3.2, 3.4, -14.4, -20, 'cave', 1.2, 0.5, 30), 0.8),

  // ---- K. Ancient Workshop ----------------------------------------------------------------------------------
  faced('ribs', tunnel('masonry', 4, 4.2, [-41, -30.6, -156], [-36, -30.7, -156], [-28, -31.6, -156.4], [-15.5, -33, -157.5])),
  room([-4, -33, -158], 13, 11, 12.5, 0.8, 'masonry', 1.4),
  room([-4, -28, -174], 4.4, 2.8, 4.6, 0.5, 'masonry', 0.2),
  tunnel('masonry', 3, 2.9, [-4, -28, -172], [-4, -28, -168]),
  crawl([7.6, -33, -167.6], [8.31, -32.29, -171], [7.7, -31.55, -173.2], [5.6, -30.25, -175.1], [3.2, -29.18, -175.64], [-0.8, -28, -174.6]),
  crawl([-15.6, -33, -167.6], [-16.31, -32.29, -171], [-15.7, -31.55, -173.2], [-13.6, -30.25, -175.1], [-11.2, -29.18, -175.64], [-7.2, -28, -174.6]),
  faced('ribs', tunnel('masonry', 2.8, 3, [-14.6, -33, -150.6], [-17.8, -33, -147], [-21.2, -30.2, -142.8], [-24.5, -25.7, -135.5], [-26.6, -22, -128], [-30, -22, -126.6])),

  // ---- L. Warden's Gate -------------------------------------------------------------------------------------
  faced('ribs', tunnel('masonry', 5, 5, [-52, -30.6, -154.6], [-52, -30.6, -161], [-52, -31.4, -170], [-52, -32, -178])),
  { k: 'room', c: [-52, -32, -196], hx: 20, hz: 19, h: 17, r: 10, style: 'masonry', dome: 3 },
  room([-76, -32, -196], 3, 3, 4, 0.8, 'masonry', 0.2),
  crawl([-70.8, -32, -203], [-75, -32.3, -204], [-76, -32, -198]),
  ledge([-34.6, 0, -196], 3.4, 6.5, -25.6, -34, 'masonry', 0.4),
  { k: 'room', c: [-52, -32, -217], hx: 3.2, hz: 5, h: 7, r: 0.4, style: 'masonry' },

  // ---- M. The First Seal ------------------------------------------------------------------------------------
  { k: 'room', c: [-52, -33, -238], hx: 18, hz: 16.5, h: 18, r: 12, style: 'masonry', dome: 4 },
  tunnel('masonry', 6, 6.6, [-52, -32, -218], [-52, -33, -221.6], [-52, -33, -226]),
];

/** Surface terrain height (Stonehaven plateau, cliff to the north, valley drop to the east). */
export function terrainHeight(x: number, z: number, noise: (x: number, y: number, z: number) => number): number {
  const s = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  let h = noise(x * 0.05, 3.1, z * 0.05) * 0.5 + noise(x * 0.17, 9.4, z * 0.17) * 0.12;
  // flatten the approach to the portal
  h *= 1 - s(12, 5, Math.abs(x)) * s(46, 34, z);
  const wob = noise(x * 0.09, 1.7, z * 0.09) * 3.4 + noise(x * 0.27, 5.2, z * 0.27) * 1.1;
  const north = s(26, 12, z + wob * s(4, 12, Math.abs(x)));
  // the cliff rises steeply, then breaks into a ragged skyline
  const q = north * (78 + wob * 2), cap = 33 + noise(x * 0.045, 6.6, z * 0.03) * 11 + (1 - Math.abs(noise(x * 0.11, 2.4, z * 0.08)) * 2) * 6;
  h += (q < cap * 0.72 ? q : cap * (1 - 0.28 * Math.exp(-(q - cap * 0.72) / (cap * 0.28)))) + s(28, 25.5, z) * s(3.6, 9, Math.abs(x)) * 3;
  const west = s(-37, -60, x + wob);
  h += west * (26 + wob * 2);
  const south = s(96, 116, z + wob);
  h += south * (15 + wob);
  const east = s(38, 62, x + wob * 0.8);
  h -= east * (34 + wob * 2) * (1 - north);
  return h;
}

export const BOUNDS = { min: [-156, -80, -260] as V3, max: [78, 48, 122] as V3 };

/** Static bodies of water. y is the resting level; `flag` ties dynamic levels to world state. */
export interface Water {
  id: string; region: RegionId; kind: 'pool' | 'stream' | 'channel' | 'abyss' | 'fall';
  /** Polyline for streams/channels (surface points) or [centre] for pools. */
  p: V3[]; w: number; l?: number;
  flag?: string; off?: number; color: V3;
}
export const WATERS: Water[] = [
  { id: 'grotto_stream', region: 'grotto', kind: 'stream', w: 4.4, p: [[58.5, -19.1, -109.5], [57.5, -19.12, -108], [50, -19.16, -103.5], [42, -19.2, -100.5], [35, -19.24, -104], [30, -19.3, -109.5], [28.5, -19.32, -111]], color: [0.05, 0.42, 0.44] },
  { id: 'channel', region: 'waterworks', kind: 'channel', w: 3.4, p: [[-9, -26.45, -119], [-9, -26.5, -88], [-9, -26.6, -84]], flag: 'ww_flow', off: -1.55, color: [0.05, 0.34, 0.38] },
  { id: 'abyss', region: 'chasm', kind: 'abyss', w: 150, l: 74, p: [[-84, -72, -129]], color: [0.02, 0.22, 0.27] },
  { id: 'puddle_a', region: 'entrance', kind: 'pool', w: 3.4, l: 2.2, p: [[3.6, -1.965, 2.6]], color: [0.03, 0.06, 0.07] },
  { id: 'puddle_b', region: 'upper_works', kind: 'pool', w: 5, l: 3, p: [[8, -5.965, -38]], color: [0.03, 0.05, 0.06] },
  { id: 'puddle_c', region: 'warden', kind: 'pool', w: 6, l: 4.4, p: [[-60, -31.97, -188]], color: [0.03, 0.1, 0.11] },
  { id: 'puddle_d', region: 'camp', kind: 'pool', w: 4, l: 3, p: [[55, -9.965, -43.5]], color: [0.03, 0.05, 0.06] },
];
/** Waterfalls: top edge centre, width, bottom y, facing yaw (degrees; direction the sheet faces). */
export interface Fall { id: string; region: RegionId; top: V3; w: number; bottom: number; yaw: number; /** How hard the water leaves the lip, m/s. */ push: number; flag?: string }
export const FALLS: Fall[] = [
  { id: 'chasm_great', region: 'chasm', top: [-68.2, -6.5, -158.4], w: 5.2, bottom: -72, yaw: 4, push: 2.1 },
  { id: 'chasm_east', region: 'chasm', top: [-29.6, -11.9, -141.2], w: 2.9, bottom: -72, yaw: -90, push: 1.7 },
  { id: 'chasm_west', region: 'chasm', top: [-80, -8.9, -111.1], w: 2.6, bottom: -72, yaw: 88, push: 1.6 },
  { id: 'chasm_gap', region: 'chasm', top: [-79.2, -2.5, -141], w: 4.8, bottom: -72, yaw: 90, push: 1.8 },
  { id: 'chasm_far', region: 'chasm', top: [-150, -10.9, -124], w: 11, bottom: -61.6, yaw: 90, push: 2.4 },
  { id: 'grotto_fall', region: 'grotto', top: [58.6, -11.5, -110], w: 3, bottom: -19.1, yaw: -4, push: 1.2 },
  { id: 'sluice_fall', region: 'waterworks', top: [-9, -23.2, -117], w: 2.8, bottom: -26.4, yaw: 0, push: 1.3, flag: 'ww_flow' },
];

export function regionAt(x: number, y: number, z: number): Region {
  let best = REGIONS[0], bd = Infinity;
  for (const r of REGIONS) {
    const b = r.box;
    const dx = Math.max(b[0] - x, 0, x - b[3]), dy = Math.max(b[1] - y, 0, y - b[4]), dz = Math.max(b[2] - z, 0, z - b[5]);
    // inside: prefer the smallest region that contains the point
    const d = dx + dy + dz > 0 ? 1e6 + dx * dx + dy * dy + dz * dz : (b[3] - b[0]) * (b[5] - b[2]) * 0.001;
    if (d < bd) { bd = d; best = r; }
  }
  return best;
}

/** Trodden paths and paved places on the surface: polyline, half width, 0 = dirt, 1 = cobble. */
export const PATHS: { p: [number, number][]; w: number; cobble: number }[] = [
  { p: [[0, 10], [0, 40], [0, 58], [-2, 74], [-6, 84]], w: 2.3, cobble: 0 },
  { p: [[0, 58], [9, 62], [15, 67]], w: 1.6, cobble: 0 }, { p: [[1, 52], [10, 50], [17, 50]], w: 1.6, cobble: 0 },
  { p: [[0, 58], [-12, 54], [-22, 52]], w: 1.5, cobble: 0 }, { p: [[-2, 74], [10, 80], [22, 82]], w: 1.5, cobble: 0 },
  { p: [[-2, 74], [-14, 76], [-20, 77]], w: 1.8, cobble: 0 }, { p: [[-6, 84], [-14, 86]], w: 1.4, cobble: 0 },
  { p: [[0, 57], [0, 60]], w: 7.2, cobble: 1 },
];
