"""
The score. One idea runs through all of it.

Theme A (the adventurer) climbs a fifth and turns back. Theme B (the companion) answers from above, falling where A rises.
Both are written over the same eight bars, so they can be played one after the other or at once: neither is whole alone.
The Warden remembers only the opening of A, and gets it wrong: its fifth has sagged from A to A flat.
Everything sits in D dorian (the village in C, the same notes with the lamps lit), so layers can overlap freely.
"""
from instruments import *

A = 'D4:1 A4:2 | G4:.5 A4:.5 F4:2 | G4:1 B4:2 | A4:.5 B4:.5 G4:2 | A4:1 C5:2 | A4:.5 G4:.5 E4:2 | F4:1 E4:1 C4:1 | D4:3'
B = 'F5:2 E5:.5 D5:.5 | D5:1.5 C5:.5 A4:1 | D5:1.5 E5:.5 D5:1 | D5:1 B4:1 D5:1 | F5:2 G5:1 | E5:1.5 D5:.5 C5:1 | A4:1 C5:1 E5:1 | D5:3'
A4 = 'D4:1 A4:3 | G4:1 A4:1 F4:2 | G4:1 B4:3 | A4:1 B4:1 G4:2 | A4:1 C5:3 | A4:1 G4:1 E4:2 | F4:1 E4:1 C4:2 | D4:4'  # the call, squared off to four beats
HARP = ['D3 A3 D4 F4 D4 A3', 'F3 A3 D4 F4 A4 D4', 'B2 G3 B3 D4 G4 D4', 'G2 D3 G3 B3 D4 B3', 'F2 C3 F3 A3 C4 A3', 'E3 G3 C4 E4 G4 C4', 'A2 E3 A3 C4 E4 C4', 'D3 A3 D4 F4 A4 D4']
PAD = ['A3 D4 F4', 'A3 D4 F4', 'G3 B3 D4', 'G3 B3 D4', 'A3 C4 F4', 'G3 C4 E4', 'A3 C4 E4', 'A3 D4 F4']
ROOT = ['D2', 'D2', 'G2', 'G2', 'F2', 'C2', 'A2', 'D2']
TRACKS, STINGS = {}, {}


def track(id, mix=-12.0, **kw):
    """mix: in-game dB. loop=True tiles exactly; otherwise the piece ends and the engine leaves a silence after it."""
    def deco(fn): TRACKS[id] = dict(fn=fn, mix=mix, **kw); return fn
    return deco
def sting(id, mix=-9.0): return lambda fn: STINGS.__setitem__(id, dict(fn=fn, mix=mix)) or fn


TRIM = {
    'menu': dict(harp=-5, whistle=4, cb=3, drum=6), 'village': dict(harp=-6, whistle=5, low=-3, cb=3, vla=1, drum=5), 'mine_a': dict(low=-3, cb=5, vc=6, whistle=7, drum=5, bowed=5), 'mine_b': dict(harp=-3, vla=4, choir=4, cb=6, drum=5, bowed=5),
    'wonder': dict(harp=-5, choir=3, whistle=7, cb=5, bowed=3), 'chasm': dict(harp=-7, whistle=5, vln=2), 'water': dict(low=-3, whistle=6, drum=7, vc=1, brass=1), 'workshop': dict(vla=4, low=-3, drum=12, cb=5, choir=3, bow=3, bowed=4),
    'combat_a': dict(drum=2, cb=-4, vc=2), 'combat_b': dict(drum=3), 'boss_1': dict(drum=4, brass=-2), 'boss_2': dict(drum=5), 'boss_3': dict(drum=3), 'seal': dict(harp=-6, whistle=6, vln=3, drum=3), 'origin': dict(harp=-5),
    'quest': dict(harp=-5, whistle=5, vla=3), 'level': dict(harp=-6, whistle=4), 'victory': dict(harp=-7), 'complete': dict(harp=-6, whistle=5), 'secret': dict(harp=-4),
}


def up(note, k): return midi(note) + k
def shift(ph, k): return [(t, l, up(p, k), o) for t, l, p, o in ph]
def arc(ph, lo, hi, peak=.6):
    """Phrase dynamics: swell toward `peak` of the phrase, relax after; first note of each leap slightly under."""
    a = ph[0][0]; T = ph[-1][0] + ph[-1][1] - a; return [lo + (hi - lo) * np.exp(-(((t - a) / T - peak) / .38) ** 2) for t, *_ in ph]
def sing(d, ph, lo=.7, hi=1.0, vel=.6, g=-7, send=.4, at=0.0, orn=(), **kw):
    v = arc(ph, lo, hi); d.whistle([(t, l * .985, p, v[i], o or ('c' if i in orn else '')) for i, (t, l, p, o) in enumerate(ph)], vel, g, send, at, **kw)
def strings(d, ph, kind, lo, hi, g=-9, send=.35, at=0.0, a=.16, **kw):
    v = arc(ph, lo, hi)
    for i, (t, l, p, o) in enumerate(ph): d.play(bow, t, p, l * 1.03, v[i], g, send, kind=kind, at=at, a=min(a, l * .5), rel=.32, **kw)
def horns(d, ph, lo, hi, g=-12, send=.4, at=0.0, **kw):
    v = arc(ph, lo, hi)
    for i, (t, l, p, o) in enumerate(ph): d.play(brass, t, p, l * .97, v[i], g, send, at=at, **kw)
def harp(d, t, notes, step, vel, g=0.0, send=.35, kind='harp', jit=.011, skip=(), at=-.2, wide=.25):
    r = d._r('hp')
    for i, q in enumerate(notes.split()):
        if q == '-' or i in skip: continue
        v = vel * (1.12 if i == 0 else .82 if i % 2 else .94) * r.uniform(.88, 1.08); d.play(pluck, t + i * step + r.normal(0, jit), q, None, v, g, send, kind=kind, at=at + wide * np.sin(i * 1.3))


# ================================================================ title: call, answer, both
@track('menu', -13, loop=True)
def _():
    b, q = 2.5, 2.5 / 3; d = Desk(30 * b, 'hall')
    for i, l in enumerate((2, 4, 4)): d.play(bow, (0, 2, 6)[i] * b, 'D2', l * b, .3, -13, .3, kind='cb', a=1.8, rel=1.6, desks=2)
    d.play(bow, 0, 'A2', 2.4 * b, .26, -15, .35, kind='vc', a=2.4, rel=1.5); d.play(bowed, .4, 'A4', 1.8 * b, .3, -17, .5, a=2, rel=2)
    for i in range(2): harp(d, i * b, [HARP[0], 'D3 A3 E4 F4 E4 A3'][i], q / 2, .42 + .04 * i, 2)
    # A: alone, over the harp
    t = 2 * b; sing(d, parse(A, q, t), .62, .95, .6, -8, .5, .05, orn=(2, 7))
    for i in range(8): harp(d, t + i * b, HARP[i], q / 2, .5, 2)
    for i in range(8): d.chord(bow, t + i * b, PAD[i], b * 1.04, .2, -17, .4, kind='vla', a=.7, rel=.8, desks=3)
    # B: the answer, an octave down in the violas, voices behind
    t = 10 * b; strings(d, shift(parse(B, q, t), -12), 'vla', .42, .68, -6, .4, .12, desks=5)
    for i in range(8):
        d.play(bow, t + i * b, ROOT[i], b * 1.02, .4, -12, .25, kind='cb', a=.3, rel=.5, desks=2); harp(d, t + i * b, HARP[i], q / 2, .42, 1, skip=(1, 3) if i % 2 else (3, 5)); d.chord(choir, t + i * b, PAD[i], b * 1.05, .34, -16, .5, vowel='oo', a=.6, rel=.9)
    # both at once
    t = 18 * b; sing(d, parse(B, q, t), .7, 1.0, .62, -9, .5, .15, orn=(4, 12)); ph = parse(A, q, t); strings(d, ph, 'vla', .5, .8, -7, .4, -.15, desks=5); strings(d, shift(ph, -12), 'vc', .5, .82, -7.5, .35, -.1, desks=4)
    for i in range(8):
        s = 1 + .12 * np.sin(np.pi * i / 7); d.play(bow, t + i * b, ROOT[i], b * 1.02, .52 * s, -10, .25, kind='cb', a=.2, rel=.5, desks=2); harp(d, t + i * b, HARP[i], q / 2, .55 * s, 2); d.chord(choir, t + i * b, PAD[i], b * 1.05, .46 * s, -13.5, .5, vowel='oo', to='ah', a=.5, rel=.9)
        d.drum(t + i * b, 'low', .42 * s, -7, .4); i % 2 and d.drum(t + i * b + 2 * q, 'low', .26, -9, .4)
    # last light: the call's first four notes, thinning out
    t = 26 * b; d.play(bow, t, 'D2', 3.6 * b, .3, -13, .3, kind='cb', a=.8, rel=2, desks=2); d.chord(choir, t, 'A3 D4 E4', 2.6 * b, .28, -17, .6, vowel='oo', a=1, rel=2.4)
    harp(d, t, 'D3 A3 D4 A4 - -', q / 2, .46, 2); harp(d, t + b, 'G3 D4 B4 - - -', q / 2, .4, 2); harp(d, t + 2 * b, 'D3 A3 E4 - - -', q / 2, .36, 2); sing(d, parse('A4:1 G4:.5 A4:.5 E4:3.4', q, t + b), .5, .7, .5, -11, .7)
    return d, -18


# ================================================================ Stonehaven: the same tune at home
@track('village', -15, rest=(18, 40))
def _():
    b = 60 / 88 * 3; q = b / 3; d = Desk(26 * b, 'room', 5); V = ['C3 G3 C4 E4 G4 E4', 'E3 G3 C4 E4 G4 C4', 'F2 C3 F3 A3 C4 A3', 'D3 A3 D4 F4 A4 F4', 'E3 B3 E4 G4 B4 G4', 'G2 D3 G3 B3 D4 B3', 'G2 D3 G3 B3 F4 D4', 'C3 G3 C4 E4 G4 C4']; P = ['G3 C4 E4', 'G3 C4 E4', 'A3 C4 F4', 'A3 D4 F4', 'G3 B3 E4', 'G3 B3 D4', 'G3 B3 F4', 'G3 C4 E4']; R = ['C3', 'E2', 'F2', 'D2', 'E2', 'G2', 'G2', 'C2']
    home = 'C4:1 G4:2 | F4:.5 G4:.5 E4:2 | F4:1 A4:2 | G4:.5 A4:.5 F4:2 | G4:1 B4:2 | G4:.5 F4:.5 D4:2 | E4:1 D4:1 B3:1 | C4:3'
    walk = 'A4:1.5 G4:.5 F4:1 | G4:1 C5:2 | F4:1 A4:1 D5:1 | C5:2 A4:1 | A4:1.5 B4:.5 C5:1 | G4:2 E4:1 | D4:1 G4:1 B4:1 | D5:1.5 C5:.5 B4:1'
    for i, k in enumerate((0, 2, 0, 5)): harp(d, i * b, V[k], q / 2, .46, 3, .2, 'lute', at=-.25)
    d.play(bow, b * 2, 'G3', 2 * b, .22, -16, .3, kind='vla', a=1.2, rel=1)
    t = 4 * b; ph = parse(home, q, t); v = arc(ph, .55, .8)
    for i, (a, l, p, o) in enumerate(ph): d.play(pluck, a + d._r('v').normal(0, .012), p, None, v[i], 4, .3, kind='harp', at=.18); d.play(pluck, a + .004, up(p, 12), None, v[i] * .5, 0, .35, kind='harp', at=.25)
    for i in range(8): harp(d, t + i * b, V[i], q / 2, .4, 1, .2, 'lute', at=-.3, skip=(1,) if i % 2 else ()); d.play(pluck, t + i * b, R[i], None, .5, 2, .2, kind='low', damp=b * .9)
    strings(d, shift(ph[4:], 0), 'vc', .25, .45, -10, .35, -.05, desks=3)
    t = 12 * b; W = [V[2], V[1], V[3], 'A2 E3 A3 C4 E4 C4', V[2], V[1], V[5], V[6]]; Q = [P[2], P[0], P[3], 'A3 C4 E4', P[2], P[0], P[5], P[6]]; RR = ['F2', 'E2', 'D2', 'A2', 'F2', 'E2', 'G2', 'G2']
    sing(d, parse(walk, q, t), .62, .95, .55, -9, .35, .1, orn=(3, 9, 14))
    for i in range(8): harp(d, t + i * b, W[i], q / 2, .42, 2, .2, 'lute', at=-.25); d.chord(bow, t + i * b, Q[i], b * 1.03, .3, -14, .35, kind='vla', a=.4, rel=.6, desks=3); d.play(bow, t + i * b, RR[i], b, .36, -13, .2, kind='cb', a=.12, rel=.4, desks=2); d.drum(t + i * b, 'frame', .22, -8, .2)
    t = 20 * b; strings(d, parse(home, q, t)[:9], 'vla', .4, .55, -8, .35, .1, desks=4)
    for i in range(3): harp(d, t + i * b, V[i], q / 2, .4, 2, .22, 'lute', at=-.25); d.play(bow, t + i * b, R[i], b, .3, -14, .2, kind='cb', a=.2, rel=.4, desks=2)
    harp(d, t + 3 * b, V[5], q / 2, .36, 2, .25, 'lute', at=-.25, skip=(3, 5)); harp(d, t + 4 * b, 'C3 G3 C4 D4 E4 G4', q / 2 * 1.12, .34, 3, .35, 'lute', at=-.2); d.chord(bow, t + 4 * b, 'C3 G3 E4', 1.4 * b, .2, -16, .4, kind='vla', a=.8, rel=1.4, desks=3)
    return d, -19


# ================================================================ the mines: something half remembered
@track('mine_a', -15, rest=(25, 60), group='mine')
def _():
    d = Desk(50, 'cavern', 6); u = 1.0
    for t, l, n, v in ((0, 15, 'D2', .32), (17, 9, 'G2', .28), (26.5, 7, 'F2', .3), (34, 6, 'A2', .28), (40.5, 7, 'D2', .32)): d.play(bow, t, n, l, v, -11, .35, kind='cb', a=2.6, rel=2.4, desks=2, vib=.4)
    for t, l, n in ((2, 11, 'A2'), (17.5, 8, 'D3'), (27, 6, 'C3'), (34.4, 5.4, 'E3'), (41, 6, 'A2')): d.play(bow, t, n, l, .24, -14, .5, kind='vc', a=2.4, rel=2.2, desks=3, vib=.6)
    for t, n, v in ((4, 'D3', .6), (5.1, 'A3', .66), (8.6, 'G3', .46), (9.15, 'A3', .5), (9.7, 'F3', .56), (18.6, 'G3', .56), (19.7, 'B3', .64), (23.0, 'A3', .44), (23.55, 'B3', .48), (24.1, 'G3', .54), (28, 'A3', .54), (29.1, 'C4', .62), (35, 'F3', .5), (36.2, 'E3', .48), (37.4, 'C3', .46), (41.2, 'D3', .56), (41.24, 'A2', .4)): d.play(pluck, t + d._r('m').normal(0, .015), n, None, v, 5, .55, kind='low', at=-.1)
    d.play(bell, 12.6, 'A4', None, .24, -7, .9, kind='bronze', at=.5); d.play(bell, 31.6, 'E4', None, .22, -7, .9, kind='bronze', at=-.5); d.play(bowed, 18, 'D5', 6, .2, -19, .9, a=3, rel=3); d.play(bowed, 36, 'B4', 5, .18, -20, .9, a=2.5, rel=3)
    sing(d, [(12.4, 2.6, 'A3', ''), (15.0, 1.6, 'G3', '')], .4, .5, .4, -13, 1.0, .35); sing(d, [(43, 1.2, 'A4', ''), (44.2, .6, 'G4', 'c'), (44.8, 3, 'E4', '')], .4, .55, .45, -14, 1.1, -.3)
    d.drum(17, 'deep', .3, -8, .8); d.drum(40.5, 'deep', .3, -8, .8)
    return d, -21


@track('mine_b', -15, rest=(25, 60), group='mine')
def _():
    d = Desk(46, 'cavern', 6)
    for t, l, n in ((0, 11, 'D2'), (12, 8, 'C2'), (21, 9, 'G2'), (31, 6, 'A2'), (37.5, 7, 'D2')): d.play(bow, t, n, l, .28, -11, .35, kind='cb', a=2.4, rel=2.2, desks=2, vib=.4)
    for t, l, c in ((1, 9, 'D3 A3'), (12.4, 7.4, 'E3 G3'), (21.6, 8, 'D3 B3'), (31.2, 5.4, 'E3 C4'), (38, 6, 'D3 A3')): d.chord(choir, t, c, l, .26, -15, .8, vowel='mm', a=2.2, rel=2.4, breathy=.03)
    strings(d, [(5, 2.6, 'F4', ''), (7.6, .7, 'E4', ''), (8.3, 2.2, 'D4', ''), (14, 2.2, 'E4', ''), (16.2, .7, 'D4', ''), (16.9, 2.4, 'B3', '')], 'vla', .28, .42, -10, .8, .3, a=.5, desks=2)
    strings(d, [(33, 1.4, 'A3', ''), (34.4, 1.4, 'C4', ''), (35.8, 1.8, 'E4', ''), (37.6, 4, 'D4', '')], 'vla', .3, .45, -10, .8, .2, a=.5, desks=2)
    for t, n, v in ((2.2, 'A3', .4), (3, 'D4', .44), (10.6, 'D3', .5), (11.2, 'E3', .4), (19.6, 'G3', .46), (22.4, 'G3', .5), (23.3, 'D4', .52), (24.2, 'B4', .46), (27.4, 'A4', .36), (28.1, 'G4', .34), (28.8, 'D4', .4), (40, 'D3', .5), (40.7, 'A3', .4), (41.4, 'E4', .36)): d.play(pluck, t + d._r('m').normal(0, .015), n, None, v, 4, .6, kind='harp', at=-.25)
    d.drum(21, 'deep', .28, -8, .8); d.play(bell, 29.6, 'D4', None, .22, -7, .9, kind='bronze', at=-.5); d.play(bowed, 24, 'E5', 6, .16, -20, .9, a=3, rel=3)
    return d, -21


# ================================================================ grotto: the answer, very slowly, in glass
@track('wonder', -14, rest=(18, 45))
def _():
    b, q = 4.0, 4 / 3; d = Desk(14 * b, 'cavern', 6); r = rng('wonder')
    C = ['D3 A3 E4', 'D3 A3 D4', 'F3 C4 E4', 'F3 A3 D4', 'B2 G3 D4', 'E3 G3 D4', 'F3 C4 D4', 'C3 G3 E4', 'F3 A3 E4', 'G3 B3 D4', 'E3 B3 D4', 'A2 E3 B3', 'D3 A3 E4', 'D3 A3 E4']; Rr = ['D2', 'D2', 'F2', 'F2', 'B2', 'E2', 'F2', 'C2', 'F2', 'G2', 'E2', 'A2', 'D2', 'D2']
    for i in range(13):
        s = .8 + .3 * np.sin(np.pi * i / 13); d.chord(choir, i * b, C[i], b * 1.06, .32 * s, -14, .6, vowel='oo', to='ah' if i in (6, 7, 8) else 'oo', a=1.3, rel=1.6); d.play(bow, i * b, Rr[i], b * 1.05, .3 * s, -13, .3, kind='cb', a=1.0, rel=1.4, desks=2); d.chord(pluck, i * b, C[i], None, .36 * s, 1, .6, roll=.07, kind='harp')
    for i, (t, l, p, o) in enumerate(parse(B, q, 2 * b)): d.play(bell, t, p, None, .42, 0, .7, kind='glass', at=.15); d.play(bell, t + .01, up(p, 12), None, .14, -4, .8, kind='glass', at=.3); l > 1.2 and d.play(bowed, t, p, l, .22, -13, .7, a=.5, rel=1.2)
    for _ in range(40): t = r.uniform(1, 13 * b); d.play(bell, t, r.choice(['D6', 'E6', 'A6', 'B6', 'A5', 'E5']), None, r.uniform(.06, .16), -3, 1.0, kind='celeste', at=r.uniform(-.8, .8))
    sing(d, parse('A4:2 E5:3', q, 10 * b), .4, .55, .45, -14, 1.0, -.3); sing(d, parse('D5:1 B4:1 A4:3', q, 12 * b - q), .4, .5, .4, -14, 1.0, -.3)
    return d, -20


# ================================================================ waterworks: the wheel, and the call riding on it
@track('water', -15, loop=True)
def _():
    e = 60 / 66 / 3; b, q = 12 * e, 3 * e; d = Desk(14 * b, 'hall', 5); r = rng('water')
    O = {'Dm': 'D3 A3 D4 E4 D4 A3 F3 A3 F4 E4 D4 A3', 'G': 'D3 B3 D4 G4 D4 B3 G3 B3 D4 A4 G4 D4', 'F': 'F3 C4 E4 A4 E4 C4 A3 C4 F4 E4 C4 A3', 'C': 'E3 G3 C4 E4 C4 G3 C3 G3 D4 E4 D4 G3', 'Am': 'A2 E3 A3 C4 B3 A3 E3 A3 C4 E4 C4 A3', 'CD': 'D3 G3 C4 E4 D4 C4 D3 G3 E4 D4 C4 G3'}
    S = ['Dm', 'Dm', 'G', 'Dm', 'Dm', 'Dm', 'G', 'G', 'F', 'C', 'Am', 'Dm', 'CD', 'Dm']; Rt = {'Dm': 'D2', 'G': 'G2', 'F': 'F2', 'C': 'C2', 'Am': 'A2', 'CD': 'D2'}; Pd = {'Dm': 'A3 D4 F4', 'G': 'G3 B3 D4', 'F': 'A3 C4 F4', 'C': 'G3 C4 E4', 'Am': 'A3 C4 E4', 'CD': 'G3 C4 E4'}
    for i, c in enumerate(S):
        k = 1 if 4 <= i < 12 else .82; harp(d, i * b, O[c], e, .44 * k, 3, .3, 'lute', .007, at=-.3)
        d.play(pluck, i * b, Rt[c], None, .62 * k, 3, .2, kind='low', damp=2.6 * q); d.play(pluck, i * b + 2 * q, up(Rt[c], 12), None, .44 * k, 1, .2, kind='low', damp=1.6 * q)
        for j in range(4): d.drum(i * b + j * q, 'low' if j == 0 else 'rim', (.34 if j == 0 else .16) * k, -7 if j == 0 else -11, .3, .2); j % 2 and d.drum(i * b + j * q, 'anvil', .16 * k, -12, .5, .45)
        for j in range(12): 3 < i < 12 and j % 3 and d.drum(i * b + j * e, 'shake', .16 + .06 * (j % 3 == 2), -14, .2, -.4)
        if i >= 2: d.chord(bow, i * b, Pd[c], b * 1.03, .3 * k, -15, .4, kind='vla', a=.8, rel=.9, desks=3)
    ph = parse(A4, q, 4 * b); strings(d, shift(ph, -12), 'vc', .45, .72, -7, .35, .05, desks=5); strings(d, ph[6:], 'vla', .35, .6, -10, .4, .2, desks=4); horns(d, shift(ph[11:], -12), .3, .5, -13, .5, -.2, a=.18)
    sing(d, parse('D5:1.5 E5:.5 D5:2 | B4:2 D5:2 | F5:3 G5:1 | E5:2 C5:2 | E5:2 A4:2 | D5:4', q, 6 * b), .45, .7, .5, -13, .6, .3, orn=(1, 6))
    return d, -19


# ================================================================ the Deep Chasm: 10.4 s of reveal, then the echo of it
@track('chasm', -11, rest=(20, 45), resume=13.2)
def _():
    d = Desk(46, 'cavern', 3); T1, T2, T3 = 4.4, 7.4, 10.4
    d.drum(.1, 'deep', .6, -3, .7); d.chord(bow, 0, 'D2 A2', 4.5, .5, -9, .4, kind='vc', a=2.2, rel=.8); d.play(bow, 0, 'D2', 4.5, .5, -8, .3, kind='cb', a=1.4, rel=.6, desks=3); d.chord(choir, .2, 'D3 A3 E4', 2.4, .4, -12, .6, vowel='oo', a=1.2, rel=.8); d.chord(choir, 2.3, 'E3 G3 C4 G4', 2.2, .55, -11, .6, vowel='oo', to='ah', a=.9, rel=.5)
    d.chord(bow, 1.0, 'A3 D4 E4', 3.5, .55, -11, .5, kind='vla', a=2.8, rel=.5, trem=11); d.add(np.flip(drum('gong', .7, rng('swell')), 1)[:, -ns(3.6):], T1 - 3.6, -10, .5)
    for t, l, lo, ch, st in ((T1, 3.1, 'G2', 'G3 B3 D4 G4 B4', 'D5 G5 B5'), (T2, 3.1, 'F2', 'A3 C4 F4 A4 C5', 'E5 A5 C6'), (T3, 4.6, 'D2', 'A3 D4 E4 A4', 'D5 A5')):
        k = 1 if t < T3 else .72; d.play(bow, t, lo, l, .85 * k, -6, .3, kind='cb', a=.25, rel=1.2, desks=3); d.play(bow, t, up(lo, 12), l, .75 * k, -8, .4, kind='vc', a=.3, rel=1.2); d.chord(choir, t, ch, l, .72 * k, -10, .6, vowel='ah', a=.45, rel=1.6, n_=6); d.chord(bow, t, st, l, .55 * k, -13, .6, kind='vln', a=.6, rel=1.6, width=.7); d.drum(t, 'deep', .95 * k, -1, .6); d.drum(t, 'gong', .55 * k, -8, .5)
    horns(d, [(T1, .75, 'G3', ''), (T1 + .75, 2.2, 'B3', ''), (T2, .75, 'A3', ''), (T2 + .75, 2.2, 'C4', ''), (T3, 3.6, 'A3', '')], .75, .95, -7, .6, a=.14); harp(d, T1, 'G3 B3 D4 G4 B4 D5 G5 B5', .09, .6, 1, .6); harp(d, T2, 'F3 A3 C4 F4 A4 C5 F5 A5', .09, .6, 1, .6); harp(d, T3, 'D3 A3 D4 E4 A4 D5', .12, .5, 1, .7)
    for t, l, n in ((14, 12, 'D2'), (27, 7, 'G2'), (34, 5, 'F2'), (39.2, 5, 'D2')): d.play(bow, t, n, l, .3, -12, .4, kind='cb', a=3, rel=2.6, desks=2, vib=.4)
    for t, l, c in ((15, 10, 'A3 E4'), (27.2, 6.6, 'B3 D4'), (34.2, 4.8, 'A3 C4'), (39.4, 4.4, 'A3 E4')): d.chord(choir, t, c, l, .24, -16, .9, vowel='oo', a=2.6, rel=2.8)
    horns(d, [(17, 1.1, 'D3', ''), (18.1, 3.6, 'A3', '')], .3, .4, -13, 1.2, -.4, a=.3); sing(d, [(23, .7, 'G4', ''), (23.7, .7, 'A4', ''), (24.4, 3.4, 'F4', '')], .4, .55, .5, -13, 1.2, .4)
    horns(d, [(28, 1.1, 'G3', ''), (29.1, 3.4, 'B3', '')], .3, .4, -13, 1.2, -.4, a=.3)
    strings(d, [(34.4, 2, 'A4', ''), (36.4, 1.3, 'C5', ''), (37.7, 1.4, 'E5', ''), (39.1, 4.4, 'D5', '')], 'vln', .25, .36, -12, 1.0, .1, a=.6, desks=4)
    return d, -18


# ================================================================ workshop: a machine thinking in five
@track('workshop', -15, loop=True)
def _():
    q = 60 / 72; b = 5 * q; e = q / 2; d = Desk(12 * b, 'hall', 6)
    P_ = {'Dm': ('D4 - A4 - E4 - - F4 - D5', 'D2', 'A3 D4 E4'), 'Bo': ('D4 - A4 - F4 - - B4 - D5', 'B2', 'A3 D4 F4'), 'Em': ('E4 - B4 - G4 - - D5 - B4', 'E2', 'G3 B3 D4'), 'F': ('E4 - A4 - C4 - - B4 - E5', 'F2', 'A3 C4 E4'), 'Do': ('D4 - G#4 - F4 - - B4 - D5', 'D2', 'G#3 B3 F4')}
    for i, c in enumerate(['Dm', 'Dm', 'Bo', 'Bo', 'Em', 'Em', 'F', 'F', 'Bo', 'Do', 'Dm', 'Dm']):
        o, r_, p = P_[c]
        for j, n in enumerate(o.split()): n != '-' and d.play(bell, i * b + j * e + d._r('j').normal(0, .006), n, None, .34 if j == 0 else .24, -1, .5, kind='celeste' if j % 3 else 'bronze', at=.45 * np.sin(j * 1.9))
        d.play(bow, i * b, r_, b * 1.03, .34, -12, .3, kind='cb', a=.9, rel=1.0, desks=2, vib=.5); d.chord(choir if i % 4 > 1 else bow, i * b, p, b * 1.03, .24, -16, .5, a=1.3, rel=1.4); d.play(pluck, i * b, r_, None, .5, 2, .35, kind='low'); d.play(pluck, i * b + 3 * q, up(r_, 7), None, .32, 0, .35, kind='low')
        for j in range(5): d.drum(i * b + j * q, 'rim', .12 + .05 * (j == 3), -13, .5, -.35)
    strings(d, parse('G4:2 E4:1 D4:2 | B3:3 D4:2 | C4:2 E4:1 A4:2 | G4:3 F4:2 | F4:2 D4:3', q, 4 * b), 'vla', .32, .5, -9, .5, .15, a=.4, desks=3); d.play(bowed, 9 * b, 'G#4', b, .34, -11, .7, a=1.0, rel=.8); d.play(bowed, 10 * b, 'A4', 1.5 * b, .34, -11, .7, a=.8, rel=1.6); d.play(bow, 10 * b, 'A4', 1.4 * b, .3, -12, .6, kind='vla', a=.8, rel=1.4)
    return d, -20


# ================================================================ combat: two layers in step
def short(d, t, n, v, g, kind='vc', l=.17, at=0.0): d.play(bow, t, n, l, v, g, .18, kind=kind, a=.022, rel=.1, desks=3, vib=0, sw=0, at=at)


OST = ['D2 D2 F2 D2 G2 D2 F2 E2'] * 4 + ['D2 D2 A2 D2 G2 D2 F2 E2'] * 2 + ['F2 F2 A2 F2 C3 F2 A2 G2'] * 2 + ['G2 G2 B2 G2 D3 G2 B2 A2'] * 2 + ['A2 A2 C3 A2 E3 A2 C3 B2', 'A2 A2 C3 A2 E3 C3 B2 A2']


@track('combat_a', -14.5, loop=True, sync='combat')
def _():
    b = 60 / 108 * 4; s = b / 16; d = Desk(12 * b, 'room', 4)
    for i in range(12):
        t = i * b
        for j, n in enumerate(OST[i].split()): v = .78 if j in (0, 3, 6) else .52; short(d, t + j * 2 * s, n, v, -5, 'vc', .15, -.12); short(d, t + j * 2 * s, up(n, 0), v * .9, -8, 'cb', .15, .1)
        for k, v in ((0, .9), (6, .55), (10, .62)): d.drum(t + k * s, 'deep', v, 1, .25)
        for k, v in ((4, .5), (12, .6), (14, .36)) if i % 4 < 3 else ((4, .5), (10, .4), (12, .6), (13, .4), (14, .5), (15, .62)): d.drum(t + k * s, 'frame', v, -2, .22, .25)
        for k in (3, 7): d.drum(t + k * 2 * s, 'shake', .3, -10, .15, -.4)
        d.drum(t + 8 * s, 'stone', .3, -10, .3, -.3)
    return d, -17


@track('combat_b', -14.5, loop=True, sync='combat')
def _():
    b = 60 / 108 * 4; q = b / 4; s = b / 16; d = Desk(12 * b, 'room', 4); D = ['D4 F4', 'D4 F4', 'D4 G4', 'C4 E4', 'D4 A4', 'D4 A4', 'C4 F4', 'C4 A4', 'D4 G4', 'D4 B4', 'C4 E4', 'E4 A4']
    for i, c in enumerate(D): d.chord(bow, i * b, c, b * 1.02, .5 + .025 * i, -10, .3, kind='vln' if i > 5 else 'vla', a=.3, rel=.3, trem=13, desks=4)
    horns(d, shift(parse('D4:1 A4:3 | G4:1 A4:1 F4:2 | G4:1 B4:3 | A4:1 G4:1 E4:2 | D4:1 A4:3 | G4:1 A4:1 F4:2 | F4:1 C5:3 | A4:4 | G4:1 B4:3 | B4:1 A4:1 G4:2 | A4:1 C5:3 | B4:2 E4:2', q), -12), .6, .85, -9, .35, .05, a=.05, rel=.2)
    for i in range(12):
        t = i * b
        for k, v in ((0, .7), (3, .4), (6, .55), (8, .4), (11, .45), (14, .5)): d.drum(t + k * s, 'low', v, -2, .22, -.25)
        i % 2 and d.drum(t + 12 * s, 'anvil', .3, -9, .4, .4)
    return d, -18


# ================================================================ the Stone Warden: three layers over D(b5) - G - F - C - Bb7 - A
WB = 2.5
W_CH = ['G#3 D4 F4', 'G#3 D4 F4', 'G3 B3 D4', 'G3 B3 D4', 'G#3 D4 F4', 'G#3 D4 F4', 'A3 C4 F4', 'G3 C4 E4', 'G#3 D4 F4', 'G#3 D4 F4', 'A3 C#4 E4', 'A3 C#4 E4']
W_RT = ['D2', 'D2', 'G2', 'G2', 'D2', 'D2', 'F2', 'C2', 'Bb1', 'Bb1', 'A1', 'A1']


@track('boss_1', -12, loop=True, sync='boss')
def _():
    q = WB / 4; s = WB / 16; d = Desk(12 * WB, 'hall', 5); wrong = 'D3:1 G#3:3 | G3:.5 G#3:.5 F3:3 | G3:1 B3:3 | A3:.5 B3:.5 G3:3 | D3:1 G#3:3 | G3:.5 G#3:.5 D3:3 | F3:4 | E3:4 | D3:1 G#3:3 | G3:.5 G#3:.5 F3:3 | E3:4 | A2:4'
    horns(d, parse(wrong, q), .7, .92, -5, .45, 0, a=.09, rel=.4, players=4, growl=.12); horns(d, shift(parse(wrong, q), -12), .6, .8, -9, .35, 0, a=.09, rel=.4, growl=.25)
    for i in range(12):
        t = i * WB; d.play(bow, t, up(W_RT[i], 12), WB * 1.02, .7, -8, .25, kind='vc', a=.12, rel=.4); d.play(bow, t, W_RT[i], WB * 1.02, .75, -6, .2, kind='cb', a=.12, rel=.4, desks=3)
        for k, v in ((0, 1), (3, .5), (8, .75), (14, .55)): d.drum(t + k * s, 'deep', v, 2, .35)
        for k, v in ((4, .5), (12, .62)): d.drum(t + k * s, 'low', v, 0, .3, .2)
        d.drum(t + 12 * s, 'stone', .5, -8, .4, -.3); i % 4 == 0 and d.drum(t, 'gong', .5, -10, .4)
    return d, -17


@track('boss_2', -13, loop=True, sync='boss')
def _():
    s = WB / 16; d = Desk(12 * WB, 'hall', 5)
    for i in range(12):
        t = i * WB; tr = W_CH[i].split(); fig = [tr[1], tr[1], tr[2], tr[1], tr[0], tr[1], tr[2], tr[1]]
        for j, n in enumerate(fig): short(d, t + j * 2 * s, n, .72 if j in (0, 3, 6) else .5, -8, 'vla', .15, .25); short(d, t + (j * 2 + 1) * s, up(n, -12), .4, -11, 'vc', .1, -.2)
        d.chord(choir, t, tr, WB * 1.02, .5, -12, .5, vowel='oo', to='ah', a=.35, rel=.5)
        for k, v in ((0, .6), (3, .4), (6, .55), (10, .5), (12, .45)): d.drum(t + k * s, 'frame', v, -4, .25, .35)
        for k in (2, 7, 11): d.drum(t + k * s, 'anvil', .3, -9, .4, -.4)
        if i % 4 == 3: [d.drum(t + k * s, 'low', .35 + .05 * (k - 8), -3, .3, -.2) for k in range(8, 16)]
    return d, -18


@track('boss_3', -13, loop=True, sync='boss')
def _():
    q = WB / 4; s = WB / 16; d = Desk(12 * WB, 'hall', 5); true = 'F5:3 E5:.5 D5:.5 | D5:4 | D5:2 E5:1 D5:1 | B4:2 D5:2 | F5:3 G5:1 | G#5:4 | A5:2 G5:1 F5:1 | G5:2 E5:2 | F5:3 D5:1 | F5:2 G#5:2 | A5:4 | E5:2 C#5:2'; ph = parse(true, q)
    strings(d, ph, 'vln', .7, .95, -8, .45, .15, desks=6, a=.1); strings(d, shift(ph, -12), 'vla', .65, .9, -8, .4, -.15, desks=5, a=.1); v = arc(ph, .5, .75)
    for i, (t, l, p, o) in enumerate(ph): d.play(choir, t, up(p, -12), l * 1.03, v[i], -9, .5, vowel='ah', a=.16, rel=.4)
    for i in range(12):
        t = i * WB
        for k, w in ((0, .9), (2, .4), (4, .6), (6, .7), (8, .6), (10, .75), (12, .7), (13, .45), (14, .55), (15, .6)): d.drum(t + k * s, 'low', w, -2, .28, .15 if k % 4 else -.15)
        d.drum(t, 'deep', .9, 0, .3); d.chord(brass, t, [up(W_RT[i], 24), up(W_CH[i].split()[2], 0)], .5, .8, -12, .35, a=.03, rel=.25)
        for k in (2, 6, 10, 14): d.drum(t + k * s, 'stone', .3, -11, .25, .4)
    return d, -17


# ================================================================ the First Seal: both voices, and the note put right
@track('seal', -11, rest=(16, 36), resume=12.5)
def _():
    b, q = 2.5, 2.5 / 3; d = Desk(20.4 * b, 'cavern', 2)
    for i, (rt, ch) in enumerate((('D2', 'A3 D4'), ('D2', 'A3 D4 E4'), ('G2', 'B3 D4 G4'), ('A2', 'A3 C4 E4'), ('Bb2', 'Bb3 D4 F4'), ('C2', 'G3 C4 E4 G4'))):
        k = .3 + .085 * i; d.play(bow, i * b, rt, b * 1.04, k, -9, .3, kind='cb', a=.7, rel=.8, desks=3); d.chord(choir, i * b, ch, b * 1.06, k * 1.05, -11, .6, vowel='oo', to='ah' if i > 2 else 'oo', a=.8, rel=1.0); d.chord(bow, i * b, ch, b * 1.04, k * .9, -14, .5, kind='vla', a=.8, rel=.8); i > 1 and harp(d, i * b, HARP[[0, 0, 3, 6, 4, 5][i]], q / 2, .3 + .05 * i, 1, .5)
    d.drum(5 * b, 'low', .3, -6, .6); d.drum(6 * b, 'deep', .85, 0, .6); d.drum(6 * b, 'gong', .5, -9, .6); d.play(bowed, b, 'D5', 4 * b, .3, -16, .8, a=3, rel=2)
    t = 6 * b; sing(d, parse(B.replace('A4:1 C5:1 E5:1 | D5:3', 'B4:1 C#5:1 E5:1 | F#5:3'), q, t), .75, 1.0, .62, -9, .6, .2, orn=(4, 12)); ph = parse(A.replace('F4:1 E4:1 C4:1 | D4:3', 'G4:1 E4:1 C#4:1 | D4:3'), q, t); strings(d, ph, 'vla', .6, .85, -6.5, .5, -.1, desks=6); strings(d, shift(ph, -12), 'vc', .6, .85, -7, .45, -.15, desks=5); strings(d, shift(ph, 12), 'vln', .3, .5, -13, .6, .1, desks=5)
    Hn, Pn, Rn = HARP[:6] + ['A2 E3 A3 C#4 E4 G4', 'D3 A3 D4 F#4 A4 D5'], PAD[:6] + ['A3 C#4 E4', 'A3 D4 F#4'], ROOT[:6] + ['A2', 'D2']
    for i in range(8): s = 1 + .15 * np.sin(np.pi * i / 7); d.play(bow, t + i * b, Rn[i], b * 1.03, .68 * s, -8, .3, kind='cb', a=.2, rel=.6, desks=3); d.chord(choir, t + i * b, Pn[i], b * 1.05, .56 * s, -11, .6, vowel='ah', a=.5, rel=1.0); harp(d, t + i * b, Hn[i], q / 2, .55 * s, 2, .5); d.drum(t + i * b, 'low', .5 * s, -5, .5); horns(d, [(t + i * b, b, up(Pn[i].split()[0], -12), '')], .4, .5, -13, .5, .1, a=.3)
    t = 14 * b
    for i, (rt, ch, h) in enumerate((('G2', 'B3 D4 G4', 'G2 D3 G3 B3 D4 G4'), ('D2', 'A3 D4 F#4', 'D3 A3 D4 F#4 A4 D5'), ('G2', 'B3 D4 E4', 'G2 D3 B3 D4 E4 B4'), ('D2', 'A3 E4 F#4', 'D3 A3 E4 F#4 A4 E5'))): k = .5 - .06 * i; d.play(bow, t + i * b, rt, b * 1.04, k, -10, .35, kind='cb', a=.6, rel=1.0, desks=2); d.chord(choir, t + i * b, ch, b * 1.06, k * .9, -13, .7, vowel='ah', to='oo', a=.7, rel=1.4); harp(d, t + i * b, h, q / 2, .42 - .04 * i, 2, .6)
    sing(d, parse('D5:1 B4:2 | A4:1 F#4:2 | E4:.5 F#4:.5 A4:5', q, t), .5, .7, .55, -11, .8, .1); t = 18 * b; d.play(bow, t, 'D2', 1.8 * b, .3, -11, .4, kind='cb', a=.8, rel=2, desks=2); d.chord(choir, t, 'A3 D4 F#4', 1.6 * b, .26, -15, .9, vowel='oo', a=1, rel=2.4); harp(d, t, 'D3 A3 F#4 - A4 -', q / 2, .34, 2, .7); harp(d, t + 1.2 * b, 'D4 A4 - - - -', q, .28, 2, .8)
    return d, -18


# ================================================================ what the great machine shows: the duet, then the break
@track('origin', -11, cue=True)
def _():
    q = .36; b = 3 * q; d = Desk(13, 'cavern', .5)
    for i, (t, l, p, o) in enumerate(parse(A, q, .3)): d.play(bell, t, p, None, .5, 1, .5, kind='bronze', at=-.3); d.play(pluck, t, up(p, -12), None, .5, 3, .4, kind='harp', at=-.3)
    for i, (t, l, p, o) in enumerate(parse(B, q, .3)): d.play(bell, t, p, None, .4, 0, .6, kind='celeste', at=.35)
    for i in range(7): d.chord(choir, .3 + i * b, PAD[i], b * 1.05, .34, -14, .6, vowel='oo', a=.3, rel=.5); d.play(bow, .3 + i * b, ROOT[i], b, .4, -11, .3, kind='cb', a=.15, rel=.4, desks=2)
    t = .3 + 7 * b; d.drum(t, 'deep', .8, 0, .6); d.drum(t, 'gong', .5, -8, .6); d.play(bow, t, 'D2', 4.4, .6, -7, .4, kind='cb', a=.2, rel=2.2, desks=3); d.play(brass, t + .1, 'G#2', 4.0, .5, -8, .6, a=.5, rel=2.2, growl=.2); d.chord(choir, t, 'G#3 D4 F4', 3.6, .4, -12, .7, vowel='ah', to='oo', a=.4, rel=2.4); d.play(bowed, t + .4, 'G#5', 3.4, .3, -14, .9, a=1.0, rel=2.2)
    return d, -18


# ================================================================ stingers
@sting('quest')
def _(): d = Desk(3.4, 'hall', 3); harp(d, 0, 'D3 A3 D4 A4', .13, .5, 3, .4); sing(d, [(.42, .42, 'G4', ''), (.84, .42, 'A4', ''), (1.26, 1.7, 'D5', '')], .7, .9, .55, -8, .5); d.chord(bow, .3, 'A3 D4 E4', 2.2, .36, -12, .4, kind='vla', a=.5, rel=1.4); d.play(bow, 0, 'D2', 2.4, .4, -10, .3, kind='cb', a=.2, rel=1.4, desks=2); return d, -17
@sting('secret')
def _():
    d = Desk(3.6, 'cavern', 3)
    for t, n, v in ((0, 'E5', .4), (.17, 'A5', .44), (.34, 'B5', .46), (.62, 'E6', .4), (1.0, 'D6', .24)): d.play(bell, t, n, None, v, 1, .7, kind='glass', at=.4 * np.sin(t * 9)); d.play(pluck, t, up(n, -12), None, v * .8, 1, .5, kind='harp')
    d.chord(bowed, .1, 'A4 E5', 2.0, .3, -13, .8, a=.6, rel=1.6); return d, -18
@sting('level')
def _():
    d = Desk(4.4, 'hall', 3); q = .3; sing(d, parse('D4:1 A4:1.5 B4:.5 D5:1 E5:1 F#5:5', q, .1), .7, 1, .55, -8, .5, -.1); strings(d, parse('F#4:1 F#4:1.5 G4:.5 B4:1 C#5:1 D5:5', q, .1), 'vla', .5, .75, -8, .4, .15, desks=4); t = .1 + 5 * q; d.chord(choir, t, 'A3 D4 F#4', 1.6, .5, -11, .6, vowel='ah', a=.2, rel=1.6); d.play(bow, t, 'D2', 1.8, .6, -8, .3, kind='cb', a=.1, rel=1.4, desks=2); harp(d, t, 'D3 A3 D4 F#4 A4 D5', .07, .55, 3, .5); d.drum(t, 'low', .5, -4, .5); return d, -16
@sting('region')
def _(): d = Desk(5.0, 'cavern', 2); d.drum(0, 'deep', .6, -2, .7); d.chord(bow, 0, 'D2 A2', 3.6, .45, -10, .4, kind='vc', a=.8, rel=1.8); horns(d, [(.3, .8, 'D3', ''), (1.1, 2.6, 'A3', '')], .4, .55, -10, .8, a=.25); d.chord(choir, .9, 'A3 E4', 2.6, .3, -14, .8, vowel='oo', a=1, rel=1.8); d.play(bell, 1.1, 'A4', None, .24, -4, .8, kind='bronze'); return d, -18
@sting('defeat')
def _(): d = Desk(6.0, 'cavern', 2); d.drum(0, 'deep', .8, 0, .7); d.drum(0, 'gong', .4, -10, .6); strings(d, parse('F4:1 E4:1 C4:1 | A3:4', .72, .2), 'vla', .5, .35, -7, .5, a=.25, desks=4); strings(d, parse('D3:2 C3:1 | Bb2:2 A2:2', .72, .2), 'vc', .55, .4, -8, .4, a=.25); d.play(bow, .2, 'D2', 2.1, .5, -8, .3, kind='cb', a=.3, rel=.8, desks=2); d.play(bow, 2.4, 'A1', 2.6, .4, -8, .3, kind='cb', a=.3, rel=1.8, desks=2); sing(d, [(2.4, 1.3, 'E4', ''), (3.7, 1.8, 'D4', '')], .5, .55, .45, -13, .9); return d, -18
@sting('victory')
def _():
    d = Desk(8.4, 'hall', 1.4); q = .42; ph = parse('D4:1 A4:2 | G4:.5 A4:.5 F4:2 | G4:1 B4:2 | A4:1 C#5:1 E5:1 | D5:6', q, .1); horns(d, shift(ph, -12), .7, .95, -7, .45, a=.06); strings(d, ph, 'vla', .65, .9, -7, .4, desks=5, a=.08); strings(d, shift(ph, 12), 'vln', .5, .75, -11, .5, .1, desks=5, a=.08)
    for i, (rt, ch) in enumerate((('D2', 'A3 D4 F4'), ('F2', 'A3 D4 F4'), ('G2', 'G3 B3 D4'), ('A2', 'A3 C#4 E4'), ('D2', 'A3 D4 F#4'))): t = .1 + i * 3 * q; l = 3 * q if i < 4 else 2.4; d.play(bow, t, rt, l, .75, -7, .3, kind='cb', a=.08, rel=.4 if i < 4 else 1.6, desks=3); d.chord(choir, t, ch, l, .6, -11, .5, vowel='ah', a=.15, rel=.4 if i < 4 else 1.8); d.drum(t, 'deep', .8, 0, .4); i < 4 and d.drum(t + 2 * q, 'low', .5, -3, .4); harp(d, t, HARP[[0, 1, 3, 6, 7][i]] if i not in (3, 4) else ('A2 E3 A3 C#4 E4 A4' if i == 3 else 'D3 A3 D4 F#4 A4 D5'), q / 2, .5, 1, .4)
    d.drum(.1 + 12 * q, 'gong', .5, -8, .5); return d, -16
@sting('complete')
def _():
    d = Desk(11.4, 'hall', .6); q = .56; b = 3 * q; sing(d, parse('F5:2 G5:1 | E5:1.5 D5:.5 C5:1 | B4:1 C#5:1 E5:1 | F#5:6', q, .1), .75, 1, .6, -9, .5, .15, orn=(2,)); ph = parse('A4:1 C5:2 | A4:.5 G4:.5 E4:2 | G4:1 E4:1 C#4:1 | D4:6', q, .1); strings(d, ph, 'vla', .6, .8, -7, .4, -.1, desks=5); strings(d, shift(ph, -12), 'vc', .6, .8, -8, .4, -.15)
    for i, (rt, ch, h) in enumerate((('F2', PAD[4], HARP[4]), ('C2', PAD[5], HARP[5]), ('A2', 'A3 C#4 E4', 'A2 E3 A3 C#4 E4 G4'), ('D2', 'A3 D4 F#4', 'D3 A3 D4 F#4 A4 D5'), ('D2', 'A3 D4 F#4 A4', 'D3 A3 E4 F#4 A4 D5'))): t = .1 + i * b; l = b if i < 3 else b * 1.02; d.play(bow, t, rt, l, .6, -8, .3, kind='cb', a=.15, rel=.5 if i < 4 else 2.6, desks=2); d.chord(choir, t, ch, l * (1 if i < 4 else 1.4), .5 - .05 * (i > 3), -11, .6, vowel='ah', a=.3, rel=.6 if i < 4 else 2.8); harp(d, t, h, q / 2, .5, 2, .45); d.drum(t, 'low', .45, -5, .5)
    return d, -17


EDGY = {'combat_a', 'combat_b', 'boss_1', 'boss_2', 'boss_3', 'defeat'}


def render_track(id):
    import instruments; instruments.GRIT = .6 if id in EDGY else 0.0
    Desk.TRIM = TRIM.get(id, {}); d, target = (TRACKS.get(id) or STINGS[id])['fn'](); lp_ = TRACKS.get(id, {}).get('loop', False); return d.finish(target, loop=lp_, end=1.2 if id in STINGS else 2.5, warm=.12), getattr(d, 'notes', [])
