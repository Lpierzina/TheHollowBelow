"""Falling water as one tiling map: r long strands, g fine threads, b froth. v runs with the time since the lip,
so the picture is drawn out by itself as the water gathers speed. Usage: python water.py"""
from texlib import *


def ridge(fx, fy, seed, octv=3, gain=.55, u=U, v=V):
    s, a, n = 0, 1, 0
    for o in range(octv):
        s = s + a * (1 - np.abs(perlin(fx << o, fy << o, seed + o * 31, u, v)) * 1.9); n += a; a *= gain
    return s / n


# strands sway sideways a little on their way down and part around gaps
sway = .030 * perlin(3, 2, 5) + .014 * perlin(7, 5, 6) + .005 * perlin(16, 14, 8)
u = (U + sway) % 1.0
r = .60 * norm01(ridge(7, 1, 11, 4, .6, u)) + .28 * norm01(ridge(19, 2, 21, 3, .6, u)) + .22 * norm01(fbm(4, 4, 3)) - .10
r = norm01(r, .5, 99.5)
g = norm01(ridge(34, 3, 41, 3, .7, (U + sway * 1.3) % 1.0)) * (.45 + .55 * norm01(perlin(6, 5, 43)))
g = norm01(g, 1, 99.7)
# froth: bubbles in clumps, three sizes
b = 0
for n, k, seed in ((26, 1.0, 51), (54, .7, 52), (104, .45, 53)):
    e, _, _ = cell_edges(jitter_pts(n, n, seed), (U + .012 * fbm(9, 3, seed + 5)) % 1.0, (V + .012 * fbm(9, 3, seed + 6)) % 1.0)
    b = b + k * sstep(0, .42 / n, e)
b = norm01(b * (.35 + .65 * norm01(fbm(5, 5, 57))), 1, 99.5)
im = np.stack([r, g, b], -1); im = Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype(np.uint8), 'RGB').resize((512, 512), Image.BOX)
im.save(os.path.join(OUT, 'waterfall.webp'), quality=88, method=6)
print(os.path.getsize(os.path.join(OUT, 'waterfall.webp')))
if '--look' in os.sys.argv:
    q = np.asarray(im); Image.fromarray(np.concatenate([np.concatenate([q[..., 0], q[..., 1]], 1), np.concatenate([q[..., 2], q[..., 0]], 1)], 0)).save(os.sys.argv[-1])
