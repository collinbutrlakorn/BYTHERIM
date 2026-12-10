#!/usr/bin/env python3
"""Pull each school's two main colors out of its logo (schoollogos/*.png)
into data/school-colors.json: {"michiganstate": ["#18453b", "#e9e9e9"], ...}.
Run it again after adding logos. The graphics page reads the file for the
accent choices on player cards."""
import colorsys, glob, json, os
from PIL import Image

def main_colors(path):
    im = Image.open(path).convert('RGBA')
    im.thumbnail((96, 96))
    buckets = {}
    for r, g, b, a in im.get_flattened_data() if hasattr(im, 'get_flattened_data') else im.getdata():
        if a < 200: continue
        k = (r >> 4, g >> 4, b >> 4)
        e = buckets.setdefault(k, [0, 0, 0, 0])
        e[0] += r; e[1] += g; e[2] += b; e[3] += 1
    cols = []
    for n in buckets.values():
        c = tuple(round(v / n[3]) for v in n[:3]); cnt = n[3]
        h, l, s = colorsys.rgb_to_hls(*[x / 255 for x in c])
        cols.append((c, cnt, h, l, s))
    def dist(a, b): return sum((x - y) ** 2 for x, y in zip(a, b)) ** 0.5
    chroma = sorted([c for c in cols if c[4] > 0.28 and 0.1 < c[3] < 0.88], key=lambda c: -c[1])
    picked = []
    def hue_gap(a, b): d = abs(a[2] - b[2]); return min(d, 1 - d)
    for c in chroma:
        # A second color counts only if it is a different hue (not a tint of the first).
        if all(dist(c[0], p[0]) > 70 and hue_gap(c, p) > 0.07 for p in picked): picked.append(c)
        if len(picked) == 2: break
    if not picked:  # a black / white / gray logo
        neutral = sorted(cols, key=lambda c: -c[1])
        picked = [c for c in neutral if c[3] < 0.85][:1] or neutral[:1]
    return ['#%02x%02x%02x' % c[0] for c in picked]

out = {}
for f in sorted(glob.glob('schoollogos/*.png')):
    try: out[os.path.basename(f)[:-4]] = main_colors(f)
    except Exception as e: print('skip', f, e)
json.dump(out, open('data/school-colors.json', 'w'), separators=(',', ':'), sort_keys=True)
print(len(out), 'schools')
