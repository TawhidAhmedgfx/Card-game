"""Leaves, grass and soil for the grounds of Call Off Bera: after look.py, before pack.py. Leaves: ambientCG LeafSet005, 023, 024 (CC0), put together to branches here; banana leaf and palm frond are drawn."""
import cv2, numpy as np, math
T = '/home/claude/cob/tex/'; L = '/home/claude/cob/leaf/'; O = '/home/claude/cob/pic/'; R = np.random.default_rng(5); S = 1024
def leaves(n):
    c = cv2.imread(f'{L}{n}_1K-JPG_Color.jpg').astype(np.float32) / 255; a = cv2.imread(f'{L}{n}_1K-JPG_Opacity.jpg', 0); k, lab, st, _ = cv2.connectedComponentsWithStats((a > 100).astype(np.uint8)); r = []
    for i in range(1, k):
        x, y, w, h, s = st[i]
        if s > 4000: q = np.dstack([c[y:y + h, x:x + w], (lab[y:y + h, x:x + w] == i) * (a[y:y + h, x:x + w] / 255.)]).astype(np.float32); r.append(q if h >= w else cv2.rotate(q, cv2.ROTATE_90_COUNTERCLOCKWISE))
    return r
def put(C, q, x, y, ang, size, light):  # foot of the leaf at x y
    h, w = q.shape[:2]; k = size / h; M = np.array([[k, 0, -w / 2 * k], [0, k, -h * k]]); c, s = math.cos(ang), math.sin(ang); M = np.array([[c, -s], [s, c]]) @ M; M[:, 2] += (x, y); p = cv2.warpAffine(q, M, (S, S), flags=cv2.INTER_AREA); a = p[..., 3:]; C[..., :3] = C[..., :3] * (1 - a) + p[..., :3] * light * a; C[..., 3:] = np.maximum(C[..., 3:], a)
def branch(sets, n, lo, hi, col):  # a round bunch, dark inside, light outside
    C = np.zeros((S, S, 4), np.float32)
    for i in range(n): u = i / n; r = (1 - u) * 330 * R.uniform(.55, 1.05); t = R.uniform(0, 2 * math.pi); put(C, sets[R.integers(len(sets))], S / 2 + math.cos(t) * r, S / 2 + math.sin(t) * r, t + math.pi / 2 + R.normal(0, .5), R.uniform(lo, hi), (.42 + .62 * u) * R.uniform(.85, 1.15) * np.array(col, np.float32))
    return C
def banana():
    C = np.zeros((S, S, 4), np.float32); yy, xx = np.mgrid[0:S, 0:S]; v = 1 - yy / S; w = .40 * np.sin(np.clip(v, .02, .99) ** .72 * math.pi) ** .55; u = (xx / S - .5) / (w + 1e-6); a = (np.abs(u) < 1) & (v > .02)
    for _ in range(26): s, y0 = R.choice([-1, 1]), R.uniform(.12, .9); d = v - (y0 + np.abs(u) * .09); a &= ~((np.sign(u) == s) & (np.abs(u) > R.uniform(.25, .75)) & (np.abs(d) < .0035 + .006 * np.abs(u)))
    vein = .5 + .5 * np.sin((v - np.abs(u) * .09) * 420); g = .78 + .16 * vein + .22 * np.abs(u) * 0; g = np.where(np.abs(u) < .035, 1.5, g); g *= np.where(u > 0, 1.05, .9); col = np.array([.10, .40, .26]); C[..., :3] = g[..., None] * col; e = np.clip((np.abs(u) - .9) * 8, 0, .8)[..., None]; C[..., :3] = C[..., :3] * (1 - e) + np.array([.12, .33, .42]) * e; C[..., 3] = a; return C
def frond():
    C = np.zeros((S, S, 4), np.float32); im = np.zeros((S, S, 4), np.float32)
    for i in range(64):
        v = i / 64; y = S * (.99 - v * .93)
        for s in (-1, 1): l = S * .46 * math.sin(min(1, .25 + v * 1.1) * math.pi * .5) * (1 - max(0, v - .55) * 1.5); tip = (S / 2 + s * l, y - l * .42 + R.uniform(-12, 12)); g = R.uniform(.75, 1.15); col = (.09 * g, .36 * g, .24 * g, 1); m = ((S / 2 + tip[0]) / 2, (y + tip[1]) / 2 - 14); cv2.fillPoly(im, [np.array([(S / 2, y - 7), (m[0], m[1] - 8), tip, (m[0], m[1] + 8), (S / 2, y + 7)], np.int32)], col, cv2.LINE_AA)
    cv2.line(im, (S // 2, S - 4), (S // 2, int(S * .07)), (.16, .42, .42, 1), 9, cv2.LINE_AA); return im
mango = leaves('LeafSet005') + leaves('LeafSet024'); pumpkin = leaves('LeafSet023')
A = [branch(mango, 210, 170, 260, (.72, .80, .62)), banana(), frond(), branch(pumpkin, 90, 220, 330, (.75, .72, .62))]
def solid_edges(c):  # no dark rim: the colour goes on under the hole
    m = (c[..., 3] > .5).astype(np.float32)[..., None]; b = cv2.blur(c[..., :3] * m, (41, 41)) / (cv2.blur(m, (41, 41))[..., None] + 1e-3); mean = (c[..., :3] * m).sum((0, 1)) / m.sum(); b = np.where(cv2.blur(m, (41, 41))[..., None] > .01, b, mean); return np.dstack([c[..., :3] * m + b * (1 - m), c[..., 3]])
low = np.hstack([cv2.resize(solid_edges(c), (512, 512), interpolation=cv2.INTER_AREA) for c in A]); g = cv2.imread(O + 'grill.png', -1); g = g[:512].astype(np.float32); cv2.imwrite(O + 'grill.png', np.vstack([g, np.clip(low, 0, 1) * 255]).astype(np.uint8))
# ---- ground ----
def fbm(seed, base=4, oct=6, n=1024):
    r = np.random.default_rng(seed); o = np.zeros((n, n), np.float32); a = 1; s = 0
    for k in range(oct): m = base * 2 ** k; q = np.pad(r.random((m, m), np.float32), 2, mode='wrap'); u = cv2.resize(q, None, fx=n / m, fy=n / m, interpolation=cv2.INTER_CUBIC); q = 2 * n // m; o += a * u[q:q + n, q:q + n]; s += a; a *= .55
    return o / s
rd = lambda n: cv2.imread(T + n).astype(np.float32) / 255; wr = lambda n, a: cv2.imwrite(O + n + '.png', (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)); lum = lambda a: a.mean(2, keepdims=True)
gr, sand, mud = rd('leafy_grass.d.jpg'), rd('grass_path_3.d.jpg'), rd('brown_mud_dry.d.jpg'); l = lum(gr); l = l / l.mean(); green = l ** 1.25 * np.array([.11, .36, .25]) * (1 + (fbm(31, 5, 5)[..., None] - .5) * .5); soil = (sand / sand.mean((0, 1)) * .65 + mud / mud.mean((0, 1)) * .35) * np.array([.27, .37, .46]); f = fbm(33, 4, 7)[..., None]; m = np.clip((f - np.quantile(f, .74)) * 14, 0, .9)
wr('grass', green * (1 - m) + soil * .95 * m); wr('soil', soil * (1 + (fbm(35, 3, 4)[..., None] - .5) * .3)); wr('bark', rd('bark_brown_02.d.jpg') * 1.1)
for k, n in (('grass', 'leafy_grass'), ('soil', 'grass_path_3'), ('bark', 'bark_brown_02')): wr(k + '_n', rd(n + '.n.jpg')); wr(k + '_r', np.repeat(rd(n + '.a.jpg')[..., 1:2], 3, 2))
# straw: thousands of stalks that hang down, each a little askew; drawn nine times so that the picture closes
n = 1024; im = np.full((n, n, 3), (.10, .20, .28), np.float32); hh = np.zeros((n, n), np.float32)
for i in range(5200):
    x, y, l, a = R.uniform(0, n), R.uniform(0, n), R.uniform(90, 260), R.normal(0, .16); g = R.uniform(.45, 1) * (.55 + .45 * i / 5200); c = tuple(float(v) for v in np.array([.24, .50, .66]) * g * R.uniform(.92, 1.08, 3)); w = int(R.integers(2, 5))
    for ox in (-n, 0, n):
        for oy in (-n, 0, n):
            p, q = (int(x + ox), int(y + oy)), (int(x + ox + math.sin(a) * l), int(y + oy + math.cos(a) * l))
            if max(p[0], q[0]) > -5 and min(p[0], q[0]) < n + 5 and max(p[1], q[1]) > -5 and min(p[1], q[1]) < n + 5: cv2.line(im, p, q, c, w, cv2.LINE_AA); cv2.line(hh, p, q, float(g), w, cv2.LINE_AA)
wr('straw', im); gx, gy = cv2.Sobel(cv2.GaussianBlur(hh, (0, 0), 1), cv2.CV_32F, 1, 0), cv2.Sobel(cv2.GaussianBlur(hh, (0, 0), 1), cv2.CV_32F, 0, 1); N = np.dstack([np.ones_like(gx) * 2, gy, -gx]); N /= np.linalg.norm(N, axis=2, keepdims=True); wr('straw_n', N * .5 + .5); wr('straw_r', np.full((n, n, 3), .9, np.float32))
