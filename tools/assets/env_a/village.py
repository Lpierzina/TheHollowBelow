"""Kit A: the mountain village of Stonehaven."""
from common import *

HOME = (.95, .50, .14)


# ---------------------------------------------------------------- walls and openings

def panel(b, x0, x1, y0, y1, z=0, mat='plaster', tint=(1, 1, 1), res=1.1, jit=0):
    """Infill facing +Z with its own texture offset, so tiling never lines up between bays."""
    r = b.r
    nx, ny = max(1, int(np.ceil((x1 - x0) / res))), max(1, int(np.ceil((y1 - y0) / res)))
    f, g = r.choice([-1, 1]), r.random(2)
    P, UV, C = [], [], []
    tone = b.shade(tint, .07)
    for j in range(ny + 1):
        for i in range(nx + 1):
            x, y = x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny
            edge = i in (0, nx) or j in (0, ny)
            P.append((x, y, z + (r.normal(0, jit) if jit and not edge else 0)))
            UV.append((g[0] + f * x, g[1] + y))
            C.append(tone * r.uniform(.90, 1.04))
    T = [q for j in range(ny) for i in range(nx) for a in [j * (nx + 1) + i] for q in ((a, a + 1, a + nx + 2), (a, a + nx + 2, a + nx + 1))]
    b.add(mat, P, T, UV, None if jit else np.tile(V3(0, 0, 1), (len(P), 1)), np.array(C))


def masonry(b, W, D, y0, y1, batter=.10, res=.9, jit=.022, tint=(1, 1, 1), quoins=True, mat='masonry', top=False):
    """Rubble storey: battered, uneven, with heavier corner stones."""
    r = b.r
    nx, nz, ny = max(2, int(round(W / res))), max(2, int(round(D / res))), max(2, int(round((y1 - y0) / res)))
    loop = [(-W / 2 + W * i / nx, D / 2, 0, 1) for i in range(nx)] + [(W / 2, D / 2 - D * i / nz, 1, 0) for i in range(nz)] + \
           [(W / 2 - W * i / nx, -D / 2, 0, -1) for i in range(nx)] + [(-W / 2, -D / 2 + D * i / nz, -1, 0) for i in range(nz)]
    loop.append(loop[0])
    m = len(loop)
    J = r.normal(0, jit, (ny + 1, m))
    J[:, -1] = J[:, 0]
    P, N, UV, C = [], [], [], []
    u = np.r_[0, np.cumsum([np.hypot(a[0] - c[0], a[1] - c[1]) for a, c in zip(loop, loop[1:])])]
    for j in range(ny + 1):
        t = j / ny
        for i, (x, z, a, c) in enumerate(loop):
            k = batter * (1 - t) ** 1.5
            P.append((x + np.sign(x) * k * (abs(x) / (W / 2)) + a * J[j, i], y0 + (y1 - y0) * t, z + np.sign(z) * k * (abs(z) / (D / 2)) + c * J[j, i]))
            UV.append((u[i], y0 + (y1 - y0) * t))
            C.append(np.array(tint) * (.86 + .14 * np.sin(1.7 * u[i] + 2.1 * j)) * r.uniform(.92, 1.04))
    T = [q for j in range(ny) for i in range(m - 1) for a in [j * m + i] for q in ((a, a + 1, a + m + 1), (a, a + m + 1, a + m))]
    b.add(mat, P, T, np.array(UV) + r.random(2), None, np.clip(np.array(C), 0, 1), flat=False)
    if top:
        b.add(mat, [(-W / 2, y1, D / 2), (W / 2, y1, D / 2), (W / 2, y1, -D / 2), (-W / 2, y1, -D / 2)], [(0, 1, 2), (0, 2, 3)], None, None, tint)
    if quoins:
        n = max(2, int(round((y1 - y0) / .52)))
        for sx in (-1, 1):
            for sz in (-1, 1):
                if quoins is not True and (sx, sz) not in quoins:
                    continue
                for j in range(n):
                    y = y0 + (y1 - y0) * (j + .5) / n
                    k = batter * (1 - (j + .5) / n) ** 1.5
                    a, c = (.62, .40) if j % 2 else (.40, .62)
                    b.stone((sx * (W / 2 + k - a / 2 + .07), y, sz * (D / 2 + k - c / 2 + .07)), (a, (y1 - y0) / n * 1.14, c), 'rock', 9, (.95, .90, .84), soft=.35, yaw=r.uniform(-4, 4), var=.10)


def pane(b, x0, x1, y0, y1, z, bright=1.0):
    """Warm window light: hot low centre fading to the corners."""
    P = [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), ((x0 + x1) / 2, y0 + (y1 - y0) * .42, z)]
    c = np.array([(.50, .17, .03), (.50, .17, .03), (.34, .10, .02), (.34, .10, .02), (1.0, .50, .13)]) * bright
    b.add('glow', P, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], None, None, np.clip(c, 0, 1))


def window(b, w=.72, h=.92, shutters=True, box=False, bright=1.0, grid=(2, 3), frame_mat='wood_aged', hood=False):
    """Window centred on x=0, sill at y=0, wall plane z=0."""
    r = b.r
    t = .085
    pane(b, -w / 2, w / 2, 0, h, .015, bright)
    for s in (-1, 1):
        b.bar((s * (w / 2 + t / 2), -.02, -.01), (s * (w / 2 + t / 2), h + .02, -.01), t, .11, (0, 0, 1), frame_mat, DARK)
    j = r.normal(0, .008, 4)
    b.bar((-w / 2 - t - .04, h + t * .5 + j[0], -.01), (w / 2 + t + .04, h + t * .5 + j[1], -.01), t * 1.2, .125, (0, 0, 1), frame_mat, DARK, caps=True)
    b.bar((-w / 2 - t - .07, -t * .5 + j[2], -.02), (w / 2 + t + .07, -t * .5 + j[3], -.02), t * 1.05, .195, (0, 0, 1), frame_mat, MID, caps=True)
    for i in range(1, grid[0]):
        x = -w / 2 + w * i / grid[0]
        b.bar((x, 0, .015), (x, h, .015), .036, .028, (0, 0, 1), frame_mat, DARK)
    for j in range(1, grid[1]):
        y = h * j / grid[1]
        b.bar((-w / 2, y, .015), (w / 2, y, .015), .028, .024, (0, 0, 1), frame_mat, DARK)
    if shutters:
        for s in (-1, 1):
            a = r.uniform(4, 26)
            with b.at(s * (w / 2 + t), 0, .085, ry=-s * a):
                b.bar((s * w * .26, -.02, .0), (s * w * .26 + r.normal(0, .006), h + .02, .0), w * .50, .032, (0, 0, 1), 'wood_planks', (.52, .62, .60), caps=True, back=True)
                for y in (.18, .78):
                    b.bar((s * .03, h * y, .031), (s * w * .49, h * y, .031), .065, .022, (0, 0, 1), tint=(.45, .54, .52))
    if box:                                              # flower box
        b.beam((-w / 2 - .02, -.20, .19), (w / 2 + .02, -.20, .19), .19, .17, 'wood_aged', seg=1, bev=.012, tint=WARM, ends='flat', bend=0)
        for i in range(5):
            leafy(b, (-w / 2 + w * (i + .5) / 5, -.10, .20 + r.uniform(-.02, .03)), .14, 4, tint=(.80, .92, .72))
        for i in range(5):
            c = [(1, .55, .42), (1, .86, .52), (.95, .95, .9)][i % 3]
            p = V3(-w / 2 + w * (i + .5) / 5 + r.uniform(-.04, .04), r.uniform(.0, .06), .24 + r.uniform(-.03, .05))
            b.add('plaster', [p + V3(-.028, 0, 0), p + V3(0, -.012, .028), p + V3(.028, 0, 0), p + V3(0, .028, .0)], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], None, None, np.array(c) * .9, flat=True)
    if hood:
        for s in (-1, 1):
            b.beam((s * (w / 2 + .05), h + .06, .05), (s * (w / 2 + .05), h + .26, .36), .06, .06, seg=1, bev=.01, tint=DARK, ends='flat', bend=0)
        lean_to(b, w + .42, .46, .26, h + .20, .03, 1)


def lean_to(b, W, out, rise, y, z, courses=2, tint=(1, 1, 1), sag=.02):
    """Small shingled pent roof growing out of a wall plane towards +Z."""
    hw = W / 2
    def S(t, k):
        return V3(-hw + W * k, y + rise * t - sag * np.sin(np.pi * k) - .02 * np.sin(np.pi * t), z + out * (1 - t))
    L = np.hypot(out, rise)
    roof_side(b, S, courses, max(2, int(round(W / .8))), tint, .035, .5, W)
    for k in (0, 1):
        b.beam(S(-.03, k) - V3(0, .02, 0), S(1, k) - V3(0, .02, 0), .05, .11, seg=1, bev=.01, tint=DARK, ends='flat', bend=0)


def door(b, w=1.0, h=2.05, arch=True, tint=(.60, .56, .52), light=True, step=True):
    """Plank door in a heavy frame; threshold on y=0, wall plane z=0."""
    r = b.r
    t = .16
    n = 5
    for i in range(n):
        x = -w / 2 + w * (i + .5) / n
        b.bar((x, .02, .0), (x, h, .0), w / n - .004, .045, (0, 0, 1), tint=tint, var=.16)
    for s in (-1, 1):
        b.beam((s * (w / 2 + t / 2), -.02, .05), (s * (w / 2 + t / 2), h + .02, .05), t, .20, seg=1, tint=DARK, bend=0, ends='none', up=(0, 0, 1))
        if arch:
            b.beam((s * (w / 2 + .02), h - .30, .06), (s * (w / 2 - .30), h + .02, .06), .11, .14, seg=1, tint=DARK, ends='none', bend=0, up=(0, 0, 1))
    b.beam((-w / 2 - t - .10, h + t * .55, .06), (w / 2 + t + .10, h + t * .55, .06), .24, t * 1.15, seg=1, tint=DARK, bend=0, ends='flat')
    for y in (.34, h - .42):
        b.plate((-w * .08, y, .046), (0, 0, 1), w * .80, .070, .010, nails=False)
        for x in (-.40, -.15, .10, .28):
            b.nail((x * w, y, .056), (0, 0, 1), .016)
    a = np.linspace(0, 2 * np.pi, 7, endpoint=False)
    b.tube(np.stack([np.cos(a) * .05 + w * .34, np.sin(a) * .05 + h * .47, a * 0 + .07], -1), .010, 3, closed=True)
    if light:                                            # little barred grille with light behind it
        pane(b, -.13, .13, h * .70, h * .70 + .22, .050, .9)
        for x in (-.065, 0, .065):
            b.tube([(x, h * .70 - .02, .062), (x, h * .70 + .24, .062)], .009, 3, cap=False)
    if step:
        b.block((0, -.06, .26), (w + .5, .16, .56), 'stone_carved', 0, bev=.03, tint=(.86, .84, .80), rough=1.1)


def twall(b, W, H, bays, th=.19, tint=DARK, fill='plaster', ftint=(1, .97, .92), rail=True, proud=.055, sill=True, plate=True, ends=(True, True), win=None):
    """Timber-framed wall in the plane z=0 facing +Z. bays: [(relative width, kind), ...].
    kinds: '.' plain, '/' '\\' brace, 'x' saltire, 'w' window, 'W' window with shutters, 'B' shutters + flower box, 'd' door, 'v' boards, 'k' knee pair."""
    r = b.r
    tot = sum(q for q, _ in bays)
    xs = np.r_[0, np.cumsum([q / tot for q, _ in bays])] * W - W / 2
    zc = proud - th * .5
    bk = dict(bend=.012, bev=.022, up=(0, 0, 1))
    def bar(p, q, w, o=0):
        j = r.normal(0, .010, 4)
        b.bar((p[0] + j[0], p[1], 0), (q[0] + j[1], q[1], 0), w * r.uniform(.90, 1.10), proud + o + .006 * r.random(), (0, 0, 1), tint=tint, var=.12)
    if sill:
        b.beam((-W / 2 - .02, th * .5, zc + .02), (W / 2 + .02, th * .5, zc + .02), th, th * 1.05, seg=max(2, int(W / 2.2)), tint=tint, ends='flat', bend=.010, bev=.022)
    if plate:
        b.beam((-W / 2 - .02, H - th * .5, zc + .01), (W / 2 + .02, H - th * .5, zc + .01), th, th * 1.05, seg=max(2, int(W / 2.2)), tint=tint, ends='flat', bend=.010, bev=.022)
    for i, x in enumerate(xs):
        if (i == 0 and not ends[0]) or (i == len(xs) - 1 and not ends[1]):
            continue
        k = 1.25 if i in (0, len(xs) - 1) else .95
        if k > 1:
            b.beam((x, 0, zc + .012), (x, H, zc + .012), th * k, th, seg=2, tint=tint, ends='none', **bk)
        else:
            bar((x, th * .9), (x, H - th * .9), th * k, .004)
    for (x0, x1, (q, k)) in zip(xs, xs[1:], bays):
        w = x1 - x0
        a, c = x0 + th * .42, x1 - th * .42
        y0, y1 = th * .85, H - th * .85
        boards = k == 'v'
        panel(b, a, c, y0, y1, 0, 'wood_planks' if boards else fill, (.78, .74, .70) if boards else ftint, 1.35, 0 if boards else .008)
        m = (a + c) / 2
        d = th * .82
        if k in '/\\x':
            if k in '/x':
                bar((a - .03, y0 - .02), (c + .03, y1 + .02), d, -.004)
            if k in '\\x':
                bar((c + .03, y0 - .02), (a - .03, y1 + .02), d, -.013)
        elif k == 'k':
            for s, e in ((a - .03, m - w * .02), (c + .03, m + w * .02)):
                bar((s, H * .45), (e, y1 + .03), d * .9, -.006)
        elif k in 'wWB':
            ww, hh = min(w - th - .20, .78) if win is None else win[0], (H * .42 if win is None else win[1])
            y = H * .36
            with b.at(m, y, .012):
                window(b, ww, hh, k in 'WB', k == 'B', r.uniform(.8, 1.0))
            if rail:
                bar((a - .02, y - .14), (c + .02, y - .14), d * .8, -.002)
        elif k == 'd':
            with b.at(m, .04, .03):
                door(b, min(w - th - .32, 1.05), min(H - .45, 2.05), step=False)
        if k == '.' and rail:
            bar((a - .02, H * .5), (c + .02, H * .5), d * .8, -.002)


def storey(b, W, D, y, H, front, right, back, left, **k):
    """Four timber walls; each corner post is drawn by the front and back walls only."""
    for ry, w, off, bays in ((0, W, D / 2, front), (180, W, D / 2, back), (90, D, W / 2, right), (-90, D, W / 2, left)):
        a = np.radians(ry)
        with b.at(np.sin(a) * off, y, np.cos(a) * off, ry=ry):
            twall(b, w, H, bays, ends=(ry in (0, 180),) * 2, **k)


def jetty(b, W, y, z, n=8, out=.34, tint=DARK):
    """Joist ends and corbels carrying an overhanging floor along +Z."""
    for i in range(n):
        x = -W / 2 + .14 + (W - .28) * i / (n - 1)
        b.beam((x, y - .10, z - .30), (x, y - .10, z + out + .06), .15, .19, seg=1, tint=tint, ends=('none', 'flat'), bend=0, bev=.024)
        if i in (0, n - 1) or (n > 6 and i == n // 2):
            b.beam((x, y - .78, z + .02), (x, y - .14, z + out - .02), .13, .13, seg=1, tint=tint, ends='none', bev=.02, bend=0)


def gable_end(b, sides, k, zs, mat='wood_planks', tint=(.74, .70, .66), base=0.0, hw=None, king=True, light=True, carve=False, drop=.10):
    """Close a gable following the actual roof curve; zs = +1 or -1 outward side."""
    ts = np.linspace(0, 1, 6)
    A = [sides[1](t, k) - V3(0, drop, 0) for t in ts]
    B = [sides[0](t, k) - V3(0, drop, 0) for t in ts]
    z = A[0][2]
    if hw is not None:                                   # clip to the wall width
        def clip(L):
            y = np.interp(-hw, [-abs(p[0]) for p in L], [p[1] for p in L])
            return [V3(np.sign(L[0][0]) * hw, y, z)] + [p for p in L if abs(p[0]) < hw - .01]
        A, B = clip(A), clip(B)
    P = [V3(-hw or 0, base, z), V3(hw or 0, base, z)] + A + B[::-1][1:]
    P = [p for i, p in enumerate(P) if i < 2 or p[1] > base + .01]
    c = V3(0, base + (A[-1][1] - base) * .35, z)
    Q = np.array(P + [c])
    m = len(P)
    T = [(i, (i + 1) % m, m) for i in range(m)]
    if zs < 0:
        T = [t[::-1] for t in T]
    uv = np.stack([Q[:, 0], Q[:, 1]], -1) + b.r.random(2)
    b.add(mat, Q, T, uv, np.tile(V3(0, 0, zs), (m + 1, 1)), np.clip(b.shade(tint, .05) * np.where(np.arange(m + 1) == m, 1.0, .88)[:, None], 0, 1))
    top = A[-1][1]
    zz = z + zs * .03
    if king:
        b.beam((0, base, zz), (0, top + .02, zz), .17, .13, seg=1, tint=DARK, ends='none', up=(0, 0, 1), bend=0)
        y = base + (top - base) * .56
        x = abs(np.interp(y, [p[1] for p in A], [p[0] for p in A]))
        b.beam((-x + .02, y, zz + zs * .02), (x - .02, y, zz + zs * .02), .16, .17, seg=2, tint=DARK, ends='none', bend=.008)
        for s in (-1, 1):
            b.beam((s * x * .92, base, zz - zs * .01), (s * .05, y, zz - zs * .01), .14, .12, seg=1, tint=DARK, ends='none', up=(0, 0, 1), bend=0)
    return z, top


def chimney(b, x, z, y0, y1, w=.85, d=.75, lean=(.06, .03), pots=1):
    """Crooked stone stack in three drifting lifts with a slab cap."""
    r = b.r
    ys = np.linspace(y0, y1, 4)
    for i in range(3):
        k = 1 - .11 * i
        c0 = V3(x + lean[0] * i * .5, ys[i] - .02, z + lean[1] * i * .5)
        c1 = V3(x + lean[0] * (i + 1) * .5 + r.uniform(-.03, .03), ys[i + 1] + .02, z + lean[1] * (i + 1) * .5)
        b.beam(c0, c1, w * k, d * k, 'masonry', seg=max(1, int((ys[i + 1] - ys[i]) / .9)), bev=.05, tint=(.95, .92, .88), rough=1.8, bend=0, ends=('none', 'flat'), up=(0, 0, -1))
    X, Z = x + lean[0] * 1.5, z + lean[1] * 1.5
    b.block((X, y1 + .06, Z), (w * 1.02, .14, d * 1.04), 'stone_carved', 0, bev=.03, tint=(.72, .70, .68), rough=1.5)
    for s in (-1, 1):
        for q in (-1, 1):
            b.stone((X + s * w * .30, y1 + .20, Z + q * d * .30), (.20, .20, .18), 'rock', 9, (.7, .68, .66))
    b.block((X, y1 + .33, Z), (w * .98, .09, d * .98), 'stone_carved', 0, bev=.025, tint=(.62, .60, .60), rough=1.6)
    b.block((X, y1 + .19, Z), (w * .44, .16, d * .44), 'rock', 0, bev=.02, tint=(.08, .07, .07), rough=0)


def balcony(b, W, D, y, H=1.0, brackets=.95):
    """Balcony on the wall plane z=0, projecting to +Z, deck top at y."""
    r = b.r
    n = max(3, int(round(D / .2)))
    for i in range(n):
        z = D * (i + .5) / n
        b.plank((-W / 2 - .03, y - .025, z), (W / 2 + .03, y - .025, z), D / n - .010, .05, tint=MID, bend=.003)
    for x in (np.linspace(-W / 2 + .12, W / 2 - .12, 3) if W > 2 else (-W / 2 + .12, W / 2 - .12)):
        b.beam((x, y - .13, -.1), (x, y - .13, D + .04), .12, .16, seg=1, tint=DARK, ends=('none', 'cut'), bend=0)
        if brackets:
            b.beam((x, y - brackets, .04), (x, y - .20, D * .78), .12, .12, seg=1, tint=DARK, ends='none', bev=.02, bend=0)
    for s in (-1, 1):
        b.beam((s * (W / 2 - .05), y - .16, D - .06), (s * (W / 2 - .05), y + H + .10, D - .06), .12, .12, seg=1, tint=DARK, bend=.004)
        b.beam((s * (W / 2 - .05), y + H, .02), (s * (W / 2 - .05), y + H, D - .06), .08, .09, seg=1, tint=MID, ends='none', bend=0)
        b.beam((s * (W / 2 - .05), y + .14, .02), (s * (W / 2 - .05), y + .14, D - .06), .06, .07, seg=1, tint=MID, ends='none', bend=0)
        for z in np.linspace(.22, D - .26, max(2, int(D / .28))):
            b.stick((s * (W / 2 - .05), y + .14, z), (s * (W / 2 - .05), y + H, z), .045)
    b.beam((-W / 2 + .02, y + H, D - .06), (W / 2 - .02, y + H, D - .06), .10, .10, seg=2, tint=MID, ends='none', bend=.008)
    b.beam((-W / 2 + .02, y + .14, D - .06), (W / 2 - .02, y + .14, D - .06), .07, .08, seg=1, tint=MID, ends='none', bend=0)
    k = int(W / .24)
    for i in range(1, k):
        x = -W / 2 + W * i / k
        if r.random() < .06:
            continue
        b.stick((x, y + .14, D - .06), (x + r.uniform(-.014, .014), y + H, D - .06), .052, tint=(.64, .62, .60))


def lamp_lo(b, x, y, z, s=1.0):
    """Economy hanging lamp for buildings (about 130 tris)."""
    with b.at(x, y, z, s=s):
        b.tube([(0, 0, 0), (0, -.09, 0)], .010, 3, cap=False)
        b.lathe([(.108, -.165), (.066, -.118), (.030, -.085), (0, -.075)], 6, tint=(.80, .76, .72))
        glass(b, [(.058, -.362), (.080, -.318), (.080, -.232), (.062, -.160)], 6)
        b.lathe([(0, -.420), (.086, -.418), (.090, -.382), (.056, -.360)], 6, tint=(.80, .76, .72))
        for i in range(3):
            q = 2 * np.pi * i / 3 + .5
            d = V3(np.cos(q), 0, np.sin(q))
            b.tube([d * .086 + [0, -.392, 0], d * .100 + [0, -.158, 0]], .0070, 3, cap=False, tint=(.9, .85, .8))


def bracket_lamp(b, x, y, z=0, out=.42, s=1.0):
    """Lamp on an iron bracket fixed to the wall plane z."""
    b.tube([(x, y - .20, z + .02), (x, y - .02, z + out * .5), (x, y, z + out)], .014, 4, tint=(.85, .82, .8))
    b.tube([(x, y, z + .02), (x, y, z + out + .03)], .014, 4, tint=(.85, .82, .8))
    b.plate((x, y - .09, z + .012), (0, 0, 1), .08, .30, .010, nails=False)
    lamp_lo(b, x, y - .01, z + out, s)


def crooked(lean=(.012, .008), amp=.05, ph=0):
    def f(P):
        P = P.copy()
        y = np.clip(P[:, 1], 0, None)
        k = np.clip(y / 1.5, 0, 1)
        P[:, 0] += lean[0] * y + amp * k * np.sin(.95 * y + ph + .35 * P[:, 2])
        P[:, 2] += lean[1] * y + amp * .8 * k * np.sin(.80 * y + ph * 1.7 + 1 + .30 * P[:, 0])
        P[:, 1] += amp * .5 * k * np.sin(.55 * P[:, 0] + ph) + amp * .35 * k * np.sin(.6 * P[:, 2] + ph * 2)
        return P
    return f


def gable_cols(b, W, D, y0, y1, rise, axis='z', over=.3):
    """Body box plus three stacked boxes approximating the roof wedge."""
    b.col(0, y0 + (y1 - y0) / 2, 0, W / 2, (y1 - y0) / 2, D / 2)
    for i in range(3):
        k = 1 - (i + .5) / 3
        h = rise / 3
        if axis == 'z':
            b.col(0, y1 + h * (i + .5), 0, (W / 2 + over) * k, h / 2, D / 2 + over)
        else:
            b.col(0, y1 + h * (i + .5), 0, W / 2 + over, h / 2, (D / 2 + over) * k)


# ---------------------------------------------------------------- foliage

def leafy(b, c, s, n=6, mat='leaf', tint=(1, 1, 1), up=.6):
    """Cluster of folded leaf blades radiating from a point."""
    r = b.r
    c = V3(c)
    for i in range(n):
        a = 2 * np.pi * (i + r.random() * .6) / n
        d = unit(V3(np.cos(a), up * r.uniform(.4, 1.6), np.sin(a)))
        sd = unit(np.cross(d, V3(0, 1, 0)))
        nn = np.cross(sd, d)
        L, w = s * r.uniform(.8, 1.3), s * r.uniform(.24, .34)
        tip = c + d * L - V3(0, L * .25, 0)
        m = c + d * L * .5
        P = np.array([c, m + sd * w + nn * w * .3, tip, m - sd * w + nn * w * .3])
        nr = unit(nn + d * .4)
        t = b.shade(tint, .18)
        uv = np.array([(0, 0), (w, L / 2), (0, L), (-w, L / 2)]) * [1, -1] + r.random(2)
        b.add(mat, P, [(0, 1, 2), (0, 2, 3)], uv, np.tile(nr, (4, 1)), np.array([t * .55, t, t, t]))
        b.add(mat, P, [(0, 2, 1), (0, 3, 2)], uv, np.tile(nr, (4, 1)), np.array([t * .5, t * .82, t * .85, t * .82]))


def bough(b, c, a, L, w, droop, tint, lift=.12):
    """Conifer bough: ridge line, serrated drooping skirts and a closed dark underside (16 tris)."""
    r = b.r
    d = V3(np.cos(a), 0, np.sin(a))
    s = V3(-np.sin(a), 0, np.cos(a))
    c = V3(c)
    dy = lambda t: lift * L * np.sin(np.pi * min(1, t * 1.1)) * .8 - droop * L * t ** 1.7
    ridge = [c + d * L * t + V3(0, dy(t), 0) for t in (0, .42, .78, 1.0)]
    def edge(sg):
        out = []
        for t, k in ((.20, .55), (.38, 1.0), (.50, .62), (.70, .80), (.80, .42)):
            kk = k * r.uniform(.86, 1.14)
            out.append(c + d * L * (t + (.05 if k > .7 else -.02)) + s * sg * w * kk + V3(0, dy(t) - w * kk * .55, 0))
        return out
    A, B = edge(1), edge(-1)
    P = ridge + A + B                                    # 0..3 ridge, 4..8 A, 9..13 B
    up = V3(0, 1, 0)
    N = [unit(up * 1.0 + d * .25)] * 3 + [unit(d + up * .5)] + [unit(up * .75 + s * .75 + d * .2)] * 5 + [unit(up * .75 - s * .75 + d * .2)] * 5
    def fan(e):
        return [(0, e, e + 1), (0, e + 1, 1), (1, e + 1, e + 2), (1, e + 2, e + 3), (1, e + 3, 2), (2, e + 3, e + 4), (2, e + 4, 3)]
    TA = fan(4)
    TB = [t[::-1] for t in fan(9)]
    Pn = np.array(P)
    q = np.cross(Pn[TA[1][1]] - Pn[TA[1][0]], Pn[TA[1][2]] - Pn[TA[1][0]])
    if q[1] < 0:
        TA, TB = [t[::-1] for t in TA], [t[::-1] for t in TB]
    t = b.shade(tint, .14)
    C = np.array([t * k for k in (.40, .78, .98, 1.12, .62, 1.0, .72, 1.05, .92, .62, 1.0, .72, 1.05, .92)])
    u0, v0 = r.random(2)
    UV = np.array([(u0 + (p - c) @ s, v0 - (p - c) @ d) for p in P])
    b.add('leaf', P, TA + TB, UV, N, np.clip(C, 0, 1))
    under = np.array([c + d * L * .08 - V3(0, .02, 0), A[1], A[3], ridge[3], B[3], B[1]]) - V3(0, .012, 0)
    T = [(0, 1, 5), (1, 2, 4), (1, 4, 5), (2, 3, 4)]
    if np.cross(under[1] - under[0], under[5] - under[0])[1] > 0:
        T = [k[::-1] for k in T]
    b.add('leaf', under, T, np.array([(u0 + (p - c) @ s, v0 - (p - c) @ d) for p in under]), np.tile(-up, (6, 1)), t * .34)


def pine(b, H, R, whorls, per, tint, trunk=.17, bare=.16, seed_lean=.02, droop=.42):
    r = b.r
    lx, lz = r.uniform(-1, 1, 2) * seed_lean * H
    ax = lambda y: V3(lx * (y / H) ** 2, y, lz * (y / H) ** 2)
    ys = np.linspace(-.12, H * .97, 7)
    b.tube([ax(max(y, 0)) * [1, 0, 1] + V3(0, y, 0) for y in ys], [trunk * (1.5 if i == 0 else 1 - .93 * i / 6) + .004 for i in range(7)], 7, 'bark', (1, .95, .9))
    for k in range(4):                                   # root flare
        a = k * 1.7 + r.random()
        d = V3(np.cos(a), 0, np.sin(a))
        b.tube([d * trunk * .6 + V3(0, .30, 0), d * trunk * 1.7 + V3(0, .06, 0), d * trunk * 2.7 - V3(0, .06, 0)], [trunk * .50, trunk * .38, trunk * .12], 4, 'bark', (.9, .85, .8), cap=False)
    for k in range(3):                                   # dead snags below the crown
        a = r.random() * 6.28
        y = H * bare * r.uniform(.45, .95)
        d = V3(np.cos(a), -.10, np.sin(a))
        b.tube([ax(y), ax(y) + d * r.uniform(.45, .8)], [.026, .006], 3, 'bark', (.8, .78, .76), cap=False)
    rot0 = 0
    for i in range(whorls):
        t = i / (whorls - 1)
        y = H * (bare + (1 - bare - .035) * t ** .80)
        reach = R * (1 - t) ** .78 * (1 if i % 2 else .86) + R * .15
        n = max(4, int(round(per * (1 - t * .50))))
        rot0 += 2.4
        for j in range(n):
            a = rot0 + 2 * np.pi * (j + r.uniform(-.18, .18)) / n
            L = reach * r.uniform(.80, 1.14)
            bough(b, ax(y) + V3(0, r.uniform(-.10, .10) * (1 - t) * H * .05, 0), a, L, min(L * .40, 2 * np.pi * reach / n * .40) + .03, droop * (1.08 - .80 * t), np.array(tint) * (.78 + .24 * t), .10 + .42 * t)
    top = ax(H * .945)
    b.lathe([(H * .010, H * .90), (H * .016, H * .915), (H * .006, H * .96), (0, H * 1.0)], 5, 'leaf', np.array(tint) * 1.05, c=(top[0], 0, top[2]))
    b.col(0, H * .5, 0, trunk * 1.1, H * .5, trunk * 1.1)


@prop(grime=.15, ao=.8)
def pine_a(b, r):
    pine(b, 11.5, 2.40, 17, 7.6, (.74, .90, .84), trunk=.21)


@prop(grime=.15, ao=.8)
def pine_b(b, r):
    pine(b, 9.2, 2.10, 15, 7.8, (.84, .92, .74), trunk=.18, bare=.10, seed_lean=.05, droop=.50)


@prop(grime=.15, ao=.8)
def pine_small(b, r):
    pine(b, 3.6, 1.10, 13, 6.6, (.92, 1, .80), trunk=.075, bare=.05, droop=.36)


@prop(grime=.3)
def bush(b, r):
    for (x, y, z, s) in ((0, .34, 0, .95), (.38, .26, .18, .70), (-.36, .28, .12, .74), (.05, .24, -.38, .68)):
        b.stone((x, y, z), (s * .86, s * .80, s * .80), 'leaf', 16, (.26, .31, .26), soft=.95)
    n = 96
    k = np.arange(n) + .5
    ph, th = np.arccos(1 - 1.42 * k / n), np.pi * (1 + 5 ** .5) * k
    for a, p in zip(th, ph):
        d = V3(np.cos(a) * np.sin(p), np.cos(p), np.sin(a) * np.sin(p))
        c = V3(0, .30, 0) + d * V3(.60, .44, .56) * r.uniform(.74, 1.06)
        c[1] = max(c[1], .05)
        sd = unit(np.cross(d, V3(r.normal(), 1, r.normal())))
        o = unit(d + V3(0, .55, 0) + sd * r.normal(0, .3))
        L, w = r.uniform(.24, .36), r.uniform(.09, .135)
        tip = c + o * L
        m = c + o * L * .45
        sd = unit(np.cross(o, d + V3(.01, .02, 0)))
        nn = unit(d + V3(0, .4, 0))
        P = np.array([c, m + sd * w + nn * .02, tip, m - sd * w + nn * .02])
        t = b.shade((.95, 1, .86), .20) * (.70 + .34 * max(0, d[1]))
        uv = np.array([(0, 0), (w, L * .45), (0, L), (-w, L * .45)]) * [1, -1] + r.random(2)
        T = np.array([(0, 1, 2), (0, 2, 3)])
        if np.cross(P[1] - P[0], P[2] - P[0]) @ nn < 0:
            T = T[:, ::-1]
        b.add('leaf', P, T, uv, np.tile(nn, (4, 1)), np.clip(np.array([t * .5, t, t * 1.1, t]), 0, 1))
        b.add('leaf', P, T[:, ::-1], uv, np.tile(nn, (4, 1)), np.clip(np.array([t * .45, t * .8, t * .9, t * .8]), 0, 1))
    b.meta['nocollide'] = True


def blades(b, n, rad, h, w, tint, mat='grass', curve=.5):
    r = b.r
    for i in range(n):
        a, q = r.random() * 6.28, rad * np.sqrt(r.random())
        c = V3(np.cos(a) * q, -.02, np.sin(a) * q)
        a2 = a + r.normal(0, .7)
        d = V3(np.cos(a2), 0, np.sin(a2))
        s = V3(-d[2], 0, d[0]) * w * r.uniform(.7, 1.2)
        H = h * r.uniform(.6, 1.15) * (1 - .35 * q / rad)
        k = curve * r.uniform(.5, 1.4) * H
        pts = [c, c + d * k * .22 + V3(0, H * .55, 0), c + d * k * .95 + V3(0, H * .97, 0)]
        P = np.array([pts[0] - s, pts[0] + s, pts[1] - s * .8, pts[1] + s * .8, pts[2]])
        T = np.array([(0, 1, 3), (0, 3, 2), (2, 3, 4)])
        nn = unit(np.cross(P[1] - P[0], P[2] - P[0]))
        up = unit(nn * .55 + V3(0, 1, 0))
        t = b.shade(tint, .20)
        C = np.clip(np.array([t * .42, t * .42, t * .85, t * .85, t * 1.15]), 0, 1)
        uv = np.stack([[-w, w, -w, w, 0], [0, 0, H * .5, H * .5, H]], -1) * .10 + r.random(2)
        b.add(mat, P, T, uv, np.tile(up, (5, 1)), C)
        b.add(mat, P, T[:, ::-1], uv, np.tile(up, (5, 1)), C * .8)


@prop(grime=0, ao=.6)
def grass_tuft(b, r):
    blades(b, 24, .22, .40, .012, (.92, 1, .80))
    blades(b, 14, .27, .24, .013, (1, .98, .80), curve=.8)
    b.meta['nocollide'] = True


@prop(grime=0, ao=.7)
def fern(b, r):
    n = 9
    for i in range(n):
        a = 2 * np.pi * (i + r.uniform(-.2, .2)) / n
        d, s = V3(np.cos(a), 0, np.sin(a)), V3(-np.sin(a), 0, np.cos(a))
        L, H = r.uniform(.55, .80), r.uniform(.34, .52)
        m = 6
        mid = [d * L * t + V3(0, H * np.sin(np.pi * t * .78) * 1.05, 0) for t in np.linspace(.04, 1, m + 1)]
        P, C, T = [], [], []
        t0 = b.shade((.88, 1, .82), .16)
        for j in range(m):                               # paired pinnae as a serrated ribbon
            q = (j + .5) / m
            w = .155 * np.sin(np.pi * min(1, .22 + q * .80)) ** .8
            c0, c1 = mid[j], mid[j + 1]
            o = len(P)
            tip = c0 + (c1 - c0) * .95
            P += [c0, c1, tip + s * w - V3(0, w * .30, 0), tip - s * w - V3(0, w * .30, 0)]
            C += [t0 * (.42 + .4 * q), t0 * (.5 + .4 * q), t0 * (.85 + .25 * q), t0 * (.85 + .25 * q)]
            T += [(o, o + 2, o + 1), (o, o + 1, o + 3)]
        P, C, T = np.array(P), np.clip(np.array(C), 0, 1), np.array(T)
        if np.cross(P[T[0][1]] - P[T[0][0]], P[T[0][2]] - P[T[0][0]])[1] < 0:
            T = T[:, ::-1]
        uv = np.stack([P @ s, -(P @ d)], -1) + r.random(2)
        N = np.tile(unit(V3(0, 1, 0) + d * .2), (len(P), 1))
        b.add('leaf', P, T, uv, N, C)
        b.add('leaf', P, T[:, ::-1], uv, N, C * .75)
    b.meta['nocollide'] = True


# ---------------------------------------------------------------- houses

@prop()
def house_a(b, r):
    """Broad house: rubble ground floor, jettied upper floor, balcony, ridge along X with a front dormer gable."""
    W, D, h1, h2 = 6.4, 5.2, 2.45, 2.35
    masonry(b, W, D, -.3, h1)
    with b.at(0, 0, D / 2 + .05):
        with b.at(-1.0, .12, .02):
            door(b, 1.05, 2.02)
        for x in (1.35, 2.35):
            with b.at(x, 1.0, .02):
                window(b, .56, .74, False, grid=(2, 2))
        bracket_lamp(b, .05, 2.0, .02, .36)
    with b.at(W / 2 + .05, 1.0, .3, ry=90):
        window(b, .62, .74, False, grid=(2, 2))
    with b.at(-W / 2 - .05, 1.0, .9, ry=-90):
        window(b, .62, .74, False, grid=(2, 2))
    with b.at(0, 0, -D / 2 - .05, ry=180):
        for x in (-1.9, 1.9):
            with b.at(x, 1.05, .02):
                window(b, .56, .70, False, grid=(2, 2))
        for j in range(3):                               # stacked logs under the rear overhang
            for i in range(6 - j):
                b.log((-.62 + i * .22 + j * .11, .11 + j * .19, .06), (-.62 + i * .22 + j * .11, .11 + j * .19, .48), .105, None, 7, 1)
    W2, D2 = W + .30, D + .62
    jetty(b, W2, h1 + .10, D / 2, 9, .30)
    with b.at(ry=180):
        jetty(b, W2, h1 + .10, D / 2, 5, .30)
    storey(b, W2, D2, h1 + .08, h2, [(1.1, '/'), (1.2, 'W'), (1.1, 'd'), (1.2, 'W'), (1.1, '\\')], [(1, '\\'), (1.1, 'W'), (1, '/')], [(1, '/'), (1.2, 'w'), (1.2, '.'), (1, '\\')], [(1, '\\'), (1.1, 'W'), (1, '/')])
    with b.at(0, h1 + .08, D2 / 2):
        balcony(b, 3.7, 1.05, .0)
    top = h1 + h2 + .10
    rise = 2.9
    with b.at(0, top, 0, ry=90):
        S = gable_roof(b, D2, W2, rise, over=.48, gover=.42, sag=.13, flare=.16, loose=2)
        for k, z in ((.42 / (W2 + .84), -1), (1 - .42 / (W2 + .84), 1)):
            gable_end(b, S, k, z, hw=D2 / 2, base=-.12)
    # dormer
    with b.at(-.2, top + .55, D2 / 2 - 1.35):
        dw = 1.7
        with b.at(0, 0, 1.12):
            twall(b, dw, 1.05, [(1, 'w')], th=.14, win=(.70, .66), rail=False)
        for s in (-1, 1):
            panel_side(b, s * dw / 2, 0, 1.05, -.6, 1.10, s)
        with b.at(0, 1.05, .25):
            S2 = gable_roof(b, dw, 2.0, .95, over=.24, gover=.18, sag=.03, flare=.06, loose=1, course=.5, barge_w=.14)
            gable_end(b, S2, 1 - .30 / 2.36, 1, hw=dw / 2, base=-.06, king=False)
    chimney(b, 2.15, -.75, top + .9, top + rise + .95, .82, .74, (.10, .05))
    b.warp(crooked((.010, -.006), .055, .4))
    gable_cols(b, W, D, 0, h1, 0.01, 'x', 0)
    b.cols = b.cols[:1]
    b.col(0, h1 + h2 / 2 + .05, 0, W2 / 2 + .05, h2 / 2 + .05, D2 / 2 + .05)
    b.col(0, h1 + .55, D2 / 2 + .52, 1.85, .60, .55)
    for i in range(3):
        k = 1 - (i + .5) / 3
        b.col(0, top + rise / 3 * (i + .5), 0, W2 / 2 + .42, rise / 6, (D2 / 2 + .48) * k)
    b.col(-1.0, .05, D / 2 + .34, .78, .08, .30, walk=True)


def panel_side(b, x, y0, z0, z1, h, s):
    P = np.array([(x, y0 - .3, z0), (x, y0 - .3, z1), (x, y0 + h, z1), (x, y0 + h, z0)])
    T = [(0, 1, 2), (0, 2, 3)] if s > 0 else [(0, 2, 1), (0, 3, 2)]
    b.add('wood_planks', P, T, P[:, [2, 1]] + b.r.random(2), np.tile(V3(s, 0, 0), (4, 1)), (.62, .58, .55))


@prop()
def house_b(b, r):
    """Tall narrow gable-front house with a top-floor balcony tucked under the gable and a side chimney."""
    W, D, h1, h2 = 4.6, 6.0, 2.5, 2.4
    masonry(b, W, D, -.3, h1)
    with b.at(0, 0, D / 2 + .05):
        with b.at(.85, .12, .02):
            door(b, 1.0, 2.0)
        with b.at(-.95, .95, .02):
            window(b, .80, .85, True)
        bracket_lamp(b, -.05, 2.05, .02, .34)
    for s in (-1, 1):
        with b.at(s * (W / 2 + .05), 1.05, -.6 * s, ry=90 * s):
            window(b, .55, .70, False, grid=(2, 2))
    with b.at(-.4, 0, -D / 2 - .05, ry=180):
        with b.at(0, .12, .02):
            door(b, .92, 1.92, arch=False)
    W2, D2 = W + .56, D + .60
    jetty(b, W2, h1 + .10, D / 2, 7, .30)
    storey(b, W2, D2, h1 + .08, h2, [(1, 'x'), (1.35, 'B'), (1.35, 'B'), (1, 'x')], [(1, '/'), (1.2, 'W'), (1, '.'), (1.2, 'w'), (1, '\\')], [(1, '/'), (1.4, 'w'), (1, '\\')], [(1, '/'), (1.2, 'w'), (1, '.'), (1.2, 'W'), (1, '\\')])
    top = h1 + h2 + .10
    rise = 3.5
    with b.at(0, top, 0):
        S = gable_roof(b, W2, D2, rise, over=.46, gover=.75, sag=.15, flare=.18, loose=2)
        gl = D2 + 1.5
        z, _ = gable_end(b, S, 1 - .75 / gl, 1, hw=W2 / 2, base=-.12, king=False)
        gable_end(b, S, .75 / gl, -1, hw=W2 / 2, base=-.12)
        with b.at(0, .12, z):
            with b.at(0, 0, .01):
                door(b, .82, 1.72, arch=False, step=False)
            for s in (-1, 1):
                b.beam((s * .95, -.2, .03), (s * .55, 2.1, .03), .15, .12, seg=1, tint=DARK, ends='none', up=(0, 0, 1), bend=0)
            balcony(b, 2.5, .72, .02, H=.85, brackets=.52)
            bracket_lamp(b, .74, 1.62, .02, .26, .8)
    chimney(b, -W2 / 2 - .30, -.9, -.1, top + rise * .92, 1.05, .95, (.10, .02))
    b.warp(crooked((-.012, .010), .06, 2.1))
    b.col(0, h1 / 2, 0, W / 2 + .06, h1 / 2, D / 2 + .06)
    b.col(0, h1 + h2 / 2 + .05, 0, W2 / 2 + .05, h2 / 2 + .05, D2 / 2 + .05)
    for i in range(3):
        b.col(0, top + rise / 3 * (i + .5), 0, (W2 / 2 + .46) * (1 - (i + .5) / 3), rise / 6, D2 / 2 + .75)
    b.col(-W2 / 2 - .25, 4, -.9, .52, 4.1, .5)
    b.col(.85, .05, D / 2 + .34, .76, .08, .30, walk=True)


@prop()
def house_c(b, r):
    """L-shaped cottage: two-storey gable block with a low shingled wing and outside stair landing."""
    W, D, h1, h2 = 4.8, 4.8, 2.35, 2.15
    masonry(b, W, D, -.3, h1)
    with b.at(-.55, 0, D / 2 + .05):
        with b.at(0, .12, .02):
            door(b, 1.0, 1.98)
        with b.at(0, 0, .02):
            for s in (-1, 1):
                b.beam((s * .72, 1.55, .04), (s * .72, 2.22, .78), .10, .10, seg=1, tint=DARK, ends='none', bend=0)
            lean_to(b, 1.9, .95, .46, 2.18, .02, 2)
    with b.at(1.45, .95, D / 2 + .07):
        window(b, .72, .80, True)
    with b.at(-.9, 1.05, -D / 2 - .05, ry=180):
        window(b, .56, .70, False, grid=(2, 2))
    W2, D2 = W + .34, D + .34
    storey(b, W2, D2, h1 + .06, h2, [(1, '\\'), (1.25, 'B'), (1, '.'), (1.25, 'W'), (1, '/')], [(1, '/'), (1.2, 'W'), (1.2, '.'), (1, '\\')], [(1, '/'), (1.2, 'w'), (1.2, 'w'), (1, '\\')], [(1, '/'), (1.2, 'w'), (1, '\\')])
    top = h1 + h2 + .08
    rise = 3.0
    with b.at(0, top, 0):
        S = gable_roof(b, W2, D2, rise, over=.44, gover=.40, sag=.12, flare=.16, loose=2)
        gl = D2 + .8
        z, _ = gable_end(b, S, 1 - .40 / gl, 1, hw=W2 / 2, base=-.12, mat='plaster', tint=(1, .97, .92))
        gable_end(b, S, .40 / gl, -1, hw=W2 / 2, base=-.12)
    # wing
    ww, wd, wh = 3.6, 3.7, 2.1
    with b.at(W / 2 + ww / 2 - .1, 0, -.35):
        masonry(b, ww, wd, -.3, 1.0, res=1.0, quoins=False)
        with b.at(0, .98, wd / 2):
            twall(b, ww, wh - .92, [(1, '/'), (1.5, 'w'), (1, '\\')], win=(.80, .60), rail=False)
        with b.at(0, .98, -wd / 2, ry=180):
            twall(b, ww, wh - .92, [(1, '/'), (1.2, '.'), (1, '\\')], rail=False)
        with b.at(ww / 2, .98, 0, ry=90):
            twall(b, wd, wh - .92, [(1, '\\'), (1.4, 'w'), (1, '/')], win=(.70, .60), rail=False)
        with b.at(0, wh + .13, 0, ry=90):
            S = gable_roof(b, wd, ww + .1, 1.75, over=.40, gover=.36, sag=.08, flare=.10, loose=3)
            gable_end(b, S, 1 - .41 / (ww + .82), 1, hw=wd / 2, base=-.16)
        with b.at(.2, 0, 0):
            chimney(b, .35, -.55, wh + .7, wh + 2.75, .72, .66, (-.08, .04))
    with b.at(W / 2 + .55, 0, wd / 2 - .28):             # log stack against the wing
        for j in range(3):
            for i in range(5 - j):
                b.log((-.3 + i * .21 + j * .105, .11 + j * .18, .02), (-.3 + i * .21 + j * .105, .11 + j * .18, .46), .10, None, 7, 1)
    b.warp(crooked((.012, .006), .055, 4.2))
    b.col(0, h1 / 2, 0, W / 2 + .06, h1 / 2, D / 2 + .06)
    b.col(0, h1 + h2 / 2, 0, W2 / 2 + .05, h2 / 2 + .1, D2 / 2 + .05)
    for i in range(3):
        b.col(0, top + rise / 3 * (i + .5), 0, (W2 / 2 + .44) * (1 - (i + .5) / 3), rise / 6, D2 / 2 + .4)
    x = W / 2 + ww / 2 - .1
    b.col(x, wh / 2, -.35, ww / 2, wh / 2, wd / 2 + .04)
    b.col(x + .15, wh + .5, -.35, ww / 2 + .2, .5, wd / 2 * .8)
    b.col(x + .15, wh + 1.35, -.35, ww / 2 + .2, .38, wd / 2 * .35)
    b.col(-.55, .05, D / 2 + .34, .76, .08, .30, walk=True)
    b.col(W / 2 + .62, .3, wd / 2 - .02, .62, .32, .26)


def log_wall(b, W, H, n, z=0, tint=(.86, .82, .78), gaps=()):
    """Squared-log wall facing +Z; courses broken around openings [(x0, x1, y0, y1)]."""
    for j in range(n):
        y = H * (j + .5) / n
        segs = [(-W / 2 - .16, W / 2 + .16)]
        for x0, x1, y0, y1 in gaps:
            if y0 - .02 < y < y1 + .02:
                segs = [q for a, c in segs for q in ((a, min(c, x0)), (max(a, x1), c)) if q[1] - q[0] > .12]
        for a, c in segs:
            b.beam((a, y, z - .10), (c, y + b.r.uniform(-.012, .012), z - .10), .24, H / n * 1.01, seg=max(1, int((c - a) / 3.4)), tint=tint, ends='flat', bend=.010, bev=.035, var=.14)


@prop()
def quarters(b, r):
    """Miners' bunkhouse: long squared-log building on a rubble footing, deep eaves, two stoves."""
    W, D, H = 12.0, 5.0, 2.55
    masonry(b, W + .1, D + .1, -.35, .42, batter=.08, res=1.3, quoins=False, top=True)
    n = 7
    op = [(-4.6, -3.7), (-2.9, -2.0), (2.0, 2.9), (3.7, 4.6)]
    wy, wh = .92, .80
    gaps = [(a, c, wy - .05, wy + wh + .05) for a, c in op] + [(-.66, .66, -.1, 2.12)]
    with b.at(0, .42, D / 2):
        log_wall(b, W, H, n, gaps=gaps)
        for a, c in op:
            with b.at((a + c) / 2, wy, -.02):
                window(b, .74, wh, True)
        with b.at(0, .02, -.04):
            door(b, 1.05, 2.0)
        bracket_lamp(b, -1.15, 1.95, .02, .36)
        bracket_lamp(b, 1.15, 1.95, .02, .36)
    with b.at(0, .42, -D / 2, ry=180):
        log_wall(b, W, H, n, gaps=[(-3.4, -2.5, wy - .05, wy + wh + .05), (2.5, 3.4, wy - .05, wy + wh + .05)])
        for x in (-2.95, 2.95):
            with b.at(x, wy, -.02):
                window(b, .74, wh, False)
    for s in (-1, 1):
        with b.at(s * W / 2, .42, 0, ry=90 * s):
            log_wall(b, D, H, n, gaps=[(-.45, .45, wy - .05, wy + wh + .05)])
            with b.at(0, wy, -.02):
                window(b, .74, wh, True)
    rise = 2.7
    top = .42 + H + .02
    with b.at(0, top, 0, ry=90):
        S = gable_roof(b, D, W, rise, over=.75, gover=.62, sag=.16, flare=.14, loose=5, m=10)
        for k, z in ((.55 / (W + 1.24), -1), (1 - .55 / (W + 1.24), 1)):
            gable_end(b, S, k, z, hw=D / 2, base=-.08)
    for x in (-3.4, 3.1):
        chimney(b, x, -.8, top + 1.1, top + rise + .75, .68, .62, (.06, -.04))
    # porch stoop, boot bench and hanging tools give scale
    lean = D / 2 + .1
    with b.at(0, 0, lean):
        b.block((0, .10, .55), (2.2, .24, .9), 'stone_carved', 0, bev=.05, tint=(.85, .83, .8), rough=1.4)
        b.block((0, .30, .32), (1.7, .20, .5), 'stone_carved', 0, bev=.04, tint=(.9, .88, .85), rough=1.4)
        for x in (-3.75, 3.3):
            b.plank((x - .75, .48, .30), (x + .75, .48, .30), .34, .06, tint=WARM, mat='wood_aged', board=False, seg=2)
            for s in (-1, 1):
                b.beam((x + s * .55, 0, .30), (x + s * .55, .46, .30), .28, .09, seg=1, tint=DARK, ends='none')
        with b.at(5.2, .05, .06, rx=-7):
            pick(b, 1.05)
        with b.at(5.55, .02, .10, rx=-8, rz=3):
            shovel_(b, 1.25)
    b.warp(crooked((.004, .004), .035, 1.0))
    b.col(0, (.42 + H) / 2, 0, W / 2 + .12, (.42 + H) / 2, D / 2 + .10)
    for i in range(3):
        b.col(0, top + rise / 3 * (i + .5), 0, W / 2 + .6, rise / 6, (D / 2 + .7) * (1 - (i + .5) / 3))
    b.col(0, .11, lean + .55, 1.1, .11, .45, walk=True)
    b.col(0, .30, lean + .30, .85, .10, .26, walk=True)
    for x in (-3.75, 3.3):
        b.col(x, .25, lean + .3, .75, .25, .17, walk=True)


def carved_gable(b, y, W, z, s=1.0):
    """Lodge emblem without antlers: a rayed sun-and-peak carving under the ridge."""
    P, T = [], []
    n = 12
    with b.at(0, y, z, rx=90, s=s):
        b.lathe([(.46, 0), (.46, .05), (.38, .085), (.36, .05), (.20, .05), (.17, .09), (0, .11)], 12, 'wood_aged', (1, .90, .74), crease=30)
    for k in range(n):
        a = 2 * np.pi * k / n
        d = V3(np.cos(a), np.sin(a), 0)
        L = (.86 if k % 2 == 0 else .68) * s
        q = V3(-d[1], d[0], 0) * .075 * s
        o = V3(0, y, z)
        P = np.array([o + d * .44 * s + q, o + d * .44 * s - q, o + d * .56 * s + [0, 0, .055 * s], o + d * L])
        b.add('wood_aged', P, [(0, 2, 3), (2, 1, 3)], np.stack([(P - o) @ q * 9, (P - o) @ d], -1) + b.r.random(2), None, (1, .88, .70), flat=True)


@prop()
def lodge(b, r):
    """Expedition hall, 16 x 10 m: stone plinth, great timber frame, carved front gable, full-width porch."""
    W, D, h0, H = 10.0, 13.4, .75, 3.6                   # hall runs along Z, porch adds the rest
    zc = -1.3
    with b.at(0, 0, zc):
        masonry(b, W + .5, D + .5, -.4, h0, batter=.12, res=1.6, quoins=False, top=True)
        kw = dict(th=.28, proud=.08)
        bays_side = [(1.1, '/'), (1.2, 'w'), (1, '.'), (1.2, 'w'), (1, '.'), (1.2, 'w'), (1.1, '\\')]
        for ry, w, off, bays in ((0, W, D / 2, [(1.3, 'x'), (1.3, 'w'), (1.9, '.'), (1.3, 'w'), (1.3, 'x')]), (180, W, D / 2, [(1.2, '/'), (1.3, 'w'), (1.4, '.'), (1.3, 'w'), (1.2, '\\')]), (90, D, W / 2, bays_side), (-90, D, W / 2, bays_side)):
            a = np.radians(ry)
            with b.at(np.sin(a) * off, h0, np.cos(a) * off, ry=ry):
                twall(b, w, H, bays, ends=(ry in (0, 180),) * 2, win=(1.0, 1.55), rail=True, **kw)
        top, rise = h0 + H + .05, 5.2
        with b.at(0, top, 0):
            S = gable_roof(b, W, D, rise, over=1.0, gover=1.25, sag=.22, flare=.34, loose=3, m=9, thick=.06, barge_w=.34)
            gl = D + 2.5
            z, tp = gable_end(b, S, 1 - 1.25 / gl, 1, hw=W / 2, base=-.15, king=False, mat='wood_planks')
            gable_end(b, S, 1.25 / gl, -1, hw=W / 2, base=-.15)
            # front gable frame
            b.beam((-W / 2 + .3, .05, z + .10), (W / 2 - .3, .05, z + .10), .30, .34, seg=5, tint=DARK, ends='none')
            for s in (-1, 1):
                b.beam((s * 3.3, .1, z + .08), (s * .35, tp - .75, z + .08), .30, .24, seg=2, tint=DARK, ends='none', up=(0, 0, 1))
                with b.at(s * 1.05, .62, z + .05):
                    window(b, .72, .95, False)
            b.beam((0, .1, z + .06), (0, 1.75, z + .06), .26, .22, seg=1, tint=DARK, ends='none', up=(0, 0, 1))
            carved_gable(b, 2.62, 0, z + .12, 1.0)
            for s, k in ((1, 1.0), (-1, 0.0)):           # crossed ridge finials
                p = S[0](1, k)
                for q in (-1, 1):
                    b.beam(p + V3(q * .42, -.55, s * .10), p + V3(-q * .34, .62, s * .10), .16, .10, seg=2, tint=DARK, up=(0, 0, 1), bend=.01)
    fz = zc + D / 2
    # great double door and porch
    with b.at(0, h0 + .02, fz + .08):
        for s in (-1, 1):
            with b.at(s * .60, 0, 0):
                door(b, 1.12, 2.55, arch=False, step=False)
    pd = 2.9
    n = 13
    for i in range(n):
        zz = fz + .25 + (pd - .1) * (i + .5) / n
        b.plank((-W / 2 - .2, h0 - .035, zz), (W / 2 + .2, h0 - .035, zz), pd / n - .012, .07, tint=MID, seg=4, bend=.004)
    for x in (-4.9, -2.45, 2.45, 4.9):
        z1 = fz + pd - .05
        b.stone((x, .15, z1), (.72, .95, .72), 'rock', 14, (.9, .87, .83), yaw=0)
        b.beam((x, .45, z1), (x, h0 + 2.95, z1), .30, .30, seg=3, tint=MID, ends='none')
        b.strap((x, h0 + .35, z1), (0, 1, 0), .305, .305, .10, .012, up=(0, 0, 1))
        for s in (-1, 1):
            if abs(x + s * .9) < 4.6:
                b.beam((x, h0 + 2.25, z1), (x + s * .78, h0 + 2.95, z1), .16, .16, seg=2, tint=DARK, ends='none', up=(0, 0, 1), bend=.04)
    b.beam((-W / 2 - .3, h0 + 3.05, fz + pd - .05), (W / 2 + .3, h0 + 3.05, fz + pd - .05), .30, .32, seg=5, tint=MID)
    b.beam((-W / 2 - .1, h0 - .16, fz + pd - .05), (W / 2 + .1, h0 - .16, fz + pd - .05), .24, .22, seg=4, tint=DARK)
    lean_to(b, W + 1.1, pd + .55, .95, h0 + 3.12, fz + .02, 7, sag=.06)
    for x0, x1 in ((-4.9, -2.45), (2.45, 4.9)):
        for y in (.95, .30):
            b.beam((x0 + .1, h0 + y, fz + pd - .05), (x1 - .1, h0 + y, fz + pd - .05), .12, .12, seg=2, tint=MID, ends='none', bend=.01)
        for q in (.28, .72):
            b.beam((x0 + (x1 - x0) * q - .45, h0 + .32, fz + pd - .05), (x0 + (x1 - x0) * q + .45, h0 + .95, fz + pd - .05), .10, .07, seg=1, tint=DARK, ends='none', up=(0, 0, 1), bend=0)
            b.beam((x0 + (x1 - x0) * q + .45, h0 + .32, fz + pd - .06), (x0 + (x1 - x0) * q - .45, h0 + .95, fz + pd - .06), .10, .07, seg=1, tint=DARK, ends='none', up=(0, 0, 1), bend=0)
    for x in (-3.65, -1.25, 1.25, 3.65):
        lamp_lo(b, x, h0 + 2.90, fz + pd - .05, 1.15)
    for i in range(4):                                   # broad entry steps
        b.block((0, h0 - .10 - .19 * i - .08, fz + pd + .22 + .34 * i), (3.6 + .16 * i, .20, .44), 'stone_carved', 0, bev=.035, tint=(.92, .90, .86), rough=1.5, seg=2)
    chimney(b, W / 2 + .45, zc - 2.0, -.2, top + rise * .80, 1.7, 1.5, (-.12, .06))
    b.warp(crooked((.002, .003), .045, .7))
    b.col(0, h0 / 2 - .1, zc + .0, W / 2 + .3, h0 / 2 + .1, D / 2 + .3, walk=True)
    b.col(0, h0 + H / 2, zc, W / 2 + .1, H / 2, D / 2 + .1)
    for i in range(3):
        b.col(0, top + rise / 3 * (i + .5), zc, (W / 2 + 1) * (1 - (i + .5) / 3), rise / 6, D / 2 + 1.25)
    b.col(0, h0 - .10, fz + .25 + pd / 2, W / 2 + .2, .10, pd / 2, walk=True)
    for x in (-4.9, -2.45, 2.45, 4.9):
        b.col(x, h0 + 1.4, fz + pd - .05, .17, 1.6, .17)
    for s in (-1, 1):
        b.col(s * 3.68, h0 + .5, fz + pd - .05, 1.2, .5, .08)
    for i in range(4):
        b.col(0, h0 - .18 - .19 * i, fz + pd + .22 + .34 * i, 1.8 + .08 * i, .10, .22, walk=True)
    b.col(W / 2 + .45, 4, zc - 2.0, .85, 4.3, .75)
    b.meta['doorAt'] = [0, h0, round(fz + .1, 2)]


@prop()
def elder_house(b, r):
    """Elder's house: tall cross-gabled roof, round-cornered stone bay with lit windows, lantern porch."""
    W, D, h1, h2 = 6.6, 5.6, 2.6, 2.3
    masonry(b, W, D, -.35, h1, batter=.16)
    with b.at(0, 0, -D / 2 - .05, ry=180):
        with b.at(.2, .12, .02):
            door(b, .95, 1.95, arch=False)
        for x in (-1.9, 2.1):
            with b.at(x, 1.05, .02):
                window(b, .56, .72, False, grid=(2, 2))
    W2, D2 = W + .4, D + .4
    storey(b, W2, D2, h1 + .06, h2, [(1, '/'), (1.2, 'B'), (1.8, '.'), (1.2, 'B'), (1, '\\')], [(1, '/'), (1.2, 'W'), (1.2, 'W'), (1, '\\')], [(1, '/'), (1.2, 'w'), (1, '.'), (1.2, 'w'), (1, '\\')], [(1, '/'), (1.2, 'W'), (1, '.'), (1, '\\')])
    top, rise = h1 + h2 + .10, 3.5
    with b.at(0, top, 0, ry=90):
        S = gable_roof(b, D2, W2, rise, over=.50, gover=.50, sag=.14, flare=.20, loose=2)
        for k, z in ((.5 / (W2 + 1), -1), (1 - .5 / (W2 + 1), 1)):
            gable_end(b, S, k, z, hw=D2 / 2, base=-.12)
    # projecting stone and timber bay with its own steep gable
    bw, bd = 2.9, 1.25
    with b.at(0, 0, D / 2 + bd / 2 - .02):
        masonry(b, bw, bd, -.35, 2.45, batter=.10, res=.8)
        with b.at(0, .16, bd / 2 + .06):
            door(b, 1.15, 2.1)
        with b.at(0, 2.45, bd / 2 + .12):
            twall(b, bw + .24, 2.75, [(1, '\\'), (1.7, 'W'), (1, '/')], win=(1.05, 1.25))
        for s in (-1, 1):
            with b.at(s * (bw / 2 + .12), 2.45, 0, ry=90 * s):
                twall(b, bd + .24, 2.75, [(1, 'x')], rail=False, ends=(False, False))
    with b.at(0, 5.20, D / 2 - .55):
        S = gable_roof(b, bw + .24, 4.3, 2.6, over=.42, gover=.38, sag=.08, flare=.16, loose=2)
        z, tp = gable_end(b, S, 1 - .56 / 5.06, 1, hw=(bw + .24) / 2, base=-.10, king=False, mat='plaster', tint=(1, .97, .92))
        for s in (-1, 1):
            b.beam((s * 1.45, -.02, z + .04), (s * .12, tp - .5, z + .04), .18, .14, seg=1, tint=DARK, ends='none', up=(0, 0, 1), bend=0)
        carved_gable(b, .92, 0, z + .05, .55)
    with b.at(0, 0, D / 2 + bd):
        for s in (-1, 1):
            bracket_lamp(b, s * 1.05, 2.10, .08, .38, 1.05)
            with b.at(s * 2.35, .95, -bd + .10):
                window(b, .72, .88, True, box=True)
        for i in range(2):
            b.block((0, .02 - .16 * i, .52 + .32 * i), (1.9 + .3 * i, .18, .50), 'stone_carved', 0, bev=.035, tint=(.9, .88, .85), rough=1.4)
    for s in (-1, 1):
        with b.at(s * (W / 2 + .07), 1.05, .3, ry=90 * s):
            window(b, .66, .80, False)
    chimney(b, -2.2, -.9, top + 1.2, top + rise + 1.0, .95, .85, (-.10, .06), 1)
    chimney(b, 2.55, -1.2, top + .8, top + rise + .45, .66, .60, (.09, .02), 1)
    # climbing ivy on the left corner
    for i in range(40):
        y = r.uniform(.1, 4.2)
        x = -W / 2 - .10 - .10 * (y > h1)
        leafy(b, (x + r.uniform(-.02, .04) - (0), y, D / 2 + .16 + .10 * (y > h1) - r.random() ** 2 * 1.3 * (1 - y / 6)), .15, 2, tint=(.72, .84, .66), up=.2)
    b.warp(crooked((-.008, .004), .055, 3.3))
    b.col(0, h1 / 2, 0, W / 2 + .08, h1 / 2, D / 2 + .08)
    b.col(0, h1 + h2 / 2, 0, W2 / 2 + .05, h2 / 2 + .1, D2 / 2 + .05)
    b.col(0, 2.6, D / 2 + bd / 2, bw / 2 + .12, 2.6, bd / 2 + .12)
    for i in range(3):
        b.col(0, top + rise / 3 * (i + .5), 0, W2 / 2 + .5, rise / 6, (D2 / 2 + .5) * (1 - (i + .5) / 3))
        b.col(0, 5.2 + 2.6 / 3 * (i + .5), D / 2 + .3, 1.9 * (1 - (i + .5) / 3), 2.6 / 6, 1.4)
    b.col(0, .0, D / 2 + bd + .62, 1.05, .11, .45, walk=True)


@prop()
def smithy(b, r):
    """Open-sided forge: stone hearth and hood, anvil, bellows, quench trough under a heavy shingle roof."""
    W, D, H = 5.6, 4.4, 2.75
    b.block((0, -.06, 0), (W + .6, .16, D + .6), 'cobble', 0, bev=.05, tint=(.92, .9, .88), seg=4, rough=.8)
    for x in (-W / 2, 0, W / 2):
        for z in (-D / 2, D / 2):
            if x == 0 and z > 0:
                continue
            b.block((x, .12, z), (.42, .34, .42), 'stone_carved', 1, bev=.04, tint=(.85, .83, .8), rough=1.2)
            b.beam((x, .26, z), (x, H, z), .26, .26, seg=3, tint=MID, ends='none')
            for s in (-1, 1):
                if abs(x + s) < W / 2 and not (x == 0 and z < 0):
                    b.beam((x, H - .75, z), (x + s * .72, H - .02, z), .14, .14, seg=2, tint=DARK, ends='none', up=(0, 0, 1), bend=.03)
            if z > 0:
                b.beam((x, H - .75, z), (x, H - .02, z - .72), .14, .14, seg=2, tint=DARK, ends='none', bend=.03)
    for z in (-D / 2, D / 2):
        b.beam((-W / 2 - .45, H + .12, z), (W / 2 + .45, H + .12, z), .27, .28, seg=5, tint=MID, bend=.02)
    for x in (-W / 2, 0, W / 2):
        b.beam((x, H + .10, -D / 2 - .1), (x, H + .10, D / 2 + .1), .22, .24, seg=3, tint=DARK)
    # back wall
    with b.at(0, 0, -D / 2):
        masonry(b, W - .2, .42, 0, 1.15, batter=.03, res=1.1, quoins=False, top=True)
        for i in range(5):
            y = 1.25 + i * .30
            b.plank((-W / 2 + .1, y, .0), (W / 2 - .1, y + r.uniform(-.02, .02), .0), .285, .045, up=(0, 0, 1), tint=(.70, .67, .64), seg=3)
    with b.at(0, H + .37, 0, ry=90):
        S = gable_roof(b, D, W, 2.1, over=.72, gover=.55, sag=.12, flare=.14, loose=5)
        for k, z in ((.5 / (W + 1.1), -1), (1 - .5 / (W + 1.1), 1)):
            gable_end(b, S, k, z, hw=D / 2, base=-.05)
    # forge
    fx, fz = -1.35, -1.25
    with b.at(fx, 0, fz):
        masonry(b, 1.7, 1.25, 0, .82, batter=.05, res=.6, top=False, quoins=False)
        for (x, z, l, a) in ((0, .56, 1.76, 0), (0, -.56, 1.76, 0), (.80, 0, 1.25, 1), (-.80, 0, 1.25, 1)):
            b.block((x, .87, z), (l, .13, .20) if not a else (.20, .13, l), 'stone_carved', 0 if not a else 2, bev=.03, tint=(.78, .76, .74), rough=1.2)
        b.stone((0, .80, 0), (1.45, .22, 1.0), 'rock', 16, (.16, .14, .14), yaw=0, soft=.7)
        for i in range(9):
            a, q = i * 2.4, .12 + .035 * i
            c = V3(np.cos(a) * q * 1.25, .91 + .02 * r.random(), np.sin(a) * q)
            hot = i % 2 == 0
            b.stone(c, (.19, .11, .16), 'rock', 9, (.20, .17, .16))
        for i in range(7):                               # glowing shards between the coals; the game adds the flames
            a, q = i * 2.4 + 1, .06 + .045 * i
            c = V3(np.cos(a) * q * 1.2, .90, np.sin(a) * q)
            h = r.uniform(.10, .30) * (1 - q)
            P = np.array([c + V3(-.06, 0, .03), c + V3(.06, 0, .03), c + V3(0, 0, -.06), c + V3(r.uniform(-.03, .03), h * .16, 0)])
            b.add('glow', P, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], None, None, np.array([(1, .24, .03), (1, .24, .03), (.9, .18, .02), (1, .62, .18)]))
        P = np.array([(np.cos(t) * .52, .895, -np.sin(t) * .34) for t in np.linspace(0, 2 * np.pi, 10, endpoint=False)] + [(0, .925, 0)])
        b.add('glow', P, [(i, (i + 1) % 10, 10) for i in range(10)], None, None, np.array([(.22, .03, .004)] * 10 + [(1, .36, .06)]))
        # hood and flue
        for s in (-1, 1):
            b.beam((s * .76, .92, -.52), (s * .76, 1.75, -.52), .18, .18, 'masonry', seg=1, bev=.02, tint=(.9, .88, .85), ends='none')
        ring = lambda y, w, d, zz: np.array([(-w, y, d + zz), (w, y, d + zz), (w, y, -d + zz), (-w, y, -d + zz)])
        R = [ring(1.62, .92, .66, 0), ring(1.76, .94, .68, 0), ring(2.62, .40, .36, -.12), ring(2.95, .36, .32, -.12)]
        for A, B, mt in ((R[0], R[1], (.95, .92, .9)), (R[1], R[2], (.80, .77, .75)), (R[2], R[3], (.8, .77, .75))):
            for i in range(4):
                j = (i + 1) % 4
                q = np.array([A[i], A[j], B[j], B[i]])
                b.add('iron_worn', q, [(0, 1, 2), (0, 2, 3)], None, None, mt)
        b.add('iron_worn', np.array([*R[0]]), [(0, 2, 1), (0, 3, 2)], None, None, (.12, .10, .10))
        for i in range(4):
            j = (i + 1) % 4
            for t in (.2, .5, .8):
                p = R[1][i] + (R[1][j] - R[1][i]) * t + (0, -.07, 0)
                b.bolt(p, np.cross((0, 1, 0), R[1][i] - R[1][j]) * -1, .022, .015, sides=4)
        chimney(b, 0, -.12, 2.9, 6.1, .92, .84, (.07, .03))
        # bellows: ribbed leather lung between two boards, pumped by a pole
        with b.at(1.45, .98, -.05, rz=6):
            for y, k in ((.17, 1), (-.17, 1)):
                P = np.array([(-.52, y, 0), (-.18, y, .27), (.22, y, .31), (.46, y, .16), (.46, y, -.16), (.22, y, -.31), (-.18, y, -.27)])
                m = len(P)
                Q = np.vstack([P, P + [0, .035, 0]])
                T = [(0, i + 1, i) for i in range(1, m - 1)] + [(m, m + i, m + i + 1) for i in range(1, m - 1)] + [q for i in range(m) for q in ((i, (i + 1) % m, m + (i + 1) % m), (i, m + (i + 1) % m, m + i))]
                b.add('wood_aged', Q, T, Q[:, [2, 0]] + r.random(2), None, WARM, flat=True)
            L = np.array([(-.48, 0), (-.18, .24), (.22, .28), (.43, .14), (.43, -.14), (.22, -.28), (-.18, -.24)])
            ys = np.linspace(-.14, .17, 7)
            for j in range(6):
                a, c = (1, .88) if j % 2 == 0 else (.88, 1)
                A = np.stack([L[:, 0] * a, np.full(7, ys[j]), L[:, 1] * a], -1)
                B = np.stack([L[:, 0] * c, np.full(7, ys[j + 1]), L[:, 1] * c], -1)
                Q = np.vstack([A, B])
                b.add('canvas', Q, [q for i in range(7) for q in ((i, (i + 1) % 7, 7 + (i + 1) % 7), (i, 7 + (i + 1) % 7, 7 + i))], None, None, (.42, .28, .20))
            b.tube([(-.50, 0, 0), (-.66, -.02, 0)], [.06, .032], 6)
            b.beam((.40, .22, 0), (.95, .34, 0), .05, .05, seg=1, tint=WARM)
            for s in (-1, 1):
                b.beam((.1, -1.0, s * .30), (.1, .05, s * .34), .09, .09, seg=1, tint=DARK, ends='none')
    # anvil on a banded stump
    with b.at(.75, 0, .35, ry=18):
        b.log((0, .02, 0), (0, .56, 0), .27, .25, 10, 1, tint=(.95, .9, .85))
        for y in (.14, .46):
            b.lathe([(.262, y - .022), (.274, y - .018), (.274, y + .018), (.262, y + .022)], 10, tint=(.8, .77, .75), crease=60)
        b.block((0, .60, 0), (.34, .08, .22), 'iron_worn', 0, bev=.015, tint=(.85, .83, .82), rough=.3)
        b.block((0, .67, 0), (.18, .10, .13), 'iron_worn', 1, bev=.02, tint=(.85, .83, .82), rough=.3)
        b.block((.02, .77, 0), (.46, .12, .15), 'iron_worn', 0, bev=.012, tint=(1, 1, 1), rough=.2)
        b.tube([(-.20, .775, 0), (-.34, .785, 0), (-.47, .805, 0)], [.062, .042, .010], 7, tint=(1, 1, 1))
        with b.at(.06, .845, 0, rz=90, ry=30):
            hammer(b, .36, .14)
    # quench trough, coal heap, hanging tools
    with b.at(1.95, 0, -1.35):
        for s in (-1, 1):
            b.plank((-.55, .25, s * .22), (.55, .25, s * .22), .40, .045, up=(0, 0, 1), tint=DARK)
            b.plank((s * .53, .25, -.2), (s * .53, .25, .2), .40, .045, up=(1, 0, 0), tint=DARK)
            b.strap((s * .32, .25, 0), (1, 0, 0), .50, .42, .05, .008, bev=.01)
        b.add('water_plain', [(-.52, .37, .2), (.52, .37, .2), (.52, .37, -.2), (-.52, .37, -.2)], [(0, 1, 2), (0, 2, 3)], None, None, (1, 1, 1))
    with b.at(-2.35, 0, .45):
        b.stone((0, .02, 0), (.95, .55, .85), 'rock', 16, (.20, .19, .20), soft=.3)
        for i in range(5):
            b.stone((r.uniform(-.4, .4), .16 + r.uniform(0, .08), r.uniform(-.3, .3)), (.2, .14, .17), 'rock', 9, (.26, .25, .27))
    b.beam((.6, 2.02, -D / 2 + .08), (2.5, 2.02, -D / 2 + .08), .06, .05, 'iron_worn', bev=.01, seg=1, tint=(.85, .8, .78), rough=.2, bend=0)
    for x in (.8, 1.1, 1.4):                             # tongs
        for s in (-1, 1):
            b.tube([(x + s * .035, 1.35, -D / 2 + .13), (x - s * .012, 1.80, -D / 2 + .13), (x + s * .020, 1.93, -D / 2 + .13)], .010, 4, cap=False)
        b.tube([(x, 2.05, -D / 2 + .09), (x, 1.92, -D / 2 + .15)], .008, 3, cap=False)
    for x in (1.75, 2.05):
        with b.at(x, 2.02, -D / 2 + .13, rz=180):
            hammer(b, .40, .15)
    # horseshoe sign on the front post and a lamp
    lamp_lo(b, 1.4, H + .0, D / 2, 1.1)
    lamp_lo(b, -1.4, H + .0, D / 2, 1.1)
    a = np.linspace(-.25, np.pi + .25, 9)
    b.tube(np.stack([np.cos(a) * .16 + W / 2, 1.95 - np.sin(a) * .20, a * 0 + D / 2 + .15], -1), .026, 4, squash=.5, up=(0, 0, 1))
    b.warp(crooked((.006, .004), .035, 5.0))
    b.meta['fire'] = [fx, 1.05, fz]
    b.meta['anvil'] = [.75, .84, .35]
    b.col(0, -.05, 0, W / 2 + .3, .07, D / 2 + .3, walk=True)
    b.col(0, 1.4, -D / 2, W / 2, 1.4, .24)
    for x in (-W / 2, W / 2):
        b.col(x, 1.4, D / 2, .18, 1.4, .18)
    b.col(fx, .47, fz, .92, .47, .68)
    b.col(fx, 2.6, fz - .1, .6, 1.0, .5)
    b.col(.15, .65, fz - .05, .62, .65, .36)
    b.col(.75, .42, .35, .30, .42, .28)
    b.col(1.95, .24, -1.35, .60, .24, .28)
    b.col(-2.35, .15, .45, .42, .15, .36)
    for i in range(3):
        b.col(0, H + .3 + .7 * (i + .5), 0, W / 2 + .55, .35, (D / 2 + .7) * (1 - (i + .5) / 3))


@prop()
def shop(b, r):
    """Merchant stall: counter, shelves, patched awning, goods."""
    W, D, H = 3.6, 2.4, 2.5
    for x in (-W / 2, W / 2):
        b.beam((x, 0, D / 2), (x, H - .28, D / 2), .14, .14, seg=3)
        b.beam((x, 0, -D / 2), (x, H + .42, -D / 2), .16, .16, seg=3)
        b.beam((x, H - .34, D / 2 + .1), (x, H + .40, -D / 2 - .1), .11, .13, seg=2, tint=DARK)
        b.beam((x, .95, -D / 2), (x, .95, D / 2), .09, .11, seg=1, tint=DARK, ends='none')
        b.beam((x, 1.0, -D / 2 + .1), (x, 2.0, D / 2 - .15), .07, .08, seg=1, tint=DARK, ends='none')
    b.beam((-W / 2 - .15, H - .30, D / 2), (W / 2 + .15, H - .30, D / 2), .12, .14, seg=3, tint=MID)
    b.beam((-W / 2 - .15, H + .42, -D / 2), (W / 2 + .15, H + .42, -D / 2), .13, .14, seg=3, tint=MID)
    b.beam((-W / 2 - .1, H + .08, 0), (W / 2 + .1, H + .08, 0), .10, .11, seg=2, tint=DARK)
    # striped awning built from sewn strips
    n = 9
    W3 = W + .5
    for i in range(n):
        x0, x1 = -W3 / 2 + W3 * i / n, -W3 / 2 + W3 * (i + 1) / n
        col = (.34, .52, .50) if i % 2 else (.92, .86, .74)
        ph = i * .9
        def fn(u, v, x0=x0, x1=x1, ph=ph):
            x = x0 + (x1 - x0) * u
            z = -D / 2 - .15 + (D + .85) * min(v / .88, 1)
            y = H + .56 - (.86) * min(v / .88, 1) ** 1.08 - .06 * np.sin(np.pi * min(v / .88, 1) * 2) ** 2
            if v > .88:
                q = (v - .88) / .12
                y -= .24 * q * (1 - .45 * abs(2 * u - 1) ** 2)
                z += .015 * np.sin(ph) + .02 * q
            return x, y + .022 * np.sin(np.pi * u) - .03 * np.cos(x * 1.8), z
        b.cloth(fn, 2, 6, x1 - x0, D + 1.2, tint=col, flip=True, thick=.010)
    # counter
    for i in range(6):
        x0 = -W / 2 + .1 + (W - .2) * i / 6
        b.plank((x0 + .28, .06, D / 2 - .16), (x0 + .28, .92, D / 2 - .16), .54, .04, up=(0, 0, 1), tint=(.84, .78, .70), board=False, mat='wood_planks')
    for k in range(3):
        b.beam((-W / 2 - .12, .96, D / 2 - .36 + k * .22), (W / 2 + .12, .96, D / 2 - .36 + k * .22), .21, .065, seg=3, tint=(1, .92, .80), bev=.014, bend=.006)
    b.beam((-W / 2, .10, D / 2 - .12), (W / 2, .10, D / 2 - .12), .08, .14, seg=1, tint=DARK, ends='none')
    # back shelves
    for i in range(6):
        y = .22 + i * .36
        b.plank((-W / 2, y, -D / 2 + .02), (W / 2, y, -D / 2 + .02), .345, .035, up=(0, 0, 1), tint=(.66, .62, .58), seg=2)
    for y in (1.15, 1.72):
        b.plank((-W / 2 + .1, y, -D / 2 + .22), (W / 2 - .1, y, -D / 2 + .22), .34, .035, tint=MID, seg=2)
    tones = ((.50, .36, .28), (.36, .46, .44), (.62, .54, .42), (.40, .30, .26), (.30, .38, .30))
    for i in range(9):
        with b.at(-1.5 + i * .37 + r.uniform(-.05, .05), 1.17 if i % 2 else 1.74, -D / 2 + .22):
            jar(b, r.uniform(.055, .085), r.uniform(.17, .27), 'plaster', tones[i % 5])
    # goods on the counter
    y = .995
    with b.at(-1.35, y, D / 2 - .15):
        crate_open(b, .52, .16, .36)
        for i in range(8):
            b.stone((-.17 + (i % 4) * .115, .16, -.08 + (i // 4) * .15), (.13, .12, .13), 'plaster', 9, ((.75, .22, .12), (.80, .46, .14))[i % 2], soft=.95)
    with b.at(-.62, y, D / 2 - .18, ry=12):
        for i in range(3):                               # folded cloth bolts
            b.block((0, .045 + i * .085, 0), (.42 - .03 * i, .08, .28), 'canvas', 0, bev=.03, tint=((.30, .42, .44), (.62, .36, .22), (.78, .70, .54))[i], rough=.6)
    with b.at(.12, y, D / 2 - .10):
        lamp_standing(b)
    with b.at(.62, y, D / 2 - .20):
        for i, (x, z) in enumerate(((0, 0), (.16, .06), (.06, .17))):
            b.lathe([(.055, 0), (.06, .02), (.052, .15), (.022, .19), (.026, .23), (0, .24)], 8, 'plaster', tones[(i + 1) % 5], c=(x, 0, z))
    with b.at(1.25, y, D / 2 - .16, ry=-14):
        sack(b, .42, .20, .28, (.84, .78, .68))
    with b.at(-1.42, 0, D / 2 + .32, ry=8):
        stave_barrel(b, .72, .23, .045, 12, lid=False, hoops=(.08, .90))
        b.lathe([(.23, .62), (0, .66)], 12, 'straw', (.8, .75, .6))
        for i in range(5):
            a = i * 1.3
            with b.at(np.cos(a) * .10, .45, np.sin(a) * .10, rz=np.cos(a) * -9, rx=np.sin(a) * 9):
                b.beam((0, 0, 0), (0, .72 + .1 * (i % 2), 0), .03, .03, seg=1, bev=.01, tint=WARM, bend=.01)
    with b.at(1.42, 0, D / 2 + .30, ry=-6):
        crate_open(b, .62, .34, .46)
        for i in range(9):
            b.stone((-.20 + (i % 3) * .19, .34, -.13 + (i // 3) * .13), (.18, .15, .16), 'plaster', 9, (.55, .50, .22) if i % 3 else (.60, .30, .14), soft=.95)
    for x in (-1.2, .2, 1.3):
        b.tube([(x, H - .36, D / 2), (x, H - .56, D / 2)], .006, 3, 'rope', cap=False)
    lamp_lo(b, .2, H - .50, D / 2, 1.05)
    for x, c in ((-1.2, (.80, .74, .56)), (1.3, (.52, .60, .36))):    # hanging bundles of herbs
        for k in range(5):
            a = k * 1.256
            b.tube([(x, H - .54, D / 2), (x + np.cos(a) * .05, H - .72, D / 2 + np.sin(a) * .05), (x + np.cos(a) * .09, H - .90, D / 2 + np.sin(a) * .09)], [.012, .026, .012], 4, 'straw' if c[0] > .7 else 'leaf', c)
    b.meta['counter'] = [0, .995, D / 2 - .15]
    b.col(0, .5, D / 2 - .14, W / 2 + .1, .5, .36)
    b.col(0, 1.2, -D / 2 + .15, W / 2 + .05, 1.4, .26)
    for x in (-W / 2, W / 2):
        b.col(x, .6, 0, .1, .6, D / 2)
    b.col(-1.42, .36, D / 2 + .32, .26, .36, .26)
    b.col(1.42, .2, D / 2 + .30, .34, .2, .26)
    b.col(0, H + .25, .2, W3 / 2, .12, D / 2 + .3)


def crate_open(b, w, h, d):
    for s in (-1, 1):
        b.plank((-w / 2, h / 2, s * d / 2), (w / 2, h / 2, s * d / 2), h, .022, up=(0, 0, s), tint=(.95, .86, .74), bend=0)
        b.plank((s * w / 2, h / 2, -d / 2), (s * w / 2, h / 2, d / 2), h, .022, up=(s, 0, 0), tint=(.88, .80, .68), bend=0)
    b.block((0, h * .45, 0), (w - .03, h * .5, d - .03), 'straw', 0, bev=.01, tint=(.7, .64, .5), rough=.3)


def lamp_standing(b):
    with b.at(0, .42, 0):
        lamp(b, 1.0, ring=True, cage=3)


@prop()
def mine_portal(b, r):
    """Monumental mine entrance: battered piers, triple timber portal under a deep shingled gable, lamps. Clear 5.0 x 4.5 m."""
    W, CH = 5.0, 4.5                                     # clear opening
    H = CH + .62                                         # braces and lamps live above it
    pw, pd = 2.0, 2.6
    px = W / 2 + .78 + pw / 2
    for s in (-1, 1):
        with b.at(s * px, 0, -.1):
            masonry(b, pw, pd, -.5, H - .18, batter=.40, res=1.0, jit=.035, quoins=[(s, 1), (-s, 1), (s, -1)])
            b.block((0, H - .06, 0), (pw + .30, .26, pd + .26), 'stone_carved', 0, bev=.05, tint=(.9, .88, .84), rough=1.6, seg=2)
        for i in range(7):                               # lagging boards between posts and pier
            z = -1.10 + 2.3 * (i + .5) / 7
            b.plank((s * (W / 2 + .50), -.1, z), (s * (W / 2 + .50), H - .1, z), .325, .05, up=(-s, 0, 0), tint=(.58, .55, .52), seg=1, ends='none')
        b.plank((s * (W / 2 + .66), -.1, 1.14), (s * (W / 2 + .66), H - .1, 1.14), .40, .05, up=(0, 0, 1), tint=(.62, .59, .56), seg=1, ends='none')
        for z in (-.95, .05, 1.05):                      # triple portal posts on carved plinths
            b.beam((s * (W / 2 + .27), .25, z), (s * (W / 2 + .26), H + .1, z), .46, .44, seg=4, tint=MID if z > .5 else DARK, ends='none', bend=.018, up=(0, 0, 1), bev=.035)
            b.block((s * (W / 2 + .335), .08, z), (.62, .56, .60), 'stone_carved', 1, bev=.06, tint=(.88, .86, .82), rough=1.0)
        for y in (.62, H - 1.15):
            b.strap((s * (W / 2 + .265), y, 1.05), (0, 1, 0), .475, .45, .13, .016, up=(0, 0, 1), bolts=2)
        # sweeping knee brace on the front frame, clear of the opening
        b.beam((s * (W / 2 + .14), H - .30, 1.05), (s * (W / 2 - .95), H + .26, 1.05), .24, .30, seg=2, tint=DARK, ends='none', up=(0, 0, 1), bev=.035, bend=.0)
    L = W / 2 + 2.75
    for z in (-.95, .05, 1.05):
        b.beam((-L, H + .33, z), (L, H + .35, z), .52, .62, seg=7, tint=MID if z > .5 else DARK, bend=.03, bev=.04)
    for s in (-1, 1):                                    # iron shoes where posts meet the great lintel
        b.plate((s * (W / 2 + .245), H + .24, 1.32), (0, 0, 1), .36, .86, .018)
    for i in range(11):                                  # soffit planks across the three lintels
        x = -W / 2 + W * (i + .5) / 11
        b.plank((x, H + .69, -1.25), (x, H + .69, 1.40), W / 11 - .02, .07, tint=(.6, .57, .55), seg=1)
    b.beam((-L - .22, H + .86, 1.12), (L + .22, H + .88, 1.12), .46, .42, seg=7, tint=MID, bend=.03, bev=.035)
    b.beam((-L - .22, H + .86, -.95), (L + .22, H + .88, -.95), .40, .42, seg=4, tint=DARK, bend=.03, bev=.035)
    # deep gable
    ty, rise, len_ = H + 1.06, 3.0, 3.1
    with b.at(0, ty, .10):
        S = gable_roof(b, 2 * L, len_, rise, over=.55, gover=.35, course=.5, sag=.05, flare=.20, loose=4, m=4, thick=.06, barge_w=.36)
        k = 1 - .62 / (len_ + .70)
        z, tp = gable_end(b, S, k, 1, hw=L, base=-.05, king=False, tint=(.80, .76, .72))
        gable_end(b, S, .62 / (len_ + .70), -1, hw=L, base=-.05, king=False)
        for s in (-1, 1):
            b.beam((s * (L - .55), .06, z + .12), (s * .10, tp - .40, z + .12), .34, .28, seg=4, tint=DARK, ends='none', up=(0, 0, 1), bev=.03)
            b.beam((s * 2.05, .05, z + .10), (s * 1.25, 1.55, z + .10), .24, .22, seg=1, tint=DARK, ends='none', up=(0, 0, 1))
        b.beam((-2.0, .95, z + .15), (2.0, .95, z + .15), .20, .26, seg=3, tint=MID, ends='none')
        b.beam((0, .05, z + .09), (0, .92, z + .09), .30, .22, seg=1, tint=DARK, ends='none', up=(0, 0, 1))
        carved_gable(b, 1.62, 0, z + .20, .86)
        p = S[0](1, 1.0)
        for q in (-1, 1):
            b.beam(p + V3(q * .46, -.62, .12), p + V3(-q * .40, .80, .12), .18, .11, seg=2, tint=DARK, up=(0, 0, 1), bend=.01)
    for s in (-1, 1):
        b.tube([(s * 1.30, H + .06, 1.05), (s * 1.30, H - .02, 1.05)], .020, 5)
        with b.at(s * 1.30, H + .04, 1.05):
            lamp(b, 1.35, cage=4)
        with b.at(s * (px + .10), 2.75, pd / 2 + .12):
            bracket_lamp(b, 0, 0, 0, .50, 1.45)
        for i in range(4):                               # tumbled blocks at the pier feet
            q = r.uniform(.40, .90)
            b.stone((s * (px + r.uniform(-.6, 1.4)), q * .22, pd / 2 + .45 + r.uniform(0, .5)), (q, q * .7, q * .8), 'rock', 13, (.90, .88, .84))
    b.meta['opening'] = dict(c=[0, CH / 2, 0], h=[W / 2, CH / 2])
    b.meta['lights'] = [[-1.30, H - .36, 1.05], [1.30, H - .36, 1.05], [-(px + .1), 2.4, 1.9], [px + .1, 2.4, 1.9]]
    for s in (-1, 1):
        b.col(s * (W / 2 + .30), H / 2, .05, .30, H / 2, 1.25)
        b.col(s * px, H / 2, -.1, pw / 2 + .24, H / 2, pd / 2 + .24)
    b.col(0, H + .55, .05, L, .52, 1.35)
    for i in range(3):
        b.col(0, ty + rise / 3 * (i + .5), .1, (L + .5) * (1 - (i + .5) / 3), rise / 6, len_ / 2 + .35)


# ---------------------------------------------------------------- small village props

@prop()
def well(b, r):
    n = 10
    for j in range(3):
        for i in range(n):
            a = 2 * np.pi * (i + .5 * (j % 2)) / n
            with b.at(np.cos(a) * .76, .13 + j * .245, -np.sin(a) * .76, ry=np.degrees(a) + 90):
                b.stone((0, 0, 0), (.54, .31, .30), 'rock', 11, (.98, .95, .90), soft=.35, yaw=r.uniform(-5, 5))
    b.lathe([(.82, -.05), (.79, .76)], 16, 'masonry', (.92, .90, .86), wob=.02)
    b.lathe([(.60, .76), (.60, -.02)][::-1], 14, 'masonry', (.45, .44, .43), flip=True)
    b.lathe([(.60, .20), (0, .20)], 14, 'water_plain', (1, 1, 1))
    for i in range(8):
        a0, a1 = 2 * np.pi * (i + .03) / 8, 2 * np.pi * (i + .97) / 8
        P = [V3(np.cos(a) * R, y, -np.sin(a) * R) for y in (.74, .86) for R, a in ((.56, a0), (.92, a0), (.92, a1), (.56, a1))]
        P = np.array(P) + r.normal(0, .008, (8, 3))
        T = [(4, 5, 6), (4, 6, 7), (1, 2, 6), (1, 6, 5), (0, 1, 5), (0, 5, 4), (2, 3, 7), (2, 7, 6), (3, 0, 4), (3, 4, 7)]
        b.add('stone_carved', P, T, None, None, b.shade((.92, .90, .87), .10), flat=True)
    for s in (-1, 1):
        b.beam((s * 1.02, -.05, 0), (s * .98, 2.12, 0), .17, .17, seg=3, ends=('none', 'flat'))
        b.beam((s * .99, 1.55, 0), (s * .99, 2.10, .50), .09, .09, seg=1, tint=DARK, ends='none')
        b.beam((s * .99, 1.55, 0), (s * .99, 2.10, -.50), .09, .09, seg=1, tint=DARK, ends='none')
        b.beam((s * .99, 2.12, -.72), (s * .99, 2.12, .72), .12, .12, seg=1, tint=DARK)
    b.tube([(-1.12, 1.42, 0), (1.16, 1.42, 0)], .075, 8, 'wood_aged', MID)
    for k in range(6):
        a = np.linspace(0, 2 * np.pi, 8, endpoint=False)
        b.tube(np.stack([a * 0 - .16 + k * .052, 1.42 + np.cos(a) * .092, np.sin(a) * .092], -1), .024, 4, 'rope', closed=True)
    b.tube([(.05, 1.42, .09), (.05, 1.30, .05), (.05, 1.17, 0)], .014, 4, 'rope', cap=False)
    b.tube([(1.16, 1.42, 0), (1.24, 1.42, 0), (1.26, 1.18, .10), (1.46, 1.18, .10)], .018, 5)
    with b.at(.05, .78, 0):
        bucket_(b, .28, .14)
    with b.at(0, 2.18, 0, ry=90):
        S = gable_roof(b, 1.45, 2.0, .82, over=.28, gover=.28, course=.25, sag=.05, flare=.07, loose=3, barge_w=.13)
        for k, z in ((.30 / 2.56, -1), (1 - .30 / 2.56, 1)):
            gable_end(b, S, k, z, hw=.72, base=-.03, king=False)
    b.col(0, .43, 0, .92, .43, .70)
    b.col(0, .43, 0, .70, .43, .92)
    b.col(0, 2.6, 0, 1.3, .45, .9)


@prop()
def fence_wood(b, r):
    for x in (-.92, .08):
        b.beam((x, -.15, 0), (x + r.uniform(-.03, .03), 1.14 + r.uniform(-.05, .06), 0), .13, .12, seg=2, ends=('none', 'cut'), bend=.02)
    for y, z in ((.38, .085), (.80, .082)):
        b.beam((-1.0, y + r.uniform(-.03, .03), z), (1.0, y + r.uniform(-.03, .03), z), .055, .12, seg=3, tint=(.80, .78, .76), bev=.014, ends='flat', bend=.02)
    x = -.78
    while x < .98:
        if abs(x - .08) > .10:
            b.plank((x, .06 + r.uniform(-.02, .04), .135), (x + r.uniform(-.03, .03), 1.02 + r.uniform(-.10, .10), .135), .125, .026, up=(0, 0, 1), tint=(.86, .82, .78), ends=('flat', 'broken' if r.random() < .25 else 'flat'), mat='wood_aged', board=False)
            for y in (.38, .80):
                b.nail((x, y, .149), (0, 0, 1), .011)
        x += .19 + r.uniform(-.02, .03)
    b.meta['module'] = '2 m along X; posts at -0.92 and 0.08 so repeated pieces keep a 1 m rhythm'
    b.col(0, .55, .06, 1, .55, .10)


@prop()
def stone_wall(b, r):
    """Dry-stone field wall: uneven coursed faces, upright copings, a few slipped boulders."""
    masonry(b, 2.02, .46, -.10, .84, batter=.10, res=.34, jit=.026, quoins=False)
    for i in range(9):                                   # larger face stones standing proud
        sg = 1 if i % 2 else -1
        y = r.uniform(.10, .66)
        b.stone((-.88 + i * .22, y, sg * (.25 - .10 * y)), (r.uniform(.34, .48), r.uniform(.22, .30), .26), 'rock', 13, (.95, .92, .88), soft=.35, yaw=r.uniform(-6, 6), var=.16)
    x = -1.02
    while x < .96:                                       # upright coping stones
        w = r.uniform(.17, .27)
        b.stone((x + w / 2, .90, 0), (w * 1.25, r.uniform(.30, .42), .56), 'rock', 13, (.92, .90, .86), soft=.3, yaw=r.uniform(-8, 8), var=.18)
        x += w
    b.stone((.62, .06, .40), (.40, .28, .34), 'rock', 12, (.9, .88, .84))
    b.stone((-.80, .05, -.42), (.36, .24, .32), 'rock', 12, (.9, .88, .84))
    for i in range(6):
        leafy(b, (r.uniform(-.95, .95), r.uniform(.0, .16), r.choice([-.36, .36])), .13, 4, tint=(.80, .92, .66), up=.7)
    b.meta['module'] = '2 m along X, ends flush for chaining'
    b.col(0, .52, 0, 1.01, .52, .28, walk=True)


@prop()
def lamp_post(b, r):
    b.stone((0, .06, 0), (.62, .34, .58), 'rock', 14, (.9, .88, .85))
    b.beam((0, -.05, 0), (.02, 3.05, 0), .17, .17, seg=5, ends=('none', 'cut'), taper=.80, bend=.04)
    b.beam((-.18, 2.72, 0), (.86, 2.80, 0), .10, .12, seg=2, tint=MID, bend=.01)
    b.beam((.05, 2.25, 0), (.56, 2.74, 0), .08, .09, seg=2, tint=DARK, ends='none', bend=.03, up=(0, 0, 1))
    b.strap((.018, 2.52, 0), (0, 1, 0), .148, .148, .07, .008, bolts=1)
    b.strap((.004, .52, 0), (0, 1, 0), .172, .172, .07, .008)
    b.chain((.72, 2.74, 0), (.72, 2.60, 0), .075, .008, 3)
    with b.at(.72, 2.62, 0):
        lamp(b, 1.25)
    b.meta['light'] = [.72, 2.28, 0]
    b.col(0, 1.5, 0, .12, 1.5, .12)


@prop()
def notice_board(b, r):
    for s in (-1, 1):
        b.beam((s * .86, -.05, 0), (s * .86, 2.05, 0), .14, .14, seg=3, ends=('none', 'cut'))
        b.stone((s * .87, .04, .04), (.36, .22, .34), 'rock', 11, (.88, .86, .83))
        b.beam((s * .86, 1.70, .02), (s * .56, 2.02, .02), .08, .08, seg=1, tint=DARK, ends='none', up=(0, 0, 1))
    for i in range(5):
        y = .84 + i * .205
        b.plank((-.82, y, .02), (.82, y + r.uniform(-.008, .008), .02), .198, .036, up=(0, 0, 1), tint=(.80, .75, .69), seg=2)
    for x in (-.80, .80):
        b.beam((x, .74, .055), (x, 1.80, .055), .07, .03, seg=1, tint=DARK, ends='flat', up=(0, 0, 1), bev=.008)
    with b.at(0, 2.02, .02):
        with b.at(ry=90):
            gable_roof(b, .55, 1.95, .30, over=.16, gover=.08, course=.25, sag=.02, flare=.02, loose=0, barge_w=.09, m=3)
    # pinned sheets with ruled lines and sketches, no writing
    for x, y, w, h, a, t in ((-.52, 1.36, .30, .40, 4, (1, .95, .82)), (-.12, 1.44, .26, .32, -6, (.92, .85, .70)), (.30, 1.30, .34, .46, 3, (1, .97, .88)), (-.30, 1.02, .24, .22, -9, (.95, .88, .74)), (.62, 1.52, .20, .26, 8, (.86, .78, .64)), (.62, 1.06, .22, .28, -4, (1, .95, .84))):
        with b.at(x, y, .042, rz=a):
            b.cloth(lambda u, v: ((u - .5) * w, (v - .5) * h, .008 + .030 * max(0, .28 - v) * (1.4 * u + .3) + .012 * abs(u - .5) ** 2 * 4), 3, 4, w, h, tint=t, both=False, thick=0, tintfn=lambda u, v: .86 + .14 * np.sin(np.pi * u) ** .3)
            for k in range(4):
                yy = h * (.24 - k * .13)
                ww = w * r.uniform(.24, .36)
                b.add('canvas', [(-ww, yy - .004, .012), (ww, yy - .004, .012), (ww, yy + .004, .012), (-ww, yy + .004, .012)], [(0, 1, 2), (0, 2, 3)], None, None, (.16, .12, .10))
            b.nail((0, h * .44, .012), (0, 0, 1), .014, (.7, .35, .25))
    b.meta['interact'] = [0, 1.3, .3]
    b.col(0, 1.05, 0, .95, 1.05, .12)


@prop()
def hand_cart(b, r):
    for s in (-1, 1):
        with b.at(s * .56, .42, -.10):
            wheel(b, .42, .07, 8, .07, sides=16)
        b.beam((s * .36, .56, -.86), (s * .30, .74, 1.42), .075, .085, seg=4, tint=MID, bend=.012)
        b.plank((s * .43, .86, -.86), (s * .43, .90, .72), .20, .03, up=(1, 0, 0), tint=(.88, .80, .72))
        b.plank((s * .42, .65, -.86), (s * .42, .69, .72), .19, .03, up=(1, 0, 0), tint=(.80, .74, .66))
        for z in (-.80, 0, .66):
            b.beam((s * .455, .54, z), (s * .47, 1.02, z), .05, .05, seg=1, tint=DARK, bev=.01)
    b.tube([(-.62, .42, -.10), (.62, .42, -.10)], .032, 6)
    b.beam((-.40, .50, -.10), (.40, .50, -.10), .10, .11, seg=1, tint=DARK, bend=0)
    b.beam((-.36, .745, 1.36), (.36, .745, 1.36), .055, .055, seg=2, tint=WARM)
    for i in range(7):
        z = -.80 + i * .245
        b.plank((-.42, .585 + .019 * i, z), (.42, .585 + .019 * i, z), .235, .03, tint=(.84, .77, .69))
    for z, y in ((-.88, .74), (.74, .79)):
        b.plank((-.43, y, z), (.43, y, z), .34, .03, up=(0, 0, 1), tint=(.84, .77, .69))
    with b.at(-.14, .60, -.44, ry=80):
        sack(b, .55, .28, .38, (.84, .78, .68))
    with b.at(.10, .63, .32):
        stave_barrel(b, .50, .19, .035, 11, hoops=(.10, .88))
    b.col(0, .60, -.08, .60, .45, .88)


@prop()
def hay_pile(b, r):
    ph = r.random(6) * 6
    def h_(x, z):
        q = (x / 1.12) ** 2 + (z / .98) ** 2
        k = 1.12 * np.exp(-q * 1.9) + .42 * np.exp(-((x - .62) ** 2 + (z - .42) ** 2) * 5) + .34 * np.exp(-((x + .66) ** 2 + (z - .34) ** 2) * 6)
        return k + .045 * np.sin(6 * x + ph[0]) * np.sin(5 * z + ph[1])
    def mound(u, v):
        a, q = -2 * np.pi * u, v ** .85
        R = 1.22 * (1 + .09 * np.sin(2 * a + ph[2]) + .06 * np.sin(5 * a + ph[3]))
        x, z = np.cos(a) * R * q, np.sin(a) * R * q * .88
        return x, max(h_(x, z) * (1 - v ** 6) - .02, -.02), z
    b.cloth(mound, 18, 8, 5, 1.5, 'straw', (.95, .92, .85), flip=True, both=False, thick=0)
    for i in range(110):                                 # thatched tufts: flat fans of stalks sliding down the mound
        a, q = i * 2.4, np.sqrt((i + .5) / 110)
        x, z = np.cos(a) * q * 1.10, np.sin(a) * q * .97
        c = V3(x, h_(x, z) * (1 - q ** 8) + .012, z)
        g = V3(h_(x + .03, z) - h_(x - .03, z), 0, h_(x, z + .03) - h_(x, z - .03)) / .06
        nn = unit(V3(-g[0], 1, -g[2]))
        d = unit(V3(x, 0, z) + V3(r.normal(0, .35), 0, r.normal(0, .35)))
        d = unit(d - nn * (d @ nn) + nn * r.uniform(-.02, .30))
        s = np.cross(nn, d)
        L, w = r.uniform(.22, .42), r.uniform(.05, .11)
        P = np.array([c - d * L * .4, c + s * w - d * L * .1, c + d * L * .8 + s * w * .7, c + d * L * .55, c + d * L - s * w * .2, c + d * L * .5 - s * w * .6, c + d * L * .85 - s * w * 1.1, c - s * w - d * L * .1])
        T = np.array([(0, 1, 3), (1, 2, 3), (0, 3, 5), (3, 4, 5), (0, 5, 7), (5, 6, 7)])
        if np.cross(P[1] - P[0], P[3] - P[0]) @ nn < 0:
            T = T[:, ::-1]
        uv = np.stack([(P - c) @ s, -(P - c) @ d], -1) + r.random(2)
        b.add('straw', P + nn * .010, T, uv, np.tile(unit(nn + d * .25), (8, 1)), np.clip(b.shade((1, .97, .90), .14) * np.array([.62, .8, 1, .95, 1, .95, 1, .8])[:, None], 0, 1))
    with b.at(.70, .02, -.35, rz=-24, rx=14):            # pitchfork
        b.beam((0, .35, 0), (0, 1.75, 0), .036, .036, seg=2, bev=.012, tint=WARM)
        for x in (-.10, 0, .10):
            b.tube([(0, .40, 0), (x, .30, 0), (x * 1.1, .02, .05)], [.012, .011, .005], 4)
    b.col(0, .32, 0, .68, .32, .58, walk=True)


@prop()
def firewood(b, r):
    for s in (-1, 1):
        for z in (-.18, .18):
            b.beam((s * .92, 0, z), (s * .95, 1.12, z), .07, .07, seg=2, tint=DARK)
    for z in (-.18, .18):
        b.beam((-1.0, .06, z), (1.0, .06, z), .08, .08, seg=1, tint=DARK)
    y, j = .10, 0
    while y < .96:
        x = -.86 + (.07 if j % 2 else 0)
        while x < .84:
            R = r.uniform(.062, .098)
            z0 = .30 + r.uniform(-.03, .04)
            yy = y + R * .9 + r.uniform(-.006, .006)
            if r.random() < .42:                         # split billets: triangular prisms with bark on one side
                a = r.random() * 6.28
                q = np.array([(np.cos(a + k * 2.094), np.sin(a + k * 2.094)) for k in range(3)]) * R * 1.12
                extrude(b, q, (x + R, yy, -z0), (x + R, yy, z0), 'wood_aged', b.shade(CUT, .12) * .92)
            else:
                b.log((x + R, yy, -z0), (x + R, yy, z0), R, R * .96, 7, 1, bend=0)
            x += R * 2 * .98
        y += .152
        j += 1
    lean = .3
    def S(t, k):
        return V3(-1.12 + 2.24 * k, 1.12 + .22 * t, .42 - .84 * t)
    roof_side(b, S, 3, 3, (1, 1, 1), .035, .3, 2.24)
    with b.at(1.42, 0, .15):
        b.log((0, 0, 0), (0, .38, 0), .19, .18, 9, 1)
        b.beam((-.02, .40, .0), (.34, .80, .03), .034, .042, seg=1, bev=.011, tint=WARM, up=(0, 0, 1))
        b.block((-.02, .42, 0), (.045, .20, .05), 'iron_worn', 1, bev=.008, tint=(1, 1, 1), rough=.3)
    b.col(0, .66, 0, 1.05, .66, .36)
    b.col(1.42, .19, .15, .19, .19, .19, walk=True)


@prop()
def banner(b, r):
    b.stone((0, .06, 0), (.56, .32, .52), 'rock', 13, (.9, .88, .85))
    b.beam((0, -.05, 0), (0, 3.7, 0), .10, .10, seg=4, ends=('none', 'cut'), bend=.02, taper=.75)
    b.lathe([(.028, 3.68), (.055, 3.74), (.050, 3.80), (.012, 3.92), (0, 3.98)], 6, tint=(1, .9, .75))
    b.beam((-.52, 3.42, .07), (.52, 3.42, .07), .055, .055, seg=2, tint=WARM)
    for s in (-1, 1):
        b.lathe([(.0, -.02), (.04, 0), (.04, .02), (0, .05)], 6, 'bronze', (.9, .8, .7), c=(s * .54, 3.40, .07))
        b.tube([(s * .48, 3.44, .07), (0, 3.62, .05)], .009, 3, 'rope', cap=False)
    ph = r.random() * 6
    def fn(u, v):
        x = (u - .5) * .90 * (1 - .05 * v)
        y = 3.40 - 1.85 * v + (.26 * (1 - abs(2 * u - 1)) * (-1) if v > .99 else 0)
        z = .10 + .035 * np.sin(np.pi * u * 2.2 + 1.0 + 1.2 * v) * v + .09 * np.sin(2.4 * v + 1.2) * v
        return x, y, z
    b.cloth(fn, 6, 8, .9, 1.9, tint=(.20, .38, .40), flip=True, thick=.010, tintfn=lambda u, v: np.array([1.45, 1.15, .85]) if (u < .02 or u > .98 or v < .01) else np.ones(3))
    def on(px, py, lift):                                # point on cloth in emblem coordinates
        u, v = px / .90 + .5, .42 - py / 1.85
        e = .01
        p = V3(*fn(u, v))
        n = unit(np.cross(V3(*fn(u + e, v)) - p, p - V3(*fn(u, v + e))))
        n = n if n[2] > 0 else -n
        return p + n * lift, n
    gold = (.98, .74, .34)
    def emblem(poly, col, lift=.017):
        q = [on(*p, lift) for p in poly]
        P = np.array([a for a, _ in q])
        c = P.mean(0)
        m = len(P)
        T = np.array([(i, (i + 1) % m, m) for i in range(m)])
        if np.cross(P[1] - P[0], c - P[0])[2] < 0:
            T = T[:, ::-1]
        N = np.array([n for _, n in q] + [q[0][1]])
        for sg in (1, -1):
            Q = np.vstack([P, c]) if sg > 0 else np.vstack([P, c]) - N * (2 * lift + .004)
            b.add('canvas', Q, T if sg > 0 else T[:, ::-1], None, N * sg, col)
    # lantern over twin peaks: the village mark
    emblem([(-.30, -.30), (-.10, .02), (.02, -.14), (.12, -.02), (.30, -.30)], gold)
    emblem([(-.05, .10), (.05, .10), (.07, .22), (0, .33), (-.07, .22)], gold)
    for a in (-60, -30, 30, 60):
        q = np.radians(a)
        d, s = np.array([np.sin(q), np.cos(q)]), np.array([np.cos(q), -np.sin(q)])
        c = np.array([0, .20])
        emblem([tuple(c + d * .15 - s * .012), tuple(c + d * .15 + s * .012), tuple(c + d * .25)], gold)
    b.col(0, 1.8, 0, .10, 1.8, .10)


@prop()
def rest_shelter(b, r):
    """Companion resting nook: low roof, boarded back, deep straw bed, bowls and a blanket."""
    W, D, H = 3.0, 2.2, 1.95
    for x in (-W / 2, W / 2):
        b.beam((x, -.05, D / 2), (x, H, D / 2), .17, .17, seg=3, ends=('none', 'none'))
        b.beam((x, -.05, -D / 2), (x, H - .55, -D / 2), .17, .17, seg=2, ends=('none', 'none'))
        b.beam((x, H + .02, D / 2 + .30), (x, H - .60, -D / 2 - .25), .13, .15, seg=2, tint=DARK)
        b.beam((x, H - .62, D / 2), (x * .80, H - .04, D / 2), .11, .11, seg=2, tint=DARK, ends='none', up=(0, 0, 1), bend=.03)
    b.beam((-W / 2 - .28, H + .0, D / 2), (W / 2 + .28, H + .0, D / 2), .17, .19, seg=3)
    b.beam((-W / 2 - .2, H - .56, -D / 2), (W / 2 + .2, H - .56, -D / 2), .15, .16, seg=3, tint=DARK)
    for i in range(6):
        b.plank((-W / 2, .14 + i * .225, -D / 2 - .02), (W / 2, .14 + i * .225, -D / 2 - .02), .215, .04, up=(0, 0, 1), tint=(.74, .70, .66), seg=2)
    for s in (-1, 1):
        for i in range(4):
            b.plank((s * (W / 2), .14 + i * .225, -D / 2), (s * (W / 2), .14 + i * .225 + r.uniform(-.02, .02), D / 2 - (.9 if i > 1 else .1)), .215, .04, up=(s, 0, 0), tint=(.74, .70, .66), ends=('flat', 'broken' if i == 2 else 'flat'))
    def S2(t, k):                                        # eave is at the back, high edge faces +Z
        return V3(-W / 2 - .38 + (W + .76) * k, H - .62 + .84 * t - .05 * np.sin(np.pi * k), -(D / 2 + .48) + (D + .95) * t)
    roof_side(b, S2, 6, 5, (1, 1, 1), .045, .5, W + .76)
    for k in (0, 1):
        b.beam(S2(-.02, k) - V3(0, .03, 0), S2(1.01, k) - V3(0, .03, 0), .05, .15, seg=2, tint=DARK, ends='flat', bev=.01)
    b.beam(S2(1.0, -.005) + V3(0, -.0, .02), S2(1.0, 1.005) + V3(0, -.0, .02), .05, .15, seg=3, tint=DARK, ends='flat', bev=.01, bend=.01)
    # straw bed with a trodden hollow
    def bed(u, v):
        x, z = (u - .5) * (W - .25), (v - .5) * (D - .15) - .05
        q = ((x + .1) / 1.0) ** 2 + ((z) / .72) ** 2
        y = .05 + .24 * np.clip(min(u, 1 - u) * 6, 0, 1) ** .6 * np.clip(min(v * 8, (1 - v) * 4), 0, 1) ** .6 - .13 * np.exp(-q * 1.6)
        return x + .03 * np.sin(9 * v), y + .025 * np.sin(11 * u + 5 * v) * np.sin(9 * v), z
    b.cloth(bed, 12, 8, W, D, 'straw', (1, .97, .90), flip=True, both=False, thick=0)
    for i in range(46):
        u, v = r.random(), r.random() ** .7
        p = V3(*bed(np.clip(u, .02, .98), np.clip(v, .05, 1)))
        a, L = r.random() * 6.28, r.uniform(.14, .30)
        d, s = V3(np.cos(a), r.uniform(.05, .5), np.sin(a)) * L, V3(-np.sin(a), 0, np.cos(a)) * .013
        P = np.array([p - s, p + s, p + d])
        T = [(0, 1, 2), (2, 1, 0)]
        b.add('straw', P, [(0, 2, 1)] if np.cross(P[1] - P[0], P[2] - P[0])[1] < 0 else [(0, 1, 2)], np.array([(0, 0), (.026, 0), (.013, L)]) + r.random(2), np.tile(V3(0, 1, 0), (3, 1)), b.shade((1, .96, .86)))
    b.cloth(lambda u, v: (.62 + (u - .5) * .95 + .05 * np.sin(5 * v), .20 + .05 * np.sin(6 * u + 1) * np.sin(5 * v) - .05 * v + .06 * (1 - v), -.62 + v * .80), 6, 5, .95, .8, tint=(.52, .28, .20), flip=True, thick=.018)
    for x, z, c, m in ((-1.02, D / 2 + .22, (.62, .50, .42), 'water_plain'), (-.62, D / 2 + .30, (.42, .50, .50), 'rock')):
        with b.at(x, 0, z):
            b.lathe([(.12, 0), (.15, .02), (.19, .09), (.185, .105), (.165, .095), (.14, .05)], 12, 'plaster', c, crease=50)
            if m == 'water_plain':
                b.lathe([(.158, .078), (0, .078)], 12, m, (1, 1, 1))
            else:
                b.lathe([(.150, .070), (0, .095)], 12, 'straw', (.50, .32, .20))
    lamp_lo(b, W / 2 - .45, H - .10, D / 2, 1.0)
    with b.at(-W / 2, 1.35, D / 2 + .088, rx=90):
        b.lathe([(.115, 0), (.115, .026), (.095, .034), (0, .034)], 10, 'wood_aged', WARM)
        for x, z, q in ((0, .028, .038), (-.050, -.018, .018), (-.018, -.046, .018), (.018, -.046, .018), (.050, -.018, .018)):
            b.lathe([(q, .035), (q * .7, .044), (0, .046)], 7, 'wood_aged', (.18, .14, .12), c=(x, 0, z))
    b.meta['bed'] = [0, .18, -.05]
    b.meta['bowls'] = [[-1.02, .1, round(D / 2 + .22, 2)], [-.62, .1, round(D / 2 + .3, 2)]]
    for x in (-W / 2, W / 2):
        b.col(x, .5, -.1, .1, .5, D / 2 - .1)
        b.col(x, 1, D / 2, .1, 1, .1)
    b.col(0, .72, -D / 2, W / 2, .72, .1)
    b.col(0, .08, -.05, W / 2 - .15, .08, D / 2 - .15, walk=True)
    b.col(0, H - .16, .0, W / 2 + .35, .16, D / 2 + .4)


@prop()
def steps_stone(b, r):
    n, h, run = 5, .20, .34
    for i in range(n):
        z = (n / 2 - i - .5) * run
        y = h * (i + 1)
        x = -1.2
        while x < 1.19:                                  # two or three slabs per tread
            w = r.uniform(.72, 1.25)
            w = 1.2 - x if 1.2 - x - w < .45 else w
            b.block((x + w / 2, y - h / 2 - .02, z + .02 - .05), (w - .012, h + .03, run + .14), 'stone_carved', 0, bev=.028, tint=(.95, .93, .90), rough=1.0, seg=1, var=.10)
            x += w
    for i in range(1, n):
        z = (n / 2 - i - .5) * run
        b.block((0, h * i / 2, z - .02), (2.34, h * i, run + .04), 'masonry', 0, bev=.01, tint=(.8, .78, .76), rough=.2, ends='flat')
    for s in (-1, 1):
        for i, (z, q) in enumerate(((.80, .34), (.28, .46), (-.42, .60))):
            b.stone((s * 1.30, q * .42, z), (.42, q * 1.25, .62), 'rock', 13, (.9, .88, .85))
    leafy(b, (1.22, .05, .95), .14, 5, tint=(.8, .9, .7))
    leafy(b, (-1.30, .48, .02), .12, 4, tint=(.8, .9, .7))
    b.meta['steps'] = 'climb towards -Z: 5 risers of 0.2 m, 0.34 m treads, top at y=1.0, z from +0.85 to -0.85'
    for i in range(n):
        z = (n / 2 - i - .5) * run
        b.col(0, h * (i + 1) / 2, z, 1.2, h * (i + 1) / 2, run / 2, walk=True)


@prop()
def bench(b, r):
    for i in range(2):
        b.beam((-.92 + r.uniform(-.02, .02), .44, -.11 + i * .22), (.92 + r.uniform(-.02, .02), .44, -.11 + i * .22), .205, .07, seg=3, tint=(.95, .88, .78), bev=.018, bend=.008)
    for s in (-1, 1):
        for z in (-1, 1):
            b.beam((s * .74, 0, z * .19), (s * .66, .42, z * .09), .085, .085, seg=1, tint=MID, ends=('flat', 'none'))
        b.beam((s * .69, .38, -.20), (s * .69, .38, .20), .09, .06, seg=1, tint=DARK)
        b.beam((s * .70, .42, -.22), (s * .74, .92, -.33), .07, .07, seg=1, tint=MID)
    b.beam((-.66, .18, 0), (.66, .18, 0), .055, .07, seg=1, tint=DARK, ends='none')
    b.plank((-.90, .80, -.275), (.90, .81, -.275), .20, .035, up=(0, .2, 1), tint=(.92, .85, .75), seg=2, mat='wood_aged', board=False)
    b.col(0, .24, 0, .94, .24, .23, walk=True)
    b.col(0, .70, -.29, .92, .22, .05)


@prop()
def trough(b, r):
    L, w = 1.7, .32
    prof = [(-w, .52), (-w * .82, .12), (-w * .5, .06), (w * .5, .06), (w * .82, .12), (w, .52), (w * .74, .54), (w * .56, .24), (-w * .56, .24), (-w * .74, .54)]
    prof = np.array(prof)
    m = len(prof)
    nz = 4
    P, UV, C = [], [], []
    per = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([prof, prof[:1]]), axis=0), axis=1))]
    for j in range(nz + 1):
        x = -L / 2 + L * j / nz
        q = prof + r.normal(0, .010, prof.shape)
        q = np.vstack([q, q[:1]])
        for k in range(m + 1):
            P.append((x, q[k, 1], q[k, 0]))
            UV.append((per[k], x))
            C.append((.92, .86, .78))
    T = np.array([t for j in range(nz) for k in range(m) for a in [j * (m + 1) + k] for t in ((a, a + m + 2, a + 1), (a, a + m + 1, a + m + 2))])
    b.add('wood_aged', P, T, np.array(UV) + r.random(2), None, np.array(C), flat=True)
    for s in (-1, 1):                                    # end boards
        b.block((s * (L / 2 - .02), .31, 0), (.10, .50, w * 2.04), 'wood_aged', 2, bev=.02, tint=MID)
        b.strap((s * .48, .30, 0), (1, 0, 0), .67, .50, .06, .008, bev=.06)
        b.beam((s * .58, .05, -.38), (s * .58, .05, .38), .15, .14, seg=1, tint=DARK)
    b.add('water_plain', [(-L / 2 + .05, .44, w * .68), (L / 2 - .05, .44, w * .68), (L / 2 - .05, .44, -w * .68), (-L / 2 + .05, .44, -w * .68)], [(0, 1, 2), (0, 2, 3)], None, None, (1, 1, 1))
    b.col(0, .28, 0, L / 2 + .04, .28, .34)
