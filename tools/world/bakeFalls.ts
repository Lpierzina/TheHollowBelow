/** Layout -> the course of every waterfall. Water is sent over the lip column by column: it slides, drops, strikes and spreads. */
import { FALLS, WATERS } from '../../src/world/layout.ts';
import { primsIn, rock } from '../../src/world/sdf.ts';
import { encodeFalls, type FallMesh } from '../../src/world/falls.ts';
import { hash3, noise3 } from '../../src/world/noise.ts';
import { save } from './common.ts';

const D = Math.PI / 180, out: FallMesh[] = []; void WATERS;
for (const [n, f] of FALLS.entries()) {
  const pr = primsIn(f.top[0] - 16, f.bottom - 2, f.top[2] - 16, f.top[0] + 16, f.top[1] + 6, f.top[2] + 16), R = (x: number, y: number, z: number) => rock(x, y, z, pr);
  const dx = Math.sin(f.yaw * D), dz = Math.cos(f.yaw * D), sx = dz, sz = -dx, wide = f.w > 7, cols = Math.max(11, Math.min(33, Math.round(f.w / (wide ? 0.4 : 0.2)) + 1)), H = f.top[1] - f.bottom, rows = Math.round(Math.max(26, Math.min(92, H * 1.5))), back = 2.4;
  type S = { p: [number, number, number]; t: number; foam: number; l: number }; const path: S[][] = [], hit: { p: number[]; v: number }[] = [];
  for (let c = 0; c < cols; c++) {
    const s = (c / (cols - 1) - 0.5) * f.w; let x = f.top[0] + sx * s - dx * back, y = f.top[1] + 0.9, z = f.top[2] + sz * s - dz * back; const P: S[] = [];
    // stand the column on the stream bed inside the spring
    if (R(x, y, z) > -0.05) { path.push(P); continue; } for (let k = 0; k < 60 && R(x, y - 0.05, z) < -0.1; k++) y -= 0.05;
    const j = noise3(s * 0.9 + n * 7, 1.3, n) * 0.5, push = f.push * (1 + j * 0.5); let vx = dx * push, vy = 0, vz = dz * push, t = 0, foam = 0.12, l = 0, air = 0; const dt = 0.01; let still = 0, lying = 0;
    for (let k = 0; k < 2600 && y > f.bottom; k++) {
      if (k % 2 === 0) P.push({ p: [x, y, z], t, foam: Math.min(1, foam), l });
      vy -= 9.8 * dt; const v = Math.hypot(vx, vy, vz), drag = 1 - 0.028 * v * dt; vx *= drag; vy *= drag; vz *= drag; x += vx * dt; y += vy * dt; z += vz * dt; l += v * dt; t += dt; air += dt;
      const lift = 0.09 + 0.03 * j; let d = R(x, y, z) + lift;
      if (d > 0) {
        const e = 0.12; let gx = R(x + e, y, z) - R(x - e, y, z), gy = R(x, y + e, z) - R(x, y - e, z), gz = R(x, y, z + e) - R(x, y, z - e); const gl = Math.hypot(gx, gy, gz) || 1; gx /= -gl; gy /= -gl; gz /= -gl;
        d = Math.min(d, 0.3); x += gx * d; y += gy * d; z += gz * d; const into = -(vx * gx + vy * gy + vz * gz);
        if (into > 0) { // most of the blow is spent; what is left runs along the rock, and the hardest blows throw water out again
          vx += gx * into * 1.05; vy += gy * into * 1.05; vz += gz * into * 1.05; if (into > 2.2) { hit.push({ p: [x, y, z], v: into }); const q = hash3(c, k, n) - 0.5; vx += sx * q * into * 0.12 + dx * into * 0.12; vz += sz * q * into * 0.12 + dz * into * 0.12; vy += into * 0.05; } foam = Math.min(1.1, foam + into * 0.12); air = 0;
        }
        lying = gy > 0.8 ? lying + dt : 0; if (lying > 2.2) { P.length -= Math.min(P.length - 9, 90); break; } // ends in a pool here
        if (gy > 0.45) { const flow = vx * dx + vz * dz, want = Math.max(1.7, f.push); if (flow < want) { vx += dx * (want - flow) * 0.12; vz += dz * (want - flow) * 0.12; } } // more water keeps coming and pushes it on
        const fr = 1 - 1.1 * dt; vx *= fr; vy *= fr; vz *= fr; if (Math.hypot(vx, vy, vz) < 0.2) { if (++still > 60) break; } else still = 0;
      }
      foam += dt * (air > 0.25 ? 0.42 : 0.05) * (1 - Math.min(1, foam)) - (air < 0.1 ? dt * 0.25 * foam : 0);
    }
    if (y <= f.bottom + 0.05) { hit.push({ p: [x, f.bottom, z], v: Math.abs(vy) }); P.push({ p: [x, f.bottom, z], t, foam: 1, l }); }
    path.push(P);
  }
  // a column that got caught high up while the rest went on is dropped, and follows its neighbour unseen
  const ends = path.filter((p) => p.length > 8).map((p) => p[p.length - 1].p[1]).sort((a, b) => a - b), usual = ends[ends.length >> 1];
  const pos = new Float32Array(cols * rows * 3), info = new Float32Array(cols * rows * 4), long = path.filter((p) => p.length > 8).map((p) => p[p.length - 1].t).sort((a, b) => a - b), good = path.map((p) => p.length > 8 && p[p.length - 1].p[1] < usual + Math.max(2, H * 0.12) && p[p.length - 1].t < long[long.length >> 1] * 2.4); /* (one that came to lie on a ledge is not followed further) */
  for (let c = 0; c < cols; c++) { // an edge column that started in rock follows its neighbour, unseen
    let q = c; if (!good[c]) { for (let k = 1; k < cols; k++) { if (good[c - k]) { q = c - k; break; } if (good[c + k]) { q = c + k; break; } } } const p = path[q], L = p[p.length - 1].l; let k = 0;
    for (let r = 0; r < rows; r++) { const l = L * (r / (rows - 1)) ** 1.25; while (k < p.length - 2 && p[k + 1].l < l) k++; const a = p[k], b = p[k + 1], m = Math.min(1, Math.max(0, (l - a.l) / Math.max(1e-6, b.l - a.l))), i = r * cols + c; for (let e = 0; e < 3; e++) pos[i * 3 + e] = a.p[e] + (b.p[e] - a.p[e]) * m; info[i * 4] = a.t + (b.t - a.t) * m; info[i * 4 + 1] = a.foam + (b.foam - a.foam) * m; info[i * 4 + 3] = good[c] ? 1 : 0; }
  }
  // however the rock turns it, the water keeps together: no more than about twice as wide as it left the lip
  for (let r = 1; r < rows; r++) { let m = 0; const lat: number[] = []; for (let c = 0; c < cols; c++) { const i = (r * cols + c) * 3; lat.push(pos[i] * sx + pos[i + 2] * sz); m += lat[c] / cols; } const most = Math.max(...lat.map((v) => Math.abs(v - m))), lim = f.w * 0.5 * (1 + 0.8 * Math.min(1, info[r * cols * 4] / 3)) + 0.2; if (most > lim) for (let c = 0; c < cols; c++) { const i = (r * cols + c) * 3, to = (lat[c] - m) * (lim / most - 1); pos[i] += sx * to; pos[i + 2] += sz * to; for (let k = 0; k < 30 && R(pos[i], pos[i + 1], pos[i + 2]) > -0.06; k++) { pos[i] += dx * 0.06; pos[i + 2] += dz * 0.06; } } }
  // single columns that were thrown far aside would stretch the sheet into a spike: settle them between their neighbours
  for (let pass = 0; pass < 5; pass++) { const q = pos.slice(); for (let r = 1; r < rows; r++) for (let c = 1; c < cols - 1; c++) { const i = (r * cols + c) * 3; for (const e of [0, 1, 2]) pos[i + e] = q[i + e] * 0.5 + (q[i - 3 + e] + q[i + 3 + e]) * 0.25; if (R(pos[i], pos[i + 1], pos[i + 2]) > -0.04) for (const e of [0, 1, 2]) pos[i + e] = q[i + e]; } }
  const step = f.w / (cols - 1); for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = (r * cols + Math.max(0, c - 1)) * 3, b = (r * cols + Math.min(cols - 1, c + 1)) * 3; info[(r * cols + c) * 4 + 2] = Math.min(7.9, Math.hypot(pos[a] - pos[b], pos[a + 1] - pos[b + 1], pos[a + 2] - pos[b + 2]) / (step * (Math.min(cols - 1, c + 1) - Math.max(0, c - 1)))); }
  // gather the blows into a few places, hardest first, each with the room there is for spray
  const places: number[][] = []; const cell = f.w > 7 ? 3 : 1.5; for (const h of hit.sort((a, b) => b.v - a.v)) { if (places.length > 15) break; if (h.p[1] < f.bottom + 3 && places.filter((p) => p[1] < f.bottom + 3).length > (H > 20 ? 4 : 2)) continue; if (places.some((p) => Math.hypot(p[0] - h.p[0], p[1] - h.p[1], p[2] - h.p[2]) < cell)) continue; let r = 0.3; while (r < 4 && [0, 1, 2, 3, 4, 5].every((k) => R(h.p[0] + dx * r * 0.7 + Math.cos(k) * r * 0.6, h.p[1] + 0.3 + r * 0.4, h.p[2] + dz * r * 0.7 + Math.sin(k) * r * 0.6) < 0)) r += 0.25; places.push([...h.p, h.v, r]); }
  out.push({ cols, rows, pos, info, hits: new Float32Array(places.flat()) });
  const last = path.filter((_, i) => good[i]).map((p) => p[p.length - 1]); console.log(`${f.id}: ${good.filter(Boolean).length}/${cols} columns, ${rows} rows, ${Math.min(...last.map((l) => l.t)).toFixed(1)}-${Math.max(...last.map((l) => l.t)).toFixed(1)} s, ends at ${Math.min(...last.map((l) => l.p[1])).toFixed(1)}..${Math.max(...last.map((l) => l.p[1])).toFixed(1)}, strikes ${places.map((p) => `${p[1].toFixed(0)}(${p[3].toFixed(0)})`).join(' ')}`);
}
console.log(`falls: ${(save('falls.hbz', encodeFalls(out)) / 1000).toFixed(0)} kB`);
