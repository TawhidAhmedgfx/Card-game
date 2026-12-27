#!/usr/bin/env python3
"""Icons of the two apps that came with 3.9.2: Plaxo for Windows (the P) and Dead Zone for phones (his logo).
   python3 tools/icons.py   from the folder of the project. Needs Pillow."""
from PIL import Image, ImageDraw, ImageFilter
SIZES = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
RES = 'android/app/src/deadzone/res'

def save(im, path):
    import os; os.makedirs(os.path.dirname(path), exist_ok=True); im.save(path, **({'lossless': False, 'quality': 90} if path.endswith('webp') else {}))

# ---- Plaxo for Windows ----
p = Image.open('public/icon-512.png').convert('RGBA'); p.save('win/plaxo.png')
p.save('win/plaxo.ico', sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)])

Image.open('win/icon.png').convert('RGBA').resize((232, 232), Image.LANCZOS).save('public/dz-icon.webp', quality=88)  # for the page behind an invitation

# ---- Dead Zone for phones ----
logo = Image.open('src/dz/art/logo.webp').convert('RGBA'); logo = logo.crop(logo.getbbox())
def ground(n):  # dark red in the middle, nearly black at the edge, as on Windows
    g = Image.new('RGB', (n, n), (14, 8, 10)); d = Image.new('L', (n, n), 0); ImageDraw.Draw(d).ellipse((n * .1, n * .1, n * .9, n * .9), fill=255)
    return Image.composite(Image.new('RGB', (n, n), (66, 14, 20)), g, d.filter(ImageFilter.GaussianBlur(n * .16)))
def mark(n, wide):  # the logo in the middle of an empty square
    o = Image.new('RGBA', (n, n)); w = round(n * wide); l = logo.resize((w, round(w * logo.height / logo.width)), Image.LANCZOS); o.alpha_composite(l, ((n - l.width) // 2, (n - l.height) // 2)); return o
def sign(n, pad):  # one colour: the sword in its ring
    k = 8; N = n * k; o = Image.new('L', (N, N), 0); d = ImageDraw.Draw(o); u = N * (1 - 2 * pad) / 24; at = lambda x, y: (N / 2 + (x - 12) * u, N / 2 + (y - 12) * u)
    d.ellipse((*at(3.2, 3.2), *at(20.8, 20.8)), outline=255, width=round(2.1 * u)); d.rectangle((*at(8.6, 0), *at(15.4, 24)), fill=0)
    d.polygon([at(10.3, 8.6), at(13.7, 8.6), at(13.7, 20), at(12, 23.6), at(10.3, 20)], fill=255); d.rounded_rectangle((*at(6.6, 5.6), *at(17.4, 7.7)), u, fill=255); d.rounded_rectangle((*at(11, 1.6), *at(13, 7)), u * .6, fill=255); d.ellipse((*at(10.5, .3), *at(13.5, 3.3)), fill=255)
    a = o.resize((n, n), Image.LANCZOS); im = Image.new('RGBA', (n, n), (255, 255, 255, 0)); im.putalpha(a); return im
for name, k in SIZES.items():
    n = round(108 * k); fore = mark(n, .60); back = ground(n)
    save(back, f'{RES}/mipmap-{name}/ic_launcher_background.png'); save(fore, f'{RES}/mipmap-{name}/ic_launcher_foreground.png'); save(sign(n, .27), f'{RES}/mipmap-{name}/ic_launcher_mono.png')
    m = round(48 * k); old = Image.new('RGBA', (512, 512)); r = Image.new('L', (512, 512), 0); ImageDraw.Draw(r).rounded_rectangle((8, 8, 504, 504), 100, fill=255); old.paste(ground(512), (0, 0), r); old.alpha_composite(mark(512, .88)); save(old.resize((m, m), Image.LANCZOS), f'{RES}/mipmap-{name}/ic_launcher.png')
    save(sign(round(24 * k), 0), f'{RES}/drawable-{name}/ic_stat_plaxo.png')
save(mark(864, .56), f'{RES}/drawable-xxhdpi/splash_p.webp')
