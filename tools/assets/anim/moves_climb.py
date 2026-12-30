"""Pulling oneself up onto a ledge, for each hero and three heights of ledge.

The simulation moves the root along `rise` and `gap` (src/sim/haul.ts holds the same two curves); the keys below say where the body is
around it. Hands stay on the edge and the leading foot on top of it because both are written relative to the edge. At runtime the hands
are drawn the last centimetre onto the real rock and no foot is let through it.
"""
import numpy as np
from dsl import clip

sm = lambda x: (lambda c: c * c * (3 - 2 * c))(min(max(x, 0), 1))
rise = lambda H, p: H * (.56 * sm((p - .13) / .39) + .44 * sm((p - .44) / .32))
gap = lambda p: .37 - .71 * sm((p - .47) / .53)
HEIGHTS = (.55, 1.0, 1.55)

# how each of them goes about it: c how far the chest folds over the edge, dip how deep the arms give when the weight comes on,
# out knee turned out, late the leading foot comes up later, side which foot leads (1 = right), hand spread of the hands
WAY = dict(
    kael=dict(c=0, dip=1., out=0, late=0., w=.21, el=8),
    nyra=dict(c=-8, dip=.7, out=-4, late=-.04, w=.18, el=2),
    bram=dict(c=12, dip=1.4, out=14, late=.05, w=.29, el=26),
    elara=dict(c=4, dip=1.1, out=-2, late=.02, w=.19, el=4),
)


def haul(H, who):
    W = WAY[who]; lo = min(max((1.55 - H) / 1.0, 0), 1); m = lambda a, b: a + (b - a) * lo   # high, low
    ey = lambda p: H - rise(H, p); ez = gap
    # on the edge for as long as the arms can reach it without breaking the back, then in front of the thighs
    def hand(p, up=0., dz=0.):
        y, z = ey(p) + .035 + up, ez(p) + .035 + dz
        if y < .5: y, z = max(y, .5), .30 + .3 * (y - .5)
        return dict(lw=(W['w'] + .02, y, z), rw=(-W['w'] - .02, y, z))
    top = lambda p, dz=.15, up=0.: (-.13, ez(p) + dz, -6, 0, ey(p) + up)              # right foot standing on the ledge
    # a sole against the rock: height above the ground the climb began on
    wall = lambda p, side, y, tip=-48: (side * (.13 + .002 * W['out']), min(ez(p) - .13, .26), side * (10 + W['out']), tip, max(y - rise(H, p), -.03))
    flat = dict(lt=(76, -50, 0), rt=(76, -50, 0), gl=(.1, .22, .3), gr=(.1, .22, .3)); k = W['out']; o = dict(ls=W['el'], rs=W['el'])
    t = .60 + W['late'] - .16 * lo                                                       # when the leading foot arrives on top
    u = .13 + (t - .26) * .6                                                              # half-way through the pull
    keys = [
        (0, dict(h=(0, m(.0, -.05), .02), hr=(m(2, 10), 0, 0), c=(m(-4, 20), 0, 0), hd=(m(-16, 4), 0, 0), fl=(.14, -.14, 8, 34, .10), fr=(-.13, .02, -8, 26, .20), **hand(0, .09, -.10), **flat, **o)),
        # caught: the legs swing in under the edge and the arms give a little
        (.13, dict(h=(0, m(-.07, -.14) * W['dip'], m(.05, .0)), hr=(m(-9, 12), 0, 0), c=(m(6, 40) + W['c'] * .3, 0, 0), hd=(m(-14, 16), 0, 0), fl=wall(.13, 1, m(.12, .05), m(-46, 10)), fr=wall(.13, -1, m(.42, .22), m(-50, -24)), kl=18 + k, kr=20 + k, **hand(.13), **o)),
        (u, dict(h=(0, m(-.06, -.17), m(.02, .02)), hr=(m(6, 24), 4, -2), c=(m(24, 54) + W['c'], 5, -2), hd=(m(2, 24), 0, 0), fl=wall(u, 1, m(.52, .14), m(-34, 26)), fr=wall(u, -1, m(.42, .24), m(-20, 6)), kl=20 + k, kr=18 + k, **hand(u), ls=W['el'] + 12, rs=W['el'] + 12)),
        # pressed up: arms straight down on the edge, chest over it, the leading knee coming up beside the hand
        (t - .13, dict(h=(.03, m(-.05, -.14), m(.04, .05)), hr=(m(26, 30), 8, -5), c=(m(48, 58) + W['c'], 6, -3), hd=(m(20, 28), 0, 0), fl=wall(t - .13, 1, 0, 36), fr=(-.21 - .002 * k, ez(t - .13) - m(.17, .08), -16 - k, 14, min(ey(t - .13) + .10, .50)), kl=10, kr=34 + k, **hand(t - .13), ls=W['el'] + 4, rs=W['el'] + 4)),
        (t, dict(h=(-.03, m(-.13, -.17), .08), hr=(30, 8, -5), c=(m(54, 56) + W['c'], 5, -3), hd=(24, 0, 0), fl=(.13, -.16, 12, 58, max(.06, ey(t) - .30)), fr=top(t), kr=20 + k, **hand(t), ls=W['el'], rs=W['el'])),
    ]
    a = t + (1 - t) * .34; b = t + (1 - t) * .66; hands = {}
    if who == 'bram':       # drives himself up with a fist on the knee
        up1 = dict(lw=(.30, .84, .30), rw=(-.17, .60, .30), lt=(20, 0, 0), rt=(60, -20, 0), gl=(.5, .6, .7), gr=(.6, .8, .9)); up2 = dict(l=(40, -62, .86), rw=(-.20, .74, .26), rt=(40, -10, 0))
    elif who == 'nyra':     # comes up light, one hand trailing off the edge
        up1 = dict(lw=(.24, .46, .22), rw=(-.36, .80, .16), lt=(50, -30, 0), rt=(0, 0, 0), gl=(.1, .2, .3), gr=(.3, .3, .4)); up2 = dict(l=(52, -40, .84), r=(60, -46, .84), lt=(0, 8, 0))
    elif who == 'elara':    # gathers herself, one hand out for balance
        up1 = dict(lw=(.36, .92, .24), rw=(-.24, .50, .24), lt=(10, 0, 0), rt=(50, -30, 0), gl=(.2, .2, .3), gr=(.1, .2, .3)); up2 = dict(l=(58, -36, .84), r=(40, -56, .80), rt=(0, 8, 0))
    else:
        up1 = dict(lw=(.25, .52, .24), rw=(-.24, .66, .28), lt=(50, -30, 0), rt=(20, -10, 0), gl=(.2, .3, .35), gr=(.4, .4, .5)); up2 = dict(l=(42, -54, .84), r=(46, -58, .84), lt=(0, 8, 0), rt=(0, 8, 0))
    keys += [
        (a, dict(h=(-.045, m(-.20, -.21), .07), hr=(24, 5, -4), c=(42 + W['c'], 2, -1), hd=(14, 0, 0), fl=(.135, m(-.10, -.08), 10, 46, ey(a) + .12), fr=top(a), kl=12, kr=12 + k, ls=0, rs=0, **up1)),
        (b, dict(h=(-.035, -.10, .04), hr=(11, 0, -1), c=(18 + W['c'] * .6, 0, 0), hd=(5, 0, 0), fl=(.13, .10, 6, 8, ey(b) + .10), fr=top(b), kl=8, kr=8, **up2)),
        (1, dict(h=(0, -.03, .02), hr=(3, 0, 0), c=(5, 0, 0), hd=(2, 0, 0), fl=(.12, .20, 5, 0, .0), fr=top(1), l=(34, -74, .90), r=(36, -76, .90), lt=(0, 8, 0), rt=(0, 8, 0), gl=(.4, .35, .45), gr=(.4, .35, .45)))]
    return keys


def rungs(p):
    """One pair of rungs, .62 m, on a ladder .37 m ahead: left hand with right foot, right hand with left foot. The runtime puts them on the real rungs."""
    D, st = .62, .64; w = lambda x: np.cos(2 * np.pi * x)
    def limb(ph, y0):
        u = (p + ph) % 1; q = 0 if u < st else (u - st) / (1 - st); return y0 - D * min(u, st) + D * st * sm(q), np.sin(np.pi * q)
    (yl, sl), (yr, sr), (fr, gr), (fl, gl) = limb(0, 1.86), limb(.5, 1.86), limb(.1, .42), limb(.6, .42); reach = w(p - .82)
    return dict(h=(-.035 * reach, -.055 + .018 * w(2 * (p - .12)), -.045), hr=(5, -5 * reach, 5 * reach), c=(9, -10 * reach, -5 * reach), hd=(-16, 0, 0), lw=(.17, yl, .36 - .08 * sl), rw=(-.17, yr, .36 - .08 * sr), lb=(-90, 8), rb=(90, 8),
                gl=1 - .7 * sl, gr=1 - .7 * sr, fl=(.12, .24 - .08 * gl, 10, 6 - 14 * gl, fl), fr=(-.12, .24 - .08 * gr, -10, 6 - 14 * gr, fr), kl=24, kr=24, ls=14, rs=14, look=.4)


def build():
    out = [clip('climb', [(i / 16, rungs(i / 16)) for i in range(16)], dur=1.2, loop=True, ch=dict(lockFeet=0, contactL=0, contactR=0))]
    for who in WAY:
        for i, H in enumerate(HEIGHTS): out.append(clip(f'{who}_haul{i}', haul(H, who), dur=.9, ch=dict(lockFeet=0, contactL=0, contactR=0, look=.25)))
    return out
