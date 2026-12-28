/** One tick of player intent, independent of device. Booleans marked "press" are true for a single tick. */
export interface PlayerInput {
  /** Stick space: x right, y forward. */
  mx: number; my: number;
  camYaw: number; camPitch: number;
  /** Where the camera stands, when what is in the middle of the screen is what the player means; null for everyone else. */
  eye: { x: number; y: number; z: number } | null;
  /** A mouse is steadier than a thumb: how far off a shot may be and still find its mark (radians). */
  help: number; lightHeld: boolean;
  sprint: boolean; guard: boolean; jumpHeld: boolean; dodgeHeld: boolean; crouch: boolean;
  light: boolean; heavy: boolean; dodge: boolean; jump: boolean; interact: boolean; switch: boolean;
  /** Tap and long-press of the companion command. */
  command: boolean; recall: boolean;
  heal: boolean; lock: boolean; ability: boolean; lantern: boolean; signature: boolean; skip: boolean;
}
export const emptyInput = (): PlayerInput => ({ mx: 0, my: 0, camYaw: Math.PI, camPitch: 0, eye: null, help: 0.012, lightHeld: false, sprint: false, guard: false, jumpHeld: false, dodgeHeld: false, crouch: false, light: false, heavy: false, dodge: false, jump: false, interact: false, switch: false, command: false, recall: false, heal: false, lock: false, ability: false, lantern: false, signature: false, skip: false });
