"""Painters: fur coats, leather, metals, claws, teeth. Each returns (linear colour, bump gradient, ORM)."""
import numpy as np
from sculpt import F, Noise3, smoothstep, lerp
from pipeline import normalize, dot, strands, bump_from, hexc, mix, Locks

N1, N2, N3 = Noise3(11), Noise3(12), Noise3(13)


def soft(g, m):
    """Limit slopes so relief stays painterly instead of noisy."""
    l = np.sqrt(g[0] ** 2 + g[1] ** 2) + 1e-6
    k = m * np.tanh(l / m) / l
    return g[0] * k, g[1] * k


def coat(t, ctx):
    """Fur skin: overlapping locks, fine strands, markings supplied by the species module."""
    mod = ctx['mod']
    P, D = t.P, normalize(t.comb - t.Nm * dot(t.comb, t.Nm)[:, None])
    L = ctx['lock_len'](t.fur)
    furry = smoothstep(0.004, 0.05, t.fur)
    big, small = ctx['locks'], ctx['locks2']
    amp1 = np.clip(L * 0.085, 0, 0.0042) * furry * ctx.get('lock_amp', 1)
    amp2 = np.clip(L * 0.045, 0.0002, 0.0016) * furry * ctx.get('lock_amp', 1)
    sl = np.clip(L, 0.006, 0.03)

    def height(Q):
        a = big(Q, D, L)
        b = small(Q, D, L * 0.45)
        s = strands(N1, Q, D, 0.0011, sl, 7)
        return a[:, 0] * amp1 + b[:, 0] * amp2 + s * 0.00010 * (0.3 + furry), a, b, s
    e = F(0.0005)
    h0, a, b, s = height(P)
    gx = (height(P + t.X * e)[0] - h0) / e
    gy = (height(P + t.Y * e)[0] - h0) / e
    s2 = strands(N2, P, D, 0.0022, sl * 1.6, 9)
    ao = ctx['field'].ao(P, t.Nm)
    c = mod.markings(t, dict(big=a, small=b, s=s, s2=s2, D=D, ao=ao), ctx)
    # lock shading: dark roots tucked under the previous tip, lifted tips
    sh = 0.62 + 0.55 * np.clip(a[:, 0], 0, 1) + 0.16 * (b[:, 0] - 0.4) + 0.045 * a[:, 1]
    sh = lerp(1.0, sh, furry * ctx.get('lock_shade', 0.85)) * (1 + 0.075 * s * (0.35 + 0.65 * furry) + 0.05 * s2 * furry)
    c['col'] = c['col'] * np.clip(sh, 0.25, 1.6)[:, None]
    # a touch of painted occlusion keeps forms readable in flat light
    c['col'] = c['col'] * lerp(ctx.get('paint_ao', 0.62), 1.0, np.sqrt(ao))[:, None]
    g = soft((gx, gy), ctx.get('bump_max', 0.75))
    rough = np.clip(c.get('rough', 0.82) + 0.03 * s, 0.05, 1)
    aoo = ao * lerp(1.0, np.clip(0.65 + 0.5 * a[:, 0], 0, 1), furry)
    k = c.get('bump')
    if k is not None:
        g = (g[0] * c.get('fur_bump', 1) + k[0], g[1] * c.get('fur_bump', 1) + k[1])
    return c['col'], g, np.stack([aoo, np.broadcast_to(rough, aoo.shape), np.zeros_like(aoo)], 1).astype(F)


def skin_bump(t, cell=0.0016, amp=0.00022):
    """Pebbled leather of noses and pads."""
    def h(Q):
        n = N3(Q, cell)
        return amp * (np.abs(n) - 0.5 * np.abs(N1(Q, cell * 2.1)))
    return bump_from(t, h, 0.0004)


def leather(base, edge, stitch=True, width=0.022, tool=None, wear=0.6, rough=0.62):
    """Strap leather in (s, v) metres: burnished edges, stitching rows, optional tooled height(s, v)."""
    base, edge = hexc(base), hexc(edge)

    def paint(t, ctx):
        s, v = t.st[:, 0], t.st[:, 1]
        w = getattr(t.part, 'width', width)
        d = np.minimum(v, w - v)  # distance to edge, negative on the sides

        def parts(ds, dv):
            S, V = s + ds, v + dv
            D_ = np.minimum(V, w - V)
            h = 0.0006 * smoothstep(0.0, 0.0022, D_)
            st = 0
            if stitch:
                row = np.exp(-((D_ - 0.0032) / 0.0006) ** 2)
                dash = smoothstep(0.25, 0.45, np.abs(((S / 0.0042) % 1) - 0.5) * 2)
                st = row * (1 - dash)
                h = h - 0.0005 * np.exp(-((D_ - 0.0032) / 0.0011) ** 2) + st * 0.0007
            tl = 0
            if tool is not None:
                tl = tool(S, V, w)
                h = h - tl * 0.0007
            return h, st, tl
        e = 0.0003
        h0, st, tl = parts(0, 0)
        hs, hv = (parts(e, 0)[0] - h0) / e, (parts(0, e)[0] - h0) / e
        n = N1.fbm(t.P, 0.004, 3)
        n2 = N2.fbm(t.P, 0.018, 3)
        gr = skin_bump(t, 0.0012, 0.00013)[1]
        sd, vd = _dirs(t)
        g = (sd[0] * hs + vd[0] * hv + gr[0], sd[1] * hs + vd[1] * hv + gr[1])
        c = mix(np.tile(base, (len(s), 1)), edge, np.clip(smoothstep(0.0025, 0.0, d) * wear + 0.10 * n2 + 0.05 * n, 0, 1))
        c = c * (1 + 0.10 * n + 0.10 * n2)[:, None]
        c = c * (1 - 0.5 * np.clip(tl, 0, 1) * 0.8)[:, None] if tool is not None else c
        c = mix(c, hexc('#b79a6a'), np.clip(st, 0, 1) * 0.75) if stitch else c
        r = rough + 0.06 * n - 0.12 * smoothstep(0.003, 0, d)
        ao = np.clip(ctx['field'].ao(t.P, t.N) * 1.15, 0.3, 1)
        return c, soft(g, 1.2), np.stack([ao, r, np.zeros_like(r)], 1).astype(F)
    return paint


def _dirs(t):
    """Directions of painter axes (s, v) expressed in the texel tangent basis."""
    p = t.part
    if not hasattr(p, '_dirs'):
        tri = p.v[p.f]
        a, b = tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]
        ua, ub = p.pc[:, 1] - p.pc[:, 0], p.pc[:, 2] - p.pc[:, 0]
        det = ua[:, 0] * ub[:, 1] - ua[:, 1] * ub[:, 0]
        det = np.where(np.abs(det) < 1e-12, 1e-12, det)
        p._dirs = ((a * ub[:, 1:] - b * ua[:, 1:]) / det[:, None], (b * ua[:, :1] - a * ub[:, :1]) / det[:, None])
    # dP/ds and dP/dv per face; gradient directions are the same for near-orthonormal charts
    fa = t.fa if hasattr(t, 'fa') else None
    S, V = p._dirs
    S, V = normalize(S), normalize(V)
    S, V = S[t.fa], V[t.fa]
    return (dot(S, t.X), dot(S, t.Y)), (dot(V, t.X), dot(V, t.Y))


def metal(base, dark, rough=0.38, hfun=None, patina=None):
    """Aged metal; hfun(s, v) optional relief in painter metres."""
    base, dark = hexc(base), hexc(dark)

    def paint(t, ctx):
        s, v = t.st[:, 0], t.st[:, 1]
        n, n2 = N1.fbm(t.P, 0.003, 3), N2.fbm(t.P, 0.012, 3)
        cav = 0
        g = skin_bump(t, 0.0022, 0.00010)[1]
        if hfun is not None:
            e = 0.00025
            h0 = hfun(s, v)
            hs, hv = (hfun(s + e, v) - h0) / e, (hfun(s, v + e) - h0) / e
            sd, vd = _dirs(t)
            g = (g[0] + sd[0] * hs + vd[0] * hv, g[1] + sd[1] * hs + vd[1] * hv)
            cav = np.clip(-h0 / 0.0008, 0, 1)
        k = np.clip(0.30 + 0.22 * n2 + 0.12 * n + 0.7 * cav, 0, 1)
        c = mix(np.tile(base, (len(s), 1)), dark, k)
        if patina is not None:
            c = mix(c, hexc(patina), np.clip(0.9 * cav + 0.25 * n2 - 0.15, 0, 0.7))
        ao = np.clip(ctx['field'].ao(t.P, t.N) * 1.15, 0.3, 1)
        return c, soft(g, 1.5), np.stack([ao, np.clip(rough + 0.16 * k + 0.05 * n, 0.1, 1), 1 - 0.45 * k], 1).astype(F)
    return paint


def horn(root, tip, rough=0.35):
    """Claws, bills: s runs root to tip as 0..part.length."""
    root, tip = hexc(root), hexc(tip)

    def paint(t, ctx):
        u = np.clip(t.st[:, 0] / t.part.length, 0, 1)
        n = N1.fbm(t.P, 0.003, 2)
        v = t.st[:, 1]
        c = mix(np.tile(root, (len(u), 1)), tip, smoothstep(0.1, 0.9, u + 0.08 * n)) * (1 + 0.10 * n)[:, None]
        g = skin_bump(t, 0.0030, 0.00012)[1]
        return c, soft(g, 0.6), np.stack([lerp(0.55, 1, smoothstep(0, 0.25, u)), np.clip(rough + 0.08 * n, 0.1, 1), np.zeros_like(u)], 1).astype(F)
    return paint


def flat(c0, rough=0.5, var=0.08, bump=0.0):
    c0 = hexc(c0)

    def paint(t, ctx):
        n = N1.fbm(t.P, 0.004, 3)
        c = np.tile(c0, (len(n), 1)) * (1 + var * n)[:, None]
        g = skin_bump(t, 0.0018, bump)[1] if bump else None
        return c, g, np.stack([np.ones_like(n), np.clip(rough + 0.05 * n, 0, 1), np.zeros_like(n)], 1).astype(F)
    return paint


def eyelid(c0, edge='#0b0a0b'):
    """Closed lid: short nap, two soft creases and a dark lash line along the leading edge."""
    c0, edge = hexc(c0), hexc(edge)

    def paint(t, ctx):
        e = t.st[:, 1]
        q = (e - e.min()) / max(float(np.ptp(e)), 1e-6)
        Q = np.stack([t.st[:, 0] * 2.2, e * 0.5, np.zeros_like(e)], 1).astype(F)
        n, m = N1.fbm(Q, 0.0016, 3), N1.fbm(t.P, 0.004, 2)
        fold = np.exp(-np.square((q - 0.34 - 0.02 * m) / 0.022)) + 0.7 * np.exp(-np.square((q - 0.52 - 0.03 * m) / 0.026))
        c = np.tile(c0, (len(n), 1)) * (1 + 0.38 * n)[:, None] * (1 - 0.45 * np.clip(fold, 0, 1))[:, None]
        c = mix(c, edge, smoothstep(0.20, 0.13, q + 0.02 * n))
        g = skin_bump(t, 0.0012, 0.00022)[1]
        return c, g, np.stack([1 - 0.4 * np.clip(fold, 0, 1), np.clip(0.74 + 0.1 * n, 0, 1), np.zeros_like(n)], 1).astype(F)
    return paint


def tooth(t, ctx):
    u = np.clip(t.st[:, 0] / t.part.length, 0, 1)
    c = mix(np.tile(hexc('#a8895c'), (len(u), 1)), hexc('#e9dfc6'), smoothstep(0.0, 0.45, u))
    return c, None, np.stack([lerp(0.4, 1, u), np.full_like(u, 0.28), np.zeros_like(u)], 1).astype(F)


def iris_image(size, inner, outer, ring, pupil=0.36, slit=1.0, sclera='#1a1512', iris_r=0.62, glow=None, seed=3):
    """Painted eye disc: x, y in -1..1 over the visible cap."""
    r = np.random.default_rng(seed)
    y, x = np.mgrid[0:size, 0:size]
    x, y = (x + 0.5) / size * 2 - 1, (y + 0.5) / size * 2 - 1
    rr, a = np.hypot(x, y), np.arctan2(y, x)
    q = np.clip(rr / iris_r, 0, 2)
    fib = np.zeros_like(q)
    for f_ in (17, 29, 43, 71, 97):
        fib += np.sin(a * f_ + r.uniform(0, 6.28) + 2.0 * np.sin(q * r.uniform(3, 6) + r.uniform(0, 6))) / 5
    c = lerp(hexc(inner)[None, None], hexc(outer)[None, None], smoothstep(0.30, 0.95, q + 0.13 * fib)[..., None])
    c = c * (0.95 + 0.42 * fib * smoothstep(0.25, 0.6, q))[..., None]
    # light pools opposite the key, shadowed under the upper lid
    c = c * (1.10 - 0.55 * smoothstep(0.45, -0.75, y / iris_r))[..., None]
    c = lerp(c, hexc(ring)[None, None], smoothstep(0.80, 0.98, q)[..., None])
    c = lerp(c, hexc(sclera)[None, None], smoothstep(0.97, 1.05, q)[..., None])
    p = np.hypot(x / slit, y) / iris_r
    m = smoothstep(pupil + 0.035, pupil - 0.035, p)
    c = lerp(c, np.array([0.002, 0.002, 0.003])[None, None], m[..., None])
    srgb = np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 1e-6), 1 / 2.4) - 0.055)
    img = np.clip(srgb * 255, 0, 255).astype(np.uint8)
    e = None
    if glow is not None:
        k = (1 - m) * smoothstep(1.0, 0.75, q) * (0.35 + 0.65 * smoothstep(1.0, 0.35, q))
        e = np.clip(c * k[..., None] * glow, 0, 1)
        e = np.where(e <= 0.0031308, e * 12.92, 1.055 * np.power(np.maximum(e, 1e-6), 1 / 2.4) - 0.055)
        e = np.clip(e * 255, 0, 255).astype(np.uint8)
    return img, e


def eyeball(frame, R, sx=1, rings=(0.0, 0.22, 0.45, 0.68, 0.90, 1.12, 1.35), seg=16, bulge=0.05):
    """Front cap of an eyeball; +Z of the frame is the gaze. uv maps the cap to the iris disc."""
    V, U = [], []
    for i, th in enumerate(rings):
        for k in range(1 if i == 0 else seg):
            a = 2 * np.pi * k / seg
            r = R * (1 + bulge * np.exp(-(th / 0.42) ** 2))
            V.append((r * np.sin(th) * np.cos(a), r * np.sin(th) * np.sin(a), r * np.cos(th)))
            q = np.sin(min(th, 1.5))
            U.append((0.5 + 0.5 * q * np.cos(a), 0.5 - 0.5 * q * np.sin(a)))
    f = []
    for k in range(seg):
        f.append((0, 1 + k, 1 + (k + 1) % seg))
    for i in range(1, len(rings) - 1):
        a, b = 1 + (i - 1) * seg, 1 + i * seg
        for k in range(seg):
            k2 = (k + 1) % seg
            f += [(a + k, b + k, b + k2), (a + k, b + k2, a + k2)]
    V, f = np.array(V), np.array(f)
    W = frame.to_world(V)
    n = frame.dir(normalize(V))
    if sx < 0:
        W, n, f = W * [-1, 1, 1], n * [-1, 1, 1], f[:, ::-1]
    return W.astype(F), n.astype(F), np.array(U, F), f.astype(np.int32)
