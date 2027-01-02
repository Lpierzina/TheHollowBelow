import type { RegionId, V3 } from './layout.ts';

/** Gameplay objects placed in the authoritative layout. State lives in named world flags so persistence is just the flag set. */
export type CompanionId = 'fen' | 'onyx' | 'bristle' | 'rune';
export type HeroId = 'kael' | 'nyra' | 'bram' | 'elara';
export type Flag = string;

export interface DoorDef {
  id: string; prop: string; part?: string; p: V3; yaw: number;
  /** Opens when this flag is set. */
  flag: Flag;
  motion: { kind: 'up'; dist: number } | { kind: 'hinge'; angle: number } | { kind: 'split'; dist: number } | { kind: 'extend'; from: V3 } | { kind: 'fade' };
  /** Blocking box while closed (half extents, centre offset above p). */
  half: V3; lift: number; time: number; sound: string;
  /** extend doors become walkable when open instead of blocked. */
  bridge?: boolean;
}

export const DOORS: DoorDef[] = [
  { id: 'gate1', prop: 'mine_gate', part: 'mine_gate_door', p: [0, -2.2, -8.8], yaw: 0, flag: 'gate1_open', motion: { kind: 'up', dist: 2.75 }, half: [1.9, 1.7, 0.22], lift: 1.5, time: 2.6, sound: 'gate' },
  { id: 'gate2', prop: 'portcullis', part: 'portcullis_grate', p: [29.0, -6.95, -38.6], yaw: 6, flag: 'gate2_open', motion: { kind: 'up', dist: 2.75 }, half: [1.9, 1.7, 0.2], lift: 1.5, time: 2.2, sound: 'gate' },
  { id: 'store_door', prop: 'survivor_door', part: 'survivor_door_leaf', p: [67.6, -10, -58.2], yaw: -26.6, flag: 'miner_found', motion: { kind: 'hinge', angle: 105 }, half: [1.3, 1.4, 0.2], lift: 1.3, time: 1.4, sound: 'door' },
  { id: 'gate3', prop: 'portcullis', part: 'portcullis_grate', p: [59.4, -9.85, -38.6], yaw: 14, flag: 'return_open', motion: { kind: 'up', dist: 2.75 }, half: [1.9, 1.7, 0.2], lift: 1.5, time: 2.2, sound: 'gate' },
  { id: 'sluice', prop: 'sluice_gate', part: 'sluice_gate_panel', p: [-9, -28.2, -116.4], yaw: 0, flag: 'ww_flow', motion: { kind: 'up', dist: 2.4 }, half: [1.6, 1.5, 0.3], lift: 1.5, time: 4, sound: 'stone' },
  { id: 'chasm_gate', prop: 'portcullis', part: 'portcullis_grate', p: [-39.85, -28.1, -76.4], yaw: 28.6, flag: 'lift_on', motion: { kind: 'up', dist: 2.75 }, half: [2.3, 1.9, 0.2], lift: 1.6, time: 2.4, sound: 'gate' },
  { id: 'vault_gate', prop: 'portcullis', part: 'portcullis_grate', p: [-69.3, -28.5, -79.5], yaw: 90, flag: 'vault_open', motion: { kind: 'up', dist: 2.75 }, half: [1.9, 1.7, 0.2], lift: 1.5, time: 2.4, sound: 'gate' },
  { id: 'bridge_a', prop: 'bridge_deck', p: [-52, -29.092, -114.2], yaw: 0, flag: 'chasm_bridge', motion: { kind: 'extend', from: [0, -7, 0] }, half: [2, 0.3, 2.05], lift: -0.3, time: 5, sound: 'stone', bridge: true },
  { id: 'bridge_b', prop: 'bridge_deck', p: [-52, -29.088, -118.2], yaw: 0, flag: 'chasm_bridge', motion: { kind: 'extend', from: [0, -11, 0] }, half: [2, 0.3, 2.05], lift: -0.3, time: 5.6, sound: 'stone', bridge: true },
  { id: 'hidden_panel', prop: 'wall_panel_glyph', p: [-17.26, -33, -147.61], yaw: 138.4, flag: 'ws_hidden', motion: { kind: 'up', dist: 3.1 }, half: [1.7, 1.6, 0.3], lift: 1.5, time: 4, sound: 'stone' },
  { id: 'arena_gate', prop: 'sluice_gate', part: 'sluice_gate_panel', p: [-52, -31.45, -171], yaw: 0, flag: 'warden_gate', motion: { kind: 'up', dist: 2.9 }, half: [2.6, 2.4, 0.35], lift: 2, time: 3.4, sound: 'stone' },
  { id: 'warden_door', prop: 'warden_gate', part: 'warden_gate_door', p: [-52, -32, -213.4], yaw: 0, flag: 'warden_dead', motion: { kind: 'split', dist: 2.6 }, half: [2.8, 3.4, 0.6], lift: 3.3, time: 7, sound: 'stone_big' },
];

/** Diggable plugs that seal animal passages. */
export interface DigDef { id: string; who: CompanionId; prop: string; p: V3; yaw: number; r: number; s?: number; region: RegionId; label: string }
const dig = (id: string, who: CompanionId, prop: string, p: V3, yaw: number, region: RegionId, label: string, s = 1): DigDef => ({ id: `dug_${id}`, who, prop, p, yaw, r: 0.95, s, region, label });
export const DIGS: DigDef[] = [
  dig('gate1_f', 'fen', 'debris_pile', [-10.19, -2.12, -4.18], 58, 'entrance', 'Dig through the debris'),
  dig('gate1_b', 'bristle', 'soft_earth', [9.55, -2.19, -3.78], -58, 'entrance', 'Excavate the soft earth'),
  dig('collapse_f', 'fen', 'debris_pile', [29.35, -7, -48.76], 167, 'collapsed', 'Dig through the debris'),
  dig('collapse_b', 'bristle', 'soft_earth', [36.61, -7.59, -40.6], -124, 'collapsed', 'Excavate the soft earth'),
  dig('camp_f', 'fen', 'debris_pile', [57.24, -10.04, -57.17], -2, 'camp', 'Dig through the debris'),
  dig('camp_b', 'bristle', 'soft_earth', [73.76, -10.19, -52.06], -53, 'camp', 'Excavate the soft earth'),
  dig('den_f', 'fen', 'debris_pile', [35.04, -18.66, -80.54], 135, 'grotto', 'Dig through the debris'),
  dig('den_b', 'bristle', 'mineral_wall', [18.36, -20.43, -100.21], -17, 'grotto', 'Break the mineral crust'),
  dig('intake_f', 'fen', 'debris_pile', [-18.16, -25.65, -117.95], 15, 'waterworks', 'Dig through the debris'),
  dig('intake_b', 'bristle', 'soft_earth', [10.32, -25.52, -117.98], -23, 'waterworks', 'Excavate the soft earth'),
  dig('brake_f', 'fen', 'debris_pile', [-20.16, -25.56, -97.86], 110, 'waterworks', 'Dig through the debris'),
  dig('brake_b', 'bristle', 'mineral_wall', [-20.17, -25.52, -113.6], 71, 'waterworks', 'Break the mineral crust'),
  dig('chasm_f', 'fen', 'debris_pile', [-58.46, -29.01, -96.79], 159, 'chasm', 'Dig through the debris'),
  dig('chasm_b', 'bristle', 'soft_earth', [-65.18, -29.24, -96.97], 159, 'chasm', 'Excavate the soft earth'),
  dig('relic_f', 'fen', 'debris_pile', [8.03, -32.56, -169.68], -12, 'workshop', 'Dig through the debris'),
  dig('relic_b', 'bristle', 'mineral_wall', [-16.02, -32.56, -169.63], 12, 'workshop', 'Break the mineral crust'),
  dig('arena_f', 'fen', 'debris_pile', [-72.96, -32.16, -203.51], 77, 'warden', 'Dig through the debris'),
  dig('arena_b', 'bristle', 'soft_earth', [-41, -32, -205], 30, 'warden', 'Uncover the buried conduit', 1.25),
];

/** The far ends of those passages. Whoever did not come through them finds them choked with rubble, not a way that leads nowhere. (The one to the intake stays open: there is something in it.) */
export interface ShutDef { id: string; /** Open for these. */ who: CompanionId[]; p: V3; yaw: number; region: RegionId }
const shut = (id: string, who: CompanionId[], p: V3, yaw: number, region: RegionId): ShutDef => ({ id: `shut_${id}`, who, p, yaw, region });
export const SHUT: ShutDef[] = [
  shut('gate1_f', ['fen'], [-6.13, -2.98, -14.67], -83, 'entrance'),
  shut('gate1_b', ['bristle'], [6.07, -2.98, -14.37], 76, 'entrance'),
  shut('collapse_f', ['fen'], [42.92, -7.99, -49.35], -159, 'collapsed'),
  shut('collapse_b', ['bristle'], [39.56, -7.95, -40.62], -80, 'collapsed'),
  shut('camp_f', ['fen'], [65.27, -10.06, -65.26], -112, 'camp'),
  shut('camp_b', ['bristle'], [74.63, -10.17, -59.92], 47, 'camp'),
  shut('den_f', ['fen'], [33.80, -18.18, -79.30], 135, 'den'),
  shut('den_b', ['bristle'], [22.12, -17.38, -78.78], -145, 'den'),
  shut('intake_b', ['bristle'], [1.55, -20.50, -124.45], 92, 'waterworks'),
  shut('brake_f', ['fen'], [-26.00, -22.11, -101.72], -19, 'waterworks'),
  shut('brake_b', ['bristle'], [-26.00, -22.11, -110.02], -159, 'waterworks'),
  shut('chasm', ['fen', 'bristle'], [-83.71, -33.00, -119.47], -62, 'chasm'),
  shut('relic_f', ['fen'], [1.18, -28.56, -175.12], 105, 'workshop'),
  shut('relic_b', ['bristle'], [-9.18, -28.56, -175.12], -105, 'workshop'),
];

/** What a plug is built from: pieces stacked until no daylight shows past them, from either side. */
export const PLUG: Record<string, { p: V3; yaw: number; s: V3 }[]> = {
  debris_pile: [{ p: [0, 0, 0], yaw: 0, s: [1.6, 1.25, 1.05] }, { p: [-0.6, 0.5, -0.05], yaw: 172, s: [1.15, 1.12, 0.85] }, { p: [0.62, 0.5, 0.06], yaw: 10, s: [1.15, 1.1, 0.8] }],
  soft_earth: [{ p: [0, 0, 0], yaw: 0, s: [1.55, 1.46, 1.05] }],
  mineral_wall: [{ p: [0, 0, 0], yaw: 0, s: [1.05, 1.05, 1] }],
};

/** Rough surfaces only Onyx can climb. Normal points away from the wall, toward the climber. */
export interface ClimbDef { /** Foot of the timbers and how far the prop is stretched upwards; on high walls a second set stands on the first. */ logs: readonly [number, number]; id: string; p: V3; n: readonly [number, number]; hw: number; top: number; /** How far the timbers stand out from `p`: claws take hold there. */ out: number; region: RegionId; prop?: boolean }
export const CLIMBS: ClimbDef[] = [
  { id: 'c_gate1', logs: [-1.835, 0.81], p: [-5, -2, -7.7], n: [0, 1], hw: 1.1, top: 1.4, out: 0.33, region: 'entrance' },
  { id: 'c_collapse', logs: [-6.95, 1.12], p: [35.9, -6.9, -45.9], n: [-1, 0], hw: 1.1, top: -2.4, out: 0.52, region: 'collapsed' },
  { id: 'c_camp', logs: [-10.05, 1.12], p: [62.6, -10, -56.8], n: [0, 1], hw: 1.1, top: -5.6, out: 0.33, region: 'camp' },
  { id: 'c_den', logs: [-18.89, 0.936], p: [30.6, -19, -82.6], n: [0, -1], hw: 1.1, top: -11.4, out: 0.53, region: 'grotto' },
  { id: 'c_den_in', logs: [-16.09, 0.985], p: [29.8, -17, -79.7], n: [0, 1], hw: 0.5, top: -12.15, out: 0.38, region: 'den' },
  { id: 'c_intake', logs: [-26.01, 0.85], p: [-14.2, -26, -117.1], n: [0, 1], hw: 1.1, top: -19.2, out: 0.53, region: 'waterworks' },
  { id: 'c_brake', logs: [-26.02, 1.15], p: [-19.1, -26, -106], n: [1, 0], hw: 1.1, top: -21.4, out: 0.53, region: 'waterworks' },
  { id: 'c_relic', logs: [-33.02, 1.255], p: [-4, -33, -168.9], n: [0, 1], hw: 1.2, top: -28, out: 0.53, region: 'workshop' },
  { id: 'c_arena', logs: [-32.03, 0.8], p: [-38.05, -32, -196], n: [-1, 0], hw: 1.2, top: -25.6, out: 0.53, region: 'warden' },
];

/** Heights of the logs across the climbing timbers, before the prop is stretched: what claws take hold of. */
export const LOGS = [0.36, 0.92, 1.5, 2.06, 2.64, 3.2, 3.72];
/** Mean distance between two logs, and the height of log `i` counted from the foot; higher walls carry two sets of timbers, one on top of the other. */
export const LOG_GAP = 4 / LOGS.length;
export const logAt = (i: number): number => { const k = Math.floor(i / LOGS.length); return 4 * k + LOGS[i - k * LOGS.length]; };
/** Ladders for people, only between places that can be walked to as well: a short cut, never the way past something. `p` is the foot, against the wall; `n` points at the climber. */
export interface LadderDef { id: string; p: V3; n: readonly [number, number]; top: number; region: RegionId }
export const LADDERS: LadderDef[] = [
  { id: 'l_upper', p: [-9.6, -6.02, -45.9], n: [0, 1], top: -2.99, region: 'upper_works' },
  { id: 'l_grotto', p: [53.8, -18.95, -87.4], n: [-1, 0], top: -14.56, region: 'grotto' },
  { id: 'l_water', p: [4.54, -26, -103.6], n: [-1, 0], top: -23, region: 'waterworks' },
];
/** The ladder prop: height of the first rung, distance between two, how many, and how far they stand off the wall. */
export const LADDER = { h: 4, first: 0.28, gap: 0.31, rungs: 12, out: 0.05 };

/** The way each companion reaches a shared objective. Drives Fen's scent trail, sense highlights and automated playtests. */
export type RouteId = 'gate1' | 'collapse' | 'camp' | 'den' | 'intake' | 'brake' | 'chasm' | 'relic' | 'arena';
export interface Route { pts: V3[] }
export const ROUTES: Record<RouteId, Record<CompanionId, V3[]>> = {
  gate1: {
    fen: [[-6.6, -2, -2.4], [-8.8, -2, -3.2], [-11.5, -2.2, -5], [-11.5, -2.6, -11.5], [-7.5, -3, -14.5], [-3.6, -3, -15]],
    bristle: [[6.6, -2, -2.4], [8.8, -2, -3.2], [11.5, -2.4, -5], [11.5, -2.8, -11], [7.5, -3, -14], [3.6, -3, -15]],
    onyx: [[-5, -2, -5.6], [-5, 1.4, -8.4], [-5.2, 1.3, -10], [-3.4, 0.4, -13.2], [-2.2, -3, -14.6]],
    rune: [[4.6, 2.4, -3.5], [4.6, 2.3, -6.4], [4.4, 2.1, -10], [2.8, 0.8, -13.4], [1.4, -1.6, -14.8]],
  },
  collapse: {
    fen: [[28.8, -6.9, -45.4], [28.9, -7, -48], [30, -7.1, -51.5], [36.5, -7.6, -53], [42.5, -8, -50.5], [44, -8, -46.5]],
    bristle: [[33.6, -6.9, -42.4], [36, -7.2, -41], [37.2, -7.8, -40.2], [40.6, -8, -40.8], [42.4, -8, -43.6]],
    onyx: [[34.2, -6.9, -45.9], [36.6, -2.4, -46], [37.6, -2.6, -47], [40.2, -2.8, -46.5], [42.8, -8, -45.2]],
    rune: [[32, -2, -43.4], [34.6, -1.4, -43.2], [38, -1.7, -43.2], [41, -2.5, -43.6], [43.4, -6.4, -44.6]],
  },
  camp: {
    fen: [[57.2, -10, -54.6], [57.2, -10, -57.6], [57.4, -10.2, -62], [62, -10.2, -66.6], [67.4, -10, -64.4]],
    bristle: [[69, -10, -48.8], [72.2, -10.1, -51], [75, -10.3, -53], [75.6, -10.3, -59], [72.4, -10, -62]],
    onyx: [[62.6, -10, -55], [62.7, -5.6, -57.8], [64.4, -5.8, -60.2], [68, -6.2, -62.4], [69, -10, -62.8]],
    rune: [[68.4, -5, -50], [69.3, -4.4, -54.6], [69.9, -5, -59.6], [70.2, -8, -62.4]],
  },
  den: {
    fen: [[37.6, -19, -84.4], [36.2, -18.9, -81.6], [34.5, -18.6, -80], [32, -17.2, -77.5], [28, -17, -75]],
    bristle: [[18.8, -20.6, -102.4], [18, -20.4, -98.6], [16.5, -20, -94], [18.5, -18.6, -84], [23, -17.1, -77.5], [28, -17, -75]],
    onyx: [[30.6, -19, -84.6], [30.5, -11.4, -82], [30, -11.9, -80], [29.4, -12.8, -77.8], [28.6, -17, -75]],
    rune: [[40.5, -8, -86], [40, -7.9, -82.6], [36, -9.5, -79], [31, -11.9, -76.6], [28, -15.6, -75]],
  },
  intake: {
    fen: [[-17, -26, -114.4], [-18, -25.8, -117.4], [-18.6, -25.4, -119.6], [-14.8, -22.2, -124.6], [-8, -20, -124.4], [-4.6, -20, -123.8]],
    bristle: [[9, -26, -114.4], [10, -25.8, -117.4], [11, -25.2, -119.6], [6.6, -22.2, -124.6], [0, -20, -124.4], [-3.4, -20, -123.8]],
    onyx: [[-14.2, -26, -115.2], [-14.2, -19.2, -118.2], [-13, -19.4, -120.4], [-7.6, -20, -123], [-4.6, -20, -123.8]],
    rune: [[1.6, -15.8, -113], [1.4, -16.1, -116.4], [0.8, -16.5, -120], [-1, -17.5, -122.6], [-3.4, -18.6, -123.8]],
  },
  brake: {
    fen: [[-17.4, -26, -98.6], [-19.8, -25.7, -98.1], [-22.5, -25, -97], [-26.6, -22.6, -100], [-25, -21.4, -104.6], [-24.7, -21.4, -105.4]],
    bristle: [[-17.4, -26, -113], [-19.8, -25.7, -113.4], [-22.5, -24.9, -114.4], [-26.6, -22.6, -111.6], [-25, -21.4, -107.4], [-24.7, -21.4, -106.6]],
    onyx: [[-17.2, -26, -106], [-20.4, -21.4, -106], [-22.6, -21.4, -106], [-24.7, -21.4, -106]],
    rune: [[-15, -20, -106], [-18.6, -20.2, -106], [-22, -20.6, -106], [-24.6, -20.5, -106]],
  },
  chasm: {
    fen: [[-57.6, -29, -100.4], [-58.2, -29, -97], [-59.4, -29.1, -94.4], [-70, -29.8, -93.6], [-81, -31.2, -99], [-85.6, -32.4, -111], [-84.6, -33, -119], [-78.6, -33, -122.2], [-70.4, -33, -125.6], [-57, -29.3, -129], [-53, -29.2, -130.4]],
    bristle: [[-64, -29, -100.4], [-64.8, -29.2, -97], [-65.4, -29.3, -96.4], [-70, -29.8, -93.6], [-81, -31.2, -99], [-85.6, -32.4, -111], [-84.6, -33, -119], [-78.6, -33, -122.2], [-70.4, -33, -125.6], [-57, -29.3, -129], [-53, -29.2, -130.4]],
    onyx: [[-52, -29.1, -106], [-52, -29.1, -111.6], [-52, -29.1, -121.4], [-53, -29.2, -130.4]],
    rune: [[-52, -27, -108], [-52, -26, -118], [-53, -28, -130]],
  },
  relic: {
    fen: [[7.2, -33, -165.8], [8, -32.9, -169], [8.31, -32.29, -171], [7.7, -31.55, -173.2], [5.6, -30.25, -175.1], [3.2, -29.18, -175.64], [-0.8, -28, -174.6], [-3.4, -28, -174]],
    bristle: [[-15.2, -33, -165.8], [-16, -32.9, -169], [-16.31, -32.29, -171], [-15.7, -31.55, -173.2], [-13.6, -30.25, -175.1], [-11.2, -29.18, -175.64], [-7.2, -28, -174.6], [-4.6, -28, -174]],
    onyx: [[-4, -33, -167.2], [-4, -28, -170], [-4, -28, -173.4]],
    rune: [[-4, -26, -163], [-4, -26.6, -168.6], [-4, -26.8, -173.4]],
  },
  arena: {
    fen: [[-69.6, -32, -202.6], [-72, -32.1, -203.4], [-75, -32.3, -204], [-76, -32, -198.6], [-76, -32, -196.4]],
    bristle: [[-42.4, -32, -203], [-41, -32, -204]],
    onyx: [[-39.8, -32, -196], [-36.8, -25.6, -196], [-34.6, -25.6, -196]],
    rune: [[-52, -26, -190], [-52, -20, -195], [-52, -18.6, -196]],
  },
};

export type Who = 'human' | 'companion' | 'any';
export interface InteractDef {
  id: string; region: RegionId; p: V3; yaw?: number; r: number; who: Who; label: string;
  /** Only for these companions (when controlled). */
  only?: CompanionId[];
  /** All of these flags must be set / unset for the prompt to appear. */
  need?: Flag[]; not?: Flag[];
  /** Flags set when completed. */
  set?: Flag[];
  /** Seconds the action takes, and the animation used by human / animal. */
  time?: number; anim?: string;
  prop?: string; part?: string; motion?: 'pull' | 'spin';
  /** Sound of the action, when it is not the usual one for its motion. */
  sfx?: string;
  /** The part that moves belongs to another entry; and it goes back by itself afterwards. */
  mech?: string; spring?: boolean;
  /** How it is worked, when that is not told by the prop; around which point; or a fixed spot [x, z, heading] with something to put a hand on. */
  work?: string; at?: V3; stand?: [number, number, number]; touch?: V3;
  /** Scripted behaviour handled in quest logic. */
  script?: string;
  /** Hint shown when the wrong partner stands here. */
  wrong?: string;
}
const I = (d: InteractDef): InteractDef => d;
export const INTERACTS: InteractDef[] = [
  // Stonehaven
  I({ id: 'elder', region: 'stonehaven', p: [3.2, 0, 57.5], yaw: 200, r: 2.4, who: 'human', label: 'Speak with Elder Maren', script: 'talk_elder', wrong: 'Maren wants to speak with your partner' }),
  I({ id: 'merchant', region: 'stonehaven', p: [16.2, 0, 67], yaw: 250, r: 2.4, who: 'human', label: 'Speak with Tobin, supplies', script: 'talk_merchant' }),
  I({ id: 'smith', region: 'stonehaven', p: [20.04, 0, 48.7], yaw: 288, r: 2.4, who: 'human', label: 'Speak with Hesta at the forge', script: 'talk_smith' }),
  I({ id: 'miner_home', region: 'stonehaven', p: [-9.5, 0, 71], yaw: 120, r: 2.2, who: 'human', label: 'Speak with Joss', need: ['joss_home'], script: 'talk_joss_home' }),
  I({ id: 'rest_shelter', region: 'stonehaven', p: [-14, 0, 86], r: 2.4, who: 'any', label: 'Rest at the companion shelter', script: 'rest' }),
  I({ id: 'notice', region: 'stonehaven', p: [-4.6, 0, 50], yaw: 0, r: 1.8, who: 'human', label: 'Read the notice board', script: 'read:notice', prop: 'notice_board' }),
  // Entrance
  I({ id: 'gate1_release', region: 'entrance', p: [3.1, -3, -13.4], yaw: -90, r: 1.7, who: 'companion', label: 'Release the counterweight', not: ['gate1_open'], set: ['gate1_open'], time: 1.6, anim: 'interact', prop: 'winch', part: 'winch_wheel', motion: 'spin' }),
  // Upper Works
  I({ id: 'clue_claws', region: 'upper_works', p: [9.5, -6, -48.6], r: 1.9, who: 'any', label: 'Examine the claw marks', not: ['clue_claws'], set: ['clue_claws'], script: 'read:claws', prop: 'claw_marks', yaw: 0 }),
  I({ id: 'clue_note', region: 'upper_works', p: [-27.4, -6, -34.6], r: 1.8, who: 'human', label: "Read the foreman's ledger", not: ['clue_note'], set: ['clue_note'], script: 'read:ledger' }),
  // Collapsed tunnel
  I({ id: 'gate2_release', region: 'collapsed', p: [47.2, -8.1, -42.8], yaw: 200, r: 1.7, who: 'companion', label: 'Drag the lever down', not: ['gate2_open'], set: ['gate2_open'], time: 1.4, anim: 'interact', prop: 'lever', part: 'lever_handle', motion: 'pull' }),
  // Camp
  I({ id: 'camp_journal', region: 'camp', p: [58.6, -10, -47.4], r: 1.7, who: 'human', label: "Read Joss's journal", not: ['camp_journal'], set: ['camp_journal'], script: 'read:journal' }),
  I({ id: 'survivor', region: 'camp', p: [70.2, -10, -64.4], yaw: 0, r: 2.2, who: 'companion', label: 'Comfort the survivor', work: 'joss', at: [70.2, -10, -65.5], not: ['miner_found'], script: 'find_miner', time: 1.8, anim: 'nuzzle' }),
  I({ id: 'aid_miner', region: 'camp', p: [70.2, -10, -64.6], r: 2.3, who: 'human', label: 'Tend to Joss', work: 'joss', at: [70.2, -10, -65.5], need: ['miner_found'], not: ['miner_rescued'], script: 'aid_miner', time: 3, anim: 'kneel_aid', wrong: 'Joss needs hands, not paws' }),
  I({ id: 'gate3_lever', region: 'camp', p: [62.8, -10, -41], yaw: 180, r: 1.8, who: 'any', label: 'Raise the return gate', need: ['miner_rescued'], not: ['return_open'], set: ['return_open'], time: 1.2, anim: 'lever', prop: 'lever', part: 'lever_handle', motion: 'pull' }),
  // Waterworks: companion, adventurer, companion, adventurer
  I({ id: 'ww_pin', region: 'waterworks', p: [-4, -20, -125], yaw: 0, r: 1.8, who: 'companion', label: 'Free the locking pin', not: ['ww_pin'], set: ['ww_pin'], time: 1.6, anim: 'interact', prop: 'pressure_drum', part: 'pressure_drum_plate', motion: 'pull' }),
  I({ id: 'ww_crank', region: 'waterworks', p: [-4.4, -26, -112.4], yaw: 0, r: 1.9, who: 'human', label: 'Turn the sluice capstan', not: ['ww_flow'], script: 'ww_crank', time: 3.2, anim: 'crank', prop: 'crank_wheel', part: 'crank_wheel_rotor', motion: 'spin', wrong: 'The capstan needs human hands' }),
  I({ id: 'ww_brake', region: 'waterworks', p: [-25.96, -20.72, -106], yaw: 90, r: 2.1, who: 'companion', label: 'Release the wheel brake', need: ['ww_flow'], not: ['ww_brake'], set: ['ww_brake'], time: 1.6, anim: 'interact', prop: 'perch_lever', part: 'perch_lever_arm', motion: 'pull' }),
  I({ id: 'ww_lever', region: 'waterworks', p: [-15.6, -26, -101.4], yaw: 90, r: 1.8, who: 'human', label: 'Engage the great gears', not: ['ww_power'], script: 'ww_lever', time: 1.6, anim: 'lever', prop: 'lever', part: 'lever_handle', motion: 'pull', wrong: 'The gear lever needs human hands' }),
  // Lift
  I({ id: 'lift_start', region: 'lift', p: [-32.4, -28, -63.4], yaw: 250, r: 1.9, who: 'human', label: 'Reactivate the lift', need: ['ww_power'], not: ['lift_on'], set: ['lift_on'], time: 1.6, anim: 'lever', prop: 'lever', part: 'lever_handle', motion: 'pull', spring: true }),
  I({ id: 'lift_dead', region: 'lift', p: [-32.4, -28, -63.4], r: 1.9, who: 'human', label: 'Examine the lift controls', not: ['ww_power'], script: 'read:lift' }),
  I({ id: 'lift_ride', region: 'lift', p: [-36.4, -28, -63.6], r: 1.7, who: 'any', label: 'Ride the lift', need: ['lift_on'], script: 'lift_ride' }),
  I({ id: 'lift_call_top', region: 'lift', p: [-34.6, -6, -57.6], yaw: 200, r: 1.7, who: 'any', label: 'Call the lift', need: ['lift_on'], script: 'lift_call_top', time: 1.3, anim: 'lever', prop: 'lever', part: 'lever_handle', motion: 'pull', spring: true }),
  I({ id: 'lift_call_bottom', region: 'lift', p: [-32.4, -28, -63.4], yaw: 250, r: 1.9, who: 'any', label: 'Call the lift', need: ['lift_on'], script: 'lift_call_bottom', time: 1.3, anim: 'lever', work: 'lever', mech: 'lift_start', motion: 'pull', spring: true }),
  // The guarded vault
  I({ id: 'vault_locked', region: 'lift', p: [-68.3, -28.5, -79.5], r: 2.2, who: 'any', label: 'Try the gate', not: ['vault_open', 'vault_key'], script: 'vault_locked' }),
  I({ id: 'vault_unlock', region: 'lift', p: [-68.3, -28.5, -79.5], r: 2.4, who: 'human', label: 'Unlock the vault', need: ['vault_key'], not: ['vault_open'], set: ['vault_open'], script: 'vault_unlock', time: 1.3, anim: 'interact', sfx: 'vault_locked', stand: [-68.5, -79.5, -90], touch: [-69.2, -27.34, -79.6], wrong: 'The key needs human hands' }),
  I({ id: 'vault_chest', region: 'lift', p: [-76.2, -28.5, -79.5], yaw: 90, r: 2.2, who: 'human', label: 'Open the chest', need: ['vault_open'], not: ['vault_looted'], set: ['vault_looted'], script: 'vault_chest', time: 1.7, anim: 'interact', prop: 'vault_chest', part: 'vault_chest_lid', motion: 'pull', sfx: 'chest_open', wrong: 'The lid needs human hands' }),
  // Chasm
  I({ id: 'chasm_mech', region: 'chasm', p: [-54.6, -29.2, -132.2], yaw: 30, r: 1.9, who: 'companion', label: 'Wake the bridge mechanism', not: ['chasm_bridge'], set: ['chasm_bridge'], time: 1.8, anim: 'interact', prop: 'conduit', part: 'conduit_drum', motion: 'spin' }),
  // Workshop
  I({ id: 'relic', region: 'workshop', p: [-4, -28, -174.6], r: 1.8, who: 'companion', label: 'Take the relic', work: 'pedestal', not: ['relic_taken'], set: ['relic_taken'], script: 'take_relic', time: 0.9, anim: 'interact' }),
  I({ id: 'relic_install', region: 'workshop', p: [-4, -33, -155.2], r: 2.6, who: 'human', label: 'Set the relic in the machine', need: ['relic_taken'], not: ['warden_gate'], script: 'install_relic', time: 2.4, anim: 'interact', stand: [-4, -156.55, 180], wrong: 'Your partner must set the relic' }),
  I({ id: 'machine_look', region: 'workshop', p: [-4, -33, -155.2], r: 2.6, who: 'human', label: 'Study the machine', not: ['relic_taken', 'machine_seen'], set: ['machine_seen'], script: 'read:machine' }),
  I({ id: 'tablet_1', region: 'workshop', p: [7, -33, -149.8], yaw: 200, r: 1.8, who: 'human', label: 'Read the tablet', script: 'read:tablet1', prop: 'tablet' }),
  I({ id: 'tablet_2', region: 'workshop', p: [-13.6, -33, -160.6], yaw: 90, r: 1.8, who: 'human', label: 'Read the tablet', script: 'read:tablet2', prop: 'tablet' }),
  I({ id: 'hidden_switch', region: 'workshop', p: [-12.4, -33, -148.4], yaw: 180, r: 1.8, who: 'any', label: 'Press the lit glyph', need: ['warden_gate'], not: ['ws_hidden'], set: ['ws_hidden'], time: 1, anim: 'interact', prop: 'pedestal', motion: 'pull', sfx: 'rune_note' }),
  // Arena conduits: only the one your companion can reach is ever offered
  I({ id: 'conduit_fen', region: 'warden', p: [-76.6, -32, -195.6], yaw: 90, r: 1.9, who: 'companion', only: ['fen'], label: 'Trigger the conduit', wrong: '{c} must trigger the conduit', script: 'conduit', time: 1, anim: 'interact', prop: 'conduit', part: 'conduit_drum', motion: 'spin' }),
  I({ id: 'conduit_onyx', region: 'warden', p: [-33.6, -25.6, -196], yaw: -90, r: 1.9, who: 'companion', only: ['onyx'], label: 'Trigger the conduit', wrong: '{c} must trigger the conduit', script: 'conduit', time: 1, anim: 'interact', prop: 'conduit', part: 'conduit_drum', motion: 'spin' }),
  I({ id: 'conduit_bristle', region: 'warden', p: [-41, -32, -205.4], yaw: 30, r: 2, who: 'companion', only: ['bristle'], label: 'Trigger the conduit', need: ['dug_arena_b'], wrong: '{c} must trigger the conduit', script: 'conduit', time: 1, anim: 'interact', prop: 'conduit', part: 'conduit_drum', motion: 'spin' }),
  I({ id: 'conduit_rune', region: 'warden', p: [-52, -19.2, -196], yaw: 0, r: 2.6, who: 'companion', only: ['rune'], label: 'Trigger the conduit', wrong: '{c} must trigger the conduit', script: 'conduit', time: 1, anim: 'interact' }),
];

export interface Waylight { id: string; name: string; region: RegionId; p: V3; yaw: number; /** Lit from the start or by flag. */ need?: Flag }
export const WAYLIGHTS: Waylight[] = [
  { id: 'wl_village', name: 'Stonehaven', region: 'stonehaven', p: [-7, 0, 74], yaw: 180 },
  { id: 'wl_entrance', name: 'Mine Entrance', region: 'entrance', p: [-3.4, -3, -17.6], yaw: 60 },
  { id: 'wl_camp', name: 'Lost Mining Camp', region: 'camp', p: [54.4, -10, -44.6], yaw: 90, need: 'camp_secured' },
  { id: 'wl_water', name: 'Ancient Waterworks', region: 'waterworks', p: [8.6, -23, -101], yaw: -90 },
  { id: 'wl_lift', name: 'Old Lift Station', region: 'lift', p: [-44.6, -28, -63], yaw: 90 },
  { id: 'wl_chasm', name: "Pilgrims' Ledge", region: 'chasm', p: [-45, -30.6, -157.6], yaw: 180 },
  { id: 'wl_warden', name: "Warden's Threshold", region: 'warden', p: [-54, -31, -165.5], yaw: 60 },
];

export type EnemyKind = 'skitterer' | 'stalker' | 'crawler' | 'goblin' | 'raider' | 'orc' | 'thornshot' | 'pothelm' | 'warbraid' | 'skullmother' | 'champion' | 'longbow';
export interface Spawn { id: string; kind: EnemyKind; p: V3; yaw?: number; group: string; /** Only present while these flags hold. */ need?: Flag[]; not?: Flag[]; hidden?: boolean; once?: boolean; /** Which of its kind's looks it wears. */ guise?: number }
const sp = (id: string, kind: EnemyKind, p: V3, group: string, o: Partial<Spawn> = {}): Spawn => ({ id, kind, p, group, ...o });
export const SPAWNS: Spawn[] = [
  sp('uw1', 'skitterer', [5.4, -6, -33.4], 'uw_a'),
  sp('uw2', 'skitterer', [-9, -6, -41], 'uw_b', { hidden: true }), sp('uw3', 'skitterer', [-6, -6, -44], 'uw_b', { hidden: true }),
  sp('uw4', 'skitterer', [-25, -6, -31], 'uw_c'), sp('uw5', 'skitterer', [26, -6, -29], 'uw_d', { hidden: true }),
  sp('ct1', 'skitterer', [37, -7.6, -33.6], 'ct_a'), sp('ct2', 'skitterer', [42, -8, -35.6], 'ct_a'),
  // ambush once the survivor has been found
  sp('camp1', 'stalker', [52.4, -10, -51], 'ambush', { need: ['ambush'], not: ['camp_secured'], once: true }),
  sp('camp2', 'skitterer', [56, -10, -41.4], 'ambush', { need: ['ambush'], not: ['camp_secured'], once: true }),
  sp('camp3', 'skitterer', [64, -10, -41], 'ambush', { need: ['ambush'], not: ['camp_secured'], once: true }),
  sp('gr1', 'crawler', [47, -19, -93], 'gr_a'), sp('gr2', 'skitterer', [36, -19, -95], 'gr_b'), sp('gr3', 'skitterer', [38, -19, -97.4], 'gr_b'),
  sp('gr4', 'crawler', [61, -14.6, -87.6], 'gr_c'), sp('gr5', 'stalker', [42.6, -14.8, -67], 'gr_d', { hidden: true }),
  sp('ww1', 'stalker', [2, -26, -97], 'ww_a', { hidden: true }), sp('ww2', 'skitterer', [-12.4, -26, -107.6], 'ww_b'), sp('ww3', 'skitterer', [-13.6, -26, -94.6], 'ww_b'),
  sp('li1', 'stalker', [-41.6, -28, -70.6], 'li_a', { hidden: true }),
  sp('ch1', 'skitterer', [-49, -29.2, -126.6], 'ch_a', { need: ['chasm_bridge'] }), sp('ch2', 'skitterer', [-55, -29.2, -134], 'ch_a', { need: ['chasm_bridge'] }),
  sp('ch3', 'stalker', [-58, -30.6, -155], 'ch_b', { hidden: true }), sp('ch4', 'crawler', [-40, -35.5, -140], 'ch_c'),
  sp('wk1', 'crawler', [0, -33, -162.6], 'wk_a'), sp('wk2', 'stalker', [-10.8, -33, -163], 'wk_b', { hidden: true }),
  sp('wk3', 'skitterer', [2, -33, -151], 'wk_c'),
  // two guards at the vault gate, for good once beaten
  sp('or1', 'orc', [-65.6, -28.5, -77], 'vault', { yaw: 90, once: true }), sp('or2', 'orc', [-65.6, -28.5, -82], 'vault', { yaw: 90, once: true, guise: 1 }),
  // goblins keep apart from the others, where there is rock to squat behind, and seldom come alone
  sp('go1', 'goblin', [12, -6, -41], 'uw_e'), sp('go11', 'goblin', [16.4, -6, -37.8], 'uw_e'), sp('go2', 'goblin', [-16.5, -6, -35], 'uw_f'),
  sp('go3', 'goblin', [52, -19, -100.5], 'gr_e'), sp('go4', 'thornshot', [40, -19, -87], 'gr_e'), sp('go12', 'goblin', [44.5, -19, -90.2], 'gr_e'),
  sp('go5', 'goblin', [-6, -26, -108.5], 'ww_c'), sp('go13', 'goblin', [-1.4, -26, -112.2], 'ww_c'), sp('go6', 'goblin', [-35.5, -28, -70.5], 'li_b', { hidden: true }),
  sp('go7', 'goblin', [-57, -29.1, -128], 'ch_a', { need: ['chasm_bridge'] }), sp('go8', 'goblin', [-63, -30.6, -157], 'ch_e', { hidden: true }), sp('go14', 'thornshot', [-61.6, -30.6, -152.7], 'ch_e', { hidden: true }),
  sp('go9', 'goblin', [-10, -33, -159], 'wk_d'), sp('go10', 'thornshot', [3.5, -33, -159], 'wk_d'), sp('go15', 'goblin', [-5.7, -33, -162.3], 'wk_d'),
  // raiders go ahead of the archers, and the big rooms are fuller for them
  sp('ra1', 'raider', [-6, -6, -29.5], 'uw_g'), sp('ra2', 'pothelm', [17, -6, -47.4], 'uw_h'), sp('uw6', 'skitterer', [14.5, -6, -22.5], 'uw_i'), sp('uw7', 'skitterer', [-20.6, -6, -45.4], 'uw_f', { hidden: true }),
  sp('ra3', 'raider', [53.3, -19, -84.6], 'gr_f'), sp('ra4', 'raider', [62.2, -19, -95.4], 'gr_g'), sp('ra5', 'pothelm', [56.6, -19.3, -107.4], 'gr_g'), sp('gr6', 'skitterer', [41.6, -19, -108.8], 'gr_b'),
  sp('ra6', 'pothelm', [8.6, -26, -114.4], 'ww_d'), sp('ra7', 'raider', [-11.2, -26, -113.6], 'ww_c'), sp('ww4', 'skitterer', [-4.6, -25.4, -92.4], 'ww_b'),
  sp('ra8', 'raider', [-40.4, -28.2, -79.2], 'li_c'), sp('ra9', 'raider', [-30.6, -28, -73.6], 'li_c'),
  sp('ra10', 'raider', [-52.1, -29, -111.6], 'ch_f'), sp('ra11', 'raider', [-44.4, -29, -103.4], 'ch_f'), sp('ch5', 'skitterer', [-53.2, -30, -145.4], 'ch_b'), sp('ch6', 'skitterer', [-41.2, -29, -109], 'ch_f'),
  sp('ra12', 'pothelm', [-6.3, -33, -149], 'wk_c'), sp('wk4', 'skitterer', [-16.8, -33, -157.3], 'wk_b'),
  // the women of the orc clan: one of each, in the middle of things, and gone for good once beaten
  sp('wb1', 'warbraid', [-58.5, -29.1, -131.5], 'ch_a', { need: ['chasm_bridge'], once: true, yaw: 0 }), sp('sm1', 'skullmother', [-3, -26, -101], 'ww_e', { once: true, yaw: 40 }), sp('pc1', 'champion', [5.4, -33, -163.4], 'wk_e', { once: true, yaw: 0 }),
  // half as many goblins again, each where others of them are within a whistle
  sp('go16', 'goblin', [-12.1, -6, -26.9], 'uw_g'), sp('ra13', 'raider', [20, -6, -44], 'uw_h'), sp('go17', 'goblin', [10.4, -6, -26.2], 'uw_i'),
  sp('ra14', 'raider', [58, -17.3, -100], 'gr_e'), sp('go18', 'goblin', [36.9, -18.77, -100.6], 'gr_h'), sp('go19', 'goblin', [50, -18.9, -107], 'gr_h'),
  sp('ra15', 'raider', [3, -25.9, -115.8], 'ww_c'), sp('go20', 'goblin', [-18, -25.9, -112], 'ww_c'), sp('go21', 'thornshot', [3.6, -25.9, -104], 'ww_d'), sp('go22', 'goblin', [-44.7, -28.4, -82.4], 'li_c'),
  sp('ra16', 'pothelm', [-47.1, -29.2, -130.9], 'ch_a', { need: ['chasm_bridge'] }), sp('go23', 'goblin', [-50, -30.5, -157], 'ch_e'), sp('go24', 'goblin', [-9, -32.9, -153], 'wk_d'), sp('ra17', 'raider', [2.6, -32.9, -155.6], 'wk_d'),
  // the orcs of the deep go in pairs: one who holds the front and one who comes from behind, or who stands far off with a bow as tall as a man
  sp('or3', 'orc', [55.7, -19, -94], 'gr_o', { once: true, yaw: 0 }), sp('lb1', 'longbow', [63.6, -14.5, -85.2], 'gr_o', { once: true, yaw: 220 }),
  sp('or4', 'orc', [-6.9, -25.9, -97.9], 'ww_e', { once: true, yaw: 40, guise: 1 }), sp('lb2', 'longbow', [-18.6, -25.9, -100], 'ww_e', { once: true, yaw: 90 }),
  sp('or5', 'orc', [-57, -30.46, -153], 'ch_o', { once: true, yaw: 20 }), sp('lb3', 'longbow', [-60, -30.4, -150.7], 'ch_o', { once: true, yaw: 20 }),
  sp('or6', 'orc', [-1, -33, -166], 'wk_e', { once: true, yaw: 0, guise: 1 }), sp('lb4', 'longbow', [-14.5, -32.9, -162.9], 'wk_e', { once: true, yaw: 45 }),
];
/** One wave of an ambush: who comes, in this order, and what the adventurer has to say to it. */
export interface WaveDef { who: EnemyKind[]; bark?: string; need?: Flag[] }
/** More of them, once `fell` of a room's own creatures have been beaten while somebody is inside `box`. */
export interface AmbushDef { id: string; box: [number, number, number, number, number, number]; groups: string[]; fell: number; need?: Flag[]; not?: Flag[]; waves: WaveDef[] }
export const AMBUSHES: AmbushDef[] = [
  { id: 'amb_upper', box: [-33, -8, -52, 31, 1, -18], groups: ['uw_a', 'uw_b', 'uw_c', 'uw_d', 'uw_e', 'uw_f', 'uw_g', 'uw_h', 'uw_i'], fell: 5, waves: [{ who: ['skitterer', 'skitterer', 'skitterer', 'raider', 'skitterer'], bark: 'amb_roof' }, { who: ['orc', 'raider', 'goblin', 'goblin'], bark: 'amb_pair' }] },
  { id: 'amb_grotto', box: [26, -21, -112, 69, -13, -81], groups: ['gr_a', 'gr_b', 'gr_c', 'gr_d', 'gr_e', 'gr_f', 'gr_g', 'gr_h', 'gr_o'], fell: 6, waves: [{ who: ['raider', 'skitterer', 'pothelm', 'skitterer', 'goblin', 'goblin'], bark: 'amb_raid' }, { who: ['orc', 'longbow', 'raider', 'skitterer', 'thornshot'], bark: 'amb_pair' }] },
  { id: 'amb_water', box: [-28, -28, -126, 11, -22, -90], groups: ['ww_a', 'ww_b', 'ww_c', 'ww_d', 'ww_e'], fell: 4, waves: [{ who: ['raider', 'pothelm', 'stalker', 'raider', 'goblin'], bark: 'amb_raid' }, { who: ['orc', 'orc', 'longbow', 'goblin'], bark: 'amb_pair' }] },
  { id: 'amb_chasm', box: [-70, -33, -161, -35, -26, -141], groups: ['ch_a', 'ch_b', 'ch_c', 'ch_e', 'ch_o'], fell: 3, waves: [{ who: ['skitterer', 'skitterer', 'raider', 'skitterer', 'skitterer', 'pothelm'], bark: 'amb_roof' }, { who: ['raider', 'skullmother', 'orc', 'pothelm', 'goblin'], bark: 'amb_third' }, { who: ['orc', 'longbow', 'longbow', 'raider', 'thornshot'], bark: 'amb_pair' }] },
  { id: 'amb_work', box: [-20, -35, -170, 10, -29, -146], groups: ['wk_a', 'wk_b', 'wk_c', 'wk_d', 'wk_e'], fell: 4, waves: [{ who: ['raider', 'skitterer', 'thornshot', 'skitterer', 'raider', 'goblin', 'skitterer'], bark: 'amb_raid' }, { who: ['orc', 'longbow', 'pothelm', 'raider', 'goblin'], bark: 'amb_pair' }] },
  // the old machine wakes, and everything that heard it comes to see
  { id: 'amb_machine', box: [-20, -35, -170, 10, -29, -146], groups: [], fell: 0, need: ['warden_gate'], not: ['warden_dead'], waves: [{ who: ['pothelm', 'orc', 'warbraid', 'raider'], bark: 'amb_machine' }, { who: ['skullmother', 'orc', 'longbow', 'goblin', 'goblin'], bark: 'amb_pair' }] },
];

export interface Pickup { id: string; p: V3; item: string; n: number; prop?: string; region: RegionId; unique?: boolean; secret?: boolean }
const pk = (id: string, region: RegionId, p: V3, item: string, n: number, prop?: string, o: Partial<Pickup> = {}): Pickup => ({ id: `got_${id}`, region, p, item, n, prop, unique: true, ...o });
export const PICKUPS: Pickup[] = [
  pk('uw_draught', 'upper_works', [-28.6, -6, -31.4], 'draught', 1),
  pk('uw_ledge', 'upper_works', [-16.6, -2.9, -48.8], 'ironwood', 2, undefined, { secret: true }),
  pk('uw_tools', 'upper_works', [27.6, -6, -31.6], 'ore', 3),
  pk('uw_shard', 'upper_works', [-15.4, -2.9, -47.4], 'lore_tag', 1),
  pk('ct_ore', 'collapsed', [39.4, -7.8, -34.6], 'ore', 2),
  pk('camp_draught', 'camp', [68, -10, -47.6], 'draught', 2),
  pk('camp_ore', 'camp', [53.6, -10, -52.4], 'ore', 2),
  pk('gr_crystal1', 'grotto', [54, -19, -94], 'glowquartz', 2),
  pk('gr_crystal2', 'grotto', [38.6, -19, -88.4], 'glowquartz', 2),
  pk('gr_ledge', 'grotto', [63.4, -14.6, -86], 'glowquartz', 3),
  pk('gr_cap', 'grotto', [62.6, -19, -104], 'draught', 1),
  pk('gr_alcove', 'grotto', [24.6, -19, -86.6], 'relic_moon', 1, 'relic_shard', { secret: true }),
  pk('den_gift', 'den', [26, -17, -73.4], 'den_token', 1, 'relic_shard', { secret: true }),
  pk('den_ore', 'den', [30.4, -17, -72.6], 'ore', 3),
  pk('ww_draught', 'waterworks', [6, -26, -95], 'draught', 1),
  pk('ww_bronze', 'waterworks', [-16.4, -26, -115], 'bronze', 2),
  pk('li_ore', 'lift', [-44.8, -28, -71.6], 'ore', 2),
  pk('ch_low', 'chasm', [-41.6, -35.5, -142.4], 'relic_sun', 1, 'relic_shard', { secret: true }),
  pk('ch_draught', 'chasm', [-64.3, -30.4, -155.9], 'draught', 2),
  pk('ch_balcony', 'chasm', [-32, -22, -122], 'relic_star', 1, 'relic_shard', { secret: true }),
  pk('wk_bronze', 'workshop', [6.6, -33, -163], 'bronze', 3),
  pk('wk_quartz', 'workshop', [-14.4, -33, -152.4], 'glowquartz', 3),
];

/** Volumes that set flags or start scenes when the listed actor enters. */
export interface Trigger { id: string; box: [number, number, number, number, number, number]; who: Who | 'both'; need?: Flag[]; not?: Flag[]; set?: Flag[]; script?: string }
export const TRIGGERS: Trigger[] = [
  { id: 't_mines', box: [-4, -3, 12, 4, 4, 24], who: 'human', set: ['entered_mines'], not: ['entered_mines'], script: 'enter_mines' },
  { id: 't_hall', box: [-9, -3, -7, 9, 4, 5.5], who: 'human', set: ['seen_hall'], not: ['seen_hall'], script: 'seen_hall' },
  { id: 't_upper', box: [-19, -8, -51, 19, 4, -26], who: 'human', set: ['seen_upper'], not: ['seen_upper'], script: 'seen_upper' },
  { id: 't_collapse', box: [26, -8, -48, 36, 2, -40], who: 'human', set: ['seen_collapse'], not: ['seen_collapse'], script: 'seen_collapse' },
  { id: 't_camp', box: [50, -12, -57, 72, -2, -39], who: 'any', set: ['seen_camp'], not: ['seen_camp'], script: 'seen_camp' },
  { id: 't_grotto', box: [26, -21, -111, 68, -4, -82], who: 'human', set: ['seen_grotto'], not: ['seen_grotto'], script: 'seen_grotto' },
  { id: 't_water', box: [-19, -27, -117, 11, -12, -91], who: 'human', set: ['seen_water'], not: ['seen_water'], script: 'seen_water' },
  { id: 't_lift', box: [-47, -29, -75, -29, -18, -58], who: 'human', set: ['seen_lift'], not: ['seen_lift'], script: 'seen_lift' },
  { id: 't_vault', box: [-52, -30, -86.5, -46.6, -24, -79], who: 'human', set: ['seen_vault'], not: ['seen_vault', 'vault_key'], script: 'seen_vault' },
  { id: 't_chasm', box: [-67, -31, -110, -37, -18, -97], who: 'human', set: ['seen_chasm'], not: ['seen_chasm'], script: 'seen_chasm' },
  { id: 't_crossed', box: [-69, -33, -163, -35, -24, -151], who: 'human', set: ['chasm_crossed'], not: ['chasm_crossed'], script: 'chasm_crossed' },
  { id: 't_workshop', box: [-17, -35, -169, 9, -20, -147], who: 'human', set: ['seen_workshop'], not: ['seen_workshop'], script: 'seen_workshop' },
  { id: 't_arena', box: [-70, -34, -208, -34, -14, -181], who: 'human', need: ['warden_gate'], not: ['warden_dead'], script: 'start_boss' },
  { id: 't_seal', box: [-60, -35, -244, -44, -22, -233], who: 'both', need: ['warden_dead'], not: ['seal_seen'], set: ['seal_seen'], script: 'seal_awakens' },
  { id: 't_home', box: [-40, -4, 30, 40, 12, 96], who: 'human', need: ['seal_seen'], not: ['returned'], set: ['returned'], script: 'returned' },
];

/** Gaps people hop on their own when AI-controlled: [from, to]. Also bidirectional for the player. */
export const JUMP_LINKS: { a: V3; b: V3 }[] = [
  { a: [0, -1.05, 13.0], b: [0, -1.3, 10.9] },
  { a: [-52, -29.35, -142.3], b: [-52, -29.95, -145.4] },
];

/** Ledges over a drop that a person with patience could hop along, past a crossing that is meant for a partner: [min, max]. */
export const NO_FOOTING: [number, number, number, number, number, number][] = [[-49.2, -46, -121.5, -36, -12, -111], /* under the balcony */ [-36, -46, -121.5, -34, -23.5, -111]];

export const LIFT = { x: -38, z: -62, bottom: -28, top: -6, half: 2.2, speed: 2.6 };
export const ARENA = { c: [-52, -32, -196] as V3, r: 19.5 };
export const SPAWN_POINT: V3 = [-3, 0, 80];

/** Falling below this height in a region counts as an environmental fall. */
export const FALL_LIMITS: { box: [number, number, number, number]; y: number; /** Washed out rather than hurt. */ soft?: boolean }[] = [
  { box: [-11.6, -121, -6.4, -86], y: -27.3, soft: true },
  { box: [-90, -170, -26, -90], y: -39 },
  { box: [-90, 20, 100, 130], y: -14 },
  { box: [-41, -65, -35, -59], y: -31 },
];
