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


ORDER = {"tm": 1, "st": 2, "fl": 3}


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
    def __init__(self, name, w, h):
        self.name, self.w, self.h = name, w, h
        self.layers, self.assets = [], []
        # Null layer that carries the hover pop for the whole scene.
        self.root = 1
        self.layers.append({
            "ddd": 0, "ind": 1, "ty": 3, "nm": "hover-pop", "sr": 1, "ao": 0,
            "ks": ks(p=(w / 2, h / 2), a=(0, 0),
                     s=an((0, [100, 100, 100]), (IDLE, [100, 100, 100]), (IDLE + 9, [109, 109, 100]),
                          (IDLE + 18, [97, 97, 100]), (END, [100, 100, 100])),
                     r=an((0, 0), (IDLE, 0), (IDLE + 8, -4), (IDLE + 16, 3), (END, 0))),
            "ip": 0, "op": END, "st": 0, "bm": 0,
        })

    def _push(self, layer):
        layer.update({"ddd": 0, "ind": len(self.layers) + 1, "parent": self.root, "sr": 1, "ao": 0,
                      "ip": 0, "op": END, "st": 0, "bm": 0})
        # Children of the null are positioned relative to the scene centre.
        self.layers.append(layer)

    def shapes(self, name, *items, **k):
        # Items are listed back-to-front; Lottie wants top-first.
        self._push({"ty": 4, "nm": name, "shapes": list(reversed(items)), "ks": ks(**k)})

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
        doc = {"v": "5.12.2", "fr": FR, "ip": 0, "op": END, "w": self.w, "h": self.h, "nm": self.name,
               "ddd": 0, "assets": self.assets, "layers": list(reversed(self.layers)),
               "markers": [{"tm": 0, "cm": "idle", "dr": IDLE}, {"tm": IDLE, "cm": "hover", "dr": END - IDLE}]}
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
    # Seeds fall from the fingertips (lower-left of the hand) on staggered timers.
    c.image("hand", "seed-hand.png", (210, 210), p=(20, -20),
            r=loop([0, -5]), s=an((0, [100, 100]), (IDLE, [100, 100]), (END, [100, 100])))
    for i, (x, d) in enumerate([(-62, 0), (-50, 40), (-70, 80)]):
        y = an((0, [x, 40]), (d, [x, 40]), (d + 34, [x + 6, 132]), (d + 35, [x, 40]), (IDLE, [x, 40]),
               (IDLE + 1, [x, 40]), (END, [x + 8, 132]))
        o = an((0, 0), (d, 0), (d + 4, 100), (d + 28, 100), (d + 34, 0), (IDLE, 0), (IDLE + 2, 100), (END, 0))
        c.shapes("seed%d" % i, group(ell(11, 15), fill(C["seed"]), stroke("#8A5A1E", 1.5)), p=y, o=o)
    # A sprout grows where the seeds land.
    sprout = an((0, [0, 0]), (60, [0, 0]), (90, [100, 100]), (112, [100, 100]), (IDLE, [0, 0]),
                (IDLE + 10, [120, 120]), (END, [100, 100]))
    c.shapes("sprout",
             group(path([(0, 0), (0, -26)], closed=False), stroke(C["green"], 4)),
             group(ell(18, 10, p=(-9, -26)), fill(C["green"]), r=-25, p=(0, 0)),
             group(ell(18, 10, p=(9, -30)), fill("#62C877"), r=25, p=(0, 0)),
             p=(-58, 136), s=sprout)
    sparkle(c, "sp1", 96, -96, 10, C["gold"], 10)
    sparkle(c, "sp2", -100, -70, 7, "#FFFFFF", 55)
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
    c = Comp("svc-website", W, H)
    c.shapes("backdrop", group(ell(250), fill(C["panel_dk"], 40)), s=loop([[100, 100], [104, 104]]))
    c.image("builder", "web-builder.png", (330, 270), p=loop([[0, 0], [0, -5]]))
    # A cursor clicks the search card, and a progress bar fills along the page.
    c.shapes("progress",
             group(rect(120, 8, 4), fill(C["white"])),
             group(rect(120, 8, 4), fill(C["orange"]),
                   s=an((0, [0, 100]), (90, [100, 100]), (110, [100, 100]), (IDLE, [0, 100]), (END, [100, 100])),
                   a=(-60, 0), p=(-60, 0)),
             p=(-70, 118))
    sparkle(c, "sp1", 150, -110, 10, C["gold"], 20)
    sparkle(c, "sp2", -160, -70, 8, C["orange"], 70)
    c.save()


def svc_logo():
    c = scene("svc-logo")
    draw = an((0, 0), (60, 100), (100, 100), (110, 100), (IDLE, 0), (END, 100))
    c.shapes("artboard", panel(190, 170, 18), group(rect(190, 26, 12, p=(0, -72)), fill(C["navy"])),
             group(ell(8, p=(-80, -72)), ell(8, p=(-68, -72)), ell(8, p=(-56, -72)), fill(C["orange"])))
    c.shapes("mark", group(ell(92), stroke(C["orange"], 9), trim(draw)),
             group(star(26, 11, 5), fill(C["gold"]),
                   s=an((0, [0, 0]), (55, [0, 0]), (70, [115, 115]), (80, [100, 100]), (110, [100, 100]),
                        (IDLE, [0, 0]), (END, [100, 100]))), p=(0, 12))
    pen = an((0, [46, 12]), (15, [0, 58]), (30, [-46, 12]), (45, [0, -34]), (60, [46, 12]), (110, [46, 12]),
             (IDLE, [46, 12]), (END, [46, 12]))
    c.shapes("pen", group(path([(0, 0), (8, -26), (20, -22)]), fill(C["navy"]),
                          r=20), group(rect(10, 54, 3, p=(14, -50)), fill(C["gold"]), r=20), p=pen)
    sparkle(c, "sp", 120, -100, 10, C["gold"], 70)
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


if __name__ == "__main__":
    for build in (home_invest, home_portal, home_key, home_insurance, home_support, svc_website, svc_logo,
                  svc_product, svc_apparel, svc_social, svc_print, svc_business_plan, svc_package,
                  svc_contracts, svc_consultant, svc_broker, svc_ghostwriter, svc_workshop):
        build()
