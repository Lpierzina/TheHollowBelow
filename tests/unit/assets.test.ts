import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer';
import { describe, expect, it } from 'vitest';
import { bundleAssets } from '../../tools/bundleAssets.mjs';
import { packGlb } from '../../tools/pack.mjs';
import { ENEMIES } from '../../src/data/enemies.ts';

const WARBAND = ['thornshot', 'pothelm', 'warbraid', 'skullmother', 'champion', 'longbow'] as const;
const ROOT = path.resolve(import.meta.dirname, '../..'), A = path.join(ROOT, 'public/assets');
interface Gltf { nodes: { name?: string }[]; bufferViews: { buffer: number; byteOffset?: number; byteLength: number; extensions?: { EXT_meshopt_compression?: { byteOffset: number; byteLength: number; byteStride: number; count: number; mode: string; filter?: string } } }[]; accessors: { bufferView: number; count: number; componentType: number; min?: number[]; max?: number[] }[]; meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[]; images?: { mimeType: string }[]; extensionsRequired?: string[] }
const read = (b: Buffer): { j: Gltf; bin: Buffer } => { const n = b.readUInt32LE(12); return { j: JSON.parse(b.toString('utf8', 20, 20 + n)) as Gltf, bin: b.subarray(28 + n) }; };
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = path.join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });

describe('shipped assets', () => {
  it('has a model for every character in the chapter', () => { for (const c of ['kael', 'nyra', 'bram', 'elara', 'fen', 'onyx', 'bristle', 'rune', 'elder', 'smith', 'merchant', 'miner', 'skitterer', 'stalker', 'crawler', 'goblin', 'orc', 'warden', 'gear']) expect(existsSync(path.join(A, `chars/${c}.glb`)), c).toBe(true); });
  it('has everybody at the height the rules give them', () => {
    // where the head bone sits at rest: hair, feathers and horns do not count. A model baked without its last step would be too tall
    const crown = (n: string): number => { const { j } = read(readFileSync(path.join(A, `chars/${n}.glb`))) as unknown as { j: { nodes: { name?: string; children?: number[]; translation?: number[]; rotation?: number[] }[] } }; let y = NaN;
      const turn = (q: number[], v: number[]): number[] => { const [x, b, z, w] = q, t = [2 * (b * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - b * v[0])]; return [v[0] + w * t[0] + b * t[2] - z * t[1], v[1] + w * t[1] + z * t[0] - x * t[2], v[2] + w * t[2] + x * t[1] - b * t[0]]; };
      const mul = (a: number[], b: number[]): number[] => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
      const go = (i: number, p: number[], q: number[]): void => { const o = j.nodes[i], t = turn(q, o.translation ?? [0, 0, 0]), at = [p[0] + t[0], p[1] + t[1], p[2] + t[2]], r = mul(q, o.rotation ?? [0, 0, 0, 1]); if (o.name === 'head') y = at[1]; for (const c of o.children ?? []) go(c, at, r); };
      const kids = new Set(j.nodes.flatMap((o) => o.children ?? [])); j.nodes.forEach((_, i) => { if (!kids.has(i)) go(i, [0, 0, 0], [0, 0, 0, 1]); }); return y; };
    expect(WARBAND.map((n) => +crown(n).toFixed(3))).toEqual([1.427, 1.083, 1.793, 1.675, 1.481, 1.978]); for (const n of WARBAND) expect(ENEMIES[n].height).toBeGreaterThan(crown(n));
  });
  it('has a mesh for every placed prop', () => { const names = new Set(walk(path.join(A, 'props')).filter((f) => f.endsWith('.glb')).flatMap((f) => read(readFileSync(f)).j.nodes.map((n) => n.name ?? ''))); const placed = JSON.parse(readFileSync(path.join(A, 'world/placed.json'), 'utf8')) as { prop: string }[]; for (const p of new Set(placed.map((q) => q.prop))) expect(names.has(p), p).toBe(true); });
  it('has every sound file its manifest lists', () => { const m = JSON.parse(readFileSync(path.join(A, 'audio/manifest.json'), 'utf8')) as { files: Record<string, { url: string }> }; for (const [k, f] of Object.entries(m.files)) expect(existsSync(path.join(A, 'audio', f.url)), k).toBe(true); expect(Object.keys(m.files).length).toBeGreaterThan(20); });
  it('names a licence for every kind of asset', () => { const t = readFileSync(path.join(ROOT, 'docs/ASSET_LICENSES.md'), 'utf8'); for (const f of new Set(walk(A).map((p) => path.relative(A, p).split(path.sep)[0]))) expect(t, f).toContain(`public/assets/${f}`); });
  it('never points at another site', () => { for (const f of walk(path.join(ROOT, 'src'))) expect(readFileSync(f, 'utf8').replace(/http:\/\/www\.w3\.org\/\S+/g, ''), f).not.toMatch(/https?:\/\/(?!github)/); });
});
describe('model packing', () => {
  it.each(['props/camp.glb', 'chars/fen.glb', 'chars/kael.glb'])('keeps %s true to its source', async (f) => {
    await MeshoptDecoder.ready; const src = readFileSync(path.join(A, f)), a = read(src), b = read(await packGlb(src, f.startsWith('props'))); expect(b.j.extensionsRequired).toContain('EXT_meshopt_compression'); expect(b.bin.length).toBeLessThan(a.bin.length * 0.95);
    const get = (g: typeof a, i: number): Buffer => { const v = g.j.bufferViews[g.j.accessors[i].bufferView], e = v.extensions?.EXT_meshopt_compression; if (!e) return Buffer.from(g.bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)); const o = new Uint8Array(e.count * e.byteStride); MeshoptDecoder.decodeGltfBuffer(o, e.count, e.byteStride, new Uint8Array(g.bin.subarray(e.byteOffset, e.byteOffset + e.byteLength)), e.mode as 'ATTRIBUTES', (e.filter ?? 'NONE') as 'NONE'); return Buffer.from(o.buffer); };
    const tri = (g: typeof a, p: Gltf['meshes'][0]['primitives'][0]): number[] => { const q = get(g, p.attributes.POSITION), x = new Float32Array(q.buffer, q.byteOffset, q.length / 4), ib = get(g, p.indices), n = g.j.accessors[p.indices].count, big = g.j.accessors[p.indices].componentType === 5125; const s = [0, 0, 0, 0]; for (let i = 0; i < n; i += 3) { const v = [0, 1, 2].map((k) => (big ? ib.readUInt32LE((i + k) * 4) : ib.readUInt16LE((i + k) * 2)) * 3), [o, c, d] = v, ux = x[c] - x[o], uy = x[c + 1] - x[o + 1], uz = x[c + 2] - x[o + 2], wx = x[d] - x[o], wy = x[d + 1] - x[o + 1], wz = x[d + 2] - x[o + 2], area = Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2; s[0] += area; for (const k of [0, 1, 2]) s[k + 1] += (area * (x[o + k] + x[c + k] + x[d + k])) / 3; } return [s[0], s[1] / s[0], s[2] / s[0], s[3] / s[0]]; };
    a.j.meshes.forEach((m, i) => m.primitives.forEach((p, k) => { const u = tri(a, p), v = tri(b, b.j.meshes[i].primitives[k]); u.forEach((n, q) => expect(Math.abs(n - v[q])).toBeLessThan(0.004 * Math.max(1, Math.abs(n)))); }));
  });
});
describe('bundles', () => {
  it('hold every asset file, byte for byte, in few enough downloads', () => {
    const out = mkdtempSync(path.join(tmpdir(), 'hollowbound-')); try {
      cpSync(A, path.join(out, 'assets'), { recursive: true }); const r = bundleAssets(out), at = path.join(out, 'assets'), index = JSON.parse(readFileSync(path.join(at, 'index.json'), 'utf8')) as { file: string; size: number; boot: boolean; files: Record<string, [number, number]> }[], seen = new Set<string>();
      for (const p of index) { const b = readFileSync(path.join(at, p.file)); expect(b.length).toBe(p.size); expect(p.file).toMatch(/\.[0-9a-f]{16}\.pack$/); for (const [f, [from, n]] of Object.entries(p.files)) { expect(b.subarray(from, from + n).equals(readFileSync(path.join(A, f))), f).toBe(true); expect(seen.has(f), f).toBe(false); seen.add(f); } }
      expect([...seen].sort()).toEqual(walk(A).map((f) => path.relative(A, f).split(path.sep).join('/')).sort()); expect(r.packs).toBeLessThan(25); expect(walk(at).length).toBe(index.length + 1);
      for (const f of ['world/terrain.hbz', 'tex/moss_nrm.webp', 'chars/kael.glb', 'chars/gear.glb', 'anim/human.bin']) expect(index.find((p) => f in p.files)?.boot, f).toBe(true);
    } finally { rmSync(out, { recursive: true, force: true }); }
  });
});
describe('hosting files', () => {
  it('point the host at the committed build and ask it to run nothing', () => {
    const f = JSON.parse(readFileSync(path.join(ROOT, 'fluid.json'), 'utf8')) as { project: string; static_dir: string; functions?: unknown[] }, v = JSON.parse(readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')) as Record<string, unknown>;
    expect(f.static_dir).toBe('site'); expect(f.functions).toBeUndefined(); expect([v.installCommand, v.buildCommand, v.outputDirectory]).toEqual(['', '', 'site']); const at = path.join(ROOT, 'site'), html = readFileSync(path.join(at, 'index.html'), 'utf8');
    for (const m of html.matchAll(/(?:src|href)="\.\/([^"]+)"/g)) expect(existsSync(path.join(at, m[1])), m[1]).toBe(true); for (const p of JSON.parse(readFileSync(path.join(at, 'assets/index.json'), 'utf8')) as { file: string; size: number }[]) expect(statSync(path.join(at, 'assets', p.file)).size, p.file).toBe(p.size);
  });
});
