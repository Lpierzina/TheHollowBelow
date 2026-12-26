"""From sculpt to game asset: high-res surface, fur-lock relief, retopology, UVs, weights, texture baking, GLB."""
import time
import numpy as np
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from sculpt import F, Noise3, smoothstep, lerp, unit
import meshops

T0 = time.time()


def log(*a):
    print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)


def normalize(a):
    return a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-9)


def dot(a, b):
    return np.einsum('...i,...i->...', a, b)


def mesh_normals(v, f):
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    n = np.zeros_like(v)
    for i in range(3):
        for k in range(3):
            n[:, k] += np.bincount(f[:, i], fn[:, k], len(v)).astype(v.dtype)
    return normalize(n)


def edges_of(f):
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    return np.unique(np.sort(e, 1), axis=0)


def smooth_attr(a, f, it, lam=0.5):
    from scipy.sparse import coo_matrix
    e = edges_of(f)
    n = len(a)
    A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr()
    dg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
    s = a.shape
    a = a.reshape(n, -1)
    for _ in range(it):
        a = a * (1 - lam) + (A @ a) / dg[:, None] * lam
    return a.reshape(s)


class Field:
    """Body grid with an optional finer grid for the head, blended at the box border."""

    def __init__(self, body, head=None):
        self.body, self.head = body, head
        if head is not None:
            m = 6 * head.h
            self.lo, self.hi = head.lo + m, head.lo + (np.array(head.d.shape) - 1) * head.h - m
            self.lo[0] = -1
        o = ndi.zoom((body.d < 0).astype(F), 0.5, order=1)
        o = np.concatenate([o[:0:-1], o], 0)
        self.ohalf = (o.shape[0] - 1) / 2
        self.occ = [(s, ndi.gaussian_filter(o, s / (2 * body.h))) for s in (0.008, 0.020, 0.050)]

    def _w(self, P):
        q = np.abs(P) if False else np.stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]], 1)
        d = np.minimum(q - self.lo, self.hi - q).min(1)
        return np.clip(d / 0.01, 0, 1).astype(F)

    def sample(self, P):
        d = self.body.sample(P)
        if self.head is not None:
            w = self._w(P)
            i = np.nonzero(w > 0)[0]
            d[i] = lerp(d[i], self.head.sample(P[i]), w[i])
        return d

    def normal(self, P):
        g = self.body.grad(P, self.body.h * 1.5)
        if self.head is not None:
            w = self._w(P)
            i = np.nonzero(w > 0)[0]
            g[i] = lerp(g[i], self.head.grad(P[i], self.head.h * 1.2), w[i][:, None])
        return normalize(g)

    def project(self, P, it=3, clamp=0.006):
        P = np.array(P, F)
        for _ in range(it):
            n = self.normal(P)
            P -= n * np.clip(self.sample(P), -clamp, clamp)[:, None]
        return P

    def ao(self, P, N):
        """Cheap multi-scale ambient occlusion from blurred occupancy."""
        a = np.zeros(len(P), F)
        for s, o in self.occ:
            q = P + N * s * 0.9
            c = np.stack([q[:, 0] / (2 * self.body.h) + self.ohalf, (q[:, 1] - self.body.lo[1]) / (2 * self.body.h), (q[:, 2] - self.body.lo[2]) / (2 * self.body.h)])
            a += np.clip((ndi.map_coordinates(o, c, order=1, mode='nearest') - 0.16) * 1.7, 0, 1)
        return np.clip(1 - a / 3 * 1.25, 0.05, 1)


def highres(sc, box, h, head_box=None, hh=0.0012, sm=0.7):
    g = sc.grid(*box, h).smooth(sm)
    hg = sc.grid(*head_box, hh).smooth(0.6) if head_box else None
    fld = Field(g, hg)
    if hg is not None:
        v, f, shp = sc.mesh_adaptive(np.asarray(box[0]), np.asarray(box[1]), h, head_box[0], head_box[1], hh * 1.05)
        log('adaptive grid', shp)
    else:
        v, f = g.mesh()
    # keep the main shell and drop floating crumbs
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    e = edges_of(f)
    n, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(v), len(v))), directed=False)
    if n > 1:
        keep = lab == np.bincount(lab).argmax()
        f = f[keep[f].all(1)]
        m = np.cumsum(keep) - 1
        v, f = v[keep], m[f]
    return fld, v, f.astype(np.int32)


# ------------------------------------------------------------------ fur locks

class Locks:
    """Overlapping pointed fur locks scattered over the skin, combed along the flow field."""

    def __init__(self, P, N, D, L, aspect=3.4, cover=1.0, seed=1):
        """P, N, D, L: dense surface samples with normal, comb direction and lock length."""
        r = np.random.default_rng(seed)
        W = L / aspect
        # thin the samples to roughly one root per (0.75 W)^2, by random dart priority
        area_per = np.maximum((0.72 * W) ** 2 / cover, 1e-9)
        tree = cKDTree(P)
        dens = 1 / np.maximum(np.pi * tree.query(P, k=8, workers=2)[0][:, 7] ** 2 / 7.5, 1e-9)
        pick = r.random(len(P)) < 1 / np.maximum(area_per * dens, 1)
        self.c, self.n = P[pick], N[pick]
        n = len(self.c)
        d = D[pick]
        d = normalize(d - self.n * dot(d, self.n)[:, None] + 1e-6)
        s = np.cross(self.n, d)
        a = r.normal(0, 0.20, n)
        self.d = (d * np.cos(a)[:, None] + s * np.sin(a)[:, None]).astype(F)
        self.s = np.cross(self.n, self.d).astype(F)
        self.L = (L[pick] * r.uniform(0.7, 1.25, n)).astype(F)
        self.W = (W[pick] * r.uniform(0.75, 1.25, n)).astype(F)
        self.tone = r.normal(0, 1, n).astype(F)
        self.pri = r.uniform(0, 0.22, n).astype(F)
        self.curl = r.normal(0, 0.28, n).astype(F)
        self.tree = cKDTree(self.c)
        log('locks', n)

    def __call__(self, P, D, L, k=12):
        """Returns height 0..1, tone, tipness along the winning lock."""
        out = np.zeros((len(P), 3), F)
        for a in range(0, len(P), 400000):
            sl = slice(a, a + 400000)
            p = P[sl]
            _, idx = self.tree.query(p - D[sl] * (L[sl] * 0.42)[:, None], k=k, workers=2)
            best = np.full(len(p), F(0.0))
            tone = np.zeros(len(p), F)
            tip = np.zeros(len(p), F)
            for j in range(k):
                i = idx[:, j]
                q = p - self.c[i]
                u = dot(q, self.d[i]) / self.L[i]
                v = dot(q, self.s[i]) / self.W[i] - self.curl[i] * u * u
                uu = np.clip(u, 0, 1)
                w = 1.35 * np.sqrt(np.minimum(uu * 3.2, 1)) * (1 - uu) ** 0.62
                e = 1 - np.square(v / np.maximum(w, 1e-3))
                ok = (u > 0) & (u < 1) & (e > 0)
                hgt = np.where(ok, (0.16 + 0.62 * uu + self.pri[i]) * (0.45 + 0.55 * np.sqrt(np.maximum(e, 0))), 0)
                m = hgt > best
                best = np.where(m, hgt, best)
                tone = np.where(m, self.tone[i], tone)
                tip = np.where(m, uu, tip)
            out[sl] = np.stack([best, tone, tip], 1)
        return out


def strands(noise, P, D, cell, length, n=9):
    """Line-integral convolution of volume noise along the comb direction: fine hair streaks, ~unit variance."""
    a = np.zeros(len(P), F)
    w = 0
    length = np.asarray(length, F)
    length = length[:, None] if length.ndim else length
    for i in range(n):
        t = i / (n - 1)
        k = 1 - 0.6 * t
        a += k * noise(P - D * F((t - 0.35) * length), cell)
        w += k * k
    return a / np.sqrt(w) * 1.6


# ------------------------------------------------------------------ mesh parts

class Part:
    """A piece of the final mesh. pc: per-corner painter coordinates (metres) for authored strips."""

    def __init__(self, name, v, f, painter, chart=None, cut=None, density=1.0, J=None, Wt=None, fur=None, comb=None, pc=None, n=None, mat='gear', authored=False, field=None):
        self.name, self.v, self.f = name, np.asarray(v, F), np.asarray(f, np.int32)
        nf = len(self.f)
        self.painter = painter
        self.chart = np.zeros(nf, int) if chart is None else np.asarray(chart)
        self.cut = np.zeros(nf) if cut is None else cut
        self.density = density
        self.J, self.W, self.fur, self.comb = J, Wt, fur, comb
        self.pc = np.zeros((nf, 3, 2)) if pc is None else pc
        self.n = mesh_normals(self.v, self.f) if n is None else n
        self.mat, self.authored, self.field = mat, authored, field


def assign(part, sk, bones):
    """Rigid or blended binding by {bone: weight}."""
    items = sorted(bones.items(), key=lambda q: -q[1])[:4]
    n = len(part.v)
    part.J = np.zeros((n, 4), np.uint8)
    part.W = np.zeros((n, 4), F)
    s = sum(w for _, w in items)
    for i, (b, w) in enumerate(items):
        part.J[:, i] = sk.index(b)
        part.W[:, i] = w / s
    return part


def skin_weights(sc, sk, P, f, sharp=0.013, smooth=4):
    """Bone weights, fur length and comb direction from the primitives that own each vertex."""
    pr, I = sc.influences(P, sharp)
    nb = len(sk.names)
    M = np.zeros((len(P), nb), F)
    side = np.where(P[:, 0] >= 0, 'l', 'r')
    left = P[:, 0] >= 0
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
    fur = np.zeros(len(P), F)
    comb = np.zeros((len(P), 3), F)

    def bone(n, w, mask):
        M[mask, sk.index(n)] += w[mask]
    for j, p in enumerate(pr):
        w = I[:, j]
        if w.max() < 1e-4:
            continue
        fur += w * p.fur
        comb += w[:, None] * normalize(p.flow(x, y, z))
        ts = np.array([t for _, t in p.bones])
        t = p.param(x, y, z) if len(ts) > 1 else np.zeros(len(P), F)
        for i, (b, tb) in enumerate(p.bones):
            q = np.zeros(len(ts))
            q[i] = 1
            bw = w * (np.interp(t, ts, q) if len(ts) > 1 else 1)
            if b.endswith('_x'):
                bone(b[:-2] + '_l', bw, left)
                bone(b[:-2] + '_r', bw, ~left)
            else:
                bone(b, bw, np.ones(len(P), bool))
    comb[~left, 0] *= -1
    M = smooth_attr(M, f, smooth)
    J = np.argsort(-M, 1)[:, :4]
    W = np.take_along_axis(M, J, 1)
    W[W < 0.02] = 0
    W /= W.sum(1, keepdims=True)
    J[W == 0] = 0
    return J.astype(np.uint8), W.astype(F), fur, normalize(comb), M


def quant_weights(W):
    q = np.round(W * 255).astype(int)
    q[np.arange(len(q)), q.argmax(1)] += 255 - q.sum(1)
    return q.astype(np.uint8)


# ------------------------------------------------------------------ baking

def raster(uv, size):
    """Texel coverage: returns flat texel index, face index and barycentrics (conservative by half a texel)."""
    T, FA, B = [], [], []
    q = uv * size - 0.5
    for i in range(len(uv)):
        a, b, c = q[i]
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c) - 0.6).astype(int)
        x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c) + 0.6).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, size - 1), min(y1, size - 1)
        if x1 < x0 or y1 < y0:
            continue
        det = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(det) < 1e-9:
            continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        X, Y = X.ravel(), Y.ravel()
        w1 = ((X - a[0]) * (c[1] - a[1]) - (Y - a[1]) * (c[0] - a[0])) / det
        w2 = ((b[0] - a[0]) * (Y - a[1]) - (b[1] - a[1]) * (X - a[0])) / det
        w0 = 1 - w1 - w2
        # tolerance of ~0.7 texel outside each edge
        e = [np.linalg.norm(c - b), np.linalg.norm(a - c), np.linalg.norm(b - a)]
        tol = 0.7 / abs(det)
        m = (w0 > -tol * e[0]) & (w1 > -tol * e[1]) & (w2 > -tol * e[2])
        if not m.any():
            continue
        w = np.stack([w0, w1, w2], 1)[m]
        w = np.clip(w, 0, 1)
        w /= w.sum(1, keepdims=True)
        T.append(Y[m] * size + X[m])
        FA.append(np.full(m.sum(), i, np.int32))
        B.append(w.astype(F))
    T, FA, B = np.concatenate(T), np.concatenate(FA), np.concatenate(B)
    # one owner per texel; prefer the face whose barycentrics are most interior
    o = np.lexsort((-B.min(1), T))
    T, FA, B = T[o], FA[o], B[o]
    first = np.r_[True, T[1:] != T[:-1]]
    return T[first], FA[first], B[first]


class Texels:
    """Everything a painter may need, for the texels of one part."""
    pass


def bake(parts, uv, size, painters, ctx):
    """parts share one atlas; uv is per-corner over the concatenated faces."""
    N_ = size * size
    col = np.full((N_, 3), 0.5, F)
    nrm = np.zeros((N_, 3), F)
    nrm[:, 2] = 1
    orm = np.tile(np.array([1, 0.8, 0], F), (N_, 1))
    have = np.zeros(N_, bool)
    T, FA, B = raster(uv, size)
    log('raster', len(T), 'coverage', round(len(T) / N_, 3))
    off = 0
    for p in parts:
        nf = len(p.f)
        m = (FA >= off) & (FA < off + nf)
        fa, b, tx = FA[m] - off, B[m], T[m]
        U = uv[off:off + nf]
        off += nf
        if len(fa) == 0:
            continue

        def interp(a):
            return np.einsum('ij,ijk->ik', b, a[p.f[fa]]) if a.ndim == 2 else (b * a[p.f[fa]]).sum(1)
        t = Texels()
        t.P, t.N = interp(p.v).astype(F), normalize(interp(p.n)).astype(F)
        t.st = np.einsum('ij,ijk->ik', b, p.pc[fa]).astype(F)
        t.fur = interp(p.fur).astype(F) if p.fur is not None else None
        t.comb = interp(p.comb).astype(F) if p.comb is not None else None
        t.chart = p.chart[fa]
        t.part, t.n, t.fa = p, len(fa), fa
        t.Pl = t.P
        if p.field is not None:
            t.P = p.field.project(t.P, 3, 0.004)
            Nm = p.field.normal(t.P)
            Nm = np.where((dot(Nm, t.N) > 0.0)[:, None], Nm, t.N)
        else:
            Nm = t.N
        t.Nm = Nm
        # tangent plane basis for bump gradients
        a = np.where(np.abs(Nm[:, :1]) < 0.7, np.array([[1, 0, 0]], F), np.array([[0, 1, 0]], F))
        t.X = normalize(np.cross(Nm, a)).astype(F)
        t.Y = np.cross(Nm, t.X).astype(F)
        c, bump, o = painters[p.painter](t, ctx)
        n = Nm
        if bump is not None:
            n = normalize(Nm - t.X * bump[0][:, None] - t.Y * bump[1][:, None])
        # tangent frame exactly as three.js derives it from screen-space derivatives
        tri = p.v[p.f[fa]]
        e1 = tri[:, 1] - tri[:, 0]
        l1 = np.linalg.norm(e1, axis=1, keepdims=True) + 1e-12
        e1 = e1 / l1
        nf_ = normalize(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]))
        e2 = np.cross(nf_, e1)
        d2 = tri[:, 2] - tri[:, 0]
        x2, y2 = dot(d2, e1), dot(d2, e2)
        uu = U[fa].astype(F)
        du1, du2 = uu[:, 1] - uu[:, 0], uu[:, 2] - uu[:, 0]
        g1 = du1 / l1
        g2 = (du2 - g1 * x2[:, None]) / (np.where(np.abs(y2) < 1e-9, 1e-9, y2))[:, None]
        Ni = t.N
        r1, r2 = np.cross(e2, Ni), np.cross(Ni, e1)
        Tn = r1 * g1[:, :1] + r2 * g2[:, :1]
        Bn = r1 * g1[:, 1:] + r2 * g2[:, 1:]
        s = 1 / np.sqrt(np.maximum(np.maximum(dot(Tn, Tn), dot(Bn, Bn)), 1e-20))
        Tn, Bn = Tn * s[:, None], Bn * s[:, None]
        nz = np.maximum(dot(n, Ni), 0.05)
        nt = n - Ni * dot(n, Ni)[:, None]
        # solve [T B] c = nt inside the tangent plane
        aa, ab, bb = dot(Tn, Tn), dot(Tn, Bn), dot(Bn, Bn)
        ra, rb = dot(nt, Tn), dot(nt, Bn)
        det = aa * bb - ab * ab + 1e-9
        cx, cy = (ra * bb - rb * ab) / det, (rb * aa - ra * ab) / det
        q = normalize(np.stack([cx, -cy, nz], 1))
        col[tx], nrm[tx], orm[tx] = np.clip(c, 0, 1), q, np.clip(o, 0, 1)
        have[tx] = True
        if len(fa) > 3000:
            log('painted', p.name, len(fa))
    # bleed into the gutter
    idx = ndi.distance_transform_edt(~have.reshape(size, size), return_distances=False, return_indices=True)
    fl = (idx[0] * size + idx[1]).ravel()
    to8 = lambda a: np.clip(np.round(a.reshape(size, size, 3) * 255), 0, 255).astype(np.uint8)
    srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 1e-6), 1 / 2.4) - 0.055)
    return to8(srgb(col[fl])), to8(nrm[fl] * 0.5 + 0.5), to8(orm[fl])


def bump_from(t, fn, eps=0.0006):
    """Tangent-plane gradient of a height function of position (metres)."""
    h0 = fn(t.P)
    return h0, ((fn(t.P + t.X * eps) - h0) / eps, (fn(t.P + t.Y * eps) - h0) / eps)


def hexc(s):
    """sRGB hex to linear."""
    c = np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(F)


def mix(a, b, t):
    t = np.asarray(t)
    return a + (b - a) * (t[:, None] if t.ndim == 1 else t)


# ------------------------------------------------------------------ assembly

def assemble(parts, uv):
    """Concatenate parts, splitting vertices at uv seams. Returns per-material vertex buffers."""
    out = {}
    off = 0
    for p in parts:
        nf = len(p.f)
        U = uv[off:off + nf].reshape(-1, 2).astype(F)
        off += nf
        vi = p.f.reshape(-1)
        key = np.concatenate([vi[:, None], np.round(U * 65536).astype(np.int64)], 1)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        # keep first-seen order for vertex-cache friendliness
        order = np.argsort(first)
        rank = np.empty_like(order)
        rank[order] = np.arange(len(order))
        first, inv = first[order], rank[inv.ravel()]
        g = vi[first]
        o = dict(v=p.v[g], n=p.n[g], uv=U[first], J=p.J[g], W=p.W[g], fur=(p.fur[g] if p.fur is not None else np.zeros(len(g), F)),
                 comb=(p.comb[g] if p.comb is not None else np.zeros((len(g), 3), F)), f=inv.reshape(-1, 3))
        out.setdefault(p.mat, []).append(o)
    res = {}
    for m, L in out.items():
        c = np.cumsum([0] + [len(o['v']) for o in L])
        res[m] = {k: np.concatenate([o[k] for o in L]) for k in L[0] if k != 'f'}
        res[m]['f'] = np.concatenate([o['f'] + c[i] for i, o in enumerate(L)])
    return res


# ------------------------------------------------------------------ gear geometry

def surface_path(fld, guides, closed, n, offset, smooth=3, it=8):
    """Spline through guide points, pressed onto the sculpt and lifted by offset."""
    from scipy.interpolate import CubicSpline
    G = np.asarray(guides, float)
    if closed:
        G = np.vstack([G, G[:1]])
    u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=1))]
    cs = CubicSpline(u, G, bc_type='periodic' if closed else 'natural')
    P = cs(np.linspace(0, u[-1], n * 4 + 1))
    if closed:
        P = P[:-1]
    for _ in range(it):
        P = fld.project(P, 2, 0.03)
        for _ in range(smooth):
            if closed:
                P = (np.roll(P, 1, 0) + np.roll(P, -1, 0) + 2 * P) / 4
            else:
                P[1:-1] = (P[:-2] + P[2:] + 2 * P[1:-1]) / 4
    # lift to the convex-ish outside so straps bridge hollows instead of sinking in
    N = normalize(fld.body.grad(P, 0.010))
    d = fld.sample(P.astype(F))
    P = P + N * (np.maximum(-d, 0) + offset)[:, None]
    if closed:
        P = np.vstack([P, P[:1]])
        N = np.vstack([N, N[:1]])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    t = np.linspace(0, s[-1], n + 1)
    P = np.stack([np.interp(t, s, P[:, k]) for k in range(3)], 1)
    N = normalize(np.stack([np.interp(t, s, N[:, k]) for k in range(3)], 1))
    return P, N, t


def split_strip(part, chunk=0.22):
    """Cut a long authored strip into shorter charts so it packs well."""
    s = part.pc[:, :, 0].mean(1)
    n = max(1, int(round(s.max() / chunk)))
    part.chart = np.minimum((s / (s.max() + 1e-6) * n).astype(int), n - 1)
    return part


def strap(P, N, t, width, thick, closed, bevel=0.22, taper=None):
    """Belt with rounded edges. Painter coords: s along, v across (0..width on the face, edges beyond)."""
    n = len(P)
    T = np.gradient(P, axis=0)
    if closed:
        T[0] = T[-1] = P[1] - P[-2]
    T = normalize(T)
    S = normalize(np.cross(N, T))
    N = np.cross(T, S)
    w = np.full(n, width) if taper is None else width * np.asarray(taper(t / t[-1]))
    b = bevel * width
    prof = [(-0.5, 0.0, -thick), (-0.5, 0, thick * 0.35), (-0.5, b, thick), (0.5, -b, thick), (0.5, 0, thick * 0.35), (0.5, 0, -thick)]
    vv = [-thick * 1.4, 0, b, width - b, width, width + thick * 1.4]
    m = len(prof)
    V = np.stack([P + S * (a * w + o * (w / width))[:, None] + N * h for a, o, h in prof], 1)
    nr = n - 1 if closed else n
    V = V[:nr].reshape(-1, 3)
    fs, pc = [], []
    for i in range(n - 1):
        j = (i + 1) % nr
        for k in range(m - 1):
            a, b_, c, d = i * m + k, i * m + k + 1, j * m + k + 1, j * m + k
            fs += [(a, b_, c), (a, c, d)]
            ua, ub = t[i], t[i + 1]
            pc += [((ua, vv[k]), (ua, vv[k + 1]), (ub, vv[k + 1])), ((ua, vv[k]), (ub, vv[k + 1]), (ub, vv[k]))]
    f, pc = np.array(fs), np.array(pc)
    # orient outward
    fn = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]])
    if dot(fn, np.repeat(N[:n - 1], (m - 1) * 2, 0)).sum() < 0:
        f, pc = f[:, ::-1], pc[:, ::-1]
    return V.astype(F), f, pc


def lathe(prof, seg, axis_frame, uscale=1.0):
    """Surface of revolution around local Z. prof: (radius, z) from outside back to centre front."""
    prof = np.asarray(prof, float)
    a = np.arange(seg) / seg * 2 * np.pi
    V = np.stack([np.outer(np.cos(a), prof[:, 0]), np.outer(np.sin(a), prof[:, 0]), np.tile(prof[:, 1], (seg, 1))], -1)
    m = len(prof)
    fs = []
    for i in range(seg):
        j = (i + 1) % seg
        for k in range(m - 1):
            q = (i * m + k, i * m + k + 1, j * m + k + 1, j * m + k)
            if prof[k + 1, 0] > 1e-6:
                fs.append((q[0], q[2], q[1]))
            if prof[k, 0] > 1e-6:
                fs.append((q[0], q[3], q[2]))
    V = V.reshape(-1, 3)
    f = np.array(fs)
    # planar painter coords
    loc = V.copy()
    V = axis_frame.to_world(V)
    v, f, inv = weld(V, f)
    l2 = np.zeros((len(v), 3))
    l2[inv] = loc
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    ctr = axis_frame.to_world(np.array([[0, 0, prof[:, 1].mean() - 0.001]]))
    if dot(fn, v[f].mean(1) - ctr).sum() < 0:
        f = f[:, ::-1]
    return v.astype(F), f, l2[f][:, :, :2]


def weld(v, f, tol=1e-6):
    key = np.round(np.asarray(v) / tol).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    f = inv[f]
    ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])
    return np.asarray(v)[first], f[ok], inv


def tube(pts, rad, seg=8, squash=None, cap=True, up=(0, 1, 0)):
    """Generalised cylinder along pts with radii rad; returns v, f, painter coords (s along, v around)."""
    P = np.asarray(pts, float)
    n = len(P)
    T = normalize(np.gradient(P, axis=0))
    U = np.empty_like(P)
    u = np.asarray(up, float)
    for i in range(n):
        u = u - T[i] * (u @ T[i])
        if np.linalg.norm(u) < 1e-6:
            u = np.cross(T[i], [1, 0, 0.3])
        u = unit(u)
        U[i] = u
    S = np.cross(T, U)
    rad = np.broadcast_to(np.asarray(rad, float), (n,))
    sq = np.broadcast_to(np.asarray(1.0 if squash is None else squash, float), (n,))
    a = np.arange(seg) / seg * 2 * np.pi
    V = P[:, None] + (S[:, None] * np.cos(a)[None, :, None] * sq[:, None, None] + U[:, None] * np.sin(a)[None, :, None]) * rad[:, None, None]
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    fs, pc = [], []
    for i in range(n - 1):
        for k in range(seg):
            k2 = (k + 1) % seg
            q = (i * seg + k, i * seg + k2, (i + 1) * seg + k2, (i + 1) * seg + k)
            r = rad[i:i + 2].mean() * 2 * np.pi / seg
            va, vb = k * r, (k + 1) * r
            fs += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
            pc += [((L[i], va), (L[i], vb), (L[i + 1], vb)), ((L[i], va), (L[i + 1], vb), (L[i + 1], va))]
    V = V.reshape(-1, 3)
    if cap:
        for e, ring in ((0, 0), (n - 1, n - 1)):
            c = len(V)
            V = np.vstack([V, P[e]])
            for k in range(seg):
                k2 = (k + 1) % seg
                a_, b_ = ring * seg + k, ring * seg + k2
                fs.append((c, b_, a_) if e == 0 else (c, a_, b_))
                pc.append(((L[e], 0), (L[e] + 0.001, 0.001), (L[e] + 0.001, 0)))
    f, pc = np.array(fs), np.array(pc, float)
    fn = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]])
    mid = V[f].mean(1)
    j = np.argmin(((mid[:, None] - P[None]) ** 2).sum(-1), 1)
    if dot(fn, mid - P[j]).sum() < 0:
        f, pc = f[:, ::-1], pc[:, ::-1]
    return V.astype(F), f, pc


def nearest_skin(body, V):
    """Copy skinning from the closest body vertices (inverse-distance over 4)."""
    d, i = cKDTree(body.v).query(V, k=4)
    w = 1 / (d + 1e-4) ** 2
    w /= w.sum(1, keepdims=True)
    nb = int(body.J.max()) + 1
    M = np.zeros((len(V), nb), F)
    for k in range(4):
        for q in range(4):
            np.add.at(M, (np.arange(len(V)), body.J[i[:, k], q]), w[:, k] * body.W[i[:, k], q])
    J = np.argsort(-M, 1)[:, :4]
    W = np.take_along_axis(M, J, 1)
    W[W < 0.02] = 0
    W /= W.sum(1, keepdims=True)
    J[W == 0] = 0
    return J.astype(np.uint8), W.astype(F)
