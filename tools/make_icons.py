#!/usr/bin/env python3
"""MONBLO!! icon pipeline (No.001-C).

Takes the icon drawn by トモアキさん (assets/icon/source.jpg), trims the dead
black margin (the neon frame is full-bleed, so this is only the 1-2 px JPEG
edge), normalises it to a 1024x1024 square and writes every size the app,
the stores and the web build need:

  assets/icon/icon-1024.png            App Store master (no alpha, no rounded corners)
  assets/icon/icon-512.png / .webp    web / PWA
  assets/icon/icon-192.png / .webp    web / in-game opening
  assets/icon/icon-180.png            apple-touch-icon
  assets/icon/favicon-32.png / -16.png
  assets/icon/AppIcon.appiconset/     iOS AppIcon set + Contents.json
  assets/icon/android/mipmap-*/       legacy launcher, round launcher, adaptive foreground
  assets/icon/android/mipmap-anydpi-v26/, values/colors.xml
  assets/icon/icon-preview.png        visual check sheet (master / masks / small sizes)

Run:  python3 tools/make_icons.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
import json

ROOT = Path(__file__).resolve().parent.parent
ICON = ROOT / 'assets' / 'icon'
SRC = ICON / 'source.jpg'
MASTER = 1024


def trim_black(im, threshold=10):
    """Crop a uniform black border. The neon frame touches the edge, so this
    only removes the JPEG's dead edge pixels."""
    gray = im.convert('L')
    mask = gray.point(lambda v: 255 if v > threshold else 0)
    bbox = mask.getbbox()
    if not bbox:
        return im, (0, 0, 0, 0)
    left, top, right, bottom = bbox
    # keep a tiny safety margin so the glow is not clipped
    pad = 1
    left = max(0, left - pad)
    top = max(0, top - pad)
    right = min(im.width, right + pad)
    bottom = min(im.height, bottom + pad)
    return im.crop((left, top, right, bottom)), (left, top, right, bottom)


def square(im, size=MASTER):
    """Center-crop to a square, then Lanczos-resize, with a light unsharp so
    the block edges stay crisp after the downscale."""
    w, h = im.size
    side = min(w, h)
    left = (w - side) // 2
    top = (h - side) // 2
    im = im.crop((left, top, left + side, top + side))
    im = im.resize((size, size), Image.LANCZOS)
    return im.filter(ImageFilter.UnsharpMask(radius=1.1, percent=55, threshold=2))


def save_png(im, path, **kw):
    path.parent.mkdir(parents=True, exist_ok=True)
    if im.mode == 'RGB' and path.name in ('favicon-16.png', 'favicon-32.png', 'icon-60.png', 'icon-120.png', 'icon-180.png'):
        im = im.quantize(colors=256, method=Image.MEDIANCUT, dither=Image.FLOYDSTEINBERG).convert('RGB')
    im.save(path, 'PNG', optimize=True, **kw)


def rounded(im, radius_ratio=0.2237):
    """iOS-like rounded mask for the preview sheet only (never the App Store file)."""
    size = im.size[0]
    mask = Image.new('L', (size * 4, size * 4), 0)
    d = ImageDraw.Draw(mask)
    r = int(size * 4 * radius_ratio)
    d.rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), radius=r, fill=255)
    mask = mask.resize((size, size), Image.LANCZOS)
    out = im.convert('RGBA')
    out.putalpha(mask)
    return out


def circle(im):
    size = im.size[0]
    mask = Image.new('L', (size * 4, size * 4), 0)
    d = ImageDraw.Draw(mask)
    d.ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255)
    mask = mask.resize((size, size), Image.LANCZOS)
    out = im.convert('RGBA')
    out.putalpha(mask)
    return out


def label(draw, xy, text, size=18, fill=(210, 235, 250)):
    try:
        font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', size)
    except OSError:
        font = ImageFont.load_default()
    draw.text(xy, text, font=font, fill=fill)


def main():
    if not SRC.exists():
        raise SystemExit('missing assets/icon/source.jpg')
    src = Image.open(SRC).convert('RGB')
    trimmed, bbox = trim_black(src)
    master = square(trimmed, MASTER)

    save_png(master, ICON / 'icon-1024.png')
    for s in (512, 192, 180, 120, 60):
        save_png(master.resize((s, s), Image.LANCZOS), ICON / f'icon-{s}.png')
    save_png(master.resize((32, 32), Image.LANCZOS), ICON / 'favicon-32.png')
    save_png(master.resize((16, 16), Image.LANCZOS), ICON / 'favicon-16.png')
    master.resize((512, 512), Image.LANCZOS).save(ICON / 'icon-512.webp', 'WEBP', quality=86, method=6)
    master.resize((192, 192), Image.LANCZOS).save(ICON / 'icon-192.webp', 'WEBP', quality=88, method=6)

    # ---- iOS AppIcon.appiconset (classic full set; works on Xcode 14/15 too) ----
    appset = ICON / 'AppIcon.appiconset'
    appset.mkdir(parents=True, exist_ok=True)
    ios = [
        ('iphone', '20x20', '2x', 40), ('iphone', '20x20', '3x', 60),
        ('iphone', '29x29', '2x', 58), ('iphone', '29x29', '3x', 87),
        ('iphone', '40x40', '2x', 80), ('iphone', '40x40', '3x', 120),
        ('iphone', '60x60', '2x', 120), ('iphone', '60x60', '3x', 180),
        ('ipad', '20x20', '1x', 20), ('ipad', '20x20', '2x', 40),
        ('ipad', '29x29', '1x', 29), ('ipad', '29x29', '2x', 58),
        ('ipad', '40x40', '1x', 40), ('ipad', '40x40', '2x', 80),
        ('ipad', '76x76', '1x', 76), ('ipad', '76x76', '2x', 152),
        ('ipad', '83.5x83.5', '2x', 167),
        ('ios-marketing', '1024x1024', '1x', 1024),
    ]
    images = []
    seen = {}
    for idiom, size, scale, px in ios:
        name = f'icon-{size.replace(".", "_")}@{scale}.png'
        if seen.get(px) is None:
            seen[px] = name
            save_png(master.resize((px, px), Image.LANCZOS), appset / name)
        images.append({'size': size, 'idiom': idiom, 'filename': seen[px], 'scale': scale})
    (appset / 'Contents.json').write_text(json.dumps({'images': images, 'info': {'version': 1, 'author': 'xcode'}}, indent=2))

    # ---- Android launcher icons ----
    android = ICON / 'android'
    densities = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
    fg = {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}
    for name, px in densities.items():
        d = android / f'mipmap-{name}'
        d.mkdir(parents=True, exist_ok=True)
        art = master.resize((px, px), Image.LANCZOS)
        save_png(art, d / 'ic_launcher.png')
        # round launcher: dark disc + the tile at 70% so no letter is cut by the circle
        round_canvas = Image.new('RGBA', (px, px), (0, 0, 0, 0))
        rd = ImageDraw.Draw(round_canvas)
        rd.ellipse((0, 0, px - 1, px - 1), fill=(0, 0, 0, 255))
        rpx = int(px * 0.70)
        tile = master.resize((rpx, rpx), Image.LANCZOS).convert('RGBA')
        round_canvas.alpha_composite(tile, ((px - rpx) // 2, (px - rpx) // 2))
        save_png(round_canvas, d / 'ic_launcher_round.png')
        # adaptive foreground: art cut to the neon frame (transparent corners)
        fpx = fg[name]
        canvas = Image.new('RGBA', (fpx, fpx), (0, 0, 0, 0))
        inner = int(fpx * 0.74)
        a = rounded(master, 0.20).resize((inner, inner), Image.LANCZOS)
        canvas.alpha_composite(a, ((fpx - inner) // 2, (fpx - inner) // 2))
        save_png(canvas, d / 'ic_launcher_foreground.png')
    anydpi = android / 'mipmap-anydpi-v26'
    anydpi.mkdir(parents=True, exist_ok=True)
    for name in ('ic_launcher.xml', 'ic_launcher_round.xml'):
        (anydpi / name).write_text(
            '<?xml version="1.0" encoding="utf-8"?>\n'
            '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
            '  <background android:drawable="@color/ic_launcher_background"/>\n'
            '  <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n'
            '</adaptive-icon>\n')
    values = android / 'values'
    values.mkdir(parents=True, exist_ok=True)
    (values / 'colors.xml').write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
        '  <color name="ic_launcher_background">#04080F</color>\n</resources>\n')

    # ---- preview sheet ----
    sheet = Image.new('RGB', (1120, 640), (7, 15, 27))
    d = ImageDraw.Draw(sheet)
    label(d, (32, 24), 'MONBLO!! icon — master 1024 / masks / small sizes', 24, (120, 210, 255))
    big = master.resize((300, 300), Image.LANCZOS)
    sheet.paste(big, (40, 80))
    label(d, (40, 388), '1024 square (App Store)', 16)
    rounded_prev = rounded(master).resize((300, 300), Image.LANCZOS)
    sheet.paste(rounded_prev, (400, 80), rounded_prev)
    label(d, (400, 388), 'iOS mask preview', 16)
    rsmall = master.resize((int(300 * 0.70), int(300 * 0.70)), Image.LANCZOS)
    rcanvas = Image.new('RGBA', (300, 300), (0, 0, 0, 0))
    ImageDraw.Draw(rcanvas).ellipse((0, 0, 299, 299), fill=(0, 0, 0, 255))
    rcanvas.alpha_composite(rsmall.convert('RGBA'), ((300 - rsmall.width) // 2,) * 2)
    sheet.paste(rcanvas, (760, 80), rcanvas)
    label(d, (760, 388), 'Android round preview', 16)
    # small sizes at actual pixels
    x = 40
    for s in (180, 120, 60, 32, 16):
        label(d, (x, 430), f'{s}px', 14)
        sheet.paste(master.resize((s, s), Image.LANCZOS), (x, 452))
        x += max(s, 80) + 26
    # 4x zoom of the two smallest sizes, shown to the right of the actual sizes
    zx = 700
    for s in (32, 16):
        label(d, (zx, 500), f'{s}px x4', 13)
        zoom = master.resize((s, s), Image.LANCZOS).resize((s * 4, s * 4), Image.NEAREST)
        sheet.paste(zoom, (zx, 520))
        zx += s * 4 + 24
    # adaptive foreground preview on a light background to show transparency
    fgpv = Image.new('RGBA', (180, 180), (0, 0, 0, 0))
    inner = int(180 * 0.74)
    fgpv.alpha_composite(rounded(master, 0.20).resize((inner, inner), Image.LANCZOS), ((180 - inner) // 2,) * 2)
    bg = Image.new('RGB', (180, 180), (210, 220, 230))
    bg.paste(fgpv, (0, 0), fgpv)
    sheet.paste(bg, (880, 420))
    label(d, (880, 606), 'Adaptive foreground (transparent)', 13)
    sheet.save(ICON / 'icon-preview.png', 'PNG', optimize=True)

    print('trim bbox', bbox, 'source', src.size, '-> master', master.size)
    total = sum(p.stat().st_size for p in ICON.rglob('*') if p.is_file())
    print('icon files', len([p for p in ICON.rglob('*') if p.is_file()]), 'total', round(total / 1024), 'KB')


if __name__ == '__main__':
    main()
