"""Minimal GLB reader (numpy) used by validation and pose tests."""
import json, struct
import numpy as np

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


class Glb:
    def __init__(s, path):
        d = open(path, 'rb').read(); s.size = len(d); o = 12; s.path = path
        while o < len(d):
            n, t = struct.unpack_from('<I4s', d, o); c = d[o + 8:o + 8 + n]; o += 8 + n
            if t == b'JSON': s.j = json.loads(c)
            else: s.b = c
        s.nodes = s.j['nodes']; s.name = {n.get('name'): i for i, n in enumerate(s.nodes)}
        s.parent = {}
        for i, n in enumerate(s.nodes):
            for c in n.get('children', []): s.parent[c] = i

    def acc(s, i):
        a = s.j['accessors'][i]; v = s.j['bufferViews'][a['bufferView']]; dt = CT[a['componentType']]; k = NC[a['type']]
        o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride')
        if st and st != k * np.dtype(dt).itemsize:
            r = np.stack([np.frombuffer(s.b, dt, k, o + j * st) for j in range(a['count'])])
        else: r = np.frombuffer(s.b, dt, a['count'] * k, o).reshape(a['count'], k)
        r = r.astype(np.float64 if dt == np.float32 else dt)
        if a.get('normalized'): r = r / np.iinfo(dt).max
        return r

    def local(s, i, rot=None):
        n = s.nodes[i]; m = np.eye(4)
        if 'matrix' in n: return np.array(n['matrix']).reshape(4, 4).T
        q = n.get('rotation', [0, 0, 0, 1]); m[:3, :3] = quat(q) @ np.diag(n.get('scale', [1, 1, 1]))
        if rot is not None: m[:3, :3] = m[:3, :3] @ rot
        m[:3, 3] = n.get('translation', [0, 0, 0]); return m

    def world(s, pose=None, move=None):
        """World matrices; pose {bone: 3x3 local rotation applied after rest}, move {bone: xyz parent-space offset}."""
        out = {}
        def go(i):
            if i in out: return out[i]
            nm = s.nodes[i].get('name'); m = s.local(i, (pose or {}).get(nm))
            if move and nm in move: m[:3, 3] += move[nm]
            out[i] = go(s.parent[i]) @ m if i in s.parent else m
            return out[i]
        for i in range(len(s.nodes)): go(i)
        return out


def quat(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
