"""Synthesis core for the HOLLOWBOUND sound set. Everything is generated from seeded noise and arithmetic; no samples."""
import os
os.environ.setdefault('OMP_NUM_THREADS', '1'); os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
import zlib
import numpy as np
from scipy import signal
from scipy.fft import rfft, irfft, next_fast_len

SR = 44100
TAU = 2 * np.pi


def rng(*key):
    """Repeatable generator from any printable key."""
    return np.random.default_rng(zlib.crc32('/'.join(map(str, key)).encode()))


def ns(t): return max(1, int(round(t * SR)))
def tt(n): return np.arange(n) / SR
def db(x): return 10 ** (x / 20)
def todb(x): return 20 * np.log10(max(float(x), 1e-12))


# ---------------------------------------------------------------- envelopes and curves
def curve(pts, n, kind='smooth'):
    """Breakpoints [(time, value), ...] to n samples. smooth = cosine eased, exp = geometric, lin = straight."""
    T = np.array([p[0] for p in pts], float); V = np.array([p[1] for p in pts], float)
    t = tt(n); i = np.clip(np.searchsorted(T, t, 'right') - 1, 0, len(T) - 2)
    u = np.clip((t - T[i]) / np.maximum(T[i + 1] - T[i], 1e-9), 0, 1)
    if kind == 'smooth': u = u * u * (3 - 2 * u)
    if kind == 'exp': lv = np.log(np.maximum(V, 1e-6)); return np.exp(lv[i] + (lv[i + 1] - lv[i]) * u)
    return V[i] + (V[i + 1] - V[i]) * u


def ad(n, a, t60, hold=0.0):
    """Soft attack then exponential decay reaching -60 dB after t60 seconds."""
    t = tt(n); e = np.exp(-6.908 * np.maximum(0, t - a - hold) / t60)
    return e * np.clip(t / max(a, 1e-5), 0, 1) ** 1.5


def fade(x, a=0.002, b=0.02):
    x = np.array(x, float); na, nb = min(ns(a), x.shape[-1] // 2), min(ns(b), x.shape[-1] // 2)
    x[..., :na] *= 0.5 - 0.5 * np.cos(np.pi * np.arange(na) / na); x[..., -nb:] *= 0.5 + 0.5 * np.cos(np.pi * (np.arange(nb) + 1) / nb)
    return x


def wander(r, n, rate, periodic=False):
    """Smooth random curve, unit variance, varying about `rate` times a second."""
    if periodic:
        k = max(2, int(round(rate * n / SR))); f = np.zeros(n // 2 + 1, complex)
        m = min(k * 2, n // 2); f[1:m + 1] = (r.normal(size=m) + 1j * r.normal(size=m)) * np.exp(-(np.arange(1, m + 1) / k) ** 2)
        x = irfft(f, n); return x / (x.std() + 1e-12)
    k = max(4, int(rate * n / SR) + 4); p = r.normal(size=k)
    x = signal.resample_poly(p, 32, 1); u = np.linspace(32, len(x) - 33, n)
    return np.interp(u, np.arange(len(x)), x)


# ---------------------------------------------------------------- noise and filters
def white(r, n): return r.normal(size=n)


def colored(r, n, slope=-3.0, lo=20, hi=20000):
    """Noise with a spectral slope in dB per octave. Circular, so it loops without a seam."""
    f = np.fft.rfftfreq(n, 1 / SR); g = np.zeros_like(f); m = f > 0
    g[m] = (f[m] / 1000) ** (slope / 6.0206); g *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** 6) / np.sqrt(1 + (f / hi) ** 8)
    x = irfft(np.exp(1j * r.uniform(0, TAU, len(f))) * g, n)
    return x / (x.std() + 1e-12)


def spectral(x, fn, circular=False):
    """Zero-phase gain fn(f) applied over the whole signal."""
    n = len(x); m = n if circular else next_fast_len(n + 8192)
    return irfft(rfft(x, m) * fn(np.fft.rfftfreq(m, 1 / SR)), m)[:n]


def _sos(kind, f, o): return signal.butter(o, np.clip(np.atleast_1d(f) / (SR / 2), 1e-5, 0.999).tolist() if kind == 'bandpass' else min(0.999, f / (SR / 2)), kind, output='sos')
def lp(x, f, o=2): return signal.sosfilt(_sos('lowpass', f, o), x)
def hp(x, f, o=2): return signal.sosfilt(_sos('highpass', f, o), x)
def bp(x, a, b, o=2): return signal.sosfilt(_sos('bandpass', np.array([a, b]), o), x)


def reson(x, f, q):
    b, a = signal.iirpeak(min(f, SR * 0.45), q, SR); return signal.lfilter(b, a, x)


def shape(r, n, gain, src=None, nf=1024):
    """Noise (or src) with a time-varying spectrum: gain(t[:,None], f[None,:]) sampled on STFT frames."""
    x = white(r, n + 2 * nf) if src is None else np.pad(src, nf)
    hop = nf // 4; w = np.hanning(nf + 1)[:-1]; k = (len(x) - nf) // hop + 1
    idx = np.arange(nf)[None] + hop * np.arange(k)[:, None]
    t = (hop * np.arange(k) + nf / 2 - nf) / SR; f = np.fft.rfftfreq(nf, 1 / SR)
    fr = irfft(rfft(x[idx] * w, axis=1) * gain(t[:, None], f[None, :]), nf, axis=1) * w
    y = np.zeros(len(x)); np.add.at(y, idx, fr)
    return y[nf:nf + n] / 1.5


def band(t, f, pts, width, lo=1e-6):
    """Gaussian band in octaves whose centre follows breakpoints [(t, hz)]."""
    T = [p[0] for p in pts]; c = np.exp(np.interp(t, T, np.log([p[1] for p in pts])))
    return np.exp(-0.5 * (np.log2(np.maximum(f, 1) / c) / width) ** 2) + lo


def whoosh(r, dur, pts, width, env, tone=0.0):
    """Air displaced by something fast: moving noise band plus an optional faint aeolian tone."""
    n = ns(dur); x = shape(r, n, lambda t, f: band(t, f, pts, width)); x /= x.std() + 1e-9
    if tone:
        f = curve([(p[0], p[1]) for p in pts], n, 'exp') * (1 + 0.02 * wander(r, n, 40)); x += tone * np.sin(TAU * np.cumsum(f) / SR) * (0.6 + 0.4 * wander(r, n, 30))
    return x * curve(env, n)


# ---------------------------------------------------------------- resonators
def modal(freqs, t60, amps, dur, r=None, attack=0.0004):
    """Bank of decaying modes; the workhorse for struck solids."""
    n = ns(dur); t = tt(n); y = np.zeros(n); r = r or rng('modal')
    for f, d, a in zip(np.atleast_1d(freqs), np.broadcast_to(t60, np.shape(freqs)), np.broadcast_to(amps, np.shape(freqs))):
        if f > SR * 0.45 or abs(a) < 1e-5: continue
        m = min(n, ns(d * 1.3)); y[:m] += a * np.exp(-6.908 * t[:m] / d) * np.sin(TAU * f * t[:m] + r.uniform(0, 0.6))
    return y * np.clip(t / attack, 0, 1)


BELL = np.array([0.5, 1.0, 1.183, 1.506, 2.0, 2.514, 2.662, 3.011, 4.166, 5.433, 6.796, 8.215])
PLATE = np.array([1, 1.59, 2.14, 2.3, 2.65, 2.92, 3.16, 3.5, 3.6, 4.06, 4.6, 5.13, 5.55, 6.2, 7.1, 8.3])
BAR = np.array([1, 2.756, 5.404, 8.933, 13.34])


def body(kind, r, size=1.0, jitter=0.02):
    """Mode set (f, t60, a) of an object. size 1 is hand sized; larger is lower and rings longer."""
    if kind == 'wood':
        f = np.concatenate([210 * BAR[:4], r.uniform(170, 2600, 14)]) / size; t = 0.16 * size ** 0.4 * (300 / f) ** 0.55; a = (f * size / 210) ** -0.75
    elif kind == 'stone':
        f = np.exp(r.uniform(np.log(330), np.log(7200), 34)) / size; t = 0.07 * size ** 0.6 * (1200 / f) ** 0.4; a = (f * size / 900) ** -0.45 * r.uniform(0.3, 1, 34)
    elif kind == 'iron':
        f = np.concatenate([430 * PLATE, r.uniform(900, 9000, 16)]) / size; t = 0.55 * size ** 0.5 * (900 / f) ** 0.5; a = (f * size / 430) ** -0.5 * r.uniform(0.35, 1, len(f))
    elif kind == 'steel':
        f = np.concatenate([1150 * BAR[:4], r.uniform(2400, 13000, 14)]) / size; t = 0.8 * size ** 0.5 * (2500 / f) ** 0.45; a = (f * size / 1150) ** -0.3 * r.uniform(0.3, 1, len(f))
    elif kind == 'bronze':
        f = np.concatenate([330 * BELL, 330 * BELL * (1 + r.normal(0, 0.003, 12))]) / size; t = 2.4 * size ** 0.6 * (330 / (f * size)) ** 0.7; a = np.tile([0.5, 1, .8, .5, .8, .35, .4, .4, .3, .2, .14, .1], 2)
    elif kind == 'crystal':
        f = 1900 * np.array([1, 1.51, 2.32, 2.87, 3.96, 5.1, 1.004, 2.33]) / size; t = 1.1 * size ** 0.6 * (1900 / (f * size)) ** 0.8; a = np.array([1, .55, .6, .3, .3, .18, .5, .3])
    elif kind == 'chitin':
        f = np.exp(r.uniform(np.log(900), np.log(6500), 12)) / size; t = 0.03 * size ** 0.5 * (2500 / f) ** 0.3; a = r.uniform(0.3, 1, 12)
    else: raise KeyError(kind)
    return f * (1 + r.normal(0, jitter, len(f))), np.clip(t, 0.006, 9), a


def strike(kind, r, size=1.0, dur=None, hard=0.6, click=0.5, vary=None):
    """One blow on a body. hard 0..1 opens the top modes; vary re-rolls modal balance so repeats differ."""
    f, t, a = body(kind, r, size); v = vary or r
    a = a * np.exp(-f / (900 + 14000 * hard ** 2)) * v.uniform(0.45, 1, len(f)); f = f * v.uniform(0.985, 1.015)
    dur = dur or min(6.0, float(t.max()) * 1.05 + 0.02); y = modal(f, t, a, dur, v)
    y /= np.abs(y).max() + 1e-9
    m = min(len(y), ns(0.03)); c = white(v, m) * np.exp(-np.arange(m) / (SR * (0.0008 + 0.003 * (1 - hard)))); y[:m] += click * lp(c, 1500 + 12000 * hard) * 0.5
    return y


def thump(f0, f1, dur, bend=0.03, a=0.002):
    """Low body blow: a sine that falls from f0 to f1."""
    n = ns(dur); t = tt(n); f = f1 + (f0 - f1) * np.exp(-t / bend)
    return np.sin(TAU * np.cumsum(f) / SR) * ad(n, a, dur * 0.9)


def excite(x, kind, r, size=1.0, hard=0.6, t=1.0, mix=1.0):
    """Drive a body with a continuous signal (scrapes, grinding, creaks)."""
    f, d, a = body(kind, r, size); a = a * np.exp(-f / (900 + 14000 * hard ** 2)); ir = modal(f, d * t, a, min(2.5, float(d.max()) * t), r)
    y = signal.fftconvolve(x, ir)[:len(x)]
    return mix * y / (y.std() + 1e-9) + (1 - mix) * x / (x.std() + 1e-9)


# ---------------------------------------------------------------- granular and texture
def place(n, items):
    """Mix [(time, signal, gain)] into n samples."""
    y = np.zeros(n)
    for t, s, g in items:
        i = ns(t) if t > 0 else 0
        if i < n: m = min(len(s), n - i); y[i:i + m] += g * s[:m]
    return y


def rubble(r, dur, count, kind='stone', size=(0.4, 2.0), env=None, hard=0.5, bank=18, spread=None):
    """A spill of small solid impacts; big pieces are rare and louder."""
    n = ns(dur); sz = np.exp(r.uniform(np.log(size[0]), np.log(size[1]), bank)); g = [strike(kind, r, s, hard=hard, click=0.7) for s in sz]
    u = r.uniform(0, 1, count) if spread is None else spread(r.uniform(0, 1, count))
    it = []
    for x in np.sort(u) * dur * 0.97:
        k = int(r.integers(bank)); it.append((x, g[k], r.uniform(0.1, 1) ** 2 * (sz[k] / size[1]) ** 0.5))
    y = place(n, it)
    return y * curve(env, n) if env else y


def grind(r, dur, rate, kind='stone', size=2.0, env=None, rough=0.7, hard=0.4, t=1.0):
    """Two heavy surfaces dragged across one another: stick-slip pulses plus noise into a body."""
    n = ns(dur); ph = np.cumsum(rate * np.maximum(0.15, 1 + 0.5 * wander(r, n, 5))) / SR; imp = np.zeros(n); hit = np.flatnonzero(np.diff(np.floor(ph + 0.35 * wander(r, n, rate * 0.4))) > 0)
    imp[hit] = r.uniform(0.2, 1, len(hit)) ** 2; x = (1 - rough) * imp * 30 + rough * white(r, n) * (0.35 + np.abs(wander(r, n, 11))) * 0.5
    y = excite(x, kind, r, size, hard, t, mix=0.9)
    return y * curve(env, n) if env else y


def creak(r, dur, rate, size=1.6, env=None, kind='wood'):
    """Timber under load: a slowly drifting stick-slip pulse train ringing the wood."""
    n = ns(dur); rt = rate if isinstance(rate, np.ndarray) else curve(rate, n); ph = np.cumsum(rt * (1 + 0.08 * wander(r, n, 9))) / SR
    x = np.zeros(n); h = np.flatnonzero(np.diff(np.floor(ph)) > 0); x[h] = r.uniform(0.5, 1, len(h)); x += 0.01 * white(r, n) * np.abs(wander(r, n, 20))
    y = excite(x, kind, r, size, 0.55, 0.8)
    return y * curve(env or [(0, 0), (dur * .15, 1), (dur * .7, .8), (dur, 0)], n)


def bubble(f, dur, rise=0.4, a=0.002):
    """Minnaert bubble: a short sine that climbs as the cavity closes."""
    n = ns(dur); t = tt(n); return np.sin(TAU * np.cumsum(f * (1 + rise * t / dur)) / SR) * ad(n, a, dur)


def bubbles(r, dur, count, lo=350, hi=2600, env=None, circular=False, long=1.0):
    n = ns(dur); y = np.zeros(n + SR)
    for _ in range(count):
        f = np.exp(r.uniform(np.log(lo), np.log(hi))); d = long * r.uniform(0.6, 1.4) * 0.09 * (700 / f) ** 0.6; b = bubble(f, d, r.uniform(0, 0.8)) * r.uniform(0.15, 1) ** 2 * (700 / f) ** 0.3
        i = int(r.uniform(0, n if circular else max(1, n - len(b)))); y[i:i + len(b)] += b
    if circular: y[:SR] += y[n:n + SR]
    y = y[:n]
    return y * curve(env, n) if env else y


# ---------------------------------------------------------------- throats
def throat(r, dur, f0, formants, tilt=1.1, env=None, jitter=0.01, jrate=60, noise=0.15, am=None, vib=None, top=11000, sub=0.0, drive=0.0, nw=1.0):
    """
    Animal voice. f0: breakpoints in Hz. formants: [(hz or breakpoints, bandwidth, gain)].
    jitter roughens the pitch, am=(rate, depth) pulses it (purrs, croaks), sub adds a period-doubled growl, noise is breath.
    """
    n = ns(dur); f = curve(f0, n, 'exp') if not isinstance(f0, np.ndarray) else f0
    if vib: f = f * (1 + vib[1] * np.sin(TAU * vib[0] * tt(n) + r.uniform(0, 6)) * curve([(0, 0), (min(dur * .4, .5), 1), (dur, 1)], n))
    f = f * (1 + jitter * wander(r, n, jrate)); ph = TAU * np.cumsum(f) / SR; st = 128; fc = f[::st]; tc = np.arange(len(fc)) * st / SR
    F = [(np.exp(np.interp(tc, [p[0] for p in h], np.log([p[1] for p in h]))) if isinstance(h, list) else np.full(len(tc), float(h)), b, g) for h, b, g in formants]
    def tract(q):
        s = 0.02
        for h, b, g in F: s = s + g / np.sqrt(1 + ((q - h) / (b * 0.5)) ** 2)
        return s
    y = np.zeros(n); grid = np.arange(n) / st; ix = np.arange(len(fc))
    for k in range(1, int(top / max(40.0, fc.min())) + 1):
        q = fc * k; a = k ** -tilt * tract(q) * (q < top)
        if a.max() < 1e-4: continue
        y += np.interp(grid, ix, a) * np.sin(k * ph + 0.7 * np.sin(k * 1.7))
        if sub and k < 24: a2 = k ** -tilt * tract(q * 0.5) * sub; y += np.interp(grid, ix, a2) * np.sin((k - 0.5) * ph + k)
    if am:
        rt = am[0] if isinstance(am[0], (int, float)) else curve(am[0], n); p = np.cumsum(rt * (1 + 0.12 * wander(r, n, 12))) / SR % 1; y *= 1 - am[1] + am[1] * (np.exp(-p * 5) * np.clip(p / 0.06, 0, 1)) * 1.6
    y /= np.sqrt(np.mean(y ** 2)) + 1e-9
    if noise:
        def g(t, q):
            s = 0.004
            for h, b, a in F: c = np.interp(t, tc, h); s = s + a / (1 + ((q - c) / (b * nw)) ** 2)
            return s * (1 + (q / 6000) ** 2) ** -0.5
        z = shape(r, n, g, nf=512); y = y + noise * z / (z.std() + 1e-9)
    if drive: y = np.tanh(y * drive) / np.tanh(drive)
    return y * curve(env or [(0, 0), (dur * .12, 1), (dur * .6, .8), (dur, 0)], n)


def breath(r, dur, formants, env):
    """Unvoiced air through a throat."""
    n = ns(dur)
    def g(t, q):
        s = 0.003
        for h, b, a in formants: c = np.interp(t, [p[0] for p in h], [p[1] for p in h]) if isinstance(h, list) else h; s = s + a / (1 + ((q - c) / b) ** 2)
        return s
    x = shape(r, n, g, nf=512); return x / (x.std() + 1e-9) * curve(env, n)


# ---------------------------------------------------------------- space
def room_ir(r, t60, dur=None, hf=0.35, lf=1.0, pre=0.012, bright=9000, early=10, espan=0.05, dens=1.0, stereo=True, tail=1.0):
    """Synthesised impulse response: sparse early reflections into a diffuse tail whose highs die first."""
    dur = dur or t60 * 1.1; n = ns(dur); out = []; bands = [(0, 250, lf), (250, 1000, 1.0), (1000, 3500, 0.5 + hf * 0.5), (3500, 20000, hf)]
    for ch in range(2 if stereo else 1):
        t = tt(n); y = np.zeros(n); w = white(r, n)
        for a, b, k in bands:
            z = w if a == 0 else hp(w, a); z = lp(z, b) if b < 20000 else z
            y += z * np.exp(-6.908 * t / (t60 * k)) * (0.9 if a < 3500 else 0.6)
        build = np.clip((t - pre) / 0.03, 0, 1) ** 0.7; y *= build * tail
        if dens < 1: y *= (r.uniform(0, 1, n) < dens + np.clip(t / 0.25, 0, 1)) * 1.0
        e = np.zeros(n)
        for _ in range(early):
            i = ns(pre + r.uniform(0, 1) ** 1.3 * espan); s = signal.firwin(33, r.uniform(1800, 7000), fs=SR); m = min(33, n - i); e[i:i + m] += s[:m] * r.uniform(0.4, 1) * r.choice([-1, 1]) * (1 - 0.6 * (i / SR - pre) / espan) * 6
        out.append(lp(y + e, bright, 1))
    ir = np.array(out); ir = fade(hp(ir, 60), 0.0005, dur * 0.2)
    return ir / np.sqrt((ir ** 2).sum(axis=1).mean())


def convolve(x, ir):
    x = np.atleast_2d(x); return np.array([signal.fftconvolve(x[min(c, len(x) - 1)], ir[c]) for c in range(len(ir))])


# ---------------------------------------------------------------- level, loops, checks
_K1 = ([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585])
_K2 = ([1.0, -2.0, 1.0], [1, -1.99004745483398, 0.99007225036621])


def kweight(x):
    """BS.1770 weighting (48 kHz coefficients; the error at 44.1 kHz is a fraction of a dB)."""
    return signal.lfilter(*_K2, signal.lfilter(*_K1, x, axis=-1), axis=-1)


def lufs(x, win=0.4):
    """Gated integrated loudness. Mono counts as one channel."""
    x = np.atleast_2d(x); z = kweight(x) ** 2; w = min(ns(win), x.shape[1]); h = max(1, w // 4); c = np.cumsum(np.pad(z.sum(0), (1, 0)))
    i = np.arange(0, x.shape[1] - w + 1, h); p = (c[i + w] - c[i]) / w; l = -0.691 + 10 * np.log10(p + 1e-12); g = p[l > -70]
    if not len(g): return -99.0
    rel = -0.691 + 10 * np.log10(g.mean()) - 10; g = g[-0.691 + 10 * np.log10(g) > rel]
    return float(-0.691 + 10 * np.log10(g.mean()))


def punch(x, win=0.12):
    """Loudness of the loudest short window: how strong a one-shot feels."""
    z = kweight(x) ** 2; w = min(ns(win), len(x)); c = np.cumsum(np.pad(z, (1, 0))); return float(-0.691 + 10 * np.log10((c[w:] - c[:-w]).max() / w + 1e-12))


def limit(x, ceil=0.7, look=0.004, rel=0.12):
    """Look-ahead peak limiter, linked across channels."""
    x = np.atleast_2d(x); pk = np.abs(x).max(0); g = np.minimum(1, ceil / np.maximum(pk, 1e-9))
    if g.min() >= 1: return x if len(x) > 1 else x[0]
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    w = ns(look) | 1; g = minimum_filter1d(g, 2 * w + 1)
    st = 32; m = g[:len(g) // st * st].reshape(-1, st).min(1); a = np.exp(-st / (SR * rel)); o = np.empty_like(m); y = 1.0
    for i, v in enumerate(m): y = v if v < y else 1 - (1 - y) * a if 1 - (1 - y) * a < v else v; o[i] = y
    g2 = np.minimum(np.interp(np.arange(len(g)), np.arange(len(o)) * st + st / 2, o), g); g2 = uniform_filter1d(g2, w)
    y = x * g2; k = np.abs(y).max(); y *= min(1, ceil / k)
    return y if len(y) > 1 else y[0]


def master(x, target, ceil=0.62, measure=punch, trim=True, cut=28, tail=0.03, head=0.0015):
    """Finish a one-shot: remove DC and rumble, trim dead air, set loudness, hold the peak, fade the ends."""
    x = np.asarray(x, float); x = hp(np.pad(x, (0, 256)), cut); pk = np.abs(x).max() + 1e-12
    if trim:
        on = np.flatnonzero(np.abs(x) > pk * 0.004); x = x[max(0, on[0] - 24):min(len(x), on[-1] + 200)]
    x = fade(x, head, min(tail, len(x) / SR * 0.3)); g = db(target - measure(x)); x = x * g
    return np.concatenate([np.zeros(88), limit(x, ceil), np.zeros(44)])  # 2 ms of air so codec pre-echo is never cut


def loopify(x, over):
    """Fold the tail over the head with an equal-power crossfade so the result repeats without a seam."""
    n = ns(over); u = np.linspace(0, np.pi / 2, n); y = np.array(x[..., :-n]); y[..., :n] = x[..., :n] * np.sin(u) + x[..., -n:] * np.cos(u)
    return y


def grid(dur, step=441):
    """Loop lengths snap to 10 ms so they stay whole samples at 44.1, 48 and 96 kHz."""
    return int(round(dur * SR / step)) * step
