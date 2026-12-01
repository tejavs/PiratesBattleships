"""Generate tileable ocean textures into ArtSource/textures.

Run:  python tools/gen_textures.py
Outputs:
  ArtSource/textures/water_normal.png  - tileable detail normal map (ripples)
  ArtSource/textures/foam.png          - tileable bubbly foam mask (grayscale)
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "ArtSource", "textures")
SIZE = 512
rng = np.random.default_rng(1337)


def water_normal():
    # Sum of sine waves with integer frequencies -> perfectly tileable.
    u = np.arange(SIZE) / SIZE
    x, y = np.meshgrid(u, u)
    dhdx = np.zeros_like(x)
    dhdy = np.zeros_like(x)
    count = 0
    while count < 90:
        kx, ky = rng.integers(-28, 29, size=2)
        k = np.hypot(kx, ky)
        if k < 2:
            continue
        amp = 1.0 / k ** 1.6
        ph = rng.uniform(0, 2 * np.pi)
        arg = 2 * np.pi * (kx * x + ky * y) + ph
        # use sharpened sine (crests pointier, troughs flatter)
        c = np.cos(arg)
        dhdx += amp * 2 * np.pi * kx * c
        dhdy += amp * 2 * np.pi * ky * c
        count += 1
    strength = 0.045
    n = np.stack([-dhdx * strength, -dhdy * strength, np.ones_like(x)], axis=-1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    img = ((n * 0.5 + 0.5) * 255).clip(0, 255).astype(np.uint8)
    Image.fromarray(img, "RGB").save(os.path.join(OUT, "water_normal.png"))


def worley(cells, seed):
    r = np.random.default_rng(seed)
    pts = r.random((cells, cells, 2))
    u = (np.arange(SIZE) + 0.5) / SIZE * cells
    x, y = np.meshgrid(u, u)
    cx, cy = np.floor(x).astype(int), np.floor(y).astype(int)
    f1 = np.full(x.shape, 10.0)
    f2 = np.full(x.shape, 10.0)
    for oy in (-1, 0, 1):
        for ox in (-1, 0, 1):
            gx, gy = cx + ox, cy + oy
            p = pts[gy % cells, gx % cells]
            dx = gx + p[..., 0] - x
            dy = gy + p[..., 1] - y
            d = np.hypot(dx, dy)
            f2 = np.where(d < f1, f1, np.minimum(f2, d))
            f1 = np.minimum(f1, d)
    return f2 - f1  # ~0 on cell borders


def foam():
    # Bubbly lattice: bright cell borders, dark cell interiors, several octaves.
    f = np.zeros((SIZE, SIZE))
    for cells, w, seed in ((6, 0.5, 1), (12, 0.3, 2), (24, 0.2, 3)):
        d = worley(cells, seed)
        f += w * (1.0 - np.clip(d / 0.18, 0, 1))
    f = (f - f.min()) / (f.max() - f.min())
    f = np.clip((f - 0.22) / 0.6, 0, 1) ** 1.2
    Image.fromarray((f * 255).astype(np.uint8), "L").save(os.path.join(OUT, "foam.png"))


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    water_normal()
    foam()
    print("wrote textures to", OUT)
