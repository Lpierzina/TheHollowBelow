"""Hollow Stalker: gaunt ambusher that walks on its knuckles behind a carved-looking bone face and a torn membrane mantle."""
from pipeline import *  # noqa: F401,F403
from paint import *  # noqa: F401,F403

J = dict(hips=(0, .93, -.36), spine1=(0, 1.0, -.20), spine2=(0, 1.09, -.03), chest=(0, 1.15, .13), neck1=(0, 1.20, .30), neck2=(0, 1.235, .42), head=(0, 1.235, .53), jaw=(0, 1.13, .585),
         clav=(.05, 1.23, .16), uarm=(.185, 1.18, .19), farm=(.345, .76, .05), hand=(.305, .175, .40), fing1=(.31, .095, .475), fing2=(.315, .060, .575),
         thigh=(.110, .90, -.35), shin=(.205, .57, -.08), foot=(.175, .28, -.50), toe=(.185, .055, -.36))
bones = [('root', None, (0, 0, 0)), ('hips', 'root', J['hips'])]
for n, p in (('spine1', 'hips'), ('spine2', 'spine1'), ('chest', 'spine2'), ('neck1', 'chest'), ('neck2', 'neck1'), ('head', 'neck2'), ('jaw', 'head')):
    bones.append((n, p, J[n]))
MANT = {'c': [(0, 1.31, .02), (0, 1.27, -.24), (0, 1.16, -.50)], 'l': [(.20, 1.27, .10), (.33, 1.12, .02), (.41, .90, -.06)]}
for s, m in (('l', 1), ('r', -1)):
    for n, p in (('clav', 'chest'), ('uarm', 'clav_' + s), ('farm', 'uarm_' + s), ('hand', 'farm_' + s), ('fing1', 'hand_' + s), ('fing2', 'fing1_' + s), ('thigh', 'hips'), ('shin', 'thigh_' + s), ('foot', 'shin_' + s), ('toe', 'foot_' + s)):
        x, y, z = J[n]; bones.append((f'{n}_{s}', p, (x * m, y, z)))
for k, m in (('c', 1), ('l', 1), ('r', -1)):
    par = 'chest'
    for i, (x, y, z) in enumerate(MANT['c' if k == 'c' else 'l']):
        bones.append((f'mant_{k}{i + 1}', par, (x * m, y, z))); par = f'mant_{k}{i + 1}'
MANE = (('mane1', 'spine2', (0, 1.24, -.01)), ('mane2', 'chest', (0, 1.31, .14)), ('mane3', 'neck1', (0, 1.265, .30)), ('mane4', 'neck2', (0, 1.295, .43)))          # quills that lie flat until it is roused
bones += list(MANE)
A = {k: np.array(v, float) for k, v in J.items()}


# ---------------------------------------------------------------- relief
def hide(p):
    """Dry, creased skin: folds plus fine cross-hatching."""
    f = ridge(p, (26, 11, 15), 3, seed=2); w = worley(p, 95, 5)
    return .0030 * (f - .3) - .0011 * sstep(.22, .0, w[1] - w[0]) + fbm(p, 60, 2) * .0010


def sinew(p):
    return .0036 * ridge(p, (34, 7, 16), 2, seed=6) + hide(p) * .6


def bone_relief(p):
    """Weathered bone: grain, hairline cracks, pits."""
    g = fbm(p, (120, 30, 60), 3, seed=4) * .0011; cr = ridge(p, (15, 9, 12), 3, seed=8)
    w = worley(p, 120, 2)
    return g - .0026 * sstep(.74, .90, cr) - .0014 * sstep(.3, .1, w[0]) * sstep(0, .2, fbm(p, 18, 2, seed=5))


# ---------------------------------------------------------------- face
FC = np.array([0, 1.215, .690]); FY = np.array([0, .94, -.34]); FR = look(FY, (0, .34, .94))
if FR[2, 2] < 0:
    FR = FR * vec(-1, 1, -1)
OUT_Y = [-.245, -.225, -.17, -.10, -.02, .045, .085, .12, .16]; OUT_W = [.012, .030, .044, .066, .100, .122, .120, .100, .060]


def face_surf(x, y):
    """Height of the mask front: domed, with a nasal keel, brow shelf and hollow cheeks."""
    ax = np.abs(x)
    z = -2.6 * x * x - .55 * y * y - 3.0 * np.maximum(-.12 - y, 0) ** 2
    z = z + .020 * np.exp(-(x / .016) ** 2) * sstep(.09, -.02, y)
    z = z + .026 * np.exp(-((y - .052 - .25 * ax) / .020) ** 2) * sstep(.012, .04, ax)
    z = z - .024 * np.exp(-((ax - .058) / .026) ** 2 - ((y + .055) / .045) ** 2)
    return z


def engrave(x, y):
    """Shallow grooves following the eye sockets: 0 groove .. 1 plain."""
    ax = np.abs(x); r = np.hypot((ax - .052) * .9, (y - .012 - .30 * (ax - .052)) * 1.5)
    ring = np.abs(((r - .046) / .0135) % 1 - .5) * 2; m = sstep(.043, .048, r) * sstep(.088, .082, r) * sstep(-.03, .03, y + .06)
    vert = np.exp(-((ax - .012 - .10 * np.maximum(y, 0)) / .0026) ** 2) * sstep(.05, .07, y)
    return np.maximum((1 - sstep(.10, .42, ring)) * m, vert)


def mask_fn(p):
    q = local(p, FC, FR); x, y, z = q[:, 0], q[:, 1], q[:, 2]; ax = np.abs(x)
    w = np.interp(y, OUT_Y, OUT_W) + .004 * np.sin(y * 130 + np.sign(x) * 1.3) * sstep(-.1, .1, y) + .003 * np.sin(y * 63 + x * 9)
    d = np.abs(z - face_surf(x, y) + .012) - .013
    o = np.maximum((ax - w) * .85, np.maximum(-.25 - y, y - .165))
    # chipped edge, asymmetric on purpose
    chip = length(q - vec(-.118, -.01, -.03)) - .020
    return smax(smax(d * .9, o, .012), -chip, .006)


mask = Prim(mask_fn)


def fpt(x, y, dz=0.0):
    return FC + FR.astype(float) @ np.array([x, y, float(face_surf(np.array([x]), np.array([y]))[0]) + dz])


def mask_relief(p):
    q = local(p, FC, FR); return bone_relief(p) - .0032 * engrave(q[:, 0], q[:, 1]) * (q[:, 2] > face_surf(q[:, 0], q[:, 1]) - .012)


# ---------------------------------------------------------------- body parts
P_ = []
P_.append(Part('spine', tube([A['hips'] + [0, .02, -.03], A['spine1'] + [0, .02, 0], A['spine2'] + [0, .03, 0], A['chest'] + [0, .05, 0], A['neck1']], [.075, .068, .078, .085, .060], n=9, k=.04),
               [('hips', .08), ('spine1', .28), ('spine2', .52), ('chest', .75)], k=.05, relief=hide))
P_.append(Part('ribcage', ellipsoid((0, 1.10, .10), (.135, .155, .235), euler(-16)), 'chest', k=.06, relief=hide, soft=.05))
P_.append(Part('belly', ellipsoid((0, .985, -.14), (.078, .072, .17), euler(-24)), 'spine2', k=.06, relief=hide, soft=.05))
P_.append(Part('pelvis', ellipsoid((0, .93, -.36), (.098, .078, .115), euler(-15)), 'hips', k=.05, relief=hide, soft=.05))
P_ += both('ilium', tube([(.055, 1.00, -.27), (.100, .985, -.33), (.090, .945, -.42)], [.020, .026, .018], n=5, k=.01), 'hips', k=.03, relief=hide)
P_.append(Part('neck', tube([A['chest'] + [0, .02, .10], A['neck1'], A['neck2'], A['head'] + [0, -.01, .02]], [.090, .066, .055, .056], n=7, k=.03, squash=((1, 0, 0), .86)), [('chest', .0), ('neck1', .42), ('neck2', .75), ('head', 1)], k=.05, relief=sinew, soft=.03))
# throat: soft pale sac under the neck
P_.append(Part('throat', tube([(0, 1.085, .285), (0, 1.095, .385), (0, 1.125, .475), (0, 1.13, .55)], [.050, .060, .052, .034], n=7, k=.03, squash=((1, 0, 0), .95)), [('chest', 0), ('neck1', .30), ('neck2', .65), ('head', 1)], k=.028, mat='throat', soft=.03,
               relief=lambda p: .0030 * np.sin(p[:, 2] * 235 + fbm(p, 14, 2) * 4) + fbm(p, 40, 3) * .002))
P_ += both('tendon', tube([(.052, 1.09, .30), (.064, 1.14, .40), (.052, 1.18, .52)], [.010, .010, .008], n=6, k=.005), [('chest', 0), ('neck1', .4), ('neck2', .7), ('head', 1)], k=.034, relief=hide)
P_.append(Part('skull', tube([A['head'] + [0, .005, .0], (0, 1.245, .568), (0, 1.17, .632)], [.066, .066, .040], n=5, k=.03), 'head', k=.03, relief=hide, soft=.02))
P_.append(Part('jawp', tube([(0, 1.135, .575), (0, 1.075, .655), (0, 1.045, .715)], [.040, .030, .016], n=5, k=.02, squash=((1, 0, 0), 1.25)), 'jaw', k=.012, mat='maw', relief=hide, soft=.012))
for i, z in enumerate((.648, .672, .696, .716)):
    x = .030 - .006 * i
    P_ += both(f'tooth{i}', tube([(x, 1.075 - .010 * i, z), (x * 1.10, 1.108 - .010 * i, z + .012), (x * .95, 1.135 - .012 * i, z + .010)], [.0062, .0048, .0014], n=4, k=.002), 'jaw', k=.004, mat='bone', soft=.008)
# ribs, vertebrae, shoulder blades
for i in range(6):
    z = .225 - .060 * i; t = i / 5; s = np.sqrt(1 - ((z - .10) / .265) ** 2)
    rb = [(.030, 1.105 + .150 * s - .03 * t, z - .02), (.100 * s, 1.105 + .092 * s - .03 * t, z - .015), (.139 * s, 1.09 - .03 * t, z + .012), (.100 * s, 1.095 - .108 * s - .01 * t, z + .045), (.030, 1.095 - .140 * s, z + .060)]
    P_ += both(f'rib{i}', tube(rb, [.008, .0120, .0125, .0100, .005], n=9, k=.004), 'chest' if i < 4 else 'spine2', k=.020, relief=hide, soft=.05)
for i in range(13):
    u = i / 12; c = bez([A['hips'] + [0, .085, -.06], A['spine1'] + [0, .09, 0], A['spine2'] + [0, .11, 0], A['chest'] + [0, .135, 0], A['neck1'] + [0, .055, 0]], 60)[int(u * 59)]
    h = .030 + .030 * np.sin(u * np.pi) + (.008 if i % 3 == 0 else 0); b = ['hips', 'hips', 'spine1', 'spine1', 'spine1', 'spine2', 'spine2', 'spine2', 'chest', 'chest', 'chest', 'chest', 'neck1'][i]
    P_.append(Part(f'vert{i}', tube([c - [0, .025, 0], c + [0, h * .5, -.006], c + [0, h, -.022]], [.017, .012, .0035], n=4, k=.004, squash=((1, 0, 0), .72)), b, k=.014, mat='ridge', relief=hide, soft=.03))
P_ += both('scap', tube([(.070, 1.285, .02), (.125, 1.290, .10), (.170, 1.215, .185)], [.018, .034, .040], n=6, k=.012, squash=((1, 0, 0), .62)), [('chest', 0), ('clav_l', .55), ('clav_l', 1)], k=.030, relief=sinew, soft=.04)
# quills, in fans from the shoulders up to the back of the skull
for bi, (bn, _, (bx, by, bz)) in enumerate(MANE):
    for j in range(7):
        a = np.radians((j - 3) * 23 + (bi % 2) * 9); L = (.17, .21, .18, .14)[bi] * (1 - .10 * abs(j - 3)) * (1.12 if j % 2 else .86); r = (.050, .075, .050, .044)[bi]
        b0 = np.array([np.sin(a) * r, by + (np.cos(a) - 1) * r - .012, bz + .012 * (j % 2)]); d = np.array([np.sin(a) * .62, np.cos(a) * .55 + .10, -1.0]); d /= np.linalg.norm(d)
        P_.append(Part(f'quill{bi}{j}', tube([b0, b0 + d * L * .5 + [0, .010, 0], b0 + d * L], [.0085, .0068, .0011], n=5, k=.003), bn, k=.006, mat='quill', soft=.008))
P_ += both('espur', tube([A['farm'] + [.008, .030, -.050], A['farm'] + [.016, .075, -.105], A['farm'] + [.012, .135, -.150]], [.0150, .0105, .0016], n=6, k=.004, squash=((1, 0, 0), .7)), 'farm_l', k=.008, mat='claw', soft=.012)
# forelimb
e, w = A['farm'], A['hand']; sh = A['uarm']
P_ += both('uarm', tube([sh + [-.03, .02, -.005], sh, (sh * .62 + e * .38) + [.012, 0, .012], (sh * .25 + e * .75), e], [.052, .060, .053, .037, .033], n=9, k=.02), [('clav_l', 0), ('uarm_l', .22)], k=.045, relief=sinew, soft=.035)
P_ += both('elbow', tube([e + [0, .01, 0], e + [.010, .035, -.055]], [.031, .013], k=.01), 'farm_l', k=.02, relief=hide, soft=.03)
P_ += both('farm', tube([e, e * .72 + w * .28 + [.008, 0, .012], e * .35 + w * .65, w], [.034, .043, .030, .025], n=8, k=.02), 'farm_l', k=.022, relief=sinew, soft=.03)
f1, f2 = A['fing1'], A['fing2']
P_ += both('palm', tube([w, w * .5 + f1 * .5, f1], [.027, .034, .033], n=4, k=.01, squash=((0, .7, .7), .8)), 'hand_l', k=.02, relief=hide, soft=.02)


def claws(tag, base, mid, tips, spread, bm, bt, r0, hook):
    out = []
    for i, (dx, dz, L) in enumerate(spread):
        b = base + [dx * .55, 0, dz * .3]; m = mid + [dx, .004, dz]; tdir = np.array([dx * 1.2, 0, .11 * L + 0]); g = m + tdir * .55
        out += both(f'{tag}f{i}', tube([b, (b + m) / 2 + [0, .016, 0], m], [r0 * .95, r0, r0 * .82], n=5, k=.005), bm, k=.012, relief=hide, soft=.014)
        out += both(f'{tag}c{i}', tube([m - [0, -.002, .012], m + tdir * .30 + [0, hook, 0], m + tdir * .80 + [0, hook * .55, 0], m + tdir * 1.15 + [0, -m[1] + .003, 0]], [r0 * .92, r0 * .80, r0 * .50, .0022], n=9, k=.003, squash=((1, 0, 0), .72)), bt, k=.004, mat='claw', soft=.010)
    return out


P_ += claws('h', f1, f2, None, [(-.045, -.012, 1.25), (.000, .018, 1.5), (.047, -.004, 1.3)], 'fing1_l', 'fing2_l', .0175, .030)
P_ += both('thumb', tube([w + [-.02, -.02, .01], w + [-.055, -.055, .045], w + [-.062, -.085, .085]], [.018, .014, .012], n=5, k=.004), 'hand_l', k=.014, relief=hide, soft=.02)
P_ += both('thumbc', tube([w + [-.062, -.083, .078], w + [-.066, -.078, .118], w + [-.058, -.115, .155]], [.012, .010, .002], n=6, k=.003, squash=((1, 0, 0), .75)), 'hand_l', k=.004, mat='claw', soft=.01)
# hind limb
th, kn, an, to = A['thigh'], A['shin'], A['foot'], A['toe']
P_ += both('thigh', tube([th + [-.02, .02, 0], th * .6 + kn * .4 + [.012, .0, -.018], th * .2 + kn * .8, kn], [.070, .066, .042, .036], n=8, k=.02), 'thigh_l', k=.045, relief=sinew, soft=.04)
P_ += both('shin', tube([kn, kn * .68 + an * .32 + [.006, -.012, -.004], kn * .25 + an * .75, an], [.036, .040, .023, .021], n=8, k=.02), 'shin_l', k=.022, relief=sinew, soft=.03)
P_ += both('hock', tube([an, an + [0, .030, -.040]], [.021, .010], k=.01), 'foot_l', k=.014, relief=hide, soft=.02)
P_ += both('foot', tube([an, an * .5 + to * .5, to], [.022, .022, .026], n=5, k=.01), 'foot_l', k=.016, relief=sinew, soft=.022)
P_ += claws('t', to, to + np.array([.004, -.018, .085]), None, [(-.038, -.010, .55), (0, .012, .7), (.040, -.006, .55)], 'toe_l', 'toe_l', .0165, .016)
for q in P_:
    n = q.name.rstrip('_lr') if q.name[-2:] in ('_l', '_r') else q.name; s = q.name[-2:] if q.name[-2:] in ('_l', '_r') else ''
    for g, ks in dict(arm=('uarm', 'elbow', 'farm'), hnd=('palm', 'hf', 'hc', 'thumb'), leg=('thigh', 'shin', 'hock', 'foot'), toes=('tf', 'tc'), trunk=('spine', 'ribcage', 'belly', 'pelvis', 'ilium', 'rib', 'scap'), jawc=('jawp', 'tooth'), nek=('neck', 'throat', 'tendon')).items():
        if any(q.name.startswith(k) for k in ks):
            q.chart = g + (s if g not in ('trunk', 'jawc', 'nek') else '')
    if q.name.startswith('vert'):
        q.chart = 'trunk'
    if q.name.startswith('quill'):
        q.chart = q.name[:6]
body = Body('stalk', P_, res=.0062, tris=11600, soft=.035); body.extent = 1.45; body.split = dict(trunk=4, nek=4, hnd=4, toes=4)

# bone face as its own closed shell so the rim stays crisp
F_ = [Part('mask', mask, 'head', k=0, mat='bone', relief=mask_relief)]
for x, y, L, tx, r in ((.085, .120, .150, .055, .021), (-.082, .118, .095, -.050, .021), (.035, .150, .110, .010, .017), (-.034, .150, .165, -.018, .017), (.112, .055, .060, .050, .014), (-.114, .060, .075, -.055, .014)):
    b0 = fpt(x, y, -.014); up = FY * L * .9; bk = np.array([tx, 0, -L * .45])
    F_.append(Part(f'spur{x}', tube([b0, b0 + up * .5 + bk * .35, b0 + up + bk], [r, r * .72, r * .16], n=6, k=.004, squash=((0, .3, .95), .7)), 'head', k=.022, mat='bone', relief=bone_relief))
for m in (1, -1):
    ec = fpt(.052 * m, .014, -.004); ER = FR @ euler(0, 0, 32 * m)
    F_.append(Part('socket', ellipsoid(ec, (.039, .0120, .040), ER), k=.010, op='sub'))
F_.append(Part('nasal', ellipsoid(fpt(0, -.125, .004), (.0052, .030, .02), FR), k=.006, op='sub'))
for i in range(5):
    for m in (1, -1):
        F_.append(Part('slit', ellipsoid(fpt(m * (.020 - .0015 * i), -.165 - .013 * i, .0), (.010 - .001 * i, .0030, .016), FR @ euler(0, 0, 18 * m)), k=.004, op='sub'))
face = Body('face', F_, res=.0034, tris=2100, soft=.02); face.extent = 1.6; face.split = dict(mask=[FR[:, 2], -FR[:, 2]]); face.density = 1.7
for q in F_:
    q.chart = 'mask'
eyes = []
for m, s in ((1, 'l'), (-1, 'r')):
    ec = fpt(.052 * m, .014, -.019); eyes.append(Part('eye_' + s, ellipsoid(ec, (.036, .0125, .012), FR @ euler(0, 0, 32 * m)), 'head', k=0, mat='eye'))
eye = Body('eyes', eyes, res=.0028, tris=240, soft=.01, slot='eye'); eye.extent = 1.6; eye.keep = .2


# ---------------------------------------------------------------- mantle
def mantle():
    na, nb = 27, 9; idx = {b[0]: i for i, b in enumerate(bones)}; V, U, W = [], [], []
    collar = bez([(.15, 1.20, .335), (.215, 1.275, .22), (.150, 1.375, .10), (0, 1.395, .045)], 60)
    hem = bez([(.40, .74, .30), (.50, .60, .02), (.40, .70, -.36), (0, .92, -.88)], 60)
    bulge = bez([(.33, 1.08, .40), (.43, 1.05, .08), (.30, 1.18, -.20), (0, 1.33, -.40)], 60)
    for i in range(na):
        a = i / (na - 1) * 2 - 1; s = np.sign(a) if a else 1; u = 1 - abs(a); k = int(round(u * 59))
        for j in range(nb):
            t = j / (nb - 1); p = (1 - t) ** 2 * collar[k] + 2 * t * (1 - t) * bulge[k] + t * t * hem[k]
            fold = np.sin(a * 19 + 1.0) * .030 * t + np.sin(a * 41) * .012 * t; out = np.array([.8 * (1 - u) + .1, .35, -.4 * u]); p = p + out * fold
            V.append(p * [s, 1, 1]); U.append((a * .5 + .5, t, 0)); ww = np.zeros(len(bones)); c = sstep(.30, .85, np.array([u]))[0]
            seg = np.array([np.interp(t, [0, .12, .35], [1, .55, 0]), 0, 0, 0]); seg[3] = np.interp(t, [.55, .85], [0, 1]); seg[2] = np.interp(t, [.22, .5, .55, .85], [0, 1, 1, 0]); seg[1] = max(0, 1 - seg[0] - seg[2] - seg[3])
            for q, f in ((0, seg[0]), (1, seg[1]), (2, seg[2]), (3, seg[3])):
                if q == 0:
                    ww[idx['chest']] += f * c; ww[idx['clav_' + ('l' if s > 0 else 'r')]] += f * (1 - c)
                else:
                    ww[idx[f'mant_c{q}']] += f * c; ww[idx[f'mant_{"l" if s > 0 else "r"}{q}']] += f * (1 - c)
            W.append(ww)
    Fs = []
    for i in range(na - 1):
        for j in range(nb - 1):
            a, b, c, d = i * nb + j, i * nb + j + 1, (i + 1) * nb + j + 1, (i + 1) * nb + j
            Fs += [(a, b, c), (a, c, d)]
    return V, Fs, U, W


def fringe(side, p0, p1, drop, bone, off):
    """Tattered web along the back of a limb."""
    m = 1 if side == 'l' else -1; n = 7; idx = {b[0]: i for i, b in enumerate(bones)}; V, U, W = [], [], []
    for i in range(n):
        u = i / (n - 1); a = p0 * (1 - u) + p1 * u; L = np.sin(np.pi * (u * .85 + .1)) ** .7
        for j in range(3):
            t = j / 2; V.append((a + np.asarray(drop) * L * t + np.array([.02, 0, 0]) * np.sin(u * 9 + t * 2) * t) * [m, 1, 1]); U.append((off + u * .22, t * .72, 1)); w = np.zeros(len(bones)); w[idx[bone + '_' + side]] = 1; W.append(w)
    Fs = []
    for i in range(n - 1):
        for j in range(2):
            q = i * 3 + j; Fs += [(q, q + 1, q + 4), (q, q + 4, q + 3)]
    return V, Fs, U, W


def torn(u, v, w):
    """Alpha of the membrane: long tatters at the hem, moth holes above."""
    q = np.stack([u * 2.4, v * .55, w], 1).astype(F); n1 = fbm(q, (7.5, 1.1, 3), 2, seed=3); n2 = fbm(q, (22, 3.2, 3), 2, seed=9)
    hem = .74 + .55 * n1 + .42 * n2 + .10 * np.sin(u * 61); hole = fbm(q, (10, 14, 3), 3, seed=21) + .10 * v
    lap = np.where(w < .5, np.minimum(u, 1 - u) * 6 + .18 * n1 + .10 * n2 - .10 * sstep(0, .5, v), 1)     # frayed front edges
    top = v > .02 + .05 * n2 + .04 * np.sin(u * 47)
    return ((v < hem) & ((hole < .235) | (v < .10)) & (lap > .06) & (top | (w > .5))).astype(F)


V, Fs, U, W = mantle(); sheets = [Sheet('mantle', V, Fs, U, np.array(W), slot='mantle')]
for s in 'lr':
    for args in ((A['uarm'] + [.045, -.02, -.02], A['farm'] + [.02, .02, -.04], (.055, -.21, -.11), 'uarm', .05), (A['farm'] + [.02, -.02, -.03], A['hand'] + [.01, .06, -.03], (.050, -.10, -.19), 'farm', .55)):
        a, b, c, d = fringe(s, *args); sheets.append(Sheet(f'fringe{args[3]}{s}', a, b, c, np.array(d), slot='mantle')); sheets[-1].density = .8
for q in sheets:
    q.relief = lambda c: .006 * ridge(np.stack([c[:, 0] * 2.4, c[:, 1] * .5, c[:, 2]], 1).astype(F), (6, 1.2, 3), 2, seed=5)

# ---------------------------------------------------------------- paint
CHAR, ASH, INK, BLUE = rgb('#36353b'), rgb('#65646a'), rgb('#17161a'), rgb('#2b3a40')
PALE, ROSE = rgb('#cdb8a4'), rgb('#9a5a50')
BONE, OLD, SOOT = rgb('#cfc3a6'), rgb('#8c7a58'), rgb('#2c241c')


def shade(c):
    P = c['P']; b = c['body']; n = len(P); one = np.ones((n, 1), F); x, y, z = P.T
    if isinstance(b, Sheet):
        u, v, w = c['uvw'].T; q = np.stack([u * 2.4, v * .55, w], 1).astype(F)
        vein = sstep(.60, .86, ridge(q, (5, 1.6, 3), 3, seed=5)); base = mix(one * CHAR * .62, one * BLUE * .75, sstep(.2, .9, v)); base = mix(base, one * rgb('#5d4a48') * .8, vein * .55)
        base = tone(base, 1 + fbm(q, (30, 9, 3), 3) * .9); hem = 1 - torn(u, v + .035, w); base = mix(base, one * ASH * .7, clamp(hem) * .5)
        return dict(base=clamp(base, .01), rough=np.full(n, .72, F), alpha=torn(u, v, w), emi=np.zeros((n, 3), F), ao=clamp(.45 + v, 0, 1).astype(F))
    if b.name == 'eyes':
        q = local(P, FC, FR); r = np.hypot((np.abs(q[:, 0]) - .052) / .030, (q[:, 1] - .014 - .62 * (np.abs(q[:, 0]) - .052)) / .011)
        g = np.exp(-r ** 2 * .9); col = mix(one * rgb('#6fa50a'), one * rgb('#d8f04a'), g); slit = np.exp(-((np.abs(q[:, 0]) - .050) / .0035) ** 2) * .55
        return dict(base=one * rgb('#20260a'), rough=np.full(n, .25, F), emi=(col * (1 - slit)[:, None] * (.35 + .65 * g)[:, None]).astype(F), ao=np.ones(n, F))
    bn, cl, mw, tt = c['mat']('bone'), c['mat']('claw'), c['mat']('maw'), c['mat']('throat'); rg = c['mat']('ridge'); ql = c['mat']('quill'); sk = clamp(1 - bn - cl - mw - tt - ql)
    blot = fbm(P, 7, 4, seed=4); skin = mix(one * CHAR, one * INK, sstep(-.15, .3, blot)); skin = mix(skin, one * BLUE, sstep(.0, .35, fbm(P, 5, 3, seed=9)) * .6)
    skin = mix(skin, one * ASH, clamp(sstep(1.05, 1.32, y) * .35 + rg * .5) * sstep(-.1, .3, fbm(P, 20, 3, seed=2)))
    low = sstep(.45, .05, y); skin = mix(skin, one * INK, low * .7)
    thr = mix(one * PALE, one * ROSE, sstep(.0, .4, fbm(P, 18, 3, seed=7)) * .55); vn = sstep(.70, .86, ridge(P, 13, 3, seed=5)); thr = mix(thr, one * rgb('#5b4f63'), vn * .55)
    claw = mix(one * rgb('#1b1613'), one * OLD * .9, sstep(.09, .02, y) * .0 + sstep(-.1, .3, fbm(P, (60, 20, 14), 2)) * .5)
    q = local(P, FC, FR); inn = sstep(-.004, -.016, q[:, 2] - face_surf(q[:, 0], q[:, 1])) if b.name == 'face' else np.zeros(n, F)
    bo = mix(one * BONE, one * OLD, sstep(-.1, .3, fbm(P, 13, 4, seed=3))); crack = sstep(.74, .90, ridge(P, (15, 9, 12), 3, seed=8))
    if b.name == 'face':
        eng = engrave(q[:, 0], q[:, 1]); soc = np.exp(-(np.hypot(np.abs(q[:, 0]) - .052, (q[:, 1] - .012) * 1.5) / .045) ** 2)
        bo = mix(bo, one * SOOT, clamp(eng * .75 + soc * .62 + inn * .85 + sstep(-.14, -.24, q[:, 1]) * .45 + sstep(.15, .28, q[:, 1]) * .35))
    bo = mix(bo, one * SOOT * .8, crack * .7)
    maw = mix(one * rgb('#2a1416'), one * rgb('#120a0c'), sstep(-.2, .2, blot))
    base = skin * sk[:, None] + thr * tt[:, None] + bo * bn[:, None] + claw * cl[:, None] + maw * mw[:, None] + mix(one * INK, one * BONE, sstep(-.25, .30, np.sin((z - .55 * y) * 95))) * ql[:, None]          # the quills are ringed, black and bone
    rough = sk * .58 + tt * .42 + bn * .55 + cl * .30 + mw * .35 + ql * .38
    base, rough = finish(c, base, rough, freq=17, var=.15, edge=.55, cave=.5, ao=.5)
    emi = rgb('#e8a878')[None] * (tt * (1 - vn * .6) * sstep(1.17, 1.09, y) * .5)[:, None]
    # something smoulders behind its ribs, and shows between them
    if b.name == 'stalk':
        ins = np.exp(-(((z - .10) / .17) ** 2 + ((y - 1.06) / .115) ** 2) ** 2) * sstep(.05, .10, np.abs(x)) * sstep(1.20, 1.12, y); gap = crevice(c, .02, .16); emi = emi + rgb('#9ad422')[None] * (ins * gap * sk * (.55 + .45 * sstep(-.2, .2, fbm(P, 22, 2)))[:] * .9)[:, None]
    return dict(base=base, rough=rough, emi=emi.astype(F))


creature = Creature('stalker', bones, [body, face, eye] + sheets, shade, ao_dist=.30, slots={
    'main': dict(size=1024, material='stalker_body'),
    'eye': dict(size=128, material='stalker_eye', emissive=3.6, pad=3),
    'mantle': dict(size=512, material='stalker_mantle', alpha=True, double=True, pad=3)})
creature.ss = 2
if __name__ == '__main__':
    run(creature)
