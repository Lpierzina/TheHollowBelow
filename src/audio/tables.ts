/** Shape of public/assets/audio/manifest.json (written by tools/audio/build.py) and what each region sounds like. */
export interface FileDef { url: string; bytes: number; kind: 'sfx' | 'bed' | 'music' | 'sting'; mark?: boolean }
export interface ShotDef { f: string; v: [number, number][]; g: number; ref: number; far: number; prio: number; cd: number; poly: number; vp: number; vg: number; send?: number; flat?: boolean }
export interface LoopDef { f: string; s: number; e: number; g: number; ref: number; far: number }
export interface BedDef { f: string; s: number; e: number; g: number }
export interface TrackDef { f: string; s: number; e: number; g: number; loop?: boolean; rest?: [number, number]; group?: string; resume?: number; sync?: string; cue?: boolean }
export interface StingDef { f: string; d: number; g: number }
export interface Manifest {
  version: number; rate: number; /** Seconds from the start of a marked file to its sync pulse. */ mark: number;
  files: Record<string, FileDef>; sfx: Record<string, ShotDef>; loops: Record<string, LoopDef>; beds: Record<string, BedDef>; music: Record<string, TrackDef>; stingers: Record<string, StingDef>;
}

export type RoomId = 'open' | 'timber' | 'cavern' | 'hall' | 'chasm' | 'none';
export interface Mood { bed: string; /** Bed trim. */ g: number; room: RoomId; /** Piece or group of pieces; '' for none. */ music: string; /** Distant events and their mean seconds apart. */ spots: [string, number][] }

const MINE: [string, number][] = [['amb_creak', 15], ['amb_drip', 14], ['amb_settle', 26], ['amb_scuttle', 38], ['amb_knock', 60]];
const WET: [string, number][] = [['amb_drip', 7], ['amb_bubble', 14], ['amb_metal', 30]];
const m = (bed: string, room: RoomId, music: string, spots: [string, number][], g = 1): Mood => ({ bed, room, music, spots, g });
export const MOODS: Record<string, Mood> = {
  stonehaven: m('bed_village', 'open', 'village', [['amb_bird', 7], ['amb_gust', 19], ['amb_owl', 48]]),
  entrance: m('bed_mine', 'timber', 'mine', [['amb_drip', 12], ['amb_creak', 18], ['amb_gust', 32]], 0.8),
  upper_works: m('bed_mine', 'timber', 'mine', MINE),
  collapsed: m('bed_mine', 'timber', 'mine', [['amb_settle', 9], ['amb_creak', 11], ['amb_drip', 18], ['amb_scuttle', 30]]),
  camp: m('bed_mine', 'timber', 'mine', [['amb_drip', 12], ['amb_creak', 20], ['amb_scuttle', 24]], 0.9),
  den: m('bed_cave', 'cavern', 'wonder', [['amb_drip', 12], ['amb_crystal', 15], ['amb_spore', 18]]),
  grotto: m('bed_cave', 'cavern', 'wonder', [['amb_crystal', 8], ['amb_drip', 9], ['amb_bubble', 18], ['amb_spore', 26]]),
  waterworks: m('bed_hall', 'hall', 'water', WET),
  lift: m('bed_hall', 'hall', 'water', [['amb_metal', 13], ['amb_drip', 12], ['amb_creak', 24]]),
  chasm: m('bed_chasm', 'chasm', 'chasm', [['amb_gust', 13], ['amb_settle', 30], ['amb_drip', 9]]),
  workshop: m('bed_hall', 'hall', 'workshop', [['amb_chime', 21], ['amb_metal', 19], ['amb_drip', 12]]),
  warden: m('bed_dread', 'hall', '', [['amb_groan', 22], ['amb_settle', 14]]),
  seal: m('bed_seal', 'chasm', 'seal', [['amb_spore', 11], ['amb_crystal', 21]]),
};
export const NOWHERE: Mood = m('', 'none', '', []);

/** Loops that belong to the ambience slider; the rest follow the effects slider. */
export const SCENERY = new Set(['water_stream', 'water_race', 'waterfall', 'waterfall_deep', 'waterfall_splash', 'campfire', 'brazier', 'lamp', 'forge', 'water_wheel', 'crystal_hum', 'seal_hum', 'wind_chasm']);
/** Shared ids that only one animal ever makes: enough to learn who is travelling with the hero. */
export const TELLS: Record<string, string> = { bite: 'fen', howl: 'fen', roar_cat: 'onyx', swipe_cat: 'onyx', slam_small: 'bristle', wing: 'rune', caw: 'rune', dive: 'rune', peck: 'rune' };
export const SPECIES = ['fen', 'onyx', 'bristle', 'rune'];
