"""Original ornament bitmaps (engraving, tooling, embroidery). 1 = cut/inked. Row 0 = v 0. All bands tile along u."""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
import mats

_C = {}


def tex(name, a): 
    import bpy
    k = 'orn_' + name
    if k in bpy.data.images: return bpy.data.images[k]
    return mats.np_image(k, a)


def knot(w=768, h=192, strands=3, turns=2, width=.13, gap=.05, raised=True):
    """Interlaced plait with over/under crossings."""
    x = np.arange(w) / w; y = (np.arange(h) + .5) / h; Z = np.full((h, w), -9.); S = np.zeros((h, w))
    for i in range(strands):
        a = 2 * np.pi * (turns * x + i / strands); c = .5 + .33 * np.sin(a); sl = .33 * np.cos(a) * 2 * np.pi * turns * h / w; d = np.abs(y[:, None] - c[None]) / np.sqrt(1 + sl ** 2)[None]; z = np.cos(a * 2 + 0 * i)[None] * np.ones((h, 1)) * (1 if i % 2 == 0 else 1); z = np.cos(1.5 * a)[None] * np.ones((h, 1))
        out = d < width / 2 + gap; ins = d < width / 2; up = out & (z > Z); S = np.where(up, ins * (1 - .55 * (d < width * .10)), S); Z = np.where(up, z, Z)
    S = ndi.gaussian_filter(S, 1.0, mode=('nearest', 'wrap')); return 1 - S if raised else S


def _draw(w, h, fn, ss=2, blur=1.):
    im = Image.new('L', (w * 3 * ss, h * ss), 0); d = ImageDraw.Draw(im); W = w * ss
    for o in (0, W, 2 * W): fn(d, o, W, h * ss)
    a = np.asarray(im.crop((W, 0, 2 * W, h * ss)).resize((w, h), Image.LANCZOS), float) / 255; return ndi.gaussian_filter(a, blur, mode=('nearest', 'wrap'))[::-1]


def scroll(w=768, h=192, n=2, lw=.055):
    """Running vine of alternating spirals with leaves."""
    def fn(d, o, W, H):
        L = max(int(lw * H), 2); step = W / (n * 2)
        xs = np.linspace(0, W, 200); d.line([(o + x, H / 2 + np.sin(x / W * 2 * np.pi * n) * H * .20) for x in xs], fill=255, width=L)
        for i in range(n * 2):
            s = 1 if i % 2 == 0 else -1; cx, cy = o + (i + .5) * step, H / 2 - s * H * .06; t = np.linspace(0, 1, 90); a = t * 2.35 * 2 * np.pi; r = H * .30 * (1 - t) ** .8 + H * .015
            d.line([(cx + s * np.cos(a0 + .5) * r0 * 1.12, cy + np.sin(a0 + .5) * r0) for a0, r0 in zip(a, r)], fill=255, width=max(int(L * .85), 2)); d.ellipse([cx - L, cy - L, cx + L, cy + L], fill=255)
            for q in (-1, 1): lx = cx + step * .5; ly = H / 2 + q * H * .27; d.ellipse([lx - H * .10, ly - H * .045, lx + H * .10, ly + H * .045], fill=255); d.line([(lx - H * .13, ly - q * H * .03), (lx + H * .02, ly)], fill=255, width=max(L // 2, 1))
    return _draw(w, h, fn)


GLYPH = ['024 25', '02 13 5', '04 41 13', '035 24', '01 14 45', '052 3', '23 04 15', '0415', '02 35 14', '431 05', '0253', '14 03 25']


def runes(w=1024, h=128, n=9, seed=1, lw=.075, lines=True):
    """Row of invented angular glyphs between hairlines."""
    rg = np.random.default_rng(seed); seq = [rg.integers(0, len(GLYPH)) for _ in range(n)]
    def fn(d, o, W, H):
        L = max(int(lw * H), 2); cw = W / n
        if lines: d.line([(o, H * .06), (o + W, H * .06)], fill=255, width=max(L // 2, 1)); d.line([(o, H * .94), (o + W, H * .94)], fill=255, width=max(L // 2, 1))
        for i, g in enumerate(seq):
            cx = o + (i + .5) * cw; P = [(cx + (k % 2 - .5) * cw * .46, H * (.22 + (k // 2) * .28)) for k in range(6)]
            for part in GLYPH[g].split(): d.line([P[int(c)] for c in part] if len(part) > 1 else [(P[int(part)][0] - L, P[int(part)][1]), (P[int(part)][0] + L, P[int(part)][1])], fill=255, width=L, joint='curve')
    return _draw(w, h, fn)


def chevron(w=512, h=128, n=8, lw=.10):
    def fn(d, o, W, H):
        L = max(int(lw * H), 2); s = W / n
        for i in range(n): x = o + i * s; d.line([(x, H * .12), (x + s / 2, H * .88), (x + s, H * .12)], fill=255, width=L); r = H * .07; d.ellipse([x + s / 2 - r, H * .30 - r, x + s / 2 + r, H * .30 + r], fill=255)
    return _draw(w, h, fn)


def damask(s=512, seed=0):
    """All-over angular leaf lattice for brocade and tooled leather."""
    def leaf(d, x, y, r, a, f=255): d.polygon([(x + np.cos(a) * r, y + np.sin(a) * r), (x + np.cos(a + 1.35) * r * .34, y + np.sin(a + 1.35) * r * .34), (x - np.cos(a) * r * .35, y - np.sin(a) * r * .35), (x + np.cos(a - 1.35) * r * .34, y + np.sin(a - 1.35) * r * .34)], fill=f)
    im = Image.new('L', (s * 3, s * 3), 0); d = ImageDraw.Draw(im)
    for i in range(3):
        for j in range(3):
            for cx, cy in ((.0, .0), (.5, .5)):
                x, y = (i + cx) * s, (j + cy) * s
                for k in range(8): leaf(d, x + np.cos(k * np.pi / 4) * s * .13, y + np.sin(k * np.pi / 4) * s * .13, s * (.12 if k % 2 == 0 else .075), k * np.pi / 4)
                d.ellipse([x - s * .035, y - s * .035, x + s * .035, y + s * .035], fill=255)
            for a, b in (((0, 0), (.5, .5)), ((.5, .5), (1, 0)), ((0, 1), (.5, .5)), ((.5, .5), (1, 1))): x0, y0, x1, y1 = (i + a[0]) * s, (j + a[1]) * s, (i + b[0]) * s, (j + b[1]) * s; mx, my = (x0 + x1) / 2, (y0 + y1) / 2; d.ellipse([mx - s * .02, my - s * .02, mx + s * .02, my + s * .02], fill=255)
    return ndi.gaussian_filter(np.asarray(im, float)[s:2 * s, s:2 * s] / 255, 1.2, mode='wrap')


def rosette(s=1024, petals=12, rings=(.30, .36, .92, .97), band=None):
    """Radial shield / disc pattern centred in the unit square: petals, ring grooves and a knot band."""
    y, x = np.mgrid[0:s, 0:s] / (s / 2) - 1 + 1 / s; r = np.hypot(x, y); a = np.arctan2(y, x); out = np.zeros((s, s))
    for q in rings: out = np.maximum(out, np.exp(-((r - q) / .006) ** 2))
    u = (a / (2 * np.pi) + .5) * petals; f = np.abs((u % 1) - .5) * 2; rr = (r - .38) / .24; pet = np.sin(np.clip(rr, 0, 1) * np.pi) ** .7 * .80; ed = np.abs(f - pet); out = np.maximum(out, np.exp(-(ed / .07) ** 2) * (rr > 0) * (rr < 1) * (pet > .02)); out = np.maximum(out, np.exp(-(f / .05) ** 2) * (rr > .15) * (rr < .8))
    b = knot(2048, 200, 3, 9, .14, .05) if band is None else band; hh, ww = b.shape; v = (r - .665) / .225; m = (v > 0) & (v < 1); ix = ((a / (2 * np.pi) + .5) * ww).astype(int) % ww; iy = np.clip(v * hh, 0, hh - 1).astype(int); out = np.maximum(out, np.where(m, b[iy, ix], 0)); return ndi.gaussian_filter(out, .8)
