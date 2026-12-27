"""Kit A: the lost expedition camp."""
from common import *


def peg(b, x, z, dx, dz):
    b.beam((x, -.06, z), (x + dx, .17, z + dz), .035, .035, seg=1, bev=.008, tint=WARM, bend=0)


def guy(b, p, x, z):
    p = V3(p)
    q = V3(x, .13, z)
    m = (p + q) / 2 - V3(0, .05, 0)
    b.tube([p, m, q], .008, 3, 'rope', cap=False)
    d = unit(q - p)
    peg(b, x, z, d[0] * .10, d[2] * .10)


def ridge_tent(b, W, L, H, tint, open_front=True, holes=(), sag=.10, collapse=0, both=True):
    """Canvas over a ridge pole; opens to +Z."""
    r = b.r
    ph = r.random(8) * 6
    def side(s):
        def fn(u, v):                                    # u along ridge, v ridge..eave
            z = -L / 2 + L * u
            x = s * W / 2 * v ** .92 + s * .06 * v
            y = H * (1 - v) + .075                       # drapes over the pole
            pull = np.sin(np.pi * v)                     # cloth belly between ridge and hem
            y -= sag * pull * (.7 + .3 * np.cos(2 * np.pi * u * 2 + ph[0]))
            x -= s * .06 * pull * (1 + .5 * np.sin(5 * u + ph[1]))
            y -= .012 * np.sin(np.pi * u) * (1 - v)
            y += (.045 * np.sin(9 * u + ph[2]) + .03 * np.sin(17 * u + ph[3])) * v * (1 - v) * 2
            if v > .99:                                  # scalloped hem pulled down at the pegs
                y = .02 + .07 * abs(np.sin(np.pi * u * 3))
                x += s * .05 * abs(np.cos(np.pi * u * 3))
            if collapse:
                k = collapse * max(0, u - .35) ** 1.2 * 1.6
                y = max(.03 + .05 * abs(np.sin(9 * u + 7 * v)), y - k * H * (1 - v * .8))
                x += s * -.10 * k * v + .12 * k
            return x, y, z
        return fn
    for s in (-1, 1):
        fn = side(s)
        b.cloth(fn, 9, 6, L, np.hypot(W / 2, H), tint=tint, flip=s < 0, thick=.014, tintfn=lambda u, v: (1 - .42 * v ** 3) * np.array([1, 1 - .05 * v, 1 - .12 * v]))
    return side


@prop()
def tent_a(b, r):
    W, L, H = 2.5, 2.9, 1.95
    side = ridge_tent(b, W, L, H, (.80, .74, .62))
    for z in (-L / 2 + .04, L / 2 - .04):
        b.beam((-.62, 0, z), (.10, H + .22, z), .065, .065, seg=3, bev=.014, tint=MID, ends=('flat', 'cut'))
        b.beam((.62, 0, z + .06), (-.10, H + .20, z + .06), .065, .065, seg=3, bev=.014, tint=MID, ends=('flat', 'cut'))
        rope_wrap(b, (0, H + .035, z + .03), (0, 1, 0), .13, .17, 3, .012)
    b.log((0, H + .02, -L / 2 - .30), (0, H + .02, L / 2 + .34), .038, .034, 6, 3, 'wood_aged', bend=.006)
    # back wall and drawn-back door flaps
    b.cloth(lambda u, v: ((u - .5) * W * .98 * v, H * (1 - v) + .03, -L / 2 + .10 + .05 * np.sin(6 * u) * v), 4, 4, W, H, tint=(.62, .57, .48), flip=False, thick=.008)
    for s in (-1, 1):
        def flap(u, v, s=s):
            top = V3(0, H - .06, L / 2 - .02)
            hem = V3(s * W / 2 * .97, .05, L / 2 - .02)
            a = top + (hem - top) * v
            inner = top + (V3(s * W / 2 * .62, .06, L / 2 + .10) - top) * v
            p = inner + (a - inner) * u
            tie = np.exp(-((v - .55) / .16) ** 2)
            p[0] = p[0] + s * tie * (1 - u) * .20
            p[2] += .07 * np.sin(np.pi * u * 3) * v + .06 * (1 - u) * v
            return p
        b.cloth(flap, 5, 6, .6, H, tint=(.74, .68, .57), flip=s > 0, thick=.010)
        b.tube([V3(*flap(q, .55)) + V3(0, 0, .035) for q in (0, .5, 1)], .010, 4, 'rope')
        for z in (-1.05, 0, 1.05):
            guy(b, (s * W * .30, H * .42, z * 1.0), s * (W / 2 + .52), z * 1.12)
    guy(b, (0, H + .05, L / 2 + .28), .18, L / 2 + 1.25)
    guy(b, (0, H + .05, -L / 2 - .26), -.16, -L / 2 - 1.2)
    # sewn patches
    for u, v, s in ((.32, .42, 1), (.70, .62, -1)):
        f = side(s)
        c, a, d = V3(*f(u, v)), V3(*f(u + .06, v)), V3(*f(u, v + .10))
        n = unit(np.cross(a - c, d - c))
        n = n if n[0] * s > 0 else -n
        e1, e2 = a - c, d - c
        q = np.array([c + n * .018 + e1 * i + e2 * j for i, j in ((-1, -.9), (1.1, -1), (1, .95), (-1.05, 1))])
        t = [(0, 1, 2), (0, 2, 3)] if np.cross(q[1] - q[0], q[2] - q[0]) @ n > 0 else [(0, 2, 1), (0, 3, 2)]
        b.add('canvas', q, t, None, np.tile(n, (4, 1)), (.60, .52, .42))
    b.cloth(lambda u, v: ((u - .5) * 1.9, .012 + .012 * np.sin(9 * u + 5 * v), (v - .5) * 2.5), 3, 3, 1.9, 2.5, tint=(.45, .40, .34), flip=True, both=False, thick=0)
    for s in (-1, 1):
        b.col(s * .92, .55, 0, .32, .55, L / 2)
        b.col(s * .45, 1.45, 0, .32, .45, L / 2)
    b.col(0, .9, -L / 2 + .1, .8, .9, .08)


@prop()
def tent_torn(b, r):
    W, L, H = 2.5, 2.9, 1.80
    tint = (.70, .64, .53)
    ph = r.random(6) * 6
    b.beam((-.62, 0, L / 2 - .04), (.12, H + .24, L / 2 - .04), .065, .065, seg=3, bev=.014, ends=('flat', 'cut'))
    b.beam((.62, 0, L / 2 + .02), (-.12, H + .22, L / 2 + .02), .065, .065, seg=3, bev=.014, ends=('flat', 'cut'))
    rope_wrap(b, (0, H + .03, L / 2 - .01), (0, 1, 0), .13, .17, 3, .012)
    b.log((0, H + .02, L / 2 + .30), (.22, .30, -L / 2 + .25), .038, .034, 6, 3, 'wood_aged', bend=.012)
    b.beam((.55, .04, -L / 2 + .45), (-.35, .10, -L / 2 - .55), .065, .065, seg=2, bev=.014, ends=('broken', 'cut'))
    def ridge(u):
        return V3(.22 * u, H * (1 - .80 * u) + .05, L / 2 - .02 - (L - .30) * u)
    for s in (-1, 1):
        rows = 7
        def fn(u, v, s=s):
            top = ridge(u)
            hem = V3(s * (W / 2 + .10 - .12 * u), .02 + .06 * abs(np.sin(9 * u + ph[0])), L / 2 - L * u * 1.02)
            p = top + (hem - top) * v
            p[1] -= .16 * np.sin(np.pi * v) * (1 - .5 * u)
            p[1] += .05 * np.sin(11 * u + 6 * v + ph[1]) * v * (1 - .3 * v)
            p[1] = max(p[1], .02 + .04 * abs(np.sin(7 * u + 9 * v)))
            if s > 0 and u < .02:                        # shredded leading edge
                p[2] -= .32 * abs(np.sin(v * 13 + ph[2])) * (v > .12)
            return p
        # two sheets leave a long rip between them on the right-hand side
        spans = [(0, .42), (.55, 1)] if s > 0 else [(0, 1)]
        for a, c in spans:
            def g(u, v, a=a, c=c, s=s):
                uu = a + (c - a) * u
                if s > 0 and ((a == 0 and u > .99) or (a > 0 and u < .01)):
                    uu += (.075 if a == 0 else -.075) * np.sin(v * 23 + a * 9) * (v > .1)
                    if a > 0:
                        q = fn(uu, v)
                        q[1] -= .10 * v
                        return q
                return fn(uu, v)
            b.cloth(g, 8 if len(spans) == 1 else 4, 8, L * (c - a), np.hypot(W / 2, H), tint=tint, flip=s > 0, thick=.012, tintfn=lambda u, v: (1 - .45 * v ** 2) * np.ones(3))
    for x, z, dx, l in ((.42, .30, .10, .62), (.60, -.02, .06, .50), (.80, .18, -.04, .42)):   # hanging rags
        y = 1.05 - x * .5
        b.cloth(lambda u, v: (x + dx * v + .03 * np.sin(5 * v), y - l * v, z + (u - .5) * .16 * (1 - v * .8) + .04 * np.sin(4 * v)), 1, 4, .16, l, tint=(.6, .54, .45), thick=.006)
    guy(b, (0, H + .05, L / 2 + .26), -.2, L / 2 + 1.2)
    guy(b, (-W * .33, .62, .7), -W / 2 - .5, .9)
    b.tube([(.45, .72, .9), (.95, .06, 1.15), (1.5, .012, .95), (1.7, .012, 1.3)], .008, 3, 'rope', cap=False)
    peg(b, 1.72, 1.32, .15, .05)
    b.col(-.72, .42, .25, .5, .42, 1.15)
    b.col(.62, .35, .1, .45, .35, 1.2)


def bedroll_(b, tint, rumple=0.0):
    r = b.r
    ph = r.random(6) * 6
    L, W = 1.95, .74
    def mat(u, v):
        x, z = (u - .5) * W, (v - .5) * L
        e = min(1, 6 * min(u, 1 - u)) * min(1, 12 * min(v, 1 - v))
        y = .035 + .035 * e ** .5 + rumple * .02 * np.sin(8 * v + ph[0]) * e
        return x * (1 + .03 * np.sin(7 * v + ph[1])), y, z
    b.cloth(mat, 6, 8, W, L, tint=tint, flip=True, both=False, thick=0, tintfn=lambda u, v: .74 + .26 * min(1, 5 * min(u, 1 - u)))
    a = [mat(u, v) for u, v in [(i / 6, 0) for i in range(7)] + [(1, j / 8) for j in range(1, 9)] + [(1 - i / 6, 1) for i in range(1, 7)] + [(0, 1 - j / 8) for j in range(1, 8)]]
    a = np.array(a)
    m = len(a)
    ring = np.vstack([a, a * [1.05, .5, 1.02], a * [1.0, 0, 1.0]])             # rounded, quilted edge
    b.add('canvas', ring, [q for j in (0, m) for i in range(m) for q in ((j + i, j + (i + 1) % m, j + m + (i + 1) % m), (j + i, j + m + (i + 1) % m, j + m + i))], None, None, np.repeat([np.array(tint) * .74, np.array(tint) * .60, np.array(tint) * .34], m, 0))
    return L, W, ph


@prop()
def bedroll(b, r):
    L, W, ph = bedroll_(b, (.60, .56, .48))
    def blanket(u, v):
        x = (u - .5) * (W + .10)
        z = -.30 + v * 1.26
        e = np.clip(5 * min(u, 1 - u), 0, 1) ** .5
        return x + .02 * np.sin(6 * v), .025 + .085 * e + .012 * np.sin(6 * u + 5 * v + ph[2]), z
    b.cloth(blanket, 7, 6, .9, 1.3, tint=(.40, .47, .50), flip=True, thick=.012)
    b.cloth(lambda u, v: ((u - .5) * (W + .11) + .01 * np.sin(4 * v), .055 + .085 * np.clip(5 * min(u, 1 - u), 0, 1) ** .5 + .035 * np.sin(np.pi * v), -.33 + v * .24), 7, 3, .9, .3, tint=(.60, .62, .58), flip=True, thick=.014)
    with b.at(0, .055, -.74):
        sack(b, .50, .17, .30, (.80, .74, .64), tied=False)
    b.meta['nocollide'] = True


@prop()
def bedroll_bloody_none(b, r):
    L, W, ph = bedroll_(b, (.52, .49, .42), 1.0)
    def blanket(u, v):                                   # thrown off to one side in a hurry
        x = -.10 + u * .98
        z = -.35 + v * 1.05 + .28 * u
        y = .045 + .06 * np.clip(1 - abs(x) / .40, 0, 1) + .085 * abs(np.sin(7 * u + 3 * v + ph[2])) ** 1.5 * np.sin(np.pi * np.clip(v * 1.05, 0, 1)) + .035 * abs(np.sin(9 * v + ph[3]))
        return x + .07 * np.sin(7 * v + ph[4]), y if 0 < u < 1 and 0 < v < 1 else y * .55 + .006, z + .06 * np.sin(8 * u)
    b.cloth(blanket, 11, 9, 1.0, 1.1, tint=(.36, .42, .44), flip=True, thick=.010)
    with b.at(-.26, .02, -.98, ry=38):
        sack(b, .46, .15, .28, (.66, .60, .52), tied=False)
    b.tube([(-.50, .012, .2), (-.42, .012, .45), (-.55, .012, .62), (-.38, .02, .80)], .009, 4, 'rope')
    b.meta['nocollide'] = True


@prop()
def campfire(b, r):
    n = 11
    for i in range(n):
        a = 2 * np.pi * i / n + r.uniform(-.08, .08)
        s = r.uniform(.21, .32)
        b.stone((np.cos(a) * .53, s * .24, np.sin(a) * .53), (s, s * .72, s * .85), 'rock', 11, (.72, .70, .70))
    b.stone((0, -.03, 0), (.95, .16, .95), 'gravel', 14, (.30, .28, .28), soft=.9, yaw=0)
    for i, (a, l) in enumerate(((.2, .42), (1.5, .40), (2.7, .44), (4.0, .40), (5.2, .43))):
        d = V3(np.cos(a), 0, np.sin(a))
        b.log(d * l + V3(0, .06, 0), d * .06 + V3(0, .36, 0), .052, .040, 7, 2, tint=(.42, .36, .34), cut=(.30, .24, .20))
    for i in range(4):
        a = i * 1.7 + .6
        b.stone((np.cos(a) * .15, .09, np.sin(a) * .15), (.17, .10, .12), 'bark', 9, (.24, .21, .21), soft=.2)
    b.log((.95, .09, .20), (.60, .10, .95), .085, .08, 7, 1)
    b.meta['flame'] = [0, .18, 0]
    b.col(0, .12, 0, .56, .12, .56)


@prop()
def cookpot(b, r):
    top = V3(0, 1.62, 0)
    for k in range(3):
        a = 2 * np.pi * k / 3 + .5
        d = V3(np.cos(a), 0, np.sin(a))
        b.log(d * .74, top - d * .10 + V3(0, .10, 0), .034, .026, 6, 3, 'wood_aged', bend=.012)
    rope_wrap(b, (0, 1.58, 0), (0, 1, 0), .13, .13, 4, .012)
    b.chain((0, 1.52, 0), (0, .98, 0), .085, .0075, 3)
    a = np.linspace(0, np.pi, 8)
    b.tube(np.stack([np.cos(a) * .225, .74 + np.sin(a) * .25, a * 0], -1), .010, 4)
    b.lathe([(0, .38), (.12, .385), (.225, .47), (.262, .60), (.235, .71), (.222, .74), (.250, .775), (.232, .785), (.205, .745), (.215, .68), (.20, .665), (0, .665)], 14, tint=(.62, .60, .60), crease=45)
    b.lathe([(.198, .672), (0, .676)], 14, 'canvas', (.42, .26, .14))          # cold stew
    b.beam((.05, .62, .02), (.24, 1.02, .16), .026, .020, seg=1, bev=.007, tint=WARM)
    for s in (-1, 1):
        b.bolt((s * .24, .735, 0), (s, 0, 0), .024, .02)
    b.meta['fire'] = [0, .05, 0]
    b.col(0, .55, 0, .30, .55, .30)


@prop()
def journal(b, r):
    """Open book lying flat, spine along Z; page rules suggest writing without text."""
    for s in (-1, 1):
        def page(u, v, s=s):
            x = s * u * .155
            y = .010 + .030 * np.sin(np.pi * min(1, u * 1.02) ** .55) * (1 - .35 * u) + (.004 if u > .95 else 0)
            return x, y, (v - .5) * .225
        b.cloth(page, 7, 3, .155, .225, 'canvas', (1, .97, .88), both=False, thick=0, flip=s > 0, tintfn=lambda u, v: 1 - .50 * np.exp(-(u / .07) ** 2) - .12 * (v in (0., 1.)))
        E = np.array([page(u, v) for v in (0, 1) for u in np.linspace(0, 1, 6)])
        for j in (0, 1):                                 # fore edge of the page block
            top = E[j * 6:j * 6 + 6]
            bot = top * [1, 0, 1] + [0, .006, 0]
            t = [q for i in range(5) for q in ((i, i + 1, i + 7), (i, i + 7, i + 6))]
            t = t if (j == 0) == (s > 0) else [q[::-1] for q in t]
            b.add('canvas', np.vstack([top, bot]), [q[::-1] for q in t], None, None, (.80, .74, .60))
        top = np.array([page(1, 0), page(1, 1)])
        q = np.vstack([top, top * [1, 0, 1] + [0, .006, 0]])
        t = [(0, 1, 3), (0, 3, 2)]
        b.add('canvas', q, t if s < 0 else [k[::-1] for k in t], None, np.tile(V3(s, 0, 0), (4, 1)), (.80, .74, .60))
        b.block((s * .086, .004, 0), (.176, .009, .250), 'canvas', 2, bev=.003, tint=(.34, .20, .13), rough=.2)
        for k in range(7):                               # ink rules
            z = -.082 + k * .025
            if s > 0 and k in (2, 3, 4):
                continue
            x0, x1 = .030, r.uniform(.105, .138)
            pts = [V3(*page(x / .155, .5)) * [1, 1, 0] + [0, .0012, z] for x in np.linspace(x0, x1, 4)]
            P = np.array([p + [0, 0, w] for p in pts for w in (-.0022, .0022)])
            t = [q for i in range(3) for q in ((i * 2, i * 2 + 1, i * 2 + 3), (i * 2, i * 2 + 3, i * 2 + 2))]
            b.add('canvas', P, t if s > 0 else [q[::-1] for q in t], None, np.tile(V3(0, 1, 0), (len(P), 1)), (.12, .09, .08))
    a = np.linspace(0, 2 * np.pi, 7, endpoint=False)     # small sketch: a drawn compass ring
    pts = [V3(*page((.085 + np.cos(q) * .024) / .155, .5)) * [1, 1, 0] + [0, .0022, -.008 + np.sin(q) * .024] for q in a]
    b.tube(pts, .0016, 3, 'canvas', (.12, .09, .08), closed=True)
    b.tube([(.004, .030, -.11), (.002, .034, 0), (.004, .028, .11), (.012, .004, .155), (.03, .002, .17)], .0025, 3, 'canvas', (.55, .12, .08))
    b.beam((.215, .006, -.09), (.225, .008, .07), .010, .009, 'wood_aged', bev=.003, seg=1, bend=0, tint=DARK)
    b.meta['nocollide'] = True
    b.meta['interact'] = [0, .03, 0]


@prop()
def backpack(b, r):
    ph = r.random(4) * 6
    def body(u, v):
        a = -u * 2 * np.pi
        k = np.interp(v, [0, .06, .25, .7, .92, 1], [.72, .92, 1.0, .94, .80, .62])
        c, s = np.cos(a), np.sin(a)
        x = np.sign(c) * abs(c) ** .6 * .19 * k
        z = np.sign(s) * abs(s) ** .6 * .125 * k
        f = 1 + .035 * np.sin(4 * a + 6 * v + ph[0]) + .02 * np.sin(7 * a + ph[1])
        return x * f, .01 + v * .43 + .012 * np.sin(2 * a + ph[2]), z * f + .02 * np.sin(np.pi * v)
    leather = (.52, .36, .25)
    b.cloth(body, 14, 7, 1.0, .45, tint=(.60, .54, .40), both=False, thick=0)
    P = np.array([body(i / 14, 1) for i in range(14)])
    b.add('canvas', np.vstack([P, P.mean(0) + [0, .02, 0]]), [(i, (i + 1) % 14, 14) for i in range(14)], None, None, (.5, .45, .34))
    b.cloth(lambda u, v: ((u - .5) * .36 * (1 - .06 * v), .468 - .16 * max(0, v - .42) ** 1.0 * 1.6 + .018 * np.sin(np.pi * u) - .035 * abs(u - .5), -.13 + .30 * min(1, v * 1.35) + .012 * (v > .8)), 6, 6, .36, .42, tint=(.48, .42, .30), flip=True, thick=.012)
    b.block((0, .15, .155), (.23, .17, .075), 'canvas', 0, bev=.025, tint=(.52, .46, .34), rough=.8)
    b.block((0, .235, .165), (.245, .035, .075), 'canvas', 0, bev=.012, tint=(.42, .36, .27), rough=.6)
    for s in (-1, 1):
        b.beam((s * .085, .475, .06), (s * .085, .40, .183), .026, .008, 'canvas', bev=.002, seg=1, tint=leather, bend=0, ends='flat')
        b.beam((s * .085, .41, .181), (s * .085, .26, .206), .026, .008, 'canvas', bev=.002, seg=1, tint=leather, bend=0, ends='flat')
        b.block((s * .085, .30, .203), (.040, .034, .010), 'iron_worn', 0, bev=.003, tint=(1, .9, .7), rough=.2)
        b.tube([(s * .09, .42, -.10), (s * .12, .40, -.19), (s * .13, .22, -.20), (s * .12, .06, -.12)], .016, 4, 'canvas', leather, squash=.45, up=(1, 0, 0))
        b.block((s * .215, .15, .01), (.06, .16, .14), 'canvas', 1, bev=.02, tint=(.52, .46, .34), rough=.8)
    with b.at(0, .53, -.03, rz=0):                       # rolled blanket on top
        b.tube([(-.24, 0, 0), (-.08, .006, 0), (.08, .004, .004), (.24, 0, 0)], .068, 9, 'canvas', (.40, .45, .46))
        for s in (-1, 1):
            b.tube([(s * .10, np.cos(q) * .072, np.sin(q) * .072) for q in np.linspace(0, 2 * np.pi, 9, endpoint=False)], .009, 3, 'canvas', leather, closed=True)
    b.meta['nocollide'] = True


@prop()
def miner_helmet(b, r):
    b.lathe([(.108, .030), (.172, .012), (.178, .018), (.150, .038), (.128, .055), (.122, .100), (.100, .140), (.055, .168), (0, .176)], 14, 'canvas', (.50, .34, .22), crease=60, wob=.02)
    b.lathe([(.120, .05), (.095, .125), (0, .150)][::-1], 10, 'canvas', (.28, .20, .14), flip=False)
    for q in (0, np.pi / 2):
        pts = [(np.cos(q) * R, y, np.sin(q) * R) for R, y in ((-.128, .062), (-.106, .140), (-.05, .176), (.05, .176), (.106, .140), (.128, .062))]
        b.tube(pts, .011, 4, tint=(.85, .8, .76), squash=.6)
    b.lathe([(.125, .052), (.133, .055), (.131, .078), (.122, .080)], 14, tint=(.8, .75, .7), crease=50)
    with b.at(0, .098, .122, rx=78):                     # brass lamp bracket with a dead wick
        b.lathe([(.012, -.012), (.036, -.006), (.040, .012), (.034, .016), (.012, .010), (0, .010)], 9, 'bronze', (.85, .8, .75), crease=30)
        b.lathe([(.008, .010), (.009, .034), (0, .038)], 5, 'bronze', (.7, .6, .5))
    b.meta['nocollide'] = True


@prop()
def lantern_broken(b, r):
    with b.at(0, .105, 0, rz=96, ry=25):
        with b.at(0, .22, 0):
            b.lathe([(.104, -.168), (.108, -.158), (.066, -.118), (.040, -.105), (.036, -.078), (.018, -.066), (0, -.064)], 8, tint=(.80, .74, .70), wob=.05)
            b.lathe([(.060, -.170), (.104, -.168)], 8, tint=(.4, .4, .4))
            b.lathe([(0, -.420), (.086, -.420), (.094, -.408), (.090, -.382), (.062, -.360), (0, -.360)], 8, tint=(.80, .74, .70))
            for i in range(4):
                q = 2 * np.pi * (i + .5) / 4 + .39
                d = np.array([np.cos(q), 0, np.sin(q)])
                k = .03 if i == 1 else 0
                b.tube([d * .086 + [0, -.392, 0], d * (.097 - k) + [k, -.27, 0], d * .100 + [0, -.162, 0]], .0062, 3, cap=False, tint=(.9, .85, .8))
            a = np.linspace(0, 2 * np.pi, 7, endpoint=False)
            b.tube(np.stack([np.cos(a) * .034, np.sin(a) * .034 - .034, a * 0], -1), .0065, 4, closed=True)
            for k, h in ((0, .07), (1, .10), (2, .05), (4, .085)):   # jagged glass teeth left in the ring
                a0, a1 = 2 * np.pi * k / 8, 2 * np.pi * (k + 1) / 8
                q = np.array([(np.cos(a0) * .062, -.360, np.sin(a0) * .062), (np.cos(a1) * .062, -.360, np.sin(a1) * .062), (np.cos((a0 + a1) / 2) * .074, -.360 + h, np.sin((a0 + a1) / 2) * .074)])
                b.add('canvas', np.vstack([q, q]), [(0, 1, 2), (5, 4, 3)], None, None, (.55, .62, .60))
    for i in range(9):
        a, d = r.random() * 6.28, r.uniform(.08, .30)
        c, s = V3(np.cos(a) * d + .10, .004, np.sin(a) * d), r.uniform(.014, .036)
        q = np.array([c + V3(np.cos(t) * s, r.uniform(0, .008), np.sin(t) * s) for t in (a, a + 2.2, a + 4.0)])
        q = q if np.cross(q[1] - q[0], q[2] - q[0])[1] > 0 else q[::-1]
        b.add('canvas', q, [(0, 1, 2)], None, None, (.60, .70, .68))
    b.meta['nocollide'] = True


@prop()
def bandage_box(b, r):
    w, h, d = .44, .20, .28
    t = .016
    b.block((0, .012, 0), (w, .022, d), 'wood_planks', 0, bev=.004, tint=MID, rough=.3)
    for s in (-1, 1):
        b.plank((-w / 2, h / 2, s * (d / 2 - t / 2)), (w / 2, h / 2, s * (d / 2 - t / 2)), h, t, up=(0, 0, s), tint=(.95, .88, .78), bend=0, rough=.3)
        b.plank((s * (w / 2 - t / 2), h / 2, -d / 2 + t), (s * (w / 2 - t / 2), h / 2, d / 2 - t), h, t, up=(s, 0, 0), tint=(.88, .82, .72), bend=0, rough=.3)
        for y in (.05, .15):
            for q in (-1, 1):
                b.nail((q * (w / 2 - .02), y, s * d / 2), (0, 0, s), .009)
    with b.at(0, h, -d / 2, rx=-108):                    # lid thrown open
        b.plank((-w / 2 - .01, .008, d / 2), (w / 2 + .01, .008, d / 2), d + .01, .016, tint=(.95, .88, .78), bend=0, rough=.3)
        for x in (-.14, .14):
            b.beam((x, .020, .02), (x, .020, d - .02), .04, .012, seg=1, bev=.003, tint=DARK, bend=0, ends='flat')
        for q, l in ((0, .085), (58, .062), (-58, .062)):    # painted healing-herb sprig
            a = np.radians(q)
            u, w_ = V3(np.sin(a), 0, -np.cos(a)), V3(np.cos(a), 0, np.sin(a))
            c = V3(0, -.0016, d / 2 + .030)
            P = np.array([c, c + u * l * .5 + w_ * .017, c + u * l, c + u * l * .5 - w_ * .017])
            t = [(0, 1, 2), (0, 2, 3)]
            t = t if np.cross(P[1] - P[0], P[2] - P[0])[1] < 0 else [k[::-1] for k in t]
            b.add('plaster', P, t, None, np.tile(V3(0, -1, 0), (4, 1)), (.10, .26, .13))
        P = np.array([(-.004, -.0014, d / 2 + .075), (.004, -.0014, d / 2 + .075), (.004, -.0014, d / 2 + .02), (-.004, -.0014, d / 2 + .02)])
        b.add('plaster', P, [(0, 1, 2), (0, 2, 3)] if np.cross(P[1] - P[0], P[2] - P[0])[1] < 0 else [(0, 2, 1), (0, 3, 2)], None, np.tile(V3(0, -1, 0), (4, 1)), (.10, .26, .13))
    def roll(x, y, z, R, l, ry, rx=90):
        with b.at(x, y, z, ry=ry, rx=rx):
            b.lathe([(R, -l / 2), (R, l / 2)], 9, 'canvas', (1, .97, .90))
            for e, n in ((l / 2, 1), (-l / 2, -1)):
                th = np.linspace(0, 2 * np.pi, 9, endpoint=False)
                P = np.vstack([np.stack([np.cos(th) * R, th * 0 + e, -np.sin(th) * R], -1), [[0, e - n * .006, 0]]])
                T = [(i, (i + 1) % 9, 9) if n > 0 else ((i + 1) % 9, i, 9) for i in range(9)]
                b.add('canvas', P, T, None, np.tile(V3(0, n, 0), (10, 1)), np.array([(.95, .92, .85)] * 9 + [(.40, .36, .32)]))
    roll(-.12, .155, .03, .044, .10, 15)
    roll(-.02, .150, -.04, .040, .09, 80)
    roll(.03, .165, .06, .042, .10, -30)
    roll(.33, .042, .20, .042, .10, 40)
    b.cloth(lambda u, v: (.33 + .06 * np.sin(6 * v) + (u - .5) * .085, .004 + .004 * np.sin(9 * v), .22 + v * .34), 1, 6, .085, .34, tint=(1, .97, .9), flip=True, both=False, thick=0)
    for x, z, t_ in ((.135, -.05, (.34, .42, .40)), (.150, .055, (.42, .28, .18))):
        with b.at(x, .022, z):
            b.lathe([(.026, 0), (.032, .02), (.032, .11), (.013, .14), (.015, .17)], 8, 'plaster', t_)
            b.lathe([(.012, .165), (.012, .19), (0, .192)], 6, 'wood_aged', WARM)
    b.meta['nocollide'] = True


@prop()
def camp_table(b, r):
    H, L, D = .74, 1.25, .72
    for i in range(4):
        z = -D / 2 + D * (i + .5) / 4
        b.plank((-L / 2 + r.uniform(-.02, .02), H - .018, z), (L / 2 + r.uniform(-.02, .02), H - .018, z), D / 4 - .008, .036, tint=(.95, .88, .78), seg=2)
    for x in (-.45, .45):
        b.beam((x, H - .055, -D / 2 + .05), (x, H - .055, D / 2 - .05), .07, .045, seg=1, bev=.01, tint=DARK)
        for s in (-1, 1):                                # crossed trestle legs
            b.beam((x + s * .024, 0, s * .34), (x + s * .024, H - .06, -s * .30), .048, .07, seg=2, bev=.012, ends='flat', tint=MID, up=(1, 0, 0))
        b.bolt((x + .05, .36, .02), (1, 0, 0), .022, .014)
    b.beam((-.47, .36, .02), (.47, .36, .02), .05, .045, seg=1, bev=.012, tint=WARM)
    # map, mug, candle stub
    b.cloth(lambda u, v: ((u - .5) * .56 - .10, H + .004 + .012 * abs(u - .5) ** 2 * 6 + (.035 * max(0, u - .85) * 6), (v - .5) * .40 + .03 + .05 * u), 7, 3, .56, .40, tint=(1, .92, .76), flip=True, thick=.003)
    for q in (((-.30, .08), (-.16, .0), (-.06, .07), (.05, -.02)), ((-.22, -.08), (-.10, -.05), (.02, -.10)), ((-.16, .0), (-.10, -.05))):
        for p0, p1 in zip(q, q[1:]):
            d = unit(V3(p1[0] - p0[0], 0, p1[1] - p0[1]))
            s = V3(-d[2], 0, d[0]) * .004
            P = [V3(p0[0], H + .013, p0[1]) - s, V3(p1[0], H + .013, p1[1]) - s, V3(p1[0], H + .013, p1[1]) + s, V3(p0[0], H + .013, p0[1]) + s]
            b.add('canvas', P, [(0, 2, 1), (0, 3, 2)], None, np.tile(V3(0, 1, 0), (4, 1)), (.30, .12, .07))
    with b.at(.40, H, -.16):
        b.lathe([(.042, 0), (.046, .10)], 9, 'wood_aged', WARM)
        b.lathe([(.046, .10), (.036, .098), (.034, .04), (0, .04)], 9, 'wood_aged', DARK, crease=20)
        b.tube([(.045, .08, 0), (.085, .07, 0), (.08, .03, 0), (.044, .02, 0)], .007, 4, tint=(.9, .85, .8), cap=False)
    with b.at(-.48, H, -.20):
        b.lathe([(.055, 0), (.058, .012), (.030, .018)], 9, tint=(.9, .85, .8))
        b.lathe([(.026, .012), (.024, .075), (.014, .082), (0, .078)], 8, 'plaster', (1, .95, .82))
    b.col(0, H / 2, 0, L / 2, H / 2, D / 2, walk=True)


@prop()
def map_crate(b, r):
    w, h, d = .72, .46, .52
    crate_box(b, w, h, d, 3, (.86, .78, .68), lid=False)
    b.block((0, .06, 0), (w - .07, .03, d - .07), 'wood_planks', 0, bev=.003, tint=DARK, rough=.2)
    for x, z, a, c, l in ((-.18, .05, 8, -6, .74), (-.05, -.10, -10, 4, .66), (.08, .08, 5, 11, .80), (.20, -.05, 12, -5, .62), (.0, .14, -14, -12, .56), (.24, .13, 9, 9, .70)):
        with b.at(x, .08, z, rx=a, rz=c):                # rolled charts
            R = r.uniform(.026, .036)
            b.lathe([(R, 0), (R, l)], 8, 'canvas', b.shade((1, .92, .76), .1))
            b.lathe([(R, l), (R * .55, l - .004), (R * .5, l - .05)], 8, 'canvas', (.66, .58, .46), crease=20)
            b.lathe([(R + .001, l * .55), (R + .004, l * .555), (R + .004, l * .58), (R + .001, l * .585)], 8, 'canvas', (.50, .14, .10), crease=60)
    b.cloth(lambda u, v: (-.30 + (u - .5) * .30, .46 + .02 - .30 * max(0, v - .30) + .02 * np.sin(5 * u), .13 + v * .22 + .02 * np.sin(7 * v)), 3, 6, .30, .40, tint=(1, .93, .78), flip=True, thick=.003)
    b.col(0, .24, 0, .39, .24, .29)


@prop()
def stool(b, r):
    H = .46
    b.lathe([(.16, H - .050), (.182, H - .040), (.186, H - .008), (.176, H)], 12, 'wood_aged', MID, wob=.025, crease=60)
    P = np.stack([np.cos(np.linspace(0, 2 * np.pi, 12, endpoint=False)) * .176, np.full(12, H), -np.sin(np.linspace(0, 2 * np.pi, 12, endpoint=False)) * .176], -1)
    b.add('wood_aged', P, [(0, i, i + 1) for i in range(1, 11)], P[:, [0, 2]] + r.random(2), np.tile(V3(0, 1, 0), (12, 1)), (.95, .85, .72))
    b.add('wood_aged', P * [.9, 1, .9] - [0, .05, 0], [(0, i + 1, i) for i in range(1, 11)], P[:, [0, 2]], np.tile(V3(0, -1, 0), (12, 1)), (.4, .36, .32))
    for k in range(3):
        a = 2 * np.pi * k / 3 + .4
        d = V3(np.cos(a), 0, np.sin(a))
        b.beam(d * .205, d * .105 + V3(0, H - .03, 0), .040, .040, seg=2, bev=.012, tint=WARM, ends=('flat', 'none'))
    b.col(0, H / 2, 0, .18, H / 2, .18, walk=True)


@prop()
def survivor_door(b, r):
    """Powder-store door in a timbered rubble surround, barricaded from outside; leaf hinged on the left (-X)."""
    W, H, t = 1.8, 2.2, .28
    for s in (-1, 1):
        x = s * (W / 2 + t / 2 + .035)
        b.beam((x, -.05, 0), (x, H + .06, 0), t, .40, seg=4, ends=('none', 'flat'), bend=.008)
        for i in range(5):                               # rubble cheeks
            sz = r.uniform(.36, .50)
            b.stone((s * (W / 2 + t + .15 + r.uniform(-.03, .03)), .22 + i * .47, r.uniform(-.04, .04)), (.46, sz, .52), 'rock', 13, (.85, .84, .84))
        b.strap((x, H - .18, 0), (0, 1, 0), t + .01, .41, .08, .011, bolts=1, up=(0, 0, 1))
    b.beam((-W / 2 - t - .28, H + .215, 0), (W / 2 + t + .28, H + .215, 0), .46, .32, seg=4, bend=.010)
    b.block((0, .012, 0), (W, .05, .42), 'stone_carved', 0, bev=.015, tint=(.8, .8, .8))
    # weathered hazard board: a painted flame, no text
    b.plank((-.36, H + .22, .245), (.36, H + .24, .245), .24, .03, up=(0, 0, 1), tint=(.95, .85, .70), bend=0)
    fl = np.array([(0, .085), (-.030, .035), (-.055, -.010), (-.045, -.055), (0, -.075), (.045, -.055), (.055, -.005), (.028, .010)])
    P = np.array([(x, H + .23 + y, .2625) for x, y in fl] + [(0, H + .21, .2625)])
    b.add('plaster', P, [(i, (i + 1) % 8, 8) for i in range(8)], None, np.tile(V3(0, 0, 1), (9, 1)), (.60, .15, .08))
    # nailed barricade across the frame: its own node, so the game can break or hide it; the leaf opens inwards (-Z)
    q = b.child('survivor_door_barricade', (0, 0, 0), kind='remove')
    for (x0, y0, x1, y1, z, w) in ((-1.16, .62, 1.14, .92, .235, .22), (-1.12, 1.86, 1.16, 1.60, .238, .23), (-1.05, 1.05, 1.10, 1.42, .275, .20)):
        q.plank((x0, y0, z), (x1, y1, z), w, .05, up=(0, 0, 1), tint=(.96, .87, .75), seg=3, bend=.012, mat='wood_aged', board=False, ends='broken' if w > .22 else 'flat')
        for x in (x0 + .10, x0 + .17, x1 - .17, x1 - .10):
            q.nail((x, y0 + (y1 - y0) * (x - x0) / (x1 - x0) + r.uniform(-.05, .05), z + .026), (0, 0, 1), .016)
    q.beam((.55, .02, 1.05), (.30, 1.30, .30), .14, .14, seg=2, tint=DARK)
    q.stone((.60, .10, 1.16), (.42, .26, .34), 'rock', 11, (.85, .85, .85))
    d = b.child('survivor_door_leaf', (-W / 2 + .01, 0, -.06), kind='rotate', axis='y', range=[0, 105], collider=dict(c=[W / 2, H / 2, 0], h=[W / 2, H / 2, .05]))
    n = 7
    for i in range(n):
        x = (W - .02) * (i + .5) / n
        d.plank((x, .045, 0), (x, H - .01, 0), (W - .02) / n - .008, .055, up=(0, 0, 1), tint=(.70, .64, .58), seg=2, bend=.002, mat='wood_aged', board=False)
    for y in (.36, 1.84):                                # strap hinges
        d.plate((.68, y, .029), (0, 0, 1), 1.30, .085, .010, nails=False)
        for x in np.linspace(.12, 1.24, 6):
            d.bolt((x, y, .039), (0, 0, 1), .019, .013, sides=5)
        d.tube([(.0, y - .07, .02), (.0, y + .07, .02)], .026, 7, tint=(.8, .77, .75))
    for y in (.36, 1.10, 1.84):
        d.beam((.06, y, -.045), (W - .08, y, -.045), .15, .04, seg=1, up=(0, 0, 1), tint=DARK, bend=0, ends='flat')
    a = np.linspace(0, 2 * np.pi, 10, endpoint=False)
    d.tube(np.stack([np.cos(a) * .065 + 1.60, np.sin(a) * .065 + 1.02, a * 0 + .055], -1), .011, 4, closed=True)
    d.plate((1.60, 1.10, .029), (0, 0, 1), .12, .20, .010)
    b.meta['opening'] = dict(c=[0, H / 2, 0], h=[W / 2, H / 2])
    for s in (-1, 1):
        b.col(s * (W / 2 + .30), H / 2, 0, .30, H / 2, .27)
    b.col(0, H + .2, 0, W / 2 + .55, .18, .25)


# ---------------------------------------------------------------- what the orcs brought, and what they sit on
GOLD = (1, .80, .40)


def coin(b, p, n, r=.034):
    p, n = V3(p), unit(V3(n))
    x, y, _ = frame(p, p + n)
    th = np.linspace(0, 2 * np.pi, 7, endpoint=False) + b.r.random()
    d = np.cos(th)[:, None] * x + np.sin(th)[:, None] * y
    P = np.vstack([p + d * r, p + d * r * .94 + n * .009])
    T = [t for i in range(7) for t in ((i, (i + 1) % 7, 7 + (i + 1) % 7), (i, 7 + (i + 1) % 7, 7 + i))] + [(7, 7 + i, 8 + i) for i in range(1, 6)]
    b.add('bronze', P, T, np.stack([(P - p) @ x, (P - p) @ y], -1) + b.r.random(2), np.vstack([unit(d + n * .2), unit(d * .15 + n)]), np.array(GOLD) * b.r.uniform(.78, 1.0))


@prop()
def vault_chest(b, r):
    """Iron-bound treasure chest; the lid is hinged at the back and lifts by turning about -X."""
    W, D, H, t = 1.30, .78, .56, .05
    for s in (-1, 1):
        for i in range(3):
            y = .07 + (H - .07) * (i + .5) / 3
            b.plank((-W / 2, y, s * (D / 2 - t / 2)), (W / 2, y, s * (D / 2 - t / 2)), (H - .07) / 3 - .006, t, up=(0, 0, s), tint=MID, bend=0, rough=.6, ends='flat')
            b.plank((s * (W / 2 - t / 2), y, -D / 2 + .03), (s * (W / 2 - t / 2), y, D / 2 - .03), (H - .07) / 3 - .006, t, up=(s, 0, 0), tint=MID, bend=0, rough=.6, ends='flat')
        for q in (-1, 1):
            b.beam((s * (W / 2 - .02), 0, q * (D / 2 - .02)), (s * (W / 2 - .02), H, q * (D / 2 - .02)), .10, .10, seg=1, mat='iron_worn', bev=.014, tint=(.82, .79, .77), rough=.3, bend=0, ends='flat')
            for y in (.12, .30, .48):
                b.bolt((s * (W / 2 - .02), y, q * (D / 2 + .032)), (0, 0, q), .018, .012)
        b.beam((-W / 2 + .03, .055, s * D / 2), (W / 2 - .03, .055, s * D / 2), .085, .035, up=(0, 0, 1), seg=1, mat='iron_worn', bev=.010, tint=(.78, .75, .73), rough=.3, bend=0)
        b.beam((-W / 2 + .03, H - .035, s * D / 2), (W / 2 - .03, H - .035, s * D / 2), .070, .035, up=(0, 0, 1), seg=1, mat='iron_worn', bev=.010, tint=(.86, .83, .81), rough=.3, bend=0)
        b.tube([(s * (W / 2 + .01), .40, -.13), (s * (W / 2 + .06), .32, -.11), (s * (W / 2 + .07), .29, 0), (s * (W / 2 + .06), .32, .11), (s * (W / 2 + .01), .40, .13)], .015, 6)
    for x in (-.34, .34):
        b.beam((x, .06, D / 2 + .006), (x, H - .02, D / 2 + .006), .085, .024, up=(0, 0, 1), seg=1, mat='iron_worn', bev=.008, tint=(.86, .83, .81), rough=.3, bend=0)
    b.plate((0, H - .16, D / 2 + .016), (0, 0, 1), .22, .25, .020, tint=(.95, .92, .88))
    b.tube([(0, H - .165, D / 2 + .034), (0, H - .175, D / 2 + .042)], [.020, .012], 7, tint=(.10, .09, .09))
    # the hoard
    b.plank((-W / 2 + .05, H - .22, 0), (W / 2 - .05, H - .22, 0), D - .10, .02, tint=(.30, .24, .20), bend=0)
    heap = lambda x, z: H - .185 + .16 * max(0, 1 - (x / .60) ** 2) ** .8 * max(0, 1 - (z / .36) ** 2) ** .7
    b.cloth(lambda u, v: ((u - .5) * (W - .11), heap((u - .5) * (W - .11), (v - .5) * (D - .11)) - .012, (.5 - v) * (D - .11)), 12, 8, W, D, 'bronze', GOLD, both=False, thick=0, var=.0, tintfn=lambda u, v: V3(1, 1, 1) * (.55 + .30 * r.random()))
    for i in range(74):
        x, z = r.uniform(-.55, .55), r.uniform(-.30, .30)
        coin(b, (x, heap(x, z) + r.uniform(-.004, .010), z), (r.normal(0, .35) + x * .5, 1, r.normal(0, .35) + z * .8))
    with b.at(-.26, heap(-.26, .06) - .01, .06, rx=14, rz=24):
        b.lathe([(0, .0), (.055, .004), (.050, .018), (.014, .034), (.012, .085), (.045, .115), (.062, .160), (.058, .205), (.052, .200), (.050, .150), (0, .125)], 12, 'bronze', (1, .84, .46), crease=50)
    with b.at(.30, heap(.30, .08) + .010, .05, rx=66, rz=-12):
        b.lathe([(.075, 0), (.098, .010), (.098, .046), (.075, .056), (.070, .046), (.070, .010), (.075, 0)], 14, 'bronze', (1, .82, .42), crease=50)
        for k in range(5):
            a = 2 * np.pi * k / 5
            b.beam((np.cos(a) * .086, .045, np.sin(a) * .086), (np.cos(a) * .100, .100, np.sin(a) * .100), .030, .014, seg=1, mat='bronze', tint=(1, .82, .42), bend=0)
    for x, z, c in ((.02, .16, (.75, .10, .10)), (-.08, -.04, (.12, .55, .30)), (.14, -.10, (.70, .12, .10))):
        b.stone((x, heap(x, z) + .022, z), (.058, .046, .050), 'bronze', 9, c, soft=.0, var=.02)
    # the lid
    lid = b.child('vault_chest_lid', (0, H, -D / 2), kind='rotate', axis='x', range=[-108, 0])
    R, n, sq = D / 2, 7, .82
    arc = lambda k, q=0: V3(0, np.sin(np.pi * k) * (R + q) * sq + .035, R - np.cos(np.pi * k) * -(R + q))
    for i in range(n):
        p0, p1 = arc(i / n), arc((i + 1) / n)
        m = (p0 + p1) / 2
        nrm = unit(np.cross(p1 - p0, V3(1, 0, 0)))
        nrm = nrm if nrm @ (m - V3(0, 0, R)) > 0 else -nrm
        lid.plank(m - nrm * .018 + V3(-W / 2 + .012, 0, 0), m - nrm * .018 + V3(W / 2 - .012, 0, 0), np.linalg.norm(p1 - p0) - .003, .036, up=nrm, tint=MID, bend=0, rough=.6, ends='flat')
    for x, w in ((-W / 2 + .035, .075), (W / 2 - .035, .075), (-.34, .085), (.34, .085)):
        for i in range(n):
            p0, p1 = arc(i / n, .006), arc((i + 1) / n, .006)
            nrm = unit(np.cross(p1 - p0, V3(1, 0, 0)))
            nrm = nrm if nrm @ ((p0 + p1) / 2 - V3(0, 0, R)) > 0 else -nrm
            lid.beam(p0 + V3(x, 0, 0), p1 + V3(x, 0, 0), w, .022, up=nrm, seg=1, mat='iron_worn', bev=.006, tint=(.86, .83, .81), rough=.3, bend=0, ends='none')
            lid.bolt((p0 + p1) / 2 + V3(x, 0, 0) + nrm * .010, nrm, .017, .011)
    for s in (-1, 1):
        q = [(R - np.cos(np.pi * k) * -(R - .035), np.sin(np.pi * k) * (R - .035) * sq + .02) for k in np.linspace(0, 1, 9)]
        P = np.array([(s * (W / 2 - .025), y, z) for z, y in q] + [(s * (W / 2 - .025), .02, R)])
        T = [((i, i + 1, 9) if s < 0 else (i + 1, i, 9)) for i in range(8)]
        for f in (T, [x[::-1] for x in T]):
            lid.add('wood_aged', P, f, P[:, [2, 1]] + r.random(2), None, np.array(MID) * .9)
        lid.beam((-W / 2 + .02, .025, R + s * (R - .012)), (W / 2 - .02, .025, R + s * (R - .012)), .060, .040, up=(0, 0, 1), seg=1, mat='iron_worn', bev=.010, tint=(.80, .77, .75), rough=.3, bend=0)
    lid.beam((0, .10, 2 * R + .006), (0, -.13, 2 * R + .030), .075, .022, up=(0, 0, 1), seg=1, mat='iron_worn', bev=.008, tint=(.95, .92, .88), rough=.3, bend=0)
    lid.bolt((0, .07, 2 * R + .018), (0, 0, 1), .020, .014)
    b.col(0, .45, 0, W / 2 + .02, .45, D / 2 + .02)


@prop()
def fire_basket(b, r):
    """Three iron legs, a basket of straps and a heap of burning wood."""
    for k in range(3):
        a = 2 * np.pi * k / 3 + .4
        d = V3(np.cos(a), 0, np.sin(a))
        b.beam(d * .40, d * .17 + V3(0, .74, 0), .042, .030, seg=1, mat='iron_worn', bev=.008, tint=(.72, .69, .67), rough=.3, bend=0, ends='flat')
        b.beam(d * .17 + V3(0, .74, 0), d * .30 + V3(0, 1.22, 0), .046, .020, seg=1, mat='iron_worn', bev=.006, tint=(.72, .69, .67), rough=.3, bend=0, ends='flat')
    for i in range(9):
        a = 2 * np.pi * i / 9
        d = V3(np.cos(a), 0, np.sin(a))
        b.beam(d * .15 + V3(0, .76, 0), d * .285 + V3(0, 1.15, 0), .036, .012, seg=1, mat='iron_worn', bev=.004, tint=(.60, .57, .56), rough=.3, bend=0, ends='flat')
    for y, R in ((.42, .275), (.77, .165), (.95, .225), (1.14, .290)):
        b.lathe([(R, y - .020), (R + .014, y - .018), (R + .014, y + .018), (R, y + .020), (R - .006, y)], 14, tint=(.76, .73, .71), crease=40)
    b.lathe([(0, .765), (.16, .78)], 10, tint=(.4, .38, .38), flip=True)
    for i in range(9):
        a = i * 2.4
        q = .16 * (i / 9) ** .5
        b.stone((np.cos(a) * q, .90 + .10 * r.random(), np.sin(a) * q), (.16, .13, .14), 'bark', 9, (.22, .18, .17), soft=.2)
    for i in range(6):
        a = 1.05 * i + .3
        d = V3(np.cos(a), 0, np.sin(a))
        b.log(d * .20 + V3(0, .96, 0), d * -.06 + V3(0, 1.30 + .05 * r.random(), 0), .034, .026, 6, 1, tint=(.34, .27, .24), cut=(.26, .20, .17))
    b.meta['flame'] = [0, 1.10, 0]
    b.col(0, .62, 0, .28, .62, .28)


@prop()
def orc_banner(b, r):
    """A lashed post with ox horns and a red rag daubed with a black axe."""
    H = 2.95
    b.log((0, -.10, 0), (.03, H, 0), .062, .048, 8, 4, 'wood_aged', tint=(.66, .56, .48), bend=.018)
    b.log((-.62, H - .42, .05), (.64, H - .36, .05), .036, .030, 7, 3, 'wood_aged', tint=(.70, .60, .50), bend=.014)
    rope_wrap(b, (.02, H - .39, .02), (0, 1, 0), .15, .13, 5, .012)
    for s in (-1, 1):
        q = [V3(.03 + s * (.04 + .30 * np.sin(k * 1.5)), H - .06 + .06 * np.sin(k * 1.5) + .34 * k ** 2.2, .02 - .05 * k) for k in np.linspace(0, 1, 8)]
        b.tube(q, list(np.linspace(.050, .006, 8)), 8, 'canvas', (1, .93, .78))
    b.stone((.03, H - .04, .02), (.17, .15, .17), 'canvas', 13, (.92, .85, .70), soft=.7)
    hem = r.uniform(-.16, .10, 14)
    def rag(u, v):
        x = (u - .5) * 1.06
        y = H - .40 - v * (1.36 + np.interp(u * 13, range(14), hem) * v)
        return x * (1 - .10 * v), y, .075 + .035 * np.sin(6.2 * u + 1.0) * v + .020 * np.sin(13 * u + 3 * v)
    b.cloth(rag, 13, 9, 1.06, 1.4, 'canvas', (.60, .085, .06), thick=.012, tintfn=lambda u, v: V3(1, 1, 1) * (1 - .45 * v ** 2) * (.86 + .14 * np.cos(6.2 * u + 1.0)))
    for x in (-.46, -.15, .17, .48):
        b.tube([(x, H - .33, .05), (x, H - .37, .10), (x, H - .42, .085)], .010, 4, 'rope')
    ink = (.05, .035, .035)
    def daub(poly):
        n = len(poly)
        P = np.array([(x, y, rag(np.clip(x / 1.06 + .5, 0, 1), np.clip((H - .40 - y) / 1.36, 0, 1))[2] + .0125) for x, y in poly])
        c = P.mean(0)
        b.add('canvas', np.vstack([P, c]), [(i, (i + 1) % n, n) for i in range(n)], np.vstack([P, c])[:, :2] + r.random(2), np.tile(V3(0, 0, 1), (n + 1, 1)), ink)
    y0 = H - 1.02
    daub([(-.026, y0 - .42), (.022, y0 - .43), (.030, y0), (.020, y0 + .34), (-.024, y0 + .33), (-.030, y0)])
    for s in (-1, 1):
        daub([(s * x, y) for x, y in (((.02, y0 + .10), (.14, y0 + .02), (.25, y0 - .06), (.30, y0 + .10), (.30, y0 + .22), (.24, y0 + .36), (.13, y0 + .28), (.02, y0 + .22)))][::s])
    b.col(0, .9, 0, .10, .9, .10)
