import { ACTIONS, keyName, padName, type Action, type Device, type NavEvent, type PadStyle } from '../input/actions.ts';
import type { Settings } from '../app/settings.ts';
import { esc } from './dom.ts';

/** What the glyphs need to know about the player's hands. */
export interface Hands { readonly settings: Settings; readonly device: Device; readonly padStyle: PadStyle }
export type GlyphToken = Action | 'move' | 'look';
export type NavToken = NavEvent | 'pan' | 'zoom' | 'turn';

const s = (w: number, body: string, label: string, cls = ''): string => `<svg class="g ${cls}" viewBox="0 0 ${w} 32" style="width:${w / 32}em" role="img" aria-label="${esc(label)}">${body}</svg>`;
const L = (d: string, w = 2, c = 'currentColor'): string => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const F = (d: string, c = 'currentColor'): string => `<path d="${d}" fill="${c}"/>`;
const T = (t: string, x: number, y: number, size: number, c = 'currentColor'): string => `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" fill="${c}" class="gt">${t}</text>`;
const BODY = 'var(--glyph-body,#1b1611)', EDGE = 'var(--glyph-edge,#a88655)';
const ARROW: Record<string, string> = { ArrowUp: 'M16 23V9.6M10.6 14.6L16 9L21.4 14.6', ArrowDown: 'M16 9V22.4M10.6 17.4L16 23L21.4 17.4', ArrowLeft: 'M23 16H9.6M14.6 10.6L9 16L14.6 21.4', ArrowRight: 'M9 16H22.4M17.4 10.6L23 16L17.4 21.4' };

/** Key cap: a plate with a heavier front edge. */
function cap(label: string, art = ''): string {
  const w = art ? 32 : Math.max(32, 16 + label.length * 10.4);
  return s(w, `<path d="M4 3.6H${w - 4}Q${w - 2} 3.6 ${w - 2} 5.6V26.6Q${w - 2} 29.4 ${w - 4.6} 29.4H4.6Q2 29.4 2 26.6V5.6Q2 3.6 4 3.6Z" fill="${BODY}" stroke="${EDGE}" stroke-width="1.6"/><path d="M3.4 25.6H${w - 3.4}" stroke="${EDGE}" stroke-width="1.2" opacity=".75"/>` + (art ? L(art, 2.2) : T(esc(label), w / 2, 20.6, label.length > 1 ? 15.5 : 18)), label);
}
function mouse(part: 0 | 1 | 2 | 'move' | 'up' | 'down', label: string): string {
  const x = part === 'move' ? 12 : 4, W = part === 'move' ? 48 : 32, m = (d: string): string => `<g transform="translate(${x} 0)">${d}</g>`;
  const body = `<path d="M12 2.6Q21 2.6 21 12V20Q21 29.4 12 29.4T3 20V12Q3 2.6 12 2.6Z" fill="${BODY}" stroke="${EDGE}" stroke-width="1.6"/><path d="M3 14H21M12 3V14" stroke="${EDGE}" stroke-width="1.2" fill="none"/>`;
  const on = part === 0 ? F('M11.2 3.6V13.2H3.9V12Q4 4 11.2 3.6Z') : part === 2 ? F('M12.8 3.6V13.2H20.1V12Q20 4 12.8 3.6Z') : `<rect x="10" y="6" width="4" height="7" rx="2" fill="${part === 'move' ? EDGE : 'currentColor'}"/>`;
  const more = part === 'move' ? L('M7 11L2.6 16L7 21M41 11L45.4 16L41 21') : part === 'up' ? L('M27.6 14V4M24.6 7L27.6 3.6L30.6 7', 1.8) : part === 'down' ? L('M27.6 4V14M24.6 11L27.6 14.4L30.6 11', 1.8) : '';
  return s(W, m(body + on) + more, label);
}
function key(code: string): string {
  if (ARROW[code]) return cap(keyName(code), ARROW[code]); const n = keyName(code);
  if (code === 'Mouse0') return mouse(0, 'Left mouse button'); if (code === 'Mouse2') return mouse(2, 'Right mouse button'); if (code === 'Mouse1') return mouse(1, 'Middle mouse button'); if (code === 'WheelUp') return mouse('up', n); if (code === 'WheelDown') return mouse('down', n);
  return cap(n);
}
const TINT = { green: '#a9cf86', red: '#e58a6f', blue: '#8dbbe0', gold: '#e6c169', pink: '#dba4cb' };
const disc = (art: string, label: string): string => s(32, `<circle cx="16" cy="16" r="14" fill="${BODY}" stroke="${EDGE}" stroke-width="1.6"/>${art}`, label);
const bumper = (t: string, left: boolean, label: string): string => s(44, `<path d="${left ? 'M3 25V15Q3 7 13 7H38Q41 7 41 10V25Z' : 'M41 25V15Q41 7 31 7H6Q3 7 3 10V25Z'}" fill="${BODY}" stroke="${EDGE}" stroke-width="1.6" stroke-linejoin="round"/>${T(t, 22, 21.4, 14.5)}`, label);
const trigger = (t: string, left: boolean, label: string): string => s(38, `<path d="${left ? 'M4 28V14Q5 3 18 3H31Q34 3 34 6V28Q34 29.4 32.6 29.4H5.4Q4 29.4 4 28Z' : 'M34 28V14Q33 3 20 3H7Q4 3 4 6V28Q4 29.4 5.4 29.4H32.6Q34 29.4 34 28Z'}" fill="${BODY}" stroke="${EDGE}" stroke-width="1.6" stroke-linejoin="round"/>${T(t, 19, 22, 14.5)}`, label);
const stick = (t: string, mode: 'press' | 'move' | 'h', label: string): string => s(36, `<circle cx="18" cy="16" r="9.4" fill="${BODY}" stroke="${EDGE}" stroke-width="1.6"/>${T(t, 18, 20.6, 13)}` + (mode === 'press' ? L('M6.4 6.4Q18 -2.6 29.6 6.4M7 26Q18 34 29 26', 1.8) : F(mode === 'h' ? 'M3 16L7 12.6V19.4ZM33 16L29 12.6V19.4Z' : 'M18 1L21.4 4.8H14.6ZM18 31L21.4 27.2H14.6ZM3 16L6.8 12.6V19.4ZM33 16L29.2 12.6V19.4Z')), label);
function dpad(dir: number, label: string): string {
  const arm = ['M12 3H20V12L16 16L12 12Z', 'M12 29H20V20L16 16L12 20Z', 'M3 12V20H12L16 16L12 12Z', 'M29 12V20H20L16 16L20 12Z'];
  return s(32, `<path d="M12 3H20V12H29V20H20V29H12V20H3V12H12Z" fill="${BODY}" stroke="${EDGE}" stroke-width="1.6" stroke-linejoin="round"/>${dir >= 0 ? F(arm[dir]) : ''}`, label);
}
export function pad(i: number, style: PadStyle): string {
  const n = padName(i, style), ps = style === 'playstation'; if (i < 0) return '<span class="g-none">Not set</span>';
  switch (i) {
    case 0: return disc(ps ? L('M10.4 10.4L21.6 21.6M21.6 10.4L10.4 21.6', 2.4, TINT.blue) : T('A', 16, 22, 17, TINT.green), n);
    case 1: return disc(ps ? `<circle cx="16" cy="16" r="6.6" fill="none" stroke="${TINT.red}" stroke-width="2.4"/>` : T('B', 16, 22, 17, TINT.red), n);
    case 2: return disc(ps ? L('M10.4 10.4H21.6V21.6H10.4Z', 2.4, TINT.pink) : T('X', 16, 22, 17, TINT.blue), n);
    case 3: return disc(ps ? L('M16 8.8L23 20.8H9Z', 2.4, TINT.green) : T('Y', 16, 22, 17, TINT.gold), n);
    case 4: return bumper(ps ? 'L1' : 'LB', true, n); case 5: return bumper(ps ? 'R1' : 'RB', false, n); case 6: return trigger(ps ? 'L2' : 'LT', true, n); case 7: return trigger(ps ? 'R2' : 'RT', false, n);
    case 8: return ps ? s(32, `<rect x="11" y="5" width="10" height="22" rx="5" fill="${BODY}" stroke="${EDGE}" stroke-width="1.6"/>` + L('M4 9L7 11M3 16H6.4M4 23L7 21', 1.8), n) : disc(L('M9.6 9.6H18V16H9.6ZM14 18.6V22.4H22.4V14H20.4', 1.8), n);
    case 9: return ps ? s(32, `<rect x="11" y="5" width="10" height="22" rx="5" fill="${BODY}" stroke="${EDGE}" stroke-width="1.6"/>` + L('M24 12H30M24 16H30M24 20H30', 1.8), n) : disc(L('M9.6 11H22.4M9.6 16H22.4M9.6 21H22.4', 2), n);
    case 10: return stick('L', 'press', n); case 11: return stick('R', 'press', n); case 12: return dpad(0, n); case 13: return dpad(1, n); case 14: return dpad(2, n); case 15: return dpad(3, n); default: return cap(n);
  }
}
/** The control bound to an action on the device in use. */
export function actionGlyph(h: Hands, a: GlyphToken): string {
  const k = h.settings.input;
  if (h.device === 'gamepad') { if (a === 'move' || a === 'forward' || a === 'back' || a === 'left' || a === 'right') return stick('L', 'move', 'Left stick'); if (a === 'look') return stick('R', 'move', 'Right stick'); return pad(k.pad[a], h.padStyle); }
  if (a === 'look') return mouse('move', 'Mouse'); if (a === 'move') return ['forward', 'left', 'back', 'right'].map((x) => key(k.keys[x as Action][0] ?? '')).join(''); const c = k.keys[a][0]; return c ? key(c) : '<span class="g-none">Not set</span>';
}
export const bindings = (h: Hands, a: Action, onPad: boolean): string => (onPad ? pad(h.settings.input.pad[a], h.padStyle) : h.settings.input.keys[a].map(key).join(' ') || '<span class="g-none">Not set</span>');
/** Menu controls are fixed on both devices. */
export function navGlyph(h: Hands, n: NavToken): string {
  if (h.device === 'gamepad') { if (n === 'pan') return stick('L', 'move', 'Left stick'); if (n === 'turn') return stick('R', 'h', 'Right stick'); if (n === 'zoom') return pad(6, h.padStyle) + pad(7, h.padStyle); return pad({ confirm: 0, back: 1, alt: 2, prev: 4, next: 5, up: 12, down: 13, left: 14, right: 15 }[n], h.padStyle); }
  if (n === 'pan') return mouse(0, 'Drag'); if (n === 'turn') return key('KeyQ') + key('KeyE'); if (n === 'zoom') return mouse('up', 'Wheel'); return key({ confirm: 'Enter', back: 'Escape', alt: 'KeyX', prev: 'KeyQ', next: 'KeyE', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }[n]);
}
export const ga = (h: Hands, a: GlyphToken): string => `<span class="gl" data-ga="${a}">${actionGlyph(h, a)}</span>`;
export const gn = (h: Hands, n: NavToken): string => `<span class="gl" data-gn="${n}">${navGlyph(h, n)}</span>`;
/** Turns "{jump} to rise" into text with live glyphs. */
export const withGlyphs = (h: Hands, t: string): string => esc(t).replace(/\{(\w+)\}/g, (m, a: string) => (a === 'move' || a === 'look' || (ACTIONS as readonly string[]).includes(a) ? ga(h, a as GlyphToken) : m));
/** Redraws every glyph under `root` after the device or a binding changed. */
export function refreshGlyphs(h: Hands, root: ParentNode): void {
  for (const e of root.querySelectorAll<HTMLElement>('[data-ga]')) e.innerHTML = actionGlyph(h, e.dataset.ga as GlyphToken); for (const e of root.querySelectorAll<HTMLElement>('[data-gn]')) e.innerHTML = navGlyph(h, e.dataset.gn as NavToken);
}
