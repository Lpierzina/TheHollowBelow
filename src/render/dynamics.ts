import { Box3, BoxGeometry, Color, CylinderGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial, Object3D, RingGeometry, Vector2, Vector3 } from 'three';
import { DIGS, DOORS, INTERACTS, LIFT, PICKUPS, WAYLIGHTS, PLUG, SHUT } from '../world/entities.ts';
import { STONES } from '../data/lessons.ts';
import { regionAt, type RegionId } from '../world/layout.ts';
import type { Placed } from '../world/props.ts';
import type { Sim } from '../sim/sim.ts';
import type { Particles } from './fx/particles.ts';
import { TURN, WHEEL } from '../world/mill.ts';
import { CAPSTAN, LEVER, travel } from '../sim/work.ts';
import { wheelWater } from './world/mill.ts';
import { lit } from './lit.ts';
import type { WorldView } from './world/world.ts';

/** Hesta's fire: where flames stand on the coals (x, z in the smithy's own frame) and how tall. */
const FORGE: [number, number, number][] = [[-1.62, -1.2, 0.72], [-1.3, -1.34, 0.95], [-1.04, -1.18, 0.62]];
const D = Math.PI / 180, ease = (t: number): number => t * t * (3 - 2 * t);
/** Kit models standing in for collectables, with a scale that reads at arm's length. */
const ITEM: Record<string, [string, number]> = { ore: ['ore_pile', 0.34], glowquartz: ['crystal_small_a', 0.75], bronze: ['gear_small', 0.24], ironwood: ['timber_post', 0.22], lore_tag: ['journal', 1], relic_moon: ['relic_shard', 1], relic_sun: ['relic_shard', 1], relic_star: ['relic_shard', 1], den_token: ['relic_shard', 1] };
interface Held { o: Object3D; region: RegionId; part: Object3D | null; extra?: Object3D | null }

/** Doors, mechanisms, the lift, digs, pickups and lights: everything whose state comes from world flags. */
export class Dynamics {
  readonly group = new Group(); /** How far the Seal's iris has opened, 0..1. */ eye = 0; private readonly w: WorldView; private readonly doors = new Map<string, Held>(); private readonly digs = new Map<string, Held>(); private readonly mech = new Map<string, Held & { last: number; base: number }>(); private readonly picks = new Map<string, Held>(); private readonly stones = new Map<string, Held & { glow: { value: number } }>(); private readonly way = new Map<string, Held & { glow: { value: number }; flame: Vector3 }>();
  private readonly spin: { o: Object3D; axis: 'x' | 'y' | 'z'; k: number; of: 'wheel' | 'power' | 'machine' | 'boss'; region: RegionId }[] = []; private readonly speed = { wheel: 0, power: 0, machine: 0, boss: 0 }; private readonly fires: { p: Vector3; region: RegionId; cold: boolean; k: number; /** Part of a bed of coals that has its own sound. */ bed?: boolean }[] = [];
  private lift!: Object3D; private sheaves: Object3D[] = []; private relic!: Object3D; private petals: Object3D[] = []; private rings: Object3D[] = []; private seal = -1; private readonly sealGlow = { value: 0.25 }; private readonly coreGlow = { value: 0.2 }; private t = 0; private gateL: Object3D | null = null; private gateR: Object3D | null = null; private readonly specials: Held[] = []; private liftWas = 0; private readonly v = new Vector3();
  constructor(w: WorldView, placed: Placed[]) {
    this.w = w; this.group.name = 'dynamics'; const kit = w.kit, put = (prop: string, p: readonly number[], yaw = 0, s = 1, variant = '', opt = {}): Object3D => { const o = kit.spawn(prop, variant, opt); o.position.set(p[0], p[1], p[2]); o.rotation.y = yaw * D; o.scale.setScalar(s); this.group.add(o); return o; };
    const reg = (p: readonly number[]): RegionId => { let b: RegionId = 'stonehaven', bd = 1e9; for (const i of INTERACTS) { const d = Math.hypot(i.p[0] - p[0], i.p[1] - p[1], i.p[2] - p[2]); if (d < bd) { bd = d; b = i.region; } } return b; };
    for (const s of w.special) {
      const v = s.id === 'machine' ? 'machine' : s.id === 'seal' ? 'seal' : '', o = kit.spawn(s.prop, v, v === 'machine' ? { glow: this.coreGlow } : v === 'seal' ? { glow: this.sealGlow } : {}); w.matrix(s).decompose(o.position, o.quaternion, o.scale); this.group.add(o); this.specials.push({ o, region: s.region as RegionId, part: null }); const n = (k: string): Object3D | null => o.getObjectByName(k) ?? null, sp = (k: string, axis: 'x' | 'y' | 'z', r: number, of: 'wheel' | 'power' | 'machine' | 'boss') => { const c = n(k); if (c) this.spin.push({ o: c, axis, k: r, of, region: s.region as RegionId }); };
      if (s.id === 'wheel') sp('water_wheel_rotor', 'x', TURN, 'wheel'); if (s.prop === 'gear_wall') { const of = s.id === 'overhead' ? 'boss' : 'power'; sp('gw_1', 'z', 1, of); sp('gw_2', 'z', -1.6, of); sp('gw_3', 'z', 1.25, of); sp('gw_4', 'z', -2.1, of); }
      if (s.id === 'machine') { sp('mc_ring1', 'x', 0.7, 'machine'); sp('mc_ring2', 'y', -0.9, 'machine'); sp('mc_ring3', 'z', 1.2, 'machine'); sp('mc_core', 'y', 0.5, 'machine'); }
      if (s.id === 'warden_gate') { this.gateL = n('warden_gate_door_l'); this.gateR = n('warden_gate_door_r'); }
      if (s.id === 'seal') { for (let i = 1; i <= 8; i++) { const c = n('seal_petal_' + i); if (c) this.petals.push(c); } for (let i = 1; i <= 3; i++) { const c = n('seal_ring_' + i); if (c) this.rings.push(c); } }
    }
    for (const d of DOORS) { if (d.id === 'warden_door') continue; const o = put(d.prop, d.p, d.yaw); if (d.motion.kind === 'extend') o.scale.x = 1.006; /* its ends lie inside the old stumps: a hair wider, or their faces would flicker */ this.doors.set(d.id, { o, region: reg(d.p), part: d.part ? o.getObjectByName(d.part) ?? null : o, extra: d.prop === 'survivor_door' ? o.getObjectByName('survivor_door_barricade') : null }); }
    for (const d of DIGS) { const o = new Group(); for (const q of PLUG[d.prop]) { const e = kit.spawn(d.prop); e.position.set(...q.p); e.rotation.y = q.yaw * D; e.scale.set(...q.s); o.add(e); } o.position.set(...d.p); o.rotation.y = d.yaw * D; o.scale.setScalar(d.s ?? 1); this.group.add(o); this.digs.set(d.id, { o, region: d.region, part: null }); }
    for (const d of SHUT) { const o = new Group(); for (const q of PLUG.debris_pile) { const e = kit.spawn('debris_pile'); e.position.set(...q.p); e.rotation.y = q.yaw * D; e.scale.set(...q.s); o.add(e); } o.position.set(...d.p); o.rotation.y = d.yaw * D; this.group.add(o); this.digs.set(d.id, { o, region: d.region, part: null }); }
    for (const i of INTERACTS) if (i.prop && kit.has(i.prop)) { const o = put(i.prop, i.p, i.yaw ?? 0); this.mech.set(i.id, { o, region: i.region, part: i.part ? o.getObjectByName(i.part) ?? null : null, last: 0, base: 0 }); }
    { const h = this.mech.get('hidden_switch'); if (h) { h.part = this.button(); h.part.position.y = 1.035; h.o.add(h.part); } }
    for (const p of PICKUPS) { const def = ITEM[p.item], o = p.item === 'draught' ? this.bottle() : kit.spawn(p.prop ?? def?.[0] ?? 'relic_shard'); o.position.set(p.p[0], p.p[1], p.p[2]); o.scale.setScalar(p.item === 'draught' ? 1 : def?.[1] ?? 1); o.rotation.y = p.p[0] * 3.7; this.group.add(o); this.picks.set(p.id, { o, region: p.region, part: null }); }
    for (const l of WAYLIGHTS) { const glow = { value: 0.04 }, o = put('waylight', l.p, l.yaw, 1, 'wl:' + l.id, { glow }); this.way.set(l.id, { o, region: l.region, part: null, glow, flame: new Vector3(l.p[0], l.p[1] + 1.15, l.p[2]) }); }
    for (const q of STONES) { const glow = { value: 0.1 }, o = put('pilgrim_stone', q.p, q.yaw, 1, 'ps:' + q.id, { glow }); this.stones.set(q.id, { o, region: regionAt(q.p[0], q.p[1] + 0.5, q.p[2]).id, part: null, glow }); }
    this.lift = put('lift_platform', [LIFT.x, LIFT.bottom, LIFT.z]); this.specials.push({ o: this.lift, region: 'lift', part: null }); this.relic = put('relic', [-4, -26.92, -174.6]);
    for (const q of placed) if (q.prop === 'campfire' || q.prop === 'fire_basket' || q.prop === 'brazier_ancient') { const b = new Box3(); for (const part of kit.list(q.prop)) if (part.mat === 'glow') { part.geo.computeBoundingBox(); b.union(part.geo.boundingBox!.clone().applyMatrix4(part.m)); } const c = b.isEmpty() ? new Vector3(0, q.prop === 'fire_basket' ? 1.12 : 0.3, 0) : b.getCenter(new Vector3()).setY(b.max.y * 0.8); this.fires.push({ p: c.applyMatrix4(w.matrix(q)), region: q.region as RegionId, cold: q.prop === 'brazier_ancient', k: q.s[0] }); }
    for (const q of placed) if (q.prop === 'smithy') for (const [x, z, k] of FORGE) this.fires.push({ p: new Vector3(x, 1, z).applyMatrix4(w.matrix(q)), region: q.region as RegionId, cold: false, k, bed: true });
    this.group.traverse((o) => { if (o.name === 'lift_sheave') this.sheaves.push(o); });
  }
  private bottle(): Object3D {
    const g = new Group(), pts = [[0, 0], [0.055, 0], [0.066, 0.02], [0.068, 0.1], [0.05, 0.135], [0.022, 0.155], [0.02, 0.19], [0.026, 0.2]].map(([x, y]) => new Vector2(x, y)), glass = lit(new MeshStandardMaterial({ color: 0x3a1408, roughness: 0.12, metalness: 0, emissive: new Color(1, 0.33, 0.06), emissiveIntensity: 0.55 })), cork = lit(new MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.9 }));
    const b = new Mesh(new LatheGeometry(pts, 14), glass), c = new Mesh(new CylinderGeometry(0.019, 0.017, 0.045, 8), cork); c.position.y = 0.21; b.castShadow = c.castShadow = true; g.add(b, c); return g;
  }
  /** A round stone key with a lit sign cut into it, for a plinth. */
  private button(): Object3D {
    const g = new Group(), stone = lit(new MeshStandardMaterial({ color: 0x4d5450, roughness: 0.75 })), b = new Mesh(new CylinderGeometry(0.2, 0.215, 0.09, 28), stone); g.name = 'glyph_key'; b.position.y = 0.02; b.castShadow = b.receiveShadow = true; g.add(b);
    const m = this.keyGlow, bar = (w: number, d: number, x: number, z: number, a = 0): void => { const o = new Mesh(new BoxGeometry(w, 0.008, d), m); o.position.set(x, 0.067, z); o.rotation.y = a; g.add(o); }, ring = (r: number, w: number): void => { const o = new Mesh(new RingGeometry(r - w, r, 40), m); o.rotation.x = -Math.PI / 2; o.position.y = 0.069; g.add(o); };
    ring(0.17, 0.016); ring(0.075, 0.014); for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; bar(0.012, 0.062, Math.sin(a) * 0.118, Math.cos(a) * 0.118, a); } bar(0.05, 0.05, 0, 0, Math.PI / 4); return g;
  }
  private readonly keyGlow = lit(new MeshStandardMaterial({ color: 0x061210, roughness: 0.5, emissive: new Color(0.18, 1, 0.82), emissiveIntensity: 0.1 }));
  /** A mechanism's 0..1 progress, eased. */
  private progress(sim: Sim, id: string): number { const m = sim.mech.get(id); return m ? travel(m.t, m.jam) : 0; }
  update(sim: Sim, dt: number, parts: Particles, cam: Vector3): void {
    this.t += dt; const vis = (r: RegionId): boolean => this.w.isVisible(r), has = (f: string): boolean => sim.has(f), t = this.t; for (const h of this.specials) h.o.visible = vis(h.region);
    for (const d of DOORS) {
      const k = ease(sim.doorT.get(d.id) ?? 0); if (d.id === 'warden_door') { if (this.gateL) this.gateL.rotation.y = -100 * D * k; if (this.gateR) this.gateR.rotation.y = 100 * D * k; continue; }
      const h = this.doors.get(d.id)!; h.o.visible = vis(h.region); if (!h.o.visible) continue; const m = d.motion, part = h.part!, jit = k > 0.01 && k < 0.99 ? Math.sin(t * 60) * 0.006 : 0;
      if (m.kind === 'up') { if (part === h.o) part.position.y = d.p[1] + m.dist * k; else { part.userData.y0 ??= part.position.y; part.position.y = part.userData.y0 + m.dist * k; } part.position.x = (part === h.o ? d.p[0] : (part.userData.x0 ??= part.position.x)) + jit; }
      else if (m.kind === 'hinge') { part.rotation.y = m.angle * D * k; if (h.extra) h.extra.visible = k < 0.05; }
      else if (m.kind === 'extend') { part.position.set(d.p[0] + m.from[0] * (1 - k), d.p[1] + m.from[1] * (1 - k) + jit, d.p[2] + m.from[2] * (1 - k)); part.visible = k > 0.01; if (jit && Math.random() < 0.3) parts.burst({ n: 2, x: part.position.x, y: part.position.y - 0.4, z: part.position.z, r: 1.8, v: 0.6, vy: -0.6, life: 1.4, size: 0.35, grow: 0.5, cell: 1, c: [0.6, 0.55, 0.48], a: 0.35 }); }
      if (jit && m.kind === 'up' && Math.random() < 0.25) parts.burst({ n: 2, x: d.p[0] + (Math.random() - 0.5) * 3, y: d.p[1] + 3, z: d.p[2], v: 0.3, vy: -0.8, life: 1, size: 0.16, grow: 0.4, cell: 1, c: [0.6, 0.55, 0.48], a: 0.4 });
    }
    for (const d of DIGS) { const h = this.digs.get(d.id)!, gone = sim.flags.has(d.id), on = vis(d.region), dig = sim.digging?.id === d.id ? sim.digging.t / sim.digging.dur : 0; h.o.visible = on && (!gone || d.prop !== 'mineral_wall'); if (!h.o.visible) continue; const s = d.s ?? 1, k = gone ? 0.12 : 1 - dig * 0.75; h.o.scale.set(s * (gone ? 1.05 : 1), s * k, s * (gone ? 1.25 : 1 + dig * 0.12)); h.o.position.x = d.p[0] + (dig ? Math.sin(t * 40) * 0.012 : 0); h.o.position.y = d.p[1] - (gone ? 0.02 : dig * 0.1); }
    for (const d of SHUT) this.digs.get(d.id)!.o.visible = vis(d.region) && !d.who.includes(sim.comp.def.id);
    for (const [id, h] of this.mech) {
      h.o.visible = vis(h.region) && (id !== 'conduit_bristle' || has('dug_arena_b')); if (!h.o.visible || !h.part) continue; const k = this.progress(sim, id), p = h.part, n = p.name; if (h.last - k > 0.5) h.base += 1; h.last = k;
      if (n === 'lever_handle') p.rotation.x = (LEVER.from + (LEVER.to - LEVER.from) * k) * D; else if (n === 'winch_wheel') p.rotation.x = k * 9; else if (n === 'crank_wheel_rotor') p.rotation.y = k * CAPSTAN; else if (n === 'conduit_drum') p.rotation.y = (h.base + k) * 90 * D; else if (n === 'pressure_drum_plate') p.position.y = (p.userData.y0 ??= p.position.y) - 0.08 * k; else if (n === 'perch_lever_arm') p.rotation.x = 40 * D * k; else if (n === 'glyph_key') { p.position.y = 1.035 - 0.05 * k; this.keyGlow.emissiveIntensity = has('warden_gate') ? 1.1 + 0.35 * Math.sin(t * 2.6) * (1 - k) + 2.2 * k : 0.06; } else if (n === 'vault_chest_lid') { p.rotation.x = -104 * D * k; if (k > 0.3 && Math.random() < dt * 5) parts.burst({ n: 1, x: h.o.position.x, y: h.o.position.y + 0.55, z: h.o.position.z, r: 0.45, vy: 0.25, life: 0.9, size: 0.1, cell: 7, spin: 2, c: [1, 0.78, 0.36], add: true, fadeIn: 0.2 }); }
    }
    // machinery spins up and winds down
    const S = this.speed, go = (k: keyof typeof S, on: boolean, v: number) => { S[k] += ((on ? v : 0) - S[k]) * Math.min(1, dt * 0.55); }; go('wheel', has('ww_flow') && has('ww_brake'), WHEEL.speed); wheelWater.spin.value = S.wheel; wheelWater.run.value = (S.wheel / WHEEL.speed) * this.w.water.flow.value; wheelWater.turn.value = (wheelWater.turn.value + S.wheel * dt) % (Math.PI * 2); go('power', has('ww_power'), 0.6); go('machine', has('warden_gate'), 0.9); go('boss', has('boss_on') || has('warden_dead'), 0.35);
    for (const s of this.spin) if (S[s.of] > 0.002 && vis(s.region)) s.o.rotation[s.axis] += S[s.of] * s.k * dt; this.coreGlow.value = 0.2 + Math.min(1, S.machine) * 1.1 + Math.sin(t * 2) * 0.05;
    this.w.water.update(has('ww_flow'), dt);
    // lift
    this.lift.position.y = sim.liftY; const dy = sim.liftY - this.liftWas; this.liftWas = sim.liftY; if (Math.abs(dy) < 1) for (const o of this.sheaves) o.rotation.x += dy * 1.4;
    // the relic: on its plinth, in the companion's keeping, then in the machine
    const taken = sim.flags.has('relic_taken'), set = sim.flags.has('warden_gate'), R = this.relic; R.visible = vis('workshop') || (taken && !set); if (R.visible) { if (!taken) R.position.set(-4, -26.92 + Math.sin(t * 1.4) * 0.03, -174.6); else if (!set) { const c = sim.comp.p; R.position.set(c.x, c.y + sim.comp.height + 0.42 + Math.sin(t * 2) * 0.05, c.z); } else R.position.set(-4, -30.05 + Math.sin(t * 1.1) * 0.05, -159.6); const act = sim.hero.action; if (taken && !set && act?.job?.id === 'relic_install') { const u = act.t / act.dur, h = sim.hero, hx = h.p.x + Math.sin(h.yaw) * 0.5, hy = h.p.y + 1.22, hz = h.p.z + Math.cos(h.yaw) * 0.5, a = ease(Math.min(1, u / 0.3)), b = ease(Math.max(0, (u - 0.55) / 0.45)); R.position.lerp(this.v.set(hx, hy, hz), a); R.position.lerp(this.v.set(-4, -30.05, -159.6), b); R.position.y += Math.sin(Math.PI * b) * 0.5; } else if (taken && !set && sim.cine?.id === 'origin') R.position.set(-4, -30.05, -159.6); R.rotation.y += dt * 0.8; R.scale.setScalar(taken && !set ? 0.6 : 1); if (Math.random() < 0.12) parts.burst({ n: 1, x: R.position.x, y: R.position.y, z: R.position.z, r: 0.25, vy: 0.4, life: 1, size: 0.07, cell: 7, c: [1, 0.75, 0.35], add: true }); }
    // the seal
    const open = has('seal_seen'); if (this.seal < 0) this.seal = open ? 1 : 0; const lockT = sim.cine?.id === 'seal' ? Math.max(0, sim.cine.t - 3) / 9 : open ? 1 : 0; this.seal += Math.max(0, Math.min(lockT, 1) - this.seal) * Math.min(1, dt * 1.5); const f = ease(Math.min(1, this.seal)); this.eye = ease(Math.max(0, (f - 0.35) / 0.65)); for (const p of this.petals) p.rotation.z = -165 * D * this.eye; this.rings.forEach((r, i) => { r.rotation.z += dt * (open ? 0.12 : 0.012) * (i % 2 ? -1 : 1) * (1 + i * 0.5); }); this.sealGlow.value = (has('warden_dead') ? 0.6 : 0.25) + f * 1.5 + Math.sin(t * 1.3) * 0.08;
    // pickups glint so they read against gravel
    for (const p of PICKUPS) { const h = this.picks.get(p.id)!, on = vis(p.region) && !sim.flags.has(p.id); h.o.visible = on; if (!on) continue; if (p.prop === 'relic_shard') { h.o.position.y = p.p[1] + 0.35 + Math.sin(t * 1.6 + p.p[0]) * 0.05; h.o.rotation.y += dt * 0.9; } if (cam.distanceToSquared(h.o.position) < 400 && Math.random() < dt * (p.unique && p.prop ? 3 : 1.4)) parts.burst({ n: 1, x: h.o.position.x, y: h.o.position.y + 0.18, z: h.o.position.z, r: 0.14, vy: 0.15, life: 0.7, size: 0.13, cell: 7, spin: 2, c: p.item === 'glowquartz' ? [0.4, 1, 0.9] : [1, 0.82, 0.5], add: true, fadeIn: 0.2 }); }
    { const L = sim.training.lesson, a = sim.actor.p; for (const q of STONES) { const h = this.stones.get(q.id)!; h.o.visible = vis(h.region); if (!h.o.visible) continue; const on = L?.stone === q, done = sim.training.stoneDone(q.id), d = Math.hypot(a.x - q.p[0], a.y - q.p[1], a.z - q.p[2]), near = Math.max(0, 1 - d / 9), to = on ? 1.25 + 0.2 * Math.sin(this.t * 2.2) : done ? 0.62 : 0.2 + near * (0.5 + 0.3 * Math.sin(this.t * 2.6)); h.glow.value += (to - h.glow.value) * Math.min(1, dt * 3);
      if (Math.random() < dt * (on ? 11 : done ? 1.5 : 1.5 + near * 4)) { const u = Math.random() - 0.5, y = q.yaw * D; parts.burst({ n: 1, x: q.p[0] + Math.cos(y) * u * 0.7 + Math.sin(y) * 0.28, y: q.p[1] + 0.25 + Math.random() * 1.1, z: q.p[2] - Math.sin(y) * u * 0.7 + Math.cos(y) * 0.28, r: 0.05, v: 0.06, vy: 0.32, drag: 0.2, life: 1.9, size: 0.035, cell: 0, c: [0.16, 1, 0.78], a: 0.8, add: true }); } } }
    for (const w of WAYLIGHTS) { const h = this.way.get(w.id)!, on = has('kindled_' + w.id); h.o.visible = vis(w.region); h.glow.value += ((on ? 1 : 0.04) - h.glow.value) * Math.min(1, dt * 2); if (on && h.o.visible && cam.distanceToSquared(h.flame) < 900) this.fire(parts, h.flame, dt, 0.55, false); }
    for (const q of this.fires) if (vis(q.region) && cam.distanceToSquared(q.p) < 900) this.fire(parts, q.p, dt, q.bed ? q.k : q.cold ? 0.7 * q.k : 1.1, q.cold);
  }
  private fire(b: Particles, p: Vector3, dt: number, k: number, cold: boolean): void {
    if (Math.random() < dt * 20) b.burst({ n: 1, x: p.x, y: p.y, z: p.z, r: 0.09 * k, vy: 0.75 * k, v: 0.1, life: 0.55, size: 0.24 * k, grow: -0.2 * k, cell: 6, c: cold ? [0.2, 0.95, 0.75] : [1, 0.55, 0.16], c2: cold ? [0.05, 0.4, 0.6] : [1, 0.16, 0.03], add: true, a: 0.75, fadeIn: 0.12 });
    if (Math.random() < dt * 2.5) b.burst({ n: 1, x: p.x, y: p.y + 0.2, z: p.z, r: 0.12 * k, vy: 1.3, v: 0.4, life: 1.5, size: 0.022, cell: 0, c: cold ? [0.3, 1, 0.8] : [1, 0.5, 0.15], add: true });
  }
  /** Named sources for positional audio loops. */
  fireSpots(): readonly { p: Vector3; cold: boolean }[] { return this.fires.filter((f) => !f.bed); }
  reset(): void { this.seal = -1; for (const h of this.mech.values()) { h.last = 0; h.base = 0; } }
}
