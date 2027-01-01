"""Onyx, black panther: anatomy, markings and harness."""
from anatomy import *
from pipeline import *
from coat import *
import quad
from fen import buckle, _face_flow as _ff  # noqa: F401  shared buckle builder

NAME = 'onyx'
SKEL = [
    ('root', None, (0, 0, 0)),
    ('hips', 'root', (0, 0.585, -0.47)),
    ('spine1', 'hips', (0, 0.595, -0.30)), ('spine2', 'spine1', (0, 0.590, -0.10)), ('chest', 'spine2', (0, 0.580, 0.10)),
    ('neck1', 'chest', (0, 0.590, 0.29)), ('neck2', 'neck1', (0, 0.635, 0.41)), ('head', 'neck2', (0, 0.680, 0.52)),
    ('jaw', 'head', (0, 0.652, 0.560)), ('ear_x', 'head', (0.067, 0.739, 0.530)), ('eye_x', 'head', (0.0400, 0.687, 0.651)),
    ('tail1', 'hips', (0, 0.610, -0.690)), ('tail2', 'tail1', (0, 0.540, -0.800)), ('tail3', 'tail2', (0, 0.430, -0.890)),
    ('tail4', 'tail3', (0, 0.325, -0.985)), ('tail5', 'tail4', (0, 0.270, -1.110)), ('tail6', 'tail5', (0, 0.290, -1.235)),
    ('scapula_x', 'chest', (0.060, 0.680, 0.110)), ('humerus_x', 'scapula_x', (0.108, 0.480, 0.285)), ('radius_x', 'humerus_x', (0.106, 0.365, 0.125)),
    ('carpus_x', 'radius_x', (0.098, 0.130, 0.150)), ('paw_f_x', 'carpus_x', (0.098, 0.045, 0.178)),
    ('femur_x', 'hips', (0.080, 0.555, -0.520)), ('tibia_x', 'femur_x', (0.118, 0.375, -0.375)), ('tarsus_x', 'tibia_x', (0.098, 0.190, -0.610)),
    ('paw_h_x', 'tarsus_x', (0.098, 0.045, -0.565)),
]
J = {n: np.array(q, float) for n, p, q in SKEL}
HEAD = Frame((0, 0.680, 0.520), pitch=10)
JAW_LOCAL = (0, -0.0220, 0.046)
JAW_OPEN = 12.0
JAW_PRESS = 4.4
HEAD_BOX = ((0, 0.000, 0.075), np.array([0.13, 0.15, 0.155]))
EYE = ((0.0395, 0.0290, 0.1215), 0.0150)
COAT = dict(bump_max=0.50, lock_shade=0.30, lock_amp=0.30, paint_ao=0.55)


def _tf(x, y, z):
    shp = np.broadcast(x, y, z).shape
    x, y, z = (np.broadcast_to(a, shp).astype(F) for a in (x, y, z))
    side = np.clip((0.66 - y) / 0.25, 0, 1)
    return np.stack([np.sign(x) * 0.08 * side, -0.08 - 0.45 * side, np.full(shp, F(-1))], -1)


def sculpt():
    s = Sculpt()
    chain = [('hips', 0.16), ('spine1', 0.35), ('spine2', 0.55), ('chest', 0.75), ('neck1', 1.0)]
    s.add(Loft([
        (-0.720, 0.022, 0.612, 0.580, 0.530),
        (-0.690, 0.060, 0.640, 0.580, 0.490),
        (-0.610, 0.096, 0.668, 0.580, 0.452, 2.2, 2.2),
        (-0.480, 0.106, 0.684, 0.580, 0.434, 2.2, 2.2),
        (-0.330, 0.099, 0.680, 0.575, 0.410, 2.2, 2.2),
        (-0.170, 0.110, 0.664, 0.555, 0.370, 2.2, 2.3),
        (-0.010, 0.128, 0.662, 0.540, 0.336, 2.2, 2.3),
        (0.110, 0.131, 0.680, 0.530, 0.322, 2.1, 2.2),
        (0.210, 0.121, 0.690, 0.530, 0.334, 2.1, 2.1),
        (0.290, 0.102, 0.688, 0.540, 0.376, 2.1, 2.0),
        (0.350, 0.068, 0.656, 0.550, 0.440),
        (0.375, 0.020, 0.600, 0.560, 0.520),
    ]), 0, chain, 0.42, _tf)
    s.add(Curve([(0, 0.575, 0.170), (0, 0.600, 0.310), (0, 0.645, 0.425), (0, 0.680, 0.540)],
                [(0, 0.116, 0.134), (0.35, 0.114, 0.136), (0.7, 0.104, 0.116), (1, 0.086, 0.088)], n=36), 0.055,
          [('chest', 0.0), ('neck1', 0.35), ('neck2', 0.72), ('head', 1.0)], 0.5, (0, -0.45, -1))
    s.add(Limb((0.030, 0.500, 0.345), (0.070, 0.660, 0.500), [(0, 0.030, 0.034), (0.5, 0.030, 0.036), (1, 0.026, 0.028)]), 0.04, [('neck1', 0), ('neck2', 0.8)], 0.5, (0, -0.8, -0.5))  # sterno-mastoid
    s.add(Ellipsoid((0.036, 0.470, 0.282), (0.056, 0.096, 0.050)), 0.070, 'chest', 0.45, (0, -1, -0.2))  # pectorals
    for i, z in enumerate((-0.16, -0.10, -0.045, 0.005)):  # rib shadows
        s.add(Limb((0.092, 0.610, z + 0.030), (0.098, 0.440, z - 0.030), [(0, 0.003, 0.010), (0.5, 0.0060, 0.012), (1, 0.003, 0.008)]), 0.050, [('spine2', 0)], 0.42, _tf)
    # shoulder: blade, supraspinatus, deltoid, triceps mass
    s.add(Limb((0.050, 0.668, 0.100), (0.106, 0.500, 0.270), [(0, 0.024, 0.040), (0.35, 0.037, 0.080), (0.8, 0.043, 0.072), (1, 0.043, 0.057)]), 0.040, 'scapula_x', 0.42, (0, -0.6, -0.8))
    s.add(Limb((0.084, 0.632, 0.080), (0.118, 0.500, 0.215), [(0, 0.010, 0.020), (0.5, 0.022, 0.036), (1, 0.020, 0.024)]), 0.022, 'scapula_x', 0.42, (0, -0.7, -0.7))
    s.add(Limb((0.110, 0.510, 0.268), (0.112, 0.375, 0.150), [(0, 0.045, 0.058), (0.45, 0.051, 0.066), (1, 0.043, 0.052)]), 0.028, 'humerus_x', 0.40, (0, -1, -0.4))
    s.add(Limb((0.094, 0.600, 0.045), (0.112, 0.385, 0.088), [(0, 0.027, 0.045), (0.5, 0.046, 0.072), (0.85, 0.040, 0.046), (1, 0.028, 0.029)]), 0.032, [('scapula_x', 0), ('humerus_x', 0.55)], 0.42, (0, -1, -0.3))
    # forearm: heavy flexor/extensor bellies tapering to a thick wrist
    s.add(Limb((0.108, 0.378, 0.128), (0.098, 0.130, 0.150), [(0, 0.045, 0.057), (0.22, 0.0475, 0.0575), (0.55, 0.0400, 0.0460), (0.85, 0.0350, 0.0385), (1, 0.0350, 0.0380)]), 0.022, 'radius_x', 0.35)
    s.add(Limb((0.120, 0.375, 0.150), (0.106, 0.215, 0.168), [(0, 0.014, 0.018), (0.4, 0.022, 0.027), (1, 0.011, 0.013)]), 0.014, 'radius_x', 0.35)
    s.add(Limb((0.098, 0.360, 0.092), (0.096, 0.190, 0.118), [(0, 0.021, 0.024), (0.45, 0.027, 0.030), (1, 0.014, 0.016)]), 0.018, 'radius_x', 0.35)
    s.add(Limb((0.098, 0.135, 0.150), (0.098, 0.055, 0.175), [(0, 0.0350, 0.0360), (1, 0.0390, 0.0325)]), 0.018, 'carpus_x', 0.30)
    claws = [('paw_f_x', c) for c in paw(s, 'paw_f_x', None, 0.098, 0.172, toe_r=0.0215, spread=0.0275, fwd=0.066, y=0.045, fur=0.25, splay=0.10, arch=1.03, toe_len=(0.74, 0.98, 1.0, 0.80))]
    # haunch: quadriceps, biceps femoris, semitendinosus
    s.add(Limb((0.066, 0.590, -0.500), (0.116, 0.395, -0.385), [(0, 0.050, 0.087), (0.4, 0.064, 0.098), (0.8, 0.055, 0.075), (1, 0.044, 0.058)]), 0.035, 'femur_x', 0.42, (0, -1, -0.45))
    s.add(Limb((0.070, 0.600, -0.600), (0.120, 0.395, -0.465), [(0, 0.038, 0.055), (0.45, 0.054, 0.080), (1, 0.038, 0.050)]), 0.026, [('femur_x', 0), ('femur_x', 0.75), ('tibia_x', 1.0)], 0.42, (0, -1, -0.2))
    s.add(Limb((0.050, 0.590, -0.660), (0.098, 0.350, -0.505), [(0, 0.033, 0.040), (0.5, 0.040, 0.050), (1, 0.025, 0.032)]), 0.030, [('femur_x', 0), ('tibia_x', 1.0)], 0.42, (0, -1, 0.1))
    s.add(Limb((0.072, 0.500, -0.390), (0.100, 0.440, -0.330), [(0, 0.012, 0.050), (1, 0.010, 0.030)]), 0.045, [('spine1', 0), ('femur_x', 0.7)], 0.42, _tf)  # flank fold
    s.add(Ellipsoid((0.118, 0.380, -0.372), (0.036, 0.042, 0.036)), 0.024, 'tibia_x', 0.40, (0, -1, -0.4))
    s.add(Limb((0.117, 0.378, -0.392), (0.098, 0.200, -0.600), [(0, 0.045, 0.058), (0.3, 0.046, 0.058), (0.7, 0.0345, 0.0410), (1, 0.0290, 0.0330)]), 0.024, 'tibia_x', 0.38)
    s.add(Limb((0.108, 0.350, -0.470), (0.098, 0.215, -0.632), [(0, 0.027, 0.036), (0.4, 0.026, 0.029), (0.75, 0.0165, 0.0180), (1, 0.0180, 0.0200)]), 0.016, 'tibia_x', 0.38)
    s.add(Ellipsoid((0.098, 0.196, -0.618), (0.0300, 0.0360, 0.0360)), 0.014, 'tarsus_x', 0.32, (0, -1, 0))
    s.add(Limb((0.098, 0.190, -0.612), (0.098, 0.055, -0.566), [(0, 0.0310, 0.0350), (0.5, 0.0315, 0.0325), (1, 0.0355, 0.0300)]), 0.014, 'tarsus_x', 0.30)
    claws += [('paw_h_x', c) for c in paw(s, 'paw_h_x', None, 0.098, -0.568, toe_r=0.0195, spread=0.0250, fwd=0.062, y=0.041, fur=0.25, splay=0.08, toe_len=(0.76, 0.98, 1.0, 0.80))]
    s.add(Curve([(0, 0.632, -0.655)] + [J[f'tail{i}'] for i in range(1, 7)] + [(0, 0.355, -1.330)],
                [(0, 0.042, 0.046), (0.1, 0.035, 0.037), (0.3, 0.0275, 0.0285), (0.7, 0.0240, 0.0245), (0.92, 0.0230, 0.0235), (1, 0.0150, 0.0150)], n=30), 0.035,
          [('hips', -0.04), ('tail1', 0.10), ('tail2', 0.25), ('tail3', 0.42), ('tail4', 0.58), ('tail5', 0.74), ('tail6', 0.90)], 0.6)
    head(s)
    return s, claws


def face_flow(x, y, z):
    shp = np.broadcast(x, y, z).shape
    x, y, z = (np.broadcast_to(a, shp).astype(F) for a in (x, y, z))
    lx, ly, lz = HEAD.local(x, y, z)
    side = np.clip(np.abs(lx) / 0.05, 0, 1)
    low = np.clip((0.02 - ly) / 0.05, 0, 1)
    d = np.stack([np.sign(x) * 0.6 * side * np.clip((0.17 - lz) / 0.1, 0, 1), 0.30 * (1 - low) - 0.35 * low, np.full(shp, F(-1))], -1)
    return d @ HEAD.R.T.astype(F)


def ear_frame():
    return HEAD.child((0.0640, 0.0570, 0.0180), roll=-36, yaw=24, pitch=-4)


def head(s):
    h, back = s.at(HEAD), face_flow
    h.add(Loft([
        (-0.060, 0.070, 0.044, -0.012, -0.072),
        (-0.020, 0.088, 0.066, -0.004, -0.080),
        (0.020, 0.0955, 0.0775, 0.000, -0.079, 2.1, 2.1),
        (0.055, 0.0930, 0.0800, 0.000, -0.071, 2.1, 2.2),
        (0.085, 0.0800, 0.0740, 0.002, -0.058, 2.1, 2.4),
        (0.110, 0.0630, 0.0605, 0.003, -0.0440, 2.2, 3.0),
        (0.133, 0.0500, 0.0470, 0.002, -0.0420, 2.3, 3.6),
        (0.155, 0.0430, 0.0370, 0.000, -0.0400, 2.6, 3.8),
        (0.176, 0.0370, 0.0300, -0.002, -0.0360, 2.7, 3.4),
        (0.191, 0.0270, 0.0210, -0.004, -0.0270, 2.4, 2.6),
        (0.199, 0.0100, 0.0090, -0.004, -0.0130),
    ]), 0.03, 'head', 0.30, back)
    h.add(Ellipsoid((0.0225, -0.0160, 0.1725), (0.0255, 0.0235, 0.0265)), 0.012, 'head', 0.16, back)  # whisker pads
    h.add(Limb((0, 0.050, 0.120), (0, 0.0250, 0.188), [(0, 0.016, 0.010), (0.5, 0.0145, 0.010), (1, 0.0150, 0.009)]), 0.016, 'head', 0.16, back)  # nasal bridge
    h.add(Limb((0.016, 0.0530, 0.126), (0.058, 0.0460, 0.090), [(0, 0.007, 0.008), (0.5, 0.0095, 0.0095), (1, 0.006, 0.006)]), 0.018, 'head', 0.22, back)  # brow
    h.add(Limb((0.040, 0.000, 0.128), (0.085, -0.004, 0.048), [(0, 0.010, 0.012), (0.6, 0.015, 0.019), (1, 0.017, 0.024)]), 0.022, 'head', 0.30, back)  # zygoma
    h.add(Ellipsoid((0.068, -0.036, 0.046), (0.038, 0.050, 0.054)), 0.030, 'head', 0.50, back)  # masseter, jowl
    h.cut(Ellipsoid((0.0510, 0.0230, 0.1450), (0.014, 0.015, 0.022)), 0.018)
    h.cut(Limb((0, 0.0800, 0.04), (0, 0.0660, 0.115), 0.007), 0.024)
    eye(h, EYE[0], 27, 3, EYE[1], tilt=15, open_up=0.44, open_dn=0.42, width=1.10, lid=0.0032, inner_drop=0.35, fur=0.03)
    # nose leather: broad, flat, T-shaped
    h.add(Ellipsoid((0, 0.0120, 0.1920), (0.0185, 0.0105, 0.0115)), 0.005, 'head', 0.0, None, 'nose')
    h.add(Limb((0, 0.008, 0.2010), (0, -0.0130, 0.1965), [(0, 0.0105, 0.005), (0.6, 0.004, 0.004), (1, 0.002, 0.003)]), 0.004, 'head', 0.0, None, 'nose')
    h.cut(Ellipsoid((0.0095, 0.0085, 0.2030), (0.0040, 0.0034, 0.0050)), 0.002)
    h.cut(Limb((0.0110, 0.0080, 0.2010), (0.0185, 0.0070, 0.1930), [(0, 0.0014, 0.0014), (1, 0.0010, 0.0010)]), 0.002)
    h.cut(Limb((0, -0.0100, 0.2030), (0, -0.0330, 0.1980), 0.0011), 0.003)
    j = s.at(HEAD.child(JAW_LOCAL, pitch=JAW_OPEN))
    j.add(Loft([
        (-0.020, 0.064, -0.004, -0.032, -0.068),
        (0.030, 0.0590, -0.0020, -0.0280, -0.0650, 4, 2.2),
        (0.065, 0.0465, -0.0010, -0.0250, -0.0580, 4, 2.2),
        (0.095, 0.0365, -0.0010, -0.0220, -0.0510, 4, 2.3),
        (0.118, 0.0300, -0.0020, -0.0210, -0.0470, 3.5, 2.4),
        (0.134, 0.0220, -0.0045, -0.0200, -0.0400, 3, 2.4),
        (0.143, 0.0070, -0.0100, -0.0170, -0.0240),
    ]), 0.007, [('head', -0.1), ('jaw', 0.30), ('jaw', 1)], 0.28, back)
    h.cut(Loft([(0.060, 0.008, -0.022, -0.026, -0.030), (0.085, 0.0320, -0.016, -0.024, -0.0325), (0.12, 0.0300, -0.0160, -0.028, -0.040, 2.5, 3), (0.155, 0.0265, -0.0180, -0.0310, -0.047, 2.5, 3),
                (0.177, 0.0200, -0.0200, -0.0300, -0.050), (0.186, 0.004, -0.0240, -0.0300, -0.044)]), 0.002, 'mouth')
    j.cut(Loft([(0.010, 0.008, 0.004, -0.008, -0.020), (0.035, 0.0360, 0.010, -0.006, -0.0240), (0.080, 0.0270, 0.010, -0.005, -0.0240), (0.112, 0.0190, 0.010, -0.005, -0.0190), (0.130, 0.004, 0.004, -0.005, -0.012)]), 0.002, 'mouth')
    e = ear_frame()
    q = s.at(e)
    q.add(ear_field(0.052, 0.0335, 0.0085, 0.55, lean=0.06, pw=3.6), 0.012, [('ear_x', 0)], 0.35, lambda x, y, z: np.broadcast_to(e.dir((0, 1, 0)).astype(F), np.broadcast(x, y, z).shape + (3,)), 'earback')
    q.cut(ear_inner(0.052, 0.0335, 0.0085, 0.55, lean=0.06, depth=0.62, pw=3.6), 0.002, 'ear')


def lock_len(fur):
    return np.clip(0.007 + 0.034 * np.asarray(fur), 0.007, 0.036).astype(F)


def straps(fld):
    """Harness paths: neck band, girth, back strap, breast strap."""
    def ring(c, ax, r, n=14):
        ax = unit(ax)
        u, w = np.array([1.0, 0, 0]), np.cross(ax, [1.0, 0, 0])
        return [np.array(c) + (u * np.cos(a) + w * np.sin(a)) * r for a in np.linspace(0, 2 * np.pi, n, endpoint=False)]
    neck = surface_path(fld, ring((0, 0.565, 0.265), (0, 0.80, 0.60), 0.16), True, 46, 0.0020, 6, 12)
    girth = surface_path(fld, ring((0, 0.520, -0.075), (0, -0.10, 1), 0.17), True, 46, 0.0020, 6, 12)
    top = lambda p: p[0][np.argmax(p[0][:, 1])]
    bot = lambda p: p[0][np.argmin(p[0][:, 1])]
    a, b = top(neck), top(girth)
    back = surface_path(fld, [a, (a + b) / 2 + [0, 0.04, 0], b], False, 16, 0.0022, 2, 4)
    a, b = bot(neck), bot(girth)
    breast = surface_path(fld, [a, (0, 0.38, 0.24), (0, 0.34, 0.10), b], False, 18, 0.0020, 2, 4)
    return dict(neck=neck, girth=girth, back=back, breast=breast)


def groom(P, N, fur, comb, ctx):
    if 'straps' not in ctx:
        ctx['straps'] = straps(ctx['field'])
    d = np.min([cKDTree(q[0]).query(P)[0] for q in ctx['straps'].values()], 0)
    fur = fur * lerp(0.05, 1.0, smoothstep(0.009, 0.020, d))
    sc = ctx['sc']
    lx, ly, lz = HEAD.local(*P.T.astype(F))
    e = np.linalg.norm(np.stack([np.abs(lx) - EYE[0][0], ly - EYE[0][1], lz - EYE[0][2]], 1), axis=1)
    fur = fur * smoothstep(0.014, 0.028, e)
    fur = fur * smoothstep(-0.001, 0.006, sc.tag_dist(P, 'nose')) * smoothstep(0.0, 0.004, sc.tag_dist(P, 'pad')) * smoothstep(0.0, 0.004, sc.tag_dist(P, 'mouth', 'cut'))
    fur = np.where(sc.tag_dist(P, 'ear', 'cut') < 0.0015, 0.12, fur)
    return np.clip(fur, 0, 1).astype(F), comb


def density(v):
    lx, ly, lz = HEAD.local(*v.T.astype(F))
    ax = np.abs(lx)
    w = 0.32 + 0.38 * smoothstep(-0.04, 0.05, lz) * smoothstep(-0.12, -0.08, ly)
    e = np.linalg.norm(np.stack([ax - EYE[0][0], ly - EYE[0][1], lz - EYE[0][2]], 1), axis=1)
    w = np.maximum(w, smoothstep(0.034, 0.015, e))
    w = np.maximum(w, 0.85 * smoothstep(0.160, 0.180, lz))
    w = np.maximum(w, 0.8 * smoothstep(0.066, 0.078, ly) * smoothstep(-0.05, -0.03, lz) * (ax > 0.035))
    w = np.maximum(w, 0.45 * smoothstep(0.11, 0.05, v[:, 1]))
    return np.clip(w, 0.02, 1)


SPECULAR = (0.22, (1.0, 1.0, 1.06))
INK, SOOT, UMBER, ROS = (hexc(c) for c in ('#1c1d23', '#232329', '#241f1f', '#0c0c0f'))


def _rosettes(P, scale):
    """Broken rings of spots from jittered cells on the rest pose."""
    q = P / scale
    base = np.floor(q)
    best, sec = np.full(len(P), 9.0, F), np.full(len(P), 9.0, F)
    bid = np.zeros(len(P), F)
    for i in range(-1, 2):
        for j in range(-1, 2):
            for k in range(-1, 2):
                c = base + (i, j, k)
                h = np.sin(c @ np.array([[127.1, 269.5, 113.5], [311.7, 183.3, 271.9], [74.7, 246.1, 124.6]])) * 43758.5453
                h = h - np.floor(h)
                d = np.linalg.norm(q - c - 0.15 - 0.7 * h, axis=1).astype(F)
                m = d < best
                sec = np.where(m, best, np.minimum(sec, d))
                bid = np.where(m, h[:, 0], bid)
                best = np.where(m, d, best)
    n = N2(P, scale * 0.30)
    ring = smoothstep(0.17, 0.07, np.abs(best - 0.38 - 0.05 * n)) * smoothstep(-0.9, 0.15, n + 0.4)
    return ring * smoothstep(0.0, 0.14, sec - best)


def markings(t, k, ctx):
    P, N = t.P, t.Nm
    n = len(P)
    w = N1.fbm(P, 0.09, 3) * 0.5
    c = mix(np.tile(INK, (n, 1)), SOOT, np.clip(0.5 + w, 0, 1))
    low = smoothstep(0.55, 0.36, P[:, 1] + 0.03 * w)
    c = mix(c, UMBER, 0.45 * low + 0.2 * smoothstep(0.2, 0.8, -N[:, 1]))
    lx, ly, lz = HEAD.local(*P.T)
    ax = np.abs(lx)
    hw = smoothstep(-0.05, 0.02, lz) * smoothstep(-0.12, -0.08, ly)
    r = _rosettes(P, 0.082) * (1 - hw) * smoothstep(0.24, 0.40, P[:, 1])
    small = _rosettes(P, 0.040) * np.maximum(hw * 0.6, smoothstep(0.42, 0.25, P[:, 1]))
    c = mix(c, ROS, np.clip(r * 0.62 + small * 0.36, 0, 1))
    c = c * (1 + 0.13 * k['s2'] + 0.10 * k['s'])[:, None]
    # face modelling
    f = mix(c, SOOT * 1.35, 0.7 * smoothstep(0.02, -0.02, ly) * smoothstep(0.11, 0.16, lz))
    f = mix(f, UMBER * 1.4, 0.5 * np.exp(-(((ax - 0.036) / 0.012) ** 2 + ((ly - 0.052) / 0.010) ** 2)) * smoothstep(0.09, 0.11, lz))
    lid = ctx['sc'].tag_dist(P, 'lid', 'cut')
    f = mix(f, hexc('#3d352c'), 0.55 * smoothstep(0.0075, 0.004, lid) * smoothstep(0.0018, 0.0030, lid))
    f = mix(f, ROS * 0.6, smoothstep(0.0034, 0.0014, lid))
    # whisker rows
    pads = np.exp(-(((ax - 0.026) / 0.016) ** 2 + ((ly + 0.012) / 0.016) ** 2)) * smoothstep(0.15, 0.165, lz)
    rows = smoothstep(0.75, 0.95, np.cos((ly + 0.012) * 2 * np.pi / 0.0075)) * smoothstep(0.4, 0.9, np.cos(lz * 2 * np.pi / 0.0085 + np.floor((ly + 0.5) / 0.0075) * 2.0))
    f = mix(f, ROS * 0.5, np.clip(pads * rows, 0, 1))
    c = mix(c, f, hw)
    ear = ctx['sc'].tag_dist(P, 'ear', 'cut')
    c = mix(c, hexc('#3a3030'), smoothstep(0.0012, 0.0002, ear) * np.clip(0.8 - 0.3 * k['s2'], 0, 1))
    sc = ctx['sc']
    nose = smoothstep(0.0012, -0.0002, sc.tag_dist(P, 'nose'))
    pad = smoothstep(0.002, 0.0, sc.tag_dist(P, 'pad'))
    md = sc.tag_dist(P, 'mouth', 'cut')
    lip, mouth = smoothstep(0.0040, 0.0008, md), smoothstep(0.0012, 0.0002, md)
    c = mix(c, hexc('#241c1d'), nose)
    c = mix(c, hexc('#141214'), np.maximum(pad, lip))
    c = mix(c, mix(np.tile(hexc('#6e3336'), (n, 1)), hexc('#220d10'), smoothstep(0.13, 0.05, lz) * 0.9), mouth)
    skin = np.maximum(np.maximum(nose, pad), np.maximum(lip, mouth))
    rough = np.clip(0.84 + 0.05 * w + 0.04 * k['s2'], 0.7, 0.95)
    rough = lerp(rough, 0.36, np.maximum(nose, mouth))
    rough = lerp(rough, 0.5, np.maximum(lip * (1 - mouth), pad))
    b = skin_bump(t)[1]
    q = np.maximum(nose, pad)
    return dict(col=c, rough=rough, bump=(b[0] * q, b[1] * q), fur_bump=1 - 0.9 * skin)


def eye_images():
    return iris_image(192, '#e0b23a', '#6f8f22', '#0a1006', pupil=0.32, slit=0.85, iris_r=0.84, glow=0.62, seed=8)


def eye_frame():
    c, R = EYE
    fr = Frame(c, pitch=-2, yaw=25)
    return Frame(R=HEAD.R @ fr.R, t=HEAD.to_world(c))


def eyes():
    return [(eye_frame(), EYE[1], 'eye')]


def gear(ctx, sk, body, claws):
    out = quad.claw_parts(claws, sk, 0.0130, 0.0036, curve=0.9)
    jf = HEAD.child(JAW_LOCAL, pitch=JAW_OPEN)
    up, dn = (0, 1, 0), (0, -1, 0)
    out += quad.tooth_parts([(0.0195, -0.0200, 0.1690, dn, 0.0215, 0.0046)] + [(0.0035 + 0.0045 * i, -0.0225, 0.1810 - 0.0012 * i * i, dn, 0.0050, 0.0021) for i in range(3)] +
                            [(0.0235 + 0.0020 * i, -0.0200, 0.148 - 0.0150 * i, dn, 0.0080 + 0.0012 * i, 0.0044) for i in range(3)], HEAD, 'head', sk)
    out += quad.tooth_parts([(0.0150, -0.0100, 0.1230, up, 0.0180, 0.0040)] + [(0.0030 + 0.0038 * i, -0.0095, 0.1310 - 0.0012 * i * i, up, 0.0044, 0.0019) for i in range(3)] +
                            [(0.0220 + 0.0026 * i, -0.0095, 0.098 - 0.0150 * i, up, 0.0080 + 0.0008 * i, 0.0042) for i in range(3)], jf, 'jaw', sk)
    v, f, pc = tube(jf.to_world(np.array([(0, -0.020, 0.020), (0, -0.0125, 0.050), (0, -0.0105, 0.080), (0, -0.0110, 0.105), (0, -0.0130, 0.122)])),
                    [0.0035, 0.0055, 0.0052, 0.0045, 0.0012], 8, squash=[4.6, 3.7, 3.5, 3.4, 5.0])
    t = Part('tongue', v, f, 'tongue', pc=pc, authored=True, density=0.8)
    out.append(assign(t, sk, {'jaw': 1.0}))
    S = ctx['straps']
    for name, w, closed in (('neck', 0.024, True), ('girth', 0.026, True), ('back', 0.020, False), ('breast', 0.020, False)):
        P, N, s = S[name]
        v, f, pc = strap(P, N, s, w, 0.0026, closed)
        p = Part(name, v, f, 'strap', pc=pc, authored=True, density=1.5)
        p.width = w
        p.J, p.W = nearest_skin(body, v)
        out.append(split_strip(p))
    # bronze ring at the withers, lying on the back strap junction
    P, N, s = S['girth']
    i = np.argmax(P[:, 1])
    p, nn = P[i], unit(N[i])
    a = np.linspace(0, 2 * np.pi, 19)
    ring = p + nn * 0.0085 + np.array([0, 0, 0.004]) + np.outer(np.cos(a), [0.0205, 0, 0]) + np.outer(np.sin(a), unit(np.cross(nn, [1, 0, 0]))) * 0.0205
    v, f, pc = tube(ring, 0.0033, 7, cap=False, up=nn)
    out.append(_ride(Part('ring', v, f, 'bronze', pc=pc, authored=True, density=2.0), body, p))
    for q, at in (('girth', 0.30), ('girth', 0.72), ('neck', 0.36), ('neck', 0.66)):
        P, N, s = S[q]
        out += buckle(P, N, s, at, 0.026, body, scale=1.05)
    for q in ('neck', 'girth'):  # rivets
        P, N, s = S[q]
        for at in (0.05, 0.12, 0.42, 0.47, 0.56, 0.61, 0.88, 0.95):
            i = int(at * (len(P) - 1))
            n_ = unit(N[i])
            x = unit(np.cross([0, 1, 0.2], n_))
            fr = Frame(P[i] + n_ * 0.0022, R=np.stack([x, np.cross(n_, x), n_], 1))
            v, f, pc = lathe([(0.0044, -0.001), (0.0040, 0.0012), (0.0022, 0.0024), (0, 0.0028)], 8, fr)
            out.append(_ride(Part('rivet', v, f, 'bronze', pc=pc, authored=True, density=2.0), body, P[i]))
    return out


def _ride(part, body, p):
    part.J, part.W = nearest_skin(body, np.repeat(np.asarray(p, float)[None], len(part.v), 0))
    return part


def warp(P):
    """Broad, blunt leopard muzzle with a deep chin; identity behind the front of the eyes."""
    lx, ly, lz = HEAD.local(*np.asarray(P, float).T)
    u = np.maximum(lz - 0.134, 0)
    k = smoothstep(0.132, 0.165, lz)
    z = np.where(lz > 0.134, 0.134 + u * (1 - 0.12 * smoothstep(0.0, 0.025, u)), lz)
    return HEAD.to_world(np.stack([lx * (1 + 0.15 * k), (ly - 0.010) * (1 + 0.13 * k) + 0.010, z], 1))


WHISKERS = dict(x=0.050, y=-0.006, dy=0.0085, z=0.186, dz=0.0095, length=0.105, r=0.00055)
PAINT = dict(whisker=flat('#a9a49a', 0.45, 0.1), lid=eyelid('#2c2c32'), coat=coat, claw=horn('#2a2523', '#8d8272', 0.3), tooth=tooth, tongue=flat('#8f4348', 0.4, 0.10, 0.0003),
             strap=leather('#2b2019', '#6b4a2f', width=0.024, rough=0.55), bronze=metal('#c0904e', '#553a1c', 0.32))


def build(draft=False, out=None):
    import onyx
    quad.build(onyx, 1024 if draft else 2048, 0.0030 if draft else 0.0022, 0.0015 if draft else 0.0011, 12800, out)
