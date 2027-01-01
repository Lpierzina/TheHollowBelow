/** Layout -> terrain mesh. `npx tsx tools/world/bakeMesh.ts [workers]` */

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import { load, save } from './common.ts';
import { decodeFalls } from '../../src/world/falls.ts';
import { BOUNDS, PATHS, WATERS, terrainHeight } from '../../src/world/layout.ts';
import { primsIn } from '../../src/world/sdf.ts';
import { decodeTerrain, encodeTerrain, type TerrainChunk } from '../../src/world/terrain.ts';
import { VOX } from './mesher.ts';

const t0 = Date.now(), SUBS = 3, S = SUBS * 32 * VOX, jobs: { id: number; x: number; y: number; z: number; subs: number }[] = [];
for (let z = BOUNDS.min[2]; z < BOUNDS.max[2]; z += S) for (let y = BOUNDS.min[1]; y < BOUNDS.max[1]; y += S) for (let x = BOUNDS.min[0]; x < BOUNDS.max[0]; x += S) jobs.push({ id: jobs.length, x, y, z, subs: SUBS });
const res: (TerrainChunk | null)[] = new Array(jobs.length).fill(null);
// incremental: a group is rebuilt only when the ops touching it, or the meshing code, change
const CACHE = 'node_modules/.cache/hollowbound-world';
mkdirSync(CACHE, { recursive: true });
const code = ['src/world/sdf.ts', 'src/world/noise.ts', 'tools/world/mesher.ts', 'tools/world/meshWorker.ts', 'src/world/terrain.ts'].map((f) => readFileSync(f, 'utf8')).join('') + JSON.stringify([PATHS, WATERS]);
const soak = decodeFalls(load('falls.hbz')); // run bakeFalls first: the rock its water touches is baked wet
const near = (j: { x: number; y: number; z: number }): string => soak.filter((f) => { for (let i = 0; i < f.pos.length; i += 3) if (f.pos[i] > j.x - 8 && f.pos[i] < j.x + S + 8 && f.pos[i + 1] > j.y - 8 && f.pos[i + 1] < j.y + S + 8 && f.pos[i + 2] > j.z - 8 && f.pos[i + 2] < j.z + S + 8) return true; return false; }).map((f) => createHash('sha1').update(new Uint8Array(f.pos.buffer)).digest('hex')).join();
const face = terrainHeight.toString() + readFileSync('src/world/cliff.ts', 'utf8'), first = readFileSync('src/world/hewn.ts', 'utf8') + readFileSync('src/world/calm.ts', 'utf8'), lower = readFileSync('src/world/built.ts', 'utf8'); // the surface alone depends on it
const key = (j: (typeof jobs)[number]) => createHash('sha1').update(code).update(primsIn(j.x - 6, j.y - 6, j.z - 6, j.x + S + 6, j.y + S + 6, j.z + S + 6).some((p) => p.op.k === 'terrain') ? face : '').update(j.x + S > -35 && j.x < 81 && j.y + S > -15.6 && j.z + S > -71 && j.z < 21 ? first : j.x + S > -85 && j.x < 83 && j.z + S > -125 && j.z < -43 ? first + lower : '').update(JSON.stringify([j.x, j.y, j.z, primsIn(j.x - 6, j.y - 6, j.z - 6, j.x + S + 6, j.y + S + 6, j.z + S + 6).map((p) => p.op)]) + near(j)).digest('hex');
const files = jobs.map((j) => `${CACHE}/${key(j)}`);
const todo = jobs.filter((j) => { if (!existsSync(files[j.id])) return true; const b = readFileSync(files[j.id]); res[j.id] = b.length ? decodeTerrain(new Uint8Array(b))[0] : null; return false; });
let next = 0;
await Promise.all(Array.from({ length: Number(process.argv[2] ?? 4) }, () => new Promise<void>((done, fail) => {
  const w = new Worker(new URL('./meshWorker.ts', import.meta.url), { execArgv: ['--import', 'tsx'] });
  const feed = () => { if (next < todo.length) w.postMessage(todo[next++]); else { void w.terminate(); done(); } };
  w.on('message', (m: { id: number; chunk: TerrainChunk | null }) => { res[m.id] = m.chunk; writeFileSync(files[m.id], m.chunk ? encodeTerrain([m.chunk]) : new Uint8Array()); feed(); });
  w.on('error', fail); feed();
})));
const chunks = res.filter((c): c is TerrainChunk => !!c), bin = encodeTerrain(chunks);

save('terrain.hbz', bin);
const v = chunks.reduce((s, c) => s + c.positions.length / 3, 0), t = chunks.reduce((s, c) => s + c.indices.length / 3, 0);
console.log(`terrain: rebuilt ${todo.length}/${jobs.length}; ${chunks.length} chunks, ${v} verts, ${t} tris, ${(bin.length / 1e6).toFixed(1)} MB, far tris ${chunks.filter((c) => c.far).reduce((s, c) => s + c.indices.length / 3, 0)}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
