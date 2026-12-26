"""python build.py fen|onyx|bristle|rune [--draft]  -> public/assets/chars/<name>.glb"""
import importlib
import sys
import bpy  # noqa: F401  (imported first: bundles its own libraries)

if __name__ == '__main__':
    draft = '--draft' in sys.argv
    out = next((a[6:] for a in sys.argv if a.startswith('--out=')), None)
    for name in [a for a in sys.argv[1:] if not a.startswith('-')]:
        mod = importlib.import_module(name)
        mod.build(draft, out)
