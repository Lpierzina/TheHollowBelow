"""Faceted crystal clusters shared by the Crystal Crawler and the Stone Warden."""
from pipeline import *  # noqa: F401,F403
from paint import rgb


def crystal(base, d, L, r, seed, sides=6, tip=.34, variant=None):
    """One prism with an off-centre point. Returns verts, faces, normals, uvs (flat shaded, strip UVs)."""
    g = np.random.default_rng(seed); R = look(d, (.3, .2, 1)).astype(float); base = np.asarray(base, float)
    a = np.sort((np.arange(sides) + g.uniform(-.22, .22, sides)) / sides * 2 * np.pi); rr = r * g.uniform(.82, 1.12, sides)
    lo = np.stack([np.cos(a) * rr * .80, np.zeros(sides), np.sin(a) * rr * .80], 1)
    hi = np.stack([np.cos(a) * rr, L * (1 - tip * g.uniform(.6, 1.25, sides)), np.sin(a) * rr], 1); top = np.array([g.uniform(-.35, .35) * r, L, g.uniform(-.35, .35) * r])
    V, N, U, Fc = [], [], [], []; k = (g.integers(4) if variant is None else variant) * .25
    for i in range(sides):
        j = (i + 1) % sides; q = [lo[i], lo[j], hi[j], hi[i], top]; u0, u1 = k + .25 * (i + .04) / sides, k + .25 * (i + .96) / sides
        for ids in ((0, 1, 2, 3), (3, 2, 4)):
            p = np.array([q[x] for x in ids]); n = np.cross(p[1] - p[0], p[2] - p[0]); n /= max(np.linalg.norm(n), 1e-12)
            if n @ (p.mean(0) - [0, p.mean(0)[1], 0]) < 0:
                p = p[::-1]; n = -n; ids = ids[::-1]
            o = len(V); uu = {0: (u0, .985), 1: (u1, .985), 2: (u1, 1 - hi[j][1] / L * .97), 3: (u0, 1 - hi[i][1] / L * .97), 4: ((u0 + u1) / 2, .015)}
            for x, w in zip(p, ids):
                V.append(base + R @ x); N.append(R @ n); U.append(uu[w])
            Fc += [(o, o + 1, o + 2)] + ([(o, o + 2, o + 3)] if len(ids) == 4 else [])
    return V, Fc, N, U


def merge(items):
    V, Fc, N, U = [], [], [], []
    for v, f, n, u in items:
        o = len(V); V += v; N += n; U += u; Fc += [tuple(i + o for i in t) for t in f]
    return V, Fc, N, U


def paint_crystal(deep, mid, hot):
    """Texture strip: four variants of six facets, base at the bottom, point at the top."""
    def f(S):
        y, x = np.mgrid[0:S, 0:S]; u, v = (x + .5) / S, 1 - (y + .5) / S; p = np.stack([u.ravel() * 4, v.ravel() * 1.6, 0 * u.ravel()], 1).astype(F); n = S * S
        col = np.floor(u.ravel() * 24); r = (np.sin(col * 91.7) * 43758.5) % 1; fr = (u.ravel() * 24) % 1; h = v.ravel()
        fog = fbm(p, (9, 3, 1), 4, seed=3) + (r - .5) * .35; crack = sstep(.80, .93, ridge(p + vec(0, 0, 1) * (col[:, None] * .7).astype(F), (8, 3.5, 2), 3, seed=7)); rim = np.maximum(sstep(.10, .0, fr), sstep(.90, 1., fr)); band = sstep(.75, 1, np.sin(h * 60 + fbm(p, 6, 2) * 8)) * .25
        t = clamp(h * .75 + fog * .7 + .05); one = np.ones((n, 1), F)
        base = mix(mix(one * deep, one * mid, sstep(0, .55, t)), one * hot, clamp(sstep(.6, 1.15, t) + rim * .45 + crack * .5)); base = base * (.45 + .55 * sstep(0, .25, h))[:, None]
        glow = clamp(.05 + .55 * sstep(.75, .05, h) * sstep(-.1, .35, fog) + crack * .5 + band * .4 + rim * .10 + .25 * sstep(.85, 1, h)) * sstep(.0, .10, h)
        emi = (mix(one * mid, one * hot, glow) * glow[:, None])
        q = lambda a: a.reshape(S, S, -1).astype(F)
        nrm = np.stack([fbm(p, (12, 5, 1), 3, seed=5) * .14, fbm(p, (12, 5, 1), 3, seed=15) * .14, np.ones(n, F)], 1)
        return dict(base=clamp(q(base)), nrm=norm(q(nrm)), orm=clamp(q(np.stack([.4 + .6 * sstep(0, .2, h), .16 + crack * .25 + .15 * sstep(.1, .5, fog) + .3 * sstep(.15, 0, h), np.zeros(n)], 1))), emi=clamp(q(emi)), alpha=np.ones((S, S), F))
    return f


TEAL = paint_crystal(rgb('#0b3a42'), rgb('#1f9a97'), rgb('#a9f5e4'))
