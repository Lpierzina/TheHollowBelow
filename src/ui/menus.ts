import { COMPANIONS } from '../data/companions.ts';
import { HEROES, HERO_IDS } from '../data/heroes.ts';
import { ITEMS, RECIPES } from '../data/items.ts';
import { DOCS, EPILOGUE, QUEST_NAME } from '../data/quest.ts';
import type { SaveData } from '../sim/save.ts';
import type { HeroId } from '../world/entities.ts';
import { $, clock, css, esc, make, on, text, when } from './dom.ts';
import { emblem, icon, sealMark, weaponIcon } from './icons.ts';
import { EPIGRAPHS } from './lore.ts';
import type { SlotInfo } from './types.ts';
import type { UI, View } from './ui.ts';

export interface Progress { label: string; f: number }
const first = (n: string): string => n.split(' ')[0];
const pair = (h: HeroId): string => `${first(HEROES[h].name)} and ${COMPANIONS[HEROES[h].companion].name}`;
export const twoMarks = (h: HeroId): string => `<span class="marks"><i class="mk h">${emblem(h)}</i><i class="mk c">${emblem(HEROES[h].companion)}</i></span>`;

// ---- boot and loading ----------------------------------------------------------------------------------------------
export function bootView(p: Progress): View {
  const el = make('v boot', `<div class="b-in"><div class="b-seal">${sealMark()}</div><h1 class="b-title">Hollowbound</h1><p class="b-text"></p><div class="b-bar"><i></i></div><p class="b-label" role="status"></p></div>`), bar = $(el, '.b-bar i'), label = $(el, '.b-label'), petals = [...el.querySelectorAll<SVGElement>('.pa,.pb')];
  const draw = (): void => { css(bar, 'transform', `scaleX(${p.f.toFixed(3)})`); text(label, p.label); petals.forEach((q, i) => on(q, 'lit', p.f * 16 > i)); }; draw(); return { el, changed: draw };
}
export function loadingView(p: Progress, arg?: string): View {
  p.f = 0; p.label = ''; const h = arg && arg in HEROES ? (arg as HeroId) : null, line = EPIGRAPHS[Math.floor(performance.now() / 1000) % EPIGRAPHS.length];
  const el = make('v loading', `<div class="l-seal">${sealMark()}</div><div class="l-in">${h ? twoMarks(h) : ''}<p class="l-ch">Chapter One</p><h1>${esc(QUEST_NAME)}</h1><blockquote>${esc(line.text)}${line.by ? `<cite>${esc(line.by)}</cite>` : ''}</blockquote></div><div class="l-foot"><div class="b-bar"><i></i></div><p class="b-label" role="status"></p></div>`), bar = $(el, '.b-bar i'), label = $(el, '.b-label'), petals = [...el.querySelectorAll<SVGElement>('.pa,.pb')];
  const draw = (): void => { css(bar, 'transform', `scaleX(${p.f.toFixed(3)})`); text(label, p.label); petals.forEach((q, i) => on(q, 'lit', p.f * 16 > i)); }; draw(); return { el, changed: draw };
}

// ---- title ---------------------------------------------------------------------------------------------------------
const item = (label: string, sub = ''): HTMLElement => make('mi', `<span>${esc(label)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}`);
const saves = (ui: UI): SlotInfo[] => ui.host.slots().filter((s) => s.data).sort((a, b) => b.data!.savedAt - a.data!.savedAt);
export function titleView(ui: UI): View {
  const host = ui.host, last = saves(ui)[0], full = host.slots(), el = make('v title', `<header class="t-head"><h1>Hollowbound</h1><p>Neither shall open the deep alone</p></header><nav class="menu" data-g="menu"></nav>${host.persistent ? '' : '<p class="t-warn">This browser is not keeping data for this page. Your progress will be lost when it closes.</p>'}${host.version ? `<p class="t-ver">${esc(host.version)}</p>` : ''}`), m = $(el, '.menu');
  if (last) m.append(ui.act(item('Continue', `${pair(last.data!.hero)}, ${last.data!.meta.region}`), 'continue', { on: () => { host.sound('begin'); host.loadGame(last.slot); } }));
  m.append(ui.act(item('New game'), 'new', { on: () => ui.go('slots-new') }));
  if (full.some((s) => s.data || s.error)) m.append(ui.act(item('Load'), 'load', { on: () => ui.go('slots-load') }));
  m.append(ui.act(item('Settings'), 'settings', { on: () => ui.go('settings') }), ui.act(item('Credits'), 'credits', { on: () => ui.go('credits') }));
  if (host.canQuit) m.append(ui.act(item('Quit'), 'quit', { on: () => host.quit() }));
  return { el, first: last ? 'continue' : 'new' };
}

// ---- save slots ----------------------------------------------------------------------------------------------------
function slotBody(s: SlotInfo, fresh: boolean): string {
  const d: SaveData | null = s.data; if (s.error) return `<span class="s-mark">${icon('cross')}</span><div class="s-main"><b>Page ${s.slot} cannot be read</b><p class="bad">${esc(s.error)}</p></div>`;
  if (!d) return `<span class="s-mark dim">${icon('plus')}</span><div class="s-main"><b>${fresh ? 'An empty page' : 'Empty'}</b><p>${fresh ? 'Begin a new expedition here' : `Page ${s.slot} has nothing written on it`}</p></div>`;
  return `${twoMarks(d.hero)}<div class="s-main"><b>${esc(pair(d.hero))}</b><p>${esc(d.meta.region)}. ${esc(d.meta.step)}</p></div><dl class="s-side"><div><dt>Bond level</dt><dd>${d.meta.level}</dd></div><div><dt>Time below</dt><dd>${clock(d.time)}</dd></div><div class="wide"><dt>Last written</dt><dd>${esc(when(d.savedAt))}</dd></div></dl>`;
}
export function slotsView(ui: UI, fresh: boolean): View {
  const host = ui.host, el = make('v slots sheet', `<header class="hd"><h1>${fresh ? 'New game' : 'Load'}</h1><p>${fresh ? 'Choose a page of the journal for this expedition' : 'Return to an expedition already under way'}</p></header><div class="s-list" data-g="slots"></div>${ui.foot([['confirm', fresh ? 'Use this page' : 'Load'], ['alt', 'Delete'], ['back', 'Back']])}`), list = $(el, '.s-list'), all = host.slots();
  for (const s of all) {
    const e = make('slot' + (s.data ? '' : ' empty') + (s.error ? ' broken' : ''), slotBody(s, fresh)), del = (): void => { if (!s.data && !s.error) { host.sound('error'); return; } ui.ask('Tear out this page?', s.data ? `${pair(s.data.hero)}, ${clock(s.data.time)}. It cannot be put back.` : 'The save in this slot cannot be read. Removing it frees the page.', [{ label: 'Keep it' }, { label: 'Tear it out', danger: true, run: () => { host.deleteSlot(s.slot); if (!fresh && !host.slots().some((q) => q.data || q.error)) ui.back(true); else ui.refresh(); } }]); };
    if (s.data || s.error) { const b = make('s-del', icon('trash')); b.title = 'Delete'; b.setAttribute('aria-label', `Delete page ${s.slot}`); b.dataset.own = ''; b.addEventListener('click', (ev) => { ev.stopPropagation(); ui.setFocus(e, false); del(); }); e.append(b); }
    list.append(ui.act(e, 'slot' + s.slot, { alt: del, disabled: () => (!fresh && !s.data ? (s.error ?? ' ') : false), on: () => {
      if (!fresh) { host.sound('begin'); host.loadGame(s.slot); return; }
      if (s.data) ui.ask('Write over this page?', `${pair(s.data.hero)}, ${s.data.meta.region}, ${clock(s.data.time)}. The old expedition is lost once the new one begins.`, [{ label: 'Keep it' }, { label: 'Write over it', danger: true, run: () => ui.go('select', String(s.slot)) }]); else ui.go('select', String(s.slot));
    } }));
  }
  const pick = fresh ? all.find((s) => !s.data && !s.error) ?? all[0] : saves(ui)[0] ?? all[0]; return { el, first: pick ? 'slot' + pick.slot : undefined };
}

// ---- choosing a pair -----------------------------------------------------------------------------------------------
let chosen = 0;
/** Large text on a small window: closes the column up until it fits, once per choice. */
function fitIn(e: HTMLElement): void { for (let z = 1; z > 0.64; z -= 0.06) { e.style.setProperty('--fit', z.toFixed(2)); if (!e.clientHeight || e.scrollHeight <= e.clientHeight + 1) return; } }
export function selectView(ui: UI, slot: number): View {
  const host = ui.host, el = make('v select', `<div class="sel-l"><header class="hd"><h1>Choose your pair</h1></header><div class="sel-list" data-g="pairs"></div></div><div class="sel-r"></div><div class="sel-c"><div class="sel-plays" data-g="plays"></div><div class="sel-go" data-g="go"></div></div><div class="sel-drag" data-own></div>${ui.foot([['confirm', 'Choose'], ['turn', 'Turn'], ['back', 'Back']])}`), list = $(el, '.sel-list'), right = $(el, '.sel-r'), rows: HTMLElement[] = [];
  const show = (i: number): void => {
    chosen = i; host.hall.focus(i); rows.forEach((r, k) => r.setAttribute('aria-selected', String(k === i))); const h = HEROES[HERO_IDS[i]], c = COMPANIONS[h.companion];
    right.innerHTML = `<section class="who h"><header>${emblem(h.id)}<div><h2>${esc(h.name)}</h2><p>${esc(h.title)}</p></div></header><p class="blurb">${esc(h.blurb)}</p><h3>${esc(h.style)}</h3><ul>${h.traits.map((t) => `<li>${esc(t)}</li>`).join('')}</ul><dl><dt>${esc(h.signatureName)}</dt><dd>${esc(h.signatureText)}</dd><dt>${esc(h.guard.name)}</dt><dd>${esc(h.guard.text)}</dd><dt>${esc(h.roll.name)}</dt><dd>${esc(h.roll.text)}</dd></dl></section>
<section class="who c"><header>${emblem(c.id)}<div><h2>${esc(c.name)}</h2><p>${esc(c.species)}</p></div></header><p class="blurb">${esc(c.blurb)}</p><dl>${c.abilities.map((a) => `<dt>${esc(a.name)}</dt><dd>${esc(a.text)}</dd>`).join('')}<dt>${esc(c.sense.name)}</dt><dd>${esc(c.sense.text)}</dd></dl></section>`; fitIn(right); right.classList.remove('in'); void right.offsetWidth; right.classList.add('in');
  };
  HERO_IDS.forEach((id, i) => { const h = HEROES[id], c = COMPANIONS[h.companion], r = make('prow', `${twoMarks(id)}<div><b>${esc(first(h.name))} and ${esc(c.name)}</b><p>${esc(h.title)}, ${esc(c.species.toLowerCase())}</p></div>`); rows.push(r); list.append(ui.act(r, 'pair' + i, { focus: () => { if (chosen !== i || !right.innerHTML) show(i); }, on: () => { host.sound('confirm'); ui.focusKey('begin', false); } })); });
  const plays = $(el, '.sel-plays'); for (const [a, l] of [['attack', 'Strike'], ['guard', 'Guard'], ['signature', 'Signature'], ['companion', 'Companion'], ['sense', 'Call']] as const) plays.append(ui.act(make('chip', esc(l)), 'play-' + a, { on: () => host.hall.play(a) }));
  $(el, '.sel-go').append(ui.act(make('begin', '<span>Begin the descent</span>'), 'begin', { on: () => { host.sound('begin'); host.newGame(slot, HERO_IDS[chosen]); } }));
  const drag = $(el, '.sel-drag'); let x = 0, held = false; drag.addEventListener('pointerdown', (e) => { held = true; x = e.clientX; drag.setPointerCapture(e.pointerId); }); drag.addEventListener('pointermove', (e) => { if (held) { host.hall.turn((e.clientX - x) * 0.008); x = e.clientX; } }); drag.addEventListener('pointerup', () => { held = false; }); drag.addEventListener('pointercancel', () => { held = false; });
  let spin = 0; show(chosen); return { el, first: 'pair' + chosen, ready: () => fitIn(right), changed: () => fitIn(right), nav: (n) => { if (n === 'prev' || n === 'next') { spin += n === 'next' ? 0.5 : -0.5; return true; } return false; }, update: (dt) => { if (Math.abs(spin) > 0.001) { const d = spin * Math.min(1, dt * 10); spin -= d; host.hall.turn(d); } } };
}

// ---- pause ---------------------------------------------------------------------------------------------------------
export function pauseView(ui: UI): View {
  const host = ui.host, s = host.sim, el = make('v pause sheet', `<header class="hd"><h1>Paused</h1></header><nav class="menu" data-g="menu"></nav><aside class="p-side"></aside>${ui.foot([['confirm', 'Choose'], ['back', 'Resume']])}`), m = $(el, '.menu'), add = (label: string, key: string, f: () => void): void => { m.append(ui.act(item(label), key, { on: f })); };
  add('Resume', 'resume', () => { host.sound('close'); ui.back(true); }); add('Inventory', 'inventory', () => ui.go('inventory')); add('Journal', 'journal', () => ui.go('journal')); add('Map', 'map', () => ui.go('map'));
  add('Save', 'save', () => { void host.save().then((r) => { if (r.ok) { host.sound('confirm'); ui.note('Saved', 'save'); } else { host.sound('error'); ui.note(r.reason ?? 'Saving is not possible right now.'); } }); });
  add('Return to the last waylight', 'waylight', () => ui.ask('Return to the last waylight?', 'You both wake beside its flame, rested. What you have found stays with you. Lesser creatures may have crept back.', [{ label: 'Stay here' }, { label: 'Return', run: () => host.lastWaylight() }]));
  add('Settings', 'settings', () => ui.go('settings')); add('Leave to title', 'title', () => ui.ask('Leave the expedition?', host.persistent ? 'Your place is saved as you go.' : 'This browser is not keeping data for this page. Progress will be lost when it closes.', [{ label: 'Stay' }, { label: 'Leave', run: () => host.toTitle() }]));
  if (s) { const o = s.objective(); $(el, '.p-side').innerHTML = `${twoMarks(s.hero.def.id)}<h2>${esc(o.title)}</h2><p>${esc(o.text)}</p>${o.hint ? `<p class="hint">${esc(o.hint)}</p>` : ''}<dl class="figs"><div><dt>Region</dt><dd>${esc(s.region.name)}</dd></div><div><dt>Bond level</dt><dd>${s.level}</dd></div><div><dt>Time below</dt><dd>${clock(s.playSeconds)}</dd></div></dl>`; }
  return { el, first: 'resume' };
}

// ---- trading and craft ---------------------------------------------------------------------------------------------
export function shopView(ui: UI, who: 'smith' | 'merchant'): View {
  const host = ui.host, s = host.sim, smith = who === 'smith', ids = (smith ? ['weapon_t2'] : ['draught']) as (keyof typeof RECIPES)[];
  const el = make('v shop sheet', `<header class="hd"><h1>${smith ? "Hesta's forge" : "Tobin's stores"}</h1><p>${smith ? 'Ore and quartz. You bring it, she beats it.' : 'Glowquartz in, emberroot out.'}</p></header><div class="offers" data-g="offers"></div><section class="purse"><h3>You are carrying</h3><div class="carry"></div></section>${ui.foot([['confirm', smith ? 'Forge' : 'Brew'], ['back', 'Leave']])}`), box = $(el, '.offers'); if (!s) return { el };
  for (const id of ids) {
    const r = RECIPES[id], have = s.items[id] ?? 0, max = ITEMS[id].max ? s.room(id) : 1, full = have >= max, name = id === 'weapon_t2' ? s.hero.def.weaponT2 : ITEMS[id].name, was = id === 'weapon_t2' ? `${s.hero.def.weaponName} becomes` : `You have ${have} of ${max}`;
    const e = make('offer', `<span class="of-ic">${icon(id === 'weapon_t2' ? weaponIcon(s.hero.def.id) : 'draught')}</span><div class="of-main"><p class="of-was">${esc(full && id === 'weapon_t2' ? 'Already forged' : was)}</p><b>${esc(name)}</b><p>${esc(ITEMS[id].text)}</p></div><ul class="cost">${Object.entries(r.cost).map(([k, n]) => `<li class="${(s.items[k] ?? 0) >= n ? 'ok' : 'short'}">${icon(ITEMS[k].icon)}<span>${esc(ITEMS[k].name)}</span><b>${s.items[k] ?? 0}<i>/${n}</i></b></li>`).join('')}</ul>`);
    box.append(ui.act(e, 'r-' + id, { disabled: () => (s.canCraft(id) ? false : full ? (id === 'weapon_t2' ? 'There is nothing more she can do for it.' : 'You cannot carry any more.') : 'You are short of what it needs.'), on: () => { if (s.craft(id)) { host.sound('confirm'); ui.refresh(); ui.note(id === 'weapon_t2' ? `${s.hero.def.weaponT2} is ready` : 'One more draught, still hot', id === 'weapon_t2' ? 'anvil' : 'draught'); } } }));
  }
  $(el, '.carry').innerHTML = ['ore', 'glowquartz', 'bronze', 'ironwood', 'draught'].map((k) => `<span>${icon(ITEMS[k].icon)}<b>${s.items[k] ?? 0}</b>${esc(ITEMS[k].name)}</span>`).join(''); return { el };
}

// ---- papers --------------------------------------------------------------------------------------------------------
export const isStone = (id: string): boolean => id.startsWith('tablet') || id === 'machine';
export const docHtml = (id: string): string => { const d = DOCS[id]; return d ? `<h2>${esc(d.title)}</h2>${d.body.map((p) => `<p${p.length > 20 && p === p.toUpperCase() ? ' class="runes"' : ''}>${esc(p)}</p>`).join('')}` : '<p>The page is blank.</p>'; };
export function docView(ui: UI, id: string): View {
  const el = make('v doc', `<article class="paper${isStone(id) ? ' stone' : ''} scroll" tabindex="-1">${docHtml(id)}</article>${ui.foot([['confirm', 'Put it away']])}`), p = $(el, '.paper'); ui.act(p, 'page', { on: () => ui.back() }); p.setAttribute('role', 'document');
  return { el, nav: (n) => { if ((n === 'up' || n === 'down') && p.scrollHeight > p.clientHeight + 2) { p.scrollBy({ top: (n === 'down' ? 1 : -1) * p.clientHeight * 0.3, behavior: 'smooth' }); return true; } return false; } };
}

// ---- endings and extras --------------------------------------------------------------------------------------------
export function summaryView(ui: UI): View {
  const host = ui.host, s = host.sim, el = make('v summary', `<div class="sm-in"><p class="l-ch">Chapter One</p><h1>${esc(QUEST_NAME)}</h1><div class="sm-figs"></div><section class="sm-next"><h2>${esc(EPILOGUE.title)}</h2><p>${esc(EPILOGUE.text)}</p></section><nav class="menu flat" data-g="menu"></nav></div>`), m = $(el, '.menu');
  if (s) {
    const t = s.stats, charms = ['relic_moon', 'relic_sun', 'relic_star', 'relic_cord'], got = charms.filter((c) => (s.items[c] ?? 0) > 0), fig = (ic: string, k: string, v: string): string => `<div>${icon(ic)}<b>${v}</b><span>${k}</span></div>`;
    $(el, '.sm-figs').innerHTML = `<div class="sm-pair">${twoMarks(s.hero.def.id)}<b>${esc(pair(s.hero.def.id))}</b></div><div class="figrow">${fig('clock', 'Time below', clock(s.playSeconds))}${fig('level', 'Bond level', String(s.level))}${fig('secret', 'Secrets found', `${t.secrets}<i> of ${s.secretsTotal()}</i>`)}${fig('skull', 'Creatures felled', String(t.kills))}${fig('fall', 'Falls and defeats', String(t.falls + t.deaths))}${fig('person', 'Brought home', s.has('miner_rescued') ? 'Joss' : 'No one')}</div><div class="sm-ch"><span>Relic charms</span>${charms.map((c) => `<i class="${got.includes(c) ? 'got' : ''}" title="${esc(got.includes(c) ? ITEMS[c].name : 'Not found')}">${icon(ITEMS[c].icon)}</i>`).join('')}<span>${got.length ? esc(got.map((c) => ITEMS[c].name).join(', ')) : 'None found. They are still down there.'}</span></div>`;
  }
  m.append(ui.act(item('Keep exploring'), 'stay', { on: () => { host.sound('close'); ui.back(true); } }), ui.act(item('Leave to title'), 'title', { on: () => { host.sound('confirm'); host.toTitle(); } })); const box = $(el, '.sm-in'), fit = (): void => { for (let z = 1; z > 0.46; z -= 0.06) { box.style.setProperty('zoom', z.toFixed(2)); if (box.getBoundingClientRect().height <= innerHeight * 0.93) return; } };
  return { el, first: 'stay', ready: fit, changed: fit };
}
export function creditsView(ui: UI): View {
  const row = (a: string, b: string): string => `<div><dt>${a}</dt><dd>${b}</dd></div>`;
  const el = make('v credits sheet', `<header class="hd"><h1>Credits</h1></header><div class="cr scroll"><p class="cr-lead">Hollowbound, Chapter One: ${esc(QUEST_NAME)}</p><p>The story, creatures, places, drawings, music and sounds were made for this game.</p><dl>${row('Display type', 'IM Fell DW Pica, revived by Igino Marini')}${row('Text type', 'Alegreya Sans, by Juan Pablo del Peral for Huerta Tipográfica')}${row('Rendering', 'three.js')}${row('Physics', 'Rapier')}${row('Pathfinding', 'Recast and Detour')}</dl><p class="cr-end">Full notices and licences are kept in docs/licenses. Our thanks to everyone who builds tools and gives them away.</p></div>${ui.foot([['back', 'Back']])}`); ui.act($(el, '.cr'), 'text', { on: () => ui.back() }); $(el, '.cr').setAttribute('role', 'document');
  const c = $(el, '.cr'); return { el, nav: (n) => { if (n === 'up' || n === 'down') { c.scrollBy({ top: (n === 'down' ? 1 : -1) * 90, behavior: 'smooth' }); return true; } return false; } };
}
export function padLostView(ui: UI): View {
  const el = make('v padlost', `<div class="m-card"><h2>The controller has gone quiet</h2><p>Reconnect it, or press any key to carry on with keyboard and mouse.</p><div class="m-opts" data-g="m"></div></div>`), go = (): void => { ui.host.sound('confirm'); ui.back(true); }; $(el, '.m-opts').append(ui.act(item('Carry on'), 'on', { on: go }));
  let done = false; const key = (e: Event): void => { if (done || (e.target as Element | null)?.closest?.('[data-f]')) return; done = true; setTimeout(() => { if (ui.screen === 'padlost') go(); }, 0); }; window.addEventListener('keydown', key);
  return { el, first: 'on', leave: () => window.removeEventListener('keydown', key), nav: () => { if (!done) { done = true; go(); } return true; } };
}
