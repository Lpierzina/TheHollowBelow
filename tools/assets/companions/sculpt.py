"""Implicit-surface sculpting toolkit for HOLLOWBOUND's animal companions.

Shapes are smooth unions of anatomical primitives (profile lofts, tapered elliptical limbs, spline tubes,
ellipsoids). Everything is defined in game axes: metres, Y up, facing +Z, animal's left = +X. Bodies are mirror
symmetric, so fields are evaluated on |x| and paired parts are only authored on the +X side.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator, CubicSpline
from scipy import ndimage as ndi

F = np.float32
BIG = 0.6


def v3(*a):
    return np.array(a, dtype=np.float64)


def unit(a):
    a = np.asarray(a, dtype=np.float64)
    return a / (np.linalg.norm(a) + 1e-12)


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) * F(1 / k)
    return np.minimum(a, b) - h * h * F(k * 0.25)


def smax(a, b, k):
    return -smin(-a, -b, k)


def rot_x(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def rot_y(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def rot_z(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


class Frame:
    """Local frame: world = R @ local + t. Pitch > 0 tips the nose (+Z) down."""

    def __init__(self, t=(0, 0, 0), pitch=0.0, yaw=0.0, roll=0.0, R=None):
        self.t = np.asarray(t, float)
        self.R = R if R is not None else rot_y(np.radians(yaw)) @ rot_x(np.radians(pitch)) @ rot_z(np.radians(roll))

    def to_world(self, p):
        return np.asarray(p, float) @ self.R.T + self.t

    def dir(self, d):
        return np.asarray(d, float) @ self.R.T

    def local(self, x, y, z):
        R, t = self.R.astype(F), self.t.astype(F)
        x, y, z = x - t[0], y - t[1], z - t[2]
        return (x * R[0, 0] + y * R[1, 0] + z * R[2, 0],
                x * R[0, 1] + y * R[1, 1] + z * R[2, 1],
                x * R[0, 2] + y * R[1, 2] + z * R[2, 2])

    def child(self, t=(0, 0, 0), **kw):
        c = Frame(t, **kw)
        return Frame(self.to_world(c.t), R=self.R @ c.R)


def table(cols, smooth=True):
    """rows of (t, a, b, ...) -> callable per column, monotone cubic."""
    a = np.array(cols, float)
    t = a[:, 0]
    fine = np.linspace(t[0], t[-1], 256)
    out = []
    for i in range(1, a.shape[1]):
        y = PchipInterpolator(t, a[:, i])(fine) if (smooth and len(t) > 2) else np.interp(fine, t, a[:, i])
        out.append(y.astype(F))
    lo, inv = F(t[0]), F(255 / (t[-1] - t[0]))

    def look(col, x):
        u = np.clip((x - lo) * inv, 0, 254.999)
        i = u.astype(np.int32)
        f = u - i
        c = out[col]
        return c[i] * (1 - f) + c[i + 1] * f
    return look


class Prim:
    frame = None
    bones = None  # [(name, t), ...]
    fur = None
    flow_dir = None

    def corners(self):
        lo, hi = self.box
        c = np.array([[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])])
        return self.frame.to_world(c) if self.frame else c

    def bbox(self):
        c = self.corners()
        return c.min(0), c.max(0)

    def dist(self, x, y, z):
        if self.frame:
            x, y, z = self.frame.local(x, y, z)
        return self._d(x, y, z)

    def param(self, x, y, z):
        if self.frame:
            x, y, z = self.frame.local(x, y, z)
        return self._t(x, y, z)

    def _t(self, x, y, z):
        return np.zeros(np.broadcast(x, y, z).shape, F)

    def flow(self, x, y, z):
        """Fur direction (root to tip) in world space."""
        d = self.flow_dir if self.flow_dir is not None else self.default_flow()
        if callable(d):
            return d(x, y, z)
        d = unit(d)
        if self.frame is not None and self.flow_dir is None:
            d = self.frame.dir(d)
        s = np.broadcast(x, y, z).shape
        return np.stack([np.full(s, F(c)) for c in d], -1)

    def default_flow(self):
        return (0, -0.4, -1)


class Ellipsoid(Prim):
    def __init__(self, c, r, R=None):
        self.c, self.r = np.asarray(c, float), np.asarray(r, float)
        self.R = R
        m = max(r) if R is not None else 0
        e = np.full(3, m) if R is not None else self.r
        self.box = (self.c - e, self.c + e)

    def _d(self, x, y, z):
        c, r = self.c.astype(F), self.r.astype(F)
        x, y, z = x - c[0], y - c[1], z - c[2]
        if self.R is not None:
            R = self.R.astype(F)
            x, y, z = (x * R[0, 0] + y * R[1, 0] + z * R[2, 0], x * R[0, 1] + y * R[1, 1] + z * R[2, 1],
                       x * R[0, 2] + y * R[1, 2] + z * R[2, 2])
        a, b, c2 = x / r[0], y / r[1], z / r[2]
        k0 = np.sqrt(a * a + b * b + c2 * c2)
        k1 = np.sqrt((a / r[0]) ** 2 + (b / r[1]) ** 2 + (c2 / r[2]) ** 2) + F(1e-6)
        return k0 * (k0 - 1) / k1


def _ell(u, v, w, ru, rv):
    """Distance to an elliptical tube cross-section; w = overshoot past the end caps."""
    rm = np.minimum(ru, rv)
    a, b, c = u / ru, v / rv, w / rm
    k0 = np.sqrt(a * a + b * b + c * c)
    k1 = np.sqrt((a / ru) ** 2 + (b / rv) ** 2 + (c / rm) ** 2) + F(1e-6)
    return np.where(k0 < 1e-4, -rm, k0 * (k0 - 1) / k1)


class Limb(Prim):
    """Straight tapered elliptical limb a->b. prof rows: (t, r_side, r_front[, off_front[, off_side]])."""

    def __init__(self, a, b, prof, side=(1, 0, 0)):
        self.a, self.b = np.asarray(a, float), np.asarray(b, float)
        self.L = np.linalg.norm(self.b - self.a)
        self.ax = (self.b - self.a) / self.L
        s = np.asarray(side, float)
        s = unit(s - self.ax * (s @ self.ax))
        self.s, self.f = s, np.cross(self.ax, s)
        if np.isscalar(prof):
            prof = [(0, prof, prof), (1, prof, prof)]
        prof = [tuple(p) + (0,) * (5 - len(p)) for p in prof]
        self.tab = table(prof)
        pr = np.array(prof)
        m = max(pr[:, 1].max(), pr[:, 2].max()) + np.abs(pr[:, 3:]).max()
        self.box = (np.minimum(self.a, self.b) - m, np.maximum(self.a, self.b) + m)

    def _loc(self, x, y, z):
        a, ax, s, f = (q.astype(F) for q in (self.a, self.ax, self.s, self.f))
        x, y, z = x - a[0], y - a[1], z - a[2]
        w = x * ax[0] + y * ax[1] + z * ax[2]
        return x * s[0] + y * s[1] + z * s[2], x * f[0] + y * f[1] + z * f[2], w

    def _d(self, x, y, z):
        u, v, w = self._loc(x, y, z)
        t = np.clip(w / F(self.L), 0, 1)
        return _ell(u - self.tab(3, t), v - self.tab(2, t), w - t * F(self.L), self.tab(0, t), self.tab(1, t))

    def _t(self, x, y, z):
        return np.clip(self._loc(x, y, z)[2] / F(self.L), 0, 1)

    def default_flow(self):
        return self.ax


class Curve(Prim):
    """Tapered elliptical tube along a spline. prof rows: (t, r_side, r_up)."""

    def __init__(self, pts, prof, side=(1, 0, 0), n=20):
        P = np.asarray(pts, float)
        u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        u /= u[-1]
        cs = CubicSpline(u, P) if len(P) > 2 else (lambda t: P[0] + (P[1] - P[0]) * np.asarray(t)[:, None])
        self.spline = cs
        T = np.linspace(0, 1, n + 1)
        self.C = cs(T)
        self.n = n
        self.tab = table([tuple(p) for p in prof])
        pr = np.array(prof)
        m = max(pr[:, 1].max(), pr[:, 2].max())
        self.box = (self.C.min(0) - m, self.C.max(0) + m)
        self.side = np.asarray(side, float)

    def _near(self, x, y, z):
        shp = np.broadcast(x, y, z).shape
        best = np.full(shp, F(1e9))
        bt = np.zeros(shp, F)
        for j in range(self.n):
            a, b = self.C[j].astype(F), self.C[j + 1].astype(F)
            d = b - a
            L2 = F(d @ d)
            px, py, pz = x - a[0], y - a[1], z - a[2]
            t = np.clip((px * d[0] + py * d[1] + pz * d[2]) / L2, 0, 1)
            q = (px - t * d[0]) ** 2 + (py - t * d[1]) ** 2 + (pz - t * d[2]) ** 2
            m = q < best
            best = np.where(m, q, best)
            bt = np.where(m, (j + t) / self.n, bt)
        return bt

    def _d(self, x, y, z):
        t = self._near(x, y, z)
        g = t * self.n
        i = np.minimum(g.astype(np.int32), self.n - 1)
        f = g - i
        C = self.C.astype(F)
        ax = (C[1:] - C[:-1])
        ax /= np.linalg.norm(ax, axis=1, keepdims=True)
        # smooth tangents at nodes
        tn = np.concatenate([ax[:1], ax[:-1] + ax[1:], ax[-1:]])
        tn /= np.linalg.norm(tn, axis=1, keepdims=True)
        s = self.side - tn * (tn @ self.side)[:, None]
        s = (s / np.linalg.norm(s, axis=1, keepdims=True)).astype(F)
        q = [c - (C[i, k] * (1 - f) + C[i + 1, k] * f) for k, c in enumerate((x, y, z))]
        T = [tn[i, k] * (1 - f) + tn[i + 1, k] * f for k in range(3)]
        S = [s[i, k] * (1 - f) + s[i + 1, k] * f for k in range(3)]
        w = q[0] * T[0] + q[1] * T[1] + q[2] * T[2]
        u = q[0] * S[0] + q[1] * S[1] + q[2] * S[2]
        r2 = q[0] ** 2 + q[1] ** 2 + q[2] ** 2
        v = np.sqrt(np.maximum(r2 - w * w - u * u, 0))
        return _ell(u, v, w, self.tab(0, t), self.tab(1, t))

    def _t(self, x, y, z):
        return self._near(x, y, z)

    def flow(self, x, y, z):
        if self.flow_dir is not None:
            return super().flow(x, y, z)
        t = self.param(x, y, z)
        T = np.linspace(0, 1, 33)
        d = np.gradient(self.spline(T), axis=0)
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        if self.frame is not None:
            d = self.frame.dir(d)
        return np.stack([np.interp(t, T, d[:, k]) for k in range(3)], -1).astype(F)


class Loft(Prim):
    """Profile loft along local Z. rows: (z, half_width, y_top, y_mid, y_bot, n_top, n_bot)."""

    def __init__(self, rows):
        rows = [tuple(r) + (2.2,) * (7 - len(r)) for r in rows]
        a = np.array(rows, float)
        self.tab = table(rows)
        self.z0, self.z1 = a[0, 0], a[-1, 0]
        w = a[:, 1].max()
        self.box = (np.array([-w, a[:, 4].min(), self.z0 - 0.01]), np.array([w, a[:, 2].max(), self.z1 + 0.01]))

    def _d(self, x, y, z):
        zc = np.clip(z, F(self.z0), F(self.z1))
        w, yt, ym, yb, nt, nb = (self.tab(i, zc) for i in range(6))
        dy = y - ym
        up = dy > 0
        h = np.where(up, yt - ym, ym - yb)
        n = np.where(up, nt, nb)
        a, b = np.abs(x) / w + F(1e-5), np.abs(dy) / h + F(1e-5)
        L = (a ** n + b ** n) ** (1 / n)
        g = np.sqrt((a ** (n - 1) / w) ** 2 + (b ** (n - 1) / h) ** 2) * L ** (1 - n)
        f = (L - 1) / (g + F(1e-6))
        f = np.where(L < 0.25, -np.minimum(w, h) * (1 - L), f)
        if f.ndim == 3 and min(f.shape) > 3:  # on a grid: correct for the longitudinal slope
            dz = np.gradient(f, z.ravel().astype(np.float64), axis=2) if z.ndim == 3 and z.shape[0] == 1 and z.shape[1] == 1 else 0
            f = f / np.sqrt(1 + np.minimum(np.square(dz), 4))
        e = np.abs(z - zc)
        return np.where(e > 0, np.sqrt(np.maximum(f, 0) ** 2 + e * e) + np.minimum(f, 0) * 0, f)

    def _t(self, x, y, z):
        return np.broadcast_to((np.clip(z, self.z0, self.z1) - self.z0) / (self.z1 - self.z0),
                               np.broadcast(x, y, z).shape).astype(F)

    def default_flow(self):
        return (0, -0.25, -1)


class Func(Prim):
    """Arbitrary field with an explicit local box."""

    def __init__(self, fn, lo, hi):
        self.fn, self.box = fn, (np.asarray(lo, float), np.asarray(hi, float))

    def _d(self, x, y, z):
        return self.fn(x, y, z)


class Sculpt:
    def __init__(self):
        self.ops = []
        self._f = None

    def at(self, frame):
        s = Sculpt.__new__(Sculpt)
        s.ops, s._f = self.ops, frame
        return s

    def _op(self, kind, p, k, bones, fur, flow, tag=None):
        p.tag = tag
        p.frame = self._f if p.frame is None else p.frame
        p.bones = [(bones, 0.0)] if isinstance(bones, str) else bones
        p.fur, p.flow_dir = fur, flow
        self.ops.append((kind, p, k))
        return p

    def add(self, p, k=0.02, bones=None, fur=0.5, flow=None, tag=None):
        return self._op('add', p, k, bones, fur, flow, tag)

    def cut(self, p, k=0.005, tag=None):
        return self._op('cut', p, k, None, None, None, tag)

    def tag_dist(self, P, tag, kind=None):
        """Distance to the nearest primitive carrying a tag."""
        P = np.asarray(P, F)
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
        d = np.full(len(P), F(1.0))
        for k, p, _ in self.ops:
            if p.tag == tag and (kind is None or k == kind):
                d = np.minimum(d, p.dist(x, y, z))
        return d

    def grid(self, lo, hi, h, sym=True):
        """Evaluate on a grid. Returns (origin, h, field[x,y,z]); with sym the grid starts at x=0."""
        lo, hi = np.array(lo, float), np.array(hi, float)
        if sym:
            lo[0] = 0
        n = np.ceil((hi - lo) / h).astype(int) + 1
        return Grid(lo, h, self.eval_axes([(lo[i] + np.arange(n[i]) * h).astype(F) for i in range(3)], h), sym)

    def eval_axes(self, ax, h):
        """Field on a rectilinear grid given by three coordinate arrays; h = coarsest step."""
        d = np.full([len(a) for a in ax], F(BIG))
        for kind, p, k in self.ops:
            b0, b1 = p.bbox()
            pad = k + 4 * h
            sl = tuple(slice(max(int(np.searchsorted(ax[i], b0[i] - pad)) - 1, 0), int(np.searchsorted(ax[i], b1[i] + pad)) + 1) for i in range(3))
            if min(d[sl].shape) < 2:
                continue
            X, Y, Z = ax[0][sl[0]][:, None, None], ax[1][sl[1]][None, :, None], ax[2][sl[2]][None, None, :]
            q = np.broadcast_to(p.dist(X, Y, Z).astype(F), d[sl].shape)
            d[sl] = smin(d[sl], q, k) if kind == 'add' else smax(d[sl], -q, k)
        return d

    def mesh_adaptive(self, lo, hi, h, flo, fhi, fh, sm=0.6):
        """Marching cubes on a rectilinear grid that is fine across the box flo..fhi. Mirrored about x=0."""
        from skimage.measure import marching_cubes
        ax = []
        for i in range(3):
            a, b = (0.0 if i == 0 else lo[i]), hi[i]
            fa, fb = max(a, 0.0 if i == 0 else flo[i]), min(b, fhi[i])
            pts, x = [], a
            while x < b + h:
                pts.append(x)
                gap = max(fa - x, x - fb, 0)  # step grows gently away from the fine span
                x += min(h, fh + gap * 0.25) if gap > 0 else fh
            ax.append(np.array(pts, F))
        d = self.eval_axes(ax, h)
        m = 4
        d = ndi.gaussian_filter(np.concatenate([d[m:0:-1], d], 0), sm)[m:]
        v, f, _, _ = marching_cubes(d, 0.0, method='lewiner')
        w = np.stack([np.interp(v[:, i], np.arange(len(ax[i])), ax[i]) for i in range(3)], 1)
        # mirror and weld on the symmetry plane
        w[v[:, 0] < 1e-5, 0] = 0
        n = len(w)
        on = w[:, 0] == 0
        idx = np.where(on, np.arange(n), n + np.cumsum(~on) - 1)
        V = np.vstack([w, w[~on] * [-1, 1, 1]])
        fc = np.vstack([f, idx[f][:, ::-1]])
        good = (fc[:, 0] != fc[:, 1]) & (fc[:, 1] != fc[:, 2]) & (fc[:, 0] != fc[:, 2])
        fc = fc[good]
        a, b, c = V[fc[:, 0]], V[fc[:, 1]], V[fc[:, 2]]
        vol = np.einsum('ij,ij->i', a, np.cross(b, c)).sum()
        return V.astype(F), (fc if vol > 0 else fc[:, ::-1]).astype(np.int32), d.shape

    def influences(self, P, sharp=0.012, skip=()):
        """Per-point soft ownership by primitive: weights [n, m] over 'add' prims that carry bones."""
        P = np.asarray(P, F)
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
        pr = [p for kind, p, k in self.ops if kind == 'add' and p.bones and p not in skip]
        D = np.stack([np.clip(p.dist(x, y, z), -0.02, 5) for p in pr], 1)
        D = D - D.min(1, keepdims=True)
        W = np.exp(-D / sharp)
        return pr, W / W.sum(1, keepdims=True)


class Grid:
    def __init__(self, lo, h, d, sym):
        self.lo, self.h, self.d, self.sym = np.asarray(lo, float), h, d, sym

    def smooth(self, s):
        if self.sym:
            m = int(3 * s) + 2
            pad = np.concatenate([self.d[m:0:-1], self.d], 0)
            self.d = ndi.gaussian_filter(pad, s)[m:]
        else:
            self.d = ndi.gaussian_filter(self.d, s)
        return self

    def sample(self, P, order=1):
        P = np.asarray(P, F)
        c = (P - self.lo.astype(F)) / F(self.h)
        if self.sym:
            c = c.copy()
            c[:, 0] = np.abs(P[:, 0]) / F(self.h)
        return ndi.map_coordinates(self.d, c.T, order=order, mode='nearest', prefilter=False)

    def grad(self, P, e=None):
        e = F(e or self.h)
        g = np.empty((len(P), 3), F)
        for i in range(3):
            o = np.zeros(3, F)
            o[i] = e
            g[:, i] = self.sample(P + o) - self.sample(P - o)
        return g / (2 * e)

    def normal(self, P, e=None):
        g = self.grad(P, e)
        return g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-9)

    def project(self, P, it=3, clamp=0.01):
        P = np.array(P, F)
        for _ in range(it):
            g = self.grad(P)
            d = self.sample(P)
            P -= g * np.clip(d / (np.einsum('ij,ij->i', g, g) + 0.05), -clamp, clamp)[:, None]
        return P

    def mesh(self):
        from skimage.measure import marching_cubes
        if self.sym:
            full = np.concatenate([self.d[:0:-1], self.d], 0)
            lo = self.lo.copy()
            lo[0] = -(self.d.shape[0] - 1) * self.h
        else:
            full, lo = self.d, self.lo
        v, f, _, _ = marching_cubes(full, 0.0, spacing=(self.h,) * 3, method='lewiner')
        v = v + lo
        return v.astype(F), f[:, ::-1].astype(np.int32) if _flip(v, f, self) else f.astype(np.int32)


def _flip(v, f, g):
    a, b, c = v[f[:2000, 0]], v[f[:2000, 1]], v[f[:2000, 2]]
    n = np.cross(b - a, c - a)
    return (n * g.normal((a + b + c) / 3)).sum() < 0


# ---------------------------------------------------------------- noise

class Noise3:
    """Tiling value-noise volume sampled trilinearly; cell = metres per lattice cell."""

    def __init__(self, seed, n=48):
        r = np.random.default_rng(seed)
        self.a = r.standard_normal((n, n, n)).astype(F)
        self.n = n

    def __call__(self, P, cell):
        c = (np.asarray(P, F) / F(cell)) % self.n
        return ndi.map_coordinates(self.a, c.T, order=1, mode='grid-wrap', prefilter=False)

    def fbm(self, P, cell, oct=4, gain=0.5):
        s, a = 0, 1.0
        for i in range(oct):
            s = s + a * self(np.asarray(P) + i * 1.7, cell / 2 ** i)
            a *= gain
        return s


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t
