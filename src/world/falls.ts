/**
 * Waterfalls as traced over the rock. Each fall is a grid: columns across the lip, rows down the way the water takes. A vertex
 * knows where it is, how long the water has been falling, how much air is beaten into it and how far it has been pulled apart.
 */
export interface FallMesh {
  cols: number; rows: number;
  /** xyz per vertex, column by column within each row. */
  pos: Float32Array;
  /** Per vertex: seconds since the lip, foam 0..1, spread (1 = as wide as at the lip), and 1 where there is water at all. */
  info: Float32Array;
  /** Where water strikes rock or water: xyz, how hard (m/s), and the free radius around it in metres. */
  hits: Float32Array;
}
const P = 180, T = 2500;
export function encodeFalls(f: FallMesh[]): Uint8Array {
  const size = f.reduce((s, q) => s + 16 + q.cols * q.rows * 12 + (q.hits.length / 5) * 10, 4), b = new DataView(new ArrayBuffer(size)); let o = 0; const u16 = (v: number) => { b.setUint16(o, Math.max(0, Math.min(65535, Math.round(v))), true); o += 2; }, i16 = (v: number) => { b.setInt16(o, Math.max(-32767, Math.min(32767, Math.round(v))), true); o += 2; };
  u16(f.length); u16(0);
  for (const q of f) {
    const c = [q.pos[0], q.pos[1], q.pos[2]].map(Math.round); u16(q.cols); u16(q.rows); u16(q.hits.length / 5); u16(0); for (const v of c) i16(v); i16(0);
    for (let i = 0; i < q.cols * q.rows; i++) { for (let k = 0; k < 3; k++) i16((q.pos[i * 3 + k] - c[k]) * P); u16(q.info[i * 4] * T); u16(Math.round(q.info[i * 4 + 1] * 255) * 256 + Math.min(255, Math.round(q.info[i * 4 + 2] * 32))); u16(q.info[i * 4 + 3] * 255); }
    for (let i = 0; i < q.hits.length; i += 5) { for (let k = 0; k < 3; k++) i16((q.hits[i + k] - c[k]) * P); u16(q.hits[i + 3] * 100); u16(q.hits[i + 4] * 100); }
  }
  return new Uint8Array(b.buffer);
}
export function decodeFalls(d: Uint8Array): FallMesh[] {
  const b = new DataView(d.buffer, d.byteOffset, d.byteLength); let o = 0; const u16 = () => { const v = b.getUint16(o, true); o += 2; return v; }, i16 = () => { const v = b.getInt16(o, true); o += 2; return v; }; const n = u16(), out: FallMesh[] = []; u16();
  for (let q = 0; q < n; q++) {
    const cols = u16(), rows = u16(), h = u16(); u16(); const c = [i16(), i16(), i16()]; i16(); const pos = new Float32Array(cols * rows * 3), info = new Float32Array(cols * rows * 4), hits = new Float32Array(h * 5);
    for (let i = 0; i < cols * rows; i++) { for (let k = 0; k < 3; k++) pos[i * 3 + k] = c[k] + i16() / P; info[i * 4] = u16() / T; const v = u16(); info[i * 4 + 1] = (v >> 8) / 255; info[i * 4 + 2] = (v & 255) / 32; info[i * 4 + 3] = u16() / 255; }
    for (let i = 0; i < hits.length; i += 5) { for (let k = 0; k < 3; k++) hits[i + k] = c[k] + i16() / P; hits[i + 3] = u16() / 100; hits[i + 4] = u16() / 100; }
    out.push({ cols, rows, pos, info, hits });
  }
  return out;
}
