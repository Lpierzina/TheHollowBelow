"""Feet, cloth, weapons, magic, doors, machines, pickups and interface sounds."""
from bank import *

# ================================================================ feet
W = dict(sheet='foley', ref=2.5, far=22, prio=0, cd=0.05, poly=6, vary=(0.07, 2.0))


@sfx('step_stone', 5, -17, **W)
def _(r, i):
    a = mix((thump(150, 82, .06, .012), .5), (strike('stone', r, r.uniform(.8, 1.2), hard=.5, click=.6), .8), (scuff(r, .06, 1500, 5000), .2, .01))
    b = mix((strike('stone', r, r.uniform(.5, .8), hard=.45, click=.5), .3), (thump(170, 95, .05, .01), .3), (scuff(r, .09, 1800, 6000), .16))
    return mix((lp(a, 6000, 1), 1), (lp(b, 6500, 1), .7, r.uniform(.065, .1)))


@sfx('step_gravel', 5, -16, **W)
def _(r, i):
    return mix((lp(thump(120, 66, .09, .015), 500), .7), (grit(r, .2, int(r.integers(34, 50)), .55), .6, .004), (grit(r, .13, 16, .5), .42, r.uniform(.08, .12)), (scuff(r, .12, 900, 3600), .2))


@sfx('step_dirt', 5, -18, **W)
def _(r, i):
    n = ns(.13); c = lp(bp(white(r, n), 180, 1500, 1) * (.3 + np.abs(wander(r, n, 90))) * ad(n, .008, .13), 1700)
    return mix((thump(105, 58, .1, .02, .004), .9), (unit(c), .5, .004), (grit(r, .12, 8, .35), .13, .02), (cloth(r, .1, lo=500, hi=2400), .08, .04))


@sfx('step_wood', 5, -16, **W)
def _(r, i):
    a = mix((strike('wood', rng('plank', i % 3), 1.5, hard=.38, click=.45, vary=r), .8), (thump(140, 84, .1, .02), .6), (scuff(r, .05, 1500, 4200), .1))
    b = strike('wood', rng('plank', i % 3), 1.2, hard=.32, click=.35, vary=r); p = [(a, 1), (b, .38, r.uniform(.07, .1))]
    if i in (1, 3): p.append((unit(creak(r, .22, [(0, 70), (.22, 110)], 1.3)), .12, .05))
    return mix(*p)


@sfx('step_water', 4, -15, **W)
def _(r, i):
    s = whoosh(r, .3, [(0, 700), (.05, 1700), (.3, 600)], .9, [(0, 0), (.018, 1), (.09, .4), (.3, 0)])
    return mix((unit(s), .7), (unit(bubbles(r, .34, 26, 420, 2400, [(0, 0), (.04, 1), (.34, 0)])), .55, .02), (thump(130, 70, .09, .02), .45))


@sfx('jump', 2, -17, **{**W, 'cd': .15})
def _(r, i): return mix((cloth(r, .24, [(0, 0), (.05, 1), (.24, 0)]), .5), (scuff(r, .08), .3), (thump(120, 80, .08), .4), (leather(r, .14, 80), .16, .03))


@sfx('land', 3, -13, **{**W, 'cd': .1})
def _(r, i):
    return mix((thump(120, 52, .18, .03), 1), (strike('stone', r, 1.3, hard=.35), .35), (grit(r, .22, 18, .5), .24, .015), (cloth(r, .2), .28, .02), (strike('iron', r, .55, .18, .4, .2), .06, .03), (thump(100, 60, .1), .4, .075))


@sfx('mantle', 2, -13, **{**W, 'cd': .3})
def _(r, i):
    return mix((scuff(r, .16, 900, 4200), .55), (strike('stone', r, 1.0, hard=.3), .35), (cloth(r, .4, [(0, 0), (.15, 1), (.4, 0)]), .45, .08), (leather(r, .3, 55), .3, .1), (grit(r, .3, 16), .26, .2), (thump(95, 60, .1), .5, .38))


@sfx('dodge', 3, -14, **{**W, 'cd': .15})
def _(r, i):
    return mix((unit(whoosh(r, .34, [(0, 260), (.12, 900), (.34, 300)], .8, [(0, 0), (.1, 1), (.34, 0)])), .6), (cloth(r, .32, flut=30), .5), (scuff(r, .12, 800, 3800), .3, .01), (grit(r, .2, 12), .2, .14), (thump(90, 55, .12), .5, .2))


# ================================================================ rolls that are more than a tumble
@sfx('blink', 3, -9, **{**W, 'sheet': 'moves', 'far': 30, 'prio': 1, 'cd': .2, 'poly': 3})
def _(r, i):
    # drawn in, a hollow tenth of a second, and out again a little higher
    n = [hz(q) for q in ('D5', 'A5', 'E6')]; up = 2 ** ((0, 2, -1)[i] / 12); a = whoosh(r, .16, [(0, 500), (.16, 3800)], .7, [(0, 0), (.13, 1), (.16, 0)]); b = whoosh(r, .5, [(0, 2900), (.5, 480)], .8, [(0, 0), (.015, 1), (.14, .4), (.5, 0)])
    return mix((unit(a), .8), (unit(b), .75, .2), (shimmer(r, .7, [q * up for q in n], [(0, 0), (.03, 1), (.7, 0)]), .5, .19), (strike('crystal', r, .9, .7, .5, .5), .22, .2), (thump(170, 60, .16, .03), .75, .2), (cloth(r, .3), .2, .2))


@sfx('ram', 2, -7, **{**W, 'sheet': 'moves', 'far': 34, 'prio': 1, 'cd': .2, 'poly': 3})
def _(r, i):
    # mail and shield gathering way: two hard steps, leather, a low rush of air
    step = lambda: mix((thump(96, 46, .16, .025), 1), (strike('stone', r, 1.7, hard=.4), .3), (strike('iron', r, .8, .22, .4, .35), .14, .01))
    return mix((step(), .8, .05), (step(), 1, .21), (unit(whoosh(r, .55, [(0, 160), (.22, 620), (.55, 190)], .9, [(0, 0), (.2, 1), (.55, 0)])), .8), (leather(r, .4, 48), .3), (strike('iron', r, 1.1, .3, .35, .4), .16, .12), (cloth(r, .4, lo=400, hi=2600), .35))


@sfx('rustle', 2, -17, **{**W, 'cd': .3})
def _(r, i): return mix((cloth(r, .7, [(0, 0), (.12, 1), (.3, .3), (.45, .8), (.7, 0)], flut=9), .7), (leather(r, .4, 45), .3, .15), (strike('iron', r, .4, .12, .4, .2), .06, .4))


@sfx('land_paw', 3, -16, **{**W, 'cd': .08})
def _(r, i): return mix((thump(140, 70, .1, .02, .004), 1), (thump(130, 75, .08, .02, .004), .55, r.uniform(.035, .055)), (grit(r, .12, 8, .4), .2, .01), (place(ns(.1), [(q, strike('chitin', r, .7, hard=.5), .5) for q in (0, .012, .03)]), .1))


@sfx('jump_paw', 2, -19, **{**W, 'cd': .15})
def _(r, i): return mix((scuff(r, .09, 900, 3600), .4), (thump(130, 90, .07), .5), (cloth(r, .16, lo=300, hi=1800), .3))


@sfx('leap', 2, -13, **{**W, 'cd': .3})
def _(r, i): return mix((thump(110, 62, .12), .7), (scuff(r, .12, 700, 3400), .4), (unit(whoosh(r, .5, [(0, 220), (.18, 700), (.5, 260)], .7, [(0, 0), (.15, 1), (.5, 0)])), .7, .02), (breath(r, .16, [(500, 250, 1), (1400, 500, .4)], [(0, 0), (.04, 1), (.16, 0)]), .05))


@sfx('climb', 1, -14, **{**W, 'cd': .4})
def _(r, i): return mix(*[(strike('wood', r, 1.4, hard=.5, click=.8), .6 * g, t) for t, g in ((0, 1), (.09, .7), (.2, .8))], (unit(grind(r, .3, 90, 'wood', .8, [(0, 0), (.05, 1), (.3, 0)], .8, .7)), .4, .02))


@sfx('claw_climb', 4, -15, **{**W, 'cd': .08})
def _(r, i): return mix((strike('wood', r, 1.1, hard=.55, click=.8), .6), (unit(grind(r, .14, 160, 'wood', .6, [(0, 0), (.02, 1), (.14, 0)], .8, .8)), .4, .01), (strike('chitin', r, .8, hard=.7), .3), (strike('wood', r, .9, hard=.5, click=.7), .4, r.uniform(.06, .1)))


@sfx('wing', 4, -14, **{**W, 'cd': .12, 'far': 26})
def _(r, i):
    d = r.uniform(.2, .26); w = lambda s: unit(whoosh(r, d * s, [(0, 160), (d * .4 * s, 620), (d * s, 200)], .75, [(0, 0), (d * .35 * s, 1), (d * s, 0)]))
    fl = cloth(r, d, lo=1200, hi=5200, flut=55); return mix((w(1), 1), (fl, .22, .02), (w(.8) * 1, .5, d * .95), (cloth(r, d * .8, lo=1400, hi=5200, flut=55), .1, d))


@sfx('perch', 2, -17, **{**W, 'cd': .2})
def _(r, i): return mix((cloth(r, .24, lo=900, hi=4800, flut=48), .5), (strike('chitin', r, 1.1, hard=.5), .5, .16), (strike('chitin', r, .9, hard=.5), .4, .21), (thump(180, 120, .05), .3, .16))


# ================================================================ blades, hammers, arrows
A = dict(sheet='combat', ref=4, far=36, prio=1, cd=0.05, poly=4)


def ring(r, size, gain, dur=.5): return (strike('steel', r, size, dur, .6, .1) * curve([(0, 0), (.02, 1), (dur, 1)], ns(dur)), gain)


@sfx('swing_sword', 4, -11, **A)
def _(r, i):
    d = r.uniform(.27, .33); p = r.uniform(.9, 1.15); return mix((unit(whoosh(r, d, [(0, 380 * p), (d * .45, 1900 * p), (d, 520 * p)], .62, [(0, 0), (d * .42, 1), (d, 0)], .12)), 1), (cloth(r, d * .8), .13), (*ring(r, 1.3, .05, .3), d * .3))


@sfx('swing_dagger', 4, -13, **A)
def _(r, i):
    d = r.uniform(.17, .22); p = r.uniform(.9, 1.15); return mix((unit(whoosh(r, d, [(0, 800 * p), (d * .45, 3400 * p), (d, 1000 * p)], .6, [(0, 0), (d * .4, 1), (d, 0)], .1)), 1), (cloth(r, d), .12), (*ring(r, .8, .05, .2), d * .3))


@sfx('swing_hammer', 3, -10, **A)
def _(r, i):
    d = r.uniform(.42, .5); p = r.uniform(.9, 1.1); return mix((unit(whoosh(r, d, [(0, 130 * p), (d * .5, 620 * p), (d, 170 * p)], .8, [(0, 0), (d * .48, 1), (d, 0)])), 1), (unit(whoosh(r, d, [(0, 500), (d * .5, 1500), (d, 500)], .7, [(0, 0), (d * .5, 1), (d, 0)])), .25), (cloth(r, d), .16), (leather(r, .2, 50), .12))


@sfx('swing_heavy', 3, -8.5, **A)
def _(r, i):
    d = r.uniform(.46, .54); return mix((unit(whoosh(r, d, [(0, 200), (d * .5, 1250), (d, 260)], .85, [(0, 0), (d * .2, .3), (d * .5, 1), (d, 0)], .08)), 1), (unit(whoosh(r, d, [(0, 80), (d * .5, 260), (d, 90)], .6, [(0, 0), (d * .5, 1), (d, 0)])), .5), (cloth(r, d), .16), (*ring(r, 1.6, .06, .5), d * .4))


@sfx('bow', 3, -9, **A)
def _(r, i):
    f = r.uniform(98, 112); s = modal(f * np.arange(1, 15) * 1.0, .16 / np.arange(1, 15) ** .5, 1 / np.arange(1, 15) ** .8, .3, r); fl = ns(.42)
    w = unit(whoosh(r, .42, [(0, 2600), (.1, 1700), (.42, 700)], .55, [(0, 0), (.02, 1), (.42, 0)], .1)) * (1 + .4 * np.sin(TAU * 34 * tt(fl)))
    return mix((unit(s), .7), (strike('wood', r, .8, hard=.6, click=.9), .5), (w, .45, .01), (thump(130, 85, .08), .4))


@sfx('knives', 2, -10, **A)
def _(r, i): return mix(*[(unit(whoosh(r, .2, [(0, 1100), (.07, 4200), (.2, 1500)], .5, [(0, 0), (.05, 1), (.2, 0)], .15)), .8, t) for t in (0, .045, .085)], *[(*ring(r, .7, .12, .25), t) for t in (0, .05, .09)], (cloth(r, .2), .2))


R = dict(sheet='combat', ref=2.5, far=16, prio=0, cd=0.2)


@sfx('ready_kael', 2, -15, **R)
def _(r, i): return mix((leather(r, .42, 42), .5), (unit(creak(r, .44, [(0, 45), (.44, 95)], .9)), .45, .02), (scuff(r, .1, 2500, 7000), .1))


@sfx('ready_nyra', 2, -16, **R)
def _(r, i): return mix((unit(shape(r, ns(.3), lambda t, f: band(t, f, [(0, 3200), (.3, 6800)], .25)) * curve([(0, 0), (.2, 1), (.3, 0)], ns(.3))), .5), (*ring(r, .8, .25, .35), .16), (cloth(r, .2), .2))


@sfx('ready_bram', 2, -14, **R)
def _(r, i): return mix((leather(r, .4, 34), .6), (strike('iron', r, 1.3, .3, .35, .3), .16, .03), (cloth(r, .4), .3, .05), (breath(r, .3, [(450, 250, 1), (1100, 400, .4)], [(0, 0), (.15, 1), (.3, 0)]), .05, .1))


@sfx('ready_elara', 2, -17, **R)
def _(r, i): return mix((shimmer(r, .5, [hz('A4'), hz('D5'), hz('E5')], [(0, 0), (.42, 1), (.5, 0)]), .5), (unit(whoosh(r, .45, [(0, 400), (.45, 2600)], .6, [(0, 0), (.38, 1), (.45, 0)])), .4))


# ---------------------------------------------------------------- craft of light, frost and ember
@sfx('bolt', 3, -10, **A)
def _(r, i):
    d = .42; n = [hz('D5'), hz('A5'), hz('E5')][i]
    return mix((unit(whoosh(r, d, [(0, 500), (.05, 2300), (d, 800)], .6, [(0, 0), (.02, 1), (.14, .4), (d, 0)])), .8), (modal(n * np.array([1, 2.76, 5.4]), [.4, .2, .1], [1, .4, .2], d, r, .004), .28), (thump(210, 95, .12, .02), .55), (shatter(r, .25, 9, (.3, .7)), .12, .01))


@sfx('frost', 2, -8, **A)
def _(r, i):
    return mix((unit(whoosh(r, .9, [(0, 900), (.12, 3600), (.9, 1700)], .9, [(0, 0), (.08, 1), (.4, .35), (.9, 0)])), .7), (unit(rubble(r, .8, 90, 'crystal', (.22, .8), [(0, 0), (.06, 1), (.35, .5), (.8, 0)], .8)), .6, .03), (unit(whoosh(r, .7, [(0, 160), (.1, 420), (.7, 140)], .7, [(0, 0), (.08, 1), (.7, 0)])), .55), (crackle(r, .7, 60, [(0, 0), (.1, 1), (.7, 0)]), .3, .05))


@sfx('ember', 2, -8, **A)
def _(r, i): return mix((fire(r, .8, [(0, 0), (.05, 1), (.25, .55), (.8, 0)]), .8), (unit(whoosh(r, .6, [(0, 260), (.1, 1300), (.6, 420)], .8, [(0, 0), (.06, 1), (.6, 0)])), .7), (thump(150, 60, .25, .05), .7), (crackle(r, .7, 30, [(0, .4), (.1, 1), (.7, .1)]), .35))


@sfx('ember_burst', 2, -4, **{**A, 'far': 45, 'prio': 2})
def _(r, i): return mix((boom(r, 50, .8), 1), (fire(r, 1.4, [(0, 0), (.02, 1), (.3, .5), (1.4, 0)]), .8), (unit(bp(white(r, ns(.12)), 300, 5000, 1) * ad(ns(.12), .001, .12)), .6), (crackle(r, 1.3, 70, [(0, 1), (.4, .5), (1.3, .05)]), .4, .05), (grit(r, .7, 24), .14, .2))


@sfx('slam', 2, -4, **{**A, 'far': 45, 'prio': 2})
def _(r, i): return mix((boom(r, 52, .7), 1), (strike('stone', r, 3.0, hard=.5, click=.8), .7), (strike('iron', r, 1.8, .7, .4, .4), .3), (unit(rubble(r, .8, 46, 'stone', (.3, 1.4), [(0, 1), (.2, .4), (.8, .02)], .5)), .4, .03))


@sfx('slam_small', 2, -8, **A)
def _(r, i): return mix((boom(r, 68, .4), 1), (strike('stone', r, 2.0, hard=.4, click=.6), .6), (grit(r, .4, 26), .35, .02), (throat(r, .2, [(0, 130), (.06, 170), (.2, 95)], [(420, 260, 1), (1100, 500, .4)], .9, [(0, 0), (.03, 1), (.2, 0)], .06, noise=.5, sub=.5), .05))


@sfx('quake', 1, -2, **{**A, 'far': 60, 'prio': 2})
def _(r, i): return mix((boom(r, 40, 1.4), 1), (strike('stone', r, 4.5, hard=.5, click=.9), .6), (unit(grind(r, 1.5, 26, 'stone', 4, [(0, 0), (.05, 1), (.6, .5), (1.5, 0)], .6, .3)), .55, .03), (unit(rubble(r, 1.7, 110, 'stone', (.3, 2.2), [(0, .6), (.15, 1), (.7, .4), (1.7, .02)], .5)), .5, .06), (boom(r, 58, .5), .5, .16))


# ---------------------------------------------------------------- impacts
H = dict(sheet='combat', ref=4, far=34, prio=2, cd=0.045, poly=5)


def crunch(r, dur=.16):
    n = ns(dur); return unit(lp(bp(white(r, n), 240, 2400, 1) * (.2 + np.abs(wander(r, n, 70))) * ad(n, .002, dur), 3200))


@sfx('hit_flesh', 5, -7, **H)
def _(r, i): return mix((thump(r.uniform(170, 210), 62, .15, .02, .001), 1), (crunch(r, .14), .7), (strike('chitin', r, 1.3, hard=.5, click=.8), .4), (strike('wood', r, 1.6, hard=.25, click=.3), .3), (cloth(r, .16, lo=300, hi=2200), .16, .02))


@sfx('hit_crit', 3, -4.5, **H)
def _(r, i): return mix((boom(r, 60, .34), 1), (crunch(r, .2), .8), (strike('stone', r, 1.4, hard=.7, click=1), .55), (*ring(r, 1.1, .2, .6), 0), (strike('chitin', r, 1.6, hard=.7, click=1), .5, .012), (unit(whoosh(r, .3, [(0, 1600), (.3, 400)], .8, [(0, 1), (.3, 0)])), .3))


@sfx('hit_stone', 4, -8, **H)
def _(r, i): return mix((strike('stone', r, 1.2, hard=.7, click=1), .9), (strike('steel', r, 1.2, .4, .7, .5), .3), (thump(180, 90, .09, .015, .001), .6), (grit(r, .28, 14, .8), .32, .015))


@sfx('clang', 3, -10, **{**H, 'prio': 1})
def _(r, i): return mix((strike('steel', r, 1.4, .6, .7, .8), .6), (strike('stone', r, 1.0, hard=.7, click=1), .6), (strike('iron', r, .9, .4, .5, .4), .3), (grit(r, .22, 8, .8), .2, .02))


@sfx('arrow_wall', 2, -10, **{**H, 'prio': 1})
def _(r, i):
    n = ns(.36); q = np.sin(TAU * np.cumsum(curve([(0, 68), (.36, 52)], n)) / SR) * ad(n, .002, .34); return mix((strike('wood', r, .8, hard=.7, click=1), .9), (strike('stone', r, .7, hard=.7, click=.8), .5), (np.tanh(3 * q) * .5, .25), (grit(r, .2, 7, .7), .18, .03))


@sfx('knife_wall', 2, -11, **{**H, 'prio': 1})
def _(r, i): return mix((strike('steel', r, .8, .6, .8, .9), .7), (strike('stone', r, .6, hard=.8, click=1), .5), (strike('steel', r, .7, .3, .6, .6), .3, r.uniform(.07, .12)))


@sfx('bolt_wall', 2, -11, **{**H, 'prio': 1})
def _(r, i): return mix((shatter(r, .5, 16, (.25, .8)), .6), (thump(190, 85, .12, .02), .6), (crackle(r, .3, 26, [(0, 1), (.3, 0)]), .3), (unit(whoosh(r, .3, [(0, 2600), (.3, 700)], .8, [(0, 1), (.3, 0)])), .4))


@sfx('ember_wall', 1, -8, **{**H, 'prio': 1})
def _(r, i): return mix((boom(r, 64, .4), .9), (fire(r, .8, [(0, 0), (.02, 1), (.8, 0)]), .7), (crackle(r, .7, 30, [(0, 1), (.7, .05)]), .35))


@sfx('shard_wall', 3, -12, **{**H, 'prio': 0})
def _(r, i): return mix((strike('crystal', r, .7, .5, .8, 1), .5), (shatter(r, .4, 12, (.25, .7)), .5), (strike('stone', r, .5, hard=.8, click=1), .4))


# ---------------------------------------------------------------- guards
G = dict(sheet='combat', ref=3, far=26, prio=1, cd=0.12)


@sfx('guard_parry', 2, -14, **G)
def _(r, i): return mix((*ring(r, 1.2, .5, .4), .03), (cloth(r, .18), .3), (leather(r, .2, 70), .25), (unit(whoosh(r, .16, [(0, 700), (.16, 1800)], .6, [(0, 0), (.1, 1), (.16, 0)])), .3))


@sfx('guard_veil', 2, -14, **G)
def _(r, i): return mix((unit(whoosh(r, .7, [(0, 2400), (.7, 240)], .7, [(0, 0), (.12, 1), (.7, 0)])), .8), (breath(r, .6, [([(0, 1800), (.6, 600)], 400, 1), ([(0, 3400), (.6, 1500)], 600, .5)], [(0, 0), (.15, 1), (.6, 0)]), .12), (thump(110, 45, .5, .15, .05), .5))


@sfx('guard_shield', 2, -11, **G)
def _(r, i): return mix((strike('wood', r, 2.4, hard=.35, click=.4), .8), (strike('iron', r, 2.0, .5, .35, .4), .28), (thump(105, 62, .16), .7), (leather(r, .24, 40), .3, .02))


@sfx('guard_barrier', 2, -13, **G)
def _(r, i): return mix((shimmer(r, .8, [hz('D4'), hz('A4'), hz('D5'), hz('F5')], [(0, 0), (.12, 1), (.8, 0)]), .7), (unit(whoosh(r, .4, [(0, 300), (.4, 1700)], .7, [(0, 0), (.15, 1), (.4, 0)])), .35), (strike('crystal', r, 1.5, .8, .4, .2), .16, .06))


@sfx('block_parry', 3, -6.5, **H)
def _(r, i): return mix((strike('steel', r, 1.7, .8, .7, .9), .7), (strike('iron', r, 1.2, .5, .5, .5), .35), (thump(150, 75, .12), .7), (scuff(r, .12, 2000, 8000), .12, .01))


@sfx('block_veil', 2, -8, **H)
def _(r, i): return mix((thump(130, 55, .2, .03), 1), (unit(whoosh(r, .4, [(0, 1500), (.4, 260)], .8, [(0, 0), (.02, 1), (.4, 0)])), .7), (cloth(r, .3, lo=400, hi=2600), .4))


@sfx('block_shield', 3, -5, **H)
def _(r, i): return mix((boom(r, 74, .3), 1), (strike('wood', r, 2.8, hard=.45, click=.7), .8), (strike('iron', r, 1.7, .8, .5, .7), .42), (strike('iron', r, .6, .2, .5, .3), .12, .04))


@sfx('block_barrier', 2, -7, **H)
def _(r, i): return mix((strike('crystal', r, 2.6, 1.0, .55, .7), .7), (thump(170, 70, .2, .03), .8), (shimmer(r, .7, [hz('D4'), hz('A4')], [(0, 0), (.01, 1), (.7, 0)]), .35), (crackle(r, .3, 18, [(0, 1), (.3, 0)]), .2))


@sfx('parry', 2, -4, **{**H, 'prio': 3})
def _(r, i): return mix((strike('steel', rng('parry'), 1.0, 1.3, .9, 1, vary=r), .8), (strike('steel', rng('parry2'), 1.5, 1.4, .7, .5, vary=r), .5), (strike('stone', r, .9, hard=.9, click=1), .5), (thump(190, 70, .16, .02), .9), (unit(whoosh(r, .4, [(0, 4200), (.4, 900)], .7, [(0, 1), (.4, 0)])), .22))


@sfx('guard_break', 1, -5, **{**H, 'prio': 3})
def _(r, i): return mix((boom(r, 55, .5), 1), (strike('wood', r, 2.2, hard=.7, click=1), .7), (strike('iron', r, 1.4, .8, .4, .6), .3, .03), (grit(r, .5, 26), .3, .04), (unit(whoosh(r, .6, [(0, 900), (.6, 120)], .8, [(0, .2), (.1, 1), (.6, 0)])), .4, .03))


@sfx('hero_hurt', 3, -8, sheet='combat', ref=5, far=30, prio=3, cd=.25)
def _(r, i):
    b = breath(r, .3, [([(0, 620), (.3, 420)], 200, 1), ([(0, 1350), (.3, 1000)], 320, .55), (2700, 600, .25)], [(0, 0), (.03, 1), (.12, .5), (.3, 0)]); return mix((thump(150, 58, .18, .025), 1), (crunch(r, .1), .35), (cloth(r, .24), .35, .01), (unit(b), .5, .03), (leather(r, .2, 60), .12, .05))


# ================================================================ party state
P = dict(sheet='world', ref=5, far=40, prio=3, cd=.3)


@sfx('downed', 1, -6, **P)
def _(r, i): return mix((boom(r, 50, .6), .8), (cloth(r, .5, flut=14), .5, .03), (strike('iron', r, .8, .4, .4, .4), .16, .16), (thump(100, 48, .22), .7, .2), (unit(whoosh(r, 1.2, [(0, 700), (1.2, 110)], .8, [(0, 0), (.2, 1), (1.2, 0)])), .4), (shimmer(r, 1.4, [hz('D3'), hz('Ab3')], [(0, 0), (.3, 1), (1.4, 0)]), .16))


@sfx('revive', 1, -8, **P)
def _(r, i): return mix((breath(r, .6, [([(0, 700), (.6, 1100)], 300, 1), ([(0, 1700), (.6, 2500)], 500, .6)], [(0, 0), (.45, 1), (.6, 0)]), .09), (shimmer(r, 1.6, [hz('D4'), hz('A4'), hz('D5')], [(0, 0), (.6, 1), (1.6, 0)]), .4, .1), (plucked(hz('D4'), 1.5), .3, .35), (plucked(hz('A4'), 1.4), .3, .5), (cloth(r, .5), .22, .3))


@sfx('drink', 1, -13, **{**P, 'prio': 1})
def _(r, i):
    g = [(unit(bubble(f, .1, .5)), .6, t) for f, t in ((260, .3), (300, .52), (280, .74))]; return mix((strike('wood', r, .35, hard=.6, click=.6), .5), (thump(420, 260, .04, .01), .4), *g, *[(crunch(r, .05), .12, t) for t in (.31, .53, .75)], (breath(r, .34, [(620, 260, 1), (1500, 420, .4)], [(0, 0), (.08, 1), (.34, 0)]), .05, .98), (unit(bubbles(r, .5, 9, 500, 1500)), .2, .35))


@sfx('splash_big', 2, -6, **P)
def _(r, i): return mix((unit(whoosh(r, 1.2, [(0, 500), (.06, 1500), (.4, 1000), (1.2, 500)], 1.0, [(0, 0), (.02, 1), (.2, .55), (1.2, 0)])), .9), (thump(110, 44, .3, .05), .9), (unit(bubbles(r, 1.3, 90, 220, 1900, [(0, 0), (.1, 1), (.5, .6), (1.3, 0)], long=1.5)), .6, .05), (unit(bubbles(r, .8, 34, 700, 3000)), .25, .5))


@sfx('fall', 1, -8, **P)
def _(r, i): return mix((unit(whoosh(r, 1.0, [(0, 900), (1.0, 170)], .8, [(0, 0), (.2, 1), (1.0, 0)])), .8), (cloth(r, .8, flut=30), .3), (lp(boom(r, 46, .7), 500), .6, .85), (lp(grit(r, .5, 20), 1500), .2, .92))


@sfx('lantern_on', 1, -15, **{**P, 'prio': 1})
def _(r, i): return mix((strike('iron', r, .5, .2, .6, .6), .4), (unit(grind(r, .14, 260, 'iron', .4, [(0, 0), (.05, 1), (.14, 0)], .5, .6)), .14, .02), (strike('iron', r, .7, .2, .5, .5), .3, .15), (fire(r, .4, [(0, 0), (.06, 1), (.4, 0)]), .5, .17))


@sfx('lantern_off', 1, -16, **{**P, 'prio': 1})
def _(r, i): return mix((unit(grind(r, .12, 240, 'iron', .4, [(0, 0), (.05, 1), (.12, 0)], .5, .6)), .14), (strike('iron', r, .8, .25, .5, .6), .45, .11), (unit(whoosh(r, .25, [(0, 700), (.25, 200)], .7, [(0, 0), (.04, 1), (.25, 0)])), .3, .12))


@sfx('command', 1, -15, **{**P, 'prio': 1, 'cd': .15})
def _(r, i): return mix(*[(mix((thump(900, 520, .03, .008, .001), .6), (strike('wood', r, .3, hard=.6, click=.5), .4)), 1, t) for t in (0, .13)], (cloth(r, .2), .15))


def lips(r, dur, f0, env):
    """Human whistle: almost a sine, with air riding on the pitch."""
    n = ns(dur); f = curve(f0, n, 'exp') * (1 + .0035 * wander(r, n, 14)); p = TAU * np.cumsum(f) / SR; m = np.interp(tt(n), tt(n)[::64], f[::64]); a = shape(r, n, lambda t, q: 1 / (1 + ((q - np.interp(t, tt(n), m)) / 260) ** 2) + .015, nf=512)
    return (np.sin(p) + .05 * np.sin(2 * p) + .16 * a / a.std()) * curve(env, n)


@sfx('whistle', 2, -10, **{**P, 'far': 60})
def _(r, i):
    a = lips(r, .3, [(0, 1350), (.07, 1760), (.3, 1740)], [(0, 0), (.05, 1), (.22, .9), (.3, 0)]); b = lips(r, .5, [(0, 1760), (.1, 2349), (.32, 2340), (.5, 1900)], [(0, 0), (.06, 1), (.34, .8), (.5, 0)])
    return mix((a, 1), (b, 1, .3)) if i == 0 else mix((lips(r, .7, [(0, 1568), (.16, 1568), (.3, 2349), (.55, 2330), (.7, 1760)], [(0, 0), (.05, .9), (.2, .6), (.32, 1), (.7, 0)]), 1))


@sfx('switch', 1, -14, sheet='world', prio=3, cd=.2, flat=True, vary=(.02, .5))
def _(r, i): return mix((unit(whoosh(r, .6, [(0, 260), (.24, 1500), (.6, 420)], .7, [(0, 0), (.22, 1), (.6, 0)])), .8), (thump(95, 55, .35, .06, .02), .6, .12), (shimmer(r, .8, [hz('D4'), hz('A4')], [(0, 0), (.22, 1), (.8, 0)]), .22), (breath(r, .4, [(700, 280, 1), (1700, 500, .4)], [(0, 0), (.22, 1), (.4, 0)]), .05))


@sfx('lock', 1, -17, sheet='ui', prio=1, cd=.1, flat=True, vary=(.01, 0))
def _(r, i): return mix((strike('steel', r, .5, .12, .5, .4), .4), (strike('wood', r, .4, hard=.6), .6), (strike('wood', r, .35, hard=.6), .4, .055))


@sfx('focus', 1, -14, **{**P, 'prio': 1})
def _(r, i): return mix((modal([hz('A5'), hz('A5') * 2.01, hz('E6')], [.7, .3, .4], [1, .2, .35], .8, r, .006), .5), (unit(whoosh(r, .4, [(0, 700), (.4, 2400)], .6, [(0, 0), (.2, 1), (.4, 0)])), .25))


@sfx('denied', 1, -14, sheet='ui', prio=1, cd=.2, poly=1, vary=(.02, .5), ref=6)
def _(r, i): return mix((strike('wood', r, 1.8, hard=.16, click=.2), .8), (strike('wood', r, 2.1, hard=.14, click=.2), .7, .1), (thump(110, 80, .08), .4), (thump(100, 72, .08), .4, .1))


@sfx('dialogue', 3, -17, sheet='ui', prio=1, cd=.08, poly=2, vary=(.04, 1), flat=True)
def _(r, i): return mix((strike('wood', r, .8, hard=.3, click=.3), .7), (cloth(r, .1, lo=1500, hi=5000, flut=60), .16, .01), (thump(260, 180, .04), .3))


# ================================================================ things found and made
@sfx('pickup', 3, -12, **{**P, 'prio': 1, 'cd': .06})
def _(r, i): return mix((cloth(r, .14, flut=40), .4), (strike('stone', r, .45, hard=.6, click=.6), .5, .02), (strike('iron', r, .35, .2, .6, .4), .16, .05), (strike('stone', r, .4, hard=.6, click=.6), .35, .085), (leather(r, .12, 90), .16, .1))


@sfx('pickup_rare', 1, -10, **{**P, 'prio': 2})
def _(r, i): return mix((cloth(r, .16), .22), (strike('crystal', r, 1.2, .9, .5, .4), .3, .03), (plucked(hz('D5'), 1.3), .4, .06), (plucked(hz('A5'), 1.2), .36, .17), (shimmer(r, 1.2, [hz('D5'), hz('E5')], [(0, 0), (.25, 1), (1.2, 0)]), .16, .1))


@sfx('paper', 2, -14, **{**P, 'prio': 1})
def _(r, i):
    n = ns(.55); x = hp(white(r, n), 1400, 1) * np.maximum(0, wander(r, n, 34)) ** 1.8 * curve([(0, 0), (.05, 1), (.2, .3), (.34, .9), (.55, 0)], n); return mix((unit(lp(x, 8200, 1)), .7), (cloth(r, .5, lo=300, hi=1400, flut=16), .25))


@sfx('runes', 1, -13, **{**P, 'prio': 1})
def _(r, i): return mix((shimmer(r, 1.9, [hz('D3'), hz('A3'), hz('E4')], [(0, 0), (.7, 1), (1.9, 0)]), .5), (breath(r, 1.6, [([(0, 700), (.5, 1200), (1, 800), (1.6, 1300)], 160, 1), ([(0, 2300), (.8, 1900), (1.6, 2600)], 260, .6)], [(0, 0), (.3, 1), (.5, .4), (.8, 1), (1.05, .4), (1.3, .8), (1.6, 0)]), .07, .1), (shatter(r, .9, 9, (.4, .9)), .12, .2))


@sfx('brew', 1, -11, **P)
def _(r, i): return mix((unit(bubbles(r, 1.5, 70, 260, 1100, [(0, 0), (.2, 1), (1.2, .8), (1.5, 0)], long=1.4)), .7), (strike('iron', r, 1.0, .5, .4, .5), .2, .05), (fire(r, 1.5, [(0, 0), (.3, 1), (1.5, 0)]), .3), (strike('wood', r, .3, hard=.7, click=.8), .5, 1.55), (thump(520, 300, .04, .01), .5, 1.55), (strike('crystal', r, 1.0, .4, .5, .4), .2, 1.72))


@sfx('forge', 1, -7, **{**P, 'ref': 6, 'far': 60})
def _(r, i):
    hit = lambda g: mix((strike('iron', rng('anvil'), 1.1, 1.0, .75, 1, vary=r), .7 * g), (strike('steel', rng('anvil2'), 1.6, 1.1, .6, .4, vary=r), .4 * g), (thump(170, 90, .08), .6 * g), (crackle(r, .2, 12, [(0, 1), (.2, 0)]), .12 * g, .01))
    n = ns(1.3); st = bp(white(r, n), 1800, 9000, 1) * (.6 + .4 * np.abs(wander(r, n, 22))) * curve([(0, 0), (.05, 1), (.5, .35), (1.3, 0)], n)
    return mix((hit(1), 1), (hit(.55), 1, .3), (hit(1), 1, .62), (hit(.8), 1, 1.2), (unit(st), .3, 1.95), (unit(bubbles(r, 1.0, 40, 300, 1500, [(0, 1), (1, 0)])), .28, 1.97))


@sfx('kindle', 1, -9, **{**P, 'far': 45})
def _(r, i): return mix((crackle(r, .3, 14), .3), (fire(r, 1.8, [(0, 0), (.22, 1), (.6, .5), (1.8, 0)]), .8, .12), (unit(whoosh(r, .8, [(0, 180), (.25, 700), (.8, 240)], .8, [(0, 0), (.2, 1), (.8, 0)])), .5, .1), (plucked(hz('D4'), 2.0), .32, .3), (plucked(hz('A4'), 2.0), .3, .42), (plucked(hz('E5'), 1.8), .24, .56), (shimmer(r, 2.2, [hz('D4'), hz('A4')], [(0, 0), (.7, 1), (2.2, 0)]), .2, .2))


@sfx('rest', 1, -12, **{**P, 'far': 30})
def _(r, i): return mix((cloth(r, .7, [(0, 0), (.2, 1), (.7, 0)], flut=10), .45), (leather(r, .5, 34), .2, .1), (breath(r, 1.1, [([(0, 700), (1.1, 480)], 240, 1), (1500, 420, .35)], [(0, 0), (.25, 1), (1.1, 0)]), .08, .5), (crackle(r, 2.2, 22), .2, .2), (plucked(hz('A3'), 2.2, .3), .32, .6), (plucked(hz('D4'), 2.2, .3), .3, .95))


# ================================================================ doors and machines
D = dict(sheet='world', ref=8, far=70, prio=2, cd=.15, vary=(.03, .5))


def clank(r, size=1.6, g=1.0): return mix((strike('iron', r, size, .8, .55, .8), .7 * g), (thump(140, 70, .12), .5 * g), (strike('iron', r, size * .5, .3, .5, .4), .22 * g, .02))


def chain(r, dur, rate, env=None):
    n = ns(dur); t, it = 0.0, []
    while t < dur - .1: it.append((t, strike('iron', r, r.uniform(.35, .7), .22, .6, .7), r.uniform(.3, 1))); t += r.uniform(.6, 1.4) / rate
    y = place(n, it); return unit(y * curve(env, n) if env else y)


@sfx('door_gate', 1, -5, **D)
def _(r, i):
    d = 2.45; return mix((clank(r, 2.0), .8), (chain(r, d, 11, [(0, .3), (.3, 1), (d, .7)]), .36, .1), (unit(grind(r, d, 34, 'iron', 3.2, [(0, 0), (.15, 1), (d * .5, .7), (d, .5)], .55, .35)), .42, .08), (unit(grind(r, d, 14, 'wood', 2.6, [(0, 0), (.3, 1), (d, .3)], .4, .4)), .3, .05), (clank(r, 2.8), .95, d + .02), (boom(r, 62, .5), .6, d + .02), (chain(r, .5, 14, [(0, 1), (.5, 0)]), .2, d + .1))


@sfx('door_door', 1, -7, **D)
def _(r, i): return mix((strike('wood', r, 2.2, hard=.4, click=.6), .8), (strike('iron', r, 1.0, .4, .5, .5), .25, .04), (unit(creak(r, 1.15, [(0, 34), (.4, 58), (.8, 47), (1.15, 90)], 2.0)), .55, .22), (unit(creak(r, 1.0, [(0, 210), (.5, 260), (1.0, 170)], .6, kind='iron')), .1, .3), (strike('wood', r, 3.0, hard=.3, click=.4), .6, 1.36), (thump(110, 60, .16), .5, 1.36))


@sfx('door_stone', 1, -4, **D)
def _(r, i):
    d = 3.5; return mix((boom(r, 50, .6), .7), (strike('stone', r, 3.2, hard=.5, click=.8), .5), (unit(grind(r, d, 22, 'stone', 4.5, [(0, 0), (.25, 1), (d * .6, .8), (d, .3)], .6, .3)), .75, .05), (unit(grind(r, d, 60, 'stone', 1.6, [(0, 0), (.4, .8), (d, .2)], .7, .55)), .24, .05), (unit(rubble(r, d, 90, 'stone', (.2, .9), None, .6)), .22, .1), (boom(r, 44, .8), 1, d), (strike('stone', r, 4.0, hard=.45, click=.8), .6, d), (grit(r, .7, 30), .22, d + .05))


@sfx('door_stone_big', 1, -2, **{**D, 'ref': 14, 'far': 110, 'prio': 3})
def _(r, i):
    d = 6.3; h = shimmer(r, d + 1, [hz('D2') * 2, hz('A3'), hz('D4')], [(0, 0), (2.5, .7), (5.5, 1), (d + 1, 0)])
    return mix((boom(r, 38, 1.1), 1), (strike('stone', r, 6, hard=.5, click=.9), .6), (unit(grind(r, d, 15, 'stone', 7.5, [(0, 0), (.5, 1), (d * .7, .9), (d, .3)], .55, .28)), .9, .1), (unit(grind(r, d, 42, 'stone', 2.4, [(0, 0), (.8, .8), (d, .2)], .7, .5)), .25, .2), (unit(grind(r, d, 9, 'bronze', 4.5, [(0, 0), (1.5, 1), (d, .4)], .3, .3, .5)), .2, .3), (unit(rubble(r, d, 170, 'stone', (.25, 1.8), None, .5)), .28, .1), (h, .22), (boom(r, 34, 1.4), 1, d), (strike('stone', r, 7, hard=.4, click=.8), .6, d))


@sfx('winch', 1, -8, **D)
def _(r, i):
    it = []; t = .05; k = 0
    while t < 1.55: it.append((strike('iron', r, .8 if k % 2 else .95, .25, .6, .9), r.uniform(.45, .7), t)); t += r.uniform(.1, .13); k += 1
    return mix(*it, (unit(creak(r, 1.6, [(0, 24), (.8, 38), (1.6, 28)], 2.0)), .45), (chain(r, 1.6, 8), .2), (clank(r, 1.8), .6, 1.62))


@sfx('lever', 2, -8, **D)
def _(r, i): return mix((strike('iron', r, 1.0, .3, .5, .6), .4), (unit(creak(r, .5, [(0, 60), (.5, 130)], 1.2, kind='iron')), .2, .05), (unit(creak(r, .5, [(0, 40), (.5, 80)], 1.8)), .35, .04), *[(strike('iron', r, .7, .2, .6, .8), .3, t) for t in (.18, .27, .35)], (clank(r, 2.2), .95, .5), (strike('wood', r, 2.4, hard=.35, click=.5), .5, .5))


@sfx('stuck', 2, -10, **D)
def _(r, i): return mix((clank(r, 1.9), .7), (unit(creak(r, .4, [(0, 38), (.2, 62), (.4, 30)], 2.2)), .6, .06), (clank(r, 2.1, .7), .6, .42), (chain(r, .4, 15, [(0, 1), (.4, 0)]), .2, .44))


@sfx('dig', 2, -10, **{**D, 'far': 30, 'ref': 4})
def _(r, i):
    it = [(mix((grit(r, .22, 30, .5), .7), (scuff(r, .16, 500, 2600), .6), (thump(130, 80, .07), .35)), r.uniform(.6, 1), t + r.uniform(-.015, .015)) for t in np.arange(.02, 1.0, .135)]; return mix(*it)


@sfx('dig_done', 1, -7, **{**D, 'far': 40, 'ref': 5})
def _(r, i): return mix((boom(r, 60, .45), .7), (unit(rubble(r, 1.2, 110, 'stone', (.25, 1.7), [(0, .7), (.1, 1), (.4, .5), (1.2, .02)], .5)), .9), (unit(whoosh(r, .7, [(0, 900), (.7, 280)], .9, [(0, 0), (.04, 1), (.7, 0)])), .4), (thump(120, 60, .15), .5, .22))


@sfx('lift_start', 1, -5, **{**D, 'far': 80})
def _(r, i): return mix((clank(r, 2.8), .9), (boom(r, 56, .5), .6), (unit(creak(r, 2.0, [(0, 18), (1, 34), (2, 46)], 3.0)), .6, .15), (chain(r, 2.0, 9, [(0, .2), (.8, 1), (2, .3)]), .3, .2), (unit(grind(r, 2.2, 26, 'bronze', 2.8, [(0, 0), (1.2, 1), (2.2, 0)], .4, .4, .4)), .34, .2), (clank(r, 2.0), .4, .55))


@sfx('lift_stop', 1, -5, **{**D, 'far': 80})
def _(r, i): return mix((unit(grind(r, .7, 60, 'iron', 2.4, [(0, .6), (.4, 1), (.7, 0)], .5, .45)), .5), (unit(creak(r, .7, [(0, 60), (.7, 22)], 2.8)), .4), (clank(r, 3.0), 1, .62), (boom(r, 54, .6), .8, .62), (chain(r, .8, 12, [(0, 1), (.8, 0)]), .28, .66), (unit(creak(r, .7, [(0, 28), (.7, 14)], 3.0)), .3, .8))


@sfx('machine_start', 1, -5, **{**D, 'ref': 12, 'far': 80, 'prio': 3})
def _(r, i):
    d = 6.4; tk = []; t = .7; g = .42
    while t < 5.6: tk.append((strike('bronze', r, r.uniform(1.0, 1.4), .5, .6, .7), .25 + .05 * t, t)); t += g; g = max(.085, g * .9)
    chord = [(shimmer(r, d - t0, [hz(q)], [(0, 0), (1.6, 1), (d - t0, 0)]), .2, t0) for q, t0 in (('D3', .8), ('A3', 1.7), ('D4', 2.6), ('E4', 3.4), ('A4', 4.0))]
    return mix((clank(r, 2.4), .7), (boom(r, 50, .8), .7), (unit(grind(r, d - .3, 12, 'bronze', 4.0, [(0, 0), (2, .6), (4.8, 1), (d - .3, 0)], .3, .35, .5)), .4, .2), (unit(grind(r, d - 1, 28, 'stone', 4, [(0, 0), (1, 1), (d - 1, 0)], .6, .3)), .3, .2), *tk, *chord, (boom(r, 46, 1.2), .8, 5.0), (strike('bronze', r, 3.4, 1.5, .5, .3), .5, 5.0))


@sfx('conduit_fire', 1, -3, **{**D, 'ref': 12, 'far': 90, 'prio': 3})
def _(r, i): return mix((strike('bronze', r, 2.2, 2.0, .6, .8), .6), (boom(r, 48, .9), .9, .05), (shimmer(r, 2.0, [hz('D4'), hz('A4'), hz('D5'), hz('A5')], [(0, 0), (.08, 1), (1.4, .7), (2.0, 0)], .01), .5, .05), (unit(whoosh(r, 1.7, [(0, 600), (.15, 2400), (1.7, 900)], .7, [(0, 0), (.08, 1), (1.7, 0)])), .4), (shatter(r, .8, 16), .16, .05))


@sfx('conduit_hum', 1, -10, **D)
def _(r, i): return mix((shimmer(r, 1.7, [hz('D3'), hz('A3'), hz('D4')], [(0, 0), (.7, 1), (1.7, 0)]), .7), (unit(grind(r, 1.4, 20, 'bronze', 2.4, [(0, 0), (.6, 1), (1.4, 0)], .3, .3, .5)), .25))


@sfx('seal_open', 1, -2, **{**D, 'ref': 16, 'far': 120, 'prio': 3})
def _(r, i):
    d = 9.0; pet = [(mix((boom(r, 42 + 3 * k, .7), .7), (strike('stone', r, 4.5, hard=.4, click=.6), .4)), .75, t) for k, t in enumerate((.1, 1.0, 1.8, 2.5, 3.1, 3.6))]
    ch = [(shimmer(r, d - t0, [hz(q)], [(0, 0), (2.2, 1), (d - t0 - 2, .8), (d - t0, 0)]), .17, t0) for q, t0 in (('D3', 1.5), ('A3', 2.2), ('D4', 3.0), ('E4', 3.6), ('F#4', 4.2), ('A4', 4.8), ('D5', 5.4))]
    return mix(*pet, (unit(grind(r, 4.6, 16, 'stone', 6.5, [(0, 0), (.4, 1), (3.4, .8), (4.6, 0)], .55, .28)), .7), (unit(rubble(r, 4.5, 110, 'stone', (.2, 1.2), None, .5)), .2), *ch, (unit(whoosh(r, 6, [(0, 130), (2.5, 420), (6, 220)], .9, [(0, 0), (2.5, 1), (6, 0)])), .55, 2.9), (shatter(r, 4, 26, (.3, .9), [(0, 0), (1, 1), (4, 0)]), .08, 3.6))


# ================================================================ interface: wood, stone, leather, a little string
U = dict(sheet='ui', prio=3, cd=.03, poly=2, vary=(.015, .5), flat=True, send=.3)


@sfx('ui_move', 3, -21, **U)
def _(r, i): return mix((strike('wood', rng('uiw'), .55, hard=.45, click=.35, vary=r), .8), (thump(320, 240, .03), .3))


@sfx('ui_confirm', 1, -15, **U)
def _(r, i): return mix((strike('wood', r, .9, hard=.45, click=.5), .8), (strike('stone', r, .7, hard=.5, click=.5), .35, .035), (plucked(hz('D4'), .8, .4), .4, .03), (plucked(hz('A4'), .8, .4), .32, .085))


@sfx('ui_back', 1, -17, **U)
def _(r, i): return mix((strike('wood', r, 1.3, hard=.3, click=.3), .8), (plucked(hz('D3'), .6, .3), .35, .02), (cloth(r, .14), .12))


@sfx('ui_tab', 1, -18, **U)
def _(r, i): return mix((unit(hp(white(r, ns(.22)), 1500, 1) * np.maximum(0, wander(r, ns(.22), 40)) ** 1.6 * curve([(0, 0), (.06, 1), (.22, 0)], ns(.22))), .5), (strike('wood', r, .6, hard=.4), .4, .12))


@sfx('ui_open', 1, -15, **U)
def _(r, i): return mix((leather(r, .3, 46), .5), (cloth(r, .34, [(0, 0), (.14, 1), (.34, 0)], flut=20), .4), (strike('wood', r, 1.7, hard=.25, click=.3), .5, .2), (thump(130, 85, .1), .4, .2))


@sfx('ui_close', 1, -15, **U)
def _(r, i): return mix((cloth(r, .2, flut=26), .35), (strike('wood', r, 1.9, hard=.3, click=.4), .7, .1), (thump(120, 74, .12), .6, .1), (leather(r, .14, 60), .16, .12))


@sfx('ui_error', 1, -15, **U)
def _(r, i): return mix((strike('wood', r, 2.0, hard=.14, click=.2), .8), (strike('wood', r, 2.4, hard=.12, click=.2), .8, .11), (thump(105, 74, .1), .4), (thump(94, 66, .1), .4, .11))


@sfx('ui_begin', 1, -6, **{**U, 'send': .8})
def _(r, i):
    s = lambda q, t, g: (plucked(hz(q), 2.6, .35), g, t); return mix((boom(r, 58, 1.0), .9), (strike('wood', r, 3.2, hard=.2, click=.3), .4), s('D3', .0, .5), s('A3', .07, .42), s('D4', .14, .38), s('A4', .22, .3), (unit(whoosh(r, 1.8, [(0, 140), (.7, 420), (1.8, 160)], .8, [(0, 0), (.6, 1), (1.8, 0)])), .3), (shimmer(r, 2.6, [hz('D3'), hz('A3')], [(0, 0), (.8, 1), (2.6, 0)]), .18))


# ================================================================ the pilgrims' stones, and the echoes in them
T = dict(sheet='stones', ref=6, far=34, prio=3, cd=.1)


def soft(note, dur, g=1.0, at=0.0, bright=.22): return (lp(plucked(hz(note), dur, bright), 3600), g, at)


@sfx('stone_wake', 1, -11, **{**T, 'far': 45})
def _(r, i): return mix((shimmer(r, 2.3, [hz('D3'), hz('A3'), hz('D4'), hz('F#4')], [(0, 0), (.7, 1), (2.3, 0)], breathy=.015), .6), (thump(84, 46, .4, .05, .02), .5), soft('D3', 2.2, .5, .05), soft('A3', 2.0, .4, .22), soft('D4', 1.9, .36, .42))


@sfx('lesson_step', 1, -13, **T)
def _(r, i): return mix(soft('A4', 1.2, .6), soft('D5', 1.4, .55, .11), (shimmer(r, .9, [hz('D4'), hz('A4')], [(0, 0), (.15, 1), (.9, 0)], breathy=.01), .18))


@sfx('lesson_done', 1, -9, **T)
def _(r, i): return mix(*[soft(n, 2.4, .6 - .04 * k, k * .13) for k, n in enumerate(('D4', 'F#4', 'A4', 'D5', 'F#5'))], soft('D3', 2.8, .55, .02), (shimmer(r, 2.6, [hz('D4'), hz('A4'), hz('D5')], [(0, 0), (.8, 1), (2.6, 0)], breathy=.012), .34, .2))


@sfx('echo_rise', 1, -16, **{**T, 'prio': 2})
def _(r, i): return mix((shimmer(r, 1.0, [hz('A3'), hz('D4'), hz('E4')], [(0, 0), (.75, 1), (1.0, 0)], breathy=.02), .7), (unit(whoosh(r, .9, [(0, 170), (.9, 560)], .8, [(0, 0), (.7, 1), (.9, 0)])), .22))


@sfx('echo_fade', 1, -16, **{**T, 'prio': 2})
def _(r, i): return mix((shimmer(r, 1.1, [hz('E4'), hz('A3'), hz('D4')], [(0, 0), (.06, 1), (1.1, 0)], breathy=.02), .7), (unit(whoosh(r, .9, [(0, 620), (.9, 160)], .8, [(0, 0), (.08, 1), (.9, 0)])), .24), soft('D4', .9, .3))


@sfx('echo_touch', 1, -12, **{**T, 'prio': 2})
def _(r, i): return mix((thump(150, 70, .16, .03, .006), .7), (shimmer(r, .6, [hz('D4'), hz('G4')], [(0, 0), (.03, 1), (.6, 0)], breathy=.02), .5), soft('D4', .6, .35))


@sfx('echo_hit', 3, -12, **{**T, 'prio': 2, 'cd': .04})
def _(r, i): return mix((thump(190, 88, .09, .02, .002), .8), soft(('D5', 'E5', 'A4')[i], .5, .5, .004, .3), (lp(strike('crystal', r, 1.5, .3, .35, .2), 4200), .22))
