"""Kit A: abandoned mine props."""
from common import *


def footing(b, x, z=0, s=.55):
    b.stone((x, .05, z), (s, .26, s * .9), 'rock', 12, (.9, .9, .9), flatbase=False)


def timber_set(b, W, H, t, lag=True, tint=MID, depth=1.3, posts='hewn'):
    """Two battered posts, cap, corbel blocks, knees and lagging boards around a clear W x H opening."""
    r = b.r
    xb, xt = W / 2 + t / 2 + .13, W / 2 + t / 2 + .03
    top = H + .28
    b.meta['opening'] = dict(c=[0, H / 2, 0], h=[W / 2, H / 2])
    for s in (-1, 1):
        if posts == 'hewn':
            b.beam((s * xb, -.10, 0), (s * xt, top, 0), t, t * 1.02, seg=5, tint=tint, bend=.03, ends=('none', 'cut'), roll=r.uniform(-2, 2))
        else:
            b.log((s * xb, -.10, 0), (s * xt, top, 0), t * .56, t * .50, 8, 5, tint=tint, bend=.008)
        footing(b, s * (xb + .02), r.uniform(-.05, .05), t * 1.9)
        b.beam((s * (xt + .02), top - .46, 0), (s * (xt - .84), top + .22, 0), t * .52, t * .48, seg=2, tint=DARK, ends='none', bev=.02)
        b.beam((s * (xt + .10), top + .02, 0), (s * (xt - .50), top + .10, 0), t * .95, .12, seg=1, tint=DARK, ends='cut', up=(0, 1, 0), bend=0)
    cy = top + .10 + t * .52
    b.beam((-xt - .48, cy + r.uniform(-.02, .02), 0), (xt + .52, cy + r.uniform(-.02, .02), 0), t * 1.02, t * 1.1, seg=6, tint=tint, bend=.035, sag=.03)
    for s in (-1, 1):
        ax = V3(s * (xb - xt), -(top + .1), 0)
        b.strap((s * (xt + .008), top - .16, 0), ax, t * 1.05, t * 1.05, .075, .011, bolts=1) if posts == 'hewn' else rope_wrap(b, (s * (xt + .01), top - .30, 0), ax, t * 1.1, t * 1.1, 4, .017)
        b.plate((s * xt, top + .10, t * .56), (0, 0, 1), .085, .50, .012, nails=False)
        for q in (-.17, .0, .17):
            b.bolt((s * xt, top + .10 + q, t * .56 + .012), (0, 0, 1), .022, .014)
        b.plate((s * xt, top + .10, -t * .56), (0, 0, -1), .085, .50, .012, nails=False)
    if lag:
        n = int(round(2 * xt / .52))
        for i in range(n):
            x = -xt + .12 + (2 * xt - .24) * (i + r.uniform(.35, .65)) / n
            y = cy + t * .60 + .02
            z0, z1 = -depth / 2 * r.uniform(.75, 1.05), depth / 2 * r.uniform(.75, 1.05)
            b.plank((x + r.uniform(-.05, .05), y + r.uniform(-.0, .03), z0), (x + r.uniform(-.05, .05), y + r.uniform(0, .03), z1), r.uniform(.30, .44), .065, ends=('broken' if r.random() < .3 else 'flat', 'flat'), tint=(.62, .60, .58), seg=2)
        for s in (-1, 1):                                # wall lagging wedged behind the posts
            k = int(H / .62)
            for i in range(k):
                if r.random() < .22:
                    continue
                y = .34 + (H - .3) * i / k + r.uniform(-.06, .06)
                xx = s * (np.interp(y, [0, top], [xb, xt]) + t / 2 + .035)
                b.plank((xx, y, -depth * .5 * r.uniform(.72, 1)), (xx, y + r.uniform(-.06, .06), depth * .5 * r.uniform(.72, 1)), r.uniform(.24, .38), .055, up=(s, 0, 0), ends=('broken' if r.random() < .35 else 'flat', 'flat'), tint=(.62, .60, .58), seg=1)
        b.block((xt - .45, top + .02 - .20, t * .62), (.05, .20, .05), 'iron_worn', 1, bev=.008, tint=(.8, .77, .75), rough=.2)
    return xt, top, cy


def frame_cols(b, W, H, t):
    for s in (-1, 1):
        b.col(s * (W / 2 + t / 2 + .08), H / 2 + .15, 0, t / 2 + .04, H / 2 + .15, t / 2 + .02)
    b.col(0, H + .28 + t * .6, 0, W / 2 + t + .5, t * .75, t / 2 + .05)


@prop()
def timber_frame_a(b, r):
    timber_set(b, 3.6, 3.2, .38)
    frame_cols(b, 3.6, 3.2, .38)


@prop()
def timber_frame_b(b, r):
    xt, top, cy = timber_set(b, 3.6, 3.2, .38, lag=False, posts='log', tint=(.92, .88, .84))
    b.log((-xt - .35, cy + .30, .06), (xt + .42, cy + .33, .02), .13, .12, 7, 4, tint=(.85, .82, .80))
    for s in (-1, 1):
        rope_wrap(b, (s * (xt - .02), cy + .14, 0), (1, 0, 0), .34, .60, 4, .016)
    for i in range(4):                                   # side lagging jammed behind one post
        y = .45 + i * .62 + r.uniform(-.08, .08)
        b.plank((xt + .24, y, -.62), (xt + .22, y + r.uniform(-.09, .09), .60), .24, .045, up=(1, 0, 0), ends=('broken' if i % 2 else 'flat', 'flat'), tint=(.7, .66, .62))
    b.beam((-xt - .10, .16, .02), (-xt - .02, 1.05, .30), .13, .13, seg=2, tint=DARK)
    frame_cols(b, 3.6, 3.2, .38)


@prop()
def timber_frame_broken(b, r):
    t = .30
    xb, xt = 2.08, 1.98
    b.beam((-xb, -.1, 0), (-xt, 3.48, 0), t, t, seg=5, bend=.05, ends=('none', 'cut'))
    footing(b, -xb, 0, .56)
    b.beam((xb, -.1, 0), (xb - .05, 1.55, .05), t, t, seg=3, bend=.02, ends=('none', 'broken'))
    footing(b, xb, 0, .56)
    b.beam((-xt - .5, 3.62, .02), (.35, 3.30, .02), t, t * 1.1, seg=4, bend=.02, ends=('cut', 'broken'))
    b.beam((.62, .16, .34), (2.72, 1.70, -.22), t, t * 1.05, seg=4, bend=.03, ends=('broken', 'cut'))
    b.beam((-xt - .02, 2.92, .02), (-xt + .56, 3.42, .02), .16, .15, seg=2, tint=DARK, ends='flat')
    b.strap((-xt - .005, 3.18, 0), (.03, 1, 0), t * 1.05, t * 1.05, .075, bolts=1)
    b.beam((2.0, .10, .62), (1.35, .10, 2.05), .28, .28, seg=3, ends=('broken', 'cut'), tint=DARK)
    for i in range(5):
        x, z, a = r.uniform(-.9, 1.7), r.uniform(-.7, .8), r.uniform(0, np.pi)
        L = r.uniform(.5, .95)
        b.plank((x - np.cos(a) * L / 2, .03 + i * .012, z - np.sin(a) * L / 2), (x + np.cos(a) * L / 2, .06 + r.uniform(0, .16), z + np.sin(a) * L / 2), r.uniform(.2, .3), .045, ends=('broken', 'flat'), tint=(.7, .66, .62))
    b.plank((-1.55, 3.92, -.5), (-1.45, 3.86, .55), .3, .05, tint=(.7, .66, .62))
    b.plank((-.75, 3.74, -.45), (-.7, 3.42, .62), .28, .05, ends=('flat', 'broken'), tint=(.7, .66, .62))
    for i in range(7):
        s = r.uniform(.16, .42)
        b.stone((r.uniform(.3, 1.9), s * .26, r.uniform(-.7, .8)), (s, s * .75, s * .9), 'rock', 11, (.85, .85, .85))
    b.col(-2.03, 1.75, 0, .19, 1.75, .17)
    b.col(2.06, .8, 0, .2, .8, .18)
    b.col(1.72, .55, .05, .85, .55, .24, 0)
    b.col(1.68, .12, 1.33, .15, .13, .78, -24)
    b.col(-.9, 3.5, 0, 1.5, .28, .2)


@prop()
def timber_frame_large(b, r):
    W, H, t = 6.0, 5.0, .54
    xt, top, cy = timber_set(b, W, H, t, depth=1.7)
    for s in (-1, 1):                                    # doubled inner stiffener and long strut above the opening
        b.beam((s * (xt + .02), .0, .37), (s * (xt - .02), top + .02, .33), .24, .24, seg=4, tint=DARK, ends=('none', 'cut'))
        b.beam((s * (xt - .1), H - .02 + .02, -.02), (s * (xt - 1.25), cy - .10, -.02), .24, .22, seg=2, tint=DARK, ends='flat')
        b.strap((s * (xt + .09), 1.55, .0), (s * -.02, 1, 0), t * 1.06, t * 1.06, .09, .013, bolts=1)
    b.beam((-xt * .62, cy + t * .60 + .16, 0), (xt * .62, cy + t * .60 + .16, 0), .30, .26, seg=3, tint=DARK)
    frame_cols(b, W, H, t)


@prop()
def timber_post(b, r):
    b.beam((0, 0, 0), (0, 4, 0), .30, .30, seg=6, bend=.03)
    b.strap((0, .22, 0), (0, 1, 0), .305, .305, .08, bolts=1)
    b.strap((0, 3.74, 0), (0, 1, 0), .305, .305, .08, bolts=1)
    b.col(0, 2, 0, .16, 2, .16)


@prop(ground=False)
def timber_beam(b, r):
    b.beam((-2, .15, 0), (2, .15, 0), .30, .30, seg=6, bend=.03)
    b.col(0, .15, 0, 2, .16, .16, walk=True)


def deck(b, W, z0, z1, n, skip=(), snap=(), y=0, tint=(.86, .82, .78), nails=(-.95, 0, .95), thick=.05):
    r = b.r
    step = (z1 - z0) / n
    for i in range(n):
        z = z0 + step * (i + .5)
        if i in skip:
            continue
        a, c = -W / 2 + r.uniform(-.05, .06), W / 2 + r.uniform(-.06, .05)
        dy = r.uniform(-.006, .002)
        if i in snap:
            m = r.uniform(-.35, .35)
            b.plank((a, y - thick / 2 + dy, z), (m - .05, y - thick / 2 - r.uniform(.03, .14), z), step - .014, thick, ends=('flat', 'broken'), tint=tint, seg=2)
            if r.random() < .6:
                b.plank((c, y - thick / 2 + dy, z), (m + .30, y - thick / 2 - r.uniform(.03, .14), z), step - .014, thick, ends=('flat', 'broken'), tint=tint, seg=2)
        else:
            b.plank((a, y - thick / 2 + dy, z), (c, y - thick / 2 + dy + r.uniform(-.004, .003), z), step - r.uniform(.010, .018), thick, tint=tint, seg=2, bend=.006, rough=.5)
        for x in nails:
            if i in snap and abs(x) < .4:
                continue
            for q in (-.26, .26):
                b.nail((x + r.uniform(-.012, .012), y + dy, z + q * step), (0, 1, 0), .011)


@prop(ground=False)
def plank_walkway(b, r):
    deck(b, 2.4, -1, 1, 9)
    for x in (-.95, 0, .95):
        b.beam((x, -.10, -1), (x, -.10, 1), .15, .10, seg=2, tint=DARK, ends='flat', bend=.004)
    b.col(0, -.075, 0, 1.2, .075, 1, walk=True)


@prop(ground=False)
def plank_walkway_broken(b, r):
    deck(b, 2.4, -1, 1, 9, skip=(5,), snap=(3, 4, 6))
    b.beam((-.95, -.10, -1), (-.95, -.10, 1), .15, .10, seg=2, tint=DARK, ends='flat', bend=.004)
    b.beam((0, -.10, -1), (0, -.13, -.12), .15, .10, seg=2, tint=DARK, ends=('flat', 'broken'), bend=.004)
    b.beam((0, -.10, 1), (0, -.13, .50), .15, .10, seg=1, tint=DARK, ends=('flat', 'broken'), bend=.004)
    b.beam((.95, -.10, -1), (.95, -.10, 1), .15, .10, seg=2, tint=DARK, ends='flat', bend=.004)
    b.plank((.42, -.10, .22), (.60, -.92, .30), .2, .05, ends=('flat', 'broken'), tint=(.8, .76, .7), seg=2)
    b.col(0, -.075, -.66, 1.2, .075, .34, walk=True)
    b.col(0, -.075, .77, 1.2, .075, .23, walk=True)
    b.col(-.98, -.075, .1, .22, .075, .45, walk=True)
    b.col(.98, -.075, .1, .22, .075, .45, walk=True)


@prop(ground=False)
def trestle(b, r):
    b.beam((-1.32, -.15, 0), (1.32, -.15, 0), .30, .30, seg=4, bend=.015)
    for s in (-1, 1):
        b.beam((s * 1.22, -3.05, 0), (s * .92, -.29, 0), .24, .24, seg=4, ends=('flat', 'none'), bend=.03)
        b.strap((s * .95, -.44, 0), (-s * .108, 1, 0), .25, .25, .07, bolts=1)
        b.plate((s * .93, -.30, .152), (0, 0, 1), .08, .36, .012)
        b.plate((s * .93, -.30, -.152), (0, 0, -1), .08, .36, .012)
    b.beam((0, -3.05, 0), (0, -.29, 0), .22, .22, seg=4, ends=('flat', 'none'), tint=DARK, bend=.03)
    b.beam((-1.18, -2.55, .165), (1.02, -.62, .150), .20, .07, seg=3, tint=(.86, .80, .72), up=(0, 0, 1), bev=.012)
    b.beam((1.18, -2.60, -.165), (-1.02, -.66, -.150), .20, .07, seg=3, tint=(.86, .80, .72), up=(0, 0, 1), bev=.012)
    b.beam((-1.30, -1.66, .165), (1.30, -1.62, .165), .18, .07, seg=3, tint=MID, up=(0, 0, 1), bev=.012)
    for x, y, z in ((-1.1, -1.65, .205), (1.1, -1.63, .205), (0, -1.64, .205), (.0, -1.52, .195), (-.0, -1.52, -.21)):
        b.bolt((x, y, z), (0, 0, np.sign(z)), .026, .018)
    b.beam((-1.45, -2.95, 0), (1.45, -2.95, 0), .30, .14, seg=3, tint=DARK)
    b.col(0, -.15, 0, 1.3, .15, .15, walk=True)
    for s in (-1, 0, 1):
        b.col(s * 1.07, -1.65, 0, .16 if s else .11, 1.36, .13)


def track(b, z0, z1, n):
    r = b.r
    step = (z1 - z0) / n
    for i in range(n):
        z = z0 + step * (i + .5)
        b.beam((-.64 + r.uniform(-.04, .04), .045, z + r.uniform(-.02, .02)), (.64 + r.uniform(-.04, .04), .045, z + r.uniform(-.02, .02)), .17, .115, seg=2, tint=(.70, .66, .62), bev=.02)
        for s in (-1, 1):
            b.plate((s * .4, .1025, z), (0, 1, 0), .15, .11, .006, up=(0, 0, 1), nails=False, tint=(.7, .66, .62))
            for q in (-.058, .058):
                b.nail((s * .4 + q, .1075, z + q * .5), (0, 1, 0), .017)
    for s in (-1, 1):
        extrude(b, RAIL, (s * .4, .105, z0), (s * .4, .105, z1), tint=(1, .97, .94))


@prop()
def rail_straight(b, r):
    track(b, -1, 1, 4)
    b.meta['railTop'] = .183
    b.meta['gauge'] = .8
    b.col(0, .05, 0, .65, .05, 1, walk=True)


@prop()
def rail_end(b, r):
    track(b, -1, .25, 2)
    for s in (-1, 1):
        b.beam((s * .42, -.05, .52), (s * .42, 1.0, .36), .22, .22, seg=2, ends=('none', 'cut'))
        b.beam((s * .42, .02, 1.12), (s * .42, .74, .50), .16, .16, seg=2, tint=DARK, ends='flat')
        b.strap((s * .42, .86, .38), (0, 1, -.15), .225, .225, .06, bolts=0)
        b.block((s * .42, .60, .205), (.24, .20, .10), 'iron_worn', 0, bev=.02, tint=(.8, .76, .74), rough=.5)
    b.beam((-.86, .60, .32), (.86, .60, .32), .20, .26, seg=3)
    b.beam((-.62, .06, .98), (.62, .06, .98), .18, .14, seg=2, tint=DARK)
    for x in (-.42, .42):
        for y in (.52, .68):
            b.bolt((x * .72, y, .215), (0, 0, -1), .024, .016)
    b.meta['trackFrom'] = '-Z'
    b.col(0, .5, .45, .85, .52, .28)
    b.col(0, .3, .9, .6, .3, .25)
    b.col(0, .05, -.4, .65, .05, .6, walk=True)


def cart(b, full):
    r = b.r
    # chassis
    for s in (-1, 1):
        b.beam((s * .27, .335, -.80), (s * .27, .335, .80), .11, .11, seg=1, tint=DARK, bend=0)
        for z in (-.42, .42):
            with b.at(s * .4, .16, z, ry=0 if s < 0 else 180):
                iron_wheel(b, .16, .075, flange=.026)
            b.block((s * .275, .20, z), (.07, .20, .16), 'iron_worn', 1, bev=.012, tint=(.75, .7, .68), rough=.3)
    for z in (-.42, .42):
        b.tube([(-.43, .16, z), (.43, .16, z)], .022, 6, tint=(.8, .77, .74))
    for z in (-.80, .80):
        b.block((0, .335, z), (.78, .13, .10), 'wood_aged', 0, bev=.02, tint=DARK)
        b.block((0, .335, z + np.sign(z) * .065), (.18, .12, .05), 'iron_worn', 0, bev=.012, tint=(.8, .76, .74), rough=.3)
        a = np.linspace(0, 2 * np.pi, 7, endpoint=False)
        b.tube(np.stack([np.cos(a) * .045, .30 + np.sin(a) * .045, z + np.sign(z) * .12 + a * 0], -1), .010, 4, closed=True)
    # tub: flared plank walls with iron angles
    y0, y1 = .41, 1.08
    w0, w1, l0, l1 = .39, .50, .58, .72
    b.block((0, y0, 0), (w0 * 2, .06, l0 * 2), 'wood_planks', 2, bev=.01, tint=DARK, rough=.3)
    n = 3
    for s in (-1, 1):
        for i in range(n):
            t = (i + .5) / n
            y = y0 + (y1 - y0) * t
            hh = (y1 - y0) / n / np.cos(np.arctan((w1 - w0) / (y1 - y0))) - .010
            w, l = w0 + (w1 - w0) * t, l0 + (l1 - l0) * t
            b.plank((s * w, y, -l - .02), (s * w, y, l + .02), .045, hh, up=(s * (w1 - w0), y1 - y0, 0), tint=(.88, .80, .72), seg=2, bend=.004)
            b.plank((-w, y, s * l), (w, y, s * l), .045, hh, up=(0, y1 - y0, s * (l1 - l0)), tint=(.80, .73, .66), seg=1, bend=0)
    for sx in (-1, 1):
        for sz in (-1, 1):                               # corner angles
            p0, p1 = V3(sx * w0, y0 - .03, sz * l0), V3(sx * w1, y1 + .015, sz * l1)
            q = p1 - p0
            for face, off, wid in ((V3(sx, 0, 0), V3(sx * .032, 0, -sz * .035), .10), (V3(0, 0, sz), V3(-sx * .035, 0, sz * .032), .10)):
                b.plate((p0 + p1) / 2 + off, face, wid, np.linalg.norm(q), .010, up=unit(q), nails=False)
                for t in (.14, .5, .86):
                    b.nail(p0 + q * t + off + face * .010, face, .015)
        for z in (-.28, .28):                            # vertical side straps
            c = V3(sx * ((w0 + w1) / 2 + .026), (y0 + y1) / 2, z)
            b.plate(c, (sx, -.16, 0), .07, y1 - y0 + .06, .010, up=unit(V3(sx * (w1 - w0), y1 - y0, 0)), nails=False)
            for t in (-.27, 0, .27):
                b.nail(c + unit(V3(sx * (w1 - w0), y1 - y0, 0)) * t + V3(sx * .010, 0, 0), (sx, 0, 0), .015)
    for s in (-1, 1):                                    # rolled iron rim
        b.tube([(s * w1, y1 + .02, -l1 - .02), (s * w1, y1 + .012, 0), (s * w1, y1 + .02, l1 + .02)], .026, 6, tint=(.92, .88, .85))
        b.tube([(-w1 - .02, y1 + .02, s * l1), (w1 + .02, y1 + .02, s * l1)], .026, 6, tint=(.92, .88, .85))
    if full:
        b.stone((0, y1 - .16, 0), (w1 * 2.0, .40, l1 * 2.02), 'rock', 22, (.55, .54, .55), yaw=0)
        for i in range(15):
            a, q = r.random() * 6.28, r.uniform(.15, .95) ** .7
            s = r.uniform(.16, .32)
            m = 'iron_worn' if i in (3, 8, 12) else 'rock'
            b.stone((np.cos(a) * q * w1 * .72, y1 + .07 + .13 * (1 - q) + r.uniform(-.03, .03), np.sin(a) * q * l1 * .78), (s, s * .8, s * .9), m, 11, (.8, .78, .78) if m == 'rock' else (1, .80, .66))
    b.meta['note'] = 'wheels touch y=0; add rail_straight.railTop (0.183) when standing on rails'
    b.col(0, .58, 0, .54, .55, .86, walk=full)


@prop()
def minecart(b, r):
    cart(b, False)


@prop()
def minecart_full(b, r):
    cart(b, True)


@prop(ground=False)
def hanging_lamp(b, r):
    b.lathe([(.055, 0), (.055, -.012), (.02, -.03), (0, -.03)][::-1], 6, tint=(.8, .76, .74))
    b.chain((0, -.03, 0), (0, -.80, 0), .092, .0085, 3)
    with b.at(0, -.78, 0):
        lamp(b, 1.0)
    b.meta['light'] = [0, -1.05, 0]


@prop(ground=False)
def wall_lamp(b, r):
    b.plank((0, -.26, .025), (0, .24, .025), .17, .05, tint=DARK, up=(0, 0, 1))
    b.plate((0, .03, .05), (0, 0, 1), .10, .34, .012)
    b.tube([(0, .13, .06), (0, .185, .20), (0, .185, .36), (0, .155, .42), (0, .175, .455)], [.014, .014, .013, .012, .007], 5, tint=(.85, .82, .8))
    b.tube([(0, -.08, .06), (0, .02, .17), (0, .165, .27)], .011, 4, tint=(.8, .77, .75))
    with b.at(0, .165, .41):
        lamp(b, .92)
    b.meta['light'] = [0, -.09, .41]
    b.meta['mount'] = 'wall plane is z=0, lamp hangs towards +Z'


@prop()
def crate_a(b, r):
    w, h, d = .92, .80, .92
    crate_box(b, w, h, d)
    for ry in (0, 180):
        with b.at(ry=ry):
            b.beam((-.34, .08, .472), (.34, .74, .472), .10, .028, up=(0, 0, 1), seg=1, bev=.008, tint=(.86, .78, .68), bend=0, ends='flat')
    b.col(0, .43, 0, .48, .43, .48, walk=True)


@prop()
def crate_b(b, r):
    w, h, d = 1.15, .52, .66
    crate_box(b, w, h, d, 3, (.78, .74, .70))
    for x in (-.28, .28):
        b.strap((x, h / 2 + .02, 0), (1, 0, 0), d + .03, h + .09, .06, .007, bev=.012, bolts=1)
    for s in (-1, 1):
        b.tube([(s * .605, .34, -.13), (s * .66, .27, -.10), (s * .675, .235, 0), (s * .66, .27, .10), (s * .605, .34, .13)], .014, 5, 'rope')
        for z in (-.13, .13):
            b.bolt((s * .60, .34, z), (s, 0, 0), .026, .02)
    b.block((0, .44, .37), (.14, .16, .03), 'iron_worn', 1, bev=.01, tint=(.85, .8, .78), rough=.3)
    b.col(0, .30, 0, .61, .30, .37, walk=True)


@prop()
def crate_broken(b, r):
    w, h, d = .92, .80, .92
    crate_box(b, w, h, d, lid=False, missing=(3, 4, 8))
    b.plank((-.44, .52, .47), (.06, .60, .62), .17, .028, up=(0, .2, 1), ends=('flat', 'broken'), tint=(.92, .84, .74))
    b.plank((.42, .40, .70), (.50, .02, 1.02), .18, .028, ends=('broken', 'flat'), tint=(.92, .84, .74))
    b.plank((-.55, .02, .75), (.15, .03, .98), .18, .028, ends=('flat', 'broken'), tint=(.92, .84, .74))
    b.plank((-.30, .80, -.42), (.40, .86, .30), .19, .03, ends=('flat', 'broken'), tint=(.92, .84, .74))
    b.plank((.62, .018, -.3), (.86, .02, .38), .17, .028, ends=('broken', 'flat'), tint=(.92, .84, .74))
    b.stone((0, .14, 0), (.82, .46, .82), 'straw', 16, (.8, .76, .7), soft=.85, yaw=0)
    b.stone((.12, .10, .52), (.55, .20, .5), 'straw', 12, (.9, .86, .8), soft=.85)
    b.col(0, .4, 0, .47, .4, .47)


@prop()
def barrel(b, r):
    stave_barrel(b)
    with b.at(0, .46, .352, rx=90):
        b.lathe([(.030, 0), (.026, .035), (0, .038)], 7, 'wood_aged', WARM)
    b.col(0, .46, 0, .31, .46, .31, walk=True)


@prop()
def barrel_broken(b, r):
    stave_barrel(b, missing=(2, 3, 4, 9), lid=False, hoops=(.06, .30), lean=((1, 5, 6, 8, 10), .10))
    with b.at(.26, .05, .55, rx=82, rz=14):
        b.lathe([(.352, -.021), (.362, -.018), (.362, .018), (.352, .021)], 14, tint=(.82, .7, .62))
        b.lathe([(.350, -.021), (.350, .021)], 14, tint=(.5, .45, .42), flip=True)
    b.plank((-.42, .02, .35), (-.1, .03, 1.0), .12, .03, ends=('flat', 'broken'), tint=MID, mat='wood_aged', board=False)
    b.plank((.30, .02, .62), (.72, .03, .02), .12, .03, ends=('broken', 'flat'), tint=MID, mat='wood_aged', board=False)
    th = np.linspace(0, 2 * np.pi, 14, endpoint=False)
    b.lathe([(.30, .02), (0, .03)], 14, 'wood_planks', DARK)
    b.col(0, .4, 0, .33, .4, .33)


@prop()
def sack_pile(b, r):
    for x, y, z, ry, rz, t in ((-.32, 0, .05, 8, 0, .95), (.30, 0, -.04, 187, 0, .82), (-.05, 0, .48, -24, 0, .90), (0, .27, .02, 96, 0, 1.0), (.36, .02, .42, 48, 0, .78)):
        with b.at(x, y, z, ry=ry, rz=rz):
            sack(b, r.uniform(.60, .68), r.uniform(.30, .35), r.uniform(.42, .48), (t * .86, t * .80, t * .70))
    b.col(0, .16, .15, .62, .16, .48, walk=True)
    b.col(0, .44, .02, .3, .14, .3, walk=True)


@prop()
def tool_rack(b, r):
    for s in (-1, 1):
        b.beam((s * .86, 0, -.06), (s * .86, 1.55, -.06), .12, .12, seg=2, tint=MID)
        b.beam((s * .86, .06, -.20), (s * .86, .06, .34), .12, .11, seg=1, tint=DARK)
        b.beam((s * .86, .10, .28), (s * .86, .62, -.02), .07, .07, seg=1, tint=DARK, ends='flat', bev=.012)
    b.beam((-.98, 1.36, -.04), (.98, 1.38, -.04), .10, .13, seg=3, tint=MID)
    b.beam((-.92, .44, -.02), (.92, .43, -.02), .08, .12, seg=2, tint=DARK)
    for x in (-.70, -.48, -.12, .10, .40, .62):
        b.tube([(x, 1.37, .0), (x, 1.38, .08), (x, 1.42, .11)], .012, 4, tint=(.8, .78, .75))
    with b.at(-.59, .12, .09, rx=-3.5, rz=1):
        pick(b, 1.28)
    with b.at(-.01, .06, .13, rx=-4):
        shovel_(b, 1.44)
    with b.at(.51, .06, .14, rx=-4.5, rz=-2):
        shovel_(b, 1.36)
    with b.at(.76, 1.33, .06, rz=180):
        hammer(b, .42, .15)
    b.col(0, .75, .05, .98, .75, .24)


@prop()
def pickaxe(b, r):
    with b.at(-.46, .03, 0, rz=-90, ry=0):               # haft along X, head flat on the ground
        with b.at(ry=90):
            pick(b, .92)


@prop()
def shovel(b, r):
    with b.at(-.58, .028, 0, rz=-90):
        with b.at(ry=90):
            shovel_(b, 1.18)


@prop()
def rope_coil(b, r):
    for k, (R, y) in enumerate(((.30, .028), (.255, .030), (.285, .078), (.245, .082), (.268, .128))):
        a = np.linspace(0, 2 * np.pi, 16, endpoint=False) + k
        rr = R * (1 + .04 * np.sin(2 * a + k) + r.normal(0, .010, 16))
        b.tube(np.stack([np.cos(a) * rr, y + r.normal(0, .004, 16), np.sin(a) * rr], -1), .026, 6, 'rope', closed=True)
    b.tube([(.24, .15, .04), (.31, .13, .20), (.40, .04, .32), (.50, .027, .36), (.62, .027, .28)], .024, 6, 'rope')
    b.tube([(.20, .10, -.2), (.28, .16, -.14), (.31, .15, 0), (.24, .06, .02)], .02, 5, 'rope')


@prop()
def bucket(b, r):
    bucket_(b)


@prop()
def shelf(b, r):
    W, H, D = 1.6, 1.95, .42
    for s in (-1, 1):
        for z in (-D / 2 + .04, D / 2 - .04):
            b.beam((s * (W / 2 - .04), 0, z), (s * (W / 2 - .04), H + r.uniform(-.03, .05), z), .075, .075, seg=2, bev=.012)
        for y in (.30, 1.0, 1.72):
            b.beam((s * (W / 2 - .04), y - .05, -D / 2 + .02), (s * (W / 2 - .04), y - .05, D / 2 - .02), .05, .06, seg=1, tint=DARK, bev=.01, ends='flat')
    ys = (.30, .84, 1.34, 1.78)
    for k, y in enumerate(ys):
        for i in range(2):
            z = -D / 2 + D * (i + .5) / 2
            b.plank((-W / 2 - .03, y + (.02 if k == 2 else 0), z), (W / 2 + .03, y - (.02 if k == 2 else 0), z), D / 2 - .008, .032, tint=(.86, .80, .74), seg=2, sag=.012)
    b.beam((-W / 2 + .05, .42, -D / 2), (W / 2 - .05, 1.66, -D / 2), .09, .025, up=(0, 0, 1), seg=1, tint=DARK, ends='flat', bev=.006)
    def put(y, x, z=0):
        return b.at(x, y + .018, z + r.uniform(-.04, .04), ry=r.uniform(0, 360))
    for x, rr, h, m, t in ((-.62, .07, .22, 'plaster', (.50, .36, .28)), (-.44, .055, .17, 'plaster', (.40, .48, .46)), (-.28, .075, .20, 'plaster', (.60, .52, .42)), (.46, .06, .24, 'plaster', (.38, .30, .27))):
        with put(1.34, x):
            jar(b, rr, h, m, t)
    for x, rr, h, t in ((-.55, .09, .26, (.44, .33, .27)), (-.30, .08, .20, (.55, .5, .42)), (.60, .10, .28, (.36, .42, .42))):
        with put(.84, x):
            jar(b, rr, h, 'plaster', t)
    with b.at(.18, .86, 0, ry=12):
        b.block((0, .11, 0), (.44, .22, .28), 'wood_planks', 0, bev=.01, tint=(.8, .72, .62), rough=.4)
        b.plate((0, .11, .14), (0, 0, 1), .07, .23, .006, nails=False)
    with b.at(-.32, .32, .0):
        sack(b, .50, .24, .32, (.86, .82, .76))
    with b.at(.42, .32, .02):
        bucket_(b, .28, .14)
    with b.at(.12, 1.41, .05, rz=82, ry=20):
        hammer(b, .36, .13)
    with b.at(-.2, 1.80, .02):
        a = np.linspace(0, 2 * np.pi, 12, endpoint=False)
        for q in (0, .034):
            b.tube(np.stack([np.cos(a) * (.13 - q * .5), a * 0 + .02 + q, np.sin(a) * (.13 - q * .5)], -1), .018, 5, 'rope', closed=True)
    with b.at(.42, 1.80, .0, ry=-10):
        b.block((0, .08, 0), (.34, .16, .24), 'wood_aged', 0, bev=.012, tint=DARK)
    b.col(0, .98, 0, .84, .98, .22)


@prop()
def workbench(b, r):
    W, D, H = 2.1, .85, .86
    for i in range(3):
        z = -D / 2 + D * (i + .5) / 3
        b.beam((-W / 2 + r.uniform(-.03, .03), H - .045, z), (W / 2 + r.uniform(-.03, .03), H - .045, z), D / 3 - .010, .09, seg=3, tint=(.92, .85, .76), bev=.016, bend=.006)
    for sx in (-1, 1):
        for sz in (-1, 1):
            b.beam((sx * (W / 2 - .22), 0, sz * (D / 2 - .06)), (sx * (W / 2 - .28), H - .08, sz * (D / 2 - .13)), .12, .12, seg=2, tint=MID, ends=('cut', 'none'))
        b.beam((sx * (W / 2 - .24), .30, -D / 2 + .08), (sx * (W / 2 - .24), .30, D / 2 - .08), .07, .10, seg=1, tint=DARK, ends='flat')
        b.beam((sx * (W / 2 - .27), H - .14, -D / 2 + .06), (sx * (W / 2 - .27), H - .14, D / 2 - .06), .08, .10, seg=1, tint=DARK, ends='flat')
    for i in range(3):
        z = -.24 + .24 * i
        b.plank((-W / 2 + .12, .37, z), (W / 2 - .14, .37, z), .22, .03, tint=(.7, .66, .62), seg=1)
    # vice
    with b.at(.72, H, .34):
        b.block((0, .06, -.02), (.16, .13, .12), 'iron_worn', 1, bev=.014, tint=(.8, .77, .75), rough=.4)
        b.block((0, .06, .10), (.16, .13, .05), 'iron_worn', 1, bev=.012, tint=(.8, .77, .75), rough=.4)
        b.tube([(0, .02, .05), (0, .02, .26)], .018, 6)
        b.tube([(-.10, .06, .24), (.10, -.02, .24)], .009, 4)
    with b.at(-.30, H + .025, .10, rz=-88, ry=35):
        hammer(b, .38, .13)
    with b.at(-.82, H, -.20):
        jar(b, .06, .16, 'plaster', (.45, .36, .30))
    b.block((-.05, H + .05, -.24), (.40, .09, .20), 'wood_aged', 0, bev=.012, tint=WARM)
    b.lathe([(.05, 0), (.05, .02), (.022, .03), (.020, .11), (0, .115)], 7, 'plaster', (1, .95, .85), c=(-.55, H, -.24))
    b.tube([(.18, H + .012, .10), (.42, H + .012, .02)], .008, 4)
    with b.at(-.45, .385, 0):
        crate_box(b, .46, .24, .34, 2, (.75, .7, .62), lid=False)
        b.stone((0, .10, 0), (.40, .24, .28), 'rock', 12, (.6, .6, .62))
    b.meta['surface'] = .86
    b.col(0, .43, 0, 1.06, .43, .43, walk=True)


@prop()
def ore_pile(b, r):
    b.stone((0, -.06, 0), (1.35, .50, 1.10), 'gravel', 18, (.55, .55, .57), yaw=0, soft=.8)
    n = 38
    for i in range(n):
        a, q = i * 2.4 + r.uniform(-.25, .25), np.sqrt((i + .5) / n)
        s = r.uniform(.24, .44) * (1.12 - .30 * q)
        fe = i in (1, 5, 11, 18, 24, 31)
        t = r.choice([.62, .8, 1.0])
        b.stone((np.cos(a) * q * .93, max(.34 * (1 - q ** 1.8) + .05, s * .26), np.sin(a) * q * .78), (s, s * r.uniform(.65, .95), s * .85), 'iron_worn' if fe else 'rock', 11, (1, .80, .66) if fe else (t, t, t * 1.03), soft=.25)
    b.pebbles(9, (1.0, .85), (.05, .11), 'rock')
    b.col(0, .15, 0, .8, .15, .66, walk=True)


@prop()
def plank_pile(b, r):
    for x in (-.85, .85):
        b.beam((x, .05, -.45), (x, .05, .45), .10, .10, seg=1, tint=DARK)
    y = .10
    for layer, n in enumerate((4, 4, 3, 2)):
        for i in range(n):
            z = (i - (n - 1) / 2) * .235 + r.uniform(-.015, .015)
            a = r.uniform(-.012, .012) + (.06 if layer == 3 else 0) * (i * 2 - 1)
            L = r.uniform(1.12, 1.32)
            o = r.uniform(-.06, .06)
            b.plank((o - L, y + .028, z - a * L), (o + L, y + .028, z + a * L), .215, .052, tint=(.95, .87, .77), seg=2, bend=.012)
        y += .060
    b.col(0, .17, 0, 1.3, .17, .48, walk=True)


@prop()
def barricade(b, r):
    for x in (-1.45, -.05, 1.42):
        b.beam((x, -.05, -.10), (x + r.uniform(-.08, .08), 3.02 + r.uniform(-.1, .05), -.10), .19, .17, seg=3, ends=('none', 'cut'), tint=DARK)
    x = -1.72
    i = 0
    while x < 1.72:                                      # rough vertical boards of mixed width
        w = r.uniform(.20, .34)
        h = 2.72 + r.uniform(-.25, .28)
        lean = r.uniform(-.05, .05)
        b.plank((x + w / 2, r.uniform(-.0, .04), .02 + r.uniform(-.01, .02)), (x + w / 2 + lean, h, .02 + r.uniform(-.01, .02)), w - .018, .05, up=(0, 0, 1), tint=(.76, .71, .66), seg=3, ends=('flat', 'broken' if i % 3 == 0 else 'flat'), bend=.02, mat='wood_planks' if i % 2 else 'wood_aged', board=bool(i % 2))
        x += w
        i += 1
    for (x0, y0, x1, y1, z, w) in ((-1.80, .62, 1.78, .86, .085, .24), (-1.76, 2.18, 1.80, 1.92, .088, .25), (-1.62, .30, 1.45, 2.52, .135, .22), (-1.5, 1.52, 1.72, 1.36, .14, .20)):
        b.plank((x0, y0, z), (x1, y1, z), w, .055, up=(0, 0, 1), tint=(.96, .86, .74), seg=3, bend=.02, ends=('broken', 'flat') if y0 < .5 else 'flat', mat='wood_aged', board=False)
        for t in np.linspace(.07, .93, 6):
            b.nail((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + r.uniform(-.04, .04), z + .028), (0, 0, 1), .017)
    for (y0, y1) in ((.75, .60), (2.1, 2.3)):
        b.plank((-1.74, y0, -.20), (1.74, y1, -.20), .22, .05, up=(0, 0, 1), tint=(.8, .74, .66), seg=2)
    for s in (-1, 1):
        b.beam((s * 1.1, .02, -.95), (s * 1.05, 1.62, -.18), .15, .15, seg=2, tint=DARK)
    b.stone((-1.5, .1, .28), (.42, .30, .34), 'rock', 11, (.8, .8, .8))
    b.stone((1.55, .08, .24), (.34, .24, .3), 'rock', 11, (.8, .8, .8))
    b.col(0, 1.5, 0, 1.8, 1.5, .22)
    b.col(-1.08, .5, -.6, .1, .5, .35)
    b.col(1.08, .5, -.6, .1, .5, .35)


def gate_frame(b, W, H, t=.34):
    """Posts with iron guide channels and a split header the leaf slides up through."""
    x = W / 2 + t / 2 + .04                              # hewn faces wander by up to 3 cm
    for s in (-1, 1):
        for z in (-.24, .24):
            b.beam((s * x, -.05, z), (s * x, H + 1.0, z), t, .28, seg=5, ends=('none', 'cut'), bend=.012)
        b.block((s * (x + t * .32), H / 2 + .45, 0), (t * .4, H + .9, .24), 'wood_aged', 1, tint=DARK)
        b.block((s * (x + .15), .10, 0), (t + .24, .32, .96), 'stone_carved', 2, bev=.05, tint=(.9, .9, .9), rough=.8)
        for y in (.75, H - .45, H + .62):
            b.strap((s * x, y, 0), (0, 1, 0), t + .01, .77, .10, .012, bev=.02, bolts=2, up=(0, 0, 1))
    for z in (-.26, .26):
        b.beam((-x - .50, H + .20, z), (x + .50, H + .20, z), .26, .38, seg=5, tint=MID, bend=.012)
        for s in (-1, 1):
            b.plate((s * x, H + .20, z + np.sign(z) * .135), (0, 0, np.sign(z)), .22, .30, .014)
    b.beam((-x - .30, H + 1.02, 0), (x + .30, H + 1.02, 0), .34, .26, seg=4, tint=MID)
    for s in (-1, 1):                                    # pulley blocks for the lift chains
        with b.at(s * W * .32, H + .80, 0):
            with b.at(rz=-90):
                b.lathe([(.05, -.035), (.12, -.035), (.10, 0), (.12, .035), (.05, .035)], 9, tint=(.85, .82, .8), crease=20)
            b.block((0, .06, 0), (.11, .16, .06), 'iron_worn', 1, bev=.01, tint=(.7, .67, .65), rough=.3)
    for s in (-1, 1):
        b.col(s * (x + .03), H / 2 + .5, 0, t / 2 + .03, H / 2 + .5, .42)
    b.col(0, H + .62, 0, W / 2 + .2, .60, .40)


@prop()
def mine_gate(b, r):
    W, H = 3.4, 3.0
    gate_frame(b, W, H)
    d = b.child('mine_gate_door', (0, 0, 0), kind='slide', axis='y', travel=3.0, collider=dict(c=[0, 1.5, 0], h=[1.7, 1.5, .1]))
    n = 11
    for i in range(n):
        x = (-W / 2 + W * (i + .5) / n) * 1.03
        d.plank((x, .02 + r.uniform(0, .03), 0), (x, H + .05, 0), W * 1.03 / n - .008, .07, up=(0, 0, 1), tint=(.74, .68, .62), seg=1, bend=0, mat='wood_aged', board=False)
    for z in (-1, 1):
        for y in (.32, 1.5, 2.68):
            d.plate((0, y, z * .036), (0, 0, z), W - .02, .16, .016, nails=False)
            for i in range(n):
                d.bolt((-W / 2 + W * (i + .5) / n, y, z * .052), (0, 0, z), .030, .022, sides=4)
        for a, c in ((-1, 1), (1, -1)):
            p0, p1 = V3(a * (W / 2 - .15), .42, z * .036), V3(a * .05, 1.42, z * .036)
            d.plate((p0 + p1) / 2, (0, 0, z), .10, np.linalg.norm(p1 - p0), .012, up=unit(p1 - p0), nails=False)
            p0, p1 = V3(a * (W / 2 - .15), 2.58, z * .036), V3(a * .05, 1.58, z * .036)
            d.plate((p0 + p1) / 2, (0, 0, z), .10, np.linalg.norm(p1 - p0), .012, up=unit(p1 - p0), nails=False)
        with d.at(0, 1.5, z * .054, ry=0 if z > 0 else 180):
            with d.at(rx=90):
                d.lathe([(.24, 0), (.24, .018), (.17, .034), (.07, .034), (.05, .06), (0, .065)], 10, tint=(.9, .87, .85))
    d.beam((-W / 2, .06, 0), (W / 2, .06, 0), .16, .13, seg=1, mat='iron_worn', tint=(.75, .72, .7), rough=.3, bend=0)
    for s in (-1, 1):
        d.chain((s * W * .32, H + .04, 0), (s * W * .32, H + .78, 0), .11, .013, 4)


@prop()
def portcullis(b, r):
    W, H = 3.4, 3.0
    gate_frame(b, W, H)
    d = b.child('portcullis_grate', (0, 0, 0), kind='slide', axis='y', travel=3.0, collider=dict(c=[0, 1.5, 0], h=[1.7, 1.5, .08]))
    n = 9
    for i in range(n):
        x = -W / 2 + .10 + (W - .20) * i / (n - 1)
        d.beam((x, .16, 0), (x, H + .06, 0), .072, .062, seg=1, mat='iron_worn', bev=.010, tint=(.9, .87, .85), rough=.25, bend=0, ends=('none', 'flat'))
        P = np.array([(x - .048, .18, -.042), (x + .048, .18, -.042), (x + .048, .18, .042), (x - .048, .18, .042), (x, 0, 0)])
        d.add('iron_worn', P, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 3), (1, 3, 2)], None, None, (1, .96, .93), flat=True)
    for k, y in enumerate((.42, .98, 1.54, 2.10, 2.66)):
        d.beam((-W / 2 + .02, y, .034), (W / 2 - .02, y, .040), .034, .115, seg=1, mat='iron_worn', bev=.010, tint=(.8, .77, .75), rough=.25, bend=0)
        for i in range(n):
            d.bolt((-W / 2 + .10 + (W - .20) * i / (n - 1), y, .057), (0, 0, 1), .032, .020, sides=5)
    d.beam((-W / 2, H - .02, 0), (W / 2, H - .02, 0), .10, .12, seg=1, mat='iron_worn', tint=(.75, .72, .7), rough=.3, bend=0)
    for s in (-1, 1):
        d.chain((s * W * .32, H + .04, 0), (s * W * .32, H + .78, 0), .11, .013, 4)


@prop(ground=False)
def drawbridge(b, r):
    W, L = 4.0, 6.0
    n = 22
    for i in range(n):
        z = L * (i + .5) / n
        b.plank((-W / 2 + r.uniform(0, .05), -.035, z), (W / 2 - r.uniform(0, .05), -.035, z), L / n - .012, .07, tint=(.86, .80, .73), seg=2, bend=.004, rough=.5)
    for x in (-1.7, -.6, .6, 1.7):
        b.beam((x, -.17, .06), (x, -.17, L - .05), .20, .20, seg=3, tint=DARK, ends='cut', bend=.006)
    for z in (.22, 2.0, 4.0, 5.82):
        b.plate((0, .001, z), (0, 1, 0), W - .06, .13, .010, up=(0, 0, 1), nails=False)
        for x in np.linspace(-1.85, 1.85, 9):
            b.bolt((x, .010, z), (0, 1, 0), .024, .012, sides=5)
    for s in (-1, 1):
        b.beam((s * (W / 2 - .02), .06, .1), (s * (W / 2 - .02), .06, L - .1), .13, .13, seg=3, tint=MID, bend=.004)
        for z in (.22, 4.6):
            b.strap((s * (W / 2 - .02), .06, z), (0, 0, 1), .135, .135, .07, .009, bev=.014)
        with b.at(s * (W / 2 - .02), .17, 4.6):
            a = np.linspace(0, 2 * np.pi, 9, endpoint=False)
            b.tube(np.stack([a * 0, np.cos(a) * .075 + .03, np.sin(a) * .075], -1), .015, 5, closed=True)
        for x in (.6, 1.7):                              # hinge barrels
            b.tube([(s * x - .16, -.05, -.02), (s * x + .16, -.05, -.02)], .055, 8, tint=(.75, .72, .7))
    b.meta['chainAnchors'] = [[-1.98, .2, 4.6], [1.98, .2, 4.6]]
    b.meta['hinge'] = 'rotate the whole node about X at the origin; deck top y=0 when lowered; rx=-85 raises it'
    b.col(0, -.13, L / 2, W / 2, .13, L / 2, walk=True)


@prop()
def winch(b, r):
    for s in (-1, 1):
        x = s * .62
        b.beam((x, .08, -.62), (x, .08, .62), .17, .16, seg=2, tint=DARK)
        b.beam((x, .12, -.44), (x, 1.06, -.03), .13, .14, seg=2, ends='flat')
        b.beam((x, .12, .44), (x, 1.06, .03), .13, .14, seg=2, ends='flat')
        b.block((x, 1.0, 0), (.17, .26, .30), 'wood_aged', 1, bev=.03)
        b.strap((x, 1.02, 0), (0, 1, 0), .172, .302, .07, .010, bolts=1)
    for z in (-.44, .44):
        b.beam((-.74, .20, z), (.74, .20, z), .13, .12, seg=1, tint=DARK)
    b.beam((.36, .14, .46), (.36, .74, .22), .05, .05, seg=1, mat='iron_worn', bev=.01, tint=(.8, .77, .75), rough=.3, bend=0)
    w = b.child('winch_wheel', (0, 1.0, 0), kind='rotate', axis='x')
    with w.at(rz=-90):
        w.lathe([(0, -.50), (.15, -.50), (.15, .50), (0, .50)], 9, 'wood_aged', DARK, wob=.02)
        w.lathe([(0, -.86), (.036, -.86), (.036, .98), (0, .98)], 6, tint=(.8, .77, .75))
        for y in (-.47, .40):
            w.lathe([(.14, y), (.245, y), (.245, y + .055), (.14, y + .055)], 9, 'wood_aged', MID)
    for k in range(9):
        a = np.linspace(0, 2 * np.pi, 9, endpoint=False)
        xx = -.36 + k * .066
        w.tube(np.stack([a * 0 + xx, np.cos(a) * .172, np.sin(a) * .172], -1), .034, 4, 'rope', closed=True)
    with w.at(.86, 0, 0):
        wheel(w, .56, .09, 6, .085, rim=.085, sides=16)
        for k in range(6):
            a = 2 * np.pi * (k + .5) / 6
            p = V3(0, np.sin(a), np.cos(a))
            w.beam(p * .54, p * .70, .042, .042, seg=1, bev=.012, tint=WARM, up=(1, 0, 0))
    b.col(0, .56, 0, .72, .56, .55)
    b.col(.86, 1.0, 0, .08, .68, .68)


@prop()
def lever(b, r):
    b.block((0, .035, 0), (.62, .13, .90), 'stone_carved', 2, bev=.035, tint=(.86, .86, .86), rough=1.2)
    for s in (-1, 1):
        b.beam((s * .13, .10, -.34), (s * .13, .10, .34), .13, .15, seg=1, tint=MID)
        P = []                                           # iron quadrant plates
        a = np.linspace(-.95, .95, 7)
        arc = [(np.sin(q) * .30, .20 + np.cos(q) * .30) for q in a]
        ring = [(-.22, .14), *arc, (.22, .14)]
        for z, y in ring:
            P.append((s * .052, y, z))
        P = np.array(P)
        m = len(P)
        P2 = np.vstack([P, P + [s * .018, 0, 0]])
        T = [(0, i, i + 1) for i in range(1, m - 1)]
        T = [t if s < 0 else t[::-1] for t in T]
        T2 = [(a + m, c + m, b_ + m) for a, b_, c in T]
        rim = [q for i in range(m) for q in ((i, (i + 1) % m, (i + 1) % m + m), (i, (i + 1) % m + m, i + m))]
        rim = [t if s < 0 else t[::-1] for t in rim]
        b.add('iron_worn', P2, [t[::-1] for t in rim] + T + T2, None, None, (.85, .82, .8), flat=True)
        for q in a[::2]:
            b.bolt((s * .070, .20 + np.cos(q) * .265, np.sin(q) * .265), (s, 0, 0), .016, .012, sides=5)
    b.beam((-.20, .20, -.31), (.20, .20, -.31), .10, .10, seg=1, tint=DARK)
    b.beam((-.20, .20, .31), (.20, .20, .31), .10, .10, seg=1, tint=DARK)
    b.tube([(-.11, .20, 0), (.11, .20, 0)], .032, 7, tint=(.8, .78, .75))
    h = b.child('lever_handle', (0, .20, 0), kind='rotate', axis='x', range=[-40, 40])
    h.beam((0, -.02, 0), (0, .78, 0), .055, .045, seg=1, mat='iron_worn', bev=.012, tint=(.95, .92, .9), rough=.4, bend=.005, taper=.8)
    h.beam((0, .72, 0), (0, 1.02, 0), .062, .062, seg=2, bev=.02, tint=WARM, taper=1.1, bend=.003)
    h.strap((0, .735, 0), (0, 1, 0), .062, .062, .03, .005, bev=.012)
    h.lathe([(.02, 1.01), (.042, 1.03), (.042, 1.06), (.018, 1.085), (0, 1.088)], 7, tint=(.95, .92, .88))
    b.col(0, .12, 0, .36, .16, .42)


@prop(ground=False)
def counterweight(b, r):
    w, h, d = .95, 1.15, .80
    b.block((0, h / 2, 0), (w, h, d), 'rock', 1, bev=.07, seg=2, tint=(.95, .95, .95), rough=1.6)
    for y in (.24, .88):
        b.strap((0, y, 0), (0, 1, 0), w + .03, d + .03, .10, .016, bev=.06, bolts=2)
    for s in (-1, 1):
        b.plate((0, h / 2, s * (d / 2 + .030)), (0, 0, s), .11, h + .04, .012, nails=False)
        for y in (.12, .42, .72, 1.05):
            b.bolt((0, y, s * (d / 2 + .042)), (0, 0, s), .026, .018, sides=5)
        b.tube([(0, h - .02, s * (d / 2 + .03)), (0, h + .08, s * d * .36), (0, h + .26, 0)], .024, 5, tint=(.85, .82, .8))
    a = np.linspace(0, 2 * np.pi, 9, endpoint=False)
    b.tube(np.stack([np.cos(a) * .085, h + .32 + np.sin(a) * .085, a * 0], -1), .020, 5, closed=True)
    b.chain((0, h + .38, 0), (0, h + 1.55, 0), .15, .018, 4)
    b.meta['chainTop'] = [0, h + 1.55, 0]
    b.col(0, h / 2, 0, w / 2 + .02, h / 2, d / 2 + .02, walk=True)


@prop(ground=False)
def lift_platform(b, r):
    S = 4.4
    n = 17
    for i in range(n):
        z = -S / 2 + S * (i + .5) / n
        b.plank((-S / 2 + r.uniform(.0, .03), -.03, z), (S / 2 - r.uniform(0, .03), -.03, z), S / n - .012, .06, tint=(.84, .78, .72), seg=2, bend=.004, rough=.4)
    for x in (-1.95, -.65, .65, 1.95):
        b.beam((x, -.16, -S / 2 + .02), (x, -.16, S / 2 - .02), .20, .20, seg=2, tint=DARK, bend=.005)
    for z in (-2.1, 2.1):
        b.beam((-S / 2 - .06, -.36, z), (S / 2 + .06, -.36, z), .20, .20, seg=3, tint=MID, bend=.005)
        b.plate((0, .001, z), (0, 1, 0), S - .1, .12, .008, up=(0, 0, 1), nails=False)
    H = 2.9
    e = S / 2 - .08
    for sx in (-1, 1):
        for sz in (-1, 1):
            b.beam((sx * e, -.42, sz * e), (sx * e, H, sz * e), .17, .17, seg=3, bend=.006)
            b.strap((sx * e, .10, sz * e), (0, 1, 0), .172, .172, .09, .010, bolts=1)
            b.strap((sx * e, 1.12, sz * e), (0, 1, 0), .172, .172, .06, .010)
            b.beam((sx * e, H - .62, sz * (e - .05)), (sx * e, H + .02, sz * (e - .62)), .10, .10, seg=1, tint=DARK, ends='flat')
            # guide shoes that ride lift_rail
            b.block((sx * (S / 2 + .03), 2.55, sz * e), (.08, .30, .24), 'iron_worn', 1, bev=.014, tint=(.8, .77, .75), rough=.3)
        b.beam((sx * e, H + .07, -e - .16), (sx * e, H + .07, e + .16), .17, .18, seg=3, bend=.008)
        for y in (.55, 1.07):                            # side rails
            b.beam((sx * e, y, -e + .08), (sx * e, y, e - .08), .09 if y < 1 else .12, .10, seg=3, tint=MID, ends='flat', bev=.018, bend=.008)
        for z in (-1.35, -.45, .45, 1.35):               # iron lattice
            b.tube([(sx * e, .02, z - .42), (sx * e, 1.03, z + .42)], .016, 4, tint=(.85, .82, .8), cap=False)
            b.tube([(sx * e + sx * .03, .02, z + .42), (sx * e + sx * .03, 1.03, z - .42)], .016, 4, tint=(.85, .82, .8), cap=False)
        for sz in (-1, 1):                               # short returns leaving 2.4 m openings on +Z and -Z
            b.beam((sx * 1.26, -.10, sz * e), (sx * 1.26, 1.14, sz * e), .12, .12, seg=1, bend=0)
            for y in (.55, 1.07):
                b.beam((sx * 1.28, y, sz * e), (sx * (e - .05), y, sz * e), .09 if y < 1 else .12, .10, seg=1, tint=MID, ends='flat', bev=.018)
            b.tube([(sx * 1.32, .02, sz * e), (sx * (e - .1), 1.02, sz * e)], .015, 4, cap=False)
    b.beam((-e - .1, H + .25, 0), (e + .1, H + .25, 0), .26, .28, seg=4, bend=.008)
    b.strap((0, H + .25, 0), (1, 0, 0), .262, .282, .22, .014, bolts=2)
    a = np.linspace(0, 2 * np.pi, 10, endpoint=False)
    b.tube(np.stack([np.cos(a) * .12, H + .50 + np.sin(a) * .12, a * 0], -1), .026, 6, closed=True)
    b.meta['hoist'] = [0, H + .6, 0]
    b.meta['openings'] = '2.4 m wide on +Z and -Z'
    b.col(0, -.13, 0, S / 2, .13, S / 2, walk=True)
    for s in (-1, 1):
        b.col(s * e, .56, 0, .08, .56, S / 2)
        for t in (-1, 1):
            b.col(s * 1.69, .56, t * e, .49, .56, .08)
            b.col(s * e, 2.0, t * e, .09, .95, .09)
    b.col(0, H + .25, 0, S / 2, .16, .14)


@prop()
def lift_headframe(b, r):
    X, Z, H = 3.0, 2.75, 4.7
    for sx in (-1, 1):
        for sz in (-1, 1):
            b.beam((sx * X, -.05, sz * Z), (sx * 2.45, H, sz * 1.15), .30, .30, seg=5, ends=('none', 'cut'), bend=.03, up=(0, 0, 1))
            b.block((sx * X, .06, sz * Z), (.62, .26, .62), 'stone_carved', 0, bev=.05, tint=(.9, .9, .9), rough=.8)
            t = 2.2 / (H + .05)
            b.strap((sx * (X - .55 * .92), H * .92, sz * (Z - 1.6 * .92)), (-sx * .55, H, -sz * 1.6), .305, .305, .09, .012, up=(0, 0, 1), bolts=1)
        b.beam((sx * 2.45, H + .13, -1.55), (sx * 2.45, H + .13, 1.55), .30, .30, seg=3, bend=.01)
        b.beam((sx * 2.73, 2.62, -2.10), (sx * 2.73, 2.62, 2.10), .20, .22, seg=3, tint=DARK, bend=.01)
        b.beam((sx * 2.98, .55, -2.42), (sx * 2.60, 3.95, 1.36), .17, .09, seg=3, tint=(.9, .82, .72), up=(1, 0, 0), bev=.014)
        b.beam((sx * 3.04, .55, 2.42), (sx * 2.66, 3.95, -1.36), .17, .09, seg=3, tint=(.9, .82, .72), up=(1, 0, 0), bev=.014)
        for z, y in ((-.75, 2.62), (.75, 2.62)):
            b.bolt((sx * 2.86, y, z), (sx, 0, 0), .035, .03)
    for z in (-1.15, 1.15):
        b.beam((-2.85, H + .40, z), (2.85, H + .40, z), .28, .30, seg=5, bend=.02)
        for s in (-1, 1):
            b.beam((s * 2.40, H - .95, z * 1.22), (s * 1.45, H + .30, z * 1.02), .16, .16, seg=2, tint=DARK, ends='flat')
    for x in (-.42, .42):
        b.beam((x, H + .67, -1.42), (x, H + .67, 1.42), .22, .24, seg=3, tint=MID, bend=.01)
        b.block((x, H + .88, 0), (.20, .20, .36), 'iron_worn', 2, bev=.025, tint=(.8, .77, .75), rough=.4)
        for z in (-.13, .13):
            b.bolt((x, H + .98, z), (0, 1, 0), .03, .03)
    # little shingled hood over the sheave
    for s in (-1, 1):
        for z in (-1.0, 1.0):
            b.beam((s * .62, H + .70, z), (s * .62, H + 1.84, z), .14, .14, seg=1, tint=DARK, ends='flat')
    sh = b.child('lift_sheave', (0, H + .92, 0), kind='rotate', axis='x')
    with sh.at(rz=-90):
        R = .62
        sh.lathe([(R - .10, -.07), (R + .02, -.075), (R - .035, -.012), (R - .035, .012), (R + .02, .075), (R - .10, .07), (R - .10, -.07)], 18, tint=(.9, .87, .85), crease=20)
        sh.lathe([(0, -.13), (.09, -.13), (.09, .13), (0, .13)], 8, tint=(.8, .77, .75))
        sh.lathe([(0, -.44), (.045, -.44), (.045, .44), (0, .44)], 6, tint=(.8, .77, .75))
        for k in range(6):
            a = np.pi * k / 3
            d = V3(np.cos(a), 0, np.sin(a))
            sh.beam(d * .08, d * (R - .09), .055, .04, seg=1, mat='iron_worn', bev=.01, tint=(.85, .82, .8), rough=.2, bend=0, ends='none', up=(0, 1, 0))
    for z in (-1.0, 1.0):
        b.beam((-.80, H + 1.80, z), (.80, H + 1.80, z), .12, .13, seg=1, tint=DARK)
    with b.at(0, H + 1.92, 0):
        gable_roof(b, 1.55, 2.5, .72, over=.22, course=.25, loose=4)
    b.meta['sheaveDrop'] = [0, H + .92, .6]
    b.meta['clear'] = 'shaft up to 5.2 x 4.6 m between the feet'
    for sx in (-1, 1):
        for sz in (-1, 1):
            b.col(sx * 2.9, 1.3, sz * 2.45, .24, 1.35, .38)
    b.col(0, H + .5, 0, 2.9, .5, 1.5)


@prop(ground=False)
def lift_rail(b, r):
    b.beam((0, 0, .13), (0, 4, .13), .22, .20, seg=4, tint=DARK, bend=.006, ends='flat')
    extrude(b, [(a * 1.4, d * 1.4) for a, d in RAIL], (0, 0, .23), (0, 4, .23), up=(0, 0, 1), tint=(1, .97, .94))
    for y in (.4, 1.47, 2.53, 3.6):
        b.beam((-.28, y, .04), (.28, y, .04), .10, .14, seg=1, tint=MID)
        for s in (-1, 1):
            b.plate((s * .075, y, .235), (0, 0, 1), .05, .14, .012, nails=False)
            b.bolt((s * .20, y, .09), (0, 0, 1), .026, .018)
    b.meta['mount'] = 'wall plane is z=0; stack every 4 m'
    b.col(0, 2, .18, .14, 2, .18)


@prop(ground=False)
def climb_timbers(b, r):
    xs = (-.90, -.46, .0, .47, .91)
    for i, x in enumerate(xs):                           # dense back row of bark-on poles
        b.log((x + r.uniform(-.04, .04), 0, .13 + .02 * (i % 2)), (x + r.uniform(-.05, .05), 4.0 + r.uniform(-.12, .06), .13), r.uniform(.105, .135), r.uniform(.095, .115), 7, 4, tint=(.80, .76, .72), bend=.007)
    ys = (.36, .92, 1.50, 2.06, 2.64, 3.20, 3.72)
    for i, y in enumerate(ys):
        a = r.uniform(-.10, .10)
        x0, x1 = -1.12 + r.uniform(-.03, .06), 1.12 - r.uniform(-.03, .06)
        R = r.uniform(.095, .118)
        b.log((x0, y - a, .345), (x1, y + a, .345), R, None, 8, 3, tint=(1, .96, .90), bend=.012)
        for x in ((-.90, .91) if i % 2 else (-.46, .47)):
            yy = y - a + 2 * a * (x - x0) / (x1 - x0)
            for q in (-1, 1):                            # crossed lashings
                c = V3(x, yy, .245)
                p = np.linspace(0, 2 * np.pi, 8, endpoint=False)
                d = unit(V3(1, q, 0))
                b.tube([c + d * np.cos(t) * .145 + V3(0, 0, 1) * np.sin(t) * (R + .118) for t in p], .019, 3, 'rope', closed=True)
        for g in range(2 if i % 2 else 1):               # claw scores through to pale wood
            gx = r.uniform(-.75, .60) if g == 0 else r.uniform(-.2, .6)
            for k in range(3 + (i % 2)):
                xx = gx + k * .052
                yy = y - a + 2 * a * (xx - x0) / (x1 - x0)
                claw(b, (xx, yy + R * .80, .345 + R * .66), (xx + .02, yy - R * .72, .345 + R * .78), .020, (0, .10, 1), lift=R * .42)
    b.meta['climb'] = dict(c=[0, 2, .45], h=[1.1, 2, .1])
    b.meta['mount'] = 'wall plane is z=0'
    b.col(0, 2, .22, 1.1, 2, .22)


def claw(b, p0, p1, w, n, lift=0):
    """Spindle-shaped gouge: dark heart, pale torn lips. `lift` bows it over a round log."""
    p0, p1, n = V3(p0), V3(p1), unit(V3(n))
    d = unit(p1 - p0)
    s = unit(np.cross(d, n))
    P, C, T = [], [], []
    ts, ws = (0, .18, .5, .82, 1), (0, .8, 1, .6, 0)
    pale, lip, core = np.array((1, .90, .74)) * .80, np.array((1, .92, .78)), np.array((.10, .07, .055))
    for t, k in zip(ts, ws):
        c = p0 + (p1 - p0) * t + n * lift * np.sin(np.pi * t)
        P += [c + s * w * k * 1.6 + n * .001, c + s * w * k * .95 + n * .009 * k, c + s * w * k * .55 + n * .003, c - s * w * k * .55 + n * .003, c - s * w * k * .95 + n * .009 * k, c - s * w * k * 1.6 + n * .001]
        C += [pale, lip, core, core, lip, pale]
    for j in range(4):
        for i in range(5):
            a = j * 6 + i
            T += [(a, a + 1, a + 7), (a, a + 7, a + 6)]
    P, T = np.array(P), np.array(T)
    e = T[2]
    if np.cross(P[13] - P[12], P[18] - P[12]) @ n < 0:
        T = T[:, ::-1]
    b.add('wood_aged', P, T, np.stack([(P - p0) @ s, (P - p0) @ d], -1) + b.r.random(2), np.tile(n, (len(P), 1)), np.array(C))


@prop(ground=False)
def claw_marks(b, r):
    for i in range(4):
        x = -.42 + .28 * i
        b.plank((x, 0 + r.uniform(0, .06), .02), (x + r.uniform(-.01, .01), 1.5 + r.uniform(-.08, .06), .02), .268, .036, up=(0, 0, 1), tint=(.80, .74, .68), seg=2, ends=('flat', 'broken' if i == 2 else 'flat'), mat='wood_aged', board=False, bend=.004)
        for y in (.16, 1.32):
            b.nail((x, y, .038), (0, 0, 1), .016)
    for g, (x, y, L, a) in enumerate(((-.28, 1.18, .72, .20), (.12, .98, .66, .34))):
        for k in range(4):
            x0 = x + k * .095
            l = L * (.75 + .25 * np.sin(np.pi * (k + .7) / 4)) * r.uniform(.92, 1.05)
            claw(b, (x0, y + r.uniform(-.03, .03), .042), (x0 + a * l, y - l, .042), .021, (0, 0, 1))
    b.meta['mount'] = 'thin panel, wall plane is z=0'


@prop(ground=False)
def vent_frame(b, r):
    W, H, t, d = .70, .60, .15, .30
    y0 = t
    j = W / 2 + .055                                     # jambs stand back so the bent bars leave the opening clear
    for s in (-1, 1):
        b.beam((s * (j + t / 2), 0, 0), (s * (j + t / 2), H + 2 * t, 0), t, d, seg=2, tint=MID, bend=.003, up=(0, 0, 1))
    b.beam((-j - t - .08, y0 + H + t / 2 + .005, 0), (j + t + .08, y0 + H + t / 2 + .005, 0), d + .03, t, seg=2, bend=.003)
    b.beam((-j - t - .05, t / 2 - .005, 0), (j + t + .05, t / 2 - .005, 0), d + .03, t, seg=2, bend=.003, tint=DARK)
    for sz in (-1, 1):
        z = sz * (d / 2 + .008)
        for s in (-1, 1):
            for y in (t / 2, y0 + H + t / 2):
                b.plate((s * (j + t / 2), y, z + sz * .010), (0, 0, sz), t + .10, t * .80, .012, nails=True)
            b.plate((s * (j + .022), y0 + H / 2, z - sz * .004), (0, 0, sz), .045, H - .02, .010, nails=False)
        b.plate((0, y0 + H + .012 + .02, z + sz * .006), (0, 0, sz), W - .1, .045, .010, nails=False)
    # bent bar pushed aside, perch rail for the raven
    b.tube([(-j + .030, y0, .02), (-j + .020, y0 + H * .5, .0), (-j + .030, y0 + H, .02)], .012, 5, tint=(.9, .87, .85))
    b.tube([(j - .030, y0, .02), (j - .010, y0 + H * .45, .05), (j - .030, y0 + H, .02)], .012, 5, tint=(.9, .87, .85))
    b.tube([(-.26, t - .02, d / 2 + .10), (.26, t - .02, d / 2 + .10)], .016, 6, tint=(.8, .77, .75))
    for s in (-1, 1):
        b.tube([(s * .22, t - .08, d / 2), (s * .22, t - .02, d / 2 + .10)], .012, 4, tint=(.8, .77, .75))
    b.meta['opening'] = dict(c=[0, y0 + H / 2, 0], h=[W / 2, H / 2])
    for s in (-1, 1):
        b.col(s * (j + t / 2), H / 2 + t, 0, t / 2, H / 2 + t, d / 2)
    b.col(0, y0 + H + t / 2, 0, j + t, t / 2, d / 2)
    b.col(0, t / 2, 0, W / 2 + t, t / 2, d / 2)


@prop()
def crawl_frame(b, r):
    W, H, t = 1.1, .9, .19
    for s in (-1, 1):
        b.beam((s * (W / 2 + t / 2 + .02), -.05, 0), (s * (W / 2 + t / 2), H + .02, 0), t, .30, seg=2, ends=('none', 'flat'), up=(0, 0, 1))
        b.stone((s * (W / 2 + t + .06), .06, .05), (.34, .28, .36), 'rock', 11, (.85, .85, .85))
        b.plate((s * (W / 2 + t / 2), H - .02, .155), (0, 0, 1), .08, .30, .012)
    b.beam((-W / 2 - t - .16, H + t / 2 + .02, 0), (W / 2 + t + .14, H + t / 2 + .04, 0), .33, t * 1.05, seg=3, bend=.012)
    b.beam((-W / 2 - t - .02, H + t + .11, .03), (W / 2 + t - .10, H + t + .10, -.02), .24, .12, seg=2, tint=DARK)
    for s in (-.3, .25):
        b.plank((s, H + t * 1.7 + .07, -.32), (s + .03, H + t * 1.7 + .06, .36), .24, .04, tint=(.7, .66, .62), ends=('broken', 'flat'))
    b.meta['opening'] = dict(c=[0, H / 2, 0], h=[W / 2, H / 2])
    for s in (-1, 1):
        b.col(s * (W / 2 + t / 2 + .04), H / 2, 0, t / 2 + .02, H / 2, .16)
    b.col(0, H + t * .8, 0, W / 2 + t + .1, t * .8, .18)


@prop()
def waylight(b, r):
    b.lathe([(0, 0), (.52, 0), (.54, .05), (.52, .11), (.47, .13)][1:], 8, 'stone_carved', (.95, .95, .95), crease=25)
    b.lathe([(.47, .13), (.40, .15), (.38, .16), (.37, .28), (.40, .32), (.38, .36), (.20, .375)], 8, 'stone_carved', (1, 1, 1), crease=25)
    for k in range(8):                                   # carved wayfinding notches, one per face
        a = 2 * np.pi * (k + .5) / 8
        d = V3(np.cos(a), 0, -np.sin(a))
        s = V3(np.sin(a), 0, np.cos(a))
        c = d * .355
        P = np.array([c + s * .07 + V3(0, .215, 0), c - s * .07 + V3(0, .215, 0), c + V3(0, .285, 0), c + d * -.03 + V3(0, .235, 0)])
        b.add('stone_carved', P + d * .004, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], None, np.tile(d, (4, 1)), np.array([(.6, .6, .6)] * 3 + [(.12, .13, .14)]))
    for k in range(4):                                   # splayed timber legs carrying the bowl
        a = np.pi * k / 2 + np.pi / 4
        d = V3(np.cos(a), 0, np.sin(a))
        b.beam(d * .30 + V3(0, .34, 0), d * .155 + V3(0, .97, 0), .10, .10, seg=2, ends='flat', tint=MID, bend=.008, up=d)
        b.strap(d * .275 + V3(0, .45, 0), V3(-d[0] * .145, .63, -d[2] * .145), .102, .102, .05, .007, up=d, bev=.014)
        # lantern ribs rising from the bowl
        b.tube([d * .285 + V3(0, 1.13, 0), d * .315 + V3(0, 1.28, 0), d * .27 + V3(0, 1.50, 0), d * .14 + V3(0, 1.66, 0), d * .05 + V3(0, 1.70, 0)], [.018, .017, .015, .013, .012], 5, tint=(.9, .87, .84))
        b.bolt(d * .305 + V3(0, 1.125, 0), d, .026, .02)
    b.lathe([(.19, .62), (.20, .63), (.20, .67), (.19, .68)], 8, tint=(.85, .8, .78))
    b.lathe([(0, .93), (.10, .935), (.20, .97), (.275, 1.05), (.30, 1.13), (.318, 1.135), (.318, 1.165), (.285, 1.168), (.26, 1.10), (.17, 1.045), (0, 1.03)], 14, tint=(.88, .85, .82), crease=50)
    b.stone((0, 1.055, 0), (.42, .10, .42), 'rock', 14, (.22, .20, .20), soft=.2)
    for k in range(5):
        a = k * 1.35
        b.stone((np.cos(a) * .12, 1.10, np.sin(a) * .12), (.12, .08, .10), 'rock', 9, (.26, .23, .22), soft=.2)
    b.lathe([(.055, 1.69), (.10, 1.695), (.11, 1.71), (.06, 1.75), (.022, 1.80), (.028, 1.83), (0, 1.88)], 8, tint=(.9, .87, .84))
    b.meta['flame'] = [0, 1.15, 0]
    b.col(0, .19, 0, .46, .19, .46)
    b.col(0, .85, 0, .30, .55, .30)


@prop(ground=False)
def ladder(b, r):
    for s in (-1, 1):
        b.beam((s * .27, 0, .05), (s * .25, 4, .05), .075, .10, seg=5, bev=.016, bend=.02, tint=MID)
    for i in range(12):
        y = .28 + i * .31
        w = .30
        b.beam((-w, y + r.uniform(-.012, .012), .05), (w, y + r.uniform(-.012, .012), .05), .05, .045, seg=1, bev=.012, tint=WARM if i % 3 else DARK, ends='flat')
        if i % 4 == 1:
            for s in (-1, 1):
                rope_wrap(b, (s * .262, y, .05), (0, 1, 0), .085, .11, 2, .010)
    b.meta['mount'] = 'wall plane is z=0; climb on +Z'
    b.col(0, 2, .05, .32, 2, .06)


@prop()
def sign_board(b, r):
    b.beam((0, -.05, 0), (.03, 1.72, 0), .12, .12, seg=3, ends=('none', 'cut'), bend=.02)
    b.stone((.02, .03, .02), (.42, .20, .38), 'rock', 11, (.85, .85, .85))
    # arrow-ended board
    w, h = .92, .30
    q = [(-w / 2, -h / 2), (w / 2 - .13, -h / 2 - .01), (w / 2 + .05, .01), (w / 2 - .14, h / 2 + .012), (-w / 2 + .015, h / 2), (-w / 2 + .05, .02)]
    with b.at(.04, 1.38, .085, rz=3):
        poly = np.array(q)
        def slab(poly, z0, z1, mat, tint, dark=1.0):
            m = len(poly)
            c = poly.mean(0)
            F = np.array([(x, y, z1) for x, y in poly] + [(c[0], c[1], z1)])
            T = [(i, (i + 1) % m, m) for i in range(m)]
            uv = np.stack([F[:, 1] + .3, F[:, 0]], -1)
            b.add(mat, F, T, uv, np.tile(V3(0, 0, 1), (m + 1, 1)), tint)
            S = np.array([(x, y, z) for i in range(m) for (x, y), z in ((poly[i], z0), (poly[(i + 1) % m], z0), (poly[(i + 1) % m], z1), (poly[i], z1))])
            b.add(mat, S, [t for i in range(m) for t in ((i * 4, i * 4 + 1, i * 4 + 2), (i * 4, i * 4 + 2, i * 4 + 3))], None, None, np.array(tint) * dark, flat=True)
            B = F * [1, 1, 0] + [0, 0, z0]
            b.add(mat, B, [t[::-1] for t in T], uv, np.tile(V3(0, 0, -1), (m + 1, 1)), np.array(tint) * .8)
        slab(poly, -.022, .022, 'wood_aged', b.shade((.92, .85, .76)))
        for z, col in ((.0225, (.14, .10, .09)),):       # carved arrow: dark recess with a pale worn lip
            a = np.array([(-.30, -.022), (.10, -.022), (.10, -.085), (.27, .0), (.10, .085), (.10, .022), (-.30, .022)])
            for poly2, zz, cc in ((a * [1.03, 1.16] + [.0, 0], .0235, np.array(CUT) * .95), (a, .0250, col)):
                m = len(poly2)
                P = np.array([(x, y, zz) for x, y in poly2])
                T = [(0, 1, 5), (0, 5, 6), (2, 3, 4)]
                b.add('wood_aged', P, T, P[:, [1, 0]], np.tile(V3(0, 0, 1), (m, 1)), cc)
        for x in (-.05, .02):
            b.nail((x - .03, .10 if x > 0 else -.105, .023), (0, 0, 1), .016)
    b.col(0, .85, 0, .1, .85, .1)


@prop()
def wheelbarrow(b, r):
    # wheel at +Z end, handles at -Z
    with b.at(0, .21, .62):
        wheel(b, .21, .055, 5, .04, rim=.05, sides=12)
        b.tube([(-.17, 0, 0), (.17, 0, 0)], .016, 5)
    for s in (-1, 1):
        b.beam((s * .15, .22, .66), (s * .30, .54, -.92), .06, .07, seg=3, bev=.012, tint=MID, bend=.008)
        b.beam((s * .25, 0, -.34), (s * .235, .42, -.28), .055, .06, seg=1, tint=DARK)
        b.strap((s * .155, .235, .60), (s * .15, .32, -1.58), .062, .072, .04, .006, bev=.01)
    y0, y1 = .40, .70
    n = 3
    for i in range(4):
        b.plank((-.25 + i * .165, .44, -.42), (-.25 + i * .165, .37, .34), .155, .028, tint=(.8, .74, .68))
    for s in (-1, 1):
        for i in range(2):
            t = (i + .5) / 2
            b.plank((s * (.33 + .10 * t), .44 + .30 * t - .02, -.44 - .03 * t), (s * (.31 + .08 * t), .37 + .30 * t, .38 + .14 * t), .026, .15, up=(s * .3, 1, 0), tint=(.86, .80, .73), bev=.006)
    for i in range(2):
        t = (i + .5) / 2
        b.plank((-.31 - .08 * t, .38 + .30 * t, .37 + .16 * t), (.31 + .08 * t, .38 + .30 * t, .37 + .16 * t), .026, .15, up=(0, 1, .5), tint=(.8, .74, .68), bev=.006)
        b.plank((-.33 - .08 * t, .44 + .30 * t, -.43 - .03 * t), (.33 + .08 * t, .44 + .30 * t, -.43 - .03 * t), .026, .15, up=(0, 1, -.1), tint=(.8, .74, .68), bev=.006)
    for i in range(5):
        a = i * 1.3
        s = r.uniform(.16, .26)
        b.stone((np.cos(a) * .14, .50 + .04 * (i % 2), -.05 + np.sin(a) * .2), (s, s * .8, s * .9), 'rock', 10, (.8, .8, .82))
    b.col(0, .42, -.05, .42, .30, .55)
