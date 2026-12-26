"""Clip container and binary writer for public/assets/anim/human.bin (reader: src/render/anim/human_clips.ts)."""
import json, struct
import numpy as np
import quat as Q
from skel import BONES, NB, Skel

CHANNELS = ['contactL', 'contactR', 'thumbL', 'indexL', 'gripL', 'thumbR', 'indexR', 'gripR', 'twoHand', 'handDist', 'look', 'lockFeet']
DEF = dict(contactL=0, contactR=0, thumbL=.35, indexL=.3, gripL=.35, thumbR=.35, indexR=.3, gripR=.35, twoHand=0, handDist=0, look=1, lockFeet=0)
FPS = 30; LEG = Skel().leg


class Clip:
    """q (n, NB, 4) local deltas, h (n, 3) hips offset in metres of the reference skeleton, ch: dict of scalar tracks."""
    def __init__(s, name, q, h, loop=False, marks=None, v=(0, 0), ch=None, fps=FPS):
        s.name, s.q, s.h, s.loop, s.fps = name, Q.norm(q), np.asarray(h, float), loop, fps; n = len(q); s.v = np.asarray(v, float)
        s.marks = marks if marks is not None else [0, (n if loop else n - 1) / fps]
        s.ch = {k: np.broadcast_to(np.asarray((ch or {}).get(k, DEF[k]), float), (n,)).copy() for k in CHANNELS}


def write(path, clips):
    blob = b''; meta = []
    for c in clips:
        q = np.where(c.q[..., 3:] < 0, -c.q, c.q); a = np.round(q[..., :3] * 32767).astype('<i2').tobytes() + np.round(np.clip(c.h / LEG, -1.99, 1.99) * 16384).astype('<i2').tobytes()
        t = np.stack([(c.ch[k] * 100 + 128) if k == 'handDist' else c.ch[k] * (200 if k[:5] in ('thumb', 'index') or k in ('gripL', 'gripR') else 255) for k in CHANNELS], 1)
        a += np.clip(np.round(t), 0, 255).astype('u1').tobytes(); a += b'\0' * (-len(a) % 4)
        meta.append(dict(name=c.name, n=len(q), fps=c.fps, loop=bool(c.loop), marks=[round(float(m), 4) for m in c.marks], v=[round(float(x) / LEG, 4) for x in c.v], off=len(blob))); blob += a
    j = json.dumps(dict(leg=round(LEG, 5), bones=BONES, channels=CHANNELS, clips=meta), separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x4e414248, 1, len(j)) + j + blob)
    n = 12 + len(j) + len(blob); print(f'{path}: {len(clips)} clips, {sum(len(c.q) for c in clips) / FPS:.1f} s, {n / 1024:.0f} KB')
