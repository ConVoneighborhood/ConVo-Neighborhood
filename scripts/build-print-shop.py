"""Builds public/lottie/print-shop.json from the print shop photo (design/lottie-src/print-shop.jpg).

Used by every Print Design + Branding spot and the loyalty offer. A 6 second plain loop (no hover pop):
the poster keeps feeding out of the printer, the print head races, printed sheets fly off and land,
and each paper stack is cut into slabs that squash and spring when a sheet hits it.

Needs: pip install opencv-python-headless numpy pillow
Run:   python3 scripts/build-print-shop.py
"""
import base64, importlib.util, io, math, os, random

import cv2
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("bl", os.path.join(HERE, "build-lotties.py"))
bl = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bl)
group, rect, ell, path, star, fill, stroke, st, ks = (
    bl.group, bl.rect, bl.ell, bl.path, bl.star, bl.fill, bl.stroke, bl.st, bl.ks)

OP, W, H = 180, 800, 600
SRC = cv2.cvtColor(cv2.imread(os.path.join(bl.SRC, "print-shop.jpg")), cv2.COLOR_BGR2RGB)
PX0, PY0, PX1, PY1 = 0, 130, 640, 760          # part of the photo kept as the backdrop
CX, CY = 320, 417                              # photo pixel at the centre of the frame
random.seed(7)


def lin(keys):
    """Baked keyframes, straight lines between them; drops keys that sit on a straight line."""
    out = []
    for t, v in keys:
        v = [round(float(x), 1 if abs(float(x)) > 20 else 2) for x in (v if isinstance(v, (list, tuple)) else [v])]
        if len(out) >= 2 and out[-1][1] == v and out[-2][1] == v:
            out[-1] = (t, v)
        else:
            out.append((t, v))
    k = [{"t": t, "s": v, "o": {"x": .5, "y": .5}, "i": {"x": .5, "y": .5}} for t, v in out]
    k[-1] = {"t": out[-1][0], "s": out[-1][1]}
    return {"a": 1, "k": k}


def bake(f, step=3, a=0, b=OP):
    ts = sorted(set(list(range(a, b, step)) + [b]))
    return lin([(t, f(t)) for t in ts])


c = bl.Comp("print-shop", W, H, op=OP)


def asset(rgba, q=82):
    im = Image.fromarray(rgba)
    buf = io.BytesIO()
    im.save(buf, "WEBP", quality=q, method=6)
    aid = "img_%d" % len(c.assets)
    c.assets.append({"id": aid, "w": im.width, "h": im.height, "u": "", "e": 1,
                     "p": "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()})
    return aid


def img(name, aid, parent, mask=None, ip=0, op=OP, **k):
    ind = c._push({"ty": 2, "nm": name, "refId": aid, "ks": ks(**k)}, parent)
    lay = c.layers[-1]
    lay["ip"], lay["op"] = ip, op
    return ind


# ---------------------------------------------------------------- timing: one landing every 22.5 frames
STACK_ORDER = [2, 0, 3, 1, 2, 0, 1, 3]
LAND = [(12 + i * OP / 8, s) for i, s in enumerate(STACK_ORDER)]


def since(t, t0):
    return (t - t0) % OP


def spring(d):
    """Squash on impact, then a big springy fan that settles."""
    if d > 75:
        return 0
    return -0.32 * math.exp(-d / 3) * (d < 14) + math.sin(min(1, max(0, d - 2) / 9) * math.pi / 2) * \
        math.exp(-max(0, d - 11) / 15) * (0.72 + 0.28 * math.cos(max(0, d - 11) * 0.42)) * (d > 2)


def lift(s, t):
    v = sum(spring(since(t, tl)) for tl, n in LAND if n == s)
    v += 0.35 * sum(spring(since(t, tl + 4)) for tl, n in LAND if abs(n - s) == 1)   # neighbours get shaken
    return max(-.35, min(1.25, v))


# ---------------------------------------------------------------- camera: drift, punch-ins and impact shake
def cam(t):
    w = 2 * math.pi * t / OP
    hit = sum(math.exp(-since(t, tl) / 4) for tl, _ in LAND)
    z = 1.25 * (1.125 + 0.05 * math.sin(w) + 0.035 * hit)
    room = 320 * z - 400
    x = math.sin(w + .8) * min(22, room - 6) + math.sin(t * 2.1) * 3 * hit
    x = max(-room + 1, min(room - 1, x))
    y = 16 * math.cos(w * 2) + math.cos(t * 2.7) * 5 * hit
    return z, x, y


camera = c._push({"ty": 3, "nm": "camera", "ks": ks(
    a=(CX, CY), p=bake(lambda t: [cam(t % OP)[1], cam(t % OP)[2], 0], 2),
    s=bake(lambda t: [cam(t % OP)[0] * 100] * 2 + [100], 2))})
plate = asset(SRC[PY0:PY1, PX0:PX1], 72)
img("photo", plate, camera, p=(PX0, PY0))


# ---------------------------------------------------------------- the poster feeding out of the printer
def warp(quad, w, h):
    m = cv2.getPerspectiveTransform(np.float32(quad), np.float32([(0, 0), (w, 0), (w, h), (0, h)]))
    return cv2.warpPerspective(SRC, m, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


TW = 280
up = warp([(373, 251), (610, 252), (553, 347), (284, 352)], TW, 134)
lo = warp([(280, 356), (548, 352), (547, 457), (277, 452)], TW, 100)
tex = np.vstack([up, lo]).astype(np.float32)
P = tex.shape[0]
for i in range(18):                              # blend the ends to one yellow so the roll never shows a seam
    a = (1 - i / 18) ** 1.2
    mid = (np.median(tex[4:10], axis=0) + np.median(tex[-10:-4], axis=0)) / 2
    mid = cv2.GaussianBlur(mid[None], (61, 1), 0)[0]
    tex[i] = tex[i] * (1 - a) + mid * a
    tex[-1 - i] = tex[-1 - i] * (1 - a) + mid * a
tex = np.clip(tex, 0, 255).astype(np.uint8)

FEEDS = 3
SEG = OP / FEEDS
# slanted part: everything scales away from the point where its two edges meet
VX, VY, BEND = 1209.0, -732.0, 351.0
D = BEND - VY
RATIO = math.exp(0.74 * P / D)
y_top = int(VY + D / RATIO)
uh = int(BEND) - y_top
yy, xx = np.mgrid[0:uh, 0:480].astype(np.float32)
X, Y = xx + 240, yy + y_top
s = (Y - VY) / D
u = ((X - VX) / s + VX - 282) / (555 - 282) * TW
v = (1 + np.log(s) / math.log(RATIO)) * P
tile = cv2.remap(tex, u, np.clip(v, 0, P - 1), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
al = ((u > -14) & (u < TW + 14)).astype(np.uint8) * 255
a_up = asset(np.dstack([tile, al]), 66)
a_lo = asset(cv2.resize(tex, (TW, P)), 68)


def masked(name, aid, poly, **k):
    """Image that moves inside a fixed window: the window is a matte, so it stays put."""
    c._push({"ty": 2, "nm": name, "refId": aid, "ks": ks(**k)}, camera)
    lay = c.layers[-1]
    c._push({"ty": 4, "nm": name + "-window", "td": 1, "shapes": [group(path(poly), fill("#FFFFFF"))],
             "ks": ks()}, camera)
    lay["tt"] = 1


def saw(f0, f1):
    keys = []
    for i in range(FEEDS):
        keys += [(i * SEG, f0), ((i + 1) * SEG - .01, f1)]
    keys[-1] = (OP, f1)
    return lin([(round(t, 2), v) for t, v in keys])


UPPER = [(371, 249), (613, 250.5), (555, 346), (550, 353), (278, 357), (284, 350)]
LOWER = [(278, 354), (552, 350), (549, 484), (274, 474)]
for n in (0, 1):
    k0, k1 = RATIO ** (n - 1) * 100 * RATIO, RATIO ** (n) * 100 * RATIO
    k0, k1 = k0 / RATIO, k1 / RATIO
    masked("feed-top-%d" % n, a_up, UPPER, a=(VX - 240, VY - y_top), p=(VX, VY),
           s=saw([k0, k0, 100], [k1, k1, 100]))
    masked("feed-drop-%d" % n, a_lo, LOWER, p=saw([276, BEND + 1 - P * (1 - n), 0], [276, BEND + 1 + P * n, 0]),
           s=[(554 - 275) / TW * 100, 100, 100])
shade = np.zeros((134, 280, 4), np.uint8)
shade[..., 0:3] = (60, 30, 0)
shade[..., 3] = (np.linspace(8, 74, 134)[:, None] * np.ones((1, 280))).astype(np.uint8)
masked("feed-shade", asset(shade, 60), LOWER, p=(274, 350))


# ---------------------------------------------------------------- print head racing across the slot
def head(t):
    q = (t / OP * 9) % 1
    return 330 + 270 * (0.5 - 0.5 * math.cos(2 * math.pi * q))


slot = [(296, 226), (640, 226), (640, 249), (300, 249)]
c._push({"ty": 4, "nm": "print-head", "ks": ks(p=bake(lambda t: [head(t), 236, 0], 1)), "shapes": [
    group(rect(4, 14, 1, p=(-15, 4)), fill("#00B7EB")), group(rect(4, 14, 1, p=(-5, 4)), fill("#FF2E93")),
    group(rect(4, 14, 1, p=(5, 4)), fill("#FFD400")), group(rect(4, 14, 1, p=(15, 4)), fill("#FFFFFF")),
    group(rect(48, 24, 4), fill("#141C28")), group(rect(54, 28, 5), fill("#5B7390")),
    group(ell(130, 26, p=(0, 12)), fill("#8FE9FF", 22)), group(ell(80, 14, p=(0, 14)), fill("#FFFFFF", 45))]}, camera)
c._push({"ty": 4, "nm": "lights", "ks": ks(p=(250, 208)), "shapes": [
    group(ell(6, 6, p=(i * 11 - 11, 0)), fill(col, bl.blink(OP, per, .5, off)))
    for i, (col, per, off) in enumerate((("#5CFF8A", 12, 0), ("#FFB020", 20, 6), ("#4CD7FF", 15, 3)))]}, camera)

# ---------------------------------------------------------------- paper stacks cut into slabs (back to front)
STACKS = [
    dict(top=[(48, 497), (140, 469), (300, 473), (569, 484), (500, 517)], edge=[(0, 495), (500, 517), (571, 489)], x=571),
    dict(top=[(0, 493), (300, 503), (440, 511), (470, 518), (477, 528), (393, 550), (0, 529)],
         edge=[(0, 529), (393, 550), (477, 527)], x=477),
    dict(top=[(0, 561), (386, 582), (291, 629), (0, 615)], edge=[(0, 615), (291, 629), (387, 584)], x=387),
    dict(top=[(0, 631), (269, 655), (134, 722), (0, 709)], edge=[(0, 709), (134, 722), (270, 656)], x=270),
]
SS = 4


def poly_mask(p):
    m = np.zeros((950 * SS, 640 * SS), np.uint8)
    cv2.fillPoly(m, [np.int32(np.round(np.float32(p) * SS))], 255)
    return cv2.resize(m, (640, 950), interpolation=cv2.INTER_AREA).astype(np.float32) / 255


def below(edge, d, xr):
    (x0, y0), (x1, y1), (x2, y2) = edge
    return poly_mask([(x0, y0 + d), (x1, y1 + d), (x2, y2 + d), (xr, 949), (0, 949)])


sil = [np.maximum(poly_mask(q["top"]), below(q["edge"], 0, q["x"])) for q in STACKS]
CUTS = [0, 13, 29, 48, 70, 96]
AMP = 44


def offs(s, k, t):
    """Lift of slab k (0 = top) of stack s."""
    lv = lift(s, t % OP)
    depth = (1 - k / (len(CUTS) - .4)) ** 1.35
    wob = math.sin(t * 2 * math.pi / 30 + k * 1.1 + s) * 1.3
    return [math.sin(k * 2.3 + s) * 5 * max(0, lv) + wob * .5, -AMP * depth * lv - abs(wob) * .5 * depth, 0]


# ---------------------------------------------------------------- printed sheets
SW, SH = 150, 190
coin = cv2.resize(np.array(Image.open(os.path.join(bl.ROOT, "public/images/cvn-coin.png")).convert("RGBA")),
                  (104, 104), interpolation=cv2.INTER_AREA)


def sheet(tint=None, logo=None):
    s = np.full((SH, SW, 3), 250, np.uint8)
    art = cv2.resize(tex, (SW - 18, SH - 18), interpolation=cv2.INTER_AREA)
    if tint:
        g = cv2.cvtColor(art, cv2.COLOR_RGB2GRAY).astype(np.float32)[..., None] / 200
        art = np.clip(np.float32(tint) * g, 0, 255).astype(np.uint8)
    if logo:
        art[:] = logo
        n = art.shape[1]
        for r, col in ((74, (247, 154, 94)), (60, (255, 214, 102)), (0, None)):
            if col:
                cv2.circle(art, (n // 2, 76), r, col, -1, cv2.LINE_AA)
        y, x = 24, (n - 104) // 2
        a = coin[..., 3:] / 255.0
        art[y:y + 104, x:x + 104] = (art[y:y + 104, x:x + 104] * (1 - a) + coin[..., :3] * a).astype(np.uint8)
        cv2.rectangle(art, (18, 146), (n - 18, 153), (255, 255, 255), -1)
        cv2.rectangle(art, (34, 159), (n - 34, 164), (255, 255, 255), -1)
    s[9:9 + art.shape[0], 9:9 + art.shape[1]] = art
    return asset(np.dstack([s, np.full((SH, SW), 255, np.uint8)]), 74)


SHEETS = [sheet(), sheet(logo=(242, 107, 42)), sheet(tint=(0, 183, 235)), sheet(tint=(255, 62, 140))]
FLY, REST = 44, 16
LIE = [  # where a sheet comes to rest: centre, half-width vector, half-height vector (photo pixels)
    ((330, 491), (120, 5), (-26, 13)), ((250, 519), (125, 6), (-32, 11)),
    ((215, 597), (88, 6), (-34, 18)), ((130, 680), (78, 7), (-44, 24))]
# On screen the design is baked right way up and tumbles in 3D before it settles.


def rot(ax, ay, az):
    ca, sa, cb, sb, cc, sc = (f(q) for q in (ax, ay, az) for f in (math.cos, math.sin))
    rx = np.array([[1, 0, 0], [0, ca, -sa], [0, sa, ca]])
    ry = np.array([[cb, 0, sb], [0, 1, 0], [-sb, 0, cb]])
    rz = np.array([[cc, -sc, 0], [sc, cc, 0], [0, 0, 1]])
    return (rz @ ry @ rx)[:2, :2]


def flight(i, stack, d):
    """Frame d of a flight (0..FLY in the air, then resting). Returns centre and 2x2 matrix."""
    q = min(1, d / FLY)
    (lx, ly), hu, hv = LIE[stack]
    land = np.array([[hu[0] / (SW / 2), hv[0] / (SH / 2)], [hu[1] / (SW / 2), hv[1] / (SH / 2)]])
    side = (-1, 1)[i % 2]
    px = [(415, 400), (430 + side * 130, 150), (lx + side * 90, 190), (lx, ly)]
    b = [(1 - q) ** 3, 3 * q * (1 - q) ** 2, 3 * q * q * (1 - q), q ** 3]
    pos = [sum(w * p[j] for w, p in zip(b, px)) for j in (0, 1)]
    e = max(0, (q - .55) / .45)
    e = e * e * (3 - 2 * e)
    grow = .75 + .75 * math.sin(math.pi * min(1, q * 1.1))
    m = rot(q * 2 * math.pi * (1 + i % 2) * .98, side * math.sin(q * math.pi) * 1.1, side * q * 1.9 * (1 - q)) * grow
    return pos, m * (1 - e) + land * e


def fly(i, tl, stack, wrap):
    t0 = round(tl) - FLY + wrap
    a, b = max(0, t0), min(OP, t0 + FLY + REST)
    if b <= a:
        return
    P_, S_, R_, K_, O_ = [], [], [], [], []
    last = None
    ts = sorted(set(range(a, b, 2)) | {b, min(max(t0 + FLY, a), b)})
    for t in ts:
        d = t - t0
        pos, m = flight(i, stack, d)
        if d >= FLY:
            o = offs(stack, 0, t)
            f = 1
        else:
            o, f = offs(stack, 0, t), max(0, (d / FLY - .8) / .2)
        pos = [pos[0] + o[0] * f, pos[1] + o[1] * f]
        r = math.atan2(m[1, 0], m[0, 0])
        if last is not None:
            while r - last > math.pi: r -= 2 * math.pi
            while r - last < -math.pi: r += 2 * math.pi
        last = r
        sx = math.hypot(m[0, 0], m[1, 0])
        k = math.cos(r) * m[0, 1] + math.sin(r) * m[1, 1]
        sy = -math.sin(r) * m[0, 1] + math.cos(r) * m[1, 1]
        if abs(sy) < .03:
            sy = .03 if sy >= 0 else -.03
        P_.append((t, pos + [0])); S_.append((t, [sx * 100, sy * 100, 100])); R_.append((t, math.degrees(r)))
        K_.append((t, -math.degrees(math.atan(k / sy))))
        O_.append((t, 100 * min(1, d / 5) * (1 if d < FLY + 7 else max(0, 1 - (d - FLY - 7) / (REST - 7)))))
    T = ks(a=(SW / 2, SH / 2), p=lin(P_), s=lin(S_), r=lin(R_), o=lin(O_))
    T["sk"], T["sa"] = lin(K_), st(0)
    c._push({"ty": 2, "nm": "sheet-%d" % i, "refId": SHEETS[i % 4], "ks": T}, camera)
    c.layers[-1]["ip"], c.layers[-1]["op"] = a, b


for s_, q in enumerate(STACKS):
    front = np.zeros((950, 640), np.float32)
    for g in sil[s_ + 1:]:
        front = np.maximum(front, g)
    for k in range(len(CUTS) - 1, -1, -1):
        m = below(q["edge"], CUTS[k], q["x"])
        if k + 1 < len(CUTS):
            m = m * (1 - below(q["edge"], CUTS[k + 1], q["x"]))
        else:
            continue                              # the lowest part stays in the photo
        if k == 0:
            m = np.maximum(m, poly_mask(q["top"]))
        m = m * (1 - front)
        ys, xs = np.where(m > .02)
        if not len(ys) or ys.min() > PY1:
            continue
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), min(ys.max() + 1, PY1)
        cut = np.dstack([SRC[y0:y1, x0:x1], (m[y0:y1, x0:x1] * 255).astype(np.uint8)])
        img("stack%d-slab%d" % (s_, k), asset(cut, 68), camera,
            p=bake(lambda t, s=s_, k=k, x0=x0, y0=y0: [x0 + offs(s, k, t)[0], y0 + offs(s, k, t)[1], 0], 3))

# impact rings and paper dust where each sheet lands
INK = ["#00B7EB", "#FF2E93", "#FFD400", "#F26B2A", "#FFFFFF"]


def burst(name, t0, life, draw):
    """Adds the layer once, or twice when it runs over the end of the loop."""
    for wrap in (0, -OP):
        a, b = max(0, t0 + wrap), min(OP, t0 + wrap + life)
        if b - a < 2:
            continue
        ts = list(range(int(a), int(b), 3)) + [b]
        draw(name, ts, lambda t, w=wrap: (t - t0 - w) / life)
        c.layers[-1]["ip"], c.layers[-1]["op"] = a, b


for i, (tl, s_) in enumerate(LAND):
    (lx, ly), _, _ = LIE[s_]
    burst("ring-%d" % i, round(tl), 18, lambda n, ts, f, lx=lx, ly=ly, i=i: c._push({"ty": 4, "nm": n, "shapes": [
        group(ell(200, 60), stroke(INK[i % 5], 7))], "ks": ks(
            p=(lx, ly), s=lin([(t, [30 + 150 * f(t) ** .6] * 2 + [100]) for t in ts]),
            o=lin([(t, 95 * (1 - f(t))) for t in ts]))}, camera))

for i, (tl, s_) in enumerate(LAND):
    for wrap in (0, OP):
        fly(i, tl, s_, wrap)


# ---------------------------------------------------------------- ink drops and confetti thrown from the printer
def particle(i):
    t0 = round(i * OP / 44)
    x0, y0 = random.uniform(340, 600), 245
    vx, vy = random.uniform(-7.5, 5), random.uniform(-9, -3.5)
    g, spin, size = .42, random.uniform(-14, 14), random.uniform(5, 12)
    col = INK[i % 5]
    kind = i % 3
    shp = (group(ell(size), fill(col)) if kind == 0 else
           group(rect(size * 1.5, size * .9, 1), fill(col)) if kind == 1 else group(star(size), fill(col)))
    life = 48

    def draw(n, ts, f):
        def pos(t):
            d = f(t) * life
            return [x0 + vx * d, y0 + vy * d + .5 * g * d * d, 0]
        c._push({"ty": 4, "nm": n, "shapes": [shp], "ks": ks(
            p=lin([(t, pos(t)) for t in ts]), r=lin([(t, spin * f(t) * life) for t in ts]),
            s=lin([(t, [min(100, 700 * f(t)) * (1 + f(t))] * 2 + [100]) for t in ts]),
            o=lin([(t, 100 if f(t) < .75 else 400 * (1 - f(t))) for t in ts]))}, camera)
    burst("ink-%d" % i, t0, life, draw)


for i in range(44):
    particle(i)

c.save()
