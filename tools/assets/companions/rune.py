"""Rune, raven: sculpted body and bill, individually modelled feathers on a folding fan rig."""
from anatomy import *
from pipeline import *
from coat import *
import quad
import meshops
import glbio
from coat import _dirs

NAME = 'rune'
FUR = False
SPECULAR = (0.42, (1.5, 1.8, 2.6))  # blue structural gloss that never flares white at grazing angles
S_, E_, W_, T_ = (np.array(q, float) for q in ((0.040, 0.236, 0.058), (0.130, 0.242, 0.028), (0.245, 0.246, 0.062), (0.312, 0.246, 0.046)))

# Wing fan at rest. Angles are degrees from +X (out) towards -Z (back). raven.ts carries the same tables.
PRI_A = (78, 71, 63, 55, 47, 39, 31, 24, 17, 10)
PRI_L = (0.200, 0.210, 0.224, 0.244, 0.275, 0.311, 0.334, 0.338, 0.304, 0.226)
SEC_A = (82, 83.5, 85, 86, 87, 88, 89, 90, 91, 92)
SEC_L = (0.182, 0.180, 0.178, 0.176, 0.174, 0.172, 0.170, 0.168, 0.166, 0.162)
TER_A = (95, 99, 104)
TER_L = (0.152, 0.138, 0.118)
REC_A = (1.5, 6, 10.5, 15, 19.5, 24)  # from straight back, outwards
REC_L = (0.222, 0.220, 0.214, 0.204, 0.191, 0.176)

PRI = [lerp(W_, T_, min((i + 0.6) / 8.6, 1.0)) for i in range(10)]
SEC = [lerp(W_, E_, (i + 0.45) / 10) for i in range(10)]
TER = [lerp(E_, S_, (i + 0.35) / 5) for i in range(3)]
HUM = [lerp(S_, E_, q) for q in (0.06, 0.22, 0.40)]  # carry the coverts of the upper arm
REC = [np.array([0.0022 + 0.0034 * i, 0.2245 - 0.0008 * i, -0.118 + 0.0008 * i]) for i in range(6)]
TOE = np.array([0.034, 0.0125, 0.004])
ANK = np.array([0.034, 0.070, -0.022])
TOES = {'toe_in': (-26, 0.036), 'toe_mid': (4, 0.043), 'toe_out': (34, 0.035), 'toe_back': (184, 0.029)}


def toe_dir(a):
    return np.array([np.sin(np.radians(a)), 0, np.cos(np.radians(a))])


SKEL = [
    ('root', None, (0, 0, 0)), ('body', 'root', (0, 0.215, 0)),
    ('neck1', 'body', (0, 0.226, 0.092)), ('neck2', 'neck1', (0, 0.241, 0.132)), ('head', 'neck2', (0, 0.252, 0.168)),
    ('jaw', 'head', (0, 0.2505, 0.199)), ('eye_x', 'head', (0.0185, 0.2655, 0.2005)),
    ('wing_x', 'body', tuple(S_)), ('wing_elbow_x', 'wing_x', tuple(E_)), ('wing_wrist_x', 'wing_elbow_x', tuple(W_)), ('wing_tip_x', 'wing_wrist_x', tuple(lerp(W_, T_, 0.55))),
    ('tail', 'body', (0, 0.224, -0.108)), ('tail_x', 'tail', (0.003, 0.2235, -0.116)),
    ('thigh_x', 'body', (0.030, 0.187, -0.012)), ('shin_x', 'thigh_x', (0.037, 0.146, 0.018)), ('foot_x', 'shin_x', tuple(ANK)),
    *[(f'pri{i}_x', 'wing_wrist_x' if i < 6 else 'wing_tip_x', tuple(PRI[i])) for i in range(10)],
    *[(f'sec{i}_x', 'wing_elbow_x', tuple(SEC[i])) for i in range(10)],
    *[(f'ter{i}_x', 'wing_x', tuple(TER[i])) for i in range(3)],
    *[(f'hum{i}_x', 'wing_x', tuple(HUM[i])) for i in range(3)],
    *[(f'rect{i}_x', 'tail_x', tuple(REC[i])) for i in range(6)],
    *[(f'{n}_x', 'foot_x', tuple(TOE + toe_dir(a) * 0.004)) for n, (a, L) in TOES.items()],
    *[(f'{n}2_x', f'{n}_x', tuple(TOE + toe_dir(a) * (0.004 + L * 0.52) - [0, 0.0055, 0])) for n, (a, L) in TOES.items()],
]
HEAD = Frame((0, 0.252, 0.168))
EYE = ((0.0185, 0.0135, 0.0325), 0.0066)
HEAD_BOX = ((0, 0.006, 0.02), np.array([0.05, 0.05, 0.055]))
COAT = dict(lock_len=None)


# ---------------------------------------------------------------- body sculpt

def _flow(x, y, z):
    shp = np.broadcast(x, y, z).shape
    x, y, z = (np.broadcast_to(a, shp).astype(F) for a in (x, y, z))
    low = np.clip((0.21 - y) / 0.05, 0, 1)
    nk = np.clip((z - 0.07) / 0.06, 0, 1)
    return np.stack([np.sign(x) * 0.12 * (1 - low), 0.10 * low - 0.35 * nk, np.full(shp, F(-1))], -1)


def sculpt():
    s = Sculpt()
    s.add(Curve([(0, 0.224, -0.150), (0, 0.222, -0.105), (0, 0.214, -0.040), (0, 0.213, 0.030), (0, 0.224, 0.092)],
                [(0, 0.012, 0.007), (0.18, 0.030, 0.023), (0.45, 0.054, 0.051), (0.72, 0.059, 0.057), (1, 0.043, 0.043)], n=24), 0.02, [('tail', 0.05), ('body', 0.28)], 0.55, _flow)
    s.add(Ellipsoid((0, 0.203, 0.050), (0.051, 0.050, 0.060)), 0.03, 'body', 0.55, _flow)
    s.add(Ellipsoid((0.034, 0.228, 0.040), (0.022, 0.026, 0.052)), 0.02, 'body', 0.55, _flow)  # shoulder mass
    s.add(Curve([(0, 0.224, 0.085), (0, 0.240, 0.130), (0, 0.255, 0.172)], [(0, 0.042, 0.043), (0.5, 0.0345, 0.0365), (1, 0.0285, 0.030)], n=14), 0.02,
          [('body', 0.0), ('neck1', 0.25), ('neck2', 0.62), ('head', 0.95)], 0.36, _flow)
    # drumsticks
    s.add(Limb((0.029, 0.186, -0.010), (0.037, 0.148, 0.016), [(0, 0.020, 0.026), (1, 0.0165, 0.021)]), 0.016, 'thigh_x', 0.30, (0.1, -1, -0.5))
    s.add(Limb((0.037, 0.150, 0.014), (0.034, 0.078, -0.019), [(0, 0.0165, 0.0205), (0.45, 0.0125, 0.0155), (0.85, 0.0068, 0.0080), (1, 0.0040, 0.0045)]), 0.012, 'shin_x', 0.24, (0.05, -1, -0.35))
    h = s.at(HEAD)
    back = lambda x, y, z: _flow(x, y, z)
    h.add(Ellipsoid((0, 0.0045, 0.0120), (0.0262, 0.0275, 0.0365)), 0.016, 'head', 0.16, back)
    h.add(Ellipsoid((0, 0.0060, 0.0330), (0.0195, 0.0198, 0.0190)), 0.012, 'head', 0.12, back)
    h.add(Ellipsoid((0.0120, -0.0080, 0.0220), (0.0125, 0.0135, 0.0200)), 0.012, 'head', 0.16, back)
    h.cut(Ellipsoid((0.0260, 0.0130, 0.0335), (0.0050, 0.0075, 0.0105)), 0.008)
    eye(h, EYE[0], 66, 4, EYE[1], tilt=0, open_up=0.80, open_dn=0.80, width=1.02, lid=0.0016, k=0.004, fur=0.02)
    return s


def lock_len(fur):
    """Contour feather length per region."""
    return np.clip(0.0045 + 0.046 * np.asarray(fur), 0.0045, 0.036).astype(F)


class Plumes:
    """Roof-tiled contour feathers: evenly spaced roots, each feather lying over the roots behind it."""

    def __init__(self, P, N, D, L, seed=1, aspect=1.35, space=0.40, extra=None):
        r = np.random.default_rng(seed)
        if extra is not None:  # further mesh parts wearing the same plumage
            i = r.integers(len(extra.f), size=6000)
            b = r.dirichlet((1, 1, 1), 6000).astype(F)[:, :, None]
            at = lambda q: (q[extra.f[i]] * b).sum(1)
            P, N, D, L = np.concatenate([at(extra.v), P]), np.concatenate([normalize(at(extra.n)), N]), np.concatenate([at(extra.comb), D]), np.concatenate([np.full(6000, lock_len(extra.fur.mean()), F), L])
        o = np.r_[np.arange(6000 if extra is not None else 0), r.permutation(len(P))[:60000]]
        o = o[r.permutation(len(o))]
        P, N, D, L = P[o], N[o], D[o], L[o]
        tree = cKDTree(P)
        dead = np.zeros(len(P), bool)
        keep = []
        for i in range(len(P)):
            if dead[i]:
                continue
            keep.append(i)
            dead[tree.query_ball_point(P[i], L[i] * space)] = True
        k = np.array(keep)
        n = len(k)
        self.c, self.n = P[k], N[k]
        d = normalize(D[k] - self.n * dot(D[k], self.n)[:, None] + 1e-6)
        s = np.cross(self.n, d)
        a = r.normal(0, 0.10, n)
        self.d = (d * np.cos(a)[:, None] + s * np.sin(a)[:, None]).astype(F)
        self.s = np.cross(self.n, self.d).astype(F)
        self.L = (L[k] * r.uniform(0.88, 1.15, n)).astype(F)
        self.W = self.L / aspect
        self.tone = r.normal(0, 1, n).astype(F)
        self.tree = cKDTree(self.c)
        log('plumes', n)

    def __call__(self, P, D, L, k=14):
        """u along the visible feather, v across (-1..1), rim distance 0..1, tone, length."""
        out = np.zeros((len(P), 5), F)
        for a in range(0, len(P), 300000):
            sl = slice(a, a + 300000)
            p = P[sl]
            _, idx = self.tree.query(p - D[sl] * (L[sl] * 0.55)[:, None], k=k, workers=2)
            m_ = len(p)
            best = np.full(m_, F(-1))
            v_, e_, t_, l_ = np.zeros(m_, F), np.zeros(m_, F), np.zeros(m_, F), np.full(m_, F(0.01))
            for j in range(k):
                i = idx[:, j]
                q = p - self.c[i]
                u = dot(q, self.d[i]) / self.L[i]
                v = 2 * dot(q, self.s[i]) / self.W[i]
                w = np.sqrt(np.clip(1 - np.square(np.maximum(u - 0.42, 0) / 0.58), 0, 1))
                e = np.minimum(1 - np.abs(v) / np.maximum(w, 1e-3), (1 - u) * 1.6)
                m = (u > 0) & (u < 1) & (e > 0) & (u > best)
                best = np.where(m, u, best)
                v_, e_, t_, l_ = np.where(m, v, v_), np.where(m, e, e_), np.where(m, self.tone[i], t_), np.where(m, self.L[i], l_)
            out[sl] = np.stack([np.maximum(best, 0), v_, e_, t_, l_], 1)
        return out


BLUE, VIOLET, INKY, TEAL = (hexc(c) for c in ('#26344f', '#2f2b49', '#101116', '#223d49'))


def gloss(P, N, w, sheen):
    """Structural colour: tinted, mostly metallic specular over a near-black body. Returns colour, metalness, roughness."""
    n = N1.fbm(P, 0.05, 2) * 0.5
    tint = mix(np.tile(BLUE, (len(P), 1)), VIOLET, np.clip(0.45 + 0.8 * n + 0.3 * w, 0, 1))
    tint = mix(tint, TEAL, np.clip(0.55 * N2.fbm(P, 0.07, 2) - 0.05, 0, 0.5))
    c = mix(np.tile(INKY, (len(P), 1)), tint, np.clip(sheen, 0, 1))
    return c * 0.46, 0.0 * sheen


def plumage(t, ctx):
    P, D = t.P, normalize(t.comb - t.Nm * dot(t.comb, t.Nm)[:, None])
    L = lock_len(t.fur)
    pl = ctx['plumes']
    on = smoothstep(0.004, 0.03, t.fur)

    def height(Q):
        a = pl(Q, D, L)
        u, v, e, l = a[:, 0], a[:, 1], a[:, 2], a[:, 4]
        barb = np.sin((u * l * 0.9 - np.abs(v) * l * 0.42) * 2 * np.pi / 0.00115)
        shaft = np.exp(-np.square(v / 0.07)) * smoothstep(0.98, 0.6, u)
        h = l * (0.055 * u + 0.045 * np.sqrt(np.clip(e, 0, 1))) + 0.000045 * barb + 0.00016 * shaft
        return h * on, a, barb
    e = F(0.0003)
    h0, a, barb = height(P)
    g = ((height(P + t.X * e)[0] - h0) / e, (height(P + t.Y * e)[0] - h0) / e)
    u, v, rim = a[:, 0], a[:, 1], a[:, 2]
    ao = ctx['field'].ao(P, t.Nm)
    belly = smoothstep(0.19, 0.165, P[:, 1]) * smoothstep(0.10, 0.04, P[:, 2])
    sheen = (0.62 + 0.30 * smoothstep(0.45, 0.95, u) + 0.10 * a[:, 3] * 0.5) * (1 - 0.55 * belly)
    c, metal_ = gloss(P, t.Nm, 0.4 * a[:, 3], sheen * on)
    under = lerp(0.40, 1.0, smoothstep(0.25, 0.62, u))  # tucked roots
    edge = smoothstep(0.16, 0.03, rim) * smoothstep(0.3, 0.6, u)
    c = c * (under * (1 + 0.05 * barb) * (1 + 0.30 * edge) * lerp(0.6, 1, ao))[:, None]
    # bare grey skin around the eye and at the gape
    lid = ctx['sc'].tag_dist(P, 'lid', 'cut')
    q = smoothstep(0.0026, 0.0010, lid)
    c = mix(c, hexc('#17171b'), q)
    rough = np.clip(0.36 + 0.10 * (1 - sheen) + 0.05 * barb + 0.10 * edge, 0.2, 1)
    rough = lerp(rough, 0.5, q)
    aoo = ao * lerp(0.55, 1, smoothstep(0.2, 0.6, u))
    return c, soft(g, 0.55), np.stack([aoo, rough, metal_ * (1 - q)], 1).astype(F)


# ---------------------------------------------------------------- feathers

def feather(root, d, up, L, wo, wi, n=8, droop=0.02, camber=0.10, notch=0.0, point=0.0, lead=1, base=0.03, arch=0.0):
    """One feather: two vanes about a raised shaft. d: direction, `lead` side is the narrow outer vane.
    Painter coords: (s along shaft, signed t across, outer negative)."""
    d, up = unit(np.asarray(d, float)), np.asarray(up, float)
    up = unit(up - d * (up @ d))
    side = np.cross(up, d) * lead  # towards the inner, wide vane
    us = np.r_[np.linspace(0, 0.80, n - 3), 0.90, 0.965, 1.0]
    V, pc = [], []
    for u in us:
        c = np.asarray(root) + d * (L * u) + up * (-droop * L * u * u - arch * (1 - u / 0.32) ** 2 * (u < 0.32))
        tip = np.sqrt(np.clip(1 - np.square(np.maximum(u - 0.80, 0) / 0.205), 0, 1)) if point == 0 else np.clip(1 - np.maximum(u - 0.35, 0) / 0.66, 0.04, 1) ** (0.8 * point)
        fl = lerp(0.35, 1.0, smoothstep(0, base * 5, u))
        nt = 1 - notch * smoothstep(0.42, 0.60, u)
        a, b = wo * tip * fl * (1 - 0.35 * notch * smoothstep(0.5, 0.7, u)), wi * tip * fl * nt
        # vanes sweep towards the tip like the barbs do
        V += [c - side * a - up * a * camber - d * a * 0.25 * (u < 0.99), c + up * 0.0007 * (1 - u), c + side * b - up * b * camber * 1.3 - d * b * 0.25 * (u < 0.99)]
        pc += [(L * u, -a), (L * u, 0), (L * u, b)]
    V, pc = np.array(V), np.array(pc)
    f = []
    for i in range(len(us) - 1):
        q = i * 3
        for k in (0, 1):
            f += [(q + k, q + k + 1, q + k + 4), (q + k, q + k + 4, q + k + 3)]
    f = np.array(f)
    if (np.cross(V[f[0, 1]] - V[f[0, 0]], V[f[0, 2]] - V[f[0, 0]]) @ up) < 0:
        f = f[:, ::-1]
    return V, f, pc[f]


def vane(t, ctx):
    """Flight feather and covert surface: barbs, rachis, splits and blue-violet gloss."""
    s, x = t.st[:, 0], t.st[:, 1]
    p = t.part
    u = s / p.length
    ax = np.abs(x)
    wm = np.where(x < 0, p.wo, p.wi)
    sd, vd = _dirs(t)

    def parts(ds, dx):
        S, X_ = s + ds, x + dx
        A = np.abs(X_)
        ph = S - A * 0.95
        barb = np.sin(ph * 2 * np.pi / 0.00120 + 0.8 * np.sin(ph * 260))
        rw = lerp(0.0014, 0.00035, np.clip(S / p.length, 0, 1))
        rachis = np.exp(-np.square(X_ / rw))
        # a few splits where barbs unzip
        cell = np.floor(ph / 0.013)
        r = np.abs(np.sin(cell * 12.9898 + p.seed * 7.3 + np.sign(X_) * 3.1) * 43758.5) % 1
        cut = (r > 0.70) * np.exp(-np.square((((ph / 0.013) % 1) - 0.5) / 0.045)) * smoothstep(0.35, 0.9, A / wm)
        return 0.00005 * barb + 0.00065 * rachis - 0.00012 * cut, barb, rachis, cut
    e = 0.00025
    h0, barb, rachis, cut = parts(0, 0)
    hs, hx = (parts(e, 0)[0] - h0) / e, (parts(0, e)[0] - h0) / e
    g = (sd[0] * hs + vd[0] * hx, sd[1] * hs + vd[1] * hx)
    Q = np.stack([x * 1.5 + p.seed, s * 0.35, np.full_like(s, p.seed * 0.37)], 1).astype(F)
    sheen = np.clip(0.92 - 0.35 * smoothstep(0.2, 1.0, ax / wm) * (x > 0) - 0.25 * u, 0.25, 1)
    c, m = gloss(Q, None, 0.35 * np.sin(p.seed), sheen)
    c = mix(c, INKY * 0.7, rachis * 0.8)
    c = c * (1 + 0.07 * barb)[:, None] * (1 - 0.5 * cut)[:, None]
    k = lerp(0.35, 1, smoothstep(0.05, p.tuck + 0.12, u))  # shade under the row above
    # worn, slightly brown tips
    c = mix(c, hexc('#2a2524'), 0.35 * smoothstep(0.86, 1.0, u + 0.05 * N1(Q, 0.004)))
    c = c * lerp(0.6, 1, k)[:, None]
    r_ = np.clip(0.38 + 0.05 * barb + 0.10 * (1 - sheen) + 0.10 * smoothstep(0.85, 1, u) + 0.15 * cut, 0.2, 1)
    return c, soft(g, 0.6), np.stack([k, r_, m * (1 - 0.7 * rachis)], 1).astype(F)


# ---------------------------------------------------------------- bill, legs, charm

def loft(rows, seg=12):
    """Closed tube along +Z from rows (z, half width, y top, y mid, y bottom, power top, power bottom)."""
    V, pc, f = [], [], []
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False) + np.pi / seg * 0
    s = 0
    for i, (z, hw, yt, ym, yb, nt, nb) in enumerate(rows):
        c, q = np.cos(a), np.sin(a)
        pw = np.where(q >= 0, nt, nb)
        x = hw * np.sign(c) * np.abs(c) ** (2 / pw)
        y = ym + np.where(q >= 0, yt - ym, ym - yb) * np.sign(q) * np.abs(q) ** (2 / pw)
        V.append(np.stack([x, y, np.full(seg, z)], 1))
    V = np.array(V)
    n = len(rows)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(V[:, 0:1].repeat(1, 1).mean(1), axis=0), axis=1))]
    per = np.linalg.norm(np.roll(V, -1, 1) - V, axis=2)
    ar = np.concatenate([np.zeros((n, 1)), np.cumsum(per, 1)], 1)
    for i in range(n - 1):
        for k in range(seg):
            k2 = (k + 1) % seg
            q = (i * seg + k, i * seg + k2, (i + 1) * seg + k2, (i + 1) * seg + k)
            f += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
            c = [(rows[i][0], ar[i, k]), (rows[i][0], ar[i, k + 1]), (rows[i + 1][0], ar[i + 1, k + 1]), (rows[i + 1][0], ar[i + 1, k])]
            pc += [(c[0], c[1], c[2]), (c[0], c[2], c[3])]
    V = V.reshape(-1, 3)
    f, pc = np.array(f), np.array(pc)
    ctr = V[f].mean(1) * [0, 0, 1] + [0, np.mean([r[3] for r in rows]), 0]
    fn = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]])
    if dot(fn, V[f].mean(1) - ctr).sum() < 0:
        f, pc = f[:, ::-1], pc[:, ::-1]
    return V, f, pc


def bill(t, ctx):
    P = t.P
    u = np.clip((P[:, 2] - 0.205) / 0.085, 0, 1)

    def h(Q):
        lay = N1.fbm(Q * np.array([1, 3.0, 0.5], F), 0.006, 3)
        return 0.00016 * lay + 0.00005 * N3(Q, 0.0014)
    h0, g = bump_from(t, h, 0.0004)
    n = N2.fbm(P, 0.010, 3)
    c = mix(np.tile(hexc('#15151a'), (len(P), 1)), hexc('#30323b'), np.clip(0.25 + 0.4 * n + 0.45 * smoothstep(0.4, 1, t.Nm[:, 1]), 0, 1))
    c = mix(c, hexc('#4a4a50'), 0.45 * smoothstep(0.82, 1.0, u))
    # dark tomium line and nostril shade
    tom = np.exp(-np.square((P[:, 1] - 0.2508) / 0.0008))
    c = c * (1 - 0.55 * tom)[:, None]
    return c, soft(g, 0.5), np.stack([lerp(0.45, 1, smoothstep(0.0, 0.25, u)), np.clip(0.36 + 0.10 * n + 0.12 * tom, 0.15, 1), np.zeros_like(u)], 1).astype(F)


def scute(t, ctx):
    """Leg scales: overlapping plates in front, fine reticulation behind and on the soles."""
    s, v = t.st[:, 0], t.st[:, 1]
    pitch = getattr(t.part, 'pitch', 0.0048)

    def h(ds, dv):
        S = (s + ds) / pitch
        q = S - np.floor(S)
        return 0.00055 * (q ** 0.6) * 0.8 - 0.0005 * smoothstep(0.90, 1.0, q)
    e = 0.0002
    h0 = h(0, 0)
    sd, vd = _dirs(t)
    hs = (h(e, 0) - h0) / e
    pb = skin_bump(t, 0.0011, 0.00016)[1]
    front = smoothstep(-0.2, 0.3, t.N[:, 1] * 0.5 + t.N[:, 2])
    g = (sd[0] * hs * front + pb[0] * (1.2 - front), sd[1] * hs * front + pb[1] * (1.2 - front))
    n = N1.fbm(t.P, 0.004, 3)
    q = (s / pitch) % 1
    c = mix(np.tile(hexc('#1b1a1e'), (len(s), 1)), hexc('#3b3a40'), np.clip(0.35 + 0.4 * n + 0.35 * q * front, 0, 1))
    c = c * (1 - 0.55 * smoothstep(0.86, 1, q) * front)[:, None]
    ao = np.clip(ctx['field'].ao(t.P, t.N) * 1.1, 0.4, 1)
    return c, soft(g, 0.9), np.stack([ao, np.clip(0.46 + 0.08 * n, 0.2, 1), np.zeros_like(ao)], 1).astype(F)


def stone(t, ctx):
    n, n2 = N1.fbm(t.P, 0.004, 3), N2.fbm(t.P, 0.0015, 2)
    c = mix(np.tile(hexc('#2a3036'), (len(n), 1)), hexc('#5a666c'), np.clip(0.4 + 0.5 * n + 0.2 * n2, 0, 1))
    g = bump_from(t, lambda Q: 0.00018 * N1.fbm(Q, 0.003, 3), 0.0003)[1]
    return c, soft(g, 0.7), np.stack([np.ones_like(n), np.clip(0.62 + 0.1 * n, 0, 1), np.zeros_like(n)], 1).astype(F)


PAINT = dict(coat=plumage, vane=vane, bill=bill, scute=scute, claw=horn('#17161a', '#3c3a40', 0.32), tongue=flat('#4a2b2e', 0.4, 0.1, 0.0002), stone=stone,
             bronze=metal('#b0854a', '#4d3519', 0.36), glow=flat('#0c3a40', 0.4, 0.0), lid=flat('#1a1a1f', 0.55, 0.1, 0.0002))
EMISSIVE = dict(glow=((0.012, 0.10, 0.115), (0.16, 0.86, 1.0)))


def eye_images():
    return iris_image(128, '#6a4426', '#2a180e', '#060404', pupil=0.50, iris_r=0.90)


def eye_frame():
    fr = Frame(EYE[0], pitch=-4, yaw=66)
    return Frame(R=HEAD.R @ fr.R, t=HEAD.to_world(EYE[0]))


def eyes():
    return [(eye_frame(), EYE[1], 'eye')]


def dirv(a):
    a = np.radians(a)
    return np.array([np.cos(a), 0, -np.sin(a)])


class Kit:
    """Collects parts for the left side, remembers which feathers can share a texture and mirrors everything."""

    def __init__(self, sk):
        self.sk, self.parts, self.proto = sk, [], {}

    def put(self, p, bones, mirror=True, share=None):
        assign(p, self.sk, bones)
        p.mirror = mirror
        p.src = self.proto.get(share) if share else None
        assert p.src is None or len(p.src.f) == len(p.f), share
        if share and p.src is None:
            self.proto[share] = p
        self.parts.append(p)
        return p

    def plume(self, root, d, L, wo, wi, bones, share, tuck=0.3, n=8, up=(0, 1, 0), density=1.0, mirror=True, **kw):
        v, f, pc = feather(root, d, up, L, wo, wi, n, **kw)
        p = Part('feather', v, f, 'vane', pc=pc, authored=True, density=density, mat='feather')
        p.length, p.wo, p.wi, p.tuck, p.seed = L, wo, wi, tuck, len(self.parts) * 0.731 + 1
        return self.put(p, bones, mirror, share)


def _mix(a, b, t):
    return {a: 1 - t, b: t} if a != b else {a: 1.0}


def wing(k):
    y = np.array([0, 1.0, 0])
    for i in range(10):  # primaries, slotted towards the tip; inner feathers lie over outer ones
        r = PRI[i] + y * (0.0008 * (9 - i) - 0.004)
        w = np.interp(i, [0, 4, 7, 9], [0.0185, 0.0190, 0.0180, 0.0140])
        k.plume(r, dirv(PRI_A[i]), PRI_L[i], np.interp(i, [0, 5, 9], [0.0125, 0.0085, 0.0062]), w * 1.25, {f'pri{i}_l': 1.0}, f'pri{0 if i < 4 else 1 if i < 7 else 2}', 0.30, 9,
                droop=0.035, notch=np.interp(i, [3, 5, 9], [0, 0.42, 0.52]))
    for i in range(10):
        r = SEC[i] + y * (0.0008 * (10 + i) - 0.004)
        k.plume(r, dirv(SEC_A[i]), SEC_L[i], 0.0150, 0.0235, {f'sec{i}_l': 1.0}, f'sec{i % 2}', 0.42, 8, droop=0.05)
    for i in range(3):
        r = TER[i] + y * (0.0008 * (20 + i) - 0.003)
        k.plume(r, dirv(TER_A[i]), TER_L[i], 0.0190, 0.0240, {f'ter{i}_l': 1.0}, 'sec0', 0.40, 8, droop=0.07)
    # greater coverts ride on the quills they cover
    for i in range(10):
        k.plume(SEC[i] + y * (0.0085 + 0.0007 * i) + [0, 0, 0.004], dirv(SEC_A[i] - 2), 0.080 - 0.0010 * i, 0.0125, 0.0165, {f'sec{i}_l': 1.0}, f'cov{i % 2}', 0.45, 6, droop=0.10)
    for i in range(9):
        k.plume(PRI[i] + y * (0.0075 - 0.0003 * i) + [0, 0, 0.003], dirv(PRI_A[i] - 4), 0.094 - 0.0035 * i, 0.0078, 0.0110, {f'pri{i}_l': 1.0}, 'pcov', 0.45, 6, droop=0.08)
    for i in range(3):
        k.plume(TER[i] + y * (0.012 + 0.0008 * i) + [0, 0, 0.006], dirv(TER_A[i] - 2), 0.074, 0.0150, 0.0175, {f'ter{i}_l': 1.0}, 'cov1', 0.45, 6, droop=0.12)
    # median and lesser coverts tile the arm
    arm = [S_, E_, W_, T_]

    def along(q):
        i = min(int(q), 2)
        t = q - i
        # small coverts turn with the quill beneath them, so they stay sleek when the wing folds
        at = lerp(arm[i], arm[i + 1], t)
        n = [f'hum{j}_l' for j in range(3)] + [f'ter{j}_l' for j in range(3)] + [f'sec{j}_l' for j in range(10)] + [f'pri{j}_l' for j in range(10)]
        dd = np.linalg.norm(np.array(HUM + TER + SEC + PRI) - at, axis=1)
        bn = {n[int(dd.argmin())]: 1.0}
        ang = np.interp(q, [0, 1, 2, 3], [100, 91, 74, 38])
        return lerp(arm[i], arm[i + 1], t), bn, ang
    for i, q in enumerate(np.linspace(0.02, 2.75, 17)):
        p, bn, a = along(q)
        k.plume(p + y * (0.0125 + 0.0004 * (i % 2)) + dirv(a) * -0.006, dirv(a), np.interp(q, [0.3, 2.75], [0.056, 0.040]), 0.0125, 0.0135, bn, 'cov2', 0.45, 6, droop=0.16)
    for i, q in enumerate(np.linspace(0.0, 2.80, 20)):
        p, bn, a = along(q)
        k.plume(p + y * (0.0128 - 0.0012 * (q > 2)) + dirv(a) * -0.019, dirv(a), np.interp(q, [0.3, 2.8], [0.044, 0.032]), 0.0112, 0.0112, bn, 'cov3', 0.40, 7, droop=0.16, camber=0.18, arch=0.013)
    for i, q in enumerate(np.linspace(0.35, 2.70, 13)):  # underwing lining
        p, bn, a = along(q)
        k.plume(p - y * 0.0085 + dirv(a) * -0.013, dirv(a), np.interp(q, [0.3, 1.5, 2.7], [0.070, 0.082, 0.055]), 0.0145, 0.0155, bn, 'cov2', 0.2, 6, up=(0, -1, 0), droop=0.05)
    for i in range(3):  # alula
        k.plume(W_ + [0.004 + 0.006 * i, 0.0065 - 0.001 * i, 0.010], dirv(30 - 7 * i), 0.046 + 0.006 * i, 0.0050, 0.0085, {'wing_wrist_l': 1.0}, 'pcov', 0.25, 6, droop=0.06)
    # the arm itself, hidden under the coverts except along the leading edge
    pts = [S_ + [-0.012, -0.002, -0.004], S_ + [0.020, 0.002, 0.004], lerp(S_, E_, 0.6) + [0, 0, 0.008], E_ + [0, 0, 0.012], lerp(E_, W_, 0.5) + [0, 0, 0.010], W_ + [-0.012, 0, 0.004], W_ + [0.010, 0, 0.003], lerp(W_, T_, 0.6), T_ + [0.004, -0.001, 0]]
    v, f, pc = tube(pts, [0.0150, 0.0130, 0.0104, 0.0092, 0.0084, 0.0076, 0.0068, 0.0052, 0.0015], 8, squash=1.45)
    p = Part('arm', v, f, 'coat', pc=pc, authored=True, density=0.7, mat='coat')
    n = len(v)
    p.fur, p.comb = np.full(n, 0.20, F), np.tile(np.array([0.25, 0, -1], F), (n, 1))
    k.put(p, {'wing_l': 1.0}, True)
    x = v[:, 0]
    M = np.zeros((n, len(k.sk.names)), F)
    t1, t2, t3 = smoothstep(E_[0] - 0.014, E_[0] + 0.014, x), smoothstep(W_[0] - 0.014, W_[0] + 0.012, x), smoothstep(0.272, 0.292, x)
    b0 = smoothstep(0.050, 0.032, x) * 0.5
    for b, w in (('body', b0), ('wing_l', (1 - b0) * (1 - t1)), ('wing_elbow_l', t1 * (1 - t2)), ('wing_wrist_l', t2 * (1 - t3)), ('wing_tip_l', t3)):
        M[:, k.sk.index(b)] = w
    J = np.argsort(-M, 1)[:, :4]
    W = np.take_along_axis(M, J, 1)
    p.J, p.W = np.where(W > 0, J, 0).astype(np.uint8), (W / W.sum(1, keepdims=True)).astype(F)


def tail(k):
    for i in range(6):
        a = np.radians(REC_A[i])
        d = np.array([np.sin(a), 0, -np.cos(a)])
        k.plume(REC[i], d, REC_L[i], 0.0120 - 0.0008 * i, 0.0190, {f'rect{i}_l': 1.0}, f'rect{i % 2}', 0.30, 9, droop=0.02, lead=-1)
    for row, (z, L, y) in enumerate(((-0.104, 0.082, 0.2330), (-0.086, 0.066, 0.2415))):
        for i in range(3):
            a = np.radians(4 + 9 * i)
            k.plume(np.array([0.003 + 0.0095 * i, y - 0.0022 * i, z]), [np.sin(a), -0.10, -np.cos(a)], L, 0.0125, 0.0135, {'tail': 0.75, 'body': 0.25}, 'cov2', 0.3, 6, droop=0.03, lead=-1)
    for i in range(3):
        a = np.radians(5 + 10 * i)
        k.plume(np.array([0.004 + 0.010 * i, 0.2110 + 0.0030 * i, -0.092]), [np.sin(a), 0.06, -np.cos(a)], 0.080, 0.0135, 0.0145, {'tail': 0.75, 'body': 0.25}, 'cov2', 0.2, 6, up=(0, -1, 0), droop=0.0)


def dress(k, fld, body, sc):
    """Scapulars, throat hackles, nape shag, trousers and nasal bristles set on the sculpted surface."""
    r = np.random.default_rng(5)

    def on(p):
        q = fld.project(np.array([p], F), 10, 0.02)
        return q[0].astype(float), fld.normal(q)[0].astype(float)

    def set_(p, d, L, w, share, lift, n=6, bones=None, **kw):
        c, nn = on(p)
        d = np.asarray(d, float)
        d = unit(d - nn * (d @ nn))
        d = unit(d + nn * lift)
        J, W = nearest_skin(body, c[None])
        b = {}
        for j, w_ in zip(J[0], W[0]):
            if w_ > 0:
                b[k.sk.names[j]] = b.get(k.sk.names[j], 0) + float(w_)
        if bones:
            b = {**{q: v * (1 - bones[1]) for q, v in b.items()}, bones[0]: bones[1]}
        k.plume(c - nn * 0.0015, d, L, w, w, b, share, 0.25, n, up=nn, camber=0.25, **kw)
    # scapulars fan from the shoulder over the wing root
    for row, (z0, L, lift) in enumerate(((0.012, 0.078, 0.16), (0.040, 0.062, 0.20), (0.066, 0.046, 0.24))):
        for i in range(4):
            x = 0.016 + 0.0105 * i
            set_((x, 0.275 - 0.012 * i, z0 - 0.004 * i), (0.10 + 0.13 * i, 0, -1), L * r.uniform(0.98, 1.12), 0.0150 - 0.001 * row, 'cov2', lift * 0.7, bones=('wing_l', 0.07 * i))
    # side breast feathers sweep over the bend of the closed wing
    for row, (z, L, lift) in enumerate(((0.092, 0.070, 0.38), (0.108, 0.058, 0.26))):
        for i in range(5):
            set_((0.060, 0.264 - 0.0125 * i - 0.004 * row, z - 0.002 * abs(i - 2)), (0.35, 0.04 - 0.06 * i, -1), L * r.uniform(0.95, 1.08), 0.0135, 'cov2', lift, droop=0.20)
    # shaggy throat: long lanceolate hackles hanging off throat and foreneck
    for row, (z, y, L, m) in enumerate(((0.190, 0.228, 0.022, 3), (0.179, 0.223, 0.028, 4), (0.167, 0.217, 0.033, 5), (0.154, 0.211, 0.037, 5), (0.140, 0.204, 0.040, 6), (0.125, 0.197, 0.040, 6))):
        for i in range(m):
            x = 0.0015 + (0.0052 + 0.0009 * row) * (i + (0.5 if row % 2 else 0.05))
            set_((x, y + 0.6 * x * x / 0.02, z), (0.10 * i + r.normal(0, 0.08), -0.55, -0.85), L * r.uniform(0.85, 1.15), 0.0052, 'hack', 0.17 + 0.05 * (i % 2) + r.uniform(-0.04, 0.05), 7, point=0.75, droop=0.02 + r.uniform(0, 0.05))
    # nape and crown edges break the smooth head outline
    for row, (z, y, L) in enumerate(((0.150, 0.290, 0.024), (0.132, 0.284, 0.028), (0.112, 0.274, 0.030))):
        for i in range(3):
            set_((0.004 + 0.0085 * i, y - 0.003 * i * i, z), (0.10 * i, -0.1, -1), L * r.uniform(0.9, 1.1), 0.0065, 'nape', 0.10)
    for i in range(5):  # trousers
        a = np.pi * (0.15 + 0.42 * i)
        set_((0.037 + 0.016 * np.cos(a), 0.128 - 0.004 * (i % 2), 0.004 + 0.016 * np.sin(a)), (0.05, -1, -0.40), 0.036, 0.0060, 'nape', 0.10)
    # nasal bristles sweep forward over the base of the bill
    for i in range(9):
        a = np.radians(12 + 19 * (i % 5)) if i < 5 else np.radians(22 + 20 * (i - 5))
        z = 0.203 if i < 5 else 0.1975
        p = np.array([0.0125 * np.sin(a) + 0.0006, 0.2620 + 0.0095 * np.cos(a) - (0.002 if i > 4 else 0), z])
        k.plume(p, [0.10 * np.sin(a) - 0.02, 0.06 * np.cos(a) - 0.16, 1.0], 0.030 - 0.0022 * (i % 5), 0.0017, 0.0017, {'head': 1.0}, 'hack', 0.15, 7, up=(np.sin(a), np.cos(a), 0.05), point=1.0, droop=0.10, camber=0.3)


def hard(k):
    sk = k.sk
    B = [  # upper mandible: high arched culmen, slight hook over the lower tip
        (0.196, 0.0128, 0.2690, 0.2570, 0.2490, 2.0, 3.2), (0.206, 0.0122, 0.2700, 0.2575, 0.2495, 1.9, 3.2), (0.220, 0.0106, 0.2705, 0.2575, 0.2500, 1.8, 3.2), (0.236, 0.0090, 0.2695, 0.2565, 0.2502, 1.75, 3.2),
        (0.252, 0.0075, 0.2670, 0.2555, 0.2500, 1.75, 3.2), (0.266, 0.0061, 0.2632, 0.2540, 0.2492, 1.75, 3.0), (0.278, 0.0046, 0.2584, 0.2515, 0.2478, 1.8, 2.8), (0.2865, 0.0031, 0.2532, 0.2485, 0.2455, 1.9, 2.5),
        (0.2920, 0.0016, 0.2478, 0.2450, 0.2428, 2, 2), (0.2938, 0.0003, 0.2436, 0.2430, 0.2424, 2, 2)]
    v, f, pc = loft(B, 12)
    k.put(Part('bill', v, f, 'bill', pc=pc, authored=True, density=1.8), {'head': 1.0}, False)
    B = [(0.194, 0.0118, 0.2500, 0.2460, 0.2385, 3.2, 2.0), (0.208, 0.0110, 0.2502, 0.2455, 0.2392, 3.2, 2.0), (0.226, 0.0092, 0.2502, 0.2455, 0.2402, 3.2, 2.0), (0.244, 0.0075, 0.2500, 0.2460, 0.2414, 3.2, 1.9),
         (0.260, 0.0060, 0.2496, 0.2462, 0.2426, 3.0, 1.9), (0.273, 0.0044, 0.2486, 0.2462, 0.2437, 2.8, 2.0), (0.2825, 0.0026, 0.2474, 0.2460, 0.2446, 2.4, 2), (0.2865, 0.0004, 0.2462, 0.2458, 0.2454, 2, 2)]
    v, f, pc = loft(B, 10)
    k.put(Part('mandible', v, f, 'bill', pc=pc, authored=True, density=1.6), {'jaw': 1.0}, False)
    v, f, pc = tube([(0, 0.2488, 0.205), (0, 0.2496, 0.225), (0, 0.2494, 0.250), (0, 0.2488, 0.268)], [0.0010, 0.0016, 0.0013, 0.0003], 6, squash=2.6)
    k.put(Part('tongue', v, f, 'tongue', pc=pc, authored=True, density=0.6), {'jaw': 1.0}, False)
    # legs
    pts = [ANK + [0, 0.010, -0.002], ANK + [0, 0.002, -0.001], lerp(ANK, TOE, 0.25), lerp(ANK, TOE, 0.6), lerp(ANK, TOE, 0.9), TOE + [0, -0.004, 0.002]]
    v, f, pc = tube(pts, [0.0040, 0.0048, 0.0036, 0.0033, 0.0042, 0.0050], 8, squash=[1, 1.0, 0.9, 0.9, 1.15, 1.3], up=(0, 0, 1))
    p = k.put(Part('tarsus', v, f, 'scute', pc=pc, authored=True, density=1.2), {'foot_l': 1.0})
    t = smoothstep(ANK[1] - 0.002, ANK[1] + 0.008, v[:, 1])[:, None]
    p.J[:, 1], p.W[:, 0], p.W[:, 1] = sk.index('shin_l'), 1 - t[:, 0], t[:, 0]
    for n, (a, L) in TOES.items():
        d = toe_dir(a)
        o = TOE + d * 0.002
        drop = [0, -0.0035, -0.0058, -0.0066, -0.0066, -0.0060]
        s = np.array([0, 0.22, 0.48, 0.60, 0.84, 1.0])
        pts = np.array([o + d * L * q + np.array([0, h, 0]) for q, h in zip(s, drop)])
        v, f, pc = tube(pts, np.array([0.0046, 0.0042, 0.0040, 0.0038, 0.0036, 0.0018]) * (1.06 if n in ('toe_mid', 'toe_back') else 0.95), 8, squash=1.05)
        q = Part(n, v, f, 'scute', pc=pc, authored=True, density=1.0)
        q.pitch = 0.0036
        k.put(q, {n + '_l': 1.0}, share='toe')
        w = smoothstep(0.42, 0.62, ((v - o) @ d) / L)
        q.J[:, 1], q.W[:, 0], q.W[:, 1] = sk.index(n + '2_l'), 1 - w, w
        # strongly hooked claw
        tt = np.linspace(-0.2, 1, 6)
        cl = 0.0165 if n == 'toe_back' else 0.0140
        c0 = pts[-1] - d * 0.003 + np.array([0, 0.0010, 0])
        cp = np.array([c0 + d * cl * (0.92 * x) + np.array([0, cl * (0.24 * np.sin(np.pi * np.clip(x, 0, 1) * 0.9) - 0.42 * max(x, 0) ** 2), 0]) for x in tt])
        v, f, pc = tube(cp, 0.0027 * np.sqrt(np.clip(1.02 - np.clip(tt, 0, 1) ** 1.5, 0.01, 1)), 6, squash=0.72, cap=False)
        q = Part('claw', v, f, 'claw', pc=pc, authored=True, density=0.8)
        q.length = cl * 1.2
        k.put(q, {n + '2_l': 1.0}, share='claw')
    charm(k)


def charm(k):
    """Bronze band and a sliver of rune-cut stone on the left leg."""
    c = lerp(ANK, TOE, 0.34)
    ax = unit(TOE - ANK)
    fr = Frame(c, R=np.stack([[1, 0, 0], np.cross(ax, [1, 0, 0]), ax], 1))
    a = np.linspace(0, 2 * np.pi, 15)
    for off, rr, th in ((-0.0026, 0.0050, 0.0011), (0.0, 0.0050, 0.0016), (0.0026, 0.0050, 0.0011)):
        v, f, pc = tube(fr.to_world(np.stack([np.cos(a) * rr, np.sin(a) * rr, np.full(15, off)], 1)), th, 6, cap=False, up=tuple(ax))
        k.put(Part('band', v, f, 'bronze', pc=pc, authored=True, density=1.2), {'foot_l': 1.0}, False)
    p = c + np.array([0.0066, -0.0020, 0.0006])
    v, f, pc = tube([p + [-0.0010, 0.0012, 0], p + [0.0012, 0, 0], p + [0.0014, -0.0022, 0]], 0.0006, 5)
    k.put(Part('link', v, f, 'bronze', pc=pc, authored=True, density=1.0), {'foot_l': 1.0}, False)
    # faceted shard, narrow in x, hanging outside the leg
    q = p + np.array([0.0022, -0.0104, 0])
    rows = [(-0.0095, 0.0006, 0.0006), (-0.0060, 0.0015, 0.0034), (0.0020, 0.0019, 0.0050), (0.0066, 0.0015, 0.0034), (0.0085, 0.0007, 0.0014)]
    v, f, pc = tube([q + [0, y, 0] for y, _, _ in rows], [r[1] for r in rows], 6, squash=[r[2] / r[1] for r in rows], up=(1, 0, 0))
    k.put(Part('shard', v, f, 'stone', pc=pc, authored=True, density=2.2), {'foot_l': 1.0}, False)
    # rune strokes, raised light on both faces
    st = [((0.0052, 0.0), (-0.0058, 0.0)), ((0.0036, 0.0), (0.0008, 0.0026)), ((0.0008, 0.0026), (-0.0018, 0.0)), ((-0.0002, 0.0), (-0.0032, -0.0022))]
    for sx in (1, -1):
        for (y0, z0), (y1, z1) in st:
            h = lambda y: np.interp(y, [r[0] for r in rows], [r[1] for r in rows]) + 0.0001
            a_, b_ = q + [sx * h(y0), y0, z0], q + [sx * h(y1), y1, z1]
            v, f, pc = tube([a_, b_], 0.00046, 4)
            k.put(Part('rune', v, f, 'glow', pc=pc, authored=True, density=0.5, mat='glow'), {'foot_l': 1.0}, False)


# ---------------------------------------------------------------- build

def charts(v, f, M, sk):
    fc = v[f].mean(1)
    own = np.array(sk.names)[M[f].sum(1).argmax(1)]
    lab = np.where(np.isin(own, ['head', 'jaw', 'eye_l', 'eye_r']), 1, 0)
    for s, k in (('_l', 0), ('_r', 1)):
        lab[np.isin(own, ['thigh' + s, 'shin' + s])] = 20 + k
    lab = quad.clean_labels(lab, f)
    p = {n: sk.pos[i] for i, n in enumerate(sk.names)}
    cut = np.zeros(len(f))
    a, _ = quad.polyline_angle(fc, [(0, 0.224, -0.2), (0, 0.214, -0.04), (0, 0.213, 0.03), p['neck1'], p['neck2'], p['head'] + [0, 0.004, 0], (0, 0.260, 0.26)], (0, 1, 0))
    m = lab < 2
    cut[m] = a[m]
    for s, sx, k in (('_l', 1, 0), ('_r', -1, 1)):
        a, _ = quad.polyline_angle(fc, [p['thigh' + s], p['shin' + s], p['foot' + s]], (sx, 0, 0))
        cut[lab == 20 + k] = a[lab == 20 + k]
    return lab, cut


def build(draft=False, out=None):
    import rune
    h, hh = (0.0013, 0.0008) if draft else (0.0010, 0.0006)
    tris = 6200
    sk = glbio.Skeleton([*SKEL, ('lid_x', 'head', tuple(eye_frame().t))])
    sc = sculpt()
    adds = [p for q, p, _ in sc.ops if q == 'add']
    lo, hi = np.min([p.bbox()[0] for p in adds], 0) - 0.01, np.max([p.bbox()[1] for p in adds], 0) + 0.01
    c = HEAD.to_world(HEAD_BOX[0])
    hb = (np.maximum(lo, c - HEAD_BOX[1]), np.minimum(hi, c + HEAD_BOX[1]))
    fld, hv, hf = highres(sc, (lo, hi), h, hb, hh)
    log('highres', len(hf))
    hn = fld.normal(hv)
    _, _, fur, comb, _ = skin_weights(sc, sk, hv, hf, smooth=0)

    def groom(P, fur):
        e = np.linalg.norm(np.abs(P) * [1, 1, 1] - eye_frame().t, axis=1)
        return (fur * smoothstep(0.0075, 0.0115, e)).astype(F)
    fur = groom(hv, smooth_attr(fur, hf, 10))
    L = lock_len(fur)
    ok = fur > 0.004
    ctx = dict(mod=rune, field=fld, sc=sc)
    k = Kit(sk)
    wing(k)
    ctx['plumes'] = Plumes(hv[ok], hn[ok], comb[ok], L[ok], seed=3, extra=next(p for p in k.parts if p.name == 'arm'))
    D = normalize(comb - hn * dot(comb, hn)[:, None])
    a = ctx['plumes'](hv, D, L)
    rv = hv + hn * (L * 0.075 * (a[:, 0] * 0.6 + 0.4 * np.sqrt(np.clip(a[:, 2], 0, 1))) * smoothstep(0.02, 0.1, fur))[:, None]
    lx, ly, lz = HEAD.local(*hv.T.astype(F))
    dens = 0.25 + 0.45 * smoothstep(-0.03, 0.02, lz)
    dens = np.maximum(dens, smoothstep(0.018, 0.008, np.linalg.norm(np.abs(hv) - eye_frame().t, axis=1)))
    v, f = meshops.decimate(rv, hf, tris, np.clip(dens, 0.02, 1))
    log('decimated', len(f))
    J, W, fur, comb, M = skin_weights(sc, sk, v, f, smooth=3)
    fur = groom(v, smooth_attr(fur, f, 2))
    lab, cut = charts(v, f, M, sk)
    body = Part('body', v, f, 'coat', chart=lab, cut=cut, density={0: 1.25, 1: 2.3, 20: 1.0, 21: 1.0}, J=J, Wt=W, fur=fur, comb=comb, mat='coat', field=fld)
    body.mirror, body.src = False, None
    tail(k)
    dress(k, fld, body, sc)
    hard(k)
    lids = quad.lid_parts(rune, sk)
    for p in lids:
        p.mirror, p.src = False, None
    parts = [body] + k.parts + lids
    log('parts', len(parts), 'unique', sum(p.src is None for p in parts))
    quad.export(rune, parts, sk, ctx, 1024 if draft else 2048, out, (90, 86, 86))
