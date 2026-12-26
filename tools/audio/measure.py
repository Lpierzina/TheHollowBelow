"""
Checks the shipped files after decoding, never the sources alone.

    python tools/audio/measure.py            # table and failures
    python tools/audio/measure.py --img DIR  # spectrograms too (needs matplotlib)
"""
import json, pickle, subprocess, sys
from build import *

M = json.loads((OUT / 'manifest.json').read_text()); bad = []
def fail(*a): bad.append(' '.join(map(str, a)))


def decode(url):
    p = OUT / url; c = int(subprocess.run([FF.replace('ffmpeg', 'ffprobe'), '-v', 'error', '-show_entries', 'stream=channels', '-of', 'csv=p=0', str(p)], capture_output=True, text=True).stdout.strip() or 1)
    return np.frombuffer(subprocess.run([FF, '-v', 'error', '-i', str(p), '-f', 'f32le', '-ar', str(SR), '-'], capture_output=True).stdout, '<f4').reshape(-1, c).T.astype(float)


def centroid(x): m = np.atleast_2d(x).mean(0); S = np.abs(rfft(m)) ** 2; return float((S * np.fft.rfftfreq(len(m), 1 / SR)).sum() / (S.sum() + 1e-20))


def seam(y, s, e):
    """Jump across a loop point against the largest sample step nearby, leaving out the point itself so that a click cannot excuse itself."""
    a, b = int(round(s * SR)), int(round(e * SR)); r = np.abs(np.diff(np.concatenate([y[:, b - 4410:b], y[:, a:a + 4410]], 1), axis=1)).max(0); j = r[4405:4414].max(); k = max(r[:4405].max(), r[4414:].max()); q = y[:, b:b + 400] - y[:, a:a + 400]; return j, k, float(np.sqrt((q ** 2).mean() / ((y[:, a:a + 400] ** 2).mean() + 1e-12)))


def pitch(x, notes, off=0.0):
    """For every written note long enough to resolve: distance in cents of the nearest spectral peak of its fundamental, or of its octave when the note is short or very low, and whether that peak stands clear. Returns hits, notes measured, notes too short to measure, mean deviation."""
    m = np.atleast_2d(x).mean(0); hit, dev, n, skip = 0, [], 0, 0
    for t, p, d, g in notes:
        d = d or 1.0; a, b = int((t + off + min(.08, d * .25)) * SR), int((t + off + min(d, 1.0)) * SR); f0 = 440 * 2 ** ((p - 69) / 12)
        if b > len(m): b = len(m)
        for h in (1, 2, 3, 4):
            if f0 * h * (2 ** (1 / 12) - 1) * (b - a) / SR >= 1.3: break  # a semitone must be wider than the window can blur
        else: skip += 1; continue
        f0 *= h
        w = m[a:b] * np.hanning(b - a); N_ = 1 << 18; S = np.abs(rfft(w, N_)); f = np.fft.rfftfreq(N_, 1 / SR); near = (f > f0 * 2 ** (-.5 / 12)) & (f < f0 * 2 ** (.5 / 12)); i = np.flatnonzero(near)[S[near].argmax()]; n += 1; c = 1200 * np.log2(f[i] / f0); wide = (f > f0 / 2 ** .5) & (f < f0 * 2 ** .5)
        ok = S[i] > 2.0 * np.median(S[wide]) and abs(c) < 25; hit += ok; ok and dev.append(c)
    return hit, n, skip, (float(np.mean(np.abs(dev))) if dev else 0)


def scale_leak(x, allowed):
    """Share of tonal energy (100 Hz - 2 kHz) that falls outside the intended pitch classes."""
    m = np.atleast_2d(x).mean(0); f, _, S = signal.spectrogram(m, SR, nperseg=16384, noverlap=8192); s = S.sum(1); k = (f > 180) & (f < 1500); pc = 69 + 12 * np.log2(f[k] / 440); near = np.abs(pc - pc.round()) < .3; ch = np.bincount((pc[near].round() % 12).astype(int), s[k][near], 12); return ch / ch.sum(), float(sum(ch[i] for i in range(12) if i not in allowed) / ch.sum())


def main(img=None):
    dec = {k: decode(f['url']) for k, f in M['files'].items()}; pics = []
    for k, f in M['files'].items():
        y = dec[k]; pk = np.abs(y).max(); dc = np.abs(y.mean(1)).max()
        if not np.isfinite(y).all(): fail(k, 'NaN')
        if pk > db(-1): fail(k, 'peak', round(todb(pk), 2))
        if dc > 5e-4: fail(k, 'dc', dc)
        if f.get('mark'):
            i = int(np.abs(y[0, :ns(.15)]).argmax()); f['off'] = i / SR - M['mark']
            if abs(f['off']) > .05: fail(k, 'sync pulse at', i / SR)
    print(f"{'one-shot':22s} n  dur   peak  punch  centroid"); lv = {}
    for id, e in M['sfx'].items():
        y = dec[e['f']][0]; o = M['files'][e['f']]['off']; P = []
        for s, d in e['v']:
            x = y[int((s + o) * SR):int((s + o + d) * SR)]; P.append((punch(x), np.abs(x).max(), centroid(x))); hd, tl = np.abs(x[:12]).max(), np.abs(x[-12:]).max()
            if hd > .05 or tl > .02: fail(id, 'edge', round(hd, 3), round(tl, 3))  # the engine ramps in over 1.5 ms, so a little pre-echo at the head is never heard; the tail is cut as it is
            if P[-1][0] < -32: fail(id, 'quiet', P[-1])
            pre = y[int((s + o - .07) * SR):int((s + o - .035) * SR)]
            if np.abs(pre).max() > .02: fail(id, 'bleed from its neighbour', round(np.abs(pre).max(), 3))
        q = np.mean([p[0] for p in P]); lv[id] = q + todb(e['g']); print(f"{id:22s} {len(P)} {np.mean([v[1] for v in e['v']]):5.2f} {todb(max(p[1] for p in P)):6.1f} {q:6.1f} {np.mean([p[2] for p in P]):7.0f} | in game {lv[id]:6.1f}"); pics.append((id, y[int((e['v'][0][0] + o) * SR):int((e['v'][0][0] + e['v'][0][1] + o) * SR)]))
    print(f"\n{'loop':16s}  dur   lufs  peak  jump/step  wrap error  centroid")
    for tab in ('loops', 'beds', 'music'):
        for id, e in M[tab].items():
            y = dec[e['f']]; o = M['files'][e['f']].get('off', 0); lo = tab != 'music' or e.get('loop'); s, t = e['s'] + o, min(e['e'] + o, y.shape[1] / SR); x = y[:, int(s * SR):int(t * SR)]; j = ''
            if lo:
                a, b, c = seam(y, s, t); j = f'{a:.4f}/{b:.4f}   {c:.3f}'; n = round((e['e'] - e['s']) * SR)
                if a > max(b * 1.5, .004): fail(id, 'seam', a, b)
                if c > .5: fail(id, 'wrap error', c)
                if n % 441: fail(id, 'loop length is not whole at 48 kHz', n)
            elif max(np.abs(x[:, :24]).max(), np.abs(x[:, -24:]).max()) > .01: fail(id, 'edge')
            p = ''
            if tab == 'music':
                notes = [(a, b, c, d) for a, b, c, d in pickle.load(open(WORK / 'music' / f'{id}.pkl', 'rb'))]; h, n, sk, dv = pitch(x, notes); ch, lk = scale_leak(x, {q[1] % 12 for q in notes}); p = f'  notes in tune {h}/{n} (+{sk} too short to tell) mean {dv:.1f}c  energy off the written pitch classes {lk * 100:.0f}%'
                if h < n * .8 or not n: fail(id, 'pitch', h, n)
            print(f'{id:16s} {e["e"] - e["s"]:5.1f} {lufs(x):6.1f} {todb(np.abs(x).max()):5.1f}  {j:24s} {centroid(x):6.0f}{p}'); pics.append((id, x.mean(0)))
    for id, e in M['stingers'].items():
        y = dec[e['f']]; notes = pickle.load(open(WORK / 'music' / f'{id}.pkl', 'rb')); h, n, sk, dv = pitch(y, notes); print(f'{id:16s} {e["d"]:5.1f} {lufs(y):6.1f} {todb(np.abs(y).max()):5.1f}  {"":24s} {centroid(y):6.0f}  notes in tune {h}/{n} (+{sk} too short to tell) mean {dv:.1f}c'); pics.append(('stg ' + id, y.mean(0)))
        if max(np.abs(y[:, :12]).max(), np.abs(y[:, -200:]).max()) > .02: fail(id, 'edge')
    sync = {}
    for id, e in M['music'].items():
        if 'sync' in e: sync.setdefault(e['sync'], set()).add((e['s'], e['e']))
    for k, v in sync.items():
        if len(v) > 1: fail(k, 'layers differ in length', v)
    size = sum(p.stat().st_size for p in OUT.iterdir()); print('\nbytes on disk', size, f'{size / 1e6:.2f} MB'); print('FAILURES:' if bad else 'all checks passed', *bad, sep='\n  ')
    if img: draw(pics, Path(img))
    return len(bad)


def draw(pics, d):
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    d.mkdir(parents=True, exist_ok=True); long = [p for p in pics if len(p[1]) > SR * 12]
    for nm, x in long:
        fig, ax = plt.subplots(2, 1, figsize=(15, 6.5), gridspec_kw=dict(height_ratios=[1, 4]), sharex=True); t = tt(len(x)); k = max(1, len(x) // 6000); m = len(x) // k * k; ax[0].fill_between(t[:m:k], x[:m].reshape(-1, k).min(1), x[:m].reshape(-1, k).max(1), lw=0); ax[0].set_ylim(-1, 1); ax[0].set_title(nm)
        f, tm, S = signal.spectrogram(x, SR, nperseg=8192, noverlap=6144); S = 10 * np.log10(S + 1e-14); ax[1].pcolormesh(tm, np.maximum(f, 20), S, vmin=S.max() - 85, vmax=S.max(), shading='nearest', cmap='magma', rasterized=True); ax[1].set_yscale('log'); ax[1].set_ylim(40, 16000); q = [36.7, 73.4, 146.8, 220, 293.7, 440, 587.3, 880, 1174.7, 2349, 4699, 9397]; ax[1].set_yticks(q, ['D1', 'D2', 'D3', 'A3', 'D4', 'A4', 'D5', 'A5', 'D6', 'D7', 'D8', 'D9']); ax[1].minorticks_off(); plt.tight_layout(); plt.savefig(d / f'{nm.replace(" ", "_")}.png', dpi=80); plt.close()


if __name__ == '__main__': sys.exit(1 if main(sys.argv[2] if len(sys.argv) > 2 else None) else 0)
