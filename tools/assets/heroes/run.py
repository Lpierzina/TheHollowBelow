"""Build one character:  python run.py kael [--flat out.glb] [--size 1024]   (flat = untextured shape preview)."""
import sys, os, importlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blk, bake
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets/chars')


def main():
    n = sys.argv[1]; flat = '--flat' in sys.argv; blk.reset()
    if n.startswith('spoils_'):
        import gear; k = int(sys.argv[sys.argv.index('--size') + 1]) if '--size' in sys.argv else 1536; return gear.build(flat, sys.argv[sys.argv.index('--flat') + 1] if flat else (sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else f'{OUT}/{n}.glb'), (k,), False, n[7:])
    if n in ('gear', 'wargear'):
        import gear; k = int(sys.argv[sys.argv.index('--size') + 1]) if '--size' in sys.argv else 2048; return gear.build(flat, sys.argv[sys.argv.index('--flat') + 1] if flat else (sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else f'{OUT}/{n}.glb'), (k, k), n == 'wargear')
    WB = ('thornshot', 'pothelm', 'warbraid', 'skullmother', 'champion', 'longbow')
    d = getattr(__import__('warband'), n)(flat) if n in WB else getattr(__import__('npcs'), n)(flat) if n in ('elder', 'smith', 'merchant', 'miner') else importlib.import_module(n).build(flat); out = sys.argv[sys.argv.index('--flat') + 1] if flat else (sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else f'{OUT}/{n}.glb')
    if '--size' in sys.argv:
        k = int(sys.argv[sys.argv.index('--size') + 1])
        for s in d['sets'].values(): s['size'] = s['size'] * k // 2048
    for p in d['build'].parts: print(f'  {p.name:18s} hi {len(p.hi.f):7d}  lo {len(p.lo.f):6d}')
    print('  total lo', sum(len(p.lo.f) for p in d['build'].parts), '+ hair', sum(h[0].ntri() for h in d['hair']))
    bake.finish(d['build'], out, d['bones'], d['sets'], d['W'], d['focus'], d['height'], d['hair'], flat=flat, **d.get('kw', {}))
    if not flat and '--out' not in sys.argv:
        import tuck
        if n in tuck.FIT: tuck.fit(n)
        tuck.layers(n)
        if d.get('scale', 1) != 1: tuck.resize(out, d['scale'])


main()
