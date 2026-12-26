"""Blender helpers: numpy meshes in glTF space -> Blender objects, skinning, GLB export."""
import bpy, os
import numpy as np
import rig as R


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
    return sc


def limit4(W):
    """Keep the four strongest influences, normalised."""
    W = np.where(W < .012, 0, W); k = np.argsort(-W, 1)[:, 4:]; W = W.copy(); np.put_along_axis(W, k, 0, 1)
    s = W.sum(1, keepdims=True); W[s[:, 0] < 1e-6, 0] = 1
    return W / W.sum(1, keepdims=True)


def mesh_object(name, v, f, uv=None, mat=None, smooth=True, attrs=None, fmat=None):
    """v (n,3) glTF space; f list/array of faces; uv per loop (m*k,2) or None; attrs {name: (n,) or (n,3)} per point."""
    me = bpy.data.meshes.new(name); vb = R.to_bl(v)
    if isinstance(f, np.ndarray):
        k = f.shape[1]; me.vertices.add(len(vb)); me.vertices.foreach_set('co', vb.astype(np.float32).ravel())
        me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel())
        me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, k, dtype=np.int32))
    else: me.from_pydata(vb.tolist(), [], [list(map(int, q)) for q in f])
    me.update(calc_edges=True)
    if uv is not None:
        l = me.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', np.asarray(uv, np.float32).ravel())
    for k, a in (attrs or {}).items():
        a = np.asarray(a, np.float32)
        t = me.attributes.new(k, 'FLOAT' if a.ndim == 1 else 'FLOAT_VECTOR', 'POINT'); t.data.foreach_set('value' if a.ndim == 1 else 'vector', a.ravel())
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    if mat is not None:
        for m in (mat if isinstance(mat, (list, tuple)) else [mat]): me.materials.append(m)
        if fmat is not None: me.polygons.foreach_set('material_index', np.asarray(fmat, np.int32))
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    return ob


def skin(ob, arm, W, names):
    W = limit4(W)
    for i, b in enumerate(names):
        w = W[:, i]; ix = np.nonzero(w)[0]
        if not len(ix): continue
        g = ob.vertex_groups.new(name=b)
        for j in ix: g.add([int(j)], float(w[j]), 'REPLACE')
    ob.parent = arm; m = ob.modifiers.new('arm', 'ARMATURE'); m.object = arm


def export(path, objs, fmt='WEBP', image_quality=88):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                              export_skins=True, export_influence_nb=4, export_all_influences=False, export_def_bones=False,
                              export_animations=False, export_image_format='AUTO' if fmt == 'PNG' else fmt, export_image_quality=image_quality,
                              export_tangents=False, export_attributes=True, export_morph=False, export_rest_position_armature=True)
    print('exported', path, round(os.path.getsize(path) / 1e6, 2), 'MB')
