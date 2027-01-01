/**
 * Finds visible parts of the scenery that somebody can walk into because nothing solid stands there: npx tsx tools/check/clip.ts [--all | --lens | --gaps]
 * Every placed prop's surface is sampled; a sample counts when a person or an animal can stand within a hand's breadth of it.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { Matrix4, Vector3, type Material, type Mesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { matrixOf } from '../../src/render/world/props.ts';
import { loadWorld } from '../../tests/world.ts';
import { initNav, Nav } from '../../src/sim/nav.ts';
import { G } from '../../src/sim/physics.ts';
import { DIGS, PLUG, SHUT } from '../../src/world/entities.ts';
import { OPS } from '../../src/world/layout.ts';
import type { Placed } from '../../src/world/props.ts';

const A = path.resolve(import.meta.dirname, '../../public/assets'), read = (f: string) => readFileSync(path.join(A, f)), gz = (f: string) => new Uint8Array(gunzipSync(read('world/' + f)));
/** Leaves, moss, cobwebs of rope and thin cloth give way; nobody minds brushing through them. */
const SOFT = new Set(['leaf', 'moss', 'rope', 'glow', 'grass', 'foliage', 'shroom_cap', 'shroom_stem']);
export interface Found { prop: string; p: readonly number[]; region: string; human: number; small: number; lo: number[]; hi: number[]; q: Placed }
/** Samples of each prop's surface in its own frame: x, y, z and the area each stands for. */
export async function surfaces(soft = SOFT): Promise<Map<string, number[][]>> {
  const l = new GLTFLoader(), out = new Map<string, number[][]>(); l.setMeshoptDecoder(MeshoptDecoder); (globalThis as { self?: unknown }).self ??= globalThis; let seed = 7; const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const k of ['mine', 'camp', 'village', 'cave', 'ancient', 'machines', 'detail', 'pilgrim']) {
    const b = read(`props/${k}.glb`), g = await l.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, '');
    for (const n of [...g.scene.children]) {
      n.updateMatrixWorld(true); const inv = new Matrix4().copy(n.matrixWorld).invert(), pts: number[][] = []; out.set(n.name, pts);
      n.traverse((o) => { const m = o as Mesh; if (!m.isMesh || soft.has((m.material as Material).name)) return; const M = new Matrix4().multiplyMatrices(inv, m.matrixWorld), p = m.geometry.attributes.position, ix = m.geometry.index!, a = new Vector3(), e = new Vector3(), f = new Vector3();
        for (let i = 0; i < ix.count; i += 3) { a.fromBufferAttribute(p, ix.getX(i)).applyMatrix4(M); e.fromBufferAttribute(p, ix.getX(i + 1)).applyMatrix4(M).sub(a); f.fromBufferAttribute(p, ix.getX(i + 2)).applyMatrix4(M).sub(a); const ar = new Vector3().crossVectors(e, f).length() / 2, c = Math.max(1, Math.min(60, Math.round(ar / 0.015)));
          for (let j = 0; j < c; j++) { let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } if (c === 1) u = v = 1 / 3; pts.push([a.x + e.x * u + f.x * v, a.y + e.y * u + f.y * v, a.z + e.z * u + f.z * v, ar / c]); } } });
    }
  }
  return out;
}
export async function clips(): Promise<Found[]> {
  await initNav(); const nav = new Nav(gz('nav_human.hbz'), gz('nav_small.hbz')), placed = JSON.parse(read('world/placed.json').toString()) as Placed[], surf = await surfaces(), found: Found[] = [];
  const v = new Vector3();
  for (const q of placed) {
    const pts = surf.get(q.prop); if (!pts || q.region === 'none') continue; const M = matrixOf(q), k = Math.cbrt(q.s[0] * q.s[1] * q.s[2]) ** 2, r: Found = { prop: q.prop, p: q.p, region: q.region, human: 0, small: 0, lo: [9, 9, 9], hi: [-9, -9, -9], q };
    for (const [kind, lo, hi] of [['human', 0.3, 1.7], ['small', 0.22, 0.75]] as const) for (const [x, y, z, ar] of pts) {
      v.set(x, y, z).applyMatrix4(M); const n = nav.nearest(kind, { x: v.x, y: v.y - (lo + hi) / 2, z: v.z }, 0.2); if (!n || Math.hypot(n.x - v.x, n.z - v.z) > 0.14) continue; const h = v.y - n.y; if (h < lo || h > hi) continue;
      r[kind] += ar * k; [x, y, z].forEach((c, i) => { r.lo[i] = Math.min(r.lo[i], c); r.hi[i] = Math.max(r.hi[i], c); });
    }
    if (r.human > 0.04 || r.small > 0.04) found.push(r);
  }
  return found.sort((a, b) => b.human + b.small - a.human - a.small);
}
/** Materials that fade out by themselves when the camera comes near (materials.ts). */
const FADES = new Set([...SOFT, 'shroom_cap', 'shroom_stem', 'bark', 'crystal', 'canvas', 'straw']);
/** Stands a person or an animal all over the walkable ground, looks every way with the game's own camera distances, and reports scenery that would reach through the front of the lens (12 cm ahead, 26 by 15 cm) and be cut open. */
export async function lens(spots = 5000, from = 5): Promise<{ looks: number; cut: { prop: string; p: readonly number[]; region: string; n: number; at: number[]; part: number[] }[] }> {
  const w = await loadWorld(), surf = await surfaces(FADES), placed = JSON.parse(read('world/placed.json').toString()) as Placed[], grid = new Map<string, number[]>(), C = 0.5, v = new Vector3(), hits = new Map<number, { n: number; at: number[]; part: number[] }>(); let looks = 0;
  placed.forEach((q, i) => { const M = matrixOf(q); for (const [x, y, z] of surf.get(q.prop) ?? []) { v.set(x, y, z).applyMatrix4(M); const k = `${Math.floor(v.x / C)},${Math.floor(v.y / C)},${Math.floor(v.z / C)}`; let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(v.x, v.y, v.z, i); } });
  w.phys.setFlags(() => false); w.phys.step(); let seed = from; const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // spots: beside the props themselves, where the trouble would be, on ground that can be stood on
  for (let s = 0; s < spots; s++) {
    const q = placed[Math.floor(rnd() * placed.length)], human = s % 3 > 0, a = rnd() * 6.28, d = rnd() * 3.5, n = w.nav.nearest(human ? 'human' : 'small', { x: q.p[0] + Math.sin(a) * d, y: q.p[1], z: q.p[2] + Math.cos(a) * d }, 0.6); if (!n) continue; const g = w.phys.ground(n.x, n.y + 0.3, n.z, 0, 2); if (!Number.isFinite(g)) continue;
    for (let j = 0; j < 10; j++) {
      const yaw = (j + rnd()) * 0.628, pitch = [-0.5, -0.12, 0.35][j % 3], aim = human && j % 4 === 3, h = human ? 1.6 : [0.42, 0.9, 0.66][s % 9 % 3], dist = human ? (aim ? 1.95 : j % 2 ? 3.5 : 2.9) : [1.75, 2.35, 1.95][s % 9 % 3], b = { x: n.x, y: g + h * 0.5, z: n.z }; b.y += w.phys.sweep(b, 0, 1, 0, 0.2, h * 0.5);
      if (human) { const rx = -Math.cos(yaw), rz = Math.sin(yaw), m = w.phys.sweep(b, rx, 0, rz, 0.2, aim ? 0.6 : 0.7); b.x += rx * m; b.z += rz * m; }
      const dx = Math.sin(yaw) * Math.cos(pitch), dy = Math.sin(pitch), dz = Math.cos(yaw) * Math.cos(pitch), l = w.phys.sweep(b, -dx, -dy, -dz, 0.24, dist), c = [b.x - dx * l, b.y - dy * l, b.z - dz * l]; looks++; const seen = new Map<number, Vector3>();
      for (let X = -1; X < 2; X++) for (let Y = -1; Y < 2; Y++) for (let Z = -1; Z < 2; Z++) { const t = grid.get(`${Math.floor(c[0] / C) + X},${Math.floor(c[1] / C) + Y},${Math.floor(c[2] / C) + Z}`); if (t) for (let i = 0; i < t.length; i += 4) { const ex = t[i] - c[0], ey = t[i + 1] - c[1], ez = t[i + 2] - c[2], f = ex * dx + ey * dy + ez * dz; if (f > 0 && f < 0.13 && Math.abs(ex * Math.cos(yaw) - ez * Math.sin(yaw)) < 0.135 && Math.abs((ey - f * dy) / Math.cos(pitch)) < 0.08) seen.set(t[i + 3], new Vector3(t[i], t[i + 1], t[i + 2])); } }
      for (const [i, u] of seen) { const e = hits.get(i); if (e) e.n++; else hits.set(i, { n: 1, part: u.applyMatrix4(matrixOf(placed[i]).invert()).toArray().map((x) => +x.toFixed(2)), at: [n.x, g, n.z, yaw, pitch, human ? 1 : 0, ...c].map((x) => +x.toFixed(2)) }); }
    }
  }
  return { looks, cut: [...hits].map(([i, e]) => ({ prop: placed[i].prop, p: placed[i].p, region: placed[i].region, ...e })).sort((a, b) => b.n - a.n) };
}
/** How much of each blocked passage one can see past its plug, in square metres at the plug, from places up and down the passage at the height an animal's camera has. */
export async function gaps(draw = ''): Promise<{ id: string; gap: number; from: string }[]> {
  const w = await loadWorld(), surf = await surfaces(new Set()), D = Math.PI / 180, C = 0.05, N = 80, M = 56, out: { id: string; gap: number; from: string }[] = [], v = new Vector3(), part = new Matrix4(), whole = new Matrix4();
  for (const d of [...DIGS, ...SHUT.map((q) => ({ ...q, prop: 'debris_pile', s: 1 }))]) {
    let best = 9, line: readonly (readonly number[])[] = [], at = 0; for (const o of OPS) if (o.k === 'tunnel' && o.style === 'crawl') for (let i = 0, l = 0; i + 1 < o.p.length; i++) { const a = o.p[i], b = o.p[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz), t = Math.max(0, Math.min(1, ((d.p[0] - a[0]) * dx + (d.p[2] - a[2]) * dz) / L / L)), e = Math.hypot(d.p[0] - a[0] - dx * t, d.p[2] - a[2] - dz * t) + Math.abs(d.p[1] - a[1] - (b[1] - a[1]) * t) * 0.3; if (e < best) { best = e; line = o.p; at = l + t * L; } l += L; } if (best > 1.5) continue;
    const walk = (k: number): Vector3 | null => { let l = at + k; if (l < 0) { const [a, b] = line, L = Math.hypot(b[0] - a[0], b[2] - a[2]); return new Vector3(a[0] + ((b[0] - a[0]) * l) / L, a[1], a[2] + ((b[2] - a[2]) * l) / L); } for (let i = 0; i + 1 < line.length; i++) { const a = line[i], b = line[i + 1], L = Math.hypot(b[0] - a[0], b[2] - a[2]); if (l <= L || i + 2 === line.length) return new Vector3(a[0] + ((b[0] - a[0]) * l) / L, a[1] + ((b[1] - a[1]) * Math.min(l, L)) / L, a[2] + ((b[2] - a[2]) * l) / L); l -= L; } return null; };
    const s = d.s ?? 1, worst = { id: d.id, gap: 0, from: '' }; let pic: string[] = []; whole.makeRotationY(d.yaw * D).setPosition(...d.p).scale(v.set(s, s, s));
    const pts: Vector3[] = []; for (const q of PLUG[d.prop]) { part.makeRotationY(q.yaw * D).setPosition(...q.p).scale(v.set(...q.s)); for (const p of surf.get(d.prop)!) pts.push(new Vector3(p[0], p[1], p[2]).applyMatrix4(part).applyMatrix4(whole)); }
    for (const k of [-3, -2.2, -1.5, 1.5, 2.2, 3]) {
      const e = walk(k); if (!e) continue; const g = w.phys.ground(e.x, e.y + 0.15, e.z, 0.3, 1.5); if (!Number.isFinite(g)) continue; e.y = g + 0.5; const f = new Vector3(d.p[0], d.p[1] + 0.55, d.p[2]).sub(e), F = f.length(); f.divideScalar(F); if (w.phys.cast(e.x, e.y, e.z, f.x, f.y, f.z, F, G.TERRAIN) >= 0) continue;
      const r = new Vector3(-f.z, 0, f.x).normalize(), u = new Vector3().crossVectors(r, f), cover = new Uint8Array(N * M), rows: string[] = []; let gap = 0;
      for (const p of pts) { v.copy(p).sub(e); const z = v.dot(f); if (z < 0.1) continue; const i = Math.floor(((v.dot(r) / z) * F) / C + N / 2), j = Math.floor(((v.dot(u) / z) * F) / C + M / 2); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (i + a >= 0 && i + a < N && j + b >= 0 && j + b < M) cover[(j + b) * N + i + a] = 1; }
      const free = new Uint8Array(N * M), todo = [(M >> 1) * N + (N >> 1)]; for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { v.copy(f).multiplyScalar(F).addScaledVector(r, (i + 0.5 - N / 2) * C).addScaledVector(u, (j + 0.5 - M / 2) * C); const L = v.length(); free[j * N + i] = w.phys.cast(e.x, e.y, e.z, v.x / L, v.y / L, v.z / L, L * (1 + 1.2 / F), G.TERRAIN) < 0 ? 1 : 0; }
      // only the opening the plug stands in counts, not other ways that happen to be in view beside it
      while (todo.length) { const c = todo.pop()!; if (free[c] !== 1) continue; free[c] = 2; if (!cover[c]) gap++; const i = c % N; if (i) todo.push(c - 1); if (i < N - 1) todo.push(c + 1); if (c >= N) todo.push(c - N); if (c < N * (M - 1)) todo.push(c + N); }
      for (let j = M - 1; j >= 0; j--) { let row = ''; for (let i = 0; i < N; i++) { const c = j * N + i; row += free[c] < 2 ? ' ' : cover[c] ? '.' : '#'; } rows.push(row); }
      if (gap * C * C > worst.gap) { worst.gap = +(gap * C * C).toFixed(2); worst.from = `${k} m along, at ${e.toArray().map((x) => x.toFixed(1)).join(' ')}`; pic = rows; }
    }
    out.push(worst); if (draw === d.id) console.log(pic.filter((x) => x.trim()).join('\n'));
  }
  return out;
}
if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  if (process.argv.includes('--gaps')) { for (const g of await gaps(process.argv[process.argv.indexOf('--gaps') + 1])) console.log(`${g.id.padEnd(16)} seen past the plug ${g.gap} m2  from ${g.from}`); process.exit(0); }
  if (process.argv.includes('--lens')) { const r = await lens(12000), by = new Map<string, number>(); for (const c of r.cut) by.set(c.prop, (by.get(c.prop) ?? 0) + c.n); console.log(`${r.looks} looks, ${r.cut.reduce((t, c) => t + c.n, 0)} cut something open`); console.log([...by].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')); for (const c of r.cut.slice(0, 40)) console.log(c.n, c.prop, c.region, c.p.join(' '), ' part', c.part.join(' '), ' from', c.at.join(' ')); process.exit(0); }
  const f = await clips(), R = (a: number[]): string => a.map((x) => x.toFixed(2)).join(' '); for (const x of f) if (process.argv.includes('--all') || x.human > 0.08 || x.small > 0.08) console.log(`${x.region.padEnd(12)} ${x.prop.padEnd(20)} at ${x.p.map((c) => c.toFixed(1)).join(' ').padEnd(20)} person ${x.human.toFixed(2)} animal ${x.small.toFixed(2)} m2   from ${R(x.lo)} to ${R(x.hi)}${x.q.solid ? '' : '  (not solid)'}${x.q.on ? ' on ' + x.q.on : ''}${x.q.off ? ' off ' + x.q.off : ''}`);
  console.log(`${f.length} places`);
}
