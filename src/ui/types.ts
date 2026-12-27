import type { Action, Device, KeyMap, NavEvent, PadMap, PadStyle } from '../input/actions.ts';
import type { Settings } from '../app/settings.ts';
import type { SaveData } from '../sim/save.ts';
import type { SimEvent } from '../sim/events.ts';
import type { Sim } from '../sim/sim.ts';
import type { HeroId } from '../world/entities.ts';

/** `play` is the running game with the HUD; everything else pauses the simulation except `dialogue`-style overlays handled inside `play`. */
export type Screen = 'boot' | 'title' | 'slots-new' | 'slots-load' | 'select' | 'loading' | 'play' | 'pause' | 'settings' | 'inventory' | 'journal' | 'map' | 'shop' | 'doc' | 'summary' | 'credits' | 'padlost';
export interface SlotInfo { slot: number; data: SaveData | null; /** Set when the slot holds something unreadable. */ error?: string }
export interface NumberTag { x: number; y: number; z: number; text: string; kind: string; t: number }

/** What the interface may ask of the game. Implemented by src/app/game.ts. */
export interface UIHost {
  readonly settings: Settings; readonly sim: Sim | null; readonly dev: boolean; readonly device: Device; readonly padStyle: PadStyle; readonly persistent: boolean; readonly canQuit: boolean;
  /** Applies and stores changed settings. */
  applySettings(): void; resetSettings(group: 'video' | 'audio' | 'game' | 'keys' | 'pad'): void;
  slots(): SlotInfo[]; newGame(slot: number, hero: HeroId): void; loadGame(slot: number): void; deleteSlot(slot: number): void;
  /** Writes the current game to its slot. Resolves false when saving is not possible right now, with a reason. */
  save(): Promise<{ ok: boolean; reason?: string }>;
  resume(): void; toTitle(): void; lastWaylight(): void; quit(): void; setFullscreen(on: boolean): void; readonly fullscreen: boolean; readonly version: string;
  /** Expedition hall behind the character select screen. */
  hall: { focus(i: number): void; turn(radians: number): void; play(action: 'attack' | 'guard' | 'signature' | 'companion' | 'sense'): void };
  /** Starts listening for a rebind; null when cancelled. */
  rebind(a: Action, pad: boolean, done: (ok: boolean) => void): void;
  sound(id: 'move' | 'confirm' | 'back' | 'tab' | 'open' | 'close' | 'error' | 'begin'): void;
  /** World point to CSS pixels. Returns false behind the camera. */
  project(x: number, y: number, z: number, out: { x: number; y: number; d: number }): boolean;
  numbers(): readonly NumberTag[]; /** Camera heading in radians, for the compass. */ camYaw(): number;
}
/** Implemented by src/ui/ui.ts. */
export interface GameUI {
  readonly screen: Screen;
  show(s: Screen, arg?: string): void;
  /** Progress for `boot` and `loading`, 0..1. */
  progress(label: string, f: number): void;
  /** Fatal start-up problem in plain language. */
  fail(title: string, text: string): void;
  event(e: SimEvent): void; nav(n: NavEvent): void; deviceChanged(): void;
  /** Once per displayed frame. dt in seconds. */
  update(dt: number): void;
}
export type { KeyMap, PadMap };
