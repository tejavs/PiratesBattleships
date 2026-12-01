"""Cut game-ready textures for the Queen's Melody out of its texture map.

Source: ArtSource/melody/QueenMelodyQueen's Melody.png (2184x1952, pieces on a dark grey grid)
Output: ArtSource/textures/melody/*.png
Run:    python tools/build_melody_textures.py   (needs numpy + Pillow)

The hull side is cut into its painted bands (dripping frosting, gunports, cream-puff scallops,
chocolate zebra swirl, chocolate keel) so they can be wrapped round the lofted hull. Sails,
figurehead, crown, cake and sweets are keyed off the grey background.
"""
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_tempest_textures import keep_main, tile_x, tile_y, up  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "ArtSource", "melody", "QueenMelodyQueen's Melody.png")
OUT = os.path.join(ROOT, "ArtSource", "textures", "melody")
atlas = Image.open(SRC).convert("RGB")


def crop(box):
    return atlas.crop(box)


def save(img, name):
    img.save(os.path.join(OUT, name))
    print(f"  {name:22s} {img.size[0]}x{img.size[1]}")


def key_grey(img, feather=0.7):
    """The sheet's background is a flat dark grey with a slightly lighter grid: make every
    grey pixel connected to the border transparent (black outlines are darker, so they stay)."""
    a = np.asarray(img).astype(np.int32)
    mx, mn = a.max(axis=2), a.min(axis=2)
    bg = (mx < 92) & (mn > 18) & (mx - mn < 16)
    seed = np.zeros_like(bg)
    seed[0, :], seed[-1, :], seed[:, 0], seed[:, -1] = bg[0, :], bg[-1, :], bg[:, 0], bg[:, -1]
    cur = seed
    while True:
        g = cur.copy()
        g[1:] |= cur[:-1]
        g[:-1] |= cur[1:]
        g[:, 1:] |= cur[:, :-1]
        g[:, :-1] |= cur[:, 1:]
        g &= bg
        if (g == cur).all():
            break
        cur = g
    alpha = Image.fromarray(np.where(cur, 0, 255).astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(feather))
    out = img.convert("RGBA")
    out.putalpha(alpha)
    return out


def piece(box, scale=2):
    return up(keep_main(key_grey(crop(box))), scale)


def build():
    os.makedirs(OUT, exist_ok=True)
    print("building Queen's Melody textures ->", OUT)
    # hull side, top to bottom (bow half has gold caramel drips, stern half pink icing)
    save(up(tile_x(crop((272, 238, 440, 326)), 0.15), 3), "drip_gold.png")
    save(up(tile_x(crop((840, 222, 1378, 314)), 0.08), 2), "drip_pink.png")
    save(up(tile_x(crop((200, 326, 760, 388)), 0.05), 2), "gunports.png")
    save(up(tile_x(crop((200, 395, 760, 455)), 0.05), 2), "scallops.png")
    save(up(tile_x(crop((200, 459, 800, 505)), 0.06), 2), "zebra.png")
    save(up(tile_y(tile_x(crop((220, 515, 1280, 615)), 0.06), 0.15), 1), "chocolate.png")
    # deck, wafer, door
    save(up(tile_y(tile_x(crop((180, 780, 760, 1070)), 0.1), 0.1), 1), "deck.png")
    save(up(tile_y(tile_x(crop((1445, 240, 1670, 392)), 0.12), 0.12), 2), "wafer.png")
    # sails + flag
    save(piece((1262, 690, 1632, 802)), "sail_maroon.png")
    save(piece((1262, 800, 1632, 892)), "banner_queen.png")
    save(piece((1262, 888, 1632, 1128)), "sail_queen.png")
    save(piece((1658, 700, 1902, 820)), "sail_dots_small.png")
    save(piece((1634, 838, 1920, 1088)), "sail_dots.png")
    save(piece((1916, 700, 2150, 828)), "sail_pink.png")
    save(piece((1926, 834, 2152, 1060)), "sail_pink_stripes.png")
    save(piece((1274, 1100, 1432, 1326)), "sail_tri.png")
    save(up(keep_main(key_grey(crop((1530, 1082, 1630, 1326)), 0.5)), 2), "rope_ladder.png")
    # figurehead, crown, jolly roger, crowned face
    save(piece((1284, 1412, 1776, 1920), 1.5), "figurehead.png")
    save(piece((1894, 1728, 2156, 1920)), "crown.png")
    save(piece((1772, 1412, 1930, 1712)), "jolly.png")
    save(piece((1916, 1418, 2156, 1658)), "face_crown.png")
    # sweets
    save(piece((48, 1330, 462, 1894), 1.5), "cake.png")
    save(up(key_grey(crop((394, 1306, 506, 1610))), 2), "candy_cane.png")  # hollow hook: no keep_main
    save(piece((520, 1308, 604, 1600)), "wafer_stick.png")
    save(piece((734, 1306, 874, 1556)), "cone.png")
    save(piece((876, 1360, 1182, 1562)), "flan.png")
    # cake tiers as wrap-around side textures for the 3D birthday cake
    save(up(tile_x(crop((70, 1712, 440, 1880)), 0.12), 2), "cake_tier_base.png")
    save(up(tile_x(crop((110, 1590, 400, 1690)), 0.12), 2), "cake_tier_white.png")


if __name__ == "__main__":
    build()
