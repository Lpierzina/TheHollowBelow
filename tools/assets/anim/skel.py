"""Reference skeleton (kael rest pose) and forward/inverse kinematics on *character-space deltas*.

A pose stores, for every animated bone, q = inverse(D_parent) * D_bone, where D is the bone's global rotation relative to its rest
orientation, expressed in character axes (X left, Y up, Z forward). Identity everywhere = rest pose. Because the rest directions are
shared by all humans the same numbers work on every character; the runtime converts with  local = inv(Rest_parent) * q * Rest_bone.
Hips translation is stored in units of leg length (thigh + calf).

    python skel.py        # refreshes skeleton.json from public/assets/chars/kael.glb
"""
import json, os, struct
import numpy as np
import quat as Q

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(HERE + '/../../..')
BONES = ['hips', 'spine1', 'spine2', 'chest', 'neck', 'head',
         'clavicle_l', 'upperarm_l', 'forearm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'forearm_r', 'hand_r',
         'thigh_l', 'calf_l', 'foot_l', 'toe_l', 'thigh_r', 'calf_r', 'foot_r', 'toe_r']
PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20]
B = {b: i for i, b in enumerate(BONES)}; NB = len(BONES)


def extract(glb):
    d = open(glb, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); out = {}
    def walk(i, p, q):
        x = j['nodes'][i]; q2 = Q.mul(q, np.array(x.get('rotation', [0, 0, 0, 1.]), float)); p2 = p + Q.rot(q, np.array(x.get('translation', [0, 0, 0.]), float))
        out[x.get('name', str(i))] = dict(p=[round(float(a), 5) for a in p2], q=[round(float(a), 6) for a in Q.norm(q2)])
        for c in x.get('children', []): walk(c, p2, q2)
    for r in j['scenes'][j.get('scene', 0)]['nodes']: walk(r, np.zeros(3), Q.ID)
    keep = BONES + [f'{k}_{s}' for k in ('sock_hand', 'index1', 'grip1', 'thumb1', 'eye') for s in 'lr'] + ['jaw', 'sock_back', 'sock_hip_l', 'sock_hip_r', 'sock_lantern']
    return {k: out[k] for k in keep}


class Skel:
    def __init__(s, path=HERE + '/skeleton.json'):
        d = json.load(open(path)); s.d = d
        s.P = np.array([d[b]['p'] for b in BONES]); s.R = np.array([d[b]['q'] for b in BONES])
        s.O = np.array([s.P[i] - s.P[PAR[i]] if PAR[i] >= 0 else s.P[i] for i in range(NB)])
        s.leg = np.linalg.norm(s.O[B['calf_l']]) + np.linalg.norm(s.O[B['foot_l']])
        s.arm = np.linalg.norm(s.O[B['forearm_l']]) + np.linalg.norm(s.O[B['hand_l']])
        s.ankle_h = s.P[B['foot_l'], 1]; s.ball_h = s.P[B['toe_l'], 1]
        s.sock = {h: dict(o=np.array(d['sock_hand_' + h]['p']) - s.P[B['hand_' + h]], q=np.array(d['sock_hand_' + h]['q'])) for h in 'lr'}
        s.heel = np.array([0, -s.ankle_h, -.045])  # heel contact point relative to the ankle, rest axes

    def fk(s, q, hips):
        """q (..., NB, 4) deltas, hips (..., 3) offset in metres -> (D, P) global deltas and joint positions."""
        D = np.zeros_like(q); P = np.zeros(q.shape[:-1] + (3,))
        for i, p in enumerate(PAR):
            if p < 0: D[..., i, :] = q[..., i, :]; P[..., i, :] = s.P[0] + hips
            else: D[..., i, :] = Q.mul(D[..., p, :], q[..., i, :]); P[..., i, :] = P[..., p, :] + Q.rot(D[..., p, :], s.O[i])
        return D, P

    @staticmethod
    def local(D):
        q = D.copy()
        for i, p in enumerate(PAR):
            if p >= 0: q[..., i, :] = Q.mul(Q.inv(D[..., p, :]), D[..., i, :])
        return q


def two_bone(H, A, a, b, pole, soft=.985):
    """Joint position for a chain H -> K -> A with lengths a, b bending towards direction `pole`. Returns K and the reachable A.
    Extension is softened close to full stretch so the joint never snaps straight."""
    v = A - H; d = np.linalg.norm(v, axis=-1, keepdims=True); u = v / np.maximum(d, 1e-9); L = a + b; s0 = soft * L
    over = np.maximum(d - s0, 0); d2 = np.where(d > s0, s0 + (L * .9985 - s0) * (1 - np.exp(-over / (L * .9985 - s0))), np.maximum(d, abs(a - b) + 1e-3))
    x = (a * a - b * b + d2 * d2) / (2 * d2); h = np.sqrt(np.maximum(a * a - x * x, 0))
    p = pole - np.sum(pole * u, -1, keepdims=True) * u; p = Q.norm(p)
    return H + u * x + p * h, H + u * d2


if __name__ == '__main__':
    json.dump(extract(ROOT + '/public/assets/chars/kael.glb'), open(HERE + '/skeleton.json', 'w'), indent=0)
    s = Skel(); print('leg', s.leg, 'arm', s.arm, 'ankle', s.ankle_h, 'ball', s.ball_h, s.sock)
