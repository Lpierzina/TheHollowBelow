"""Positional loops, region beds and the scattered one-shots that keep a place from repeating itself."""
from bank import *
from scipy.fft import rfft, irfft

LOOPS, BEDS = {}, {}


def loop(id, dur, mix=-16.0, ref=3.0, far=22.0, store=-22.0, file='loops'):
    def deco(fn): LOOPS[id] = dict(fn=fn, dur=dur, mix=mix, ref=ref, far=far, store=store, file=file); return fn
    return deco


def bed(id, dur, mix=-24.0, store=-24.0):
    def deco(fn): BEDS[id] = dict(fn=fn, dur=dur, mix=mix, store=store); return fn
    return deco


# ---------------------------------------------------------------- circular building blocks: everything repeats after n samples
def sway(r, n, rate, lo=.5, hi=1.0): return lo + (hi - lo) * np.clip(.5 + .33 * wander(r, n, rate, True), 0, 1)
def ringin(items, n):
    """Place grains on a circle of n samples."""
    y = np.zeros(n)
    for t, s, g in items:
        i = ns(t) % n if t > 0 else 0; m = len(s); k = np.arange(i, i + m) % n; np.add.at(y, k, g * s)
    return y
def hum(r, n, notes, wob=.9, gl=(.12, .04)):
    """Slowly beating glass or stone tones whose periods divide the loop exactly."""
    t = np.arange(n) / n; y = np.zeros(n)
    for f, g in notes:
        for d in (0, wob):
            c = round((f + d) * n / SR); m = wander(r, n, .6, True); p = TAU * c * t + .25 * (m - m.mean()) + r.uniform(0, 6); y += g * (np.sin(p) + gl[0] * np.sin(2 * p) + gl[1] * np.sin(3 * p)) * sway(r, n, .4, .45)
    return y
def wind(r, n, pts, width, over=1.0):
    d = (n + ns(over)) / SR; return loopify(shape(r, n + ns(over), lambda t, f: band(t, f, [(a * d, h) for a, h in pts], width), nf=2048), over)
def flames(r, n, low, tear, pops, lo=40, hi=1300):
    y = colored(r, n, -5, lo, hi) * sway(r, n, 7, .4) * low + spectral(colored(r, n, -3, 700, 5200), lambda f: 1 / (1 + (f / 6000) ** 2), True) * sway(r, n, 13, 0, 1) ** 2 * tear
    it = [(r.uniform(0, n / SR), crackle(r, r.uniform(.02, .09), int(r.integers(1, 5))), r.uniform(.15, 1) ** 2 * 3) for _ in range(pops)]; return y + ringin(it, n)
norm = lambda x: x / (x.std() + 1e-9)


# ================================================================ positional loops
def torrent(r, n, bands):
    """Rushing water as what it is: countless separate slaps. Each band (low, high, slaps per second, seconds each rings, gain) is noise
    that only sounds while something strikes. Steady noise of the same colour is heard as hiss; this is heard as water."""
    y = np.zeros(n); t = np.arange(n) / SR
    for lo, hi, rate, ring, g in bands:
        k = int(rate * n / SR); hit = np.zeros(n); np.add.at(hit, r.integers(0, n, k), np.exp(r.normal(0, .75, k)))
        env = irfft(rfft(hit) * rfft(np.exp(-t / ring) * np.clip(t / (ring * .12), 0, 1)), n); y += g * norm(colored(r, n, -3, lo, hi)) * (np.maximum(env, 0) / (env.mean() + 1e-9)) ** .85
    return y
soft = lambda x, f=3200: spectral(x, lambda q: 1 / (1 + (q / f) ** 2) ** 1.1, True)


@loop('water_stream', 10, -15.5, 4, 26, file='water')
def _(r, n): return norm(soft(torrent(r, n, [(180, 460, 34, .07, .6), (420, 1000, 90, .035, .6), (900, 2300, 170, .016, .34), (2100, 4200, 260, .008, .13)]), 5000)) * sway(r, n, 1.1, .6) * .55 + norm(bubbles(r, n / SR, 760, 300, 1900, circular=True, long=1.2)) * .8


@loop('waterfall', 11, -12.5, 5, 48, file='water')
def _(r, n):
    y = torrent(r, n, [(90, 230, 46, .10, .95), (200, 520, 120, .055, 1), (450, 1100, 300, .03, .72), (1000, 2300, 640, .016, .44), (2000, 4300, 1300, .009, .27), (3800, 7600, 2100, .006, .10)])
    return norm(soft(y, 7000)) * sway(r, n, .7, .74) + norm(bubbles(r, n / SR, 520, 170, 850, circular=True, long=1.4)) * .24


@loop('waterfall_deep', 13, -11, 13, 125, file='water')
def _(r, n): return norm(colored(r, n, -7, 34, 420)) * sway(r, n, .35, .62) + norm(soft(torrent(r, n, [(60, 170, 14, .24, 1), (140, 380, 36, .13, .75), (340, 820, 80, .06, .30)]), 1100)) * sway(r, n, .5, .7) * .9


@loop('waterfall_splash', 9, -13.5, 4, 30, file='water')
def _(r, n):
    y = torrent(r, n, [(120, 340, 26, .11, 1), (300, 900, 70, .05, .85), (800, 2200, 160, .022, .50), (1800, 3800, 300, .010, .28), (3400, 6800, 520, .006, .09)])
    return norm(soft(y, 6500)) * sway(r, n, 1.3, .6) + norm(bubbles(r, n / SR, 420, 240, 1200, circular=True, long=1.5)) * .42 + norm(bubbles(r, n / SR, 70, 900, 2400, circular=True, long=.8)) * .10


@loop('campfire', 8, -15, 3, 20)
def _(r, n): return norm(flames(r, n, 1, .45, 46, 75, 1500))


@loop('brazier', 6, -19, 2.5, 13)
def _(r, n): return norm(flames(r, n, 1, .5, 12, 90, 1700))


@loop('lamp', 4, -27, 1.2, 6)
def _(r, n): return norm(flames(r, n, .6, .5, 3, 160, 2200))


@loop('forge', 9, -13, 4, 26)
def _(r, n):
    t = np.arange(n) / n; bel = np.maximum(0, np.sin(TAU * 3 * t)) ** 1.4; air = norm(colored(r, n, -4, 180, 2600)); return norm(flames(r, n, 1, .35, 40) * (.55 + .45 * bel) + air * bel * 1.1 + .25 * air * np.maximum(0, -np.sin(TAU * 3 * t)) ** 3)


@loop('water_wheel', TAU / .75, -10, 6, 42)
def _(r, n):
    """One full turn at 0.75 radians a second: sixteen paddles, each a dull slap, a gulp and the water running off as it comes up again."""
    step = n / SR / 16; it = []
    for k in range(16):
        t = k * step + r.uniform(0, .03); g = r.uniform(.7, 1.15)
        it += [(t, lp(thump(116, 56, .24, .03, .006), 420), .8 * g), (t, unit(whoosh(r, .34, [(0, 240), (.06, 640), (.34, 260)], .9, [(0, 0), (.04, 1), (.34, 0)])), .75 * g), (t + .07, unit(bubbles(r, .44, 15, 180, 900, long=1.5)), .55 * g)]
        if k % 4 == 1: it.append((t + .05, strike('wood', rng('paddle'), 3.6, hard=.18, click=.12, vary=r), .34))
    for t in (1.2, 5.3): it.append((t, unit(creak(r, 1.5, [(0, 16), (.7, 25), (1.5, 14)], 3.6)), .24))
    pour = norm(soft(torrent(r, n, [(150, 420, 60, .06, .85), (380, 950, 150, .03, .7), (900, 2200, 300, .014, .50), (2000, 4200, 420, .007, .24)]), 6000))
    return norm(ringin(it, n)) * .8 + pour * (.70 + .30 * np.cos(TAU * 16 * np.arange(n) / n - 2.4)) * sway(r, n, .8, .75) * .8


@loop('water_race', 10, -14, 5, 34, file='water')
def _(r, n):
    """A deep, quick channel between walls: more body and less patter than the stream in the grotto."""
    y = torrent(r, n, [(70, 190, 26, .15, .9), (170, 460, 64, .075, 1), (420, 1000, 140, .034, .62), (900, 2100, 240, .017, .44), (2000, 3900, 380, .009, .22)])
    return norm(soft(y, 5600)) * sway(r, n, 1.0, .64) + norm(bubbles(r, n / SR, 380, 170, 820, circular=True, long=1.6)) * .45


@loop('gears', 7.2, -13, 5, 34)
def _(r, n):
    it = []
    for k in range(18): it += [(k * .4 + r.uniform(0, .012), strike('bronze', rng('tooth', k % 3), 2.2 if k % 3 else 2.8, .5, .35, .6, vary=r), .5), (k * .4, thump(105, 58, .13, .02), .6), (k * .4 + .2, strike('iron', rng('pawl'), .9, .2, .4, .5, vary=r), .16)]
    g = unit(grind(r, n / SR + 1, 30, 'bronze', 3.6, None, .5, .3, .4)); return norm(ringin(it, n)) + norm(loopify(g, 1.0)) * .4 + norm(colored(r, n, -8, 40, 240)) * .35


@loop('lift_motor', 6, -9, 6, 48)
def _(r, n):
    it = [(k * .25 + r.uniform(0, .02), strike('iron', r, r.uniform(.9, 1.4), .3, .5, .7), r.uniform(.3, .6)) for k in range(24)] + [(k * .5, thump(90, 52, .16, .03), .7) for k in range(12)] + [(r.uniform(0, 6), unit(creak(r, .9, [(0, 24), (.9, 38)], 3.0)), .5) for _ in range(6)]
    g = unit(grind(r, n / SR + 1, 44, 'iron', 3.4, None, .55, .3)); return norm(ringin(it, n)) * .8 + norm(loopify(g, 1.0)) * .7 + norm(colored(r, n, -8, 45, 300)) * .5


@loop('crystal_hum', 8, -23, 2.5, 13)
def _(r, n): return norm(hum(r, n, [(hz('D5'), .8), (hz('A5'), .55), (hz('E6'), .26), (hz('D4'), .5)], 1.3, (.05, .02))) + norm(colored(r, n, -3, 1800, 6000)) * .05


@loop('seal_hum', 9.6, -13, 8, 45)
def _(r, n):
    t = np.arange(n) / n; br = .5 - .5 * np.cos(TAU * 2 * t); return norm(hum(r, n, [(hz('D3'), 1), (hz('A3'), .7), (hz('D4'), .5), (hz('E4'), .25), (hz('F#4'), .25)], .6, (.25, .1)) * (.7 + .3 * br)) + norm(colored(r, n, -5, 200, 1500)) * br ** 1.5 * .35


@loop('warden_beam', 5, -8, 8, 60)
def _(r, n): return norm(hum(r, n, [(hz('D3'), 1), (hz('Ab3'), .8), (hz('D4'), .6), (hz('Ab4'), .45)], 2.6, (.4, .25)) * sway(r, n, 14, .55)) + norm(colored(r, n, -3, 500, 5200)) * sway(r, n, 18, .4) * .5 + norm(colored(r, n, -8, 40, 200)) * .5


@loop('warden_core', 9.6, -15, 6, 42)
def _(r, n):
    # what is awake inside it: the sagging fifth, very low, swelling like slow breath over stone that never quite lies still
    t = np.arange(n) / n; br = (.5 - .5 * np.cos(TAU * 4 * t)) ** 1.6; g = unit(grind(r, n / SR + 1, 7, 'stone', 6.5, None, .5, .2)); return norm(hum(r, n, [(hz('D2'), 1), (hz('Ab2'), .75), (hz('D3'), .4), (hz('Ab3'), .16)], 1.4, (.22, .12))) * (.45 + .55 * br) + norm(loopify(g, 1.0)) * .22 + norm(colored(r, n, -7, 60, 420)) * br * .4


@loop('digging', 2.16, -11, 4, 28)
def _(r, n):
    it = []
    for k in range(16): it += [(k * .135 + r.uniform(0, .02), grit(r, .2, int(r.integers(18, 34)), .5), r.uniform(.5, .9)), (k * .135 + r.uniform(0, .02), scuff(r, .15, 450, 2400), r.uniform(.4, .7)), (k * .135, thump(130, 80, .07), .3)]
    return norm(ringin(it, n))


@loop('digging_badger', 2.5, -10, 4, 30)
def _(r, n):   # in bouts, as he works: four quick strokes with the forepaws, then both hind ones throw it out behind him
    it = []
    for b in (0, 1.25):
        for k in range(4): t = b + .04 + k * .2; it += [(t, grit(r, .2, int(r.integers(26, 44)), .6), r.uniform(.75, 1)), (t, scuff(r, .16, 320, 1900), r.uniform(.5, .8)), (t + .01, thump(120, 66, .09), .45)]
        for k in range(2): t = b + .88 + k * .17; it += [(t, scuff(r, .2, 260, 1500), .8), (t + .05, grit(r, .34, 46, .7), .7), (t, thump(100, 58, .1), .4)]
    return norm(ringin(it, n))


@loop('wind_chasm', 13, -15, 10, 90)
def _(r, n): return norm(wind(r, n, [(0, 150), (.2, 260), (.42, 180), (.66, 330), (.84, 210), (1, 150)], .42, 2.0) * sway(r, n, .35, .35)) + norm(colored(r, n, -7, 35, 500)) * .8 + norm(wind(r, n, [(0, 520), (.35, 760), (.7, 560), (1, 520)], .14, 2.0) * sway(r, n, .3, 0) ** 2) * .22


@loop('wind_rush', 6, -13, 3, 20)
def _(r, n): return norm(colored(r, n, -5, 130, 2400)) * sway(r, n, 4, .6) + norm(colored(r, n, -2, 1200, 6000)) * sway(r, n, 9, .2) * .22


@loop('sense_bed', 8, -17, 3, 20)
def _(r, n):
    t = np.arange(n) / n; p = .5 - .5 * np.cos(TAU * 4 * t); return norm(hum(r, n, [(hz('D3'), 1), (hz('A3'), .6), (hz('E4'), .35), (hz('D5'), .12)], .5, (.12, .04)) * (.6 + .4 * p)) + norm(colored(r, n, -6, 90, 900)) * p * .4


@sfx('heartbeat', 1, -8, sheet='ui', prio=3, cd=.3, poly=2, vary=(.01, .5), flat=True, cut=24)
def _(r, i): return mix((lp(thump(78, 40, .2, .03, .008), 240), 1), (lp(thump(70, 42, .18, .03, .008), 220), .7, .24), (lp(scuff(r, .05), 700), .02))


# ================================================================ region beds, stereo
def two(fn): return lambda r, n: np.array([fn(np.random.default_rng(r.integers(1 << 31)), n), fn(np.random.default_rng(r.integers(1 << 31)), n)])
def shared(m, x, k): return np.array([x[0] + k * m, x[1] + k * m])


@bed('bed_village', 15, -26)
@two
def _(r, n): return norm(wind(r, n, [(0, 340), (.25, 520), (.5, 380), (.75, 600), (1, 340)], .8, 2.0) * sway(r, n, .4, .3)) + norm(colored(r, n, -3, 2200, 6500) * sway(r, n, .5, 0, 1) ** 2) * .2 + norm(colored(r, n, -7, 40, 300)) * .5


@bed('bed_mine', 13, -25)
@two
def _(r, n): return norm(colored(r, n, -8, 34, 420)) + norm(wind(r, n, [(0, 230), (.4, 290), (.7, 210), (1, 230)], .22, 2.0) * sway(r, n, .4, .1)) * .4 + norm(colored(r, n, -4, 700, 3000)) * .06


@bed('bed_cave', 13, -24)
@two
def _(r, n): return norm(colored(r, n, -8, 36, 420)) * .8 + norm(colored(r, n, -5, 300, 2400)) * sway(r, n, .7, .5) * .3 + norm(hum(r, n, [(hz('D4'), .6), (hz('A4'), .5), (hz('E5'), .4)], .8, (.05, .02))) * .1 + norm(bubbles(r, n / SR, 60, 500, 1500, circular=True)) * .05


@bed('bed_chasm', 15, -22)
@two
def _(r, n): return norm(colored(r, n, -7, 28, 700) * sway(r, n, .3, .5)) + norm(wind(r, n, [(0, 170), (.3, 280), (.6, 200), (.8, 320), (1, 170)], .5, 2.0) * sway(r, n, .3, .2)) * .7 + norm(colored(r, n, -4, 400, 3200)) * sway(r, n, .5, .7) * .16


@bed('bed_hall', 16, -25)
def _(r, n):
    side = two(lambda q, m: norm(colored(q, m, -8, 36, 380)) + norm(hum(q, m, [(hz('D3'), .7), (hz('A3'), .4)], .4, (.2, .1))) * .3 + norm(colored(q, m, -4, 500, 2600)) * .05)(r, n)
    tk = ringin([(k * 2.0 + (.06 if k % 2 else 0), strike('bronze', rng('tick', k % 2), 1.3 if k % 2 else 1.5, 1.4, .3, .4, vary=r), .8 if k % 2 else 1) for k in range(8)], n); L = lp(tk, 2200, 1); return side + np.array([L * 3.6, np.roll(L, 380) * 2.6])


@bed('bed_dread', 13, -22)
@two
def _(r, n): return norm(hum(r, n, [(hz('D2'), 1), (hz('Ab2'), .55), (hz('D1'), .8), (hz('D3'), .18)], .35, (.3, .15))) * .7 + norm(colored(r, n, -8, 28, 300) * sway(r, n, .3, .3)) + norm(wind(r, n, [(0, 120), (.5, 190), (1, 120)], .3, 2.0) * sway(r, n, .4, .1)) * .4


@bed('bed_seal', 16, -23)
def _(r, n):
    t = np.arange(n) / n; br = (.5 - .5 * np.cos(TAU * 4 * t)) ** 1.4; return two(lambda q, m: norm(colored(q, m, -5, 120, 1500)) * (.12 + .75 * br) + norm(colored(q, m, -3, 2500, 7000)) * np.roll(br, ns(.6)) * .07 + norm(colored(q, m, -8, 36, 300)) * .6 + norm(hum(q, m, [(hz('D3'), .8), (hz('A3'), .7), (hz('F#4'), .35), (hz('A4'), .25)], .5, (.12, .04))) * .35)(r, n)


# ================================================================ scattered spots
O = dict(sheet='air', prio=0, cd=.1, poly=3, vary=(.06, 3), ref=5, far=60, send=1.6)


@sfx('amb_drip', 6, -20, **O)
def _(r, i):
    f = r.uniform(700, 1500); return mix((bubble(f, .07, .5, .001), 1), (bubble(f * r.uniform(1.2, 1.5), .05, .6, .001), .5, r.uniform(.03, .06)), (unit(hp(white(r, 260), 2500, 1) * np.exp(-np.arange(260) / 40)), .12), (bubble(f * .6, .06, .3), .3, .09))


@sfx('drip_water', 6, -22, **{**O, 'cd': .04, 'poly': 4, 'ref': 2.5, 'far': 20})
def _(r, i):
    """A drop into standing water: the little gulp of air it takes down with it is the note."""
    f = r.uniform(620, 1350); return mix((bubble(f, .09, .45, .001), 1), (bubble(f * r.uniform(1.25, 1.6), .05, .7, .001), .34, r.uniform(.035, .07)), (lp(thump(300, 170, .03, .008, .001), 1400), .30), (bubble(f * .55, .07, .3), .22, .1))


@sfx('drip_stone', 6, -26, **{**O, 'cd': .04, 'poly': 4, 'ref': 2, 'far': 15})
def _(r, i):
    """A drop on wet stone: a small flat pat, no ring."""
    f = r.uniform(480, 820); return mix((lp(thump(f, f * .55, .035, .01, .001), 2600), 1), (unit(bp(white(r, ns(.03)), 900, 3200) * np.exp(-np.arange(ns(.03)) / (SR * .006))), .35), (bubble(f * 2.2, .03, .5, .001), .18, r.uniform(.02, .04)))


@sfx('amb_creak', 4, -21, **O)
def _(r, i):
    d = r.uniform(.7, 1.3); a = r.uniform(22, 40); return mix((unit(creak(r, d, [(0, a), (d * .4, a * 1.9), (d * .75, a * 1.4), (d, a * .8)], r.uniform(2.0, 3.2))), 1), *([(strike('wood', r, 2.8, hard=.25, click=.3), .5, d * .8)] if i % 2 else []))


@sfx('amb_settle', 3, -22, **O)
def _(r, i): return mix((unit(rubble(r, 1.3, 12 + 5 * i, 'stone', (.25, 1.2), [(0, .5), (.2, 1), (1.3, .1)], .5)), 1), (thump(85, 48, .3, .05), .4 if i else 0))


def chirp(r, d, f0, f1, fm=0, fr=0):
    n = ns(d); t = tt(n); f = curve([(0, f0), (d * .5, (f0 + f1) / 2 * r.uniform(.95, 1.1)), (d, f1)], n, 'exp') * (1 + fm * np.sin(TAU * fr * t)); p = TAU * np.cumsum(f) / SR; return (np.sin(p) + .08 * np.sin(2 * p)) * curve([(0, 0), (d * .2, 1), (d * .7, .7), (d, 0)], n)


@sfx('amb_bird', 5, -23, **{**O, 'far': 120, 'ref': 12})
def _(r, i):
    it, t = [], 0; b = r.uniform(2100, 2700)
    for k in range(int(r.integers(4, 8))):
        d = r.uniform(.07, .2); a = b * r.choice([1, 1.125, 1.26, 1.5, .89]); it.append((chirp(r, d, a, a * r.uniform(.8, 1.25), r.choice([0, 0, .03]), r.uniform(18, 34)), r.uniform(.4, 1), t)); t += d + r.uniform(.03, .16)
    return lp(mix(*it), 5200, 1)


@sfx('amb_owl', 2, -24, **{**O, 'far': 120, 'ref': 12})
def _(r, i):
    h = lambda d, f: throat(r, d, [(0, f * .94), (d * .3, f), (d, f * .92)], [(f, 200, 1)], 2.6, gate(d), .004, 14, .06, top=2500); f = 345 + 20 * i; return mix((unit(h(.26, f)), .8), (unit(h(.16, f)), .6, .5), (unit(h(.55, f)), 1, .74))


gate = lambda d, a=.15, h=.6: [(0, 0), (d * a, 1), (d * h, .75), (d, 0)]


@sfx('amb_hammer', 3, -23, **{**O, 'far': 120, 'ref': 12})
def _(r, i):
    h = lambda g, t: (lp(mix((strike('iron', rng('anvil'), 1.1, .9, .6, .8, vary=r), .7), (strike('steel', rng('anvil2'), 1.6, 1.0, .5, .4, vary=r), .4)), 3200, 1), g, t); return [lambda: mix(h(1, 0), h(.4, .28)), lambda: mix(h(1, 0), h(.9, .62), h(.35, .86)), lambda: mix(h(.9, 0))][i]()


@sfx('amb_metal', 2, -23, **O)
def _(r, i):
    d = r.uniform(1.4, 2.0); return mix((unit(creak(r, d, [(0, 12), (d * .5, 26), (d, 9)], 4.0, kind='iron')), .6), (unit(grind(r, d, 9, 'bronze', 5.0, gate(d, .4), .3, .3, .5)), .7))


@sfx('amb_knock', 2, -22, **O)
def _(r, i):
    k = lambda g: lp(mix((strike('iron', rng('pipe'), 2.6, .7, .3, .5, vary=r), .7), (thump(150, 110, .1), .5)), 1800, 1); return mix(*[(k(1), g, t) for g, t in (((1, 0), (.9, .42), (1, .84)) if i == 0 else ((1, 0), (.8, .42), (.9, .84), (.7, 1.7)))])


@sfx('amb_crystal', 5, -24, **O)
def _(r, i):
    q = [('D5', 'A5'), ('E5', 'B5', 'D6'), ('A5',), ('D6', 'A5', 'E5'), ('G5', 'D6')][i]; return mix(*[(modal(hz(p) * np.array([1, 2.005, 2.76, 5.4]), [1.6, .8, .5, .2], [1, .18, .3, .1], 1.9, r, .004), r.uniform(.5, 1), k * r.uniform(.12, .3)) for k, p in enumerate(q)])


@sfx('amb_gust', 2, -20, **{**O, 'cd': 2})
def _(r, i):
    d = r.uniform(2.6, 3.6); return mix((unit(whoosh(r, d, [(0, 180), (d * .45, r.uniform(420, 620)), (d, 200)], .4, [(0, 0), (d * .45, 1), (d, 0)], .06)), 1), (unit(whoosh(r, d, [(0, 90), (d * .5, 190), (d, 90)], .6, [(0, 0), (d * .5, 1), (d, 0)])), .5))


@sfx('amb_bubble', 2, -24, **O)
def _(r, i): return bubbles(r, .9, 9 + 4 * i, 220, 900, long=1.6)


@sfx('amb_chime', 3, -25, **O)
def _(r, i):
    f = hz(['D4', 'A3', 'E4'][i]); return modal(f * BELL, 3.2 * BELL ** -.7, np.array([.5, 1, .5, .4, .5, .2, .2, .2, .1, .05, .03, .02]), 2.4, r, .008)


@sfx('amb_groan', 2, -21, **{**O, 'far': 120, 'ref': 14, 'cut': 24})
def _(r, i):
    d = 2.8; a, b = hz('D2'), hz('Ab2'); return lp(mix((unit(throat(r, d, [(0, a), (1.2, a), (1.9, b * .98), (d, b * .94)] if i == 0 else [(0, a * 1.02), (d, a * .95)], [(180, 150, 1), (420, 220, .5)], 1.2, [(0, 0), (1.2, 1), (d, 0)], .015, 16, .1, top=1500)), 1), (unit(grind(r, d, 9, 'stone', 7, [(0, 0), (1.3, 1), (d, 0)], .5, .2)), .6)), 900, 1)


@sfx('amb_scuttle', 3, -25, **O)
def _(r, i): return lp(mix(*[(strike('chitin', r, r.uniform(.7, 1.3), hard=.6, click=.8), r.uniform(.4, 1), t) for t in np.cumsum(r.uniform(.03, .11, 9 + 4 * i))]), 4200, 1)


@sfx('amb_spore', 2, -25, **O)
def _(r, i): return mix((unit(whoosh(r, 1.6, [(0, 300), (.5, 900), (1.6, 380)], .7, [(0, 0), (.4, 1), (1.6, 0)])), 1), (shimmer(r, 1.8, [hz(['A4', 'F#4'][i]), hz('D5')], [(0, 0), (.6, 1), (1.8, 0)]), .3, .2))


def render_loop(id):
    d = LOOPS[id]; n = grid(d['dur']); x = d['fn'](rng(id), n); x = spectral(x, lambda f: 1 / np.sqrt(1 + (30 / np.maximum(f, 1e-3)) ** 6), True); return finish(x, d['store'])


def render_bed(id):
    d = BEDS[id]; n = grid(d['dur']); x = np.array(d['fn'](rng(id), n)); x = np.array([spectral(c, lambda f: 1 / np.sqrt(1 + (26 / np.maximum(f, 1e-3)) ** 6), True) for c in x]); return finish(x, d['store'])


def finish(x, store, ceil=.62):
    """Loudness and peak control applied on the circle, so the seam stays invisible."""
    x = np.atleast_2d(x); n = x.shape[1]; x = x * db(store - lufs(np.tile(x, 2))); w = np.concatenate([x, x, x], 1); y = np.atleast_2d(limit(w, ceil))[:, n:2 * n]; return y if len(y) > 1 else y[0]
