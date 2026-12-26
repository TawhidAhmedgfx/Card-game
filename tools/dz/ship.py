# 3.7: the pictures for the ship scene, all painted here: one sheet for the whole ship, the Earth, four clouds. python3 tools/dz/ship.py -> dzpack/ship.webp earth.webp clouds.webp
import numpy as np, cv2
from PIL import Image
rng = np.random.default_rng(3700)
def fbm(h, w, base, octs=5, seed=0, wrap=True):
    r = np.random.default_rng(seed); o = np.zeros((h, w)); a, s = 1., 0.
    for i in range(octs):
        n = base * 2 ** i; m = max(2, int(n * h / w)); g = r.random((m + 1, n + 1)); 
        if wrap: g[:, -1] = g[:, 0]
        o += a * cv2.resize(g, (w, h), interpolation=cv2.INTER_CUBIC); s += a; a *= .5
    return o / s
S = np.zeros((1024, 1024, 3), np.float64)
def plates(h, w, tone, seed, n=26):
    r = np.random.default_rng(seed); im = np.ones((h, w, 3)) * np.array(tone); im *= (.93 + .14 * fbm(h, w, 6, 4, seed))[..., None]; cells = [(0, 0, w, h)]; out = []
    while cells and len(out) + len(cells) < n:
        cells.sort(key=lambda c: -c[2] * c[3]); x, y, a, b = cells.pop(0)
        if a > b * r.uniform(.7, 1.4): k = int(a * r.uniform(.3, .7)); cells += [(x, y, k, b), (x + k, y, a - k, b)]
        else: k = int(b * r.uniform(.3, .7)); cells += [(x, y, a, k), (x, y + k, a, b - k)]
    for x, y, a, b in cells:
        im[y:y + b, x:x + a] *= r.uniform(.82, 1.14); cv2.rectangle(im, (x, y), (x + a - 1, y + b - 1), [c * .42 for c in tone], 2); cv2.line(im, (x + 3, y + 3), (x + a - 4, y + 3), [min(1, c * 1.7) for c in tone], 1); cv2.line(im, (x + 3, y + 3), (x + 3, y + b - 4), [min(1, c * 1.45) for c in tone], 1)
        if r.random() < .4 and a > 50 and b > 40:  # a vent or a hatch
            u, v, p, q = x + int(a * .25), y + int(b * .3), int(a * .5), int(b * .36); cv2.rectangle(im, (u, v), (u + p, v + q), [c * .5 for c in tone], -1)
            for k in range(v + 4, v + q - 2, 7): cv2.line(im, (u + 4, k), (u + p - 4, k), [c * 1.15 for c in tone], 2)
        for _ in range(int(r.integers(0, 3))): cv2.circle(im, (x + int(r.uniform(.1, .9) * a), y + int(r.uniform(.1, .9) * b)), 2, [c * .4 for c in tone], -1)
        if r.random() < .28: k = (x + int(a * r.uniform(.15, .8)), y + int(b * r.uniform(.15, .85))); cv2.rectangle(im, k, (k[0] + 9, k[1] + 3), (1.0, .97, .86), -1)
        if r.random() < .12: k = (x + int(a * .7), y + int(b * .7)); cv2.rectangle(im, k, (k[0] + 14, k[1] + 4), (.8, .16, .1), -1)
    return im
S[0:512, 0:512] = plates(512, 512, (.235, .255, .285), 5, 34); S[0:512, 512:1024] = plates(512, 512, (.56, .58, .6), 8, 28)
# a row of windows
W = plates(128, 512, (.2, .22, .25), 12, 9); 
for r_, y in enumerate((30, 78)):
    for x in range(14, 500, 24):
        if rng.random() < .82: c = np.array([1, .93, .74]) * rng.uniform(.75, 1.05); cv2.rectangle(W, (x, y), (x + 13, y + 17), c.tolist(), -1); cv2.rectangle(W, (x - 1, y - 1), (x + 14, y + 18), (.09, .1, .12), 1)
S[512:640, 0:512] = W
H = np.ones((128, 256, 3)) * np.array([.92, .66, .1]); yy, xx = np.mgrid[0:128, 0:256]; H[((xx + yy) // 26) % 2 == 0] = [.1, .1, .11]; H *= (.82 + .3 * fbm(128, 256, 5, 4, 3))[..., None]; S[640:768, 0:256] = H
G = np.ones((128, 256, 3)) * .11; 
for x in range(0, 256, 16): G[:, x:x + 8] = np.array([.36, .38, .41]) * (.8 + .2 * rng.random())
S[640:768, 256:512] = G
yy, xx = np.mgrid[0:256, 0:256]; d = np.hypot(xx - 127.5, yy - 127.5) / 127.5; e = np.clip(1 - d, 0, 1); F = np.stack([np.clip(.35 + 2.6 * e ** .7, 0, 1), np.clip(-.02 + 1.55 * e ** 1.15, 0, 1), np.clip(-.12 + 1.35 * e ** 2, 0, 1)], -1); F *= np.where((np.abs(((np.arctan2(yy - 127.5, xx - 127.5) / np.pi * 4) % 1) - .5) < .06) & (d > .35), .55, 1)[..., None]; S[768:1024, 0:256] = F
Fl = np.ones((256, 256, 3)) * np.array([.2, .215, .235]); 
for k in range(0, 256, 32): cv2.line(Fl, (k, 0), (k, 255), (.1, .108, .12), 3); cv2.line(Fl, (0, k), (255, k), (.1, .108, .12), 3); cv2.line(Fl, (k + 3, 0), (k + 3, 255), (.3, .32, .345), 1)
Fl *= (.8 + .4 * fbm(256, 256, 5, 4, 9))[..., None]; S[768:1024, 256:512] = Fl
L = Image.open('src/dz/art/logo.webp').convert('RGBA').resize((500, 301), Image.LANCZOS); P = plates(310, 512, (.27, .29, .32), 21, 6); a = np.asarray(L).astype(float) / 255; P[4:305, 6:506] = P[4:305, 6:506] * (1 - a[..., 3:]) + a[..., :3] * a[..., 3:]; S[512:822, 512:1024] = P
I = plates(202, 512, (.3, .325, .36), 33, 12); I[8:18] = [.12, .13, .15]; I[11:15, ::1] = [.85, .93, 1.]
for y in (150, 163, 176): cv2.line(I, (0, y), (511, y), (.45, .47, .5), 7); cv2.line(I, (0, y + 3), (511, y + 3), (.15, .16, .18), 2)
for x in range(60, 512, 128): cv2.rectangle(I, (x, 60), (x + 34, 104), (.08, .09, .1), -1); cv2.rectangle(I, (x + 4, 64), (x + 30, 84), (.15, .55, .6), -1); cv2.rectangle(I, (x + 6, 92), (x + 12, 98), (.9, .25, .15), -1); cv2.rectangle(I, (x + 18, 92), (x + 24, 98), (.3, .85, .4), -1)
S[822:1024, 512:1024] = I
Image.fromarray((np.clip(S, 0, 1) ** .92 * 255).astype(np.uint8)).save('dzpack/ship.webp', quality=78, method=6)
# the Earth, wrapped round: clear colours, large clouds
h, w = 1024, 2048; lat = (np.arange(h) / h - .5)[:, None] * np.pi; land = fbm(h, w, 5, 7, 71); fine = fbm(h, w, 24, 5, 72); hi = fbm(h, w, 9, 5, 73); m = 1 / (1 + np.exp(-(land + (fine - .5) * .16 - .535) * 60)); shore = np.exp(-((land + (fine - .5) * .16 - .505) / .03) ** 2)
sea = np.array([.03, .16, .38]) + shore[..., None] * np.array([.05, .3, .28]); ld = np.array([.18, .4, .14]) * (1 - hi[..., None]) * 1.5 + np.array([.62, .5, .27]) * np.clip((hi[..., None] - .5) * 4, 0, 1) * .8; E = sea * (1 - m[..., None]) + ld * m[..., None]; ice = np.clip((np.abs(lat) - 1.36) * 8, 0, 1)[..., None]; E = E * (1 - ice) + ice * .95
q = fbm(h, w, 6, 6, 74); sw = cv2.remap(fbm(h, w, 8, 6, 75).astype(np.float32), ((np.arange(w)[None] + 70 * (q - .5)) % w).astype(np.float32).repeat(1, 0) if False else ((np.tile(np.arange(w), (h, 1)) + 240 * (q - .5)) % (w - 1)).astype(np.float32), np.clip(np.tile(np.arange(h)[:, None], (1, w)) + 90 * (fine - .5), 0, h - 1).astype(np.float32), cv2.INTER_LINEAR); c = np.clip((sw - .5) * 5.2, 0, 1) ** 1.2; E = E * (1 - c[..., None] * .92) + c[..., None] * .92
b = 40; k = np.linspace(0, 1, b)[None, :, None]; E[:, :b] = E[:, :b] * k + E[:, -1:, :] * (1 - k)  # no seam
Image.fromarray((np.clip(E, 0, 1) * 255).astype(np.uint8)).save('dzpack/earth.webp', quality=72, method=6)
# four clouds on one sheet, light from above
C = np.zeros((512, 512, 4)); 
for i in range(4):
    n = 256; yy, xx = np.mgrid[0:n, 0:n] / n * 2 - 1; r = np.random.default_rng(90 + i); f = np.zeros((n, n)); 
    for _ in range(15): x, y, s = r.uniform(-.5, .5), r.uniform(-.12, .3), r.uniform(.13, .3); y -= .3 * (1 - (x / .5) ** 2) * r.random(); f = np.maximum(f, np.clip(1.25 - np.hypot((xx - x), (yy - y) * 1.15) / s, 0, 1))
    t = fbm(n, n, 5, 5, 200 + i, False); al = np.clip((cv2.GaussianBlur(f, (0, 0), 5) + (t - .5) * .9 - .22) * 1.9, 0, 1); al *= np.clip((1 - np.maximum(np.abs(xx), np.abs(yy))) * 5, 0, 1); al = cv2.GaussianBlur(al, (0, 0), 1.2)
    up = cv2.GaussianBlur(al, (0, 0), 14); li = np.clip(.8 + (al - np.roll(up, 16, 0)) * .55 + (t - .5) * .25 - yy * .12, .6, 1); col = np.stack([li * .99 + (1 - li) * .5, li + (1 - li) * .62, li * 1. + (1 - li) * .85], -1); C[(i // 2) * n:(i // 2 + 1) * n, (i % 2) * n:(i % 2 + 1) * n] = np.dstack([np.clip(col, 0, 1), al])
Image.fromarray((C * 255).astype(np.uint8), 'RGBA').save('dzpack/clouds.webp', quality=76, alpha_quality=80, method=6)
