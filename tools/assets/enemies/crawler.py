"""Crystal Crawler: slow, low, rock-hided ram with three crystal-bearing back plates that can break away."""
from crystals import *  # noqa: F401,F403
from paint import *  # noqa: F401,F403

LEG = {'f': ((.27, .43, .27), (.545, .470, .400), (.590, .130, .480)), 'h': ((.25, .43, -.33), (.500, .450, -.460), (.545, .115, -.575))}
bones = [('root', None, (0, 0, 0)), ('body', 'root', (0, .43, -.08)), ('chest', 'body', (0, .43, .14)), ('neck', 'chest', (0, .42, .44)), ('head', 'neck', (0, .40, .60)), ('jaw', 'head', (0, .325, .68)),
         ('tail1', 'body', (0, .40, -.60)), ('tail2', 'tail1', (0, .36, -.74))]
for s, m in (('l', 1), ('r', -1)):
    for k, pts in LEG.items():
        par = 'chest' if k == 'f' else 'body'
        for i, (x, y, z) in enumerate(pts):
            bones.append((f'leg_{k}{i + 1}_{s}', par, (x * m, y, z))); par = f'leg_{k}{i + 1}_{s}'


# ---------------------------------------------------------------- relief
def facets(p, f, seed):
    """Fractured stone: each cell is its own slightly tilted plane, split by thin cracks. Returns height, crack, id."""
    q = p + .10 / f * np.stack([fbm(p, f * .9, 2, seed=s) for s in (1, 2, 3)], 1); w = worley(q, f, seed)
    e = w[1] - w[0]; return (w[2] - .5) * sstep(.0, .16, e), sstep(.0, .10, e), w[2]


def rocky(p):
    """Mineral hide: angular scutes, chips and grit."""
    a = facets(p, 9, 3); b = facets(p, 26, 4)
    return .014 * a[0] - .008 * (1 - a[1]) + .0045 * b[0] - .003 * (1 - b[1]) + fbm(p, 50, 3) * .0035


def hide(p):
    w = worley(p, (30, 44, 30), 5); f = ridge(p, (12, 26, 12), 2, seed=2)
    return .0050 * sstep(.02, .32, w[1] - w[0]) + .0055 * (f - .4) + fbm(p, 60, 2) * .0014


def soft(p):
    seg = np.abs((p[:, 2] * 9.5 + 3 * p[:, 0] ** 2) % 1 - .5) * 2
    return .010 * sstep(0, .5, seg) + fbm(p, 22, 3) * .004


top = Prim(lambda p: smin(ellipsoid((0, .44, -.10), (.355, .205, .56))(p), ellipsoid((0, .46, .24), (.330, .195, .29))(p), .10))


def rim_fn(p):
    """Row of knobbly marginal scutes around the waist."""
    c = vec(0, .425, -.05); a, b = .385, .640; q = p - c; ang = np.arctan2(q[:, 0] / a, q[:, 2] / b); r = np.hypot(q[:, 0] / a, q[:, 2] / b)
    gap = np.abs(((ang / (2 * np.pi)) * 22) % 1 - .5) * 2; R = .046 + .016 * sstep(0, .5, gap) + .010 * np.sin(ang * 11 + 1); out = (r - 1) * np.where(np.abs(np.cos(ang)) > .7, b, (a + b) * .5 * .85)
    back = sstep(-.2, -.9, np.cos(ang)) * .25
    d = np.hypot(np.where(out > 0, out * (.62 + back), out), (q[:, 1] + np.maximum(out, 0) * .35) * 1.25) - R
    return smax(d * .8, (q[:, 2] - .43) * .9, .05)


P_ = [
    Part('trunk', top, [('body', 0), ('chest', 1)], k=.05, mat='raw', relief=soft, soft=.10),
    Part('belly', ellipsoid((0, .345, -.06), (.290, .150, .520)), 'body', k=.05, mat='belly', relief=soft, soft=.10),
    Part('rim', Prim(rim_fn), 'body', k=.018, mat='rock', relief=rocky, soft=.08),
    Part('neck', tube([(0, .43, .36), (0, .425, .50), (0, .41, .62)], [.170, .150, .130], n=5, k=.03, squash=((1, 0, 0), 1.15)), [('chest', 0), ('neck', .45), ('head', 1)], k=.06, relief=hide, soft=.05),
    Part('head', tube([(0, .405, .60), (0, .395, .74), (0, .360, .89)], [.145, .158, .105], n=5, k=.03, squash=((1, 0, 0), 1.2)), 'head', k=.03, relief=hide, soft=.03),
    Part('jawp', tube([(0, .300, .66), (0, .275, .76), (0, .285, .865)], [.075, .070, .038], n=5, k=.02, squash=((1, 0, 0), 1.45)), 'jaw', k=.010, relief=hide, soft=.02),
    Part('ram', Prim(lambda p: smin(rbox((0, .480, .865), (.262, .140, .082), .055, euler(-26))(p), rbox((0, .535, .700), (.205, .070, .150), .05, euler(10))(p), .04)), 'head', k=.012, mat='rock', relief=rocky, soft=.025),
    Part('ramkeel', tube([(0, .612, .640), (0, .640, .800), (0, .530, .945), (0, .390, .985)], [.030, .050, .060, .036], n=8, k=.02), 'head', k=.03, mat='rock', relief=rocky, soft=.025),
    Part('tail', tube([(0, .42, -.58), (0, .37, -.70), (0, .30, -.80)], [.150, .090, .040], n=6, k=.03, squash=((1, 0, 0), 1.2)), [('body', 0), ('tail1', .3), ('tail2', .9)], k=.06, relief=hide, soft=.05)]
P_[0].bone = 'body'
P_.insert(1, Part('fore', ellipsoid((0, .44, .27), (.300, .180, .24)), 'chest', k=.06, mat='raw', relief=soft, soft=.10))
P_ += both('boss', tube([(.170, .520, .790), (.285, .500, .835), (.325, .410, .915), (.275, .325, .985)], [.080, .078, .058, .022], n=7, k=.02), 'head', k=.022, mat='rock', relief=rocky, soft=.025)
for i, (x, y, z, r) in enumerate([(.186, .392, .805, .0200), (.196, .425, .745, .0150), (.163, .345, .865, .0125)]):
    P_ += both(f'lid{i}', sphere((x, y, z), r * 1.55), 'head', k=.012, relief=hide, soft=.02); P_ += both(f'eye{i}', sphere((x + r * .72, y + .002, z + r * .5), r), 'head', k=.002, mat='eye', soft=.006)
for i in range(4):
    x = .030 + .028 * i; P_ += both(f'peg{i}', cone((x, .298, .870 - .012 * i), (x * .98, .350, .885 - .014 * i), .0140, .0060), 'jaw', k=.004, mat='horn', soft=.01)
for k in 'fh':
    h, kn, an = [np.array(x) for x in LEG[k]]; big = 1.0 if k == 'f' else .90; ft = an * [1, 0, 1]
    P_ += both(k + 'hip', tube([h + [-.08, 0, 0], h, h * .45 + kn * .55 + [0, .02, 0], kn], [.135 * big, .130 * big, .112 * big, .100 * big], n=7, k=.03), [('chest' if k == 'f' else 'body', 0), (f'leg_{k}1_l', .35)], k=.05, relief=hide, soft=.05)
    P_ += both(k + 'shin', tube([kn, kn * .5 + an * .5 + [.008, 0, 0], an], [.100 * big, .122 * big, .082 * big], n=6, k=.03), f'leg_{k}2_l', k=.03, relief=hide, soft=.045)
    P_ += both(k + 'foot', tube([an, ft + [0, .108 * big, .012]], [.084 * big, .118 * big], n=3, k=.02), f'leg_{k}3_l', k=.03, relief=hide, soft=.035)
    P_ += both(k + 'kcap', ellipsoid(kn + [.040, .050, .012], (.092 * big, .070, .100 * big), euler(0, 0, -38)), f'leg_{k}2_l', k=.010, mat='rock', relief=rocky, soft=.02)
    P_ += both(k + 'splt', tube([kn + [.075, -.070, .03], kn * .5 + an * .5 + [.095, -.01, .035], an + [.078, .030, .035]], [.070 * big, .078 * big, .040 * big], n=5, k=.01, squash=((1, 0, .35), .60)), f'leg_{k}2_l', k=.010, mat='rock', relief=rocky, soft=.02)
    P_ += both(k + 'hcap', ellipsoid(h + [.090, .085, .0], (.105 * big, .062, .110 * big), euler(0, 0, -14)), f'leg_{k}1_l', k=.012, mat='rock', relief=rocky, soft=.03)
    for i, a in enumerate((-48, 0, 46)):
        d = np.array([np.sin(np.radians(a + 12)), 0, np.cos(np.radians(a + 12))])
        P_ += both(f'{k}toe{i}', tube([ft + d * .060 + [0, .060, 0], ft + d * .118 + [0, .052, 0], ft + d * .165 + [0, .016, 0]], [.044 * big, .036 * big, .014], n=5, k=.01), f'leg_{k}3_l', k=.012, mat='horn', relief=lambda p: fbm(p, (50, 18, 50), 3) * .003, soft=.02)
for q in P_:
    s = q.name[-2:] if q.name[-2:] in ('_l', '_r') else ''; n = q.name
    if n[1:5] in ('hip_', 'shin', 'foot', 'kcap', 'splt', 'hcap') or n[1:4] == 'toe':
        q.chart = 'leg' + n[0] + s
    elif n[:3] in ('ram', 'bos'):
        q.chart = 'ram'
    elif n[:3] in ('hea', 'nec', 'lid', 'eye'):
        q.chart = 'head'
    elif n[:3] in ('jaw', 'peg'):
        q.chart = 'jaw'
    elif n in ('trunk', 'fore'):
        q.chart = 'trunk'
body = Body('crawl', P_, res=.0082, tris=8600, soft=.05); body.extent = 1.05
body.split = dict(trunk=[(0, 1, 0), (0, -1, 0)], belly=1, ram=4, head=4, legf_l=4, legf_r=4, legh_l=4, legh_r=4, rim=[(0, 1, 0), (0, -1, 0)])


# ---------------------------------------------------------------- breakaway plates
def plate(z0, z1, seed, bone, name, clusters, tris, grow):
    g = np.random.default_rng(seed); slabs = []
    for row, zc in enumerate((z1 - (z1 - z0) * .24, z0 + (z1 - z0) * .27)):
        for a in ((-72, -38, -3, 34, 70) if row else (-60, -20, 18, 56)):      # shingled slabs following the back
            a = np.radians(a + g.uniform(-6, 6)); d = np.array([np.sin(a), np.cos(a), 0.]); o = np.array([0, .44, zc + g.uniform(-.02, .02)])
            t = np.linspace(0, .5, 400); q = o + d * t[:, None]; r = t[np.argmax(top(q.astype(F)) > 0)]; s = o + d * (r + .030 + grow + g.uniform(-.006, .016))
            R = (euler(-9 + g.uniform(-7, 5), g.uniform(-14, 14), 0).T @ euler(0, 0, -np.degrees(a)).T).T
            slabs.append(rbox(s, (g.uniform(.085, .118) * (1 - .15 * abs(np.sin(a))), g.uniform(.026, .038), (z1 - z0) * g.uniform(.30, .36)), .014, euler(0, 0, -np.degrees(a)) @ euler(-8 + g.uniform(-6, 5), g.uniform(-16, 16), g.uniform(-6, 6)), taper=.10))

    def f(p):
        x, y, z = p.T; n1 = fbm(p, 7, 2, seed=seed) * .05
        d = top(p) - .030 - grow; d = smax(d, (z0 + .03 + n1 - z), .02); d = smax(d, (z - z1 + .03 - n1), .02)
        chip = fbm(p, 16, 2, seed=seed + 2) * .014
        for q in slabs:
            d = smin(d, q(p) + chip, .012)
        d = smax(d, (.470 + n1 * .5 - .05 * np.abs(x) - y) * .9, .02)
        return smax(d, -(top(p) + .012), .012)
    parts = [Part(name, Prim(f), bone, k=0, mat='shell', relief=lambda p: rocky(p) * .55)]
    # rock collars the crystals grow from
    for i, (b, d, L, r) in enumerate(clusters):
        if L > .2:
            b = np.array(b, float); u = np.array(d, float); u /= np.linalg.norm(u); parts.append(Part(f'c{i}', cone(b - u * .02, b + u * L * .16, r * 1.25, r * .95), bone, k=.05, mat='shell', relief=lambda p: rocky(p) * .8))
    q = Body(name, parts, res=.0075, tris=tris, soft=.02); q.extent = 1.05; q.attach = bone; q.split = {name: [(0, 1, 0), (.9, .15, 0), (-.9, .15, 0), (0, -1, 0)]}; q.origin = (0, .56, (z0 + z1) / 2)
    for r in parts:
        r.chart = name
    g = np.random.default_rng(seed); items = []
    for i, (b, d, L, r) in enumerate(clusters):
        d = np.array(d, float); d /= np.linalg.norm(d); items.append(crystal(np.array(b) - d * .03, d, L + .03, r, seed * 50 + i))
        for j in range(3 if L > .2 else 1):     # satellites hugging the main point
            o = g.normal(size=3) * [1, .2, 1]; o /= np.linalg.norm(o); dd = d + o * g.uniform(.25, .55); items.append(crystal(np.array(b) + o * r * 1.0 - d * .03, dd, L * g.uniform(.30, .62), r * g.uniform(.38, .62), seed * 90 + i * 7 + j))
    v, fc, n, u = merge(items)
    return q, Facets(name + '_crystal', v, fc, n, u, 'crystal', attach=bone, parent=name)


shells = [
    plate(.10, .46, 3, 'chest', 'shell_a', [((.150, .645, .27), (.55, 1, .10), .25, .048), ((-.165, .640, .22), (-.62, 1, -.10), .29, .054), ((.01, .690, .34), (.05, .8, .55), .15, .034), ((-.05, .675, .17), (-.1, 1, .15), .16, .036), ((.255, .575, .20), (1, .7, .1), .14, .032)], 640, 0),
    plate(-.29, .12, 5, 'body', 'shell_b', [((.03, .700, -.10), (.08, 1, -.16), .345, .066), ((-.150, .665, -.17), (-.5, 1, -.32), .30, .056), ((.170, .655, -.02), (.62, 1, .05), .27, .052), ((.120, .665, -.22), (.42, 1, -.55), .24, .046), ((-.215, .625, .01), (-.95, 1, .12), .21, .042), ((-.04, .705, .04), (-.12, 1, .30), .19, .040), ((.275, .565, -.13), (1, .55, -.1), .15, .034)], 820, .012),
    plate(-.62, -.26, 9, 'body', 'shell_c', [((-.02, .635, -.38), (-.05, 1, -.60), .28, .052), ((.140, .600, -.42), (.55, 1, -.75), .22, .043), ((-.165, .595, -.40), (-.70, 1, -.60), .24, .046), ((.03, .560, -.54), (.1, .8, -1), .18, .038)], 640, -.012)]

# ---------------------------------------------------------------- paint
SLATE, DEEP, DUST, MOSS = rgb('#4a5357'), rgb('#23292e'), rgb('#8b9490'), rgb('#4f6a5c')
HIDE, HIDE2, FLESH, WAX = rgb('#474647'), rgb('#292a2d'), rgb('#a8694a'), rgb('#e0a468')
AMBER = rgb('#ff8a2a')


def shade(c):
    P = c['P']; n = len(P); one = np.ones((n, 1), F); x, y, z = P.T; M = c['mat']
    rk, sh, bl, rw, ey, hn = clamp(M('rock') + M('shell')), M('shell'), M('belly'), M('raw'), M('eye'), M('horn'); sk = clamp(1 - rk - bl - rw - ey - hn)
    b1 = fbm(P, 5, 4, seed=4); f1 = facets(P, 9, 3); f2 = facets(P, 26, 4); up = sstep(.35, .95, c['N'][:, 1])
    rock = mix(one * SLATE, one * DEEP, sstep(-.05, .40, b1) * .75); rock = tone(rock, .80 + .30 * f1[2] + .14 * f2[2])
    rock = mix(rock, one * DUST, up * sstep(.05, .40, fbm(P, 10, 4, seed=8)) * .35); rock = mix(rock, one * MOSS, up * sstep(.12, .32, fbm(P, 7, 4, seed=12)) * .4)
    teal = sstep(.80, .93, ridge(P, 5.0, 3, seed=5)) * sstep(.45, .65, y)      # crystal veins seeping through the stone
    rock = mix(rock, one * rgb('#2f8f8c'), teal * (.35 + .5 * sh))
    hide_ = mix(one * HIDE, one * HIDE2, sstep(-.15, .25, b1)); hide_ = mix(hide_, one * SLATE * .8, sstep(.45, .62, y) * .5); hide_ = tone(hide_, 1 - .35 * sstep(.22, .02, y))
    seg = np.abs((z * 9.5 + 3 * x ** 2) % 1 - .5) * 2; v = sstep(.68, .84, ridge(P, 9, 3, seed=6))
    fl = mix(one * WAX, one * FLESH, clamp(sstep(-.2, .25, b1) * .6 + (1 - sstep(0, .5, seg)) * .7)); fl = mix(fl, one * rgb('#5a2f2c'), v * .5)
    raw = mix(fl * .85, one * rgb('#3b3a3c'), sstep(-.05, .2, fbm(P, 7, 3, seed=14)) * .75)
    base = rock * rk[:, None] + hide_ * sk[:, None] + fl * bl[:, None] + raw * rw[:, None] + one * rgb('#0e2a2a') * ey[:, None] + mix(one * rgb('#2a2624'), one * DUST * .8, sstep(-.1, .35, fbm(P, (40, 14, 40), 3)) * .5) * hn[:, None]
    rough = rk * .78 + sk * .66 + bl * .42 + rw * .46 + ey * .12 + hn * .45
    base, rough = finish(c, base, rough, freq=9, var=.15, edge=.6, cave=.55, ao=.45)
    bel = clamp(bl + .0) * (.25 + .75 * sstep(0, .6, seg)) * (1 - v * .6) * sstep(.42, .30, y)
    joint = sk * sstep(.35, .0, c['ao']) * .0
    g = clamp(bel * .85 + rw * (.10 + .35 * v) * sstep(.45, .6, y) + joint)
    inner = sk * np.exp(-((np.abs(x) - .33) ** 2 + (y - .36) ** 2) / .010) * sstep(-.1, -.7, c['N'][:, 1]) * .55 * sstep(.0, .3, fbm(P, 16, 2) + .2)   # leg pits
    emi = AMBER[None] * clamp(g + inner)[:, None] + rgb('#ffd890')[None] * (g ** 3 * .35)[:, None] + rgb('#53e0cf')[None] * (ey * .9 + teal * sh * .45 + teal * rk * .15)[:, None]
    return dict(base=base, rough=rough, emi=emi.astype(F))


items = []; own = []
for m, s in ((1, 'l'), (-1, 'r')):
    for leg, dz, L, r, b in (('f', .02, .17, .036, (.60, .53, .39)), ('f', .3, .11, .026, (.60, .50, .46)), ('h', -.35, .13, .030, (.555, .50, -.48))):
        it = crystal(np.array(b) * [m, 1, 1], (.55 * m, 1, dz), L, r, int(L * 1000) + (m > 0)); items.append(it); own += [f'leg_{leg}2_{s}'] * len(it[0])
v_, f_, n_, u_ = merge(items); idx_ = {b[0]: i for i, b in enumerate(bones)}; w_ = np.zeros((len(v_), len(bones))); w_[np.arange(len(v_)), [idx_[o] for o in own]] = 1
knees = Facets('knee_crystals', v_, f_, n_, u_, 'crystal', weights=w_); knees.mesh = 'crawler_knees'

creature = Creature('crawler', bones, [body, knees] + [x for s in shells for x in s], shade, ao_dist=.30, slots={
    'main': dict(size=1024, material='crawler_body', emissive=1.6), 'crystal': dict(size=256, material='crawler_crystal', emissive=1.5, paint=TEAL)})
creature.ss = 2
if __name__ == '__main__':
    run(creature)
