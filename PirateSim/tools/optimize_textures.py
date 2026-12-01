"""Turn the PNG texture masters into the WebP files the game loads.

Source: ArtSource/textures/**/*.png   (masters; every texture tool writes here)
Output: Art/textures/**/*.webp         (what the build ships; same folders and names, .webp)
Run:    python tools/optimize_textures.py   (needs Pillow)   - after any texture tool.

Lossy WebP (quality 88) with alpha; anything wider/taller than 2048 px is scaled down.
Only files whose master is newer than the WebP are redone; WebPs without a master are removed.
"""
import os

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "ArtSource", "textures")
OUT = os.path.join(ROOT, "Art", "textures")
MAX = 2048


def main():
    wanted, done = set(), 0
    for dp, _, fs in os.walk(SRC):
        for f in fs:
            if not f.lower().endswith(".png"):
                continue
            src = os.path.join(dp, f)
            rel = os.path.relpath(src, SRC)[:-4] + ".webp"
            dst = os.path.join(OUT, rel)
            wanted.add(os.path.normcase(dst))
            if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
                continue
            im = Image.open(src)
            im = im.convert("RGBA") if ("A" in im.getbands() or "transparency" in im.info) else im.convert("RGB")
            if max(im.size) > MAX:
                im.thumbnail((MAX, MAX), Image.LANCZOS)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            im.save(dst, "WEBP", quality=88, method=6)
            done += 1
    removed = 0
    for dp, _, fs in os.walk(OUT):
        for f in fs:
            p = os.path.join(dp, f)
            if f.endswith(".webp") and os.path.normcase(p) not in wanted:
                os.remove(p)
                removed += 1
    print(f"textures: {done} converted, {removed} removed, {len(wanted)} total -> {os.path.relpath(OUT, ROOT)}")


if __name__ == "__main__":
    main()
