"""Cut game-ready textures for the Perfume Viper (and its serpents) out of its texture atlas.

Source: ArtSource/viper/Perfume Viper Ship Texture Atlas.png (1536x1024, pieces on black)
Output: ArtSource/textures/viper/*.png
Run:    python tools/build_viper_textures.py   (needs numpy + Pillow)

Sails, flag and the dragon figurehead are keyed off the black background; hull, deck and
roof textures are cut from the panels and cross-faded so they tile. The serpent skin (green
scales over a cream plated belly) is drawn from colours sampled off the figurehead.
"""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_tempest_textures import cutout, keep_main, tile_x, tile_y, up  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "ArtSource", "viper", "Perfume Viper Ship Texture Atlas.png")
OUT = os.path.join(ROOT, "ArtSource", "textures", "viper")
atlas = Image.open(SRC).convert("RGB")


def crop(box):
    return atlas.crop(box)


def save(img, name):
    img.save(os.path.join(OUT, name))
    print(f"  {name:22s} {img.size[0]}x{img.size[1]}")


def piece(box, thresh=30):
    """A piece on the black background, keyed out (only the main piece kept)."""
    return keep_main(cutout(crop(box), thresh=thresh, grow=1, feather=0.7))


def medallion():
    """The serpent emblem in its gold scalloped frame, cut out as a disc."""
    img = crop((978, 580, 1156, 748)).convert("RGBA")
    w, h = img.size
    m = Image.new("L", (w * 4, h * 4), 0)
    ImageDraw.Draw(m).ellipse([6, 6, w * 4 - 6, h * 4 - 6], fill=255)
    img.putalpha(m.resize((w, h), Image.LANCZOS))
    return up(img, 2)


def mean_color(box):
    return np.asarray(crop(box)).reshape(-1, 3).mean(axis=0)


def serpent_skin():
    """Tube texture for the serpent bodies: u = around (0.5 = belly), v = along the body.
    Green scaly back with darker scale arcs, a cream belly of horizontal plates."""
    green = np.array([104, 156, 96], float)    # the figurehead's scale green
    dark = green * 0.55
    cream = np.array([214, 222, 150], float)
    W, H = 256, 512
    img = Image.new("RGB", (W, H), tuple(int(c) for c in green))
    d = ImageDraw.Draw(img)
    # scales: offset rows of arcs
    rng = np.random.default_rng(7)
    for row in range(0, H // 8 + 2):
        for k in range(W // 10 + 2):
            x = k * 10 + (5 if row % 2 else 0)
            y = row * 8
            tint = green * rng.uniform(0.85, 1.12)
            d.ellipse([x - 6, y - 6, x + 6, y + 6], fill=tuple(int(c) for c in tint), outline=tuple(int(c) for c in dark))
    # belly plates (u = 0.32 .. 0.68)
    x0, x1 = int(W * 0.32), int(W * 0.68)
    d.rectangle([x0, 0, x1, H], fill=tuple(int(c) for c in cream))
    for y in range(0, H, 16):
        d.line([(x0, y), (x1, y)], fill=(120, 130, 70), width=3)
    d.line([(x0, 0), (x0, H)], fill=tuple(int(c) for c in dark), width=4)
    d.line([(x1, 0), (x1, H)], fill=tuple(int(c) for c in dark), width=4)
    a = np.asarray(img).astype(np.float32)
    # soft shading toward the belly edge, slight noise
    a *= (0.92 + 0.08 * np.random.default_rng(3).random((H, W, 1)))
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))


def mane_strip():
    """Tileable crest of maroon fronds (u = along the neck, v = up), for the serpents' manes."""
    W, H = 512, 256
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rng = np.random.default_rng(11)
    for layer in range(3):
        for k in range(18):
            x = (k + rng.uniform(-0.3, 0.3)) * W / 18
            w = rng.uniform(18, 34)
            top = rng.uniform(10, 80) + layer * 30
            lean = rng.uniform(-40, -10)       # fronds sweep back (toward -u)
            shade = 0.6 + 0.2 * layer + rng.uniform(-0.08, 0.08)
            col = tuple(int(c * shade) for c in (122, 16, 44)) + (255,)
            for dx in (-W, 0, W):
                pts = [(x + dx - w / 2, H), (x + dx + lean, top), (x + dx + w / 2, H)]
                d.polygon(pts, fill=col, outline=(40, 6, 18, 255))
                d.line([(x + dx, H), (x + dx + lean * 0.8, top + 25)], fill=(170, 40, 70, 255), width=2)
    return img.filter(ImageFilter.GaussianBlur(0.5))


def build():
    os.makedirs(OUT, exist_ok=True)
    print("building Perfume Viper textures ->", OUT)
    # sails + flag (ragged edges kept: alpha-tested on the cloth)
    save(up(piece((538, 34, 864, 352)), 1.5), "sail_serpent.png")
    save(up(piece((853, 18, 1084, 184)), 2), "sail_serpent_small.png")
    save(up(piece((883, 190, 1080, 302)), 2), "sail_kanji.png")
    save(up(piece((866, 302, 1090, 438)), 2), "sail_plain.png")
    save(up(piece((542, 346, 858, 444)), 1.5), "sail_plain_wide.png")
    save(up(piece((1188, 782, 1303, 858)), 3), "flag_serpent.png")
    # hull: the gallery of arched windows (7 windows: tiles exactly) and the dark planked hull
    save(up(crop((28, 62, 367, 203)), 2), "hull_windows.png")
    save(up(tile_y(tile_x(crop((22, 206, 480, 400)), 0.12), 0.1), 2), "hull_planks.png")
    save(up(tile_x(crop((712, 958, 818, 990)), 0.15), 4), "band_studs.png")
    # deck + structures
    save(up(tile_y(tile_x(crop((414, 548, 458, 648)), 0.2), 0.15), 4), "deck_planks.png")
    save(up(crop((568, 455, 802, 748)), 2), "palace_front.png")
    save(up(crop((755, 455, 948, 632)), 2), "castle_side.png")
    save(up(tile_x(crop((972, 470, 1284, 556)), 0.06), 2), "battlement.png")
    save(up(tile_y(tile_x(crop((717, 794, 853, 876)), 0.15), 0.15), 3), "roof_tiles.png")
    save(up(tile_x(crop((866, 926, 984, 982)), 0.2), 4), "dome.png")
    save(medallion(), "medallion.png")
    # figurehead dragon (faces left = toward the bow when mounted on the port side)
    save(up(piece((160, 434, 352, 746)), 2), "figurehead.png")
    save(serpent_skin(), "serpent_skin.png")
    save(mane_strip(), "mane_strip.png")
    # mane strands for the serpents' necks (from the figurehead's maroon mane)
    mane = piece((268, 470, 352, 742), thresh=30)
    a = np.asarray(mane).copy()
    r, g, b = a[..., 0].astype(int), a[..., 1].astype(int), a[..., 2].astype(int)
    a[~((r > g + 25) & (r > b)), 3] = 0          # keep only the maroon strands
    save(up(Image.fromarray(a, "RGBA"), 2), "mane.png")


if __name__ == "__main__":
    build()
