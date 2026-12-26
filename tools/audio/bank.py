"""Registry of one-shots. Each entry: @sfx(id, variants, mix dB, ...). The manifest is written from this table."""
import re
from dsp import *

SFX = {}


def sfx(id, n=1, mix=-8.0, sheet='world', ref=3.0, far=30.0, prio=1, cd=0.04, poly=4, vary=(0.05, 1.5), store=-15.0, tail=0.03, cut=28, send=1.0, flat=False):
    """
    mix: in-game level in dB. ref/far: metres at full level / silent. prio 0..3. cd: shortest repeat. poly: copies at once.
    vary: random pitch (fraction) and gain (dB) at run time. send: reverb multiplier. flat: never placed in the world.
    """
    def deco(fn):
        SFX[id] = dict(fn=fn, n=n, mix=mix, sheet=sheet, ref=ref, far=far, prio=prio, cd=cd, poly=poly, vary=vary, store=store, tail=tail, cut=cut, send=send, flat=flat)
        return fn
    return deco


def render(id, i):
    d = SFX[id]; x = d['fn'](rng(id, i), i)
    return master(x, d['store'], ceil=0.6, tail=d['tail'], cut=d['cut'])


NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def midi(s):
    m = re.match(r'([A-G])([#b]?)(-?\d)', s); return 12 * (int(m[3]) + 1) + NOTE[m[1]] + {'#': 1, 'b': -1, '': 0}[m[2]]


def hz(s): return 440 * 2 ** (((midi(s) if isinstance(s, str) else s) - 69) / 12)


# ---------------------------------------------------------------- shared gestures
def mix(*parts):
    """[(signal, gain, time)] summed to the longest."""
    n = max(ns(p[2] if len(p) > 2 else 0) + len(p[0]) for p in parts); return place(n, [(p[2] if len(p) > 2 else 0, p[0], p[1]) for p in parts])


def unit(x): return x / (np.abs(x).max() + 1e-9)


def cloth(r, dur, env=None, lo=700, hi=4200, flut=22):
    n = ns(dur); x = bp(white(r, n), lo, hi, 1) * (0.25 + np.abs(wander(r, n, flut))) ** 1.6
    return unit(x * curve(env or [(0, 0), (dur * .25, 1), (dur, 0)], n))


def leather(r, dur, rate=60): return unit(lp(creak(r, dur, [(0, rate), (dur * .6, rate * 1.7), (dur, rate * .8)], 0.8), 2600))


def scuff(r, dur, lo=1800, hi=7000):
    n = ns(dur); x = bp(white(r, n), lo, hi, 1) * (0.3 + np.abs(wander(r, n, 60))); return unit(x * curve([(0, 0), (dur * .2, 1), (dur, 0)], n))


def grit(r, dur, count, hard=0.7): return unit(rubble(r, dur, count, 'stone', (0.12, 0.42), [(0, .3), (dur * .25, 1), (dur, .05)], hard, 12))


def boom(r, f=48, dur=0.9, dirt=0.35):
    """Weight in the ground: falling sine, its upper harmonics for small speakers, and a pressure puff."""
    a = thump(f * 2.1, f, dur, 0.05, 0.003); h = np.tanh(2.2 * thump(f * 4, f * 2, dur * .55, 0.04, 0.002)) * 0.3
    n = len(a); p = lp(white(r, n), 260, 2) * ad(n, 0.004, dur * .5); return unit(place(n, [(0, a, 1), (0, h, 1), (0, unit(p), dirt)]))


def shimmer(r, dur, notes, env, wob=0.004, breathy=0.08):
    """Bowed glass and stone: near-pure tones that beat slowly, with a trace of air."""
    n = ns(dur); y = np.zeros(n)
    for f in notes:
        for d in (-1, 1):
            g = f * (1 + d * wob * r.uniform(0.2, 0.6)); v = 1 + 0.0015 * wander(r, n, 4); p = TAU * np.cumsum(g * v) / SR + r.uniform(0, 6)
            y += (np.sin(p) + 0.14 * np.sin(2.0 * p) + 0.05 * np.sin(3.01 * p)) * (0.75 + 0.25 * wander(r, n, 1.5)) * (300 / f) ** 0.35
        y += breathy * reson(white(r, n), f, 40) * 3
    return unit(y * curve(env, n))


def fire(r, dur, env, low=1.0):
    """Flame body: rolling low noise with tearing highs and crackle."""
    n = ns(dur); a = colored(r, n, -5, 40, 1400) * (0.6 + 0.4 * np.abs(wander(r, n, 9))); b = bp(white(r, n), 900, 5200, 1) * np.abs(wander(r, n, 17)) ** 2 * 0.25
    return unit((a * low + b) * curve(env, n))


def crackle(r, dur, count, env=None):
    n = ns(dur); it = []
    for _ in range(count): d = r.uniform(0.002, 0.012); m = ns(d); it.append((r.uniform(0, max(0.001, dur - 0.02)), hp(white(r, m) * np.exp(-np.arange(m) / (m * .22)), r.uniform(500, 2500), 1), r.uniform(0.1, 1) ** 3))
    y = place(n, it); return unit(y * curve(env, n) if env else y)


def shatter(r, dur, count, size=(0.35, 1.6), env=None): return unit(rubble(r, dur, count, 'crystal', size, env or [(0, 1), (dur * .15, .7), (dur, .02)], 0.75, 16, spread=lambda u: u ** 2))


def plucked(f, dur=1.2, bright=0.5, r=None, pos=0.18, t60=None):
    """Single damped string, used for small musical accents inside sounds."""
    r = r or rng('pl', f); K = int(min(40, 9000 / f)); k = np.arange(1, K + 1); a = np.abs(np.sin(np.pi * k * pos)) / k ** (1.9 - bright); T = (t60 or dur * 1.2) / (1 + 0.12 * k ** 1.3)
    return unit(modal(f * k * np.sqrt(1 + 0.00012 * k * k), T, a, dur, r, 0.0015))
