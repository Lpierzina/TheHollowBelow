"""
Rebuilds public/assets/audio from nothing but these scripts.

    python tools/audio/build.py render [sfx|air|music] [ids...]   # to a cache of float arrays (default: everything)
    python tools/audio/build.py pack                              # encode, write manifest.json
    python tools/audio/build.py sheet moves                       # one sheet of effects only, everything else stays as it is
    python tools/audio/build.py score                             # music and stingers only, everything else stays as it is
    python tools/audio/build.py loops                             # positional loops only, everything else stays as it is
    python tools/audio/build.py all

Cache: $AUDIO_WORK or <tmp>/hollowbound_audio. Needs numpy, scipy and an ffmpeg with libmp3lame on PATH (or $FFMPEG).
"""
import json, pickle, shutil, subprocess, sys, tempfile, wave
from pathlib import Path
from instruments import *
import sfx_world, sfx_life, sfx_air, sfx_bouts, sfx_spoils, score
from sfx_air import LOOPS, BEDS, render_loop, render_bed
from score import TRACKS, STINGS, render_track

WORK = Path(os.environ.get('AUDIO_WORK', Path(tempfile.gettempdir()) / 'hollowbound_audio')); OUT = Path(__file__).resolve().parents[2] / 'public/assets/audio'; FF = os.environ.get('FFMPEG', 'ffmpeg')
GAP, HEAD, MARK, WRAP = 0.09, 0.2, 0.05, 0.12  # seconds: silence between sprites, first sprite, sync pulse, wrapped padding either side of a loop
SHEETS = ['foley', 'combat', 'life', 'warden', 'world', 'ui', 'air', 'moves', 'goblin', 'orc', 'bouts', 'stones', 'spoils']
# rate, libmp3lame options and low-pass per kind; soft or low material needs neither 44.1 kHz nor many bits. The score does: at low
# rates the coding error under held strings is heard as grit (measured: 5 to 15 dB under the music above 1 kHz at -q:a 7.5).
Q = dict(crisp=(44100, '-q:a 7', 15500), sheet=(32000, '-abr 1 -b:a 36k', 14200), loops=(32000, '-abr 1 -b:a 36k', 13500), water=(32000, '-q:a 3', 13500), bed=(32000, '-abr 1 -b:a 36k', 10000), music=(44100, '-q:a 3', 16500), dense=(44100, '-q:a 4', 16000), sting=(44100, '-q:a 3', 16500))


def save(kind, id, x, extra=None):
    p = WORK / kind; p.mkdir(parents=True, exist_ok=True); np.save(p / f'{id}.npy', np.asarray(x, np.float32))
    if extra is not None: pickle.dump(extra, open(p / f'{id}.pkl', 'wb'))


def load(kind, id): return np.load(WORK / kind / f'{id}.npy').astype(float)


def render_all(what, ids):
    pick = lambda table: [k for k in table if not ids or k in ids]
    if what in ('sfx', 'all'):
        for k in pick(SFX):
            for i in range(SFX[k]['n']): save('sfx', f'{k}.{i}', render(k, i))
    if what in ('air', 'all'):
        for k in pick(LOOPS): save('loop', k, render_loop(k))
        for k in pick(BEDS): save('bed', k, render_bed(k))
    if what in ('music', 'all'):
        for k in pick(TRACKS) + pick(STINGS): x, notes = render_track(k); save('music', k, x, notes); print('music', k, round(x.shape[1] / SR, 1), 's', flush=True)


def resample(x, rate):
    """Band-limited rate change for a whole file; the ends are silent or wrapped, so a plain polyphase filter is enough."""
    g = np.gcd(rate, SR); return signal.resample_poly(x, rate // g, SR // g, axis=1, window=('kaiser', 9.0))


def encode(x, name, kind):
    """16-bit with triangular dither, then VBR MP3 without padding metadata games: offsets are found from the sync pulse."""
    x = np.atleast_2d(x); r = rng('dither', name); rate, opt, cut = Q[kind]
    if rate != SR: x = resample(x, rate)
    y = np.clip(x * 32767 + r.triangular(-1, 0, 1, x.shape), -32768, 32767).round().astype('<i2')
    with tempfile.TemporaryDirectory() as t:
        w = wave.open(f'{t}/a.wav', 'wb'); w.setnchannels(len(x)); w.setsampwidth(2); w.setframerate(rate); w.writeframes(y.T.tobytes()); w.close(); (OUT / name).parent.mkdir(parents=True, exist_ok=True)
        subprocess.run([FF, '-v', 'error', '-y', '-i', f'{t}/a.wav', '-map_metadata', '-1', '-c:a', 'libmp3lame', *opt.split(), '-cutoff', str(cut), '-compression_level', '0', '-joint_stereo', '1', '-id3v2_version', '0', str(OUT / name)], check=True)
    return (OUT / name).stat().st_size


def pulse(n):
    """A single narrow bump the engine finds after decoding, whatever delay the decoder left in."""
    x = np.zeros(n); t = (np.arange(n) - ns(MARK)) / SR; return x + 0.8 * np.exp(-0.5 * (t / 0.00016) ** 2)


r5 = lambda v: round(float(v), 5)


def pack_sheets(M, sheets):
    for sh in sheets:
        parts, at = [pulse(ns(HEAD))], ns(HEAD)
        for id, d in SFX.items():
            if d['sheet'] != sh: continue
            v, p = [], []
            for i in range(d['n']): x = load('sfx', f'{id}.{i}'); v.append([r5(at / SR), r5(len(x) / SR)]); p.append(punch(x)); g = ns(GAP); parts += [x, np.zeros(g)]; at += len(x) + g
            # peaks limit how loud short clicks can be stored, so the difference is returned here
            gain = min(d['mix'] - (float(np.mean(p)) - (-15.0)), 1.5); e = dict(f=sh, v=v, g=r5(db(gain)), ref=d['ref'], far=d['far'], prio=d['prio'], cd=d['cd'], poly=d['poly'], vp=d['vary'][0], vg=d['vary'][1])
            if d['send'] != 1: e['send'] = d['send']
            if d['flat']: e['flat'] = True
            M['sfx'][id] = e
        M['files'][sh] = dict(url=f'sfx_{sh}.mp3', bytes=encode(np.concatenate(parts), f'sfx_{sh}.mp3', 'sting' if sh == 'stones' else 'crisp' if sh in ('foley', 'combat', 'moves', 'ui', 'life', 'bouts') else 'sheet'), kind='sfx', mark=True)


def pack_sheet(sh):
    M = json.loads((OUT / 'manifest.json').read_text()); render_all('sfx', [k for k, d in SFX.items() if d['sheet'] == sh]); pack_sheets(M, [sh]); (OUT / 'manifest.json').write_text(json.dumps(M, separators=(',', ':'))); print(sh, M['files'][sh])


def pack_score(M):
    w = ns(WRAP); wrapped = lambda x: np.concatenate([x[:, -w:], x, x[:, :w]], 1)
    for id, d in TRACKS.items():
        x = load('music', id); lo = d.get('loop'); f = 'mus_' + id; M['files'][f] = dict(url=f'{f}.mp3', bytes=encode(wrapped(x) if lo else x, f'{f}.mp3', 'dense' if d.get('sync') else 'music'), kind='music'); e = dict(f=f, s=WRAP if lo else 0, e=r5((WRAP if lo else 0) + x.shape[1] / SR), g=r5(db(d['mix'] + 9)))
        if lo: e['loop'] = True
        for k in ('rest', 'group', 'resume', 'sync', 'cue'):
            if k in d: e[k] = d[k]
        M['music'][id] = e
    for id, d in STINGS.items(): x = load('music', id); f = 'stg_' + id; M['files'][f] = dict(url=f'{f}.mp3', bytes=encode(x, f'{f}.mp3', 'sting'), kind='sting'); M['stingers'][id] = dict(f=f, d=r5(x.shape[1] / SR), g=r5(db(d['mix'] + 6)))


def pack_music():
    """Encodes the rendered score again and leaves every other sound alone."""
    M = json.loads((OUT / 'manifest.json').read_text()); pack_score(M); (OUT / 'manifest.json').write_text(json.dumps(M, separators=(',', ':'))); print('score', round(sum(f['bytes'] for f in M['files'].values() if f['kind'] in ('music', 'sting')) / 1e6, 2), 'MB')


def pack_loops(M):
    """Running water is all fine detail and falls apart at a low bit rate, so it travels in a file of its own."""
    w = ns(WRAP); M['loops'] = {}
    for file, q in (('loops', 'loops'), ('water', 'water')):
        parts, at = [pulse(ns(HEAD))], ns(HEAD)
        for id, d in LOOPS.items():
            if d['file'] != file: continue
            x = load('loop', id); n = len(x); parts += [np.resize(np.roll(x, w), n + 2 * w), np.zeros(ns(GAP))]; M['loops'][id] = dict(f=file, s=r5((at + w) / SR), e=r5((at + w + n) / SR), g=r5(db(d['mix'] + 7)), ref=d['ref'], far=d['far']); at += n + 2 * w + ns(GAP)
        M['files'][file] = dict(url=f'{file}.mp3', bytes=encode(np.concatenate(parts), f'{file}.mp3', q), kind='sfx', mark=True)


def pack_only_loops():
    """Renders and encodes the positional loops and leaves every other sound alone."""
    M = json.loads((OUT / 'manifest.json').read_text())
    for k in LOOPS: save('loop', k, render_loop(k))
    pack_loops(M); (OUT / 'manifest.json').write_text(json.dumps(M, separators=(',', ':'))); print({k: M['files'][k]['bytes'] for k in ('loops', 'water')})


def pack():
    if OUT.exists(): shutil.rmtree(OUT)
    OUT.mkdir(parents=True); M = dict(version=1, rate=SR, mark=MARK, files={}, sfx={}, loops={}, beds={}, music={}, stingers={}); pack_sheets(M, SHEETS)
    pack_loops(M); w = ns(WRAP)
    wrapped = lambda x: np.concatenate([x[:, -w:], x, x[:, :w]], 1)
    for id, d in BEDS.items(): x = load('bed', id); M['files'][id] = dict(url=f'{id}.mp3', bytes=encode(wrapped(x), f'{id}.mp3', 'bed'), kind='bed'); M['beds'][id] = dict(f=id, s=WRAP, e=r5(WRAP + x.shape[1] / SR), g=r5(db(d['mix'] + 24 - 14)))
    pack_score(M)
    (OUT / 'manifest.json').write_text(json.dumps(M, separators=(',', ':'))); tot = {}
    for f in M['files'].values(): tot[f['kind']] = tot.get(f['kind'], 0) + f['bytes']
    print({k: round(v / 1e6, 2) for k, v in tot.items()}, 'total MB', round(sum(tot.values()) / 1e6, 2))


if __name__ == '__main__':
    a = sys.argv[1:] or ['all']
    if a[0] == 'pack': pack()
    elif a[0] == 'sheet': pack_sheet(a[1])
    elif a[0] == 'score': pack_music()
    elif a[0] == 'loops': pack_only_loops()
    elif a[0] == 'render': render_all(a[1] if len(a) > 1 else 'all', a[2:])
    elif a[0] == 'all': render_all('all', []); pack()
    else: sys.exit(__doc__)
