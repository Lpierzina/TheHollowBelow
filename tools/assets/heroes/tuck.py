"""Second fitting of a finished character: nothing that hangs under a cape may show through it.

    python tools/assets/heroes/tuck.py nyra kael          # works on public/assets/chars/<name>.glb in place

Belt pouches that sit entirely behind the cape are taken off (nobody ever sees them, and they are what pokes through), and the cape is
let out where belt, skirts or legs still touch it. Skin weights stay. Run it once on a
freshly built character; run.py does that.
"""
import sys, os, io, json, struct
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from glb import Glb
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets/chars')
# height below which the cape has to clear everything, and the box (x, y, z ranges) whose loose pieces come off
FIT = {'nyra': dict(top=1.16, off=((-.16, .13), (.97, 1.08), (-.16, -.075))), 'kael': dict(top=1.20, off=((.02, .15), (1.05, 1.18), (-.16, -.075)))}
NA, DY, GAP = 120, .012, .010  # directions around the body, height of a row, clearance in metres


def rows(P): return ((np.arctan2(P[:, 0], -(P[:, 2] + .02)) / (2 * np.pi) + .5) * NA) % NA, P[:, 1] / DY, np.hypot(P[:, 0], P[:, 2] + .02)


def fit(name):
    path = f'{OUT}/{name}.glb'; g = Glb(path); o = FIT[name]
    pr = next(p for m in g.j['meshes'] for p in m['primitives'] if g.j['materials'][p['material']]['name'] == name + '_body'); A = pr['attributes']
    P, N, J, W, I = g.acc(A['POSITION']), g.acc(A['NORMAL']), g.acc(A['JOINTS_0']).astype(int), g.acc(A['WEIGHTS_0']), g.acc(pr['indices']).reshape(-1, 3).astype(int); W = W / W.sum(1, keepdims=True)
    names = [g.nodes[i]['name'] for i in g.j['skins'][0]['joints']]; wt = lambda pre: (W * np.array([n.startswith(pre) for n in names])[J]).sum(1); cape = wt('cloak') > .02; hips = wt('hips') > .5
    _, inv = np.unique(np.round(P, 5), axis=0, return_inverse=True); inv = inv.ravel(); n = inv.max() + 1; e = np.r_[I[:, [0, 1]], I[:, [1, 2]]]; k, lab = connected_components(coo_matrix((np.ones(len(e)), (inv[e[:, 0]], inv[e[:, 1]])), shape=(n, n)), directed=False); lab = lab[inv]
    # the cape is every piece that hangs on its chains, including its yoke, which is fixed to the shoulders
    sheet = np.isin(lab, np.unique(lab[wt('cloak') > .5])); drop = np.zeros(len(P), bool)
    for L in np.unique(lab[hips & ~sheet]):
        m = lab == L; v = P[m]
        if all(v[:, a].min() >= lo and v[:, a].max() <= hi for a, (lo, hi) in enumerate(o['off'])): drop |= m
    keep = ~drop[I].any(1); print(name, 'pieces taken off:', len(np.unique(lab[drop])), 'triangles', int((~keep).sum()))
    a, y, r = rows(P); H = int(np.ceil(1.9 / DY)); body = ~sheet & ~drop & (P[:, 1] < o['top']); side = np.abs(P[:, 0]) > .205  # scabbards hang outside the cape at the hips
    hull = np.zeros((H, NA)); used = body & ~(side & hips)
    T = I[used[I].all(1) & keep]  # triangles are sampled, so that large ones count between their corners too
    for u, v in [(i / 6, j / 6) for i in range(7) for j in range(7 - i)]: q = P[T[:, 0]] * (1 - u - v) + P[T[:, 1]] * u + P[T[:, 2]] * v; aa, yy, rr = rows(q); np.maximum.at(hull, (np.clip(yy.astype(int), 0, H - 1), aa.astype(int) % NA), rr)
    hull = ndimage.maximum_filter(hull, (3, 3), mode=('nearest', 'wrap')); inner = np.full((H, NA), np.inf); C = I[sheet[I].all(1)]
    for u, v in [(i / 4, j / 4) for i in range(5) for j in range(5 - i)]: q = P[C[:, 0]] * (1 - u - v) + P[C[:, 1]] * u + P[C[:, 2]] * v; aa, yy, rr = rows(q); np.minimum.at(inner, (np.clip(yy.astype(int), 0, H - 1), aa.astype(int) % NA), rr)
    need = np.where(np.isfinite(inner) & (hull > 0), np.maximum(0, hull + GAP - inner), 0); need[need > .09] = 0; print('  cape has to give', np.round(need.max(), 3), 'm at most, over', int((need > 0).sum()), 'of', int(np.isfinite(inner).sum()), 'cells')
    push = ndimage.maximum_filter(need, (5, 5), mode=('nearest', 'wrap')); push = np.maximum(ndimage.gaussian_filter(push, (2.2, 2.2), mode=('nearest', 'wrap')), need); push = ndimage.gaussian_filter(push, .8, mode=('nearest', 'wrap'))
    s = ndimage.map_coordinates(np.c_[push, push[:, :1]], [np.clip(y - .5, 0, H - 1), (a - .5) % NA], order=1) * sheet; d = np.c_[P[:, 0], P[:, 2] + .02] / np.maximum(r, 1e-6)[:, None]; Q = P.copy(); Q[:, 0] += d[:, 0] * s; Q[:, 2] += d[:, 1] * s
    # normals of the cape again, smooth across seams of equal position, kept where nothing moved
    fn = np.cross(Q[C[:, 1]] - Q[C[:, 0]], Q[C[:, 2]] - Q[C[:, 0]]); f0 = np.cross(P[C[:, 1]] - P[C[:, 0]], P[C[:, 2]] - P[C[:, 0]]); acc, ac0 = np.zeros((n, 3)), np.zeros((n, 3))
    for c in range(3): np.add.at(acc, inv[C[:, c]], fn); np.add.at(ac0, inv[C[:, c]], f0)
    nrm = lambda v: v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-9); M = np.where((s > 1e-4)[:, None], nrm(N + nrm(acc)[inv] - nrm(ac0)[inv]), N)
    views = blobs(g); idx = g.j['accessors'][pr['indices']]; pa = g.j['accessors'][A['POSITION']]; Q, M, K = Q.astype('<f4'), M.astype('<f4'), I[keep].reshape(-1).astype({5123: '<u2', 5125: '<u4'}[idx['componentType']])
    put(g, views, A['POSITION'], Q); put(g, views, A['NORMAL'], M); pa['min'], pa['max'] = Q.min(0).tolist(), Q.max(0).tolist(); put(g, views, pr['indices'], K[:, None]); idx['count'] = K.size
    unstain(g, views, name + '_body', g.acc(A['TEXCOORD_0']), C); write(path, g, views); print('  largest shift', np.round(s.max(), 3), 'm')


def resize(path, k):
    """Bring a finished character to another height: positions, bones and bind poses alike."""
    g = Glb(path); views = blobs(g); seen = set()
    for m in g.j['meshes']:
        for p in m['primitives']:
            i = p['attributes']['POSITION']
            if i in seen: continue
            seen.add(i); P = (g.acc(i) * k).astype('<f4'); put(g, views, i, P); g.j['accessors'][i]['min'], g.j['accessors'][i]['max'] = P.min(0).tolist(), P.max(0).tolist()
    for s in g.j['skins']:
        i = s['inverseBindMatrices']
        if i in seen: continue
        seen.add(i); B = g.acc(i).copy(); B[:, 12:15] *= k; put(g, views, i, B.astype('<f4'))
    for n in g.nodes:
        if 'translation' in n: n['translation'] = [x * k for x in n['translation']]
    write(path, g, views); print('resized by', k)


def blobs(g): return [bytearray(g.b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]) for v in g.j['bufferViews']]


def put(g, views, i, arr):
    c = g.j['accessors'][i]; assert g.j['bufferViews'][c['bufferView']].get('byteStride', arr.itemsize * arr.shape[1]) == arr.itemsize * arr.shape[1], 'interleaved'; at = c.get('byteOffset', 0); views[c['bufferView']][at:at + arr.nbytes] = arr.tobytes()


def write(path, g, views):
    at = 0; raw = bytearray()
    for v, b in zip(g.j['bufferViews'], views): v['byteOffset'] = at; v['byteLength'] = len(b); raw += b + b'\0' * (-len(b) % 4); at = len(raw)
    g.j['buffers'][0]['byteLength'] = len(raw); js = json.dumps(g.j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    open(path, 'wb').write(b'glTF' + struct.pack('<II', 2, 28 + len(js) + len(raw)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(raw)) + b'BIN\0' + bytes(raw))


AO_COL = np.array((.42, .30, .26))  # the tint bake.composite gives to occluded cloth


def unstain(g, views, mat, uv, C, floor=.42, cape=.80):
    """Contact shadows were baked where things touched in the neutral pose. On a cape that moves they read as black stains, so its occlusion
    is almost lifted, everything else keeps at least some light, and the tint that came with the darkness is taken back out of the colour."""
    m = next(x for x in g.j['materials'] if x['name'] == mat); src = lambda t: g.j['textures'][t['index']]['extensions']['EXT_texture_webp']['source']; io_, ic = src(m['occlusionTexture']), src(m['pbrMetallicRoughness']['baseColorTexture'])
    get = lambda i: np.asarray(Image.open(io.BytesIO(bytes(views[g.j['images'][i]['bufferView']]))).convert('RGB')).astype(float) / 255; orm, col = get(io_), get(ic); h, w = orm.shape[:2]
    mask = Image.new('L', (w, h)); dr = ImageDraw.Draw(mask)
    if C is not None: [dr.polygon([(uv[k, 0] * w, uv[k, 1] * h) for k in t], fill=255) for t in C]
    f = ndimage.maximum_filter(np.asarray(mask), 9) / 255.; f = ndimage.gaussian_filter(f, 2) * (cape - floor) + floor; ao = orm[..., 0]; new = f + (1 - f) * ao
    k = lambda a: AO_COL + (1 - AO_COL) * (np.clip(a, 0, 1) ** (1.15 / .9))[..., None]; lin = np.where(col <= .04045, col / 12.92, ((col + .055) / 1.055) ** 2.4) * k(new) / k(ao)
    if C is not None:  # what is left of the stain is broad and dark: bring large areas of the cape up to its usual brightness, the weave and wear stay
        on = (np.asarray(mask) > 0).astype(float); lum = lin @ np.array((.3, .59, .11)); lit = (on > 0) & (lum > np.percentile(lum[on > 0], 78)) & (lum < np.percentile(lum[on > 0], 97)); usual = lin[lit].mean(0); den = np.maximum(ndimage.gaussian_filter(on, 9), 1e-3)
        wide = np.stack([ndimage.gaussian_filter(lin[..., c] * on, 9) / den for c in range(3)], -1); gain = np.clip(usual * .85 / np.maximum(wide, 1e-4), 1, 8) ** .9; lin = lin * (1 + (gain - 1) * ndimage.gaussian_filter(ndimage.maximum_filter(on, 7), 1.5)[..., None])
    c2 = np.where(lin <= .0031308, lin * 12.92, 1.055 * np.clip(lin, 0, 1) ** (1 / 2.4) - .055); orm[..., 0] = new
    for i, a, q in ((io_, orm, 88), (ic, c2, 88)): b = io.BytesIO(); Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(b, 'WEBP', quality=q, method=6); views[g.j['images'][i]['bufferView']] = bytearray(b.getvalue())


def hits(O, D, A, E1, E2, reach):
    """Nearest triangle ahead of each point that looks the same way (another layer, or a fold of the same one): index (or -1), distance, two barycentric weights.
    A negative reach looks back, against the direction."""
    back = reach < 0; reach = abs(reach)
    C = A + (E1 + E2) / 3; R = np.sqrt(np.maximum.reduce([((A - C) ** 2).sum(1), ((A + E1 - C) ** 2).sum(1), ((A + E2 - C) ** 2).sum(1)])); n = len(O); hit, far, bu, bv = np.full(n, -1), np.full(n, reach), np.zeros(n), np.zeros(n)
    for i in range(n):
        q = C - O[i]; al = q @ D[i] * (-1 if back else 1); k = np.nonzero(((q ** 2).sum(1) - al ** 2 < R ** 2) & (al > -R) & (al < reach + R))[0]
        if not len(k): continue
        h = np.cross(D[i], E2[k]); det = (E1[k] * h).sum(1); ok = det < -1e-12; det = np.where(ok, det, 1); s = O[i] - A[k]; u = (s * h).sum(1) / det; x = np.cross(s, E1[k]); v = x @ D[i] / det; t = (E2[k] * x).sum(1) / det * (-1 if back else 1)
        ok &= (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 2e-4) & (t < reach)
        if ok.any(): j = np.nonzero(ok)[0][np.argmin(t[ok])]; hit[i], far[i], bu[i], bv[i] = k[j], t[j], u[j], v[j]
    return hit, far, bu, bv


def axis_out(g, P, F, names):
    """Direction from the middle of the limb or trunk a point belongs to towards that point."""
    sk = g.j['skins'][0]; ib = g.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4); X = np.array([np.linalg.inv(m.T)[:3, 3] for m in ib]); at = dict(zip(names, X)); nxt = dict(hips='spine1', spine1='spine2', spine2='chest', chest='neck', neck='head', head='head')
    for s in 'lr': nxt.update({f'clavicle_{s}': f'upperarm_{s}', f'upperarm_{s}': f'forearm_{s}', f'forearm_{s}': f'hand_{s}', f'hand_{s}': f'grip1_{s}', f'thigh_{s}': f'calf_{s}', f'calf_{s}': f'foot_{s}', f'foot_{s}': f'toe_{s}', f'toe_{s}': f'toe_{s}'})
    b = np.array([names.index(n if n in nxt else 'chest' if n.startswith('cloak') else 'hips') for n in names])[F.argmax(1)]; a = X[b]; e = np.array([at[nxt[names[k]]] for k in b]); trunk = np.isin(b, [names.index(n) for n in ('hips', 'spine1', 'spine2', 'chest')])
    d = e - a; t = np.clip(((P - a) * d).sum(1) / np.maximum((d * d).sum(1), 1e-9), 0, 1); o = P - (a + d * t[:, None]); o[trunk, 1] = np.maximum(0, P[trunk, 1] - at['chest'][1] - .04); o[trunk, 0], o[trunk, 2] = P[trunk, 0], P[trunk, 2] + .02; return o  # upwards on top of the shoulders


def layers(name, reach=.07, solid=.045):
    """Which layer lies under which: how many others cover each point in the modelled pose, as a vertex attribute. The renderer draws covered layers
    a little further back (src/render/layers.ts), so a shirt can not show through the coat over it in any pose. Points right behind a cover count
    fully, those further off less. The inner side of a cloth counts as covered by its outer side."""
    path = f'{OUT}/{name}.glb'; g = Glb(path); views = blobs(g); prs = [p for m in g.j['meshes'] for p in m['primitives'] if g.j['materials'][p['material']]['name'] in (name + '_body', name + '_head')]  # neck, chest and hands come with the head
    cat = lambda k: np.concatenate([g.acc(p['attributes'][k]) for p in prs]); cnt = [g.j['accessors'][p['attributes']['POSITION']]['count'] for p in prs]; at0 = np.r_[0, np.cumsum(cnt)]; P, N, J, W = cat('POSITION'), cat('NORMAL'), cat('JOINTS_0').astype(int), cat('WEIGHTS_0'); I = np.concatenate([g.acc(p['indices']).reshape(-1, 3).astype(int) + o for p, o in zip(prs, at0)]); W = W / W.sum(1, keepdims=True); names = [g.nodes[i]['name'] for i in g.j['skins'][0]['joints']]
    F = np.zeros((len(P), len(names))); np.add.at(F, (np.repeat(np.arange(len(P)), 4), J.ravel()), W.ravel()); _, inv = np.unique(np.round(P, 5), axis=0, return_inverse=True); inv = inv.ravel(); n = inv.max() + 1; e = np.r_[I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]
    adj = coo_matrix((np.ones(len(e)), (inv[e[:, 0]], inv[e[:, 1]])), shape=(n, n)).tocsr(); O = axis_out(g, P, F, names); face = F[:, [x.startswith(('head', 'jaw', 'eye', 'hair')) for x in names]].sum(1) > .5; inner = (N * O).sum(1) < 0; M = N * np.where(inner, -1, 1)[:, None]
    a, e1, e2 = P[I[:, 0]], P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]; fn = np.cross(e1, e2); T = np.nonzero(((fn * O[I].mean(1)).sum(1) > 0) & ~face[I].any(1))[0]
    hit, far, u, v = hits(P, M, a[T], e1[T], e2[T], reach); ok = (hit >= 0) & ~face; k = np.where(ok, np.clip((reach - far) / (reach - solid), 0, 1), 0); t = I[T[np.maximum(hit, 0)]]; L = np.zeros(len(P)); r, c = adj.nonzero()
    for _ in range(6):
        L = np.where(ok, L[t[:, 0]] * (1 - u - v) + L[t[:, 1]] * u + L[t[:, 2]] * v + k, 0); m = np.zeros(n); np.maximum.at(m, inv[~inner], L[~inner]); w = m.copy(); np.maximum.at(w, r, m[c] * .8); L = np.minimum(np.where(inner, L, w[inv]), 4)  # the edge of a covered patch is taken a little wider
    # once more from the covers' side, looking inwards from several spots on each, because a large triangle also covers what lies between its corners:
    # wherever two layers are not a full step apart, both give way by half of what is missing
    Q, D, C, B = [], [], [], []
    for x, y in ((.33, .33), (.66, .17), (.17, .66), (.17, .17)): Q.append(a[T] + e1[T] * x + e2[T] * y); D.append(fn[T] / np.maximum(np.linalg.norm(fn[T], axis=1, keepdims=True), 1e-12)); C.append(I[T]); B.append(np.tile([1 - x - y, x, y], (len(T), 1)))
    Q, D, C, B = map(np.concatenate, (Q, D, C, B)); h2, f2, u2, v2 = hits(Q, D, a[T], e1[T], e2[T], -reach); o2 = h2 >= 0; k2 = np.clip((reach - f2[o2]) / (reach - solid), 0, 1); q = np.nonzero(ok & ~inner)[0]
    X = np.r_[C[o2], t[q]]; bx = np.r_[B[o2], np.c_[1 - u - v, u, v][q]]; U = np.r_[I[T[h2[o2]]], np.c_[q, q, q]]; bu = np.r_[np.c_[1 - u2 - v2, u2, v2][o2], np.tile([1., 0, 0], (len(q), 1))]; k = np.r_[k2, k[q]]; X, U = inv[X], inv[U]
    w = np.zeros(n); np.maximum.at(w, inv[~inner], L[~inner]); L1 = w
    nb = np.asarray(adj.sum(1)).ravel() + np.asarray(adj.sum(0)).ravel(); sm = lambda f: (adj @ f + adj.T @ f) / np.maximum(nb, 1)
    for it in range(400):  # first a full step everywhere and an even run over each piece, then, above all, nothing the wrong way round
        soft = it < 200; gap = np.clip((L1[X] * bx).sum(1) + (k if soft else np.minimum(k, .25)) - (L1[U] * bu).sum(1), 0, 1); d, c = np.zeros(n), np.full(n, 1e-9)
        for i in range(3): np.add.at(d, U[:, i], gap * bu[:, i]); np.add.at(c, U[:, i], (gap > 0) * bu[:, i]); np.add.at(d, X[:, i], -gap * bx[:, i]); np.add.at(c, X[:, i], (gap > 0) * bx[:, i])
        L1 = np.clip(L1 + .5 * d / np.maximum(c, .25), 0, 4.2); L1 = L1 * .9 + sm(L1) * .1 if soft else L1
    df = (L1[U] * bu).sum(1) - (L1[X] * bx).sum(1); print(f'  {name}: pairs less than half a step apart {(df < .5 * k).mean():.1%}, the wrong way round {(df < 0).mean():.2%}'); L = np.where(face, 0, np.where(inner, np.minimum(L1[inv] + 1, 4.2), L1[inv]))
    b = np.round(L * 60).astype(np.uint8)
    for p, o, c in zip(prs, at0, cnt):
        A, q = p['attributes'], b[o:o + c]
        if '_LAYER' in A: put(g, views, A['_LAYER'], q[:, None]); continue
        views.append(bytearray(q.tobytes())); g.j['bufferViews'].append(dict(buffer=0, byteOffset=0, byteLength=c, target=34962)); g.j['accessors'].append(dict(bufferView=len(views) - 1, componentType=5121, count=c, type='SCALAR')); A['_LAYER'] = len(g.j['accessors']) - 1
    write(path, g, views); print(name, 'covered', f'{(L > .5).mean():.0%} of', len(P), 'points, up to', round(float(L.max()), 1), 'layers')


if __name__ == '__main__':
    for n in sys.argv[1:]:
        if n in FIT: fit(n)
        layers(n)
