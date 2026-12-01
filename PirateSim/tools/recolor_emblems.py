"""Recolour the ships' jolly rogers / sail emblems and swap the painted names on the name sails.

Source: ArtSource/emblems_original/<ship>/*.png   (the original cut-outs, not shipped)
Output: ArtSource/textures/<ship>/*.png                  (same file names and sizes the builders use)
Run:    python tools/recolor_emblems.py           (needs numpy + Pillow)

Run this after any tools/build_*_textures.py script, which would write the original colours back.
"""
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "ArtSource", "emblems_original")
OUT = os.path.join(ROOT, "ArtSource", "textures")

# per ship: hue rotation in degrees, and an optional tint for the near-neutral (white/grey/black) parts
SHIPS = {
    "dawn":      dict(hue=185),
    "tempest":   dict(hue=205),
    "sovereign": dict(hue=270),
    "melody":    dict(hue=150),
    "requiem":   dict(hue=0, tint=(170, 140, 230), tint_amt=0.45),
    "viper":     dict(hue=110, dim=0.72),
    "abyss":     dict(hue=0, tint=(255, 190, 90), tint_amt=0.6),
}

# name sails: the painted name is replaced by this text
RENAME = {
    "requiem/sail_requiem.png": "REQUIEM",
    "melody/banner_queen.png": "MELODY",
    "sovereign/sail_crown.png": "SOVEREIGN",
}


def recolor(im, hue=0, tint=None, tint_amt=0.0, dim=1.0):
    rgba = im.convert("RGBA")
    a = rgba.getchannel("A")
    hsv = np.array(rgba.convert("RGB").convert("HSV")).astype(np.int32)
    hsv[..., 0] = (hsv[..., 0] + round(hue / 360 * 256)) % 256
    rgb = np.array(Image.fromarray(hsv.astype(np.uint8), "HSV").convert("RGB")).astype(np.float32)
    # only the clearly coloured parts change hue; cream cloth, bone and black keep their colour
    orig = np.array(rgba.convert("RGB")).astype(np.float32)
    k = np.clip((hsv[..., 1:2] / 255.0 - 0.18) / 0.22, 0, 1)
    rgb = orig * (1 - k) + rgb * dim * k
    if tint:
        sat = hsv[..., 1:2] / 255.0
        w = tint_amt * (1 - sat)                       # only the greys/whites/blacks
        rgb = rgb * (1 - w) + (rgb * np.array(tint, np.float32) / 255.0) * w
    out = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB").convert("RGBA")
    out.putalpha(a)
    return out


def font(size):
    for name in ("impact.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default()


def rename(im, text):
    """Paint over the old name with the cloth colour and letter `text` in the old ink colour."""
    arr = np.array(im).astype(np.int32)
    alpha = arr[..., 3] > 128
    rgb = arr[..., :3]
    bg = np.median(rgb[alpha], axis=0)
    diff = np.abs(rgb - bg).sum(-1)
    ink = alpha & (diff > 120)
    h, w = ink.shape
    # ignore the top/bottom 12% (hems, rope, scalloped edges)
    ink[: int(h * 0.12)] = False
    ink[int(h * 0.88):] = False
    ys, xs = np.nonzero(ink)
    x0, x1 = np.percentile(xs, [1, 99]).astype(int)
    y0, y1 = np.percentile(ys, [1, 99]).astype(int)
    ink_col = tuple(int(v) for v in np.median(rgb[ink], axis=0))
    pad = int(0.04 * h)
    box = (max(0, x0 - pad), max(0, y0 - pad), min(w, x1 + pad), min(h, y1 + pad))

    out = im.copy()
    patch = Image.new("RGBA", im.size, (0, 0, 0, 0))
    ImageDraw.Draw(patch).rounded_rectangle(box, radius=pad, fill=tuple(int(v) for v in bg) + (255,))
    patch = patch.filter(ImageFilter.GaussianBlur(pad * 0.4))
    out.alpha_composite(patch)

    bw, bh = box[2] - box[0], box[3] - box[1]
    size = int(bh * 0.95)
    f = font(size)
    while f.getbbox(text)[2] > bw * 0.95 and size > 8:
        size -= 2
        f = font(size)
    d = ImageDraw.Draw(out)
    d.text(((box[0] + box[2]) / 2, (box[1] + box[3]) / 2), text, font=f, fill=ink_col + (255,), anchor="mm")
    out.putalpha(im.getchannel("A"))
    return out


def main():
    for ship, opts in SHIPS.items():
        folder = os.path.join(SRC, ship)
        if not os.path.isdir(folder):
            continue
        for name in sorted(os.listdir(folder)):
            rel = f"{ship}/{name}"
            src = Image.open(os.path.join(folder, name))
            had_alpha = src.mode == "RGBA"
            im = recolor(src, **opts)
            if rel in RENAME:
                im = rename(im, RENAME[rel])
            if not had_alpha:
                im = im.convert("RGB")
            im.save(os.path.join(OUT, ship, name))
            print("wrote", rel)


if __name__ == "__main__":
    main()
