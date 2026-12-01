"""Generate creature textures for the Fish Storm into ArtSource/textures/fish.

Run:  python tools/gen_fish_textures.py   (needs numpy + Pillow)
Outputs (u = around the body, v = along the body):
  koi.png     white koi with orange-red blotches and a scale pattern
  shark.png   grey shark skin (slight mottling; belly shading comes from vertex colours)
  puffer.png  toxic yellow-green pufferfish with purple spots
  eel.png     dark teal sea-monster skin with glowing spots and banding (tiles along v)
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "ArtSource", "textures", "fish")


def noise(h, w, sx, sy, seed):
    """Tileable smooth noise (gaussian-filtered white noise in frequency space)."""
    r = np.random.default_rng(seed)
    white = r.standard_normal((h, w))
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.fftfreq(w)[None, :]
    filt = np.exp(-((fx * sx) ** 2 + (fy * sy) ** 2) * 2 * np.pi ** 2)
    n = np.real(np.fft.ifft2(np.fft.fft2(white) * filt))
    n -= n.min()
    return n / n.max()


def scales(h, w, rows, cols):
    """Overlapping fish-scale arcs (darker rims), 0..1."""
    y, x = np.mgrid[0:h, 0:w]
    cy = (y / h * rows) % 1.0
    cx = (x / w * cols + 0.5 * (np.floor(y / h * rows) % 2)) % 1.0
    d = np.hypot(cx - 0.5, cy * 1.2)
    return np.clip(1 - np.abs(d - 0.55) * 8, 0, 1)


def save(arr, name):
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB").save(os.path.join(OUT, name))
    print("  " + name)


def koi():
    H, W = 256, 512
    base = np.ones((H, W, 3)) * np.array([246, 242, 236])
    blot = noise(H, W, 28, 22, 3)
    orange = np.clip((blot - 0.52) * 9, 0, 1)[..., None]
    red = np.array([232, 86, 32]) * (0.85 + 0.15 * noise(H, W, 6, 6, 4))[..., None]
    col = base * (1 - orange) + red * orange
    black = np.clip((noise(H, W, 10, 10, 9) - 0.8) * 10, 0, 1)[..., None] * 0.8
    col = col * (1 - black) + np.array([30, 26, 24]) * black
    col *= (1 - 0.12 * scales(H, W, 10, 24))[..., None]
    save(col, "koi.png")


def shark():
    H, W = 256, 512
    n = noise(H, W, 20, 8, 5) * 0.6 + noise(H, W, 3, 3, 6) * 0.4
    col = np.ones((H, W, 3)) * np.array([150, 160, 170]) * (0.85 + 0.25 * n)[..., None]
    save(col, "shark.png")


def puffer():
    H, W = 256, 512
    g = np.array([196, 214, 60]) * (0.85 + 0.2 * noise(H, W, 8, 8, 7))[..., None]
    y, x = np.mgrid[0:H, 0:W]
    spots = np.zeros((H, W))
    r = np.random.default_rng(11)
    for _ in range(70):
        cx, cy, rad = r.uniform(0, W), r.uniform(0, H), r.uniform(6, 16)
        dx = np.minimum(np.abs(x - cx), W - np.abs(x - cx))
        spots = np.maximum(spots, np.clip(1 - np.hypot(dx, y - cy) / rad, 0, 1) * 3)
    spots = np.clip(spots, 0, 1)[..., None]
    col = g * (1 - spots) + np.array([96, 40, 120]) * spots
    save(col, "puffer.png")


def eel():
    H, W = 512, 256  # v (rows) runs along the body and tiles
    n = noise(H, W, 10, 10, 13)
    col = np.ones((H, W, 3)) * np.array([22, 58, 62]) * (0.75 + 0.5 * n)[..., None]
    band = (0.5 + 0.5 * np.sin(np.arange(H) / H * 2 * np.pi * 8))[:, None, None]
    col *= 0.8 + 0.25 * band
    y, x = np.mgrid[0:H, 0:W]
    r = np.random.default_rng(17)
    glow = np.zeros((H, W))
    for _ in range(90):
        cx, cy, rad = r.uniform(0, W), r.uniform(0, H), r.uniform(3, 8)
        dx = np.minimum(np.abs(x - cx), W - np.abs(x - cx))
        dy = np.minimum(np.abs(y - cy), H - np.abs(y - cy))
        glow = np.maximum(glow, np.clip(1 - np.hypot(dx, dy) / rad, 0, 1))
    glow = glow[..., None]
    col = col * (1 - glow) + np.array([120, 255, 190]) * glow
    col *= (1 - 0.15 * scales(H, W, 40, 16))[..., None]
    save(col, "eel.png")


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    print("writing fish textures to", OUT)
    koi()
    shark()
    puffer()
    eel()
