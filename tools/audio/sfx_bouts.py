"""The second half of everyone's fighting: the other blows, and the ways out of them. All of it kept low and soft-edged; these come often."""
from bank import *
from sfx_life import CAT, BADGER, HOL, chitter, clicks, cackle, crunch_, fry, gate, glass, gruff, heft, rasp, squeal, syl, snarl
from sfx_world import ring

B = dict(sheet='bouts', ref=4, far=34, prio=2, cd=.08, poly=3, vary=(.05, 1.5))
swish = lambda r, d, lo, hi, w=.65: unit(whoosh(r, d, [(0, lo), (d * .42, hi), (d, lo * 1.2)], w, [(0, 0), (d * .4, 1), (d, 0)]))


# ---------------------------------------------------------------- the adventurers and their animals
@sfx('shield_punch', 2, -8, **B)
def _(r, i): return mix((swish(r, .22, 160, 620), .6), (strike('wood', r, 2.2, hard=.5, click=.6), .7, .09), (strike('iron', r, 1.8 + .2 * i, .5, .5, .5), .35, .09), (thump(118, 60, .16), .8, .09), (leather(r, .2, 44), .22))


@sfx('swing_staff', 3, -11, **B)
def _(r, i):
    d = r.uniform(.28, .34); return mix((swish(r, d, 240, 980, .55), 1), (swish(r, d, 520, 1900, .4), .22), (cloth(r, d), .14), (shimmer(r, .4, [hz('A5'), hz('D6')], [(0, 0), (.12, 1), (.4, 0)]), .10, .08))


@sfx('barrier_burst', 2, -7, **{**B, 'prio': 3, 'send': 1.3})
def _(r, i): return mix((boom(r, 62, .5), .8), (swish(r, .5, 180, 1200, .8), .7), (shimmer(r, .9, [hz('D4'), hz('A4'), hz('D5'), hz('A5')], [(0, 0), (.03, 1), (.9, 0)]), .75), (strike('crystal', r, 1.7, .8, .4, .3), .3, .01))


@sfx('barrel', 2, -7, **B)
def _(r, i): return mix((unit(throat(r, .46, [(0, 120), (.12, 185 + 12 * i), (.46, 100)], BADGER, .9, gate(.46, .1), .05, 80, .4, am=(30, .4), sub=.5, drive=1.4)), .9), (swish(r, .5, 160, 640, .8), .5), *[(thump(120, 66, .09), .45, .06 + .085 * j) for j in range(5)], (scuff(r, .4, 400, 2400), .2, .04))


@sfx('gust', 2, -7, **{**B, 'send': 1.2})
def _(r, i): return mix((swish(r, .62, 170, 900, .85), 1), (swish(r, .4, 260, 1300, .7), .5, .12), (cloth(r, .5, lo=500, hi=2800, flut=26), .35), (thump(92, 48, .2), .5, .05))


@sfx('foe_miss', 3, -14, **{**B, 'prio': 1})
def _(r, i): return mix((swish(r, .24, 320, 1500 + 160 * i, .6), 1), (cloth(r, .16), .18, .03))


# ---------------------------------------------------------------- what lives below
@sfx('skitter_spit', 2, -9, **B)
def _(r, i): return mix((unit(throat(r, .2, [(0, 210), (.06, 380), (.2, 160)], [(620, 260, 1), (1500, 420, .5)], .7, gate(.2, .05), .06, 90, .4, sub=.4)), .8), (swish(r, .3, 420, 1500), .5, .05), (shimmer(r, .45, [hz('F5'), hz('C6')], [(0, 0), (.05, 1), (.45, 0)]), .18, .05), (thump(210, 110, .08), .5, .02))


@sfx('skitter_hop', 3, -13, **{**B, 'prio': 1})
def _(r, i): return mix((clicks(r, [0, .012, .03]), .7), (swish(r, .24, 420, 1400), .5), (clicks(r, [.22, .24, .27, .29], (.7, 1.1)), .5))


@sfx('skitter_guard', 2, -11, **B)
def _(r, i): return mix((clicks(r, [0, .02, .05], (1.3, 1.8)), .9), (strike('chitin', r, 2.0, hard=.55, click=.6), .7, .03), (chitter(r, .3, 30, 14, size=1.2), .35, .06))


@sfx('stalker_pounce', 2, -7, **B)
def _(r, i): return mix((unit(throat(r, .5, [(0, 130), (.14, 230 + 20 * i), (.5, 120)], HOL, .6, gate(.5, .1), .07, 100, .6, sub=.7, drive=1.3)), .9), (swish(r, .5, 200, 1000, .8), .8), (thump(105, 52, .18), .7, .40))


@sfx('stalker_leap', 3, -11, **B)
def _(r, i): return mix((cloth(r, .34, lo=300, hi=2000, flut=18), .7), (swish(r, .34, 220, 820, .8), .8), (rasp(r, .26, k=.9), .35, .02), (thump(105, 58, .12), .4, .28))


@sfx('stalker_parry', 2, -9, **B)
def _(r, i): return mix((strike('chitin', r, 2.4, hard=.7, click=.8), .8), (strike('wood', r, 1.6, hard=.5, click=.5), .5, .01), (rasp(r, .24, k=1.1), .5, .03), (thump(150, 80, .1), .5))


@sfx('crawler_whirl', 2, -6.5, **B)
def _(r, i): return mix((heft(r, .8, 90, 420, 1.0), 1), (unit(grind(r, .7, 26, 'stone', 3.0, [(0, 0), (.3, 1), (.7, 0)], .55, .3)), .55), (glass(r, .7, 30, 2.6), .28, .05), (thump(88, 44, .22), .7, .62))


@sfx('crawler_tuck', 2, -9, **B)
def _(r, i): return mix((strike('stone', r, 3.0, hard=.35, click=.5), .8), (strike('stone', r, 2.4, hard=.4, click=.5), .6, .07), (thump(98, 50, .18), .8, .04), (glass(r, .5, 20, 2.4), .35, .08))


@sfx('goblin_swat', 2, -9, **B)
def _(r, i): return mix((swish(r, .26, 420, 1500), .8), (strike('wood', r, .9, hard=.5, click=.5), .4, .1), (syl(r, .2, 380 + 40 * i, 300, 'e', 'a', .07, .35, .05), .7))


@sfx('goblin_tumble', 3, -11, **B)
def _(r, i): return mix((syl(r, .16, 480 + 40 * i, 620, 'i', 'e', .06, .3, .05), .45), (cloth(r, .4, lo=350, hi=2200, flut=20), .7, .03), (thump(150, 80, .1), .6, .12), (leather(r, .2), .2, .1), (scuff(r, .16, 500, 2600), .3, .3), (thump(160, 90, .07), .5, .36))


@sfx('orc_jab', 2, -7, **{**B, 'far': 48})
def _(r, i): return mix((heft(r, .26, 190, 700), .7), (gruff(r, .24, 150 + 8 * i, 108, 'u', 'a', .07, .5, .06), .9), (strike('wood', r, 2.0, hard=.4, click=.4), .3, .1))


@sfx('warden_shove', 2, -4.5, **{**B, 'far': 70, 'ref': 8, 'prio': 3, 'send': 1.2})
def _(r, i): return mix((heft(r, .7, 70, 300, 1.0), 1), (boom(r, 44, .8), .9, .26), (unit(grind(r, .6, 22, 'stone', 3.6, [(0, 0), (.2, 1), (.6, 0)], .55, .3)), .5), (strike('iron', r, 3.0, 1.0, .4, .5), .25, .27))


@sfx('warden_break', 2, -2, **{**B, 'far': 90, 'ref': 10, 'prio': 3, 'send': 1.3, 'cut': 24})
def _(r, i):
    # a slab lets go with a dull crack, slides, and lands in pieces
    return mix((strike('stone', r, 6.5, hard=.6, click=.9), .8), (unit(grind(r, .7, 24, 'stone', 5, [(0, 1), (.35, .7), (.7, 0)], .5, .3)), .55, .04), (boom(r, 37, 1.2), .95, .42), (strike('stone', r, 8, hard=.45, click=.7), .8, .43), (unit(rubble(r, 1.7, 70, 'stone', (.4, 3.2), [(0, .9), (.2, .7), (.8, .3), (1.7, .02)], .45)), .6, .45), (strike('crystal', r, 2.6, 1.0, .5, .6), .16, .5))


@sfx('spit_wall', 2, -13, **{**B, 'prio': 1})
def _(r, i): return mix((thump(240, 110, .09), .7), (unit(rubble(r, .22, 9, 'chitin', (.3, .7), [(0, 1), (.22, .1)], .4)), .25, .01), (shimmer(r, .3, [hz('F5')], [(0, 0), (.02, 1), (.3, 0)]), .14))
