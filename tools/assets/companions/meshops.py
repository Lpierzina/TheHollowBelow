"""Blender-backed mesh operations: symmetric decimation, seams by chart labels, unwrap and packing."""
import numpy as np
from scipy.spatial import cKDTree
import bpy
import bmesh


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.threads_mode = 'FIXED'
    bpy.context.scene.render.threads = 2


def to_obj(v, f, name='m'):
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(v))
    me.vertices.foreach_set('co', np.asarray(v, np.float32).ravel())
    me.loops.add(f.size)
    me.loops.foreach_set('vertex_index', np.asarray(f, np.int32).ravel())
    me.polygons.add(len(f))
    me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype=np.int32))
    me.update(calc_edges=True)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    return ob


def arrays(ob):
    me = ob.data
    v = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', v)
    me.calc_loop_triangles()
    f = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get('vertices', f)
    return v.reshape(-1, 3), f.reshape(-1, 3)


def decimate(v, f, tris, weight=None, sym=True):
    """Quadric collapse to `tris`; weight 0..1 keeps density where high."""
    if len(f) > 16 * tris:  # weighted collapse stalls when asked for too much at once
        v0 = v
        v, f = decimate(v, f, 12 * tris, weight, sym)
        weight = None if weight is None else weight[cKDTree(v0).query(v)[1]]
    reset()
    ob = to_obj(v, f)
    m = ob.modifiers.new('d', 'DECIMATE')
    m.ratio = tris / len(f)
    m.use_collapse_triangulate = True
    if sym:
        m.use_symmetry = True
        m.symmetry_axis = 'X'
    if weight is not None:
        g = ob.vertex_groups.new(name='w')
        q = np.clip(np.round((1 - weight) * 20), 1, 20).astype(int)  # zero would lock vertices outright
        for lv in range(21):
            idx = np.nonzero(q == lv)[0]
            if len(idx):
                g.add(idx.tolist(), lv / 20, 'REPLACE')
        m.vertex_group = 'w'
        m.vertex_group_factor = 1.0
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob2 = bpy.data.objects.new('dd', me)
    return arrays(ob2)


def unwrap(v, f, chart, cut=None, scale=None, pin_uv=None, method='MINIMUM_STRETCH', margin=0.004, iters=40):
    """Unwrap a triangle mesh into one atlas.

    chart: int per face, borders become seams. cut: angle per face (radians) - an edge whose faces differ by more
    than pi is a seam too, which slits cylinders along the angle's branch line. scale: chart id -> density factor.
    pin_uv: {chart: per-corner uv in metres} for parts with authored coordinates. Returns per-corner uv [nf, 3, 2].
    """
    reset()
    ob = to_obj(v, f)
    me = ob.data
    bpy.ops.object.mode_set(mode='EDIT')
    bm = bmesh.from_edit_mesh(me)
    bm.faces.ensure_lookup_table()
    for e in bm.edges:
        fs = e.link_faces
        if len(fs) != 2:
            e.seam = True
            continue
        a, b = fs[0].index, fs[1].index
        e.seam = bool(chart[a] != chart[b] or (cut is not None and abs(cut[a] - cut[b]) > np.pi))
    uvl = bm.loops.layers.uv.new('uv')
    authored = set(pin_uv or {})
    for fc in bm.faces:
        fc.select = chart[fc.index] not in authored
    bmesh.update_edit_mesh(me)
    if method == 'MINIMUM_STRETCH':
        bpy.ops.uv.unwrap(method=method, fill_holes=False, margin=0.0, iterations=iters, no_flip=True)
    else:
        bpy.ops.uv.unwrap(method=method, fill_holes=False, margin=0.0)
    bm = bmesh.from_edit_mesh(me)
    bm.faces.ensure_lookup_table()
    uvl = bm.loops.layers.uv.active
    uv = np.empty((len(f), 3, 2))
    for fc in bm.faces:
        for i, l in enumerate(fc.loops):
            uv[fc.index, i] = l[uvl].uv
    bpy.ops.object.mode_set(mode='OBJECT')
    bad = ~np.isfinite(uv).all((1, 2))
    if bad.any():
        print('unsolved faces', bad.sum(), 'charts', np.unique(chart[bad]), flush=True)
        for c in np.unique(chart[bad]):
            m = bad & (chart == c)
            q = v[f[m]].astype(float)
            nrm = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]).sum(0)
            nrm = nrm / (np.linalg.norm(nrm) + 1e-12)
            a = np.cross(nrm, [0.3, 1, 0.2] if abs(nrm[1]) < 0.9 else [1, 0, 0])
            a /= np.linalg.norm(a)
            uv[m] = np.stack([q @ a, q @ np.cross(nrm, a)], -1)
    uv = np.nan_to_num(uv)
    # islands from seams: union-find on faces sharing a non-seam edge
    isl = islands(f, uv)
    n = isl.max() + 1
    P = v[f]
    A3 = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) / 2
    if pin_uv:
        for c, u in pin_uv.items():
            uv[chart == c] = u
        isl = islands(f, uv, chart)
        n = isl.max() + 1
    d1, d2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    A2 = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]) / 2
    s3, s2 = np.bincount(isl, A3, n), np.bincount(isl, A2, n)
    # islands the solver could not flatten fall back to a planar projection
    ext = np.array([np.ptp(uv[isl == i].reshape(-1, 2), axis=0).max() for i in range(n)])
    for i in np.nonzero(~np.isfinite(s2) | (s2 < 0.02 * np.maximum(ext, 1e-9) ** 2))[0]:
        m = isl == i
        if pin_uv and int(chart[np.argmax(m)]) in authored:
            continue
        nrm = np.cross(P[m][:, 1] - P[m][:, 0], P[m][:, 2] - P[m][:, 0]).sum(0)
        nrm = nrm / (np.linalg.norm(nrm) + 1e-12)
        a = np.cross(nrm, [0.3, 1, 0.2] if abs(nrm[1]) < 0.9 else [1, 0, 0])
        a /= np.linalg.norm(a)
        uv[m] = np.stack([P[m] @ a, P[m] @ np.cross(nrm, a)], -1)
        d1, d2 = uv[m][:, 1] - uv[m][:, 0], uv[m][:, 2] - uv[m][:, 0]
        s2[i] = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum() / 2
    first = np.zeros(n, int)
    first[isl] = np.arange(len(f))
    sc = np.sqrt(s3 / np.maximum(s2, 1e-12))
    if scale is not None:
        sc *= np.array([scale.get(int(chart[first[i]]), 1.0) for i in range(n)])
    uv = uv * sc[isl][:, None, None]
    uv = pack(uv, isl, n, margin)
    return uv, isl


def islands(f, uv, chart=None):
    """Face islands: faces sharing an edge with identical uvs at both ends."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    nf = len(f)
    key = {}
    I, J = [], []
    q = np.round(uv * 1e6).astype(np.int64)
    for t in range(nf):
        for a in range(3):
            b = (a + 1) % 3
            ka, kb = (int(f[t, a]), *q[t, a].tolist()), (int(f[t, b]), *q[t, b].tolist())
            k = (ka, kb) if ka < kb else (kb, ka)
            if chart is not None:
                k = (int(chart[t]), k)
            o = key.get(k)
            if o is None:
                key[k] = t
            else:
                I.append(o)
                J.append(t)
    n, lab = connected_components(coo_matrix((np.ones(len(I)), (I, J)), shape=(nf, nf)), directed=False)
    return lab


def pack(uv, isl, n, margin):
    """Pack islands with Blender's packer (rotation allowed), result inside the unit square."""
    reset()
    nf = len(uv)
    v = np.zeros((nf * 3, 3), np.float32)
    v[:, :2] = uv.reshape(-1, 2)
    # weld per island so blender sees connected islands
    key = np.concatenate([np.repeat(isl, 3)[:, None], np.round(uv.reshape(-1, 2) * 1e6).astype(np.int64)], 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    v0, v, tri = v, v[first], inv.reshape(-1, 3).copy()
    # triangles that collapse when welded would corrupt the edit mesh: give them corners of their own
    dg = np.nonzero((tri[:, 0] == tri[:, 1]) | (tri[:, 1] == tri[:, 2]) | (tri[:, 0] == tri[:, 2]))[0]
    if len(dg):
        tri[dg] = len(v) + np.arange(len(dg) * 3).reshape(-1, 3)
        v = np.concatenate([v, v0.reshape(-1, 3, 3)[dg].reshape(-1, 3)])
    ob = to_obj(v, tri)
    me = ob.data
    lay = me.uv_layers.new(name='uv')
    lay.data.foreach_set('uv', uv.reshape(-1).astype(np.float32))
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, rotate_method='ANY', scale=True, margin_method='FRACTION', margin=margin, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    out = np.empty(nf * 6, np.float32)
    me.uv_layers.active.data.foreach_get('uv', out)
    return out.reshape(nf, 3, 2).astype(np.float64)
