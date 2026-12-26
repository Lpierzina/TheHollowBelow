"""Canonical human rig: merges the MakeHuman CC0 rig/weights into the HOLLOWBOUND skeleton and normalises the rest pose.

All maths happens in glTF space (metres, Y up, facing +Z, character's left = +X); blender conversion is in `to_bl`.

REST CONVENTIONS (never change once animations exist)
* spine chain, root, hips, neck, head: identity rotation (local axes = world axes: X left, Y up, Z forward).
* limbs: local +Y runs along the bone, local X is the flexion hinge.
    legs/feet: X ~ world +X.  arms/hands: Z ~ world forward.  fingers/thumb: Z ~ curl direction (towards the palm).
    So a positive rotation about local X always moves +Y towards +Z: elbow flexes, fingers curl, knee bends (calf goes back),
    thigh swings back, spine leans forward; identical signs left and right.
* sock_hand_*: +Y = handle towards the thumb side (blade direction), +Z = along the fingers, away from the forearm (cutting edge).
    +X = back of the hand on the left (shield face), palm on the right.
* sock_back: +Y = blade direction (down to the left hip), +X = away from the back, so a stowed shield (face +X) or bow (plane YZ) lies flat.
* sock_hip_*: +Y = blade direction (down and back), +X = outwards.  sock_lantern: identity.
* cloth chains: +Y down the chain, +Z ~ away from the body.
"""
import numpy as np
import mh

S = ('l', 'r')


def n(v):
    v = np.asarray(v, float); return v / np.linalg.norm(v)


def frame(y, x=None, z=None):
    """Rotation matrix (columns X, Y, Z) with Y exact and X or Z as close as possible to the hint."""
    y = n(y)
    if z is not None: x = n(np.cross(y, z)); z = np.cross(x, y)
    else: z = n(np.cross(x, y)); x = np.cross(y, z)
    return np.stack([x, y, z], 1)


# --- canonical limb directions for the LEFT side; right side mirrors X -------------------------------------------------
A = np.radians(40)
DIR = dict(
    clavicle=n([.985, -.01, -.075]), upperarm=n([np.cos(A), -np.sin(A), -.02]), forearm=n([np.cos(A) * .985, -np.sin(A) * 1.0, .20]),
    hand=n([.735, -.655, .175]),
    thigh=n([.045, -.998, .030]), calf=n([.040, -.997, -.065]), foot=n([.130, -.460, .878]), toe=n([.130, .0, .991]),
)
PARENT = {'root': None, 'hips': 'root', 'spine1': 'hips', 'spine2': 'spine1', 'chest': 'spine2', 'neck': 'chest', 'head': 'neck',
          'jaw': 'head', 'eye_l': 'head', 'eye_r': 'head'}
for s in S:
    PARENT.update({f'clavicle_{s}': 'chest', f'upperarm_{s}': f'clavicle_{s}', f'forearm_{s}': f'upperarm_{s}', f'hand_{s}': f'forearm_{s}',
                   f'thumb1_{s}': f'hand_{s}', f'thumb2_{s}': f'thumb1_{s}', f'index1_{s}': f'hand_{s}', f'index2_{s}': f'index1_{s}',
                   f'grip1_{s}': f'hand_{s}', f'grip2_{s}': f'grip1_{s}',
                   f'thigh_{s}': 'hips', f'calf_{s}': f'thigh_{s}', f'foot_{s}': f'calf_{s}', f'toe_{s}': f'foot_{s}'})
DEFORM = list(PARENT)
SOCKETS = {'sock_hand_l': 'hand_l', 'sock_hand_r': 'hand_r', 'sock_back': 'chest', 'sock_hip_l': 'hips', 'sock_hip_r': 'hips', 'sock_lantern': 'hips'}
HEADGROUP = ('levator', 'oculi', 'orbicularis', 'oris03', 'oris04', 'oris05', 'risorius', 'special', 'temporalis', 'head')


def canon_of(b):
    """MakeHuman bone name -> canonical bone (torso bones are re-split by height afterwards)."""
    side = {'L': '_l', 'R': '_r'}.get(b.rsplit('.', 1)[1]) if '.' in b else ''
    k = b.split('.')[0]
    if k in ('oris06', 'oris05'): return 'head' if not side else 'jaw'
    if k in ('jaw', 'special04', 'oris01', 'oris02', 'oris07') or k.startswith('tongue'): return 'jaw'
    if k.startswith('eye'): return 'eye' + side
    if k.startswith(HEADGROUP): return 'head'
    if k.startswith('neck'): return 'neck'
    if k.startswith(('spine', 'root', 'pelvis', 'breast')): return 'hips' if k in ('root', 'pelvis') else 'torso'
    if k.startswith('clavicle'): return 'clavicle' + side
    if k.startswith('shoulder01'): return 'shoulder' + side  # split clavicle/upperarm
    for a, c in (('upperarm', 'upperarm'), ('lowerarm', 'forearm'), ('wrist', 'hand'), ('metacarpal', 'hand'), ('upperleg', 'thigh'),
                 ('lowerleg', 'calf'), ('foot', 'foot'), ('toe', 'toe')):
        if k.startswith(a): return c + side
    if k.startswith('finger'):
        f, j = int(k[6]), int(k[8])
        nm = 'thumb' if f == 1 else 'index' if f == 2 else 'grip'
        return f'{nm}{1 if j == 1 else 2}{side}'
    raise KeyError(b)


def _smooth(x):
    x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)


def raw_joints(v):
    """Canonical joint heads from a morphed (not yet reposed) MakeHuman mesh, left side taken as reference and mirrored."""
    J = mh.joints(v); m = np.array([-1, 1, 1.])
    H = lambda k: .5 * (J[k + '.L'][0] + J[k + '.R'][0] * m)
    T = lambda k: .5 * (J[k + '.L'][1] + J[k + '.R'][1] * m)
    c = lambda p: p * np.array([0, 1, 1.])
    out = {'root': np.zeros(3), 'hips': c(J['root'][1]), 'spine1': c(J['spine05'][1])}
    a, b = c(J['spine03'][0]), c(J['spine02'][1])
    out['spine2'] = a * .85 + b * .15; out['chest'] = a * .3 + b * .7 - np.array([0, .03, 0])
    out['neck'] = c(J['neck01'][0]); out['head'] = c(J['neck03'][0] * .35 + J['head'][0] * .65)
    out['jaw'] = c(J['jaw'][0])
    L = {'eye': H('eye'), 'clavicle': H('clavicle'), 'upperarm': H('upperarm01'), 'forearm': H('lowerarm01'), 'hand': H('wrist'),
         'thumb1': H('finger1-1'), 'thumb2': H('finger1-2'), 'index1': H('finger2-1'), 'index2': H('finger2-2'),
         'grip1': .5 * H('finger3-1') + .5 * H('finger4-1'), 'grip2': .5 * H('finger3-2') + .5 * H('finger4-2'),
         'thigh': H('upperleg01'), 'calf': H('lowerleg01'), 'foot': H('foot'), 'toe': H('toe2-1') * .6 + H('toe3-1') * .4}
    ends = {'hand': .5 * L['grip1'] + .5 * L['index1'], 'thumb2': T('finger1-3'), 'index2': T('finger2-3'), 'grip2': .5 * T('finger3-3') + .5 * T('finger4-3'), 'toe': T('toe2-3'), 'eye': T('eye')}
    knuckle = H('finger2-1') - H('finger5-1')
    for k, p in L.items(): out[k + '_l'] = p; out[k + '_r'] = p * m
    return out, ends, knuckle


CHILD = {'clavicle': 'upperarm', 'upperarm': 'forearm', 'forearm': 'hand', 'thumb1': 'thumb2', 'index1': 'index2', 'grip1': 'grip2',
         'thigh': 'calf', 'calf': 'foot', 'foot': 'toe'}


def rot_between(a, b):
    a, b = n(a), n(b); v = np.cross(a, b); c = a @ b
    if c > 1 - 1e-12: return np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def axis_rot(ax, ang):
    ax = n(ax); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]])
    return np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * K @ K


# Hand rest frame (left): Y along the hand, Z = towards the thumb, X = palm side. Finger curls are relaxed, relative to it.
HAND_Z_HINT = n([.0, .12, 1.0])


def hand_dirs():
    h = frame(DIR['hand'], z=HAND_Z_HINT)
    d = lambda x, y, z: h @ n([x, y, z])
    return h, dict(index1=d(.22, .972, .06), index2=d(.45, .89, .02), grip1=d(.28, .945, -.17), grip2=d(.50, .85, -.12),
                   thumb1=d(.60, .50, .62), thumb2=d(.45, .80, .40))


def canon_dirs():
    out = dict(DIR); out.update(hand_dirs()[1]); return out


def rest_frames():
    """Global rest rotation of every canonical bone."""
    F = {b: np.eye(3) for b in DEFORM}
    D = canon_dirs(); h = hand_dirs()[0]
    fwd = np.array([0, 0, 1.]); lat = np.array([1., 0, 0]); L = {}
    for k in ('clavicle', 'upperarm', 'forearm', 'hand'): L[k] = frame(D[k], z=fwd if k != 'hand' else HAND_Z_HINT)
    # fingers and thumb: rotating by +angle about local X moves +Y towards +Z, which is the curl direction on both sides
    for k in ('index1', 'index2', 'grip1', 'grip2'): L[k] = frame(D[k], z=h[:, 0])
    for k in ('thumb1', 'thumb2'): L[k] = frame(D[k], z=h @ n([.65, .10, -.75]))
    for k in ('thigh', 'calf', 'foot', 'toe'): L[k] = frame(D[k], x=lat)
    for k, f in L.items():
        F[k + '_l'] = f
        F[k + '_r'] = frame(f[:, 1] * [-1, 1, 1], z=f[:, 2] * [-1, 1, 1])  # mirrored so equal X angles flex both sides
    F['jaw'] = frame([0, -.60, .80], x=lat)
    F['eye_l'] = F['eye_r'] = frame([0, 0, 1.], x=lat)
    m = np.array([-1, 1, 1.])
    F['sock_hand_l'] = frame(h[:, 2], z=h[:, 1]); F['sock_hand_r'] = frame(h[:, 2] * m, z=h[:, 1] * m)
    F['sock_back'] = frame([.50, -.866, 0], x=[0, 0, -1.])
    F['sock_hip_l'] = frame([.10, -.86, -.50], x=[1., 0, 0]); F['sock_hip_r'] = frame([-.10, -.86, -.50], x=[-1., 0, 0])
    F['sock_lantern'] = np.eye(3)
    return F


def human(weights, sole=0.0, twist_forearm=0.0, scale=None):
    """Morph, repose to the canonical A-pose and ground the mesh. scale {'head': 1.05, 'hand': 1.08} enlarges a bone and all its children.
    Returns dict(v: all MakeHuman vertices incl. helpers, W: (nverts, len(DEFORM)) weights, J: joints, F: frames)."""
    v = mh.morph(weights); J, ends, _ = raw_joints(v); D = canon_dirs(); mir = np.array([-1, 1, 1.])
    R = {b: np.eye(3) for b in DEFORM}; P = dict(J); Z = {b: 1.0 for b in DEFORM}; scale = scale or {}
    for b in DEFORM[1:]:
        p = PARENT[b]; P[b] = P[p] + R[p] @ (J[b] - J[p]) * Z[p]; k, s = b[:-2], b[-2:]
        Z[b] = Z[p] * scale.get(b, scale.get(k, 1.0))
        if s not in ('_l', '_r') or k == 'eye': continue
        m = mir if s == '_r' else np.ones(3)
        tip = J[CHILD[k] + s] if k in CHILD else ends[k] * m
        want = D[k] * m
        base = R[p] if k not in ('thigh',) else np.eye(3)
        cur = base @ (tip - J[b])
        R[b] = rot_between(cur, want) @ base
        if k == 'forearm' and twist_forearm: R[b] = axis_rot(want, twist_forearm * m[0]) @ R[b]
        if k == 'hand':  # match palm orientation exactly
            kn = R[b] @ ((raw_joints_cache(v)) * m); kn = n(kn - want * (kn @ want)); tz = HAND_Z_HINT * m; tz = n(tz - want * (tz @ want))
            ang = np.arctan2(np.cross(kn, tz) @ want, kn @ tz)
            R[b] = axis_rot(want, ang) @ R[b]
            # share the twist with the forearm so the wrist does not candy-wrap
            fb = f'forearm{s}'; TW[fb] = (n(D['forearm'] * m), ang)
    W = canonical_weights(v, J)
    out = np.zeros_like(v); x = v
    for i, b in enumerate(DEFORM):
        w = W[:, i]; m = w > 0
        if not m.any(): continue
        q = J[b] + (x[m] - J[b]) * Z[b]
        if b in TW:  # progressive twist along the forearm
            ax, ang = TW[b]; k, s = b[:-2], b[-2:]
            a0, a1 = J[b], J['hand' + s]; t = np.clip(((q - a0) @ (a1 - a0)) / ((a1 - a0) @ (a1 - a0)), 0, 1)
            y = (q - J[b]) @ R[b].T; c, si = np.cos(ang * t)[:, None], np.sin(ang * t)[:, None]
            y = y * c + np.cross(ax, y) * si + ax * (y @ ax)[:, None] * (1 - c)
            out[m] += w[m, None] * (y + P[b])
        else: out[m] += w[m, None] * ((q - J[b]) @ R[b].T + P[b])
    TW.clear()
    body = np.unique(mh.faces('body')[0]); lift = sole - out[body][:, 1].min()
    out[:, 1] += lift
    for b in P:
        if b != 'root': P[b] = P[b] + np.array([0, lift, 0])
    P['root'] = np.zeros(3)
    E = {}
    for k, e in ends.items():
        for s, m in (('_l', np.ones(3)), ('_r', mir)):
            b = k + s; E[b] = P[b] + R[b] @ (e * m - J[b]) * Z[b]
    return dict(v=out, W=W, J=P, F=rest_frames(), ends=E)


TW = {}


def raw_joints_cache(v):
    return raw_joints(v)[2]


def canonical_weights(v, J):
    W = np.zeros((len(v), len(DEFORM)), np.float32); ix = {b: i for i, b in enumerate(DEFORM)}
    torso = np.zeros(len(v), np.float32); sh = {'_l': np.zeros(len(v), np.float32), '_r': np.zeros(len(v), np.float32)}
    for b, lst in mh.rig()[2].items():
        i = np.array([a for a, _ in lst], int); w = np.array([c for _, c in lst], np.float32)
        if not len(i): continue
        c = canon_of(b)
        if c == 'torso': torso[i] += w
        elif c.startswith('shoulder'): sh[c[-2:]][i] += w
        else: W[i, ix[c]] += w
    # torso: smooth cross-fades between hips / spine1 / spine2 / chest by height
    y = v[:, 1]; stops = ['hips', 'spine1', 'spine2', 'chest']; prev = np.ones(len(v))
    for a, b in zip(stops[:-1], stops[1:]):
        half = .055; t = _smooth((y - (J[b][1] - half)) / (2 * half))
        W[:, ix[a]] += torso * prev * (1 - t); prev = prev * t
    W[:, ix['chest']] += torso * prev
    # deltoid bone: hand over from clavicle to upperarm along the shoulder
    for s in S:
        a, b = J['clavicle_' + s], J['upperarm_' + s]; d = b - a
        t = _smooth(((v - a) @ d / (d @ d) - .45) / .75)
        W[:, ix['clavicle_' + s]] += sh['_' + s] * (1 - t); W[:, ix['upperarm_' + s]] += sh['_' + s] * t
    un = W.sum(1) < 1e-6; W[un, ix['hips']] = 1
    return W / W.sum(1, keepdims=True)


# --- cloth chains -------------------------------------------------------------------------------------------------------
CHAIN_DIR = {'cloak_c': [[0, -.94, -.34], [0, -.995, -.10], [0, -.997, -.07], [0, -.997, -.07]],
             'cloak_l': [[.20, -.95, -.24], [.12, -.99, -.08], [.10, -.99, -.06], [.10, -.99, -.06]],
             'coat_f_l': [[.10, -.99, .10], [.06, -.997, .04]], 'coat_b_l': [[.08, -.985, -.15], [.05, -.997, -.05]],
             'hair': [[0, -.90, -.44], [0, -.99, -.14], [0, -.997, -.08]]}


def chain(name, start, lengths, parent):
    """[(bone, parent, head, frame, length)] for a chain; `name` like cloak_l, coat_b_r, hair."""
    mirror = name.endswith('_r'); key = name[:-2] + '_l' if mirror else name; out = []; p = np.asarray(start, float); par = parent
    sep = '' 
    for i, (d, L) in enumerate(zip(CHAIN_DIR[key], lengths)):
        d = n(np.array(d) * ([-1, 1, 1] if mirror else 1)); front = key.startswith('coat_f')
        f = frame(d, z=[0, 0, 1.] if front else [0, 0, -1.]); b = f'{name}{sep}{i + 1}'
        out.append((b, par, p.copy(), f, L)); p = p + d * L; par = b
    return out


def sockets(h, back=.0, lantern=(.0, .0, .0), hip_l=(0, 0, 0), hip_r=(0, 0, 0)):
    """Default socket placement from the body; offsets adapt to worn gear."""
    J, F = h['J'], h['F']; out = {}
    for s in S:
        hd = F['hand_' + s]; c = J['hand_' + s]; k = .5 * J['grip1_' + s] + .5 * J['index1_' + s]; ln = np.linalg.norm(k - c)
        palm = F['hand_l'][:, 0] * ([1, 1, 1] if s == 'l' else [-1, 1, 1])
        out['sock_hand_' + s] = c + hd[:, 1] * ln * .86 + palm * .030
    t = J['chest']; w = J['hips']
    out['sock_back'] = np.array([0, .45 * t[1] + .55 * J['neck'][1], t[2] - .125 - back])
    out['sock_hip_l'] = np.array([.175, w[1] + .03, w[2] - .02]) + hip_l; out['sock_hip_r'] = np.array([-.175, w[1] + .03, w[2] - .02]) + hip_r
    out['sock_lantern'] = np.array([.165, w[1] + .02, w[2] + .10]) + lantern
    return [(k, SOCKETS[k], np.asarray(p, float), F[k], .06) for k, p in out.items()]


def to_bl(p):
    p = np.asarray(p, float); return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)


def bone_list(h, chains=(), socks=None):
    """Full ordered list [(name, parent, head, frame, length, deform)] in glTF space."""
    J, F, E = h['J'], h['F'], h['ends']; out = []
    ln = {'root': .15, 'hips': .08, 'spine1': .08, 'spine2': .1, 'chest': .2, 'neck': .08, 'head': .16, 'jaw': .09, 'eye_l': .03, 'eye_r': .03}
    for b in DEFORM:
        k, s = b[:-2], b[-2:]
        if b in ln: L = ln[b]
        elif k in CHILD: L = np.linalg.norm(J[CHILD[k] + s] - J[b])
        else: L = np.linalg.norm(E[b] - J[b])
        out.append((b, PARENT[b], J[b], F[b], float(L), True))
    for c in chains: out += [x + (True,) for x in c]
    out += [x + (False,) for x in (socks if socks is not None else sockets(h))]
    return out


def make_armature(bones, name='rig'):
    import bpy
    from mathutils import Matrix
    ad = bpy.data.armatures.new(name); ob = bpy.data.objects.new(name, ad); bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob; bpy.ops.object.mode_set(mode='EDIT')
    C = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0.]]); eb = {}
    for b, par, head, f, L, deform in bones:
        e = ad.edit_bones.new(b); m = np.eye(4); m[:3, :3] = C @ f; m[:3, 3] = to_bl(head)
        e.head = (0, 0, 0); e.tail = (0, L, 0); e.matrix = Matrix(m); e.length = L; e.use_deform = deform
        if par: e.parent = eb[par]
        eb[b] = e
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob
