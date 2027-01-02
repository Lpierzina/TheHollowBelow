"""Weapons and lanterns of the four heroes. Every node: grip centre at the origin, handle along +Y, cutting edge / striking face +Z, flat side and shield face +X."""
import bpy, os
import numpy as np
import geo, mats, blk, bake, rig as R, wear, orn
from geo import M, sstep, nrm
from bake import FLAT
from wear import PI, noise3

X, Y, Z = np.eye(3)
RY = R.axis_rot([0, 1, 0], PI / 2)
FLAT.update({k: v for k, v in dict(g_steel=((.32, .33, .34), .3, 1), g_dsteel=((.10, .10, .11), .35, 1), g_blue=((.15, .18, .23), .35, 1), g_iron=((.16, .155, .15), .45, 1), g_brass=((.38, .24, .10), .35, 1), g_bronze=((.30, .17, .07), .4, 1), g_gilt=((.50, .33, .13), .3, 1), g_silver=((.45, .46, .48), .3, 1), g_grip=((.045, .025, .016), .6, 0), g_wood=((.14, .08, .04), .6, 0), g_horn=((.03, .025, .02), .35, 0),
            g_leather=((.07, .038, .022), .6, 0), g_shield=((.06, .033, .02), .6, 0), g_cord=((.10, .02, .03), .8, 0), g_string=((.45, .40, .30), .8, 0), g_feather=((.25, .23, .17), .9, 0), g_crystal=((.05, .5, .5), .1, 0), g_amber=((.8, .3, .05), .1, 0), g_flame=((1., .5, .1), .5, 0), g_ash=((.35, .33, .30), .6, 0)).items()})


def mats_():
    L, C, T = mats.leather, mats.cloth, mats.metal; kn, sc, ch = orn.tex('g_knot', orn.knot()), orn.tex('g_scroll', orn.scroll()), orn.tex('g_chev', orn.chevron()); r1 = orn.tex('g_rune', orn.runes(1024, 128, 9, 3)); r2 = orn.tex('g_rune2', orn.runes(1024, 128, 7, 11, .10, False)); ro = orn.tex('g_ros', orn.rosette()); wv = damascus()
    return dict(steel=T('g_steel', '#a9adb0', '#6d7276', rough=.27, hammered=.12, brushed=.6, dirt=.5, scratches=.8), dsteel=T('g_dsteel', '#62646b', '#34363d', rough=.30, hammered=.10, brushed=.5, dirt=.5, field=(orn.tex('g_dam', wv), .085, .085, .00010, None)), blue=T('g_blue', '#6f7f92', '#3e4b5c', rough=.32, hammered=.25, patina='#152029'), iron=T('g_iron', '#6b6864', rough=.42, hammered=.8),
                brass=T('g_brass', '#a97c40', '#6a4722', rough=.34, hammered=.35, patina='#25372c'), bronze=T('g_bronze', '#93683a', '#523619', rough=.38, hammered=.5, patina='#25382f', dirt=.95), gilt=T('g_gilt', '#c79a4e', '#83592a', rough=.29, hammered=.2, patina='#2b2a1a'), silver=T('g_silver', '#aab2ba', '#6b7480', rough=.27, hammered=.15, patina='#1a2229'),
                etch=T('g_etch', '#a9adb0', '#73787c', rough=.26, hammered=.08, brushed=.6, border=(r1, .30, .013, .0006, '#3a5f58'), rune='#0e5f56'), etchd=T('g_etchd', '#5a5a66', '#2d2d38', rough=.28, hammered=.08, border=(sc, .10, .012, .0006, '#2c1f3a'), rune='#1a5a66', field=None),
                hsteel=T('g_hsteel', '#80858b', '#4d5258', rough=.33, border=(kn, .095, .020, .0014, None), hammered=.55, dirt=1.), hrune=T('g_hrune', '#767b82', '#454a52', rough=.31, border=(r2, .115, .022, .0016, '#7a3a12'), hammered=.4, dirt=.9, rune='#b0480c'), engr=T('g_engr', '#a97c40', '#6a4722', rough=.33, border=(sc, .080, .016, .0010, None), hammered=.25, patina='#25372c'),
                rim=T('g_rim', '#93683a', '#523619', rough=.36, border=(ch, .115, .022, .0012, None), hammered=.5, patina='#25382f', rivets=(.034, .072, .0055)), sface=T('g_sface', '#7f858b', '#4a4f55', rough=.34, hammered=.7, field=(ro, 1., 1., .0016, None), dirt=1.),
                grip=L('g_grip', '#4a2f1f', '#20130c', wear=.8, stitch=None), gripd=L('g_gripd', '#2a2428', '#121014', wear=.7), leather=L('g_leather', '#5a3b26', '#29190f', stitch=.005, wear=.8), shield=L('g_shield', '#54341f', '#22130b', wear=.9, grain=.8, tooled=(ro, 1., 1., .0024), cracks=.6), wood=mats.wood('g_wood', '#7a5632', '#38230f', axis=2), dwood=mats.wood('g_dwood', '#4b3727', '#21160e', axis=2), ash=mats.wood('g_ash', '#8d8272', '#4b4238', axis=2),
                horn=mats.plain('g_horn', '#2b2420', rough=.38, var=.5, bump=.0010), cord=C('g_cord', '#6a2a35', '#2c1016', 2., 'plain', fray=0), tcord=C('g_tcord', '#2f5a58', '#142a2b', 2., 'plain', fray=0), string=C('g_string', '#b5a684', '#6d6248', 3., 'plain', fray=0, dirt=.2), feather=C('g_feather', '#8d8a78', '#3f4038', 1.5, 'wool', fray=0, dirt=.2), featherd=C('g_featherd', '#4f7770', '#1f3431', 1.5, 'wool', fray=0, dirt=.2),
                crystal=mats.gem('g_crystal', '#37c9c0', '#0b4f55', .85), green=mats.gem('g_green', '#3fae7c', '#0b3b2c', .55), amber=mats.gem('g_amber', '#ff9a3c', '#7a2c06', .8), flame=mats.glow('g_flame', '#ff9a35', '#fff0c0', 1.))


def damascus(s=512):
    y, x = np.mgrid[0:s, 0:s] / s * 2 * np.pi; w = np.sin(x) * .9 + np.sin(y * 2 + np.sin(x) * 1.2) * .7 + .4 * np.sin(x * 3 + y); return sstep(-.2, .8, np.sin(w * 5.0 + y * 6))


def loft(path_y, outline, z_off=None, twist=None, uvk=1.):
    """Loft closed (x, z) sections along Y. outline(i, t) -> (k, 2)."""
    n = len(path_y); S = [outline(i, i / (n - 1)) for i in range(n)]; k = len(S[0]); P = np.zeros((n, k + 1, 3))
    for i, s in enumerate(S):
        q = np.r_[s, s[:1]]; a = 0 if twist is None else twist[i]; P[i, :, 0] = q[:, 0] * np.cos(a) + q[:, 1] * np.sin(a); P[i, :, 2] = q[:, 1] * np.cos(a) - q[:, 0] * np.sin(a) + (0 if z_off is None else z_off[i]); P[i, :, 1] = path_y[i]
    r = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[n // 3], axis=0), axis=1))]; U, V = np.meshgrid(r, path_y); m = M(P.reshape(-1, 3), geo.grid(k, n - 1), np.stack([U.ravel(), V.ravel()], 1) * uvk).tri(); N = geo.vnormals(m); c = np.repeat(P[:, :-1].mean(1), k + 1, 0)
    if (N * (m.v - c)).sum() < 0: m = m.flip()
    out = [m]
    for e, sg in ((0, -1), (-1, 1)):
        q = P[e][:-1]; f = np.array([[i, (i + 1) % k, k] for i in range(k)]); cap = M(np.r_[q, [q.mean(0)]], f, np.r_[q[:, [0, 2]], [q[:, [0, 2]].mean(0)]]); nn = np.cross(cap.v[f[:, 1]] - cap.v[f[:, 0]], cap.v[f[:, 2]] - cap.v[f[:, 0]]).sum(0); out.append(cap if nn[1] * sg > 0 else cap.flip())
    return geo.join(out)


def crisp(poly, w=.12):
    """Closed polygon with support points next to every corner (keeps facets flat in the smooth-shaded high mesh)."""
    p = np.asarray(poly, float); q = np.roll(p, -1, 0); return np.concatenate([[a + (b - a) * t for t in (0., w, .5, 1 - w)] for a, b in zip(p, q)])


def blade_sec(hw, th, fuller=.0, edge=.42, front=1., back=1.):
    """Cross-section (x thickness, z width): flat with ground bevels to the edge(s) and an optional fuller."""
    f = fuller; b = hw * edge; e = th * .05; p = [(e, hw * front), (th, hw * front - b)]
    p += [(th, hw * .34), (th * (1 - f), hw * .20), (th * (1 - f), -hw * .20), (th, -hw * .34)]
    p += [(th, -hw * back + (b if back > .99 else b * .35)), (e if back > .99 else th * .8, -hw * back)]; p = np.array(p); return np.r_[p, (p * [-1, 1])[::-1]]


def wrap(y0, y1, r, n, m, w=1., sq=(1., 1.), dz=None, tilt=.35):
    """Leather or cord spiral-wrapped grip as one rippled tube: r may be callable(t)."""
    k = 26; ny = n * 9 + 1; y = np.linspace(y0, y1, ny); a = np.linspace(0, 2 * PI, k + 1); A, Yy = np.meshgrid(a, y); T = (Yy - y0) / (y1 - y0); R0 = r(T) if callable(r) else r; ph = T * n + A / (2 * PI) * tilt * 0 + A / (2 * PI); fr = ph % 1.; rp = np.minimum(fr, 1 - fr) * 2; rr = R0 * (1 - .10 * np.exp(-(rp / .16) ** 2)) + R0 * .035 * fr
    P = np.stack([np.sin(A) * rr * sq[0], Yy, np.cos(A) * rr * sq[1] + (0 if dz is None else dz(T))], -1); m_ = M(P.reshape(-1, 3), geo.grid(k, ny - 1), np.stack([A.ravel() * .014, Yy.ravel()], 1)); cav = np.exp(-(rp / .13) ** 2).ravel(); m_.a['cavx'] = cav; return m_.flip() if (geo.vnormals(m_) * (m_.v * [1, 0, 1])).sum() < 0 else m_


def ribs(y, r, th=.004, h=.006, k=24): return geo.lathe(geo.round_profile([[r - .002, y - h / 2], [r + th * .7, y - h / 2], [r + th, y], [r + th * .7, y + h / 2], [r - .002, y + h / 2]], .001, 1), k)


def crystal(h, r, k=6, seed=0, y0=0., tip=.35, base=.25):
    """Faceted crystal, points up; split vertices for flat facets."""
    rg = np.random.default_rng(seed); a = np.arange(k) * 2 * PI / k + rg.uniform(-.15, .15, k); rr = r * rg.uniform(.85, 1.1, k); lo = np.c_[np.sin(a) * rr * .55, np.full(k, y0), np.cos(a) * rr * .55]; mi = np.c_[np.sin(a) * rr, y0 + h * base + rg.uniform(-.03, .03, k) * h, np.cos(a) * rr]; up = np.c_[np.sin(a) * rr * .80, y0 + h * (1 - tip) + rg.uniform(-.06, .06, k) * h, np.cos(a) * rr * .80]; t = np.array([rg.uniform(-.1, .1) * r, y0 + h, rg.uniform(-.1, .1) * r]); b = np.array([0, y0 - h * .10, 0]); F = []
    for i in range(k): j = (i + 1) % k; F += [[lo[i], lo[j], mi[j]], [lo[i], mi[j], mi[i]], [mi[i], mi[j], up[j]], [mi[i], up[j], up[i]], [up[i], up[j], t], [b, lo[j], lo[i]]]
    F = np.array(F); out = []
    for q in F:  # inset facets give bevelled edges in the bake
        n_ = nrm(np.cross(q[1] - q[0], q[2] - q[0])); e1 = nrm(q[1] - q[0]); e2 = np.cross(n_, e1); out.append(M(q, np.array([[0, 1, 2]]), np.stack([(q - q[0]) @ e1, (q - q[0]) @ e2], 1)))
    return geo.join(out)


def guard(pts, prof, sc, n=(1., 0, 0)): return geo.sweep(geo.resample(geo.spline(np.array(pts, float), 40), 34), prof, np.array(n), scale=np.interp(np.linspace(0, 1, 34), np.linspace(0, 1, len(sc)), sc)[:, None])


class Kit:
    def __init__(s): s.items = {}; s.m = mats_()
    def node(s, name): s.cur = s.items.setdefault(name, []); return s
    def add(s, hi, mat, tris, uv=1., child=None, **kw): s.cur.append((hi.tri(), s.m[mat] if isinstance(mat, str) else mat, tris, dict(uv=uv, child=child, **kw))); return s


def sword(k, t2):
    k.node('kael_sword' + ('_t2' if t2 else '')); L = .80 if not t2 else .84; y0 = .118; n = 60; y = np.linspace(y0, y0 + L, n); W = .027 if not t2 else .029
    def sec(i, t): hw = W * np.interp(t, [0, .06, .30, .62, .84, .95, 1], [1.0, .96, .84, .90, .80, .44, .02]) * (1.04 if t2 else 1); return crisp(blade_sec(hw, .0044 * np.interp(t, [0, .8, 1], [1, .75, .3]), .45 * sstep(.72, .62, t) * (1 if t > .0 else 1), .46))
    bl = loft(y, sec)
    if t2: bl.a['hem'] = np.abs(bl.v[:, 2] + .0) * 0 + (bl.v[:, 2] + .0075) * (np.abs(bl.v[:, 2]) < .0075) + .5 * (np.abs(bl.v[:, 2]) >= .0075); bl.a['hems'] = bl.v[:, 1].copy()
    k.add(bl, 'etch' if t2 else 'steel', 620, 1.25)
    if not t2:
        k.add(guard([[0, y0 - .010, -.092], [0, y0 - .006, -.055], [0, y0 - .008, 0], [0, y0 - .006, .055], [0, y0 - .010, .092]], geo.rrect(.017, .015, .005, 2), [.95, .72, 1.25, .72, .95]), 'brass', 260); k.add(geo.join([geo.lathe(geo.round_profile([[0, -.013], [.009, -.011], [.012, -.002], [.008, .006], [0, .012]], .003, 2), 14).xf(R.axis_rot([1, 0, 0], PI / 2 * s), (0, y0 - .010, .096 * s)) for s in (1, -1)]), 'brass', 220)
        k.add(geo.rbox(.024, .030, .050, .007, 2, (2, 2, 3)).xf(t=(0, y0 - .008, 0)), 'brass', 150); pm = geo.lathe(geo.round_profile([[0, -.136], [.010, -.135], [.021, -.124], [.022, -.112], [.014, -.103], [.012, -.098]], .004, 3), 22)
    else:
        for s in (1, -1): k.add(guard([[0, y0 - .012, 0], [0, y0 - .010, .040 * s], [0, y0 + .010, .078 * s], [0, y0 + .042, .096 * s], [0, y0 + .062, .088 * s]], geo.rrect(.018, .016, .006, 2), [1.35, 1.0, .80, .55, .15]), 'gilt', 300); k.add(guard([[0, y0 - .010, .050 * s], [0, y0 - .020, .074 * s], [0, y0 - .038, .088 * s], [0, y0 - .046, .082 * s]], geo.rrect(.012, .011, .004, 2), [1.1, .8, .5, .12]), 'gilt', 150)
        k.add(geo.rbox(.027, .040, .056, .009, 2, (2, 2, 3)).xf(t=(0, y0 - .010, 0)), 'gilt', 160)
        for s in (1, -1): k.add(geo.lathe(geo.round_profile([[0, -.004], [.013, -.003], [.0145, .001], [.012, .0035], [.010, .0030]], .001, 1), 20).xf(R.axis_rot([0, 0, 1], -PI / 2 * s), (.0135 * s, y0 - .010, 0)), 'gilt', 120); k.add(geo.lathe([[.0105, .001], [.0095, .004], [.006, .0068], [0, .008]], 14).xf(R.axis_rot([0, 0, 1], -PI / 2 * s), (.0135 * s, y0 - .010, 0)), 'green', 60, 1.5)
        pm = geo.lathe(geo.round_profile([[0, -.146], [.006, -.145], [.012, -.136], [.024, -.122], [.024, -.113], [.015, -.104], [.012, -.098]], .003, 3), 22)
    k.add(pm, 'gilt' if t2 else 'brass', 200); k.add(wrap(-.100, y0 - .022, lambda T: .0135 + .0028 * np.sin(T * PI) ** 2, 15, None, sq=(.88, 1.12)), 'grip', 380, 1.1); k.add(geo.join([ribs(q, .0135, .003, .005, 20) for q in (-.098, .0, y0 - .026)]), 'gilt' if t2 else 'brass', 200)


def bow(k, t2):
    k.node('kael_bow' + ('_t2' if t2 else '')); H = .70 if not t2 else .74
    for s in (1, -1):
        c = geo.spline(np.array([[0, .055 * s, 0], [0, .20 * s, .035], [0, .40 * s, .012], [0, .58 * s, -.070], [0, .67 * s, -.108], [0, H * s, -.088], [0, (H + .018) * s, -.060]], float), 60); t = np.linspace(0, 1, 60); N = np.tile([0, 0, 1.], (60, 1)); w = np.interp(t, [0, .10, .45, .8, 1], [.024, .034, .030, .018, .010]); d = np.interp(t, [0, .1, .5, .85, 1], [.024, .015, .011, .010, .007]); pr = geo.rrect(1., 1., .32, 3)
        k.add(geo.sweep(c, pr, N, scale=np.c_[w, d]), 'wood' if not t2 else 'dwood', 460); T = nrm(np.gradient(c, axis=0)); n_ = nrm(N - T * (N * T).sum(1, keepdims=True)); bk = c + n_ * (d[:, None] * .5 + .0012); k.add(geo.sweep(bk[4:-3], geo.rrect(1., 1., .4, 2), N[4:-3], scale=np.c_[w[4:-3] * .74, np.full(53, .0045)]), 'horn' if not t2 else 'gilt', 260)
        for i0, i1 in ((7, 12), (30, 33), (46, 49)) if not t2 else ((6, 9), (13, 16), (28, 33), (45, 50)): k.add(geo.sweep(geo.resample(c[i0:i1 + 1], 8), geo.rrect(1., 1., .32, 3), N[:8], scale=np.c_[np.interp(np.linspace(i0, i1, 8), np.arange(60), w) + .004, np.interp(np.linspace(i0, i1, 8), np.arange(60), d) + .008]), 'leather' if not t2 and i0 == 7 else 'bronze' if not t2 else 'engr', 90)
        k.add(geo.sweep(c[53:], geo.rrect(1., 1., .35, 2), N[53:], scale=np.c_[w[53:] + .005, d[53:] + .006]), 'horn' if not t2 else 'gilt', 130); tip = c[56] - n_[56] * .006
        if t2: k.add(crystal(.038, .008, 6, 3 + s, -.004).xf(R.axis_rot([1, 0, 0], PI / 2), c[11] + [0, 0, d[11] * .5 + .004]), 'green', None, 1.5); k.add(guard([c[9] + [0, 0, .010], c[9] + [0, .022 * s, .034], c[9] + [0, .062 * s, .044], c[9] + [0, .100 * s, .034]], geo.rrect(.010, .008, .003, 2), [1.2, 1., .7, .12]), 'gilt', 130)
        if s > 0: tp = tip
    y = np.linspace(-1, 1, 25); pth = np.c_[0 * y, y * tp[1], np.full(25, tp[2]) ]; k.add(geo.tube(pth, .0016, 6), 'string', 200, 1., child='bow_string'); k.add(geo.tube(np.c_[0 * y[:9], np.linspace(-.05, .05, 9), np.full(9, tp[2])], .0027, 7), 'cord', 60, 1., child='bow_string')
    k.add(wrap(-.062, .062, lambda T: .0155 + .003 * np.sin(T * PI) ** 2, 12, None, sq=(.95, 1.15)), 'grip', 320, 1.1); k.add(geo.rbox(.012, .010, .030, .004, 2, (1, 1, 2)).xf(t=(.012, .066, .010)), 'horn' if not t2 else 'gilt', 60)
    for s in (1, -1): k.add(ribs(.063 * s, .0165, .0035, .009, 20), 'bronze' if not t2 else 'engr', 80)


def arrow(k, t2):
    k.node('kael_arrow' + ('_t2' if t2 else '')); L = .76; k.add(geo.tube(np.c_[np.zeros(20), np.linspace(0, L - .035, 20), np.zeros(20)], .0042, 8), 'wood' if not t2 else 'dwood', 120, .8); fe = []
    for i in range(3):
        a = i * 2 * PI / 3 + PI / 2; y = np.linspace(.028, .165, 14); h = np.interp(y, [.028, .045, .10, .165], [.010, .020, .018, .001]); d = np.array([np.sin(a), 0, np.cos(a)]); sd = np.array([np.cos(a), 0, -np.sin(a)])
        for s in (1, -1): P = np.stack([np.c_[0 * y, y, 0 * y] + d * .003 + sd * s * .0010, np.c_[0 * y, y - .010, 0 * y] + d * (.004 + h[:, None])], 1); m = M(P.reshape(-1, 3), geo.grid(1, 13), np.stack([np.tile([0, .02], 14), np.repeat(y, 2)], 1)).tri(); nn = geo.vnormals(m).mean(0) @ sd * s; fe.append(m if nn > 0 else m.flip())
    k.add(geo.join(fe), 'feather' if not t2 else 'featherd', None, 1.2); k.add(geo.join([geo.tube(np.c_[np.sin(np.linspace(0, 40, 60)) * .0046, np.linspace(y0, y0 + .012, 60), np.cos(np.linspace(0, 40, 60)) * .0046], .0012, 4) for y0 in (.018, .166)]), 'cord' if not t2 else 'tcord', 120); y = np.linspace(L - .048, L + .032, 22)
    def sec(i, t): hw = np.interp(t, [0, .18, .26, .45, 1], [.0052, .0050, .0125, .0110, .0004]); th = np.interp(t, [0, .2, .28, 1], [.0052, .0050, .0036, .0004]); return crisp([(th, 0), (th * .35, hw * .8), (0, hw), (-th * .35, hw * .8), (-th, 0), (-th * .35, -hw * .8), (0, -hw), (th * .35, -hw * .8)], .2)
    k.add(loft(y, sec), 'steel' if not t2 else 'gilt', 150, 1.6)


def nblade(k, t2):
    k.node('nyra_blade' + ('_t2' if t2 else '')); L = .47 if not t2 else .51; y0 = .086; n = 54; y = np.linspace(y0, y0 + L, n); cz = lambda t: -.030 * np.sin(np.clip(t, 0, 1) * 2.2) * 1.0 + .055 * t ** 2.4
    def sec(i, t):
        w = np.interp(t, [0, .05, .16, .55, .78, .92, 1], [.021, .017, .016, .0205, .0195, .0125, .0004]) * (1.10 if t2 else 1); th = .0040 * np.interp(t, [0, .8, 1], [1, .7, .25]); fu = .35 * sstep(.62, .5, t) * sstep(.02, .08, t); p = [(th * .06, w), (th * .75, w * .30), (th, w * .18), (th * (1 - fu), 0), (th * (1 - fu), -w * .35), (th, -w * .52), (th, -w * .88), (th * .55, -w)]; p = np.array(p); return crisp(np.r_[p, (p * [-1, 1])[::-1]], .15)
    t = np.linspace(0, 1, n); bl = loft(y, sec, -cz(t))
    if t2: zc = -np.interp(bl.v[:, 1], y, cz(t)); q = bl.v[:, 2] - zc + .0085; bl.a['hem'] = np.where((q > 0) & (q < .0135), q, .5); bl.a['hems'] = bl.v[:, 1].copy()
    k.add(bl, 'etchd' if t2 else 'dsteel', 560, 1.4)
    if t2: s_ = np.linspace(0, 1, 16); k.add(loft(np.linspace(y0 + .075, y0 + .135, 16), lambda i, t_: crisp([(.0026 * (1 - t_ * .6), .010), (.0004, -.004 - .023 * (np.clip(t_ / .80, 0, 1) ** 1.7 if t_ < .80 else np.clip((1 - t_) / .20, 0, 1) ** 1.6)), (-.0026 * (1 - t_ * .6), .010)], .2), -np.interp(np.linspace(y0 + .075, y0 + .135, 16), y, cz(t)) - .010), 'etchd', 140, 1.3)
    mt = 'bronze' if not t2 else 'engr'; k.add(guard([[0, y0 - .012, -.034], [0, y0 - .003, -.022], [0, y0 - .004, 0], [0, y0 + .002, .028], [0, y0 + .022, .044]], geo.rrect(.020, .012, .004, 2), [.55, .9, 1.2, .85, .25]), mt, 240); k.add(geo.lathe(geo.round_profile([[.004, y0 - .018], [.016, y0 - .018], [.018, y0 - .010], [.015, y0 + .004], [.004, y0 + .006]], .002, 2), 20).xf(np.diag([.72, 1, 1.12])), mt, 130)
    k.add(wrap(-.072, y0 - .018, lambda T: .0125 + .002 * np.sin(T * PI) ** 2, 14, None, sq=(.85, 1.15)), 'gripd', 340, 1.1); a = np.arange(28) * 2 * PI / 28; k.add(geo.sweep(np.c_[0 * a, -.092 + np.cos(a) * .0165, np.sin(a) * .0165], geo.rrect(.009, .006, .0025, 2), X, True), mt, 260); k.add(ribs(-.073, .0115, .004, .009, 18), mt, 70)
    if t2: k.add(geo.lathe([[0, -.007], [.0045, -.005], [.0062, 0], [.0045, .005], [0, .007]], 12).xf(t=(0, -.092, 0)), 'crystal', 70, 1.5)
    q = geo.spline(np.array([[0, -.108, 0], [.006, -.125, .004], [.002, -.150, .012], [-.003, -.178, .010]]), 24); k.add(geo.rope(q, .0028, 3, .018, 5), 'cord' if not t2 else 'tcord', 170)


def nknife(k, t2):
    k.node('nyra_knife' + ('_t2' if t2 else '')); L = .155 if not t2 else .175; y0 = .046; y = np.linspace(y0, y0 + L, 30)
    def sec(i, t): w = np.interp(t, [0, .12, .38, .75, 1], [.0085, .0075, .0135 if not t2 else .0165, .0095, .0004]); th = .0032 * np.interp(t, [0, .8, 1], [1, .75, .2]); return crisp([(th, 0), (th * .06, w), (-th, 0), (-th * .06, -w)], .14)
    k.add(loft(y, sec), 'dsteel' if not t2 else 'steel', 200, 1.6); k.add(loft(np.linspace(-.046, y0 + .002, 14), lambda i, t: crisp(geo.rrect(.0075, np.interp(t, [0, .5, 1], [.012, .015, .017]), .002, 1), .2)), 'dsteel' if not t2 else 'gilt', 100); k.add(wrap(-.038, y0 - .008, .0082, 12, None, sq=(.72, 1.1)), 'cord' if not t2 else 'tcord', 220, 1.2)
    a = np.arange(24) * 2 * PI / 24; k.add(geo.sweep(np.c_[0 * a, -.057 + np.cos(a) * .0125, np.sin(a) * .0125], geo.rrect(.007, .0048, .002, 2), X, True), 'bronze' if not t2 else 'gilt', 180); k.add(geo.rbox(.012, .008, .030, .0028, 2, (1, 1, 2)).xf(t=(0, y0 - .002, 0)), 'bronze' if not t2 else 'gilt', 90)


def hammer(k, t2):
    k.node('bram_hammer' + ('_t2' if t2 else '')); hy = .72; y = np.linspace(-.24, .80, 40); r = np.interp(y, [-.24, -.20, 0, .3, .65, .8], [.0205, .0180, .0190, .0175, .0185, .0175]); k.add(geo.tube(np.c_[0 * y, y, 0 * y], 1., 14, scale=np.c_[r * .92, r * 1.10]), 'wood' if not t2 else 'dwood', 260)
    k.add(wrap(-.155, .150, lambda T: .0238 + .0012 * np.sin(T * PI) ** 2, 22, None, sq=(.93, 1.10)), 'grip', 520, 1.1); mt, st = ('bronze', 'hsteel') if not t2 else ('gilt', 'hrune'); k.add(geo.join([ribs(q, .0215, .0055, .012, 22) for q in (-.160, .156)]), mt, 160)
    k.add(geo.lathe(geo.round_profile([[0, -.275], [.010, -.274], [.024, -.258], [.026, -.240], [.0205, -.222], [.0205, -.205], [.018, -.203]], .003, 2), 22), mt, 180)
    def face(z0, z1, a0, a1, bev, n=10, tw=1.): zz = np.linspace(z0, z1, n); m = loft(zz, lambda i, t: oct_(a0 + (a1 - a0) * t, a0 * tw + (a1 * tw - a0 * tw) * t, bev)); return m.xf(np.stack([X, Z, -Y], 1), (0, hy, 0))
    def oct_(w, h, b): p = [(w, h - b), (w - b, h), (-w + b, h), (-w, h - b), (-w, -h + b), (-w + b, -h), (w - b, -h), (w, -h + b)]; return crisp(p, .10)
    # head: flared faces around a waisted, engraved block; every open sleeve carries border ornament along its hems
    def sleeve(z0, z1, f, n=26, bev=.016, off=0.):
        zz = np.linspace(z0, z1, n); S = [oct_(f((z - z0) / (z1 - z0)) + off, f((z - z0) / (z1 - z0)) * 1.06 + off, bev) for z in zz]; kk = len(S[0]); P = np.zeros((n, kk + 1, 3))
        for i, s in enumerate(S): q = np.r_[s, s[:1]]; P[i] = np.c_[q[:, 0], hy + q[:, 1], np.full(kk + 1, zz[i])]
        rr = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[0], axis=0), axis=1))]; U, V = np.meshgrid(rr, zz); m = M(P.reshape(-1, 3), geo.grid(kk, n - 1), np.stack([U.ravel(), V.ravel()], 1)).tri(); N = geo.vnormals(m); m = m if (N * (m.v - [0, hy, 0]) * [1, 1, 0]).sum() > 0 else m.flip(); return geo.shell(geo.hem(m), .006, .012)
    big = 1.0 if not t2 else 1.10; k.add(sleeve(.020, .118 * big, lambda t: .050 * big + .010 * t ** 2), st, 460); k.add(sleeve(-.092 * big, -.020, lambda t: .046 * big + .006 * (1 - t) ** 2), st, 420)
    k.add(face(.112 * big, .150 * big, .064 * big, .067 * big, .018, 8, 1.06), 'iron', 160); cap = loft(np.linspace(.150 * big, .164 * big, 6), lambda i, t: oct_(.067 * big - .012 * t ** 2, (.067 * big - .012 * t ** 2) * 1.06, .018)).xf(np.stack([X, Z, -Y], 1), (0, hy, 0)); k.add(cap, 'steel', 120)
    k.add(geo.rbox(.112 * big, .128 * big, .054, .010, 2, (3, 3, 2)).xf(t=(0, hy, 0)), mt, 260)
    if not t2: k.add(loft(np.linspace(0, .135, 22), lambda i, t: crisp([(.030 * (1 - t) ** .9 + .003, .036 * (1 - t) ** .8 + .003), (-.030 * (1 - t) ** .9 - .003, .036 * (1 - t) ** .8 + .003), (-.030 * (1 - t) ** .9 - .003, -.036 * (1 - t) ** .8 - .003), (.030 * (1 - t) ** .9 + .003, -.036 * (1 - t) ** .8 - .003)], .15)).xf(np.stack([X, -Z, Y], 1), (0, hy, -.088)), 'iron', 200)
    else:
        for sy in (.026, -.026): k.add(loft(np.linspace(0, .150, 22), lambda i, t: crisp([(.022 * (1 - t) + .002, .020 * (1 - t) + .002), (-.022 * (1 - t) - .002, .020 * (1 - t) + .002), (-.022 * (1 - t) - .002, -.020 * (1 - t) - .002), (.022 * (1 - t) + .002, -.020 * (1 - t) - .002)], .15), .030 * np.linspace(0, 1, 22) ** 2 * np.sign(sy)).xf(np.stack([X, -Z, Y], 1), (0, hy + sy, -.094)), 'steel', 170)
        for s in (1, -1): k.add(geo.lathe(geo.round_profile([[0, -.004], [.027, -.003], [.030, .003], [.025, .008], [.021, .006]], .001, 1), 24).xf(R.axis_rot([0, 0, 1], -PI / 2 * s), (.061 * s, hy, 0)), 'gilt', 160); k.add(geo.lathe([[.0215, .004], [.019, .011], [.011, .016], [0, .018]], 16).xf(R.axis_rot([0, 0, 1], -PI / 2 * s), (.061 * s, hy, 0)), 'amber', 80, 1.4)
    k.add(geo.lathe(geo.round_profile([[.018, hy - .120], [.028, hy - .118], [.029, hy - .085], [.036, hy - .066], [.034, hy - .058], [.018, hy - .056]], .002, 2), 24), mt, 200); k.add(geo.lathe(geo.round_profile([[.016, hy + .062], [.030, hy + .062], [.030, hy + .072], [.018, hy + .084], [.012, hy + .105], [0, hy + .112]], .003, 2), 22), mt, 160)
    for s in (1, -1): q = np.c_[np.full(20, .019 * s), np.linspace(hy - .30, hy - .10, 20), np.zeros(20)]; k.add(geo.sweep(q, geo.rrect(.020, .005, .002, 1), np.array([s, 0, 0.]), scale=np.c_[np.interp(np.linspace(0, 1, 20), [0, .15, 1], [.2, .9, 1.]), np.ones(20)]), 'iron' if not t2 else 'gilt', 90); k.add(geo.join([wear.stud(.0045, .6, 8).xf(wear.frame_m(Y, X * s), (.0215 * s, y_, 0)) for y_ in (hy - .25, hy - .20, hy - .15)]), mt, 80)


def shield(k, t2):
    k.node('bram_shield' + ('_t2' if t2 else '')); Rr = .375 if not t2 else .39
    prof = lambda r: .050 + .085 * (1 - (r / Rr) ** 2)
    def disc(r0, r1, off, n=14, kk=96, amp=None): r = np.linspace(r0, r1, n); a = np.linspace(0, 2 * PI, kk + 1); A, Q = np.meshgrid(a, r); h = prof(Q) + off + (0 if amp is None else amp(A, Q)); P = np.stack([h, np.cos(A) * Q, np.sin(A) * Q], -1).reshape(-1, 3); m = M(P, geo.grid(kk, n - 1), np.stack([np.sin(A) * Q / Rr * .5 + .5, np.cos(A) * Q / Rr * .5 + .5], -1).reshape(-1, 2)).tri(); q = m.v[m.f]; m = M(m.v, m.f[np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1) > 1e-12], m.uv); return m if geo.vnormals(m)[:, 0].mean() > 0 else m.flip()
    f = disc(.0, Rr - .006, 0, 30, 120); f.a['uv0'] = f.uv[:, 0]; k.add(f, 'shield' if not t2 else 'sface', 700, 1.0); bk = disc(0., Rr - .010, -.012, 8, 64).flip(); bk.uv = bk.uv * .7; k.add(bk, 'dwood', 220, .55)
    def band(r0, r1, th, off=.0, seg=10, kk=120):  # raised metal ring with hems
        m = disc(r0, r1, off, seg, kk); a = np.arctan2(m.v[:, 2], m.v[:, 1]); m.uv = np.stack([(a % (2 * PI)) * (r0 + r1) / 2, np.hypot(m.v[:, 1], m.v[:, 2])], 1); m = disc(r0, r1, off, seg, kk); rr = np.hypot(m.v[:, 1], m.v[:, 2]); aa = np.repeat(np.linspace(0, 2 * PI, kk + 1)[None], seg, 0).ravel(); m.uv = np.stack([aa * (r0 + r1) / 2, rr], 1); return geo.shell(geo.hem(m), th, .012)
    mt = 'rim' if not t2 else 'engr'; k.add(band(Rr - .058, Rr + .002, .008, .008), mt, 1000); lip = np.arange(120) * 2 * PI / 120; k.add(geo.sweep(np.c_[np.full(120, prof(Rr)) + .000, np.cos(lip) * (Rr + .002), np.sin(lip) * (Rr + .002)], geo.rrect(.017, .026, .007, 2), X, True), 'bronze' if not t2 else 'gilt', 620)
    k.add(band(.108, .150, .007, .007, 8, 90), 'bronze' if not t2 else 'engr', 520); boss = geo.lathe(geo.round_profile([[.112, .000], [.112, .010], [.098, .016], [.088, .034], [.066, .058], [.036, .072], [.012, .078], [0, .079]], .006, 3), 40).xf(np.stack([Z, X, Y], 1), (prof(.10) - .004, 0, 0)); k.add(boss, 'steel' if not t2 else 'hsteel', 620, 1.1)
    if not t2: k.add(geo.lathe(geo.round_profile([[.020, -.004], [.022, .002], [.014, .010], [.006, .022], [0, .026]], .002, 2), 16).xf(np.stack([Z, X, Y], 1), (prof(.10) + .070, 0, 0)), 'bronze', 90)
    nr = 6 if not t2 else 8; st = []
    for i in range(nr):
        a = (i + .5) * 2 * PI / nr; d = np.array([0, np.cos(a), np.sin(a)]); r = np.linspace(.140, Rr - .045, 26); p = d * r[:, None] + X * (prof(r)[:, None] + .003); N = nrm(np.gradient(p, axis=0)); N = nrm(np.cross(np.cross(N, X), N)); wd = np.interp(r, [r[0], r.mean(), r[-1]], [1., .62, 1.]) if not t2 else np.interp(r, [r[0], r[4], r[-1]], [.7, 1.2, .25]); k.add(geo.sweep(p, geo.rrect(.030, .010, .003, 2), N * np.sign(N[:, :1] + 1e-9), scale=np.c_[wd, np.ones(26)]), 'bronze' if not t2 else 'gilt', 130)
        for r_ in (.158, Rr - .066): st.append(wear.stud(.0075, .7, 10).xf(np.stack([d, np.cross(X, d), X], 1), d * r_ + X * (prof(r_) + .0095)))
    k.add(geo.join(st), 'steel', 360 if not t2 else 420)
    # back: grip bar, forearm strap, brackets
    k.add(wrap(-.062, .062, .0145, 11, None, sq=(1., 1.05)), 'grip', 260)
    for s in (1, -1): p = geo.spline(np.array([[0, .060 * s, 0], [0, .082 * s, 0], [.018, .100 * s, 0], [prof(.10) - .010, .104 * s, 0]]), 16); k.add(geo.tube(p, .0085, 9), 'iron', 110); k.add(geo.rbox(.007, .055, .040, .003, 1, (1, 2, 2)).xf(t=(prof(.10) - .013, .108 * s, 0)), 'iron', 50)
    a = np.linspace(-PI * .5, PI * .5, 24); p = np.c_[prof(.18) - .012 - np.cos(a) * .118, np.sin(a) * .085, np.full(24, -.175)]; k.add(geo.sweep(p, geo.rrect(.055, .006, .002, 2), nrm(np.c_[-np.cos(a), np.sin(a), 0 * a])), 'leather', 160)


def staff(k, t2):
    k.node('elara_staff' + ('_t2' if t2 else '')); y = np.linspace(-.90, .70, 110); t = np.linspace(0, 1, 110); a = y * 5.; off = .006 * np.sin(y * 4.1) * [[1], [0]] if False else 0; c = np.c_[.0055 * np.sin(y * 7.3), y, .0055 * np.cos(y * 6.1) - .004]; c[:, [0, 2]] *= (1 - np.exp(-(y / .16) ** 2))[:, None]; r = np.interp(t, [0, .08, .45, .6, .92, 1], [.0125, .0145, .0155, .0150, .0170, .0210]) if True else 0
    wd = geo.tube(c, 1., 18, scale=r[:, None]); ang = np.arctan2(wd.v[:, 0] - np.interp(wd.v[:, 1], y, c[:, 0]), wd.v[:, 2] - np.interp(wd.v[:, 1], y, c[:, 2])); N = geo.vnormals(wd); wd.v = wd.v + N * ((np.cos(ang * 3 + wd.v[:, 1] * 16) * .0016 + noise3(wd.v * [1, .25, 1], 60, 3) * .0018) * (np.abs(wd.v[:, 1]) > .09))[:, None]; k.add(wd, 'ash' if not t2 else 'dwood', 1000)
    mt = 'blue' if not t2 else 'silver'; k.add(wrap(-.105, .105, .0168, 18, None), 'gripd', 460, 1.1); k.add(geo.join([ribs(q, .0165, .004, .009, 20) for q in (-.108, .108)]), mt, 140); k.add(geo.lathe(geo.round_profile([[0, -.955], [.005, -.950], [.0115, -.915], [.0165, -.905], [.0165, -.865], [.0190, -.858], [.0165, -.850], [.0135, -.848]], .002, 2), 20), mt, 200)
    for y_ in (-.45, .34): i = np.argmin(np.abs(y - y_)); k.add(geo.lathe(geo.round_profile([[.013, -.020], [.0185, -.020], [.0205, -.014], [.0180, -.008], [.0180, .008], [.0205, .014], [.0185, .020], [.013, .020]], .002, 1), 20).xf(t=c[i]), mt, 140)
    top = c[-1]; hy = .815; k.add(geo.lathe(geo.round_profile([[.018, -.055], [.0245, -.052], [.0215, -.030], [.0250, -.010], [.034, .012], [.030, .020], [.014, .022]], .003, 2), 24).xf(t=top), mt, 260)
    # crescent arms cradling the crystal
    for s in (1, -1):
        p = [[0, .705, .012 * s], [0, .735, .055 * s], [0, .800, .086 * s], [0, .880, .078 * s], [0, .945, .036 * s]] if not t2 else [[0, .700, .012 * s], [0, .725, .066 * s], [0, .800, .108 * s], [0, .905, .098 * s], [0, .990, .040 * s], [0, 1.010, .010 * s]]; k.add(guard(p, geo.rrect(.017, .012, .004, 2), [1.25, 1.15, 1.1, .8, .12]), mt, 280); q = np.array(p) * [1, 1, .78] + [0, .012, 0]; k.add(guard(q[1:-1], geo.rrect(.005, .005, .002, 1), [.4, 1., 1., .3]), 'brass' if not t2 else 'gilt', 90)
        if t2: k.add(guard([[.010 * s, .705, 0], [.050 * s, .740, 0], [.062 * s, .800, 0], [.040 * s, .862, 0]], geo.rrect(.013, .010, .003, 2), [1.2, 1., .7, .12], (0, 0, 1.)), mt, 170)
    if not t2: k.add(crystal(.135, .027, 6, 4, .752), 'crystal', None, 1.6); k.add(geo.join([crystal(.055, .012, 5, 7 + i, 0).xf(R.axis_rot([np.cos(i * 2.1), 0, np.sin(i * 2.1)], .5), (np.sin(i * 2.1) * .016, .745, np.cos(i * 2.1) * .016)) for i in range(3)]), 'crystal', None, 1.4)
    else:
        k.add(crystal(.185, .036, 7, 12, .755), 'crystal', None, 1.6); k.add(geo.join([crystal(.070, .013, 5, 20 + i, 0).xf(R.axis_rot([np.cos(i * 1.57), 0, np.sin(i * 1.57)], .55), (np.sin(i * 1.57) * .020, .742, np.cos(i * 1.57) * .020)) for i in range(4)]), 'crystal', None, 1.4)
        k.add(geo.join([crystal(.034, .008, 5, 40 + i, -.017).xf(R.axis_rot([1, 0, .4], .3 * i), (np.cos(i * 2.1) * .020, .985 + i * .022, np.sin(i * 2.1) * .020)) for i in range(3)]), 'crystal', None, 1.5); g = geo.lathe(geo.round_profile([[.0175, -.055], [.0225, -.050], [.0225, .050], [.0175, .055]], .002, 1), 24); g.a['hem'] = np.where(np.abs(g.v[:, 1]) < .040, (g.v[:, 1] + .040) * .162, .5); g.a['hems'] = np.arctan2(g.v[:, 0], g.v[:, 2]) * .0225; k.add(g.xf(t=c[np.argmin(np.abs(y - .58))]), 'silver', 160)
    # cloth ribbons with charms below the head
    for i, (a_, L_) in enumerate(((.6, .17), (2.4, .22), (4.6, .15))): d = np.array([np.sin(a_), 0, np.cos(a_)]); s_ = np.linspace(0, 1, 16); q = top + [0, -.030, 0] + d * (.024 + .012 * np.sin(s_ * 3)[:, None]) + np.c_[0 * s_, -s_ * L_, 0 * s_] + np.cross(d, Y) * (np.sin(s_ * 6 + i) * .008 * s_)[:, None]; k.add(geo.sweep(q, geo.rrect(.013, .0022, .0008, 1), np.tile(d, (16, 1)), scale=np.c_[np.interp(s_, [0, .2, 1], [.5, 1, 1.25]), np.ones(16)]), 'tcord', 80, .9)


def lantern(k, small):
    k.node('lantern' + ('_compact' if small else '')); q = .78 if small else 1.; ns = 4 if small else 6; H0, H1 = -.070, -.250; Rr = .056 if not small else .052
    def b(m): return m.xf(k=q) if small else m
    a = np.arange(40) * 2 * PI / 40; k.add(b(geo.sweep(np.c_[np.sin(a) * .026, -.022 + np.cos(a) * .026, 0 * a], geo.circle(.0036, 9), Z, True)), 'brass', 380); k.add(b(wear.ring(.0095, .0026, 18).xf(RY, (0, -.053, 0))), 'brass', 150)
    # bail arms from the top ring to the shoulders
    for s in (1, -1): k.add(b(geo.tube(geo.spline(np.array([[0, -.052, 0], [.020 * s, -.056, 0], [.046 * s, -.074, 0], [.0635 * s, -.105, 0], [.0635 * s, -.118, 0]]), 24), .0028, 8)), 'brass', 130)
    cap = geo.lathe(geo.round_profile([[.022, -.100], [Rr + .012, -.108], [Rr + .015, -.102], [Rr + .010, -.095], [.044, -.088], [.034, -.074], [.030, -.070], [.033, -.066], [.030, -.062], [.014, -.056], [.008, -.050], [0, -.049]], .003, 3), 40 if not small else 32); ang = np.arctan2(cap.v[:, 0], cap.v[:, 2]); cap = geo.offset(cap, .0022 * np.abs(np.cos(ang * ns)) ** .6 * sstep(-.098, -.088, cap.v[:, 1]) * sstep(-.070, -.076, cap.v[:, 1])); k.add(b(cap), 'brass', 760)
    vent = geo.join([geo.rbox(.007, .010, .004, .0015, 1, (1, 1, 1)).xf(R.axis_rot([0, 1, 0], i * 2 * PI / 10), np.array([np.sin(i * 2 * PI / 10), 0, np.cos(i * 2 * PI / 10)]) * .0385 + [0, -.081, 0]) for i in range(10)]); k.add(b(vent), 'horn', 120)
    k.add(b(geo.lathe(geo.round_profile([[0, -.262], [Rr - .012, -.262], [Rr + .008, -.258], [Rr + .012, -.248], [Rr + .010, -.238], [Rr + .002, -.232], [Rr - .006, -.226], [.020, -.224]], .003, 3), 40 if not small else 32)), 'brass', 620); k.add(b(geo.lathe(geo.round_profile([[.017, -.226], [.017, -.214], [.011, -.208], [.0085, -.200], [.0050, -.198], [0, -.198]], .002, 2), 20)), 'bronze', 160)
    for i in range(ns):  # cage ribs with a scrolled brace
        th = (i + .5) * 2 * PI / ns; d = np.array([np.sin(th), 0, np.cos(th)]); sd = np.array([np.cos(th), 0, -np.sin(th)]); y = np.linspace(-.234, -.104, 22); rr = Rr + .003 + .0055 * np.sin((y + .234) / .130 * PI); k.add(b(geo.sweep(d * rr[:, None] + Y * y[:, None], geo.rrect(.0062, .0048, .0016, 2), np.tile(d, (22, 1)))), 'brass', 110)
        if not small:
            for s in (1, -1): t = np.linspace(0, 1, 26); r_ = .013 * (1 - t) ** .8 + .002; an = t * 1.6 * 2 * PI; f = d * (Rr + .004) + sd * (s * (.0145 + -np.cos(an) * r_))[:, None] + Y * (-.120 - np.sin(an) * r_)[:, None]; k.add(b(geo.tube(f, .0015, 6, scale=np.linspace(1.2, .7, 26))), 'brass', 110)
    for y_ in ((-.170,) if small else (-.142, -.200)): rr = Rr + .003 + .0055 * np.sin((y_ + .234) / .130 * PI); k.add(b(geo.lathe(geo.round_profile([[rr - .001, y_ - .0025], [rr + .0022, y_ - .0025], [rr + .0022, y_ + .0025], [rr - .001, y_ + .0025]], .0008, 1), 36)), 'brass', 220)
    # flame (own child node, unlit look through emission) and glass (own material, added at export)
    y = np.linspace(0, 1, 22); r_ = .0150 * np.sin(np.clip(y, 0, 1) ** .62 * PI) ** .9 * (1 - y * .25) + .0004; fl = geo.lathe(np.c_[r_, -.199 + y * .062], 18); fl.v[:, 0] += .003 * np.sin((fl.v[:, 1] + .199) * 60); fl.a['core'] = 1 - np.clip((fl.v[:, 1] + .199) / .062, 0, 1); k.add(b(fl), 'flame', 260, .8, child='flame'); gl = geo.lathe(np.c_[[Rr - .006, Rr - .001, Rr + .0005, Rr - .001, Rr - .006], [-.232, -.205, -.167, -.128, -.104]], 24 if not small else 20); k.glass.append((k.items and ('lantern' + ('_compact' if small else '')), b(gl)))


def build(flat=False, out=None, sizes=(2048, 2048), war=False, loot=None):
    k = Kit(); k.glass = []
    if war: import wargear; wargear.fill(k); names = list(k.items); sets = {'wargear': names}
    elif loot: import spoils; spoils.fill(k, loot); names = list(k.items); sets = {'spoils_' + loot: names}
    else:
        for t2 in (False, True): [f(k, t2) for f in (sword, bow, arrow, nblade, nknife, hammer, shield, staff)]
        lantern(k, False); lantern(k, True); names = list(k.items); sets = {'gear': [n for n in names if not n.endswith('_t2')], 'gear_t2': [n for n in names if n.endswith('_t2')]}
    objs = []; roots = {}
    for n in names: e = bpy.data.objects.new(n, None); bpy.context.scene.collection.objects.link(e); roots[n] = e; objs.append(e)
    cnt = {n: 0 for n in names}
    for (sn, ns), size in zip(sets.items(), sizes):
        parts, info = [], []
        for i, n in enumerate(ns):
            for j, (hi, mt, tr, kw) in enumerate(k.items[n]):
                kw = dict(kw); ch = kw.pop('child', None); off = np.array([i * 3., 3., 0]); h = hi.copy()
                if mt.name.startswith(('g_shield', 'g_sface')): pass
                h.v = h.v + off; p = bake.Part(f'{n}.{j}', h, mt, tr if tr else len(h.f), ext=.004, **kw); parts.append(p); info.append((n, ch, off)); cnt[n] += len(p.lo.f)
        if flat:
            for p, (n, ch, off) in zip(parts, info):
                l = p.lo.copy(); l.v = l.v - off; o = geo.to_object(l, p.name.replace('.', '_'), attrs=False); mt = bpy.data.materials.get('flat_' + p.mat.name)
                if not mt: mt = bpy.data.materials.new('flat_' + p.mat.name); pr = next(x for x in mt.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); nm = p.mat.name.split('.')[0]; q = FLAT.get(nm, FLAT.get({'g_etch': 'g_steel', 'g_etchd': 'g_dsteel', 'g_hsteel': 'g_steel', 'g_hrune': 'g_steel', 'g_engr': 'g_brass', 'g_rim': 'g_bronze', 'g_sface': 'g_steel', 'g_gripd': 'g_grip', 'g_dwood': 'g_wood', 'g_green': 'g_crystal'}.get(nm, 'g_leather'))); pr.inputs['Base Color'].default_value = tuple(q[0]) + (1,); pr.inputs['Roughness'].default_value = q[1]; pr.inputs['Metallic'].default_value = q[2]; mt.use_backface_culling = True
                o.data.materials.append(mt); o.parent = roots[n]; objs.append(o)
            continue
        t = bake.bake_set(parts, size, name=sn, ao_samples=32, ao_dist=.12); c = bake.composite(t, np.zeros(3) + 100, 100., light=0., ao_col=(.36, .28, .25)); d = f'{bake.WORK}/tex'; os.makedirs(d, exist_ok=True); tex = {}
        for q in ('color', 'normal', 'orm', 'emit'):
            if c.get(q) is None: continue
            a = c[q]; a = bake.lin2srgb(a) if q in ('color', 'emit') else a; a = bake.sharpen(a) if q == 'color' else a; tex[q] = bake.save_png(f'{d}/{sn}_{q}.png', bake.dilate(a, t['mask']) if q != 'normal' else a)
        mt = bake.material(sn, tex); grp = {}
        for p, (n, ch, off) in zip(parts, info): p.lo_ob.data.transform(__import__('mathutils').Matrix.Translation(-R.to_bl(off).astype(float))); grp.setdefault((n, ch), []).append(p.lo_ob)
        for (n, ch), obs in grp.items():
            bpy.ops.object.select_all(action='DESELECT')
            for o in obs: o.data.materials.clear(); o.data.materials.append(mt); o.select_set(True)
            bpy.context.view_layer.objects.active = obs[0]
            if len(obs) > 1: bpy.ops.object.join()
            o = bpy.context.view_layer.objects.active; o.name = f'{n}_{ch}' if ch else n + '_mesh'; o.data.name = o.name; o.parent = roots[n]; objs.append(o)
    g = bpy.data.materials.new('lantern_glass'); pr = next(x for x in g.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); pr.inputs['Base Color'].default_value = (1., .78, .48, 1); pr.inputs['Roughness'].default_value = .06; pr.inputs['Alpha'].default_value = .16; g.surface_render_method = 'BLENDED' if hasattr(g, 'surface_render_method') else None; g.use_backface_culling = False
    for n, m in k.glass: o = geo.to_object(m, n + '_glass', attrs=False); o.data.materials.append(g); o.parent = roots[n]; objs.append(o); cnt[n] += len(m.tri().f)
    for n in names: print(f'  {n:22s} {cnt[n]:6d} tris')
    blk.export(out, objs, 'PNG')
    if not flat: bake.webp(out, dict(color=88, normal=88, orm=80, emit=85))
    bake.log(f'{out}: {sum(cnt.values())} tris, {os.path.getsize(out) / 1e6:.2f} MB')
