import { CanvasTexture, DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, RepeatWrapping, RGBAFormat, SRGBColorSpace, Texture, UnsignedByteType } from 'three';
import { asset } from './files.ts';

/** Loads tiling sets on demand, scaled to the quality preset, and hands out shared Texture objects. */
export class TextureBank {
  private readonly cache = new Map<string, Texture>(); private readonly pending: Promise<unknown>[] = [];
  readonly size: number; readonly aniso: number;
  constructor(size: number, aniso: number) { this.size = size; this.aniso = aniso; }
  get(name: string, srgb: boolean, repeat = 1): Texture {
    const key = `${name}:${repeat}`; const hit = this.cache.get(key); if (hit) return hit;
    const t = new Texture(); t.colorSpace = srgb ? SRGBColorSpace : LinearSRGBColorSpace; t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(repeat, repeat); t.flipY = false; t.anisotropy = this.aniso; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.name = name;
    this.cache.set(key, t);
    this.pending.push(bitmap(asset(`tex/${name}.webp`), this.size).then((b) => { t.image = b; t.needsUpdate = true; }).catch((e: unknown) => { console.error('texture', name, e); t.image = blank(); t.needsUpdate = true; }));
    return t;
  }
  async ready(): Promise<void> { while (this.pending.length) await Promise.all(this.pending.splice(0)); }
  /**
   * Packs whole sets into two arrays: colour + roughness, and normal xy + occlusion + metal. A shader that blends many ground
   * types can then reach all of them through two samplers.
   */
  async array(names: string[]): Promise<{ col: DataArrayTexture; nrm: DataArrayTexture }> {
    const n = this.size, A = new Uint8Array(n * n * 4 * names.length), B = new Uint8Array(n * n * 4 * names.length);
    await Promise.all(names.map(async (name, l) => {
      const [a, r, o] = await Promise.all(['albedo', 'nrm', 'orm'].map(async (k) => pixels(await bitmap(asset(`tex/${name}_${k}.webp`), n), n)));
      for (let i = 0, q = l * n * n * 4; i < n * n * 4; i += 4, q += 4) { A[q] = a[i]; A[q + 1] = a[i + 1]; A[q + 2] = a[i + 2]; A[q + 3] = o[i + 1]; B[q] = r[i]; B[q + 1] = r[i + 1]; B[q + 2] = o[i]; B[q + 3] = o[i + 2]; }
    }));
    const mk = (d: Uint8Array) => { const t = new DataArrayTexture(d as Uint8Array<ArrayBuffer>, n, n, names.length); t.format = RGBAFormat; t.type = UnsignedByteType; t.wrapS = t.wrapT = RepeatWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.anisotropy = this.aniso; t.needsUpdate = true; return t; };
    return { col: mk(A), nrm: mk(B) };
  }
  dispose(): void { for (const t of this.cache.values()) t.dispose(); this.cache.clear(); }
}
async function bitmap(url: string, size: number): Promise<ImageBitmap> {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); const b = await r.blob();
  const full = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); if (full.width <= size) return full;
  const s = await createImageBitmap(full, { resizeWidth: size, resizeHeight: size, resizeQuality: 'medium' }); full.close(); return s;
}
function pixels(b: ImageBitmap, n: number): Uint8ClampedArray { const c = new OffscreenCanvas(n, n), g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(b, 0, 0, n, n); b.close(); return g.getImageData(0, 0, n, n).data; }
function blank(): HTMLCanvasElement { const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d')!; g.fillStyle = '#888'; g.fillRect(0, 0, 4, 4); return c; }

/** Soft round sprite and a few drawn masks, made at start-up so no extra files ship. */
export function spriteSheet(): CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!; let seed = 5; const r = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const cell = (i: number, f: (x: number, y: number) => void) => { g.save(); g.translate((i % 4) * 128 + 64, Math.floor(i / 4) * 128 + 64); g.beginPath(); g.rect(-63, -63, 126, 126); g.clip(); f(0, 0); g.restore(); };
  const glow = (rad: number, a: number, x = 0, y = 0, k = 1) => { const q = g.createRadialGradient(x, y, 0, x, y, rad); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(0.35 * k, `rgba(255,255,255,${a * 0.42})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(-64, -64, 128, 128); };
  cell(0, () => glow(60, 1)); // soft dot
  cell(1, () => { for (let i = 0; i < 26; i++) glow(16 + r() * 20, 0.16, (r() - 0.5) * 60, (r() - 0.5) * 60); }); // smoke
  cell(2, () => { glow(26, 0.5); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineCap = 'round'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, -54); g.lineTo(0, 54); g.stroke(); }); // streak
  cell(3, () => { g.strokeStyle = 'rgba(255,255,255,.9)'; for (let i = 0; i < 4; i++) { g.lineWidth = 5 - i; g.globalAlpha = 0.9 - i * 0.2; g.beginPath(); g.arc(0, 0, 54 - i * 4, 0, 7); g.stroke(); } }); // ring
  cell(4, () => { g.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { g.globalAlpha = 0.75 + r() * 0.25; const a = r() * 6.3, q = 14 + r() * 16; g.beginPath(); for (let k = 0; k < 6; k++) { const b = a + k * 1.05 + r() * 0.4, d = q * (0.6 + r() * 0.5); g.lineTo(Math.cos(b) * d, Math.sin(b) * d); } g.closePath(); g.fill(); } }); // chip
  cell(5, () => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -56); g.quadraticCurveTo(26, -8, 4, 54); g.lineTo(-4, 54); g.quadraticCurveTo(-26, -8, 0, -56); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -40); g.lineTo(0, 56); g.stroke(); }); // feather, leaf
  cell(6, () => { for (let i = 0; i < 9; i++) { const t = i / 8; glow(30 - t * 16, 0.4, Math.sin(i * 1.7) * 10 * t, 34 - t * 74); } }); // flame
  cell(7, () => { glow(58, 0.35); g.strokeStyle = '#fff'; g.lineWidth = 4; for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 4; g.globalAlpha = i % 2 ? 0.5 : 1; const l = i % 2 ? 26 : 56; g.beginPath(); g.moveTo(-Math.cos(a) * l, -Math.sin(a) * l); g.lineTo(Math.cos(a) * l, Math.sin(a) * l); g.stroke(); } }); // glint
  cell(8, () => { g.strokeStyle = '#fff'; g.lineCap = 'round'; for (let i = 0; i < 3; i++) { g.lineWidth = 9 - i * 3; g.globalAlpha = 0.3 + i * 0.35; g.beginPath(); g.arc(0, 26, 52, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); } }); // slash
  cell(9, () => { g.fillStyle = '#fff'; for (const [x, y, q] of [[0, 14, 20], [-25, -10, 9], [-9, -25, 9.5], [10, -25, 9.5], [26, -10, 9]]) { g.beginPath(); g.ellipse(x, y, q, q * 1.12, 0, 0, 7); g.fill(); } }); // paw
  const t = new CanvasTexture(c); t.colorSpace = LinearSRGBColorSpace; t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; t.needsUpdate = true; return t;
}
