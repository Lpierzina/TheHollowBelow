// Where the bytes go in the model files: node tools/glbstat.mjs [folder]
import { readFileSync, readdirSync, statSync } from 'node:fs'; import path from 'node:path';
const root = process.argv[2] ?? 'public/assets', T = {}; const walk = (d) => readdirSync(d).flatMap((f) => { const p = path.join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
for (const f of walk(root).filter((p) => p.endsWith('.glb'))) {
  const b = readFileSync(f), n = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + n)), use = new Map(), S = {};
  for (const m of j.meshes ?? []) for (const p of m.primitives) { for (const [k, a] of Object.entries(p.attributes)) use.set(j.accessors[a].bufferView, 'geo ' + k + ' ' + j.accessors[a].componentType); if (p.indices !== undefined) use.set(j.accessors[p.indices].bufferView, 'geo index'); for (const t of p.targets ?? []) for (const a of Object.values(t)) use.set(j.accessors[a].bufferView, 'morph'); }
  for (const i of j.images ?? []) use.set(i.bufferView, 'image ' + i.mimeType); for (const a of j.animations ?? []) for (const s of a.samplers) { use.set(j.accessors[s.input].bufferView, 'anim'); use.set(j.accessors[s.output].bufferView, 'anim'); }
  j.bufferViews.forEach((v, i) => { const k = use.get(i) ?? 'other'; S[k] = (S[k] ?? 0) + v.byteLength; T[k] = (T[k] ?? 0) + v.byteLength; }); console.log(path.relative(root, f).padEnd(34), (b.length / 1e6).toFixed(2), 'MB', Object.entries(S).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${(v / 1e6).toFixed(2)}`).join(', '));
}
console.log('total', Object.entries(T).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / 1e6).toFixed(2)}`).join(', '));
