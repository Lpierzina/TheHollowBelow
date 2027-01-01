import { BufferAttribute, BufferGeometry, DataTexture, LinearFilter, LinearMipmapLinearFilter, Matrix4, RGBAFormat, SRGBColorSpace, UnsignedByteType, Vector3 } from 'three';
import { rng } from '../../world/noise.ts';
import type { PropPart } from './props.ts';

/** Leaves as cut-out cards, drawn here at start-up: a fir bough, a leafy twig, a fern frond and a tuft of meadow grass, two by two. */
const S = 1024, H = S / 2; export const CELL = { fir: 0, twig: 1, fern: 2, grass: 3 } as const; type Cell = (typeof CELL)[keyof typeof CELL];

export function foliageAtlas(aniso: number): DataTexture {
  const c = new OffscreenCanvas(S, S), g = c.getContext('2d', { willReadFrequently: true })!, r = rng(9021); g.lineCap = 'round';
  const mixc = (a: number[], b: number[], t: number): string => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * Math.min(1, Math.max(0, t)))).join(',')})`;
  const cell = (n: Cell, f: () => void): void => { g.save(); g.beginPath(); g.rect((n % 2) * H, (n >> 1) * H, H, H); g.clip(); g.translate((n % 2) * H + H / 2, (n >> 1) * H + H - 4); f(); g.restore(); };
  const line = (x: number, y: number, a: number, l: number, w: number, col: string): void => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); g.stroke(); };
  const leaf = (x: number, y: number, a: number, l: number, w: number, col: string, rib: string): void => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(w, -l * 0.25, w * 0.8, -l * 0.75, 0, -l); g.bezierCurveTo(-w * 0.8, -l * 0.75, -w, -l * 0.25, 0, 0); g.fill(); g.strokeStyle = rib; g.lineWidth = Math.max(1, w * 0.13); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -l * 0.9); g.stroke(); g.restore(); };
  cell(CELL.fir, () => {
    const D = [26, 44, 34], M = [66, 98, 58], L = [138, 160, 92], needles = (x: number, y: number, a: number, len: number, back: boolean): void => { const n = Math.round(len / 3.1); for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { const t = i / n, px = x + Math.sin(a) * len * t, py = y - Math.cos(a) * len * t; line(px, py, a + s * (0.72 - 0.42 * t) + (r() - 0.5) * 0.3, (17 - 6 * t) * (0.75 + r() * 0.5), back ? 3.2 : 2.3, back ? mixc(D, M, r() * 0.35) : mixc(M, L, r() * 0.75 + t * 0.35 - 0.2)); } };
    for (const back of [true, false]) { for (let k = 0; k < 26; k++) { const t = k / 25, y = -26 - t * 440, side = k % 2 ? 1 : -1, len = (1 - t) ** 0.72 * 205 * (t < 0.12 ? 0.55 + t * 3.7 : 1) * (0.86 + r() * 0.24) + 12, a = side * (1.12 - 0.42 * t); line(0, y, a, len, 3.4 - 2 * t, 'rgb(58,42,30)'); needles(0, y, a, len, back); for (const q of [0.38, 0.62]) if (len > 70) needles(Math.sin(a) * len * q, y - Math.cos(a) * len * q, a - side * 0.62, len * 0.34 * (1.2 - q), back); } line(0, 0, 0, 470, 5, 'rgb(62,45,32)'); needles(0, -300, 0, 190, back); }
  });
  cell(CELL.twig, () => {
    const D = [30, 46, 26], M = [74, 98, 44], L = [150, 166, 84]; for (const back of [true, false]) for (let k = 0; k < 17; k++) { const t = k / 16, y = -30 - t * 330, s = k % 2 ? 1 : -1, len = 40 + Math.sin(Math.PI * (0.18 + 0.72 * t)) * 170 * (0.8 + r() * 0.4), a = s * (1.05 - 0.55 * t) + (r() - 0.5) * 0.24; line(0, y, a, len, 3, 'rgb(70,52,36)');
      const n = Math.round(len / 13); for (let i = 1; i <= n; i++) { const q = i / n, px = Math.sin(a) * len * q, py = y - Math.cos(a) * len * q, tone = back ? r() * 0.4 : r() * 0.7 + q * 0.3; leaf(px, py, a + (i % 2 ? 1 : -1) * (0.95 - 0.5 * q) + (r() - 0.5) * 0.5, 34 + r() * 16, 10 + r() * 4, back ? mixc(D, M, tone) : mixc(M, L, tone), back ? mixc(D, M, tone + 0.2) : mixc(M, L, tone + 0.35)); } } line(0, 0, 0, 400, 5, 'rgb(74,55,38)');
  });
  cell(CELL.fern, () => {
    const D = [38, 58, 30], L = [132, 156, 74]; line(0, 0, 0, 492, 4.5, 'rgb(92,84,48)'); for (let k = 0; k < 21; k++) { const t = k / 20, y = -56 - t * 425, len = Math.sin(Math.PI * Math.min(1, 0.24 + 0.76 * t ** 0.85)) * 175 + 8; for (const s of [-1, 1]) { const a = s * (1.34 - 0.5 * t), n = Math.max(3, Math.round(len / 9)); for (let i = 0; i < n; i++) { const q = i / n; for (const u of [-1, 1]) leaf(Math.sin(a) * len * q, y - Math.cos(a) * len * q, a + u * (1.0 - 0.5 * q), 15 * (1 - q * 0.62) + 4, 4.4, mixc(D, L, 0.15 + 0.35 * r() + 0.4 * q), mixc(D, L, 0.8)); } line(0, y, a, len, 1.6, 'rgb(120,130,66)'); } }
  });
  cell(CELL.grass, () => {
    for (let k = 0; k < 150; k++) { const q = k / 150, x = (r() - 0.5) * 380, h = (190 + r() * 290) * (1 - Math.abs(x) / 620), l = (r() - 0.5) * 190 + x * 0.25, w = 3.6 + r() * 3.4, G = g.createLinearGradient(0, 0, 0, -h), dry = r() < 0.2; G.addColorStop(0, mixc([24, 32, 18], [44, 56, 28], q)); G.addColorStop(0.55, dry ? mixc([96, 92, 48], [140, 130, 70], q) : mixc([54, 78, 34], [92, 116, 50], q)); G.addColorStop(1, dry ? 'rgb(196,178,108)' : mixc([112, 134, 62], [168, 176, 92], q)); g.fillStyle = G; g.beginPath(); g.moveTo(x - w, 4); g.quadraticCurveTo(x - w * 0.6 + l * 0.2, -h * 0.55, x + l, -h); g.quadraticCurveTo(x + w * 0.9 + l * 0.2, -h * 0.5, x + w, 4); g.fill();
      if (r() < 0.07) for (let i = 0; i < 7; i++) leaf(x + l - l * 0.03 * i, -h + i * 8, (i % 2 ? 1 : -1) * 0.5, 15, 4, 'rgb(186,164,104)', 'rgb(210,190,130)'); }
  });
  // colour carried under the cut-out, so distant leaves do not pick up a dark outline
  const d = g.getImageData(0, 0, S, S).data; for (let n = 0; n < 4; n++) { const x0 = (n % 2) * H, y0 = (n >> 1) * H, m = [0, 0, 0]; let w = 0; for (let y = y0; y < y0 + H; y += 3) for (let x = x0; x < x0 + H; x += 3) { const o = (y * S + x) * 4; if (d[o + 3] > 200) { m[0] += d[o]; m[1] += d[o + 1]; m[2] += d[o + 2]; w++; } } for (let y = y0; y < y0 + H; y++) for (let x = x0; x < x0 + H; x++) { const o = (y * S + x) * 4, a = d[o + 3] / 255; if (a < 0.6) for (let k = 0; k < 3; k++) d[o + k] = d[o + k] * (a / 0.6) + (m[k] / w) * (1 - a / 0.6); } }
  const t = new DataTexture(new Uint8Array(d.buffer.slice(0)), S, S, RGBAFormat, UnsignedByteType); t.colorSpace = SRGBColorSpace; t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; return t;
}

const V = (x = 0, y = 0, z = 0): Vector3 => new Vector3(x, y, z), UP = V(0, 1, 0);
/** Collects bent cards into one mesh. */
class Cards {
  private readonly P: number[] = []; private readonly N: number[] = []; private readonly T: number[] = []; private readonly C: number[] = []; private readonly I: number[] = [];
  /** A strip from `o` along `d`, drooping by `droop` of its length, turned by `roll` about its own axis, lit as if part of a round crown (`out`). */
  strip(o: Vector3, d: Vector3, len: number, w: number, droop: number, roll: number, seg: number, cell: Cell, out: Vector3, c0: number[], c1: number[]): void {
    const side = V().crossVectors(d, Math.abs(d.y) > 0.95 ? V(1, 0, 0) : UP).normalize().applyAxisAngle(d, roll), base = this.P.length / 3, cx = cell % 2, cy = cell >> 1, m = 0.008;
    for (let k = 0; k <= seg; k++) { const t = k / seg, p = o.clone().addScaledVector(d, len * t); p.y -= droop * len * t * t; for (const s of [-1, 1]) { const q = p.clone().addScaledVector(side, (s * w) / 2), n = out.clone().multiplyScalar(0.8).add(V(0, 0.55, 0)).addScaledVector(side, s * 0.25).normalize(); this.P.push(q.x, q.y, q.z); this.N.push(n.x, n.y, n.z); this.T.push((cx + m + (1 - 2 * m) * (s * 0.5 + 0.5)) / 2, (cy + 1 - m - (1 - 2 * m) * t) / 2); this.C.push(...c0.map((v, i) => Math.min(1, v + (c1[i] - v) * t))); } if (k) { const i = base + k * 2; this.I.push(i - 2, i - 1, i, i - 1, i + 1, i); } }
  }
  build(): BufferGeometry { return geo(this.P, this.N, this.T, this.C, this.I); }
}
function geo(P: number[], N: number[], T: number[], C: number[], I: number[]): BufferGeometry { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(N), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(T), 2)); g.setAttribute('color', new BufferAttribute(new Float32Array(C), 3)); g.setIndex(I); return g; }
/** Rings of a tapering, slightly crooked stem. */
function stem(h: number, r0: number, r1: number, n: number, rings: number, col: number, seed: number, uvm: number, flare = 0): BufferGeometry {
  const r = rng(seed), P: number[] = [], N: number[] = [], T: number[] = [], C: number[] = [], I: number[] = []; let ox = 0, oz = 0;
  for (let k = 0; k <= rings; k++) { const t = k / rings, q = r0 + (r1 - r0) * t + flare * Math.exp(-t * rings * 1.4); if (k > 1) { ox += (r() - 0.5) * r0 * 0.35; oz += (r() - 0.5) * r0 * 0.35; } for (let i = 0; i <= n; i++) { const a = (i / n) * 6.2832, c = Math.cos(a), s = Math.sin(a); P.push(ox * (1 - t) + c * q, h * t - 0.15, oz * (1 - t) + s * q); N.push(c, 0.1, s); T.push(((i / n) * 6.28 * r0) / uvm, (h * t) / uvm); C.push(col, col, col); if (k && i) { const b = k * (n + 1) + i; I.push(b - n - 2, b - 1, b - n - 1, b - 1, b, b - n - 1); } } } return geo(P, N, T, C, I);
}
const part = (mat: string, g: BufferGeometry): PropPart => ({ mat, geo: g, m: new Matrix4() });

function fir(H0: number, R: number, whorls: number, per: number, bare: number, tint: number[], seed: number): PropPart[] {
  const r = rng(seed), c = new Cards(); for (let i = 0; i < whorls; i++) { const t = i / (whorls - 1), y0 = H0 * (bare + (0.95 - bare) * t ** 0.94), n = Math.max(4, Math.round(per * (1 - 0.42 * t))), gap = r() < 0.12 ? 0.7 : 1;
    for (let j = 0; j < n; j++) { const a = ((j + r() * 0.55) / n) * 6.2832 + i * 2.4, len = (R * (0.05 + 0.95 * (1 - t) ** 0.82) + 0.12) * (0.8 + r() * 0.4) * gap, d = V(Math.cos(a), -0.2 + 0.85 * t + (r() - 0.5) * 0.16, Math.sin(a)).normalize(), o = V(0, y0 + (r() - 0.5) * H0 * 0.022, 0), out = V(d.x, 0.1, d.z), sh = 0.82 + r() * 0.36, k0 = tint.map((v) => v * 0.3 * sh), k1 = tint.map((v) => v * sh);
      c.strip(o, d, len, len * 0.66 + 0.1, 0.30 * (1 - t) + 0.04, (r() - 0.5) * 0.5, len > 1 ? 3 : 2, CELL.fir, out, k0, k1); c.strip(o, d, len * 0.92, len * 0.42 + 0.06, 0.34 * (1 - t) + 0.05, (r() < 0.5 ? 1 : -1) * (1.0 + r() * 0.35), 2, CELL.fir, out, k0.map((v) => v * 0.8), k1.map((v) => v * 0.8)); } }
  for (let j = 0; j < 3; j++) c.strip(V(0, H0 * 0.87, 0), V(0, 1, 0), H0 * 0.13, H0 * 0.055, 0, j * 1.047, 1, CELL.fir, V(Math.cos(j), 0.4, Math.sin(j)), tint.map((v) => v * 0.7), tint);
  // a dark heart, so the crown is never see-through
  const heart = stem(H0 * (0.84 - bare), R * 0.36, 0.02, 7, 5, 0.1, seed + 1, 1), hp = heart.attributes.position as BufferAttribute; for (let i = 0; i < hp.count; i++) if (hp.getY(i) < 0) hp.setXYZ(i, hp.getX(i) * 0.2, 0, hp.getZ(i) * 0.2); heart.translate(0, H0 * (bare + 0.05), 0); return [part('bark', stem(H0 * 0.93, 0.02 * H0 * 0.95, 0.02, 9, 7, 0.8, seed + 2, 1, 0.012 * H0)), part('leaf', heart), part('foliage', c.build())];
}
function shrub(seed: number): PropPart[] {
  const r = rng(seed), c = new Cards(); for (let i = 0; i < 62; i++) { const a = i * 2.39996 + r() * 0.5, e = Math.asin(Math.min(0.98, 0.02 + 0.96 * ((i + 0.5) / 62))), d = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), len = 0.62 + r() * 0.36, sh = 0.75 + r() * 0.45; c.strip(V((r() - 0.5) * 0.3, 0.16 + r() * 0.2, (r() - 0.5) * 0.3), d, len * (1 - 0.12 * d.y), len * 0.72, 0.1, (r() - 0.5) * 2.4, 2, CELL.twig, d, [0.3, 0.34, 0.24], [0.9 * sh, sh, 0.72 * sh]); }
  const heart = stem(0.62, 0.34, 0.1, 8, 3, 0.1, seed + 1, 1); return [part('leaf', heart), part('foliage', c.build())];
}
function frond(seed: number, n: number, len: number): PropPart[] {
  const r = rng(seed), c = new Cards(); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832 + (r() - 0.5) * 0.5, up = i % 3 ? 1.1 + r() * 0.5 : 2.2 + r(), d = V(Math.cos(a), up, Math.sin(a)).normalize(), l = len * (0.8 + r() * 0.4), sh = 0.8 + r() * 0.35; c.strip(V(d.x * 0.04, 0, d.z * 0.04), d, l, l * 0.46, 0.5, (r() - 0.5) * 0.4, 4, CELL.fern, V(d.x * 0.5, 0.8, d.z * 0.5), [0.3 * sh, 0.34 * sh, 0.24 * sh], [0.9 * sh, sh, 0.8 * sh]); } return [part('foliage', c.build())];
}
/** What hangs on damp walls: leafy runners one over another and a few fronds arching out. The wall is the plane z = 0, out is +z; 1.7 m wide. */
function creeper(seed: number): PropPart[] {
  const r = rng(seed), c = new Cards(), out = V(0, 0.15, 1); for (let i = 0; i < 46; i++) { const u = (i + r()) / 46, x = -0.82 + 1.64 * ((i * 0.618) % 1), y = 0.46 - 0.62 * u - 0.18 * Math.abs(x), d = V((r() - 0.5) * 0.9, -1, 0.12 + r() * 0.34).normalize(), len = (0.26 + r() * 0.3) * (1 - 0.35 * Math.abs(x)), sh = 0.55 + 0.5 * r(); c.strip(V(x, y, 0.015 + 0.05 * (1 - u)), d, len, len * 0.74, 0.02, (r() - 0.5) * 0.9, 2, CELL.twig, out, [0.20 * sh, 0.27 * sh, 0.21 * sh], [0.62 * sh, 0.86 * sh, 0.60 * sh]); }
  for (let i = 0; i < 9; i++) { const d = V((r() - 0.5) * 1.5, 0.35 + r() * 0.5, 0.75 + r() * 0.4).normalize(), len = 0.34 + r() * 0.26, sh = 0.7 + 0.4 * r(); c.strip(V(-0.7 + 1.4 * r(), 0.34 - 0.5 * r(), 0.02), d, len, len * 0.5, 0.75, (r() - 0.5) * 0.4, 4, CELL.fern, V(d.x * 0.4, 0.7, 0.7), [0.28 * sh, 0.34 * sh, 0.25 * sh], [0.66 * sh, 0.86 * sh, 0.64 * sh]); }
  return [part('foliage', c.build())];
}
/** The old pieces with bare roots keep their moss and mushrooms; the leaves come from here. */
export const CREEPERS: Record<string, PropPart[]> = { wall_growth: creeper(83), wall_growth_b: creeper(97) };
/** Three crossed cards of meadow grass, for instancing. */
export function tuft(n = 3): BufferGeometry { const c = new Cards(); for (let j = 0; j < n; j++) c.strip(V(0, -0.02, 0), V(0, 1, 0), 0.46, 0.7, 0, (j * Math.PI) / n + 0.2, 1, CELL.grass, V(0, 1.4, 0), [0.42, 0.42, 0.42], [1, 1, 1]); return c.build(); }

/** Everything green that the village kit holds only as solid shapes. Same names, sizes and places; the simulation never sees these. */
export const greenery = (): Record<string, PropPart[]> => ({ pine_a: fir(11.5, 2.5, 27, 9, 0.12, [0.72, 0.86, 0.84], 31), pine_b: fir(9.2, 2.2, 23, 9, 0.07, [0.84, 0.92, 0.76], 47), pine_small: fir(3.6, 1.15, 15, 8, 0.04, [0.9, 1, 0.8], 53), bush: shrub(61), fern: frond(71, 13, 0.72), fern_cave: frond(73, 11, 0.62), grass_tuft: [part('foliage', tuft(5))] });
