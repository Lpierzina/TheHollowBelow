"""ancient.glb: architecture of the old underground people. Language: hewn blocks stacked with a slight inward lean, stepped corbels
instead of mouldings, three nested rings (the bond), glyph tiles, thin bronze inlays."""
from kit import *
from cave import shard, crystals, mixc, scatter, TEAL, ICE, DEEP
ST = np.array([.60, .66, .65]); SD = ST * .78; SL = np.array([.80, .84, .80]); BR = np.array([1, .96, .9]); GT = np.array([.72, .80, .78]); GL = np.array([.12, .95, .72])


def courses(w, h, d, ch, bw, seed, keep=None, mat='stone_carved', tint=SD, bevel=.035, jz=.05, chip=.35, batter=0, gap=.01):
    """Stack of hewn blocks filling w x h x d, base centre at the origin, running bond."""
    r = RNG(seed); n = max(1, round(h / ch)); hs = 1 + r.uniform(-.16, .16, n); hs *= h / hs.sum(); y = 0; gs = []; o = 0
    for i, c in enumerate(hs):
        W = w * (1 - batter * (y + c / 2) / h); D = d * (1 - batter * (y + c / 2) / h); m = max(1, round(W / bw)); e = (np.arange(m + 1) + (.5 if i % 2 and m > 1 else 0) + np.r_[0, r.uniform(-.18, .18, max(0, m - 1)), 0]) / m if m > 1 else np.array([0, 1.])
        if i % 2 and m > 1: e = np.r_[0, np.clip(e[:-1], .22 / m, 1)]; e = np.r_[e[:-1], 1] if e[-1] > 1 - .3 / m else np.r_[e, 1]
        for a, b in zip(e, e[1:]):
            x = -W / 2 + W * (a + b) / 2
            if keep and not keep(x, y + c / 2): continue
            z = r.uniform(-jz, jz); gs.append(block(W * (b - a) - gap, c - gap, D + z, int(r.integers(1e6)), bevel, chip, mat, tint, skew=.010).move(x, y + c / 2, z / 2 + r.uniform(-jz, jz) * .3))
        y += c
    return join(gs)


def fracture(w, h, d, seed, tint=SD, mat='stone_carved', n=4):
    """Broken-off upper end: side by side splinters of the same section, base at y = 0."""
    r = RNG(seed); gs = []; q = 2
    for i in range(q):
        for j in range(q):
            H = h * r.uniform(.45, 1.0); x, z = (i - .5) * w / q, (j - .5) * d / q; P = np.array([(sx * w / q / 2, y, sz * d / q / 2) for sx in (-1, 1) for sz in (-1, 1) for y in (0, H)]); up = P[:, 1] > 0; P[up, 1] *= r.uniform(.35, 1.1, up.sum()); P[up, 0] *= r.uniform(.6, 1, up.sum()); P[up, 2] *= r.uniform(.6, 1, up.sum())
            P = np.vstack([P, [(r.uniform(-.3, .3) * w / q, H * 1.12, r.uniform(-.3, .3) * d / q)]]); gs.append(hull_pts(P * [1.02, 1, 1.02], mat, 28, tint=np.asarray(tint) * r.uniform(.85, 1.05)).uvbox(seed=seed + i * 2 + j).move(x, 0, z))
    return join(gs)


def around(fn, n=4):
    return join([fn(k).rot('y', 360 / n * k) for k in range(n)])


def shaft(y0, y1, w, seed, strips=3, tint=ST):
    """Square shaft drum with raised vertical reeds on each face."""
    h = y1 - y0; g = [block(w, h, w, seed, .05, .25, 'stone_carved', tint, skew=.004).move(0, (y0 + y1) / 2, 0)]; sw = w * .70 / strips
    if strips: g.append(around(lambda k: join([plate(sw * .66, h * .82, .05, .022, tint=SL, seed=seed + i).move((i - (strips - 1) / 2) * sw, (y0 + y1) / 2, w / 2 + .035) for i in range(strips)])))
    return join(g)


def band(y, w, h, cells, seed=0, t=.05, tint=ST):
    """Glyph course: one tile per face between two thin steps with a bronze fillet."""
    g = [plain(w * .97, h, w * .97, tint=SD, seed=seed).move(0, y + h / 2, 0)]
    for yy, m in ((y, 1), (y + h, -1)): g.append(box(w + t * 2, .09, w + t * 2, .025, tint=tint).move(0, yy, 0)); g.append(plain(w + t * .9, .028, w + t * .9, 'bronze', BR).move(0, yy + m * .058, 0))
    s = h - .20; g.append(around(lambda k: glyph(min(s, w * .8), s, cells[k % len(cells)], .06, .025, GT).move(0, y + h / 2, w * .97 / 2 + .035)))
    return join(g)


def pillar_parts():
    base = [block(1.40, .34, 1.40, 1, .05, .5, 'stone_carved', ST).move(0, .17, 0), block(1.24, .22, 1.24, 2, .04, .3, 'stone_carved', ST).move(0, .45, 0)]
    low = join(base + [shaft(.56, 1.40, 1.02, 3), band(1.45, 1.02, .92, (4, 1, 5, 9), 4), shaft(2.42, 3.30, .98, 5)])
    top = join([shaft(3.32, 4.18, .97, 6), band(4.22, .97, .90, (6, 2, 7, 3), 7), shaft(5.16, 6.02, .95, 8)] + [block(1.02 + .13 * i, .20, 1.02 + .13 * i, 9 + i, .03, .2, 'stone_carved', ST, skew=.004).move(0, 6.12 + .20 * i, 0) for i in range(3)] + [block(1.40, .38, 1.40, 13, .05, .5, 'stone_carved', ST).move(0, 6.81, 0)])
    return low, top


@prop
def pillar(): l, t = pillar_parts(); return dict(geo=join([l, t]), col=[cbox(0, .28, 0, .70, .28, .70), cbox(0, 3.3, 0, .53, 2.8, .53), cbox(0, 6.5, 0, .68, .5, .68)], cull=True)
@prop
def pillar_broken():
    l, _ = pillar_parts(); r = RNG(4); g = [l, fracture(.97, .85, .97, 5, ST).move(0, 3.28, 0)]
    for i, (x, z, s) in enumerate([(.95, .55, .55), (-.90, .75, .42), (1.25, -.25, .30), (.35, 1.15, .28), (-1.05, -.45, .34)]): g.append(block(s, s * .8, s * .9, 60 + i, .03, .9, 'stone_carved', ST).rot(r.normal(size=3), r.uniform(5, 30)).rot('y', r.uniform(0, 90)).move(x, s * .36, z))
    return dict(geo=join(g + [scatter(8, 5, .8, 1.5, .05, .16, ST)]), col=[cbox(0, .28, 0, .70, .28, .70), cbox(0, 2.1, 0, .53, 1.55, .53), cbox(.95, .22, .55, .28, .22, .26)], cull=True)
@prop
def pillar_fallen():
    _, t = pillar_parts(); t.move(0, -5.1, 0); a = join([t]).rot('z', -90).rot('x', 14).rot('y', 6).move(1.35, .62, .05); r = RNG(6)
    b = join([shaft(-.55, .45, .98, 21), fracture(.96, .5, .96, 22, ST).move(0, .43, 0)]).rot('z', 84).rot('x', -22).rot('y', -13).move(-1.45, .50, .25); g = [a, b, fracture(.95, .5, .95, 23, ST).rot('z', 90).rot('x', 14).rot('y', 6).move(-.38, .56, .2)]
    for i, (x, z, s) in enumerate([(-.55, .95, .40), (-.75, -.75, .5), (.3, -.95, .28), (-2.5, .6, .36), (2.2, .95, .25)]): g.append(block(s, s * .8, s, 70 + i, .03, .9, 'stone_carved', ST).rot(r.normal(size=3), r.uniform(5, 30)).move(x, s * .36, z))
    return dict(geo=join(g + [scatter(9, 15, .9, 2.4, .05, .15, ST, sz=.5)]), col=[cbox(1.35, .55, .05, 1.85, .52, .50, np.radians(6)), cbox(-1.7, .5, .3, .80, .48, .48, np.radians(-13))], cull=True, note='lies along X, about 5.5 m long; top is walkable')


@prop
def arch():
    g = []; n = 11
    for s in (-1, 1): g += [block(1.24, .34, 1.44, 5 + s, .05, .5, 'stone_carved', ST).move(s * 2.60, .17, 0), courses(1.02, 2.35, 1.2, .78, 1.1, 20 + s, tint=ST).move(s * 2.51, .34, 0), box(1.18, .10, 1.34, .03, tint=SL).move(s * 2.55, 2.74, 0), block(1.24, .24, 1.40, 8 + s, .04, .3, 'stone_carved', ST).move(s * 2.58, 2.90, 0), glyph(.62, .78, 4 if s > 0 else 5, .07, .03, GT).move(s * 2.51, 1.45, .66), glyph(.62, .78, 6 if s > 0 else 7, .07, .03, GT).rot('y', 180).move(s * 2.51, 1.45, -.66)]
    for i in range(n):
        if i == n // 2: continue
        g.append(wedge(180 * i / n, 180 * (i + 1) / n, 2.0, 2.92 + .05 * (i % 2), 1.18 + .06 * (i % 3), .045, tint=ST, seed=40 + i).move(0, 3.0, 0))
    c = n // 2; g.append(wedge(180 * c / n - 1, 180 * (c + 1) / n + 1, 1.96, 3.18, 1.42, .05, tint=SL, seed=60).move(0, 3.0, 0)); g += [glyph(.44, .62, 1, .06, .03, GT).move(0, 5.56, .74), glyph(.44, .62, 1, .06, .03, GT).rot('y', 180).move(0, 5.56, -.74)]
    g.append(sweep([(0, -.62), (.05, -.62), (.05, -.55), (0, -.55)], 2.30, 4, 176, 22, 'bronze', 30, tint=BR).move(0, 3, 0)) ; g.append(sweep([(0, .55), (.05, .55), (.05, .62), (0, .62)], 2.30, 4, 176, 22, 'bronze', 30, tint=BR).move(0, 3, 0))
    return dict(geo=join(g), col=[cbox(s * 2.55, 1.5, 0, .56, 1.5, .62) for s in (-1, 1)] + [cbox(s * 2.05, 4.55, 0, .75, .7, .6, 0) for s in (-1, 1)] + [cbox(0, 5.6, 0, 1.6, .55, .6)], cull=True, note='clear opening 4 m wide, 5 m at the crown, springs at 3 m; passage along Z')


def rings(z, spec, n=40, a=(0, 360)):
    """spec: (radius, width, height, material, tint). Raised concentric bands facing +Z."""
    return join([sweep([(-w / 2, 0), (w / 2, 0), (w / 2 - min(.02, w * .25), h), (-w / 2 + min(.02, w * .25), h)], R, a[0], a[1], n, m, 30, tint=t).move(0, 0, z) for R, w, h, m, t in spec])


@prop
def wall_panel_glyph():
    g = [box(2.9, 2.9, .26, .04, tint=SD).move(0, 1.5, -.02)]; b = .34
    for s in (-1, 1): g += [courses(3.0, b, .44, .4, .75, 30 + s, tint=ST).move(0, 0 if s < 0 else 3 - b, 0), courses(b, 3 - 2 * b, .42, .6, 1, 32 + s, tint=ST).move(s * (1.5 - b / 2), b, 0)]
    C = (0, 1.5, .11); g.append(rings(0, [(1.02, .12, .10, 'stone_carved', SL), (.90, .035, .06, 'bronze', BR), (.50, .09, .10, 'stone_carved', SL), (.42, .03, .06, 'bronze', BR)]).move(*C)); g.append(glyph(.52, .52, 2, .1, .03, GT).move(0, 1.5, .20))
    for k in range(8): a = 90 + 45 * k; g.append(glyph(.29, .29, (0, 8, 13, 1, 10, 11, 13, 14)[k], .06, .02, GT).rot('z', a - 90).move(.70 * np.cos(np.radians(a)), 1.5 + .70 * np.sin(np.radians(a)), .155))
    for (x, y), c in zip(((-1, 1), (1, 1), (-1, -1), (1, -1)), (4, 5, 6, 7)): g.append(glyph(.34, .34, c, .06, .025, GT).move(x * .93, 1.5 + y * .93, .16))
    return dict(geo=join(g), col=[cbox(0, 1.5, 0, 1.5, 1.5, .22)], cull=True, note='front +Z, back plane z = -0.22')
@prop
def cornice():
    g = []
    for i, x in enumerate((-1.5, -.5, .5, 1.5)):
        for k, (y, h, d) in enumerate(((0, .22, .34), (.22, .20, .50), (.42, .30, .72))): g.append(block(.99, h - .008, d, 200 + i * 5 + k, .03, .4 if k == 2 else .1, 'stone_carved', ST, skew=.006).move(x, y + h / 2, d / 2 - .2))
        g.append(glyph(.42, .15, (0, 13, 10, 0)[i], .04, .015, GT).move(x, .11, .16))
    g.append(box(3.98, .025, .02, .006, 'bronze', BR).move(0, .43, .305)); return dict(geo=join(g), col=[cbox(0, .36, .16, 2, .36, .36)], cull=True, note='4 m along X, mounts on a wall plane z = -0.2, projects to +Z')


@prop
def block_a(): g = block(1.4, .8, .9, 301, .05, .9, 'stone_carved', ST).move(0, .40, 0); return dict(geo=join([g, scatter(4, 1, .8, 1.0, .06, .14, ST)]), col=[cbox(0, .4, 0, .68, .4, .43)])
@prop
def block_b():
    g = join([block(1.0, .62, .8, 311, .045, .5, 'stone_carved', ST), glyph(.46, .46, 9, .05, .025, GT).move(.02, 0, .425)]).rot('x', -9).rot('z', 5).move(0, .33, 0); return dict(geo=g, col=[cbox(0, .33, 0, .49, .32, .41)])
@prop
def block_c(): g = [block(.62, .5, .58, 321, .04, 1.0, 'stone_carved', ST).rot('y', 12).move(-.12, .25, 0), block(.42, .32, .36, 322, .03, 1.0, 'stone_carved', ST).rot('x', 24).rot('y', 50).move(.42, .17, .18)]; return dict(geo=join(g), col=[cbox(-.12, .25, 0, .30, .25, .28)])


@prop
def stair():
    g = []; r = RNG(8); n = 10; rise, run = .2, .35
    for i in range(n):
        y = 2.0 - rise * i; z = -1.75 + run * i; e = np.array([-1.5, -.5, .5, 1.5]) + np.r_[0, r.uniform(-.25, .25, 2), 0]
        for a, b in zip(e, e[1:]): g.append(block(b - a - .008, .26, run + .10, 400 + int(r.integers(9999)), .022, .12, 'stone_carved', ST, skew=.004).move((a + b) / 2, y - .13 - r.uniform(0, .006), z + run / 2 - .05))
        if y > .3: g.append(plain(3.0, y - .16, run + .02, tint=SD * .6).move(0, (y - .16) / 2, z + run / 2))
        for s in (-1, 1):
            if i % 2 == 0: hh = y + .16; g.append(block(.30, hh, run * 2 - .01, 500 + i + (s > 0), .035, .4, 'stone_carved', SD, skew=.004).move(s * 1.65, hh / 2, z + run))
    return dict(geo=join(g), col=[cbox(0, (2.0 - rise * i) / 2, -1.75 + run * (i + .5), 1.8, (2.0 - rise * i) / 2, run / 2) for i in range(n)], cull=True, note='descends along +Z: top landing edge at y=2.0 z=-1.75, floor at z=+1.75; clear width 3.0 m between low cheeks')


@prop
def brazier_ancient():
    g = [box(.72, .12, .72, .03, tint=ST).move(0, .06, 0), box(.56, .10, .56, .03, tint=SL).move(0, .17, 0), lathe([(.20, .20), (.15, .32), (.13, .55), (.17, .74), (.23, .80)], 8, 'stone_carved', tint=ST, ang=30)]
    g.append(lathe([(.14, .76), (.30, .80), (.43, .92), (.48, 1.06), (.50, 1.08), (.45, 1.08), (.40, 1.02), (.0, 1.0)], 20, 'bronze', cap0=False, cap1=False, ang=45, tint=BR)); g.append(sweep(rect(.03, .05, .008), .475, n=20, mat='bronze', tint=BR).rot('x', 90).move(0, 1.0, 0))
    for k in range(3): g.append(tube(resample([(.24, .74, 0), (.46, .82, 0), (.56, 1.0, 0), (.50, 1.2, 0), (.42, 1.26, 0)], 8), (.035, .010), 5, 'bronze', tint=BR).rot('y', 120 * k + 30))
    r = RNG(3)
    for i in range(13): a, d = i * 2.4, .30 * np.sqrt(i / 13); g.append(pebble(.13 * r.uniform(.7, 1.2, 3), 900 + i, 'rock', (.12, .10, .09)).move(d * np.cos(a), 1.055 + .05 * r.uniform(), d * np.sin(a)))
    e = lathe([(.41, 1.035), (.20, 1.065), (0, 1.07)], 10, 'glow', cap0=False, cap1=False, ao=0, wear=0); g.append(paint(e, lambda p: mixc((1, .42, .08), (.75, .10, .01), np.hypot(p[:, 0], p[:, 2]) / .34)))
    return dict(geo=join(g), col=[cbox(0, .6, 0, .34, .6, .34)], note='flame anchor at (0, 1.1, 0)')


def deck(z0, z1, seed, keep=lambda x, z: True, sides=(-1, 1)):
    r = RNG(seed); g = []; m = max(1, round((z1 - z0) / .8)); zs = np.linspace(z0, z1, m + 1)
    for i, (a, b) in enumerate(zip(zs, zs[1:])):
        e = np.array([-2, -.68, .68, 2]) + np.r_[0, [(-.28, .25), (.30, -.22)][i % 2], 0] + np.r_[0, r.uniform(-.1, .1, 2), 0]
        for c, d in zip(e, e[1:]):
            if keep((c + d) / 2, (a + b) / 2): g.append(block(d - c - .010, .36, b - a - .010, seed * 77 + int(r.integers(9999)), .022, .18, 'stone_carved', ST, skew=.0035).move((c + d) / 2, -.182 - r.uniform(0, .008), (a + b) / 2))
        for x in (-1.35, 0, 1.35):
            if keep(x, (a + b) / 2): g.append(block(.62, .26, b - a - .006, seed * 78 + int(r.integers(9999)), .04, .2, 'stone_carved', SD, skew=.004).move(x, -.47, (a + b) / 2))
    m = max(1, round((z1 - z0) / 1.33)); zs = np.linspace(z0, z1, m + 1)
    for i, (a, b) in enumerate(zip(zs, zs[1:])):
        for s in sides:
            if not keep(s * 1.84, (a + b) / 2): continue
            g.append(block(.32, .46, b - a - .010, seed * 79 + int(r.integers(9999)), .035, .4, 'stone_carved', ST, skew=.004).move(s * 1.84, .23, (a + b) / 2)); c = [0, 13, 10, 1, 9, 0][(i * 2 + (s > 0)) % 6]; g.append(glyph(.62, .26, c, .04, .02, GT).rot('y', 90).move(2.02, .21, (a + b) / 2) if s > 0 else glyph(.62, .26, c, .04, .02, GT).rot('y', -90).move(-2.02, .21, (a + b) / 2))
    return g


@prop
def bridge_deck(): return dict(geo=join(deck(-2, 2, 3)), col=[cbox(0, -.3, 0, 2, .3, 2), cbox(1.84, .23, 0, .16, .23, 2), cbox(-1.84, .23, 0, .16, .23, 2)], ground=None, cull=True, note='tiles along Z every 4 m; walk surface y=0, clear width 3.36 m')
@prop
def bridge_deck_broken():
    edge = lambda x: .75 + .55 * np.sin(x * 2.1 + .6) - .25 * abs(x); g = deck(-2, 2, 5, lambda x, z: z < edge(x)); r = RNG(12)
    for i, (x, y, z, s) in enumerate([(-1.0, -.32, .85, .5), (.35, -.30, 1.30, .55), (1.30, -.36, .55, .45), (-1.75, .12, 1.0, .34), (1.80, .10, .55, .36)]): g.append(block(s * 1.3, .30, s, 600 + i, .03, 1.2, 'stone_carved', ST, skew=.05).rot(r.normal(size=3), r.uniform(4, 16)).move(x, y, z))
    return dict(geo=join(g), col=[cbox(0, -.3, -.75, 2, .3, 1.25), cbox(1.84, .23, -.8, .16, .23, 1.2), cbox(-1.84, .23, -.8, .16, .23, 1.2)], ground=None, cull=True, note='intact end z=-2, ragged edge around z=+0.5..1.2')
@prop
def bridge_pier():
    H = 10.0; f = lambda y: (lambda t: (1.9 + .40 * t ** 1.3, .95 + .45 * t ** 1.3))((-.6 - y) / H); r = RNG(9); g = []; y = -1.55; k = 0; C = [(-.90, .30, 2.02, 1.12), (-1.24, .34, 1.90, 1.00), (-1.55, .28, 1.78, .90)]
    for i, (yy, h, x, z) in enumerate(C):
        for s in (-1, 0, 1): g.append(block(x * 2 / 3 - .01, h - .01, z * 2, 700 + i * 3 + s, .04, .4, 'stone_carved', ST, skew=.004).move(s * x * 2 / 3, yy + h / 2, 0))
    P = [(sx * (f(y)[0] - .12), y, sz * (f(y)[1] - .10)) for sx in (-1, 1) for y in (-10.6, -1.5) for sz in (-1, 1)]; g.append(hexa(P, .02, 'masonry', SL * .95, jit=0, var=0))
    y = -1.56
    while y > -10.3:
        h = r.uniform(.98, 1.28); h = min(h, y + 10.6); X, Z = f(y - h / 2)
        for sx in (-1, 1):
            for sz in (-1, 1): L, M = ((.95, .60) if (k + (sx > 0)) % 2 else (.60, .85)); L *= r.uniform(.9, 1.15); g.append(block(L, h - .015, M, 800 + int(r.integers(99999)), .045, .4, 'stone_carved', ST, skew=.006, taper=.03 * 0).move(sx * (X - L / 2), y - h / 2, sz * (Z - M / 2)))
        y -= h; k += 1
    X, Z = f(-3.3)
    for s, a in ((1, 0), (-1, 180)): g += [box(1.72, 1.72, .22, .05, tint=ST).move(0, -3.3, Z - .06).rot('y', a), glyph(1.36, 1.36, 15 if s > 0 else 1, .08, .04, GT).move(0, -3.3, Z + .08).rot('y', a)]
    return dict(geo=join(g), col=[cbox(0, -1.1, 0, 2.0, .5, 1.05), cbox(0, -6.1, 0, 2.35, 4.5, 1.3)], ground=None, cull=True, note='hangs below the deck: top y=-0.6, foot y=-10.6; bridge runs along Z')


@prop
def pedestal():
    g = [box(.92, .14, .92, .03, tint=ST).move(0, .07, 0), box(.76, .10, .76, .03, tint=SL).move(0, .19, 0), hexa([(x * w, y, z * w) for x in (-1, 1) for y, w in ((.24, .30), (.80, .24)) for z in (-1, 1)], .035, tint=ST, jit=.003), box(.62, .09, .62, .02, tint=SL).move(0, .83, 0), box(.74, .13, .74, .03, tint=ST).move(0, .94, 0), box(.60, .02, .60, .005, 'bronze', BR).move(0, .775, 0)]
    g.append(around(lambda k: glyph(.32, .32, (15, 8, 12, 3)[k], .04, .02, GT).rot('x', -6).move(0, .52, .29))); g.append(rings(0, [(.27, .06, .035, 'stone_carved', SL), (.20, .025, .025, 'bronze', BR), (.12, .02, .02, 'glow', GL)], 24).rot('x', -90).move(0, 1.0, 0))
    return dict(geo=join(g), col=[cbox(0, .5, 0, .37, .5, .37)], note='relic rests at (0, 1.02, 0)')


def heart(P, k=1.0):
    d = smin(sd_ell(P, (-.036, .150, 0), (.052, .056, .044)), sd_ell(P, (.034, .158, .004), (.050, .052, .042)), .03); d = smin(d, sd_ell(P, (.002, .098, 0), (.058, .070, .044)), .04); return smin(d, sd_cap(P, (.004, .07, 0), (.012, .022, .002), .034, .010), .03) * k


@prop
def relic():
    r = RNG(2); core = sculpt(lambda P: heart(P) + .004 * np.abs(noise3(P * 26, 4)), (-.12, 0, -.08), (.12, .24, .08), 60, 300, 'crystal', 12, (1, 1, 1), ao=.4, wear=0); core.uv *= 4; paint(core, lambda p: mixc((.45, 1, .85), (.04, .45, .42), np.hypot(p[:, 0], p[:, 1] - .12) / .09)); g = [core]
    T = bvh(core)
    def wrap(path, w):                                        # bronze strap hugging the crystal
        Q = []
        for p in resample(path, 11): p = np.array(p); c = np.array([0, .115, 0]); d = nz(p - c); h = T.ray_cast(Vector(c + d * .3), Vector(-d), .4); Q.append(np.array(h[0]) + d * .002 if h[0] else p)
        return tube(Q, w, 4, 'bronze', tint=BR, flat=.7, ang=50)
    for s in (-1, 1): g += [wrap([(.0, .22, .03 * s), (.05, .17, .06 * s), (.05, .10, .06 * s), (.012, .02, .02 * s)], (.005, .004)), wrap([(-.0, .21, .03 * s), (-.06, .16, .05 * s), (-.045, .08, .06 * s), (.012, .025, .015 * s)], (.005, .004)), wrap([(-.09, .13, .0), (-.05, .12, .06 * s), (.05, .125, .06 * s), (.09, .14, 0)], (.0045, .0045))]
    g.append(lathe([(.004, .0), (.016, .006), (.020, .018), (.014, .030), (.017, .036), (.010, .046)], 10, 'bronze', tint=BR, ang=40).move(.012, 0, .002))
    for x, y, a, h in ((-.022, .195, 16, .05), (.030, .200, -14, .042), (.004, .192, 3, .030)): g.append(lathe([(.013, 0), (.013, h * .3), (.017, h * .35), (.017, h * .55), (.012, h * .6), (.011, h), (.015, h * 1.02), (.015, h * 1.16), (.008, h * 1.16)], 7, 'bronze', tint=BR, ang=40).rot('z', a).move(x, y, 0))
    for s in (-1, 1): g.append(join([sweep(rect(.008, .007, .002), .024, n=14, mat='bronze', tint=BR), sweep(rect(.004, .005), .016, n=10, mat='glow', tint=GL, ao=0), lathe([(.007, -.004), (.008, .004), (0, .009)], 6, 'bronze', tint=BR).rot('x', 90)] + [plain(.007, .008, .006, 'bronze', BR).move(0, .030, 0).rot('z', 45 * k) for k in range(8)]).move(0, .128, .050).rot('y', 0 if s > 0 else 180))
    return dict(geo=join(g), col=[], note='0.25 m, stands on its bronze spike', maxd=.05)
@prop
def relic_shard():
    r = RNG(5); g = [shard(.17, .034, 5, (.05, .45, .42), (.55, 1, .9), (.10, .75, .66)).rot('z', -12), shard(.10, .022, 6, (.05, .45, .42), (.5, 1, .9), (.10, .7, .62)).rot('z', 24).move(-.02, 0, .01)]
    g.append(tube(resample([(-.045, .03, .03), (0, .045, .045), (.045, .06, .025), (.055, .085, -.015), (.03, .11, -.045)], 9), (.007, .004), 5, 'bronze', tint=BR, flat=.6)); g.append(lathe([(.034, -.006), (.044, .004), (.042, .020), (.034, .026)], 9, 'bronze', tint=BR, ang=40)); return dict(geo=join(g), col=[], maxd=.05)


@prop
def tablet():
    g = [block(.96, .16, .52, 21, .03, .5, 'stone_carved', SD).move(0, .08, 0), hexa([(x * w, y, z * d) for x in (-1, 1) for y, w, d in ((.14, .39, .12), (1.06, .33, .085)) for z in (-1, 1)], .03, tint=ST, seed=3)]
    g.append(hexa([(x * w, y, z * .085) for x in (-1, 1) for y, w in ((1.045, .33), (1.21, .15)) for z in (-1, 1)], .025, tint=ST, seed=4)); t = np.degrees(np.arctan(.035 / .92))
    for y, h, c in ((.90, .25, 0), (.625, .25, 10), (.35, .25, 13)): g.append(glyph(.54, h, c, .03, .012, GT).rot('x', -t).move(0, y, .122 - .035 * (y - .14) / .92 + .002))
    g.append(join([glyph(.13, .13, 15, .03, .01, GT), rings(-.01, [(.085, .016, .016, 'bronze', BR)], 16)]).move(0, 1.115, .092)); return dict(geo=join(g + [scatter(4, 8, .45, .6, .04, .1, ST)]), col=[cbox(0, .6, 0, .40, .6, .14)])


def figure(P, ox=.55):
    """Hooded keeper: bell robe with chiselled folds, short mantle, calm mask face. Right arm rests on the beast."""
    x, y, z = P[..., 0] - ox, P[..., 1], P[..., 2]; Q = np.stack([x, y, z], -1); th = np.arctan2(x, z + .02)
    yk = [-.1, 0, .5, 1.45, 1.9, 2.18, 2.34, 2.46]; rx = np.interp(y, yk, [.58, .56, .44, .31, .35, .37, .20, .10]); rz = np.interp(y, yk, [.46, .44, .35, .23, .25, .22, .15, .10])
    fold = np.abs(np.sin(th * 5.5 + .5 * np.sin(y * 2.2) + .3)) ** .7; amp = np.interp(y, [0, 1.3, 1.6, 2.0], [.17, .07, .03, 0]); m = 1 - amp * (1 - fold) - .06 * np.exp(-((y - 1.45) / .035) ** 2)
    d = np.maximum((np.hypot(x / (rx * m), z / (rz * m)) - 1) * np.minimum(rx, rz) * .8, np.maximum(-y - .1, y - 2.50))
    belt = np.maximum((np.hypot(x / .335, z / .255) - 1) * .25, np.abs(y - 1.45) - .045); d = np.minimum(d, belt)
    ym = y + .10 * np.cos(th) - .05 * np.abs(np.sin(th * 4)); rm = np.interp(ym, [1.82, 1.9, 2.3, 2.5], [.50, .49, .32, .13]); mant = np.maximum((np.hypot(x / rm, z / (rm * .76)) - 1) * rm * .7, 1.86 - ym); d = smin(d, np.maximum(mant, y - 2.52), .05)
    hood = sd_ell(Q, (0, 2.64, -.02), (.205, .27, .235)); hood = smin(hood, sd_cap(Q, (0, 2.80, -.06), (0, 2.87, -.18), .10, .03), .12); hood = smin(hood, sd_ell(Q, (0, 2.42, .0), (.22, .13, .19)), .08); hood = smax(hood, -sd_ell(Q, (0, 2.62, .23), (.130, .205, .20)), .03)
    face = sd_ell(Q, (0, 2.62, .05), (.105, .165, .125)); face = smin(face, sd_cap(Q, (0, 2.68, .165), (0, 2.595, .190), .014, .022), .025); face = smin(face, sd_cap(Q, (-.06, 2.70, .150), (.06, 2.70, .150), .012), .02)
    for s in (-1, 1): face = smax(face, -sd_ell(Q, (s * .045, 2.665, .178), (.030, .014, .022)), .012)
    face = smax(face, -sd_ell(Q, (0, 2.545, .172), (.034, .006, .02)), .008); d = np.minimum(d, np.minimum(hood, face))
    def arm(d, a, b, c, sag):
        d = smin(d, sd_cap(Q, a, b, .135, .125), .09); sl = sd_cap(Q, b, c, .115, .125); w = nz(np.array(c) - np.array(b)); sl = smin(sl, sd_cap(Q, np.array(c) - w * .03 - [0, .03, 0], np.array(c) - w * .10 - [0, sag, 0], .10, .035), .12)
        sl = smax(sl, -sd_cap(Q, np.array(c) - w * .02, np.array(c) + w * .2, .085), .02); return smin(d, sl, .05), w
    d, w = arm(d, (-.33, 2.10, .0), (-.52, 1.76, .12), (-.80, 1.80, .20), .26); h = np.array((-.93, 1.83, .22)); d = smin(d, sd_ell(Q, h, (.10, .045, .075)), .04); d = smin(d, sd_cap(Q, h + [.05, 0, 0], (-.80, 1.80, .20), .045), .04)
    for k in range(4): d = smin(d, sd_cap(Q, h + [-.05, .0, -.05 + .034 * k], h + [-.17 + .02 * abs(k - 1.4), -.055, -.055 + .038 * k], .021, .016), .016)
    d, w = arm(d, (.33, 2.10, .0), (.47, 1.72, .10), (.40, 1.62, .34), .30); h = np.array((.415, 1.63, .44)); d = smin(d, sd_ell(Q, h, (.055, .062, .055)), .03)
    for k in range(4): d = smin(d, sd_cap(Q, h + [.04, -.045 + .03 * k, .045], h + [-.045, -.045 + .03 * k, .062], .018), .012)
    return d


def beast(P, ox=-.62, head=True):
    """Seated guardian: wolf muzzle, lynx ears, badger bulk, raven-feather mane."""
    x, y, z = P[..., 0] - ox, P[..., 1], P[..., 2]; Q = np.stack([np.abs(x), y, z], -1); C = np.stack([x, y, z], -1)
    d = sd_ell(C, (0, .46, -.34), (.41, .46, .46)); d = smin(d, sd_cap(C, (0, .60, -.24), (0, 1.32, .08), .36, .34), .20); d = smin(d, sd_ell(C, (0, 1.16, .18), (.34, .42, .28)), .14)
    d = smin(d, sd_ell(Q, (.31, .40, -.10), (.18, .36, .36)), .07); d = smin(d, sd_cap(Q, (.35, .10, .02), (.35, .07, .26), .10, .085), .06); d = smin(d, sd_ell(Q, (.35, .06, .33), (.115, .085, .15)), .05)
    d = smin(d, sd_cap(Q, (.22, 1.10, .24), (.21, .62, .33), .155, .105), .09); d = smin(d, sd_cap(Q, (.21, .62, .33), (.205, .14, .37), .105, .092), .04); d = smin(d, sd_ell(Q, (.205, .07, .47), (.125, .095, .165)), .05)
    for k in range(3): d = smax(d, .012 - np.linalg.norm(np.stack([Q[..., 0] - .205 - (k - 1) * .062, np.maximum(np.abs(y - .07) - .07, 0) * .5, np.maximum(np.abs(z - .60) - .07, 0)], -1), axis=-1), .02); d = smax(d, .012 - np.linalg.norm(np.stack([Q[..., 0] - .35 - (k - 1) * .056, np.maximum(np.abs(y - .06) - .07, 0) * .5, np.maximum(np.abs(z - .45) - .06, 0)], -1), axis=-1), .02)
    nk = sd_cap(C, (0, 1.30, .06), (0, 1.88, .22), .335, .235); th = np.arctan2(x, z - .1); v = y * 4.6 + .42 * np.abs(((th * 3.2) % 2) - 1); fr = v - np.floor(v); mask = np.clip(np.minimum((y - .95) * 3, (2.15 - y) * 5), 0, 1) * np.clip(1.6 - np.abs(z - .1) * .0, 0, 1)
    d = smin(d, nk, .10); d = d - mask * .050 * (1 - fr) ** 1.0 + mask * .014
    if head:
        hd = sd_ell(C, (0, 2.03, .34), (.205, .185, .235)); hd = smin(hd, sd_cap(C, (0, 1.99, .48), (0, 1.945, .73), .125, .078), .07); hd = smin(hd, sd_cap(C, (0, 1.90, .44), (0, 1.875, .66), .095, .055), .03)
        hd = smin(hd, sd_ell(C, (0, 1.985, .795), (.050, .036, .030)), .02); hd = smin(hd, sd_cap(Q, (.035, 2.115, .52), (.150, 2.150, .40), .040, .035), .03); hd = smax(hd, -sd_ell(Q, (.100, 2.065, .530), (.046, .022, .040)), .015)
        hd = smax(hd, .010 - np.maximum(np.maximum(np.abs(y - 1.915 - (z - .7) * .12), np.abs(z - .66) - .13), 0) - 9 * (np.abs(x) < .0), .02)
        ear = sd_ell(Q, (.150, 2.225, .25), (.080, .150, .045), rotm('z', -24)); ear = smax(ear, -sd_ell(Q, (.155, 2.225, .295), (.050, .108, .035), rotm('z', -24)), .015); hd = smin(hd, ear, .03); hd = smin(hd, sd_cap(Q, (.17, 1.98, .28), (.27, 1.82, .22), .085, .02), .05); d = smin(d, hd, .06)
    return np.maximum(d, -y - .1)


def plinth(seed=5):
    g = [courses(2.75, .20, 1.72, .2, 1.0, seed, tint=ST), courses(2.52, .28, 1.50, .28, 1.3, seed + 1, tint=SD, jz=.0).move(0, .17, 0)]
    for i, c in enumerate((4, 8, 5, 0, 6, 8, 7)): g.append(glyph(.30, .22, c, .05, .015, GT).move(-1.05 + .35 * i, .305, .775))
    return g


@prop
def statue_pair():
    y0 = .44; f = sculpt(lambda P: np.minimum(figure(P - np.array([0, y0, 0], np.float32)), 9) + .008 * fbm3(P * 7, 2, 3), (-.55, y0 - .06, -.62), (1.30, 3.56, .62), 205, 4500, 'stone_carved', 50, SL * .92, seed=1)
    b = sculpt(lambda P: beast(P - np.array([0, y0, 0], np.float32)) + .008 * fbm3(P * 7, 2, 4), (-1.22, y0 - .06, -.90), (.02, 2.98, .95), 170, 4600, 'stone_carved', 50, SL * .84, seed=2); g = plinth() + [f, b]
    st = [(1.02, y0, .46), (.975, 1.63 + y0, .455), (.95, 2.55 + y0, .45)]; g.append(tube(resample(st, 4), (.036, .030), 7, 'stone_carved', tint=SL)); C = (.945, 2.75 + y0, .45)
    g.append(join([sweep(rect(.05, .06, .012), .20, n=22, tint=SL), sweep(rect(.03, .05, .008), .135, n=18, mat='bronze', tint=BR), sweep(rect(.022, .03), .085, n=14, mat='glow', tint=GL, ao=0, wear=0)]).move(*C))
    g.append(join([shard(.10, .030, 6, (.05, .5, .45), (.5, 1, .9), (.10, .75, .65)).rot('x', 22).move(0, -.05, 0)]).move(-.62, 2.13 + y0, .54)); g.append(tube(resample([(-.62, .16 + y0, -.72), (-1.02, .10 + y0, -.55), (-1.10, .09 + y0, -.10), (-1.02, .08 + y0, .30), (-.90, .07 + y0, .55)], 12), (.10, .11, .10, .07, .02), 7, 'stone_carved', tint=SL * .84, bump=.05))
    return dict(geo=join(g), col=[cbox(0, .23, 0, 1.36, .23, .85), cbox(.55, 1.9, 0, .42, 1.5, .34), cbox(-.62, 1.3, 0, .40, .90, .60)], cull=True, maxd=.9, note='faces +Z')


def biggest(g):
    """Drops fragments a cut leaves floating: keeps the largest connected piece."""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    _, w = np.unique(np.round(g.v, 5), axis=0, return_inverse=True); F = w.ravel()[g.f]; n = F.max() + 1; a = np.r_[F[:, 0], F[:, 1]]; b = np.r_[F[:, 1], F[:, 2]]
    l = connected_components(coo_matrix((np.ones(len(a)), (a, b)), (n, n)), directed=False)[1][F[:, 0]]; g.keep(l == np.bincount(l).argmax()); return g


@prop
def statue_broken():
    y0 = .44; r = RNG(5); cut = lambda P: P[..., 1] - (1.62 + .22 * noise3(P * 2.4, 3) - .55 * (P[..., 0] - .55)) - y0
    f = sculpt(lambda P: smax(figure(P - np.array([0, y0, 0], np.float32)), cut(P), .02) + .010 * fbm3(P * 7, 2, 3), (-.30, y0 - .06, -.62), (1.30, 2.6, .62), 120, 1000, 'stone_carved', 45, SL * .85, seed=1)
    b = sculpt(lambda P: smax(beast(P - np.array([0, y0, 0], np.float32)), P[..., 0] * .5 + P[..., 1] - 2.02 - .20 * noise3(P * 2.2, 8), .02) + .010 * fbm3(P * 7, 2, 4), (-1.22, y0 - .06, -.90), (.02, 2.98, .95), 130, 1150, 'stone_carved', 45, SL * .78, seed=2)
    hd = sculpt(lambda P: np.maximum(beast(P + np.array([-.62, 0, 0], np.float32)), 1.80 - P[..., 1] - .3 * P[..., 2] + .10 * noise3(P * 4, 5)), (-.42, 1.45, -.1), (.42, 2.55, .92), 90, 600, 'stone_carved', 48, SL * .84, seed=6).move(0, -1.98, -.35).rot('z', 64).rot('x', -12).rot('y', 38).move(-.55, .25, 1.45); g = plinth(15) + [biggest(f), biggest(b), biggest(hd)]
    for i, (x, z, s) in enumerate([(.35, 1.25, .42), (1.0, 1.15, .30), (1.55, .5, .36), (-1.6, .75, .30), (.75, 1.6, .22), (-1.45, -.6, .25)]): g.append(block(s, s * .75, s * .9, 95 + i, .03, 1, 'stone_carved', SL * .85, skew=.1).rot(r.normal(size=3), r.uniform(5, 40)).move(x, s * .33, z))
    return dict(geo=join(g + [scatter(7, 19, 1.4, 1.9, .05, .16, ST, sz=.8)]), col=[cbox(0, .23, 0, 1.36, .23, .85), cbox(.55, 1.2, 0, .45, .8, .38), cbox(-.62, 1.05, 0, .38, .65, .58), cbox(-.55, .25, 1.45, .32, .25, .35)], cull=True, maxd=.9)


@prop
def conduit():
    g = [box(.86, .12, .86, .03, tint=ST).move(0, .06, 0), box(.70, .09, .70, .025, tint=SL).move(0, .165, 0), lathe([(.33, .21), (.27, .30), (.25, .50), (.29, .58), (.31, .60)], 8, 'stone_carved', tint=ST, ang=30, a0=np.pi / 8), lathe([(.315, .60), (.33, .615), (.33, .64), (.30, .65), (0, .65)], 20, 'bronze', tint=BR, ang=35, cap0=False, cap1=False)]
    g.append(sweep(rect(.022, .016), .285, n=24, mat='glow', tint=GL, ao=0, wear=0).rot('x', 90).move(0, .655, 0))
    for k in range(4): g.append(join([box(.055, .52, .07, .012, 'bronze', BR).move(0, .86, .305), box(.09, .05, .12, .012, 'bronze', BR).move(0, .62, .30), box(.05, .05, .34, .012, 'bronze', BR).move(0, 1.115, .16)]).rot('y', 45 + 90 * k)); g.append(glyph(.17, .17, (1, 12, 14, 15)[k], .03, .012, GT).move(0, .42, .255).rot('y', 90 * k))
    g.append(lathe([(.10, 1.09), (.13, 1.11), (.13, 1.16), (.07, 1.18), (.05, 1.24), (0, 1.25)], 12, 'bronze', tint=BR, ang=35)); d = []
    for k in range(8): d.append(glyph(.188, .34, (4, 0, 5, 1, 6, 11, 7, 2)[k], .03, .012, GT * 1.1).move(0, 0, .245).rot('y', 45 * k))
    d.append(lathe([(.18, -.185), (.232, -.18), (.24, -.17)], 8, 'bronze', tint=BR, ang=20, a0=np.pi / 8)); 
    for y in (-.185, .185): d.append(lathe([(.225, y - .012), (.252, y - .008), (.252, y + .008), (.225, y + .012)], 16, 'bronze', tint=BR, ang=35))
    d.append(lathe([(.205, -.17), (.205, .17)], 8, 'glow', tint=GL * .5, ao=0, wear=0, a0=np.pi / 8, cap0=False, cap1=False))
    return dict(geo=join(g), kids=dict(conduit_drum=((0, .86, 0), join(d), None, 'rotates about local Y, 8 faces, 45 degrees per detent')), col=[cbox(0, .62, 0, .36, .62, .36)], note='interaction height 0.86 m')


@prop
def floor_ring():
    g = []; H = .05; 
    def flat(r0, r1, n, m, t, y=H, a0=0, a1=360, b=.02): return sweep([(-(r1 - r0) / 2, 0), ((r1 - r0) / 2, 0), ((r1 - r0) / 2 - b, y), (-(r1 - r0) / 2 + b, y)], (r0 + r1) / 2, a0, a1, n, m, 25, tint=t)
    g += [flat(7.45, 8.0, 48, 'stone_carved', ST, .045), flat(7.32, 7.42, 48, 'bronze', BR, .05, b=.01)]; r = RNG(4)
    for k in range(16): a = 22.5 * k; g.append(flat(5.62, 7.26, 3, 'stone_carved', ST * r.uniform(.85, 1.1), .040, a + .5, a + 22.0)); c = [4, 0, 1, 13, 5, 0, 8, 13, 6, 0, 15, 13, 7, 0, 2, 13][k]; t = np.radians(a + 11.25); g.append(glyph(1.05, 1.05, c, .03, .02, GT).rot('z', a + 11.25 - 90).move(6.44 * np.cos(t), 6.44 * np.sin(t), .050))
    g += [flat(5.45, 5.57, 40, 'bronze', BR, .05, b=.01), flat(5.36, 5.40, 40, 'glow', GL, .046, b=.0)]
    for k in range(12): a = 30 * k; g.append(flat(3.32, 5.30, 3, 'stone_carved', SL * r.uniform(.78, .95), .038, a + .7, a + 29.3))
    for k in range(6):                                        # three-fold interlaced bond: bronze spokes that bend between rings
        for s in (-1, 1): t = np.radians(60 * k + 30 + s * np.linspace(0, 26, 7)); q = np.linspace(3.36, 5.26, 7); P = np.column_stack([q * np.cos(t), q * np.sin(t)]); d = nz(np.gradient(P, axis=0)); n = np.column_stack([-d[:, 1], d[:, 0]]) * .05; V = np.vstack([np.column_stack([P + n, np.full(7, .046)]), np.column_stack([P - n, np.full(7, .046)])]); F = [f for i in range(6) for f in ((i, i + 7, i + 1), (i + 1, i + 7, i + 8))]; m = Geo(V, F, 'bronze', 30, BR); m.uvbox(); g.append(m if m.fn()[:, 2].sum() > 0 else (setattr(m, 'f', m.f[:, ::-1]), setattr(m, 'uv', m.uv[:, ::-1]), m)[2])
    g += [flat(3.18, 3.28, 32, 'bronze', BR, .05, b=.01), flat(3.10, 3.14, 32, 'glow', GL, .046, b=0)]
    for k in range(8): a = 45 * k; g.append(flat(1.45, 3.05, 4, 'stone_carved', ST * r.uniform(.85, 1.05), .040, a + .8, a + 44.2)); t = np.radians(a + 22.5); g.append(glyph(.72, .72, (3, 9, 12, 9, 3, 9, 14, 9)[k], .03, .02, GT).rot('z', a - 67.5).move(2.25 * np.cos(t), 2.25 * np.sin(t), .050))
    g += [flat(1.30, 1.42, 30, 'bronze', BR, .05, b=.01), flat(.02, 1.27, 24, 'stone_carved', SL, .042), glyph(1.45, 1.45, 15, .03, .02, GT).move(0, 0, .055)]
    g = join(g); g = g.keep(g.v[g.f][:, :, 2].max(1) > 1e-3)
    return dict(geo=g.rot('x', -90), col=[], ao_min=.3, maxd=.25, note='16 m across, 5.5 cm proud; flush walkable decoration, no collider needed')


@prop
def warden_gate():
    g = []; r = RNG(77); Z = .95
    for s in (-1, 1):
        # outer mass: rough stacked courses, stepped and broken towards the top; inner jamb: dressed pilaster with panels
        g.append(courses(2.05, 8.1, 2.1, 1.02, 1.12, 700 + s, tint=SD, jz=.16, bevel=.06, chip=.15).move(s * 4.50, 0, -.05)); g.append(courses(1.35, 1.35, 1.7, .68, .9, 710 + s, tint=SD, jz=.12, bevel=.06, chip=.1).move(s * 4.45, 8.1, -.1))
        g.append(block(.95, .70, 2.55, 720 + s, .06, .5, 'stone_carved', ST).move(s * 3.02, .35, .1)); g.append(plain(.92, 6.0, 2.1, tint=ST, seed=s + 5).move(s * 2.99, 3.60, 0))
        for i, c in enumerate(((4, 0, 8, 13, 5), (6, 10, 3, 13, 7))[s > 0]):
            y = 1.28 + 1.14 * i; g.append(hexa([(s * 2.99 + a * .49, y + b * .55, Z + (0 if d < 0 else .20)) for a in (-1, 1) for b in (-1, 1) for d in (-1, 1)], .035, tint=ST, seed=730 + i * 2 + (s > 0))); g.append(glyph(.74, .86, c, .06, .035, GT).move(s * 2.99, y, Z + .235))
            g.append(plate(1.5, .90, .06, .03, tint=ST, seed=i).rot('y', -s * 90).move(s * 2.52, y, 0)); g.append(glyph(.52, .62, (1, 9, 12, 14, 15)[i], .05, .03, GT).rot('y', -s * 90).move(s * 2.495, y, 0))
        g.append(block(1.12, .30, 2.45, 760 + s, .05, .3, 'stone_carved', SL).move(s * 3.02, 6.72 - .37, .08)); g.append(box(.05, 5.6, .05, .01, 'bronze', BR).move(s * 2.535, 3.65, Z + .10))
        for i, (x, y, z, q) in enumerate([(5.35, .30, 1.15, .62), (5.0, 9.65, .1, .55)]): g.append(block(q * 1.2, q, q, 770 + i + 9 * (s > 0), .05, .9, 'stone_carved', SD, skew=.05).rot('y', r.uniform(-30, 30)).move(s * x, y, z))
    # lintel: flared beam of wedge blocks carrying seven panels, then a crest with the great ring
    n = 7; W0, W1 = 3.75, 4.35
    for i in range(n):
        a, b = -1 + 2 * i / n, -1 + 2 * (i + 1) / n; q = .006; P = [((x0 if k == 0 else x1) + (q if k == 0 else -q), y, z) for k in (0, 1) for y, x0, x1, zz in ((6.50, a * W0, b * W0, 1.22), (7.92, a * W1, b * W1, 1.48)) for z in (-1.15, zz)]
        g.append(hexa(P, .05, tint=ST, seed=780 + i)); m = (a + b) / 2; t = np.degrees(np.arctan(.26 / 1.42)); g.append(glyph(.92, .98, (4, 11, 6, 15, 7, 12, 5)[i], .06, .035, GT).rot('x', t).move(m * 4.05, 7.20, 1.40))
    for i in range(5): g.append(block(1.72 + .02 * (i % 2), .42, 2.75, 790 + i, .05, .4, 'stone_carved', SL, skew=.004).move(-3.48 + 1.74 * i, 8.13, .18))
    g.append(box(8.3, .05, .05, .01, 'bronze', BR).move(0, 7.955, 1.50)); C = (0, 8.60, .30)
    for i in range(7): g.append(wedge(180 / 7 * i, 180 / 7 * (i + 1), .98, 1.42 + .05 * (i % 2), 1.35, .04, tint=ST, seed=800 + i).move(*C).move(0, -.28, 0))
    g.append(join([sweep(rect(.10, .16, .02), .90, 0, 180, 16, 'bronze', 35, tint=BR), sweep(rect(.05, .10), .76, 0, 180, 16, 'glow', tint=GL, ao=0, wear=0), hexa([(x, y, z) for x in (-.84, .84) for y in (0, .78) for z in (-.3, .3)], .03, tint=SD, jit=0)]).move(0, 8.32, .62)); g.append(glyph(.72, .72, 2, .08, .03, GT).move(0, 8.71, 1.02))
    for s in (-1, 1): g.append(courses(2.2, .80, 1.7, .4, 1.1, 820 + s, tint=SD, jz=.10, bevel=.05, chip=.2).move(s * 2.65, 8.33, -.1)); g.append(block(.72, .62, .8, 826 + s, .05, .9, 'stone_carved', SD).move(s * 2.2, 9.42, .05))
    for i in range(3): g.append(block(1.62, .16, 2.5, 830 + i, .03, .3, 'paving' if 0 else 'stone_carved', ST, skew=.004).move((i - 1) * 1.64, -.02, .05))
    mo = [m for m in [moss_on(join(g), 7, 5, .15, .40, .05, min_up=.8, tint=(.55, .75, .62))] if m]
    def leaf(s):                                              # s = +1 left leaf (+X), local origin on the hinge line, extends toward the centre
        L = []; X = lambda x: -s * x; w = 2.49; L.append(box(w, 6.42, .30, .03, tint=SD).move(X(w / 2), 3.24, 0))
        for x in (.14, w - .13): L.append(plate(.24, 6.3, .06, .03, tint=ST).move(X(x), 3.24, .20))
        for y in (.22, 1.02, 5.44, 6.26): L.append(plate(w - .5, .30, .06, .03, tint=ST, seed=int(y * 9)).move(X(w / 2), y, .20))
        for y, c in ((.62, (0, 13)), (5.85, (10, 0))): L += [glyph(.62, .44, c[k], .04, .02, GT).move(X(.72 + 1.02 * k), y, .185) for k in (0, 1)]
        for k, (x, y, c) in enumerate(((.62, 1.52, 4 if s > 0 else 6), (.62, 4.94, 5 if s > 0 else 7))): L.append(glyph(.52, .52, c, .04, .02, GT).move(X(x), y, .185))
        cx = X(2.5); a0, a1 = (-90, 90) if s > 0 else (90, 270); cy = 3.23; dd = 1.2
        lock = [sweep([(-.14, 0), (.14, 0), (.11, .17), (-.11, .17)], 1.82, a0 + .4, a1 - .4, 16, 'stone_carved', 30, tint=SL), sweep([(-.05, 0), (.05, 0), (.035, .20), (-.035, .20)], 1.62, a0 + .4, a1 - .4, 16, 'bronze', 30, tint=BR), sweep([(-.40, 0), (.40, 0), (.40, .09), (-.40, .09)], 1.16, a0 + .4, a1 - .4, 16, 'stone_carved', 30, tint=ST), sweep([(-.02, 0), (.02, 0), (.02, .125), (-.02, .125)], 1.535, a0 + .4, a1 - .4, 16, 'glow', 30, tint=GL, ao=0, wear=0), sweep([(-.06, 0), (.06, 0), (.045, .22), (-.045, .22)], .70, a0 + .4, a1 - .4, 12, 'bronze', 30, tint=BR), sweep([(-.31, 0), (.31, 0), (.31, .15), (-.31, .15)], .32, a0 + .6, a1 - .6, 14, 'stone_carved', 30, tint=SL)]
        for k in range(5): a = a0 + 18 + 36 * k; t = np.radians(a); lock.append(glyph(.50, .56, ((1, 9, 3, 12, 14), (11, 13, 8, 0, 2))[s > 0][k], .04, .02, GT).rot('z', a - 90).move(1.15 * np.cos(t), 1.15 * np.sin(t), .125))
        lock.append(glyph(.42, .84, 15, .05, .02, GT, crop=(.5, 1) if s > 0 else (0, .5)).move(s * .215, 0, .20))
        for k in range(4): a = a0 + 22.5 + 45 * k; t = np.radians(a); lock.append(plain(.15, .24, .10, 'bronze', BR).rot('z', a - 90).move(1.90 * np.cos(t), 1.90 * np.sin(t), .17))
        L.append(join(lock).move(cx, cy, .15))
        for y in (.75, 5.7): L.append(plate(.95, .16, .08, .025, 'bronze', BR).move(X(.50), y + (.31 if y < 3 else -.31), .22))
        return join(L)
    zd = .18; kids = dict(warden_gate_door_l=((2.5, 0, zd), leaf(1), None, 'hinge on local Y: -100 deg swings it open toward -Z (away from the front); or slide +X 2.4 m into the wall'), warden_gate_door_r=((-2.5, 0, zd), leaf(-1), None, 'hinge on local Y: +100 deg swings it open toward -Z; or slide -X 2.4 m into the wall'))
    return dict(geo=join(g + mo), kids=kids, cull=True, maxd=1.6, col=[cbox(s * 4.0, 4.5, 0, 1.5, 4.5, 1.15) for s in (-1, 1)] + [cbox(0, 8.0, 0, 4.4, 1.5, 1.2)], note='opening 5.0 x 6.5 m, passage along Z, front +Z. Closed-door collider: centre (0, 3.25, 0.18) half (2.5, 3.25, 0.2)')


@prop
def first_seal():
    CY = 4.2; g = []; r = RNG(31); D = 1.5
    # stepped base, front and back flights
    for i in range(6):
        y = .2 * (i + 1); z = 1.25 + .4 * (5 - i)
        for s in (-1, 1):
            e = np.array([[-6.0, -2.0, 1.9, 6.0], [-6.0, .3, 6.0]][i % 2]); e[1:-1] += r.uniform(-.5, .5, len(e) - 2)
            for a, b in zip(e, e[1:]): g.append(block(b - a - .012, .26, .50, int(r.integers(1e6)), .028, .15, 'stone_carved', ST, skew=.002).move((a + b) / 2, y - .13, s * (z - .25)))
    for i in range(4): g.append(block(2.98, .26, 2.0, 40 + i, .03, .3, 'stone_carved', SL, skew=.0015).move(-4.5 + 3.0 * i, 1.07, 0))
    # fixed outer ring
    n = 16; a0, a1 = -42, 222; gl = [0, 4, 13, 5, 10, 1, 8, 2, 15, 8, 1, 10, 6, 13, 7, 0]
    for i in range(n):
        a, b = a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n; t = np.radians((a + b) / 2); g.append(wedge(a, b, 5.18, 6.0 + .07 * (i % 2), D + .10 * (i % 2), .05, .02, tint=ST, seed=900 + i).move(0, CY, 0))
        for s in (0, 180): g.append(glyph(.92, .56, gl[i], .06, .03, GT).rot('z', (a + b) / 2 - 90).move(5.60 * np.cos(t), 5.60 * np.sin(t), D / 2 + .05 * (i % 2) + .045).rot('y', s).move(0, CY, 0))
    for s in (-1, 1): g.append(sweep(rect(.05, .06), 5.20, a0, a1, 30, 'bronze', 35, tint=BR, caps=False).move(0, CY, s * (D / 2 + .01)))
    for k in range(5): t = np.radians(90 + (k - 2) * 24); g.append(shard(.95 - .16 * abs(k - 2), .15 - .02 * abs(k - 2), 50 + k, (.02, .35, .32), (.4, 1, .9), (.05, .60, .52)).rot('z', np.degrees(t) - 90).move(6.0 * np.cos(t), CY + 6.0 * np.sin(t), 0))
    # flanking towers
    for s in (-1, 1):
        g += [courses(1.7, 2.6, 3.2, .85, 1.9, 60 + s, tint=SD, bevel=.05, chip=.25, batter=.10).move(s * 6.15, 0, 0), courses(1.25, 1.5, 2.2, .75, 1.9, 64 + s, tint=ST, bevel=.05, chip=.4, batter=.10).move(s * 6.35, 2.6, 0), block(1.4, .3, 1.9, 68 + s, .05, .4, 'stone_carved', SL).move(s * 6.35, 4.22, 0)]
        for q in (0, 180): g.append(glyph(.86, .86, 3 if s > 0 else 8, .08, .03, GT).move(s * 6.15 * (1 if q == 0 else -1), 1.55, 1.56).rot('y', q))
        g.append(crystals(3, .5, 1.0, 70 + s, .26, lean=26, rocky=False).move(s * 6.35, 4.33, 0))
    def ring(R0, R1, d, mat, tint, n): w = R1 - R0; return sweep([(-w / 2, -d / 2 + .05), (-w / 2 + .05, -d / 2), (w / 2 - .05, -d / 2), (w / 2, -d / 2 + .05), (w / 2, d / 2 - .05), (w / 2 - .05, d / 2), (-w / 2 + .05, d / 2), (-w / 2, d / 2 - .05)], (R0 + R1) / 2, n=n, mat=mat, ang=35, tint=tint)
    def radial(k, n, R, fn, off=0): return join([fn(i).move(0, R, 0).rot('z', 360 / n * i + off) for i in range(n)])
    def both(f): a = f(); return join([a, a.copy().rot('y', 180)])
    r1 = join([ring(4.36, 5.06, 1.05, 'stone_carved', SL, 32), both(lambda: radial(0, 12, 4.71, lambda i: glyph(.70, .50, (1, 0, 4, 13, 9, 5, 14, 10, 6, 12, 13, 7)[i], .05, .025, GT).move(0, 0, .57))), both(lambda: radial(0, 12, 4.71, lambda i: plate(.24, .76, .12, .04, 'bronze', BR).move(0, 0, .60), 15))])
    r2 = join([ring(3.72, 4.26, .80, 'bronze', BR * .9, 32), both(lambda: join([sweep([(-.025, 0), (.025, 0), (.025, .05), (-.025, .05)], 3.99, n=32, mat='glow', tint=GL, ao=0, wear=0).move(0, 0, .39), radial(0, 16, 3.99, lambda i: plate(.15, .42, .10, .03, 'stone_carved', SL).move(0, 0, .47))]))])
    r3 = join([ring(3.06, 3.62, .62, 'stone_carved', ST, 28), both(lambda: radial(0, 9, 3.34, lambda i: glyph(.58, .40, (15, 8, 2, 15, 3, 11, 15, 12, 9)[i], .05, .025, GT).move(0, 0, .35))), both(lambda: radial(0, 9, 3.34, lambda i: Geo([(0, .20, 0), (-.07, 0, 0), (0, -.20, 0), (.07, 0, 0), (.01, .02, .09)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], 'crystal', 5, (.10, .75, .66), ao=.4).uvbox().move(0, 0, .31), 20))])
    # iris: eight curved blades; each is its own child with its pivot on the rim
    m = 8; Ri = 3.02; sw = lambda q: np.radians(62) * (1 - q) ** 1.0; petals = {}
    qs = np.linspace(.035, 1, 7)
    for k in range(m):
        t0 = 2 * np.pi * k / m; A = [(q * Ri * np.cos(t0 + sw(q)), q * Ri * np.sin(t0 + sw(q))) for q in qs]; B = [(q * Ri * np.cos(t0 + 2 * np.pi / m + sw(q)), q * Ri * np.sin(t0 + 2 * np.pi / m + sw(q))) for q in qs[::-1]]; arc = [(Ri * np.cos(t0 + 2 * np.pi / m * f), Ri * np.sin(t0 + 2 * np.pi / m * f)) for f in (.5,)]
        pv = np.array([Ri * np.cos(t0 + np.pi / m), Ri * np.sin(t0 + np.pi / m), 0]); pz = np.array([0, 0, .024 * (k % 4) - .036]); bl = extrude(A + arc + B, .20, 'stone_carved', .035, 30, tint=SL * (.92 if k % 2 else .82)); P3 = [bl]
        for zz in (.105, -.105):
            C2 = np.array([(q * Ri * np.cos(t0 + .10 + sw(q)), q * Ri * np.sin(t0 + .10 + sw(q)), zz * 1.02) for q in np.linspace(.30, .97, 7)]); d = nz(np.gradient(C2, axis=0)); nn = np.column_stack([-d[:, 1], d[:, 0], 0 * d[:, 0]]) * np.linspace(.012, .034, 7)[:, None]; V = np.vstack([C2 + nn, C2 - nn, C2 + [0, 0, np.sign(zz) * .022]])
            F = [f for i in range(6) for f in ((i, i + 14, i + 1), (i + 1, i + 14, i + 15), (i + 14, i + 7, i + 15), (i + 15, i + 7, i + 8))]; F = [f[::-1] for f in F] if zz < 0 else F; P3.append(Geo(V, F, 'bronze', 30, BR).uvbox())
            c3 = (.70 * Ri, t0 + np.pi / m * 1.12 + sw(.70)); P3.append(glyph(.62, .62, 4 + k % 4, .035, .015, GT).rot('z', np.degrees(c3[1]) - 90).rot('y', 0).move(c3[0] * np.cos(c3[1]), c3[0] * np.sin(c3[1]), .125) if zz > 0 else None)
        b = join([p for p in P3 if p is not None]); b.move(*(-pv)); petals[f'seal_petal_{k + 1}'] = (pv + pz, b, None, 'rotates about local Z: -45 deg opens a 4.2 m eye, -165 deg retracts it fully inside the rings')
    rim = join([sweep(rect(.06, .30), 3.05, n=28, mat='bronze', tint=BR), sweep(rect(.03, .34), 3.05, n=28, mat='glow', tint=GL, ao=0, wear=0)]); C = (0, CY, 0)
    kids = dict(seal_ring_1=(C, r1, None, 'rotates about local Z'), seal_ring_2=(C, r2, None, 'rotates about local Z'), seal_ring_3=(C, r3, None, 'rotates about local Z'), seal_iris=(C, rim, petals, 'closed; open through its petals'))
    col = [cbox(0, .1 + .1 * i, 0, 6.0, .1 + .1 * i, 1.25 + .4 * (5 - i)) for i in range(6)] + [cbox(s * 6.2, 2.2, 0, .85, 2.2, 1.6) for s in (-1, 1)] + [cbox(s * 4.75, 4.5, 0, 1.3, 3.3, .7) for s in (-1, 1)]
    return dict(geo=join(g), kids=kids, cull=True, maxd=1.6, col=col, note='ring centre y=4.2; iris opening is 6 m across with its sill at y=1.2, level with the platform. Iris closed collider: centre (0, 4.2, 0) half (3, 3, 0.15)')


if __name__ == '__main__':
    for k in [k for k, f in PROPS.items() if f.__module__ == 'cave']: PROPS.pop(k)
    build('ancient', sys.argv[1:])
