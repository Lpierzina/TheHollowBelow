"""Plundered weapons: how they come loose, strike the floor and are taken up, and what each of them does. The ones that come with every blow are kept low and round."""
from bank import *
from sfx_life import gate
from sfx_world import ring

W = dict(sheet='spoils', ref=4.5, far=38, prio=3, cd=.1, poly=2, vary=(.03, 1))
draw = lambda r, d, lo, hi, w=.6: unit(whoosh(r, d, [(0, lo), (d * .4, hi), (d, lo)], w, [(0, 0), (d * .35, 1), (d, 0)]))


@sfx('spoil_loose', 1, -9, **W)
def _(r, i): return mix((leather(r, .28, 40), .5), (strike('iron', r, .5, .3, .6, .6), .35, .05), (strike('iron', r, .4, .3, .6, .6), .25, .12), (draw(r, .62, 190, 760), .8, .12), (strike('steel', r, 1.5, 1.1, .4, .25), .3, .14))


@sfx('spoil_land', 1, -5, **W)
def _(r, i): return mix((thump(140, 48, .22), 1), (strike('stone', r, 1.5, hard=.6, click=.5), .6), (strike('steel', r, 2.0, 1.9, .6, .4), .55, .004), (rubble(r, .5, 10, 'stone', (.25, .6), [(0, 1), (.5, 0)]), .25, .04), (shimmer(r, 1.9, [hz('D3'), hz('A3'), hz('D4')], [(0, 0), (.25, 1), (1.9, 0)]), .4, .1))


@sfx('spoil_take', 1, -6, **{**W, 'flat': True})
def _(r, i): return mix((leather(r, .22, 60), .4), (draw(r, .7, 260, 1300), .55, .05), (strike('steel', r, 1.7, 2.0, .4, .2), .45, .12), (boom(r, 52, .6), .6, .1), *[(plucked(hz(q), 2.2, .35), .36, .18 + k * .09) for k, q in enumerate(('D3', 'A3', 'D4', 'F4', 'A4'))], (shimmer(r, 2.2, [hz('D4'), hz('A4')], [(0, 0), (.4, 1), (2.2, 0)]), .28, .15))


@sfx('spoil_drink', 2, -13, **{**W, 'prio': 1, 'cd': .3, 'poly': 1})
def _(r, i): return mix((thump(96, 62, .20), .8), (thump(88, 58, .22), .6, .17), (shimmer(r, .55, [hz('D4'), hz('F4')], [(0, 0), (.14, 1), (.55, 0)]), .28, .03))


@sfx('spoil_fire', 2, -8, **{**W, 'prio': 2, 'cd': .2})
def _(r, i): return mix((unit(whoosh(r, .7, [(0, 150), (.16, 620), (.7, 210)], .85, [(0, 0), (.1, 1), (.7, 0)])), .9), (unit(lp(fire(r, 1.6, [(0, 0), (.12, 1), (.7, .6), (1.6, 0)]), 3800, 2)), .55, .04), (thump(104, 52, .18), .6))


@sfx('spoil_arc', 3, -6, **{**W, 'cd': .15, 'send': 1.3})
def _(r, i):
    n = ns(.46); t = np.arange(n) / SR; f = 78 + 9 * i; buzz = np.sign(np.sin(2 * np.pi * f * t + 1.6 * wander(r, n, 40))) * np.abs(wander(r, n, 55)) ** .7 * curve([(0, 1), (.10, .55), (.16, .9), (.30, .25), (.46, 0)], n)
    return mix((unit(lp(hp(buzz, 130, 1), 3400, 2)), .55), (strike('crystal', r, .9, .5, .7, .6), .25), (boom(r, 58, .45), .9, .01), (thump(190, 60, .12), .7), (shimmer(r, .9, [hz('A4'), hz('E5')], [(0, 0), (.02, 1), (.9, 0)]), .22, .03))
