/** Finds places where water can drip (from rock, stalactites and roots, straight down onto water or stone with nothing in between) and
 *  what stands in running water, so it can break around it.   npx tsx tools/world/bakeWater.ts   writes src/world/waterSpots.ts */
import { writeFileSync } from 'node:fs';
import { REGIONS, WATERS, regionAt, type RegionId } from '../../src/world/layout.ts';
import { rng } from '../../src/world/noise.ts';
import { primsIn, rock } from '../../src/world/sdf.ts';
import { placed, propTable } from './common.ts';

const r = rng(20270101), props = placed(), table = propTable(), out: { x: number; z: number; top: number; floor: number; wet: number; region: RegionId; every: number }[] = [];
/** Yawed footprints with their height, for everything that could catch a drop. */
const solids = props.flatMap((p) => { const t = table[p.prop]; if (!t) return []; const a = p.r[1], c = Math.cos(a), s = Math.sin(a), boxes = t.boxes.length ? t.boxes : [{ c: t.min.map((v, i) => (v + t.max[i]) / 2), h: t.max.map((v, i) => (v - t.min[i]) / 2), yaw: 0 }];
  return boxes.map((b) => ({ prop: p.prop, x: p.p[0] + (b.c[0] * c + b.c[2] * s) * p.s[0], z: p.p[2] + (-b.c[0] * s + b.c[2] * c) * p.s[2], y0: p.p[1] + (b.c[1] - b.h[1]) * p.s[1], y1: p.p[1] + (b.c[1] + b.h[1]) * p.s[1], R: Math.hypot(b.h[0] * p.s[0], b.h[2] * p.s[2]) + 0.12 })); });
const cast = (x: number, y: number, z: number, dy: number, max: number): number => { const pr = primsIn(x - 1, y - max, z - 1, x + 1, y + max, z + 1); for (let t = 0; t < max; t += 0.03) if (rock(x, y + dy * t, z, pr) >= 0) return y + dy * t; return NaN; };
function add(x: number, y: number, z: number, wet: boolean, region: RegionId, tip = NaN, gap = 2.6): boolean {
  const roof = Number.isNaN(tip) ? cast(x, y + 0.6, z, 1, 16) : tip, floor = wet ? y : cast(x, y + 0.5, z, -1, 6); if (Number.isNaN(roof) || Number.isNaN(floor) || roof - floor < 1.9 || roof - floor > 16) return false;
  // rock must be shut above and open all the way down, and nothing may stand or hang in the way
  const pr = primsIn(x - 1, floor - 1, z - 1, x + 1, roof + 2, z + 1); for (let q = floor + 0.12; q < roof - 0.1; q += 0.1) for (const [a, b] of [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]]) if (rock(x + a, q, z + b, pr) >= 0) return false;
  for (const s of solids) if (Math.hypot(s.x - x, s.z - z) < s.R && s.y1 > floor + 0.05 && s.y0 < roof - 0.15) return false;
  if (!wet) { const e = 0.25, h = [[e, 0], [-e, 0], [0, e], [0, -e]].map(([a, b]) => cast(x + a, floor + 0.5, z + b, -1, 1.2)); if (h.some((v) => Number.isNaN(v) || Math.abs(v - floor) > 0.1)) return false; }
  if (out.some((q) => q.region === region && Math.hypot(q.x - x, q.z - z) < gap)) return false;
  out.push({ x, z, top: roof - 0.02, floor, wet: wet ? 1 : 0, region, every: Math.sqrt((roof - floor) / 4.9) + (wet ? 1.4 + r() ** 1.5 * 4.6 : 2 + r() * 5.5) }); return true;
}
const near = (n: number, tries: number, fn: () => boolean): void => { let k = 0; for (let i = 0; i < tries && k < n; i++) if (fn()) k++; };
for (const w of WATERS) {
  if (w.kind === 'abyss' || w.kind === 'channel') continue;
  if (w.kind === 'pool') { const [x, y, z] = w.p[0]; near(3, 60, () => { const a = r() * 6.283, q = Math.sqrt(r()) * 0.62; return add(x + (Math.cos(a) * q * w.w) / 2, y, z + (Math.sin(a) * q * (w.l ?? w.w)) / 2, true, w.region, NaN, 0.9); }); continue; }
  near(16, 3000, () => { const i = Math.floor(r() * (w.p.length - 1)), t = r(), a = w.p[i], b = w.p[i + 1]; return add(a[0] + (b[0] - a[0]) * t + (r() - 0.5) * w.w * 0.6, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + (r() - 0.5) * w.w * 0.5, true, w.region, NaN, 1.7); });
}
// off the tips of what hangs there
for (const p of props) if (/^stalactite|^root_curtain/.test(p.prop) && p.region !== 'chasm' && p.region !== 'seal') { const t = table[p.prop]; if (!t) continue; const tip = p.p[1] + t.min[1] * p.s[1]; if (/^stal/.test(p.prop)) { const f = cast(p.p[0], tip - 0.3, p.p[2], -1, 16); if (!Number.isNaN(f) && !solids.some((s) => s.prop !== p.prop && Math.hypot(s.x - p.p[0], s.z - p.p[2]) < s.R && s.y1 > f + 0.05 && s.y0 < tip - 0.1) && !WATERS.some((w) => w.region === p.region && w.kind === 'stream' && w.p.some((q, i) => i && seg(p.p[0], p.p[2], w.p[i - 1], q) < w.w / 2 + 0.4))) out.push({ x: p.p[0], z: p.p[2], top: tip, floor: f, wet: 0, region: p.region as RegionId, every: 3 + r() * 5 }); } }
function seg(x: number, z: number, a: readonly number[], b: readonly number[]): number { const dx = b[0] - a[0], dz = b[2] - a[2], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t); }
for (const [id, n] of [['entrance', 7], ['upper_works', 10], ['collapsed', 8], ['camp', 6], ['den', 5], ['waterworks', 14], ['lift', 7], ['workshop', 6]] as [RegionId, number][]) { const b = REGIONS.find((q) => q.id === id)!.box; near(n, 6000, () => { const x = b[0] + r() * (b[3] - b[0]), y = b[1] + r() * (b[4] - b[1]), z = b[2] + r() * (b[5] - b[2]); if (regionAt(x, y, z).id !== id || rock(x, y, z) > -0.8) return false; return add(x, y, z, false, id, NaN, 3.4); }); }
const f = (v: number): string => String(Math.round(v * 100) / 100), rows = out.map((d) => `  ['${d.region}', ${f(d.x)}, ${f(d.z)}, ${f(d.top)}, ${f(d.floor)}, ${d.wet}, ${f(d.every)}],`);
const stones: Record<string, string[]> = {};
for (const w of WATERS) if (w.kind === 'stream' || w.kind === 'channel') for (const p of props) { const t = table[p.prop]; if (!t) continue; const ca = Math.cos(p.r[1]), sa = Math.sin(p.r[1]);
  for (const b of t.boxes) { if (p.prop === 'water_wheel' && Math.abs(b.c[0]) < 0.1) continue; /* the wheel itself has its own water */ const x = p.p[0] + (b.c[0] * ca + b.c[2] * sa) * p.s[0], z = p.p[2] + (-b.c[0] * sa + b.c[2] * ca) * p.s[2], y0 = p.p[1] + (b.c[1] - b.h[1]) * p.s[1], y1 = p.p[1] + (b.c[1] + b.h[1]) * p.s[1];
    let d = 1e9, y = 0, ux = 0, uz = 1; for (let i = 1; i < w.p.length; i++) { const q = seg(x, z, w.p[i - 1], w.p[i]); if (q < d) { d = q; y = w.p[i][1]; const l = Math.hypot(w.p[i][0] - w.p[i - 1][0], w.p[i][2] - w.p[i - 1][2]); ux = (w.p[i][0] - w.p[i - 1][0]) / l; uz = (w.p[i][2] - w.p[i - 1][2]) / l; } }
    // half extents seen across and along the current
    const yaw = p.r[1] + b.yaw, c = Math.cos(yaw), s = Math.sin(yaw), hx = b.h[0] * p.s[0], hz = b.h[2] * p.s[2], ext = (vx: number, vz: number): number => Math.abs(vx * c - vz * s) * hx + Math.abs(vx * s + vz * c) * hz, across = ext(-uz, ux), along = ext(ux, uz);
    if (y1 < y + 0.03 || y0 > y || d > w.w / 2 + across * 0.8) continue; (stones[w.id] ??= []).push(`[${[x, z, across, along].map(f).join(', ')}]`); } }
console.log('in the current:', Object.entries(stones).map(([k, v]) => `${k} ${v.length}`).join(', '));
writeFileSync('src/world/waterSpots.ts', `import type { RegionId } from './layout.ts';\n/** Written by tools/world/bakeWater.ts. What stands in running water: x, z, half its width across the current and along it. */\nexport const STONES: Record<string, [number, number, number, number][]> = {\n${Object.entries(stones).map(([k, v]) => `  ${k}: [${v.join(', ')}],`).join('\n')}\n};\n/** Where it drips: region, x, z, where the drop lets go, where it lands, 1 = in water, seconds between drops. */\nexport const DRIP_SPOTS: [RegionId, number, number, number, number, number, number][] = [\n${rows.join('\n')}\n];\n`);
const c: Record<string, string> = {}; for (const d of out) c[d.region] = `${Number((c[d.region] ?? '0/0').split('/')[0]) + 1}/${Number((c[d.region] ?? '0/0').split('/')[1]) + d.wet}`; console.log(out.length, 'drips (all/on water)', c);
