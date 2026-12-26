"""Shared sub-assemblies: lamps, wheels, containers, tools, sacks."""
from meshkit import *

REG = []


def prop(**kw):
    def deco(fn):
        def make():
            p = Prop(fn.__name__, **kw)
            fn(p, p.r)
            return p
        REG.append((fn.__module__, fn.__name__, make))
        return fn
    return deco


def extrude(b, poly, p0, p1, mat='iron_worn', tint=(1, 1, 1), up=None, caps=True, crease=True):
    """Extrude a counter-clockwise 2D section (x right, y up, seen from the far end) along p0->p1."""
    p0, p1 = V3(p0), V3(p1)
    x, y, z = frame(p0, p1, up)
    q = np.asarray(poly, float)
    n = len(q)
    A = p0 + q[:, :1] * x + q[:, 1:] * y
    B = A + (p1 - p0)
    L = np.linalg.norm(p1 - p0)
    u0, v0 = b.r.random(2)
    P, UV, N, T = [], [], [], []
    u = 0
    for i in range(n):
        j = (i + 1) % n
        e = q[j] - q[i]
        nn = unit(x * e[1] - y * e[0])
        o = len(P)
        P += [A[i], A[j], B[j], B[i]]
        N += [nn] * 4
        l = np.linalg.norm(e)
        UV += [(u0 + u, v0), (u0 + u + l, v0), (u0 + u + l, v0 + L), (u0 + u, v0 + L)]
        u += l
        T += [(o, o + 1, o + 2), (o, o + 2, o + 3)]
    if caps:
        for S, s in ((A, -1), (B, 1)):
            o = len(P)
            c = q.mean(0)
            P += list(S) + [S.mean(0)]
            N += [z * s] * (n + 1)
            UV += [(u0 + a, v0 + d) for a, d in q] + [(u0 + c[0], v0 + c[1])]
            T += [((o + i, o + (i + 1) % n, o + n) if s > 0 else (o + (i + 1) % n, o + i, o + n)) for i in range(n)]
    b.add(mat, P, T, UV, N, b.shade(tint, .05))


RAIL = [(-.040, 0), (.040, 0), (.040, .010), (.011, .020), (.011, .052), (.026, .058), (.026, .078), (-.026, .078), (-.026, .058), (-.011, .052), (-.011, .020), (-.040, .010)]


def glass(b, prof, sides=8, bright=1.0, y0=None, y1=None):
    """Glowing lamp glass: hot heart, amber rim. Uses the unlit `glow` material."""
    prof = np.array(prof, float)
    b.lathe(prof, sides, 'glow', (1, 1, 1), var=0, crease=180)
    part = b.parts['glow'][-1]
    y = part[2][:, 1]
    t = (y - y.min()) / (np.ptp(y) + 1e-9)
    k = np.exp(-((t - .38) / .36) ** 2)[:, None]
    part[3] = np.clip((np.array([.55, .13, .015]) * (1 - k) + np.array([1.0, .47, .10]) * k) * bright, 0, 1)


def lamp(b, s=1.0, ring=True, cage=4, lit=True):
    """Miner's lamp hanging from its origin, 0.42 m tall."""
    with b.at(s=s):
        if ring:
            a = np.linspace(0, 2 * np.pi, 7, endpoint=False)
            b.tube(np.stack([np.cos(a) * .034, np.sin(a) * .034 - .034, a * 0], -1), .0065, 4, closed=True)
        b.lathe([(.104, -.168), (.108, -.158), (.066, -.118), (.040, -.105), (.036, -.078), (.018, -.066), (0, -.064)], 8, tint=(.80, .76, .72))
        b.lathe([(.060, -.170), (.104, -.168)], 8, tint=(.5, .5, .5), flip=False)
        glass(b, [(.058, -.362), (.080, -.318), (.080, -.232), (.062, -.172)], 8, 1.0 if lit else .25)
        b.lathe([(0, -.420), (.086, -.420), (.094, -.408), (.090, -.382), (.062, -.360)], 8, tint=(.80, .76, .72))
        b.lathe([(.090, -.282), (.095, -.276), (.095, -.262), (.090, -.256)], 8, tint=(.95, .9, .85))
        for i in range(cage):
            q = 2 * np.pi * (i + .5) / cage + .39
            d = np.array([np.cos(q), 0, np.sin(q)])
            b.tube([d * .086 + [0, -.392, 0], d * .097 + [0, -.27, 0], d * .100 + [0, -.162, 0]], .0062, 3, cap=False, tint=(.9, .85, .8))


def wheel(b, R, width, spokes=6, hub=.06, mat='wood_aged', tyre=True, rim=.07, tint=MID, sides=14):
    """Spoked wooden wheel, axis along local X, centred at the origin."""
    with b.at(rz=-90):
        w = width / 2
        ri = R - rim
        r0 = R - (.012 if tyre else 0)
        b.lathe([(ri, -w), (r0, -w)], sides, mat, tint, flip=False)
        b.lathe([(r0, w), (ri, w)], sides, mat, tint)
        b.lathe([(ri, w), (ri, -w)], sides, mat, tint, crease=10)
        if tyre:
            b.lathe([(r0 - .004, -w - .004), (R, -w * .9), (R, w * .9), (r0 - .004, w + .004)], sides, 'iron_worn', (.9, .87, .84))
        else:
            b.lathe([(r0, -w), (r0, w)], sides, mat, tint)
        b.lathe([(0, -w * 1.5), (hub * .8, -w * 1.5), (hub, -w * .9), (hub, w * .9), (hub * .8, w * 1.5), (0, w * 1.5)], 8, mat, DARK)
        for k in range(spokes):
            a = 2 * np.pi * k / spokes + .2
            d = V3(np.cos(a), 0, np.sin(a))
            b.beam(d * hub * .7, d * (ri + .01), width * .62, width * .62, bev=.008, seg=1, ends='none', tint=tint, up=(0, 1, 0))


def iron_wheel(b, R, width, spokes=5, flange=.03, sides=12, tint=(.85, .82, .80)):
    with b.at(rz=-90):
        w = width / 2
        b.lathe([(R * .72, -w), (R, -w), (R, w * .35), (R + flange, w * .5), (R + flange, w), (R * .72, w)], sides, tint=tint)
        b.lathe([(0, w * .5), (R * .74, w * .55)][::-1], sides, tint=(.6, .57, .55), crease=1)
        b.lathe([(R * .74, -w * .3), (0, -w * .3)][::-1], sides, tint=(.6, .57, .55), flip=True)
        b.lathe([(0, -w * 1.4), (R * .24, -w * 1.4), (R * .30, -w), (R * .30, w), (R * .22, w * 1.35), (0, w * 1.35)], 7, tint=tint)


def pick(b, L=.92):
    """Pickaxe standing on its haft end; haft along +Y, head along X."""
    b.beam((0, 0, 0), (0, L, 0), .034, .046, bev=.011, seg=3, taper=1.12, bend=.012, tint=WARM, rough=.6)
    pts = [(-.30, L - .125, 0), (-.20, L - .045, 0), (-.06, L - .018, 0), (.06, L - .018, 0), (.19, L - .045, 0), (.285, L - .11, 0)]
    b.tube(pts, [.006, .019, .028, .028, .020, .013], 5, tint=(.95, .92, .9), up=(0, 0, 1), squash=.8)
    b.lathe([(.030, L - .055), (.040, L - .05), (.040, L + .016), (.032, L + .02), (0, L + .02)], 6, tint=(.8, .77, .75))


def shovel_(b, L=1.18):
    """Shovel standing on its blade tip; haft along +Y, blade facing +Z."""
    b.beam((0, .30, 0), (0, L, 0), .034, .036, bev=.012, seg=2, bend=.012, tint=WARM, rough=.6)
    b.beam((-.07, L, 0), (.07, L, 0), .032, .034, bev=.011, seg=1, tint=WARM, rough=.6)
    w = [0, .075, .108, .112, .100, .032]
    y = [0, .045, .12, .22, .30, .335]
    P = []
    for hw, yy in zip(w, y):
        P += [(-hw, yy, .018), (0, yy, -.012 * (yy > .02)), (hw, yy, .018)]
    P = np.array(P)
    T = [q for j in range(5) for i in range(2) for a in [j * 3 + i] for q in ((a, a + 1, a + 4), (a, a + 4, a + 3))]
    b.add('iron_worn', P + [0, 0, .003], T, P[:, :2] + b.r.random(2), None, (.95, .92, .9))
    b.add('iron_worn', P - [0, 0, .003], np.array(T)[:, ::-1], P[:, :2] + b.r.random(2), None, (.8, .77, .75))
    b.lathe([(.026, .29), (.024, .46), (.02, .465)], 6, tint=(.8, .78, .75))


def hammer(b, L=.42, head=.13):
    b.beam((0, 0, 0), (0, L, 0), .026, .034, bev=.009, seg=1, tint=WARM, rough=.5)
    b.block((0, L - .01, 0), (head, .055, .055), 'iron_worn', 0, bev=.01, tint=(.9, .88, .86), rough=.4)


def stave_barrel(b, H=.92, R=.30, bulge=.065, n=14, tint=MID, missing=(), lid=True, hoops=(.06, .30, .70, .94), lean=(), loose_top=0):
    """Barrel built stave by stave with forged hoops."""
    hs = np.array([0, .25, .5, .75, 1])
    rad = R + bulge * np.sin(np.pi * hs)
    for k in range(n):
        if k in missing:
            continue
        a0, a1 = 2 * np.pi * (k + .035) / n, 2 * np.pi * (k + .965) / n
        dh = b.r.uniform(-.008, .008)
        P, N, UV = [], [], []
        col = np.tile(b.shade(tint, .16), (len(hs) * 2, 1))
        u0, v0 = b.r.random(2)
        am = (a0 + a1) / 2
        out = V3(np.cos(am), 0, -np.sin(am))
        for h, r in zip(hs, rad):
            rr = r + (lean[1] * h ** 2 if lean and k in lean[0] else 0)
            for a, q in ((a0, 0), (a1, 1)):
                P.append((np.cos(a) * rr, h * H + dh * (h == 1), -np.sin(a) * rr))
                N.append(unit(out + V3(np.cos(a), 0, -np.sin(a)) * .9 + V3(0, (.5 - h) * -.5, 0)))
                UV.append((u0 + q * (a1 - a0) * R, v0 + h * H))
        T = [q for j in range(len(hs) - 1) for q in ((j * 2, j * 2 + 1, j * 2 + 3), (j * 2, j * 2 + 3, j * 2 + 2))]
        b.add('wood_aged', P, T, UV, N, col)
        if missing or k % 1 == 0:                        # stave thickness at the rim, inside face when open
            P = np.array(P)
            inn = P * [.90, 1, .90]
            top = [P[-2], P[-1], inn[-1], inn[-2]]
            b.add('wood_aged', top, [(0, 1, 2), (0, 2, 3)], [(0, 0), (.1, 0), (.1, .03), (0, .03)], [(0, 1, 0)] * 4, col[0] * .95)
            if missing or not lid:
                b.add('wood_aged', inn, np.array(T)[:, ::-1], UV, -np.array(N), col * .55)
            if missing:
                for s in (0, 1):
                    e = np.concatenate([[P[j * 2 + s], inn[j * 2 + s]] for j in range(len(hs))])
                    t = np.array(T)
                    b.add('wood_aged', e, t if s == 0 else t[:, ::-1], None, None, col * .8)
    for h in hoops:
        r = np.interp(h, hs, rad)
        r = R + bulge * np.sin(np.pi * h)
        d = bulge * np.pi * np.cos(np.pi * h) * .022 / H
        w = .021
        b.lathe([(r + .001 - d, h * H - w), (r + .010 - d, h * H - w + .003), (r + .010 + d, h * H + w - .003), (r + .001 + d, h * H + w)], n, tint=(.82, .78, .75), crease=50)
    if lid:
        y = H - .045
        th = np.linspace(0, 2 * np.pi, n, endpoint=False)
        P = np.stack([np.cos(th) * R * .97, np.full(n, y), -np.sin(th) * R * .97], -1)
        b.add('wood_planks', P, [(0, i, i + 1) for i in range(1, n - 1)], P[:, [0, 2]] + [.3, .2], [(0, 1, 0)] * n, b.shade(tint) * .92)


def sack(b, w=.55, h=.34, d=.40, tint=(1, 1, 1), tied=True, nu=14, nv=8, slump=.0):
    """Stuffed sack lying on its side: sagging belly, pinched corners at the foot, puckered neck towards +X."""
    r = b.r
    ph = r.random(6) * 6
    prof_v = [0, .06, .16, .32, .52, .70, .82, .885, .93, 1.0]
    prof_k = [.80, .93, 1.0, 1.02, 1.0, .86, .52, .17, .20, .32]
    prof_x = [-.96, -1.0, -.86, -.52, -.08, .30, .52, .66, .76, .98]
    def fn(u, v):
        a = -u * 2 * np.pi
        k, x = np.interp(v, prof_v, prof_k), np.interp(v, prof_v, prof_x)
        c, s_ = np.cos(a), np.sin(a)
        flat = np.interp(v, [0, .06, .25, 1], [.07, .55, 1, 1])     # the sewn foot is a flat seam
        zz = np.sign(c) * abs(c) ** .80 * k * (1.0 + .10 * (1 - flat))
        yy = np.sign(s_) * abs(s_) ** .80 * k * flat
        neck = np.interp(v, [.70, .885, 1], [0, 1, .8])
        f = 1 + (1 - neck) * (.050 * np.sin(2 * a + ph[0] + 5 * v) + .045 * np.sin(3 * a + ph[1] - 7 * v) + .03 * np.sin(5 * a + ph[2] + 9 * v)) + neck * .16 * np.sin(7 * a + ph[3])
        y = yy * h / 2 * f + h * np.interp(v, [0, .15, .6, .885, 1], [.26, .46, .50, .40, .33])
        return x * w / 2, max(y, .010 + .015 * abs(np.sin(2 * a + ph[4]))), zz * d / 2 * f
    b.cloth(fn, nu, nv, (w + d) * 1.2, w * 1.2, tint=tint, both=False, thick=0, tintfn=lambda u, v: .72 + .28 * np.interp(v, [0, .1, .6, .84, .9, 1], [.5, 1, 1, .5, .3, .9]))
    P = np.array([fn(i / nu, 1.0) for i in range(nu)])                    # mouth
    b.add('canvas', np.vstack([P, P.mean(0) - [.03, 0, 0]]), [(i, (i + 1) % nu, nu) for i in range(nu)], None, None, np.array(tint) * .35)
    P = np.array([fn(i / nu, 0.0) for i in range(nu)])                    # sewn foot
    b.add('canvas', np.vstack([P, P.mean(0)]), [((i + 1) % nu, i, nu) for i in range(nu)], None, None, np.array(tint) * .7)
    if tied:
        q = [np.array(fn(i / 7, .888)) for i in range(7)]
        c = np.mean(q, 0)
        for o in (-.008, .010):
            b.tube([c + (p - c) * 1.10 + [o, 0, 0] for p in q], .0085, 4, 'rope', closed=True)
        b.tube([c + [0, h * .10, d * .09], c + [.05, h * .02, d * .16], c + [.10, -h * .22, d * .20]], .006, 4, 'rope')


def jar(b, r, h, mat='plaster', tint=(.6, .5, .4), lid=True):
    b.lathe([(r * .7, 0), (r, h * .25), (r, h * .62), (r * .62, h * .84), (r * .70, h)], 8, mat, tint)
    if lid:
        b.lathe([(r * .80, h * .97), (r * .80, h * 1.06), (0, h * 1.12)], 8, 'wood_aged', DARK)


def rope_wrap(b, c, axis, w, h, turns=3, r=.012, up=None, tint=(1, 1, 1)):
    """Lashing round a rectangular or round timber."""
    c, axis = V3(c), unit(V3(axis))
    x, y, z = frame(c, c + axis, up)
    a = np.linspace(0, 2 * np.pi, 8, endpoint=False) + np.pi / 8
    for k in range(turns):
        o = (k - (turns - 1) / 2) * r * 1.9
        pts = [c + z * (o + b.r.normal(0, .002)) + x * np.sign(np.cos(q)) * abs(np.cos(q)) ** .6 * (w / 2 + r * .5) + y * np.sign(np.sin(q)) * abs(np.sin(q)) ** .6 * (h / 2 + r * .5) for q in a]
        b.tube(pts, r, 4, 'rope', tint, closed=True)


def roof_side(b, S, n, m, tint=(1, 1, 1), thick=.045, step=.5, u_len=1.0, ends=(1, 1)):
    """One roof slope laid in overlapping courses. S(t, k) -> point; t eave..ridge, k along the ridge (0..1)."""
    r = b.r
    ks = np.linspace(0, 1, m + 1)
    eps = 1e-3
    # orientation: outward normal must point up
    a, c, d = S(.5, .5), S(.5, .5 + eps), S(.5 + eps, .5)
    sgn = np.sign(np.cross(c - a, d - a)[1])
    for i in range(n):
        t0, t1 = i / n, min(1, (i + 1.12) / n)
        slope = np.linalg.norm(S(t1, .5) - S(t0, .5))
        u0, v0 = r.random(), .25 * r.integers(0, 4) - .010
        P, N, UV, C = [], [], [], []
        P2, N2, UV2 = [], [], []
        tone = b.shade(tint, .10)
        for j, k in enumerate(ks):
            lo, hi = S(t0, k), S(t1, k)
            up = unit(hi - lo)
            al = unit(S(t0, min(1, k + eps)) - S(t0, max(0, k - eps)))
            nn = unit(np.cross(al, up)) * sgn
            jit = r.normal(0, .010) if 0 < j < m else 0
            q0 = lo + nn * (thick * r.uniform(.8, 1.25)) - up * (.03 + jit)
            q1 = hi + nn * .006
            u = u0 + k * u_len
            P += [q0, q1]
            N += [unit(nn - up * .10), nn]
            UV += [(u, v0 - jit), (u, v0 + slope + .03)]
            cc = tone * r.uniform(.92, 1.06)
            C += [np.clip(cc * 1.05, 0, 1), cc * .86]
            P2 += [q0, lo - up * .025 - nn * .01]
            N2 += [unit(-up + nn * .3)] * 2
            UV2 += [(u, v0 + .02), (u, v0 - .02)]
        T = np.array([q for j in range(m) for a in [j * 2] for q in ((a, a + 2, a + 3), (a, a + 3, a + 1))])
        if sgn < 0:
            T = T[:, ::-1]
        b.add('roof_shingle', P, T, UV, N, np.array(C))
        b.add('roof_shingle', P2, T[:, ::-1], UV2, N2, np.array(C) * .62)
    # boarded underside
    P = np.array([S(t, k) - V3(0, .05, 0) for k in (0, .5, 1) for t in (0, .5, 1)])
    T = np.array([q for j in range(2) for i in range(2) for a in [j * 3 + i] for q in ((a, a + 3, a + 4), (a, a + 4, a + 1))])
    if sgn > 0:
        T = T[:, ::-1]
    uv = np.array([(k * u_len, t * np.linalg.norm(S(1, 0) - S(0, 0))) for k in (0, .5, 1) for t in (0, .5, 1)])
    b.add('wood_planks', P, T, uv[:, ::-1], None, b.shade((.55, .50, .46)))


def loose_shingles(b, S, n, side):
    """A few lifted or slipped shingles that break the silhouette."""
    for _ in range(n):
        t, k = b.r.uniform(.03, .9), b.r.uniform(.05, .95)
        a, up = S(t, k), unit(S(min(1, t + .05), k) - S(t, k))
        al = unit(S(t, min(1, k + .02)) - S(t, max(0, k - .02)))
        nn = unit(np.cross(al, up))
        nn = nn if nn[1] > 0 else -nn
        q = al * b.r.uniform(-.22, .22)
        L = b.r.uniform(.24, .34)
        b.bar(a + nn * .062 - up * .05, a + nn * .035 + up * L + q * .2, b.r.uniform(.13, .20), .022, nn, tint=(.62, .60, .60) if b.r.random() < .6 else (.78, .70, .62), caps=True)


def gable_roof(b, W, L, H, over=.35, gover=.30, course=.5, m=None, sag=.06, flare=.10, barge=True, rafters=0, ridge=True, loose=6, tint=(1, 1, 1), thick=.045, hip=0, barge_w=.20):
    """Pitched roof, ridge along Z, eaves at y=0 over walls at x=+-W/2. Sagging ridge, bell-cast eaves."""
    r = b.r
    hw, hl = W / 2 + over, L / 2 + gover
    ye = -over * H / (W / 2) * .72
    m = m or max(2, int(round(2 * hl / .9)))
    wob = r.normal(0, .02, 9)
    sides = []
    for s in (-1, 1):
        def S(t, k, s=s):
            z = -hl + 2 * hl * k
            dy = -sag * np.sin(np.pi * k) * (.25 + .75 * t) + np.interp(k * 8, range(9), wob) * (1 - t)
            zz = z * (1 - hip * max(0, t - .0) * .0)
            return V3(s * hw * (1 - t), ye + (H - ye) * t - flare * np.sin(np.pi * t) + dy, zz)
        sl = np.hypot(hw, H - ye)
        roof_side(b, S, max(2, int(round(sl / course))), m, tint, thick, course, 2 * hl)
        if loose:
            loose_shingles(b, S, loose, s)
        sides.append(S)
        if barge:
            for k in (0, 1):
                zz = V3(0, 0, .02 if k else -.02)
                pts = [S(t, k) + zz + V3(0, -.03, 0) for t in (-.02, .35, .7, 1.0)]
                for i, (a, c) in enumerate(zip(pts, pts[1:])):
                    b.beam(a, c + unit(c - a) * .02, .055, barge_w, seg=1, bev=.012, tint=DARK, ends=('flat' if i == 0 else 'none', 'none'), bend=0, up=(0, 1, 0), var=.04, rough=.5)
        if rafters:
            for i in range(rafters):
                k = (i + .5) / rafters
                a, c = S(-.015, k), S(.22, k)
                b.beam(a - V3(0, .14, 0), c - V3(0, .14, 0), .09, .12, seg=1, bev=.012, tint=DARK, ends=('flat', 'none'), bend=0)
    if ridge:
        n = 4
        pts = [sides[0](1, k) + V3(0, .055, 0) for k in np.linspace(-.012, 1.012, n + 1)]
        for i, (a, c) in enumerate(zip(pts, pts[1:])):
            for s in (-1, 1):
                q = V3(s * .075, -.035, 0)
                b.beam(a + q, c + q + unit(c - a) * .015, .19, .030, 'wood_aged', bev=.008, seg=1, up=unit(V3(s * .75, 1, 0)), tint=DARK, ends=('flat' if i == 0 else 'none', 'flat' if i == n - 1 else 'none'), bend=0, var=.05, rough=.5)
    return sides


def bucket_(b, H=.32, R=.155, water=False):
    n = 11
    b.lathe([(R * .80, 0), (R, H)], n, 'wood_planks', (.85, .78, .70), wob=.01)
    b.lathe([(R * .90, H), (R * .72, .05), (0, .045)][::-1], n, 'wood_aged', DARK, flip=True)
    b.lathe([(R, H), (R * .90, H)], n, 'wood_aged', MID)
    for h in (.16, .80):
        rr = R * (.80 + .20 * h)
        b.lathe([(rr, H * h - .016), (rr + .008, H * h - .013), (rr + .010, H * h + .013), (rr + .003, H * h + .016)], n, tint=(.8, .76, .72), crease=60)
    a = np.linspace(0, np.pi, 8)
    b.tube(np.stack([np.cos(a) * R * 1.04, H - .02 + np.sin(a) * R * 1.02, np.sin(a) * R * .35], -1), .0075, 4, tint=(.9, .87, .85))
    for s in (-1, 1):
        b.bolt((s * R * .985, H - .03, 0), (s, 0, 0), .022, .014)


def crate_box(b, w, h, d, boards=4, tint=(.92, .84, .74), lid=True, straps=False, missing=()):
    """Boarded box: horizontal boards, corner posts, framing battens and a planked lid."""
    r = b.r
    t = .028
    k = 0
    for face in range(4):
        ry = face * 90
        W, D = (w, d) if face % 2 == 0 else (d, w)
        with b.at(ry=ry):
            for i in range(boards):
                k += 1
                if k in missing:
                    continue
                hh = h / boards
                y = hh * (i + .5) + .01
                b.plank((-W / 2 + .01, y + r.uniform(-.004, .004), D / 2 - t / 2), (W / 2 - .01, y + r.uniform(-.006, .006), D / 2 - t / 2 + r.uniform(-.003, .003)), hh - .010, t, up=(0, 0, 1), tint=tint, bend=.002, rough=.4)
            for s in (-1, 1):
                b.beam((s * (W / 2 - .045), -.0, D / 2 + .012), (s * (W / 2 - .045), h + .015, D / 2 + .012), .10, .032, up=(0, 0, 1), seg=1, bev=.009, tint=tint, bend=0, rough=.6, ends='flat')
                for q in (.09, .5, .91):
                    b.nail((s * (W / 2 - .045) + r.uniform(-.015, .015), h * q, D / 2 + .028), (0, 0, 1), .012)
    if lid:
        n = max(3, int(round(d / .2)))
        for i in range(n):
            z = -d / 2 + d * (i + .5) / n
            b.plank((-w / 2 - .02, h + .025, z), (w / 2 + .02, h + .025 + r.uniform(-.004, .006), z), d / n - .010, .03, tint=tint, bend=.002, rough=.4)
        for s in (-1, 1):
            b.beam((s * w * .33, h + .052, -d / 2 + .03), (s * w * .33, h + .052, d / 2 - .03), .085, .028, seg=1, bev=.008, tint=tint, bend=0, ends='flat')
            for i in range(n):
                b.nail((s * w * .33, h + .066, -d / 2 + d * (i + .5) / n), (0, 1, 0), .012)
