"""Splits design/lottie-src/web-builder.png into animatable parts for the website-services Lottie.

Outputs design/lottie-src/web-builder-parts/: page.png (the web page with the man painted out) and one PNG
per body part, all the same size as the original so they line up when stacked.
Run: python3 scripts/split-web-builder.py   (needs opencv-python-headless)
"""
import os
import cv2
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "design", "lottie-src", "web-builder.png")
OUT = os.path.join(ROOT, "design", "lottie-src", "web-builder-parts")

im = Image.open(SRC).convert("RGBA")
W, H = im.size
rgb = np.array(im)[..., :3]
hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
sat, val = hsv[..., 1] / 255, hsv[..., 2] / 255

# The man (and the Search card he holds) are the saturated or dark pixels; the page is pale lavender and white.
orig_a = np.array(im)[..., 3] / 255
man = (((sat > 0.33) | (val < 0.36)) & (orig_a > 0.5)).astype(np.uint8)
yy, xx = np.mgrid[0:H, 0:W]
man[(xx < 1270) & (yy < 440)] = 0  # the red +Q icon in the search bar belongs to the page
man = cv2.morphologyEx(man, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
man = cv2.morphologyEx(man, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
soft = cv2.GaussianBlur(man.astype(np.float32), (5, 5), 0)


def poly(points):
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).polygon(points, fill=255)
    return np.array(m) > 0


def disc(cx, cy, r):
    return (xx - cx) ** 2 + (yy - cy) ** 2 < r * r


# Part regions (full-resolution pixel coordinates) and the joints they rotate around.
forearm_r = poly([(1280, 170), (1977, 170), (1977, 830), (1760, 860), (1600, 430), (1280, 430)])
upper_r = poly([(1430, 1030), (1640, 700), (1977, 700), (1977, 1000), (1640, 1180), (1560, 1240), (1450, 1180)]) & ~forearm_r
hand_l = poly([(0, 700), (200, 700), (200, 1060), (0, 1060)])
arm_l = poly([(0, 650), (905, 950), (905, 1350), (0, 1350)]) & ~hand_l
head = poly([(990, 410), (1480, 410), (1480, 960), (990, 960)])

# Neighbouring parts overlap well past each joint, using only pixels safely inside his outline, so no crack
# opens when an arm swings.
inner = (cv2.erode(man, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (27, 27))) > 0) & ~head
elbow, wrist = disc(1880, 810, 190) & inner, disc(150, 1000, 120) & inner
shoulder_r, shoulder_l = disc(1480, 1090, 230) & inner, disc(900, 1180, 230) & inner

parts = {
    "forearm-right": forearm_r | disc(1880, 810, 70) | elbow,
    "arm-right": upper_r | disc(1480, 1090, 70) | shoulder_r | elbow,
    "hand-left": hand_l | disc(150, 1000, 45) | wrist,
    "arm-left": arm_l | shoulder_l | wrist,
    "head": head,
}
taken = forearm_r | upper_r | hand_l | arm_l | head
parts["body"] = ~taken | shoulder_r | shoulder_l | (head & (yy > 900))


def save(name, alpha):
    a = np.array(im)
    a[..., 3] = (alpha * orig_a * 255).astype(np.uint8)
    Image.fromarray(a).save(os.path.join(OUT, name + ".png"), optimize=True)


for name, region in parts.items():
    save(name, soft * region)

# Page with the man painted out, so moving arms reveal page instead of holes. The gaps are filled with the
# page's flat colors (header bar on top, pale lavender below); outside the page frame they stay transparent.
hole = cv2.dilate(man, np.ones((21, 21), np.uint8)) > 0
hole |= (cv2.dilate(man, np.ones((61, 61), np.uint8)) > 0) & (yy < 480) & (xx > 1250)  # the Search card's shadow
plain = ~hole & (orig_a > 0.9)
cols, rows = np.where(plain.any(0))[0], np.where(plain.any(1))[0]
left, right, bottom = cols.min(), cols.max(), rows.max()
header = np.median(rgb[5:60, 300:900].reshape(-1, 3), 0)
body = np.median(rgb[1380:1400, 100:400].reshape(-1, 3), 0)
page = rgb.copy().astype(float)
page[hole] = body
page[hole & (yy < 172)] = header
alpha = np.array(im)[..., 3].astype(float)
inside = (xx >= left) & (xx <= right) & (yy <= bottom)
alpha[hole] = np.where(inside[hole], 255, 0)
Image.fromarray(np.dstack([page, alpha]).astype(np.uint8)).save(os.path.join(OUT, "page.png"), optimize=True)
print("parts written to", OUT, "page frame", left, right, bottom)
