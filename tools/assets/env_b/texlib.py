"""Seamless texture synthesis helpers (numpy only, everything periodic on the unit tile).
u runs right, v runs DOWN the image (glTF convention). Heights are in metres; normals are OpenGL (+Y = image up)."""
import os
os.environ.setdefault('OMP_NUM_THREADS', '2')
import numpy as np
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
from PIL import Image

N = 1024
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets/tex')
V, U = np.meshgrid((np.arange(N) + .5) / N, (np.arange(N) + .5) / N, indexing='ij')
U = U.astype(np.float32); V = V.astype(np.float32)


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lerp(a, b, t): return a + (b - a) * t


def norm01(x, lo=1, hi=99):
    a, b = np.percentile(x[::4, ::4], [lo, hi])
    return np.clip((x - a) / (b - a + 1e-9), 0, 1)


def perlin(fx, fy, seed, u=U, v=V):
    """Periodic gradient noise, roughly -1..1. fx, fy are integer cell counts per tile."""
    r = np.random.default_rng(seed)
    a = r.uniform(0, 2 * np.pi, (fy, fx)).astype(np.float32)
    gx, gy = np.cos(a), np.sin(a)
    x, y = u * fx, v * fy
    x0, y0 = np.floor(x), np.floor(y)
    dx, dy = x - x0, y - y0
    i0, j0 = x0.astype(np.int32) % fx, y0.astype(np.int32) % fy
    i1, j1 = (i0 + 1) % fx, (j0 + 1) % fy
    def g(j, i, ox, oy): return gx[j, i] * (dx - ox) + gy[j, i] * (dy - oy)
    sx = dx * dx * dx * (dx * (dx * 6 - 15) + 10); sy = dy * dy * dy * (dy * (dy * 6 - 15) + 10)
    return 1.5 * lerp(lerp(g(j0, i0, 0, 0), g(j0, i1, 1, 0), sx), lerp(g(j1, i0, 0, 1), g(j1, i1, 1, 1), sx), sy)


def fbm(f, octv, seed, gain=.5, fy=None, u=U, v=V):
    fy = fy or f
    out = 0; amp = 1; tot = 0
    for o in range(octv):
        out = out + amp * perlin(f * 2 ** o, fy * 2 ** o, seed + 31 * o, u, v); tot += amp; amp *= gain
    return out / tot


def ridged(f, octv, seed, gain=.5, fy=None, u=U, v=V):
    fy = fy or f
    out = 0; amp = 1; tot = 0
    for o in range(octv):
        out = out + amp * (1 - np.abs(perlin(f * 2 ** o, fy * 2 ** o, seed + 31 * o, u, v))); tot += amp; amp *= gain
    return out / tot


def sample(img, u, v, order=1):
    return map_coordinates(img, [v * N - .5, u * N - .5], order=order, mode='grid-wrap').astype(np.float32)


def blur(x, s):
    """Periodic gaussian blur, sigma in pixels."""
    f = np.fft.fftfreq(N)[:, None] ** 2 + np.fft.rfftfreq(N)[None] ** 2
    return np.fft.irfft2(np.fft.rfft2(x) * np.exp(-2 * np.pi ** 2 * s * s * f), s=(N, N)).astype(np.float32)


def jitter_pts(nx, ny, seed, j=.9):
    r = np.random.default_rng(seed)
    p = np.stack(np.meshgrid((np.arange(nx) + .5) / nx, (np.arange(ny) + .5) / ny), -1).reshape(-1, 2)
    p[:, 0] += np.repeat(np.arange(ny) % 2, nx) * .5 / nx
    return (p + r.uniform(-.5, .5, p.shape) * j / [nx, ny]) % 1


def knn(pts, k, u, v):
    q = np.stack([u.ravel() % 1, v.ravel() % 1], -1).astype(np.float64) % 1
    q[q >= 1] = 0
    d, i = cKDTree(pts, boxsize=1).query(q, k=k, workers=2)
    return d.reshape(N, N, k).astype(np.float32), i.reshape(N, N, k)


def knn_images(pts, k, u, v):
    """k nearest over explicit periodic images: ids plus true offsets, so sparse layouts stay seamless and continuous."""
    im = np.array([(a, b) for a in (-1, 0, 1) for b in (-1, 0, 1)])
    P = (pts[None] + im[:, None]).reshape(-1, 2)
    uu, vv = u % 1, v % 1
    _, i = cKDTree(P).query(np.stack([uu.ravel(), vv.ravel()], -1), k=min(k, len(P)), workers=2)
    i = i.reshape(N, N, -1); P = P.astype(np.float32)
    return i % len(pts), uu[..., None] - P[i, 0], vv[..., None] - P[i, 1]


def wrapd(x): return x - np.round(x)


def cell_edges(pts, u, v, k=4):
    """Perpendicular distance to the nearest voronoi border, cell id, distance to the cell centre."""
    i, dx, dy = knn_images(pts, k, u, v)
    d2 = dx * dx + dy * dy; best = np.full((N, N), 9, np.float32)
    for j in range(1, i.shape[-1]):
        best = np.minimum(best, np.abs(d2[..., j] - d2[..., 0]) / (2 * np.hypot(dx[..., j] - dx[..., 0], dy[..., j] - dy[..., 0]) + 1e-9))
    return best.astype(np.float32), i[..., 0], np.sqrt(d2[..., 0])


def facets(nx, ny, seed, slope=.6, curve=None, off=.35, k=9, u=U, v=V, grav=0):
    """Continuous chiselled relief: upper envelope of random tilted planes. Units: tile widths. Also returns facet ids."""
    r = np.random.default_rng(seed)
    pts = jitter_pts(nx, ny, seed + 1)
    s = 1 / np.sqrt(nx * ny)
    a = r.uniform(0, 2 * np.pi, len(pts)); m = slope * np.sqrt(r.uniform(.05, 1, len(pts)))
    gx, gy = m * np.cos(a), m * np.sin(a) + grav
    o = r.uniform(-off, off, len(pts)) * s
    c = (curve if curve is not None else .9) / s
    i, dx, dy = knn_images(pts, k, u, v)
    h = o[i] + gx[i] * dx + gy[i] * dy - c * (dx * dx + dy * dy)
    b = h.argmax(-1)
    return np.take_along_axis(h, b[..., None], -1)[..., 0].astype(np.float32), np.take_along_axis(i, b[..., None], -1)[..., 0]


def strokes(theta, seed, length=14, f=170, step=1.0):
    """Line-integral-convolved noise: painterly brush direction. Returns about -1..1."""
    r = np.random.default_rng(seed)
    n = blur(r.normal(size=(N, N)).astype(np.float32), .8 * 170 / f)
    acc = n.copy(); w = 1
    for sgn in (1, -1):
        x, y = U.copy(), V.copy()
        for _ in range(length):
            t = sample(theta[0], x, y), sample(theta[1], x, y)
            l = np.hypot(*t) + 1e-6
            x = x + sgn * step * 1.5 * t[0] / l / N; y = y + sgn * step * 1.5 * t[1] / l / N
            acc += sample(n, x, y); w += 1
    acc /= acc.std()
    return np.clip(acc, -2.5, 2.5) / 2.5


def grad(h):
    return (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * N / 2, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * N / 2


def horizon_ao(h, tile_m, dirs=12, steps=(1, 2, 4, 7, 12, 20, 34, 55)):
    """Real ambient occlusion of the heightfield (h in metres)."""
    out = np.zeros((N, N), np.float32); px = tile_m / N
    for k in range(dirs):
        a = 2 * np.pi * k / dirs; m = np.zeros((N, N), np.float32)
        for s in steps:
            dx, dy = int(round(np.cos(a) * s)), int(round(np.sin(a) * s))
            if dx == dy == 0: continue
            m = np.maximum(m, (np.roll(h, (-dy, -dx), (0, 1)) - h) / (np.hypot(dx, dy) * px))
        out += 1 - m / np.sqrt(1 + m * m)
    return out / dirs


def curvature(h, tile_m, s1=1.5, s2=9):
    """Signed: + on ridges, - in cavities, about -1..1."""
    c = blur(h, s1) - blur(h, s2)
    return np.clip(c / (2.2 * c.std() + 1e-9), -1, 1)


def ramp(t, stops):
    """stops: [(pos, '#rrggbb')] interpolated in sRGB."""
    p = [s[0] for s in stops]
    c = np.array([[int(s[1][i:i + 2], 16) / 255 for i in (1, 3, 5)] for s in stops])
    return np.stack([np.interp(t, p, c[:, k]) for k in range(3)], -1).astype(np.float32)


def hexc(s): return np.array([int(s[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def mix(a, b, t): return a + (b - a) * np.clip(t, 0, 1)[..., None]


def mul(c, f): return c * f[..., None]


def normal_img(h, tile_m, strength=1.0):
    gx, gy = grad(h * strength / tile_m)
    n = np.stack([-gx, gy, np.ones_like(gx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n


def save_img(path, a, q):
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(path, quality=q, method=6)


def save_set(name, tile_m, h, albedo, rough, metal=0.0, ao=None, nstrength=1.0, ao_strength=1.0, qa=86, qn=90):
    os.makedirs(OUT, exist_ok=True)
    ao = horizon_ao(h, tile_m) if ao is None else ao
    ao = np.clip(ao, 0, 1) ** ao_strength
    orm = np.stack([ao, np.clip(rough, .04, 1) * np.ones((N, N)), np.clip(metal, 0, 1) * np.ones((N, N))], -1)
    save_img(f'{OUT}/{name}_albedo.webp', albedo, qa)
    save_img(f'{OUT}/{name}_nrm.webp', normal_img(h, tile_m, nstrength) * .5 + .5, qn)
    save_img(f'{OUT}/{name}_orm.webp', orm, 84)
    print(name, 'tile', tile_m, 'm', [os.path.getsize(f'{OUT}/{name}_{k}.webp') // 1024 for k in ('albedo', 'nrm', 'orm')], 'KB',
          'albedo mean', np.round(albedo.mean((0, 1)), 2), 'h range', round(float(h.max() - h.min()), 3), flush=True)
