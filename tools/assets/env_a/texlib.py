"""Seamless texture synthesis helpers for HOLLOWBOUND kit A (numpy only, original work).

Everything works on a 1 m x 1 m periodic domain. Row 0 is the top of the image; `V` grows upwards.
Heights are metres, so normals and occlusion come from real relief instead of being guessed from colour.
"""
import numpy as np
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

N = 1024
PX = 1.0 / N
_f = np.fft.fftfreq(N)
_FU, _FV = np.meshgrid(_f, _f)
U, V = np.meshgrid((np.arange(N) + .5) / N, 1 - (np.arange(N) + .5) / N)


def band(seed, lu, lv=None):
    """Periodic gaussian noise with correlation length lu x lv metres, zero mean, unit deviation."""
    lv = lu if lv is None else lv
    w = np.random.default_rng(seed).standard_normal((N, N))
    k = np.exp(-2 * np.pi ** 2 * ((_FU * lu * N) ** 2 + (_FV * lv * N) ** 2))
    r = np.fft.ifft2(np.fft.fft2(w) * k).real
    r -= r.mean()
    return r / (r.std() + 1e-9)


def fbm(seed, l, octaves=5, gain=.55, aniso=1.0):
    r = np.zeros((N, N))
    a = 1.0
    for o in range(octaves):
        r += a * band(seed + 101 * o, l / 2 ** o, l * aniso / 2 ** o)
        a *= gain
    return r / r.std()


def sample(img, u, v):
    """Periodic bilinear lookup at metric coordinates."""
    return ndi.map_coordinates(img, [((1 - v) * N - .5), (u * N - .5)], order=1, mode='grid-wrap')


def blur(h, s):
    return ndi.gaussian_filter(h, s, mode='wrap')


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    if np.ndim(a) == 3 or np.ndim(b) == 3 or (np.ndim(a) == 1 and np.shape(a) == (3,)):
        t = np.asarray(t)[..., None]
    return a + (b - a) * t


def rgb(*c):
    return np.array(c, float) / 255


def ramp(t, stops):
    """Colour ramp through sRGB stops [(pos, (r,g,b)), ...]."""
    xs = [s[0] for s in stops]
    return np.stack([np.interp(t, xs, [s[1][i] / 255 for s in stops]) for i in range(3)], -1)


def norm01(x, lo=2, hi=98):
    a, b = np.percentile(x, [lo, hi])
    return np.clip((x - a) / (b - a + 1e-12), 0, 1)


def voronoi(pts, u=None, v=None, k=3, su=1.0, sv=1.0):
    """Periodic cellular lookup with metric scaled by su, sv. Returns distances (k) and ids."""
    u = U if u is None else u
    v = V if v is None else v
    p = np.stack([(pts[:, 0] % 1) * su, (pts[:, 1] % 1) * sv], -1)
    t = cKDTree(p, boxsize=[su, sv])
    q = np.stack([((u % 1) * su).ravel(), ((v % 1) * sv).ravel()], -1)
    q[:, 0] = np.minimum(q[:, 0], su * (1 - 1e-9))
    q[:, 1] = np.minimum(q[:, 1], sv * (1 - 1e-9))
    d, i = t.query(q, k=k, workers=2)
    return d.reshape(N, N, k), i.reshape(N, N, k)


def jitter_grid(seed, nu, nv, amount=.8, stagger=True, relax=0):
    r = np.random.default_rng(seed)
    p = []
    for j in range(nv):
        for i in range(nu):
            o = .5 * (j % 2) if stagger else 0
            p.append(((i + .5 + o + (r.random() - .5) * amount) / nu, (j + .5 + (r.random() - .5) * amount) / nv))
    p = np.array(p) % 1
    for _ in range(relax):
        g = r.random((40000, 2))
        i = cKDTree(p, boxsize=1).query(g)[1]
        d = (g - p[i] + .5) % 1 - .5
        for a in range(2):
            p[:, a] += np.bincount(i, d[:, a], len(p)) / np.maximum(np.bincount(i, minlength=len(p)), 1)
        p %= 1
    return p


def edge_distance(pts, d, i, u=None, v=None, su=1., sv=1.):
    """Distance to the nearest cell border (first two neighbours), metres."""
    u = U if u is None else u
    v = V if v is None else v
    p = pts % 1
    a, b = p[i[..., 0]], p[i[..., 1]]
    def rel(q):
        x = np.stack([(q[..., 0] - u + .5) % 1 - .5, (q[..., 1] - v + .5) % 1 - .5], -1)
        return x * [su, sv]
    ra, rb = rel(a), rel(b)
    m = (ra + rb) / 2
    n = rb - ra
    n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9
    return np.abs((m * n).sum(-1))


def edge_soft(pts, i, u, v, su=1., sv=1., k=.006):
    """Border distance as a smooth minimum over all fetched neighbours, which rounds the cell corners."""
    p = pts % 1
    def rel(q):
        return np.stack([(q[..., 0] - u + .5) % 1 - .5, (q[..., 1] - v + .5) % 1 - .5], -1) * [su, sv]
    a, acc = rel(p[i[..., 0]]), 0
    for j in range(1, i.shape[-1]):
        b = rel(p[i[..., j]])
        n = b - a
        n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9
        acc = acc + np.exp(-np.abs(((a + b) / 2 * n).sum(-1)) / k)
    return -k * np.log(acc + 1e-30)


class Canvas:
    """Z-buffered splatting of many small height stamps on the periodic tile."""

    def __init__(self, base=-1.0):
        self.z = np.full((N, N), base, float)
        self.id = np.full((N, N), -1, int)
        self.a = np.zeros((N, N))   # stamp-local parameters kept for colouring
        self.b = np.zeros((N, N))
        self.n = 0

    def stamp(self, cu, cv, ang, half_l, half_w, fn):
        """fn(along, across) -> (z, a, b, mask); along/across in metres in the stamp frame."""
        r = np.hypot(half_l, half_w)
        c, s = np.cos(ang), np.sin(ang)
        ex = abs(c) * half_l + abs(s) * half_w
        ey = abs(s) * half_l + abs(c) * half_w
        x0, x1 = int(np.floor((cu - ex) * N)) - 1, int(np.ceil((cu + ex) * N)) + 2
        y0, y1 = int(np.floor((1 - cv - ey) * N)) - 1, int(np.ceil((1 - cv + ey) * N)) + 2
        X, Y = np.meshgrid((np.arange(x0, x1) + .5) / N - cu, 1 - (np.arange(y0, y1) + .5) / N - cv)
        z, a, b, m = fn(X * c + Y * s, -X * s + Y * c)
        ix = np.ix_(np.arange(y0, y1) % N, np.arange(x0, x1) % N)
        hit = m & (z > self.z[ix])
        for dst, src in ((self.z, z), (self.a, a), (self.b, b)):
            t = dst[ix]
            t[hit] = np.broadcast_to(src, t.shape)[hit]
            dst[ix] = t
        t = self.id[ix]
        t[hit] = self.n
        self.id[ix] = t
        self.n += 1


def normal_map(h, strength=1.0):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * PX) * strength
    dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) / (2 * PX) * strength
    n = np.stack([-dx, -dy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * .5 + .5


def cavity(h, sig=(2, 5, 12, 30), k=1.0):
    """Multi-scale occlusion from relief: 1 open, 0 deep."""
    o = np.ones_like(h)
    for s in sig:
        o *= np.exp(-k * np.clip(blur(h, s) - h, 0, None) / (s * PX) * 1.1)
    return o


def edges(h, s=3):
    """Positive where the relief is convex (worn, catches light)."""
    e = h - blur(h, s)
    return np.clip(e / (3 * e.std() + 1e-9), 0, 1)


def kuwahara(img, r=3):
    """Painterly simplification: keep the least varied of four neighbouring windows."""
    lum = img.mean(-1)
    s = 2 * r + 1
    m = np.stack([ndi.uniform_filter(img[..., c], s, mode='wrap') for c in range(3)], -1)
    ml = ndi.uniform_filter(lum, s, mode='wrap')
    var = ndi.uniform_filter(lum ** 2, s, mode='wrap') - ml ** 2
    best, out = None, None
    for dy, dx in ((-r, -r), (-r, r), (r, -r), (r, r)):
        vv = np.roll(var, (dy, dx), (0, 1))
        mm = np.roll(m, (dy, dx), (0, 1))
        if best is None:
            best, out = vv.copy(), mm.copy()
        else:
            q = vv < best
            best[q] = vv[q]
            out[q] = mm[q]
    return out


def painterly(img, r=3, amount=.6):
    return np.clip(lerp(img, kuwahara(img, r), np.full(img.shape[:2], amount)), 0, 1)


def set_mean(img, target, amount=1.0):
    """Shift the tile towards a target sRGB mean so torchlight exposure stays predictable."""
    m = img.reshape(-1, 3).mean(0)
    t = np.array(target) / 255
    g = np.log(t) / np.log(np.clip(m, .01, .99))
    return np.clip(img, 0, 1) ** (1 + (g - 1) * amount)


def orm(ao, rough, metal=0.0):
    return np.stack([np.broadcast_to(np.clip(c, lo, 1), ao.shape) for c, lo in ((ao, 0), (rough, .04), (metal, 0))], -1)


def save(out, name, albedo, h, ormap, strength=1.0):
    from PIL import Image
    def put(a, suffix, q):
        Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(
            f'{out}/{name}_{suffix}.webp', quality=q, method=5, use_sharp_yuv=True)
    put(albedo, 'albedo', 90)
    put(normal_map(h, strength), 'nrm', 90)
    put(ormap, 'orm', 90)
