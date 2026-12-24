#!/usr/bin/env python3
"""Draws every sprite sheet in public/assets. Needs Pillow only.

Run it with `npm run assets:sprites`. The PNGs are committed, so you only need
this when you want to change the art here instead of in an image editor.
Frame sizes and order are mirrored in src/assets.ts and tools/make_map.py.
"""
import math
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public/assets/sprites"
FONTS = ROOT / "tools/fonts"
OUT.mkdir(parents=True, exist_ok=True)
S = 4  # supersampling

SNOW, SNOW_HI, SNOW_LO = "#8ea3d2", "#c9d8f5", "#7187ba"
INK = "#1b2140"
BULBS = ["#ff4d5e", "#ffd84d", "#4dff9a", "#5cc8ff", "#ff8bf0"]


def rgba(c, a=255):
    c = c.lstrip("#")
    if len(c) == 3:
        c = "".join(ch * 2 for ch in c)
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) + (a,)


def shade(c, f):
    r, g, b, _ = rgba(c)
    t = 255 if f > 0 else 0
    f = abs(f)
    return "#%02x%02x%02x" % tuple(int(v + (t - v) * f) for v in (r, g, b))


class Art:
    """A supersampled drawing surface that takes coordinates in final pixels."""

    def __init__(self, w, h, bg=None):
        self.w, self.h = w, h
        self.im = Image.new("RGBA", (w * S, h * S), rgba(bg) if bg else (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.im)

    def _k(self, c, a):
        return rgba(c, a) if c else None

    def _target(self, a):
        # translucent paint is blended, not written over what is below it
        if a == 255:
            return None, self.d
        layer = Image.new("RGBA", self.im.size, (0, 0, 0, 0))
        return layer, ImageDraw.Draw(layer)

    def _done(self, layer):
        if layer is not None:
            self.im.alpha_composite(layer)

    def rect(self, x, y, w, h, c, r=0, o=None, ow=2, a=255):
        l, d = self._target(a)
        d.rounded_rectangle([x * S, y * S, (x + w) * S - 1, (y + h) * S - 1], r * S,
                            fill=self._k(c, a), outline=self._k(o, a), width=int(ow * S) if o else 0)
        self._done(l)

    def oval(self, cx, cy, rx, ry, c, o=None, ow=2, a=255):
        l, d = self._target(a)
        d.ellipse([(cx - rx) * S, (cy - ry) * S, (cx + rx) * S, (cy + ry) * S],
                  fill=self._k(c, a), outline=self._k(o, a), width=int(ow * S) if o else 0)
        self._done(l)

    def poly(self, pts, c, o=None, ow=2, a=255):
        l, d = self._target(a)
        p = [(x * S, y * S) for x, y in pts]
        d.polygon(p, fill=self._k(c, a))
        if o:
            d.line(p + p[:2], fill=self._k(o, a), width=int(ow * S), joint="curve")
        self._done(l)

    def line(self, pts, c, w=2, a=255):
        l, d = self._target(a)
        d.line([(x * S, y * S) for x, y in pts], fill=self._k(c, a), width=max(1, int(w * S)), joint="curve")
        self._done(l)

    def arc(self, cx, cy, r, a0, a1, c, w=2):
        self.d.arc([(cx - r) * S, (cy - r) * S, (cx + r) * S, (cy + r) * S], a0, a1, fill=rgba(c), width=int(w * S))

    def text(self, cx, cy, s, size, c, font="fredoka-latin-600-normal.woff", o=None, ow=0):
        f = ImageFont.truetype(str(FONTS / font), size * S)
        self.d.text((cx * S, cy * S), s, font=f, fill=rgba(c), anchor="mm",
                    stroke_width=int(ow * S), stroke_fill=rgba(o) if o else None)

    def out(self):
        return self.im.resize((self.w, self.h), Image.BOX)


def sheet(name, frames, cols=None, margin=0, spacing=0, extrude=False):
    cols = cols or len(frames)
    w, h = frames[0].size
    rows = math.ceil(len(frames) / cols)
    im = Image.new("RGBA", (margin * 2 + cols * w + (cols - 1) * spacing, margin * 2 + rows * h + (rows - 1) * spacing))
    for i, f in enumerate(frames):
        x, y = margin + (i % cols) * (w + spacing), margin + (i // cols) * (h + spacing)
        if extrude:  # repeat edge pixels so scaled tiles never show seams
            for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (1, 1), (-1, 1), (1, -1)):
                im.paste(f, (x + dx, y + dy))
        im.paste(f, (x, y))
    im.save(OUT / f"{name}.png")
    print(f"{name}.png {im.size[0]}x{im.size[1]} ({len(frames)} frames)")


# ------------------------------------------------------------------ ground tiles
def snow_tile(seed):
    a, r = Art(64, 64, SNOW), random.Random(seed)
    if seed:
        for _ in range(2 + seed % 3):
            x, y, w = r.randint(12, 50), r.randint(8, 54), r.randint(6, 12)
            a.oval(x, y, w, w * .35, SNOW_LO, a=70)
            a.oval(x - 1, y - 2, w * .8, w * .25, SNOW_HI, a=60)
    if seed in (3, 6):
        for _ in range(3):
            x, y = r.randint(14, 50), r.randint(16, 50)
            a.line([(x, y), (x - 3, y - 7)], "#51679b", 1.5)
            a.line([(x, y), (x + 3, y - 8)], "#51679b", 1.5)
    if seed == 5:
        a.oval(34, 36, 8, 5, "#5c6a94"); a.oval(33, 33, 7, 3.5, SNOW_HI)
    if seed == 7:
        for i in range(4):
            a.oval(12 + i * 13, 40 - i * 7 + (i % 2) * 7, 2.6, 2, SNOW_LO)
    return a.out()


def road_tile(mask):
    """mask bits: 1 north, 2 east, 4 south, 8 west."""
    a = Art(64, 64, SNOW)
    e, road = 7, "#3b4266"
    arms = [(1, (e, 0, 64 - 2 * e, 64 - e)), (2, (e, e, 64 - e, 64 - 2 * e)), (4, (e, e, 64 - 2 * e, 64 - e)), (8, (0, e, 64 - e, 64 - 2 * e))]
    for col, grow in ((SNOW_HI, 4), (road, 0)):
        for bit, (x, y, w, h) in arms:
            if mask & bit or mask == 0:
                horiz = bit in (2, 8)
                a.rect(x - (0 if horiz else grow), y - (grow if horiz else 0),
                       w + (0 if horiz else 2 * grow), h + (2 * grow if horiz else 0), col, 0)
        a.rect(e - grow, e - grow, 64 - 2 * e + 2 * grow, 64 - 2 * e + 2 * grow, col, 10)
    # arms again, so the rounded hub keeps square joins
    for bit, (x, y, w, h) in arms:
        if mask & bit:
            a.rect(x, y, w, h, road, 0) if bin(mask).count("1") > 1 else None
    # packed snow in wheel tracks and the centre line
    dash = "#e7c66a"
    if mask in (5, 1, 4):
        a.rect(30.5, 6, 3, 20, dash, 1); a.rect(30.5, 38, 3, 20, dash, 1)
    elif mask in (10, 2, 8):
        a.rect(6, 30.5, 20, 3, dash, 1); a.rect(38, 30.5, 20, 3, dash, 1)
    elif bin(mask).count("1") >= 3:
        for bit in (1, 2, 4, 8):
            if mask & bit:
                for i in range(5):
                    p = 14 + i * 8
                    if bit == 1: a.rect(p, 1, 4, 6, "#b9c3e3")
                    if bit == 4: a.rect(p, 57, 4, 6, "#b9c3e3")
                    if bit == 8: a.rect(1, p, 6, 4, "#b9c3e3")
                    if bit == 2: a.rect(57, p, 6, 4, "#b9c3e3")
    return a.out()


def sidewalk():
    a = Art(64, 64, "#7f8bb3")
    for x in (0, 32):
        for y in (0, 32):
            a.rect(x + 1, y + 1, 30, 30, "#939fc6" if (x + y) % 64 else "#99a5cc", 2)
    a.oval(14, 52, 9, 3, SNOW_HI, a=150)
    return a.out()


def plaza(v):
    a = Art(64, 64, "#6d6488")
    for i in range(4):
        for j in range(4):
            c = ["#8a7f9f", "#94889f", "#82779a", "#8d8199"][(i * 3 + j * 5 + v) % 4]
            a.rect(i * 16 + 1, j * 16 + 1, 14, 14, c, 3)
    if v:
        a.poly([(32, 8), (38, 26), (56, 32), (38, 38), (32, 56), (26, 38), (8, 32), (26, 26)], "#e2c987", "#6d6488", 1.5)
    return a.out()


def lawn(v):
    a, r = Art(64, 64, "#5f9488"), random.Random(40 + v)
    for _ in range(9):
        x, y = r.randint(6, 58), r.randint(8, 58)
        a.line([(x, y), (x - 2, y - 5)], "#47796f", 1.4); a.line([(x, y), (x + 2, y - 6)], "#7db3a2", 1.4)
    for _ in range(3):
        a.oval(r.randint(14, 50), r.randint(14, 50), r.randint(5, 10), 3.5, SNOW_HI, a=150)
    return a.out()


def park_path():
    a, r = Art(64, 64, "#a08f8a"), random.Random(9)
    for _ in range(16):
        a.oval(r.randint(5, 59), r.randint(5, 59), 3, 2.2, "#b7a69d" if r.random() < .5 else "#8b7b7b")
    return a.out()


def forest_floor(v):
    a, r = Art(64, 64, "#7c92c6"), random.Random(70 + v)
    for _ in range(5):
        a.oval(r.randint(10, 54), r.randint(10, 54), r.randint(5, 11), 4, "#6a80b5" if r.random() < .5 else "#93a8d8", a=120)
    return a.out()


def sheet_tiles():
    frames = [snow_tile(i) for i in range(8)] + [road_tile(m) for m in range(16)]
    frames += [sidewalk(), plaza(0), plaza(1), lawn(0), lawn(1), park_path(), forest_floor(0), forest_floor(1)]
    sheet("tiles", frames, 8, 1, 2, True)


# ------------------------------------------------------------------ props and trees
def sheet_props():
    fr = []
    a = Art(64, 64)  # 0 bench
    a.oval(34, 48, 24, 6, INK, a=70); a.rect(10, 24, 44, 9, "#a8643f", 2, INK); a.rect(10, 35, 44, 10, "#c07a4c", 2, INK)
    a.rect(13, 45, 5, 7, INK); a.rect(46, 45, 5, 7, INK); a.rect(11, 22, 42, 4, SNOW_HI, 2); fr.append(a.out())
    a = Art(64, 64)  # 1 lamp post
    a.oval(34, 57, 12, 4, INK, a=80); a.rect(29, 22, 6, 35, "#2b3158", 2); a.rect(25, 53, 14, 5, "#2b3158", 2)
    a.rect(22, 6, 20, 20, "#ffe08a", 5, "#2b3158", 3); a.rect(20, 3, 24, 5, SNOW_HI, 2); fr.append(a.out())
    a = Art(64, 64)  # 2 snowman
    a.oval(36, 54, 20, 6, INK, a=70); a.oval(32, 44, 16, 14, "#e9f1ff", "#5f73a6", 1.5); a.oval(32, 24, 11, 11, "#f5f9ff", "#5f73a6", 1.5)
    a.rect(21, 30, 22, 6, "#d63f4c", 3); a.rect(37, 33, 6, 12, "#d63f4c", 2); a.rect(23, 5, 18, 10, "#23294b", 2); a.rect(18, 13, 28, 4, "#23294b", 2)
    a.oval(28, 22, 1.6, 1.6, INK); a.oval(36, 22, 1.6, 1.6, INK); a.poly([(32, 24), (43, 27), (32, 28)], "#ff9440"); fr.append(a.out())
    a = Art(64, 64)  # 3 hedge
    a.rect(2, 26, 60, 32, "#2f6a5c", 9, "#1d443f"); a.rect(4, 22, 56, 14, SNOW_HI, 7)
    for x in (12, 27, 42, 54): a.oval(x, 48, 2.2, 2.2, "#e0505c")
    fr.append(a.out())
    a = Art(64, 64)  # 4 parked gift pile
    a.oval(34, 54, 24, 6, INK, a=70)
    for x, y, w, h, c, k in ((8, 28, 24, 26, "#d94452", "#ffe08a"), (32, 34, 24, 20, "#3e8bd8", "#f5f9ff"), (22, 14, 20, 18, "#3fae74", "#ffd84d")):
        a.rect(x, y, w, h, c, 3, INK, 1.5); a.rect(x + w / 2 - 2, y + 1, 4, h - 2, k); a.rect(x + 1, y + h / 2 - 2, w - 2, 4, k)
    fr.append(a.out())
    a = Art(64, 64)  # 5 bush
    a.oval(34, 50, 24, 7, INK, a=70)
    for x, y, r in ((20, 42, 13), (43, 42, 14), (32, 34, 15)): a.oval(x, y, r, r * .9, "#2f6a5c", "#1d443f", 1.5)
    a.oval(31, 27, 12, 5, SNOW_HI); a.oval(45, 35, 7, 3, SNOW_HI); fr.append(a.out())
    sheet("props", fr, None, 0, 0)


def snowman(pose):
    """The snowman prop with stick arms. Faces right; the game mirrors it to throw left."""
    a = Art(64, 64)
    lean = {"windup": -2, "throw": 3}.get(pose, 0)
    stick = "#6e4a3a"
    a.oval(36, 54, 20, 6, INK, a=70)
    a.line([(20, 40), (9, 34 if pose != "wave" else 27), (5, 36 if pose != "wave" else 22)], stick, 3)
    a.oval(32, 44, 16, 14, "#e9f1ff", "#5f73a6", 1.5); a.oval(32 + lean, 24, 11, 11, "#f5f9ff", "#5f73a6", 1.5)
    hand = {"windup": (45, 9), "throw": (59, 33)}.get(pose, (56, 33))
    elbow = {"windup": (52, 26), "throw": (50, 34)}.get(pose, (51, 37))
    a.line([(43, 40), elbow, hand], stick, 3)
    if pose != "windup":
        x, y = hand
        a.line([(x - 1, y), (x + 3, y - 4)], stick, 2); a.line([(x - 1, y), (x + 3, y + 3)], stick, 2)
    else:
        a.oval(hand[0], hand[1] - 2, 6, 6, "#ffffff", "#5f73a6", 1.5)
    n = lean
    a.rect(21 + n, 30, 22, 6, "#d63f4c", 3); a.rect(37 + n, 33, 6, 12, "#d63f4c", 2); a.rect(23 + n, 5, 18, 10, "#23294b", 2); a.rect(18 + n, 13, 28, 4, "#23294b", 2)
    a.oval(28 + n, 22, 1.6, 1.6, INK); a.oval(36 + n, 22, 1.6, 1.6, INK); a.poly([(32 + n, 24), (43 + n, 27), (32 + n, 28)], "#ff9440")
    if pose == "throw": a.oval(31 + n, 30, 2.6, 1.8, INK)
    return a.out()


def snowball(stage):
    """Stage 0 is the ball; 1 to 3 are the splat growing and falling apart."""
    a = Art(48, 48)
    if stage == 0:
        a.oval(24, 24, 9, 9, "#ffffff", "#5f73a6", 1.8); a.oval(21, 21, 4, 3, "#dfe9ff")
        return a.out()
    r = random.Random(5)
    if stage < 3: a.oval(24, 24, 12 - stage * 2, 10 - stage * 2, "#ffffff", "#8ea3d2", 1.2)
    for i in range(9):
        t = i * math.tau / 9 + r.random() * .4
        d, s_ = 7 + stage * 4 + r.random() * 2, 4.6 - stage * .9 + r.random()
        a.oval(24 + math.cos(t) * d, 24 + math.sin(t) * d * .85, s_, s_, "#ffffff", "#8ea3d2", 1)
    return a.out()


def sheet_snowmen():
    sheet("snowman", [snowman(p) for p in ("still", "wave", "windup", "throw")])
    sheet("snowball", [snowball(i) for i in range(4)])


def bird(body, belly, wing, flap):
    """A little bird flying right. flap is -1 (wings up), 0 or 1 (wings down)."""
    a = Art(40, 40)
    a.poly([(12, 21), (2, 17), (4, 22), (2, 26)], wing, INK, 1)
    a.oval(18, 21, 9, 6.5, body, INK, 1.3); a.oval(19, 23.5, 6.5, 3.4, belly)
    a.oval(27, 17, 5.6, 5.4, body, INK, 1.3); a.poly([(31.5, 15.5), (37, 17.5), (31.5, 19.5)], "#ffb13d", INK, .8)
    a.oval(28.6, 16, 1.2, 1.2, INK)
    tip = {-1: (10, 4), 0: (6, 15), 1: (11, 35)}[flap]
    a.poly([(22, 19), (13, 20), tip, (tip[0] + 6, tip[1] + (2 if flap < 0 else -1))], wing, INK, 1.2)
    return a.out()


def sheet_birds():
    kinds = (("#d8434f", "#f2b6a6", "#a52b3c"), ("#4a8fdc", "#e4eefc", "#2f66ac"), ("#f0b93e", "#fff0c2", "#c4862a"))
    sheet("birds", [bird(*k, f) for k in kinds for f in (-1, 0, 1)], 3)


def pine(tone, h, w, lean=0):
    a = Art(128, 128)
    a.oval(72, 116, w * .62, 9, INK, a=90)
    a.rect(58, 98, 12, 18, "#4b3548", 2)
    top = 114 - h
    for i in range(4):
        y0 = top + i * h * .18
        y1 = y0 + h * .36
        ww = w * (.42 + i * .195) / 2 * 1.02
        cx = 64 + lean * (3 - i)
        base = shade(tone, -.10 + i * -.05)
        a.poly([(cx, y0), (cx + ww, y1), (cx + ww * .5, y1 + 5), (cx, y1 + 1), (cx - ww * .5, y1 + 5), (cx - ww, y1)], base, "#16323d", 1.5)
        a.poly([(cx, y0), (cx - ww * .72, y1 - 4), (cx - ww * .38, y1 - 7), (cx - ww * .1, y1 - 12)], "#b9cdf2", a=235)
        a.poly([(cx, y0), (cx + ww * .45, y1 - 12), (cx + ww * .18, y1 - 14)], "#dbe7ff", a=235)
    return a.out()


def bare_tree():
    a = Art(128, 128)
    a.oval(70, 116, 26, 7, INK, a=80)
    br = "#4b3a55"
    a.line([(64, 116), (64, 66)], br, 9)
    for p in ([(64, 86), (40, 62), (32, 40)], [(64, 78), (88, 54), (94, 32)], [(64, 70), (60, 40), (66, 22)], [(46, 68), (30, 62)], [(80, 62), (100, 56)], [(61, 46), (48, 30)]):
        a.line(p, br, 5); a.line([(x - 1, y - 2) for x, y in p], SNOW_HI, 1.6)
    return a.out()


def sheet_trees():
    sheet("trees", [pine("#2f7a72", 98, 78), pine("#2a6a74", 86, 70, 1), pine("#378069", 108, 84, -1), bare_tree()], 4)


def big_tree():
    a = Art(256, 256)
    a.oval(140, 232, 82, 15, INK, a=100); a.rect(114, 204, 28, 30, "#5b3d42", 4, INK)
    for i in range(6):
        y0, y1, ww = 24 + i * 28, 24 + i * 28 + 62, 34 + i * 12.5
        a.poly([(128, y0), (128 + ww, y1), (128 + ww * .5, y1 + 8), (128, y1 + 2), (128 - ww * .5, y1 + 8), (128 - ww, y1)], shade("#2c8064", -.04 * i), "#123a3a", 2)
        a.poly([(128, y0), (128 - ww * .7, y1 - 8), (128 - ww * .35, y1 - 13), (124, y1 - 24)], "#a9cde0", a=120)
    n = 0
    for i in range(6):
        y, ww = 24 + i * 28 + 56, 28 + i * 12
        k = 3 + i
        for j in range(k):
            x = 128 - ww + 2 * ww * j / (k - 1)
            a.oval(x, y + math.sin(j / (k - 1) * math.pi) * 8, 5, 5, BULBS[n % 5], INK, 1); n += 1
    star = [(128 + math.cos(-math.pi / 2 + i * math.pi / 5) * (18 if i % 2 == 0 else 8), 22 + math.sin(-math.pi / 2 + i * math.pi / 5) * (18 if i % 2 == 0 else 8)) for i in range(10)]
    a.poly(star, "#ffe27a", "#a86c1c", 2)
    return a.out()


def fountain():
    a = Art(256, 256)
    a.oval(134, 168, 86, 52, INK, a=90); a.oval(128, 156, 82, 52, "#8c94b8", INK, 3); a.oval(128, 148, 82, 50, "#b4bddd", INK, 3)
    a.oval(128, 150, 68, 39, "#7fc4ea", "#5a6694", 3); a.oval(112, 142, 30, 10, "#c5e9fb", a=170)
    a.rect(119, 96, 18, 56, "#9aa3c6", 4, INK, 2); a.oval(128, 98, 34, 16, "#b4bddd", INK, 3); a.oval(128, 95, 26, 10, "#a5dcf5")
    for x in (100, 112, 144, 156): a.poly([(x - 4, 108), (x + 4, 108), (x, 130)], "#d9f2ff")
    a.oval(128, 80, 10, 16, "#d9f2ff", "#5a6694", 2)
    return a.out()


def pond():
    a = Art(256, 256)
    a.oval(128, 140, 112, 74, SNOW_HI); a.oval(128, 142, 102, 65, "#5e8ec0"); a.oval(128, 146, 98, 60, "#9ed1ef")
    for p in ([(70, 130), (110, 150), (150, 138)], [(120, 170), (160, 176), (190, 158)], [(90, 172), (108, 184)], [(150, 112), (184, 122)]): a.line(p, "#dff4ff", 2.5)
    a.oval(94, 116, 26, 8, "#d8f1ff", a=150)
    return a.out()


def gazebo():
    a = Art(256, 256)
    a.oval(136, 196, 84, 24, INK, a=90); a.oval(128, 188, 76, 24, "#8a7f9f", INK, 3)
    for x in (62, 96, 154, 188): a.rect(x, 112, 8, 76, "#efe6ea", 2, INK, 2)
    a.rect(60, 160, 40, 8, "#efe6ea", 2, INK, 1.5); a.rect(156, 160, 40, 8, "#efe6ea", 2, INK, 1.5)
    a.poly([(128, 34), (214, 112), (170, 126), (86, 126), (42, 112)], "#b9404f", INK, 3)
    a.poly([(128, 34), (150, 125), (106, 125)], "#d65a66"); a.poly([(128, 34), (190, 90), (150, 78), (128, 88), (100, 76), (66, 90)], SNOW_HI)
    a.oval(128, 32, 8, 8, "#ffe27a", INK, 2)
    return a.out()


# ------------------------------------------------------------------ buildings
LIT, DARK = "#ffd977", "#27305a"


def window(a, x, y, w, h, lit, frame="#e8ecfa"):
    a.rect(x - 2, y - 2, w + 4, h + 4, frame, 2, INK, 1)
    a.rect(x, y, w, h, LIT if lit else DARK, 1)
    if lit: a.rect(x + 1, y + 1, w - 2, h * .4, "#fff3c4", 1)
    a.rect(x + w / 2 - .8, y, 1.6, h, frame); a.rect(x, y + h / 2 - .8, w, 1.6, frame)


def shingles(a, x, y, w, h, c):
    for j in range(int(h // 9)):
        a.line([(x + 3, y + 9 * (j + 1)), (x + w - 3, y + 9 * (j + 1))], shade(c, -.2), 1.4)


def house(roof, wall, door, lit):
    """128x128. Eaves run x 6..122 at y 84; chimney top centre is (94, 22)."""
    a = Art(128, 128)
    a.rect(16, 34, 112, 90, INK, 8, a=80)
    a.rect(12, 74, 104, 46, wall, 3, INK)
    for y in (94, 104, 112): a.line([(14, y), (114, y)], shade(wall, -.12), 1.2)
    window(a, 22, 92, 20, 17, lit); window(a, 86, 92, 20, 17, lit)
    a.rect(53, 90, 22, 30, door, 3, INK); a.oval(70, 107, 1.8, 1.8, "#ffe08a"); a.rect(49, 117, 30, 5, "#a7b0d2", 2)
    a.rect(6, 22, 116, 64, roof, 6, INK, 2.5)
    a.rect(8, 24, 112, 28, shade(roof, .14), 5); shingles(a, 8, 24, 112, 60, roof)
    a.rect(6, 50, 116, 5, shade(roof, -.28))
    # snow lies along the ridge and in the corners
    a.poly([(8, 24), (120, 24), (120, 33), (104, 38), (92, 33), (72, 41), (52, 34), (34, 39), (20, 33), (8, 37)], "#e4ecff")
    a.poly([(8, 84), (8, 74), (24, 77), (40, 80), (58, 84)], "#e4ecff"); a.poly([(120, 84), (120, 70), (108, 78), (92, 84)], "#e4ecff")
    a.rect(83, 14, 24, 30, "#a4574f", 2, INK); a.line([(84, 30), (106, 30)], "#7f3f3d", 1.5); a.rect(80, 10, 30, 11, "#eef3ff", 4, INK, 1.5)
    a.oval(95, 15, 8, 3.2, "#262036")
    return a.out()


def house_back(roof, wall, door, lit):
    """The same house facing away, up the screen: its porch is at the top and we see the back wall."""
    a = Art(128, 128)
    a.rect(16, 34, 112, 90, INK, 8, a=80)
    # front steps and porch roof, on the far side
    a.rect(33, 0, 34, 12, "#ffe9ae" if lit else "#a7b0d2", 2, INK, 1.5); a.rect(37, 0, 26, 5, "#c3cbe6" if not lit else "#fff6d6", 1)
    a.poly([(24, 24), (30, 9), (70, 9), (76, 24)], shade(roof, .1), INK, 2); a.poly([(31, 10), (69, 10), (72, 17), (58, 14), (44, 18), (28, 16)], "#e4ecff")
    a.rect(12, 74, 104, 46, wall, 3, INK)
    for y in (94, 104, 112): a.line([(14, y), (114, y)], shade(wall, -.12), 1.2)
    window(a, 26, 93, 14, 13, lit); window(a, 57, 93, 14, 13, lit); window(a, 88, 93, 14, 13, lit)
    for i, (x, y) in enumerate(((20, 115), (28, 115), (36, 115), (24, 109), (32, 109))):  # wood pile
        a.oval(x, y, 4.2, 4.2, "#a8703f", INK, 1); a.oval(x, y, 1.8, 1.8, "#d9a66a")
    a.rect(6, 22, 116, 64, roof, 6, INK, 2.5)
    a.rect(8, 24, 112, 28, shade(roof, .14), 5); shingles(a, 8, 24, 112, 60, roof)
    a.rect(6, 50, 116, 5, shade(roof, -.28))
    a.poly([(8, 24), (120, 24), (120, 31), (100, 36), (80, 31), (60, 39), (40, 32), (24, 38), (8, 33)], "#e4ecff")
    a.poly([(8, 84), (8, 72), (28, 78), (52, 84)], "#e4ecff"); a.poly([(120, 84), (120, 74), (100, 79), (78, 84)], "#e4ecff")
    a.rect(83, 14, 24, 30, "#a4574f", 2, INK); a.line([(84, 30), (106, 30)], "#7f3f3d", 1.5); a.rect(80, 10, 30, 11, "#eef3ff", 4, INK, 1.5)
    a.oval(95, 15, 8, 3.2, "#262036")
    return a.out()


def house_decor(phase, back=False):
    """Drawn over any house: light strings on the eaves and ridge, wreath, candy canes by the door."""
    a = Art(128, 128)

    def string(x0, x1, y, n, off):
        pts = [(x0 + (x1 - x0) * i / (n * 4), y + abs(math.sin(i / 4 * math.pi)) * 4) for i in range(n * 4 + 1)]
        a.line(pts, "#1f4a3d", 1.8)
        for i in range(n + 1):
            x, on = x0 + (x1 - x0) * i / n, (i + phase + off) % 2 == 0
            c = BULBS[(i + off) % 5]
            if on: a.oval(x, y + 3, 7, 7, c, a=70)
            a.oval(x, y + 3, 4.2, 4.2, c if on else shade(c, -.45), INK, .8)
    string(8, 120, 84, 9, 0); string(8, 120, 50, 8, 1)
    for x in (8, 120):
        for i in range(3):
            c, on = BULBS[(i + 2) % 5], (i + phase) % 2 == 0
            a.oval(x, 58 + i * 9, 3.8, 3.8, c if on else shade(c, -.45), INK, .8)
    if back:
        string(27, 73, 18, 5, 1)
        for x, f in ((22, -1), (78, 1)):
            a.line([(x, 20), (x, 8), (x + 3 * f, 5), (x + 6 * f, 8)], "#fff", 4); a.line([(x - 1, 17), (x + 1, 15)], "#ff4d5e", 2); a.line([(x - 1, 11), (x + 1, 9)], "#ff4d5e", 2)
        return a.out()
    a.oval(64, 100, 7.5, 7.5, "#2f9a5c", "#14472f", 1.2); a.oval(64, 100, 3, 3, "#7a3037"); a.poly([(64, 106), (58, 111), (60, 104)], "#ff4d5e"); a.poly([(64, 106), (70, 111), (68, 104)], "#ff4d5e")
    # candy canes by the door
    for x, f in ((46, 1), (82, -1)):
        a.line([(x, 121), (x, 108), (x + 3 * f, 105), (x + 6 * f, 108)], "#fff", 4); a.line([(x - 1, 118), (x + 1, 116)], "#ff4d5e", 2); a.line([(x - 1, 112), (x + 1, 110)], "#ff4d5e", 2)
    return a.out()


def big_base(a, wall, lit, top=112, y1=178):
    a.rect(20, 50, 172, 136, INK, 8, a=80); a.rect(14, top, 164, y1 - top, wall, 3, INK, 2.5)


def school(roof, lit):
    a = Art(192, 192)
    big_base(a, "#b8604f", lit)
    for y in (134, 148, 162): a.line([(16, y), (176, y)], "#9a4b41", 1.2)
    for x in (24, 50, 120, 146): window(a, x, 138, 18, 22, lit)
    a.rect(80, 130, 32, 48, "#e8ecfa", 2, INK); a.rect(84, 140, 11, 38, "#2d5b8c", 1); a.rect(97, 140, 11, 38, "#2d5b8c", 1)
    a.rect(8, 40, 176, 84, roof, 5, INK, 2.5); a.rect(16, 48, 160, 68, shade(roof, .13), 4)
    a.rect(16, 48, 160, 16, "#e4ecff", 4); a.poly([(16, 116), (16, 96), (40, 104), (66, 116)], "#e4ecff")
    for x in (34, 134): a.rect(x, 76, 24, 18, LIT if lit else "#6b7cab", 2, INK, 2)
    # bell tower
    a.rect(74, 58, 44, 74, "#c97058", 3, INK, 2.5); a.poly([(68, 62), (96, 20), (124, 62)], shade(roof, -.15), INK, 2.5); a.poly([(96, 20), (110, 41), (96, 46), (82, 41)], "#e4ecff")
    a.oval(96, 78, 13, 13, "#fbf6e4", INK, 2.5); a.line([(96, 78), (96, 70)], INK, 2); a.line([(96, 78), (102, 81)], INK, 2)
    a.rect(66, 100, 60, 16, "#fbf6e4", 3, INK, 2); a.text(96, 108, "SCHOOL", 12, "#2c3566")
    return a.out()


def church(roof, lit):
    a = Art(192, 192)
    a.rect(34, 40, 142, 146, INK, 8, a=80); a.rect(28, 116, 136, 62, "#cfd3e6", 3, INK, 2.5)
    for y in (134, 150, 164): a.line([(30, y), (162, y)], "#b1b7d2", 1.4)
    glass = ["#ff9a5c", "#ffe07a", "#7ee0b0"] if lit else ["#3f3a68", "#36447a", "#2d4c70"]
    for x in (38, 136):
        a.rect(x, 134, 18, 32, "#8b92b8", 9, INK, 1.5)
        for i, c in enumerate(glass): a.rect(x + 3, 138 + i * 8, 12, 7, c, 2 if i else 4)
    a.poly([(20, 124), (30, 40), (162, 40), (172, 124)], roof, INK, 2.5); shingles(a, 30, 50, 132, 66, roof)
    a.poly([(30, 41), (162, 41), (163, 54), (140, 62), (122, 54), (70, 54), (50, 64), (29, 54)], "#e4ecff")
    a.rect(70, 78, 52, 100, "#dfe3f3", 2, INK, 2.5); a.rect(82, 144, 28, 34, "#7a4a3d", 12, INK, 2); a.rect(82, 160, 28, 18, "#7a4a3d"); a.line([(96, 146), (96, 178)], INK, 1.5)
    a.oval(96, 122, 12, 12, "#8b92b8", INK, 2)
    for i, c in enumerate(glass * 2): a.d.pieslice([(96 - 9) * S, (122 - 9) * S, (96 + 9) * S, (122 + 9) * S], i * 60, i * 60 + 60, fill=rgba(c))
    a.poly([(62, 84), (96, 18), (130, 84)], shade(roof, -.18), INK, 2.5); a.poly([(96, 18), (112, 49), (98, 58), (84, 44)], "#e4ecff")
    a.rect(94, 2, 4, 20, "#ffe08a", 1); a.rect(89, 7, 14, 4, "#ffe08a", 1)
    return a.out()


def shop(label, roof, stripe, wall, lit):
    a = Art(192, 192)
    big_base(a, wall, lit)
    a.rect(24, 142, 56, 30, "#e8ecfa", 2, INK); a.rect(28, 146, 48, 22, LIT if lit else DARK, 1)
    a.rect(112, 142, 56, 30, "#e8ecfa", 2, INK); a.rect(116, 146, 48, 22, LIT if lit else DARK, 1)
    for x in (34, 50, 64, 122, 138, 152): a.rect(x, 158, 8, 10, shade(stripe, -.1 if lit else -.55), 2)
    a.rect(84, 140, 24, 38, shade(wall, -.4), 2, INK); a.rect(88, 145, 16, 18, LIT if lit else DARK, 1)
    a.rect(8, 36, 176, 78, roof, 5, INK, 2.5); a.rect(18, 46, 156, 58, shade(roof, .16), 3)
    a.rect(18, 46, 156, 12, "#e4ecff", 3); a.poly([(18, 104), (18, 88), (44, 96), (60, 104)], "#e4ecff"); a.poly([(174, 104), (174, 82), (152, 94), (136, 104)], "#e4ecff")
    a.rect(128, 62, 32, 26, "#a7b0d2", 3, INK, 2); a.oval(144, 75, 9, 9, "#5f6a96", INK, 1.5)
    for ang in range(0, 180, 60):
        c, s_ = math.cos(math.radians(ang)) * 7, math.sin(math.radians(ang)) * 7
        a.line([(144 - c, 75 - s_), (144 + c, 75 + s_)], "#cfd6ee", 2)
    if lit: a.rect(38, 64, 30, 20, LIT, 2, INK, 2)
    else: a.rect(38, 64, 30, 20, "#6b7cab", 2, INK, 2)
    for i in range(11):  # awning
        a.rect(10 + i * 15.6, 122, 15.6, 16, stripe if i % 2 == 0 else "#f6f3ee", 0); a.oval(10 + i * 15.6 + 7.8, 138, 7.8, 5, stripe if i % 2 == 0 else "#f6f3ee")
    a.line([(10, 122), (182, 122)], INK, 2)
    a.rect(44, 100, 104, 24, "#2c3566", 6, "#ffe08a", 2); a.text(96, 112, label, 17, "#fff6d6")
    return a.out()


def sheet_buildings():
    hs = [("#b5434f", "#e9dcc7", "#2f6e63"), ("#3f7fae", "#e6e2ee", "#b5434f"), ("#4d8a68", "#efdcc0", "#8a4a35"),
          ("#7c5a9c", "#e2e6f2", "#d08a3a"), ("#c1763e", "#dfe5ea", "#3a5c94"), ("#4d5686", "#eccfc4", "#8f3d4d")]
    shops = [("BAKERY", "#a96b4c", "#e2574c", "#ecd3ae"), ("TOYS", "#4a78b8", "#3fae74", "#f0d9d9"),
             ("BANK", "#5f6a96", "#3e8bd8", "#cfd6e6"), ("DINER", "#8b4a74", "#f0a63c", "#d9e2ea"),
             ("BOOKS", "#467a6f", "#8a5bb8", "#e9dcc7")]
    for name, lit in (("", False), ("_lit", True)):
        sheet("houses" + name, [house(*h, lit) for h in hs] + [house_back(*h, lit) for h in hs], 6)
        sheet("civic" + name, [school("#5a6790", lit), school("#6a7a5c", lit), church("#56608f", lit), church("#8a4f5c", lit)] + [shop(*s, lit) for s in shops])
    sheet("house_decor", [house_decor(p, back) for back in (False, True) for p in (0, 1)])
    sheet("landmarks", [big_tree(), fountain(), pond(), gazebo()])


# ------------------------------------------------------------------ actors
def reindeer(a, x, y, ph, lead):
    c = "#9b6544"
    for i, (dx, s_) in enumerate(((-10, -1), (-10, 1), (8, -1), (8, 1))):
        off = math.sin(ph + i * math.pi * .5) * 5
        a.line([(x + dx, y + s_ * 4), (x + dx + off, y + s_ * 8.5)], "#6f452f", 3)
    a.oval(x, y, 15, 6.5, c, INK, 1.4); a.oval(x - 1, y - 1, 9, 3, shade(c, .2)); a.oval(x - 15, y, 3.4, 2.6, "#f3e7da")
    a.rect(x - 4, y - 7, 5, 14, "#d63f4c", 1)
    for s_ in (-1, 1):
        a.line([(x + 17, y + s_ * 2), (x + 13, y + s_ * 9), (x + 7, y + s_ * 12)], "#e9cfa0", 2); a.line([(x + 14, y + s_ * 7), (x + 18, y + s_ * 11)], "#e9cfa0", 2)
    a.oval(x + 19, y, 7, 4.6, shade(c, .08), INK, 1.4)
    if lead: a.oval(x + 26, y, 5, 5, "#ff4d5e", a=90)
    a.oval(x + 25.5, y, 2.8, 2.8, "#ff4d5e" if lead else INK)


def sleigh(ph, santa=True):
    """208x88, facing right, seen from straight above."""
    a = Art(208, 88)
    for y in (33, 55): a.line([(56, y), (184, y)], "#5b3444", 1.6)
    for i, x in enumerate((108, 160)):
        reindeer(a, x, 27, ph + i, False); reindeer(a, x, 61, ph + i + 2, i == 1)
    for y in (18, 70): a.line([(6, y), (62, y), (72, y + (6 if y < 44 else -6))], "#ffd36b", 4)
    a.rect(8, 22, 58, 44, "#c02f40", 12, INK, 2.2); a.rect(13, 27, 48, 34, "#8c1f31", 8); a.line([(12, 24), (60, 24)], "#ffd36b", 2); a.line([(12, 64), (60, 64)], "#ffd36b", 2)
    a.oval(24, 44, 13, 15, "#7b5a3c", INK, 1.6)
    for x, y, c in ((18, 38, "#3fae74"), (28, 36, "#3e8bd8"), (24, 50, "#ffd84d"), (16, 50, "#ff8bf0")): a.rect(x - 4, y - 4, 9, 9, c, 2, INK, 1); a.line([(x + .5, y - 4), (x + .5, y + 5)], "#fff", 1.5)
    if santa:
        a.oval(47, 44, 10, 15, "#e33b4b", INK, 1.8)
        for y in (31, 57): a.line([(48, y), (59, 44 + (y - 44) * .6)], "#e33b4b", 6); a.oval(60, 44 + (y - 44) * .6, 3.4, 3.4, "#f5f9ff")
        a.oval(50, 44, 8.5, 8.5, "#f5f9ff", INK, 1.4); a.oval(48, 44, 6.4, 6.8, "#e33b4b"); a.line([(46, 44), (38, 48)], "#e33b4b", 5); a.oval(36, 49, 3.6, 3.6, "#fff")
    return a.out()


def santa_front(pose):
    a = Art(64, 80)
    if pose != "chimney": a.oval(33, 74, 18, 4, INK, a=80)
    if pose == "sack": a.oval(48, 46, 14, 18, "#9b7448", INK, 2); a.line([(44, 30), (50, 34)], "#6e4d2c", 4)
    if pose != "chimney":
        for x in (23, 34): a.rect(x, 60, 9, 13, "#c62f40", 1); a.rect(x - 1, 68, 11, 7, "#23294b", 2)
    if pose == "caught":
        for f in (-1, 1): a.line([(32 + f * 13, 46), (32 + f * 24, 32), (32 + f * 22, 18)], "#e33b4b", 8); a.oval(32 + f * 22, 13, 4.6, 4.6, "#23294b")
    else:
        for f in (-1, 1): a.line([(32 + f * 13, 44), (32 + f * 19, 57)], "#e33b4b", 8); a.oval(32 + f * 19, 59, 4.4, 4.4, "#23294b")
    a.oval(32, 50, 17, 17, "#e33b4b", INK, 1.8); a.rect(29, 36, 6, 30, "#f5f9ff"); a.rect(16, 52, 32, 6, "#23294b"); a.rect(28, 51, 8, 8, "#ffd36b", 1)
    a.oval(32, 28, 12, 12, "#f3c3a2", INK, 1.5); a.oval(32, 35, 13, 10, "#fdfdff"); a.oval(32, 28, 3, 2.4, "#ea9b83")
    a.oval(27, 25, 1.6, 1.6, INK); a.oval(37, 25, 1.6, 1.6, INK)
    if pose == "caught": a.oval(32, 36, 3, 3, "#7a3037")
    a.poly([(20, 19), (30, 4), (46, 6), (51, 17), (44, 19)], "#e33b4b", INK, 1.5); a.rect(18, 16, 28, 7, "#fdfdff", 3, INK, 1); a.oval(51, 18, 4, 4, "#fdfdff", INK, 1)
    return a.out()


def police(phase):
    """96x56, facing right, seen from above. Phase 0 and 1 flash; 2 has the light bar off."""
    a = Art(96, 56)
    a.rect(8, 11, 84, 40, INK, 12, a=90)
    for x in (18, 64):
        for y in (5, 43): a.rect(x, y, 15, 7, "#151a33", 2)
    a.rect(6, 8, 84, 40, "#f3f5fd", 11, INK, 2); a.rect(8, 10, 22, 36, "#29386f", 8); a.rect(66, 10, 22, 36, "#29386f", 8); a.rect(22, 10, 8, 36, "#f3f5fd"); a.rect(66, 10, 6, 36, "#f3f5fd")
    a.poly([(60, 13), (70, 16), (70, 40), (60, 43)], "#7fb4e0", INK, 1.4); a.poly([(32, 14), (25, 17), (25, 39), (32, 42)], "#7fb4e0", INK, 1.4); a.rect(33, 14, 26, 28, "#fff", 3)
    a.rect(42, 12, 9, 15, "#ff4354" if phase == 0 else "#7d2030", 2, INK, 1); a.rect(42, 29, 9, 15, "#4b9bff" if phase == 1 else "#1f3d7a", 2, INK, 1)
    for y in (15, 37): a.oval(87, y + 2, 3, 4, "#fff2b8")
    return a.out()


def officer():
    a = Art(64, 80)
    a.oval(33, 74, 16, 4, INK, a=80)
    for x in (23, 34): a.rect(x, 56, 9, 17, "#1f2a56", 1); a.rect(x - 1, 69, 11, 6, "#12162c", 2)
    for f in (-1, 1): a.line([(32 + f * 12, 40), (32 + f * 17, 55)], "#2f4488", 7); a.oval(32 + f * 17, 57, 4, 4, "#e8b795")
    a.rect(18, 33, 28, 27, "#2f4488", 8, INK, 1.8); a.rect(18, 53, 28, 5, "#12162c"); a.poly([(38, 38), (43, 40), (42, 46), (38, 48), (35, 45), (34, 40)], "#ffd36b")
    a.oval(32, 24, 11, 11.5, "#e8b795", INK, 1.5); a.oval(28, 25, 1.6, 1.6, INK); a.oval(36, 25, 1.6, 1.6, INK); a.line([(28, 31), (36, 31)], "#7a3037", 1.8)
    a.poly([(17, 13), (24, 5), (40, 5), (47, 13), (43, 18), (21, 18)], "#24356e", INK, 1.5); a.rect(20, 15, 24, 5, "#12162c", 2); a.oval(32, 11, 3, 3, "#ffd36b")
    return a.out()


def sheet_actors():
    sheet("sleigh", [sleigh(i * math.pi / 2) for i in range(4)] + [sleigh(0, False)], 1)
    sh = sleigh(0).getchannel("A").filter(ImageFilter.GaussianBlur(3)).point(lambda v: int(v * .42))
    im = Image.new("RGBA", sh.size, rgba("#101634")); im.putalpha(sh); im.save(OUT / "sleigh_shadow.png")
    sheet("santa", [santa_front("stand"), santa_front("sack"), santa_front("chimney"), santa_front("caught"), officer()])
    sheet("police", [police(0), police(1), police(2)])


# ------------------------------------------------------------------ effects and markers
def radial(n, power=2.0):
    im = Image.new("L", (n, n))
    im.putdata([int(255 * max(0, 1 - math.hypot(x - n / 2 + .5, y - n / 2 + .5) / (n / 2)) ** power) for y in range(n) for x in range(n)])
    out = Image.new("RGBA", (n, n), (255, 255, 255, 0)); out.putalpha(im)
    return out


def sheet_fx():
    radial(128).save(OUT / "glow.png")
    fr = []
    a = Art(64, 64); a.oval(32, 34, 27, 27, INK, a=90); a.oval(32, 31, 27, 27, "#2fae67", "#fff", 4)  # 0 delivered
    a.rect(18, 26, 28, 20, "#fff", 2); a.rect(16, 20, 32, 8, "#fff", 2); a.rect(29.5, 20, 5, 26, "#e33b4b"); a.arc(26, 16, 5, 90, 360, "#e33b4b", 3); a.arc(38, 16, 5, 180, 90, "#e33b4b", 3); fr.append(a.out())
    for f in (-1, 1):  # 1-2 alarm bell
        a = Art(64, 64); a.oval(32, 31, 28, 28, "#e33b4b", "#fff", 4)
        x = 32 + f * 2; a.oval(x + f * 3, 45, 5, 4, "#ffe08a"); a.poly([(x - 14, 42), (x - 10, 34), (x - 8, 20), (x, 14), (x + 8, 20), (x + 10, 34), (x + 14, 42)], "#ffe08a", INK, 1.6)
        for r in (17, 22): a.arc(32, 28, r, -40, 20, "#fff", 2) if f > 0 else a.arc(32, 28, r, 160, 220, "#fff", 2)
        fr.append(a.out())
    a = Art(64, 64); a.oval(32, 31, 27, 27, "#f0a63c", "#fff", 4); a.rect(28, 14, 8, 22, "#fff", 3); a.oval(32, 44, 5, 5, "#fff"); fr.append(a.out())  # 3 warning
    a = Art(64, 64); a.oval(28, 27, 16, 16, None, "#fff", 6); a.line([(39, 38), (54, 53)], "#fff", 8); a.oval(28, 27, 11, 11, "#5cc8ff", a=110); fr.append(a.out())  # 4 search
    a = Art(64, 64); a.poly([(32, 6), (37, 27), (58, 32), (37, 37), (32, 58), (27, 37), (6, 32), (27, 27)], "#fff4c4"); fr.append(a.out())  # 5 sparkle
    a = Art(64, 64); a.oval(32, 32, 13, 13, "#fff"); fr.append(a.out())  # 6 snowflake
    sheet("fx", fr)
    fr = []
    for i in range(12):  # countdown pie, full to nearly empty
        a = Art(48, 48); a.oval(24, 24, 21, 21, "#23294b", "#fff", 2.5)
        a.d.pieslice([8 * S, 8 * S, 40 * S, 40 * S], -90 , -90 + 360 * (12 - i) / 12, fill=rgba("#ffd84d")); fr.append(a.out())
    sheet("timer", fr)
    a = Art(160, 160)  # landing reticle corners
    for fx in (0, 1):
        for fy in (0, 1):
            x, y, sx, sy = 8 + fx * 144, 8 + fy * 144, 1 - 2 * fx, 1 - 2 * fy
            for c, w in ((INK, 11), ("#fff4c4", 6)): a.line([(x, y + 32 * sy), (x, y), (x + 32 * sx, y)], c, w); a.oval(x, y, w / 2, w / 2, c); a.oval(x, y + 32 * sy, w / 2, w / 2, c); a.oval(x + 32 * sx, y, w / 2, w / 2, c)
    a.out().save(OUT / "reticle.png")


# ------------------------------------------------------------------ interface
def round_button(kind):
    a = Art(160, 160)
    col = {"land": "#2fae67", "takeoff": "#e33b4b", "blank": "#7785b5"}[kind]
    a.oval(80, 84, 72, 72, INK, a=130); a.oval(80, 78, 72, 72, col, "#fff", 6); a.oval(80, 54, 46, 24, "#fff", a=45)
    f = 1 if kind != "takeoff" else -1
    m = lambda y: 78 + (y - 78) * f
    if kind == "blank":
        a.poly([(48, 92), (80, 54), (112, 92)], None, "#fff", 8); a.rect(58, 90, 44, 26, None, 3, "#fff", 7)
    else:
        a.rect(72, min(m(40), m(74)), 16, 36, "#fff", 4); a.poly([(50, m(72)), (110, m(72)), (80, m(102))], "#fff")
        a.rect(46, 112 if f > 0 else 114, 68, 10, "#fff", 5)
    return a.out()


def sheet_ui():
    sheet("buttons", [round_button(k) for k in ("land", "takeoff", "blank")])
    fr = []
    for on in (True, False):
        a = Art(80, 80); a.rect(4, 4, 72, 72, "#23294b", 20, "#c9d8f5", 3); a.poly([(20, 33), (30, 33), (42, 22), (42, 58), (30, 47), (20, 47)], "#fff")
        if on: a.arc(42, 40, 12, -50, 50, "#fff", 4); a.arc(42, 40, 20, -50, 50, "#fff", 4)
        else: a.line([(50, 32), (64, 48)], "#ff6b78", 5); a.line([(64, 32), (50, 48)], "#ff6b78", 5)
        fr.append(a.out())
    sheet("sound", fr)
    a = Art(200, 200); a.oval(100, 100, 94, 94, "#23294b", a=120); a.oval(100, 100, 94, 94, None, "#ffffff", 4, a=170); a.out().save(OUT / "stick_base.png")
    a = Art(100, 100); a.oval(50, 53, 44, 44, INK, a=120); a.oval(50, 48, 44, 44, "#e33b4b", "#fff", 5); a.oval(50, 34, 24, 12, "#fff", a=70); a.out().save(OUT / "stick_knob.png")
    a = Art(96, 96); a.rect(2, 2, 92, 92, "#1d2446", 22, "#c9d8f5", 3, a=235); a.out().save(OUT / "panel.png")
    a = Art(96, 96); a.rect(2, 6, 92, 90, "#8c1f31", 26); a.rect(2, 2, 92, 86, "#e33b4b", 26, "#ffe08a", 4); a.out().save(OUT / "button.png")
    a = Art(16, 16, "#ffffff"); a.out().save(OUT / "pixel.png")
    fr = []
    for w, c in ((0, "#ffd84d"), (1, "#5cf09a"), (2, "#ff4354"), (3, "#7785b5")):  # minimap dots
        a = Art(16, 16); a.oval(8, 8, 6.5, 6.5, c, INK, 1.6); fr.append(a.out())
    a = Art(16, 16); a.oval(8, 8, 7.5, 7.5, "#ffffff", "#e33b4b", 3.4); fr.append(a.out())
    a = Art(16, 16); a.oval(8, 8, 6.5, 6.5, "#3f7dff", INK, 1.6); fr.append(a.out())  # patrolling police
    sheet("dots", fr)
    a = Art(900, 260)
    f = "mountains-of-christmas-latin-700-normal.woff"
    a.text(454, 137, "Santa's Run", 172, INK, f, INK, 10); a.text(450, 128, "Santa's Run", 172, "#fff8e4", f, "#c02f40", 9)
    a.out().save(OUT / "logo.png")
    a = Art(64, 64, None)  # app icon
    a.im.paste(santa_front("sack").resize((56 * S, 70 * S), Image.LANCZOS).crop((0, 0, 56 * S, 60 * S)), (4 * S, 2 * S)); a.out().save(OUT / "icon.png")


def bitmap_font():
    size, pad = 44, 6
    f = ImageFont.truetype(str(FONTS / "fredoka-latin-600-normal.woff"), size)
    asc, desc = f.getmetrics()
    chars = [chr(c) for c in range(32, 127)] + ["×", "…", "’"]
    im, x, y, rows, H = Image.new("RGBA", (1024, 512)), 0, 0, [], asc + desc + pad * 2
    d = ImageDraw.Draw(im)
    for c in chars:
        adv = f.getlength(c)
        w = math.ceil(adv) + pad * 2
        if x + w > 1024: x, y = 0, y + H
        d.text((x + pad, y + pad + 1.5), c, font=f, fill=rgba(INK, 235), stroke_width=4, stroke_fill=rgba(INK, 235))
        d.text((x + pad, y + pad), c, font=f, fill=(255, 255, 255, 255))
        rows.append(f'<char id="{ord(c)}" x="{x}" y="{y}" width="{w}" height="{H}" xoffset="{-pad}" yoffset="{-pad}" xadvance="{round(adv) + 1}" page="0" chnl="15"/>')
        x += w + 1
    out = ROOT / "public/assets/fonts"; out.mkdir(exist_ok=True)
    im.crop((0, 0, 1024, y + H)).save(out / "fredoka.png")
    (out / "fredoka.xml").write_text(f'<?xml version="1.0"?>\n<font><info face="fredoka" size="{size}"/><common lineHeight="{asc + desc}" base="{asc}" scaleW="1024" scaleH="{y + H}" pages="1" packed="0"/><pages><page id="0" file="fredoka.png"/></pages><chars count="{len(rows)}">\n' + "\n".join(rows) + "\n</chars></font>\n")


if __name__ == "__main__":
    for fn in (sheet_tiles, sheet_props, sheet_snowmen, sheet_birds, sheet_trees, sheet_buildings, sheet_actors, sheet_fx, sheet_ui, bitmap_font):
        fn()
