"""Pictures of সুন্দর বন জঙ্গল: soil, bark and leaves. Run in the working folder (tex/, leaf/ there), writes out/. Soil and bark: Poly Haven (CC0). Leaves: ambientCG LeafSet005, 023, 024 (CC0), put together to branches here; the golpata frond and the grass are drawn."""
import cv2, numpy as np, math, os
os.makedirs('out', exist_ok=True); R = np.random.default_rng(7); S = 768
def leaves(n):
    c = cv2.imread(f'leaf/{n}/{n}_1K-JPG_Color.jpg').astype(np.float32) / 255; a = cv2.imread(f'leaf/{n}/{n}_1K-JPG_Opacity.jpg', 0); k, lab, st, _ = cv2.connectedComponentsWithStats((a > 100).astype(np.uint8)); r = []
    for i in range(1, k):
        x, y, w, h, s = st[i]
        if s > 4000: q = np.dstack([c[y:y+h, x:x+w], (lab[y:y+h, x:x+w] == i) * (a[y:y+h, x:x+w] / 255.)]).astype(np.float32); r.append(q if h >= w else cv2.rotate(q, cv2.ROTATE_90_COUNTERCLOCKWISE))
    return r
def put(C, q, x, y, ang, size, light):
    h, w = q.shape[:2]; k = size / h; M = np.array([[k, 0, -w / 2 * k], [0, k, -h * k]]); c, s = math.cos(ang), math.sin(ang); M = np.array([[c, -s], [s, c]]) @ M; M[:, 2] += (x, y); p = cv2.warpAffine(q, M, (S, S), flags=cv2.INTER_AREA); a = p[..., 3:]; C[..., :3] = C[..., :3] * (1 - a) + p[..., :3] * light * a; C[..., 3:] = np.maximum(C[..., 3:], a)
def twig(C, p, q, w, col=(.10, .16, .2)): cv2.line(C, tuple(map(int, p)), tuple(map(int, q)), (*col, 1.), max(1, int(w)), cv2.LINE_AA)
def branch(sets, n, lo, hi, col, arms=7):
    """twigs that go out from the middle, leaves along them, dark inside and light outside"""
    C = np.zeros((S, S, 4), np.float32); items = []
    for a in range(arms):
        t = a / arms * 2 * math.pi + R.uniform(-.3, .3); L = S * R.uniform(.28, .4); e = (S / 2 + math.cos(t) * L, S / 2 + math.sin(t) * L); twig(C, (S / 2, S / 2), e, 5)
        for i in range(n // arms): u = (i + R.uniform(0, 1)) / (n // arms); side = 1 if i % 2 else -1; items.append((u, S / 2 + math.cos(t) * L * u, S / 2 + math.sin(t) * L * u, t + math.pi / 2 + side * R.uniform(.35, 1.1)))
    for u, x, y, g in sorted(items, key=lambda q: q[0] + R.uniform(-.25, .25)): put(C, sets[R.integers(len(sets))], x, y, g, R.uniform(lo, hi), (.38 + .66 * u) * R.uniform(.8, 1.15) * np.array(col, np.float32))
    return C
def frond():  # golpata: a long rib with narrow leaves on both sides, foot at the bottom
    C = np.zeros((S, S, 4), np.float32)
    for i in range(64):
        u = i / 63; y = S * (.96 - .9 * u); L = S * .47 * math.sin(math.pi * (.12 + .84 * u)) ** .6
        for s in (-1, 1):
            a = -math.pi / 2 + s * (1.15 - .75 * u) + R.normal(0, .05); l = L * R.uniform(.85, 1.05); x1, y1 = S / 2 + math.cos(a) * l, y + math.sin(a) * l * .8 + l * .12; nx, ny = -(y1 - y), x1 - S / 2; k = S * .0105 / math.hypot(nx, ny); g = np.array([.13, .36, .24]) * R.uniform(.7, 1.25) * (.75 + .4 * u)
            if R.random() < .05: g = np.array([.16, .33, .42])
            m = ((S / 2 + x1) / 2, (y + y1) / 2 - 6); cv2.fillPoly(C, [np.array([(S / 2, y), (m[0] + nx * k, m[1] + ny * k), (x1, y1), (m[0] - nx * k, m[1] - ny * k)], np.int32)], (*map(float, g), 1.), cv2.LINE_AA); cv2.line(C, (int(S / 2), int(y)), (int(x1), int(y1)), (*map(float, g * 1.35), 1.), 1, cv2.LINE_AA)
    twig(C, (S / 2, S * .99), (S / 2, S * .07), 7, (.18, .42, .36)); return C
def grass(n, h, col):
    C = np.zeros((S, S, 4), np.float32)
    for i in range(n):
        x = S * R.uniform(.12, .88); H = S * R.uniform(.45, 1) * h; lean = (x / S - .5) * S * .5 + R.normal(0, S * .07); w = S * R.uniform(.008, .016); g = np.array(col) * R.uniform(.6, 1.3) * (1 if R.random() > .1 else np.array([1.1, 1.3, 2.2])); P = [(x + lean * t * t, S - H * t, w * (1 - t) ** .7) for t in np.linspace(0, 1, 9)]
        for (a, b, c), (d, e, f), t in zip(P, P[1:], np.linspace(.35, 1.1, 8)): cv2.fillPoly(C, [np.array([(a - c, b), (a + c, b), (d + f, e), (d - f, e)], np.int32)], (*map(float, g * t), 1.), cv2.LINE_AA)
    return C
def bleed(C):  # the colour of the edge goes on under what one sees through, otherwise small sizes get a dark rim
    a = C[..., 3:]; c = C[..., :3] * (a > .5); w = (a > .5).astype(np.float32)
    for k in (5, 15, 45, 135): b, v = cv2.blur(c, (k, k)), cv2.blur(w, (k, k))[..., None]; f = (w < .5) & (v > 1e-4); c = np.where(f, b / np.maximum(v, 1e-4), c); w = np.where(f, 1, w).astype(np.float32)
    return np.dstack([np.clip(np.where(a > .5, C[..., :3], c), 0, 1), np.clip(a, 0, 1)])
if __name__ == '__main__':
    A, B, H = leaves('LeafSet024'), leaves('LeafSet005'), leaves('LeafSet023')
    cells = [branch(A, 120, 90, 130, (.62, .66, .55)), branch(B, 84, 120, 190, (.75, .80, .78), 6), branch(H, 90, 90, 135, (.55, .62, .5)), branch(A, 190, 60, 90, (.7, .72, .5), 9), frond(), grass(95, .95, (.13, .36, .27)), grass(60, .6, (.16, .42, .30)), branch(H + B, 70, 110, 170, (.6, .66, .6), 5)]
    # a free rim round each, so that small sizes do not mix neighbours
    cells = [cv2.copyMakeBorder(cv2.resize(bleed(c), (488, 488), interpolation=cv2.INTER_AREA), 12, 12, 12, 12, cv2.BORDER_REPLICATE) for c in cells]; rim = np.zeros((512, 512), np.float32); rim[12:500, 12:500] = 1
    for c in cells: c[..., 3] *= rim
    at = np.vstack([np.hstack(cells[:4]), np.hstack(cells[4:])]); cv2.imwrite('out/leaf.webp', (at * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 88])
    def grade(im, k, sat=1., gam=1.): g = im.mean(2, keepdims=True); return np.clip((np.clip(g + (im - g) * sat, 0, 1)) ** gam * k, 0, 1)
    for i, (n, k, sat, gam) in enumerate([('forest_leaves_03', 1.25, .95, .95), ('brown_mud_leaves_01', .8, .95, 1.1), ('brown_mud_03', .85, 1.15, 1.), ('mud_forest', 1.3, .85, .9)]):
        c = grade(cv2.imread(f'tex/{n}_col.jpg').astype(np.float32) / 255, k, sat, gam); cv2.imwrite(f'out/soil{i}.webp', (cv2.resize(c, (1024, 1024)) * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 78]); N = cv2.imread(f'tex/{n}_nor.jpg'); r = cv2.imread(f'tex/{n}_rough.jpg', 0); N[..., 0] = r; cv2.imwrite(f'out/soiln{i}.webp', cv2.resize(N, (512, 512), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 82])
    for o, n, k in (('bark0', 'tree_bark_03', .72), ('bark1', 'bark_willow_02', .62), ('bark2', 'palm_tree_bark', .6)): c = cv2.imread(f'tex/{n}_col.jpg').astype(np.float32) * k; cv2.imwrite(f'out/{o}.webp', cv2.resize(np.clip(c, 0, 255).astype(np.uint8), (512, 512), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 80]); cv2.imwrite(f'out/{o}n.webp', cv2.resize(cv2.imread(f'tex/{n}_nor.jpg'), (512, 512), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 82])
