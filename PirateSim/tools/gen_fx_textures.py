"""Generate particle textures into ArtSource/textures/fx.

Run:  python tools/gen_fx_textures.py   (needs numpy + Pillow)
Outputs:
  smoke.png  soft, lumpy white puff (RGBA) - tinted grey for cannon smoke, white for spray
  flash.png  hot radial muzzle flash (RGBA, used additively)
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "ArtSource", "textures", "fx")
S = 128


def smooth_noise(size, cells, seed):
    r = np.random.default_rng(seed)
    g = r.random((cells + 1, cells + 1))
    u = np.linspace(0, cells, size, endpoint=False)
    i = u.astype(int)
    f = u - i
    f = f * f * (3 - 2 * f)
    a = g[i][:, i]
    b = g[i][:, i + 1]
    c = g[i + 1][:, i]
    d = g[i + 1][:, i + 1]
    fx, fy = f[None, :], f[:, None]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def smoke():
    y, x = np.mgrid[0:S, 0:S] / (S - 1) * 2 - 1
    r = np.hypot(x, y)
    n = 0.55 * smooth_noise(S, 4, 1) + 0.3 * smooth_noise(S, 8, 2) + 0.15 * smooth_noise(S, 16, 3)
    a = np.clip(1 - r / (0.55 + 0.4 * n), 0, 1) ** 1.6
    shade = 0.78 + 0.22 * n - 0.12 * y  # slightly lighter on top
    img = np.zeros((S, S, 4))
    img[..., :3] = (shade * 255)[..., None]
    img[..., 3] = a * 255
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), "RGBA").save(os.path.join(OUT, "smoke.png"))


def flash():
    y, x = np.mgrid[0:S, 0:S] / (S - 1) * 2 - 1
    r = np.hypot(x, y)
    ang = np.arctan2(y, x)
    rays = 0.75 + 0.25 * np.cos(ang * 7) * np.cos(ang * 3 + 1)
    a = np.clip(1 - r / (0.9 * rays), 0, 1) ** 2.2
    core = np.clip(1 - r / 0.35, 0, 1)
    img = np.zeros((S, S, 4))
    img[..., 0] = 255
    img[..., 1] = 170 + 85 * core
    img[..., 2] = 60 + 195 * core
    img[..., 3] = np.clip(a + core, 0, 1) * 255
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), "RGBA").save(os.path.join(OUT, "flash.png"))


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    smoke()
    flash()
    print("wrote fx textures to", OUT)
