import { emptyInput, type PlayerInput } from '../sim/input.ts';
import { clamp } from '../sim/math.ts';
import { ACTIONS, DEFAULT_KEYS, DEFAULT_PAD, type Action, type Device, type KeyMap, type NavEvent, type PadMap, type PadStyle } from './actions.ts';

export interface InputSettings { keys: KeyMap; pad: PadMap; mouse: number; stick: number; deadzone: number; invertY: boolean; toggleSprint: boolean; toggleGuard: boolean; vibration: boolean }
export const defaultInput = (): InputSettings => ({ keys: structuredClone(DEFAULT_KEYS), pad: { ...DEFAULT_PAD }, mouse: 1, stick: 1, deadzone: 0.14, invertY: false, toggleSprint: false, toggleGuard: false, vibration: true });
const HOLD = 0.32;

/**
 * Reads keyboard, mouse and gamepads into one PlayerInput per simulation tick. Presses are latched until a tick consumes
 * them, so nothing is lost when the display and the simulation run at different rates.
 */
export class InputManager {
  settings: InputSettings; device: Device = 'keyboard'; padStyle: PadStyle = 'xbox'; padConnected = false;
  /** While true the game receives input and the pointer is captured; otherwise events navigate menus. */
  playing = false;
  onNav: (n: NavEvent) => void = () => {}; onDevice: (d: Device) => void = () => {}; onPadLost: () => void = () => {}; onUnlock: () => void = () => {};
  /** Menu shortcuts pressed during play. */
  onMenu: (a: 'pause' | 'map' | 'journal' | 'inventory') => void = () => {};
  private readonly el: HTMLElement; private readonly down = new Set<string>(); private readonly held = new Set<Action>(); private readonly edge = new Set<Action>(); private readonly heldT = new Map<Action, number>(); private mdx = 0; private mdy = 0; private wheel = 0; private lookT = 9; private pad: Gamepad | null = null; private padPrev: boolean[] = []; private ax = [0, 0, 0, 0]; private navT = 0; private navDir: NavEvent | null = null; private crouch = false; private sprint = false; private guard = false; private commandDone = false; private capture: ((code: string, pad: boolean) => void) | null = null; private lastPad = 0; private sprintPad = false; private unlockAsked = false; private readonly off: (() => void)[] = [];
  constructor(el: HTMLElement, s: InputSettings) {
    this.el = el; this.settings = s; const on = <K extends keyof WindowEventMap>(t: K, f: (e: WindowEventMap[K]) => void, o: AddEventListenerOptions = { passive: false }): void => { window.addEventListener(t, f, o); this.off.push(() => window.removeEventListener(t, f, o)); };
    on('keydown', (e) => this.key(e, true)); on('keyup', (e) => this.key(e, false)); on('blur', () => this.release());
    on('mousedown', (e) => { if (this.capture) { e.preventDefault(); this.finish('Mouse' + e.button, false); return; } if (this.playing) { e.preventDefault(); if (!this.locked) { this.lock(); return; } this.press('Mouse' + e.button, true); } }); on('mouseup', (e) => this.press('Mouse' + e.button, false)); on('contextmenu', (e) => { if (this.playing || (e.target as HTMLElement).tagName === 'CANVAS') e.preventDefault(); });
    on('mousemove', (e) => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) this.use('keyboard'); if (this.playing && this.locked) { this.mdx += clamp(e.movementX, -250, 250); this.mdy += clamp(e.movementY, -250, 250); this.lookT = 0; } });
    on('wheel', (e) => { if (this.playing) { e.preventDefault(); this.wheel += Math.sign(e.deltaY); const c = e.deltaY < 0 ? 'WheelUp' : 'WheelDown'; this.press(c, true); this.press(c, false); } });
    on('gamepadconnected', () => { this.padConnected = true; }); on('gamepaddisconnected', (e) => { if (this.pad && e.gamepad.index === this.pad.index) { this.pad = null; this.padConnected = false; this.padPrev = []; this.ax.fill(0); this.release(); if (this.device === 'gamepad') { this.use('keyboard'); this.onPadLost(); } } });
    const lc = (): void => { if (!this.locked) { this.release(); if (this.playing && !this.unlockAsked) this.onUnlock(); } this.unlockAsked = false; }; document.addEventListener('pointerlockchange', lc); this.off.push(() => document.removeEventListener('pointerlockchange', lc));
  }
  get locked(): boolean { return document.pointerLockElement === this.el; }
  /** Capturing the pointer needs a user gesture; a refusal is harmless and simply retried on the next click. */
  lock(): void { if (this.locked || this.device === 'gamepad') return; try { const p = this.el.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => {}); } catch { /* not available in this context */ } }
  setPlaying(on: boolean): void { this.playing = on; this.release(); this.mdx = this.mdy = 0; if (on) this.lock(); else if (this.locked) { this.unlockAsked = true; document.exitPointerLock(); } }
  dispose(): void { for (const f of this.off) f(); }
  /** Resolves with the next key, mouse button or pad button pressed; Escape cancels. */
  listen(cb: (code: string | null, pad: boolean) => void): void { this.capture = (c, p) => cb(c === 'Escape' ? null : c, p); }
  get listening(): boolean { return !!this.capture; }
  private finish(c: string, pad: boolean): void { const f = this.capture; this.capture = null; setTimeout(() => f?.(c, pad), 0); }
  private use(d: Device): void { if (d !== this.device) { this.device = d; this.onDevice(d); } }
  private release(): void { this.down.clear(); this.held.clear(); this.edge.clear(); this.heldT.clear(); this.guard = false; }
  private key(e: KeyboardEvent, on: boolean): void {
    const tag = (e.target as HTMLElement | null)?.tagName; if (tag === 'INPUT' && (e.target as HTMLInputElement).type === 'text') return;
    if (this.capture) { e.preventDefault(); if (on && !e.repeat) this.finish(e.code, false); return; } if (e.metaKey || (e.ctrlKey && !this.playing)) return;
    if (this.playing) { if (!/^F\d+$/.test(e.code)) e.preventDefault(); if (e.repeat) return; this.use('keyboard'); if (on && !this.locked && e.code !== 'Escape') this.lock(); this.press(e.code, on); return; }
    if (!on) { if (e.code === 'AltLeft') e.preventDefault(); return; } const n = ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Enter: 'confirm', Space: 'confirm', Escape: 'back', Backspace: 'back', PageUp: 'prev', PageDown: 'next', KeyQ: 'prev', KeyE: 'next', KeyX: 'alt', Tab: e.shiftKey ? 'up' : 'down' } as Record<string, NavEvent>)[e.code];
    if (n) { e.preventDefault(); this.use('keyboard'); this.onNav(n); return; }
    for (const a of ['map', 'journal', 'inventory'] as const) if (this.settings.keys[a].includes(e.code) && !e.repeat) { e.preventDefault(); this.onMenu(a); }
  }
  private press(code: string, on: boolean): void { if (on) this.down.add(code); else this.down.delete(code); for (const a of ACTIONS) if (this.settings.keys[a].includes(code)) this.act(a, on || this.settings.keys[a].some((k) => this.down.has(k))); }
  private act(a: Action, on: boolean): void {
    if (on) { if (this.held.has(a)) return; this.held.add(a); this.heldT.set(a, performance.now()); if (this.playing && (a === 'pause' || a === 'map' || a === 'journal' || a === 'inventory')) { this.onMenu(a); return; } this.edge.add(a); if (a === 'crouch') this.crouch = !this.crouch; if (a === 'sprint' && this.settings.toggleSprint) this.sprint = !this.sprint; if (a === 'guard' && this.settings.toggleGuard) this.guard = !this.guard; if (a === 'command') this.commandDone = false; if (a === 'jump' || a === 'dodge') this.crouch = false; }
    else { if (!this.held.delete(a)) return; }
  }
  isDown(a: Action): boolean { return this.held.has(a); }
  /** Call once per displayed frame before ticking the simulation. */
  poll(dt: number): void {
    this.lookT += dt; const pads = navigator.getGamepads?.() ?? []; let g = this.pad ? pads[this.pad.index] ?? null : null; if (!g || !g.connected) g = [...pads].find((p) => p?.connected && p.buttons.length >= 12) ?? null;
    // whichever pad is touched becomes the active one
    for (const p of pads) if (p && p !== g && p.connected && p.buttons.some((b) => b.pressed)) { g = p; break; } this.pad = g; this.padConnected = !!g; if (!g) return; this.padStyle = /054c|playstation|dualsense|dualshock/i.test(g.id) ? 'playstation' : 'xbox';
    const now = g.buttons.map((b, i) => b.pressed || b.value > (i === 6 || i === 7 ? 0.35 : 0.5)), dz = this.settings.deadzone, stick = (x: number, y: number): [number, number] => { const l = Math.hypot(x, y); if (l < dz) return [0, 0]; const k = Math.min(1, (l - dz) / (1 - dz - 0.04)) / l; return [x * k, y * k]; };
    const [lx, ly] = stick(g.axes[0] ?? 0, g.axes[1] ?? 0), [rx, ry] = stick(g.axes[2] ?? 0, g.axes[3] ?? 0); this.ax = [lx, ly, rx, ry]; if (Math.hypot(lx, ly) > 0.25 || Math.hypot(rx, ry) > 0.25 || now.some((v, i) => v && !this.padPrev[i])) this.use('gamepad'); if (Math.hypot(rx, ry) > 0.05) this.lookT = 0;
    now.forEach((v, i) => { if (v === !!this.padPrev[i]) return; if (v && this.capture) { this.finish(String(i), true); return; } if (this.playing) { for (const a of ACTIONS) if (this.settings.pad[a] === i) this.act(a, v); } else if (v) { const n = ({ 0: 'confirm', 1: 'back', 2: 'alt', 3: 'alt', 4: 'prev', 5: 'next', 12: 'up', 13: 'down', 14: 'left', 15: 'right', 9: 'back' } as Record<number, NavEvent>)[i]; if (n) { this.onNav(n); if (i > 11) { this.navDir = n; this.navT = 0.4; } } } });
    if (this.playing && Math.hypot(lx, ly) < 0.3) this.sprintPad = false; if (this.playing && now[this.settings.pad.sprint] && !this.padPrev[this.settings.pad.sprint]) this.sprintPad = !this.sprintPad; this.padPrev = now;
    if (!this.playing) { const d: NavEvent | null = now[12] || ly < -0.6 ? 'up' : now[13] || ly > 0.6 ? 'down' : now[14] || lx < -0.6 ? 'left' : now[15] || lx > 0.6 ? 'right' : null; if (d !== this.navDir) { if (d && !(now[12] || now[13] || now[14] || now[15])) this.onNav(d); this.navDir = d; this.navT = 0.4; } else if (d && (this.navT -= dt) <= 0) { this.navT = 0.11; this.onNav(d); } }
  }
  /** Camera movement since the last call, in radians. */
  look(dt: number): { dx: number; dy: number; busy: boolean; zoom: number; pad: boolean } {
    const s = this.settings, inv = s.invertY ? -1 : 1, m = 0.0022 * s.mouse; let dx = -this.mdx * m, dy = -this.mdy * m * inv; this.mdx = this.mdy = 0; const [, , rx, ry] = this.ax, c = (v: number): number => Math.sign(v) * Math.abs(v) ** 1.7; if (this.playing) { dx -= c(rx) * 3.4 * s.stick * dt; dy -= c(ry) * 2.3 * s.stick * dt * inv; } const z = this.wheel * 0.08; this.wheel = 0; return { dx, dy, busy: this.lookT < 0.9, zoom: z, pad: this.device === 'gamepad' };
  }
  /** Raw right stick, for turntables in menus. */
  get turn(): number { return this.ax[2]; }
  /** Input for one tick. Edge-triggered fields are true only for the first tick after the press. */
  sample(camYaw: number, camPitch: number): PlayerInput {
    const i = emptyInput(), h = (a: Action): boolean => this.held.has(a), take = (a: Action): boolean => this.edge.delete(a); i.camYaw = camYaw; i.camPitch = camPitch; if (!this.playing) { this.edge.clear(); return i; }
    i.mx = clamp((h('right') ? 1 : 0) - (h('left') ? 1 : 0) + this.ax[0], -1, 1); i.my = clamp((h('forward') ? 1 : 0) - (h('back') ? 1 : 0) - this.ax[1], -1, 1); const l = Math.hypot(i.mx, i.my); if (l > 1) { i.mx /= l; i.my /= l; }
    i.sprint = (this.settings.toggleSprint ? this.sprint : h('sprint') && this.device === 'keyboard') || this.sprintPad; if (this.settings.toggleSprint && l < 0.1) this.sprint = false; if (i.sprint) this.crouch = false; i.guard = this.settings.toggleGuard ? this.guard : h('guard'); i.crouch = this.crouch; i.jumpHeld = h('jump'); i.dodgeHeld = h('dodge');
    i.light = take('light'); i.lightHeld = h('light'); i.help = this.device === 'gamepad' ? 0.035 : 0.012; const hv = take('heavy'); i.signature = hv && i.guard; i.heavy = hv && !i.guard; i.dodge = take('dodge'); i.jump = take('jump'); i.skip = i.interact = take('interact'); i.switch = take('switch'); i.heal = take('heal'); i.lock = take('lock'); i.ability = take('ability'); i.lantern = take('lantern');
    // tap toggles stay/follow on release, a hold recalls at once
    const t = (performance.now() - (this.heldT.get('command') ?? 0)) / 1000; if (h('command')) { this.edge.delete('command'); this.pendingCommand = true; if (t > HOLD && !this.commandDone) { this.commandDone = true; i.recall = true; } } else if (this.pendingCommand || take('command')) { this.pendingCommand = false; if (!this.commandDone) i.command = true; this.commandDone = false; }
    return i;
  }
  private pendingCommand = false;
  rumble(strong: number, weak: number, time: number): void { if (!this.settings.vibration || this.device !== 'gamepad' || !this.pad) return; const n = performance.now(); if (n - this.lastPad < 60) return; this.lastPad = n; void this.pad.vibrationActuator?.playEffect?.('dual-rumble', { duration: Math.min(800, time * 1000), strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) }).catch(() => {}); }
}
