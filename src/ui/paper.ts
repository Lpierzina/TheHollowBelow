/** Laid paper drawn once at run time: a tile for the document screens and the ground of the survey map. */
export type RGB = readonly [number, number, number];
/** Small repeatable generator, so every sheet comes out the same. */
export const seeded = (s: number): (() => number) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function lattice(n: number, rnd: () => number): (u: number, v: number) => number {
  const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = rnd();
  return (u, v) => { const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), p = (k: number, l: number): number => g[(((k % n) + n) % n) + n * (((l % n) + n) % n)]; return (p(i, j) * (1 - s) + p(i + 1, j) * s) * (1 - t) + (p(i, j + 1) * (1 - s) + p(i + 1, j + 1) * s) * t; };
}
export function paperTile(size = 512, base: RGB = [211, 191, 149], seed = 7): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d')!, im = g.createImageData(size, size), rnd = seeded(seed), A = lattice(4, rnd), B = lattice(11, rnd), C = lattice(64, rnd), D = lattice(170, rnd);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, blot = (A(u, v) - 0.5) * 15 + (B(u, v) - 0.5) * 11, grain = (C(u, v) - 0.5) * 7 + (D(u, v) - 0.5) * 9 + (rnd() - 0.5) * 5, laid = Math.sin((y / size) * Math.PI * 2 * 96) * 1.1 + ((x % 64) < 1 ? -2.4 : 0), d = blot + grain + laid, i = (y * size + x) * 4;
    im.data[i] = base[0] + d; im.data[i + 1] = base[1] + d * 1.02 - (blot < -5 ? 1.5 : 0); im.data[i + 2] = base[2] + d * 1.12 - (blot < -5 ? 3 : 0); im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); g.lineCap = 'round';
  for (let i = 0; i < 130; i++) { const x = rnd() * size, y = rnd() * size, a = rnd() * 7, l = 4 + rnd() * 13, b = (rnd() - 0.5) * 9; g.strokeStyle = rnd() < 0.6 ? `rgba(96,66,30,${0.05 + rnd() * 0.12})` : `rgba(250,238,205,${0.1 + rnd() * 0.16})`; g.lineWidth = 0.5 + rnd() * 0.5; for (const ox of [0, -size, size]) { g.beginPath(); g.moveTo(x + ox, y); g.quadraticCurveTo(x + ox + Math.cos(a) * l * 0.5 + b, y + Math.sin(a) * l * 0.5 - b, x + ox + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } }
  return c;
}
/** Offers the tile to the stylesheet as --papertex. */
export function dressPaper(root: HTMLElement): void { const c = paperTile(512); c.toBlob((b) => { if (b) root.style.setProperty('--papertex', `url("${URL.createObjectURL(b)}")`); }, 'image/webp', 0.9); }
