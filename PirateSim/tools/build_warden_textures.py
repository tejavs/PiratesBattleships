"""Cut game-ready textures for the Iron Admiral (navy warship) out of its blueprint & texture atlas.

Source: ArtSource/warden/atlas.png (1536x1024: blueprint views on top, texture pieces below on black)
Output: ArtSource/textures/warden/*.png
Run:    python tools/build_warden_textures.py   (needs numpy + Pillow), then python tools/optimize_textures.py

Boxes are in atlas pixels. The atlas's own sail emblem and lettering are not used: the emblem
sail is the atlas's plain cloth with the atlas's anchor (recoloured navy) and our own name.
"""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_tempest_textures import cutout, keep_main, tile_x, up  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "ArtSource", "warden", "atlas.png")
OUT = os.path.join(ROOT, "ArtSource", "textures", "warden")
atlas = Image.open(SRC).convert("RGB")


def crop(box):
    return atlas.crop(box)


def save(img, name):
    img.save(os.path.join(OUT, name))
    print(f"  {name:24s} {img.size[0]}x{img.size[1]}")


def font(size):
    for name in ("impact.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default()


def cloth(w, h):
    """Plain sailcloth in the atlas's cloth colour, with vertical panel seams."""
    patch = np.asarray(crop((424, 515, 446, 560))).reshape(-1, 3).astype(np.float32)
    base = np.median(patch, axis=0)                 # the atlas's sailcloth colour
    rng = np.random.default_rng(7)
    x = np.arange(w)[None, :, None]
    shade = 1 - 0.035 * rng.standard_normal((1, w, 1)).cumsum(axis=1) / np.sqrt(w)
    img = np.ones((h, w, 3), np.float32) * base * shade
    img *= 1 - 0.035 * (np.sin(np.arange(h)[:, None, None] / h * np.pi * 3) ** 2)
    seam = (x % (w // 8)) < 2                       # vertical panel seams
    img = np.where(seam, img * 0.8, img)
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), "RGB")


def emblem_sail():
    sail = cloth(512, 512).convert("RGBA")
    anchor = keep_main(cutout(crop((503, 822, 602, 990)), thresh=30, grow=1))
    a = np.asarray(anchor).astype(np.float32)
    lum = a[..., :3].mean(axis=2, keepdims=True) / 255.0
    navy = np.array([22, 58, 140], np.float32)
    a[..., :3] = navy * (0.55 + 0.6 * lum)            # steel anchor -> navy blue, keeps its shading
    anchor = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGBA")
    anchor = anchor.resize((round(anchor.width * 300 / anchor.height), 300), Image.LANCZOS)
    sail.alpha_composite(anchor, (256 - anchor.width // 2, 40))
    d = ImageDraw.Draw(sail)
    f = font(84)
    text = "ADMIRAL"
    w = d.textlength(text, font=f)
    d.text((256 - w / 2, 360), text, font=f, fill=(22, 58, 140, 255))
    return sail.convert("RGB")


def build():
    os.makedirs(OUT, exist_ok=True)
    # hull: blue planking, the tan gun strip with round ports (5 ports = one repeat), deck planks
    save(up(tile_x(crop((20, 570, 398, 612)), 0.1), 2), "planks_blue.png")
    save(up(crop((24, 632, 349, 678)), 2), "band_ports.png")
    save(up(tile_x(crop((20, 722, 398, 768)), 0.1), 2), "deck_planks.png")
    # superstructure: the white-trimmed arched-window house, the grated wall, stern balustrade
    save(up(crop((1020, 492, 1176, 592)), 2), "cabin_windows.png")
    save(up(crop((790, 600, 1020, 700)), 2), "cabin_wall.png")
    save(up(crop((242, 822, 488, 930)), 2), "stern_trim.png")
    save(up(crop((1080, 825, 1135, 896)), 3), "window.png")
    save(up(crop((1077, 905, 1138, 1002)), 3), "door.png")
    # figurehead: the white scroll over blue waves (card, keyed off black)
    save(up(keep_main(cutout(crop((12, 822, 238, 1002)), thresh=26, grow=1)), 2), "figurehead.png")
    # sails + flag
    save(up(crop((674, 588, 770, 664)), 4), "sail_stripe.png")
    save(cloth(512, 512), "sail_plain.png")
    save(emblem_sail(), "sail_emblem.png")
    save(up(crop((1447, 832, 1514, 887)), 3), "flag.png")
    save(up(crop((1344, 470, 1364, 775)), 2), "mast.png")


if __name__ == "__main__":
    build()
