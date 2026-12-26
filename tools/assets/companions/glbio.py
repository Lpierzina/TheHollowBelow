"""Minimal, exact glTF binary writer: skinned meshes with custom attributes and embedded WebP textures."""
import io
import json
import struct
import numpy as np
from PIL import Image

CT = {np.dtype('float32'): 5126, np.dtype('uint32'): 5125, np.dtype('uint16'): 5123, np.dtype('uint8'): 5121, np.dtype('int8'): 5120}
TY = {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4'}


class Glb:
    def __init__(self, generator='hollowbound companions'):
        self.bin = bytearray()
        self.j = dict(asset=dict(version='2.0', generator=generator), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[],
                      accessors=[], bufferViews=[], materials=[], textures=[], images=[], samplers=[dict(magFilter=9729, minFilter=9987)])

    def _view(self, data, target=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        v = dict(buffer=0, byteOffset=len(self.bin), byteLength=len(data))
        if target:
            v['target'] = target
        self.bin += data
        self.j['bufferViews'].append(v)
        return len(self.j['bufferViews']) - 1

    def acc(self, a, target=None, norm=False, minmax=False):
        a = np.ascontiguousarray(a)
        n = 1 if a.ndim == 1 else a.shape[1]
        if a.ndim > 1 and a.dtype.itemsize * n % 4:  # rows must be 4-byte aligned
            raise ValueError('unaligned accessor')
        d = dict(bufferView=self._view(a.tobytes(), target), componentType=CT[a.dtype], count=len(a), type=TY[n])
        if norm:
            d['normalized'] = True
        if minmax:
            d['min'], d['max'] = np.atleast_1d(a.min(0)).tolist(), np.atleast_1d(a.max(0)).tolist()
        self.j['accessors'].append(d)
        return len(self.j['accessors']) - 1

    def texture(self, img, name, quality=88):
        b = io.BytesIO()
        Image.fromarray(img).save(b, 'WEBP', quality=quality, method=6)
        self.j['images'].append(dict(name=name, mimeType='image/webp', bufferView=self._view(b.getvalue())))
        self.j['textures'].append(dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=len(self.j['images']) - 1))))
        for k in ('extensionsUsed', 'extensionsRequired'):
            self.j[k] = ['EXT_texture_webp']
        return len(self.j['textures']) - 1, len(b.getvalue())

    def material(self, name, base=None, normal=None, orm=None, color=(1, 1, 1, 1), rough=1.0, metal=0.0, emissive=None, double=False, emap=None, specular=None):
        m = dict(name=name, pbrMetallicRoughness=dict(baseColorFactor=list(color), roughnessFactor=rough, metallicFactor=metal))
        if base is not None:
            m['pbrMetallicRoughness']['baseColorTexture'] = dict(index=base)
        if orm is not None:
            m['pbrMetallicRoughness'].update(metallicRoughnessTexture=dict(index=orm), roughnessFactor=1.0, metallicFactor=1.0)
            m['occlusionTexture'] = dict(index=orm)
        if normal is not None:
            m['normalTexture'] = dict(index=normal)
        if emissive is not None:
            m['emissiveFactor'] = list(emissive)
        if emap is not None:
            m['emissiveTexture'] = dict(index=emap)
        if double:
            m['doubleSided'] = True
        if specular is not None:
            m['extensions'] = dict(KHR_materials_specular=dict(specularFactor=specular[0], specularColorFactor=list(specular[1])))
            self.j.setdefault('extensionsUsed', [])
            if 'KHR_materials_specular' not in self.j['extensionsUsed']:
                self.j['extensionsUsed'].append('KHR_materials_specular')
        self.j['materials'].append(m)
        return len(self.j['materials']) - 1

    def node(self, **kw):
        self.j['nodes'].append(kw)
        return len(self.j['nodes']) - 1

    def prim(self, faces, attrs, material):
        """attrs: name -> (array, normalized)."""
        at = {}
        for k, (a, nrm) in attrs.items():
            at[k] = self.acc(a, 34962, nrm, k == 'POSITION')
        idx = faces.reshape(-1)
        idx = idx.astype(np.uint16 if idx.max() < 65535 else np.uint32)
        return dict(attributes=at, indices=self.acc(idx, 34963), material=material, mode=4)

    def mesh(self, name, prims):
        self.j['meshes'].append(dict(name=name, primitives=prims))
        return len(self.j['meshes']) - 1

    def save(self, path):
        while len(self.bin) % 4:
            self.bin.append(0)
        self.j['buffers'] = [dict(byteLength=len(self.bin))]
        j = {k: v for k, v in self.j.items() if v != []}
        s = json.dumps(j, separators=(',', ':')).encode()
        s += b' ' * (-len(s) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(s) + 8 + len(self.bin)))
            f.write(struct.pack('<II', len(s), 0x4E4F534A) + s)
            f.write(struct.pack('<II', len(self.bin), 0x004E4942) + bytes(self.bin))
        return 28 + len(s) + len(self.bin)


class Skeleton:
    """Bones as pure translations at bind time (all world aligned); optional rest pose rotations on top."""

    def __init__(self, defs):
        # defs: name -> (parent, (x, y, z)) in model space, parents first; paired bones given for _l only as name_x
        self.names, self.parent, self.pos, self.rest = [], [], [], {}
        for name, par, p in defs:
            if name.endswith('_x'):
                for s, sx in (('_l', 1), ('_r', -1)):
                    self._add(name[:-2] + s, par[:-2] + s if par and par.endswith('_x') else par, (p[0] * sx, p[1], p[2]))
            else:
                self._add(name, par, p)

    def _add(self, n, par, p):
        self.names.append(n)
        self.parent.append(self.names.index(par) if par else -1)
        self.pos.append(np.array(p, float))

    def index(self, n):
        return self.names.index(n)

    def write(self, g):
        base = len(g.j['nodes'])
        for i, n in enumerate(self.names):
            p = self.pos[i] - (self.pos[self.parent[i]] if self.parent[i] >= 0 else 0)
            kw = dict(name=n, translation=[round(float(c), 6) for c in p])
            if n in self.rest:
                kw['rotation'] = [float(c) for c in self.rest[n]]
            g.node(**kw)
        for i, pa in enumerate(self.parent):
            if pa >= 0:
                g.j['nodes'][base + pa].setdefault('children', []).append(base + i)
        ibm = np.tile(np.eye(4, dtype=np.float32), (len(self.names), 1, 1))
        for i, p in enumerate(self.pos):
            ibm[i, 3, :3] = -p  # column major
        g.j.setdefault('skins', []).append(dict(joints=[base + i for i in range(len(self.names))], skeleton=base,
                                                inverseBindMatrices=g.acc(ibm.reshape(-1, 16))))
        return base


def quat_x(deg):
    a = np.radians(deg) / 2
    return (float(np.sin(a)), 0.0, 0.0, float(np.cos(a)))
