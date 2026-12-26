"""Original glyph panel sheet for KIT B: 4x4 cells, white on black (emissive mask) plus a carved normal map.
The script and the emblems are invented for HOLLOWBOUND: an old people who also bonded with animals.
Cell index = row * 4 + col, row 0 at the top. Coordinates below are per cell, -1..1, y up."""
from texlib import *
from PIL import ImageDraw
from scipy.ndimage import distance_transform_edt

C = 1024                                   # supersampled cell
sheet = Image.new('L', (4 * C, 4 * C), 0); D = ImageDraw.Draw(sheet)
frame = Image.new('L', (4 * C, 4 * C), 0); FD = ImageDraw.Draw(frame)
R = np.random.default_rng(7)


class Cell:
    def __init__(s, k): s.ox, s.oy = (k % 4) * C, (k // 4) * C
    def p(s, x, y): return (s.ox + (x * .5 + .5) * C, s.oy + (.5 - y * .5) * C)
    def line(s, pts, w=.055, close=False, d=D):
        """Chisel stroke: square-ended segments with mitred corners."""
        P = [s.p(*q) for q in pts] + ([s.p(*pts[0])] if close else []); r = w * C / 4
        for a, b in zip(P, P[1:]): d.line([a, b], fill=255, width=int(r * 2))
        for q in (P if close else P[1:-1]): d.regular_polygon((q[0], q[1], r * 1.02), 8, fill=255)
    def fill(s, pts, d=D): d.polygon([s.p(*q) for q in pts], fill=255)
    def dot(s, x, y, r=.06, n=4, rot=0): s.fill([(x + r * np.cos(a + rot), y + r * np.sin(a + rot)) for a in np.arange(n) * 2 * np.pi / n])
    def arc(s, x, y, r, a0=0, a1=360, w=.055, n=None):
        n = n or max(6, int(abs(a1 - a0) / 6)); a = np.radians(np.linspace(a0, a1, n + 1))
        s.line([(x + r * np.cos(t), y + r * np.sin(t)) for t in a], w)
    def mir(s, pts, w=.055, close=False): s.line(pts, w, close); s.line([(-x, y) for x, y in pts], w, close)


# invented signs on a 0..4 lattice: ('l', points) strokes, ('d', x, y) dots
SIGNS = [
    [('l', (0, 0), (4, 0), (4, 4), (0, 4), (0, 1.7), (2.3, 1.7), (2.3, 2.6))],                              # den
    [('l', (0, 0), (2, 2), (4, 0)), ('d', .3, 2.6), ('d', 2, 3.7), ('d', 3.7, 2.6)],                         # paw
    [('l', (0, 4), (2, 2.4), (4, 4)), ('l', (0, 2.2), (2, .6), (4, 2.2)), ('d', 2, 3.8)],                    # water
    [('l', (0, 2), (2, 4), (4, 2), (2, 0), (0, 2)), ('d', 2, 2)],                                           # eye
    [('l', (0, 0), (0, 4), (4, 4), (4, 0)), ('l', (1.4, 0), (1.4, 2.3), (2.6, 2.3), (2.6, 0))],              # gate
    [('l', (0, 4), (4, 4), (4, .6), (2, .6), (2, 2.4)), ('d', .4, .6)],                                      # hook
    [('l', (2, 4), (2, 3)), ('l', (2, 0), (2, 1)), ('l', (0, 2), (1, 2)), ('l', (3, 2), (4, 2)), ('l', (1.2, 2), (2, 2.8), (2.8, 2), (2, 1.2), (1.2, 2))],  # star
    [('l', (0, 4), (0, 2), (2, 0), (4, 2), (4, 4)), ('l', (1.2, 4), (2, 3), (2.8, 4))],                      # horns
    [('l', (0, 0), (0, 1.3), (1.4, 1.3), (1.4, 2.7), (2.8, 2.7), (2.8, 4), (4, 4)), ('d', 3.4, .8)],         # step
    [('l', (0, 4), (4, 4)), ('l', (.8, 4), (2, .8), (3.2, 4)), ('l', (0, 0), (1, 0)), ('l', (3, 0), (4, 0))],  # fang
    [('l', (0, 3.4), (1.2, 4), (2.8, 4), (4, 3.4)), ('l', (0, 0), (0, 1.8), (2, 2.8), (4, 1.8), (4, 0)), ('d', 2, .8)],  # hollow
    [('l', (4, 4), (0, 4), (0, 0), (4, 0)), ('l', (1.8, 1.2), (3.4, 2), (1.8, 2.8))],                         # bond
    [('l', (0, 0), (4, 4)), ('l', (0, 4), (1.4, 2.6)), ('l', (4, 0), (2.6, 1.4)), ('d', .5, 2), ('d', 3.5, 2)],  # crossing
    [('l', (0, 1.2), (0, 4), (2.6, 4)), ('l', (4, 2.8), (4, 0), (1.4, 0)), ('d', 2, 2)],                     # pair
]


def sign(c, k, x, y, sx, sy=None, w=.05, flip=False):
    sy = sy or sx
    f = lambda a, b: (x + ((-1 if flip else 1) * (a / 4 - .5)) * sx, y + (b / 4 - .5) * sy)
    for g in SIGNS[k % len(SIGNS)]:
        if g[0] == 'd': c.dot(*f(g[1], g[2]), .085 * sx + .015)
        else: c.line([f(*q) for q in g[1:]], w)


def frame_cell(c, notch=.16, a=.90, w=.035):
    b = a - notch
    c.line([(-b, a), (b, a), (b, b), (a, b), (a, -b), (b, -b), (b, -a), (-b, -a), (-b, -b), (-a, -b), (-a, b), (-b, b)], w, True, FD)


def c0(c):                                                       # verse of nine signs
    for r in range(3):
        for q in range(3): sign(c, [0, 1, 7, 4, 3, 8, 11, 2, 10][r * 3 + q], -.52 + .52 * q, .52 - .52 * r, .34, w=.05, flip=(r + q) % 4 == 3)
def c1(c):                                                       # three rings: the bond
    c.arc(0, 0, .70); c.arc(0, 0, .48, 20, 160); c.arc(0, 0, .48, 200, 340); c.arc(0, 0, .26); c.dot(0, 0, .10)
    for k in range(12):
        a = k * np.pi / 6; c.line([(np.cos(a) * .55, np.sin(a) * .55), (np.cos(a) * .635, np.sin(a) * .635)], .045)
def c2(c):                                                       # watching eye
    c.line([(-.74, 0), (-.34, .36), (.34, .36), (.74, 0), (.34, -.36), (-.34, -.36)], .06, True)
    c.arc(0, 0, .25); c.line([(0, .16), (.07, 0), (0, -.16), (-.07, 0)], .05, True)
    c.mir([(.2, .54), (.2, .70)]); c.line([(0, .52), (0, .78)]); c.mir([(.42, .50), (.52, .64)]); c.line([(0, -.50), (0, -.76)]); c.mir([(.16, -.52), (.28, -.70), (.44, -.70)])
def c3(c):                                                       # open hand with spiral palm
    c.line([(-.30, -.74), (-.34, -.18), (-.40, .30), (-.30, .34), (-.20, .06), (-.18, .60), (-.07, .64), (-.03, .12), (.02, .72), (.13, .72), (.13, .12), (.22, .56), (.33, .52), (.28, .0), (.32, -.12), (.56, .10), (.64, .0), (.40, -.40), (.28, -.74)], .055)
    c.line([(.12, -.12), (.12, -.44), (-.18, -.44), (-.18, -.10), (.0, -.10), (.0, -.30), (-.07, -.30)], .045)
    c.arc(0, .0, .84, 118, 168, .045); c.arc(0, 0, .84, 12, 62, .045)
def c4(c):                                                       # wolf
    c.line([(0, -.74), (-.20, -.52), (-.26, -.20), (-.58, .04), (-.52, .30), (-.50, .78), (-.18, .42), (0, .36), (.18, .42), (.50, .78), (.52, .30), (.58, .04), (.26, -.20), (.20, -.52)], .06, True)
    c.mir([(.40, .10), (.16, .0), (.22, .14)], .05, True); c.fill([(-.10, -.46), (.10, -.46), (0, -.60)]); c.line([(0, .22), (0, -.32)], .045); c.mir([(.40, .56), (.36, .40)], .045)
    c.mir([(.70, -.10), (.52, -.34), (.56, -.52)], .045)
def c5(c):                                                       # great cat
    c.line([(-.16, -.60), (-.46, -.38), (-.62, .02), (-.56, .36), (-.62, .66), (-.32, .54), (0, .60), (.32, .54), (.62, .66), (.56, .36), (.62, .02), (.46, -.38), (.16, -.60)], .06, True)
    c.mir([(.12, .06), (.28, .20), (.46, .14), (.30, .02)], .045, True); c.fill([(-.11, -.16), (.11, -.16), (0, -.28)]); c.line([(0, -.28), (0, -.42)], .045)
    c.mir([(.0, -.42), (.14, -.46)], .045)
    for y in (-.18, -.30): c.mir([(.34, y), (.78, y - .10 + (y + .3))], .035)
    c.arc(0, .33, .10, 200, 340, .045); c.mir([(.18, .40), (.26, .30)], .04)
def c6(c):                                                       # badger
    c.line([(0, -.76), (-.16, -.66), (-.34, -.22), (-.62, .12), (-.60, .40), (-.40, .44), (-.36, .60), (.36, .60), (.40, .44), (.60, .40), (.62, .12), (.34, -.22), (.16, -.66)], .06, True)
    c.mir([(.09, .58), (.09, .06), (.06, -.42)], .05); c.mir([(.24, .58), (.36, .16), (.20, -.30)], .05); c.dot(.225, .10, .055); c.dot(-.225, .10, .055); c.fill([(-.08, -.52), (.08, -.52), (0, -.64)])
    c.mir([(.70, -.30), (.52, -.52), (.62, -.72)], .045); c.mir([(.52, -.24), (.38, -.44), (.44, -.62)], .04)
def c7(c):                                                       # raven, wings raised
    c.line([(0, -.40), (-.16, -.12), (-.14, .20), (0, .38), (.14, .20), (.16, -.12)], .055, True); c.line([(.0, .38), (.0, .56), (.14, .66), (.34, .56), (.16, .50), (.14, .20)], .05); c.dot(.11, .55, .035)
    for k, (a, b) in enumerate([((-.76, .72), (-.70, .10)), ((-.80, .30), (-.56, -.20)), ((-.70, -.12), (-.36, -.42))]): c.mir([(.16, .16 - .10 * k), (-a[0] * .62, a[1] * .62 + .02), (-a[0], a[1]), (-b[0], b[1])], .05)
    c.mir([(.06, -.40), (.18, -.74)], .05); c.line([(0, -.44), (0, -.78)], .05)
def c8(c):                                                       # hand above paw: the covenant
    c.line([(-.30, .10), (-.34, .44), (-.24, .46), (-.20, .28), (-.16, .72), (-.06, .72), (-.03, .32), (.03, .76), (.13, .74), (.12, .30), (.22, .60), (.31, .54), (.26, .10)], .05); c.line([(-.44, .02), (.44, .02)], .05)
    c.line([(0, -.34), (.26, -.52), (.22, -.74), (0, -.68), (-.22, -.74), (-.26, -.52)], .055, True); c.dot(-.40, -.36, .085); c.dot(.40, -.36, .085); c.dot(-.15, -.18, .085); c.dot(.15, -.18, .085)
    c.mir([(.58, .40), (.74, .20), (.74, -.40), (.58, -.60)], .045)
def c9(c):                                                       # square labyrinth
    c.line([(-.72, -.72), (-.72, .72), (.72, .72), (.72, -.72), (-.44, -.72), (-.44, .44), (.44, .44), (.44, -.44), (-.16, -.44), (-.16, .16), (.16, .16), (.16, -.12)], .06)
def c10(c):                                                      # second verse, uneven columns
    for q, (k, sy) in enumerate([(5, .56), (13, .42), (6, .42)]): sign(c, k, -.44, [.42, -.16, -.62][q] if q else .42, .42, sy, .05)
    for q, k in enumerate([12, 9, 0, 3]): sign(c, k, .10, .60 - .40 * q, .27, w=.045, flip=q % 2)
    for q, k in enumerate([1, 11, 7]): sign(c, k, .56, .54 - .54 * q, .34, .38, .05)
    c.line([(-.14, .76), (-.14, -.76)], .035); c.line([(.32, .76), (.32, -.76)], .035)
def c11(c):                                                      # mountain and the stair beneath
    c.line([(-.78, .02), (-.36, .52), (-.18, .36), (.10, .76), (.46, .28), (.56, .36), (.78, .02)], .06); c.line([(-.78, -.08), (-.52, -.08), (-.52, -.26), (-.26, -.26), (-.26, -.46), (.0, -.46), (.0, -.66), (.78, -.66)], .06)
    c.line([(.42, -.08), (.62, -.30), (.42, -.52), (.22, -.30)], .05, True); c.dot(.42, -.30, .07); c.line([(-.02, .04), (.78, .04)], .035)
def c12(c):                                                      # crystal bloom
    for a, l in [(90, .74), (52, .62), (128, .62), (18, .46), (162, .46)]:
        t = np.radians(a); d = np.array([np.cos(t), np.sin(t)]); n = np.array([-d[1], d[0]]); o = np.array([0, -.30])
        c.line([tuple(o + d * .16), tuple(o + d * l * .80 + n * .10), tuple(o + d * (l + .22)), tuple(o + d * l * .80 - n * .10)], .05, True)
    c.line([(-.66, -.44), (-.30, -.44), (0, -.62), (.30, -.44), (.66, -.44)], .055); c.line([(-.44, -.62), (0, -.80), (.44, -.62)], .045)
def c13(c):                                                      # pillar verse flanked by dots
    for q, k in enumerate([10, 2, 13]): sign(c, k, 0, .54 - .54 * q, .52, .38, .055)
    c.mir([(.42, .74), (.42, -.74)], .04)
    for q in range(5): c.dot(-.60, .60 - .30 * q, .06); c.dot(.60, .60 - .30 * q, .06)
def c14(c):                                                      # wheel over water
    c.arc(0, .16, .54, w=.055); c.arc(0, .16, .16, w=.05)
    for k in range(8):
        a = k * np.pi / 4 + .2; c.line([(.20 * np.cos(a), .16 + .20 * np.sin(a)), (.50 * np.cos(a), .16 + .50 * np.sin(a))], .045); a += np.pi / 8; c.dot(.35 * np.cos(a), .16 + .35 * np.sin(a), .035)
    for y in (-.52, -.70): c.line([(-.74 + .185 * k, y + (.09 if k % 2 else 0)) for k in range(9)], .05)
def c15(c):                                                      # the seal: closed iris in broken rings
    for k in range(4): c.arc(0, 0, .74, k * 90 + 8, k * 90 + 82, .06); c.arc(0, 0, .55, k * 90 + 50, k * 90 + 130, .05)
    for k in range(8):
        a = k * np.pi / 4; b = a + np.pi / 4 * 1.0
        c.line([(.40 * np.cos(a), .40 * np.sin(a)), (.12 * np.cos(b), .12 * np.sin(b))], .045); c.line([(.40 * np.cos(a), .40 * np.sin(a)), (.40 * np.cos(b), .40 * np.sin(b))], .045)
    for k in range(4): a = k * np.pi / 2; c.dot(.86 * np.cos(a), .86 * np.sin(a), .045)


for k in range(16):
    c = Cell(k); globals()[f'c{k}'](c); frame_cell(c)

if __name__ == '__main__':
    # hand-cut wobble, then a V-groove profile from the distance transform
    m4 = np.asarray(sheet, np.float32) / 255; f4 = np.asarray(frame, np.float32) / 255
    def chisel(img, seed):
        S = 4 * C; q = 2; im = np.asarray(Image.fromarray((img * 255).astype(np.uint8)).resize((S // q, S // q), Image.BOX), np.float32) / 255
        d = distance_transform_edt(im > .5).astype(np.float32) * q / S          # in sheet units
        return np.asarray(Image.fromarray(d).resize((N, N), Image.BOX))
    dm, df = chisel(m4, 1), chisel(f4, 2)
    j = .0011
    wu, wv = U + j * fbm(40, 2, 1), V + j * fbm(40, 2, 2)
    mask = np.asarray(sheet.resize((N, N), Image.BOX), np.float32) / 255
    mask, dm, df = sample(mask, wu, wv), sample(dm, wu, wv), sample(df, wu, wv)
    wear = .72 + .28 * sstep(-.35, .15, fbm(20, 3, 5)); mask = np.clip(mask * wear, 0, 1)
    save_img(f'{OUT}/glyphs_mask.webp', mask, 90)
    F, _ = facets(16, 16, 9, .3, .6, .5); fine = fbm(48, 3, 10, .6); pits = np.maximum(0, perlin(70, 70, 11) - .34)
    cell = np.minimum(np.minimum((U * 4) % 1, 1 - (U * 4) % 1), np.minimum((V * 4) % 1, 1 - (V * 4) % 1)) / 4
    h = -np.minimum(dm, .0042) * 2.6 - np.minimum(df, .003) * 1.6 + F * .02 + fine * .0003 - pits * .0014 + .004 * sstep(0, .009, cell)
    h = blur(h, .8) * 3.2
    save_img(f'{OUT}/glyphs_nrm.webp', normal_img(h, 3.2) * .5 + .5, 90)
    print('glyphs', os.path.getsize(f'{OUT}/glyphs_mask.webp') // 1024, os.path.getsize(f'{OUT}/glyphs_nrm.webp') // 1024, 'KB')
