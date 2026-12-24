#!/usr/bin/env python3
"""Lays out the starting map, public/assets/maps/santas-run.json.

After this the map file is the source of truth: edit it in Tiled. Running this
again overwrites those edits, so it refuses to unless you pass --force.
"""
import json
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAP = ROOT / "public/assets/maps/santas-run.json"
if MAP.exists() and "--force" not in sys.argv:
    sys.exit(f"{MAP.name} already exists and may hold edits made in Tiled. Pass --force to overwrite it.")

W, H, T = 128, 88, 64
rnd = random.Random(24)

# tile ids inside tiles.png (see make_sprites.py)
SNOW, ROAD, SIDEWALK, PLAZA, STAR, LAWN, PATH, FOREST = range(0, 8), 8, 24, 25, 26, (27, 28), 29, (30, 31)
BENCH, LAMP, SNOWMAN, HEDGE, GIFTS, BUSH = range(6)
BIG_TREE, FOUNTAIN, POND, GAZEBO = range(4)


def tileset(name, first, image, tw, th, cols, count, iw, ih, tiles=None, margin=0, spacing=0, **extra):
    ts = dict(firstgid=first, name=name, image=f"../sprites/{image}.png", tilewidth=tw, tileheight=th, columns=cols,
              tilecount=count, imagewidth=iw, imageheight=ih, margin=margin, spacing=spacing, **extra)
    if tiles:
        ts["tiles"] = [{"id": i, "type": t} for i, t in enumerate(tiles) if t]
    return ts


# edge terrain, so Tiled's Terrain Brush draws joined-up roads
wang = [{"name": "Roads", "type": "edge", "tile": 13, "colors": [{"color": "#3b4266", "name": "Road", "probability": 1, "tile": 13}],
         "wangtiles": [{"tileid": ROAD + m, "wangid": [int(bool(m & 1)), 0, int(bool(m & 2)), 0, int(bool(m & 4)), 0, int(bool(m & 8)), 0]} for m in range(1, 16)]}]
CIVIC = ["school"] * 2 + ["church"] * 2 + ["business"] * 5
tilesets = [
    tileset("tiles", 1, "tiles", 64, 64, 8, 32, 528, 264, margin=1, spacing=2, wangsets=wang),
    tileset("props", 101, "props", 64, 64, 6, 6, 384, 64, ["", "", "snowman"]),
    tileset("trees", 201, "trees", 128, 128, 4, 4, 512, 128),
    tileset("houses", 301, "houses", 128, 128, 6, 12, 768, 256, ["house"] * 12),
    tileset("civic", 401, "civic", 192, 192, 9, 9, 1728, 192, CIVIC),
    tileset("landmarks", 501, "landmarks", 256, 256, 4, 4, 1024, 256, ["christmas_tree"] + ["landmark"] * 3),
]

ground = [[1 + (rnd.choice(SNOW) if rnd.random() < .3 else 0) for _ in range(W)] for _ in range(H)]
road = [[False] * W for _ in range(H)]
props = [[0] * W for _ in range(H)]
trees = [[0] * W for _ in range(H)]
busy = [[False] * W for _ in range(H)]  # no wild trees here
buildings, landmarks, towns, markers = [], [], [], []
next_id = 1


def obj(layer, name, x, y, w=0, h=0, **kw):
    global next_id
    layer.append(dict(id=next_id, name=name, type=kw.pop("type", ""), x=x, y=y, width=w, height=h, rotation=0, visible=True, **kw))
    next_id += 1


def draw_road(points):
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        assert x0 == x1 or y0 == y1, (x0, y0, x1, y1)
        for x in range(min(x0, x1), max(x0, x1) + 1):
            for y in range(min(y0, y1), max(y0, y1) + 1):
                road[y][x] = True


COL, ROW = 11, 9  # block pitch: one road tile plus a 10x8 block
BACK = 6  # houses facing up the screen are the second row of the houses sheet
house_n = civic_n = 0


def place(kind, tx, ty_bottom, back=False):
    """Stand a building on the tile row ty_bottom (exclusive). Returns its width in tiles."""
    global house_n, civic_n
    if kind == "H":
        gid, size = 301 + (house_n * 5 + house_n // 6) % 6 + (BACK if back else 0), 2
        house_n += 1
    else:
        gid, size = {"S": 401 + civic_n % 2, "C": 403 + civic_n % 2, "B": 405 + civic_n % 5}[kind], 3
        civic_n += 1
    obj(buildings, "", tx * T, ty_bottom * T, size * T, size * T, gid=gid)
    return size


def row(x, ty_bottom, kinds, back=False):
    """A centred row of buildings, one tile apart."""
    bx = x + (10 - sum(2 if c == "H" else 3 for c in kinds) - len(kinds) + 1) // 2
    for c in kinds:
        bx += place(c, bx, ty_bottom, back) + 1
    return bx - 1


def park(x, y, n):
    for j in range(8):
        for i in range(10):
            ground[y + j][x + i] = 1 + (PATH if i == 5 or j == 4 else rnd.choice(LAWN))
    first, second = (POND, GAZEBO) if n % 2 == 0 else (GAZEBO, POND)
    names = {POND: "Pond", GAZEBO: "Gazebo"}
    obj(landmarks, names[first], (x + .5) * T, (y + 4) * T, 256, 256, gid=501 + first)
    if n % 3 == 2:
        obj(landmarks, names[second], (x + 6) * T, (y + 8) * T, 256, 256, gid=501 + second)
    else:
        for i, j in ((6, 6), (8, 7)):
            trees[y + j][x + i] = 201 + rnd.randrange(3)
    for i, j in ((6, 2), (8, 1), (1, 7), (3, 6)):
        trees[y + j][x + i] = 201 + rnd.randrange(3)
    for i, j, p in ((6, 3, BENCH), (8, 3, SNOWMAN), (4, 3, LAMP), (4, 5, LAMP), (1, 5, BENCH), (0, 0, BUSH), (0, 5, HEDGE), (9, 5, HEDGE)):
        props[y + j][x + i] = 101 + p


def square(x, y):
    for j in range(8):
        for i in range(10):
            ground[y + j][x + i] = 1 + (STAR if (i, j) in ((4, 1), (5, 6)) else PLAZA)
    obj(landmarks, "Town tree", (x + .7) * T, (y + 6) * T, 256, 256, gid=501 + BIG_TREE)
    obj(landmarks, "Fountain", (x + 5.3) * T, (y + 6) * T, 256, 256, gid=501 + FOUNTAIN)
    for i, j in ((0, 0), (9, 0), (0, 7), (9, 7)):
        props[y + j][x + i] = 101 + LAMP
    for i, j, p in ((2, 7, BENCH), (7, 7, BENCH), (2, 0, BENCH), (7, 0, BENCH), (4, 6, GIFTS), (0, 5, GIFTS), (9, 2, SNOWMAN)):
        props[y + j][x + i] = 101 + p


def houses(x, y, block):
    """Two rows back to back, written "north/south": the north row faces the street above."""
    north, south = block.split("/")
    for k in range(10):
        ground[y][x + k] = ground[y + 7][x + k] = 1 + SIDEWALK
    row(x, y + 3, north, back=True)
    end = row(x, y + 7, south)
    props[y][x + 9] = props[y + 7][x] = 101 + LAMP
    # back gardens between the rows; big buildings reach up to the fence line
    if set(south) == {"H"}:
        for k in range(10):
            if rnd.random() < .5:
                props[y + 3][x + k] = 101 + rnd.choice((HEDGE, HEDGE, BUSH))
    if end < x + 9:
        props[y + 6][x + 9] = 101 + rnd.choice((SNOWMAN, BUSH, HEDGE))
    if len(north) < 3:
        for k in (0, 8):
            if rnd.random() < .7:
                trees[y + 2][x + k] = 201 + rnd.randrange(4)


def town(name, x0, y0, plan, police):
    cols, rows = len(plan[0]), len(plan)
    w, h = cols * COL + 1, rows * ROW + 1
    obj(towns, name, x0 * T, y0 * T, w * T, h * T, type="town")
    for j in range(rows + 1):
        draw_road([(x0, y0 + j * ROW), (x0 + w - 1, y0 + j * ROW)])
    for i in range(cols + 1):
        draw_road([(x0 + i * COL, y0), (x0 + i * COL, y0 + h - 1)])
    for y in range(y0 - 2, y0 + h + 2):
        for x in range(x0 - 2, x0 + w + 2):
            busy[y][x] = True
    parks = 0
    for j, strip in enumerate(plan):
        for i, block in enumerate(strip):
            x, y = x0 + i * COL + 1, y0 + j * ROW + 1
            if block == "Q":
                square(x, y)
            elif block == "P":
                park(x, y, parks)
                parks += 1
            else:
                houses(x, y, block)
    for k, (cx, cy) in enumerate(police):
        obj(markers, f"{name} patrol {k + 1}", (x0 + cx * COL + .5) * T, (y0 + cy * ROW + .5) * T, type="police", point=True)


town("Frostford", 7, 8, [["HHH/HHH", "HH/SH", "P"], ["HH/BH", "Q", "HH/CH"], ["P", "HH/HHH", "HH/BB"]], [(1, 1), (2, 2), (3, 1)])
town("Hollybrook", 74, 6, [["HHH/HHH", "HH/BH", "P", "HH/SH"], ["HH/BB", "Q", "HHH/HHH", "HH/CH"], ["P", "HH/BB", "HH/SH", "P"]], [(1, 1), (3, 2), (4, 1)])
town("Pinewick", 12, 58, [["HH/HHH", "P", "HH/CH"], ["Q", "HH/SB", "P"]], [(1, 1), (2, 1)])
town("Tinselton", 80, 54, [["P", "HHH/HHH", "HH/BH"], ["HH/SH", "Q", "HH/BB"], ["HH/BB", "HH/CH", "P"]], [(1, 1), (2, 2), (3, 1)])

for pts in ([(40, 17), (56, 17), (56, 11), (66, 11), (66, 15), (74, 15)],                      # Frostford - Hollybrook
            [(18, 35), (18, 42), (28, 42), (28, 50), (23, 50), (23, 58)],                      # Frostford - Pinewick
            [(96, 33), (96, 40), (104, 40), (104, 47), (102, 47), (102, 54)],                  # Hollybrook - Tinselton
            [(45, 67), (58, 67), (58, 61), (70, 61), (70, 63), (80, 63)],                      # Pinewick - Tinselton
            [(40, 26), (52, 26), (52, 40), (62, 40), (62, 50), (72, 50), (72, 54), (80, 54)],  # Frostford - Tinselton
            [(74, 24), (64, 24), (64, 40), (62, 40)], [(52, 40), (45, 40), (45, 58)]):         # the forest crossroads
    draw_road(pts)

roads_layer = [[0] * W for _ in range(H)]
for y in range(H):
    for x in range(W):
        if road[y][x]:
            m = sum(b for b, dx, dy in ((1, 0, -1), (2, 1, 0), (4, 0, 1), (8, -1, 0)) if 0 <= x + dx < W and 0 <= y + dy < H and road[y + dy][x + dx])
            roads_layer[y][x] = 1 + ROAD + m

# Forest fills everything outside the towns. A 128px tree stands on its own tile
# and leans over the tiles above, right and upper right, so those must be clear.
glades = [(rnd.randrange(W), rnd.randrange(H), rnd.uniform(1.8, 3.6)) for _ in range(26)]
for y in range(H):
    for x in range(W):
        if busy[y][x] or road[y][x]:
            continue
        ground[y][x] = 1 + rnd.choice(FOREST)
        # rows are staggered: every other tile, shifted by one on odd rows
        clear = all(0 <= x + dx < W and 0 <= y + dy < H and not busy[y + dy][x + dx] and not road[y + dy][x + dx] for dx in (0, 1) for dy in (0, -1)) or (y == 0 and not busy[y][x])
        glade = any((x - gx) ** 2 + (y - gy) ** 2 < r * r for gx, gy, r in glades)
        if clear and (x + y) % 2 == 0 and not glade and rnd.random() < .93:
            trees[y][x] = 201 + (3 if rnd.random() < .05 else rnd.randrange(3))
        elif glade and rnd.random() < .1:
            props[y][x] = 101 + BUSH

obj(markers, "Santa start", 57 * T, 32 * T, type="santa", point=True)


def tiles(i, name, grid):
    return dict(id=i, name=name, type="tilelayer", x=0, y=0, width=W, height=H, opacity=1, visible=True, data=[g for row in grid for g in row])


def objects(i, name, objs, color):
    return dict(id=i, name=name, type="objectgroup", x=0, y=0, opacity=1, visible=True, draworder="topdown", color=color, objects=objs)


layers = [tiles(1, "ground", ground), tiles(2, "roads", roads_layer), tiles(3, "props", props), objects(4, "landmarks", landmarks, "#ffd84d"),
          objects(5, "buildings", buildings, "#5cc8ff"), tiles(6, "trees", trees), objects(7, "towns", towns, "#ff8bf0"), objects(8, "markers", markers, "#ff4d5e")]
doc = dict(type="map", version="1.10", tiledversion="1.11.0", orientation="orthogonal", renderorder="right-down", infinite=False, compressionlevel=-1,
           width=W, height=H, tilewidth=T, tileheight=T, nextlayerid=9, nextobjectid=next_id, layers=layers, tilesets=tilesets)
MAP.parent.mkdir(parents=True, exist_ok=True)
MAP.write_text(json.dumps(doc, separators=(",", ":")).replace('{"id"', '\n{"id"'))
print(f"{MAP.name}: {len(buildings)} buildings, {sum(map(bool, sum(trees, [])))} trees, {MAP.stat().st_size // 1024} KB")
