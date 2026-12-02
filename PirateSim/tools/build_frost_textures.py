"""Cut game-ready textures for the Frost Cycle (the ice-bicycle racer) out of its reference sheet.

Source: ArtSource/frost/atlas.png (1536x1024: character + bicycle blueprint on top; character
        textures, cycle parts and ice effects below, all on a dark navy blueprint ground)
Output: ArtSource/textures/frost/*.png
Run:    python tools/build_frost_textures.py, then python tools/optimize_textures.py (needs numpy + Pillow)

Only the bicycle parts and the ice effects are taken from the sheet. The rider is an original
design built in code (src/ship/frost/rider.js) - the sheet's character is someone else's.
Pieces sit on dark navy, so cut-outs are keyed by brightness.
"""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_tempest_textures import tile_x, up  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "ArtSource", "frost", "atlas.png")
OUT = os.path.join(ROOT, "ArtSource", "textures", "frost")
atlas = Image.open(SRC).convert("RGB")


def crop(box):
    return atlas.crop(box)


def save(img, name):
    img.save(os.path.join(OUT, name))
    print(f"  {name:20s} {img.size[0]}x{img.size[1]}")


def key_bright(img, lo=95, hi=150, feather=0.8):
    """Keep the light pixels (ice, chrome) and drop the dark navy ground."""
    rgb = np.asarray(img).astype(np.float32)
    lum = rgb @ np.array([0.3, 0.5, 0.2], np.float32)
    a = np.clip((lum - lo) / (hi - lo), 0, 1)
    alpha = Image.fromarray((a * 255).astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(feather))
    out = img.convert("RGBA")
    out.putalpha(alpha)
    return out


def disc(img, inner=0.0, outer=1.0):
    """Square image of a wheel/sprocket: keep a ring between inner and outer (fractions of the radius)."""
    w, h = img.size
    m = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(m)
    d.ellipse([w * (1 - outer) / 2, h * (1 - outer) / 2, w * (1 + outer) / 2, h * (1 + outer) / 2], fill=255)
    if inner > 0:
        d.ellipse([w * (1 - inner) / 2, h * (1 - inner) / 2, w * (1 + inner) / 2, h * (1 + inner) / 2], fill=0)
    keyed = key_bright(img, 70, 130)
    a = np.minimum(np.asarray(keyed.getchannel("A")), np.asarray(m))
    keyed.putalpha(Image.fromarray(a))
    return keyed


def build():
    os.makedirs(OUT, exist_ok=True)
    # bicycle: the dark teal frame paint (a straight stretch of tube, made to repeat along it)
    save(up(tile_x(crop((600, 568, 720, 592)), 0.2), 3), "frame.png")
    # the chainring and the leather saddle (wheels, spokes and tyres are geometry)
    save(up(disc(crop((436, 682, 520, 730)).resize((84, 84)), 0.0, 1.0), 2), "chainring.png")
    save(up(tile_x(crop((800, 808, 850, 822)), 0.25), 4), "saddle.png")
    # ice: the slab for the path (repeats along the trail), and two spiky crystal ridges
    save(up(tile_x(crop((930, 872, 1285, 975)), 0.2), 2), "ice_path.png")
    save(up(key_bright(crop((905, 590, 1300, 730))), 2), "ice_spikes.png")
    save(up(key_bright(crop((905, 690, 1300, 815))), 2), "ice_spikes_b.png")


if __name__ == "__main__":
    build()
