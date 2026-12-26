"""Shared build for the four-legged companions: charts, hard parts, assembly and export."""
import os
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from sculpt import *
from pipeline import *
from coat import *
import meshops
import glbio

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
OUT = os.path.join(ROOT, 'public/assets/chars')


def face_adj(f):
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1)
    fi = np.tile(np.arange(len(f)), 3)
    o = np.lexsort((e[:, 1], e[:, 0]))
    e, fi = e[o], fi[o]
    m = (e[1:] == e[:-1]).all(1)
    return np.stack([fi[:-1][m], fi[1:][m]], 1)


def clean_labels(lab, f, small=14, it=3):
    A = face_adj(f)
    n = len(f)
    lab = lab.copy()
    for _ in range(it):  # majority of three neighbours
        nb = coo_matrix((np.ones(len(A) * 2), (np.r_[A[:, 0], A[:, 1]], np.r_[lab[A[:, 1]], lab[A[:, 0]]])), shape=(n, lab.max() + 1)).toarray()
        mx = nb.argmax(1)
        lab = np.where(nb.max(1) >= 2, mx, lab)
    for _ in range(6):
        same = lab[A[:, 0]] == lab[A[:, 1]]
        k, c = connected_components(coo_matrix((np.ones(same.sum()), (A[same, 0], A[same, 1])), shape=(n, n)), directed=False)
        sz = np.bincount(c)
        bad = sz[c] < small
        if not bad.any():
            break
        for q in np.unique(c[bad]):
            fs = c == q
            e = A[(fs[A[:, 0]] != fs[A[:, 1]])]
            o = np.where(fs[e[:, 0]], lab[e[:, 1]], lab[e[:, 0]])
            if len(o):
                lab[fs] = np.bincount(o).argmax()
    return lab


def polyline_angle(P, line, ref):
    """Angle around a polyline measured from direction `ref` (projected), and arc position."""
    L = np.asarray(line, float)
    best, ang, pos = np.full(len(P), 1e9), np.zeros(len(P)), np.zeros(len(P))
    s = 0
    for i in range(len(L) - 1):
        d = L[i + 1] - L[i]
        ln = np.linalg.norm(d)
        d = d / ln
        t = np.clip((P - L[i]) @ d, 0, ln)
        q = P - L[i] - t[:, None] * d
        r = (q ** 2).sum(1)
        u = np.asarray(ref, float) - d * (np.asarray(ref, float) @ d)
        u = u / np.linalg.norm(u)
        w = np.cross(d, u)
        a = np.arctan2(q @ w, q @ u)
        m = r < best
        best[m], ang[m], pos[m] = r[m], a[m], s + t[m]
        s += ln
    return ang, pos


def quad_charts(v, f, M, sk, sc, head):
    fc = v[f].mean(1)
    fn = normalize(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]))
    own = M[f].sum(1).argmax(1)
    nm = np.array(sk.names)[own]
    g = {}
    for b in sk.names:
        s = 1 if b.endswith('_r') else 0
        b0 = b[:-2]
        g[b] = 1 if b in ('head', 'jaw') or b0 == 'eye' else 10 if b.startswith('tail') else 5 + s if b0 == 'ear' else \
            20 + s if b0 in ('humerus', 'radius', 'carpus', 'paw_f') else 22 + s if b0 in ('femur', 'tibia', 'tarsus', 'paw_h') else 0
    lab = np.array([g[n] for n in nm])
    foot = np.array([n[:3] in ('paw', 'car', 'tar') for n in nm])
    m = sc.tag_dist(fc, 'mouth', 'cut') < 0.0016
    lab[m] = np.where(nm[m] == 'jaw', 3, 2)
    e = (sc.tag_dist(fc, 'ear', 'cut') < 0.0014)
    lab[e] = np.where(fc[e, 0] > 0, 7, 8)
    lab = clean_labels(lab, f)
    # soles are cut after cleaning so toes keep a crisp border
    leg = lab >= 20
    sole = leg & foot & (fn[:, 1] < -0.45) & (fc[:, 1] < 0.022)
    lab[sole] = lab[sole] + 10
    lab = clean_labels(lab, f, 6, 1)
    # slit angles
    p = {n: sk.pos[i] for i, n in enumerate(sk.names)}
    cut = np.zeros(len(f))
    hv = head.dir((0, 0, 1))
    trunk = [p['hips'] + [0, 0, -0.3], p['hips'], p['spine1'], p['spine2'], p['chest'], p['neck1'], p['neck2'], p['head'], p['head'] + hv * 0.4]
    a, _ = polyline_angle(fc, trunk, (0, 1, -0.02))
    for c in (0, 1):
        cut[lab == c] = a[lab == c]
    a, _ = polyline_angle(fc, [p['hips']] + [p[f'tail{i}'] for i in range(1, 7)] + [2 * p['tail6'] - p['tail5']], (0, 0.7, -0.7))
    cut[lab == 10] = a[lab == 10]
    for s, sx, k in (('_l', 1, 0), ('_r', -1, 1)):
        for base, bones in ((20, ('humerus', 'radius', 'carpus', 'paw_f')), (22, ('femur', 'tibia', 'tarsus', 'paw_h'))):
            ln = [p[b + s] for b in bones]
            ln.append(ln[-1] + np.array([0, -0.02, 0.05]))
            a, _ = polyline_angle(fc, ln, (sx, 0, 0))
            m = lab == base + k
            cut[m] = a[m]
    return lab, cut


DENS = {0: 1.0, 1: 1.75, 2: 0.7, 3: 0.7, 5: 1.2, 6: 1.2, 7: 1.0, 8: 1.0, 10: 0.85, 20: 1.1, 21: 1.1, 22: 1.05, 23: 1.05, 30: 0.8, 31: 0.8, 32: 0.8, 33: 0.8}


def claw_parts(claws, sk, length=0.017, r=0.0045, curve=0.55, seg=6, rings=4, names=None, squash=0.7):
    out = []
    for bone, (p, d) in claws:
        L = length if np.isscalar(length) else length[bone]
        for s, sx in (('_l', 1), ('_r', -1)):
            t = np.linspace(-0.25, 1, rings)
            up = np.array([0, 1.0, 0])
            pts = np.array([p + d * L * q + up * (0.22 * curve * L * (1 - (2 * max(q, 0) - 0.8) ** 2)) - up * curve * L * max(q, 0) ** 2 * 0.55 for q in t])
            rad = r * np.sqrt(np.clip(1.02 - np.clip(t, 0, 1) ** 1.6, 0.012, 1))
            pts[:, 0] *= sx
            v, f, pc = tube(pts, rad, seg, squash=squash, cap=False)
            q = Part('claw', v, f, 'claw', pc=pc, authored=True, density=1.0)
            q.length = L * 1.25
            out.append(assign(q, sk, {bone[:-2] + s: 1.0}))
    return out


def tooth_parts(specs, frame, bone, sk, seg=5):
    """specs: (x, y, z, direction, length, radius) in the frame, mirrored."""
    out = []
    for x, y, z, d, L, r in specs:
        for sx in ((1, -1) if x > 1e-4 else (1,)):
            p, d_ = np.array([x * sx, y, z]), unit(np.array([d[0] * sx, d[1], d[2]]))
            back = np.array([0, 0, -1.0])
            pts = np.array([p - d_ * L * 0.2, p + d_ * L * 0.45, p + d_ * L * 0.8 + back * L * 0.06, p + d_ * L + back * L * 0.14])
            v, f, pc = tube(frame.to_world(pts), [r, r * 0.8, r * 0.42, r * 0.05], seg, squash=0.75, cap=False)
            q = Part('tooth', v, f, 'tooth', pc=pc, authored=True, density=0.6)
            q.length = L * 1.2
            out.append(assign(q, sk, {bone: 1.0}))
    return out


def merge(parts, name):
    """Join parts sharing a painter so charts stay manageable (keeps per-part painter coords)."""
    return parts


def whisker_parts(mod, fld, sk):
    """Fine tapered vibrissae in three rows on each whisker pad."""
    w = getattr(mod, 'WHISKERS', None)
    if not w:
        return []
    out, r = [], np.random.default_rng(9)
    for row in range(3):
        for i in range(4 if row else 3):
            p = np.array([w['x'], w['y'] - w['dy'] * row, w['z'] - w['dz'] * (i + 0.4 * row)])
            L = w['length'] * (0.62 + 0.38 * np.sin(np.pi * (0.25 + 0.22 * i))) * r.uniform(0.9, 1.1)
            for sx in (1, -1):
                q = fld.project(mod.HEAD.to_world(np.array([p * [sx, 1, 1]])).astype(F), 12, 0.02)[0].astype(float)
                d = unit(np.array([1.0 * sx, 0.16 - 0.16 * row + r.normal(0, 0.05), 0.10 - 0.22 * i]))
                d = mod.HEAD.R @ d
                t = np.array([-0.03, 0.3, 0.65, 1.0])
                pts = q + d * L * t[:, None] + np.array([0, -0.20, -0.16]) * L * (t ** 2)[:, None]
                v, f, pc = tube(pts, w['r'] * np.array([1, 0.8, 0.5, 0.12]), 3, cap=False)
                out.append(assign(Part('whisker', v, f, 'whisker', pc=pc, authored=True, density=0.25, mat='whisker'), sk, {'head': 1.0}))
    return out


def lid_parts(mod, sk):
    """Hidden eyelid shells: a band of sphere tucked under the brow, swung over the eye by lid_l / lid_r."""
    out = []
    fr, R, _ = mod.eyes()[0]
    nu, ne = 7, 6
    u, e = np.meshgrid(np.radians(np.linspace(-68, 68, nu)), np.radians(np.linspace(54, 150, ne)))
    d = np.stack([np.sin(u), np.cos(u) * np.sin(e), np.cos(u) * np.cos(e)], -1).reshape(-1, 3)
    i = np.arange(nu * ne).reshape(ne, nu)
    a, b, c, q = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
    f = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, q], 1)])
    uv = np.stack([u, e], -1).reshape(-1, 2) * R
    v = fr.to_world(d * R * 1.075)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    if (fn * (v[f].mean(1) - fr.t)).sum() < 0:
        f = f[:, ::-1]
    for s, sx in (('_l', 1), ('_r', -1)):
        g = f if sx > 0 else f[:, ::-1]
        out.append(assign(Part('lid', v * [sx, 1, 1], g, 'lid', pc=uv[g], authored=True, density=1.0), sk, {'lid' + s: 1.0}))
    return out


def build(mod, size=2048, h=0.0024, hh=0.0012, tris=13000, out=None, clay=False, q_tex=(86, 84, 84)):
    ef = mod.eyes()[0][0]
    sk = glbio.Skeleton([*mod.SKEL, ('lid_x', 'head', tuple(ef.t))])
    if hasattr(mod, 'JAW_OPEN'):
        sk.rest['jaw'] = glbio.quat_x(-mod.JAW_OPEN - getattr(mod, 'JAW_PRESS', 1.0))
    sc, claws = mod.sculpt()
    adds = [p for k, p, _ in sc.ops if k == 'add']
    lo, hi = np.min([p.bbox()[0] for p in adds], 0) - 0.02, np.max([p.bbox()[1] for p in adds], 0) + 0.02
    c = mod.HEAD.to_world(mod.HEAD_BOX[0])
    hb = (np.maximum(lo, c - mod.HEAD_BOX[1]), np.minimum(hi, c + mod.HEAD_BOX[1]))
    fld, hv, hf = highres(sc, (lo, hi), h, hb, hh)
    log('highres', len(hf))
    hn = fld.normal(hv)
    # coarse attribute pass on the dense mesh for lock scattering and relief
    _, _, fur, comb, _ = skin_weights(sc, sk, hv, hf, smooth=0)
    fur = smooth_attr(fur, hf, 6)
    ctx = dict(mod=mod, field=fld, sc=sc, lock_len=mod.lock_len)
    ctx.update(getattr(mod, 'COAT', {}))
    fur, comb = mod.groom(hv, hn, fur, comb, ctx)
    L = mod.lock_len(fur)
    ok = fur > 0.02
    ctx['locks'] = Locks(hv[ok], hn[ok], comb[ok], L[ok], seed=5)
    ctx['locks2'] = Locks(hv[ok], hn[ok], comb[ok], L[ok] * 0.45, seed=6)
    D = normalize(comb - hn * dot(comb, hn)[:, None])
    relief = ctx['locks'](hv, D, L)[:, 0]
    rel = np.clip(L * 0.12, 0, 0.007) * smoothstep(0.05, 0.2, fur) * smoothstep(0.0, 0.01, sc.tag_dist(hv, 'earback'))
    rv = hv + hn * (relief * rel)[:, None]
    dens = mod.density(hv) if hasattr(mod, 'density') else None
    v, f = meshops.decimate(rv, hf, tris, dens)
    log('decimated', len(f))
    J, W, fur, comb, M = skin_weights(sc, sk, v, f, smooth=3)
    n = mesh_normals(v, f)
    fur, comb = mod.groom(v, n, smooth_attr(fur, f, 1), comb, ctx)
    lab, cut = quad_charts(v, f, M, sk, sc, mod.HEAD)
    body = Part('coat', v, f, 'coat', chart=lab, cut=cut, density={**DENS, **getattr(mod, 'DENS', {})}, J=J, Wt=W, fur=fur, comb=comb, mat='coat', field=fld)
    parts = [body] + mod.gear(ctx, sk, body, claws) + whisker_parts(mod, fld, sk) + lid_parts(mod, sk)
    export(mod, parts, sk, ctx, size, out, q_tex)


def mirrored(parts, uv, sk):
    """Expand prototypes: parts with `src` reuse its texture, parts with `mirror` get a right-hand twin."""
    at, off, own = {}, 0, []
    for p in parts:
        if getattr(p, 'src', None) is None:
            at[id(p)] = uv[off:off + len(p.f)]
            off += len(p.f)
    out, U = [], []
    swap = np.array([sk.names.index(n[:-2] + '_r') if n.endswith('_l') else sk.names.index(n[:-2] + '_l') if n.endswith('_r') else i for i, n in enumerate(sk.names)], np.uint8)
    for p in parts:
        u = at[id(p.src if getattr(p, 'src', None) is not None else p)]
        out.append(p)
        U.append(u)
        if getattr(p, 'mirror', False):
            q = Part(p.name, p.v * [-1, 1, 1], p.f[:, ::-1], p.painter, mat=p.mat, J=np.where(p.W > 0, swap[p.J], 0).astype(np.uint8), Wt=p.W, fur=p.fur, comb=None if p.comb is None else p.comb * [-1, 1, 1])
            out.append(q)
            U.append(u[:, ::-1])
    return out, np.concatenate(U)


def export(mod, parts, sk, ctx, size, out, q_tex, extra=None, double_gear=False):
    # one atlas
    full, parts = parts, [p for p in parts if getattr(p, 'src', None) is None]
    off, foff = 0, 0
    V, FF, ch, cu, pin, sc_ = [], [], [], [], {}, {}
    for i, p in enumerate(parts):
        V.append(p.v)
        FF.append(p.f + off)
        ch.append(p.chart + i * 100)
        cu.append(p.cut)
        off += len(p.v)
        if p.authored:
            for c in np.unique(p.chart):
                pin[i * 100 + int(c)] = p.pc[p.chart == c]
        for c in np.unique(p.chart):
            sc_[i * 100 + int(c)] = p.density.get(int(c), 1.0) if isinstance(p.density, dict) else p.density
    uv, isl = meshops.unwrap(np.concatenate(V), np.concatenate(FF), np.concatenate(ch), np.concatenate(cu), sc_, pin)
    log('unwrapped', isl.max() + 1, 'islands')
    base, nrm, orm = bake(parts, uv, size, mod.PAINT, ctx)
    if hasattr(mod, 'warp'):  # late proportion changes: textures and tags stay in sculpt space
        for p in parts:
            p.v = mod.warp(p.v).astype(F)
            p.n = mesh_normals(p.v, p.f)
    parts, uv = mirrored(full, uv, sk)
    from PIL import Image
    orm = np.asarray(Image.fromarray(orm).resize((size // 2, size // 2), Image.LANCZOS))
    g = glbio.Glb()
    n = mod.NAME
    tb, s1 = g.texture(base, n + '_base', q_tex[0])
    tn, s2 = g.texture(nrm, n + '_nrm', q_tex[1])
    to, s3 = g.texture(orm, n + '_orm', q_tex[2])
    img, em = mod.eye_images()
    te, _ = g.texture(img, n + '_eye', 92)
    tg = g.texture(em, n + '_eyeglow', 90)[0] if em is not None else None
    mats = dict(coat=g.material(n + '_coat', tb, tn, to, specular=getattr(mod, 'SPECULAR', None)), gear=g.material(n + '_gear', tb, tn, to, double=double_gear),
                eye=g.material(n + '_eye', te, rough=0.07, emap=tg, emissive=(1, 1, 1) if tg is not None else None))
    if any(p.mat == 'whisker' for p in parts):  # own material: the renderer fades hairs thinner than a pixel
        mats['whisker'] = g.material(n + '_whisker', tb, rough=0.6)
    if any(p.mat == 'feather' for p in parts):
        mats['feather'] = g.material(n + '_feather', tb, tn, to, double=True, specular=getattr(mod, 'SPECULAR', None))
    for m, (c, e) in getattr(mod, 'EMISSIVE', {}).items():
        mats[m] = g.material(n + '_' + m, color=(*c, 1), rough=0.4, emissive=e)
    base_n = sk.write(g)
    g.j['scenes'][0]['nodes'].append(base_n)
    tot = {}
    buf = assemble(parts, uv)
    ev, en, eu, ef, eJ = [], [], [], [], []
    k = 0
    for fr, R, bone in mod.eyes():
        for s, sx in (('_l', 1), ('_r', -1)):
            a, b, u, fc = eyeball(fr, R, sx)
            ev.append(a), en.append(b), eu.append(u), ef.append(fc + k)
            eJ.append(np.full(len(a), sk.index(bone + s)))
            k += len(a)
    ej = np.zeros((k, 4), np.uint8)
    ej[:, 0] = np.concatenate(eJ)
    ew = np.zeros((k, 4), F)
    ew[:, 0] = 1
    buf['eye'] = dict(v=np.concatenate(ev), n=np.concatenate(en), uv=np.concatenate(eu), J=ej, W=ew, f=np.concatenate(ef))
    for m, o in buf.items():
        at = {'POSITION': (o['v'].astype(F), False), 'NORMAL': (o['n'].astype(F), False), 'TEXCOORD_0': (o['uv'].astype(F), False),
              'JOINTS_0': (o['J'], False), 'WEIGHTS_0': (quant_weights(o['W']), True)}
        if m == 'coat' and getattr(mod, 'FUR', True):
            at['_FUR'] = (np.clip(o['fur'], 0, 1).astype(F), False)
            at['_COMB'] = (o['comb'].astype(F), False)
        g.j['scenes'][0]['nodes'].append(g.node(name=f'{n}_{m}', mesh=g.mesh(f'{n}_{m}', [g.prim(o['f'], at, mats[m])]), skin=0))
        tot[m] = len(o['f'])
    path = out or f'{OUT}/{n}.glb'
    sz = g.save(path)
    log('saved', path, round(sz / 1e6, 2), 'MB  tex', s1 // 1000, s2 // 1000, s3 // 1000, 'kB  tris', tot, sum(tot.values()))
    if os.environ.get('COMP_DUMP'):
        from PIL import Image
        for q, im in (('base', base), ('nrm', nrm), ('orm', orm)):
            Image.fromarray(im).save(f"{os.environ['COMP_DUMP']}/{n}_{q}.png")
