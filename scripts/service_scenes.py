"""Service animations drawn to match the website-services illustration: a person in warm orange at work in
front of a lavender screen, with small badges popping around them. One scene per service.

Same timeline as every other animation (see build-lotties.py): frames 0-120 idle loop, 120-150 hover pop.
Run: python3 scripts/service_scenes.py   (build-lotties.py runs it too)
"""
import importlib.util
import math
import os

if __name__ == "__main__":
    _s = importlib.util.spec_from_file_location("bl", os.path.join(os.path.dirname(os.path.abspath(__file__)), "build-lotties.py"))
    B = importlib.util.module_from_spec(_s)
    _s.loader.exec_module(B)

NAVY, LAV, LAV_DK, LAV_LT, LINE = "#253650", "#ECEAFA", "#A2A3CE", "#F7F6FF", "#B9B8DA"
ORANGE, ORANGE_LT, RED, GOLD, GREEN, WHITE = "#FA6B1C", "#F79A5E", "#F83A38", "#F2B632", "#3FAE5A", "#FFFFFF"
PINK, SKY = "#F2577C", "#8EC5F0"
# Skin and hair pairs, so the people across the services are not all the same person.
DEEP, BROWN, TAN, PEACH = "#6B4129", "#9A6240", "#C98B62", "#FDA98D"
BLACK, DKBROWN, GREY = "#23253A", "#3B2A25", "#8B8D9E"
SHADE = {DEEP: "#563320", BROWN: "#7F4F32", TAN: "#B07650", PEACH: "#EE8A72"}


def setup(b):
    global B
    B = b
    B.ORDER["gs"] = 2


def grad(c1, c2, p0, p1, w=None):
    g = {"o": B.st(100), "g": {"p": 2, "k": B.st([0] + B.rgba(c1)[:3] + [1] + B.rgba(c2)[:3])},
         "s": B.st(list(p0)), "e": B.st(list(p1)), "t": 1}
    return {"ty": "gs", "w": B.st(w), "lc": 2, "lj": 2, **g} if w else {"ty": "gf", "r": 1, **g}


def G(*a, **k):
    return B.group(*a, **k)


def box(w, h, r, color, p=(0, 0)):
    return G(B.rect(w, h, r), B.fill(color), p=p)


def dot(w, color, p=(0, 0), h=None):
    return G(B.ell(w, h), B.fill(color), p=p)


def line(pts, color, w, smooth=None):
    return G(B.path(pts, closed=False, smooth=smooth), B.stroke(color, w))


def grow(d, up=20, hold=104, axis=0):
    """Scale from nothing to full, starting at frame d, back to nothing just before the loop restarts."""
    z = [0, 100] if axis == 0 else [100, 0] if axis == 1 else [0, 0]
    f = [100, 100]
    return B.an((0, z), (max(d, 1), z), (d + up, f), (hold, f), (114, z), (120, z), (150, f))


def draw(d, up, hold=104):
    """Trim end for a line that draws itself."""
    return B.trim(B.an((0, 0), (max(d, 1), 0), (d + up, 100), (hold, 100), (114, 0), (120, 0), (150, 100)))


def screen(name):
    c = B.Comp(name, 800, 643)
    c.shapes("screen", box(660, 590, 16, LAV, (6, -22)), G(B.rect(660, 60, 16), B.rect(660, 30, 0, (0, 15)), B.fill(LAV_DK), p=(6, -287)),
             *[dot(14, LAV_LT, (-292 + i * 26, -288)) for i in range(3)])
    return c


def card(c, name, x, y, w, h, *items, **k):
    return c.shapes(name, box(w, h, 12, WHITE), *items, p=(x, y), **k)


def bars(c, x, y, widths, d=8, color=LINE, gap=30, h=13):
    for i, w in enumerate(widths):
        c.shapes("line%d" % i, G(B.rect(w, h, h / 2, (w / 2, 0)), B.fill(color)), p=(x, y + i * gap), s=grow(d + i * 9))


def badge(c, x, y, color, *glyph, phase=0, size=58):
    v = [[x, y], [x, y - 10], [x, y], [x, y + 6]]
    r = [-4, 5, -2, 4]
    c.shapes("badge", box(size, size, 15, color), *glyph, p=B.loop(v[phase:] + v[:phase]), r=B.loop(r[phase:] + r[:phase]))


def check(color=WHITE):
    return line([(-13, 1), (-4, 10), (14, -10)], color, 7)


def starg(color=WHITE):
    return G(B.star(17, 8, 5), B.fill(color))


def dollar(color, k=1):
    s = [(11, -10), (0, -17), (-11, -9), (0, 0), (11, 9), (0, 17), (-11, 10)]
    t = [((0, 0), (-1, -5)), ((6, 0), (-7, 0)), ((0, -5), (0, 6)), ((-6, -2), (6, 2)), ((0, -6), (0, 5)), ((7, 0), (-6, 0)), ((1, 5), (0, 0))]
    return G(line(s, color, 5, t), line([(0, -24), (0, 24)], color, 4), s=100 * k)


def heart(color, k=1):
    pts = [(0, 18), (-22, -5), (0, -10), (22, -5)]
    t = [((9, -8), (-9, -8)), ((0, 12), (0, -18)), ((-3, -14), (3, -14)), ((0, -18), (0, 12))]
    return G(B.path(pts, smooth=t), B.fill(color), s=100 * k)


# ---------------------------------------------------------------- people
def torso(c, x, y, c1, c2, w=100, lapel=False):
    pts = [(-34, -14), (-w, 40), (-w * .84, 420), (w * .84, 420), (w, 40), (34, -14)]
    t = [((0, 0), (-28, 12)), ((0, -34), (0, 80)), ((0, -120), (0, 0)), ((0, 0), (0, -120)), ((0, 80), (0, -34)), ((28, 12), (0, 0))]
    extra = []
    if lapel:  # shirt and jacket opening
        extra = [G(B.path([(-30, -14), (0, 92), (30, -14)]), B.fill(WHITE)),
                 G(B.path([(-7, 6), (7, 6), (11, 62), (0, 80), (-11, 62)]), B.fill(GOLD)),
                 line([(-34, -14), (0, 96), (34, -14)], "#1B2A42", 7)]
    c.shapes("body", G(B.path(pts, smooth=t), grad(c1, c2, (0, 95), (0, 340))), *extra, p=(x, y),
             s=B.loop([[100, 100], [101.2, 101.5]]))


def neck(c, x, y, skin):
    c.shapes("neck", box(48, 78, 22, SHADE[skin], (0, -26)), p=(x, y))


def hairdo(style, color, back):
    """Shapes behind the face and shapes over it."""
    if style == "short":
        return [], [G(B.path([(-56, -52), (-50, -104), (10, -128), (58, -96), (56, -50), (34, -84), (-30, -80)],
                             smooth=[((0, 0), (-6, -24)), ((-14, 14), (14, -20)), ((-26, 0), (30, 0)), ((-6, -20), (4, 18)), ((0, 0), (0, 0)), ((10, 6), (-20, -4)), ((16, 0), (0, 0))]), B.fill(color))]
    if style == "afro":
        return [dot(172, color, (0, -78), 164)], [G(B.path([(-56, -52), (0, -128), (56, -52), (0, -88)],
                smooth=[((0, 0), (0, -50)), ((-38, 0), (38, 0)), ((0, -50), (0, 0)), ((34, 0), (-34, 0))]), B.fill(color))]
    if style == "bun":
        return [dot(62, color, (0, -142)), dot(120, color, (0, -70), 124)], [G(B.path([(-55, -48), (0, -120), (55, -48), (0, -90)],
                smooth=[((0, 0), (0, -44)), ((-36, 0), (36, 0)), ((0, -44), (0, 0)), ((34, 0), (-34, 0))]), B.fill(color))]
    if style == "long":
        return [box(146, 176, 62, color, (0, -34))], [G(B.path([(-57, -40), (0, -122), (57, -40), (10, -92)],
                smooth=[((0, 0), (0, -48)), ((-38, 0), (38, 0)), ((0, -48), (-6, -26)), ((28, 0), (-36, 0))]), B.fill(color))]
    if style == "locs":
        strands = [box(22, h, 11, color, (dx, dy)) for dx, h, dy in [(-62, 120, -22), (-44, 142, -16), (44, 142, -16), (62, 120, -22)]]
        return [dot(136, color, (0, -76), 124)] + strands, [G(B.path([(-55, -54), (0, -122), (55, -54), (0, -86)],
                smooth=[((0, 0), (0, -44)), ((-36, 0), (36, 0)), ((0, -44), (0, 0)), ((30, 0), (-30, 0))]), B.fill(color))]
    # "beard": close cut with a beard
    return [], [G(B.path([(-55, -62), (0, -120), (55, -62), (0, -96)],
                         smooth=[((0, 0), (0, -40)), ((-34, 0), (34, 0)), ((0, -40), (0, 0)), ((34, 0), (-34, 0))]), B.fill(color)),
                G(B.path([(-54, -44), (0, 14), (54, -44), (26, -26), (-26, -26)],
                         smooth=[((0, 0), (0, 40)), ((-32, 0), (32, 0)), ((0, 40), (0, 0)), ((10, -6), (-16, -4)), ((16, -4), (-10, -6))]), B.fill(color))]


def head(c, x, y, skin, style, hair, back=False, look=0, glasses=False, turn=None):
    under, over = hairdo(style, hair, back)
    if style in ("long", "locs") and not back:
        under = []  # drawn behind the neck by person()
    ears = [] if back and style == "afro" else [dot(28, SHADE[skin], (-56, -50), 34), dot(28, SHADE[skin], (56, -50), 34)]
    if back:
        items = under + ears + [dot(112, hair, (0, -58), 128)]
        if style == "short":  # the swept top of the website man
            items.append(G(B.ell(104, 70), B.fill(hair), r=-20, p=(18, -104)))
    else:
        blink = B.an((0, [100, 100]), (52, [100, 100]), (55, [100, 8]), (58, [100, 100]), (120, [100, 100]), (150, [100, 100]))
        eyes = [G(B.ell(11, 14), B.fill(BLACK), p=(dx + look, -52), s=blink) for dx in (-21, 21)]
        brows = [line([(dx - 11 + look, -72), (dx + look, -76), (dx + 11 + look, -72)], hair if hair != GREY else "#6E7081", 5) for dx in (-21, 21)]
        smile = line([(-17 + look, -24), (17 + look, -24)], WHITE if skin in (DEEP, BROWN) or style == "beard" else "#B5402E", 6, [((0, 0), (8, 13)), ((-8, 13), (0, 0))])
        nose = line([(look, -46), (look + 5, -36), (look - 2, -35)], SHADE[skin], 4)
        items = under + ears + [dot(110, skin, (0, -54), 128)] + over + eyes + brows + [nose, smile]
        if glasses:
            items += [G(B.ell(34), B.stroke(NAVY, 4), p=(dx + look, -52)) for dx in (-21, 21)] + [line([(-5 + look, -53), (5 + look, -53)], NAVY, 4)]
    c.shapes("head", *items, p=B.loop([[x, y - 32], [x, y - 37]]), r=turn or B.loop([0, -4, 0, 4]))


def hand_shapes(skin, kind, flip):
    """A hand pointing along +x. kind: open (relaxed fingers), grip (closed around something), point."""
    sh = SHADE[skin]
    f = flip
    if kind == "open":
        return [G(B.rect(30, 15, 7), B.fill(skin), p=(6, -17 * f), r=-38 * f), box(36, 38, 16, skin, (4, 0)),
                box(34, 34, 14, skin, (20, 1 * f)), *[line([(20, y), (34, y)], sh, 2.5) for y in (-6, 5)]]
    if kind == "point":
        return [box(38, 38, 17, skin, (6, 0)), box(40, 13, 6, skin, (32, -9 * f)), line([(16, 3 * f), (24, 3 * f)], sh, 2.5),
                G(B.rect(26, 13, 6), B.fill(skin), p=(8, -17 * f), r=-20 * f)]
    return [box(40, 40, 18, skin, (8, 0)), *[line([(17, y), (27, y)], sh, 2.5) for y in (-9, 0, 9)],
            G(B.rect(28, 13, 6), B.fill(skin), p=(6, -16 * f), r=14 * f)]


def arm(c, x, y, hand, skin, c1, c2, bend=1, up=(0, 4, -2, 3), low=(0, 8, -4, 6), L=(112, 106), hold=(), over=(), kind="grip", flip=1, turn=0):
    """One continuous arm: a single thick line that bends softly at the elbow, so shoulder, elbow and wrist
    never come apart. The same joint angles drive the sleeve, the wrist and the hand at every keyframe.
    `up` / `low`: degrees the upper arm and forearm swing. `hold` is drawn behind the fingers, `over` in front."""
    dx, dy = hand[0] - x, hand[1] - y
    d = max(abs(L[0] - L[1]) + 1, min(math.hypot(dx, dy), sum(L) - 3))
    base = math.atan2(dy, dx)
    a1 = base - bend * math.acos((L[0] ** 2 + d * d - L[1] ** 2) / (2 * L[0] * d))
    ex, ey = L[0] * math.cos(a1), L[0] * math.sin(a1)
    a2 = math.atan2(d * math.sin(base) - ey, d * math.cos(base) - ex)
    n = max(len(up), len(low), 4)

    def at(v, i):
        q = i / n * len(v)
        k = int(q)
        return v[k % len(v)] + (v[(k + 1) % len(v)] - v[k % len(v)]) * (q - k)

    def pose(i):
        u, w = math.radians(at(up, i)), math.radians(at(up, i) + at(low, i))
        e = (x + L[0] * math.cos(a1 + u), y + L[0] * math.sin(a1 + u))
        h = (e[0] + L[1] * math.cos(a2 + w), e[1] + L[1] * math.sin(a2 + w))
        return e, h, math.degrees(w)

    def shape(i, end):
        e, h, _ = pose(i)
        t = (e[0] + (h[0] - e[0]) * end, e[1] + (h[1] - e[1]) * end)
        m = math.hypot(t[0] - x, t[1] - y) or 1
        k = 30  # softness of the elbow
        v = ((t[0] - x) / m * k, (t[1] - y) / m * k)
        r = lambda p: [round(p[0], 2), round(p[1], 2)]
        return {"i": [[0, 0], r((-v[0], -v[1])), [0, 0]], "o": [[0, 0], r(v), [0, 0]], "v": [r((x, y)), r(e), r(t)], "c": False}

    def morph(end):
        keys = [(B.IDLE * i / n, i) for i in range(n)] + [(B.IDLE, 0), (B.END, 0)]
        k = []
        for q, (t, i) in enumerate(keys):
            fr = {"t": t, "s": [shape(i, end)]}
            if q < len(keys) - 1:
                fr["o"], fr["i"] = {"x": .42, "y": 0}, {"x": .58, "y": 1}
            k.append(fr)
        return {"ty": "sh", "ks": {"a": 1, "k": k}}

    _, h0, _ = pose(0)
    c.shapes("arm", G(morph(1), B.stroke(skin, 32)), G(morph(.86), grad(c1, c2, (x, y + 10), h0, 54)))
    root = c.shapes("wrist", p=B.loop([list(pose(i)[1]) for i in range(n)]), r=B.loop([pose(i)[2] for i in range(n)]))
    if hold:
        c.shapes("held", *hold, parent=root)
    c.shapes("hand", G(*hand_shapes(skin, kind, flip), r=math.degrees(a2) + turn), parent=root)
    if over:
        c.shapes("held-front", *over, parent=root)
    return root


def person(c, x, y, skin, style, hair, c1=ORANGE, c2=RED, back=False, lapel=False, arms=None, **k):
    """arms: drawn over the body but behind the head (raised arms)."""
    if style in ("long", "locs") and not back:
        c.shapes("hair", *hairdo(style, hair, back)[0], p=B.loop([[x, y - 32], [x, y - 37]]), r=k.get("turn") or B.loop([0, -4, 0, 4]))
    torso(c, x, y, c1, c2, lapel=lapel)
    if arms:
        arms()
    neck(c, x, y, skin)
    head(c, x, y, skin, style, hair, back=back, **k)


def sparkles(c, pts):
    for i, (x, y, s, col, d) in enumerate(pts):
        B.sparkle(c, "sp%d" % i, x, y, s, col, d)


# ---------------------------------------------------------------- the services
def logo():
    c = screen("svc-logo")
    card(c, "canvas", 30, -110, 430, 260)
    c.shapes("guides", *[G(B.ell(r), B.stroke(LAV, 3)) for r in (120, 190)], line([(-130, 0), (130, 0)], LAV, 3), line([(0, -110), (0, 110)], LAV, 3), p=(10, -116))
    c.shapes("mark", G(B.ell(150), B.stroke(GOLD, 14), draw(4, 40)), G(B.path([(-48, 42), (0, -46), (48, 42)], closed=False), B.stroke(ORANGE, 18), draw(34, 28)),
             G(B.path([(-22, 16), (22, 16)], closed=False), B.stroke(NAVY, 14), draw(58, 14)), p=(10, -116))
    for i, col in enumerate([ORANGE, GOLD, NAVY, GREEN]):
        c.shapes("swatch", dot(38, col), p=(196, -196 + i * 52), s=grow(20 + i * 12, 12, axis=2))
    fan = [G(B.rect(30, 92, 8, (0, -46)), B.fill(col), r=a) for a, col in [(-34, NAVY), (-12, GOLD), (10, ORANGE), (32, SKY)]]
    pencil = [G(box(16, 104, 4, GOLD, (0, -20)), box(16, 14, 4, PINK, (0, -76)), G(B.path([(-8, 32), (8, 32), (0, 54)]), B.fill(NAVY)), r=128, p=(-10, -10))]
    def arms():
        arm(c, -83, 222, (-262, 96), DEEP, ORANGE, RED, bend=-1, hold=[G(*fan, r=-14, p=(-4, 4))], flip=-1)
        arm(c, 63, 222, (168, 20), DEEP, ORANGE, RED, bend=-1, L=(120, 114), up=(0, -3, 2, -2), low=(0, -7, 5, -6), hold=pencil)
    person(c, -10, 184, DEEP, "afro", BLACK, back=True, arms=arms)
    badge(c, -290, -160, NAVY, G(B.star(18, 7, 4), B.fill(GOLD)))
    badge(c, 300, 170, GREEN, check(), phase=2)
    sparkles(c, [(-150, -230, 14, GOLD, 40), (270, -60, 12, ORANGE, 74)])
    c.save()


def product():
    c = screen("svc-product")
    for i, x in enumerate([-210, 6, 222]):
        card(c, "tile", x, -140, 190, 210)
    c.shapes("bottle", box(30, 26, 5, NAVY, (0, -72)), box(64, 120, 18, ORANGE_LT), box(64, 44, 0, WHITE, (0, 10)), dot(22, ORANGE, (0, 10)), p=(-210, -130), r=B.loop([0, -5, 0, 5]))
    c.shapes("pouch", G(B.path([(-46, -62), (46, -62), (54, 62), (-54, 62)]), B.fill(GREEN)), box(92, 14, 4, "#2E8A45", (0, -60)), box(60, 46, 8, WHITE, (0, 8)), dot(24, GREEN, (0, 8)), p=(222, -130), r=B.loop([0, 5, 0, -5]))
    c.shapes("jar", box(76, 54, 12, SKY, (0, 14)), box(64, 18, 6, NAVY, (0, -20)), box(76, 22, 0, WHITE, (0, 16)), dot(12, SKY, (0, 16)), p=(6, -192), r=B.loop([0, 4, 0, -4]))
    person(c, 6, 116, BROWN, "bun", DKBROWN)
    label = B.an((0, [0, 0]), (24, [0, 0]), (38, [115, 115]), (46, [100, 100]), (104, [100, 100]), (114, [0, 0]), (120, [0, 0]), (150, [100, 100]))
    c.shapes("box", box(190, 150, 10, "#D9A066"), box(190, 34, 10, "#C58A4E", (0, -58)), box(34, 34, 0, GOLD, (0, -58)),
             G(box(104, 78, 10, WHITE), G(B.path([(-22, 18), (0, -20), (22, 18)], closed=False), B.stroke(ORANGE, 9)), box(60, 7, 3, LINE, (0, 30)), s=label, p=(0, 20)),
             p=B.loop([[6, 268], [6, 260]]))
    arm(c, -67, 158, (-92, 270), BROWN, ORANGE, RED, bend=-1, up=(0, 2, 0, 2), low=(0, -3, 0, -3), L=(96, 92), kind="open", flip=-1, turn=10)
    arm(c, 79, 158, (104, 270), BROWN, ORANGE, RED, bend=1, up=(0, -2, 0, -2), low=(0, 3, 0, 3), L=(96, 92), kind="open", turn=-10)
    badge(c, -300, 60, GOLD, starg())
    badge(c, 304, 90, NAVY, *[box(5, 30, 0, WHITE, (x, 0)) for x in (-15, -7, 0, 9, 16)], phase=2)
    sparkles(c, [(-100, 130, 13, GOLD, 40), (140, 110, 12, ORANGE, 60)])
    c.save()


def tee(color, k=1):
    pts = [(-34, -70), (-88, -40), (-70, 4), (-50, -6), (-50, 84), (50, 84), (50, -6), (70, 4), (88, -40), (34, -70)]
    t = [((0, 0), (0, 0))] * 9 + [((0, 0), (-10, 22))]
    t[0] = ((10, 22), (0, 0))
    return G(B.path(pts, smooth=t), B.fill(color), s=100 * k)


def apparel():
    c = screen("svc-apparel")
    c.shapes("rail", box(560, 10, 5, NAVY, (6, -228)))
    for x, col, i in [(-236, NAVY, 0), (-128, GOLD, 1), (140, SKY, 2), (248, "#5B6B82", 3)]:
        c.shapes("hung", line([(0, -14), (0, 6)], LAV_DK, 5), G(tee(col, .66), p=(0, 54)), p=(x, -218), r=B.loop([0, 4, 0, -4] if i % 2 else [0, -4, 0, 4]))
    person(c, 6, 84, TAN, "locs", BLACK)
    pr = B.an((0, [0, 0]), (18, [0, 0]), (32, [118, 118]), (40, [100, 100]), (104, [100, 100]), (114, [0, 0]), (120, [0, 0]), (150, [100, 100]))
    c.shapes("shirt", tee(WHITE, 1.12), G(dot(84, GOLD), G(B.path([(-24, 20), (0, -24), (24, 20)], closed=False), B.stroke(NAVY, 10)), s=pr, p=(0, 14)),
             p=B.loop([[6, 246], [6, 240]]), r=B.loop([0, 1.5, 0, -1.5]))
    arm(c, -67, 126, (-88, 218), TAN, ORANGE, RED, bend=-1, up=(0, 2, 0, 2), low=(0, -3, 0, -3), L=(94, 88), flip=-1)
    arm(c, 79, 126, (100, 218), TAN, ORANGE, RED, bend=1, up=(0, -2, 0, -2), low=(0, 3, 0, 3), L=(94, 88))
    badge(c, -300, 90, PINK, heart(WHITE, .8))
    badge(c, 304, 60, GREEN, check(), phase=2)
    sparkles(c, [(-80, 250, 13, ORANGE, 34), (100, 260, 12, GOLD, 48), (0, -170, 11, GOLD, 80)])
    c.save()


def social():
    c = screen("svc-social")
    c.shapes("profile", dot(84, ORANGE_LT), dot(34, WHITE, (0, -10)), G(B.ell(60, 44), B.fill(WHITE), p=(0, 28)), G(B.ell(100), B.stroke(PINK, 6)), p=(-240, -190))
    bars(c, -170, -206, [180, 120], d=4)
    cols = [SKY, GOLD, ORANGE_LT, GREEN, PINK, NAVY]
    for i, col in enumerate(cols):
        x, y = [-240, 6, 252][i % 3], [-72, 70][i // 3]
        c.shapes("post", box(150, 118, 12, col), G(B.path([(-60, 44), (-16, -8), (12, 22), (30, 2), (60, 44)]), B.fill(WHITE, 60)), dot(20, WHITE, (40, -34)), p=(x, y), s=grow(14 + i * 8, 14, axis=2))
    person(c, -20, 150, BROWN, "long", DKBROWN, look=4)
    phone = [G(box(92, 160, 16, NAVY), box(78, 134, 8, WHITE), box(62, 58, 6, ORANGE_LT, (0, -28)), box(62, 9, 4, LINE, (0, 18)), box(40, 9, 4, LINE, (-11, 36)), G(heart(PINK, .6), p=(18, 50)), r=8, p=(8, -44))]
    arm(c, 53, 194, (184, 84), BROWN, ORANGE, RED, bend=-1, low=(0, -5, 3, -4), up=(0, -3, 2, -2), hold=phone)
    arm(c, -93, 194, (-146, 392), BROWN, ORANGE, RED, bend=-1, up=(0, 2, 0, 2), low=(0, 2, 0, 2))
    for i, (x, col, d) in enumerate([(176, PINK, 0), (236, ORANGE, 38), (206, RED, 76)]):
        pos = B.an((0, [x, -40]), (max(d, 1), [x, -40]), (d + 40, [x + 24, -230]), (120, [x, -40]), (150, [x + 10, -200]))
        op = B.an((0, 0), (max(d, 1), 0), (d + 6, 100), (d + 30, 100), (d + 40, 0), (120, 0), (124, 100), (150, 0))
        c.shapes("like", heart(col, 1.15), p=pos, o=op)
    badge(c, -310, 180, NAVY, line([(-12, 6), (-12, -6), (0, -6), (14, -16), (14, 16), (0, 6), (-12, 6)], WHITE, 6))
    badge(c, 300, 210, GREEN, line([(0, 13), (0, -13)], WHITE, 7), line([(-13, 0), (13, 0)], WHITE, 7), phase=2)
    c.save()


def printing():
    c = screen("svc-print")
    c.shapes("poster", box(150, 200, 8, ORANGE), dot(90, GOLD, (0, -34)), box(100, 14, 6, WHITE, (0, 44)), box(70, 10, 5, WHITE, (0, 66)), p=(-226, -130), r=B.loop([-3, -1]))
    c.shapes("cards", G(box(150, 88, 8, NAVY), dot(34, GOLD, (-44, 0)), box(60, 8, 4, WHITE, (26, -10)), box(40, 8, 4, LINE, (16, 8)), r=-8), G(box(150, 88, 8, WHITE), dot(34, ORANGE, (-44, 0)), box(60, 8, 4, LINE, (26, -10)), box(40, 8, 4, LINE, (16, 8)), r=5, p=(8, 74)), p=(228, -170), r=B.loop([0, 3]))
    flyer = [G(box(96, 128, 6, WHITE), dot(46, SKY, (0, -26)), box(66, 9, 4, ORANGE, (0, 18)), box(50, 8, 4, LINE, (0, 36)), r=-10, p=(-6, -46))]
    person(c, -30, 110, PEACH, "beard", DKBROWN, look=5, arms=lambda: arm(c, -103, 154, (-256, 64), PEACH, ORANGE, RED, bend=-1, hold=flyer, flip=-1))
    c.shapes("printer-back", box(300, 40, 10, "#1B2A42", (110, 170)))
    sheet = B.an((0, [110, 150]), (10, [110, 150]), (70, [110, 266]), (104, [110, 266]), (112, [110, 330]), (113, [110, 150]), (120, [110, 150]), (150, [110, 266]))
    so = B.an((0, 100), (104, 100), (111, 0), (114, 0), (118, 100), (150, 100))
    c.shapes("sheet", box(190, 130, 6, WHITE), box(150, 54, 6, ORANGE_LT, (0, -22)), dot(34, GOLD, (-40, -22)), box(120, 9, 4, LINE, (0, 24)), box(90, 9, 4, LINE, (0, 42)), p=sheet, o=so)
    c.shapes("printer", box(330, 92, 20, NAVY), box(230, 12, 6, "#101B2D", (0, 40)), dot(16, GREEN, (124, -14)), dot(16, GOLD, (96, -14)), box(90, 22, 8, SKY, (-96, -14)), p=(110, 176), s=B.loop([[100, 100], [100, 101.5], [100, 99], [100, 101]]))
    for i, col in enumerate(["#22B4E6", PINK, GOLD, BLACK]):
        c.shapes("ink", dot(26, col), p=(-300 + i * 34, 210), s=B.loop([[100, 100], [118, 118], [100, 100], [92, 92]][i:] + [[100, 100], [118, 118], [100, 100], [92, 92]][:i]))
    badge(c, 306, 30, GREEN, check())
    c.save()


def business_plan():
    c = screen("svc-business-plan")
    card(c, "chart", 50, -110, 470, 290)
    c.shapes("axis", line([(-200, -110), (-200, 104), (200, 104)], LAV_DK, 6), p=(50, -110))
    for i, h in enumerate([60, 96, 82, 134, 176]):
        c.shapes("bar", G(B.rect(48, h, 8, (0, -h / 2)), B.fill([LINE, ORANGE_LT, GOLD, ORANGE, RED][i])), p=(-102 + i * 76, -10), s=grow(6 + i * 10, 18, axis=1))
    c.shapes("trend", G(B.path([(-150, 40), (-76, -4), (0, 10), (76, -48), (156, -104)], closed=False), B.stroke(NAVY, 8), draw(52, 34)), p=(50, -90))
    c.shapes("trend-tip", dot(26, GREEN), p=(206, -194), s=grow(84, 10, axis=2))
    clip = [G(box(100, 130, 10, GOLD), box(82, 106, 4, WHITE, (0, 6)), box(40, 14, 6, NAVY, (0, -60)), *[G(line([(-30, y), (-25, y + 5), (-16, y - 6)], GREEN, 5), box(40, 7, 3, LINE, (14, y))) for y in (-24, 4, 32)], r=-10, p=(-8, -36))]
    point = [G(B.path([(0, 0), (34, -72)], closed=False), B.stroke(NAVY, 8)), dot(14, ORANGE, (34, -72))]
    def arms():
        arm(c, -133, 194, (-292, 104), PEACH, ORANGE, RED, bend=-1, hold=clip, flip=-1)
        arm(c, 13, 194, (150, 28), PEACH, ORANGE, RED, bend=-1, L=(116, 110), up=(0, -3, 2, -2), low=(0, -8, 4, -6), hold=point)
    person(c, -60, 156, PEACH, "short", BLACK, back=True, arms=arms)
    badge(c, -300, -170, NAVY, dollar(GOLD, .8))
    badge(c, 306, 160, GREEN, line([(-13, 10), (12, -12)], WHITE, 7), line([(-2, -13), (13, -13), (13, 2)], WHITE, 7), phase=2)
    c.save()


def package():
    c = screen("svc-package")
    person(c, 6, 90, TAN, "bun", BLACK)
    drops = [(-150, 0, [box(84, 106, 8, WHITE), box(56, 8, 4, ORANGE, (0, -32)), box(56, 7, 3, LINE, (0, -12)), box(56, 7, 3, LINE, (0, 6)), box(34, 7, 3, LINE, (-11, 24))]),
             (6, 30, [dot(92, GOLD), G(B.path([(-22, 18), (0, -22), (22, 18)], closed=False), B.stroke(NAVY, 10))]),
             (160, 60, [box(118, 84, 10, WHITE), box(118, 22, 8, LAV_DK, (0, -32)), box(42, 34, 5, ORANGE_LT, (-28, 10)), box(42, 8, 4, LINE, (28, 0)), box(42, 8, 4, LINE, (28, 18))])]
    c.shapes("box-back", G(B.path([(-150, 0), (150, 0), (170, 40), (-170, 40)]), B.fill("#A9713B")), p=(6, 170))
    for x, d, art in drops:
        e = 6 + x * .35
        pos = B.an((0, [x, -190]), (max(d, 1), [x, -190]), (d + 14, [x, -176]), (d + 44, [e, 226]), (120, [e, 226]), (150, [x, -176]))
        op = B.an((0, 0), (max(d, 1), 0), (d + 8, 100), (d + 40, 100), (d + 45, 0), (120, 0), (128, 100), (150, 100))
        c.shapes("drop", *art, p=pos, o=op, r=B.an((0, -8), (max(d, 1), -8), (d + 44, 10), (120, -8), (150, 0)))
    c.shapes("box", G(B.path([(-170, 0), (170, 0), (150, 190), (-150, 190)]), B.fill("#D9A066")), box(44, 190, 0, GOLD, (0, 95)),
             G(B.path([(-170, 0), (-250, 40), (-226, 66), (-160, 34)]), B.fill("#C58A4E")), G(B.path([(170, 0), (250, 40), (226, 66), (160, 34)]), B.fill("#C58A4E")),
             G(B.star(30, 13, 5), B.fill(WHITE), p=(0, 88)), p=(6, 206), s=B.loop([[100, 100], [101, 98], [100, 100], [101, 98]]), a=(0, 0))
    arm(c, -67, 134, (-196, 214), TAN, ORANGE, RED, bend=1, L=(92, 86), up=(0, 3, 0, 3), low=(0, 3, 0, 3), kind="open", flip=-1)
    arm(c, 79, 134, (208, 214), TAN, ORANGE, RED, bend=-1, L=(92, 86), up=(0, -3, 0, -3), low=(0, -3, 0, -3), kind="open")
    badge(c, -300, -60, GREEN, check())
    badge(c, 304, -40, NAVY, starg(GOLD), phase=2)
    sparkles(c, [(-110, 150, 13, GOLD, 44), (120, 150, 12, WHITE, 84), (6, -230, 12, ORANGE, 20)])
    c.save()


def contracts():
    c = screen("svc-contracts")
    card(c, "clauses", -190, -140, 220, 230)
    bars(c, -270, -214, [160, 130, 160, 90, 140, 110], d=2, gap=28)
    card(c, "terms", 210, -140, 200, 230)
    for i in range(3):
        c.shapes("tick", dot(34, GREEN), G(check(), s=62), p=(144, -206 + i * 64), s=grow(16 + i * 16, 12, axis=2))
        c.shapes("term", box(100, 12, 6, LINE), p=(228, -206 + i * 64))
    person(c, 6, 70, DEEP, "beard", BLACK, NAVY, "#1B2A42", lapel=True, glasses=True)
    c.shapes("desk", box(720, 130, 18, "#C97B45", (0, 280)), box(720, 18, 9, "#E0955C", (0, 220)))
    c.shapes("paper", G(B.path([(-150, -26), (150, -26), (182, 70), (-182, 70)]), B.fill(WHITE)), box(210, 9, 4, LINE, (0, -8)), box(230, 9, 4, LINE, (0, 12)), line([(10, 52), (140, 52)], LAV_DK, 4), p=(6, 222))
    sig = [(0, 0), (16, -26), (26, 4), (44, -18), (56, 4), (74, -14), (88, 2), (118, -10)]
    c.shapes("signature", G(B.path(sig, closed=False, smooth=[((0, 0), (6, -14))] + [((-7, 4), (7, -4))] * 6 + [((-8, 4), (0, 0))]), B.stroke("#1F5FD0", 6), draw(12, 58)), p=(22, 268))
    arm(c, -67, 114, (-104, 246), DEEP, NAVY, "#31466A", bend=-1, L=(100, 94), up=(0, 1, 0, 1), low=(0, 1, 0, 1), kind="open", flip=-1)
    pen = [G(box(12, 92, 5, GOLD, (0, -26)), G(B.path([(-6, 20), (6, 20), (0, 38)]), B.fill(NAVY)), r=24, p=(-12, 2))]
    arm(c, 79, 114, (96, 236), DEEP, NAVY, "#31466A", bend=1, L=(100, 94), up=(2, 1, -1, -2), low=(5, -2, -5, -2), hold=pen)
    seal = B.an((0, [0, 0]), (72, [0, 0]), (80, [125, 125]), (86, [100, 100]), (106, [100, 100]), (114, [0, 0]), (120, [0, 0]), (150, [100, 100]))
    c.shapes("seal", G(B.star(40, 33, 12), B.fill(RED)), dot(50, ORANGE), check(), p=(-120, 280), s=seal)
    badge(c, -310, 80, NAVY, G(B.path([(0, -18), (16, -11), (14, 8), (0, 18), (-14, 8), (-16, -11)]), B.fill(GOLD)))
    badge(c, 312, 70, GOLD, box(26, 20, 4, WHITE, (0, 6)), G(B.path([(-8, -3), (0, -18), (8, -3)], closed=False, smooth=[((0, 0), (0, -10)), ((-8, 0), (8, 0)), ((0, -10), (0, 0))]), B.stroke(WHITE, 5)), phase=2)
    c.save()


def bubble(c, name, x, y, color, tail, items, d, w=230, h=110):
    s = B.an((0, [0, 0]), (max(d, 1), [0, 0]), (d + 10, [108, 108]), (d + 15, [100, 100]), (106, [100, 100]), (114, [0, 0]), (120, [0, 0]), (134, [100, 100]), (150, [100, 100]))
    c.shapes(name, G(B.path([(tail * 46, h / 2 - 8), (tail * 84, h / 2 - 8), (tail * 82, h / 2 + 32)]), B.fill(color)), box(w, h, 24, color), *items, p=(x + tail * 80, y + 80), a=(tail * 80, 80), s=s)


def consultant():
    c = screen("svc-consultant")
    person(c, -180, 90, BROWN, "short", BLACK, NAVY, "#1B2A42", lapel=True, look=7, turn=B.loop([2, -3, 4, 0]))
    person(c, 196, 94, TAN, "long", DKBROWN, look=-7, turn=B.loop([-2, 3, -3, 1]))
    bubble(c, "ask", -130, -200, NAVY, -1, [box(150, 12, 6, WHITE, (0, -18)), box(110, 12, 6, LINE, (-20, 10))], 2)
    wob = [G(B.ell(20), B.fill(WHITE), p=(dx, 0), o=B.an(*[(t, 100 if (t // 12 + i) % 3 == 0 else 45) for t in range(0, 121, 12)], (150, 100))) for i, dx in enumerate((-36, 0, 36))]
    bubble(c, "answer", 150, -186, ORANGE, 1, wob, 34)
    c.shapes("desk", box(720, 130, 18, "#C97B45", (0, 290)), box(720, 18, 9, "#E0955C", (0, 230)))
    c.shapes("plan", G(B.path([(-110, -20), (110, -20), (132, 40), (-132, 40)]), B.fill(WHITE)), *[box(20, h, 3, col, (x, 26 - h / 2)) for x, h, col in [(-70, 16, LINE), (-40, 26, GOLD), (-10, 36, ORANGE)]], box(64, 8, 4, LINE, (62, -2)), box(64, 8, 4, LINE, (62, 16)), p=(6, 232))
    arm(c, -107, 134, (-28, 214), BROWN, NAVY, "#31466A", bend=-1, L=(82, 76), up=(0, -3, 2, -2), low=(0, -8, 3, -7), kind="open")
    arm(c, -253, 134, (-240, 248), BROWN, NAVY, "#31466A", bend=-1, L=(82, 76), up=(0, 1, 0, 1), low=(0, 1, 0, 1), kind="open", flip=-1)
    arm(c, 123, 138, (110, 246), TAN, ORANGE, RED, bend=-1, L=(82, 76), up=(0, 1, 0, 1), low=(0, 2, 0, 2), kind="open", flip=-1)
    arm(c, 269, 138, (256, 248), TAN, ORANGE, RED, bend=1, L=(82, 76), up=(0, -1, 0, -1), low=(0, -1, 0, -1), kind="open")
    badge(c, 6, 30, GOLD, dot(26, WHITE, (0, -5)), box(14, 12, 3, WHITE, (0, 13)))
    c.save()


def broker():
    c = screen("svc-broker")
    card(c, "market", 80, -120, 420, 260)
    c.shapes("grid", *[line([(-190, y), (190, y)], LAV, 4) for y in (-70, -20, 30, 80)], p=(80, -120))
    pts = [(-180, 74), (-120, 30), (-70, 52), (-10, -8), (40, 14), (110, -56), (176, -92)]
    c.shapes("rise", G(B.path(pts, closed=False), B.stroke(GREEN, 11), draw(6, 60)), p=(80, -120))
    c.shapes("arrow", G(B.path([(-26, -14), (24, -22), (6, 24)]), B.fill(GREEN)), p=(262, -218), s=grow(62, 12, axis=2))
    for i, (x, n) in enumerate([(120, 3), (200, 5), (280, 7)]):
        for j in range(n):
            d = 8 + i * 12 + j * 7
            pos = B.an((0, [x, 90 - j * 22]), (d, [x, 90 - j * 22]), (d + 12, [x, 268 - j * 24]), (120, [x, 268 - j * 24]), (150, [x, 268 - j * 24]))
            op = B.an((0, 0), (d, 0), (d + 4, 100), (106, 100), (113, 0), (120, 0), (124, 100), (150, 100))
            c.shapes("coin", box(76, 26, 12, "#C98A12", (0, 4)), box(76, 22, 11, GOLD), box(46, 5, 2, "#FFE08A", (0, -3)), p=pos, o=op)
    big = [G(dot(104, "#C98A12"), dot(90, GOLD), dollar(WHITE, 1.25), p=(6, -56))]
    case = [box(150, 104, 14, "#8A5430", (0, 66)), G(B.rect(56, 34, 10), B.stroke("#6E4124", 9), p=(0, 8)), box(150, 12, 0, "#6E4124", (0, 62)), box(24, 22, 5, GOLD, (0, 62))]
    def arms():
        arm(c, -203, 132, (-244, 226), DEEP, NAVY, "#31466A", bend=-1, L=(60, 56), up=(0, 2, 0, 2), low=(0, 2, 0, 2), hold=case, flip=-1)
        arm(c, -57, 132, (78, 34), DEEP, NAVY, "#31466A", bend=-1, L=(104, 98), up=(0, -3, 2, -2), low=(0, -6, 3, -5), hold=big)
    person(c, -130, 88, DEEP, "locs", BLACK, look=6, lapel=True, c1=NAVY, c2="#1B2A42", arms=arms)
    badge(c, -296, -170, GREEN, dollar(WHITE, .85))
    sparkles(c, [(110, -40, 13, GOLD, 30), (-10, -200, 12, ORANGE, 70)])
    c.save()


def ghostwriter():
    c = screen("svc-ghostwriter")
    for i, (x, y, r, d) in enumerate([(-230, -120, -10, 4), (-90, -190, 6, 26), (90, -190, -6, 48), (236, -120, 9, 70)]):
        pos = B.an((0, [x * .4, 60]), (d, [x * .4, 60]), (d + 26, [x, y]), (106, [x, y - 6]), (114, [x, y - 30]), (120, [x * .4, 60]), (150, [x, y]))
        op = B.an((0, 0), (d, 0), (d + 8, 100), (106, 100), (114, 0), (120, 0), (130, 100), (150, 100))
        c.shapes("page", box(116, 148, 8, WHITE), *[box(w, 8, 4, LINE, (-(80 - w) / 2, -46 + k * 20)) for k, w in enumerate([80, 70, 80, 58, 76])], p=pos, o=op, r=r)
    person(c, 6, 90, BROWN, "afro", DKBROWN, glasses=True, turn=B.loop([0, 3, 0, -3]))
    c.shapes("desk", box(720, 120, 18, "#C97B45", (0, 296)), box(720, 18, 9, "#E0955C", (0, 240)))
    arm(c, -67, 134, (-112, 232), BROWN, ORANGE, RED, bend=-1, L=(96, 90), up=(0, 1, 0, 1), low=(0, 3, 0, 4, 0, 3, 0, 4), kind="open", flip=-1)
    arm(c, 79, 134, (124, 232), BROWN, ORANGE, RED, bend=1, L=(96, 90), up=(0, -1, 0, -1), low=(-3, 0, -4, 0, -3, 0, -4, 0), kind="open")
    c.shapes("laptop", box(270, 170, 14, NAVY), box(270, 18, 6, "#1B2A42", (0, 84)), dot(44, GOLD), G(B.path([(-9, 10), (0, -12), (9, 10)], closed=False), B.stroke(NAVY, 5)), p=(6, 160))
    c.shapes("books", box(120, 28, 6, RED, (0, 28)), box(104, 26, 6, GOLD, (4, 1)), box(112, 26, 6, "#2F7F8F", (-2, -25)), box(8, 26, 0, WHITE, (-40, -25)), box(8, 26, 0, WHITE, (-34, 1)), p=(-280, 192))
    c.shapes("quill", box(44, 40, 10, NAVY, (0, 26)), G(B.path([(0, 10), (34, -92), (56, -112), (58, -70), (14, 4)], smooth=[((0, 0), (-4, -40)), ((-10, 22), (8, -14)), ((0, 0), (0, 0)), ((6, -20), (-10, 34)), ((0, 0), (0, 0))]), B.fill(ORANGE_LT)), line([(2, 10), (48, -88)], WHITE, 4), p=(270, 188), r=B.loop([0, 5]))
    badge(c, -310, 40, PINK, line([(-11, 8), (-14, -4), (-4, -11)], WHITE, 6), line([(8, 8), (5, -4), (15, -11)], WHITE, 6))
    badge(c, 312, 40, GREEN, check(), phase=2)
    c.save()


def workshop():
    c = screen("svc-workshop")
    card(c, "board", 70, -120, 420, 270)
    c.shapes("bulb", dot(84, GOLD, (0, -10)), box(34, 26, 6, NAVY, (0, 40)), *[line([(math.cos(a) * 58, math.sin(a) * 58 - 10), (math.cos(a) * 76, math.sin(a) * 76 - 10)], GOLD, 7) for a in [math.radians(v) for v in (-150, -120, -90, -60, -30)]], p=(-30, -130), s=B.loop([[100, 100], [110, 110], [100, 100], [106, 106]]))
    for i, col in enumerate([ORANGE_LT, SKY, "#FFE08A", "#BDE5C6"]):
        c.shapes("note", box(74, 66, 6, col), box(44, 7, 3, NAVY, (0, -10)), box(30, 7, 3, NAVY, (-7, 6)), p=(140 + (i % 2) * 90, -186 + (i // 2) * 84), s=grow(8 + i * 14, 12, axis=2), r=[-3, 3, 2, -4][i])
    mic = [G(box(16, 56, 6, NAVY, (0, 12)), dot(34, "#5B6B82", (0, -24)), r=-12, p=(4, -14))]
    person(c, -200, 60, TAN, "short", BLACK, look=6, turn=B.loop([0, 5, 0, 3]), arms=lambda: arm(c, -127, 104, (18, 10), TAN, ORANGE, RED, bend=-1, L=(104, 98), up=(0, -4, 2, -3), low=(0, -9, 4, -7), kind="point"))
    arm(c, -273, 104, (-196, 104), TAN, ORANGE, RED, bend=-1, L=(92, 86), up=(0, 1, 0, 1), low=(0, 2, 0, 2), hold=mic, flip=-1)
    # The audience, seen from behind; one of them raises a hand.
    arm(c, 274, 322, (300, 124), BROWN, GREEN, "#2E8A45", bend=-1, L=(112, 106), up=(0, 3, -2, 3), low=(0, 7, -5, 7), kind="open")
    for x, y, skin, style, hair, col, col2, i in [(-90, 296, DEEP, "bun", BLACK, NAVY, "#1B2A42", 0), (66, 300, PEACH, "beard", DKBROWN, GOLD, "#D9981C", 1), (216, 292, BROWN, "afro", BLACK, GREEN, "#2E8A45", 2)]:
        torso(c, x, y, col, col2, w=78)
        neck(c, x, y, skin)
        head(c, x, y, skin, style, hair, back=True, turn=B.loop([[0, 4, 0, -3], [0, -4, 0, 4], [3, 0, -4, 0]][i]))
    badge(c, -316, -190, NAVY, starg(GOLD))
    c.save()


ALL = [logo, product, apparel, social, printing, business_plan, package, contracts, consultant, broker, ghostwriter, workshop]


def build(b):
    setup(b)
    for f in ALL:
        f()


if __name__ == "__main__":
    build(B)
