"""The deep warbands: Thornshot and Pot-Helm (goblins), Warbraid, Skullmother and the Pit Champion (orcs), and the longbow hunters of the same clan.

They stand on the same skeleton and the same construction as the heroes, so they wear real cloth and move with the heroes' clips; what makes
them goblins and orcs is sculpted here: long ears, tusks, green skins, war paint. SCALE brings each to her height in the game.
"""
import numpy as np
import geo, mats, rig as R, people, head, wear, hair, orn, mh
from geo import M, sstep, nrm
from wear import Env, plate, PI, noise3, uniform
from bake import Build, FLAT
from scipy.spatial import cKDTree

NAMES = ('thornshot', 'pothelm', 'warbraid', 'skullmother', 'champion', 'longbow')
SCALE = dict(thornshot=.865, pothelm=.90, warbraid=1.0, skullmother=.985, champion=1.02, longbow=1.02)
QUAL = dict(quality=dict(color=84, normal=82, orm=74, emit=80))
LEATHER, DARK, CLOTH, STEEL, BONE = ((.075, .040, .022), .6, 0), ((.028, .019, .014), .6, 0), ((.16, .12, .08), .9, 0), ((.20, .19, .18), .42, 1), ((.52, .45, .32), .6, 0)
FLAT.update({'f_' + k: v for k, v in dict(skin=((.17, .21, .07), .5, 0), eye=((.6, .45, .1), .1, 0), vest=LEATHER, dark=DARK, strap=LEATHER, cloth=CLOTH, cloth2=((.22, .05, .03), .9, 0), boot=DARK, sole=((.015, .012, .01), .8, 0), iron=STEEL, brass=((.32, .20, .08), .4, 1), bone=BONE, horn=((.16, .11, .07), .55, 0), fur=((.10, .065, .04), .95, 0), twine=((.30, .22, .12), .9, 0),
                                  wood=((.14, .085, .045), .7, 0), pot=((.10, .095, .09), .4, 1), copper=((.30, .13, .06), .4, 1), feather=((.10, .16, .12), .9, 0), feather2=((.34, .10, .04), .9, 0), red=((.30, .03, .02), .8, 0), hide=LEATHER).items()})
SKIN = {'thornshot': ('#76833f', '#8d5a3a', '#3a4322', '#7c453d'), 'pothelm': ('#7f7b3a', '#955a35', '#443f1d', '#7c4737'), 'warbraid': ('#6b8058', '#8d6650', '#34442f', '#6e4741'), 'skullmother': ('#74805f', '#8a5d4c', '#3a4230', '#6c3a38'), 'champion': ('#5b7549', '#86603f', '#2b3c25', '#5f4238'), 'longbow': ('#5f6f42', '#7d5f3c', '#2e3a22', '#54402f')}


# --- bodies -------------------------------------------------------------------------------------------------------------
def ears(h, length, aim, thin=.55, droop=0.):
    """Draw the ears out into long points; returns how far every vertex went, so that the hair can grow as if they were small."""
    v = h['v']; h['v0'] = v.copy(); e = head.mask('ears/*-ear-wing-incr', p=1.); d0 = np.zeros_like(v); hx = h['J']['head']
    for s in (1, -1):
        on = np.nonzero((e > .02) & (v[:, 0] * s > .03) & (np.abs(v[:, 1] - hx[1]) < .25))[0]; a = nrm(np.array(aim, float) * [s, 1, 1]); q = v[on]; root = q[e[on] < .25].mean(0); t = (q - root) @ a; t = np.clip(t / t.max(), 0, 1); k = t ** 1.3 * sstep(.10, .55, e[on]); r = q - root; r = r - np.outer(r @ a, a); top = nrm(np.cross(a, np.cross([0, 1., 0], a)))
        d0[on] = a * (length * k)[:, None] - r * (thin * k)[:, None] + top * (.10 * length * np.sin(k * PI))[:, None] - np.array([0, 1., 0]) * (droop * k ** 2)[:, None]
    v += d0; return d0


def calm(h):
    """Smooths the chest of the base body: everything there is worn under cloth, leather or iron, and nothing may press through."""
    q = head.body_sub(h); src = q.a['src'].astype(int); a = sstep(.0, .25, head.mask('breast/nipple-size-incr', 'breast/nipple-point-incr', p=.5)); q.a = {}; A = geo.adjacency(q)[0]; w = geo.adjacency(q)[1]; x = np.zeros(A.shape[0]); np.maximum.at(x, w, a[src])
    for _ in range(3): x = np.maximum(x, .85 * (A @ x))
    r = geo.smooth(q, 40, .5, 0, amount=np.clip(x * 2, 0, 1)[w]); h['v'][src] = r.v


def pchain(name, pts, parent, back=True):
    """Chain of bones through given points, so that a braid hangs exactly where it was modelled."""
    pts = np.asarray(pts, float); out = []; par = parent
    for i in range(len(pts) - 1): d = pts[i + 1] - pts[i]; L = np.linalg.norm(d); b = f'{name}{i + 1}'; out.append((b, par, pts[i].copy(), R.frame(d / L, z=[0, 0, -1. if back else 1.]), float(L))); par = b
    return out


class Woman(wear.Outfit):
    """Outfit on a warband body: bare skin that is cut away wherever something is worn over it, tusks, paint."""
    def __init__(s, name, budget, m, ear, coat=None, chains=None, fx=(.085, .085), shrink=-.11, mask=(.2, .5, .5)):
        h = people.make(name); calm(h); d0 = ears(h, *ear); B = wear.Body(h); B.ear = d0; s.name = name; b = Build(name, budget); J = B.J; B.chains = wear.body_chains(B, None, coat, None, fx=fx) + (chains(B) if chains else []); B.setup(R.bone_list(B.h, B.chains)); super().__init__(B, b, m, shrink=shrink, mask=wear.default_mask(B, *mask))
    def shorts(s, mat, end=.30, top=.02, tris=900): return s.b.add('shorts', geo.hem(geo.clip(s.st, np.minimum(s.hp[1] + top - s.st.v[:, 1], end - s.tt))), s.m[mat], tris)
    def bare(s, mat, tris, paint=None, reach=.034, drop=None, keep=.017):
        """Skin of arms, legs and body, left out where it cannot be seen. drop(v) < 0 takes more away."""
        B = s.B; W = B.h['W']; nm = R.DEFORM; hw = W[:, [nm.index(x) for x in ('head', 'jaw', 'neck', 'eye_l', 'eye_r')]].sum(1); y0 = s.nk[1] - .075 + .012; v = B.h['v0']
        q = head.body_sub(B.h, lambda f: ~((hw[f].min(1) > .02) & (v[f].mean(1)[:, 1] > y0) & (np.abs(v[f].mean(1)[:, 0]) < .115)) & (v[f][:, :, 1].mean(1) < s.nk[1] + .06)); q.a = {}; hi = geo.subsurf(q, 2).tri(); N = geo.vnormals(hi); tr = geo.bvh(*[p.hi for p in s.b.parts if p.set == 'body']); cov = np.zeros(len(hi.v), bool)
        for i, (p, n) in enumerate(zip((hi.v + N * .0004).tolist(), N.tolist())): cov[i] = tr.ray_cast(p, n, reach)[0] is not None or tr.ray_cast(p, [-x for x in n], .022)[0] is not None
        free = hi.v[~cov]; f = np.full(len(hi.v), keep); f[cov] -= cKDTree(free).query(hi.v[cov])[0]; f = f if drop is None else np.minimum(f, drop(hi.v)); hi = geo.clip(hi, f); hi.a = {}
        if paint is not None: hi.a['paint'] = paint(hi.v, geo.vnormals(hi))
        return s.b.add('skin', hi, mat, tris, uv=1.25, ao=1.)
    def face(s, skin, eye, paint=None): hi = s.finish_head(skin, eye); s.B.fullhead = s.B.head; return hi
    def scalp(s, extra=()):
        """Scalp for the hair, with the ears as they were before they were drawn out."""
        B = s.B; hi, lo, w = B.head; l2 = lo.copy(); l2.v = l2.v - B.ear[lo.a['src'].astype(int)]; B.head = (hi, l2, w); sc = hair.Scalp(B, extra); B.head = (hi, lo, w); return sc
    def tusks(s, mat, L=.030, r=.0060, at=.62, out=.30, cap=None, broken=None):
        """Lower tusks standing up over the lip, fixed to the jaw."""
        B = s.B; xs, my = B.h['mouth']; tree = geo.bvh(B.head[0]); mw = xs[-1]; res = {}
        for sd, k in (('l', 1), ('r', -1)):
            x = mw * at; y = np.interp(x, xs, my); q, n, ok = geo.project(np.array([[x * k, y - .0035, s.J['head'][2] + .3]]), tree, np.array([0, 0, -1.]), .5); p = q[0]; l = L * (broken[1] if broken and broken[0] == sd else 1.)
            c = geo.spline(np.array([p + [-.001 * k, -.010, -.010], p + [0, .000, .0015], p + [out * l * .45 * k, l * .55, .0050], p + [out * l * k * .85, l, .0020]]), 18); t = np.linspace(0, 1, 18); blunt = broken and broken[0] == sd; rr = r * (np.interp(t, [0, .3, 1], [1., 1., .55]) if blunt else np.interp(t, [0, .3, .75, 1], [1., 1., .62, .10])); g = geo.tube(c, 1., 10, scale=rr[:, None]); s.b.add('tusk_' + sd, g, s.m[mat], 130, w='jaw', set='head', uv=1.4); res[sd] = (c, rr)
            if blunt and cap: T_ = nrm(c[-1] - c[-4]); i0 = 10; cc = np.r_[c[i0:], [c[-1] + T_ * .0015, c[-1] + T_ * .0030]]; rs = np.r_[rr[i0:] + .0011, [rr[-1] + .0008, .0006]]; s.b.add('tuskcap', geo.tube(cc, 1., 10, scale=rs[:, None]), s.m[cap], 130, w='jaw', set='head', uv=1.4)
        return res
    def done(s, hr, size=1536, hsize=1024, **sock): d = s.result(hr, size, hsize, **sock); d['kw'] = QUAL; d['scale'] = SCALE[s.name]; return d


def skin_of(name, **kw): b, bl, sh, lp = SKIN[name]; return head.skin_material('f_skin', b, bl, sh, lips=lp, stub_col=kw.pop('stub', '#1c1512'), **kw)


def neckw(B, p, k=.5):
    o = np.zeros((len(p), len(B.names))); t = sstep(B.J['neck'][1] - .01, B.J['neck'][1] + .07, p[:, 1]) * k; o[:, B.ix('chest')] = 1 - t; o[:, B.ix('neck')] = t; return o


def settle(o, m, gap):
    """Armholes settle onto the arm instead of standing off."""
    J = o.J; m = m if 'hem' in m.a else geo.hem(m); q, N = geo.nearest(m.v, geo.bvh(o.B.mesh)); d = ((m.v - q) * N).sum(1); k = np.exp(-(m.a['hem'] / .026) ** 2) * sstep(J['upperarm_l'][0] - .085, J['upperarm_l'][0] - .040, np.abs(m.v[:, 0])) * (m.v[:, 1] > J['chest'][1] - .10); m.v = m.v - N * (np.clip(d - gap, 0, .05) * k)[:, None]; return m


def limb(o, sd, a='forearm', b='hand', ref=None, rmax=.10, trees=None, convex=.3):
    k = 1 if sd == 'l' else -1; return Env(trees or geo.bvh(o.arm(sd), o.B.mesh), o.J[f'{a}_{sd}'], o.J[f'{b}_{sd}'], np.array([.64 * k, .76, 0]) if ref is None else np.array(ref, float) * [k, 1, 1], rmax=rmax, smooth=(3, 3), convex=convex)


def wraps(env, t0, t1, turns, w=.020, off=.004, seed=0, th=.0035, wob=.0):
    """A strip of cloth or leather wound around a limb."""
    n = int(turns * 26); a = np.linspace(0, turns * 2 * PI, n) + seed; t = np.linspace(t0, t1, n) + .012 * np.sin(a * 2.3 + seed); p = env.p(a, t, off + .0012 * np.sin(a * 3 + seed)); return wear.strap(p, nrm(env.out(p)), w, th)


def twine(c, N, B_, r, turns, pitch, th=.0022, tail=0):
    """Cord wound around a line through c: N and B_ span the plane of the turns."""
    a = np.linspace(0, turns * 2 * PI, int(turns * 14)); ax = np.cross(N, B_); p = c + np.outer(np.cos(a) * r, N) + np.outer(np.sin(a) * r, B_) + np.outer((a / (2 * PI) - turns / 2) * pitch, ax); return geo.tube(p, th, 5)


def feather(L=.14, w=.030, bend=.02, seed=0):
    """A flight feather along +Y, face +Z: quill and a notched vane."""
    rg = np.random.default_rng(seed); y = np.linspace(0, L, 24); t = y / L; hw = w * .5 * np.interp(t, [0, .12, .2, .55, .85, 1], [0, .0, .7, 1., .7, .03]); nt = 1 - .22 * (np.sin(y * 260 + seed) > .75) * (t > .25); out = [geo.tube(np.c_[0 * y, y, bend * t ** 2 + .0006], .0013, 5, scale=np.interp(t, [0, 1], [1.2, .4])[:, None])]
    for s in (1, -1):
        P = np.stack([np.c_[s * hw * nt * u, y - .010 * u, bend * t ** 2 - .004 * u * u] for u in (0, .5, 1)], 1)
        for f in (1, -1): m = M(P.reshape(-1, 3) + [0, 0, .0003 * f], geo.grid(2, 23), np.stack([np.tile([0, .5, 1], 24) * .05, np.repeat(y, 3)], 1)).tri(); n = geo.vnormals(m)[:, 2].mean(); out.append(m if n * f > 0 else m.flip())
    return geo.join([x.tri() for x in out])


def fur(sc_c, roots, rg, L=(.05, .08), w=.030, down=.5, strips=(1, 2), tint=(.6, 1.), lift=.6, side=None):
    """Tufts of fur: short curved cards. roots: (points, outward normals)."""
    out = []
    for p, n in zip(*roots):
        l = rg.uniform(*L); g = np.array([0, -1., 0]); d = nrm(n * lift + g * down + (0 if side is None else side(p)) + rg.normal(0, .18, 3)); q = [p - n * .004]
        for i in range(4): q.append(q[-1] + d * l / 4); d = nrm(d + g * .22)
        out.append(hair.lock(np.array(q), sc_c, w * rg.uniform(.8, 1.2), int(rg.choice(strips)), .0, 1, taper=(.8, 1., .45), tint=rg.uniform(*tint), up=np.repeat(n[None], 5, 0), rootdark=.45))
    return out


def handprint(c, up, n, size=.085, flip=1):
    """A hand pressed on with paint: field 0..1 for points v with normals N."""
    n = nrm(np.asarray(n, float)); up = nrm(np.asarray(up, float) - n * (np.asarray(up, float) @ n)); rt = np.cross(up, n) * flip; k = size / .17
    def fn(v, N):
        d = v - c; x, y, z = d @ rt / k, d @ up / k, d @ n; f = 1 - np.hypot(x / .040, (y + .035) / .046); cap = lambda a, b, r: r - np.linalg.norm(np.stack([x, y], 1) - (np.array(a) + np.clip(((np.stack([x, y], 1) - a) @ (np.array(b) - a)) / ((np.array(b) - a) @ (np.array(b) - a)), 0, 1)[:, None] * (np.array(b) - a)), axis=1)
        g = np.maximum.reduce([cap((-.030, .0), (-.046, .060), .0088), cap((-.011, .010), (-.016, .082), .0094), cap((.010, .010), (.014, .076), .0092), cap((.029, .0), (.040, .052), .0080), cap((-.034, -.050), (-.070, -.014), .0100)]); return np.maximum(sstep(0, .16, f), sstep(-.001, .002, g)) * (np.abs(z) < .10) * (N @ n > .0)
    return fn


def hands_lr(*f): return lambda v, N: np.maximum.reduce([g(v, N) for g in f])


# --- Thornshot ----------------------------------------------------------------------------------------------------------
def thornshot(flat=False):
    L, C, T = mats.leather, mats.cloth, mats.metal; ch_ = orn.tex('chev', orn.chevron())
    m = dict(vest=L('f_vest', '#5c3f27', '#291a10', stitch=.005, wear=.9, cracks=.7, thread='#b59a63'), dark=L('f_dark', '#33261d', '#17100c', stitch=.004, wear=.9), strap=L('f_strap', '#6a472b', '#2d1c10', strap=.022, wear=.8), boot=L('f_boot', '#4a3221', '#20150d', wear=.9, dirt=1.), sole=L('f_sole', '#241b15', '#100c09', dirt=1.), cloth=C('f_cloth', '#6e6a42', '#35331f', .9, 'plain', dirt=.9, fray=1.), cloth2=C('f_cloth2', '#a0452c', '#4b1d12', .8, 'wool', dirt=.7, trim=(.022, '#3a2a22', (ch_, .08, .0005, '#d2a45a', None))),
             twine=C('f_twine', '#b0925f', '#6e5733', 2., 'plain', fray=0, dirt=.5), iron=T('f_iron', '#76726c', rough=.42, hammered=.7), brass=T('f_brass', '#a77c40', rough=.40, patina='#2a3d30'), bone=mats.plain('f_bone', '#cdbf9c', .55, bump=.0006), wood=mats.wood('f_wood', '#7d6040', '#3a2918', axis=1), feather=C('f_feather', '#4f6a58', '#1f2c26', .3, 'plain', fray=0, dirt=.2), feather2=C('f_feather2', '#c06a2c', '#5a2412', .3, 'plain', fray=0, dirt=.2))
    o = Woman('thornshot', .46, m, (.15, (.74, .34, -.58), .55, .02), coat=([.085, .085], [.085, .085])); B, b, J, hp, ch, nk, st = o.B, o.b, o.J, o.hp, o.ch, o.nk, o.st
    o.shorts('dark', .17, .05, 900); o.shoes('boot', 'sole', top=.40, tris=1000, off=.007, wrinkle=1.2, slim=.5, toe=.9); o.torso(.0095, 2, 12); env, ty = o.env, o.ty
    # short laced leather top over a cropped cloth shirt with one ragged sleeve
    sh = o.vest(arm=.012, neck=.094, hip=ch[1] - hp[1] - .100, crease=.0030); sh = settle(o, sh, .004); b.add('top', geo.shell(sh, .003, .015), m['cloth'], 1500); vs = o.vest(arm=-.030, neck=.118, hip=ch[1] - hp[1] - .070, crease=.0016, extra=lambda v: np.hypot(v[:, 0] / .030, (v[:, 1] - ch[1] - .145) / .115) - 1 + 9 * (v[:, 2] < 0)); vs = geo.offset(vs, .0042); b.add('vest', geo.shell(vs, .004, .012), m['vest'], 1500)
    tr = geo.bvh(vs, sh); lc = []
    for i in range(5):
        y = ch[1] + .012 + i * .027
        for s in (1, -1): q = np.c_[np.linspace(-.034, .034, 8) * s, np.linspace(y, y + .024, 8), np.full(8, .4)]; q, n_, _ = geo.project(q, tr, np.array([0, 0, -1.]), .6, .0035 + .0008 * s); lc.append(geo.tube(q, .0018, 5))
    b.add('lacing', geo.join(lc), m['twine'], 420)
    # the long shirt under it, tucked into the belt, knotted up a little in front
    gp = Env(geo.bvh(o.core), [0, hp[1] - .1, hp[2] - .012], [0, nk[1], nk[2] - .02], [0, 0, 1.], smooth=(2, 3), convex=.35).clear(.002); b.add('shirttail', plate(gp, (-PI, PI), (ty(hp[1] + .046), ty(ch[1] - .060)), .0048, .0035, lambda u, v: .84 + .24 * sstep(.10, .42, np.abs(u)) - v, lambda u, v: .0022 * np.sin(u * 31 + 3 * v) * np.sin(v * PI), n=(130, 30), close=True, inner=None), m['cloth'], 1100)
    # belt slung low, the quiver on her right hip, mini skirt of two ragged layers
    pa, N = o.belt([o.core], hp[1] + .030, 'strap', .036, .006, .006, tilt=(.10, 1, .05), tris=340, bk=dict(w=.046, h=.046, r=.0038, mat='brass', tris=200)); HW = uniform(B, hips=1.); se = o.skirt_env([o.core], hp[1] + .045, .26, .16); sw = wear.skirt_w(B, .03, .05, .95, .09, .55)
    jag = lambda u, v, k, a: 1 - v - a * (.5 + .5 * np.sin(u * k)) ** 1.5 - .05 * np.sin(u * k * 2.7 + 1)
    b.add('skirt0', plate(se, (-PI, PI), (.0, .86), .006, .0035, lambda u, v: jag(u, v, 31, .15), lambda u, v: .010 * v + .009 * sstep(.05, .9, v) * np.cos(u * 23), n=(150, 30), close=True, inner=None), m['cloth'], 1500, w=sw)
    for i, (a, h_, y1) in enumerate(((.62, .50, .74), (-.70, .46, .62), (1.62, .50, .70), (-1.66, .52, .76), (2.62, .52, .66), (-2.66, .50, .72))): b.add(f'flap{i}', plate(se, (a - h_, a + h_), (.0, y1), .0135 + .0025 * (i % 2), .004, lambda u, v, i=i: np.minimum(1 - np.abs(u) - .01, 1 - v - .16 * np.abs(u) ** 2 - .05 * np.sin(u * 7 + i) ** 2), lambda u, v: .010 * v + .006 * (1 - u * u) * v, n=(22, 18), inner=None), m['vest'], 230, w=sw)
    F, og = o.hang([-.97, 0, -.16], pa, N, .050, .0); Rq = R.axis_rot([1, 0, 0], .30) @ R.axis_rot([0, 0, 1], .10); F = F @ Rq; qy = np.linspace(-.30, .13, 24); body = geo.lathe(np.c_[np.interp(qy, [-.30, -.27, .0, .13], [.030, .037, .043, .048]), qy], 22); rim = [geo.sweep(np.c_[np.cos(x_) * r_, np.full(40, y_), np.sin(x_) * r_], geo.rrect(.010, .016, .003, 2), np.stack([np.cos(x_), 0 * x_, np.sin(x_)], 1), True) for x_ in [np.arange(40) * 2 * PI / 40] for y_, r_ in ((.125, .049), (-.05, .0435), (-.27, .0385))]
    b.add('quiver', body.xf(F, og), m['dark'], 260, w=HW); b.add('quiver_rims', geo.join(rim).xf(F, og), m['strap'], 420, w=HW); b.add('quiver_hole', geo.lathe([[0, .085], [.046, .085], [.046, .128]], 16).flip().xf(F, og), m['dark'], 60, w=HW); rg = np.random.default_rng(5); ar, fl = [], []
    for i in range(7):
        a = i * 2.4; r_ = .024 * np.sqrt((i + .4) / 7); t_ = np.array([np.cos(a) * r_, .10, np.sin(a) * r_]); tip = t_ + [np.cos(a) * .018, .17 + rg.uniform(-.02, .03), np.sin(a) * .018]; ar.append(geo.tube(np.linspace(t_, tip, 4), .0032, 6)); d = nrm(tip - t_)
        for j in range(3): x_ = a + j * 2.09; e = nrm(np.array([np.cos(x_), 0, np.sin(x_)])); w_ = nrm(np.cross(d, e)); y_ = np.linspace(0, 1, 7); P = np.stack([tip - d * (.075 * (1 - y_) + .008)[:, None] + e * (.002 + .015 * h_ * np.sin(np.clip(y_ * 1.15, 0, 1) * PI) ** .6)[:, None] for h_ in (0, 1)], 1).reshape(-1, 3); q = M(P, geo.grid(1, 6), np.stack([np.tile([0, .02], 7), np.repeat(y_ * .07, 2)], 1)).tri(); fl += [q, M(q.v + w_ * .0002, q.f[:, ::-1], q.uv)]
    b.add('arrows', geo.join(ar).xf(F, og), m['wood'], 260, w=HW); b.add('fletch', geo.join(fl).xf(F, og), m['feather2'], None, w=HW, lo=geo.join(fl).xf(F, og)); q_ = geo.spline(np.array([pa[wear.at_angle(pa, N, [-.97, 0, -.16])] + [-.004, .010, 0], og + F @ np.array([0, .06, -.046])]), 8); 
    F, og = o.hang([.72, 0, .55], pa, N, .006, -.012); bd, fp = wear.pouch(.080, .085, .040); b.add('pouch', bd.xf(F, og), m['dark'], 200, w=HW); b.add('pouch_f', fp.xf(F, og), m['vest'], 150, w=HW); b.add('pouch_b', wear.stud(.007, k=8).xf(F, og + F @ np.array([0, -.036, .046])), m['bone'], 40, w=HW)
    # arms: a long leather bracer and glove strap on the bow arm, twine and cloth on the other
    ae = limb(o, 'l'); b.add('bracer', plate(ae, (0, 2 * PI), (.16, .94), .0040, .0035, n=(44, 20), close=True), m['vest'], 420, w='forearm_l'); b.add('bracer_lace', geo.join([geo.tube(ae.p(np.linspace(PI - .45, PI + .45, 7) * 1., np.linspace(t, t + .07, 7), .0100), .0018, 5) for t in np.linspace(.24, .80, 6)]), m['twine'], 260, w='forearm_l')
    ar_ = limb(o, 'r'); b.add('wrap_r', wraps(ar_, .55, .95, 5, .022, .0035, 1), m['cloth2'], 460, w='forearm_r'); ua = limb(o, 'r', 'upperarm', 'forearm'); b.add('armband', wraps(ua, .44, .56, 2, .016, .004, 2), m['twine'], 220, w='upperarm_r')
    # legs: a thigh strap with spare heads on the left, wrapped calf on the right
    lg = o.leg('l'); t0, t1 = J['thigh_l'], J['calf_l']; ax = nrm(t1 - t0); sp, p_, n_ = wear.hull_strap([lg], t0 + (t1 - t0) * .44, ax + [0, 0, .10], .024, .0045, .002); b.add('garter', sp, m['strap'], 240); hd = []
    for j, an in enumerate((.35, .0, -.35)): i = wear.at_angle(p_, n_, [1., 0, an + .15]); z = nrm(n_[i]); F_ = np.stack([np.cross(-ax * -1, z), -ax, z], 1); F_[:, 0] = np.cross(F_[:, 1], F_[:, 2]); hd.append(geo.sweep(np.c_[0 * np.arange(8.), np.linspace(-.046, .030, 8), 0 * np.arange(8.)], geo.rrect(1., 1., .2, 1), np.array([0, 0, 1.]), scale=np.c_[[.004, .010, .017, .015, .012, .006, .005, .005], np.full(8, .0055)]).xf(F_, p_[i] + z * .0055))
    b.add('spare_heads', geo.join(hd), m['iron'], 240); cf = Env(geo.bvh(o.leg('r')), J['calf_r'], J['foot_r'], [0, 0, 1.], rmax=.12, smooth=(2, 2)); b.add('calfwrap', wraps(cf, .30, .66, 4, .022, .0030, 2.), m['cloth2'], 480, w='calf_r'); [b.add(f'bootcuff_{sd}', geo.sweep(q, geo.rrect(.026, .010, .004, 2), nrm(e.out(q)), True), m['cloth'], 260, w='calf_' + sd) for sd in 'lr' for e in [Env(geo.bvh(o.boots[0 if sd == 'l' else 1]), J['foot_' + sd], J['calf_' + sd], [0, 0, 1.], rmax=.16, smooth=(2, 2))] for q in [e.p(np.arange(50) * 2 * PI / 50, .36 + .012 * np.sin(np.arange(50) * .7), .003)]]
    # half-mask scarf: drawn up over the nose, gathered around the neck, one end down the back
    sk = skin_of('thornshot', age=.02, grime=.35, freckles=.9, lip_amt=.7, makeup=.9, paint='#b9c26a'); hi = o.face(sk, head.eye_material('f_eye', '#c9a12c', '#f2d974', sclera='#e0d6b6')); bare = o
    eyl = B.eyes['l'][0]; hc = J['head'] + [0, .045, .012]; me = Env(geo.bvh(hi), hc - [0, .10, 0], hc + [0, .06, 0], [0, 0, 1.], rmax=.22, smooth=(2, 2), convex=.6, gap=.002); top = lambda th: (eyl[1] - .020 - (hc[1] - .10)) / .16 - .03 * np.cos(th) * 0 - .30 * (1 - np.cos(th)) * .5
    mk = plate(me, (-PI, PI), (-.06, 1.), .0036, .0030, lambda u, v: top(u * PI) + .115 * np.exp(-(u * PI / .30) ** 2) - (v * 1.06 - .06), lambda u, v: .0028 * np.sin(v * 38 + 5 * np.cos(u * PI) + u * 3) * sstep(.8, .2, v), n=(110, 50), close=True); mk = geo.push_out(mk, geo.bvh(hi), .0066, 3); b.add('mask', mk, m['cloth2'], 1700, w='head', set='body')  # all of it goes with the head: her chin is in it
    b.add('scarf', geo.fuse(wear.cowl(nk + [0, .004, .002], 2, .084, (.022, -.016), .040, (.026, .017), 7, grow=.012), .0032, 3), m['cloth2'], 1300, w=lambda p: neckw(B, p), ext=.008, auto=True)
    o.bare(sk, 6400, paint=lambda v, N: stripes(o, v)); warp(o, hi, sk)
    d = o.done(mohawk(o, hi), back=.02); [press(q, mk, hc[2] + .05) for p in d['build'].parts if p.name == 'head' for q in {id(x): x for x in (p.hi, p.lo)}.values()]; return d


def stripes(o, v):
    """Dabs of light paint on the left thigh and both upper arms."""
    t = wear.limb_t(o.B, v, 'thigh_l', 'calf_l'); a = np.zeros(len(v)); fr = v[:, 2] - .03; w = noise3(v, 30, 3) * .010
    for c in (.60, .68, .76): a = np.maximum(a, sstep(.022, .012, np.abs(t - c + w + .25 * (v[:, 0] - o.J['thigh_l'][0]))) * (v[:, 0] > 0) * sstep(.0, .03, fr + .02) * sstep(.055, .035, np.abs(v[:, 0] - o.J['thigh_l'][0] - .03)))
    return a


def press(m, mask, z0):
    """Lays what of the nose is under the scarf flat against her face, so that it does not come through the cloth."""
    f = mask.v[mask.v[:, 2] > z0 + .01]; i = np.where((np.abs(m.v[:, 0]) < .030) & (m.v[:, 2] > z0))[0]; d = np.hypot(m.v[i, None, 0] - f[None, :, 0], m.v[i, None, 1] - f[None, :, 1]); o = np.argsort(d, 1)[:, :5]; z = f[o, 2].min(1) # the cloth in front of it
    k = (m.v[i, 1] < mask.v[np.abs(mask.v[:, 0]) < .012, 1].max() - .006) & (np.take_along_axis(d, o, 1).min(1) < .02); m.v[i[k], 2] = np.minimum(m.v[i[k], 2], z[k] - .009)


def warp(o, hi, sk): hi.a['paint'] = np.zeros(len(hi.v)) if 'paint' not in hi.a else hi.a['paint']


def mohawk(o, hi, tone=('thornshot', '#1a0d08', '#5a2412', '#b4521e', 4), plumes=('feather2', 'feather'), line=(40, 22, 6, -40, 3), brow=.0075):
    """Ragged crest from brow to nape, bound every few fingers with twine; the sides are shorn."""
    B, b, J = o.B, o.b, o.J; rg = np.random.default_rng(12); sc = o.scalp(); cards = []; line = hair.hairline(*line); az_el = [(0, e) for e in np.linspace(40, 90, 9)] + [(180, e) for e in np.linspace(84, -22, 17)]; cen = np.array([sc.at(a, e) for a, e in az_el]); nn = nrm(cen - sc.c); tg = nrm(np.gradient(cen, axis=0)); n = len(cen); H = np.interp(np.linspace(0, 1, n), [0, .12, .35, .6, .85, 1], [.070, .125, .150, .140, .115, .10])
    for i in range(n):
        for j in range(8):
            x = (j - 3.5) / 3.5; sd = np.array([1., 0, 0]); p = cen[i] + sd * x * .020 + tg[i] * rg.uniform(-.012, .012); u = nrm(nn[i] + sd * x * .10 + tg[i] * (.30 + rg.uniform(-.12, .22)) + rg.normal(0, .06, 3)); L = H[i] * rg.uniform(.72, 1.12); q = [p - nn[i] * .004]
            for k in range(5): q.append(q[-1] + u * L / 5); u = nrm(u + tg[i] * .075 + [0, -.03 * (i > 9), 0] + rg.normal(0, .035, 3) - sd * x * .05 * (k < 2))
            cards.append(hair.lock(np.array(q), sc.c, rg.uniform(.020, .034), int(rg.choice([0, 1, 1, 2])), .15, 2, taper=(.8, 1., .55), tint=rg.uniform(.7, 1.), up=np.tile(sd * np.sign(x), (6, 1)), rootdark=.5, twist=rg.uniform(-.3, .3)))
    tw = []
    for i in (4, 8, 12, 16, 20):  # twine gathers the crest into bunches
        c = cen[i] + nn[i] * H[i] * .30 + tg[i] * .008; a = np.linspace(0, 4 * 2 * PI, 60); tw.append(geo.tube(c + np.outer(np.cos(a) * .029, [1, 0, 0]) + np.outer(np.sin(a) * .036, tg[i]) + np.outer(np.linspace(-.009, .009, 60), nn[i]), .0027, 5))
    # feathers behind the left ear, rings in the ears
    p = sc.at(118, 30); nr = nrm(p - sc.c)
    for i, (a, L_) in enumerate(((.35, .15), (.05, .18), (-.3, .13))): d = nrm(np.array([.55, .45 + a, -.75])); F = R.frame(d, z=nrm([.8, .1, .5])); b.add(f'feather{i}', feather(L_, .030, -.02, i).xf(F, p + nr * .006), o.m[plumes[0] if i == 1 else plumes[1]], None, w='head', lo=feather(L_, .030, -.02, i).xf(F, p + nr * .006))
    rings(o, ((1, .55), (1, .70), (-1, .62)))
    bro, cur = hair.brows(B, hi, thick=brow, height=-.0045, arch=.55, tint=.7, angle=.22); mask = lambda v: np.maximum(sstep(.034, .020, np.abs(v[:, 0])) * hair.scalp_mask(sc, hair.hairline(41, 41, 41, -34, 0), 4.)(v), hair.scalp_mask(sc, line, 9.)(v) * .42); head.paint_masks(B, hi, scalp=mask, brow=cur); hi.a['paint'] = np.zeros(len(hi.v))
    tex = hair.atlas(*tone); mt = hair.hair_material(tone[0], tex); m1 = hair.merge(cards + [bro, hair.lash_cards(B, .15)]); return [(m1, hair.skin_w(B, m1), mt, 'hair')]


def rings(o, spec, r=.0085, mat='brass'):
    """Rings through the edge of the drawn-out ears: (side, how far along the ear)."""
    B = o.B; hi = B.head[0]; e = hi.a['ear']; out = []
    for s, t in spec:
        on = hi.v[(e > .2) & (hi.v[:, 0] * s > .05)]; a0, a1 = np.percentile(np.abs(on[:, 0]), [2, 99.9]); x = a0 + (a1 - a0) * t; q = on[np.abs(np.abs(on[:, 0]) - x) < .004]
        if len(q): p = q[np.argmin(q[:, 1])]; out.append(wear.ring(r, .0014, 14).xf(R.axis_rot([0, 1, 0], .5 * s), p + [0, -r * .55, 0]))
    if out: o.b.add('earrings', geo.join(out), o.m[mat], 200, w='head')


# --- Pot-Helm -----------------------------------------------------------------------------------------------------------
def dents(v, spots):
    """Inward dents: (centre, radius, depth)."""
    d = np.zeros(len(v))
    for c, r, k in spots: q = np.linalg.norm(v - np.asarray(c), axis=1) / r; d -= k * np.exp(-q ** 2 * 1.6) - k * .18 * np.exp(-((q - 1.25) / .3) ** 2)
    return d


def pothelm(flat=False):
    L, C, T = mats.leather, mats.cloth, mats.metal
    m = dict(vest=L('f_vest', '#4c3323', '#21140d', stitch=.006, wear=1., cracks=.9, thread='#a58a5a'), dark=L('f_dark', '#33261d', '#17100c', stitch=.004, wear=.9), strap=L('f_strap', '#6a472b', '#2d1c10', strap=.030, wear=.9), boot=L('f_boot', '#50382a', '#231710', wear=1., dirt=1.), sole=L('f_sole', '#241b15', '#100c09', dirt=1.), cloth=C('f_cloth', '#7e6f4e', '#3d3322', 1., 'plain', dirt=1., fray=1.), cloth2=C('f_cloth2', '#56643c', '#27301a', .8, 'wool', dirt=.9),
             twine=C('f_twine', '#b0925f', '#6e5733', 2., 'plain', fray=0, dirt=.5), iron=T('f_iron', '#716d67', rough=.44, hammered=.8), pot=T('f_pot', '#4d4a46', '#2b2724', rough=.50, hammered=1., dirt=1., scratches=1., patina='#5a3a22'), copper=T('f_copper', '#a8613a', '#5d2f1a', rough=.42, hammered=.9, patina='#2f4a3c'), brass=T('f_brass', '#a77c40', rough=.40, patina='#2a3d30'), bone=mats.plain('f_bone', '#cdbf9c', .55, bump=.0006), wood=mats.wood('f_wood', '#7d6040', '#3a2918', axis=1))
    def braids(B):
        J = B.J; out = []; h, c = J['head'], J['chest']
        for s, k in (('l', 1), ('r', -1)): B.plait = getattr(B, 'plait', {}); q = np.array([h + [.098 * k, .020, -.030], [.132 * k, h[1] - .060, .015], [.122 * k, h[1] - .160, .110], [.108 * k, h[1] - .275, .186]]); B.plait[s] = q; out.append(pchain(f'hair_{s}', q, 'head', False))
        return out
    o = Woman('pothelm', .46, m, (.155, (.90, .10, -.42), .50, .035), coat=([.11, .11], [.11, .11]), chains=braids); B, b, J, hp, ch, nk, st = o.B, o.b, o.J, o.hp, o.ch, o.nk, o.st
    o.shorts('cloth', .74, .06, 1300); o.shoes('boot', 'sole', top=.52, tris=1100, off=.010, wrinkle=1.4, toe=1.2); o.torso(.0105, 2, 14); env, ty = o.env, o.ty
    sh = settle(o, o.vest(arm=.034, neck=.080, hip=-.05, crease=.0040), .005); b.add('tunic', geo.shell(sh, .003, .015), m['cloth'], 1700); vs = geo.offset(o.vest(arm=-.018, neck=.098, hip=.0, crease=.0022, extra=lambda v: np.hypot(v[:, 0] / .040, (v[:, 1] - ch[1] - .16) / .11) - 1 + 9 * (v[:, 2] < 0)), .0060); b.add('jerkin', geo.shell(vs, .0055, .015), m['vest'], 1700)
    # patches, a broad belt with ladle, spoon and garlic, leather apron tails
    pt = plate(env, (.55, 1.15), (ty(ch[1] - .12), ty(ch[1] - .03)), .0125, .003, lambda u, v: np.minimum(1 - np.abs(u) ** 5, 1 - np.abs(v * 2 - 1) ** 5), n=(16, 14)); b.add('patch', pt, m['cloth2'], 130); pa, N = o.belt([o.core, vs], hp[1] + .070, 'strap', .058, .008, .006, tilt=(0, 1, .05), tris=420, bk=dict(w=.072, h=.070, r=.0056, mat='iron', tris=260)); HW = uniform(B, hips=1.); se = o.skirt_env([o.core], hp[1] + .070, .30, .20); sw = wear.skirt_w(B, .04, .05, .95, .08, .50)
    b.add('tunic_skirt', plate(se, (-PI, PI), (.0, .70), .007, .0035, lambda u, v: 1 - v - .07 * (.5 + .5 * np.sin(u * 19)) - .05 * np.sin(u * 43), lambda u, v: .016 * v + .010 * sstep(.05, .9, v) * np.cos(u * 21), n=(130, 26), close=True, inner=None), m['cloth'], 1300, w=sw)
    for i, (a, h_, y1) in enumerate(((0, .56, .94), (1.5, .48, .72), (-1.5, .48, .78), (PI, .60, .84))): b.add(f'apron{i}', plate(se, (a - h_, a + h_), (.0, y1), .016, .005, lambda u, v: np.minimum(1 - np.abs(u) - .01, 1 - v - .12 * np.abs(u) ** 3), lambda u, v: .018 * v + .005 * np.cos(u * 6) * v, n=(26, 26), inner=None), m['vest'], 290, w=sw)
    F, og = o.hang([.84, 0, .52], pa, N, .018); hdl = lambda x, y1: geo.tube(np.c_[np.full(12, x), np.linspace(.05, y1, 12), .010 + .004 * np.sin(np.linspace(0, 3, 12))], .0048, 7); cup = geo.lathe(geo.round_profile([[0, -.030], [.018, -.027], [.031, -.012], [.034, .004], [.031, .004], [.027, -.010], [0, -.024]], .001, 1), 18).xf(R.axis_rot([1, 0, 0], 1.25), (-.014, -.185, .030)); b.add('ladle', geo.join([hdl(-.014, -.165), cup, geo.sweep(np.c_[.020 + .018 * np.sin(np.linspace(0, 2 * PI, 20)), -.120 + .030 * np.cos(np.linspace(0, 2 * PI, 20)), np.full(20, .012)][:-1], geo.rrect(.006, .005, .002, 1), np.array([0, 0, 1.]), True), hdl(.020, -.095)]).xf(F, og), m['iron'], 560, w=HW); b.add('ladle_loop', wear.strap(np.c_[np.linspace(-.034, .038, 10), np.full(10, -.004), .024 - .010 * np.linspace(-1, 1, 10) ** 2], np.tile([0, 0, 1.], (10, 1)), .024, .004).xf(F, og), m['strap'], 80, w=HW)
    F, og = o.hang([-.80, 0, .55], pa, N, .010, -.010); bd, fp = wear.pouch(.105, .105, .055); b.add('pouch', bd.xf(F, og), m['dark'], 220, w=HW); b.add('pouch_f', fp.xf(F, og), m['vest'], 170, w=HW); b.add('pouch_b', wear.stud(.009, k=8).xf(F, og + F @ np.array([0, -.045, .062])), m['bone'], 40, w=HW); F, og = o.hang([-.55, 0, -.83], pa, N, .030); rg = np.random.default_rng(3); bulbs = []
    for i in range(7): bulbs.append(geo.lathe(geo.round_profile([[0, -.018], [.013, -.015], [.018, -.003], [.012, .009], [.004, .016], [0, .020]], .002, 2), 12).xf(R.axis_rot([0, 0, 1], rg.uniform(-.9, .9)) @ R.axis_rot([1, 0, 0], rg.uniform(-.9, .9)), (rg.uniform(-.018, .018), -.022 - i * .019, .004 + rg.uniform(-.010, .012))))
    b.add('garlic', geo.join(bulbs), m['bone'], 380, w=HW) if False else b.add('garlic', geo.join(bulbs).xf(F, og), m['bone'], 380, w=HW); b.add('garlic_cord', geo.rope(np.c_[.006 * np.sin(np.linspace(0, 9, 24)), np.linspace(.03, -.15, 24), np.zeros(24)], .0040, 2, .02, 5).xf(F, og), m['twine'], 130, w=HW)
    # arms: pot-metal shoulder on the sword side, thick wraps, leather mitts without fingers
    for g, role in wear.spaulder(B, [geo.bvh(o.arm('r')), geo.bvh(o.core)], 'r', n=1, gap=.016, th=.005, wid=1.35, ridge=.0, cap=.86, flare=.010): b.add(f'spaul_{role}_r', geo.offset(g, dents(g.v, [(J['upperarm_r'] + [-.05, .03, .05], .030, .006)])) if role == 'cap' else g, m['iron'] if role == 'boss' else m['copper'], 100 if role == 'boss' else 420 if role == 'cap' else 210, w=wear.spaul_w(B, 'r', role))
    for sd in 'lr': e = limb(o, sd); b.add('bracer_' + sd, plate(e, (0, 2 * PI), (.22, .95), .0045, .0045, n=(44, 20), bulge=lambda u, v: .004 * np.cos(u * PI * 3) * (v - .5), close=True), m['vest' if sd == 'l' else 'dark'], 380, w='forearm_' + sd); b.add('brstrap_' + sd, geo.join([wear.strap(p, nrm(e.out(p)), .016, .0035, True) for t in (.38, .74) for p in [e.p(np.arange(36) * 2 * PI / 36, np.full(36, t), .0100)]]), m['strap'], 240, w='forearm_' + sd)
    for sd in 'lr': bt = o.boots[0 if sd == 'l' else 1]; ce = Env(geo.bvh(bt), J['foot_' + sd], J['calf_' + sd], [0, 0, 1.], rmax=.18, smooth=(2, 2)); q = ce.p(np.arange(50) * 2 * PI / 50, .50 + .014 * np.sin(np.arange(50) * .8), .004); b.add('bootcuff_' + sd, geo.sweep(q, geo.rrect(.036, .014, .005, 2), nrm(ce.out(q)), True), m['cloth2'], 280, w='calf_' + sd); [b.add(f'bstrap{t}_{sd}', wear.hull_strap([bt], ce.A + (ce.B - ce.A) * t, ce.y, .022, .0045, .002)[0], m['strap'], 160) for t in (.12, .32)]
    b.add('kerchief', geo.fuse(wear.cowl(nk + [0, -.002, .004], 2, .088, (.008, -.020), .040, (.026, .018), 15), .0032, 3), m['cloth2'], 1100, w=lambda p: neckw(B, p), ext=.008, auto=True)
    sk = skin_of('pothelm', age=.45, grime=.6, freckles=1., lip_amt=.55, makeup=.3); hi = o.face(sk, head.eye_material('f_eye', '#a8642a', '#e8b25a', sclera='#e0d6b6')); o.tusks('bone', .017, .0044, .55, .25)
    # the pot: pulled down to the brows, one handle left, a big dent over the right eye
    eyl, er = B.eyes['l']; c = np.array([0, eyl[1] + .030, J['head'][2] + .012]); W = np.abs(hi.v[(np.abs(hi.v[:, 1] - c[1] - .01) < .02) & (np.abs(hi.a['ear']) < .05)]).max(0)[0]; rr = max(W + .020, .100); prof = geo.round_profile([[rr + .004, -.004], [rr + .010, .000], [rr + .009, .007], [rr + .001, .010], [rr - .001, .060], [rr - .004, .112], [rr - .018, .134], [rr - .045, .141], [0, .143]], .005, 3)
    Rp = R.axis_rot([1, 0, 0], -.13) @ R.axis_rot([0, 0, 1], .07); pv = geo.lathe(geo.resample(np.asarray(prof, float), 70), 90); pv.v[:, 2] *= 1.10; pv = geo.offset(pv, dents(pv.v, [((-.060, .085, .105), .050, .018), ((rr * .8, .055, -.05), .045, .012), ((.03, .143, -.02), .050, .012), ((-rr * .9, .04, -.03), .032, .008)])); pot = geo.shell(geo.hem(pv), .0035, None); b.add('pot', pot.xf(Rp, c), m['pot'], 1300, w='head', uv=1.3)
    def handle(s, full=1.):
        a = np.linspace(-1, 1, 24); q = np.c_[s * (rr + .004 + .034 * (1 - a ** 4)), .066 + .0 * a, a * .034]; q = q if full == 1. else q[:9]; g = [geo.tube(geo.smooth_path(q, 2), .0048, 8)]; return geo.join(g + [geo.rbox(.006, .020, .016, .002, 1, (1, 1, 1)).xf(t=(s * (rr + .003), .066, z)) for z in (-.034, .034)] + [wear.stud(.0032, k=7).xf(wear.frame_m([0, 1., 0], [s, 0, 0]), (s * (rr + .006), .066 + y, z)) for z in (-.034, .034) for y in (-.006, .006)])
    b.add('pot_handle', geo.join([handle(1), handle(-1, .3)]).xf(Rp, c), m['iron'], 420, w='head'); a = np.linspace(-1.25, 1.25, 30); cs = np.array([[np.sin(x) * .0 + .078 * x / 1.25, 0, 0] for x in a]); hv = B.head[1].v; jy = B.h['mouth'][1][0] - .050
    q = geo.spline(np.array([[rr - .016, c[1] + .005, c[2] + .004], [.070, c[1] - .060, c[2] + .012], [.040, jy, c[2] + .050], [0, jy - .012, c[2] + .058], [-.040, jy, c[2] + .050], [-.070, c[1] - .060, c[2] + .012], [-rr + .016, c[1] + .005, c[2] + .004]]), 50); qn, nn = geo.nearest(q, geo.bvh(B.head[0])); q = geo.smooth_path(qn + nn * .0045, 3); b.add('chinstrap', wear.strap(q, nn, .014, .0035), m['strap'], 260, w=lambda p: jawmix(B, p, c[1]))
    o.bare(sk, 4200); hi.a['paint'] = np.zeros(len(hi.v)); return o.done(potbraids(o, hi, c), back=.02)


def jawmix(B, p, y1): o = np.zeros((len(p), len(B.names))); t = sstep(y1 - .03, y1 - .09, p[:, 1]) * .8; o[:, B.ix('jaw')] = t; o[:, B.ix('head')] = 1 - t; return o


def potbraids(o, hi, c):
    """Two thick braids from under the pot, tied off with cloth; loose strands at brow and nape."""
    B, b, J = o.B, o.b, o.J; rg = np.random.default_rng(31); sc = o.scalp(); line = hair.hairline(36, 16, -6, -44, 3); cards = []; m2 = []
    for s, k in (('l', 1), ('r', -1)):
        P = B.plait[s]; pth = geo.resample(geo.spline(np.r_[[P[0] + [-.018 * k, .030, -.010]], P], 60), 40); brd = hair.braid(pth, .026, 54, 3, .070, .74, 8, 0, 1., up=(k * .4, 0, 1.)); e = pth[-1]; T_ = nrm(pth[-1] - pth[-4]); X = nrm(np.cross(T_, [0, 0, 1.])); Y = np.cross(T_, X); w = B.chain_w(brd.v, {f'hair_{s}': 3}, 'head', .03, .2); m2.append((brd, w)); tie = lambda q, r, n: geo.rope(np.array([q + T_ * (x * .0011 - .008) + X * np.cos(x) * r + Y * np.sin(x) * r for x in np.linspace(0, n * 2 * PI, 60)]), .0036, 2, .02, 5)
        b.add(f'tie_{s}', tie(e - T_ * .010, .0205, 3.), o.m['cloth2'], 260, w=f'hair_{s}3')
        for i in range(6): x = i * PI / 3; q = np.array([e + T_ * (t * .070 - .004) + (X * np.cos(x) + Y * np.sin(x)) * (.010 + .010 * np.sin(t * 2.6)) for t in np.linspace(0, 1, 5)]); l = hair.lock(q, e - [0, 0, .1], .026, int(i % 3), .3, 2, vr=(.4, .98), taper=(.8, 1.2, .6), up=np.tile(X * np.cos(x) + Y * np.sin(x), (5, 1)), tint=.95); m2.append((l, np.eye(len(B.names))[np.full(len(l.v), B.ix(f'hair_{s}3'))]))
        for az in np.linspace(40, 150, 13):  # swept from the edge of the pot to the root of the braid
            p = sc.at(k * az, float(line(az)) + 12); tg = P[0] + [0, .004, 0]; q = geo.spline(np.array([p + nrm(p - sc.c) * .006, (p + tg) / 2 + nrm((p + tg) / 2 - sc.c) * .014, tg + rg.normal(0, .006, 3)]), 7); cards.append(hair.lock(q, sc.c, .034, int(rg.integers(0, 2)), .2, 2, tint=rg.uniform(.75, .95), taper=(.9, 1., .7)))
        for az, L_, w_ in ((14, .060, .018), (24, .085, .020), (34, .120, .018), (46, .10, .016)): p = sc.at(k * az, float(line(az)) - 1); n_ = nrm(p - sc.c); cards.append(hair.lock(sc.grow(p, nrm(n_ * .7 + [.25 * k, -.6, .1]), L_, 8, lambda q, t: np.array([.05 * k, -.9, .1]), (.004, .012), 1., .55, .006, az), sc.c, w_, 2, .25, 2, tint=.95))
    for az in np.linspace(-38, 38, 12): p = sc.at(180 + az, -26 + rg.uniform(-4, 4)); n_ = nrm(p - sc.c); cards.append(hair.lock(sc.grow(p, nrm(n_ * .5 + [0, -.8, 0]), rg.uniform(.05, .08), 6, lambda q, t: np.array([0, -1., 0]), (.004, .010), 1., .5), sc.c, .026, 2, .25, 2, tint=.8))
    rings(o, ((1, .62), (1, .76), (-1, .50), (-1, .68)), .0095, 'copper')
    bro, cur = hair.brows(B, hi, thick=.0105, height=-.0050, arch=.35, tint=.85, angle=.10); head.paint_masks(B, hi, scalp=hair.scalp_mask(sc, line), brow=cur); hi.a['paint'] = np.zeros(len(hi.v)); tex = hair.atlas('pothelm', '#140d09', '#2f1d12', '#54351f', 9); mt = hair.hair_material('pothelm', tex); m1 = hair.merge(cards + [bro, hair.lash_cards(B)]); M2 = hair.merge([x for x, _ in m2]); return [(m1, hair.skin_w(B, m1), mt, 'hair'), (M2, np.concatenate([w for _, w in m2]), mt, 'braid')]


# --- orc parts ----------------------------------------------------------------------------------------------------------
def skull(L=.24, teeth=7, seed=0):
    """Beast skull from a distance field: Z forward (snout), Y up, origin under the brain case."""
    from skimage.measure import marching_cubes
    def go():
        g = [np.arange(-.075, .0751, .0026), np.arange(-.065, .0901, .0026), np.arange(-.075, .190, .0026)]; X, Y, Z = np.meshgrid(*g, indexing='ij'); AX = np.abs(X); ell = lambda c, r: (np.sqrt(((AX - c[0]) / r[0]) ** 2 + ((Y - c[1]) / r[1]) ** 2 + ((Z - c[2]) / r[2]) ** 2) - 1) * min(r); su = lambda a, b, k: -k * np.log(np.exp(-np.clip(a / k, -50, 50)) + np.exp(-np.clip(b / k, -50, 50)))
        sm = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1)); t = np.clip((Z - .03) / .145, 0, 1); hw, hh = .034 - .014 * sm(t), .026 - .010 * t; cy = .014 - .012 * t; q = np.maximum(np.hypot(np.maximum(AX - hw + .012, 0), np.maximum(np.abs(Y - cy) - hh + .012, 0)) - .012, np.maximum(.02 - Z, Z - .178)); d = su(ell((0, .026, -.018), (.047, .044, .056)), q, .010)
        d = su(d, ell((.0, .062, -.040), (.006, .016, .046)), .008)  # crest
        arch = np.sqrt((np.hypot(AX - .030, (Z - .022) * .66) - .030) ** 2 + ((Y - .010) * .75) ** 2) - .0070; d = su(d, np.maximum(arch, .020 - AX), .006); d = su(d, ell((.030, .040, .036), (.016, .010, .016)), .008)  # cheek arches, brow
        d = -su(-d, ell((.030, .022, .046), (.017, .016, .020)), .004); d = -su(-d, ell((.007, .024, .172), (.008, .011, .026)), .003); d = -su(-d, ell((.046, .018, .006), (.012, .018, .022)), .005); d = np.maximum(d, -(Y + .020 + .10 * np.clip(Z - .10, 0, 1)))  # sockets, nostrils, temples; flat underneath
        v, f, _, _ = marching_cubes(d, 0., spacing=(.0026,) * 3); v = v + [-.075, -.065, -.075]; m = M(v, f[:, ::-1], np.zeros((len(v), 2))); m = geo.smooth(m, 6, .5, -.52); m = m if (geo.vnormals(m) * (m.v - m.v.mean(0))).sum(1).mean() > 0 else m.flip(); out = [m]
        for s in (1, -1):
            for i in range(teeth):
                z = .060 + i * .0165; big = i == teeth - 2; l = .034 if big else .013 + .003 * (i % 2); tt = np.clip((z - .03) / .145, 0, 1); x = (.034 - .014 * (3 * tt ** 2 - 2 * tt ** 3) - .005) * s; c = np.array([[x, -.006 - .004 * tt, z], [x * 1.03, -.016 - l * .4, z + .002], [x * .96, -.016 - l, z - .006 * big]]); out.append(geo.tube(geo.spline(c, 7), .0052 if big else .0044, 7, scale=np.array([1.1, 1.1, 1.05, .9, .7, .45, .08])[:, None]))
        for i, x in enumerate((-.010, -.0035, .0035, .010)): out.append(geo.tube(np.array([[x, -.006, .173], [x, -.014, .176], [x, -.022, .175]]), .0034, 6, scale=np.array([1, .9, .2])[:, None]))
        return geo.join([M(x.tri().v, x.tri().f, np.zeros((len(x.tri().v), 2))) for x in out])
    m = wear.cached('beast_skull', go, teeth, 2).copy(); m.v[:, 2] = np.where(m.v[:, 2] > .05, .05 + (m.v[:, 2] - .05) * .76, m.v[:, 2]); m.v = m.v * [1.12, 1.06, 1] * (L / .24); return m


def horn(c, r0, r1, n=90, ridge=.10, rings_=26):
    """Ribbed horn along a curve."""
    c = geo.resample(np.asarray(c, float), n); t = np.linspace(0, 1, n); r = (r0 + (r1 - r0) * t ** .85) * (1 + ridge * np.sin(t * rings_ * 2 * PI) * (1 - t) ** .5); r[-4:] *= [.85, .6, .35, .08]; return geo.tube(c, 1., 18, scale=np.c_[r, r * .84])


def link(L=.036, w=.024, r=.0036, n=14, k=7):
    a = np.linspace(0, 2 * PI, n, endpoint=False); x = np.cos(a) * w / 2; y = np.sin(a) * w / 2 + np.sign(np.sin(a)) * (L - w) / 2; return geo.sweep(np.c_[x, y, 0 * a], geo.circle(r, k), np.array([0, 0, 1.]), True)


def chain_on(path, N, L=.036, w=.024, r=.0036, lo=False, tilt=.72):
    """Real links along a path on a surface with outward normals N."""
    path = np.asarray(path, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]; pit = L - 2.15 * r; n = int(s[-1] / pit); out = []; g = link(L, w, r, 8 if lo else 16, 4 if lo else 8)
    for i in range(n):
        x = (i + .5) * pit; p = np.array([np.interp(x, s, path[:, j]) for j in range(3)]); q = np.array([np.interp(x + .002, s, path[:, j]) for j in range(3)]); T_ = nrm(q - p); n_ = nrm(np.array([np.interp(x, s, N[:, j]) for j in range(3)])); n_ = nrm(n_ - T_ * (n_ @ T_)); sd = np.cross(T_, n_); a = tilt * (1 if i % 2 else -1); z = n_ * np.cos(a) + sd * np.sin(a); out.append(g.xf(np.stack([np.cross(T_, z), T_, z], 1), p + n_ * w * .24))
    return geo.join(out)


def orc_mats():
    L, C, T = mats.leather, mats.cloth, mats.metal; kn = orn.tex('knot', orn.knot()); ch_ = orn.tex('chev', orn.chevron())
    return dict(vest=L('f_vest', '#47301f', '#1e120b', stitch=.006, wear=1., cracks=.9, thread='#a58a5a'), dark=L('f_dark', '#2e221a', '#140e0a', stitch=.005, wear=.9), hide=L('f_hide', '#6a4a30', '#2c1a10', wear=1., dirt=.9, grain=.8, cracks=.8), strap=L('f_strap', '#5c3d26', '#28180e', strap=.034, wear=.9), boot=L('f_boot', '#3f2c1f', '#1b110b', wear=1., dirt=1.), sole=L('f_sole', '#241b15', '#100c09', dirt=1.), cloth=C('f_cloth', '#6b5c47', '#332a1e', 1., 'plain', dirt=1., fray=1.), cloth2=C('f_cloth2', '#6e2a20', '#30120e', .8, 'wool', dirt=.9), red=C('f_red', '#7c2a20', '#3a130f', .9, 'wool', dirt=.9),
                twine=C('f_twine', '#a08760', '#655235', 2., 'plain', fray=0, dirt=.5), iron=T('f_iron', '#64615d', rough=.46, hammered=1., dirt=1., rivets=(.014, .030, .0042)), steel=T('f_steel', '#7f7c77', rough=.40, hammered=.6, dirt=.8, border=(ch_, .060, .016, .0010, None)), ball=T('f_ball', '#4b4845', '#2a2624', rough=.50, hammered=1., dirt=1., patina='#4c3020'), brass=T('f_brass', '#a77c40', '#5d3f1c', rough=.40, patina='#2a3d30', hammered=.5, border=(kn, .09, .018, .0011, None)), bone=mats.plain('f_bone', '#c9b993', .58, bump=.0009, var=.5, dirt=.7), horn=mats.plain('f_horn', '#6b513a', .52, bump=.0010, var=.6, dirt=.6), wood=mats.wood('f_wood', '#6e5337', '#33240f', axis=1), feather2=C('f_feather2', '#3b2d28', '#140f0d', .3, 'plain', fray=0, dirt=.2))


def quiver(o, d, pa, N, n, drop, L=.43, r=.050, mat='dark', fl_mat='feather2', lean=(.30, .10), off=.050, over=.19):
    """Quiver with arrows on the belt."""
    b, m = o.b, o.m; HW = uniform(o.B, hips=1.); F, og = o.hang(d, pa, N, off, drop); F = F @ R.axis_rot([1, 0, 0], lean[0]) @ R.axis_rot([0, 0, 1], lean[1]); qy = np.linspace(-L * .70, L * .30, 24); b.add('quiver', geo.lathe(np.c_[np.interp(qy, [qy[0], qy[0] + .03, 0, qy[-1]], [r * .62, r * .77, r * .9, r]), qy], 22).xf(F, og), m[mat], 260, w=HW); a = np.arange(40) * 2 * PI / 40; rim = [geo.sweep(np.c_[np.cos(a) * r_, np.full(40, y_), np.sin(a) * r_], geo.rrect(.011, .018, .003, 2), np.stack([np.cos(a), 0 * a, np.sin(a)], 1), True) for y_, r_ in ((qy[-1] - .005, r * 1.03), (-L * .12, r * .92), (qy[0] + .03, r * .80))]; b.add('quiver_rims', geo.join(rim).xf(F, og), m['strap'], 420, w=HW)
    b.add('quiver_hole', geo.lathe([[0, qy[-1] - .045], [r * .96, qy[-1] - .045], [r * .96, qy[-1]]], 16).flip().xf(F, og), m['dark'], 60, w=HW); rg = np.random.default_rng(5); ar, fl = [], []
    for i in range(n):
        a = i * 2.4; r_ = r * .5 * np.sqrt((i + .4) / n); t_ = np.array([np.cos(a) * r_, qy[-1] - .03, np.sin(a) * r_]); tip = t_ + [np.cos(a) * .018, over + rg.uniform(-.02, .03), np.sin(a) * .018]; ar.append(geo.tube(np.linspace(t_, tip, 4), .0044, 6)); dd = nrm(tip - t_)
        for j in range(3): x_ = a + j * 2.09; e = nrm(np.array([np.cos(x_), 0, np.sin(x_)])); w_ = nrm(np.cross(dd, e)); y_ = np.linspace(0, 1, 7); P = np.stack([tip - dd * (.105 * (1 - y_) + .010)[:, None] + e * (.002 + .020 * h_ * np.sin(np.clip(y_ * 1.15, 0, 1) * PI) ** .6)[:, None] for h_ in (0, 1)], 1).reshape(-1, 3); q = M(P, geo.grid(1, 6), np.stack([np.tile([0, .02], 7), np.repeat(y_ * .07, 2)], 1)).tri(); fl += [q, M(q.v + w_ * .0002, q.f[:, ::-1], q.uv)]
    b.add('arrows', geo.join(ar).xf(F, og), m['wood'], n * 36, w=HW); f = geo.join(fl).xf(F, og); b.add('fletch', f, m[fl_mat], None, w=HW, lo=f)


def boots(o, top, cuff=None, straps=(), fur_=None, tris=1100, **kw):
    """Boots with straps and a rolled cuff; returns an envelope per leg for greaves."""
    o.shoes('boot', 'sole', top=top, tris=tris, **kw); out = {}
    for sd in 'lr':
        bt = o.boots[0 if sd == 'l' else 1]; ce = Env(geo.bvh(bt, o.leg(sd)), o.J['foot_' + sd], o.J['calf_' + sd], [0, 0, 1.], rmax=.20, smooth=(2, 2)); out[sd] = ce
        for t in straps: o.b.add(f'bstrap{t}_{sd}', wear.hull_strap([bt], ce.A + (ce.B - ce.A) * t, ce.y, .024, .005, .002)[0], o.m['strap'], 170)
        if cuff: q = ce.p(np.arange(50) * 2 * PI / 50, top - .03 + .012 * np.sin(np.arange(50) * .8), .004); o.b.add('bootcuff_' + sd, geo.sweep(q, geo.rrect(.036, .014, .005, 2), nrm(ce.out(q)), True), o.m[cuff], 280, w='calf_' + sd)
    return out


def tufts(o, pts, N, name, cols, rg, n, seed, **kw):
    """Fur as its own hair mesh: returns (mesh, weights, material)."""
    i = rg.choice(len(pts), n, replace=len(pts) < n); fm = hair.hair_material(name, hair.atlas(name, *cols, seed)); m = hair.merge(fur(o.J['chest'], (pts[i], N[i]), rg, **kw)); return m, o.B.weights(m.v), fm


# --- Warbraid -----------------------------------------------------------------------------------------------------------
def warbraid(flat=False):
    m = orc_mats()
    def br(B):
        J = B.J; h, c, hp = J['head'], J['chest'], J['hips']; q = np.array([h + [0, .120, -.128], [0, h[1] - .030, -.205], [0, c[1] + .130, -.232], [0, c[1] - .110, -.205], [0, hp[1] + .020, -.225], [0, hp[1] - .215, -.235]]); B.plait = q; return [pchain('braid', q, 'head')]
    o = Woman('warbraid', .47, m, (.052, (.60, .50, -.62), .30, .0), coat=([.19, .19], [.19, .19]), chains=br, fx=(.095, .09)); B, b, J, hp, ch, nk = o.B, o.b, o.J, o.hp, o.ch, o.nk
    o.shorts('dark', .62, .05, 1100); ce = boots(o, .80, None, (.20,), off=.009, wrinkle=.9, slim=.3); o.torso(.0100, 2, 16); env, ty = o.env, o.ty
    sh = settle(o, o.vest(arm=.006, neck=.086, hip=-.05, crease=.0026), .005); b.add('jack', geo.shell(sh, .004, .015), m['vest'], 1500)
    # riveted chest plate over the bust, gorget edge, back plate, side straps; belly lames under it
    ce_ = Env(geo.bvh(o.core), [0, hp[1] - .1, hp[2] - .012], [0, nk[1], nk[2] - .02], [0, 0, 1.], smooth=(3, 4), convex=.45).clear(.002, 1, .9); y0, y1 = ty(ch[1] - .075), ty(nk[1] - .055)
    b.add('plate', plate(ce_, (-1.42, 1.42), (y0, y1), .0125, .0055, lambda u, v: np.minimum.reduce([1 - np.abs(u) ** 7, v - .00 - .10 * np.abs(u) ** 2.2, 1 - v - .30 * sstep(.52, .95, np.abs(u)) - .10 * np.exp(-(u / .30) ** 2)]), lambda u, v: .0055 * np.exp(-(u / .030) ** 2) + .0040 * np.exp(-((v - .03) / .035) ** 2), n=(90, 70)), m['iron'], 1300)
    b.add('backplate', plate(ce_, (1.72, 2 * PI - 1.72), (ty(ch[1] - .04), ty(nk[1] - .07)), .0110, .005, lambda u, v: np.minimum.reduce([1 - np.abs(u) ** 7, v - .10 * np.abs(u) ** 2, 1 - v - .34 * sstep(.45, .95, np.abs(u))]), lambda u, v: .005 * np.exp(-(u / .05) ** 2), n=(60, 50)), m['iron'], 620)
    for i in range(3): y = ch[1] - .070 - i * .046; b.add(f'lame{i}', plate(ce_, (-1.15 + .06 * i, 1.15 - .06 * i), (ty(y - .066), ty(y)), .0085 + .0030 * (2 - i) * .5, .0045, lambda u, v: np.minimum(1 - np.abs(u) ** 8, v - .16 * np.abs(u) ** 2 + .02), lambda u, v: .0050 * (1 - v) + .004 * np.exp(-(u / .05) ** 2), n=(54, 14)), m['iron'], 300)
    for s in (1, -1):
        for y in (ch[1] + .02, ch[1] + .10): p_ = ce_.p(np.linspace(1.25, 1.92, 12) * s, np.full(12, ty(y)), .0185); b.add(f'sidestrap{s}{y:.1f}', wear.strap(p_, nrm(ce_.out(p_)), .026, .004), m['strap'], 90); i = 6; b.add(f'sidebk{s}{y:.1f}', wear.place(wear.buckle(.032, .036, .0030), p_[i] + nrm(ce_.out(p_[i:i + 1]))[0] * .004, p_[i + 1] - p_[i], ce_.out(p_[i:i + 1])[0]), m['brass'], 120)
    # belt, tassets over a hide skirt split at the sides, knives at both hips, long quiver behind the right hip
    pa, N = o.belt([o.core, sh], hp[1] + .060, 'strap', .060, .009, .010, tris=420, bk=dict(w=.078, h=.074, r=.0060, mat='brass', tris=260)); HW = uniform(B, hips=1.); se = o.skirt_env([o.core], hp[1] + .060, .46, .15, rmax=.5); sw = wear.skirt_w(B, .05, .06, .95, .09, .45)
    for i, (a, h_, y1_, mt) in enumerate(((0, .58, .98, 'hide'), (PI, .80, .98, 'hide'))): b.add(f'skirt{i}', plate(se, (a - h_, a + h_), (.0, y1_), .008, .005, lambda u, v: np.minimum(1 - np.abs(u) - .01, 1 - v - .10 * (.5 + .5 * np.sin(u * 15)) * (.4 + np.abs(u)) - .03 * np.sin(u * 37)), lambda u, v: .014 * v + .007 * sstep(.1, .9, v) * np.cos(u * 9), n=(50, 50), inner=None), m[mt], 620, w=sw)
    for i, (a, h_, y1_) in enumerate(((.98, .46, .52), (-.98, .46, .52), (1.78, .40, .46), (-1.78, .40, .46))):
        for j in range(2): b.add(f'tasset{i}{j}', plate(se, (a - h_ * (1 + .05 * j), a + h_ * (1 + .05 * j)), (.02 + j * y1_ * .46, .02 + y1_ * (.54 + .46 * j)), .020 - .004 * j, .0048, lambda u, v: np.minimum(1 - np.abs(u) ** 7, 1 - v - .12 * np.abs(u) ** 3), lambda u, v: .006 * (1 - u * u) + .006 * v, n=(26, 18)), m['iron'], 210, w=sw)
    quiver(o, [-.80, 0, -.62], pa, N, 6, .02, .52, .054, lean=(.16, .20), off=.060, over=.21)
    for sd, k in (('l', 1), ('r', -1)):  # knife sheaths on the hip sockets; the blades are worn in them until she draws
        so_, sF = {x[0]: x for x in R.sockets(B.h, **WSOCK)}['sock_hip_' + sd][2:4]; sc_ = wear.scabbard(.27, .046, .020, None, 3); [b.add(f'sheath_{q}_{sd}', sc_[q].xf(sF, so_ + sF @ np.array([0, .070, 0])), m[mt], tr, w=HW) for q, mt, tr in (('body', 'dark', 190), ('fit', 'brass', 260), ('wrap', 'strap', 110))]; i = wear.at_angle(pa, N, [k, 0, .05]); p0 = pa[i] + N[i] * .006; p1 = so_ + sF @ np.array([0, .090, 0]) + [.008 * k, 0, 0]; q_ = geo.spline(np.array([p0 + [0, .012, 0], p0 + [.006 * k, -.02, 0], p1 + [.006 * k, .02, 0], p1]), 14); b.add(f'frog_{sd}', wear.strap(q_, np.tile([k, 0, 0.], (14, 1)), .030, .004), m['strap'], 90, w=HW)
    # arms: archer's bracer on the left, hide and chain on the right; greaves with a ridge
    for sd in 'lr':
        e = limb(o, sd, rmax=.11); b.add('bracer_' + sd, plate(e, (0, 2 * PI), (.18, .95), .0045, .0045, n=(44, 20), close=True), m['dark'], 380, w='forearm_' + sd)
        for i, (t0, t1) in enumerate(((.22, .58), (.52, .90)) if sd == 'l' else ((.48, .90),)): b.add(f'armplate{i}_{sd}', plate(e, (-1.15, 1.15), (t0, t1), .0135 - .003 * i, .0042, lambda u, v: np.minimum(1 - np.abs(u) ** 6, 1 - v - .16 * np.abs(u) ** 2), lambda u, v: .005 * np.exp(-(u / .10) ** 2), n=(34, 22)), m['iron'], 260, w='forearm_' + sd)
        for t in (.30, .80): p = e.p(np.arange(36) * 2 * PI / 36, np.full(36, t), .0100); b.add(f'armstrap{t}_{sd}', wear.strap(p, nrm(e.out(p)), .018, .0035, True), m['strap'], 130, w='forearm_' + sd)
        c = ce[sd]; b.add('greave_' + sd, plate(c, (-1.0, 1.0), (.22, .86), .0100, .0048, lambda u, v: np.minimum(1 - np.abs(u) ** 5, np.minimum(1 - v - .16 * np.abs(u) ** 2, v - .10 * np.abs(u) ** 2)), lambda u, v: .012 * np.exp(-(u / .12) ** 2), n=(36, 40)), m['iron'], 380, w='calf_' + sd); b.add('knee_' + sd, plate(c, (-.95, .95), (.82, 1.06), .016, .0048, lambda u, v: 1 - np.abs(u) ** 2.4 - np.abs(v * 2 - 1) ** 3, lambda u, v: .018 * np.exp(-(u / .5) ** 2 - ((v - .5) / .35) ** 2), n=(32, 26)), m['iron'], 260, w='calf_' + sd)
        for t in (.34, .66): b.add(f'grstrap{t}_{sd}', wear.hull_strap([o.boots[0 if sd == 'l' else 1], next(x.hi for x in b.parts if x.name == 'greave_' + sd)], c.A + (c.B - c.A) * t, c.y, .022, .0045, .002)[0], m['strap'], 170, w='calf_' + sd)
    for s in (1, -1): a = nrm(np.array([.55 * s, .80, .15])); sp = geo.lathe([[.020, -.010], [.018, .004], [.012, .026], [.005, .050], [0, .062]], 12); cp = wear.spaulder(B, [geo.bvh(o.arm('l' if s > 0 else 'r')), geo.bvh(o.core)], 'l' if s > 0 else 'r', n=1, gap=.012, th=.005, wid=1.4, cap=.84, flare=.008, ridge=.004, boss=0); [b.add(f'spaul_{role}_{s}', g, m['iron'], 420 if role == 'cap' else 210, w=wear.spaul_w(B, 'l' if s > 0 else 'r', role)) for g, role in cp]
    sk = skin_of('warbraid', age=.12, grime=.45, lip_amt=.7, makeup=.55, paint='#1d1a1a'); hi = o.face(sk, head.eye_material('f_eye', '#b5651f', '#f0b04a', sclera='#ddd2b8')); o.tusks('bone', .026, .0062, .66, .30); o.bare(sk, 4800)
    # fur collar: a thick roll under two layers of tufts
    cw = geo.fuse(wear.cowl(nk + [0, -.030, .004], 2, .118, (.014, -.022), .060, (.040, .030), 3, grow=.016), .0040, 3); b.add('collar', cw, m['dark'], 800, w=lambda p: neckw(B, p, .25), auto=True); rg = np.random.default_rng(6); q = cw.v; N_ = geo.vnormals(cw); on = (N_[:, 1] > -.55) & (((q - nk) * [1, 0, 1] * N_).sum(1) > -.01); fc = tufts(o, q[on], N_[on], 'warfur', ('#1f150e', '#4f3825', '#8a7050'), rg, 1500, 11, L=(.045, .085), w=.011, down=.85, lift=.62, strips=(1, 2, 2))
    return o.done(warhair(o, hi, cw) + [(fc[0], neckw(B, fc[0].v, .25), fc[2], 'fur')], **WSOCK)


WSOCK = dict(back=.03, hip_l=(.060, .030, .0), hip_r=(-.060, .030, .0))


def warhair(o, hi, cw):
    """Everything combed back into one braid as thick as an arm, iron bands along it and a studded iron ball at the end."""
    B, b, J = o.B, o.b, o.J; rg = np.random.default_rng(17); sc = o.scalp([cw]); line = hair.hairline(40, 18, -12, -40, 5); P = B.plait; tie = P[0] + [0, -.004, .030]
    def flow(p, t): n_ = nrm(p - sc.c); f = nrm(tie - p); return nrm(f - n_ * (f @ n_) * .9)
    make = lambda az, el, l, p, nn: dict(d0=nrm(nn * .3 + nrm(tie - p)), L=np.linalg.norm(tie - p) * 1.10 + .015, flow=flow, lift=(.004, .013), grav=0., stiff=.35, flow_k=1.1, w=rg.uniform(.034, .046), strip=int(rg.integers(0, 2)), tint=rg.uniform(.8, 1.), arch=.2, taper=(.95, 1., .6), n=9, cols=2)
    cards = hair.card_set(sc, hair.rows(line, [.0, .12, .28, .50], [36, 30, 22, 14], .25, rg), make, rg)
    pth = geo.resample(geo.spline(np.r_[[tie + [0, .010, .004]], P], 90), 70); bd = hair.braid(pth, .046, 78, 3, .150, .80, 9, 0, 1., up=(0, 0, -1.)); w = B.chain_w(bd.v, {'braid': 5}, 'head', .02, .3); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pth, axis=0), axis=1))]; s /= s[-1]; rad = np.interp(np.linspace(0, 1, 70), [0, .15, 1], [.85, 1, .80]) * .046
    for i, t in enumerate((.07, .36, .62, .93)):
        k = int(t * 69); T_ = nrm(pth[min(k + 1, 69)] - pth[max(k - 1, 0)]); X = np.array([1., 0, 0]); Z = nrm(np.cross(X, T_)); F = np.stack([X, T_, Z], 1); r = rad[k] * 1.16; g = geo.lathe(geo.round_profile([[r, -.021], [r + .007, -.020], [r + .009, -.012], [r + .005, -.008], [r + .005, .008], [r + .009, .012], [r + .007, .020], [r, .021]], .002, 2), 26); g.v = g.v * [1.12, 1, .86]; st = geo.join([wear.stud(.0055, .8, 7).xf(wear.frame_m([0, 1., 0], [np.cos(x), 0, np.sin(x)]), ((r + .005) * 1.12 * np.cos(x), 0, (r + .005) * .86 * np.sin(x))) for x in np.arange(8) * PI / 4]); wt = lambda p, k=k: np.repeat(B.chain_w(pth[k][None], {'braid': 5}, 'head', .02, .3), len(p), 0); b.add(f'band{i}', geo.join([g, st]).xf(F, pth[k]), o.m['brass' if i in (0, 3) else 'steel'], 330, w=wt)
    e, T_ = pth[-1], nrm(pth[-1] - pth[-4]); X = np.array([1., 0, 0]); F = np.stack([X, -T_, np.cross(X, -T_)], 1); R0 = .078; c = e + T_ * (R0 + .040); a = np.linspace(0, PI, 24); bl = geo.lathe(np.c_[np.sin(a) * R0, -np.cos(a) * R0], 36); bn = geo.lathe(geo.round_profile([[R0 - .002, -.017], [R0 + .006, -.015], [R0 + .007, 0], [R0 + .006, .015], [R0 - .002, .017]], .002, 2), 36); nk_ = geo.lathe(geo.round_profile([[.034, R0 - .014], [.036, R0 + .004], [.024, R0 + .012], [.020, R0 + .030], [.030, R0 + .036], [.032, R0 + .050], [.022, R0 + .056]], .003, 2), 20)
    sp = []; 
    for i, (y, n, off) in enumerate(((0., 7, 0.), (.62, 4, .4), (-.62, 4, .1), (-1., 1, 0))):
        for j in range(n): x = j * 2 * PI / n + off; d = nrm(np.array([np.cos(x) * np.sqrt(max(1 - y * y, 0)), y, np.sin(x) * np.sqrt(max(1 - y * y, 0))])); f = R.frame(d, x=[.3, .2, .9]); sp.append(geo.lathe([[.016, -.004], [.0145, .006], [.0095, .018], [.004, .032], [0, .038]], 9).xf(f, d * (R0 + (.005 if y == 0 else 0))))
    b.add('ball', geo.join([bl, nk_]).xf(F, c), o.m['ball'], 520, w='braid5', uv=1.2); b.add('ball_band', bn.xf(F, c), o.m['steel'], 200, w='braid5'); b.add('ball_spikes', geo.join(sp).xf(F, c), o.m['steel'], 480, w='braid5')
    lk = []
    for s_ in (1, -1):
        for az, L_, w_ in ((20, .15, .016), (34, .19, .018), (58, .22, .020), (74, .17, .018)): p = sc.at(s_ * az, float(line(az)) + 2); n_ = nrm(p - sc.c); lk.append(hair.lock(sc.grow(p, nrm(n_ * .9 + [.30 * s_, .15, .1]), L_, 11, lambda q, t, s_=s_: np.array([.10 * s_, -.9, .05]), (.005, .016), 1.2, .55, .004, az), sc.c, w_, 2, .25, 2, tint=.95))
    rings(o, ((1, .55), (1, .80), (-1, .70)), .010)
    bro, cur = hair.brows(B, hi, thick=.0095, height=-.0045, arch=.45, tint=.8, angle=.16); head.paint_masks(B, hi, scalp=hair.scalp_mask(sc, line), brow=cur); v = hi.v; ey = B.eyes['l'][0]; x = np.abs(v[:, 0]); hi.a['paint'] = np.maximum(sstep(.0065, .0045, np.abs(v[:, 1] - ey[1] + .030 + .25 * (x - .03))) * sstep(.016, .020, x) * sstep(.066, .058, x), sstep(.0060, .0040, np.abs(v[:, 1] - ey[1] + .046 + .25 * (x - .03))) * sstep(.022, .026, x) * sstep(.060, .052, x)) * (v[:, 2] > J['head'][2])
    tex = hair.atlas('warbraid', '#120c0a', '#2c1a13', '#573423', 15); mt = hair.hair_material('warbraid', tex); m1 = hair.merge(cards + lk + [bro, hair.lash_cards(B, .15)]); m2 = hair.merge([bd]); return [(m1, hair.skin_w(B, m1), mt, 'hair'), (m2, w, mt, 'braid')]


# --- Skullmother --------------------------------------------------------------------------------------------------------
def skullmother(flat=False):
    m = orc_mats(); o = Woman('skullmother', .47, m, (.050, (.62, .46, -.62), .30, .0), coat=([.15, .15], [.15, .15]), chains=lambda B: [pchain('hair', B.J['head'] + np.array([[0, .050, -.115], [0, -.120, -.175], [0, -.300, -.190], [0, -.470, -.185]]), 'head')], fx=(.085, .085)); B, b, J, hp, ch, nk = o.B, o.b, o.J, o.hp, o.ch, o.nk
    o.shorts('dark', .20, .04, 900); ce = boots(o, .62, None, (.14, .34), off=.008, wrinkle=1.1, slim=.35); o.torso(.0095, 2, 16); env, ty = o.env, o.ty
    # chest wrap of hide with a bone-laced front, crossed straps to the shoulders
    sh = settle(o, o.vest(arm=-.022, neck=.108, hip=ch[1] - hp[1] - .055, crease=.0026), .004); b.add('wrap', geo.shell(sh, .0045, .015), m['vest'], 1500); ce_ = Env(geo.bvh(sh), [0, hp[1] - .1, hp[2] - .012], [0, nk[1], nk[2] - .02], [0, 0, 1.], smooth=(2, 2), convex=.35).clear(.002)
    for i, y in enumerate((ch[1] - .040, ch[1] - .008)): p_ = ce_.p(np.arange(90) * 2 * PI / 90, np.full(90, ty(y)) + .006 * np.sin(np.arange(90) * .35 + i), .007); b.add(f'band{i}', wear.strap(p_, nrm(ce_.out(p_)), .034, .005, True), m['hide'], 420)
    tg = []; 
    for i in range(4): y = ch[1] + .030 + i * .030; p_ = ce_.p(np.array([0.]), np.array([ty(y)]), .010)[0]; tg.append(geo.tube(np.array([[-.032, .003, 0], [-.010, 0, .002], [.012, 0, .002], [.032, -.003, 0]]), .0056, 8, scale=np.array([1.35, .8, .8, 1.35])[:, None]).xf(t=p_))
    b.add('toggles', geo.join(tg), m['bone'], 260); lc = [geo.tube(ce_.p(np.linspace(-.24, .24, 9) * s, np.linspace(ty(ch[1] + .022 + i * .030), ty(ch[1] + .046 + i * .030), 9), .0055), .0020, 5) for i in range(4) for s in (1, -1)]; b.add('lacing', geo.join(lc), m['twine'], 420)
    # waist: wide girdle with a small skull, hide panels front and back, short fur at the sides
    # under the belt a broad laced wrap: up to the chest wrap
    gp = Env(geo.bvh(o.core), [0, hp[1] - .1, hp[2] - .012], [0, nk[1], nk[2] - .02], [0, 0, 1.], smooth=(2, 3), convex=.35).clear(.002); b.add('girdle', plate(gp, (-PI, PI), (ty(hp[1] + .032), ty(ch[1] - .030)), .0050, .0045, None, lambda u, v: .002 * np.sin(v * 19 + u * 3) * np.sin(v * PI), n=(120, 34), close=True), m['hide'], 1100)
    b.add('backlace', geo.join([geo.tube(gp.p(PI + np.linspace(-.20, .20, 9) * s, np.linspace(ty(y), ty(y + .026), 9), .0120), .0026, 5) for y in np.linspace(hp[1] + .085, ch[1] - .100, 5) for s in (1, -1)]), m['twine'], 420)
    pa, N = o.belt([o.core], hp[1] + .038, 'strap', .052, .008, .006, tilt=(0, 1, .06), tris=420); HW = uniform(B, hips=1.); se = o.skirt_env([o.core], hp[1] + .045, .46, .13, rmax=.5); sw = wear.skirt_w(B, .05, .06, .95, .08, .45)
    for i, (a, h_, y1_) in enumerate(((0, .44, .92), (PI, .66, .92))): b.add(f'skirt{i}', plate(se, (a - h_, a + h_), (.0, y1_), .009, .005, lambda u, v: np.minimum(1 - np.abs(u) * (1 + .25 * v) - .01, 1 - v - .12 * (.5 + .5 * np.sin(u * 13 + 1)) - .04 * np.sin(u * 33)), lambda u, v: .014 * v + .006 * sstep(.1, .9, v) * np.cos(u * 8), n=(46, 50), inner=None), m['red'], 560, w=sw)
    b.add('hipwrap', plate(se, (-PI, PI), (.0, .30), .005, .005, lambda u, v: 1 - v - .12 * (.5 + .5 * np.sin(u * 27)), lambda u, v: .008 * v, n=(130, 16), close=True, inner=None), m['hide'], 760, w=sw); F, og = o.hang([0, 0, 1.], pa, N, .006); k0 = skull(.120); b.add('beltskull', k0.xf(R.axis_rot([1, 0, 0], .95), og + [0, .004, .012]), m['bone'], 620, w=HW, auto=True)
    for s in (1, -1):
        q = []; 
        for j in range(3): d = [s * (.55 + .16 * j), 0, .8 - .25 * j]; F, og = o.hang(d, pa, N, .012); l = .075 + .018 * ((j + (s > 0)) % 2); q.append(geo.tube(geo.spline(og + np.array([[0, .004, 0], [.004 * s, -l * .5, .006], [.012 * s, -l, .0]]), 10), 1., 8, scale=np.interp(np.linspace(0, 1, 10), [0, .15, .5, 1], [.0085, .0090, .0062, .0009])[:, None]))
        b.add(f'fangs{s}', geo.join(q), m['bone'], 260, w=HW)
    # arms and legs: bone-plated forearm, cords, a thigh band; fur over the boots
    for sd in 'lr':
        e = limb(o, sd); b.add('bracer_' + sd, plate(e, (0, 2 * PI), (.28, .95), .0045, .0045, n=(44, 20), close=True), m['dark'], 380, w='forearm_' + sd); a = np.linspace(-.62, .62, 4); bn = []
        for x in a: q = e.p(np.full(10, x), np.linspace(.34, .90, 10), .0135); bn.append(geo.tube(q, 1., 8, scale=np.interp(np.linspace(0, 1, 10), [0, .14, .3, .7, .86, 1], [.0088, .0094, .0062, .0062, .0094, .0088])[:, None]))
        b.add('armbones_' + sd, geo.join(bn), m['bone'], 420, w='forearm_' + sd); b.add('armcord_' + sd, geo.join([wraps(e, t, t + .035, 2, .007, .0175, 0., .004) for t in (.45, .76)]), m['twine'], 300, w='forearm_' + sd); ua = limb(o, sd, 'upperarm', 'forearm'); b.add('armring_' + sd, wraps(ua, .50, .58, 2, .014, .004, 1.), m['red'], 220, w='upperarm_' + sd)
    lg = o.leg('r'); t0, t1 = J['thigh_r'], J['calf_r']; ax = nrm(t1 - t0); sp, p_, n_ = wear.hull_strap([lg], t0 + (t1 - t0) * .40, ax + [0, 0, .12], .022, .0045, .002); b.add('garter', sp, m['strap'], 240); q = []
    for an in (-.5, -.1, .3, .7): i = wear.at_angle(p_, n_, [-.8, 0, an]); z = nrm(n_[i]); q.append(geo.tube(geo.spline(np.array([p_[i] + z * .006, p_[i] + z * .009 + ax * .022, p_[i] + z * .005 + ax * .046]), 8), 1., 7, scale=np.interp(np.linspace(0, 1, 8), [0, .3, 1], [.0062, .0060, .0008])[:, None]))
    b.add('garter_fangs', geo.join(q), m['bone'], 200)
    sk = skin_of('skullmother', age=.10, grime=.35, lip_amt=.75, makeup=.95, paint='#a31d12'); hi = o.face(sk, head.eye_material('f_eye', '#8a2a1c', '#e0703a', sclera='#ddd2b8')); o.tusks('bone', .024, .0056, .66, .32)
    fr = lambda y, z=.4: geo.project(np.array([[0, y, z]]), geo.bvh(B.mesh), np.array([0, 0, -1.]), .6)[0][0]; th = J['thigh_l'] + (J['calf_l'] - J['thigh_l']) * .52; tq, tn, _ = geo.project(np.array([th + [.06, 0, .3]]), geo.bvh(B.mesh), nrm(np.array([-.18, 0, -1.])), .6); wq = fr(ch[1] - .150) + [.030, 0, 0]
    o.bare(sk, 5600, paint=hands_lr(handprint(tq[0], [.10, 1, 0], tn[0], .115), handprint(wq, [-.35, 1, 0], [.12, 0, 1], .105, -1), bands_(o)))
    # skull mantle: one beast skull on each shoulder over a fur yoke
    yk = geo.fuse(wear.cowl(nk + [0, -.046, -.004], 2, .122, (.004, -.030), .052, (.040, .026), 9, grow=.022), .0040, 3); b.add('yoke', yk, m['dark'], 800, w=lambda p: neckw(B, p, .15), auto=True); rg = np.random.default_rng(16); N_ = geo.vnormals(yk); on = (N_[:, 1] > -.5) & (((yk.v - nk) * [1, 0, 1] * N_).sum(1) > -.01); fc = tufts(o, yk.v[on], N_[on], 'skullfur', ('#17120f', '#3d332b', '#857867'), rg, 1250, 12, L=(.040, .080), w=.011, down=.85, lift=.60, strips=(1, 2, 2))
    for sd, k in (('l', 1), ('r', -1)):
        F = R.frame(nrm(np.array([.46 * k, .88, .02])), z=nrm(np.array([.74 * k, -.46, .50]))); F = np.stack([np.cross(F[:, 1], F[:, 2]), F[:, 1], F[:, 2]], 1); g = skull(.285).xf(F, J['upperarm_' + sd] + np.array([-.020 * k, .052, -.016])); b.add('skull_' + sd, g, m['bone'], 1000, w=uniform(B, **{f'clavicle_{sd}': .62, f'upperarm_{sd}': .38}), auto=True, uv=1.2)
    th_ = []
    for i in range(9): a = (i - 4) * .30; d = np.array([np.sin(a), 0, np.cos(a)]); p = geo.project((nk + d * .5 + [0, -.085 - .045 * np.cos(a), 0])[None], geo.bvh(yk, sh), -d, .6)[0][0]; l = .050 - .004 * abs(i - 4); th_.append(geo.tube(geo.spline(np.array([p + d * .012, p + d * .018 + [0, -l * .5, 0], p + d * .010 + [0, -l, 0]]), 9), 1., 8, scale=np.interp(np.linspace(0, 1, 9), [0, .2, 1], [.0070, .0074, .0008])[:, None]))
    b.add('necklace', geo.join(th_), m['bone'], 560, w='chest')
    fb = {sd: ce[sd].p(rg.uniform(0, 2 * PI, 150), rg.uniform(.50, .60, 150), .004) for sd in 'lr'}; bt = np.concatenate([fb['l'], fb['r']]); bn_ = np.concatenate([nrm(ce[sd].out(fb[sd])) for sd in 'lr']); bf = tufts(o, bt, bn_, 'skullfur', ('#17120f', '#3d332b', '#857867'), rg, 560, 12, L=(.045, .080), w=.012, down=1.1, lift=.5, strips=(1, 2, 2))
    return o.done(ramhair(o, hi, yk) + [(hair.merge([fc[0], bf[0]]), np.concatenate([neckw(B, fc[0].v, .15), bf[1]]), fc[2], 'fur')], back=.03, hip_l=(.04, .03, 0), hip_r=(-.04, .03, 0))


def bands_(o):
    """Two bars of war paint around the right upper arm and across the right shin."""
    B = o.B
    def fn(v, N): t = wear.limb_t(B, v, 'upperarm_r', 'forearm_r'); d = np.linalg.norm(v - (B.J['upperarm_r'] + np.outer(t, B.J['forearm_r'] - B.J['upperarm_r'])), axis=1); return np.maximum(sstep(.030, .018, np.abs(t - .74)), sstep(.030, .018, np.abs(t - .87))) * (d < .09)
    return fn


def ramhair(o, hi, yk):
    """Ram's horns on a hide band over a long wild mane."""
    B, b, J = o.B, o.b, o.J; rg = np.random.default_rng(41); sc = o.scalp([yk]); line = hair.hairline(40, 18, -6, -44, 5); cards = []; c = sc.c
    a = np.arange(72) * 2 * PI / 72 - PI; rg_ = np.array([sc.at(np.degrees(x), 30 - 30 * (1 - np.cos(x)) / 2 + 6) for x in a]); nn = nrm(rg_ - c); rg_ = geo.smooth_path(rg_ + nn * .016, 4, True); tn = nrm(np.roll(rg_, -1, 0) - np.roll(rg_, 1, 0)); b.add('headband', geo.sweep(rg_, geo.rrect(1., 1., .30, 3), nn, True, scale=np.c_[np.full(72, .044) + .010 * np.cos(a) ** 8, np.full(72, .011)]), o.m['hide'], 560, w='head')
    for s in (1, -1):  # horns: up and back from the temple, around and forward again beside the jaw
        p0 = sc.at(s * 58, 36) + nrm(sc.at(s * 58, 36) - c) * .008; x = np.linspace(0, 1, 70); ph = np.radians(38) + x * np.radians(400); rr = .088 * (1 - .50 * x); q = np.stack([p0[0] + s * (.004 + .020 * np.sin(np.clip(x * 3, 0, 1) * PI / 2) + .105 * x ** 1.3), np.sin(ph) * rr, np.cos(ph) * rr], 1); q[:, 1:] += p0[1:] - q[0, 1:]; q = np.r_[[p0 - nrm(p0 - c) * .020], q]; b.add(f'horn{s}', horn(geo.smooth_path(q, 4), .0330, .0055), o.m['horn'], 800, w='head', uv=1.15)
        pr = geo.lathe(geo.round_profile([[.030, -.010], [.040, -.008], [.042, .004], [.037, .013], [.030, .014]], .002, 2), 22); d = nrm(q[4] - q[0]); b.add(f'hornring{s}', pr.xf(R.frame(d, x=[0, 0, 1.]), q[1]), o.m['brass'], 210, w='head')
    f = sc.at(0, 46) + [0, -.008, .012]; b.add('browskull', skull(.085).xf(R.axis_rot([1, 0, 0], .95), f), o.m['bone'], 460, w='head', auto=True)
    down = lambda q, t: np.array([0, -1., -.18 * (1 - t)]); main = []
    for az, el, l in hair.rows(line, [.0, .15, .34, .58, .85], [34, 30, 24, 18, 9], .3, rg):
        p = sc.at(az, el); n_ = nrm(p - c); bk = np.array([0., -.35, -1.]); fr = np.cos(np.radians(az)) > .2; L_ = rg.uniform(.44, .58) if not fr else rg.uniform(.40, .52); side = np.sign(az) if abs(az) > 1 else 1
        flow = lambda q, t, side=side, fr=fr: nrm(np.array([side * (.55 if fr else .15) * (1 - t) ** 2, -.9 * min(t * 2.2, 1) - .05, -(1.3 if fr else .7) * (1 - t) ** 2])); q = sc.grow(p, nrm(n_ * .7 + bk * .6), L_, 11, flow, (.006, .020), .9, .5, .007, rg.uniform(0, 6)); main.append(hair.lock(q, c - [0, .05, 0], rg.uniform(.030, .046), int(rg.choice([0, 0, 1, 2])), .22, 2, tint=rg.uniform(.72, 1.), taper=(.8, 1., .45), rootdark=.55))
    bd = []
    for s, az in ((1, 58), (-1, 58), (1, 72)): p = sc.at(s * az, float(line(az)) + 6) + nrm(sc.at(s * az, 20) - c) * .010; q = geo.spline(np.array([p, p + [.020 * s, -.07, .020], [s * (.098 + .012 * (az > 60)), J['neck'][1] + .03, .075 - .03 * (az > 60)], [s * .105, J['neck'][1] - .060, .135 - .03 * (az > 60)], [s * .100, J['neck'][1] - .150, .172 - .02 * (az > 60)]]), 30); bd.append((hair.braid(q, .0085, 36, 3, .030, .8, 6, 0, 1., up=(s, 0, .4)), q))
    bds = geo.join([geo.lathe(geo.round_profile([[.0085, -.008], [.0115, -.006], [.0115, .006], [.0085, .008]], .001, 1), 10).xf(R.frame(nrm(q[i + 1] - q[i]), x=[1., 0, .2]), q[i]) for _, q in bd for i in (12, 20, 27)]); b.add('beads', bds, o.m['bone'], 420, w=lambda p: neck2(B, p))
    rings(o, ((1, .60), (-1, .50), (-1, .80)), .010)
    bro, cur = hair.brows(B, hi, thick=.0085, height=-.0045, arch=.55, tint=.75, angle=.22); head.paint_masks(B, hi, scalp=hair.scalp_mask(sc, line), brow=cur); v = hi.v; ey = B.eyes['r'][0]; hi.a['paint'] = handprint(ey + np.array([-.004, -.022, .0]), [.10, 1, -.1], [-.42, .05, .9], .135, -1)(v, geo.vnormals(hi)) * (v[:, 1] < ey[1] + .075)
    tex = hair.atlas('skullmother', '#0b0909', '#1f1a1b', '#4b4344', 23, gray=.10); mt = hair.hair_material('skullmother', tex); m1 = hair.merge([bro, hair.lash_cards(B, .12)]); m2 = hair.merge(main); m3 = hair.merge([x for x, _ in bd]); return [(hair.merge([m1, m3]), np.concatenate([hair.skin_w(B, m1), neck2(B, m3.v)]), mt, 'hair'), (m2, B.chain_w(m2.v, {'hair': 3}, 'head', .10, .3), mt, 'mane')]


def neck2(B, p): o = np.zeros((len(p), len(B.names))); y = B.J['neck'][1]; t = sstep(y - .02, y + .09, p[:, 1]); o[:, B.ix('head')] = t; o[:, B.ix('chest')] = 1 - t; return o


# --- the Pit Champion ---------------------------------------------------------------------------------------------------
def champion(flat=False):
    m = orc_mats(); o = Woman('champion', .47, m, (.046, (.62, .46, -.62), .30, .0), coat=([.13, .13], [.13, .13]), fx=(.09, .09), mask=(.2, .5, 1.)); B, b, J, hp, ch, nk = o.B, o.b, o.J, o.hp, o.ch, o.nk
    o.b.add('breeches', geo.hem(geo.clip(o.st, np.minimum(hp[1] + .06 - o.st.v[:, 1], .22 - o.lt))), m['cloth'], 1900); ce = boots(o, .60, None, (.14,), off=.010, wrinkle=1.1, toe=1.1); o.torso(.0100, 2, 16); env, ty = o.env, o.ty
    sh = settle(o, o.vest(arm=-.014, neck=.096, hip=ch[1] - hp[1] - .065, crease=.0026), .004); b.add('top', geo.shell(sh, .0045, .015), m['dark'], 1500); ce_ = Env(geo.bvh(sh, o.core), [0, hp[1] - .1, hp[2] - .012], [0, nk[1], nk[2] - .02], [0, 0, 1.], smooth=(2, 2), convex=.12).clear(.002)
    b.add('broad', plate(ce_, (-PI, PI), (ty(ch[1] - .060), ty(ch[1] - .006)), .0070, .0055, n=(110, 14), bulge=lambda u, v: .0015 * np.sin(v * PI), close=True), m['hide'], 620)
    # pit harness: crossed straps with an iron ring, one big studded shoulder on the left
    for nm, s in (('harL', 1), ('harR', -1)): sp, p_, n_ = wear.hull_strap([sh, o.core], [0, ch[1] + .050, 0], [.80 * s, .58, 0], .034, .0055, .007); b.add(nm, sp, m['strap'], 420); i = wear.at_angle(p_, n_, [.5 * s, -.3, 1]); f = wear.frame_at(p_, n_, i); b.add(nm + '_bk', wear.place(wear.buckle(.040, .044, .0036), f[0] + f[2] * .0045, *f[1:]), m['brass'], 170)
    for th in (0, PI): p, n_, u = ce_.frame(th, ty(ch[1] + .050), .024); b.add(f'ring{th:.0f}', wear.ring(.030, .0056, 24).xf(wear.frame_m(u, n_), p), m['steel'], 260)
    for g, role in wear.spaulder(B, [geo.bvh(o.arm('l')), geo.bvh(o.core)], 'l', n=3, gap=.014, th=.0055, wid=1.5, flare=.012, ridge=.006, cap=1.02, boss=.017): b.add(f'spaul_{role}_l', g, m['steel'] if role == 'boss' else m['iron'], 130 if role == 'boss' else 480 if role == 'cap' else 230, w=wear.spaul_w(B, 'l', role))
    # the champion's belt: a hand-wide girdle with a great brass plate, studded leather tails
    gp = ce2 = Env(geo.bvh(o.core), [0, hp[1] - .1, hp[2] - .012], [0, nk[1], nk[2] - .02], [0, 0, 1.], smooth=(2, 3), convex=.5).clear(.002); HW = lambda p: (lambda k: uniform(B, hips=1.)(p) * (1 - k)[:, None] + uniform(B, spine1=1.)(p) * k[:, None])(sstep(hp[1] + .05, hp[1] + .14, p[:, 1])); b.add('girdle', plate(gp, (-PI, PI), (ty(hp[1] + .020), ty(hp[1] + .125)), .0080, .0070, n=(110, 18), bulge=lambda u, v: .002 * np.sin(v * PI), close=True), m['vest'], 700, w=HW)
    b.add('beltplate', plate(gp, (-.66, .66), (ty(hp[1] + .004), ty(hp[1] + .145)), .0185, .0060, lambda u, v: 1 - np.abs(u) ** 2.6 - np.abs(v * 2 - 1) ** 3.2, lambda u, v: .010 * np.exp(-(u / .42) ** 2 - ((v - .5) / .30) ** 2), n=(56, 40)), m['brass'], 620, w=HW, uv=1.3)
    for s in (1, -1): b.add(f'sideplate{s}', plate(gp, (s * 1.05 - .26, s * 1.05 + .26), (ty(hp[1] + .025), ty(hp[1] + .120)), .0165, .0050, lambda u, v: 1 - np.abs(u) ** 4 - np.abs(v * 2 - 1) ** 4, lambda u, v: .006 * np.exp(-(u / .45) ** 2), n=(26, 24)), m['brass'], 230, w=HW)
    hd = geo.join([skull(.060).xf(R.axis_rot([1, 0, 0], .9), gp.p(np.array([0.]), np.array([ty(hp[1] + .078)]), .030)[0])]); b.add('beltskull', hd, m['steel'], 420, w=HW, auto=True); se = o.skirt_env([o.core], hp[1] + .045, .36, .18, rmax=.5); sw = wear.skirt_w(B, .05, .06, .95, .08, .50)
    for i in range(10):
        a = (i + .5) * 2 * PI / 10; g = plate(se, (a - .29, a + .29), (.0, .78 + .05 * (i % 2)), .010 + .004 * (i % 2), .0055, lambda u, v: np.minimum(1 - np.abs(u) ** 9, 1 - v - .10 * np.abs(u) ** 2), lambda u, v: .016 * v + .002 * (1 - u * u), n=(16, 28), inner=None); b.add(f'tail{i}', g, m['vest'], 150, w=sw); st = []
        for v_ in (.30, .52, .72): p = se.p(np.array([a]), np.array([v_ * .80]), .010 + .004 * (i % 2) + .016 * v_ + .006); st.append(wear.stud(.0085, .7, 7).xf(wear.frame_m([1., 0, .01], nrm(se.out(p))[0]), p[0]))
        b.add(f'studs{i}', geo.join(st), m['steel'], 90, w=sw)
    # forearms wound in chain over leather
    for sd in 'lr':
        e = limb(o, sd, rmax=.12); b.add('bracer_' + sd, plate(e, (0, 2 * PI), (.12, .96), .0045, .0045, n=(44, 20), close=True), m['dark'], 380, w='forearm_' + sd); a = np.linspace(0, 3.6 * 2 * PI, 150); p = e.p(a, np.linspace(.20, .90, 150), .0095); N_ = nrm(e.out(p)); b.add('chain_' + sd, chain_on(p, N_, .042, .028, .0042), m['steel'], None, lo=chain_on(p, N_, .042, .028, .0042, True), w='forearm_' + sd, uv=.8); hw = limb(o, sd, 'hand', 'grip2', rmax=.09)
        c = ce[sd]; b.add('shin_' + sd, plate(c, (-.95, .95), (.20, .62), .0100, .0052, lambda u, v: np.minimum(1 - np.abs(u) ** 5, np.minimum(1 - v - .14 * np.abs(u) ** 2, v - .08 * np.abs(u) ** 2)), lambda u, v: .010 * np.exp(-(u / .14) ** 2), n=(34, 32)), m['iron'], 320, w='calf_' + sd); [b.add(f'shinstrap{t}_{sd}', wear.hull_strap([o.boots[0 if sd == 'l' else 1], next(x.hi for x in b.parts if x.name == 'shin_' + sd)], c.A + (c.B - c.A) * t, c.y, .022, .0045, .002)[0], m['strap'], 170, w='calf_' + sd) for t in (.30, .50)]
        kn = Env(geo.bvh(o.leg(sd)), J['calf_' + sd] + [0, .16, 0], J['calf_' + sd] - [0, .12, 0], [0, 0, 1.], rmax=.14, smooth=(2, 2)); b.add('kneewrap_' + sd, wraps(kn, .46, .78, 4, .026, .006, 1.), m['twine'], 420)
    # collar of iron, scars, paint
    col = Env(geo.bvh(B.mesh), nk + [0, -.045, -.004], nk + [0, .060, .012], [0, 0, 1.], rmax=.18, smooth=(2, 2), gap=.010); b.add('collar', plate(col, (-PI, PI), (.20, .74), .003, .0055, n=(70, 10), bulge=lambda u, v: .003 * np.abs(v * 2 - 1) ** 6, close=True), m['dark'], 360, w=lambda p: neckw(B, p)); cs = []
    for i in range(9): p, n_, u = col.frame((i - 4) * .34, .47, .010); cs.append(geo.lathe([[.0095, -.002], [.0085, .004], [.005, .016], [0, .024]], 8).xf(R.frame(n_, x=[0, 1., 0]), p))
    b.add('collar_spikes', geo.join(cs), m['steel'], 320, w=lambda p: neckw(B, p))
    sk = skin_of('champion', age=.22, grime=.7, lip_amt=.55, makeup=.35, paint='#c9c0a4'); hi = o.face(sk, head.eye_material('f_eye', '#4f7a2a', '#b7d05a', sclera='#ddd2b8')); o.tusks('bone', .029, .0070, .66, .30, cap='steel', broken=('r', .62)); o.bare(sk, 5200, paint=lambda v, N: 0 * v[:, 0])
    return o.done(sidehair(o, hi), back=.05, hip_l=(.055, .035, .0), hip_r=(-.055, .035, .0))


def sidehair(o, hi):
    """Shaved on her right, a heavy mane thrown over to the left and down to the collar bone."""
    B, b, J = o.B, o.b, o.J; rg = np.random.default_rng(51); sc = o.scalp(); c = sc.c; cards = []
    def line(az): az = ((np.asarray(az, float) + 180) % 360) - 180; return np.interp(az, [-180, -150, -100, -60, -30, 0, 20, 45, 70, 90, 120, 150, 180], [20, 48, 62, 62, 52, 40, 40, 32, 16, 8, -14, -30, 20])
    for l, n in zip((.0, .10, .24, .42, .65, .9), (34, 32, 28, 22, 16, 9)):
        for i in range(n):
            az = ((i + rg.uniform(-.3, .3)) / n * 360) % 360 - 180; e0 = float(line(az)); el = e0 + (88 - e0) * l + rg.uniform(-2, 2); p = sc.at(az, el); n_ = nrm(p - c); fr = np.cos(np.radians(az)) > 0
            flow = lambda q, t, fr=fr: nrm(np.array([1.25 * (1 - t) ** 1.2, .25 * (1 - t) ** 3 - 1.1 * min(t * 1.7, 1), (.25 if fr else -.35) * (1 - t)])); L_ = rg.uniform(.26, .38) * (1 if az > -20 else 1.1); q = sc.grow(p, nrm(n_ * .9 + [.8, .25, .05]), L_, 12, flow, (.008, .024), .8, .5, .006, rg.uniform(0, 6)); cards.append(hair.lock(q, c - [0, .04, 0], rg.uniform(.030, .046), int(rg.choice([0, 0, 1, 2])), .22, 2, tint=rg.uniform(.72, 1.), taper=(.8, 1., .45), rootdark=.5))
    pl = []
    for az, el, L_ in ((52, 24, .26), (66, 20, .24)):
        p = sc.at(az, el) + nrm(sc.at(az, el) - c) * .016; q = geo.resample(sc.grow(p, [.6, -.6, .3], L_, 14, lambda q, t: np.array([.12, -1., .10]), (.018, .024), 1., .5), 26); pl.append(hair.braid(q, .0090, 32, 3, .032, .8, 6, 0, 1., up=(1., 0, .3))); e = q[-1]; b.add(f'bead{az}', geo.lathe(geo.round_profile([[.009, -.010], [.0125, -.008], [.0125, .008], [.009, .010]], .001, 1), 10).xf(R.frame(nrm(q[-1] - q[-3]), x=[1., 0, .2]), e), o.m['brass'], 90, w='head')
    rings(o, ((-1, .35), (-1, .52), (-1, .69), (-1, .86), (1, .6)), .009, 'steel')
    bro, cur = hair.brows(B, hi, thick=.0105, height=-.0055, arch=.30, tint=.85, angle=.20); full = hair.hairline(40, 20, -2, -42, 4); mk = lambda v: np.maximum(hair.scalp_mask(sc, line)(v), hair.scalp_mask(sc, full, 9.)(v) * .50); head.paint_masks(B, hi, scalp=mk, brow=cur); v = hi.v; ey = B.eyes['r'][0]
    d = np.abs((v[:, 0] - ey[0]) - .30 * (v[:, 1] - ey[1])); hi.a['scar'] = sstep(.0030, .0008, d) * sstep(-.050, -.044, v[:, 1] - ey[1]) * sstep(.046, .040, v[:, 1] - ey[1]) * (v[:, 2] > J['head'][2]) * (np.abs(v[:, 1] - ey[1]) > .010); hi.a['paint'] = np.zeros(len(v))
    tex = hair.atlas('champion', '#1c0c08', '#54210f', '#8a3d1c', 27); mt = hair.hair_material('champion', tex); m1 = hair.merge(cards + pl + [bro, hair.lash_cards(B, .15)]); return [(m1, hair.skin_w(B, m1), mt, 'hair')]


# --- the longbow hunters ------------------------------------------------------------------------------------------------
def longbow(flat=False):
    """Bare arms, a long hide coat slit for walking, a wolfskin over the bow shoulder, a strap of trophies, and a quiver that holds shafts as long as a leg."""
    m = orc_mats(); o = Woman('longbow', .47, m, (.050, (.66, .44, -.60), .32, .0), coat=([.19, .19], [.19, .19]), fx=(.10, .095)); B, b, J, hp, ch, nk = o.B, o.b, o.J, o.hp, o.ch, o.nk
    o.shorts('dark', .70, .05, 1100); ce = boots(o, .74, 'hide', (.22, .44), off=.011, wrinkle=1.1, slim=.15); o.torso(.0115, 2, 16); env, ty = o.env, o.ty
    sh = settle(o, o.vest(arm=-.004, neck=.088, hip=-.05, crease=.0032), .005); b.add('jerkin', geo.shell(sh, .005, .015), m['vest'], 1700)
    # a breastplate of hide scales, row over row, and a strap of bones and teeth from the left shoulder to the right hip
    ce_ = Env(geo.bvh(o.core), [0, hp[1] - .1, hp[2] - .012], [0, nk[1], nk[2] - .02], [0, 0, 1.], smooth=(3, 4), convex=.45).clear(.002, 1, .9)
    for i in range(5):
        y = ch[1] + .145 - i * .070; w_ = 1.10 - .03 * i; b.add(f'scales{i}', plate(ce_, (-w_, w_), (ty(y - .088), ty(y)), .0130 + .0016 * (4 - i), .0045, lambda u, v, i=i: np.minimum(1 - np.abs(u) ** 9, v - .34 * np.abs(np.sin((u * 3.5 + .5 * (i % 2)) * PI)) ** 2.2 + .015), lambda u, v, i=i: .0060 * (1 - v) + .0030 * np.abs(np.cos((u * 3.5 + .5 * (i % 2)) * PI)) * (1 - v), n=(110, 18)), m['hide'], 620)
    tr = geo.bvh(*[p.hi for p in b.parts if p.name.startswith(('scales', 'jerkin'))], o.core); cy = ch[1] + .02; ps = wear.hull_strap([p.hi for p in b.parts if p.name.startswith(('scales', 'jerkin'))] + [o.core], np.array([0, cy, hp[2]]), nrm(np.array([.66, .75, .04])), .050, .007, .004); b.add('baldric', ps[0], m['strap'], 420)
    pc = ps[0].v; fr = pc[pc[:, 2] > hp[2] + .03]; k_ = np.argsort(fr[:, 0]); xs = np.linspace(fr[:, 0].min() + .05, fr[:, 0].max() - .05, 7); tg = []; ax = nrm(np.array([.75, -.66, 0]))
    for i, x in enumerate(xs): q = fr[np.argsort(np.abs(fr[:, 0] - x))[:60]]; p = q[np.argmax(q[:, 2])].copy(); p[1] = q[:, 1].mean() - .012; L_ = .046 + .012 * (i % 3 == 1); c = geo.spline(np.array([p + [0, .006, .004], p + [.002, -L_ * .5, .012], p + [.006 * (1 if i % 2 else -1), -L_, .005]]), 12); tg.append(geo.tube(c, 1., 9, scale=np.interp(np.linspace(0, 1, 12), [0, .2, 1], [.0075, .0085, .0008])[:, None]))
    b.add('trophies', geo.join(tg), m['bone'], 420)
    # belt, the long coat in four tails, a second layer of cloth under it, quiver behind the right hip, knives at both
    pa, N = o.belt([o.core, sh], hp[1] + .060, 'strap', .062, .010, .010, tris=420, bk=dict(w=.082, h=.078, r=.0065, mat='iron', tris=260)); HW = uniform(B, hips=1.); se = o.skirt_env([o.core], hp[1] + .060, .56, .16, rmax=.5); sw = wear.skirt_w(B, .05, .06, .95, .09, .45)
    b.add('kilt', plate(se, (-PI, PI), (.0, .60), .006, .004, lambda u, v: 1 - v - .06 * (.5 + .5 * np.sin(u * 23)) - .05 * np.sin(u * 47), lambda u, v: -.006 * v + .005 * sstep(.05, .9, v) * np.cos(u * 21), n=(130, 26), close=True, inner=None), m['cloth'], 1200, w=sw)
    for i, (a, h_, y1_) in enumerate(((.62, .56, .90), (-.62, .56, .86), (2.20, .92, 1.0), (-2.20, .92, .97))): b.add(f'tail{i}', plate(se, (a - h_, a + h_), (.0, y1_), .022 + .003 * (i % 2), .0055, lambda u, v, i=i: np.minimum(1 - np.abs(u) ** 5 - .01, 1 - v - .07 * (.5 + .5 * np.sin(u * 11 + i)) * (.4 + np.abs(u)) - .03 * np.sin(u * 31 + i)), lambda u, v: .014 * v + .008 * sstep(.1, .9, v) * np.cos(u * 7), n=(44, 50), inner=None), m['hide'], 560, w=sw)
    quiver(o, [-.80, 0, -.62], pa, N, 7, .02, .58, .058, lean=(.16, .20), off=.064, over=.23)
    for sd, k in (('l', 1), ('r', -1)):
        so_, sF = {x[0]: x for x in R.sockets(B.h, **WSOCK)}['sock_hip_' + sd][2:4]; sc_ = wear.scabbard(.27, .046, .020, None, 3); [b.add(f'sheath_{q}_{sd}', sc_[q].xf(sF, so_ + sF @ np.array([0, .070, 0])), m[mt], tr_, w=HW) for q, mt, tr_ in (('body', 'dark', 190), ('fit', 'iron', 260), ('wrap', 'strap', 110))]; i = wear.at_angle(pa, N, [k, 0, .05]); p0 = pa[i] + N[i] * .006; p1 = so_ + sF @ np.array([0, .090, 0]) + [.008 * k, 0, 0]; q_ = geo.spline(np.array([p0 + [0, .012, 0], p0 + [.006 * k, -.02, 0], p1 + [.006 * k, .02, 0], p1]), 14); b.add(f'frog_{sd}', wear.strap(q_, np.tile([k, 0, 0.], (14, 1)), .030, .004), m['strap'], 90, w=HW)
    # bare arms: a long laced bracer on the bow side, wraps on the other, an iron band round the upper arm
    for sd in 'lr':
        e = limb(o, sd, rmax=.12); b.add('bracer_' + sd, plate(e, (0, 2 * PI), (.14 if sd == 'l' else .44, .95), .0045, .0050, n=(44, 24), close=True), m['dark' if sd == 'l' else 'hide'], 380, w='forearm_' + sd)
        if sd == 'l': b.add('armplate', plate(e, (-1.2, 1.2), (.20, .90), .0130, .0050, lambda u, v: np.minimum(1 - np.abs(u) ** 6, 1 - np.abs(v * 2 - 1) ** 7), lambda u, v: .006 * np.exp(-(u / .12) ** 2), n=(34, 30)), m['bone'], 320, w='forearm_l')
        for t in (.30, .55, .80) if sd == 'l' else (.56, .80): p = e.p(np.arange(36) * 2 * PI / 36, np.full(36, t), .0105); b.add(f'armstrap{t}_{sd}', wear.strap(p, nrm(e.out(p)), .018, .0035, True), m['strap'], 130, w='forearm_' + sd)
        c = ce[sd]; b.add('greave_' + sd, plate(c, (-.95, .95), (.20, .66), .0125, .0050, lambda u, v: np.minimum(1 - np.abs(u) ** 5, np.minimum(1 - v - .16 * np.abs(u) ** 2, v - .10 * np.abs(u) ** 2)), lambda u, v: .010 * np.exp(-(u / .14) ** 2), n=(36, 40)), m['bone' if sd == 'l' else 'dark'], 380, w='calf_' + sd)
    ua = limb(o, 'r', 'upperarm', 'forearm', rmax=.14); p = ua.p(np.arange(40) * 2 * PI / 40, np.full(40, .52), .0045); b.add('armring', geo.sweep(p, geo.rrect(.034, .007, .003, 2), nrm(ua.out(p)), True), m['iron'], 260, w='upperarm_r')
    sk = skin_of('longbow', age=.55, grime=.7, lip_amt=.35, makeup=0., paint='#d8d2bd'); hi = o.face(sk, head.eye_material('f_eye', '#b5951f', '#f0d04a', sclera='#d9cda8')); o.tusks('bone', .040, .0082, .66, .34, 'iron', ('r', .55)); o.bare(sk, 4800)
    # the wolfskin: a roll round the neck and down over the bow shoulder
    cw = geo.fuse(wear.cowl(nk + [0, -.034, .004], 2, .132, (.012, -.026), .066, (.046, .034), 3, grow=.018), .0040, 3); b.add('collar', cw, m['dark'], 800, w=lambda p: neckw(B, p, .2), auto=True); rg = np.random.default_rng(8); q = cw.v; N_ = geo.vnormals(cw); on = (N_[:, 1] > -.55) & (((q - nk) * [1, 0, 1] * N_).sum(1) > -.01); fc = tufts(o, q[on], N_[on], 'wolffur', ('#17130f', '#453c33', '#8c8172'), rg, 1500, 13, L=(.055, .105), w=.012, down=.85, lift=.55, strips=(1, 2, 2))
    hr = mohawk(o, hi, ('longbow', '#0d0a08', '#231914', '#4a382a', 6), ('feather2', 'feather2'), (40, 26, 8, -40, 3), .0150); ey = B.eyes['l'][0]; v = hi.v; x = np.abs(v[:, 0]); hi.a['paint'] = (sstep(.0085, .0060, np.abs(v[:, 1] - ey[1] + .004)) * sstep(.060, .050, x) + sstep(.0040, .0028, np.abs(x - .030 - .10 * (ey[1] - v[:, 1]))) * (v[:, 1] < ey[1]) * (v[:, 1] > ey[1] - .062)).clip(0, 1) * (v[:, 2] > J['head'][2])
    return o.done(hr + [(fc[0], neckw(B, fc[0].v, .2), fc[2], 'fur')], **WSOCK)


def build(name, flat=False): return globals()[name](flat)
