"""Builds the CVN back-office Lottie animations into public/lottie/.

Run: python3 design/lottie/build_lotties.py
Brand: gold coin, orange and rust groove stripes, espresso frames, cream screens.
"""
import json, math, os

FR = 30
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'lottie')

def hx(h, a=1):
    h = h.lstrip('#')
    return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)] + [a]

GOLD, GOLD_LT, GOLD_DK = hx('#e9b949'), hx('#f6d58a'), hx('#a87508')
ORANGE, HEADER, RUST = hx('#ed7e39'), hx('#ec6d36'), hx('#b5461a')
ESP, BROWN, CREAM, PAPER, WHITE = hx('#2f2219'), hx('#715540'), hx('#fff4ec'), hx('#fbe3cf'), hx('#ffffff')

def st(v): return {'a': 0, 'k': v}
def kf(frames, ease=(0.45, 0.55)):
    """frames: list of (t, value). value may be a number or list."""
    out = []
    for i, (t, v) in enumerate(frames):
        s = v if isinstance(v, list) else [v]
        k = {'t': t, 's': s}
        if i < len(frames) - 1:
            n = len(s)
            k['i'] = {'x': [ease[1]] * n, 'y': [1] * n}
            k['o'] = {'x': [ease[0]] * n, 'y': [0] * n}
        out.append(k)
    return {'a': 1, 'k': out}

def tr(p=(0, 0), a=(0, 0), s=(100, 100), r=0, o=100):
    return {'ty': 'tr', 'p': p if isinstance(p, dict) else st(list(p)), 'a': st(list(a)),
            's': s if isinstance(s, dict) else st(list(s)), 'r': r if isinstance(r, dict) else st(r),
            'o': o if isinstance(o, dict) else st(o), 'sk': st(0), 'sa': st(0), 'nm': 'Transform'}

def rect(w, h, r=0, p=(0, 0)):
    return {'ty': 'rc', 'd': 1, 's': w if isinstance(w, dict) else st([w, h]), 'p': st(list(p)), 'r': st(r), 'nm': 'Rect'}
def ell(w, h=None, p=(0, 0)):
    return {'ty': 'el', 'd': 1, 's': w if isinstance(w, dict) else st([w, h if h is not None else w]), 'p': st(list(p)), 'nm': 'Ellipse'}
def path(pts, closed=False):
    n = len(pts)
    return {'ty': 'sh', 'd': 1, 'nm': 'Path', 'ks': st({'i': [[0, 0]] * n, 'o': [[0, 0]] * n, 'v': [list(p) for p in pts], 'c': closed})}
def fill(c, o=100): return {'ty': 'fl', 'c': st(c), 'o': o if isinstance(o, dict) else st(o), 'r': 1, 'nm': 'Fill'}
def stroke(c, w, o=100): return {'ty': 'st', 'c': st(c), 'o': o if isinstance(o, dict) else st(o), 'w': st(w), 'lc': 2, 'lj': 2, 'ml': 4, 'nm': 'Stroke'}
def trim(e): return {'ty': 'tm', 's': st(0), 'e': e, 'o': st(0), 'm': 1, 'nm': 'Trim'}
def group(items, t=None, nm='Group'):
    return {'ty': 'gr', 'nm': nm, 'it': items + [t or tr()]}

def layer(ind, nm, shapes, op, p=(0, 0), a=(0, 0), s=(100, 100), r=0, o=100, ip=0, parent=None):
    def prop(v, dim3=False):
        if isinstance(v, dict): return v
        if isinstance(v, (list, tuple)): return st(list(v) + ([0] if dim3 and len(v) == 2 else []) + ([100] if False else []))
        return st(v)
    L = {'ddd': 0, 'ind': ind, 'ty': 4, 'nm': nm, 'sr': 1,
         'ks': {'o': prop(o), 'r': prop(r), 'p': prop(p, True), 'a': prop(a, True),
                's': s if isinstance(s, dict) else st(list(s) + [100])},
         'ao': 0, 'shapes': shapes, 'ip': ip, 'op': op, 'st': 0, 'bm': 0}
    if parent: L['parent'] = parent
    return L

def doc(nm, w, h, op, layers, markers=None):
    d = {'v': '5.7.4', 'fr': FR, 'ip': 0, 'op': op, 'w': w, 'h': h, 'nm': nm, 'ddd': 0, 'assets': [], 'layers': layers}
    if markers: d['markers'] = markers
    return d

def coin(size, keyhole=False, handshake=True):
    """The CVN gold coin: layered rims, a groove ring of studs and a center mark."""
    items = []
    studs = []
    for i in range(16):
        ang = i * math.tau / 16
        r = size * 0.39
        studs.append(group([ell(size * 0.05), fill(GOLD_LT)], tr(p=(r * math.cos(ang), r * math.sin(ang)))))
    items.append(group([ell(size), fill(GOLD_DK)], nm='Rim'))
    items.append(group([ell(size * 0.9), fill(GOLD)], nm='Face'))
    items += studs
    items.append(group([ell(size * 0.66), fill(GOLD_DK)], nm='Inner rim'))
    items.append(group([ell(size * 0.6), fill(GOLD_LT)], nm='Inner face'))
    if keyhole:
        items.append(group([ell(size * 0.16, p=(0, -size * 0.05)), fill(ESP)], nm='Keyhole top'))
        items.append(group([path([(-size * .05, -size * .02), (size * .05, -size * .02), (size * .08, size * .16), (-size * .08, size * .16)], True), fill(ESP)], nm='Keyhole slot'))
    elif handshake:
        # Two hands meeting: simple clasped shapes.
        items.append(group([rect(size * .26, size * .12, size * .06, (-size * .1, 0)), fill(HEADER)], tr(r=-18), nm='Hand L'))
        items.append(group([rect(size * .26, size * .12, size * .06, (size * .1, 0)), fill(RUST)], tr(r=18), nm='Hand R'))
        items.append(group([ell(size * .1), fill(GOLD_DK)], nm='Clasp'))
    items.append(group([ell(size * 0.22, size * 0.1, (-size * 0.18, -size * 0.28)), fill(WHITE, 55)], tr(r=-30), nm='Shine'))
    return items[::-1]  # Lottie draws the first shape on top

def rays(n, r_in, r_out, colors, width):
    gs = []
    for i in range(n):
        ang = i * math.tau / n
        c = colors[i % len(colors)]
        gs.append(group([path([(r_in * math.cos(ang), r_in * math.sin(ang)), (r_out * math.cos(ang), r_out * math.sin(ang))]), stroke(c, width)]))
    return gs

# ---------- 1. Workstation: dual screens with a groove equalizer and the coin on the stand ----------
def workstation():
    W, H, OP = 480, 360, 120
    L = []
    # Sunburst rays behind, slow spin
    L.append(layer(1, 'Rays', rays(18, 70, 175, [GOLD_LT, PAPER], 14), OP, p=(240, 190), r=kf([(0, 0), (OP, 40)], (0, 1)), o=60))
    def screen(ind, x, delay):
        shapes = [group([rect(190, 128, 14), fill(ESP)], nm='Frame'),
                  group([rect(174, 112, 8), fill(CREAM)], nm='Glass')]
        bars = []
        cols = [GOLD, HEADER, RUST, GOLD, ORANGE, RUST, GOLD]
        for i, c in enumerate(cols):
            bx = -66 + i * 22
            hmax = 30 + (i * 13) % 50
            sk = kf([(delay + j * 15 + i * 2, [100, v]) for j, v in enumerate([20, 100, 45, 90, 30, 100, 55, 85, 20])])
            bars.append(group([rect(14, hmax, 4, (0, -hmax / 2)), fill(c)], tr(p=(bx, 46), s=sk), nm=f'Bar {i}'))
        stripe = group([rect(174, 10, 0, (0, -51)), fill(HEADER)], nm='Groove top')
        stripe2 = group([rect(174, 5, 0, (0, -43)), fill(GOLD)], nm='Groove top 2')
        return layer(ind, f'Screen {ind}', bars + [stripe2, stripe] + shapes, OP, p=(x, 150),
                     s=kf([(delay, [0, 0]), (delay + 12, [104, 104]), (delay + 18, [100, 100])], (0.3, 0.7)) if False else
                     {'a': 1, 'k': [{'t': delay, 's': [0, 0, 100], 'i': {'x': [.3, .3, .3], 'y': [1, 1, 1]}, 'o': {'x': [.6, .6, .6], 'y': [0, 0, 0]}},
                                     {'t': delay + 12, 's': [104, 104, 100], 'i': {'x': [.3, .3, .3], 'y': [1, 1, 1]}, 'o': {'x': [.6, .6, .6], 'y': [0, 0, 0]}},
                                     {'t': delay + 18, 's': [100, 100, 100]}]})
    L.append(screen(2, 132, 0))
    L.append(screen(3, 348, 6))
    # Desk + stands
    desk = [group([rect(420, 6, 3, (240, 260)), fill(HEADER)]), group([rect(420, 22, 11, (240, 268)), fill(ESP)]),
            group([rect(40, 46, 4, (132, 238)), fill(BROWN)]), group([rect(40, 46, 4, (348, 238)), fill(BROWN)])]
    L.append(layer(4, 'Desk', desk, OP))
    # Coin bouncing on the desk between the screens
    bounce = kf([(0, [240, 236, 0]), (15, [240, 206, 0]), (30, [240, 236, 0]), (45, [240, 214, 0]), (60, [240, 236, 0]),
                 (75, [240, 206, 0]), (90, [240, 236, 0]), (105, [240, 214, 0]), (120, [240, 236, 0])])
    L.append(layer(5, 'Coin', coin(64), OP, p=bounce, r=kf([(0, 0), (OP, 360)], (0, 1))))
    # Sparkles
    sp = []
    for i, (x, y, d) in enumerate([(60, 60, 0), (420, 70, 20), (240, 40, 40), (40, 230, 60), (440, 220, 80)]):
        o = kf([(d, 0), (d + 10, 100), (d + 25, 0)])
        sp.append(layer(6 + i, f'Spark {i}', [group([path([(0, -10), (0, 10)]), path([(-10, 0), (10, 0)]), stroke(GOLD, 4)], tr(o=o))], OP, p=(x, y), r=45 * (i % 2)))
    return doc('CVN Workstation', W, H, OP, sp + L[::-1])

# ---------- 2. Vault cover: coin with keyhole idles, then bursts away on click ----------
# Frames 0-60 idle loop, 60-100 unlock burst (coin spins, grows and fades, rings expand).
def vault():
    W, H, OP = 320, 200, 100
    L = []
    shimmer = kf([(0, 0), (30, 6), (60, 0)])
    L.append(layer(1, 'Coin', coin(120, keyhole=True), OP, p=(160, 100),
                   r={'a': 1, 'k': [{'t': 0, 's': [-6], 'i': {'x': [.5], 'y': [1]}, 'o': {'x': [.5], 'y': [0]}},
                                    {'t': 30, 's': [6], 'i': {'x': [.5], 'y': [1]}, 'o': {'x': [.5], 'y': [0]}},
                                    {'t': 60, 's': [-6], 'i': {'x': [.6], 'y': [1]}, 'o': {'x': [.4], 'y': [0]}},
                                    {'t': 100, 's': [360]}]},
                   s={'a': 1, 'k': [{'t': 0, 's': [100, 100, 100], 'i': {'x': [.5] * 3, 'y': [1] * 3}, 'o': {'x': [.5] * 3, 'y': [0] * 3}},
                                    {'t': 30, 's': [104, 104, 100], 'i': {'x': [.5] * 3, 'y': [1] * 3}, 'o': {'x': [.5] * 3, 'y': [0] * 3}},
                                    {'t': 60, 's': [100, 100, 100], 'i': {'x': [.3] * 3, 'y': [1] * 3}, 'o': {'x': [.7] * 3, 'y': [0] * 3}},
                                    {'t': 100, 's': [190, 190, 100]}]},
                   o=kf([(0, 100), (70, 100), (100, 0)])))
    # Burst rings (only after 60)
    for i, c in enumerate([GOLD, HEADER, RUST]):
        d = 62 + i * 6
        L.append(layer(2 + i, f'Ring {i}', [group([ell(100), stroke(c, 8)])], OP, p=(160, 100), ip=60,
                       s={'a': 1, 'k': [{'t': d, 's': [20, 20, 100], 'i': {'x': [.2] * 3, 'y': [1] * 3}, 'o': {'x': [.6] * 3, 'y': [0] * 3}}, {'t': d + 30, 's': [330, 330, 100]}]},
                       o=kf([(d, 100), (d + 30, 0)])))
    # Groove stripes on the cover background, sliding apart on unlock
    stripes = []
    for i, c in enumerate([GOLD, HEADER, RUST, HEADER, GOLD]):
        stripes.append(group([rect(360, 16, 0, (0, -64 + i * 32)), fill(c)]))
    L.append(layer(6, 'Stripes L', stripes, OP, p=kf([(60, [160, 100, 0]), (95, [-200, 100, 0])], (.6, .2)), o=kf([(0, 35), (60, 35), (90, 0)])))
    # Sparkles idle
    for i, (x, y, d) in enumerate([(52, 40, 0), (270, 52, 20), (60, 160, 40), (262, 158, 10)]):
        L.append(layer(7 + i, f'Spark {i}', [group([path([(0, -8), (0, 8)]), path([(-8, 0), (8, 0)]), stroke(GOLD_LT, 3)], tr(o=kf([(d, 0), (d + 10, 100), (d + 20, 0)])))], OP, p=(x, y), ip=0))
    # back to front: lottie draws layer 0 on top
    order = [L[0], L[1], L[2], L[3]] + L[5:] + [L[4]]
    return doc('CVN Vault', W, H, OP, order, markers=[{'tm': 0, 'cm': 'idle', 'dr': 60}, {'tm': 60, 'cm': 'unlock', 'dr': 40}])

# ---------- 3. Checklist done: gold badge pops, check draws, groove confetti ----------
def check():
    W, H, OP = 120, 120, 45
    L = []
    pop = {'a': 1, 'k': [{'t': 0, 's': [0, 0, 100], 'i': {'x': [.3] * 3, 'y': [1] * 3}, 'o': {'x': [.6] * 3, 'y': [0] * 3}},
                         {'t': 10, 's': [118, 118, 100], 'i': {'x': [.3] * 3, 'y': [1] * 3}, 'o': {'x': [.6] * 3, 'y': [0] * 3}},
                         {'t': 16, 's': [100, 100, 100]}]}
    L.append(layer(1, 'Check', [group([path([(-20, 2), (-6, 16), (22, -14)]), stroke(WHITE, 9), trim(kf([(8, 0), (22, 100)]))])], OP, p=(60, 60), s=pop))
    L.append(layer(2, 'Badge', [group([ell(78), fill(HEADER)]), group([ell(90), stroke(GOLD, 6)])], OP, p=(60, 60), s=pop))
    for i in range(8):
        ang = i * math.tau / 8
        c = [GOLD, RUST, HEADER, GOLD_DK][i % 4]
        dx, dy = 52 * math.cos(ang), 52 * math.sin(ang)
        L.append(layer(3 + i, f'Dot {i}', [group([rect(8, 8, 2), fill(c)])], OP,
                       p=kf([(10, [60, 60, 0]), (30, [60 + dx, 60 + dy, 0])], (.2, .4)), r=45, o=kf([(10, 100), (34, 0)])))
    return doc('CVN Check', W, H, OP, L)

# ---------- 4. Empty screen: TV-style "no signal" groove bars for an empty monitor ----------
def empty():
    W, H, OP = 240, 160, 90
    L = []
    bars = []
    cols = [GOLD_LT, GOLD, ORANGE, HEADER, RUST, BROWN, ESP]
    for i, c in enumerate(cols):
        bars.append(group([rect(26, 90, 0, (-78 + i * 26, 0)), fill(c)]))
    L.append(layer(1, 'Bars', bars, OP, p=(120, 70), o=kf([(0, 100), (45, 80), (90, 100)])))
    L.append(layer(2, 'Scan', [group([rect(182, 6, 0), fill(WHITE, 60)])], OP, p=kf([(0, [120, 28, 0]), (90, [120, 112, 0])], (0, 1))))
    L.append(layer(3, 'Frame', [group([rect(196, 104, 12), stroke(ESP, 10)]), group([rect(40, 14, 4, (0, 64)), fill(ESP)]), group([rect(90, 8, 4, (0, 74)), fill(BROWN)])], OP, p=(120, 70)))
    L.append(layer(4, 'Coin', coin(34), OP, p=(120, 70), s=kf([(0, [100, 100, 100]), (45, [112, 112, 100]), (90, [100, 100, 100])]), r=kf([(0, 0), (90, 360)], (0, 1))))
    return doc('CVN Empty Screen', W, H, OP, [L[3], L[1], L[2], L[0]])

def count_check(d):
    assert d['layers'] and all(l['op'] >= l['ip'] for l in d['layers'])

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name, fn in [('cvn-workstation', workstation), ('cvn-vault', vault), ('cvn-check', check), ('cvn-empty-screen', empty)]:
        d = fn(); count_check(d)
        with open(os.path.join(OUT, name + '.json'), 'w') as f:
            json.dump(d, f, separators=(',', ':'))
        print(name, os.path.getsize(os.path.join(OUT, name + '.json')), 'bytes')
