"""Small original loader for the MakeHuman CC0 *data* (base mesh, morph targets, default rig weights).

Only the CC0 asset files are read; no MakeHuman program code is used. Coordinates stay in MakeHuman space
(Y up, facing +Z, character's left = +X) but in metres. See docs/licenses/heroes.md.
"""
import json, os, functools
import numpy as np

DATA = os.environ.get('MH_DATA', '')
if not os.path.isdir(DATA): raise SystemExit('Set MH_DATA to the makehuman/data folder of a MakeHuman checkout (CC0 assets, see docs/licenses/heroes.md)')
SCALE = 0.1  # MakeHuman works in decimetres


@functools.lru_cache(None)
def base():
    """Return dict(v, vt, faces=[(verts, uvs)], group per face, groups={name: face indices})."""
    v, vt, f, ft, grp, names = [], [], [], [], [], []
    g = ''
    for line in open(f'{DATA}/3dobjs/base.obj'):
        p = line.split()
        if not p: continue
        if p[0] == 'v': v.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': vt.append([float(x) for x in p[1:3]])
        elif p[0] == 'g': g = p[1]
        elif p[0] == 'f':
            a = [q.split('/') for q in p[1:]]
            f.append([int(q[0]) - 1 for q in a]); ft.append([int(q[1]) - 1 if len(q) > 1 and q[1] else 0 for q in a])
            grp.append(g)
    f = np.array([q if len(q) == 4 else q + [q[2]] for q in f]); ft = np.array([q if len(q) == 4 else q + [q[2]] for q in ft])
    grp = np.array(grp)
    return dict(v=np.array(v), vt=np.array(vt), f=f, ft=ft, grp=grp)


def faces(*names):
    b = base()
    m = np.isin(b['grp'], names)
    return b['f'][m], b['ft'][m]


@functools.lru_cache(None)
def target(name):
    """Sparse morph target: (indices, offsets)."""
    idx, off = [], []
    for line in open(f'{DATA}/targets/{name}.target'):
        if line[0] == '#' or not line.strip(): continue
        p = line.split(); idx.append(int(p[0])); off.append([float(x) for x in p[1:4]])
    return np.array(idx, int), np.array(off, float).reshape(-1, 3)


def _tri(x, names):
    """Piecewise-linear weights over evenly spaced named stops for x in 0..1."""
    n = len(names) - 1; out = {}
    for i, k in enumerate(names):
        w = max(0.0, 1 - abs(x * n - i)); out[k] = w
    return out


def macro(gender, age=0.0, muscle=.5, weight=.5, height=.5, ideal=.8, race=None):
    """Weights of the macro morphs. gender 0 female..1 male, age 0 young..1 old, others 0..1."""
    race = race or dict(caucasian=1.0)
    out = {}
    sexes = dict(female=1 - gender, male=gender); ages = dict(young=1 - age, old=age)
    M = _tri(muscle, ['minmuscle', 'averagemuscle', 'maxmuscle']); W = _tri(weight, ['minweight', 'averageweight', 'maxweight'])
    def add(n, w):
        if w > 1e-4 and os.path.exists(f'{DATA}/targets/{n}.target'): out[n] = out.get(n, 0) + w
    for s, a in sexes.items():
        for g, b in ages.items():
            for r, c in race.items(): add(f'macrodetails/{r}-{s}-{g}', a * b * c)
            for m, d in M.items():
                for w, e in W.items():
                    k = f'{s}-{g}-{m}-{w}'; z = a * b * d * e
                    add(f'macrodetails/universal-{k}', z)
                    add(f'macrodetails/height/{k}-{"maxheight" if height > .5 else "minheight"}', z * abs(height * 2 - 1))
                    add(f'macrodetails/proportions/{k}-idealproportions', z * ideal)
                    if s == 'female':
                        for c in ('averagecup', 'mincup', 'maxcup'):
                            pass
    return out


def morph(weights):
    """Apply {target name: weight}; names starting with '*' expand to l-/r- pairs ('eyes/*-eye-scale-incr')."""
    v = base()['v'].copy()
    for n, w in weights.items():
        for m in ([n.replace('*', 'l'), n.replace('*', 'r')] if '*' in n else [n]):
            i, o = target(m); v[i] += o * w
    return v * SCALE


@functools.lru_cache(None)
def rig():
    r = json.load(open(f'{DATA}/rigs/default.mhskel')); w = json.load(open(f'{DATA}/rigs/default_weights.mhw'))
    return r['bones'], r['joints'], w['weights']


def joint(v, name):
    return v[rig()[1][name]].mean(0)


def joints(v):
    b = rig()[0]
    return {k: (joint(v, d['head']), joint(v, d['tail'])) for k, d in b.items()}
