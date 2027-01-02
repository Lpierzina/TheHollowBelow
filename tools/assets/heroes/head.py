"""Heads, eyes, brows, lashes and skin: high-res subdivided head with painted region masks taken from the CC0 morph targets."""
import numpy as np
import mh, rig as R, geo, mats
from geo import M, nrm, sstep

N0 = 19158


def mask(*names, p=1.0, thr=0.0):
    """Region mask on base-mesh vertices from the offset magnitude of morph targets."""
    m = np.zeros(N0)
    for n in names:
        for q in ([n.replace('*', 'l'), n.replace('*', 'r')] if '*' in n else [n]):
            i, o = mh.target(q); d = np.linalg.norm(o, axis=1); m[i] = np.maximum(m[i], d / d.max())
    return np.clip((m - thr) / (1 - thr), 0, 1) ** p


def body_sub(h, face_mask_fn=None, groups=('body',)):
    """Body sub-mesh as M with split UVs; 'src' attr keeps base vertex index."""
    f, ft = mh.faces(*groups); 
    if face_mask_fn is not None: k = face_mask_fn(f); f, ft = f[k], ft[k]
    key = f.ravel() * 100000 + ft.ravel(); u, first, inv = np.unique(key, return_index=True, return_inverse=True); src = f.ravel()[first]
    return M(h['v'][src], inv.reshape(f.shape), mh.base()['vt'][ft.ravel()[first]], src=src.astype(float))


def eye_fit(h, s):
    v = h['v'][np.unique(mh.faces(f'helper-{s}-eye')[0])]; A = np.c_[2 * v, np.ones(len(v))]; x = np.linalg.lstsq(A, (v ** 2).sum(1), rcond=None)[0]; return x[:3], np.sqrt(x[3] + x[:3] @ x[:3])


def eyeball(c, r, n=28, rings=15, side=1):
    """Front of the eyeball with a corneal bulge; uv = position on the unrolled disc in metres, scaled so iris radius is known."""
    a = np.r_[0, np.linspace(.10, 1.75, rings)]; t = np.linspace(0, 2 * np.pi, n + 1); A, T = np.meshgrid(a, t, indexing='ij')
    bulge = 1 + .055 * np.clip(1 - (A / .50) ** 2, 0, 1) ** 1.0; rr = r * bulge
    p = np.stack([np.sin(A) * np.cos(T) * rr, np.sin(A) * np.sin(T) * rr, np.cos(A) * rr], -1).reshape(-1, 3) + c; k = n + 1
    f = np.array([[i * k + j, (i + 1) * k + j, (i + 1) * k + j + 1, i * k + j + 1] for i in range(len(a) - 1) for j in range(n)])
    uv = np.stack([A * np.cos(T), A * np.sin(T)], -1).reshape(-1, 2) * .012; m = M(p, f, uv).tri(); q = m.v[m.f]; ok = np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1) > 1e-12; return M(m.v, m.f[ok], m.uv)


def eye_material(name, iris, inner, limbal='#0c0f12', sclera='#cfc4b6', r_iris=.0066):
    """Iris with radial fibres, collarette, limbal ring, pupil, veined sclera and a painted soft catchlight."""
    g = mats.G(name); u, v, _ = g.sep(g.uv()); rr = (u * u + v * v) ** .5; ang = g.n('ShaderNodeMath', operation='ARCTAN2'); g.put(ang.inputs[0], v); g.put(ang.inputs[1], u); a = mats.S(g, ang.outputs[0]); x = rr / r_iris
    fib = g.noise(1., 5, .7, .3, v=g.vec(a.sin() * 9., (a + 1.57).sin() * 9., x * 1.2)); fib2 = g.noise(1., 3, .6, v=g.vec(a.sin() * 30., (a + 1.57).sin() * 30., x * .8))
    c = g.mix(mats.srgb(iris), tuple(min(1, q * 2.4 + .02) for q in mats.srgb(iris)), (fib * .7 + fib2 * .5).step(.42, .78)); c = g.mix(c, mats.srgb(inner), x.step(.62, .34) * (fib2 * 1.4).clamp() * .85)
    c = g.mix(c, tuple(q * 2.2 + .015 for q in mats.srgb(iris)), v.step(.0005, -.0055) * x.step(.96, .7) * .55)  # light pooling opposite the key light
    c = g.mix(c, (.002, .002, .003), x.step(.40, .36)); c = g.mix(c, mats.srgb(limbal), x.step(.80, .97))
    sc = g.mix(mats.srgb(sclera), (.42, .16, .12), (rr / .013).step(.62, 1.) * .55); vein = g.noise(260, 4, .7, 1.2); sc = g.mix(sc, (.40, .10, .08), (vein - .5).abs().step(.02, .0) * (rr / .013).step(.5, .9) * .35)
    col = g.mix(c, sc, x.step(.96, 1.06)); col = g.mix(col, (.03, .018, .015), v.step(.0035, .0090) * .72); col = g.mix(col, (.05, .03, .025), v.step(-.0060, -.0110) * .5)  # lid shadow
    hx, hy = u + .0019, v - .0024; hl = ((hx * hx + hy * hy) ** .5).step(.00125, .0007); h2x, h2y = u - .0022, v + .0024; hl2 = ((h2x * h2x + h2y * h2y) ** .5).step(.0009, .0002) * .35
    k = (hl + hl2).clamp(); col = g.mix(col, (.95, .93, .88), k); return g.out(col, .07 + x.step(.98, 1.1) * .16, 0., None, g.mix((0., 0., 0.), (.30, .29, .27), hl))


def head_mesh(h, sculpt=None, ycut=None):
    """(hi, lo, lo weights): head, face and neck. The mouth cavity stays so that the jaw can open."""
    W = h['W']; nm = R.DEFORM; hw = W[:, [nm.index(b) for b in ('head', 'jaw', 'neck', 'eye_l', 'eye_r')]].sum(1); y0 = ycut if ycut is not None else h['J']['neck'][1] - .06; v = h.get('v0', h['v'])
    def keep(f): c = v[f].mean(1); return (hw[f].min(1) > .02) & (c[:, 1] > y0) & (np.abs(c[:, 0]) < .115)
    lo = body_sub(h, keep); src = lo.a['src'].astype(int)
    if sculpt is not None: lo.v = lo.v + sculpt(h, lo.v, src)
    lo.a = {'src': lo.a['src']}
    for k, x in region_masks(h).items(): lo.a[k] = x[src]
    base = lo.copy(); hi = geo.subsurf(lo, 2); lo1 = geo.subsurf(lo, 1)
    # snap lows to the limit surface: nearest subdivided vertex of each base vertex
    from scipy.spatial import cKDTree
    d, i = cKDTree(hi.v).query(lo.v); A, w, first, bd = geo.adjacency(lo); x = lo.v[first]; lim = (x + A @ x) / 2; lim[bd] = x[bd]; j = cKDTree(hi.v).query(lim)[1]; lo.v = np.where(bd[:, None], x, hi.v[j])[w]
    close = mouth_close(h, hi)
    if close: hi.v, lo.v = close(hi.v), close(lo.v)
    return hi, lo, W[src]


def mouth_close(h, hi):
    """Measure the open slit between the lips by casting rays from the front; returns a function that presses the lips together there."""
    v = h['v']; lp = np.concatenate([v[np.nonzero(mask(f'mouth/mouth-{k}lip-volume-incr') > .3)[0]] for k in ('lower', 'upper')]); front = lp[:, 2].max(); lp = lp[lp[:, 2] > front - .022]; y0, y1 = lp[:, 1].min(), lp[:, 1].max(); xs = np.arange(0, .040, .0010); ys = np.arange(y0 + .001, y1 - .001, .0004)
    from scipy import ndimage as ndi
    P = np.stack([np.repeat(xs, len(ys)), np.tile(ys, len(xs)), np.full(len(xs) * len(ys), front + .04)], 1); q, _, ok = geo.project(P, geo.bvh(hi), np.array([0, 0, -1.]), .4, 0.); Z = np.where(ok, q[:, 2], front - .2).reshape(len(xs), -1); E = ndi.maximum_filter1d(Z, 25, axis=1); D = E - Z > .0030; mid, half = np.full(len(xs), np.nan), np.zeros(len(xs)); ym = None
    for i in range(len(xs)):
        lab, n = ndi.label(D[i])
        if not n: continue
        c = [ys[lab == k + 1].mean() for k in range(n)]; w = [(lab == k + 1).sum() for k in range(n)]; k = int(np.argmax(w)) if ym is None else int(np.argmin(np.abs(np.array(c) - ym)))
        if ym is not None and abs(c[k] - ym) > .0025: continue
        ym = mid[i] = c[k]; half[i] = w[k] * .0002
    good = ~np.isnan(mid)
    if good.sum() < 5:  # already closed: the crease is the deepest point between the lips
        mid = np.array([ys[np.argmax(E[i] - Z[i])] for i in range(len(xs))]); good = (E - Z).max(1) > .0008; half[:] = 0
        if good.sum() < 5: return None
    last = np.nonzero(good)[0].max(); m_ = ndi.gaussian_filter1d(np.interp(xs, xs[good], mid[good]), 1.2); hf = ndi.gaussian_filter1d(ndi.maximum_filter1d(half, 3), 1.0) + .0003; h['mouth'] = (xs[:last + 1], m_[:last + 1]); fr = front
    def fn(p):
        x = np.abs(p[:, 0]); m = np.interp(x, xs, m_); k = np.interp(x, xs, hf) * (x < xs[last] + .002); t = p[:, 1] - m; a = np.abs(t); on = p[:, 2] > fr - .030; o = p.copy(); o[:, 1] -= np.where(on, np.sign(t) * np.minimum(a, k) * np.exp(-(np.maximum(a - k, 0) / .0050) ** 2), 0); return o
    return fn


def region_masks(h):
    """Painted regions on the base mesh (0..1)."""
    v = h['v']; J = h['J']; m = {}
    m['lip'] = np.maximum(mask('mouth/mouth-lowerlip-volume-incr', p=.8, thr=.10), mask('mouth/mouth-upperlip-volume-incr', p=.8, thr=.10))
    m['nose'] = mask('nose/nose-point-width-incr', 'nose/nose-flaring-incr', p=.7); m['cheek'] = mask('cheek/*-cheek-bones-incr', p=1.); m['chek2'] = mask('cheek/*-cheek-volume-incr', p=1.)
    m['ear'] = mask('ears/*-ear-scale-incr', p=.5); m['bag'] = mask('eyes/*-eye-bag-incr', p=.8); m['fold'] = mask('eyes/*-eye-eyefold-up', 'eyes/*-eye-eyefold-down', p=.8); m['chin'] = mask('chin/chin-prominent-incr', p=1.)
    m['fore'] = mask('forehead/forehead-trans-forward', p=1.)
    return m


def skin_material(name, base, blood, shadow, stubble=0., stub_col='#2a211b', age=.2, lips='#9a5a4c', freckles=0., grime=.25, lip_amt=.6, makeup=0., paint=None):
    """Layered stylised skin: broad temperature zones, blotches, pores, wrinkles, stubble (attr stub), lips, painted eye sockets. paint: colour of war paint (attr paint)."""
    g = mats.G(name); b, bl, sh = mats.srgb(base), mats.srgb(blood), mats.srgb(shadow); a = g.attr; big, mid, fine = g.noise(16, 4, .6), g.noise(60, 4, .6), g.noise(420, 3, .6)
    col = g.mix(b, tuple(min(1, x * 1.22) for x in b), big.step(.35, .70) * .6); col = g.mix(col, bl, (a('nose') * .55 + a('chek2') * .45 + a('cheek') * .30 + a('ear') * .60 + a('chin') * .15 + a('flush') * .5).clamp() * (.45 + mid * .5))
    col = g.mix(col, tuple(x * .82 for x in b), mid.step(.55, .75) * .25); col = g.mix(col, sh, (a('bag') * .42 + a('fold') * .45 + a('sock') * .5).clamp())
    if makeup: col = g.mix(col, (.012, .010, .012), a('liner') * makeup)
    col = g.mix(col, tuple(min(1, x * 1.35 + .02) for x in b), (a('fore') * .25 + a('hilite') * .5).clamp())
    lp = a('lip').step(.12, .42); lc = g.mix(mats.srgb(lips), tuple(min(1, x * 1.35) for x in mats.srgb(lips)), mid.step(.3, .7)); col = g.mix(col, lc, lp * lip_amt); col = g.mix(col, tuple(x * .22 for x in mats.srgb(lips)), a('mline') * .85)
    if freckles: fr = g.voronoi(330).step(.33, .12) * g.noise(90, 3).step(.45, .6); col = g.mix(col, tuple(x * .55 for x in b), fr * freckles * (a('chek2') + a('nose') + a('cheek')).clamp())
    h = fine * .00016 + g.voronoi(900).step(0., .6) * .00016 + mid * .00035 * (1 + age * 1.5); pr = g.noise(1., 4, .65, .5, v=g.scale(g.pos(), (28., 28., 210.)))
    wr = a('wrk') * (.25 + age); h = h + (pr.step(.44, .52) * wr * .0006); col = g.mix(col, tuple(x * .72 for x in b), pr.step(.50, .42) * wr * .32)
    lipl = g.noise(1., 2, .5, v=g.scale(g.pos(), (900., 200., 60.))); h = h + lipl * lp * .0004
    r = .50 + fine * .10 + mid * .08 - a('nose') * .10 - a('fore') * .06 - lp * .14
    if stubble:
        s = a('stub'); hv = g.voronoi(1150); hair = hv.step(.42, .18) * g.noise(140, 3).step(.32, .55); sc = mats.srgb(stub_col); col = g.mix(col, tuple(x * .55 + y * .45 for x, y in zip(sc, b)), s * stubble * .55); col = g.mix(col, sc, s * hair * stubble * .85); h = h + hair * s * .00045; r = r + s * .10
    bw = a('browp'); col = g.mix(col, mats.srgb(stub_col), bw * (.55 + g.noise(1., 3, .6, v=g.scale(g.pos(), (700., 300., 300.))) * .5)); cap = a('scalp'); cap = (cap * 2.2 - g.noise(1., 3, .7, v=g.scale(g.pos(), (520., 520., 130.))) * 1.1 * (1. - cap)).clamp(); col = g.mix(col, tuple(x * .8 for x in mats.srgb(stub_col)), cap * .97); r = r + cap * .1
    sc = a('scar'); col = g.mix(col, tuple(min(1, x * 1.5 + .04) for x in b), sc * .38); h = h - sc * .0009
    cav = a('cav'); col = g.mix(col, tuple(x * .30 for x in sh), (cav * .85).clamp()); dn = g.noise(26, 4, .65).step(.52, .72); col = g.mix(col, (.060, .042, .030), dn * grime * .55); r = r + dn * grime * .15
    if paint: pt = (a('paint') * 1.5 - g.noise(150, 4, .7).step(.30, .75) * .62).clamp(); col = g.mix(col, mats.srgb(paint), pt * .92); r = r + pt * .12; h = h + pt * .00018
    return g.out(col, r.clamp(), 0., h)


def face_warp(uv, c, k=.62, r0=.16):
    """Fisheye the head UV island around the face so skin gets most of the texels."""
    d = uv - c; r = np.linalg.norm(d, axis=1, keepdims=True); return c + d / np.maximum(r, 1e-9) * (r0 * (r / r0) ** k)


def pad(B, w):
    """Weights over the deform bones -> full bone list."""
    o = np.zeros((len(w), len(B.names))); o[:, :w.shape[1]] = w; return o


def paint_masks(B, hi, stubble=False, scar=None, scalp=None, brow=None, liner=0.):
    """Feature attributes on the high-res head measured from the actual eye, lip and jaw positions."""
    v = hi.v; a = hi.a; z = lambda: np.zeros(len(v)); L = nrm; ey = B.eyes; lip = v[a['lip'] > .5]; mc = lip.mean(0); mw = np.abs(lip[:, 0]).max(); yl = np.sort(lip[:, 1]); front = v[:, 2] > B.J['head'][2] + .02; a['sock'] = z(); a['liner'] = z(); a['wrk'] = z(); a['hilite'] = z(); a['stub'] = z(); a['mline'] = z(); a['scar'] = z(); a['scalp'] = z(); a['browp'] = z(); a['flush'] = z(); x = np.abs(v[:, 0])
    c, r = ey['l']; k = r / .0125; d = np.stack([x - c[0], v[:, 1] - c[1]], 1); e = np.sqrt((d[:, 0] / (.026 * k)) ** 2 + ((d[:, 1] - .002) / (.019 * k)) ** 2); a['sock'] = sstep(1.25, .55, e) * front; inner = sstep(-.004, -.020 * k, d[:, 0]) * sstep(1.7, .9, e) * front; a['sock'] = np.maximum(a['sock'] * .7, inner * .8)
    lid = np.linalg.norm(v * [0, 1, 1] + np.c_[x, 0 * x, 0 * x] - c, axis=1) / r; a['liner'] = sstep(1.16, 1.06, lid) * front  # close to the eyeball: lid margins
    a['mline'] = (np.exp(-((v[:, 1] - np.interp(x, *B.h['mouth'])) / .0010) ** 2) if 'mouth' in B.h else 0 * x) * (x < B.h['mouth'][0][-1] if 'mouth' in B.h else 1.) * (v[:, 2] > mc[2] - .02) * front
    crow = np.exp(-(((d[:, 0] - .034 * k) / .012) ** 2 + ((d[:, 1] - .001) / .013) ** 2)); a['wrk'] = np.clip(crow + a.get('fore', 0) * .5 * sstep(.055, .035, x) + a.get('bag', 0) * .4, 0, 1); a['hilite'] = np.exp(-(x / .0045) ** 2) * sstep(mc[1] + .015, mc[1] + .035, v[:, 1]) * sstep(c[1] + .012, c[1] - .005, v[:, 1]) * front
    if stubble:
        jaw = B.J['jaw']; lip_d = np.abs(v[:, 1] - mc[1]); top = np.interp(v[:, 2], [jaw[2] - .02, jaw[2] + .02, mc[2] - .03, mc[2]], [c[1] - .012, mc[1] + .035, mc[1] + .016, mc[1] + .026]); s = sstep(top + .006, top - .014, v[:, 1]) * sstep(B.J['neck'][1] + .015, B.J['neck'][1] + .055, v[:, 1]) * (v[:, 2] > jaw[2] - .022); s *= 1 - sstep(.25, .6, a['lip']); a['stub'] = s
    if brow is not None:  # painted under the brow cards
        for q in brow: from scipy.spatial import cKDTree; dd, i = cKDTree(geo.resample(q, 40)).query(v); a['browp'] = np.maximum(a['browp'], sstep(.0058 * k, .0015, dd) * .55)
    if scar is not None: from scipy.spatial import cKDTree; dd, _ = cKDTree(geo.resample(np.array(scar), 40)).query(v); a['scar'] = sstep(.0022, .0006, dd)
    if scalp is not None: a['scalp'] = np.clip(scalp(v), 0, 1)
