"""Builds public/assets/anim/human.bin.   python build.py [out] [name filter]"""
import importlib, os, sys
from pack import write
from skel import ROOT

MODS = ['loco', 'moves_kael', 'moves_nyra', 'moves_bram', 'moves_elara', 'moves_shared', 'moves_climb', 'moves_warband']

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else ROOT + '/public/assets/anim/human.bin'; mods = sys.argv[2].split(',') if len(sys.argv) > 2 else MODS
    clips = []
    for m in mods: clips += importlib.import_module(m).build()
    os.makedirs(os.path.dirname(out), exist_ok=True); write(out, clips)
