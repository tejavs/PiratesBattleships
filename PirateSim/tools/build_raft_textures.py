"""Cut game-ready textures for the Coffin Boat (the throne-boat racer) out of its concept sheet.

Source: ArtSource/raft/atlas.png (1792x2400: concept painting on top, five round texture swatches along
        the bottom - dark wood, gold, black canvas, velvet & leather, green flame)
Output: ArtSource/textures/raft/*.png
Run:    python tools/build_raft_textures.py, then python tools/optimize_textures.py (needs numpy + Pillow)

Only the material swatches are used (cropped inside the circles). The rider is an original design built
in code (src/ship/raft/rider.js); the sheet's character is someone else's.
"""
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_tempest_textures import tile_x, up  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "ArtSource", "raft", "atlas.png")
OUT = os.path.join(ROOT, "ArtSource", "textures", "raft")
atlas = Image.open(SRC).convert("RGB")


def crop(box):
    return atlas.crop(box)


def save(img, name):
    img.save(os.path.join(OUT, name))
    print(f"  {name:20s} {img.size[0]}x{img.size[1]}")


def tile_xy(img, frac=0.18):
    """Repeat in both directions (cross-fade x, then y)."""
    img = tile_x(img, frac)
    return tile_x(img.rotate(90, expand=True), frac).rotate(-90, expand=True)


def flame_sprite(img, size=128):
    """A soft green flame sprite from the sheet's flame swatch (bright = opaque)."""
    img = img.resize((size, size), Image.LANCZOS).convert("RGB")
    rgb = np.asarray(img).astype(np.float32) / 255.0
    lum = rgb.max(axis=2)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    r = np.hypot(xx - size / 2, (yy - size / 2) * 0.8) / (size / 2)
    a = np.clip((1 - r), 0, 1) ** 0.8 * np.clip(lum * 1.6, 0, 1)
    out = np.dstack([rgb[..., 0] * 0.6 + 0.3, np.clip(rgb[..., 1] * 1.2 + 0.2, 0, 1), rgb[..., 2] * 0.6 + 0.3, a]) * 255
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA").filter(ImageFilter.GaussianBlur(1.5))


def build():
    os.makedirs(OUT, exist_ok=True)
    # round swatches centred at y ~2190 (r ~145); crops stay inside each circle
    save(up(tile_x(crop((110, 2100, 280, 2280)), 0.15), 2), "wood.png")      # dark weathered wood
    save(up(tile_xy(crop((440, 2150, 520, 2215)), 0.2), 3), "gold.png")      # worn gold trim
    save(up(tile_xy(crop((800, 2110, 900, 2170)), 0.2), 3), "canvas.png")    # black sail canvas
    save(up(tile_xy(crop((1150, 2110, 1230, 2190)), 0.2), 3), "velvet.png")  # burgundy velvet
    save(up(tile_xy(crop((1290, 2190, 1350, 2260)), 0.2), 3), "leather.png") # black leather
    save(flame_sprite(crop((1510, 2170, 1650, 2290))), "flame.png")


if __name__ == "__main__":
    build()
