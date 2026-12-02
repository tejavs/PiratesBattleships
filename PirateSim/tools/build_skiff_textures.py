"""Cut game-ready textures for the Ember Skiff (the one-man race boat) out of its blueprint & texture atlas.

Source: ArtSource/skiff/atlas.png (1536x1024: blueprint views on top, texture pieces below on parchment)
Output: ArtSource/textures/skiff/*.png
Run:    python tools/build_skiff_textures.py, then python tools/optimize_textures.py   (needs numpy + Pillow)

The flag is NOT cut from the atlas (the atlas's flag copies an existing franchise's emblem): it is
drawn here as an original design - a three-tongued flame over two crossed oars on black cloth.

Boxes are in atlas pixels. Pieces sit on cream parchment, so cut-outs are keyed by saturation.
"""
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_tempest_textures import tile_x, up  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "ArtSource", "skiff", "atlas.png")
OUT = os.path.join(ROOT, "ArtSource", "textures", "skiff")
atlas = Image.open(SRC).convert("RGB")


def crop(box):
    return atlas.crop(box)


def save(img, name, folder=OUT):
    img.save(os.path.join(folder, name))
    print(f"  {name:20s} {img.size[0]}x{img.size[1]}")


def key_saturated(img, sat=0.38, feather=1.0):
    """Keep only the strongly coloured pixels (flames) and drop the cream parchment."""
    hsv = np.asarray(img.convert("HSV")).astype(np.float32) / 255.0
    rgb = np.asarray(img).astype(np.float32)
    a = np.clip((hsv[..., 1] - sat) / 0.15, 0, 1) * np.clip((rgb.max(axis=2) - 120) / 60, 0, 1)
    alpha = Image.fromarray((a * 255).astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(feather))
    out = img.convert("RGBA")
    out.putalpha(alpha)
    return out


def draw_flag(w=320, h=272):
    """Original race pennant: black cloth, two crossed oars, a three-tongued flame between them."""
    from PIL import ImageDraw
    s = 3  # supersample
    img = Image.new("RGBA", (w * s, h * s), (22, 20, 22, 255))
    d = ImageDraw.Draw(img)
    W, H = w * s, h * s
    cx, cy = W / 2, H * 0.55
    # crossed oars (cream shafts, blades at the bottom corners)
    for sd in (-1, 1):
        x0, y0, x1, y1 = cx - sd * W * 0.36, H * 0.12, cx + sd * W * 0.3, H * 0.86
        d.line([(x0, y0), (x1, y1)], fill=(232, 220, 196, 255), width=int(14 * s))
        bx, by = x1, y1
        d.polygon([(bx - 26 * s, by - 34 * s), (bx + 26 * s, by - 34 * s), (bx + 20 * s, by + 16 * s), (bx - 20 * s, by + 16 * s)]
                  if False else [(bx - sd * 4 * s - 22 * s, by - 30 * s), (bx - sd * 4 * s + 22 * s, by - 30 * s), (bx + 16 * s, by + 18 * s), (bx - 16 * s, by + 18 * s)],
                  fill=(232, 220, 196, 255))
    # the flame: three tongues, red outside, orange, then a yellow heart
    def tongue(scale, col):
        import math
        # outline in flame units: x -1..1, y 0 (round base) .. 1 (centre tip); three tips
        pts = [(-0.62 * math.cos(math.radians(t)), 0.32 - 0.32 * math.sin(math.radians(t))) for t in range(0, 181, 10)]
        pts += [(0.66, 0.42), (0.62, 0.62), (0.52, 0.86), (0.36, 0.6), (0.2, 0.7), (0.0, 1.0),
                (-0.2, 0.7), (-0.36, 0.6), (-0.52, 0.86), (-0.62, 0.62), (-0.66, 0.42)]
        fh, fw = H * 0.62 * scale, W * 0.26 * scale
        base = cy + H * 0.25 - (1 - scale) * H * 0.05
        d.polygon([(cx + x * fw, base - y * fh) for x, y in pts], fill=col)
    tongue(1.0, (200, 36, 24, 255))
    tongue(0.78, (246, 120, 28, 255))
    tongue(0.5, (255, 214, 80, 255))
    # a white ring round it, like a racing number disc
    r = W * 0.36
    d.ellipse([cx - r, cy - r * 0.95 - H * 0.04, cx + r, cy + r * 0.95 - H * 0.04], outline=(240, 234, 220, 255), width=int(7 * s))
    return img.resize((w, h), Image.LANCZOS)


def build():
    os.makedirs(OUT, exist_ok=True)
    # hull: yellow upper planking, red underside planking (plain stretches, made to repeat)
    save(up(tile_x(crop((25, 505, 255, 543)), 0.15), 2), "hull_yellow.png")
    save(up(tile_x(crop((25, 660, 186, 684)), 0.15), 2), "hull_red.png")
    save(up(tile_x(crop((826, 602, 993, 640)), 0.12), 2), "deck.png")
    save(up(crop((597, 505, 619, 742)), 2), "mast.png")
    # the big white sail (inside its hem); the flag is drawn, not cut (see draw_flag)
    save(up(crop((313, 509, 451, 662)), 3), "sail.png")
    save(draw_flag(), "flag.png")
    # exhaust flame sprites (keyed off the parchment)
    save(up(key_saturated(crop((1320, 632, 1418, 744))), 2), "flame.png")
    save(up(key_saturated(crop((1416, 580, 1515, 744))), 2), "flame_b.png")


if __name__ == "__main__":
    build()
