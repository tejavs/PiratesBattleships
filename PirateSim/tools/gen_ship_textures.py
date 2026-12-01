"""Generate pirate ship textures into ArtSource/textures/ship.

Run:  python tools/gen_ship_textures.py   (needs numpy + Pillow)
Outputs:
  hull_wood.png / hull_wood_normal.png   tileable dark hull planks
  deck_wood.png / deck_wood_normal.png   tileable lighter deck planks
  sail.png                               weathered canvas (RGBA, small tears)
  sail_emblem.png                        same canvas with a faded skull emblem
  jolly_roger.png                        skull & crossbones flag (RGBA, tattered fly edge)
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "ArtSource", "textures", "ship")
rng = np.random.default_rng(42)


# ------------------------------------------------------------------ helpers
def tile_noise(h, w, sx, sy, seed):
    """Tileable smooth noise: gaussian-filtered white noise in frequency space.
    sx/sy = feature size in pixels along x/y (bigger = smoother)."""
    r = np.random.default_rng(seed)
    white = r.standard_normal((h, w))
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.fftfreq(w)[None, :]
    filt = np.exp(-((fx * sx) ** 2 + (fy * sy) ** 2) * 2 * np.pi ** 2)
    n = np.real(np.fft.ifft2(np.fft.fft2(white) * filt))
    n -= n.min()
    return n / n.max()


def normal_from_height(hgt, strength):
    dx = (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)) * 0.5
    dy = (np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0)) * 0.5
    n = np.stack([-dx * strength, dy * strength, np.ones_like(hgt)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return ((n * 0.5 + 0.5) * 255).astype(np.uint8)


def save(arr, name, mode=None):
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode).save(os.path.join(OUT, name))


# ------------------------------------------------------------------ wood planks
def planks(name, size, rows, base, var, gap_dark, seed):
    h = w = size
    r = np.random.default_rng(seed)
    grain = tile_noise(h, w, 3, 60, seed) * 0.6 + tile_noise(h, w, 1.2, 25, seed + 1) * 0.4
    knots = tile_noise(h, w, 18, 18, seed + 2)
    row_h = h // rows
    tint = np.ones((h, w, 3))
    height = np.ones((h, w))
    y = np.arange(h)
    for i in range(rows):
        y0, y1 = i * row_h, (i + 1) * row_h
        # each row: 2 planks with butt joints at random x (wrapping)
        joints = sorted(r.integers(0, w, 2))
        segs = [(joints[0], joints[1]), (joints[1], joints[0] + w)]
        for a, b in segs:
            c = np.array(base) * (1 + r.uniform(-var, var)) * (1 + r.uniform(-0.04, 0.04, 3))
            xs = np.arange(a, b) % w
            tint[y0:y1][:, xs] = c / 255.0
        for j in joints:
            tint[y0:y1, j % w] *= gap_dark
            tint[y0:y1, (j + 1) % w] *= (1 + gap_dark) / 2
            height[y0:y1, j % w] = 0.2
        # seam between rows
        tint[y0] *= gap_dark
        tint[y0 + 1] *= (1 + gap_dark) / 2
        height[y0] = 0.0
        height[y0 + 1] = 0.5
        # slight bevel shading at row edges
        edge = np.minimum(y[y0:y1] - y0, y1 - 1 - y[y0:y1]) / row_h
        tint[y0:y1] *= (0.88 + 0.12 * np.clip(edge * 6, 0, 1))[:, None, None]
    g = (0.75 + 0.5 * grain)[..., None]
    k = (1 - 0.25 * np.clip((knots - 0.75) * 6, 0, 1))[..., None]
    col = tint * g * k * 255
    height = height * (0.85 + 0.15 * grain)
    save(col, f"{name}.png", "RGB")
    save(normal_from_height(height, 6.0), f"{name}_normal.png", "RGB")


# ------------------------------------------------------------------ skull drawing
def draw_bones(d, cx, cy, s, fill):
    for sign in (1, -1):
        a = np.array([cx - 0.95 * s, cy + sign * 0.62 * s])
        b = np.array([cx + 0.95 * s, cy - sign * 0.62 * s])
        d.line([tuple(a), tuple(b)], fill=fill, width=int(0.17 * s))
        v = (b - a) / np.linalg.norm(b - a)
        perp = np.array([-v[1], v[0]])
        for end, dirv in ((a, -v), (b, v)):
            for side in (1, -1):
                c = end + dirv * 0.02 * s + perp * side * 0.1 * s
                rr = 0.11 * s
                d.ellipse([c[0] - rr, c[1] - rr, c[0] + rr, c[1] + rr], fill=fill)


def draw_skull(d, cx, cy, s, fill, hole):
    d.ellipse([cx - 0.5 * s, cy - 0.62 * s, cx + 0.5 * s, cy + 0.3 * s], fill=fill)
    d.rounded_rectangle([cx - 0.3 * s, cy + 0.05 * s, cx + 0.3 * s, cy + 0.52 * s], radius=0.1 * s, fill=fill)
    for sx in (-1, 1):  # cheekbones
        d.ellipse([cx + sx * 0.2 * s - 0.2 * s, cy - 0.05 * s, cx + sx * 0.2 * s + 0.2 * s, cy + 0.3 * s], fill=fill)
    for sx in (-1, 1):  # eye sockets
        ex, ey = cx + sx * 0.2 * s, cy - 0.1 * s
        d.ellipse([ex - 0.15 * s, ey - 0.13 * s, ex + 0.15 * s, ey + 0.14 * s], fill=hole)
    d.polygon([(cx, cy + 0.06 * s), (cx - 0.08 * s, cy + 0.2 * s), (cx + 0.08 * s, cy + 0.2 * s)], fill=hole)
    d.line([(cx - 0.26 * s, cy + 0.34 * s), (cx + 0.26 * s, cy + 0.34 * s)], fill=hole, width=int(0.025 * s))
    for i in range(-3, 4):  # teeth
        x = cx + i * 0.075 * s
        d.line([(x, cy + 0.27 * s), (x, cy + 0.46 * s)], fill=hole, width=int(0.02 * s))


def jolly_roger():
    W, H, SS = 1024, 640, 3
    img = Image.new("RGBA", (W * SS, H * SS), (18, 18, 20, 255))
    d = ImageDraw.Draw(img)
    cx, cy, s = W * SS * 0.46, H * SS * 0.5, H * SS * 0.38
    bone = (236, 230, 212, 255)
    draw_bones(d, cx, cy + 0.12 * s, s, bone)
    draw_skull(d, cx, cy - 0.12 * s, s * 0.95, bone, (18, 18, 20, 255))
    img = img.resize((W, H), Image.LANCZOS)
    a = np.asarray(img).astype(float)
    # cloth weathering: faded patches + weave noise
    fade = tile_noise(H, W, 60, 60, 7)
    weave = rng.random((H, W)) * 0.08
    a[..., :3] *= (0.85 + 0.3 * fade + weave)[..., None]
    a[..., :3] += (fade * 18)[..., None]  # sun bleaching lifts the black a bit
    # tattered fly (right) edge + a couple of holes
    x = np.arange(W)[None, :] / W
    jag = tile_noise(H, W, 4, 4, 9)[:, -1:]  # per-row jaggedness
    edge = 0.86 + 0.12 * tile_noise(H, 1, 1, 18, 11) + 0.04 * jag
    alpha = np.where(x < edge, 255, 0)
    yy, xx = np.mgrid[0:H, 0:W]
    for hx, hy, hr in ((0.78, 0.25, 0.025), (0.7, 0.82, 0.018), (0.15, 0.12, 0.012)):
        alpha[((xx / W - hx) ** 2 + ((yy / H - hy) * H / W) ** 2) < hr ** 2] = 0
    a[..., 3] = alpha
    save(a, "jolly_roger.png", "RGBA")


# ------------------------------------------------------------------ sail canvas
def sail(name, emblem):
    W, H = 512, 640
    base = np.array([224, 210, 176], float)
    col = np.ones((H, W, 3)) * base
    weave = rng.random((H, W)) * 0.05
    col *= (0.97 + weave)[..., None]
    # dirty, sun-faded blotches
    dirt = tile_noise(H, W, 70, 70, hash(name) % 1000)
    stain = np.clip((dirt - 0.55) * 3, 0, 1)
    col *= (1 - 0.28 * stain)[..., None]
    col += np.stack([stain * 6, stain * 2, -stain * 8], -1)
    # vertical panel seams
    for x in range(0, W, 56):
        col[:, x:x + 2] *= 0.8
        col[::7, x + 3] *= 0.85  # stitches
    # darker bolt-rope border
    yy, xx = np.mgrid[0:H, 0:W]
    border = np.minimum.reduce([xx, W - 1 - xx, yy, H - 1 - yy])
    col *= (0.7 + 0.3 * np.clip(border / 14, 0, 1))[..., None]
    # patches
    img = Image.fromarray(np.clip(col, 0, 255).astype(np.uint8), "RGB").convert("RGBA")
    d = ImageDraw.Draw(img)
    r = np.random.default_rng(len(name) * 13)
    for _ in range(3):
        px, py = r.integers(40, W - 120), r.integers(40, H - 120)
        pw, ph = r.integers(40, 90), r.integers(40, 80)
        tone = tuple(int(c) for c in base * r.uniform(0.78, 0.9)) + (255,)
        d.rectangle([px, py, px + pw, py + ph], fill=tone, outline=(120, 105, 80, 255), width=2)
    if emblem:
        layer = Image.new("RGBA", (W * 2, H * 2), (0, 0, 0, 0))
        ld = ImageDraw.Draw(layer)
        cx, cy, s = W, H * 1.0, W * 0.55
        ink = (35, 28, 22, 175)
        draw_bones(ld, cx, cy + 0.12 * s, s, ink)
        draw_skull(ld, cx, cy - 0.12 * s, s * 0.95, ink, (0, 0, 0, 0))
        layer = layer.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.8))
        img = Image.alpha_composite(img, layer)
    a = np.asarray(img).astype(float)
    # a few small tears near the bottom edge
    alpha = np.full((H, W), 255.0)
    # ragged notches torn into the loose bottom edge
    jag = tile_noise(1, W, 3, 1, len(name))[0]
    tear = np.zeros(W)
    for _ in range(3):
        tx = r.integers(40, W - 40)
        tear += r.uniform(14, 34) * np.exp(-((np.arange(W) - tx) / r.uniform(6, 14)) ** 2)
    tear *= 0.6 + 0.8 * jag
    alpha[yy > (H - 1 - tear[None, :])] = 0
    a[..., 3] = alpha
    save(a, f"{name}.png", "RGBA")


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    planks("hull_wood", 512, 8, (150, 108, 70), 0.14, 0.35, 1)
    planks("deck_wood", 512, 6, (168, 128, 84), 0.12, 0.45, 2)
    sail("sail", False)
    sail("sail_emblem", True)
    jolly_roger()
    print("wrote ship textures to", OUT)
