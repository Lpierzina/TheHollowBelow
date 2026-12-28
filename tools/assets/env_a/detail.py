"""Room dressing: the small things that say who lived, worked and prayed in each room.
Wall pieces have their back at z = 0 and face +Z; ceiling pieces hang down from their origin."""
from common import *

STONE, STONE_D, STONE_W = (.80, .82, .80), (.52, .54, .53), (.66, .64, .58)
BRONZE, VERD = (.92, .80, .62), (.55, .74, .62)
CLAY, CLAY_D, SLIP = (.72, .44, .28), (.42, .27, .20), (.30, .42, .42)
WAX, PAPER = (1, .93, .74), (1, .92, .74)
TEAL = (.02, .62, .50)


# ---------------------------------------------------------------- shared bits

def flame(b, x, y, z, s=1.0):
    """Candle flame: a drop of the unlit glow material, white-hot low down, orange at the tip."""
    with b.at(x, y, z, s=s):
        b.lathe([(0, 0), (.0085, .010), (.0095, .020), (.006, .036), (0, .056)], 6, 'glow', (1, 1, 1), var=0, crease=180)
        p = b.parts['glow'][-1]
        t = np.clip((p[2][:, 1] - p[2][:, 1].min()) / (np.ptp(p[2][:, 1]) + 1e-9), 0, 1)[:, None]
        p[3] = np.clip(np.array([1, .62, .22]) * (1 - t) + np.array([1, .30, .03]) * t, 0, 1)


def candle(b, x, y, z, h, r=.022, lit=True):
    with b.at(x, y, z):
        b.lathe([(r * 1.9, 0), (r * 1.6, .005), (r * 1.05, .012), (r, h * .6), (r * 1.04, h * .92), (r * .82, h), (0, h - .008)], 8, 'plaster', WAX, wob=.05)
        for k in range(2):                               # runs of wax
            a = b.r.uniform(0, 6.28)
            d = V3(np.cos(a), 0, np.sin(a)) * r
            b.tube([d * .95 + [0, h * .97, 0], d * 1.10 + [0, h * b.r.uniform(.45, .7), 0], d * 1.02 + [0, h * .3, 0]], [.004, .006, .003], 4, 'plaster', WAX, cap=False)
        b.tube([(0, h - .008, 0), (.002, h + .010, 0)], .0022, 3, 'rope', (.12, .10, .09), cap=False)
        if lit:
            flame(b, .002, h + .004, 0)


def bottle(b, x, y, z, h=.24, r=.038, tint=(.30, .42, .32), rz=0, ry=0):
    with b.at(x, y, z, rz=rz, ry=ry):
        b.lathe([(r * .9, 0), (r, .012), (r, h * .56), (r * .40, h * .74), (r * .36, h * .94), (r * .46, h * .95), (r * .46, h)], 8, 'plaster', tint, crease=60)
        b.lathe([(r * .30, h * .99), (r * .30, h * 1.05), (0, h * 1.05)], 6, 'wood_aged', WARM)


def book(b, x, y, z, w=.20, d=.27, h=.045, ry=0, tint=(.42, .20, .14), rx=0):
    with b.at(x, y, z, ry=ry, rx=rx):
        for q in (0, h - .008):
            b.block((0, q + .004, 0), (w, .008, d), 'canvas', 0, bev=.002, tint=tint, rough=.1)
        b.block((.004, h / 2, 0), (w - .016, h - .014, d - .014), 'canvas', 0, bev=.001, tint=PAPER, rough=.05)
        b.block((-w / 2 + .003, h / 2, 0), (.010, h, d), 'canvas', 2, bev=.003, tint=tint, rough=.1)


def sheet(b, x, y, z, w, d, ry, lines=4, curl=.02, ink=(.22, .12, .08)):
    """One sheet of paper with a few lines of writing."""
    with b.at(x, y, z, ry=ry):
        b.cloth(lambda u, v: ((u - .5) * w, .003 + curl * (2 * abs(u - .5)) ** 3 * (.5 + .5 * v), (v - .5) * d), 4, 2, w, d, tint=PAPER, flip=True, thick=.0, both=False)
        for i in range(lines):
            zz = -d * .34 + d * .68 * i / max(1, lines - 1)
            l = w * b.r.uniform(.45, .72)
            P = [(-w * .36, .0062, zz - .003), (-w * .36 + l, .0062, zz - .003), (-w * .36 + l, .0062, zz + .003), (-w * .36, .0062, zz + .003)]
            b.add('canvas', P, [(0, 2, 1), (0, 3, 2)], None, np.tile(V3(0, 1, 0), (4, 1)), ink)


def mug(b, x, y, z, ry=0, tint=WARM):
    with b.at(x, y, z, ry=ry):
        b.lathe([(.040, 0), (.044, .10)], 9, 'wood_aged', tint)
        b.lathe([(.044, .10), (.036, .098), (.034, .03), (0, .03)], 9, 'wood_aged', DARK, crease=20)
        b.tube([(.043, .082, 0), (.082, .072, 0), (.078, .032, 0), (.042, .022, 0)], .007, 4, tint=(.9, .85, .8), cap=False)
        for q in (.018, .082):
            b.lathe([(.0425, q - .006), (.0455, q - .005), (.0455, q + .005), (.0425, q + .006)], 9, tint=(.85, .82, .8), crease=60)


def bowl(b, x, y, z, r=.085, h=.05, mat='wood_aged', tint=WARM, fill=None):
    with b.at(x, y, z):
        b.lathe([(r * .45, 0), (r * .75, h * .3), (r, h), (r * .93, h), (r * .68, h * .4), (0, h * .28)], 10, mat, tint, crease=60)
        if fill is not None:
            b.lathe([(r * .82, h * .66), (0, h * .74)], 10, 'plaster', fill, crease=180)


def glyph_tile(b, c, w, h, cell, tint=STONE):
    """Raised tile with one sign of the old script; UVs address the 4 x 4 glyph sheet (V up here, the writer flips it)."""
    x, y, z = c
    e, col, row = .004, cell % 4, cell // 4
    u0, u1, v0, v1 = (col + e) / 4, (col + 1 - e) / 4, 1 - (row + 1 - e) / 4, 1 - (row + e) / 4
    P = [(x - w / 2, y - h / 2, z), (x + w / 2, y - h / 2, z), (x + w / 2, y + h / 2, z), (x - w / 2, y + h / 2, z)]
    b.add('glyph', P, [(0, 1, 2), (0, 2, 3)], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], np.tile(V3(0, 0, 1), (4, 1)), tint)


def sblock(b, c, size, tint=STONE, axis=0, bev=.02, mat='stone_carved', rough=.35, **k):
    b.block(c, size, mat, axis, bev=bev, tint=tint, rough=rough, **k)


def cup_lamp(b, y=0, s=1.0, col=TEAL):
    """Bronze bowl with a cold crystal burning in it."""
    with b.at(0, y, 0, s=s):
        b.lathe([(0, -.10), (.05, -.095), (.16, -.02), (.20, .06), (.215, .065), (.195, .075), (.14, .0), (0, -.03)], 14, 'bronze', BRONZE, crease=50)
        b.lathe([(.206, .030), (.214, .036), (.214, .048), (.206, .054)], 14, 'bronze', VERD, crease=60)
        for k in range(6):
            a = k * 1.05 + .3
            d = V3(np.cos(a), 0, np.sin(a))
            h = (.20, .13, .16, .11, .18, .12)[k]
            shard(b, d * .055 + [0, .0, 0], d * (.06 + .05 * (k % 2)) + [0, h, 0], .030)
        P = np.array([[np.cos(q) * .12, .035, -np.sin(q) * .12] for q in np.linspace(0, 6.283, 10, endpoint=False)] + [[0, .055, 0]])
        b.add('glow', P, [(i, (i + 1) % 10, 10) for i in range(10)], None, None, col)


def shard(b, p0, p1, r, tint=(.5, 1, .9)):
    """Six-sided crystal point."""
    p0, p1 = V3(p0), V3(p1)
    b.tube([p0, p0 + (p1 - p0) * .72, p1], [r * .85, r, .0006], 6, 'crystal', tint, cap=False, var=.15)


# ---------------------------------------------------------------- the miners

@prop(ground=False)
def wall_pegs(b, r):
    """Peg rail with what the last shift left hanging: cloak, rope, helmet, satchel."""
    W = 1.7
    b.plank((-W / 2, 0, .028), (W / 2, .01, .028), .15, .045, tint=(.80, .72, .64), up=(0, 0, 1), seg=3)
    for x in (-.70, -.24, .24, .70):
        b.beam((x, .0, .045), (x, .035, .175), .030, .030, bev=.009, seg=1, tint=WARM, ends=('none', 'flat'))
    for x in (-.80, .80):
        b.nail((x, .0, .051), (0, 0, 1), .014)
    # cloak: gathered at the peg, falling in deep folds
    def cloak(u, v):
        k = v ** .55
        x = (u - .5) * (.10 + .40 * k)
        f = np.sin(u * 15 + .6) * .030 * k + np.sin(u * 27) * .010 * k
        return -.70 + x + .02 * np.sin(3 * v), .03 - 1.18 * v + .05 * (2 * u - 1) ** 2 * (1 - v), .135 - .055 * v + f
    b.cloth(cloak, 14, 8, .62, 1.2, tint=(.34, .40, .30), flip=True, thick=.016, tintfn=lambda u, v: .72 + .28 * (.5 + .5 * np.sin(u * 15 + .6)))
    b.tube([(-.755, .02, .12), (-.70, .075, .16), (-.645, .02, .12)], .012, 5, 'canvas', (.30, .36, .27))
    for k in range(5):                                   # coil of rope
        a = np.linspace(0, 2 * np.pi, 13, endpoint=False)
        o = r.normal(0, .012, 13)
        b.tube([(-.24 + np.cos(q) * (.125 + .006 * k), -.20 + np.sin(q) * (.215 + .008 * k) + w, .105 + (k - 2) * .020 + w * .4) for q, w in zip(a, o)], .013, 5, 'rope', closed=True)
    with b.at(.24, -.05, .14, rx=62):                    # helmet by its strap
        b.lathe([(.150, .0), (.146, .012), (.122, .016), (.118, .06), (.092, .115), (.045, .140), (0, .146)], 12, tint=(.78, .70, .58), wob=.02)
        b.lathe([(.120, .012), (0, .10)][::-1], 10, 'canvas', (.30, .24, .20), crease=180)
        b.lathe([(.028, 0), (.030, .03), (.018, .036)], 7, tint=(.9, .85, .78), c=(0, .10, .10))
    b.tube([(.62, -.02, .12), (.70, .035, .16), (.78, -.02, .12), (.80, -.30, .10)], .009, 4, 'canvas', (.44, .28, .18))
    b.tube([(.62, -.02, .12), (.58, -.30, .10)], .009, 4, 'canvas', (.44, .28, .18))
    b.block((.69, -.42, .105), (.30, .26, .13), 'canvas', 0, bev=.035, seg=3, tint=(.52, .34, .22), rough=2.0)
    b.block((.69, -.36, .178), (.31, .17, .018), 'canvas', 0, bev=.006, tint=(.42, .27, .18), rough=1.2)
    b.plate((.69, -.435, .188), (0, 0, 1), .04, .05, .008, nails=False, tint=(1, .88, .6))
    b.meta.update(nocollide=True, mount='wall plane is z=0; rail at y=0, hang it 1.75 m up')


@prop(ground=False)
def wall_tools(b, r):
    """Tool board: two-man saw, hammers, chisels, a pick and tongs on nails."""
    W, H = 1.9, .95
    for i in range(4):
        y = -H / 2 + H * (i + .5) / 4
        b.plank((-W / 2 + r.uniform(-.05, .05), y, .025), (W / 2 + r.uniform(-.06, .05), y + r.uniform(-.008, .008), .025), H / 4 - .012, .032, up=(0, 0, 1), tint=(.74, .66, .58), seg=2)
    for x in (-.72, .72):
        b.beam((x, -H / 2 - .05, .008), (x, H / 2 + .05, .008), .09, .035, up=(0, 0, 1), seg=1, tint=DARK, ends='flat')
        for y in np.linspace(-.36, .36, 4):
            b.nail((x, y, .042), (0, 0, 1), .013)
    # saw
    n = 34
    top = [(-.80 + 1.05 * i / n, .33 + .035 * np.sin(np.pi * i / n)) for i in range(n + 1)]
    bot = [(x, .195 - .035 * np.sin(np.pi * i / n) - (.016 if i % 2 else 0)) for i, (x, _) in enumerate(top)]
    for zz, s in ((.052, 1), (.047, -1)):
        P = [(x, y, zz) for x, y in top] + [(x, y, zz) for x, y in bot]
        T = [t for i in range(n) for t in ((i, n + 1 + i, n + 2 + i), (i, n + 2 + i, i + 1))]
        b.add('iron_worn', P, T if s > 0 else [t[::-1] for t in T], None, np.tile(V3(0, 0, s), (len(P), 1)), (.92, .90, .88))
    for x in (-.80, .25):
        b.beam((x, .17, .055), (x, .43, .055), .040, .034, bev=.012, seg=1, tint=WARM)
    with b.at(.52, -.02, .062):
        hammer(b, .40, .17)
    with b.at(.70, .04, .062, rz=4):
        hammer(b, .32, .12)
    with b.at(-.66, -.46, .060, rz=-22):
        pick(b, .60)
    for i in range(5):                                   # chisels in a leather loop strip
        x = -.02 + i * .075
        l = .17 + .02 * ((i * 3) % 4)
        b.tube([(x, -.16, .062), (x, -.16 - l, .058)], [.0085, .0075], 5, tint=(.95, .92, .9))
        b.tube([(x, -.16, .062), (x, -.05, .062)], .014, 6, 'wood_aged', WARM)
    b.block((.13, -.175, .068), (.40, .035, .012), 'canvas', 0, bev=.003, tint=(.38, .24, .16), rough=.5)
    for s in (-1, 1):                                    # tongs
        b.tube([(.60 + s * .010, -.06, .060), (.60 - s * .035, -.22, .060), (.60 - s * .045, -.40, .060)], .0085, 4, tint=(.62, .60, .60))
        b.tube([(.60 + s * .010, -.06, .060), (.60 + s * .036, .0, .060), (.60 + s * .008, .055, .060)], .0095, 4, tint=(.62, .60, .60))
    b.meta.update(nocollide=True, mount='wall plane is z=0; centre at 1.5 m')


@prop(ground=False)
def wall_shelf(b, r):
    """Bracket shelf: jars, a book, a burning candle, a carved animal."""
    W = 1.15
    b.plank((-W / 2, 0, .15), (W / 2, .006, .15), .27, .034, tint=(.86, .78, .68), seg=2)
    b.plank((-W / 2 + .06, -.055, .014), (W / 2 - .06, -.055, .014), .08, .028, up=(0, 0, 1), tint=DARK)
    for x in (-.42, .42):
        b.beam((x, -.29, .022), (x, -.02, .022), .045, .040, seg=1, bev=.010, tint=MID, up=(0, 0, 1))
        b.beam((x, -.25, .040), (x, -.028, .235), .036, .034, seg=1, bev=.009, tint=MID, up=(1, 0, 0), ends='none')
    y = .017
    for x, rr, h, t in ((-.47, .055, .16, (.66, .52, .40)), (-.34, .044, .20, (.40, .46, .44)), (-.24, .050, .13, (.58, .38, .26))):
        with b.at(x, y, .13 + r.uniform(-.03, .03)):
            jar(b, rr, h, tint=t)
    book(b, -.03, y, .15, .15, .20, .04, 14, (.20, .28, .34))
    book(b, -.02, y + .04, .145, .14, .19, .035, -8, (.44, .18, .12))
    b.lathe([(.055, 0), (.060, .010), (.028, .014)], 9, tint=(.9, .84, .74), c=(.20, y, .16))
    candle(b, .20, y + .010, .16, .085)
    with b.at(.42, y, .14, ry=-24, s=1.0):               # whittled badger
        b.block((0, .045, 0), (.13, .060, .062), 'wood_aged', 0, bev=.022, seg=2, tint=WARM, rough=1.2)
        b.block((.080, .050, 0), (.060, .038, .040), 'wood_aged', 0, bev=.013, tint=WARM, taper=.6)
        for q in (-.04, .04):
            for s in (-1, 1):
                b.stick((q, 0, s * .018), (q, .03, s * .018), .018, tint=WARM)
    b.meta.update(nocollide=True, light=[.20, .15, .16], mount='wall plane is z=0; shelf at y=0')


@prop(ground=False)
def wall_lagging(b, r):
    """Shoring against bad rock: three props, boards behind them, wedges, a chalk tally. 3.2 x 2.5 m."""
    W, H = 3.2, 2.5
    n = 9
    for i in range(n):
        if i == 6:
            continue
        y = .16 + (H - .28) * i / (n - 1)
        a, c = -W / 2 + r.uniform(-.16, .05), W / 2 + r.uniform(-.05, .16)
        if i == 3:
            c = .35                                      # one board snapped
        b.plank((a, y + r.uniform(-.03, .03), .05), (c, y + r.uniform(-.03, .03), .05 + r.uniform(-.01, .02)), r.uniform(.19, .235), .040, up=(0, 0, 1), tint=(.74, .67, .60), seg=2, rough=1.0)
    for x in (-1.32, .06, 1.36):
        b.log((x + r.uniform(-.04, .04), -.05, .185), (x, H + r.uniform(.0, .10), .165), .095, .085, 8, 3, tint=(.80, .72, .64), bend=.012)
        b.block((x, H + .06, .13), (.36, .07, .22), 'wood_aged', 0, bev=.012, tint=WARM)
        for y in (.34, 1.22, 2.1):
            rope_wrap(b, (x, y, .175), (0, 1, 0), .20, .19, 2, .011)
    for k in range(3):                                   # chalk: four strokes and a cross stroke
        for j in range(5):
            x0, y0 = .48 + k * .26, 1.44
            p0, p1 = ((x0 + j * .038, y0 - .055, .074), (x0 + j * .038 + r.uniform(-.006, .006), y0 + .055, .074)) if j < 4 else ((x0 - .02, y0 - .035, .076), (x0 + .135, y0 + .035, .076))
            if k == 2 and j > 2:
                break
            b.bar(p0, p1, .009, .002, (0, 0, 1), 'plaster', (1, 1, .96), var=.02)
    b.pebbles(9, (1.3, .10), (.05, .15), y=0, tint=(.8, .8, .8))
    b.meta.update(nocollide=True, mount='wall plane is z=0, stands on the floor')


@prop(ground=False)
def ceiling_tackle(b, r):
    """Block and tackle on a roof hook with an ore bucket on it. 2.1 m long."""
    b.lathe([(.08, 0), (.08, -.015), (.03, -.03), (0, -.03)][::-1], 7, tint=(.8, .76, .74))
    b.tube([(0, -.02, 0), (0, -.10, 0), (.045, -.15, 0), (.01, -.20, 0), (-.03, -.17, 0)], .013, 5, tint=(.8, .77, .75))
    def pulley(y, s=1.0):
        with b.at(0, y, 0, s=s):
            for q in (-1, 1):
                b.block((0, 0, q * .040), (.115, .23, .020), 'wood_aged', 1, bev=.020, tint=MID, rough=.4)
            with b.at(rx=90):
                b.lathe([(.055, -.026), (.075, -.026), (.060, 0), (.075, .026), (.055, .026)], 12, 'wood_aged', DARK, crease=30)
            b.bolt((0, 0, .050), (0, 0, 1), .022, .014)
            b.bolt((0, 0, -.050), (0, 0, -1), .022, .014)
            b.strap((0, .06, 0), (0, 1, 0), .118, .102, .024, .005)
    pulley(-.32)
    pulley(-1.18, .92)
    for x, z in ((-.062, .010), (.062, -.010), (-.030, -.012)):
        b.tube([(x, -.33, z), (x * .92, -.76, z * 1.3), (x * .9, -1.17, z)], .0115, 5, 'rope', cap=False)
    b.tube([(.066, -.30, .01), (.10, -.80, .03), (.17, -1.25, .03), (.24, -1.62, .05), (.25, -2.02, .06)], .0115, 5, 'rope')
    b.tube([(0, -1.29, 0), (0, -1.40, 0), (.055, -1.47, 0), (.045, -1.56, 0), (-.02, -1.57, 0), (-.05, -1.51, 0)], [.012, .013, .016, .016, .013, .007], 6, tint=(.72, .70, .70))
    with b.at(.0, -2.08, 0, ry=20):                      # ore bucket on the hook
        bucket_(b, .36, .17)
    b.tube([(-.165, -1.74, .02), (-.10, -1.60, .01), (0, -1.56, 0), (.10, -1.60, -.01), (.165, -1.74, -.02)], .008, 5, tint=(.8, .77, .75))
    b.meta.update(nocollide=True, mount='hangs from its origin')


@prop(ground=False)
def ceiling_ropes(b, r):
    """Swagged rope and chain along the roof, 4 m from hook to hook, with a dead lamp and a pulley."""
    for x in (-2, 0, 2):
        b.lathe([(.06, .02), (.06, -.012), (.02, -.03), (0, -.03)][::-1], 6, tint=(.8, .76, .74), c=(x, 0, 0))
        b.tube([(x, -.02, 0), (x, -.07, 0), (x + .035, -.10, 0), (x, -.135, 0)], .010, 4, tint=(.8, .77, .75))
    def sag(x0, x1, d, z, n=9):
        return [(x0 + (x1 - x0) * t, -.11 - d * 4 * t * (1 - t), z * np.sin(np.pi * t)) for t in np.linspace(0, 1, n)]
    b.tube(sag(-2, 0, .42, .05), .014, 5, 'rope')
    b.tube(sag(0, 2, .55, -.06), .014, 5, 'rope')
    b.tube(sag(-2, 0, .62, -.05), .010, 5, 'rope', (.8, .75, .7))
    b.chain((0, -.11, 0), (2, -.11, 0), .10, .010, 3, slack=.34)
    b.tube([(2, -.10, 0), (2.02, -.7, .02), (1.98, -1.25, 0), (2.01, -1.5, .03)], .013, 5, 'rope')
    with b.at(-2, -.10, 0, rz=3):
        lamp(b, .95, lit=False)
    b.meta.update(nocollide=True, mount='hangs from its origin, runs along X')


@prop(ground=False)
def drop_rope(b, r):
    """One metre of rope going up; the bake stacks these between a lamp and a high roof."""
    b.tube([(0, 0, 0), (.004, .5, .003), (0, 1.0, 0)], .012, 5, 'rope', (.55, .50, .46), cap=False)
    b.meta['nocollide'] = True


@prop(ground=False)
def drop_rod(b, r):
    """One metre of bronze rod with an eye, likewise."""
    b.tube([(0, 0, 0), (0, 1.0, 0)], .013, 6, 'bronze', BRONZE, cap=False)
    a = np.linspace(0, 2 * np.pi, 8, endpoint=False)
    b.tube([(np.cos(q) * .034, .97 + np.sin(q) * .034, 0) for q in a], .009, 5, 'bronze', VERD, closed=True)
    b.meta['nocollide'] = True


@prop()
def candles(b, r):
    """Seven stubs in a pool of old wax."""
    a = np.linspace(0, 2 * np.pi, 14, endpoint=False)
    P = [(np.cos(q) * w, .004, np.sin(q) * w * .8) for q, w in zip(a, .15 + r.uniform(-.03, .04, 14))]
    b.add('plaster', P + [(0, .016, 0)], [((i + 1) % 14, i, 14) for i in range(14)], None, None, np.array([(.80, .74, .58)] * 14 + [WAX]))
    for x, z, h, l in ((0, 0, .17, 1), (.062, .035, .10, 1), (-.058, .03, .125, 1), (.022, -.066, .07, 1), (-.07, -.045, .05, 0), (.095, -.035, .055, 1), (-.02, .08, .04, 0)):
        candle(b, x, .006, z, h, .019 + .004 * r.random(), bool(l))
    b.meta.update(nocollide=True, light=[0, .24, 0])


@prop()
def lamp_crate(b, r):
    """A box for a bedside table: lit lantern, a mug, a pocket book."""
    with b.at(ry=0):
        crate_box(b, .62, .44, .46, 3, (.84, .76, .66))
    with b.at(.10, .49 + .42, 0, ry=20):
        lamp(b, 1.0, ring=True)
    b.tube([(.10 - .10, .75, .02), (.10 - .09, .95, .02), (.10, 1.01, .02), (.19, .95, .02), (.20, .75, .02)], .006, 4, tint=(.8, .77, .74), cap=False)
    mug(b, -.18, .49, .10, 40)
    book(b, -.14, .49, -.10, .13, .18, .03, 30, (.24, .30, .20))
    b.col(0, .25, 0, .33, .26, .25)
    b.meta['light'] = [.10, .72, 0]


@prop()
def bunk(b, r):
    """Two-tier bunk knocked together from mine timber; one bed made, one slept in."""
    L, D, H = 2.0, .82, 1.85
    for x in (-1, 1):
        for z in (-1, 1):
            b.beam((x * (L / 2 - .05), 0, z * (D / 2 - .05)), (x * (L / 2 - .05), H - (.45 if z > 0 and x > 0 else 0), z * (D / 2 - .05)), .095, .095, seg=2, tint=MID, ends=('flat', 'cut'))
        b.beam((x * (L / 2 - .05), .95, -D / 2 + .05), (x * (L / 2 - .05), .95, D / 2 - .05), .06, .05, seg=1, tint=DARK)
    for y in (.36, 1.24):
        for z in (-1, 1):
            b.beam((-L / 2 + .02, y, z * (D / 2 - .04)), (L / 2 - .02, y, z * (D / 2 - .04)), .06, .13, seg=2, tint=MID, up=(0, 1, 0))
        for i in range(5):
            x = -L / 2 + .2 + i * .4
            b.plank((x, y + .035, -D / 2 + .05), (x, y + .035, D / 2 - .05), .15, .025, tint=(.8, .72, .62))
        # straw tick: soft and lumpy
        ph = r.random(3) * 6
        def tick(u, v, y=y):
            e = min(u, 1 - u, .5) * 2, min(v, 1 - v, .5) * 2
            k = (1 - (1 - min(1, e[0] * 6)) ** 2) * (1 - (1 - min(1, e[1] * 4)) ** 2)
            return (u - .5) * (L - .20), y + .05 + k * (.10 + .012 * np.sin(9 * u + ph[0]) * np.sin(7 * v + ph[1])), (v - .5) * (D - .15)
        b.cloth(tick, 14, 6, 1.8, .7, tint=(.92, .84, .68), both=False, thick=0, flip=True)
    def blanket(u, v):                                   # made bed below: blanket hangs over the front edge
        z = -.34 + v * .92
        drop = max(0, z - .42)
        f = .010 * np.sin(u * 13) * min(1, v * 2)
        return -.30 + u * 1.22, .36 + .165 + .006 * np.sin(8 * u) - drop * 1.9 + f * .5, min(z, .425 + .06 * drop) + .012 + abs(f) * (drop > 0) * 2
    b.cloth(blanket, 12, 10, 1.22, .95, tint=(.50, .22, .17), flip=True, thick=.014, tintfn=lambda u, v: 1 if (u * 6) % 1 > .22 else .62)
    def mess(u, v):                                      # slept in above: thrown back and trailing
        z = -.30 + v * .92
        drop = max(0, z - .42)
        k = .05 * np.sin(u * 9 + 3 * v) * np.sin(v * 6) + .035 * np.sin(u * 17)
        return .10 + u * .78 + .10 * np.sin(4 * v), 1.24 + .19 + abs(k) - drop * 2.6, min(z, .425 + .08 * drop) + .02 + abs(k) * .5 * (drop > 0)
    b.cloth(mess, 12, 10, .8, .95, tint=(.34, .38, .42), flip=True, thick=.014)
    for y, c in ((.36, (.95, .90, .80)), (1.24, (.80, .76, .70))):
        with b.at(-.76, y + .13, -.02, ry=90):
            sack(b, .52, .13, .30, c, tied=False, nu=12, nv=6)
    for y in (.62, .80, 1.06):
        b.beam((L / 2 + .02, y, -.16), (L / 2 + .02, y, .20), .045, .032, seg=1, tint=WARM, up=(1, 0, 0))   # rungs
    b.col(0, .75, 0, L / 2, .75, D / 2)


@prop()
def table_meal(b, r):
    """Trestle table with an interrupted meal and a game of bones."""
    H, L, D = .74, 1.45, .74
    for i in range(4):
        z = -D / 2 + D * (i + .5) / 4
        b.plank((-L / 2 + r.uniform(-.03, .03), H - .02, z), (L / 2 + r.uniform(-.03, .03), H - .02, z), D / 4 - .008, .04, tint=(.84, .76, .66), seg=2)
    for x in (-.55, .55):
        b.beam((x, H - .06, -D / 2 + .05), (x, H - .06, D / 2 - .05), .08, .05, seg=1, tint=DARK)
        for s in (-1, 1):
            b.beam((x, 0, s * .28), (x, H - .07, s * .24), .07, .07, seg=2, tint=MID, ends='flat')
        b.beam((x, .16, -.24), (x, .16, .24), .05, .05, seg=1, tint=MID)
    b.beam((-.52, .16, 0), (.52, .16, 0), .05, .06, seg=1, tint=WARM)
    bowl(b, -.45, H, .16, .09, .055, fill=(.50, .30, .14))
    b.tube([(-.42, H + .05, .15), (-.34, H + .075, .08), (-.30, H + .085, .05)], [.012, .006, .006], 5, 'wood_aged', WARM)
    bowl(b, .42, H, -.17, .088, .052, fill=(.46, .28, .14))
    for x, z, a in ((-.62, .02, 0), (.62, -.05, 160)):
        mug(b, x, H, z, a)
    b.lathe([(.0, .0), (.10, .012), (.115, .045), (.085, .085), (0, .10)], 10, 'plaster', (.70, .44, .22), c=(.02, H, -.17), wob=.05, crease=180)    # loaf
    b.block((.15, H + .035, -.15), (.022, .07, .13), 'plaster', 1, bev=.010, tint=(1, .82, .56), rough=.4)
    b.tube([(.22, H + .008, -.06), (.31, H + .010, .0)], [.010, .010], 5, 'wood_aged', DARK)
    b.add('iron_worn', [(.22, H + .006, -.06), (.08, H + .006, -.135), (.095, H + .006, -.155), (.226, H + .006, -.072)], [(0, 1, 2), (0, 2, 3)], None, np.tile(V3(0, 1, 0), (4, 1)), (.95, .93, .9))
    for i in range(5):                                   # knucklebones
        b.stone((-.06 + r.uniform(-.10, .10), H + .010, .16 + r.uniform(-.09, .09)), (.034, .022, .022), 'plaster', 10, (.95, .88, .74))
    for i in range(6):                                   # copper stakes
        b.lathe([(.017, 0), (.017, .004), (0, .004)], 8, 'bronze', BRONZE, c=(.24 + .05 * (i % 3) + r.uniform(-.01, .01), H + (.004 if i > 3 else 0), .20 + .045 * (i // 3)))
    b.lathe([(.055, 0), (.058, .010), (.030, .016)], 9, tint=(.9, .85, .8), c=(-.16, H, -.03))
    candle(b, -.16, H + .012, -.03, .11)
    b.col(0, H / 2, 0, L / 2, H / 2, D / 2, walk=True)
    b.meta['light'] = [-.16, H + .22, -.03]


@prop()
def desk_ledger(b, r):
    """The tally clerk's desk: sloped top, open ledger, scales with ore, ink and quill, a wall of pigeonholes."""
    L, D, H = 1.35, .66, .80
    for x in (-1, 1):
        for z in (-1, 1):
            b.beam((x * (L / 2 - .05), 0, z * (D / 2 - .05)), (x * (L / 2 - .05), H - .04, z * (D / 2 - .05)), .075, .075, seg=1, tint=MID, ends='flat')
    for z in (-1, 1):
        b.beam((-L / 2 + .05, H - .10, z * (D / 2 - .05)), (L / 2 - .05, H - .10, z * (D / 2 - .05)), .04, .13, seg=1, tint=DARK, up=(0, 1, 0))
    for i in range(3):
        z = -D / 2 + D * (i + .5) / 3
        b.plank((-L / 2 - .03, H - .02, z), (L / 2 + .03, H - .02, z), D / 3 - .006, .036, tint=(.72, .62, .54), seg=2)
    # pigeonholes along the back
    bx = L - .06
    for y in (H + .012, H + .21, H + .41):
        b.plank((-bx / 2, y, -D / 2 + .11), (bx / 2, y, -D / 2 + .11), .21, .022, tint=(.66, .57, .50))
    b.plank((-bx / 2, H + .21, -D / 2 + .012), (bx / 2, H + .21, -D / 2 + .012), .42, .016, up=(0, 0, 1), tint=(.42, .36, .32))
    for i in range(6):
        x = -bx / 2 + bx * i / 5
        b.plank((x, H, -D / 2 + .11), (x, H + .42, -D / 2 + .11), .21, .020, up=(1, 0, 0), tint=(.66, .57, .50))
    for i in range(5):
        for j in range(2):
            if (i * 2 + j) in (3, 6):
                continue
            x, y = -bx / 2 + bx * (i + .5) / 5, H + .026 + .20 * j
            if (i + j) % 2:
                for k in range(3):                       # scrolls end-on
                    R = .026 + .004 * r.random()
                    with b.at(x - .06 + .06 * k, y + R + (.045 if k == 1 else 0) * 0, -D / 2 + .22, rx=90):
                        b.lathe([(R, -.20), (R, 0), (R * .55, -.003), (R * .5, -.05)], 7, 'canvas', PAPER, crease=20)
            else:
                for k in range(3):
                    book(b, x - .07 + .056 * k, y, -D / 2 + .12, .045, .16, .15 + .012 * ((k * 5 + i) % 3), 0, ((.40, .19, .13), (.20, .27, .32), (.30, .32, .20))[(i + k) % 3])
    with b.at(-.18, H + .004, .10, ry=4):                # open ledger
        for s in (-1, 1):
            b.cloth(lambda u, v, s=s: (s * u * .19, .010 + .026 * np.sin(np.pi * min(1, u * 1.15)) * (1 - .35 * u) + .004, (v - .5) * .27), 5, 1, .19, .27, tint=PAPER, flip=s > 0, both=False, thick=0)
            for k in range(6):
                z0 = -.10 + .038 * k
                P = [(s * .035, .036, z0), (s * .035 + s * r.uniform(.06, .12), .034, z0), (s * .035 + s * .10, .034, z0 + .005), (s * .035, .036, z0 + .005)]
                P[2] = (P[1][0], .034, z0 + .005)
                b.add('canvas', P, [(0, 1, 2), (0, 2, 3)] if s < 0 else [(0, 2, 1), (0, 3, 2)], None, np.tile(V3(0, 1, 0), (4, 1)), (.20, .11, .08))
        b.block((0, .004, 0), (.40, .008, .285), 'canvas', 0, bev=.002, tint=(.36, .16, .11), rough=.1)
    b.lathe([(.028, 0), (.034, .02), (.032, .045), (.014, .055), (.016, .066)], 8, 'plaster', (.12, .13, .16), c=(.13, H, .06))
    b.tube([(.13, H + .05, .06), (.16, H + .16, .03), (.19, H + .27, .0)], [.003, .003, .002], 3, 'canvas', (1, .97, .9))
    b.cloth(lambda u, v: (.145 + .05 * v + (u - .5) * .040 * np.sin(np.pi * min(1, v * 1.1 + .05)), H + .11 + .17 * v, .045 - .05 * v), 2, 5, .04, .2, tint=(1, .97, .92), thick=.002)
    with b.at(.43, H, .08, ry=-18):                      # balance scales
        b.lathe([(.075, 0), (.075, .012), (.02, .022), (.012, .03)], 10, 'bronze', BRONZE)
        b.tube([(0, .02, 0), (0, .30, 0)], .009, 6, 'bronze', BRONZE)
        b.tube([(-.16, .262, 0), (0, .295, 0), (.16, .320, 0)], [.004, .008, .004], 5, 'bronze', BRONZE)
        for s, y in ((-1, .262), (1, .320)):
            for q in range(3):
                a = q * 2.1
                b.tube([(s * .16, y, 0), (s * .16 + .052 * np.cos(a), y - .165, .052 * np.sin(a))], .0018, 3, 'bronze', BRONZE, cap=False)
            b.lathe([(0, 0), (.040, .004), (.058, .020), (.054, .020), (0, .008)], 10, 'bronze', BRONZE, c=(s * .16, y - .182, 0), crease=60)
        for q in range(3):
            b.stone((-.16 + .022 * np.cos(q * 2.1), .100, .022 * np.sin(q * 2.1)), (.034, .030, .032), 'bronze', 10, (1, .84, .50))
    b.lathe([(.05, 0), (.053, .010), (.026, .014)], 9, tint=(.9, .85, .8), c=(-.52, H, .10))
    candle(b, -.52, H + .010, .10, .13)
    b.col(0, (H + .42) / 2, 0, L / 2 + .02, (H + .42) / 2, D / 2)
    b.meta['light'] = [-.52, H + .24, .10]


@prop()
def water_butt(b, r):
    """Open water barrel with a ladle on its rim and a wet ring round its foot."""
    stave_barrel(b, H=.96, R=.33, lid=False, tint=(.70, .64, .58))
    a = np.linspace(0, 2 * np.pi, 14, endpoint=False)
    b.add('water_plain', [(np.cos(q) * .312, .845, -np.sin(q) * .312) for q in a] + [(0, .845, 0)], [(i, (i + 1) % 14, 14) for i in range(14)], None, np.tile(V3(0, 1, 0), (15, 1)), (.5, .8, .8))
    b.tube([(.18, .83, .05), (.33, 1.00, .10), (.46, 1.13, .14)], .011, 5, 'wood_aged', WARM)
    bowl(b, .16, .80, .04, .055, .05)
    b.col(0, .48, 0, .34, .48, .34)


@prop()
def bottle_crate(b, r):
    """Low crate of stone bottles packed in straw, one rolled out."""
    crate_box(b, .62, .24, .42, 2, (.88, .80, .70), lid=False)
    b.block((0, .03, 0), (.56, .03, .36), 'wood_planks', 0, tint=DARK)
    b.add('straw', [(-.28, .15, -.18), (.28, .15, -.18), (.28, .16, .18), (-.28, .16, .18)], [(0, 2, 1), (0, 3, 2)], None, np.tile(V3(0, 1, 0), (4, 1)), (.8, .72, .56))
    for i in range(4):
        for j in range(3):
            if (i, j) in ((3, 2), (1, 0)):
                continue
            bottle(b, -.21 + i * .14 + r.uniform(-.01, .01), .07, -.12 + j * .12, .26, .044, ((.34, .30, .24), (.24, .30, .26), (.46, .36, .26))[(i + j) % 3], r.uniform(-5, 5), r.uniform(0, 360))
    bottle(b, .47, .044, .16, .26, .044, (.34, .30, .24), 90, 40)
    b.col(0, .14, 0, .33, .15, .23)


@prop()
def tarp_pile(b, r):
    """Goods under a roped-down tarpaulin, boxes showing at one corner."""
    with b.at(-.32, 0, -.06, ry=4):
        crate_box(b, .70, .60, .60, 3, (.80, .72, .62))
    with b.at(.50, 0, .02, ry=-7):
        crate_box(b, .62, .44, .56, 3, (.86, .78, .68))
    ph = r.random(4) * 6
    def top(x, z):
        e = lambda d, w: np.clip(1 - (abs(d) - w) / .16, 0, 1)
        a = .70 * e(x + .32, .40) * e(z + .06, .35)
        c = .54 * e(x - .50, .36) * e(z - .02, .33)
        return max(a, c)
    def tarp(u, v):
        x, z = -.98 + 1.72 * u, -.62 + 1.18 * v
        y = top(x, z)
        f = .030 * np.sin(9 * u + ph[0]) * np.sin(8 * v + ph[1]) + .018 * np.sin(19 * u + ph[2])
        edge = 1 - min(1, y / .3)
        return x, max(.012, y * 1.0 + .035 + f * (.4 + edge)), z + .03 * np.sin(11 * u + ph[3]) * edge
    b.cloth(tarp, 26, 18, 1.9, 1.35, tint=(.66, .62, .50), flip=True, thick=.012, tintfn=lambda u, v: .82 + .18 * np.sin(9 * u + ph[0]) * np.sin(8 * v + ph[1]))
    for z in (-.20, .16):
        P = [(x, max(top(x, z), top(x + .05, z), top(x - .05, z)) + .058, z + .02 * np.sin(6 * x)) for x in np.linspace(-.96, .70, 17)]
        b.tube(P, .011, 5, 'rope')
    for x, z in ((-.92, .44), (-.90, -.52), (.30, .50)):
        b.stone((x, .07, z), (.24, .18, .20), tint=(.8, .8, .8))
    b.col(-.10, .33, -.02, .82, .34, .38)


@prop()
def grindstone(b, r):
    """Treadle grindstone in a trough frame, a blade waiting beside it."""
    for s in (-1, 1):
        b.beam((-.42, 0, s * .15), (-.05, .62, s * .15), .07, .06, seg=1, tint=MID, up=(0, 0, 1), ends='flat')
        b.beam((.42, 0, s * .15), (.05, .62, s * .15), .07, .06, seg=1, tint=MID, up=(0, 0, 1), ends='flat')
        b.beam((-.34, .22, s * .15), (.34, .22, s * .15), .05, .06, seg=1, tint=DARK, up=(0, 1, 0))
        b.block((0, .64, s * .15), (.20, .09, .075), 'wood_aged', 0, bev=.014, tint=WARM)
    with b.at(0, .64, 0, rx=90):
        b.lathe([(.05, -.055), (.300, -.055), (.312, -.045), (.306, 0), (.312, .045), (.300, .055), (.05, .055)], 22, 'stone_carved', (.78, .74, .68), wob=.006, crease=30)
        b.lathe([(.016, -.24), (.016, .24)], 6, tint=(.8, .78, .75))
    b.tube([(0, .64, .24), (0, .64, .27), (.11, .60, .28), (.11, .60, .36)], .012, 5, tint=(.8, .78, .75))
    b.tube([(.11, .60, .37), (.11, .60, .46)], .020, 6, 'wood_aged', WARM)
    with b.at(0, .30, 0):
        b.plank((-.26, -.06, 0), (.26, -.06, 0), .24, .025, tint=DARK)
        for s in (-1, 1):
            b.plank((-.28, 0, s * .115), (.28, 0, s * .115), .13, .022, up=(0, 0, 1), tint=MID)
            b.plank((s * .27, 0, -.115), (s * .27, 0, .115), .13, .022, up=(1, 0, 0), tint=MID)
    b.tube([(.36, .02, .30), (.02, .05, .42)], [.014, .011], 5, 'wood_aged', DARK)
    b.add('iron_worn', [(.02, .045, .42), (-.34, .012, .56), (-.35, .012, .52), (.0, .045, .385)], [(0, 2, 1), (0, 3, 2)], None, np.tile(V3(0, 1, 0), (4, 1)), (.95, .93, .9))
    b.col(0, .47, 0, .36, .48, .22)


@prop()
def ore_washer(b, r):
    """Rocker box and riddle for washing ore: trough, sieve, a heap of tailings and a few bright grains."""
    for s in (-1, 1):
        b.beam((s * .50, 0, -.26), (s * .46, .60, -.22), .07, .07, seg=1, tint=MID, ends='flat')
        b.beam((s * .50, 0, .26), (s * .46, .46, .22), .07, .07, seg=1, tint=MID, ends='flat')
        b.beam((s * .47, .50, -.30), (s * .47, .38, .34), .06, .06, seg=1, tint=DARK)
    with b.at(0, .56, 0, rx=12):
        b.plank((-.62, 0, 0), (.62, 0, 0), .56, .03, tint=(.58, .52, .46), seg=2)
        for s in (-1, 1):
            b.plank((-.64, .09, s * .28), (.64, .09, s * .28), .20, .028, up=(0, 0, 1), tint=(.74, .66, .58))
        for x in np.linspace(-.5, .5, 6):
            b.stick((x, .025, -.26), (x, .025, .26), .022, tint=DARK)
        for i in range(16):
            b.stone((r.uniform(-.55, .55), .035, r.uniform(-.24, .24)), (r.uniform(.03, .07),) * 3, 'bronze' if i % 5 == 0 else 'rock', 8, (1, .84, .5) if i % 5 == 0 else (.8, .8, .8))
        for s in (-1, 1):                                # riddle
            b.plank((.10, .24, s * .24), (.60, .24, s * .24), .12, .022, up=(0, 0, 1), tint=WARM)
            b.plank((.35 + s * .25, .24, -.24), (.35 + s * .25, .24, .24), .12, .022, up=(1, 0, 0), tint=WARM)
        for q in np.linspace(-.20, .20, 7):
            b.stick((.11, .20, q), (.59, .20, q), .006, 'iron_worn', (.8, .78, .75))
            b.stick((.35 + q * 1.1, .20, -.23), (.35 + q * 1.1, .20, .23), .006, 'iron_worn', (.8, .78, .75))
    for i in range(12):
        a, d = r.uniform(0, 6.28), r.uniform(.05, .34)
        s = r.uniform(.07, .17)
        b.stone((-.18 + np.cos(a) * d * 1.3, s * .25 + .10 * (1 - d / .34), .62 + np.sin(a) * d * .7), (s, s * .7, s * .9), 'rock', 9, (.74, .74, .76))
    b.col(0, .36, .02, .64, .38, .34)


@prop()
def scatter_papers(b, r):
    """Dropped pay sheets and a book lying face down."""
    for i, (x, z, a) in enumerate(((0, 0, 10), (.34, .12, 65), (-.30, .22, -30), (.12, -.34, 130), (-.42, -.18, 80))):
        sheet(b, x, .002 + .001 * i, z, .19, .26, a, 4 + i % 3, .015 + .012 * (i % 3))
    book(b, .52, .0, -.22, .17, .23, .04, 38, (.38, .17, .12), 0)
    b.meta['nocollide'] = True


# ---------------------------------------------------------------- the old people

@prop(ground=False)
def pilaster(b, r):
    """Half pillar against a wall: plinth, three fluted courses, sign, cornice. 3.6 m tall."""
    W = .86
    sblock(b, (0, .16, .16), (W + .26, .32, .50), STONE_W)
    sblock(b, (0, .40, .14), (W + .10, .16, .42), STONE)
    y = .48
    for k, h in enumerate((.92, .52, .92)):
        w = W - .02 * k
        if k == 1:
            sblock(b, (0, y + h / 2, .12), (w + .06, h - .012, .36), STONE)
            glyph_tile(b, (0, y + h / 2, .305), .42, .42, 0 + int(b.r.integers(0, 4)))
            for s in (-1, 1):
                sblock(b, (s * .29, y + h / 2, .300), (.05, h - .08, .03), STONE_W, axis=1, bev=.008)
        else:
            sblock(b, (0, y + h / 2, .09), (w, h - .012, .30), STONE)
            for x in (-.28, -.095, .095, .28):
                sblock(b, (x, y + h / 2, .235), (.115, h - .10, .055), STONE_W, axis=1, bev=.020)
        y += h
    sblock(b, (0, y + .09, .13), (W + .10, .17, .42), STONE_W)
    sblock(b, (0, y + .27, .17), (W + .26, .18, .52), STONE)
    for s in (-1, 1):
        sblock(b, (s * .36, y + .42, .16), (.20, .12, .46), STONE_W)
    b.meta.update(mount='wall plane is z=0, stands on the floor')
    b.col(0, 1.5, .18, .52, 1.5, .20)


@prop(ground=False)
def frieze(b, r):
    """The four animals of the bond under a carved ledge, 3.3 m wide."""
    W = 3.3
    sblock(b, (0, .52, .07), (W + .12, .13, .20), STONE_W)
    sblock(b, (0, -.50, .055), (W + .04, .10, .16), STONE_W)
    for i in range(5):
        sblock(b, (-W / 2 + W * i / 4, 0, .055), (.13, .90, .15), STONE, axis=1)
    for i, c in enumerate((4, 5, 6, 7)):
        x = -W / 2 + W * (i + .5) / 4
        sblock(b, (x, 0, .015), (W / 4 - .13, .90, .07), STONE_D, bev=.006)
        glyph_tile(b, (x, 0, .058), .62, .62, c)
    for i in range(9):
        x = -W / 2 + .2 + (W - .4) * i / 8
        with b.at(x, .52, .170, rx=90):
            b.lathe([(.032, 0), (.024, .014), (0, .019)], 8, 'bronze', VERD if i % 2 else BRONZE)
    b.meta.update(nocollide=True, mount='wall plane is z=0; centre about 2.3 m up')


@prop(ground=False)
def shrine_niche(b, r):
    """Small wall shrine: gabled frame, the hand above the paw, offerings and a cold light."""
    for s in (-1, 1):
        sblock(b, (s * .47, .62, .13), (.17, 1.26, .28), STONE, axis=1)
        sblock(b, (s * .47, 1.29, .15), (.23, .10, .34), STONE_W)
    sblock(b, (0, -.06, .18), (1.24, .14, .42), STONE_W)
    sblock(b, (0, -.19, .13), (1.00, .12, .28), STONE)
    for s in (-1, 1):                                    # gable
        b.beam((s * .66, 1.36, .15), (0, 1.80, .15), .30, .17, 'stone_carved', bev=.02, seg=1, rough=.4, tint=STONE, up=(0, 0, 1), roll=90, ends='flat')
    P = [(-.42, 1.34, .06), (.42, 1.34, .06), (0, 1.66, .06)]
    b.add('stone_carved', P, [(0, 1, 2)], None, np.tile(V3(0, 0, 1), (3, 1)), STONE_D)
    sblock(b, (0, .64, .01), (.80, 1.30, .05), STONE_D, bev=.004)
    glyph_tile(b, (0, .86, .040), .62, .62, 8)
    sblock(b, (0, .10, .13), (.70, .16, .20), STONE_W)
    bowl(b, -.18, .18, .15, .085, .05, 'bronze', BRONZE, (.10, .30, .28))
    b.lathe([(.03, 0), (.045, .05), (.040, .10), (.018, .14), (.022, .17)], 9, 'plaster', CLAY, c=(.24, .18, .14))
    for q, (x, h) in enumerate(((-.02, .16), (.05, .11), (.0, .08))):
        shard(b, (x, .17, .13 + .02 * q), (x * 1.4, .17 + h, .13 + .035 * q), .024)
    for x in (-.46, .46):
        candle(b, x, .01, .33, .10 if x < 0 else .07, .02)
    b.meta.update(nocollide=True, light=[0, .5, .5], mount='wall plane is z=0; ledge about 0.95 m up')


def urn_body(b, prof, tint, bands, sides=14, wob=.012):
    b.lathe(prof, sides, 'plaster', tint, wob=wob, crease=50)
    pr = np.array(prof)
    for y0, y1, c in bands:
        k = [i for i in range(len(pr) - 1) if pr[i + 1, 1] > pr[i, 1]]
        R = lambda y: np.interp(y, pr[k + [k[-1] + 1], 1], pr[k + [k[-1] + 1], 0]) + .004
        b.lathe([(R(y0) - .003, y0), (R(y0), y0 + .004), (R((y0 + y1) / 2), (y0 + y1) / 2), (R(y1), y1 - .004), (R(y1) - .003, y1)], sides, 'plaster', c, crease=70)


@prop()
def urn_tall(b, r):
    urn_body(b, [(.12, 0), (.13, .03), (.10, .06), (.20, .34), (.245, .60), (.235, .76), (.13, .93), (.105, 1.02), (.15, 1.10), (.155, 1.12), (.12, 1.11), (.09, .98), (0, .94)], CLAY, ((.40, .45, CLAY_D), (.56, .70, SLIP), (.80, .83, CLAY_D)))
    for s in (-1, 1):
        b.tube([(s * .11, 1.0, 0), (s * .22, 1.02, 0), (s * .27, .92, 0), (s * .225, .78, 0)], .018, 6, 'plaster', CLAY)
    b.col(0, .55, 0, .24, .55, .24)


@prop()
def urn_squat(b, r):
    urn_body(b, [(.17, 0), (.18, .02), (.28, .18), (.315, .34), (.28, .50), (.19, .58), (.20, .63), (.205, .645), (.17, .64), (.15, .56), (0, .50)], (.58, .40, .30), ((.24, .40, (.74, .62, .46)), (.44, .465, CLAY_D)))
    with b.at(.03, .64, .01, rz=7):
        b.lathe([(.20, 0), (.205, .018), (.12, .05), (.03, .065), (.045, .10), (0, .115)], 12, 'plaster', (.50, .34, .26))
    b.col(0, .34, 0, .30, .34, .30)


@prop()
def urn_shards(b, r):
    """A broken jar: the foot still standing, the rest around it."""
    b.lathe([(.12, 0), (.13, .02), (.10, .05), (.19, .26), (.215, .36)], 12, 'plaster', CLAY, wob=.05)
    b.lathe([(.215, .36), (.20, .355), (.17, .24), (.0, .07)], 12, 'plaster', CLAY_D, wob=.05, crease=70)
    for i in range(9):
        a, d = i * 2.4 + r.uniform(-.3, .3), r.uniform(.24, .66)
        with b.at(np.cos(a) * d, .012, np.sin(a) * d, ry=r.uniform(0, 360), rx=r.uniform(-12, 12)):
            w, h = r.uniform(.07, .17), r.uniform(.07, .16)
            b.cloth(lambda u, v: ((u - .5) * w * (1 - .5 * v), .010 + .045 * np.sin(np.pi * u), (v - .5) * h), 3, 1, w, h, 'plaster', CLAY if i % 3 else SLIP, flip=True, thick=.016)
    b.meta['nocollide'] = True


@prop()
def urn_group(b, r):
    """Three jars and a dish, as if someone meant to come back for them."""
    with b.at(-.30, 0, -.10):
        urn_body(b, [(.12, 0), (.13, .03), (.10, .06), (.20, .34), (.245, .60), (.235, .76), (.13, .93), (.105, 1.02), (.15, 1.10), (.155, 1.12), (.12, 1.11), (.09, .98), (0, .94)], CLAY, ((.40, .45, CLAY_D), (.56, .70, SLIP)))
    with b.at(.28, 0, -.06):
        urn_body(b, [(.15, 0), (.16, .02), (.25, .16), (.28, .30), (.25, .44), (.17, .51), (.18, .56), (.15, .555), (.13, .49), (0, .44)], (.56, .40, .30), ((.20, .34, (.74, .62, .46)),))
    with b.at(.02, .115, .34, rz=84, ry=28):
        urn_body(b, [(.06, 0), (.065, .015), (.11, .12), (.115, .20), (.06, .29), (.055, .33), (.075, .36), (.05, .35), (0, .26)], SLIP, ((.13, .18, CLAY),), 10)
    bowl(b, .38, 0, .32, .13, .06, 'plaster', CLAY_D)
    b.col(-.30, .5, -.10, .24, .5, .24)
    b.col(.28, .28, -.06, .27, .28, .27)


@prop()
def tablet_shelf(b, r):
    """Stone archive: slate shelves of clay tablets, scroll tubes and boxes, some fallen. 1.9 x 2.1 m."""
    W, H, D = 1.9, 2.1, .46
    for x in (-W / 2, 0, W / 2):
        sblock(b, (x, H / 2, 0), (.12, H, D), STONE_W, axis=1)
    sblock(b, (0, H + .05, .01), (W + .30, .13, D + .10), STONE)
    sblock(b, (0, .05, .01), (W + .24, .12, D + .08), STONE)
    sblock(b, (0, H / 2, -D / 2 + .03), (W, H, .05), STONE_D, bev=.004)
    ys = (.14, .62, 1.10, 1.58)
    for y in ys[1:]:
        sblock(b, (0, y - .02, 0), (W - .06, .045, D - .06), STONE_W, bev=.008)
    for i, y in enumerate(ys):
        for s in (-1, 1):
            x0 = s * W / 4
            k = (i * 2 + (s > 0)) % 8
            if k in (0, 3, 6):                           # tablets on edge
                x = x0 - .34
                while x < x0 + .30:
                    t = r.uniform(.035, .055)
                    h = r.uniform(.26, .38)
                    lean = r.uniform(-3, 9)
                    with b.at(x, y, .02, rz=-lean):
                        sblock(b, (t / 2, h / 2, 0), (t, h, .26), (CLAY, (.62, .52, .42), STONE_D)[int(r.integers(3))], axis=1, bev=.008, mat='plaster', rough=.2)
                    x += t + r.uniform(.008, .03) + (.12 if r.random() < .15 else 0)
            elif k in (1, 5):                            # scroll tubes
                for j in range(9):
                    R = .042
                    with b.at(x0 - .27 + .10 * (j % 5) + (.05 if j > 4 else 0), y + R + (.075 if j > 4 else 0), .16, rx=90, ry=r.uniform(-3, 3)):
                        b.lathe([(0, -.32), (R, -.32), (R, 0), (R * .8, .004), (0, -.004)], 8, 'bronze' if j % 4 == 1 else 'canvas', BRONZE if j % 4 == 1 else (.74, .62, .46), crease=50)
            elif k in (2, 7):
                urn = [(.07, 0), (.10, .10), (.11, .18), (.06, .27), (.07, .30), (.05, .295), (0, .24)]
                with b.at(x0 - .20, y, .02):
                    b.lathe(urn, 10, 'plaster', CLAY)
                with b.at(x0 + .06, y, .0):
                    b.lathe([(q * .9, w * .8) for q, w in urn], 10, 'plaster', SLIP)
                sblock(b, (x0 + .28, y + .07, .02), (.22, .14, .24), (.60, .48, .36), mat='wood_aged')
            else:                                        # one flat stack, one gap
                for j in range(4):
                    sblock(b, (x0 - .16 + r.uniform(-.02, .02), y + .025 + .046 * j, .02), (.28, .042, .24), (.62, .52, .42), bev=.008, mat='plaster', rough=.2)
    for x, z, a in ((.35, .46, 20), (.66, .40, -35), (-.20, .52, 70)):
        with b.at(x, .022, z, ry=a):
            sblock(b, (0, 0, 0), (.22, .038, .30), (.60, .46, .36), bev=.008, mat='plaster', rough=.2)
    b.col(0, H / 2, 0, W / 2 + .06, H / 2, D / 2)


@prop()
def bench_stone(b, r):
    """Low carved bench."""
    for x in (-.62, .62):
        sblock(b, (x, .19, 0), (.26, .38, .44), STONE_W, axis=1)
        sblock(b, (x, .04, 0), (.34, .08, .50), STONE)
    sblock(b, (0, .44, 0), (1.76, .13, .54), STONE, bev=.028)
    for i in range(7):
        sblock(b, (-.66 + .22 * i, .44, .272), (.13, .06, .02), STONE_D, bev=.006)
    b.col(0, .25, 0, .88, .255, .27, walk=True)


@prop(ground=False)
def lantern_ancient(b, r):
    """Bronze bowl on three chains, burning with cold crystal light. 1.6 m drop."""
    b.lathe([(.11, 0), (.11, -.02), (.05, -.05), (0, -.05)][::-1], 10, 'bronze', BRONZE)
    b.lathe([(.07, -.42), (.085, -.43), (.085, -.45), (.07, -.46)][::-1], 10, 'bronze', VERD, crease=60)
    b.chain((0, -.05, 0), (0, -.43, 0), .085, .009, 4, tint=(.95, .80, .56))
    for k in range(3):
        a = k * 2 * np.pi / 3
        d = V3(np.cos(a), 0, np.sin(a))
        b.chain(d * .07 + [0, -.45, 0], d * .205 + [0, -1.44, 0], .085, .008, 3, tint=(.95, .80, .56))
    cup_lamp(b, -1.50, 1.05)
    b.meta.update(nocollide=True, light=[0, -1.30, 0], mount='hangs from its origin')


@prop(ground=False)
def banner_ancient(b, r):
    """Long temple cloth, moth-eaten at the foot, with the three rings of the bond."""
    W, L = .92, 2.7
    b.tube([(-W / 2 - .10, 0, .10), (W / 2 + .10, 0, .10)], .022, 8, 'bronze', BRONZE)
    for s in (-1, 1):
        with b.at(s * (W / 2 + .10), 0, .10, rz=-90 * s):
            b.lathe([(.022, 0), (.044, .02), (.040, .05), (.012, .10), (0, .12)], 8, 'bronze', BRONZE)
        b.tube([(s * .34, .05, 0), (s * .34, .05, .08), (s * .34, .0, .125), (s * .34, -.03, .10)], .012, 5, 'bronze', BRONZE)
    ph = r.random(3) * 6
    ends = 2.35 + .33 * np.array([.4, .9, .2, 1, .55, .1, .75, 1, .35, .8, .15, .95, .5])
    def fold(x, y):
        k = min(1, y / .5)
        return .10 + (.026 * np.sin(x * 11 + ph[0] + y * .5) + .012 * np.sin(x * 23 + ph[1])) * k + .02 * np.sin(y * 1.7 + ph[2]) * k
    def cl(u, v):
        x, y = (u - .5) * W * (1 - .05 * v), v * np.interp(u, np.linspace(0, 1, 13), ends)
        return x, -.02 - y, fold(x, y)
    def tone(u, v):
        e = abs(u - .5) > .41 or v < .03
        base = np.array([1.5, 1.15, .50]) if e else np.array([1, 1, 1])
        return base * (.80 + .20 * np.sin((u - .5) * W * 11 + ph[0])) * (1 - .35 * v ** 3)
    b.cloth(cl, 24, 14, W, L, tint=(.17, .44, .47), thick=.010, tintfn=tone)
    n = 28
    for R0, R1 in ((.30, .33), (.19, .225), (.06, .10)):
        a = np.linspace(0, 2 * np.pi, n, endpoint=False)
        P = [(np.cos(q) * R, -1.0 + np.sin(q) * R, fold(np.cos(q) * R, .98 - np.sin(q) * R) + .012) for R in (R0, R1) for q in a]
        b.add('canvas', P, [t for i in range(n) for t in ((i, n + i, n + (i + 1) % n), (i, n + (i + 1) % n, (i + 1) % n))], None, np.tile(V3(0, 0, 1), (2 * n, 1)), (.86, .66, .30))
    for y in (-1.62, -1.72):
        P = [(x, y + dy, fold(x, -y - dy) + .012) for x in np.linspace(-.30, .30, 13) for dy in (0, .035)]
        b.add('canvas', P, [t for i in range(12) for t in ((2 * i, 2 * i + 2, 2 * i + 3), (2 * i, 2 * i + 3, 2 * i + 1))], None, np.tile(V3(0, 0, 1), (26, 1)), (.86, .66, .30))
    b.meta.update(nocollide=True, mount='wall plane is z=0, rod at y=0')


@prop()
def offerings(b, r):
    """Bowls, small lights and a wreath left on the floor."""
    bowl(b, 0, 0, 0, .15, .08, 'bronze', BRONZE, (.08, .26, .24))
    bowl(b, .30, 0, .12, .09, .05, 'plaster', CLAY, (.70, .54, .22))
    bowl(b, -.28, 0, .10, .10, .055, 'plaster', SLIP, (.36, .16, .10))
    for x, z, h, l in ((.16, -.16, .10, 1), (-.15, -.18, .13, 1), (.02, -.26, .07, 1), (.34, -.12, .05, 0)):
        candle(b, x, 0, z, h, .020, bool(l))
    a = np.linspace(0, 2 * np.pi, 16, endpoint=False)
    b.tube([(-.02 + np.cos(q) * .16, .024 + .008 * np.sin(q * 5), .34 + np.sin(q) * .13) for q in a], .018, 5, 'straw', (.7, .72, .40), closed=True)
    for q in a[::3]:
        shard(b, (-.02 + np.cos(q) * .16, .03, .34 + np.sin(q) * .13), (-.02 + np.cos(q) * .19, .075, .34 + np.sin(q) * .155), .010)
    b.meta.update(nocollide=True, light=[0, .22, -.1])


@prop(ground=False)
def wall_chains(b, r):
    """Bronze ring plate with chains and hooks for lifting sluice plates."""
    sblock(b, (0, 0, .05), (.62, .62, .12), STONE_W)
    with b.at(0, 0, .11, rx=90):
        b.lathe([(.20, 0), (.20, .02), (.15, .032), (.05, .036), (.05, .06), (0, .065)], 16, 'bronze', BRONZE, crease=30)
    a = np.linspace(0, 2 * np.pi, 14, endpoint=False)
    b.tube([(np.cos(q) * .13, -.16 + np.sin(q) * .13, .19 + .02 * np.sin(q)) for q in a], .017, 6, 'bronze', VERD, closed=True)
    for x, l in ((-.07, 1.15), (.0, .80), (.08, 1.35)):
        b.chain((x, -.28, .19), (x * 1.8, -.28 - l, .15), .10, .010, 4, tint=(.92, .78, .56))
        y = -.30 - l
        b.tube([(x * 1.8, y + .02, .15), (x * 1.8, y - .05, .15), (x * 1.8 + .04, y - .09, .15), (x * 1.8 + .01, y - .14, .15), (x * 1.8 - .035, y - .11, .15)], [.012, .013, .015, .012, .006], 5, 'bronze', BRONZE)
    b.meta.update(nocollide=True, mount='wall plane is z=0; plate about 2.4 m up')


@prop(ground=False)
def gauge_board(b, r):
    """Water gauges of the old engineers: three dials and a rising scale under a bronze hood."""
    sblock(b, (0, 0, .05), (1.70, .95, .13), STONE)
    sblock(b, (0, .54, .10), (1.86, .12, .26), STONE_W)
    b.tube([(-.95, .48, .05), (-.95, -.60, .05), (-.95, -1.5, .05)], .045, 8, 'bronze', VERD)
    b.tube([(.95, .30, .05), (.95, -.60, .05), (.95, -1.5, .05)], .045, 8, 'bronze', VERD)
    for y in (.30, -.35, -1.1):
        for s in (-1, 1):
            with b.at(s * .95, y, .05):
                b.lathe([(.045, -.03), (.064, -.03), (.064, .03), (.045, .03)], 8, 'bronze', BRONZE, crease=30)
    for i, (x, R, q) in enumerate(((-.50, .24, 50), (.06, .24, -35), (.55, .17, 130))):
        with b.at(x, .10, .115, rx=90):
            b.lathe([(R, 0), (R, .035), (R - .03, .045), (R - .04, .02), (0, .02)], 20, 'bronze', BRONZE, crease=30)
        for k in range(9):
            a = np.radians(-140 + 35 * k + 90)
            d = V3(np.cos(a), np.sin(a), 0)
            b.bar(V3(x, .10, .137) + d * (R - .095), V3(x, .10, .137) + d * (R - .052), .010, .003, (0, 0, 1), 'glow', TEAL, var=0)
        a = np.radians(q + 90)
        d = V3(np.cos(a), np.sin(a), 0)
        b.bar(V3(x, .10, .142) - d * .04, V3(x, .10, .142) + d * (R - .07), .016, .008, (0, 0, 1), 'bronze', (1, .7, .4), var=0)
        b.bolt((x, .10, .15), (0, 0, 1), .022, .010)
    for k in range(12):
        b.bar((-.70 + .115 * k, -.33, .118), (-.70 + .115 * k, -.33 + (.12 if k % 3 == 0 else .07), .118), .012, .004, (0, 0, 1), 'bronze', BRONZE)
    b.bar((-.74, -.345, .118), (.60, -.345, .118), .014, .004, (0, 0, 1), 'bronze', BRONZE)
    b.meta.update(nocollide=True, mount='wall plane is z=0; centre about 1.75 m up')


@prop()
def fallen_bricks(b, r):
    """Where the wall is giving way: a skirt of fallen masonry against it, faces +Z."""
    for i in range(20):
        t = r.random()
        x, z = r.uniform(-.95, .95), .08 + t * .95
        h = max(0, .42 * (1 - t) * (1 - abs(x) * .7))
        s = r.uniform(.6, 1.1)
        with b.at(x, .07 + h * r.uniform(.3, 1), z, ry=r.uniform(0, 360), rx=r.uniform(-28, 28) * (1 - t * .6), rz=r.uniform(-20, 20)):
            b.block((0, 0, 0), (.36 * s, .17 * s, .22 * s), 'masonry', 0, bev=.022, seg=1, tint=b.shade((.80, .80, .76), .2), rough=1.3)
    for i in range(16):
        s = r.uniform(.05, .13)
        b.stone((r.uniform(-1.2, 1.2), s * .28, r.uniform(.1, 1.35)), (s, s * .7, s), 'masonry', 8, (.8, .8, .77))
    b.col(0, .2, .30, .70, .2, .28)


# ---------------------------------------------------------------- what grows

def crystals_(b, r, up=1):
    """Seam of cold crystal breaking out of a rock wall, 1.8 m long."""
    for i in range(11):
        t = (i + .5) / 11
        x, y = -.9 + 1.8 * t, up * (-.30 + .62 * t + .10 * np.sin(6 * t))
        b.stone((x, y + r.uniform(-.10, .10), .01), (r.uniform(.24, .40), r.uniform(.18, .30), .20), 'rock_cave', 11, (.62, .66, .68))
    for i in range(24):
        t = r.random()
        x, y = -.85 + 1.7 * t, up * (-.30 + .62 * t + .10 * np.sin(6 * t)) + r.uniform(-.06, .06)
        l = r.uniform(.12, .34) * (1.2 - abs(t - .5))
        d = unit(V3(r.uniform(-.7, .7), r.uniform(-.6, .7), 1.0))
        shard(b, V3(x, y, .02), V3(x, y, .04) + d * l, l * .14 + .010, (.45, .95, 1) if i % 3 else (.55, 1, .85))
    b.meta.update(nocollide=True, light=[0, 0, .5], mount='wall plane is z=0')


@prop(ground=False)
def vein_crystal(b, r):
    crystals_(b, r)


@prop(ground=False)
def vein_crystal_b(b, r):
    crystals_(b, r, -.6)


@prop(ground=False)
def vein_ore(b, r):
    """Bright ore in the rock with the miners' chisel marks round it, 1.6 m long."""
    for i in range(12):
        t = (i + .5) / 12
        x, y = -.8 + 1.6 * t, .26 - .50 * t + .09 * np.sin(7 * t)
        b.stone((x, y + r.uniform(-.09, .09), .0), (r.uniform(.24, .38), r.uniform(.18, .28), .17), 'rock_cave', 11, (.58, .56, .54))
    for i in range(30):
        t = r.random()
        x, y = -.78 + 1.56 * t, .26 - .50 * t + .09 * np.sin(7 * t) + r.normal(0, .045)
        s = r.uniform(.035, .10)
        b.stone((x, y, .085), (s * 1.3, s, s), 'bronze', 9, (1, .82, .42), soft=.2)
    b.meta.update(nocollide=True, mount='wall plane is z=0')


@prop(ground=False)
def glow_strings(b, r):
    """Silk threads with glowing beads, hanging from the roof. 2.6 m at the longest."""
    for i in range(15):
        a, d = i * 2.4, .85 * np.sqrt((i + .5) / 15)
        x, z, l = np.cos(a) * d, np.sin(a) * d, r.uniform(.8, 2.6)
        sw = r.uniform(-.05, .05, 2)
        b.tube([(x, .10, z), (x + sw[0], -l * .5, z + sw[1]), (x, -l, z)], .0045, 3, 'shroom_stem', (.62, .95, .9), cap=False)
        for k in range(int(r.integers(2, 5))):
            y = -l * (1 - .23 * k)
            R = (.026 if k == 0 else .014) * r.uniform(.8, 1.25)
            t = -y / l
            c = (x + sw[0] * 4 * t * (1 - t) * .95, y, z + sw[1] * 4 * t * (1 - t) * .95)
            b.lathe([(0, -R * 1.4), (R, -R * .2), (R * .7, R * .8), (0, R * 1.5)], 6, 'glow', (.05, .80, .62) if i % 3 else (.10, .55, .95), var=0, crease=180, c=c)
    b.meta.update(nocollide=True, light=[0, -1.4, 0], mount='hangs from its origin')


def growth_(b, r):
    """Moss mats, bracket mushrooms and hanging roots on damp stone, 1.7 m wide."""
    for c in range(3):                                   # three ragged mats, each of many small flat pads
        cx, cy = -.55 + .5 * c + r.uniform(-.12, .12), r.uniform(-.22, .28)
        for i in range(12):
            q, k = r.uniform(0, 6.28), r.uniform(0, 1) ** .7
            x, y, s = cx + np.cos(q) * k * .34, cy + np.sin(q) * k * .30, (.30 - .17 * k) * r.uniform(.8, 1.25)
            b.stone((x, y, -.015), (s, s * r.uniform(.6, .9), .07), 'moss', 14, tuple(np.array((.50, .66, .42)) * r.uniform(.75, 1.05)), soft=1.0)
        for i in range(3 + c % 2):                       # brackets one over another on the mat
            R = r.uniform(.05, .11)
            x, y = cx + r.uniform(-.2, .2), cy + .16 - .13 * i
            with b.at(x, y, .0, rx=12 + r.uniform(-6, 8), rz=r.uniform(-10, 10)):
                b.lathe([(R * .2, -R * .1), (R * .96, R * .16), (R * 1.02, R * .26), (R * .72, R * .46), (0, R * .56)], 12, 'shroom_cap', (.34, .78, .62) if i % 2 else (.36, .66, .78), crease=60)
    for i in range(8):
        x = -.75 + 1.5 * (i + .5) / 8 + r.uniform(-.05, .05)
        l = r.uniform(.4, 1.15)
        b.tube([(x, .5, -.01), (x + r.uniform(-.06, .06), .5 - l * .5, .05), (x + r.uniform(-.09, .09), .5 - l, .03)], [.012, .008, .003], 5, 'bark', (.5, .44, .38), cap=False)
    b.meta.update(nocollide=True, mount='wall plane is z=0')


@prop(ground=False)
def wall_growth(b, r):
    growth_(b, r)


@prop(ground=False)
def wall_growth_b(b, r):
    growth_(b, r)


@prop()
def nest(b, r):
    """A bed of twigs, straw and shed feathers under the rock."""
    for i in range(34):
        a, k = r.uniform(0, 6.28), r.uniform(.75, 1.05)
        p = V3(np.cos(a) * .52 * k, .05 + .13 * r.random(), np.sin(a) * .46 * k)
        t = V3(-np.sin(a), r.uniform(-.15, .20), np.cos(a)) * r.uniform(.18, .34)
        b.tube([p - t, p + V3(np.cos(a), 0, np.sin(a)) * .05, p + t], [.004, .010, .005], 4, 'bark', (.8, .68, .55), cap=False)
    a = np.linspace(0, 2 * np.pi, 16, endpoint=False)
    b.add('straw', [(np.cos(q) * .46, .07, np.sin(q) * .40) for q in a] + [(0, .03, 0)], [((i + 1) % 16, i, 16) for i in range(16)], None, None, (.70, .62, .44))
    for i in range(6):
        q, d = r.uniform(0, 6.28), r.uniform(.1, .62)
        with b.at(np.cos(q) * d, .085, np.sin(q) * d, ry=r.uniform(0, 360)):
            l = r.uniform(.14, .22)
            b.cloth(lambda u, v: ((u - .5) * .034 * np.sin(np.pi * (v * .9 + .08)), .012 * np.sin(np.pi * v), (v - .5) * l), 2, 4, .04, l, tint=(.16, .17, .20) if i % 2 else (.70, .72, .74), flip=True, thick=.0015)
    b.meta['nocollide'] = True


# ---------------------------------------------------------------- the village

@prop()
def clothes_line(b, r):
    """Washing between two poles, 4.4 m."""
    for s in (-1, 1):
        b.log((s * 2.2, -.05, 0), (s * 2.24, 2.15, .02), .055, .045, 7, 2, tint=(.9, .82, .72))
        b.beam((s * 2.24, 2.02, -.22), (s * 2.24, 2.02, .22), .05, .05, seg=1, tint=MID)
    line = lambda x: 2.05 - .16 * (1 - (x / 2.2) ** 2)
    b.tube([(x, line(x), 0) for x in np.linspace(-2.22, 2.22, 13)], .008, 4, 'rope')
    for x0, w, l, c, ph in ((-1.45, .85, .95, (.86, .82, .74), 0), (-.42, .62, .75, (.46, .24, .18), 2), (.42, .50, .62, (.30, .40, .42), 4), (1.35, .95, 1.05, (.80, .74, .62), 1)):
        b.cloth(lambda u, v: (x0 + (u - .5) * w * (1 - .04 * v), line(x0 + (u - .5) * w) + .01 - l * v, .04 * v * np.sin(7 * u + ph) + .05 * v), 8, 5, w, l, tint=c, thick=.010)
        for s in (-1, 1):
            b.stick((x0 + s * (w / 2 - .05), line(x0 + s * (w / 2 - .05)) - .04, .008), (x0 + s * (w / 2 - .05), line(x0 + s * (w / 2 - .05)) + .05, .008), .018, tint=WARM)
    for s in (-1, 1):
        b.col(s * 2.22, 1.05, 0, .07, 1.05, .07)


@prop()
def market_stall(b, r):
    """Small covered stall with roots, bread and cloth, awning striped rust and cream."""
    W, D = 2.1, 1.0
    for x in (-1, 1):
        b.beam((x * W / 2, 0, D / 2 - .05), (x * W / 2, 2.05, D / 2 - .05), .08, .08, seg=2, tint=MID, ends='flat')
        b.beam((x * W / 2, 0, -D / 2 + .05), (x * W / 2, 2.40, -D / 2 + .05), .08, .08, seg=2, tint=MID, ends='flat')
        b.beam((x * W / 2, 2.40, -D / 2), (x * W / 2, 2.05, D / 2 + .25), .06, .06, seg=1, tint=DARK)
        b.beam((x * W / 2, .78, -D / 2 + .05), (x * W / 2, .78, D / 2 - .05), .06, .08, seg=1, tint=DARK)
    for i in range(5):
        z = -D / 2 + .08 + (D - .16) * i / 4
        b.plank((-W / 2 - .05, .84, z), (W / 2 + .05, .84, z), (D - .1) / 4.4, .035, tint=(.84, .76, .66), seg=2)
    for i in range(4):
        b.plank((-W / 2, .20 + .16 * i, D / 2 - .02), (W / 2, .20 + .16 * i, D / 2 - .02), .14, .024, up=(0, 0, 1), tint=(.72, .64, .55), seg=2)
    def aw(u, v):
        s = np.sin(np.pi * u) * .06
        z, y = -D / 2 - .06 + v * (D + .42), 2.46 - .42 * v - s * np.sin(np.pi * v)
        return (u - .5) * (W + .24), y - (.0 if v < .999 else 0), z
    b.cloth(aw, 12, 6, W + .24, D + .5, tint=(1, 1, 1), flip=True, thick=.012, tintfn=lambda u, v: np.array([.62, .25, .16]) if int(u * 12 * .999 + .25) % 4 < 2 else np.array([.95, .86, .70]))
    b.cloth(lambda u, v: ((u - .5) * (W + .24), 2.04 - v * (.16 + .05 * np.sin(u * 37.7) ** 2), D / 2 + .36 + .01 * np.sin(20 * u)), 24, 1, W + .24, .2, tint=(1, 1, 1), thick=.010, tintfn=lambda u, v: np.array([.62, .25, .16]) if int(u * 12 * .999 + .25) % 4 < 2 else np.array([.95, .86, .70]))
    for x, c, m in ((-.72, (.72, .42, .16), .055), (-.22, (.56, .16, .10), .042), (.28, (.42, .50, .20), .050)):
        with b.at(x, .86, .10, rx=12):
            for s in (-1, 1):
                b.plank((-.21, .06, s * .24), (.21, .06, s * .24), .12, .016, up=(0, 0, 1), tint=(.9, .82, .70))
                b.plank((s * .21, .06, -.24), (s * .21, .06, .24), .12, .016, up=(1, 0, 0), tint=(.9, .82, .70))
            for i in range(20):
                b.stone((-.155 + .078 * (i % 5) + r.uniform(-.01, .01), .06 + .02 * r.random(), -.17 + .11 * (i // 5)), (m * 1.9, m * 1.6, m * 2.1), 'plaster', 9, c, soft=.9)
    for i in range(3):
        b.lathe([(0, 0), (.095, .012), (.110, .045), (.080, .085), (0, .10)], 9, 'plaster', (.72, .46, .22), c=(.66 + .12 * (i % 2), .86, -.14 + .19 * i), wob=.05, crease=180)
    b.tube([(-.8, 2.20, .1), (-.8, 1.92, .1)], .005, 3, 'rope')
    for i in range(7):                                   # hanging onions
        b.lathe([(0, -.05), (.036, -.028), (.034, .01), (.008, .05), (0, .07)], 7, 'plaster', (.80, .50, .24), c=(-.8 + .035 * np.cos(i * 2.2), 1.92 - .05 * i, .1 + .035 * np.sin(i * 2.2)), crease=180)
    b.col(0, .45, 0, W / 2 + .05, .45, D / 2)
    b.col(0, 1.6, -D / 2 + .05, W / 2, .8, .06)


@prop()
def chopping_block(b, r):
    """Stump with an axe in it and split logs round it."""
    b.log((0, -.03, 0), (.01, .50, .0), .27, .25, 12, 2, tint=(.9, .84, .78), bend=.0)
    with b.at(.03, .49, .02, rz=-34, ry=25):
        b.beam((0, .02, 0), (0, .72, 0), .034, .046, bev=.011, seg=3, bend=.02, tint=WARM)
        b.add('iron_worn', [(-.03, -.02, .013), (-.03, .09, .013), (-.03, -.02, -.013), (-.03, .09, -.013), (.13, -.045, 0), (.13, .115, 0)], [(0, 4, 5), (0, 5, 1), (2, 5, 4), (2, 3, 5), (1, 5, 3), (0, 2, 4), (0, 1, 3), (0, 3, 2)], None, None, (.92, .90, .88), flat=True)
    for i in range(9):
        a, d = i * 2.4 + r.uniform(-.3, .3), r.uniform(.42, .85)
        with b.at(np.cos(a) * d, .07, np.sin(a) * d, ry=r.uniform(0, 360)):
            b.log((-.19, 0, 0), (.19, .01, 0), .068, .062, 6, 1, tint=(.9, .82, .74))
    b.col(0, .25, 0, .27, .25, .27)
