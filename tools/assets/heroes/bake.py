"""Part assembly: high/low pairs -> packed UVs -> Cycles bake -> composited textures -> skinned GLB."""
import bpy, os, tempfile, time, zlib, json, struct, io
import numpy as np
from scipy import ndimage as ndi
import geo, blk, mats, rig as R
from geo import M

WORK = os.environ.get('HEROES_WORK') or os.path.join(tempfile.gettempdir(), 'hollowbound-heroes')  # bakes and cloth cache
T0 = time.time()


def log(*a): print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)


class Part:
    def __init__(s, name, hi, mat, tris=None, lo=None, w=None, set='body', uv=1.0, ext=.008, tone=None, wear_it=1, feather=1.0, thick=None, ao=1.0):
        """w: canonical bone name (rigid), callable(points)->weights, or array for lo vertices. uv: relative texel density."""
        s.name, s.hi, s.mat, s.w, s.set, s.uvs, s.ext, s.ao = name, hi.tri(), mat, w, set, uv, ext, ao
        s.tone = tone if tone is not None else (zlib.crc32(name.encode()) % 100) / 100
        s.lo = lo.tri() if lo is not None else geo.decimate(hi, tris or max(int(hi.ntri() * .1), 60)); s.wear_it = wear_it


class Build:
    def __init__(s, name, budget=1.0): s.name, s.parts, s.extra, s.budget = name, [], [], budget
    def add(s, name, hi, mat, tris=None, mirror=False, auto=False, **kw):
        """Add a part; mirror adds the X-mirrored copy with left/right bone swapped."""
        if auto: kw['lo'] = geo.autouv(geo.decimate(hi, int(tris * s.budget)))
        p = Part(name, hi, mat, int(tris * s.budget) if tris else tris, **kw); s.parts.append(p)
        if mirror:
            q = Part.__new__(Part); q.__dict__.update(p.__dict__); q.name = name + '_r'; q.hi, q.lo = p.hi.mir(), p.lo.mir(); q.tone = (p.tone + .37) % 1
            if isinstance(p.w, str): q.w = p.w[:-2] + '_r' if p.w.endswith('_l') else p.w
            elif isinstance(p.w, np.ndarray): raise ValueError('mirror arrays by hand')
            s.parts.append(q)
        return p


def _maxrects(sizes, W, H):
    """Best-short-side-fit rectangle packing; returns [(x, y, rotated)] or None when something does not fit."""
    F = np.array([[0., 0., W, H]]); out = [None] * len(sizes); e = 1e-9
    for i in np.argsort(-np.max(sizes, 1) - np.min(sizes, 1) * .3):
        w, h = sizes[i]; best = None
        for r, (a, b) in enumerate(((w, h), (h, w))):
            dx, dy = F[:, 2] - a, F[:, 3] - b; ok = (dx >= -e) & (dy >= -e)
            if ok.any(): sc = np.where(ok, np.minimum(dx, dy) * 1e3 + np.maximum(dx, dy), np.inf); k = int(np.argmin(sc)); best = (sc[k], k, a, b, r) if best is None or sc[k] < best[0] else best
        if best is None: return None
        _, k, a, b, r = best; x, y = F[k, :2]; out[i] = (x, y, bool(r)); X2, Y2 = F[:, 0] + F[:, 2], F[:, 1] + F[:, 3]; hit = ~((x >= X2) | (x + a <= F[:, 0]) | (y >= Y2) | (y + b <= F[:, 1])); q = F[hit]; x2, y2 = X2[hit], Y2[hit]
        N = np.concatenate([np.c_[q[:, 0], q[:, 1], x - q[:, 0], q[:, 3]], np.c_[np.full(len(q), x + a), q[:, 1], x2 - x - a, q[:, 3]], np.c_[q[:, 0], q[:, 1], q[:, 2], y - q[:, 1]], np.c_[q[:, 0], np.full(len(q), y + b), q[:, 2], y2 - y - b]]); N = N[(N[:, 2] > 1e-4) & (N[:, 3] > 1e-4)]
        if len(N): N = np.unique(N.round(9), axis=0)
        K = F[~hit]; A = np.r_[K, N]
        if len(N):  # drop new rectangles contained in any other
            c = (A[None, :, 0] <= N[:, None, 0] + e) & (A[None, :, 1] <= N[:, None, 1] + e) & (A[None, :, 0] + A[None, :, 2] >= N[:, None, 0] + N[:, None, 2] - e) & (A[None, :, 1] + A[None, :, 3] >= N[:, None, 1] + N[:, None, 3] - e); c[np.arange(len(N)), len(K) + np.arange(len(N))] = False; A = np.r_[K, N[~c.any(1)]]
        F = A[np.argsort(-A[:, 2] * A[:, 3])[:500]] if len(A) > 500 else A
    return out


def split_long(m, limit=.42, aspect=2.6):
    """Cut long thin UV islands (belts, straps) into shorter pieces so they do not dictate the texture scale."""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    m = m.copy(); f = m.f; n = len(m.v); e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]]]); k, l = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), directed=False); grp = np.zeros(len(f), int)
    for i in range(k):
        ix = l == i; d = np.ptp(m.uv[ix], 0); ax = int(np.argmax(d)); c = int(np.ceil(d[ax] / limit))
        if d[ax] > limit and d[ax] > aspect * d[1 - ax] and c > 1: fi = np.nonzero(ix[f[:, 0]])[0]; x = m.uv[f[fi]][..., ax].mean(1); grp[fi] = np.clip(((x - m.uv[ix, ax].min()) / d[ax] * c).astype(int), 0, c - 1)
    if not grp.any(): return m
    key = f * (grp.max() + 1) + grp[:, None]; u, inv = np.unique(key.ravel(), return_inverse=True); src = u // (grp.max() + 1); return M(m.v[src], inv.reshape(f.shape), m.uv[src], **{q: x[src] for q, x in m.a.items()})


def pack(parts, size, margin=3):
    """Scale every UV island to its real surface area times the part density and pack all islands of one texture set."""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    isl = []
    for p in parts:
        m = p.lo = split_long(p.lo); f = m.f; n = len(m.v); e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]]]); k, l = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), directed=False); t = m.uv[f]; q = m.v[f]; m.uv = m.uv.copy()
        a2 = np.abs((t[:, 1, 0] - t[:, 0, 0]) * (t[:, 2, 1] - t[:, 0, 1]) - (t[:, 1, 1] - t[:, 0, 1]) * (t[:, 2, 0] - t[:, 0, 0])); a3 = np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1); fl = l[f[:, 0]]; A2, A3 = np.bincount(fl, a2, k), np.bincount(fl, a3, k)
        for i in range(k):
            ix = np.nonzero(l == i)[0]; u = m.uv[ix] - m.uv[ix].mean(0); sc = np.sqrt(A3[i] / max(A2[i], 1e-12)) if A2[i] > 1e-12 else 0; best = None
            for an in (np.radians(np.arange(0, 90, 6)) if not getattr(p, 'keep_rot', False) else (0,)):  # tightest box
                c, s_ = np.cos(an), np.sin(an); r = u @ np.array([[c, -s_], [s_, c]]); d = r.max(0) - r.min(0)
                if best is None or d[0] * d[1] < best[0] * .97: best = (d[0] * d[1], r)
            r = best[1] * sc * p.uvs; r = r - r.min(0); isl.append((m, ix, r))
    sz = np.array([r.max(0) for _, _, r in isl]); lo_, hi_ = .05, 1 / np.sqrt((sz[:, 0] * sz[:, 1]).sum()); g = margin / size; best = None
    for _ in range(11):
        k = (lo_ + hi_) / 2; o = _maxrects(sz * k + 2 * g, 1., 1.)
        if o is None: hi_ = k
        else: lo_ = k; best = (k, o)
    k, o = best; used = 0
    for (m, ix, r), (x, y, rot) in zip(isl, o): q = r * k; q = np.stack([q[:, 1], sz[0, 1] * 0 + r[:, 0].max() * k - q[:, 0]], 1) if rot else q; m.uv[ix] = q + [x + g, y + g]
    for p in parts: t = p.lo.uv[p.lo.f]; used += np.abs((t[:, 1, 0] - t[:, 0, 0]) * (t[:, 2, 1] - t[:, 0, 1]) - (t[:, 1, 1] - t[:, 0, 1]) * (t[:, 2, 0] - t[:, 0, 0])).sum() / 2
    log(f'packed {len(isl)} islands, uv use {used * 100:.0f}%, {k * size:.0f} px/m')


def _img(name, size, data=True):
    im = bpy.data.images.new(name, size, size, alpha=True, float_buffer=True, is_data=data); return im


def _get(im):
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(im.size[1], im.size[0], 4)


def _target(ob, im):
    m = bpy.data.materials.get('lo_target') or bpy.data.materials.new('lo_target')
    try: m.use_nodes = True
    except Exception: pass
    t = m.node_tree; n = t.nodes.get('T') or t.nodes.new('ShaderNodeTexImage'); n.name = 'T'; n.image = im; t.nodes.active = n
    ob.data.materials.clear(); ob.data.materials.append(m); return m


def cycles(samples):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = False; sc.cycles.use_adaptive_sampling = False
    sc.render.threads_mode = 'FIXED'; sc.render.threads = 2; sc.cycles.max_bounces = 1; sc.cycles.diffuse_bounces = 1; sc.render.bake.margin = 6; sc.render.bake.margin_type = 'EXTEND'; return sc


def world_ao(sc, dist):
    w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = dist


def bake_set(parts, size, samples=4, ao_samples=48, others=(), ao_dist=.35, name='set'):
    """Bake one texture set. Returns dict of (h,w,c) float arrays and the packed low objects (in place)."""
    # --- vertex attributes on the highs
    hi = []
    for p in parts:
        h = p.hi
        if 'hem' not in h.a: h = p.hi = geo.hem(h)
        c = geo.curvature(h, p.wear_it); h.a['wear'] = np.clip(c * 3.2, 0, 1); h.a['cav0'] = np.clip(-c * 3.0, 0, 1); h.a['hgt'] = h.v[:, 1].copy(); h.a['tone'] = h.a.get('tone', np.full(len(h.v), p.tone))
    # one joined high mesh (Cycles re-syncs the scene per selected object), welded per part
    def hijoin(ps):
        V, F, UV, A, MI, FI, off = [], [], [], {k: [] for k in ('wear', 'cav0', 'hgt', 'tone', 'hem', 'hems', 'rest')}, [], [], 0; ml = []; extra = sorted({k for p in ps for k in p.hi.a} - set(A) - {'pu', 'pv', 'src'}); [A.setdefault(k, []) for k in extra]
        for p in ps:
            h = p.hi; w, first = geo.weld(h.v); n = len(first); V.append(h.v[first]); F.append(w[h.f] + off); UV.append(h.uv[h.f].reshape(-1, 2)); FI.append((off, n, w)); off += n
            for k in A: x = h.a[k][first] if k in h.a else (R.to_bl(h.v[first]) if k == 'rest' else np.full(n, geo.DEFAULT.get(k, 0.))); A[k].append(x)
            if p.mat.name not in ml: ml.append(p.mat.name)
            MI.append(np.full(len(h.f), ml.index(p.mat.name)))
        return blk.mesh_object('high', np.concatenate(V), np.concatenate(F), np.concatenate(UV), [bpy.data.materials[x] for x in ml], attrs={k: np.concatenate(x) for k, x in A.items()}, fmat=np.concatenate(MI)), FI
    ob, FI = hijoin(parts); oth = [geo.to_object(p.lo, 'oth', attrs=False) for p in others]; sc = cycles(12); world_ao(sc, .10); ca = ob.data.color_attributes.new('aoc', 'FLOAT_COLOR', 'POINT'); ob.data.color_attributes.active_color = ca
    bpy.ops.object.select_all(action='DESELECT'); sc.render.bake.use_selected_to_active = False; ob.select_set(True); bpy.context.view_layer.objects.active = ob; slots = list(ob.data.materials); pm = bpy.data.materials.get('aomat') or bpy.data.materials.new('aomat')
    for i in range(len(slots)): ob.data.materials[i] = pm
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS', use_clear=True)
    for i, x in enumerate(slots): ob.data.materials[i] = x
    log('ao baked')
    n = len(ob.data.vertices); c = np.empty(n * 4, np.float32); ob.data.color_attributes['aoc'].data.foreach_get('color', c); ao = c.reshape(-1, 4)[:, 0]; cv = np.empty(n, np.float32)
    for p, (o0, k, w) in zip(parts, FI): a = ao[o0:o0 + k]; q = geo.smooth_attr(p.hi, a[w], 2); q2 = np.zeros(k); q2[w] = np.clip((1 - q) * 1.25 * p.ao + p.hi.a['cav0'] * .8 - .10, 0, 1); cv[o0:o0 + k] = q2
    t = ob.data.attributes.new('cav', 'FLOAT', 'POINT'); t.data.foreach_set('value', cv); [geo.drop(o) for o in oth]; log('vertex AO done, high tris', sum(len(p.hi.f) for p in parts))
    co = np.empty(n * 3, np.float32); ob.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    for i, (o0, k, w) in enumerate(FI): co[o0:o0 + k, 0] += i * 5.
    ob.data.vertices.foreach_set('co', co.ravel()); ob.data.update(); obs = [ob]
    # --- pack lows, exploded copy for projection
    pack(parts, size); los = []
    for p in parts: p.lo_ob = geo.to_object(p.lo, 'lo_' + p.name, attrs=False); los.append(p.lo_ob)
    def joined(objs, nm, explode, ext=False):
        vs, fs, uvs, o0 = [], [], [], 0
        for i, (p, o) in enumerate(zip(parts, objs)):
            me = o.data; n = len(me.vertices); co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3).astype(float)
            if ext: no = np.empty(n * 3, np.float32); me.vertices.foreach_get('normal', no); co = co + no.reshape(-1, 3) * p.ext
            if explode: co = co + [i * 5., 0, 0]
            L = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', L); uv = np.empty(len(L) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); vs.append(co); fs.append(L.reshape(-1, 3) + o0); uvs.append(uv); o0 += n
        v = np.concatenate(vs); v = np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1); return blk.mesh_object(nm, v, np.concatenate(fs), np.concatenate(uvs))
    ex = joined(los, 'exlow', True); cage = joined(los, 'cage', True, True); inn = joined(los, 'inlow', False); cage.hide_render = True
    for o in los: o.hide_render = True
    inn.hide_render = True; out = {}; bpy.context.view_layer.update()
    sc = cycles(samples); b = sc.render.bake; b.target = 'IMAGE_TEXTURES'; b.use_selected_to_active = True; b.use_cage = True; b.cage_object = cage; b.max_ray_distance = .06; b.use_clear = True; b.normal_space = 'TANGENT'
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    ex.select_set(True); bpy.context.view_layer.objects.active = ex; has_emit = any(isinstance(mats.PASS[p.mat.name]['emit'], mats.S) or any(mats.PASS[p.mat.name]['emit']) for p in parts)
    for ps in ['color', 'rm'] + (['emit'] if has_emit else []) + ['normal']:
        im = _img(f'{name}_{ps}', size); _target(ex, im); mats.route('shaded' if ps == 'normal' else ps); bpy.ops.object.bake(type='NORMAL' if ps == 'normal' else 'EMIT'); a = _get(im); out[ps] = a[..., :3].copy(); out['hit'] = a[..., 3] > .5; bpy.data.images.remove(im); log('baked', ps)
    for o in obs + [ex, cage]: geo.drop(o)
    # --- in-place AO and position on the lows
    inn.hide_render = False; oth = [geo.to_object(p.lo, 'oth', attrs=False) for p in others]; sc = cycles(ao_samples); world_ao(sc, ao_dist); b.use_selected_to_active = False; b.use_cage = False; b.cage_object = None
    im = _img('ao', size // 2); _target(inn, im); bpy.ops.object.select_all(action='DESELECT'); inn.select_set(True); bpy.context.view_layer.objects.active = inn; bpy.ops.object.bake(type='AO'); ao = ndi.zoom(_get(im)[..., 0], 2, order=1, mode='nearest', grid_mode=True).copy(); bpy.data.images.remove(im)
    m = _target(inn, _img('pos', size)); t = m.node_tree; [t.nodes.remove(x) for x in list(t.nodes) if x.name != 'T']; g = t.nodes.new('ShaderNodeNewGeometry'); e = t.nodes.new('ShaderNodeEmission'); oo = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(g.outputs['Position'], e.inputs[0]); t.links.new(e.outputs[0], oo.inputs[0])
    sc.cycles.samples = 1; sc.render.bake.margin = 0; bpy.ops.object.bake(type='EMIT'); a = _get(t.nodes['T'].image); out['pos'] = np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1); out['mask'] = a[..., 3] > .5; bpy.data.images.remove(t.nodes['T'].image); bpy.data.materials.remove(m)
    ao = ndi.gaussian_filter(ao, 1.0); out['ao'] = ao; geo.drop(inn); [geo.drop(o) for o in oth]
    for o in los: o.hide_render = False
    log('baked AO/pos'); return out


def dilate(a, mask, it=8):
    i = ndi.distance_transform_edt(~mask, return_distances=False, return_indices=True); return a[i[0], i[1]]


def composite(b, focus, height, grade=(1., 1.), ao_col=(.42, .30, .26), light=.34):
    """Painterly pass: warm occlusion tint, value lift towards chest/head, slight cool falloff at the feet."""
    col = b['color']; pos = b['pos']; m = b['mask']; pos = dilate(pos, m); ao = dilate(b['ao'], m)[..., None]; y = pos[..., 1:2] / height
    a = np.clip(ao, 0, 1) ** 1.15; c = col * (np.array(ao_col) + (1 - np.array(ao_col)) * a)
    lift = 1 + light * (geo.sstep(.10, .92, y) - .45); d = np.linalg.norm((pos - focus) * [1, .8, 1], axis=-1, keepdims=True); lift = lift + .16 * geo.sstep(.55, .0, d)
    c = c * lift; cool = geo.sstep(.45, .0, y) * .16; lum = c @ np.array([.3, .59, .11]); c = c * (1 - cool) + (lum[..., None] * np.array([.86, 1.0, 1.08])) * cool
    n = np.clip(b['normal'], 0, 1); rm = b['rm']; orm = np.stack([np.clip(ao[..., 0], 0, 1) ** .9, np.clip(rm[..., 1], .05, 1), np.clip(rm[..., 2], 0, 1)], -1)
    return dict(color=np.clip(c * grade[0], 0, 1), normal=n, orm=orm, emit=b.get('emit'))


def lin2srgb(x): x = np.clip(x, 0, 1); return np.where(x <= .0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - .055)


def sharpen(a, k=.35): return np.clip(a + (a - ndi.gaussian_filter(a, (1.2, 1.2, 0))) * k, 0, 1)


def save_png(path, a):
    from PIL import Image
    Image.fromarray((np.clip(a, 0, 1)[::-1] * 255 + .5).astype(np.uint8)).save(path); return path


def material(name, tex, double=False, alpha=None, vcol=False):
    """glTF PBR material from saved image paths: dict(color, normal, orm, emit)."""
    m = bpy.data.materials.new(name)
    try: m.use_nodes = True
    except Exception: pass
    t = m.node_tree; p = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); L = t.links.new
    def im(k, data=True):
        n = t.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(tex[k], check_existing=True); n.image.name = f'{name}_{k}'; n.image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return n
    c = im('color', False); L(c.outputs[0], p.inputs['Base Color'])
    if alpha: r = t.nodes.new('ShaderNodeMath'); r.operation = 'GREATER_THAN'; r.inputs[1].default_value = alpha; L(c.outputs[1], r.inputs[0]); L(r.outputs[0], p.inputs['Alpha'])
    if 'normal' in tex: n = im('normal'); q = t.nodes.new('ShaderNodeNormalMap'); L(n.outputs[0], q.inputs['Color']); L(q.outputs[0], p.inputs['Normal'])
    if 'orm' in tex:
        o = im('orm'); s = t.nodes.new('ShaderNodeSeparateColor'); L(o.outputs[0], s.inputs[0]); L(s.outputs[1], p.inputs['Roughness']); L(s.outputs[2], p.inputs['Metallic'])
        gn = 'glTF Material Output'; g = bpy.data.node_groups.get(gn)
        if not g: g = bpy.data.node_groups.new(gn, 'ShaderNodeTree'); g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
        x = t.nodes.new('ShaderNodeGroup'); x.node_tree = g; L(s.outputs[0], x.inputs['Occlusion'])
    if tex.get('emit'): e = im('emit', False); L(e.outputs[0], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = 1.0
    m.use_backface_culling = not double; return m


def finish(build, path, bones, sets, W, focus, height, hair=(), quality=dict(color=88, normal=88, orm=80, emit=85), flat=False):
    """sets: {set name: (size, extra kwargs)}; W(points)->(n, nb) default weights; hair: [(M with uv and col attr, weights array, material)]"""
    names = [b[0] for b in bones]; arm = R.make_armature(bones); arm.name = build.name + '_rig'; objs = [arm]; tex_all = {}
    for sn, kw in sets.items():
        ps = [p for p in build.parts if p.set == sn]
        if not ps: continue
        size = kw.get('size', 2048); others = [p for p in build.parts if p.set != sn]
        if flat:  # quick shape preview without textures
            for p in ps:
                o = geo.to_object(p.lo, p.name, attrs=False); mt = bpy.data.materials.get('flat_' + p.mat.name)
                if not mt:
                    mt = bpy.data.materials.new('flat_' + p.mat.name); pr = next(n for n in mt.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); q = FLAT.get(p.mat.name.split('.')[0], ((.35, .3, .25), .6, 0)); pr.inputs['Base Color'].default_value = tuple(q[0]) + (1,); pr.inputs['Roughness'].default_value = q[1]; pr.inputs['Metallic'].default_value = q[2]
                    mt.use_backface_culling = True
                o.data.materials.append(mt); blk.skin(o, arm, part_weights(p, W, names)[geo.weld(p.lo.v)[1]], names); objs.append(o)
            continue
        b = bake_set(ps, size, others=others, name=f'{build.name}_{sn}', samples=kw.get('samples', 4), ao_samples=kw.get('ao', 32)); c = composite(b, np.asarray(focus), height, **kw.get('grade', {}))
        d = f'{WORK}/tex'; os.makedirs(d, exist_ok=True); tex = {}; msk = b['mask']
        for k in ('color', 'normal', 'orm', 'emit'):
            if c.get(k) is None: continue
            a = c[k]; a = lin2srgb(a) if k in ('color', 'emit') else a; a = sharpen(a) if k == 'color' else a; tex[k] = save_png(f'{d}/{build.name}_{sn}_{k}.png', dilate(a, msk) if k != 'normal' else a)
        mt = material(f'{build.name}_{sn}', tex, double=kw.get('double', False)); lob = [p.lo_ob for p in ps]; wl = []
        for p, o in zip(ps, lob): w, first = geo.weld(p.lo.v); pw = part_weights(p, W, names); wl.append(pw[first])
        bpy.ops.object.select_all(action='DESELECT')
        for o in lob: o.data.materials.clear(); o.data.materials.append(mt); o.select_set(True)
        bpy.context.view_layer.objects.active = lob[0]; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = f'{build.name}_{sn}'; blk.skin(o, arm, np.concatenate(wl), names); objs.append(o)
    for i, (m, w, mt, nm) in enumerate(hair):
        o = geo.to_object(m, f'{build.name}_{nm}', attrs=False, welded=False); o.data.materials.append(mt)
        if 'col' in m.a: ca = o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.concatenate([m.a['col'], np.ones((len(m.v), 1))], 1).astype(np.float32).ravel()); o.data.color_attributes.active_color = ca
        if 'nor' in m.a: nb = R.to_bl(m.a['nor']); o.data.normals_split_custom_set_from_vertices(nb.tolist())
        blk.skin(o, arm, w, names); objs.append(o)
    blk.export(path, objs, 'PNG'); 
    if not flat: webp(path, quality)
    tr = sum(len(o.data.polygons) * (1 if o.data.polygons and len(o.data.polygons[0].vertices) == 3 else 2) for o in objs if o.type == 'MESH'); log(f'{path}: {tr} tris, {os.path.getsize(path) / 1e6:.2f} MB')
    return objs


FLAT = {}


def part_weights(p, W, names):
    if isinstance(p.w, str): w = np.zeros((len(p.lo.v), len(names))); w[:, names.index(p.w)] = 1; return w
    if callable(p.w): return p.w(p.lo.v)
    if p.w is not None: return p.w
    return W(p.lo.v)


def webp(path, quality):
    """Re-encode embedded PNGs as WebP (per-map quality) and rewrite the GLB."""
    from PIL import Image
    d = open(path, 'rb').read(); n = struct.unpack_from('<I', d, 12)[0]; j = json.loads(d[20:20 + n]); b = d[28 + n:]; vs = j['bufferViews']; blobs = [b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in vs]
    for im in j.get('images', []):
        if im.get('mimeType') == 'image/webp': continue
        k = im['name'].rsplit('_', 1)[-1]; q = quality.get(k, 88); a = Image.open(io.BytesIO(blobs[im['bufferView']])); a = a.convert('RGBA' if k == 'color' and a.mode == 'RGBA' and a.getextrema()[3][0] < 255 else 'RGB'); f = io.BytesIO(); a.save(f, 'WEBP', quality=q, method=6, exact=False); blobs[im['bufferView']] = f.getvalue(); im['mimeType'] = 'image/webp'
    for t in j.get('textures', []):
        if 'source' in t: t['extensions'] = {'EXT_texture_webp': {'source': t.pop('source')}}
    if j.get('textures'):
        for k in ('extensionsUsed', 'extensionsRequired'): j[k] = sorted(set(j.get(k, [])) | {'EXT_texture_webp'})
    o = 0; out = []
    for v, x in zip(vs, blobs): v['byteOffset'] = o; v['byteLength'] = len(x); x = x + b'\0' * (-len(x) % 4); out.append(x); o += len(x)
    j['buffers'] = [{'byteLength': o}]; B = b''.join(out); J = json.dumps(j, separators=(',', ':')).encode(); J += b' ' * (-len(J) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(J) + len(B)) + struct.pack('<I4s', len(J), b'JSON') + J + struct.pack('<I4s', len(B), b'BIN\0') + B)
