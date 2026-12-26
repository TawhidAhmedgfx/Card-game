"""The pictures of the people since 3.9: the same faces and clothes, but as if painted. Fine noise of the photos goes, large folds stay, colours get clearer.
people9.py <unpacked pictures> <out>   Makes PNG and packs them as <out>/<name>.ktx2, 512 points."""
import sys, os, glob, subprocess, cv2, numpy as np
A, OUT = sys.argv[1], sys.argv[2]; KTX = os.environ.get('KTX', '/home/claude/dz/ktx/bin/ktx'); os.makedirs(OUT, exist_ok=True); ONLY = sys.argv[3].split(',') if len(sys.argv) > 3 else None
def hsv(im, sat, lo, hi, gamma):
    f = im.astype(np.float32) / 255; g = f @ np.float32([.114, .587, .299]); g3 = g[..., None]; k = np.clip(g, 1e-3, 1) ** gamma * (hi - lo) + lo; f = g3 + (f - g3) * sat; return np.clip(f * (k / np.clip(g, 1e-3, 1))[..., None], 0, 1) * 255
def painted(im, sr, n):
    for _ in range(n): im = cv2.bilateralFilter(im, 9, sr, 5)
    return im
def camo(im, mask):
    s = cv2.medianBlur(im, 19); p = s.reshape(-1, 3).astype(np.float32); sel = p[(mask.reshape(-1)) & (p.sum(1) > 60)]; _, _, c = cv2.kmeans(sel[::37], 4, None, (3, 20, 1.), 3, cv2.KMEANS_PP_CENTERS); d = ((p[:, None] - c[None]) ** 2).sum(2).argmin(1); c = c + (c - c.mean(0)) * .35; q = c[d].reshape(im.shape); shade = cv2.GaussianBlur(im.astype(np.float32).mean(2), (0, 0), 9) / (cv2.GaussianBlur(im.astype(np.float32).mean(2), (0, 0), 60) + 8); q = cv2.GaussianBlur(q.astype(np.float32), (0, 0), 1.6) * np.clip(.35 + .7 * shade, .75, 1.2)[..., None]; return np.clip(q, 0, 255).astype(np.uint8)
for f in sorted(glob.glob(f'{A}/*.c.png')):
    n = os.path.basename(f)[:-6]; 
    if ONLY and n not in ONLY: continue
    src = cv2.imread(f, -1); im, al = src[:, :, :3], src[:, :, 3] if src.shape[2] > 3 else np.full(src.shape[:2], 255, np.uint8); lum = im.astype(np.float32).mean(2); hs = cv2.cvtColor(im, cv2.COLOR_BGR2HSV); skin = ((hs[:, :, 0] < 22) | (hs[:, :, 0] > 172)) & (hs[:, :, 1] > 45) & (hs[:, :, 1] < 190) & (hs[:, :, 2] > 105)
    skin = cv2.GaussianBlur(cv2.morphologyEx(skin.astype(np.uint8) * 255, cv2.MORPH_OPEN, np.ones((9, 9), np.uint8)), (0, 0), 3).astype(np.float32)[..., None] / 255
    if n[0] == 'b':
        cloth = camo(im, skin[..., 0] < .3) if 'camo' in n else painted(im, 34, 5); cloth = hsv(cloth, 1.0, .03, .82, .86) * np.float32([1.1, .97, .93]) if 'camo' in n else hsv(cloth, 1.45, .05, .98, .74); body = hsv(painted(im, 22, 3), 1.12, .02, 1.02, .82); o = cloth * (1 - skin) + body * skin
    elif n[0] == 'h': o = hsv(painted(im, 24, 4), 1.16, .02, 1.02, .80)
    else: o = hsv(painted(im, 30, 4), 1.2, .02, 1., .80)
    o = o.clip(0, 255).astype(np.uint8); o[lum < 3] = im[lum < 3]; o = cv2.resize(np.dstack([o, al]), (512, 512), interpolation=cv2.INTER_AREA); cv2.imwrite(f'{OUT}/{n}.png', o); subprocess.run([KTX, 'create', '--format', 'R8G8B8A8_SRGB', '--assign-oetf', 'srgb', '--generate-mipmap', '--encode', 'basis-lz', '--clevel', '2', '--qlevel', '150', f'{OUT}/{n}.png', f'{OUT}/{n}.c.ktx2'], check=True)
fs = sorted(glob.glob(f'{OUT}/*.png')); t = [cv2.resize(cv2.imread(f, -1)[:, :, :3], (220, 220), interpolation=cv2.INTER_AREA) for f in fs if 'sheet' not in f]; t += [t[0] * 0] * (-len(t) % 9); cv2.imwrite(f'{OUT}/sheet.jpg', np.vstack([np.hstack(t[k:k + 9]) for k in range(0, len(t), 9)])); print(len(fs), sum(os.path.getsize(f) for f in glob.glob(f'{OUT}/*.ktx2')) // 1024, 'KB')
