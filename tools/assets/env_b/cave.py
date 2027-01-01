"""cave.glb: rock, crystal, fungus, roots. Origin: base centre; hanging pieces (stalactites, root_curtain, vine_hanging) have it at
the ceiling; shroom_shelf has it on the wall (wall plane z = 0, facing +Z)."""
from kit import *
ROCK = np.array([.74, .78, .80]); DAMP = np.array([.56, .61, .64]); WARM = np.array([.86, .78, .68])
TEAL = np.array([.03, .40, .37]); ICE = np.array([.32, .92, .84]); DEEP = np.array([.008, .10, .13]); BARK = np.array([.50, .50, .50])
def mixc(a, b, t): t = np.clip(t, 0, 1)[:, None]; return np.asarray(a) * (1 - t) + np.asarray(b) * t


@prop
def boulder_a(): g = rock((1.0, .95, .95), 3, 420); return dict(geo=g, col=auto_boxes(g, 1))
@prop
def boulder_b(): g = rock((1.8, 1.4, 1.35), 8, 700, strata=.8); return dict(geo=g, col=auto_boxes(g, 2))
@prop
def boulder_c(): g = rock((2.5, 2.1, 2.1), 21, 1000, planes=14, strata=.9, res=64); return dict(geo=join([g, moss_on(g, 9, 4, min_up=.86, r1=.42)]), col=auto_boxes(g, 2))
@prop
def boulder_d(): g = rock((1.5, 2.9, 1.4), 34, 900, planes=13, strata=.6, res=64); return dict(geo=g, col=auto_boxes(g, 3))


def scatter(n, seed, r0, r1, s0, s1, tint=ROCK, sx=1.0, sz=1.0, y=0.0):
    r = RNG(seed); gs = []
    for i in range(n):
        a, d, s = r.uniform(0, 2 * np.pi), r.uniform(r0, r1), r.uniform(s0, s1); g = pebble(s * r.uniform(.6, 1.2, 3) * [1, .75, 1], seed * 100 + i, tint=tint)
        gs.append(g.rot('y', r.uniform(0, 360)).move(np.cos(a) * d * sx, s * .22 + y, np.sin(a) * d * sz))
    return join(gs)


@prop
def rock_cluster_a():
    a = rock((1.7, 1.5, 1.3), 51, 560, strata=.8).move(-.35, 0, -.1); b = rock((1.0, .8, .9), 52, 300).rot('y', 40).move(.75, 0, .25); c = rock((.6, .55, .7), 53, 180).move(.1, 0, .85)
    return dict(geo=join([a, b, c, scatter(7, 5, .9, 1.35, .10, .24)]), col=auto_boxes(a, 2) + auto_boxes(b, 1) + auto_boxes(c, 1))
@prop
def rock_cluster_b():
    a = rock((1.5, 2.6, 1.2), 61, 620, strata=.7).rot('z', 7).move(-.4, 0, 0); b = rock((1.2, 1.5, 1.1), 62, 380).rot('z', -9).move(.6, 0, .2); c = rock((1.4, .6, 1.0), 63, 260, strata=1).move(.1, 0, .95)
    g = join([a, b, c]); return dict(geo=join([g, moss_on(g, 6, 3, min_up=.7), scatter(8, 6, 1.1, 1.6, .10, .26)]), col=auto_boxes(a, 2) + auto_boxes(b, 1) + auto_boxes(c, 1))
@prop
def pebbles(): return dict(geo=join([scatter(9, 7, .1, .6, .06, .17), scatter(13, 8, .2, .9, .03, .09, WARM)]), col=[])
@prop
def slab_a():
    g = rock((2.6, .85, 1.7), 71, 760, planes=9, strata=.9, chips=6, sink=.30, res=72); return dict(geo=g, col=[cbox(0, float(np.percentile(g.v[:, 1], 90)) / 2, 0, 1.08, float(np.percentile(g.v[:, 1], 90)) / 2, .68)])


def cyluv(g, circ, seed=0, cx=0, cz=0):
    """Wrap uv around Y with a whole number of metres so there is one invisible seam: circ = metres per turn."""
    P = g.v[g.f]; a = np.arctan2(P[:, :, 0] - cx, P[:, :, 2] - cz) / (2 * np.pi); a = np.where(a < a.max(1, keepdims=True) - .5, a + 1, a)
    g.uv = np.stack([a * circ, -P[:, :, 1] + RNG(seed).uniform(0, 5)], -1); return g


def drip(spikes, tris, seed, up=-1, res=110, flare=.55, mat='stone_carved', tint=(.50, .55, .57), extra=.18):
    """Dripstone: fused tapering spikes with beaded rings and vertical flutes. spikes: (x, z, length, radius, lean_x, lean_z)."""
    H = max(s[2] for s in spikes); W = max(np.hypot(s[0], s[1]) + s[3] * 2.2 for s in spikes); r = RNG(seed); ph = r.uniform(0, 7, (len(spikes), 4)); bump = r.uniform(.25, .75, (len(spikes), 2))
    def f(P):
        y = P[..., 1] * up; d = None
        for k, (x, z, L, R, lx, lz) in enumerate(spikes):
            t = np.clip(y / L, 0, 1); cx, cz = x + lx * t * L + .03 * L * np.sin(t * 5 + ph[k, 0]) * t, z + lz * t * L + .03 * L * np.sin(t * 4 + ph[k, 1]) * t
            dx, dz = P[..., 0] - cx, P[..., 2] - cz; a = np.arctan2(dz, dx); rad = np.hypot(dx, dz); fl = (1 - t) ** .7
            prof = R * ((1 - t) ** (1.45 if up < 0 else 1.05) * .85 + .085 * (1 - t ** 6) + flare * np.exp(-t * L / (R * .7)) + .16 * np.exp(-((t - bump[k, 0]) / .05) ** 2) * (1 - t) + .20 * np.exp(-((t - bump[k, 1]) / .035) ** 2) * (1 - t))
            prof = prof * (1 + fl * (.13 * np.sin(a * 3 + ph[k, 2] + t * 1.5) + .09 * np.abs(np.sin(a * 3.5 + ph[k, 0])) + .04 * np.sin(a * 11 + ph[k, 3])) + .05 * np.sin(t * L * 9 + 1.5 * np.sin(a + ph[k, 1])))
            e = np.maximum((rad - prof) * .86, y - L); d = e if d is None else smin(d, e, .20 * min(R * 2, .8))
        d = np.maximum(d, -y - extra + .10 * np.sin(P[..., 0] * 5) * np.cos(P[..., 2] * 4)); return d + .010 * W * fbm3(P * [3, 1, 3], 2, seed)
    lo = np.array([-W, -extra - .15 if up > 0 else -H - .1, -W]); hi = np.array([W, H + .1 if up > 0 else extra + .15, W])
    g = sculpt(f, lo, hi, res, tris, mat, 80, tint, seed=seed, uv=False); u = g.fn(); u = u[:, 1] / (np.linalg.norm(u, axis=1) + 1e-9); c = g.v[g.f][:, :, 1].mean(1) * up
    g.keep(~((np.abs(u) > .8) & (c < -extra * .4)))
    # each face follows its nearest spike, so grain runs down the drip
    P = g.v[g.f].mean(1); t = np.stack([np.hypot(P[:, 0] - x - lx * np.clip(P[:, 1] * up, 0, L), P[:, 2] - z - lz * np.clip(P[:, 1] * up, 0, L)) / R + 40 * np.maximum(0, P[:, 1] * up - L) for x, z, L, R, lx, lz in spikes], -1).argmin(-1)
    Q = g.v[g.f]; uv = np.zeros((len(P), 3, 2))
    for k, (x, z, L, R, lx, lz) in enumerate(spikes):
        m = t == k; h = np.clip(Q[m][:, :, 1] * up, 0, L); a = np.arctan2(Q[m][:, :, 0] - x - lx * h, Q[m][:, :, 2] - z - lz * h) / (2 * np.pi); a = np.where(a < a.max(1, keepdims=True) - .5, a + 1, a); uv[m] = np.stack([a * max(1, round(2 * np.pi * R)) * 1.0, -Q[m][:, :, 1] + k * .37], -1)
    g.uv = uv; return g
def tipwet(H, up): return lambda P: mixc((1.08, 1.0, .92), (.80, 1.05, 1.08), np.maximum(0, P[:, 1] * up / H) ** 1.5)


@prop
def stalactite_a(): g = paint(drip([(0, 0, 2.2, .30, .02, 0), (.42, .10, 1.15, .17, .03, 0), (-.34, .22, .8, .15, -.02, .03), (.05, -.36, 1.4, .16, 0, -.03)], 700, 1), tipwet(2.2, -1)); return dict(geo=g, col=[], ground=None)
@prop
def stalactite_b(): g = paint(drip([(0, 0, 4.0, .52, .02, .01), (.70, .15, 2.1, .28, .03, 0), (-.55, .42, 1.6, .24, -.02, .02), (-.3, -.58, 2.6, .27, 0, -.02), (.42, -.55, .9, .18, .02, -.02)], 1300, 2, res=130), tipwet(4, -1)); return dict(geo=g, col=[], ground=None)
@prop
def stalactite_c():
    r = RNG(4); g = drip([(x, .16 * np.sin(x * 3), L, .15 + .05 * L, .02 * x, .02) for x, L in zip(np.linspace(-1.25, 1.25, 8) + r.uniform(-.1, .1, 8), (.7, 1.25, .8, 1.5, 1.0, 1.7, .6, .9))], 1000, 3, res=130, flare=.75)
    return dict(geo=paint(g, tipwet(1.7, -1)), col=[], ground=None)
@prop
def stalagmite_a(): g = paint(drip([(0, 0, .95, .25, .02, 0), (.32, .16, .45, .16, 0, 0), (-.26, .20, .3, .14, 0, 0)], 420, 11, 1, 80), tipwet(1, 1)); return dict(geo=g, col=[cbox(0, .4, 0, .2, .4, .2)])
@prop
def stalagmite_b(): g = paint(drip([(0, 0, 1.9, .36, .03, 0), (.52, .10, 1.0, .24, .02, 0), (-.36, .42, .6, .20, 0, .02), (-.2, -.45, .75, .2, 0, -.02)], 800, 12, 1, 100), tipwet(2, 1)); return dict(geo=g, col=[cbox(0, .85, 0, .28, .85, .28), cbox(.52, .45, .1, .18, .45, .18)])
@prop
def stalagmite_c(): g = paint(drip([(0, 0, 2.9, .58, -.02, .01), (.85, -.1, 1.7, .38, .03, 0), (-.72, .38, 1.1, .32, -.02, .01), (.25, .78, .75, .28, 0, .02), (-.3, -.7, 1.3, .3, 0, -.02)], 1300, 13, 1, 120), tipwet(3, 1)); return dict(geo=g, col=[cbox(0, 1.3, 0, .45, 1.3, .45), cbox(.85, .8, -.1, .3, .8, .3), cbox(-.72, .5, .38, .26, .5, .26), cbox(-.3, .6, -.7, .24, .6, .24)])


@prop
def column_rock():
    r = RNG(5); ph = r.uniform(0, 7, 6)
    def f(P):
        y = P[..., 1]; t = y / 8; cx = .22 * np.sin(t * 4 + 1); cz = .18 * np.sin(t * 3.3 + 2.2); d = None
        for k, (ox, oz, R) in enumerate(((0, 0, .62), (.48, .22, .40), (-.40, .36, .36), (.06, -.50, .42))):
            dx, dz = P[..., 0] - cx - ox * (1 + .5 * np.cos(t * 6.28)), P[..., 2] - cz - oz * (1 + .5 * np.cos(t * 6.28)); a = np.arctan2(dz, dx)
            waist = 1 + 1.25 * np.exp(-t * 6.5) + 1.45 * np.exp(-(1 - t) * 5.0); q = R * waist * (1 + .11 * np.sin(a * 3 + ph[k] + t * 3) + .10 * np.abs(np.sin(a * 3.5 + ph[k + 1])) + .06 * np.sin(y * 2.4 + 1.4 * np.sin(a + ph[k])))
            e = (np.hypot(dx, dz) - q) * .82; d = e if d is None else smin(d, e, .16)
        return np.maximum(np.maximum(d, -y - .15), y - 8.15) + .07 * fbm3(P * [1.1, .7, 1.1], 2, 55)
    g = sculpt(f, (-2.3, -.2, -2.3), (2.3, 8.2, 2.3), 150, 2600, 'rock_cave', 75, (1, 1, 1), seed=5, uv=False); cyluv(g, 5.0, 3); u = g.fn(); u = np.abs(u[:, 1]) / (np.linalg.norm(u, axis=1) + 1e-9); c = g.v[g.f][:, :, 1].mean(1); g.keep(~((u > .9) & ((c < -.05) | (c > 8.05))))
    return dict(geo=g, col=[cbox(0, 1, 0, 1.05, 1, 1.05), cbox(.15, 4, .1, .72, 2.2, .72), cbox(0, 7.1, 0, 1.0, .9, 1.0)])


def splinter(L, w, t, seed, mat='wood_aged', tint=(.8, .78, .74)):
    """Snapped board: long axis Y, jagged ends."""
    r = RNG(seed); n = 4; x = np.linspace(-w / 2, w / 2, n); top = L / 2 - r.uniform(0, .28, n) * min(L, 1); bot = -L / 2 + r.uniform(0, .22, n) * min(L, 1); q = [(a, b) for a, b in zip(x, bot)] + [(a, b) for a, b in zip(x[::-1], top[::-1])]
    g = extrude(q, t, mat, .008 if t > .03 else 0, tint=np.asarray(tint) * r.uniform(.75, 1.1)); return g.uvbox(1, seed)


def heap(w, d, h, seed, n, s0, s1, tris, core_tris, tint=ROCK, exp=1.5, core=.80, small=.34, skirt=0, pw=.62):
    """Collapse pile: a rough core with interlocking blocks seated into it, big ones low, small ones high."""
    r = RNG(seed)
    def hgt(x, z): q = np.clip(1 - (np.abs(x / (w / 2)) ** exp + np.abs(z / (d / 2)) ** exp), 0, 1); return h * q ** pw
    def f(P): return np.maximum((P[..., 1] - hgt(P[..., 0] / .86, P[..., 2] / .86) * core + .10 * h) * .55 + .16 * fbm3(P * 1.6, 3, seed), -P[..., 1] - .1)
    gs = [sculpt(f, (-w / 2, -.1, -d / 2), (w / 2, h * 1.05, d / 2), 60, core_tris, 'rock', 40, tint * .45, seed=seed, floor=-.02)]; k = 0; P = []
    for q in range(skirt):
        a = (q + r.uniform(-.25, .25)) / skirt * 2 * np.pi; e = 2 / exp; x, z = np.sign(np.cos(a)) * abs(np.cos(a)) ** e * w * .43, np.sign(np.sin(a)) * abs(np.sin(a)) ** e * d * .43; s = r.uniform(.45, .8) * s1 * .62; P.append((x, z, s * .7, 1))
        gs.append(block(s * r.uniform(.8, 1.3), s * .8, s, seed * 90 + q, .06 * s, .5, 'rock', tint * r.uniform(.8, 1.05), skew=.17, ang=45).rot(r.normal(size=3), r.uniform(0, 35)).move(x * .97, s * .28, z * .97))
    P = [(x, s * .4, z, s) for x, z, s, _ in P]
    while k < n:                                               # best-candidate placement over the slope, so no bare face shows
        s = (s0 + (s1 - s0) * r.uniform() ** 1.3); best = None
        for _ in range(40):
            a, q = r.uniform(0, 2 * np.pi), np.sqrt(r.uniform(0, .80)); e = 2 / exp; x, z = np.sign(np.cos(a)) * abs(np.cos(a)) ** e * w / 2 * q, np.sign(np.sin(a)) * abs(np.sin(a)) ** e * d / 2 * q; H = hgt(x, z)
            m = min([np.sqrt((x - u) ** 2 + (H - v) ** 2 + (z - t) ** 2) / (s + c) for u, v, t, c in P] + [9]) + r.uniform(0, .05)
            if best is None or m > best[0]: best = (m, x, z, H)
        _, x, z, H = best; s *= 1.05 - .30 * H / h
        P.append((x, H, z, s)); sz = s * r.uniform(.75, 1.25, 3) * [1, .8, 1]
        g = (block(*sz, seed * 50 + k, .06 * s, .5, 'rock', tint, skew=.17, var=.16, ang=45) if s > small and k % 3 else pebble(sz * 1.05, seed * 50 + k, tint=tint, n=20)).rot(r.normal(size=3), r.uniform(0, 40))
        nx, nz_ = (hgt(x - .1, z) - hgt(x + .1, z)), (hgt(x, z - .1) - hgt(x, z + .1)); g.rot((nz_, 0, -nx + 1e-3), min(35, 60 * np.hypot(nx, nz_))).rot('y', r.uniform(-40, 40)).move(x * .92, max(s * .25, hgt(x * 1.07, z * 1.07) * core - .10 * h + s * .26), z * .92); gs.append(g); k += 1
    return gs, hgt


@prop
def rubble_large():
    gs, H = heap(6.3, 4.0, 3.5, 7, 32, .75, 1.7, 90, 90, exp=2.0, core=.86, skirt=15, pw=.85); r = RNG(9)
    for i, (x, y, z, rx, rz) in enumerate([(-1.3, 1.35, 1.15, 38, 24), (1.7, 1.0, 1.0, 55, -32), (.2, 2.2, .75, 28, -58)]): gs.append(block(.22, 2.3 - .3 * i, .2, 80 + i, .02, .3, 'wood_aged', (.72, .70, .66)).uvbox(1, i).rot('x', rx).rot('z', rz).move(x, y, z))
    for i, (x, y, z) in enumerate([(-.6, 1.5, 1.35), (1.05, 2.1, .7), (2.1, .55, 1.1)]): gs.append(block(.75, .5, .55, 90 + i, .035, .8, 'masonry', (.9, .9, .88)).rot((1, .4, .6), 30 + 25 * i).move(x, y, z))
    return dict(geo=join(gs + [scatter(9, 77, 2.0, 2.9, .14, .34, sz=.72)]), col=[cbox(0, .7, 0, 2.75, .7, 1.7), cbox(0, 2.0, 0, 1.9, .75, 1.05), cbox(0, 3.1, 0, .95, .5, .55)], maxd=1.4, cull=True, note='collapse pile, blocks the full 6 m; overlap neighbours to seal wider passages')
@prop
def rubble_small():
    gs, _ = heap(2.6, 1.9, .95, 17, 11, .28, .8, 70, 90, small=.42, skirt=9); return dict(geo=join(gs + [scatter(8, 78, .8, 1.3, .08, .2)]), col=[cbox(0, .3, 0, 1.0, .3, .7), cbox(0, .68, 0, .5, .2, .35)], cull=True)


@prop
def soft_earth():
    r = RNG(3); cl = np.column_stack([r.uniform(-.8, .8, 40), r.uniform(-.7, .7, 40), r.uniform(.05, .17, 40)])
    def H(x, z): q = np.hypot(x / .86, z / .74); return 1.12 * (np.exp(-(q / .70) ** 3.4) * .92 + .08 * np.clip(1 - q, 0, 1)) - .05 * sstep(.8, 1.05, q)
    def f(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]; d = (y - H(x, z)) * .45
        for a, c, s in cl: h = float(H(a, c)); d = smin(d, sd_ell(P, (a, h - s * .1, c), (s, s * .8, s * 1.1)), .05)
        for k in range(4):                                    # paw rakes on the front slope hint at digging
            x0 = -.24 + .13 * k; d = smax(d, .042 - np.linalg.norm(np.stack([x - x0 - .10 * (y - .5), np.maximum(np.abs(y - .50) - .22, 0), (y - H(x, z)) * .5], -1), axis=-1) + 5 * (z < 0), .04)
        return np.maximum(d, -y - .05) + .045 * fbm3(P * 5.5, 3, 3) * np.clip(H(x, z) * 4, 0, 1)
    g = sculpt(f, (-1, -.1, -.95), (1, 1.4, .95), 90, 950, 'dirt_path', 55, (.34, .37, .38), seed=3, wear=.6); g.keep(g.v[g.f][:, :, 1].max(1) > -.01); gs = [paint(g, lambda P: .70 + .45 * sstep(.05, 1.0, P[:, 1]))]
    for i in range(12):
        a = i * 2.4; q = r.uniform(.25, .7); x, z = .86 * q * np.cos(a), .74 * q * np.sin(a); y = float(H(x, z)); o = nz(np.array([np.cos(a), .5, np.sin(a)])); L = r.uniform(.16, .34); w = r.normal(0, .014, (4, 3))
        P = [np.array([x, y, z]) - o * .06, np.array([x, y, z]) + o * L * .35, np.array([x, y, z]) + o * L * .7 - [0, L * .15, 0], np.array([x, y, z]) + o * L - [0, L * .55, 0]] + w; gs.append(tube(resample(P, 9), (.026, .004), 5, 'bark', .1, i, tint=BARK * 1.1, cap0=False, ang=70))
    for i in range(26): a = r.uniform(0, 7); q = r.uniform(.72, 1.12); s = r.uniform(.05, .15); gs.append(pebble(s * r.uniform(.7, 1.2, 3), 400 + i, 'dirt_path', (.40, .43, .44), 10).move(.92 * q * np.cos(a), s * .2, .84 * q * np.sin(a)))
    return dict(geo=join(gs + [scatter(6, 31, .7, 1.05, .05, .13, WARM * .8)]), col=[cbox(0, .5, 0, .72, .5, .5)], note='diggable by Bristle')


@prop
def debris_pile():
    gs, _ = heap(1.5, 1.1, .85, 27, 13, .22, .58, 60, 90, tint=ROCK * .95, small=.36); r = RNG(2)
    for i, (x, y, z, L, a, b) in enumerate([(-.30, .62, .25, 1.05, 50, 28), (.32, .55, .30, .95, 38, -42), (.05, .78, .02, .9, 12, 66), (-.45, .35, .42, .7, 70, -20), (.52, .35, .05, .8, 20, -18), (.12, .42, .48, .75, 78, 55)]):
        gs.append(splinter(L, r.uniform(.11, .18), .035, 40 + i).rot('y', r.uniform(-30, 30)).rot('x', -a).rot('z', b).move(x, y, z))
    return dict(geo=join(gs + [scatter(9, 41, .55, .85, .05, .14)]), col=[cbox(0, .4, 0, .62, .4, .42)], cull=True, note='clearable debris')


@prop
def mineral_wall():
    from scipy.spatial import Voronoi
    r = RNG(12); W, H = .82, 1.42; pts = np.column_stack([r.uniform(-W, W, 26), r.uniform(0, H, 26)])
    for _ in range(6): D = pts[:, None] - pts[None]; L = np.linalg.norm(D, axis=-1) + np.eye(26); pts += (D / L[..., None] ** 3 * .0012).sum(1).clip(-.05, .05); pts = np.clip(pts, [-W * .92, .08], [W * .92, H * .94])
    ref = np.vstack([pts, pts * [-1, 1] + [2 * W, 0], pts * [-1, 1] - [2 * W, 0], pts * [1, -1], pts * [1, -1] + [0, 2 * H]]); vo = Voronoi(ref); gs = []
    for i in range(26):
        P = vo.vertices[vo.regions[vo.point_region[i]]]; c = P.mean(0); P = c + (P - c) * .955 + r.normal(0, .010, P.shape); P = P + (np.abs(P[:, :1]) > W * .97) * r.normal(0, .045, P.shape) + (P[:, 1:] > H * .97) * r.normal(-.02, .05, P.shape); P[:, 1] = np.maximum(P[:, 1], 0); edge = 1 - max(abs(c[0]) / W, abs(c[1] / H - .5) * 2) ** 3
        top = .08 + .22 * edge + r.uniform(-.06, .06); c2 = c + (P - c) * .80; q = np.vstack([np.column_stack([P, np.full(len(P), -.12)]), np.column_stack([P, np.full(len(P), top * .65)]), np.column_stack([c2, top + ((c2 - c) @ r.normal(0, .28, 2))])]); k = np.hypot(c[0] / W, (c[1] - H * .5) / (H * .52)); 
        q[:, :2] = np.where(True, q[:, :2], 0); g = hull_pts(q, 'plaster', 38, tint=np.array([.95, .97, .92]) * r.uniform(.72, 1.0) * (1 if i % 3 else [.62, .86, .84])); gs.append(g.uvbox(seed=i))
    gs.append(box(1.5, 1.3, .1, mat='rock', tint=ROCK * .25).move(0, .66, -.08))
    for i in range(16): a = r.uniform(0, 2 * np.pi); x, y = .70 * np.cos(a) * r.uniform(.5, 1.05), .71 + .62 * np.sin(a) * r.uniform(.5, 1.0); gs.append(shard(r.uniform(.10, .24), r.uniform(.025, .045), 300 + i, base=(.35, .62, .58), tip=(.8, .95, .9)).mx(align((r.normal(0, .5), r.normal(0, .5), 1))).move(x, y, .16))
    return dict(geo=join(gs + [scatter(8, 91, .5, .9, .05, .15, np.array([1.1, 1.08, 1.0]), sz=.5)]), col=[cbox(0, .71, 0, .80, .71, .2)], note='breakable plug, front faces +Z')


def shard(L, R, seed, base=DEEP, tip=ICE, mid=TEAL, mat='crystal', sides=6, dull=0.0):
    """One crystal along +Y: uneven hexagonal prism with an off-centre faceted point."""
    r = RNG(seed); a = np.arange(sides) / sides * 2 * np.pi + r.uniform(0, .5, sides) + r.uniform(0, 7); N = [np.array([np.cos(t), .035, np.sin(t)]) for t in a]; D = [R * r.uniform(.74, 1.0) for _ in a]
    ta = np.arange(sides) / sides * 2 * np.pi + r.uniform(0, 7); st = r.uniform(.45, .85, sides); N += [nz(np.array([np.cos(t), s, np.sin(t)])) for t, s in zip(ta, st)]; D += [n[1] * (L - R * r.uniform(0, .7)) for n in N[sides:]]
    N.append(np.array([0, -1, 0])); D.append(L * .06); g = hull_planes(np.array(N), np.array(D), mat, 4, inner=(0, L * .3, 0), wear=.4, ao=.7); g.uvbox(seed=seed); g.uv *= 1 / max(1, L * .8) ** .8
    t = lambda P: P[:, 1] / L
    return paint(g, lambda P: mixc(mixc(base, mid, t(P) * 2.2), tip, (t(P) - .45) * 1.6) * r.uniform(.8, 1.1))


def crystals(n, L0, L1, seed, spread=.5, lean=38, ratio=.105, base_r=None, rocky=True, rock_tris=300, hero=0, **k):
    r = RNG(seed); gs = []; R = spread
    for i in range(n):
        f = i / max(1, n - 1); a = i * 2.4 + r.uniform(-.4, .4); d = R * np.sqrt(f) * r.uniform(.75, 1.1); L = L1 + (L0 - L1) * f ** .75 * r.uniform(.8, 1.15); tilt = lean * (d / R) * r.uniform(.7, 1.25) + r.uniform(0, 6)
        g = shard(L, L * ratio * r.uniform(.8, 1.3) * (1.0 if i else 1.12), seed * 30 + i, **k).rot('z', -tilt).rot('y', -np.degrees(a)).move(np.cos(a) * d * .8, -.01 * L1, np.sin(a) * d * .8); gs.append(g)
    if rocky: gs += [rock((R * 2.9, R * 1.05, R * 2.5), seed, rock_tris, strata=.4, sink=.22, res=44, tint=DAMP)]; gs.append(scatter(int(6 + n * .4), seed, R * 1.1, R * 1.75, R * .10, R * .3, DAMP))
    r2 = RNG(seed + 1)
    for i in range(int(n * .6)): a = r2.uniform(0, 7); gs.append(shard(L0 * r2.uniform(.25, .6), L0 * .05, seed * 77 + i, **k).rot('z', -r2.uniform(20, 65)).rot('y', -np.degrees(a)).move(np.cos(a) * R * 1.12, R * .05, np.sin(a) * R * 1.12))
    return join(gs)


@prop
def crystal_a(): g = crystals(9, .35, 1.25, 3, .36); return dict(geo=g, col=[cbox(0, .45, 0, .32, .45, .32)])
@prop
def crystal_b(): g = crystals(13, .55, 2.1, 5, .62, lean=46); return dict(geo=g, col=[cbox(0, .7, 0, .55, .7, .55)])
@prop
def crystal_c(): g = crystals(15, .7, 3.0, 9, .85, lean=42, ratio=.10, rock_tris=420); return dict(geo=g, col=[cbox(0, 1.1, 0, .75, 1.1, .75)])
@prop
def crystal_small_a(): g = crystals(7, .16, .5, 13, .16, rock_tris=120); return dict(geo=g, col=[])
@prop
def crystal_small_b(): g = crystals(9, .10, .32, 15, .22, lean=60, rock_tris=110); return dict(geo=g, col=[])
@prop
def crystal_giant():
    g = crystals(11, 1.4, 6.0, 23, 1.15, lean=36, ratio=.10, rock_tris=700); return dict(geo=g, col=[cbox(0, 1.6, 0, 1.05, 1.6, 1.05), cbox(0, 4.2, 0, .5, 1.2, .5)], maxd=1.6)


def mushroom(H, R, seed, dome=.55, droop=.25, n=22, bend=.08, stem=.09, spots=True, gills=True, skirt=True, tris_low=False, top=(.02, .20, .21), rim=(.26, .95, .82), under=(.08, .80, .70), stemc=(.50, .86, .84), wob=.05, tilt=8):
    """Glowing cap on a curved stem. Cap top is lit skin with a hot rim, the gills underneath carry most of the light."""
    r = RNG(seed); a = r.uniform(0, 2 * np.pi); off = np.array([np.cos(a), 0, np.sin(a)]) * bend * H; ph = r.uniform(0, 7, 3); hd = R * dome
    P = resample([(0, -.02 * H, 0), off * .15 + [0, H * .30, 0], off * .7 + [0, H * .66, 0], off + [0, H - hd * .55, 0]], 7 if not tris_low else 5); sr = stem * H
    st = tube(P, [sr * 1.35, sr * .95, sr * .78, sr * .70, sr * .72, sr * .80, sr * .95][:len(P)] if not tris_low else [sr * 1.3, sr * .85, sr * .75, sr * .8, sr], 9 if H > 1 else 6, 'shroom_stem', .06, seed, tint=stemc, ang=70); paint(st, lambda p: mixc((.75, .72, .66), (1, 1.15, 1.12), p[:, 1] / H))
    prof = [(1.0, -droop), (1.0 - .015, -droop * .82), (.955, -droop * .45), (.86, .02), (.70, .36), (.48, .68), (.25, .90), (.08, 1.0), (.0, 1.02)] if not tris_low else [(1.0, -droop), (.95, -droop * .4), (.74, .32), (.42, .76), (.0, 1.0)]
    wv = lambda t, y: 1 + wob * np.sin(3 * t + ph[0]) + wob * .6 * np.sin(5 * t + ph[1])
    cap = lathe([(q * R, y * hd) for q, y in prof], n, 'shroom_cap', wv, cap0=False, cap1=False, ang=75, uscale=1); lip = lambda p: np.hypot(p[:, 0], p[:, 2]) / R
    cap.v[:, 1] += R * .05 * np.sin(np.arctan2(cap.v[:, 0], cap.v[:, 2]) * 4 + ph[2]) * np.clip(np.hypot(cap.v[:, 0], cap.v[:, 2]) / R, 0, 1) ** 3
    paint(cap, lambda p: mixc(mixc(np.asarray(top) * 1.5, top, lip(p) * 1.3), rim, sstep(.80, 1.02, lip(p)))); gs = [cap]
    m = n * 2 if gills else n; u = lathe([(sr * .8, hd * .10), (R * .30, hd * .34), (R * .66, hd * .16), (R * .90, -hd * droop * .5), (R * .985, -hd * droop * .98)], m, 'shroom_cap', wv, cap0=False, cap1=False, ang=30)
    if gills: k = (np.arange(m) % 2).repeat(5).reshape(m, 5); V = u.v.reshape(m, 5, 3); V[:, 1:4, 1] += np.where(k[:, 1:4] == 1, -.07 * R, .03 * R) ; u.v = V.reshape(-1, 3)
    u.v[:, 1] += R * .05 * np.sin(np.arctan2(u.v[:, 0], u.v[:, 2]) * 4 + ph[2]) * np.clip(np.hypot(u.v[:, 0], u.v[:, 2]) / R, 0, 1) ** 3
    q = u.fn().sum(0)
    if q[1] > 0: u.f = u.f[:, ::-1]; u.uv = u.uv[:, ::-1]
    paint(u, lambda p: mixc(np.asarray(under) * [1.6, 1.1, 1.1], under, lip(p))); u.ao[:] = .5; gs.append(u)
    if spots:
        for i in range(int(6 if not tris_low else 3)):
            t, q = r.uniform(0, 7), r.uniform(.15, .75); y = np.interp(q, [p[0] for p in prof][::-1], [p[1] for p in prof][::-1]); s = R * r.uniform(.05, .12); d = lathe([(s, 0), (s * .7, s * .35), (0, s * .45)], 6, 'shroom_cap', cap0=False, cap1=False, tint=(.55, 1, .9), ang=80, ao=.3)
            gs.append(d.mx(align((q * np.sin(t) * .9, 1.0 - q * .4, q * np.cos(t) * .9))).move(q * R * np.sin(t), y * hd - s * .05, q * R * np.cos(t)))
    if skirt and not tris_low: gs.append(lathe([(sr * 2.0, hd * -.75), (sr * 1.5, hd * -.52), (sr * .85, hd * -.38)], 10, 'shroom_stem', lambda t, y: 1 + .14 * np.sin(5 * t), cap0=False, cap1=False, tint=np.asarray(stemc) * 1.1, ang=80))
    c = join(gs).rot((np.sin(a + 1), 0, np.cos(a + 1)), r.uniform(-tilt, tilt)).move(*(off + [0, H - hd, 0])); return join([st, c])


def filament(p, L, seed, r0=.012, tip=.035, seg=5, sway=.12, c0=(.10, .55, .50), c1=(.5, 1, .9)):
    r = RNG(seed); q = np.array(p) + np.column_stack([np.cumsum(r.normal(0, sway * L / seg, seg + 1)), -np.linspace(0, L, seg + 1), np.cumsum(r.normal(0, sway * L / seg, seg + 1))]); q[0] = p
    t = tube(q, (r0, r0 * .35), 3, 'shroom_cap', tint=(1, 1, 1), ang=80, ao=.3, cap0=False, cap1=False); y1 = p[1]; paint(t, lambda P: mixc(c0, c1, (y1 - P[:, 1]) / L))
    b = lathe([(0, -tip * 1.5), (tip * .8, -tip * .5), (tip * .55, tip * .5), (0, tip * 1.6)], 5, 'glow', cap0=False, cap1=False, tint=(.45, 1, .88), ao=0, wear=0); return [t, b.move(*q[-1])]


@prop
def shroom_giant():
    H, R = 5.0, 2.35; g = mushroom(H, R, 4, dome=.52, droop=.42, n=32, bend=.07, stem=.052, wob=.035, tilt=4); r = RNG(8); gs = [g]; T = bvh(g)
    for i in range(28):
        t = i * 2.399; q = R * (.95 if i % 2 else r.uniform(.45, .85)); x, z = g.v[:, 0].mean() * .5 + q * np.cos(t), q * np.sin(t); h = T.ray_cast(Vector((x, 2.0, z)), Vector((0, 1, 0)), 5)
        if h[0] is None: continue
        gs += filament((x, h[0].y + .03, z), r.uniform(.8, 2.3) * (1.1 if i % 2 else 1), i, .016, .04)
    for i in range(5):                                        # frilled oral arms, jellyfish style
        a = i * 2 * np.pi / 5 + .3; c = np.array([.24 * np.cos(a), 0, .24 * np.sin(a)]); y = np.linspace(3.95, 2.35 + .3 * r.uniform(), 9); w = np.linspace(.17, .03, 9); V = []
        for k in range(9): s = .22 * np.sin(k * 1.7 + i); d = np.array([np.cos(a + s * 1.5), 0, np.sin(a + s * 1.5)]); n = np.array([-d[2], 0, d[0]]); o = c * (1 + .12 * k) + [0, y[k], 0]; V += [o - n * w[k] + d * .05 * (-1) ** k, o + d * .04, o + n * w[k] - d * .05 * (-1) ** k]
        F = [f for k in range(8) for j in (0, 1) for f in ((3 * k + j, 3 * k + j + 1, 3 * k + j + 4), (3 * k + j, 3 * k + j + 4, 3 * k + j + 3))]; F += [f[::-1] for f in F]; m = Geo(V, F, 'shroom_cap', 80, (.16, .8, .72), ao=.4).uvbox(); m.part[len(F) // 2:] = 1; gs.append(m)
    for i, (x, z, h) in enumerate([(.75, .45, .8), (-.6, .6, .55), (.25, -.8, .65)]): gs.append(mushroom(h, h * .42, 60 + i, tris_low=True, n=12, gills=False).move(x, 0, z))
    return dict(geo=join(gs), col=[cbox(0, 2, 0, .3, 2, .3)], maxd=1.5)


@prop
def shroom_a():
    r = RNG(3); gs = []
    for i in range(7): a, d = i * 2.4, .20 * np.sqrt(i / 7); h = r.uniform(.14, .32); gs.append(mushroom(h, h * r.uniform(.30, .40), i, dome=.9, droop=.15, n=9, tris_low=True, gills=False, spots=i < 2, bend=.2, tilt=16).move(d * np.cos(a), 0, d * np.sin(a)))
    return dict(geo=join(gs), col=[])
@prop
def shroom_b():
    gs = [mushroom(h, R, 20 + i, dome=.42, droop=.3, n=16 if i < 1 else 11, tris_low=i > 0, gills=i < 2, spots=i < 3, bend=.16, stem=.07, tilt=12, top=(.03, .17, .25)).move(x, 0, z) for i, (h, R, x, z) in enumerate([(.78, .36, 0, 0), (.52, .27, .42, .16), (.36, .17, -.30, .26), (.28, .13, .12, .40), (.20, .10, -.22, -.24)])]; return dict(geo=join(gs), col=[cbox(0, .35, 0, .12, .35, .12)])
@prop
def shroom_c():
    gs = [mushroom(h, R, 40 + i, dome=1.25, droop=.12, n=17 if i < 1 else 11, tris_low=i > 0, gills=i < 2, spots=i < 3, bend=.12, stem=.055, tilt=10, top=(.03, .20, .15), rim=(.40, .95, .62)).move(x, 0, z) for i, (h, R, x, z) in enumerate([(1.5, .36, 0, 0), (1.05, .27, .48, .12), (.70, .19, -.36, .30), (.42, .13, .18, .50), (.34, .11, -.18, -.35)])]; return dict(geo=join(gs), col=[cbox(0, .7, 0, .14, .7, .14), cbox(.48, .5, .12, .1, .5, .1)])


@prop
def shroom_shelf():
    r = RNG(6); gs = []
    for i, (x, y, R) in enumerate([(0, .95, .50), (-.36, .60, .36), (.40, .58, .40), (.05, .28, .30), (-.18, 1.28, .30), (.42, 1.10, .22)]):
        n = 16; t = np.linspace(-.12, np.pi + .12, n); V = []; ph = r.uniform(0, 7)
        for q, yt in ((0, .10), (.5, .13), (.82, .09), (1, 0), (.93, -.035), (.45, -.13), (0, -.26)): rr = q * R * (1 + .07 * np.sin(3 * t + ph)) ; V.append(np.column_stack([rr * np.cos(t), np.full(n, yt * R * 1.6) + q * R * .06 * np.sin(4 * t + ph), rr * np.sin(t) * .82 - .03]))
        K = len(V); f, _ = grid_faces(K, n, False); g = Geo(np.concatenate(V), f, 'shroom_cap', 60, (1, 1, 1)); 
        if g.fn()[: n - 1].sum(0)[1] < 0: g.f = g.f[:, ::-1]
        qv = np.repeat(np.array([0, .5, .82, 1, .93, .45, 0]), n); cc = np.where((np.arange(K * n) // n)[:, None] < 3, mixc((.02, .13, .15), (.05, .32, .30), qv), mixc((.10, .9, .78), (.55, 1, .9), qv)); g.col = cc[g.f]; g.uvbox(); gs.append(g.rot('z', r.uniform(-6, 6)).move(x, y, 0))
    return dict(geo=join(gs), col=[], ground=None, note='origin on the wall at its foot, wall plane z=0, grows toward +Z')


@prop
def tulip_glow():
    r = RNG(9); gs = []
    for i in range(7):
        a, d = i * 2.4, .05 + .20 * np.sqrt(i / 7); H = 1.85 - .16 * i + r.uniform(-.1, .1); ln = r.uniform(.06, .22); P = resample([(0, -.02, 0), (ln * .1, H * .4, 0), (ln * .55, H * .75, 0), (ln, H, 0)], 8); g = [tube(P, (.022, .010), 5, 'shroom_stem', tint=(.38, .62, .55), ang=80)]
        s = r.uniform(.085, .115) * (1 if i < 5 else .75); b = lathe([(.012, 0), (s * .75, s * .5), (s, s * 1.3), (s * .82, s * 2.2), (s * .42, s * 2.9), (s * .10, s * 3.35)], 12, 'shroom_cap', lambda t, y: 1 + .13 * np.cos(4 * t), cap0=False, cap1=True, ang=75, ao=.3); paint(b, lambda p: mixc((.02, .30, .30), (.50, 1, .88), (p[:, 1] / (s * 3)) ** 1.4))
        for k in range(4):                                    # loose outer petals peeling back
            t = k * np.pi / 2 + .4; V = [(.0, s * .15, .01), (-s * .5, s * 1.1, s * 1.02), (0, s * 1.2, s * 1.22), (s * .5, s * 1.1, s * 1.02), (0, s * 2.5, s * 1.35)]; F = [(0, 2, 1), (0, 3, 2), (1, 2, 4), (2, 3, 4)]; F += [f[::-1] for f in F]; m = Geo(V, F, 'shroom_cap', 50, (.06, .46, .42), ao=.3).uvbox(); m.part[4:] = 1; g.append(m.rot('y', np.degrees(t)).move(0, 0, 0))
        for m in g[1:]: m.move(*P[-1])
        b.move(*P[-1]); g.insert(1, b)
        L = r.uniform(.45, .7); lv = []
        for k in range(5): t = k / 4; w = .05 * np.sin(np.pi * min(1, t * .85 + .12)); lv += [(-w, L * t * (1 - .25 * t), .28 * t * t), (0, L * t * (1 - .25 * t) - .012, .28 * t * t + .012), (w, L * t * (1 - .25 * t), .28 * t * t)]
        F = [f for k in range(4) for j in (0, 1) for f in ((3 * k + j, 3 * k + j + 1, 3 * k + j + 4), (3 * k + j, 3 * k + j + 4, 3 * k + j + 3))]; F += [f[::-1] for f in F]; m = Geo(lv, F, 'moss', 70, (.35, .75, .68)).uvbox(); m.part[len(F) // 2:] = 1; g.append(m.rot('y', r.uniform(0, 360)))
        gs.append(join(g).rot('y', np.degrees(-a)).move(d * np.cos(a), 0, d * np.sin(a)))
    return dict(geo=join(gs), col=[])


def cushion(r, x, z, R, h, seg=22):
    """One pillow of moss: full in the middle, lobed at the edge, and the rim goes down into the ground instead of ending on it."""
    a = np.arange(seg) / seg * 2 * np.pi; ph = r.uniform(0, 7, 4); lobe = 1 + .17 * np.sin(2 * a + ph[0]) + .12 * np.sin(3 * a + ph[1]) + .08 * np.sin(5 * a + ph[2]) + .05 * np.sin(9 * a + ph[3]); V = [(x, h, z)]
    for q, u in ((.34, .97), (.62, .80), (.84, .47), (.97, .10), (1.10, -.75), (1.22, -2.2)):
        rr = q * R * (1 + (lobe - 1) * min(1, q * 1.2)) * (1 + r.normal(0, .02, seg)); V += list(np.c_[x + rr * np.cos(a), h * u + h * .10 * np.sin(4 * a + ph[1]) * (u > 0) * q + r.normal(0, .05 * h, seg) * (u > 0), z + rr * np.sin(a)])
    F = [(0, 1 + (k + 1) % seg, 1 + k) for k in range(seg)]
    for w in range(5):
        o = 1 + w * seg; F += [f for k in range(seg) for f in ((o + k, o + (k + 1) % seg, o + seg + (k + 1) % seg), (o + k, o + seg + (k + 1) % seg, o + seg + k))]
    m = Geo(np.array(V), F, 'moss', 75, np.array((.34, .66, .60)) * r.uniform(.8, 1.12), wear=0); m.uv = m.v[m.f][:, :, [0, 2]] * 1.35 + r.uniform(0, 3, 2)
    return paint(m, lambda P: .52 + .48 * np.clip(1.15 - np.hypot(P[:, 0] - x, P[:, 2] - z) / R, 0, 1) ** .7)


@prop
def glow_moss():
    r = RNG(5); gs = []
    for i in range(13):                                       # the large ones in the middle, stragglers round them
        a, d = i * 2.4 + r.uniform(-.3, .3), .80 * np.sqrt(i / 12); R = r.uniform(.26, .40) * (1 - .45 * i / 12); gs.append(cushion(r, d * np.cos(a), d * .78 * np.sin(a), R, .05 + .11 * R + r.uniform(0, .015)))
    m = join(gs); gs = [m]; T = bvh(m)
    for i in range(24):
        a, d = i * 2.4, .72 * np.sqrt(r.uniform()); x, z = d * np.cos(a), d * .8 * np.sin(a); h = T.ray_cast(Vector((x, 1, z)), Vector((0, -1, 0)), 1.1); y = max(0, h[0].y) if h[0] else 0; s = r.uniform(.05, .13); lx, lz = r.normal(0, .03, 2); gs.append(tube([(x, y - .01, z), (x + lx * .4, y + s * .6, z + lz * .4), (x + lx, y + s, z + lz)], (.004, .003), 3, 'shroom_stem', tint=(.3, .7, .6), ang=80, cap0=False, cap1=False))
        q = r.uniform(.009, .018); gs.append(lathe([(0, -q), (q, 0), (0, q * 1.3)], 5, 'glow', cap0=False, cap1=False, tint=np.array((.30, 1, .80)) * r.uniform(.6, 1), ao=0, wear=0).move(x + lx, y + s, z + lz))
    return dict(geo=join(gs), col=[])


@prop
def fern_cave():
    r = RNG(2); gs = []
    for i in range(9):
        L = r.uniform(.7, 1.15); el = r.uniform(.9, 1.35) if i < 6 else r.uniform(.45, .8); n = 10; t = np.linspace(0, 1, n); ang = el - t ** 1.4 * r.uniform(1.0, 1.7); x = np.concatenate([[0], np.cumsum(np.cos(ang[:-1]))]) * L / n; y = np.concatenate([[0], np.cumsum(np.sin(ang[:-1]))]) * L / n; V = []; F = []; C = []
        for k in range(1, n):
            w = .19 * L * np.sin(np.pi * min(1, (k / n) ** .75 * .98 + .03)) + .008; o = np.array([x[k], y[k], 0]); d = nz(np.array([x[k] - x[k - 1], y[k] - y[k - 1], 0])); u = np.array([-d[1], d[0], 0])
            for s in (-1, 1): q = len(V); V += [o - d * .034 * L, o + d * .030 * L, o + d * .085 * L * 1.2 + np.array([0, 0, s * w]) - u * w * .30 * (1 + .4 * k / n), o - d * .004 * L + np.array([0, 0, s * w * .55]) + u * w * .04]; f = [(q, q + 3, q + 1), (q + 3, q + 2, q + 1)] if s > 0 else [(q, q + 1, q + 3), (q + 3, q + 1, q + 2)]; F += f
        F2 = [f[::-1] for f in F]; g = Geo(V, F + F2, 'moss', 60, np.array((.80, 1.0, .85)) * r.uniform(.8, 1.0), ao=.55); g.part[len(F):] = 1; g.uvbox(); paint(g, lambda P: mixc((.55, .6, .6), (1.25, 1.2, 1.0), np.hypot(P[:, 0], P[:, 1]) / L)); gs.append(join([g, tube(np.column_stack([x, y, 0 * x]), (.012, .003), 3, 'bark', tint=(.5, .55, .4), cap0=False, cap1=False)]).rot('y', i * 137.5 + r.uniform(-10, 10)))
    return dict(geo=join(gs), col=[])


def gnarl(P, r0, r1, seed, n=8, m=16, twig=5, tint=BARK, ymin=None):
    """Knotted root with side rootlets."""
    r = RNG(seed); Q = resample(P, m); Q += r.normal(0, r0 * .20, Q.shape) * np.r_[0, np.ones(m - 2), 0][:, None]; rad = np.linspace(r0, r1, m) * (1 + .16 * np.sin(np.arange(m) * 1.9 + seed) + r.normal(0, .06, m)); gs = [tube(Q, rad, n, 'bark', .13, seed, twist=.12, tint=tint, ang=60)]
    for i in range(twig):
        k = r.integers(1, m - 1); d = nz(np.cross(Q[k] - Q[k - 1], r.normal(size=3))); d[1] = -abs(d[1]) if r.uniform() < .7 else d[1]; L = r.uniform(3, 9) * r0; q = [Q[k], Q[k] + d * L * .35, Q[k] + d * L * .7 + r.normal(0, .12 * L, 3), Q[k] + d * L + r.normal(0, .2 * L, 3) - [0, .1 * L, 0]]; q = [np.maximum(v, [-99, -99 if ymin is None else ymin, -99]) for v in q]; gs.append(tube(resample(q, 6), (rad[k] * .42, rad[k] * .06), 4, 'bark', .1, seed + i, tint=np.asarray(tint) * 1.08, cap0=False, ang=70))
    return join(gs)


@prop
def root_a():
    g = join([gnarl([(-2.0, -.12, .1), (-1.2, .22, -.05), (-.3, .34, .12), (.6, .20, -.08), (1.3, .28, .1), (2.05, -.12, 0)], .19, .12, 1, 9, 18, ymin=-.1), gnarl([(-1.7, -.1, -.45), (-.8, .12, -.2), (.1, .16, .28), (1.0, .10, .42), (1.7, -.1, .6)], .10, .06, 2, 7, 14, ymin=-.1), gnarl([(-1.2, -.08, .5), (-.4, .2, .22), (.4, .42, -.02), (1.2, .14, -.42), (1.6, -.1, -.6)], .075, .04, 3, 6, 14, ymin=-.1)])
    g = join([g, moss_on(g, 7, 3, .08, .18, .03, min_up=.55)]); return dict(geo=g, col=[cbox(0, .18, .02, 1.7, .22, .20)], note='crosses along X; vault or step over')
@prop
def root_b():
    g = join([gnarl([(-1.6, -.15, .3), (-1.1, .55, .15), (-.2, 1.15, 0), (.7, 1.05, -.1), (1.35, .45, .05), (1.75, -.15, .2)], .20, .15, 5, 9, 20, ymin=-.1), gnarl([(-1.35, -.1, -.35), (-.7, .55, -.1), (.1, .95, .15), (.8, 1.2, .1), (1.5, .3, -.4), (1.7, -.12, -.5)], .11, .06, 6, 7, 16, ymin=-.1), gnarl([(-.2, 1.15, 0), (-.15, .6, .3), (.05, -.1, .5)], .09, .05, 7, 6, 9, 3, ymin=-.1), gnarl([(.6, 1.1, -.05), (.5, .5, -.35), (.65, -.1, -.6)], .08, .05, 8, 6, 9, 3, ymin=-.1)])
    return dict(geo=join([g, moss_on(g, 6, 5, .08, .18, .03, min_up=.6)]), col=[cbox(-1.35, .3, .2, .2, .35, .2), cbox(1.5, .3, .1, .2, .35, .2), cbox(0, 1.05, 0, 1.0, .2, .22)], note='knee-high to waist-high arch, crosses along X')
@prop
def root_curtain():
    r = RNG(4); gs = []
    for i in range(19):
        x = -1.45 + 2.9 * i / 18 + r.normal(0, .05); L = r.uniform(1.2, 2.9) * (1 - .15 * abs(x)); R = r.uniform(.022, .075); m = 9; t = np.linspace(0, 1, m); q = np.column_stack([x + .16 * np.sin(t * 5 + i) * t + r.normal(0, .03, m), .12 - (L + .12) * t, .13 * np.sin(t * 4 + i * 2) + r.normal(0, .03, m)]); gs.append(tube(q, np.linspace(R, R * .12, m), 5 if R > .045 else 4, 'bark', .15, i, tint=BARK * r.uniform(.8, 1.2), ang=70, cap0=False))
        for k in range(2): j = r.integers(2, m - 2); d = r.normal(0, .18, 2); gs.append(tube([q[j], q[j] + [d[0] * .6, -.15, d[1] * .5], q[j] + [d[0], -.42, d[1]]], (R * .4, .003), 3, 'bark', 0, i, tint=BARK * 1.2, cap0=False, cap1=False, ang=70))
    gs.append(gnarl([(-1.6, .02, 0), (-.6, -.08, .08), (.4, .0, -.06), (1.6, -.04, .02)], .11, .08, 44, 7, 14, 4)); return dict(geo=join(gs), col=[], ground=None, note='origin at the ceiling, 3 m wide along X, hangs 2.9 m')
@prop
def vine_hanging():
    r = RNG(14); gs = []
    for i in range(5):
        L = r.uniform(1.6, 2.7); m = 11; t = np.linspace(0, 1, m); q = np.column_stack([(-.35 + .17 * i) + .10 * np.sin(t * 6 + i), .08 - (L + .08) * t, .10 * np.cos(t * 5 + i * 1.7)]); gs.append(tube(q, (.018, .006), 4, 'bark', 0, i, tint=(.42, .55, .40), ang=80, cap0=False))
        for k in range(1, m):
            for s in (-1, 1):
                a = r.uniform(0, 360); w = r.uniform(.045, .075) * (1.2 - .5 * t[k]); V = [(0, 0, 0), (-w * .75, -w * .9, w * .5), (0, -w * .8, w * .85), (w * .75, -w * .9, w * .5), (0, -w * 2.4, w * .75)]; F = [(0, 1, 2), (0, 2, 3), (1, 4, 2), (2, 4, 3)]; F += [f[::-1] for f in F]; g = Geo(V, F, 'moss', 60, np.array((.55, .95, .70)) * r.uniform(.7, 1.15)); g.part[4:] = 1; gs.append(g.uvbox().rot('y', a).move(*(q[k] + [0, r.uniform(-.05, .05), 0])))
        gs.append(lathe([(0, -.05), (.022, -.02), (.014, .02), (0, .05)], 5, 'glow', cap0=False, cap1=False, tint=(.35, 1, .8), ao=0, wear=0).move(*q[-1]))
    return dict(geo=join(gs), col=[], ground=None, note='origin at the ceiling')


@prop
def bones_small():
    B = np.array([1.0, .93, .78]); r = RNG(6)
    def sk(P):
        d = sd_ell(P, (0, .075, -.05), (.058, .055, .075)); d = smin(d, sd_cap(P, (0, .060, .02), (0, .045, .13), .036, .020), .03)
        for s in (-1, 1): d = smin(d, sd_cap(P, (s * .045, .062, .025), (s * .060, .055, -.035), .010), .012); d = smax(d, -(sd_ell(P, (s * .040, .082, .028), (.020, .020, .022))), .008)
        d = smin(d, sd_cap(P, (0, .125, -.10), (0, .115, -.03), .006, .008), .02); return smax(d, -sd_ell(P, (0, .055, .150), (.010, .010, .02)), .006)
    skull = sculpt(sk, (-.09, 0, -.15), (.09, .15, .17), 60, 300, 'stone_carved', 60, B).rot('y', 35).rot('z', 8).move(.32, 0, .18); gs = [skull]
    gs.append(tube(resample([(.10, .05, .0), (-.05, .085, -.04), (-.25, .07, -.05), (-.45, .03, .02)], 12), .013, 5, 'stone_carved', .35, 3, tint=B, ang=60))
    for i in range(6):
        for s in (-1, 1):
            if (i, s) in ((2, 1), (5, -1)): continue
            x = .04 - .075 * i; q = .115 - .008 * i; gs.append(tube(resample([(x, .075, -.04), (x - .02, .095, -.04 + s * q * .8), (x - .035, .03, -.03 + s * q * 1.1), (x - .03, .008, -.02 + s * q * .6)], 6), (.007, .004), 4, 'stone_carved', 0, i, tint=B * r.uniform(.85, 1.02), ang=70))
    for i, (x, z, a, L) in enumerate([(-.30, .30, 20, .22), (.10, .34, 100, .19), (-.52, -.14, 60, .20), (.02, -.30, 150, .17)]): b = tube([(-L / 2, .02, 0), (-L / 2 + .02, .018, 0), (-L / 4, .015, .004), (L / 4, .015, .004), (L / 2 - .02, .018, 0), (L / 2, .02, 0)], [.014, .017, .008, .008, .017, .012], 6, 'stone_carved', tint=B, ang=60); gs.append(b.rot('y', a).move(x, 0, z))
    return dict(geo=join(gs), col=[])


if __name__ == '__main__': build('cave', sys.argv[1:])
