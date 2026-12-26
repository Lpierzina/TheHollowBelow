/**
 * Human clip library: loader and samplers. Format (public/assets/anim/human.bin, written by tools/assets/anim/pack.py):
 *   u32 'HBAN', u32 version, u32 jsonBytes, json (space padded to 4), then per clip: int16 quats[n][22][3], int16 hips[n][3], uint8 chan[n][C].
 * Quaternions are parent-relative deltas in character axes (identity = rest pose), see tools/assets/anim/skel.py.
 */
import { clamp01, qnorm, type Arr } from './human_math.ts';

export const BONES = [
  'hips', 'spine1', 'spine2', 'chest', 'neck', 'head',
  'clavicle_l', 'upperarm_l', 'forearm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'forearm_r', 'hand_r',
  'thigh_l', 'calf_l', 'foot_l', 'toe_l', 'thigh_r', 'calf_r', 'foot_r', 'toe_r',
] as const;
export const PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20];
export const NB = BONES.length;
/** Pose layout: NB quaternions, hips offset (leg lengths), channels. */
export const HIPS = NB * 4;
export const CH = HIPS + 3;
export const CHANNELS = ['contactL', 'contactR', 'thumbL', 'indexL', 'gripL', 'thumbR', 'indexR', 'gripR', 'twoHand', 'handDist', 'look', 'lockFeet'] as const;
export const NC = CHANNELS.length;
export const C_CONTACT_L = CH, C_CONTACT_R = CH + 1, C_FINGERS = CH + 2, C_TWOHAND = CH + 8, C_HANDDIST = CH + 9, C_LOOK = CH + 10, C_LOCK = CH + 11;
export const STRIDE = CH + NC;

export interface HumanClip {
  name: string;
  n: number;
  fps: number;
  loop: boolean;
  /** Seconds. */
  dur: number;
  /** Times (s) of phase 0, 1, 2, 3 for attacks; [0, dur] for 0..1 actions. */
  marks: number[];
  /** Ground velocity of a locomotion cycle in leg lengths per second (x right-handed: + = character left). */
  vx: number; vz: number;
  data: Float32Array;
}

export interface HumanClipLibrary {
  leg: number;
  clips: Record<string, HumanClip>;
}

export function decodeHumanClips(buf: ArrayBuffer): HumanClipLibrary {
  const u = new Uint32Array(buf, 0, 3);
  if (u[0] !== 0x4e414248) throw new Error('human clips: bad magic');
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 12, u[2]))) as {
    leg: number; bones: string[]; channels: string[];
    clips: { name: string; n: number; fps: number; loop: boolean; marks: number[]; v: [number, number]; off: number }[];
  };
  if (head.bones.join() !== BONES.join() || head.channels.join() !== CHANNELS.join()) throw new Error('human clips: layout mismatch, rebuild human.bin');
  const base = 12 + u[2], clips: Record<string, HumanClip> = {};
  for (const c of head.clips) {
    const data = new Float32Array(c.n * STRIDE), q = new Int16Array(buf, base + c.off, c.n * NB * 3);
    const h = new Int16Array(buf, base + c.off + c.n * NB * 6, c.n * 3), ch = new Uint8Array(buf, base + c.off + c.n * (NB * 6 + 6), c.n * NC);
    for (let f = 0; f < c.n; f++) {
      const o = f * STRIDE;
      for (let b = 0; b < NB; b++) {
        const i = (f * NB + b) * 3, x = q[i] / 32767, y = q[i + 1] / 32767, z = q[i + 2] / 32767, p = o + b * 4;
        data[p] = x; data[p + 1] = y; data[p + 2] = z; data[p + 3] = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z)); qnorm(data, p);
      }
      for (let k = 0; k < 3; k++) data[o + HIPS + k] = h[f * 3 + k] / 16384;
      for (let k = 0; k < NC; k++) data[o + CH + k] = CHANNELS[k] === 'handDist' ? (ch[f * NC + k] - 128) / 100 : ch[f * NC + k] / (k >= 2 && k < 8 ? 200 : 255);
    }
    clips[c.name] = { name: c.name, n: c.n, fps: c.fps, loop: c.loop, dur: (c.loop ? c.n : c.n - 1) / c.fps, marks: c.marks, vx: c.v[0], vz: c.v[1], data };
  }
  return { leg: head.leg, clips };
}

export async function loadHumanClips(url: string): Promise<HumanClipLibrary> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`human clips: ${r.status} ${url}`);
  return decodeHumanClips(await r.arrayBuffer());
}

/** Adds clip pose at time t (s) with weight w into an accumulator (see beginBlend / endBlend). */
export function addSample(acc: Arr, clip: HumanClip, t: number, w: number): void {
  const n = clip.n; let f = t * clip.fps;
  if (clip.loop) { f %= n; if (f < 0) f += n; } else f = f < 0 ? 0 : f > n - 1 ? n - 1 : f;
  let i = Math.floor(f); const k = f - i; if (i >= n) i = 0; const j = i + 1 < n ? i + 1 : clip.loop ? 0 : i;
  const d = clip.data, a = i * STRIDE, b = j * STRIDE;
  for (let p = 0; p < HIPS; p += 4) {
    const s = d[a + p] * d[b + p] + d[a + p + 1] * d[b + p + 1] + d[a + p + 2] * d[b + p + 2] + d[a + p + 3] * d[b + p + 3] < 0 ? -k : k, r = 1 - k;
    const x = d[a + p] * r + d[b + p] * s, y = d[a + p + 1] * r + d[b + p + 1] * s, z = d[a + p + 2] * r + d[b + p + 2] * s, q = d[a + p + 3] * r + d[b + p + 3] * s;
    const g = x * acc[p] + y * acc[p + 1] + z * acc[p + 2] + q * acc[p + 3] < 0 ? -w : w;
    acc[p] += x * g; acc[p + 1] += y * g; acc[p + 2] += z * g; acc[p + 3] += q * g;
  }
  for (let p = HIPS; p < STRIDE; p++) acc[p] += (d[a + p] * (1 - k) + d[b + p] * k) * w;
}
export function beginBlend(acc: Arr): void { acc.fill(0); }
export function endBlend(acc: Arr): void { for (let p = 0; p < HIPS; p += 4) qnorm(acc, p); }
export function sample(out: Arr, clip: HumanClip, t: number): void { out.fill(0); addSample(out, clip, t, 1); endBlend(out); }

/** Clip time for a contract phase (0..1..2..3 for attacks, 0..1 otherwise). */
export function phaseTime(clip: HumanClip, phase: number): number {
  const m = clip.marks, n = m.length - 1;
  if (phase <= 0) return m[0];
  if (phase >= n) return m[n];
  const i = Math.floor(phase); return m[i] + (m[i + 1] - m[i]) * clamp01(phase - i);
}
