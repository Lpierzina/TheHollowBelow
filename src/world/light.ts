/** Irradiance volume container. rgb = sqrt(light / LIGHT_SCALE), a = sun visibility. */
export const LIGHT_SCALE = 6;
/** Direction toward the low evening sun: it shines from the south-east into the mine mouth. */
export const SUN_DIR: [number, number, number] = [0.42, 0.40, 0.815];
export interface LightVolume { dim: [number, number, number]; min: [number, number, number]; cell: number; data: Uint8Array }
export function encodeLight(dim: [number, number, number], min: [number, number, number], cell: number, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(28 + data.length), dv = new DataView(out.buffer);
  for (let i = 0; i < 3; i++) { dv.setUint32(i * 4, dim[i], true); dv.setFloat32(12 + i * 4, min[i], true); }
  dv.setFloat32(24, cell, true); out.set(data, 28);
  return out;
}
export function decodeLight(b: Uint8Array): LightVolume {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), v = (i: number) => dv.getFloat32(12 + i * 4, true);
  return { dim: [dv.getUint32(0, true), dv.getUint32(4, true), dv.getUint32(8, true)], min: [v(0), v(1), v(2)], cell: dv.getFloat32(24, true), data: b.subarray(28) };
}
/** Trilinear sample, linear RGB plus sun visibility. */
export function sampleLight(L: LightVolume, x: number, y: number, z: number, out: number[]): void {
  const fx = (x - L.min[0]) / L.cell - 0.5, fy = (y - L.min[1]) / L.cell - 0.5, fz = (z - L.min[2]) / L.cell - 0.5;
  const i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), [nx, ny, nz] = L.dim;
  out[0] = out[1] = out[2] = out[3] = 0;
  if (i < 0 || j < 0 || k < 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1) { out[0] = out[1] = out[2] = 0.3; out[3] = y > -5 ? 1 : 0; return; }
  for (let q = 0; q < 8; q++) {
    const a = q & 1, b = (q >> 1) & 1, c = q >> 2, w = (a ? fx - i : 1 - fx + i) * (b ? fy - j : 1 - fy + j) * (c ? fz - k : 1 - fz + k), o = (i + a + nx * (j + b + ny * (k + c))) * 4;
    for (let s = 0; s < 4; s++) out[s] += (L.data[o + s] / 255) * w;
  }
  for (let s = 0; s < 3; s++) out[s] = out[s] * out[s] * LIGHT_SCALE;
}
