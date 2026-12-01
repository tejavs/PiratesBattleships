"""Cut game-ready textures for the Golden Dawn out of its texture atlas.

Source: ArtSource/dawn/Golden Dawn Texture Atlas.png (1536x1024, pieces on black)
Output: ArtSource/textures/dawn/*.png
Run:    python tools/build_dawn_textures.py   (needs numpy + Pillow)

Reuses the helpers from build_tempest_textures.py (black-background cut-outs, seamless tiling).
Generated instead of cropped: the red/yellow dome stripes and the big "1" emblem. The lawn
(grass.png) has no panel in this atlas and is kept from the earlier pack.
"""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_tempest_textures import cutout, keep_main, tile_x, tile_y, up  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "ArtSource", "dawn", "Golden Dawn Texture Atlas.png")
OUT = os.path.join(ROOT, "ArtSource", "textures", "dawn")
atlas = Image.open(SRC).convert("RGB")


def crop(box):
    return atlas.crop(box)


def save(img, name):
    img.save(os.path.join(OUT, name))
    print(f"  {name:22s} {img.size[0]}x{img.size[1]}")


def piece(box, **kw):
    return keep_main(cutout(crop(box), **kw))


def dome():
    """Vertical red / yellow segments for the crow's-nest and tower domes (u = around)."""
    W, H = 512, 256
    a = np.zeros((H, W, 3))
    seg = (np.arange(W) // (W // 12)) % 2
    red, yel = np.array([196, 40, 30]), np.array([246, 206, 50])
    a[:] = np.where(seg[None, :, None] == 0, red, yel)
    shade = np.linspace(1.08, 0.8, H)[:, None, None]  # lighter at the top
    a *= shade
    a[:, (np.arange(W) % (W // 12)) < 2] *= 0.7       # seams
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGB")


def emblem_one():
    """Black ring with a wooden centre and a red '1' (the hull's big emblem)."""
    S = 512
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    planks = tile_y(tile_x(crop((20, 148, 410, 198)), 0.12), 0.12).resize((S, S), Image.LANCZOS)
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).ellipse([70, 70, S - 70, S - 70], fill=255)
    img.paste(planks.convert("RGBA"), (0, 0), mask)
    d = ImageDraw.Draw(img)
    d.ellipse([6, 6, S - 6, S - 6], outline=(30, 30, 34, 255), width=70)
    d.ellipse([6, 6, S - 6, S - 6], outline=(70, 70, 78, 255), width=6)
    red = (178, 30, 26, 255)
    cx = S / 2
    d.polygon([(cx - 58, 176), (cx + 18, 132), (cx + 40, 132), (cx + 40, 350), (cx - 18, 350),
               (cx - 18, 206), (cx - 58, 220)], fill=red)
    d.rectangle([cx - 66, 342, cx + 70, 376], fill=red)
    return img


def lion_back():
    """Back of the lion's mane: wooden disc in a gold ring with sunflower petals (Front Ornament)."""
    img = crop((858, 478, 1046, 666)).convert("RGBA")
    a = np.asarray(img).copy()
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    r = np.hypot(xx - w / 2, yy - h / 2) / (w / 2)
    R, G, B = (a[..., i].astype(int) for i in range(3))
    petal = (R > 170) & (G > 70) & (B < 90)
    keep = (r < 0.66) | ((r < 1.0) & petal)
    a[..., 3] = np.where(keep, 255, 0)
    out = Image.fromarray(a, "RGBA")
    al = out.getchannel("A").filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    out.putalpha(al)
    return up(out, 2.5)


def build():
    os.makedirs(OUT, exist_ok=True)
    print("building Dawn textures ->", OUT)
    # hull: wood planks, red bulwark with portholes, plain red, black studded band
    save(up(tile_y(tile_x(crop((20, 148, 410, 198)), 0.12), 0.15), 2), "planks.png")
    save(up(tile_x(crop((61, 88, 114, 142)), 0.18), 4), "band_portholes.png")
    save(up(tile_x(crop((205, 90, 295, 140)), 0.2), 3), "red_plain.png")
    save(up(tile_x(crop((30, 230, 420, 258)), 0.08), 2), "black_band.png")
    save(up(crop((1068, 466, 1194, 650)), 3), "bow_panel.png")
    # sails + flag (painted ragged edges kept via alpha)
    save(up(piece((518, 44, 852, 348)), 2), "sail_jolly.png")
    save(up(piece((858, 16, 1042, 172)), 2), "sail_stripes.png")
    save(up(piece((868, 172, 1042, 302)), 2), "sail_plain.png")
    save(up(piece((853, 278, 1047, 432)), 2), "sail_bone.png")
    save(up(crop((727, 347, 809, 415)), 3), "flag_jolly.png")  # black cloth: no keying
    # lion-sun figurehead with crossbones (front) and its mane disc (back)
    save(up(piece((6, 462, 272, 740)), 3), "lion.png")
    save(lion_back(), "lion_back.png")
    # aft castle walls, the round tower's window drum, white railing
    save(up(crop((375, 470, 628, 628)), 2), "cabin_upper.png")
    save(up(crop((655, 450, 836, 597)), 2), "cabin_right.png")
    save(up(crop((375, 628, 845, 732)), 2), "wood_wall.png")
    save(up(tile_x(crop((785, 918, 1000, 975)), 0.1), 2), "drum.png")
    save(up(tile_x(cutout(crop((764, 783, 858, 810)), thresh=40, grow=0), 0.1), 3), "railing.png")
    save(dome(), "dome.png")
    save(emblem_one(), "emblem_one.png")
    # masts, rope ladder
    save(up(crop((1068, 55, 1102, 425)), 3), "mast.png")
    save(up(crop((1118, 55, 1152, 425)), 3), "mast_light.png")
    save(up(cutout(crop((1330, 18, 1426, 432)), grow=0, feather=0.6), 2), "rope_ladder.png")
    # lawn props
    save(up(piece((1245, 822, 1332, 962)), 3), "palm.png")
    save(up(piece((1230, 946, 1327, 990)), 3), "bush.png")


if __name__ == "__main__":
    build()
