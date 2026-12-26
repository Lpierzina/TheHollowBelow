"""Quick numpy-lit contact sheet of texture sets (2x2 tiles, raking light).  python texsheet.py DIR OUT.png name ..."""
import sys
import numpy as np
from PIL import Image, ImageDraw
d, out, names = sys.argv[1], sys.argv[2], sys.argv[3:]
S = 620
rows = []
for n in names:
    im = lambda s: np.asarray(Image.open(f'{d}/{n}_{s}.webp').convert('RGB'), float) / 255
    a, nr, o = im('albedo'), im('nrm') * 2 - 1, im('orm')
    L = np.array([-.62, .55, .56]); L /= np.linalg.norm(L)
    H = L + [0, 0, 1]; H /= np.linalg.norm(H)
    nr /= np.linalg.norm(nr, axis=-1, keepdims=True)
    dif = np.clip((nr * L).sum(-1), 0, 1)[..., None]
    g = o[..., 1:2] ** 2
    spec = np.clip((nr * H).sum(-1), 0, 1)[..., None] ** (2 / (g * g + 1e-3)) / (g * g * 4 + .02) * .04 * (1 + 12 * o[..., 2:3]) * dif
    lin = a ** 2.2 * (1 - .8 * o[..., 2:3])
    lit = lin * (dif * np.array([1.9, 1.6, 1.25]) + o[..., :1] * np.array([.28, .36, .42])) + spec * np.clip(a, .3, 1)
    lit = np.clip(lit, 0, 1) ** (1 / 2.2)
    T = lambda x: (np.tile(x, (2, 2, 1)) * 255).astype(np.uint8)
    cells = [Image.fromarray(T(lit)).resize((S, S), 3), Image.fromarray((lit * 255).astype(np.uint8)[:S, :S]), Image.fromarray((a * 255).astype(np.uint8)).resize((S // 2, S // 2), 3)]
    row = Image.new('RGB', (S * 2 + S // 2, S))
    row.paste(cells[0], (0, 0)); row.paste(cells[1], (S, 0)); row.paste(cells[2], (2 * S, 0))
    row.paste(Image.fromarray(((nr * .5 + .5) * 255).astype(np.uint8)).resize((S // 2, S // 2), 3), (2 * S, S // 2))
    ImageDraw.Draw(row).text((6, 6), n, fill=(255, 255, 0))
    rows.append(row)
sheet = Image.new('RGB', (rows[0].width, S * len(rows)))
for i, r in enumerate(rows): sheet.paste(r, (0, i * S))
sheet.save(out)
