"""Validate the human GLBs against docs/ASSET_SPEC.md and write posed copies for visual inspection.

    python validate.py [name ...]                 all characters plus gear; exit code 1 when a check fails
    python validate.py --pose kael arm out.glb    copy of a character with a test pose baked into the node rotations (view it with tools/viewer/shot.mjs)
"""
import io, json, os, struct, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from glb import Glb, quat

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets/chars')
HERO, NPC = ('kael', 'nyra', 'bram', 'elara'), ('elder', 'smith', 'merchant', 'miner')
PARENT = {'hips': 'root', 'spine1': 'hips', 'spine2': 'spine1', 'chest': 'spine2', 'neck': 'chest', 'head': 'neck', 'jaw': 'head', 'eye_l': 'head', 'eye_r': 'head', 'sock_back': 'chest', 'sock_hip_l': 'hips', 'sock_hip_r': 'hips', 'sock_lantern': 'hips'}
for s in 'lr': PARENT.update({f'{b}_{s}': f'{p}_{s}' if p != 'chest' and p != 'hips' else p for b, p in dict(clavicle='chest', upperarm='clavicle', forearm='upperarm', hand='forearm', thumb1='hand', thumb2='thumb1', index1='hand', index2='index1', grip1='hand', grip2='grip1', thigh='hips', calf='thigh', foot='calf', toe='foot', sock_hand='hand').items()})
CHAINS = {**{f'cloak_{x}{i}': ('chest' if i == 1 else f'cloak_{x}{i - 1}') for x in 'clr' for i in range(1, 5)}, **{f'coat_{a}_{x}{i}': ('hips' if i == 1 else f'coat_{a}_{x}1') for a in 'fb' for x in 'lr' for i in (1, 2)}, **{f'hair{i}': ('head' if i == 1 else f'hair{i - 1}') for i in (1, 2, 3)}}
GEAR = ['kael_sword', 'kael_bow', 'kael_arrow', 'nyra_blade', 'nyra_knife', 'bram_hammer', 'bram_shield', 'elara_staff', 'lantern', 'lantern_compact'] + [f'{n}_t2' for n in ('kael_sword', 'kael_bow', 'kael_arrow', 'nyra_blade', 'nyra_knife', 'bram_hammer', 'bram_shield', 'elara_staff')]


def tris(g, node): m = g.nodes[node].get('mesh'); return 0 if m is None else sum(g.j['accessors'][p['indices']]['count'] // 3 for p in g.j['meshes'][m]['primitives'])


def textures(g):
    from PIL import Image
    out = []
    for im in g.j.get('images', []): v = g.j['bufferViews'][im['bufferView']]; a = Image.open(io.BytesIO(g.b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])); out.append((im.get('name'), im['mimeType'], a.size, v['byteLength']))
    return out


def common(g, err, cap):
    tx = textures(g)
    for n, mt, (w, h), k in tx:
        if mt != 'image/webp': err.append(f'{n}: {mt}')
        if w > 2048 or h > 2048 or w & (w - 1) or h & (h - 1): err.append(f'{n}: size {w}x{h}')
    if g.size > cap: err.append(f'file {g.size / 1e6:.2f} MB > {cap / 1e6:.0f} MB')
    return tx


def rest_axes(g):
    w = g.world(); return {n: w[i][:3, :3] / np.linalg.norm(w[i][:3, :3], axis=0) for n, i in g.name.items() if n}


def check_char(name, ref):
    g = Glb(f'{OUT}/{name}.glb'); err = []; lo, hi = (35000, 50000) if name in HERO else (15000, 25000); cap = 5e6 if name in HERO else 4e6; tx = common(g, err, cap); par = {g.nodes[c].get('name'): g.nodes[p].get('name') for c, p in g.parent.items()}
    for b, p in PARENT.items():
        if b not in g.name: err.append(f'missing bone {b}')
        elif par.get(b) != p: err.append(f'{b}: parent {par.get(b)}, expected {p}')
    joints = {g.nodes[j]['name'] for s in g.j['skins'] for j in s['joints']}; sock = {b for b in PARENT if b.startswith('sock_')}
    for b in joints - set(PARENT) - {'root'}:
        if b not in CHAINS: err.append(f'unexpected bone {b}')
        elif par.get(b) != CHAINS[b]: err.append(f'{b}: parent {par.get(b)}')
    for n in g.name:
        if n and '.' in n: err.append(f'dot in node name {n}')
    ax = rest_axes(g)
    for b, a in ax.items():
        if b in ref and b in PARENT and np.abs(a - ref[b]).max() > 2e-3: err.append(f'{b}: rest axes differ from the reference rig')
    nt = 0; used = set(); ymin = 9; ymax = 0
    for i, n in enumerate(g.nodes):
        if 'mesh' not in n: continue
        nt += tris(g, i); sk = [g.nodes[j]['name'] for j in g.j['skins'][n['skin']]['joints']]
        for p in g.j['meshes'][n['mesh']]['primitives']:
            at = p['attributes']; w = g.acc(at['WEIGHTS_0']).astype(float); j = g.acc(at['JOINTS_0']).astype(int); v = g.acc(at['POSITION']); ymin, ymax = min(ymin, v[:, 1].min()), max(ymax, v[:, 1].max()); s = w.sum(1)
            if 'JOINTS_1' in at: err.append('more than 4 influences')
            if (np.abs(s - 1) > .01).any(): err.append(f"{n['name']}: {(np.abs(s - 1) > .01).sum()} vertices with weight sum != 1")
            if not np.isfinite(v).all(): err.append('non-finite positions')
            for k in np.unique(j[w > .001]): used.add(sk[k])
            if len(g.acc(p['indices'])) and g.acc(p['indices']).max() >= len(v): err.append('index out of range')
    if used & sock: err.append(f'sockets carry weights: {used & sock}')
    if not lo <= nt <= hi: err.append(f'{nt} tris outside {lo}-{hi}')
    if abs(ymin) > .012: err.append(f'lowest vertex at y={ymin:.3f}')
    print(f"{'FAIL' if err else 'ok  '} {name:9s} {nt:6d} tris  {g.size / 1e6:5.2f} MB  height {ymax:.2f} m  {len(joints)} joints  textures {', '.join(str(s[0]) for _, _, s, _ in tx)}"); [print('       -', e) for e in err]; return not err


def check_gear():
    g = Glb(f'{OUT}/gear.glb'); err = []; tx = common(g, err, 8e6); roots = {g.nodes[i].get('name') for i in range(len(g.nodes)) if i not in g.parent}; tot = 0
    for n in GEAR:
        if n not in roots: err.append(f'missing top-level node {n}'); continue
        sub = [g.name[n]]; [sub.extend(g.nodes[i].get('children', [])) for i in sub]; t = sum(tris(g, i) for i in sub); tot += t; P = []
        for i in sub:
            if 'mesh' in g.nodes[i]: W = g.world()[i]; P += [(g.acc(p['attributes']['POSITION']) @ W[:3, :3].T + W[:3, 3]) for p in g.j['meshes'][g.nodes[i]['mesh']]['primitives']]
        P = np.concatenate(P); q = P[(np.abs(P[:, 1]) < .05)]; print(f'       {n:20s} {t:5d} tris  y {P[:, 1].min():+.2f}..{P[:, 1].max():+.2f} m')
        if not n.startswith(('lantern', 'kael_arrow')) and (not len(q) or np.linalg.norm(q[:, [0, 2]], axis=1).min() > .035): err.append(f'{n}: no grip at the origin')
    print(f"{'FAIL' if err else 'ok  '} gear      {tot:6d} tris  {g.size / 1e6:5.2f} MB  textures {', '.join(str(s[0]) for _, _, s, _ in tx)}"); [print('       -', e) for e in err]; return not err


# --- posed copies ---------------------------------------------------------------------------------------------------------
def rx(d): a = np.radians(d) / 2; return np.array([np.sin(a), 0, 0, np.cos(a)])
def ry(d): a = np.radians(d) / 2; return np.array([0, np.sin(a), 0, np.cos(a)])
def rz(d): a = np.radians(d) / 2; return np.array([0, 0, np.sin(a), np.cos(a)])
def qm(a, b): x, y, z, w = a; X, Y, Z, W = b; return np.array([w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W, w * W - x * X - y * Y - z * Z])


def aim(cur, d, up=0.):
    """World-space rotation taking direction cur to d."""
    cur, d = cur / np.linalg.norm(cur), np.asarray(d, float) / np.linalg.norm(d); c = np.cross(cur, d); q = np.r_[c, 1 + cur @ d]; return q / np.linalg.norm(q)


# directions of the limb bones (+Y axes) in world space, extra local rotations, and the hip drop in metres
POSES = {
    'arm': dict(dirs=dict(clavicle_l=[.90, .42, -.05], upperarm_l=[.35, .92, .10], forearm_l=[-.05, .97, .22], clavicle_r=[-.98, .10, .05], upperarm_r=[-.55, -.80, .20], forearm_r=[-.30, -.35, .89])),
    'crouch': dict(drop=.42, dirs=dict(thigh_l=[.42, -.30, .86], calf_l=[-.05, -.93, -.36], foot_l=[.13, -.46, .88], thigh_r=[-.42, -.36, .83], calf_r=[.05, -.90, -.44], foot_r=[-.13, -.46, .88], upperarm_l=[.55, -.70, .45], forearm_l=[-.10, -.25, .96], upperarm_r=[-.55, -.70, .45], forearm_r=[.10, -.25, .96]), rot=dict(spine1=rx(14), spine2=rx(12), chest=rx(10), neck=rx(-14), head=rx(-12))),
    'reach': dict(drop=.14, dirs=dict(thigh_r=[-.10, -.70, .70], calf_r=[-.02, -.98, -.18], foot_r=[-.05, -.46, .88], thigh_l=[.16, -.82, -.55], calf_l=[.10, -.78, -.62], foot_l=[.25, -.70, .67], clavicle_r=[-.80, .10, .59], upperarm_r=[-.30, .10, .95], forearm_r=[.05, .12, .99], hand_r=[.10, .05, .99], upperarm_l=[.62, -.50, -.60], forearm_l=[.55, -.75, .35]), rot=dict(spine1=qm(ry(14), rx(8)), spine2=qm(ry(12), rx(6)), chest=ry(12), head=ry(-24)), grip=.9),
    'walk': dict(drop=.05, dirs=dict(thigh_l=[.05, -.90, .42], calf_l=[.03, -.99, .05], foot_l=[.10, -.30, .95], thigh_r=[-.05, -.94, -.32], calf_r=[-.03, -.80, -.60], foot_r=[-.10, -.75, .65], upperarm_l=[.28, -.93, -.22], forearm_l=[.10, -.95, .25], upperarm_r=[-.28, -.93, .22], forearm_r=[-.05, -.75, .65])),
}


def pose(name, which, out, path=None):
    """Write a copy of the GLB with the pose applied. Cloth chains get a crude gravity follow so that they do not stay rigid with the limbs."""
    path = path or f'{OUT}/{name}.glb'; g = Glb(path); P = POSES[which]; nd = g.nodes; done = {}
    def q2(m): t = np.trace(m); w = np.sqrt(max(0, 1 + t)) / 2; return np.array([(m[2, 1] - m[1, 2]) / (4 * w), (m[0, 2] - m[2, 0]) / (4 * w), (m[1, 0] - m[0, 1]) / (4 * w), w]) if w > 1e-3 else np.array([1., 0, 0, 0])
    def go(i, parent):
        n = nd[i]; nm = n.get('name'); q = np.array(n.get('rotation', [0, 0, 0, 1.]))
        if nm in P.get('rot', {}): q = qm(q, P['rot'][nm])
        W = parent @ quat(q)
        if nm in P.get('dirs', {}): W = quat(aim(W[:, 1], P['dirs'][nm])) @ W; q = q2(parent.T @ W); q /= np.linalg.norm(q)
        if nm and P.get('grip') and nm.split('_')[0] in ('index1', 'index2', 'grip1', 'grip2'): q = qm(q, rx(70 * P['grip'])); W = parent @ quat(q)
        if nm and nm.startswith(('coat_', 'cloak_')) and nm[-1] == '1' and which in ('crouch', 'reach', 'walk'):  # swing with the thighs, never through them
            th = {'f': 0, 'b': 0}; s = 'l' if '_l' in nm else 'r'
            if nm.startswith('coat_') and f'thigh_{s}' in P['dirs']: d = np.array(P['dirs'][f'thigh_{s}'], float); f = nm.startswith('coat_f'); a = np.degrees(np.arctan2(d[2], -d[1])); a = max(a, 0) * .85 if f else min(a, 0) * .85; W = quat(rx(-a)) @ W; q = q2(parent.T @ W); q /= np.linalg.norm(q)
        n['rotation'] = [float(x) for x in q]
        if nm == 'hips' and P.get('drop'): n['translation'][1] -= P['drop']
        for c in n.get('children', []): go(c, W)
    for r in g.j['scenes'][0]['nodes']: go(r, np.eye(3))
    J = json.dumps(g.j).encode(); J += b' ' * (-len(J) % 4); B = g.b; open(out, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(J) + len(B)) + struct.pack('<I4s', len(J), b'JSON') + J + struct.pack('<I4s', len(B), b'BIN\0') + B)


if __name__ == '__main__':
    a = sys.argv[1:]
    if a and a[0] == '--pose': pose(a[1], a[2], a[3], a[4] if len(a) > 4 else None); sys.exit()
    names = a or [*HERO, *NPC, 'gear']; ref = rest_axes(Glb(f'{OUT}/kael.glb')); ok = True
    for n in names:
        if not os.path.exists(f'{OUT}/{n}.glb'): print(f'FAIL {n:9s} file missing'); ok = False; continue
        ok &= check_gear() if n == 'gear' else check_char(n, ref)
    sys.exit(0 if ok else 1)
