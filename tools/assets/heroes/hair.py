"""Hair: strand atlas painted in numpy, curved lock cards grown over the scalp, braids, beards, brows and lashes."""
import numpy as np, os
from scipy import ndimage as ndi
import geo, mats
from geo import M, nrm, sstep

STRIPS = [(.000, .245), (.255, .495), (.505, .745), (.755, .875), (.885, .995)]  # u ranges: dense, medium, wispy tips, fine flyaway, brow/lash


def atlas(name, root, mid, tip, seed=0, W=1024, H=1024, gray=0.0):
    """Paint the atlas; v=0 root .. v=1 tip. Returns paths dict(color rgba, normal, orm) and saves PNGs."""
    import bake
    rg = np.random.default_rng(seed); col = np.zeros((H, W, 3)); al = np.zeros((H, W)); hgt = np.zeros((H, W)); t = np.linspace(0, 1, H)[:, None]; R, Md, T = (np.array(mats.srgb(c)) for c in (root, mid, tip))
    ramp = np.where(t < .45, R + (Md - R) * sstep(0, .45, t), Md + (T - Md) * sstep(.45, 1, t))
    for si, (a, b) in enumerate(STRIPS):
        x0, x1 = int(a * W), int(b * W); w = x1 - x0; X = np.arange(w)[None] + .5; n = [150, 105, 70, 24, 0][si]; c = np.zeros((H, w, 3)); A = np.zeros((H, w)); Z = np.zeros((H, w)) - 1
        base = np.clip(1 - np.abs(X / w * 2 - 1) ** [5, 4, 3, 2, 3][si] * 1.0, 0, 1) * sstep([1.0, .93, .80, .6, .9][si], [.80, .62, .35, .1, .5][si], t)
        cn = ndi.gaussian_filter1d(rg.uniform(-1, 1, w), 1.6) * 2.2; fill = (base > np.array([.30, .42, .60, 2, 2][si]) + cn[None] * .32 * sstep(.25, .8, t)).astype(float) if si < 3 else 0 * base
        fill = ndi.gaussian_filter(fill, 2.0); c[:] = ramp[:, :] * .42 if False else (ramp * .40)[:, None, 0, :] if ramp.ndim == 3 else (ramp * .40)[:, None, :]; A = np.maximum(A, fill)
        for k in range(n):
            u0 = rg.uniform(.03, .97); u0 = .5 + (u0 - .5) * (1 if si < 3 else .95); conv = rg.uniform(.35, 1.0) if si < 3 else rg.uniform(.2, .9); end = [rg.uniform(.80, 1.0), rg.uniform(.68, 1.0), rg.uniform(.5, 1.0), rg.uniform(.6, 1.0), rg.uniform(.45, 1.)][si]
            ph, am = rg.uniform(0, 6.28), rg.uniform(.004, .022); cx = (.5 + (u0 - .5) * (1 - (1 - conv) * t[:, 0] ** 1.6) + am * np.sin(t[:, 0] * rg.uniform(3, 9) + ph)) * w
            wd = rg.uniform(1.6, 4.2) * (1.0 if si < 3 else .8) * np.clip((end - t[:, 0]) / .35, 0, 1) ** .6; g = rg.uniform() < gray; wd = wd * (.5 if g else 1); pr = np.clip(1 - (np.abs(X - cx[:, None]) / np.maximum(wd[:, None], 1e-3)) ** 2, 0, 1); pr[t[:, 0] > end] = 0
            z = rg.uniform(0, 1) + pr * .25; br = rg.uniform(.55, 1.55); cc = ramp * br * (1.0 + rg.normal(0, .05, 3)); cc = cc * .5 + np.array([.20, .19, .18]) * .6 if g else cc
            up = (pr > .05) & (z > Z); f = (pr ** .5)[..., None]; c = np.where(up[..., None], c * (1 - f) + cc[:, None, :] * f, c); Z = np.where(up, z, Z); A = np.maximum(A, pr ** .5)
        if si == 4:  # brow: short overlapping hairs, upright at the inner end and flattening outwards
            from PIL import Image, ImageDraw
            im = Image.new('L', (w * 4, H * 4), 0); sh = Image.new('L', (w * 4, H * 4), 0); d1, d2 = ImageDraw.Draw(im), ImageDraw.Draw(sh)
            for k in range(430):
                t0 = rg.uniform(.0, .93) ** .9; f = 1 - .80 * abs(t0 - .35) ** 1.5 - .5 * sstep(.6, 1, t0); x0_ = .5 + (rg.uniform(-.40, .30) if k < 200 else np.clip(rg.normal(-.05, .15), -.34, .26)) * f; ln = rg.uniform(.07, .13); up = (1 - t0) ** 2 * .55 + rg.uniform(-.05, .22); s_ = np.linspace(0, 1, 7); px = (x0_ + up * s_ ** .8 * .8) ; py = t0 + ln * s_ * (1 - .4 * (1 - t0)); br = int(rg.uniform(90, 255))
                for a_ in range(6): wd = max(int((1 - s_[a_] * .8) * rg.uniform(15, 26)), 3); q = [(px[a_] * w * 4, py[a_] * H * 4), (px[a_ + 1] * w * 4, py[a_ + 1] * H * 4)]; d1.line(q, fill=255, width=wd); d2.line(q, fill=br, width=wd)
            A = np.asarray(im.resize((w, H), Image.LANCZOS), float) / 255; q = np.asarray(sh.resize((w, H), Image.LANCZOS), float) / 255; c = ramp[int(H * .35)][None, None] * (.45 + 1.1 * q)[..., None]; Z = q
        col[:, x0:x1] = c; al[:, x0:x1] = A; hgt[:, x0:x1] = np.maximum(Z, 0)
    m = al > .25; ii = ndi.distance_transform_edt(~m, return_distances=False, return_indices=True); col = col[ii[0], ii[1]]; hgt = ndi.gaussian_filter(hgt, .7); gx = np.gradient(hgt, axis=1) * 1.3; gy = np.gradient(hgt, axis=0) * .5
    nn = nrm(np.stack([-gx, gy * 0 - gy, np.ones_like(gx)], -1)); d = f'{bake.WORK}/tex'; os.makedirs(d, exist_ok=True); from PIL import Image
    rgba = np.concatenate([bake.lin2srgb(col), al[..., None]], 2); Image.fromarray((np.clip(rgba, 0, 1) * 255).astype(np.uint8)).save(f'{d}/{name}_hair_color.png'); Image.fromarray(((nn * [1, 1, 1] * .5 + .5) * 255).astype(np.uint8)).save(f'{d}/{name}_hair_normal.png')
    ao = np.clip(.55 + hgt * .5, 0, 1); orm = np.stack([ao, .64 + .22 * (1 - hgt), 0 * ao], -1); Image.fromarray((np.clip(orm, 0, 1) * 255).astype(np.uint8)).save(f'{d}/{name}_hair_orm.png')
    return {k: f'{d}/{name}_hair_{k}.png' for k in ('color', 'normal', 'orm')}


class Scalp:
    """Smooth cranium collider with growth helpers."""
    def __init__(s, B, extra=(), smooth=25):
        import head as hd
        J = B.J; s.c = J['head'] + np.array([0, .10, .015]) * (B.height / 1.85); hi, lo, _ = B.head; m = lo.copy(); m.a = {}; ear = hd.region_masks(B.h)['ear'][lo.a['src'].astype(int)]
        m = geo.smooth(m, smooth, .5, 0, amount=np.clip(ear * 3, 0, 1)); m = geo.smooth(m, 4, .5, -.5); s.skin = m; s.tree = geo.bvh(m); s.col = [s.tree] + [geo.bvh(x) for x in extra]; s.lo = lo
    def at(s, az, el):
        """Point on the head surface. az: degrees, 0 front, +90 left; el: 90 = crown."""
        a, e = np.radians(az), np.radians(el); d = np.array([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)]); h = s.tree.ray_cast((s.c + d * .4).tolist(), (-d).tolist(), .4); return np.array(h[0]) if h[0] is not None else s.c + d * .1
    def push(s, p, gap):
        for t in s.col:
            q, n, _, _ = t.find_nearest(p.tolist()); q, n = np.array(q), np.array(n); d = (p - q) @ n
            if d < gap and np.linalg.norm(p - q) < .06: p = p + n * (gap - d)
        return p
    def grow(s, p0, d0, L, n=10, flow=None, lift=(.004, .012), grav=1.0, stiff=.6, curl=0., phase=0., flow_k=.8, end_gap=None):
        """Integrate a guide curve; flow(p, s) -> preferred direction; grav rises along the strand."""
        p, d = np.asarray(p0, float), nrm(d0); out = [p]; st = L / n
        for i in range(1, n + 1):
            t = i / n; f = flow(p, t) if flow is not None else 0 * d; g = np.array([0, -1., 0]) * grav * (t if np.isscalar(grav) else 1); d = nrm(d * stiff + np.asarray(f) * flow_k + g * .5); q = p + d * st
            if curl: s2 = nrm(np.cross(d, q - s.c)); q = q + s2 * np.sin(t * 9 + phase) * curl * t
            gap = lift[0] + (lift[1] - lift[0]) * np.sin(min(t * 1.4, 1) * np.pi / 2); q = s.push(q, gap); d = nrm(q - p); p = q; out.append(p)
        return np.array(out)


def lock(path, c, w=.03, strip=0, arch=.25, cols=3, taper=(.75, 1.0, .35), tint=1.0, twist=0., rootdark=.55, aod=1.0, up=None, vr=(.012, .985)):
    """Curved card along a path; faces away from centre c. Vertex colour darkens roots; normals blend towards the head sphere."""
    path = np.asarray(path, float); n = len(path); T = nrm(np.gradient(path, axis=0)); t = np.linspace(0, 1, n); O = nrm(path - c) if up is None else np.broadcast_to(np.asarray(up, float), path.shape); O = nrm(O - T * (O * T).sum(1, keepdims=True)); S = np.cross(T, O)
    if twist: a = (t * twist)[:, None]; O, S = O * np.cos(a) + S * np.sin(a), S * np.cos(a) - O * np.sin(a)
    wd = np.interp(t, [0, .45, 1], taper)[:, None] * w; x = np.linspace(-1, 1, cols + 1); P = path[:, None] + S[:, None] * (x[None, :, None] * wd[:, None] / 2) - O[:, None] * ((x[None, :, None] ** 2) * wd[:, None] * arch)
    a, b = STRIPS[strip]; U, V = np.meshgrid(a + (x * .5 + .5) * (b - a), vr[0] + t * (vr[1] - vr[0])); f = geo.grid(cols, n - 1); m = M(P.reshape(-1, 3), f, np.stack([U.ravel(), 1 - V.ravel()], 1)); N = geo.vnormals(m); out = np.repeat(O[:, None], cols + 1, 1).reshape(-1, 3)
    if (N * out).sum(1).mean() < 0: m = m.flip(); N = -N
    m.a['nor'] = nrm(N * .55 + out * .3 + nrm(m.v - c) * .45); k = (rootdark + (1 - rootdark) * sstep(0, .45, np.repeat(t, cols + 1))) * tint * aod; m.a['col'] = np.repeat(np.clip(k, 0, 1.0)[:, None], 3, 1); return m


def braid(path, r=.018, n=None, strands=3, pitch=.05, taper=.55, k=9, strip=0, tint=1.0, up=(0, 0, 1.)):
    """Three-strand plait as flattened tubes with strand texture."""
    path = np.asarray(path, float); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]; n = n or max(int(L[-1] / .006), 12); s = np.linspace(0, L[-1], n); p = np.stack([np.interp(s, L, path[:, i]) for i in range(3)], 1); T = nrm(np.gradient(p, axis=0)); O = nrm(np.asarray(up, float) - T * (T @ np.asarray(up, float))[:, None]); S = np.cross(T, O); out = []; sc = np.interp(s / L[-1], [0, .15, 1], [.85, 1, taper])
    for q in range(strands):
        a = s / pitch * 2 * np.pi + q * 2 * np.pi / strands; c = p + S * (np.sin(a) * r * .62 * sc)[:, None] + O * (np.sin(2 * a) * r * .36 * sc)[:, None]; tw = nrm(np.cross(nrm(np.gradient(c, axis=0)), S)); pr = np.stack([np.cos(np.arange(k) * -2 * np.pi / k) * r * .62, np.sin(np.arange(k) * -2 * np.pi / k) * r * .46], 1)
        m = geo.sweep(c, pr[::-1], O, scale=sc[:, None]); m = m if (geo.vnormals(m) * (m.v - np.repeat(c, k + 1, 0)[:len(m.v)] if len(m.v) == len(c) * (k + 1) else 0 * m.v)).sum() >= 0 else m; a0, b0 = STRIPS[strip]; uu = (m.uv[:, 1] / m.uv[:, 1].max()); vv = m.uv[:, 0] / .30; vv = np.abs((vv + q * .23) % 1.2 - .6) / .6 * .55 + .1
        m.uv = np.stack([a0 + .03 + uu * (b0 - a0 - .06), 1 - vv], 1); m.a['nor'] = geo.vnormals(m); dp = np.clip(((m.v - np.stack([np.interp(m.uv[:, 0] * 0 + 0, [0], [0])] * 3, 1)) * 0).sum(1) + .85, 0, 1); m.a['col'] = np.repeat((dp * tint)[:, None], 3, 1); out.append(m.tri())
    return geo.join(out)


def merge(ms):
    ms = [x.tri() for x in ms]; o = np.cumsum([0] + [len(x.v) for x in ms]); return M(np.concatenate([x.v for x in ms]), np.concatenate([x.f + k for x, k in zip(ms, o)]), np.concatenate([x.uv for x in ms]), col=np.concatenate([x.a['col'] for x in ms]), nor=np.concatenate([x.a['nor'] for x in ms]))


def brows(B, hi, thick=.0085, inner=.012, outer=.048, height=.0, arch=.35, tint=.9, strip=4, cols=8, angle=0., lift=.0012):
    """Brow cards conforming to the brow ridge, plus the ridge curve (used to paint hair on the skin)."""
    tree = geo.bvh(hi); out = []; curves = []
    for s in (1, -1):
        c, r = B.eyes['l' if s > 0 else 'r']; k = r / .0125; x = np.linspace(inner, outer, cols + 1) * k; t = np.linspace(0, 1, cols + 1); y = c[1] + r * 1.42 + height + (np.sin(np.clip(t / .72, 0, 1) * np.pi / 2) * arch * .012 - np.clip((t - .72) / .28, 0, 1) ** 1.5 * .0055 + angle * t * .01) * k; w = np.interp(t, [0, .12, .5, 1], [.45, 1.0, .85, .25]) * thick * k; rows = []
        for j in (-.5, 0, .5):
            p = np.c_[x * s, y + j * w, np.full(cols + 1, c[2] + .12)]; q, N, ok = geo.project(p, tree, np.array([0, 0, -1.]), .3, lift); rows.append(q)
        P = np.array(rows); curves.append(P[1]); a, b = STRIPS[strip]; U, V = np.meshgrid(np.linspace(.02, .98, cols + 1), np.linspace(a + .004, b - .004, 3)); m = M(P.reshape(-1, 3), geo.grid(cols, 2), np.stack([V.ravel(), 1 - U.ravel()], 1)); N = geo.vnormals(m)
        if N[:, 2].mean() < 0: m = m.flip(); N = -N
        m.a['nor'] = N; m.a['col'] = np.full((len(m.v), 3), tint); out.append(m)
    return merge(out), curves


def lash_cards(B, tint=.22):
    """Eyelash strips: the MakeHuman lash helper ribbons with our own alpha strip."""
    import mh; out = []
    for s in 'lr':
        c, rad = B.eyes[s]; ks = [k for k in (1, 2) if len(mh.faces(f'helper-{s}-eyelashes-{k}')[0])]; ks.sort(key=lambda k: -B.v[np.unique(mh.faces(f'helper-{s}-eyelashes-{k}')[0])][:, 1].mean())
        for k in ks[:1]:  # upper lashes only, the lower lid is painted
            f, ft = mh.faces(f'helper-{s}-eyelashes-{k}')
            key = f.ravel() * 100000 + ft.ravel(); _, first, inv = np.unique(key, return_index=True, return_inverse=True); m = M(B.v[f.ravel()[first]], inv.reshape(f.shape), np.zeros((len(first), 2))).tri(); d = np.linalg.norm(m.v - c, axis=1); t = np.clip((d - d.min()) / np.ptp(d), 0, 1); x = (m.v[:, 0] - m.v[:, 0].min()) / np.ptp(m.v[:, 0]); a, b = STRIPS[3]
            m.uv = np.stack([a + (.05 + .9 * ((x * 2.5) % 1.0 if False else x)) * (b - a), 1 - (.36 + t * .60)], 1); m.v = m.v + nrm(m.v - c) * .0007 + [0, 0, .0004]; m.a = dict(nor=nrm(geo.vnormals(m) * .3 + [0, 0, 1.]), col=np.full((len(m.v), 3), tint)); out.append(m)
    return merge(out)


def skin_w(B, m, bone='head', chain=None, start=None, fade=.05):
    """Weights: rigid to the head, fading into the hair1..3 chain below `start` for long hair."""
    w = np.zeros((len(m.v), len(B.names))); w[:, B.ix(bone)] = 1
    if chain:
        c = B.chain_w(m.v, {'hair': 3}, bone, fade, .2); w = c
    return w


def hairline(front=50., temple=33., side=14., back=-28., peak=4.):
    """Elevation (deg) of the hairline as a function of azimuth (deg)."""
    a = np.array([0, 18, 42, 62, 80, 100, 130, 180.]); e = np.array([front - peak, front, temple + 6, temple - 4, side + 4, side - 2, back * .55, back]); return lambda az: np.interp(np.abs(((np.asarray(az, float) + 180) % 360) - 180), a, e)


def scalp_mask(sc, line, soft=7., drop=2.5):
    """Painted hair under the locks: 1 above the hairline."""
    def fn(v): d = v - sc.c; el = np.degrees(np.arcsin(np.clip(d[:, 1] / np.linalg.norm(d, axis=1), -1, 1))); az = np.degrees(np.arctan2(d[:, 0], d[:, 2])); return sstep(-soft, soft * .6, el - line(az) + drop)
    return fn


def rows(line, levels, counts, jitter=.35, rg=None, top=88.):
    """Root positions (az, el, level 0..1) from the hairline (0) to the crown (1)."""
    out = []
    for l, n in zip(levels, counts):
        off = rg.uniform(0, 1)
        for i in range(n): az = ((i + off + rg.uniform(-jitter, jitter)) / n * 360) % 360 - 180; e0 = float(line(az)); out.append((az, e0 + (top - e0) * l + rg.uniform(-2, 2), l))
    return out


def card_set(sc, roots, make, rg):
    """Grow one card per root with `make(az, el, level, p, normal) -> dict(L, w, d0, flow, ...)`."""
    out = []
    for az, el, l in roots:
        p = sc.at(az, el); nn = nrm(p - sc.c); k = make(az, el, l, p, nn)
        if k is None: continue
        path = sc.grow(p + nn * .001, k.pop('d0'), k.pop('L'), k.pop('n', 9), k.pop('flow', None), k.pop('lift', (.003, .010)), k.pop('grav', .5), k.pop('stiff', .7), k.pop('curl', 0.), k.pop('phase', 0.), k.pop('flow_k', .8)); m = lock(path, sc.c - np.array([0, .02, 0]), k.pop('w', .03), **k); out.append(m)
    return out


def hair_material(name, tex, alpha=.42):
    import bake
    m = bake.material(name + '_hair', tex, double=True, alpha=alpha); return m
