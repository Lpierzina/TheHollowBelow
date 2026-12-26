/** Small DOM helpers. Text and style writes are cached so an unchanged value never touches the document. */
/** Escapes text for markup and sets proper apostrophes. */
export const esc = (t: string): string => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '\u2019' })[c]!);
export function make(cls = '', html = '', tag = 'div'): HTMLElement { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
export function $(root: ParentNode, sel: string): HTMLElement { const e = root.querySelector(sel); if (!e) throw new Error(`missing ${sel}`); return e as HTMLElement; }
const texts = new WeakMap<Element, string>(), styles = new WeakMap<Element, Map<string, string>>(), classes = new WeakMap<Element, Map<string, boolean>>();
export function text(e: Element, v: string): void { if (texts.get(e) !== v) { texts.set(e, v); e.textContent = v.replaceAll("'", '\u2019'); } }
export function html(e: Element, v: string): void { if (texts.get(e) !== v) { texts.set(e, v); e.innerHTML = v; } }
export function css(e: HTMLElement | SVGElement, k: string, v: string): void { let m = styles.get(e); if (!m) styles.set(e, (m = new Map())); if (m.get(k) !== v) { m.set(k, v); e.style.setProperty(k, v); } }
export function on(e: Element, c: string, v: boolean): void { let m = classes.get(e); if (!m) classes.set(e, (m = new Map())); if (m.get(c) !== v) { m.set(c, v); e.classList.toggle(c, v); } }
/** Horizontal fill, rounded so that tiny changes do not cause work. */
export const fill = (e: HTMLElement, f: number): void => css(e, 'transform', `scaleX(${Math.round(Math.min(1, Math.max(0, f)) * 500) / 500})`);
export const clock = (s: number): string => { const m = Math.floor(s / 60), h = Math.floor(m / 60); return h ? `${h} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`; };
export const when = (ms: number): string => { if (!ms) return ''; const d = new Date(ms); return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`; };
export const plural = (n: number, one: string, many = one + 's'): string => `${n} ${n === 1 ? one : many}`;
