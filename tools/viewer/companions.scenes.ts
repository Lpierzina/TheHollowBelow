// Takes for the companion film strips: each mutates the view the way the simulation would.
import type { ActorView } from '../../src/render/anim/types';
import { COMPANIONS } from '../../src/data/companions.ts';
import type { CompanionId } from '../../src/world/entities.ts';

export type Scene = (t: number, v: ActorView, dt: number) => void;

const go = (v: ActorView, s: number, side = 0) => {
  v.vx = Math.sin(v.yaw) * s + Math.cos(v.yaw) * side; v.vz = Math.cos(v.yaw) * s - Math.sin(v.yaw) * side;
  const l = Math.hypot(s, side); v.localMoveX = l ? side / l : 0; v.localMoveZ = l ? s / l : 0;
};
const ramp = (t: number, a: number, b: number, x: number, y: number) => x + (y - x) * Math.min(1, Math.max(0, (t - a) / (b - a)));
const run = (s: number, turn = 0): Scene => (t, v) => { go(v, ramp(t, 0, 0.5, 0, s)); v.turnRate = turn * Math.min(1, t); };
/** Three-part attack timing starting at 0.5 s. */
const attack = (a: string, w = 0.35, act = 0.22, rec = 0.45, speed = 0): Scene => (t, v) => {
  const u = t - 0.5; go(v, speed);
  if (u < 0 || u > w + act + rec) { v.action = ''; v.phase = 0; return; }
  v.action = a; v.phase = u < w ? u / w : u < w + act ? 1 + (u - w) / act : 2 + (u - w - act) / rec;
};
const timed = (a: string, d = 1): Scene => (t, v) => { const u = (t - 0.5) / d; go(v, 0); if (u < 0 || u > 1) { v.action = ''; v.phase = 0; } else { v.action = a; v.phase = u; } };
const loop = (a: string): Scene => (t, v) => { go(v, 0); if (t < 0.5) { v.action = ''; v.phase = 0; } else { v.action = a; v.phase = t - 0.5; } };

/** A companion's own move with its own timing and its own rush, starting at 0.5 s. `room` is how far it gets before it stands against the enemy. */
const move = (who: CompanionId, k: 'light' | 'heavy' | 'light2' | 'heavy2', room = 0.7): Scene => {
  const a = COMPANIONS[who][k], take = attack(a.anim, a.windup, a.active, a.recover); let s = 0, gone = 0;
  return (t, v, dt) => {
    take(t, v, dt); const u = t - 0.5; if (t < 0.02) s = gone = 0;
    const want = u > a.windup * 0.7 && u < a.windup + a.active && gone < room ? a.lunge ?? 0 : 0; s += Math.max(-80 * dt, Math.min(80 * dt, want - s)); gone += s * dt; go(v, s);
  };
};
/** The spring out of harm's way as the simulation carries it: straight back, about three metres. */
const spring = (a: string, d = 0.42): Scene => {
  let s = 0;
  return (t, v, dt) => {
    const u = (t - 0.5) / d; if (t < 0.02) s = 0;
    if (u >= 0 && u <= 1) { v.action = a; v.phase = u; s = Math.min(s + 90 * dt, (a === 'hop' ? (u * d < 0.05 ? 0 : 9.4) : 8.4) * (1 - Math.max(0, u - 0.6))); } else { v.action = ''; v.phase = 0; s = Math.max(0, s - 28 * dt); }
    go(v, -s);
  };
};
const air = (v: ActorView) => { v.mode = 'fly'; if (v.y < 0.02) v.y = 1.4; };
const flying = (s: Scene, on = 0): Scene => (t, v, dt) => { s(t, v, dt); if (on && t < 0.6) go(v, on); air(v); v.vy = 0; };
let land0 = 0;
const dive = attack('dive', 0.4, 0.36, 0.5), peckf = attack('peck', 0.3, 0.2, 0.4), hitf = timed('hit', 0.5);

export const SCENES: Record<string, Scene> = {
  idle: (_t, v) => { go(v, 0); },
  look: (t, v) => { go(v, 0); v.look = { x: Math.sin(t * 1.2) * 3, y: 1.2, z: 2.2 }; v.alert = 0.8; },
  alert: (_t, v) => { go(v, 0); v.alert = 1; },
  creep: run(0.5), walk: run(1.2), fastwalk: run(1.8), trot: run(3), run: run(5.5), gallop: run(8), sprint: run(9.5),
  walkturn: run(1.2, 1.2), runturn: run(6, 1.6), spin: (t, v) => { go(v, 0); v.turnRate = t < 2.5 ? 1.8 : 0; },
  back: run(-0.9), strafe: (t, v) => go(v, 0, ramp(t, 0, 0.4, 0, 1)),
  stop: (t, v) => go(v, t < 1.2 ? ramp(t, 0, 0.4, 0, 3) : ramp(t, 1.2, 1.55, 3, 0)),
  accel: (t, v) => go(v, ramp(t, 0.3, 3.3, 0, 8)),
  stalk: (t, v) => { go(v, ramp(t, 0.3, 0.8, 0, 0.8)); v.crouch = true; }, crouch: (t, v) => { go(v, 0); v.crouch = t > 0.4; },
  slope: (t, v) => { go(v, ramp(t, 0, 0.5, 0, 1.4)); v.nx = 0; v.ny = Math.cos(0.4); v.nz = -Math.sin(0.4); },
  lope: run(5.1), bite: attack('bite'), claw: attack('claw'), clawg: attack('claw', 0.16, 0.12, 0.24), biteg: attack('bite', 0.18, 0.12, 0.26), pounce: attack('pounce', 0.45, 0.4, 0.5), slam: attack('slam', 0.5, 0.25, 0.6), bite_run: attack('bite', 0.35, 0.22, 0.45, 4),
  howl: timed('howl', 2.3), roar: timed('howl', 1.7), shakeoff: timed('shakeoff', 1.3), interact: timed('interact', 0.9), nuzzle: timed('nuzzle', 1.6), dodge: timed('dodge', 0.45), hit: timed('hit', 0.4), revive: (t, v) => {
    go(v, 0); if (t < 1.2) { v.mode = 'downed'; v.action = 'downed'; v.phase = Math.min(1, t); } else if (t < 3) { v.mode = 'ground'; v.action = 'revive'; v.phase = (t - 1.2) / 1.8; } else { v.action = ''; v.phase = 0; } },
  mantle: timed('climb', 0.8), brace: timed('brace', 0.8), growl: timed('brace', 1.5), land: timed('land', 0.35),
  dig: loop('dig'), scrabble: loop('scrabble'), rage: (t, v) => { go(v, 0); const k = t % 2.3; v.action = k < 1.78 ? 'rage' : ''; v.phase = k / 1.78; v.extra.rideT = k; }, rush: (t, v) => { go(v, 0); v.mode = 'air'; v.action = 'rush'; v.phase = (t / 0.4) % 1; v.vy = 0; }, sniff: loop('sniff'), sit: loop('sit'), rest: loop('rest'),
  guard: (t, v) => { go(v, 0); v.guard = t > 0.5; },
  downed: (t, v) => { go(v, 0); if (t > 0.5) { v.mode = 'downed'; v.action = 'downed'; v.phase = t - 0.5; } },
  climbrun: (t, v) => { v.mode = 'climb'; v.vx = v.vz = 0; v.vy = t < 0.5 ? 0 : 3.2; },
  climb: (t, v) => { v.mode = 'climb'; v.vx = v.vz = 0; v.vy = t < 0.5 ? 0 : 1.1; },
  jump: (t, v) => {
    go(v, 5); const u = t - 0.8;
    if (u < 0) { v.mode = 'ground'; v.vy = 0; v.y = 0; } else { v.vy = 4.6 - 14 * u; v.mode = v.y <= 0 && u > 0.2 ? 'ground' : 'air'; if (v.mode === 'ground') { v.vy = 0; v.y = 0; } }
  },
  // the second light and heavy of each; `_far`: nobody in the way, so the rush carries on to the end
  snap: move('fen', 'light2'), snap_far: move('fen', 'light2', 9), shake: move('fen', 'heavy2'), shake_far: move('fen', 'heavy2', 9), rake: move('onyx', 'light2'), rake_far: move('onyx', 'light2', 9), whirl: move('onyx', 'heavy2'), whirl_far: move('onyx', 'heavy2', 9),
  toss: move('bristle', 'light2'), toss_far: move('bristle', 'light2', 9), barrel: move('bristle', 'heavy2', 9), barrel_hit: move('bristle', 'heavy2', 1.5), evade: spring('hop'), dodgeback: spring('dodge'),
  // raven
  talons: move('rune', 'light2'), gust: move('rune', 'heavy2'), talonsfly: flying(move('rune', 'light2')), gustfly: flying(move('rune', 'heavy2')), talonscruise: flying(move('rune', 'light2', 9), 5), gustcruise: flying(move('rune', 'heavy2'), 5),
  hop: run(2.4), hopfast: run(3), strut: run(0.6), hopturn: run(2.2, 1.5),
  hover: (t, v) => { go(v, 0); air(v); v.vy = Math.sin(t * 6) * 0.2; }, slowfly: (t, v) => { go(v, 3); air(v); v.vy = 0; },
  cruise: (t, v) => { go(v, 8); air(v); v.vy = 0; }, fastfly: (t, v) => { go(v, 12.5); air(v); v.vy = 0; },
  glide: (t, v) => { go(v, 8); air(v); v.vy = -1.6; v.pitch = -0.2; },
  bank: (t, v) => { go(v, 8); air(v); v.vy = -0.6; v.turnRate = Math.sin(t * 1.3) * 2.6; v.roll += (Math.max(-0.95, Math.min(0.95, -v.turnRate * 0.32)) - v.roll) * 0.1; },
  climbout: (t, v) => { go(v, 6); air(v); v.vy = 4; v.pitch = 0.55; }, stoop: (t, v) => { const k = ramp(t, 0.6, 1.1, 0, 1); go(v, 9); air(v); v.vy = -8 * k; v.pitch = -0.75 * k; },
  takeoff: (t, v, dt) => {
    const u = t - 0.5; if (u < 0) { go(v, 0); v.mode = 'perch'; v.vy = 0; v.pitch = 0; return; }
    go(v, ramp(u, 0, 1.2, 0, 8)); air(v); v.vy = u < 0.05 ? 3.4 : v.vy + ((u < 0.9 ? 2.4 : 0) - v.vy) * (1 - Math.exp(-5 * dt)); v.action = u < 0.35 ? 'takeoff' : ''; v.phase = Math.min(1, u / 0.35); v.pitch += (Math.max(-1, Math.min(0.8, Math.atan2(v.vy, Math.max(v.speed, 2.5)))) - v.pitch) * (1 - Math.exp(-6 * dt)); },
  landing: (t, v) => {
    if (t < 0.02) v.y = 2.0;
    if (v.y > 0.0) { const k = ramp(t, 0.6, 1.5, 1, 0); go(v, 7 * k + 0.4); air(v); v.vy = t < 0.5 ? -0.4 : -1.45; v.pitch = -0.15; v.action = ''; land0 = t; }
    else { go(v, 0); v.vy = 0; v.y = 0; v.pitch = 0; const u = (t - land0) / 0.4; v.mode = 'ground'; v.action = u < 1 ? 'land' : ''; v.phase = Math.min(1, u); } },
  peck: attack('peck', 0.3, 0.2, 0.4), dive: (t, v, dt) => { dive(t, v, dt); air(v); const p = v.action ? v.phase : 0; go(v, p > 0.6 && p < 2 ? 11 : 2); v.vy = p > 0.7 && p < 2 ? -3.4 : p >= 2 ? 1.6 : 0; if (t < 0.02) v.y = 1.6; }, diveground: attack('dive', 0.4, 0.36, 0.5),
  peckfly: (t, v, dt) => { peckf(t, v, dt); air(v); v.vy = 0; }, hitfly: (t, v, dt) => { hitf(t, v, dt); air(v); v.vy = 0; },
  caw: timed('caw', 1.1), grab: timed('grab', 0.9), dropit: timed('drop', 0.8), preen: loop('preen'), perch: (t, v) => { go(v, 0); v.mode = 'perch'; }, grip: (t, v) => { go(v, 0); v.mode = 'perch'; v.extra.grip = 1; },
  tour: (t, v) => {
    const s = t % 24; v.crouch = false; v.guard = false; v.action = ''; v.phase = 0; v.turnRate = 0.4;
    if (s < 3) go(v, 0); else if (s < 7) go(v, 1.2); else if (s < 11) go(v, 3); else if (s < 15) go(v, 8); else if (s < 18) { go(v, 0.7); v.crouch = true; } else { go(v, 0); v.turnRate = 0; v.action = 'sniff'; v.phase = s - 18; }
  },
};
