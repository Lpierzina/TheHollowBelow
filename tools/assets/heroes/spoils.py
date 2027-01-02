"""What orcs have taken from others who came down here before: four weapons, each made over for the hands of every one of the four heroes.
redhand: bone, horn and a blade that drinks. cinder: blackened iron with the fire still in it. storm: blue steel forked like lightning. pit: gilded and far too big.
Same frame as the heroes' gear: grip at the origin, handle +Y, cutting edge +Z, flat side +X."""
import numpy as np
import geo, mats, rig as R, wear, orn, warband
from geo import M, sstep, nrm
from wear import PI, noise3
from gear import loft, crisp, blade_sec, wrap, ribs, crystal, guard, X, Y, Z

KINDS = ('red', 'ember', 'storm', 'pit')
RX = lambda a: R.axis_rot([1, 0, 0], a)
IP = np.interp


def fill_mats(k):
    T, L, C = mats.metal, mats.leather, mats.cloth; r1 = orn.tex('g_rune', orn.runes(1024, 128, 9, 3)); r3 = orn.tex('g_rune3', orn.runes(1024, 128, 12, 23, .11, False)); ch = orn.tex('g_chev', orn.chevron()); kn = orn.tex('g_knot', orn.knot())
    k.m.update(red=T('s_red', '#6d5d5e', '#2b2023', rough=.30, hammered=.18, brushed=.5, dirt=.6, border=(r3, .17, .0135, .0007, '#4c0a0e'), rune='#d81d1d'), ember=T('s_ember', '#454140', '#1b1817', rough=.44, hammered=.55, dirt=.5, border=(r1, .25, .0145, .0009, '#6b1e04'), rune='#ff6412'), storm=T('s_storm', '#97abc0', '#4f6680', rough=.25, hammered=.08, brushed=.6, dirt=.4, border=(ch, .060, .0125, .0006, '#123a66'), rune='#3aa4ff'), pit=T('s_pit', '#8f8a80', '#4c463e', rough=.34, hammered=.75, dirt=.9, border=(kn, .080, .0160, .0011, '#6a4712'), rune='#ffc65a'),
               bone=mats.plain('g_bone', '#c9b993', .58, bump=.0009, var=.5, dirt=.7), stone=mats.plain('g_stone', '#57504b', .85, bump=.0022, var=.6, dirt=.9), iron=T('g_siron', '#514d4a', rough=.46, hammered=1., dirt=.9), ruby=mats.gem('g_ruby', '#ff3a34', '#6b0509', .95), sapph=mats.gem('g_sapph', '#58b8ff', '#0b2c6b', .95), sun=mats.gem('g_sun', '#ffe7a6', '#a8651a', .9), redc=C('g_redc', '#94241f', '#3a0c0c', .9, 'wool', dirt=.7), bluec=C('g_bluec', '#2c4a72', '#101c30', 2., 'plain', fray=0), ochre=C('g_ochre', '#9a6a26', '#3e260c', 1.4, 'wool', dirt=.6))


#             blade    fittings  grip     gem      cloth
LOOK = dict(red=('red', 'bone', 'grip', 'ruby', 'redc'), ember=('ember', 'iron', 'gripd', 'amber', 'cord'), storm=('storm', 'silver', 'gripd', 'sapph', 'bluec'), pit=('pit', 'gilt', 'grip', 'sun', 'ochre'))


def rough(m, amp, scale=40, seed=0): m = m.tri(); return geo.offset(m, noise3(m.v, scale, seed) * amp)
def line(pts, n): return geo.spline(np.array(pts, float), n)
def horn(p, r, n=40, ring=46., k=12):
    """Ribbed horn along a path, thick end first."""
    c = line(p, n); t = np.linspace(0, 1, n); rr = r * IP(t, [0, .1, .6, 1], [1., 1.02, .66, .07]) * (1 + .07 * np.sin(t * ring) * (1 - t)); return geo.tube(c, 1., k, scale=rr[:, None])
def spike(at, d, h, r, k=8): return geo.lathe([[r, -.004], [r * .82, h * .22], [r * .42, h * .62], [0, h]], k).xf(R.frame(nrm(np.array(d, float)), x=[1., .13, .07] if abs(nrm(np.array(d, float))[0]) < .9 else [0, 1., .1]), at)
def bead(at, r, k=14, sq=1.): return geo.lathe([[0, -r], [r * .7, -r * .7], [r, 0], [r * .7, r * .7], [0, r]], k).xf(np.diag([1., sq, 1.]), at)
def plate(y0, y1, prof, k=22, sq=(1., 1.)): return geo.lathe(geo.round_profile(prof, .002, 2), k).xf(np.diag([sq[0], 1, sq[1]]))


def rag(k, mat, at, d, L, w=.018, seed=0, n=18):
    """A strip of cloth hanging from a knot."""
    s = np.linspace(0, 1, n); d = nrm(np.array(d, float)); q = np.array(at) + d * (.010 * np.sin(s * 3) + .016 * s)[:, None] + np.c_[0 * s, -s * L, 0 * s] + np.cross(d, Y) * (np.sin(s * 5 + seed) * .012 * s)[:, None]; k.add(geo.sweep(q, geo.rrect(w, .0024, .0009, 1), np.tile(d, (n, 1)), scale=np.c_[IP(s, [0, .2, .8, 1], [.55, 1, 1.1, .7]), np.ones(n)]), mat, 90, .9)


def chain(k, mat, at, n=5, s=1.):
    """Short chain hanging straight down."""
    o = [wear.ring(.0085 * s, .0022 * s, 12).xf(np.diag([.72, 1.25, 1.]) if i % 2 else R.axis_rot([0, 1, 0], PI / 2) @ np.diag([.72, 1.25, 1.]), np.array(at) + [0, -i * .0150 * s, 0]) for i in range(n)]; k.add(geo.join(o), mat, 46 * n)


def blade(k, mat, y0, L, W, zo, T=.0046, back=1., n=90, ful=.4, tris=640, rune=(.04, .80), uv=1.3, thick=None):
    """W(t) half width, zo(t) where its middle runs. Glowing signs along the middle between the two heights of `rune`."""
    y = np.linspace(y0, y0 + L, n); t = np.linspace(0, 1, n); w = np.array([W(x) for x in t]); z = np.array([zo(x) for x in t]); th = T * (IP(t, [0, .8, 1], [1, .75, .22]) if thick is None else IP(t, *thick)); bl = loft(y, lambda i, _: crisp(blade_sec(max(w[i], .0006), th[i], ful * sstep(rune[1] + .04, rune[1] - .06, t[i]), .46, 1., back), .14), z)
    q = bl.v[:, 2] - IP(bl.v[:, 1], y, z) + .0075; tt = (bl.v[:, 1] - y0) / L; bl.a['hem'] = np.where((q > 0) & (q < .015) & (tt > rune[0]) & (tt < rune[1]), q, .5); bl.a['hems'] = bl.v[:, 1].copy(); k.add(bl, mat, tris, uv)


def hilt(k, th, y0, lo, r, turns, sq=(.88, 1.14)):
    """Grip, its rings, and a pommel with the stone in it."""
    _, fit, gr, gem, _ = LOOK[th]; k.add(wrap(lo, y0 - .020, lambda T: r + .0026 * np.sin(T * PI) ** 2, turns, None, sq=sq), gr, 380, 1.1); k.add(geo.join([ribs(q, r, .0032, .006, 18) for q in (lo + .001, y0 - .023)]), 'iron' if th == 'red' else fit, 150); b = lo - .002
    if th == 'red': k.add(geo.join([horn([[0, b, 0], [.010 * np.cos(a), b - .010, .012 * np.sin(a)], [.016 * np.cos(a), b - .026, .018 * np.sin(a)], [.006 * np.cos(a), b - .042, .008 * np.sin(a)]], .0068, 16, 0, 8) for a in np.arange(4) * PI / 2 + .78]), 'bone', 300); k.add(bead([0, b - .024, 0], .0115, 9, 1.15), gem, 70, 1.4)
    elif th == 'ember': k.add(geo.lathe(geo.round_profile([[.006, b + .004], [r * 1.1, b], [r * 1.55, b - .010], [r * 1.35, b - .020], [.005, b - .024]][::-1], .002, 2), 8), 'iron', 110); k.add(crystal(-.040, .0095, 5, 3, b - .018).flip(), gem, None, 1.5)
    elif th == 'storm': k.add(geo.lathe(geo.round_profile([[.005, b + .004], [r, b], [r * .8, b - .012], [r * 1.3, b - .020], [r * .5, b - .036], [0, b - .052]][::-1], .002, 2), 20), 'silver', 190); k.add(bead([0, b - .008, 0], r * 1.02, 12, .55), gem, 60, 1.4)
    else: k.add(geo.join([geo.rbox(r * 3.1, .030, r * 3.1, .005, 2, (2, 2, 2)).xf(t=(0, b - .016, 0))] + [spike([0, b - .016, 0] + np.array(d) * r * 1.4, d, .018, r * .62, 4) for d in ([1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0])]), 'gilt', 260)


def sword(k, th):
    k.node('kael_sword_' + th); mt, fit, _, gem, cl = LOOK[th]; y0 = .118; g = y0 - .010
    if th == 'red':  # a sabre, broad towards the point, hooked and toothed on its back
        zo = lambda t: .012 * np.sin(t * PI) - .105 * t ** 2.3; blade(k, mt, y0, .84, lambda t: IP(t, [0, .05, .4, .74, .90, 1], [.021, .019, .021, .030, .022, .0006]), zo, .0050, .8); k.add(geo.join([spike([0, y0 + .84 * t, zo(t) - .0185], [0, .75, -1.], .032 - .01 * abs(t - .66) * 3, .0050, 5) for t in (.50, .58, .66, .74)]), mt, 120)
        for s in (1, -1): k.add(horn([[0, g, .004 * s], [0, g - .004, .040 * s], [0, g + .012 * s + .010, .080 * s], [0, g + .040 * s + .014, .096 * s]], .0125, 36, 40), 'bone', 300)
        k.add(geo.rbox(.030, .034, .048, .008, 2, (2, 2, 3)).xf(t=(0, g, 0)), 'iron', 150); k.add(geo.join([bead([.0155 * s, g, 0], .0085, 10) for s in (1, -1)]), gem, 110, 1.4); rag(k, cl, [0, g - .018, -.020], [.3, 0, -1], .15, .020); rag(k, cl, [0, g - .018, -.016], [-.5, 0, -1], .10, .016, 2)
    elif th == 'ember':  # a blade like a flame
        wv = lambda t: sstep(.04, .2, t) * (1 - t * .55); blade(k, mt, y0, .87, lambda t: IP(t, [0, .05, .3, .8, .94, 1], [.031, .027, .029, .024, .014, .0006]), lambda t: .0115 * np.sin(t * 7.5 * PI) * wv(t), .0054, n=150, tris=900, ful=.3)
        for s in (1, -1): k.add(guard([[0, g, 0], [0, g + .004, .045 * s], [0, g - .006, .085 * s], [0, g + .006, .112 * s]], geo.rrect(.022, .020, .004, 1), [1.2, .8, 1.1, .1]), 'iron', 220); k.add(spike([0, g + .004, .060 * s], [0, 1, .25 * s], .034, .0075, 5), 'iron', 40)
        k.add(geo.rbox(.034, .036, .058, .006, 2, (2, 2, 3)).xf(t=(0, g, 0)), 'iron', 150); k.add(geo.join([crystal(.020, .010, 5, 3, 0).xf(R.axis_rot([0, 0, 1], -PI / 2 * s), (.014 * s, g, 0)) for s in (1, -1)]), gem, None, 1.5)
    elif th == 'storm':  # struck straight out of the sky: a jagged blade with a side point at every bend
        zz = lambda t: .0155 * (2 * np.abs(((t * 2.6 + .25) % 1.) - .5) - .5) * 2 * sstep(.02, .10, t) * IP(t, [0, .8, 1], [1, .8, 0]); blade(k, mt, y0, .90, lambda t: IP(t, [0, .05, .5, .88, 1], [.023, .019, .0185, .014, .0005]), zz, .0048, n=150, tris=760)
        for t, s in ((.135, 1), (.33, -1), (.52, 1), (.71, -1)): k.add(loft(np.linspace(0, .085 * (1.1 - t * .6), 14), lambda i, u: crisp([(.0042 * (1 - u) + .0002, 0), (0, .011 * (1 - u) + .0003), (-.0042 * (1 - u) - .0002, 0), (0, -.011 * (1 - u) - .0003)], .2)).xf(R.frame(nrm(np.array([0, 1., .62 * s])), x=X), (0, y0 + .90 * t - .01, zz(t) + .008 * s)), mt, 90, 1.3)
        for s in (1, -1): k.add(guard([[0, g, 0], [0, g - .004, .040 * s], [0, g + .018, .076 * s], [0, g + .060, .098 * s], [0, g + .092, .090 * s]], geo.rrect(.015, .016, .005, 2), [1.3, .9, .9, .55, .1]), 'silver', 260); k.add(guard([[0, g, .030 * s], [0, g - .022, .058 * s], [0, g - .036, .088 * s]], geo.rrect(.011, .011, .004, 1), [1., .7, .1]), 'silver', 110)
        k.add(geo.rbox(.026, .036, .046, .009, 2, (2, 2, 3)).xf(t=(0, g, 0)), 'silver', 150); k.add(geo.join([bead([.0125 * s, g, 0], .0100, 10) for s in (1, -1)]), gem, 110, 1.4); rag(k, cl, [0, y0 - .215, 0], [0, 0, -1], .12, .014)
    else:  # somebody put an edge on a door hinge, and gold on that
        W = lambda t: IP(t, [0, .05, .09, .5, .84, .87, 1], [.030, .028, .036, .043, .053, .053, .0012]); Zo = lambda t: W(t) * .9 - .030; blade(k, mt, y0, .78, W, Zo, .0068, .9, 80, .25, 640, (.05, .84), thick=([0, .85, 1], [1, .85, .4])); k.add(geo.join([spike([0, y0 + .78 * t, -.018], [0, .35, -1.], .040, .0085, 4) for t in (.28, .46, .64, .82)]), 'gilt', 130)
        k.add(geo.rbox(.032, .030, .190, .007, 2, (2, 2, 6)).xf(t=(0, g, 0)), 'gilt', 260); k.add(geo.join([spike([0, g, .092 * s], [0, .1, s], .040, .0125, 4) for s in (1, -1)]), 'iron', 60); k.add(geo.join([bead([.0160 * s, g, 0], .0115, 10) for s in (1, -1)]), gem, 110, 1.4); k.add(geo.join([wear.stud(.0050, .8, 8).xf(wear.frame_m([0, 1., 0], [s, 0, 0]), (.0160 * s, g, z)) for s in (1, -1) for z in (-.062, -.036, .036, .062)]), 'iron', 200); chain(k, 'iron', [0, g - .018, -.080], 5); chain(k, 'iron', [0, g - .018, .080], 4)
    hilt(k, th, y0, -.100, .0140, 15)


def fang(k, th):
    k.node('nyra_blade_' + th); mt, fit, _, gem, cl = LOOK[th]; y0 = .086; g = y0 - .010
    if th == 'red':  # a claw
        zo = lambda t: -.045 * np.sin(t * 2.0) + .120 * t ** 2.1; blade(k, mt, y0, .46, lambda t: IP(t, [0, .06, .45, .8, 1], [.019, .018, .021, .015, .0005]), zo, .0046, .8, 70, rune=(.04, .72)); k.add(geo.join([spike([0, y0 + .46 * t, zo(t) - .012], [0, .5, -1.], .024, .0044, 5) for t in (.16, .28, .40)]), mt, 90)
        for s, l in ((1, .9), (-1, 1.)): k.add(horn([[0, g, 0], [0, g - .002, .024 * s * l], [0, g + .012, .044 * s * l], [0, g + .036, .050 * s * l]], .0095, 26, 30), 'bone', 200)
        k.add(geo.rbox(.022, .022, .032, .006, 2, (2, 2, 2)).xf(t=(0, g, 0)), 'iron', 100); k.add(geo.join([bead([.0115 * s, g, 0], .0060, 9) for s in (1, -1)]), gem, 80, 1.5); rag(k, cl, [0, -.084, 0], [0, 0, -1], .11, .013)
    elif th == 'ember':
        blade(k, mt, y0, .50, lambda t: IP(t, [0, .06, .3, .8, .94, 1], [.024, .019, .020, .016, .010, .0005]), lambda t: .0105 * np.sin(t * 5 * PI) * sstep(.05, .2, t) * (1 - t * .5), .0046, n=110, tris=680, rune=(.05, .78)); k.add(guard([[0, g + .016, -.046], [0, g, -.026], [0, g, 0], [0, g, .026], [0, g + .016, .046]], geo.rrect(.020, .015, .004, 1), [.12, 1., 1.2, 1., .12]), 'iron', 180); k.add(geo.join([crystal(.014, .0070, 5, 3, 0).xf(R.axis_rot([0, 0, 1], -PI / 2 * s), (.010 * s, g, 0)) for s in (1, -1)]), gem, None, 1.5)
    elif th == 'storm':  # a fork with one long tine
        zz = lambda t: .0100 * (2 * np.abs(((t * 1.9 + .25) % 1.) - .5) - .5) * 2 * sstep(.02, .14, t) * IP(t, [0, .8, 1], [1, .8, 0]); blade(k, mt, y0, .53, lambda t: IP(t, [0, .06, .5, .86, 1], [.018, .0145, .0140, .0105, .0005]), zz, .0042, n=110, tris=560, rune=(.05, .80))
        for s in (1, -1): k.add(guard([[0, g, 0], [0, g, .020 * s], [0, g + .022, .038 * s], [0, g + .080, .040 * s], [0, g + .150, .030 * s]], geo.rrect(.009, .011, .003, 2), [1.3, 1.1, 1., .75, .08]), 'silver', 220)
        k.add(geo.rbox(.020, .022, .030, .006, 2, (2, 2, 2)).xf(t=(0, g, 0)), 'silver', 100); k.add(geo.join([bead([.0100 * s, g, 0], .0068, 9) for s in (1, -1)]), gem, 80, 1.5)
    else:  # butcher's tools, gilded
        W = lambda t: IP(t, [0, .06, .12, .5, .80, .84, 1], [.019, .018, .026, .031, .039, .038, .0010]); blade(k, mt, y0, .46, W, lambda t: W(t) * .9 - .019, .0056, .9, 70, .25, 560, (.06, .80), thick=([0, .82, 1], [1, .85, .4])); k.add(geo.join([spike([0, y0 + .46 * t, -.010], [0, .5, -1.], .027, .0062, 4) for t in (.36, .54, .72)]), 'gilt', 90); k.add(geo.rbox(.024, .022, .092, .005, 2, (2, 2, 4)).xf(t=(0, g, 0)), 'gilt', 190); k.add(geo.join([bead([.0118 * s, g, 0], .0075, 9) for s in (1, -1)]), gem, 80, 1.5); chain(k, 'iron', [0, -.110, 0], 4, .8)
    hilt(k, th, y0, -.074, .0125, 13)


def oct_(w, h, b): return crisp([(w, h - b), (w - b, h), (-w + b, h), (-w, h - b), (-w, -h + b), (-w + b, -h), (w - b, -h), (w, -h + b)], .10)
def sleeve(hy, z0, z1, f, n=26, bev=.016):
    """Open octagonal sleeve round the z axis; its hems carry the border."""
    zz = np.linspace(z0, z1, n); S = [oct_(f((z - z0) / (z1 - z0)), f((z - z0) / (z1 - z0)) * 1.06, bev) for z in zz]; kk = len(S[0]); P = np.zeros((n, kk + 1, 3))
    for i, s in enumerate(S): q = np.r_[s, s[:1]]; P[i] = np.c_[q[:, 0], hy + q[:, 1], np.full(kk + 1, zz[i])]
    rr = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[0], axis=0), axis=1))]; U, V = np.meshgrid(rr, zz); m = M(P.reshape(-1, 3), geo.grid(kk, n - 1), np.stack([U.ravel(), V.ravel()], 1)).tri(); N = geo.vnormals(m); m = m if (N * (m.v - [0, hy, 0]) * [1, 1, 0]).sum() > 0 else m.flip(); return geo.shell(geo.hem(m), .006, .012)
def block(hy, z0, z1, a0, a1, bev=.018, n=10):
    zz = np.linspace(z0, z1, n); return loft(zz, lambda i, t: oct_(a0 + (a1 - a0) * t, (a0 + (a1 - a0) * t) * 1.06, bev)).xf(np.stack([X, Z, -Y], 1), (0, hy, 0))


def hammer(k, th):
    k.node('bram_hammer_' + th); mt, fit, gr, gem, cl = LOOK[th]; hy = .72; f2 = 'iron' if th == 'red' else fit; y = np.linspace(-.24, .80, 40); r = IP(y, [-.24, -.20, 0, .3, .65, .8], [.0205, .0180, .0190, .0175, .0190, .0180]); k.add(rough(geo.tube(np.c_[0 * y, y, 0 * y], 1., 14, scale=np.c_[r * .92, r * 1.10]), .0012, 60, 2), 'dwood', 260); k.add(wrap(-.155, .150, lambda T: .0238 + .0012 * np.sin(T * PI) ** 2, 22, None, sq=(.93, 1.10)), gr, 500, 1.1); k.add(geo.join([ribs(q, .0215, .0055, .012, 20) for q in (-.160, .156)]), f2, 150)
    k.add(geo.lathe(geo.round_profile([[0, -.275], [.010, -.274], [.024, -.258], [.026, -.240], [.0205, -.222], [.0205, -.205], [.018, -.203]], .003, 2), 20), f2, 170)
    if th == 'red':  # stone bound in iron, and the beast that did not want to give up its skull
        b = geo.rbox(.128, .140, .215, .018, 3, (8, 8, 12)).tri(); k.add(rough(b, .0050, 28, 9).xf(t=(0, hy, .050)), 'stone', 560)
        for z in (-.030, .125): k.add(sleeve(hy, z - .020, z + .020, lambda t: .0665, 12, .012), mt, 420)
        k.add(geo.join([spike([x, hy + y_, .155], [x * 2, y_ * 2, 1.], .034, .0125, 6) for x, y_ in ((.036, .040), (-.036, .040), (.036, -.040), (-.036, -.040))]), 'iron', 130); k.add(geo.autouv(warband.skull(.190).xf(R.axis_rot([0, 1, 0], PI), (0, hy - .006, -.078))), 'bone', 800, 1.1); k.add(geo.join([bead([.026 * s, hy + .016, -.128], .0085, 8) for s in (1, -1)]), gem, 90, 1.4)
        for s in (1, -1): k.add(horn([[.040 * s, hy + .050, -.060], [.075 * s, hy + .085, -.075], [.092 * s, hy + .075, -.120], [.080 * s, hy + .035, -.140]], .0150, 34, 42), 'bone', 240)
        rag(k, cl, [.018, hy - .085, 0], [1, 0, .2], .19, .026); rag(k, cl, [-.018, hy - .085, 0], [-1, 0, -.1], .15, .022, 2)
    elif th == 'ember':  # the head of a furnace: fire behind a grate on either side
        k.add(sleeve(hy, .020, .135, lambda t: .054 + .014 * t ** 2), mt, 460); k.add(sleeve(hy, -.105, -.020, lambda t: .050 + .010 * (1 - t) ** 2), mt, 420); k.add(block(hy, .128, .172, .070, .066), 'iron', 190); k.add(block(hy, -.108, -.098, .056, .058, .014, 4), 'iron', 110); k.add(geo.rbox(.118, .132, .056, .008, 2, (3, 3, 2)).xf(t=(0, hy, 0)), 'iron', 220)
        for s in (1, -1): k.add(geo.join([crystal(.030, .016, 6, 5 + i, 0).xf(R.axis_rot([0, 0, 1], -PI / 2 * s), (.050 * s, hy + y_, 0)) for i, y_ in enumerate((-.036, 0, .036))]), gem, None, 1.4); k.add(geo.join([geo.rbox(.009, .118, .007, .002, 1, (1, 4, 1)).xf(t=(.071 * s, hy, z)) for z in (-.016, .016)] + [geo.rbox(.012, .010, .050, .003, 1, (1, 1, 2)).xf(t=(.069 * s, hy + y_, 0)) for y_ in (-.057, .057)]), 'iron', 200)
        k.add(geo.join([horn([[x, hy + y_, -.100], [x * 1.5, hy + y_ * 1.7, -.150], [x * 1.2, hy + y_ * 2.6 + .02, -.200], [x * .4, hy + y_ * 2.2 + .055, -.245]], .0165, 24, 0, 8) for x, y_ in ((.030, .026), (-.030, .026), (0, -.030))]), 'iron', 300)
    elif th == 'storm':  # a fork behind, a stone caught in it, and the charge has to go somewhere
        k.add(sleeve(hy, .018, .140, lambda t: .046 + .020 * t ** 3), mt, 460); k.add(block(hy, .134, .168, .068, .060, .020), 'silver', 190); k.add(geo.rbox(.100, .116, .050, .012, 2, (3, 3, 2)).xf(t=(0, hy, 0)), 'silver', 220); k.add(sleeve(hy, -.060, -.018, lambda t: .050, 14), mt, 300)
        for s in (1, -1): k.add(guard([[0, hy + .030 * s, -.050], [0, hy + .070 * s, -.085], [0, hy + .078 * s, -.140], [0, hy + .050 * s, -.195], [0, hy + .018 * s, -.225]], geo.rrect(.024, .020, .006, 2), [1.2, 1.1, .9, .6, .1]), 'silver', 260); k.add(guard([[.030 * s, hy, -.050], [.060 * s, hy, -.085], [.062 * s, hy, -.135], [.034 * s, hy, -.180]], geo.rrect(.018, .016, .005, 2), [1.1, 1., .7, .1], Y), 'silver', 200)
        k.add(crystal(.150, .030, 6, 12, 0).xf(RX(-PI / 2), (0, hy, -.055)), gem, None, 1.5); k.add(geo.join([bead([.053 * s, hy, 0], .0165, 12) for s in (1, -1)]), gem, 130, 1.4); rag(k, cl, [0, -.200, -.016], [0, 0, -1], .14, .020)
    else:  # a strongbox on a stick
        k.add(geo.rbox(.142, .152, .290, .016, 3, (6, 6, 10)).xf(t=(0, hy, .010)), 'iron', 420)
        for z in (-.108, .010, .128): k.add(sleeve(hy, z - .0215, z + .0215, lambda t: .0745, 12, .014), mt, 420)
        k.add(geo.join([spike([x, hy + y_, .150], [x * 1.5, y_ * 1.5, 1.], .040, .0165, 4) for x, y_ in ((.038, .042), (-.038, .042), (.038, -.042), (-.038, -.042), (0, 0))] + [spike([x, hy + y_, -.130], [x * 1.5, y_ * 1.5, -1.], .040, .0165, 4) for x, y_ in ((.038, .042), (-.038, .042), (.038, -.042), (-.038, -.042), (0, 0))]), 'gilt', 260); k.add(geo.join([bead([.078 * s, hy, z], .0155, 12) for s in (1, -1) for z in (-.049, .069)]), gem, 220, 1.4); k.add(spike([0, hy + .070, .010], [0, 1, 0], .075, .024, 4), 'gilt', 60); chain(k, 'iron', [.020, hy - .090, 0], 9, 1.2); chain(k, 'iron', [-.020, hy - .090, 0], 6, 1.2)
    k.add(geo.lathe(geo.round_profile([[.018, hy - .125], [.028, hy - .122], [.030, hy - .088], [.036, hy - .070], [.018, hy - .062]], .002, 2), 20), f2, 150)


def staff(k, th):
    k.node('elara_staff_' + th); mt, fit, gr, gem, cl = LOOK[th]; f2 = 'iron' if th == 'red' else fit; y = np.linspace(-.90, .70, 110); t = np.linspace(0, 1, 110); c = np.c_[.0055 * np.sin(y * 7.3), y, .0055 * np.cos(y * 6.1) - .004]; c[:, [0, 2]] *= (1 - np.exp(-(y / .16) ** 2))[:, None]; r = IP(t, [0, .08, .45, .6, .92, 1], [.0125, .0145, .0155, .0150, .0170, .0210]); wd = geo.tube(c, 1., 18, scale=r[:, None]); k.add(rough(wd, .0022, 50, 3), 'ash' if th == 'red' else 'dwood', 900)
    k.add(wrap(-.105, .105, .0168, 18, None), gr, 440, 1.1); k.add(geo.join([ribs(q, .0165, .004, .009, 20) for q in (-.108, .108)]), f2, 140); k.add(geo.lathe(geo.round_profile([[0, -.965], [.005, -.955], [.0115, -.915], [.0165, -.905], [.0165, -.865], [.0190, -.858], [.0165, -.850], [.0135, -.848]], .002, 2), 18), f2, 180); top = c[-1]
    g = geo.lathe(geo.round_profile([[.0185, -.052], [.0230, -.048], [.0230, .048], [.0185, .052]], .002, 1), 24); g.a['hem'] = np.where(np.abs(g.v[:, 1]) < .040, (g.v[:, 1] + .040) * .17, .5); g.a['hems'] = np.arctan2(g.v[:, 0], g.v[:, 2]) * .0230; k.add(g.xf(t=c[np.argmin(np.abs(y - .55))]), mt, 170); k.add(geo.lathe(geo.round_profile([[.018, -.050], [.0245, -.046], [.0225, -.020], [.032, .010], [.028, .020], [.012, .022]], .003, 2), 20).xf(t=top), f2, 200)
    if th == 'red':
        for s in (1, -1):
            a = np.linspace(0, 1, 9); p = [[.010 * np.sin(u * 4) * s, .725 + .085 * np.sin(u * 3.9) * (1 - u * .15) + .030 * u, s * (.020 + .098 * np.sin(u * 2.6) ** .9 * (1 - .25 * u))] for u in a]; k.add(horn(p, .0190, 56, 62, 14), 'bone', 460)
        k.add(geo.autouv(warband.skull(.150).xf(R.axis_rot([0, 1, 0], PI / 2), (.000, .742, 0))), 'bone', 700, 1.1); k.add(crystal(.165, .027, 6, 4, .785), gem, None, 1.6); k.add(geo.join([crystal(.060, .012, 5, 7 + i, 0).xf(R.axis_rot([np.cos(i * 2.1), 0, np.sin(i * 2.1)], .5), (np.sin(i * 2.1) * .016, .775, np.cos(i * 2.1) * .016)) for i in range(3)]), gem, None, 1.4)
        for i, (a_, L_) in enumerate(((.8, .20), (2.9, .26), (4.9, .16))): rag(k, cl, top + [np.sin(a_) * .024, -.040, np.cos(a_) * .024], [np.sin(a_), 0, np.cos(a_)], L_, .020, i)
    elif th == 'ember':
        for i in range(5): a = i * 2 * PI / 5; d = np.array([np.sin(a), 0, np.cos(a)]); k.add(horn([[0, .712, 0] + d * .016, [0, .745, 0] + d * .058, [0, .820, 0] + d * .072, [0, .895, 0] + d * .056, [0, .965, 0] + d * .014], .0120, 34, 0, 8), 'iron', 170)
        k.add(geo.join([wear.ring(.066, .0052, 30).xf(RX(PI / 2), (0, .800, 0))]), 'iron', 260); k.add(crystal(.190, .040, 7, 12, .735, .4), gem, None, 1.5); k.add(geo.join([crystal(.070, .014, 5, 20 + i, 0).xf(R.axis_rot([np.cos(i * 1.57), 0, np.sin(i * 1.57)], .5), (np.sin(i * 1.57) * .022, .730, np.cos(i * 1.57) * .022)) for i in range(4)]), gem, None, 1.4); [chain(k, 'iron', [np.sin(a) * .060, .760, np.cos(a) * .060], 5, .9) for a in (.63, 3.1)]
    elif th == 'storm':
        for s in (1, -1): k.add(guard([[0, .700, .010 * s], [0, .728, .060 * s], [0, .800, .088 * s], [0, .880, .060 * s], [0, .935, .082 * s], [0, 1.020, .046 * s]], geo.rrect(.015, .014, .004, 2), [1.3, 1.2, 1., .9, .7, .08]), 'silver', 320); k.add(guard([[.010 * s, .705, 0], [.046 * s, .735, 0], [.056 * s, .800, 0], [.030 * s, .875, 0]], geo.rrect(.012, .010, .003, 2), [1.2, 1., .7, .1], (0, 0, 1.)), 'silver', 170)
        k.add(crystal(.245, .030, 6, 12, .748, .45), gem, None, 1.6); k.add(geo.join([crystal(.040, .009, 5, 40 + i, -.02).xf(R.axis_rot([1, 0, .4], .3 * i), (np.cos(i * 2.1) * .030, .965 + i * .024, np.sin(i * 2.1) * .030)) for i in range(3)]), gem, None, 1.5); k.add(wear.ring(.044, .0036, 28).xf(R.axis_rot([1, 0, 0], PI / 2 + .35), (0, .860, 0)), 'silver', 240); rag(k, cl, top + [0, -.04, -.022], [0, 0, -1], .20, .016); rag(k, cl, top + [.02, -.04, .01], [1, 0, .5], .15, .014, 2)
    else:
        a = np.arange(60) * 2 * PI / 60; k.add(geo.sweep(np.c_[0 * a, .835 + np.cos(a) * .098, np.sin(a) * .098], geo.rrect(.026, .018, .005, 2), X, True), 'gilt', 520); k.add(geo.join([spike([0, .835 + np.cos(b) * .104, np.sin(b) * .104], [0, np.cos(b), np.sin(b)], .046 if i % 2 == 0 else .030, .0115, 4) for i, b in enumerate(np.arange(1, 8) * 2 * PI / 8 + PI)]), 'iron', 240); k.add(crystal(.130, .036, 7, 9, .772, .42), gem, None, 1.5)
        for b in (.9, 2.24, 4.04, 5.38): k.add(guard([[0, .835 + np.cos(b) * .092, np.sin(b) * .092], [0, .835 + np.cos(b) * .062, np.sin(b) * .062], [0, .835 + np.cos(b) * .036, np.sin(b) * .036]], geo.rrect(.014, .012, .003, 1), [1.1, .8, .5]), 'gilt', 70)
        chain(k, 'iron', [0, .735, .085], 6, 1.1); chain(k, 'iron', [0, .735, -.085], 5, 1.1); rag(k, cl, top + [.02, -.045, 0], [1, 0, 0], .17, .020)


MAKE = dict(kael=sword, nyra=fang, bram=hammer, elara=staff)
def fill(k, who):
    fill_mats(k)
    for th in KINDS: MAKE[who](k, th)
