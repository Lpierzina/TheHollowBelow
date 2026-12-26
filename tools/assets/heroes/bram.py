"""Bram Stoneheart, guardian."""
import numpy as np
import geo, mats, rig as R, people, head, wear, hair, orn
from geo import M, sstep, nrm
from wear import Env, Sph, plate, PI, noise3, uniform
from bake import Build, FLAT

FLAT.update(b_mail=((.10, .10, .10), .5, 1), b_gamb=((.05, .035, .025), .8, 0), b_leg=((.045, .035, .028), .85, 0), b_steel=((.20, .20, .20), .38, 1), b_edge=((.30, .18, .08), .4, 1), b_leather=((.06, .035, .022), .6, 0), b_dark=((.03, .02, .014), .6, 0), b_strap=((.07, .038, .02), .55, 0), b_belt=((.05, .028, .016), .55, 0),
            b_tab=((.045, .06, .065), .9, 0), b_boot=((.045, .028, .02), .6, 0), b_sole=((.015, .012, .01), .8, 0), b_pack=((.10, .075, .05), .8, 0), b_plate=((.17, .17, .175), .4, 1), b_iron=((.22, .21, .20), .45, 1), b_wood=((.16, .09, .045), .7, 0), b_roll=((.10, .04, .03), .9, 0), b_skin=((.45, .27, .19), .5, 0), b_eye=((.7, .65, .6), .1, 0), b_glow=((1., .5, .15), .5, 0), b_fur=((.06, .042, .03), .95, 0))


def materials():
    L, C, T = mats.leather, mats.cloth, mats.metal; kn = orn.tex('knot4', orn.knot(768, 192, 4, 2, .10, .045)); sc = orn.tex('scroll', orn.scroll()); ch = orn.tex('chev', orn.chevron()); run = orn.tex('runeB', orn.runes(1024, 160, 8, 4, .08))
    return dict(mail=mats.mail('b_mail'), gamb=L('b_gamb', '#4a3626', '#231810', stitch=.006, wear=.6, panel=.05), leg=C('b_leg', '#42382c', '#211b15', .9, 'twill', dirt=.8), steel=T('b_steel', '#80868c', rough=.34, border=(kn, .150, .030, .0014, None), hammered=.55, dirt=1.), plain=T('b_plate', '#767c82', rough=.36, hammered=.6, dirt=1.), edge=T('b_edge', '#a0733c', '#5a3a1e', rough=.36, hammered=.3, patina='#26382e', dirt=.9),
                leather=L('b_leather', '#54392a', '#261810', stitch=.006, wear=.8), dark=L('b_dark', '#362620', '#181110', stitch=.005, wear=.8), strap=L('b_strap', '#5c4029', '#2b1b11', strap=.036, wear=.8), belt=L('b_belt', '#4a3020', '#22140c', strap=.078, wear=.85), tab=C('b_tab', '#2f4347', '#151f22', .8, 'wool', trim=(.034, '#8a6a3a', (run, .30, .0008, '#c8a565', None)), dirt=.7),
                boot=L('b_boot', '#43301f', '#1e140d', wear=.8, dirt=1.), sole=L('b_sole', '#241b15', '#100c09', wear=.4, dirt=1.), pack=C('b_pack', '#5f4d36', '#30261a', .55, 'plain', rough=.88), iron=T('b_iron', '#6c6a66', rough=.44, hammered=.7), wood=mats.wood('b_wood', '#7c5a38', '#3d2917', axis=1), roll=C('b_roll', '#6a3a2c', '#351b15', .8, 'wool', stripe=(.05, .010, '#a88a58')), fur=C('b_fur', '#4b3a2b', '#1f1711', .5, 'wool', rough=.95))


def build(flat=False):
    B = wear.Body(people.make('bram')); J = B.J; b = Build('bram', .555); m = materials(); hp, ch, nk = J['hips'], J['chest'], J['neck']
    B.chains = wear.body_chains(B, None, ([.24, .24], [.24, .24]), None, fx=(.085, .085)); B.setup(R.bone_list(B.h, B.chains)); o = wear.Outfit(B, b, m, shrink=-.13); st = o.st; ty = o.ty
    o.trousers('leg', 2400, end=.55, slim=.14, upto=.35); o.torso(.014, 2, 22); env = o.env
    o.shoes('boot', 'sole', top=.62, tris=1300, off=.010, wrinkle=1.1); sk0 = mats.plain('b_skin0', '#b98a6c'); o.hands('dark', sk0, full=False, cut=.62, gl=700)
    HW = uniform(B, hips=1.); core = o.core
    # mail: sleeves to the elbow and a skirt below the belt, over a gambeson
    sl = geo.clip(st, np.minimum.reduce([o.apx + .035, o.ta + .25, .42 - o.fa])); b.add('gambeson', geo.hem(sl), m['gamb'], 1500)
    ms = geo.offset(geo.clip(st, np.minimum.reduce([o.apx + .030, o.ta + .25, .90 - o.ta - .05 * np.sin(np.arctan2(st.v[:, 2], st.v[:, 1]) * 3)])), .008); b.add('mail_sleeve', geo.shell(geo.hem(ms), .004, .02), m['mail'], 1500)
    se = o.skirt_env([core], hp[1] + .075, .46, .26, rmax=.5); sw = wear.skirt_w(B, .05, .04, .75, .10, .40)
    sk = plate(se, (-PI, PI), (.0, .80), .010, .004, lambda u, v: 1 - v - .045 * (1 + np.sin(u * 26)) * .5 * 0 - .012 * np.sin(u * PI * 9) ** 2, lambda u, v: .010 * v * np.sin(u * PI * 7 + np.sin(u * 5)) + .012 * v * v, n=(150, 46), close=True, inner=None); b.add('mail_skirt', sk, m['mail'], 2100, w=sw)
    # --- cuirass: breast and back plate, plackart lames, gorget
    t = o.t; v = t.v; f = np.minimum.reduce([-.022 - o.ap, o.neck_r - .092, v[:, 1] - (hp[1] + .045), nk[1] + .03 - v[:, 1]]); cu = geo.hem(geo.clip(geo.smooth(t, 14, .5, 0), f)); d = cu.v; keel = .012 * np.exp(-(d[:, 0] / .022) ** 2) * sstep(hp[1] + .05, ch[1] + .02, d[:, 1]) * sstep(nk[1] - .02, ch[1] + .12, d[:, 1]) * (d[:, 2] > 0); cu = geo.offset(cu, .010 + keel); b.add('cuirass', geo.shell(cu, .007, .02), m['steel'], 2600); cb = geo.bvh(cu); e2 = Env([cb, geo.bvh(core)], env.A, env.B, [0, 0, 1.], smooth=(1, 1))
    for i in range(3): y0 = hp[1] + .165 - i * .042; g = plate(e2, (-1.52, 1.52), (ty(y0 - .062), ty(y0)), .004 + .004 * (2 - i), .0045, lambda u, v: np.minimum(1 - np.abs(u) ** 10, v - .30 * np.abs(u) ** 2.2 * (1 if i == 0 else .6) * 0 + .02 - .0), lambda u, v: .006 * np.exp(-(u / .06) ** 2) + .003 * (1 - v), n=(70, 12)); b.add(f'lame{i}', g, m['plain'] if i % 2 else m['steel'], 330)
    ce_ = Env([cb, geo.bvh(B.mesh)], nk + [0, -.075, -.004], nk + [0, .05, .012], [0, 0, 1.], rmax=.22, smooth=(2, 2), gap=.012); go = plate(ce_, (-PI, PI), (.06, .90), lambda u, v: .004 + .016 * (1 - v) ** 1.5 + .008 * v ** 4, .006, lambda u, v: (.50 + .46 * sstep(.10, .60, np.abs(u))) - v, n=(90, 26), close=True); b.add('gorget', go, m['steel'], 900, w=lambda p: neckw(B, p, .3))
    for k_ in (1, -1): pts = np.array([[.100 * k_, ch[1] + .185, .20], [.112 * k_, nk[1] - .030, .04], [.105 * k_, ch[1] + .17, -.20]]); sp, pa, N = wear.pack_strap(geo.bvh(cu), pts, .040, .006, .006, 40); b.add(f'cstrap{k_}', sp, m['strap'], 200); fr = wear.frame_at(pa, N, 8, False); b.add(f'cstrapbk{k_}', wear.place(wear.buckle(.044, .046, .0040), fr[0] + fr[2] * .004, *fr[1:]), m['edge'], 170)
    # emblem disc on the breastplate
    p, n_, u_ = e2.frame(0, ty(ch[1] + .075), .010); dsc = geo.lathe(geo.round_profile([[0, -.004], [.050, -.004], [.055, .0], [.052, .010], [.046, .011], [.040, .007], [.024, .008], [.018, .015], [0, .016]], .0015, 2), 36); dsc = dsc.xf(R.axis_rot([1, 0, 0], PI / 2)); b.add('emblem', dsc.xf(wear.frame_m(u_, n_), p), m['edge'], 420, w='chest')
    # --- wide belt, buckle, tabard front and back, faulds
    pa, N = o.belt([cu, core], hp[1] + .078, 'belt', .078, .009, .006, tilt=(0, 1, .04), tris=460, bk=dict(w=.098, h=.092, r=.0072, mat='edge', corner=.3, tris=460))
    for i in range(14): fr = wear.frame_at(pa, N, int(len(pa) * i / 14)); 
    sd_ = [wear.stud(.0065, .55, 8).xf(wear.frame_m(*wear.frame_at(pa, N, int(len(pa) * (i + .5) / 18))[1:]), wear.frame_at(pa, N, int(len(pa) * (i + .5) / 18))[0] + wear.frame_at(pa, N, int(len(pa) * (i + .5) / 18))[2] * .004) for i in range(18)]; b.add('belt_studs', geo.join(sd_), m['edge'], 420)
    for nm, a, h_, y1 in (('tab_f', 0, .50, 1.0), ('tab_b', PI, .56, .98)): g = plate(se, (a - h_, a + h_), (.0, y1), .036, .005, lambda u, v: np.minimum(1.0 - np.abs(u) - .0, 1 - v - .14 * np.abs(u) ** 1.0), lambda u, v: .014 * v * v + .009 * v * np.cos(u * 7.5) + .005 * v * np.sin(u * 13 + 1), n=(46, 60), inner=None); b.add(nm, g, m['tab'], 900, w=sw)
    for i, (a, h_) in enumerate(((1.02, .50), (-1.02, .50), (2.02, .52), (-2.02, .52))):
        for j, (y0, y1) in enumerate(((.36, .66), (.18, .48), (.0, .30))): g = plate(se, (a - h_ * (1 - .05 * j), a + h_ * (1 - .05 * j)), (y0, y1), .020 + .007 * j, .005, lambda u, v: np.minimum(1 - np.abs(u) ** 5, 1 - v - .22 * np.abs(u) ** 2.2), lambda u, v: .007 * (1 - u * u) + .006 * v * v + .005 * np.exp(-(u / .08) ** 2), n=(36, 18)); b.add(f'fauld{i}{j}', g, m['steel'] if j == 0 else m['plain'], 190, w=sw)
    # --- arms
    for sd in 'lr':
        k = 1 if sd == 'l' else -1; am = geo.offset(o.arm(sd), .008); ae = Env(geo.bvh(am, B.mesh), J['forearm_' + sd], J['hand_' + sd], np.array([.64 * k, .76, 0]), rmax=.12, smooth=(3, 3), convex=.4)
        vb = plate(ae, (0, 2 * PI), (.16, .97), .006, .005, n=(60, 26), bulge=lambda u, v: .012 * sstep(.35, 0, v) ** 2 + .008 * sstep(.86, 1, v), close=True); b.add('vambrace_' + sd, vb, m['steel'], 760, w='forearm_' + sd)
        vp = plate(ae, (-.62, .62), (.10, .90), .014, .005, lambda u, v: np.minimum(1 - np.abs(u) ** 4 - (np.abs(v * 2 - 1)) ** 8, 1.), lambda u, v: .009 * np.exp(-(u / .14) ** 2), n=(28, 34)); b.add('vamb_ridge_' + sd, vp, m['edge'], 300, w='forearm_' + sd)
        for t0 in (.30, .78): p_ = ae.p(np.arange(44) * 2 * PI / 44, np.full(44, t0), .0135); N_ = nrm(ae.out(p_)); b.add(f'vstrap{t0}_{sd}', wear.strap(p_, N_, .022, .004, True), m['strap'], 170, w='forearm_' + sd); i = wear.at_angle(p_, N_, [-.2 * k, -.5, .8]); f_ = wear.frame_at(p_, N_, i); b.add(f'vbk{t0}_{sd}', wear.place(wear.buckle(.028, .032, .003), f_[0] + f_[2] * .003, *f_[1:]), m['iron'], 120, w='forearm_' + sd)
        el = J['forearm_' + sd]; ax_ = nrm(np.array([-.42 * k, .40, -.80])); sp_ = Sph([geo.bvh(am)], el, ax_, R.DIR['forearm'] * [k, 1, 1], 1.6, rmax=.14, smooth=(3, 3), gap=.008, rmin=.04); cp = plate(sp_, (-PI, PI), (0, .90), 0., .005, lambda u, v: .86 + .10 * np.cos(u * PI * 2) - v, lambda u, v: .016 * np.exp(-(v / .22) ** 2) + .006 * np.exp(-(np.abs(v - .55) / .05) ** 2), n=(48, 26), close=True); b.add('couter_' + sd, cp, m['edge'], 420, w=uniform(B, **{f'forearm_{sd}': .55, f'upperarm_{sd}': .45}))
        for g, role in wear.spaulder(B, [geo.bvh(am), geo.bvh(cu), geo.bvh(ms)], sd, n=3, gap=.022, th=.007, wid=1.72, flare=.020, ridge=.012, cap=1.34, t0=.13, dt=.125, axis=(.50, .87, 0), size=1.02, res=(44, 28), boss=.020):
            wt = wear.spaul_w(B, sd, role); b.add(f'spaul_{role}_{sd}', g, m['edge'] if role == 'boss' else m['steel'] if role in ('cap', 1) else m['edge'], 130 if role == 'boss' else 760 if role == 'cap' else 340, w=wt)
        # upright neck guard on the pauldron
        # --- greaves, knee cops
        lg = o.leg(sd); bt = o.boots[0 if sd == 'l' else 1]; ce = Env(geo.bvh(bt, lg), J['foot_' + sd], J['calf_' + sd] + (J['calf_' + sd] - J['foot_' + sd]) * .16, [0, 0, 1.], rmax=.18, smooth=(2, 2))
        gr = plate(ce, (-1.75, 1.75), (.20, .74), .008, .0055, lambda u, v: np.minimum(1 - np.abs(u) ** 8, v + .02 - .20 * np.exp(-(u / .35) ** 2) * 0 - .10 * np.abs(u) ** 3), lambda u, v: .012 * np.exp(-(u / .10) ** 2) + .010 * sstep(.8, 1, v) + .008 * sstep(.2, 0, v), n=(54, 38)); b.add('greave_' + sd, gr, m['steel'], 700)
        kn = plate(ce, (-1.30, 1.30), (.72, .995), .016, .006, lambda u, v: 1 - np.abs(u) ** 2.4 - np.abs(v * 2 - 1) ** 3.4, lambda u, v: .026 * np.exp(-(u / .45) ** 2 - ((v - .55) / .28) ** 2) + .008 * np.exp(-(u / .10) ** 2), n=(38, 30)); b.add('knee_' + sd, kn, m['edge'], 420)
        for i in range(2): g = plate(ce, (-1.05, 1.05), (.655 - .045 * i, .765 - .045 * i), .013 - .003 * i, .005, lambda u, v: np.minimum(1 - np.abs(u) ** 4, v - .16 * np.abs(u) ** 2 + .01), lambda u, v: .012 * np.exp(-(u / .12) ** 2), n=(30, 12)); b.add(f'kneelame{i}_{sd}', g, m['plain'], 170)
        for t0 in (.34, .60): sp, p_, n_ = wear.hull_strap([bt, gr], ce.A + (ce.B - ce.A) * t0, ce.y, .026, .0045, .002); b.add(f'gstrap{t0}_{sd}', sp, m['strap'], 200); i = wear.at_angle(p_, n_, [.95 * k, 0, -.1]); f_ = wear.frame_at(p_, n_, i); b.add(f'gbk{t0}_{sd}', wear.place(wear.buckle(.032, .036, .0034), f_[0] + f_[2] * .004, *f_[1:]), m['iron'], 130)
        ft = Env(geo.bvh(bt), J['foot_' + sd] + [0, -.02, -.02], J['toe_' + sd] + (J['toe_' + sd] - J['foot_' + sd]) * .55 + [0, .008, 0], [0, 1., 0], rmax=.14, smooth=(2, 2))
        for i in range(4): t0 = .26 + i * .165; g = plate(ft, (-1.12, 1.12), (t0, t0 + .24), .007 + .003 * (3 - i), .0042, lambda u, v: np.minimum(1 - np.abs(u) ** 8, 1 - v - .12 * np.abs(u) ** 2), lambda u, v: .004 * np.exp(-(u / .12) ** 2) + .002 * v, n=(28, 10)); b.add(f'sabaton{i}_{sd}', g, m['plain'] if i % 2 else m['steel'], 150)
    # --- pack with metal corners, short pick, chisels, bedroll
    back = e2.p(np.array([PI]), np.array([ty(ch[1] + .06)]))[0]; tl = R.axis_rot([1, 0, 0], .03); Rp = tl @ np.diag([-1, 1, -1.]); pk_o = np.array([0, ch[1] + .015, back[2] - .075]); pp = wear.backpack(.36, .40, .165, 11)
    for q, (mt, tr) in dict(bag=('leather', 760), flap=('dark', 600), pocket=('pack', 320), side_l=('pack', 260), side_r=('pack', 260), straps=('strap', 460), buckles=('iron', 280)).items(): b.add('pack_' + q, pp[q].xf(Rp, pk_o), m[mt], tr, w='chest')
    cr = []
    for sx in (1, -1):
        for sy in (1, -1): cr.append(geo.rbox(.075, .075, .060, .018, 3, (3, 3, 3)).xf(t=(sx * .148, sy * .163 - .004, .060)))
    b.add('pack_corners', geo.join(cr).xf(Rp, pk_o), m['edge'], 900, w='chest')
    br, bs, bb = wear.bedroll(.44, .068, 7); bo = pk_o + Rp @ np.array([0, .262, .010]); b.add('bedroll', br.xf(Rp, bo), m['roll'], 760, w='chest', uv=.8); b.add('bed_straps', bs.xf(Rp, bo), m['strap'], 240, w='chest'); b.add('bed_bk', bb.xf(Rp, bo), m['iron'], 160, w='chest')
    # short pick strapped to the right side of the pack
    hd = geo.tube(np.c_[np.zeros(20), np.linspace(-.24, .23, 20), np.zeros(20)], 1., 12, scale=np.c_[np.interp(np.linspace(0, 1, 20), [0, .1, .5, 1], [.017, .0135, .012, .0155])] * np.ones(2)); a = np.linspace(-1, 1, 40); pc = np.c_[a * .165, .235 - .055 * a ** 2, 0 * a]; hh = np.interp(a, [-1, -.85, -.15, .15, .8, 1], [.004, .009, .020, .020, .013, .013]); ww = np.interp(a, [-1, -.85, -.15, .15, .8, 1], [.004, .009, .017, .017, .024, .030]); pkh = geo.sweep(pc, geo.rrect(2., 2., .5, 2), np.array([0, 0, 1.]), scale=np.c_[hh, ww * .8]) if False else geo.sweep(pc, geo.rrect(2., 2., .45, 2), np.array([0, 0, 1.]), scale=np.c_[hh, ww * .7]); eye = geo.rbox(.050, .054, .046, .008, 2, (2, 2, 2)).xf(t=(0, .235, 0)); Rk = Rp @ R.axis_rot([0, 1, 0], PI / 2) @ R.axis_rot([0, 0, 1], .12); ko = pk_o + Rp @ np.array([.245, .06, .02])
    b.add('pick_haft', hd.xf(Rk, ko), m['wood'], 220, w='chest'); b.add('pick_head', geo.join([pkh, eye]).xf(Rk, ko), m['iron'], 520, w='chest')
    all_t = geo.bvh(cu, core, *[p.hi for p in b.parts if p.name.startswith('gorget')])
    for sd in 'lr': k = 1 if sd == 'l' else -1; pts = np.array([[.115 * k, ch[1] + .20, back[2] - .05], [.128 * k, nk[1] - .010, nk[2] - .07], [.140 * k, nk[1] - .030, nk[2] + .04], [.150 * k, ch[1] + .17, .18], [.165 * k, ch[1] + .06, .19], [.190 * k, ch[1] - .05, .12], [.195 * k, ch[1] - .09, .02], [.150 * k, ch[1] - .10, back[2] - .08]]); sp, pa_, N_ = wear.pack_strap(all_t, pts, .046, .007, .008); b.add('packstrap_' + sd, sp, m['strap'], 330); fr = wear.frame_at(pa_, N_, 36, False); b.add('packbk_' + sd, wear.place(wear.buckle(.052, .056, .0048), fr[0] + fr[2] * .005, *fr[1:]), m['edge'], 190)
    # hanging chisels, wedge pouch and a small unlit miner's lamp on the belt
    F, og = o.hang([-.86, 0, .50], pa, N, .012); ir, wd = [], []
    for i, x in enumerate((-.036, 0, .036)): L_ = .125 + .012 * (i % 2); ir.append(geo.sweep(np.c_[np.full(8, x), np.linspace(-.045, -.045 - L_, 8), np.full(8, .010)], geo.rrect(1., 1., .2, 2), np.array([0, 0, 1.]), scale=np.c_[np.linspace(.013, .021, 8), np.linspace(.012, .004, 8)])); ir.append(geo.tube(np.c_[[x, x], [-.040, -.052], [.010, .010]], .0100, 10)); wd.append(geo.lathe(geo.round_profile([[0, -.040], [.0085, -.040], [.0105, -.015], [.0085, .012], [.011, .024], [0, .026]], .002, 2), 12).xf(t=(x, 0, .010)))
    b.add('chisels', geo.join(ir).xf(F, og), m['iron'], 460, w=HW); b.add('chisel_grips', geo.join(wd).xf(F, og), m['wood'], 330, w=HW); lp = wear.strap(np.c_[np.linspace(-.055, .055, 12), np.full(12, -.028), np.full(12, .0225)], np.tile([0, 0, 1.], (12, 1)), .024, .004).xf(F, og); b.add('chisel_loop', lp, m['strap'], 90, w=HW)
    for j, (d_, w_, h_, dd) in enumerate((([.80, 0, -.60], .105, .115, .055), ([-.80, 0, -.62], .10, .105, .05), ([.72, 0, .62], .085, .095, .045))): F, og = o.hang(d_, pa, N, .006, -.020); bd, fp = wear.pouch(w_, h_, dd); b.add(f'pouch{j}', bd.xf(F, og), m['leather'], 200, w=HW); b.add(f'pouch_flap{j}', fp.xf(F, og), m['dark'], 170, w=HW); b.add(f'pouch_bk{j}', wear.stud(.009).xf(F, og + F @ np.array([0, -h_ * .42, dd + .008])), m['edge'], 40, w=HW)
    # --- head
    skm = head.skin_material('b_skin', '#bd876a', '#ab5641', '#64392e', stubble=.5, stub_col='#3a2114', age=.75, lips='#8f5546', grime=.55, lip_amt=.4)
    hi = o.finish_head(skm, head.eye_material('b_eye', '#4a5f6c', '#7d8a86'))
    for p in b.parts:
        if p.name.startswith('fingers'): p.mat = skm
    d = o.result(hairdo(B, b, hi), back=wear.back_clear(B, b, gap=.01), hip_l=(.05, .02, 0), hip_r=(-.05, .02, 0), lantern=(.03, .02, .06)); d['kw'] = dict(quality=dict(color=85, normal=84, orm=76, emit=80)); return d


def neckw(B, p, k=.5):
    o = np.zeros((len(p), len(B.names))); t = sstep(B.J['neck'][1] - .01, B.J['neck'][1] + .07, p[:, 1]) * k; o[:, B.ix('chest')] = 1 - t; o[:, B.ix('neck')] = t; return o


def hairdo(B, b, hi):
    """Swept back hair with a short tail, moustache and a full beard gathered into plaits with metal rings."""
    rg = np.random.default_rng(5); gor = next(p for p in b.parts if p.name == 'gorget').hi; cu = next(p for p in b.parts if p.name == 'cuirass').hi; sc = hair.Scalp(B, [gor]); line = hair.hairline(36, 10, -18, -50, 7); up = np.array([0, 1., 0]); J = B.J; nape = J['head'] + [0, .055, -.105]
    def flow(p, t): n_ = nrm(p - sc.c); f = nrm(nape - p) + np.array([0, .15 * (1 - t), 0]); return nrm(f - n_ * (f @ n_) * .9)
    def make(az, el, l, p, nn): fr = np.exp(-(az / 45) ** 2) * (1 - l); return dict(d0=nrm(nn * (.4 + .5 * fr) + up * .4 * fr + np.array([0, 0, -.8])), L=np.interp(abs(az), [0, 60, 110, 180], [.24, .20, .13, .10]) * rg.uniform(.9, 1.1), flow=flow, lift=(.004, .010 + .010 * fr + .006 * l), w=rg.uniform(.030, .044), strip=int(rg.integers(0, 2)), grav=.1, stiff=.5, tint=rg.uniform(.78, 1.), arch=.2)
    cards = hair.card_set(sc, hair.rows(line, [.0, .11, .24, .40, .60, .82], [34, 30, 25, 18, 11, 6], .3, rg), make, rg)
    # beard: layered locks from the jaw, chin and cheeks flowing down to gather points
    tree = geo.bvh(hi); a = hi.a; lip = hi.v[a['lip'] > .5]; mc = lip.mean(0); mw = np.abs(lip[:, 0]).max(); jw = J['jaw']; chin = hi.v[(np.abs(hi.v[:, 0]) < .006) & (hi.v[:, 2] > mc[2] - .03) & (hi.v[:, 1] < mc[1] - .02)]; cy = mc[1] - .055
    def face(x, y): q, N, ok = geo.project(np.array([[x, y, mc[2] + .12]]), tree, np.array([0, 0, -1.]), .35, .001); return q[0], N[0]
    def side(s, y, z): q, N, ok = geo.project(np.array([[s * .25, y, z]]), tree, np.array([-s * 1., 0, 0]), .30, .001); return q[0], N[0]
    gather = [np.array([0, cy - .115, mc[2] - .002]), np.array([.052, cy - .070, mc[2] - .020]), np.array([-.052, cy - .070, mc[2] - .020])]; bc = np.array([0, cy + .02, mc[2] - .09])
    def beard(q, N, g, L, w, strip, tint, root=.55, n=8, lift=.014): c1 = q + N * lift + np.array([0, -.020, 0]); e = q + (g - q) * L; mid = (c1 + e) / 2 + nrm(N * [1, .2, 1]) * .010; path = geo.resample(geo.spline(np.array([q - N * .004, c1, mid, e]), 24), n); return hair.lock(path, bc, w, strip, .30, 2, taper=(root, 1., .45), tint=tint, rootdark=.62)
    bd = []
    for ly, (yo, k_) in enumerate(((.018, .55), (.004, .75), (-.012, .92), (-.028, 1.0), (-.044, 1.0))):
        for x in np.linspace(-1, 1, 10):
            xx = x * .050 + rg.uniform(-.002, .002); y = cy + yo + .020 * abs(x) ** 2 + rg.uniform(-.002, .002)
            if y > mc[1] - .014 and abs(xx) < mw + .006: continue
            q, N = face(xx, y); g = gather[0] if abs(xx) < .026 else gather[1 if xx > 0 else 2]; bd.append(beard(q, N, g, k_ * rg.uniform(.80, 1.02), rg.uniform(.022, .032), int(rg.integers(0, 3)), rg.uniform(.75, 1.), .22 if ly == 0 else .55))
    for s in (1, -1):
        for i, z in enumerate(np.linspace(jw[2] - .004, mc[2] - .035, 6)):
            for j, dy in enumerate((.050, .032, .014, -.004)):
                f_ = i / 5; y = np.interp(f_, [0, 1], [mc[1] + .014, mc[1] - .012]) + dy * (1 - .35 * f_) + (.022 * (1 - f_) if j == 0 else 0); q, N = side(s, y, z); g = gather[1 if s > 0 else 2] * [1, 1, 1] + [s * .010 * (1 - f_), .030 * (1 - f_), -.035 * (1 - f_)]; bd.append(beard(q, N, g, np.interp(f_, [0, 1], [.62, .85]) * rg.uniform(.85, 1.08), rg.uniform(.022, .030), int(rg.integers(0, 3)), rg.uniform(.72, .98), .18 if j == 0 else .5, lift=.008 if j == 0 else .014))
        for z_, f_ in zip(np.linspace(jw[2] - .006, mc[2] - .030, 22), np.linspace(0, 1, 22)):  # short hairs feather the cheek line
            y = np.interp(f_, [0, 1], [mc[1] + .014, mc[1] - .012]) + .050 * (1 - .35 * f_) + .022 * (1 - f_) + rg.uniform(.002, .009); q, N = side(s, y, z_); g = gather[1 if s > 0 else 2]; e = q + nrm(g - q + [0, -.03, 0]) * rg.uniform(.022, .036); bd.append(hair.lock(np.array([q - N * .001, q * .6 + e * .4 + N * .004, side(s, e[1], e[2])[0] + N * .004]), bc, rg.uniform(.007, .012), 2, .2, 1, taper=(.35, 1., .4), tint=rg.uniform(.8, 1.), rootdark=.8))
    for s in (1, -1):  # moustache
        for i, (x, L_, o_) in enumerate(((.004, .072, .010), (.009, .080, .013), (.015, .078, .012), (.021, .066, .009))):
            q, N = face(s * x, mc[1] + .0165 - .002 * i); p1 = q + N * .009 + np.array([s * .012, -.004, 0]); p2 = np.array([s * (mw + .010), mc[1] - .012 - .004 * i, mc[2] - .012]) ; p2 = face(p2[0], p2[1])[0] + [0, 0, .012]; p3 = p2 + np.array([s * .006, -L_ * .62, -.004]); bd.append(hair.lock(geo.resample(geo.spline(np.array([q, p1, p2, p3]), 24), 9), bc, .017, i % 2, .32, taper=(.6, 1., .35), tint=1., rootdark=.8))
    rgs = []; br = []
    for g, L_, r_ in ((gather[0], .135, .0175), (gather[1], .085, .0120), (gather[2], .085, .0120)):
        p0 = g + [0, .020, 0]; pth = np.array([p0 + np.array([g[0] * .10 * t_, -L_ * t_, .012 * np.sin(t_ * 3) - .004 * t_]) for t_ in np.linspace(0, 1, 9)]); pth = np.array([sc.push(p, .016) for p in pth])
        q, N = geo.nearest(pth, geo.bvh(cu)); dd = ((pth - q) * N).sum(1); pth = pth + N * np.clip(.022 - dd, 0, .06)[:, None]; pth = geo.smooth_path(pth, 2); br.append(hair.braid(pth, r_, None, 3, .046 if r_ > .015 else .034, .62, 8, 0, .95)); e = pth[-1]; T_ = nrm(pth[-1] - pth[-2])
        for f_ in (.02, .93): i = int(f_ * 8); c_ = pth[min(i, 8)]; T_ = nrm(pth[min(i + 1, 8)] - pth[min(i, 7)]); rr = r_ * (1.10 if f_ < .5 else .80); prof = geo.round_profile([[rr * .92, -.009], [rr * 1.10, -.009], [rr * 1.18, -.006], [rr * 1.18, .006], [rr * 1.10, .009], [rr * .92, .009], [rr * .92, -.009]], .0015, 1); rgs.append(geo.lathe(prof, 18).xf(R.frame(T_, x=[1, 0, 0]), c_))
        bd += [hair.lock(np.array([e + np.array([np.cos(a_) * r_ * .3, -.030 * t_, np.sin(a_) * r_ * .3 + .002]) for t_ in np.linspace(0, 1, 4)]), e - [0, 0, .1], r_ * 1.5, 2, .3, taper=(.8, 1.2, .8), vr=(.45, .98)) for a_ in (0, 2.1, 4.2)]
    edge = next(p for p in b.parts if p.name == 'emblem').mat; b.add('beard_rings', geo.join(rgs), edge, 560, w='jaw')
    bro, cur = hair.brows(B, hi, thick=.0135, height=-.0035, arch=.22, tint=.95, angle=-.14); head.paint_masks(B, hi, stubble=True, scalp=hair.scalp_mask(sc, line), brow=cur); tex = hair.atlas('bram', '#2a150c', '#5c321c', '#8a5a34', 12, gray=.10); mt = hair.hair_material('bram', tex)
    m1 = hair.merge(cards + [bro, hair.lash_cards(B)]); m2 = hair.merge(bd + br); w2 = np.zeros((len(m2.v), len(B.names))); fj = sstep(mc[1] + .012, mc[1] - .010, m2.v[:, 1]); w2[:, B.ix('jaw')] = fj; w2[:, B.ix('head')] = 1 - fj; return [(m1, hair.skin_w(B, m1), mt, 'hair'), (m2, w2, mt, 'beard')]
