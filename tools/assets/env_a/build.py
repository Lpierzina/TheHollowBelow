"""Build prop kits.
python build.py mine|camp|village|detail OUT.glb OUT.json [only,these,props]   one kit, for iteration
python build.py all                                                    final kits into public/assets/props plus props.json"""
import importlib, json, os, sys, time
import common
from meshkit import *

HERE = os.path.dirname(os.path.abspath(__file__))
NOTE = dict(
    units='metres, Y up, props face +Z, origin at base centre unless a prop says otherwise (mount/hinge/note)',
    colliders='boxes in prop space: c = centre, h = half extents, yaw = degrees about Y; walk = true means the top is meant to be stood on; an empty list means no collision',
    moving='child nodes: pivot in prop space, kind slide (metres along axis), rotate (degrees about axis, range if limited) or remove (hide when broken); collider is relative to the child pivot at rest',
    opening='clear opening box: c, h (x, y half extents); timber_frame knee braces cut its top corners by about 0.45 m')


def build(kit, out, only=None):
    importlib.import_module(kit)
    props, baked, info = [], [], {}
    t0 = time.time()
    for module, name, make in common.REG:
        if module != kit or (only and name not in only):
            continue
        t = time.time()
        p = make()
        b = bake(p, 24 if only else 40)
        lo, hi = aabb(p)
        props.append(p)
        baked.append(b)
        cols = p.cols if p.cols or p.meta.get('nocollide') else [dict(c=((lo + hi) / 2).round(3).tolist(), h=((hi - lo) / 2).round(3).tolist(), yaw=0)]
        info[name] = dict(kit=kit, tris=p.tris(), aabb=dict(min=lo.round(3).tolist(), max=hi.round(3).tolist()), colliders=cols, **{k: v for k, v in p.meta.items() if k != 'nocollide'})
        print(f'{name:24s} {p.tris():6d} tris  {np.round(hi - lo, 2)}  y {lo[1]:.2f}..{hi[1]:.2f}  {time.time() - t:.1f}s', flush=True)
    write_glb(out, props, baked)
    print(f'{out}: {len(props)} props, {sum(p.tris() for p in props)} tris, {os.path.getsize(out) / 1e6:.2f} MB, {time.time() - t0:.0f}s')
    return info


def dump(d, path):
    """JSON with one line per prop field, small enough to read and diff."""
    s = json.dumps(d, indent=1)
    import re
    s = re.sub(r'\[\s+([^\[\]{}]*?)\s+\]', lambda m: '[' + re.sub(r'\s+', ' ', m.group(1)) + ']', s)
    s = re.sub(r'\{\s+([^{}]*?)\s+\}', lambda m: '{' + re.sub(r'\s*\n\s*', ' ', m.group(1)) + '}' if len(m.group(1)) < 260 else m.group(0), s)
    open(path, 'w').write(s + '\n')


if sys.argv[1] == 'all':
    root = os.path.join(HERE, '../../../public/assets/props')
    os.makedirs(root, exist_ok=True)
    info = {}
    for kit in ('mine', 'camp', 'village', 'detail'):
        info.update(build(kit, os.path.join(root, f'{kit}.glb')))
    dump(dict(conventions=NOTE, props=info), os.path.join(HERE, 'props.json'))
else:
    dump(build(sys.argv[1], sys.argv[2], sys.argv[4].split(',') if len(sys.argv) > 4 else None), sys.argv[3])
