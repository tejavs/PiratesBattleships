"""Cut game-ready textures for the Smoke Trike (the amphibious three-wheeler racer) out of its concept sheet.

Source: ArtSource/trike/atlas.png (1842x2304: concept painting on top, five texture swatches along the
        bottom in white-bordered boxes - green paint, treads, exhaust & rust, jacket & fur, smoke)
Output: ArtSource/textures/trike/*.png
Run:    python tools/build_trike_textures.py, then python tools/optimize_textures.py (needs numpy + Pillow)

Only the material swatches are used. The rider is an original design built in code
(src/ship/trike/rider.js); the sheet's character and its lettering are someone else's.
"""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_tempest_textures import tile_x, up  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "ArtSource", "trike", "atlas.png")
OUT = os.path.join(ROOT, "ArtSource", "textures", "trike")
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


def smoke_puff(img, size=256):
    """A soft round puff of smoke: the swatch's billows, faded out toward the edge."""
    img = img.resize((size, size), Image.LANCZOS).convert("L")
    lum = np.asarray(img).astype(np.float32) / 255.0
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    r = np.hypot(xx - size / 2, yy - size / 2) / (size / 2)
    fall = np.clip(1 - r, 0, 1) ** 0.75
    a = np.clip(fall * (0.9 + 0.5 * lum), 0, 1)
    rgb = np.clip(0.45 + 0.45 * lum, 0, 1)
    out = np.dstack([rgb, rgb, rgb * 1.02, a]) * 255
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA").filter(ImageFilter.GaussianBlur(1.2))


def stencil_number(w=256, h=128):
    """An original stencilled race number for the fuel tank / front plate (no lettering from the sheet)."""
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([4, 4, w - 4, h - 4], 14, outline=(226, 214, 176, 235), width=6)
    try:
        from PIL import ImageFont
        font = ImageFont.truetype("arialbd.ttf", 84)
    except Exception:
        font = None
    d.text((w / 2, h / 2 + 2), "07", fill=(226, 214, 176, 235), anchor="mm", font=font)
    return img


def build():
    os.makedirs(OUT, exist_ok=True)
    # swatch boxes (inside their white borders): x ranges at y 1914..2225
    save(up(tile_xy(crop((70, 1935, 345, 2105))), 1.5), "paint.png")         # scratched matte green (above the stencil)
    save(up(tile_x(crop((470, 1930, 700, 2210)), 0.15), 1.2), "tread.png")   # knobby tyre tread
    save(up(tile_x(crop((770, 1925, 905, 2090)), 0.2), 2), "rust.png")       # corroded exhaust pipe
    save(up(tile_xy(crop((1125, 2010, 1185, 2215)), 0.2), 3), "canvas.png")  # white jacket canvas
    save(up(tile_xy(crop((1135, 1918, 1235, 1985)), 0.2), 3), "fur.png")     # green fur collar
    save(smoke_puff(crop((1520, 1960, 1780, 2220))), "smoke.png")
    save(stencil_number(), "number.png")


if __name__ == "__main__":
    build()
