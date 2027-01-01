"""Companions, mine creatures and the Stone Warden."""
from bank import *

C = dict(sheet='life', ref=4, far=40, prio=2, cd=.12, poly=2, vary=(.03, 1))
WOLF = [([(0, 620), (.08, 820), (.2, 640)], 380, 1), (1500, 520, .5), (2750, 800, .22)]
CAT = [(340, 230, 1), (900, 380, .45), (1750, 620, .16)]
BADGER = [(380, 240, 1), (980, 380, .5), (2050, 600, .22)]
RAVEN = [(1180, 420, 1), (2050, 560, .7), (3500, 900, .4)]
gate = lambda d, a=.1, h=.55: [(0, 0), (d * a, 1), (d * h, .75), (d, 0)]


def sniff(r, d, k=1.0, pitch=1.0): return unit(breath(r, d, [(950 * pitch, 420, 1), (2300 * pitch, 700, .7), (4300 * pitch, 1300, .35)], [(0, 0), (d * .55, k), (d, 0)]))
def huff(r, d, lo=420): return unit(breath(r, d, [([(0, lo * 1.5), (d, lo)], 260, 1), (lo * 3.1, 420, .45), (2700, 800, .12)], [(0, 0), (d * .1, 1), (d * .45, .45), (d, 0)]))


# ================================================================ Fen, gray wolf
def whine(r, d, f, g=1.0): return unit(throat(r, d, f, [(900, 700, 1), (1900, 900, .35), (3100, 900, .1)], 2.1, [(0, 0), (d * .22, 1), (d * .6, .7), (d, 0)], .006, 22, .09, vib=(7.5, .012), top=7000)) * g
def bark(r, p=1.0, d=.17, rough=.03): return unit(throat(r, d, [(0, 250 * p), (.03, 470 * p), (.08, 430 * p), (d, 210 * p)], WOLF, .85, [(0, 0), (.012, 1), (d * .45, .7), (d, 0)], rough, 90, .32, sub=.25, drive=1.5, top=9000))
def snarl(r, d, f=78, env=None): return unit(throat(r, d, [(0, f * .9), (d * .4, f * 1.15), (d, f * .85)], [(430, 260, 1), (1050, 420, .6), (2300, 700, .3)], .75, env or [(0, 0), (d * .2, 1), (d * .75, .8), (d, 0)], .07, 70, .45, am=(f * .42, .45), sub=.6, drive=1.4, top=7000))


@sfx('fen_soft', 4, -15, **C)
def _(r, i):
    if i == 0: return mix((huff(r, .16), .25), (whine(r, .5, [(0, 620), (.16, 860), (.5, 560)]), 1, .13))
    if i == 1: return mix((whine(r, .24, [(0, 700), (.24, 820)]), .7), (whine(r, .42, [(0, 760), (.12, 980), (.42, 600)]), 1, .28))
    if i == 2: return mix((huff(r, .22, 380), .8), (huff(r, .18, 420), .5, .27), (whine(r, .3, [(0, 520), (.3, 640)]), .35, .4))
    return mix((unit(throat(r, .55, [(0, 210), (.2, 290), (.55, 190)], WOLF, 1.7, gate(.55, .25), .012, 30, .14, top=5000)), 1), (whine(r, .26, [(0, 640), (.26, 760)]), .35, .4))


@sfx('fen_call', 2, -10, **C)
def _(r, i): return mix((bark(r, .95), .9), (bark(r, 1.08), 1, .24)) if i == 0 else mix((huff(r, .12), .3), (bark(r, 1.0, .2), 1, .12), (whine(r, .3, [(0, 560), (.12, 780), (.3, 620)]), .22, .36))


@sfx('fen_note', 2, -13, **C)
def _(r, i): return mix((sniff(r, .1), .5), (sniff(r, .11, 1, 1.1), .55, .15), (sniff(r, .09, 1, .95), .5, .3), (bark(r, .82, .15), .7, .52)) if i == 0 else mix((sniff(r, .12), .5), (sniff(r, .1), .5, .17), (whine(r, .4, [(0, 600), (.2, 900), (.4, 820)]), .7, .34))


@sfx('fen_warn', 2, -9, **C)
def _(r, i): return mix((snarl(r, 1.3, 74 + 6 * i), 1), (huff(r, .2, 360), .3, .02), *([(bark(r, .8, .16, .05), .8, 1.18)] if i else []))


def growl_wolf(r, d, f=62, env=None, rate=27, depth=.55, top=3400):
    """Lips drawn back and the mouth shut: higher and quicker than a cat's, with a rattle in the nose, and nothing above it that could hiss."""
    n = ns(d); env = env or gate(d, .22, .7); f0 = [(0, f * .9), (d * .45, f * 1.14), (d, f * .84)]
    chest = unit(throat(r, d, f0, [(150, 100, 1), (330, 170, .8), (560, 220, .35)], .5, env, .045, 34, .05, sub=.5, drive=1.3, top=1400))
    nose = unit(throat(r, d, f0, [(480, 240, 1), (1020, 360, .55), (1900, 520, .20)], .65, env, .06, 52, .14, sub=.7, drive=1.5, top=top))
    return unit(lp(hp((chest * .8 + nose * .8) * pulse(r, n, rate, depth), 55), top))


@sfx('fen_growl', 3, -10, **{**C, 'far': 42, 'send': 1.1, 'poly': 1, 'cd': 2})
def _(r, i):   # head low, eyes on somebody: a long warning that swells, and the breath in between
    d = [1.5, 1.8, 1.3][i]; f = [60, 54, 66][i]
    return mix((growl_wolf(r, d, f, [(0, 0), (.25, .6), (d * .65, 1), (d, 0)], [(0, 24), (d * .6, 30), (d, 22)]), 1), (growl_wolf(r, .7, f * 1.2, [(0, 0), (.15, .8), (.45, .7), (.7, 0)], 34, .5), .45, d - .08), *([(unit(bark(r, .74, .13, .04)), .30, d + .48)] if i == 2 else []))


@sfx('fen_worry', 2, -7, **{**C, 'far': 48, 'send': 1.1, 'poly': 1})
def _(r, i):   # the mouth full and the head going from side to side: the growl is thrown about with it, and something rattles and tears between the teeth
    d = 1.78; w = 6.2; n = ns(d); t_ = np.arange(n) / SR; beat = .5 + .5 * np.cos(2 * np.pi * (w * t_ - .5)); e = [(0, 0), (.05, 1), (1.5, .95), (d, 0)]
    g = growl_wolf(r, d, 88 + 8 * i, e, 36, .5, 3000)[:n]; g = unit(g * (.35 + .65 * beat ** 1.3)); rags = [(unit(cloth(r, .10, lo=300, hi=2300)), .22 + .06 * (k % 2), .07 + k / w) for k in range(10)]; thumps = [(thump(92, 52, .11), .32, .10 + k / w * 2) for k in range(5)]
    return mix((g, 1), (snarl(r, .22, 120 + 8 * i, [(0, 0), (.02, 1), (.15, .8), (.22, 0)]), .5), *rags, *thumps)


@sfx('fen_tug', 2, -7, **{**C, 'far': 48, 'send': 1.1, 'poly': 1})
def _(r, i):   # teeth in an arm that will not come: one growl without end, and a wrench in it every three quarters of a second
    d = 2.66; e = [(0, 0), (.06, 1), (.35, .62), (.72, .55), (.82, 1), (1.1, .62), (1.44, .55), (1.54, 1), (1.85, .62), (2.14, .6), (2.24, 1), (2.5, .5), (d, 0)]
    return mix((growl_wolf(r, d, 70 + 6 * i, e, [(0, 31), (d, 26)], .5, 3200), 1), *[(snarl(r, .26, 104 + 6 * ((k + i) % 3), [(0, 0), (.04, 1), (.16, .7), (.26, 0)]), .30, b) for k, b in enumerate((.02, .76, 1.48, 2.18))], *[(thump(80, 46, .12), .30, b + .06) for b in (.02, .76, 1.48, 2.18)])


def echo(x, taps):
    """Rock walls answering: later, softer and duller each time."""
    y = np.concatenate([x, np.zeros(ns(max(t for t, _, _ in taps)))])
    for t, g, hz in taps: z = shape_lp(x, hz); y[ns(t):ns(t) + len(z)] += g * z
    return y
def shape_lp(x, hz):
    f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(np.fft.rfft(x) / (1 + (f / hz) ** 4), len(x))


@sfx('howl', 2, -6, **{**C, 'far': 90, 'ref': 8, 'prio': 3, 'send': 1.5, 'poly': 1})
def _(r, i):
    # a breath, a scoop up through the break in the voice, one long nearly pure note that sags and catches itself, and a falling end
    d = 2.15; f = [[(0, 232), (.12, 268), (.20, 392), (.42, 498), (.80, 566), (1.18, 548), (1.27, 604), (1.58, 588), (1.74, 470), (d, 292)], [(0, 250), (.14, 300), (.21, 440), (.55, 610), (1.05, 640), (1.12, 566), (1.50, 552), (1.72, 430), (d, 270)]][i]
    env = [(0, 0), (.10, .45), (.22, .62), (.55, .95), (1.1, 1), (1.55, .82), (1.85, .40), (d, 0)]
    # the lips follow the note, so the first two harmonics carry nearly everything
    lips = [(t, q * 1.12) for t, q in f]; high = [(t, q * 2.1) for t, q in f]
    body = throat(r, d, f, [(lips, 330, 1), (high, 420, .34), (2350, 700, .10)], 1.25, env, .0035, 7, .035, vib=(4.6, .011), top=7000)
    edge = throat(r, .34, [(0, 226), (.12, 262), (.20, 384), (.34, 462)], WOLF, 1.0, [(0, 0), (.06, 1), (.2, .5), (.34, 0)], .03, 70, .3, sub=.35, drive=1.2, top=6000)
    air = breath(r, d, [(700, 420, 1), (1800, 700, .4)], [(0, 0), (.4, .5), (1.3, 1), (d, 0)])
    return mix((echo(mix((unit(body), 1), (unit(edge), .22), (unit(air), .035)), [(.23, .16, 1800), (.41, .11, 1300), (.67, .07, 900)]), 1, .28), (huff(r, .32, 400), .16))


@sfx('bite', 3, -8, **C)
def _(r, i):   # the lunge comes out as a snarl, the teeth meet, and the growl goes on through them while the head tears
    return mix((snarl(r, .16, 128 + 10 * i, [(0, 0), (.02, 1), (.12, .9), (.16, 0)]), 1), (strike('wood', r, .5, hard=.8, click=1), .8, .05), (strike('chitin', r, 1.2, hard=.8, click=1), .6, .053), (snarl(r, .42, 96 + 6 * i, [(0, 0), (.03, 1), (.18, .8), (.42, 0)]), .75, .07),
               (unit(whoosh(r, .18, [(0, 400), (.08, 1100), (.18, 400)], .8, [(0, 0), (.06, 1), (.18, 0)])), .4))


@sfx('pounce', 2, -6.5, **C)
def _(r, i): return mix((unit(whoosh(r, .5, [(0, 180), (.2, 700), (.5, 220)], .8, [(0, 0), (.16, 1), (.5, 0)])), .7), (snarl_cat(r, .55, [(0, 72), (.1, 118 + 8 * i), (.55, 58)], [(0, 0), (.08, 1), (.3, .8), (.55, 0)]), .95, .02), (rumble(r, .6, 44, None, 27, .5), .5, .02), (thump(105, 50, .16), .6))


# ================================================================ Onyx, black panther
def chuff(r, k, gap=.115, d=.085):
    it = []
    for j in range(k): g = [.7, 1, .8, .55, .4][j]; it += [(mix((huff(r, d, 330), .8), (unit(throat(r, d, [(0, 74), (d, 56)], CAT, 1.2, [(0, 0), (d * .2, 1), (d, 0)], .03, 60, .26, top=3000)), .6)), g, j * gap * r.uniform(.92, 1.08))]
    return unit(mix(*it))
def purr(r, d, f=25.5, env=None): return unit(throat(r, d, [(0, f), (d * .5, f * 1.06), (d, f * .94)], [(170, 170, 1), (470, 260, .6), (1100, 420, .16)], .35, env or [(0, 0), (d * .25, 1), (d * .8, .8), (d, 0)], .035, 9, .22, top=2400))
def pulse(r, n, rate, depth):
    """A growl is a row of separate blows from the chest, no two alike: it throbs instead of buzzing."""
    f = curve(rate, n) if isinstance(rate, list) else np.full(n, float(rate)); p = np.cumsum(f * (1 + .16 * wander(r, n, 9))) / SR; k = p.astype(int); a = r.uniform(.55, 1.15, k[-1] + 2); q = p - k
    g = lambda i, u: a[i] * np.exp(-u * 3.4) * np.clip(u / .10, 0, 1); return 1 - depth + depth * 1.9 * (g(k, q) + np.where(k > 0, g(np.maximum(k - 1, 0), q + 1), 0))
def rumble(r, d, f=40, env=None, rate=19, depth=.72, wide=1.0):
    """What comes out of the ribcage of something heavy: a fundamental that is felt, and the overtones by which small loudspeakers still tell how low it is."""
    n = ns(d); env = env or gate(d, .25, .7); f0 = [(0, f * .88), (d * .4, f * 1.16), (d, f * .8)]
    chest = unit(throat(r, d, f0, [(105, 80, 1), (235, 130, .85), (420, 190, .35)], .45, env, .05, 32, .05, sub=.5, drive=1.4, top=900))
    mouth = unit(throat(r, d, f0, [(260 * wide, 170, 1), (640 * wide, 260, .6), (1180 * wide, 380, .22)], .55, env, .06, 40, .14, sub=.9, drive=1.5, top=2600))
    return unit(lp(hp((chest * .85 + mouth * .75) * pulse(r, n, rate, depth), 38), 3000))
def growl_cat(r, d, f=40, env=None): return rumble(r, d, f, env or gate(d, .2, .7), 21, .66)


@sfx('onyx_soft', 3, -14, **C)
def _(r, i): return [lambda: chuff(r, 4), lambda: mix((chuff(r, 2), .8), (purr(r, .9), .8, .22)), lambda: mix((unit(throat(r, .5, [(0, 78), (.2, 104), (.5, 66)], CAT, 1.3, gate(.5, .2), .025, 40, .14, am=(24, .5), sub=.3, top=3200)), 1), (chuff(r, 2), .4, .5))][i]()


@sfx('onyx_call', 2, -10, **C)
def _(r, i):   # a low, carrying moan out of a half-open mouth
    d = .8; return mix((unit(throat(r, d, [(0, 74), (.24, 124 + 8 * i), (d, 62)], [([(0, 240), (.24, 470), (d, 250)], 200, 1), (860, 340, .45), (1700, 560, .14)], .8, gate(d, .2), .035, 50, .20, am=(23, .35), sub=.6, drive=1.4, top=3600)), 1), (rumble(r, d, 42, gate(d, .25)), .5), *([(chuff(r, 2), .35, .76)] if i else []))


@sfx('onyx_note', 2, -13, **C)
def _(r, i): return mix((sniff(r, .16, 1, .8), .3), (rumble(r, .6, 46, gate(.6, .25), 24, .55), .9, .16)) if i == 0 else mix((purr(r, .7, 25), .8), (rumble(r, .42, 50, gate(.42, .2), 26, .5), .7, .5))


@sfx('onyx_warn', 2, -7, **{**C, 'far': 55, 'ref': 5, 'send': 1.2})
def _(r, i):   # lips drawn back: it starts under everything else, swells, and breaks off in a snap of breath
    d = 1.75; e = [(0, 0), (.35, .5), (1.05, 1), (1.45, .8), (d, 0)]; return mix((rumble(r, d, 37 + 3 * i, e, [(0, 15), (1.0, 22), (d, 17)], .78), 1), (snarl_cat(r, .5, [(0, 70), (.16, 104), (.5, 62)], [(0, 0), (.14, .8), (.3, .7), (.5, 0)], .8), .34, .92))


@sfx('onyx_growl', 3, -9, **{**C, 'far': 45, 'ref': 4.5, 'send': 1.2, 'poly': 1, 'cd': 2})
def _(r, i):   # facing somebody: one long breath out and a shorter one in, never quite stopping
    a, b = [(1.5, .8), (1.9, .7), (1.2, 1.0)][i]; f = [38, 34, 41][i]
    return mix((rumble(r, a, f, [(0, 0), (.3, .7), (a * .6, 1), (a, 0)], [(0, 17), (a * .5, 21), (a, 15)], .78), 1), (rumble(r, b, f * 1.14, [(0, 0), (.2, .7), (b * .6, .8), (b, 0)], 25, .6, 1.15), .55, a - .12))


def snarl_cat(r, d, f, env, lift=1.0):
    """Open-mouthed and torn: the folds flutter against each other, so the pitch is buried in the throb. All of it below the range where rasp turns into hiss."""
    n = ns(d); x = unit(throat(r, d, f, [([(0, 260), (d * .18, 600 * lift), (d * .6, 520 * lift), (d, 250)], 260, 1), ([(0, 760), (d * .2, 1180 * lift), (d, 720)], 380, .62), (2050 * lift, 620, .24)], .7, env, .055, 55, .18, sub=1.1, drive=1.8, top=4800))
    return lp(x * pulse(r, n, [(0, 40), (d * .4, 33), (d, 20)], .55), 4600)


@sfx('roar_cat', 2, -4, **{**C, 'far': 90, 'ref': 9, 'prio': 3, 'send': 1.7, 'poly': 1})
def _(r, i):
    # a breath drawn through a rattling chest, the jaws open on the roar, it rolls out and sinks into a growl that takes its time to stop
    d = 1.55; e = [(0, 0), (.07, .9), (.22, 1), (.75, .85), (d, 0)]; f = [(0, 62), (.12, 116 + 8 * i), (.5, 102), (1.0, 74), (d, 46)]
    roar = snarl_cat(r, d, f, e, 1.05); under = unit(throat(r, d, [(t_, q / 2) for t_, q in f], [(95, 70, 1), (190, 110, .9), (360, 170, .5)], .35, e, .04, 30, .06, sub=.4, drive=1.7, top=900))
    return mix((rumble(r, .5, 36 + 3 * i, [(0, 0), (.16, .5), (.4, 1), (.5, 0)], 24), .55), (roar, 1, .30), (under * pulse(r, len(under), [(0, 30), (d, 17)], .4), .85, .30), (boom(r, 44, 1.1), .30, .31), (rumble(r, 1.5, 35, [(0, 0), (.3, .9), (.7, .8), (1.5, 0)], [(0, 20), (1.5, 11)], .85), .62, 1.45))


@sfx('swipe_cat', 3, -7, **C)
def _(r, i):   # torn out of the chest with the blow: claws through the air, the pads landing, the snarl behind them
    return mix((snarl_cat(r, .42, [(0, 84 + 6 * i), (.06, 138 + 8 * i), (.42, 64)], [(0, 0), (.025, 1), (.18, .8), (.42, 0)], 1.1), 1), (rumble(r, .42, 48, [(0, 0), (.03, 1), (.2, .8), (.42, 0)], 30, .4), .6), *[(unit(whoosh(r, .17, [(0, 600), (.06, 1900), (.17, 700)], .5, [(0, 0), (.05, 1), (.17, 0)])), .26, .013 * j) for j in range(3)],
               (unit(grind(r, .12, 220, 'chitin', 1.0, [(0, 0), (.03, 1), (.12, 0)], .7, .7)), .18, .05), (thump(120, 60, .10), .6, .05))


# ================================================================ Bristle, stoneback badger
def churr(r, d, f=112, p=1.0): return unit(throat(r, d, [(0, f * .9 * p), (d * .35, f * 1.2 * p), (d, f * .85 * p)], BADGER, 1.0, gate(d, .15), .035, 60, .28, am=(31, .6), sub=.3, top=5000))


def gravel(r, d, rate=36, env=None, size=1.0, rough=.34, grit_=.35, top=2400, wide=1.0):
    """
    A voice with no note left in it: single, uneven knocks of the vocal cords, some of them double, some missing, each one ringing out in a short thick
    neck before the next one comes; between them the small stuff rattles along, like stones in a barrel. Low all through: what would hiss is cut away.
    """
    n = ns(d); f = curve(rate, n) if isinstance(rate, list) else np.full(n, float(rate)); x = np.zeros(n + 400); z = np.zeros(n + 400); t = r.uniform(0, .01); k = 0
    knock = np.exp(-np.arange(200) / SR / .0011) * np.hanning(400)[200:] ; knock[:6] *= np.linspace(0, 1, 6)
    while t < d:
        i = int(t * SR); per = 1 / f[min(i, n - 1)]; a = r.uniform(.45, 1.0) * (1.25 if k % 2 == 0 else .8)
        if r.random() > .07:
            x[i:i + 200] += a * knock
            if r.random() < .38: j = i + int(per * r.uniform(.28, .5) * SR); x[j:j + 200] += (a * r.uniform(.35, .7) * knock)[:max(0, len(x) - j)] if j + 200 <= len(x) else 0
        for _ in range(int(r.poisson(2.4))): j = i + int(r.uniform(0, per) * SR); w = int(r.integers(40, 130)); z[j:j + w] += (r.normal(size=w) * np.hanning(w) * r.gamma(1.2, .35))[:max(0, len(z) - j)] if j + w <= len(z) else 0
        t += per * (1 + rough * np.clip(r.normal(), -1.3, 1.6)); k += 1
    x = x[:n]; z = z[:n]; ring = lambda y, F: sum(g * unit(bp(y, h * size * (1 - b), h * size * (1 + b), 1)) for h, b, g in F)
    neck = ring(x, [(78, .35, .38), (165, .22, .62), (330, .18, 1), (610, .16, 1.25 * wide), (1080, .15, 1.0 * wide), (1700, .14, .45 * wide)]); bits = ring(z, [(420, .5, .8), (900, .4, .9), (1500, .3, .5)])
    y = np.tanh(unit(neck) * 2.6) * .75 + unit(bits) * grit_ * .55
    bed = throat(r, d, [(0, 58 * size), (d * .5, 74 * size), (d, 50 * size)], [(200 * size, 130, 1), (430 * size, 200, .8), (860 * size, 300, .35)], .6, [(0, 1), (d, 1)], .10, 40, .45, sub=1.1, drive=1.6, top=1900)[:n]; y = y + unit(bed) * .30 * (.65 + .35 * np.clip(wander(r, n, 14), -1, 1)) # the breath that carries the stones
    return unit(lp(lp(hp(y, 42), top), top * 1.25) * curve(env or gate(d, .12, .75), n))


def spite(r, d, f, env, g=.9):
    """The lips come up: the same throat thrown open and pressed, a torn bark's worth of it."""
    n = ns(d); y = unit(throat(r, d, f, [([(0, 320), (d * .3, 620), (d, 340)], 240, 1), ([(0, 900), (d * .3, 1260), (d, 880)], 360, .55), (1900, 480, .14)], .75, env, .09, 46, .22, sub=1.2, drive=2.0, top=3600)); return unit(lp(y * pulse(r, n, [(0, 46), (d, 30)], .6), 3200)) * g


@sfx('bristle_soft', 3, -14, **C)
def _(r, i):
    s = [(sniff(r, r.uniform(.05, .08), 1, r.uniform(.9, 1.2)), r.uniform(.35, .6), .1 * j) for j in range(5)]
    return [lambda: mix(*s, (churr(r, .3), .9, .5)), lambda: mix((churr(r, .22), .8), (churr(r, .2, p=1.1), .9, .26), (churr(r, .34, p=.92), 1, .5)), lambda: mix(*s[:3], (huff(r, .24, 330), .8, .34), (churr(r, .16, p=1.15), .4, .5))][i]()


@sfx('bristle_call', 2, -11, **C)
def _(r, i): return mix((unit(throat(r, .22, [(0, 190), (.07, 320), (.22, 170)], BADGER, .9, gate(.22, .1), .035, 80, .34, sub=.4, drive=1.4)), 1), (churr(r, .42, 130), .9, .24)) if i == 0 else mix((churr(r, .24, 140), .8), (unit(throat(r, .26, [(0, 210), (.09, 340), (.26, 160)], BADGER, .9, gate(.26, .1), .035, 80, .34, sub=.4, drive=1.4)), 1, .22))


@sfx('bristle_note', 2, -13, **C)
def _(r, i): return mix(*[(sniff(r, .06, 1, r.uniform(.85, 1.2)), r.uniform(.4, .7), .085 * j) for j in range(6)], (churr(r, .24, 128 + 12 * i), .7, .56), *([(thump(150, 90, .07), .5, .85), (thump(150, 90, .07), .5, .96)] if i else []))


@sfx('bristle_warn', 2, -9, **C)
def _(r, i):   # short and from the bottom of him, and it ends with the jaws shutting
    d = 1.15; return mix((gravel(r, d, [(0, 26), (.35, 41 + 3 * i), (d, 29)], [(0, 0), (.06, .7), (.55, 1), (d, 0)], 1.04), 1), (rumble(r, d, 46, gate(d, .15, .7), 31, .5), .45), (spite(r, .22, [(0, 84), (.05, 128), (.22, 78)], [(0, 0), (.02, 1), (.12, .7), (.22, 0)]), .34, .62))


@sfx('growl', 3, -5, **{**C, 'far': 60, 'ref': 6, 'prio': 3, 'poly': 1})
def _(r, i):
    # he plants himself and lets them have it: a knock of the claws, gravel that swells and climbs until the lips come up, a torn bark in the face, and the last of it grinding away between his teeth
    a = 1.15 + .12 * i; f = [1.0, .93, 1.07][i]; n2 = .95
    return mix((thump(90, 46, .22), .7), (thump(84, 44, .2), .5, .13), (gravel(r, a, [(0, 23), (.45, 33 * f), (a, 52 * f)], [(0, 0), (.07, .6), (.5, .75), (a * .88, 1), (a, .7)], f, .30, .45, 2500), 1, .02), (rumble(r, a, [(0, 38), (a, 50)][1][1] * .9 * f, [(0, 0), (.1, .7), (a, 1)], [(0, 21), (a, 37)], .6), .40, .02),
               (spite(r, .40, [(0, 92 * f), (.07, 150 * f), (.40, 80 * f)], [(0, 0), (.02, 1), (.2, .85), (.40, 0)], 1), .82, a - .05), (boom(r, 52, .5), .22, a - .04), (gravel(r, n2, [(0, 46 * f), (.3, 34), (n2, 19)], [(0, 0), (.05, 1), (.4, .65), (n2, 0)], f * .94, .38, .5, 2200), .85, a + .24))


@sfx('bristle_growl', 3, -10, **{**C, 'far': 42, 'ref': 4.5, 'send': 1.1, 'poly': 1, 'cd': 2})
def _(r, i):   # facing somebody: stones turned over at the bottom of a well, out and in
    a, b = [(1.3, .7), (1.6, .6), (1.05, .9)][i]; f = [1, .93, 1.06][i]
    return mix((gravel(r, a, [(0, 22), (a * .5, 33 * f), (a, 24)], [(0, 0), (.2, .7), (a * .6, 1), (a, 0)], f, .36, .45, 2200), 1), (rumble(r, a, 42 * f, [(0, 0), (.25, .7), (a * .6, 1), (a, 0)], [(0, 20), (a, 27)], .6), .4), (gravel(r, b, [(0, 38), (b, 30)], [(0, 0), (.1, .7), (b * .6, .8), (b, 0)], f * 1.12, .28, .35, 2300), .55, a - .1))


@sfx('bristle_fury', 4, -8, **{**C, 'far': 48, 'send': 1.1, 'poly': 2, 'cd': .2})
def _(r, i):   # in the middle of it: breath after breath of the same grinding rage, broken off by every bite
    d = [.62, .5, .7, .56][i]; f = [1, 1.1, .94, 1.04][i]
    return mix((gravel(r, d, [(0, 44 * f), (.12, 60 * f), (d, 36)], [(0, 0), (.03, 1), (d * .7, .85), (d, 0)], 1.05 * f, .26, .45, 2700, 1.15), 1), (spite(r, .2, [(0, 110 * f), (.05, 168 * f), (.2, 96 * f)], [(0, 0), (.015, 1), (.1, .75), (.2, 0)]), .6, .03 + .1 * (i & 1)), (spite(r, .16, [(0, 120 * f), (.04, 150 * f), (.16, 88 * f)], [(0, 0), (.015, 1), (.08, .7), (.16, 0)]), .42, d * .58))


# ================================================================ Rune, raven
def caw(r, d, f, g=1.0, rough=.55): return unit(throat(r, d, [(0, f * .88), (d * .2, f * 1.06), (d * .6, f), (d, f * .78)], [([(0, 950), (d * .3, 1350), (d, 1000)], 420, 1), (2150, 560, .8), (3700, 1000, .5)], .35, [(0, 0), (d * .08, 1), (d * .7, .8), (d, 0)], .035, 90, .3, am=(f * .21, rough), sub=.3, drive=1.3)) * g
def tok(r, f=830): return unit(modal(np.array([1, 1.62, 2.71, 4.1]) * f, [.05, .035, .02, .012], [1, .5, .3, .15], .1, r)) + 0
def gurgle(r, d, f): return unit(throat(r, d, [(0, f), (d * .4, f * 1.3), (d, f * .8)], RAVEN, .9, gate(d, .15), .03, 60, .14, am=(38, .8), top=7000))


@sfx('rune_soft', 4, -15, **C)
def _(r, i):
    return [lambda: mix(*[(tok(r, 800 + 20 * j), 1 - .15 * j, .115 * j) for j in range(3)]), lambda: mix((gurgle(r, .22, 260), .8), (gurgle(r, .3, 330), 1, .24)), lambda: mix((gurgle(r, .34, 230), 1), (tok(r, 900), .7, .42), (tok(r, 760), .6, .52)), lambda: mix((unit(throat(r, .2, [(0, 520), (.2, 700)], RAVEN, 1.3, gate(.2), .015, 40, .12, am=(44, .4), top=7000)), .8), (unit(throat(r, .26, [(0, 640), (.26, 430)], RAVEN, 1.3, gate(.26), .015, 40, .12, am=(42, .45), top=7000)), .9, .22))][i]()


@sfx('rune_call', 2, -10, **C)
def _(r, i): return mix((caw(r, .34, 430), 1), *([(caw(r, .28, 455), .85, .42)] if i else []))


@sfx('rune_note', 2, -13, **C)
def _(r, i): return mix(*[(tok(r, 880 + 60 * i), .8, .09 * j) for j in range(4)], (gurgle(r, .24, 340), .7, .42)) if i == 0 else mix((caw(r, .18, 520, 1, .3), .8), (tok(r, 940), .6, .26), (tok(r, 1010), .6, .35))


@sfx('rune_warn', 2, -9, **C)
def _(r, i): return mix(*[(caw(r, .2, 500 + 12 * j), .9 + .05 * j, (.235 - .02 * i) * j) for j in range(3 + i)])


@sfx('rune_scold', 4, -11, **{**C, 'cd': .3, 'poly': 1})
def _(r, i):   # in somebody's face: short, hard and furious, three or four in a breath, each from a little higher
    return mix(*[(caw(r, .10 + .02 * (j % 2), 560 + 26 * i + 34 * j, 1, .4), .85 + .05 * j, .128 * j) for j in range(3 + i % 2)])


@sfx('rune_rake', 2, -9, **C)
def _(r, i):   # both feet down over the brow, and off
    return mix((caw(r, .24, 520 + 30 * i, 1, .65), .8), (unit(whoosh(r, .30, [(0, 600), (.10, 1900), (.30, 500)], .6, [(0, 0), (.09, 1), (.30, 0)], .08)), .6, .03), *[(strike('chitin', r, .8, hard=.7, click=1), .32, .05 + .035 * j) for j in range(4)], (cloth(r, .2, lo=900, hi=4200, flut=50), .22, .08))


@sfx('rune_count', 3, -12, **{**C, 'cd': .2})
def _(r, i): return mix((caw(r, .13, 470 + 14 * i, 1, .35), 1), (tok(r, 860), .22, .14))   # one for each


@sfx('rune_mimic_knock', 2, -15, **{**C, 'poly': 1})
def _(r, i): return mix(*[(tok(r, 410 + 12 * j), .9, t) for j, t in enumerate([0, .17, .34] if i else [0, .15, .30, .62, .77])], (gurgle(r, .2, 300), .3, 1.05 if i == 0 else .62))   # a knuckle on a door


@sfx('rune_mimic_drip', 2, -16, **{**C, 'poly': 1})
def _(r, i):   # water, as a raven says it
    drop = lambda f: unit(throat(r, .11, [(0, f), (.03, f * .8), (.11, f * 1.9)], [(900, 420, 1), (1900, 500, .4)], 1.4, [(0, 0), (.01, 1), (.06, .6), (.11, 0)], .01, 30, .05, top=5200)); return mix(*[(drop(430 + 45 * k), .9 - .1 * k, t) for k, t in enumerate([0, .42, .66] if i else [0, .30, .84, 1.02])])


@sfx('rune_mimic_latch', 1, -16, **{**C, 'poly': 1})
def _(r, i): return mix((tok(r, 1250), .8), (tok(r, 900), .9, .07), (gurgle(r, .34, 210), .6, .16), (tok(r, 620), 1, .54))


@sfx('caw', 2, -6, **{**C, 'far': 70, 'ref': 7, 'prio': 3, 'poly': 1, 'send': 1.3})
def _(r, i): return mix((caw(r, .3, 440), .9), (caw(r, .26, 480), 1, .34), (caw(r, .38, 420, 1, .7), 1, .66), *([(tok(r, 900), .4, 1.08), (tok(r, 780), .4, 1.18)] if i else []))


@sfx('peck', 3, -9, **C)
def _(r, i): return mix((strike('wood', r, .45, hard=.8, click=1), .9), (strike('chitin', r, 1.0, hard=.7, click=1), .5), (thump(260, 140, .06), .5), (cloth(r, .16, lo=1200, hi=5200, flut=55), .2))


@sfx('dive', 2, -8, **C)
def _(r, i): return mix((unit(whoosh(r, .6, [(0, 500), (.3, 2100), (.6, 600)], .6, [(0, 0), (.28, 1), (.6, 0)], .08)), 1), (cloth(r, .5, lo=1000, hi=5200, flut=60), .3), (caw(r, .2, 540, 1, .3), .4, .02))


@sfx('claw', 4, -8.5, **C)
def _(r, i): return mix(*[(unit(whoosh(r, .17, [(0, 700), (.06, 2500), (.17, 900)], .5, [(0, 0), (.05, 1), (.17, 0)])), .5, .013 * j) for j in range(3)], (unit(grind(r, .12, 260, 'chitin', 1.0, [(0, 0), (.03, 1), (.12, 0)], .7, .7)), .35, .05), (growl_cat(r, .18, 95, [(0, 0), (.04, 1), (.18, 0)]), .3), (thump(150, 80, .08), .4, .05))


# ---------------------------------------------------------------- hurt, down, up: one set per species, with a neutral fallback
def yelp(who, r, i):
    if who == 'fen': return unit(throat(r, .26, [(0, 760), (.05, 1280 + 120 * i), (.26, 640)], [(1150, 700, 1), (2400, 900, .5)], 1.2, gate(.26, .08), .012, 40, .12, top=9000))
    if who == 'onyx': return mix((unit(throat(r, .34, [(0, 150), (.07, 275 + 20 * i), (.34, 105)], [(560, 300, 1), (1250, 440, .55), (2200, 700, .18)], .8, gate(.34, .1), .045, 70, .28, sub=.8, drive=1.6, top=5000)), 1))
    if who == 'bristle': return unit(throat(r, .26, [(0, 280), (.06, 470 + 40 * i), (.26, 200)], BADGER, .8, gate(.26, .1), .045, 80, .4, sub=.5, drive=1.4))
    if who == 'rune': return caw(r, .22, 620 + 40 * i, 1, .3)
    return mix((huff(r, .22, 480), 1), (unit(throat(r, .2, [(0, 340), (.05, 460), (.2, 280)], WOLF, 1.4, gate(.2, .1), .02, 40, .3, top=5000)), .35))


HURT = [(thump, .7)]
for who in ('', 'fen', 'onyx', 'bristle', 'rune'):
    tag = '_' + who if who else ''
    sfx('companion_hurt' + tag, 2, -9, **{**C, 'prio': 3, 'cd': .3})(lambda r, i, w=who: mix((thump(170, 70, .13, .02), .6), (cloth(r, .16, lo=300, hi=2200), .25), (yelp(w, r, i), .8, .012)))


def fall_voice(who, r):
    if who == 'fen': return whine(r, 1.1, [(0, 820), (.2, 880), (1.1, 420)])
    if who == 'onyx': return unit(throat(r, 1.1, [(0, 120), (.2, 138), (1.1, 54)], CAT, 1.0, gate(1.1, .12), .035, 45, .26, am=(20, .4), sub=.5, drive=1.3, top=3600))
    if who == 'bristle': return unit(throat(r, .95, [(0, 190), (.15, 210), (.95, 85)], BADGER, 1.0, gate(.95, .1), .035, 50, .35, am=(27, .4), sub=.3))
    if who == 'rune': return mix((caw(r, .4, 400, 1, .7), .8), (gurgle(r, .5, 200), .7, .42))
    return huff(r, .8, 380)


def rise_voice(who, r):
    if who == 'fen': return mix((whine(r, .24, [(0, 560), (.24, 820)]), .5), (bark(r, 1.05, .16), 1, .28))
    if who == 'onyx': return mix((chuff(r, 3), 1), (purr(r, .5), .6, .36))
    if who == 'bristle': return mix((churr(r, .2, 130), .8), (churr(r, .3, 140), 1, .24))
    if who == 'rune': return mix((gurgle(r, .2, 300), .7), (caw(r, .24, 470), .9, .24))
    return mix((sniff(r, .16), .6), (huff(r, .24, 420), .8, .22))


def shake(r, d=.6):
    n = ns(d); t = tt(n); return unit(bp(white(r, n), 500, 4200, 1) * (.5 + .5 * np.sin(TAU * 13 * t)) ** 2 * curve([(0, 0), (.1, 1), (d * .7, .8), (d, 0)], n))


for who in ('', 'fen', 'onyx', 'bristle', 'rune'):
    tag = '_' + who if who else ''
    sfx('companion_down' + tag, 1, -7, **{**C, 'prio': 3, 'cd': .5, 'far': 50})(lambda r, i, w=who: mix((thump(120, 55, .2, .03), .7), (cloth(r, .4, lo=300, hi=2600, flut=14), .4, .02), (fall_voice(w, r), .75, .06)))
    sfx('companion_up' + tag, 1, -10, **{**C, 'prio': 3, 'cd': .5})(lambda r, i, w=who: mix((shake(r), .45), (rise_voice(w, r), .85, .45)))


# ================================================================ Cave Skitterer: chitin, clicks, thin air
E = dict(sheet='life', ref=4, far=34, prio=1, cd=.08, poly=3, vary=(.06, 1.5))


def clicks(r, times, size=(.8, 1.3), hard=.7): return mix(*[(strike('chitin', r, r.uniform(*size), hard=hard, click=.9), r.uniform(.5, 1), max(0, t)) for t in times])
def chitter(r, d, r0, r1, env=None, size=.9):
    n = ns(d); x = np.zeros(n); ph = np.cumsum(curve([(0, r0), (d, r1)], n) * (1 + .25 * wander(r, n, 12))) / SR; h = np.flatnonzero(np.diff(np.floor(ph)) > 0); x[h] = r.uniform(.4, 1, len(h)); y = excite(x, 'chitin', rng('sk'), size, .75, 1.4)
    return unit(y * curve(env or gate(d, .1, .7), n))
def hiss(r, d, c=4200, w=.5, env=None): return unit(shape(r, ns(d), lambda t, f: band(t, f, [(0, c * .8), (d * .3, c), (d, c * .7)], w)) * (.6 + .4 * wander(r, ns(d), 30)) * curve(env or gate(d, .15), ns(d)))


@sfx('skitterer_idle', 3, -15, **E)
def _(r, i): return mix((clicks(r, np.cumsum(r.uniform(.03, .13, 6 + i))), .9), (hiss(r, .4, 3600), .09, .1))


@sfx('skitterer_step', 5, -19, **{**E, 'prio': 0, 'cd': .05, 'far': 20})
def _(r, i): return clicks(r, np.cumsum(r.uniform(.012, .034, 4)), (.6, 1.0), .6)


@sfx('skitterer_curious', 2, -13, **E)
def _(r, i): return mix((clicks(r, [0, .16, .3, .41, .5, .56, .61], (1.0, 1.5)), 1), (chitter(r, .22, 40, 70), .4, .66))


@sfx('skitterer_alert', 2, -9, **{**E, 'prio': 2})
def _(r, i): return mix((chitter(r, .75, 46, 24), .9), (hiss(r, .7, 3400, .4), .4), (unit(throat(r, .6, [(0, 640), (.12, 980), (.6, 560)], [(1900, 700, 1), (3600, 900, .7)], .5, gate(.6, .1), .09, 120, .5, am=(52, .6))), .3, .02))


@sfx('skitterer_windup', 2, -12, **{**E, 'prio': 2})
def _(r, i): return mix((chitter(r, .42, 18, 80, [(0, 0), (.36, 1), (.42, 0)]), 1), (hiss(r, .42, 3000, .5, [(0, 0), (.36, 1), (.42, 0)]), .3))


@sfx('skitterer_leap', 3, -12, **{**E, 'prio': 2, 'cd': .14})
def _(r, i): return mix((chitter(r, .34, 60, 30), .8), (unit(whoosh(r, .5, [(0, 420), (.35, 900), (.5, 700)], .7, [(0, 0), (.4, 1), (.5, 0)])), .35, .05))


@sfx('swarm_stir', 2, -6, **{**E, 'prio': 3, 'far': 90, 'ref': 9, 'send': 1.5, 'poly': 1})
def _(r, i):   # up under the roof, where the light does not reach: first one of them, then all
    d = 2.1; n = ns(d); legs = mix(*[(clicks(r, np.cumsum(r.uniform(.02, .09, 9)), (.5, 1.2), .6), r.uniform(.3, .7), t) for t in np.sort(r.uniform(0, 1.5, 15)) ** 1.1])
    return mix((legs, .9), (chitter(r, d, 9, 62, [(0, 0), (.6, .4), (1.7, 1), (d, 0)], 1.1), .55), (rubble(r, 1.2, 16, 'stone', (.15, .6), [(0, .3), (.8, 1), (1.2, .05)], .6), .22, .6), (unit(throat(r, 1.3, [(0, 170), (.7, 240 + 20 * i), (1.3, 150)], [(760, 300, 1), (1700, 500, .4)], .6, gate(1.3, .5), .07, 60, .4, am=(41, .7), sub=.5, top=4200)), .32, .6))


@sfx('skitterer_death', 2, -9, **{**E, 'prio': 2})
def _(r, i): return mix((crunch_(r), .8), (chitter(r, 1.0, 60, 7, [(0, 1), (.4, .7), (1.0, 0)]), .7, .04), (hiss(r, .9, 2600, .6, [(0, 0), (.1, 1), (.9, 0)]), .3, .05), (clicks(r, [.75, .83, .95], (1.1, 1.7), .4), .5), (thump(130, 70, .12), .5, .5))


def crunch_(r, size=1.5): return unit(mix((unit(rubble(r, .2, 26, 'chitin', (.7, 1.8), [(0, 1), (.2, .05)], .7)), .9), (strike('wood', r, .8, hard=.5, click=.8), .5), (thump(180, 80, .1), .7)))


@sfx('skitter_bite', 2, -9, **{**E, 'prio': 2})
def _(r, i): return mix((strike('chitin', r, 1.7, hard=.8, click=1), .9), (strike('chitin', r, 1.5, hard=.8, click=1), .8, .045), (crunch_(r), .5, .03), (hiss(r, .16), .25))


@sfx('skitter_leap', 2, -10, **{**E, 'prio': 2})
def _(r, i): return mix((clicks(r, [0, .01, .025, .03]), .7), (unit(whoosh(r, .4, [(0, 500), (.15, 1700), (.4, 700)], .7, [(0, 0), (.12, 1), (.4, 0)])), .8), (chitter(r, .34, 70, 40), .45, .03))


# ================================================================ Hollow Stalker: breath in the dark
S = {**E, 'far': 42, 'prio': 2, 'vary': (.04, 1)}
HOL = [(420, 200, 1), (1150, 340, .7), (2650, 600, .4)]


def rasp(r, d, up=False, env=None, k=1.0):
    a, b = (.8, 1.25) if up else (1.2, .75); n = ns(d); x = breath(r, d, [([(0, h * a * k), (d, h * b * k)], w, g) for h, w, g in HOL], env or gate(d, .3, .6)); return unit(x * (.45 + .55 * np.abs(wander(r, n, 24))))
def fry(r, d, r0, r1, env=None):
    """Vocal fry: single glottal pops slow enough to count."""
    n = ns(d); ph = np.cumsum(curve([(0, r0), (d, r1)], n) * (1 + .3 * wander(r, n, 10))) / SR; x = np.zeros(n); h = np.flatnonzero(np.diff(np.floor(ph)) > 0); x[h] = r.uniform(.4, 1, len(h)); y = sum(g * modal([f], [.03], [1], .06, r)[:ns(.06)] for f, w, g in HOL); return unit(signal.fftconvolve(x, y)[:n] * curve(env or gate(d, .1, .7), n))


@sfx('stalker_idle', 2, -14, **S)
def _(r, i): return mix((rasp(r, .7, True), .7), (rasp(r, .9), .8, .75), (fry(r, .8, 26, 13), .28, .8)) if i < 1 else mix((rasp(r, 1.0), .7), (fry(r, 1.0, 34, 10), .5, .15))


@sfx('stalker_step', 4, -18, **{**S, 'prio': 0, 'far': 24})
def _(r, i): return mix((thump(105, 58, .12, .025, .005), .9), (scuff(r, .09, 500, 2200), .22, .01), (clicks(r, [0, .02], (1.3, 1.9), .5), .14, .02))


@sfx('stalker_curious', 2, -12, **S)
def _(r, i): return mix((fry(r, .9, 9, 30 + 6 * i, [(0, 0), (.2, .7), (.8, 1), (.9, 0)]), .8), (rasp(r, .5, True), .6, .5))


@sfx('stalker_alert', 2, -7, **{**S, 'far': 60, 'prio': 3})
def _(r, i):
    d = 1.15; return mix((rasp(r, .3, True, [(0, 0), (.26, 1), (.3, 0)]), .4), (unit(throat(r, d, [(0, 330), (.14, 610 + 40 * i), (.6, 540), (d, 240)], [([(0, 700), (.15, 1250), (d, 700)], 420, 1), (2300, 600, .8), (3500, 900, .4)], .55, [(0, 0), (.09, 1), (.6, .7), (d, 0)], .07, 130, .9, am=(31, .35), sub=.6, drive=1.5)), .8, .22), (rasp(r, 1.0), .45, .3), (fry(r, .5, 30, 9), .3, 1.1))


@sfx('stalker_windup', 2, -10, **S)
def _(r, i): return mix((rasp(r, .55, True, [(0, 0), (.46, 1), (.55, 0)], 1.1), .9), (fry(r, .5, 14, 46, [(0, 0), (.45, 1), (.5, 0)]), .4))


@sfx('stalker_swipe', 2, -8, **S)
def _(r, i): return mix((unit(whoosh(r, .36, [(0, 300), (.14, 1500), (.36, 380)], .7, [(0, 0), (.13, 1), (.36, 0)])), 1), (rasp(r, .3, k=1.2), .5), (unit(grind(r, .16, 210, 'chitin', 1.6, [(0, 0), (.04, 1), (.16, 0)], .7, .7)), .28, .1))


@sfx('stalker_rake', 2, -6.5, **S)
def _(r, i): return mix((unit(whoosh(r, .5, [(0, 180), (.18, 1100), (.5, 260)], .8, [(0, 0), (.17, 1), (.5, 0)])), 1), (unit(throat(r, .4, [(0, 190), (.1, 290), (.4, 150)], HOL, .6, gate(.4, .12), .08, 110, .8, sub=.7, drive=1.4)), .5), (unit(grind(r, .3, 170, 'stone', .7, [(0, 0), (.05, 1), (.3, 0)], .8, .7)), .4, .15), (thump(120, 60, .14), .5, .16))


@sfx('stalker_death', 1, -8, **S)
def _(r, i): return mix((unit(throat(r, .5, [(0, 420), (.1, 480), (.5, 190)], HOL, .7, gate(.5, .08), .07, 110, .8, sub=.6)), .7), (rasp(r, 1.5, env=[(0, 0), (.25, 1), (1.5, 0)]), .7, .35), (fry(r, 1.2, 28, 5, [(0, 0), (.1, 1), (1.2, 0)]), .45, .5), (thump(95, 48, .22), .8, .85), (cloth(r, .3, lo=300, hi=1800), .25, .87), (thump(90, 52, .16), .4, 1.05))


# ================================================================ Goblin archer: a pinched, nasal voice that cannot keep quiet
G = {**E, 'sheet': 'goblin', 'far': 44, 'prio': 2, 'vary': (.05, 1)}
VOW = dict(a=[(860, 200, 1), (1500, 260, .8), (2900, 420, .5)], e=[(560, 160, 1), (2100, 300, .9), (3000, 420, .5)], i=[(340, 130, .8), (2500, 320, 1), (3400, 420, .6)], o=[(520, 150, 1), (980, 220, .7), (2700, 420, .3)])


def syl(r, d, f0, f1, v='a', to=None, rough=.03, noise=.22, snap=.12):
    """One yapped syllable, gliding between two vowels."""
    a, b = VOW[v], VOW[to or v]; return unit(throat(r, d, [(0, f0), (d * .35, max(f0, f1) * 1.06), (d, f1)], [([(0, p[0]), (d, q[0])], p[1], p[2]) for p, q in zip(a, b)], .7, [(0, 0), (d * snap, 1), (d * .6, .7), (d, 0)], rough, 80, noise, sub=.22, drive=1.4, top=8500))
def cackle(r, n, f, d=.1, gap=.125, fall=.93):
    out, t = [], 0.0
    for k in range(n): out.append((syl(r, d * r.uniform(.85, 1.15), f * fall ** k * r.uniform(.96, 1.05), f * .72 * fall ** k, 'e', 'a', .05, .4), .9 - .4 * k / n, t)); t += gap * r.uniform(.88, 1.15)
    return mix(*out)
def twang(r, f=118, d=.5):
    n = ns(d); y = plucked(f, d, .8, r, .12, .28); return unit(mix((unit(y), 1), (strike('wood', r, .55, hard=.6, click=.8), .55), (unit(whoosh(r, .22, [(0, 2600), (.05, 1500), (.22, 500)], .6, [(0, 0), (.02, 1), (.22, 0)])), .5, .01)))


@sfx('goblin_idle', 4, -15, **G)
def _(r, i):
    if i == 0: return mix((syl(r, .12, 300, 250, 'o', 'e'), .7), (syl(r, .10, 330, 300, 'a'), .8, .15), (syl(r, .2, 290, 210, 'e', 'o'), .9, .28))
    if i == 1: return mix((unit(breath(r, .13, [(1100, 420, 1), (2600, 700, .7), (4400, 1200, .3)], [(0, 0), (.08, 1), (.13, 0)])), .5), (unit(breath(r, .12, [(1200, 420, 1), (2800, 700, .7)], [(0, 0), (.07, 1), (.12, 0)])), .6, .2), (syl(r, .3, 230, 300, 'o', 'i', .05), .7, .42))
    if i == 2: return cackle(r, 3, 330, .08, .11)
    return mix((syl(r, .16, 260, 340, 'e', 'i'), .8), (syl(r, .09, 310, 280, 'a'), .7, .2), (syl(r, .09, 300, 260, 'o'), .7, .31))


@sfx('rune_mimic_goblin', 2, -14, **{**C, 'poly': 1})
def _(r, i):   # a goblin, done by a raven: the tune is right and the throat is not
    f = 330 + 20 * i; return mix(*[(mix((syl(r, .15, f * k, f * k, 'i', 'a', .05, .35, .1), .6), (caw(r, .15, f * k * 1.1, 1, .25), .5)), .9, t) for k, t in [(1, 0), (.84, .2), (1.12, .39), (1, .58)]], (tok(r, 900), .25, .86))


@sfx('goblin_step', 4, -20, **{**G, 'prio': 0, 'cd': .06, 'far': 22})
def _(r, i): return mix((thump(170, 95, .06, .02, .002), .8), (scuff(r, .05, 900, 4200), .4, .005), (leather(r, .09), .10, .01))


@sfx('goblin_curious', 3, -11, **G)
def _(r, i): return mix((syl(r, .24, 250 + 20 * i, 430 + 25 * i, 'o', 'e'), 1), (unit(breath(r, .1, [(1200, 420, 1), (2800, 700, .7)], [(0, 0), (.06, 1), (.1, 0)])), .35, .3), (unit(breath(r, .1, [(1300, 420, 1), (2900, 700, .7)], [(0, 0), (.06, 1), (.1, 0)])), .4, .46))


@sfx('goblin_alert', 3, -7.5, **{**G, 'far': 60, 'prio': 3})
def _(r, i):
    if i == 0: return mix((syl(r, .16, 420, 560, 'e', 'i', .05), .9), (syl(r, .42, 600, 380, 'i', 'a', .08, .3, .06), 1, .17))
    if i == 1: return mix((syl(r, .11, 440, 480, 'a'), .9), (syl(r, .11, 460, 500, 'a'), .9, .15), (syl(r, .36, 590, 340, 'a', 'o', .07, .3, .06), 1, .30))
    return mix((syl(r, .5, 390, 640, 'o', 'i', .08, .3), 1), (cackle(r, 3, 420), .6, .5))


@sfx('goblin_flee', 4, -9, **{**G, 'prio': 3, 'cd': .6})
def _(r, i): return cackle(r, 5 + i % 2, 400 + 35 * i, .095, .118) if i < 3 else mix((syl(r, .3, 620, 420, 'i', 'e', .09, .4, .05), 1), (cackle(r, 4, 440, .08, .1), .7, .32))


@sfx('goblin_taunt', 4, -8, **{**G, 'prio': 3, 'far': 60, 'cd': .5})
def _(r, i):   # nya, nya-nya, nya: everybody has known that tune since they were five
    f = 395 + 22 * i; tune = [(1, 0), (.84, .19), (1.12, .37), (1, .55), (.84, .73)][:5 - i % 2]
    return mix(*[(syl(r, .165, f * k * .97, f * k * 1.02, 'i', 'a', .04, .3, .08), .9, t * 1.05) for k, t in tune], (cackle(r, 3 + i % 2, 430, .085, .11), .6, .98))


@sfx('goblin_laugh', 3, -8, **{**G, 'prio': 3, 'far': 60, 'cd': .5})
def _(r, i): return mix((syl(r, .2, 350, 520 + 20 * i, 'e', 'i', .06, .3), .8), (cackle(r, 7 + i, 470 + 20 * i, .09, .108, .955), 1, .19))


@sfx('goblin_rude', 2, -8, **{**G, 'prio': 3, 'far': 60, 'cd': .5})
def _(r, i):   # three flat ones with the palm, and what it thinks of you
    slap = lambda: unit(mix((thump(230, 130, .07, .01, .001), 1), (leather(r, .07), .5), (unit(bp(white(r, ns(.05)), 700, 3200, 1) * curve([(0, 0), (.002, 1), (.05, 0)], ns(.05))), .55)))
    return mix(*[(slap(), .8, t) for t in (.84, 1.10, 1.36)], (syl(r, .3, 300, 440 + 30 * i, 'o', 'e', .05), .6, .30), (cackle(r, 4, 440, .09, .12), .7, 1.42))


@sfx('goblin_signal', 2, -6, **{**G, 'prio': 3, 'far': 80, 'send': 1.4, 'poly': 1})
def _(r, i):   # two fingers between its teeth: up, and down, and up
    d = .62; n = ns(d); f = curve([(0, 1500), (.10, 2350 + 90 * i), (.24, 2280), (.34, 1780), (.46, 2500 + 90 * i), (d, 2420)], n) * (1 + .006 * wander(r, n, 18)); ph = TAU * np.cumsum(f) / SR; e = curve([(0, 0), (.03, 1), (.27, .9), (.32, .45), (.38, 1), (d - .08, .8), (d, 0)], n)
    blown = unit(breath(r, d, [(2300, 500, 1)], [(0, 0), (.04, 1), (d - .1, .7), (d, 0)])); return mix((unit((np.sin(ph) + .16 * np.sin(2 * ph)) * e), 1), (blown, .07))


@sfx('goblin_windup', 3, -10, **{**G, 'prio': 3})
def _(r, i):   # arrow out of the quiver, then the stave complaining as it bends
    return mix((unit(grind(r, .16, 160, 'wood', .4, [(0, 0), (.05, 1), (.16, 0)], .6, .5)), .35, .05), (strike('wood', r, .35, hard=.6, click=.9), .3, .42), (unit(lp(creak(r, .5, [(0, 26 + 4 * i), (.35, 52 + 6 * i), (.5, 60)], 1.0, [(0, 0), (.1, .5), (.42, 1), (.5, 0)]), 4200)), .95, .46), (syl(r, .28, 200, 260, 'i', 'e', .06, .5), .22, .6))


@sfx('goblin_shoot', 3, -7, **{**G, 'prio': 3, 'far': 50})
def _(r, i): return twang(r, 112 + 9 * i)


@sfx('goblin_stab', 2, -9, **G)
def _(r, i): return mix((unit(whoosh(r, .24, [(0, 700), (.08, 2600), (.24, 900)], .6, [(0, 0), (.07, 1), (.24, 0)])), .8), (syl(r, .2, 420 + 40 * i, 330, 'a', 'e', .07, .35, .05), .8))


@sfx('goblin_death', 2, -8, **{**G, 'prio': 3})
def _(r, i): return mix((syl(r, .3, 640, 430, 'i', 'a', .1, .4, .04), .9), (syl(r, .7, 400, 130 + 20 * i, 'a', 'o', .09, .45, .08), .8, .26), (strike('wood', r, .7, hard=.5, click=.6), .35, .62), (thump(120, 60, .16), .8, .70), (cloth(r, .25, lo=300, hi=2400), .3, .72), (rubble(r, .35, 6, 'wood', (.25, .5), [(0, 1), (.35, .1)], .6), .10, .78))


# ================================================================ Orc guard: a chest like a barrel, an axe like a door
O = {**E, 'sheet': 'orc', 'ref': 5, 'far': 48, 'prio': 2, 'vary': (.04, 1)}
ORC = dict(a=[(610, 210, 1), (1040, 260, .65), (2250, 480, .28)], o=[(400, 150, 1), (760, 210, .55), (2100, 480, .18)], u=[(300, 120, 1), (640, 200, .4), (2000, 480, .12)], e=[(440, 160, 1), (1500, 320, .55), (2300, 480, .25)])


def gruff(r, d, f0, f1, v='o', to=None, rough=.05, noise=.35, snap=.12, am=.4, drive=1.7):
    """One grunted syllable from the bottom of the throat, false cords rattling an octave down."""
    a, b = ORC[v], ORC[to or v]; return unit(throat(r, d, [(0, f0 * .9), (d * .3, max(f0, f1) * 1.05), (d, f1)], [([(0, p[0]), (d, q[0])], p[1], p[2]) for p, q in zip(a, b)], .8, [(0, 0), (d * snap, 1), (d * .65, .75), (d, 0)], rough, 62, noise, am=(f0 * .5, am), sub=.65, drive=drive, top=6500))
def snort(r, d, k=1.0): return unit(breath(r, d, [(520 * k, 260, 1), (1300 * k, 420, .6), (2900 * k, 900, .22)], [(0, 0), (d * .12, 1), (d * .5, .5), (d, 0)]))
def heft(r, d, lo, hi, w=.9): return unit(mix((unit(whoosh(r, d, [(0, lo), (d * .45, hi), (d, lo * 1.2)], w, [(0, 0), (d * .42, 1), (d, 0)])), 1), (unit(whoosh(r, d, [(0, lo * .4), (d * .45, hi * .35), (d, lo * .4)], .7, [(0, 0), (d * .45, 1), (d, 0)])), .8)))


@sfx('orc_idle', 4, -14, **O)
def _(r, i):
    if i == 0: return mix((snort(r, .32), .8), (gruff(r, .34, 82, 70, 'u'), .7, .36))
    if i == 1: return mix((gruff(r, .22, 88, 80, 'o', 'u'), .8), (gruff(r, .42, 78, 66, 'a', 'o'), .9, .27))
    if i == 2: return mix((snort(r, .5, .85), .7), (snort(r, .34, .95), .45, .62))
    return mix((gruff(r, .62, 72, 84, 'u', 'o', .07, .45), .9), (leather(r, .3), .12, .1))


@sfx('orc_step', 4, -13, **{**O, 'prio': 1, 'cd': .10, 'far': 34})
def _(r, i): return mix((thump(92, 44, .20, .03, .004), 1), (scuff(r, .13, 400, 2600), .30, .012), (grit(r, .16, 7), .12, .03), (leather(r, .16), .10, .04), (strike('iron', r, .35, hard=.4, click=.3), .05, .05))


@sfx('orc_curious', 2, -10, **O)
def _(r, i): return mix((snort(r, .24, 1.1), .6), (gruff(r, .55, 86, 118 + 8 * i, 'u', 'e', .05), 1, .22))


@sfx('orc_alert', 3, -5.5, **{**O, 'far': 75, 'prio': 3, 'send': 1.3})
def _(r, i):   # the butt of the axe on the floor, then the roar
    d = 1.35 + .1 * i; roar = unit(throat(r, d, [(0, 92), (.18, 165 + 10 * i), (d * .55, 148), (d, 74)], [([(0, 420), (.2, 720), (d * .7, 640), (d, 400)], 260, 1), ([(0, 800), (.2, 1180), (d, 780)], 320, .7), (2350, 620, .34), (3400, 900, .12)], .62, [(0, 0), (.10, 1), (d * .6, .82), (d, 0)], .085, 74, .6, am=(37, .5), sub=.8, drive=2.1, top=7500))
    hit = lambda: unit(mix((thump(110, 50, .22), 1), (strike('iron', r, 1.3, hard=.7, click=.8), .32), (grit(r, .2, 8), .2, .01))); return mix((hit(), .5), (hit(), .62, .27), (roar, 1, .48), (snort(r, .3), .2, .48 + d))


@sfx('orc_leap', 2, -6, **{**O, 'prio': 3, 'far': 70, 'send': 1.2})
def _(r, i): return mix((snort(r, .25, .9), .5), (gruff(r, .7, 104, 176 + 10 * i, 'o', 'a', .09, .55, .12), 1, .22), (leather(r, .4, 46), .25, .15), (heft(r, .8, 120, 420), .5, .5))


@sfx('orc_land', 2, -3.5, **{**O, 'prio': 3, 'far': 80, 'send': 1.3})
def _(r, i): return mix((boom(r, 44, .9), 1), (thump(120, 40, .34), 1), (strike('iron', r, 1.8, hard=.8, click=.9), .34, .02), (rubble(r, .8, 24, 'stone', (.3, 1.5), [(0, 1), (.15, .6), (.8, .03)], .7), .28, .03), (gruff(r, .45, 142, 86, 'a', 'u', .09, .55, .05), .6, .03))


@sfx('orc_windup', 3, -9, **{**O, 'prio': 3})
def _(r, i): return mix((snort(r, .22, .9), .5), (gruff(r, .75, 74, 112 + 7 * i, 'u', 'a', .06, .45, .7), 1, .12), (leather(r, .5, 46), .28, .15), (strike('iron', r, .5, hard=.4, click=.4), .10, .2))


@sfx('orc_sweep', 2, -5.5, **{**O, 'prio': 3, 'far': 60})
def _(r, i): return mix((heft(r, .55, 170, 760), 1), (gruff(r, .42, 150 + 10 * i, 96, 'a', 'o', .08, .5, .07), .8, .02), (unit(whoosh(r, .3, [(0, 1400), (.1, 3400), (.3, 1300)], .35, [(0, 0), (.12, 1), (.3, 0)])), .16, .10))


@sfx('orc_chop', 2, -4.5, **{**O, 'prio': 3, 'far': 70, 'send': 1.2})
def _(r, i): return mix((heft(r, .26, 220, 900), .7), (gruff(r, .34, 160, 104, 'a', 'o', .08, .5, .06), .55), (boom(r, 50, .7), .9, .10), (thump(140, 46, .3), 1, .10), (strike('iron', r, 2.0, hard=.9, click=1), .5, .10), (rubble(r, .7, 22, 'stone', (.3, 1.5), [(0, 1), (.15, .6), (.7, .03)], .7), .30, .12))


@sfx('orc_shove', 2, -8, **O)
def _(r, i): return mix((heft(r, .3, 200, 620), .7), (gruff(r, .24, 142, 104, 'a', 'u', .06, .5, .08), .8), (cloth(r, .2, lo=300, hi=1800), .2, .05))


@sfx('orc_wrench', 2, -9, **O)
def _(r, i): return mix((unit(grind(r, .5, 46, 'iron', 1.6, [(0, 0), (.1, 1), (.35, .7), (.5, 0)], .6, .6)), .5), (gruff(r, .45, 92, 126, 'u', 'o', .08, .5), .8, .03), (grit(r, .35, 12), .25, .1))


@sfx('orc_block', 3, -8, **{**O, 'cd': .08})
def _(r, i): return mix((strike('iron', r, 1.1 + .2 * i, hard=.85, click=1), 1), (strike('iron', r, 1.9, hard=.6, click=.3), .5, .004), (thump(150, 80, .09), .5))


@sfx('orc_death', 2, -6, **{**O, 'prio': 3, 'far': 60})
def _(r, i): return mix((gruff(r, .6, 165, 110, 'a', 'o', .09, .55, .05), 1), (strike('iron', r, 1.6, hard=.7, click=.8), .4, .50), (strike('wood', r, 1.5, hard=.5, click=.5), .4, .54), (thump(88, 44, .22), .7, .66), (gruff(r, 1.1, 104, 54, 'o', 'u', .09, .6, .12), .7, .62), (boom(r, 46, .5), .8, 1.42), (cloth(r, .4, lo=250, hi=1700), .3, 1.42), (strike('iron', r, .8, hard=.4, click=.4), .12, 1.5))


@sfx('vault_locked', 2, -9, **{**O, 'ref': 3, 'far': 24, 'prio': 1})
def _(r, i): return mix((strike('iron', r, 1.5, hard=.7, click=.9), .8), (unit(creak(r, .3, [(0, 34), (.15, 52), (.3, 28)], 2.0)), .4, .04), (strike('iron', r, 1.2 + .1 * i, hard=.7, click=.9), .7, .17), (strike('iron', r, .35, hard=.8, click=.7), .25, .30))


@sfx('chest_open', 1, -6, **{**O, 'ref': 3, 'far': 30, 'prio': 3})
def _(r, i):   # the hasp, the hinges, and what is inside
    coins = mix(*[(strike('iron', r, r.uniform(.10, .20), hard=.95, click=.5), r.uniform(.25, .8), .95 + k * .055 * r.uniform(.6, 1.5)) for k in range(12)])
    return mix((strike('iron', r, .7, hard=.8, click=1), .7), (unit(creak(r, .9, [(0, 26), (.5, 44), (.9, 30)], 2.4)), .75, .10), (strike('wood', r, 2.0, hard=.4, click=.4), .8, .92), (thump(110, 60, .16), .5, .92), (unit(coins), .35, .0))


# ================================================================ Crystal Crawler: glass and quarry stone
K = {**E, 'ref': 5, 'far': 45, 'prio': 2, 'vary': (.03, 1)}


def glass(r, d, rate, size=2.4, env=None): return unit(grind(r, d, rate, 'crystal', size, env or gate(d, .2, .7), .35, .65, .5))
def squeal(r, d, f, env=None):
    n = ns(d); c = curve(f, n, 'exp') * (1 + .02 * wander(r, n, 25)); p = TAU * np.cumsum(c) / SR; y = sum(np.sin(p * k + k) * g for k, g in ((1, 1), (1.503, .5), (2.32, .35), (2.91, .2))) * (.4 + .6 * np.abs(wander(r, n, 38))); return unit(y * curve(env or gate(d, .15), n))


@sfx('crawler_idle', 2, -14, **K)
def _(r, i): return mix((glass(r, 1.0, 14 + 5 * i), .6), (unit(grind(r, 1.1, 12, 'stone', 3.0, gate(1.1, .3), .6, .3)), .6), (squeal(r, .5, [(0, 620), (.5, 520)]), .07, .3))


@sfx('crawler_step', 4, -13, **{**K, 'prio': 1, 'far': 34})
def _(r, i): return mix((thump(95, 50, .16, .03), 1), (strike('stone', r, 2.4, hard=.35, click=.5), .6), (shatter(r, .3, 7, (.4, 1.2)), .22, .02), (strike('stone', r, 1.6, hard=.4, click=.4), .35, r.uniform(.07, .11)))


@sfx('crawler_curious', 2, -12, **K)
def _(r, i): return mix((glass(r, .7, 24), .7), (squeal(r, .6, [(0, 480), (.4, 760), (.6, 700)]), .22, .1), (unit(grind(r, .7, 18, 'stone', 2.6, gate(.7), .6, .3)), .5))


@sfx('crawler_alert', 2, -7, **{**K, 'prio': 3})
def _(r, i): return mix((boom(r, 56, .5), .6), (glass(r, 1.2, 44, 2.8), .7), (squeal(r, 1.0, [(0, 520), (.2, 980 + 60 * i), (1.0, 640)]), .4, .06), (unit(grind(r, 1.2, 24, 'stone', 3.4, gate(1.2, .1), .6, .3)), .7), (shatter(r, .6, 14), .2, .05))


@sfx('crawler_windup', 2, -9, **K)
def _(r, i): return mix((glass(r, .75, 60, 2.2, [(0, 0), (.65, 1), (.75, 0)]), .7), (squeal(r, .72, [(0, 420), (.72, 900)], [(0, 0), (.62, 1), (.72, 0)]), .25), (unit(grind(r, .75, 30, 'stone', 3, [(0, 0), (.6, 1), (.75, 0)], .6, .3)), .6))


@sfx('crawler_ram', 2, -5, **K)
def _(r, i): return mix((boom(r, 54, .5), .8), (unit(grind(r, .95, 40, 'stone', 3.0, [(0, 0), (.08, 1), (.6, .7), (.95, 0)], .65, .35)), .9), (unit(whoosh(r, .9, [(0, 200), (.2, 800), (.9, 260)], .9, [(0, 0), (.12, 1), (.9, 0)])), .6), (shatter(r, .8, 22, (.4, 1.4), [(0, .3), (.2, 1), (.8, .1)]), .35))


@sfx('crawler_stomp', 2, -4.5, **K)
def _(r, i): return mix((boom(r, 48, .7), 1), (strike('stone', r, 3.4, hard=.5, click=.8), .7), (shatter(r, .8, 26, (.4, 1.6)), .4, .01), (grit(r, .5, 22), .2, .04))


@sfx('crawler_shards', 2, -6, **K)
def _(r, i): return mix((shatter(r, .8, 48, (.3, 1.6)), 1), (strike('crystal', r, 2.6, 1.0, .7, 1), .5), (unit(whoosh(r, .6, [(0, 1200), (.1, 3400), (.6, 1500)], .7, [(0, 0), (.04, 1), (.6, 0)])), .6), (thump(160, 70, .16), .7))


@sfx('crawler_death', 1, -5, **{**K, 'prio': 3})
def _(r, i): return mix((shatter(r, 1.3, 70, (.35, 2.4)), .9), (strike('crystal', r, 3.2, 1.6, .6, .8), .4), (squeal(r, .9, [(0, 800), (.9, 260)], [(0, 0), (.05, 1), (.9, 0)]), .2), (boom(r, 52, .7), .8, .3), (unit(rubble(r, 1.4, 50, 'stone', (.4, 2.0), [(0, 0), (.3, 1), (1.4, .02)], .5)), .5, .25), (shatter(r, .8, 10, (.5, 1.0)), .14, 1.2))


@sfx('crystal_crack', 2, -5, **{**K, 'prio': 3, 'far': 50})
def _(r, i): return mix((strike('crystal', r, 2.2, 1.0, .85, 1.2), .7), (strike('stone', r, 2.0, hard=.8, click=1), .8), (crackle(r, .5, 26, [(0, 1), (.5, .05)]), .35, .01), (shatter(r, .7, 18, (.3, 1.0)), .4, .03), (boom(r, 62, .4), .7))


@sfx('crystal_break', 1, -4, **{**K, 'prio': 3, 'far': 55})
def _(r, i): return mix((shatter(r, 1.2, 80, (.3, 2.2)), 1), (strike('crystal', r, 3.0, 1.3, .8, 1), .5), (boom(r, 56, .5), .8), (unit(whoosh(r, .7, [(0, 3600), (.7, 900)], .9, [(0, 0), (.01, 1), (.7, 0)])), .4), (unit(rubble(r, 1.1, 30, 'stone', (.3, 1.4), [(0, .4), (.2, 1), (1.1, .02)], .6)), .35, .06))


# ================================================================ the Stone Warden
# It hums the first interval of the Seal's song, but the fifth has sagged to a tritone: D to A flat.
Q = dict(sheet='warden', ref=11, far=95, prio=3, cd=.12, poly=2, vary=(.025, .5), cut=24)
D2, AB2, D1 = hz('D2'), hz('Ab2'), hz('D1')


def quarry(r, d, rate=14, size=7, env=None): return unit(unit(grind(r, d, rate, 'stone', size, env or gate(d, .15, .7), .55, .25)) + .35 * unit(grind(r, d, rate * 2.6, 'stone', size * .4, env or gate(d, .15, .7), .7, .45)))
def horn(r, d, f, env=None, open_=1.0, rough=.02):
    """A bronze throat the size of a doorway."""
    return unit(throat(r, d, f, [(180 * open_, 150, 1), (430 * open_, 220, .6), (880 * open_, 360, .28), (1900, 700, .08)], 1.0, env or gate(d, .3, .7), rough, 26, .12, sub=.25, drive=1.3, top=4200))
def bronze(r, size, dur, hard=.35): return strike('bronze', r, size, dur, hard, .4)


@sfx('warden_step', 3, -4, **Q)
def _(r, i): return mix((boom(r, 36, .8), 1), (strike('stone', r, 6.5, hard=.35, click=.7), .6), (quarry(r, .5, 22, 5, [(0, 1), (.5, 0)]), .35, .02), (unit(rubble(r, .7, 34, 'stone', (.25, 1.5), [(0, .7), (.15, 1), (.7, .02)], .5)), .3, .05), (bronze(r, 4.5, .8, .2), .08))


@sfx('warden_windup', 2, -5, **Q)
def _(r, i): return mix((quarry(r, 1.1, 18, 6, [(0, 0), (.9, 1), (1.1, 0)]), .8), (horn(r, 1.15, [(0, D2 * .97), (.8, D2 * 1.06), (1.15, AB2)], [(0, 0), (.85, 1), (1.15, 0)], 1.0, .03), .6), (unit(whoosh(r, 1.1, [(0, 80), (1.0, 420), (1.1, 300)], .8, [(0, 0), (.95, 1), (1.1, 0)])), .45))


@sfx('warden_slam', 2, 0, **Q)
def _(r, i): return mix((boom(r, 31, 1.5, .5), 1), (strike('stone', r, 8, hard=.55, click=1), .8), (unit(rubble(r, 1.5, 120, 'stone', (.3, 3.0), [(0, .6), (.08, 1), (.5, .4), (1.5, .02)], .5)), .65, .02), (quarry(r, .8, 16, 6, [(0, 1), (.8, 0)]), .4, .03), (bronze(r, 5.5, 1.4), .16), (boom(r, 52, .5), .4, .13))


@sfx('warden_sweep', 2, -2, **Q)
def _(r, i): return mix((unit(whoosh(r, .95, [(0, 70), (.35, 420), (.95, 100)], .95, [(0, 0), (.33, 1), (.95, 0)])), 1), (unit(whoosh(r, .9, [(0, 240), (.35, 1300), (.9, 300)], .8, [(0, 0), (.33, 1), (.9, 0)])), .4), (quarry(r, .9, 24, 5, [(0, 0), (.25, 1), (.9, 0)]), .55), (horn(r, .8, [(0, D2), (.8, D2 * .9)], gate(.8, .2)), .25))


@sfx('warden_stomp', 2, 0, **Q)
def _(r, i):
    d = 1.7; n = ns(d); ringing = shape(r, n, lambda t, f: band(t, f, [(0, 900), (d, 140)], .9)) * curve([(0, 0), (.06, 1), (d, 0)], n); return mix((boom(r, 29, 1.7, .6), 1), (strike('stone', r, 9, hard=.5, click=1), .7), (unit(ringing), .55, .04), (unit(rubble(r, 1.6, 90, 'stone', (.25, 2.0), [(0, .3), (.3, 1), (1.6, .02)], .5)), .4, .1), (bronze(r, 6, 1.6), .2))


@sfx('warden_charge', 1, -1, **Q)
def _(r, i):
    st = [(mix((boom(r, 40, .45), 1), (strike('stone', r, 5.5, hard=.4, click=.7), .6)), .75 + .05 * k, t) for k, t in enumerate((0, .27, .53, .78, 1.02, 1.26, 1.48))]; return mix(*st, (quarry(r, 1.8, 30, 6, [(0, 0), (.2, 1), (1.4, .9), (1.8, 0)]), .8), (horn(r, 1.7, [(0, D2), (1.2, D2 * 1.12), (1.7, D2)], gate(1.7, .15, .8), 1.15, .04), .45), (unit(rubble(r, 1.8, 90, 'stone', (.25, 1.4), None, .5)), .3))


@sfx('warden_crash', 2, 0, **Q)
def _(r, i): return mix((boom(r, 33, 1.3, .5), 1), (strike('stone', r, 7, hard=.65, click=1), .9), (unit(rubble(r, 1.9, 170, 'stone', (.3, 3.4), [(0, .8), (.12, 1), (.7, .4), (1.9, .02)], .55)), .8, .02), (bronze(r, 4.2, 1.8, .5), .32))


@sfx('warden_beam', 1, -3, **Q)
def _(r, i):
    d = 3.1; e = [(0, 0), (.12, 1), (2.6, .85), (d, 0)]; return mix((shimmer(r, d, [D2 * 2, AB2 * 2, D2 * 4, AB2 * 4], e, .012, .2), .6), (unit(whoosh(r, d, [(0, 700), (.3, 1500), (d, 1000)], .8, e)), .5), (quarry(r, d, 40, 3, e), .4), (bronze(r, 2.6, 2.5, .7), .4), (boom(r, 44, .7), .6))


@sfx('warden_groan', 2, -4, **Q)
def _(r, i):
    d = 1.9; f = [[(0, D2), (.7, D2 * 1.01), (1.1, AB2 * .99), (d, AB2 * .95)], [(0, AB2), (.6, AB2), (1.1, D2 * 1.03), (d, D2 * .97)]][i]; return mix((horn(r, d, f, gate(d, .25, .7)), 1), (quarry(r, d, 11, 7), .45), (unit(grind(r, d, 7, 'bronze', 5, gate(d, .3), .3, .3, .4)), .3))


@sfx('warden_wake', 1, -1, **Q)
def _(r, i):
    d = 5.0; return mix((unit(rubble(r, 3.4, 120, 'stone', (.25, 1.8), [(0, 0), (.6, .6), (2.4, 1), (3.4, .1)], .5)), .45), (quarry(r, 4.4, 12, 8, [(0, 0), (1.2, .7), (3.2, 1), (4.4, 0)]), .9), (boom(r, 34, 1.1), .8, .9), (boom(r, 32, 1.2), .9, 2.3), (boom(r, 29, 1.6), 1, 3.5), (strike('stone', r, 8, hard=.5, click=.9), .7, 3.5), (horn(r, 3.0, [(0, D1 * 2), (1.2, D2 * 1.02), (1.9, AB2), (3.0, AB2 * .94)], [(0, 0), (1.1, .8), (1.9, 1), (3.0, 0)], 1.1), .75, 1.7), (shimmer(r, 3.6, [D2 * 2, AB2 * 2], [(0, 0), (2.0, 1), (3.6, 0)]), .16, 1.2))


@sfx('warden_roar', 2, 0, **Q)
def _(r, i):
    d = 2.7; return mix((horn(r, d, [(0, D2 * .9), (.35, D2 * 1.5), (.9, AB2 * 1.02), (1.8, AB2 * .97), (d, D2 * .8)], [(0, 0), (.25, 1), (1.6, .85), (d, 0)], 1.45, .045), 1), (horn(r, d, [(0, D2), (.4, D2 * 2), (1.8, D2 * 1.96), (d, D2 * 1.2)], [(0, 0), (.4, .9), (1.6, .7), (d, 0)], 1.7, .04), .5), (quarry(r, d, 20, 6), .75), (boom(r, 34, 1.4), .7, .05), (unit(rubble(r, 2.4, 90, 'stone', (.2, 1.4), [(0, .2), (.5, 1), (2.4, .05)], .5)), .3))


@sfx('core_open', 1, -2, **Q)
def _(r, i): return mix((strike('crystal', r, 4.0, 2.0, .7, 1), .5), (bronze(r, 3.2, 2.2, .6), .5), (quarry(r, 1.4, 26, 4, [(0, 1), (1.4, 0)]), .6), (shimmer(r, 2.4, [hz('D4'), hz('A4'), hz('D5')], [(0, 0), (.15, 1), (2.4, 0)]), .4, .08), (horn(r, 1.6, [(0, AB2), (.4, D2 * 1.05), (1.6, D2 * .92)], [(0, 0), (.1, 1), (1.6, 0)], 1.2), .55), (shatter(r, .9, 24), .25), (boom(r, 40, .9), .8))


@sfx('warden_death', 1, 0, **Q)
def _(r, i):
    # the sagging note finally climbs home: A flat up to A over D
    d = 6.0; A2 = hz('A2'); fallen = [(mix((boom(r, 30 + 3 * k, 1.1), .9), (strike('stone', r, 7, hard=.45, click=.9), .7)), g, t) for k, (g, t) in enumerate(((.8, .5), (.8, 1.5), (1, 3.1), (.7, 3.6)))]
    return mix((horn(r, 2.6, [(0, AB2 * 1.3), (.5, AB2), (1.6, AB2 * .96), (2.6, D2)], [(0, 0), (.15, 1), (1.5, .8), (2.6, 0)], 1.25, .035), .9), *fallen, (quarry(r, 3.6, 15, 8, [(0, 0), (.4, 1), (3.0, .9), (3.6, 0)]), .7, .2), (unit(rubble(r, 4.4, 240, 'stone', (.25, 3.0), [(0, .2), (1.4, .7), (3.0, 1), (4.4, .02)], .5)), .6, .4), (horn(r, 2.8, [(0, D2), (2.8, D2)], [(0, 0), (1.0, 1), (2.8, 0)], .9, .008), .3, 3.2), (shimmer(r, 2.9, [D2 * 2, A2 * 2, D2 * 4], [(0, 0), (1.1, 1), (2.9, 0)]), .32, 3.1), (bronze(r, 6, 2.6, .25), .2, 3.1))


@sfx('rock_warn', 2, -7, **{**Q, 'ref': 8, 'far': 70})
def _(r, i): return mix((quarry(r, 1.2, 20, 4, [(0, 0), (.5, .7), (1.0, 1), (1.2, 0)]), .7), (crackle(r, 1.0, 20, [(0, .3), (1.0, 1)]), .2), (grit(r, 1.1, 34), .5, .1), (strike('stone', r, 4, hard=.7, click=1), .5, .02))


@sfx('rock_impact', 3, -3, **{**Q, 'ref': 8, 'far': 70, 'prio': 2})
def _(r, i): return mix((boom(r, 44, .7), 1), (strike('stone', r, r.uniform(3.5, 5), hard=.6, click=1), .8), (unit(rubble(r, 1.0, 60, 'stone', (.3, 2.0), [(0, 1), (.2, .6), (1.0, .02)], .55)), .6, .01))
