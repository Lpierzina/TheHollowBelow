"""Mesh toolkit for garments and armour: numpy meshes in glTF space (Y up, +Z front), Blender only where it is the best tool
(subdivision, cloth simulation, decimation). A mesh keeps duplicated vertices at UV seams; topology ops weld by position."""
import numpy as np
from scipy.spatial import cKDTree
import scipy.sparse as sp


def nrm(v, axis=-1):
    v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=axis, keepdims=True), 1e-12)


def sstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


class M:
    """v (n,3), f (m,3|4), uv (n,2) in metres, a: per-vertex attributes."""
    def __init__(s, v, f, uv=None, **a):
        s.v = np.asarray(v, float); s.f = np.asarray(f, int); s.uv = None if uv is None else np.asarray(uv, float); s.a = {k: np.asarray(x, float) for k, x in a.items()}

    def copy(s): return M(s.v.copy(), s.f.copy(), None if s.uv is None else s.uv.copy(), **{k: x.copy() for k, x in s.a.items()})
    def tri(s):
        if s.f.shape[1] == 3: return s
        f = s.f; t = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]); t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
        r = s.copy(); r.f = t; return r
    def flip(s): r = s.copy(); r.f = r.f[:, ::-1]; return r
    def mir(s):
        """Mirror to the other side (X), keeping winding outward."""
        r = s.flip(); r.v = r.v * [-1, 1, 1]; return r
    def xf(s, R=None, t=(0, 0, 0), k=1.0):
        r = s.copy(); r.v = r.v * k
        if R is not None: r.v = r.v @ np.asarray(R).T
        r.v = r.v + np.asarray(t, float); return r
    def ntri(s): return len(s.f) * (s.f.shape[1] - 2)


def join(ms):
    ms = [m for m in ms if m is not None and len(m.f)]
    if len({m.f.shape[1] for m in ms}) > 1: ms = [m.tri() for m in ms]
    o = np.cumsum([0] + [len(m.v) for m in ms]); keys = set().union(*[m.a.keys() for m in ms])
    a = {k: np.concatenate([m.a.get(k, np.full((len(m.v),) + next(x.a[k].shape[1:] for x in ms if k in x.a), DEFAULT.get(k, 0.))) for m in ms]) for k in keys}
    uv = np.concatenate([m.uv if m.uv is not None else np.zeros((len(m.v), 2)) for m in ms])
    return M(np.concatenate([m.v for m in ms]), np.concatenate([m.f + k for m, k in zip(ms, o)]), uv, **a)


DEFAULT = {'hem': 1.0, 'tone': .5}


def weld(v, tol=1e-6):
    _, first, inv = np.unique(np.round(v / tol).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    return inv.ravel(), first


def vnormals(m):
    w, first = weld(m.v); t = m.tri(); a, b, c = (m.v[t.f[:, i]] for i in range(3)); fn = np.cross(b - a, c - a)
    N = np.zeros((len(first), 3))
    for i in range(3): np.add.at(N, w[t.f[:, i]], fn)
    return nrm(N)[w]


def edges(f):
    k = f.shape[1]; e = np.concatenate([f[:, [i, (i + 1) % k]] for i in range(k)]); return e[e[:, 0] != e[:, 1]]


def adjacency(m):
    """Welded adjacency matrix with row-normalised uniform weights, weld ids and boundary flags."""
    w, first = weld(m.v); e = w[edges(m.f)]; e = e[e[:, 0] != e[:, 1]]; k = len(first)
    A = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (k, k)).tocsr(); B = A + A.T
    bd = np.zeros(k, bool); only = (A - A.T).tocoo(); z = only.data != 0; bd[only.row[z]] = True; bd[only.col[z]] = True
    B.data[:] = 1; d = np.asarray(B.sum(1)).ravel(); return sp.diags(1 / np.maximum(d, 1)) @ B, w, first, bd


def smooth(m, it=10, lam=.5, mu=-.52, pin=None, amount=None):
    """Taubin smoothing (volume preserving when mu<0). pin: bool per vertex kept fixed; amount: per-vertex blend."""
    A, w, first, bd = adjacency(m); x = m.v[first].copy(); x0 = x.copy(); fix = bd.copy() if pin is None else (pin[first] | False)
    for _ in range(it):
        for l in ((lam, mu) if mu else (lam,)):
            d = A @ x - x; d[fix] = 0; x = x + l * d
    if amount is not None: x = x0 + (x - x0) * amount[first][:, None]
    r = m.copy(); r.v = x[w]; return r


def smooth_attr(m, a, it=5, lam=.5):
    A, w, first, _ = adjacency(m); x = np.asarray(a, float)[first]
    for _ in range(it): x = x + lam * (A @ x - x)
    return x[w]


def curvature(m, it=0):
    """Signed mean curvature proxy (>0 convex), in units of 1/edge length, optionally smoothed."""
    A, w, first, bd = adjacency(m); x = m.v[first]; N = vnormals(m)[first]; d = x - A @ x
    B = A.copy(); el = np.sqrt(np.maximum(np.asarray((A @ (x ** 2).sum(1)) - 2 * ((A @ x) * x).sum(1) + (x ** 2).sum(1)), 1e-14))
    c = (d * N).sum(1) / el; c[bd] = 0
    for _ in range(it): c = .5 * c + .5 * (A @ c)
    return c[w]


def offset(m, d):
    r = m.copy(); r.v = m.v + vnormals(m) * (np.asarray(d, float)[..., None] if np.ndim(d) else d); return r


def compact(m):
    u = np.unique(m.f); mp = np.zeros(len(m.v), int); mp[u] = np.arange(len(u))
    return M(m.v[u], mp[m.f], None if m.uv is None else m.uv[u], **{k: x[u] for k, x in m.a.items()})


def select(m, face_mask):
    r = m.copy(); r.f = m.f[face_mask]; return compact(r)


def clip(m, field):
    """Keep the region field > 0, cutting triangles exactly on the iso-line."""
    m = m.tri(); d = np.asarray(field, float).copy(); d[np.abs(d) < 1e-7] = 1e-7; s = d > 0; f = m.f; k = s[f].sum(1)
    keep = f[k == 3]; one = f[k == 1]; two = f[k == 2]; w, _ = weld(m.v); V = [m.v]; UV = [m.uv] if m.uv is not None else None; A = {q: [x] for q, x in m.a.items()}; off = len(m.v)
    def cut(i, j):
        nonlocal off
        # canonical order so both neighbours create identical positions
        sw = w[i] > w[j]; a, b = np.where(sw, j, i), np.where(sw, i, j); t = (d[a] / (d[a] - d[b])); t = np.where(t < .04, 0, np.where(t > .96, 1, t))
        V.append(m.v[a] + (m.v[b] - m.v[a]) * t[:, None])
        if UV is not None: UV.append(m.uv[a] + (m.uv[b] - m.uv[a]) * t[:, None])
        for q, x in m.a.items(): A[q].append(x[a] + (x[b] - x[a]) * (t[:, None] if x.ndim > 1 else t))
        r = np.arange(off, off + len(i)); off += len(i); return r
    out = [keep]
    if len(one):
        r = s[one].argmax(1); g = np.stack([one[np.arange(len(one)), (r + i) % 3] for i in range(3)], 1)
        p, q = cut(g[:, 0], g[:, 1]), cut(g[:, 0], g[:, 2]); out.append(np.stack([g[:, 0], p, q], 1))
    if len(two):
        r = (~s[two]).argmax(1); g = np.stack([two[np.arange(len(two)), (r + i) % 3] for i in range(3)], 1)
        p, q = cut(g[:, 1], g[:, 0]), cut(g[:, 2], g[:, 0]); out += [np.stack([g[:, 1], g[:, 2], q], 1), np.stack([g[:, 1], q, p], 1)]
    r = M(np.concatenate(V), np.concatenate(out), None if UV is None else np.concatenate(UV), **{q: np.concatenate(x) for q, x in A.items()})
    return compact(clean(r))


def clean(m, tol=1e-5):
    """Drop collapsed and zero-area triangles (Blender's decimator can spin forever on them)."""
    m = m.tri().copy(); w, first = weld(m.v, tol); m.v = m.v[first][w]; f = w[m.f]; q = m.v[m.f]; ar = np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1)
    m.f = m.f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2]) & (ar > 1e-11)]; return m


def boundary_loops(m):
    """Ordered welded boundary loops as lists of vertex indices (following face orientation)."""
    w, first = weld(m.v); e = w[edges(m.f)]; k = len(first); key = e[:, 0] * k + e[:, 1]; rev = e[:, 1] * k + e[:, 0]
    b = e[~np.isin(key, rev)]; nx = {}
    for i, j in b: nx.setdefault(int(i), []).append(int(j))
    loops = []
    while nx:
        s = next(iter(nx)); lp = [s]; c = s
        while c in nx:
            t = nx[c].pop()
            if not nx[c]: del nx[c]
            if t == s: break
            lp.append(t); c = t
        if len(lp) > 2: loops.append([int(first[i]) for i in lp])
    return loops


def hem(m, skip=None):
    """Distance to the nearest garment edge, plus arc length along that edge (for stitches). skip(points)->bool ignores hidden edges."""
    P, S = [], []; s0 = 0.
    for lp in boundary_loops(m):
        p = m.v[lp]
        if skip is not None and np.mean(skip(p)) > .5: continue
        q = np.concatenate([p, p[:1]]); L = np.linalg.norm(np.diff(q, axis=0), axis=1); n = np.maximum((L / .002).astype(int), 1)
        for i in range(len(p)):
            t = np.arange(n[i])[:, None] / n[i]; P.append(q[i] + (q[i + 1] - q[i]) * t); S.append(s0 + L[i] * t[:, 0]); s0 += L[i]
    r = m.copy()
    if not P: r.a['hem'] = np.ones(len(m.v)); r.a['hems'] = np.zeros(len(m.v)); return r
    d, i = cKDTree(np.concatenate(P)).query(m.v); r.a['hem'] = d; r.a['hems'] = np.concatenate(S)[i]; return r


def shell(m, thick, inner=None, seg=3, outer=True):
    """Give a sheet thickness: outer face, rounded rim and an inner face (full if inner is None, else only a band `inner` metres wide)."""
    N = vnormals(m); w, first = weld(m.v); th = np.broadcast_to(np.asarray(thick, float), (len(m.v),)); parts = [m] if outer else []
    rimv, rimf, rimuv, ra = [], [], [], {k: [] for k in m.a}; off = 0
    for lp in boundary_loops(m):
        lp = np.array(lp); p = m.v[lp]; nx, pv = np.roll(p, -1, 0), np.roll(p, 1, 0); t = nrm(nx - pv); nn = N[lp]; b = nrm(np.cross(t, nn)); k = len(lp); h = th[lp][:, None] / 2
        L = np.r_[0, np.cumsum(np.linalg.norm(nx - p, axis=1))]
        ang = np.linspace(np.pi / 2, -np.pi / 2, seg + 2)
        for a in ang:
            q = p - nn * h + (b * np.cos(a) * .9 + nn * np.sin(a)) * h; q = np.concatenate([q, q[:1]]); rimv.append(q); u = (np.pi / 2 - a) * h.mean(); rimuv.append(np.stack([L, np.full(k + 1, u)], 1))
            for x in m.a: rr = m.a[x][lp]; ra[x].append(np.concatenate([rr, rr[:1]]) * (0 if x == 'hem' else 1))
        g = np.arange((seg + 2) * (k + 1)).reshape(seg + 2, k + 1) + off; off += g.size
        rimf.append(np.stack([g[:-1, :-1], g[1:, :-1], g[1:, 1:], g[:-1, 1:]], -1).reshape(-1, 4))
    if rimv:
        uv0 = np.concatenate(rimuv); base = (m.uv.max(0) if m.uv is not None else np.zeros(2)); parts.append(M(np.concatenate(rimv), np.concatenate(rimf), uv0 + [0, base[1] + .02], **{x: np.concatenate(y) for x, y in ra.items()}))
    i = m.copy(); i.v = m.v - N * th[:, None]; i = i.flip()
    if i.uv is not None: i.uv = i.uv + [i.uv[:, 0].max() - i.uv[:, 0].min() + .02, 0]
    if inner is None: parts.append(i)
    elif inner > 0:
        h = i.a['hem'] if 'hem' in i.a else hem(m).a['hem']; parts.append(clip(i, inner - h))
    return join(parts)


def grid(nu, nv, closed=False):
    """Quad faces of an (nu+1) x (nv+1) vertex grid indexed [j*(nu+1)+i]; faces point along du x dv."""
    i, j = np.meshgrid(np.arange(nu), np.arange(nv)); a = (j * (nu + 1) + i).ravel(); return np.stack([a, a + 1, a + nu + 2, a + nu + 1], 1)


def surf(fn, nu, nv, u=(0, 1), v=(0, 1), flip=False, metric=True, **attrs):
    """Parametric patch: fn(u, v) -> (n,3). UVs are arc-length metres."""
    U, V = np.meshgrid(np.linspace(*u, nu + 1), np.linspace(*v, nv + 1)); p = np.asarray(fn(U.ravel(), V.ravel())); f = grid(nu, nv)
    P = p.reshape(nv + 1, nu + 1, 3); du = np.linalg.norm(np.diff(P, axis=1), axis=2).mean(0); dv = np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1)
    uu, vv = np.meshgrid(np.r_[0, np.cumsum(du)], np.r_[0, np.cumsum(dv)]); r = M(p, f, np.stack([uu.ravel(), vv.ravel()], 1), **attrs)
    return r.flip() if flip else r


def resample(p, n=None, step=None, closed=False):
    p = np.asarray(p, float); q = np.concatenate([p, p[:1]]) if closed else p
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    n = n or max(int(round(s[-1] / step)), 2); t = np.linspace(0, s[-1], n + 1 if closed else n)
    return np.stack([np.interp(t, s, q[:, i]) for i in range(q.shape[1])], 1)[:-1 if closed else None]


def spline(p, n, closed=False):
    from scipy.interpolate import CubicSpline
    p = np.asarray(p, float); q = np.concatenate([p, p[:1]]) if closed else p; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1) ** .5)]
    t = np.linspace(0, s[-1], n + (0 if closed else 0), endpoint=not closed); return CubicSpline(s, q, bc_type='periodic' if closed else 'natural')(t)


def smooth_path(p, it=10, closed=False):
    p = np.asarray(p, float).copy()
    for _ in range(it):
        q = .25 * np.roll(p, 1, 0) + .5 * p + .25 * np.roll(p, -1, 0)
        if not closed: q[0], q[-1] = p[0], p[-1]
        p = q
    return p


def sweep(path, prof, normal, closed=False, caps=True, scale=None):
    """Sweep a closed 2D profile [(side, up)] along a path; `up` follows `normal` (n,3). prof runs counter-clockwise seen from the path end.
    UV: u along the path, v around the profile (metres)."""
    path = np.asarray(path, float); prof = np.asarray(prof, float); n = len(path); k = len(prof)
    T = nrm(np.roll(path, -1, 0) - np.roll(path, 1, 0)) if closed else nrm(np.gradient(path, axis=0)); N = np.broadcast_to(np.asarray(normal, float), path.shape); N = nrm(N - T * (N * T).sum(1, keepdims=True)); B = np.cross(N, T)
    sc = np.ones((n, 2)) if scale is None else np.asarray(scale, float).reshape(n, -1) * np.ones((n, 2))
    pr = np.concatenate([prof, prof[:1]]); P = path[:, None] + B[:, None] * (pr[None, :, :1] * sc[:, None, :1]) + N[:, None] * (pr[None, :, 1:] * sc[:, None, 1:])
    if closed: P = np.concatenate([P, P[:1]])
    m = len(P); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P.mean(1), axis=0), axis=1))]; pv = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pr, axis=0), axis=1))]
    uv = np.stack(np.broadcast_arrays(s[:, None], pv[None]), -1).reshape(-1, 2)
    f = grid(k, m - 1); out = [M(P.reshape(-1, 3), f, uv)]
    if caps and not closed:
        for e, fl in ((0, True), (-1, False)):
            q = P[e][:-1]; c = q.mean(0); vv = np.concatenate([q, c[None]]); ff = np.array([[i, (i + 1) % k, k] for i in range(k)]); cu = np.concatenate([prof, prof.mean(0)[None]]) + [s[-1] + .05, .05 + (0 if fl else .1)]
            out.append(M(vv, ff[:, ::-1] if fl else ff, cu))
    r = join(out); a, b, c = r.tri().v[r.tri().f[:len(f)]].transpose(1, 0, 2)
    return r


def rrect(w, h, r, seg=2):
    """Rounded rectangle profile, counter-clockwise, centred."""
    out = []; r = min(r, w / 2 - 1e-5, h / 2 - 1e-5)
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for a in np.linspace(a0, a0 + 90, seg + 1): out.append((cx + r * np.cos(np.radians(a)), cy + r * np.sin(np.radians(a))))
    return np.array(out)


def circle(r, k=8): a = np.arange(k) * 2 * np.pi / k; return np.stack([r * np.cos(a), r * np.sin(a)], 1)


def tube(path, r, k=8, closed=False, scale=None, caps=True):
    path = np.asarray(path, float); T = nrm(np.gradient(path, axis=0)); N = np.zeros_like(path); u = np.array([0, 1., 0]) if abs(T[0, 1]) < .9 else np.array([1., 0, 0]); u = nrm(u - T[0] * (u @ T[0]))
    for i in range(len(path)): u = nrm(u - T[i] * (u @ T[i])); N[i] = u
    return sweep(path, circle(r, k), N, closed, caps, scale)


def rope(path, r, strands=3, pitch=.03, k=6, closed=False):
    """Twisted rope: helical strands around the path."""
    path = np.asarray(path, float); T = nrm(np.roll(path, -1, 0) - np.roll(path, 1, 0)) if closed else nrm(np.gradient(path, axis=0)); u = np.array([0, 1., 0]) if abs(T[0, 1]) < .9 else np.array([1., 0, 0]); out = []
    N = np.zeros_like(path)
    for i in range(len(path)): u = nrm(u - T[i] * (u @ T[i])); N[i] = u
    B = np.cross(T, N); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    tot = L[-1] + (np.linalg.norm(path[0] - path[-1]) if closed else 0); turns = round(tot / pitch / strands) if closed else tot / pitch / strands
    for q in range(strands):
        a = L / tot * turns * 2 * np.pi + q * 2 * np.pi / strands; c = path + (N * np.cos(a)[:, None] + B * np.sin(a)[:, None]) * r * .52
        out.append(sweep(c, circle(r * .56, k), nrm(c - path), closed))
    return join(out)


def lathe(prof, k=16, axis_uv=True, arc=2 * np.pi):
    """Revolve [(radius, y)] (bottom to top gives outward normals) around +Y."""
    prof = np.asarray(prof, float); a = np.linspace(0, arc, k + 1); P = np.stack([prof[:, None, 0] * np.sin(a), np.broadcast_to(prof[:, None, 1], (len(prof), k + 1)), prof[:, None, 0] * np.cos(a)], -1)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))]; uv = np.stack(np.broadcast_arrays(a[None] * max(prof[:, 0].max(), 1e-4) * .8, s[:, None]), -1).reshape(-1, 2)
    m = M(P.reshape(-1, 3), grid(k, len(prof) - 1), uv).tri(); a, b, c = (m.v[m.f[:, i]] for i in range(3)); return M(m.v, m.f[np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-12], m.uv)


def round_profile(pts, r=.003, seg=2):
    """Bevel the corners of an open 2D polyline (for lathes and plate sections)."""
    pts = np.asarray(pts, float); out = [pts[0]]
    for a, b, c in zip(pts[:-2], pts[1:-1], pts[2:]):
        la, lc = np.linalg.norm(a - b), np.linalg.norm(c - b); q = min(r, la * .45, lc * .45); p0, p1 = b + (a - b) / max(la, 1e-9) * q, b + (c - b) / max(lc, 1e-9) * q
        for t in np.linspace(0, 1, seg + 1): out.append((1 - t) ** 2 * p0 + 2 * t * (1 - t) * b + t * t * p1)
    out.append(pts[-1]); return np.array(out)


def rbox(sx, sy, sz, r=.01, seg=2, n=(4, 4, 4), bulge=0.0):
    """Rounded box centred at the origin with subdivided faces; bulge inflates faces like a stuffed bag."""
    out = []; S = np.array([sx, sy, sz]) / 2; r = min(r, S.min() * .95)
    def coords(h, k): inner = np.linspace(-(h - r), h - r, k + 1); a = np.linspace(0, 1, seg + 1)[:-1]; e = (h - r) + r * np.sin((1 - a) * np.pi / 4 * 1.0) / np.sin(np.pi / 4); return np.r_[-e, inner, e[::-1]]
    for ax in range(3):
        for sg in (1, -1):
            u, v = (ax + 1) % 3, (ax + 2) % 3; cu, cv = coords(S[u], n[u]), coords(S[v], n[v]); U, V = np.meshgrid(cu, cv); p = np.zeros(U.shape + (3,)); p[..., u] = U; p[..., v] = V; p[..., ax] = S[ax] * sg
            q = p.reshape(-1, 3); core = np.clip(q, -(S - r), S - r); q = core + nrm(q - core) * r
            f = grid(len(cu) - 1, len(cv) - 1); out.append(M(q, f if sg > 0 else f[:, ::-1], np.stack([U.ravel() + ax * .7, V.ravel() + (sg + 1) * .4], 1)))
    m = join(out)
    if bulge: x = m.v / S; m.v = m.v * (1 + bulge * ((1 - x[:, [1]] ** 2) * [1, 0, 1]) * (1 - np.abs(x[:, [2, 1, 0]]) ** 3 * .5))
    return m


def bvh(*ms):
    from mathutils.bvhtree import BVHTree
    m = join([x.tri() for x in ms]); return BVHTree.FromPolygons(m.v.tolist(), m.f.tolist())


def project(p, tree, d, maxd=1.0, offset=0.0, default=None):
    """Ray cast points along directions d (n,3 or 3,), returns hit points (+offset along the hit normal) and normals."""
    p = np.asarray(p, float); d = np.broadcast_to(np.asarray(d, float), p.shape); out, N = p.copy() if default is None else np.array(default, float), np.zeros_like(p); ok = np.zeros(len(p), bool)
    for i, (a, b) in enumerate(zip(p.tolist(), d.tolist())):
        h = tree.ray_cast(a, b, maxd)
        if h[0] is not None: out[i] = h[0]; N[i] = h[1]; ok[i] = True
    N[(N * d).sum(1) > 0] *= -1
    return out + N * offset, N, ok


def nearest(p, tree):
    q, N = np.zeros((len(p), 3)), np.zeros((len(p), 3))
    for i, a in enumerate(np.asarray(p, float).tolist()):
        h = tree.find_nearest(a); q[i] = h[0]; N[i] = h[1]
    return q, N


def push_out(m, tree, gap=.003, it=1, amount=1.0):
    """Move vertices so they stay at least `gap` outside a closed surface."""
    r = m.copy(); w, first = weld(r.v)
    for _ in range(it):
        x = r.v[first]; q, N = nearest(x, tree); d = ((x - q) * N).sum(1); mv = np.clip(gap - d, 0, .08); x = x + N * mv[:, None] * amount; r.v = x[w]
    return r


def section_hull(ms, point, normal, up=None, concave=0.0, off=.004, step=.012, region=None):
    """Taut strap path: convex hull of the cross-section of meshes with a plane. Returns closed path (n,3) and outward normals."""
    from scipy.spatial import ConvexHull
    normal = nrm(normal); point = np.asarray(point, float); P = []
    for m in ms:
        t = m.tri(); d = (t.v - point) @ normal; f = t.f
        for i in range(3):
            a, b = f[:, i], f[:, (i + 1) % 3]; c = d[a] * d[b] < 0; a, b = a[c], b[c]; s = d[a] / (d[a] - d[b]); P.append(t.v[a] + (t.v[b] - t.v[a]) * s[:, None])
    P = np.concatenate(P)
    if region is not None: P = P[region(P)]
    x = nrm(np.cross(normal, [0, 0, 1.])) if abs(normal[2]) < .9 else np.array([1., 0, 0]); y = np.cross(normal, x)
    q = np.stack([(P - point) @ x, (P - point) @ y], 1); h = q[ConvexHull(q).vertices]; h = resample(h, step=step, closed=True)
    if concave:  # let the strap sink towards the body where it bridges a concavity
        tr = cKDTree(q); dd, ii = tr.query(h); h = h + (q[ii] - h) * concave
    h = smooth_path(h, 4, True); t = nrm(np.roll(h, -1, 0) - np.roll(h, 1, 0)); n2 = np.stack([t[:, 1], -t[:, 0]], 1); h = h + n2 * off
    return point + h[:, :1] * x + h[:, 1:] * y, n2[:, :1] * x + n2[:, 1:] * y


# --- Blender backed operations ------------------------------------------------------------------------------------------
def to_object(m, name='tmp', welded=True, attrs=True, uv=True):
    import blk
    if welded:
        w, first = weld(m.v); f = w[m.f]
        luv = m.uv[m.f].reshape(-1, 2) if (uv and m.uv is not None) else None
        return blk.mesh_object(name, m.v[first], f, luv, attrs={k: x[first] for k, x in m.a.items()} if attrs else None)
    return blk.mesh_object(name, m.v, m.f, m.uv[m.f].reshape(-1, 2) if (uv and m.uv is not None) else None, attrs=m.a if attrs else None)


def from_object(ob, evaluated=False, tri=False):
    """Read back a mesh object, splitting vertices at UV seams."""
    import bpy
    if evaluated: ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh()
    else: me = ob.data
    n = len(me.vertices); co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3).astype(float); v = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)
    nl = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_total', nl); li = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li)
    if tri or len(set(nl.tolist())) > 1:
        me.calc_loop_triangles(); L = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', L); L = L.reshape(-1, 3)
    else: L = np.arange(len(li)).reshape(-1, nl[0])
    at = {}
    for a in me.attributes:
        if a.domain == 'POINT' and a.data_type in ('FLOAT', 'FLOAT_VECTOR') and not a.name.startswith('.') and a.name != 'position':
            k = 1 if a.data_type == 'FLOAT' else 3; x = np.empty(n * k, np.float32); a.data.foreach_get('value' if k == 1 else 'vector', x); at[a.name] = x if k == 1 else x.reshape(-1, 3)
    if len(me.uv_layers):
        uv = np.empty(len(li) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2).astype(float)
        key = np.concatenate([li[:, None], np.round(uv * 1e5).astype(np.int64)], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        r = M(v[li[first]], inv.ravel()[L], uv[first], **{k: x[li[first]] for k, x in at.items()})
    else: r = M(v, li[L], None, **at)
    if evaluated: ev.to_mesh_clear()
    return r


def drop(ob):
    import bpy
    me = ob.data; bpy.data.objects.remove(ob); 
    if me.users == 0: bpy.data.meshes.remove(me)


def subsurf(m, level=1, simple=False):
    ob = to_object(m); s = ob.modifiers.new('s', 'SUBSURF'); s.levels = level; s.subdivision_type = 'SIMPLE' if simple else 'CATMULL_CLARK'; r = from_object(ob, True); drop(ob); return r


def decimate(m, tris, keep=None):
    """Quadric edge collapse to about `tris` triangles; keep = per-vertex 0..1 importance."""
    m = compact(clean(m))
    if len(m.f) <= tris: return m
    ob = to_object(m); d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = tris / len(m.f); d.use_collapse_triangulate = True
    if keep is not None:
        _, first = weld(m.v); g = ob.vertex_groups.new(name='k')
        for i, x in enumerate(np.asarray(keep)[first]): g.add([i], float(1 - x), 'REPLACE')
        d.vertex_group = 'k'; d.vertex_group_factor = 1.0
    r = from_object(ob, True, True); drop(ob); return r


def drape(m, colliders=(), pin=None, frames=35, shrink=-.10, shrink_mask=None, stiff=15., bend=.05, gravity=6., gap=.004, mass=.3, quality=5, self_col=False,
          friction=15., damping=2., pressure=None, wind=None, thickness=.003, sew=None):
    """Cloth simulation that turns a smooth shell into fabric with real folds. shrink < 0 adds surplus fabric."""
    import bpy
    sc = bpy.context.scene; tmp = []
    for c in colliders:
        o = to_object(c, 'col', attrs=False, uv=False); o.modifiers.new('c', 'COLLISION'); s = o.collision; s.thickness_outer = thickness; s.cloth_friction = friction; s.damping = .8; s.use_culling = True; tmp.append(o)
    ob = to_object(m, 'cloth'); w, first = weld(m.v); md = ob.modifiers.new('cl', 'CLOTH'); s = md.settings
    s.quality = quality; s.mass = mass; s.tension_stiffness = s.compression_stiffness = stiff; s.shear_stiffness = stiff / 3; s.bending_stiffness = bend; s.air_damping = damping; s.tension_damping = s.compression_damping = 5
    if shrink_mask is not None:
        g = ob.vertex_groups.new(name='shr'); x = np.asarray(shrink_mask)[first]
        for i, a in enumerate(x):
            if a > 0: g.add([i], float(a), 'REPLACE')
        s.vertex_group_shrink = 'shr'; s.shrink_min = 0; s.shrink_max = shrink
    else: s.shrink_min = shrink
    if pin is not None:
        g = ob.vertex_groups.new(name='pin'); x = np.asarray(pin, float)[first]
        for i in np.nonzero(x > 0)[0]: g.add([int(i)], float(x[i]), 'REPLACE')
        s.vertex_group_mass = 'pin'
    if pressure is not None: s.use_pressure = True; s.uniform_pressure_force = pressure
    cs = md.collision_settings; cs.distance_min = gap; cs.collision_quality = 2; cs.use_self_collision = self_col; cs.self_distance_min = .004; cs.use_collision = bool(colliders)
    sc.gravity = (0, 0, -gravity); md.point_cache.frame_start = 1; md.point_cache.frame_end = frames
    if wind:
        bpy.ops.object.effector_add(type='WIND'); wd = bpy.context.object; wd.field.strength = wind[0]; wd.rotation_euler = wind[1]; tmp.append(wd)
    for f in range(1, frames + 1): sc.frame_set(f)
    r = from_object(ob, True); r.uv = None; e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); co = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    x = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1); out = m.copy(); out.v = x[w].astype(float)
    for o in tmp + [ob]:
        if o.type == 'MESH': drop(o)
        else: bpy.data.objects.remove(o)
    sc.frame_set(1); return out


def fuse(ms, voxel=.0035, it=3):
    """Voxel union of overlapping closed shapes: one continuous skin with soft creases instead of intersections. UVs are zero (use autouv on the low)."""
    ob = to_object(join([M(m.v, m.f, np.zeros((len(m.v), 2))).tri() for m in ms]), 'fuse', uv=False, attrs=False); d = ob.modifiers.new('r', 'REMESH'); d.mode = 'VOXEL'; d.voxel_size = voxel; r = from_object(ob, True); drop(ob); r.a = {}; r.uv = np.zeros((len(r.v), 2)); r = r.tri(); return smooth(r, it, .5, -.45) if it else r


def autouv(m, angle=60, margin=0.):
    """Angle-based automatic charts for organic closed shapes."""
    import bpy
    ob = to_object(m, 'uv', attrs=False); bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=np.radians(angle), island_margin=margin); bpy.ops.object.mode_set(mode='OBJECT'); r = from_object(ob, False, True); drop(ob); return r
