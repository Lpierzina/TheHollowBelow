"""Nyra Voss, shadowblade."""
import numpy as np
import geo, mats, rig as R, people, head, wear, hair, orn
from geo import M, sstep, nrm
from wear import Env, plate, PI, noise3, uniform
from bake import Build, FLAT

FLAT.update(n_suit=((.022, .021, .024), .7, 0), n_leg=((.018, .017, .019), .7, 0), n_vest=((.030, .022, .020), .55, 0), n_soft=((.05, .032, .025), .6, 0), n_strap=((.055, .030, .018), .55, 0), n_belt=((.055, .030, .018), .55, 0), n_bronze=((.30, .17, .07), .4, 1), n_iron=((.25, .24, .23), .4, 1),
            n_boot=((.022, .018, .018), .55, 0), n_sole=((.012, .01, .01), .8, 0), n_cloak=((.040, .028, .045), .95, 0), n_rope=((.22, .15, .08), .9, 0), n_glove=((.02, .016, .016), .6, 0), n_scarf=((.07, .028, .045), .95, 0), n_skin=((.5, .32, .24), .5, 0), n_eye=((.7, .65, .6), .1, 0))


def materials():
    L, C, T = mats.leather, mats.cloth, mats.metal; kn = orn.tex('knot', orn.knot()); sc = orn.tex('scroll', orn.scroll())
    return dict(suit=C('n_suit', '#34313a', '#17161b', .9, 'twill', wear=.5, dirt=.3), leg=L('n_leg', '#2c2a2e', '#141316', wear=.55, grain=1.2, dirt=.5), vest=L('n_vest', '#3d2f2b', '#1a1413', stitch=.005, wear=.75, thread='#8a6a4a'), soft=L('n_soft', '#54392b', '#251814', stitch=.004, wear=.7),
                strap=L('n_strap', '#5a3a26', '#28180f', strap=.026, wear=.75), belt=L('n_belt', '#4a2f20', '#20130c', strap=.044, wear=.8), bronze=T('n_bronze', '#a8763f', '#5d3b1f', rough=.36, border=(kn, .085, .016, .0011, None), hammered=.35, patina='#26382e', dirt=.9), plain=T('n_plain', '#a07040', '#5a3a20', rough=.38, hammered=.3, patina='#26382e'),
                iron=T('n_iron', '#7d7b78', rough=.38), boot=L('n_boot', '#302a2a', '#151212', wear=.7, dirt=.8), sole=L('n_sole', '#1f1a18', '#0d0b0a', wear=.4, dirt=1.), cloak=C('n_cloak', '#4a3a52', '#211a27', .8, 'wool', dirt=.7, stitch=.010, thread='#6d5a70'), rope=C('n_rope', '#b89c74', '#75603f', 2., 'plain', fray=0, dirt=.25), glove=L('n_glove', '#332826', '#171111', stitch=.0035, wear=.65), scarf=C('n_scarf', '#6b3b4c', '#321a24', .9, 'wool'))


def build(flat=False):
    B = wear.Body(people.make('nyra')); J = B.J; b = Build('nyra', .625); m = materials(); hp, ch, nk = J['hips'], J['chest'], J['neck']
    tail = J['head'] + [0, .165, -.098]; B.chains = wear.body_chains(B, [.20, .20, .20, .18], ([.15, .15], [.15, .15]), (tail, [.17, .17, .16]), cx=.115, fx=(.09, .08)); B.setup(R.bone_list(B.h, B.chains))
    o = wear.Outfit(B, b, m, shrink=-.075, mask=wear.default_mask(B, .3, 1., .8)); o.sleeves('suit', 2300); o.trousers('leg', 2900, top=.06, end=.42); o.torso(.0085); st = o.st
    # tall fitted boots with bronze-edged knee guard
    o.shoes('boot', 'sole', top=.70, tris=1700, off=.0070, wrinkle=.8, slim=.6, toe=.8)
    sk0 = mats.plain('n_skin0', '#c09a80'); o.hands('glove', sk0, cut=.40)
    vest = o.vest(arm=-.018, neck=.074, hip=.020, crease=.0014); b.add('vest', geo.shell(vest, .0045, .015), m['vest'], 2900)
    env, ty = o.env, o.ty
    # corset panels: layered front, side seams and lacing down the back
    fr_ = plate(env, (-.62, .62), (ty(hp[1] + .02), ty(ch[1] + .075)), .0065, .004, lambda u, v: np.minimum(1 - np.abs(u) ** 6, 1.0 - v - .22 * (1 - np.abs(u)) ** 1.5 * 0 - .16 * np.abs(u) ** 2), lambda u, v: .0035 * np.exp(-(u / .07) ** 2) + .002 * np.exp(-((np.abs(u) - .5) / .05) ** 2), n=(44, 40)); b.add('corset', fr_, m['soft'], 620)
    lace = []
    for i in range(7):
        y = hp[1] + .055 + i * .030
        for s in (1, -1): p = env.p(np.linspace(-.075, .075, 8) * s, np.linspace(ty(y), ty(y + .026), 8), .0135 + .0015 * s); lace.append(geo.tube(p, .0021, 5))
    b.add('lacing', geo.join(lace), m['strap'], 500); eyel = [wear.stud(.0042).xf(wear.frame_m(*env.frame(s * .085, ty(hp[1] + .055 + i * .030), .0125)[:0:-1]), env.frame(s * .085, ty(hp[1] + .055 + i * .030), .0125)[0]) for i in range(8) for s in (1, -1)]; b.add('eyelets', geo.join(eyel), m['plain'], 380)
    # high collar
    col = Env(geo.bvh(B.mesh), nk + [0, -.045, -.004], nk + [0, .055, .012], [0, 0, 1.], rmax=.16, smooth=(2, 2), gap=.009); cl = plate(col, (.22, 2 * PI - .22), (.0, .86), lambda u, v: .004 + .012 * v ** 2, .004, lambda u, v: np.minimum(1 - np.abs(u) ** 14, 1.0 - v - .16 * np.abs(u) ** 8), n=(70, 16)); b.add('collar', cl, m['vest'], 520, w=lambda p: neckw(B, p))
    # belts: main belt, slung hip belt, crossed harness with a ring
    pa, N = o.belt([o.core, fr_], hp[1] + .055, 'belt', .044, .006, .004, bk=dict(w=.056, h=.054, r=.0042, mat='plain')); mainb = (pa, N)
    legs = geo.clip(st, np.minimum(hp[1] + .12 - st.v[:, 1], .27 - o.ax[:, 0])); pa2, N2 = o.belt([o.core, legs, fr_], 0, 'belt', .034, .005, .010, tilt=(.24, 1, .08), name='sling', p=[0, hp[1] - .005, 0], bk=dict(at=[.35, 0, 1], w=.044, h=.044, r=.0036, mat='iron'))
    for nm, s in (('harL', 1), ('harR', -1)): sp, p_, n_ = wear.hull_strap([o.core, fr_], [0, ch[1] + .045, 0], [.84 * s, .54, 0], .026, .0045, .004); b.add(nm, sp, m['strap'], 400); i = wear.at_angle(p_, n_, [.42 * s, -.2, 1]); f = wear.frame_at(p_, n_, i); b.add(nm + '_bk', wear.place(wear.buckle(.032, .034, .0028), f[0] + f[2] * .0035, *f[1:]), m['plain'], 170)
    for th, y_ in ((0, ch[1] + .045), (PI, ch[1] + .045)): p, n_, u = env.frame(th, ty(y_), .018); b.add(f'ring{th:.0f}', wear.ring(.021, .0036).xf(wear.frame_m(u, n_), p), m['plain'], 220)
    # hip flaps: split leather skirts left/right
    se = o.skirt_env([o.core], hp[1] + .055, .34, .10); sw = wear.skirt_w(B, .04, .035, .92, .065, .40)
    for i, (a, h_, y1) in enumerate(((1.02, .46, .80), (-1.02, .46, .80), (1.95, .50, .95), (-1.95, .50, .95), (PI, .42, .72))): g = plate(se, (a - h_, a + h_), (.02, y1), .006 + .003 * (i % 2), .0042, lambda u, v, a=a: np.minimum(1 - np.abs(u) - .01, 1 - v - .22 * np.abs(u - np.sign(a) * .35 * (i < 4)) ** 1.6), lambda u, v: .006 * (1 - u * u) * v + .010 * v * v, n=(22, 30), inner=None); b.add(f'flap{i}', g, m['vest'] if i < 4 else m['soft'], 340, w=sw)
    # --- arms: bracers with bronze plates, asymmetric pauldrons
    for sd in 'lr':
        k = 1 if sd == 'l' else -1; am = o.arm(sd); ae = Env(geo.bvh(am, B.mesh), J['forearm_' + sd], J['hand_' + sd], np.array([.64 * k, .76, 0]), rmax=.09, smooth=(3, 3), convex=.3)
        br = plate(ae, (0, 2 * PI), (.20, .97), .0045, .0035, n=(48, 24), close=True); b.add('bracer_' + sd, br, m['vest'], 420, w='forearm_' + sd)
        for i, (t0, t1, wd) in enumerate(((.26, .60, 1.15), (.52, .93, 1.02))): g = plate(ae, (-wd, wd), (t0, t1), .0125 - .003 * i, .0036, lambda u, v: np.minimum(1 - np.abs(u) ** 5, v + .02 - .20 * np.abs(u) ** 2 if i == 0 else 1.0 - v - .24 * np.abs(u) ** 2), lambda u, v: .0055 * np.exp(-(u / .10) ** 2) + .003 * (1 - v), n=(38, 26)); b.add(f'armplate{i}_{sd}', g, m['bronze'], 330, w='forearm_' + sd)
        for t0 in (.36, .78): p_ = ae.p(np.arange(40) * 2 * PI / 40, np.full(40, t0), .0095); b.add(f'armstrap{t0}_{sd}', wear.strap(p_, nrm(ae.out(p_)), .015, .003, True), m['strap'], 150, w='forearm_' + sd)
        big = sd == 'l'
        for g, role in wear.spaulder(B, [geo.bvh(am), geo.bvh(o.core)], sd, n=3 if big else 1, gap=.012, th=.0042, wid=1.5 if big else 1.3, flare=.012, ridge=.009, cap=1.10 if big else .92, dt=.105):
            wt = wear.spaul_w(B, sd, role); b.add(f'spaul_{role}_{sd}', g, m['plain'] if role == 'boss' else m['bronze'], 130 if role == 'boss' else 520 if role == 'cap' else 270, w=wt)
        # thigh rig: two straps, sheath and knife
        lg = o.leg(sd); th0, th1 = J['thigh_' + sd], J['calf_' + sd]; ax_ = nrm(th1 - th0)
        for j, t0 in enumerate((.36, .56)): sp, p_, n_ = wear.hull_strap([lg], th0 + (th1 - th0) * t0, ax_, .022, .004, .003); b.add(f'thighstrap{j}_{sd}', sp, m['strap'], 200)
        i = wear.at_angle(p_, n_, [k, 0, .25]); z = nrm(n_[i]); F = np.stack([-ax_ * -1, np.cross(z, ax_), z], 1); F[:, 0] = nrm(-ax_); F[:, 1] = np.cross(F[:, 2], F[:, 0]); org = p_[i] - ax_ * .050 + z * .004
        for q, x, mt, tr in zip(('sheath', 'grip', 'fit'), wear.sheath_knife(.22, .036), ('vest', 'strap', 'plain'), (190, 190, 150)): b.add(f'knife_{q}_{sd}', x.xf(F, org), m[mt], tr, w=uniform(B, **{f'thigh_{sd}': 1.}))
        ce = Env(geo.bvh(o.boots[0 if sd == 'l' else 1], lg), J['foot_' + sd], th1 + (th1 - J['foot_' + sd]) * .14, [0, 0, 1.], rmax=.14, smooth=(2, 2)); kn = plate(ce, (-1.0, 1.0), (.70, .97), .010, .004, lambda u, v: np.minimum(1 - np.abs(u) ** 2.4 - np.abs(v * 2 - 1) ** 3, 1.), lambda u, v: .016 * np.exp(-(u / .5) ** 2 - ((v - .55) / .3) ** 2) + .006 * np.exp(-(u / .12) ** 2), n=(32, 28)); b.add('knee_' + sd, kn, m['bronze'], 330)
        sh = plate(ce, (-.80, .80), (.30, .74), .0075, .0036, lambda u, v: np.minimum(1 - np.abs(u) ** 4, v - .20 * (1 - np.abs(u)) * 0 - .28 * np.abs(u) ** 2 + .01), lambda u, v: .007 * np.exp(-(u / .13) ** 2), n=(28, 30)); b.add('shin_' + sd, sh, m['vest'], 240)
        for t0 in (.36, .62): sp, p_, n_ = wear.hull_strap([o.boots[0 if sd == 'l' else 1], sh], ce.A + (ce.B - ce.A) * t0, ce.y, .018, .0036, .002); b.add(f'bootstrap{t0}_{sd}', sp, m['strap'], 170); i = wear.at_angle(p_, n_, [.9 * k, 0, .3]); f = wear.frame_at(p_, n_, i); b.add(f'bootbk{t0}_{sd}', wear.place(wear.buckle(.022, .026, .0024), f[0] + f[2] * .003, *f[1:]), m['plain'], 110)
    # --- rope coil, hooks and pitons
    HW = uniform(B, hips=1.); F, og = o.hang([.70, 0, .70], pa2, N2, .022)
    ro = []
    for i in range(5): a = np.arange(64) * 2 * PI / 64; r_ = .066 + .004 * np.sin(i * 2.3); q = np.c_[np.sin(a) * r_ * .78, np.cos(a) * r_ * 1.25 - .080, (i - 2) * .0085 + .003 * np.sin(a * 2 + i)]; ro.append(geo.rope(q, .0062, 3, .030, 5, True))
    a = np.linspace(0, 1, 40) * 2.6 * 2 * PI; q = np.c_[np.cos(a) * .012, np.linspace(-.02, .022, 40) + .0, np.sin(a) * .030]; ro.append(geo.rope(q, .0055, 3, .030, 5)); b.add('rope', geo.join(ro).xf(F, og), m['rope'], 1500, w=HW)
    F, og = o.hang([-.97, 0, .30], pa2, N2, .010); iron = []; 
    for i, x in enumerate((-.045, -.015, .015)):
        L = .095 + .012 * i; iron.append(geo.sweep(np.c_[np.full(8, x), np.linspace(0, -L, 8), np.full(8, .008)], geo.rrect(.013, .006, .002, 1), np.array([0, 0, 1.]), scale=np.c_[np.linspace(1, .25, 8), np.linspace(1, .5, 8)])); iron.append(wear.ring(.0085, .0024, 14).xf(t=(x, .008, .008)))
    a = np.linspace(-.3, 1.25 * PI, 26); hk = np.r_[np.c_[np.full(8, .055), np.linspace(.0, -.085, 8), np.full(8, .010)], np.c_[.055 + .026 - .026 * np.cos(a[4:]), -.085 - .026 * np.sin(a[4:]) * 1.2, np.full(22, .010)]]; iron.append(geo.tube(geo.resample(hk, 34), .0046, 8, scale=np.linspace(1.1, .35, 34))); iron.append(wear.ring(.011, .0028, 16).xf(t=(.055, .010, .010))); b.add('pitons', geo.join(iron).xf(F, og), m['iron'], 900, w=HW)
    for j, (d_, w_, h_) in enumerate((([-.55, 0, .85], .070, .080), ([-.60, 0, -.85], .095, .090), ([.55, 0, -.90], .085, .085))): F, og = o.hang(d_, *mainb, .004, -.018); bd, fp = wear.pouch(w_, h_, .040); b.add(f'pouch{j}', bd.xf(F, og), m['vest'], 190, w=HW); b.add(f'pouch_flap{j}', fp.xf(F, og), m['soft'], 160, w=HW); b.add(f'pouch_bk{j}', wear.stud(.007).xf(F, og + F @ np.array([0, -h_ * .42, .048])), m['plain'], 36, w=HW)
    # twin sheaths following the blades on the hip sockets
    crv = lambda y_: (lambda t_: .030 * np.sin(np.clip(t_, 0, 1) * 2.2) - .055 * np.clip(t_, 0, 1.05) ** 2.4)((y_ - .006) / .47); scb = wear.scabbard(.49, .050, .018, crv, 5); sk_ = {x[0]: x for x in R.sockets(B.h, **SOCK)}
    for sd in 'lr':
        so_, sF = sk_['sock_hip_' + sd][2:4]
        for q, mt, tr in (('body', 'vest', 330), ('fit', 'plain', 360), ('wrap', 'strap', 160)): b.add(f'sheath_{q}_{sd}', scb[q].xf(sF, so_ + sF @ np.array([0, .080, 0])), m[mt], tr, w=HW)
        k = 1 if sd == 'l' else -1; i = wear.at_angle(mainb[0], mainb[1], [k, 0, -.12]); p0 = mainb[0][i] + mainb[1][i] * .005; p1 = so_ + sF @ np.array([0, .100, 0]) + [.006 * k, 0, 0]; q_ = geo.spline(np.array([p0 + [0, .012, 0], p0 + [.004 * k, -.02, 0], p1 + [.006 * k, .02, 0], p1]), 18); b.add(f'frog_{sd}', wear.strap(q_, np.tile([k, 0, 0.], (18, 1)), .030, .004), m['strap'], 110, w=HW)
    # --- short hooded cloak and scarf
    ck = wear.cape(B, env, [o.core, geo.clip(st, hp[1] - st.v[:, 1])], 'nyra_cloak', nk[1] - .030, .74, R0=((0, .10, .35, .85), (.125, .185, .255, .35)), fan=((0, .2, .8), (64, 84, 92)), split=None, amp=.036, folds=7., back=.14, rows=60, half=34, rag=.022, seed=9, freq=4., side=.01); b.add('cloak', ck, m['cloak'], 2600, w=lambda p: B.chain_w(p, wear.CAPEW, 'chest', .08, .06), uv=.7, ext=.012)
    b.add('scarf', geo.fuse(wear.cowl(nk + [0, -.004, .006], 3, .094, (.012, -.034), .042, (.032, .018), 12, grow=.012), .0032, 3), m['scarf'], 1900, w=lambda p: neckw(B, p), uv=.85, ext=.008, auto=True); b.add('hood', geo.fuse([wear.hood_down(nk + [0, -.012, -.030], .150, .125, .040, 8)], .0034, 2), m['cloak'], 1500, w=lambda p: neckw(B, p), uv=.85, ext=.008, auto=True)
    scf = next(p for p in b.parts if p.name == 'scarf').hi; q_, n_, ok = geo.project(np.array([[.050, nk[1] - .058, .4]]), geo.bvh(scf), np.array([0, 0, -1.]), .5); br_ = geo.lathe(geo.round_profile([[0, -.003], [.019, -.003], [.021, .001], [.018, .0045], [.014, .0035], [.010, .0075], [0, .0095]], .001, 2), 22).xf(R.axis_rot([1, 0, 0], PI / 2)); b.add('brooch', br_.xf(wear.frame_m(nrm(np.cross([0, 1, 0], n_[0])), n_[0]), q_[0]), m['plain'], 150, w=lambda p: neckw(B, p))
    # --- head
    skm = head.skin_material('n_skin', '#c79a7c', '#b0574a', '#6b4038', age=.05, stub_col='#120e10', lips='#9c4a4a', grime=.18, lip_amt=.75, makeup=.75, freckles=.25)
    hi = o.finish_head(skm, head.eye_material('n_eye', '#5d4a2c', '#a07a34'))
    for p in b.parts:
        if p.name.startswith('fingers'): p.mat = skm
    return o.result(hairdo(B, b, hi, tail), **SOCK)


SOCK = dict(back=.02, hip_l=(.050, .035, -.02), hip_r=(-.050, .035, -.02), lantern=(.0, .0, .05))


def neckw(B, p):
    o = np.zeros((len(p), len(B.names))); t = sstep(B.J['neck'][1] - .01, B.J['neck'][1] + .07, p[:, 1]) * .5; o[:, B.ix('chest')] = 1 - t; o[:, B.ix('neck')] = t; return o


def hairdo(B, b, hi, tail):
    """High ponytail on the hair chain, swept bangs and long face-framing locks."""
    rg = np.random.default_rng(21); sc = hair.Scalp(B, [next(p for p in b.parts if p.name == n).hi for n in ('scarf', 'hood')]); line = hair.hairline(33, 2, -27, -56, 3); cards = []; tie = tail + np.array([0, -.004, .012])
    def to_tie(p, t): n_ = nrm(p - sc.c); f = nrm(tie - p); return nrm(f - n_ * (f @ n_) * .9)
    def make(az, el, l, p, nn): L = np.linalg.norm(tie - p) * 1.12 + .01; return dict(d0=nrm(nn * .35 + nrm(tie - p)), L=L, flow=to_tie, lift=(.003, .009 + .004 * rg.uniform()), grav=0., stiff=.35, flow_k=1.1, w=rg.uniform(.030, .042), strip=int(rg.integers(0, 2)), tint=rg.uniform(.8, 1.), arch=.2, taper=(.95, 1., .55), n=10)
    cards += hair.card_set(sc, hair.rows(line, [.0, .11, .25, .45], [38, 32, 24, 15], .25, rg), make, rg)
    lifted = lambda az, el, l, p, nn: {**make(az, el, l, p, nn), 'lift': (.006, .011), 'w': .040}
    cards += hair.card_set(sc, [(k * az, float(line(az)) + d + rg.uniform(-1, 1), .03) for k in (1, -1) for d, az_ in ((-3, np.linspace(52, 128, 10)), (6, np.linspace(56, 124, 9))) for az in az_], lifted, rg); main = []
    # ponytail: layered clumps around the chain, free of the back
    heads = np.array([B.heads[f'hair{i}'] for i in (1, 2, 3)] + [B.heads['hair3'] + B.frames['hair3'][:, 1] * B.len['hair3']]); g = geo.spline(np.r_[[tie + [0, .012, .0]], [tail + [0, .030, -.045]], heads[1:] + [0, 0, -.030]], 26)
    for i in range(46):
        a = i * 2.399; r_ = np.sqrt((i + .5) / 46); t = np.linspace(0, 1, 26); wd = np.interp(t, [0, .12, .35, .7, 1], [.012, .030, .044, .034, .012]); L = rg.uniform(.72, 1.0); q = np.stack([np.interp(t * L, t, g[:, k]) for k in range(3)], 1); T_ = nrm(np.gradient(g, axis=0)); X = np.array([1., 0, 0]); Z = nrm(np.cross(X, T_)); wv = .006 * np.sin(t * 7 + a * 3); q = q + X * (np.cos(a) * r_ * wd + wv)[:, None] + Z * (np.sin(a) * r_ * wd * .8)[:, None]; out = np.stack([np.full(26, np.cos(a)), 0 * t, 0 * t], 1) + Z * np.sin(a); main.append(hair.lock(q[::2], sc.c, rg.uniform(.024, .038), int(rg.integers(0, 3)), .28, 2, taper=(.5, 1., .45), tint=rg.uniform(.72, 1.) * (.62 + .38 * r_), up=nrm(out + 1e-6)[::2], rootdark=.8))
    # bangs and side locks
    fr = []
    for s in (1, -1):
        for az, L, out_, w_, st_ in ((3, .080, .06, .024, 1), (8, .095, .10, .026, 0), (14, .105, .16, .028, 1), (20, .120, .22, .028, 0), (27, .135, .26, .026, 1), (35, .17, .24, .026, 0), (44, .205, .16, .026, 1), (54, .235, .08, .024, 0), (64, .22, .04, .022, 1), (72, .15, .02, .018, 2), (31, .16, .24, .016, 2), (11, .11, .20, .014, 2)):
            if s < 0 and az == 3: continue
            p = sc.at(s * az, float(line(az)) + 3 + rg.uniform(-1, 1)); nn = nrm(p - sc.c)
            side = np.array([s * out_, 0, 0]); path = sc.grow(p, nrm(nn * 1.0 + np.array([.15 * s, .40, .15])), L * rg.uniform(.92, 1.08), 13, lambda q, t, side=side: nrm(side * (1 - t) + np.array([0, -.9 * t, .10 * (1 - t)])), (.003, .010), 2.2, .46, .003, az * .3, .55); fr.append(hair.lock(path, sc.c, w_, st_, .24, tint=rg.uniform(.85, 1.), rootdark=.6))
    bro, cur = hair.brows(B, hi, thick=.0078, height=-.0050, arch=.55, tint=.75, angle=.12); head.paint_masks(B, hi, scalp=hair.scalp_mask(sc, line), brow=cur); tex = hair.atlas('nyra', '#0d0a0d', '#1d161b', '#3a2a30', 8); mt = hair.hair_material('nyra', tex)
    a = np.arange(28) * 2 * PI / 28; T_ = nrm(g[3] - g[0]); X = np.array([1., 0, 0]); Z = nrm(np.cross(X, T_)); c = g[2]; b.add('hairtie', wear.strap(c + X * np.cos(a)[:, None] * .021 + Z * np.sin(a)[:, None] * .021, X * np.cos(a)[:, None] + Z * np.sin(a)[:, None], .020, .004, True), b.parts[0].mat if False else next(p for p in b.parts if p.name == 'spaul_cap_l').mat, 160, w='head')
    m1 = hair.merge(cards + fr + [bro, hair.lash_cards(B, .15)]); m2 = hair.merge(main); return [(m1, hair.skin_w(B, m1), mt, 'hair'), (m2, B.chain_w(m2.v, {'hair': 3}, 'head', .05, .2), mt, 'tail')]
