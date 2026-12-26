"""Kael Thornwood, ranger."""
import numpy as np
import geo, mats, rig as R, people, head, wear, hair
from geo import M, sstep, nrm
from wear import Env, plate, PI, noise3
from bake import Build, FLAT, log

FLAT.update(k_belt=((.03, .017, .01), .6, 0), k_strap36=((.075, .038, .020), .55, 0), k_shaft=((.2, .13, .06), .7, 0), k_fletch=((.25, .24, .18), .9, 0), k_shirt=((.13, .13, .09), .9, 0), k_trous=((.055, .042, .030), .9, 0), k_vest=((.10, .052, .028), .6, 0), k_dark=((.045, .026, .016), .6, 0), k_strap=((.075, .038, .020), .55, 0), k_iron=((.30, .29, .27), .4, 1), k_brass=((.35, .22, .09), .4, 1),
            k_boot=((.06, .035, .02), .6, 0), k_sole=((.02, .015, .012), .8, 0), k_skin=((.42, .25, .17), .55, 0), k_cowl=((.085, .105, .075), .95, 0), k_cloak=((.05, .058, .042), .95, 0), k_pack=((.12, .085, .05), .8, 0), k_glove=((.05, .03, .02), .6, 0), k_eye=((.7, .65, .6), .1, 0))


def materials():
    L, C, T = mats.leather, mats.cloth, mats.metal
    return dict(shirt=C('k_shirt', '#625c49', '#332f25', 1.0, 'plain'), trous=C('k_trous', '#4a3c2c', '#251c14', .9, 'twill', dirt=.75), vest=L('k_vest', '#5f4130', '#2b1c13', stitch=.006, wear=.75), brig=L('k_brig', '#4b382c', '#211711', stitch=.007, wear=.75, panel=.062, studs=(.021, .034, .0048, '#a08050')),
                dark=L('k_dark', '#3d2a1f', '#1c120d', stitch=.005, wear=.8), strap=L('k_strap', '#5e4128', '#2b1b10', strap=.03, wear=.7), iron=T('k_iron', '#8b8780', rough=.40, hammered=.4), brass=T('k_brass', '#a8783c', rough=.38, hammered=.3, patina='#2c3a2a'),
                boot=L('k_boot', '#4f3220', '#24160d', wear=.7, dirt=.9), sole=L('k_sole', '#2b2019', '#120d0a', wear=.4, dirt=1.), cowl=C('k_cowl', '#575a4a', '#2a2d25', .8, 'wool'), cloak=C('k_cloak', '#4c4b38', '#22231b', .7, 'wool', dirt=.8), glove=L('k_glove', '#46291a', '#1f120b', stitch=.004, wear=.6),
                strap36=L('k_strap36', '#5e4128', '#2b1b10', strap=.036, wear=.7), shaft=mats.wood('k_shaft', '#8a6a42', '#4a3218', axis=2), fletch=C('k_fletch', '#8d8a78', '#4a4a40', 1.5, 'wool', fray=0, dirt=.3),
                pack=C('k_pack', '#6f5637', '#3a2b1b', .55, 'plain', rough=.88))


def L_belt(m): return mats.leather('k_belt', '#3e2416', '#1c0f08', strap=.058, wear=.8)


def skirt_w(B):
    """Hanging plates: coat chains with some thigh influence so knees push them."""
    def fn(p):
        c = B.chain_w(p, {'coat_f_l': 2, 'coat_f_r': 2, 'coat_b_l': 2, 'coat_b_r': 2}, 'hips', .04, .035); return c
    return fn


def build(flat=False):
    B = wear.Body(people.make('kael')); J = B.J; b = Build('kael', .63); m = materials(); skin = mats.plain('k_skin0', '#b98a6c'); hp, ch, nk = J['hips'], J['chest'], J['neck']; y0 = nk[1] - .05
    chains = [R.chain('cloak_c', [0, y0, nk[2] - .105], [.30, .33, .33, .30], 'chest')] + [R.chain(f'cloak_{s}', [.13 * k, y0, nk[2] - .100], [.30, .33, .33, .30], 'chest') for s, k in (('l', 1), ('r', -1))]
    for s, k in (('l', 1), ('r', -1)): chains += [R.chain(f'coat_f_{s}', [.10 * k, hp[1] + .03, hp[2] + .12], [.20, .20], 'hips'), R.chain(f'coat_b_{s}', [.09 * k, hp[1] + .03, hp[2] - .12], [.20, .20], 'hips')]
    B.setup(R.bone_list(B.h, chains)); W = B.weights
    # --- undersuit
    s = wear.suit(B, 'suit', shrink=-.16, level=2); ax = np.abs(s.v) * [1, 0, 0] + s.v * [0, 1, 1]; ta = wear.limb_t(B, ax, 'upperarm_l', 'forearm_l'); fa = wear.limb_t(B, ax, 'forearm_l', 'hand_l')
    st = s.tri(); apx = (ax - J['upperarm_l']) @ nrm([.95, .30, 0]); sleeve = geo.clip(st, np.minimum.reduce([apx + .035, ta + .25, .42 - fa])); b.add('shirt', geo.hem(sleeve), m['shirt'], 2600)
    lt = wear.limb_t(B, ax, 'calf_l', 'foot_l'); tr = geo.clip(st, np.minimum(np.minimum(hp[1] - .06 - st.v[:, 1], .30 - lt), .2)); b.add('trousers', geo.hem(tr), m['trous'], 2800)
    # --- boots
    sole = B.h['v'][:13380, 1].min(); boots = []
    for sd in 'lr':
        up, so = wear.boot(B, sd, top=.74, sole=sole); boots.append(up); b.add('boot_' + sd, geo.shell(geo.hem(up), .004, .02), m['boot'], 1500); b.add('sole_' + sd, so, m['sole'], 380)
        sg = 1 if sd == 'l' else -1; ce = Env(geo.bvh(up, geo.clip(st, st.v[:, 0] * sg - .005)), J['foot_' + sd], J['calf_' + sd] + (J['calf_' + sd] - J['foot_' + sd]) * .12, [0, 0, 1.], rmax=.16, smooth=(1.5, 2)); mt, dk = m['vest'], m['dark']
        cuff = plate(ce, (0, 2 * PI), (.60, .72), .006, .005, n=(60, 14), bulge=lambda u, v: .010 * v ** 2, close=True); b.add('cuff_' + sd, cuff, m['dark'], 340)
        # greave: three overlapping shaped plates and a knee cop
        for i, (t0, t1, wd) in enumerate(((.27, .46, .95), (.40, .585, 1.10))):
            g = plate(ce, (-1.25 * wd, 1.25 * wd), (t0, t1), .009 + .004 * i, .0045, lambda u, v: 1 - np.abs(u) ** 5 - np.maximum(0, .16 - v + .10 * (1 - u * u)) * 6, lambda u, v: .008 * np.exp(-(u / .16) ** 2) + .004 * v ** 3, n=(34, 18)); b.add(f'greave{i}_{sd}', g, mt, 230)
        kn = plate(ce, (-1.12, 1.12), (.73, .985), .012, .005, lambda u, v: 1 - np.abs(u) ** 2.6 - np.abs(v * 2 - 1) ** 3.2, lambda u, v: .020 * np.exp(-(u / .5) ** 2 - ((v - .52) / .30) ** 2) + .006 * np.exp(-(u / .13) ** 2), n=(34, 30)); b.add('knee_' + sd, kn, mt, 420, w=None)
        for t0 in (.335, .505):
            c = ce.A + (ce.B - ce.A) * t0; sp, pa, N = wear.hull_strap([up, b.parts[-2].hi], c, ce.y, .024, .004, .0015); b.add(f'legstrap{t0}_{sd}', sp, m['strap'], 200); i = wear.at_angle(pa, N, [sg * .85, 0, .5]); b.add(f'legbk{t0}_{sd}', wear.place(wear.buckle(.030, .034, .003), *[x + y for x, y in ((wear.frame_at(pa, N, i)[0], N[i] * .004),)], *wear.frame_at(pa, N, i)[1:]), m['iron'], 150)
    # --- brigandine: torso shell cut at armholes, neck and hip
    t = wear.torso_shell(B, .013, 2); v = t.v; tx = np.abs(v[:, 0]); sj = J['upperarm_l']; ap = (np.c_[tx, v[:, 1:]] - sj) @ nrm([.95, .30, 0]); neck_r = np.linalg.norm((v - (nk + [0, .0, .012])) * [1, .75, 1], axis=1)
    body_cut = geo.clip(t, np.minimum(-.004 - ap, v[:, 1] - (hp[1] - .10))); f = np.minimum.reduce([-.010 - ap, neck_r - .088, v[:, 1] - (hp[1] - .035), nk[1] + .035 - v[:, 1]]); vest = geo.hem(geo.clip(t, f))
    env = Env(geo.bvh(body_cut), [0, hp[1] - .1, hp[2] - .012], [0, nk[1], nk[2] - .02], [0, 0, 1.], smooth=(1, 1)); crease = noise3(vest.v * [1, 2.2, 1], 20, 3) * .0022 * sstep(ch[1] + .05, hp[1], vest.v[:, 1]); vest = geo.offset(vest, crease); b.add('vest', geo.shell(vest, .006, .02), m['brig'], 3000)
    ty = lambda y: (y - env.A[1]) / env.L; fy = env.r
    # overlapping chest lames left/right of a laced placket
    pk = plate(env, (-.17, .17), (ty(hp[1] + .02), ty(nk[1] - .075)), .009, .005, lambda u, v: 1 - np.abs(u) ** 8, n=(12, 40)); b.add('placket', pk, m['dark'], 260)
    # bandolier with a throwing knife
    bp_, bn_ = np.array([.0, ch[1] + .06, 0]), nrm([.80, .60, .0]); band, pa, N = wear.hull_strap([body_cut, pk], bp_, bn_, .034, .005, .009); b.add('bandolier', band, m['strap'], 420); i = wear.at_angle(pa, N, [-.30, -.10, 1.]); fr = wear.frame_at(pa, N, i); b.add('band_bk', wear.place(wear.buckle(.042, .042, .0034), fr[0] + fr[2] * .004, *fr[1:]), m['brass'], 200)
    i = wear.at_angle(pa, N, [.52, .28, 1.]); fr = wear.frame_at(pa, N, i); ks = wear.sheath_knife(.15); [b.add('chest_' + q, x.xf(wear.frame_m(-np.cross(fr[2], [-.80, -.60, 0]) if False else fr[1], fr[2]), fr[0] + fr[2] * .006), m[mt], tr, w='chest') for q, x, mt, tr in (('sheath', ks[0], 'dark', 150), ('hilt', ks[1], 'strap', 160), ('guard', ks[2], 'iron', 120))]
    # --- belt
    P = [body_cut, pk]; wy = hp[1] + .075; belt, bp, bN = wear.hull_strap(P, [0, wy, 0], [0, 1, .05], .058, .007, .004, step=.010); b.add('belt', belt, L_belt(m), 420); i = wear.at_angle(bp, bN, [0, 0, 1]); fr = wear.frame_at(bp, bN, i)
    b.add('belt_bk', wear.place(wear.buckle(.072, .068, .0050, corner=.25), fr[0] + fr[2] * .006, *fr[1:]), m['brass'], 420)
    # --- tassets: leather skirt lamellae in two overlapping rows on a flared envelope
    legs = geo.clip(st, np.minimum(hp[1] + .08 - st.v[:, 1], .42 - np.abs(st.v[:, 0]))); se = Env([geo.bvh(legs), geo.bvh(body_cut)], [0, wy + .01, hp[2]], [0, wy - .36, hp[2] + .005], [0, 0, 1.], rmax=.45, smooth=(1.5, 3), convex=.85).monotone(.20); se.x = -se.x
    def lam(row, n, y0, y1, off, wd, mat, tris, phase=0., skip=()):
        for i in range(n):
            a = (i + phase) * 2 * PI / n; a = (a + PI) % (2 * PI) - PI
            if any(lo < a < hi_ for lo, hi_ in skip): continue
            h = PI / n * wd; g = plate(se, (a - h, a + h), (y0, y1), off + .002 * (i % 2), .005, lambda u, v: np.minimum(1.0 - np.abs(u) - .02, 1 - v - .16 * np.abs(u) ** 2.4), lambda u, v: .007 * (1 - u * u) * v + .006 * v * v, n=(16, 26), inner=.05); b.add(f'tasset{row}_{i}', g, mat, tris, w=skirt_w(B), uv=1.0)
    lam(0, 11, .07, .93, .006, 1.22, m['dark'], 170); lam(1, 11, .04, .56, .016, 1.16, m['vest'], 170, .5)
    # --- arms: gloves, segmented vambraces, spaulders
    vt = geo.bvh(body_cut); skins = []
    for sd in 'lr':
        k = 1 if sd == 'l' else -1; slv = geo.clip(st, np.minimum.reduce([apx + .035, ta + .25, st.v[:, 0] * k])); sk, gl = wear.hand_parts(B, sd); skins.append(sk); b.add('fingers_' + sd, sk, skin, 1100, set='head'); b.add('glove_' + sd, geo.shell(gl, .0022, .008), m['glove'], 620)
        ae = Env(geo.bvh(slv, B.mesh), J['forearm_' + sd], J['hand_' + sd], np.array([.64 * k, .76, 0]), rmax=.10, smooth=(3, 3), convex=.4)
        for i in range(5):
            t0 = .20 + i * .145; v_ = plate(ae, (-2.05, 2.05), (t0, t0 + .20), .0075 + .0016 * (4 - i), .0045, lambda u, v: np.minimum(1 - np.abs(u) ** 7, 1.0 - v - .10 * u * u), lambda u, v: .0035 * v + .0045 * np.exp(-(u / .10) ** 2), n=(34, 10)); b.add(f'vamb{i}_{sd}', v_, m['vest'] if i % 2 == 0 else m['dark'], 170, w='forearm_' + sd)
        for t0 in (.33, .62, .90):
            c = ae.A + (ae.B - ae.A) * t0; pa = ae.p(np.arange(40) * 2 * PI / 40, np.full(40, t0), .0135); N = nrm(ae.out(pa)); b.add(f'armstrap{t0}_{sd}', wear.strap(pa, N, .017, .0035, True), m['strap'], 170, w='forearm_' + sd); i = wear.at_angle(pa, N, [.3 * k, .2, 1.]); fr = wear.frame_at(pa, N, i); b.add(f'armbk{t0}_{sd}', wear.place(wear.buckle(.022, .026, .0024), fr[0] + fr[2] * .003, *fr[1:]), m['iron'], 110, w='forearm_' + sd)
        for g, role in wear.spaulder(B, [geo.bvh(slv), vt], sd):
            wt = wear.spaul_w(B, sd, role); b.add(f'spaul_{role}_{sd}', g, m['brass'] if role == 'boss' else m['vest'] if role in ('cap', 1) else m['dark'], 130 if role == 'boss' else 420 if role == 'cap' else 200, w=wt)
    # --- cloak: two halves, split below the shoulder blades, simulated over the body
    ck = wear.cape(B, env, [body_cut, geo.clip(st, hp[1] - st.v[:, 1])] + boots, 'kael_cloak', nk[1] - .035, .17, amp=.050, folds=6.5, wedge=.010, fan=((0, .2, 1.4), (62, 82, 92))); b.add('cloak', ck, m['cloak'], 3800, w=lambda p: B.chain_w(p, {'cloak_c': 4, 'cloak_l': 4, 'cloak_r': 4}, 'chest', .10, .07), uv=.62, ext=.012)
    # --- cowl
    nc = nk + [0, .012, .010]
    cw = geo.fuse(wear.cowl(nc, 4, .080, (.030, -.045), .045, (.034, .020), 3) + [wear.hood_down(nk + [0, -.015, -.045])], .0034, 4); b.add('cowl', cw, m['cowl'], 4300, w=lambda p: neckw(B, p), uv=.85, ext=.008, auto=True)
    # --- pack, bedroll, quiver, straps
    back = env.p(np.array([PI]), np.array([ty(ch[1] + .10)]))[0]; tilt = R.axis_rot([1, 0, 0], .05); pk_o = np.array([0, ch[1] + .055, back[2] - .045]); fl = np.diag([-1, 1, -1.]) ; Rp = tilt @ fl; pp = wear.backpack(.29, .36, .135, 4)
    for q, (mt, tr) in dict(bag=('pack', 700), flap=('dark', 560), pocket=('pack', 300), side_l=('pack', 240), side_r=('pack', 240), straps=('strap', 420), buckles=('iron', 260)).items(): b.add('pack_' + q, pp[q].xf(Rp, pk_o), m[mt], tr, w='chest')
    br, bs, bb = wear.bedroll(.38, .060, 2); bo = pk_o + Rp @ np.array([0, -.245, .070]); b.add('bedroll', br.xf(Rp, bo), m['cowl'], 800, w='chest', uv=.8); b.add('bed_straps', bs.xf(Rp, bo), m['strap'], 240, w='chest'); b.add('bed_bk', bb.xf(Rp, bo), m['iron'], 160, w='chest')
    all_t = geo.bvh(body_cut, pk, *[p.hi for p in b.parts if p.name.startswith(('shirt',))])
    for sd in 'lr':
        k = 1 if sd == 'l' else -1; pts = np.array([[.095 * k, ch[1] + .20, back[2] - .03], [.100 * k, nk[1] - .005, nk[2] - .06], [.108 * k, nk[1] - .020, nk[2] + .03], [.118 * k, ch[1] + .19, .14], [.128 * k, ch[1] + .08, .15], [.150 * k, ch[1] - .02, .10], [.155 * k, ch[1] - .06, .02], [.128 * k, ch[1] - .075, back[2] - .06]]); sp, pa, N = wear.pack_strap(all_t, pts, .036, .006, .007); b.add('packstrap_' + sd, sp, m['strap36'], 330); i = 33; fr = wear.frame_at(pa, N, i, False); b.add('packbk_' + sd, wear.place(wear.buckle(.040, .046, .0036), fr[0] + fr[2] * .004, *fr[1:]), m['iron'], 170)
    # quiver on the right side of the pack
    q = geo.lathe(geo.round_profile([[0, -.30], [.036, -.30], [.040, -.285], [.050, .10], [.056, .115], [.056, .135], [.050, .135], [.046, .10], [0, .06]], .004, 2), 28); q.v *= [1, 1, .78]; Rq = R.axis_rot([0, 0, 1], .20) @ R.axis_rot([1, 0, 0], .10); qo = pk_o + np.array([-.215, .085, -.055]); b.add('quiver', q.xf(Rq, qo), m['dark'], 460, w='chest')
    for i, y_ in enumerate((-.24, -.02, .125)): a = np.arange(36) * 2 * PI / 36; rr = np.interp(y_, [-.285, .10, .135], [.040, .050, .056]) + .0025; pa = np.c_[np.sin(a) * rr, np.full(36, y_), np.cos(a) * rr * .78]; b.add(f'quiver_band{i}', wear.strap(pa, nrm(pa * [1, 0, 1]), .020, .004, True).xf(Rq, qo), m['strap'] if i < 2 else m['brass'], 170, w='chest')
    rg = np.random.default_rng(2); sh, fl_ = [], []
    for i in range(7): s_, f_ = wear.arrow(.74); a = i * 2.4; rr = .030 * np.sqrt((i + .5) / 7); Ra = Rq @ R.axis_rot([np.cos(a), 0, np.sin(a)], rg.uniform(.0, .07)) @ R.axis_rot([0, 1, 0], rg.uniform(0, 6)); o = qo + Rq @ np.array([np.cos(a) * rr, -.48 + rg.uniform(-.03, .03), np.sin(a) * rr * .78]); s_ = geo.clip(s_, s_.v[:, 1] - .50); sh.append(s_.xf(Ra, o)); fl_.append(f_.xf(Ra, o))
    b.add('arrows', geo.join(sh), m['shaft'], 330, w='chest', uv=1.2); b.add('fletch', geo.join(fl_), m['fletch'], 420, w='chest', uv=1.3)
    # --- belt gear: pouches and scabbard
    for j, (d_, w_, h_) in enumerate((([-.75, 0, .66], .085, .095), ([-1, 0, -.15], .10, .115), ([.55, 0, -.85], .095, .10))):
        i = wear.at_angle(bp, bN, d_); fr = wear.frame_at(bp, bN, i); f3 = np.stack([-nrm(np.cross(fr[2], [0, 1, 0])), [0, 1, 0], nrm(fr[2] * [1, 0, 1])], 1); f3[:, 0] = np.cross(f3[:, 1], f3[:, 2]); bd, fp = wear.pouch(w_, h_, .045); o = fr[0] + fr[2] * .004 + [0, .022, 0]; b.add(f'pouch{j}', bd.xf(f3, o), m['dark'], 200, w=hipw(B)); b.add(f'pouch_flap{j}', fp.xf(f3, o), m['vest'], 170, w=hipw(B)); b.add(f'pouch_bk{j}', wear.stud(.008).xf(f3 @ np.eye(3), o + f3 @ np.array([0, -h_ * .42, .0530])), m['brass'], 40, w=hipw(B))
    sk_ = dict((x[0], x) for x in R.sockets(B.h, **SOCK)); so_, sF = sk_['sock_hip_l'][2], sk_['sock_hip_l'][3]; sc_ = wear.scabbard(.80, .060)
    for q, mt, tr in (('body', 'dark', 420), ('fit', 'iron', 420), ('wrap', 'strap', 260)): b.add('scab_' + q, sc_[q].xf(sF, so_ + sF @ np.array([0, .125, 0])), m[mt], tr, w=hipw(B))
    for i_, (y_, d_) in enumerate(((.020, [1, 0, -.30]), (.80 * .30 + .011, [.55, 0, -1]))):  # hangers from belt to scabbard rings
        i = wear.at_angle(bp, bN, d_); p0 = bp[i] + bN[i] * .006; p1 = so_ + sF @ np.array([0, .125 + y_, -.040]); q_ = geo.spline(np.array([p0 + [0, .015, 0], p0 + [0, -.02, 0], (p0 + p1) / 2 + [.012, -.012, 0], p1]), 24); n_ = nrm(np.stack([np.interp(np.linspace(0, 1, 24), [0, 1], [bN[i][k_], sF[k_, 0]]) for k_ in range(3)], 1)); b.add(f'hanger{i_}', wear.strap(q_, n_, .020, .0035), m['strap'], 120, w=hipw(B))
    # --- head
    skm = head.skin_material('k_skin', '#b58463', '#a2543c', '#5e3b30', stubble=.8, stub_col='#2c2019', age=.45, lips='#8f5a4b', grime=.5, lip_amt=.45); b.head_mat = skm
    hi, lo, w = head.head_mesh(B.h, ycut=nk[1] - .075); B.head = (hi, lo, w); B.eyes = {sd: head.eye_fit(B.h, sd) for sd in 'lr'}; head.paint_masks(B, hi, stubble=True); lo.a = {'src': lo.a['src']}; b.add('head', hi, skm, lo=lo, w=head.pad(B, w), set='head')
    for p in b.parts:
        if p.name.startswith('fingers'): p.mat = skm
    em = head.eye_material('k_eye', '#3a4637', '#6b5a30')
    for sd in 'lr': c, r = B.eyes[sd]; b.add('eye_' + sd, head.eyeball(c, r), em, 420, w='eye_' + sd, set='head', uv=1.6)
    hr = [] if flat and not HAIR else hairdo(B, b)
    SOCK['back'] = wear.back_clear(B, b); socks = R.sockets(B.h, **SOCK); B.setup(R.bone_list(B.h, chains, socks))
    return dict(build=b, B=B, bones=B.bones, W=W, focus=J['head'] + [0, .05, .1], height=B.height, sets=dict(body=dict(size=2048), head=dict(size=1024)), hair=hr)


HAIR = True
SOCK = dict(back=.13, hip_l=(.045, .045, -.02), lantern=(.02, .02, .03))


def hairdo(B, b):
    """Shoulder-grazing swept-back hair, loose strands at the temples, brows and lashes."""
    rg = np.random.default_rng(11); sc = hair.Scalp(B); line = hair.hairline(33, 3, -27, -56, 3); hi = next(p for p in b.parts if p.name == 'head').hi; up = np.array([0, 1., 0])
    def flow(p, t):
        n_ = nrm(p - sc.c); f = np.array([p[0] * 1.2, -.30 - .9 * t, -1.0]); return nrm(f - n_ * (f @ n_))
    def make(az, el, l, p, nn):
        fr = np.exp(-(az / 48) ** 2) * (1 - l); a = abs(az); side = np.exp(-((a - 85) / 35) ** 2); L = np.interp(a, [0, 60, 100, 180], [.200, .175, .135, .120]) * (1 + .15 * l) * rg.uniform(.85, 1.1)
        d0 = nrm(nn * (.55 + .8 * fr) + up * .55 * fr + np.array([rg.uniform(-.25, .25), 0, -.75]) + np.array([0, -.35, 0]) * side); return dict(d0=d0, L=L, flow=flow, lift=(.004 + .003 * l, .012 + .012 * fr + .008 * l), w=rg.uniform(.026, .040), strip=int(rg.integers(0, 3)), grav=.35, stiff=.62, curl=rg.uniform(-.006, .006), phase=rg.uniform(0, 6), tint=rg.uniform(.78, 1.0), arch=.22)
    cards = hair.card_set(sc, hair.rows(line, [.0, .10, .22, .36, .52, .70, .88], [38, 36, 32, 26, 18, 12, 7], .3, rg), make, rg)
    for s in (1, -1):  # stray locks at the temples
        for az, L, z in ((14, .11, .3), (24, .13, .5), (34, .12, .2), (62, .07, .1), (72, .06, .4)):
            p = sc.at(s * az, float(line(az)) + 3); nn = nrm(p - sc.c); path = sc.grow(p, nrm(nn * .9 + np.array([.55 * s, .1, .35])), L, 9, None, (.004, .014), 1.6, .72, .006, z * 9); cards.append(hair.lock(path, sc.c, .016, 2, .2, tint=.95))
    bro, cur = hair.brows(B, hi, thick=.0100, height=-.0050, arch=.30, tint=.80, angle=-.06); head.paint_masks(B, hi, stubble=True, scalp=hair.scalp_mask(sc, line), brow=cur, scar=scar(B, hi))
    m = hair.merge(cards + [bro]); la = hair.lash_cards(B); tex = hair.atlas('kael', '#24180f', '#46301f', '#6b4c31', 5, gray=.03); mt = hair.hair_material('kael', tex); w = hair.skin_w(B, m); return [(m, w, mt, 'hair'), (la, hair.skin_w(B, la), mt, 'lash')]


def scar(B, hi):
    c, r = B.eyes['r']; t = np.linspace(0, 1, 12); p = np.c_[c[0] - .010 - .010 * t, c[1] + .026 - .062 * t, np.full(12, c[2] + .1)]; q, N, ok = geo.project(p, geo.bvh(hi), [0, 0, -1.], .3); return q


def hipw(B): return wear.uniform(B, hips=1.)


def neckw(B, p):
    """Cowl follows the chest, its top edge a little of the neck."""
    o = np.zeros((len(p), len(B.names))); t = sstep(B.J['neck'][1] - .01, B.J['neck'][1] + .07, p[:, 1]) * .55; o[:, B.ix('chest')] = 1 - t; o[:, B.ix('neck')] = t; return o
