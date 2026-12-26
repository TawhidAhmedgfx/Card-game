# The logo Tawhid gave for Dead Zone (3.7) in the sizes the game needs. python3 tools/dz/logo.py <logo.png>
# art/logo.webp: the logo. art/logo-line.webp: its glowing outline for the opening. src/dz/logo-way.ts: the way the sparks run, from the point of the sword up both sides. icon.png for Windows comes from it too.
import sys, numpy as np, cv2
from PIL import Image, ImageFilter
src = Image.open(sys.argv[1]).convert('RGBA'); a = np.asarray(src)[..., 3]; ys, xs = np.where(a > 40); pad = 14; box = (xs.min() - pad, ys.min() - pad, xs.max() + pad, ys.max() + pad); L = src.crop(box); W, H = L.size
S = L.resize((1000, round(1000 * H / W)), Image.LANCZOS); S.save('src/dz/art/logo.webp', quality=84, alpha_quality=88, method=6); w, h = S.size
A = np.asarray(S)[..., 3]; solid = (cv2.GaussianBlur(A, (0, 0), 1.2) > 150).astype(np.uint8); solid = cv2.morphologyEx(solid, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)); n, lab, st, _ = cv2.connectedComponentsWithStats(solid); solid = np.isin(lab, [i for i in range(1, n) if st[i, 4] > 900]).astype(np.uint8)
edge = np.zeros((h, w), np.uint8); cs, _ = cv2.findContours(solid, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE); cv2.drawContours(edge, [c for c in cs if len(c) > 60], -1, 255, 2, cv2.LINE_AA)
G = cv2.GaussianBlur(cv2.cvtColor(np.asarray(S)[..., :3], cv2.COLOR_RGB2GRAY), (0, 0), 2.2); inner = cv2.Canny(G, 26, 70); inner[:int(h * .4)] = 0; inner[int(h * .7):] = 0; inner[solid == 0] = 0; n2, l2, s2, _ = cv2.connectedComponentsWithStats(inner, connectivity=8); inner = np.isin(l2, [i for i in range(1, n2) if s2[i, 4] > 55]).astype(np.uint8) * 255
e = np.maximum(edge.astype(float) / 255, cv2.GaussianBlur(inner, (0, 0), .8).astype(float) / 255 * .75); g1 = cv2.GaussianBlur(e, (0, 0), 3) * 2.2; g2 = cv2.GaussianBlur(e, (0, 0), 11) * 2.6; al = np.clip(e + g1 * .6 + g2 * .35, 0, 1); rgb = np.stack([np.ones_like(e), np.clip(.42 + e * .55 + g1 * .12, 0, 1), np.clip(.1 + e * .72, 0, 1)], -1); Image.fromarray(np.dstack([rgb * 255, al * 255]).round().astype(np.uint8), 'RGBA').resize((w * 6 // 10, h * 6 // 10), Image.LANCZOS).save('src/dz/art/logo-line.webp', quality=70, alpha_quality=80, method=6)
big = max((c for c in cv2.findContours(cv2.morphologyEx(solid, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8)), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0]), key=len)[:, 0, :]; lo = big[:, 1].argmax(); big = np.roll(big, -lo, 0); top = big[:, 1].argmin()
def way(p, n=44):
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; q = np.linspace(0, d[-1], n); return [[round(float(np.interp(x, d, p[:, 0])) / w, 4), round(float(np.interp(x, d, p[:, 1])) / h, 4)] for x in q]
one, two = big[:top + 1], np.vstack([big[:1], big[top:][::-1]])
if one[len(one) // 2, 0] > w / 2: one, two = two, one
open('src/dz/logo-way.ts', 'w').write(f'// made by tools/dz/logo.py: the outline of the logo from the point of the sword to its handle, left and right, as shares of width and height\nexport const RATIO = {w / h:.4f}, WAY: [number, number][][] = [{way(one)}, {way(two)}];\n')
print(S.size)
