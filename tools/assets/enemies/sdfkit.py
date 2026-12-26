"""Signed-distance sculpting kit used by every HOLLOWBOUND enemy.

A creature is a list of `Body` objects. Each body is a smooth blend of `Part`s (primitives placed by hand in rest
pose, metres, Y up, facing +Z). The same description drives the mesh (marching cubes + quadric decimation), the skin
weights (soft minimum over parts) and the texture bake (exact surface, micro relief, curvature, occlusion).
"""
import os
os.environ.setdefault('NUMBA_NUM_THREADS', '2')
os.environ.setdefault('OMP_NUM_THREADS', '2')
import numpy as np
from numba import njit as _njit
from concurrent.futures import ThreadPoolExecutor

prange = range
THREADS = 2


def njit(**kw):
    kw.pop('parallel', None)
    return _njit(nogil=True, cache=True, **kw)


def pmap(fn, items):
    """Two worker threads; the compiled kernels release the GIL."""
    with ThreadPoolExecutor(THREADS) as ex:
        return list(ex.map(fn, items))

F = np.float32


def vec(*a):
    return np.array(a, F)


def length(p):
    return np.sqrt(np.einsum('ij,ij->i', p, p))


def norm(p):
    return p / np.maximum(np.sqrt((p * p).sum(-1, keepdims=True)), 1e-9)


def clamp(x, a=0.0, b=1.0):
    return np.minimum(np.maximum(x, a), b)


def sstep(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    if np.ndim(t) == 1 and (np.ndim(a) == 2 or np.ndim(b) == 2 or (np.ndim(a) == 1 and np.shape(a) == (3,))):
        t = t[:, None]
    return a + (b - a) * t


def euler(rx=0, ry=0, rz=0):
    """Rotation matrix from degrees, applied X then Y then Z (columns are the rotated axes)."""
    rx, ry, rz = np.radians([rx, ry, rz])
    cx, sx, cy, sy, cz, sz = np.cos(rx), np.sin(rx), np.cos(ry), np.sin(ry), np.cos(rz), np.sin(rz)
    X = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Z = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return (Z @ Y @ X).astype(F)


def look(y, z_hint=(0, 0, 1)):
    """Frame whose local +Y runs along `y` and whose local +Z leans toward `z_hint`."""
    y = np.asarray(y, float); y = y / np.linalg.norm(y)
    x = np.cross(y, z_hint)
    if np.linalg.norm(x) < 1e-5:
        x = np.cross(y, (1, 0, 0))
    x = x / np.linalg.norm(x)
    return np.stack([x, y, np.cross(x, y)], 1).astype(F)


# ---------------------------------------------------------------- noise (compiled)
@_njit(inline='always', cache=True)
def _h(x, y, z):
    n = (x * 374761393 + y * 668265263 + z * 1274126177) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return (n ^ (n >> 16)) & 0xFFFFFFFF


@_njit(inline='always', cache=True)
def _g(h, x, y, z):
    h &= 15
    u = x if h < 8 else y
    v = y if h < 4 else (x if (h == 12 or h == 14) else z)
    return (u if (h & 1) == 0 else -u) + (v if (h & 2) == 0 else -v)


@_njit(inline='always', cache=True)
def _perlin(x, y, z):
    ix, iy, iz = int(np.floor(x)), int(np.floor(y)), int(np.floor(z))
    x -= ix; y -= iy; z -= iz
    u, v, w = x * x * x * (x * (x * 6 - 15) + 10), y * y * y * (y * (y * 6 - 15) + 10), z * z * z * (z * (z * 6 - 15) + 10)
    a = _g(_h(ix, iy, iz), x, y, z); b = _g(_h(ix + 1, iy, iz), x - 1, y, z)
    c = _g(_h(ix, iy + 1, iz), x, y - 1, z); d = _g(_h(ix + 1, iy + 1, iz), x - 1, y - 1, z)
    e = _g(_h(ix, iy, iz + 1), x, y, z - 1); f = _g(_h(ix + 1, iy, iz + 1), x - 1, y, z - 1)
    g = _g(_h(ix, iy + 1, iz + 1), x, y - 1, z - 1); h = _g(_h(ix + 1, iy + 1, iz + 1), x - 1, y - 1, z - 1)
    return (1 - w) * ((1 - v) * (a + u * (b - a)) + v * (c + u * (d - c))) + w * ((1 - v) * (e + u * (f - e)) + v * (g + u * (h - g)))


@njit(parallel=True, fastmath=True)
def _fbm(p, f, octaves, gain, ridged, ox):
    n = p.shape[0]; out = np.empty(n, np.float32)
    for i in prange(n):
        a = 1.0; s = 0.0; t = 0.0; k = f
        for o in range(octaves):
            v = _perlin(p[i, 0] * k + ox + o * 17.3, p[i, 1] * k + o * 9.1, p[i, 2] * k - o * 5.7)
            if ridged:
                v = 1.0 - 2.0 * abs(v)
            s += a * v; t += a; a *= gain; k *= 2.03
        out[i] = s / t
    return out


def fbm(p, freq, octaves=4, gain=0.5, seed=0.0):
    """Roughly -0.6..0.6. `freq` in cycles per metre, or a 3-vector for stretched noise."""
    if np.ndim(freq):
        p = p * np.asarray(freq, F); freq = 1.0
    return _fbm(np.ascontiguousarray(p, F), float(freq), octaves, gain, False, float(seed))


def ridge(p, freq, octaves=3, gain=0.5, seed=0.0):
    if np.ndim(freq):
        p = p * np.asarray(freq, F); freq = 1.0
    return _fbm(np.ascontiguousarray(p, F), float(freq), octaves, gain, True, float(seed))


@njit(parallel=True, fastmath=True)
def _worley(p, f, seed):
    n = p.shape[0]; out = np.empty((n, 3), np.float32)
    for i in prange(n):
        x, y, z = p[i, 0] * f, p[i, 1] * f, p[i, 2] * f
        ix, iy, iz = int(np.floor(x)), int(np.floor(y)), int(np.floor(z))
        d1 = 9.0; d2 = 9.0; idh = 0
        for a in range(-1, 2):
            for b in range(-1, 2):
                for c in range(-1, 2):
                    h = _h(ix + a + seed, iy + b, iz + c)
                    qx = ix + a + (h & 1023) / 1023.0 - x
                    qy = iy + b + ((h >> 10) & 1023) / 1023.0 - y
                    qz = iz + c + ((h >> 20) & 1023) / 1023.0 - z
                    d = qx * qx + qy * qy + qz * qz
                    if d < d1:
                        d2 = d1; d1 = d; idh = h
                    elif d < d2:
                        d2 = d
        out[i, 0] = np.sqrt(d1); out[i, 1] = np.sqrt(d2); out[i, 2] = ((idh >> 7) & 1023) / 1023.0
    return out


def worley(p, freq, seed=0):
    """Returns F1, F2 (in cell units) and a random id 0..1 per cell."""
    if np.ndim(freq):
        p = p * np.asarray(freq, F); freq = 1.0
    r = _worley(np.ascontiguousarray(p, F), float(freq), int(seed))
    return r[:, 0], r[:, 1], r[:, 2]


def strokes(p, freq, seed=0):
    """Painterly tonal patches: soft-edged random values on a warped, stretched cell pattern (0..1)."""
    q = p + 0.35 / np.mean(freq) * np.stack([fbm(p, np.mean(freq) * .7, 2, seed=s + seed) for s in (1, 5, 9)], 1)
    a = worley(q, freq, seed)
    b = worley(q, np.asarray(freq) * 2.1, seed + 7)
    e = sstep(0, .25, a[1] - a[0])
    return .5 + (a[2] - .5) * e * .7 + (b[2] - .5) * .3


# ---------------------------------------------------------------- primitives
class Prim:
    """Distance function plus optional axis parameter t (0..1 along a limb)."""

    def __init__(self, fn, t=None):
        self.fn, self.t = fn, t

    def __call__(self, p):
        return self.fn(p)


I3 = np.eye(3, dtype=F)


@njit(fastmath=True)
def _ell(p, c, r, R):
    out = np.empty(p.shape[0], np.float32); m = min(r[0], r[1], r[2])
    for i in range(p.shape[0]):
        a, b, e = p[i, 0] - c[0], p[i, 1] - c[1], p[i, 2] - c[2]
        x = (a * R[0, 0] + b * R[1, 0] + e * R[2, 0]) / r[0]; y = (a * R[0, 1] + b * R[1, 1] + e * R[2, 1]) / r[1]; z = (a * R[0, 2] + b * R[1, 2] + e * R[2, 2]) / r[2]
        k0 = np.sqrt(x * x + y * y + z * z); x /= r[0]; y /= r[1]; z /= r[2]; k1 = np.sqrt(x * x + y * y + z * z)
        out[i] = -m if k1 < 1e-6 else k0 * (k0 - 1) / k1
    return out


@njit(fastmath=True)
def _box(p, c, h, r, R, taper):
    out = np.empty(p.shape[0], np.float32)
    for i in range(p.shape[0]):
        a, b, e = p[i, 0] - c[0], p[i, 1] - c[1], p[i, 2] - c[2]
        x = a * R[0, 0] + b * R[1, 0] + e * R[2, 0]; y = a * R[0, 1] + b * R[1, 1] + e * R[2, 1]; z = a * R[0, 2] + b * R[1, 2] + e * R[2, 2]
        if taper != 0:
            s = 1 - taper * min(max(y / h[1] * .5 + .5, 0.), 1.); x /= s; z /= s
        x = abs(x) - h[0] + r; y = abs(y) - h[1] + r; z = abs(z) - h[2] + r
        u, v, w = max(x, 0.), max(y, 0.), max(z, 0.)
        out[i] = np.sqrt(u * u + v * v + w * w) + min(max(x, y, z), 0.) - r
    return out


@njit(fastmath=True)
def _cyl(p, c, R, r, h, rnd, ring):
    out = np.empty(p.shape[0], np.float32)
    for i in range(p.shape[0]):
        a, b, e = p[i, 0] - c[0], p[i, 1] - c[1], p[i, 2] - c[2]
        x = a * R[0, 0] + b * R[1, 0] + e * R[2, 0]; y = a * R[0, 1] + b * R[1, 1] + e * R[2, 1]; z = a * R[0, 2] + b * R[1, 2] + e * R[2, 2]
        q = np.sqrt(x * x + z * z)
        if ring:
            out[i] = np.sqrt((q - r) ** 2 + y * y) - h
        else:
            q -= r - rnd; y = abs(y) - (h - rnd); u, v = max(q, 0.), max(y, 0.)
            out[i] = min(max(q, y), 0.) + np.sqrt(u * u + v * v) - rnd
    return out


@njit(fastmath=True)
def _tube(p, S, q, r, k, fac, L, want):
    """Smooth union of round cones; second column is the arc parameter of the nearest segment."""
    n = p.shape[0]; out = np.empty((n, 2 if want else 1), np.float32); m = q.shape[0] - 1
    for i in range(n):
        x = p[i, 0] * S[0, 0] + p[i, 1] * S[1, 0] + p[i, 2] * S[2, 0]; y = p[i, 0] * S[0, 1] + p[i, 1] * S[1, 1] + p[i, 2] * S[2, 1]; z = p[i, 0] * S[0, 2] + p[i, 1] * S[1, 2] + p[i, 2] * S[2, 2]
        D = 1e9; best = 1e9; bt = 0.
        for j in range(m):
            bx, by, bz = q[j + 1, 0] - q[j, 0], q[j + 1, 1] - q[j, 1], q[j + 1, 2] - q[j, 2]
            ax, ay, az = x - q[j, 0], y - q[j, 1], z - q[j, 2]
            l2 = bx * bx + by * by + bz * bz; rr = r[j] - r[j + 1]; a2 = max(l2 - rr * rr, 1e-12); il2 = 1 / l2
            Y = ax * bx + ay * by + az * bz; Z = Y - l2
            cx, cy, cz = ax * l2 - bx * Y, ay * l2 - by * Y, az * l2 - bz * Y
            x2 = cx * cx + cy * cy + cz * cz; y2 = Y * Y * l2; z2 = Z * Z * l2
            kk = np.sign(rr) * rr * rr * x2
            if np.sign(Z) * a2 * z2 > kk:
                d = np.sqrt(x2 + z2) * il2 - r[j + 1]
            elif np.sign(Y) * a2 * y2 < kk:
                d = np.sqrt(x2 + y2) * il2 - r[j]
            else:
                d = (np.sqrt(x2 * a2 * il2) + Y * rr) * il2 - r[j]
            if d < best:
                best = d; bt = L[j] + (L[j + 1] - L[j]) * min(max(Y * il2, 0.), 1.)
            if k > 0:
                h = max(k - abs(D - d), 0.) / k; D = min(D, d) - h * h * h * k / 6
            else:
                D = min(D, d)
        out[i, 0] = D * fac
        if want:
            out[i, 1] = bt
    return out


@njit(fastmath=True)
def _smin(a, b, k):
    out = np.empty(a.shape[0], np.float32)
    for i in range(a.shape[0]):
        m = min(a[i], b[i])
        if k > 0:
            h = max(k - abs(a[i] - b[i]), 0.) / k; m -= h * h * h * k / 6
        out[i] = m
    return out


def smin(a, b, k):
    return _smin(np.ascontiguousarray(a, F), np.ascontiguousarray(b, F), float(k))


def smax(a, b, k):
    return -smin(-a, -b, k)


def local(p, c, R):
    return (p - np.asarray(c, F)) @ R


def ellipsoid(c, r, R=None):
    c = np.asarray(c, F); r = np.asarray(r, F); R = I3 if R is None else np.ascontiguousarray(R, F)
    return Prim(lambda p: _ell(p, c, r, R))


def sphere(c, r):
    return ellipsoid(c, (r, r, r))


def rbox(c, h, r=0.0, R=None, taper=0.0):
    """Rounded box. `taper` shrinks X/Z toward local +Y (fraction)."""
    c = np.asarray(c, F); h = np.asarray(h, F); R = I3 if R is None else np.ascontiguousarray(R, F)
    return Prim(lambda p: _box(p, c, h, float(r), R, float(taper)))


def cyl(c, axis, r, h, rnd=0.0):
    """Solid cylinder: radius r, half height h, along `axis`."""
    R = np.ascontiguousarray(look(axis)); c = np.asarray(c, F)
    return Prim(lambda p: _cyl(p, c, R, float(r), float(h), float(rnd), False))


def torus(c, axis, R0, r0):
    R = np.ascontiguousarray(look(axis)); c = np.asarray(c, F)
    return Prim(lambda p: _cyl(p, c, R, float(R0), float(r0), 0., True))


def cone(a, b, ra, rb):
    """Round cone between two points."""
    return tube([a, b], [ra, rb])


def bez(pts, n):
    """Smooth curve through control points (Catmull-Rom), sampled at n points."""
    pts = np.asarray(pts, float)
    P = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]])
    u = np.linspace(0, len(pts) - 1 - 1e-9, n); i = u.astype(int); t = (u - i)[:, None]
    a, b, c, d = P[i], P[i + 1], P[i + 2], P[i + 3]
    return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)


def tube(pts, radii, n=0, k=0.0, squash=None):
    """Limb through control points with radii per control point. squash=(axis, factor) flattens the cross-section."""
    pts = np.asarray(pts, float); radii = np.asarray(radii, float)
    if n:
        u0 = np.linspace(0, 1, len(pts)); u1 = np.linspace(0, 1, n)
        radii = np.interp(u1, u0, radii); pts = bez(pts, n)
    S = np.eye(3); fac = 1.0
    if squash is not None:
        ax = np.asarray(squash[0], float); ax = ax / np.linalg.norm(ax)
        S = np.eye(3) + (1 / squash[1] - 1) * np.outer(ax, ax); fac = min(1.0, squash[1])
    S = np.ascontiguousarray(S, F); q = np.ascontiguousarray(pts @ S, np.float64); r = radii.astype(np.float64)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]); L = L / L[-1]; k = float(k)
    return Prim(lambda p: _tube(p, S, q, r, k, fac, L, False)[:, 0], lambda p: _tube(p, S, q, r, k, fac, L, True)[:, 1])


def mirror(prim):
    m = vec(-1, 1, 1)
    return Prim(lambda p: prim.fn(p * m), (lambda p: prim.t(p * m)) if prim.t else None)


# ---------------------------------------------------------------- bodies
class Part:
    """op: 'add' | 'sub' (smooth). bone: name, or [(bone, t), ...] interpolated along prim.t.
    k: blend radius. mat: material tag used by the shader. relief(p) -> metres outward, only in the bake/draft."""

    def __init__(self, name, prim, bone=None, k=0.02, mat='skin', op='add', relief=None, soft=None):
        self.name, self.prim, self.bone, self.k, self.mat, self.op, self.relief, self.soft = name, prim, bone, k, mat, op, relief, soft


def both(name, prim, bone=None, **kw):
    """Left part plus its mirrored right twin; `_l` in bone names becomes `_r`."""
    def r(b):
        return b[:-2] + '_r' if b.endswith('_l') else b
    br = None if bone is None else (r(bone) if isinstance(bone, str) else [(r(b), t) for b, t in bone])
    rel = kw.pop('relief', None); m = vec(-1, 1, 1)
    return [Part(name + '_l', prim, bone, relief=rel, **kw), Part(name + '_r', mirror(prim), br, relief=(lambda p: rel(p * m)) if rel else None, **kw)]


class Body:
    """One closed surface. `soft` = skin blend length in metres. `relief(p, W, body)` adds body-wide micro relief."""

    def __init__(self, name, parts, res, tris, soft=0.03, relief=None, slot='main', tag=None, margin=0.03):
        self.name, self.parts, self.res, self.tris, self.soft, self.relief, self.slot, self.tag, self.margin = name, parts, res, tris, soft, relief, slot, tag, margin
        self.adds = [i for i, q in enumerate(parts) if q.op == 'add']

    def _group(self, p, d, W, active, want, hi):
        parts = self.parts
        first = True
        for i in active:
            q = parts[i]; di = q.prim(p)
            if q.op == 'add':
                if W is not None:
                    W[:, i] = di
                if first:
                    d = di.astype(F); first = False
                else:
                    d = smin(d, di, q.k)
            elif not first:
                d = smax(d, -di, q.k)
        return d if not first else np.full(len(p), 9., F)

    def eval(self, P, cell=None, want=False, band=None):
        """Distance at P (N,3); with want=True also raw per-part distances. Spatially culled."""
        P = np.asarray(P, F); n = len(P)
        cell = cell or self.res * 14
        key = np.floor(P / cell).astype(np.int64); key -= key.min(0); dim = key.max(0) + 1
        kid = key[:, 0] * dim[1] * dim[2] + key[:, 1] * dim[2] + key[:, 2]
        order = np.argsort(kid, kind='stable'); sk = kid[order]
        starts = np.flatnonzero(np.r_[True, sk[1:] != sk[:-1]]); ends = np.r_[starts[1:], n]
        first = order[starts]
        cen = (np.floor(P[first] / cell) + .5) * cell
        rad = cell * .8661
        D = np.stack([q.prim(cen.astype(F)) for q in self.parts], 1)
        kmax = max(q.k for q in self.parts)
        lo = D[:, self.adds].min(1)
        d = np.empty(n, F); W = np.full((n, len(self.parts)), 9., F) if want else None
        lim = 1.2 * (lo + 2 * rad) + kmax + (self.soft * 5 if want else 0)
        lim = np.maximum(lim, lo + 2 * rad + kmax)
        for g in range(len(starts)):
            ix = order[starts[g]:ends[g]]
            if band is not None and abs(lo[g]) > rad * 1.3 + band and lo[g] > 0:
                d[ix] = lo[g]; continue
            act = [i for i in range(len(self.parts)) if (D[g, i] < lim[g] if self.parts[i].op == 'add' else D[g, i] < rad * 1.3 + self.parts[i].k * 1.5)]
            if want:
                w = np.full((len(ix), len(self.parts)), 9., F); d[ix] = self._group(P[ix], None, w, act, want, False); W[ix] = w
            else:
                d[ix] = self._group(P[ix], None, None, act, want, False)
        return (d, W) if want else d

    def part_weights(self, W, soft=None):
        """Normalised soft membership of each 'add' part (N, nparts)."""
        out = np.zeros_like(W); a = self.adds
        X = W[:, a]; m = X.min(1, keepdims=True)
        s = np.array([self.parts[i].soft or (soft or self.soft) for i in a], F)
        E = np.exp(-(X - m) / s); E[E < .015] = 0
        out[:, a] = E / E.sum(1, keepdims=True)
        return out

    def height(self, P, PW=None):
        if PW is None:
            PW = self.part_weights(self.eval(P, want=True)[1], self.soft * .35)
        h = np.zeros(len(P), F)
        for i, q in enumerate(self.parts):
            if q.relief is not None:
                m = PW[:, i] > .01
                if m.any():
                    h[m] += (PW[m, i] * q.relief(P[m])).astype(F)
        if self.relief is not None:
            h += self.relief(P, PW, self).astype(F)
        return h

    def bone_weights(self, P, bones):
        PW = self.part_weights(self.eval(P, want=True)[1])
        B = np.zeros((len(P), len(bones)), F)
        for i in self.adds:
            q = self.parts[i]; w = PW[:, i]
            if isinstance(q.bone, str):
                B[:, bones[q.bone]] += w
            else:
                t = q.prim.t(P); T = [x[1] for x in q.bone]
                for j, (b, _) in enumerate(q.bone):
                    B[:, bones[b]] += w * np.interp(t, T, [1. if jj == j else 0. for jj in range(len(T))]).astype(F)
        return B

    def bounds(self):
        """Coarse search for the bounding box."""
        if getattr(self, '_bb', None) is None:
            s = 0.06 if self.res < .012 else self.res * 6
            R = getattr(self, 'extent', 1.6)
            lo, hi = np.array([-R] * 3), np.array([R] * 3)
            if R > 2:
                lo[1] = -.5; hi[1] = R * 1.6
            g = [np.arange(lo[i], hi[i], s) for i in range(3)]
            G = np.stack(np.meshgrid(*g, indexing='ij'), -1).reshape(-1, 3).astype(F)
            D = np.min([self.parts[i].prim(G) for i in self.adds], 0)
            q = G[D < s * 1.0]
            self._bb = (q.min(0) - s * .9, q.max(0) + s * .9)
        return self._bb

    def polygonise(self, res=None):
        from skimage.measure import marching_cubes
        res = res or self.res; lo, hi = self.bounds()
        n = np.ceil((hi - lo) / res).astype(int) + 1
        ax = [lo[i] + np.arange(n[i]) * res for i in range(3)]
        V = np.empty(n, F); B = 16
        # evaluate in slabs to bound memory
        self.bounds()

        def slab(z):
            xs = ax[0][z:z + 32]
            G = np.stack(np.meshgrid(xs, ax[1], ax[2], indexing='ij'), -1).reshape(-1, 3).astype(F)
            V[z:z + 32] = self.eval(G, cell=res * B, band=res * 3).reshape(len(xs), n[1], n[2])
        pmap(slab, range(0, n[0], 32))
        v, f, _, _ = marching_cubes(V, 0.0, spacing=(res,) * 3)
        v = v + lo
        return v.astype(np.float64), f.astype(np.int64)

    def grad(self, P, e):
        K = np.array([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], F)
        return sum(k * self.eval(P + k * F(e))[:, None] for k in K) / (4 * e)

    def project(self, P, it=2, e=None):
        e = e or self.res * .5; P = np.asarray(P, F).copy()
        for _ in range(it):
            d = self.eval(P); g = self.grad(P, e); g2 = np.maximum((g * g).sum(1), .05)
            step = clamp(d / g2, -self.res * 6, self.res * 6)
            P -= g * step[:, None]
        return P
