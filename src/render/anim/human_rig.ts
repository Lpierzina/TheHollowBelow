/** Binds the shared human skeleton of a loaded character: rest data, forward kinematics on character-space deltas, writing to bones. */
import { Quaternion, Vector3, type Object3D } from 'three';
import { BONES, C_FINGERS, HIPS, NB, PARENT, STRIDE } from './human_clips.ts';
import { qinvmul, qmul, qrot, type Arr } from './human_math.ts';

/** Curl angles (rad) at channel value 1: [first joint, second joint] for thumb, index, middle+ring+little. */
const CURL = [[0.55, 0.75], [1.15, 1.45], [1.25, 1.55]];
const FINGERS = ['thumb', 'index', 'grip'];

export interface SocketRest { ox: number; oy: number; oz: number; q: Float64Array }

export class HumanRig {
  readonly bones: Object3D[] = [];
  /** Global rest rotations and rest joint offsets from the parent, character axes. */
  readonly rest = new Float64Array(NB * 4);
  readonly off = new Float64Array(NB * 3);
  readonly hipX: number; readonly hipY: number; readonly hipZ: number;
  readonly leg: number; readonly arm: number;
  readonly thighLen: number; readonly calfLen: number; readonly upperLen: number; readonly foreLen: number;
  readonly ankleH: number;
  /** Uniform scale between bone space and the root object's space. */
  readonly scale: number;
  readonly sockR: SocketRest; readonly sockL: SocketRest;
  readonly eyeL: Object3D | null; readonly eyeR: Object3D | null; readonly jaw: Object3D | null;
  private readonly eyeRest = new Quaternion(); private readonly jawRest = new Quaternion();
  /** Global deltas and joint positions of the last fk(). */
  readonly D = new Float64Array(NB * 4);
  readonly P = new Float64Array(NB * 3);
  private readonly fingers: (Object3D | null)[] = [];
  private readonly fingerRest: Quaternion[] = [];
  private readonly t = new Float64Array(8);
  private readonly tq = new Quaternion();

  constructor(readonly root: Object3D) {
    const p = root.parent, pos = root.position.clone(), rot = root.quaternion.clone(), sc = root.scale.clone();
    if (p) p.remove(root);
    root.position.set(0, 0, 0); root.quaternion.identity(); root.scale.set(1, 1, 1); root.updateMatrixWorld(true);
    const q = new Quaternion(), v = new Vector3(), P = new Float64Array(NB * 3), s = new Vector3();
    BONES.forEach((name, i) => {
      const b = root.getObjectByName(name); if (!b) throw new Error(`human rig: bone ${name} missing`);
      this.bones.push(b); b.getWorldQuaternion(q).toArray(this.rest as unknown as number[], i * 4); b.getWorldPosition(v).toArray(P as unknown as number[], i * 3);
      const a = PARENT[i]; for (let k = 0; k < 3; k++) this.off[i * 3 + k] = a < 0 ? P[k] : P[i * 3 + k] - P[a * 3 + k];
    });
    this.scale = this.bones[0].parent!.getWorldScale(s).y;
    this.hipX = P[0]; this.hipY = P[1]; this.hipZ = P[2];
    const len = (i: number) => Math.hypot(this.off[i * 3], this.off[i * 3 + 1], this.off[i * 3 + 2]);
    this.thighLen = len(15); this.calfLen = len(16); this.leg = this.thighLen + this.calfLen; this.upperLen = len(8); this.foreLen = len(9); this.arm = this.upperLen + this.foreLen;
    this.ankleH = P[16 * 3 + 1];
    const sock = (side: 'l' | 'r', hand: number): SocketRest => {
      const o = root.getObjectByName('sock_hand_' + side); if (!o) return { ox: 0, oy: 0, oz: 0, q: new Float64Array([0, 0, 0, 1]) };
      o.getWorldPosition(v); const out = new Float64Array(4); o.getWorldQuaternion(q).toArray(out as unknown as number[]);
      return { ox: v.x - P[hand * 3], oy: v.y - P[hand * 3 + 1], oz: v.z - P[hand * 3 + 2], q: out };
    };
    this.sockL = sock('l', 9); this.sockR = sock('r', 13);
    this.eyeL = root.getObjectByName('eye_l') ?? null; this.eyeR = root.getObjectByName('eye_r') ?? null; this.jaw = root.getObjectByName('jaw') ?? null;
    if (this.eyeL) this.eyeRest.copy(this.eyeL.quaternion); if (this.jaw) this.jawRest.copy(this.jaw.quaternion);
    for (const side of ['l', 'r']) for (const f of FINGERS) for (const j of [1, 2]) { const b = root.getObjectByName(`${f}${j}_${side}`) ?? null; this.fingers.push(b); this.fingerRest.push(b ? b.quaternion.clone() : new Quaternion()); }
    root.position.copy(pos); root.quaternion.copy(rot); root.scale.copy(sc); if (p) p.add(root);
  }

  /** Global deltas and positions (character space, metres) of a pose. */
  fk(pose: Arr): void {
    const { D, P, off } = this;
    D[0] = pose[0]; D[1] = pose[1]; D[2] = pose[2]; D[3] = pose[3];
    P[0] = this.hipX + pose[HIPS] * this.leg; P[1] = this.hipY + pose[HIPS + 1] * this.leg; P[2] = this.hipZ + pose[HIPS + 2] * this.leg;
    for (let i = 1; i < NB; i++) this.fkBone(pose, i, D, P, off);
  }
  fkBone(pose: Arr, i: number, D = this.D, P = this.P, off = this.off): void {
    const p = PARENT[i]; qmul(D, i * 4, D, p * 4, pose, i * 4);
    qrot(P, i * 3, D, p * 4, off[i * 3], off[i * 3 + 1], off[i * 3 + 2]); P[i * 3] += P[p * 3]; P[i * 3 + 1] += P[p * 3 + 1]; P[i * 3 + 2] += P[p * 3 + 2];
  }

  /** Writes a pose to the scene graph: local = inverse(Rest_parent) * delta * Rest. */
  write(pose: Arr): void {
    const t = this.t, R = this.rest;
    for (let i = 0; i < NB; i++) {
      const p = PARENT[i];
      if (p < 0) qmul(t, 0, pose, 0, R, 0); else { qinvmul(t, 0, R, p * 4, pose, i * 4); qmul(t, 0, t, 0, R, i * 4); }
      this.bones[i].quaternion.set(t[0], t[1], t[2], t[3]);
    }
    const k = 1 / this.scale; this.bones[0].position.set((this.hipX + pose[HIPS] * this.leg) * k, (this.hipY + pose[HIPS + 1] * this.leg) * k, (this.hipZ + pose[HIPS + 2] * this.leg) * k);
    for (let i = 0; i < 12; i++) {
      const b = this.fingers[i]; if (!b) continue;
      const f = (i >> 1) % 3, side = i < 6 ? 0 : 1, a = (pose[C_FINGERS + side * 3 + f] - (f === 0 ? 0.2 : 0.12)) * CURL[f][i & 1] * 0.5;
      this.tq.set(Math.sin(a), 0, 0, Math.cos(a)); b.quaternion.copy(this.fingerRest[i]).multiply(this.tq);
    }
  }

  /** Eye direction relative to the head, radians (yaw + = left, pitch + = down), and jaw opening 0..1. */
  face(yaw: number, pitch: number, open: number): void {
    // eye local axes: +Y looks forward, X lateral, so yaw turns about local Z and pitch about local X
    if (this.eyeL && this.eyeR) {
      const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2);
      this.tq.set(sp * cy, -sp * sy, -cp * sy, cp * cy); this.eyeL.quaternion.copy(this.eyeRest).multiply(this.tq); this.eyeR.quaternion.copy(this.eyeL.quaternion);
    }
    if (this.jaw) { this.tq.set(Math.sin(open * 0.12), 0, 0, Math.cos(open * 0.12)); this.jaw.quaternion.copy(this.jawRest).multiply(this.tq); }
  }
}
export const POSE_SIZE = STRIDE;
