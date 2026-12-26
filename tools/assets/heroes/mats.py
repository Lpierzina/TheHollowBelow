"""Procedural Cycles materials that are baked to the game textures. Heights are in metres so bumps are physically scaled.
Every material exposes colour / roughness / metalness / emission / height; bake.py routes one of them to the output per pass."""
import bpy
import numpy as np


def srgb(h):
    """'#rrggbb' or (r,g,b) 0..255 sRGB -> linear rgb."""
    if isinstance(h, str): h = [int(h[i:i + 2], 16) for i in (1, 3, 5)]
    c = np.array(h, float) / 255; return tuple(np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4))


class S:
    """Socket wrapper with arithmetic."""
    def __init__(s, g, k): s.g, s.k = g, k
    def _b(s, op, o, r=False): return s.g.math(op, o, s) if r else s.g.math(op, s, o)
    def __add__(s, o): return s._b('ADD', o)
    __radd__ = __add__
    def __sub__(s, o): return s._b('SUBTRACT', o)
    def __rsub__(s, o): return s._b('SUBTRACT', o, True)
    def __mul__(s, o): return s._b('MULTIPLY', o)
    __rmul__ = __mul__
    def __truediv__(s, o): return s._b('DIVIDE', o)
    def __pow__(s, o): return s._b('POWER', o)
    def abs(s): return s.g.math('ABSOLUTE', s, 0)
    def sin(s): return s.g.math('SINE', s, 0)
    def fract(s): return s.g.math('FRACT', s, 0)
    def floor(s): return s.g.math('FLOOR', s, 0)
    def max(s, o): return s._b('MAXIMUM', o)
    def min(s, o): return s._b('MINIMUM', o)
    def clamp(s): return s.g.math('ADD', s, 0, clamp=True)
    def step(s, a, b, lo=0., hi=1.): return s.g.ss(s, a, b, lo, hi)


class G:
    def __init__(s, name):
        s.m = bpy.data.materials.new(name)
        try: s.m.use_nodes = True
        except Exception: pass
        s.t = s.m.node_tree; s.t.nodes.clear(); s.c = {}
    def n(s, ty, **kw):
        x = s.t.nodes.new(ty)
        for k, v in kw.items(): setattr(x, k, v)
        return x
    def put(s, sock, v):
        if isinstance(v, S): s.t.links.new(v.k, sock)
        elif v is not None:
            try: sock.default_value = v
            except Exception: sock.default_value = tuple(v) + (1,) if len(v) == 3 else v
    def math(s, op, a, b=0., clamp=False):
        x = s.n('ShaderNodeMath', operation=op, use_clamp=clamp); s.put(x.inputs[0], a); s.put(x.inputs[1], b); return S(s, x.outputs[0])
    def ss(s, x, a, b, lo=0., hi=1.):
        """smoothstep from lo (x<=a) to hi (x>=b); a may exceed b."""
        n = s.n('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); s.put(n.inputs[0], x)
        if isinstance(a, (int, float)) and isinstance(b, (int, float)) and a > b: a, b, lo, hi = b, a, hi, lo
        for i, v in zip((1, 2, 3, 4), (a, b, lo, hi)): s.put(n.inputs[i], v)
        return S(s, n.outputs[0])
    def attr(s, name, vec=False):
        k = ('a', name, vec)
        if k not in s.c: x = s.n('ShaderNodeAttribute', attribute_name=name); s.c[k] = S(s, x.outputs['Vector' if vec else 'Fac'])
        return s.c[k]
    def uv(s):
        if 'uv' not in s.c: s.c['uv'] = S(s, s.n('ShaderNodeUVMap', uv_map='UVMap').outputs[0])
        return s.c['uv']
    def pos(s):
        return s.attr('rest', True)  # undeformed Blender-space position, so exploded bakes keep continuous noise
    def sep(s, v):
        x = s.n('ShaderNodeSeparateXYZ'); s.put(x.inputs[0], v); return [S(s, o) for o in x.outputs]
    def vec(s, x=0., y=0., z=0.):
        c = s.n('ShaderNodeCombineXYZ')
        for i, v in enumerate((x, y, z)): s.put(c.inputs[i], v)
        return S(s, c.outputs[0])
    def noise(s, scale, detail=3, rough=.5, dist=0., v=None, color=False):
        x = s.n('ShaderNodeTexNoise'); s.put(x.inputs['Vector'], v or s.pos()); s.put(x.inputs['Scale'], scale); s.put(x.inputs['Detail'], detail); s.put(x.inputs['Roughness'], rough); s.put(x.inputs['Distortion'], dist)
        return S(s, x.outputs[1 if color else 0])
    def voronoi(s, scale, feature='F1', v=None, out='Distance', rnd=1.):
        x = s.n('ShaderNodeTexVoronoi', feature=feature); s.put(x.inputs['Vector'], v or s.pos()); s.put(x.inputs['Scale'], scale); s.put(x.inputs['Randomness'], rnd); return S(s, x.outputs[out])
    def scale(s, v, k):
        x = s.n('ShaderNodeVectorMath', operation='MULTIPLY'); s.put(x.inputs[0], v); s.put(x.inputs[1], k if isinstance(k, (tuple, S)) else (k, k, k)); return S(s, x.outputs[0])
    def vadd(s, v, k):
        x = s.n('ShaderNodeVectorMath', operation='ADD'); s.put(x.inputs[0], v); s.put(x.inputs[1], k); return S(s, x.outputs[0])
    def mix(s, a, b, t, mode='MIX'):
        x = s.n('ShaderNodeMix', data_type='RGBA', blend_type=mode, clamp_factor=True); s.put(x.inputs[0], t); s.put(x.inputs[6], a); s.put(x.inputs[7], b); return S(s, x.outputs[2])
    def hsv(s, c, h=.5, sat=1., v=1.):
        x = s.n('ShaderNodeHueSaturation'); s.put(x.inputs['Hue'], h); s.put(x.inputs['Saturation'], sat); s.put(x.inputs['Value'], v); s.put(x.inputs['Color'], c); return S(s, x.outputs[0])
    def ramp(s, f, stops):
        x = s.n('ShaderNodeValToRGB'); s.put(x.inputs[0], f); e = x.color_ramp.elements
        while len(e) < len(stops): e.new(.5)
        for q, (p, c) in zip(e, stops): q.position = p; q.color = tuple(c) + (1,)
        return S(s, x.outputs[0])
    def img(s, image, v, ext='REPEAT', interp='Cubic'):
        x = s.n('ShaderNodeTexImage', image=image, extension=ext, interpolation=interp); s.put(x.inputs[0], v); return S(s, x.outputs[0])
    def out(s, color, rough=.7, metal=0., height=None, emit=None, alpha=None):
        """Store the channel sockets; see `route`."""
        s.o = s.n('ShaderNodeOutputMaterial'); e = s.n('ShaderNodeEmission'); s.t.links.new(e.outputs[0], s.o.inputs[0])
        p = s.n('ShaderNodeBsdfPrincipled')
        if height is not None:
            b = s.n('ShaderNodeBump'); b.inputs['Strength'].default_value = 1; b.inputs['Distance'].default_value = 1; s.put(b.inputs['Height'], height); s.t.links.new(b.outputs[0], p.inputs['Normal'])
        rm = s.vec(1. if alpha is None else alpha, rough, metal)
        s.put(p.inputs['Base Color'], color if isinstance(color, S) else tuple(color) + (1,)); s.put(p.inputs['Roughness'], rough); s.put(p.inputs['Metallic'], metal)
        PASS[s.m.name] = dict(e=e, p=p, o=s.o, color=color, rm=rm, emit=emit if emit is not None else (0., 0., 0.), g=s)
        return s.m


PASS = {}


def route(which):
    """Switch every material to one pass: color | rm (alpha, roughness, metal) | emit | shaded."""
    for d in PASS.values():
        t = d['g'].t
        if which == 'shaded': t.links.new(d['p'].outputs[0], d['o'].inputs[0]); continue
        t.links.new(d['e'].outputs[0], d['o'].inputs[0]); s = d['e'].inputs[0]
        for l in list(s.links): t.links.remove(l)
        d['g'].put(s, d[which] if isinstance(d[which], S) else tuple(d[which]) + (1,))


def np_image(name, a, noncolor=True):
    """numpy (h,w) or (h,w,3) 0..1 (row 0 = bottom) -> bpy image."""
    a = np.asarray(a, np.float32); h, w = a.shape[:2]
    if a.ndim == 2: a = np.repeat(a[..., None], 3, 2)
    im = bpy.data.images.new(name, w, h, float_buffer=True, is_data=noncolor); im.pixels.foreach_set(np.concatenate([a[..., :3], np.ones((h, w, 1), np.float32)], 2).ravel()); im.pack(); return im


# --- shared layers ------------------------------------------------------------------------------------------------------
def _dirt(g, col, k=.5, tint=(.018, .013, .010)):
    """Grime in cavities (vertex attr cav 0..1) and rising from the ground (attr hgt = height in metres)."""
    cav = g.attr('cav'); n = g.noise(9, 4, .6); f = (cav * 1.15 * (.6 + n * .8)).clamp() * k
    low = g.attr('hgt').step(.62, .02) * n.step(.30, .62) * min(k * 1.3, 1)
    col = g.mix(col, tint, f); return g.mix(col, (.055, .042, .030), low * .75), f


def _stitch(g, at=.006, pitch=.0075, w=.0011, gap=.62):
    """(mask, height) of a running stitch parallel to the hem."""
    h, s = g.attr('hem'), g.attr('hems'); x = (s / pitch).fract(); across = 1. - ((h - at).abs() / w); along = 1. - (((x - .5).abs() / (gap * .5)) ** 4)
    m = (across.max(0.) * along.max(0.)).clamp(); m = m.step(.02, .55); hole = (h - at).abs().step(w * 2.4, w * .4)
    return m, hole


def leather(name, color, dark=None, wear=.5, grain=1.0, stitch=None, thread='#8d7650', rough=.62, tooled=None, cracks=.4, dirt=.55, studs=None, panel=None, strap=None):
    """Vegetable-tanned leather. stitch: hem distance (m); studs: (hem distance, pitch, radius, metal colour); panel: vertical quilting spacing;
    strap: width -> stitches and edge paint from strap UVs; tooled: (bpy image, scale u, scale v, depth)."""
    g = G(name); c = srgb(color); d = srgb(dark) if dark else tuple(x * .38 for x in c); wear_a, cav = g.attr('wear'), g.attr('cav')
    big, mid = g.noise(5.5, 4, .6, .3), g.noise(26, 4, .6)
    col = g.mix(d, c, big.step(.28, .68)); col = g.mix(col, g.hsv(c, .485, 1.12, 1.25), mid.step(.52, .74) * .45); col = g.hsv(col, .5, 1., g.attr('tone') * .5 + .75)
    v = g.voronoi(520 * grain); pores = v.step(.0, .55); cr = g.voronoi(46, 'DISTANCE_TO_EDGE', v=g.vadd(g.pos(), g.scale(g.noise(18, 3, .6, color=True), .05))); crack = cr.step(.035, .0) * g.noise(7, 3).step(.50, .66) * cracks
    height = pores * .00020 + mid * .0011 + g.noise(160, 2) * .00035 - crack * .0008
    # worn edges: lighter, smoother, scuffed
    hem_h = g.attr('hem'); e = (wear_a * 1.0 + hem_h.step(.0042, .0) * .55) * (.35 + g.noise(38, 4, .65) * 1.3); e = e.step(.30, .78) * wear
    scuff = g.noise(60, 5, .75, .8, v=g.scale(g.pos(), (1., 1., .35))).step(.61, .72) * wear * .6
    pale = tuple(min(1, x * 2.6 + .035) for x in c); col = g.mix(col, pale, (e * .78 + scuff * .35).clamp()); col = g.mix(col, tuple(x * .3 for x in d), crack * .8)
    r = rough + pores * .10 - e * .12 + mid * .12 - .10; metal = 0.
    # burnished darker line right before the edge
    col = g.mix(col, tuple(x * .45 for x in d), (hem_h.step(.0105, .0065) * hem_h.step(.0035, .0055)) * .55)
    if stitch:
        m, hole = _stitch(g, stitch); col = g.mix(col, tuple(x * .35 for x in d), hole * .6); col = g.mix(col, srgb(thread), m); height = height - hole * .0009 + m * .0011; r = r + m * .12
    if panel:
        u, _, _ = g.sep(g.uv()); x = ((u / panel).fract() - .5).abs() * panel; gr = x.step(.0045, .0); height = height - gr * .0022 + x.step(.0, .02) * .0012; col = g.mix(col, tuple(x_ * .25 for x_ in d), gr * .75)
        sx = (x - .0085).abs(); w = g.sep(g.uv())[1]; al = (((w / .008).fract() - .5).abs() * 2.).step(.85, .55); st = sx.step(.0011, .0004) * al; col = g.mix(col, srgb(thread), st * .9); height = height + st * .0008
    if strap:
        _, w, _ = g.sep(g.uv()); u = g.sep(g.uv())[0]; x = (strap / 2 - (w - strap / 2).abs()); inside = x.step(.0, .001); al = (((u / .0075).fract() - .5).abs() * 2.).step(.80, .5); st = (x - .0042).abs().step(.0010, .0004) * al * inside
        grv = (x - .0042).abs().step(.0022, .0006) * inside; col = g.mix(col, tuple(q * .3 for q in d), grv * .5); col = g.mix(col, srgb(thread), st * .85); height = height - grv * .0007 + st * .0009
    if tooled:
        im, su, sv, dep = tooled; u, w, _ = g.sep(g.uv()); t = g.sep(g.img(im, g.vec(u / su, w / sv)))[0]; height = height - t * dep; col = g.mix(col, tuple(q * .22 for q in d), t * .72); r = r + t * .1
    if studs:
        at, pitch, rad, mc = studs; s = g.attr('hems'); x = ((s / pitch).fract() - .5) * pitch; q = (x * x + (hem_h - at) * (hem_h - at)) ** .5; st = q.step(rad, rad * .86); dome = (1. - (q / rad).min(1.) ** 2.) ** .5
        ring = q.step(rad * 1.7, rad) * (1. - st); height = height * (1. - st) + dome * st * rad * .75 - ring * .0006; col = g.mix(col, tuple(x_ * .3 for x_ in d), ring * .7); mcol = g.mix(srgb(mc), tuple(x_ * .25 for x_ in srgb(mc)), (cav + g.noise(70, 3).step(.5, .7) * .6).clamp()); col = g.mix(col, mcol, st); r = g.ss(st, 0., 1., 0., 1.) * -.0 + r * (1. - st) + st * .38; metal = st * .95
    col, f = _dirt(g, col, dirt); r = (r + f * .2).clamp()
    return g.out(col, r, metal, height)


def cloth(name, color, dark=None, weave=1.0, kind='plain', rough=.9, stitch=None, thread=None, fray=.5, dirt=.5, wear=.4, stripe=None, pattern=None, trim=None, sheen=.25):
    """Woven fabric. kind: plain | twill | knit | wool | velvet. pattern: (image, su, sv, colour, height, emit) in UV metres.
    trim: (width from hem, colour, kind) coloured border. """
    g = G(name); c = srgb(color); d = srgb(dark) if dark else tuple(x * .42 for x in c); wear_a, cav, h = g.attr('wear'), g.attr('cav'), g.attr('hem')
    big, mid = g.noise(4.5, 4, .6, .4), g.noise(22, 4, .65); col = g.mix(d, c, big.step(.25, .70)); col = g.mix(col, g.hsv(c, .51, 1.1, 1.22), mid.step(.55, .78) * .4); col = g.hsv(col, .5, 1., g.attr('tone') * .5 + .75)
    u, v, _ = g.sep(g.uv()); k = 780 * weave
    if kind == 'knit':
        k = 150 * weave; x = (u * k).fract() - .5; y = v * k * 1.15 + x.abs() * 1.1; w = 1. - ((y.fract() - .5).abs() * 2.) ** 2.; w = w * (1. - (x.abs() * 2.) ** 6.); height = w * .0011; col = g.mix(col, d, (1. - w) * .6)
    elif kind == 'twill': w = ((u * k + v * k * .6)).sin() * .5 + .5; height = w * .00022; col = g.mix(col, d, (1. - w) * .22)
    elif kind in ('wool', 'velvet'): w = g.noise(900 * weave, 2, .7); height = w * .00030 + g.noise(240, 3, .7) * .0004; col = g.mix(col, g.hsv(c, .5, .9, 1.35), w.step(.5, .8) * .25)
    else:
        a, b = (u * k).sin(), (v * k).sin(); w = a.abs() * .5 + b.abs() * .5; slub = g.noise(1., 3, .6, v=g.vec(u * 90, v * 900, 0.)) * .5 + g.noise(1., 3, .6, v=g.vec(u * 900, v * 90, 3.)) * .5
        height = w * .00020 + slub * .00055; col = g.mix(col, d, (1. - w) * .20 + slub.step(.52, .40) * .22); col = g.mix(col, g.hsv(c, .5, .85, 1.3), slub.step(.54, .66) * .22)
    height = height + mid * .0010
    if stripe: su, sw, sc = stripe; x = ((v / su).fract() - .5).abs() * su; m = x.step(sw * .5, sw * .5 - .0012); col = g.mix(col, srgb(sc), m * .85)
    r = rough + 0.
    if pattern:
        im, su, sv, pc, ph, _ = pattern; t = g.sep(g.img(im, g.vec(u / su, v / sv)))[0]; col = g.mix(col, srgb(pc), t * .92); height = height + t * ph; r = r - t * .25
    emit = None
    if trim:
        tw, tc, tk = trim; t = h.step(tw, tw - .0015); tcol = g.mix(tuple(x * .45 for x in srgb(tc)), srgb(tc), mid.step(.3, .7)); col = g.mix(col, tcol, t); height = height + t * .0010
        if isinstance(tk, tuple):  # border ornament image along the hem: (image, length, depth, colour, emissive colour or None)
            im, L, dep, oc, ec = tk; s = g.attr('hems'); o = g.sep(g.img(im, g.vec(s / L, h / tw)))[0] * t; col = g.mix(col, srgb(oc), o); height = height + o * dep; r = r - o * .3
            if ec: emit = g.mix((0., 0., 0.), srgb(ec), o)
    col = g.mix(col, g.hsv(col, .5, .8, 1.7), wear_a.step(.25, .9) * wear * .55 + sheen * .0)
    if fray: f = h.step(.012, .0) * (.3 + g.noise(300, 3, .8) * 1.1); col = g.mix(col, tuple(x * 1.7 + .01 for x in c), f * fray * .55)
    if stitch: m, hole = _stitch(g, stitch, .006, .0008, .55); col = g.mix(col, tuple(x * .4 for x in d), hole * .5); col = g.mix(col, srgb(thread or color), m); height = height - hole * .0011 + m * .0006
    col, f = _dirt(g, col, dirt); return g.out(col, (r + f * .05).clamp(), 0., height, emit)


def metal(name, color='#8a8f96', tint2=None, rough=.36, wear=.8, hammered=.5, border=None, field=None, dirt=.8, rivets=None, brushed=.4, patina=None, scratches=.5, strap=None, rune=None):
    """Forged metal. border: (image, length, width, depth, inlay colour or None) follows the plate edge; field: (image, su, sv, depth, inlay colour);
    rivets: (hem distance, pitch, radius); patina: colour collected in cavities; rune: emissive colour of the carved lines."""
    glow_ = 0.; g = G(name); c = srgb(color); d = srgb(tint2) if tint2 else tuple(x * .45 for x in c); wear_a, cav, h, s = g.attr('wear'), g.attr('cav'), g.attr('hem'), g.attr('hems')
    big, mid = g.noise(7, 4, .65, .5), g.noise(45, 5, .7); col = g.mix(d, c, big.step(.25, .70) * .75 + mid.step(.35, .65) * .25)
    ham = g.voronoi(38, 'SMOOTH_F1'); height = ham * ham * .0060 * hammered + g.noise(14, 2) * .0010 * hammered
    r = rough + (mid - .5) * .30 + (big - .5) * .22
    br = g.noise(1., 3, .7, v=g.scale(g.pos(), (900., 900., 30.))); col = g.hsv(col, .5, 1., br * brushed * .5 + (1. - brushed * .25)); r = r + (br - .5) * brushed * .25
    sc = g.noise(1., 2, .5, .6, v=g.scale(g.pos(), (70., 300., 40.))); scr = (sc - .5).abs().step(.012, .0) * g.noise(13, 3).step(.45, .62) * scratches; height = height - scr * .00035
    grime = (cav * 1.2 + mid.step(.56, .74) * .30 * dirt).clamp()
    def carve(t, dep, inlay):
        nonlocal height, col, r, grime, glow_
        glow_ = t if isinstance(glow_, float) else glow_.max(t)
        height = height - t * dep; grime = (grime + t * (.75 if inlay is None else .15)).clamp()
        if inlay: col = g.mix(col, srgb(inlay), t); r = r + t * .02
    if border:
        im, L, w, dep, inl = border; m = h.step(w * 1.12, w * 1.08) * h.step(w * .10, w * .14); t = g.sep(g.img(im, g.vec(s / L, (h - w * .12) / (w * .96))))[0] * m; carve(t, dep, inl)
        ln = (h - w * 1.16).abs().step(.0016, .0004); height = height - ln * .0010; grime = (grime + ln * .7).clamp(); bead = (h - w * .06).abs().step(.0022, .0); height = height + bead * .0006
    if field: im, su, sv, dep, inl = field; u, v, _ = g.sep(g.uv()); t = g.sep(g.img(im, g.vec(u / su, v / sv)))[0]; carve(t, dep, inl)
    if strap: _, v, _ = g.sep(g.uv()); 
    if rivets:
        at, pitch, rad = rivets; x = ((s / pitch).fract() - .5) * pitch; q = (x * x + (h - at) * (h - at)) ** .5; st = q.step(rad, rad * .85); dome = (1. - (q / rad).min(1.) ** 2.) ** .5; ring = q.step(rad * 1.6, rad) * (1. - st)
        height = height * (1. - st) + dome * st * rad * .7 - ring * .0004; grime = (grime * (1. - st * .7) + ring * .8).clamp(); col = g.mix(col, g.hsv(c, .5, .9, 1.25), st * .6)
    e = ((wear_a * 1.05 + h.step(.0030, .0) * .55) * (.4 + g.noise(55, 4, .7) * 1.2)).step(.30, .75) * wear
    bright = tuple(min(1., x * 1.55 + .06) for x in c); col = g.mix(col, bright, e * .85); r = r - e * .10; grime = grime * (1. - e * .8)
    gc = srgb(patina) if patina else (.016, .012, .010); col = g.mix(col, gc, grime * dirt * .85); r = (r + grime * dirt * .38).clamp(); met = 1. - grime * dirt * .55
    low = g.attr('hgt').step(.45, .02) * g.noise(9, 4, .6).step(.35, .62) * .5; col = g.mix(col, (.05, .038, .027), low); met = met * (1. - low * .8); r = r + low * .3
    return g.out(col, r.max(.16).min(.95), met.clamp(), height, g.mix((0., 0., 0.), srgb(rune), glow_.step(.35, .8) * (.7 + g.noise(11, 3) * .6)) if rune and not isinstance(glow_, float) else None)


def mail(name, color='#7d8087', ring=.0085):
    """Riveted mail: alternating rows of rings from UV metres."""
    g = G(name); c = srgb(color); u, v, _ = g.sep(g.uv()); a = ring * .82; b = ring * .60
    row = (v / b).floor(); sh = (row * .5).fract(); hs = None
    def rings(off):
        rw = ((v / b + off) * 1.).floor(); x = ((u / a + rw * .5).fract() - .5) * a; y = ((v / b + off).fract() - .5) * b * 2.; q = (x * x + y * y) ** .5; return 1. - ((q - ring * .36) / (ring * .15)).abs()
    r1, r2 = rings(0.), rings(.5); t1, t2 = r1.max(0.) ** .5, r2.max(0.) ** .5; tilt = ((v / b).fract() - .5) * .4; t = t1.max(t2)
    height = t * .0022; col = g.mix((.010, .009, .009), c, t.step(.05, .75)); e = t.step(.80, 1.); n = g.noise(30, 4); col = g.mix(col, tuple(min(1, x * 1.8) for x in c), e * .6 * n.step(.35, .6)); col = g.mix(col, (.09, .05, .03), n.step(.60, .75) * .5)
    col, f = _dirt(g, col, .5); return g.out(col, .42 + (1. - t) * .4 + n * .1, t.step(.1, .6) * .9, height)


def wood(name, color='#6b4a2c', dark='#2e1d10', rough=.6, axis=2):
    g = G(name); k = [90., 90., 90.]; k[axis] = 5.; p = g.scale(g.pos(), tuple(k)); n = g.noise(1., 4, .6, .8, v=p); fine = g.noise(1., 3, .6, v=g.scale(g.pos(), tuple(x * 5 for x in k))); col = g.mix(srgb(dark), srgb(color), n.step(.32, .66)); col = g.mix(col, srgb(dark), fine.step(.50, .36) * .5)
    e = (g.attr('wear') + g.attr('hem').step(.003, 0.) * .4).step(.3, .8); col = g.mix(col, tuple(min(1, x * 1.9 + .03) for x in srgb(color)), e * .6 * g.noise(40, 3).step(.35, .6)); col, f = _dirt(g, col, .7); return g.out(col, rough + (n - .5) * .25 + f * .2, 0., n * .0012 + fine * .0004)


def plain(name, color, rough=.6, metal=0., emit=None, bump=.0004, var=.3, dirt=.3):
    g = G(name); c = srgb(color); n = g.noise(24, 4, .6); col = g.mix(tuple(x * (1 - var) for x in c), tuple(min(1, x * (1 + var)) for x in c), n.step(.3, .7)); col, f = _dirt(g, col, dirt); return g.out(col, rough + (n - .5) * .2 + f * .2, metal, n * bump, emit)


def glow(name, color, core='#ffffff', strength=1.):
    g = G(name); w = g.attr('core'); col = g.mix(srgb(color), srgb(core), w.clamp()); return g.out(tuple(x * .4 for x in srgb(color)), .3, 0., None, g.hsv(col, .5, 1., strength))


def gem(name, color, deep, emit=1.):
    g = G(name); v = g.voronoi(140, 'DISTANCE_TO_EDGE'); n = g.noise(60, 3); col = g.mix(srgb(deep), srgb(color), n.step(.35, .7)); col = g.mix(col, (.8, .95, 1.), v.step(.05, 0.) * .4); return g.out(g.mix(srgb(deep), col, .5), .12, 0., None, g.hsv(col, .5, 1., emit))
