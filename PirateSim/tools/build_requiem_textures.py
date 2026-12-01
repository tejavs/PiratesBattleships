"""Cut game-ready textures for the Black Requiem (the dread pirate's ship) out of its texture map.

Source: ArtSource/requiem/Black Requiem.png (2016x2090, pieces on a dark grey grid)
Output: ArtSource/textures/requiem/*.png
Run:    python tools/build_requiem_textures.py   (needs numpy + Pillow)

Boxes below are measured on the sheet scaled to 1891 px wide (K converts to real pixels).
Hull planking, gold scroll trim, deck and log bark are made tileable; sails, the rail,
rope ladder, quarter gallery and cabin are keyed off the grey background.
"""
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_tempest_textures import keep_main, tile_x, tile_y, up  # noqa: E402
from build_melody_textures import key_grey  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "ArtSource", "requiem", "Black Requiem.png")
OUT = os.path.join(ROOT, "ArtSource", "textures", "requiem")
atlas = Image.open(SRC).convert("RGB")
K = atlas.size[0] / 1891


def crop(box):
    return atlas.crop(tuple(round(v * K) for v in box))


def save(img, name):
    img.save(os.path.join(OUT, name))
    print(f"  {name:22s} {img.size[0]}x{img.size[1]}")


def key_dark(img, close=4, feather=0.7):
    """key_grey for the black sails: their cloth is as grey as the background, so only the
    ink outline separates them. Thicken the outline (closing the gaps between the yard's
    rings) before flooding the background in from the border, then grow the flood back."""
    a = np.asarray(img).astype(np.int32)
    mx, mn = a.max(axis=2), a.min(axis=2)
    bg = (mx < 92) & (mn > 18) & (mx - mn < 16)
    ink = Image.fromarray(((mx < 30) * 255).astype(np.uint8), "L").filter(ImageFilter.MaxFilter(2 * close + 1))
    free = bg & (np.asarray(ink) == 0)
    cur = np.zeros_like(free)
    cur[0, :], cur[-1, :], cur[:, 0], cur[:, -1] = free[0, :], free[-1, :], free[:, 0], free[:, -1]
    while True:
        g = cur.copy()
        g[1:] |= cur[:-1]
        g[:-1] |= cur[1:]
        g[:, 1:] |= cur[:, :-1]
        g[:, :-1] |= cur[:, 1:]
        g &= free
        if (g == cur).all():
            break
        cur = g
    grown = np.asarray(Image.fromarray((cur * 255).astype(np.uint8), "L").filter(ImageFilter.MaxFilter(2 * close - 1))) > 0
    cur = grown & bg
    alpha = Image.fromarray(np.where(cur, 0, 255).astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(feather))
    out = img.convert("RGBA")
    out.putalpha(alpha)
    return out


def fill_rows(img):
    """Plug holes the key bit into the cloth: a pixel is cloth if it lies between the outermost
    cloth both along its row and down its column (keeps the curved hem and scalloped head)."""
    a = np.asarray(img).copy()
    solid = a[:, :, 3] > 128
    rows = np.zeros_like(solid)
    cols = np.zeros_like(solid)
    for y in range(a.shape[0]):
        xs = np.flatnonzero(solid[y])
        if len(xs) > 1:
            rows[y, xs[0]:xs[-1] + 1] = True
    for x in range(a.shape[1]):
        ys = np.flatnonzero(solid[:, x])
        if len(ys) > 1:
            cols[ys[0]:ys[-1] + 1, x] = True
    a[rows & cols, 3] = 255
    return Image.fromarray(a, "RGBA")


def mirror_left(img):
    """A symmetric sail whose right edge the key ate into: mirror the clean left half."""
    w = img.size[0]
    left = img.crop((0, 0, w // 2, img.size[1]))
    out = img.copy()
    out.paste(left.transpose(Image.FLIP_LEFT_RIGHT), (w - w // 2, 0))
    return out


def sail(box, scale=1.5):
    return up(fill_rows(keep_main(key_dark(crop(box)))), scale)


def piece(box, scale=1.5, main=True):
    img = key_grey(crop(box))
    return up(keep_main(img) if main else img, scale)


def build():
    os.makedirs(OUT, exist_ok=True)
    print("building Black Requiem textures ->", OUT)
    # hull: navy planking, gold scroll trim, deck boards
    save(up(tile_x(crop((470, 272, 780, 362)), 0.12), 2), "hull_planks.png")
    save(up(tile_x(crop((1222, 166, 1802, 202)), 0.05), 2), "trim_gold.png")
    save(up(tile_y(tile_x(crop((178, 786, 806, 940)), 0.08), 0.1), 1), "deck.png")
    save(piece((1228, 405, 1842, 470), 1.5, main=False), "rail.png")
    # the side logs: bark (length along x), an end-grain-free middle section, and a gun port tile
    save(up(tile_x(crop((300, 540, 680, 765)), 0.1), 2).transpose(Image.ROTATE_90), "log_bark.png")  # length runs up v
    save(up(crop((90, 537, 898, 768)), 1), "log.png")
    save(up(crop((596, 1696, 659, 1759)), 3), "port.png")
    # sails
    save(mirror_left(sail((1252, 587, 1612, 718))), "sail_top.png")
    save(sail((1188, 740, 1672, 966)), "sail_requiem.png")
    save(sail((1188, 980, 1672, 1255)), "sail_jolly.png")
    save(mirror_left(sail((1243, 1262, 1622, 1408))), "sail_bottom.png")
    save(piece((983, 612, 1167, 978)), "lateen_yellow.png")
    save(sail((983, 1003, 1167, 1428)), "lateen_black.png")
    # rigging, mast wood
    save(up(key_grey(crop((1678, 562, 1802, 998)), 0.5), 2), "rope_ladder.png")
    save(up(crop((1812, 600, 1846, 1400)), 2), "mast.png")
    # stern pieces: quarter gallery (arched windows + scroll), cabin wall with balustrade
    save(piece((32, 1428, 397, 1647)), "quarter.png")
    save(piece((38, 1718, 528, 1955)), "cabin.png")
    # flag: the three-skull Jolly Roger off the sail, on black cloth
    save(up(crop((1232, 1000, 1630, 1218)), 1), "flag.png")


if __name__ == "__main__":
    build()
