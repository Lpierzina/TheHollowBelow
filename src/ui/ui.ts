import type { NavEvent } from '../input/actions.ts';
import type { SimEvent } from '../sim/events.ts';
import type { GameUI, Screen, UIHost } from './types.ts';
import { inventoryView, journalView } from './book.ts';
import { $, css, esc, html, make, on, text } from './dom.ts';
import { gn, refreshGlyphs, type NavToken } from './glyphs.ts';
import { Hud } from './hud.ts';
import { icon } from './icons.ts';
import { MapView } from './map.ts';
import { bootView, creditsView, docView, loadingView, padLostView, pauseView, selectView, shopView, slotsView, summaryView, titleView, type Progress } from './menus.ts';
import { dressPaper } from './paper.ts';
import { settingsView } from './settings.ts';
import { track } from './survey.ts';
import './ui.css';

/** What a control does. Registered per element, so views stay plain markup. */
export interface Acts { on?: () => void; dir?: (d: -1 | 1) => boolean | void; alt?: () => void; focus?: () => void; disabled?: () => string | false }
export interface View {
  el: HTMLElement; /** Key of the control that takes focus first. */ first?: string;
  /** Sees input before the focus system. Return true when handled. */
  nav?: (n: NavEvent) => boolean; update?: (dt: number) => void; leave?: () => void; ready?: () => void; changed?: () => void;
}
interface Entry { s: Screen; arg?: string }
export interface Choice { label: string; run?: () => void; danger?: boolean; sub?: string }
interface Modal { el: HTMLElement; back: () => void; from: HTMLElement | null }

const ROOTS: Screen[] = ['boot', 'title', 'loading', 'play'], BOOK: Screen[] = ['map', 'journal', 'inventory'], TITLE_SIDE: Screen[] = ['slots-new', 'slots-load', 'select', 'credits'];
const DIRS: Partial<Record<NavEvent, [number, number]>> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/** Owns the screens, the focus and the heads-up display. The simulation is only ever read, or changed through its own methods. */
export class UI implements GameUI {
  readonly host: UIHost; readonly root: HTMLElement; readonly hud: Hud; private readonly menus = make('menus'); private readonly note_ = make('note'); private stack: Entry[] = [{ s: 'boot' }]; private view: View | null = null; private focus: HTMLElement | null = null; private readonly mem = new Map<string, string>(); private modal: Modal | null = null; private readonly acts = new WeakMap<Element, Acts>(); private noteT = 0; private trackT = 0; private scale = 0; private map: MapView | null = null; private readonly prog: Progress = { label: '', f: 0 }; private failed = false; /** Set while the host listens for a new binding. */ listening = false; private lastSet: HTMLElement | null = null;
  constructor(root: HTMLElement, host: UIHost) {
    this.root = root; this.host = host; root.classList.add('hb'); dressPaper(root); this.hud = new Hud(this, host); root.append(this.hud.el, make('veil'), this.menus, this.note_); this.fit(); window.addEventListener('resize', () => this.fit());
    root.addEventListener('click', (e) => this.click(e)); root.addEventListener('contextmenu', (e) => e.preventDefault()); this.render();
  }
  get screen(): Screen { return this.stack[this.stack.length - 1].s; }
  /** Screen beneath the current one. */
  get beneath(): Screen | null { return this.stack[this.stack.length - 2]?.s ?? null; }
  /** True when the current stack grew out of a running game. */
  get inGame(): boolean { return this.stack[0].s === 'play'; }

  // ---- host side ---------------------------------------------------------------------------------------------
  show(s: Screen, arg?: string): void {
    if (this.failed) return; const top = this.stack[this.stack.length - 1], e: Entry = { s, arg }; if (s === 'boot' && top.s === 'boot') return;
    if (ROOTS.includes(s)) this.stack = [e];
    else {
      const at = this.stack.findIndex((x) => x.s === s); if (at >= 0) { this.stack.length = at; this.stack.push(e); }
      else if (BOOK.includes(s) && BOOK.includes(top.s)) this.stack[this.stack.length - 1] = e;
      else { if (top.s === 'boot' || top.s === 'loading') this.stack = [{ s: TITLE_SIDE.includes(s) ? 'title' : 'play' }]; this.stack.push(e); }
    }
    if (s === 'title' || s === 'loading') { this.hud.clear(); this.noteT = 0; on(this.note_, 'in', false); }
    this.closeModal(); this.render();
  }
  progress(label: string, f: number): void { this.prog.label = label; this.prog.f = f; this.view?.changed?.(); }
  fail(title: string, body: string): void { this.failed = true; this.stack = [{ s: 'boot' }]; this.closeModal(); this.render(); const v = this.view!.el; on(v, 'failed', true); text($(v, '.b-title'), title); text($(v, '.b-text'), body); }
  event(e: SimEvent): void { if (e.t === 'saved' && this.screen !== 'play') { if (!e.auto) this.note('Saved', 'save'); return; } this.hud.event(e); }
  deviceChanged(): void { on(this.root, 'pad', this.host.device === 'gamepad'); refreshGlyphs(this.host, this.root); this.view?.changed?.(); }
  update(dt: number): void {
    const ts = this.host.settings.game.textScale; if (ts !== this.scale) { this.scale = ts; this.root.style.setProperty('--ts', String(ts)); }
    if (this.noteT > 0 && (this.noteT -= dt) <= 0) on(this.note_, 'in', false); const s = this.host.sim; if (s && this.screen === 'play' && (this.trackT -= dt) <= 0) { this.trackT = 0.4; track(s); } this.hud.update(dt, this.screen === 'play'); this.view?.update?.(dt);
  }
  nav(n: NavEvent): void {
    if (this.listening) return; const s = this.screen; if (this.failed) { if (n === 'confirm') location.reload(); return; } if (s === 'boot' || s === 'loading' || s === 'play') return; this.ensure();
    if (this.modal) { if (n === 'back') { this.host.sound('back'); this.modal.back(); return; } if (DIRS[n]) this.move(n); else if (n === 'confirm') this.confirm(this.focus); return; }
    if (this.view?.nav?.(n)) return;
    if (DIRS[n]) { const a = this.focus && this.acts.get(this.focus); if ((n === 'left' || n === 'right') && a?.dir && a.dir(n === 'left' ? -1 : 1) !== false) return; this.move(n); }
    else if (n === 'confirm') this.confirm(this.focus); else if (n === 'back') this.back(); else if (n === 'alt') { const a = this.focus && this.acts.get(this.focus); a?.alt?.(); } else this.tab(n === 'next' ? 1 : -1);
  }

  // ---- moving between screens --------------------------------------------------------------------------------
  /** Opens a screen on top of this one at the player's request. */
  go(s: Screen, arg?: string): void { this.host.sound('open'); this.show(s, arg); }
  back(silent = false): void {
    if (this.stack.length < 2) return; if (!silent) this.host.sound('back'); const under = this.stack[this.stack.length - 2];
    if (under.s === 'play') { this.host.resume(); if (this.screen !== 'play') this.show('play'); return; }
    this.stack.pop(); this.render(true);
  }
  /** Rebuilds the current view in place after its data changed, keeping focus. */
  refresh(): void { this.remember(); this.render(false, true); }
  private build(e: Entry): View | null {
    switch (e.s) {
      case 'boot': return bootView(this.prog); case 'title': return titleView(this); case 'slots-new': return slotsView(this, true); case 'slots-load': return slotsView(this, false); case 'select': return selectView(this, Number(e.arg ?? 1)); case 'loading': return loadingView(this.prog, e.arg);
      case 'pause': return pauseView(this); case 'settings': return settingsView(this); case 'inventory': return inventoryView(this); case 'journal': return journalView(this); case 'map': return (this.map ??= new MapView(this)).open(); case 'shop': return shopView(this, e.arg === 'merchant' ? 'merchant' : 'smith'); case 'doc': return docView(this, e.arg ?? ''); case 'summary': return summaryView(this); case 'credits': return creditsView(this); case 'padlost': return padLostView(this); case 'play': return null;
    }
  }
  private render(returning = false, quiet = false): void {
    const old = this.view, e = this.stack[this.stack.length - 1]; if (!quiet) this.remember(); old?.leave?.(); this.focus = null; const v = (this.view = this.build(e)); this.root.dataset.screen = e.s; this.root.dataset.over = this.inGame ? 'play' : 'title'; on(this.root, 'pad', this.host.device === 'gamepad');
    if (old && old.el !== v?.el) { if (quiet) old.el.remove(); else { old.el.classList.add('out'); old.el.classList.remove('in'); const o = old.el; setTimeout(() => { if (this.view?.el !== o) o.remove(); }, 170); } }
    this.shown = e.s; if (!v) return; v.el.dataset.v = e.s; v.el.classList.remove('out'); if (quiet) v.el.classList.add('in'); if (v.el.parentElement !== this.menus) this.menus.append(v.el); if (!quiet) { v.el.classList.remove('in'); void v.el.offsetWidth; v.el.classList.add('in'); }
    const key = this.mem.get(e.s), keep = returning || quiet || e.s === 'settings' ? key : undefined, t = (keep && this.find(keep)) || (v.first && this.find(v.first)) || this.first(); this.setFocus(t, false); v.ready?.();
  }
  private shown: Screen = 'boot';
  private remember(): void { const k = this.focus?.dataset.f; if (k) this.mem.set(this.shown, k); }

  // ---- focus -------------------------------------------------------------------------------------------------
  /** Registers a control. The element needs a stable key so focus can find it again after a redraw. */
  act(el: HTMLElement, key: string, a: Acts): HTMLElement { el.dataset.f = key; if (!el.hasAttribute('role')) el.setAttribute('role', 'button'); el.tabIndex = -1; this.acts.set(el, a); if (a.disabled?.()) { el.classList.add('off'); el.setAttribute('aria-disabled', 'true'); } return el; }
  get focused(): HTMLElement | null { return this.focus; }
  private get scope(): HTMLElement { return this.modal?.el ?? this.view?.el ?? this.menus; }
  private items(): HTMLElement[] { return [...this.scope.querySelectorAll<HTMLElement>('[data-f]')].filter((e) => e.offsetParent !== null || e.getClientRects().length > 0); }
  find(key: string): HTMLElement | null { return this.items().find((e) => e.dataset.f === key) ?? null; }
  private first(): HTMLElement | null { const i = this.items(); return i.find((e) => !e.classList.contains('off')) ?? i[0] ?? null; }
  /** Focus is an invariant: whenever a screen has controls, one of them holds it. */
  private ensure(): void { if (this.focus && this.scope.contains(this.focus) && this.focus.getClientRects().length) return; const k = this.focus?.dataset.f; this.setFocus((k && this.find(k)) || this.first(), false); }
  setFocus(e: HTMLElement | null, sound = true): void {
    if (e === this.focus) return; this.focus?.classList.remove('foc'); this.lastSet?.classList.remove('foc'); this.focus = this.lastSet = e; if (!e) return; e.classList.add('foc'); e.focus({ preventScroll: true }); this.reveal(e); if (sound) this.host.sound('move'); this.acts.get(e)?.focus?.();
  }
  focusKey(k: string, sound = true): void { const e = this.find(k); if (e) this.setFocus(e, sound); }
  private reveal(e: HTMLElement): void { const p = e.closest<HTMLElement>('.scroll'); if (!p) return; const a = e.getBoundingClientRect(), b = p.getBoundingClientRect(), m = Math.min(b.height * 0.18, a.height * 1.2); if (a.top < b.top + m) p.scrollTop -= b.top + m - a.top; else if (a.bottom > b.bottom - m) p.scrollTop += a.bottom - b.bottom + m; }
  /** Moves to the nearest control in a direction; vertical lists wrap. */
  private move(n: NavEvent): void {
    const [dx, dy] = DIRS[n]!, cur = this.focus, all = this.items(); if (!cur) { this.setFocus(this.first()); return; } const a = cur.getBoundingClientRect(), g = cur.closest('[data-g]'); let best: HTMLElement | null = null, bs = 1e9;
    for (const e of all) {
      if (e === cur) continue; const b = e.getBoundingClientRect(), ahead = dx ? (dx > 0 ? b.left - a.right : a.left - b.right) : dy > 0 ? b.top - a.bottom : a.top - b.bottom; if (ahead < -Math.min(dx ? a.width : a.height, dx ? b.width : b.height) * 0.3) continue;
      const side = dx ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right), off = dx ? Math.abs(b.top + b.height / 2 - a.top - a.height / 2) : Math.abs(b.left - a.left), s = Math.max(0, ahead) + side * 2.6 + off * 0.12 + (g && e.closest('[data-g]') !== g ? 60 : 0); if (s < bs) { bs = s; best = e; }
    }
    if (best) { const to = best.closest('[data-g]'); if (to && to !== g) best = to.querySelector<HTMLElement>('[data-f][aria-selected="true"]') ?? best; }
    else if (dy && g) { const col = all.filter((e) => e !== cur && e.closest('[data-g]') === g && Math.abs(e.getBoundingClientRect().left - a.left) < a.width * 0.6); best = (dy > 0 ? col[0] : col[col.length - 1]) ?? null; }
    if (best) this.setFocus(best);
  }
  confirm(e: HTMLElement | null): void { if (!e) return; const a = this.acts.get(e); if (!a?.on) return; const why = a.disabled?.(); if (why) { this.host.sound('error'); if (why.length > 1) this.note(why); return; } a.on(); }
  /** Steps through the tabs of the current screen. */
  private tab(d: 1 | -1): void { const t = [...this.scope.querySelectorAll<HTMLElement>('[data-tab]')]; if (t.length < 2) return; const i = t.findIndex((e) => e.getAttribute('aria-selected') === 'true'); this.host.sound('tab'); this.acts.get(t[(i + d + t.length) % t.length])?.on?.(); }
  private click(ev: MouseEvent): void {
    if (this.listening) return; const t = ev.target as Element, k = t.closest<HTMLElement>('[data-nav]'); if (k) { this.nav(k.dataset.nav as NavEvent); return; } const tb = t.closest<HTMLElement>('[data-tab]'); if (tb) { this.host.sound('tab'); this.acts.get(tb)?.on?.(); return; }
    const e = t.closest<HTMLElement>('[data-f]'); if (e && this.scope.contains(e) && !t.closest('[data-own]')) { this.setFocus(e, false); this.confirm(e); }
  }

  // ---- shared pieces -----------------------------------------------------------------------------------------
  tabs(list: { id: string; label: string }[], cur: string, pick: (id: string) => void): HTMLElement {
    const el = make('tabs', `<button class="tb-n" data-nav="prev" tabindex="-1" aria-label="Previous page">${gn(this.host, 'prev')}</button><div class="tb" role="tablist"></div><button class="tb-n" data-nav="next" tabindex="-1" aria-label="Next page">${gn(this.host, 'next')}</button>`);
    for (const t of list) { const b = make('tab', esc(t.label)); b.dataset.tab = t.id; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(t.id === cur)); this.acts.set(b, { on: () => { if (t.id !== cur) pick(t.id); } }); $(el, '.tb').append(b); }
    return el;
  }
  /** Control hints along the foot of a screen. Clickable, so the mouse can use them too. */
  foot(keys: [NavToken, string][]): string { return `<footer class="foot">${keys.map(([n, t]) => { const live = ['confirm', 'back', 'alt', 'prev', 'next'].includes(n); return `<${live ? 'button tabindex="-1" data-nav="' + n + '"' : 'span'} class="ft">${gn(this.host, n)}<span>${esc(t)}</span></${live ? 'button' : 'span'}>`; }).join('')}</footer>`; }
  note(t: string, ic = ''): void { html(this.note_, (ic ? icon(ic) : '') + `<span>${esc(t)}</span>`); on(this.note_, 'in', true); this.noteT = 2.8; }
  /** A short question on top of the current screen. */
  ask(title: string, body: string, opts: Choice[], sound: 'open' | 'error' = 'open'): void {
    this.closeModal(); this.host.sound(sound); const el = make('modal', `<div class="m-card" role="dialog" aria-label="${esc(title)}"><h2>${esc(title)}</h2>${body ? `<p>${esc(body)}</p>` : ''}<div class="m-opts" data-g="m"></div></div>`), box = $(el, '.m-opts');
    opts.forEach((o, i) => box.append(this.act(make('mi' + (o.danger ? ' danger' : ''), `<span>${esc(o.label)}</span>`), 'm' + i, { on: () => { const run = o.run; if (run) this.host.sound('confirm'); else this.host.sound('back'); this.closeModal(); run?.(); } })));
    const from = this.focus; this.modal = { el, from, back: () => this.closeModal() }; this.root.append(el); void el.offsetWidth; el.classList.add('in'); this.focus?.classList.remove('foc'); this.focus = null; const safe = opts.findIndex((o) => !o.run); this.setFocus(this.find('m' + (safe >= 0 ? safe : 0)), false);
  }
  private closeModal(): void { const m = this.modal; if (!m) return; this.modal = null; m.el.classList.remove('in'); setTimeout(() => m.el.remove(), 160); this.focus?.classList.remove('foc'); this.focus = null; if (m.from?.isConnected) this.setFocus(m.from, false); }
  get asking(): boolean { return !!this.modal; }
  /** Sizes: one rem is ten design pixels at 1080p. Small windows keep type readable and reflow instead. */
  private fit(): void { const w = innerWidth, h = innerHeight, m = Math.min(w / 1024, h / 640), k = Math.min(2.2, Math.max(m < 1 ? Math.max(0.66, 0.8 * m) : 0.8, Math.min(w / 1920, h / 1080))); document.documentElement.style.fontSize = `${10 * k}px`; css(this.root, '--vh', `${h / 100}px`); this.root.classList.toggle('short', h / k < 960); this.root.classList.toggle('narrow', w / k < 1500); this.root.classList.toggle('tiny', w / k < 1250); this.hud?.fit(); this.view?.changed?.(); }
}
export function createUI(root: HTMLElement, host: UIHost): GameUI { return new UI(root, host); }
