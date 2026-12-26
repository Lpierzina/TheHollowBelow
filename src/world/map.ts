/** Journal map raster: walkable cells per page, derived from the navigation meshes. */
export interface WorldMap { x0: number; z0: number; w: number; h: number; levels: number; /** 0 none, 1 walkable by people, 2 animal passage only. */ kind: Uint8Array; /** Floor height in half metres. */ y: Int8Array; region: Uint8Array }
export function encodeMap(m: WorldMap): Uint8Array {
  const n = m.w * m.h * m.levels, out = new Uint8Array(20 + n * 3), dv = new DataView(out.buffer);
  [m.x0, m.z0, m.w, m.h, m.levels].forEach((v, i) => dv.setInt32(i * 4, v, true));
  out.set(m.kind, 20); out.set(new Uint8Array(m.y.buffer, m.y.byteOffset, n), 20 + n); out.set(m.region, 20 + n * 2);
  return out;
}
export function decodeMap(b: Uint8Array): WorldMap {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), v = (i: number) => dv.getInt32(i * 4, true), n = v(2) * v(3) * v(4);
  const y = new Int8Array(n); y.set(new Int8Array(b.buffer, b.byteOffset + 20 + n, n));
  return { x0: v(0), z0: v(1), w: v(2), h: v(3), levels: v(4), kind: b.slice(20, 20 + n), y, region: b.slice(20 + n * 2, 20 + n * 3) };
}
/** Player discovery at 2 m resolution. */
export class Discovery {
  readonly w: number; readonly h: number; readonly bits: Uint8Array; private readonly m: WorldMap; count = 0; rev = 0;
  constructor(m: WorldMap) { this.m = m; this.w = Math.ceil(m.w / 2); this.h = Math.ceil(m.h / 2); this.bits = new Uint8Array(Math.ceil((this.w * this.h * m.levels) / 8)); }
  has(level: number, x: number, z: number): boolean { const i = this.idx(level, x, z); return i >= 0 && (this.bits[i >> 3] & (1 << (i & 7))) !== 0; }
  private idx(level: number, x: number, z: number): number { const cx = Math.floor((x - this.m.x0) / 2), cz = Math.floor((z - this.m.z0) / 2); return cx < 0 || cz < 0 || cx >= this.w || cz >= this.h ? -1 : cx + this.w * (cz + this.h * level); }
  mark(level: number, x: number, z: number, y: number, r: number): void {
    const m = this.m;
    for (let dz = -r; dz <= r; dz += 2) for (let dx = -r; dx <= r; dx += 2) {
      if (dx * dx + dz * dz > r * r) continue; const X = Math.floor(x + dx - m.x0), Z = Math.floor(z + dz - m.z0); if (X < 0 || Z < 0 || X >= m.w || Z >= m.h) continue;
      for (let l = 0; l < m.levels; l++) { const i = X + m.w * (Z + m.h * l); if (l !== level && !(m.kind[i] && Math.abs(m.y[i] / 2 - y) < 3)) continue; if (m.kind[i] && Math.abs(m.y[i] / 2 - y) > 4.5) continue; const k = this.idx(l, x + dx, z + dz); if (k >= 0 && !(this.bits[k >> 3] & (1 << (k & 7)))) { this.bits[k >> 3] |= 1 << (k & 7); this.count++; this.rev++; } }
    }
  }
  /** Run-length text form for the save file. */
  save(): string { const o: number[] = []; for (let i = 0; i < this.bits.length;) { let n = 1; while (i + n < this.bits.length && this.bits[i + n] === this.bits[i] && n < 255) n++; o.push(n, this.bits[i]); i += n; } let s = ''; for (const b of o) s += String.fromCharCode(b); return btoa(s); }
  load(t: string): void { try { const s = atob(t); let k = 0; for (let i = 0; i + 1 < s.length; i += 2) { const n = s.charCodeAt(i), v = s.charCodeAt(i + 1); for (let j = 0; j < n && k < this.bits.length; j++) this.bits[k++] = v; } this.rev++; } catch { /* a damaged map only costs fog of war */ } }
}
