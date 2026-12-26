"""Clay preview of a sculpt: python preview.py fen [h] -> <work>/<name>_clay.glb"""
import importlib, sys, time, os
import bpy, numpy as np
import meshops, glbio
W = os.environ.get('COMP_WORK', '/tmp/claude-0/s/144254699287/scratchpad/companions')
mod = importlib.import_module(sys.argv[1])
h = float(sys.argv[2]) if len(sys.argv) > 2 else 0.004
box = sys.argv[3] if len(sys.argv) > 3 else 'all'
t = time.time()
s, claws = mod.sculpt()
lo = np.min([p.bbox()[0] for k, p, _ in s.ops if k == 'add'], 0) - 0.02
hi = np.max([p.bbox()[1] for k, p, _ in s.ops if k == 'add'], 0) + 0.02
if box == 'head':
    c = mod.HEAD.to_world((0, 0.01, 0.10))
    lo, hi = np.maximum(lo, c - 0.21), np.minimum(hi, c + 0.21)
g = s.grid(lo, hi, h).smooth(0.6)
print('grid', g.d.shape, round(time.time() - t, 1))
v, f = g.mesh()
n = g.normal(v)
print('mesh', len(f), round(time.time() - t, 1))
G = glbio.Glb()
m = G.material('clay', color=(0.42, 0.40, 0.38, 1), rough=0.75)
G.j['scenes'][0]['nodes'].append(G.node(name='clay', mesh=G.mesh('clay', [G.prim(f.astype(np.uint32), {'POSITION': (v, False), 'NORMAL': (n, False)}, m)])))
G.save(f'{W}/{sys.argv[1]}_clay.glb')
print('done', round(time.time() - t, 1))
