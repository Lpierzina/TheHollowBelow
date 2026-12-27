"""KIT B tiling material sets. Usage: python textures.py [name ...]  (all when empty)
Every normal and AO map is derived from the same synthesized heightfield, so light and paint agree."""
import sys
from texlib import *

SETS = {}
def tex(f): SETS[f.__name__] = f; return f

# metres per tile: also written to props.json so runtime repeat = 1 / tile
TILE = dict(rock_cave=2.5, rock_cliff=6.0, rock=2.0, masonry=2.4, paving=2.4, stone_carved=2.0, moss=1.0, bronze=1.0,
            crystal=1.2, shroom_cap=1.0, shroom_stem=1.0)


def warped(f, amp, seed, octv=3):
    return U + amp * fbm(f, octv, seed), V + amp * fbm(f, octv, seed + 500)


def cracks(nx, ny, seed, amp=.03, width=.0016, keep=.5, f=3):
    """Broken fracture network 0..1 (1 in the crack) that fades in and out so no net pattern reads."""
    u, v = warped(4, amp, seed); u = u + .006 * fbm(24, 3, seed + 9); v = v + .006 * fbm(24, 3, seed + 10)
    e, _, _ = cell_edges(jitter_pts(nx, ny, seed + 2), u, v)
    m = sstep(.5 - keep, .75 - keep + .25, .5 + fbm(f, 2, seed + 3))
    w = width * (.35 + 1.3 * m)
    return (1 - sstep(w * .3, w, e)) * m, (1 - sstep(w, w * 7, e)) * m


def grain(seed, coarse=60):
    """Stone up close: mineral speckle, pores and fine roughness down to the pixel. About -1..1, and the pores alone 0..1."""
    r = np.random.default_rng(seed)
    n = blur(r.normal(size=(N, N)).astype(np.float32), .75); n /= n.std() * 2.6
    g = .55 * fbm(coarse, 3, seed + 1, .7) * 2.2 + .55 * n
    # small round pits in loose clusters
    pores = 0
    for k, (n_, sig) in enumerate(((9000, .9), (2600, 1.5), (500, 2.6))):
        i = np.zeros((N, N), np.float32); i[r.integers(0, N, n_), r.integers(0, N, n_)] = r.uniform(.3, 1, n_); pores = pores + blur(i, sig) * sig * sig * 6.3
    pores = np.clip(pores, 0, 1) * sstep(-.2, .3, fbm(6, 3, seed + 3))
    return np.clip(g, -1, 1), pores


def hairlines(nx, ny, seed, amount=.16, width=.0007):
    """A few short, jagged, broken fractures: never a closed net."""
    u, v = warped(4, .05, seed); u = u + .010 * fbm(22, 4, seed + 9, .62); v = v + .010 * fbm(22, 4, seed + 10, .62)
    e, i, _ = cell_edges(jitter_pts(nx, ny, seed + 2, 1.1), u, v)
    m = sstep(.5 - amount, .72 - amount, .28 + fbm(3, 3, seed + 3)) * sstep(-.25, .1, fbm(11, 3, seed + 4))
    w = width * (.25 + 1.1 * m)
    return (1 - sstep(w * .3, w, e)) * m, (1 - sstep(w, w * 5, e)) * m


def veins(f, seed, width=.02, keep=.5):
    u, v = warped(3, .09, seed, 4)
    n = fbm(f, 4, seed + 5, .45, u=u, v=v)
    m = sstep(1 - keep - .25, 1 - keep + .25, .5 + .9 * fbm(3, 2, seed + 6))
    return (1 - sstep(width * .25, width, np.abs(n) + .008 * fbm(40, 2, seed + 7))) * m


def slabs(nx, ny, seed, u, v, shear=0, edge=.004):
    """Slate-like broken plates: each cell a tilted plane with its own offset, meeting in crisp ledges."""
    r = np.random.default_rng(seed); pts = jitter_pts(nx, ny, seed + 1, 1.1); s = 1 / np.sqrt(nx * ny)
    us = u + shear * v
    e, i, _ = cell_edges(pts, us, v, 4); _, dx, dy = knn_images(pts, 1, us, v); dx, dy = dx[..., 0], dy[..., 0]
    n = len(pts); gx, gy, o = r.normal(0, .3, n), r.normal(-.12, .3, n), r.uniform(-1, 1, n)
    h = (gx[i] * dx + gy[i] * dy + .16 * s * o[i]).astype(np.float32)
    return h, i, 1 - sstep(edge * .2, edge, e)


def rockset(name, tile, seed, big, mid, small, strata_n, strata_amt, pal, vein_col, vein_keep, slope=1.0, damp=1.0, crackn=(3, 4), tone=1.0, sm_amt=1.0, shear=1, relief=1.0):
    wa = .030 * fbm(3, 3, seed); wb = .030 * fbm(3, 3, seed + 500)
    j1, j2 = .0030 * fbm(18, 5, seed + 61, .6), .0030 * fbm(18, 5, seed + 62, .6)      # jagged edges
    u, v = U + wa + j1, V + wb + j2
    A, ia = facets(*big, seed + 1, .85 * slope, .30, .30, k=12, u=u + shear * v, v=v)
    B, ib = facets(*mid, seed + 2, .95 * slope, .32, .45, k=12, u=u + shear * v + .012 * fbm(9, 2, seed + 60), v=v)
    C, ic = facets(*small, seed + 3, .85 * slope, .4, .5, k=10, u=u, v=v)
    P, ip, pe = slabs(max(2, mid[0] - 2), mid[1], seed + 4, u + .01 * fbm(8, 2, seed + 63), v, shear)
    ma = .30 + .70 * sstep(-.25, .3, fbm(4, 2, seed + 11)); mb = .10 + .90 * sstep(-.15, .35, fbm(5, 2, seed + 12)); mp = sstep(-.2, .2, fbm(4, 2, seed + 13))
    # strata: layers of uneven thickness, each a small overhanging ledge, visible only in patches
    r = np.random.default_rng(seed + 20)
    edges = np.sort((np.arange(strata_n) + r.uniform(-.38, .38, strata_n)) / strata_n)
    sv = (V + .030 * fbm(2, 3, seed + 21) + .30 * A + .10 * P + .0035 * fbm(24, 3, seed + 22)) % 1
    li = np.searchsorted(edges, sv.ravel()).reshape(N, N) % strata_n
    lo = edges[li - 1] - (li == 0); hi = edges[li]
    t = ((sv - lo) % 1) / ((hi - lo) % 1)
    lay = r.uniform(0, 1, strata_n)[li]
    S = (.6 * lay + .4 * sstep(0, .10, t) * (1 - .5 * t)).astype(np.float32)
    ms = strata_amt * sstep(-.12, .22, fbm(3, 2, seed + 23))
    cr, soft = hairlines(*crackn, seed + 30, .10, .0009)
    cr2, soft2 = hairlines(crackn[0] * 3, crackn[1] * 2, seed + 40, .08, .0005)
    gr, pores = grain(seed + 75)
    ve = np.maximum(veins(4, seed + 50, .009, vein_keep), .6 * veins(9, seed + 55, .012, vein_keep - .06)) * (.45 + .55 * sstep(-.3, .3, fbm(14, 2, seed + 56)))
    fine = fbm(20, 5, seed + 70, .64); lam = fbm(5, 5, seed + 71, .62, fy=44, v=V + .02 * fbm(3, 3, seed + 72) + .25 * A)
    h = relief * (A * .62 + B * ma * .62 + P * mp * .55 + C * mb * .42 * sm_amt) + S * ms * .013 + (fine * .0052 + lam * .0030 + gr * .00055 - pores * .0011) * (2.5 / tile) ** .5 - cr * .007 - soft * .0016 - cr2 * .003 + ve * .0008
    h = blur(h, .5) * tile
    ao = horizon_ao(h, tile)
    cur = curvature(h, tile); cur2 = curvature(h, tile, 5, 36)
    hs = blur(h / tile, 2.5); gx, gy = grad(hs); st = np.clip(lam * 1.6, -1, 1)
    fa = np.random.default_rng(seed + 90).uniform(-1, 1, 4096)
    paint = .5 * fa[ia % 4096] + .8 * fa[(ib + 777) % 4096] * ma + .55 * fa[(ic * 3 + 99) % 4096] * mb + .6 * fa[(ip + 300) % 4096] * mp
    toplight = np.clip(gy * .7, -1, 1)          # slopes facing up are painted a touch lighter
    val = .46 + .085 * paint + .17 * cur + .06 * cur2 + .11 * st + .17 * toplight + .15 * fbm(3, 4, seed + 91) + .10 * (lay - .5) * ms + .20 * fine + .085 * gr - .13 * pores
    alb = ramp(np.clip(val, 0, 1), pal['val'])
    hue = sstep(-.25, .45, fbm(4, 3, seed + 92) + .25 * fa[(ib + 13) % 4096] + .15 * st)
    alb = mix(alb, ramp(np.clip(val, 0, 1), pal['alt']), hue * pal.get('altamt', .7))
    alb = mul(alb, .5 + .5 * np.clip(ao * 1.15, 0, 1))
    alb = mix(alb, alb * hexc(pal['crack']) * 1.5, np.maximum(.8 * cr, .3 * soft))
    # rust and lime washed down the face, and pale lichen on the parts that stay dry
    run = sstep(.12, .5, fbm(13, 4, seed + 96, .55, fy=2, u=U + .02 * fbm(5, 3, seed + 97)) + .5 * fbm(3, 2, seed + 98)); alb = mix(alb, alb * np.array([1.16, .95, .78], np.float32), run * .5)
    lich = sstep(.20, .34, fbm(12, 5, seed + 99, .6) + .25 * fbm(3, 2, seed + 100) - .12 * (1 - ao)); alb = mix(alb, alb * .55 + np.array([.36, .38, .31], np.float32) * (.75 + .5 * val[..., None]), lich * pal.get('lichen', .25))
    vc = ramp(np.clip(.5 + .3 * cur + .35 * st, 0, 1), vein_col)
    halo = blur(ve, 9)
    alb = mix(alb, alb * hexc(vein_col[1][1]) * 2.0, halo * .7); alb = mix(alb, vc, ve * .62)
    wet = damp * sstep(-.05, .5, fbm(3, 2, seed + 93) + .35 * fbm(18, 2, seed + 94, fy=3) + .2 * (1 - ao))
    alb = mul(alb, 1 - .22 * wet) * tone
    rough = .88 - .34 * wet - .05 * cur + .06 * gr - .16 * ve + .06 * (1 - ao)
    save_set(name, tile, h, alb, rough, 0, ao, ao_strength=1.1, qa=90)


@tex
def rock_cave():
    rockset('rock_cave', TILE['rock_cave'], 11, (3, 5), (6, 10), (22, 26), 8, 1.0,
            dict(val=[(0, '#23292d'), (.3, '#3b464b'), (.55, '#566469'), (.8, '#7b8b8d'), (1, '#a3b1ae')],
                 alt=[(0, '#262322'), (.3, '#433e3a'), (.55, '#645d55'), (.8, '#8c8272'), (1, '#b3a890')], altamt=.62, crack='#554a42'),
            [(0, '#66503d'), (.5, '#9a7d5c'), (1, '#d3b98f')], .46)


@tex
def rock_cliff():
    rockset('rock_cliff', TILE['rock_cliff'], 211, (6, 3), (15, 8), (32, 22), 11, 1.25,
            dict(val=[(0, '#4a4139'), (.3, '#786a59'), (.55, '#a08e75'), (.8, '#c3b092'), (1, '#dfd0b2')],
                 alt=[(0, '#45433f'), (.3, '#716e67'), (.55, '#95918a'), (.8, '#b8b4aa'), (1, '#d6d2c6')], altamt=.75, crack='#6b5a48', lichen=.45),
            [(0, '#8a5a36'), (.5, '#b5824f'), (1, '#dcb98a')], .22, slope=1.15, damp=.25, crackn=(5, 3))


@tex
def rock():
    rockset('rock', TILE['rock'], 431, (3, 3), (8, 8), (20, 20), 7, .45,
            dict(val=[(0, '#3a4043'), (.3, '#59625f'), (.55, '#7b8480'), (.8, '#a0a79f'), (1, '#c4c8bd')],
                 alt=[(0, '#3b3734'), (.3, '#5f5850'), (.55, '#837a6c'), (.8, '#a99e8b'), (1, '#cbc1aa')], altamt=.6, crack='#5c5148'),
            [(0, '#7b6a55'), (.5, '#a8957a'), (1, '#d8cbb0')], .25, slope=.8, damp=.3, crackn=(3, 3), sm_amt=.8)


def blocks_layout(seed, courses, rng_n, vmerge=.0, hj=.2):
    """Irregular coursed blocks covering the unit torus: list of (u0,v0,u1,v1)."""
    r = np.random.default_rng(seed)
    hh = 1 + r.uniform(-hj, hj, courses); ed = np.concatenate([[0], np.cumsum(hh / hh.sum())])
    out = []; prev = []
    for c in range(courses):
        n = rng_n[c % len(rng_n)]
        for _ in range(200):                           # avoid joints lining up with the previous course
            w = r.uniform(.6, 1.5, n); w /= w.sum(); s = r.uniform(); e = (s + np.cumsum(w)) % 1
            if all(abs(wrapd(a - b)) > .055 for a in e for b in prev): break
        prev = e; x = s
        for k in range(n):
            out.append([x, ed[c], x + w[k], ed[c + 1]]); x += w[k]
    return out


def raster_blocks(bl, u, v):
    """Per pixel: block id, local coords (0..1), distance to each side in tile units."""
    idm = np.full((N, N), -1, np.int32); du = np.zeros((N, N), np.float32); dv = du.copy(); W = du + 1; H = du + 1
    uu, vv = u % 1, v % 1
    for k, (a, b, c, d) in enumerate(bl):
        for su in (-1, 0, 1):
            m = (uu >= a + su) & (uu < c + su) & (vv >= b) & (vv < d)
            idm[m] = k; du[m] = uu[m] - a - su; dv[m] = vv[m] - b; W[m] = c - a; H[m] = d - b
    return idm, du, dv, W, H


@tex
def masonry():
    s = 71; tile = TILE['masonry']; r = np.random.default_rng(s)
    bl = blocks_layout(s, 4, [3, 2, 3, 2], hj=.16)
    # split a few big blocks into stacked halves so the coursing is not mechanical
    ex = []
    for i, (a, b, c, d) in enumerate(bl):
        if i in (1, 6): m = lerp(b, d, .56); ex += [[a, b, c, m], [a, m, c, d]]
        elif i == 4: m = lerp(a, c, .4); ex += [[a, b, m, d], [m, b, c, d]]
        else: ex.append([a, b, c, d])
    bl = ex
    u = U + .010 * fbm(5, 3, s + 1) + .003 * fbm(26, 2, s + 2); v = V + .012 * fbm(5, 3, s + 3) + .003 * fbm(26, 2, s + 4)
    idm, du, dv, W, H = raster_blocks(bl, u, v); nb = len(bl)
    # rounded, chipped outline
    qx = np.abs(du - W / 2) - W / 2; qy = np.abs(dv - H / 2) - H / 2; rad = .028
    dist = -(np.hypot(np.maximum(qx + rad, 0), np.maximum(qy + rad, 0)) + np.minimum(np.maximum(qx, qy) + rad, 0) - rad)
    ch, _ = facets(16, 16, s + 5, .9, .5, .9, u=u, v=v); ch2, _ = facets(38, 38, s + 6, .9, .6, .8, u=u, v=v)
    chip = np.clip((norm01(-ch) - .52) * .055, 0, .017) + np.clip((norm01(-ch2) - .5) * .012, 0, .004)
    dist = dist - .0024 - chip * (.25 + .75 * sstep(-.1, .3, fbm(4, 2, s + 30)))
    F, fi = facets(9, 9, s + 7, .5, .8, .5, u=u, v=v); F2, fi2 = facets(26, 26, s + 8, .55, 1, .5, u=u, v=v)
    tx, ty, tz, tl = r.uniform(-.05, .05, nb), r.uniform(-.05, .05, nb), r.uniform(-.006, .006, nb), r.uniform(-1, 1, nb)
    face = tz[idm] + tx[idm] * (du - W / 2) + ty[idm] * (dv - H / 2) + F * .32 + F2 * .24 * (.3 + .7 * sstep(-.1, .3, fbm(5, 2, s + 9)))
    bev = sstep(0, .021, dist); cr, soft = hairlines(3, 3, s + 10, .12, .0011); gr, pores = grain(s + 40)
    fine = fbm(16, 5, s + 11, .66); tool = np.sin(2 * np.pi * (U * 60 + (tl[idm] * 40) * V + 1.5 * fbm(6, 3, s + 41))) * sstep(0, .35, fbm(5, 3, s + 42)) * (dist > 0)
    pits = np.maximum(0, perlin(60, 60, s + 12) - .35)
    h = np.where(dist > 0, .024 * np.sqrt(np.clip(bev, 0, 1)) + face, -.006 + .004 * fbm(30, 4, s + 43, .65)) + fine * .0055 + gr * .00055 - pores * .0010 + tool * .0004 - pits * .004 - (cr * .006 + soft * .0015) * (dist > 0)
    h = np.maximum(h, -.006 + .005 * fbm(20, 4, s + 13, .6)); h = blur(h, .5) * tile
    ao = horizon_ao(h, tile); cur = curvature(h, tile, 1.5, 10); gx, gy = grad(h / tile)
    st = gr
    fa = np.random.default_rng(s + 17).uniform(-1, 1, 4096)
    val = .5 + .13 * tl[idm] + .05 * fa[fi] + .03 * fa[fi2 + 500] + .19 * cur + .075 * gr - .12 * pores + .14 * np.clip(gy * .4, -1, 1) + .13 * fbm(3, 4, s + 18) + .22 * fine
    A = ramp(np.clip(val, 0, 1), [(0, '#353a39'), (.3, '#545c59'), (.55, '#77807a'), (.8, '#9ea398'), (1, '#c3c4b4')])
    B = ramp(np.clip(val, 0, 1), [(0, '#38322c'), (.3, '#5d5347'), (.55, '#857865'), (.8, '#ab9c83'), (1, '#cdbfa3')])
    hue = np.clip(.35 + .4 * fa[(idm + 40) % 4096] + .7 * fbm(3, 3, s + 19), 0, 1)
    alb = mix(A, B, hue * .75)
    alb = mul(alb, .5 + .5 * np.clip(ao * 1.1, 0, 1))
    joint = 1 - sstep(-.002, .006, dist)
    alb = mix(alb, ramp(np.clip(.5 + .6 * fbm(18, 3, s + 20), 0, 1), [(0, '#4a463c'), (.5, '#6d6757'), (1, '#8d8570')]), joint * .85)
    grime = sstep(.1, .55, fbm(4, 3, s + 21) + .3 * fbm(16, 2, s + 22, fy=3) + .5 * (1 - ao))
    alb = mix(alb, alb * hexc('#a7a58a'), grime)
    mossy = sstep(.35, .7, (1 - ao) * 1.3 + .6 * fbm(4, 3, s + 23)) * .55
    alb = mix(alb, ramp(np.clip(.5 + .5 * fine + .3 * cur, 0, 1), [(0, '#262d1c'), (1, '#5d6b3c')]), mossy)
    save_set('masonry', tile, h, alb, .86 + .06 * st - .05 * cur + .08 * joint, 0, ao, ao_strength=1.1, qa=90)


@tex
def paving():
    s = 151; tile = TILE['paving']; r = np.random.default_rng(s)
    bl = blocks_layout(s, 3, [3, 2, 3], hj=.2)
    u = U + .012 * fbm(4, 3, s + 1) + .0035 * fbm(26, 2, s + 2); v = V + .012 * fbm(4, 3, s + 3) + .0035 * fbm(26, 2, s + 4)
    idm, du, dv, W, H = raster_blocks(bl, u, v)
    qx = np.abs(du - W / 2) - W / 2; qy = np.abs(dv - H / 2) - H / 2; rad = .022
    dist = -(np.hypot(np.maximum(qx + rad, 0), np.maximum(qy + rad, 0)) + np.minimum(np.maximum(qx, qy) + rad, 0) - rad)
    # flags broken into shards: voronoi cracks that only exist inside some flags
    uc, vc = U + .02 * fbm(6, 3, s + 5), V + .02 * fbm(6, 3, s + 6)
    ce, ci, _ = cell_edges(jitter_pts(4, 4, s + 7, 1), uc, vc)
    broken = (np.random.default_rng(s + 8).uniform(0, 1, 64)[idm] < .30)
    cdist = np.where(broken, ce + .0022, 9); gr, pores = grain(s + 40)
    pid = idm * 40 + np.where(broken, ci, 0)
    ch, _ = facets(16, 16, s + 9, .9, .5, .9, u=u, v=v)
    chip = np.clip((norm01(-ch) - .52) * .05, 0, .014) * (.3 + .7 * sstep(-.1, .3, fbm(4, 2, s + 30)))
    d1 = dist - .0032 - chip; d2 = cdist - .0022 - chip * .2
    d = np.minimum(d1, d2)
    rr = np.random.default_rng(s + 10); M = 4096
    tz, tx, ty, tl = (rr.uniform(-1, 1, M) for _ in range(4))
    F, fi = facets(7, 7, s + 11, .36, .5, .5, u=u, v=v); F2, fi2 = facets(24, 24, s + 12, .4, .9, .5, u=u, v=v)
    fine = fbm(14, 5, s + 13, .66); pits = np.maximum(0, perlin(52, 52, s + 14) - .3) * sstep(0, .3, fbm(5, 2, s + 15))
    face = .0042 * tz[pid % M] + .016 * tx[pid % M] * (du - W / 2) + .016 * ty[pid % M] * (dv - H / 2) + F * .13 + F2 * .10 * sstep(-.1, .35, fbm(5, 2, s + 16))
    h = np.where(d > 0, .015 * np.sqrt(sstep(0, .014, d)) + face, -.004 + .003 * fbm(30, 4, s + 43, .65)) + fine * .0036 + gr * .00045 - pores * .0009 - pits * .003
    h = np.maximum(h, -.004 + .004 * fbm(22, 4, s + 17, .6)); h = blur(h, .5) * tile
    ao = horizon_ao(h, tile); cur = curvature(h, tile, 1.5, 10)
    st = gr
    fa = np.random.default_rng(s + 21).uniform(-1, 1, M)
    wornc = np.clip(1.2 - np.hypot(du / W - .5, dv / H - .5) * 2, 0, 1)
    val = .48 + .13 * tl[pid % M] + .04 * fa[fi] + .025 * fa[fi2 + 99] + .19 * cur + .07 * gr - .11 * pores + .10 * wornc + .14 * fbm(3, 4, s + 22) + .20 * fine
    A = ramp(np.clip(val, 0, 1), [(0, '#33383a'), (.3, '#525a5b'), (.55, '#747d7b'), (.8, '#9ba098'), (1, '#c0c1b4')])
    B = ramp(np.clip(val, 0, 1), [(0, '#38322c'), (.3, '#5b5246'), (.55, '#807462'), (.8, '#a5977f'), (1, '#c9bb9f')])
    alb = mix(A, B, np.clip(.4 + .4 * fa[(pid * 7 + 5) % M] + .6 * fbm(3, 3, s + 23), 0, 1) * .75)
    alb = mul(alb, .5 + .5 * np.clip(ao * 1.1, 0, 1))
    joint = 1 - sstep(-.002, .005, d)
    dirt = ramp(np.clip(.5 + .7 * fbm(18, 3, s + 24), 0, 1), [(0, '#40382d'), (.5, '#62584a'), (1, '#837763')])
    alb = mix(alb, dirt, joint * .85)
    mossy = joint * sstep(-.05, .3, fbm(4, 3, s + 25))
    alb = mix(alb, ramp(np.clip(.5 + .8 * fbm(30, 2, s + 26), 0, 1), [(0, '#2b341d'), (1, '#66763f')]), mossy * .8)
    rough = .82 - .16 * wornc * sstep(-.2, .3, fbm(4, 3, s + 27)) + .05 * st + .1 * joint
    save_set('paving', tile, h, alb, rough, 0, ao, qa=90)


@tex
def stone_carved():
    s = 311; tile = TILE['stone_carved']
    u, v = warped(4, .02, s)
    F, fi = facets(6, 6, s + 1, .22, .35, .4, u=u, v=v); F2, fi2 = facets(22, 22, s + 2, .35, .8, .5, u=u, v=v)
    chis = np.sin(2 * np.pi * (U * 9 + V * 46 + .35 * fbm(4, 3, s + 3))) * sstep(-.05, .4, fbm(4, 2, s + 4)) * (.5 + .5 * fbm(14, 2, s + 5))
    pits = np.maximum(0, perlin(44, 44, s + 6) - .32) * sstep(-.1, .35, fbm(5, 2, s + 7)) + .6 * np.maximum(0, perlin(90, 90, s + 8) - .35)
    cr, soft = hairlines(3, 4, s + 9, .06, .0007); fine = fbm(18, 5, s + 10, .66); gr, pores = grain(s + 40, 70)
    erode = np.maximum(0, fbm(7, 4, s + 11) - .12)
    h = F * .10 + F2 * .05 + chis * .00055 - pits * .0013 - cr * .005 - soft * .0012 + fine * .0022 + gr * .0005 - pores * .0010 - erode * .010
    h = blur(h, .5) * tile
    ao = horizon_ao(h, tile); cur = curvature(h, tile, 1.4, 9)
    st = gr
    fa = np.random.default_rng(s + 15).uniform(-1, 1, 4096)
    val = .54 + .04 * fa[fi] + .02 * fa[fi2 + 50] + .16 * cur + .07 * gr - .11 * pores + .11 * fbm(3, 3, s + 16) + .045 * fine + .03 * fbm(13, 3, s + 30) - .25 * erode
    A = ramp(np.clip(val, 0, 1), [(0, '#454a47'), (.3, '#6b726c'), (.55, '#8f958b'), (.8, '#b2b5a7'), (1, '#d2d2c1')])
    B = ramp(np.clip(val, 0, 1), [(0, '#4a4238'), (.3, '#74695a'), (.55, '#9a8d78'), (.8, '#bdaf96'), (1, '#dacdb1')])
    alb = mix(A, B, np.clip(.45 + 1.0 * fbm(4, 3, s + 17), 0, 1) * .7)
    streak = .6 * sstep(.15, .75, .7 * fbm(17, 3, s + 18, fy=3, u=u + .02 * fbm(6, 3, s + 31), v=v) + .7 * fbm(4, 3, s + 19))
    alb = mix(alb, alb * hexc('#8f9a92'), streak * .8)
    lich = sstep(.30, .42, fbm(9, 4, s + 20)) * sstep(0, .3, fbm(3, 2, s + 21))
    alb = mix(alb, ramp(np.clip(.5 + st * .5, 0, 1), [(0, '#7e8a6c'), (1, '#b4bb98')]), lich * .45)
    alb = mul(alb, .55 + .45 * np.clip(ao * 1.05, 0, 1)); alb = mix(alb, alb * hexc('#60584c'), cr * .9 + soft * .3)
    save_set('stone_carved', tile, h, alb, .80 + .06 * st - .06 * cur - .10 * streak + .06 * lich, 0, ao, qa=90)


@tex
def moss():
    s = 401; tile = TILE['moss']; u, v = warped(6, .025, s)
    h = np.zeros((N, N), np.float32); tint = h.copy()
    for k, (n, a, lo, hi) in enumerate([(6, .040, .6, 1.25), (13, .020, .5, 1.2), (30, .009, .5, 1.1)]):
        pts = jitter_pts(n, n, s + k + 1, 1.2); r = np.random.default_rng(s + 20 + k); rad = r.uniform(lo, hi, len(pts)) / n; ti = r.uniform(-1, 1, len(pts)); zo = r.uniform(-.35, .1, len(pts))
        i, dx, dy = knn_images(pts, 8, u, v); d = np.sqrt(np.clip(1 - (dx * dx + dy * dy) / rad[i] ** 2, 0, 1)) + zo[i]
        b = d.argmax(-1); h += a * np.maximum(0, d.max(-1)); tint += [.3, .6, .3][k] * np.take_along_axis(ti[i], b[..., None], -1)[..., 0]
    gx, gy = grad(blur(h, 3)); fib = strokes((gx + .001, gy + .001), s + 9, 7, 230)
    fib2 = fbm(90, 2, s + 10)
    h = blur(h, 1) + .0022 * fib + .0014 * fib2; h = h * tile
    ao = horizon_ao(h, tile, steps=(2, 5, 10, 18, 34)); cur = curvature(h, tile, 2, 14)
    val = .10 + .62 * norm01(h) + .12 * fib + .08 * tint + .10 * fbm(4, 3, s + 12) + .1 * cur
    alb = ramp(np.clip(val, 0, 1), [(0, '#141f14'), (.3, '#2b4426'), (.55, '#4a6b34'), (.8, '#7b9447'), (1, '#b3bd6c')])
    alb = mix(alb, alb * hexc('#8fc4b0') * 1.15, sstep(-.1, .4, fbm(3, 3, s + 13)) * .7)
    dead = sstep(.25, .5, fbm(6, 4, s + 14)); alb = mix(alb, ramp(np.clip(val, 0, 1), [(0, '#2a2114'), (.6, '#6f5a30'), (1, '#a5905a')]), dead * .4)
    alb = mul(alb, .55 + .45 * ao)
    save_set('moss', tile, h, alb, .95 - .06 * fib, 0, ao, nstrength=.7, qa=80, qn=80)


@tex
def bronze():
    s = 501; tile = TILE['bronze']; u, v = warped(4, .02, s)
    e, i, d = cell_edges(jitter_pts(13, 13, s + 1, 1), u, v)
    dim = blur(np.clip(d * 13, 0, 1.2) ** 2 * .0022, 5)                                  # hammered dimples
    uu, vv = U + .02 * fbm(9, 3, s + 20), V + .02 * fbm(9, 3, s + 21)
    corr = sstep(.02, .40, fbm(5, 5, s + 2, .58, u=uu, v=vv) + .16 * fbm(19, 3, s + 3, u=uu, v=vv)); fine = fbm(31, 4, s + 4, .6, u=uu, v=vv)
    crust = corr * (.0016 + .0022 * np.maximum(0, fbm(34, 3, s + 5)))
    dents = np.maximum(0, fbm(6, 3, s + 6) - .2) * .012
    r = np.random.default_rng(s + 7); scr = np.zeros((N, N), np.float32)
    for k in range(60):
        a, x0, y0, L = r.normal(0, .5) + (k % 3 == 0) * 1.4, r.uniform(), r.uniform(), r.uniform(.04, .22)
        t = wrapd(U - x0) * np.cos(a) + wrapd(V - y0) * np.sin(a); p = -wrapd(U - x0) * np.sin(a) + wrapd(V - y0) * np.cos(a) + .01 * np.sin(t * 9 + k)
        scr = np.maximum(scr, (1 - sstep(.0003, .0013, np.abs(p))) * (1 - sstep(L * .5, L, np.abs(t))) * r.uniform(.3, 1))
    h = blur(dim + crust - dents + fine * .00035 - scr * .0008, .8) * tile
    ao = horizon_ao(h, tile); cur = curvature(h, tile, 1.5, 12)
    st = strokes((np.ones((N, N), np.float32), .7 * fbm(3, 2, s + 8)), s + 9, 22, 170)
    fa = np.random.default_rng(s + 10).uniform(-1, 1, 4096)
    val = .5 + .05 * fa[i] + .16 * cur + .13 * st + .16 * fbm(4, 3, s + 11) + .25 * scr
    met = ramp(np.clip(val, 0, 1), [(0, '#3f2d1b'), (.3, '#70502c'), (.55, '#9b7643'), (.8, '#c4a062'), (1, '#e8cf97')])
    met = mix(met, met * hexc('#c09a80') * 1.05, sstep(0, .5, fbm(3, 3, s + 12)) * .7)
    ver = ramp(np.clip(.45 + .30 * cur + .12 * st + .35 * fine + .4 * fbm(8, 3, s + 22, u=uu, v=vv), 0, 1), [(0, '#2d4a43'), (.4, '#4c7166'), (.75, '#7b9b89'), (1, '#b2c6ae')])
    tarn = sstep(-.25, .3, fbm(5, 4, s + 13)) * .5
    met = mix(met, met * hexc('#6d5a4a'), tarn)
    m = np.clip(corr * (.55 + .45 * sstep(-.5, .4, -cur)) , 0, 1) * .92
    alb = mul(mix(met, ver, m), .6 + .4 * ao)
    rough = lerp(.36 + .10 * tarn * 2 - .06 * cur - .06 * scr + .05 * st, .82, m)
    save_set('bronze', tile, h, alb, rough, 1 - .92 * m, ao)


@tex
def crystal():
    s = 601; tile = TILE['crystal']; r = np.random.default_rng(s)
    # inner fracture planes: sawtooth folds along integer lattice directions (seamless), each clipped by two others,
    # which leaves straight-edged shards that brighten toward one broken edge, stacked along the crystal axis (+V)
    def saw(a, b, ph, j=.0): return (a * U + b * V + ph + j) % 1
    val = np.zeros((N, N), np.float32); h = val.copy(); edge = val.copy()
    wob = .012 * fbm(3, 2, s)
    for (a, b, w) in [(1, 2, .8), (-2, 1, .7), (2, 3, .65), (-3, 2, .6), (3, 5, .45), (-4, 3, .45), (5, 2, .4), (-3, 7, .35), (7, 4, .3), (-6, 5, .3)]:
        t = saw(a, b, r.uniform(), wob * (abs(a) + abs(b))); L = np.hypot(a, b)
        c1 = saw(b, -a, r.uniform()) if (a * b) % 2 else saw(-b + 1, a, r.uniform()); c2 = saw(int(a > 0) + 1, -b, r.uniform())
        m = sstep(.38, .40, c1) * sstep(.30, .32, c2) * sstep(-.35, .15, fbm(3, 2, s + 7 * abs(a) + b))
        val += w * m * (t ** 2.2 - .30); h += w * m * t * .010
        edge = np.maximum(edge, m * w * 1.2 * np.exp(-(1 - t) / (.012 * L)))
    streak = fbm(26, 3, s + 50, fy=2); cloud = fbm(3, 4, s + 53, fy=2)
    bub = np.maximum(0, perlin(80, 80, s + 51) - .5) * sstep(.1, .4, fbm(5, 2, s + 52))
    v2 = np.clip(.44 + .42 * val + .07 * streak + .30 * cloud + .42 * edge + .5 * bub, 0, 1)
    alb = ramp(v2, [(0, '#3f6e74'), (.35, '#79abab'), (.6, '#b0d6d0'), (.85, '#e0f4ed'), (1, '#ffffff')])
    alb = mix(alb, alb * hexc('#c9d8ff'), sstep(-.1, .5, fbm(3, 2, s + 54)) * .6)
    h = blur(h + streak * .0008, 1.0) * tile
    save_set('crystal', tile, h, alb, np.clip(.15 + .14 * edge + .10 * np.abs(streak) + .1 * bub, 0, 1), 0, 1 - .1 * edge, qa=86, nstrength=.8)


def spots(nx, ny, seed, lo, hi, keep, u, v):
    """Scattered soft discs of varied size, 0..1 profile."""
    pts = jitter_pts(nx, ny, seed, 1.2); r = np.random.default_rng(seed + 5); n = len(pts)
    rad = (lo + (hi - lo) * r.uniform(0, 1, n) ** 2) / np.sqrt(nx * ny) * (r.uniform(0, 1, n) < keep)
    i, dx, dy = knn_images(pts, 5, u, v); q = np.hypot(dx, dy) / (rad[i] + 1e-6)
    return np.sqrt(np.clip(1 - q ** 2, 0, 1)).max(-1).astype(np.float32)


@tex
def shroom_cap():
    s = 701; tile = TILE['shroom_cap']; u = U + .03 * fbm(4, 3, s) + .006 * fbm(18, 2, s + 1); v = V + .03 * fbm(4, 3, s + 2)
    w1 = spots(6, 5, s + 3, .10, .42, .75, u, v); w2 = spots(15, 13, s + 4, .10, .34, .55, u, v); w3 = spots(34, 30, s + 5, .1, .3, .5, u, v)
    br = u + .035 * fbm(5, 3, s + 6)                                       # membrane veins fan along V
    rib = ridged(9, 2, s + 7, .5, fy=2, u=br, v=v) ** 7; rib2 = ridged(22, 2, s + 8, .5, fy=4, u=br, v=v) ** 6
    fib = strokes((.35 * fbm(4, 2, s + 9), np.ones((N, N), np.float32)), s + 10, 26, 150); cloud = fbm(3, 4, s + 11)
    wart = np.maximum(w1, np.maximum(.8 * w2, .6 * w3))
    h = blur(.011 * w1 + .0055 * w2 + .0025 * w3 + .0035 * rib + .0012 * rib2 + .0010 * fib, 1.2) * tile
    ao = horizon_ao(h, tile, steps=(2, 5, 10, 20)); cur = curvature(h, tile, 2, 14)
    val = np.clip(.44 + .26 * cloud + .07 * fib + .10 * cur + .16 * rib + .07 * rib2 + .30 * wart, 0, 1)
    alb = ramp(val, [(0, '#4d6a6c'), (.35, '#83a19d'), (.6, '#b4c9bf'), (.85, '#e2ebdf'), (1, '#fbfdf4')])
    alb = mix(alb, alb * hexc('#ecc7b4'), sstep(-.05, .5, fbm(3, 3, s + 12)) * .55 * (1 - wart))
    alb = mul(alb, .65 + .35 * ao)
    save_set('shroom_cap', tile, h, alb, .48 + .08 * fib - .14 * wart + .1 * (1 - ao), 0, ao)


@tex
def shroom_stem():
    s = 801; tile = TILE['shroom_stem']
    fl = np.stack([.12 * fbm(3, 3, s), np.ones((N, N), np.float32)])
    fib = strokes(fl, s + 1, 60, 62); fib2 = strokes(fl, s + 2, 34, 150)
    ang = U + .025 * fbm(3, 3, s + 3, fy=1)
    groove = ridged(7, 2, s + 4, fy=1, u=ang) ** 4; cloud = fbm(3, 4, s + 7)
    scale = np.maximum(0, fbm(9, 3, s + 5, fy=14) - .18)
    h = blur(.0036 * fib + .0010 * fib2 - .007 * groove + .012 * scale, 1.1) * tile
    ao = horizon_ao(h, tile, steps=(1, 3, 6, 12, 22)); cur = curvature(h, tile, 2, 14)
    val = np.clip(.56 + .10 * fib + .05 * fib2 + .10 * cur - .16 * groove + .24 * cloud + .25 * scale, 0, 1)
    alb = ramp(val, [(0, '#665c4c'), (.3, '#988c74'), (.6, '#c4b99d'), (.85, '#e2dac1'), (1, '#f5f0dd')])
    alb = mix(alb, alb * hexc('#9cc4bb'), sstep(-.1, .45, fbm(3, 3, s + 8)) * .6)
    alb = mul(alb, .6 + .4 * ao)
    save_set('shroom_stem', tile, h, alb, .72 + .07 * fib, 0, ao)


@tex
def detail():
    """Half a metre of worn surface at one millimetre a pixel, laid over the big sets up close: normal in rg, light and dark in b."""
    s = 941; gr, pores = grain(s, 40); f = fbm(6, 6, s + 1, .72); scr = 0
    for k, a in enumerate((.3, 1.9, 2.7)): scr = scr + sstep(.55, .95, fbm(6, 3, s + 5 + k, fy=70, u=U, v=V + a * .2 * U.round() + .05 * fbm(2, 2, s + 9 + k))) * sstep(.1, .4, fbm(5, 2, s + 12 + k))
    h = blur(f * .010 + gr * .0011 - pores * .0035 - scr * .002, .6); n = normal_img(h, 1, 1.0); v = np.clip(.5 + .42 * f * 1.6 + .13 * gr - .28 * pores - .12 * scr, 0, 1); v += .5 - v.mean()
    im = Image.fromarray((np.clip(np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, v], -1), 0, 1) * 255 + .5).astype(np.uint8)).resize((512, 512), Image.BOX); im.save(f'{OUT}/detail_nrm.webp', quality=90, method=6); print('detail', os.path.getsize(f'{OUT}/detail_nrm.webp') // 1024, 'KB', np.asarray(im).std((0, 1)).round(1))


if __name__ == '__main__':
    for n in (sys.argv[1:] or list(SETS)): SETS[n]()
