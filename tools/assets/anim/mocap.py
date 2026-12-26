"""CMU motion capture -> reference skeleton: retarget by global rotation deltas, cut clean loops, lock feet during contacts."""
import os
import numpy as np
from scipy.ndimage import gaussian_filter1d
import quat as Q
from bvh import Bvh
from skel import BONES, NB, B, PAR, Skel, two_bone

CMU = os.environ.get('CMU_DIR', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cmu'))
SRC = dict(hips='Hips', spine1='LowerBack', spine2='Spine', chest='Spine1', neck='Neck1', head='Head',
           clavicle_l=None, upperarm_l='LeftArm', forearm_l='LeftForeArm', hand_l='LeftHand', clavicle_r=None, upperarm_r='RightArm', forearm_r='RightForeArm', hand_r='RightHand',
           thigh_l='LeftUpLeg', calf_l='LeftLeg', foot_l='LeftFoot', toe_l=None, thigh_r='RightUpLeg', calf_r='RightLeg', foot_r='RightFoot', toe_r=None)
NEXT = dict(upperarm_l='LeftForeArm', forearm_l='LeftHand', upperarm_r='RightForeArm', forearm_r='RightHand',
            thigh_l='LeftLeg', calf_l='LeftFoot', thigh_r='RightLeg', calf_r='RightFoot')
TNEXT = dict(upperarm_l='forearm_l', forearm_l='hand_l', upperarm_r='forearm_r', forearm_r='hand_r', thigh_l='calf_l', calf_l='foot_l', thigh_r='calf_r', calf_r='foot_r')
S = Skel()


class Motion:
    """Pose track: D (T, NB, 4) global deltas, h (T, 3) hips offset from rest in metres (reference skeleton), dt."""
    def __init__(s, D, h, dt): s.D, s.h, s.dt = D, h, dt
    @property
    def n(s): return len(s.D)
    def q(s): return Q.norm(Skel.local(s.D))
    def pos(s): return S.fk(s.q(), s.h)[1]
    def cut(s, a, b): return Motion(s.D[a:b].copy(), s.h[a:b].copy(), s.dt)
    def yawed(s, ang):
        r = Q.ry(ang); h0 = S.P[0]; return Motion(Q.mul(r, s.D), Q.rot(r, s.h + h0 * [1, 0, 1]) - h0 * [1, 0, 1], s.dt)
    def mirrored(s):
        D = s.D * np.array([1., -1, -1, 1]); ix = [B[b[:-2] + ('_r' if b.endswith('_l') else '_l')] if b[-2:] in ('_l', '_r') else B[b] for b in BONES]
        return Motion(D[:, ix], s.h * [-1, 1, 1], s.dt)


def load(name):
    b = Bvh(f'{CMU}/{name}.bvh'); i = b.ix; T = b.n - 1; D = np.zeros((T, NB, 4))
    for k, bone in enumerate(BONES):
        src = SRC[bone]
        if not src: continue
        g0 = b.q[0, i[src]]; g = b.q[1:, i[src]]; d = Q.mul(g, Q.inv(g0))
        if bone in NEXT:  # align bone directions of the two rest poses
            d0 = Q.rot(g0, b.off[i[NEXT[bone]]]); d = Q.mul(d, Q.between(S.O[B[TNEXT[bone]]], d0))
        elif bone[:4] == 'hand': d = Q.mul(d, Q.between(S.P[B[bone]] - S.P[B['forearm' + bone[-2:]]], [1. if bone[-1] == 'l' else -1, -.14, 0]))
        elif bone[:4] == 'foot':  # match the heading of the foot only; pitch is calibrated during stance
            s = bone[-1]; tb = {'l': 'LeftToeBase', 'r': 'RightToeBase'}[s]; d0 = Q.rot(g0, b.off[i[tb]]); r0 = S.O[B['toe_' + s]]
            d = Q.mul(d, Q.ry(np.arctan2(d0[0], d0[2]) - np.arctan2(r0[0], r0[2])))
        D[:, k] = d
    leg = np.linalg.norm(b.off[i['LeftLeg']]) + np.linalg.norm(b.off[i['LeftFoot']])
    h = b.p[1:, i['Hips']] * (S.leg / leg); h = h - S.P[0]
    m = Motion(D, h, b.dt); clav(m); toes(m); return m


def clav(m, amt=.30):
    """CMU has no clavicles: let them follow the elevation / reach of the upper arm."""
    ch = m.D[:, B['chest']]
    for s, sg in (('l', 1), ('r', -1)):
        u = Q.rot(Q.mul(Q.inv(ch), m.D[:, B['upperarm_' + s]]), Q.norm(S.O[B['forearm_' + s]])); el = np.arcsin(np.clip(u[:, 1], -1, 1))
        up = np.where(el > -.7, (el + .7) * amt, (el + .7) * .22); fw = np.clip(u[:, 2], -1, 1) * .22
        m.D[:, B['clavicle_' + s]] = Q.mm(ch, Q.ry(-sg * fw), Q.rz(sg * up))


def toes(m):
    for s in 'lr': m.D[:, B['toe_' + s]] = m.D[:, B['foot_' + s]]


def resample(m, t):
    """Sample at fractional frame indices t."""
    t = np.clip(t, 0, m.n - 1); i = np.minimum(t.astype(int), m.n - 2); f = t - i
    a, b = m.D[i], m.D[i + 1]; b = np.where(np.sum(a * b, -1, keepdims=True) < 0, -b, b)
    return Motion(Q.norm(a + (b - a) * f[:, None, None]), m.h[i] + (m.h[i + 1] - m.h[i]) * f[:, None], None)


def smooth(m, sig):
    if sig <= 0: return m
    q = Q.unroll(m.D); return Motion(Q.norm(gaussian_filter1d(q, sig, axis=0, mode='nearest')), gaussian_filter1d(m.h, sig, axis=0, mode='nearest'), m.dt)


def heading(m):
    """Mean facing yaw from the hip axis."""
    f = Q.rot(m.D[:, 0], [0, 0, 1.]); return np.arctan2(f[:, 0].mean(), f[:, 2].mean())


def strikes(m, s='l', axis=2):
    """Frames where foot s is furthest along the travel direction relative to the hips (just before heel strike)."""
    P = m.pos(); d = gaussian_filter1d(P[:, B['foot_' + s], axis] - P[:, 0, axis], 3); ix = [i for i in range(2, len(d) - 2) if d[i] >= d[i - 1] and d[i] > d[i + 1]]
    out = []
    for i in ix:
        if d[i] < np.percentile(d, 75): continue
        if out and i - out[-1] < .3 / m.dt: 
            if d[i] > d[out[-1]]: out[-1] = i
        else: out.append(i)
    return out


def cycle(m, a, b, N):
    return resample(m, a + (b - a) * np.arange(N + 1) / N)


def close(c):
    """Make an N+1 sample cycle periodic by distributing the end mismatch; returns N samples. Horizontal hip travel is removed."""
    N = c.n - 1; t = np.arange(N + 1) / N
    e = Q.log(Q.mul(c.D[0], Q.inv(c.D[-1]))); D = Q.mul(Q.exp(e[None] * (t - .5)[:, None, None]), c.D); h = c.h - (c.h[-1] - c.h[0])[None] * (t - .5)[:, None]
    return Motion(Q.norm(D[:-1]), h[:-1], c.dt)


def average(cs, w=None):
    D = np.stack([c.D for c in cs]); h = np.stack([c.h - [c.h[:, 0].mean(), 0, c.h[:, 2].mean()] for c in cs]); w = np.ones(len(cs)) if w is None else np.array(w, float)
    return Motion(Q.mean(D, w), np.average(h, 0, w), cs[0].dt)


def symmetrise(c, k=1.):
    """Blend with the mirrored half-shifted cycle: removes limps of a single capture."""
    m = c.mirrored(); n = c.n // 2; r = Motion(np.roll(m.D, n, 0), np.roll(m.h, n, 0), c.dt); return average([c, r], [1 - k / 2, k / 2])


# --- feet ---------------------------------------------------------------------------------------------------------------
def plant(side, x, z, yaw, pitch, lift=0.):
    """World ankle position and rotation deltas (foot, toe) for a foot whose flat ankle projection is (x, z)."""
    x, z, yaw, pitch, lift = np.broadcast_arrays(*[np.asarray(a, float) for a in (x, z, yaw, pitch, lift)])
    ry = Q.ry(yaw); up = np.maximum(pitch, 0); dn = np.minimum(pitch, 0)
    ball = S.O[B['toe_' + side]] * [1, 1, 1]; a0 = np.array([0, S.ankle_h, 0]); sole_ball = np.array([ball[0], 0, ball[2]])
    fd = Q.norm(sole_ball)  # foot direction on the ground
    ax = np.cross([0, 1., 0], fd)  # pitch axis (heel up = +)
    q = Q.mul(ry, Q.aa(ax, up + dn))
    heel = S.heel * [1, 0, 1]
    ru, rd = Q.aa(ax, up), Q.aa(ax, dn)
    p = np.where((pitch > 0)[..., None], sole_ball + Q.rot(ru, a0 - sole_ball), heel + Q.rot(rd, a0 - heel))
    P = Q.rot(ry, p) + np.stack([x, lift, z], -1)
    toe = Q.mul(ry, Q.aa(ax, np.where(pitch > 0, np.maximum(up - .9, 0), dn)))  # toes stay flat while the heel lifts
    return P, q, toe


def foot_angles(m, s):
    """Yaw and pitch of the foot (relative to flat rest) per frame."""
    f = Q.rot(m.D[:, B['foot_' + s]], Q.norm(S.O[B['toe_' + s]] * [1, 0, 1])); return np.arctan2(f[:, 0], f[:, 2]) - np.arctan2(S.O[B['toe_' + s]][0], S.O[B['toe_' + s]][2]), -np.arcsin(np.clip(f[:, 1], -1, 1))


def leg_ik(m, s, A, Dfoot, Dtoe, knee=None):
    """Solve one leg to ankle positions A keeping the captured knee direction."""
    D, P = m.D, m.pos(); t, c, f, o = B['thigh_' + s], B['calf_' + s], B['foot_' + s], B['toe_' + s]; H = P[:, t]
    r = Q.between(P[:, f] - H, A - H); pole = Q.rot(Q.mul(r, D[:, t]), [0, 0, 1.]) if knee is None else knee
    K, A2 = two_bone(H, A, np.linalg.norm(S.O[c]), np.linalg.norm(S.O[f]), pole)
    dt = Q.mul(r, D[:, t]); D[:, t] = Q.mul(Q.between(Q.rot(dt, S.O[c]), K - H), dt)
    dc = Q.mul(D[:, t], Q.mul(Q.inv(dt), Q.mul(r, D[:, c]))); D[:, c] = Q.mul(Q.between(Q.rot(dc, S.O[f]), A2 - K), dc)
    D[:, f] = Dfoot; D[:, o] = Dtoe


def lerp_ang(a, b, t): return a + (np.mod(b - a + np.pi, 2 * np.pi) - np.pi) * t


def fix_cycle(c, travel, thr=(.055, .9), verbose='', flat_yaw=None, width=0., contact=None, lift=1., maxpitch=1.1):
    """Ground a periodic cycle whose hips travel at `travel` (x, z) m/s: detect stances, lock feet to the ground, returns (motion, contacts (N,2), travel)."""
    N = c.n; T = N * c.dt; P = c.pos(); info = {}; t3 = np.arange(3 * N)
    # contact = foot low and moving at the common stance velocity
    vel = {}; hgt = {}
    for s in 'lr':
        a = P[:, B['foot_' + s]]; y, p = foot_angles(c, s); info[s] = [a, y, p]
        ball = a + Q.rot(c.D[:, B['foot_' + s]], S.O[B['toe_' + s]]); mid = np.where((p > .25)[:, None], ball, a); hgt[s] = np.minimum(a[:, 1] - S.ankle_h, ball[:, 1] - S.ball_h)
        v = (np.roll(ball, -1, 0) - np.roll(ball, 1, 0)) / (2 * c.dt); va = (np.roll(a, -1, 0) - np.roll(a, 1, 0)) / (2 * c.dt); vel[s] = np.where((np.linalg.norm(v, axis=1) < np.linalg.norm(va, axis=1))[:, None], v, va)
    low = np.concatenate([hgt[s] for s in 'lr']); g0 = np.percentile(low, 8)
    V = -np.asarray(travel, float); mask = {s: hgt[s] < g0 + thr[0] for s in 'lr'}
    con = np.zeros((N, 2), bool)
    for k, s in enumerate('lr'):
        m = mask[s] & (np.linalg.norm(vel[s][:, [0, 2]] - V, axis=1) < thr[1])
        if contact is not None: m = contact[k]
        # keep only the longest run (periodic) and fill holes
        d = np.concatenate([m] * 3)
        runs = []; i = 0
        while i < 3 * N:
            if d[i]:
                j = i
                while j + 1 < 3 * N and (d[j + 1] or (j + 3 < 3 * N and (d[j + 2] or d[j + 3]))): j += 1
                runs.append((i, j)); i = j + 1
            else: i += 1
        runs = [r for r in runs if N <= r[0] < 2 * N]; r = max(runs, key=lambda r: r[1] - r[0]); info[s].append(r); con[np.arange(r[0], r[1] + 1) % N, k] = True
    out = Motion(c.D.copy(), c.h.copy(), c.dt); res = {}
    # flat pitch calibration + stance anchors
    lows = []
    for s in 'lr':
        a, y, p, (i0, i1) = info[s]; mid = np.arange(i0 + (i1 - i0) // 4, i0 + (i1 - i0) * 6 // 10 + 1) % N; res[s] = p0 = np.median(p[mid]); lows.append(a[mid, 1].mean())
    pc = .5 * (res['l'] + res['r'])
    out.h[:, 1] += S.ankle_h - np.mean(lows)  # hips so that the mid-stance ankle is at its rest height
    slide = {}
    for s in 'lr':
        a, y, p, (i0, i1) = info[s]; a = a.copy(); a[:, 1] += S.ankle_h - np.mean(lows); a[:, 0] += width * (1 if s == 'l' else -1)
        idx = np.arange(i0, i1 + 1); L = len(idx); pi = p[idx % N] - pc; tt = (idx - i0) * c.dt
        u = np.linspace(0, 1, L)
        pit = np.where(u < .5, np.minimum(pi, 0.), np.maximum(pi, 0.)); pit = np.clip(np.where(np.abs(pit) < .06, pit * np.abs(pit) / .06, pit), -.45, maxpitch)
        yaw0 = np.median(y[idx % N]) if flat_yaw is None else flat_yaw * (1 if s == 'l' else -1)
        # anchor: ground point of the flat foot in world space, from the captured ankle with the pivot model removed
        P0, _, _ = plant(s, np.zeros(L), np.zeros(L), yaw0, pit); w = np.exp(-((u - .4) / .25) ** 2)
        gx = np.average(a[idx % N, 0] - V[0] * tt - P0[:, 0], weights=w); gz = np.average(a[idx % N, 2] - V[1] * tt - P0[:, 2], weights=w)
        A, F, To = plant(s, gx + V[0] * tt, gz + V[1] * tt, yaw0, pit)
        dA = A - a[idx % N]; slide[s] = np.abs(dA).max()
        # swing: spread the residual offsets smoothly between toe-off and the next strike; keep the captured foot rotation
        A_all = a.copy(); y_all = y.copy(); p_all = p - pc; toe_all = np.zeros(N)
        n2 = N - L; sw = (i1 + 1 + np.arange(n2)); k = (np.arange(n2) + 1) / (n2 + 1); k = k * k * (3 - 2 * k)
        A_all[sw % N] = a[sw % N] + dA[-1] * (1 - k)[:, None] + dA[0] * k[:, None]
        y_all[idx % N] = yaw0; p_all[idx % N] = pit; A_all[idx % N] = A; m = np.zeros(N, bool); m[sw % N] = True; cap = c.D[:, B['foot_' + s]]
        # swing rotation stays in quaternions (yaw/pitch is singular when the toes point down behind the runner): capture + blended end corrections
        c1 = Q.mul(F[-1:], Q.inv(cap[idx[-1:] % N])); c0 = Q.mul(F[:1], Q.inv(cap[idx[:1] % N])); c0 = np.where((c0 * c1).sum(-1, keepdims=True) < 0, -c0, c0)
        _, Fs, _ = plant(s, 0, 0, y_all, p_all); Fs = np.array(Fs); Fs[sw % N] = Q.mul(Q.slerp(np.repeat(c1, n2, 0), np.repeat(c0, n2, 0), k), cap[sw % N])
        fo = S.O[B['toe_' + s]]; tip = Q.rot(Fs, fo); dn = np.maximum(-tip[:, 1] + fo[1], 0); up = np.maximum(tip[:, 1] - fo[1], 0)
        toe_curl = np.where(p_all > 0, np.minimum(p_all, .9), 0); toe_curl[sw % N] = min(max(pit[-1], 0), .9) * (1 - np.minimum(k * 1.6, 1)) ** 2
        Ft = Q.mul(Fs, Q.rx(-toe_curl))
        # never let the swinging sole dip under the floor
        need = S.ankle_h + dn * .75 + .4 * up
        low = np.maximum(need - A_all[:, 1], 0); A_all[:, 1] += np.where(m, low, 0)
        if lift != 1: A_all[sw % N, 1] = need[sw % N] + (A_all[sw % N, 1] - need[sw % N]) * lift
        A_all[:, 1] = np.where(m, gaussian_wrap(A_all[:, 1], .8), A_all[:, 1])
        res[s] = (A_all, Fs, Ft)
    # hip height: drop when a stance leg would overstretch
    H = S.P[0] + out.h; Lmax = S.leg * .988; drop = np.zeros(N)
    for it in range(3):
        for k, s in enumerate('lr'):
            hp = H + Q.rot(out.D[:, 0], S.O[B['thigh_' + s]]) - [0, 1, 0] * drop[:, None]; A = res[s][0]; hv = np.linalg.norm((A - hp)[:, [0, 2]], axis=1); vmax = np.sqrt(np.maximum(Lmax ** 2 - hv ** 2, .01))
            ex = np.maximum(hp[:, 1] - A[:, 1] - vmax, 0) * np.where(con[:, k], 1, .7); drop = np.maximum(drop, drop + ex)
    out.h[:, 1] -= gaussian_wrap(drop, 1.6)
    for s in 'lr': leg_ik(out, s, *res[s])
    if verbose: print(f"{verbose}: T={T:.2f}s travel=({-V[0]:+.2f},{-V[1]:+.2f}) m/s norm {np.hypot(*V) / S.leg:.2f} contact l={con[:, 0].mean():.2f} r={con[:, 1].mean():.2f} slidefix l={slide['l']:.3f} r={slide['r']:.3f} hipdrop {drop.max():.3f} hipY {out.h[:, 1].mean():+.3f}")
    return out, con, -V


def gaussian_wrap(x, s): return gaussian_filter1d(x, s, axis=0, mode='wrap')


def roll(c, k): return Motion(np.roll(c.D, -k, 0), np.roll(c.h, -k, 0), c.dt)


def planted(m, verbose='', yaw=None, spread=1.):
    """Idle-type clip: both feet never move. Feet go to their mean position, flat; legs re-solved."""
    P = m.pos(); lows = [P[:, B['foot_' + s], 1].mean() for s in 'lr']; m = Motion(m.D.copy(), m.h.copy(), m.dt); m.h[:, 1] += S.ankle_h - np.mean(lows); P = m.pos(); mid = .5 * (P[:, B['foot_l']].mean(0) + P[:, B['foot_r']].mean(0))
    m.h[:, 0] -= mid[0]; m.h[:, 2] -= mid[2]; tg = {}
    for s in 'lr':
        a = P[:, B['foot_' + s]].mean(0) - mid; y = foot_angles(m, s)[0]; y0 = np.median(y) if yaw is None else yaw[0 if s == 'l' else 1]
        tg[s] = plant(s, np.full(m.n, a[0] * spread), np.full(m.n, a[2] * spread), np.full(m.n, y0), np.zeros(m.n))
        if verbose: print(f'{verbose} foot {s}: {a.round(3)} yaw {np.degrees(y0):.0f}')
    drop = np.zeros(m.n)
    for s in 'lr':
        hp = S.P[0] + m.h + Q.rot(m.D[:, 0], S.O[B['thigh_' + s]]); d = tg[s][0] - hp; hv = np.hypot(d[:, 0], d[:, 2]); drop = np.maximum(drop, hp[:, 1] - S.ankle_h - np.sqrt((S.leg * .985) ** 2 - hv ** 2))
    m.h[:, 1] -= gaussian_filter1d(drop, 12)
    for s in 'lr': leg_ik(m, s, *tg[s])
    return m


def loopify(m, xf):
    """Turn a long take into a loop by cross-fading its last xf frames with the frames before the start: returns n - xf frames."""
    n = m.n - xf; w = np.arange(xf) / xf; w = w * w * (3 - 2 * w); D = m.D[xf:].copy(); h = m.h[xf:].copy()
    a, b = m.D[n:], m.D[:xf]; D[n - xf:] = Q.slerp(a, b, np.broadcast_to(w[:, None], a.shape[:2])); h[n - xf:] = m.h[n:] * (1 - w[:, None]) + m.h[:xf] * w[:, None]
    return Motion(D, h, m.dt)
