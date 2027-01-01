/** Resolves set dressing onto the baked rock: ground snap, ceiling and wall attachment. Also merges prop colliders. */
import { writeFileSync } from 'node:fs';
import { PLACEMENTS } from '../../src/world/placements.ts';
import { primsIn, rock } from '../../src/world/sdf.ts';
import type { V3 } from '../../src/world/layout.ts';
import { placedBoxes, type Placed } from '../../src/world/props.ts';
import { CLIMBS, DIGS, INTERACTS, PICKUPS, ROUTES, SPAWNS, WAYLIGHTS } from '../../src/world/entities.ts';
import { OUT, propTable } from './common.ts';

import { seen } from '../check/free.ts';
const D = Math.PI / 180, table = propTable(), missing = new Set<string>();
function march(x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number): number {
  const pr = primsIn(Math.min(x, x + dx * max) - 1, Math.min(y, y + dy * max) - 1, Math.min(z, z + dz * max) - 1, Math.max(x, x + dx * max) + 1, Math.max(y, y + dy * max) + 1, Math.max(z, z + dz * max) + 1);
  let t = 0, prev = 0;
  for (; t < max; t += 0.08) { if (rock(x + dx * t, y + dy * t, z + dz * t, pr) >= 0) { let a = prev, b = t; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (rock(x + dx * m, y + dy * m, z + dz * m, pr) >= 0) b = m; else a = m; } return (a + b) / 2; } prev = t; }
  return -1;
}
/** Fits a plane to the rock in front of a piece: samples across its width and height, turns with the wall, and never buries a corner. */
function seat(q: (typeof PLACEMENTS)[number], x: number, y: number, z: number, w: number, y0: number, y1: number): { t: number; turn: number; rough: number } | null {
  const a = q.yaw * D + Math.PI, dx = Math.sin(a), dz = Math.cos(a), px = -dz, pz = dx, hits: [number, number][] = [];
  for (const u of [-0.42, -0.21, 0, 0.21, 0.42]) for (const v of [0.12, 0.5, 0.88]) { const t = march(x + px * u * w, y + y0 + (y1 - y0) * v, z + pz * u * w, dx, 0, dz, 14); if (t >= 0) hits.push([u * w, t]); }
  if (hits.length < 12) return null;
  const m = hits.reduce((s, h) => s + h[1], 0) / hits.length, k = hits.reduce((s, h) => s + h[0] * h[1], 0) / hits.reduce((s, h) => s + h[0] ** 2, 0), slope = Math.max(-0.6, Math.min(0.6, k));
  const rest = hits.map((h) => h[1] - slope * h[0]).sort((p, r) => p - r); void m;
  return { t: rest[1], turn: Math.atan(slope), rough: rest[rest.length - 2] - rest[1] };
}
const out: Placed[] = [];
let floating = 0;
for (const q of PLACEMENTS) {
  if (q.off === '_never') continue;
  let [x, y, z] = q.p as [number, number, number], yaw = q.yaw * D, tilt = (q.tx ?? 0) * D;
  if (q.id?.startsWith('wall:')) {
    const [, a, h] = q.id.split(':'), ang = Number(a) * D; x = -55; y = Number(h); z = -129;
    // start beyond the central pillar
    const t = march(x + Math.sin(ang) * 14, y, z + Math.cos(ang) * 14, Math.sin(ang), 0, Math.cos(ang), 40);
    if (t < 4) continue;
    x += Math.sin(ang) * (14 + t); z += Math.cos(ang) * (14 + t); { const e = 0.45, gx = rock(x + e, y, z) - rock(x - e, y, z), gz = rock(x, y, z + e) - rock(x, y, z - e), out = Math.atan2(-gx, -gz), off = Math.atan2(Math.sin(out - ang - Math.PI), Math.cos(out - ang - Math.PI)); yaw = ang + Math.PI + (Math.hypot(gx, gz) > 0.1 ? Math.max(-0.9, Math.min(0.9, off)) : 0); } if (seen({ prop: q.prop, p: [x, y, z], r: [0, yaw, 0], s: [q.s, q.s, q.s], region: q.region, solid: false }, table) < 0.35) continue; // growing straight out of the face it sits on, and not out of a corner
    if (Math.hypot(x + 52, z + 150) < 8 || Math.hypot(x + 52, z + 104) < 8) continue; // keep the road clear
  } else if (q.seat) {
    const i = table[q.prop], sx = q.s * (q.sv?.[0] ?? 1), sy = q.s * (q.sv?.[1] ?? 1), sz = q.s * (q.sv?.[2] ?? 1);
    if (!i) { missing.add(q.prop); continue; }
    if (q.seat === 'roof') { const t = march(x, y, z, 0, 1, 0, 20); if (t < 0) { console.log('no roof:', q.prop, q.p.join(',')); continue; } y += t + 0.03; }
    else {
      const floor = (fx: number, fz: number) => { let top = y + 1.4; for (let k = 0; k < 60 && rock(fx, top, fz) >= 0; k++) top += 0.25; const t = march(fx, top, fz, 0, -1, 0, 42); return t < 0 ? y : top - t; };
      const fy = q.seat === 'by' ? floor(x, z) : y, g = seat(q, x, fy, z, (i.max[0] - i.min[0]) * sx, q.seat === 'by' ? Math.max(0.15, i.min[1] * sy) : i.min[1] * sy, i.max[1] * sy), a = yaw + Math.PI;
      if (!g || g.rough > (q.seat === 'by' ? 0.95 : 0.75)) { console.log(`no flat wall: ${q.prop} ${q.p.join(',')} facing ${q.yaw}${g ? ` (uneven by ${g.rough.toFixed(2)} m)` : ''}`); if (!g) continue; }
      const back = q.seat === 'by' ? g.t + i.min[2] * sz - 0.02 : g.t + 0.03; // its rearmost point just touches the rock
      x += Math.sin(a) * back; z += Math.cos(a) * back; yaw -= g.turn; if (q.seat === 'by') y = floor(x, z) - 0.02;
    }
  } else if (q.id === 'ceil') { const t = march(x, y, z, 0, 1, 0, 16); if (t < 0) continue; y += t + 0.15; }
  else if (q.prop === 'rail_straight') { // a length of track runs from joint to joint, and the next one starts where it ends
    const at = (k: number): number => { const X = x + Math.sin(yaw) * k, Z = z + Math.cos(yaw) * k; let top = y + 1; for (let i = 0; i < 40 && rock(X, top, Z) >= 0; i++) top += 0.2; const t = march(X, top, Z, 0, -1, 0, 6); return t < 0 ? y : top - t; }, a = at(-1), b = at(1);
    y = Math.max((a + b) / 2, at(0) - 0.05) - (q.sink ?? 0); tilt = -Math.atan2(b - a, 2);
  } else if (!q.fix) {
    let start = y + 1.4;
    // when the guess is buried, climb out first
    for (let i = 0; i < 60 && rock(x, start, z) >= 0; i++) start += 0.25;
    const t = march(x, start, z, 0, -1, 0, 42);
    if (t < 0) { floating++; console.log('no ground:', q.prop, q.p.join(',')); } else y = start - t;
    y -= q.sink ?? 0.02;
  }
  const s = q.sv ? [q.s * q.sv[0], q.s * q.sv[1], q.s * q.sv[2]] : [q.s, q.s, q.s];
  if (!table[q.prop]) missing.add(q.prop);
  out.push({ prop: q.prop, p: [x, y, z].map((v) => +v.toFixed(3)) as unknown as V3, r: [tilt, yaw, (q.tz ?? 0) * D].map((v) => +v.toFixed(4)) as unknown as V3, s: s.map((v) => +v.toFixed(3)) as unknown as V3, region: q.region, on: q.on, off: q.off, id: q.id, solid: q.solid ?? true });
}
// Lamps hung in mid-air below a high roof get the rope or rod they hang from.
for (const q of [...out]) { const rope = q.prop === 'hanging_lamp' ? 'drop_rope' : q.prop === 'lantern_ancient' ? 'drop_rod' : ''; if (!rope) continue;
  const t = march(q.p[0], q.p[1] + 0.05, q.p[2], 0, 1, 0, 24); if (t < 0.7 || out.some((o) => o.prop.startsWith('timber_frame') && !o.prop.endsWith('large') && Math.hypot(o.p[0] - q.p[0], o.p[2] - q.p[2]) < 1.2)) continue;
  for (let k = 0; k < Math.ceil(t); k++) out.push({ prop: rope, p: [q.p[0], +(q.p[1] + k * (t / Math.ceil(t)) - 0.02).toFixed(3), q.p[2]], r: [0, k * 1.3, 0], s: [1, +(t / Math.ceil(t) + 0.03).toFixed(3), 1], region: q.region, solid: false } as Placed); }
writeFileSync(`${OUT}/placed.json`, JSON.stringify(out));
writeFileSync(`${OUT}/colliders.json`, JSON.stringify(Object.fromEntries(Object.entries(table).map(([k, v]) => [k, v]))));
console.log(`placed ${out.length}, floating ${floating}, props without dimensions: ${[...missing].join(' ') || 'none'}`);

// Set dressing must never stand where play needs room.
const need: [string, V3, number][] = [...DIGS.map((d) => [d.id, d.p, 1.1] as [string, V3, number]), ...INTERACTS.map((i) => [i.id, i.p, 0.7] as [string, V3, number]), ...PICKUPS.map((k) => [k.id, k.p, 0.35] as [string, V3, number]), ...WAYLIGHTS.map((l) => [l.id, l.p, 0.9] as [string, V3, number]), ...SPAWNS.map((k) => [k.id, k.p, 0.6] as [string, V3, number]), ...CLIMBS.map((c) => [c.id, [c.p[0] + c.n[0] * 0.9, c.p[1], c.p[2] + c.n[1] * 0.9], 0.7] as [string, V3, number]), ...Object.entries(ROUTES).flatMap(([k, r]) => Object.entries(r).flatMap(([c, ps]) => ps.map((p, i) => [`${k}.${c}.${i}`, p, 0.35] as [string, V3, number])))];
let clash = 0;
for (const q of out) { if (!table[q.prop]) continue; for (const b of placedBoxes(q, table)) for (const [id, p, r] of need) {
  const dx = p[0] - b.c[0], dz = p[2] - b.c[2], cs = Math.cos(b.yaw), sn = Math.sin(b.yaw), lx = Math.abs(dx * cs - dz * sn) - b.h[0], lz = Math.abs(dx * sn + dz * cs) - b.h[2];
  if (Math.max(lx, lz) > r || p[1] + 0.9 < b.c[1] - b.h[1] || p[1] + 0.25 > b.c[1] + b.h[1]) continue;
  clash++; console.log(`clash: ${q.prop} at ${q.p.join(',')}${q.on ? ' on ' + q.on : ''} blocks ${id}`);
} }
console.log(`clearance: ${clash} clashes`);
