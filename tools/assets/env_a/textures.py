"""Tiling material sets of kit A.  python textures.py OUT_DIR [name ...]"""
import sys, time
from texlib import *


# ---------------------------------------------------------------- wood

def grain(seed, u, v, knots=(), wander=.006):
    """Grain running along V, flowing around knots. Returns dict of fields sampled in streamline space."""
    r = np.random.default_rng(seed)
    s = u + wander * sample(band(seed, .10, .30), u, v) + .0014 * sample(band(seed + 1, .012, .09), u, v)
    ring, kn = np.zeros_like(u), np.zeros_like(u)
    for ku, kv, R in knots:
        du = (u - ku + .5) % 1 - .5
        dv = ((v - kv + .5) % 1 - .5) * .42
        d2 = du ** 2 + dv ** 2 + 1e-9
        d = np.sqrt(d2)
        fall = np.exp(-(d / (R * 5)) ** 2)
        s = s - np.where(d > R, du * R * R / d2, du) * fall * .95
        inside = smooth(R * 1.12, R * .9, d)
        ring = np.maximum(ring, inside * (.5 + .5 * np.sin(d / R * 17 + 2 * r.random())))
        kn = np.maximum(kn, smooth(R * 1.9, R * .75, d))
    f = dict(s=s, knot=kn, ring=ring)
    f['fine'] = sample(band(seed + 2, .0011, .05), s, v)
    f['mid'] = sample(band(seed + 3, .0036, .16), s, v)
    f['broad'] = sample(band(seed + 4, .014, .34), s, v)
    f['tone'] = sample(band(seed + 5, .035, .22), s, v)
    return f


def checks(seed, s, v, n, wmax=.0036, lmin=.12, lmax=.5):
    """Drying cracks that follow the streamlines. 0..1 depth."""
    r = np.random.default_rng(seed)
    wob = sample(band(seed + 9, .03, .035), s, v) * .0016 + sample(band(seed + 10, .05, .012), s, v) * .0006
    c = np.zeros_like(s)
    for _ in range(n):
        u0, v0, L, w = r.random(), r.random(), r.uniform(lmin, lmax), r.uniform(.35, 1) * wmax
        dv = np.abs((v - v0 + .5) % 1 - .5) / (L / 2)
        prof = np.clip(1 - dv ** 1.6, 0, None) ** .7
        du = np.abs((s + wob - u0 + .5) % 1 - .5)
        c = np.maximum(c, np.clip(1 - du / (w * prof + 1e-6), 0, 1) ** .55 * (prof > 0) * (.45 + .55 * w / wmax))
    return c


def wood_aged():
    r = np.random.default_rng(5)
    knots = [(.13, .22, .022), (.41, .71, .028), (.64, .13, .017), (.86, .52, .025), (.30, .43, .012), (.72, .84, .014), (.95, .93, .012)]
    g = grain(11, U, V, knots, .008)
    # adze scallops: long shallow concave cuts meeting in soft ridges
    p = jitter_grid(3, 9, 6, .75)
    d, i = voronoi(p, U + .012 * band(21, .06, .1), V + .02 * band(22, .05, .08), 2, su=1.0, sv=.52)
    tone_c = r.random(len(p))[i[..., 0]]
    scallop = (d[..., 0] ** 2) * .62
    tilt = (tone_c - .5) * .0016
    ck = checks(31, g['s'], V, 34, .0038)
    tears = np.clip(sample(band(41, .006, .05), g['s'], V) - 1.35, 0, 1) * smooth(-.2, 1, band(42, .09, .14))
    h = scallop + blur(tilt, 3) + .00066 * g['mid'] + .00042 * g['fine'] + .0011 * g['broad']
    h += .0035 * g['knot'] * (1 - .35 * g['ring']) - .009 * ck - .0022 * tears
    ao = cavity(h, k=.55) * (1 - .55 * ck)
    t = .5 + .12 * g['broad'] + .14 * g['mid'] + .11 * g['fine'] + .07 * g['tone'] + .24 * (tone_c - .5)
    col = ramp(t, [(0, (64, 48, 40)), (.3, (104, 80, 61)), (.55, (138, 109, 82)), (.8, (168, 140, 109)), (1, (196, 172, 142))])
    silver = smooth(-.1, 1.5, band(51, .035, .16) + .6 * g['mid'])
    col = lerp(col, rgb(142, 136, 124), silver * .5)                      # weathered silver-grey patina
    warm = smooth(.2, 1.8, band(52, .05, .12))
    col = lerp(col, col * [1.08, .94, .82], warm * .6)
    grime = smooth(.3, 1.7, fbm(53, .06, 5, .6, 1.8))
    col = lerp(col, col * [.70, .66, .66], grime * .34)
    col = lerp(col, rgb(66, 40, 27), g['knot'] * (.42 + .4 * g['ring']))
    col = lerp(col, rgb(196, 168, 132), edges(h, 5) * .34)                  # polished high ridges
    col = lerp(col, rgb(34, 25, 24), np.clip(ck * 1.25, 0, .92))
    col = lerp(col, rgb(52, 36, 32), tears * .6)
    col = lerp(col, col * [.62, .58, .62], (1 - ao) * .8)
    col = painterly(col, 2, .5)
    col = lerp(col, col.mean(-1, keepdims=True) * np.array([1.05, 1, .93]), np.full((N, N), .30))
    col = set_mean(col, (128, 110, 92))
    rough = .80 - .10 * edges(h, 5) + .06 * g['mid'] * .5 + .1 * ck
    return col, h, orm(ao, rough), 1.25


def nail(cu, cv, rad, h, col, met, rough, seed, iron=(74, 68, 68), dent=.0022):
    r = np.random.default_rng(seed)
    du = (U - cu + .5) % 1 - .5
    dv = (V - cv + .5) % 1 - .5
    a = np.arctan2(dv, du)
    d = np.hypot(du, dv) * (1 + .07 * np.sin(3 * a + r.random() * 6) + .05 * np.sin(5 * a + r.random() * 6))
    m = smooth(rad * 1.06, rad * .94, d)
    ring = smooth(rad * 2.1, rad, d) * (1 - m)
    dome = np.sqrt(np.clip(1 - (d / rad) ** 2, 0, 1)) * rad * .42
    h = h * (1 - m) + m * (dome - .0006) - ring * dent
    # rust weep running down the grain
    wept = np.exp(-(du / (rad * .8)) ** 2) * smooth(.0, -.012, dv) * smooth(-.10 * r.uniform(.5, 1.2), -.01, dv)
    col = lerp(col, col * [.60, .43, .36], np.clip(ring * .85 + wept * .6, 0, 1))
    base = rgb(*iron) * (1 + .22 * band(seed, .004))[..., None]
    base = lerp(base, rgb(132, 76, 46), smooth(.2, 1.6, band(seed + 1, .005)) * .7)
    col = lerp(col, base, m)
    return h, col, lerp(met, .55, m), lerp(rough, .5, m)


def wood_planks():
    r = np.random.default_rng(8)
    nb = 5
    b = np.minimum((U * nb).astype(int), nb - 1)
    edge_w = .0013 * band(60, .02, .07) + .0008 * band(64, .01, .016)
    x = (U * nb - b) / nb                          # metres into the board
    joint = np.array([.18, .63, .37, .86, .52])
    off = r.random(nb)
    vv = V - joint[b]
    end = np.abs((vv + .5) % 1 - .5) + .0009 * band(61, .012, .05)
    knots = [(.09, .81, .016), (.31, .12, .019), (.52, .58, .013), (.71, .36, .021), (.93, .16, .014), (.47, .9, .011)]
    g = grain(81, U, V, knots, .004)
    g2 = grain(181, (U + off[b]) % 1, (V + off[b] * 1.7) % 1, (), .010)
    f = {k: (.45 * g[k] + .9 * g2[k]) for k in ('fine', 'mid', 'broad', 'tone')}
    f['fine'] = .5 * f['fine'] + .9 * sample(band(66, .0013, .035), g['s'], V)
    side = np.minimum(x, 1 / nb - x) + edge_w
    dist = np.minimum(side, end)
    gap = smooth(.0042, .0016, dist)
    roundover = np.clip(1 - (dist - .003) / .011, 0, 1) ** 2
    cup = ((x * nb - .5) ** 2) * .006 * np.array([1, -.6, .8, 1, -.4])[b]
    lift = np.array([0, .0022, -.0008, .0013, .0028])[b]
    ck = checks(83, g['s'], V, 17, .0026, .08, .30) * (1 - gap)
    split = np.zeros((N, N))                        # end splits at the butt joints
    for k in range(nb):
        for sgn in (1, -1):
            for _ in range(1):
                u0, L = (k + r.choice([.14, .86]) + r.uniform(-.05, .05)) / nb, r.uniform(.07, .16)
                t = np.clip(1 - (sgn * ((V - joint[k] + .5) % 1 - .5)) / L, 0, 1) * ((sgn * ((V - joint[k] + .5) % 1 - .5)) > 0)
                split = np.maximum(split, np.clip(1 - np.abs(U - u0 + .003 * band(90, .03, .03)) / (.0020 * t + 1e-6), 0, 1) ** .5 * t)
    ck = np.maximum(ck, split)
    saw = np.sin((V + .1 * U + .01 * band(62, .1)) * 2 * np.pi * 96) * smooth(.6, 2, band(63, .05, .06))
    h = cup + lift + .00062 * f['mid'] + .00042 * f['fine'] + .0009 * f['broad'] + .00010 * saw
    h += .0016 * g['knot'] - .0055 * roundover - .012 * gap - .007 * ck
    ao = cavity(h, k=.5) * (1 - .7 * gap) * (1 - .5 * ck)
    t = .52 + .10 * f['broad'] + .16 * f['mid'] + .12 * f['fine'] + .06 * f['tone'] + np.array([.04, -.13, .13, -.03, .08])[b]
    col = ramp(t, [(0, (72, 55, 44)), (.3, (112, 88, 67)), (.55, (148, 119, 90)), (.8, (177, 149, 117)), (1, (204, 179, 146))])
    tint = np.array([[1, .98, .95], [1.03, .95, .86], [.95, .98, 1.0], [1.04, 1, .93], [.97, .95, .93]])[b]
    col = col * tint
    col = lerp(col, rgb(150, 141, 126), smooth(0, 1.6, band(53, .04, .14) + .5 * f['mid']) * .5)
    col = lerp(col, rgb(76, 46, 30), g['knot'] * (.45 + .35 * g['ring']))
    col = lerp(col, rgb(206, 178, 142), np.clip(edges(h, 6) * (roundover > .02) + .0, 0, 1) * .3)
    col = lerp(col, col * [.7, .62, .56], smooth(.5, 2, band(54, .07, .10)) * .5)   # damp stains
    met = np.zeros((N, N))
    rough = .78 - .07 * f['mid'] * .5 + .1 * gap
    for k in range(nb):
        for sgn in (1, -1):
            for q in (.24, .76):
                h, col, met, rough = nail((k + q + r.uniform(-.05, .05)) / nb, (joint[k] + sgn * r.uniform(.026, .036)) % 1, .0068, h, col, met, rough, 200 + k * 7 + int(q * 10) + sgn)
        for q in (.22, .78):
            h, col, met, rough = nail((k + q + r.uniform(-.05, .05)) / nb, (joint[k] + .5 + r.uniform(-.01, .01)) % 1, .0066, h, col, met, rough, 300 + k * 7 + int(q * 10))
    col = lerp(col, rgb(26, 19, 18), np.clip(np.maximum(gap, ck * 1.1), 0, .94))
    col = lerp(col, col * [.62, .58, .62], (1 - ao) * .7)
    col = lerp(col, col * [.68, .62, .60], smooth(.4, 1.8, fbm(55, .05, 5, .6, 1.6)) * .5)
    col = painterly(col, 2, .45)
    col = lerp(col, col.mean(-1, keepdims=True) * np.array([1.05, 1, .93]), np.full((N, N), .25))
    col = set_mean(col, (134, 115, 95))
    return col, h, orm(ao, rough, met), 1.25


def bark():
    """Conifer bark: tall interlocking plates split by deep furrows."""
    s = U + .020 * band(301, .07, .13) + .006 * band(302, .02, .05)
    p = jitter_grid(303, 14, 4, .95)
    d, i = voronoi(p, s, V + .02 * band(304, .04), 3, su=1.0, sv=.22)
    ed = edge_distance(p, d, i, s, V + .02 * band(304, .04), 1.0, .22)
    cid = i[..., 0]
    r = np.random.default_rng(3)
    tone = r.random(len(p))[cid]
    plate = 1 - np.exp(-np.clip(ed + .0016 * band(305, .004, .03), 0, None) / .0075)
    fib = sample(band(306, .0022, .035), s, V)
    fib2 = sample(band(307, .007, .07), s, V)
    layers = np.floor((ed * 90 + .5 * fbm(308, .03, 4)) * 2) / 2          # flaky terraces on each plate
    h = .016 * plate + .0016 * np.clip(layers, 0, 3) + .0009 * fib2 + .0005 * fib + .003 * tone * plate
    ao = cavity(h, k=.45)
    t = .10 + .55 * plate + .10 * fib2 + .07 * fib + .24 * (tone - .5) + .05 * np.clip(layers, 0, 3)
    col = ramp(t, [(0, (38, 29, 28)), (.3, (76, 58, 47)), (.6, (112, 90, 72)), (.85, (143, 121, 98)), (1, (166, 146, 122))])
    col = lerp(col, col * [1.07, .93, .83], smooth(.2, 1.5, band(309, .05, .08)) * .6)
    li = smooth(1.0, 1.7, fbm(310, .05, 5)) * smooth(.4, .9, plate)       # pale lichen
    col = lerp(col, rgb(138, 142, 120), li * .5)
    col = lerp(col, rgb(190, 168, 140), edges(h, 4) * .3)
    col = lerp(col, col * [.55, .52, .58], (1 - ao) * .75)
    col = set_mean(painterly(col, 3, .6), (110, 92, 76))
    return col, h, orm(ao, .92 - .08 * edges(h, 4)), 1.0


# ---------------------------------------------------------------- metal, cloth, fibre

def iron_worn():
    """Hand-forged iron: broad hammer facets, scale, pits and rust that starts in the low spots."""
    p = jitter_grid(401, 15, 15, .95)
    uu, vv = U + .009 * band(402, .025), V + .009 * band(403, .025)
    d, i = voronoi(p, uu, vv, 2)
    r = np.random.default_rng(4)
    q = r.random((len(p), 3))[i[..., 0]]
    rel = np.stack([(uu - p[i[..., 0], 0] + .5) % 1 - .5, (vv - p[i[..., 0], 1] + .5) % 1 - .5], -1)
    facet = d[..., 0] ** 2 * .75 + (q[..., 0] - .5) * rel[..., 0] * .045 + (q[..., 1] - .5) * rel[..., 1] * .045
    facet = blur(facet, 5) + .0011 * band(422, .035)
    cav = np.clip((blur(facet, 14) - facet) / .0006, -1, 1)
    pitm = smooth(-.2, 1.4, band(420, .06))
    pits = np.clip(band(404, .0019) + .8 * band(405, .0045) - 1.75, 0, 2) * pitm
    rustf = .75 * fbm(406, .040, 7, .72) + .45 * band(421, .010, .05)
    rust = smooth(.30, 1.75, rustf + .35 * cav + .4 * pits)
    bloom = rust * norm01(fbm(409, .010, 4))
    scr = np.clip(band(407, .0011, .05) - 2.1, 0, 1) + np.clip(band(408, .05, .0011) - 2.4, 0, 1)
    h = facet - .0012 * pits + .0008 * bloom + .00016 * band(410, .003) - .0002 * scr
    ao = cavity(h, k=.6)
    hi = np.clip((facet - blur(facet, 10)) / .0005, 0, 1)
    t = .46 + .07 * blur(q[..., 2] - .5, 5) + .13 * fbm(411, .05, 5, .65) + .13 * hi + .05 * band(423, .002, .03)
    col = ramp(t, [(0, (62, 62, 68)), (.4, (102, 101, 104)), (.7, (142, 138, 135)), (1, (190, 184, 176))])
    rc = ramp(norm01(fbm(412, .014, 5)), [(0, (66, 40, 34)), (.45, (104, 62, 44)), (.8, (140, 86, 56)), (1, (170, 114, 74))])
    col = lerp(col, rc, np.clip(rust * .8, 0, .8))
    col = lerp(col, rgb(200, 194, 184), np.clip(scr, 0, 1) * .45 * (1 - rust))
    col = lerp(col, col * [.5, .45, .45], np.clip(pits, 0, 1) * .6)
    col = lerp(col, col * [.6, .58, .62], (1 - ao) * .7)
    col = set_mean(painterly(col, 2, .5), (118, 106, 100), .8)
    met = .78 * (1 - rust) + .08
    rough = .46 + .36 * rust + .12 * np.clip(pits, 0, 1) - .06 * hi + .05 * fbm(413, .03, 5)
    return col, h, orm(ao, rough, met), 1.5


def canvas():
    n = 200
    wu = U + .0011 * band(501, .05, .05)
    wv = V + .0011 * band(502, .05, .05)
    a, b = np.sin(2 * np.pi * n * wu / 2), np.sin(2 * np.pi * n * wv / 2)
    over = np.sign(np.sin(np.pi * n * wu) * np.sin(np.pi * n * wv))
    slub_u, slub_v = band(503, .0025, .10), band(504, .10, .0025)
    weave = np.where(over > 0, np.abs(a) * (1 + .22 * slub_u), np.abs(b) * (1 + .22 * slub_v))
    ridge = 1 - np.abs(fbm(505, .22, 3, .5, 1.5))                         # soft creases
    crease = np.clip(ridge - .55, 0, 1) ** 1.6
    folds = fbm(506, .18, 3, .45, 1.6)
    h = .00055 * weave + .0045 * folds * .5 + .006 * crease
    ao = cavity(h, (2, 8, 24), .5)
    t = .5 + .10 * fbm(507, .05, 5, .7) + .045 * slub_u + .045 * slub_v + .16 * (weave - .6) + .20 * crease
    col = ramp(t, [(0, (126, 108, 86)), (.35, (162, 144, 116)), (.65, (190, 173, 144)), (1, (216, 202, 174))])
    st = fbm(508, .07, 6, .65)
    ringstain = np.exp(-((st - .9) / .10) ** 2)
    col = lerp(col, col * [.74, .64, .52], smooth(.7, 1.9, st) * .38 + ringstain * .16)
    col = lerp(col, rgb(120, 116, 96), smooth(1.0, 2.4, fbm(509, .04, 5)) * .4)   # mildew
    col = lerp(col, col * [.7, .66, .66], (1 - ao) * .6)
    col = set_mean(painterly(col, 3, .45), (178, 160, 130))
    return col, h, orm(ao, .90 - .06 * crease), 1.3


def rope():
    """Four-strand laid rope sheet: pattern repeats every 0.125 m across U and V, so tube UVs wrap cleanly."""
    P = .125
    x = (U + .0012 * band(601, .04)) / P
    y = (V + .0012 * band(602, .04)) / P
    k = 3                                                               # strands per repeat
    ph = (x + y) * k
    f = ph - np.floor(ph)
    sid = np.floor(ph).astype(int)
    across = (f - .5) * 2
    dome = np.sqrt(np.clip(1 - (across * .985) ** 2, 0, 1))
    # yarns inside each strand lie at a counter angle
    along = (x - y) * k
    yarn = np.sin(2 * np.pi * (along * 1.0 + across * 1.15) * 2)
    fine = band(603, .0011, .006)
    fr = sample(band(604, .0014, .017), U - V, U + V)                   # integer shear keeps the fibres periodic
    h = .0062 * dome + .0008 * yarn * dome + .00035 * fr + .00015 * fine
    ao = cavity(h, k=.6) * lerp(.45, 1, smooth(0, .55, dome))
    t = .30 + .42 * dome + .13 * yarn * dome + .09 * fr + .10 * fbm(605, .09, 4)
    col = ramp(t, [(0, (66, 46, 32)), (.35, (122, 92, 60)), (.65, (172, 138, 96)), (1, (212, 182, 138))])
    col = lerp(col, col * [.72, .66, .62], smooth(.5, 1.8, fbm(606, .13, 4)) * .5)
    col = set_mean(painterly(col, 2, .4), (158, 128, 92))
    return col, h, orm(ao, .92), 1.0


def straw():
    c = Canvas(-.02)
    r = np.random.default_rng(700)
    n = 5200
    cols = np.zeros((n, 4))
    base = r.normal(0, .55, n)
    for k in range(n):
        q = k / n
        L, w = r.uniform(.05, .17), r.uniform(.0016, .0036)
        ang = np.pi / 2 + base[k] + (r.normal(0, .9) if r.random() < .25 else 0)
        bend, z0, tilt = r.normal(0, .8), q * .022, r.normal(0, .05)
        def fn(a, x, L=L, w=w, bend=bend, z0=z0, tilt=tilt):
            y = x - bend * (a ** 2 - (L / 2) ** 2 * .3)
            t = np.clip(1 - (y / w) ** 2, 0, 1)
            return z0 + tilt * a + np.sqrt(t) * w * .9, a / L + .5, y / w, (np.abs(a) < L / 2) & (np.abs(y) < w)
        c.stamp(r.random(), r.random(), ang, L / 2, w + abs(bend) * L * L * .3 + .002, fn)
        cols[k] = [r.random(), r.random(), r.random(), q]
    h = c.z
    k = cols[np.clip(c.id, 0, None)]
    ao = cavity(h, (3, 8, 18), .5)
    t = .30 + .32 * k[..., 0] + .34 * norm01(h, 1, 99) - .10 * np.abs(c.b) + .05 * band(701, .001, .001)
    col = ramp(t, [(0, (78, 54, 30)), (.35, (150, 112, 58)), (.65, (200, 162, 92)), (1, (236, 210, 146))])
    col = lerp(col, col * [.86, .95, .70], smooth(.75, .95, k[..., 1]) * .8)
    col = lerp(col, col * [.70, .58, .50], smooth(.8, .95, k[..., 2]) * .8)
    col = lerp(col, col * [.42, .36, .34], (1 - ao) * .85)
    col = set_mean(painterly(col, 1, .4), (180, 146, 88))
    return col, h, orm(ao, .82 - .12 * (np.abs(c.b) < .4)), .7


# ---------------------------------------------------------------- building skins

def roof_shingle():
    """Split-timber shingles, four staggered courses per metre, butts pointing down (-V)."""
    r = np.random.default_rng(800)
    c = Canvas(-.05)
    rows, info = 4, []
    for j in range(rows):
        e = .25
        w = r.uniform(.75, 1.35, 6)
        w /= w.sum()
        u0 = r.random()
        for q in w:
            cu = u0 + q / 2
            u0 += q
            bot = (j * e - .012 + r.normal(0, .009) - (.018 if r.random() < .12 else 0))
            top = (j + 1) * e + .10
            cv, hl, hw = (bot + top) / 2, (top - bot) / 2 + .012, q / 2 + .006
            sk, rk, off = r.normal(0, .012), r.normal(0, .035), r.random(3)
            thick, tw = r.uniform(.013, .020), r.normal(0, .016)
            chip = (r.choice([-1, 1]), r.uniform(.012, .035) if r.random() < .35 else 0)
            tab = sample(band(810, .012), U[0] * 0 + off[0], U[0])       # ragged butt line
            def fn(a, x, hl=hl, hw=hw, sk=sk, rk=rk, thick=thick, tw=tw, chip=chip, tab=tab, q=q):
                y = x                                                    # up-slope
                s = a - sk * y
                rag = .0032 * np.interp((a % 1), U[0], tab)
                b0 = -hl + .012 + rk * a + rag
                below = y - b0
                corner = (chip[0] * s) - (q / 2 - .003 - chip[1])
                m = (np.abs(s) < q / 2 - .0032 + .0008 * np.sin(y * 90)) & (below > 0) & ~((corner > 0) & (below < corner * 1.3))
                lip = np.clip(below / .006, 0, 1) ** .5                  # eased butt edge
                z = thick * np.clip(1 - below / .36, 0, 1) + tw * s * .5 - .004 * (1 - lip)
                return z, s, below, m
            c.stamp(cu, cv, 0, hw, hl, fn)
            info.append([r.random(), r.random(), r.random(), off[1], off[2]])
    info = np.array(info)
    k = info[np.clip(c.id, 0, None)]
    miss = c.id < 0
    g = grain(820, (U + k[..., 3]) % 1, (V + k[..., 4]) % 1, (), .006)
    ck = checks(830, U, V, 44, .0022, .05, .18)
    h = np.where(miss, -.004, c.z) + .00055 * g['mid'] + .0003 * g['fine'] + .0007 * g['broad'] - .006 * ck
    ao = cavity(h, (2, 5, 12, 26), .55) * (1 - .5 * ck)
    t = .46 + .30 * (k[..., 0] - .5) + .13 * g['broad'] + .11 * g['mid'] + .06 * g['fine'] - .10 * smooth(.10, .25, c.b)
    col = ramp(t, [(0, (62, 54, 52)), (.3, (94, 82, 76)), (.55, (124, 110, 100)), (.8, (152, 138, 124)), (1, (178, 165, 148))])
    col = lerp(col, col * [1.16, .93, .76], smooth(.6, 1.0, k[..., 1]) * .42)      # newer, warmer replacements
    col = lerp(col, col * [.84, .95, 1.04], smooth(.6, .95, k[..., 2]) * .7)       # slate-blue weathered ones
    col = lerp(col, rgb(186, 172, 152), smooth(.014, .002, c.b) * .42 * (~miss))   # worn butt edge
    mossy = smooth(.95, 2.3, fbm(840, .035, 6, .7) + 1.6 * (1 - ao) + .5 * smooth(.05, 0, c.b))
    col = lerp(col, lerp(rgb(70, 76, 50), rgb(112, 114, 74), norm01(band(841, .004))), mossy * .62)
    h = h + mossy * .0018 * (1 + .4 * band(842, .004))
    col = lerp(col, rgb(28, 24, 26), np.clip(ck + miss * .8, 0, .85))
    col = lerp(col, col * [.45, .43, .50], (1 - ao) * .85)
    col = set_mean(painterly(col, 3, .5), (118, 106, 98))
    return col, h, orm(ao, .84 + .08 * mossy), 1.0


def plaster():
    """Troweled lime over rubble. Flakes show the stone beneath, hairline cracks creep from the flakes."""
    trowel = band(901, .030, .070) * .8 + .5 * band(919, .010, .030)
    loss_f = fbm(942, .070, 6, .60) + .45 * band(943, .16)
    loss_f = loss_f / loss_f.std()
    loss = smooth(1.66, 1.73, loss_f)
    rim = smooth(1.40, 1.66, loss_f) * (1 - loss)
    p = jitter_grid(904, 8, 9, .7, relax=1)
    pu, pv = U + .006 * band(905, .03), V + .006 * band(906, .03)
    d, i = voronoi(p, pu, pv, 5, 1, 1.25)
    ed = edge_soft(p, i, pu, pv, 1, 1.25)
    st = 1 - np.exp(-np.clip(ed - .004, 0, None) / .008)
    r = np.random.default_rng(9)
    stone_t = r.random(len(p))[i[..., 0]]
    # hairline cracks: borders of a warped large cell pattern, masked to come and go
    q = jitter_grid(907, 4, 4, 1.0)
    qu, qv = U + .03 * fbm(908, .08, 5), V + .03 * fbm(909, .08, 5)
    qd, qi = voronoi(q, qu, qv, 3)
    ce = edge_distance(q, qd, qi, qu, qv)
    cr = smooth(.0028, .0005, ce) * smooth(0, 1.2, band(910, .10) + .8 * norm01(loss_f) )
    cr = np.clip(cr, 0, 1) * (1 - loss)
    skin = .0010 * trowel + .0022 * fbm(911, .09, 4) + .00022 * band(912, .003)
    h = (1 - loss) * (.012 + skin - .0055 * cr + .0010 * rim) + loss * (.009 * st + .0012 * fbm(913, .02, 4))
    ao = cavity(h, k=.5) * (1 - .45 * cr)
    t = .55 + .13 * fbm(914, .18, 5) + .10 * trowel
    col = ramp(t, [(0, (158, 138, 112)), (.4, (190, 172, 144)), (.7, (212, 197, 170)), (1, (230, 219, 196))])
    damp = smooth(.4, 1.9, fbm(915, .22, 5))
    col = lerp(col, col * [.80, .74, .64], damp * .55)
    run = smooth(.6, 2, band(916, .010, .16)) * smooth(-.5, 1, band(917, .12))
    col = lerp(col, col * [.78, .73, .66], run * .4)                                # rain streaks
    col = lerp(col, rgb(226, 214, 190), rim * .5)
    sc = ramp(.3 + .4 * stone_t + .12 * fbm(918, .03, 4), [(0, (76, 70, 68)), (.5, (120, 110, 100)), (1, (160, 148, 130))])
    sc = lerp(rgb(112, 96, 78) * np.ones((N, N, 1)), sc, smooth(.25, .7, st))
    col = lerp(col, sc, loss)
    col = lerp(col, rgb(78, 62, 52), np.clip(cr, 0, 1) * .75)
    col = lerp(col, col * [.55, .50, .50], (1 - ao) * .8)
    col = set_mean(painterly(col, 3, .55), (188, 170, 142))
    return col, h, orm(ao, .90 - .05 * edges(h, 5)), 1.3


# ---------------------------------------------------------------- foliage

def leaf():
    """Dense sprays of small lance leaves / needles, tips down (-V). Works for conifer boughs, bushes and ferns."""
    c = Canvas(-.05)
    r = np.random.default_rng(1000)
    info = []
    n = 1150
    for k in range(n):
        q = k / n
        cu, cv, dirn, z0 = r.random(), r.random(), -np.pi / 2 + r.normal(0, .45), q * .034
        tone = r.random(3)
        spray = r.uniform(.05, .085)
        m = 11
        for a in range(m):
            t = a / (m - 1)
            side = -1 if a % 2 else 1
            ang = dirn + side * (1.05 - .55 * t) * (a < m - 1) + r.normal(0, .10)
            L, w = spray * (.62 - .22 * t) * r.uniform(.8, 1.15), r.uniform(.0040, .0058)
            bu, bv = cu + np.cos(dirn) * spray * t, cv + np.sin(dirn) * spray * t
            def fn(x, y, L=L, w=w, z=z0 + .0016 * t + .0012 * r.random(), s=side):
                e = x / L + .5
                prof = w * np.sin(np.pi * np.clip(e, 0, 1) ** .72) ** .85
                yy = y / (prof + 1e-6)
                return z + .0030 * np.abs(yy) ** 1.2 * .6 + .004 * e - .002 * e * e, e, yy, (np.abs(yy) < 1) & (e > 0) & (e < 1)
            c.stamp(bu + np.cos(ang) * L / 2, bv + np.sin(ang) * L / 2, ang, L / 2, w + .001, fn)
            info.append([tone[0], tone[1], tone[2], r.random()])
    info = np.array(info)
    k = info[np.clip(c.id, 0, None)]
    h = np.maximum(c.z, .004)
    ao = cavity(h, (3, 8, 20), .55)
    hh = norm01(h, 1, 99)
    t = .16 + .40 * hh + .22 * (k[..., 0] - .5) + .16 * (k[..., 3] - .5) + .14 * c.a
    col = ramp(t, [(0, (28, 42, 32)), (.25, (54, 76, 44)), (.5, (86, 112, 56)), (.75, (126, 146, 72)), (1, (172, 182, 100))])
    col = lerp(col, col * [.78, .98, 1.10], smooth(.6, .95, k[..., 1]) * .8)
    col = lerp(col, col * [1.22, 1.0, .68], smooth(.86, .98, k[..., 2]) * .8)
    col = lerp(col, rgb(166, 178, 104), smooth(.16, .03, np.abs(c.b)) * .38 * (c.id >= 0))   # midrib light
    col = lerp(col, col * [.45, .52, .60], (1 - ao) * .85)
    col = set_mean(painterly(col, 1, .4), (88, 106, 60))
    return col, h, orm(ao, .74 - .10 * hh), .8


def grass():
    c = Canvas(-.05)
    r = np.random.default_rng(1100)
    info = []
    clump = .7 * band(1101, .035)
    def put(kind, tone, *a):
        c.stamp(*a)
        info.append([kind, tone, r.random(), r.random()])
    n = 15000
    for k in range(n):
        q = k / n
        u, v = r.random(), r.random()
        cl = clump[int((1 - v) * N) % N, int(u * N) % N]
        L, w = r.uniform(.028, .075) * (1 + .18 * cl), r.uniform(.0014, .0027)
        ang = 2 * np.pi * r.random() + 1.4 * cl
        bend, z0 = r.normal(0, 5), q * .018 + .004 * cl
        def fn(a, x, L=L, w=w, bend=bend, z0=z0):
            e = a / L + .5
            ww = w * np.clip(1 - np.clip(e, 0, 1) ** 2.2, 0, 1) ** .7 + 1e-6
            y = (x - bend * (a * a - L * L / 12)) / ww
            return z0 + .010 * np.sin(np.pi * np.clip(e, 0, 1) * .8) + .0016 * np.abs(y), e, y, (np.abs(y) < 1) & (np.abs(e - .5) < .5)
        put(0, .5 + .22 * cl + r.normal(0, .18), u, v, ang, L / 2, w + abs(bend) * L * L / 5 + .001, fn)
    for k in range(70):                                                  # clover
        u, v, z0, R, rot = r.random(), r.random(), .022 + .004 * r.random(), r.uniform(.006, .010), r.random() * 6
        for a in range(3):
            an = rot + a * 2.094
            def fn(x, y, R=R, z0=z0):
                d = np.hypot(x, y) / R
                return z0 + .002 * (1 - d) - .0012 * (np.abs(y) < R * .10), d, y / R, d < 1
            put(1, r.random(), u + np.cos(an) * R * .95, v + np.sin(an) * R * .95, an, R, R, fn)
    for k in range(17):                                                  # small mountain flowers
        u, v, z0, R, rot, sp = r.random(), r.random(), .030, r.uniform(.0060, .0095), r.random() * 6, r.choice([2, 2, 3, 4])
        m = 5 if sp != 3 else 6
        for a in range(m):
            an = rot + a * 2 * np.pi / m
            def fn(x, y, R=R, z0=z0):
                d = np.hypot(x / R, y / (R * .62))
                return z0 + .002 * (1 - d) + .001 * x / R, d, y / R, d < 1
            put(sp, r.random(), u + np.cos(an) * R * .9, v + np.sin(an) * R * .9, an, R, R, fn)
        def fn(x, y, R=R * .5, z0=z0 + .003):
            d = np.hypot(x, y) / R
            return z0 + .002 * (1 - d * d), d, y / R, d < 1
        put(5, r.random(), u, v, 0, R * .5, R * .5, fn)
    info = np.array(info)
    k = info[np.clip(c.id, 0, None)]
    soil = c.id < 0
    h = np.where(soil, .001 * fbm(1102, .02, 4), c.z)
    ao = cavity(h, (3, 8, 20), .45)
    hh = norm01(h, 1, 99)
    kind = np.where(soil, -1, k[..., 0])
    t = .08 + .38 * hh + .34 * k[..., 1] + .16 * c.a - .06 * np.abs(c.b) + .05 * fbm(1103, .2, 3)
    col = ramp(t, [(0, (44, 54, 30)), (.25, (74, 88, 42)), (.5, (108, 122, 56)), (.75, (150, 156, 78)), (1, (194, 190, 116))])
    dry = (k[..., 2] > .88) & (kind == 0)
    col = np.where(dry[..., None], ramp(t, [(0, (92, 72, 44)), (.5, (158, 134, 82)), (1, (208, 186, 128))]), col)
    col = lerp(col, rgb(74, 58, 42), soil * 1.0)
    clov = ramp(1 - c.a, [(0, (106, 140, 78)), (.6, (66, 104, 54)), (1, (92, 128, 74))])
    col = np.where((kind == 1)[..., None], clov, col)
    for sp, cc in ((2, (232, 228, 210)), (3, (228, 192, 84)), (4, (164, 142, 200)), (5, (222, 176, 66))):
        col = np.where((kind == sp)[..., None], rgb(*cc) * (1 - .22 * c.a[..., None]), col)
    col = lerp(col, col * [.46, .50, .52], (1 - ao) * .8)
    col = set_mean(painterly(col, 1, .4), (106, 116, 64))
    return col, h, orm(ao, .82 - .08 * hh), .55


# ---------------------------------------------------------------- ground

def pebbles(c, info, r, n, rmin, rmax, z0, flat=.5, angular=False, tone=(0, 1), kind=0):
    for _ in range(n):
        R = rmin * (rmax / rmin) ** (r.random() ** 1.8)
        asp, rot = r.uniform(.62, .95), r.random() * np.pi
        if angular:
            m = r.integers(5, 8)
            th = np.sort(r.random(m) * 2 * np.pi)
            rr = R * r.uniform(.72, 1.0, m)
            top = r.normal(0, .30, (3, 2))
            tz = R * r.uniform(.40, .75, 3)
            def fn(x, y, R=R, th=th, rr=rr, top=top, tz=tz, asp=asp):
                e = np.min([rr_ - (x * np.cos(t) + y / asp * np.sin(t)) for t, rr_ in zip(th, rr)], 0)
                z = np.min([tz_ + g[0] * x + g[1] * y for g, tz_ in zip(top, tz)], 0)
                z = np.minimum(z, e * 1.5)
                return z0 - R * .25 + z, np.clip(e / R, 0, 1), y / R, e > 0
        else:
            ph = r.random(2) * 6
            def fn(x, y, R=R, asp=asp, ph=ph):
                a = np.arctan2(y, x)
                d = np.hypot(x, y / asp) / (R * (1 + .06 * np.sin(2 * a + ph[0]) + .05 * np.sin(3 * a + ph[1])))
                return z0 - R * .3 + R * flat * np.sqrt(np.clip(1 - d ** 2.6, 0, 1)), 1 - d, y / R, d < 1
        c.stamp(r.random(), r.random(), rot, R * 1.12, R * 1.12, fn)
        info.append([kind, r.uniform(*tone), r.random(), R])


def gravel():
    """Mine floor: crushed rock over dust, coal bits and a few iron-stained shards."""
    r = np.random.default_rng(1200)
    c = Canvas(-.05)
    info = []
    base = .0045 * fbm(1201, .16, 5)
    pebbles(c, info, r, 5200, .0024, .009, .0010, angular=True)
    pebbles(c, info, r, 900, .008, .022, .0012, angular=True)
    pebbles(c, info, r, 60, .022, .046, .000, angular=True)
    pebbles(c, info, r, 260, .004, .015, .002, angular=True, kind=1)
    info = np.array(info)
    dust = base * .55 + .0009 * fbm(1202, .012, 4) + .0004
    cover = c.z < dust + .0010 * band(1203, .006)
    z = np.maximum(c.z, dust)
    k = info[np.clip(c.id, 0, None)]
    h = z + .00035 * fbm(1204, .006, 3) * (~cover)
    ao = cavity(h, (2, 5, 12, 26), .5)
    t = .42 + .42 * (k[..., 1] - .5) + .10 * fbm(1205, .02, 4) + .22 * np.clip(c.a, 0, .6)
    col = ramp(t, [(0, (66, 66, 70)), (.35, (100, 98, 98)), (.65, (138, 132, 126)), (1, (182, 174, 162))])
    col = lerp(col, col * [1.18, .94, .74], smooth(.80, .97, k[..., 2]) * .8)
    coal = ramp(.35 + .4 * c.a + .1 * band(1206, .003), [(0, (24, 24, 28)), (.6, (52, 54, 60)), (1, (96, 100, 108))])
    col = np.where((k[..., 0] == 1)[..., None], coal, col)
    dc = ramp(.5 + .17 * fbm(1207, .05, 5) + .05 * band(1208, .002), [(0, (84, 76, 70)), (.5, (124, 113, 102)), (1, (160, 148, 134))])
    col = lerp(col, dc, cover * 1.0)
    settled = smooth(.0025, 0, c.z - dust) * (~cover)
    col = lerp(col, dc, settled * .55)
    col = lerp(col, rgb(196, 188, 174), edges(h, 3) * .22)
    col = lerp(col, col * [.42, .42, .48], (1 - ao) * .85)
    col = set_mean(painterly(col, 2, .5), (118, 111, 104))
    rough = np.where(k[..., 0] == 1, .48, .90) * (~cover) + .96 * cover
    return col, h, orm(ao, rough), 1.0


def dirt_path():
    r = np.random.default_rng(1300)
    w = .030 * band(1301, .5, .22) * .5
    rut = np.zeros((N, N))
    for u0, a in ((.22, 1), (.74, .8)):
        d = np.abs((U + w - u0 + .5) % 1 - .5)
        rut += a * np.exp(-(d / .055) ** 2) - .35 * a * np.exp(-((d - .10) / .030) ** 2)
    base = -.0070 * rut + .0052 * fbm(1302, .11, 5) + .0011 * fbm(1303, .02, 4)
    c = Canvas(-.05)
    info = []
    pebbles(c, info, r, 700, .0028, .010, .0008, flat=.55)
    pebbles(c, info, r, 70, .010, .024, -.0006, flat=.42)
    info = np.array(info)
    pz = c.z + blur(base, 18)
    on = (pz > base) & (c.id >= 0)
    # drying cracks in the packed crown
    p = jitter_grid(1304, 16, 16, .9)
    cu, cv = U + .010 * fbm(1305, .03, 4), V + .010 * fbm(1306, .03, 4)
    d, i = voronoi(p, cu, cv, 3)
    ed = edge_distance(p, d, i, cu, cv)
    cr = smooth(.0024, .0004, ed) * smooth(.5, 1.8, band(1307, .06)) * (~on) * .7
    h = np.where(on, pz, base - .0035 * cr)
    ao = cavity(h, (2, 6, 16, 40), .5) * (1 - .35 * cr)
    t = .5 + .15 * fbm(1308, .13, 6, .6) - .07 * rut + .05 * band(1309, .003) + 12 * (blur(base, 3) - blur(base, 26))
    col = ramp(t, [(0, (82, 62, 48)), (.35, (118, 94, 72)), (.65, (150, 125, 98)), (1, (186, 162, 130))])
    col = lerp(col, col * [.92, .95, .88], smooth(.4, 1.6, band(1310, .06)) * .5)
    k = info[np.clip(c.id, 0, None)]
    pc = ramp(.35 + .45 * k[..., 1] + .20 * np.clip(c.a, 0, 1), [(0, (92, 84, 80)), (.5, (134, 124, 114)), (1, (184, 172, 156))])
    pc = lerp(pc, pc * [1.06, .95, .84], (k[..., 2] > .7) * .8)
    col = lerp(col, pc, on * .92)
    col = lerp(col, rgb(56, 42, 36), cr * .6)
    col = lerp(col, col * [.50, .45, .46], (1 - ao) * .75)
    col = set_mean(painterly(col, 3, .5), (136, 113, 88))
    return col, h, orm(ao, .95 - .14 * on), 1.1


def cobble():
    """Worn river cobbles bedded in packed earth with moss in the joints."""
    p = jitter_grid(1400, 8, 8, .62, relax=1)
    wu, wv = U + .0045 * band(1401, .03), V + .0045 * band(1402, .03)
    d, i = voronoi(p, wu, wv, 6)
    ed = edge_soft(p, i, wu, wv, k=.010)
    r = np.random.default_rng(14)
    q = r.random((len(p), 6))[i[..., 0]]
    gapw = .0035 + .005 * q[..., 5]
    e = np.clip(ed - gapw + .0012 * fbm(1413, .012, 3), 0, None)
    dome = np.sqrt(np.clip(1 - np.clip(1 - e / .036, 0, 1) ** 2.2, 0, 1))
    rel = np.stack([(U - p[i[..., 0], 0] + .5) % 1 - .5, (V - p[i[..., 0], 1] + .5) % 1 - .5], -1)
    tilt = (q[..., 0] - .5) * rel[..., 0] * .13 + (q[..., 1] - .5) * rel[..., 1] * .13
    chip = np.clip(fbm(1403, .03, 4) - 1.2, 0, 1)
    stone = .024 * dome * (.8 + .35 * q[..., 2]) + tilt * dome + .0011 * fbm(1404, .035, 5) * dome - .003 * chip * dome
    dirt = .0052 + .0018 * fbm(1405, .014, 4) + .0026 * band(1406, .06)
    on = stone > dirt
    h = np.where(on, stone, dirt)
    ao = cavity(h, (3, 8, 20, 40), .5)
    t = .46 + .40 * (q[..., 3] - .5) + .13 * fbm(1407, .04, 5) + .16 * (dome - .7) - .1 * chip
    col = ramp(t, [(0, (74, 72, 74)), (.35, (108, 104, 100)), (.65, (144, 137, 128)), (1, (186, 176, 162))])
    col = lerp(col, col * [1.12, .95, .80], smooth(.62, .95, q[..., 4]) * .7)
    col = lerp(col, col * [.86, .98, 1.08], smooth(.35, .05, q[..., 4]) * .6)
    col = lerp(col, rgb(194, 186, 170), edges(h, 5) * .25 * on)
    dc = ramp(.5 + .22 * fbm(1408, .012, 5), [(0, (66, 52, 42)), (.5, (100, 82, 64)), (1, (134, 113, 88))])
    moss = smooth(.1, 1.2, fbm(1409, .09, 5) + .3 * band(1410, .008))
    dc = lerp(dc, lerp(rgb(62, 74, 40), rgb(108, 118, 62), norm01(band(1411, .004))), moss * .85)
    h = h + np.where(on, 0, moss * .0022 * (1 + .5 * band(1412, .004)))
    col = lerp(dc, col, smooth(-.0002, .0010, stone - dirt))
    col = lerp(col, col * [.45, .43, .46], (1 - ao) * .8)
    col = set_mean(painterly(col, 3, .55), (124, 115, 104))
    return col, h, orm(ao, np.where(on, .74 - .10 * dome * (q[..., 5] > .4), .95)), .8


SETS = dict(wood_aged=wood_aged, wood_planks=wood_planks, iron_worn=iron_worn, canvas=canvas, roof_shingle=roof_shingle,
            plaster=plaster, straw=straw, rope=rope, leaf=leaf, bark=bark, dirt_path=dirt_path, gravel=gravel, grass=grass, cobble=cobble)

if __name__ == '__main__':
    out, names = sys.argv[1], sys.argv[2:] or list(SETS)
    for name in names:
        t0 = time.time()
        a, h, o, s = SETS[name]()
        save(out, name, a, h, o, s)
        m = a.reshape(-1, 3).mean(0) * 255
        print(f'{name:13s} {time.time() - t0:5.1f}s  albedo mean {m.round()}  relief {np.ptp(h) * 1000:.1f} mm  rough {o[..., 1].mean():.2f} metal {o[..., 2].mean():.2f} ao {o[..., 0].mean():.2f}', flush=True)
