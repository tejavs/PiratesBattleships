"""Cut game-ready textures out of the Red Hair reference atlas.

Source: ArtSource/tempest/Stylized Pirate Ship Texture Atlas.png (painted concept atlas)
Output: ArtSource/textures/tempest/*.png

Run:  python tools/build_tempest_textures.py   (needs numpy + Pillow)

Each piece is cropped by its pixel box in the atlas, then:
  - "cutout" pieces get the black atlas background removed (flood-filled from the edges,
    so dark details *inside* the art, like skull eye sockets, stay opaque)
  - "tile" pieces are cross-faded at their edges so they repeat seamlessly
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "ArtSource", "tempest", "Stylized Pirate Ship Texture Atlas.png")
OUT = os.path.join(ROOT, "ArtSource", "textures", "tempest")
atlas = Image.open(SRC).convert("RGB")


def crop(box):
    return atlas.crop(box)


def cutout(img, thresh=34, grow=1, feather=0.8):
    """Make the black background (connected to the border) transparent."""
    rgb = np.asarray(img).astype(np.int32)
    dark = rgb.max(axis=2) < thresh
    # grow the background region inward from the border, only through dark pixels
    bg = np.zeros_like(dark)
    bg[0, :], bg[-1, :], bg[:, 0], bg[:, -1] = dark[0, :], dark[-1, :], dark[:, 0], dark[:, -1]
    while True:
        grown = bg.copy()
        grown[1:] |= bg[:-1]
        grown[:-1] |= bg[1:]
        grown[:, 1:] |= bg[:, :-1]
        grown[:, :-1] |= bg[:, 1:]
        grown &= dark
        if (grown == bg).all():
            break
        bg = grown
    alpha = Image.fromarray(np.where(bg, 0, 255).astype(np.uint8), "L")
    if grow:
        alpha = alpha.filter(ImageFilter.MinFilter(grow * 2 + 1))  # eat the dark fringe
    if feather:
        alpha = alpha.filter(ImageFilter.GaussianBlur(feather))
    out = img.convert("RGBA")
    out.putalpha(alpha)
    return out


def keep_main(img):
    """Keep only the opaque piece connected to the image centre (drops neighbour slivers)."""
    a = np.asarray(img).copy()
    solid = a[..., 3] > 100
    h, w = solid.shape
    keep = np.zeros_like(solid)
    keep[h // 2, w // 2] = solid[h // 2, w // 2]
    while True:
        g = keep.copy()
        g[1:] |= keep[:-1]
        g[:-1] |= keep[1:]
        g[:, 1:] |= keep[:, :-1]
        g[:, :-1] |= keep[:, 1:]
        g &= solid
        if (g == keep).all():
            break
        keep = g
    keep = np.asarray(Image.fromarray((keep * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))) > 0
    a[~keep, 3] = 0
    return Image.fromarray(a, "RGBA")


def tile_x(img, frac=0.18):
    """Cross-fade the right edge into the left so the image repeats horizontally."""
    a = np.asarray(img).astype(np.float32)
    w = a.shape[1]
    n = int(w * frac)
    t = np.linspace(0, 1, n)[None, :, None]
    left = a[:, :n]
    right = a[:, w - n:]
    blended = right * (1 - t) + left * t
    res = np.concatenate([a[:, n:w - n], blended], axis=1)
    return Image.fromarray(np.clip(res, 0, 255).astype(np.uint8), img.mode)


def tile_y(img, frac=0.18):
    return tile_x(img.transpose(Image.Transpose.TRANSPOSE), frac).transpose(Image.Transpose.TRANSPOSE)


def up(img, scale):
    return img.resize((round(img.width * scale), round(img.height * scale)), Image.LANCZOS)


def save(img, name):
    img.save(os.path.join(OUT, name))
    print(f"  {name:24s} {img.size[0]}x{img.size[1]}")


def build():
    os.makedirs(OUT, exist_ok=True)

    # ---- hull planks: stack the plain plank rows from Hull_BaseColor
    rows = [crop((40, 160, 420, 200)), crop((45, 250, 420, 286)), crop((40, 348, 410, 398))]
    w = min(r.width for r in rows)
    stack = Image.new("RGB", (w, sum(r.height for r in rows)))
    y = 0
    for r in rows:
        stack.paste(r.crop((0, 0, w, r.height)), (0, y))
        y += r.height
    save(up(tile_y(tile_x(stack, 0.12), 0.1), 2.5), "planks.png")

    # ---- deck planks (lighter, from the Deck panel)
    save(up(tile_y(tile_x(crop((628, 633, 738, 690)), 0.15), 0.15), 4), "deck_planks.png")

    # ---- painted trim bands (tile along the hull)
    save(up(tile_x(crop((306, 531, 590, 561)), 0.1), 3), "band_swirl.png")
    save(up(tile_x(crop((306, 468, 484, 490)), 0.12), 3), "band_swirl_thin.png")
    save(up(tile_x(crop((60, 293, 420, 316)), 0.12), 2), "band_red.png")
    save(up(tile_x(crop((306, 569, 468, 598)), 0.12), 3), "band_gold.png")

    # ---- hull fittings
    save(up(crop((99, 128, 127, 157)), 4), "gunport.png")
    save(up(crop((742, 637, 831, 693)), 3), "grate.png")

    # ---- sails (alpha keeps the painted ragged edges)
    em = crop((733, 28, 1063, 296))
    ea = np.asarray(em).copy()
    ea[:245 - 28, 1044 - 733:] = 0  # the striped sail next to it in the atlas
    save(up(keep_main(cutout(Image.fromarray(ea))), 2), "sail_emblem.png")
    save(up(keep_main(cutout(crop((1046, 84, 1226, 240)))), 3), "sail_striped.png")
    save(up(keep_main(cutout(crop((1234, 276, 1384, 434)))), 3), "sail_striped_b.png")
    save(up(keep_main(cutout(crop((733, 292, 972, 430)))), 2), "sail_plain.png")
    save(up(keep_main(cutout(crop((972, 290, 1220, 430)))), 2), "sail_plain_b.png")

    # ---- flags
    # Jolly Roger: from the dedicated flag reference (white margin + drop shadow trimmed off)
    jr = Image.open(os.path.join(ROOT, "ArtSource", "tempest", "Jolly Roger Reference.png")).convert("RGB")
    jr = jr.crop((11, 40, 485, 387)).resize((1024, 750), Image.LANCZOS)
    save(jr.convert("RGBA"), "flag_jolly.png")
    save(up(keep_main(cutout(crop((1314, 632, 1426, 739)))), 3), "flag_stripes.png")
    save(up(keep_main(cutout(crop((1422, 643, 1534, 724)))), 3), "flag_swallowtail.png")

    # ---- figurehead: dragon head + neck; remove the loose plank piece at its lower left
    X0, Y0 = 4, 464
    fig = cutout(crop((X0, Y0, 190, 732)), grow=1)
    a = np.asarray(fig).copy()
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    AX, AY = xx + X0, yy + Y0  # atlas coordinates
    r, g, b = a[..., 0].astype(int), a[..., 1].astype(int), a[..., 2].astype(int)
    honey = (r > 120) & (g > 80) & (r - g < 90) & (g - b > 25)
    a[((AX < 108) & (AY > 592) & honey) | ((AX < 74) & (AY > 592)) | (AY > 720), 3] = 0
    save(up(Image.fromarray(a, "RGBA"), 3), "figurehead.png")

    # ---- gold ornaments
    save(up(cutout(crop((302, 684, 354, 740))), 4), "gold_medallion.png")
    save(up(cutout(crop((302, 636, 598, 692))), 2), "gold_scroll.png")

    # ---- masts (wrap around cylinders: length runs down the image)
    save(up(crop((1025, 466, 1065, 722)), 3), "mast_lower.png")
    save(up(crop((1126, 466, 1151, 726)), 3), "mast_upper.png")

    # ---- windows / props
    save(up(cutout(crop((1008, 773, 1090, 884))), 3), "window_arch.png")
    save(up(cutout(crop((1170, 772, 1272, 850))), 3), "window_wide.png")
    save(up(cutout(crop((1004, 884, 1103, 990))), 3), "porthole.png")
    save(up(crop((708, 778, 784, 860)), 3), "barrel.png")
    save(up(crop((782, 870, 860, 940)), 3), "crate.png")
    barrel = crop((192, 780, 346, 834)).transpose(Image.Transpose.ROTATE_90)
    save(up(barrel, 2), "cannon_barrel.png")
    save(up(crop((200, 880, 330, 925)), 3), "cannon_carriage.png")


def grow(mask, seed, steps=None):
    """Region-grow `seed` through `mask` (4-connected)."""
    cur = seed & mask
    while True:
        g = cur.copy()
        g[1:] |= cur[:-1]
        g[:-1] |= cur[1:]
        g[:, 1:] |= cur[:, :-1]
        g[:, :-1] |= cur[:, 1:]
        g &= mask
        if (g == cur).all():
            return cur
        cur = g


def jolly_sail():
    """Main sail: plain weathered canvas with the Jolly Roger printed on it."""
    W, H = 840, 600  # same proportions as the main course (about 1.4 : 1)
    canvas = Image.open(os.path.join(OUT, "sail_plain_b.png")).convert("RGBA").resize((W, H), Image.LANCZOS)

    # emblem from the flag: keep skull + swords + their black outlines, drop the black field
    flag = Image.open(os.path.join(OUT, "flag_jolly.png")).convert("RGB")
    a = np.asarray(flag).astype(np.int32)
    dark = a.max(axis=2) < 70
    art_px = ~dark
    h, w = art_px.shape
    c = int(0.08 * min(h, w))            # drop the eyelet grommets in the flag corners
    for ys in (slice(0, c), slice(h - c, h)):
        for xs in (slice(0, c), slice(w - c, w)):
            art_px[ys, xs] = False
    # silhouette = artwork grown by a few px (black outline), with its holes filled
    # (eye sockets, nose, gaps between the teeth stay black)
    sil = np.asarray(Image.fromarray((art_px * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))) > 0
    border = np.zeros_like(sil)
    border[0, :] = border[-1, :] = border[:, 0] = border[:, -1] = True
    outside = grow(~sil, border)
    m = Image.fromarray((~outside * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))
    art = flag.convert("RGBA")
    art.putalpha(m)
    bbox = m.point(lambda v: 255 if v > 20 else 0).getbbox()
    art = art.crop(bbox)

    ew = int(W * 0.72)
    eh = int(art.height * ew / art.width)
    art = art.resize((ew, eh), Image.LANCZOS)
    # print it "into" the cloth: let the canvas shading and seams show through a little
    cloth = np.asarray(canvas.crop(((W - ew) // 2, int(H * 0.46) - eh // 2, (W - ew) // 2 + ew, int(H * 0.46) - eh // 2 + eh))).astype(np.float32)
    shade = (cloth[..., :3].mean(axis=2, keepdims=True) / 235.0).clip(0.6, 1.05)
    ar = np.asarray(art).astype(np.float32)
    ar[..., :3] *= shade
    art = Image.fromarray(ar.clip(0, 255).astype(np.uint8), "RGBA")
    out = canvas.copy()
    out.alpha_composite(art, ((W - ew) // 2, int(H * 0.46) - eh // 2))
    # keep the sail's ragged outline
    out.putalpha(canvas.getchannel("A"))
    save(out, "sail_jolly.png")


def palm_leaf():
    """Stylized palm frond (generated: the atlas has no isolated palm)."""
    W, H = 512, 128
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.line([(0, H / 2), (W, H / 2)], fill=(92, 120, 40, 255), width=6)
    for i in range(34):
        x = 12 + i * (W - 30) / 34
        L = (H / 2 - 4) * (0.55 + 0.45 * np.sin(np.pi * min(1, (x / W) * 1.1))) * (1 - (x / W) ** 3 * 0.6)
        for s in (-1, 1):
            tip = (x + 26, H / 2 + s * L)
            d.polygon([(x, H / 2), (x + 10, H / 2), tip], fill=(46 + i % 3 * 10, 132 + i % 4 * 8, 48, 255))
    img = img.filter(ImageFilter.GaussianBlur(0.6))
    img.save(os.path.join(OUT, "palm_leaf.png"))
    print("  palm_leaf.png (generated)")


if __name__ == "__main__":
    print("building Red Hair textures ->", OUT)
    build()
    jolly_sail()
    palm_leaf()
