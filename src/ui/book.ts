import { COMPANIONS } from '../data/companions.ts';
import { ITEMS, LEVELS } from '../data/items.ts';
import { STONES } from '../data/lessons.ts';
import { DOCS, QUEST, QUEST_NAME } from '../data/quest.ts';
import type { Sim } from '../sim/sim.ts';
import { regionAt } from '../world/layout.ts';
import { $, esc, make } from './dom.ts';
import { emblem, icon, sealMark, weaponIcon } from './icons.ts';
import { withGlyphs } from './glyphs.ts';
import { LORE } from './lore.ts';
import { SPOIL_IDS, SPOILS, WHET, type SpoilId } from '../data/spoils.ts';
import { docHtml, isStone } from './menus.ts';
import { visited } from './survey.ts';
import type { UI, View } from './ui.ts';

const first = (n: string): string => n.split(' ')[0], pc = (v: number): string => `${Math.round(v * 100)}%`;
const empty = (ui: UI, title: string): View => { const el = make('v sheet', `<header class="hd"><h1>${title}</h1><p>There is nothing written here yet</p></header>${ui.foot([['back', 'Back']])}`); return { el }; };

// ---- inventory -----------------------------------------------------------------------------------------------------
let page: 'pack' | 'pair' = 'pack';
export function inventoryView(ui: UI): View {
  const s = ui.host.sim; if (!s) return empty(ui, 'Inventory');
  const el = make('v inventory sheet', `<header class="hd"><h1>Inventory</h1></header><div class="set-tabs"></div><div class="inv-body"></div>${ui.foot(page === 'pack' ? [['confirm', 'Use or wear'], ['back', 'Close']] : [['back', 'Close']])}`); $(el, '.set-tabs').replaceWith(ui.tabs([{ id: 'pack', label: 'Pack' }, { id: 'pair', label: `${first(s.hero.def.name)} and ${s.comp.def.name}` }], page, (id) => { page = id as typeof page; ui.refresh(); }));
  return page === 'pack' ? pack(ui, s, el) : partners(ui, s, el);
}
const SHELF: [string, string[]][] = [['Supplies', ['draught']], ['Materials', ['ore', 'glowquartz', 'bronze', 'ironwood']], ['Gear', ['weapon', ...SPOIL_IDS.map((i) => 'spoil_' + i), 'mantle', 'war_belt', 'den_token']], ['Charms', ['relic_moon', 'relic_sun', 'relic_star', 'relic_cord']], ['Keepsakes', ['heartstone', 'vault_key', 'lore_tag']]];
function pack(ui: UI, s: Sim, el: HTMLElement): View {
  const h = s.hero.def, body = $(el, '.inv-body'), left = make('inv-l scroll'), right = make('inv-r'); body.append(left, right); let start = '';
  const detail = (ic: string, name: string, kind: string, txt: string, extra = ''): void => { right.innerHTML = `<div class="big">${icon(ic)}</div><p class="kind">${esc(kind)}</p><h2>${esc(name)}</h2><p>${esc(txt)}</p>${extra}`; };
  for (const [label, ids] of SHELF) {
    const own = ids.filter((i) => i === 'weapon' || (s.items[i] ?? 0) > 0), row = make('cells'); row.dataset.g = label; const count = label === 'Charms' ? `<span>${s.charms.length} of 2 worn</span>` : ''; const sec = make('shelf', `<h3>${label}${count}</h3>`); sec.append(row); left.append(sec);
    for (const id of own) {
      const arm = id === 'weapon' ? '' : id.startsWith('spoil_') ? id.slice(6) as SpoilId : null, d = arm === null ? ITEMS[id] : null, n = d ? s.items[id] : 1, more = s.spoils.owned.length > 0, held = arm !== null && s.spoils.wield === arm, worn = (d?.kind === 'charm' && s.charms.includes(id)) || (more && held), t2 = !!s.items.weapon_t2, c = make('cell' + (worn ? ' worn' : '') + (arm ? ' sp-' + arm : ''), `${icon(d?.icon ?? weaponIcon(h.id))}${n > 1 || d?.kind === 'material' || d?.kind === 'consumable' ? `<b>${n}</b>` : ''}`), name = d?.name ?? s.spoils.title(arm ?? ''); c.setAttribute('aria-label', name); start ||= id;
      row.append(ui.act(c, id, {
        focus: () => {
          if (!d) { const plus = (i: string): number => (i ? ITEMS['spoil_' + i].effect!.damage! + s.spoils.edge(i as SpoilId) * WHET : 0), dmg = 1 + s.bonus('damage') - plus(s.spoils.wield) + plus(arm!); detail(weaponIcon(h.id), name, arm ? 'Taken from an orc' : `${first(h.name)}'s own weapon`, arm ? `${SPOILS[arm].power} ${SPOILS[arm].story}` : t2 ? ITEMS.weapon_t2.text : h.style, `<dl class="figs"><div><dt>Strike</dt><dd>${Math.round(h.lights[0].dmg * dmg * (1 + (s.level - 1) * 0.05))}</dd></div><div><dt>Heavy</dt><dd>${Math.round(h.heavy.dmg * dmg * (1 + (s.level - 1) * 0.05))}</dd></div></dl>${more ? `<p class="act">${held ? `In ${first(h.name)}'s hands.` : 'Choose to fight with this one.'}</p>` : ''}`); return; }
          const a = d.kind === 'charm' ? (worn ? 'Worn. Choose to take it off.' : s.charms.length >= 2 ? `Choose to wear. ${ITEMS[s.charms[0]].name} comes off.` : 'Choose to wear.') : d.kind === 'consumable' ? (s.actor.hp >= s.actor.maxHp - 1 ? `${first(s.actor.def.name)} does not need one.` : `Choose to give one to ${first(s.actor.def.name)}.`) : id === 'mantle' || id === 'war_belt' ? `Worn by ${first(h.name)}.` : id === 'den_token' ? `Worn by ${s.comp.def.name}.` : '';
          detail(d.icon, d.name, { consumable: d.max ? `Supplies, ${n} of ${s.room(id)}` : 'Supplies', material: 'Material', charm: 'Charm', key: 'Keepsake', gear: 'Gear' }[d.kind], d.text, a ? `<p class="act">${esc(a)}</p>` : '');
        },
        on: () => {
          if (arm !== null) { if (!more) return; if (held) { ui.host.sound('error'); ui.note(`${first(h.name)} has it in hand`); } else if (s.spoils.take(arm)) { ui.host.sound('confirm'); ui.note(`${first(h.name)} takes up ${name.replace(/^(The|Twin) /, (w) => w.toLowerCase())}`, weaponIcon(h.id)); ui.refresh(); } return; }
          if (d?.kind === 'charm') { if (s.toggleCharm(id)) { ui.host.sound('confirm'); ui.refresh(); } }
          else if (d?.kind === 'consumable') { const a = s.actor, had = s.items[id]; if (a.hp >= a.maxHp - 1) { ui.host.sound('error'); ui.note(`${first(a.def.name)} is unhurt`); return; } s.heal(a); if (s.items[id] < had) { ui.host.sound('confirm'); ui.note(`${first(a.def.name)} drinks`, 'draught'); ui.refresh(); } else { ui.host.sound('error'); ui.note('Not just now'); } }
        },
      }));
    }
    if (label === 'Charms') for (let i = own.length; i < 3; i++) row.append(make('cell none')); else if (!own.length) row.append(make('nil', label === 'Keepsakes' ? 'Nothing yet' : label === 'Supplies' ? 'No draughts left' : 'None', 'p'));
  }
  return { el, first: start };
}
function partners(ui: UI, s: Sim, el: HTMLElement): View {
  const h = s.hero, c = s.comp, hd = h.def, cd = COMPANIONS[c.def.id], lv = s.level, up = 1 + (lv - 1) * 0.05, next = LEVELS[lv], body = $(el, '.inv-body'); body.classList.add('two');
  const f = (k: string, v: string, plus = false): string => `<div><dt>${k}</dt><dd${plus ? ' class="plus"' : ''}>${v}</dd></div>`, gear = (ic: string, n: string, t: string, has = true): string => `<li class="${has ? '' : 'no'}">${icon(ic)}<div><b>${esc(n)}</b><p>${esc(t)}</p></div></li>`, a = hd.armor + s.bonus('armor'), t2 = !!s.items.weapon_t2;
  const L = make('pcard h', `<header>${emblem(hd.id)}<div><h2>${esc(hd.name)}</h2><p>${esc(hd.title)}</p></div></header><dl class="figs">${f('Health', `${Math.ceil(h.hp)}<i> / ${h.maxHp}</i>`, s.bonus('hp') > 0)}${f('Stamina', String(h.maxStamina), s.bonus('stamina') > 0)}${f('Strike', String(Math.round(hd.lights[0].dmg * up * (1 + s.bonus('damage')))), s.bonus('damage') > 0)}${f('Heavy strike', String(Math.round(hd.heavy.dmg * up * (1 + s.bonus('damage')))), s.bonus('damage') > 0)}${f('Guard', `${Math.round(hd.guard.block * 100)}%`)}${f('Armour', pc(a), s.bonus('armor') > 0)}</dl><ul class="gear">${gear(weaponIcon(hd.id), s.spoils.title(), s.spoils.wield ? SPOILS[s.spoils.wield].power : t2 ? 'Reforged by Hesta' : hd.style)}${s.items.mantle ? gear('mantle', ITEMS.mantle.name, ITEMS.mantle.text) : gear('mantle', 'Travelling coat', 'Warm. Not much else.', false)}${s.items.war_belt ? gear('belt', ITEMS.war_belt.name, ITEMS.war_belt.text) : ''}${s.charms.map((k) => gear(ITEMS[k].icon, ITEMS[k].name, ITEMS[k].text)).join('')}</ul><dl class="arts"><dt>${esc(hd.signatureName)}</dt><dd>${esc(hd.signatureText)}</dd><dt>${esc(hd.guard.name)}</dt><dd>${esc(hd.guard.text)}</dd><dt>${esc(hd.roll.name)}</dt><dd>${esc(hd.roll.text)}</dd></dl>`);
  const R = make('pcard c', `<header>${emblem(cd.id)}<div><h2>${esc(cd.name)}</h2><p>${esc(cd.species)}</p></div></header><dl class="figs">${f('Health', `${Math.ceil(c.hp)}<i> / ${c.maxHp}</i>`)}${f('Stamina', String(c.maxStamina))}${f('Strike', String(Math.round(cd.light.dmg * up * (1 + s.bonus('companion')))), s.bonus('companion') > 0)}${f('Heavy strike', String(Math.round(cd.heavy.dmg * up * (1 + s.bonus('companion')))), s.bonus('companion') > 0)}${f('Pace', cd.flies ? 'On the wing' : cd.sprint >= 9 ? 'Very fast' : cd.sprint >= 8 ? 'Fast' : 'Steady')}${f('Call rests', `${cd.distract.cooldown} s`)}</dl><ul class="gear">${s.items.den_token ? gear('paw', ITEMS.den_token.name, ITEMS.den_token.text) : gear('paw', 'No charm', 'Nothing worn. Something suitable may turn up.', false)}</ul><dl class="arts">${cd.abilities.map((x) => `<dt>${esc(x.name)}</dt><dd>${esc(x.text)}</dd>`).join('')}<dt>${esc(cd.sense.name)}</dt><dd>${esc(cd.sense.text)}</dd></dl>`);
  const prev = LEVELS[lv - 1], bond = make('bond', `<span>Bond level ${lv}</span><div class="b-bar"><i style="transform:scaleX(${next ? ((s.xp - prev) / (next - prev)).toFixed(3) : 1})"></i></div><span>${next ? `${s.xp - prev} of ${next - prev} to the next` : 'As close as two can be'}</span>`);
  ui.act(L, 'hero', {}); ui.act(R, 'comp', {}); L.classList.add('scroll'); R.classList.add('scroll'); const g = make('pcards'); g.dataset.g = 'pair'; g.append(L, R); body.append(g, bond);
  return { el, first: 'hero', nav: (n) => { const p = ui.focused; if ((n === 'up' || n === 'down') && p && p.scrollHeight > p.clientHeight + 2) { p.scrollBy({ top: (n === 'down' ? 1 : -1) * 90, behavior: 'smooth' }); return true; } return n === 'up' || n === 'down'; } };
}

// ---- journal -------------------------------------------------------------------------------------------------------
let part: 'log' | 'moves' | 'papers' | 'lore' = 'log';
export function journalView(ui: UI): View {
  const s = ui.host.sim; if (!s) return empty(ui, 'Journal');
  const el = make('v journal sheet', `<header class="hd"><h1>Journal</h1></header><div class="set-tabs"></div><div class="jr-body"><div class="jr-l scroll" data-g="list"></div><div class="jr-p paper">${sealMark('j-seal')}<article class="jr-r scroll"></article></div></div>${ui.foot([...(part === 'papers' ? [['confirm', 'Read'] as [never, string]] : []), ['back', 'Close']])}`), list = $(el, '.jr-l'), right = $(el, '.jr-r'); let firstKey = '';
  $(el, '.set-tabs').replaceWith(ui.tabs([{ id: 'log', label: 'Expedition' }, { id: 'moves', label: 'Moves' }, { id: 'papers', label: 'Papers' }, { id: 'lore', label: 'Field notes' }], part, (id) => { part = id as typeof part; ui.refresh(); }));
  const row = (key: string, ic: string, t: string, cls: string, page_: () => string, stone = false, on?: () => void): void => { const e = make('jrow ' + cls, `${ic ? icon(ic) : ''}<span>${esc(t)}</span>`); firstKey ||= key; list.append(ui.act(e, key, { focus: () => { for (const x of list.querySelectorAll('.jrow')) x.setAttribute('aria-selected', String(x === e)); right.innerHTML = page_(); right.parentElement!.classList.toggle('stone', stone); right.scrollTop = 0; }, on })); };
  const none = (t: string): void => { list.append(ui.act(make('jrow none', `<span>${t}</span>`), 'none', {})); right.innerHTML = '<p class="blank">The rest of the page is empty.</p>'; };
  if (part === 'log') {
    const cur = s.story.finished ? -1 : QUEST.findIndex((q) => q.id === s.story.step.id), o = s.objective(); list.append(make('jr-h', esc(QUEST_NAME), 'h3'));
    if (s.story.finished) row('done', 'tick', 'Chapter complete', 'now', () => `<h2>${esc(QUEST_NAME)}</h2><p>We went down two and came back three. The seal is awake, and there is something green and living on the other side.</p><p class="onward">${esc(o.text)}</p>`);
    for (let i = cur < 0 ? QUEST.length - 1 : cur; i >= 0; i--) { const q = QUEST[i], now = i === cur, did = s.story.did(q); row('q-' + q.id, now ? 'focus' : did ? 'tick' : 'minus', q.title, now ? 'now' : 'past', () => `<h2>${esc(q.title)}</h2><p>${esc(s.story.fill(q.log))}</p>${now ? `<p class="onward">${esc(o.text)}</p>${o.hint ? `<p class="onward soft">${esc(o.hint)}</p>` : ''}` : did ? '<p class="tick">Done</p>' : '<p class="onward soft">Passed by</p>'}`); }
  } else if (part === 'moves') {
    const t = s.training, g = (x: string): string => withGlyphs(ui.host, s.story.fill(x)), at = (id: string): string => { const q = STONES.find((v) => v.steps[s.hero.def.id].some((k) => k.deed === id)); if (!q) return ''; const r = regionAt(q.p[0], q.p[1] + 0.5, q.p[2]); return visited(s, r.id) && (!q.need || s.has(q.need)) ? `The pilgrim stone at ${r.name} lets you practise it.` : 'A pilgrim stone further down lets you practise it.'; };
    for (const who of ['hero', 'comp'] as const) { const l = t.moves.filter((m) => m.who === who), d = who === 'hero' ? s.hero.def : s.comp.def; list.append(make('jr-h', `${esc(first(d.name))}, ${l.filter((m) => t.knows(m.id)).length} of ${l.length} done`, 'h3')); for (const m of l) { const did = t.knows(m.id), stone = at(m.id); row('m-' + m.id, did ? 'tick' : 'minus', s.story.fill(m.name), did ? 'past' : '', () => `<h2>${esc(s.story.fill(m.name))}</h2><p class="mv-k">${g(m.keys)}</p><p>${g(m.text)}</p>${did ? '<p class="tick">Done</p>' : '<p class="tick">Not done yet</p>'}${stone ? `<p class="onward">${esc(stone)}</p>` : ''}`); } }
  } else if (part === 'papers') {
    const got = Object.keys(DOCS).filter((d) => s.has('read_' + d)); for (const d of got) row('d-' + d, isStone(d) ? 'secret' : 'scroll', DOCS[d].title, '', () => docHtml(d), isStone(d), () => ui.go('doc', d)); if (!got.length) none('No papers yet. People leave them lying about.');
  } else { for (const g of ['People', 'Places', 'Creatures', 'The old kingdom'] as const) { const l = LORE.filter((x) => x.group === g && x.known(s)); if (!l.length) continue; list.append(make('jr-h', g, 'h3')); for (const x of l) row('l-' + x.id, x.icon, x.title, '', () => `<h2>${esc(x.title)}</h2>${x.body.map((b) => `<p>${esc(b)}</p>`).join('')}`); } }
  return { el, first: firstKey };
}
