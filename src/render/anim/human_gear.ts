/**
 * Keeps weapons and the lantern on the right sockets while the animator runs. Works on the named nodes of gear.glb; missing nodes are
 * simply skipped. The lantern hangs upright from the hand on a damped pendulum, the arrow is laid from the string hand over the bow grip.
 */
import { Quaternion, Vector3, type Object3D } from 'three';
import { approach, smooth01 } from './human_math.ts';
import type { HumanRig } from './human_rig.ts';
import type { ActionDef, HumanStyle } from './human_style.ts';
import type { ActorView } from './types.ts';

const smooth = (a: number, b: number, x: number): number => smooth01((x - a) / (b - a));

type Slot = 'sock_hand_r' | 'sock_hand_l' | 'sock_back' | 'sock_hip_l' | 'sock_hip_r' | 'sock_lantern' | '';
interface Item { node: Object3D; at: Slot }
interface State { readonly armed: boolean; readonly lanternInHand: boolean; readonly root: Object3D }

export class HumanGear {
  private readonly items: Record<string, Item> = {};
  private readonly socks: Record<string, Object3D | null> = {};
  private ax = 0; private az = 0; private wx = 0; private wz = 0; private readonly last = new Vector3(); private fresh = true;
  private readonly staff: boolean; private readonly hips: Object3D | null; private tilt = 0; private readonly w = new Quaternion();
  private readonly p = new Vector3(); private readonly q = new Quaternion(); private readonly r = new Quaternion(); private readonly d = new Vector3(); private readonly up = new Vector3(0, 1, 0);

  constructor(rig: HumanRig, style: HumanStyle, gear: Object3D, tier: number) {
    this.staff = style === 'elara'; this.hips = rig.root.getObjectByName('hips') ?? null;
    for (const n of ['sock_hand_r', 'sock_hand_l', 'sock_back', 'sock_hip_l', 'sock_hip_r', 'sock_lantern']) this.socks[n] = rig.root.getObjectByName(n) ?? null;
    const add = (key: string, name: string) => { const src = (tier > 1 ? gear.getObjectByName(name + '_t2') : null) ?? gear.getObjectByName(name); if (!src) return; const node = src.clone(); node.position.set(0, 0, 0); node.quaternion.identity(); this.items[key] = { node, at: '' }; };
    if (style === 'kael') { add('main', 'kael_sword'); add('bow', 'kael_bow'); add('arrow', 'kael_arrow'); }
    if (style === 'nyra') { add('main', 'nyra_blade'); add('off', 'nyra_blade'); add('knifeR', 'nyra_knife'); add('knifeL', 'nyra_knife'); }
    if (style === 'bram') { add('main', 'bram_hammer'); add('off', 'bram_shield'); }
    if (style === 'elara') add('main', 'elara_staff');
    add('lantern', gear.getObjectByName('lantern') ? 'lantern' : 'lantern_compact');
  }

  private put(key: string, at: Slot): void {
    const it = this.items[key]; if (!it || it.at === at) return; it.at = at; it.node.removeFromParent(); it.node.position.set(0, 0, 0); it.node.quaternion.identity();
    if (at) { const s = this.socks[at]; if (s) s.add(it.node); }
  }

  /** A copy of something carried, for when it leaves the hand. */
  copy(key: string): Object3D | null { return this.items[key]?.node.clone(true) ?? null; }
  reset(): void { this.fresh = true; }
  dispose(): void { for (const k in this.items) this.items[k].node.removeFromParent(); }

  update(dt: number, s: State, def: ActionDef | null, phase: number, v: ActorView): void {
    const bow = def?.hands === 'bow', knives = def?.hands === 'knives', armed = s.armed && !bow && !knives;
    const shield = !!this.items.off && !!this.socks.sock_hand_l && !this.items.knifeR; // bram
    this.put('main', armed ? 'sock_hand_r' : shield || (!this.items.bow && !this.items.off) ? 'sock_back' : 'sock_hip_l');
    this.put('off', v.extra.bare ? '' : armed ? 'sock_hand_l' : shield ? 'sock_back' : 'sock_hip_r');
    this.put('bow', bow ? 'sock_hand_l' : 'sock_back');
    this.put('arrow', bow && (def!.hold || (phase > 0.2 && phase < 1.02)) ? 'sock_hand_r' : '');
    const kn = knives && (def!.hold || phase < 1.35); this.put('knifeR', kn ? 'sock_hand_r' : ''); this.put('knifeL', kn ? 'sock_hand_l' : '');
    this.put('lantern', !v.extra.lantern ? '' : s.lanternInHand ? 'sock_hand_l' : 'sock_lantern');
    const a = this.items.arrow; if (a && a.at) { const R = this.socks.sock_hand_r!, L = this.socks.sock_hand_l!; R.updateWorldMatrix(true, false); L.updateWorldMatrix(true, false); this.p.setFromMatrixPosition(L.matrixWorld); this.d.setFromMatrixPosition(R.matrixWorld); this.p.sub(this.d).normalize(); this.q.setFromUnitVectors(this.up, this.p); this.unparent(a.node, R); }
    if (this.staff) this.clear(dt, s); this.pendulum(dt, s);
  }

  /** Leans the staff in the fist, as far as needed, so that its lower half passes beside the skirts instead of through them. */
  private clear(dt: number, s: State): void {
    const it = this.items.main, sock = it && this.socks[it.at]; if (!it || !sock || !this.hips) return; sock.updateWorldMatrix(true, false); s.root.getWorldQuaternion(this.q).invert();
    const g = this.p.setFromMatrixPosition(sock.matrixWorld).sub(this.d.setFromMatrixPosition(this.hips.matrixWorld)).applyQuaternion(this.q), d = this.d.set(0, 1, 0).applyQuaternion(sock.getWorldQuaternion(this.r)).applyQuaternion(this.q); if (d.y > 0) d.negate();
    let want = 0; for (let i = 1; i <= 6; i++) { const t = i * 0.155, x = g.x + d.x * t, y = g.y + d.y * t, z = g.z + d.z * t, wide = 0.25 + 0.27 * Math.min(0.7, Math.max(0, -y)), near = smooth(-0.85, -0.6, z) * (1 - smooth(0.2, 0.36, z)) * smooth(-0.02, 0.12, -y); want = Math.max(want, ((x + wide) / t) * near); }
    this.tilt = this.fresh ? want : approach(this.tilt, Math.min(want, 0.8), 14, dt); if (this.tilt < 0.004) { it.node.quaternion.identity(); return; }
    const to = this.p.copy(d); to.x -= this.tilt; const lean = this.r.setFromUnitVectors(d, to.normalize()), root = this.q; // root space -> world -> hand
    const w = this.w.copy(root).invert().multiply(lean).multiply(root); it.node.quaternion.copy(sock.getWorldQuaternion(this.r)).invert().multiply(w).multiply(sock.getWorldQuaternion(this.r));
  }

  /** node.quaternion such that its world rotation equals this.q. */
  private unparent(node: Object3D, sock: Object3D): void { sock.getWorldQuaternion(this.r); node.quaternion.copy(this.r.invert().multiply(this.q)); }

  private pendulum(dt: number, s: State): void {
    const it = this.items.lantern; if (!it || !it.at) { this.fresh = true; return; }
    const sock = this.socks[it.at]; if (!sock) return; sock.updateWorldMatrix(true, false); this.p.setFromMatrixPosition(sock.matrixWorld);
    if (this.fresh || this.p.distanceToSquared(this.last) > 1.5) { this.fresh = false; this.last.copy(this.p); this.ax = this.az = this.wx = this.wz = 0; }
    // swing angles about world X / Z driven by the pivot velocity change
    const h = Math.min(dt, 0.05), vx = (this.p.x - this.last.x) / Math.max(dt, 1e-3), vz = (this.p.z - this.last.z) / Math.max(dt, 1e-3); this.last.copy(this.p); const n = Math.ceil(h / 0.01);
    const tx = Math.max(-0.5, Math.min(0.5, vz * 0.11)), tz = Math.max(-0.5, Math.min(0.5, -vx * 0.11));
    for (let i = 0; i < n; i++) { this.wx += ((tx - this.ax) * 60 - this.wx * 3.2) * (h / n); this.wz += ((tz - this.az) * 60 - this.wz * 3.2) * (h / n); this.ax += this.wx * (h / n); this.az += this.wz * (h / n); }
    s.root.getWorldQuaternion(this.q); const e = 0.5; this.r.set(Math.sin(this.ax * e), 0, Math.sin(this.az * e), 1).normalize(); this.q.premultiply(this.r); this.unparent(it.node, sock);
  }
}
