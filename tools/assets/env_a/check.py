"""Validate the built kits.  python check.py   (reads public/assets/props and props.json next to this file)"""
import json, os, struct, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '../../..'))
SETS = 'wood_aged wood_planks iron_worn canvas roof_shingle plaster straw rope leaf bark dirt_path gravel grass cobble'.split()
LIBRARY = set(SETS) | set('rock masonry stone_carved moss crystal shroom_cap shroom_stem glow bronze glyph water_plain rock_cave rock_cliff paving'.split())
WANT = dict(
    detail='wall_pegs wall_tools wall_shelf wall_lagging ceiling_tackle ceiling_ropes drop_rope drop_rod candles lamp_crate bunk table_meal desk_ledger water_butt bottle_crate tarp_pile grindstone ore_washer scatter_papers pilaster frieze shrine_niche urn_tall urn_squat urn_shards urn_group tablet_shelf bench_stone lantern_ancient banner_ancient offerings wall_chains gauge_board fallen_bricks vein_crystal vein_crystal_b vein_ore glow_strings wall_growth wall_growth_b nest clothes_line market_stall chopping_block',
    mine='timber_frame_a timber_frame_b timber_frame_broken timber_frame_large timber_post timber_beam plank_walkway plank_walkway_broken trestle rail_straight rail_end minecart minecart_full hanging_lamp wall_lamp crate_a crate_b crate_broken barrel barrel_broken sack_pile tool_rack pickaxe shovel rope_coil bucket shelf workbench ore_pile plank_pile barricade mine_gate portcullis drawbridge winch lever counterweight lift_platform lift_headframe lift_rail climb_timbers vent_frame crawl_frame waylight ladder sign_board wheelbarrow claw_marks',
    camp='tent_a tent_torn bedroll bedroll_bloody_none campfire cookpot journal backpack miner_helmet lantern_broken bandage_box camp_table map_crate stool survivor_door vault_chest fire_basket orc_banner',
    village='house_a house_b house_c lodge smithy shop elder_house quarters mine_portal well fence_wood stone_wall lamp_post notice_board hand_cart hay_pile firewood banner rest_shelter pine_a pine_b pine_small bush grass_tuft fern steps_stone bench trough')
KIDS = dict(mine_gate='mine_gate_door', portcullis='portcullis_grate', winch='winch_wheel', lever='lever_handle', lift_headframe='lift_sheave', survivor_door='survivor_door_leaf survivor_door_barricade')
CLEAR = dict(timber_frame_a=(3.6, 3.2), timber_frame_b=(3.6, 3.2), timber_frame_large=(6, 5), mine_gate=(3.4, 3), portcullis=(3.4, 3), vent_frame=(.7, .6), crawl_frame=(1.1, .9), survivor_door=(1.8, 2.2), mine_portal=(5, 4.5))
CT = {5121: ('<u1', 1), 5123: ('<u2', 2), 5125: ('<u4', 4), 5126: ('<f4', 4)}
bad = []


def fail(*a):
    bad.append(' '.join(map(str, a)))


def load(path):
    d = open(path, 'rb').read()
    n = struct.unpack('<I', d[12:16])[0]
    J, B = json.loads(d[20:20 + n]), d[28 + n:]

    def acc(i):
        a = J['accessors'][i]
        k = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)[a['type']]
        x = np.frombuffer(B, CT[a['componentType']][0], a['count'] * k, J['bufferViews'][a['bufferView']]['byteOffset'])
        return x.reshape(-1, k) if k > 1 else x
    return J, acc


def clipped(tri, lo, hi):
    """Does the triangle still have area after clipping to the box?"""
    poly = [p for p in tri]
    for ax in range(3):
        for s, lim in ((1, lo[ax]), (-1, -hi[ax])):
            out = []
            for a, b in zip(poly, poly[1:] + poly[:1]):
                da, db = s * a[ax] - lim, s * b[ax] - lim
                if da >= 0:
                    out.append(a)
                if da * db < 0:
                    out.append(a + (b - a) * da / (da - db))
            poly = out
            if not poly:
                return False
    return len(poly) > 2


info = json.load(open(os.path.join(HERE, 'props.json')))['props']
total = 0
for kit, names in WANT.items():
    path = f'{ROOT}/public/assets/props/{kit}.glb'
    total += os.path.getsize(path)
    J, acc = load(path)
    top = {J['nodes'][i]['name']: J['nodes'][i] for i in J['scenes'][0]['nodes']}
    for m in J['materials']:
        if m['name'] not in LIBRARY:
            fail(kit, 'unknown material', m['name'])
    for n in set(names.split()) ^ set(top):
        fail(kit, 'node set differs:', n)
    for name, node in top.items():
        if set(node) & {'translation', 'rotation', 'scale', 'matrix'}:
            fail(name, 'top node is transformed')
        kids = [J['nodes'][i] for i in node.get('children', [])]
        if name in KIDS and sorted(k['name'] for k in kids) != sorted(KIDS[name].split()):
            fail(name, 'children', [k['name'] for k in kids])
        P, T, flip, tn = [], [], 0, 0
        o = 0
        for nd in [node] + kids:
            for p in J['meshes'][nd['mesh']]['primitives'] if 'mesh' in nd else []:
                v, n, uv, c, t = acc(p['attributes']['POSITION']), acc(p['attributes']['NORMAL']), acc(p['attributes']['TEXCOORD_0']), acc(p['attributes']['COLOR_0']), acc(p['indices']).reshape(-1, 3).astype(int)
                if not (np.isfinite(v).all() and np.isfinite(n).all() and np.isfinite(uv).all()):
                    fail(name, 'non-finite data')
                if abs(np.linalg.norm(n, axis=1) - 1).max() > .02:
                    fail(name, 'normals not unit', J['materials'][p['material']]['name'])
                if t.max() >= len(v):
                    fail(name, 'index out of range')
                f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
                mat = J['materials'][p['material']]['name']
                if mat not in ('leaf', 'grass'):         # foliage backs share the front normals on purpose
                    flip += ((f * n[t].sum(1)).sum(1) < -.2 * 3 * np.linalg.norm(f, axis=1)).sum()
                    tn += len(t)
                if nd is node or name not in KIDS:
                    P.append(v + np.array(nd.get('translation', [0, 0, 0])))
                    T.append(t + o)
                    o += len(v)
        if tn and flip / tn > .01:
            fail(name, f'{flip}/{tn} triangles wound against their normals')
        P, T = np.concatenate(P), np.concatenate(T)
        if name in CLEAR:
            W, H = CLEAR[name]
            y0 = info[name]['opening']['c'][1] - info[name]['opening']['h'][1] if 'opening' in info[name] else 0
            lo, hi = np.array([-W / 2 + .01, y0 + .06, -9]), np.array([W / 2 - .01, y0 + H - .01, 9])
            hits = [t for t in T if clipped(P[t], lo, hi)]
            if name.startswith('timber_frame'):          # the knee braces may cut the top corners
                hits = [t for t in hits if clipped(P[t], lo, hi * [1, 0, 1] + [0, y0 + H - .48, 0]) or clipped(P[t], lo + [.45, 0, 0], hi - [.45, 0, 0])]
            if hits:
                q = P[np.unique(hits)]
                fail(name, f'{len(hits)} triangles inside the clear opening, near', np.round(np.abs(q[:, 0]).min(), 2), 'x;', q[:, 1].min().round(2), 'to', q[:, 1].max().round(2), 'y')
            for c in info[name]['colliders']:
                if all(abs(c['c'][k] - (0, y0 + H / 2)[k]) < c['h'][k] + (W, H)[k] / 2 - .02 for k in (0, 1)) and c['c'][1] + c['h'][1] > y0 + .15:
                    fail(name, 'collider blocks the opening', c)
        lo, hi = np.array(info[name]['aabb']['min']), np.array(info[name]['aabb']['max'])
        for c in info[name]['colliders']:
            if c.get('yaw'):
                continue
            a, b = np.array(c['c']) - c['h'], np.array(c['c']) + c['h']
            if (a < lo - .30).any() or (b > hi + .30).any():
                fail(name, 'collider sticks out of the mesh', c)
from PIL import Image
for s in SETS:
    for k in ('albedo', 'nrm', 'orm'):
        im = Image.open(f'{ROOT}/public/assets/tex/{s}_{k}.webp').convert('RGB')
        if im.size != (1024, 1024):
            fail(s, k, im.size)
        a = np.asarray(im).astype(float)
        for ax in (0, 1):
            seam = np.abs(a.take(0, ax) - a.take(-1, ax)).mean()
            inner = np.abs(np.diff(a, axis=ax)).mean((1 - ax, 2)).max() if ax == 0 else np.abs(np.diff(a, axis=1)).mean((0, 2)).max()
            if seam > inner * 1.25 + 3:                    # lossy WebP is a little noisier at the border
                fail(s, k, f'visible seam on axis {ax}: {seam:.1f} vs {inner:.1f}')
print(f'{sum(len(v.split()) for v in WANT.values())} props, {total / 1e6:.2f} MB')
print('\n'.join(bad) or 'all checks passed')
sys.exit(bool(bad))
