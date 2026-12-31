"""Stone Warden: 4.6 m temple guardian of masonry and bronze. Rigid blocks on a humanoid rig around a shuttered core."""
from crystals import *  # noqa: F401,F403
from paint import *  # noqa: F401,F403
from numba import njit as nj

# ---------------------------------------------------------------- skeleton (right = hammer, left = shield)
bones = [('root', None, (0, 0, 0)), ('hips', 'root', (0, 1.98, 0)), ('spine', 'hips', (0, 2.24, 0)), ('chest', 'spine', (0, 2.60, 0)), ('neck', 'chest', (0, 3.52, .26)), ('head', 'neck', (0, 3.62, .34)), ('jaw', 'head', (0, 3.60, .46)),
         ('core_pivot', 'chest', (0, 2.98, .22)), ('key_ring', 'core_pivot', (0, 2.98, .22)), ('core_shutter_l', 'chest', (.47, 2.98, .53)), ('core_shutter_r', 'chest', (-.47, 2.98, .53)),
         ('clav_l', 'chest', (.60, 3.34, 0)), ('uarm_l', 'clav_l', (1.27, 3.28, 0)), ('farm_l', 'uarm_l', (1.58, 2.38, .02)), ('hand_l', 'farm_l', (1.70, 1.56, .28)), ('shield', 'farm_l', (1.88, 1.96, .20)),
         ('clav_r', 'chest', (-.60, 3.34, 0)), ('uarm_r', 'clav_r', (-1.38, 3.28, 0)), ('farm_r', 'uarm_r', (-1.76, 2.32, .02)), ('hand_r', 'farm_r', (-1.93, 1.40, .26))]
for i in range(6):
    a = np.radians(60 * i + 30); bones.append((f'key{i + 1}', 'key_ring', (float(.315 * np.sin(a)), float(2.98 + .315 * np.cos(a)), .22)))
FRAG = [(.50, 4.22, -.56), (.30, 4.47, -.58), (.74, 4.42, -.46), (1.44, 4.06, .06)]
for i, p in enumerate(FRAG):
    bones.append((f'frag{i + 1}', 'chest' if i < 3 else 'clav_l', p))
for s, m in (('l', 1), ('r', -1)):
    for n, p, c in (('thigh', 'hips', (.48, 1.90, 0)), ('shin', 'thigh', (.60, 1.08, .08)), ('foot', 'shin', (.66, .31, -.04)), ('toe', 'foot', (.68, .10, .44))):
        bones.append((f'{n}_{s}', p if p == 'hips' else f'{p}_{s}', (c[0] * m, c[1], c[2])))
# armour that is knocked off as the fight goes on: each piece hangs on a bone of its own, at its own middle
BREAK = dict(pauldron_r1=('clav_r', (-1.35, 3.78, 0)), pectoral_r=('chest', (-.60, 3.30, .515)), tasset_r=('thigh_r', (-.80, 1.70, 0)), arch_r=('chest', (-.30, 4.46, -.62)), pauldron_l1=('clav_l', (1.22, 3.75, -.02)), flank_l=('chest', (.86, 2.86, .06)), pectoral_l=('chest', (.60, 3.30, .515)))
for n, (par, p) in BREAK.items():
    bones.append(('brk_' + n, par, p))
# what grows out of it: clusters of sick crystal (bone, root, direction, length, radius), each growing from its own bone
GROW = [('clav_l', (1.22, 3.64, .02), (.30, 1, .12), .74, .100), ('clav_r', (-1.38, 3.62, .04), (-.34, 1, .10), .70, .094), ('chest', (.20, 3.30, -.70), (.25, .50, -1), .62, .092), ('farm_r', (-2.10, 1.92, .10), (-1, .42, .16), .44, .066),
        ('chest', (-.62, 3.27, .44), (-.42, .30, 1), .36, .056), ('chest', (.82, 2.84, .10), (1, .30, .20), .42, .064), ('head', (.31, 4.20, .27), (.80, .72, -.12), .32, .046), ('shin_l', (.93, .86, .12), (1, .46, .24), .30, .048),
        ('shield', (2.215, 2.36, .42), (.70, .34, .62), .28, .046), ('thigh_r', (-.76, 1.66, .06), (-1, .20, .24), .32, .050), ('chest', (-.46, 3.60, -.42), (-.40, 1, -.45), .46, .066), ('hand_r', (-2.32, 1.12, .52), (-.66, .40, .70), .28, .046)]
for i, (par, p, *_) in enumerate(GROW):
    bones.append((f'grow{i + 1}', par, p))
# broken chains that once held it: bone names run down the chain, two links to a bone
PITCH, CHAIN = .212, dict(a=('chest', (.92, 3.36, -.56), 4), b=('chest', (-.92, 3.36, -.56), 3), c=('chest', (.93, 3.34, .56), 3))
for k, (par, p, n) in CHAIN.items():
    for i in range(n):
        bones.append((f'chain_{k}{i + 1}', par if i == 0 else f'chain_{k}{i}', (p[0], p[1] - PITCH * 2 * i, p[2])))
BP = {b[0]: np.array(b[2], float) for b in bones}


# ---------------------------------------------------------------- carved language: lattice glyphs and ring dials
@nj(nogil=True, cache=True)
def _glyph(u, v, cell, seed):
    """Distance (m) to the strokes of an invented angular script; one glyph per cell on a 3x3 node lattice."""
    out = np.empty(u.shape[0], np.float32)
    for i in range(u.shape[0]):
        cu, cv = np.floor(u[i] / cell), np.floor(v[i] / cell); x = (u[i] / cell - cu) * 2 - 1; y = (v[i] / cell - cv) * 2 - 1
        h = int((int(cu) * 73856093) ^ (int(cv) * 19349663) ^ (seed * 83492791)) & 0x7FFFFFFF; best = 9.0
        n = 3 + h % 3; h = (h * 1103515245 + 12345) & 0x7FFFFFFF; ax = float((h >> 8) % 3 - 1); ay = -1.0
        for s in range(n):
            h = (h * 1103515245 + 12345) & 0x7FFFFFFF; k = (h >> 9) % 5; bx, by = ax, ay
            if k == 0 or k == 3: by = ay + 1 if ay < 1 else ay - 2
            elif k == 1: bx = ax + 1 if ax < 1 else ax - 2
            elif k == 2: bx = ax - 1 if ax > -1 else ax + 2
            else:
                bx = ax + 1 if ax < 1 else ax - 1; by = ay + 1 if ay < 1 else ay - 1
            px, py, qx, qy = ax * .62, ay * .66, bx * .62, by * .66; dx, dy = qx - px, qy - py; l = dx * dx + dy * dy + 1e-9
            t = min(max(((x - px) * dx + (y - py) * dy) / l, 0.), 1.); d = np.hypot(x - px - t * dx, y - py - t * dy); best = min(best, d); ax, ay = bx, by
        if h % 4 == 0:
            best = min(best, abs(np.hypot(x - .3, y + .1) - .26))
        out[i] = best * cell * .5
    return out


def glyphs(u, v, cell, seed=1):
    return _glyph(np.ascontiguousarray(u, np.float64), np.ascontiguousarray(v, np.float64), float(cell), int(seed))


def dial(u, v, R, seed=1, broken=0.0):
    """Concentric ring emblem: rings, ticks, a band of script and an off-axis inner crescent."""
    r = np.hypot(u, v); a = np.arctan2(u, v); d = np.full(len(u), 9., F)
    for k in (1.0, .93, .66, .60, .30):
        d = np.minimum(d, np.abs(r - R * k))
    n = max(6, int(round(2 * np.pi * R * .795 / (R * .25)))); cell = 2 * np.pi / n; band = (r > R * .675) & (r < R * .915)
    d = np.where(band, np.minimum(d, glyphs((a / cell) * R * .25, (r - R * .67), R * .25, seed)), d)
    t = np.abs(((a / (2 * np.pi) * 24) % 1) - .5) * 2 * np.pi * r / 24; d = np.where((r > R * .48) & (r < R * .57), np.minimum(d, np.abs(np.pi * r / 24 - t)), d)
    d = np.minimum(d, np.abs(np.hypot(u - R * .10, v + R * .06) - R * .155))
    return d


class Deco:
    """Engraving on the faces of a local box. items: (face, kind, params). Returns groove 0..1 and glow 0..1."""

    def __init__(self, c, h, Rm, items, seed):
        self.c, self.h, self.R, self.items, self.seed = np.asarray(c, F), np.asarray(h, F), Rm, items, seed

    def __call__(self, p):
        q = (p - self.c) @ self.R; g = np.zeros(len(p), F); lit = np.zeros(len(p), F); k = np.abs(q) / self.h; dom = k.argmax(1)
        for face, kind, a in self.items:
            ax = 'xyz'.index(face[1]); s = 1 if face[0] == '+' else -1; m = (dom == ax) & (q[:, ax] * s > 0)
            if not m.any():
                continue
            o = {0: (2, 1), 1: (0, 2), 2: (0, 1)}[ax]; u, v = q[m][:, o[0]] * (s if ax == 2 else (-s if ax == 0 else 1)), q[m][:, o[1]]; hu, hv = self.h[o[0]], self.h[o[1]]; w = a.get('w', .012); glow = a.get('glow', 0. if kind in ('courses', 'frame') else 1.); u = u - a.get('u', 0); v = v - a.get('v', 0)
            if kind == 'dial':
                d = dial(u, v, a['R'], self.seed)
            elif kind == 'script':       # rows or columns of glyphs in a framed band
                c = a['cell']; hw, hh = a['hw'], a['hh']; d = glyphs(u + hw, v + hh, c, self.seed + 3); ins = (np.abs(u) < hw) & (np.abs(v) < hh); d = np.where(ins, d, 9.)
                f = np.abs(np.maximum(np.abs(u) - hw, np.abs(v) - hh) - .022); g[m] = np.maximum(g[m], sstep(w * .8, w * .3, f) * .8)
            elif kind == 'frame':
                f = np.maximum(np.abs(u) - hu, np.abs(v) - hv) + a['inset']; d = np.minimum(np.abs(f), np.abs(f + a.get('gap', .05)) + (0 if a.get('double') else 9))
            elif kind == 'steps':        # nested angular meander
                f = np.maximum(np.abs(u) * a.get('ar', 1), np.abs(v)); e = a['cell']; d = np.abs(((f / e) % 1) - .5) * e; d = np.where((f < a['R']) & ~((np.abs(u) < e * .5) & (v > 0)), d, 9.)
            elif kind == 'courses':      # masonry joints
                ch, cw = a['ch'], a['cw']; row = np.floor(v / ch); dv = np.abs((v / ch) % 1 - np.round((v / ch) % 1)) * ch; uu = u / cw + row * .37; du = np.abs(uu % 1 - np.round(uu % 1)) * cw; d = np.minimum(dv, du)
            x = sstep(w, w * .45, d); g[m] = np.maximum(g[m], x * a.get('depth', 1.)); lit[m] = np.maximum(lit[m], x * glow)
        return g, lit


# ---------------------------------------------------------------- stone block factory
def worn(p, seed):
    """Weathering: pits, bedding, chisel facets."""
    w = worley(p, 9, seed); a = (w[2] - .5) * .010 * sstep(0, .25, w[1] - w[0]); pit = sstep(.30, .10, worley(p, 20, seed + 1)[0]) * sstep(.12, .32, fbm(p, 3, 2, seed=seed))
    return a + fbm(p, (6, 16, 6), 4, seed=seed) * .012 - .004 * pit


def cracks(p, f=1.5, seed=3, wide=.955):
    """Long branching fractures 0..1."""
    q = p + .10 * np.stack([fbm(p, 3, 3, seed=s) for s in (1, 2, 3)], 1); return sstep(wide - .035, wide + .02, ridge(q, f, 2, seed=seed, gain=.35))


all_bodies = []


def block(name, c, h, bone, rot=(0, 0, 0), r=.035, taper=0., chips=3, seed=1, deco=(), tris=600, mat='stone', extra=(), cut=(), chip=.32, res=None, corrupt=0., depth=.020, attach=None, k=.02, flare=None, wear=1.0, density=1.0):
    """Weathered block with fractured corners, optional bronze fittings (`extra`) and engraving."""
    Rm = euler(*rot); c = np.asarray(c, float); h = np.asarray(h, float); g = np.random.default_rng(seed * 101 + 7); base = rbox(c, h, r, Rm, taper); planes = []
    for _ in range(chips):
        s = g.choice([-1., 1.], 3); n = s * g.uniform(.35, 1., 3); n /= np.linalg.norm(n); planes.append(((s * h * (1 - np.array([.05, .05, .05]))), n, g.uniform(.25, 1.) * chip * h.min()))
    span = float(h.max()); hf = h.astype(F); cf = c.astype(F)

    def f(p):
        q = (p - cf) @ Rm; d = base(p); e = np.sort(np.abs(q) - hf, 1)[:, 1]     # second largest: near 0 along edges
        d = d + wear * sstep(-.10, .0, e) * np.maximum(fbm(p, 5.5 / max(.5, min(span, 1.)), 3, seed=seed) + .06, 0) * .085
        for o, n, dep in planes:
            d = smax(d, (q - o.astype(F)) @ n.astype(F) + dep + fbm(p, 7, 2, seed=seed + 2) * .05, .006)
        return d
    D = Deco(c, h, Rm, deco, seed)
    parts = [Part(name, Prim(f), bone, k=0, mat=mat, relief=lambda p: worn(p, seed) - depth * D(p)[0] - .030 * cracks(p, seed=seed) * (1 if mat == 'stone' else 0))]
    for i, e in enumerate(extra):
        pr, kw = e if isinstance(e, tuple) else (e, {}); q = Part(f'{name}_x{i}', pr, bone, **{**dict(k=.004, mat='bronze', relief=lambda p: fbm(p, 30, 3) * .003), **kw}); parts.append(q)
    for q in cut:
        parts.append(Part('cut', q[0] if isinstance(q, tuple) else q, k=q[1] if isinstance(q, tuple) else .012, op='sub'))
    b = Body(name, parts, res=res or max(.012, min(.024, span / 26)), tris=tris, soft=.01); pad = .10 if not extra else .42
    ex = np.abs(Rm) @ h; b._bb = (c - ex - pad, c + ex + pad); b.keep = .05; b.deco = D; b.seed = seed; b.corrupt = corrupt; b.density = density; b.flat = True
    if attach:
        b.attach = attach
    X, Y, Z = Rm.astype(float).T; b.split = {q.name: [X, -X, Y * 1.02, -Y, Z * 1.03, -Z] for q in parts if q.op == 'add'}
    for q in parts:
        q.chart = name if q.name == name else None
    b.split = {name: [X, -X, Y * 1.02, -Y, Z * 1.03, -Z]}
    all_bodies.append(b); return b


def bronze(name, prims, bone, bb, tris=500, seed=1, res=.014, deco=None, split=None, relief=None):
    """Mechanical fitting assembled from primitives. prims: (prim, blend) list, ('sub', prim, blend) carves."""
    parts = []
    for i, q in enumerate(prims):
        if q[0] == 'sub':
            parts.append(Part('cut', q[1], k=q[2], op='sub'))
        else:
            parts.append(Part(f'{name}{i}', q[0], bone, k=q[1], mat=q[2] if len(q) > 2 else 'bronze', relief=relief or (lambda p: fbm(p, 26, 3, seed=seed) * .004 + (worley(p, 14, seed)[2] - .5) * .002)))
    for q in parts:
        q.chart = name
    b = Body(name, parts, res=res, tris=tris, soft=.01); b._bb = (np.array(bb[0], float), np.array(bb[1], float)); b.keep = .05; b.deco = None; b.seed = seed; b.corrupt = 0; b.flat = True
    b.split = {name: split or 6}; all_bodies.append(b); return b


Vx, Vy, Vz = np.eye(3)


def band(c, h, rot, y, taper=0., over=.020, high=.034, studs=2, faces='zx'):
    """A bronze strap round a block at height y (-1..1), with studs on its broad faces. For `extra`."""
    Rm = euler(*rot); c, h = np.asarray(c, float), np.asarray(h, float); k = 1 - taper * (y * .5 + .5); hx, hz = h[0] * k + over, h[2] * k + over; o = c + Rm @ np.array([0, y * h[1], 0]); out = [(rbox(o, (hx, high, hz), .012, Rm), {})]
    for ax, a, b, t in (('z', hz, hx, 0), ('x', hx, hz, 1)):
        if ax in faces:
            for sg in (-1, 1):
                for j in range(studs):
                    u = (j - (studs - 1) / 2) * 1.44 * b / max(studs - 1, 1); q = np.array([u, 0, sg * a] if not t else [sg * a, 0, u]); out.append((cyl(o + Rm @ q, Rm[:, 2] if not t else Rm[:, 0], .024, .018, .006), {}))
    return out


# ---- pelvis and waist
bronze('waist', [(cyl((0, 2.24, 0), Vy, .33, .17, .03), 0), (torus((0, 2.18, 0), Vy, .34, .055), .01), (torus((0, 2.33, 0), Vy, .31, .045), .01), (cyl((0, 2.24, 0), Vz, .13, .40, .02), .01), (cyl((0, 2.24, 0), Vx, .13, .40, .02), .01)], 'spine', ((-.5, 2.0, -.5), (.5, 2.5, .5)), tris=900, split=[Vz, -Vz, Vx, -Vx, Vy * .9, -Vy * .9])
block('pelvis', (0, 1.90, 0), (.44, .20, .33), 'hips', chips=3, seed=2, taper=-.12, deco=[('+z', 'script', dict(cell=.13, hw=.26, hh=.065)), ('-z', 'script', dict(cell=.13, hw=.26, hh=.065))], tris=700)
block('tasset_f', (0, 1.52, .345), (.215, .36, .060), 'hips', rot=(5, 0, 0), taper=-.18, chips=2, seed=3, deco=[('+z', 'dial', dict(R=.155, v=.13)), ('+z', 'script', dict(cell=.105, hw=.055, hh=.105, v=-.17)), ('+z', 'frame', dict(inset=.030, glow=0))], tris=700)
block('tasset_b', (0, 1.55, -.33), (.24, .33, .06), 'hips', rot=(-6, 0, 0), taper=-.15, chips=3, seed=4, deco=[('-z', 'steps', dict(R=.2, cell=.07)), ('-z', 'frame', dict(inset=.030, glow=0))], tris=520)
for s, m in (('l', 1), ('r', -1)):
    block('tasset_' + s, (.80 * m, 1.70, .0), (.075, .33, .31), 'thigh_l' if m > 0 else 'brk_tasset_r', rot=(0, 0, 13 * m), taper=-.12, chips=3, seed=5 + m, deco=[('+x' if m > 0 else '-x', 'script', dict(cell=.12, hw=.12, hh=.18)), ], tris=520)
# ---- torso
cavity = cyl((0, 2.98, .42), Vz, .415, .40, .02)
block('chest_main', (0, 3.00, -.01), (.70, .52, .47), 'chest', taper=-.34, r=.05, chips=5, seed=11, chip=.36, res=.021, tris=3600, corrupt=.35,
      deco=[('+z', 'courses', dict(ch=.27, cw=.47, w=.016, glow=0, v=.06)), ('+x', 'courses', dict(ch=.27, cw=.40, w=.016, glow=0)), ('-x', 'courses', dict(ch=.27, cw=.40, w=.016, glow=0)), ('-z', 'courses', dict(ch=.27, cw=.47, w=.016, glow=0, v=.06))],
      extra=[(torus((0, 2.98, .475), Vz, .445, .050), {}), (cyl((0, 2.98, .455), Vz, .485, .030, .01), {})] + [(cyl((.475 * np.sin(a), 2.98 + .475 * np.cos(a), .50), Vz, .040, .035, .01), {}) for a in np.radians([45, 135, 225, 315])], cut=[(cavity, .015)], density=1.0)
block('ribs_l', (.36, 2.45, .03), (.30, .13, .40), 'chest', rot=(0, 0, 16), chips=2, seed=12, deco=[('+z', 'script', dict(cell=.12, hw=.24, hh=.06)), ('-z', 'frame', dict(inset=.03, glow=0))], tris=460)
block('ribs_r', (-.36, 2.45, .03), (.30, .13, .40), 'chest', rot=(0, 0, -16), chips=3, seed=13, deco=[('+z', 'script', dict(cell=.12, hw=.24, hh=.06)), ('-z', 'frame', dict(inset=.03, glow=0))], tris=460)
block('lintel', (0, 3.50, .0), (1.04, .125, .52), 'chest', chips=5, seed=14, r=.03, taper=-.06, deco=[('+z', 'script', dict(cell=.17, hw=.85, hh=.085)), ('-z', 'script', dict(cell=.17, hw=.85, hh=.085)), ('+y', 'frame', dict(inset=.07, glow=0))], tris=1500, corrupt=.5, res=.02)
block('collar', (0, 3.63, .06), (.62, .10, .40), 'chest', chips=3, seed=15, taper=.12, deco=[('+z', 'courses', dict(ch=.3, cw=.17, glow=0))], tris=460)
for s, m in (('l', 1), ('r', -1)):
    block('pectoral_' + s, (.60 * m, 3.30, .515), (.27, .155, .060), 'brk_pectoral_' + s, rot=(-9, 14 * m, -17 * m), taper=-.10, chips=3, seed=18 + m, r=.022, res=.014, deco=[('+z', 'script', dict(cell=.12, hw=.18, hh=.06)), ('+z', 'frame', dict(inset=.026, glow=0, w=.009))], tris=560, corrupt=.4)
    block('flank_' + s, (.86 * m, 2.86, .06), (.075, .33, .34), 'brk_flank_l' if m > 0 else 'chest', rot=(0, 0, -15 * m), chips=3, seed=24 + m, deco=[('+x' if m > 0 else '-x', 'steps', dict(R=.22, cell=.08)), ('+x' if m > 0 else '-x', 'frame', dict(inset=.035, glow=.2))], tris=560)
# the broken gateway it carries on its back: one jamb and a stub of lintel still stand, the rest hovers
block('jamb_r', (-.52, 3.86, -.62), (.165, .62, .155), 'chest', rot=(0, 0, 3), taper=.10, chips=3, seed=26, r=.03, tris=1000, deco=[('+z', 'script', dict(cell=.15, hw=.075, hh=.45)), ('-z', 'script', dict(cell=.15, hw=.075, hh=.45)), ('-x', 'courses', dict(ch=.31, cw=2, glow=0))], corrupt=.3)
block('arch_r', (-.30, 4.46, -.62), (.38, .125, .185), 'brk_arch_r', rot=(0, 0, 4), chips=2, seed=27, r=.03, tris=760, deco=[('+z', 'script', dict(cell=.14, hw=.28, hh=.07)), ('-z', 'script', dict(cell=.14, hw=.28, hh=.07))], corrupt=.5, cut=[(Prim(lambda p: .02 - p[:, 0] + .5 * (p[:, 1] - 4.46) + fbm(p, 6, 3, seed=31) * .16), .006)])
block('jamb_l', (.52, 3.68, -.62), (.165, .46, .155), 'chest', rot=(0, 0, -3), chips=1, seed=28, r=.03, tris=800, deco=[('+z', 'script', dict(cell=.15, hw=.075, hh=.30, v=-.1)), ('-z', 'script', dict(cell=.15, hw=.075, hh=.30, v=-.1)), ('+x', 'courses', dict(ch=.31, cw=2, glow=0))], corrupt=1.0, cut=[(Prim(lambda p: 3.98 - p[:, 1] - .45 * (p[:, 0] - .52) + fbm(p, 5, 3, seed=33) * .22), .006)])
block('backplate', (0, 2.96, -.60), (.60, .60, .13), 'chest', chips=4, seed=16, r=.04, deco=[('-z', 'dial', dict(R=.47)), ('-z', 'frame', dict(inset=.035, glow=0))], tris=1500, corrupt=.4)
block('spineblock', (0, 2.36, -.40), (.17, .17, .14), 'spine', chips=2, seed=17, deco=[('-z', 'steps', dict(R=.13, cell=.05))], tris=300)
for s, m in (('l', 1), ('r', -1)):
    # half-disc doors, hinged on the outer rim; together they read as one dial like the sealed gate
    def half(p, m=m):
        q = p - vec(0, 2.98, .545); r = np.hypot(q[:, 0], q[:, 1]); d = np.maximum(r - .425, np.abs(q[:, 2] + .10 * r * r) - .042); j = .012 + .035 * (np.abs(((q[:, 1] / .22) % 1) - .5) < .25)
        return smax(d, j - q[:, 0] * m + fbm(p, 9, 2) * .012, .012)
    b = Body('shutter_' + s, [Part('shutter_' + s, Prim(half), 'core_shutter_' + s, k=0, mat='stone', relief=lambda p: worn(p, 21) * .7 - .018 * sstep(.012, .006, dial(p[:, 0], p[:, 1] - 2.98, .375, 5)) * (p[:, 2] > .50) - .03 * cracks(p, 2.2, 21)),
                              Part('hinge', cyl((.445 * m, 2.98, .550), Vy, .046, .17, .01), 'core_shutter_' + s, k=.004, mat='bronze'), Part('strap', rbox((.375 * m, 2.98, .575), (.075, .050, .022), .01), 'core_shutter_' + s, k=.004, mat='bronze')], res=.0125, tris=1100, soft=.01)
    b._bb = (np.array([min(0, .55 * m), 2.48, .40]), np.array([max(0, .55 * m), 3.48, .68])); b.deco = 'shutter'; b.seed = 21; b.corrupt = .25; b.split = {'shutter_' + s: [Vz, -Vz, Vx, -Vx, Vy, -Vy]}; b.density = 1.25; b.flat = True; all_bodies.append(b)
for i in range(6):
    a = 60 * i + 30; c = BP[f'key{i + 1}']; block(f'keystone{i + 1}', c, (.098, .070, .085), f'key{i + 1}', rot=(0, 0, -a), taper=-.35, r=.014, chips=1, seed=30 + i, res=.0085, tris=180, wear=.35, deco=[('+z', 'script', dict(cell=.075, hw=.036, hh=.036, w=.007))], depth=.010)
# ---- head: carved mask, stepped crown, broken halo
bronze('neckring', [(cyl((0, 3.62, .26), Vy, .23, .16, .02), 0), (torus((0, 3.70, .28), Vy, .24, .045), .01)], 'neck', ((-.4, 3.38, -.15), (.4, 3.9, .7)), tris=360, split=[Vz, -Vz, Vx, -Vx, Vy, -Vy])
HC = np.array([0, 3.87, .48]); HS = 1.18


def headf(p):
    """Carved temple face: block skull, long mask, brow lintel, pillar nose, slot eyes, hanging side panels."""
    q = (p - HC.astype(F)) / HS; x, y, z = q.T; ax = np.abs(x); m = np.stack([ax, y, z], 1)
    d = rbox((0, .01, -.06), (.225, .265, .225), .05, None, .10)(q)
    face = np.maximum(np.maximum(ax - .200 + .16 * np.maximum(-.02 - y, 0), np.abs(y + .015) - .290), np.abs(z - .185 + .62 * ax * ax + .25 * (y - .05) ** 2) - .045); d = smin(d, face, .02)
    d = smin(d, rbox((.095, .140, .225), (.125, .042, .065), .014, euler(16, 16, 9))(m), .010)          # scowling brow
    d = smin(d, rbox((0, .015, .250), (.030, .165, .050), .010, euler(-9), .50)(q), .010)              # nose pillar
    d = smin(d, rbox((.128, -.070, .195), (.050, .085, .035), .016, euler(4, 24, -16))(m), .018)       # cheek planes
    d = smin(d, cyl((.285, -.020, .045), (.86, .0, .50), .150, .036, .012)(m), .006)                    # ear dials
    d = smin(d, cyl((.312, -.020, .061), (.86, .0, .50), .060, .040, .012)(m), .006)
    d = smin(d, rbox((0, -.112, .262), (.060, .030, .042), .014, euler(-10))(q), .014)                 # flared nostrils
    d = smin(d, rbox((.225, .235, .0), (.060, .040, .190), .014)(m), .008)
    e = rbox((.104, .060, .250), (.064, .023, .095), .008, euler(0, 14, 15))(m); d = smax(d, -e, .006)
    d = smax(d, -rbox((0, -.235, .215), (.128, .062, .085), .008)(q), .006)                            # mouth recess for the jaw
    return d * HS


CC = vec(0, 4.05, .30)


def crownf(p):
    """Stepped sunburst fan behind the face, snapped away on one side."""
    q = p - CC; x, y, z = q.T; r = np.hypot(x, y); a = np.degrees(np.arctan2(x, y)); notch = np.abs(((a + 11) / 22.5) % 1 - .5) * 2
    d = np.maximum(r - .50 + .035 * (notch < .22), np.abs(z + .05) - .055); d = np.minimum(d, np.maximum(r - .40, np.abs(z + .02) - .075)); d = np.minimum(d, np.maximum(r - .29, np.abs(z + .0) - .110)); d = np.maximum(d, -.05 - y)
    return smax(d, (x * .86 + y * .50) - .330 + fbm(p, 7, 2, seed=5) * .10, .008)


hb = Body('head_mask', [Part('head_mask', Prim(headf), 'head', k=0, mat='stone', relief=lambda p: worn(p, 41) * .7 - .016 * head_deco(p)[0] - .034 * cracks(p, 2.4, 44, .93)),
                        Part('crown', Prim(crownf), 'head', k=.008, mat='stone', relief=lambda p: worn(p, 42) * .7 - .016 * head_deco(p)[0] - .03 * cracks(p, 2.4, 44, .94)),
                        Part('band', Prim(lambda p: rbox((0, 4.170, .43), (.300, .032, .285), .012)(p)), 'head', k=.004, mat='bronze'),
                        Part('gem', cyl((0, 4.175, .72), Vz, .062, .020, .008), 'head', k=.004, mat='bronze')], res=.0125, tris=4200, soft=.01)


def head_deco(p):
    q = (p - HC.astype(F)) / HS; x, y, z = q.T; ax = np.abs(x); fr = z > .08
    d = np.where((np.abs(y - .218) < .034) & (ax < .17) & fr, glyphs(x + 2.04, y - .184, .068, 6), 9)                                      # forehead script
    e1 = q - np.stack([np.sign(x) * .285, 0 * x - .020, 0 * x + .045], 1).astype(F); e1x = e1[:, 0] * np.sign(x) * .5 - e1[:, 2] * .86; er = np.hypot(e1x, e1[:, 1])
    d = np.minimum(d, np.where((ax > .23) & (er < .147), np.minimum(np.abs(er - .128), np.where((er > .072) & (er < .118), glyphs(np.arctan2(e1x, e1[:, 1]) * .095 + 3, er - .072, .0497, 9), 9)), 9))
    c = p - CC; r = np.hypot(c[:, 0], c[:, 1]); cr = (c[:, 1] > .02) & (r > .295) & (np.abs(c[:, 2]) < .12)
    d = np.where(cr, np.minimum(np.where((r > .41) & (r < .47), np.abs(((np.degrees(np.arctan2(c[:, 0], c[:, 1])) / 11.25) % 1) - .5) * .09, 9), np.where((r > .305) & (r < .39), glyphs(np.arctan2(c[:, 0], c[:, 1]) * .345 + 3, r - .305, .085, 8), 9)), d)
    tear = np.where(fr & (y < .03) & (y > -.27), np.minimum(np.abs(ax - .082 - .012 * np.sin(y * 9)), np.abs(ax - .126 - .03 * y)), 9)               # weeping channels below the eyes
    g = sstep(.010, .0045, d); return np.maximum(g, sstep(.012, .005, tear)), g


hb.deco = head_deco; hb._bb = (np.array([-.60, 3.45, -.05]), np.array([.60, 4.65, 1.0])); hb.seed = 41; hb.corrupt = 1.0; hb.density = 1.5; hb.flat = True; hb.split = {'head_mask': [Vz, -Vz, Vx, -Vx, Vy, -Vy], 'crown': [Vz, -Vz, Vx + Vy * .5, -Vx + Vy * .5, -Vy]}; all_bodies.append(hb)
block('jawblock', (0, 3.585, .690), (.142, .066, .095), 'jaw', chips=1, seed=43, r=.016, res=.0105, wear=.4, tris=360, corrupt=1.0, density=1.4, deco=[('+z', 'courses', dict(ch=.062, cw=.058, w=.009, v=.0))])
block('beard', (0, 3.425, .690), (.105, .125, .060), 'jaw', rot=(6, 0, 0), chips=1, seed=44, r=.016, res=.0105, wear=.4, taper=-.75, tris=300, corrupt=.6, density=1.3, deco=[('+z', 'script', dict(cell=.066, hw=.033, hh=.099, w=.007))], depth=.012)
# ---- hammer arm (right, -X)
S, E_, Wr = BP['uarm_r'], BP['farm_r'], BP['hand_r']
bronze('ball_r', [(sphere(S, .30), 0), (cyl(S + [.26, .02, 0], Vx, .19, .28, .02), .02), (torus(S, Vz, .30, .04), .01)], 'uarm_r', (S - .55, S + .6), tris=460)
block('pauldron_r', (-1.42, 3.50, 0), (.50, .20, .53), 'clav_r', rot=(0, 0, 17), r=.045, chips=4, seed=51, chip=.6, taper=.10, res=.021, tris=1400, corrupt=.25, deco=[('-x', 'script', dict(cell=.17, hw=.425, hh=.085)), ('+z', 'script', dict(cell=.17, hw=.34, hh=.085)), ('-z', 'script', dict(cell=.17, hw=.34, hh=.085))])
block('pauldron_r1', (-1.35, 3.78, 0), (.37, .13, .41), 'brk_pauldron_r1', rot=(0, 0, 17), r=.04, chips=4, seed=56, chip=.8, taper=.12, tris=900, corrupt=.5, deco=[('+y', 'dial', dict(R=.29)), ('-x', 'courses', dict(ch=.4, cw=.2, glow=0)), ('+z', 'courses', dict(ch=.4, cw=.2, glow=0))])
block('pauldron_r2', (-1.72, 3.20, 0), (.27, .085, .46), 'clav_r', rot=(0, 0, 46), chips=3, seed=52, tris=520, deco=[('+y', 'script', dict(cell=.14, hw=.14, hh=.35)), ('-x', 'frame', dict(inset=.03, glow=0))])
ax = E_ - S; ax /= np.linalg.norm(ax)
bronze('uarm_r_rod', [(cone(S, E_, .16, .14), 0), (cyl(S + ax * .80, ax, .18, .05, .01), .01), (cyl(S + ax * .90, ax, .165, .03, .01), .01), (cone(S + [.06, -.10, .30], E_ + [.02, .08, .36], .045, .045), .01), (cone(S + [.06, -.10, -.30], E_ + [.02, .08, -.36], .045, .045), .01)], 'uarm_r', (E_ - [.35, .25, .55], S + [.4, .3, .55]), tris=760)
block('uarm_r_cuff', S + ax * .50 + [-.04, 0, 0], (.265, .27, .295), 'uarm_r', rot=(0, 0, -21), chips=3, seed=53, taper=.10, tris=800, deco=[('+z', 'courses', dict(ch=.18, cw=.30, glow=0)), ('-x', 'steps', dict(R=.20, cell=.07)), ('-z', 'courses', dict(ch=.18, cw=.30, glow=0))], extra=band(S + ax * .50 + [-.04, 0, 0], (.265, .27, .295), (0, 0, -21), -.78, .10, high=.028))
bronze('elbow_r', [(cyl(E_, Vz, .215, .29, .03), 0), (cyl(E_, Vz, .12, .35, .02), .01), (torus(E_ + [0, 0, .24], Vz, .205, .032), .01), (torus(E_ - [0, 0, .24], Vz, .205, .032), .01)], 'farm_r', (E_ - .45, E_ + .45), tris=560)
FR_ROT = (-14, 0, -9); R_H = euler(*FR_ROT).astype(float)
block('farm_r_stone', E_ * .47 + Wr * .53, (.345, .335, .360), 'farm_r', rot=FR_ROT, taper=-.24, r=.045, chips=4, seed=54, res=.02, tris=1400, deco=[('+z', 'script', dict(cell=.16, hw=.16, hh=.24)), ('-x', 'courses', dict(ch=.22, cw=.37, glow=0)), ('-z', 'courses', dict(ch=.22, cw=.37, glow=0)), ('+x', 'courses', dict(ch=.22, cw=.37, glow=0))], corrupt=.2, extra=band(E_ * .47 + Wr * .53, (.345, .335, .360), FR_ROT, .76, -.24, high=.032) + band(E_ * .47 + Wr * .53, (.345, .335, .360), FR_ROT, -.84, -.24, high=.026))
HM = Wr + R_H @ np.array([0, -.50, 0])      # middle of the hammer block; striking face is its far end


def hloc(x, y, z):
    return HM + R_H @ np.array([x, y, z], float)


bronze('wrist_r', [(cyl(Wr, (Wr - E_), .33, .085, .02), 0), (torus(Wr, (Wr - E_), .34, .05), .01)], 'hand_r', (Wr - .6, Wr + .5), tris=900)
RH32 = euler(*FR_ROT)
knuck = [(rbox(hloc(-.36 + .24 * i, -.40, .52), (.095, .135, .090), .028, RH32 @ euler(16, 0, 0), .25), dict(k=.008, mat='stone', relief=lambda p: worn(p, 57))) for i in range(4)]
block('hammer', HM, (.40, .37, .42), 'hand_r', rot=FR_ROT, r=.05, chips=2, seed=55, chip=.3, res=.022, tris=3400, corrupt=.35, taper=.12,
      extra=[(rbox(hloc(0, -.42, 0), (.52, .19, .54), .05, RH32, .06), dict(k=.01, mat='stone', relief=lambda p: worn(p, 58) - .020 * hd(p)[0] - .03 * cracks(p, seed=58)))] + knuck
      + [(rbox(hloc(0, -.185, .0), (.475, .045, .500), .018, RH32), {}), (rbox(hloc(0, .30, .0), (.405, .035, .430), .018, RH32), {})] + [(cyl(hloc(sx * .485, -.42, sz * .30), R_H[:, 0], .06, .055, .012), {}) for sx in (-1, 1) for sz in (-1, 1)],
      deco=[('-x', 'script', dict(cell=.16, hw=.24, hh=.16, v=.06)), ('+x', 'script', dict(cell=.16, hw=.24, hh=.16, v=.06)), ('+z', 'script', dict(cell=.16, hw=.24, hh=.16, v=.06)), ('-z', 'dial', dict(R=.18, v=.07))])
hd = Deco(hloc(0, -.42, 0), (.52, .19, .54), RH32, [('-y', 'dial', dict(R=.40)), ('-x', 'frame', dict(inset=.05, glow=0)), ('+x', 'frame', dict(inset=.05, glow=0)), ('-z', 'script', dict(cell=.17, hw=.425, hh=.085))], 58)
hb1 = all_bodies[-1].deco; all_bodies[-1].deco = lambda p: tuple(np.where(((p - HM.astype(F)) @ RH32)[:, 1] < -.23, x, y) for x, y in zip(hd(p), hb1(p)))
# ---- shield arm (left, +X)
S, E_, Wr = BP['uarm_l'], BP['farm_l'], BP['hand_l']; ax = E_ - S; ax /= np.linalg.norm(ax)
bronze('ball_l', [(sphere(S, .26), 0), (cyl(S - [.23, -.02, 0], Vx, .17, .26, .02), .02), (torus(S, Vz, .26, .035), .01)], 'uarm_l', (S - .55, S + .5), tris=420)
block('pauldron_l', (1.30, 3.52, 0), (.42, .17, .46), 'clav_l', rot=(0, 0, -15), r=.04, chips=5, seed=61, chip=.8, taper=.08, tris=1100, corrupt=.7, deco=[('+z', 'script', dict(cell=.15, hw=.30, hh=.075)), ('-z', 'script', dict(cell=.15, hw=.30, hh=.075)), ('+x', 'script', dict(cell=.15, hw=.375, hh=.075))])
block('pauldron_l1', (1.22, 3.75, -.02), (.28, .12, .33), 'brk_pauldron_l1', rot=(5, 0, -20), r=.035, chips=5, seed=62, chip=1.2, taper=.12, tris=700, corrupt=1.0, deco=[('+z', 'courses', dict(ch=.4, cw=.17, glow=0)), ('+y', 'steps', dict(R=.22, cell=.08))])
bronze('uarm_l_rod', [(cone(S, E_, .135, .12), 0), (cyl(S + ax * .80, ax, .15, .05, .01), .01), (cone(S + [-.05, -.08, .25], E_ + [-.02, .08, .30], .038, .038), .01), (cone(S + [-.05, -.08, -.25], E_ + [-.02, .08, -.30], .038, .038), .01)], 'uarm_l', (E_ - [.4, .25, .5], S + [.35, .3, .5]), tris=640)
block('uarm_l_cuff', S + ax * .49 + [.02, 0, 0], (.215, .26, .245), 'uarm_l', rot=(0, 0, 18), chips=3, seed=63, taper=.10, tris=640, deco=[('+z', 'courses', dict(ch=.18, cw=.26, glow=0)), ('+x', 'script', dict(cell=.13, hw=.13, hh=.195)), ('-z', 'courses', dict(ch=.18, cw=.26, glow=0))], extra=band(S + ax * .49 + [.02, 0, 0], (.215, .26, .245), (0, 0, 18), -.78, .10, high=.026))
bronze('elbow_l', [(cyl(E_, Vz, .18, .24, .03), 0), (cyl(E_, Vz, .10, .29, .02), .01), (torus(E_ + [0, 0, .19], Vz, .17, .03), .01), (torus(E_ - [0, 0, .19], Vz, .17, .03), .01)], 'farm_l', (E_ - .4, E_ + .4), tris=460)
block('farm_l_stone', E_ * .46 + Wr * .54, (.24, .30, .25), 'farm_l', rot=(-17, 0, 8), taper=-.18, chips=3, seed=64, tris=760, deco=[('+z', 'courses', dict(ch=.17, cw=.30, glow=0)), ('-x', 'script', dict(cell=.13, hw=.13, hh=.195)), ('-z', 'courses', dict(ch=.17, cw=.30, glow=0))], extra=band(E_ * .46 + Wr * .54, (.24, .30, .25), (-17, 0, 8), .72, -.18, high=.028))
hp = [(rbox(Wr + [.0, -.11, .03], (.145, .13, .16), .035, euler(-17, 0, 8)), 0, 'stone')]
for i in range(3):
    hp.append((rbox(Wr + [-.105 + .105 * i, -.27, .135], (.046, .085, .055), .018, euler(-6, 0, 8)), .004, 'stone')); hp.append((rbox(Wr + [-.095 + .105 * i, -.375, .085], (.043, .060, .060), .018, euler(38, 0, 8)), .004, 'stone'))
hp.append((rbox(Wr + [-.175, -.19, .16], (.045, .095, .055), .018, euler(-20, 0, -16)), .004, 'stone')); hp.append((cyl(Wr, Wr - E_, .185, .05, .01), .004))
bronze('fist_l', hp, 'hand_l', (Wr - .55, Wr + .45), tris=760, relief=lambda p: worn(p, 65) * .7)
SR = (0, 58, 0); SC = np.array([2.10, 1.84, .30]); SRm = euler(*SR).astype(float)


def bite(x, y, r, sd):
    """Ragged piece missing from the slab outline."""
    return Prim(lambda p: length(((p - SC.astype(F)) @ SRm.astype(F)) * vec(1, 1, .3) - vec(x, y, 0)) - r + fbm(p, 6, 3, seed=sd) * .16), .008


def slabcrack(p):
    """The great split running down the tower shield."""
    q = (p - SC.astype(F)) @ SRm.astype(F); l = .16 + .22 * q[:, 1] + .09 * np.sin(q[:, 1] * 6) + fbm(p, 4, 3, seed=9) * .16
    return np.maximum(np.abs(q[:, 0] - l) - .016, -.25 - q[:, 1])


def onslab(x, y, z):
    return SC + SRm @ np.array([x, y, z], float)


block('shield_slab', SC, (.70, 1.24, .095), 'shield', rot=SR, r=.03, chips=2, seed=71, chip=1.2, res=.021, tris=3000, corrupt=.45, depth=.022, wear=1.2, density=1.1,
      cut=[bite(-.76, 1.28, .38, 5), bite(.78, -1.22, .32, 7), bite(.78, .54, .15, 11), (Prim(slabcrack), .004)],
      extra=[(rbox(onslab(0, y, 0), (.725, .050, .125), .02, euler(*SR)), {}) for y in (.64, -.64)] + [(cyl(onslab(0, 0, .08), SRm @ Vz, .14, .08, .03), {}), (torus(onslab(0, 0, .10), SRm @ Vz, .17, .022), {})]
      + [(cyl(onslab(x, y, .115), SRm @ Vz, .038, .03, .01), {}) for x in (-.58, -.2, .2, .58) for y in (-.64, .64)]
      + [(cone(E_ * .7 + Wr * .3, onslab(0, .25, -.05), .065, .065), {}), (cone(E_ * .25 + Wr * .75, onslab(0, -.25, -.05), .065, .065), {})],
      deco=[('+z', 'dial', dict(R=.50, w=.014)), ('+z', 'script', dict(cell=.20, hw=.50, hh=.20, v=.94, w=.014)), ('+z', 'script', dict(cell=.20, hw=.50, hh=.20, v=-.94, w=.014)), ('+z', 'frame', dict(inset=.055, glow=0)), ('-z', 'courses', dict(ch=.42, cw=.7, glow=0))])
# ---- legs
for s, m in (('l', 1), ('r', -1)):
    T, K_, A_ = BP['thigh_' + s], BP['shin_' + s], BP['foot_' + s]; sd = 80 if m > 0 else 90; ox, inn = ('+x', '-x') if m > 0 else ('-x', '+x')
    bronze('hip_' + s, [(sphere(T, .22), 0), (cyl(T - [.12 * m, 0, 0], Vx, .15, .22, .02), .01), (cone(T, K_, .15, .12), .02)], 'thigh_' + s, (np.minimum(T, K_) - .32, np.maximum(T, K_) + .32), tris=420)
    block('thigh_' + s, T * .52 + K_ * .48 + [.02 * m, 0, 0], (.265, .30, .295), 'thigh_' + s, rot=(-6, 0, 9 * m), taper=-.18, r=.045, chips=3, seed=sd + 1, tris=1000, deco=[('+z', 'courses', dict(ch=.21, cw=.36, glow=0)), (ox, 'script', dict(cell=.15, hw=.225, hh=.15)), ('-z', 'courses', dict(ch=.21, cw=.36, glow=0))], extra=band(T * .52 + K_ * .48 + [.02 * m, 0, 0], (.265, .30, .295), (-6, 0, 9 * m), .70, -.18, high=.030))
    bronze('knee_' + s, [(cyl(K_, Vx, .175, .265, .03), 0), (cyl(K_, Vx, .10, .32, .02), .01), (torus(K_ + [.21, 0, 0], Vx, .165, .030), .01), (torus(K_ - [.21, 0, 0], Vx, .165, .030), .01)], 'shin_' + s, (K_ - .4, K_ + .4), tris=480)
    block('kneecap_' + s, K_ + [0, .06, .255], (.200, .195, .085), 'shin_' + s, rot=(-8, 0, 0), taper=-.38, chips=1, seed=sd + 2, r=.03, tris=420, deco=[('+z', 'dial', dict(R=.125, v=.03, w=.008))], density=1.2)
    block('shin_' + s, K_ * .47 + A_ * .53 + [0, 0, .03], (.375, .315, .375), 'shin_' + s, rot=(6, 0, 5 * m), taper=.26, r=.045, chips=4, seed=sd + 3, tris=1200, deco=[('+z', 'script', dict(cell=.16, hw=.16, hh=.16, v=-.09)), (ox, 'courses', dict(ch=.21, cw=.42, glow=.55)), ('-z', 'courses', dict(ch=.21, cw=.42, glow=0)), (inn, 'courses', dict(ch=.21, cw=.42, glow=.3))], extra=band(K_ * .47 + A_ * .53 + [0, 0, .03], (.375, .315, .375), (6, 0, 5 * m), -.80, .26) + band(K_ * .47 + A_ * .53 + [0, 0, .03], (.375, .315, .375), (6, 0, 5 * m), .74, .26, high=.026))
    bronze('ankle_' + s, [(sphere(A_ + [0, .02, 0], .18), 0), (cyl(A_ + [0, .02, 0], Vx, .11, .27, .02), .01)], 'foot_' + s, (A_ - .38, A_ + .38), tris=300)
    block('foot_' + s, A_ * [1, 0, 1] + [.01 * m, .150, .12], (.355, .150, .40), 'foot_' + s, r=.04, taper=.16, chips=3, seed=sd + 4, tris=860, deco=[(ox, 'script', dict(cell=.14, hw=.28, hh=.07)), ('+y', 'frame', dict(inset=.05, glow=0)), ('-z', 'script', dict(cell=.14, hw=.21, hh=.07))])
    for i in range(3):
        block(f'toe{i}_{s}', A_ * [1, 0, 1] + [(-.235 + .235 * i) + .01 * m, .115, .62 - (.04 if i != 1 else 0)], (.108, .115, .165), 'toe_' + s, rot=(5, 0, 0), taper=.12, r=.030, chips=1, seed=sd + 5 + i, res=.0125, tris=240, wear=.6)
# ---- hovering fragments torn from the left shoulder and crown
for i, (p, h, rt) in enumerate(zip(FRAG, [(.10, .13, .09), (.075, .06, .10), (.06, .085, .055), (.075, .05, .05)], [(20, 30, 14), (-14, 50, 25), (35, 10, -20), (10, 0, -38)])):
    block(f'fragment{i + 1}', p, h, f'frag{i + 1}', rot=rt, r=.015, chips=4, seed=100 + i, chip=.8, res=.010, tris=200, corrupt=1.2, deco=[('+z', 'frame', dict(inset=.02, w=.008))])


# ---------------------------------------------------------------- broken chains, roots and what grows on it
def link(c, d, side, a=.066, R=.068, t=.026):
    """One forged link: long axis d, broad side facing along `side` x d."""
    M = np.stack([norm(np.asarray(side, float)[None])[0], norm(np.asarray(d, float)[None])[0], np.zeros(3)], 1); M[:, 2] = np.cross(M[:, 0], M[:, 1]); M = M.astype(F); c = np.asarray(c, F)
    return Prim(lambda p: _link((p - c) @ M, float(a), float(R), float(t)))


@nj(nogil=True, cache=True)
def _link(q, a, R, t):
    out = np.empty(q.shape[0], np.float32)
    for i in range(q.shape[0]):
        y = max(abs(q[i, 1]) - a, 0.); d = np.sqrt(q[i, 0] ** 2 + y * y) - R; out[i] = np.sqrt(d * d + q[i, 2] ** 2) - t
    return out


SIX = [Vz, -Vz, Vx, -Vx, Vy, -Vy]


def rusty(p): return fbm(p, 22, 3, seed=9) * .006 + (worley(p, 24, 5)[2] - .5) * .003


for k, (par, p, n) in CHAIN.items():
    p = np.array(p, float); wall = -1 if p[2] < 0 else 1       # staple and plate that still hold it to the stone
    bronze(f'staple_{k}', [(rbox(p + [0, .07, -wall * .035], (.115, .085, .030), .014), 0), (torus(p + [0, .05, wall * .02], Vx, .062, .024), .008)] + [(cyl(p + [sx * .080, .115, -wall * .004], Vz, .020, .014, .006), .003) for sx in (-1, 1)], par, (p - .3, p + .3), tris=240, seed=5, split=SIX)
    for i in range(n):
        o = p + [0, -PITCH * 2 * i, 0]; last = i == n - 1
        for j in range(2):
            c = o + [0, -PITCH * (j + .5), 0]; side = Vx if (j % 2 == 0) else Vz
            q = [(link(c, Vy, side), 0)] + ([('sub', rbox(c + [.055, -.085, .0], (.050, .052, .050), .006, euler(0, 0, 30)), .004)] if last and j else [])      # the last link is torn open
            bronze(f'chain_{k}{i}{j}', q, f'chain_{k}{i + 1}', (c - .2, c + .2), tris=150, seed=5 + j, res=.012, relief=rusty, split=SIX)
HANG = bez([(-.50, 2.01, .40), (-.27, 1.80, .47), (0, 1.735, .49), (.27, 1.80, .47), (.50, 2.01, .40)], 200); sl = np.r_[0, np.cumsum(np.linalg.norm(np.diff(HANG, axis=0), axis=1))]; ns_ = int(round(sl[-1] / PITCH))
at_ = lambda t: np.array([np.interp(t * sl[-1], sl, HANG[:, i]) for i in range(3)])
for j in range(ns_):       # a length of it still lies across the hips
    a_, b_ = at_(j / ns_), at_((j + 1) / ns_); d_ = b_ - a_; d_ /= np.linalg.norm(d_); s_ = np.cross(d_, Vz); s_ /= np.linalg.norm(s_); sd_ = s_ * .72 + Vz * (.70 if j % 2 else -.70)
    bronze(f'hang{j}', [(link((a_ + b_) / 2, d_, sd_), 0)], 'hips', ((a_ + b_) / 2 - .2, (a_ + b_) / 2 + .2), tris=150, seed=5, res=.012, relief=rusty, split=SIX)
for m in (1, -1):
    c = np.array([.50 * m, 2.02, .36]); bronze('hook' + 'lr'[m < 0], [(cyl(c + [0, .01, -.01], Vz, .060, .045, .012), 0), (torus(c + [0, -.01, .045], Vx, .044, .020), .008)], 'hips', (c - .2, c + .2), tris=180, seed=5, split=SIX)


def bark(p): return ridge(p, (26, 7, 26), 2, seed=3) * .006 + fbm(p, 30, 2, seed=8) * .003


def root(name, bone, start, runs, seed, r0=.030):
    """Roots that found their way through the joints: each run wanders over the points given and ends in a thin tip."""
    g = np.random.default_rng(seed); q = []; lo, hi = np.full(3, 9.), np.full(3, -9.)
    for run in runs:
        c = bez(np.array([start if x is None else x for x in run], float), 4 * len(run)); c[1:-1] += g.normal(0, .010, (len(c) - 2, 3)); w = r0 * g.uniform(.75, 1.1) * np.linspace(1, .22, len(c)); lo, hi = np.minimum(lo, c.min(0)), np.maximum(hi, c.max(0))
        q.append((tube(c, w), .02 if q else 0, 'root'))
        for _ in range(2):       # side shoots
            i = g.integers(len(c) // 3, len(c) - 1); e = c[i] + g.normal(0, .05, 3) + [0, -g.uniform(.08, .20), 0]; q.append((tube([c[i], (c[i] + e) / 2 + g.normal(0, .015, 3), e], [w[i] * .7, w[i] * .5, .005]), .012, 'root')); lo, hi = np.minimum(lo, e), np.maximum(hi, e)
    b = bronze(name, q, bone, (lo - .12, hi + .12), tris=760, seed=seed, res=.011, relief=bark, split=[Vz, -Vz]); b.flat = False


root('root_jamb', 'chest', (-.52, 4.50, -.44), [[None, (-.36, 4.24, -.45), (-.42, 3.98, -.445), (-.62, 3.84, -.45), (-.60, 3.68, -.47), (-.48, 3.60, -.50)], [None, (-.70, 4.30, -.48), (-.71, 4.05, -.60), (-.70, 3.86, -.72), (-.56, 3.70, -.80)], [(-.52, 4.34, -.45), (-.66, 4.20, -.46), (-.56, 4.02, -.455), (-.40, 3.80, -.455)]], 3)
root('root_shoulder', 'clav_l', (1.05, 3.68, .40), [[None, (1.10, 3.66, .47), (1.12, 3.50, .49), (1.10, 3.32, .47), (1.16, 3.12, .44)], [(1.40, 3.62, .30), (1.44, 3.56, .47), (1.46, 3.40, .48), (1.42, 3.22, .43)], [(1.62, 3.52, .10), (1.735, 3.42, .14), (1.76, 3.24, .12), (1.72, 3.04, .10)]], 4)
root('root_lintel', 'chest', (.42, 3.62, .53), [[None, (.44, 3.52, .555), (.40, 3.36, .60), (.36, 3.22, .60)], [(-.86, 3.62, .40), (-.88, 3.55, .56), (-.90, 3.36, .555), (-.86, 3.16, .52)], [(.70, 3.64, -.30), (.72, 3.56, -.56), (.76, 3.30, -.54), (.70, 3.02, -.50), (.74, 2.82, -.46)]], 5, .026)
root('root_shin', 'shin_r', (-.52, .96, .44), [[None, (-.44, .78, .44), (-.52, .58, .47), (-.66, .44, .48)], [(-.84, 1.00, .34), (-.98, .86, .30), (-1.04, .62, .26), (-1.02, .40, .30)]], 6, .024)

v_, f_, n_, u_, own = [], [], [], [], []
for i, (par, p, d, L_, R_) in enumerate(GROW):
    g = np.random.default_rng(70 + i); d = np.array(d, float); d /= np.linalg.norm(d); items = [crystal(np.array(p) - d * .05, d, L_, R_, 300 + i, tip=.24)]
    for j in range(5 if L_ > .4 else 4):
        o = g.normal(size=3); o -= d * (o @ d); o /= np.linalg.norm(o); items.append(crystal(np.array(p) + o * R_ * g.uniform(.9, 1.7) - d * .05, d + o * g.uniform(.30, .85), L_ * g.uniform(.28, .66), R_ * g.uniform(.38, .72), 340 + i * 9 + j, tip=.24))
    a_, b_, c_, e_ = merge(items); f_ += [tuple(x + len(v_) for x in t) for t in b_]; own += [f'grow{i + 1}'] * len(a_); v_ += a_; n_ += c_; u_ += e_
ix_ = {b[0]: i for i, b in enumerate(bones)}; w_ = np.zeros((len(v_), len(bones))); w_[np.arange(len(v_)), [ix_[o] for o in own]] = 1
growth = Facets('growth', v_, f_, n_, u_, 'growth', weights=w_); growth.mesh = 'warden_growth'


# ---------------------------------------------------------------- core crystal
def icocore(c, r, seed=4):
    t = (1 + 5 ** .5) / 2; v = np.array([(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)], float); v /= np.linalg.norm(v[0])
    f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    g = np.random.default_rng(seed); V, N, U, Fc = [], [], [], []
    for i, (a, b, d) in enumerate(f):
        ap = norm((v[a] + v[b] + v[d])[None])[0] * g.uniform(1.12, 1.55)      # each face raised to a point
        for x, y in ((a, b), (b, d), (d, a)):
            p = np.array([v[x], v[y], ap]) * r; n = np.cross(p[1] - p[0], p[2] - p[0]); n /= np.linalg.norm(n); o = len(V); k = g.integers(24) / 24
            V += [c + q for q in p]; N += [n] * 3; U += [(k + .003, .8), (k + .038, .8), (k + .02, .15)]; Fc.append((o, o + 1, o + 2))
    return V, Fc, N, U


cv, cf_, cn, cu = icocore(BP['core_pivot'], .150); core = Facets('core', cv, cf_, cn, cu, 'core', attach='core_pivot')

# ---------------------------------------------------------------- paint
STONE, DARK, PALE, WARM = rgb('#5f625f'), rgb('#353b3d'), rgb('#928f80'), rgb('#6e6250')
LICH, MOSS = rgb('#7d8a6a'), rgb('#3f5546'); BRZ, BRL, BRD, PAT = rgb('#7d5a30'), rgb('#c89a55'), rgb('#33271b'), rgb('#3d7a6c')
TEALG, TEALH, SICK, AMB = rgb('#12c4b0'), rgb('#9ff5e4'), rgb('#b6d21c'), rgb('#ff9a1e')


def shade(c):
    c['ao'] = .40 + .60 * c['ao']          # hidden undersides show when it kneels, swings or falls apart: dark stone, not holes
    P = c['P']; b = c['body']; n = len(P); one = np.ones((n, 1), F); x, y, z = P.T; bz = c['mat']('bronze'); rt = c['mat']('root'); st = 1 - bz - rt; sd = b.seed
    if b.deco is None:
        gr = lit = np.zeros(n, F)
    elif isinstance(b.deco, str):
        gr = lit = sstep(.012, .006, dial(x, y - 2.98, .375, 5)) * (z > .50)
    else:
        gr, lit = b.deco(P)
    gr, lit = gr * st, lit * st
    b1 = fbm(P, 2.2, 4, seed=sd); up = sstep(.25, .9, c['N'][:, 1]); tv = np.random.default_rng(sd).uniform(-.10, .10)
    s = mix(one * STONE, one * WARM, sstep(-.1, .3, fbm(P, 1.6, 3, seed=sd + 5)) * .55); s = mix(s, one * DARK, sstep(-.02, .38, b1) * .32); s = tone(s, 1 + tv + (worley(P, 9, sd)[2] - .5) * .16)
    streak = sstep(.05, .45, fbm(P, (9, .9, 9), 3, seed=sd + 1)) * (1 - up); s = mix(s, one * DARK * .9, streak * .30)       # water staining
    s = mix(s, one * PALE, up * sstep(-.1, .3, fbm(P, 5, 4, seed=sd + 2)) * .45); s = mix(s, one * MOSS, up * sstep(.08, .28, fbm(P, 3.4, 4, seed=7)) * .65)
    s = mix(s, one * LICH, sstep(.16, .26, fbm(P, 6.5, 4, seed=19)) * .45); s = mix(s, one * MOSS * .8, sstep(.55, .0, y) * sstep(-.05, .3, b1) * .6)
    s = mix(s, one * DARK * .6, gr * .75)
    pt = sstep(-.10, .22, fbm(P, 5, 4, seed=sd + 3) + .30 * (1 - c['ao']) - .1); m = mix(one * BRZ, one * BRD, sstep(-.1, .3, fbm(P, 9, 3, seed=2)) * .5); m = mix(m, one * PAT, pt * .75); e = edges(c, .03, .2); m = mix(m, one * BRL, e * .85 * (1 - pt * .4))
    if b.name.startswith(('chain', 'hang', 'staple', 'hook')):      # iron-dark, eaten by rust, bright only where link rubs on link
        ru = sstep(-.12, .22, fbm(P, 11, 4, seed=12)); m = mix(mix(one * rgb('#3a3632'), one * rgb('#7a4526'), ru * .85), one * rgb('#9a8f7c'), e * .55 * (1 - ru * .6)); pt = ru * .8
    wood = mix(one * rgb('#5b4630'), one * rgb('#2b2119'), sstep(-.1, .3, ridge(P, (26, 7, 26), 2, seed=3) - .55)); wood = mix(wood, one * rgb('#4f6a34'), sstep(-.02, .22, fbm(P, 9, 3, seed=6) + .10 * up) * .75)
    base = s * st[:, None] + m * bz[:, None] + wood * rt[:, None]; rough = rt * .88 + st * (.80 - .10 * (1 - up)) + bz * (.36 + .34 * pt - .10 * e); metal = bz * (.95 - .75 * pt * (1 - e))
    c['curv'] = c['curv'] * .45; c['cav'] = np.where(c['cav'] < 0, c['cav'] * .6, c['cav'])
    base, rough = finish(c, base, rough, seed=sd % 7, freq=5, var=.13, edge=.6, cave=.45, ao=.5)
    # light: teal in the carving, sickly amber-green bleeding from fractures
    live = .10 + .90 * sstep(-.06, .10, fbm(P, 2.4, 3, seed=33)) * sstep(3.3, .6, length(P - vec(0, 2.98, .2))) ** .5; t = lit * live
    corr = getattr(b, 'corrupt', 0); fm = {'head_mask': (2.6, 44, .93), 'shutter_l': (2.2, 21, .955), 'shutter_r': (2.2, 21, .955)}.get(b.name, (1.5, sd, .955)); ck = cracks(P, fm[0], fm[1], fm[2]) * st
    halo = sstep(fm[2] - .30, fm[2], ridge(P + .10 * np.stack([fbm(P, 3, 3, seed=q) for q in (1, 2, 3)], 1), fm[0], 2, seed=fm[1], gain=.35)) * st
    base = tone(base, 1 - ck * .6); base = mix(base, one * rgb('#2f3a14'), halo * min(corr, 1) * .35)
    k = clamp(corr * 1.6) * ck * (.45 + .55 * sstep(-.1, .2, fbm(P, 3, 2, seed=77))); sick = mix(one * SICK, one * AMB, sstep(-.12, .18, fbm(P, 4, 2, seed=71)))
    emi = mix(one * TEALG, one * TEALH, t ** 3 * .25) * (t * .62)[:, None] + sick * (k * .95 + halo ** 3 * .10 * min(corr, 1))[:, None]
    if b.name == 'chest_main':       # the core lights its own chamber
        q = P - vec(0, 2.98, .22); ins = sstep(.44, .40, np.hypot(q[:, 0], q[:, 1])) * (z < .50) * (z > .0); emi = emi + TEALG[None] * (ins * .55 * np.exp(-np.maximum(length(q) - .3, 0) * 2.0) * (.5 + .5 * c['ao']))[:, None]
    if b.name == 'head_mask':        # burning eye slots
        q = P - HC.astype(F); ax_ = np.abs(q[:, 0]); q = q / HS; r = rbox((.104, .060, .22), (.066, .025, .10), .005, euler(0, 14, 15))(np.stack([ax_ / HS, q[:, 1], q[:, 2]], 1)); eye = sstep(.012, -.004, r) * (q[:, 2] < .205); ec = np.exp(-(((ax_ / HS - .100) / .040) ** 2 + ((q[:, 1] - .060 - .26 * (ax_ / HS - .104)) / .014) ** 2)); emi = emi + mix(one * SICK * .6, one * rgb('#ffe28a'), ec) * (eye * (.22 + .78 * ec))[:, None]
        tear = sstep(.022, .004, np.minimum(np.abs(ax_ / HS - .082 - .012 * np.sin(q[:, 1] * 9)), np.abs(ax_ / HS - .126 - .03 * q[:, 1]))) * (q[:, 2] > .08) * sstep(.05, .02, q[:, 1]) * sstep(-.27, .02, q[:, 1]); emi = emi + mix(one * AMB, one * SICK, sstep(-.2, .05, q[:, 1])) * (tear * .8 * sstep(-.25, .1, fbm(P, 9, 2, seed=55)))[:, None]; base = mix(base, one * .05, eye)
    if b.name.startswith('keystone'):
        emi = emi + TEALG[None] * (sstep(.2, -.6, c['N'][:, 0] * (P[:, 0] - 0) / .315 + c['N'][:, 1] * (P[:, 1] - 2.98) / .315) * .28 * st)[:, None]
    return dict(base=base, rough=rough, metal=metal, emi=clamp(emi).astype(F))


UPPER = ('chest', 'spine', 'clav', 'uarm', 'farm', 'hand', 'neck', 'head', 'jaw', 'core', 'key', 'frag', 'shield')
for b in all_bodies:
    b.loose = b.name in BREAK          # what lies beneath must not stay dark once the piece is gone
creature = Creature('warden', bones, all_bodies + [core, growth], shade, ao_dist=.7, slots={
    'main': dict(size=2048, material='warden_body', emissive=2.2, quality=84, nq=88, pad=5, fill=.70, half_emi=False), 'core': dict(size=128, material='warden_core', emissive=4.0, paint=paint_crystal(rgb('#0f6f6c'), rgb('#22d8c4'), rgb('#d9fff4'))),
    'growth': dict(size=256, material='warden_growth', emissive=2.6, paint=paint_crystal(rgb('#2a1105'), rgb('#c25a0e'), rgb('#ffcf80')))})
creature.ss = 1
if __name__ == '__main__':
    if '--only' in sys.argv:
        pat = sys.argv[sys.argv.index('--only') + 1].split(','); sys.argv = sys.argv[:sys.argv.index('--only')] + ['--fast']; creature.bodies = [b for b in creature.bodies if any(b.name.startswith(p) for p in pat)]
    run(creature)
