"""Draws the extension icon (a shield with a fish hook) and writes every size Chrome asks for.

Usage: python3 store/make-icons.py
Needs Pillow. Output goes to extension/icons/.
"""
import math
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "extension" / "icons"
CANVAS = 1024  # drawn large, then scaled down so edges come out smooth
SHIELD = (15, 118, 110, 255)
SHIELD_DARK = (11, 94, 88, 255)
HOOK = (255, 255, 255, 255)


def shield_outline(box):
    """A shield: flat top with rounded shoulders, straight sides, tapering to a point."""
    x0, y0, x1, y1 = box
    cx, half = (x0 + x1) / 2, (x1 - x0) / 2
    radius = half * 0.22
    waist = y0 + (y1 - y0) * 0.42
    right = []
    for i in range(0, 91, 6):  # top-right shoulder
        a = math.radians(i)
        right.append((x1 - radius + radius * math.sin(a), y0 + radius - radius * math.cos(a)))
    for i in range(0, 41):  # right side down to the point
        u = i / 40
        right.append((cx + half * math.cos(math.pi / 2 * u ** 1.7), waist + (y1 - waist) * u))
    left = [(2 * cx - x, y) for x, y in reversed(right)]
    return right + left


def draw_icon(padding_ratio):
    img = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    pad = CANVAS * padding_ratio
    box = (pad + CANVAS * 0.06, pad, CANVAS - pad - CANVAS * 0.06, CANVAS - pad)
    outline = shield_outline(box)
    d.polygon(outline, fill=SHIELD)

    # A darker right half gives the shield some depth without fine detail that would vanish at 16px.
    shade = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(shade).polygon(outline, fill=SHIELD_DARK)
    cx = CANVAS / 2
    shade.paste((0, 0, 0, 0), (0, 0, int(cx), CANVAS))
    img.alpha_composite(shade)

    # The hook: an eye at the top, a straight shank, a round bend and a short point.
    size = box[3] - box[1]
    stroke = size * 0.085
    bend = size * 0.15
    shank_x = cx + bend * 0.75
    top = box[1] + size * 0.2
    bottom = box[1] + size * 0.6
    eye = stroke * 1.25
    d.ellipse((shank_x - eye, top - eye, shank_x + eye, top + eye), outline=HOOK, width=int(stroke * 0.7))
    d.line((shank_x, top + eye * 0.8, shank_x, bottom), fill=HOOK, width=int(stroke))
    d.arc((shank_x - 2 * bend, bottom - bend, shank_x, bottom + bend), start=0, end=180, fill=HOOK, width=int(stroke))
    tip_x = shank_x - 2 * bend + stroke / 2
    tip_top = bottom - bend * 0.9
    d.line((tip_x, bottom, tip_x, tip_top), fill=HOOK, width=int(stroke))
    half = stroke / 2
    d.ellipse((tip_x - half, tip_top - half, tip_x + half, tip_top + half), fill=HOOK)
    # Barb
    d.polygon([(tip_x - half, tip_top - half * 0.2), (tip_x + stroke * 1.5, tip_top + stroke * 1.5), (tip_x + half, tip_top + stroke * 1.9), (tip_x - half, tip_top + stroke * 0.9)], fill=HOOK)
    return img


OUT.mkdir(parents=True, exist_ok=True)
# The 128px store icon keeps Chrome's recommended 16px of clear space; small sizes fill the square.
padded, full = draw_icon(16 / 128), draw_icon(0.02)
for px, art in ((128, padded), (48, padded), (32, full), (16, full)):
    art.resize((px, px), Image.LANCZOS).save(OUT / f"icon-{px}.png")
    print(f"wrote {OUT / f'icon-{px}.png'}")
