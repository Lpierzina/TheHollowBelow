/**
 * Shrinks model files for the production build with EXT_meshopt_compression. Geometry only: images are already WebP.
 * Runs from vite.config.ts on the output folder; sources in public/ stay untouched.  node tools/pack.mjs file.glb out.glb
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'; import path from 'node:path';
import { MeshoptEncoder } from 'meshoptimizer';
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
/** Mantissa bits kept per attribute; positions stay within a tenth of a millimetre per metre of model. */
const BITS = { POSITION: 16, NORMAL: 9, TANGENT: 9, TEXCOORD_0: 14, TEXCOORD_1: 14, WEIGHTS_0: 11 };

export async function packGlb(b, reorder = false) {
  await MeshoptEncoder.ready; const jl = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + jl)), bin = b.subarray(28 + jl); if (!j.meshes || j.extensionsUsed?.includes('EXT_meshopt_compression')) return b;
  const role = new Map(), users = new Map(), see = (a, r) => { const v = j.accessors[a].bufferView; if (v === undefined) return; users.set(v, (users.get(v) ?? new Set()).add(a)); if (!role.has(v)) role.set(v, r); };
  for (const m of j.meshes) for (const p of m.primitives) { for (const [k, a] of Object.entries(p.attributes)) see(a, k); if (p.indices !== undefined) see(p.indices, 'index'); for (const t of p.targets ?? []) for (const a of Object.values(t)) see(a, 'morph'); }
  for (const a of j.animations ?? []) for (const s of a.samplers) { see(s.input, 'anim'); see(s.output, 'anim'); } for (const s of j.skins ?? []) if (s.inverseBindMatrices !== undefined) see(s.inverseBindMatrices, 'bind');
  const raw = j.bufferViews.map((v) => new Uint8Array(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength))), whole = (i) => { const u = users.get(i); if (!u || u.size !== 1) return null; const a = j.accessors[[...u][0]]; return (a.byteOffset ?? 0) === 0 && !a.sparse ? a : null; };
  if (reorder) {
    const seen = new Map(); for (const m of j.meshes) for (const p of m.primitives) for (const a of [...Object.values(p.attributes), p.indices]) seen.set(a, (seen.get(a) ?? 0) + 1);
    for (const m of j.meshes) for (const p of m.primitives) {
      const at = Object.values(p.attributes); if (p.indices === undefined || p.targets || (p.mode ?? 4) !== 4 || [...at, p.indices].some((a) => seen.get(a) !== 1 || !whole(j.accessors[a].bufferView))) continue;
      const ia = j.accessors[p.indices], iv = ia.bufferView, src = ia.componentType === 5125 ? new Uint32Array(raw[iv].slice().buffer, 0, ia.count) : Uint32Array.from(new Uint16Array(raw[iv].slice().buffer, 0, ia.count)), n = j.accessors[at[0]].count, [remap, unique] = MeshoptEncoder.reorderMesh(src, true, true); if (unique !== n) continue;
      raw[iv] = ia.componentType === 5125 ? new Uint8Array(src.buffer) : new Uint8Array(Uint16Array.from(src).buffer);
      for (const a of at) { const v = j.accessors[a].bufferView, o = raw[v], st = o.length / n | 0, q = new Uint8Array(o.length); for (let i = 0; i < n; i++) q.set(o.subarray(i * st, i * st + st), remap[i] * st); raw[v] = q; }
    }
  }
  const parts = []; let at = 0, plain = 0; const push = (d) => { const o = at; parts.push(Buffer.from(d.buffer, d.byteOffset, d.length)); at += d.length; const pad = -at & 3; if (pad) { parts.push(Buffer.alloc(pad)); at += pad; } return o; };
  j.bufferViews.forEach((v, i) => {
    const a = whole(i), r = role.get(i); let e = null;
    if (a) {
      const st = v.byteStride ?? SIZE[a.componentType] * N[a.type], tight = st * a.count <= raw[i].length;
      if (r === 'index' && tight && a.count % 3 === 0 && a.componentType !== 5121) e = { d: MeshoptEncoder.encodeIndexBuffer(raw[i].slice(0, st * a.count), a.count, st), mode: 'TRIANGLES', st, n: a.count };
      else if (r !== 'index' && r !== 'bind' && tight && st % 4 === 0 && st <= 64) { let d = raw[i].slice(0, st * a.count), filter; if (BITS[r] && a.componentType === 5126 && st === 4 * N[a.type]) { d = MeshoptEncoder.encodeFilterExp(new Float32Array(d.buffer), a.count, st, BITS[r]); filter = 'EXPONENTIAL'; } e = { d: MeshoptEncoder.encodeVertexBuffer(d, a.count, st), mode: 'ATTRIBUTES', filter, st, n: a.count }; }
    }
    if (e && e.d.length < raw[i].length * 0.95) { const o = push(e.d); v.buffer = 1; v.byteOffset = plain; v.byteLength = e.st * e.n; plain += (v.byteLength + 3) & ~3; v.extensions = { ...v.extensions, EXT_meshopt_compression: { buffer: 0, byteOffset: o, byteLength: e.d.length, byteStride: e.st, count: e.n, mode: e.mode, ...(e.filter ? { filter: e.filter } : {}) } }; }
    else { v.buffer = 0; v.byteOffset = push(raw[i]); v.byteLength = raw[i].length; }
  });
  j.buffers = [{ byteLength: at }, { byteLength: plain, extensions: { EXT_meshopt_compression: { fallback: true } } }]; if (!plain) j.buffers.pop(); else for (const k of ['extensionsUsed', 'extensionsRequired']) j[k] = [...new Set([...(j[k] ?? []), 'EXT_meshopt_compression'])];
  let js = Buffer.from(JSON.stringify(j)); if (js.length % 4) js = Buffer.concat([js, Buffer.alloc(4 - (js.length % 4), 32)]); const head = Buffer.alloc(20), bh = Buffer.alloc(8), body = Buffer.concat(parts); head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + js.length + body.length, 8); head.writeUInt32LE(js.length, 12); head.write('JSON', 16); bh.writeUInt32LE(body.length, 0); bh.write('BIN\0', 4);
  return Buffer.concat([head, js, bh, body]);
}
export async function packFolder(dir) {
  const walk = (d) => readdirSync(d).flatMap((f) => { const p = path.join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; }); let was = 0, now = 0;
  for (const f of walk(dir).filter((p) => p.endsWith('.glb'))) { const a = readFileSync(f), b = await packGlb(a, f.split(path.sep).includes('props')); was += a.length; now += b.length; if (b !== a) writeFileSync(f, b); } return { was, now };
}
if (process.argv[1]?.endsWith('pack.mjs') && process.argv[3]) { const a = readFileSync(process.argv[2]), b = await packGlb(a, process.argv[2].includes('props')); writeFileSync(process.argv[3], b); console.log(a.length, '->', b.length); }
