import { ACTION_LABEL, ACTIONS, type Action } from '../input/actions.ts';
import { $, css, esc, make, text } from './dom.ts';
import { bindings } from './glyphs.ts';
import type { UI, View } from './ui.ts';

type Tab = 'video' | 'audio' | 'game' | 'keys' | 'pad';
interface Base { id: string; label: string; help: string }
interface Slider extends Base { k: 'slider'; min: number; max: number; step: number; get: () => number; set: (v: number) => void; show: (v: number) => string }
interface Pick extends Base { k: 'pick'; opts: { v: string | number; label: string; help?: string }[]; get: () => string | number; set: (v: never) => void }
interface Toggle extends Base { k: 'toggle'; get: () => boolean; set: (v: boolean) => void }
interface Bind extends Base { k: 'bind'; a: Action; pad: boolean }
interface Button extends Base { k: 'button'; run: () => void }
interface Head { k: 'head'; label: string }
type Row = Slider | Pick | Toggle | Bind | Button | Head;
const TABS: { id: Tab; label: string }[] = [{ id: 'video', label: 'Video' }, { id: 'audio', label: 'Audio' }, { id: 'game', label: 'Game' }, { id: 'keys', label: 'Keyboard and mouse' }, { id: 'pad', label: 'Gamepad' }];
let tab: Tab = 'video';
const pct = (v: number): string => `${Math.round(v * 100)}%`, times = (v: number): string => `${v.toFixed(1)}×`;
const MOVES: Action[] = ['forward', 'back', 'left', 'right'], GROUPS: [string, Action[]][] = [['Moving', ['forward', 'back', 'left', 'right', 'jump', 'dodge', 'sprint', 'crouch']], ['Fighting', ['light', 'heavy', 'guard', 'lock', 'heal']], ['Together', ['interact', 'switch', 'command', 'ability', 'lantern']], ['Journal', ['map', 'journal', 'inventory', 'pause']]];

function rows(ui: UI): Row[] {
  const h = ui.host, v = h.settings.video, a = h.settings.audio, g = h.settings.game, i = h.settings.input;
  const vol = (k: keyof typeof a, label: string, help: string): Slider => ({ k: 'slider', id: k, label, help, min: 0, max: 1, step: 0.05, get: () => a[k], set: (x) => { a[k] = x; }, show: pct });
  const flag = <T extends Record<K, boolean>, K extends string>(o: T, k: K, label: string, help: string): Toggle => ({ k: 'toggle', id: k, label, help, get: () => o[k], set: (x) => { (o as Record<string, boolean>)[k] = x; } });
  const binds = (pad: boolean): Row[] => GROUPS.flatMap(([label, list]): Row[] => { const l = pad ? list.filter((x) => !MOVES.includes(x)) : list; return [{ k: 'head', label }, ...l.map((x): Bind => ({ k: 'bind', id: `bind-${x}`, label: ACTION_LABEL[x], help: pad ? 'Choose, then press the button you want. If it is already in use, the two change places.' : 'Choose, then press the key or mouse button you want. Esc leaves it as it was.', a: x, pad }))]; });
  const shared = (): Row[] => [flag(i, 'invertY', 'Invert vertical look', 'Push up to look down.'), flag(i, 'toggleSprint', 'Sprint stays on', 'Press once to run and again to stop, instead of holding.'), flag(i, 'toggleGuard', 'Guard and aim stay on', 'Press once to raise your guard, take aim or use companion senses, and again to stop.')];
  const reset = (group: 'video' | 'audio' | 'game' | 'keys' | 'pad', label: string, what: string): Button => ({ k: 'button', id: 'reset', label, help: `Puts ${what} back to the way it came.`, run: () => ui.ask(`${label}?`, '', [{ label: 'Leave it' }, { label: 'Restore', run: () => { h.resetSettings(group); ui.refresh(); ui.note('Restored'); } }]) });
  switch (tab) {
    case 'video': return [
      { k: 'toggle', id: 'fullscreen', label: 'Full screen', help: 'Fill the whole display.', get: () => h.fullscreen, set: (x) => { h.setFullscreen(x); setTimeout(() => { if (ui.screen === 'settings' && tab === 'video' && !ui.asking) ui.refresh(); }, 350); } },
      { k: 'pick', id: 'quality', label: 'Picture quality', help: '', get: () => v.quality, set: (x) => { v.quality = x; }, opts: [{ v: 'low', label: 'Low', help: 'For older or integrated graphics. No lantern shadows, less mist and grass.' }, { v: 'medium', label: 'Medium', help: 'A good balance for most machines.' }, { v: 'high', label: 'High', help: 'Sharper shadows, thicker fur and finer mist. Wants a dedicated graphics card.' }, { v: 'ultra', label: 'Ultra', help: 'Everything the mountain has. For strong graphics cards.' }] },
      { k: 'slider', id: 'scale', label: 'Render scale', help: 'Lower is faster and softer. Text and menus stay sharp.', min: 0.5, max: 1.25, step: 0.05, get: () => v.scale, set: (x) => { v.scale = x; }, show: pct },
      { k: 'slider', id: 'brightness', label: 'Brightness', help: 'Raise it until unlit rock is only just visible. The dark is meant to be dark.', min: 0.7, max: 1.5, step: 0.05, get: () => v.brightness, set: (x) => { v.brightness = x; }, show: pct },
      { k: 'slider', id: 'fov', label: 'Field of view', help: 'How wide the camera sees. Wider can ease motion sickness.', min: 50, max: 85, step: 1, get: () => v.fov, set: (x) => { v.fov = x; }, show: (x) => `${Math.round(x)}°` },
      { k: 'slider', id: 'shake', label: 'Camera shake', help: 'Set to none if heavy blows and falling rock are uncomfortable to watch.', min: 0, max: 1, step: 0.1, get: () => v.shake, set: (x) => { v.shake = x; }, show: (x) => (x < 0.01 ? 'None' : pct(x)) },
      { k: 'pick', id: 'fpsCap', label: 'Frame rate limit', help: 'A limit keeps laptops cooler and quieter.', get: () => v.fpsCap, set: (x) => { v.fpsCap = x; }, opts: [{ v: 0, label: 'None' }, { v: 30, label: '30' }, { v: 60, label: '60' }, { v: 120, label: '120' }] },
      flag(v, 'adaptive', 'Steady frame rate', 'Lowers the sharpness of the picture for a moment when the action gets heavy.'),
      reset('video', 'Restore video settings', 'the picture')];
    case 'audio': return [vol('master', 'Overall volume', 'Everything at once.'), vol('music', 'Music', 'The score.'), vol('sfx', 'Effects', 'Footsteps, blades, creatures and machinery.'), vol('ambience', 'Ambience', 'Dripping water, wind and the hum under the stone.'), reset('audio', 'Restore audio settings', 'the sound')];
    case 'game': return [
      { k: 'pick', id: 'difficulty', label: 'Difficulty', help: '', get: () => g.difficulty, set: (x) => { g.difficulty = x; }, opts: [{ v: 'story', label: 'Story', help: 'Creatures hit about half as hard. For those who came for the descent.' }, { v: 'standard', label: 'Standard', help: 'The expedition as intended.' }, { v: 'hard', label: 'Hard', help: 'Blows land half again as heavy. Guard, roll and lean on your partner.' }] },
      { k: 'slider', id: 'textScale', label: 'Text size', help: 'Changes every menu, caption and prompt.', min: 0.85, max: 1.4, step: 0.05, get: () => g.textScale, set: (x) => { g.textScale = x; }, show: pct },
      flag(g, 'subtitles', 'Captions for remarks', 'Shows what your partner says while you are playing. Conversations are always written out.'), flag(g, 'hints', 'Teaching notes', 'Short reminders of the controls, each shown once.'), flag(g, 'markers', 'Objective markers', 'Marks the way on the compass and in the world. Turn off to rely on the map and your companion.'), flag(g, 'damageNumbers', 'Damage numbers', 'Shows how hard each blow lands.'), flag(g, 'autoCamera', 'Camera follows', 'The camera drifts back behind you as you walk.'), flag(g, 'crosshair', 'Crosshair', 'Marks the middle of the view, where arrows, knives and bolts will go.'), flag(g, 'leftShoulder', 'Left shoulder', 'Looks over the left shoulder instead of the right.'), reset('game', 'Restore game settings', 'the game')];
    case 'keys': return [{ k: 'slider', id: 'mouse', label: 'Mouse sensitivity', help: 'How far the view turns for each movement.', min: 0.2, max: 3, step: 0.1, get: () => i.mouse, set: (x) => { i.mouse = x; }, show: times }, ...shared(), ...binds(false), reset('keys', 'Restore default keys', 'every key')];
    case 'pad': return [{ k: 'slider', id: 'stick', label: 'Stick sensitivity', help: 'How fast the right stick turns the view.', min: 0.3, max: 2.5, step: 0.1, get: () => i.stick, set: (x) => { i.stick = x; }, show: times }, { k: 'slider', id: 'deadzone', label: 'Stick dead zone', help: 'Raise it if the view drifts with your hands off the sticks.', min: 0.05, max: 0.4, step: 0.01, get: () => i.deadzone, set: (x) => { i.deadzone = x; }, show: pct }, flag(i, 'vibration', 'Vibration', 'Feel blows, falling rock and the Warden\'s footsteps.'), ...shared(), ...binds(true), reset('pad', 'Restore default buttons', 'every button')];
  }
}
export function settingsView(ui: UI): View {
  const host = ui.host, el = make('v settings sheet', `<header class="hd"><h1>Settings</h1></header><div class="set-tabs"></div><div class="set-body"><div class="set-list scroll" data-g="list"></div><aside class="set-help"><h2></h2><p></p></aside></div>${ui.foot([['confirm', 'Change'], ['back', 'Back']])}`), list = $(el, '.set-list'), ht = $(el, '.set-help h2'), hp = $(el, '.set-help p');
  $(el, '.set-tabs').replaceWith(ui.tabs(TABS, tab, (id) => { tab = id as Tab; ui.refresh(); })); const help = (r: Exclude<Row, Head>): void => { text(ht, r.label); text(hp, r.k === 'pick' ? [r.opts.find((o) => o.v === r.get())?.help, r.help].filter(Boolean).join(' ') : r.help); };
  let firstKey = ''; const used = new Map<string, Action[]>(); for (const a of ACTIONS) for (const c of tab === 'pad' ? [String(host.settings.input.pad[a])] : host.settings.input.keys[a]) if (c !== '-1') used.set(c, [...(used.get(c) ?? []), a]);
  for (const r of rows(ui)) {
    if (r.k === 'head') { list.append(make('set-h', esc(r.label), 'h3')); continue; } firstKey ||= r.id; const e = make(`row r-${r.k}`, `<span class="row-l">${esc(r.label)}</span><span class="row-v"></span>`), val = $(e, '.row-v'), save = (): void => { host.applySettings(); help(r); };
    if (r.k === 'slider') {
      val.innerHTML = '<span class="track" data-own><i></i><b></b></span><output></output>'; const tr = $(val, '.track'), out = $(val, 'output'), draw = (): void => { css(tr, '--f', ((r.get() - r.min) / (r.max - r.min)).toFixed(3)); text(out, r.show(r.get())); }, set = (x: number): boolean => { const q = Math.min(r.max, Math.max(r.min, Math.round((x - r.min) / r.step) * r.step + r.min)), c = Math.round(q * 1000) / 1000; if (c === r.get()) return false; r.set(c); draw(); save(); return true; };
      const at = (ev: PointerEvent): void => { const b = tr.getBoundingClientRect(); set(r.min + ((ev.clientX - b.left) / b.width) * (r.max - r.min)); }; let held = false; tr.addEventListener('pointerdown', (ev) => { held = true; tr.setPointerCapture(ev.pointerId); ui.setFocus(e, false); at(ev); }); tr.addEventListener('pointermove', (ev) => { if (held) at(ev); }); tr.addEventListener('pointerup', () => { if (held) host.sound('move'); held = false; });
      draw(); e.setAttribute('role', 'slider'); ui.act(e, r.id, { focus: () => help(r), dir: (d) => { if (set(r.get() + d * r.step)) host.sound('move'); } });
    } else if (r.k === 'pick') {
      val.innerHTML = `<button class="ar" data-own tabindex="-1" aria-label="Previous">${ARROW_L}</button><output></output><button class="ar" data-own tabindex="-1" aria-label="Next">${ARROW_R}</button>`; const out = $(val, 'output'), n = (): number => r.opts.findIndex((o) => o.v === r.get()), draw = (): void => { text(out, r.opts[Math.max(0, n())].label); }, step = (d: number): void => { r.set(r.opts[(n() + d + r.opts.length) % r.opts.length].v as never); draw(); save(); host.sound('move'); };
      const [p, q] = val.querySelectorAll('button'); p.addEventListener('click', () => { ui.setFocus(e, false); step(-1); }); q.addEventListener('click', () => { ui.setFocus(e, false); step(1); }); draw(); ui.act(e, r.id, { focus: () => help(r), dir: (d) => step(d), on: () => step(1) });
    } else if (r.k === 'toggle') {
      val.innerHTML = '<span class="sw"><i></i></span><output></output>'; const out = $(val, 'output'), draw = (): void => { const v = r.get(); text(out, v ? 'On' : 'Off'); e.classList.toggle('yes', v); e.setAttribute('aria-checked', String(v)); }, flip = (): void => { r.set(!r.get()); draw(); if (r.id === 'fullscreen') help(r); else save(); host.sound('move'); }; draw(); e.setAttribute('role', 'switch'); ui.act(e, r.id, { focus: () => help(r), dir: (d) => { if (r.get() !== d > 0) flip(); }, on: flip });
    } else if (r.k === 'bind') {
      const codes = r.pad ? [String(host.settings.input.pad[r.a])] : host.settings.input.keys[r.a], clash = [...new Set(codes.flatMap((c) => used.get(c) ?? []))].filter((x) => x !== r.a); val.innerHTML = `${clash.length ? `<em>also ${esc(clash.map((c) => ACTION_LABEL[c].toLowerCase()).join(', '))}</em>` : ''}<span class="gl">${bindings({ settings: host.settings, device: host.device, padStyle: host.padStyle }, r.a, r.pad)}</span>`;
      ui.act(e, r.id, { focus: () => help(r), on: () => { host.sound('confirm'); ui.listening = true; e.classList.add('wait'); val.innerHTML = `<em>${r.pad ? 'Press a button' : 'Press a key'}</em>`; host.rebind(r.a, r.pad, (ok) => { setTimeout(() => { ui.listening = false; }, 60); host.sound(ok ? 'confirm' : 'back'); if (ui.screen === 'settings') ui.refresh(); }); } });
    } else { e.classList.add('btn'); val.remove(); ui.act(e, r.id, { focus: () => help(r), on: r.run }); }
    list.append(e);
  }
  return { el, first: firstKey };
}
const ARROW_L = '<svg viewBox="0 0 16 16"><path d="M10 3L5 8L10 13" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>', ARROW_R = '<svg viewBox="0 0 16 16"><path d="M6 3L11 8L6 13" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
