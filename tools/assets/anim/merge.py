"""Puts the clips of some modules into the finished library without rebuilding the rest (the walk cycles need the motion capture sources,
which are not kept in the repository).   python merge.py moves_climb [clip to drop ...]"""
import importlib, json, struct, sys, tempfile
from pack import write
from skel import ROOT


def read(path):
    b = open(path, 'rb').read(); _, _, n = struct.unpack('<III', b[:12]); j = json.loads(b[12:12 + n]); blob = b[12 + n:]; off = [c['off'] for c in j['clips']] + [len(blob)]
    return j, {c['name']: (c, blob[off[i]:off[i + 1]]) for i, c in enumerate(j['clips'])}


if __name__ == '__main__':
    path = ROOT + '/public/assets/anim/human.bin'; clips = []
    for m in sys.argv[1].split(','): clips += importlib.import_module(m).build()
    with tempfile.NamedTemporaryFile(suffix='.bin') as t: write(t.name, clips); _, new = read(t.name)
    j, old = read(path); drop = set(sys.argv[2:]); old = {k: v for k, v in old.items() if k not in drop} | new; blob = b''; meta = []
    for c, d in old.values(): meta.append({**c, 'off': len(blob)}); blob += d
    j['clips'] = meta; h = json.dumps(j, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x4e414248, 1, len(h)) + h + blob); print(f'{path}: {len(meta)} clips, {(12 + len(h) + len(blob)) / 1024:.0f} KB')
