import { SPOIL_IDS, SPOILS } from '../data/spoils.ts';
import { CINEMATICS } from '../data/cinematics.ts';
import { LEVELS } from '../data/items.ts';
import { HINTS } from '../data/quest.ts';
import { Enemy } from '../sim/enemy.ts';
import type { SimEvent } from '../sim/events.ts';
import { frail } from '../sim/prowl.ts';
import type { Sim } from '../sim/sim.ts';
import { $, css, esc, fill, html, make, on, text } from './dom.ts';
import { ga, refreshGlyphs, withGlyphs } from './glyphs.ts';
import { emblem, hasIcon, icon, sealMark, weaponIcon } from './icons.ts';
import type { UIHost } from './types.ts';
import type { UI } from './ui.ts';

const DEG = 180 / Math.PI, wrap = (d: number): number => ((d + 540) % 360 + 360) % 360 - 180, first = (n: string): string => n.split(' ')[0];
const RING = 2 * Math.PI * 21;
const ring = (cls: string): string => `<svg class="ring ${cls}" viewBox="0 0 48 48" aria-hidden="true"><circle class="r0" cx="24" cy="24" r="21"/><circle class="r1" cx="24" cy="24" r="21" stroke-dasharray="${RING.toFixed(2)}" stroke-dashoffset="${RING.toFixed(2)}" transform="rotate(-90 24 24)"/></svg>`;
const setRing = (e: HTMLElement | SVGElement, f: number): void => css(e, 'stroke-dashoffset', (RING * (1 - Math.min(1, Math.max(0, f)))).toFixed(1));
/** Seconds each part of a fade takes: in, held, out. A short one is a cut that hides a jump, so it starts black. */
const fadeShape = (t: number): [number, number] => (t < 1.3 ? [0.05, t * 0.45] : [Math.min(0.8, t * 0.24), t * 0.62]);

/** Shut while somebody has noticed nothing; the lid goes up and the eye fills as it does. */
const EYE = '<svg viewBox="0 0 32 20"><path class="w" d="M2 10Q16 -4 30 10Q16 24 2 10Z"/><circle class="p" cx="16" cy="10" r="4.6"/><path class="s" d="M3 9Q16 19 29 9M8 14L6 17.4M16 15.6V19.4M24 14L26 17.4"/></svg>';
/** Hints a fight hangs on do not wait behind others. */
const URGENT = ['conduit', 'scent', 'strike'];
interface Plate { el: HTMLElement; hp: HTMLElement; ghost: HTMLElement; st: HTMLElement; num: HTMLElement | null; shown: number }
interface Toast { el: HTMLElement; t: number; key: string }

/** Everything drawn over the running game. Reads the simulation once a frame and touches only what changed. */
export class Hud {
  readonly el = make('hudroot'); private readonly host: UIHost; private readonly ui: UI; private sim: Sim | null = null; private readonly hud = make('hud'); private readonly scene = make('scene'); private readonly fade_ = make('fade', '<p></p>');
  private plates: Record<'hl' | 'hm' | 'cl' | 'cm', Plate> | null = null; private pips: HTMLElement[] = []; private objT = 0; private objText = ''; private regionT = 0; private readonly toasts: Toast[] = []; private hintT = 0; private hintId = ''; private hintQ: string[] = []; private barkT = 0; private gap = 1; private barkQ: { who: string; text: string }[] = []; private savedT = 0; private fadeT = 0; private fadeD = 0; private hurtT = 0; private was = 99; private hurtWho: unknown = null; private xp = -1; private bondT = 0; private lineKey = ''; private cineId = ''; private rem = 10; private readonly out = { x: 0, y: 0, d: 0 }; private nums: { el: HTMLElement; ref: unknown }[] = []; private exposeMax = 1; private lx = 0; private ly = 0; private lid = 0; private visible = true; private queued: string | null = null; private readonly q: Record<string, HTMLElement> = {};
  constructor(ui: UI, host: UIHost) {
    this.ui = ui; this.host = host; const plate = (who: string, slot: string): string => `<div class="plate ${who} ${slot}" data-p="${who[0]}${slot[0]}"><div class="medal"></div><div class="bars"><div class="nm"></div><div class="hp"><i class="ghost"></i><i class="val"></i></div>${slot === 'lead' ? '<div class="st"><i></i></div>' : '<div class="ord"></div>'}</div></div>`;
    const ticks: string[] = []; for (let d = -360; d < 720; d += 15) { const m = ((d % 360) + 360) % 360, n = ({ 0: 'N', 90: 'E', 180: 'S', 270: 'W', 45: 'NE', 135: 'SE', 225: 'SW', 315: 'NW' } as Record<number, string>)[m]; ticks.push(`<i class="${n ? (n.length > 1 ? 'half' : 'card') : ''}" style="left:${((d + 360) * 0.36).toFixed(2)}rem">${n ?? ''}</i>`); }
    this.hud.innerHTML = `<div class="low"></div><div class="hurt"><svg viewBox="-50 -50 100 100"><path d="M-23 -42.1A48 48 0 0 1 23 -42.1A66 66 0 0 0 -23 -42.1Z"/></svg></div><div class="wmark obj-m"><svg viewBox="0 0 24 24"><path d="M12 3L20 12L12 21L4 12Z"/></svg></div><div class="wmark mate-m"><b></b></div><div class="wmark con-m"><i class="pulse"></i><svg class="dia" viewBox="0 0 24 24"><path d="M12 2L22 12L12 22L2 12Z"/><path class="in" d="M12 7.6L16.4 12L12 16.4L7.6 12Z"/></svg><svg class="arr" viewBox="0 0 24 24"><path d="M6 4L18 12L6 20Z"/></svg><span></span></div><div class="wmark spring-m"><i class="pulse"></i><span class="k">${ga(host, 'heavy')}</span><b></b></div><div class="wmark loot-m"><i class="pulse"></i><b></b><svg class="arr" viewBox="0 0 24 24"><path d="M6 4L18 12L6 20Z"/></svg><span></span></div><div class="eyes"></div><div class="lock"><svg viewBox="0 0 64 64"><path d="M32 3V11M32 53V61M3 32H11M53 32H61"/><path d="M19 9A26 26 0 0 0 9 19M45 9A26 26 0 0 1 55 19M9 45A26 26 0 0 0 19 55M55 45A26 26 0 0 1 45 55"/></svg><span class="lk"><i></i></span><span class="lw"></span></div><div class="aim"><i class="dot"></i><b></b><b></b><b></b><b></b><svg class="hm" viewBox="-20 -20 40 40"><path d="M-14 -14L-6 -6M14 -14L6 -6M-14 14L-6 6M14 14L6 6"/></svg>${ring('dw')}</div><div class="nums"></div>
<div class="obj"><h4></h4><p class="o-t"></p><p class="o-h"></p></div><div class="lesson"></div><div class="compass"><div class="c-win"><div class="c-strip">${ticks.join('')}</div></div><b class="c-now"></b><span class="c-obj"><svg viewBox="0 0 24 24"><path d="M12 3L20 12L12 21L4 12Z"/></svg></span><span class="c-mate"><svg viewBox="0 0 24 24"><path d="M12 6L19 18H5Z"/></svg></span><span class="c-dist"></span></div>
<div class="boss"><h4></h4><div class="bb"><i class="ghost"></i><i class="val"></i><b style="left:70%"></b><b style="left:34%"></b></div><p></p><div class="bx"><i></i></div></div><div class="region"><span></span><h2></h2><span></span></div>
<div class="notice"></div><div class="vitals">${plate('human', 'mate')}${plate('companion', 'mate')}${plate('human', 'lead')}${plate('companion', 'lead')}<div class="focus"><i></i><i></i><i></i></div><div class="bondln"><span></span><div class="b-bar"><i></i></div></div></div>
<div class="kit"><div class="sock lan"><div class="sk"></div><div class="gk">${ga(host, 'lantern')}</div></div><div class="sock call"><div class="sk">${ring('cd')}<i class="ci"></i></div><div class="gk">${ga(host, 'ability')}</div></div><div class="sock dr"><div class="sk">${icon('draught')}<b></b></div><div class="gk">${ga(host, 'heal')}</div></div><div class="sock wp"><div class="sk"></div><div class="wn"></div></div></div>
<div class="prompt"><span class="p-g">${ring('pg')}<span class="p-k">${ga(host, 'interact')}</span></span><span class="p-l"></span></div><div class="bark"><b></b><span></span></div><div class="hintbox"></div><div class="toasts"></div><div class="saved">${sealMark('ic')}<span>Saved</span></div>`;
    this.scene.innerHTML = `<div class="bar top"></div><div class="bar bot"></div><div class="ct"><h1></h1><p></p></div><div class="dlg"><h3></h3><p></p><div class="d-n"><span class="d-c"></span><span class="d-g">${ga(host, 'interact')}</span></div></div><div class="skip">${ga(host, 'interact')}<span>Skip</span></div>`;
    this.el.append(this.hud, this.scene, this.fade_); for (const s of ['.low', '.hurt', '.obj', '.lesson', '.obj h4', '.o-t', '.o-h', '.c-strip', '.c-obj', '.c-mate', '.c-dist', '.boss', '.boss h4', '.boss p', '.bb .val', '.bb .ghost', '.bx i', '.bx', '.region', '.region h2', '.notice', '.focus', '.bondln', '.bondln span', '.bondln i', '.lan', '.lan .sk', '.call', '.dr', '.dr b', '.wp', '.wp .sk', '.wn', '.prompt', '.p-l', '.p-g', '.bark', '.bark b', '.bark span', '.hintbox', '.toasts', '.saved', '.obj-m', '.mate-m', '.mate-m b', '.con-m', '.con-m span', '.con-m .arr', '.loot-m', '.loot-m b', '.loot-m span', '.loot-m .arr', '.spring-m', '.spring-m b', '.eyes', '.lock', '.lk i', '.lw', '.aim', '.aim .hm', '.aim .r1', '.nums', '.call .r1', '.ci', '.prompt .r1', '.compass']) this.q[s] = $(this.hud, s);
    for (const s of ['.ct', '.ct h1', '.ct p', '.dlg', '.dlg h3', '.dlg p', '.d-c', '.skip']) this.q[s] = $(this.scene, s); this.pips = [...this.hud.querySelectorAll<HTMLElement>('.focus i')]; for (let i = 0; i < 24; i++) { const e = make('', '', 'span'); this.q['.nums'].append(e); this.nums.push({ el: e, ref: null }); }
    for (let i = 0; i < 4; i++) { const e = make('wmark eye', EYE); this.q['.eyes'].append(e); this.eyes.push(e); }
  }
  private readonly eyes: HTMLElement[] = [];
  fit(): void { this.rem = parseFloat(document.documentElement.style.fontSize) || 10; }

  /** Names, emblems and bars for a newly started or loaded game. */
  /** Wipes everything passing from the glass at once, without fading, when an expedition starts, loads or is left. */
  clear(): void {
    this.el.classList.add('cut'); this.barkT = this.hintT = this.regionT = this.savedT = this.bondT = this.hurtT = this.objT = this.fadeD = 0; this.barkQ = []; this.hintQ = []; this.hintId = ''; this.queued = null; this.objText = ''; this.lineKey = this.cineId = ''; this.was = 99; for (const t of this.toasts) t.el.remove(); this.toasts.length = 0;
    this.lessonKey = ''; on(this.hud, 'learn', false); for (const k of ['.bark', '.lesson', '.hintbox', '.region', '.saved', '.bondln', '.hurt', '.boss', '.low', '.notice', '.prompt', '.lock', '.aim', '.obj-m', '.mate-m', '.con-m', '.loot-m', '.spring-m', '.ct', '.skip']) on(this.q[k], 'in', false); on(this.scene, 'in', false); css(this.fade_, 'opacity', '0'); css(this.fade_, 'visibility', 'hidden'); for (const n of this.nums) { n.ref = null; css(n.el, 'opacity', '0'); }
    void this.el.offsetWidth; this.el.classList.remove('cut');
  }
  private attach(s: Sim | null): void {
    this.clear(); this.sim = s; this.plates = null; this.xp = s?.xp ?? 0; if (!s) return;
    const get = (k: string): Plate => { const el = $(this.hud, `[data-p="${k}"]`), human = k[0] === 'h', id = human ? s.hero.def.id : s.comp.def.id; $(el, '.medal').innerHTML = emblem(id); $(el, '.nm').innerHTML = `<b>${esc(human ? first(s.hero.def.name) : s.comp.def.name)}</b><span class="hpn"></span>`; return { el, hp: $(el, '.hp .val'), ghost: $(el, '.ghost'), st: k[1] === 'l' ? $(el, '.st i') : $(el, '.ord'), num: k[1] === 'l' ? $(el, '.hpn') : null, shown: 1 }; };
    this.plates = { hl: get('hl'), hm: get('hm'), cl: get('cl'), cm: get('cm') };
  }

  // ---- events ------------------------------------------------------------------------------------------------
  event(e: SimEvent): void {
    if (this.host.sim !== this.sim) this.attach(this.host.sim);
    switch (e.t) {
      case 'toast': this.toast(e.text, e.sub, e.icon === 'spoil' ? weaponIcon(this.host.sim!.hero.def.id) : e.icon); break;
      case 'bark': if (this.host.settings.game.subtitles) { if (this.barkQ.length < 3) this.barkQ.push({ who: e.who, text: e.text }); if (this.barkT > 1.4) this.barkT = 1.4; } break;
      case 'hint': if (this.host.settings.game.hints && HINTS[e.id]) { if (URGENT.includes(e.id)) { this.hintQ = [e.id, ...this.hintQ.filter((x) => !URGENT.includes(x))]; this.hintT = Math.min(this.hintT, 0.3); } else this.hintQ.push(e.id); } break;
      case 'quest': this.objT = 9; break;
      case 'region': this.queued = e.name; break;
      case 'fade': this.fadeT = 0; this.fadeD = e.time; text($(this.fade_, 'p'), e.text ?? ''); break;
      case 'saved': this.savedT = 2.4; on(this.q['.saved'], 'in', true); break;
      case 'switch': this.was = 99; break;
      default: break;
    }
  }
  private toast(t: string, sub?: string, ic?: string): void {
    const old = this.toasts.find((x) => x.key === t); if (old) { old.t = Math.max(old.t, 3.2); return; } const el = make('toast', `${ic && hasIcon(ic) ? icon(ic) : '<i class="dot"></i>'}<div><b>${esc(t)}</b>${sub ? `<p>${esc(sub)}</p>` : ''}</div>`);
    this.q['.toasts'].append(el); void el.offsetWidth; el.classList.add('in'); this.toasts.push({ el, t: 3.4 + (sub ? Math.min(3, sub.length * 0.03) : 0), key: t }); if (this.toasts.length > 4) this.toasts[0].t = 0;
  }

  // ---- each frame --------------------------------------------------------------------------------------------
  update(dt: number, playing: boolean): void {
    const s = this.host.sim; if (s !== this.sim) this.attach(s); if (this.fadeD > 0) this.fades(playing ? dt : 0); const show = playing && !!s; if (show !== this.visible) { this.visible = show; on(this.el, 'hide', !show); } if (!show || !s || !this.plates) return;
    const scene = !!s.cine || !!s.dialogue; on(this.hud, 'hide', scene); this.scenes(s, scene); if (scene) return;
    this.vitals(s, dt); this.kit(s); this.objective(s, dt); this.lesson(s); this.compass(s); this.world(s, dt); this.prompt(s); this.boss(s, dt); this.timed(s, dt);
  }
  private fades(dt: number): void { this.fadeT += dt; const [a, b] = fadeShape(this.fadeD), t = this.fadeT, o = t < a ? t / a : t < b ? 1 : Math.max(0, 1 - (t - b) / (this.fadeD - b)); css(this.fade_, 'opacity', o.toFixed(3)); css(this.fade_, 'visibility', o > 0 ? 'visible' : 'hidden'); if (t >= this.fadeD) { this.fadeD = 0; css(this.fade_, 'opacity', '0'); css(this.fade_, 'visibility', 'hidden'); } }
  private scenes(s: Sim, active: boolean): void {
    const q = this.q, d = s.dialogue, c = s.cine; on(this.scene, 'in', active); on(this.scene, 'talk', !!d); if (!active) { this.cineId = ''; this.lineKey = ''; return; }
    if (c) { const def = CINEMATICS[c.id]; if (this.cineId !== c.id) { this.cineId = c.id; text(q['.ct h1'], def?.title ?? ''); text(q['.ct p'], def?.sub ?? ''); } const late = c.id === 'seal' || c.id === 'warden_wake' ? c.dur - 4.6 : 0.9; on(q['.ct'], 'in', !!def?.title && !d && c.t > late && c.t < late + Math.min(4, c.dur - 1.6)); on(q['.skip'], 'in', !d && c.t > 0.8 && c.dur - c.t > 0.5); } else { on(q['.ct'], 'in', false); on(q['.skip'], 'in', false); }
    on(q['.dlg'], 'in', !!d); if (d) { const l = d.lines[Math.min(d.i, d.lines.length - 1)], k = `${d.id}:${d.i}`; if (k !== this.lineKey) { this.lineKey = k; text(q['.dlg h3'], l.who); text(q['.dlg p'], l.text); on(q['.dlg'], 'narr', !l.who); text(q['.d-c'], d.lines.length > 1 ? `${d.i + 1} of ${d.lines.length}` : ''); const p = q['.dlg p']; p.classList.remove('ln'); void p.offsetWidth; p.classList.add('ln'); } }
  }
  private vitals(s: Sim, dt: number): void {
    const P = this.plates!, h = s.hero, c = s.comp, lead = s.control === 'human'; on(P.hl.el, 'on', lead); on(P.cl.el, 'on', !lead); on(P.hm.el, 'on', !lead); on(P.cm.el, 'on', lead);
    for (const [p, a] of [[P.hl, h], [P.hm, h], [P.cl, c], [P.cm, c]] as const) { const f = a.maxHp ? a.hp / a.maxHp : 0; fill(p.hp, f); if (f >= p.shown) p.shown = f; else p.shown = Math.max(f, p.shown - dt * (p.shown - f > 0.3 ? 0.6 : 0.22)); fill(p.ghost, p.shown); on(p.el, 'lowhp', f > 0 && f < 0.3); on(p.el, 'down', a.mode === 'downed'); if (p.num) text(p.num, `${Math.ceil(a.hp)}`); }
    fill(P.hl.st, h.stamina / h.maxStamina); fill(P.cl.st, c.stamina / c.maxStamina); on(P.hl.el, 'spent', h.exhausted); this.pips.forEach((p, i) => { on(p, 'yes', h.focus > i); css(p, '--m', h.focus === i ? (h.focusMeter / 5).toFixed(2) : '0'); }); on(this.q['.focus'], 'in', lead);
    const mate = s.partner, st = s.status, o = mate.mode === 'downed' ? 'Hurt' : s.order === 'stay' ? 'Waiting here' : st === 'wait' ? 'Cannot follow' : st === 'fight' ? 'Fighting' : st === 'help' ? 'Coming to you' : 'Following', ic = mate.mode === 'downed' ? 'cross' : s.order === 'stay' || st === 'wait' ? 'stay' : 'follow'; html(lead ? P.cm.st : P.hm.st, `${icon(ic)}<span>${o}</span>`);
    const f = s.actor.hp / s.actor.maxHp, low = s.actor.alive && f < 0.32; on(this.q['.low'], 'in', low); if (low) css(this.q['.low'], '--k', (1 - f / 0.32).toFixed(2));
    const a = s.actor; if (this.hurtWho === a && a.hurt < this.was - 0.02 && a.hurt < 0.2) this.hurt(a.push.x, a.push.z); this.hurtWho = a; this.was = a.hurt; if (this.hurtT > 0 && (this.hurtT -= dt) <= 0) on(this.q['.hurt'], 'in', false);
    if (s.xp !== this.xp) { if (s.xp > this.xp && this.xp >= 0) { this.bondT = 3.6; const l = s.level, a0 = LEVELS[l - 1], b0 = LEVELS[l]; text(this.q['.bondln span'], `Bond level ${l}`); fill(this.q['.bondln i'], b0 ? (s.xp - a0) / (b0 - a0) : 1); on(this.q['.bondln'], 'in', true); } this.xp = s.xp; } else if (this.bondT > 0 && (this.bondT -= dt) <= 0) on(this.q['.bondln'], 'in', false);
  }
  /** Points at where the blow came from; the push it gave leads straight back to it. */
  private hurt(px: number, pz: number): void { const e = this.q['.hurt'], l = Math.hypot(px, pz); on(e, 'all', l < 0.4); if (l >= 0.4) { const from = Math.atan2(-px, -pz); css(e, '--a', `${(-wrap((from - this.host.camYaw()) * DEG)).toFixed(0)}deg`); } e.classList.remove('in'); void e.offsetWidth; e.classList.add('in'); on(e, 'in', true); this.hurtT = 0.7; }
  private kit(s: Sim): void {
    const q = this.q, c = s.comp, cd = c.distractCd, d = s.items.draught ?? 0, human = s.control === 'human'; html(q['.lan .sk'], icon(s.lantern ? 'lantern' : 'lantern_off')); on(q['.lan'], 'lit', s.lantern); setRing(q['.call .r1'], cd > 0 ? 1 - cd / c.def.distract.cooldown : 0); on(q['.call'], 'off', cd > 0 || !c.alive); text(q['.dr b'], String(d)); on(q['.dr'], 'off', d < 1); html(q['.ci'], icon(c.def.flies ? 'feather' : 'paw')); html(q['.wp .sk'], icon(human ? weaponIcon(s.hero.def.id) : 'claw')); text(q['.wn'], human ? s.spoils.title() : c.def.species); on(q['.wp'], 't2', human && !s.spoils.wield && !!s.items.weapon_t2); for (const k of SPOIL_IDS) on(q['.wp'], 'sp-' + k, human && s.spoils.wield === k);
  }
  private objective(s: Sim, dt: number): void { const q = this.q, o = s.objective(), k = o.text + o.hint; if (k !== this.objText) { const fresh = this.objText !== ''; this.objText = k; text(q['.obj h4'], o.title); text(q['.o-t'], o.text); text(q['.o-h'], o.hint); this.objT = 9; if (fresh) { q['.obj'].classList.remove('new'); void q['.obj'].offsetWidth; q['.obj'].classList.add('new'); } } this.objT -= dt; if (s.story.conduit()) this.objT = Math.max(this.objT, 1); /* nothing gets on until this is understood */ if (this.objT < -30 && o.hint) this.objT = 9; /* whoever is still looking half a minute later is told again */ on(q['.obj'], 'quiet', this.objT <= 0); }
  private lessonKey = '';
  /** While an echo stands before them: what the stone wants to see, how far they have got, and who should do it. */
  private lesson(s: Sim): void {
    const t = s.training, e = this.q['.lesson'], v = t.view; on(e, 'in', !!v); on(this.hud, 'learn', !!v); if (!v) { this.lessonKey = ''; return; }
    const swap = t.swap, k = `${v.title}:${t.rev}:${swap ?? ''}`; if (k === this.lessonKey) return; this.lessonKey = k; const g = (x: string): string => withGlyphs(this.host, s.story.fill(x));
    e.innerHTML = `<h4>${icon('pilgrim')}${esc(v.title)}</h4><ol>${v.steps.map((q) => `<li class="${q.state}"><div class="l-n">${q.state === 'done' ? icon('tick') : '<i></i>'}<b>${esc(s.story.fill(q.move.name))}</b>${q.of > 1 && q.state !== 'next' ? `<span class="l-p">${Array.from({ length: q.of }, (_, i) => `<u class="${i < q.n ? 'yes' : ''}"></u>`).join('')}</span>` : ''}</div>${q.state === 'now' ? `<p class="l-k${swap ? ' l-s' : ''}">${swap ? g(`{switch} to go as ${swap === 'hero' ? '{h}' : '{c}'}`) : q.text ? '' : g(q.move.keys)}</p><p class="l-t">${g(q.text || q.move.text)}</p>` : ''}</li>`).join('')}</ol>`; refreshGlyphs(this.host, e);
  }
  private compass(s: Sim): void {
    const q = this.q, yaw = this.host.camYaw(), b = ((180 - yaw * DEG) % 360 + 360) % 360, K = 0.36 * this.rem, W = 21 * this.rem; css(q['.c-strip'], 'transform', `translateX(${(-(b + 360) * K).toFixed(1)}px)`); const a = s.actor.p, o = s.objective(), mk = this.host.settings.game.markers;
    const place = (e: HTMLElement, x: number, z: number): void => { const d = wrap(Math.atan2(x - a.x, -(z - a.z)) * DEG - b), px = Math.max(-W, Math.min(W, d * K)); css(e, 'transform', `translateX(${px.toFixed(1)}px)`); on(e, 'edge', Math.abs(d * K) > W); on(e, 'lf', d < 0); };
    on(q['.c-obj'], 'in', mk); on(q['.c-dist'], 'in', mk); if (mk) { place(q['.c-obj'], o.at.x, o.at.z); const dy = o.at.y - a.y, d = Math.hypot(o.at.x - a.x, dy, o.at.z - a.z); text(q['.c-dist'], d < 3 ? '' : `${Math.round(d)} m${dy > 3.5 ? ', above' : dy < -3.5 ? ', below' : ''}`); }
    const m = s.partner, far = Math.hypot(m.p.x - a.x, m.p.z - a.z) > 5; on(q['.c-mate'], 'in', far); on(q['.c-mate'], 'co', m === s.comp); if (far) place(q['.c-mate'], m.p.x, m.p.z);
  }
  private world(s: Sim, dt: number): void {
    const q = this.q, h = this.host, o = this.out, ob = s.objective(), a = s.actor.p, W = innerWidth, H = innerHeight, at = (e: HTMLElement, x: number, y: number): void => css(e, 'transform', `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`), inside = (m: number): boolean => o.x > m && o.x < W - m && o.y > m && o.y < H - m * 2;
    const d = Math.hypot(ob.at.x - a.x, ob.at.y - a.y, ob.at.z - a.z), g = h.settings.game.markers && !s.cine && !s.dialogue && s.control === 'companion' && !s.story.finished ? s.story.goal() : null, seen = h.settings.game.markers && !g?.through && d > 4 && !s.temp.has('boss_on') && h.project(ob.at.x, ob.at.y + 1.9, ob.at.z, o) && inside(6 * this.rem); on(q['.obj-m'], 'in', seen); if (seen) { at(q['.obj-m'], o.x, o.y); css(q['.obj-m'], '--o', this.objT > 0 ? '1' : '.6'); }
    // what the partner alone can get to is always marked once nothing is in between, and so is the conduit while the Warden's core is sealed: where it stands, or at the edge of the picture with an arrow that way
    const k = h.settings.game.markers && !s.cine && !s.dialogue ? s.story.conduit() ?? (g?.through ? { at: g.p, ready: true, name: g.name } : null) : null, kd = k ? Math.hypot(k.at.x - a.x, k.at.y - a.y, k.at.z - a.z) : 0, C = q['.con-m'], ks = !!k && kd > 2.6; on(C, 'in', ks);
    if (k && ks) {
      const front = h.project(k.at.x, k.at.y + 1.7, k.at.z, o), side = wrap(Math.atan2(k.at.x - a.x, -(k.at.z - a.z)) * DEG - (180 - h.camYaw() * DEG)); let x = front ? o.x : W / 2 + Math.sign(side) * W, y = front ? o.y : H * 0.46; const l = 7 * this.rem, b = 15 * this.rem, cx = Math.max(l, Math.min(W - l, x)), t = (cx < 50 * this.rem ? 32 : 17) * this.rem /* clear of the objective */, cy = Math.max(t, Math.min(H - b, y)), off = cx !== x || cy !== y;
      at(C, cx, cy); on(C, 'off', off); on(C, 'dim', !k.ready); if (off) css(q['.con-m .arr'], 'transform', `rotate(${(Math.atan2(y - cy, x - cx) * DEG).toFixed(0)}deg) translateX(2.6rem)`); text(q['.con-m span'], k.ready ? `${'name' in k ? k.name : 'Conduit'}, ${Math.round(kd)} m` : 'Conduit, charging');
    }
    // a weapon that fell is not to be missed: shown where it stands, and at the edge of the picture when it is out of view
    const lie = !s.cine && !s.dialogue ? s.spoils.lying.filter((l) => l.t > 0.75 && Math.abs(l.p.y - a.y) < 9).sort((u, v) => Math.hypot(u.p.x - a.x, u.p.z - a.z) - Math.hypot(v.p.x - a.x, v.p.z - a.z))[0] : undefined, ld = lie ? Math.hypot(lie.p.x - a.x, lie.p.y - a.y, lie.p.z - a.z) : 99, L = q['.loot-m'], ls = !!lie && ld < 45 && ld > 1.6; on(L, 'in', ls);
    if (lie && ls) { const front = h.project(lie.p.x, lie.p.y + 1.9, lie.p.z, o), side = wrap(Math.atan2(lie.p.x - a.x, -(lie.p.z - a.z)) * DEG - (180 - h.camYaw() * DEG)), x = front ? o.x : W / 2 + Math.sign(side) * W, y = front ? o.y : H * 0.55, l = 7 * this.rem, cx = Math.max(l, Math.min(W - l, x)), cy = Math.max(20 * this.rem, Math.min(H - 17 * this.rem, y)), off = cx !== x || cy !== y; at(L, cx, cy); on(L, 'off', off); if (off) css(q['.loot-m .arr'], 'transform', `rotate(${(Math.atan2(y - cy, x - cx) * DEG).toFixed(0)}deg) translateX(3.4rem)`); const key = lie.id + s.hero.def.id; if (key !== this.loot) { this.loot = key; L.classList.remove('sp-ember', 'sp-red', 'sp-storm', 'sp-pit'); L.classList.add('sp-' + lie.id); html(q['.loot-m b'], icon(weaponIcon(s.hero.def.id))); } text(q['.loot-m span'], `${SPOILS[lie.id].name[s.hero.def.id]}, ${Math.round(ld)} m`); }
    const m = s.partner, down = m.mode === 'downed', md = down && h.project(m.p.x, m.p.y + 1.2, m.p.z, o) && inside(4 * this.rem); on(q['.mate-m'], 'in', md); if (md) { at(q['.mate-m'], o.x, o.y); html(q['.mate-m b'], icon(m === s.comp ? 'paw' : 'person')); } on(q['.notice'], 'in', down); if (down) text(q['.notice'], `${first(m.def.name)} is hurt. Stand close and help them up`);
    const f = s.foeById(s.lockId), lk = !!f && h.project(f.p.x, f.p.y + f.height * (f.kind === 'warden' ? 0.62 : 0.55), f.p.z, o); on(q['.lock'], 'in', lk); if (lk && f) { const k = f.uid === this.lid ? Math.min(1, dt * 24) : 1; this.lid = f.uid; this.lx += (o.x - this.lx) * k; this.ly += (o.y - this.ly) * k; at(q['.lock'], this.lx, this.ly); fill(q['.lk i'], f.hp / f.maxHp); on(q['.lock'], 'big', f.kind === 'warden'); const w = f.kind === 'warden' ? null : s.spoils.carriedBy(f as Enemy), key = w ? s.hero.def.id + w : ''; if (key !== this.booty) { this.booty = key; const e = q['.lw']; e.className = 'lw' + (w ? ' sp-' + w : ''); e.innerHTML = w ? icon(weaponIcon(s.hero.def.id)) : ''; } }
    this.hunt(s, h.settings.game.markers && !s.cine && !s.dialogue, at);
    const X = q['.aim'], hero = s.hero, m2 = s.aim, sh = h.settings.game.crosshair && s.actor === hero && (!!m2 || (hero.aiming && !lk)) && !lk && !s.dialogue && !s.cine; on(X, 'in', sh);
    if (sh) { const ranged = hero.ready || !!hero.def.lights[0].proj, dr = hero.action?.drawn ?? 0; on(X, 'rdy', ranged && (hero.aiming || s.combatT > 0)); on(X, 'foe', !!m2?.foe); on(X, 'blk', ranged && !!m2 && !m2.clear); this.gap += ((hero.aiming ? 0.75 - dr * 0.42 : 1.15) + Math.min(1, hero.speed / 6) * 0.35 - this.gap) * Math.min(1, dt * 14); css(X, '--g', `${this.gap.toFixed(2)}rem`); setRing(q['.aim .r1'], dr > 0 ? dr : -1); on(X, 'full', dr >= 1); css(q['.aim .hm'], 'opacity', Math.min(1, s.mark.t * 6).toFixed(2)); on(q['.aim .hm'], 'crit', s.mark.crit); }
    const list = h.settings.game.damageNumbers ? h.numbers() : []; for (const n of this.nums) if (n.ref && !list.includes(n.ref as never)) { n.ref = null; css(n.el, 'opacity', '0'); }
    for (const t of list) { let n = this.nums.find((x) => x.ref === t); if (!n) { n = this.nums.find((x) => !x.ref); if (!n) break; n.ref = t; text(n.el, t.text); on(n.el, 'crit', t.kind === 'crit'); on(n.el, 'blk', t.kind === 'blocked'); } if (h.project(t.x, t.y, t.z, o)) { const pop = t.t < 0.09 ? 0.7 + t.t * 5 : Math.max(1, 1.15 - (t.t - 0.09) * 1.2); css(n.el, 'transform', `translate(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px) scale(${pop.toFixed(2)})`); css(n.el, 'opacity', Math.min(1, Math.max(0, (0.95 - t.t) * 3.4)).toFixed(2)); } else css(n.el, 'opacity', '0'); }
  }
  /** For whoever goes unseen: what each creature near by has noticed, and whom a pounce would reach. */
  /** What the one that is locked on has taken from somebody. */
  private loot = ''; private booty = '';
  private hunt(s: Sim, show: boolean, at: (e: HTMLElement, x: number, y: number) => void): void {
    const q = this.q, h = this.host, o = this.out, a = s.actor, M = q['.spring-m'], op = show ? a.prowl?.opening ?? null : null, f = op?.foe, seen = !!f && h.project(f.p.x, f.p.y + (f.kind === 'warden' ? 3.2 : f.height + 0.35), f.p.z, o); on(M, 'in', seen);
    if (op && seen) { at(M, Math.max(12 * this.rem, Math.min(innerWidth - 12 * this.rem, o.x)), Math.max(8 * this.rem, o.y)); text(q['.spring-m b'], op.kind === 'back' ? 'Onto its back' : op.kind === 'drag' ? 'Drag it away' : op.kind === 'arm' ? 'By the arm' : op.kind === 'maul' ? 'Tear into it' : op.kind === 'crawl' ? 'All over it' : op.kind === 'harry' ? 'In its face' : op.foe instanceof Enemy && !frail(op.foe) ? 'Pounce on it' : 'Take it down'); }
    let i = 0; if (show && (a.sneak || a.stalking)) for (const e of s.foes) {
      if (i >= this.eyes.length) break; if (!(e instanceof Enemy) || !e.alive || e.engaged || e === f || !s.visible(e) || Math.hypot(e.p.x - a.p.x, e.p.z - a.p.z) > 17 || !h.project(e.p.x, e.p.y + e.height + 0.4, e.p.z, o)) continue;
      const el = this.eyes[i++], w = e.wary; on(el, 'in', true); on(el, 'shut', w < 0.12); on(el, 'hot', w > 0.55); css(el, '--w', w.toFixed(2)); at(el, o.x, o.y);
    }
    for (; i < this.eyes.length; i++) on(this.eyes[i], 'in', false);
  }
  private prompt(s: Sim): void {
    const q = this.q, a = s.actor, act = a.action, work = act && !act.atk && act.done && act.dur >= 0.7 && act.dur < 60 && act.name !== 'drink' ? act.t / act.dur : -1, prog = s.digging && a === s.comp ? s.digging.t / s.digging.dur : work, p = s.prompt; const show = !!p || prog >= 0; on(q['.prompt'], 'in', show); on(q['.prompt'], 'busy', prog >= 0); setRing(q['.prompt .r1'], prog); if (p) { on(q['.prompt'], 'info', p.kind === 'info'); text(q['.p-l'], p.label); }
  }
  private boss(s: Sim, dt: number): void {
    const q = this.q, w = s.warden, live = !!w && w.alive && !w.asleep && s.temp.has('boss_on'); on(q['.boss'], 'in', live); on(q['.compass'], 'away', live); on(this.hud, 'duel', live); if (!live || !w) { this.exposeMax = 1; this.bossGhost = 1; return; }
    const f = w.hp / w.maxHp, open = w.exposed > 0, sealed = w.sealed; text(q['.boss h4'], w.name); fill(q['.bb .val'], f); this.bossGhost = this.bossGhost < f ? f : Math.max(f, this.bossGhost - dt * 0.12); fill(q['.bb .ghost'], this.bossGhost); on(q['.boss'], 'sealed', sealed); on(q['.boss'], 'open', open); if (open) this.exposeMax = Math.max(this.exposeMax, w.exposed); else this.exposeMax = 1; fill(q['.bx i'], open ? w.exposed / this.exposeMax : 0); text(q['.boss p'], open ? 'The core is open' : sealed ? 'The core is sealed' : '');
  }
  private bossGhost = 1;
  private timed(s: Sim, dt: number): void {
    const q = this.q;
    if (this.queued && this.regionT <= 0) { text(q['.region h2'], this.queued); this.queued = null; this.regionT = 4; on(q['.region'], 'in', true); } else if (this.regionT > 0 && (this.regionT -= dt) < 0.8) on(q['.region'], 'in', false);
    for (let i = this.toasts.length - 1; i >= 0; i--) { const t = this.toasts[i]; if ((t.t -= dt) <= 0) { this.toasts.splice(i, 1); t.el.classList.remove('in'); setTimeout(() => t.el.remove(), 260); } }
    if (this.barkT > 0) { if ((this.barkT -= dt) <= 0) on(q['.bark'], 'in', false); } else if (this.barkQ.length) { const b = this.barkQ.shift()!; text(q['.bark b'], b.who); text(q['.bark span'], b.text); on(q['.bark'], 'narr', !b.who); on(q['.bark'], 'in', true); this.barkT = 1.8 + b.text.length * 0.055; }
    if (this.hintT > 0) { this.hintT -= dt; if (s.temp.has('did_' + this.hintId)) this.hintT = Math.min(this.hintT, 0.6); if (this.hintT <= 0) { on(q['.hintbox'], 'in', false); this.hintT = -0.35; } } else if (this.hintT < 0) this.hintT = Math.min(0, this.hintT + dt); else if (this.hintQ.length) { this.hintId = this.hintQ.shift()!; const t = s.story.fill(HINTS[this.hintId]); q['.hintbox'].innerHTML = withGlyphs(this.host, t); refreshGlyphs(this.host, q['.hintbox']); on(q['.hintbox'], 'in', true); this.hintT = 6.5; }
    if (this.savedT > 0 && (this.savedT -= dt) <= 0) on(q['.saved'], 'in', false);
  }
}
