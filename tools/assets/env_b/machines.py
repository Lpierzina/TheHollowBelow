"""machines.glb: water works and mechanisms of the old people, bronze and timber on stone."""
from kit import *
from cave import shard, mixc, scatter
from ancient import courses, rings, around, ST, SD, SL, BR, GT, GL
WD = np.array([.78, .76, .72]); BD = BR * np.array([.72, .74, .74])


def lathz(prof, n=24, mat='bronze', **k): return lathe(prof, n, mat, **k).rot('x', 90)      # profile (radius, z)


def gear_ring(Ro, Rr, Ri, teeth, d, bevel=.02, mat='bronze', tint=BR, ang=35, low=False):
    """Toothed rim about Z: root radius Rr, tip radius Ro, open centre Ri."""
    a = []; q = []
    for i in range(teeth):
        for f, r in ((-.5, Rr), (-.27, Rr), (-.17, Ro), (.17, Ro)): a.append((i + f + .11) / teeth * 2 * np.pi); q.append(r)
    a = np.array(a); q = np.array(q); n = len(a); L = [(np.full(n, Ri), -d / 2), (q - bevel, -d / 2), (q, -d / 2 + bevel), (q, d / 2 - bevel), (q - bevel, d / 2), (np.full(n, Ri), d / 2)]
    if low: L = [(np.full(n, Ri), -d / 2), (q, -d / 2), (q, d / 2 - bevel), (q - bevel, d / 2), (np.full(n, Ri), d / 2)]
    V = np.concatenate([np.column_stack([r * np.cos(a), r * np.sin(a), np.full(n, z)]) for r, z in L]); F = []
    M = len(L)
    for l in range(1 if low else 0, M):
        for i in range(n): x, y = l * n + i, l * n + (i + 1) % n; m = (l + 1) % M * n; F += [(x, y, m + (i + 1) % n), (x, m + (i + 1) % n, m + i)]
    g = Geo(V, F, mat, ang, tint); 
    if g.fn()[(len(L) - 2 if not low else len(L) - 3) * n * 2 + 1][2] < 0: g.f = g.f[:, ::-1]
    return g.uvbox()


def gear(Rp, teeth, d, spokes=6, cell=None, seed=0, curved=True, tint=BR, low=False):
    """Bronze spur gear about Z, pitch radius Rp. Faces +Z."""
    m = 2 * Rp / teeth; Ro, Rr = Rp + m * .48, Rp - m * .55; rim = max(.14 * Rp, .05); hub = .24 * Rp; g = [gear_ring(Ro, Rr, Rr - rim, teeth, d, min(.02, d * .15), tint=tint, low=low)]
    g.append(sweep([(-.012, 0), (.012, 0), (.006, .02), (-.006, .02)], Rr - rim * .5, n=max(12, teeth), mat='bronze', tint=BD).move(0, 0, d / 2)) if not low else None; L = Rr - rim - hub * .8 + .03
    for k in range(spokes):
        a = np.linspace(0, 1, 4 if low else 5); th = (.45 * a ** 1.4 if curved else 0 * a); q = hub * .8 + L * a; P = np.column_stack([q * np.cos(th), q * np.sin(th)]); t = nz(np.gradient(P, axis=0)); w = np.interp(a, [0, .5, 1], [.17, .11, .15]) * Rp * .85; nn = np.column_stack([-t[:, 1], t[:, 0]]) * w[:, None] / 2
        g.append(extrude(np.vstack([P - nn, (P + nn)[::-1]]), d * .62, 'bronze', 0 if low else min(.012, d * .1), 40, tint=tint).rot('z', 360 / spokes * k))
    g.append(lathz([(hub * .6, -d * .75), (hub, -d * .7), (hub, d * .62), (hub * .82, d * .85), (0, d * .9) if cell is None else (hub * .7, d * .88)], 10 if low else 16, tint=tint, ang=30))
    if cell is not None: g.append(glyph(hub * 1.15, hub * 1.15, cell, .02, .008, GT).move(0, 0, d * .92))
    return join(g)


def standing_gear(R, teeth, d, spokes, cell):
    g = gear(R, teeth, d, spokes, cell); h = R * 1.06; w = d * 2.2; st = [hexa([(x * a, y, z * w / 2) for x in (-1, 1) for y, a in ((0, .32 * R), (h - .10 * R, .13 * R)) for z in (-1, 1)], .03, tint=ST, seed=teeth).move(0, 0, -d / 2 - w * .55), lathz([(.10 * R, -w * 1.2), (.10 * R, d * .4)], 10, tint=BD).move(0, h, 0), box(R * .9, .10, d * 4.4, .03, tint=SD).move(0, .05, -d * .7)]
    return st, g, h


@prop
def gear_large(): st, g, h = standing_gear(1.42, 30, .20, 6, 1); return dict(geo=join(st), kids=dict(gear_large_rotor=((0, h, 0), g, None, 'rotates about local Z')), col=[cbox(0, h, 0, 1.3, 1.35, .16), cbox(0, .7, -.3, .4, .7, .2)], note='30 teeth')
@prop
def gear_small(): st, g, h = standing_gear(.56, 16, .12, 5, 14); return dict(geo=join(st), kids=dict(gear_small_rotor=((0, h, 0), g, None, 'rotates about local Z')), col=[cbox(0, h, 0, .52, .54, .12)], note='16 teeth')


@prop
def gear_wall():
    g = [box(3.5, 2.9, .16, .04, tint=SD).move(0, 1.5, .08)]
    for s in (-1, 1): g += [courses(.34, 3.0, .34, .98, 1, 30 + s, tint=ST, chip=.1).move(s * 1.62, 0, .17), courses(3.0, .30, .34, .3, 1.5, 34 + s, tint=ST, chip=.1).move(0, 0 if s < 0 else 2.70, .17)]
    g += [plate(.10, 2.3, .04, .015, 'bronze', BD).move(-.62, 1.5, .20), plate(2.7, .10, .04, .015, 'bronze', BD).move(0, 1.02, .20)]; m = .090; T = (20, 12, 16, 8); Rp = [t * m / 2 for t in T]; C = [np.array([-.62, 1.62])]
    for i, j, a in ((0, 1, -20), (1, 2, 80), (0, 3, -125)): C.append(None); C[-1] = C[i] + (Rp[i] + Rp[j]) * np.array([np.cos(np.radians(a)), np.sin(np.radians(a))])
    ang = [0, 0, 0, 0]                                      # phase so that teeth interlock at rest
    for i, j, a in ((0, 1, -20), (1, 2, 80), (0, 3, -125)): pi = ((a - ang[i]) * T[i] / 360) % 1; ang[j] = a + 180 - (.5 - pi) * 360 / T[j]
    kids = {}; ratio = [1, -T[0] / T[1], T[0] / T[2], -T[0] / T[3]]
    for i in range(4): z = .33; g.append(lathz([(.075, .1), (.075, .52), (.05, .56), (0, .57)], 10, tint=BD).move(C[i][0], C[i][1], 0)); kids[f'gw_{i + 1}'] = ((C[i][0], C[i][1], z), gear(Rp[i], T[i], .11, (5, 4, 4, 3)[i], None, i, low=True).rot('z', ang[i]), None, f'rotates about local Z, {T[i]} teeth, speed ratio {ratio[i]:.3f} relative to gw_1')
    g.append(glyph(.42, .42, 14, .05, .02, GT).move(1.18, .44, .21)); return dict(geo=join(g), kids=kids, ground=None, col=[cbox(0, 1.5, .25, 1.8, 1.5, .25)], cull=True, note='back plane z=0 mounts on a wall, faces +Z, foot at y=0')


@prop
def sluice_gate():
    g = []
    for s in (-1, 1):
        g += [courses(1.0, 3.0, 1.5, .98, 1.1, 40 + s, tint=ST, jz=.06, chip=.2).move(s * 2.02, 0, 0), courses(.62, 2.9, .95, .95, 1, 44 + s, tint=ST, jz=.04, chip=.2).move(s * 1.95, 3.55, 0)]; g += [plain(.06, 2.98, .06, 'bronze', BR).move(s * 1.53, 1.5, .30 * q) for q in (-1, 1)]
        g += [glyph(.60, .72, 14 if s > 0 else 9, .06, .03, GT).move(s * 2.02, 1.55, .80), block(1.2, .28, 1.7, 48 + s, .04, .3, 'stone_carved', SL, skew=.004).move(s * 2.02, .14, 0)]
        g.append(lathz([(.16, -.10), (.20, -.08), (.20, .08), (.16, .10)], 10, tint=BR, ang=30).rot('y', 90).move(s * 1.60, 5.70, 0))
    for z in (-1, 1): g += [block(1.70, .56, .52, 60 + i + z, .04, .3, 'stone_carved', SL, skew=.004).move((i - 1) * 1.70, 3.28, z * .47) for i in range(3)]
    g += [glyph(.50, .40, c, .05, .02, GT).move(x, 3.28, .765) for x, c in ((-.85, 0), (.0, 15), (.85, 0))]; g.append(lathz([(.07, -1.6), (.07, 1.6)], 8, tint=BD).rot('y', 90).move(0, 5.70, 0)); g += [gear(.42, 10, .10, 3, low=True).rot('y', 90).move(x, 5.70, 0) for x in (-1.1, 1.1)]; g.append(lathz([(.22, -.75), (.22, .75)], 10, mat='wood_aged', tint=WD).rot('y', 90).move(0, 5.70, 0))
    g += [courses(5.0, .34, .95, .34, 1.7, 70, tint=SL, chip=.2).move(0, 6.45, 0)]; p = []
    for i in range(6): p.append(plain(.505, 3.08 - .05 * (i % 2), .16 - .02 * (i % 3), 'wood_aged', WD * (.82 + .06 * (i * 5 % 4))).uvbox(1, i).move(-1.285 + .514 * i, 1.54, 0))
    for y in (.30, 1.54, 2.78): p += [plate(3.06, .22, .05, .018, 'bronze', BR).move(0, y, .12), plate(3.06, .22, .05, .018, 'bronze', BR).rot('y', 180).move(0, y, -.12)]
    for x in (-1.1, 1.1): p += [plate(.16, 3.0, .05, .018, 'bronze', BD).move(x, 1.55, .13)]; p.append(join([sweep(rect(.05, .05), .11, n=10, mat='bronze', tint=BR).move(0, 3.17, 0)]).move(x, 0, 0))
    p += [glyph(.62, .62, 14, .06, .02, GT).move(0, 1.54, .20), rings(.12, [(.52, .08, .07, 'bronze', BR)], 16).move(0, 1.54, 0)]
    for x in (-1.1, 1.1): p.append(plain(.05, 2.55, .05, 'bronze', BD).move(x, 4.45, 0))
    return dict(geo=join(g), kids=dict(sluice_gate_panel=((0, 0, 0), join(p), None, 'slides up local Y by 2.9 m to open')), cull=True, col=[cbox(s * 2.02, 1.6, 0, .52, 1.6, .78) for s in (-1, 1)] + [cbox(s * 1.95, 5.0, 0, .32, 1.45, .48) for s in (-1, 1)] + [cbox(0, 3.28, 0, 2.55, .29, .74)], note='clear 3 x 3 m, flow along Z. Closed panel collider: centre (0, 1.54, 0) half (1.5, 1.54, 0.12)')


@prop
def water_wheel():
    R = 2.9; ax = 3.15; g = []
    for s in (-1, 1):
        g += [courses(.75, 2.35, 1.5, .8, 1.5, 10 + s, tint=ST, jz=.05, batter=.18).move(s * 1.25, 0, 0), block(.62, .30, 1.2, 14 + s, .035, .3, 'stone_carved', SL).move(s * 1.25, 2.50, 0), glyph(.46, .46, 14, .05, .02, GT).rot('y', s * 90).move(s * 1.60, 1.45, 0)]
        for z in (-1, 1): g.append(block(.20, 1.0, .24, 18 + s * 2 + z, .02, .2, 'wood_aged', WD).uvbox(1, 3).rot('x', z * -24).move(s * 1.25, 2.95, z * .34))
        g.append(sweep(rect(.10, .30, .02), .22, n=16, mat='bronze', tint=BR).rot('y', 90).move(s * 1.25, ax, 0))
    w = []
    for s in (-1, 1):
        w += [sweep(rect(.20, .09, .02), R - .10, n=30, mat='bronze', tint=BR).rot('y', 90).move(s * .48, 0, 0), sweep(rect(.12, .07), R * .60, n=16, mat='bronze', tint=BD).rot('y', 90).move(s * .48, 0, 0)]
        for k in range(8): w.append(plain(.10, R - .42, .17, 'wood_aged', WD * (.85 + .05 * (k % 4))).uvbox(1, k).move(0, (R - .42) / 2 + .28, 0).rot('x', 45 * k + 8).move(s * .48, 0, 0))
        w.append(lathz([(.30, -.09), (.36, -.06), (.36, .06), (.30, .09)], 14, tint=BR, ang=30).rot('y', 90).move(s * .48, 0, 0))
    for k in range(16): w.append(plain(1.10, .56, .055, 'wood_aged', WD * (.72 + .07 * (k * 5 % 4))).uvbox(0, k).rot('x', 14).move(0, R - .16, 0).rot('x', 22.5 * k)); w.append(plain(1.02, .05, .05, 'bronze', BD).move(0, R - .42, .04).rot('x', 22.5 * k)) if k % 2 == 0 else None
    w += [lathz([(.13, -1.62), (.15, -1.55), (.15, 1.55), (.13, 1.62)], 10, tint=BD, cap0=True).rot('y', 90), lathz([(.24, -.42), (.24, .42)], 12, mat='wood_aged', tint=WD).rot('y', 90)]
    return dict(geo=join(g), kids=dict(water_wheel_rotor=((0, ax, 0), join(w), None, 'rotates about local X')), cull=True, col=[cbox(s * 1.25, 1.45, 0, .38, 1.45, .74) for s in (-1, 1)] + [cbox(0, ax, 0, .56, 2.0, 2.0)], note='wheel radius 2.95, axle y=3.15, rim bottom y=0.2; race runs along Z')


@prop
def crank_wheel():
    g = [box(.80, .12, .80, .03, tint=ST).move(0, .06, 0), box(.60, .10, .60, .025, tint=SL).move(0, .17, 0), lathe([(.22, .22), (.17, .30), (.145, .55), (.17, .74), (.21, .78)], 8, 'stone_carved', tint=ST, ang=30), lathe([(.20, .78), (.23, .80), (.23, .84), (.12, .86), (.10, .94)], 16, 'bronze', tint=BD, ang=35)]
    g += [glyph(.17, .24, c, .03, .01, GT).move(0, .53, .165).rot('y', 90 * k) for k, c in enumerate((14, 0, 3, 1))]; w = [lathe([(.10, -.10), (.17, -.08), (.19, -.03), (.19, .05), (.14, .09), (.07, .14), (.06, .19), (0, .21)], 14, 'bronze', tint=BR, ang=35), sweep(rect(.055, .05, .014), .50, n=28, mat='bronze', tint=BR).rot('x', 90)]
    for k in range(6): w.append(join([tube([(.14, 0, 0), (.32, .012, 0), (.50, 0, 0), (.58, 0, 0)], (.030, .022, .026), 6, 'bronze', tint=BR), tube([(.55, 0, 0), (.60, 0, 0), (.70, 0, 0), (.76, 0, 0)], [.028, .036, .034, .024], 7, 'wood_aged', tint=WD, ang=50)]).rot('y', 60 * k))
    return dict(geo=join(g), kids=dict(crank_wheel_rotor=((0, 1.02, 0), join(w), None, 'rotates about local Y')), col=[cbox(0, .55, 0, .32, .55, .32)], note='grip height 1.02 m, grip radius 0.68 m')


@prop
def counterweight_ancient():
    g = [block(1.15, 1.35, 1.15, 5, .06, .5, 'stone_carved', ST, skew=.006).move(0, .70, 0), block(.95, .20, .95, 6, .04, .3, 'stone_carved', SL).move(0, 1.46, 0)]
    for y in (.28, 1.14): g.append(plain(1.21, .13, 1.21, 'bronze', BR).move(0, y, 0))
    g.append(around(lambda k: join([glyph(.52, .52, (6, 9, 13, 1)[k], .06, .025, GT).move(0, .71, .63)] + [plain(.10, 1.0, .05, 'bronze', BD).move(x, .71, .60) for x in (-.42, .42)]))); g.append(lathe([(.20, 1.55), (.24, 1.57), (.20, 1.64), (.08, 1.68)], 12, 'bronze', tint=BR, ang=35))
    for k in range(4): g.append(sweep(rect(.045, .045, .012), .10, n=10, mat='bronze', tint=BR if k % 2 else BD).scale(.8, 1.35, 1).rot('y', 90 * k + 20).move(0, 1.76 + .20 * k, 0))
    return dict(geo=join(g), col=[cbox(0, .78, 0, .60, .78, .60)], note='hang point (0, 2.45, 0)')


def trough(L, z0=0):
    g = []; r = RNG(4)
    for s in (-1, 1):
        for i in range(3): a, b = -2 + 4 * i / 3, -2 + 4 * (i + 1) / 3; g.append(block(.46, .34, b - a - .010, 90 + i + 5 * (s > 0), .035, .4, 'stone_carved', SL, skew=.004).move(s * 1.24, .19, (a + b) / 2))
        for i in range(4): a, b = -2 + i, -1 + i; g.append(block(.40, 1.02, b - a - .010, 100 + i + 5 * (s > 0), .035, .3, 'stone_carved', ST, skew=.004).move(s * 1.22, -.49, (a + b) / 2))
        g += [plain(.03, .09, 4.0, 'bronze', BR).move(s * 1.015, -.02, 0)]; g += [glyph(.56, .56, c, .05, .025, GT).rot('y', s * 90).move(s * 1.46, -.46, z) for z, c in ((-1.0, 14), (1.0, 13))]
    g.append(plain(2.1, .10, 4.0, 'masonry', SL * .7).move(0, -.90, 0)); return g


@prop
def aqueduct():
    g = trough(4)
    for z in (-1.0, 1.0): g += [block(2.95, .34, .62, 120 + int(z), .04, .3, 'stone_carved', ST, skew=.004).move(0, -1.14, z), block(2.2, .30, .50, 124 + int(z), .04, .3, 'stone_carved', SD, skew=.004).move(0, -1.45, z)]
    g.append(plain(2.6, .16, 4.0, tint=SD).move(0, -1.0, 0)); return dict(geo=join(g), ground=None, cull=True, col=[cbox(s * 1.24, -.32, 0, .23, .68, 2) for s in (-1, 1)] + [cbox(0, -.95, 0, 1.45, .10, 2)], note='tiles along Z every 4 m; inner width 2.0 m, bed y=-0.85, water surface y=0, coping top y=0.36 (walkable, 0.46 m wide)')
@prop
def channel_edge():
    r = RNG(3); g = []; e = np.array([-2, -.9, .1, 1.05, 2]); 
    for i, (a, b) in enumerate(zip(e, e[1:])): g.append(block(.42, .46, b - a - .010, 130 + i, .035, .5, 'stone_carved', ST, skew=.005).move(0, .02, (a + b) / 2)); g.append(plate(b - a - .3, .10, .03, .012, 'bronze', BD).rot('y', 90).move(.225, .12, (a + b) / 2)) if i % 2 else None
    return dict(geo=join(g), ground=None, col=[cbox(0, .02, 0, .21, .23, 2)], note='kerb along Z, top y=0.25, foot y=-0.21, bronze lip faces the water at +X')


def pipe(P, r=.20, flanges=(0, -1), n=12, m=None, tint=BR):
    P = np.asarray(P, float); Q = P if m is None else resample(P, m); g = [tube(Q, r, n, 'bronze', tint=tint, ang=60, cap0=False, cap1=False)]; T = nz(np.gradient(Q, axis=0))
    for i in flanges: g.append(join([lathe([(r, -.045), (r * 1.42, -.04), (r * 1.42, .04), (r, .045)], n, 'bronze', tint=BD, ang=30)] + [pebolt().move(0, 0, r * 1.22).rot('y', 60 * k) for k in range(6)]).mx(align(T[i])).move(*Q[i]))
    return join(g)
def pebolt(): return plain(.045, .115, .045, 'bronze', BR)


@prop
def pipe_straight():
    g = [pipe([(0, .30, -1.955), (0, .30, 0), (0, .30, 1.955)])]
    for z in (-.95, .95): g += [box(.52, .16, .20, .03, tint=ST).move(0, .06, z), sweep(rect(.03, .10, .008), .215, 0, 180, 10, 'bronze', tint=BD).move(0, .30, z)]
    g.append(lathe([(.20, -.05), (.235, -.03), (.235, .03), (.20, .05)], 12, 'bronze', tint=BD, ang=30).rot('x', 90).move(0, .30, 0)); return dict(geo=join(g), col=[cbox(0, .28, 0, .21, .28, 2)], note='runs along Z, bore axis at y=0.30, ends z=+/-2')
@prop
def pipe_bend():
    a = np.linspace(0, np.pi / 2, 7); P = [(0, .30, -.555)] + [(.45 - .45 * np.cos(t), .30, -.45 + .45 * np.sin(t)) for t in a] + [(.555, .30, 0)]; return dict(geo=join([pipe(P), box(.40, .16, .40, .03, tint=ST).move(.13, .06, -.13)]), col=[cbox(.14, .28, -.14, .42, .28, .24, np.radians(-45))], note='90 degree bend: ports (0, 0.30, -0.6) facing -Z and (0.6, 0.30, 0) facing +X')
@prop
def valve():
    g = [pipe([(0, .30, -.455), (0, .30, 0), (0, .30, .455)]), lathe([(.20, -.20), (.30, -.12), (.32, 0), (.30, .12), (.20, .20)], 14, 'bronze', tint=BR, ang=40).rot('x', 90).move(0, .30, 0), lathe([(.17, .54), (.19, .60), (.13, .64), (.10, .80), (.13, .82), (.13, .86), (.05, .88), (.04, .98)], 12, 'bronze', tint=BD, ang=35), box(.44, .10, .34, .025, tint=ST).move(0, .04, 0), glyph(.20, .20, 14, .03, .01, GT).rot('y', 90).move(.325, .30, 0), glyph(.20, .20, 14, .03, .01, GT).rot('y', -90).move(-.325, .30, 0)]
    w = [sweep(rect(.045, .04, .012), .24, n=22, mat='bronze', tint=BR).rot('x', 90), lathe([(.05, -.03), (.065, -.02), (.065, .025), (.03, .05), (0, .055)], 10, 'bronze', tint=BR, ang=35)] + [tube([(.04, 0, 0), (.14, .015, 0), (.235, 0, 0)], (.018, .014), 5, 'bronze', tint=BR).rot('y', 72 * k) for k in range(5)]
    return dict(geo=join(g), kids=dict(valve_wheel=((0, .98, 0), join(w), None, 'rotates about local Y')), col=[cbox(0, .45, 0, .32, .45, .48)], note='inline with pipes: bore y=0.30, ends z=+/-0.5')


@prop
def pump_column():
    g = [box(1.30, .22, 1.30, .04, tint=ST).move(0, .11, 0), box(1.08, .16, 1.08, .03, tint=SL).move(0, .30, 0)]; g.append(lathe([(.46, .38), (.46, .46), (.38, .50), (.36, .95), (.40, 1.0), (.40, 1.08), (.34, 1.12)], 18, 'bronze', tint=BR, ang=30)); g.append(paint(lathe([(.28, 1.10), (.28, 1.55), (.28, 2.02)], 14, 'crystal', cap0=False, cap1=False, tint=(1, 1, 1), ao=.3, ang=50), lambda p: mixc((.03, .42, .38), (.12, .85, .75), (p[:, 1] - 1.1) / .9)))
    g.append(lathe([(.34, 2.0), (.40, 2.04), (.40, 2.12), (.36, 2.17), (.33, 2.55), (.40, 2.60), (.40, 2.68), (.22, 2.80), (.10, 2.84), (.09, 2.98)], 18, 'bronze', tint=BR, ang=30))
    for k in range(6): g.append(lathe([(.025, 1.08), (.025, 2.04)], 6, 'bronze', tint=BD, cap0=False, cap1=False).move(.345 * np.cos(k * np.pi / 3), 0, .345 * np.sin(k * np.pi / 3)))
    for k in range(4): g.append(glyph(.30, .30, (14, 12, 1, 15)[k], .05, .02, GT).move(0, .72, .39).rot('y', 90 * k + 45))
    for s in (-1, 1): g.append(pipe([(s * .30, 2.36, 0), (s * .62, 2.36, 0), (s * .74, 2.24, 0), (s * .74, 1.6, 0), (s * .74, .55, 0), (s * .74, .30, 0)], .085, (-1,), 8, tint=BD)); g.append(box(.34, .22, .34, .03, tint=ST).move(s * .74, .11, 0))
    p = [lathe([(.055, -.55), (.055, .28)], 8, 'bronze', tint=BD), lathe([(.20, .26), (.24, .29), (.24, .38), (.16, .44), (0, .46)], 14, 'bronze', tint=BR, ang=35), join([tube([(-.30, .33, 0), (0, .35, 0), (.30, .33, 0)], (.035, .045, .035), 7, 'bronze', tint=BR)])]
    return dict(geo=join(g), kids=dict(pump_column_piston=((0, 3.02, 0), join(p), None, 'slides on local Y, 0 to -0.25 m')), col=[cbox(0, 1.4, 0, .52, 1.4, .52), cbox(.74, .9, 0, .12, .9, .12), cbox(-.74, .9, 0, .12, .9, .12)])


@prop
def machine_core():
    CY = 2.95; C = (0, CY, 0); g = [lathe([(2.35, 0), (2.35, .16), (2.30, .20), (1.98, .20), (1.98, .38), (1.93, .42), (1.62, .42), (1.62, .58), (1.57, .62), (0, .62)], 12, 'stone_carved', tint=ST, ang=30, cap0=False, cap1=False, a0=np.pi / 12).uvbox()]
    g += [plate(.62, .11, .03, .012, 'bronze', BR).move(0, .095, 2.295).rot('y', 30 * k + 15) for k in range(12)]; g += [glyph(.34, .34, (4, 0, 5, 12, 6, 0, 7, 15)[k], .04, .02, GT).rot('x', -90).move(0, .655, 1.28).rot('y', 45 * k) for k in range(8)]
    g.append(sweep(rect(.04, .03), 1.02, n=28, mat='glow', tint=GL, ao=0, wear=0).rot('x', 90).move(0, .625, 0)); g.append(lathe([(.62, .62), (.58, .69), (.42, .74), (.26, .80), (.28, .87), (.34, .89), (.22, .93), (.0, .94)], 14, 'bronze', tint=BR, ang=35))
    for k in range(4):                                        # claws carrying the fixed cradle ring
        P = resample([(1.62, .55, 0), (2.10, 1.10, 0), (2.42, 2.0, 0), (2.40, 2.95, 0), (2.32, 3.3, 0)], 9); g.append(join([tube(P, [.17, .15, .13, .12, .11, .10, .10, .10, .06], 6, 'bronze', tint=BR, ang=35, flat=1.3), block(.62, .46, .56, 200 + k, .05, .3, 'stone_carved', SL).move(1.66, .82, 0), glyph(.34, .28, (3, 8, 1, 2)[k], .04, .015, GT).rot('y', 90).move(2.0, .84, 0)]).rot('y', 90 * k + 45))
    g += [sweep(rect(.13, .20, .03), 2.34, n=44, mat='bronze', tint=BD).rot('x', 90).move(*C), sweep(rect(.03, .05), 2.255, n=44, mat='glow', tint=GL, ao=0, wear=0).rot('x', 90).move(*C)]; g += [plate(.24, .15, .05, .02, 'stone_carved', SL).move(0, 0, 2.42).rot('y', 30 * k).move(*C) for k in range(12)]
    # overhead arm with a hanging lens
    g.append(tube(resample([(0, .62, -1.45), (0, 2.2, -2.62), (0, 4.4, -2.35), (0, 5.35, -1.1), (0, 5.42, -.15)], 11), [.16, .15, .13, .12, .11, .11, .10, .10, .09, .09, .08], 7, 'bronze', tint=BR, ang=40)); g.append(lathe([(.05, 5.0), (.16, 5.06), (.24, 5.20), (.24, 5.32), (.10, 5.42), (.09, 5.52), (0, 5.54)], 14, 'bronze', tint=BR, ang=35))
    def orb(r, m, t): return lathe([(0, -r), (r * .7, -r * .7), (r, 0), (r * .7, r * .7), (0, r)], 10, m, cap0=False, cap1=False, tint=t, ang=60)
    def ring(R, w, d, n, t, k, orbs, cells):
        q = [sweep(rect(w, d, min(w, d) * .22), R, n=n, mat='bronze', tint=t), sweep(rect(.02, d * 1.06), R, n=n, mat='stone_carved', tint=SL)]
        for a in range(k): q += [glyph(w * 1.05, w * 1.05, cells[a % len(cells)], .02, .008, GT).move(0, R, d / 2 + .018).rot('z', 360 / k * a), glyph(w * 1.05, w * 1.05, cells[a % len(cells)], .02, .008, GT).rot('y', 180).move(0, R, -d / 2 - .018).rot('z', 360 / k * a)]
        for a, r, m, c in orbs: q.append(join([orb(r, m, c), sweep(rect(.02, .03), r * 1.35, n=14, mat='bronze', tint=BR).rot('x', 70)]).move(0, R, 0).rot('z', a))
        return join(q)
    r1 = ring(1.82, .25, .12, 40, BR, 8, [(22, .11, 'bronze', BR), (200, .10, 'crystal', (.08, .7, .62))], (1, 0, 9, 13)).rot('y', 90); r2 = ring(1.55, .20, .11, 34, BD, 6, [(50, .085, 'stone_carved', SL), (290, .08, 'bronze', BR)], (15, 12, 2)).rot('x', 90); r3 = ring(1.24, .18, .10, 28, BR, 6, [(120, .10, 'crystal', (.08, .7, .62))], (3, 8))
    co = [hull_pts(nz(RNG(4).normal(size=(26, 3))) * .40, 'crystal', 5, tint=(.16, .95, .82), ao=0, wear=0).uvbox()]; co += [sweep(rect(.035, .05, .008), .46, n=20, mat='bronze', tint=BR).rot('y', a) for a in (0, 60, 120)] + [sweep(rect(.03, .04), .46, n=20, mat='bronze', tint=BR).rot('x', 90)] + [lathe([(.10, .43), (.12, .47), (.05, .56), (.02, .74)], 8, 'bronze', tint=BR, ang=40), lathe([(.02, -.74), (.05, -.56), (.12, -.47), (.10, -.43)], 8, 'bronze', tint=BR, ang=40)]
    return dict(geo=join(g), kids=dict(mc_ring1=(C, r1, None, 'spins about local X'), mc_ring2=(C, r2, None, 'spins about local Y'), mc_ring3=(C, r3, None, 'spins about local Z'), mc_core=(C, join(co), None, 'any axis; emissive crystal')), col=[cbox(0, .10, 0, 2.2, .10, 2.2), cbox(0, .30, 0, 1.85, .12, 1.85), cbox(0, .52, 0, 1.5, .10, 1.5), cbox(0, .78, 0, .45, .16, .45), cbox(0, 3, 0, 1.6, 1.4, 1.6)] + [cbox(x * 1.45, 1.5, z * 1.45, .3, 1.5, .3, np.radians(45)) for x in (-1, 1) for z in (-1, 1)], maxd=1.4, note='centre of rotation y=2.95; rings are nested siblings that clear each other, the claws and the arm at any orientation, so they may tumble freely')


@prop
def workbench_ancient():
    g = [block(2.3, .14, .95, 5, .03, .6, 'stone_carved', SL, skew=.004).move(0, .88, 0), box(1.9, .10, .72, .02, tint=SD).move(0, .77, 0)]
    for s in (-1, 1): g += [hexa([(x * w, y, z * d) for x in (-1, 1) for y, w, d in ((.10, .24, .36), (.73, .17, .30)) for z in (-1, 1)], .03, tint=ST, seed=s + 5).move(s * .78, 0, 0), box(.62, .11, .86, .03, tint=ST).move(s * .78, .055, 0), glyph(.26, .30, 3 if s > 0 else 8, .04, .015, GT).rot('x', -6).move(s * .78, .42, .37)]
    y = .955; g += [gear(.17, 12, .035, 4, low=True).rot('x', -90).move(-.80, y + .02, .12), gear(.10, 9, .03, 3, low=True).rot('x', -90).move(-.55, y + .018, .28), gear(.12, 10, .03, 4, low=True).rot('x', -62).move(-.98, y + .06, -.20)]
    g.append(join([lathe([(.13, 0), (.14, .02), (.05, .05), (.04, .16), (.06, .20)], 12, 'bronze', tint=BR, ang=35)] + [tube(resample([(.05, .18, 0), (.12, .26, 0), (.10, .36, 0), (.04, .40, 0)], 6), (.014, .006), 5, 'bronze', tint=BR).rot('y', 120 * k) for k in range(3)] + [shard(.17, .045, 9, (.05, .5, .45), (.5, 1, .9), (.1, .75, .65)).move(0, .22, 0)]).move(.12, y, -.12))
    g.append(join([box(.40, .025, .30, .008, tint=ST), glyph(.34, .24, 10, .01, .004, GT).rot('x', -90).move(0, .017, 0)]).rot('x', 9).rot('y', -14).move(.62, y + .035, .10)); g.append(join([tube([(0, 0, 0), (.16, 0, 0)], (.012, .014), 6, 'wood_aged', tint=WD), plain(.10, .035, .035, 'bronze', BR).rot('y', 90).move(.17, 0, 0)]).rot('y', 30).move(.10, y + .02, .28)); g.append(tube([(0, 0, 0), (.12, 0, 0), (.20, 0, 0)], (.010, .010, .003), 5, 'bronze', tint=BR).rot('y', -25).move(-.28, y + .012, .30))
    g.append(join([lathe([(.055, 0), (.065, .02), (.05, .12), (.06, .14)], 9, 'bronze', tint=BD, ang=35), lathe([(.05, .125), (0, .13)], 9, 'glow', tint=GL * .8, ao=0, wear=0, cap0=False, cap1=False)]).move(.95, y, -.24)); g.append(join([box(.09, .85, .09, .02, 'bronze', BR).move(0, .42, 0), tube(resample([(0, .82, 0), (0, .98, .10), (0, .96, .32), (0, .86, .42)], 7), (.03, .02), 6, 'bronze', tint=BR), lathz([(.09, -.02), (.11, 0), (.09, .02)], 12, tint=BR).rot('x', 60).move(0, .82, .44), lathz([(.08, -.008), (.08, .012)], 12, mat='crystal', tint=(.10, .5, .46)).rot('x', 60).move(0, .82, .44)]).move(.42, y - .02, -.38))
    return dict(geo=join(g), col=[cbox(0, .48, 0, 1.14, .48, .47)], maxd=.5)


@prop
def perch_lever():
    g = [box(.34, .62, .07, .02, tint=ST).move(0, 0, .035), plate(.24, .50, .03, .012, 'bronze', BR).move(0, 0, .098), glyph(.17, .17, 7, .02, .008, GT).move(0, .145, .112)]
    for s in (-1, 1): g.append(extrude([(.06, -.17), (.24, -.12), (.27, -.07), (.24, -.02), (.06, .02)], .035, 'bronze', .008, tint=BD).rot('y', -90).move(s * .075, 0, 0))
    g.append(lathz([(.022, -.11), (.022, .11)], 8, tint=BR).rot('y', 90).move(0, -.07, .225)); a = [tube(resample([(0, 0, -.06), (0, .02, .10), (0, .07, .28), (0, .09, .46)], 7), (.030, .024, .020), 7, 'bronze', tint=BR), lathz([(.035, -.045), (.05, -.03), (.05, .03), (.035, .045)], 10, tint=BR, ang=30).rot('y', 90), tube([(-.21, .10, .46), (-.19, .10, .46), (0, .095, .46), (.19, .10, .46), (.21, .10, .46)], [.020, .026, .021, .026, .020], 8, 'wood_aged', tint=WD, ang=50)]
    for s in (-1, 1): a.append(lathe([(.012, -.035), (.034, -.02), (.034, .02), (.012, .035)], 8, 'bronze', tint=BR, ang=40).rot('z', 90).move(s * .225, .10, .46))
    a.append(lathe([(.03, -.16), (.05, -.12), (.045, -.05), (.012, -.02)], 8, 'bronze', tint=BD, ang=40).move(0, .02, -.075) if 0 else tube(resample([(0, .09, .44), (0, .17, .40), (0, .23, .43), (0, .26, .50)], 6), (.014, .004), 5, 'bronze', tint=BR))
    return dict(geo=join(g), kids=dict(perch_lever_arm=((0, -.07, .225), join(a), None, 'rotates about local X, 0 to +40 deg pulls it down')), ground=None, col=[], note='origin at the mount centre on the wall plane z=0, faces +Z; perch bar at (0, 0.03, 0.685)')


@prop
def pressure_drum():
    g = [lathe([(.92, 0), (.92, .06), (.88, .09), (.80, .09), (.78, .15), (.72, .18), (.60, .18), (.585, .10), (.585, .02)], 24, 'stone_carved', tint=ST, ang=30, cap0=False, cap1=False).uvbox(), sweep(rect(.05, .03, .008), .655, n=32, mat='bronze', tint=BR).rot('x', 90).move(0, .185, 0), sweep(rect(.014, .02), .592, n=32, mat='glow', tint=GL, ao=0, wear=0).rot('x', 90).move(0, .150, 0)]
    g += [plate(.13, .10, .04, .015, 'bronze', BD).rot('x', -90).move(0, .118, .845).rot('y', 30 * k) for k in range(12)]; p = [lathe([(.575, -.12), (.575, 0), (.555, .02), (.44, .02), (.42, .035), (0, .035)], 24, 'bronze', tint=BR, ang=30, cap0=False, cap1=False), glyph(.54, .54, 8, .02, .012, GT).rot('x', -90).move(0, .048, 0)]
    for k in range(4): p.append(join([lathe([(.055, 0), (.045, .012), (0, .014)], 8, 'stone_carved', tint=SL, cap0=False, cap1=False).move(.49 * np.cos(t), .02, .49 * np.sin(t)) for t in (k * np.pi / 2 + .25, k * np.pi / 2 + .55)]))
    return dict(geo=join(g), kids=dict(pressure_drum_plate=((0, .19, 0), join(p), None, 'sinks along local Y by 0.08 m when pressed')), col=[cbox(0, .095, 0, .82, .095, .82)], note='plate radius 0.575, top at y=0.225')


if __name__ == '__main__':
    for k in [k for k, f in PROPS.items() if f.__module__ in ('cave', 'ancient')]: PROPS.pop(k)
    build('machines', sys.argv[1:])
