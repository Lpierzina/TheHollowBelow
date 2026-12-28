/** Everything a player can do, independent of device. Bindings are data so both devices can be remapped. */
export const ACTIONS = ['forward', 'back', 'left', 'right', 'jump', 'dodge', 'interact', 'switch', 'light', 'heavy', 'guard', 'command', 'ability', 'sprint', 'crouch', 'lock', 'heal', 'lantern', 'map', 'journal', 'inventory', 'pause'] as const;
export type Action = (typeof ACTIONS)[number];
export const ACTION_LABEL: Record<Action, string> = {
  forward: 'Move forward', back: 'Move back', left: 'Move left', right: 'Move right', jump: 'Jump / fly up', dodge: 'Roll / fly down', interact: 'Interact / dig', switch: 'Switch character', light: 'Light attack', heavy: 'Heavy attack', guard: 'Guard and aim / companion senses',
  command: 'Companion: tap stay or follow, hold recall', ability: "Companion's call", sprint: 'Sprint', crouch: 'Crouch', lock: 'Lock on', heal: 'Drink a draught', lantern: 'Lantern', map: 'World map', journal: 'Quest journal', inventory: 'Inventory', pause: 'Pause',
};
/** KeyboardEvent.code values, or Mouse0..4, WheelUp, WheelDown. */
export type KeyMap = Record<Action, string[]>;
/** Standard gamepad button index, or -1 for unbound. */
export type PadMap = Record<Action, number>;
export const DEFAULT_KEYS: KeyMap = {
  forward: ['KeyW'], back: ['KeyS'], left: ['KeyA'], right: ['KeyD'], jump: ['Space'], dodge: ['KeyV', 'AltLeft'], interact: ['KeyE'], switch: ['Tab'], light: ['Mouse0'], heavy: ['KeyR'], guard: ['Mouse2'], command: ['KeyC'], ability: ['KeyG'],
  sprint: ['ShiftLeft'], crouch: ['KeyX'], lock: ['KeyQ', 'Mouse1'], heal: ['KeyH'], lantern: ['KeyF'], map: ['KeyM'], journal: ['KeyJ'], inventory: ['KeyI'], pause: ['Escape'],
};
/** Xbox layout: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 View, 9 Menu, 10 L3, 11 R3, 12 up, 13 down, 14 left, 15 right. */
export const DEFAULT_PAD: PadMap = { forward: -1, back: -1, left: -1, right: -1, jump: 0, dodge: 1, interact: 2, switch: 3, light: 5, heavy: 7, guard: 6, command: 4, ability: 14, sprint: 10, crouch: 15, lock: 11, heal: 12, lantern: 13, map: 8, journal: -1, inventory: -1, pause: 9 };
export type PadStyle = 'xbox' | 'playstation';
export type Device = 'keyboard' | 'gamepad';
export type NavEvent = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back' | 'prev' | 'next' | 'alt';
const KEY: Record<string, string> = { Space: 'Space', AltLeft: 'Alt', AltRight: 'Right Alt', Tab: 'Tab', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', Escape: 'Esc', Enter: 'Enter', Backspace: 'Backspace', CapsLock: 'Caps', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', WheelUp: 'Wheel up', WheelDown: 'Wheel down', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Backquote: '`' };
export const keyName = (c: string): string => KEY[c] ?? c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
const XB = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Guide'], PS = ['Cross', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'PS'];
export const padName = (i: number, s: PadStyle): string => (i < 0 ? '' : (s === 'playstation' ? PS : XB)[i] ?? `Button ${i}`);
