"""Mesh, UV, bake and glTF export for the SDF-sculpted enemies. Everything is written from arrays, no DCC file needed."""
import io, json, struct, sys, time
import numpy as np
from sdfkit import *  # noqa: F401,F403 (sets thread limits before numba loads)
from sdfkit import njit, _njit, prange, pmap
import fast_simplification
from scipy import ndimage
from PIL import Image

T0 = time.time()


def log(*a):
    print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)


# ------------------------------------------------------------------ mesh helpers
def tri_normals(v, f):
    return np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])


def vert_normals(v, f, weld=True):
    """Angle-weighted normals; vertices split by UV seams are welded by position first."""
    if weld:
        _, inv = np.unique(np.round(v * 2e5).astype(np.int64), axis=0, return_inverse=True); inv = inv.ravel()
    else:
        inv = np.arange(len(v))
    fn = norm(tri_normals(v, f)); out = np.zeros((inv.max() + 1, 3))
    for k in range(3):
        a = norm(v[f[:, (k + 1) % 3]] - v[f[:, k]]); b = norm(v[f[:, (k + 2) % 3]] - v[f[:, k]])
        ang = np.arccos(clamp((a * b).sum(1), -1, 1))
        np.add.at(out, inv[f[:, k]], fn * ang[:, None])
    for i in np.flatnonzero(np.linalg.norm(out, axis=1) < 1e-6):         # a sliver folded back on itself: any one side of it will do
        t = np.flatnonzero((inv[f] == i).any(1)); out[i] = fn[t[0]] if len(t) and np.linalg.norm(fn[t[0]]) > .5 else (0, 1, 0)
    return norm(out)[inv].astype(F)


def biggest(v, f, keep_frac=.02):
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    e = np.vstack([f[:, [0, 1]], f[:, [1, 2]]]); n = len(v)
    _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), directed=False)
    cnt = np.bincount(lab[f[:, 0]]); ok = cnt >= keep_frac * cnt.max()
    f = f[ok[lab[f[:, 0]]]]; used = np.unique(f); m = np.full(n, -1); m[used] = np.arange(len(used))
    return v[used], m[f]


def mesh_body(b, scale=1.0):
    v, f = b.polygonise()
    n0 = len(f); v, f = biggest(v, f, getattr(b, 'keep', .02))
    tgt = max(60, int(b.tris * scale))
    if len(f) > tgt * 6:
        v, f = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_count=tgt * 5, agg=3)
        v = b.project(v, 1).astype(np.float64)
    if len(f) > tgt:
        v, f = fast_simplification.simplify(np.asarray(v, np.float32), np.asarray(f, np.int32), target_count=tgt, agg=6)
    v = b.project(v, 2)
    a = np.linalg.norm(tri_normals(v, f), axis=1); f = f[a > 1e-10]
    if b.mirror_x:
        v, f = v, f
    log(f'  {b.name}: {n0} -> {len(f)} tris')
    return v.astype(np.float64), f.astype(np.int64)


Body.mirror_x = False


class Sheet:
    """Explicit surface (cloth, fronds): vertices, triangles, per-vertex parameter coords and bone weights."""

    def __init__(self, name, v, f, uvw, weights, slot='main', tag=None, relief=None):
        self.name, self.v, self.f, self.uvw, self.weights, self.slot, self.tag, self.relief = name, np.asarray(v, float), np.asarray(f), np.asarray(uvw, F), weights, slot, tag, relief
        self.attach = None


class Facets:
    """Hard-edged mesh (crystals) with ready-made UVs into a hand-painted slot. `parent` nests it under another node."""

    def __init__(self, name, v, f, n, uv, slot, attach=None, parent=None, weights=None):
        self.name, self.v, self.f, self.n, self.uv, self.slot, self.attach, self.parent, self.weights = name, np.asarray(v, float), np.asarray(f), np.asarray(n, F), np.asarray(uv, float), slot, attach, parent, weights


# ------------------------------------------------------------------ unwrapping
def face_adj(f):
    """Pairs of faces sharing an edge."""
    e = np.sort(np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); fi = np.tile(np.arange(len(f)), 3)
    k = e[:, 0] * (f.max() + 1) + e[:, 1]; o = np.argsort(k, kind='stable'); k, fi = k[o], fi[o]; m = k[1:] == k[:-1]
    return fi[:-1][m], fi[1:][m], e[o[:-1][m]]


def components(lab, a, b):
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    m = lab[a] == lab[b]
    return connected_components(coo_matrix((np.ones(m.sum()), (a[m], b[m])), (len(lab), len(lab))), directed=False)[1]


def smooth_labels(lab, a, b, w, it=8):
    from scipy.sparse import coo_matrix
    u, lab = np.unique(lab, return_inverse=True); n = len(lab)
    for _ in range(it):
        S = coo_matrix((np.r_[w, w, np.full(n, w.mean() * .5)], (np.r_[a, b, np.arange(n)], np.r_[lab[b], lab[a], lab])), (n, len(u))).tocsr()
        lab = np.asarray(S.argmax(1)).ravel()
    return u[lab]


def segments(b, v, f):
    c = v[f].mean(1).astype(F); fn = norm(tri_normals(v, f)); ar = np.linalg.norm(tri_normals(v, f), axis=1)
    W = b.eval(c, want=True)[1]; adds = b.adds; names = [getattr(b.parts[i], 'chart', None) or b.parts[i].name for i in adds]
    u = {n: i for i, n in enumerate(dict.fromkeys(names))}; grp = np.array([u[n] for n in names])[W[:, adds].argmin(1)]
    a, d, ed = face_adj(f); w = np.linalg.norm(v[ed[:, 0]] - v[ed[:, 1]], axis=1) + 1e-9
    grp = smooth_labels(grp, a, d, w, 6); out = np.zeros(len(f), int); nxt = 0
    for g in np.unique(grp):
        ix = np.flatnonzero(grp == g); q = c[ix] - np.average(c[ix], axis=0, weights=ar[ix]); ev, ax = np.linalg.eigh((q * ar[ix, None]).T @ q / ar[ix].sum())
        lng = ax[:, 2]; nm = list(u)[g]; mode = getattr(b, 'split', {}).get(nm, 2 if ev[2] > 5 * ev[1] else 4)
        side = np.cross(lng, (0, 1, 0)); side = side if np.linalg.norm(side) > .2 else np.cross(lng, (0, 0, 1)); side /= np.linalg.norm(side); up = np.cross(side, lng)
        D = mode if isinstance(mode, list) else {1: [side], 2: [side, -side], 4: [side + up, side - up, -side + up, -side - up], 6: [side, -side, up, -up, lng * 1.1, -lng * 1.1], 3: [up * 1.05, side - up * .6, -side - up * .6]}[mode]
        D = np.array(D)
        out[ix] = nxt + np.argmax(fn[ix] @ (D / np.linalg.norm(D, axis=1, keepdims=True)).T, 1); nxt += 8
    out = smooth_labels(out, a, d, w, 5 if getattr(b, 'flat', False) else 14); comp = components(out, a, d)
    # tiny islands join their largest neighbour
    for _ in range(6):
        A = np.bincount(comp, ar); small = A < np.sort(A)[-1] * .025
        m = comp[a] != comp[d]; aa, dd = np.r_[a[m], d[m]], np.r_[d[m], a[m]]; s = small[comp[aa]]
        if not s.any():
            break
        tgt = {}; mn = norm(np.stack([np.bincount(comp, fn[:, k] * ar) for k in range(3)], 1))
        for x, y in sorted(zip(comp[aa[s]], comp[dd[s]]), key=lambda t: A[t[1]]):
            if not getattr(b, 'flat', False) or mn[x] @ mn[y] > .45:
                tgt[x] = y
        if not tgt:
            break
        comp = np.array([tgt.get(i, i) for i in range(len(A))])[comp]; comp = np.unique(comp, return_inverse=True)[1]
    return comp


def chart_area(uv, f):
    e1, e2 = uv[f[:, 1]] - uv[f[:, 0]], uv[f[:, 2]] - uv[f[:, 0]]
    return np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum() / 2


def project_flat(v, f):
    n = norm(tri_normals(v, f).sum(0)[None])[0]; x = np.cross(n, (0.03, .99, .02)); x = x if np.linalg.norm(x) > .2 else np.cross(n, (0, 0, 1.)); x = x / np.linalg.norm(x); y = np.cross(n, x); q = v[f]
    return np.stack([q @ x, q @ y], -1)


def slim(v, f, lab, scale, flat=False):
    """Blender's minimum-stretch unwrap with seams between labels (or straight projection for flat-sided blocks).
    Returns uv in metres * scale, vertex map, faces."""
    if flat:
        a, d, _ = face_adj(f); comp = components(lab, a, d); fn = tri_normals(v, f); L = np.zeros((len(f), 3, 2))
        for i in range(comp.max() + 1):
            m = comp == i; L[m] = project_flat(v, f[m]) - [0, 0]; q = L[m].reshape(-1, 2).min(0); L[m] = L[m] - q + [i * 60.0, 0]
        L *= scale; key = np.c_[f.reshape(-1), np.repeat(comp, 3)]; _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        return L.reshape(-1, 2)[first], key[first, 0], inv.reshape(-1, 3)
    import bpy, bmesh
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me = bpy.data.meshes.new('m'); me.from_pydata(v.tolist(), [], f.tolist()); me.uv_layers.new(name='uv'); ob = bpy.data.objects.new('m', me); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    for e in bm.edges:
        lf = e.link_faces; e.seam = bool(len(lf) != 2 or lab[lf[0].index] != lab[lf[1].index])
    bm.to_mesh(me); bm.free()
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='MINIMUM_STRETCH', margin=.002, iterations=30) if len(f) < 60000 else bpy.ops.uv.unwrap(method='CONFORMAL', margin=.002)
    bpy.ops.object.mode_set(mode='OBJECT')
    L = np.empty(len(me.loops) * 2, F); me.uv_layers[0].data.foreach_get('uv', L); L = L.reshape(-1, 3, 2).astype(float)
    a, d, _ = face_adj(f); comp = components(lab, a, d)
    A3 = np.bincount(comp, np.linalg.norm(tri_normals(v, f), axis=1) / 2)
    e1, e2 = L[:, 1] - L[:, 0], L[:, 2] - L[:, 0]; A2 = np.bincount(comp, np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) / 2)
    k = np.sqrt(A3 / np.maximum(A2, 1e-14)); L = L * k[comp][:, None, None]; bad = 0
    for i in range(comp.max() + 1):   # degenerate or badly stretched islands fall back to a flat projection
        m = comp == i; q = v[f[m]].reshape(-1, 3); l = L[m].reshape(-1, 2); ext = np.linalg.norm(np.ptp(q, 0))
        if not np.isfinite(l).all() or np.linalg.norm(np.ptp(l, 0)) > 3.5 * ext:
            L[m] = project_flat(v, f[m]); bad += 1
        L[m] += np.array([i * 60.0, 0]) - L[m].reshape(-1, 2).min(0)
    if bad:
        log(f'  {bad} islands projected flat')
    L *= scale; r = np.round(L.reshape(-1, 2) * 1e5).astype(np.int64)
    key = np.c_[f.reshape(-1), np.repeat(comp, 3), r]; _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return L.reshape(-1, 2)[first], key[first, 0], inv.reshape(-1, 3)


def pack(parts, isl, size, pad, fill, G=512):
    """Bitmap packer: largest island first, four rotations, first free slot found by FFT correlation. Edits uv in place."""
    from scipy import fft
    area = [chart_area(parts[i][3], f) for i, f in isl]; order = np.argsort(area)[::-1]; ppm = np.sqrt(fill / sum(area))
    shapes = []
    for i, f in isl:
        u = np.unique(f); q = parts[i][3][u]; q = q - q.mean(0); _, ax = np.linalg.eigh(q.T @ q); R = np.stack([ax[:, 1], [-ax[1, 1], ax[0, 1]]], 1)
        loc = np.full(u.max() + 1, 0); loc[u] = np.arange(len(u)); q = q @ R; shapes.append((u, q - q.min(0), loc[f]))
    p = pad / size
    for attempt in range(40):
        occ = np.zeros((G * 2, G * 2), F); occ[G:] = 1; occ[:, G:] = 1; OF = fft.rfft2(occ, workers=2); where = {}; ok = True
        for o in order:
            u, q0, f = shapes[o]; best = None
            for r in range(4 if len(isl) < 300 else 2):
                c, s = [(1, 0), (0, 1), (-1, 0), (0, -1)][r]; q = q0 @ np.array([[c, s], [-s, c]]) * ppm; q = q - q.min(0) + p / 2
                w, h = np.ceil((q.max(0) + p / 2) * G).astype(int) + 1
                if w > G or h > G:
                    continue
                t = np.full((h, w), -1, np.int32); _raster(q * [G / w, G / h], f, w, h, t, np.zeros((h, w, 3), F)); m = t >= 0
                n = q[f].reshape(-1, 2) * G; m[np.clip(n[:, 1].astype(int), 0, h - 1), np.clip(n[:, 0].astype(int), 0, w - 1)] = True
                m = ndimage.binary_dilation(m, iterations=max(1, int(np.ceil(p * G / 2 + .3))))
                hit = fft.irfft2(OF * np.conj(fft.rfft2(m.astype(F), (G * 2, G * 2), workers=2)), workers=2)[:G - h + 1, :G - w + 1] < .5
                if hit.any():
                    y, x = np.nonzero(hit); k = np.argmin(np.maximum(y + h, x + w) * 4 + y + x + (h + w) * .5); sc = max(y[k] + h, x[k] + w) * 4 + y[k] + x[k] + (h + w) * .5
                    if best is None or sc < best[0]:
                        best = (sc, y[k], x[k], m, q)
            if best is None:
                ok = False; break
            _, y, x, m, q = best; occ[y:y + m.shape[0], x:x + m.shape[1]] += m; OF = fft.rfft2(occ, workers=2); where[o] = q + np.array([x, y]) / G
        if ok:
            break
        ppm *= .965
    for o, q in where.items():
        parts[isl[o][0]][3][shapes[o][0]] = q
    return ppm * size


# ------------------------------------------------------------------ rasteriser / occlusion
@njit()
def _raster(uv, f, W, H, tri, bar):
    for t in range(f.shape[0]):
        x0, y0 = uv[f[t, 0], 0] * W - .5, uv[f[t, 0], 1] * H - .5
        x1, y1 = uv[f[t, 1], 0] * W - .5, uv[f[t, 1], 1] * H - .5
        x2, y2 = uv[f[t, 2], 0] * W - .5, uv[f[t, 2], 1] * H - .5
        A = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(A) < 1e-12:
            continue
        for y in range(max(0, int(np.floor(min(y0, y1, y2)))), min(H - 1, int(np.ceil(max(y0, y1, y2)))) + 1):
            for x in range(max(0, int(np.floor(min(x0, x1, x2)))), min(W - 1, int(np.ceil(max(x0, x1, x2)))) + 1):
                b = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / A
                c = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / A
                a = 1 - b - c
                m = min(a, b, c)
                if m >= -1e-6 or (m > -.35 and tri[y, x] < 0):   # slight overdraw closes hairline gaps
                    tri[y, x] = t; bar[y, x, 0] = a; bar[y, x, 1] = b; bar[y, x, 2] = c


@_njit(inline='always', cache=True)
def _tri(V, x, y, z):
    nx, ny, nz = V.shape
    x = min(max(x, 0.), nx - 1.001); y = min(max(y, 0.), ny - 1.001); z = min(max(z, 0.), nz - 1.001)
    i, j, k = int(x), int(y), int(z); a, b, c = x - i, y - j, z - k
    return ((V[i, j, k] * (1 - a) + V[i + 1, j, k] * a) * (1 - b) + (V[i, j + 1, k] * (1 - a) + V[i + 1, j + 1, k] * a) * b) * (1 - c) + \
           ((V[i, j, k + 1] * (1 - a) + V[i + 1, j, k + 1] * a) * (1 - b) + (V[i, j + 1, k + 1] * (1 - a) + V[i + 1, j + 1, k + 1] * a) * b) * c


@njit(parallel=True, fastmath=True)
def _ao(P, N, V, lo, res, dirs, maxd, bias):
    out = np.empty(P.shape[0], np.float32); nd = dirs.shape[0]
    for i in prange(P.shape[0]):
        s = 0.0; ws = 0.0
        for k in range(nd):
            dx, dy, dz = dirs[k, 0], dirs[k, 1], dirs[k, 2]
            c = dx * N[i, 0] + dy * N[i, 1] + dz * N[i, 2]
            if c < .08:
                continue
            t = bias; v = 1.0
            for _ in range(7):
                d = _tri(V, (P[i, 0] + dx * t + N[i, 0] * bias * .5 - lo[0]) / res, (P[i, 1] + dy * t + N[i, 1] * bias * .5 - lo[1]) / res, (P[i, 2] + dz * t + N[i, 2] * bias * .5 - lo[2]) / res)
                v = min(v, max(0., 3.2 * d / t + .02))
                t += max(d, bias * .8)
                if t > maxd or v < .03:
                    break
            s += v * c; ws += c
        out[i] = s / max(ws, 1e-6)
    return out


def sphere_dirs(n=40):
    i = np.arange(n) + .5; ph = np.arccos(1 - 2 * i / n); th = np.pi * (1 + 5 ** .5) * i
    return np.stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)], 1).astype(F)


# ------------------------------------------------------------------ creature
class Creature:
    def __init__(self, name, bones, bodies, shade, size=1024, slots=None, ao_dist=.35, detail=1.0):
        """bones: ordered list of (name, parent, (x, y, z) rest position in model space)."""
        self.name, self.bones, self.bodies, self.shade, self.size, self.ao_dist, self.detail = name, bones, bodies, shade, size, ao_dist, detail
        self.index = {b[0]: i for i, b in enumerate(bones)}
        self.pos = np.array([b[2] for b in bones], float)
        self.slots = slots or {'main': dict(size=size, material=name + '_body')}

    # .............................................................. build
    def build(self, out, fast=False, ss=1, only=None):
        geo = {}
        log(self.name, 'meshing')
        for b in self.bodies:
            if isinstance(b, (Sheet, Facets)):
                geo[b.name] = (b.v, b.f)
            else:
                geo[b.name] = mesh_body(b)
        self.geo = geo
        self.ao_grid()
        textures = {}; prims = {}
        for slot, cfg in self.slots.items():
            bodies = [b for b in self.bodies if b.slot == slot]
            if not bodies:
                continue
            sz = cfg['size'] // (2 if fast else 1)
            if 'paint' in cfg:
                textures[slot] = dict(cfg['paint'](cfg['size']), cfg=cfg); prims[slot] = [dict(body=b, v=b.v, f=b.f, n=b.n, uv=b.uv, vm=np.arange(len(b.v))) for b in bodies]; continue
            packed = self.unwrap(bodies, sz, cfg)
            textures[slot] = self.bake(bodies, packed, sz, cfg, 1 if fast else ss)
            prims[slot] = packed
        self.export(out, textures, prims)

    def ao_grid(self):
        sdf = [b for b in self.bodies if isinstance(b, Body)]
        lo = np.min([b.bounds()[0] for b in sdf], 0) - .1; hi = np.max([b.bounds()[1] for b in sdf], 0) + .1
        res = float((hi - lo).max() / 150); n = np.ceil((hi - lo) / res).astype(int) + 1
        G = np.stack(np.meshgrid(*[lo[i] + np.arange(n[i]) * res for i in range(3)], indexing='ij'), -1).reshape(-1, 3).astype(F)
        V = np.full(len(G), 9., F)
        for b in sdf:
            blo, bhi = b.bounds(); m = np.all((G > blo - self.ao_dist) & (G < bhi + self.ao_dist), 1)
            if m.any():
                V[m] = np.minimum(V[m], b.eval(G[m], cell=res * 8))
        self.V, self.Vlo, self.Vres = V.reshape(n), lo.astype(F), res
        loose = [b for b in sdf if getattr(b, 'attach', None) or getattr(b, 'loose', False)]; self.Vb = self.V   # skinned body is occluded only by itself, not by what turns on it or comes off
        if loose and len(loose) < len(sdf):
            V = np.full(len(G), 9., F)
            for b in sdf:
                if b not in loose:
                    V = np.minimum(V, b.eval(G, cell=res * 8, band=res * 4))
            self.Vb = V.reshape(n)
        log('  occlusion grid', n)

    def unwrap(self, bodies, size, cfg):
        """Hand-placed seams (part groups split into shells around their long axis), SLIM unwrap, tight packing."""
        parts = []
        for b in bodies:
            v, f = self.geo[b.name]; s = cfg.get('density', {}).get(b.name, getattr(b, 'density', 1.0))
            lab = np.zeros(len(f), int) if isinstance(b, Sheet) else segments(b, v, f)
            uv, vm, idx = slim(v, f, lab, s, getattr(b, 'flat', False)); parts.append((b, vm, idx, uv))
            if isinstance(b, Body) and cfg.get('cull', True):
                self.shrink_hidden(v, vm, idx, uv)
        isl = []
        for i, (b, vm, idx, uv) in enumerate(parts):
            ch = np.round(uv[idx].mean(1)[:, 0] // 60).astype(int)
            isl += [(i, idx[ch == c]) for c in np.unique(ch)]
        ppu = pack(parts, isl, size, cfg.get('pad', 5 if size >= 1024 else 3), cfg.get('fill', .56)); res = []
        for b, vm, idx, uv in parts:
            v, f = self.geo[b.name]
            res.append(dict(body=b, v=v[vm], f=idx, uv=uv, n=vert_normals(v, f)[vm], vm=vm))
        log(f'  packed {len(isl)} islands in {size}, {ppu:.0f} px/m, fill {sum(chart_area(q["uv"], q["f"]) for q in res):.0%}')
        return res

    def shrink_hidden(self, v, vm, idx, uv):
        """Islands that face other geometry (undersides, inner sides) receive fewer texels."""
        c = v[vm[idx]]; n = norm(np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0])).astype(F); a = np.linalg.norm(np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0]), axis=1)
        o = _ao(c.mean(1).astype(F), n, self.V, self.Vlo, self.Vres, sphere_dirs(44), self.ao_dist, self.Vres * .75); ch = np.round(uv[idx].mean(1)[:, 0] // 60).astype(int)
        for i in np.unique(ch):
            m = ch == i; k = float(np.interp((o[m] * a[m]).sum() / a[m].sum(), [.12, .30, .5], [.35, .72, 1.])); u = np.unique(idx[m]); q = uv[u].min(0); uv[u] = (uv[u] - q) * k + q

    # .............................................................. bake
    def bake(self, bodies, packed, size, cfg, ss):
        S = size * ss
        base = np.zeros((S, S, 3), F); nrm = np.zeros((S, S, 3), F); nrm[..., 2] = 1; orm = np.zeros((S, S, 3), F); emi = np.zeros((S, S, 3), F); alpha = np.ones((S, S), F); mask = np.zeros((S, S), bool)
        dirs = sphere_dirs(44)
        for pk in packed:
            b = pk['body']; tri = np.full((S, S), -1, np.int32); bar = np.zeros((S, S, 3), F)
            _raster(pk['uv'], pk['f'], S, S, tri, bar)
            yy, xx = np.nonzero(tri >= 0)
            if not len(yy):
                continue
            t = tri[yy, xx]; w = bar[yy, xx]; f = pk['f'][t]
            # spatially coherent chunks keep the per-cell part culling effective
            ce = (pk['v'][f].mean(1) - self.Vlo) / (self.Vres * 12); ce = ce.astype(int); o = np.lexsort((ce[:, 2], ce[:, 1], ce[:, 0]))
            t, w, f, yy, xx = t[o], w[o], f[o], yy[o], xx[o]

            def chunk(c0):
                sl = slice(c0, c0 + 120000); y, x = yy[sl], xx[sl]
                r = self.bake_chunk(pk, t[sl], w[sl], f[sl], dirs, S)
                base[y, x], nrm[y, x], emi[y, x], alpha[y, x] = r['base'], r['n'], r['emi'], r['alpha']
                orm[y, x] = np.stack([r['ao'], r['rough'], r['metal']], 1); mask[y, x] = True
            pmap(chunk, range(0, len(t), 120000))
        if ss > 1:
            def down(a):
                a = a * (mask[..., None] if a.ndim == 3 else mask)
                s = a.reshape(size, ss, size, ss, -1).sum((1, 3)); return s
            cnt = mask.reshape(size, ss, size, ss).sum((1, 3)).astype(F); c = np.maximum(cnt, 1)[..., None]
            base, nrm, orm, emi, alpha = down(base) / c, down(nrm) / c, down(orm) / c, down(emi) / c, (down(alpha) / c)[..., 0]; mask = cnt > 0
        idx = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True)
        fill = lambda a: a[idx[0], idx[1]]
        base, orm, emi, alpha, nrm = fill(base), fill(orm), fill(emi), fill(alpha), norm(fill(nrm))
        log(f'  baked {cfg["material"]} {size} (x{ss}), {mask.mean():.0%} covered')
        return dict(base=clamp(base), alpha=alpha, nrm=nrm, orm=clamp(orm), emi=clamp(emi), cfg=cfg)

    def bake_chunk(self, pk, t, w, f, dirs, S):
        b = pk['body']; V, N, UV = pk['v'], pk['n'], pk['uv']
        P = (V[f] * w[:, :, None]).sum(1).astype(F); n = norm((N[f] * w[:, :, None]).sum(1)).astype(F)
        # tangent frame exactly as three.js derives it from screen-space derivatives
        q0, q1 = V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]]
        s0, s1 = UV[f[:, 1]] - UV[f[:, 0]], UV[f[:, 2]] - UV[f[:, 0]]
        fn = np.cross(q0, q1); flip = np.sign((fn * n).sum(1, keepdims=True)); flip[flip == 0] = 1
        q1p, q0p = np.cross(q1, n) * flip, np.cross(n, q0) * flip
        T = q1p * s0[:, :1] + q0p * s1[:, :1]; B = q1p * s0[:, 1:] + q0p * s1[:, 1:]
        det = np.maximum((T * T).sum(1), (B * B).sum(1)); sc = np.where(det > 0, 1 / np.sqrt(np.maximum(det, 1e-30)), 0)[:, None]
        M = np.stack([T * sc, B * sc, n], 2)
        texel = float(np.sqrt(np.median(np.linalg.norm(fn, axis=1)) / max(np.median(np.abs(s0[:, 0] * s1[:, 1] - s0[:, 1] * s1[:, 0])), 1e-12)) / S)
        ctx = dict(body=b, P0=P, texel=texel)
        if isinstance(b, Sheet):
            uvw = (b.uvw[pk['vm']][f] * w[:, :, None]).sum(1); ctx.update(P=P, uvw=uvw, N=n, curv=np.zeros(len(P), F), cav=np.zeros(len(P), F), h=np.zeros(len(P), F), PW=None, mat=lambda k: np.zeros(len(P), F))
            hn = n
            if b.relief is not None:
                e = 1e-3; h0 = b.relief(uvw)
                du = (b.relief(uvw + vec(e, 0, 0)) - h0) / e; dv = (b.relief(uvw + vec(0, e, 0)) - h0) / e
                # param gradient to surface gradient through the triangle's own mapping
                a0, a1 = b.uvw[pk['vm']][f[:, 1]] - b.uvw[pk['vm']][f[:, 0]], b.uvw[pk['vm']][f[:, 2]] - b.uvw[pk['vm']][f[:, 0]]
                dh0 = du * a0[:, 0] + dv * a0[:, 1]; dh1 = du * a1[:, 0] + dv * a1[:, 1]
                nn = np.cross(q0, q1); l2 = np.maximum((nn * nn).sum(1, keepdims=True), 1e-20)
                g = (np.cross(q1, nn) * dh0[:, None] + np.cross(nn, q0) * dh1[:, None]) / l2
                hn = norm(n - g); ctx['h'] = h0
        else:
            P = b.project(P, 2, e=max(texel, b.res * .3))
            K = np.array([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], F)

            def hi(p):
                d, W = b.eval(p, want=True); PW = b.part_weights(W, b.soft * .35)
                h = b.height(p, PW) * self.detail
                return d - h, h, PW
            e = max(texel * .8, 2e-4)
            d0, h0, PW = hi(P); g = 0; lap = 0
            for k in K:
                dk = hi(P + k * F(e))[0]; g = g + k * dk[:, None]; lap = lap + dk
            hn = norm(g); curv = (lap - 4 * d0) / (6 * e)          # + convex, - concave (slope change per texel)
            E = e * 6; lap2 = sum(hi(P + k * F(E))[0] for k in K); cav = (lap2 - 4 * d0) / (6 * E)
            tags = [q.mat for q in b.parts]
            ctx.update(P=P, N=norm(g), h=h0, PW=PW, curv=curv.astype(F), cav=cav.astype(F),
                       mat=lambda k: PW[:, [i for i, m in enumerate(tags) if m == k]].sum(1) if k in tags else np.zeros(len(P), F))
            ctx['part'] = lambda name: PW[:, [i for i, q in enumerate(b.parts) if q.name.startswith(name)]].sum(1)
            ctx['t'] = lambda name: next(q for q in b.parts if q.name == name).prim.t(P)
        ctx['ao'] = _ao(P, norm(n * .6 + hn * .4).astype(F), self.V if getattr(b, 'attach', None) or getattr(b, 'loose', False) else self.Vb, self.Vlo, self.Vres, dirs, self.ao_dist, self.Vres * .75)
        out = self.shade(ctx)
        x = np.linalg.solve(M + np.eye(3) * 1e-9, hn[:, :, None].astype(float))[:, :, 0]
        x[:, 1] *= -1; x[:, 2] = np.maximum(x[:, 2], .12); x = norm(x)
        z = np.zeros(len(P), F)
        return dict(base=out['base'], n=x.astype(F), emi=out.get('emi', np.zeros((len(P), 3), F)), alpha=out.get('alpha', z + 1), ao=ctx['ao'] if 'ao' not in out else out['ao'],
                    rough=out['rough'], metal=out.get('metal', z))

    # .............................................................. export
    def export(self, path, textures, prims):
        g = Glb(); mats = {}
        for slot, tx in textures.items():
            cfg = tx['cfg']; q = cfg.get('quality', 88)
            rgb = tx['base']
            if cfg.get('alpha'):
                rgb = np.dstack([rgb, tx['alpha']])
            m = dict(name=cfg['material'], pbrMetallicRoughness=dict(baseColorTexture=dict(index=g.image(rgb, q)), metallicRoughnessTexture=dict(index=g.image(tx['orm'], q, half=cfg.get('half_orm', False)))),
                     normalTexture=dict(index=g.image(tx['nrm'] * .5 + .5, cfg.get('nq', 92))), )
            m['occlusionTexture'] = dict(index=m['pbrMetallicRoughness']['metallicRoughnessTexture']['index'])
            m['pbrMetallicRoughness'].update(metallicFactor=1.0, roughnessFactor=1.0)
            if tx['emi'].max() > .02:
                m['emissiveTexture'] = dict(index=g.image(tx['emi'], q, half=cfg.get('half_emi', False))); m['emissiveFactor'] = [1, 1, 1]
                if cfg.get('emissive', 1) != 1:
                    m['extensions'] = dict(KHR_materials_emissive_strength=dict(emissiveStrength=cfg['emissive'])); g.use('KHR_materials_emissive_strength')
            if cfg.get('alpha'):
                m['alphaMode'] = 'MASK'; m['alphaCutoff'] = .5
            if cfg.get('double'):
                m['doubleSided'] = True
            mats[slot] = g.add('materials', m)
        # skeleton nodes: rest rotations are identity, so a bone's axes are the model axes in rest pose
        nb = len(self.bones); kids = {i: [] for i in range(nb)}; roots = []
        for i, (n, par, p) in enumerate(self.bones):
            pi = self.index[par] if par else None
            off = self.pos[i] - (self.pos[pi] if par else 0)
            g.add('nodes', dict(name=n, translation=[round(float(x), 5) for x in off])); (kids[pi] if par else roots).append(i)
        total = 0; skinned = {}; extra = []
        for slot, pks in prims.items():
            for pk in pks:
                b = pk['body']; att = getattr(b, 'attach', None)
                if att:
                    extra.append((slot, pk, att))
                else:
                    skinned.setdefault(getattr(b, 'mesh', self.name + '_' + slot), []).append((slot, pk))
        skin = None; scene = list(roots)
        for mname, items in skinned.items():
            pr = []
            for slot in dict.fromkeys(s for s, _ in items):
                pks = [p for s, p in items if s == slot]; off = 0; v, n, uv, j, wt, f = [], [], [], [], [], []
                for pk in pks:
                    b = pk['body']; W = b.weights[pk['vm']] if isinstance(b, (Sheet, Facets)) else b.bone_weights(pk['v'], self.index)
                    top = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, top, 1); w4[w4 < .02] = 0; w4 = w4 / w4.sum(1, keepdims=True)
                    q = np.round(w4 * 255).astype(int); q[:, 0] += 255 - q.sum(1); top = np.where(q > 0, top, 0)
                    v.append(pk['v']); n.append(pk['n']); uv.append(pk['uv']); j.append(top); wt.append(q); f.append(pk['f'] + off); off += len(pk['v'])
                pr.append(g.prim(np.vstack(v), np.vstack(n), np.vstack(uv), np.vstack(f), mats[slot], np.vstack(j), np.vstack(wt))); total += sum(map(len, f))
            if skin is None:
                ibm = np.tile(np.eye(4, dtype=F), (nb, 1, 1)); ibm[:, 3, :3] = -self.pos
                skin = g.add('skins', dict(joints=list(range(nb)), inverseBindMatrices=g.accessor(ibm.reshape(nb, 16), 'MAT4', 5126), skeleton=roots[0]))
            mi = g.add('meshes', dict(name=mname, primitives=pr)); scene.append(g.add('nodes', dict(name=mname, mesh=mi, skin=skin)))
        made = {}
        for slot, pk, att in sorted(extra, key=lambda e: getattr(e[1]['body'], 'parent', None) is not None):
            b = pk['body']; par = getattr(b, 'parent', None); o = self.pos[self.index[att]] if not hasattr(b, 'origin') else np.asarray(b.origin, float)
            if par:
                o = made[par][1]
            mi = g.add('meshes', dict(name=b.name, primitives=[g.prim(pk['v'] - o, pk['n'], pk['uv'], pk['f'], mats[slot])])); total += len(pk['f'])
            nd = dict(name=b.name, mesh=mi); rel = o - self.pos[self.index[att]]
            if np.abs(rel).max() > 1e-6 and not par:
                nd['translation'] = [round(float(x), 5) for x in rel]
            ni = g.add('nodes', nd); made[b.name] = (ni, o)
            if par:
                g.j['nodes'][made[par][0]].setdefault('children', []).append(ni)
            else:
                kids[self.index[att]].append(ni)
        for i, k in kids.items():
            if k:
                g.j['nodes'][i]['children'] = k
        g.j['scenes'] = [dict(name=self.name, nodes=scene)]; g.j['scene'] = 0
        size = g.write(path); log(f'  wrote {path}: {total} tris, {size / 1e6:.2f} MB')


class Glb:
    def __init__(self):
        self.j = dict(asset=dict(version='2.0', generator='hollowbound enemies pipeline')); self.bin = bytearray()

    def use(self, ext, required=False):
        for k in ['extensionsUsed'] + (['extensionsRequired'] if required else []):
            if ext not in self.j.setdefault(k, []):
                self.j[k].append(ext)

    def add(self, k, o):
        self.j.setdefault(k, []).append(o); return len(self.j[k]) - 1

    def view(self, data, **kw):
        while len(self.bin) % 4:
            self.bin.append(0)
        o = len(self.bin); self.bin += data
        return self.add('bufferViews', dict(buffer=0, byteOffset=o, byteLength=len(data), **kw))

    def accessor(self, a, typ, ct, target=None, normalized=False, minmax=False):
        dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8, 5122: np.int16}[ct]
        a = np.asarray(a, dt); n = len(a); kw = {}
        if target == 34962:
            isz = a.shape[1] * a.itemsize
            if isz % 4:
                a = np.hstack([a, np.zeros((n, (4 - isz % 4) // a.itemsize), dt)]); kw['byteStride'] = a.shape[1] * a.itemsize
        if target:
            kw['target'] = target
        acc = dict(bufferView=self.view(a.tobytes(), **kw), componentType=ct, count=n if a.ndim > 1 else len(a), type=typ)
        if normalized:
            acc['normalized'] = True
        if minmax:
            acc['min'] = [float(x) for x in a.min(0)]; acc['max'] = [float(x) for x in a.max(0)]
        return self.add('accessors', acc)

    def prim(self, v, n, uv, f, mat, joints=None, weights=None):
        self.use('KHR_mesh_quantization', True)
        at = dict(POSITION=self.accessor(v, 'VEC3', 5126, 34962, minmax=True), NORMAL=self.accessor(np.round(n * 32767), 'VEC3', 5122, 34962, True),
                  TEXCOORD_0=self.accessor(np.round(clamp(uv) * 65535), 'VEC2', 5123, 34962, True))
        if joints is not None:
            at['JOINTS_0'] = self.accessor(joints, 'VEC4', 5121, 34962); at['WEIGHTS_0'] = self.accessor(weights, 'VEC4', 5121, 34962, True)
        idx = f.reshape(-1); return dict(attributes=at, indices=self.accessor(idx, 'SCALAR', 5123 if len(v) < 65535 else 5125, 34963), material=mat)

    def image(self, a, q, half=False):
        im = Image.fromarray(np.round(clamp(a) * 255).astype(np.uint8))
        if half:
            im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
        bio = io.BytesIO(); im.save(bio, 'WEBP', quality=q, method=5)
        if 'samplers' not in self.j:
            self.add('samplers', dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071))
        i = self.add('images', dict(mimeType='image/webp', bufferView=self.view(bio.getvalue()))); self.use('EXT_texture_webp', True)
        return self.add('textures', dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=i))))

    def write(self, path):
        while len(self.bin) % 4:
            self.bin.append(0)
        self.j['buffers'] = [dict(byteLength=len(self.bin))]
        js = json.dumps(self.j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
        data = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(self.bin)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(self.bin), 0x004E4942) + bytes(self.bin)
        open(path, 'wb').write(data); return len(data)


def run(c):
    """Command line: python skitterer.py [out.glb] [--fast]"""
    from pathlib import Path
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    out = args[0] if args else str(Path(__file__).resolve().parents[3] / 'public/assets/chars' / (c.name + '.glb'))
    c.build(out, fast='--fast' in sys.argv, ss=1 if '--ss1' in sys.argv else getattr(c, 'ss', 1))
