"""Cut game-ready textures for the Driftwood Dinghy (the rowing-boat racer) out of its concept sheet.

Source: ArtSource/dinghy/atlas.png (1792x2400: concept painting on top, five round texture swatches along
        the bottom - weathered oak, straw, canvas, fabrics, sea spray)
Output: ArtSource/textures/dinghy/*.png
Run:    python tools/build_dinghy_textures.py, then python tools/optimize_textures.py (needs numpy + Pillow)

Only the material swatches are used (cropped inside the circles). The rower is an original design built
in code (src/ship/dinghy/rower.js); the sheet's character is someone else's.
"""
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_tempest_textures import tile_x, up  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "ArtSource", "dinghy", "atlas.png")
OUT = os.path.join(ROOT, "ArtSource", "textures", "dinghy")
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


def spray_blob(img, size=128):
    """A soft white splash sprite: the foam swatch's bright streaks, faded out toward the edge."""
    img = img.resize((size, size), Image.LANCZOS).convert("L")
    lum = np.asarray(img).astype(np.float32) / 255.0
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    r = np.hypot(xx - size / 2, yy - size / 2) / (size / 2)
    fall = np.clip(1 - r, 0, 1) ** 0.9
    a = np.clip(fall * (0.35 + 0.9 * lum), 0, 1)
    rgb = np.clip(0.8 + 0.2 * lum, 0, 1)
    out = np.dstack([rgb * 0.97, rgb, rgb, a]) * 255
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA").filter(ImageFilter.GaussianBlur(1))


def build():
    os.makedirs(OUT, exist_ok=True)
    # round swatches, centred at y ~2185 (r ~145); crops stay inside each circle
    save(up(tile_x(crop((85, 2125, 305, 2265)), 0.15), 2), "oak.png")          # weathered, salt-stained planks
    save(up(tile_xy(crop((470, 2085, 620, 2150)), 0.2), 2), "straw.png")       # woven straw (above the hat band)
    save(up(tile_xy(crop((830, 2210, 950, 2290)), 0.2), 2.5), "canvas.png")    # rough natural canvas
    save(spray_blob(crop((1490, 2100, 1660, 2270))), "spray.png")             # sea spray


if __name__ == "__main__":
    build()
