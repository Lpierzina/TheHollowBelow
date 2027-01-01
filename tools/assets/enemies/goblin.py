"""Goblins: small, long-eared and round-shouldered, in a ragged hood. Each of them carries both outfits, and the animator hides one:
the archer has a horn-tipped short bow and a quiver of stolen arrows, the raider a round shield, a notched cleaver, an iron cap and a shoulder plate."""
from pipeline import *  # noqa: F401,F403
from paint import *  # noqa: F401,F403

J = dict(hips=(0, .56, -.03), spine=(0, .665, -.040), chest=(0, .80, -.035), neck=(0, .945, -.005), head=(0, 1.02, .03), jaw=(0, 1.02, .07), ear=(.092, 1.09, .025),
         clav=(.045, .915, -.01), uarm=(.150, .900, -.02), farm=(.222, .698, -.045), hand=(.265, .495, .040), fing=(.270, .452, .048),
         thigh=(.085, .54, -.03), shin=(.128, .312, .032), foot=(.115, .085, -.035), toe=(.130, .030, .080))
G = np.array([.243, .428, .055])        # where the left fist holds the bow; in the rest pose the stave lies along +Z, string side up
LIMB, TIP, BRACE = .095, .412, .118     # hinge of the bow limbs, string end along the stave, distance from grip to string
AR = np.array([-.42, .43, -.20]); ARL = .60                                        # nock and length of the arrow, along +Z
bones = [('root', None, (0, 0, 0)), ('hips', 'root', J['hips'])]
for n, p in (('spine', 'hips'), ('chest', 'spine'), ('neck', 'chest'), ('head', 'neck'), ('jaw', 'head')):
    bones.append((n, p, J[n]))
for s, m in (('l', 1), ('r', -1)):
    for n, p in (('ear', 'head'), ('clav', 'chest'), ('uarm', 'clav_' + s), ('farm', 'uarm_' + s), ('hand', 'farm_' + s), ('fing', 'hand_' + s), ('thigh', 'hips'), ('shin', 'thigh_' + s), ('foot', 'shin_' + s), ('toe', 'foot_' + s)):
        x, y, z = J[n]; bones.append((f'{n}_{s}', p, (x * m, y, z)))
bones += [('tail1', 'head', (0, 1.175, -.085)), ('tail2', 'tail1', (0, 1.150, -.175)), ('quiver', 'chest', (-.03, .80, -.150)), ('skirt_f', 'hips', (0, .575, .085)), ('skirt_b', 'hips', (0, .575, -.120)), ('cape_b', 'chest', (0, .915, -.110)),
          ('bow', 'hand_l', tuple(G)), ('bow_u', 'bow', tuple(G + [0, 0, LIMB])), ('bow_d', 'bow', tuple(G - [0, 0, LIMB])), ('string', 'bow', tuple(G + [0, BRACE, 0])), ('arrow', 'root', tuple(AR)),
          ('shield', 'hand_l', tuple(G)), ('blade', 'hand_r', (-G[0], G[1], G[2])), ('cap', 'head', (0, 1.15, .02)), ('pauld', 'uarm_r', (-J['uarm'][0], J['uarm'][1], J['uarm'][2]))]
IX = {b[0]: i for i, b in enumerate(bones)}
A = {k: np.array(v, float) for k, v in J.items()}


# ---------------------------------------------------------------- relief
def skin(p):
    """Leathery, warty hide."""
    w = worley(p, 70, 3); spots = sstep(.05, .30, fbm(p, 9, 2, seed=12))
    return .0024 * (ridge(p, (38, 20, 30), 3, seed=2) - .3) + .0030 * sstep(.34, .08, w[0]) * sstep(.62, .9, w[2]) * spots + fbm(p, 90, 2) * .0007


def leather(p):
    w = worley(p, 105, 5)
    return .0022 * (ridge(p, (14, 9, 14), 3, seed=6) - .35) - .0009 * sstep(.2, .0, w[1] - w[0]) + fbm(p, 60, 2) * .0008


def weave(p):
    return .0030 * ridge(p, (22, 6, 22), 2, seed=9) + .0006 * np.sin(p[:, 0] * 900) * np.sin(p[:, 1] * 900) + fbm(p, 30, 3) * .0016


def wraps(a, b, turns):
    """Cloth strips wound around a limb from a to b."""
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; L = np.linalg.norm(d); d = d / L; R = look(d)

    def f(p):
        q = local(p, a, R); u = q[:, 1] / L * turns + np.arctan2(q[:, 0], q[:, 2]) / 6.2832 + fbm(p, 16, 2) * .22; s = u % 1
        return (.0044 * sstep(0, .16, s) * (1 - .55 * s) - .0014 + weave(p) * .35).astype(F)
    return f


def grain(p):
    return .0011 * ridge(p, (120, 120, 9), 3, seed=4)


def band(prim, grow, c, n, half):
    """A strap: the part of a slightly grown body between two parallel planes."""
    n = np.asarray(n, float); n = (n / np.linalg.norm(n)).astype(F); c = np.asarray(c, F)
    return Prim(lambda p: smax(prim(p) - grow, np.abs((p - c) @ n) - half, .004), prim.t)


# ---------------------------------------------------------------- body
P_ = []
torso = tube([(0, .545, -.025), (0, .655, -.020), (0, .775, -.035), (0, .875, -.030), (0, .935, -.012)], [.112, .122, .118, .112, .062], n=8, k=.04, squash=((0, 0, 1), .84))
belly = ellipsoid((0, .655, .032), (.108, .098, .092)); hunch = ellipsoid((0, .868, -.080), (.118, .082, .070))
trunk = Prim(lambda p: smin(smin(torso(p), belly(p), .05), hunch(p), .05), torso.t)
P_.append(Part('torso', trunk, [('hips', .04), ('spine', .34), ('chest', .66)], k=.03, mat='leather', relief=leather, soft=.05))
P_.append(Part('pelvis', ellipsoid((0, .520, -.025), (.112, .062, .092)), 'hips', k=.02, mat='cloth', relief=weave, soft=.05))
P_.append(Part('belt', band(trunk, .0095, (0, .592, 0), (0, 1, .10), .0175), 'hips', k=.003, mat='strap', relief=leather, soft=.03))
P_.append(Part('buckle', torus((0.012, .588, .1265), (0, -.1, 1), .019, .0042), 'hips', k=.002, mat='metal', soft=.012))
P_.append(Part('pouch', rbox((.082, .545, .098), (.030, .032, .017), .012, euler(-8, 32, 0)), 'hips', k=.004, mat='strap', relief=leather, soft=.02))
P_.append(Part('pouchlid', rbox((.084, .562, .103), (.032, .017, .018), .008, euler(-8, 32, 0)), 'hips', k=.003, mat='leather', relief=leather, soft=.02))
P_.append(Part('sash', band(trunk, .0085, (0, .77, 0), (.62, .78, 0), .0135), [('hips', .04), ('spine', .34), ('chest', .66)], k=.003, mat='strap', relief=leather, soft=.04))
P_.append(Part('neck', tube([(0, .905, -.02), (0, .975, .008), (0, 1.045, .032)], [.060, .046, .050], n=5, k=.02), [('chest', 0), ('neck', .5), ('head', 1)], k=.03, relief=skin, soft=.03))
# arms: bare, stringy, with leather caps and wrapped wrists
sh, el, ha = A['uarm'], A['farm'], A['hand']
arm = tube([sh + [-.03, .01, 0], sh, sh * .55 + el * .45 + [.007, 0, .010], el], [.046, .047, .037, .0285], n=8, k=.02)
fore = tube([el, el * .72 + ha * .28 + [.004, 0, .008], el * .3 + ha * .7, ha], [.029, .0345, .0255, .0205], n=8, k=.02)
P_ += both('uarm', arm, [('clav_l', 0), ('uarm_l', .25)], k=.03, relief=skin, soft=.03)
P_ += both('cap', Prim(lambda p: smax(arm(p) - .0125, (p - (sh * .58 + el * .42).astype(F)) @ norm((el - sh)[None])[0].astype(F) + .008 * np.sin(p[:, 2] * 120 + p[:, 0] * 60), .006), arm.t), [('clav_l', 0), ('uarm_l', .25)], k=.004, mat='leather', relief=leather, soft=.03)
P_ += both('elbow', tube([el + [0, .012, -.002], el + [.004, .008, -.030]], [.0265, .012], k=.01), 'farm_l', k=.016, relief=skin, soft=.025)
P_ += both('fore', fore, 'farm_l', k=.016, relief=skin, soft=.025)
wc = el * .36 + ha * .64; wd = ha - el
P_ += both('bracer', band(fore, .0085, wc, wd, .058), 'farm_l', k=.003, mat='wrap', relief=wraps(el, ha, 9), soft=.02)
# hands, curled as if around the bow
P_ += both('palm', tube([ha + [0, .004, 0], ha + [.004, -.026, .005], ha + [.003, -.050, .012]], [.0205, .0265, .0250], n=5, k=.01, squash=((1, 0, 0), .72)), 'hand_l', k=.014, relief=skin, soft=.016)
for i, z in enumerate((-.0245, -.0085, .0085, .0245)):
    k0 = ha + [.007, -.050, .013 + z]; L = 1 - .10 * abs(i - 1.4)
    fg = [k0, k0 + np.array([.002, -.028 * L, .000]), k0 + np.array([-.020, -.044 * L, .001]), k0 + np.array([-.042, -.030 * L, .002])]
    P_ += both(f'fing{i}', tube(fg, [.0108, .0102, .0094, .0074], n=9, k=.003), 'fing_l', k=.005, relief=skin, soft=.010)
    P_ += both(f'nail{i}', tube([fg[3] + [.003, -.004, 0], fg[3] + [-.008, .008, 0], fg[3] + [-.009, .022, 0]], [.0064, .0050, .0010], n=5, k=.002), 'fing_l', k=.002, mat='claw', soft=.006)
th0 = ha + [-.006, -.016, .030]; tg = [th0, th0 + np.array([-.018, -.014, .012]), th0 + np.array([-.034, -.030, .004])]
P_ += both('thumb', tube(tg, [.0120, .0105, .0080], n=6, k=.004), 'hand_l', k=.010, relief=skin, soft=.010)
# legs: ragged breeches, wrapped shins, big bare feet
hp, kn, an = A['thigh'], A['shin'], A['foot']
thigh = tube([hp + [-.012, .01, 0], hp * .6 + kn * .4 + [.006, 0, .004], hp * .15 + kn * .85, kn], [.074, .067, .047, .040], n=8, k=.02)
shin = tube([kn, kn * .66 + an * .34 + [.003, 0, -.012], kn * .25 + an * .75, an], [.0385, .0405, .0265, .0245], n=8, k=.02)
P_ += both('thigh', thigh, 'thigh_l', k=.03, mat='cloth', relief=weave, soft=.035)
P_ += both('cuff', Prim(lambda p: smax(smin(thigh(p), shin(p), .02) - .0135, np.abs((p - (kn + [0, .004, 0]).astype(F)) @ norm((kn - an)[None])[0].astype(F)) - .034 + .006 * np.sin(np.arctan2(p[:, 0] - F(kn[0]), p[:, 2] - F(kn[2])) * 7), .005)), 'thigh_l', k=.003, mat='cloth', relief=weave, soft=.028)
P_ += both('shin', shin, 'shin_l', k=.012, relief=skin, soft=.028)
P_ += both('shinwrap', band(shin, .0075, kn * .30 + an * .70, an - kn, .062), 'shin_l', k=.003, mat='wrap', relief=wraps(kn, an, 8), soft=.02)
P_ += both('foot', tube([an, (.124, .050, .020), (.130, .033, .082)], [.0265, .0330, .0290], n=6, k=.02, squash=((0, 1, .35), .86)), 'foot_l', k=.014, relief=skin, soft=.022)
P_ += both('heel', ellipsoid((.114, .033, -.058), (.029, .032, .034)), 'foot_l', k=.024, relief=skin, soft=.02)
for i, (dx, z1, r) in enumerate(((-.034, .158, .0185), (-.003, .172, .0165), (.027, .160, .0150))):
    b0 = np.array([.130 + dx * .6, .030, .085]); b1 = np.array([.133 + dx, .022, z1])
    P_ += both(f'toe{i}', tube([b0, (b0 + b1) / 2 + [0, .008, 0], b1], [r * 1.05, r, r * .92], n=6, k=.004), 'toe_l', k=.008, relief=skin, soft=.014)
    P_ += both(f'tcl{i}', tube([b1 + [0, .005, .004], b1 + [0, .006, .022], b1 + [0, -.014, .038]], [r * .62, r * .48, .0014], n=6, k=.002), 'toe_l', k=.003, mat='claw', soft=.008)

# ---------------------------------------------------------------- head
H = []
H.append(Part('skull', ellipsoid((0, 1.105, .040), (.096, .098, .112)), 'head', k=.03, relief=skin, soft=.02))
H.append(Part('face', ellipsoid((0, 1.052, .098), (.076, .080, .066)), 'head', k=.03, relief=skin, soft=.02))
H += both('brow', tube([(0, 1.103, .158), (.034, 1.111, .160), (.070, 1.124, .124), (.086, 1.118, .090)], [.0165, .0190, .0165, .010], n=9, k=.006), 'head', k=.014, relief=skin, soft=.015)
H += both('cheek', ellipsoid((.055, 1.045, .122), (.026, .020, .030), euler(0, 25, 12)), 'head', k=.022, relief=skin, soft=.015)
H.append(Part('nose', tube([(0, 1.098, .150), (0, 1.086, .196), (0, 1.052, .240), (0, 1.012, .246)], [.0175, .0215, .0250, .0135], n=10, k=.008, squash=((1, 0, 0), .86)), 'head', k=.016, relief=skin, soft=.012, mat='nose'))
H += both('nostril', ellipsoid((.0185, 1.046, .226), (.0125, .0125, .0170), euler(-30, 14, 0)), 'head', k=.012, relief=skin, soft=.010, mat='nose')
H.append(Part('muzzle', ellipsoid((0, 1.014, .138), (.052, .024, .040)), 'head', k=.016, relief=skin, soft=.012))
H += both('jawbone', tube([(.066, 1.030, .050), (.050, .990, .100), (.018, .970, .150)], [.020, .021, .019], n=6, k=.01), 'jaw', k=.016, relief=skin, soft=.016)
H.append(Part('chin', ellipsoid((0, .968, .154), (.030, .021, .025)), 'jaw', k=.016, relief=skin, soft=.014))
H.append(Part('mouth', Prim(lambda p: ellipsoid((0, .998, .160), (.055, .0050, .052))(p - np.stack([np.zeros(len(p)), 2.6 * p[:, 0] ** 2, np.zeros(len(p))], 1).astype(F))), k=.006, op='sub'))
H += both('tusk', tube([(.027, .986, .166), (.031, 1.004, .184), (.029, 1.030, .181)], [.0075, .0062, .0013], n=6, k=.002), 'jaw', k=.002, mat='bone', soft=.006)
H += both('fang', tube([(.012, .990, .178), (.013, 1.007, .187)], [.0050, .0012], k=.001), 'jaw', k=.002, mat='bone', soft=.006)
for m in (1, -1):
    H.append(Part('socket', ellipsoid((.040 * m, 1.082, .158), (.0235, .0135, .026), euler(0, 14 * m, 14 * m)), k=.010, op='sub'))
    H.append(Part('hole', ellipsoid((.0165 * m, 1.033, .232), (.0055, .0070, .010), euler(-10, 8 * m, 0)), k=.004, op='sub'))
earp = [(.078, 1.080, .030), (.150, 1.100, .018), (.235, 1.136, -.016), (.335, 1.172, -.072)]
ear = tube(earp, [.034, .0425, .0305, .0035], n=12, k=.02, squash=((.30, -.05, .95), .34)); cup = tube([(.105, 1.088, .046), (.170, 1.109, .036), (.262, 1.148, -.004)], [.018, .026, .007], n=8, k=.01, squash=((.30, -.05, .95), .5))
H += both('ear', ear, 'ear_l', k=.014, relief=skin, soft=.016, mat='ear')
H.append(Part('cup_l', cup, k=.008, op='sub')); H.append(Part('cup_r', mirror(cup), k=.008, op='sub'))
H.append(Part('bite', ellipsoid((-.232, 1.172, -.010), (.017, .016, .03), euler(0, 0, 20)), k=.004, op='sub'))   # an old quarrel
H.append(Part('ring', torus((.232, 1.108, -.012), (.9, .1, .5), .0135, .0030), 'ear_l', k=.001, mat='metal', soft=.004))
for q in P_ + H:
    n = q.name[:-2] if q.name[-2:] in ('_l', '_r') else q.name; s = q.name[-2:] if q.name[-2:] in ('_l', '_r') else ''
    for g, ks in dict(trunk=('torso', 'pelvis', 'sash', 'belt', 'neck'), arm=('uarm', 'elbow', 'fore'), hnd=('palm', 'fing', 'nail', 'thumb'), leg=('thigh', 'cuff'), shn=('shin',), ft=('foot', 'heel', 'toe', 'tcl'), skl=('skull', 'face', 'brow', 'cheek', 'muzzle'), jw=('jawbone', 'chin', 'tusk', 'fang')).items():
        if any(n.startswith(k) for k in ks) and not (g == 'shn' and n == 'shinwrap'):
            q.chart = g + (s if g not in ('trunk', 'skl', 'jw') else '')
body = Body('gob', P_, res=.0050, tris=7600, soft=.03); body.extent = 1.3; body.split = dict(trunk=[(0, .2, 1), (0, .2, -1), (1, 0, .2), (-1, 0, .2), (0, 1, 0), (0, -1, 0)], hnd=4, ft=4)
head = Body('headb', H, res=.0036, tris=3300, soft=.016); head.extent = 1.3; head.density = 1.55; head.split = dict(skl=[(0, .15, 1), (0, .2, -1), (1, 0, 0), (-1, 0, 0)], nose=2)
eyes = Body('eyes', [Part('eye_' + s, ellipsoid((.040 * m, 1.082, .1335), (.0190, .0165, .0170)), 'head', k=0, mat='eye') for m, s in ((1, 'l'), (-1, 'r'))], res=.0026, tris=260, soft=.01, slot='eye'); eyes.extent = 1.3; eyes.keep = .2

# ---------------------------------------------------------------- hood: one thin shell, open at the face, slit for the ears
capE = ellipsoid((0, 1.112, .022), (.122, .124, .136), euler(6)); cowl = ellipsoid((0, .960, -.006), (.128, .072, .118)); nape = tube([(0, 1.05, .0), (0, .95, -.01)], [.100, .108])
tailP = tube([(0, 1.150, -.060), (0, 1.176, -.105), (0, 1.166, -.170), (0, 1.110, -.225), (0, 1.045, -.238)], [.078, .050, .034, .022, .008], n=12, k=.03)


def hood_out(p):
    return smin(smin(smin(capE(p), nape(p), .05), cowl(p), .04), tailP(p), .05)


def hood_fn(p):
    o = hood_out(p); d = np.abs(o + .0045) - .0050
    y = p[:, 1]; hole = ellipsoid((0, 1.050, .215), (.088, .128, .160))(p); d = smax(d, -hole, .008)
    for m in (1, -1):
        d = smax(d, -tube([(.090 * m, 1.082, .030), (.155 * m, 1.100, .018)], [.043, .047], squash=((.30 * m, -.05, .95), .62))(p), .008)
    a = np.arctan2(p[:, 0], p[:, 2]); return smax(d, -(y - (.925 + .012 * np.sin(a * 5 + 1) + .007 * np.sin(a * 11))), .006)


def hood_t(p):
    """0 chest .. 1 head, then 1 .. 3 out along the tail."""
    return (np.interp(p[:, 1], [.93, 1.06], [0, 1]) + 2 * sstep(-.085, -.215, p[:, 2]) * sstep(.98, 1.03, p[:, 1])).astype(F)


hood = Body('hood', [Part('hoodp', Prim(hood_fn, hood_t), [('chest', 0), ('neck', .5), ('head', 1), ('tail1', 2), ('tail2', 2.75)], k=0, mat='hood', relief=lambda p: weave(p) + .0022 * ridge(p, (12, 5, 9), 3, seed=3), soft=.02)], res=.0046, tris=2300, soft=.02); hood.extent = 1.3
hood.split = dict(hoodp=[(1, .1, .1), (-1, .1, .1), (0, .5, -1), (0, -.8, 1)])

# ---------------------------------------------------------------- bow, arrow, quiver
def stave(a, s):
    return G + np.array([0, s, a])


curve = [(0, 0), (.055, .001), (.120, .006), (.220, .034), (.320, .082), (.392, .119), (.428, .118), (.452, .102)]
B_ = [Part('grip', tube([stave(-.052, 0), stave(0, -.002), stave(.052, 0)], [.0135, .0145, .0135], n=5, k=.01), 'bow', k=.003, mat='strap', relief=wraps(stave(-.05, 0), stave(.05, 0), 7), soft=.01)]
for m, bn in ((1, 'bow_u'), (-1, 'bow_d')):
    pts = [stave(a * m, s) for a, s in curve]
    B_.append(Part('limb' + bn, tube(pts[1:7], [.0112, .0125, .0120, .0098, .0078, .0070], n=16, k=.006, squash=((1, 0, 0), 1.35)), [('bow', 0), (bn, .18)], k=.004, mat='wood', relief=grain, soft=.012))
    B_.append(Part('tip' + bn, tube(pts[5:], [.0088, .0085, .0024], n=7, k=.003), bn, k=.003, mat='bone', soft=.008))
    for a in (.150, .262):
        s = np.interp(a, [c[0] for c in curve], [c[1] for c in curve]); t = np.array([0, np.interp(a + .02, [c[0] for c in curve], [c[1] for c in curve]) - s, .02 * m])
        B_.append(Part(f'lash{a}{bn}', cyl(stave(a * m, s), t, .0165, .0090, .003), bn, k=.002, mat='wrap', relief=wraps(stave(a * m, s) - t, stave(a * m, s) + t, 6), soft=.008))
for q in B_:
    q.chart = 'limb' + ('u' if 'bow_u' in q.name else 'd' if 'bow_d' in q.name else 'g')
bow = Body('bowb', B_, res=.0036, tris=1000, soft=.01); bow.extent = 1.2; bow.density = 1.1; bow.split = dict(limbu=2, limbd=2, limbg=2)
shaft = Part('shaft', tube([AR, AR + [0, 0, ARL - .03]], [.0050, .0050]), 'arrow', k=.002, mat='wood', soft=.005)
point = Part('point', tube([AR + [0, 0, ARL - .055], AR + [0, 0, ARL - .042], AR + [0, 0, ARL]], [.0052, .0125, .0010], squash=((1, 0, 0), .42)), 'arrow', k=.002, mat='flint', soft=.005)
arrow = Body('arrowb', [shaft, point], res=.0034, tris=160, soft=.006); arrow.extent = 1.2; arrow.split = dict(shaft=2, point=2)
QA, QB = np.array([.070, .640, -.150]), np.array([-.105, .955, -.172]); QD = (QB - QA) / np.linalg.norm(QB - QA)
qt = tube([QA, QA * .5 + QB * .5, QB], [.036, .043, .0475], n=5); R_ = np.random.RandomState(4); sticks = []
Q_ = [Part('tubeq', Prim(lambda p: smax(qt(p), -(tube([QA + QD * .03, QB + QD * .09], [.028, .041])(p)), .004)), 'quiver', k=0, mat='leather', relief=leather, soft=.02)]
for u in (.10, .52, .97):
    Q_.append(Part(f'hoop{u}', band(qt, .0050, QA + (QB - QA) * u, QD, .0100), 'quiver', k=.002, mat='strap', relief=leather, soft=.01))
for i, (a, r, e, tilt) in enumerate(((.4, .022, .150, .10), (1.7, .020, .118, .14), (2.9, .024, .163, .08), (4.1, .019, .135, .16), (5.3, .022, .105, .12))):
    X = look(QD).astype(float); o = X[:, 0] * np.cos(a) * r + X[:, 2] * np.sin(a) * r; end = QB + o * (1 + tilt * 6) + QD * e; sticks.append((QB + o * .5 - QD * .06, end))
    Q_.append(Part(f'stick{i}', tube([QB + o * .5 - QD * .06, end], [.0046, .0046]), 'quiver', k=.001, mat='wood', soft=.004))
for q in Q_:
    q.chart = 'q' + q.name[:4] if q.name[0] != 's' else q.name
quiver = Body('quiverb', Q_, res=.0040, tris=1500, soft=.01); quiver.extent = 1.2; quiver.split = dict(qtube=4)


# ---------------------------------------------------------------- the raider's outfit
SC = G + np.array([.052, 0, 0]); SR = .215        # the shield stands off the back of the fist, its face to +X


def dish(p):
    """Height of the shield's face over its rim: it bulges towards whoever hits it."""
    r2 = ((p[:, 1] - SC[1]) ** 2 + (p[:, 2] - SC[2]) ** 2) / SR ** 2; return .038 * (1 - r2)


def board(p):
    y, z = p[:, 1] - SC[1], p[:, 2] - SC[2]; r = np.hypot(y, z); a = np.arctan2(y, z)
    d = np.abs(p[:, 0] - SC[0] - dish(p)) - .0075; d = smax(d, r - SR + .004 + .003 * np.sin(a * 9), .004)
    bite = np.minimum(np.hypot(y - .205, z - .070) - .030, np.hypot(y + .150, z - .165) - .022); return smax(d, -bite, .004)          # somebody's axe was here


def planks(p):
    z = p[:, 2] - SC[2] + .004 * np.sin(p[:, 1] * 21); u = z / .0615 + .5; f = np.abs(u - np.round(u)) * .0615
    gash = sum(sstep(.0055, .0, np.abs((p[:, 1] - SC[1] - cy) * np.cos(t) - (p[:, 2] - SC[2] - cz) * np.sin(t))) * sstep(L, L * .6, np.abs((p[:, 1] - SC[1] - cy) * np.sin(t) + (p[:, 2] - SC[2] - cz) * np.cos(t))) for cy, cz, t, L in ((.09, -.07, .7, .075), (.06, -.05, .7, .055), (-.08, .03, -.5, .060)))
    return .0045 * sstep(0, .0045, f) + .0016 * ridge(p, (40, 9, 130), 3, seed=6) - .0042 * gash


K_ = [Part('board', Prim(board), 'shield', k=0, mat='plank', relief=planks, soft=.006)]
K_.append(Part('rim', Prim(lambda p: smax(np.hypot(np.hypot(p[:, 1] - SC[1], p[:, 2] - SC[2]) - SR + .004, (p[:, 0] - SC[0]) * .8) - .0125, -(np.hypot(p[:, 1] - SC[1] - .205, p[:, 2] - SC[2] - .070) - .026), .004)), 'shield', k=.002, mat='iron', relief=lambda p: fbm(p, 55, 3) * .0022, soft=.006))
K_.append(Part('boss', Prim(lambda p: smin(ellipsoid(SC + [.036, 0, 0], (.034, .056, .056))(p), cyl(SC + [.040, 0, 0], (1, 0, 0), .072, .0055, .002)(p), .006)), 'shield', k=.002, mat='iron', relief=lambda p: fbm(p, 45, 3) * .0026, soft=.006))
K_.append(Part('spike', cone(SC + [.060, 0, 0], SC + [.118, .004, 0], .0150, .0016), 'shield', k=.006, mat='iron', soft=.006))
for i in range(8):
    a = i * .7854 + .2; K_.append(Part(f'stud{i}', sphere(SC + np.array([.014 if i % 2 else .012, np.sin(a) * (SR - .028), np.cos(a) * (SR - .028)]), .0105), 'shield', k=.002, mat='iron', soft=.004))
K_.append(Part('bar', tube([SC + [.012, 0, -.085], SC + [-.050, 0, -.055], SC + [-.052, 0, .055], SC + [.012, 0, .085]], [.0090, .0095, .0095, .0090], n=9, k=.004), 'shield', k=.003, mat='strap', soft=.008))
KH = np.array([-G[0], G[1], G[2]])             # the cleaver lies along +Z from the right fist, edge down


def cleaver(p):
    x, y, z = (p - KH.astype(F)).T; back = .024 - .16 * clamp(z - .24, 0, 1) ** 1.5 * 2; u = clamp((z - .075) / .30)
    low = -.030 - .052 * u ** 1.3 + .020 * sstep(.345, .400, z) * 2.2; d = np.maximum(y - back, low - y); d = smax(d, .070 - z, .006); d = smax(d, (z - .395) * .9 - .35 * (y + .02), .006)
    for zn, r in ((.165, .0090), (.212, .0065), (.300, .0110)): d = smax(d, -(np.hypot(y - (low + .002), z - zn) - r), .002)          # notches nobody ever ground out
    d = smax(d, -(np.hypot(y - .002, z - .345) - .0100), .002); edge = clamp((y - low) / .030); return smax(d, np.abs(x) - (.0008 + .0046 * edge), .0015)


K_.append(Part('blade', Prim(cleaver), 'blade', k=0, mat='steel', relief=lambda p: fbm(p, 60, 3) * .0012 - .0010 * sstep(.25, .05, worley(p, 75, 4)[0]), soft=.004))
K_.append(Part('tang', rbox(KH + [0, -.002, .075], (.0095, .030, .0120), .004), 'blade', k=.002, mat='iron', soft=.005))
K_.append(Part('haft', tube([KH + [0, -.002, -.070], KH, KH + [0, 0, .070]], [.0150, .0135, .0140], n=6, k=.006, squash=((1, 0, 0), .85)), 'blade', k=.003, mat='wrap', relief=wraps(KH + [0, 0, -.07], KH + [0, 0, .07], 9), soft=.006))
K_.append(Part('pommel', ellipsoid(KH + [0, -.004, -.080], (.0165, .0200, .0140)), 'blade', k=.003, mat='iron', soft=.005))
capS = ellipsoid((0, 1.118, .000), (.141, .142, .172), euler(6))


def cap_fn(p):
    o = capS(p); d = np.abs(o + .002) - .0055; a = np.arctan2(p[:, 0], p[:, 2] - .02); return smax(d, (1.152 - .030 * np.cos(a) * .6 + .30 * (p[:, 2] - .02) * .25 - p[:, 1]), .004)


K_.append(Part('cap', Prim(cap_fn), 'cap', k=0, mat='iron', relief=lambda p: fbm(p, 26, 3) * .0050 + .0020 * sstep(.3, .1, worley(p, 34, 7)[0]), soft=.008))
K_.append(Part('capband', Prim(lambda p: smax(np.abs(capS(p) - .002) - .0075, np.abs(p[:, 1] - (1.160 - .018 * np.cos(np.arctan2(p[:, 0], p[:, 2] - .02)) + .075 * (p[:, 2] - .02))) - .0120, .004)), 'cap', k=.002, mat='steel', relief=lambda p: fbm(p, 40, 3) * .002, soft=.006))
K_.append(Part('comb', Prim(lambda p: smax(np.abs(capS(p) - .004) - .0085, np.maximum(np.abs(p[:, 0]) - .0115, 1.16 - p[:, 1]), .003)), 'cap', k=.002, mat='steel', soft=.006))
K_.append(Part('nasal', tube([(0, 1.158, .170), (0, 1.128, .185), (0, 1.096, .202)], [.0165, .0140, .0100], n=6, k=.004, squash=((0, .35, 1), .42)), 'cap', k=.004, mat='steel', soft=.006))
K_.append(Part('crest', cone((0, 1.245, .010), (-.012, 1.335, -.030), .0210, .0016), 'cap', k=.008, mat='iron', soft=.006))
pc = np.array([-.168, .905, -.020]); pS = ellipsoid(pc, (.066, .060, .074), euler(0, 0, -24))
for i, (dy, g) in enumerate(((.0, .010), (-.030, .004))):
    K_.append(Part(f'pauld{i}', Prim(lambda p, dy=dy, g=g: smax(np.abs(pS(p - np.array([-dy * .3, dy, 0], F)) - g) - .0052, (pc[1] - .012 + dy - p[:, 1]) * .75 + (p[:, 0] - pc[0] - .020) * .70, .004)), 'pauld', k=.001, mat='iron', relief=lambda p: fbm(p, 38, 3) * .0034, soft=.006))
K_.append(Part('pspike', cone(pc + [-.020, .066, .0], pc + [-.052, .128, -.006], .0150, .0014), 'pauld', k=.006, mat='iron', soft=.006))
for q in K_:
    q.chart = dict(board='brd', rim='rim', boss='bos', spike='bos', bar='bar', blade='bld', tang='bld', haft='hft', pommel='hft', cap='cap', capband='cap', comb='cap', nasal='cap', crest='cre', pauld0='pa0', pauld1='pa1', pspike='pas').get(q.name, q.name)
kit = Body('kit', K_, res=.0036, tris=5200, soft=.006, slot='kit'); kit.extent = 1.3; kit.keep = .0006
kit.split = dict(brd=[(1, 0, 0), (-1, 0, 0)], bld=[(1, 0, 0), (-1, 0, 0)], cap=[(0, 1, .6), (0, 1, -.6), (0, -1, 0)], rim=4, pa0=[(0, 1, 0), (0, -1, 0)], pa1=[(0, 1, 0), (0, -1, 0)])


# ---------------------------------------------------------------- cloth, feathers, string
def ring_sheet(name, collar, hem, bulge, na, nb, w, tag, fold=.016, gap=0.0):
    """A skirt or cape of cloth around the body. collar/hem/bulge: (y, rx, rz, dz)."""
    V, U, W = [], [], []
    for i in range(na):
        a = (gap + (1 - 2 * gap) * i / (na - 1)) * 2 * np.pi        # starts and ends at the front
        for j in range(nb):
            t = j / (nb - 1); c = [(1 - t) ** 2 * collar[k] + 2 * t * (1 - t) * bulge[k] + t * t * hem[k] for k in range(4)]
            f = 1 + (np.sin(a * 7 + 1) * fold + np.sin(a * 13 + 2) * fold * .6) * t / .12; V.append((np.sin(a) * c[1] * f, c[0], np.cos(a) * c[2] * f + c[3])); U.append((i / (na - 1), t, tag))
            ww = np.zeros(len(bones))
            for b, x in w(a, t).items():
                ww[IX[b]] += x
            W.append(ww / ww.sum())
    f = []
    for i in range(na - 1):
        for j in range(nb - 1):
            p, q, r, s = i * nb + j, i * nb + j + 1, (i + 1) * nb + j + 1, (i + 1) * nb + j; f += [(p, q, r), (p, r, s)]
    s = Sheet(name, V, f, U, np.array(W), slot='cloth'); s.relief = lambda c: .005 * ridge(np.stack([c[:, 0] * 3, c[:, 1] * .4, c[:, 2]], 1).astype(F), (6, 1.4, 3), 2, seed=5); return s


def cape_w(a, t):
    side = abs(np.sin(a)) ** 1.5; back = max(0, -np.cos(a)) ** 1.5; s = 'l' if np.sin(a) > 0 else 'r'
    return {'chest': 1 - .55 * side * (.4 + .6 * t) - .8 * back * t + 1e-3, 'clav_' + s: .35 * side * (.4 + .6 * t), 'uarm_' + s: .30 * side * t, 'cape_b': .8 * back * t}


def skirt_w(a, t):
    side = abs(np.sin(a)); s = 'l' if np.sin(a) > 0 else 'r'; f = 'skirt_f' if np.cos(a) > 0 else 'skirt_b'
    return {'hips': max(0, 1 - 1.4 * t) + 1e-3, f: min(1, 1.4 * t) * (1 - .75 * side), 'thigh_' + s: min(1, 1.4 * t) * .75 * side}


cape = ring_sheet('cape', (.952, .108, .100, -.008), (.735, .232, .190, -.030), (.905, .235, .195, -.030), 33, 6, cape_w, 0, fold=.013)
skirt = ring_sheet('skirt', (.592, .124, .114, -.012), (.375, .182, .172, -.020), (.500, .152, .140, -.014), 31, 5, skirt_w, 1, fold=.014, gap=.035)


def feathers():
    V, Fs, U, W = [], [], [], []

    def vane(c0, c1, out, bone, k):
        b = len(V); n = 3
        for i in range(n):
            u = i / (n - 1); p = c0 + (c1 - c0) * u
            for j in range(2):
                V.append(p + out * (j * (.0195 if i else .0110) + .001)); U.append((u, j, 2 + k)); w = np.zeros(len(bones)); w[IX[bone]] = 1; W.append(w)
        for i in range(n - 1):
            q = b + i * 2; Fs.extend([(q, q + 1, q + 3), (q, q + 3, q + 2)])
    for k, (a, b) in enumerate(sticks):
        d = (b - a) / np.linalg.norm(b - a); X = look(d).astype(float)
        for i in range(3):
            an_ = i * 2.0944 + k; vane(b - d * .068, b - d * .010, X[:, 0] * np.cos(an_) + X[:, 2] * np.sin(an_), 'quiver', k)
    for i in range(3):
        an_ = i * 2.0944 + 1.57; vane(AR + [0, 0, .078], AR + [0, 0, .016], np.array([np.cos(an_), np.sin(an_), 0]), 'arrow', 7)
    s = Sheet('fletch', V, Fs, U, np.array(W), slot='cloth'); s.density = 1.6; s.flat = True; return s


def cord():
    """Two crossed ribbons from tip to tip through the nock point."""
    V, Fs, U, W = [], [], [], []; pts = [(-TIP, 'bow_d'), (-TIP * .5, None), (0, 'string'), (TIP * .5, None), (TIP, 'bow_u')]
    for k, side in enumerate(((1, 0, 0), (0, 1, 0))):
        b = len(V)
        for a, bn in pts:
            for s in (-1, 1):
                V.append(stave(a, BRACE) + np.array(side) * .0021 * s); U.append((a / TIP * .5 + .5, s * .5 + .5, 9)); w = np.zeros(len(bones))
                if bn:
                    w[IX[bn]] = 1
                else:
                    w[IX['string']] = .5; w[IX['bow_u' if a > 0 else 'bow_d']] = .5
                W.append(w)
        for i in range(len(pts) - 1):
            q = b + i * 2; Fs += [(q, q + 1, q + 3), (q, q + 3, q + 2)]
    s = Sheet('cord', V, Fs, U, np.array(W), slot='cloth'); s.flat = True; return s


def torn(u, v, w):
    q = np.stack([u * 3.2, v * .6, w], 1).astype(F); n1 = fbm(q, (8, 1.2, 3), 2, seed=3); n2 = fbm(q, (26, 3.6, 3), 2, seed=9); hole = fbm(q, (11, 13, 3), 3, seed=21) + .10 * v
    hem = .80 + .42 * n1 + .34 * n2 + .07 * np.sin(u * 75); a = ((v < hem) & ((hole < .27) | (v < .25))).astype(F)
    vane = np.abs(v) < .93 - .10 * np.sin(u * 40) ** 8 * (v > .4) - .5 * sstep(.85, 1, u) * v          # feather edge with a few splits
    return np.where(w < 1.5, a, np.where(w < 8.5, vane.astype(F), 1)).astype(F)


# ---------------------------------------------------------------- paint
MOSS, OLIVE, SHADOW, SALLOW, RAW = rgb('#4f6130'), rgb('#6a7a3c'), rgb('#26301b'), rgb('#8d8b4c'), rgb('#93503a')
HIDE, TAN, SOOT = rgb('#4a3222'), rgb('#7a5636'), rgb('#1f1712')
RUST, MADDER = rgb('#6d3021'), rgb('#8c4a2b')
LINEN, GRIME = rgb('#8f8262'), rgb('#4b4433')


def cloth_col(P, one, a, b, seed):
    c = mix(one * a, one * b, sstep(-.12, .30, fbm(P, 11, 4, seed=seed))); return mix(c, one * SOOT, sstep(.02, .34, fbm(P, 6, 3, seed=seed + 5)) * .55)


def shade(c):
    P = c['P']; b = c['body']; n = len(P); one = np.ones((n, 1), F); x, y, z = P.T
    if isinstance(b, Sheet):
        u, v, w = c['uvw'].T; q = np.stack([u * 3.2, v * .6, w], 1).astype(F); al = torn(u, v, w); hem = 1 - torn(u, v + .05, w)
        if b.name == 'cape':
            base = cloth_col(P, one, RUST, MADDER, 7)
        elif b.name == 'skirt':
            base = cloth_col(P, one, GRIME * .85, HIDE * 1.1, 3)
        elif b.name == 'fletch':
            base = mix(one * rgb('#c9bfa3'), one * rgb('#3b3128'), sstep(.3, .7, np.sin(u * 17 + w * 5) * .5 + .5) * .8); base = np.where((w % 2 < 1)[:, None], base, mix(base, one * RUST, np.full(n, .75, F)))
        else:
            base = one * rgb('#b9ab86')
        base = tone(base, 1 + fbm(q, (30, 9, 3), 3) * .7); base = mix(base, one * LINEN * .7, clamp(hem) * .35 * (w < 1.5))
        return dict(base=clamp(base, .01), rough=np.full(n, .86, F), alpha=al, emi=np.zeros((n, 3), F), ao=clamp(.55 + .6 * v, 0, 1).astype(F) if b.name in ('cape', 'skirt') else np.ones(n, F))
    if b.name == 'eyes':
        ex, ey = np.abs(x) - .0385, y - 1.0815; r = np.hypot(ex, ey) / .0165; col = mix(one * rgb('#f0c21e'), one * rgb('#d8560c'), sstep(.35, 1, r)); slit = np.exp(-(ex / .0024) ** 2) * sstep(.0135, .008, np.abs(ey))
        lit = (1 - slit) * sstep(1.25, .8, r); return dict(base=col * (.55 * (1 - slit) + .02)[:, None], rough=np.full(n, .18, F), emi=(col * lit[:, None] * .8).astype(F), ao=np.ones(n, F))
    M = c['mat']; blot = fbm(P, 9, 4, seed=4)
    if b.name == 'hood':
        base = cloth_col(P, one, RUST, MADDER, 7); base = mix(base, one * SOOT, sstep(.0, -.006, hood_out(P) + .0045) * .55); rough = np.full(n, .88, F)
        pq = np.abs(np.stack([z - .055, y - 1.165], 1) @ np.array([[.94, -.34], [.34, .94]], F)); edge_ = np.maximum(pq[:, 0], pq[:, 1]); patch = sstep(.0305, .0290, edge_) * (x > .04)
        base = mix(base, cloth_col(P, one, GRIME, HIDE * 1.3, 11), patch * .9); th = sstep(.0030, .0016, np.abs(np.abs(edge_ - .0285))) * (x > .04) * (np.sin((z + y) * 420) > -.2) + sstep(.0058, .0044, np.abs(x)) * (np.sin((z - y) * 300) > .25) * (y > 1.05)
        base = mix(base, one * LINEN * .9, clamp(th) * .75)
        base, rough = finish(c, base, rough, freq=20, var=.14, edge=.55, cave=.45, ao=.45, edge_col=LINEN * .75); return dict(base=base, rough=rough)
    if b.name == 'kit':
        ir, st, pk, wr, sr = M('iron'), M('steel'), M('plank'), M('wrap'), M('strap'); rust = sstep(.02, .34, fbm(P, 24, 4, seed=5)); worn = edges(c, .16, .48) * sstep(-.25, .15, fbm(P, 30, 2, seed=13))
        iron = mix(one * rgb('#35343a'), one * rgb('#6e3a1e'), rust * .70); iron = mix(iron, one * rgb('#9b9a98'), worn * .65)
        steel = mix(one * rgb('#6f7275'), one * rgb('#57422f'), rust * .60); ky, kz = y - KH[1], z - KH[2]; keen = st * (P[:, 0] < 0) * (y < .7) * sstep(.030, .012, ky - (-.030 - .052 * clamp((kz - .075) / .30) ** 1.3)); steel = mix(steel, one * rgb('#d6d9da'), keen * .85)
        sy, sz = y - SC[1], z - SC[2]; r = np.hypot(sy, sz); a = np.arctan2(sy, sz); wood = mix(one * rgb('#6a4a2c'), one * rgb('#2f1f14'), sstep(.50, .85, ridge(P, (40, 7, 130), 2, seed=6))); wood = tone(wood, 1 + .35 * np.sin(np.round((sz + .004 * np.sin(y * 21)) / .0615 + .5) * 4.1))
        spiral = np.abs(((r / .058 - a / 6.2832) % 1) - .5) * 2; mark = sstep(.48, .62, spiral) * sstep(.196, .186, r) * sstep(.060, .070, r) * (P[:, 0] > SC[0] - .002) * sstep(-.24, .06, fbm(P, 26, 3, seed=8)) * (1 - crevice(c, .03, .2)); wood = mix(wood, one * rgb('#8e2b1a'), mark * .85)          # a red coil, painted by thumb
        base = iron * ir[:, None] + steel * st[:, None] + wood * pk[:, None] + mix(one * HIDE, one * SOOT, sstep(-.1, .3, fbm(P, 20, 3)) * .5) * (wr + sr)[:, None]
        base, rough = finish(c, base, ir * (.48 + .25 * rust) + st * (.34 + .3 * rust - .1 * keen) + pk * .74 + (wr + sr) * .7, freq=24, var=.14, edge=.40, cave=.60, ao=.5); return dict(base=base, rough=rough, metal=clamp(ir * (.85 - .55 * rust) + st * (.95 - .4 * rust)))
    wt = {k: M(k) for k in ('leather', 'strap', 'cloth', 'wrap', 'bone', 'claw', 'metal', 'wood', 'flint', 'nose', 'ear')}; sk = clamp(1 - sum(v for k, v in wt.items() if k not in ('nose', 'ear')))
    col = mix(one * MOSS, one * OLIVE, sstep(-.15, .25, blot)); col = mix(col, one * SHADOW, sstep(.05, .40, fbm(P, 6, 3, seed=9)) * .65); col = mix(col, one * SALLOW, sstep(.10, .4, fbm(P, 15, 3, seed=2)) * .45)
    red = clamp(wt['nose'] * .55 + wt['ear'] * (.35 + .5 * sstep(.18, .33, np.abs(x))) + np.exp(-((np.abs(x) - .055) ** 2 + (y - 1.045) ** 2 + (z - .14) ** 2) / .0012) * .30 * (b.name == 'headb')); col = mix(col, one * RAW, red * .62 * sstep(-.35, .15, blot))
    if b.name == 'headb':
        cy = 1.082; col = mix(col, one * SOOT, np.exp(-(((np.abs(x) - .040) / .026) ** 2 + ((y - cy) / .017) ** 2 + ((z - .150) / .03) ** 2)) * .75)
        maw = np.exp(-((y - .998 - 2.6 * x * x) / .0050) ** 2) * sstep(.056, .048, np.abs(x)) * (z > .10); col = mix(col, one * rgb('#2a100e'), maw * .9)
        paint = sstep(.0052, .0035, np.abs(y - 1.052 + .10 * (np.abs(x) - .05))) * sstep(.030, .038, np.abs(x)) * sstep(.090, .080, np.abs(x)) * (z > .06) + sstep(.0052, .0035, np.abs(y - 1.036 + .10 * (np.abs(x) - .05))) * sstep(.036, .044, np.abs(x)) * sstep(.084, .074, np.abs(x)) * (z > .06)
        col = mix(col, one * rgb('#cfc6ae'), clamp(paint) * .62 * sstep(-.25, .05, fbm(P, 45, 2)))      # two strokes of chalk on each cheek
    foot = sstep(.10, .02, y) * sstep(-.2, .2, blot); col = mix(col, one * SOOT, foot * .55)
    mats = dict(leather=mix(one * HIDE, one * TAN, sstep(-.05, .35, fbm(P, 12, 4, seed=1)) * .65), strap=one * HIDE * .62, cloth=cloth_col(P, one, GRIME, rgb('#5a4c36'), 3), wrap=mix(one * LINEN, one * GRIME, sstep(-.15, .30, fbm(P, 14, 3, seed=8))),
                bone=mix(one * rgb('#d8caa4'), one * rgb('#8c7a58'), sstep(-.1, .3, fbm(P, 30, 3))), claw=one * rgb('#2a2018'), metal=one * rgb('#a0713a'), wood=mix(one * rgb('#6b4526'), one * rgb('#3a2415'), sstep(.55, .85, ridge(P, (120, 120, 9), 2, seed=4))), flint=one * rgb('#5b6066'))
    ro = dict(leather=.62, strap=.55, cloth=.90, wrap=.90, bone=.42, claw=.32, metal=.38, wood=.58, flint=.30)
    base = col * sk[:, None] + sum(mats[k] * wt[k][:, None] for k in mats); rough = sk * .55 + sum(ro[k] * wt[k] for k in ro)
    if b.name == 'gob':          # stitches down the front of the jerkin and its worn lower edge
        st = wt['leather'] * sstep(.0032, .0018, np.abs(np.abs(x) - .008 - .003 * np.sin(y * 260))) * (z > .02) * (y > .61); base = mix(base, one * LINEN * .8, st * .8)
    base, rough = finish(c, base, rough, freq=20, var=.15, edge=.50, cave=.55, ao=.5)
    return dict(base=base, rough=rough, metal=wt['metal'] * .8)


creature = Creature('goblin', bones, [body, head, hood, bow, quiver, arrow, kit, eyes, cape, skirt, feathers(), cord()], shade, ao_dist=.22, slots={
    'main': dict(size=1024, material='goblin_body'),
    'kit': dict(size=512, material='goblin_kit'),
    'eye': dict(size=64, material='goblin_eye', emissive=2.6, pad=2),
    'cloth': dict(size=512, material='goblin_cloth', alpha=True, double=True, pad=3)})
creature.ss = 2
if __name__ == '__main__':
    run(creature)
