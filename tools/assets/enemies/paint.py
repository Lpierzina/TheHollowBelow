"""Shared painting helpers: every enemy gets the same broken-colour, edge-lit, cavity-shaded finish."""
from sdfkit import *  # noqa: F401,F403


def rgb(h):
    """'#rrggbb' to sRGB floats."""
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], F) / 255


def tone(col, v):
    """Multiply value by v (N,) with a small warm/cool shift: lights go warmer, darks cooler."""
    v = np.asarray(v, F)[:, None]
    shift = 1 + (v - 1) * np.array([.12, 0.0, -.14], F)
    return col * v * shift


def edges(c, lo=.02, hi=.22):
    """Convex wear 0..1 from combined fine and wide curvature."""
    return sstep(lo, hi, np.maximum(c['curv'] * .9, c['cav']))


def crevice(c, lo=.02, hi=.22):
    return sstep(lo, hi, np.maximum(-c['curv'] * .9, -c['cav']))


def finish(c, base, rough, seed=0, freq=9, var=.16, edge=.3, cave=.5, edge_col=None, ao=.45):
    """Final painterly pass applied to every material."""
    P = c['P']; s = strokes(P, freq, seed)
    base = tone(base, 1 + (s - .5) * 2 * var + fbm(P, freq * .35, 3, seed=seed + 3) * var)
    e = edges(c); k = crevice(c)
    if edge_col is None:
        base = tone(base, 1 + e * edge)
    else:
        base = mix(base, edge_col, e * edge)
    base = tone(base, 1 - k * cave)
    base = tone(base, 1 - ao * (1 - c['ao']) ** 1.2)
    return clamp(base, .004, 1), clamp(rough + (s - .5) * .12 + k * .12 - e * .06, .08, 1)
