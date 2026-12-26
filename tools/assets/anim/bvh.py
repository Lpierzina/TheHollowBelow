"""Minimal BVH reader (CMU conversion): returns joint names, parents, offsets, global rotations and positions in metres."""
import numpy as np
from scipy.spatial.transform import Rotation as R
import quat as Q

UNIT = .0254 / .45  # CMU skeleton unit in metres


class Bvh:
    def __init__(s, path):
        t = open(path).read().split('MOTION'); s.names, s.parent, off, ch = [], [], [], []; stack = []; end = False
        for ln in t[0].splitlines():
            k = ln.split()
            if not k: continue
            if k[0] in ('ROOT', 'JOINT'): s.names.append(k[1]); s.parent.append(stack[-1] if stack else -1); cur = len(s.names) - 1; off.append(None); ch.append([])
            elif k[0] == 'End': end = True
            elif k[0] == '{': stack.append(-9 if end else cur)
            elif k[0] == '}': stack.pop(); end = False
            elif k[0] == 'OFFSET' and not end: off[cur] = [float(a) for a in k[1:]]
            elif k[0] == 'CHANNELS': ch[cur] = k[2:]
        m = t[1].split(); n = int(m[1]); s.dt = float(m[4]); d = np.array(m[5:], float).reshape(n, -1)
        s.off = np.array(off) * UNIT; s.n = n; J = len(s.names); s.q = np.zeros((n, J, 4)); s.p = np.zeros((n, J, 3)); c = 0
        for j in range(J):
            C = ch[j]; v = d[:, c:c + len(C)]; c += len(C); pos = [i for i, a in enumerate(C) if 'position' in a]; ro = [i for i, a in enumerate(C) if 'rotation' in a]
            q = R.from_euler(''.join(C[i][0] for i in ro).upper(), v[:, ro], degrees=True).as_quat()
            p = s.parent[j]
            if p < 0: s.q[:, j] = q; s.p[:, j] = v[:, pos] * UNIT + 0
            else: s.q[:, j] = Q.mul(s.q[:, p], q); s.p[:, j] = s.p[:, p] + Q.rot(s.q[:, p], s.off[j])
        s.ix = {k: i for i, k in enumerate(s.names)}
