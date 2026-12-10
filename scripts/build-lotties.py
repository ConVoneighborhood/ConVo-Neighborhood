"""Builds the site's Lottie animations into public/lottie/.

Every animation follows the same timeline so the site can drive them the same way:
  frames 0-120   idle loop (the last frame matches the first, so it loops cleanly)
  frames 120-150 hover "pop", played when a visitor points at or focuses the link

Home icons embed the 3D artwork from design/lottie-src/ as an image layer and add
vector extras (seeds, sparkles, glow). Service scenes are drawn with vector shapes in
the palette of the website-services illustration.

Run: python3 scripts/build-lotties.py
"""

import base64
import io
import json
import math
import os

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "design", "lottie-src")
OUT = os.path.join(ROOT, "public", "lottie")
FR, IDLE, END = 30, 120, 150
EASE_O = {"x": [0.42], "y": [0]}
EASE_I = {"x": [0.58], "y": [1]}

# Palette taken from the website-services illustration and the old site.
C = {
    "orange": "#F26B2A",
    "orange_lt": "#F79A5E",
    "navy": "#253650",
    "slate": "#5B6B82",
    "panel": "#EEF2F7",
    "panel_dk": "#D5DDE8",
    "white": "#FFFFFF",
    "gold": "#F2B632",
    "gold_dk": "#C98A12",
    "green": "#3FAE5A",
    "pink": "#F2577C",
    "brown": "#715540",
    "seed": "#E7B45A",
    "sky": "#8EC5F0",
}


def rgba(h, a=1):
    h = h.lstrip("#")
    return [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)] + [a]


# ---------------------------------------------------------------- properties
def st(v):
    return {"a": 0, "k": v}


def an(*keys):
    """Animated property from (frame, value) pairs. Values may be numbers or lists."""
    k = []
    for i, (t, v) in enumerate(keys):
        frame = {"t": t, "s": v if isinstance(v, list) else [v]}
        if i < len(keys) - 1:
            frame["o"], frame["i"] = EASE_O, EASE_I
        k.append(frame)
    return {"a": 1, "k": k}


def loop(values, start=0, end=IDLE, hover=None):
    """Spread values evenly across the idle loop; append the first value at the end so it
    loops cleanly, then hold (or play `hover`) through the hover segment."""
    n = len(values)
    keys = [(start + (end - start) * i / n, v) for i, v in enumerate(values)]
    keys.append((end, values[0]))
    if hover:
        keys += hover
    else:
        keys.append((END, values[0]))
    return an(*keys)


# ---------------------------------------------------------------- shapes
def tr(p=(0, 0), a=(0, 0), s=100, r=0, o=100):
    def wrap(v, two=True):
        if isinstance(v, dict):
            return v
        if isinstance(v, (int, float)) and two:
            return st([v, v])
        return st(list(v) if isinstance(v, tuple) else v)

    return {"ty": "tr", "p": wrap(p), "a": wrap(a), "s": wrap(s), "r": wrap(r, False), "o": wrap(o, False)}


ORDER = {"tm": 1, "st": 2, "fl": 3, "gf": 3}


def group(*items, **t):
    """Shapes first, then trim, stroke and fill. Lottie draws earlier groups on top, so
    nested groups are reversed: list them back-to-front like layers."""
    shapes = [i for i in items if i["ty"] not in ORDER]
    styles = sorted((i for i in items if i["ty"] in ORDER), key=lambda i: ORDER[i["ty"]])
    return {"ty": "gr", "it": list(reversed(shapes)) + styles + [tr(**t)]}


def rect(w, h, r=0, p=(0, 0)):
    return {"ty": "rc", "p": st(list(p)), "s": st([w, h]), "r": st(r)}


def ell(w, h=None, p=(0, 0)):
    return {"ty": "el", "p": st(list(p)), "s": st([w, h if h is not None else w])}


def path(pts, closed=True, smooth=None):
    """Polyline through pts. smooth: optional list of (in, out) tangents per point."""
    z = [[0, 0]] * len(pts)
    i = [list(s[0]) for s in smooth] if smooth else z
    o = [list(s[1]) for s in smooth] if smooth else z
    return {"ty": "sh", "ks": st({"i": i, "o": o, "v": [list(p) for p in pts], "c": closed})}


def star(outer, inner=None, pts=4, p=(0, 0)):
    return {
        "ty": "sr", "sy": 1, "d": 1, "pt": st(pts), "p": st(list(p)), "r": st(0),
        "ir": st(inner or outer * 0.38), "is": st(0), "or": st(outer), "os": st(0),
    }


def fill(c, o=100):
    return {"ty": "fl", "c": st(rgba(c)), "o": st(o) if not isinstance(o, dict) else o, "r": 1}


def stroke(c, w, o=100):
    return {"ty": "st", "c": st(rgba(c)), "o": st(o) if not isinstance(o, dict) else o,
            "w": st(w), "lc": 2, "lj": 2}


def trim(e, s=None):
    return {"ty": "tm", "s": s or st(0), "e": e, "o": st(0), "m": 1}


# ---------------------------------------------------------------- layers
def ks(p=(0, 0), a=(0, 0), s=100, r=0, o=100):
    def v(x, dims):
        if isinstance(x, dict):
            return x
        if isinstance(x, (int, float)) and dims == 3:
            return st([x, x, 100])
        if isinstance(x, (int, float)):
            return st(x)
        return st(list(x) + [0] * (dims - len(x)))

    return {"o": v(o, 1), "r": v(r, 1), "p": v(p, 3), "a": v(a, 3), "s": v(s, 3)}


class Comp:
    def __init__(self, name, w, h, op=None):
        """op: give a length in frames for a plain loop with no hover pop (banners, photo scenes)."""
        self.name, self.w, self.h = name, w, h
        self.op = op or END
        self.layers, self.assets = [], []
        # Null layer that carries the hover pop for the whole scene.
        self.root = 1
        self.layers.append({
            "ddd": 0, "ind": 1, "ty": 3, "nm": "hover-pop", "sr": 1, "ao": 0,
            "ks": ks(p=(w / 2, h / 2), a=(0, 0),
                     s=an((0, [100, 100, 100]), (IDLE, [100, 100, 100]), (IDLE + 9, [109, 109, 100]),
                          (IDLE + 18, [97, 97, 100]), (END, [100, 100, 100])),
                     r=an((0, 0), (IDLE, 0), (IDLE + 8, -4), (IDLE + 16, 3), (END, 0))),
            "ip": 0, "op": self.op, "st": 0, "bm": 0,
        })
        if op:
            self.layers[0]["ks"] = ks(p=(w / 2, h / 2))

    def _push(self, layer, parent=None):
        layer.update({"ddd": 0, "ind": len(self.layers) + 1, "parent": parent or self.root, "sr": 1, "ao": 0,
                      "ip": 0, "op": self.op, "st": 0, "bm": 0})
        # Children of the null are positioned relative to the scene centre.
        self.layers.append(layer)
        return layer["ind"]

    def part(self, name, file, pivot, scale, embed, parent=None, parent_origin=None, **k):
        """Embed one cut-out part (same canvas as its siblings) that rotates around `pivot`.

        pivot, parent_origin: pixel coordinates on the original artwork.
        scale: display scale of the artwork in this comp; embed: scale the pixels are stored at.
        With `parent`, the part follows that layer (an arm carrying its hand); parent_origin is the
        parent's crop origin so positions can be given in the parent's pixel space."""
        im = Image.open(os.path.join(SRC, file)).convert("RGBA")
        x0, y0, x1, y1 = im.getbbox()
        px = im.crop((x0, y0, x1, y1))
        px = px.resize((max(1, round(px.width * embed)), max(1, round(px.height * embed))), Image.LANCZOS)
        buf = io.BytesIO()
        px.save(buf, "WEBP", quality=88, method=6)
        aid = "img_%d" % len(self.assets)
        self.assets.append({"id": aid, "w": px.width, "h": px.height, "u": "", "e": 1,
                            "p": "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()})
        k["a"] = ((pivot[0] - x0) * embed, (pivot[1] - y0) * embed)
        if parent:
            k["p"] = ((pivot[0] - parent_origin[0]) * embed, (pivot[1] - parent_origin[1]) * embed)
            k.setdefault("s", 100)
        else:
            k.setdefault("p", (pivot[0] * scale - self.w / 2, pivot[1] * scale - self.h / 2))
            k.setdefault("s", scale / embed * 100)
        ind = self._push({"ty": 2, "nm": name, "refId": aid, "ks": ks(**k)}, parent)
        return ind, (x0, y0)

    def shapes(self, name, *items, parent=None, **k):
        # Items are listed back-to-front; Lottie wants top-first.
        return self._push({"ty": 4, "nm": name, "shapes": list(reversed(items)), "ks": ks(**k)}, parent)

    def image(self, name, file, box, **k):
        """Embed design/lottie-src/<file> scaled to fit box (w, h) at 2x for sharp screens."""
        im = Image.open(os.path.join(SRC, file)).convert("RGBA")
        bw, bh = box
        scale = min(bw / im.width, bh / im.height)
        dw, dh = round(im.width * scale), round(im.height * scale)
        px = im.resize((min(im.width, dw * 2), min(im.height, dh * 2)), Image.LANCZOS)
        buf = io.BytesIO()
        px.save(buf, "WEBP", quality=86, method=6)
        aid = "img_%d" % len(self.assets)
        self.assets.append({"id": aid, "w": px.width, "h": px.height, "u": "", "e": 1,
                            "p": "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()})
        sx = dw / px.width * 100
        k.setdefault("a", (px.width / 2, px.height / 2))
        if "s" not in k:
            k["s"] = sx
        elif isinstance(k["s"], dict):  # animated scale given as % of the fitted size
            for f in k["s"]["k"]:
                f["s"] = [f["s"][0] * sx / 100, f["s"][1] * sx / 100, 100]
        self._push({"ty": 2, "nm": name, "refId": aid, "ks": ks(**k)})

    def save(self):
        doc = {"v": "5.12.2", "fr": FR, "ip": 0, "op": self.op, "w": self.w, "h": self.h, "nm": self.name,
               "ddd": 0, "assets": self.assets, "layers": list(reversed(self.layers)),
               "markers": [{"tm": 0, "cm": "idle", "dr": IDLE}, {"tm": IDLE, "cm": "hover", "dr": END - IDLE}]
               if self.op == END else []}
        os.makedirs(OUT, exist_ok=True)
        f = os.path.join(OUT, self.name + ".json")
        with open(f, "w") as fh:
            json.dump(doc, fh, separators=(",", ":"))
        print("%-26s %6.1f KB" % (self.name + ".json", os.path.getsize(f) / 1024))


# Layers are pushed back-to-front, so save() reverses them for Lottie's top-first order.


# ---------------------------------------------------------------- reusable bits
def sparkle(comp, name, x, y, size, color, delay):
    """A four-point sparkle that twinkles once per loop, offset by `delay` frames."""
    d = delay
    sc = an((0, [0, 0]), (d, [0, 0]), (d + 12, [100, 100]), (d + 26, [0, 0]), (IDLE, [0, 0]),
            (IDLE + 6, [0, 0]), (IDLE + 14, [120, 120]), (END, [0, 0]))
    comp.shapes(name, group(star(size), fill(color), s=sc, r=an((0, 0), (IDLE, 90), (END, 180))), p=(x, y))


def glow(comp, r, color, o=35):
    comp.shapes("glow", group(ell(r * 2), fill(color, o)),
                s=loop([[92, 92, 100], [104, 104, 100]]))


def shadow(comp, y, w, o=22):
    comp.shapes("shadow", group(ell(w, w * 0.18), fill("#000000", o)), p=(0, y),
                s=loop([[100, 100, 100], [88, 88, 100]]))


def panel(w, h, r=18, p=(0, 0), color="panel"):
    return group(rect(w, h, r), fill(C[color]), p=p)


# ---------------------------------------------------------------- home icons (3D artwork)
def home_invest():
    c = Comp("invest", 300, 300)
    # The 3D hand (design/lottie-src/seed-hand.png, cut from seed-hand-original.png with its loose
    # seeds removed). Its own seeds (seed.png) fall from the fingertips on staggered timers.
    c.image("hand", "seed-hand.png", (230, 230), p=(28, -22),
            r=loop([0, -4]), s=an((0, [100, 100]), (IDLE, [100, 100]), (END, [100, 100])))
    for i, (x, d) in enumerate([(-76, 0), (-64, 40), (-84, 80)]):
        y = an((0, [x, 70]), (d, [x, 70]), (d + 34, [x + 6, 134]), (d + 35, [x, 70]), (IDLE, [x, 70]),
               (IDLE + 1, [x, 70]), (END, [x + 8, 134]))
        o = an((0, 0), (d, 0), (d + 4, 100), (d + 28, 100), (d + 34, 0), (IDLE, 0), (IDLE + 2, 100), (END, 0))
        c.image("seed%d" % i, "seed.png", (30, 22), p=y, o=o, r=an((0, -20), (d + 34, 25), (END, 25)))
    # A sprout grows where the seeds land.
    sprout = an((0, [0, 0]), (60, [0, 0]), (90, [100, 100]), (112, [100, 100]), (IDLE, [0, 0]),
                (IDLE + 10, [120, 120]), (END, [100, 100]))
    c.shapes("sprout",
             group(path([(0, 0), (0, -26)], closed=False), stroke(C["green"], 4)),
             group(ell(18, 10, p=(-9, -26)), fill(C["green"]), r=-25, p=(0, 0)),
             group(ell(18, 10, p=(9, -30)), fill("#62C877"), r=25, p=(0, 0)),
             p=(-72, 140), s=sprout)
    sparkle(c, "sp1", 110, -110, 10, C["gold"], 10)
    sparkle(c, "sp2", -105, -80, 7, "#FFFFFF", 55)
    c.save()


def home_portal():
    c = Comp("neighborhood-portal", 300, 300)
    c.image("handshake", "handshake.png", (250, 160),
            p=loop([[0, 0], [0, -6], [0, 4], [0, -4]]), r=loop([0, -2, 1.5, -1]))
    sparkle(c, "sp1", 104, -70, 11, C["gold"], 20)
    sparkle(c, "sp2", -110, -50, 8, "#FFFFFF", 64)
    sparkle(c, "sp3", 70, 80, 7, C["gold"], 92)
    c.save()


def home_key():
    c = Comp("digital-key", 300, 300)
    # Pendulum swing around the key ring (top-right of the artwork).
    c.image("key", "key.png", (200, 214), p=(0, 4), r=loop([0, 9, 0, -9]))
    sparkle(c, "sp1", 86, -96, 12, "#FFFFFF", 8)
    sparkle(c, "sp2", -96, 40, 8, C["gold"], 50)
    sparkle(c, "sp3", 30, 104, 7, "#FFFFFF", 90)
    c.save()


def home_insurance():
    c = Comp("insurance", 300, 300)
    shadow(c, 112, 170)
    c.image("case", "briefcase.png", (220, 210),
            p=loop([[0, 0], [0, -12], [0, 0], [0, -4]]),
            s=loop([[100, 100], [97, 103], [104, 96], [100, 100]]))
    for i, (x, d) in enumerate([(-50, 10), (10, 50), (60, 85)]):
        p = an((0, [x, -40]), (d, [x, -40]), (d + 30, [x + 10, -120]), (IDLE, [x, -40]), (END, [x, -120]))
        o = an((0, 0), (d, 0), (d + 6, 100), (d + 30, 0), (IDLE, 0), (IDLE + 4, 100), (END, 0))
        c.shapes("bill%d" % i, group(rect(26, 14, 3), fill(C["green"]), stroke("#1E7A36", 1.5),
                                     r=an((0, -10), (d + 30, 20), (END, 20))), p=p, o=o)
    sparkle(c, "sp1", 96, -84, 10, C["gold"], 30)
    c.save()


def home_support():
    c = Comp("support", 300, 300)
    # Soft light pulses outward behind the praying hands.
    for i, d in enumerate([0, 40, 80]):
        s = an((0, [60, 60]), (d, [60, 60]), (d + 40, [140, 140]), (IDLE, [60, 60]), (END, [140, 140]))
        o = an((0, 0), (d, 0), (d + 4, 40), (d + 40, 0), (IDLE, 0), (IDLE + 4, 45), (END, 0))
        c.shapes("halo%d" % i, group(ell(200), stroke("#FFE7B0", 4), s=s), o=o)
    c.image("hands", "praying-hands.png", (210, 210), s=loop([[100, 100], [104, 104]]))
    sparkle(c, "sp1", 90, -92, 11, C["gold"], 15)
    sparkle(c, "sp2", -96, -60, 8, "#FFFFFF", 60)
    c.save()


# ---------------------------------------------------------------- service scenes
W, H = 400, 300


def scene(name):
    c = Comp(name, W, H)
    c.shapes("backdrop", group(ell(250), fill(C["panel_dk"], 55)), s=loop([[100, 100], [104, 104]]))
    return c


def svc_website():
    """The website builder, rebuilt from cut-out parts so he actually moves: he waves the Search
    card, beckons with his other hand and turns his head while the page types, loads and fills in."""
    c = Comp("svc-website", 800, 643)
    S, E = 800 / 1977, 0.46  # display scale of the artwork, stored pixel scale
    P = "web-builder-parts/"
    X = lambda x, y: (x * S - 400, y * S - 321.5)  # artwork pixels -> comp coordinates

    c.part("page", P + "page.png", (988, 794), S, E)

    # Typing in the search bar, with a blinking caret.
    typed = an((0, [0, 100]), (40, [100, 100]), (100, [100, 100]), (112, [0, 100]), (IDLE, [0, 100]), (END, [100, 100]))
    caret_x = an((0, [0, 0]), (40, [330, 0]), (100, [330, 0]), (112, [0, 0]), (IDLE, [0, 0]), (END, [330, 0]))
    c.shapes("typing", group(rect(330, 22, 11, p=(165, 0)), fill(C["navy"], 80), s=typed, a=(0, 0), p=(0, 0)),
             p=X(290, 316), s=S * 100)
    c.shapes("caret", group(rect(6, 46, 3), fill(C["orange"],
                                                 an(*[(t, 100 if (t // 8) % 2 == 0 else 0) for t in range(0, 121, 8)],
                                                    (END, 100))), p=caret_x),
             p=X(300, 318), s=S * 100)
    c.shapes("magnifier", group(ell(70), stroke(C["orange"], 8)), p=X(1135, 318),
             s=loop([[100, 100], [100, 100], [135, 135], [100, 100]]), o=loop([0, 0, 70, 0]))

    # Page content loads in: text lines grow, the image block fades up.
    for i, (y, w) in enumerate([(578, 800), (632, 120), (695, 860), (752, 860), (1012, 430), (1075, 600)]):
        d = 10 + i * 9
        grow = an((0, [0, 100]), (d, [0, 100]), (d + 22, [100, 100]), (104, [100, 100]), (114, [0, 100]),
                  (IDLE, [0, 100]), (END, [100, 100]))
        x = 725 if i < 4 else 360
        c.shapes("line%d" % i, group(rect(w, 26, 13, p=(w / 2, 0)), fill(C["orange"] if i == 1 else "#B9B8DA"),
                                     s=grow, a=(0, 0)), p=X(x, y), s=S * 100)

    # The man: body breathes, arms swing from the shoulders, hands wave from the wrists/elbows.
    c.part("body", P + "body.png", (1240, 1589), S, E, s=loop([[S / E * 100, S / E * 100], [S / E * 100, S / E * 101.8]]))
    left, lo = c.part("arm-left", P + "arm-left.png", (900, 1180), S, E,
                      r=loop([0, 5, -3, 6, -2], hover=[(IDLE + 10, 10), (END, 0)]))
    c.part("hand-left", P + "hand-left.png", (150, 1000), S, E, parent=left, parent_origin=lo,
           r=loop([0, 20, -8, 22, -6], hover=[(IDLE + 8, 30), (IDLE + 18, -10), (END, 0)]))
    right, ro = c.part("arm-right", P + "arm-right.png", (1480, 1090), S, E,
                       r=loop([0, -5, 3, -6, 2], hover=[(IDLE + 10, -9), (END, 0)]))
    c.part("forearm-right", P + "forearm-right.png", (1880, 810), S, E, parent=right, parent_origin=ro,
           r=loop([0, 12, -4, 15, 2], hover=[(IDLE + 8, 22), (IDLE + 18, -6), (END, 0)]))
    c.part("head", P + "head.png", (1240, 960), S, E, r=loop([0, -5, 0, 4, 0]),
           p=loop([list(X(1240, 960)), [X(1240, 960)[0], X(1240, 960)[1] - 6]]))

    # Cursor glides in and clicks the page; a ring pops where it clicks.
    cur = loop([list(X(520, 1180)), list(X(560, 1150)), list(X(700, 1060)), list(X(700, 1060)), list(X(560, 1150))])
    arrow = path([(0, 0), (0, 44), (12, 33), (22, 54), (30, 50), (20, 30), (36, 30)])
    c.shapes("cursor", group(arrow, fill(C["navy"]), stroke(C["white"], 4)), p=cur, s=S * 160)
    c.shapes("click", group(ell(60), stroke(C["orange"], 6),
                            s=an((0, [0, 0]), (44, [0, 0]), (60, [160, 160]), (IDLE, [160, 160]), (END, [160, 160]))),
             p=X(700, 1060), s=S * 100, o=an((0, 0), (44, 0), (46, 100), (60, 0), (IDLE, 0), (END, 0)))

    # Floating badges around the page.
    def badge(name, x, y, color, glyph, d):
        bob = loop([[x, y], [x, y - 12], [x, y], [x, y + 6]])
        c.shapes(name, group(rect(64, 64, 18), fill(color)), *glyph, p=bob, r=loop([-6, 6]),
                 s=an((0, [100, 100]), (d, [100, 100]), (d + 8, [118, 118]), (d + 16, [100, 100]), (IDLE, [100, 100]),
                      (IDLE + 10, [125, 125]), (END, [100, 100])))

    badge("code", -330, -170, C["navy"], [group(path([(-10, -12), (-22, 0), (-10, 12)], closed=False),
                                                 path([(10, -12), (22, 0), (10, 12)], closed=False), stroke(C["white"], 5))], 20)
    badge("check", -350, 150, C["green"], [group(path([(-14, 0), (-4, 10), (16, -12)], closed=False), stroke(C["white"], 6))], 60)
    badge("star", 340, 210, C["gold"], [group(star(18, 8, 5), fill(C["white"]))], 95)
    sparkle(c, "sp1", 360, -260, 14, C["gold"], 20)
    sparkle(c, "sp2", -250, -250, 10, C["orange"], 70)
    sparkle(c, "sp3", 120, 260, 9, C["gold"], 100)
    c.save()


def svc_logo():
    """Logo & Brand Identity: a designer sketching logo marks (design/lottie-src/logo-sketch.png). A gold line
    traces the mark at the pen tip, sparkles flash and the brand's color palette pops in one swatch at a time."""
    c = Comp("svc-logo", 480, 360)
    ph = photo(c, "logo-sketch.png", 1.0, box=(60, 0, 540, 360), drift=((-4, 2), (4, -2)), zoom=(101, 105))
    gold, ink = "#E9B949", "#B5461A"
    d1 = an((0, 0), (10, 0), (50, 100), (100, 100), (IDLE, 0), (END, 100))
    d2 = an((0, 0), (40, 0), (80, 100), (100, 100), (IDLE, 0), (END, 100))
    on_photo(c, ph, "trace1", 345, 182, group(ell(52), stroke(gold, 4), trim(d1)))
    on_photo(c, ph, "trace2", 303, 170, group(ell(50), stroke(ink, 3), trim(d2)))
    # Sparkle at the pen tip while it draws, and one over the finished mark.
    for i, (x, y, d, size) in enumerate([(378, 188, 20, 10), (378, 188, 60, 8), (322, 140, 90, 12)]):
        sc = an((0, [0, 0]), (d, [0, 0]), (d + 10, [100, 100]), (d + 24, [0, 0]), (IDLE, [0, 0]), (END, [0, 0]))
        on_photo(c, ph, "spark%d" % i, x, y, group(star(size), fill("#FFFFFF"), s=sc), group(star(size * 0.6), fill(gold), s=sc))
    # The brand palette, popping in on the blank paper above the drawing.
    for i, col in enumerate(["#EC6D36", "#E9B949", "#715540", "#2F2219", "#FFF4EC"]):
        t = 20 + i * 12
        sc = an((0, [0, 0]), (t, [0, 0]), (t + 8, [118, 118]), (t + 14, [100, 100]), (IDLE - 6, [100, 100]),
                (IDLE, [0, 0]), (IDLE + 10, [118, 118]), (END, [100, 100]))
        on_photo(c, ph, "swatch%d" % i, 268 + i * 28, 112, group(ell(22), fill(col), stroke("#FFFFFF", 3), s=sc),
                 group(ell(26, p=(1, 2)), fill("#000000", 14), s=sc))
    c.save()


def svc_product():
    c = scene("svc-product")
    c.shapes("box",
             group(path([(-70, -10), (70, -10), (60, 80), (-60, 80)]), fill(C["orange"])),
             group(rect(40, 90, 0, p=(0, 35)), fill(C["orange_lt"])),
             group(star(16, 7, 5, p=(0, 36)), fill(C["white"])),
             p=loop([[0, 30], [0, 22]]))
    lid = an((0, 0), (30, -24), (60, -18), (90, 0), (IDLE, 0), (IDLE + 10, -30), (END, 0))
    c.shapes("lid", group(rect(160, 26, 6, p=(70, 0)), fill(C["navy"])), p=(-70, 6), r=lid)
    sparkle(c, "sp1", 0, -60, 14, C["gold"], 20)
    sparkle(c, "sp2", 60, -90, 9, C["orange"], 45)
    c.save()


def svc_apparel():
    c = scene("svc-apparel")
    tee = path([(-40, -80), (-15, -86), (0, -74), (15, -86), (40, -80), (86, -50), (66, -18), (48, -28), (48, 86),
                (-48, 86), (-48, -28), (-66, -18), (-86, -50)])
    c.shapes("tee", group(tee, fill(C["white"]), stroke(C["navy"], 4)),
             group(ell(46, p=(0, 6)), fill(C["orange"]),
                   s=an((0, [0, 0]), (30, [0, 0]), (44, [120, 120]), (52, [100, 100]), (108, [100, 100]),
                        (IDLE, [0, 0]), (END, [100, 100]))),
             group(star(14, 6, 5, p=(0, 6)), fill(C["white"]),
                   s=an((0, [0, 0]), (40, [0, 0]), (54, [100, 100]), (108, [100, 100]), (IDLE, [0, 0]),
                        (END, [100, 100]))),
             r=loop([0, -3, 0, 3]), p=(0, 8))
    c.shapes("hanger", group(path([(-36, -86), (0, -112), (36, -86)], closed=False), stroke(C["slate"], 4)),
             group(path([(0, -112), (0, -124)], closed=False), stroke(C["slate"], 4)), p=(0, 8))
    sparkle(c, "sp", 110, -60, 10, C["gold"], 50)
    c.save()


def svc_social():
    c = scene("svc-social")
    c.shapes("phone", group(rect(120, 200, 20), fill(C["navy"])), group(rect(104, 168, 10), fill(C["panel"])),
             group(rect(80, 60, 8, p=(0, -36)), fill(C["sky"])), group(rect(80, 10, 5, p=(0, 10)), fill(C["panel_dk"])),
             group(rect(56, 10, 5, p=(-12, 28)), fill(C["panel_dk"])), p=(-20, 10), r=loop([-6, -3]))
    heart = path([(0, 12), (-16, -2), (-14, -12), (-6, -14), (0, -8), (6, -14), (14, -12), (16, -2)],
                 smooth=[((0, 0), (0, 0)), ((0, 0), (-4, -6)), ((-1, 4), (3, -3)), ((-4, 0), (3, 1)),
                         ((0, -3), (0, -3)), ((-3, 1), (4, 0)), ((-3, -3), (1, 4)), ((4, -6), (0, 0))])
    for i, (x, d, col) in enumerate([(50, 0, C["pink"]), (80, 40, C["orange"]), (40, 80, C["pink"])]):
        p = an((0, [x, 60]), (d, [x, 60]), (d + 40, [x + 12, -90]), (IDLE, [x, 60]), (END, [x + 12, -90]))
        o = an((0, 0), (d, 0), (d + 6, 100), (d + 30, 100), (d + 40, 0), (IDLE, 0), (IDLE + 6, 100), (END, 0))
        c.shapes("heart%d" % i, group(heart, fill(col), s=120), p=p, o=o)
    c.save()


def svc_print():
    c = scene("svc-print")
    paper = an((0, [0, -20]), (50, [0, 50]), (100, [0, 50]), (110, [0, 50]), (IDLE, [0, -20]), (END, [0, 50]))
    c.shapes("paper", group(rect(110, 130, 4), fill(C["white"]), stroke(C["panel_dk"], 2)),
             group(rect(70, 30, 4, p=(0, -30)), fill(C["orange"])),
             group(rect(80, 6, 3, p=(0, 6)), rect(60, 6, 3, p=(-10, 20)), rect(70, 6, 3, p=(-5, 34)),
                   fill(C["panel_dk"])), p=paper)
    c.shapes("printer", group(rect(190, 80, 16, p=(0, -20)), fill(C["navy"])),
             group(rect(150, 12, 6, p=(0, 14)), fill("#1A263A")),
             group(ell(10, p=(70, -36)), fill(C["green"], loop([100, 30]))), p=(0, -40))
    c.shapes("tray", group(rect(150, 40, 10, p=(0, -110)), fill(C["slate"])), p=(0, 0))
    sparkle(c, "sp", 120, 60, 10, C["gold"], 60)
    c.save()


def checklist_doc(c, name, rows=3, p=(0, 0)):
    items = [group(rect(150, 190, 12), fill(C["white"]), stroke(C["panel_dk"], 2)),
             group(rect(90, 12, 6, p=(-12, -70)), fill(C["navy"]))]
    for i in range(rows):
        y = -30 + i * 40
        d = 10 + i * 25
        tick = an((0, 0), (d, 0), (d + 14, 100), (108, 100), (IDLE, 0), (END, 100))
        items += [group(rect(18, 18, 4, p=(-50, y)), stroke(C["slate"], 2.5)),
                  group(rect(66, 8, 4, p=(10, y)), fill(C["panel_dk"])),
                  group(path([(-57, y), (-51, y + 6), (-41, y - 8)], closed=False), stroke(C["green"], 4), trim(tick))]
    c.shapes(name, *items, p=p)


def svc_business_plan():
    c = scene("svc-business-plan")
    checklist_doc(c, "plan", 3, p=(-10, 0))
    c.shapes("pencil", group(rect(14, 90, 3), fill(C["gold"])), group(path([(-7, 45), (7, 45), (0, 62)]), fill(C["navy"])),
             p=loop([[86, -10], [80, 20], [86, 50]]), r=24)
    sparkle(c, "sp", -120, -90, 10, C["orange"], 40)
    c.save()


def svc_package():
    c = scene("svc-package")
    shadow(c, 100, 170)
    bounce = loop([[0, 10], [0, -10], [0, 10], [0, 6]])
    c.shapes("box", group(rect(160, 110, 10, p=(0, 30)), fill(C["orange"])),
             group(rect(24, 110, 0, p=(0, 30)), fill(C["gold"])),
             group(rect(176, 34, 8, p=(0, -30)), fill(C["orange_lt"])),
             group(rect(24, 34, 0, p=(0, -30)), fill(C["gold"])),
             group(ell(36, 26, p=(-18, -54)), ell(36, 26, p=(18, -54)), stroke(C["gold_dk"], 7)),
             p=bounce, s=loop([[100, 100], [98, 102], [102, 98], [100, 100]]))
    sparkle(c, "sp1", -120, -80, 11, C["gold"], 15)
    sparkle(c, "sp2", 120, -40, 9, C["orange"], 60)
    c.save()


def svc_contracts():
    c = scene("svc-contracts")
    sign = an((0, 0), (20, 0), (70, 100), (108, 100), (IDLE, 0), (END, 100))
    c.shapes("doc", group(rect(160, 200, 12), fill(C["white"]), stroke(C["panel_dk"], 2)),
             group(rect(100, 12, 6, p=(0, -72)), fill(C["navy"])),
             group(rect(120, 6, 3, p=(0, -44)), rect(120, 6, 3, p=(0, -28)), rect(90, 6, 3, p=(-15, -12)),
                   fill(C["panel_dk"])),
             group(path([(-50, 60), (50, 60)], closed=False), stroke(C["slate"], 2)),
             group(path([(-48, 48), (-30, 30), (-20, 52), (-4, 28), (8, 50), (26, 34), (46, 44)], closed=False),
                   stroke(C["orange"], 4), trim(sign)), p=(-10, 0))
    c.shapes("seal", group(star(26, 20, 12), fill(C["gold"])), group(ell(30), fill(C["gold_dk"])),
             p=(66, 78), r=loop([0, 20]),
             s=an((0, [0, 0, 100]), (70, [0, 0, 100]), (82, [115, 115, 100]), (90, [100, 100, 100]),
                  (110, [100, 100, 100]), (IDLE, [0, 0, 100]), (END, [100, 100, 100])))
    c.save()


def svc_consultant():
    c = scene("svc-consultant")
    pop1 = an((0, [100, 100, 100]), (20, [108, 108, 100]), (30, [100, 100, 100]), (IDLE, [100, 100, 100]),
              (END, [100, 100, 100]))
    pop2 = an((0, [0, 0, 100]), (30, [0, 0, 100]), (44, [108, 108, 100]), (52, [100, 100, 100]),
              (110, [100, 100, 100]), (IDLE, [0, 0, 100]), (END, [100, 100, 100]))
    c.shapes("bubble1", group(rect(150, 80, 20), path([(-40, 30), (-60, 60), (-14, 38)]), fill(C["navy"])),
             group(rect(100, 8, 4, p=(0, -12)), rect(70, 8, 4, p=(-15, 8)), fill(C["white"], 85)),
             p=(-40, -40), s=pop1)
    dots = []
    for i, x in enumerate((-30, 0, 30)):
        o = an((0, 30), (10 + i * 8, 100), (30 + i * 8, 30), (60 + i * 8, 100), (80 + i * 8, 30), (IDLE, 30), (END, 100))
        dots.append(group(ell(14, p=(x, 0)), fill(C["white"], o)))
    c.shapes("bubble2", group(rect(150, 80, 20), path([(40, 30), (60, 60), (14, 38)]), fill(C["orange"])),
             *dots, p=(50, 50), s=pop2)
    c.save()


def svc_broker():
    c = scene("svc-broker")
    bars = []
    for i, (x, h, d) in enumerate([(-60, 60, 0), (-20, 100, 12), (20, 80, 24), (60, 140, 36)]):
        s = an((0, [100, 0]), (d, [100, 0]), (d + 24, [100, 100]), (108, [100, 100]), (IDLE, [100, 0]), (END, [100, 100]))
        bars.append(group(rect(28, h, 4, p=(0, -h / 2)), fill(C["orange"] if i == 3 else C["navy"]), p=(x, 80), a=(0, 0), s=s))
    c.shapes("axis", group(path([(-90, 80), (90, 80)], closed=False), stroke(C["slate"], 4)))
    c.shapes("bars", *bars)
    arrow = an((0, 0), (40, 0), (80, 100), (108, 100), (IDLE, 0), (END, 100))
    c.shapes("trend", group(path([(-70, 10), (-20, -30), (20, -10), (70, -80)], closed=False), stroke(C["green"], 6), trim(arrow)),
             group(path([(56, -82), (74, -84), (72, -66)], closed=False), stroke(C["green"], 6),
                   o=an((0, 0), (78, 0), (82, 100), (108, 100), (IDLE, 0), (END, 100))))
    c.shapes("coin", group(ell(40), fill(C["gold"])), group(ell(28), stroke(C["gold_dk"], 3)),
             p=loop([[-110, -70], [-110, -82]]))
    c.save()


def svc_ghostwriter():
    c = scene("svc-ghostwriter")
    page = lambda side: group(path([(0, -70), (side * 100, -80), (side * 100, 70), (0, 80)]), fill(C["white"]),
                              stroke(C["panel_dk"], 2))
    lines = []
    for i in range(4):
        d = i * 20
        e = an((0, 0), (d, 0), (d + 18, 100), (108, 100), (IDLE, 0), (END, 100))
        lines.append(group(path([(14, -44 + i * 26), (86, -50 + i * 26)], closed=False), stroke(C["slate"], 4), trim(e)))
    c.shapes("book", group(path([(-110, -70), (0, -60), (110, -70), (110, 90), (0, 100), (-110, 90)]), fill(C["navy"])),
             page(-1), page(1),
             *[group(path([(-86, -50 + i * 26), (-14, -44 + i * 26)], closed=False), stroke(C["panel_dk"], 4)) for i in range(4)],
             *lines, p=(0, 20))
    quill = an((0, [100, -20]), (20, [170, -26]), (40, [100, 6]), (60, [170, 0]), (80, [100, 32]), (100, [170, 26]),
               (IDLE, [100, -20]), (END, [100, -20]))
    c.shapes("quill", group(path([(0, 0), (30, -70), (46, -60)]), fill(C["orange"])),
             group(path([(0, 0), (40, -64)], closed=False), stroke(C["navy"], 2)), p=quill)
    c.save()


def svc_workshop():
    c = scene("svc-workshop")
    c.shapes("calendar", group(rect(180, 160, 16, p=(0, 10)), fill(C["white"]), stroke(C["panel_dk"], 2)),
             group(rect(180, 44, 16, p=(0, -58)), fill(C["orange"])),
             group(rect(12, 30, 6, p=(-50, -82)), rect(12, 30, 6, p=(50, -82)), fill(C["navy"])),
             *[group(rect(26, 22, 4, p=(-56 + (i % 4) * 37, 4 + (i // 4) * 34)), fill(C["panel"])) for i in range(8)])
    ring = an((0, 0), (20, 0), (60, 100), (108, 100), (IDLE, 0), (END, 100))
    c.shapes("circle-date", group(ell(40), stroke(C["orange"], 5), trim(ring)), p=(-19, 38))
    c.shapes("star", group(star(18, 8, 5), fill(C["gold"])), p=(-19, 38),
             s=an((0, [0, 0, 100]), (60, [0, 0, 100]), (72, [120, 120, 100]), (80, [100, 100, 100]),
                  (108, [100, 100, 100]), (IDLE, [0, 0, 100]), (END, [100, 100, 100])))
    sparkle(c, "sp", 120, -90, 10, C["gold"], 30)
    c.save()


# ---------------------------------------------------------------- photo scenes (long plain loops)
def cycle(op, *values):
    """Evenly spaced keyframes over a plain loop of `op` frames, returning to the first value."""
    n = len(values)
    keys = [(op * i / n, v) for i, v in enumerate(values)] + [(op, values[0])]
    return an(*keys)


def photo(c, file, embed, box=None, drift=((0, 0), (0, 0)), zoom=(104, 110)):
    """Full-bleed photo with a slow Ken Burns zoom and drift. Returns (layer index, embed scale) so overlays
    can be parented to it and positioned in the photo's own pixel coordinates (multiply by embed)."""
    im = Image.open(os.path.join(SRC, file)).convert("RGB")
    if box:
        im = im.crop(box)
    px = im.resize((round(im.width * embed), round(im.height * embed)), Image.LANCZOS)
    buf = io.BytesIO()
    px.save(buf, "WEBP", quality=80, method=6)
    aid = "img_%d" % len(c.assets)
    c.assets.append({"id": aid, "w": px.width, "h": px.height, "u": "", "e": 1,
                     "p": "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()})
    fit = max(c.w / px.width, c.h / px.height) * 100
    z0, z1 = zoom
    (dx0, dy0), (dx1, dy1) = drift
    ind = c._push({"ty": 2, "nm": "photo", "refId": aid, "ks": ks(
        a=(px.width / 2, px.height / 2),
        p=cycle(c.op, [dx0, dy0], [dx1, dy1]),
        s=cycle(c.op, [fit * z0 / 100, fit * z0 / 100], [fit * z1 / 100, fit * z1 / 100]))})
    return ind, embed, (box[0], box[1]) if box else (0, 0)


def on_photo(c, ph, name, x, y, *items, **k):
    """A shape layer pinned to the photo at photo pixel (x, y); items are drawn in photo pixels."""
    ind, e, (ox, oy) = ph
    k.setdefault("s", e * 100)
    return c.shapes(name, *items, parent=ind, p=((x - ox) * e, (y - oy) * e), **k)


def blink(op, period, duty=0.5, offset=0, lo=0, hi=100):
    keys, t = [], 0
    while t <= op:
        on = ((t + offset) % period) < period * duty
        keys.append((t, hi if on else lo))
        t += period * duty if on else period * (1 - duty)
        t = round(t)
    return {"a": 1, "k": [{"t": kk[0], "s": [kk[1]], "h": 1} for kk in keys]}


def screen(c, ph, name, box, color, lines=6, glow="#9FE7FF", start=0, speed=18):
    """Text lines typing onto a screen, a caret, a soft scan bar and a glow flicker inside `box`."""
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    op = c.op
    on_photo(c, ph, name + "-glow", x0 + w / 2, y0 + h / 2, group(rect(w, h, 6), fill(glow)),
             o=cycle(op, 6, 16, 8, 20, 6))
    gap = h / (lines + 1)
    items = []
    for i in range(lines):
        d = start + i * speed
        ln = w * (0.55 + 0.35 * ((i * 37) % 10) / 10)
        grow = an((0, [0, 100]), (d, [0, 100]), (d + speed * 0.8, [100, 100]), (op - 20, [100, 100]),
                  (op - 6, [0, 100]), (op, [0, 100]))
        items.append(group(rect(ln, max(2, gap * 0.16), 1, p=(ln / 2, 0)), fill(color, 70), s=grow, a=(0, 0),
                           p=(x0 + w * 0.08 - (x0 + w / 2), y0 + gap * (i + 1) - (y0 + h / 2))))
    on_photo(c, ph, name + "-text", x0 + w / 2, y0 + h / 2, *items)
    scan = cycle(op, [0, -h / 2 + 4], [0, h / 2 - 4])
    on_photo(c, ph, name + "-scan", x0 + w / 2, y0 + h / 2, group(rect(w * 0.96, max(4, h * 0.05), 2), fill("#FFFFFF", 22),
                                                                   p=scan))


def leds(c, ph, name, pts, color):
    for i, (x, y) in enumerate(pts):
        on_photo(c, ph, "%s%d" % (name, i), x, y, group(ell(9), fill(color)), group(ell(20), fill(color, 35)),
                 o=blink(c.op, 14 + (i * 7) % 23, 0.5, i * 5))


def hood_header():
    """The neighborhood banner at the top of every page: slow drift over the houses, clouds sailing
    across the sky, birds flying through, a warm sun glow and glints on the rooftops."""
    op = 600
    c = Comp("neighborhood-header", 1344, 340, op=op)
    ph = photo(c, "neighborhood.png", 1.0, box=(0, 0, 1344, 420), drift=((-20, 4), (20, -2)), zoom=(103, 108))
    # Sun glow, top right.
    c.shapes("sun", group(ell(260), fill("#FFE6A8", 12)), group(ell(140), fill("#FFF1C9", 18)),
             p=(520, -150), s=cycle(op, [100, 100], [118, 118]))
    # Clouds drift left to right, wrapping around.
    for i, (y, sc, spd, off) in enumerate([(-140, 80, 1, 0.0), (-115, 55, 1, 0.45), (-150, 45, 2, 0.7)]):
        xs = -872 + 1744 * off
        keys = []
        for k in range(spd + 1):
            pass
        cloud = group(ell(160, 60, p=(0, 0)), ell(110, 80, p=(-50, -18)), ell(120, 90, p=(40, -26)),
                      ell(90, 50, p=(95, 4)), fill("#FFFFFF", 45))
        # Position wraps: travel from xs to xs+1744*spd, hold modulo via two segments.
        t_wrap = op * (1 - off) / spd if spd == 1 else None
        if spd == 1:
            p = an((0, [xs, y]), (op * (1 - off), [872, y]), (op * (1 - off) + 0.01, [-872, y]), (op, [xs, y]))
            for f in p["k"]:
                f["o"], f["i"] = {"x": [0], "y": [0]}, {"x": [1], "y": [1]}
        else:
            half = op / 2
            p = an((0, [xs, y]), (half * (1 - off), [872, y]), (half * (1 - off) + 0.01, [-872, y]),
                   (half, [xs, y]), (half + half * (1 - off), [872, y]), (half + half * (1 - off) + 0.01, [-872, y]),
                   (op, [xs, y]))
            for f in p["k"]:
                f["o"], f["i"] = {"x": [0], "y": [0]}, {"x": [1], "y": [1]}
        c.shapes("cloud%d" % i, cloud, p=p, s=sc)
    # Birds glide across, flapping.
    for i, (y, d, sc) in enumerate([(-120, 40, 100), (-135, 70, 80), (-105, 330, 90), (-125, 350, 70)]):
        flap = {"a": 1, "k": [{"t": t, "s": [100, 100 if (t // 6) % 2 == 0 else 35], "h": 1} for t in range(0, op + 1, 6)]}
        bird = group(path([(-14, -6), (0, 2), (14, -6)], closed=False), stroke("#3B2A1E", 3), s=flap)
        p = an((0, [-700, y]), (d, [-700, y]), (d + 240, [720, y - 40]), (op, [720, y - 40]))
        for f in p["k"]:
            f["o"], f["i"] = {"x": [0], "y": [0]}, {"x": [1], "y": [1]}
        c.shapes("bird%d" % i, bird, p=p, s=sc)
    # Glints on rooftops and windows (photo coordinates).
    for i, (x, y, d) in enumerate([(590, 300, 30), (1015, 330, 160), (300, 350, 290), (880, 260, 420), (1180, 300, 520),
                                   (450, 250, 220)]):
        sc = an((0, [0, 0]), (d, [0, 0]), (d + 12, [100, 100]), (d + 26, [0, 0]), (op, [0, 0]))
        on_photo(c, ph, "glint%d" % i, x, y, group(star(16), fill("#FFFFFF"), s=sc))
    c.save()


def photo_equipment():
    c = Comp("photo-equipment", 1200, 904, op=240)
    ph = photo(c, "photo-equipment.png", 0.75, drift=((-10, 0), (10, -6)))
    screen(c, ph, "crt", (455, 195, 705, 405), "#7CF29A", lines=7, glow="#B8FFD0")
    screen(c, ph, "blue", (850, 40, 1130, 290), "#FFFFFF", lines=6, glow="#7FB3FF", start=30)
    screen(c, ph, "left", (15, 80, 175, 450), "#4C6A9E", lines=8, glow="#FFFFFF", start=15, speed=14)
    leds(c, ph, "led", [(765, 183), (790, 183), (815, 183), (840, 183), (740, 490), (760, 490), (553, 490)], "#FF5A3C")
    c.save()


def photo_tech():
    c = Comp("photo-tech", 1200, 904, op=240)
    ph = photo(c, "photo-tech.png", 0.75, drift=((8, 0), (-10, -6)))
    screen(c, ph, "code", (945, 165, 1160, 430), "#5CFF8F", lines=9, glow="#6BFFB0", speed=12)
    screen(c, ph, "wave", (670, 140, 895, 375), "#FF7AC8", lines=6, glow="#9FD7FF", start=20)
    screen(c, ph, "grid", (415, 140, 630, 330), "#7FE7FF", lines=6, glow="#9FD7FF", start=40)
    leds(c, ph, "led", [(450, 370), (520, 380), (590, 390), (700, 410), (760, 420), (980, 470), (1030, 480),
                        (1060, 520), (230, 360)], "#FFC93C")
    c.save()


def photo_typing():
    c = Comp("photo-typing", 1200, 904, op=240)
    ph = photo(c, "photo-typing.png", 0.75, drift=((-8, 4), (10, -4)))
    screen(c, ph, "doc", (790, 340, 950, 525), "#3A5FA8", lines=7, glow="#FFFFFF", speed=14)
    screen(c, ph, "doc2", (1000, 370, 1115, 570), "#3A5FA8", lines=7, glow="#FFFFFF", start=40, speed=14)
    screen(c, ph, "side", (25, 290, 118, 355), "#FFFFFF", lines=3, glow="#8FE3FF", start=60)
    leds(c, ph, "led", [(880, 235), (905, 235), (930, 235), (1000, 612), (1020, 612)], "#3CFF7A")
    c.save()


def photo_professional():
    c = Comp("photo-professional", 1200, 904, op=240)
    ph = photo(c, "photo-professional.png", 0.75, drift=((10, 0), (-8, -6)))
    screen(c, ph, "crt", (505, 190, 695, 340), "#7CF29A", lines=6, glow="#C9FFE0")
    screen(c, ph, "pink", (205, 270, 360, 560), "#FF8FB8", lines=8, glow="#B5C8FF", start=25, speed=14)
    screen(c, ph, "device", (1062, 362, 1112, 392), "#FFFFFF", lines=2, glow="#9FD7FF", start=60)
    leds(c, ph, "led", [(548, 467), (575, 467), (1120, 420)], "#FF5A3C")
    c.save()


# ---------------------------------------------------------------- home hero: the thinking man and his clouds
def hero(name, w, h, left, right, man):
    """left/right: (cx, cy, width) for each cloud; man: (cx, bottom, width). Coordinates from the centre.
    The man breathes and sways, thought dots rise from his head to each cloud in turn, the clouds bob and
    swell as he 'thinks' them, and a lightbulb pops on when the idea lands."""
    op = 240
    c = Comp(name, w, h, op=op)
    # Clouds, each swelling while its thought dots arrive.
    for (cx, cy, cw), file, ph, grow in ((left, "cloud-left.png", 0, 40), (right, "cloud-right.png", 1, 160)):
        im = Image.open(os.path.join(SRC, file))
        sc = cw / im.width * 100
        bob = cycle(op, [cx, cy], [cx + 6, cy - 12], [cx, cy - 4], [cx - 6, cy - 14]) if ph == 0 else \
            cycle(op, [cx, cy - 10], [cx - 6, cy], [cx, cy - 14], [cx + 6, cy - 2])
        swell = an((0, [100, 100]), (grow, [100, 100]), (grow + 10, [106, 106]), (grow + 22, [99, 99]),
                   (grow + 32, [101, 101]), (op, [100, 100]))
        c.image(file[:-4], file, (cw, cw), p=bob, s=swell, r=cycle(op, -1.5 if ph == 0 else 1.5, 0,
                                                                     1.5 if ph == 0 else -1.5, 0))
    mx, mb, mw = man
    mh = mw * 205 / 197
    head = (mx + mw * 0.02, mb - mh * 0.86)
    # Thought dots: three rising toward the left cloud, then three toward the right one.
    for side, (tx, ty, _), d0 in ((0, left, 0), (1, right, 120)):
        for i in range(3):
            t0 = d0 + i * 10
            f = (i + 1) / 4
            px, py = head[0] + (tx - head[0]) * f * 0.85, head[1] + (ty + 60 - head[1]) * f
            r = 10 + i * 6
            pos = an((0, [head[0], head[1]]), (t0, [head[0], head[1]]), (t0 + 16, [px, py]), (op, [px, py]))
            o = an((0, 0), (t0, 0), (t0 + 8, 100), (t0 + 70, 100), (t0 + 86, 0), (op, 0))
            c.shapes("dot%d%d" % (side, i), group(ell(r * 2), fill("#FFFFFF", 92), stroke("#9EC3E6", 3)),
                     p=pos, o=o)
    # The man: breathing and a gentle sway from the hips.
    c.image("man", "thinking-man-top.png", (mw, mh), a=(98.5, 205), p=(mx, mb),
            s=cycle(op, [100, 100], [100.6, 101.8], [100, 100], [100.6, 101.8]),
            r=cycle(op, 0, -1.6, 0, 1.2))
    # Glint on his glasses.
    gx, gy = mx + mw * (0.02 - 0.5 + 0.5), mb - mh * 0.77
    for i, d in enumerate((70, 190)):
        sc = an((0, [0, 0]), (d, [0, 0]), (d + 8, [100, 100]), (d + 18, [0, 0]), (op, [0, 0]))
        c.shapes("glint%d" % i, group(star(mw * 0.05), fill("#FFFFFF"), s=sc), p=(gx - mw * 0.06 + i * mw * 0.14, gy))
    # Lightbulb pops on above his head when the second thought lands.
    bx, by = head[0] - mw * 0.62, head[1] + mh * 0.12
    on = an((0, [0, 0]), (176, [0, 0]), (186, [118, 118]), (194, [96, 96]), (200, [100, 100]),
            (226, [100, 100]), (236, [0, 0]), (op, [0, 0]))
    rays = [group(rect(5, 16, 3, p=(0, -44)), fill(C["gold"]), r=a) for a in range(-75, 76, 30)]
    c.shapes("bulb", group(ell(90), fill("#FFE58A", 35), s=cycle(op, [90, 90], [115, 115])),
             *rays,
             group(rect(18, 12, 3, p=(0, 24)), fill("#8C8C8C")),
             group(ell(36, 38, p=(0, 2)), fill("#FFD84A")),
             group(ell(12, 10, p=(-7, -6)), fill("#FFFFFF", 80)),
             p=(bx, by), s=on, r=an((0, 0), (176, -20), (190, 8), (200, 0), (op, 0)))
    for i, (x, y, d) in enumerate(((-0.62, -0.75, 20), (0.6, -0.55, 95), (-0.55, -0.2, 150), (0.66, -0.95, 210))):
        sparkle_loop(c, "sp%d" % i, mx + x * mw, mb - mh + y * mh * 0.4, 9, C["gold"], d, op)
    c.save()


def linear(prop):
    for f in prop["k"]:
        if "o" in f:
            f["o"], f["i"] = {"x": [0], "y": [0]}, {"x": [1], "y": [1]}
    return prop


# ---------------------------------------------------------------- portal strip: night city traffic
# Real Rolls-Royce photos (cut out of their backgrounds, see design/lottie-src/city-traffic/) drive in
# two-way traffic on a four-lane avenue, in front of a neon city drawn as vector art (crisp at any size)
# after the night-city picture the owner chose.
TRAFFIC = os.path.join(SRC, "city-traffic")

# face: which way the car points in its photo. lamps: headlight spots as fractions of the cut-out box.
CARS = {
    "black-cullinan": ("L", [(0.06, 0.36), (0.30, 0.35)]),
    "camargue": ("L", [(0.03, 0.36), (0.10, 0.38)]),
    "grey-cullinan": ("L", [(0.06, 0.40), (0.42, 0.40)]),
    "phantom": ("L", [(0.06, 0.34), (0.16, 0.36)]),
    "sweptail-top": ("L", [(0.02, 0.50)]),
    "antique-yellow": ("R", [(0.70, 0.32), (0.86, 0.36)]),
    "green-vintage": ("R", [(0.70, 0.22), (0.82, 0.24)]),
    "silver-coupe": ("R", [(0.80, 0.33), (0.95, 0.34)]),
    "spectre": ("R", [(0.66, 0.50), (0.94, 0.62)]),
}


# The antique and the frontal Cullinan look the wrong size at a shared height; even them out.
SIZE = {"antique-yellow": 1.3, "grey-cullinan": 0.95}


def gfill(stops, s, e, radial=False, o=100):
    """Gradient fill. stops: [(offset 0-1, hex)], s/e: start and end points."""
    k = []
    for off, h in stops:
        r, g, b, _ = rgba(h)
        k += [off, r, g, b]
    return {"ty": "gf", "o": st(o), "r": 1, "t": 2 if radial else 1, "g": {"p": len(stops), "k": st(k)},
            "s": st(list(s)), "e": st(list(e)), "h": st(0), "a": st(0)}


def night_grade(im, far=False):
    """Make a daylight photo sit in the neon night: darker, cooler, with a violet cast."""
    import numpy as np
    a = np.asarray(im.convert("RGBA")).astype("float32")
    rgb = a[..., :3] / 255
    tint = np.array([0.86, 0.80, 1.0]) if not far else np.array([0.78, 0.72, 0.98])
    rgb = (rgb ** 1.12) * tint * (0.86 if not far else 0.74)
    rgb += np.array([0.035, 0.0, 0.06])  # violet lift in the shadows
    a[..., :3] = np.clip(rgb, 0, 1) * 255
    return Image.fromarray(a.astype("uint8"), "RGBA")


def add_asset(c, im, q=86):
    buf = io.BytesIO()
    im.save(buf, "WEBP", quality=q, method=6)
    aid = "img_%d" % len(c.assets)
    c.assets.append({"id": aid, "w": im.width, "h": im.height, "u": "", "e": 1,
                     "p": "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()})
    return aid


def hood_portal():
    import random
    rnd = random.Random(7)
    W, H, op = 1920, 420, 900
    c = Comp("neighborhood-portal-hood", W, H, op=op)
    hx, hy = W / 2, H / 2  # layers on the root null are placed from the centre

    def at(x, y):
        return (x - hx, y - hy)

    HORIZON, RAIL, ROAD_END = 204, 220, H

    # Sky, stars and the moon.
    c.shapes("sky", group(rect(W, H, p=(0, 0)), gfill([(0, "#0B0524"), (0.55, "#2A0F5C"), (1, "#5A1C8E")], (0, -hy), (0, RAIL - hy))))
    for i in range(140):
        x, y = rnd.uniform(0, W), rnd.uniform(4, 200)
        size = rnd.choice([1.6, 2, 2.4, 3])
        color = rnd.choice(["#FFFFFF", "#F3B8FF", "#B9E8FF", "#E3A4FF"])
        if i % 4 == 0:
            d = rnd.randint(1, op - 50)
            o = an((0, 30), (d, 30), (d + 20, 100), (d + 45, 30), (op, 30))
            c.shapes("star%d" % i, group(ell(size), fill(color, o)), p=at(x, y))
        else:
            c.shapes("star%d" % i, group(ell(size), fill(color, rnd.choice([45, 70, 90]))), p=at(x, y))
    mx, my = 1240, 78
    halo = cycle(op, 100, 112, 100, 106)
    c.shapes("moon", group(ell(190), fill("#FFE9B8", 6)), group(ell(130), fill("#FFE9B8", 12)),
             group(ell(92), fill("#FFE9B8", 22)), group(ell(64), fill("#FFF1C9")),
             group(ell(16), fill("#F1D79C", 60), p=(-10, -6)), group(ell(10), fill("#F1D79C", 50), p=(12, 10)),
             p=at(mx, my), s=an(*[(t, [v, v]) for t, v in zip((0, op / 2, op), (100, 106, 100))]))

    # Buildings: three rows, back to front, in the neon palette of the picture.
    def tower(name, x, w, h, top, bot, edge, lights, base=RAIL + 6, blink_n=0, crown=None):
        y0 = base - h
        items = [group(rect(w, h, p=(0, h / 2)), gfill([(0, top), (1, bot)], (0, 0), (0, h)))]
        items.append(group(rect(3, h, p=(w / 2 - 1.5, h / 2)), fill(edge, 85)))
        items.append(group(rect(w, 3, p=(0, 1.5)), fill(edge, 95)))
        if crown:
            items.append(group(rect(w * 0.55, 10, p=(0, -5)), fill(crown)))
            items.append(group(rect(w * 0.55 + 10, 16, p=(0, -5)), fill(crown, 25)))
        cols = max(2, int(w // 16))
        rows = max(3, int(h // 18))
        lit = []
        for r_ in range(rows):
            for k in range(cols):
                if rnd.random() < lights:
                    lit.append((-w / 2 + (k + 0.5) * w / cols, 12 + r_ * (h - 18) / rows))
        stripe = rnd.random() < 0.35
        for (lx, ly) in lit:
            col = rnd.choice(["#FFD98A", "#FF9BE8", "#8FF0FF", "#FFFFFF", "#FFB36B"])
            ww = (w / cols) * (0.75 if stripe else 0.45)
            items.append(group(rect(ww, 4 if stripe else 6, 1, p=(lx, ly)), fill(col, rnd.choice([70, 85, 100]))))
        c.shapes(name, *items, p=at(x, y0))
        # A few windows switch on and off.
        for b in range(blink_n):
            lx = x - w / 2 + rnd.uniform(0.15, 0.85) * w
            ly = y0 + rnd.uniform(0.1, 0.8) * h
            dur = rnd.randint(120, 400)
            s0 = rnd.randint(1, op - dur - 3)
            o = an((0, 0), (s0, 0), (s0 + 1, 100), (s0 + dur, 100), (s0 + dur + 1, 0), (op, 0))
            c.shapes("%s-blink%d" % (name, b), group(rect(w / cols * 0.5, 6, 1), fill(rnd.choice(["#FFE29A", "#9FF4FF", "#FFA3EC"]), o)), p=at(lx, ly))

    back = [("#2B1A6E", "#1C0F4A", "#5B4BD8"), ("#231458", "#160A3A", "#7A4CE0"), ("#1E2470", "#120E40", "#3FA8FF")]
    x = -20
    while x < W + 60:
        w = rnd.uniform(46, 96)
        t, b, e = rnd.choice(back)
        tower("back%d" % int(x), x + w / 2, w, rnd.uniform(70, 150), t, b, e, 0.10)
        x += w + rnd.uniform(-6, 4)
    mid = [("#FF6FD8", "#7A2CD6", "#FFC2F2"), ("#36D6FF", "#3A2AA8", "#C9F6FF"), ("#9B5CFF", "#3B1A8A", "#E3CCFF"),
           ("#FF7FA8", "#6A2AB8", "#FFD0E0"), ("#2EE6C8", "#1F3D8F", "#B8FFF4"), ("#5A7BFF", "#2A1A7E", "#CFD9FF")]
    x = 10
    i = 0
    while x < W:
        w = rnd.uniform(70, 130)
        t, b, e = mid[i % len(mid)]
        h = rnd.uniform(110, 200)
        if abs(x - mx) < 140:  # keep the moon clear
            h = rnd.uniform(70, 110)
        tower("mid%d" % i, x + w / 2, w, h, t, b, e, 0.32, blink_n=2,
              crown=rnd.choice([None, None, "#FFE27A", "#8FF0FF"]))
        x += w + rnd.uniform(30, 120)
        i += 1
    # Tall towers that run off the top, like the corner towers in the picture.
    for j, (x, w, t, b, e) in enumerate([(70, 150, "#4D57FF", "#2A1A8E", "#9FE7FF"), (470, 110, "#FF6FD8", "#6E22C4", "#FFD3F5"),
                                         (960, 120, "#3FD4FF", "#2B2FB0", "#D6FAFF"), (1560, 160, "#8F5BFF", "#3A1890", "#F0CCFF"),
                                         (1850, 140, "#36D6FF", "#2B32B8", "#CFF7FF")]):
        tower("tall%d" % j, x, w, rnd.uniform(215, 245), t, b, e, 0.38, blink_n=3)

    # Neon railing along the far side of the avenue, with curved street lamps.
    rail = [group(rect(W, RAIL - HORIZON + 14, p=(0, 0)), fill("#2A0F66", 92)),
            group(rect(W, 4, p=(0, -(RAIL - HORIZON + 14) / 2)), fill("#FF7BEA")),
            group(rect(W, 10, p=(0, -(RAIL - HORIZON + 14) / 2)), fill("#FF7BEA", 25)),
            group(rect(W, 3, p=(0, (RAIL - HORIZON + 14) / 2 - 1)), fill("#B98CFF", 80))]
    for k in range(0, W + 1, 64):
        rail.append(group(rect(3, RAIL - HORIZON + 14, p=(k - W / 2, 0)), fill("#D79BFF", 55)))
    c.shapes("railing", *rail, p=at(W / 2, (HORIZON + RAIL) / 2 + 2))

    # The avenue.
    c.shapes("road", group(rect(W, ROAD_END - RAIL, p=(0, 0)),
                           gfill([(0, "#3B1C8C"), (0.5, "#4E27B0"), (1, "#6A3BD6")], (0, -(ROAD_END - RAIL) / 2), (0, (ROAD_END - RAIL) / 2))),
             group(rect(W, 4, p=(0, -(ROAD_END - RAIL) / 2 + 2)), fill("#8E5BFF", 70)),
             p=at(W / 2, (RAIL + ROAD_END) / 2))
    marks = [rect(W, 2.6, p=(0, -3)), rect(W, 2.6, p=(0, 3))]
    for y in (284, 374):
        marks += [rect(46, 3, 1.5, p=(k - W / 2, y - 328)) for k in range(10, W, 110)]
    c.shapes("lanes", group(*marks, fill("#F4ECFF", 78)), p=at(W / 2, 328))

    # Street lamps on the railing, each pooling light on the road.
    for k, lx in enumerate(range(150, W, 330)):
        flick = cycle(op, 100, 80, 100, 90) if k % 2 else 100
        c.shapes("lamp-pool%d" % k, group(ell(300, 46), fill("#7FE8FF", 10)), group(ell(170, 26), fill("#9FF0FF", 12)), p=at(lx + 52, RAIL + 34))
        pole = group(path([(0, 0), (0, -92), (10, -112), (34, -118), (52, -112)], closed=False,
                          smooth=[((0, 0), (0, 0)), ((0, 0), (0, -14)), ((-6, 6), (8, -5)), ((-10, 0), (8, 0)), ((-6, -3), (0, 0))]),
                     stroke("#2A1460", 5))
        head = [group(ell(64, 26), fill("#7FE8FF", 14), p=(52, -110), o=flick),
                group(ell(34, 14), fill("#9FF0FF", 40), p=(52, -110), o=flick),
                group(ell(18, 7), fill("#F2FDFF"), p=(52, -110))]
        c.shapes("lamp%d" % k, pole, *head, p=at(lx, HORIZON + 4))

    # A soft violet haze where the far lanes meet the railing, for depth.
    c.shapes("haze", group(rect(W, 40, p=(0, 0)), gfill([(0, "#5A1C8E"), (1, "#3B1C8C")], (0, -20), (0, 20), o=30)), p=at(W / 2, RAIL + 12))
    # Traffic. Far lanes head left, near lanes head right; each lane loops a whole number of times.
    graded = {}
    for name, (face, lamps) in CARS.items():
        im = Image.open(os.path.join(TRAFFIC, "cut", name + ".png")).convert("RGBA")
        im = im.resize((round(im.width * 150 / im.height), 150), Image.LANCZOS)
        aid = add_asset(c, night_grade(im), q=82)
        graded[name] = (aid, aid, im.width, im.height, face, lamps)

    left = ["black-cullinan", "camargue", "phantom", "sweptail-top", "grey-cullinan"]
    right = ["spectre", "green-vintage", "silver-coupe", "antique-yellow", "camargue", "black-cullinan", "phantom"]
    lanes = [  # (bottom y, car height, direction, passes per loop, cars, pool, far-grade)
        (262, 40, -1, 1, 8, left, True),
        (306, 50, -1, 2, 7, ["phantom", "grey-cullinan", "black-cullinan", "camargue"], True),
        (352, 62, 1, 2, 6, right, False),
        (394, 74, 1, 3, 5, right[3:] + right[:3], False),
    ]
    span_a, span_b = -320, W + 320
    span = span_b - span_a
    for li, (by, ch, d, passes, n, pool, far) in enumerate(lanes):
        for k in range(n):
            name = pool[k % len(pool)]
            aid_n, aid_f, iw, ih, face, lamps = graded[name]
            s = ch * SIZE.get(name, 1) / ih * 100
            flip = (face == "L") != (d < 0)
            phase = (k + rnd.uniform(-0.1, 0.1)) / n

            def xpos(u):
                return span_a + u * span if d > 0 else span_b - u * span

            # Keyframes: glide linearly, jump back (off screen) each time the car leaves.
            keys, t = [], 0.0
            u0 = phase
            wraps = sorted({(m - u0) / passes * op for m in range(1, passes + 2) if 0 < (m - u0) / passes * op < op})
            keys.append({"t": 0, "s": [xpos(u0) - hx, by - hy, 0]})
            for tw in wraps:
                keys.append({"t": tw, "s": [xpos(1.0) - hx, by - hy, 0], "h": 1})
                keys.append({"t": tw + 0.01, "s": [xpos(0.0) - hx, by - hy, 0]})
            u_end = u0 + passes
            keys.append({"t": op, "s": [xpos(u_end - math.floor(u_end)) - hx, by - hy, 0]})
            for kf in keys:
                if "h" not in kf:
                    kf["o"], kf["i"] = {"x": [0], "y": [0]}, {"x": [1], "y": [1]}
            pos = {"a": 1, "k": keys}
            front = 0 if face == "L" else iw
            sgn = -1 if face == "L" else 1
            # Shadow and headlight beam on the road, under the car.
            base = len(c.layers) + 1
            car_ind = base + 1
            beam = c.shapes("beam-%d-%d" % (li, k),
                            group(ell(iw * 0.9, iw * 0.13, p=(front + sgn * iw * 0.42, ih * 0.97)), fill("#FFF6D8", 9)),
                            group(ell(iw * 0.55, iw * 0.08, p=(front + sgn * iw * 0.26, ih * 0.97)), fill("#FFF6D8", 12)),
                            group(ell(iw * 0.96, iw * 0.07, p=(iw / 2, ih * 0.985)), fill("#0A0320", 60)),
                            parent=car_ind)
            c._push({"ty": 2, "nm": "car-%d-%d-%s" % (li, k, name), "refId": aid_f if far else aid_n,
                     "ks": ks(a=(iw / 2, ih), p=pos, s=(-s if flip else s, s, 100))})
            assert c.layers[-1]["ind"] == car_ind
            glow = []
            for (fx, fy) in lamps:
                glow += [group(ell(ih * 0.30), fill("#FFF3C4", 14), p=(fx * iw, fy * ih)),
                         group(ell(ih * 0.13), fill("#FFF8E0", 45), p=(fx * iw, fy * ih)),
                         group(ell(ih * 0.055), fill("#FFFFFF", 95), p=(fx * iw, fy * ih))]
            c.shapes("lights-%d-%d" % (li, k), *glow, parent=car_ind)

    c.save()

    # Into the portal app, with a still frame for before the animation loads.
    portal = os.environ.get("PORTAL_DIR")
    if portal:
        os.replace(os.path.join(OUT, c.name + ".json"), os.path.join(portal, "public", "lottie", c.name + ".json"))


def sparkle_loop(c, name, x, y, size, color, d, op):
    sc = an((0, [0, 0]), (d, [0, 0]), (d + 12, [100, 100]), (d + 26, [0, 0]), (op, [0, 0]))
    c.shapes(name, group(star(size), fill(color), s=sc, r=an((0, 0), (op, 180))), p=(x, y))


def hero_desktop():
    hero("hero-man", 1100, 520, left=(-330, -150, 440), right=(330, -95, 440), man=(0, 203, 300))


if __name__ == "__main__":
    import sys
    if len(sys.argv) > 1:
        for n in sys.argv[1:]:
            globals()[n]()
        sys.exit()
    for build in (home_invest, home_portal, home_key, home_insurance, home_support, svc_website, svc_logo,
                  svc_product, svc_apparel, svc_social, svc_print, svc_business_plan, svc_package,
                  svc_contracts, svc_consultant, svc_broker, svc_ghostwriter, svc_workshop, hood_header,
                  photo_equipment, photo_tech, photo_typing, photo_professional, hero_desktop):
        build()
