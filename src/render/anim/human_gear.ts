/**
 * Keeps weapons and the lantern on the right sockets while the animator runs. Works on the named nodes of gear.glb; missing nodes are
 * simply skipped. The lantern hangs upright from the hand on a damped pendulum, the arrow is laid from the string hand over the bow grip.
 */
import { Mesh, Quaternion, Vector3, type Object3D } from 'three';
import { approach, smooth01 } from './human_math.ts';
import type { HumanRig } from './human_rig.ts';
import { warlike, type ActionDef, type HumanStyle } from './human_style.ts';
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

  constructor(rig: HumanRig, style: HumanStyle, gear: Object3D, tier: number, made = '') {
    this.staff = style === 'elara'; this.hips = rig.root.getObjectByName('hips') ?? null;
    for (const n of ['sock_hand_r', 'sock_hand_l', 'sock_back', 'sock_hip_l', 'sock_hip_r', 'sock_lantern']) this.socks[n] = rig.root.getObjectByName(n) ?? null;
    const add = (key: string, name: string) => { const src = (made ? gear.getObjectByName(`${name}_${made}`) : null) ?? (tier > 1 ? gear.getObjectByName(name + '_t2') : null) ?? gear.getObjectByName(name); if (!src) return; const node = src.clone(); node.position.set(0, 0, 0); node.quaternion.identity(); this.items[key] = { node, at: '' }; };
    if (style === 'kael') { add('main', 'kael_sword'); add('bow', 'kael_bow'); add('arrow', 'kael_arrow'); }
    if (style === 'nyra') { add('main', 'nyra_blade'); add('off', 'nyra_blade'); add('knifeR', 'nyra_knife'); add('knifeL', 'nyra_knife'); }
    if (style === 'bram') { add('main', 'bram_hammer'); add('off', 'bram_shield'); }
    if (style === 'elara') add('main', 'elara_staff');
    if (style === 'thornshot') { add('bow', 'thorn_bow'); add('arrow', 'thorn_arrow'); add('stab', 'thorn_arrow'); }
    if (style === 'pothelm') { add('main', 'pot_cleaver'); add('off', 'pot_lid'); }
    if (style === 'warbraid' || style === 'longbow') { add('bow', 'war_bow'); add('arrow', 'war_arrow'); add('knifeR', 'war_knife'); add('knifeL', 'war_knife'); }
    if (style === 'skullmother') add('main', 'skull_maul');
    if (style === 'champion') { add('knifeR', 'pit_axe'); add('knifeL', 'pit_axe'); add('great', 'pit_great'); }
    this.war = warlike(style) ? style : ''; if (this.war) { this.strings(); return; }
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

  /** One of the other side, by name. */ private readonly war: string; private cord: { ends: [Vector3, Vector3]; halves: [Mesh, Mesh]; len: number } | null = null;
  /** The string of her bow comes in two halves, so that it bends where the arrow sits on it. */
  private strings(): void {
    const b = this.items.bow?.node, one = b?.children.find((c) => c.name.includes('_string')); if (!b || !one) return; let m: Mesh | null = null; one.traverse((o) => { if ((o as Mesh).isMesh) m = o as Mesh; }); if (!m) return; const g = (m as Mesh).geometry; g.computeBoundingBox();
    const box = g.boundingBox!, z = (box.min.z + box.max.z) / 2, x = (box.min.x + box.max.x) / 2, halves = [0, 1].map(() => { const h = new Mesh(g, (m as Mesh).material); h.castShadow = false; h.frustumCulled = false; b.add(h); return h; }) as [Mesh, Mesh]; one.removeFromParent(); this.cord = { ends: [new Vector3(x, box.min.y, z), new Vector3(x, box.max.y, z)], halves, len: box.max.y - box.min.y }; this.bend(null);
  }
  private bend(at: Vector3 | null): void {
    const c = this.cord!, mid = at ?? this.p.addVectors(c.ends[0], c.ends[1]).multiplyScalar(0.5); for (let i = 0; i < 2; i++) { const h = c.halves[i], e = c.ends[i], l = mid.distanceTo(e); h.scale.set(1, l / c.len, 1); h.quaternion.setFromUnitVectors(this.up, this.d.subVectors(mid, e).divideScalar(l || 1)); h.position.copy(e).sub(this.w3.copy(e).setY(c.ends[0].y).multiply(h.scale).applyQuaternion(h.quaternion)); }
  }
  private readonly w3 = new Vector3(); private readonly nock = new Vector3();
  /** What the women of the other side have in their hands, on their backs and at their hips. `other`: the second weapon is out. `gone`: thrown, and not fetched yet (1 right, 2 left). */
  private arms(def: ActionDef | null, phase: number, v: ActorView): void {
    const other = !!v.extra.other, gone = v.extra.gone ?? 0, dead = v.mode === 'dead', bow = def?.hands === 'bow', I = this.items;
    if (I.bow) { this.put('bow', dead && v.phase > 0.3 ? '' : other ? 'sock_back' : 'sock_hand_l'); this.put('arrow', bow && phase > 0.2 && phase < 1.02 ? 'sock_hand_r' : ''); }
    if (I.stab) this.put('stab', def?.name === 'attack4' && phase > 0.1 && phase < 2.6 ? 'sock_hand_r' : ''); if (I.main) this.put('main', 'sock_hand_r'); if (I.off) this.put('off', 'sock_hand_l');
    if (this.war === 'warbraid' || this.war === 'longbow') { this.put('knifeR', other ? 'sock_hand_r' : 'sock_hip_r'); this.put('knifeL', other ? 'sock_hand_l' : 'sock_hip_l'); }
    if (this.war === 'champion') { this.put('knifeR', gone & 1 ? '' : other ? 'sock_hip_r' : 'sock_hand_r'); this.put('knifeL', gone & 2 ? '' : other ? 'sock_hip_l' : 'sock_hand_l'); this.put('great', other ? 'sock_hand_r' : 'sock_back'); }
    const a = I.arrow; if (a?.at) this.lay(a.node); if (this.cord) { if (a?.at && phase > 0.3) { const R = this.socks.sock_hand_r!; this.nock.setFromMatrixPosition(R.matrixWorld); I.bow.node.updateWorldMatrix(true, false); I.bow.node.worldToLocal(this.nock); this.bend(this.nock.z < this.cord.ends[0].z + 0.02 ? this.nock : null); } else this.bend(null); }
  }
  /** From the string hand over the grip of the bow. */
  private lay(arrow: Object3D): void { const R = this.socks.sock_hand_r!, L = this.socks.sock_hand_l!; R.updateWorldMatrix(true, false); L.updateWorldMatrix(true, false); this.p.setFromMatrixPosition(L.matrixWorld); this.d.setFromMatrixPosition(R.matrixWorld); this.p.sub(this.d).normalize(); this.q.setFromUnitVectors(this.up, this.p); this.unparent(arrow, R); }

  update(dt: number, s: State, def: ActionDef | null, phase: number, v: ActorView): void {
    if (this.war) { this.arms(def, phase, v); return; }
    const bow = def?.hands === 'bow', knives = def?.hands === 'knives', armed = s.armed && !bow && !knives;
    const shield = !!this.items.off && !!this.socks.sock_hand_l && !this.items.knifeR; // bram
    this.put('main', armed ? 'sock_hand_r' : shield || (!this.items.bow && !this.items.off) ? 'sock_back' : 'sock_hip_l');
    this.put('off', v.extra.bare ? '' : armed ? 'sock_hand_l' : shield ? 'sock_back' : 'sock_hip_r');
    this.put('bow', bow ? 'sock_hand_l' : 'sock_back');
    this.put('arrow', bow && (def!.hold || (phase > 0.2 && phase < 1.02)) ? 'sock_hand_r' : '');
    const kn = knives && (def!.hold || phase < 1.35); this.put('knifeR', kn ? 'sock_hand_r' : ''); this.put('knifeL', kn ? 'sock_hand_l' : '');
    this.put('lantern', !v.extra.lantern ? '' : s.lanternInHand ? 'sock_hand_l' : 'sock_lantern');
    const a = this.items.arrow; if (a && a.at) this.lay(a.node);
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
