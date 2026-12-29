#!/usr/bin/env python3
"""Generate PWA icons and demo friend portraits."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
FRIENDS = PUBLIC / "friends"


def rounded_rect(draw: ImageDraw.ImageDraw, box, radius, fill):
    draw.rounded_rectangle(box, radius=radius, fill=fill)


def make_icon(size: int, path: Path) -> None:
    img = Image.new("RGBA", (size, size), (122, 20, 24, 255))
    draw = ImageDraw.Draw(img)
    margin = int(size * 0.08)
    rounded_rect(draw, (margin, margin, size - margin, size - margin), int(size * 0.12), (198, 198, 198, 255))
    screen = (
        int(size * 0.18),
        int(size * 0.28),
        int(size * 0.82),
        int(size * 0.78),
    )
    rounded_rect(draw, screen, int(size * 0.04), (55, 62, 50, 255))
    # fairy lights
    colors = [(255, 225, 77), (255, 90, 210), (61, 183, 255), (255, 59, 74), (61, 255, 120)]
    for i, color in enumerate(colors * 3):
        x = int(size * 0.22 + i * size * 0.04)
        y = int(size * 0.34 + (i % 2) * size * 0.015)
        r = max(2, size // 48)
        draw.ellipse((x - r, y - r, x + r, y + r), fill=color)
    # character head
    cx, cy, r = size // 2, int(size * 0.56), int(size * 0.13)
    draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(243, 199, 164))
    hat_top = cy - int(r * 1.15)
    draw.pieslice((cx - r - 4, hat_top, cx + r + 4, cy - 4), 180, 360, fill=(47, 98, 201))
    draw.rectangle((cx - r - 6, cy - int(r * 0.55), cx + r + 6, cy - int(r * 0.28)), fill=(208, 24, 40))
    draw.ellipse((cx - 8, hat_top - 10, cx + 10, hat_top + 8), fill=(208, 24, 40))
    eye = max(3, size // 36)
    draw.ellipse((cx - r // 2 - eye, cy - eye, cx - r // 2 + eye, cy + eye), fill=(255, 255, 255))
    draw.ellipse((cx + r // 2 - eye, cy - eye, cx + r // 2 + eye, cy + eye), fill=(255, 255, 255))
    img.save(path)


def make_portrait(path: Path, skin, hair, shirt, smile=True) -> None:
    img = Image.new("RGB", (512, 512), skin)
    draw = ImageDraw.Draw(img)
    draw.pieslice((36, -40, 476, 230), 180, 360, fill=hair)
    draw.ellipse((28, 150, 108, 280), fill=skin)
    draw.ellipse((404, 150, 484, 280), fill=skin)
    draw.ellipse((148, 188, 214, 262), fill=(255, 255, 255))
    draw.ellipse((298, 188, 364, 262), fill=(255, 255, 255))
    draw.ellipse((172, 214, 204, 250), fill=(40, 40, 40))
    draw.ellipse((322, 214, 354, 250), fill=(40, 40, 40))
    if smile:
        draw.arc((176, 268, 336, 372), 20, 160, fill=(120, 60, 60), width=8)
    else:
        draw.arc((190, 300, 322, 372), 200, 340, fill=(120, 60, 60), width=8)
    img = img.filter(ImageFilter.SMOOTH)
    img.save(path)


def main() -> None:
    PUBLIC.mkdir(exist_ok=True)
    FRIENDS.mkdir(exist_ok=True)
    make_icon(192, PUBLIC / "icon-192.png")
    make_icon(512, PUBLIC / "icon-512.png")
    make_icon(180, PUBLIC / "apple-touch-icon.png")
    make_portrait(FRIENDS / "vasya.png", (232, 190, 156), (62, 42, 32), (46, 92, 148), True)
    make_portrait(FRIENDS / "katya.png", (240, 206, 180), (168, 92, 48), (148, 52, 78), True)


if __name__ == "__main__":
    main()
