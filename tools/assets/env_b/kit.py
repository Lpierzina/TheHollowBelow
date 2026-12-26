"""Modelling core for KIT B. Meshes are plain numpy triangle soups with per-corner uv/tint; Blender supplies quadric
decimation and BVH ray casting. UVs are metres with v pointing DOWN (glTF convention), grain along V."""
import os
os.environ.setdefault('OMP_NUM_THREADS', '2')
import json, struct, sys
import numpy as np
import bpy
from mathutils.bvhtree import BVHTree
from mathutils import Vector
from scipy.spatial import ConvexHull, HalfspaceIntersection, cKDTree
from skimage.measure import marching_cubes

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../../public/assets/props')
RNG = np.random.default_rng


def nz(a): return a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-12)
def sstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rgb(h):
    """'#rrggbb' sRGB to linear."""
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]); return np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


class Geo:
    """Triangle soup: v[n,3] f[m,3] uv[m,3,2] col[m,3,3] plus per-face mat, smoothing angle, part id, ao flag."""
    def __init__(s, v, f, mat='rock', ang=40, tint=(1, 1, 1), ao=1.0, wear=1.0):
        s.v = np.asarray(v, float).reshape(-1, 3); s.f = np.asarray(f, int).reshape(-1, 3); m = len(s.f)
        s.uv = np.zeros((m, 3, 2)); s.col = np.ones((m, 3, 3)) * np.asarray(tint, float)
        s.mat = np.full(m, mat, dtype=object); s.ang = np.full(m, float(ang)); s.part = np.zeros(m, int)
        s.ao = np.full(m, float(ao)); s.wear = np.full(m, float(wear))
    def copy(s):
        g = Geo.__new__(Geo)
        for k, x in s.__dict__.items(): setattr(g, k, x.copy())
        return g
    def tris(s): return len(s.f)
    def move(s, x=0, y=0, z=0): s.v = s.v + [x, y, z]; return s
    def scale(s, x, y=None, z=None):
        y = x if y is None else y; z = x if z is None else z; s.v = s.v * [x, y, z]
        if x * y * z < 0: s.f = s.f[:, ::-1]; s.uv = s.uv[:, ::-1]; s.col = s.col[:, ::-1]
        return s
    def rot(s, axis, deg):
        s.v = s.v @ rotm(axis, deg).T; return s
    def mx(s, M): s.v = s.v @ np.asarray(M).T; return s
    def tint(s, c): s.col = s.col * np.asarray(c, float); return s
    def setmat(s, m): s.mat[:] = m; return s
    def fn(s): a, b, c = s.v[s.f[:, 0]], s.v[s.f[:, 1]], s.v[s.f[:, 2]]; return np.cross(b - a, c - a) / 2
    def keep(s, m):
        for k in ('f', 'uv', 'col', 'mat', 'ang', 'part', 'ao', 'wear'): setattr(s, k, getattr(s, k)[m])
        return s
    def warp(s, fn): s.v = fn(s.v); return s
    def uvbox(s, grain=None, seed=None, keepmats=('glyph',)):
        """Per-face box projection in the current frame. grain: axis whose direction maps to V."""
        n = np.abs(s.fn()); P = s.v[s.f]; ax = n.argmax(1); sg = np.sign(np.take_along_axis(s.fn(), ax[:, None], 1)[:, 0]); sg[sg == 0] = 1
        U = np.zeros(P.shape[:2]); W = U.copy()
        for a in range(3):
            m = ax == a; g = grain
            if a == 0: u, w = -P[m, :, 2] * sg[m, None], -P[m, :, 1]
            elif a == 1: u, w = P[m, :, 0], P[m, :, 2] * sg[m, None]
            else: u, w = P[m, :, 0] * sg[m, None], -P[m, :, 1]
            if (g == 0 and a in (1, 2)) or (g == 2 and a == 0): u, w = w, -u
            U[m], W[m] = u, w
        o = RNG(seed).uniform(0, 7, 2) if seed is not None else (0, 0)
        k = ~np.isin(s.mat, keepmats); s.uv[k] = np.stack([U + o[0], W + o[1]], -1)[k]; return s


def rotm(axis, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a)
    if isinstance(axis, str): axis = dict(x=(1, 0, 0), y=(0, 1, 0), z=(0, 0, 1))[axis]
    x, y, z = nz(np.asarray(axis, float))
    return np.array([[c + x * x * (1 - c), x * y * (1 - c) - z * s, x * z * (1 - c) + y * s],
                     [y * x * (1 - c) + z * s, c + y * y * (1 - c), y * z * (1 - c) - x * s],
                     [z * x * (1 - c) - y * s, z * y * (1 - c) + x * s, c + z * z * (1 - c)]])


def align(d, up=(0, 1, 0)):
    """Rotation taking +Y onto d."""
    d = nz(np.asarray(d, float)); u = np.asarray(up, float); c = np.cross(u, d); s = np.linalg.norm(c)
    if s < 1e-6: return np.eye(3) if u @ d > 0 else rotm('x', 180)
    return rotm(c, np.degrees(np.arctan2(s, u @ d)))


def join(gs):
    gs = [g for g in gs if g is not None and len(g.f)]; r = Geo.__new__(Geo); o = p = 0; F = []; Pt = []
    for g in gs:
        F.append(g.f + o); o += len(g.v); Pt.append(g.part + p); p += g.part.max() + 1
    r.v = np.concatenate([g.v for g in gs]); r.f = np.concatenate(F); r.part = np.concatenate(Pt)
    for k in ('uv', 'col', 'mat', 'ang', 'ao', 'wear'): setattr(r, k, np.concatenate([getattr(g, k) for g in gs]))
    return r


# ---------------------------------------------------------------- primitives

def hull_pts(P, mat='rock', ang=40, **k):
    h = ConvexHull(P); f = h.simplices.copy(); a, b, c = (P[f[:, i]] for i in range(3))
    fl = (np.cross(b - a, c - a) * h.equations[:, :3]).sum(1) < 0; f[fl] = f[fl][:, ::-1]
    u, inv = np.unique(f, return_inverse=True); return Geo(P[u], inv.reshape(-1, 3), mat, ang, **k)


def hull_planes(N, D, mat='rock', ang=40, inner=(0, 0, 0), **k):
    P = HalfspaceIntersection(np.column_stack([N, -np.asarray(D)]), np.asarray(inner, float)).intersections
    P = P[np.isfinite(P).all(1)]; _, i = np.unique(np.round(P, 5), axis=0, return_index=True)
    return hull_pts(P[i], mat, ang, **k)


def block(sx, sy, sz, seed=0, bevel=.03, chip=.35, mat='masonry', tint=(1, 1, 1), skew=.012, var=.10, taper=0, uv='rand', ang=80, sym=False):
    """Hewn stone: an irregular convex solid (tilted faces, uneven bevels, broken corners), centred on the origin.
    chip: probability-ish amount of larger breaks. About 44-60 triangles."""
    r = RNG(seed); h = np.array([sx, sy, sz]) / 2; N = []; D = []
    for a in range(3):
        for s in (-1, 1):
            n = np.zeros(3); n[a] = s
            if not sym: n = n + r.normal(0, skew, 3)
            if a != 1 and taper: n[1] += taper
            n = nz(n); N.append(n); D.append(h[a] * (1 - (0 if sym else r.uniform(0, .012))))
    b = min(bevel, .3 * min(sx, sy, sz))
    for a in range(3):
        for s in (-1, 1):
            for t in (-1, 1):
                n = np.zeros(3); i, j = [k for k in range(3) if k != a]; n[i], n[j] = s, t
                q = np.full(3, .12); q[a] = min(.12, 1.1 * b / h[a]); n = n + (0 if sym else r.normal(0, 1, 3) * q); n = nz(n); c = np.zeros(3); c[i], c[j] = s * h[i], t * h[j]
                N.append(n); D.append(n @ c - b * (1 if sym else r.uniform(.5, 1.5)) * .75)
    big = min(sx, sy, sz)
    for s in np.array(np.meshgrid([-1, 1], [-1, 1], [-1, 1])).reshape(3, -1).T:
        n = nz(s + (0 if sym else r.normal(0, .35, 3))); c = s * h; amt = b * 1.5 if sym else b * r.uniform(1.1, 2.2)
        if r.uniform() < chip * .5: amt = big * r.uniform(.12, .30)
        N.append(n); D.append(n @ c - amt)
    for _ in range(r.poisson(chip * 1.2)):
        a = r.integers(3); i, j = [k for k in range(3) if k != a]; n = r.normal(0, .35, 3) * np.minimum(1, 1.2 * big / (2 * h)); c = np.zeros(3); s, t = r.choice([-1, 1], 2)
        n[i] += s; n[j] += t; n = nz(n); c[i], c[j] = s * h[i], t * h[j]; c[a] = r.choice([-1, 1]) * h[a]
        N.append(n); D.append(n @ c - big * r.uniform(.10, .24))
    N, D = np.array(N), np.array(D); ok = D > .45 * h.min(); g = hull_planes(N[ok], D[ok], mat, ang)
    v = r.uniform(-1, 1); g.tint(np.asarray(tint) * (1 + var * v) * (1 + np.array([.05, 0, -.05]) * r.uniform(-1, 1) * min(1, var * 8)))
    return g.uvbox(seed=seed if uv == 'rand' else None)


def box(sx, sy, sz, bevel=.02, mat='stone_carved', tint=(1, 1, 1), seed=0, **k):
    """Clean chamfered box for carved and cast pieces."""
    return block(sx, sy, sz, seed, bevel, 0, mat, tint, sym=True, var=0, **k)


def grid_faces(nu, nv, wrap):
    i, j = np.meshgrid(np.arange(nu if wrap else nu - 1), np.arange(nv - 1), indexing='ij'); i2 = (i + 1) % nu
    a, b, c, d = i * nv + j, i2 * nv + j, i2 * nv + j + 1, i * nv + j + 1
    return np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([a, c, d], -1).reshape(-1, 3)]), (i.ravel(), j.ravel())


def loft(rings, mat='rock', ang=50, cap0=True, cap1=True, tint=(1, 1, 1), uscale=1.0, seed=None, taper_uv=False, **k):
    """rings: [k, n, 3] closed loops, clockwise seen from the end (outward normals). u = arc length around, v = length."""
    R = np.asarray(rings, float); K, n = R.shape[:2]
    ctr = R.mean(1); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(ctr, axis=0), axis=1) + 1e-6)])
    per = np.linalg.norm(R - np.roll(R, 1, 1), axis=2).sum(1); circ = max(per.mean() if not taper_uv else per.max(), 1e-4) * uscale
    V = R.transpose(1, 0, 2).reshape(-1, 3); F, (i, j) = grid_faces(n, K, True); F = F[:, ::-1]
    u = np.stack([np.stack([i, i + 1, i + 1], -1), np.stack([i, i + 1, i], -1)]).reshape(-1, 3) / n * circ
    w = np.stack([np.stack([j, j, j + 1], -1), np.stack([j, j + 1, j + 1], -1)]).reshape(-1, 3)
    g = Geo(V, F, mat, ang, tint, **k); o = RNG(seed).uniform(0, 5, 2) if seed is not None else (0, 0)
    g.uv = np.stack([u[:, ::-1] + o[0], -L[w][:, ::-1] + o[1]], -1); gs = [g]
    for flag, q, e in ((cap0, 0, 1), (cap1, K - 1, -1)):
        if flag:
            P = np.vstack([R[q], ctr[q]]); f = np.array([[a, (a + 1) % n, n] for a in range(n)])
            c = Geo(P, f if e > 0 else f[:, ::-1], mat, ang, tint, **k); c.uvbox(seed=seed); gs.append(c)
    g = join(gs); g.part[:] = 0; return g


def lathe(prof, n=24, mat='stone_carved', rmod=None, a0=0, **k):
    """prof: [(radius, y)] bottom to top. rmod(theta, y) scales the radius."""
    t = -np.arange(n) / n * 2 * np.pi + a0; R = []
    for r, y in prof:
        rr = np.maximum(r, 1e-4) * (rmod(t, y) if rmod else 1); R.append(np.stack([rr * np.sin(t), np.full(n, float(y)), rr * np.cos(t)], -1))
    return loft(R, mat, **k)


def resample(P, m):
    """Catmull-Rom through P, m samples evenly in parameter."""
    P = np.asarray(P, float); n = len(P); Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); t = np.linspace(0, n - 1 - 1e-9, m); i = t.astype(int); f = (t - i)[:, None]
    a, b, c, d = Q[i], Q[i + 1], Q[i + 2], Q[i + 3]
    return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)


def tube(path, rad, n=7, mat='bark', bump=0, seed=0, flat=1.0, twist=0, **k):
    """Sweep a circle along path with parallel transported frames."""
    P = np.asarray(path, float); m = len(P); rad = np.interp(np.linspace(0, 1, m), np.linspace(0, 1, np.size(rad)), np.atleast_1d(rad)) if np.size(rad) != m else np.asarray(rad)
    T = nz(np.gradient(P, axis=0)); x = nz(np.cross(T[0], [0, 1, .02]) if abs(T[0][1]) < .95 else np.cross(T[0], [0, .02, 1])); R = []; r = RNG(seed); ph = r.uniform(0, 7)
    for i in range(m):
        x = nz(x - T[i] * (x @ T[i])); y = np.cross(T[i], x); a = -np.arange(n) / n * 2 * np.pi + twist * i
        q = rad[i] * (1 + bump * (np.sin(a * 2 + ph + i * .7) * .5 + r.normal(0, .5, n)))
        R.append(P[i] + np.outer(np.cos(a) * q, x) + np.outer(np.sin(a) * q * flat, y))
    return loft(R, mat, seed=seed, **k)


def sweep(sec, R, a0=0, a1=360, n=48, mat='stone_carved', ang=40, closed=None, axis='z', caps=True, **k):
    """Revolve a closed section [(dr, dz)] (counter-clockwise in r-z) at radius R around local Z: rings, arches, tyres."""
    full = abs(a1 - a0) >= 359.9; t = np.radians(np.linspace(a0, a1, n + 1)); t = t[:-1] if full else t; sec = np.asarray(sec, float); m = len(sec)
    # duplicate section points so every profile facet has straight uv
    per = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(sec, -1, 0) - sec, axis=1))]); gs = []
    V = np.stack([np.stack([(R + dr) * np.cos(t), (R + dr) * np.sin(t), np.full(len(t), dz)], -1) for dr, dz in sec], 1).reshape(-1, 3)
    F = []; U = []; nt = len(t)
    for i in range(nt if full else nt - 1):
        i2 = (i + 1) % nt; A0, A1 = np.radians(a0) + (np.radians(a1 - a0)) * i / n, np.radians(a0) + np.radians(a1 - a0) * (i + 1) / n
        for j in range(m):
            j2 = (j + 1) % m; a, b, c, d = i * m + j, i2 * m + j, i2 * m + j2, i * m + j2
            F += [[a, b, c], [a, c, d]]; u0, u1, v0, v1 = A0 * R, A1 * R, per[j], per[j + 1]; U += [[(v0, u0), (v0, u1), (v1, u1)], [(v0, u0), (v1, u1), (v1, u0)]]
    g = Geo(V, F, mat, ang, **k); g.uv = np.array(U)
    if not full and caps:
        c = sec.mean(0); 
        for e, i in ((0, 0), (1, nt - 1)):
            P = np.vstack([V[i * m:(i + 1) * m], [(R + c[0]) * np.cos(t[i]), (R + c[0]) * np.sin(t[i]), c[1]]]); f = np.array([[j, (j + 1) % m, m] for j in range(m)])
            q = Geo(P, f if e == 0 else f[:, ::-1], mat, ang, **k); q.uvbox(); gs.append(q)
    g = join([g] + gs); g.part[:] = 0
    if signed_volume(g) < 0: g.f = g.f[:, ::-1]; g.uv = g.uv[:, ::-1]
    return g


def signed_volume(g): a, b, c = (g.v[g.f[:, i]] for i in range(3)); return (a * np.cross(b, c)).sum() / 6


def rect(w, d, b=0):
    """Section rectangle w (radial) by d (axial), chamfer b, counter-clockwise."""
    x, y = w / 2, d / 2
    return [(-x, -y), (x, -y), (x, y), (-x, y)] if not b else [(-x + b, -y), (x - b, -y), (x, -y + b), (x, y - b), (x - b, y), (-x + b, y), (-x, y - b), (-x, -y + b)]


def extrude(poly, d, mat='bronze', bevel=0, ang=35, **k):
    """Extrude a simple polygon [(x, y)] counter-clockwise along Z, centred, optional chamfer."""
    from mathutils.geometry import tessellate_polygon
    P = np.asarray(poly, float); n = len(P)
    if ((P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]).sum()) < 0: P = P[::-1]
    e = nz(np.roll(P, -1, 0) - P); nrm = np.stack([e[:, 1], -e[:, 0]], -1); m = nz(nrm + np.roll(nrm, 1, 0)); q = 1 / np.maximum(.5, (m * nrm).sum(1))[:, None]
    I = P - m * q * bevel; L = [(I, -d / 2), (P, -d / 2 + bevel), (P, d / 2 - bevel), (I, d / 2)] if bevel else [(P, -d / 2), (P, d / 2)]
    V = np.concatenate([np.column_stack([p, np.full(n, z)]) for p, z in L]); F = []
    for l in range(len(L) - 1):
        for i in range(n): a, b = l * n + i, l * n + (i + 1) % n; F += [[a, b, b + n], [a, b + n, a + n]]
    T = np.array(tessellate_polygon([[Vector((*p, 0)) for p in I]])); a, b, c = (I[T[:, i]] for i in range(3))
    s = np.cross(np.c_[b - a, np.zeros(len(T))], np.c_[c - a, np.zeros(len(T))])[:, 2] < 0; T[s] = T[s][:, ::-1]
    F = np.concatenate([F, T[:, ::-1], T + n * (len(L) - 1)]); return Geo(V, F, mat, ang, **k).uvbox()


def plain(sx, sy, sz, mat='stone_carved', tint=(1, 1, 1), seed=0):
    """12-triangle box for thin fillets and hidden cores."""
    P = np.array([(x, y, z) for x in (-sx / 2, sx / 2) for y in (-sy / 2, sy / 2) for z in (-sz / 2, sz / 2)]); return hull_pts(P, mat, 20, tint=tint).uvbox(seed=seed)


def plate(w, h, d=.05, bevel=.02, mat='stone_carved', tint=(1, 1, 1), seed=0):
    """10-triangle raised panel facing +Z, front plane at z = 0."""
    g = glyph(w, h, 0, d, bevel, tint, mat); g.mat[:] = mat; return g.uvbox(seed=seed)


GN = 4
def glyph(w, h, cell, d=.05, bevel=.03, tint=(1, 1, 1), sides='stone_carved', crop=(0, 1), seed=0):
    """Raised glyph tile facing +Z, front plane at z = 0, centred in x and y. cell 0-15 on the sheet."""
    x, y = w / 2, h / 2; b = bevel; c, r = cell % GN, cell // GN; e = .004
    V = [(-x + b, -y + b, 0), (x - b, -y + b, 0), (x - b, y - b, 0), (-x + b, y - b, 0), (-x, -y, -b), (x, -y, -b), (x, y, -b), (-x, y, -b), (-x, -y, -d), (x, -y, -d), (x, y, -d), (-x, y, -d)]
    F = [(0, 1, 2), (0, 2, 3)]
    for a, b2 in ((0, 1), (1, 2), (2, 3), (3, 0)):
        F += [(a + 4, b2 + 4, b2), (a + 4, b2, a), (a + 8, b2 + 8, b2 + 4), (a + 8, b2 + 4, a + 4)]
    g = Geo(V, F, sides, 30, tint); g.uvbox(seed=seed); u0, u1, v0, v1 = (c + e + crop[0] * (1 - 2 * e)) / GN, (c + e + crop[1] * (1 - 2 * e)) / GN, (r + e) / GN, (r + 1 - e) / GN
    g.mat[:2] = 'glyph'; g.uv[0] = [(u0, v1), (u1, v1), (u1, v0)]; g.uv[1] = [(u0, v1), (u1, v0), (u0, v0)]
    return g


# ---------------------------------------------------------------- noise and signed distance sculpting

def noise3(P, seed=0):
    P = np.asarray(P, np.float32); r = RNG(seed); perm = r.permutation(256).astype(np.int32); perm = np.concatenate([perm, perm, perm]); G = nz(r.normal(size=(256, 3))).astype(np.float32)
    i = np.floor(P).astype(np.int32); f = P - i; i &= 255; s = f * f * f * (f * (f * 6 - 15) + 10); out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                g = G[perm[perm[perm[(i[..., 0] + a) & 255] + ((i[..., 1] + b) & 255)] + ((i[..., 2] + c) & 255)]]
                d = g[..., 0] * (f[..., 0] - a) + g[..., 1] * (f[..., 1] - b) + g[..., 2] * (f[..., 2] - c)
                out = out + d * (s[..., 0] if a else 1 - s[..., 0]) * (s[..., 1] if b else 1 - s[..., 1]) * (s[..., 2] if c else 1 - s[..., 2])
    return out * 1.6


def fbm3(P, octv=3, seed=0, gain=.5):
    o = 0; a = 1; t = 0
    for k in range(octv): o = o + a * noise3(P * 2 ** k + k * 17.3, seed + k); t += a; a *= gain
    return o / t


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def smax(a, b, k): return -smin(-a, -b, k)
def sd_ell(P, c, r, R=None):
    q = P - np.asarray(c, np.float32)
    if R is not None: q = q @ np.asarray(R, np.float32)
    r = np.asarray(r, np.float32); k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1); return k0 * (k0 - 1) / (k1 + 1e-9)
def sd_cap(P, a, b, r1, r2=None):
    """Tapered capsule."""
    r2 = r1 if r2 is None else r2; a = np.asarray(a, np.float32); b = np.asarray(b, np.float32); q = P - a; d = b - a
    h = np.clip((q @ d) / (d @ d), 0, 1); return np.linalg.norm(q - h[..., None] * d, axis=-1) - (r1 + (r2 - r1) * h)
def sd_box(P, c, h, r=.0, R=None):
    q = P - np.asarray(c, np.float32)
    if R is not None: q = q @ np.asarray(R, np.float32)
    q = np.abs(q) - np.asarray(h, np.float32) + r; return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r


def decimate(v, f, tris):
    if len(f) <= tris: return v, f
    me = bpy.data.meshes.new('t'); me.from_pydata(v.tolist(), [], f.tolist()); ob = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = tris / len(f); m.use_collapse_triangulate = True
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles()
    V = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', V); T = np.empty(len(e.loop_triangles) * 3, np.int32); e.loop_triangles.foreach_get('vertices', T)
    ob.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); return V.reshape(-1, 3).astype(float), T.reshape(-1, 3)


def sculpt(fn, lo, hi, res, tris, mat='rock', ang=48, tint=(1, 1, 1), floor=None, seed=0, uv=True, grain=None, **k):
    """Mesh a signed distance function: marching cubes, then quadric decimation to the triangle budget."""
    lo, hi = np.asarray(lo, np.float32), np.asarray(hi, np.float32); s = (hi - lo).max() / res; n = np.ceil((hi - lo) / s).astype(int) + 1
    ax = [lo[i] + np.arange(n[i], dtype=np.float32) * s for i in range(3)]; d = np.empty(n, np.float32)
    for a in range(0, n[0], 24):
        X = np.stack(np.meshgrid(ax[0][a:a + 24], ax[1], ax[2], indexing='ij'), -1); d[a:a + 24] = fn(X)
    d = np.pad(d, 1, constant_values=float(s)); v, f, _, _ = marching_cubes(d, 0); v = (v - 1) * s + lo; f = f[:, ::-1] if True else f
    v, f = decimate(v, f, tris); g = Geo(v, f, mat, ang, tint, **k)
    if signed_volume(g) < 0: g.f = g.f[:, ::-1]
    a = np.linalg.norm(g.fn(), axis=1); g.keep(a > 1e-9)
    if floor is not None: g.v[:, 1] = np.maximum(g.v[:, 1], floor); c = g.v[g.f][:, :, 1].max(1); g.keep(c > floor + 1e-3)
    return g.uvbox(grain, seed) if uv else g


def rock(size, seed, tris=700, planes=13, mat='rock', tint=(.72, .75, .77), rough=.018, strata=.5, res=56, soft=.10, flat_base=True, ang=58, sink=.42, chips=9):
    """Hand-hewn looking boulder: random cleavage planes, a second generation of smaller chips, strata ledges, split lines."""
    r = RNG(seed); sz = np.asarray(size, float) / 2; N = nz(r.normal(size=(planes, 3)) * [1, .75, 1]).astype(np.float32); D = r.uniform(.60, .95, planes).astype(np.float32)
    N = np.vstack([N, [nz(np.array([r.normal(0, .18), 1, r.normal(0, .18)]))]]).astype(np.float32); D = np.append(D, r.uniform(.72, .92)).astype(np.float32); tm = rotm(r.normal(size=3), r.uniform(6, 20)).astype(np.float32)
    cn = nz(r.normal(size=(chips, 3)) + [0, .3, 0]).astype(np.float32); cd = r.uniform(.70, .84, chips); ck = nz(r.normal(size=(2, 3))).astype(np.float32); co = r.uniform(-.3, .3, 2); m = sz.min(); sf = np.float32(sz)
    def f(P):
        q = P / sf; w = q + .09 * np.stack([noise3(q * 1.3, seed + i) for i in range(3)], -1)
        def cut(n, d, k): e = w @ n.T - d; return k * np.log(np.exp(np.clip(e / k, -40, 40)).sum(-1))
        d = np.maximum(cut(N, D, soft * .22), np.linalg.norm(w, axis=-1) - 1.08)
        for i in range(chips):                                  # conchoidal bites: a sphere shell scoops one corner each
            c = cn[i] * (1.05 + .55); d = smax(d, (cd[i] - .0) - np.linalg.norm(w - c, axis=-1) , .05)
        yy = (q @ tm)[..., 1] * 2.7 + .30 * noise3(q * 1.1, seed + 9); fr = yy - np.floor(yy); d = d + strata * .06 * (sstep(.0, .14, fr) * (1 - fr) - .4)
        for i in range(2): d = d + .06 * np.exp(-((w @ ck[i] - co[i] + .05 * noise3(q * 2.5, seed + 20 + i)) / .03) ** 2)
        return (d + rough * fbm3(q * 2.6, 2, seed + 5)) * m
    g = sculpt(f, -sz * 1.16, sz * 1.16, res, tris, mat, ang, tint, seed=seed, uv=False)
    if flat_base: g.move(0, sz[1] * sink, 0); g.keep(g.v[g.f][:, :, 1].max(1) > -.06); g.v[:, 1] = np.maximum(g.v[:, 1], -.12)
    return g.uvbox(seed=seed)


def paint(g, fn, mats=None):
    """Multiply tint by fn(points[n,3]) -> [n,3] or [n]."""
    P = g.v[g.f].reshape(-1, 3); c = np.asarray(fn(P), float); c = c[:, None] * np.ones(3) if c.ndim == 1 else c; c = c.reshape(-1, 3, 3)
    k = np.ones(len(g.f), bool) if mats is None else np.isin(g.mat, mats); g.col[k] *= c[k]; return g


def hexa(P8, b=.03, mat='stone_carved', tint=(1, 1, 1), seed=0, var=.10, jit=.006, ang=80, uv=True):
    """Chamfered hexahedron from 8 corners ordered by (x, y, z) bits: wedges, voussoirs, tapered blocks."""
    P = np.asarray(P8, float).reshape(2, 2, 2, 3); r = RNG(seed); Q = []
    for i in range(2):
        for j in range(2):
            for k in range(2):
                c = P[i, j, k]; e = [nz(P[1 - i, j, k] - c), nz(P[i, 1 - j, k] - c), nz(P[i, j, 1 - k] - c)]; q = b * r.uniform(.6, 1.5) if jit else b
                Q += [c + q * (e[0] + e[1]), c + q * (e[1] + e[2]), c + q * (e[0] + e[2])]
    Q = np.array(Q); Q += r.normal(0, jit, Q.shape) if jit else 0
    g = hull_pts(Q, mat, ang, tint=np.asarray(tint) * (1 + var * r.uniform(-1, 1))); return g.uvbox(seed=seed) if uv else g


def wedge(a0, a1, r0, r1, d, b=.04, gap=.012, z=0, **k):
    """Voussoir of a ring about Z between angles (degrees) and radii."""
    t = np.radians([a0, a1]); P = []
    for q, s in ((r0, 1), (r1, -1)):
        for i in (1, 0):
            g = gap / 2 * (1 if i == 0 else -1); v = np.array([np.cos(t[i]) * q, np.sin(t[i]) * q]) + g * np.array([-np.sin(t[i]), np.cos(t[i])])
            for w in (-d / 2, d / 2): P.append((*v, z + w))
    return hexa(P, b, **k)


def pebble(size, seed, mat='rock', tint=(.72, .75, .77), n=14):
    """Cheap broken stone: hull of a jittered ellipsoid."""
    r = RNG(seed); P = nz(r.normal(size=(n, 3))) * r.uniform(.8, 1.05, (n, 1)) * np.asarray(size) / 2
    return hull_pts(P, mat, 38, tint=np.asarray(tint) * r.uniform(.8, 1.12)).uvbox(seed=seed)


def bvh(g): return BVHTree.FromPolygons(g.v.tolist(), g.f.tolist(), epsilon=0)


def moss_on(g, n, seed, r0=.12, r1=.34, h=.05, tint=(.8, .9, .8), min_up=.6, region=None, seg=9, mat='moss'):
    """Cushions of moss draped over upward faces by ray casting."""
    r = RNG(seed); fn = g.fn(); A = np.linalg.norm(fn, axis=1); up = (fn[:, 1] / (A + 1e-9) > min_up) & (g.mat != mat); T = bvh(g); gs = []
    if region is not None: up &= region(g.v[g.f].mean(1))
    if not up.any(): return None
    p = A * up; p /= p.sum(); ids = r.choice(len(p), n, p=p)
    for k, i in enumerate(ids):
        w = r.dirichlet([1, 1, 1]); c = w @ g.v[g.f[i]]; R = r.uniform(r0, r1); ph = r.uniform(0, 7, 3); V = []; el = r.uniform(.6, 1); ea = r.uniform(0, 7)
        for ring, (q, up_) in enumerate(((0, 1), (.60, .74), (1, -.16))):
            for a in (np.arange(seg) / seg * 2 * np.pi if q else [0]):
                rr = q * R * (1 + .22 * np.sin(2 * a + ph[0]) + .16 * np.sin(3 * a + ph[1]) + r.normal(0, .07)); dx, dz = rr * np.cos(a), rr * np.sin(a) * el
                x, z = c[0] + dx * np.cos(ea) - dz * np.sin(ea), c[2] + dx * np.sin(ea) + dz * np.cos(ea)
                for sh in (1, .72, .5, .3, .12, 0):                # never drape over a drop: pull the rim in instead
                    X, Z = c[0] + (x - c[0]) * sh, c[2] + (z - c[2]) * sh; hit = T.ray_cast(Vector((X, c[1] + .25, Z)), Vector((0, -1, 0)), .9)
                    if hit[0] is not None and c[1] - hit[0].y < .10 + .3 * R * sh: break
                V.append((X, (hit[0].y if hit[0] is not None else c[1]) + h * up_ * (R / r1) ** .5, Z))
        F = [(0, 1 + (a + 1) % seg, 1 + a) for a in range(seg)]
        for a in range(seg): b = (a + 1) % seg; F += [(1 + a, 1 + b, 1 + seg + b), (1 + a, 1 + seg + b, 1 + seg + a)]
        m = Geo(V, F, mat, 75, np.asarray(tint) * r.uniform(.8, 1.15), wear=0); m.uv = m.v[m.f][:, :, [0, 2]] + r.uniform(0, 3, 2); gs.append(m)
    return join(gs)


# ---------------------------------------------------------------- finishing: normals, AO, colour, GLB

def corner_normals(g):
    fn = g.fn(); A = np.linalg.norm(fn, axis=1); un = fn / (A[:, None] + 1e-12); m = len(g.f)
    key = np.column_stack([np.round(g.v[g.f].reshape(-1, 3) * 5000).astype(np.int64), np.repeat(g.part, 3)]); _, grp = np.unique(key, axis=0, return_inverse=True); grp = grp.ravel()
    order = np.argsort(grp, kind='stable'); cnt = np.bincount(grp); st = np.concatenate([[0], np.cumsum(cnt)[:-1]]); c = cnt[grp]
    ci = np.repeat(np.arange(3 * m), c); off = np.arange(c.sum()) - np.repeat(np.cumsum(c) - c, c); cj = order[st[grp[ci]] + off]; fi, fj = ci // 3, cj // 3
    ok = ((un[fi] * un[fj]).sum(1) >= np.cos(np.radians(np.minimum(g.ang[fi], g.ang[fj]) + .01))) | (fi == fj)
    w = np.where(ok, A[fj] ** 1.5 + 1e-12, 0); N = np.zeros((3 * m, 3)); np.add.at(N, ci, un[fj] * w[:, None]); N = nz(N)
    # convexity per welded point: + on outer edges, - in creases
    P = g.v[g.f].reshape(-1, 3); vn = np.zeros((len(cnt), 3)); np.add.at(vn, grp, np.repeat(fn, 3, 0)); vn = nz(vn); cv = np.zeros(len(cnt)); cc = cv.copy()
    for a, b in ((0, 1), (1, 2), (2, 0)):
        i, j = grp[np.arange(m) * 3 + a], grp[np.arange(m) * 3 + b]; e = nz(P[np.arange(m) * 3 + a] - P[np.arange(m) * 3 + b])
        np.add.at(cv, i, (vn[i] * e).sum(1)); np.add.at(cc, i, 1); np.add.at(cv, j, -(vn[j] * e).sum(1)); np.add.at(cc, j, 1)
    return N.reshape(m, 3, 3), (cv / np.maximum(cc, 1))[grp].reshape(m, 3)


_h = np.arange(40) + .5; _phi = np.pi * (1 + 5 ** .5) * _h; _z = np.sqrt(1 - _h / 40); _r = np.sqrt(_h / 40)
HEMI = np.stack([_r * np.cos(_phi), _r * np.sin(_phi), _z], -1)


def bake_ao(P, Nn, occ, maxd, ground=None):
    T = bvh(occ); out = np.zeros(len(P)); a = np.where(np.abs(Nn[:, 1:2]) < .9, [[0, 1, 0]], [[1, 0, 0]]); X = nz(np.cross(a, Nn)); Y = np.cross(Nn, X); ray = T.ray_cast; e = maxd * .002 + .0015
    D = HEMI[None, :, 0, None] * X[:, None] + HEMI[None, :, 1, None] * Y[:, None] + HEMI[None, :, 2, None] * Nn[:, None]; O = P + Nn * e
    for i in range(len(P)):
        o = Vector(O[i]); s = 0.0; oy = O[i, 1]; dd = D[i].tolist()
        for d in dd:
            t = ray(o, d, maxd)[3]
            if ground is not None and d[1] < -1e-4:
                tg = (ground - oy) / d[1]
                if tg >= 0 and (t is None or tg < t): t = tg
            s += 1 if t is None or t >= maxd else (t / maxd) ** .7
        out[i] = s / len(dd)
    return out


def finish(g, occ=None, maxd=None, ground=0.0, ao_pow=1.15, ao_min=.10, wear=.20, cull=False):
    """Returns per-material vertex buffers. COLOR_0 = tint * AO * edge wear (linear)."""
    a = np.linalg.norm(g.fn(), axis=1); g.keep(a > 1e-8); occ = occ or g; ext = np.ptp(occ.v, 0).max(); maxd = maxd or np.clip(ext * .35, .12, 1.8)
    N, cv = corner_normals(g); P = g.v[g.f]; m = len(g.f)
    key = np.column_stack([np.round(P.reshape(-1, 3), 4), np.round(N.reshape(-1, 3), 2)]); _, ix, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    need = np.zeros(len(ix), bool); need[inv[np.repeat(g.ao > 0, 3)]] = True; ao = np.ones(len(ix)); pp, nn = P.reshape(-1, 3)[ix], N.reshape(-1, 3)[ix]
    ao[need] = bake_ao(pp[need], nn[need], occ, maxd, ground); ao = ao[inv].reshape(m, 3)
    if cull:                                                    # drop faces buried inside the stack
        cen = P.mean(1); un = nz(g.fn()); q = bake_ao(cen, un, occ, .6, None); dead = (ao.max(1) < .10) & (q < .10) & (g.ao > 0); g.keep(~dead); N, cv, P, ao = N[~dead], cv[~dead], P[~dead], ao[~dead]; m = len(g.f)
    A = ao_min + (1 - ao_min) * ao ** ao_pow; A = 1 + (A - 1) * g.ao[:, None]
    w = 1 - wear * g.wear[:, None] * (1 - np.clip(cv * 2.2, -.6, 1).clip(-1, 1)) * .5
    C = np.clip(g.col * (A * w)[..., None], 0, 1); prims = []
    for mat in sorted(set(g.mat)):
        k = g.mat == mat; pv = P[k].reshape(-1, 3).astype(np.float32); nv = N[k].reshape(-1, 3).astype(np.float32); uv = g.uv[k].reshape(-1, 2).copy()
        if mat != 'glyph':                                       # keep uv magnitudes small per part
            pt = np.repeat(g.part[k], 3); lo = np.full((pt.max() + 1, 2), 1e9); np.minimum.at(lo, pt, uv); uv -= np.floor(lo[pt] / 60) * 60
        cv8 = np.concatenate([np.round(C[k].reshape(-1, 3) * 255), np.full((k.sum() * 3, 1), 255)], 1).astype(np.uint8)
        key = np.column_stack([np.round(pv, 4), np.round(nv, 2), np.round(uv, 4), cv8]); _, ix, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        o = np.argsort(ix); rk = np.empty_like(o); rk[o] = np.arange(len(o)); ix = ix[o]; idx = rk[inv.ravel()]
        prims.append((mat, pv[ix], nz(nv[ix]).astype(np.float32), uv[ix].astype(np.float32), cv8[ix], idx))
    return prims


FALLBACK = dict(rock=(.4, .42, .42), masonry=(.42, .42, .38), stone_carved=(.55, .55, .5), moss=(.2, .32, .14), crystal=(.55, .9, .88), shroom_cap=(.6, .75, .72), shroom_stem=(.7, .66, .55),
                glow=(1, 1, 1), bronze=(.6, .43, .22), glyph=(.5, .5, .45), wood_aged=(.4, .28, .18), wood_planks=(.42, .3, .2), bark=(.3, .22, .16), leaf=(.25, .4, .2), rope=(.6, .5, .35), plaster=(.7, .66, .58), rock_cave=(.27, .29, .3), dirt_path=(.3, .22, .15), iron_worn=(.35, .35, .36))


def write_glb(path, nodes):
    """nodes: [{name, t, prims, children}] ; children share the structure."""
    B = bytearray(); J = dict(asset=dict(version='2.0', generator='HOLLOWBOUND kit B'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[]); mats = {}
    def acc(a, ct, ty, target, norm=False, mm=False):
        while len(B) % 4: B.append(0)
        J['bufferViews'].append(dict(buffer=0, byteOffset=len(B), byteLength=a.nbytes, target=target)); B.extend(a.tobytes())
        x = dict(bufferView=len(J['bufferViews']) - 1, componentType=ct, count=len(a), type=ty)
        if norm: x['normalized'] = True
        if mm: x['min'] = a.min(0).tolist(); x['max'] = a.max(0).tolist()
        J['accessors'].append(x); return len(J['accessors']) - 1
    def nrm(n):                                               # int8 normals padded to 4 bytes (KHR_mesh_quantization, native in three.js GLTFLoader)
        q = np.zeros((len(n), 4), np.int8); q[:, :3] = np.round(n * 127); i = acc(q, 5120, 'VEC3', 34962, True); J['bufferViews'][-1]['byteStride'] = 4; J['extensionsUsed'] = J['extensionsRequired'] = ['KHR_mesh_quantization']; return i
    def mat(n):
        if n not in mats: mats[n] = len(J['materials']); J['materials'].append(dict(name=n, pbrMetallicRoughness=dict(baseColorFactor=[*FALLBACK.get(n, (.5, .5, .5)), 1], metallicFactor=.8 if n == 'bronze' else 0, roughnessFactor=.8)))
        return mats[n]
    def add(nd):
        x = dict(name=nd['name']); i = len(J['nodes']); J['nodes'].append(x)
        if nd.get('t') is not None and np.any(np.abs(nd['t']) > 1e-9): x['translation'] = [float(q) for q in nd['t']]
        if nd.get('prims'):
            ps = []
            for m, p, n, u, c, idx in nd['prims']:
                at = dict(POSITION=acc(p, 5126, 'VEC3', 34962, mm=True), NORMAL=nrm(n), TEXCOORD_0=acc(u, 5126, 'VEC2', 34962), COLOR_0=acc(c, 5121, 'VEC4', 34962, True))
                ii = idx.astype(np.uint16 if len(p) < 65535 else np.uint32); ps.append(dict(attributes=at, indices=acc(ii, 5123 if ii.dtype == np.uint16 else 5125, 'SCALAR', 34963), material=mat(m)))
            J['meshes'].append(dict(name=nd['name'], primitives=ps)); x['mesh'] = len(J['meshes']) - 1
        ch = [add(c) for c in nd.get('children', [])]
        if ch: x['children'] = ch
        return i
    for nd in nodes: J['scenes'][0]['nodes'].append(add(nd))
    while len(B) % 4: B.append(0)
    J['buffers'] = [dict(byteLength=len(B))]; js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(B)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(B), b'BIN\0') + bytes(B))


# ---------------------------------------------------------------- prop registry

PROPS = {}
def cbox(cx, cy, cz, hx, hy, hz, yaw=0): return dict(c=[round(float(q), 3) for q in (cx, cy, cz)], h=[round(float(q), 3) for q in (hx, hy, hz)], yaw=round(float(yaw), 4))


def auto_boxes(g, slices=2, shrink=.88, lo=0.0, hi=None):
    """Stacked oriented boxes fitted to horizontal slices."""
    P = g.v[g.f].mean(1); W = np.linalg.norm(g.fn(), axis=1); hi = hi or np.percentile(g.v[:, 1], 99); out = []
    for k in range(slices):
        a, b = lo + (hi - lo) * k / slices, lo + (hi - lo) * (k + 1) / slices; V = g.v[(g.v[:, 1] >= a - .05) & (g.v[:, 1] <= b + .05)]
        if len(V) < 4: continue
        best = None
        for d in range(0, 90, 6):
            t = np.radians(d); x, z = V[:, 0] * np.cos(t) - V[:, 2] * np.sin(t), V[:, 0] * np.sin(t) + V[:, 2] * np.cos(t)
            x0, x1, z0, z1 = np.percentile(x, 4), np.percentile(x, 96), np.percentile(z, 4), np.percentile(z, 96)
            if best is None or (x1 - x0) * (z1 - z0) < best[0]: best = ((x1 - x0) * (z1 - z0), t, x0, x1, z0, z1)
        _, t, x0, x1, z0, z1 = best; mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
        out.append(cbox(mx * np.cos(t) + mz * np.sin(t), (a + b) / 2, -mx * np.sin(t) + mz * np.cos(t), max(.03, (x1 - x0) / 2 * shrink), (b - a) / 2, max(.03, (z1 - z0) / 2 * shrink), t))
    return out


def prop(fn):
    """Decorator. fn returns dict(geo=Geo, col=[...], kids={name: (pivot, Geo|None, kids)}, **finish options)."""
    PROPS[fn.__name__] = fn; return fn


MATERIALS = {k: dict(tile_m=v, set=k) for k, v in dict(rock_cave=2.5, rock_cliff=6.0, rock=2.0, masonry=2.4, paving=2.4, stone_carved=2.0, moss=1.0, bronze=1.0, crystal=1.2, shroom_cap=1.0, shroom_stem=1.0).items()}
MATERIALS['crystal']['emissive'] = MATERIALS['shroom_cap']['emissive'] = 'albedo x COLOR_0, intensity about 0.9'
MATERIALS['glow'] = dict(set=None, unlit='COLOR_0')
MATERIALS['glyph'] = dict(set='stone_carved', repeat=1.7, normal='glyphs_nrm (repeat 1)', emissive='glyphs_mask (repeat 1) x COLOR_0 x teal #35ffd0, intensity about 2.2; 0 for dormant', cells='4x4, index = row * 4 + column, row 0 at the top')
CONVENTIONS = dict(units='metres, Y up, front is +Z, origin at base centre unless the note says otherwise; stalactites, root_curtain and vine_hanging hang from y=0',
    textures='load with flipY=false and RepeatWrapping, repeat = 1 / tile_m, normalScale = (1, -1), as GLTFLoader does; UV is in metres; glyph UVs address the sheet directly',
    colliders='c = centre, h = half extents, yaw = radians about +Y; prop space; static parts only, closed door and panel boxes are given in the notes', children='pivot is in the space of the top-level prop parent; motion describes the axis')


def build(kit, names=None):
    import time
    nodes = []; meta = {}; tot = 0
    for n, fn in PROPS.items():
        if names and n not in names: continue
        t0 = time.time(); r = fn(); r = r if isinstance(r, dict) else dict(geo=r); opt = {k: r[k] for k in ('maxd', 'ground', 'ao_pow', 'ao_min', 'wear', 'cull') if k in r}; cnt = 0; lo, hi = np.full(3, 1e9), np.full(3, -1e9)
        def mk(name, piv, geo, kids, base, o):
            nonlocal cnt, lo, hi
            nd = dict(name=name, t=piv, children=[]); b = base + np.asarray(piv, float)
            if geo is not None and len(geo.f):
                nd['prims'] = finish(geo, **o); cnt += sum(len(p[5]) // 3 for p in nd['prims']); lo = np.minimum(lo, geo.v.min(0) + b); hi = np.maximum(hi, geo.v.max(0) + b)
            for kn, kv in (kids or {}).items(): nd['children'].append(mk(kn, kv[0], kv[1], kv[2] if len(kv) > 2 else None, b, dict(ground=None, ao_min=.25)))
            return nd
        nodes.append(mk(n, (0, 0, 0), r['geo'], r.get('kids'), np.zeros(3), opt)); tot += cnt
        meta[n] = dict(kit=kit, tris=cnt, aabb=dict(min=np.round(lo, 3).tolist(), max=np.round(hi, 3).tolist()), colliders=r.get('col', []))
        if r.get('kids'):
            def ls(k, p): return {a: dict(parent=p, pivot=[round(float(q), 3) for q in b[0]]) | ({} if len(b) < 4 else dict(motion=b[3])) for a, b in k.items()}
            ch = ls(r['kids'], n)
            for a, b in r['kids'].items():
                if len(b) > 2 and b[2]: ch |= ls(b[2], a)
            meta[n]['children'] = ch
        if r.get('note'): meta[n]['note'] = r['note']
        print(f'{n:22s} {cnt:6d} tris  {time.time() - t0:5.1f}s  size {np.round(hi - lo, 2)}', flush=True)
    out = os.environ.get('KIT_OUT') or os.path.join(OUT, kit + '.glb'); os.makedirs(os.path.dirname(out), exist_ok=True); write_glb(out, nodes)
    print(kit, 'total', tot, 'tris', os.path.getsize(out) // 1024, 'KB', out)
    if not names:
        p = os.path.join(HERE, 'props.json'); J = json.load(open(p)) if os.path.exists(p) else {}; J.setdefault('props', {}); J['props'] = {k: v for k, v in J['props'].items() if v['kit'] != kit} | meta
        J = dict(conventions=CONVENTIONS, materials=MATERIALS, props=J['props'])
        json.dump(J, open(p, 'w'), indent=None, separators=(',', ':'))
    return nodes
