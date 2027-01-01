"""Cave Skitterer: eyeless pack hunter with a pale plated back, fern-like feelers and a glowing amber abdomen.

Three breeds share the model: two of them have something of their own on the back (a crest of spikes, a growth of fungus), each on a
bone that the animator shrinks away for the others.
"""
from pipeline import *  # noqa: F401,F403
from paint import *  # noqa: F401,F403

# ---------------------------------------------------------------- skeleton
LEGS = {  # hip, knee, foot (left side)
    'f': ((.062, .285, .150), (.200, .455, .270), (.315, 0, .470)),
    'm': ((.074, .280, .050), (.262, .480, .065), (.430, 0, .070)),
    'h': ((.066, .285, -.050), (.215, .500, -.190), (.345, 0, -.420)),
}
FROND = [(.030, .345, .235), (.062, .455, .265), (.112, .540, .345), (.165, .570, .455), (.205, .535, .575)]
bones = [('root', None, (0, 0, 0)), ('body', 'root', (0, .30, .05)), ('abdomen1', 'body', (0, .325, -.09)), ('abdomen2', 'abdomen1', (0, .35, -.23)),
         ('head', 'body', (0, .305, .17)), ('jaw_up', 'head', (0, .320, .315)), ('jaw_lo', 'head', (0, .268, .305)),
         ('crest1', 'body', (0, .39, .02)), ('crest2', 'abdomen1', (0, .41, -.13)), ('crest3', 'abdomen2', (0, .44, -.28)), ('growth', 'abdomen2', (0, .44, -.24))]
for s, m in (('l', 1), ('r', -1)):
    par = 'head'
    for i in range(3):
        x, y, z = FROND[i]; bones.append((f'frond{i + 1}_{s}', par, (x * m, y, z))); par = f'frond{i + 1}_{s}'
    for k, (h, kn, ft) in LEGS.items():
        h2 = tuple(np.array(h) + (np.array(kn) - h) * .16)
        bones += [(f'leg_{k}1_{s}', 'body', (h[0] * m, h[1], h[2])), (f'leg_{k}2_{s}', f'leg_{k}1_{s}', (h2[0] * m, h2[1], h2[2])), (f'leg_{k}3_{s}', f'leg_{k}2_{s}', (kn[0] * m, kn[1], kn[2]))]

# ---------------------------------------------------------------- body
core = tube([(0, .292, .215), (0, .302, .10), (0, .305, .0), (0, .325, -.09)], [.052, .082, .084, .070], n=7, k=.03, squash=((0, 1, 0), .9))
sack = ellipsoid((0, .352, -.262), (.112, .102, .165), euler(-10))
back = Prim(lambda p: smin(ellipsoid((0, .305, .06), (.098, .098, .155))(p), ellipsoid((0, .355, -.235), (.118, .108, .175), euler(-10))(p), .10))


def plate(z0, z1, lift, low, keel=.03):
    """One overlapping back plate; the rear edge flares and runs to a point along the spine."""
    def f(p):
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        u = clamp((z0 - z) / (z0 - z1))
        d = back(p) - (.002 + lift * u * u)
        ax = np.abs(x); ze = z1 - keel * np.exp(-(x / .022) ** 2) + .035 * (ax / .1) ** 2 + .006 * np.cos(ax * 210)
        d = smax(d, (ze - z) * .8, .005); d = smax(d, z - z0, .02)
        return smax(d, (low + .05 * u - y + .012 * np.sin(z * 150)) * .8, .008)
    return Prim(f)


head = tube([(0, .312, .165), (0, .312, .245), (0, .296, .325)], [.058, .056, .026], n=5, k=.02, squash=((1, 0, 0), 1.12))
hood = Prim(lambda p: smax(tube([(0, .322, .165), (0, .327, .25), (0, .305, .345)], [.062, .058, .020], n=5, k=.02, squash=((1, 0, 0), 1.2))(p),
                           np.maximum((.300 - .10 * (p[:, 2] - .2) - p[:, 1]) * .9, (.150 + .3 * np.abs(p[:, 0]) - p[:, 2])), .008))


def chitin(p):
    """Fine growth lines, pores and pitting."""
    w = worley(p, 150, 3); g = np.sin(p[:, 2] * 520 + fbm(p, 30, 2) * 9) * .00022
    return g + fbm(p, 45, 3, seed=2) * .0016 - .0010 * sstep(.30, .10, w[0]) * sstep(-.05, .15, fbm(p, 14, 2, seed=8))


def leathery(p):
    w = worley(p, 85, 5); return .0016 * sstep(.02, .3, w[1] - w[0]) + fbm(p, 60, 3) * .0012


def veins(p):
    """Branching dark vessels under translucent skin (0 vessel .. 1 clear)."""
    r = np.maximum(ridge(p, (7, 9, 5), 2, seed=3), ridge(p, (15, 17, 11), 2, seed=11) - .12)
    return sstep(.80, .52, r)


def sackskin(p):
    seg = np.abs(((p[:, 2] + .15 * p[:, 1]) * 17) % 1 - .5) * 2      # soft ring segments
    return .0035 * veins(p) + .0040 * sstep(0, .35, seg) + fbm(p, 70, 3) * .0010


def shin(p):
    return fbm(p, (90, 26, 90), 3, seed=2) * .0016


parts = [
    Part('core', core, [('body', 0.55), ('abdomen1', 1.0)], mat='skin', relief=leathery),
    Part('sack', sack, 'abdomen2', k=.035, mat='sack', relief=sackskin),
    Part('tip', tube([(0, .372, -.405), (0, .392, -.445), (0, .425, -.462)], [.028, .015, .004], n=5, k=.01), 'abdomen2', k=.03, mat='chitin', relief=chitin),
    Part('plate4', plate(-.17, -.325, .015, .365, .05), 'abdomen2', k=.002, mat='chitin', relief=chitin, soft=.012),
    Part('plate3', plate(-.055, -.195, .017, .325, .04), 'abdomen1', k=.002, mat='chitin', relief=chitin, soft=.012),
    Part('plate2', plate(.075, -.070, .016, .300, .035), 'body', k=.002, mat='chitin', relief=chitin, soft=.012),
    Part('plate1', plate(.180, .055, .015, .300, .03), 'body', k=.002, mat='chitin', relief=chitin, soft=.012),
    Part('head', head, 'head', k=.02, mat='skin', relief=leathery),
    Part('hood', hood, 'head', k=.003, mat='chitin', relief=chitin, soft=.012),
    # mouth cleft, then the hooked jaws that open vertically
    Part('cleft', ellipsoid((0, .292, .345), (.016, .030, .035)), k=.012, op='sub'),
]
# sensory pits instead of eyes
for i, (x, y, z, r) in enumerate([(.050, .322, .262, .0085), (.044, .326, .288, .0065), (.036, .325, .309, .005), (.057, .316, .236, .006)]):
    for m in (1, -1):
        parts.append(Part(f'pit{i}', sphere((x * m * 1.04, y, z), r), k=.004, op='sub'))
for q in both('ju', tube([(.020, .315, .305), (.030, .335, .350), (.026, .318, .405), (.012, .272, .428)], [.0135, .0125, .0085, .0022], n=9, k=.004, squash=((1, 0, 0), .75)), 'jaw_up', k=.006, mat='horn', soft=.008): parts.append(q)
for q in both('jl', tube([(.022, .268, .290), (.034, .240, .335), (.032, .240, .385), (.020, .272, .412)], [.0130, .0115, .0080, .0020], n=9, k=.004, squash=((1, 0, 0), .75)), 'jaw_lo', k=.006, mat='horn', soft=.008): parts.append(q)
# a saw edge along the inside of the hooks, and a pair of palps working between them
for i, (t, L) in enumerate(((.38, .0115), (.56, .0105), (.72, .0085))):
    for tag, pts, bone, sg in (('ut', [(.020, .315, .305), (.030, .335, .350), (.026, .318, .405), (.012, .272, .428)], 'jaw_up', -1), ('lt', [(.022, .268, .290), (.034, .240, .335), (.032, .240, .385), (.020, .272, .412)], 'jaw_lo', 1)):
        q0 = bez(np.array(pts), 40)[int(t * 39)]; parts += both(f'{tag}{i}', cone(q0, q0 + np.array([-.004, sg * L, -.003]), .0058, .0008), bone, k=.003, mat='horn', soft=.004)
parts += both('palp', tube([(.014, .282, .318), (.024, .262, .350), (.014, .248, .376)], [.0075, .0062, .0030], n=7, k=.003), 'jaw_lo', k=.006, mat='limb', soft=.008)
# ribs of the belly, and a barbed tip
for i, z in enumerate((.135, .085, .035, -.015, -.065)):
    parts.append(Part(f'rib{i}', tube([(-.060, .262, z), (-.030, .226 + .002 * i, z + .006), (0, .220 + .002 * i, z + .008), (.030, .226 + .002 * i, z + .006), (.060, .262, z)], [.0050, .0078, .0085, .0078, .0050], n=9, k=.004), 'body' if i < 3 else 'abdomen1', k=.010, mat='skin', relief=leathery, soft=.010))
parts += both('barb', cone((.012, .396, -.440), (.040, .418, -.470), .0072, .0010), 'abdomen2', k=.005, mat='chitin', soft=.006)
# feeler stalks
for q in both('stalk', tube(FROND, [.0135, .0085, .0060, .0045, .0022], n=14, k=.004), [('frond1_l', 0.02), ('frond1_l', .12), ('frond2_l', .42), ('frond3_l', .75)], k=.014, mat='limb'): parts.append(q)


def legparts(k):
    h, kn, ft = [np.array(x, float) for x in LEGS[k]]; out = []
    h2 = h + (kn - h) * .16; up = np.array([0, 1., 0])
    out += both(f'{k}cox', tube([h * [.75, 1, 1], h, h2], [.030, .027, .0165], k=.006), f'leg_{k}1_l', k=.018, mat='skin', relief=leathery, soft=.012)
    mid = (h2 + kn) / 2 + up * .012
    # femur: flattened blade with a crest
    ax = np.cross(kn - h2, up); ax /= np.linalg.norm(ax)
    out += both(f'{k}fem', tube([h2, mid, kn], [.0145, .0165, .0120], n=6, k=.004, squash=(ax, .72)), f'leg_{k}2_l', k=.006, mat='limb', relief=shin, soft=.012)
    out += both(f'{k}kne', sphere(kn, .0150), f'leg_{k}3_l', k=.006, mat='limb', soft=.010)
    d = ft - kn; o = np.array([d[0], 0, d[2]]); o /= np.linalg.norm(o)
    pts = [kn, kn + d * .22 + o * .020, kn + d * .60 + o * .018, ft + [0, .004, 0]]
    out += both(f'{k}tib', tube(pts, [.0125, .0130, .0085, .0032], n=9, k=.004, squash=(ax, .8)), f'leg_{k}3_l', k=.005, mat='limb', relief=shin, soft=.010)
    # thorns along the shin and one at the knee
    for t, L in ((.0, .046), (.18, .020), (.30, .034), (.38, .016), (.46, .026), (.54, .014), (.62, .019), (.72, .011)):
        b = kn + d * t + o * (.018 if t else 0); n = o * .75 + up * (.75 if t == 0 else .35); n /= np.linalg.norm(n)
        out += both(f'{k}th{t}', cone(b, b + n * L, .0070 * (1 - t * .4), .0016), f'leg_{k}3_l', k=.006, mat='limb', soft=.010)
    for q in out:
        q.chart = f'leg{k}' + q.name[-2:]
    return out


for k in LEGS:
    parts += legparts(k)

body = Body('skit', parts, res=.0034, tris=8600, soft=.022)
body.extent = .72
# ---------------------------------------------------------------- what only some of them have
C_ = []
for i, (z, h, b) in enumerate(((.115, .050, 'crest1'), (.060, .074, 'crest1'), (.000, .086, 'crest1'), (-.085, .080, 'crest2'), (-.150, .092, 'crest2'), (-.215, .098, 'crest3'), (-.285, .088, 'crest3'), (-.345, .066, 'crest3'))):
    y0 = .400 + .055 * sstep(-.02, -.25, np.array([z], F))[0] - .05 * sstep(.05, .15, np.array([z], F))[0] - .03 * sstep(-.28, -.38, np.array([z], F))[0]
    y0 += .012; h *= 1.45
    C_.append(Part(f'sp{i}', tube([(0, y0 - .020, z + .004), (0, y0 + h * .45, z - .006), (0, y0 + h, z - .034)], [.0165, .0105, .0012], n=6, k=.004, squash=((1, 0, 0), .62)), b, k=.003, mat='chitin', relief=chitin, soft=.006))
    C_ += both(f'ss{i}', tube([(.040, y0 - .034, z), (.056, y0 - .008 + h * .18, z - .010), (.072, y0 + h * .34, z - .030)], [.0115, .0078, .0010], n=6, k=.003), b, k=.003, mat='chitin', relief=chitin, soft=.006)
crest = Body('crest', C_, res=.0034, tris=1300, soft=.008); crest.extent = .72; crest.keep = .002
for q in C_: q.chart = q.name[:3] + q.name[-2:]
F_ = []
for i, (x, z, h, r) in enumerate(((.010, -.255, .088, .040), (.062, -.205, .056, .027), (-.056, -.232, .066, .031), (.050, -.300, .046, .024), (-.040, -.305, .050, .022), (-.020, -.165, .048, .025), (.030, -.150, .034, .018))):
    y0 = .456 - 1.9 * x * x - 1.6 * (z + .235) ** 2; tip = np.array([x * 1.35, y0 + h, z - .010])
    F_.append(Part(f'stem{i}', tube([(x, y0 - .020, z), (x * 1.1, y0 + h * .5, z + .004), tip], [.0088, .0062, .0054], n=5, k=.003), 'growth', k=.004, mat='stem', soft=.006))
    F_.append(Part(f'hat{i}', Prim(lambda p, tip=tip.astype(F), r=r: smax(ellipsoid(tip, (r, r * .66, r), euler(0, 0, -float(tip[0]) * 260))(p), -(ellipsoid(tip - np.array([0, r * .42, 0], F), (r * .96, r * .62, r * .96), euler(0, 0, -float(tip[0]) * 260))(p)), .003)), 'growth', k=.002, mat='hat', relief=lambda p: .0012 * fbm(p, 60, 2), soft=.005))
growth = Body('growth', F_, res=.0034, tris=1700, soft=.007); growth.extent = .72; growth.keep = .002
for q in F_: q.chart = q.name


# ---------------------------------------------------------------- feeler blades (alpha-cut fern)
def frond(side):
    m = 1 if side == 'l' else -1; n = 9; c = bez(np.array(FROND), 40)
    u = np.linspace(.10, 1.0, n); ci = [c[min(39, int(round(x * 39)))] for x in u]; V, U, W = [], [], []
    names = {b[0]: i for i, b in enumerate(bones)}
    for i, (x, q) in enumerate(zip(u, ci)):
        a = c[min(39, int(x * 39) + 1)] - c[max(0, int(x * 39) - 1)]; a /= np.linalg.norm(a)
        out = np.cross(a, (.55, .35, -.75)); out /= np.linalg.norm(out); nn = np.cross(out, a)
        w = .062 * np.sin(np.pi * min(1, (x - .03) * 1.02) ** .75) ** .8 + .004
        for j, s in enumerate((-1, 0, 1)):
            p = q + out * w * s - nn * abs(s) * w * .35 + a * abs(s) * w * .35
            V.append(p * [m, 1, 1]); U.append((x, j / 2, 0)); ww = np.zeros(len(bones))
            t = x; f1, f2, f3 = np.interp(t, [.12, .42], [1, 0]), 0, 0
            f3 = np.interp(t, [.42, .75], [0, 1]); f2 = max(0, 1 - f1 - f3)
            ww[names[f'frond1_{side}']], ww[names[f'frond2_{side}']], ww[names[f'frond3_{side}']] = f1, f2, f3; W.append(ww)
    Fs = []
    for i in range(n - 1):
        for j in range(2):
            a, b, c_, d = i * 3 + j, i * 3 + j + 1, i * 3 + j + 4, i * 3 + j + 3
            Fs += [(a, b, c_), (a, c_, d)] if m > 0 else [(a, c_, b), (a, d, c_)]
    s = Sheet('blade_' + side, V, Fs, U, np.array(W), slot='frond', relief=lambda q: .0022 * np.cos((q[:, 0] * 30 - np.abs(q[:, 1] - .5) * 2.2) * 6.283))
    s.density = 1.6
    return s


# ---------------------------------------------------------------- paint
IVORY, BONE, UMBER, DUSK, HORN = rgb('#d8c9ab'), rgb('#b09a78'), rgb('#4a3226'), rgb('#5b4a4c'), rgb('#2a1c18')
AMBER, HONEY, RUST = rgb('#ff9a2a'), rgb('#ffd27a'), rgb('#7a2f0c')


def shade(c):
    P = c['P']; b = c['body']; n = len(P)
    if isinstance(b, Sheet):
        u, v = c['uvw'][:, 0], np.abs(c['uvw'][:, 1] - .5) * 2
        barb = np.cos((u * 30 - v * 1.1) * 6.283); fringe = .92 - .25 * np.abs(np.sin(u * 47)) - .1 * u
        a = np.where(v < .10 + .03 * np.cos(u * 90), 1., (barb > -.35 + 1.0 * sstep(.35, 1., v)) & (v < fringe))
        base = mix(mix(np.tile(DUSK * 1.05, (n, 1)), np.tile(BONE, (n, 1)), sstep(.15, .9, v * .7 + u * .4)), np.tile(IVORY, (n, 1)), sstep(.6, 1, u))
        base = tone(base, .92 + .12 * barb + fbm(P, 60, 2) * .3)
        glow = AMBER[None] * (sstep(.55, 1, u) * sstep(.9, .2, v) * .10)[:, None]
        return dict(base=clamp(base), rough=np.full(n, .6, F), alpha=a.astype(F), emi=glow.astype(F), ao=np.ones(n, F))
    if b.name == 'growth':
        ht, st = c['mat']('hat'), c['mat']('stem'); sp = sstep(.30, .12, worley(P, 55, 6)[0]); col = mix(np.tile(rgb('#2f7f78'), (n, 1)), np.tile(rgb('#8fe8d0'), (n, 1)), clamp(sp * .8 + .2 * fbm(P, 30, 2)))
        base = col * ht[:, None] + np.tile(rgb('#b9c7ae'), (n, 1)) * st[:, None]; base, rough = finish(c, base, ht * .45 + st * .6, freq=26, var=.10, edge=.3, cave=.4)
        return dict(base=base, rough=rough, emi=(rgb('#35d8b8')[None] * (ht * (.20 + .80 * sp) * .7 + st * .12)[:, None]).astype(F))
    ch, sk, hn, lb, sa = c['mat']('chitin'), c['mat']('skin'), c['mat']('horn'), c['mat']('limb'), c['mat']('sack')
    y, z = P[:, 1], P[:, 2]
    # plates: ivory crown bleeding to umber at rims, faint banding like growth rings
    ring = .5 + .5 * np.sin(z * 210 + fbm(P, 12, 3) * 6)
    blot = sstep(-.05, .28, fbm(P, 16, 4, seed=4)); rim = sstep(.05, .2, np.maximum(c['cav'], c['curv']))
    crown = sstep(.30, .44, y + .04 * fbm(P, 9, 2))
    col = mix(np.tile(BONE, (n, 1)), np.tile(IVORY, (n, 1)), clamp(.25 + .75 * crown)); col = mix(col, np.tile(UMBER * 1.25, (n, 1)), clamp(blot * .50 + ring * .10) * (1 - .45 * crown))
    skin = mix(np.tile(DUSK, (n, 1)), np.tile(rgb('#33262a'), (n, 1)), sstep(-.2, .3, fbm(P, 24, 3)))
    horn = mix(np.tile(HORN * 1.5, (n, 1)), np.tile(IVORY * .8, (n, 1)), sstep(.33, .41, z) * .35)
    r2 = np.hypot(P[:, 0], z - .05); low = sstep(.30, .02, y)
    limb = mix(np.tile(BONE * 1.02, (n, 1)), np.tile(UMBER, (n, 1)), clamp(low * .95 + blot * .35)); limb = mix(limb, np.tile(HORN, (n, 1)), sstep(.10, .015, y))
    band = sstep(.55, .8, np.sin(P[:, 1] * 46 + fbm(P, 10, 2) * 2.5)) * .4 + sstep(.43, .47, y) * (r2 > .15) * .55
    limb = mix(limb, np.tile(UMBER * .9, (n, 1)), clamp(band))
    # abdomen: light pools in the hanging belly and dies away toward the plates, veins stay dark
    pool = clamp(sstep(.445, .285, y) * .9 + sstep(-.30, -.43, z) * .35); web = veins(P)
    seg = sstep(0, .35, np.abs(((z + .15 * y) * 17) % 1 - .5) * 2)
    amber = mix(np.tile(RUST * .8, (n, 1)), np.tile(AMBER * .85, (n, 1)), (.35 + .65 * pool) * (.35 + .65 * web))
    base = col * ch[:, None] + skin * sk[:, None] + horn * hn[:, None] + limb * lb[:, None] + amber * sa[:, None]
    rough = ch * .42 + sk * .62 + hn * .28 + lb * .45 + sa * .30
    base, rough = finish(c, base, rough, freq=26, var=.13, edge=.42, cave=.55)
    base = mix(base, np.tile(UMBER * .7, (n, 1)), ch * crevice(c, .05, .3) * .5)
    g = sa * (.10 + .90 * pool) * (.16 + .84 * web) * (.35 + .65 * seg)
    leak = sk * sstep(.02, -.16, z) * .22 * c['ao']           # light bleeding forward under the plates
    pits = np.zeros(n, F)          # a spark at the bottom of each of the pits it has for eyes
    for px, py, pz, pr in ((.050, .322, .262, .0085), (.044, .326, .288, .0065), (.036, .325, .309, .005), (.057, .316, .236, .006)):
        pits = np.maximum(pits, np.exp(-((np.abs(P[:, 0]) - px * 1.00) ** 2 + (y - py) ** 2 + (z - pz) ** 2) / (pr * .95) ** 2))
    pits = pits * (1 - hn); base = mix(base, np.tile(HONEY, (n, 1)), pits * .7); g = np.maximum(g, pits * 1.5)
    emi = rgb('#ff7a14')[None] * (g * .85 + leak)[:, None] + rgb('#ffc860')[None] * (g ** 3 * .5)[:, None]
    return dict(base=base, rough=rough, emi=emi.astype(F))


creature = Creature('skitterer', bones, [body, crest, growth, frond('l'), frond('r')], shade, ao_dist=.16, slots={
    'main': dict(size=1024, material='skitterer_body', emissive=1.9),
    'frond': dict(size=256, material='skitterer_frond', alpha=True, double=True, pad=3)})
creature.ss = 2
if __name__ == '__main__':
    run(creature)
