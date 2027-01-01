/** The rock of the three levels and what lies about in it. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { columns, flowAt } from '../../src/world/basalt.ts';
import { BUILT, COURT, FORGE, HALL, onRound, SANCTUM, SLITS, WATCH, WATCHERS } from '../../src/world/built.ts';
import { CALM_SPOTS, HUNG } from '../../src/world/calm.ts';
import { DRESSING } from '../../src/world/dressing.ts';
import { hewn, rugged } from '../../src/world/hewn.ts';
import { OPS } from '../../src/world/layout.ts';
import { rng } from '../../src/world/noise.ts';
import type { Placed, PropTable } from '../../src/world/props.ts';
import { PRIMS, rock } from '../../src/world/sdf.ts';
import { SEAMS } from '../../src/world/seams.ts';
import { buried, seen } from '../../tools/check/free.ts';
import { loadWorld } from '../world.ts';

const at = (f: string): never => JSON.parse(readFileSync(new URL(`../../public/assets/world/${f}`, import.meta.url), 'utf8')) as never, placed = at('placed.json') as Placed[], table = at('colliders.json') as PropTable;

/** Parts of what the engineers built that run into a room or passage other than the hall they belong to. */
const meets = (halls: readonly { x: number; z: number; hx: number; hz: number; y: number }[]): string[] => { const met: string[] = []; for (const h of halls) {
  const hall = OPS.findIndex((o) => o.k === 'room' && o.c[0] === h.x && o.c[2] === h.z); expect(hall).toBeGreaterThan(0); const own = BUILT.filter((q) => q.box[0] > h.x - h.hx - 4 && q.box[3] < h.x + h.hx + 4 && q.box[2] > h.z - h.hz - 4 && q.box[5] < h.z + h.hz + 4 && q.box[1] > h.y - 1); expect(own.length).toBeGreaterThan(8);
  for (const part of own) for (let i = 0; i < OPS.length; i++) { const q = PRIMS[i], o = OPS[i], b = part.box; if (i === hall || !q.carve || (o.k === 'void' && o.c[0] === -9) || q.box[0] > b[3] || q.box[3] < b[0] || q.box[1] > b[4] || q.box[4] < b[1] || q.box[2] > b[5] || q.box[5] < b[2]) continue;
    out: for (let x = b[0]; x <= b[3]; x += 0.25) for (let y = b[1]; y <= b[4]; y += 0.25) for (let z = b[2]; z <= b[5]; z += 0.25) if (part.d(x, y, z) < (part.carve ? 0.1 : 0) && q.d(x, y, z) < (part.carve ? 0.1 : -0.15)) { met.push(`${part.carve ? 'opening' : 'ledge'} at ${[x, y, z].map((v) => v.toFixed(1)).join(' ')} meets ${o.k} ${i}`); break out; } } } return met; };

describe('the rock of the first level', () => {
  it('never comes further into a room than the plain wall, up to above head height', () => {
    const r = rng(5); for (let i = 0; i < 20000; i++) { const x = -30 + r() * 105, y = -11 + r() * 12, z = -65 + r() * 78, up = r() * 1.9, plain = (r() - 0.5) * 0.9; for (const face of ['cave', 'mine'] as const) expect(hewn(face, x, y, z, up, plain)).toBeGreaterThanOrEqual(plain - 1e-9); }
  });
  it('has a shape of its own, but stays as it was where something hangs or somebody climbs, and not in the village', () => {
    const r = rng(9), d: number[] = []; for (let i = 0; i < 4000; i++) { const x = -14 + r() * 28, z = -49 + r() * 22; if (rugged(x, -2, z) > 0.99) d.push(hewn('cave', x, -2, z, 4, 0)); }
    const mean = d.reduce((a, b) => a + b, 0) / d.length, dev = Math.sqrt(d.reduce((a, b) => a + (b - mean) ** 2, 0) / d.length); expect(d.length).toBeGreaterThan(800); expect(dev).toBeGreaterThan(0.25); expect(Math.max(...d)).toBeGreaterThan(0.9); expect(Math.min(...d)).toBeLessThan(-0.5);
    for (const [x, y, z] of CALM_SPOTS) expect(hewn('cave', x, y, z, 1.5, 0.123)).toBe(0.123);
    expect(rugged(0, 2, 24)).toBe(0);
  });
  it('leaves every place on the first level within reach', async () => {
    const { nav } = await loadWorld(), home = { x: 0, y: -2, z: -2 }; for (const p of [[0, -3, -15], [0, -6, -38], [-26, -6, -33], [25, -6, -30], [-31, -6, -50], [31, -6.9, -44], [43.6, -8, -44.6], [62, -10, -48], [70, -10, -62]]) expect(nav.path('human', home, { x: p[0], y: p[1], z: p[2] }).complete, p.join(' ')).toBe(true);
  });
});

describe('the rock of the second level', () => {
  it('hangs in folds and stands back in bays, but never comes further in than the plain wall where people walk', () => {
    const r = rng(6), d: number[] = []; for (let i = 0; i < 20000; i++) { const x = 20 + r() * 50, y = -20 + r() * 8, z = -112 + r() * 44, up = r() * 1.9, plain = (r() - 0.5) * 1.6; expect(hewn('karst', x, y, z, up, plain)).toBeGreaterThanOrEqual(plain - 1e-9); if (i % 4 === 0 && rugged(x, y, z) > 0.99) d.push(hewn('karst', x, y, z, 4, 0)); }
    const mean = d.reduce((a, b) => a + b, 0) / d.length, dev = Math.sqrt(d.reduce((a, b) => a + (b - mean) ** 2, 0) / d.length); expect(d.length).toBeGreaterThan(1500); expect(dev).toBeGreaterThan(0.35); expect(Math.max(...d)).toBeLessThanOrEqual(1.85); expect(Math.min(...d)).toBeGreaterThan(-1.3);
  });
  it('is level behind crystal and creepers on the wall', () => { expect(HUNG.length).toBeGreaterThan(10); for (const [x, y, z, , n] of HUNG) for (const [a, b] of [[0.5, 0], [-0.5, 0], [0, 0.4], [0, -0.4]]) expect(Math.abs(hewn('karst', x + a, y + b, z, 4, 0.3) - 0.3 - (n - 0.3) * rugged(x + a, y + b, z))).toBeLessThan(0.25); }); /* (two that hang close together share the wall between them) */
  it('the arches, coffers and breaches of the engineers hall open no way into any other room or passage', () => { expect(meets([{ ...HALL }])).toEqual([]); });
  it('leaves every place on the second level within reach, for people and for animals', async () => {
    const { nav } = await loadWorld(), from = { x: 62, y: -10, z: -48 }; for (const p of [[43, -15, -68], [46, -19, -96], [30, -19, -93], [60, -14.6, -90], [25.4, -19, -87], [19, -20.6, -103], [8.2, -23, -104], [-4, -26, -97], [-14.2, -26, -115], [-29, -27.5, -80], [-33, -28, -64], [-44, -28.4, -84], [-52, -29, -103]]) for (const who of ['human', 'small'] as const) expect(nav.path(who, from, { x: p[0], y: p[1], z: p[2] }).complete, `${who} to ${p.join(' ')}`).toBe(true);
    for (const p of [[28, -17, -75], [-22.4, -21.4, -106], [-4, -20, -124]]) expect(nav.path('small', { x: p[0], y: p[1], z: p[2] }, { x: p[0] + 1.5, y: p[1], z: p[2] }).complete, p.join(' ')).toBe(true);
  });
  it('the high ledge of the grotto joins the wall behind it: there is no gap to fall into', () => { const gap: string[] = []; for (let x = 55.5; x < 67; x += 0.25) for (let z = -92; z < -80; z += 0.25) if (rock(x, -13.6, z) < 0 && rock(x, -15.2, z) < 0) gap.push(`${x} ${z}`); expect(gap).toEqual([]); });
  it('every seam of crystal lies in a wall or roof, and its light stands in the open before it', () => { for (const q of SEAMS) { expect(rock(...(q.from as [number, number, number])), q.from.join(' ')).toBeLessThan(0); let near = false; const r = rng(3); for (let i = 0; i < 400 && !near; i++) { const a = r() * 6.28, e = (r() - 0.5) * 3, t = r() * q.r * 0.5; near = Math.abs(rock(q.p[0] + Math.cos(a) * Math.cos(e) * t, q.p[1] + Math.sin(e) * t, q.p[2] + Math.sin(a) * Math.cos(e) * t)) < 0.15; } expect(near, q.p.join(' ')).toBe(true); } });
});

describe('the rock and the halls of the third level', () => {
  it('basalt stands in columns: whole faces at different depths, and the same wherever you ask from', () => {
    const deep = (x: number): number => -58 - x, steps: number[] = []; let last = NaN; for (let z = -150; z < -110; z += 0.1) { const y = -52, f = flowAt(-58, y, z); if (f[1] > 0.55) continue; const d = columns(-58, y, z, (x) => deep(x), new Map(), 1, () => -9); if (!Number.isNaN(last)) steps.push(Math.abs(d - last)); last = d; expect(columns(-58, y, z, (x) => deep(x), new Map(), 1, () => -9)).toBe(d); }
    expect(steps.filter((v) => v < 0.1).length / steps.length).toBeGreaterThan(0.9); expect(steps.filter((v) => v > 0.15).length).toBeGreaterThan(3); /* faces of six-sided columns lean away by 45 degrees at the most; between two columns there is a step */
  });
  it('the windows, niches and breaches of the three halls open no way into any other room or passage', () => { expect(meets([FORGE, COURT, SANCTUM])).toEqual([]); });
  it('leaves every place on the third level within reach, for people and for animals', async () => {
    const { nav } = await loadWorld(), from = { x: -52, y: -29, z: -103 }; for (const p of [[-45, -30.6, -156], [-20, -32, -157], [-4, -33, -152], [6, -33, -163], [-54, -31, -165.5], [-52, -32, -182], [-64, -32, -196], [-40, -32, -204], [-52, -33, -226], [-62, -33, -240]]) for (const who of ['human', 'small'] as const) expect(nav.path(who, from, { x: p[0], y: p[1], z: p[2] }).complete, `${who} to ${p.join(' ')}`).toBe(true);
  });
  it('the way through is as wide and as high as it was: nothing of the rock reaches into it', async () => {
    const { nav } = await loadWorld(), tight: string[] = []; for (const [a, b] of [[[-52, -29, -103], [-54, -31, -165.5]], [[-52, -29, -103], [-4, -33, -152]], [[-54, -31, -165.5], [-52, -33, -226]]]) { const way = nav.path('human', { x: a[0], y: a[1], z: a[2] }, { x: b[0], y: b[1], z: b[2] }); expect(way.complete).toBe(true);
      for (let i = 1; i < way.pts.length; i++) { const p = way.pts[i - 1], q = way.pts[i], n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.5); for (let k = 0; k <= n; k++) { const x = p.x + ((q.x - p.x) * k) / n, y = p.y + ((q.y - p.y) * k) / n, z = p.z + ((q.z - p.z) * k) / n; for (const up of [0.8, 1.3, 1.9, 2.3]) if (rock(x, y + up, z) >= 0) tight.push([x, y + up, z].map((v) => v.toFixed(1)).join(' ')); } } } expect(tight).toEqual([]);
  });
  it('a pair of stone watchers stands in every niche of the hall of the Warden, on solid stone and in plain sight', () => {
    const pairs = placed.filter((q) => q.id === 'watch'); expect(pairs.length).toBe(8); for (const q of WATCHERS) { expect(rock(q.x + q.nx * WATCH.deep * 0.5, COURT.y + WATCH.up - 0.3, q.z + q.nz * WATCH.deep * 0.5)).toBeGreaterThan(0); expect(rock(q.x + q.nx * WATCH.deep * 0.5, COURT.y + WATCH.up + 2, q.z + q.nz * WATCH.deep * 0.5)).toBeLessThan(0); } for (const q of pairs) expect(seen(q, table), q.p.join(' ')).toBeGreaterThan(0.45);
  });
  it('the slits round the seal are open from the floor to under the sky', () => { for (const a of SLITS) { const q = onRound(SANCTUM, a); for (const up of [2, 7, 13]) expect(rock(q.x + q.nx * 0.2, SANCTUM.y + up, q.z + q.nz * 0.2), `${a} at ${up}`).toBeLessThan(0); } });
});

describe('what lies and hangs about', () => {
  it('is nowhere swallowed by the rock', () => { expect(buried(placed, table, 0.15).map((b) => `${b.prop} at ${b.p.join(' ')}`)).toEqual([]); });
  it('the tunnel has come down where the story says so: a heap on either side of the blockage', () => { const heaps = placed.filter((q) => q.prop === 'rubble_large' && q.region === 'collapsed'); expect(heaps.length).toBe(2); for (const q of heaps) { expect(Math.abs(q.p[1] + 7.5)).toBeLessThan(1); expect(seen(q, table)).toBeGreaterThan(0.3); } expect(heaps[0].p[0]).toBeLessThan(37.5); expect(heaps[1].p[0]).toBeGreaterThan(38.5); });
  it('the loose rock of the first two levels lies in the open and out of the way', async () => {
    expect(DRESSING.length).toBeGreaterThan(220); const { nav } = await loadWorld(), way = nav.path('human', { x: 0, y: -1.4, z: 11 }, { x: 62, y: -10, z: -48 }); expect(way.complete).toBe(true);
    for (const [prop, x, y, z, yaw, s, , solid] of DRESSING) { expect(seen({ prop, p: [x, y, z], r: [0, (yaw * Math.PI) / 180, 0], s: [s, s, s], region: '', solid: false }, table), `${prop} at ${x} ${y} ${z}`).toBeGreaterThan(0.4); if (solid) for (const q of way.pts) expect(Math.hypot(q.x - x, q.z - z) > 0.8 || Math.abs(q.y - y) > 2, `${prop} at ${x} ${y} ${z}`).toBe(true); }
  });
});
