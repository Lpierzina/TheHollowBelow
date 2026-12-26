"""Fen, gray wolf: anatomy, markings and gear."""
from anatomy import *

NAME = 'fen'
SKEL = [
    ('root', None, (0, 0, 0)),
    ('hips', 'root', (0, 0.665, -0.40)),
    ('spine1', 'hips', (0, 0.680, -0.25)), ('spine2', 'spine1', (0, 0.685, -0.07)), ('chest', 'spine2', (0, 0.675, 0.11)),
    ('neck1', 'chest', (0, 0.70, 0.26)), ('neck2', 'neck1', (0, 0.79, 0.37)), ('head', 'neck2', (0, 0.868, 0.455)),
    ('jaw', 'head', (0, 0.842, 0.496)), ('ear_x', 'head', (0.052, 0.924, 0.451)), ('eye_x', 'head', (0.0350, 0.8755, 0.5655)),
    ('tail1', 'hips', (0, 0.700, -0.545)), ('tail2', 'tail1', (0, 0.660, -0.615)), ('tail3', 'tail2', (0, 0.595, -0.670)),
    ('tail4', 'tail3', (0, 0.515, -0.710)), ('tail5', 'tail4', (0, 0.430, -0.738)), ('tail6', 'tail5', (0, 0.350, -0.760)),
    ('scapula_x', 'chest', (0.052, 0.765, 0.135)), ('humerus_x', 'scapula_x', (0.088, 0.565, 0.275)), ('radius_x', 'humerus_x', (0.088, 0.435, 0.140)),
    ('carpus_x', 'radius_x', (0.080, 0.165, 0.160)), ('paw_f_x', 'carpus_x', (0.080, 0.045, 0.185)),
    ('femur_x', 'hips', (0.072, 0.625, -0.435)), ('tibia_x', 'femur_x', (0.100, 0.445, -0.310)), ('tarsus_x', 'tibia_x', (0.085, 0.235, -0.530)),
    ('paw_h_x', 'tarsus_x', (0.085, 0.045, -0.490)),
]
HEAD = Frame((0, 0.868, 0.455), pitch=13)
JAW_LOCAL = (0, -0.0185, 0.046)
JAW_OPEN = 11.0
JAW_PRESS = 6.2  # the deepened muzzle needs a firmer bite to seal the lips
J = {}
for n, p, q in SKEL:
    J[n] = np.array(q, float)


def sculpt():
    s = Sculpt()
    chain = [('hips', 0.12), ('spine1', 0.32), ('spine2', 0.52), ('chest', 0.74), ('neck1', 1.0)]
    # trunk: rows from rump to forechest (z, half width, top, widest, bottom, n_top, n_bot)
    s.add(Loft([
        (-0.590, 0.030, 0.700, 0.655, 0.590),
        (-0.565, 0.072, 0.734, 0.655, 0.545),
        (-0.500, 0.101, 0.762, 0.650, 0.512, 2.1, 2.2),
        (-0.400, 0.112, 0.774, 0.640, 0.492, 2.1, 2.2),
        (-0.270, 0.110, 0.774, 0.625, 0.468, 2.1, 2.2),
        (-0.130, 0.118, 0.772, 0.615, 0.436, 2.1, 2.2),
        (0.010, 0.132, 0.780, 0.610, 0.402, 2.1, 2.1),
        (0.110, 0.138, 0.800, 0.610, 0.384, 2.0, 2.0),
        (0.200, 0.130, 0.812, 0.620, 0.392, 2.0, 1.9),
        (0.285, 0.108, 0.800, 0.640, 0.432, 2.0, 1.9),
        (0.350, 0.070, 0.755, 0.650, 0.500),
        (0.375, 0.022, 0.700, 0.650, 0.590),
    ]), 0, chain, 0.80, lambda x, y, z: _trunk_flow(x, y, z))
    # neck lost in a deep winter ruff
    s.add(Curve([(0, 0.665, 0.165), (0, 0.735, 0.285), (0, 0.812, 0.380), (0, 0.864, 0.452)],
                [(0, 0.120, 0.150), (0.35, 0.127, 0.160), (0.65, 0.120, 0.140), (0.88, 0.098, 0.106), (1, 0.074, 0.076)], n=40), 0.06,
          [('chest', 0.0), ('neck1', 0.35), ('neck2', 0.78), ('head', 1.0)], 1.0, lambda x, y, z: _neck_flow(x, y, z))
    s.add(Ellipsoid((0, 0.650, 0.315), (0.088, 0.140, 0.070), rot_x(-0.45)), 0.05, [('chest', 0)], 1.0, (0, -1, 0.12))  # chest ruff
    s.add(Ellipsoid((0, 0.530, 0.285), (0.062, 0.090, 0.060), rot_x(-0.20)), 0.05, [('chest', 0)], 1.0, (0, -1, -0.05))  # brisket apron
    # shoulder group
    s.add(Limb((0.066, 0.755, 0.130), (0.098, 0.575, 0.270), [(0, 0.026, 0.060), (0.4, 0.040, 0.082), (1, 0.042, 0.060)]), 0.045, 'scapula_x', 0.75, (0.05, -0.55, -0.8))
    s.add(Limb((0.097, 0.590, 0.262), (0.094, 0.440, 0.145), [(0, 0.042, 0.058), (0.5, 0.045, 0.060), (1, 0.038, 0.047)]), 0.035, 'humerus_x', 0.60, (0.05, -1, -0.35))
    s.add(Limb((0.088, 0.660, 0.095), (0.094, 0.440, 0.112), [(0, 0.032, 0.054), (0.5, 0.042, 0.062), (1, 0.032, 0.036)]), 0.04, [('scapula_x', 0), ('humerus_x', 0.6)], 0.72, (0.05, -1, -0.3))
    # forearm, carpus, metacarpus
    s.add(Limb((0.091, 0.445, 0.140), (0.081, 0.165, 0.160), [(0, 0.038, 0.049, -0.002), (0.22, 0.0375, 0.0480, 0.0), (0.5, 0.0315, 0.0375), (0.82, 0.0265, 0.0300), (1, 0.0270, 0.0305)]), 0.025, 'radius_x', 0.30)
    s.add(Limb((0.091, 0.430, 0.100), (0.085, 0.255, 0.124), [(0, 0.020, 0.028), (0.5, 0.020, 0.024), (1, 0.010, 0.011)]), 0.030, 'radius_x', 0.62, (0, -1, -0.45))  # elbow feather
    s.add(Ellipsoid((0.081, 0.160, 0.166), (0.0285, 0.031, 0.0300)), 0.014, 'carpus_x', 0.20, (0, -1, 0))
    s.add(Limb((0.081, 0.160, 0.163), (0.080, 0.050, 0.186), [(0, 0.0275, 0.0280), (0.5, 0.0285, 0.0260), (1, 0.0330, 0.0275)]), 0.018, 'carpus_x', 0.20)
    claws = [('paw_f_x', c) for c in paw(s, 'paw_f_x', None, 0.081, 0.182, toe_r=0.0202, spread=0.0245, fwd=0.066, y=0.041, fur=0.16)]
    # hindquarters
    s.add(Limb((0.070, 0.655, -0.445), (0.104, 0.450, -0.325), [(0, 0.054, 0.104), (0.45, 0.060, 0.110), (1, 0.043, 0.066)]), 0.055, 'femur_x', 0.80, (0.05, -1, -0.45))
    s.add(Limb((0.058, 0.660, -0.535), (0.094, 0.395, -0.448), [(0, 0.044, 0.054), (0.45, 0.054, 0.074), (0.8, 0.044, 0.056), (1, 0.024, 0.030)]), 0.045, [('femur_x', 0), ('femur_x', 0.65), ('tibia_x', 1.0)], 1.0, (0, -1, -0.30))  # hamstrings, breeches
    s.add(Ellipsoid((0.102, 0.458, -0.322), (0.032, 0.046, 0.032)), 0.03, [('tibia_x', 0)], 0.50, (0, -1, -0.4))
    s.add(Limb((0.102, 0.450, -0.330), (0.086, 0.245, -0.520), [(0, 0.041, 0.060), (0.3, 0.040, 0.056), (0.65, 0.0300, 0.0375), (1, 0.0245, 0.0275)]), 0.03, 'tibia_x', 0.45)
    s.add(Limb((0.092, 0.385, -0.440), (0.086, 0.262, -0.552), [(0, 0.020, 0.030), (0.6, 0.0140, 0.0160), (1, 0.0150, 0.0165)]), 0.022, 'tibia_x', 0.55, (0, -1, -0.5))  # achilles, trouser hem
    s.add(Ellipsoid((0.086, 0.243, -0.539), (0.0235, 0.031, 0.0290)), 0.014, 'tarsus_x', 0.20, (0, -1, 0))
    s.add(Limb((0.086, 0.235, -0.532), (0.085, 0.050, -0.488), [(0, 0.0240, 0.0290), (0.4, 0.0235, 0.0260), (1, 0.0290, 0.0250)]), 0.016, 'tarsus_x', 0.20)
    claws += [('paw_h_x', c) for c in paw(s, 'paw_h_x', None, 0.085, -0.492, toe_r=0.0185, spread=0.0222, fwd=0.061, y=0.039, fur=0.16)]
    # tail
    tail = Curve([(0, 0.705, -0.530), J['tail2'], J['tail3'], J['tail4'], J['tail5'], J['tail6'], (0, 0.262, -0.788)],
                 [(0, 0.044, 0.046), (0.16, 0.058, 0.060), (0.42, 0.084, 0.086), (0.68, 0.086, 0.088), (0.86, 0.062, 0.064), (0.96, 0.028, 0.030), (1, 0.008, 0.008)], n=20)
    s.add(tail, 0.035, [('hips', -0.05), ('tail1', 0.1), ('tail2', 0.27), ('tail3', 0.45), ('tail4', 0.62), ('tail5', 0.80), ('tail6', 0.95)], 1.0)
    head(s)
    return s, claws


def _trunk_flow(x, y, z):
    shp = np.broadcast(x, y, z).shape
    x, y, z = (np.broadcast_to(a, shp).astype(F) for a in (x, y, z))
    side = np.clip((0.76 - y) / 0.25, 0, 1)
    return np.stack([np.sign(x) * 0.10 * side, -0.25 - 0.75 * side, np.full(shp, F(-1))], -1)


def _neck_flow(x, y, z):
    shp = np.broadcast(x, y, z).shape
    x, y, z = (np.broadcast_to(a, shp).astype(F) for a in (x, y, z))
    under = np.clip((z - 0.20 - (y - 0.62) * 0.8) / 0.12, 0, 1)
    return np.stack([np.sign(x) * 0.15, -0.9 - 0.6 * under, -1 + 1.25 * under], -1)


def head(s):
    h = s.at(HEAD)
    back = lambda x, y, z: _face_flow(x, y, z)
    h.add(Loft([
        (-0.060, 0.062, 0.040, -0.012, -0.064),
        (-0.020, 0.077, 0.060, -0.004, -0.068),
        (0.020, 0.0820, 0.0680, -0.002, -0.064, 2.2, 2.2),
        (0.056, 0.0765, 0.0675, 0.000, -0.054, 2.3, 2.3),
        (0.086, 0.0615, 0.0600, 0.002, -0.039, 2.3, 2.5),
        (0.110, 0.0480, 0.0480, 0.004, -0.0315, 2.2, 3.0),
        (0.133, 0.0388, 0.0385, 0.003, -0.0310, 2.4, 3.6),
        (0.160, 0.0338, 0.0330, 0.001, -0.0305, 2.7, 4.0),
        (0.190, 0.0308, 0.0290, 0.000, -0.0290, 2.8, 4.0),
        (0.213, 0.0277, 0.0245, 0.000, -0.0245, 2.6, 3.2),
        (0.229, 0.0200, 0.0170, 0.000, -0.0160),
        (0.237, 0.0070, 0.0070, 0.000, -0.0070),
    ]), 0.03, 'head', 0.12, back)
    h.add(Limb((0.012, 0.0465, 0.112), (0.052, 0.0520, 0.080), [(0, 0.006, 0.007), (0.55, 0.0085, 0.0085), (1, 0.007, 0.008)]), 0.012, 'head', 0.10, back)  # brow
    h.add(Limb((0.032, 0.004, 0.118), (0.070, -0.004, 0.046), [(0, 0.008, 0.010), (0.6, 0.013, 0.016), (1, 0.015, 0.020)]), 0.022, 'head', 0.16, back)  # zygoma
    h.add(Ellipsoid((0.055, -0.024, 0.052), (0.029, 0.036, 0.042)), 0.025, 'head', 0.35, back)  # masseter
    # orbit hollow, then lids
    h.cut(Ellipsoid((0.0470, 0.0270, 0.1235), (0.013, 0.0135, 0.021)), 0.018)
    # sagittal furrow and stop
    h.cut(Limb((0, 0.0755, 0.05), (0, 0.0530, 0.124), 0.006), 0.020)
    eye(h, (0.0372, 0.0335, 0.1010), 33, 2, 0.0115, tilt=19, open_up=0.40, open_dn=0.40, width=1.12, lid=0.0030, inner_drop=0.25)
    # nose leather
    h.add(Ellipsoid((0, 0.0110, 0.2300), (0.0185, 0.0140, 0.0125)), 0.005, 'head', 0.0, None, 'nose')
    h.add(Limb((0, 0.006, 0.2360), (0, -0.0150, 0.2310), [(0, 0.0085, 0.006), (1, 0.003, 0.004)]), 0.004, 'head', 0.0, None, 'nose')
    h.cut(Ellipsoid((0.0082, 0.0095, 0.2430), (0.0040, 0.0044, 0.0050)), 0.002)
    h.cut(Limb((0.0095, 0.0085, 0.2405), (0.0172, 0.0050, 0.2330), [(0, 0.0015, 0.0015), (1, 0.0010, 0.0010)]), 0.002)
    h.cut(Limb((0, 0.008, 0.2430), (0, -0.0195, 0.2350), 0.0009), 0.0025)
    # lower jaw, sculpted open
    j = s.at(HEAD.child(JAW_LOCAL, pitch=JAW_OPEN))
    j.add(Loft([
        (-0.020, 0.044, -0.004, -0.024, -0.047),
        (0.030, 0.0400, -0.0020, -0.0200, -0.0440, 4, 2.2),
        (0.070, 0.0315, -0.0010, -0.0170, -0.0390, 4, 2.2),
        (0.105, 0.0260, -0.0010, -0.0150, -0.0340, 4, 2.2),
        (0.135, 0.0220, -0.0020, -0.0140, -0.0300, 4, 2.2),
        (0.161, 0.0178, -0.0035, -0.0125, -0.0240, 3, 2.2),
        (0.173, 0.0065, -0.0070, -0.0115, -0.0160),
    ]), 0.007, [('head', -0.1), ('jaw', 0.30), ('jaw', 1)], 0.10, back)
    # mouth cavity
    h.cut(Loft([(0.060, 0.008, -0.020, -0.023, -0.026), (0.085, 0.0225, -0.015, -0.022, -0.0280), (0.13, 0.0245, -0.0140, -0.025, -0.036, 2.5, 3), (0.18, 0.0220, -0.0155, -0.0265, -0.044, 2.5, 3),
                (0.212, 0.0180, -0.0165, -0.0250, -0.046), (0.221, 0.004, -0.0200, -0.0250, -0.040)]), 0.002, 'mouth')
    j.cut(Loft([(0.010, 0.008, 0.004, -0.007, -0.018), (0.040, 0.0270, 0.010, -0.005, -0.0200), (0.095, 0.0200, 0.010, -0.004, -0.0195), (0.135, 0.0160, 0.010, -0.004, -0.0150), (0.153, 0.004, 0.004, -0.004, -0.010)]), 0.002, 'mouth')
    # ears
    e = ear_frame()
    q = s.at(e)
    q.add(ear_field(0.080, 0.0385, 0.0095, 0.50, lean=0.05), 0.012, [('ear_x', 0)], 0.14, lambda x, y, z: np.broadcast_to(e.dir((0, 1, 0)).astype(F), np.broadcast(x, y, z).shape + (3,)), 'earback')
    q.cut(ear_inner(0.080, 0.0385, 0.0095, 0.50, lean=0.05, depth=0.60), 0.002, 'ear')
    ruff(s)


def ear_frame():
    return HEAD.child((0.0500, 0.0530, 0.0040), roll=-17, yaw=24, pitch=-9)


def _face_flow(x, y, z):
    shp = np.broadcast(x, y, z).shape
    x, y, z = (np.broadcast_to(a, shp).astype(F) for a in (x, y, z))
    lx, ly, lz = HEAD.local(x, y, z)
    side = np.clip(np.abs(lx) / 0.05, 0, 1)
    low = np.clip((0.02 - ly) / 0.05, 0, 1)
    d = np.stack([np.sign(x) * 0.55 * side * np.clip((0.19 - lz) / 0.1, 0, 1), 0.28 * (1 - low) - 0.42 * low, np.full(shp, F(-1))], -1)
    return d @ HEAD.R.T.astype(F)


def ruff(s):
    """Cheek ruff and mane locks give the wolf its silhouette."""
    h = HEAD
    q = s.at(h)
    q.add(Ellipsoid((0.060, -0.026, 0.006), (0.040, 0.076, 0.050), rot_y(-0.35) @ rot_x(0.25)), 0.03, [('head', 0)], 0.85, lambda x, y, z: _face_flow(x, y, z))


# ---------------------------------------------------------------- look
from pipeline import *
from coat import *
import quad

HEAD_BOX = ((0, 0.012, 0.09), np.array([0.13, 0.175, 0.175]))
COAT = dict(bump_max=0.8)
EYE = ((0.0372, 0.0335, 0.1010), 0.0115)


def lock_len(fur):
    return np.clip(0.007 + 0.058 * np.asarray(fur), 0.007, 0.066).astype(F)


COLLAR = None


def collar_path(fld):
    c = np.array([0, 0.775, 0.335])
    ax = unit([0, 0.62, 0.78])
    u, w = np.array([1.0, 0, 0]), np.cross(ax, [1.0, 0, 0])
    G = [c + (u * np.cos(a) + w * np.sin(a)) * 0.155 for a in np.linspace(0, 2 * np.pi, 14, endpoint=False)]
    return surface_path(fld, G, True, 44, 0.0045, smooth=6, it=10)


def groom(P, N, fur, comb, ctx):
    """Species-specific fur length edits on top of the per-muscle values."""
    if 'collar' not in ctx:
        ctx['collar'] = collar_path(ctx['field'])
    C = ctx['collar'][0]
    d = cKDTree(C).query(P)[0]
    fur = fur * lerp(0.05, 1.0, smoothstep(0.012, 0.048, d))
    lx, ly, lz = HEAD.local(*P.T.astype(F))
    ax = np.abs(lx)
    # muzzle and brow stay short, cheeks lengthen backwards
    onhead = smoothstep(-0.05, 0.0, lz) * smoothstep(-0.10, -0.07, ly)
    face = lerp(0.10, 0.045, smoothstep(0.08, 0.17, lz))
    cheek = smoothstep(0.075, 0.0, lz) * smoothstep(0.035, 0.065, ax + np.maximum(-ly, 0) * 0.7)
    f2 = face + 0.85 * cheek + 0.16 * smoothstep(0.05, 0.0, lz)
    earw = smoothstep(0.075, 0.085, ly) * smoothstep(-0.05, -0.03, lz)
    f2 = lerp(f2, 0.10, earw)
    fur = np.where(onhead > 0, lerp(fur, np.minimum(fur + 0.02, f2), onhead), fur)
    e = np.linalg.norm(np.stack([ax - EYE[0][0], ly - EYE[0][1], lz - EYE[0][2]], 1), axis=1)
    fur = fur * smoothstep(0.012, 0.026, e)
    sc = ctx['sc']
    fur = fur * smoothstep(-0.001, 0.006, np.maximum(sc.tag_dist(P, 'nose'), 0)) * smoothstep(0.0, 0.004, sc.tag_dist(P, 'pad'))
    fur = fur * smoothstep(0.0, 0.004, sc.tag_dist(P, 'mouth', 'cut'))
    ear = sc.tag_dist(P, 'ear', 'cut')
    fur = np.where(ear < 0.0015, 0.16 * smoothstep(0.158, 0.09, ly) + 0.02, fur)
    return np.clip(fur, 0, 1).astype(F), comb


def density(v):
    lx, ly, lz = HEAD.local(*v.T.astype(F))
    ax = np.abs(lx)
    w = 0.32 + 0.38 * smoothstep(-0.04, 0.05, lz) * smoothstep(-0.12, -0.08, ly)
    e = np.linalg.norm(np.stack([ax - EYE[0][0], ly - EYE[0][1], lz - EYE[0][2]], 1), axis=1)
    w = np.maximum(w, smoothstep(0.030, 0.012, e))
    w = np.maximum(w, 0.9 * smoothstep(0.195, 0.215, lz))
    w = np.maximum(w, 0.85 * smoothstep(0.068, 0.082, ly) * smoothstep(-0.06, -0.04, lz) * (ax > 0.012))
    w = np.maximum(w, 0.45 * smoothstep(0.10, 0.05, v[:, 1]))
    w = w - 0.20 * smoothstep(-0.10, 0.02, v[:, 2]) * smoothstep(0.30, 0.10, v[:, 2]) * (v[:, 1] > 0.45)
    return np.clip(w, 0.02, 1)


CREAM, PALE, GREY, SLATE, COALC, OCHRE = (hexc(c) for c in ('#aaa69f', '#868480', '#626266', '#3b3c42', '#1b1c20', '#7a6750'))


def markings(t, k, ctx):
    P, N = t.P, t.Nm
    n = len(P)
    wob = N1.fbm(P, 0.075, 3) * 0.6 + k['big'][:, 1] * 0.24 + k['small'][:, 1] * 0.20 + k['s2'] * 0.22
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
    c = np.tile(CREAM, (n, 1))
    # saddle line dips over the shoulder and rises at the flank
    line = np.interp(z, [-0.6, -0.45, -0.25, -0.05, 0.12, 0.30, 0.42], [0.60, 0.60, 0.635, 0.63, 0.60, 0.70, 0.79])
    q = (y - line) / 0.085 + wob * 0.42
    c = mix(c, PALE, smoothstep(-1.8, -0.5, q))
    c = mix(c, GREY, smoothstep(-0.8, 0.35, q))
    c = mix(c, OCHRE * 0.95, 0.35 * smoothstep(-0.9, -0.1, q) * smoothstep(0.7, 0.0, q))
    c = mix(c, SLATE, smoothstep(0.1, 0.95, q))
    # guard hairs: near-black tips in broken bands along the back and mantle
    band = smoothstep(0.35, 1.5, q + 0.55 * k['big'][:, 1] + 0.35 * k['s2'])
    c = mix(c, COALC, 0.80 * band * smoothstep(0.35, 0.85, k['big'][:, 2] + 0.18 * k['s']))
    # legs: pale with a warm shin line in front
    leg = smoothstep(0.44, 0.36, y)
    c = mix(c, mix(np.tile(CREAM, (n, 1)), PALE, np.clip(0.4 + 0.3 * wob, 0, 1)), leg)
    c = mix(c, OCHRE * 0.8, 0.50 * leg * smoothstep(0.25, 0.9, N[:, 2]) * smoothstep(0.0, 0.05, z) * smoothstep(0.03, 0.12, y))
    c = mix(c, GREY, 0.45 * smoothstep(0.62, 0.46, y) * smoothstep(0.26, 0.40, y) * (z < -0.1) * smoothstep(0.02, 0.09, N[:, 0] * np.sign(P[:, 0])))
    # tail: dark dorsal stripe and tip
    tl = smoothstep(-0.55, -0.60, z)
    dors = smoothstep(-0.1, 0.75, -N[:, 2] * 0.8 + N[:, 1] * 0.6 + 0.25 * wob)
    tc = mix(mix(np.tile(PALE, (n, 1)), GREY, np.clip(0.45 + 0.4 * wob, 0, 1)), SLATE * 0.8, dors)
    tc = mix(tc, COALC, smoothstep(0.40, 0.31, y + 0.02 * wob))
    c = mix(c, tc, tl)
    # head
    lx, ly, lz = HEAD.local(*P.T)
    ax = np.abs(lx)
    hw = smoothstep(-0.055, -0.005, lz + 0.012 * wob) * smoothstep(-0.12, -0.08, ly)
    w2 = N2.fbm(P, 0.022, 3) * 0.5 + k['s2'] * 0.22
    f = np.tile(CREAM, (n, 1)) * 1.05
    crown = smoothstep(0.012, 0.034, ly + 0.009 * w2 + 0.10 * np.maximum(ax - 0.040, 0))
    f = mix(f, GREY * 0.80, crown * smoothstep(0.158, 0.118, lz))
    f = mix(f, SLATE, 0.75 * crown * smoothstep(0.125, 0.06, lz + 0.015 * w2) * smoothstep(0.0, 0.5, 0.75 + w2))
    # greyed bridge fades into the brow
    br = smoothstep(0.026, 0.006, ax + 0.005 * w2 - 0.05 * np.maximum(0.13 - lz, 0)) * smoothstep(0.0, 0.016, ly)
    f = mix(f, mix(OCHRE, GREY, 0.55) * 0.70, 0.85 * br * smoothstep(0.08, 0.13, lz))
    f = mix(f, SLATE * 0.95, 0.45 * smoothstep(0.012, 0.002, ax + 0.004 * w2) * smoothstep(0.0, 0.012, ly) * smoothstep(0.05, 0.10, lz) * smoothstep(0.20, 0.12, lz))
    # cheek shadow band behind the eye
    ck = np.exp(-(((ax - 0.055) / 0.016) ** 2 + ((ly - 0.018) / 0.013) ** 2)) * smoothstep(0.11, 0.07, lz)
    f = mix(f, GREY * 0.75, np.clip(ck * 0.8 + 0.2 * ck * w2, 0, 1))
    # pale brow spots
    e = np.linalg.norm(np.stack([ax - 0.027, ly - 0.052, lz - 0.106], 1), axis=1)
    f = mix(f, CREAM * 1.05, 0.62 * smoothstep(0.0150, 0.0050, e + 0.0060 * w2))
    # kohl hugs the lid opening and trails to the inner corner
    lid = ctx['sc'].tag_dist(P, 'lid', 'cut')
    f = mix(f, GREY * 0.62, 0.8 * smoothstep(0.0085, 0.0025, lid + 0.0014 * w2))
    f = mix(f, COALC * 0.5, smoothstep(0.0030, 0.0012, lid + 0.0004 * w2))
    c = mix(c, f, hw)
    # ears
    ear = ctx['sc'].tag_dist(P, 'ear', 'cut')
    el = smoothstep(0.066, 0.080, ly) * smoothstep(-0.06, -0.04, lz) * (ax > 0.012)
    eo = mix(np.tile(mix(OCHRE, GREY, 0.45) * 0.75, (n, 1)), SLATE * 0.7, smoothstep(0.105, 0.145, ly + 0.01 * w2))
    c = mix(c, eo, el)
    rim = smoothstep(0.004, 0.0, np.abs(ear - 0.0015)) * el
    c = mix(c, COALC, 0.7 * rim)
    inner = smoothstep(0.0012, 0.0002, ear)
    ic = mix(np.tile(CREAM * 0.80, (n, 1)), hexc('#5a4038'), np.clip(smoothstep(0.075, 0.110, ly) * 0.75 - 0.25 * k['s2'], 0, 1))
    c = mix(c, ic, inner)
    # bare skin
    rough = np.full(n, 0.80, F)
    fb = np.ones(n, F)
    nose = smoothstep(0.0012, -0.0002, ctx['sc'].tag_dist(P, 'nose'))
    pad = smoothstep(0.002, 0.0, ctx['sc'].tag_dist(P, 'pad'))
    lip = smoothstep(0.0068, 0.0022, ctx['sc'].tag_dist(P, 'mouth', 'cut') + 0.0010 * w2)
    mouth = smoothstep(0.0012, 0.0002, ctx['sc'].tag_dist(P, 'mouth', 'cut'))
    jx, jy, jz = HEAD.child(JAW_LOCAL, pitch=JAW_OPEN).local(*P.T)  # dark lower lip closes the front of the bite
    lip = np.maximum(lip, smoothstep(-0.0085, -0.0055, jy + 0.0012 * w2) * smoothstep(0.004, 0.0, jy) * smoothstep(0.120, 0.140, jz) * hw)
    c = mix(c, hexc('#1d1a1b'), np.maximum(nose, np.maximum(pad * 0.9, lip)))
    gum = mix(np.tile(hexc('#7b3b39'), (n, 1)), hexc('#2a1214'), smoothstep(0.15, 0.06, lz) * 0.9)
    c = mix(c, gum, mouth)
    skin = np.maximum(np.maximum(nose, pad), np.maximum(lip, mouth))
    rough = lerp(rough, 0.34, np.maximum(nose, mouth))
    rough = lerp(rough, 0.55, np.maximum(lip * (1 - mouth), pad))
    b = skin_bump(t)[1]
    sk = np.maximum(nose, pad)
    return dict(col=c, rough=rough, bump=(b[0] * sk, b[1] * sk), fur_bump=1 - 0.9 * skin)


def eye_images():
    return iris_image(192, '#f2b544', '#a85c14', '#120904', pupil=0.40, iris_r=0.80)


def eye_frame():
    c, R = EYE
    fr = Frame(c, pitch=-2, yaw=31)
    return Frame(R=HEAD.R @ fr.R, t=HEAD.to_world(c))


def eyes():
    return [(eye_frame(), EYE[1], 'eye')]


def gear(ctx, sk, body, claws):
    fld = ctx['field']
    out = quad.claw_parts(claws, sk, 0.0165, 0.0040)
    jf = HEAD.child(JAW_LOCAL, pitch=JAW_OPEN)
    up, dn = (0, 1, 0), (0, -1, 0)
    out += quad.tooth_parts([(0.0165, -0.0185, 0.197, dn, 0.0100, 0.0034)] + [(0.0045 + 0.0050 * i, -0.0185, 0.2075 - 0.0022 * i * i, dn, 0.0040, 0.0022) for i in range(3)] +
                            [(0.0190 + 0.0013 * i, -0.0185, 0.185 - 0.0155 * i, dn, 0.0062 + 0.0012 * i, 0.0036) for i in range(4)], HEAD, 'head', sk)
    out += quad.tooth_parts([(0.0135, -0.0085, 0.1470, up, 0.0115, 0.0030)] + [(0.0036 + 0.0040 * i, -0.0095, 0.1530 - 0.0015 * i * i, up, 0.0036, 0.0020) for i in range(3)] +
                            [(0.0175 + 0.0018 * i, -0.0085, 0.126 - 0.0150 * i, up, 0.0062 + 0.0012 * i, 0.0034) for i in range(4)], jf, 'jaw', sk)
    # tongue
    v, f, pc = tube(jf.to_world(np.array([(0, -0.018, 0.030), (0, -0.0105, 0.060), (0, -0.0085, 0.095), (0, -0.0095, 0.125), (0, -0.0115, 0.146)])),
                    [0.0030, 0.0046, 0.0044, 0.0036, 0.0010], 8, squash=[4.2, 3.4, 3.3, 3.4, 5.0], up=(0, 1, 0))
    t = Part('tongue', v, f, 'tongue', pc=pc, authored=True, density=0.8)
    out.append(assign(t, sk, {'jaw': 1.0}))
    # collar
    P, N, s = ctx['collar']
    v, f, pc = strap(P, N, s, 0.024, 0.0030, True)
    c = Part('collar', v, f, 'collar', pc=pc, authored=True, density=1.9)
    c.width = 0.024
    c.J, c.W = nearest_skin(body, v)
    out.append(split_strip(c))
    # hanging token: bronze ring and a carved horn disc
    i = np.argmin(P[:, 1])
    p, nn = P[i], N[i]
    fr = Frame(p + nn * 0.007 + np.array([0, -0.020, 0.004]), R=np.stack([[1, 0, 0], np.cross(unit(nn * [0, 0.25, 1]), [1, 0, 0]), unit(nn * [0, 0.25, 1])], 1))
    v, f, pc = lathe([(0.0001, -0.0022), (0.0150, -0.0022), (0.0162, -0.0010), (0.0162, 0.0010), (0.0150, 0.0024), (0.0125, 0.0022), (0.0118, 0.0014), (0.0, 0.0014)], 18, fr)
    d = Part('token', v, f, 'token', pc=pc, authored=False, density=3.0)
    d.chart = (normalize(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])) @ fr.R[:, 2] < -0.3).astype(int)
    d.J, d.W = nearest_skin(body, np.repeat(p[None], len(v), 0))
    out.append(d)
    a = np.linspace(0, 2 * np.pi, 11)[:-1]
    ring = p + nn * 0.006 + np.array([0, -0.002, 0.002]) + np.stack([np.zeros(10), np.cos(a) * 0.0062, np.sin(a) * 0.0062], 1)
    v, f, pc = tube(np.vstack([ring, ring[:1]]), 0.0014, 5, cap=False, up=(1, 0, 0))
    r = Part('ring', v, f, 'bronze', pc=pc, authored=True, density=1.5)
    r.J, r.W = nearest_skin(body, np.repeat(p[None], len(v), 0))
    out.append(r)
    # buckle on the wolf's right side of the neck
    out += buckle(P, N, s, 0.30, 0.024, body)
    return out


def buckle(P, N, s, at, w, body, painter='bronze', scale=1.0):
    """Rectangular belt buckle with a tongue, riding a strap at parameter `at` (0..1)."""
    i = int(at * (len(P) - 1))
    p, n = P[i], unit(N[i])
    t = unit(P[min(i + 1, len(P) - 1)] - P[i - 1])
    b = np.cross(n, t)
    o = p + n * 0.0050 * scale
    a, h = 0.0115 * scale, w * 0.66
    c = [(-a, -h), (a, -h), (a * 1.12, 0), (a, h), (-a, h), (-a * 1.0, 0)]
    pts = np.array([o + t * x + b * y for x, y in c + c[:1]])
    # rounded corners by subdivision
    q = []
    for u, v_ in zip(pts[:-1], pts[1:]):
        q += [u * 0.82 + v_ * 0.18, u * 0.18 + v_ * 0.82]
    q = np.array(q + q[:1])
    v, f, pc = tube(q, 0.0021 * scale, 5, cap=False, up=n)
    B = Part('buckle', v, f, painter, pc=pc, authored=True, density=1.5)
    B.J, B.W = nearest_skin(body, np.repeat(p[None], len(v), 0))
    v, f, pc = tube(np.array([o - t * a * 1.05, o + n * 0.0016, o + t * a * 1.15]), 0.0016 * scale, 5, up=n)
    T_ = Part('tongue_pin', v, f, painter, pc=pc, authored=True, density=1.5)
    T_.J, T_.W = nearest_skin(body, np.repeat(p[None], len(v), 0))
    return [B, T_]


def _token(s, v):
    """Ranger's mark: an arrow over two fir boughs, cut into the disc."""
    r = np.hypot(s, v)
    line = lambda x0, y0, x1, y1, w: smoothstep(w, w * 0.4, _seg(s, v, x0, y0, x1, y1))
    m = line(0, -0.0085, 0, 0.0085, 0.0011)
    for k in (-1, 1):
        m = np.maximum(m, line(0, 0.0088, k * 0.0034, 0.0048, 0.0010))
        for j in range(3):
            m = np.maximum(m, line(0, -0.0068 + 0.0032 * j, k * (0.0062 - 0.0010 * j), -0.0036 + 0.0032 * j, 0.0009))
    m = np.maximum(m, smoothstep(0.0012, 0.0004, np.abs(r - 0.0138)) * 0.7)
    return -0.0007 * m


def _seg(x, y, x0, y0, x1, y1):
    dx, dy = x1 - x0, y1 - y0
    t = np.clip(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy), 0, 1)
    return np.hypot(x - x0 - t * dx, y - y0 - t * dy)


def _collar_tool(S, V, w):
    """Blind-tooled diamonds between the stitch rows."""
    a = np.abs(((S / 0.0125) % 1) - 0.5) * 2
    b = np.abs(V - w / 2) / (w * 0.24)
    return smoothstep(0.14, 0.04, np.abs(a + b - 0.86)) + smoothstep(0.24, 0.12, a + b)



def warp(P):
    """Shorter, deeper, slightly broader muzzle; identity behind the front of the eyes."""
    lx, ly, lz = HEAD.local(*np.asarray(P, float).T)
    u = np.maximum(lz - 0.112, 0)
    k = smoothstep(0.112, 0.150, lz)
    z = np.where(lz > 0.112, 0.112 + u * (1 - 0.17 * smoothstep(0.0, 0.03, u)), lz)
    y = -0.004 + (ly + 0.004) * (1 + 0.15 * k)
    return HEAD.to_world(np.stack([lx * (1 + 0.10 * k), y, z], 1))


WHISKERS = dict(x=0.040, y=-0.010, dy=0.0080, z=0.212, dz=0.0110, length=0.062, r=0.00045)
PAINT = dict(whisker=flat('#1d1a18', 0.45, 0.1), lid=eyelid('#6d6a68'), coat=coat, claw=horn('#2b2624', '#4b433c'), tooth=tooth, tongue=flat('#a4514e', 0.38, 0.10, 0.0002),
             collar=leather('#5b3820', '#96683c', width=0.024, tool=_collar_tool), token=metal('#b58a4a', '#4a3318', 0.40, _token), bronze=metal('#b0854a', '#4d3519', 0.36))


def build(draft=False, out=None):
    import fen
    quad.build(fen, 1024 if draft else 2048, 0.0030 if draft else 0.0022, 0.0015 if draft else 0.0011, 12800, out)
