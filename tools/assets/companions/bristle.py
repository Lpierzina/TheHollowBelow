"""Bristle, stoneback badger: anatomy, markings, slate plates and tooled harness."""
from anatomy import *
from pipeline import *
from coat import *
import quad
from fen import buckle

NAME = 'bristle'
SKEL = [
    ('root', None, (0, 0, 0)),
    ('hips', 'root', (0, 0.265, -0.270)),
    ('spine1', 'hips', (0, 0.285, -0.165)), ('spine2', 'spine1', (0, 0.290, -0.040)), ('chest', 'spine2', (0, 0.280, 0.080)),
    ('neck1', 'chest', (0, 0.275, 0.195)), ('neck2', 'neck1', (0, 0.275, 0.255)), ('head', 'neck2', (0, 0.280, 0.315)),
    ('jaw', 'head', (0, 0.258, 0.346)), ('ear_x', 'head', (0.056, 0.315, 0.322)), ('eye_x', 'head', (0.0345, 0.281, 0.402)),
    ('tail1', 'hips', (0, 0.270, -0.395)), ('tail2', 'tail1', (0, 0.262, -0.425)), ('tail3', 'tail2', (0, 0.250, -0.455)),
    ('tail4', 'tail3', (0, 0.235, -0.482)), ('tail5', 'tail4', (0, 0.219, -0.506)), ('tail6', 'tail5', (0, 0.202, -0.528)),
    ('scapula_x', 'chest', (0.075, 0.345, 0.085)), ('humerus_x', 'scapula_x', (0.118, 0.225, 0.165)), ('radius_x', 'humerus_x', (0.128, 0.160, 0.075)),
    ('carpus_x', 'radius_x', (0.128, 0.058, 0.110)), ('paw_f_x', 'carpus_x', (0.128, 0.028, 0.130)),
    ('femur_x', 'hips', (0.085, 0.235, -0.285)), ('tibia_x', 'femur_x', (0.132, 0.160, -0.205)), ('tarsus_x', 'tibia_x', (0.120, 0.070, -0.315)),
    ('paw_h_x', 'tarsus_x', (0.120, 0.028, -0.275)),
]
J = {n: np.array(q, float) for n, p, q in SKEL}
HEAD = Frame((0, 0.280, 0.315), pitch=15)
JAW_LOCAL = (0, -0.0200, 0.036)
JAW_OPEN = 12.0
HEAD_BOX = ((0, 0.000, 0.085), np.array([0.12, 0.13, 0.155]))
EYE = ((0.0340, 0.0245, 0.0850), 0.0108)
JAW_PRESS = 2.5
COAT = dict(bump_max=0.9, lock_shade=0.95)
DENS = {1: 1.45}


def _tf(x, y, z):
    shp = np.broadcast(x, y, z).shape
    x, y, z = (np.broadcast_to(a, shp).astype(F) for a in (x, y, z))
    side = np.clip((0.36 - y) / 0.16, 0, 1)
    return np.stack([np.sign(x) * 0.35 * side * (1 - side), -0.25 - 1.0 * side, np.full(shp, F(-1))], -1)


def sculpt():
    s = Sculpt()
    chain = [('hips', 0.18), ('spine1', 0.36), ('spine2', 0.55), ('chest', 0.75), ('neck1', 1.0)]
    s.add(Loft([
        (-0.405, 0.030, 0.300, 0.250, 0.200),
        (-0.380, 0.082, 0.335, 0.245, 0.160),
        (-0.320, 0.124, 0.365, 0.235, 0.130, 2.1, 2.3),
        (-0.220, 0.148, 0.385, 0.232, 0.108, 2.1, 2.4),
        (-0.100, 0.156, 0.395, 0.232, 0.098, 2.1, 2.5),
        (0.020, 0.150, 0.396, 0.232, 0.098, 2.1, 2.5),
        (0.110, 0.134, 0.386, 0.235, 0.106, 2.1, 2.3),
        (0.190, 0.108, 0.366, 0.240, 0.128),
        (0.245, 0.074, 0.340, 0.245, 0.162),
        (0.275, 0.026, 0.300, 0.250, 0.210),
    ]), 0, chain, 0.80, _tf)
    s.add(Curve([(0, 0.262, 0.130), (0, 0.275, 0.245), (0, 0.280, 0.340)], [(0, 0.108, 0.108), (0.5, 0.092, 0.092), (1, 0.066, 0.062)], n=30), 0.05,
          [('chest', 0.0), ('neck1', 0.35), ('neck2', 0.7), ('head', 1.0)], 0.60, (0, -0.5, -1))
    s.add(Limb((0.068, 0.350, 0.080), (0.122, 0.232, 0.160), [(0, 0.030, 0.055), (0.5, 0.040, 0.066), (1, 0.038, 0.050)]), 0.04, 'scapula_x', 0.62, (0, -1, -0.7))
    s.add(Limb((0.120, 0.240, 0.155), (0.130, 0.165, 0.082), [(0, 0.042, 0.052), (0.5, 0.044, 0.052), (1, 0.036, 0.040)]), 0.035, 'humerus_x', 0.45, (0, -1, -0.5))
    s.add(Limb((0.130, 0.170, 0.078), (0.128, 0.060, 0.108), [(0, 0.036, 0.042), (0.35, 0.036, 0.040), (0.8, 0.030, 0.031), (1, 0.030, 0.030)]), 0.028, 'radius_x', 0.26, (0, -1, -0.15))
    s.add(Limb((0.128, 0.060, 0.106), (0.128, 0.034, 0.126), [(0, 0.030, 0.028), (1, 0.034, 0.024)]), 0.018, 'carpus_x', 0.18)
    fc = [('paw_f_x', c) for c in paw(s, 'paw_f_x', None, 0.128, 0.122, toe_r=0.0140, spread=0.0205, fwd=0.050, y=0.030, fur=0.12, splay=0.10, toe_len=(0.80, 0.98, 1.0, 0.84))]
    s.add(Limb((0.078, 0.270, -0.285), (0.134, 0.168, -0.212), [(0, 0.050, 0.075), (0.5, 0.050, 0.068), (1, 0.034, 0.044)]), 0.04, 'femur_x', 0.70, (0, -1, -0.5))
    s.add(Limb((0.070, 0.260, -0.350), (0.126, 0.130, -0.275), [(0, 0.034, 0.040), (0.5, 0.038, 0.048), (1, 0.024, 0.028)]), 0.04, [('femur_x', 0), ('femur_x', 0.7), ('tibia_x', 1)], 0.70, (0, -1, -0.3))
    s.add(Limb((0.132, 0.165, -0.215), (0.120, 0.075, -0.308), [(0, 0.032, 0.040), (0.5, 0.028, 0.032), (1, 0.022, 0.025)]), 0.026, 'tibia_x', 0.32)
    s.add(Limb((0.120, 0.074, -0.312), (0.120, 0.034, -0.278), [(0, 0.024, 0.024), (1, 0.028, 0.021)]), 0.016, 'tarsus_x', 0.18)
    hc = [('paw_h_x', c) for c in paw(s, 'paw_h_x', None, 0.120, -0.282, toe_r=0.0125, spread=0.0180, fwd=0.050, y=0.027, fur=0.12, splay=0.08, toe_len=(0.80, 0.98, 1.0, 0.84))]
    s.add(Curve([(0, 0.275, -0.375)] + [J[f'tail{i}'] for i in range(1, 7)] + [(0, 0.190, -0.545)],
                [(0, 0.040, 0.040), (0.3, 0.036, 0.034), (0.7, 0.028, 0.027), (1, 0.008, 0.008)], n=16), 0.035,
          [('hips', -0.05), ('tail1', 0.12), ('tail2', 0.28), ('tail3', 0.45), ('tail4', 0.6), ('tail5', 0.76), ('tail6', 0.92)], 0.95)
    head(s)
    return s, fc + hc


def face_flow(x, y, z):
    shp = np.broadcast(x, y, z).shape
    x, y, z = (np.broadcast_to(a, shp).astype(F) for a in (x, y, z))
    lx, ly, lz = HEAD.local(x, y, z)
    side = np.clip(np.abs(lx) / 0.05, 0, 1)
    low = np.clip((0.01 - ly) / 0.05, 0, 1)
    d = np.stack([np.sign(x) * 0.5 * side * np.clip((0.15 - lz) / 0.1, 0, 1), 0.25 * (1 - low) - 0.45 * low, np.full(shp, F(-1))], -1)
    return d @ HEAD.R.T.astype(F)


def ear_frame():
    return HEAD.child((0.0555, 0.0320, 0.0050), roll=-38, yaw=30, pitch=-4)


def head(s):
    h, back = s.at(HEAD), face_flow
    h.add(Loft([
        (-0.055, 0.058, 0.040, -0.010, -0.058),
        (-0.015, 0.0720, 0.0530, -0.002, -0.0620),
        (0.022, 0.0720, 0.0565, 0.000, -0.0560, 2.2, 2.2),
        (0.055, 0.0620, 0.0510, 0.001, -0.0460, 2.2, 2.4),
        (0.085, 0.0490, 0.0410, 0.002, -0.0370, 2.2, 3.0),
        (0.112, 0.0390, 0.0325, 0.001, -0.0320, 2.4, 3.6),
        (0.140, 0.0325, 0.0265, 0.000, -0.0290, 2.6, 3.8),
        (0.165, 0.0285, 0.0225, 0.000, -0.0265, 2.6, 3.6),
        (0.183, 0.0225, 0.0175, 0.000, -0.0210, 2.4, 2.8),
        (0.194, 0.0120, 0.0110, 0.000, -0.0120),
        (0.199, 0.0050, 0.0050, 0.000, -0.0050),
    ]), 0.03, 'head', 0.14, back)
    h.add(Limb((0.014, 0.0380, 0.096), (0.046, 0.0380, 0.066), [(0, 0.006, 0.006), (0.5, 0.0075, 0.0075), (1, 0.006, 0.006)]), 0.012, 'head', 0.14, back)
    h.add(Ellipsoid((0.050, -0.016, 0.030), (0.028, 0.036, 0.042)), 0.025, 'head', 0.30, back)
    h.cut(Ellipsoid((0.0430, 0.0200, 0.1000), (0.008, 0.009, 0.014)), 0.012)
    eye(h, EYE[0], 38, 4, EYE[1], tilt=12, open_up=0.56, open_dn=0.52, width=1.12, lid=0.0026, inner_drop=0.2, fur=0.03, k=0.008)
    h.add(Ellipsoid((0, 0.0070, 0.1930), (0.0200, 0.0150, 0.0130)), 0.005, 'head', 0.0, None, 'nose')
    h.add(Limb((0, 0.002, 0.2010), (0, -0.0170, 0.1955), [(0, 0.0095, 0.006), (1, 0.003, 0.004)]), 0.004, 'head', 0.0, None, 'nose')
    h.cut(Ellipsoid((0.0088, 0.0060, 0.2065), (0.0046, 0.0050, 0.0055)), 0.002)
    h.cut(Limb((0.0105, 0.0045, 0.2035), (0.0190, 0.0010, 0.1955), [(0, 0.0016, 0.0016), (1, 0.0010, 0.0010)]), 0.002)
    h.cut(Limb((0, 0.004, 0.2070), (0, -0.0220, 0.2000), 0.0010), 0.0025)
    j = s.at(HEAD.child(JAW_LOCAL, pitch=JAW_OPEN))
    j.add(Loft([
        (-0.018, 0.046, -0.004, -0.022, -0.042),
        (0.030, 0.0410, -0.0030, -0.0190, -0.0390, 4, 2.2),
        (0.065, 0.0310, -0.0020, -0.0165, -0.0340, 4, 2.2),
        (0.095, 0.0250, -0.0025, -0.0150, -0.0300, 4, 2.2),
        (0.118, 0.0200, -0.0040, -0.0140, -0.0260, 3.5, 2.2),
        (0.134, 0.0140, -0.0060, -0.0130, -0.0210, 3, 2.2),
        (0.143, 0.0050, -0.0090, -0.0130, -0.0165),
    ]), 0.007, [('head', -0.1), ('jaw', 0.30), ('jaw', 1)], 0.12, back)
    h.cut(Loft([(0.048, 0.008, -0.020, -0.0235, -0.027), (0.070, 0.0230, -0.015, -0.022, -0.0285), (0.11, 0.0245, -0.0140, -0.025, -0.036, 2.5, 3), (0.150, 0.0215, -0.0150, -0.0270, -0.044, 2.5, 3),
                (0.174, 0.0165, -0.0165, -0.0250, -0.046), (0.182, 0.004, -0.0200, -0.0250, -0.040)]), 0.002, 'mouth')
    j.cut(Loft([(0.010, 0.008, 0.004, -0.007, -0.017), (0.035, 0.0270, 0.010, -0.005, -0.0190), (0.080, 0.0195, 0.010, -0.004, -0.0185), (0.112, 0.0140, 0.010, -0.004, -0.0150), (0.130, 0.004, 0.004, -0.004, -0.010)]), 0.002, 'mouth')
    e = ear_frame()
    q = s.at(e)
    q.add(ear_field(0.034, 0.0215, 0.0065, 0.5, lean=0.04, pw=3.4), 0.010, [('ear_x', 0)], 0.12, lambda x, y, z: np.broadcast_to(e.dir((0, 1, 0)).astype(F), np.broadcast(x, y, z).shape + (3,)), 'earback')
    q.cut(ear_inner(0.034, 0.0215, 0.0065, 0.5, lean=0.04, depth=0.62, pw=3.4), 0.002, 'ear')


def lock_len(fur):
    return np.clip(0.008 + 0.050 * np.asarray(fur), 0.008, 0.058).astype(F)


def straps(fld):
    def ring(c, ax, r, n=14):
        ax = unit(ax)
        u, w = np.array([1.0, 0, 0]), np.cross(ax, [1.0, 0, 0])
        return [np.array(c) + (u * np.cos(a) + w * np.sin(a)) * r for a in np.linspace(0, 2 * np.pi, n, endpoint=False)]
    neck = surface_path(fld, ring((0, 0.250, 0.205), (0, 0.42, 0.90), 0.14), True, 44, 0.0050, 6, 12)
    girth = surface_path(fld, ring((0, 0.245, -0.030), (0, 0.0, 1), 0.17), True, 48, 0.0050, 6, 12)

    def at(p, side):  # point on a closed path at a given lateral height
        i = np.argmin(np.abs(p[0][:, 1] - 0.262) + 10 * (np.sign(p[0][:, 0]) != side))
        return p[0][i]
    out = dict(neck=neck, girth=girth)
    for n, sx in (('side_l', 1), ('side_r', -1)):
        a, b = at(neck, sx), at(girth, sx)
        out[n] = surface_path(fld, [a, (a + b) / 2 + [0.03 * sx, 0.006, 0], b], False, 16, 0.0050, 2, 4)
    bot = lambda p: p[0][np.argmin(p[0][:, 1])]
    a, b = bot(neck), bot(girth)
    out['breast'] = surface_path(fld, [a, (0, 0.105, 0.10), b], False, 16, 0.0050, 2, 4)
    return out


SW = dict(neck=0.034, girth=0.038, side_l=0.030, side_r=0.030, breast=0.028)


def groom(P, N, fur, comb, ctx):
    if 'straps' not in ctx:
        ctx['straps'] = straps(ctx['field'])
        ctx['plates'] = plate_layout(ctx['field'])
    d = np.min([cKDTree(q[0]).query(P)[0] - SW[k] / 2 for k, q in ctx['straps'].items()], 0)
    fur = fur * lerp(0.04, 1.0, smoothstep(0.003, 0.038, d))
    pl = np.array([p['c'] for p in ctx['plates']])
    pr = np.array([p['size'] for p in ctx['plates']])
    k = ((np.linalg.norm(P[:, None] - pl[None], axis=2)) / pr[None]).min(1)
    fur = fur * lerp(0.10, 1.0, smoothstep(0.75, 1.35, k))
    sc = ctx['sc']
    lx, ly, lz = HEAD.local(*P.T.astype(F))
    ax = np.abs(lx)
    e = np.linalg.norm(np.stack([ax - EYE[0][0], ly - EYE[0][1], lz - EYE[0][2]], 1), axis=1)
    fur = fur * smoothstep(0.012, 0.024, e)
    onhead = smoothstep(0.0, 0.05, lz)
    fur = lerp(fur, np.minimum(fur, lerp(0.20, 0.07, smoothstep(0.03, 0.14, lz))), onhead)
    fur = fur * smoothstep(-0.001, 0.006, sc.tag_dist(P, 'nose')) * smoothstep(0.0, 0.004, sc.tag_dist(P, 'pad')) * smoothstep(0.0, 0.004, sc.tag_dist(P, 'mouth', 'cut'))
    fur = np.where(sc.tag_dist(P, 'ear', 'cut') < 0.0015, 0.06, fur)
    return np.clip(fur, 0, 1).astype(F), comb


def density(v):
    lx, ly, lz = HEAD.local(*v.T.astype(F))
    ax = np.abs(lx)
    w = 0.32 + 0.36 * smoothstep(-0.03, 0.05, lz) * smoothstep(-0.10, -0.07, ly)
    e = np.linalg.norm(np.stack([ax - EYE[0][0], ly - EYE[0][1], lz - EYE[0][2]], 1), axis=1)
    w = np.maximum(w, smoothstep(0.024, 0.010, e))
    w = np.maximum(w, 0.85 * smoothstep(0.160, 0.180, lz))
    w = np.maximum(w, 0.75 * smoothstep(0.046, 0.056, ly) * smoothstep(-0.05, -0.03, lz) * (ax > 0.042))
    w = np.maximum(w, 0.45 * smoothstep(0.09, 0.04, v[:, 1]))
    return np.clip(w, 0.02, 1)


WHITE, SILVER, BROWN, DARK, JET = (hexc(c) for c in ('#cfc8ba', '#9d958a', '#6a5d50', '#33292a', '#16141a'))


def markings(t, k, ctx):
    P, N = t.P, t.Nm
    n = len(P)
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
    w = N1.fbm(P, 0.06, 3) * 0.5 + 0.30 * k['big'][:, 1] + 0.25 * k['s2']
    # grizzled back: brown bands with silver tips; dark belly and legs
    c = mix(np.tile(BROWN, (n, 1)), SILVER, np.clip(0.42 + 0.35 * w + 0.45 * (k['big'][:, 2] - 0.4), 0, 1))
    c = mix(c, BROWN * 0.6, 0.6 * smoothstep(0.45, 0.10, k['big'][:, 2]))
    low = smoothstep(0.205, 0.135, y + 0.025 * w)
    c = mix(c, DARK, low)
    leg = np.maximum(smoothstep(0.17, 0.12, y), 0)
    c = mix(c, JET * 1.2, leg * 0.8)
    c = mix(c, SILVER * 1.05, 0.7 * smoothstep(-0.37, -0.44, z))
    lx, ly, lz = HEAD.local(*P.T)
    ax = np.abs(lx)
    w2 = N2.fbm(P, 0.016, 3) * 0.5 + 0.22 * k['s2']
    hw = smoothstep(-0.075, -0.030, lz + 0.014 * w2)
    # white face, black bar through eye and ear, white cheek, dark throat
    f = np.tile(WHITE, (n, 1))
    mid = np.interp(lz, [-0.08, 0.0, 0.05, 0.085, 0.13, 0.165, 0.185], [0.060, 0.050, 0.041, 0.0345, 0.0265, 0.0215, 0.017])
    half = np.interp(lz, [-0.08, 0.0, 0.05, 0.085, 0.13, 0.170, 0.190], [0.027, 0.025, 0.020, 0.0160, 0.0105, 0.0060, 0.002])
    lat = ax + np.maximum(0.018 - ly, 0) * 0.85  # wraps the band down the side of the head
    bar = smoothstep(1.12, 0.84, np.abs(lat - mid) / half + 0.13 * w2)
    f = mix(f, JET, bar)
    thr = smoothstep(-0.030, -0.046, ly + 0.006 * w2 + 0.10 * np.maximum(lz - 0.05, 0))
    f = mix(f, DARK * 0.8, thr * smoothstep(0.155, 0.12, lz))
    lid = ctx['sc'].tag_dist(P, 'lid', 'cut')
    f = mix(f, hexc('#4a3f3a'), 0.75 * smoothstep(0.0062, 0.0036, lid) * smoothstep(0.0008, 0.0030, lid))
    f = mix(f, JET * 0.45, smoothstep(0.0026, 0.0010, lid))
    c = mix(c, f, hw)
    ear = ctx['sc'].tag_dist(P, 'ear', 'cut')
    back = ctx['sc'].tag_dist(P, 'earback')
    el = smoothstep(0.003, 0.0, back) * smoothstep(0.040, 0.052, ly) * (ax > 0.04)
    er = HEAD.to_world((0.0555, 0.0320, 0.0050))
    up = np.linalg.norm(np.stack([x, y, z], 1) - er, axis=1)
    c = mix(c, mix(np.tile(JET, (n, 1)), WHITE * 1.05, smoothstep(0.022, 0.028, up + 0.002 * w2)), el)
    c = mix(c, hexc('#3a2c2a'), smoothstep(0.0010, 0.0002, ear) * smoothstep(0.030, 0.022, up))
    sc = ctx['sc']
    nose = smoothstep(0.0012, -0.0002, sc.tag_dist(P, 'nose'))
    pad = smoothstep(0.002, 0.0, sc.tag_dist(P, 'pad'))
    md = sc.tag_dist(P, 'mouth', 'cut')
    lip, mouth = smoothstep(0.0038, 0.0008, md), smoothstep(0.0012, 0.0002, md)
    c = mix(c, hexc('#1c1819'), nose)
    c = mix(c, hexc('#1a1617'), np.maximum(pad, lip))
    c = mix(c, mix(np.tile(hexc('#7b3b39'), (n, 1)), hexc('#2a1214'), smoothstep(0.12, 0.05, lz) * 0.9), mouth)
    skin = np.maximum(np.maximum(nose, pad), np.maximum(lip, mouth))
    rough = np.full(n, 0.80, F)
    rough = lerp(rough, 0.34, np.maximum(nose, mouth))
    rough = lerp(rough, 0.55, np.maximum(lip * (1 - mouth), pad))
    b = skin_bump(t)[1]
    q = np.maximum(nose, pad)
    return dict(col=c, rough=rough, bump=(b[0] * q, b[1] * q), fur_bump=1 - 0.9 * skin)


def eye_images():
    return iris_image(128, '#a8702c', '#4a2810', '#0c0604', pupil=0.44, iris_r=0.86)


def eye_frame():
    c, R = EYE
    fr = Frame(c, pitch=-4, yaw=36)
    return Frame(R=HEAD.R @ fr.R, t=HEAD.to_world(c))


def eyes():
    return [(eye_frame(), EYE[1], 'eye')]


# ---------------------------------------------------------------- slate plates

def plate_layout(fld):
    """Overlapping slabs along the spine and shoulders. Each: centre, frame, half sizes, bone, seed."""
    r = np.random.default_rng(21)
    out = []

    def put(x, z, hw, hl, th, tilt, roll_k, bones):
        g = fld.project(np.array([[abs(x), 0.42 if abs(x) < 0.05 else 0.37, z]], F), 8, 0.05)
        # settle on the surface straight below the requested x, z
        y = np.linspace(0.46, 0.15, 160)
        q = np.stack([np.full(160, abs(x)), y, np.full(160, z)], 1).astype(F)
        i = np.argmax(fld.sample(q) < 0)
        p = q[i].astype(float)
        n = unit(fld.body.grad(p[None].astype(F), 0.02)[0])
        for sx in ((1,) if x == 0 else (1, -1)):
            nn = n * [sx, 1, 1]
            fwd = unit(np.array([0, 0, 1.0]) - nn * nn[2])
            side = np.cross(nn, fwd)
            fr = Frame(p * [sx, 1, 1] + nn * th * 0.45, R=np.stack([side, nn, fwd], 1) @ rot_x(np.radians(tilt)) @ rot_y(np.radians(r.uniform(-9, 9))) @ rot_z(np.radians(r.uniform(-4, 4))))
            out.append(dict(c=fr.t.copy(), fr=fr, hw=hw * 1.13 * r.uniform(0.92, 1.08), hl=hl * 1.20 * r.uniform(0.94, 1.08), th=th * r.uniform(0.95, 1.2), bones=bones, seed=int(r.integers(1 << 30)), size=max(hw, hl) * 1.15))
    B = lambda z: ({'neck1': 1} if z > 0.17 else {'chest': 1} if z > 0.03 else {'spine2': 1} if z > -0.10 else {'spine1': 1} if z > -0.215 else {'hips': 1})
    for z, hw, hl, th in ((0.185, 0.040, 0.034, 0.013), (0.118, 0.053, 0.044, 0.016), (0.040, 0.063, 0.052, 0.019), (-0.045, 0.067, 0.055, 0.021), (-0.130, 0.064, 0.053, 0.020),
                          (-0.210, 0.056, 0.047, 0.018), (-0.280, 0.045, 0.039, 0.015), (-0.335, 0.031, 0.030, 0.012)):
        put(0, z, hw, hl, th, 15, 1, B(z))
    for z, x, hw, hl, th in ((0.140, 0.074, 0.034, 0.037, 0.012), (0.075, 0.096, 0.042, 0.046, 0.015), (0.002, 0.106, 0.042, 0.047, 0.015), (-0.085, 0.108, 0.041, 0.047, 0.015),
                             (-0.165, 0.102, 0.038, 0.043, 0.013), (-0.238, 0.088, 0.032, 0.037, 0.012)):
        put(x, z, hw, hl, th, 16, 1, B(z))
    for z, x, hw, hl, th in ((0.105, 0.120, 0.028, 0.034, 0.010), (0.040, 0.138, 0.028, 0.035, 0.010)):
        put(x, z, hw, hl, th, 16, 1, B(z))
    return out


def plate_part(pl, sk, ctx, tris=128):
    """One split-slate slab: irregular polygon outline, stepped cleavage layers, chipped rims."""
    r = np.random.default_rng(pl['seed'])
    hw, hl, th = pl['hw'], pl['hl'], pl['th']
    m = 7
    a = (np.arange(m) + r.uniform(-0.28, 0.28, m)) / m * 2 * np.pi
    nx, nz = np.cos(a), np.sin(a)
    rad = 1 / np.sqrt((nx / hw) ** 2 + (nz / hl) ** 2) * r.uniform(0.86, 1.04, m)
    off = r.uniform(0, 1, 3) * 5
    nz3 = Noise3(pl['seed'] % 97 + 200)

    def f(x, y, z):
        shp = np.broadcast(x, y, z).shape
        P = np.stack([np.broadcast_to(q, shp).ravel() for q in (x, y, z)], 1).astype(F)
        n1 = nz3.fbm(P * [1, 2.5, 1] + off, 0.030, 3).reshape(shp) * 0.0030
        n2 = nz3(P * [1, 4, 1] + off, 0.011).reshape(shp) * 0.0011
        d = np.full(shp, F(-1))
        for i in range(m):
            d = smax(d, (x * F(nx[i]) + z * F(nz[i]) - F(rad[i])) + n1 * 1.6, 0.006)
        # slab gets thicker to the back edge, domed top with split steps
        dome = 1 - 0.55 * ((x / hw) ** 2 + (z / hl) ** 2)
        step = 0.0022 * np.floor(np.clip((-z / hl + 0.35 * x / hw + n1 * 160) * 1.4 + 1.2, 0, 3))
        top = y - F(th * 0.5) * dome - step + n1 * 0.7 + n2
        bot = -y - F(th * 0.75)
        return smax(smax(d, top, 0.0035), bot, 0.004)
    g = 0.0016
    lo = np.array([-hw * 1.15, -th * 1.1, -hl * 1.15])
    hi = np.array([hw * 1.15, th * 1.6, hl * 1.15])
    n = np.ceil((hi - lo) / g).astype(int) + 1
    ax = [(lo[i] + np.arange(n[i]) * g).astype(F) for i in range(3)]
    d = f(ax[0][:, None, None], ax[1][None, :, None], ax[2][None, None, :]).astype(F)
    G = Grid(lo, g, d, False)
    v, fc = G.mesh()
    v2, f2 = meshops.decimate(v, fc, tris, None, sym=False)
    # discard the hidden underside
    fn = normalize(np.cross(v2[f2[:, 1]] - v2[f2[:, 0]], v2[f2[:, 2]] - v2[f2[:, 0]]))
    keep = ~((fn[:, 1] < -0.75) & (v2[f2].mean(1)[:, 1] < -th * 0.55))
    f2 = f2[keep]
    used = np.unique(f2)
    mp = -np.ones(len(v2), int)
    mp[used] = np.arange(len(used))
    v2, f2 = v2[used], mp[f2]
    # flattened-dome coordinates: walls fold outwards around the slab outline
    e = np.stack([v2[:, 0] / hw, v2[:, 2] / hl], 1)
    drop = np.clip(th * 0.55 - v2[:, 1], 0, None) * smoothstep(0.55, 0.95, np.linalg.norm(e, axis=1))
    uv = v2[:, [0, 2]] + normalize(e) * drop[:, None]
    p = Part('plate', pl['fr'].to_world(v2), f2, 'slate', density=1.35, authored=True, pc=uv[f2])
    p.plate, p.grid = pl, G
    return assign(p, sk, pl['bones'])


def slate(t, ctx):
    pl, G = t.part.plate, t.part.grid
    fr = pl['fr']
    L = np.stack(fr.local(*t.P.T), 1).astype(F)
    L = G.project(L, 3, 0.002)
    Nl = G.normal(L)
    Nw = normalize(Nl @ fr.R.T.astype(F))
    Nw = np.where((dot(Nw, t.N) > 0.1)[:, None], Nw, t.N)
    t.Nm = Nw
    s = pl['seed'] % 1000 * 0.013
    Q = L * F(1) + F(s)
    A = np.array([1, 3.5, 1], F)

    def h(P):
        q = np.stack(fr.local(*P.T), 1).astype(F) + F(s)
        lay = N1.fbm(q * A, 0.012, 4)
        crack = np.abs(N2.fbm(q, 0.030, 3))
        return 0.0007 * lay - 0.0012 * smoothstep(0.10, 0.0, crack) + 0.00025 * N3(q, 0.0016)
    h0, g = bump_from(t, h, 0.0005)
    n1, n2, n3 = N1.fbm(Q * A, 0.012, 4), N2.fbm(Q, 0.030, 3), N3.fbm(Q, 0.045, 3)
    c = mix(np.tile(hexc('#5b636b'), (len(Q), 1)), hexc('#3b4148'), np.clip(0.5 + 0.35 * n1, 0, 1))
    c = mix(c, hexc('#6f6a62'), np.clip(0.35 * n3, 0, 0.5))
    # curvature from the slab field: bright chipped rims, dark hollows
    e = 0.0035
    curv = (G.sample(L + Nl * e) - e) * 0 + (G.sample(L - Nl * e + 0) + e)
    lap = sum(G.sample(L + d) + G.sample(L - d) for d in np.eye(3, dtype=F) * F(0.0035)) / 0.0035
    edge = smoothstep(0.25, 0.95, lap + 0.25 * n1)
    rim_ = smoothstep(0.62, 0.86, np.sqrt((L[:, 0] / pl['hw']) ** 2 + (L[:, 2] / pl['hl']) ** 2) + 0.08 * n1)
    c = mix(c, hexc('#8d9496'), edge * (0.16 + 0.44 * rim_))
    c = mix(c, hexc('#23272c'), smoothstep(0.08, 0.0, np.abs(n2)) * 0.8)
    # mineral veins
    v = np.abs(N2.fbm(Q + 0.4, 0.038, 2) + 0.35 * N1(Q, 0.009))
    vein = smoothstep(0.028, 0.008, v) * smoothstep(0.0, 0.5, n3)
    c = mix(c, hexc('#7fb9ad'), vein * 0.75)
    # moss settles on top faces, in cracks and along the front seam under the next plate
    m = smoothstep(0.05, 0.75, 0.55 * n3 + 0.30 * N1.fbm(Q, 0.008, 2) + 0.55 * smoothstep(0.1, 0.9, L[:, 2] / pl['hl']) + 0.45 * smoothstep(0.55, 1.0, Nw[:, 1]) - 0.45 - 0.5 * edge)
    mc = mix(np.tile(hexc('#4c5a2a'), (len(Q), 1)), hexc('#83913f'), np.clip(0.5 + 0.5 * N3.fbm(Q, 0.0035, 2), 0, 1))
    c = mix(c, mc, m * 0.92)
    fz = skin_bump(t, 0.0016, 0.0005)[1]
    g = (g[0] * (1 - m) + fz[0] * m, g[1] * (1 - m) + fz[1] * m)
    ao = np.clip(ctx['field'].ao(t.P, t.N) * 1.2, 0.35, 1)
    ao = ao * lerp(0.45, 1.0, smoothstep(-pl['th'] * 0.7, pl['th'] * 0.1, L[:, 1]))
    c = c * lerp(0.55, 1, ao)[:, None]
    # bake through the slab normal: express it as a bump offset from the shading normal
    r = np.clip(0.74 - 0.16 * edge - 0.35 * vein + 0.18 * m + 0.05 * n1, 0.2, 1)
    return c, soft(g, 0.9), np.stack([ao, r, np.zeros_like(r)], 1).astype(F)


def _knot(S, V, w):
    """Tooled interlace: two sine cords with a border."""
    y = (V - w / 2) / w
    p = S / (w * 1.15) * 2 * np.pi
    a, b = np.abs(y - 0.20 * np.sin(p)), np.abs(y + 0.20 * np.sin(p))
    cord = np.maximum(smoothstep(0.085, 0.05, a) * smoothstep(0.02, 0.045, a), smoothstep(0.085, 0.05, b) * smoothstep(0.02, 0.045, b))
    dot_ = smoothstep(0.055, 0.03, np.hypot(((S / (w * 1.15) + 0.25) % 0.5 - 0.25) * 1.15, y))
    return np.maximum(cord, dot_)


def gear(ctx, sk, body, claws):
    out = quad.claw_parts([c for c in claws if c[0] == 'paw_f_x'], sk, 0.050, 0.0066, curve=0.55, rings=6, seg=7, squash=0.62)
    out += quad.claw_parts([c for c in claws if c[0] == 'paw_h_x'], sk, 0.026, 0.0050, curve=0.6)
    jf = HEAD.child(JAW_LOCAL, pitch=JAW_OPEN)
    up, dn = (0, 1, 0), (0, -1, 0)
    out += quad.tooth_parts([(0.0155, -0.0170, 0.1660, dn, 0.0140, 0.0036)] + [(0.0035 + 0.0042 * i, -0.0180, 0.1770 - 0.0014 * i * i, dn, 0.0046, 0.0019) for i in range(3)] +
                            [(0.0180 + 0.0014 * i, -0.0170, 0.148 - 0.0145 * i, dn, 0.0062, 0.0036) for i in range(3)], HEAD, 'head', sk)
    out += quad.tooth_parts([(0.0120, -0.0090, 0.1230, up, 0.0130, 0.0032)] + [(0.0030 + 0.0034 * i, -0.0090, 0.1310 - 0.0012 * i * i, up, 0.0042, 0.0017) for i in range(3)] +
                            [(0.0160 + 0.0020 * i, -0.0090, 0.102 - 0.0145 * i, up, 0.0060, 0.0034) for i in range(3)], jf, 'jaw', sk)
    v, f, pc = tube(jf.to_world(np.array([(0, -0.018, 0.020), (0, -0.0110, 0.045), (0, -0.0090, 0.075), (0, -0.0095, 0.100), (0, -0.0115, 0.120)])),
                    [0.0030, 0.0046, 0.0044, 0.0036, 0.0010], 8, squash=[4.2, 3.6, 3.3, 3.2, 5.0])
    out.append(assign(Part('tongue', v, f, 'tongue', pc=pc, authored=True, density=0.8), sk, {'jaw': 1.0}))
    S = ctx['straps']
    for name in ('side_l', 'side_r', 'breast', 'neck', 'girth'):
        P, N, s = S[name]
        w = SW[name]
        v, f, pc = strap(P, N, s, w, 0.0034, name in ('neck', 'girth'))
        p = Part(name, v, f, 'strap', pc=pc, authored=True, density=1.35)
        p.width = w
        p.J, p.W = nearest_skin(body, v)
        out.append(split_strip(p))

    def ride(part, p):
        part.J, part.W = nearest_skin(body, np.repeat(np.asarray(p, float)[None], len(part.v), 0))
        return part

    def plane(p, n_, lift):
        x = unit(np.cross([0, 1, 0.1], n_))
        return Frame(p + n_ * lift, R=np.stack([x, np.cross(n_, x), n_], 1))
    # bronze bosses where the side straps meet neck and girth bands
    for n in ('side_l', 'side_r'):
        for e in (0, -1):
            P, N, s = S[n]
            fr = plane(P[e], unit(N[e]), 0.0040)
            v, f, pc = lathe([(0.0225, -0.002), (0.0215, 0.0022), (0.0165, 0.0030), (0.0145, 0.0048), (0.0080, 0.0078), (0, 0.0088)], 16, fr)
            out.append(ride(Part('boss', v, f, 'boss', pc=pc, authored=False, density=2.2), P[e]))
    for q, at in (('neck', 0.335), ('neck', 0.665), ('girth', 0.35), ('girth', 0.65)):
        P, N, s = S[q]
        out += buckle(P, N, s, at, SW[q], body, scale=1.45)
    for q, T in (('neck', (0.03, 0.10, 0.17, 0.83, 0.90, 0.97)), ('girth', (0.42, 0.46, 0.54, 0.58)), ('side_l', (0.3, 0.5, 0.7)), ('side_r', (0.3, 0.5, 0.7))):
        P, N, s = S[q]
        for at in T:
            i = int(at * (len(P) - 1))
            fr = plane(P[i], unit(N[i]), 0.0030)
            v, f, pc = lathe([(0.0058, -0.001), (0.0052, 0.0016), (0.0030, 0.0032), (0, 0.0036)], 8, fr)
            out.append(ride(Part('stud', v, f, 'bronze', pc=pc, authored=False, density=2.0), P[i]))
    for pl in ctx['plates']:
        out.append(plate_part(pl, sk, ctx))
    log('plates', len(ctx['plates']))
    return out


def _boss(s, v):
    r, a = np.hypot(s, v), np.arctan2(v, s)
    ring = np.maximum(smoothstep(0.0009, 0.0003, np.abs(r - 0.0190)), smoothstep(0.0008, 0.0003, np.abs(r - 0.0152)))
    pet = smoothstep(0.10, 0.0, np.abs(np.cos(3 * a)) - 0.10) * smoothstep(0.0025, 0.004, r) * smoothstep(0.0145, 0.013, r)
    return -0.0008 * np.maximum(ring, pet)


WHISKERS = dict(x=0.040, y=-0.010, dy=0.0075, z=0.178, dz=0.0100, length=0.060, r=0.00045)
PAINT = dict(whisker=flat('#2a2624', 0.45, 0.1), lid=eyelid('#26232a'), coat=coat, claw=horn('#4a4038', '#cbb893', 0.38), tooth=tooth, tongue=flat('#a4514e', 0.38, 0.10, 0.0002), slate=slate,
             strap=leather('#4c2f1c', '#93663c', width=0.034, tool=_knot, rough=0.58), boss=metal('#a87b42', '#46301a', 0.38, _boss, '#4d7a68'), bronze=metal('#a87b42', '#46301a', 0.36))


def build(draft=False, out=None):
    import bristle
    quad.build(bristle, 1024 if draft else 2048, 0.0024 if draft else 0.0018, 0.0014 if draft else 0.0010, 10400, out)
