"""Locomotion and ambient clips cut from CMU captures (see docs/licenses/anim.md for the list of takes)."""
import numpy as np
import quat as Q
from mocap import *
from pack import Clip, FPS
from skel import Skel


def prep(name, dt=None, yaw='travel', sig=1.5, rng=None):
    m = load(name)
    if rng: m = m.cut(*rng)
    if dt: m.dt = dt
    if yaw == 'travel': m = m.yawed(-np.arctan2(m.h[-1, 0] - m.h[0, 0], m.h[-1, 2] - m.h[0, 2]))
    elif yaw == 'face': m = m.yawed(-heading(m))
    elif yaw is not None: m = m.yawed(yaw)
    return smooth(m, sig)


def cycles(m, cuts, N):
    """Average of whole cycles (start, end, mirror) and their mean travel velocity (x, z)."""
    cs, tr = [], []
    for a, b, mir in cuts:
        c = close(cycle(m, a, b, N)); c.dt = 1 / FPS; cs.append(c.mirrored() if mir else c); tr.append((m.h[b] - m.h[a])[[0, 2]] * [-1 if mir else 1, 1] / (N / FPS))
    return average(cs), np.mean(tr, 0)


def lean(c, pitch=0., chest=0., head=0., arms=0., y=0., x=0.):
    """Constant posture edit in degrees: pitch of hips+spine, extra chest pitch, head pitch (world), arm abduction, hip height in m."""
    c = Motion(c.D.copy(), c.h.copy(), c.dt); r = lambda a: Q.rx(np.radians(a)); q = Skel.local(c.D)
    q[:, B['spine1']] = Q.mul(r(pitch * .5), q[:, B['spine1']]); q[:, B['spine2']] = Q.mul(r(pitch * .5), q[:, B['spine2']]); q[:, B['chest']] = Q.mul(r(chest), q[:, B['chest']])
    q[:, B['neck']] = Q.mul(r((head - pitch - chest) * .45), q[:, B['neck']]); q[:, B['head']] = Q.mul(r((head - pitch - chest) * .55), q[:, B['head']])
    for s, sg in (('l', 1), ('r', -1)): q[:, B['upperarm_' + s]] = Q.mul(Q.rz(np.radians(sg * arms)), q[:, B['upperarm_' + s]])
    c.D = S.fk(q, c.h)[0]; c.h[:, 1] += y; return c


def exaggerate(c, legs=1.2, arms=1.25, spine=1.1, vert=1.1, head=1.):
    """Scale the motion around its mean pose."""
    q = Skel.local(c.D); mean = Q.mean(q); d = Q.log(Q.mul(q, Q.inv(mean))); k = np.ones(NB)
    for b in BONES:
        k[B[b]] = legs if b[:4] in ('thig', 'calf', 'foot') else arms if b[:5] in ('upper', 'forea') else spine if b in ('hips', 'spine1', 'spine2', 'chest') else head if b in ('neck', 'head') else 1
    q = Q.mul(Q.exp(d * k[None, :, None]), mean); h = c.h.copy(); h[:, 1] = h[:, 1].mean() + (h[:, 1] - h[:, 1].mean()) * vert
    return Motion(S.fk(q, h)[0], h, c.dt)


def finish(name, c, tr, sym=1., start='l', edit=None, ch=None, **kw):
    if sym: c = symmetrise(c, sym); tr = tr * [0, 1]
    else:  # turn side steps so that they travel exactly sideways
        a = np.arctan2(tr[1], -tr[0]); c = c.yawed(-a); tr = np.array([-np.hypot(*tr), 0.])
    if edit: c = edit(c)
    f, con, V = fix_cycle(c, tr, verbose=name, **kw)
    k = con[:, 0 if start == 'l' else 1]; i = next(i for i in range(f.n) if k[i] and not k[i - 1]); i = (i + (0 if start == 'l' else f.n // 2)) % f.n
    f, con = roll(f, i), np.roll(con, -i, 0); con = gaussian_wrap(con.astype(float), .6)
    c = dict(contactL=con[:, 0], contactR=con[:, 1], gripL=.45, gripR=.45, thumbL=.4, thumbR=.4, indexL=.38, indexR=.38); c.update(ch or {})
    return Clip(name, f.q(), f.h, loop=True, v=V, ch=c)


def mirror_clip(c, name):
    from skel import B, BONES
    ix = [B[b[:-2] + ('_r' if b.endswith('_l') else '_l')] if b[-2:] in ('_l', '_r') else B[b] for b in BONES]; n = len(c.q) // 2 if c.loop else 0
    ch = {}
    for k, v in c.ch.items(): ch[k[:-1] + {'L': 'R', 'R': 'L'}[k[-1]] if k[-1] in 'LR' else k] = np.roll(v, n)
    return Clip(name, np.roll((c.q * [1, -1, -1, 1])[:, ix], n, 0), np.roll(c.h * [-1, 1, 1], n, 0), c.loop, c.marks, c.v * [-1, 1], ch)


def pingpong(m):
    """Play forth and back: a seamless loop for short, slow idles."""
    t = np.arange(2 * m.n) / (2 * m.n); return resample(m, (m.n - 1) * .5 * (1 - np.cos(2 * np.pi * t)))


def sway(src, a, b, xf):
    """Small body movements of a combat idle as deviations from their mean pose (additive layer; legs are re-solved at runtime)."""
    m = loopify(prep(src, 1 / 120, 'face', 6, (a, b)), xf); q = m.q()[::4]; h = m.h[::4]; d = Q.mul(q, Q.inv(Q.mean(Q.unroll(q)))); d[:, B['thigh_l']:] = Q.ID
    return Clip('sway', d, h - h.mean(0), loop=True)


def idle(name, src, a, b, xf, dt=1 / 120, sig=6, yaw='face', edit=None, spread=1., feet=None, ch=None, fps=FPS):
    m = prep(src, dt, yaw, sig, (a, b)); m0 = m.dt; m = loopify(m, xf) if xf else pingpong(m); m.dt = m0; m = Motion(m.D, m.h, m.dt); k = fps and int(round(1 / fps / m.dt))
    m = planted(m, name, feet, spread); m = Motion(m.D[::k], m.h[::k], m.dt * k)
    if edit: m = planted(edit(m), '', feet)
    print(f'{name}: {m.n * m.dt:.1f} s'); return Clip(name, m.q(), m.h, loop=True, ch=dict(contactL=1, contactR=1, lockFeet=1, **(ch or {})))


def build():
    out = []
    m = prep('35_01'); c, t = cycles(m, [(6, 144, 0), (144, 278, 0), (75, 209, 1), (209, 344, 1)], 34)
    out.append(finish('walk', c, t, edit=lambda c: lean(c, 2, 0, 0, 4)))
    m = prep('35_20'); c, t = cycles(m, [(28, 116, 0)], 22)
    out.append(finish('run', c, t, edit=lambda c: lean(c, 5, 2, 2, 9)))
    m = prep('127_06'); c, t = cycles(m, [(62, 139, 0), (19, 101, 1)], 18); k = 1.17
    out.append(finish('sprint', exaggerate(c, k, 1.22, 1.15, 1.1), t * k, edit=lambda c: lean(c, 3, 1, 6, 10), maxpitch=1.2))
    m = prep('136_09'); c, t = cycles(m, [(585, 736, 0), (736, 887, 0), (887, 1034, 0), (507, 660, 1), (660, 810, 1)], 34)
    out.append(finish('crouch_walk', c, t * 1.0, edit=lambda c: lean(c, -4, -4, 4, 6, y=.05)))
    m = prep('141_31', 1 / 60, 'face', rng=(20, 270)); c, t = cycles(m, [(21, 83, 0), (83, 142, 0), (142, 206, 0), (52, 111, 1), (111, 174, 1)], 28)
    out.append(finish('back', c, t, edit=lambda c: lean(c, 4, 0, 0, 4)))
    # combat side step: step-together capture widened with a basketball defence shuffle
    m = prep('141_33', 1 / 60, 'face', rng=(100, 520)); c1, t1 = cycles(m, [(171, 244, 0), (244, 318, 0), (318, 389, 0)], 22)
    m = prep('78_29', 1 / 120, 'face', rng=(60, 171)); c2, t2 = cycles(m, [(45, 98, 0)], 22); w = .5
    c = average([c1, c2], [1 - w, w]); t = t1 * (1 - w) + t2 * w
    r = finish('strafe_r', c, t, sym=0, start='r', edit=lambda c: lean(c, -6, -5, 0, 0), flat_yaw=.22); out += [r, mirror_clip(r, 'strafe_l')]
    out.append(idle('idle', '77_02', 60, 937, 160, edit=lambda c: lean(exaggerate(c, 1, 1, 1, 1, .55), 0, -4, -22)))
    out.append(idle('idle_folded', '111_28', 1190, 1610, 0, ch=dict(gripL=.3, gripR=.3)))
    out.append(idle('idle_hips', '111_28', 1705, 1907, 0, ch=dict(gripL=.55, gripR=.55)))
    out.append(sway('140_07', 60, 1230, 200))
    out.append(idle('talk', '18_08', 1290, 1900, 90, 1 / 105, 4, edit=lambda c: lean(exaggerate(c, 1, .74, .9, 1, .8), 0, 0, 0)))
    # the other speaker of that conversation: broader, with both hands; and a slow change of the standing leg
    out.append(idle('talk_tell', '19_08', 120, 760, 90, 1 / 100, 4, edit=lambda c: lean(exaggerate(c, .8, .58, .8, 1, .8), 0, 0, -2, -4)))
    out.append(idle('talk_show', '19_08', 800, 1500, 90, 1 / 100, 4, edit=lambda c: lean(exaggerate(c, .8, .46, .7, 1, .8), 0, 0, -2, -4)))
    out.append(idle('idle_shift', '139_02', 60, 930, 120, edit=lambda c: lean(exaggerate(c, 1, 1, 1.2, 1, .7), 0, -2, -6, -4)))
    return out


if __name__ == '__main__':
    import sys; from pack import write
    write(sys.argv[1], build())
