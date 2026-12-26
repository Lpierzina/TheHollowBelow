/** Finds where a route breaks: walks nearest-poly samples along a polyline and tests consecutive connectivity. */
import { init, importNavMesh, NavMeshQuery } from '@recast-navigation/core';
import { load } from './common.ts';
await init();
const [k, ...pts] = process.argv.slice(2), { navMesh } = importNavMesh(load(`nav_${k}.hbz`)), q = new NavMeshQuery(navMesh, { maxNodes: 4096 });
const P = pts.map((a) => a.split(',').map(Number)); let prev: { x: number; y: number; z: number } | null = null;
for (let i = 0; i + 1 < P.length; i++) for (let t = 0; t < 1; t += 0.1) {
  const v = { x: P[i][0] + (P[i + 1][0] - P[i][0]) * t, y: P[i][1] + (P[i + 1][1] - P[i][1]) * t, z: P[i][2] + (P[i + 1][2] - P[i][2]) * t };
  const n = q.findNearestPoly(v, { halfExtents: { x: 0.5, y: 0.9, z: 0.5 } });
  if (!n.nearestRef) { console.log('no poly', v.x.toFixed(1), v.y.toFixed(1), v.z.toFixed(1)); continue; }
  if (prev) { const w = q.computePath(prev, n.nearestPoint), e = w.path[w.path.length - 1]; const d = e ? Math.hypot(e.x - n.nearestPoint.x, e.y - n.nearestPoint.y, e.z - n.nearestPoint.z) : 99; if (d > 0.7) console.log('BREAK', prev.x.toFixed(1), prev.y.toFixed(1), prev.z.toFixed(1), '->', n.nearestPoint.x.toFixed(1), n.nearestPoint.y.toFixed(1), n.nearestPoint.z.toFixed(1)); }
  prev = n.nearestPoint;
}
