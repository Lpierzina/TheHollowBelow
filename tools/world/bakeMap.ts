/** Rasterises both navigation meshes into the journal map pages. */
import { init, importNavMesh, getNavMeshPositionsAndIndices } from '@recast-navigation/core';
import { REGIONS, regionAt } from '../../src/world/layout.ts';
import { encodeMap } from '../../src/world/map.ts';
import { load, save } from './common.ts';
await init();
const x0 = -90, z0 = -258, w = 170, h = 362, levels = 4, n = w * h * levels;
const m = { x0, z0, w, h, levels, kind: new Uint8Array(n), y: new Int8Array(n), region: new Uint8Array(n) };
for (const [name, k] of [['nav_small.hbz', 2], ['nav_human.hbz', 1]] as const) {
  const { navMesh } = importNavMesh(load(name)); const [p, ix] = getNavMeshPositionsAndIndices(navMesh);
  for (let t = 0; t < ix.length; t += 3) {
    const [a, b, c] = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3];
    const X0 = Math.floor(Math.min(p[a], p[b], p[c]) - x0), X1 = Math.ceil(Math.max(p[a], p[b], p[c]) - x0), Z0 = Math.floor(Math.min(p[a + 2], p[b + 2], p[c + 2]) - z0), Z1 = Math.ceil(Math.max(p[a + 2], p[b + 2], p[c + 2]) - z0);
    const d = (p[b + 2] - p[c + 2]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 2] - p[c + 2]); if (Math.abs(d) < 1e-6) continue;
    for (let z = Math.max(0, Z0); z < Math.min(h, Z1); z++) for (let x = Math.max(0, X0); x < Math.min(w, X1); x++) for (const [ox, oz] of [[0.5, 0.5], [0.2, 0.2], [0.8, 0.8], [0.2, 0.8], [0.8, 0.2]]) {
      const X = x + x0 + ox, Z = z + z0 + oz, u = ((p[b + 2] - p[c + 2]) * (X - p[c]) + (p[c] - p[b]) * (Z - p[c + 2])) / d, v = ((p[c + 2] - p[a + 2]) * (X - p[c]) + (p[a] - p[c]) * (Z - p[c + 2])) / d;
      if (u < -0.02 || v < -0.02 || u + v > 1.02) continue;
      const Y = u * p[a + 1] + v * p[b + 1] + (1 - u - v) * p[c + 1], r = regionAt(X, Y + 0.5, Z), i = x + w * (z + h * r.level);
      if (k === 2 && m.kind[i] === 1) break; m.kind[i] = k; m.y[i] = Math.max(-127, Math.min(127, Math.round(Y * 2))); m.region[i] = REGIONS.indexOf(r) + 1; break;
    }
  }
}
const size = save('map.hbz', encodeMap(m)); const c = [0, 0, 0, 0]; for (let i = 0; i < n; i++) if (m.kind[i]) c[Math.floor(i / (w * h))]++;
console.log(`map: ${c.join('/')} cells per page, ${(size / 1e3).toFixed(1)} kB gz`);
