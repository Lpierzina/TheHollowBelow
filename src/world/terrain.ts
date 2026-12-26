/** Binary terrain container shared by the bake tool, the simulation (collision) and the renderer. */
export interface TerrainChunk {
  surface: boolean;
  far: boolean;
  min: [number, number, number];
  max: [number, number, number];
  positions: Float32Array;
  normals: Int8Array;     // xyz + wetness
  weights: Uint8Array;    // rock, ground, masonry, paving (surface: cliff, path, grass, cobble)
  ao: Uint8Array;
  indices: Uint32Array;
}
const MAGIC = 0x48425431; // HBT1

export function encodeTerrain(chunks: TerrainChunk[]): Uint8Array {
  let size = 8;
  for (const c of chunks) { const n = c.positions.length / 3; size += 36 + n * 6 + n * 4 + n * 4 + n + pad(n * 15) + c.indices.length * (n > 65535 ? 4 : 2); size += pad(size); }
  const buf = new ArrayBuffer(size + 64), dv = new DataView(buf), u8 = new Uint8Array(buf);
  dv.setUint32(0, MAGIC, true); dv.setUint32(4, chunks.length, true);
  let o = 8;
  for (const c of chunks) {
    const n = c.positions.length / 3;
    dv.setUint32(o, n, true); dv.setUint32(o + 4, c.indices.length, true); dv.setUint32(o + 8, (c.surface ? 1 : 0) | (c.far ? 2 : 0), true);
    for (let i = 0; i < 3; i++) { dv.setFloat32(o + 12 + i * 4, c.min[i], true); dv.setFloat32(o + 24 + i * 4, c.max[i], true); }
    o += 36;
    for (let i = 0; i < n * 3; i++) { const a = i % 3, s = c.max[a] - c.min[a] || 1; dv.setUint16(o, Math.round(((c.positions[i] - c.min[a]) / s) * 65535), true); o += 2; }
    u8.set(new Uint8Array(c.normals.buffer, c.normals.byteOffset, n * 4), o); o += n * 4;
    u8.set(c.weights, o); o += n * 4; u8.set(c.ao, o); o += n;
    o += pad(n * 15);
    if (n > 65535) { for (const v of c.indices) { dv.setUint32(o, v, true); o += 4; } } else for (const v of c.indices) { dv.setUint16(o, v, true); o += 2; }
    o += pad(o);
  }
  return u8.slice(0, o);
}
const pad = (n: number) => (4 - (n % 4)) % 4;

export function decodeTerrain(data: Uint8Array): TerrainChunk[] {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (dv.getUint32(0, true) !== MAGIC) throw new Error('terrain: bad magic');
  const out: TerrainChunk[] = [], cnt = dv.getUint32(4, true);
  let o = 8;
  for (let q = 0; q < cnt; q++) {
    const n = dv.getUint32(o, true), ni = dv.getUint32(o + 4, true), fl = dv.getUint32(o + 8, true);
    const min: [number, number, number] = [0, 0, 0], max: [number, number, number] = [0, 0, 0];
    for (let i = 0; i < 3; i++) { min[i] = dv.getFloat32(o + 12 + i * 4, true); max[i] = dv.getFloat32(o + 24 + i * 4, true); }
    o += 36;
    const positions = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) { const a = i % 3; positions[i] = min[a] + (dv.getUint16(o, true) / 65535) * (max[a] - min[a]); o += 2; }
    const normals = new Int8Array(data.slice(o, o + n * 4).buffer); o += n * 4;
    const weights = data.slice(o, o + n * 4); o += n * 4;
    const ao = data.slice(o, o + n); o += n; o += pad(n * 15);
    const indices = new Uint32Array(ni);
    if (n > 65535) for (let i = 0; i < ni; i++) { indices[i] = dv.getUint32(o, true); o += 4; }
    else for (let i = 0; i < ni; i++) { indices[i] = dv.getUint16(o, true); o += 2; }
    o += pad(o);
    out.push({ surface: !!(fl & 1), far: !!(fl & 2), min, max, positions, normals, weights, ao, indices });
  }
  return out;
}
