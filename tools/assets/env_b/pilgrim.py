"""pilgrim.glb: the standing stones at which pairs of pilgrims once practised on their way down. A rough menhir with one dressed face, and let
into that face, side by side, the print of a foot and the print of a paw. Language, colours and tools are those of ancient.glb."""
from kit import *
from cave import scatter
from ancient import ST, SD, SL, BR, GL


def oval(cx, cy, rx, ry, a=0, n=14):
    t = np.arange(n) / n * 2 * np.pi; c, s = np.cos(np.radians(a)), np.sin(np.radians(a)); x, y = rx * np.cos(t), ry * np.sin(t); return np.c_[cx + x * c - y * s, cy + x * s + y * c]


def inlay(P, d=.016): return extrude(P, d, 'glow', .003, 25, tint=GL, ao=0, wear=0)


def spline(P, n=5):
    """Closed Catmull-Rom curve through the points."""
    P = np.asarray(P, float); out = []
    for i in range(len(P)):
        a, b, c, d = P[i - 1], P[i], P[(i + 1) % len(P)], P[(i + 2) % len(P)]
        for t in np.arange(n) / n: out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)


def foot(k=1.0):
    """A bare left foot, 0.27 m from heel to toe, centred."""
    sole = spline([(-.004, -.135), (.030, -.118), (.034, -.080), (.020, -.030), (.030, .020), (.050, .058), (.040, .084), (.004, .082), (-.034, .066), (-.050, .034), (-.046, -.020), (-.040, -.080), (-.032, -.120)])
    toes = [oval(.037, .112, .0185, .023, -8), oval(.007, .117, .0125, .0165, 4), (oval(-.018, .109, .0115, .015, 12)), oval(-.039, .094, .0105, .0135, 20), oval(-.056, .073, .0095, .012, 30)]
    return [p * k for p in [sole, *toes]]


def paw(k=1.0):
    """The print of something that walks on its toes: one broad pad, four small ones, and the points of the claws."""
    pad = spline([(0, .010), (.034, -.004), (.060, -.044), (.058, -.078), (.030, -.088), (0, -.078), (-.030, -.088), (-.058, -.078), (-.060, -.044), (-.034, -.004)])
    toes = [oval(s * .031, .072, .0205, .032, -s * 8) for s in (-1, 1)] + [oval(s * .078, .024, .0185, .029, -s * 24) for s in (-1, 1)]
    claws = [oval(s * .037, .121, .0055, .010, -s * 8, 8) for s in (-1, 1)] + [oval(s * .097, .066, .0055, .010, -s * 26, 8) for s in (-1, 1)]
    return [p * k for p in [pad, *toes, *claws]]


@prop
def pilgrim_stone():
    H, LEAN = 1.56, 5.0
    def f(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]; u = np.clip(y / H, -.2, 1.1); w = .49 - .13 * u - .035 * np.sin(u * 5 + .6); t = .185 - .045 * u
        x = x + .030 * np.sin(y * 2.3 + .4); side = np.abs(x) - w; rough = .028 * fbm3(P * 3.1, 3, 5) + .010 * fbm3(P * 9, 2, 8)
        back = -z - t - .05 * noise3(P * 2.2, 12); front = z - t + .05 * sstep(.80, 1.0, np.abs(x) / w) + .05 * sstep(1.34, 1.56, y)   # dressed only as far as the edges
        top = y - H + .16 * (np.abs(x - .07) / .34) ** 1.8 + .07 * noise3(P * 3, 3); d = smax(smax(side, top, .06), smax(back, front, .03), .045)
        face = np.clip((.30 - np.abs(x)) * 20, 0, 1) * np.clip((y - .55) * 12, 0, 1) * np.clip((1.34 - y) * 12, 0, 1); d = d + rough * (1 - .88 * face)
        niche = np.maximum(np.maximum(np.abs(x) - .262, np.abs(y - .955) - .225), np.abs(z - t) - .020); d = smax(d, -niche, .008)                     # the sunk field for the two prints
        for k, yy in enumerate((.46, .395, .33)): d = smax(d, -(np.maximum(np.maximum(np.abs(y - yy - .02 * np.sin(x * 7 + k)) - .009, np.abs(x) - (.30 - .05 * k)), np.abs(z - t) - .012)), .006)
        d = smax(d, .30 - np.sqrt((x - .62) ** 2 + (y - 1.46) ** 2 + (z - .05) ** 2) , .03)                                                            # a corner went long ago
        return d.astype(np.float32)
    stone = sculpt(f, (-.68, -.14, -.36), (.68, 1.72, .36), 150, 5200, 'stone_carved', 46, ST * 1.02, seed=4)
    T = lambda y: .185 - .045 * y / H                                                                                                                    # where the dressed face is
    g = [stone]
    for P, cx in ((foot(1.22), -.128), (paw(1.16), .126)):
        for q in P: g.append(inlay(q + [cx, 0]).move(0, .955, T(.955) - .020 + .003))
    for s in (-1, 1): g.append(sweep(rect(.012, .016, .003), .050, n=26, mat='bronze', tint=BR).move(s * .030, 1.262, T(1.262) + .002))                     # the bond: two rings through each other
    g = [join(g).rot('x', -LEAN)]
    g.append(block(1.16, .11, .62, 77, .03, .8, 'stone_carved', SD * 1.05).rot('y', 2).move(.02, .045, .40)); g.append(block(.50, .09, .34, 78, .03, .9, 'stone_carved', SD).rot('y', -9).move(-.50, .03, .86))
    g.append(rock((.42, .30, .34), 21, 260, tint=ST * .9, res=34).move(-.52, 0, -.06)); g.append(rock((.34, .24, .30), 22, 220, tint=ST * .86, res=32).move(.55, 0, .02)); g.append(scatter(12, 9, .6, 1.0, .03, .10, ST * .9, sz=.8))
    base = join(g); return dict(geo=join([base, moss_on(base, 9, 6, .08, .20, .03, region=lambda p: (np.abs(p[:, 0]) > .30) | (p[:, 1] < .2))]), col=[cbox(0, .78, -.02, .47, .78, .22)], maxd=.5, note='faces +Z; the two prints are glow parts at y 0.95')


if __name__ == '__main__':
    for k in [k for k, f in PROPS.items() if k != 'pilgrim_stone']: PROPS.pop(k)
    build('pilgrim', sys.argv[1:])
