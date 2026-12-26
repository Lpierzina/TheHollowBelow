/** Resolves set dressing onto the baked rock: ground snap, ceiling and wall attachment. Also merges prop colliders. */
import { writeFileSync } from 'node:fs';
import { PLACEMENTS } from '../../src/world/placements.ts';
import { primsIn, rock } from '../../src/world/sdf.ts';
import type { V3 } from '../../src/world/layout.ts';
import { placedBoxes, type Placed } from '../../src/world/props.ts';
import { CLIMBS, DIGS, INTERACTS, PICKUPS, ROUTES, SPAWNS, WAYLIGHTS } from '../../src/world/entities.ts';
import { OUT, propTable } from './common.ts';

const D = Math.PI / 180, table = propTable(), missing = new Set<string>();
function march(x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number): number {
  const pr = primsIn(Math.min(x, x + dx * max) - 1, Math.min(y, y + dy * max) - 1, Math.min(z, z + dz * max) - 1, Math.max(x, x + dx * max) + 1, Math.max(y, y + dy * max) + 1, Math.max(z, z + dz * max) + 1);
  let t = 0, prev = 0;
  for (; t < max; t += 0.08) { if (rock(x + dx * t, y + dy * t, z + dz * t, pr) >= 0) { let a = prev, b = t; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (rock(x + dx * m, y + dy * m, z + dz * m, pr) >= 0) b = m; else a = m; } return (a + b) / 2; } prev = t; }
  return -1;
}
const out: Placed[] = [];
let floating = 0;
for (const q of PLACEMENTS) {
  if (q.off === '_never') continue;
  let [x, y, z] = q.p as [number, number, number], yaw = q.yaw * D;
  if (q.id?.startsWith('wall:')) {
    const [, a, h] = q.id.split(':'), ang = Number(a) * D; x = -55; y = Number(h); z = -129;
    // start beyond the central pillar
    const t = march(x + Math.sin(ang) * 14, y, z + Math.cos(ang) * 14, Math.sin(ang), 0, Math.cos(ang), 40);
    if (t < 4) continue;
    x += Math.sin(ang) * (14 + t); z += Math.cos(ang) * (14 + t); yaw = ang + Math.PI;
    if (Math.hypot(x + 52, z + 150) < 8 || Math.hypot(x + 52, z + 104) < 8) continue; // keep the road clear
  } else if (q.id === 'ceil') { const t = march(x, y, z, 0, 1, 0, 16); if (t < 0) continue; y += t + 0.15; }
  else if (!q.fix) {
    let start = y + 1.4;
    // when the guess is buried, climb out first
    for (let i = 0; i < 60 && rock(x, start, z) >= 0; i++) start += 0.25;
    const t = march(x, start, z, 0, -1, 0, 42);
    if (t < 0) { floating++; console.log('no ground:', q.prop, q.p.join(',')); } else y = start - t;
    y -= q.sink ?? 0.02;
  }
  const s = q.sv ? [q.s * q.sv[0], q.s * q.sv[1], q.s * q.sv[2]] : [q.s, q.s, q.s];
  if (!table[q.prop]) missing.add(q.prop);
  out.push({ prop: q.prop, p: [x, y, z].map((v) => +v.toFixed(3)) as unknown as V3, r: [(q.tx ?? 0) * D, yaw, (q.tz ?? 0) * D].map((v) => +v.toFixed(4)) as unknown as V3, s: s.map((v) => +v.toFixed(3)) as unknown as V3, region: q.region, on: q.on, off: q.off, id: q.id, solid: q.solid ?? !q.tx });
}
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
