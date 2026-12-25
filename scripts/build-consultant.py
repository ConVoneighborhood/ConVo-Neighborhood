"""Hire a Business Consultant: the man with the magnifying glass, full body, as a looping Lottie.
Run: python3 scripts/build-consultant.py  ->  public/lottie/consultant-man.json"""
import base64, json, math
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
IMG = ROOT / 'public/images/characters/magnifier-man.webp'  # 328 x 640
W, H, OP = 900, 600, 240
EO = {'i': {'x': [0.6], 'y': [1]}, 'o': {'x': [0.4], 'y': [0]}}
rgb = lambda h: [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1]
S = lambda v: {'a': 0, 'k': v}


def K(*pts):
    return {'a': 1, 'k': [{'t': t, 's': v if isinstance(v, list) else [v], **(EO if i < len(pts) - 1 else {})} for i, (t, v) in enumerate(pts)]}


def layer(nm, ty, x, y, **t):
    ks = {'o': t.get('o', S(100)), 'r': t.get('r', S(0)), 'p': t.get('p', S([x, y, 0])), 'a': S(t.get('a', [0, 0]) + [0]), 's': t.get('s', S([100, 100, 100]))}
    return {'ddd': 0, 'nm': nm, 'ty': ty, 'sr': 1, 'ks': ks, 'ao': 0, 'ip': 0, 'op': OP, 'st': 0, 'bm': 0}


def shape(nm, items, x, y, **t):
    groups = [{'ty': 'gr', 'nm': nm, 'it': g + [{'ty': 'tr', 'p': S([0, 0]), 'a': S([0, 0]), 's': S([100, 100]), 'r': S(0), 'o': S(100)}]} for g in items]
    return {**layer(nm, 4, x, y, **t), 'shapes': groups}


rect = lambda w, h, r=0, x=0, y=0: {'ty': 'rc', 'd': 1, 's': S([w, h]), 'p': S([x, y]), 'r': S(r)}
ell = lambda w, h, x=0, y=0: {'ty': 'el', 'd': 1, 's': S([w, h]), 'p': S([x, y])}
fill = lambda c, o=100: {'ty': 'fl', 'c': S(rgb(c)), 'o': S(o), 'r': 1}
line = lambda c, w: {'ty': 'st', 'c': S(rgb(c)), 'o': S(100), 'w': S(w), 'lc': 2, 'lj': 2}
path = lambda v, closed=False: {'ty': 'sh', 'ks': S({'c': closed, 'v': v, 'i': [[0, 0]] * len(v), 'o': [[0, 0]] * len(v)})}


def star(nm, x, y, size, t0):
    v = [[math.cos(a * math.pi / 4 - math.pi / 2) * (size if a % 2 == 0 else size * .22), math.sin(a * math.pi / 4 - math.pi / 2) * (size if a % 2 == 0 else size * .22)] for a in range(8)]
    z = [0, 0, 100]
    return shape(nm, [[path(v, True), fill('#ffffff')]], x, y, s=K((0, z), (t0, z), (t0 + 12, [100, 100, 100]), (t0 + 26, z), (OP, z)), r=K((0, 0), (t0, 0), (t0 + 26, 60), (OP, 60)))


def card(nm, x, y, color, art, t0, tail):
    up = {'p': K((0, [x, y, 0]), (60 + t0, [x, y - 12, 0]), (120, [x, y, 0]), (180 + t0, [x, y - 12, 0]), (OP, [x, y, 0]))}
    pop = [100, 100, 100]
    return shape(nm, art + [[rect(150, 112, 26), path([[tail * 20, 50], [tail * 62, 50], [tail * 64, 84]], True), fill(color)]], x, y, r=K((0, -2), (120, 3), (OP, -2)), **up)


chart = [[rect(18, 28, 4, -34, 18), fill('#ffffff')], [rect(18, 46, 4, -8, 9), fill('#ffffff')], [rect(18, 66, 4, 18, -1), fill('#f6d58a')], [path([[-44, -4], [-12, -22], [36, -38]]), line('#2f2219', 5)]]
check = [[path([[-52, -20], [-45, -12], [-32, -28]]), line('#5aa861', 7)], [path([[-14, -20], [50, -20]]), line('#2f2219', 7)], [path([[-52, 16], [-45, 24], [-32, 8]]), line('#5aa861', 7)], [path([[-14, 16], [34, 16]]), line('#2f2219', 7)]]
k = 550 / 640
foot = [40, 636]
fx, fy = 450 - 164 * k + foot[0] * k, 26 + foot[1] * k
man = {**layer('man', 2, fx, fy, a=foot, s=S([k * 100, k * 100, 100]), r=K((0, -1.6), (60, 1.8), (120, -1.6), (180, 1.8), (OP, -1.6))), 'refId': 'man'}
glass = (450 - 164 * k + 126 * k, 26 + 90 * k)
bg = {'ty': 'gf', 'nm': 'bg', 'o': S(100), 'r': 1, 't': 2, 's': S([0, 40]), 'e': S([520, 40]), 'g': {'p': 2, 'k': S([0, 1, .965, .91, 1, .965, .87, .77])}, 'h': S(0), 'a': S(0)}
layers = [
    star('glint', glass[0] + 34, glass[1] - 34, 30, 30), star('glint2', glass[0] - 26, glass[1] + 22, 20, 150),
    man,
    shape('shadow', [[ell(330, 26), fill('#b98a5a', 38)]], 440, 576),
    card('chart', 690, 190, '#ec6d36', chart, 0, -1), card('list', 214, 330, '#ffffff', check, 8, 1),
    shape('backdrop', [[rect(W + 4, H + 4), bg]], W / 2, H / 2),
]
for i, l in enumerate(layers):
    l['ind'] = i + 1
out = {'v': '5.12.2', 'fr': 30, 'ip': 0, 'op': OP, 'w': W, 'h': H, 'nm': 'consultant-man', 'ddd': 0, 'markers': [], 'layers': layers,
       'assets': [{'id': 'man', 'w': 328, 'h': 640, 'u': '', 'e': 1, 'p': 'data:image/webp;base64,' + base64.b64encode(IMG.read_bytes()).decode()}]}
dest = ROOT / 'public/lottie/consultant-man.json'
dest.write_text(json.dumps(out, separators=(',', ':')))
print(dest.stat().st_size)
