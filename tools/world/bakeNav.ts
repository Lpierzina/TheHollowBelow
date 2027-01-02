/** Navigation meshes for people and small animals, built from the exact collision geometry. Args: human|small|both */
import { stoneBoxes, STONES } from '../../src/data/lessons.ts';
import { init, exportNavMesh, NavMeshQuery, type NavMesh } from '@recast-navigation/core';
import { generateTiledNavMesh } from '@recast-navigation/generators';
import { ARENA, DIGS, DOORS, INTERACTS, JUMP_LINKS, LIFT, PICKUPS, ROUTES, SPAWN_POINT, SPAWNS, WAYLIGHTS } from '../../src/world/entities.ts';
import { OPS, type V3 } from '../../src/world/layout.ts';
import { placedBoxes } from '../../src/world/props.ts';
import { placed, propTable, save, terrain } from './common.ts';

await init();
const t0 = Date.now(), which = process.argv[2] ?? 'both';
const P: number[] = [], I: number[] = [];
for (const c of terrain()) {
  if (c.far && c.max[1] < -58) continue;
  const o = P.length / 3; for (const v of c.positions) P.push(v); for (const v of c.indices) I.push(v + o);
}
function box(c: V3, h: V3, yaw: number): void {
  const o = P.length / 3, cs = Math.cos(yaw), sn = Math.sin(yaw);
  for (let i = 0; i < 8; i++) { const x = i & 1 ? h[0] : -h[0], y = i & 2 ? h[1] : -h[1], z = i & 4 ? h[2] : -h[2]; P.push(c[0] + x * cs + z * sn, c[1] + y, c[2] - x * sn + z * cs); }
  for (const f of [0, 4, 6, 0, 6, 2, 1, 3, 7, 1, 7, 5, 0, 1, 5, 0, 5, 4, 2, 6, 7, 2, 7, 3, 0, 2, 3, 0, 3, 1, 4, 5, 7, 4, 7, 6]) I.push(o + f);
}
const table = propTable();
/** Low things that nobody clambers over when there is a way round: counted as taller than they are. */
const ROUND = new Set(['stool', 'bottle_crate', 'sack_pile', 'lamp_crate', 'plank_pile', 'rope_coil', 'bucket', 'urn_squat', 'bench_stone', 'tarp_pile', 'map_crate', 'crate_b', 'chopping_block', 'ore_washer', 'wheelbarrow', 'trough', 'hay_pile', 'campfire', 'camp_table', 'table_meal', 'ore_pile']);
for (const q of placed()) for (const b of placedBoxes(q, table)) { const up = ROUND.has(q.prop) ? 0.25 : 0; box([b.c[0], b.c[1] + up, b.c[2]], [b.h[0], b.h[1] + up, b.h[2]], b.yaw); }
// what stands there because it can be used: the lights and the levers, as in physics.ts
for (const l of WAYLIGHTS) box([l.p[0], l.p[1] + 0.6, l.p[2]], [0.34, 0.7, 0.34], 0);
for (const q of STONES) for (const b of stoneBoxes(q)) box(b.c, b.h, b.yaw);
for (const i of INTERACTS) if (i.prop && table[i.prop] && !['claw_marks', 'pressure_drum'].includes(i.prop)) for (const b of placedBoxes({ prop: i.prop, p: i.p, r: [0, ((i.yaw ?? 0) * Math.PI) / 180, 0], s: [1, 1, 1], region: i.region, solid: true }, table)) box(b.c, b.h, b.yaw);
for (const d of DOORS) if (d.bridge) box([d.p[0], d.p[1] + d.lift, d.p[2]], [d.half[0], d.half[1], d.half[2] + 0.25], (d.yaw * Math.PI) / 180); // a little over the lip, or the crack between rock and deck counts as an edge
for (const y of [LIFT.top, LIFT.bottom]) box([LIFT.x, y - 0.15, LIFT.z], [LIFT.half + 0.25, 0.15, LIFT.half + (y === LIFT.top ? 0.75 : 0.25)], 0);
for (const y of [LIFT.top, LIFT.bottom]) for (const s of [-1, 1]) box([LIFT.x + s * LIFT.half, y + 0.6, LIFT.z], [0.08, 0.6, LIFT.half], 0); // its railings, as in physics.ts
// smooth ribbons along the animal crawls: the rock there is too rough for the voxeliser but not for paws
const humanTris = I.length;
for (const o of OPS) if (o.k === 'tunnel' && o.style === 'crawl') for (let i = 0; i + 1 < o.p.length; i++) {
  const a = o.p[i], b = o.p[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, w = 0.56, nx = (-dz / l) * w, nz = (dx / l) * w, e = 0.35, ex = (dx / l) * e, ez = (dz / l) * e, k = P.length / 3, sl = ((b[1] - a[1]) / l) * e, up = 0.07;
  P.push(a[0] + nx - ex, a[1] + up - sl, a[2] + nz - ez, a[0] - nx - ex, a[1] + up - sl, a[2] - nz - ez, b[0] + nx + ex, b[1] + up + sl, b[2] + nz + ez, b[0] - nx + ex, b[1] + up + sl, b[2] - nz + ez); I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3, k, k + 1, k + 2, k + 1, k + 3, k + 2);
}
const pos = new Float32Array(P), idx = new Uint32Array(I);
const V = (p: V3) => ({ x: p[0], y: p[1], z: p[2] });
/**
 * Clears the flags of every polygon that cannot be reached from the village or from any place the chapter uses, so that a ledge
 * someone fell onto never counts as safe ground. Returns how many were cut.
 */
function cutIslands(nav: NavMesh, q: NavMeshQuery, k: 'human' | 'small'): string {
  const beasts = (['fen', 'bristle', 'onyx'] as const).flatMap((c) => Object.values(ROUTES).flatMap((r) => [...r[c]]));
  const seeds: V3[] = [SPAWN_POINT, ARENA.c, ...WAYLIGHTS.map((w) => w.p), ...PICKUPS.map((p) => p.p), ...SPAWNS.map((p) => p.p), ...INTERACTS.map((i) => i.p), ...DIGS.map((d) => d.p), ...(k === 'small' ? beasts : [])];
  const seen = new Set<number>(), open: number[] = [], add = (r: number): void => { if (r && !seen.has(r)) { seen.add(r); open.push(r); } };
  for (const p of seeds) add(q.findNearestPoly(V(p), { halfExtents: { x: 0.8, y: 1.2, z: 0.8 } }).nearestRef);
  while (open.length) { const { tile, poly } = nav.getTileAndPolyByRefUnsafe(open.pop()!); for (let l = poly.firstLink(); l !== 0xffffffff && l !== -1; l = tile.links(l).next()) add(tile.links(l).ref()); }
  let cut = 0, all = 0; for (let t = 0; t < nav.getMaxTiles(); t++) { const tile = nav.getTile(t), h = tile.header(); if (!h) continue; const base = nav.getPolyRefBase(tile); for (let i = 0; i < h.polyCount(); i++) { all++; if (!seen.has(base + i)) { cut++; nav.setPolyFlags(base + i, 0); } } }
  return `${cut} of ${all} polygons cut off`;
}
const cfg = {
  human: { cs: 0.2, h: 1.75, r: 2, climb: 0.42 },
  small: { cs: 0.13, h: 0.66, r: 2, climb: 0.42 },
} as const;
for (const k of ['human', 'small'] as const) {
  if (which !== 'both' && which !== k) continue;
  const c = cfg[k], ch = k === 'small' ? 0.05 : 0.1;
  const r = generateTiledNavMesh(pos, k === 'human' ? idx.subarray(0, humanTris) : idx, {
    tileSize: 80,
    cs: c.cs, ch, walkableSlopeAngle: 47, walkableHeight: Math.ceil(c.h / ch), walkableClimb: Math.floor(c.climb / ch), walkableRadius: c.r, maxEdgeLen: Math.round(10 / c.cs), maxSimplificationError: 1.1,
    minRegionArea: 24, mergeRegionArea: 60, maxVertsPerPoly: 6, detailSampleDist: 5, detailSampleMaxError: 0.8,
    bounds: [[-90, -40, -258], [80, 8, 104]],
    offMeshConnections: JUMP_LINKS.map((l, i) => ({ startPosition: V(l.a), endPosition: V(l.b), radius: 0.9, bidirectional: true, area: 0, flags: 1, userId: 1000 + i })),
  });
  if (!r.success) throw new Error(`${k}: ${r.error}`);
  const q = new NavMeshQuery(r.navMesh, { maxNodes: 8192 }), cut = cutIslands(r.navMesh, q, k), data = exportNavMesh(r.navMesh);
  const size = save(`nav_${k}.hbz`, data);
  const tests: [string, V3, V3][] = [['village-hall', [-3, 0, 80], [0, -2, 0]], ['hall-upper', [0, -2, 0], [0, -6, -38]], ['upper-store', [0, -6, -38], [-26, -6, -33]], ['upper-tool', [0, -6, -38], [25, -6, -30]], ['upper-ledge', [0, -6, -38], [-12, -2.9, -48.6]], ['upper-gallery', [0, -6, -38], [-38, -6, -54]],
    ['upper-D1', [0, -6, -38], [31, -6.9, -44]], ['D1-D2', [31, -6.9, -44], [45, -8, -44.6]], ['D2-camp', [45, -8, -44.6], [60, -10, -47]], ['camp-store', [60, -10, -47], [70, -10, -62.5]], ['camp-return', [60, -10, -47], [2, -6, -33]], ['camp-grotto', [60, -10, -47], [47, -19, -96]], ['grotto-ledge', [47, -19, -96], [60, -14.6, -88]], ['grotto-alcove', [47, -19, -96], [25, -19, -87]],
    ['grotto-water', [47, -19, -96], [-4, -26, -98]], ['water-west', [-4, -26, -98], [-15, -26, -104]], ['water-channel', [-4, -26, -98], [-9, -28.2, -93]], ['water-lift', [-15, -26, -104], [-38, -28, -68]], ['lift-ledge', [-38, -28, -68], [-52, -29, -104]], ['ledge-island', [-52, -29, -104], [-52, -29.2, -130]], ['island-north', [-52, -29.2, -130], [-52, -30.6, -155]], ['north-work', [-52, -30.6, -155], [2, -33, -155]], ['work-balcony', [2, -33, -155], [-32, -22, -126]], ['north-low', [-52, -30.6, -155], [-40, -35.5, -141]], ['north-arena', [-52, -30.6, -155], [-52, -32, -190]], ['lift-top-gallery', [-38, -6, -62], [-38, -6, -54]], ['lift-bottom-hall', [-38, -28, -62], [-34, -28, -66]], ['arena-seal', [-52, -32, -190], [-52, -33, -234]]];
  const bad: string[] = [];
  for (const [n, a, b] of tests) { const w = q.computePath(V(a), V(b), { halfExtents: { x: 1.2, y: 1.2, z: 1.2 } }); const e = w.path[w.path.length - 1]; const d = e ? Math.hypot(e.x - b[0], e.y - b[1], e.z - b[2]) : 99; if (!w.success || d > 1.6) bad.push(`${n}(${d.toFixed(1)}${e ? ` @${e.x.toFixed(1)},${e.y.toFixed(1)},${e.z.toFixed(1)}` : ''})`); }
  // everything a person must touch has to be reachable on foot from the village
  const goals: [string, V3, number][] = k === 'human' ? [...INTERACTS.filter((i) => i.who !== 'companion').map((i) => [i.id, i.p, i.r] as [string, V3, number]), ...PICKUPS.filter((p) => p.region !== 'den').map((p) => [p.id, p.p, 1.1] as [string, V3, number]), ...WAYLIGHTS.map((l) => [l.id, l.p, 2] as [string, V3, number])] : [...PICKUPS.map((p) => [p.id, p.p, 1.1] as [string, V3, number]), ...INTERACTS.filter((i) => i.who !== 'human' && !i.only).map((i) => [i.id, i.p, i.r] as [string, V3, number])];
  for (const [n, p, r2] of goals) { const w = q.computePath(V(SPAWN_POINT), V(p), { halfExtents: { x: 1.6, y: 1.4, z: 1.6 }, maxPathPolys: 2048, maxStraightPathPoints: 1024 }), e = w.path?.[w.path.length - 1], d = e ? Math.hypot(e.x - p[0], e.z - p[2]) : 99; if (d > r2 * 0.95 || Math.abs((e?.y ?? 99) - p[1]) > 1.6) bad.push(`${n}(${d.toFixed(1)})`); }
  for (const a of process.argv.slice(3)) { const [x, y, z] = a.split(',').map(Number); const n = q.findNearestPoly({ x, y, z }, { halfExtents: { x: 0.6, y: 0.8, z: 0.6 } }); console.log(a, n.nearestRef ? `${n.nearestPoint.x.toFixed(2)},${n.nearestPoint.y.toFixed(2)},${n.nearestPoint.z.toFixed(2)}` : 'none'); }
  console.log(`${k}: ${(size / 1e3).toFixed(0)} kB gz, ${cut}, unreachable: ${bad.join(' | ') || 'none'} [${((Date.now() - t0) / 1000).toFixed(0)} s]`);
}
