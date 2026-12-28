import type { Object3D } from 'three';

/** Snapshot of a simulated actor handed to the render layer each frame (already interpolated). */
export interface ActorView {
  kind: string;
  x: number; y: number; z: number;
  /** Heading in radians. 0 faces +Z, positive turns toward +X (three.js rotation.y). */
  yaw: number;
  /** Raven flight attitude; 0 for walkers. Positive pitch = nose up. */
  pitch: number; roll: number;
  vx: number; vy: number; vz: number;
  /** Horizontal speed in m/s and turn rate in rad/s. */
  speed: number; turnRate: number;
  /** Move direction relative to facing: x = right(+)/left(-), z = forward(+)/back(-). Unit length or 0. */
  localMoveX: number; localMoveZ: number;
  mode: 'ground' | 'air' | 'climb' | 'fly' | 'perch' | 'downed' | 'dead';
  crouch: boolean;
  /** Current action name or '' (see docs/ASSET_SPEC.md for the vocabulary per kind). */
  action: string;
  /**
   * Action phase. Attacks: 0..1 wind-up, 1..2 active (damage), 2..3 recovery.
   * All other timed actions: 0..1. Looping actions (dig, crank, sniff, talk...): seconds elapsed.
   */
  phase: number;
  /** Seconds since last hit taken (large when never). */
  hurt: number;
  guard: boolean;
  /** 0 calm .. 1 fully alert / hostile. */
  alert: number;
  /** World-space point of interest for head tracking, if any. */
  look: { x: number; y: number; z: number } | null;
  /** What the hands hold on to, in the world: left x y z and how firmly 0..1, right the same, then the direction of the bar in them, 0 0 0 when there is none. */
  grip?: Float32Array | null;
  /** Ground normal under the actor. */
  nx: number; ny: number; nz: number;
  /** Health 0..1, and free-form numeric extras (boss core exposure, shell crack amount, ...). */
  hp: number;
  extra: Record<string, number>;
}

export interface Animator {
  /** Root object whose position/rotation is owned by the caller; animators only touch bones/children. */
  readonly root: Object3D;
  update(dt: number, v: ActorView): void;
}

export function restView(kind: string): ActorView {
  return {
    kind, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, speed: 0, turnRate: 0,
    localMoveX: 0, localMoveZ: 0, mode: 'ground', crouch: false, action: '', phase: 0, hurt: 99, guard: false,
    alert: 0, look: null, nx: 0, ny: 1, nz: 0, hp: 1, extra: {},
  };
}
