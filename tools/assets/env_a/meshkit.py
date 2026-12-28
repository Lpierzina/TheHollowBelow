"""Small numpy modelling kit for HOLLOWBOUND props: hewn timber, forged iron, cloth, rope, stone, foliage.

Axes are glTF axes (Y up, metres). UVs are metric with V up; the writer flips V to the glTF convention.
Every primitive writes tint into COLOR_0; `bake` multiplies ray-cast occlusion and ground grime on top.
"""
import json, struct
import numpy as np
from contextlib import contextmanager
from scipy.spatial import ConvexHull

LIB = {  # fallback factors so the file reads sensibly in viewers that do not bind the tiling sets
    'glyph': (.24, .24, .23, .85, 0), 'rock_cave': (.16, .16, .17, .95, 0), 'shroom_cap': (.10, .50, .45, .6, 0), 'shroom_stem': (.45, .50, .45, .7, 0),
    'wood_aged': (.24, .16, .10, .85, 0), 'wood_planks': (.25, .17, .11, .85, 0), 'iron_worn': (.18, .15, .13, .5, .8), 'canvas': (.45, .35, .22, .9, 0),
    'roof_shingle': (.18, .14, .12, .9, 0), 'plaster': (.50, .40, .27, .9, 0), 'straw': (.46, .29, .10, .85, 0), 'rope': (.34, .22, .11, .9, 0),
    'leaf': (.10, .15, .05, .75, 0), 'bark': (.15, .10, .07, .95, 0), 'rock': (.18, .18, .18, .9, 0), 'masonry': (.22, .20, .18, .9, 0),
    'stone_carved': (.24, .24, .23, .85, 0), 'glow': (1, .62, .25, 1, 0), 'bronze': (.40, .26, .12, .45, .9), 'water_plain': (.02, .08, .09, .05, 0),
    'moss': (.10, .14, .05, .95, 0), 'crystal': (.1, .6, .5, .2, 0), 'grass': (.12, .15, .05, .85, 0), 'gravel': (.18, .16, .15, .95, 0), 'cobble': (.20, .17, .14, .85, 0), 'dirt_path': (.24, .16, .10, .95, 0), 'paving': (.2, .19, .18, .85, 0)}

# linear tints (multiply the tiling albedo)
DARK, MID, GREY, WARM, PALE = (.46, .43, .42), (.76, .74, .72), (.70, .73, .76), (1, .86, .70), (1, .97, .92)
CUT = (1, .90, .74)
AMBER, FORGE = (1.0, .56, .18), (1.0, .34, .08)


def V3(*a):
    return np.array(a if len(a) == 3 else a[0], float)


def unit(v):
    v = np.asarray(v, float)
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


def rot(rx=0, ry=0, rz=0):
    """Degrees, applied X then Z then Y."""
    a, b, c = np.radians([rx, ry, rz])
    X = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    Y = np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]])
    Z = np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]])
    return Y @ Z @ X


def frame(p0, p1, up=None):
    z = unit(p1 - p0)
    if up is None:
        up = V3(0, 1, 0) if abs(z[1]) < .85 else V3(0, 0, -1) * (1 if z[1] > 0 else -1)
    x = unit(np.cross(up, z))
    return x, np.cross(z, x), z


class Prop:
    def __init__(self, name, seed=None, ground=True, ao=1.0, grime=.35):
        self.name = name
        self.r = np.random.default_rng(sum(ord(c) * 31 ** (i % 6) for i, c in enumerate(name)) if seed is None else seed)
        self.parts, self.children, self.cols = {}, [], []
        self.M = np.eye(4)
        self.ground, self.ao, self.grime = ground, ao, grime
        self.pivot = V3(0, 0, 0)
        self.meta = {}
        self.dull = 1.0

    # -- transforms -------------------------------------------------------
    @contextmanager
    def at(self, x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1.0):
        old = self.M
        m = np.eye(4)
        m[:3, :3] = rot(rx, ry, rz) * s
        m[:3, 3] = (x, y, z)
        self.M = old @ m
        yield self
        self.M = old

    def child(self, name, pivot, **meta):
        c = Prop(name, ground=False, grime=0)
        c.pivot = V3(*pivot)
        self.children.append(c)
        if meta:
            self.meta.setdefault('moving', {})[name] = dict(pivot=[round(float(v), 3) for v in pivot], **meta)
        return c

    def col(self, x, y, z, hx, hy, hz, yaw=0, walk=False):
        d = dict(c=[round(float(v), 3) for v in (x, y, z)], h=[round(float(v), 3) for v in (hx, hy, hz)], yaw=yaw)
        if walk:
            d['walk'] = True
        self.cols.append(d)

    # -- raw --------------------------------------------------------------
    def add(self, mat, P, T, UV=None, N=None, C=(1, 1, 1), flat=False):
        P, T = np.asarray(P, float), np.asarray(T, int).reshape(-1, 3)
        C = np.broadcast_to(np.asarray(C, float), (len(P), 3)) if np.ndim(C) == 1 else np.asarray(C, float)
        if flat:
            idx = T.ravel()
            P, C = P[idx], C[idx]
            UV = None if UV is None else np.asarray(UV, float)[idx]
            N = None
            T = np.arange(len(P)).reshape(-1, 3)
        if N is None:
            fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
            N = np.zeros_like(P)
            for k in range(3):
                np.add.at(N, T[:, k], fn)
            N = unit(N)
        if UV is None:                                   # metric box projection
            a = np.abs(N)
            ax = a.argmax(1)
            UV = np.where((ax == 0)[:, None], P[:, [2, 1]], np.where((ax == 1)[:, None], P[:, [0, 2]], P[:, [0, 1]]))
            UV = UV + self.r.random(2)
        R = self.M[:3, :3]
        P2 = P @ R.T + self.M[:3, 3]
        N2 = unit(np.asarray(N, float) @ np.linalg.inv(R))
        if np.linalg.det(R) < 0:
            T = T[:, ::-1]
        self.parts.setdefault(mat, []).append([P2, N2, np.asarray(UV, float), np.clip(C * self.dull if mat != 'glow' else C, 0, 1), T])

    def shade(self, tint, var=.10):
        """Per-piece tone variation around a tint."""
        k = 1 + self.r.uniform(-var, var)
        h = self.r.uniform(-var, var) * .35
        return np.clip(np.array(tint, float) * k * np.array([1 + h, 1, 1 - h]), 0, 1)

    # -- timber -----------------------------------------------------------
    def beam(self, p0, p1, w=.25, h=None, mat='wood_aged', bev=.022, seg=2, rough=1.0, bend=None, roll=0, tint=MID, ends='cut',
             taper=1.0, up=None, board=False, var=.10, sag=0):
        """Hewn timber: chamfered rectangular section whose corners wander along the length."""
        p0, p1 = V3(p0), V3(p1)
        h = w if h is None else h
        r = self.r
        L = np.linalg.norm(p1 - p0)
        x, y, z = frame(p0, p1, up)
        if roll:
            c, s = np.cos(np.radians(roll)), np.sin(np.radians(roll))
            x, y = x * c + y * s, y * c - x * s
        ends = (ends, ends) if isinstance(ends, str) else ends
        bev = min(bev, w * .3, h * .3)
        ts = np.linspace(0, 1, seg + 1)
        ts[1:-1] += r.uniform(-.25, .25, seg - 1) / seg
        rings = [(t, 1.0) for t in ts]
        inset = min(bev * .8, L * .2)
        if ends[0] == 'cut':
            rings = [(0, 0.)] + [(max(t, inset / L), 1.) for t in ts]
        if ends[1] == 'cut':
            rings = [(min(t, 1 - inset / L), k) for t, k in rings] + [(1, 0.)]
        bend = L * .008 if bend is None else bend
        bx, by = r.uniform(-1, 1, 2) * bend * rough
        if board:
            by *= .5
        jw = .024 * min(w, h) ** .6 * rough
        P, N, UV, C = [], [], [], []
        u0, v0 = r.random(2)
        if board:                                         # keep a plank inside one board of the tiling set
            k = r.integers(0, 5)
            u0 = k * .2 + .009
        tone = self.shade(tint, var)
        per = np.cumsum([0, h, bev * .7, w, bev * .7, h, bev * .7, w, bev * .7])
        for t, full in rings:
            tw, th = w * (1 + (taper - 1) * t) / 2, h * (1 + (taper - 1) * t) / 2
            cs = bev * r.uniform(.45, 1.7, 4) if rough else np.full(4, bev)
            q = r.normal(0, jw, (4, 2)) * [1, 1] * (rough > 0) if full else np.zeros((4, 2))
            q = np.clip(q, -.12 * min(w, h), .12 * min(w, h))
            if not full:
                tw, th = tw - inset * .8, th - inset * .8
                cs = cs * .8
            a = [(tw + q[0, 0], -th + cs[0] + q[0, 1]), (tw + q[1, 0], th - cs[1] + q[1, 1]), (tw - cs[1] + q[1, 0], th + q[1, 1]), (-tw + cs[2] + q[2, 0], th + q[2, 1]),
                 (-tw + q[2, 0], th - cs[2] + q[2, 1]), (-tw + q[3, 0], -th + cs[3] + q[3, 1]), (-tw + cs[3] + q[3, 0], -th + q[3, 1]), (tw - cs[0] + q[0, 0], -th + q[0, 1])]
            a.append(a[0])
            a = np.array(a)
            c = p0 + z * (t * L) + x * bx * np.sin(np.pi * t) + y * (by * np.sin(np.pi * t) - sag * np.sin(np.pi * t))
            ring = c + a[:, :1] * x + a[:, 1:] * y
            P.append(ring)
            n = np.array([x, x, y, y, -x, -x, -y, -y, x])
            if not full:
                n = unit(n + (z if t > .5 else -z) * .55)
            N.append(n)
            if board:
                uu = np.interp(per, [0, per[1], per[3], per[5], per[8]], [0, .012, .17, .182, .182]) if w >= h else np.interp(per, [0, h, per[-1]], [0, .18, .18])
                uu = np.array([.010, .006, .010, .176, .176, .172, .176, .010, .010]) if w >= h else np.array([.01, .176, .18, .172, .176, .01, .006, .012, .01])
                UV.append(np.stack([u0 + uu * 1.0, np.full(9, v0 + t * L)], -1))
            else:
                UV.append(np.stack([u0 + per, np.full(9, v0 + t * L)], -1))
            cc = tone * (1 + r.uniform(-.05, .05, (9, 1)))
            cc[8] = cc[0]
            if not full:
                cc = cc * 1.06
            C.append(cc)
        m = len(rings)
        T = []
        for j in range(m - 1):
            for i in range(8):
                a, b = j * 9 + i, j * 9 + i + 1
                T += [(a, b, b + 9), (a, b + 9, a + 9)]
        P, N, UV, C = map(np.concatenate, (P, N, UV, C))
        for e, j, sgn in ((0, 0, -1), (1, m - 1, 1)):
            if ends[e] == 'none':
                continue
            idx = np.arange(j * 9, j * 9 + 8)
            base = P[idx].copy()
            if ends[e] == 'broken':
                k = r.uniform(-.2, 1, 8) * min(max(w, h) * 1.1, L * .3)
                k = np.where(r.random(8) < .35, k * 1.5, k * .6)
                P[idx] += np.outer(k, z) * sgn * .8
                P[j * 9 + 8] = P[j * 9]
                UV[idx, 1] += k * sgn * .8
                UV[j * 9 + 8, 1] = UV[j * 9, 1]
                base = P[idx].copy()
                mid = base.mean(0) - z * sgn * min(w, h) * r.uniform(.1, .5) + x * r.uniform(-.2, .2) * w
                o = len(P)
                rel = np.vstack([base, mid]) - p0
                P = np.vstack([P, base, mid])
                N = np.vstack([N, np.tile(z * sgn, (9, 1))])
                UV = np.vstack([UV, np.stack([rel @ x + u0, rel @ z * .6 + rel @ y + v0], -1)])
                C = np.vstack([C, np.clip(np.tile(self.shade(CUT), (9, 1)) * np.r_[np.full(8, 1), .55][:, None], 0, 1)])
                for i in range(8):
                    q = (o + i, o + (i + 1) % 8, o + 8)
                    T.append(q if sgn > 0 else q[::-1])
                continue
            o = len(P)
            rel = base - p0
            P = np.vstack([P, base])
            N = np.vstack([N, np.tile(z * sgn, (8, 1))])
            UV = np.vstack([UV, np.stack([rel @ (x if w < h else y) * .7 + u0 + (.05 if board else .3), rel @ (y if w < h else x) * .7 + v0], -1)])
            C = np.vstack([C, np.tile(np.clip(tone * 1.04, 0, 1), (8, 1))])
            for i in range(1, 7):
                q = (o, o + i, o + i + 1)
                T.append(q if sgn > 0 else q[::-1])
        self.add(mat, P, T, UV, N, C)
        return p0, p1

    def plank(self, p0, p1, w=.2, h=.035, **k):
        k.setdefault('bev', .007)
        k.setdefault('seg', 1)
        k.setdefault('ends', 'flat')
        k.setdefault('board', True)
        k.setdefault('mat', 'wood_planks')
        k.setdefault('var', .16)
        k.setdefault('rough', .6)
        self.beam(p0, p1, w, h, **k)

    def bar(self, p0, p1, w, h, n, mat='wood_aged', tint=MID, var=.08, caps=False, back=False):
        """Low-cost batten lying on a surface with normal n: front face and two flanks, 6 triangles."""
        p0, p1, n = V3(p0), V3(p1), unit(V3(n))
        z = unit(p1 - p0)
        x = unit(np.cross(n, z)) * w / 2
        L = np.linalg.norm(p1 - p0)
        t = n * h
        c = min(h * .5, w * .18)
        xi = x * (1 - 2 * c / w)
        pr = [(x, unit(x)), (xi + t, unit(unit(x) * .35 + n)), (-xi + t, unit(-unit(x) * .35 + n)), (-x, -unit(x))]
        P = [q + o for q in (p0, p1) for o, _ in pr]
        N = [k for _ in (0, 1) for _, k in pr]
        u0, v0 = self.r.random(2)
        UV = [(u0 + a, v0 + b) for b in (0, L) for a in (0, h, h + w, 2 * h + w)]
        T = [t_ for i in range(3) for t_ in ((i, i + 4, i + 5), (i, i + 5, i + 1))]
        P = np.array(P)
        if np.cross(P[4 + 1] - P[1], P[5 + 1] - P[1]) @ n < 0:
            T = [q[::-1] for q in T]
        col = self.shade(tint, var)
        self.add(mat, P, T, UV, N, col)
        for k, d in ((0, -z), (4, z)) if caps else ():
            q, t_ = P[k:k + 4], np.array([(0, 1, 2), (0, 2, 3)])
            if np.cross(q[1] - q[0], q[2] - q[0]) @ d < 0:
                t_ = t_[:, ::-1]
            self.add(mat, q, t_, [(u0, v0), (u0, v0 + h), (u0 + w, v0 + h), (u0 + w, v0)], np.tile(d, (4, 1)), col * 1.05)
        if back:
            q, t_ = P[[0, 3, 7, 4]], np.array([(0, 1, 2), (0, 2, 3)])
            if np.cross(q[1] - q[0], q[2] - q[0]) @ n > 0:
                t_ = t_[:, ::-1]
            self.add(mat, q, t_, [(u0, v0), (u0 + w, v0), (u0 + w, v0 + L), (u0, v0 + L)], np.tile(-n, (4, 1)), col * .8)

    def stick(self, p0, p1, w, mat='wood_aged', tint=MID, up=None):
        """Plain four-sided rod without caps, 8 triangles."""
        p0, p1 = V3(p0), V3(p1)
        x, y, z = frame(p0, p1, up)
        L = np.linalg.norm(p1 - p0)
        u0, v0 = self.r.random(2)
        P, N, UV, T = [], [], [], []
        for i, (a, c) in enumerate(((x, y), (y, -x), (-x, -y), (-y, x))):
            for q, v in ((p0, 0), (p1, L)):
                for s in (-1, 1):
                    P.append(q + (a + c * s) * w / 2)
                    N.append(unit(a + c * s * .35))
                    UV.append((u0 + (i + (s > 0)) * w, v0 + v))
            o = i * 4
            T += [(o, o + 1, o + 3), (o, o + 3, o + 2)]
        self.add(mat, P, T, UV, N, self.shade(tint))

    def block(self, c, size, mat='wood_aged', axis=0, **k):
        """Bevelled box centred at c, grain along the chosen axis."""
        c, size = V3(c), V3(size)
        d = np.zeros(3)
        d[axis] = size[axis] / 2
        k.setdefault('seg', 1)
        k.setdefault('bend', 0)
        if axis == 0:
            w, h = size[2], size[1]
        elif axis == 1:
            w, h = size[0], size[2]
        else:
            w, h = size[0], size[1]
        self.beam(c - d, c + d, w, h, mat, **k)

    # -- round things -----------------------------------------------------
    def tube(self, pts, rad, sides=6, mat='iron_worn', tint=(1, 1, 1), closed=False, cap=True, var=.06, squash=1.0, repeat=None, up=None):
        pts = np.asarray(pts, float)
        n = len(pts)
        rad = np.broadcast_to(np.asarray(rad, float), n)
        if closed:
            tan = unit(np.roll(pts, -1, 0) - np.roll(pts, 1, 0))
        else:
            tan = unit(np.gradient(pts, axis=0))
        a = V3(up) if up is not None else (V3(0, 1, 0) if abs(tan[0][1]) < .9 else V3(1, 0, 0))
        x = unit(np.cross(a, tan[0]))
        X = []
        for t in tan:
            x = unit(x - t * (x @ t))
            X.append(x)
        X = np.array(X)
        Y = np.cross(tan, X)
        if closed:                                       # undo the accumulated twist
            e = X[-1] - tan[0] * (X[-1] @ tan[0])
            ang = np.arctan2(np.cross(X[0], unit(e)) @ tan[0], X[0] @ unit(e))
            for i in range(n):
                q = -ang * i / n
                X[i], Y[i] = X[i] * np.cos(q) + Y[i] * np.sin(q), Y[i] * np.cos(q) - X[i] * np.sin(q)
        circ = 2 * np.pi * rad.mean()
        if mat == 'rope' or repeat:
            rp = repeat or .125
            circ = rp * max(1, round(circ / rp))
        th = np.linspace(0, 2 * np.pi, sides + 1)
        seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([pts, pts[:1]]) if closed else pts, axis=0), axis=1))]
        m = n + 1 if closed else n
        u0, v0 = self.r.random(2)
        tone = self.shade(tint, var)
        P, N, UV = [], [], []
        for j in range(m):
            i = j % n
            d = np.cos(th)[:, None] * X[i] + np.sin(th)[:, None] * Y[i] * squash
            P.append(pts[i] + d * rad[i])
            N.append(unit(np.cos(th)[:, None] * X[i] * squash + np.sin(th)[:, None] * Y[i]))
            UV.append(np.stack([u0 + th / (2 * np.pi) * circ, np.full(sides + 1, v0 + seg[j])], -1))
        P, N, UV = map(np.concatenate, (P, N, UV))
        T = []
        s1 = sides + 1
        for j in range(m - 1):
            for i in range(sides):
                a, b = j * s1 + i, j * s1 + i + 1
                T += [(a, b, b + s1), (a, b + s1, a + s1)]
        if cap and not closed:
            for j, sgn in ((0, -1), (n - 1, 1)):
                if rad[j] < 1e-4:
                    continue
                o = len(P)
                ring = P[j * s1:j * s1 + sides]
                P = np.vstack([P, ring])
                N = np.vstack([N, np.tile(tan[j] * sgn, (sides, 1))])
                UV = np.vstack([UV, np.stack([(ring - pts[j]) @ X[j] + u0, (ring - pts[j]) @ Y[j] + v0], -1)])
                for i in range(1, sides - 1):
                    q = (o, o + i, o + i + 1)
                    T.append(q if sgn > 0 else q[::-1])
        self.add(mat, P, T, UV, N, np.tile(tone, (len(P), 1)))

    def log(self, p0, p1, r0, r1=None, sides=8, seg=2, mat='bark', tint=MID, bend=.02, cut=CUT):
        """Round timber with pale sawn ends."""
        p0, p1 = V3(p0), V3(p1)
        r1 = r0 if r1 is None else r1
        t = np.linspace(0, 1, seg + 1)
        x, y, z = frame(p0, p1)
        L = np.linalg.norm(p1 - p0)
        bx, by = self.r.uniform(-1, 1, 2) * bend * L
        pts = p0 + np.outer(t * L, z) + np.outer(np.sin(np.pi * t), x * bx + y * by)
        pts[1:-1] += self.r.normal(0, r0 * .05, (seg - 1, 3))
        rad = (r0 + (r1 - r0) * t) * self.r.uniform(.94, 1.06, seg + 1)
        self.tube(pts, rad, sides, mat, tint, cap=False)
        th = np.linspace(0, 2 * np.pi, sides, endpoint=False)
        for q, rr, sgn in ((pts[0], rad[0], -1), (pts[-1], rad[-1], 1)):
            ring = q + rr * (np.cos(th)[:, None] * x + np.sin(th)[:, None] * y)
            P = np.vstack([ring, q + z * sgn * rr * .06])
            uv = np.stack([(P - q) @ x + self.r.random(), (P - q) @ y * .35], -1)
            T = [((i, (i + 1) % sides, sides) if sgn > 0 else ((i + 1) % sides, i, sides)) for i in range(sides)]
            c = np.tile(self.shade(cut), (sides + 1, 1))
            c[:sides] *= .72
            self.add('wood_aged', P, T, uv, np.tile(z * sgn, (sides + 1, 1)), c)

    def lathe(self, prof, sides=10, mat='iron_worn', tint=(1, 1, 1), crease=38, var=.06, arc=1.0, wob=0, flip=False, c=(0, 0, 0)):
        """Revolve [(r, y), ...] (bottom to top = outward facing) around Y. Sharp profile corners are split."""
        prof = np.asarray(prof, float)
        n = len(prof)
        d = np.diff(prof, axis=0)
        fn = unit(np.stack([d[:, 1], -d[:, 0]], -1))
        rows = []                                        # (r, y, normal, v, segment id)
        v = np.r_[0, np.cumsum(np.linalg.norm(d, axis=1))]
        for i in range(n):
            a, b = fn[i - 1] if i else fn[0], fn[i] if i < n - 1 else fn[-1]
            if 0 < i < n - 1 and np.degrees(np.arccos(np.clip(a @ b, -1, 1))) > crease:
                rows += [(prof[i], a, v[i], 1), (prof[i], b, v[i], 0)]
            else:
                rows.append((prof[i], unit(a + b), v[i], 0))
        th = np.linspace(0, 2 * np.pi * arc, sides + 1)
        rm = max(prof[:, 0].max(), .01)
        w = 1 + (self.r.uniform(-wob, wob, sides + 1) if wob else np.zeros(sides + 1))
        w[-1] = w[0]
        u0, v0 = self.r.random(2)
        P, N, UV, T = [], [], [], []
        for (p, nn, vv, _) in rows:
            P.append(np.stack([np.cos(th) * p[0] * w, np.full_like(th, p[1]), -np.sin(th) * p[0] * w], -1) + V3(c))
            N.append(np.stack([np.cos(th) * nn[0], np.full_like(th, nn[1]), -np.sin(th) * nn[0]], -1))
            UV.append(np.stack([u0 + th * rm, np.full_like(th, v0 + vv)], -1))
        s1 = sides + 1
        for j in range(len(rows) - 1):
            if rows[j][3]:
                continue
            for i in range(sides):
                a, b = j * s1 + i, j * s1 + i + 1
                if rows[j][0][0] > 1e-5:
                    T.append((a, b, b + s1))
                if rows[j + 1][0][0] > 1e-5:
                    T.append((a, b + s1, a + s1))
        P, N, UV = map(np.concatenate, (P, N, UV))
        if flip:
            T, N = [t[::-1] for t in T], -N
        self.add(mat, P, T, UV, N, np.tile(self.shade(tint, var), (len(P), 1)))

    # -- iron details -----------------------------------------------------
    def nail(self, p, n, r=.014, tint=(.8, .78, .78)):
        p, n = V3(p), unit(V3(n))
        x, y, _ = frame(p, p + n)
        a = self.r.random() * 1.57
        q = [p + (x * np.cos(a + k * np.pi / 2) + y * np.sin(a + k * np.pi / 2)) * r for k in range(4)] + [p + n * r * .55]
        nn = [unit(q[k] - p + n * r * .6) for k in range(4)] + [n]
        self.add('iron_worn', q, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], np.array([(x @ (v - p), y @ (v - p)) for v in q]) + self.r.random(2), nn, tint)

    def bolt(self, p, n, r=.028, h=.018, tint=(.9, .88, .86), sides=6):
        p, n = V3(p), unit(V3(n))
        x, y, _ = frame(p, p + n)
        th = np.linspace(0, 2 * np.pi, sides, endpoint=False) + self.r.random()
        d = np.cos(th)[:, None] * x + np.sin(th)[:, None] * y
        P = np.vstack([p + d * r, p + d * r * .78 + n * h])
        N = np.vstack([unit(d + n * .25), unit(d * .35 + n)])
        T = [t for i in range(sides) for t in ((i, (i + 1) % sides, sides + (i + 1) % sides), (i, sides + (i + 1) % sides, sides + i))]
        T += [(sides, sides + i, sides + i + 1) for i in range(1, sides - 1)]
        self.add('iron_worn', P, T, np.stack([(P - p) @ x, (P - p) @ y], -1) + self.r.random(2), N, tint)

    def strap(self, c, axis, w, h, width=.06, t=.010, up=None, tint=(.82, .80, .80), bolts=0, bev=.02):
        """Iron band wrapped round a timber of section w x h whose axis is `axis`."""
        c, axis = V3(c), unit(V3(axis))
        x, y, z = frame(c, c + axis, up)
        W, H = w / 2 + t, h / 2 + t
        s = [(W, -H + bev), (W, H - bev), (W - bev, H), (-W + bev, H), (-W, H - bev), (-W, -H + bev), (-W + bev, -H), (W - bev, -H), (W, -H + bev)]
        s = np.array(s)
        n = np.array([x, x, y, y, -x, -x, -y, -y, x])
        per = np.r_[0, np.cumsum(np.linalg.norm(np.diff(s, axis=0), axis=1))]
        ring = lambda k, off: c + s[:, :1] * x * k + s[:, 1:] * y * k + z * off
        k = 1 - 2.2 * t / min(W, H) * .5
        P = np.vstack([ring(k, -width / 2), ring(1, -width / 2 + t * .4), ring(1, width / 2 - t * .4), ring(k, width / 2)])
        N = np.vstack([unit(n * .4 - z), unit(n - z * .2), unit(n + z * .2), unit(n * .4 + z)])
        UV = np.vstack([np.stack([np.full(9, q), per], -1) for q in (-width / 2 - t, -width / 2, width / 2, width / 2 + t)]) + self.r.random(2)
        T = [q for j in range(3) for i in range(8) for q in ((j * 9 + i, j * 9 + i + 1, j * 9 + i + 10), (j * 9 + i, j * 9 + i + 10, j * 9 + i + 9))]
        self.add('iron_worn', P, T, UV, N, self.shade(tint))
        if bolts:
            for sx in (1, -1):
                for q in np.linspace(-.5, .5, bolts + 2)[1:-1] * h:
                    self.nail(c + x * sx * W + y * q, x * sx, .016)

    def plate(self, c, n, w, h, t=.012, up=(0, 1, 0), nails=True, tint=(.82, .80, .80)):
        """Nailed iron plate; w across, h along `up`."""
        c, n, up = V3(c), unit(V3(n)), V3(up)
        x = unit(np.cross(up, n))
        y = np.cross(n, x)
        s = np.array([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]) + self.r.normal(0, .003, (4, 2))
        e = min(t, .3 * min(w, h))
        inner = s - np.sign(s) * e * .7
        P = np.vstack([c + s[:, :1] * x + s[:, 1:] * y, c + inner[:, :1] * x + inner[:, 1:] * y + n * t])
        N = np.vstack([unit(np.sign(s) @ np.array([x, y]) + n * .3), unit(np.sign(s) @ np.array([x, y]) * .25 + n)])
        T = [(4, 5, 6), (4, 6, 7)] + [q for i in range(4) for q in ((i, (i + 1) % 4, 4 + (i + 1) % 4), (i, 4 + (i + 1) % 4, 4 + i))]
        self.add('iron_worn', P, T, np.vstack([s, inner]) + self.r.random(2), N, self.shade(tint))
        if nails:
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)) if w > .09 else ((0, -1), (0, 1)):
                self.nail(c + n * t + x * a * (w / 2 - .028) + y * b * (h / 2 - .028), n, .013)

    def chain(self, p0, p1, link=.075, rad=.0085, sides=4, slack=0, tint=(.85, .83, .82)):
        p0, p1 = V3(p0), V3(p1)
        L = np.linalg.norm(p1 - p0)
        n = max(2, int(round(L / (link * .74))))
        path = [p0 + (p1 - p0) * t - V3(0, 1, 0) * slack * 4 * t * (1 - t) for t in (np.arange(n) + .5) / n]
        x, y, z = frame(p0, p1)
        a = np.linspace(0, 2 * np.pi, 6, endpoint=False) + np.pi / 6
        for i, c in enumerate(path):
            t = unit((path[min(i + 1, n - 1)] - path[max(i - 1, 0)]))
            xx = unit(x - t * (x @ t))
            yy = np.cross(t, xx)
            s = xx if i % 2 else yy
            pts = [c + t * np.sign(np.sin(q)) * abs(np.sin(q)) ** .8 * link / 2 + s * np.cos(q) * link * .30 for q in a]
            self.tube(pts, rad, sides, 'iron_worn', tint, closed=True)

    # -- cloth, stone, foliage --------------------------------------------
    def cloth(self, fn, nu, nv, su, sv, mat='canvas', tint=(1, 1, 1), both=True, thick=.012, var=.05, tintfn=None, flip=False):
        """Grid surface fn(u, v) -> xyz with u, v in 0..1; su, sv metric size for the UVs."""
        g = [(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
        P = np.array([fn(*q) for q in g], float)
        UV = np.array(g) * [su, sv] + self.r.random(2)
        T = [q for j in range(nv) for i in range(nu) for a in [j * (nu + 1) + i] for q in ((a, a + 1, a + nu + 2), (a, a + nu + 2, a + nu + 1))]
        T = np.array(T)
        if flip:
            T = T[:, ::-1]
        fnm = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
        N = np.zeros_like(P)
        for k in range(3):
            np.add.at(N, T[:, k], fnm)
        flat = np.linalg.norm(N, axis=1) < 1e-10         # collapsed corners borrow the nearest valid normal
        for i in np.flatnonzero(flat):
            N[i] = N[np.where(flat, np.inf, np.linalg.norm(P - P[i], axis=1)).argmin()]
        N = unit(N)
        C = np.tile(self.shade(tint, var), (len(P), 1))
        if tintfn is not None:
            C = C * np.array([tintfn(*q) for q in g]).reshape(len(P), -1)
        self.add(mat, P + N * thick / 2, T, UV, N, C)
        if both:
            self.add(mat, P - N * thick / 2, T[:, ::-1], UV, -N, C * .82)
            if thick > .004:                             # hem closes the edge
                edge = [j for j in range(nu)], [nu + j * (nu + 1) for j in range(nv)], [nv * (nu + 1) + nu - j for j in range(nu)], [(nv - j) * (nu + 1) for j in range(nv)]
                loop = np.array([k for e in edge for k in e])
                Q = np.vstack([P[loop] + N[loop] * thick / 2, P[loop] - N[loop] * thick / 2])
                m = len(loop)
                t = np.array([q for i in range(m) for q in ((i, i + m, (i + 1) % m + m), (i, (i + 1) % m + m, (i + 1) % m))])
                if flip:
                    t = t[:, ::-1]
                self.add(mat, Q, t, np.vstack([UV[loop], UV[loop] + .01]), None, np.vstack([C[loop], C[loop]]) * .9)

    def stone(self, c, size, mat='rock', n=14, tint=(1, 1, 1), soft=.45, flatbase=False, yaw=None, var=.14):
        """Chiselled boulder: convex hull of jittered ellipsoid points, part facet part rounded shading."""
        r = self.r
        k = np.arange(n) + .5
        ph, th = np.arccos(1 - 2 * k / n), np.pi * (1 + 5 ** .5) * k
        P = np.stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)], -1)
        P = unit(P + r.normal(0, .16, P.shape)) * r.uniform(.86, 1.08, (n, 1))
        P = np.sign(P) * np.abs(P) ** .82                # squarer
        P = P * V3(size) / 2 @ rot(0, r.uniform(0, 360) if yaw is None else yaw, 0).T
        if flatbase:
            P[:, 1] = np.maximum(P[:, 1], -size[1] * .34)
        H = ConvexHull(P)
        T = H.simplices.copy()
        fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
        bad = (fn * P[T[:, 0]]).sum(1) < 0
        T[bad] = T[bad][:, ::-1]
        fn = unit(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]))
        Q = P[T.ravel()]
        N = unit(np.repeat(fn, 3, 0) * (1 - soft) + unit(Q / V3(size)) * soft)
        ax = np.abs(np.repeat(fn, 3, 0)).argmax(1)
        UV = np.where((ax == 0)[:, None], Q[:, [2, 1]], np.where((ax == 1)[:, None], Q[:, [0, 2]], Q[:, [0, 1]])) + r.random(2)
        C = np.tile(self.shade(tint, var), (len(Q), 1)) * (.86 + .20 * np.clip(Q[:, 1:2] / size[1] + .5, 0, 1))
        self.add(mat, Q + V3(c), np.arange(len(Q)).reshape(-1, 3), UV, N, C)

    def pebbles(self, n, area, rng, mat='rock', y=0, tint=(1, 1, 1), pts=8):
        for _ in range(n):
            s = self.r.uniform(*rng)
            self.stone((self.r.uniform(-area[0], area[0]), y + s * .22, self.r.uniform(-area[1], area[1])), (s, s * .7, s * .85), mat, pts, tint)

    def warp(self, fn):
        """Low-frequency deformation of everything built so far (storybook crookedness). fn(P) -> P."""
        for L in self.parts.values():
            for d in L:
                d[0] = fn(d[0])
        for c in self.children:
            c.pivot = fn(c.pivot[None])[0]

    # -- finish -----------------------------------------------------------
    def merged(self):
        out = {}
        for m, L in self.parts.items():
            o, acc = 0, [[], [], [], [], []]
            for P, N, UV, C, T in L:
                for k, a in enumerate((P, N, UV, C, T + o)):
                    acc[k].append(a)
                o += len(P)
            out[m] = [np.concatenate(a) for a in acc]
        return out

    def tris(self):
        return sum(len(p[4]) for L in self.parts.values() for p in L) + sum(c.tris() for c in self.children)


def hemi(n):
    k = np.arange(n) + .5
    r, t = np.sqrt(k / n), np.pi * (1 + 5 ** .5) * k
    return np.stack([r * np.cos(t), r * np.sin(t), np.sqrt(1 - k / n)], -1)


def bake(p, rays=40):
    """Ray-cast ambient occlusion plus ground grime into COLOR_0. Children are baked at rest."""
    import bpy  # noqa: F401  (provides mathutils)
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    groups = [(p, V3(0, 0, 0))] + [(c, c.pivot) for c in p.children]
    data = [(g.merged(), o) for g, o in groups]
    P = np.concatenate([d[0] + o for m, o in data for k, d in m.items()])
    off = np.cumsum([0] + [len(d[0]) for m, o in data for k, d in m.items()])
    F = np.concatenate([d[4] + off[i] for i, d in enumerate(d for m, o in data for d in m.values())])
    size = np.ptp(P, axis=0).max()
    R = np.clip(size * .28, .10, 1.4)
    tree = BVHTree.FromPolygons([tuple(v) for v in P], [tuple(int(i) for i in f) for f in F])
    H = hemi(rays)
    eps = max(.0015, R * .004)
    cast = tree.ray_cast
    for m, o in data:
        for mat, d in m.items():
            if mat == 'glow':
                continue
            pos, nrm, col = d[0] + o, d[1], d[3]
            key = np.round(np.concatenate([pos * 500, nrm * 8], 1)).astype(np.int64)
            _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
            occ = np.zeros(len(first))
            for q, i in enumerate(first):
                n = nrm[i]
                t = unit(np.cross(n, V3(0, 1, 0) if abs(n[1]) < .9 else V3(1, 0, 0)))
                D = H[:, :1] * t + H[:, 1:2] * np.cross(n, t) + H[:, 2:] * n
                s = Vector(pos[i] + n * eps)
                a = 0.
                for w in D.tolist():
                    hit = cast(s, w, R)
                    if hit[0] is not None:
                        a += 1 - (hit[3] / R) ** .7
                    elif p.ground and w[1] < 0 and pos[i][1] > -.01:
                        g = max(pos[i][1], 0) / -w[1]
                        if g < R:
                            a += .55 * (1 - (g / R) ** .7)
                occ[q] = a / rays
            ao = np.clip(1 - occ[inv.ravel()] * 1.08 * p.ao, 0, 1) ** 1.15
            ao = .20 + .80 * ao
            if mat == 'roof_shingle':                    # metre-wide roof cells: a chimney or slipped shingle on one vertex must not smear
                ao = np.where(nrm[:, 1] > .1, np.maximum(ao, .80), ao)
            c = col * ao[:, None] * np.array([1, 1, 1]) ** 1
            c = c * (1 - (1 - ao[:, None]) * np.array([.02, .10, .12]))       # occlusion drifts warm-brown
            if p.grime and p.ground:
                y = pos[:, 1]
                g = p.grime * np.clip(1 - y / min(.55, size * .25), 0, 1) ** 1.5
                c = c * (1 - g[:, None] * np.array([.42, .52, .60]))
            d[3] = np.clip(c, 0, 1)
    return [m for m, o in data]


# ---------------------------------------------------------------- glTF

def write_glb(path, props, baked):
    """Plain glTF 2.0, tightly packed attributes (safe for mergeGeometries): float P/N/UV, unorm8 COLOR_0."""
    mats = sorted({m for b in baked for g in b for m in g})
    J = dict(asset=dict(version='2.0', generator='HOLLOWBOUND env_a'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[],
             materials=[dict(name=m, pbrMetallicRoughness=dict(baseColorFactor=[*LIB[m][:3], 1], roughnessFactor=LIB[m][3], metallicFactor=LIB[m][4]),
                             **({'emissiveFactor': [1, .55, .2]} if m == 'glow' else {})) for m in mats])
    blob = bytearray()

    def acc(a, ctype, kind, target, norm=False, mm=False):
        while len(blob) % 4:
            blob.append(0)
        J['bufferViews'].append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target))
        blob.extend(a.tobytes())
        d = dict(bufferView=len(J['bufferViews']) - 1, componentType=ctype, count=len(a) if a.ndim > 1 else a.size, type=kind)
        if norm:
            d['normalized'] = True
        if mm:
            d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
        J['accessors'].append(d)
        return len(J['accessors']) - 1

    def mesh(name, g):
        prims = []
        for m in sorted(g):
            P, N, UV, C, T = g[m]
            P, N, UV = P.astype('<f4'), N.astype('<f4'), np.stack([UV[:, 0], 1 - UV[:, 1]], -1).astype('<f4')
            C = np.concatenate([np.round(C * 255), np.full((len(C), 1), 255)], 1).astype(np.uint8)
            area = np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1)
            T = T[area > 1e-9]
            if m not in ('leaf', 'grass'):               # the authored normal says which side is out (foliage backs reuse front normals)
                f = unit(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]))
                wrong = (f * unit(N[T].sum(1))).sum(1) < -.2
                T[wrong] = T[wrong][:, ::-1]
            full = np.concatenate([P.view(np.uint8).reshape(len(P), -1), np.round(N * 127).astype(np.int8).view(np.uint8), np.round(UV * 4096).astype('<i4').view(np.uint8).reshape(len(P), -1), C], 1)
            _, first, inv = np.unique(full, axis=0, return_index=True, return_inverse=True)
            order = np.argsort(first)
            rank = np.empty_like(order)
            rank[order] = np.arange(len(order))
            keep, T = first[order], rank[inv.ravel()][T]
            P, N, UV, C = P[keep], N[keep], UV[keep], C[keep]
            idx = T.astype('<u2' if len(P) < 65536 else '<u4').ravel()
            prims.append(dict(attributes=dict(POSITION=acc(P, 5126, 'VEC3', 34962, mm=True), NORMAL=acc(N, 5126, 'VEC3', 34962), TEXCOORD_0=acc(UV, 5126, 'VEC2', 34962),
                                              COLOR_0=acc(C, 5121, 'VEC4', 34962, True)), indices=acc(idx, 5123 if idx.itemsize == 2 else 5125, 'SCALAR', 34963), material=mats.index(m)))
        J['meshes'].append(dict(name=name, primitives=prims))
        return len(J['meshes']) - 1

    for p, b in zip(props, baked):
        node = dict(name=p.name, mesh=mesh(p.name, b[0])) if b[0] else dict(name=p.name)
        kids = []
        for c, g in zip(p.children, b[1:]):
            J['nodes'].append(dict(name=c.name, mesh=mesh(c.name, g), translation=c.pivot.tolist()))
            kids.append(len(J['nodes']) - 1)
        if kids:
            node['children'] = kids
        J['nodes'].append(node)
        J['scenes'][0]['nodes'].append(len(J['nodes']) - 1)
    while len(blob) % 4:
        blob.append(0)
    J['buffers'] = [dict(byteLength=len(blob))]
    js = json.dumps(J, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\0') + blob)


def aabb(p):
    P = np.concatenate([d[0] for L in p.parts.values() for d in L] + [d[0] + c.pivot for c in p.children for L in c.parts.values() for d in L])
    return P.min(0), P.max(0)
