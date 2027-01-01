"""Pictures of the ground: painted walls (our own mix of three Poly Haven walls), signs, bars. look.py → /home/claude/cob/pic"""
import cv2, numpy as np, os, subprocess, sys
from playwright.sync_api import sync_playwright
T = '/home/claude/cob/tex/'; O = '/home/claude/cob/pic/'; os.makedirs(O, exist_ok=True); H = os.path.dirname(os.path.abspath(__file__)); F = '/home/claude/tash-adda/node_modules/@fontsource-variable/anek-bangla/files/'
rd = lambda n: cv2.imread(T + n).astype(np.float32) / 255; wr = lambda n, a: cv2.imwrite(O + n + '.png', (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
def fbm(seed, base=4, oct=6, n=1024):
    r = np.random.default_rng(seed); o = np.zeros((n, n), np.float32); a = 1; s = 0
    for k in range(oct):
        m = base * 2 ** k; g = r.random((m, m), np.float32); g = np.pad(g, 2, mode='wrap'); u = cv2.resize(g, None, fx=n / m, fy=n / m, interpolation=cv2.INTER_CUBIC); q = 2 * n // m; o += a * u[q:q + n, q:q + n]; s += a; a *= .55
    return o / s
lum = lambda a: a.mean(2, keepdims=True)
plas, pn, pa = rd('white_plaster_02.d.jpg'), rd('white_plaster_02.n.jpg'), rd('white_plaster_02.a.jpg'); under, un, ua = rd('damaged_plaster.d.jpg'), rd('damaged_plaster.n.jpg'), rd('damaged_plaster.a.jpg'); grey = rd('rough_plaster_brick_04.d.jpg')
det = lum(plas); det = det / det.mean(); drip = fbm(9, 8, 5); drip = cv2.blur(np.vstack([drip] * 3), (3, 181))[1024:2048]; drip = (drip - drip.mean()) / drip.std()
COL = dict(cream=(.80, .72, .52), lime=(.62, .74, .24), teal=(.30, .66, .64), orange=(.78, .36, .16), pink=(.78, .50, .50), yellow=(.86, .64, .20), white=(.80, .79, .74), blue=(.30, .50, .72))
for i, (k, c) in enumerate(COL.items()):
    f = fbm(20 + i, 5, 7); e = fbm(50 + i, 16, 5); t = np.quantile(f, .93 - .02 * (i % 3)); m = np.clip((f + (e - .5) * .25 - t) * 40, 0, 1)[..., None]; edge = np.clip(cv2.GaussianBlur(m[..., 0], (0, 0), 3) - m[..., 0], 0, 1)[..., None]
    fade = 1 + (fbm(80 + i, 3, 4)[..., None] - .5) * .35; col = np.array(c[::-1], np.float32) * det ** .7 * fade * (1 - .10 * np.clip(drip, 0, 2)[..., None]); gm = np.clip((fbm(90 + i, 4, 6)[..., None] - .56) * 5, 0, .5); col = col * (1 - gm) + (grey * 1.25) * gm * .9 + col * gm * .1
    a = col * (1 - m) + (under if i % 2 else grey * 1.15) * m; a *= 1 - edge * .7; a = a * .86 + lum(a) * .14; wr('p_' + k, a)
    if i == 0: h = cv2.GaussianBlur(m[..., 0], (0, 0), 1.2); gx, gy = cv2.Sobel(h, cv2.CV_32F, 1, 0), cv2.Sobel(h, cv2.CV_32F, 0, 1)
wr('paint_n', np.clip(pn, 0, 1)); wr('paint_r', np.repeat(np.clip(pa[..., 1:2] * .95, .55, 1), 3, 2))
for m, n, g in (('brick', 'red_brick_plaster_patch_02', 1.12), ('dplaster', 'damaged_plaster', 1), ('conc', 'dirty_concrete', 1.12), ('conc2', 'rough_plaster_brick_04', 1.1), ('pave', 'concrete_pavement', 1.15), ('shutter', 'painted_metal_shutter', 1), ('wood', 'brown_planks_03', 1.25), ('metal', 'green_metal_rust', 1), ('tin', 'corrugated_iron_03', 1.1)):
    d = rd(n + '.d.jpg') * g
    if m in ('shutter', 'metal'): l = lum(d); d = np.repeat(l / l.mean() * (.42 if m == 'shutter' else .22), 3, 2)
    wr(m, d); wr(m + '_n', rd(n + '.n.jpg')); wr(m + '_r', np.repeat(rd(n + '.a.jpg')[..., 1:2], 3, 2))
# the street: worn concrete with patches of asphalt and cracks
c, a, k = rd('dirty_concrete.d.jpg'), rd('asphalt_02.d.jpg'), rd('cracked_concrete.d.jpg'); f = fbm(5, 3, 6)[..., None]; g = fbm(6, 4, 6)[..., None]; m = np.clip((f - np.quantile(f, .80)) * 30, 0, 1); q = np.clip((g - np.quantile(g, .84)) * 18, 0, 1); d = c * 1.05 * (1 - q) + k * 1.0 * q; d = d * (1 - m) + a * 1.3 * m; wr('road', d * (1 + (fbm(7, 2, 3)[..., None] - .5) * .25))
n = rd('dirty_concrete.n.jpg') * (1 - q) + rd('cracked_concrete.n.jpg') * q; n = n * (1 - m) + rd('asphalt_02.n.jpg') * m; wr('road_n', n); r = lambda s: rd(s + '.a.jpg')[..., 1:2]; rr = r('dirty_concrete') * (1 - q) + r('cracked_concrete') * q; rr = rr * (1 - m) + r('asphalt_02') * m; wr('road_r', np.repeat(rr, 3, 2))
# window bars: four patterns, bars white (coloured in the game), the rest is a hole
S = 512; G = np.zeros((S, S * 4), np.uint8); L = cv2.LINE_AA
for i in range(4):
    g = np.zeros((S * 2, S * 2), np.uint8); s = S * 2; w = 26
    for y in (13, s - 13): cv2.line(g, (0, y), (s, y), 255, w)
    if i == 0:
        for x in range(64, s, 128): cv2.line(g, (x, 0), (x, s), 255, 20)
        cv2.line(g, (0, s // 2), (s, s // 2), 255, 20); [cv2.circle(g, (x, y), 60, 255, 18) for x in range(128, s, 256) for y in (s // 4, 3 * s // 4)]
    if i == 1: [cv2.ellipse(g, (x, s // 2), (80, 400), 0, 0, 360, 255, 24) for x in range(102, s, 205)]; [cv2.circle(g, (x, y), 52, 255, 20) for x in range(0, s + 1, 205) for y in (110, s - 110)]
    if i == 2:
        for x in range(0, s + 1, 128): cv2.line(g, (x, 0), (x, s), 255, 20)
        for x in range(64, s, 128): cv2.circle(g, (x, s // 2), 58, 255, 16)
        cv2.line(g, (0, s // 2 - 66), (s, s // 2 - 66), 255, 14); cv2.line(g, (0, s // 2 + 66), (s, s // 2 + 66), 255, 14)
    if i == 3: [cv2.line(g, (x, 0), (x + s // 2, s), 255, 18) for x in range(-s, s, 171)]; [cv2.line(g, (x + s // 2, 0), (x, s), 255, 18) for x in range(-s, s, 171)]
    G[:, i * S:(i + 1) * S] = cv2.resize(g, (S, S), interpolation=cv2.INTER_AREA)
cv2.imwrite(O + 'grill.png', np.dstack([np.full_like(G, 235)] * 3 + [G]))
h = open(H + '/signs.html').read().replace('FONTL', 'file://' + F + 'anek-bangla-latin-wght-normal.woff2').replace('FONT', 'file://' + F + 'anek-bangla-bengali-wght-normal.woff2'); open('/tmp/signs.html', 'w').write(h)
with sync_playwright() as p: b = p.chromium.launch(); g = b.new_page(viewport={'width': 2048, 'height': 1408}); g.goto('file:///tmp/signs.html'); g.evaluate('document.fonts.ready'); g.wait_for_timeout(500); g.screenshot(path=O + 'sign.png'); b.close()
s = rd('../pic/sign.png'); n = cv2.resize(fbm(3, 8, 6), (2048, 1408)); s = s * (.86 + .2 * n[..., None]) * .92 + .02; m = np.clip((cv2.resize(fbm(4, 16, 6), (2048, 1408)) - .71) * 9, 0, .38)[..., None]; wr('sign', s * (1 - m) + np.array([.35, .42, .46]) * m)
