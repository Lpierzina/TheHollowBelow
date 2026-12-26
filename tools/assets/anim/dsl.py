"""Compact pose language for hand-keyed action clips.

A clip is a list of keys `(time, dict)`; every channel is keyed independently and interpolated with monotone cubic splines (extremes ease,
break-down keys flow through). A solver turns the controls into skeleton rotations with arm/leg IK, clavicle follow, forearm twist
sharing and automatic elbow relief.

Units: metres on the reference skeleton, degrees. Yaw + turns to the character's left (+X), pitch + leans forward, roll + leans right.
  h   (x, y, z)            hips offset from rest             hr (pitch, yaw, roll)  hips orientation in character space
  c   (pitch, yaw, roll)   chest orientation, character space; the spine bends to reach it      hd  same for the head
  fl, fr (x, z, yaw, pitch, lift)  planted foot: ankle ground point, heading, + heel up / - toe up, height above the ground
  kl, kr  knee-out angle   pl, pr  explicit knee direction vector
  tl, tr (flex, out, knee, ankle)  forward-kinematic leg used with weight wl, wr (rolls, jumps)
  l, r (az, el, reach)     grip centre around the shoulder, character axes: az 0 = forward, + = outwards; reach 1 = straight arm
  lc, rc                   same in the chest frame;  lw, rw (x, y, z)  character-space point. All are converted to the chest frame at the
                           key and interpolated there, so hands travel on arcs around the moving shoulder
  lb, rb                   direction of the weapon (thumb side) in character space: (yaw, elevation) or vector. Without it the wrist is
                           neutral and lt / rt (twist, flex, deviation) pose the empty hand
  ls, rs                   elbow swivel offset, + = elbow lifts outwards      le, re  explicit elbow direction, character space
  ground                   0..1: shift the hips so that the lowest body part touches the floor (rolls, falls)
  gl, gr                   finger curl: grip or (thumb, index, grip)       two, dist, flip   left hand on the right-hand weapon
  look                     how much the runtime head tracking may act      cl, cr            extra clavicle raise in degrees
"""
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d
import quat as Q
from skel import B, NB, PAR, Skel, two_bone
from mocap import plant
from pack import Clip, FPS

S = Skel(); rad = np.radians
ARM = S.arm + .10
DEFAULT = dict(h=(0, 0, 0), hr=(0, 0, 0), c=(0, 0, 0), hd=(0, 0, 0), fl=(.13, 0, 4, 0, 0), fr=(-.13, 0, -4, 0, 0), kl=6, kr=6, tl=(0, 0, 0, 0), tr=(0, 0, 0, 0), wl=0, wr=0,
               l=(35, -78, .93), r=(35, -78, .93), lt=(0, 8, 0), rt=(0, 8, 0), ls=0, rs=0, gl=(.4, .35, .45), gr=(.4, .35, .45), two=0, dist=0, look=1, cl=0, cr=0)


def vec(b):
    b = np.asarray(b, float)
    if len(b) == 3: return Q.norm(b)
    y, e = rad(b[0]), rad(b[1]); return np.array([np.sin(y) * np.cos(e), np.sin(e), np.cos(y) * np.cos(e)])


def track(keys, name, T, loop, dur, lag=0.):
    """Interpolated channel at sample times T, or None when it is never keyed."""
    ks = [(t, k[name]) for t, k in keys if name in k]
    if not ks: return None
    t = np.array([a for a, _ in ks], float) + lag; v = np.array([np.atleast_1d(b) for _, b in ks], float)
    if len(ks) == 1: return np.repeat(v, len(T), 0)
    if loop:
        if t[-1] - t[0] > dur - 1e-6: t, v = t[:-1], v[:-1]
        n = len(t); t = np.concatenate([t - dur, t, t + dur]); v = np.concatenate([v] * 3)
        return PchipInterpolator(t, v, axis=0)(T)
    return PchipInterpolator(t, v, axis=0)(np.clip(T, t[0], t[-1]))


def ypr(a): a = rad(a); return Q.mm(Q.ry(a[..., 1]), Q.rx(a[..., 0]), Q.rz(a[..., 2]))


def sph(p, side):
    """(az, el, reach) -> vector in the chest frame."""
    s = 1 if side == 'l' else -1; az, el = rad(p[..., 0]), rad(p[..., 1]); r = p[..., 2] * ARM
    return np.stack([s * np.sin(az) * np.cos(el) * r, np.sin(el) * r, np.cos(az) * np.cos(el) * r], -1)


def unsph(v, side, ref=None):
    s = 1 if side == 'l' else -1; r = np.linalg.norm(v); el = np.degrees(np.arcsin(v[1] / r)); az = np.degrees(np.arctan2(v[0] * s, v[2]))
    if ref is not None: az += 360 * np.round((ref - az) / 360)
    return np.array([az, el, r / ARM])


def hinge(u, f):
    """Frames (upper, lower) of a two-bone limb with a shared hinge axis."""
    x = Q.norm(np.cross(u, f)); return Q.frame(u, np.cross(x, u)), Q.frame(f, np.cross(x, f))


# approximate body radii used by `ground`
BODY = dict(head=.10, chest=.12, upperarm_l=.07, upperarm_r=.07, spine1=.12, hips=.13, calf_l=.06, calf_r=.06, foot_l=.05, foot_r=.05, forearm_l=.045, forearm_r=.045, hand_l=.03, hand_r=.03, toe_l=.03, toe_r=.03)
REST = {}
for _s in 'lr':
    _u, _f = Q.norm(S.O[B['forearm_' + _s]]), Q.norm(S.O[B['hand_' + _s]]); REST[_s] = hinge(_u[None], _f[None])


def solve_arm(side, G, Dc, Pc, u_chest, blade, twist, swivel, craise, info=None, elbow=None):
    """G grip-centre target (T,3) in character space. Returns D for clavicle, upperarm, forearm, hand."""
    s = 1 if side == 'l' else -1; T = len(G); ic, iu, if_, ih = (B[f'{k}_{side}'] for k in ('clavicle', 'upperarm', 'forearm', 'hand'))
    el = np.degrees(np.arcsin(np.clip(u_chest[:, 1], -1, 1))); t = np.clip((el + 25) / 100, 0, 1); up = t * t * (3 - 2 * t) * 30 + np.clip((el + 40) / 40, -1, 0) * 7 + craise
    fw = np.clip(u_chest[:, 2], -.6, 1) * 9 + np.clip(-s * u_chest[:, 0], 0, 1) * 13
    Dk = Q.mm(Dc, Q.ry(rad(-s * fw)), Q.rz(rad(s * up))); Psh = Pc + Q.rot(Dc, S.O[ic]) + Q.rot(Dk, S.O[iu])
    a, b = np.linalg.norm(S.O[if_]), np.linalg.norm(S.O[ih]); so = S.sock[side]['o']; Fu0, Ff0 = REST[side]; fa = Q.norm(S.O[ih])
    pole0 = Q.rot(Dc, np.array([s * .60, -1., -.45])) if elbow is None else elbow; auto = np.zeros(T); Rh = S.R[ih]; thumb = None
    for ps in range(5):
        f = Q.norm(G - Psh)
        for it in range(6):
            if blade is not None:
                # wrist limit: the blade may lean at most 60 degrees along the forearm; when it would line up with it, it passes on the thumb side
                d = np.sum(f * blade, -1, keepdims=True); lim = np.sin(rad(60)); k = lim * .85; d2 = np.where(np.abs(d) > k, np.sign(d) * (k + (lim - k) * np.tanh((np.abs(d) - k) / (lim - k))), d)
                pp = blade - d * f; th = thumb - np.sum(thumb * f, -1, keepdims=True) * f if thumb is not None else pp; w = np.clip(1 - np.linalg.norm(pp, axis=-1, keepdims=True) / .75, 0, 1)
                pp = Q.norm(pp + Q.norm(th) * w * .7); bl = pp * np.sqrt(1 - d2 * d2) + f * d2; Dh = Q.mul(Q.frame(Q.norm(f - np.sum(f * bl, -1, keepdims=True) * bl), bl), Q.inv(Rh))
            else: Dh = None if it == 0 else Dn
            W = G - (Q.rot(Dh, so) if Dh is not None else f * .09)
            ax = Q.norm(W - Psh); pole = Q.rot(Q.aa(ax, rad(s * swivel) + auto), pole0)
            E, W2 = two_bone(Psh, W, a, b, pole, .975); f = Q.norm(W2 - E); u = Q.norm(E - Psh); thumb = Q.rot(Q.mul(hinge(u, f)[1], Q.inv(Ff0)), Q.rot(Rh, [0, 0, 1.]))
            if blade is None:
                _, Ff = hinge(u, f); Df = Q.mul(Ff, Q.inv(Ff0)); tw = rad(twist)  # neutral wrist + manual twist about the forearm, flexion towards the palm, deviation
                hx = Q.rot(Rh, [1., 0, 0]) * (1 if side == 'l' else -1); hz = Q.rot(Rh, [0, 0, 1.])
                Dn = Q.mm(Df, Q.aa(fa, s * tw[:, 0]), Q.aa(hz, -s * tw[:, 1]), Q.aa(hx, s * tw[:, 2]))
        if blade is None: break
        Fu, Ff = hinge(u, f); Df = Q.mul(Ff, Q.inv(Ff0)); tau = 2 * np.arctan2(np.sum(Q.twist(Q.mul(Q.inv(Df), Dh), fa)[:, :3] * fa, -1), Q.twist(Q.mul(Q.inv(Df), Dh), fa)[:, 3]); tau = np.mod(tau + np.pi, 2 * np.pi) - np.pi
        if ps < 4:
            tau = np.unwrap(tau); tau -= 2 * np.pi * np.round(np.median(tau) / (2 * np.pi)); ex = np.sign(tau) * np.clip(np.abs(tau) - rad(70), 0, rad(75)) * .7; auto = np.clip(auto + (gaussian_filter1d(ex, 1.5, mode='nearest') if T > 3 else ex), -rad(55), rad(55))
    Fu, Ff = hinge(u, f); Du = Q.mul(Fu, Q.inv(Fu0)); Df = Q.mul(Ff, Q.inv(Ff0))
    if blade is None: Dh = Dn
    rel = Q.twist(Q.mul(Q.inv(Df), Dh), fa); tau = 2 * np.arctan2(np.sum(rel[:, :3] * fa, -1), rel[:, 3]); tau = np.mod(tau + np.pi, 2 * np.pi) - np.pi
    # forearm share of the wrist twist: periodic in tau (fades out towards half a turn), so a full turn never leaves the forearm wound up
    lim = rad(85); k = np.clip((np.abs(tau) - rad(125)) / rad(55), 0, 1); Df = Q.mul(Df, Q.aa(fa, lim * np.tanh(.6 * tau / lim) * (1 - k * k * (3 - 2 * k))))
    if info is not None: info[side] = dict(tau=np.degrees(tau), stretch=np.linalg.norm(W - Psh, axis=1) / (a + b), auto=np.degrees(auto), dev=None if blade is None else np.degrees(np.arcsin(np.clip(np.sum(f * blade, -1), -1, 1))))
    return Dk, Du, Df, Dh


def solve_leg(side, Dhip, Phip, foot, knee, pole):
    s = 1 if side == 'l' else -1; it, ic, if_, io = (B[f'{k}_{side}'] for k in ('thigh', 'calf', 'foot', 'toe')); H = Phip + Q.rot(Dhip, S.O[it])
    A, F, To = plant(side, foot[:, 0], foot[:, 1], rad(foot[:, 2]), rad(foot[:, 3]), foot[:, 4])
    if pole is None:
        hf = Q.rot(Dhip, [0, 0, 1.]); ff = Q.rot(Q.ry(rad(foot[:, 2])), [0, 0, 1.]); p = Q.norm(Q.norm(hf * [1, .35, 1]) * .5 + ff * .5); pole = Q.rot(Q.ry(rad(s * knee)), p)
    a, b = np.linalg.norm(S.O[ic]), np.linalg.norm(S.O[if_]); K, A2 = two_bone(H, A, a, b, pole, .99)
    # frames: Z = knee direction
    z = Q.norm(K - (H + A2) / 2); r = Q.norm(S.O[ic]); r2 = Q.norm(S.O[if_]); u, v = Q.norm(K - H), Q.norm(A2 - K); far = np.sum(z * z, -1, keepdims=True)
    Dt = Q.mul(Q.frame(u, z), Q.inv(Q.frame(r, [0, 0, 1.]))); Dcf = Q.mul(Q.frame(v, z), Q.inv(Q.frame(r2, [0, 0, 1.])))
    return Dt, Dcf, F, To, np.linalg.norm(A - H, axis=1) / (a + b), A2 - A


def fk_leg(side, Dhip, p):
    s = 1 if side == 'l' else -1; p = rad(p); Dt = Q.mm(Dhip, Q.rz(s * p[:, 1]), Q.rx(-p[:, 0])); Dcf = Q.mul(Dt, Q.rx(p[:, 2])); Df = Q.mul(Dcf, Q.rx(p[:, 3])); return Dt, Dcf, Df, Df


def solve(tr, info=None):
    """tr: dict of (T, k) control tracks -> local pose quaternions (T, NB, 4), hips offset (T, 3), contacts."""
    T = len(tr['h']); D = np.tile(Q.ID, (T, NB, 1)); h = tr['h'].copy(); Dh = ypr(tr['hr']); Dc = ypr(tr['c']); Dhd = ypr(tr['hd'])
    fk = {s: np.clip(tr['w' + s][:, 0], 0, 1) for s in 'lr'}
    # hips drop when a planted leg would be over-stretched
    drop = np.zeros(T)
    for _ in range(3):
        for s in 'lr':
            H = S.P[0] + h - [0, 1, 0] * drop[:, None] + Q.rot(Dh, S.O[B['thigh_' + s]]); A = plant(s, tr['f' + s][:, 0], tr['f' + s][:, 1], rad(tr['f' + s][:, 2]), rad(tr['f' + s][:, 3]), tr['f' + s][:, 4])[0]
            hv2 = np.sum((A - H)[:, [0, 2]] ** 2, 1); v = np.sqrt(np.maximum((S.leg * .985) ** 2 - hv2, .04)); drop += np.maximum(H[:, 1] - A[:, 1] - v, 0) * (1 - fk[s])
    if info is not None: info['drop'] = drop
    h[:, 1] -= gaussian_filter1d(drop, 1.) if T > 3 else drop
    Ph = S.P[0] + h; D[:, 0] = Dh
    rel = Q.log(Q.mul(Q.inv(Dh), Dc)); D1 = Q.mul(Dh, Q.exp(rel * .30)); D2 = Q.mul(Dh, Q.exp(rel * .64)); D[:, 1], D[:, 2], D[:, 3] = D1, D2, Dc
    P1 = Ph + Q.rot(Dh, S.O[1]); P2 = P1 + Q.rot(D1, S.O[2]); Pc = P2 + Q.rot(D2, S.O[3])
    r2 = Q.log(Q.mul(Q.inv(Dc), Dhd)); D[:, 4] = Q.mul(Dc, Q.exp(r2 * .42)); D[:, 5] = Dhd
    G, U = {}, {}
    for s in 'lr':
        sg = 1 if s == 'l' else -1; sh = Pc + Q.rot(Dc, S.O[B['clavicle_' + s]] + S.O[B['upperarm_' + s]]); v = sph(tr[s], s); U[s] = Q.norm(v); G[s] = sh + Q.rot(Dc, v)
    bl = {s: Q.norm(tr[s + 'b']) if tr.get(s + 'b') is not None else None for s in 'lr'}
    for s in 'rl':
        tw = tr[s + 't']; args = [s, G[s], Dc, Pc, U[s], bl[s], tw, tr[s + 's'][:, 0], tr['c' + s][:, 0], info, tr.get(s + 'e')]
        R = solve_arm(*args)
        if s == 'l' and tr['two'].max() > 0:
            w = np.clip(tr['two'][:, 0], 0, 1); g = G['r'] + bl['r'] * tr['dist']; sh = Pc + Q.rot(Dc, S.O[B['clavicle_l']] + S.O[B['upperarm_l']]); u = Q.norm(Q.rot(Q.inv(Dc), g - sh))
            R2 = solve_arm('l', g, Dc, Pc, u, bl['r'] * tr['flip'], tw, tr['ls'][:, 0], tr['cl'][:, 0], info)
            Dk = [Q.slerp(a, b, w) for a, b in zip(R, R2)]; R = Dk
        for k, x in zip(('clavicle', 'upperarm', 'forearm', 'hand'), R): D[:, B[f'{k}_{s}']] = x
    con = {}
    for s in 'lr':
        F = tr['f' + s]; R = solve_leg(s, Dh, Ph, F, tr['k' + s][:, 0], tr.get('p' + s)); L = R[:4]
        if info is not None: info['leg_' + s] = R[4]
        if fk[s].max() > 0: L2 = fk_leg(s, Dh, tr['t' + s]); L = [Q.slerp(a, b, fk[s]) for a, b in zip(L, L2)]
        for k, x in zip(('thigh', 'calf', 'foot', 'toe'), L): D[:, B[f'{k}_{s}']] = x
        v = np.linalg.norm(np.gradient(F[:, :2], 1 / FPS, axis=0), axis=1) if T > 1 else np.zeros(T)
        con[s] = np.clip(1.25 - F[:, 4] / .02, 0, 1) * np.clip(1.5 - v / .25, 0, 1) * (1 - fk[s])
    return Q.norm(Skel.local(D)), h, con


def relax(q, lim, loop, iters=400, acc=40):
    """Spread rotations faster than `lim` degrees per frame over the neighbouring frames; the ends stay put."""
    q = q.copy(); n = len(q); lim = np.radians(lim)
    for _ in range(iters):
        d = Q.log(Q.mul(q[1:], Q.inv(q[:-1]))); a = np.linalg.norm(d, axis=1); ex = np.maximum(a - lim, 0)
        if ex.max() < 1e-3: break
        step = d * (ex / np.maximum(a, 1e-9) * .3)[:, None]; mv = np.zeros((n, 3)); mv[:-1] += step; mv[1:] -= step
        if not loop: mv[0] = mv[-1] = 0
        q = Q.norm(Q.mul(Q.exp(mv), q))
    for _ in range(120):  # round off velocity corners sharper than `acc` degrees per frame^2
        d = Q.log(Q.mul(q[1:], Q.inv(q[:-1]))); dd = d[1:] - d[:-1]; a = np.linalg.norm(dd, axis=1); ex = np.maximum(a - np.radians(acc), 0)
        if ex.max() < 1e-2: break
        q[1:-1] = Q.norm(Q.mul(Q.exp(dd * (ex / np.maximum(a, 1e-9) * .22)[:, None]), q[1:-1]))
    return q


def limit_arms(q, h, loop, lim=(52, 50, 58)):
    """No joint of an arm may flip within a frame; the hand keeps its orientation in space (blade path) as far as possible."""
    q = Q.norm(q)
    for s in 'lr':
        iu, if_, ih = (B[f'{k}_{s}'] for k in ('upperarm', 'forearm', 'hand')); D = S.fk(q, h)[0][:, ih]
        q[:, iu], q[:, if_] = relax(q[:, iu], lim[0], loop), relax(q[:, if_], lim[1], loop); F = S.fk(q, h)[0][:, if_]; q[:, ih] = relax(Q.mul(Q.inv(F), D), lim[2], loop)
    return q


def clip(name, keys, dur=None, marks=None, loop=False, lag=None, v=(0, 0), ch=None, base=None, report=True, post=None):
    """marks: wind-up / active / recovery durations in seconds (keys in phase units 0..3), or dur with keys in 0..1."""
    if marks: m = np.concatenate([[0], np.cumsum(marks)]); total = m[-1]; tm = lambda p: np.interp(p, np.arange(len(m)), m)
    else: total = dur or 1 / FPS; m = [0, total]; tm = lambda p: p * total
    keys = [(tm(p), dict(k)) for p, k in keys]; n = 1 if len(keys) == 1 else int(round(total * FPS)) + (0 if loop else 1); T = np.arange(n) / FPS * (1 if loop or n == 1 else total * FPS / (n - 1)); lag = lag or {}
    first = keys[0][1]
    for k, d in {**DEFAULT, **(base or {})}.items():
        if not any(k in x for _, x in keys) and not (k in ('l', 'r') and any(k + 'w' in x or k + 'c' in x for _, x in keys)): first[k] = d
    for _, k in keys:
        for b in ('lb', 'rb'):
            if b in k and k[b] is not None: k[b] = vec(k[b])
        for g in ('gl', 'gr'):
            if g in k and np.ndim(k[g]) == 0: k[g] = (min(k[g], 1) * .95, k[g], k[g])
    # character-space hand keys need the torso at their time
    tk = np.array([t for t, _ in keys]); body = {c: track(keys, c, tk, loop, total, lag.get(c, 0)) for c in ('h', 'hr', 'c')}; Dh, Dc = ypr(body['hr']), ypr(body['c']); rel = Q.log(Q.mul(Q.inv(Dh), Dc))
    Pc = S.P[0] + body['h'] + Q.rot(Dh, S.O[1]) + Q.rot(Q.mul(Dh, Q.exp(rel * .30)), S.O[2]) + Q.rot(Q.mul(Dh, Q.exp(rel * .64)), S.O[3])
    for s in 'lr':
        ref = None
        for i, (_, k) in enumerate(keys):
            if s + 'w' in k:
                sh = Pc[i] + Q.rot(Dc[i], S.O[B['clavicle_' + s]] + S.O[B['upperarm_' + s]]); k[s] = unsph(Q.rot(Q.inv(Dc[i]), np.array(k[s + 'w'], float) - sh), s, ref)
            elif s + 'c' in k: k[s] = k[s + 'c']
            elif s in k: k[s] = unsph(Q.rot(Q.inv(Dc[i]), sph(np.array(k[s], float), s)), s, ref)
            if s in k: ref = k[s][0]
    tr = {c: track(keys, c, T, loop, total, lag.get(c, 0)) for c in list(DEFAULT) + ['lb', 'rb', 'pl', 'pr', 'le', 're', 'ground']}; tr['flip'] = next((k['flip'] for _, k in keys if 'flip' in k), 1)
    info = {}; q, h, con = solve(tr, info)
    if tr['ground'] is not None:
        g = np.clip(tr['ground'][:, 0], 0, 1); D, P = S.fk(q, h); low = np.min([P[:, B[b], 1] - r for b, r in BODY.items()], 0); dy = -low * g; dy = gaussian_filter1d(dy, 1., mode='nearest') if n > 3 else dy; h = h + dy[:, None] * [0, 1, 0]
    if n > 3: q = limit_arms(q, h, loop)
    if report:
        w = []
        for s in 'lr':
            a = info.get(s)
            if a is None: continue
            if a['stretch'].max() > 1.03: w.append(f"{s} overreach {a['stretch'].max():.2f}@{T[a['stretch'].argmax()]:.2f}")
            if np.abs(a['tau']).max() > 100: w.append(f"{s} twist {a['tau'][np.abs(a['tau']).argmax()]:.0f}@{T[np.abs(a['tau']).argmax()]:.2f}")
            if a['dev'] is not None and np.abs(a['dev']).max() > 72: w.append(f"{s} wrist {a['dev'][np.abs(a['dev']).argmax()]:.0f}@{T[np.abs(a['dev']).argmax()]:.2f}")
        if info['drop'].max() > .04: w.append(f"hips dropped {info['drop'].max():.2f}@{T[info['drop'].argmax()]:.2f}")
        dq = np.degrees(np.linalg.norm(Q.log(Q.mul(q[1:], Q.inv(q[:-1]))), axis=-1)) if len(q) > 2 else np.zeros((1, NB)); j = np.unravel_index(dq.argmax(), dq.shape)
        if dq.max() > 75: from skel import BONES; w.append(f'fast {BONES[j[1]]} {dq.max():.0f} deg/frame@{T[j[0]]:.2f}')
        print(f'{name:18s} {total:.2f}s', '; '.join(w))
    c = dict(contactL=con['l'], contactR=con['r'], look=np.clip(tr['look'][:, 0], 0, 1), twoHand=np.clip(tr['two'][:, 0], 0, 1), handDist=tr['dist'][:, 0], lockFeet=1)
    for s, U in (('l', 'L'), ('r', 'R')):
        for i, f in enumerate(('thumb', 'index', 'grip')): c[f + U] = np.clip(tr['g' + s][:, i], 0, 1.25)
    c.update(ch or {}); return Clip(name, q, h, loop, [float(x) for x in m] if not loop else None, v, c)
