"""Weapons of the warband women, in the same frame as the heroes' gear: grip at the origin, handle +Y, cutting edge +Z, flat side and shield face +X."""
import numpy as np
import geo, mats, rig as R, wear, warband, orn
from geo import M, sstep, nrm
from wear import PI, noise3
from gear import loft, crisp, blade_sec, wrap, ribs, guard, X, Y, Z


def rough(m, amp, scale=40, seed=0): m = m.tri(); return geo.offset(m, noise3(m.v, scale, seed) * amp)


def haft(k, y0, y1, r, mat='ash', bend=.0, n=44, tris=260, seed=1, sq=1.15):
    """Knotty wooden haft."""
    y = np.linspace(y0, y1, n); t = np.linspace(0, 1, n); c = np.c_[0 * y, y, bend * np.sin(t * PI)]; rr = r * (1 + .06 * np.sin(y * 21) + .05 * np.sin(y * 47 + 1)) * np.interp(t, [0, .04, .1, .9, 1], [1.12, 1.15, 1., 1.02, .96]); g = geo.tube(c, 1., 14, scale=np.c_[rr, rr * sq]); k.add(rough(g, r * .07, 60, seed), mat, tris); return lambda yy: np.interp(yy, y, c[:, 2])


def feathers(k, at, mats_, L=.13):
    """A bunch of feathers on a cord: at = (point, direction) list."""
    for i, (p, d, l, mt) in enumerate(at): g = warband.feather(l, .026, .016 * (-1) ** i, i + 3).xf(R.frame(nrm(np.array(d, float)), z=[1., .2, 0]), p); k.add(g, mt, None, 1.)


def stave(k, H, w, d, mat, curve, n=70, tris=520):
    """Both limbs of a bow as one stave: curve(t) -> (y, z), t 0..1 from grip to tip."""
    for s in (1, -1):
        t = np.linspace(0, 1, n); q = np.array([curve(x) for x in t]); c = np.c_[0 * t, q[:, 0] * s, q[:, 1]]; N = np.tile([0, 0, 1.], (n, 1)); W = w * np.interp(t, [0, .1, .45, .85, 1], [.75, 1., .92, .55, .35]); D = d * np.interp(t, [0, .1, .5, .9, 1], [1.5, 1., .80, .55, .45]); k.add(rough(geo.sweep(c, geo.rrect(1., 1., .32, 3), N, scale=np.c_[W, D]), .0012, 55, 4 + s), mat, tris)
    return c, W, D


def string(k, y, z): u = np.linspace(-1, 1, 25); k.add(geo.tube(np.c_[0 * u, u * y, np.full(25, z)], .0018, 6), 'string', 200, 1., child='bow_string')


def thorn_bow(k):
    """Crooked recurve of thorn wood with thorns left on, twine and hanging feathers."""
    k.node('thorn_bow'); H = .56; cv = lambda t: (.05 + (H - .05) * t, .030 * np.sin(t * PI * .9) - .105 * t ** 2.2 + .030 * sstep(.86, 1, t)); c, W, D = stave(k, H, .027, .016, 'ash', cv, tris=420); rg = np.random.default_rng(2); th = []
    for s in (1, -1):
        for t in (.20, .34, .50, .63, .76, .88): y, z = cv(t); d = nrm(np.array([rg.uniform(-.7, .7), s * .55, 1.])); th.append(geo.tube(np.array([[0, y * s, z], [0, y * s, z] + d * .020, [0, y * s, z] + d * .036 + [0, .004 * s, 0]]), .0062, 7, scale=np.array([1.2, .7, .08])[:, None]))
        for t in (.14, .46, .80): y, z = cv(t); a = np.linspace(0, 5 * 2 * PI, 60); k.add(geo.tube(np.c_[np.cos(a) * W[int(t * 69)] * .62, y * s + np.linspace(-.012, .012, 60), z + np.sin(a) * D[int(t * 69)] * .78], .0020, 5), 'feather' if False else 'string', 200)
    k.add(geo.join(th), 'horn', 420); y, z = cv(.985); string(k, y, z); k.add(wrap(-.055, .055, .0150, 11, None, sq=(.95, 1.15)), 'grip', 280, 1.1); y, z = cv(.90); feathers(k, [([0, y, z], [.35, -1, .25], .12, 'redf'), ([0, y, z], [-.25, -1, .40], .145, 'feather'), ([0, y, z], [.05, -1, .05], .10, 'redf'), ([0, -y, z], [.25, -1, .25], .11, 'feather'), ([0, -y, z], [-.3, -1, .1], .09, 'redf')], None)


def dart(k, name, L, r, head, fmat, hm='iron', fl=.13, fh=.018):
    """Arrow along +Y, nock at the origin."""
    k.node(name); k.add(geo.tube(np.c_[np.zeros(20), np.linspace(0, L - .03, 20), np.zeros(20)], r, 8), 'ash', 120, .8); fe = []
    for i in range(3):
        a = i * 2 * PI / 3 + PI / 2; y = np.linspace(.024, .024 + fl, 14); h = np.interp(y, [y[0], y[0] + fl * .15, y[0] + fl * .55, y[-1]], [.6, 1., .95, .05]) * fh * (1 - .25 * (np.arange(14) % 4 == 2)); d = np.array([np.sin(a), 0, np.cos(a)]); sd = np.array([np.cos(a), 0, -np.sin(a)])
        for s in (1, -1): P = np.stack([np.c_[0 * y, y, 0 * y] + d * r * .7 + sd * s * .0010, np.c_[0 * y, y - .012, 0 * y] + d * (r + h[:, None])], 1); m = M(P.reshape(-1, 3), geo.grid(1, 13), np.stack([np.tile([0, .02], 14), np.repeat(y, 2)], 1)).tri(); nn = geo.vnormals(m).mean(0) @ sd * s; fe.append(m if nn > 0 else m.flip())
    k.add(geo.join(fe), fmat, None, 1.2); a = np.linspace(0, 40, 60); k.add(geo.join([geo.tube(np.c_[np.sin(a) * r * 1.1, np.linspace(y0, y0 + .012, 60), np.cos(a) * r * 1.1], .0012, 4) for y0 in (.014, .026 + fl)]), 'string', 120); hw, hl, th = head; y = np.linspace(L - .05, L - .05 + hl, 24)
    def sec(i, t): w = np.interp(t, [0, .16, .22, .5, 1], [r * 1.25, r * 1.2, hw, hw * .78, .0004]); q = np.interp(t, [0, .18, .28, 1], [r * 1.25, r * 1.2, th, .0004]); return crisp([(q, 0), (q * .35, w * .8), (0, w), (-q * .35, w * .8), (-q, 0), (-q * .35, -w * .8), (0, -w), (q * .35, -w * .8)], .2)
    k.add(loft(y, sec), hm, 170, 1.6)


def cleaver(k):
    """Butcher's cleaver, nicked along the edge, hole in the corner."""
    k.node('pot_cleaver'); y0, L = .085, .27; yy = np.linspace(y0, y0 + L, 60); rg = np.random.default_rng(3); nick = np.zeros(60)
    for c, d in ((14, .010), (27, .006), (41, .013), (50, .005)): nick += d * np.exp(-((np.arange(60) - c) / 1.5) ** 2)
    def sec(i, t): e = np.interp(t, [0, .05, .25, .8, .97, 1], [.030, .055, .066, .078, .080, .070]) - nick[i]; b = np.interp(t, [0, .1, .9, 1], [.020, .024, .018, .008]); th = .0052; return crisp([(.0004, e), (th, e - .030), (th, -b + .004), (th * .6, -b), (-th * .6, -b), (-th, -b + .004), (-th, e - .030), (-.0004, e)], .12)
    k.add(rough(loft(yy, sec), .0008, 70, 5), 'iron', 420, 1.3); a = np.arange(24) * 2 * PI / 24
    for s in (1, -1): k.add(geo.lathe([[0, 0], [.0105, 0], [.0125, .0016], [.0140, 0]], 18).xf(R.axis_rot([0, 0, 1], -PI / 2 * s), (.0052 * s, y0 + L - .030, .044)), 'horn', 60)
    k.add(geo.rbox(.0125, .060, .034, .003, 2, (1, 2, 2)).xf(t=(0, y0 + .006, .004)), 'iron', 120); haft(k, -.085, .070, .0155, 'ash', tris=170, seed=6, sq=1.25); k.add(wrap(-.060, .045, .0198, 10, None, sq=(.92, 1.16)), 'leather', 260, 1.1); k.add(geo.join([ribs(-.082, .0160, .003, .012, 18)]), 'iron', 90)


def lid(k):
    """Pot lid as a shield: shallow dented dome, rolled rim, its own knob as the boss."""
    k.node('pot_lid'); Rr = .235; prof = lambda r: .030 + .040 * (1 - (r / Rr) ** 2) + .012 * sstep(.175, .165, r); rr = np.linspace(0, Rr, 40); a = np.linspace(0, 2 * PI, 97); A, Q = np.meshgrid(a, rr); P = np.stack([prof(Q), np.cos(A) * Q, np.sin(A) * Q], -1).reshape(-1, 3); m = M(P, geo.grid(96, 39), np.stack([P[:, 2], P[:, 1]], 1)).tri(); q = m.v[m.f]; m = M(m.v, m.f[np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1) > 1e-12], m.uv); m = m if geo.vnormals(m)[:, 0].mean() > 0 else m.flip(); d = 0 * m.v[:, 0]
    for c, r, h in (([.05, .09, .10], .055, .016), ([.06, -.12, -.05], .045, .013), ([.06, .03, -.14], .038, .010), ([.06, -.05, .13], .030, .008)): d += h * np.exp(-(np.linalg.norm(m.v - c, axis=1) / r) ** 2 * 1.5)
    m.v[:, 0] -= d; k.add(geo.shell(geo.hem(m), .005, None), 'iron', 1000, 1.); t = np.arange(96) * 2 * PI / 96; k.add(geo.sweep(np.c_[np.full(96, prof(Rr)), np.cos(t) * Rr, np.sin(t) * Rr], geo.circle(.0075, 8), X, True), 'iron', 420); k.add(geo.lathe(geo.round_profile([[.030, -.004], [.030, .004], [.014, .010], [.012, .022], [.024, .030], [.027, .042], [.018, .052], [0, .054]], .003, 3), 22).xf(np.stack([Z, X, Y], 1), (prof(.0) - .001, 0, 0)), 'bronze', 260)
    k.add(wrap(-.055, .055, .0140, 9, None, sq=(1., 1.05)), 'grip', 220)
    for s in (1, -1): p = geo.spline(np.array([[0, .052 * s, 0], [.004, .072 * s, 0], [.022, .086 * s, 0], [prof(.10) - .012, .092 * s, 0]]), 14); k.add(geo.tube(p, .0075, 8), 'iron', 90)
    a = np.linspace(-PI * .5, PI * .5, 20); p = np.c_[prof(.12) - .014 - np.cos(a) * .090, np.sin(a) * .070, np.full(20, -.120)]; k.add(geo.sweep(p, geo.rrect(.042, .006, .002, 2), nrm(np.c_[-np.cos(a), np.sin(a), 0 * a])), 'leather', 130)


def war_bow(k):
    """Longbow taller than a goblin: dark stave bound in iron, horn tips, bone grip plates."""
    k.node('war_bow'); H = .88; cv = lambda t: (.06 + (H - .06) * t, .016 * np.sin(t * PI * .7) - .165 * t ** 2.0); c, W, D = stave(k, H, .036, .024, 'dwood', cv, 80, 560)
    for s in (1, -1):
        for t, h, mt in ((.10, .030, 'iron'), (.34, .020, 'iron'), (.58, .020, 'iron'), (.80, .016, 'iron'), (.96, .050, 'horn')): i = np.linspace(max(t - h, 0), min(t + h, 1), 8); q = np.array([cv(x) for x in i]); k.add(geo.sweep(np.c_[0 * i, q[:, 0] * s, q[:, 1]], geo.rrect(1., 1., .32, 3), np.tile([0, 0, 1.], (8, 1)), scale=np.c_[np.interp(i, np.linspace(0, 1, 80), W) + .006, np.interp(i, np.linspace(0, 1, 80), D) + .007]), mt, 110)
        y, z = cv(.22); k.add(geo.lathe([[.0125, -.004], [.0105, .008], [.005, .026], [0, .036]], 9).xf(R.frame([0, .35 * s, 1.], x=X), (0, y * s, z + .008)), 'iron', 60)
    y, z = cv(.985); string(k, y, z); k.add(wrap(-.075, .075, .0185, 13, None, sq=(.95, 1.15)), 'gripd', 320, 1.1); y, z = cv(.90); feathers(k, [([0, y, z], [.3, -1, .25], .15, 'featherd'), ([0, y, z], [-.3, -1, .35], .18, 'featherd')], None); k.add(geo.join([geo.tube(np.array([[x, -y, z], [x * 2, -y - .05, z + .01], [x * 2.4, -y - .10, z + .008]]), .0062, 7, scale=np.array([.7, 1., .1])[:, None]) for x in (-.008, .006)]), 'bone', 80)


def war_knife(k):
    """Broad fighting knife, a hand and a half long."""
    k.node('war_knife'); L = .25; y0 = .065; y = np.linspace(y0, y0 + L, 40); z = np.interp(np.linspace(0, 1, 40), [0, .6, 1], [0, .002, .020])
    k.add(loft(y, lambda i, t: crisp(blade_sec(.021 * np.interp(t, [0, .1, .6, .85, 1], [.9, 1., 1.05, .75, .03]), .0042 * np.interp(t, [0, .85, 1], [1, .8, .2]), .25, .5, 1., .8), .14), z), 'steel', 320, 1.4); saw = [geo.rbox(.0050, .010, .012, .0015, 1, (1, 1, 1)).xf(R.axis_rot([1, 0, 0], .7), (0, y0 + .030 + i * .016, -.018)) for i in range(5)]; k.add(geo.join(saw), 'steel', 100)
    k.add(geo.rbox(.016, .012, .070, .004, 2, (1, 1, 3)).xf(t=(0, y0 - .004, 0)), 'iron', 110); haft(k, -.065, y0 - .006, .0125, 'horn', tris=120, sq=1.3); k.add(wrap(-.050, y0 - .014, .0160, 9, None, sq=(.92, 1.22)), 'gripd', 220, 1.1); k.add(geo.lathe(geo.round_profile([[0, -.086], [.012, -.084], [.018, -.074], [.014, -.064], [.010, -.060]], .002, 2), 16), 'bronze', 120)


def maul(k):
    """Two-handed maul: a block of iron-bound stone with a beast skull on the back of the head."""
    k.node('skull_maul'); hy = .86; haft(k, -.34, .98, .0215, 'dwood', tris=420, seed=8); k.add(wrap(-.26, .02, .0268, 20, None, sq=(.95, 1.1)), 'grip', 420, 1.1); k.add(wrap(.30, .46, .0262, 12, None, sq=(.95, 1.1)), 'leather', 300, 1.1); rg = np.random.default_rng(4)
    b = geo.rbox(.150, .165, .290, .022, 3, (8, 8, 14)).tri(); b = rough(b, .0050, 26, 9); b.v = b.v * (1 - .10 * np.abs(b.v[:, 2:3] / .145) ** 3 * [1, 1, 0]); k.add(b.xf(t=(0, hy, .020)), 'stone', 700, 1.)
    for z in (-.070, .020, .110):  # iron hoops with spikes at the corners
        pr = geo.rrect(.166, .182, .024, 4); q = geo.resample(np.c_[pr, 0 * pr[:, 0]], 60, closed=True); k.add(geo.sweep(q, geo.rrect(.026, .012, .004, 2), nrm(q * [1, 1, 0]), True).xf(t=(0, hy, z)), 'iron', 300)
        if z != .020: k.add(geo.join([wear.stud(.009, .9, 7).xf(wear.frame_m([0, 0, 1.], n_), (n_[0] * .087 + o[0], hy + n_[1] * .095 + o[1], z)) for n_, o in (((1, 0, 0), (0, .045)), ((1, 0, 0), (0, -.045)), ((-1, 0, 0), (0, .045)), ((-1, 0, 0), (0, -.045)), ((0, 1, 0), (.04, 0)), ((0, 1, 0), (-.04, 0)))]), 'iron', 200)
    k.add(geo.join([geo.lathe([[.022, -.006], [.019, .010], [.010, .034], [0, .052]], 9).xf(R.frame([0, 0, 1.], x=X), (x, hy + y_, .163)) for x, y_ in ((.040, .045), (-.040, .045), (.040, -.045), (-.040, -.045), (0, 0))]), 'iron', 260); sk = warband.skull(.230); k.add(geo.autouv(sk.xf(R.axis_rot([0, 1, 0], PI), (0, hy - .012, -.150))), 'bone', 1000, 1.1); k.add(ribs(.975, .020, .006, .030, 20), 'iron', 110); k.add(geo.lathe(geo.round_profile([[0, -.395], [.020, -.392], [.030, -.370], [.026, -.345], [.020, -.335]], .003, 2), 18), 'iron', 140); y = -.30; feathers(k, [([.018, hy - .12, 0], [.5, -1, .1], .13, 'redf'), ([-.018, hy - .12, 0], [-.5, -1, -.1], .15, 'featherd')], None)


def axe_head(y0, hz, hw, back, th=.011, hook=.0, n=46):
    """Bearded axe head in the YZ plane, edge at +hz; hw = half height of the edge, back = half height at the eye."""
    zs = np.linspace(-.014, hz, n); t = np.linspace(0, 1, n); up = np.interp(t, [0, .25, .55, .85, 1], [back, back * .85, back * 1.2, hw * .86, hw]); dn = np.interp(t, [0, .25, .5, .8, 1], [back, back * .85, back * 1.35 + hook * .4, hw * 1.0 + hook, hw * 1.02 + hook]); q = np.interp(t, [0, .2, .6, .9, 1], [1.5, 1.2, .62, .34, .03]) * th; e = .030 * hw / .09
    sec = lambda i, t_: crisp([(q[i], up[i] * .96), (q[i] * .6, up[i]), (-q[i] * .6, up[i]), (-q[i], up[i] * .96), (-q[i], -dn[i] * .96), (-q[i] * .6, -dn[i]), (q[i] * .6, -dn[i]), (q[i], -dn[i] * .96)], .14)
    g = loft(zs, sec); v = g.v.copy(); z = v[:, 1]; y = v[:, 2]; bow = sstep(hz * .6, hz, z) * e * (1 - np.clip(np.abs(y) / (hw + hook * .5), 0, 1) ** 2); return M(np.c_[v[:, 0], y + y0, z + bow], g.f, g.uv).tri()


def fixn(m, c): N = geo.vnormals(m); return m if (N * (m.v - c)).sum() > 0 else m.flip()


def pit_axe(k):
    """Throwing axe: short ash haft, bearded blade, spike behind."""
    k.node('pit_axe'); hy = .36; haft(k, -.12, .41, .0140, 'ash', .010, tris=230, seed=12, sq=1.35); k.add(wrap(-.085, .075, .0184, 12, None, sq=(.88, 1.25)), 'grip', 280, 1.1); k.add(fixn(axe_head(hy, .135, .072, .026, .0105, .020), [0, hy, .06]), 'iron', 520, 1.3); k.add(geo.rbox(.034, .060, .048, .006, 2, (2, 3, 2)).xf(t=(0, hy, .002)), 'iron', 150); k.add(geo.lathe([[.016, -.01], [.013, .012], [.006, .040], [0, .062]], 8).xf(R.frame([0, .15, -1.], x=X), (0, hy, -.018)), 'iron', 70)
    k.add(geo.lathe(geo.round_profile([[0, -.140], [.014, -.138], [.019, -.126], [.016, -.114]], .002, 2), 14), 'bronze', 90); p = np.array([[0, -.128, 0], [.012, -.17, .01], [.006, -.22, .0], [.014, -.27, .006]]); k.add(geo.sweep(geo.spline(p, 14), geo.rrect(.016, .003, .001, 1), X), 'redc', 60)


def pit_great(k):
    """The great axe: two bearded blades on a long iron-shod haft."""
    k.node('pit_great'); hy = .82; haft(k, -.42, .98, .0200, 'dwood', tris=440, seed=15, sq=1.2); k.add(wrap(-.30, .04, .0252, 24, None, sq=(.92, 1.14)), 'grip', 460, 1.1); k.add(geo.join([ribs(y, .0235, .005, .016, 20) for y in (-.31, .05, .30, .62)]), 'bronze', 300); c = [0, hy, 0]
    a = fixn(axe_head(hy, .235, .165, .046, .0165, .045, 56), [0, hy, .10]); k.add(a, 'hsteel', 900, 1.2); b = axe_head(hy, .200, .135, .044, .0160, .030, 50); b = M(b.v * [-1, 1, -1], b.f, b.uv); k.add(fixn(b, [0, hy, -.09]), 'hsteel', 760, 1.2); k.add(geo.rbox(.056, .120, .086, .010, 2, (2, 4, 3)).xf(t=(0, hy, 0)), 'iron', 260); k.add(geo.join([wear.stud(.010, .9, 8).xf(wear.frame_m([0, 1., 0], [s, 0, 0]), (.028 * s, hy + y, 0)) for s in (1, -1) for y in (-.036, 0, .036)]), 'bronze', 190)
    k.add(geo.lathe([[.020, .96], [.024, .975], [.018, .99], [.012, 1.03], [0, 1.085]], 12), 'iron', 120); k.add(geo.lathe([[0, -.500], [.008, -.470], [.021, -.430], [.026, -.415], [.022, -.395]], 14), 'iron', 110); p = lambda s: geo.spline(np.array([[.02 * s, hy - .10, 0], [.05 * s, hy - .17, .02], [.035 * s, hy - .25, .0], [.05 * s, hy - .32, .01]]), 14); [k.add(geo.sweep(p(s), geo.rrect(.022, .003, .001, 1), Z), 'redc', 70) for s in (1, -1)]


def fill(k):
    L, C, T = mats.leather, mats.cloth, mats.metal; k.m.update(stone=mats.plain('g_stone', '#6b665e', .85, bump=.0022, var=.6, dirt=.9), bone=mats.plain('g_bone', '#c9b993', .58, bump=.0009, var=.5, dirt=.7), redf=C('g_redf', '#b4582a', '#4c1c10', 1.5, 'wool', fray=0, dirt=.2), redc=C('g_redc', '#8a2f22', '#3a130f', .9, 'wool', dirt=.8), iron=T('g_warironn', '#66625d', rough=.44, hammered=1., dirt=1., scratches=1.))
    for f in (thorn_bow, lambda k: dart(k, 'thorn_arrow', .62, .0036, (.014, .060, .0040), 'redf'), cleaver, lid, war_bow, lambda k: dart(k, 'war_arrow', .96, .0062, (.024, .120, .0075), 'featherd', fl=.17, fh=.026), war_knife, maul, pit_axe, pit_great): f(k)
