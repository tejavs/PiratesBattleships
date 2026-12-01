"""Cut game-ready textures for the Crimson Sovereign out of its reference sheet.

Source: ArtSource/sovereign/SovereignJackson.png (concept sheet with a small texture pack)
Output: ArtSource/textures/sovereign/*.png
Run:    python tools/build_sovereign_textures.py   (needs numpy + Pillow)

Most pieces come from the sheet's "Texture Pack" panel. The mermaid figurehead is keyed out
of the blue sky in the "Figurehead Detail" panel, the stern gallery comes from the "Back View",
and the flag is the Roger Pirates logo (keyed off its parchment) on black cloth.
"""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_tempest_textures import keep_main, tile_x, tile_y, up  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "ArtSource", "sovereign", "SovereignJackson.png")
OUT = os.path.join(ROOT, "ArtSource", "textures", "sovereign")
sheet = Image.open(SRC).convert("RGB")


def crop(box):
    return sheet.crop(box)


def save(img, name):
    img.save(os.path.join(OUT, name))
    print(f"  {name:22s} {img.size[0]}x{img.size[1]}")


def key_out(img, is_bg, feather=0.8, grow=1):
    """Make background pixels (connected to the border) transparent; is_bg(r,g,b) -> bool mask."""
    a = np.asarray(img).astype(np.int32)
    bgmask = is_bg(a[..., 0], a[..., 1], a[..., 2])
    seed = np.zeros_like(bgmask)
    seed[0, :], seed[-1, :], seed[:, 0], seed[:, -1] = bgmask[0, :], bgmask[-1, :], bgmask[:, 0], bgmask[:, -1]
    cur = seed
    while True:
        g = cur.copy()
        g[1:] |= cur[:-1]
        g[:-1] |= cur[1:]
        g[:, 1:] |= cur[:, :-1]
        g[:, :-1] |= cur[:, 1:]
        g &= bgmask
        if (g == cur).all():
            break
        cur = g
    alpha = Image.fromarray(np.where(cur, 0, 255).astype(np.uint8), "L")
    if grow:
        alpha = alpha.filter(ImageFilter.MinFilter(grow * 2 + 1))
    alpha = alpha.filter(ImageFilter.GaussianBlur(feather))
    out = img.convert("RGBA")
    out.putalpha(alpha)
    return out


def plain_crimson():
    """Crimson sail cloth: a plain vertical strip of the main sail, repeated, with seams."""
    strip = crop((1934, 762, 1978, 860))
    W, H = 512, 512
    tile = tile_x(strip, 0.3).resize((64, H), Image.LANCZOS)
    img = Image.new("RGB", (W, H))
    for x in range(0, W, 64):
        img.paste(tile, (x, 0))
    d = ImageDraw.Draw(img)
    for x in range(0, W, 64):
        d.line([(x, 0), (x, H)], fill=(70, 14, 24), width=2)
    rgba = img.convert("RGBA")
    a = np.asarray(rgba).copy()
    yy, xx = np.mgrid[0:H, 0:W]
    edge = np.minimum.reduce([xx, W - 1 - xx, yy, H - 1 - yy])
    a[..., :3] = (a[..., :3] * (0.75 + 0.25 * np.clip(edge / 14, 0, 1))[..., None]).astype(np.uint8)
    return Image.fromarray(a, "RGBA")


def egg():
    """White egg dome with red polka dots (u = around, v = up)."""
    W, H = 512, 256
    img = Image.new("RGB", (W, H), (246, 240, 232))
    d = ImageDraw.Draw(img)
    r = np.random.default_rng(5)
    for row in range(5):
        for k in range(8):
            cx = (k + 0.5 * (row % 2)) * W / 8 + r.uniform(-6, 6)
            cy = 20 + row * 48 + r.uniform(-6, 6)
            rad = 17 - row * 1.5
            for dx in (-W, 0, W):
                d.ellipse([cx + dx - rad, cy - rad * 0.8, cx + dx + rad, cy + rad * 0.8], fill=(178, 28, 48))
    return img.filter(ImageFilter.GaussianBlur(0.7))


def flag():
    """Black cloth with the Roger Pirates logo (hat, mustache, crossbones)."""
    logo = crop((68, 40, 214, 180))
    parchment = lambda r, g, b: (r > 165) & (g > 120) & (r - b > 38)  # noqa: E731
    logo = keep_main(key_out(logo, parchment, feather=0.6, grow=0))
    W, H = 600, 400
    cloth = Image.new("RGBA", (W, H), (18, 16, 18, 255))
    noise = (np.random.default_rng(3).random((H, W)) * 14).astype(np.uint8)
    a = np.asarray(cloth).copy()
    a[..., :3] += noise[..., None]
    cloth = Image.fromarray(a, "RGBA")
    lg = logo.resize((int(H * 0.86 * logo.width / logo.height), int(H * 0.86)), Image.LANCZOS)
    cloth.alpha_composite(lg, ((W - lg.width) // 2, (H - lg.height) // 2))
    return cloth


def build():
    os.makedirs(OUT, exist_ok=True)
    print("building Crimson Sovereign textures ->", OUT)
    # sails: the pack's sail has the skull above the lettering -> topsail + course
    save(up(crop((1930, 757, 2188, 886)), 2), "sail_skull.png")
    save(up(crop((1930, 862, 2188, 975)), 2), "sail_crown.png")
    save(plain_crimson(), "sail_plain.png")
    # hull + trim
    save(up(tile_y(tile_x(crop((1965, 996, 2190, 1030)), 0.12), 0.2), 3), "planks_red.png")
    save(up(tile_x(crop((1930, 1041, 2189, 1060)), 0.1), 3), "band_gold.png")
    save(up(tile_x(crop((1930, 1129, 2189, 1148)), 0.1), 3), "band_gold_b.png")
    save(up(crop((2463, 1041, 2497, 1075)), 6), "gunport.png")
    save(up(tile_y(tile_x(crop((2322, 1078, 2414, 1156)), 0.15), 0.15), 4), "deck_planks.png")
    save(up(crop((2200, 1041, 2316, 1157)), 3), "wheel_plaque.png")
    save(up(crop((2330, 962, 2416, 1068)), 3), "anchor_plaque.png")
    # stern gallery (gold, arched windows) from the back view
    save(up(crop((1674, 468, 1886, 562)), 3), "stern_gallery.png")
    # mermaid figurehead keyed out of the sky
    # sky, plus the dark hull interior showing through the bow frame behind her
    sky_or_dark = lambda r, g, b: ((b > r + 35) & (b > g + 5)) | ((r < 95) & (g < 70) & (b < 75))  # noqa: E731
    save(up(keep_main(key_out(crop((1196, 1256, 1470, 1648)), sky_or_dark)), 2), "mermaid.png")
    save(flag(), "flag_crown.png")
    save(egg(), "egg.png")


if __name__ == "__main__":
    build()
