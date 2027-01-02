"""Garment and gear builders shared by every human."""
import numpy as np
import mh, rig as R, geo, head
from geo import M, nrm, sstep
from scipy import ndimage as ndi

PI = np.pi


class Body:
    """Posed human plus fast lookups for clothing: colliders, weights, landmarks."""
    def __init__(s, h):
        s.h, s.J, s.F, s.W = h, h['J'], h['F'], h['W']; s.v = h['v']; f = mh.faces('body')[0]; s.mesh = M(s.v, f); s.tree = geo.bvh(s.mesh); s.f = f
        A, w, first, _ = geo.adjacency(M(s.v, f)); W = s.W[first].astype(float)
        for _ in range(3): W = .5 * W + .5 * (A @ W)
        used = np.unique(f); s.Ws = s.W.astype(float).copy(); s.Ws[used] = W[w][used]; s.tri = s.mesh.tri().f
        s.height = s.v[used][:, 1].max(); s.nb = len(R.DEFORM)
        s.tights = head.body_sub(h, groups=('helper-tights',)); t = s.tights.tri(); q, z = t.v[t.f], t.uv[t.f]; a3 = np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1).sum(); a2 = np.abs((z[:, 1, 0] - z[:, 0, 0]) * (z[:, 2, 1] - z[:, 0, 1]) - (z[:, 1, 1] - z[:, 0, 1]) * (z[:, 2, 0] - z[:, 0, 0])).sum(); s.tights.uv = s.tights.uv * np.sqrt(a3 / a2)  # metric UVs
    def ix(s, b): return s.names.index(b)
    def setup(s, bones): s.bones = bones; s.names = [b[0] for b in bones]; s.heads = {b[0]: np.asarray(b[2]) for b in bones}; s.frames = {b[0]: b[3] for b in bones}; s.len = {b[0]: b[4] for b in bones}
    def weights(s, p, only=None, smooth=True):
        """Barycentric body weights at the closest skin point, padded to the full bone list."""
        W = s.Ws if smooth else s.W; out = np.zeros((len(p), len(s.names)))
        for i, a in enumerate(np.asarray(p, float).tolist()):
            q, _, k, _ = s.tree.find_nearest(a); t = s.tri[k]; A, B, C = s.v[t]; v0, v1, v2 = B - A, C - A, np.array(q) - A; d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1; dn = d00 * d11 - d01 * d01
            b1 = (d11 * d20 - d01 * d21) / dn if dn else 0; b2 = (d00 * d21 - d01 * d20) / dn if dn else 0; w = W[t[0]] * (1 - b1 - b2) + W[t[1]] * b1 + W[t[2]] * b2; out[i, :s.nb] = np.clip(w, 0, 1)
        if only is not None:
            k = [s.ix(b) for b in only]; z = np.zeros_like(out); z[:, k] = out[:, k]; bad = z.sum(1) < 1e-4; z[bad, k[0]] = 1; out = z
        return out / out.sum(1, keepdims=True)
    def chain_w(s, p, chains, top='chest', fade=.12, spread=.10):
        """Cloth-chain weights: along the chain by projected length, across chains by lateral distance.
        chains: {name: count}; vertices above the chain heads blend into `top`."""
        p = np.asarray(p, float); out = np.zeros((len(p), len(s.names))); per = []
        for c, n in chains.items():
            hs = [s.heads[f'{c}{i + 1}'] for i in range(n)]; last = hs[-1] + s.frames[f'{c}{n}'][:, 1] * s.len[f'{c}{n}']; pts = np.array(hs + [last]); y = pts[:, 1]
            t = np.interp(-p[:, 1], -y, np.arange(n + 1)); x = np.stack([np.interp(-p[:, 1], -y, pts[:, k]) for k in (0, 2)], 1); d = np.linalg.norm(p[:, [0, 2]] - x, axis=1); w = np.zeros((len(p), n))
            c0 = np.clip(t - .5, 0, n - 1); i0 = np.floor(c0).astype(int); fr = c0 - i0; i1 = np.minimum(i0 + 1, n - 1); np.add.at(w, (np.arange(len(p)), i0), 1 - fr); np.add.at(w, (np.arange(len(p)), i1), fr)
            per.append((c, n, w, d, sstep(y[0] + fade * .4, y[0] - fade, p[:, 1])))
        D = np.stack([q[3] for q in per], 1); L = np.exp(-(D / spread)); L = L / L.sum(1, keepdims=True); k = np.argsort(-L, 1)[:, 2:]; np.put_along_axis(L, k, 0, 1); L /= L.sum(1, keepdims=True)
        for j, (c, n, w, d, a) in enumerate(per):
            for i in range(n): out[:, s.ix(f'{c}{i + 1}')] += w[:, i] * L[:, j] * a
        out[:, s.ix(top)] += 1 - out.sum(1); return np.clip(out, 0, 1)


def blend_w(a, b, t): return a * (1 - t)[:, None] + b * t[:, None]


class Env:
    """Smoothed envelope around an axis A->B, sampled by ray casting: p(theta, t, off). theta=0 looks along `ref`, grows towards ref x axis."""
    def __init__(s, trees, A, B, ref, nt=48, na=72, rmax=.6, smooth=(2, 2), convex=0, inside=False, gap=0.):
        s.A, s.B = np.asarray(A, float), np.asarray(B, float); s.y = nrm(s.B - s.A); s.L = np.linalg.norm(s.B - s.A); s.z = nrm(np.asarray(ref, float) - s.y * (np.asarray(ref, float) @ s.y)); s.x = np.cross(s.y, s.z) if True else 0; s.na, s.nt = na, nt
        th = np.arange(na) * 2 * PI / na; t = np.linspace(0, 1, nt); Rr = np.full((nt, na), np.nan); trees = trees if isinstance(trees, (list, tuple)) else [trees]
        for j, tt in enumerate(t):
            c = s.A + (s.B - s.A) * tt
            for i, a in enumerate(th):
                d = s.z * np.cos(a) + s.x * np.sin(a)
                for tr in trees:
                    if inside:
                        h = tr.ray_cast(c.tolist(), d.tolist(), rmax); r = np.nan if h[0] is None else h[3]
                    else:
                        h = tr.ray_cast((c + d * rmax).tolist(), (-d).tolist(), rmax); r = np.nan if h[0] is None else rmax - h[3]
                    if r == r and not (r <= Rr[j, i]): Rr[j, i] = r
        bad = np.isnan(Rr)
        if bad.any(): ii = ndi.distance_transform_edt(bad, return_distances=False, return_indices=True); Rr = Rr[ii[0], ii[1]]
        s.raw = Rr.copy()
        if convex:  # bridge concavities around the axis (taut leather / plate)
            for j in range(nt):
                P = np.stack([Rr[j] * np.cos(th), Rr[j] * np.sin(th)], 1)
                from scipy.spatial import ConvexHull
                hp = P[ConvexHull(P).vertices]; q = np.concatenate([hp, hp[:1]]); best = np.full(na, np.inf)
                for a, b in zip(q[:-1], q[1:]):
                    e = b - a; den = np.cos(th) * e[1] - np.sin(th) * e[0]; ok = np.abs(den) > 1e-9; rr = np.where(ok, (a[0] * e[1] - a[1] * e[0]) / np.where(ok, den, 1), np.inf); best = np.where((rr > 0) & (rr < best) & (rr > Rr[j] * .98), rr, best)
                Rr[j] = Rr[j] * (1 - convex) + np.where(np.isfinite(best), best, Rr[j]) * convex
        s.R = ndi.gaussian_filter(Rr, (smooth[0], smooth[1]), mode=('nearest', 'wrap')) + gap
    def r(s, th, t):
        g = np.concatenate([s.R, s.R[:, :1]], 1); return ndi.map_coordinates(np.pad(g, ((1, 1), (0, 0)), 'edge'), [np.clip(np.asarray(t, float), 0, 1) * (s.nt - 1) + 1, (np.asarray(th, float) % (2 * PI)) / (2 * PI) * s.na], order=1, mode='nearest')
    def clear(s, gap=.003, k=3, soft=1.1):
        """Smoothing may not cut into what is worn underneath: nowhere closer than `gap` to it."""
        s.R = ndi.gaussian_filter(np.maximum(s.R, ndi.maximum_filter(s.raw, k, mode=('nearest', 'wrap')) + gap), soft, mode=('nearest', 'wrap')); return s
    def flare(s, fn): t = np.linspace(0, 1, s.nt)[:, None]; th = np.arange(s.na)[None] * 2 * PI / s.na; s.R = s.R + fn(th, t); return s
    def monotone(s, slope=0.):
        """Never let the radius shrink with t (hanging cloth), growing at least `slope` per metre."""
        dy = s.L / (s.nt - 1)
        for j in range(1, s.nt): s.R[j] = np.maximum(s.R[j], s.R[j - 1] + slope * dy)
        s.R = ndi.gaussian_filter(s.R, (1.5, 1.), mode=('nearest', 'wrap')); return s
    def p(s, th, t, off=0.):
        th, t = np.asarray(th, float), np.asarray(t, float); r = s.r(th, t) + off; c = s.A + (s.B - s.A) * t[..., None]; return c + (s.z * np.cos(th)[..., None] + s.x * np.sin(th)[..., None]) * r[..., None]
    def out(s, v): d = v - s.A; return d - (d @ s.y)[:, None] * s.y
    def frame(s, th, t, off=0.):
        """(position, normal, tangent around) at one point."""
        e = .02; p = s.p(np.array([th]), np.array([t]), off)[0]; u = nrm(s.p(np.array([th + e]), np.array([t]), off)[0] - s.p(np.array([th - e]), np.array([t]), off)[0]); v = nrm(s.p(np.array([th]), np.array([min(t + e, 1)]), off)[0] - s.p(np.array([th]), np.array([max(t - e, 0)]), off)[0]); nn = nrm(np.cross(v, u)); 
        if nn @ s.out(p[None])[0] < 0: nn = -nn
        return p, nn, nrm(u)


class Sph:
    """Spherical envelope around a joint: p(theta, t, off) with t*tmax the polar angle from `axis`, theta=0 towards ref."""
    def __init__(s, trees, c, axis, ref, tmax=2.2, nt=36, na=60, rmax=.4, smooth=(2, 2), gap=0., rmin=0.):
        s.c = np.asarray(c, float); s.y = nrm(axis); s.z = nrm(np.asarray(ref, float) - s.y * (np.asarray(ref, float) @ s.y)); s.x = np.cross(s.y, s.z); s.tm, s.nt, s.na = tmax, nt, na; R_ = np.full((nt, na), np.nan)
        for j in range(nt):
            for i in range(na):
                d = s.dir(np.array([i * 2 * PI / na]), np.array([j / (nt - 1)]))[0]
                for tr in (trees if isinstance(trees, (list, tuple)) else [trees]):
                    h = tr.ray_cast((s.c + d * rmax).tolist(), (-d).tolist(), rmax)
                    if h[0] is not None and not (rmax - h[3] <= R_[j, i]): R_[j, i] = rmax - h[3]
        bad = np.isnan(R_)
        if bad.any(): ii = ndi.distance_transform_edt(bad, return_distances=False, return_indices=True); R_ = R_[ii[0], ii[1]]
        s.R = ndi.gaussian_filter(np.maximum(R_, rmin), smooth, mode=('nearest', 'wrap')) + gap
    def dir(s, th, t): a = np.asarray(t, float) * s.tm; return s.y * np.cos(a)[..., None] + (s.z * np.cos(th)[..., None] + s.x * np.sin(th)[..., None]) * np.sin(a)[..., None]
    r = Env.__dict__['r']
    def p(s, th, t, off=0.): return s.c + s.dir(th, t) * (s.r(th, t) + off)[..., None]
    def out(s, v): return v - s.c
    frame = Env.__dict__['frame']


def plate(env, th, t, off=.004, thick=.004, field=None, bulge=None, n=(24, 24), hemw=None, inner=.02, seg=3, disp=None, close=False, skew=None):
    """Conformal plate on an envelope. field(u,v)>0 keeps (u in -1..1 across, v in 0..1 along); bulge(u,v) metres; off may be callable."""
    fo = off if callable(off) else (lambda u, v: off + 0 * u)
    def fn(U, V):
        u = U * 2 - 1; a = th[0] + (th[1] - th[0]) * U; tt = t[0] + (t[1] - t[0]) * V
        if skew is not None: a, tt = skew(u, V, a, tt)
        o = fo(u, V) + (bulge(u, V) if bulge is not None else 0); return env.p(a, tt, o)
    flip = (th[1] > th[0]) == (t[1] > t[0]); m = geo.surf(fn, *n, flip=False); U, V = np.meshgrid(np.linspace(-1, 1, n[0] + 1), np.linspace(0, 1, n[1] + 1)); m.a['pu'] = U.ravel(); m.a['pv'] = V.ravel()
    N = geo.vnormals(m); rad = env.out(m.v)
    if ((N * rad).sum(1)).mean() < 0: m = m.flip()
    if close: m.v = np.where((np.abs(m.a['pu']) > .9999)[:, None], np.repeat(m.v.reshape(n[1] + 1, n[0] + 1, 3)[:, :1], n[0] + 1, 1).reshape(-1, 3), m.v)
    if field is not None: m = geo.clip(m, field(m.a['pu'], m.a['pv']))
    if disp is not None: m = geo.offset(m, disp(m))
    m = geo.hem(m); return geo.shell(m, thick, inner, seg) if thick else m


def noise3(p, scale, seed=0, octaves=3):
    """Cheap smooth value noise on points (trilinear), -1..1."""
    out = 0; a = 1; tot = 0
    for o in range(octaves):
        g = np.random.default_rng(seed + o).uniform(-1, 1, (32, 32, 32)); q = (np.asarray(p) * scale * 2 ** o) % 32
        out = out + a * ndi.map_coordinates(g, q.T, order=1, mode='grid-wrap'); tot += a; a *= .5
    return out / tot


# --- hardware -----------------------------------------------------------------------------------------------------------
def frame_m(T, N):
    """Rotation with X=T (along strap), Z=N (outwards)."""
    N = nrm(N); T = nrm(np.asarray(T) - N * (np.asarray(T) @ N)); return np.stack([T, np.cross(N, T), N], 1)


def place(m, p, T, N, k=1.0): return m.xf(frame_m(T, N), p, k)


def buckle(w=.05, h=.044, r=.0032, prong=True, mid=False, corner=.35):
    """Cast buckle frame lying in XY, Z outwards; w along the strap, h across."""
    pr = geo.rrect(w, h, min(w, h) * corner, 4); path = np.c_[pr, np.zeros(len(pr))]; path = geo.resample(path, 40, closed=True); prof = geo.rrect(r * 2.5, r * 1.8, r * .8, 2); out = [geo.sweep(path, prof, np.array([0, 0, 1.]), True)]
    bar = -w / 2 if not mid else 0
    if prong: x = np.linspace(bar - .001, w / 2 + r * .8, 9); out.append(geo.tube(np.c_[x, np.zeros(9), r * (1.1 + .9 * np.sin(np.linspace(0, PI, 9)))], r * .75, 7))
    if mid: out.append(geo.tube([[0, -h / 2, 0], [0, 0, 0], [0, h / 2, 0]], r * .8, 7))
    return geo.join(out)


def stud(r=.005, h=.6, k=10): a = np.linspace(0, PI / 2, 4); m = geo.lathe(np.c_[r * np.r_[1.25, 1.25, np.cos(a)], np.r_[-.001, r * .12, r * .15 + r * h * np.sin(a)]], k); return M(m.v[:, [0, 2, 1]] * [1, 1, 1], m.f[:, ::-1], m.uv)


def ring(R0=.018, r=.003, k=20): a = np.arange(k) * 2 * PI / k; return geo.sweep(np.c_[np.cos(a) * R0, np.sin(a) * R0, 0 * a], geo.circle(r, 7), np.array([0, 0, 1.]), True)


def strap(path, N, w=.03, th=.004, closed=False, r=.0016, step=.012):
    """Leather strap following a path with outward normals N. Uses 'strap' UVs: v from 0 at one edge of the outer face to w."""
    prof = geo.rrect(w, th, r, 2); k = int(np.argmax(prof[:, 0] + prof[:, 1] * .01)); 
    # start the profile at the +side upper corner so the outer face covers v = 0..w first
    up = np.nonzero(prof[:, 1] > th / 2 - 1e-9)[0]; prof = np.roll(prof, -up[np.argmax(prof[up, 0])], 0); m = geo.sweep(path, prof, N, closed)
    m.uv = m.uv - [0, 0]; return m


def hull_strap(ms, p, n, w=.05, th=.006, off=.004, concave=0., region=None, step=.012):
    path, N = geo.section_hull(ms, p, n, off=off + th / 2, concave=concave, region=region, step=step); return strap(path, N, w, th, True), path, N


def at_angle(path, N, d):
    """Index on a closed path whose outward normal best matches direction d."""
    c = path.mean(0); return int(np.argmax(nrm(path - c) @ nrm(np.asarray(d, float))))


def frame_at(path, N, i, closed=True):
    k = len(path); T = nrm(path[(i + 1) % k] - path[(i - 1) % k]); return path[i], T, N[i]


def pouch(w=.09, h=.10, d=.045, flap=.55):
    """Belt pouch: stuffed body and flap with strap. Local frame: X across, Y up, Z outwards, origin at the top back edge."""
    b = geo.rbox(w, h, d, .012, 3, (6, 6, 4), .10).xf(t=(0, -h / 2, d / 2)); b.v += geo.vnormals(b) * (noise3(b.v, 60, 3) * .0022)[:, None]
    fh = h * flap; hw = w / 2 + .003
    prof = np.array([[-.004, .004], [.004, d * .6], [.001, d + .003], [-fh * .5, d + .0075], [-fh, d + .006]]); c = geo.spline(prof, 18)
    f = geo.surf(lambda u, v: np.stack([(u * 2 - 1) * hw * (1 - .10 * v ** 3), np.interp(v, np.linspace(0, 1, 18), c[:, 0]) + .016 * (np.abs(u * 2 - 1) ** 2.5) * (v > .6) * (v - .6) / .4, np.interp(v, np.linspace(0, 1, 18), c[:, 1]) - .004 * (u * 2 - 1) ** 4], 1), 14, 18)
    if geo.vnormals(f)[:, 2].mean() < 0: f = f.flip()
    f = geo.shell(geo.hem(f), .0035, .01); return b, f


# --- base layers --------------------------------------------------------------------------------------------------------
def suit(B, cache, off=.004, level=1, shrink=-.13, mask=None, frames=32, bend=.05, stiff=15., gravity=5., cut_neck=.01, extra=None):
    """Undersuit from the tights helper with simulated folds. Returns a quad M (all limbs)."""
    import os, bake
    t = B.tights.copy(); t.a = {}; s = geo.subsurf(t, level); s = geo.offset(s, off); J = B.J; v = s.v
    if mask is None: mask = default_mask(B)
    pin = (v[:, 1] > J['neck'][1] - cut_neck) | (np.abs(v[:, 0]) > J['hand_l'][0] - .012) | (v[:, 1] < J['foot_l'][1] + .015); f = f'{bake.WORK}/cache/{B.h["name"]}_{cache}.npy'
    key = np.array([len(v), off, shrink, bend, frames, stiff, gravity, v.sum(), mask(v).sum()])
    if os.path.exists(f):
        d = np.load(f, allow_pickle=True).item()
        if len(d['key']) == len(key) and np.allclose(d['key'], key, rtol=1e-6): s.v = d['v']; return s
    if extra is not None: s.v = s.v + extra(s.v)
    r = geo.drape(s, [B.mesh], pin, frames, shrink, mask(v), stiff, bend, gravity, gap=.003); os.makedirs(os.path.dirname(f), exist_ok=True); np.save(f, dict(key=key, v=r.v), allow_pickle=True); bake.log('sim', cache); return r


def default_mask(B, torso=.35, arm=1., leg=1.):
    J = B.J
    def fn(v):
        x = np.abs(v[:, 0]); y = v[:, 1]; a = sstep(J['upperarm_l'][0] - .02, J['upperarm_l'][0] + .06, x) * arm; l = sstep(J['thigh_l'][1] + .02, J['thigh_l'][1] - .12, y) * leg; return np.maximum(np.maximum(a, l), torso)
    return fn


def cached(name, fn, *key):
    """Cache an M (vertices only changing by code + key) on disk."""
    import os, bake, hashlib, pickle, inspect
    k = hashlib.md5((repr([np.asarray(x).tobytes() if isinstance(x, np.ndarray) else x for x in key]) + inspect.getsource(fn)).encode()).hexdigest()[:10]; f = f'{bake.WORK}/cache/{name}_{k}.pkl'
    if os.path.exists(f): return pickle.load(open(f, 'rb'))
    r = fn(); os.makedirs(os.path.dirname(f), exist_ok=True); pickle.dump(r, open(f, 'wb')); bake.log('built', name); return r


def limb_t(B, v, a, b):
    """Parameter along the segment joint a -> joint b."""
    A, C = B.J[a], B.J[b]; d = C - A; return (v - A) @ d / (d @ d)


def torso_shell(B, off=.012, level=2, smooth=14, base=None):
    """Smooth closed shell of the torso (arms and legs still attached) to be clipped into vests and plates."""
    t = (base or B.tights).copy(); t.a = {}; s = geo.smooth(t, smooth, .5, -.51); s = geo.offset(s, off); s = geo.smooth(s, 6, .5, -.5); return geo.subsurf(s, level)


def boot(B, side='l', top=.55, off=.007, sole=.028, wrinkle=1., cuff=None, level=2, toe=1.0, slim=0.0):
    """Leather boot from the smooth foot helper: (upper shell, sole+heel). top = height as fraction ankle -> knee."""
    J = B.J; t = B.tights.copy(); t.a = {}; s = 1 if side == 'l' else -1; t = geo.select(t, (t.v[t.f][:, :, 0].mean(1) * s > .0) & (t.v[t.f][:, :, 1].max(1) < J['calf_' + side][1] + .06)); ank, toe_j = J['foot_' + side], J['toe_' + side]
    t = geo.smooth(t, 10, .5, -.5); low = sstep(ank[1] + .06, ank[1] - .02, t.v[:, 1]); t = geo.offset(t, off + low * .004 * (1 - 1.6 * slim))
    d = nrm((toe_j - ank) * [1, 0, 1]); f = (t.v - toe_j) @ d; k = sstep(-.02, .06, f); t.v[:, 1] += k * low * .006 * toe; t.v += d * (k * .012 * toe)[:, None]; t = geo.subsurf(t, level)
    f = (t.v - toe_j) @ d; y0 = sole; x = f + .30; bins = np.linspace(0, .5, 41); lowv = t.v[:, 1] < ank[1]; yb = np.array([t.v[lowv & (np.abs(x - q) < .012), 1].min() if (lowv & (np.abs(x - q) < .012)).any() else np.nan for q in bins]); ok = ~np.isnan(yb)
    yb = ndi.gaussian_filter1d(np.interp(bins, bins[ok], yb[ok]), 1.0); g = np.interp(x, bins, yb) - y0 + .002; t.v[:, 1] -= g * sstep(.055, .012, t.v[:, 1] - y0 - g); low = sstep(ank[1] + .06, ank[1] - .02, t.v[:, 1]); ty = ank[1] + (J['calf_' + side][1] - ank[1]) * top
    h = t.v[:, 1]; an = sstep(ank[1] + .16, ank[1] + .05, h) * sstep(ank[1] - .05, ank[1] + .01, h); fr = (t.v - ank) @ d; ph = h * 150 + fr * 55 + noise3(t.v, 14, 5) * 3.2; w = (np.sin(ph) * .5 + .5) ** 1.6 * an * .0055 * wrinkle; w += noise3(t.v, 22, 8) * .0022 * wrinkle
    fold = sstep(.0, .05, f + .045) * sstep(.05, .0, f - .015) * low; w += (np.sin(f * 420) * .5 + .5) * fold * .0022 * wrinkle; t = geo.offset(t, w); t = geo.clip(t, ty - t.v[:, 1]); up = geo.clip(t, t.v[:, 1] - (y0 + .001))
    # sole outline from the footprint
    fp = t.v[t.v[:, 1] < ank[1] * .75 + .01]; from scipy.spatial import ConvexHull
    q = fp[:, [0, 2]]; hv = q[ConvexHull(q).vertices]; hv = geo.resample(hv, 64, closed=True); hv = geo.smooth_path(hv, 3, True); c = hv.mean(0); al = (hv - ank[[0, 2]]) @ d[[0, 2]]; mid = np.exp(-((al - .035) / .035) ** 2); sd = np.array([d[2], -d[0]]); hv = hv - np.outer(((hv - c) @ sd) * mid * .16, sd)
    tn = nrm(np.roll(hv, -1, 0) - np.roll(hv, 1, 0)); nn = np.stack([tn[:, 1], -tn[:, 0]], 1); nn *= np.sign(((hv - c) * nn).sum(1).mean())
    def ringat(o, y): p = hv + nn * (o * (1 - .6 * slim) - .0035 * slim); return np.c_[p[:, 0], np.full(len(p), 0) + y, p[:, 1]]
    al = (hv - ank[[0, 2]]) @ d[[0, 2]]; heel = sstep(.028, .012, al); lift = (1 - heel) * .0075 + sstep(.12, .24, al) * .012
    rows = [ringat(-.016, y0 + .013), ringat(.001, y0 + .011), ringat(.0055, y0 + .009), ringat(.0068, y0 + .006), ringat(.0068, y0 - .002), ringat(.0050, y0 - .004), ringat(.0050, 0) + np.c_[0 * lift, lift + .002, 0 * lift], ringat(.0030, 0) + np.c_[0 * lift, lift, 0 * lift]]
    rows.append(np.repeat(np.r_[c[0], .006, c[1]][None], len(hv), 0)); P = np.array(rows); P = np.concatenate([P, P[:, :1]], 1); k = len(hv); m = M(P.reshape(-1, 3), geo.grid(k, len(P) - 1), None); s_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[2], axis=0), axis=1))]; vv = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, 0], axis=0), axis=1))]
    m.uv = np.stack(np.broadcast_arrays(s_[None], vv[:, None]), -1).reshape(-1, 2); m.uv[-2 * (k + 1):] = np.r_[P[-2][:, [0, 2]], P[-1][:, [0, 2]]] + [s_[-1] + .2, 0]; m = m.tri(); a, b, c_ = (m.v[m.f[:, i]] for i in range(3)); m.f = m.f[np.linalg.norm(np.cross(b - a, c_ - a), axis=1) > 1e-12]
    N = geo.vnormals(m); g = (N * (m.v - m.v.mean(0))).sum(1).mean(); m = m if g > 0 else m.flip(); return up, m


# --- hands --------------------------------------------------------------------------------------------------------------
def hand_parts(B, side='l', glove=.0022, cut=.45, wrist=.055, full=False):
    """(skin fingers, glove) from the body hand; cut = how much of the second phalanx weight stays covered. full gloves return no skin."""
    J = B.J; ks = [R.DEFORM.index(f'{k}_{side}') for k in ('hand', 'thumb1', 'thumb2', 'index1', 'index2', 'grip1', 'grip2')]; Wf = B.W[:, ks].sum(1); t = wear_limb(B, B.v, f'forearm_{side}', f'hand_{side}'); sgn = 1 if side == 'l' else -1
    keep = lambda f: (Wf[f].max(1) > .02) & (t[f].min(1) > .60) & (B.v[f][:, :, 0].mean(1) * sgn > .2); hand = head.body_sub(B.h, keep); src = hand.a['src'].astype(int); w2 = B.W[:, [ks[2], ks[4], ks[6]]].sum(1); hand.a = {'w2': w2[src], 't': t[src]}
    hi = geo.subsurf(hand, 1).tri(); L = np.linalg.norm(J['hand_' + side] - J['forearm_' + side]); g = geo.clip(hi, hi.a['t'] - (1 - wrist / L))
    if full: gl = geo.offset(g, glove); gl.a = {}; return None, geo.hem(gl)
    gl = geo.clip(g, cut - g.a['w2']); gl = geo.offset(gl, glove); gl.a = {}; sk = geo.clip(g, g.a['w2'] - cut + .25); sk.a = {}; return sk, geo.hem(gl)


def wear_limb(B, v, a, b): return limb_t(B, v, a, b)


def cowl(c, n=4, r=.085, y=(.0, -.05), droop=.06, thick=(.030, .017), seed=0, grow=.013, wob=.006, back=.0, tilt=.4, squash=(1., 1.08)):
    """Wrapped scarf: stacked, sagging, wrinkled rolls around the neck centre c."""
    out = []; rg = np.random.default_rng(seed); k = 150; a = np.arange(k) * 2 * PI / k
    for i in range(n):
        f = i / max(n - 1, 1); rr = r + grow * i; ph = rg.uniform(0, 6.28, 6); front = (.5 + .5 * np.cos(a)); yy = y[0] + (y[1] - y[0]) * f - droop * (.55 + f * .75) * front ** 2.2 + wob * np.sin(a * 2 + ph[0]) + wob * .6 * np.sin(a * 3 + ph[1]) + back * (1 - front) ** 2
        rad = rr * (1 + .05 * np.sin(a * 2 + ph[2]) + .03 * np.sin(a * 5 + ph[3])) + droop * f * .30 * front ** 2; p = np.c_[np.sin(a) * rad * squash[0], yy, np.cos(a) * rad * squash[1]] + c
        rad_n = nrm(np.c_[np.sin(a), np.full(k, tilt + .25 * np.sin(a * 2 + ph[4])), np.cos(a)]); pr = np.array([(thick[0] * np.sin(q) * (1 - .15 * np.cos(q)), thick[1] * np.cos(q)) for q in np.arange(30) * -2 * PI / 30]); sc = np.stack([1 + .16 * np.sin(a * 3 + ph[5]) + .10 * np.sin(a * 7 + ph[1]), 1 + .22 * np.sin(a * 4 + ph[2])], 1)
        m = geo.sweep(p, pr, rad_n, True, scale=sc); N = geo.vnormals(m); vv = m.uv[:, 1] / m.uv[:, 1].max(); uu = m.uv[:, 0] / m.uv[:, 0].max(); q = np.c_[np.sin(uu * 2 * PI) * 1.4, np.cos(uu * 2 * PI) * 1.4, vv * 9 + i * 7]; w = noise3(q, 1.0, seed + i, 3); crease = -np.exp(-(np.abs(noise3(q + 5, .8, seed + 9 + i, 2)) / .10) ** 1.2)
        m.v = m.v + N * (w * .0058 + crease * .0042)[:, None]; m = geo.smooth(m, 2, .45, 0); out.append(m)
    return out


def sheet_grid(P, uv_scale=1.0):
    """(rows, cols, 3) points -> M with metric uvs."""
    r, c = P.shape[:2]; f = geo.grid(c - 1, r - 1); du = np.linalg.norm(np.diff(P, axis=1), axis=2).mean(0); dv = np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1); u, v = np.meshgrid(np.r_[0, np.cumsum(du)], np.r_[0, np.cumsum(dv)]); return M(P.reshape(-1, 3), f, np.stack([u.ravel(), v.ravel()], 1), gu=np.tile(np.linspace(-1, 1, c), r), gv=np.repeat(np.linspace(0, 1, r), c))


def rags(m, y_attr='gv', amp=.05, seed=0, freq=9., side=.02):
    """Ragged, notched hem: field to clip a sheet with attrs gu, gv."""
    u, v = m.a['gu'], m.a['gv']; q = np.c_[u * freq, 0 * u + 3, v * 1.5]; e = np.abs(noise3(q, 1., seed, 4)) ** .8 * amp * 2 + .3 * amp * np.maximum(0, noise3(q * [6, 1, 1], 1., seed + 3, 2)); s = np.abs(noise3(np.c_[v * freq * 1.5, u * 0 + np.sign(u) * 4, u * 0], 1., seed + 5, 3)) * side; return np.minimum((1 - v) - e, (1 - np.abs(u)) - s)


def backpack(w=.30, h=.38, d=.15, seed=0):
    """Adventuring pack in a local frame: X across, Y up, Z away from the wearer (front face at z=0). Returns {part: M}."""
    out = {}; b = geo.rbox(w, h, d, .035, 4, (14, 16, 8), .06).xf(t=(0, 0, d / 2)); x = b.v / [w / 2, h / 2, 1]; b.v[:, 0] *= 1 - .10 * sstep(.2, 1, x[:, 1]); q = b.v; b = geo.offset(b, noise3(q, 9, seed) * .010 + noise3(q * [1, 2.5, 1], 22, seed + 1) * .005 - .006 * np.exp(-(x[:, 1] + .15) ** 2 / .01)); out['bag'] = b
    env = Env(geo.bvh(b), [0, 0, d / 2 - .0], [0, h / 2 + .001, d / 2], [0, 0, 1.], rmax=.5); hw = w / 2 - .004
    prof = np.array([[h * .47, -.004], [h / 2 + .012, .03], [h / 2 + .017, d * .5], [h / 2 + .008, d - .012], [h * .40, d + .016], [h * .20, d + .021], [h * .02, d + .020]]); c = geo.spline(prof, 40); tt = np.linspace(0, 1, 40)
    def flap(u, v): s = u * 2 - 1; y = np.interp(v, tt, c[:, 0]); z = np.interp(v, tt, c[:, 1]); edge = np.abs(s) ** 6; return np.stack([s * hw * (1 - .05 * v), y - .020 * edge - .006 * s ** 2, z - .010 * s ** 4 * (v > .5)], 1)
    f = geo.surf(flap, 30, 40); f.a['pu'] = np.tile(np.linspace(-1, 1, 31), 41); f.a['pv'] = np.repeat(np.linspace(0, 1, 41), 31)
    if geo.vnormals(f)[:, 1][f.a['pv'] < .4].mean() < 0: f = f.flip()
    cr = np.minimum(1 - f.a['pv'], 1); fl = geo.clip(f, .985 - f.a['pv'] - .10 * np.clip(np.abs(f.a['pu']) - .72, 0, 1) ** 2 * 12); fl = geo.offset(fl, noise3(fl.v, 13, seed + 4) * .005); out['flap'] = geo.shell(geo.hem(fl), .005, .02)
    pk = geo.rbox(w * .62, h * .34, .05, .018, 3, (10, 8, 4), .10).xf(t=(0, -h * .24, d + .018)); out['pocket'] = geo.offset(pk, noise3(pk.v, 18, seed + 6) * .005)
    for s, k in (('l', 1), ('r', -1)): sp = geo.rbox(.055, h * .48, d * .72, .020, 3, (4, 10, 6), .12).xf(t=(k * (w / 2 + .018), -h * .16, d * .5)); out['side_' + s] = geo.offset(sp, noise3(sp.v, 16, seed + 7 + k) * .006)
    st = []; bk = []
    for xx in (-w * .27, w * .27):
        z0 = np.interp(np.linspace(0, 1, 24), tt, c[:, 1]); y_ = np.interp(np.linspace(0, 1, 24), tt, c[:, 0]); p = np.c_[np.full(24, xx), y_, z0]; p = np.r_[p, [[xx, -h * .10, d + .046], [xx, -h * .25, d + .048], [xx, -h * .38, d + .040], [xx, -h * .47, d + .004]]]; p = geo.resample(geo.spline(p, 60), 60); T = np.gradient(p, axis=0); N = nrm(np.cross(np.array([1., 0, 0]), T)); N = N * np.sign((N @ [0, .3, 1.]))[:, None]; st.append(strap(p + N * .006, N, .026, .004)); i = 42; bk.append(place(buckle(.034, .036, .0030), p[i] + N[i] * .0085, T[i], N[i]))
    out['straps'] = geo.join(st); out['buckles'] = geo.join(bk); return out


def bedroll(w=.36, r=.062, seed=0):
    """Rolled blanket along X with a visible spiral at the ends, and two straps."""
    a = np.linspace(0, 1, 60); th = np.linspace(0, 2 * PI, 41)
    x = np.linspace(-w / 2, w / 2, 41); X, TT = np.meshgrid(x, th, indexing='ij'); q = np.stack([X.ravel() * 6, np.cos(TT).ravel(), np.sin(TT).ravel()], 1); pin = 1 - .13 * (np.exp(-((np.abs(X) - w * .27) / .016) ** 2)); rr = r * pin + (noise3(q, 1.2, seed, 3).reshape(X.shape)) * .004; e = np.clip((np.abs(X) - (w / 2 - .02)) / .02, 0, 1); rr = rr * (1 - .10 * e ** 2)
    P = np.stack([X, rr * np.cos(TT), rr * np.sin(TT)], -1); body = M(P.reshape(-1, 3), geo.grid(40, 40), np.stack([(TT * r).ravel(), X.ravel()], 1)); body = body if (geo.vnormals(body) * (body.v * [0, 1, 1])).sum(1).mean() > 0 else body.flip(); caps = []
    for s in (-1, 1):
        rad = np.linspace(0, 1, 24); R_, T_ = np.meshgrid(rad, th, indexing='ij'); z = s * (w / 2 - .001) + s * (np.abs(np.sin((R_ * 4.0 - T_ / (2 * PI)) * PI)) ** .5 * .007 - .006) * (R_ < .99); c = M(np.stack([z, R_ * r * .90 * np.cos(T_), R_ * r * .90 * np.sin(T_)], -1).reshape(-1, 3), geo.grid(40, 23), np.stack([(R_ * r * np.cos(T_)).ravel() + s * .3, (R_ * r * np.sin(T_)).ravel() + .7], 1)).tri(); q = c.v[c.f]; ok = np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1) > 1e-12; c.f = c.f[ok]; caps.append(c if (geo.vnormals(c)[:, 0] * s).mean() > 0 else c.flip())
    st = []; bk = []
    for xx in (-w * .27, w * .27): b = np.arange(40) * 2 * PI / 40; p = np.c_[np.full(40, xx), np.cos(b) * r * .915, np.sin(b) * r * .915]; st.append(strap(p, np.c_[0 * b, np.cos(b), np.sin(b)], .022, .004, True)); bk.append(place(buckle(.028, .032, .0028), [xx, r * .62, r * .74], [0, .75, -.62], [0, .64, .77]))
    return geo.join([body] + caps), geo.join(st), geo.join(bk)


def arrow(L=.78, k=1):
    """Arrow along +Y with nock at the top (for quivers) : shaft, fletching."""
    sh = geo.lathe(np.array([[.0042, 0], [.0042, L], [.0052, L + .004], [.0050, L + .016], [.0001, L + .017]]), 8); fl = []
    for a in (0, 2.094, 4.189):
        o = np.array([[0, L - .155], [.013, L - .125], [.0155, L - .06], [.010, L - .022], [0, L - .018]]); y = np.linspace(L - .155, L - .018, 12); x = np.interp(y, o[:, 1], o[:, 0]); p = np.array([[np.full(12, .003), y], [x + .003, y]]); d = np.array([np.sin(a), 0, np.cos(a)]); P = np.stack([p[i, 0][:, None] * d + np.c_[0 * y, p[i, 1], 0 * y] for i in (0, 1)]); m = sheet_grid(P); m.a = {}; m = geo.shell(geo.hem(m), .0012, None, 1); fl.append(m)
    return sh, geo.join(fl)


def spaulder(B, trees, side, n=3, gap=.010, th=.005, cap=1.05, t0=.10, dt=.115, wid=1.55, flare=.012, edge=2.2, ridge=.006, axis=(.62, .78, 0), size=1.0, res=(34, 22), capt=.98, boss=.013):
    """Dome over the shoulder plus `n` overlapping lames down the upper arm. Returns [(M, role)] with role cap | lame index."""
    k = 1 if side == 'l' else -1; J = B.J; c = J['upperarm_' + side] + np.array([-.024 * k, -.010, 0]); mir = np.array([k, 1, 1.]); a = nrm(np.array(axis) * mir); d = R.DIR['upperarm'] * mir; out = []
    sp = Sph(trees, c, a, d, 2.0, rmax=.30, smooth=(3, 3), gap=gap, rmin=.055)
    # cap: long over the arm (theta 0), short towards the neck
    def lim(u): th = u * PI; return cap * size * (.90 + .10 * np.cos(th) - .10 * np.cos(2 * th))
    cp = plate(sp, (-PI, PI), (.0, capt), 0., th, lambda u, v: lim(u) - v * capt * 2.0, lambda u, v: ridge * np.exp(-(np.sin(u * PI) / .16) ** 2) * (np.cos(u * PI) > 0) + flare * .6 * sstep(lim(u) - .25, lim(u), v * capt * 2.0), n=(res[0] * 2, res[1] * 2), close=True); out.append((cp, 'cap'))
    if boss: rb = boss; bs = geo.lathe(geo.round_profile([[0, -.014], [rb * 1.38, -.013], [rb * 1.45, -.002], [rb * 1.30, .0035], [rb * 1.05, .0030], [rb * .85, .0060], [rb * .45, rb * .42], [0, rb * .50]], .0010, 1), 20).xf(R.axis_rot([1, 0, 0], PI / 2)); q_, _ = geo.nearest((c + a * .16)[None], geo.bvh(cp)); vn = geo.vnormals(cp); near = np.linalg.norm(cp.v - q_[0], axis=1); near = (near < .035) & (near > .006) & ((vn @ a) > .3); n_ = nrm(vn[near].mean(0))[None]; out.append((bs.xf(frame_m(nrm(np.cross(n_[0], [0, 0, 1.])), n_[0]), q_[0] - n_[0] * .0012), 'boss'))
    e0 = J['upperarm_' + side]; e1 = J['forearm_' + side]; env = Env(trees, e0 - (e1 - e0) * .1, e1, np.array([.55 * k, .80, 0.]), rmax=.22, smooth=(2, 2), gap=gap)
    for i in range(n):
        a0 = t0 + .10 + dt * i; m = plate(env, (-wid * (1 - .05 * i), wid * (1 - .05 * i)), (a0, a0 + dt * 1.75), lambda u, v: .004 + .0065 * (n - i) * .55 + 0 * u, th, lambda u, v: np.minimum(1.0 - np.abs(u) ** (edge * 2.2), 1 - v - .10 * np.abs(u) ** 2 + .0) , lambda u, v: flare * v ** 2 + ridge * np.exp(-(u / .10) ** 2), n=res); out.append((m, i))
    return out


def uniform(B, **w):
    """Rigid mix of a few bones, e.g. uniform(B, clavicle_l=.5, upperarm_l=.5)."""
    def fn(p):
        o = np.zeros((len(p), len(B.names)))
        for b, x in w.items(): o[:, B.ix(b)] = x
        return o
    return fn


def pack_strap(tree, pts, w=.034, th=.005, off=.004, n=70, pull=0.):
    """Shoulder strap: spline through control points, then lifted onto the garment surface."""
    p = geo.resample(geo.spline(pts, 80), n); 
    for _ in range(3): q, N = geo.nearest(p, tree); d = ((p - q) * N).sum(1); p = p + N * np.clip(off - d, -pull, .1)[:, None]; p = geo.smooth_path(p, 3)
    q, N = geo.nearest(p, tree); N = nrm(np.stack([ndi.gaussian_filter1d(N[:, i], 3) for i in range(3)], 1)); return strap(p, N, w, th), p, N


def hood_down(c, w=.165, drop=.135, thick=.046, seed=5):
    """Lowered hood: a soft crescent of cloth pooled behind the neck with a hanging tip. c = nape."""
    k, r = 90, 36; a = np.linspace(-1, 1, k + 1); b = np.linspace(0, 2 * PI, r + 1); A, Bb = np.meshgrid(a, b, indexing='ij'); f = np.cos(A * PI / 2) ** .8; th = A * 1.95; cx = np.sin(th) * (w * .80); cz = -np.cos(th) * w * .82 + .035; cy = -.02 + .035 * np.abs(A) ** 2 - drop * .32 * f
    tw = thick * (.30 + .85 * f); hh = tw * (1 + 1.25 * f ** 2.5); rn = np.stack([np.sin(th), 0 * th, -np.cos(th)], -1); ca, sa = np.cos(Bb), np.sin(Bb); out_ = tw * ca * (1 + .25 * np.maximum(sa, 0)); up = hh * np.sign(sa) * np.abs(sa) ** .85 - .55 * hh * f ** 3 * np.maximum(-sa, 0) * np.exp(-(A / .35) ** 2); groove = np.exp(-((Bb - PI * .5) / .34) ** 2) * tw * .85 * f
    P = np.stack([cx, cy, cz], -1) + rn * out_[..., None] + np.stack([0 * cx, up - groove, 0 * cx], -1) + c; uv = np.stack([Bb * thick, A * w * 1.9], -1); m = M(P.reshape(-1, 3), geo.grid(r, k), uv.reshape(-1, 2)); N = geo.vnormals(m); ctr = (np.stack([cx, cy, cz], -1) + c).reshape(-1, 3)
    if (N * (m.v - ctr)).sum(1).mean() < 0: m = m.flip(); N = -N
    q = np.stack([A * 4.2, np.cos(Bb) * 1.1, np.sin(Bb) * 1.1], -1).reshape(-1, 3); m.v = m.v + N * (noise3(q, 1., seed, 3) * .012 - np.exp(-(np.abs(noise3(q * [1, 1.6, 1.6] + 4, .7, seed + 3, 2)) / .10) ** 1.3) * .007)[:, None]; m = geo.smooth(m, 2, .4, 0).tri(); n0 = len(m.v); row = r + 1; ends = []  # close the two ends
    fl = (geo.vnormals(m)[:row] @ np.array([0, 0, 1.])).mean(); V = np.r_[m.v, [m.v[:row].mean(0)], [m.v[-row:].mean(0)] if False else [m.v[n0 - row:n0].mean(0)]]; e = np.concatenate([m.f[:, [0, 1]], m.f[:, [1, 2]], m.f[:, [2, 0]]]); S = {(int(i), int(j)) for i, j in e}
    for b0, ci in ((0, n0), (n0 - row, n0 + 1)):
        for j in range(r): i0, i1 = b0 + j, b0 + j + 1; ends.append([i1, i0, ci] if (i0, i1) in S else [i0, i1, ci])
    return M(V, np.r_[m.f, np.array(ends)], np.r_[m.uv, np.zeros((2, 2))])


def sheath_knife(L=.15, w=.030):
    """Small sheathed knife lying along X in the strap frame (Z outwards): (sheath, grip, metal fittings)."""
    x = np.linspace(-L * .62, L * .30, 16); hw = np.interp(x, [-L * .62, -L * .52, L * .3], [.002, w * .36, w * .5]); sh = geo.sweep(np.c_[x, 0 * x, 0 * x + .008], geo.rrect(1., .016, .006, 2) * [1, 1], np.array([0, 0, 1.]), scale=np.c_[hw * 2, np.interp(x, [-L * .62, -L * .5, L * .3], [.5, 1, 1])])
    g = np.linspace(L * .33, L * .72, 18); r = .0085 * (1 + .10 * np.sin(g * 900) + .18 * np.sin((g - L * .33) / (L * .39) * PI)); gr = geo.tube(np.c_[g, 0 * g, 0 * g + .009], 1., 9, scale=np.c_[r * 1.15, r * .85]); fit = [geo.rbox(.007, w * 1.25, .017, .003, 1, (1, 3, 1)).xf(t=(L * .315, 0, .009)), geo.rbox(.012, .021, .018, .005, 2, (1, 2, 1)).xf(t=(L * .74, 0, .009)), geo.rbox(.010, w * 1.05, .0185, .003, 1, (1, 3, 1)).xf(t=(L * .24, 0, .008)), geo.rbox(.018, w * .50, .018, .004, 1, (1, 2, 1)).xf(t=(-L * .56, 0, .008))]; return sh, gr, geo.join(fit)


def cape(B, env, cols, name, ytop, ybot, R0=((0, .10, .35, 1.4), (.150, .200, .275, .44)), fan=((0, .2, 1.4), (62, 80, 88)), split=.33, amp=.034, folds=9.0, back=.13, rows=84, half=40, frames=34, shrink=-.04, bend=.35, rag=.030, seed=4, freq=5., side=.012, thick=.0045, zc=.012, sag=.045, sub=1, wedge=.045):
    """Cloak hanging from the shoulders: an elliptical fan with designed folds, relaxed by a cloth simulation. split = drop where the back slit starts (None: whole)."""
    def fn():
        v = np.linspace(0, 1, rows + 1); out = []
        for s in (-1, 1):
            u = np.linspace(0, 1, half + 1) if s > 0 else np.linspace(-1, 0, half + 1); P = np.zeros((rows + 1, half + 1, 3)); zmin = None; ph0 = s if split is not None else 0
            for i, t in enumerate(v):
                drop = (ytop - ybot) * t; y = ytop - drop; tt = np.clip((y - env.A[1]) / env.L, 0, 1); zb = env.p(np.array([PI]), np.array([tt]), .012)[0, 2]; zmin = zb if zmin is None else min(zmin, zb)
                r0 = np.interp(drop, *R0); ph = u * np.radians(np.interp(drop, *fan)); dep = -zmin + .010 + back * sstep(.25, 1.4, drop); a = amp * sstep(.10, .95, drop); w = 1 + a / r0 * (np.cos(u * folds + .4 + ph0) + .45 * np.cos(u * folds * 1.9 + 1.7 * ph0)); gap = 0 if split is None else s * (.004 * sstep(split, split + .03, drop) + wedge * sstep(split + .03, 1.2, drop) * (1 - np.abs(u)) ** 3)
                P[i] = np.c_[r0 * np.sin(ph) * w + gap, np.full_like(u, y) - np.abs(u) ** 2 * sag * (1 - sstep(0, .6, drop)), zc - .02 * sstep(0, .4, drop) - dep * np.cos(ph) * (w * .8 + .2)]
            out.append(sheet_grid(P))
        m = geo.join(out); pin = (m.a['gv'] < .06).astype(float); m = geo.drape(m, cols, pin, frames, shrink, None, 12., bend, 5., gap=.006, friction=8., quality=5); return geo.smooth(m, 2, .4, 0, pin=np.zeros(len(m.v), bool))
    m = cached(name, fn, env.R, ytop, ybot, R0, fan, split, amp, folds, back, rows, half, frames, shrink, bend, zc, sag, wedge); m = geo.subsurf(m, sub) if sub else m; m = geo.clip(m, rags(m, amp=rag, seed=seed, freq=freq, side=side)); m.a = {}; return geo.shell(geo.hem(m), thick, None, 2)


def shawl(cols, name, neck, r0=.085, slope=.36, side=.36, front=.50, back=.60, rows=40, ang=132, frames=70, bend=.5, thick=.006, rag=.010, seed=3, freq=3., gap=.010, open_=.03, cut=None):
    """Shawl pinned at the throat and draped over shoulders and upper arms by a cloth simulation; open at the front below the pin."""
    def fn():
        th = np.linspace(-PI + open_, PI - open_, ang + 1) + PI; s = np.linspace(0, 1, rows + 1); L = side + (back - side) * np.clip(-np.cos(th), 0, 1) ** 2.2 + (front - side) * np.clip(np.cos(th), 0, 1) ** 2.2
        d = s[:, None] * L[None]; k = 1 / np.hypot(1, slope); r = r0 + d * k; P = np.stack([neck[0] + r * np.sin(th) * 1.05, neck[1] - d * k * slope, neck[2] + r * np.cos(th)], -1); m = sheet_grid(P)
        pin = (m.a['gv'] < .05).astype(float); m = geo.drape(m, cols, pin, frames, -.02, None, 10., bend, 9., gap=gap, friction=5., quality=6); return geo.smooth(m, 2, .4, 0, pin=np.zeros(len(m.v), bool))
    m = cached(name, fn, neck, r0, slope, side, front, back, rows, ang, frames, bend, gap, open_, np.concatenate([c.v for c in cols]).sum()); m = geo.subsurf(m, 1); m = geo.clip(m, rags(m, amp=rag, seed=seed, freq=freq, side=.004)); m.a = {}; return geo.shell(geo.hem(m), thick, None, 2)


def blur_w(p, W, s=.045):
    """Gaussian blur of skin weights over neighbouring points."""
    from scipy.spatial import cKDTree
    t = cKDTree(p); d, i = t.query(p, min(48, len(p))); g = np.exp(-(d / s) ** 2); o = (W[i] * g[..., None]).sum(1); return o / o.sum(1, keepdims=True)


CAPEW = {'cloak_c': 4, 'cloak_l': 4, 'cloak_r': 4}
COATW = {'coat_f_l': 2, 'coat_f_r': 2, 'coat_b_l': 2, 'coat_b_r': 2}


def skirt_w(B, fade=.05, spread=.05, thigh=.4, drop=.16, back=None):
    """Skirts and hanging plates: coat chains plus a share of the thigh of that side, so that raised knees push the cloth."""
    def fn(p):
        W = B.chain_w(p, COATW, 'hips', fade, spread); y0 = B.J['hips'][1] + .03; bk = thigh if back is None else back; k = (bk + (thigh - bk) * sstep(-.04, .06, p[:, 2])) * sstep(0, drop, y0 - p[:, 1]) * sstep(.004, .065, np.abs(p[:, 0])); W = W * (1 - k)[:, None]
        for s, g in (('l', 1), ('r', -1)): W[:, B.ix('thigh_' + s)] += k * (p[:, 0] * g > 0)
        return W
    return fn


def slim_thighs(J, m, slim=.2, upto=.55):
    """Draw the upper thighs in towards the bone where a skirt always covers them (keeps raised knees inside the cloth)."""
    if slim:
        for sd, g in (('l', 1), ('r', -1)):
            a, d = J['thigh_' + sd], J['calf_' + sd] - J['thigh_' + sd]; r = m.v - a; t = r @ d / (d @ d); k = slim * sstep(-.20, .02, t) * sstep(upto + .25, upto, t) * sstep(-.005, .02, m.v[:, 0] * g); m.v = m.v - (r - t[:, None] * d) * k[:, None]
    return m


def body_chains(B, cloak=None, coat=None, hair=None, cx=.13, fx=(.10, .09)):
    """Cloth chains with canonical directions; lengths in metres. cloak/coat/hair = (list of lengths[, back coat lengths])."""
    J = B.J; hp, nk = J['hips'], J['neck']; y0 = nk[1] - .05; out = []
    if cloak: out += [R.chain('cloak_c', [0, y0, nk[2] - .105], cloak, 'chest')] + [R.chain(f'cloak_{s}', [cx * k, y0, nk[2] - .100], cloak, 'chest') for s, k in (('l', 1), ('r', -1))]
    if coat:
        for s, k in (('l', 1), ('r', -1)): out += [R.chain(f'coat_f_{s}', [fx[0] * k, hp[1] + .03, hp[2] + .12], coat[0], 'hips'), R.chain(f'coat_b_{s}', [fx[1] * k, hp[1] + .03, hp[2] - .12], coat[1], 'hips')]
    if hair: out.append(R.chain('hair', hair[0], hair[1], 'head'))
    return out


def back_clear(B, b, names=('pack', 'bed'), gap=.02):
    """`back` offset that puts sock_back just outside the worn pack."""
    z = min(p.lo.v[np.abs(p.lo.v[:, 0]) < .2, 2].min() for p in b.parts if p.name.startswith(names) and not p.name.startswith('packstrap')); return B.J['chest'][2] - .125 - (z - gap)


def spaul_w(B, sd, role, cap=(.55, .45)):
    if role in ('cap', 'boss'): return uniform(B, **{f'clavicle_{sd}': cap[0], f'upperarm_{sd}': cap[1]})
    return uniform(B, **{f'clavicle_{sd}': [.22, .10, 0][role], f'upperarm_{sd}': [.78, .90, 1.][role]})


class Outfit:
    """Shared dressing steps: undersuit, torso shell and envelope, boots, hands, belts, placement frames."""
    def __init__(s, B, b, m, shrink=-.10, level=2, off=.004, cache='suit', **kw):
        s.B, s.b, s.m = B, b, m; J = s.J = B.J; s.hp, s.ch, s.nk = J['hips'], J['chest'], J['neck']; q = suit(B, cache, off, level, shrink, **kw); s.st = q.tri(); s.ax = np.abs(s.st.v) * [1, 0, 0] + s.st.v * [0, 1, 1]
        s.ta = limb_t(B, s.ax, 'upperarm_l', 'forearm_l'); s.fa = limb_t(B, s.ax, 'forearm_l', 'hand_l'); s.lt = limb_t(B, s.ax, 'calf_l', 'foot_l'); s.tt = limb_t(B, s.ax, 'thigh_l', 'calf_l'); s.apx = (s.ax - J['upperarm_l']) @ nrm([.95, .30, 0]); s.sole = B.h['v'][:13380, 1].min(); s.boots = []
    def sleeves(s, mat, tris=2600, inner=.035, end=.42, **kw): m = geo.clip(s.st, np.minimum.reduce([s.apx + inner, s.ta + .25, end - s.fa])); return s.b.add('sleeves', geo.hem(m), s.m[mat], tris, **kw)
    def trousers(s, mat, tris=2800, top=-.06, end=.30, slim=0., upto=.55, **kw): return s.b.add('trousers', slim_thighs(s.J, geo.hem(geo.clip(s.st, np.minimum(s.hp[1] + top - s.st.v[:, 1], end - s.lt))), slim, upto), s.m[mat], tris, **kw)
    def leg(s, sd): return geo.clip(s.st, np.minimum(s.st.v[:, 0] * (1 if sd == 'l' else -1) - .005, s.hp[1] - .02 - s.st.v[:, 1]))
    def arm(s, sd): return geo.clip(s.st, np.minimum.reduce([s.apx + .035, s.ta + .25, s.st.v[:, 0] * (1 if sd == 'l' else -1)]))
    def shoes(s, mat, sole, top=.74, tris=1500, **kw):
        for sd in 'lr': up, so = boot(s.B, sd, top=top, sole=s.sole, **kw); s.boots.append(up); s.b.add('boot_' + sd, geo.shell(geo.hem(up), .004, .02), s.m[mat], tris); s.b.add('sole_' + sd, so, s.m[sole], 380)
    def torso(s, off=.013, level=2, smooth=14, hip=-.10, base=None):
        t = s.t = torso_shell(s.B, off, level, smooth, base); v = t.v; s.ap = (np.c_[np.abs(v[:, 0]), v[:, 1:]] - s.J['upperarm_l']) @ nrm([.95, .30, 0]); s.neck_r = np.linalg.norm((v - (s.nk + [0, .0, .012])) * [1, .75, 1], axis=1); s.core = geo.clip(t, np.minimum(-.004 - s.ap, v[:, 1] - (s.hp[1] + hip)))
        s.env = Env(geo.bvh(s.core), [0, s.hp[1] - .1, s.hp[2] - .012], [0, s.nk[1], s.nk[2] - .02], [0, 0, 1.], smooth=(1, 1)); return s
    def ty(s, y): return (y - s.env.A[1]) / s.env.L
    def vest(s, arm=-.010, neck=.088, hip=-.035, crease=.0022, extra=None, seed=3):
        v = s.t.v; f = np.minimum.reduce([arm - s.ap, s.neck_r - neck, v[:, 1] - (s.hp[1] + hip), s.nk[1] + .035 - v[:, 1]]); f = f if extra is None else np.minimum(f, extra(v)); m = geo.hem(geo.clip(s.t, f)); return geo.offset(m, noise3(m.v * [1, 2.2, 1], 20, seed) * crease * sstep(s.ch[1] + .05, s.hp[1], m.v[:, 1]))
    def hands(s, glove, skin, gl=620, fg=1100, full=False, cut=.45, **kw):
        for sd in 'lr':
            sk, g = hand_parts(s.B, sd, full=full, cut=cut, **kw)
            if sk is not None: s.b.add('fingers_' + sd, sk, skin, fg, set='head')
            if glove: s.b.add('glove_' + sd, geo.shell(g, .0022, .008), s.m[glove], gl if not full else gl * 2)
    def skirt_env(s, cols, y, L=.36, slope=.20, convex=.85, rmax=.45, legs=True):
        ls = [geo.bvh(geo.clip(s.st, np.minimum(s.hp[1] + .08 - s.st.v[:, 1], .42 - np.abs(s.st.v[:, 0]))))] if legs else []; e = Env(ls + [geo.bvh(*cols)], [0, y, s.hp[2]], [0, y - L, s.hp[2] + .005], [0, 0, 1.], rmax=rmax, smooth=(1.5, 3), convex=convex).monotone(slope); e.x = -e.x; return e
    def belt(s, cols, y, mat, w=.058, th=.007, off=.004, tilt=(0, 1, .05), tris=420, name='belt', bk=None, p=None, **kw):
        m, pa, N = hull_strap(cols, p if p is not None else [0, y, 0], tilt, w, th, off, step=.010, **kw); s.b.add(name, m, s.m[mat], tris)
        if bk: i = at_angle(pa, N, bk.get('at', [0, 0, 1])); fr = frame_at(pa, N, i); s.b.add(name + '_bk', place(buckle(bk.get('w', .07), bk.get('h', w * 1.18), bk.get('r', .0048), corner=bk.get('corner', .25)), fr[0] + fr[2] * (th * .5 + .003), *fr[1:]), s.m[bk['mat']], bk.get('tris', 300))
        s.bp, s.bN = pa, N; return pa, N
    def hang(s, d, pa=None, N=None, off=.004, drop=0.):
        """Upright placement frame (X across, Y up, Z outwards) and origin on a belt path in direction d."""
        pa, N = (s.bp, s.bN) if pa is None else (pa, N); i = at_angle(pa, N, d); z = nrm(N[i] * [1, 0, 1]); y = np.array([0, 1., 0]); return np.stack([np.cross(y, z), y, z], 1), pa[i] + N[i] * off - [0, drop, 0]
    def finish_head(s, skin, eye, ycut=-.075, budget=None):
        B, b = s.B, s.b; hi, lo, w = head.head_mesh(B.h, ycut=s.nk[1] + ycut); B.head = (hi, lo, w); B.eyes = {sd: head.eye_fit(B.h, sd) for sd in 'lr'}; head.paint_masks(B, hi); lo.a = {'src': lo.a['src']}; b.add('head', hi, skin, lo=lo, w=head.pad(B, w), set='head')
        for sd in 'lr': c, r = B.eyes[sd]; b.add('eye_' + sd, head.eyeball(c, r), eye, 420, w='eye_' + sd, set='head', uv=1.6)
        return next(p for p in b.parts if p.name == 'head').hi
    def result(s, hair, size=2048, hsize=1024, **sock):
        B = s.B; B.setup(R.bone_list(B.h, B.chains, R.sockets(B.h, **sock))); return dict(build=s.b, B=B, bones=B.bones, W=B.weights, focus=s.J['head'] + [0, .05, .1], height=B.height, sets=dict(body=dict(size=size), head=dict(size=hsize)), hair=hair)


def scabbard(L=.80, w=.060, d=.020, curve=None, wraps=9):
    """Leather scabbard hanging along +Y from its throat at the origin; edge towards +Z, face +X. dict(body, fit, wrap)."""
    y = np.linspace(0, L, 44); hw = np.interp(y, [0, L * .72, L * .93, L], [w * .5, w * .44, w * .30, w * .10]); p = np.c_[0 * y, y, 0 * y]; pr = geo.rrect(1., 1., .30, 3); S = np.c_[np.full(44, d) * np.interp(y, [0, L], [1, .72]), hw * 2]
    body = geo.sweep(p, pr, np.array([0, 0, 1.]), scale=np.c_[S[:, 0], S[:, 1]]) if False else geo.sweep(p, pr, np.array([1., 0, 0]), scale=np.c_[S[:, 1], S[:, 0]]); fit = []
    def band(y0, y1, e, n=6): yy = np.linspace(y0, y1, n); h2 = np.interp(yy, y, hw) + e; q = geo.sweep(np.c_[0 * yy, yy, 0 * yy], pr, np.array([1., 0, 0]), scale=np.c_[h2 * 2, np.interp(yy, [0, L], [1, .72]) * d + e * 2]); return q
    fit += [band(-.006, .040, .0035), band(.000, .006, .0055, 3), band(.034, .040, .0055, 3), band(L * .82, L + .004, .0032, 12), band(L * .82, L * .82 + .006, .0055, 3), band(L * .30, L * .30 + .022, .0035)]; fit.append(ring(.012, .0026, 16).xf(R.axis_rot([0, 1, 0], PI / 2), (0, .020, -w * .5 - .012))); fit.append(ring(.012, .0026, 16).xf(R.axis_rot([0, 1, 0], PI / 2), (0, L * .30 + .011, -w * .47 - .012)))
    wr = [band(.055 + i * .0125, .055 + i * .0125 + .010, .0024 + .0004 * (i % 2), 4) for i in range(wraps)]; out = dict(body=body, fit=geo.join(fit), wrap=geo.join(wr))
    if curve is not None:
        for m in out.values(): m.v[:, 2] += curve(m.v[:, 1])
    return out
