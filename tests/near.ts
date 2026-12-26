/** Lists props, colliders and floor heights around a point: tsx tests/near.ts x,y,z [radius] */
import { loadWorld } from './world.ts'; import { readFileSync } from 'node:fs';
const w = await loadWorld(); const placed = JSON.parse(readFileSync('public/assets/world/placed.json', 'utf8'));
const R = Number(process.argv[3] ?? 2.5);
for (const a of process.argv[2].split(' ')) { const [x, y, z] = a.split(',').map(Number); console.log('==', a);
for (const q of placed) if (Math.hypot(q.p[0] - x, q.p[2] - z) < R + 1 && Math.abs(q.p[1] - y) < 4) console.log('prop', q.prop, q.p.map((n: number) => +n.toFixed(2)).join(','), 's', q.s?.map?.((n: number) => +n.toFixed(2)).join(','), q.solid);
for (const b of w.phys.boxes) if (Math.hypot(b.c[0] - x, b.c[2] - z) < R + Math.max(b.h[0], b.h[2]) && Math.abs(b.c[1] - y) < 4) console.log('box', b.c.map((n) => +n.toFixed(2)).join(','), 'h', b.h.map((n) => +n.toFixed(2)).join(','), 'yaw', b.yaw.toFixed(2));
for (let dz = -R; dz <= R; dz += R / 4) console.log((z + dz).toFixed(1).padStart(7), Array.from({ length: 9 }, (_, i) => { const g = w.phys.ground(x - R + (i * R) / 4, y, z + dz, 1.2, 6); return Number.isFinite(g) ? g.toFixed(1).padStart(6) : '     -'; }).join(' ')); }
process.exit(0);
