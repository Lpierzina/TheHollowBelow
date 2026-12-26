/** Floor/ceiling/side clearance along a polyline: npx tsx tools/world/probe.ts "0,-3,-18" "0,-6,-28" [step] */
import { primsIn, rock } from '../../src/world/sdf.ts';
const pts = process.argv.slice(2).filter((a) => a.includes(',')).map((a) => a.split(',').map(Number)), step = Number(process.argv.slice(2).find((a) => !a.includes(',')) ?? 0.8);
const m = (x: number, y: number, z: number, dx: number, dy: number, dz: number, max = 9) => { const pr = primsIn(x - max, y - max, z - max, x + max, y + max, z + max); for (let t = 0; t < max; t += 0.05) if (rock(x + dx * t, y + dy * t, z + dz * t, pr) >= 0) return t; return max; };
for (let i = 0; i + 1 < pts.length; i++) {
  const [a, b] = [pts[i], pts[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), hx = (b[0] - a[0]), hz = (b[2] - a[2]), hl = Math.hypot(hx, hz) || 1;
  for (let d = 0; d <= L; d += step) {
    const t = d / L, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t + 0.7, z = a[2] + (b[2] - a[2]) * t;
    if (rock(x, y, z) >= 0) { console.log(x.toFixed(1), (y - 0.7).toFixed(1), z.toFixed(1), 'BURIED'); continue; }
    console.log(x.toFixed(1), (y - 0.7).toFixed(1), z.toFixed(1), 'floor', (y - m(x, y, z, 0, -1, 0)).toFixed(2), 'ceil +', m(x, y, z, 0, 1, 0).toFixed(1), 'L', m(x, y, z, hz / hl, 0, -hx / hl).toFixed(1), 'R', m(x, y, z, -hz / hl, 0, hx / hl).toFixed(1));
  }
}
