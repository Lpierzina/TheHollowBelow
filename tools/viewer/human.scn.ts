/** Scripted actor views for the human animation viewer: a tiny stand-in for the simulation. */
import type { HumanClipLibrary } from '../../src/render/anim/human_clips.ts';
import { restView, type ActorView } from '../../src/render/anim/types.ts';
import { haulAt, type Haul } from '../../src/sim/haul.ts';

/** Controls a scenario sets each step; velocities are world space, m/s. */
export interface Ctl { vx: number; vz: number; yaw: number; turn: number; guard: boolean; crouch: boolean; act: string; actT: number; dur: number[]; alert: number; look: ActorView['look']; accel: number; jump: boolean; tilt: [number, number]; tele: boolean; hurt: boolean; ledge: number; mode: ActorView['mode'] | ''; extra: Record<string, number> }
export interface Scenario { dur: number; step(t: number, c: Ctl, at: (time: number) => boolean): void }

/** Phase durations of timed actions in seconds (wind-up, active, recovery) or [total] or [] for loops. */
const DUR: Record<string, number[]> = { light1: [.16, .12, .26], light2: [.14, .12, .26], light3: [.2, .14, .36], heavy: [.42, .18, .5], shoot: [.34, .08, .34], cast: [.5, .2, .5], bash: [.2, .12, .34], light4: [.21, .12, .28], light5: [.19, .12, .28], light6: [.29, .14, .42], heavy2: [.44, .25, .5], dash: [.17, .18, .38], riposte: [.15, .14, .36], parry: [.32], stagger2: [.9], dodge: [.76], hit: [.35], stagger: [.9], downed: [1.2], revive: [1.3], interact: [.8], lever: [1.2], drink: [1.4], command: [1.1], jump: [.26], mantle: [.9], land: [.4], cheer: [1.7], crank: [], kneel_aid: [], talk: [], sit: [], aim: [] };
const run = (c: Ctl, x: number, z: number, face = true) => { c.vx = x; c.vz = z; if (face && Math.hypot(x, z) > .1) c.yaw = Math.atan2(x, z); };

/** Blows on the guard, from the left and the right in turn. */
const jolts = (t: number, c: Ctl, times: number[]) => { c.extra.jolt = 0; times.forEach((x, i) => { if (t >= x && t < x + .3) { c.extra.jolt = 1 - (t - x) / .3; c.extra.joltX = i % 2 ? -.8 : .8; } }); };
/** Forward drive of a blow begun at `from`: late in the wind-up and through the cut, as the simulation has it. */
const lunge = (t: number, c: Ctl, from: number, act: string, v: number) => { const [w, a] = DUR[act]; c.accel = 60; if (t > from + w * .55 && t < from + w + a) c.vz = v; };
/** Strings blows together, each cancelling the one before it as early as it may. */
const string = (t: number, c: Ctl, at: (time: number) => boolean, from: number, acts: string[], v = 2.6) => { for (const a of acts) { if (at(from)) c.act = a; lunge(t, c, from, a, a === 'light6' ? v * 1.8 : v); const d = DUR[a]; from += d[0] + d[1] + d[2] * .4; } };

export const SCENARIOS: Record<string, Scenario> = {
  stand: { dur: 8, step() { /* nothing at all */ } },
  startstop: { dur: 7, step(t, c) { run(c, 0, t < .6 ? 0 : t < 2 ? 1.5 : t < 3.4 ? 4 : t < 4.8 ? 5.9 : 0); } },
  turn: { dur: 5, step(t, c) { if (t < 1.4) run(c, 0, 4.4); else if (t < 2.6) run(c, 4.4, 0); else if (t < 3.8) run(c, -4.4, 0); else run(c, 0, 0); } },
  spin: { dur: 4, step(t, c) { c.turn = 5; c.yaw = t < .5 ? 0 : t < 2 ? 1.6 : t < 3 ? -1.4 : -1.4; c.alert = t > 1.9 ? 1 : 0; } },
  strafe: { dur: 6, step(t, c) { c.guard = true; c.yaw = 0; c.vx = t < .5 ? 0 : t < 1.7 ? -2.2 : t < 2.9 ? 0 : t < 4.1 ? 2.2 : 0; c.vz = t < 1.7 ? 0 : t < 2.9 ? -1.9 : t < 4.1 ? 0 : t < 5.3 ? 2.2 : 0; } },
  combo: { dur: 3, step(t, c, at) { c.alert = 1; if (at(.5)) c.act = 'light1'; if (at(.86)) c.act = 'light2'; if (at(1.2)) c.act = 'light3'; } },
  combomove: { dur: 3, step(t, c, at) { c.alert = 1; run(c, 0, t < 2.4 ? 3.4 : 0); if (at(.6)) c.act = 'light1'; if (at(.96)) c.act = 'light2'; if (at(1.3)) c.act = 'light3'; } },
  combo2: { dur: 2.8, step(t, c, at) { c.alert = 1; c.vz = 0; string(t, c, at, .5, ['light4', 'light5', 'light6']); } },
  crossed: { dur: 5.4, step(t, c, at) { c.alert = 1; c.vz = 0; string(t, c, at, .5, ['light1', 'light2', 'light6']); string(t, c, at, 3, ['light4', 'light5', 'light3']); } },
  swing: { dur: 5, step(t, c, at) { c.alert = 1; c.vz = 0; string(t, c, at, .5, ['light1', 'heavy2']); string(t, c, at, 2.8, ['light4', 'heavy2']); } },
  dash: { dur: 3, step(t, c, at) { c.alert = 1; run(c, 0, t < 1.2 ? 6.6 : 0); if (at(1.2)) c.act = 'dash'; if (t > 1.2 && t < 1.55) c.vz = 7.5; } },
  riposte: { dur: 3.4, step(t, c, at) { c.guard = t > .2 && t < 2.6 && !(t > .9 && t < 1.6); c.vz = 0; if (at(.7)) c.act = 'parry'; if (at(.9) || at(2.3)) c.act = 'riposte'; lunge(t, c, .9, 'riposte', 3.6); jolts(t, c, [.7, 2.1]); } },
  block: { dur: 4.6, step(t, c) { c.guard = t > .3; c.extra.stance = t > 2.3 ? 1 : 0; if (t > 2.2 && t < 2.32) c.guard = false; jolts(t, c, [1, 1.7, 3.1, 3.8]); } },
  tired: { dur: 6, step(t, c) { c.alert = t > 3 ? 1 : 0; c.extra.tired = Math.min(1, t); } },
  spun: { dur: 1.8, step(_t, c, at) { c.alert = 1; if (at(.4)) c.act = 'stagger2'; } },
  heavy: { dur: 2.6, step(_t, c, at) { c.alert = 1; if (at(.4)) c.act = 'heavy'; } },
  cast: { dur: 2.6, step(_t, c, at) { c.alert = 1; if (at(.4)) c.act = 'cast'; } },
  shoot: { dur: 2.4, step(t, c, at) { c.alert = 1; c.yaw = 0; c.extra.aimPitch = .3; c.vx = t > 1.2 ? -1.8 : 0; if (t < .8) c.act = 'aim'; if (at(.8) || at(1.6)) c.act = 'shoot'; } },
  bash: { dur: 2, step(t, c, at) { c.guard = t < 1.6; if (at(.6)) c.act = 'bash'; } },
  dodge: { dur: 5.2, step(t, c, at) { c.alert = 1; const k = Math.floor(t / 1.3), u = t - k * 1.3; c.yaw = k * Math.PI / 2; if (at(k * 1.3 + .3)) c.act = 'dodge'; const m = u > .3 && u < .95 ? 6.5 : 0; c.vx = Math.sin(c.yaw) * m; c.vz = Math.cos(c.yaw) * m; } },
  hit: { dur: 2.4, step(t, c, at) { c.alert = 1; if (at(.4)) { c.hurt = true; c.act = 'hit'; } if (at(1.1)) { c.hurt = true; c.extra.hitZ = 1; } if (at(1.6)) c.act = 'stagger'; if (t > 1.5) c.extra.hitZ = 0; } },
  lantern: { dur: 6, step(t, c, at) { c.extra.lantern = 1; run(c, 0, t < .8 ? 0 : t < 2.6 ? 1.6 : t < 4 ? 4.2 : 0); if (at(4.6)) c.act = 'light1'; } },
  slope: { dur: 4, step(t, c) { c.tilt = [.0, .42]; c.yaw = t < 1 ? 0 : t < 2 ? 1.5 : 0; run(c, 0, t > 2.4 ? 1.7 : 0, false); if (t > 2.4) c.yaw = 0; } },
  sideslope: { dur: 3, step(t, c) { c.tilt = [.42, 0]; c.yaw = 0; run(c, 0, t > 1.4 ? 1.6 : 0); } },
  jump: { dur: 2.6, step(t, c, at) { run(c, 0, 3.4 * +(t > .3 && t < 1.9)); if (at(.8)) { c.act = 'jump'; c.jump = true; } } },
  down: { dur: 5, step(t, c, at) { if (at(.4)) { c.mode = 'downed'; c.act = 'downed'; } if (at(2.2)) c.act = 'revive'; if (at(3.45)) c.mode = 'ground'; void t; } },
  dead: { dur: 2.4, step(_t, c, at) { if (at(.4)) c.mode = 'dead'; } },
  mantle: { dur: 2, step(t, c, at) { run(c, 0, t < .5 ? 3 : t > 1.5 ? 2 : 0); if (at(.5)) { c.act = 'jump'; c.jump = true; } if (at(.78)) { c.act = 'mantle'; c.ledge = 1.4; } } },
  mantlelow: { dur: 2, step(t, c, at) { run(c, 0, t < .5 ? 3 : t > 1.5 ? 2 : 0); if (at(.5)) { c.act = 'jump'; c.jump = true; } if (at(.7)) { c.act = 'mantle'; c.ledge = .65; } } },
  crouch: { dur: 4, step(t, c) { c.crouch = t > .5 && t < 3.3; run(c, 0, t > 1.2 && t < 2.8 ? 1.2 : 0); } },
  npc: { dur: 24, step(t, c) { c.look = t > 14 && t < 19 ? { x: 2.5, y: 1.5, z: 1.5 } : null; } },
  talk: { dur: 8, step(t, c) { c.act = t < 7 ? 'talk' : ''; c.look = { x: .6, y: 1.7, z: 3 }; } },
  work: { dur: 9, step(t, c, at) { if (at(.3)) c.act = 'interact'; if (at(1.4)) c.act = 'lever'; if (t > 2.8 && t < 4.4) c.act = 'crank'; else if (t > 4.6 && t < 6.4) c.act = 'kneel_aid'; else if (at(4.4) || at(6.4)) c.act = ''; if (at(6.8)) c.act = 'drink'; if (at(8.2)) c.act = 'cheer'; } },
  command: { dur: 2.4, step(t, c, at) { run(c, 0, t > 1.4 ? 2 : 0); if (at(.4)) c.act = 'command'; } },
  lids: { dur: 4, step(t, c) { c.extra.lids = Math.min(1, t / 3); c.look = { x: 0, y: 1.72, z: 6 }; } },
  climb: { dur: 3, step(t, c) { c.mode = t > .5 && t < 2.4 ? 'climb' : 'ground'; Object.assign(c.extra, { lx: 0, ly: 0, lz: .37, lh: 4 }); } },
  mash: { dur: 12, step(t, c) { // random inputs, deterministic
    const k = Math.floor(t / .23), r = (n: number) => { const s = Math.sin(k * 127.1 + n * 311.7) * 43758.5453; return s - Math.floor(s); };
    if (Math.floor((t - .001) / .23) !== k || t < .02) { c.act = ['', '', 'light1', 'light2', 'light3', 'heavy', 'dodge', 'shoot', 'cast', 'bash', 'drink', 'stagger', 'command'][Math.floor(r(1) * 13)]; c.guard = r(2) > .75; c.crouch = r(3) > .85; const a = r(4) * 6.283, s = r(5) > .3 ? 5.5 * r(6) : 0; run(c, Math.sin(a) * s, Math.cos(a) * s, r(7) > .4); c.alert = r(8) > .5 ? 1 : 0; c.extra.lantern = +(r(9) > .5); if (r(10) > .85) c.hurt = true; }
  } },
  wind: { dur: 6, step(t, c) { c.extra.windX = t > 1.5 ? 3.5 : 0; c.extra.windZ = t > 3.5 ? -5 : 0; } },
  teleport: { dur: 3, step(t, c, at) { run(c, 0, 4.4); if (at(1.5)) c.tele = true; } },
};

export class Sim {
  readonly v = restView('human'); t = 0; ended = false;
  private readonly c: Ctl = { vx: 0, vz: 0, yaw: 0, turn: 11, guard: false, crouch: false, act: '', actT: 0, dur: [], alert: 0, look: null, accel: 28, jump: false, tilt: [0, 0], tele: false, hurt: false, ledge: 0, mode: '', extra: {} };
  private last = ''; private lastT = 0; private air = false; ledge: { y0: number; z0: number; h: number; m: Haul } | null = null; private floorY = 0;
  constructor(readonly s: Scenario, readonly lib: HumanClipLibrary) {}
  step(dt: number): ActorView {
    const { c, v } = this, t0 = this.t, t = (this.t += dt); let trig = false; const before = c.act; c.hurt = c.jump = c.tele = false; v.extra = c.extra;
    this.s.step(t, c, (x) => { const h = t0 < x && t >= x; if (h) trig = true; return h; });
    if (c.act !== before || (trig && c.act !== '' && c.act !== this.last)) this.lastT = 0; else if (c.act) this.lastT += dt; this.last = c.act;
    v.action = c.act; v.phase = 0;
    if (c.act) { const d = DUR[c.act] ?? [1]; let r = this.lastT, i = 0; if (!d.length) v.phase = r; else { while (i < d.length && r >= d[i]) r -= d[i++]; if (i >= d.length) { c.act = v.action = this.last = ''; } else v.phase = i + r / d[i]; } }
    v.guard = c.guard; v.crouch = c.crouch; v.alert = c.alert; v.look = c.look; v.hurt = c.hurt ? 0 : v.hurt + dt;
    const ex = c.vx - v.vx, ez = c.vz - v.vz, e = Math.hypot(ex, ez), m = Math.min(1, (c.accel * dt) / (e || 1)); v.vx += ex * m; v.vz += ez * m;
    let dy = c.yaw - v.yaw; dy -= Math.PI * 2 * Math.round(dy / (Math.PI * 2)); const ty = Math.max(-c.turn * dt, Math.min(c.turn * dt, dy)); v.turnRate = ty / dt; v.yaw += ty;
    v.x += v.vx * dt; v.z += v.vz * dt; if (c.tele) v.x += 8; v.speed = Math.hypot(v.vx, v.vz);
    if (c.ledge) { this.ledge = { y0: v.y, z0: v.z, h: c.ledge, m: { x: v.x, y: v.y, z: v.z, dx: 0, dz: 1, far: 0.45, h: c.ledge, on: 0.34, end: v.y + c.ledge, t: 0, dur: 0.9 } }; c.ledge = 0; }
    if (this.ledge && v.action === 'mantle') { const L = this.ledge, q = haulAt(L.m, v.phase, { x: 0, y: 0, z: 0 }); v.vx = v.vy = v.vz = 0; v.y = q.y; v.z = q.z; Object.assign(v.extra, { lx: v.x, ly: L.y0 + L.h, lz: L.z0 + L.m.far, lh: L.h }); this.air = true; this.floorY = L.y0 + L.h; }
    else if (this.ledge && this.floorY > 0 && this.air) { this.air = false; v.y = this.floorY; v.vy = 0; }
    if (c.jump) { v.vy = 4.9; this.air = true; } if (this.air && v.action !== 'mantle') { v.vy -= 13 * dt; v.y += v.vy * dt; if (v.y <= this.floorY && v.vy < 0) { v.y = this.floorY; v.vy = 0; this.air = false; c.act = this.last = 'land'; this.lastT = 0; v.action = 'land'; v.phase = 0; } }
    v.mode = c.mode || (this.air ? 'air' : 'ground'); if (v.mode === 'climb') { v.vy = 1.1; v.y += v.vy * dt; } else if (!this.air) { v.vy = 0; }
    const n = Math.hypot(c.tilt[0], 1, c.tilt[1]); v.nx = -c.tilt[0] / n; v.ny = 1 / n; v.nz = -c.tilt[1] / n; if (c.tilt[0] || c.tilt[1]) v.y = c.tilt[0] * v.x + c.tilt[1] * v.z;
    const s = v.speed > .05 ? 1 / v.speed : 0, cy = Math.cos(v.yaw), sy = Math.sin(v.yaw); v.localMoveX = -(v.vx * cy - v.vz * sy) * s; v.localMoveZ = (v.vx * sy + v.vz * cy) * s; return v;
  }
}

/** A scene for any single action: do_<action>_<seconds>[_<active>_<recovery>][_o (other weapon)][_g<n> (axes away)][_v<speed>], read from its name. */
export function doing(name: string): void {
  const m = /^do_(.+?)_([\d.]+)(?:_([\d.]+)_([\d.]+))?(_o)?(?:_g(\d))?(?:_v(-?[\d.]+))?$/.exec(name); if (!m) throw new Error('cannot read ' + name); const act = m[1], d = m[3] ? [+m[2], +m[3], +m[4]] : [+m[2]], all = d.reduce((a, b) => a + b, 0);
  DUR[act] = d; SCENARIOS[name] = { dur: all + 0.5, step(t, c, at) { c.alert = 1; c.vx = 0; c.vz = +(m[7] ?? 0); c.extra.other = m[5] ? 1 : 0; c.extra.gone = +(m[6] ?? 0); if (act !== 'none' && at(0.25)) c.act = act; } };
}
