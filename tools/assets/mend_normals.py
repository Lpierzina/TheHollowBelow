"""Gives every vertex of a .glb a usable normal: python mend_normals.py FILE.glb ...
Where a sliver of a triangle folds back on itself the averaged normal cancels out to nothing, and a zero normal is lit
as a white speck. Such a vertex takes the normal of one of its triangles, or of the nearest vertex that has one. Nothing else changes."""
import json, struct, sys
import numpy as np

SIZE = {5126: ('<f4', 1), 5122: ('<i2', 32767), 5120: ('i1', 127), 5121: ('u1', 1), 5123: ('<u2', 1), 5125: ('<u4', 1)}


def view(j, buf, i, n):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = np.dtype(SIZE[a['componentType']][0])
    return np.ndarray((a['count'], n), t, buf, v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride') or t.itemsize * n, t.itemsize)), SIZE[a['componentType']][1]


for path in sys.argv[1:]:
    raw = bytearray(open(path, 'rb').read()); n = struct.unpack('<I', raw[12:16])[0]; j = json.loads(raw[20:20 + n]); buf = memoryview(raw)[28 + n:]; mended = 0
    for m in j['meshes']:
        for p in m['primitives']:
            N, k = view(j, buf, p['attributes']['NORMAL'], 3); P = view(j, buf, p['attributes']['POSITION'], 3)[0].astype(float); F = view(j, buf, p['indices'], 1)[0].reshape(-1, 3).astype(int)
            ok = np.linalg.norm(N.astype(float), axis=1) > .5 * k; bad = np.flatnonzero(~ok)
            if not len(bad):
                continue
            fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); l = np.linalg.norm(fn, axis=1); fn = fn / np.maximum(l, 1e-30)[:, None]
            for i in bad:
                f = np.flatnonzero((F == i).any(1)); f = f[l[f] > 1e-12]
                q = fn[f[l[f].argmax()]] if len(f) else N[np.flatnonzero(ok)[np.linalg.norm(P[ok] - P[i], axis=1).argmin()]] / k
                N[i] = np.round(q * k) if k > 1 else q
            mended += len(bad)
    if mended:
        open(path, 'wb').write(raw)
    print(path, mended, 'mended')
