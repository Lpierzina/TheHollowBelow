"""Acoustic-style instruments built from wavetables, modes and shaped noise. Every note returns stereo (2, n)."""
from bank import *

N = 8192
# How much rosin and edge the strings carry: 0 for the calm pieces, 1 for fights. Low strings with open highs flutter and read as
# scratching through small speakers, so calm pieces also roll their highs off sooner. Set per piece by score.render_track.
GRIT = 0.0
_tables = {}


def table(key, amps):
    """One band-limited cycle from harmonic amplitudes, cached by key."""
    if key not in _tables:
        s = np.zeros(N // 2 + 1, complex); k = np.arange(1, len(amps) + 1); s[1:len(amps) + 1] = amps * np.exp(1j * (k * k * 0.61)); x = irfft(s, N); x /= np.sqrt(np.mean(x ** 2)) + 1e-12; _tables[key] = np.append(x, x[0])
    return _tables[key]


def osc(tb, ph):
    x = (ph % 1.0) * N; i = x.astype(np.int64); f = x - i; return tb[i] * (1 - f) + tb[i + 1] * f


def pan(x, p):
    """Equal-power placement, p in -1..1, with a short inter-ear delay for width."""
    a = (p + 1) * np.pi / 4; d = int(abs(p) * 22); y = np.zeros((2, len(x) + 24)); l, r = (d, 0) if p > 0 else (0, d)
    y[0, l:l + len(x)] = x * np.cos(a); y[1, r:r + len(x)] = x * np.sin(a); return y


def asr(n, a, r, hold=None, dip=.0, sw=0.0):
    """Swell, sustain, release. sw > 0 leans the peak toward the middle of the note (bowed and sung phrasing)."""
    t = tt(n); d = n / SR; h = max(a, (hold if hold is not None else d - r)); e = np.clip(t / a, 0, 1); e = e * e * (3 - 2 * e)
    q = np.clip((t - h) / max(r, 1e-3), 0, 1); e = e * (0.5 + 0.5 * np.cos(np.pi * q))
    if sw: e = e * (1 - sw + sw * np.sin(np.pi * np.clip(t / max(h, 1e-3), 0, 1)) ** 1.2)
    return e


def lor(f, pts): return sum(g / (1 + ((f - c) / w) ** 2) for c, w, g in pts)


# ---------------------------------------------------------------- bowed strings
BOWS = {'vln': ([(290, 90, .8), (480, 140, 1), (1000, 350, .6), (2600, 900, .55)], 5.6, 13), 'vla': ([(220, 80, .9), (380, 130, 1), (900, 320, .5), (2000, 800, .4)], 5.3, 12), 'vc': ([(110, 45, .8), (210, 80, 1), (430, 160, .7), (900, 380, .4), (1900, 800, .25)], 5.0, 11), 'cb': ([(70, 30, .8), (130, 60, 1), (280, 120, .6), (700, 300, .3)], 4.4, 7)}


def bow(note, dur, vel=.6, r=None, kind='vla', a=.25, rel=.45, desks=4, spread=.35, at=0.0, trem=0, sw=.25, vib=1.0, dark=0.0):
    """A small section. vel opens the tone as well as the level; trem = strokes per second."""
    r = r or rng('bow', note); f0 = hz(note); eq, vr, vc = BOWS[kind]; n = ns(dur + rel); g_ = GRIT; K = int(min(150, (6500 + 4500 * g_) / f0)); k = np.arange(1, K + 1); f = k * f0; top = {'cb': 1100, 'vc': 1900, 'vla': 2900, 'vln': 3600}[kind] * (1 - g_) + 7500 * g_
    base = k ** -.95 * (.16 + lor(f, eq) + .22 * g_ * lor(f, [(3100, 1100, 1)])); lo = table((kind, round(f0, 2), 'lo', g_), base * np.exp(-f / (900 * (1 - g_) + 1900 * g_))); hi = table((kind, round(f0, 2), 'hi', g_), base * np.exp(-f / top))
    e = asr(n, a, rel, dur, sw=sw); out = np.zeros((2, n + 24)); t = tt(n); m = np.clip((vel * (1 - dark)) ** 1.1 * (.35 + .65 * e), 0, 1); nz = lp(hp(white(r, n), 1800, 1), 7500, 1) * (.0015 + .0185 * g_) * (.4 + vel)
    for j in range(desks):
        lead = 1 if j == 0 else .5; c = r.normal(0, 1 if j == 0 else 3 + 2 * g_) + 2.2 * wander(r, n, 1.2) + vib * vc * (.75 + .5 * r.random()) * np.sin(TAU * vr * r.uniform(.93, 1.07) * t + r.uniform(0, 6)) * np.clip((t - .18) / .5, 0, 1)
        ph = np.cumsum(f0 * 2 ** (c / 1200)) / SR + r.random(); x = osc(lo, ph) * (1 - m) + osc(hi, ph) * m; late = ns(abs(r.normal(0, .012))); q = np.roll(e, late); q[:late] = 0
        if trem: q = q * (.35 + .65 * np.abs(np.sin(np.pi * trem * r.uniform(.95, 1.05) * t + r.uniform(0, 3))) ** .7)
        out += lead * pan((x + nz) * q * (1 + (.03 + .03 * g_) * wander(r, n, 5)), np.clip(at + (0 if j == 0 else spread * (-1) ** j * (.4 + .6 * j / desks)), -1, 1))
    return out * vel ** 1.2 / (1 + .25 * (desks - 1)) ** .5 * .75


# ---------------------------------------------------------------- voices
VOWEL = {'oo': [(330, 90, 1), (780, 120, .3), (2300, 300, .06), (3000, 400, .05)], 'ah': [(680, 130, 1), (1120, 160, .65), (2600, 300, .24), (3300, 450, .2)], 'mm': [(250, 80, 1), (1000, 200, .05), (2200, 300, .02)]}


def choir(note, dur, vel=.5, r=None, vowel='oo', a=.7, rel=.9, n_=6, at=0.0, spread=.7, to=None, breathy=.015):
    r = r or rng('ch', note); f0 = hz(note); n = ns(dur + rel); K = int(min(90, 6500 / f0)); k = np.arange(1, K + 1); f = k * f0; g = k ** -.95 * np.exp(-f / 6000); up = 1 + .12 * (f0 > 300)
    tb = lambda v: table(('ch', v, round(f0, 2)), g * (.012 + lor(f, [(c * up, w, q) for c, w, q in VOWEL[v]]))); A, B = tb(vowel), tb(to or vowel); e = asr(n, a, rel, dur, sw=.3); t = tt(n); mo = np.clip(t / max(dur, .1), 0, 1); mo = mo * mo * (3 - 2 * mo); out = np.zeros((2, n + 24)); air = np.zeros(n)
    for c, w, q in VOWEL[to or vowel][:3]: air += q * bp(white(r, n), max(80, c - w), c + w, 1)
    for j in range(n_):
        lead = 1 if j == 0 else .6; c = r.normal(0, 1.5 if j == 0 else 4.5 + 2.5 * GRIT) + 3 * wander(r, n, 1.5) + 14 * r.uniform(.6, 1.2) * np.sin(TAU * r.uniform(4.7, 5.6) * t + r.uniform(0, 6)) * np.clip((t - .3) / .8, 0, 1) - 25 * np.exp(-t / .09) * r.random()
        ph = np.cumsum(f0 * 2 ** (c / 1200)) / SR + r.random(); late = ns(r.uniform(0, .06)); q = np.roll(e, late); q[:late] = 0; out += lead * pan((osc(A, ph) * (1 - mo) + (osc(B, ph) * mo if to else osc(A, ph) * mo) + breathy * air) * q * (1 + .08 * wander(r, n, 3)), np.clip(at + (0 if j == 0 else spread * (-1) ** j * (.4 + .6 * j / n_)), -1, 1))
    return out * vel / (1 + .36 * (n_ - 1)) ** .5 * .75


# ---------------------------------------------------------------- bronze horns
def brass(note, dur, vel=.6, r=None, a=.12, rel=.35, players=3, at=0.0, spread=.3, growl=0.0, sw=.15):
    r = r or rng('br', note); f0 = hz(note); n = ns(dur + rel); K = int(min(70, 6500 / f0)); k = np.arange(1, K + 1); f = k * f0; bell = .25 + lor(f, [(260, 150, .8), (520, 260, 1), (1200, 500, .5)])
    lo = table(('br', round(f0, 2), 'l'), bell * np.exp(-f / 480)); hi = table(('br', round(f0, 2), 'h'), bell * k ** -.2 * np.exp(-f / 2300)); e = asr(n, a, rel, dur, sw=sw); t = tt(n); m = np.clip(vel ** 1.3 * e ** 1.6, 0, 1); out = np.zeros((2, n + 24))
    for j in range(players):
        lead = 1 if j == 0 else .55; c = r.normal(0, 1 if j == 0 else 5) + 3 * wander(r, n, 2) + 6 * np.sin(TAU * 4.8 * t + r.uniform(0, 6)) * np.clip((t - .5) / 1, 0, 1) - 45 * np.exp(-t / .035); ph = np.cumsum(f0 * 2 ** (c / 1200)) / SR + r.random(); x = osc(lo, ph) * (1 - m) + osc(hi, ph) * m
        if growl: x = x * (1 - growl + growl * np.abs(np.sin(np.pi * 27 * t + 2 * wander(r, n, 6))))
        out += lead * pan(x * e, np.clip(at + (0 if j == 0 else spread * (-1) ** j), -1, 1))
    return out * vel / (1 + .3 * (players - 1)) ** .5 * .75


# ---------------------------------------------------------------- plucked strings
def pluck(note, dur=None, vel=.6, r=None, kind='harp', at=0.0, damp=None):
    r = r or rng('pk', note); f0 = hz(note); T = {'harp': 7.0, 'lute': 3.6, 'low': 6.0}[kind] * (147 / f0) ** .45; d = min(dur or 9, T * .95, 6.5); n = ns(d); t = tt(n); K = int(min(56, 11000 / f0)); k = np.arange(1, K + 1)
    pos = {'harp': .34, 'lute': .17, 'low': .26}[kind] * r.uniform(.93, 1.07); soft = {'harp': 2600, 'lute': 4600, 'low': 1900}[kind] * (.35 + vel); B = {'harp': 5e-5, 'lute': 9e-5, 'low': 1.2e-4}[kind]
    a = np.abs(np.sin(np.pi * k * pos)) / k ** 1.05 * np.exp(-k * f0 / soft); f = k * f0 * np.sqrt(1 + B * k * k); tk = T / (1 + .11 * k ** 1.35 + (k * f0 / 3500) ** 1.5); y = np.zeros(n); strings = (0, 3.2) if kind == 'lute' else (0,)
    for c in strings:
        for q in range(K):
            if a[q] < 1e-4 or f[q] > 15000: continue
            m = min(n, ns(tk[q] * 1.25)); tm = t[:m]; w = TAU * f[q] * 2 ** (c / 1200) * tm + r.uniform(0, .5); y[:m] += a[q] * (.72 * np.exp(-6.908 * tm / tk[q]) * np.sin(w) + .28 * np.exp(-6.908 * tm / (tk[q] * .33)) * np.sin(w * 1.0006))
    y *= np.clip(t / .0022, 0, 1) ** .7; y /= np.abs(y).max() + 1e-9; m = min(n, ns(.05)); y[:m] += lp(white(r, m), 1500 + 2500 * vel, 1) * np.exp(-np.arange(m) / (SR * .004)) * .05 * (1.6 if kind == 'lute' else 1)
    y[:ns(.12)] += modal([98, 187, 305], [.12, .09, .06], [1, .7, .4], .12, r)[:min(n, ns(.12))] * .06
    if damp: y *= np.where(t < damp, 1, np.exp(-(t - damp) / .09))
    return pan(fade(y, .0005, min(.4, d * .3)) * vel ** 1.1, at)


# ---------------------------------------------------------------- low whistle: a breathing monophonic line
def whistle_line(notes, r, dur, vel=.6, at=0.0, air=1.0, vib=1.0):
    """notes: [(time, length, pitch, level, ornament)]. Slurs when notes touch; ornament 'c' cuts from above, 's' slides in."""
    n = ns(dur); t = tt(n); c = np.full(n, np.nan); amp = np.zeros(n); vb = np.zeros(n); chiff = np.zeros(n); prev = None; ev = []
    for (at_, ln, p, v, orn) in notes:
        m = midi(p) if isinstance(p, str) else p; slur = prev is not None and abs(prev[0] - at_) < .03; i, j = ns(at_) if at_ > 0 else 0, min(n, ns(at_ + ln)); s = np.arange(j - i) / SR; cu = np.full(j - i, m * 100.0)
        if orn == 's': cu -= 190 * np.exp(-s / .05)
        elif orn == 'c': cu += np.where(s < .055, 200 * np.sin(np.pi * np.clip(s / .055, 0, 1)) ** .6, 0)
        elif not slur: cu -= 38 * np.exp(-s / .035)
        c[i:j] = cu; L = v * (.86 + .14 * np.sin(np.pi * np.clip(s / ln, 0, 1))); amp[i:j] = L; vb[i:j] = np.clip((s - .32) / .6, 0, 1)
        if not slur: chiff[i:min(n, i + ns(.05))] += v * np.exp(-np.arange(min(n, i + ns(.05)) - i) / (SR * .014)); ev.append(i)
        prev = (at_ + ln, m)
    idx = np.arange(n); ok = ~np.isnan(c)
    if not ok.any(): return np.zeros((2, n))
    c = np.interp(idx, idx[ok], c[ok]); w = ns(.028); c = signal.fftconvolve(np.pad(c, w, 'edge'), np.hanning(w) / np.hanning(w).sum(), 'same')[w:-w]; k1 = ns(.07); ke = np.hanning(k1); amp = signal.fftconvolve(amp, ke / ke.sum(), 'same'); amp = np.maximum(amp, 0); vb = signal.fftconvolve(vb, ke / ke.sum(), 'same')
    v5 = np.sin(TAU * np.cumsum(5.1 + .35 * wander(r, n, 1)) / SR); f = 440 * 2 ** ((c + vib * 11 * vb * v5 + 2.5 * wander(r, n, 3) - 6900) / 1200); ph = np.cumsum(f) / SR; bl = amp / (amp.max() + 1e-9); q = amp * (1 + .1 * vib * vb * v5 + .035 * wander(r, n, 6))
    y = np.sin(TAU * ph) + (.12 + .2 * bl) * np.sin(TAU * 2 * ph + .4) + (.04 + .13 * bl ** 1.5) * np.sin(TAU * 3 * ph + 1) + .03 * bl ** 2 * np.sin(TAU * 4 * ph + 2) + .012 * bl ** 2 * np.sin(TAU * 5 * ph)
    st = f[::128]; g = lambda tm, fq: (lambda ft: .9 / (1 + ((fq - ft) / 90) ** 2) + .45 / (1 + ((fq - 2 * ft) / 160) ** 2) + .05 * (fq > 1500) / (1 + (fq / 5200) ** 4))(np.interp(tm, np.arange(len(st)) * 128 / SR, st)); z = shape(r, n, g); z /= z.std() + 1e-9
    y = y * q + z * air * (.03 * np.maximum(q, 0) ** .8 * (amp.max() + 1e-9) ** .2 + .10 * chiff); return pan(y * vel, at)


# ---------------------------------------------------------------- glass, bells, bronze
def bell(note, dur=None, vel=.5, r=None, kind='glass', at=0.0):
    r = r or rng('bl', note); f = hz(note)
    if kind == 'glass': q, a, T = np.array([1, 1.0017, 2.003, 2.76, 5.41, 8.9]), np.array([1, .5, .12, .16 * vel * 2, .1 * vel * 2, .03]), 3.4 * (600 / f) ** .5 * np.array([1, .9, .6, .35, .16, .08])
    elif kind == 'celeste': q, a, T = np.array([1, 1.0012, 3.0, 4.02, 6.3]), np.array([1, .3, .1, .16 * vel * 2, .05]), 2.2 * (600 / f) ** .5 * np.array([1, .9, .4, .25, .1])
    else: q, a, T = np.concatenate([BELL[:9], BELL[1:4] * 1.0025]), np.concatenate([[.35, 1, .28, .28, .5, .16, .16, .2, .1 * vel * 2], [.4, .15, .1]]), 4.2 * (300 / f) ** .5 * np.concatenate([BELL[:9], BELL[1:4]]) ** -.75
    y = modal(q * f, np.clip(T, .05, 7), a, min(dur or 9, float(T.max())), r, .0025); m = min(len(y), ns(.02)); y[:m] += lp(white(r, m), 3000) * np.exp(-np.arange(m) / 90) * .03 * vel; return pan(fade(y, .0005, .15) * vel, at)


def bowed(note, dur, vel=.4, r=None, a=1.2, rel=1.5, at=0.0, width=.5):
    """Bowed glass rim: slow, almost pure, never quite still."""
    r = r or rng('bg', note); f = hz(note); n = ns(dur + rel); e = asr(n, a, rel, dur, sw=.2); out = np.zeros((2, n + 24))
    for s in (-1, 1): m = 1 + .0006 * wander(r, n, 2) + s * .0007; p = TAU * np.cumsum(f * m) / SR + r.uniform(0, 6); out += pan((np.sin(p) + .1 * np.sin(2 * p + 1) + .05 * np.sin(2.76 * p) + .03 * np.sin(3 * p)) * (1 if s < 0 else .5) * e * (.8 + .2 * wander(r, n, 1.3)), np.clip(at + s * width, -1, 1))
    air = reson(white(r, n), f, 60); return out * vel * .6 + pan(air / (air.std() + 1e-9) * e * .02 * vel, at)


# ---------------------------------------------------------------- drums
def drum(kind, vel=.7, r=None, at=0.0):
    r = r or rng('dr', kind)
    if kind == 'deep':   f, d, m, nz, cut = 55, 1.5, [1, 1.59, 2.14, 2.65], .35, 900
    elif kind == 'frame': f, d, m, nz, cut = 110, .7, [1, 1.59, 2.3, 2.9, 3.5], .4, 2200
    elif kind == 'low':  f, d, m, nz, cut = 73.4, 1.0, [1, 1.59, 2.14, 2.65, 3.16], .45, 1500
    elif kind == 'rim':  return pan(mix((strike('wood', r, .8, hard=.45 + .2 * vel, click=.6), 1), (thump(220, 160, .05), .4)) * vel, at)
    elif kind == 'stone': return pan(mix((strike('stone', r, 1.2, hard=.4 + .3 * vel, click=.7), 1), (strike('stone', r, .9, hard=.4, click=.4), .4, .02)) * vel, at)
    elif kind == 'shake': n = ns(.12); return pan(bp(white(r, n), 3500, 9000, 1) * curve([(0, 0), (.035, 1), (.12, 0)], n) * vel * .5, at)
    elif kind == 'anvil': return pan(lp(strike('bronze', r, 1.4, 1.6, .5, .5), 5200, 1) * vel, at)
    elif kind == 'gong':
        n = ns(5.5); q = np.sort(np.exp(r.uniform(np.log(62), np.log(1500), 46))); y = np.zeros(n); t = tt(n)
        for f in q: y += np.sin(TAU * f * t + r.uniform(0, 6)) * np.exp(-6.9 * t / (6.5 * (62 / f) ** .5)) * np.clip(t / (.004 + .00022 * f), 0, 1) * (f / 62) ** -.45
        return pan(unit(fade(y, .001, 1.0)) * vel, at)
    else: raise KeyError(kind)
    n = ns(d); t = tt(n); y = np.zeros(n)
    for j, q in enumerate(m): fr = f * q * (1 + (.45 if j == 0 else .2) * vel * np.exp(-t / .045)); y += np.sin(TAU * np.cumsum(fr) / SR + r.uniform(0, .5)) * np.exp(-6.9 * t / (d / q ** .9)) * (1 if j == 0 else .5 * vel ** .5 / j ** .8)
    s = lp(white(r, n), cut * (.5 + vel), 2) * np.exp(-t / .018) * nz * 2.2; return pan(unit((y + s) * np.clip(t / .0012, 0, 1)) * vel ** 1.2, at)


# ---------------------------------------------------------------- the desk
_ir = {}


def hall(size):
    if size not in _ir: t60, hf, br, sp = {'room': (1.3, .4, 7000, .04), 'hall': (2.6, .32, 6500, .07), 'cavern': (4.6, .24, 5200, .12)}[size]; _ir[size] = room_ir(rng('hall', size), t60, hf=hf, bright=br, espan=sp, pre=.018, early=14, lf=1.1)
    return _ir[size]


class Desk:
    """Stereo mix with a reverb send. finish() folds the ringing tail back to the top for loops, or lets it die for pieces that end."""
    TRIM = {}  # dB per instrument for the piece being rendered, set from measured stem loudness
    def __init__(self, dur, space='hall', tail=6.0): self.n, self.tail, self.space, self.pre = grid(dur), ns(tail), space, ns(.25); self.dry = np.zeros((2, self.pre + self.n + self.tail)); self.wet = np.zeros_like(self.dry)
    def add(self, x, t, g=0.0, send=.3):
        i = int(round(t * SR)) + self.pre; s = 0  # the pre-roll holds what a player starts just before the first beat
        if i < 0: s, i = -i, 0
        m = min(x.shape[1] - s, self.dry.shape[1] - i)
        if m > 0: self.dry[:, i:i + m] += db(g) * x[:, s:s + m]; self.wet[:, i:i + m] += db(g) * send * x[:, s:s + m]
    def _r(self, *k): self.k = getattr(self, 'k', 0) + 1; return rng(self.space, self.n, self.k, *k)
    def _log(self, t, note, dur, g): self.notes = getattr(self, 'notes', []); self.notes.append((t, midi(note) if isinstance(note, str) else note, dur, g))
    def play(self, fn, t, note, dur, vel, g=0.0, send=.3, **kw): g += self.TRIM.get(kw.get('kind') or fn.__name__, 0); self._log(t, note, dur, g); self.add(fn(note, dur, vel, self._r(note), **kw), t, g, send)
    def drum(self, t, kind, vel, g=0.0, send=.25, at=0.0): self.add(drum(kind, vel, self._r(kind), at), t + self._r('t').normal(0, .004), g + self.TRIM.get('drum', 0), send)
    def chord(self, fn, t, notes, dur, vel, g=0.0, send=.3, roll=0.0, width=.5, **kw):
        ns_ = notes.split() if isinstance(notes, str) else notes
        for j, q in enumerate(ns_): self.play(fn, t + roll * j, q, dur and dur - roll * j, vel * (1 - .04 * j), g, send, at=width * (j / max(1, len(ns_) - 1) * 2 - 1), **kw)
    def whistle(self, notes, vel=.6, g=-6.0, send=.4, at=0.0, **kw):
        t0 = min(q[0] for q in notes) - .1; end = max(q[0] + q[1] for q in notes) + .3
        for q in notes: self._log(q[0], q[2], q[1], g)
        self.add(whistle_line([(a - t0, b, c, v, o) for a, b, c, v, o in notes], self._r('w'), end - t0, vel, at, **kw), t0, g + self.TRIM.get('whistle', 0), send)
    def finish(self, target, loop=True, ceil=.66, wet=1.0, low=34, warm=0.0, air=12500, end=1.5):
        y = self.dry + wet * convolve(self.wet, hall(self.space))[:, :self.dry.shape[1]]; y = signal.sosfiltfilt(signal.butter(2, low / (SR / 2), 'highpass', output='sos'), y, axis=1); y = lp(y, air, 1)
        lowmid = lp(y.mean(0), 140, 2); side = (y[0] - y[1]) / 2; side = side - lp(side, 110, 2); m = y.mean(0) + warm * lowmid; y = np.array([m + .85 * side, m - .85 * side]); y = y + (.12 + .43 * GRIT) * hp(y, 2200, 1)
        if loop:
            z = y[:, self.pre:self.pre + self.n].copy(); z[:, -self.pre:] += y[:, :self.pre]; T = y[:, self.pre + self.n:]; c = min(T.shape[1], self.n); z[:, :c] += T[:, :c]; z *= db(target - lufs(z)); w = np.concatenate([z, z, z], 1); return limit(w, ceil, .005, .25)[:, self.n:2 * self.n]
        y = y[:, self.pre:]; e = np.sqrt(signal.fftconvolve(y.mean(0) ** 2, np.ones(4410) / 4410, 'same').clip(0)); on = np.flatnonzero(e > e.max() * .0025); y = fade(y[:, :min(y.shape[1], on[-1] + ns(.3))], .004, end); y *= db(target - lufs(y)); return limit(y, ceil, .005, .25)


# ---------------------------------------------------------------- notation
def parse(s, beat=1.0, t0=0.0):
    """'D4:1 A4:2 -:1' to [(time, length, pitch)]. A trailing c or s marks an ornament: 'A4:2c'."""
    out, t = [], t0
    for w in s.replace('|', ' ').split():
        p, l = w.split(':'); orn = l[-1] if l[-1] in 'cs' else ''; l = float(l.rstrip('cs')) * beat
        if p != '-': out.append((t, l, p, orn))
        t += l
    return out
