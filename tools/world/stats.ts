import { BOUNDS, regionAt } from '../../src/world/layout.ts';
import { meshChunk, VOX } from './mesher.ts';
const N = 32, S = N * 0.3; const by: Record<string, number> = {};
const part = Number(process.argv[2]), of = Number(process.argv[3]); let n = 0;
for (let z = BOUNDS.min[2]; z < BOUNDS.max[2]; z += S) for (let y = BOUNDS.min[1]; y < BOUNDS.max[1]; y += S) for (let x = BOUNDS.min[0]; x < BOUNDS.max[0]; x += S) {
  if (n++ % 9 !== 4 || (n % of) !== part) continue;
  const m = meshChunk(x, y, z, N); if (!m) continue; const r = regionAt(x + S / 2, y + S / 2, z + S / 2).id; by[r] = (by[r] ?? 0) + m.pos.length / 3 * 9;
}
console.log(JSON.stringify(by));
