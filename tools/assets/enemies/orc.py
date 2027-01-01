"""Orc guard: a slab of muscle and gut in scrap iron, tusked and short-necked, leaning on a double-bitted battle axe.

One model serves both guards. The helmet, the topknot and the ring of keys hang on bones of their own, and the animator
shrinks away whichever of them a given guard does not wear.
"""
from pipeline import *  # noqa: F401,F403
from paint import *  # noqa: F401,F403

J = dict(hips=(0, .98, -.03), spine=(0, 1.14, -.055), chest=(0, 1.38, -.06), neck=(0, 1.65, .02), head=(0, 1.745, .10), jaw=(0, 1.765, .150),
         clav=(.10, 1.60, -.04), uarm=(.345, 1.565, -.05), farm=(.485, 1.20, -.095), hand=(.560, .865, .045), fing=(.573, .755, .066),
         thigh=(.155, .95, -.03), shin=(.225, .535, .045), foot=(.215, .135, -.045), toe=(.235, .05, .135))
K = 2.5                                                                             # size of the hands against the goblin's
G = np.array(J['hand']) * [-1, 1, 1] + np.array([.022, -.067, .015]) * K            # where the right fist holds the axe; in the rest pose the haft lies along +Z
BUTT, TOP, HEAD = -.52, .92, .74                                                    # along the haft from the right fist: end of the pommel, tip of the haft, middle of the blades
bones = [('root', None, (0, 0, 0)), ('hips', 'root', J['hips'])]
for n, p in (('spine', 'hips'), ('chest', 'spine'), ('neck', 'chest'), ('head', 'neck'), ('jaw', 'head')):
    bones.append((n, p, J[n]))
for s, m in (('l', 1), ('r', -1)):
    for n, p in (('clav', 'chest'), ('uarm', 'clav_' + s), ('farm', 'uarm_' + s), ('hand', 'farm_' + s), ('fing', 'hand_' + s), ('thigh', 'hips'), ('shin', 'thigh_' + s), ('foot', 'shin_' + s), ('toe', 'foot_' + s)):
        x, y, z = J[n]; bones.append((f'{n}_{s}', p, (x * m, y, z)))
bones += [('axe', 'root', tuple(G)), ('helm', 'head', (0, 1.90, .10)), ('knot1', 'head', (0, 1.985, .035)), ('knot2', 'knot1', (0, 1.965, -.115)), ('keys', 'hips', (-.225, .985, .045)), ('belly', 'spine', (0, 1.16, .10)), ('skulls', 'hips', (.200, .985, .100)),
          ('skirt_f', 'hips', (0, 1.00, .15)), ('skirt_b', 'hips', (0, 1.00, -.20)), ('fur_b', 'chest', (0, 1.62, -.20))]
IX = {b[0]: i for i, b in enumerate(bones)}
A = {k: np.array(v, float) for k, v in J.items()}


# ---------------------------------------------------------------- relief
def skin(p):
    """Thick, pitted hide with old folds in it."""
    w = worley(p, 42, 3)
    return .0040 * (ridge(p, (20, 11, 16), 3, seed=2) - .3) + .0030 * sstep(.36, .08, w[0]) * sstep(.60, .9, w[2]) + fbm(p, 55, 2) * .0014


def leather(p):
    w = worley(p, 62, 5)
    return .0032 * (ridge(p, (9, 6, 9), 3, seed=6) - .35) - .0014 * sstep(.2, .0, w[1] - w[0]) + fbm(p, 38, 2) * .0013


def weave(p):
    return .0046 * ridge(p, (13, 4, 13), 2, seed=9) + .0009 * np.sin(p[:, 0] * 560) * np.sin(p[:, 1] * 560) + fbm(p, 18, 3) * .0026


def hammered(p):
    """Iron beaten cold by someone in a hurry."""
    w = worley(p, 24, 8)
    return -.0022 * sstep(.62, .05, w[0]) + fbm(p, 8, 3, seed=4) * .0042 + fbm(p, 60, 2) * .0005


def pelt(p):
    return .0100 * ridge(p, (30, 7, 30), 3, seed=14) + .0040 * ridge(p, (70, 14, 70), 2, seed=3)


def wraps(a, b, turns):
    """Strips wound around a limb or a haft from a to b."""
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; L = np.linalg.norm(d); d = d / L; R = look(d)

    def f(p):
        q = local(p, a, R); u = q[:, 1] / L * turns + np.arctan2(q[:, 0], q[:, 2]) / 6.2832 + fbm(p, 9, 2) * .22; s = u % 1
        return (.0070 * sstep(0, .16, s) * (1 - .55 * s) - .0022 + weave(p) * .3).astype(F)
    return f


def grain(p):
    return .0020 * ridge(p, (70, 70, 5), 3, seed=4)


def band(prim, grow, c, n, half):
    """A strap: the part of a slightly grown body between two parallel planes."""
    n = np.asarray(n, float); n = (n / np.linalg.norm(n)).astype(F); c = np.asarray(c, F)
    return Prim(lambda p: smax(prim(p) - grow, np.abs((p - c) @ n) - half, .006), prim.t)


def shell(prim, c, n, thick):
    """A plate: the outer skin of a shape on one side of a plane."""
    n = np.asarray(n, float); n = (n / np.linalg.norm(n)).astype(F); c = np.asarray(c, F)
    return lambda p: smax(np.abs(prim(p) + thick) - thick, -((p - c) @ n), .008)


def dome(prim, c, n):
    """A solid cap: a shape cut off by a plane. The cut is hidden inside whoever wears it."""
    n = np.asarray(n, float); n = (n / np.linalg.norm(n)).astype(F); c = np.asarray(c, F)
    return lambda p: smax(prim(p), -((p - c) @ n), .008)


def between(fn, w):
    """Weight shared by two bones, the same everywhere."""
    return Prim(fn, lambda p: np.full(len(p), w, F))


# ---------------------------------------------------------------- body
P_ = []
torso = tube([(0, .955, -.030), (0, 1.12, -.045), (0, 1.32, -.055), (0, 1.49, -.055), (0, 1.60, -.035)], [.205, .232, .262, .272, .165], n=9, k=.07, squash=((0, 0, 1), .82))
gut = ellipsoid((0, 1.105, .075), (.215, .180, .172)); hunch = ellipsoid((0, 1.545, -.150), (.255, .165, .125))
pecs = Prim(lambda p: smin(ellipsoid((.120, 1.455, .115), (.142, .100, .088), euler(8, 14, -8))(p), ellipsoid((-.120, 1.455, .115), (.142, .100, .088), euler(8, -14, 8))(p), .012))
lats = Prim(lambda p: smin(ellipsoid((.205, 1.36, -.075), (.105, .190, .125), euler(0, 0, -10))(p), ellipsoid((-.205, 1.36, -.075), (.105, .190, .125), euler(0, 0, 10))(p), .01))
trunk = Prim(lambda p: smin(smin(smin(smin(torso(p), gut(p), .09), hunch(p), .09), lats(p), .06), pecs(p), .045), torso.t)
P_.append(Part('torso', trunk, [('hips', .03), ('spine', .34), ('chest', .66)], k=.05, relief=skin, soft=.09))
P_ += both('trap', tube([(.055, 1.735, -.020), (.165, 1.690, -.050), (.310, 1.620, -.055)], [.090, .100, .098], n=5, k=.03), [('chest', 0), ('clav_l', .8)], k=.06, relief=skin, soft=.07)
P_.append(Part('pelvis', ellipsoid((0, .915, -.030), (.200, .110, .160)), 'hips', k=.03, mat='cloth', relief=weave, soft=.08))
P_.append(Part('belt', band(trunk, .020, (0, 1.000, 0), (0, 1, .16), .047), 'hips', k=.005, mat='leather', relief=leather, soft=.05))
P_ += [Part(f'rim{i}', band(trunk, .027, (0, 1.000 + y, 0), (0, 1, .16), .0085), 'hips', k=.003, mat='strap', relief=leather, soft=.03) for i, y in enumerate((-.041, .041))]
bz = .262
P_.append(Part('plate', Prim(lambda p: smax(cyl((0, .972, bz), (0, -.16, 1), .082, .014, .006)(p), -torus((0, .972, bz + .014), (0, -.16, 1), .060, .0055)(p), .003)), 'hips', k=.003, mat='iron', relief=hammered, soft=.02))
P_ += [Part(f'stud{i}', ellipsoid((np.sin(a) * .235, .995 + .02 * np.cos(a), -.03 + np.cos(a) * .250), (.017, .017, .017)), 'hips', k=.002, mat='iron', soft=.02) for i, a in enumerate(np.radians([33, 52, 72, -33, -52, -72]))]
P_.append(Part('sash', band(trunk, .0155, (0, 1.39, 0), (.66, .75, 0), .031), [('hips', .03), ('spine', .34), ('chest', .66)], k=.004, mat='leather', relief=leather, soft=.07))
P_.append(Part('ring', torus((-.002, 1.392, .212), (0, .1, 1), .040, .0088), 'chest', k=.003, mat='iron', soft=.03))
P_.append(Part('girth', band(trunk, .0125, (0, 1.250, 0), (0, 1, .04), .022), [('hips', .03), ('spine', .34), ('chest', .66)], k=.004, mat='strap', relief=leather, soft=.06))
P_.append(Part('neck', tube([(0, 1.58, -.045), (0, 1.69, .010), (0, 1.79, .070)], [.165, .142, .128], n=5, k=.03), [('chest', 0), ('neck', .5), ('head', 1)], k=.06, relief=skin, soft=.05))
# arms like tree roots
sh, el, ha = A['uarm'], A['farm'], A['hand']
arm = tube([sh + [-.06, .02, 0], sh + [.008, 0, 0], sh * .55 + el * .45 + [.012, 0, .016], el], [.112, .130, .108, .076], n=9, k=.04)
bic = ellipsoid(sh * .50 + el * .50 + [-.006, -.01, .042], (.066, .110, .058), look(el - sh)); delt = ellipsoid(sh + [.048, -.020, 0], (.122, .150, .130), euler(0, 0, 20))
fore = tube([el, el * .70 + ha * .30 + [.010, 0, .016], el * .3 + ha * .7, ha], [.079, .104, .078, .058], n=9, k=.03)
P_ += both('uarm', Prim(lambda p: smin(smin(arm(p), delt(p), .05), bic(p), .035), arm.t), [('clav_l', 0), ('uarm_l', .25)], k=.05, relief=skin, soft=.06)
P_ += both('elbow', tube([el + [0, .020, -.010], el + [.008, .012, -.062]], [.066, .036], k=.02), 'farm_l', k=.03, relief=skin, soft=.05)
P_ += both('fore', fore, 'farm_l', k=.035, relief=skin, soft=.05)
P_ += both('armlet', band(arm, .0095, sh * .30 + el * .70, el - sh, .021), [('clav_l', 0), ('uarm_l', .25)], k=.004, mat='strap', relief=leather, soft=.03)
wc = el * .37 + ha * .63; wd = ha - el; bracer = band(fore, .0145, wc, wd, .098)
P_ += both('bracer', bracer, 'farm_l', k=.004, mat='leather', relief=leather, soft=.03)
P_ += both('hoopa', band(fore, .023, el * .57 + ha * .43, wd, .0125), 'farm_l', k=.003, mat='iron', relief=hammered, soft=.02)
P_ += both('hoopb', band(fore, .023, el * .18 + ha * .82, wd, .0125), 'farm_l', k=.003, mat='iron', relief=hammered, soft=.02)
# fists made to go round the haft
P_ += both('palm', tube([ha + [0, .010, 0], ha + np.array([.004, -.026, .005]) * K, ha + np.array([.003, -.050, .012]) * K], [.054, .070, .066], n=5, k=.025, squash=((1, 0, 0), .74)), 'hand_l', k=.035, relief=skin, soft=.035)
for i, z in enumerate((-.0245, -.0085, .0085, .0245)):
    k0 = ha + np.array([.007, -.050, .013 + z]) * K; L = 1 - .10 * abs(i - 1.4)
    fg = [k0, k0 + np.array([.002, -.028 * L, .000]) * K, k0 + np.array([-.020, -.044 * L, .001]) * K, k0 + np.array([-.042, -.030 * L, .002]) * K]
    P_ += both(f'fing{i}', tube(fg, [.0305, .0285, .0260, .0215], n=9, k=.008), 'fing_l', k=.010, relief=skin, soft=.022)
    P_ += both(f'nail{i}', tube([fg[3] + [.006, -.006, 0], fg[3] + [-.018, .010, 0], fg[3] + [-.020, .026, 0]], [.0150, .0130, .0050], n=5, k=.004), 'fing_l', k=.003, mat='claw', soft=.012)
th0 = ha + np.array([-.006, -.016, .030]) * K; tg = [th0, th0 + np.array([-.018, -.014, .012]) * K, th0 + np.array([-.034, -.030, .004]) * K]
P_ += both('thumb', tube(tg, [.0330, .0295, .0225], n=6, k=.010), 'hand_l', k=.022, relief=skin, soft=.022)
# legs: patched breeches into iron-shod boots
hp, kn, an = A['thigh'], A['shin'], A['foot']
thigh = tube([hp + [-.02, .02, 0], hp * .6 + kn * .4 + [.012, 0, .010], hp * .15 + kn * .85, kn], [.150, .148, .110, .094], n=8, k=.04)
shin = tube([kn, kn * .62 + an * .38 + [.004, 0, -.020], kn * .22 + an * .78, an], [.092, .098, .072, .066], n=8, k=.04)
P_ += both('thigh', thigh, 'thigh_l', k=.05, mat='cloth', relief=weave, soft=.07)
P_ += both('shin', shin, 'shin_l', k=.03, mat='wrap', relief=wraps(kn, an, 7), soft=.05)
P_ += both('kneep', Prim(shell(ellipsoid(kn + [.004, .006, .010], (.112, .128, .122)), kn + [0, 0, .040], (0, .1, 1), .011)), 'shin_l', k=.006, mat='iron', relief=hammered, soft=.03)
P_ += both('greave', Prim(shell(Prim(lambda p: shin(p) - .024), kn * .45 + an * .55 + [0, 0, .010], (0, .12, 1), .010)), 'shin_l', k=.005, mat='iron', relief=hammered, soft=.03)
boot = tube([an + [0, .055, 0], an + [.004, -.035, .015], (.228, .068, .060), (.238, .058, .150)], [.078, .082, .080, .074], n=8, k=.05)
sole = lambda p: -(p[:, 1] - .003)
P_ += both('boot', Prim(lambda p: smax(smin(boot(p), ellipsoid((.212, .055, -.105), (.066, .062, .062))(p), .05), sole(p), .010)), 'foot_l', k=.02, mat='leather', relief=leather, soft=.04)
P_ += both('toe', Prim(lambda p: smax(ellipsoid((.240, .054, .172), (.082, .064, .092), euler(0, 6, 0))(p), sole(p), .010)), 'toe_l', k=.022, mat='leather', relief=leather, soft=.03)
P_ += both('cap', Prim(lambda p: smax(shell(ellipsoid((.240, .055, .175), (.090, .072, .100), euler(0, 6, 0)), (.24, .05, .182), (0, -.10, 1), .008)(p), sole(p), .006)), 'toe_l', k=.004, mat='iron', relief=hammered, soft=.02)

# ---------------------------------------------------------------- head: mostly jaw
H = []
H.append(Part('skull', ellipsoid((0, 1.855, .095), (.130, .130, .158)), 'head', k=.05, relief=skin, soft=.03))
H.append(Part('face', ellipsoid((0, 1.790, .195), (.108, .102, .088)), 'head', k=.045, relief=skin, soft=.03))
H += both('brow', tube([(0, 1.872, .272), (.048, 1.878, .272), (.100, 1.892, .220), (.126, 1.880, .150)], [.028, .033, .030, .018], n=9, k=.012), 'head', k=.022, relief=skin, soft=.02)
H += both('cheek', ellipsoid((.088, 1.795, .208), (.040, .032, .048), euler(0, 28, 14)), 'head', k=.034, relief=skin, soft=.02)
H.append(Part('nose', tube([(0, 1.862, .272), (0, 1.832, .302), (0, 1.798, .322)], [.024, .029, .035], n=6, k=.012, squash=((0, 1, 0), .92)), 'head', k=.026, relief=skin, soft=.016, mat='nose'))
H += both('nostril', ellipsoid((.032, 1.793, .304), (.024, .020, .024), euler(-18, 20, 0)), 'head', k=.016, relief=skin, soft=.014, mat='nose')
H.append(Part('muzzle', ellipsoid((0, 1.756, .238), (.082, .036, .064)), 'head', k=.028, relief=skin, soft=.016))
H += both('jawbone', tube([(.118, 1.785, .080), (.122, 1.715, .150), (.062, 1.672, .258)], [.040, .048, .044], n=7, k=.02), 'jaw', k=.030, relief=skin, soft=.024)
H.append(Part('chin', ellipsoid((0, 1.668, .262), (.082, .046, .056)), 'jaw', k=.030, relief=skin, soft=.022))
H += both('knob', ellipsoid((.024, 1.650, .306), (.026, .022, .018)), 'jaw', k=.018, relief=skin, soft=.018)
H.append(Part('throat', ellipsoid((0, 1.690, .130), (.105, .062, .110)), 'head', k=.045, relief=skin, soft=.03))
lip = lambda x: 1.7215 - 1.7 * x ** 2
H.append(Part('mouth', Prim(lambda p: ellipsoid((0, 0, .290), (.100, .0085, .085))(np.stack([p[:, 0], p[:, 1] - lip(p[:, 0]), p[:, 2]], 1).astype(F))), k=.010, op='sub'))
H += both('tusk', tube([(.060, 1.688, .290), (.073, 1.722, .322), (.072, 1.768, .326), (.062, 1.805, .312)], [.0190, .0180, .0125, .0025], n=9, k=.004), 'jaw', k=.004, mat='bone', soft=.012)
H += both('fang', tube([(.028, 1.700, .310), (.029, 1.738, .324)], [.0110, .0028], k=.002), 'jaw', k=.003, mat='bone', soft=.010)
for m in (1, -1):
    H.append(Part('socket', ellipsoid((.054 * m, 1.842, .268), (.034, .0185, .036), euler(0, 16 * m, 16 * m)), k=.014, op='sub'))
    H.append(Part('hole', ellipsoid((.028 * m, 1.780, .326), (.0100, .0085, .016), euler(-18, 10 * m, 0)), k=.006, op='sub'))
    H.append(Part('scar', tube([(.030 * m - .055, 1.925, .22), (.020 * m - .052, 1.86, .305), (.010 * m - .060, 1.79, .285)], [.004, .006, .003]), k=.006, op='sub') if m > 0 else Part('furrow', ellipsoid((0, 1.905, .235), (.0060, .020, .02)), k=.012, op='sub'))
ear = tube([(.118, 1.838, .078), (.175, 1.868, .058), (.232, 1.918, .022)], [.036, .034, .0055], n=8, k=.02, squash=((.30, -.05, .95), .40)); cup = tube([(.142, 1.852, .088), (.188, 1.880, .070), (.216, 1.905, .046)], [.014, .017, .006], n=5, k=.01, squash=((.30, -.05, .95), .5))
H += both('ear', ear, 'head', k=.020, relief=skin, soft=.02, mat='ear'); H.append(Part('cup_l', cup, k=.010, op='sub')); H.append(Part('cup_r', mirror(cup), k=.010, op='sub'))
H.append(Part('torn', ellipsoid((.222, 1.880, .035), (.018, .014, .04), euler(0, 0, -30)), k=.005, op='sub'))
H.append(Part('earring', torus((-.196, 1.838, .050), (.9, .1, .5), .0230, .0052), 'head', k=.002, mat='iron', soft=.006))
for q in P_ + H:
    n = q.name[:-2] if q.name[-2:] in ('_l', '_r') else q.name; s = q.name[-2:] if q.name[-2:] in ('_l', '_r') else ''
    for g, ks in dict(trunk=('torso', 'pelvis', 'sash', 'girth', 'belt', 'rim', 'neck', 'trap', 'stud'), arm=('uarm', 'elbow', 'fore', 'armlet'), hnd=('palm', 'fing', 'nail', 'thumb'), leg=('thigh',), shn=('shin', 'kneep', 'greave'), ft=('boot', 'toe', 'cap'), skl=('skull', 'face', 'brow', 'cheek', 'muzzle', 'throat'), jw=('jawbone', 'chin', 'knob', 'tusk', 'fang')).items():
        if any(n.startswith(k) for k in ks):
            q.chart = g + (s if g not in ('trunk', 'skl', 'jw') else '')
body = Body('orcb', P_, res=.0088, tris=6000, soft=.05); body.extent = 2.2; body.split = dict(trunk=4, hnd=4, ft=4)
head = Body('headb', H, res=.0060, tris=2500, soft=.026); head.extent = 2.2; head.density = 1.5; head.split = dict(skl=[(0, .15, 1), (0, .2, -1), (1, 0, 0), (-1, 0, 0)], nose=2)
eyes = Body('eyes', [Part('eye_' + s, ellipsoid((.054 * m, 1.8415, .2350), (.0255, .0225, .0250)), 'head', k=0, mat='eye') for m, s in ((1, 'l'), (-1, 'r'))], res=.0042, tris=240, soft=.01, slot='eye'); eyes.extent = 2.2; eyes.keep = .2

# ---------------------------------------------------------------- iron: axe, shoulder plate, helmet, keys
R_ = np.random.RandomState(12)


def haft(u, v=0.0):
    """A point of the axe: u along the haft from the right fist, v toward the larger blade."""
    return G + np.array([0, -v, u])


def blade(sgn, R, off, cuts, thick):
    """One side of the axe head: a disc bitten away above and below, ground thin toward its curved edge."""
    nicks = [(a, R_.uniform(.006, .015)) for a in R_.uniform(-.85, .85, 5)]

    def f(p):
        x, v, u = p[:, 0] - F(G[0]), -(p[:, 1] - F(G[1])) * sgn, p[:, 2] - F(G[2] + HEAD); r = np.hypot(u, v - off); d = r - R
        for uc, vc, rc in cuts:
            d = smax(d, rc - np.hypot(u - uc, v - vc), .012)
        for a, k in nicks:
            d = smax(d, k - np.hypot(u - R * np.sin(a), v - off - R * np.cos(a)), .004)
        d = smax(d, .012 - v, .01); half = np.minimum(np.interp(v, [0, off + R], [thick, thick * .42]), .0042 + .20 * np.maximum(R - r, 0)).astype(F)
        return smax(d, np.abs(x) - half, .004)
    return Prim(f)


X_ = [Part(f'haft{i}', tube([haft(a), haft(b)], [.0325, .0320]), 'axe', k=.004, mat='wood', relief=grain, soft=.015) for i, (a, b) in enumerate(((BUTT + .03, -.19), (-.19, .33), (.33, TOP - .02)))]      # in three pieces so that its texture packs well
X_ += [
      Part('wrapa', cyl(haft(0), (0, 0, 1), .0385, .120, .006), 'axe', k=.003, mat='strap', relief=wraps(haft(-.12), haft(.12), 8), soft=.012),
      Part('wrapb', cyl(haft(-.36), (0, 0, 1), .0385, .100, .006), 'axe', k=.003, mat='strap', relief=wraps(haft(-.46), haft(-.26), 7), soft=.012),
      Part('pommel', Prim(lambda p: smin(ellipsoid(haft(BUTT + .02), (.046, .046, .042))(p), tube([haft(BUTT), haft(BUTT - .07)], [.026, .004])(p), .012)), 'axe', k=.004, mat='iron', relief=hammered, soft=.012),
      Part('eye', rbox(haft(HEAD), (.047, .056, .088), .018), 'axe', k=.010, mat='iron', relief=hammered, soft=.015),
      Part('spike', tube([haft(TOP - .10), haft(TOP), haft(TOP + .13)], [.040, .033, .004], n=5, k=.01), 'axe', k=.008, mat='iron', relief=hammered, soft=.012),
      Part('collar', cyl(haft(HEAD - .13), (0, 0, 1), .0420, .015, .005), 'axe', k=.003, mat='iron', soft=.01),
      Part('big', blade(1, .375, .045, ((.335, .085, .245), (-.365, .075, .262)), .036), 'axe', k=.012, mat='edge', relief=hammered, soft=.012),
      Part('small', blade(-1, .265, .035, ((.246, .066, .178), (-.246, .066, .178)), .034), 'axe', k=.012, mat='edge', relief=hammered, soft=.012)]
for i, u in enumerate((-.045, .045)):
    X_ += [Part(f'rivet{i}{s}', ellipsoid(haft(HEAD + u) + [s * .047, 0, 0], (.012, .016, .016)), 'axe', k=.002, mat='iron', soft=.008) for s in (1, -1)]
for q in X_:
    q.chart = {'big': 'big', 'small': 'small', 'haft0': 'h0', 'wrapb': 'h0', 'haft1': 'h1', 'wrapa': 'h1', 'haft2': 'h2', 'collar': 'h2'}.get(q.name, 'hd')
axe = Body('axeb', X_, res=.0050, tris=2300, soft=.015, slot='gear'); axe.extent = 2.2; axe.density = 1.0; axe.split = dict(big=[(1, 0, 0), (-1, 0, 0)], small=[(1, 0, 0), (-1, 0, 0)], h0=2, h1=2, h2=2, hd=[(1, 0, 0), (-1, 0, 0)])

so = sh + [.050, .020, -.002]; lame = lambda r, c: ellipsoid(so + c, r, euler(0, 0, 22))
S_ = [Part('dome', between(dome(lame((.168, .160, .176), (0, 0, 0)), so + [-.03, .020, 0], (.30, 1, 0)), .45), [('clav_l', 0), ('uarm_l', 1)], k=.004, mat='iron', relief=hammered, soft=.02),
      Part('lame', between(lambda p: smax(dome(lame((.184, .188, .188), (.006, -.012, 0)), so + [-.02, -.075, 0], (.42, 1, 0))(p), (p - (so + [0, .030, 0]).astype(F)) @ norm(np.array([[.30, 1, 0]]))[0].astype(F), .010), .62), [('clav_l', 0), ('uarm_l', 1)], k=.003, mat='iron', relief=hammered, soft=.02),
      Part('rimp', between(torus(so + [.002, .018, 0], (.30, 1, 0), .162, .0100), .45), [('clav_l', 0), ('uarm_l', 1)], k=.004, mat='edge', soft=.015)]
for i, (ax, az, L) in enumerate(((38, 0, .125), (14, -34, .095), (14, 34, .095))):
    d = np.array([np.sin(np.radians(ax)), np.cos(np.radians(ax)) * np.cos(np.radians(az)), np.sin(np.radians(az))]); b0 = so + d * .140
    S_.append(Part(f'thorn{i}', between(tube([b0, b0 + d * .045, b0 + d * L], [.030, .022, .0030], n=5, k=.006), .45), [('clav_l', 0), ('uarm_l', 1)], k=.012, mat='edge', soft=.012))
for q in S_:
    q.chart = 'thorn' + q.name[-1] if q.name.startswith('thorn') else 'dome'
plate = Body('pauldron', S_, res=.0066, tris=1050, soft=.02, slot='gear'); plate.extent = 2.2; plate.split = dict(dome=[(0, 1, .1), (1, .3, 0), (0, .2, 1), (0, .2, -1), (0, -1, 0)])

sk_ = Prim(lambda p: smin(ellipsoid((0, 1.868, .098), (.153, .150, .180))(p), ellipsoid((0, 1.900, .110), (.140, .130, .165))(p), .03))


def helmet(p):
    y, z = p[:, 1], p[:, 2]; d = sk_(p) - .0005
    rim = 1.872 - .115 * sstep(.13, -.05, z) + .010 * sstep(.18, .27, z); d = smax(d, rim - y, .005)               # brow at the front, down over the nape behind
    for m in (1, -1):
        d = smax(d, -ellipsoid((.160 * m, 1.850, .070), (.058, .056, .058))(p), .006)                                # room for the ears
    return d


def horn(m):
    return tube([(.120 * m, 1.955, .075), (.195 * m, 1.985, .070), (.235 * m, 2.050, .085), (.225 * m, 2.125, .120)], [.034, .030, .021, .0035], n=10, k=.01)


M_ = [Part('capm', Prim(helmet), 'helm', k=.004, mat='iron', relief=hammered, soft=.02),
      Part('ridge', Prim(lambda p: smax(smax(sk_(p) - .013, np.abs(p[:, 0]) - .015, .005), 1.885 - p[:, 1], .005)), 'helm', k=.004, mat='edge', relief=hammered, soft=.015),
      Part('browm', Prim(lambda p: smax(smax(np.abs(sk_(p) - .002) - .012, np.abs(p[:, 1] - 1.889 + .02 * sstep(.05, .13, np.abs(p[:, 0]))) - .014, .005), .10 - p[:, 2], .01)), 'helm', k=.004, mat='edge', relief=hammered, soft=.015),
      Part('nasal', tube([(0, 1.890, .292), (0, 1.850, .318), (0, 1.822, .345)], [.017, .015, .012], n=4, squash=((0, 0, 1), .55)), 'helm', k=.006, mat='edge', soft=.012)]
for m in (1, -1):
    M_ += [Part(f'horn{m}', horn(m), 'helm', k=.002, mat='bone', soft=.012), Part(f'hoop{m}', torus((.137 * m, 1.962, .074), (m, .30, 0), .034, .0085), 'helm', k=.004, mat='edge', soft=.01)]
for q in M_:
    q.chart = 'cup' if q.name in ('capm', 'ridge', 'browm', 'nasal') else q.name[-2:] + q.name[:4]
helm = Body('helmb', M_, res=.0064, tris=1250, soft=.02, slot='gear'); helm.extent = 2.3; helm.split = dict(cup=[(0, .4, 1), (0, .4, -1), (1, .3, 0), (-1, .3, 0), (0, -1, 0)])

ky = np.array([-.240, .955, .055]); Y_ = [Part('kring', torus(ky, (.9, .1, .35), .040, .0062), 'keys', k=.002, mat='iron', soft=.008)]
for i, (dz, L, t) in enumerate(((-.020, .125, 8), (.006, .150, -4), (.028, .115, -14))):
    top = ky + [-.004 * i, -.038, dz]; d = np.array([-.10, -1, np.tan(np.radians(-t))]); d = d / np.linalg.norm(d); e = top + d * L
    Y_ += [Part(f'bow{i}', torus(top, (.9, .1, .35), .0170, .0052), 'keys', k=.002, mat='brass' if i == 1 else 'iron', soft=.006), Part(f'stem{i}', tube([top + d * .016, e], [.0060, .0060]), 'keys', k=.002, mat='brass' if i == 1 else 'iron', soft=.006),
           Part(f'bit{i}', rbox(e - d * .012 + [0, 0, .015], (.0050, .015, .015), .002), 'keys', k=.002, mat='brass' if i == 1 else 'iron', soft=.006)]
for q in Y_:
    q.chart = 'k' + q.name[-1]
keys = Body('keysb', Y_, res=.0040, tris=420, soft=.008, slot='gear'); keys.extent = 1.3; keys.keep = .01; keys.density = 1.0; keys.split = {k: 2 for k in ('kg', 'k0', 'k1', 'k2')}

kp = [(0, 1.975, .040), (0, 2.045, .020), (0, 2.050, -.050), (0, 1.985, -.125), (0, 1.870, -.165), (0, 1.750, -.170)]
kn_ = tube(kp, [.042, .040, .046, .044, .034, .010], n=14, k=.03)
knot = Body('knotb', [Part('hair', kn_, [('knot1', .30), ('knot2', .62)], k=.004, mat='hair', relief=lambda p: .0070 * ridge(p, (46, 9, 9), 3, seed=8) + .0030 * ridge(p, (110, 16, 16), 2, seed=2), soft=.02),
                      Part('tie', cyl((0, 1.990, .034), (0, 1, -.25), .048, .020, .008), 'knot1', k=.004, mat='strap', relief=wraps((0, 1.965, .04), (0, 2.01, .03), 3), soft=.012)], res=.0066, tris=460, soft=.02, slot='main'); knot.extent = 2.3; knot.split = dict(hair=2, tie=2)


# a plate over the gut, hung from the girth strap, and what is left of three who tried
Bp = Prim(lambda p: trunk(p) - .0240); bc = np.array([0, 1.145, .17]); E_ = []


def gutplate(p):
    a = np.hypot(p[:, 0] / .185, (p[:, 1] - bc[1]) / (.150 + .020 * sstep(0, .1, np.abs(p[:, 0])))); d = np.abs(Bp(p)) - .0095; d = smax(d, (a - 1) * .15, .006); return smax(d, .06 - p[:, 2], .01)


E_.append(Part('gutp', Prim(gutplate), 'belly', k=0, mat='iron', relief=hammered, soft=.02))
E_.append(Part('gutr', Prim(lambda p: smax(np.hypot(Bp(p) - .004, (np.hypot(p[:, 0] / .185, (p[:, 1] - bc[1]) / (.150 + .020 * sstep(0, .1, np.abs(p[:, 0])))) - .95) * .165) - .0125, .07 - p[:, 2], .01)), 'belly', k=.003, mat='edge', relief=hammered, soft=.012))
fz = lambda y, x=0.0: next(z for z in np.linspace(.45, .05, 400) if Bp(np.array([[x, y, z]], F))[0] < 0)
E_.append(Part('gutk', Prim(lambda p: smax(np.abs(Bp(p) - .008) - .0075, np.maximum(np.abs(p[:, 0]) - .014, np.maximum(np.abs(p[:, 1] - bc[1]) - .142, .1 - p[:, 2])), .004)), 'belly', k=.003, mat='edge', relief=hammered, soft=.012))
for i, (x, y) in enumerate(((.075, 1.215), (-.075, 1.215), (.105, 1.130), (-.105, 1.130), (.070, 1.055), (-.070, 1.055))):
    E_.append(Part(f'gs{i}', ellipsoid((x, y, fz(y, x) + .008), (.0125, .0125, .0125)), 'belly', k=.003, mat='edge', soft=.01))
E_.append(Part('boss', cone((0, bc[1], fz(bc[1]) - .004), (0, bc[1] - .004, fz(bc[1]) + .070), .034, .004), 'belly', k=.010, mat='edge', soft=.012))
for q in E_: q.chart = 'gut'
belly = Body('bellyb', E_, res=.0066, tris=1250, soft=.02, slot='gear'); belly.extent = 2.2; belly.split = dict(gut=[(0, 0, 1), (0, 0, -1), (1, 0, .2), (-1, 0, .2), (0, 1, 0), (0, -1, 0)])
Z_ = []
for i, (c0, r, yaw) in enumerate((((.205, .880, .165), .050, 30), ((.262, .850, .085), .044, 62), ((.150, .836, .215), .038, 12))):
    R = euler(-8, yaw, 6 * (i - 1)); c0 = np.array(c0); at = lambda v, c0=c0, R=R, r=r: c0 + R.astype(float) @ (np.array(v, float) * r)
    Z_ += [Part(f'cr{i}', ellipsoid(c0, (r * .86, r * .92, r * 1.06), R), 'skulls', k=.006, mat='bone', soft=.008), Part(f'sn{i}', ellipsoid(at((0, -.62, .66)), (r * .50, r * .52, r * .52), R), 'skulls', k=.012, mat='bone', soft=.008)]
    for m in (1, -1): Z_.append(Part(f'so{i}{m}', ellipsoid(at((.36 * m, -.10, .98)), (r * .25, r * .22, r * .34), R), k=.004, op='sub'))
    Z_ += [Part(f'no{i}', ellipsoid(at((0, -.48, 1.18)), (r * .10, r * .17, r * .20), R), k=.003, op='sub')]
    Z_.append(Part(f'co{i}', tube([at((0, .80, -.1)), at((-.10, 1.5, -.5)), (c0[0] * .97, .985, c0[2] * .96)], [.0078, .0072, .0072], n=6, k=.003), 'skulls', k=.003, mat='strap', soft=.008))
for q in Z_:
    if q.op == 'add': q.chart = q.name[:2] + q.name[2] if q.name[:2] == 'co' else 'sk' + q.name[2]
skulls = Body('skullsb', Z_, res=.0046, tris=1150, soft=.01, slot='gear'); skulls.extent = 1.4; skulls.keep = .01; skulls.split = {f'sk{i}': 2 for i in range(3)}

# ---------------------------------------------------------------- cloth and fur
def ring_sheet(name, collar, hem, bulge, na, nb, w, tag, fold=.016, gap=0.0, wob=None):
    """A skirt or collar around the body. collar/hem/bulge: (y, rx, rz, dz)."""
    V, U, W = [], [], []
    for i in range(na):
        a = (gap + (1 - 2 * gap) * i / (na - 1)) * 2 * np.pi        # starts and ends at the front
        for j in range(nb):
            t = j / (nb - 1); c = [(1 - t) ** 2 * collar[k] + 2 * t * (1 - t) * bulge[k] + t * t * hem[k] for k in range(4)]
            f = 1 + (np.sin(a * 7 + 1) * fold + np.sin(a * 13 + 2) * fold * .6) * t / .12; V.append((np.sin(a) * c[1] * f, c[0] + (wob(a) * t if wob else 0), np.cos(a) * c[2] * f + c[3])); U.append((i / (na - 1), t, tag))
            ww = np.zeros(len(bones))
            for b, x in w(a, t).items():
                ww[IX[b]] += x
            W.append(ww / ww.sum())
    f = []
    for i in range(na - 1):
        for j in range(nb - 1):
            p, q, r, s = i * nb + j, i * nb + j + 1, (i + 1) * nb + j + 1, (i + 1) * nb + j; f += [(p, q, r), (p, r, s)]
    s = Sheet(name, V, f, U, np.array(W), slot='cloth')
    s.relief = (lambda c: .009 * ridge(np.stack([c[:, 0] * 3, c[:, 1] * .4, c[:, 2]], 1).astype(F), (6, 1.4, 3), 2, seed=5)) if tag == 1 else (lambda c: .014 * ridge(np.stack([c[:, 0], c[:, 1] * .16, c[:, 2]], 1).astype(F), (60, 6, 3), 3, seed=5)); return s


def fur_w(a, t):
    side = abs(np.sin(a)) ** 1.5; back = max(0, -np.cos(a)) ** 1.5; s = 'l' if np.sin(a) > 0 else 'r'
    return {'chest': 1 - .60 * side - .75 * back * t + 1e-3, 'clav_' + s: .42 * side, 'uarm_' + s: .20 * side * t, 'fur_b': .75 * back * t}


def skirt_w(a, t):
    side = abs(np.sin(a)); s = 'l' if np.sin(a) > 0 else 'r'; f = 'skirt_f' if np.cos(a) > 0 else 'skirt_b'
    return {'hips': max(0, 1 - 1.4 * t) + 1e-3, f: min(1, 1.4 * t) * (1 - .75 * side), 'thigh_' + s: min(1, 1.4 * t) * .75 * side}


low = lambda a: -.10 * max(0, -np.cos(a)) ** 1.5 + .045 * max(0, np.cos(a)) ** 2
fur = ring_sheet('fur', (1.735, .170, .150, -.040), (1.470, .405, .295, -.075), (1.745, .390, .270, -.070), 37, 5, fur_w, 0, fold=.016, gap=.055, wob=low)
fur2 = ring_sheet('fur2', (1.715, .160, .140, -.040), (1.560, .380, .275, -.070), (1.760, .345, .245, -.062), 37, 4, fur_w, 2, fold=.022, gap=.075, wob=low)
skirt = ring_sheet('skirt', (.985, .222, .200, -.012), (.560, .330, .315, -.030), (.800, .292, .270, -.020), 35, 6, skirt_w, 1, fold=.014, gap=.030)


def torn(u, v, w):
    q = np.stack([u * 5.0, v * .8, w], 1).astype(F); n1 = fbm(q, (8, 1.2, 3), 2, seed=3); n2 = fbm(q, (26, 3.6, 3), 2, seed=9); hole = fbm(q, (11, 13, 3), 3, seed=21) + .10 * v
    hem = .82 + .40 * n1 + .32 * n2 + .06 * np.sin(u * 75); cloth = ((v < hem) & ((hole < .30) | (v < .25))).astype(F)
    lock = np.abs(((u * 46 + 1.3 * fbm(q, (3, .6, 3), 2, seed=5)) % 1) * 2 - 1); hair = (v < .60 + .46 * (1 - lock) ** .8 + .26 * n2).astype(F)     # pointed locks
    return np.where(np.abs(w - 1) < .5, cloth, hair).astype(F)


# ---------------------------------------------------------------- paint
SLATE, SAGE, MURK, OCHRE_, LIVID = rgb('#4c5642'), rgb('#6c7354'), rgb('#20251e'), rgb('#8a7a50'), rgb('#86504a')
HIDE, TAN, SOOT = rgb('#3d291c'), rgb('#6a4a2e'), rgb('#17120f')
LINEN, GRIME, BLOOD = rgb('#857858'), rgb('#3f392c'), rgb('#7d2417')
IRON, BRIGHT, RUST = rgb('#4b4e52'), rgb('#b9b6ac'), rgb('#70402a')


def cloth_col(P, one, a, b, seed):
    c = mix(one * a, one * b, sstep(-.12, .30, fbm(P, 7, 4, seed=seed))); return mix(c, one * SOOT, sstep(.02, .34, fbm(P, 4, 3, seed=seed + 5)) * .55)


def iron_col(P, one, wear):
    """Black iron, rusting where the hammer left hollows, bright where it has been used."""
    c = mix(one * IRON, one * IRON * .55, sstep(-.1, .3, fbm(P, 6, 3, seed=17))); c = mix(c, one * RUST, sstep(.04, .40, fbm(P, 9, 4, seed=23)) * .60); return mix(c, one * BRIGHT, clamp(wear))


def shade(c):
    P = c['P']; b = c['body']; n = len(P); one = np.ones((n, 1), F); x, y, z = P.T
    if isinstance(b, Sheet):
        u, v, w = c['uvw'].T; q = np.stack([u * 5, v * .8, w], 1).astype(F); al = torn(u, v, w)
        if b.name == 'skirt':
            hem = 1 - torn(u, v + .05, w); base = cloth_col(P, one, BLOOD * .62, rgb('#5a2a1e'), 3); base = tone(base, 1 + fbm(q, (30, 9, 3), 3) * .7); base = mix(base, one * SOOT, sstep(.45, 1, v) * .45); base = mix(base, one * LINEN * .6, clamp(hem) * .30); ro = .90
        else:
            st = ridge(np.stack([u, v * .16, w], 1).astype(F), (60, 6, 3), 3, seed=5); base = mix(one * rgb('#2a1f18'), one * rgb('#6f5640'), clamp(st * .8 + .1) * sstep(.05, .9, v)); base = mix(base, one * rgb('#97836a'), sstep(.66, 1.0, v) * .45); ro = .95
        return dict(base=clamp(base, .01), rough=np.full(n, ro, F), alpha=al, emi=np.zeros((n, 3), F), ao=clamp(.45 + .7 * v, 0, 1).astype(F))
    if b.name == 'eyes':
        ex, ey = np.abs(x) - .0530, y - 1.8410; r = np.hypot(ex, ey) / .0215; col = mix(one * rgb('#f2a11c'), one * rgb('#c2260a'), sstep(.30, 1, r)); pup = sstep(.0068, .0048, np.hypot(ex, ey)); lit = (1 - pup) * sstep(1.2, .75, r)
        return dict(base=col * (.55 * (1 - pup) + .02)[:, None], rough=np.full(n, .18, F), emi=(col * lit[:, None] * .8).astype(F), ao=np.ones(n, F))
    M = c['mat']; blot = fbm(P, 5, 4, seed=4)
    if b.name in ('axeb', 'pauldron', 'helmb', 'keysb', 'bellyb', 'skullsb'):
        wear = sstep(.10, .45, c['cav']) * .50; ir, ed = M('iron'), M('edge'); base = iron_col(P, one, wear); metal = clamp(ir + ed) * .92; rough = np.full(n, .50, F) + .22 * sstep(.05, .32, fbm(P, 13, 4, seed=23)) - .16 * wear
        if b.name == 'axeb':
            v_ = -(y - F(G[1])); u_ = z - F(G[2] + HEAD); e = np.where(v_ > 0, .375 - np.hypot(u_, v_ - .045), .265 - np.hypot(u_, -v_ - .035)); keen = ed * sstep(.064, .052, e) * (np.abs(v_) > .06); base = mix(base, mix(one * BRIGHT * .92, one * IRON * 1.3, sstep(.0, .40, fbm(P, (30, 30, 60), 2, seed=6)) * .45), keen * .90); rough = rough - keen * .20
            base = mix(base, one * BLOOD * .55, ed * sstep(.16, .30, fbm(P, 9, 3, seed=41) + .16 * sstep(.05, .0, e)) * .55)                                    # nobody has cleaned it
            for i in (-1, 0, 1):                                                                              # three claw strokes of red paint across the flat of the big blade
                cu = u_ - i * .070 * (.6 + 2.0 * v_) - .12 * (v_ - .2); base = mix(base, one * BLOOD * 1.15, ed * sstep(.0150, .0100, np.abs(cu)) * sstep(.120, .145, v_) * sstep(.330, .300, v_ + np.abs(i) * .012) * sstep(-.34, .0, fbm(P, 34, 2)) * .88)
        others = dict(wood=(mix(one * rgb('#4e3220'), one * rgb('#24170f'), sstep(.55, .85, ridge(P, (70, 70, 5), 2, seed=4))), .62), strap=(one * HIDE * .75, .66), bone=(mix(one * rgb('#cdbd96'), one * rgb('#4d3f2c'), clamp(sstep(2.10, 1.96, y) * .9 + fbm(P, 20, 3) * .5)), .46), brass=(one * rgb('#b98a3c'), .34))
        for k, (col, r) in others.items():
            t = M(k); base = mix(base, col, t); rough = rough * (1 - t) + r * t
        metal = clamp(metal + M('brass') * .9); base, rough = finish(c, base, rough, freq=12, var=.14, edge=.35, cave=.55, ao=.5); return dict(base=base, rough=rough, metal=metal)
    if b.name == 'knotb':
        base = mix(one * rgb('#14100e'), one * rgb('#3a2a20'), sstep(.45, .9, ridge(P, (46, 9, 9), 3, seed=8))); base = mix(base, one * BLOOD * .7, M('strap')); base, rough = finish(c, base, np.full(n, .58, F), freq=12, var=.12, edge=.3, cave=.5, ao=.4); return dict(base=base, rough=rough)
    wt = {k: M(k) for k in ('leather', 'strap', 'cloth', 'wrap', 'bone', 'claw', 'iron')}; sk = clamp(1 - sum(wt.values())); tot = sk ** 4 + sum(v ** 4 for v in wt.values())      # crisp borders between materials
    sk = sk ** 4 / tot; wt = {k: v ** 4 / tot for k, v in wt.items()}; soft = dict(nose=M('nose'), ear=M('ear'))
    col = mix(one * SLATE, one * SAGE, sstep(-.15, .25, blot)); col = mix(col, one * MURK, sstep(.05, .40, fbm(P, 3.4, 3, seed=9)) * .60); col = mix(col, one * OCHRE_, sstep(.12, .4, fbm(P, 8, 3, seed=2)) * .35)
    if b.name == 'orcb':
        pale = np.exp(-((x / .17) ** 2 + ((y - 1.13) / .16) ** 2)) * (z > .08); col = mix(col, one * OCHRE_, pale * .40); knuck = sstep(.80, .70, y) * (np.abs(x) > .42); col = mix(col, one * LIVID, knuck * .16 * sstep(-.3, .1, blot))
        # a handprint of red ochre slapped on the bare half of the chest, and stripes round the right arm
        hx, hy = .150 - x, y - 1.440; hand = np.exp(-((hx / .036) ** 2 + ((hy + .012) / .036) ** 2) ** 3)
        for a in (-26, -9, 8, 25):
            r_ = np.radians(a); t_ = hx * np.sin(r_) + hy * np.cos(r_); s_ = hx * np.cos(r_) - hy * np.sin(r_); hand = np.maximum(hand, sstep(.0125, .0080, np.abs(s_)) * sstep(.010, .020, t_) * sstep(.108 - abs(a) * .0008, .094 - abs(a) * .0008, t_))
        r_ = np.radians(72); t_ = hx * np.sin(r_) + (hy + .02) * np.cos(r_); s_ = hx * np.cos(r_) - (hy + .02) * np.sin(r_); hand = np.maximum(hand, sstep(.0135, .0085, np.abs(s_)) * sstep(.0, .02, t_) * sstep(.080, .066, t_))
        col = mix(col, one * BLOOD * 1.05, clamp(hand) * (z > .06) * .85 * sstep(-.42, -.05, fbm(P, 30, 2, seed=5)))
        s_ = (P - sh * [-1, 1, 1]) @ norm(((el - sh) * [-1, 1, 1])[None])[0].astype(F); ring_ = sum(sstep(.0135, .0090, np.abs(s_ - k + .010 * np.sin(z * 40 + k * 90))) for k in (.135, .180)); col = mix(col, one * BLOOD, clamp(ring_) * (x < -.25) * .80 * sstep(-.35, .0, fbm(P, 30, 2, seed=5)))
    red = clamp(soft['nose'] * .50 + soft['ear'] * (.30 + .5 * sstep(.15, .23, np.abs(x)))); col = mix(col, one * LIVID, red * .62 * sstep(-.35, .15, blot))
    if b.name == 'headb':
        col = mix(col, one * SOOT, np.exp(-(((np.abs(x) - .054) / .040) ** 2 + ((y - 1.842) / .026) ** 2 + ((z - .255) / .05) ** 2)) * .80)
        maw = np.exp(-((y - lip(x)) / .0085) ** 2) * sstep(.100, .088, np.abs(x)) * (z > .17); col = mix(col, one * rgb('#260d0b'), maw * .9)
        stripe = sstep(.0320, .0250, np.abs(x + .060 + .10 * (y - 1.85))) * (z > .12) * sstep(1.70, 1.73, y); col = mix(col, one * BLOOD, stripe * .72 * sstep(-.38, -.02, fbm(P, 32, 2)))          # one broad stroke down over the scarred eye
    mats = dict(leather=mix(one * HIDE, one * TAN, sstep(-.05, .35, fbm(P, 7, 4, seed=1)) * .6), strap=one * HIDE * .60, cloth=cloth_col(P, one, GRIME, rgb('#4d4130'), 3), wrap=mix(one * LINEN * .9, one * GRIME, sstep(-.15, .30, fbm(P, 8, 3, seed=8))), bone=mix(one * rgb('#d9caa0'), one * rgb('#7d6844'), sstep(.0, .3, fbm(P, 18, 3)) * .7 + .3 * sstep(1.74, 1.70, y)),
                claw=one * rgb('#241b14'), iron=iron_col(P, one, sstep(.10, .45, c['cav']) * .35) * .8)
    ro = dict(leather=.62, strap=.56, cloth=.92, wrap=.92, bone=.40, claw=.34, iron=.48)
    base = col * sk[:, None] + sum(mats[k] * wt[k][:, None] for k in mats); rough = sk * .56 + sum(ro[k] * wt[k] for k in ro); mud = sstep(.30, .02, y) * sstep(-.2, .2, blot); base = mix(base, one * GRIME * .8, mud * .55)
    base, rough = finish(c, base, rough, freq=12, var=.15, edge=.45, cave=.55, ao=.5)
    return dict(base=base, rough=rough, metal=wt['iron'] * .9)


creature = Creature('orc', bones, [body, head, knot, eyes, axe, plate, helm, keys, belly, skulls, fur, fur2, skirt], shade, ao_dist=.32, slots={
    'main': dict(size=1024, material='orc_body', quality=86),
    'gear': dict(size=1024, material='orc_gear', quality=84, half_orm=True, cull=False),
    'eye': dict(size=64, material='orc_eye', emissive=2.8, pad=2),
    'cloth': dict(size=512, material='orc_cloth', alpha=True, double=True, pad=3, half_orm=True)})
creature.ss = 2
if __name__ == '__main__':
    run(creature)
