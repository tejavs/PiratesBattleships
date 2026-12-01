"""Polar Tang flag from the Abyss emblem.

Source: ArtSource/abyss/Abyss Emblem.png
Output: ArtSource/textures/abyss/flag.png
Run:    python tools/build_abyss_textures.py
"""
import os
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "ArtSource", "abyss", "Abyss Emblem.png")
OUT = os.path.join(ROOT, "ArtSource", "textures", "abyss")

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    img = Image.open(SRC).convert("RGB")
    w, h = img.size
    # 3:2 flag: the emblem centred on cloth sampled from the image's own background colour
    bg = img.getpixel((3, 3))
    flag = Image.new("RGB", (int(h * 1.5), h), bg)
    flag.paste(img, ((flag.width - w) // 2, 0))
    flag = flag.resize((600, 400), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.4))
    flag.save(os.path.join(OUT, "flag.png"))
    print("wrote", os.path.join(OUT, "flag.png"))
