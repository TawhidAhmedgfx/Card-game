"""The painted surfaces of the town since 3.9: 50 layers in the order of shared/dz/layers.json, all drawn by this script, no photos. Large clean shapes, light from above painted in, soft and few details.
python3 tools/dz/paint.py <folder for the pictures> [2 for the large ones of Ultra]   then tools/dz/paint.sh packs them. Every picture repeats without a seam."""
import sys, os, json, cv2, numpy as np
Z = int(sys.argv[2]) if len(sys.argv) > 2 else 1; S = 512 * Z; OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/paint'; os.makedirs(OUT, exist_ok=True); Y, X = np.mgrid[0:S, 0:S].astype(np.float32) / S; R = np.random.default_rng(7)
hexc = lambda h: np.float32([int(h[i:i + 2], 16) for i in (0, 2, 4)])
def soft(cells, seed, octaves=2):
    """soft noise without a seam, about -1..1"""
    r = np.random.default_rng(seed); o = np.zeros((S, S), np.float32); a = 1.
    for k in range(octaves):
        n = cells * 2 ** k; g = r.standard_normal((n, n)).astype(np.float32); g = np.pad(g, ((2, 2), (2, 2)), 'wrap'); q = S // n; b = cv2.resize(g, ((n + 4) * q, (n + 4) * q), interpolation=cv2.INTER_CUBIC)[2 * q:2 * q + S, 2 * q:2 * q + S]; o += b * a; a *= .5
    return o / 1.6
def flat(c): return np.ones((S, S, 3), np.float32) * hexc(c)
def light(img, k): return img * (1 + k)[..., None]
def mix(a, b, k): k = np.clip(k, 0, 1)[..., None]; return a * (1 - k) + b * k
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def wall(c, seed, big=.05, small=.018, grad=.03):
    """painted plaster: nearly one colour, large soft clouds, a few brush strokes"""
    g = np.pad(np.random.default_rng(seed).standard_normal((32, 8)).astype(np.float32), ((2, 2), (2, 2)), 'wrap'); br = cv2.resize(g, (12 * 64 * Z, 36 * 16 * Z), interpolation=cv2.INTER_CUBIC)[32 * Z:32 * Z + S, 128 * Z:128 * Z + S]  # the strokes of a wide brush
    return light(flat(c), soft(3, seed) * big + soft(16, seed + 1) * small + br * .012)
def bricks(rows, cols, cs, mortar, seed, gap=.06, round_=.18, var=.09):
    """clean bricks: rounded, a light upper edge, a dark lower one"""
    r = np.random.default_rng(seed); img = flat(mortar); img = light(img, soft(8, seed) * .05); h = S / rows; w = S / cols; big = 4; can = cv2.resize(img, (S * big, S * big), interpolation=cv2.INTER_LINEAR)
    H, W = h * big, w * big; g = gap * H
    for j in range(rows):
        for i in range(-1, cols + 1):
            k = (j * 31 + (i % cols) * 17) % 97; rr = np.random.default_rng(seed * 1000 + k + (i % cols) * 100 + j * 10000); c = cs[rr.integers(len(cs))]; c = hexc(c) * (1 + rr.uniform(-var, var)); x0 = i * W + (W / 2 if j % 2 else 0) + g / 2; y0 = j * H + g / 2; x1 = x0 + W - g; y1 = y0 + H - g; q = round_ * H
            def rect(a, b, c_, d, col): 
                a, b, c_, d, q_ = [int(v) for v in (a, b, c_, d, q)]; cv2.rectangle(can, (a + q_, b), (c_ - q_, d), col, -1, cv2.LINE_AA); cv2.rectangle(can, (a, b + q_), (c_, d - q_), col, -1, cv2.LINE_AA); [cv2.circle(can, p, q_, col, -1, cv2.LINE_AA) for p in ((a + q_, b + q_), (c_ - q_, b + q_), (a + q_, d - q_), (c_ - q_, d - q_))]
            t = H * .07; rect(x0, y0, x1, y1, [float(v) for v in c * .74]); rect(x0, y0, x1, y1 - t, [float(v) for v in np.minimum(255, c * 1.2)]); rect(x0, y0 + t, x1, y1 - t, [float(v) for v in c])
    return light(cv2.resize(can, (S, S), interpolation=cv2.INTER_AREA), soft(4, seed + 5) * .04)
def boards(n, cs, seed, across=False, gap=.05, grain=.05, nails=False):
    """boards standing upright (across: lying): a light left edge, a dark joint, a few long soft lines of the wood"""
    r = np.random.default_rng(seed); img = np.zeros((S, S, 3), np.float32); u, v = (Y, X) if across else (X, Y); b = np.floor(u * n).astype(int) % n; f = u * n - np.floor(u * n)
    col = np.float32([hexc(cs[r.integers(len(cs))]) * (1 + r.uniform(-.09, .09)) for _ in range(n)]); img = col[b]; ph = r.uniform(0, 6.28, n)[b]; k = r.integers(2, 4, n)[b]
    line = np.sin((f * 9 + .35 * np.sin(v * 6.283 * 1 + ph)) * k + ph) ** 8; img = light(img, -line * grain + soft(4, seed + 3) * .03); e = step(gap * 1.2, gap * 2.6, f); img = light(img, (1 - e) * .16 * step(gap * .4, gap, f)); img = mix(flat('2a1c14') if True else img, img, step(0, gap * .7, f) * step(0, gap * .7, 1 - f)); img = light(img, -.12 * step(1 - gap * 3, 1 - gap, f))
    if nails:
        for i in range(n):
            for y in (.06, .56): p = (int((i + .5) / n * S), int(y * S)); cv2.circle(img, p[::-1] if across else p, 3 * Z, [float(q) for q in col[i] * .55], -1, cv2.LINE_AA)
    return img
def waves(n, c, seed, across=False, dark=.34):
    """corrugated sheet"""
    u = Y if across else X; w = np.cos(u * n * 6.2832); return light(flat(c), w * dark * .55 + (w > .82) * .10 + soft(3, seed) * .04)
def tiles(n, c, line, seed, var=.05, bevel=True, checker=None):
    r = np.random.default_rng(seed); i, j = np.floor(X * n).astype(int), np.floor(Y * n).astype(int); fx, fy = X * n - i, Y * n - j; v = r.uniform(-var, var, (n, n)).astype(np.float32)[j % n, i % n]; img = light(flat(c), v)
    if checker: img = mix(img, light(flat(checker), v), ((i + j) % 2).astype(np.float32))
    d = np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy)); 
    if bevel: img = light(img, .10 * (1 - step(.03, .09, fy)) - .10 * (1 - step(.03, .09, 1 - fy)))
    return mix(flat(line), img, step(.008, .028, d))
def blobs(img, c, seed, cells, lo, hi, k=1.): return mix(img, flat(c), step(lo, hi, soft(cells, seed, 3)) * k)
def dots(img, n, cs, seed, r0, r1, shade=True):
    r = np.random.default_rng(seed); big = 2; can = cv2.resize(img, (S * big, S * big), interpolation=cv2.INTER_LINEAR)
    for _ in range(n):
        x, y, q = r.uniform(0, S * big), r.uniform(0, S * big), r.uniform(r0, r1) * big * Z; c = hexc(cs[r.integers(len(cs))]) * r.uniform(.94, 1.06); a = r.uniform(0, 180); e = r.uniform(.65, 1)
        for ox in (-S * big, 0, S * big):
            for oy in (-S * big, 0, S * big):
                p = (int(x + ox), int(y + oy)); 
                if not (-60 * Z < p[0] < S * big + 60 * Z and -60 * Z < p[1] < S * big + 60 * Z): continue
                if shade: cv2.ellipse(can, (p[0], p[1] + int(q * .28)), (int(q), int(q * e)), a, 0, 360, [float(v) for v in c * .62], -1, cv2.LINE_AA)
                cv2.ellipse(can, p, (int(q), int(q * e)), a, 0, 360, [float(v) for v in c], -1, cv2.LINE_AA)
    return cv2.resize(can, (S, S), interpolation=cv2.INTER_AREA)
def blades(img, n, cs, seed, l0, l1, w=2):
    """short strokes of grass, all leaning a little differently"""
    r = np.random.default_rng(seed); big = 2; can = cv2.resize(img, (S * big, S * big), interpolation=cv2.INTER_LINEAR)
    for _ in range(n):
        x, y, l, a = r.uniform(0, S * big), r.uniform(0, S * big), r.uniform(l0, l1) * big * Z, r.uniform(-.7, .7); c = [float(v) for v in hexc(cs[r.integers(len(cs))])]; dx, dy = np.sin(a) * l, -np.cos(a) * l
        for ox in (-S * big, 0, S * big):
            for oy in (-S * big, 0, S * big): cv2.line(can, (int(x + ox), int(y + oy)), (int(x + ox + dx), int(y + oy + dy)), c, w * big * Z // 2, cv2.LINE_AA)
    return cv2.resize(can, (S, S), interpolation=cv2.INTER_AREA)
def worn(base, under, seed, share=.9):
    """paint that has come off in a few places with a clean edge; what is below shows"""
    n = soft(5, seed, 2); k = step(share, share + .06, n); edge = step(share - .10, share, n) * (1 - k); return light(mix(base, under, k), -edge * .16)
def threads(c, n, seed, k=.09): return light(flat(c), (np.sin(X * n * 6.2832) * np.sin(Y * n * 6.2832)) * k + soft(4, seed) * .02)
def leafy(c, seed, k=.06): return light(flat(c), soft(6, seed, 3) * k)
red = ['c8765a', 'c06b50', 'cf8064', 'ba664c']; brown = ['8a5a34', '94623a', '7d5030']
P = {}
P['plaster'] = wall('e4dfd4', 1); P['yellow'] = wall('f0bf4e', 3, .04); P['brick'] = bricks(12, 5, red, 'd2ab92', 5, .05, var=.06); P['oldbrick'] = worn(wall('dba27c', 7), bricks(12, 5, red, 'cdb79e', 6), 8, .75); P['worn'] = worn(wall('ead9bb', 9), bricks(12, 5, ['c56a4a', 'b95d42'], 'd2bfa5', 10), 11, .8); P['crumb'] = worn(wall('e8c98e', 12), wall('dcb981', 13), 14, 1.0)
P['cement'] = wall('b9b3a6', 15); P['greenp'] = wall('9ccbb0', 17); P['conc'] = wall('aeaba3', 19, .04); P['slab'] = light(wall('bcb7ac', 21, .04), -.10 * (1 - step(.004, .012, np.minimum(X, 1 - X))) - .10 * (1 - step(.004, .012, np.minimum(Y, 1 - Y)))); P['mossy'] = blobs(wall('a9aa98', 23), '8fa070', 24, 4, .5, .9, .6)
P['tin'] = waves(12, 'c6d3d6', 25); P['rusttin'] = blobs(waves(12, 'b4a08e', 27), 'b06a42', 28, 4, .45, .75, .75) * (1 + np.cos(X * 12 * 6.2832) * .10)[..., None]; P['rust'] = blobs(wall('8b6a58', 29), 'a5653f', 30, 5, .2, .7, .7); P['shutter'] = light(flat('c9ccd0'), (lambda f: .10 * (1 - step(.0, .25, f)) - .20 * step(.78, 1., f))(Y * 12 % 1) + soft(3, 31) * .02); P['pmetal'] = wall('cfd3d6', 33, .03)
P['plank'] = boards(6, brown, 35, nails=True); P['peel'] = boards(5, ['7f8f86', '88988e'], 37); P['bplank'] = boards(6, ['d9d9d9', 'e2e2e2', 'd0d0d0'], 39, nails=True); P['wood'] = boards(3, ['a9713f', 'b27a45'], 41, gap=.02); 
def bamboo(c, n, seed):
    f = X * n % 1; i = np.floor(X * n).astype(int); r = np.random.default_rng(seed); o = r.uniform(0, 1, n)[i % n]; j = (Y * 2 + o) % 1; v = r.uniform(-.08, .08, n)[i % n]; return light(light(flat(c), v), .26 * np.sin(f * 3.1416) - .24 + .14 * (1 - step(.0, .022, np.abs(j - .5))) - .20 * (1 - step(.0, .016, np.abs(j - .53))))
P['bamboo'] = bamboo('d9b06a', 9, 43); P['bamgreen'] = bamboo('8fae4c', 6, 45)
def weave(c, n, seed):
    i, j = np.floor(X * n).astype(int), np.floor(Y * n).astype(int); fx, fy = X * n - i, Y * n - j; o = (i + j) % 2; r = np.random.default_rng(seed); v = r.uniform(-.06, .06, (n, n))[j, i]; f = np.where(o, fx, fy); return light(light(flat(c), v), np.where(o, .06, -.06) + .16 * np.sin(f * 3.1416) - .12)
P['mat'] = weave('d8b273', 16, 47); P['thatch'] = blades(leafy('b98d48', 49, .05), 2600, ['d9b064', 'c89c52', 'a87c3c', 'e4c078'], 50, 26, 46, 4); P['mosaic'] = tiles(6, 'e6ddcf', 'c4b8a6', 51, .03, True, 'cf9a80'); P['floor'] = wall('b7aa9a', 53, .035); 
def rtile(c, seed, n=8):
    j = np.floor(Y * n).astype(int); u = (X * n + (j % 2) * .5); i = np.floor(u).astype(int); fx, fy = u - i, Y * n - j; r = np.random.default_rng(seed); v = r.uniform(-.09, .09, (n, n))[j, i % n]; d = np.hypot((fx - .5) / .5, np.maximum(0, (fy - .45) / .5)); return light(light(flat(c), v), .10 * (1 - fy) - .30 * step(.86, 1.02, d) - .05)
P['rtile'] = rtile('c8674a', 55); P['sack'] = threads('d9bd86', 24, 57); P['check'] = None
P['bark'] = light(boards(7, ['8f6b4b', '86623f', '99754f'], 59, gap=.09, grain=.12), soft(5, 60) * .05); P['palmbark'] = light(flat('a08a6a'), .16 * (Y * 7 % 1) - .16 + soft(8, 61) * .05); P['marble'] = light(wall('eceef2', 63, .02), -.07 * (1 - step(.0, .05, np.abs(soft(3, 64, 3)))))
P['asphalt'] = dots(leafy('6a7078', 65, .03), 240, ['747a82', '626870'], 66, 1.2, 2.6, False); P['soling'] = bricks(8, 4, ['b5806a', 'ab7660', 'bd8a72'], 'a3846f', 67, .08, var=.05); P['soil'] = dots(blobs(leafy('b98a58', 69, .04), 'a97a4a', 70, 4, .2, .8, .6), 60, ['c79a68', 'a67a4e'], 71, 2, 5); P['grass'] = blades(blobs(leafy('7db648', 73, .04), '8cc452', 74, 4, .1, .8, .7), 900, ['8fcb55', '6da63e', '9bd662'], 75, 7, 15, 3)
P['mud'] = blobs(leafy('8a6644', 77, .05), '7a5838', 78, 4, .2, .7, .8); P['sand'] = light(flat('e9d3a0'), .03 * np.sin((Y * 6 + soft(3, 79) * .35) * 6.2832) + soft(5, 80) * .02); P['ballast'] = dots(leafy('8d8a82', 81), 900, ['b0ada4', '9b988f', 'c0bdb4', '86837b'], 82, 6, 11); P['pave'] = tiles(4, 'd9ccb4', 'a89c86', 83, .05); P['white'] = wall('f1f1ef', 85, .025, .01)
P['field'] = blades(leafy('8fae3e', 87, .05), 1500, ['a9c84e', '7f9f35', 'c0d860'], 88, 10, 22, 3); P['cloth'] = threads('f2f2f2', 32, 89, .04); P['path'] = dots(blobs(leafy('cfa878', 91, .03), 'dcb888', 92, 4, .2, .8, .6), 40, ['d8b484', 'bf9868'], 93, 2, 5)
P['glass'] = flat('22303c'); P['dark'] = flat('17181c')
names = [l['n'] for l in json.load(open(os.path.join(os.path.dirname(__file__), '../../shared/dz/layers.json')))]
def check():
    k = 32 * Z; t = (np.arange(S) % (2 * k)) < k; g = np.full((S, S), 240., np.float32); g[t] -= 58; g[:, t] -= 58; return np.dstack([g] * 3)
P['check'] = check(); sheet = []; info = {}
for i, n in enumerate(names):
    if n in P: im = P[n].clip(0, 255).astype(np.uint8)[:, :, ::-1]
    else: im = cv2.resize(cv2.imread(f'/home/claude/dz/lay/a{i}.png'), (S, S), interpolation=cv2.INTER_AREA)
    cv2.imwrite(f'{OUT}/a{i}.png', im); info[n] = [round(float(v), 3) for v in ((im[:, :, ::-1].reshape(-1, 3).mean(0) / 255) ** 2.2)]; t = cv2.resize(im, (200, 200), interpolation=cv2.INTER_AREA); cv2.putText(t, n, (6, 18), 0, .5, (0, 0, 0), 3); cv2.putText(t, n, (6, 18), 0, .5, (255, 255, 255), 1); sheet.append(t)
json.dump(info, open(f'{OUT}/avg.json', 'w')); sheet += [np.zeros((200, 200, 3), np.uint8)] * (-len(sheet) % 10); cv2.imwrite(f'{OUT}/sheet.jpg', np.vstack([np.hstack(sheet[k:k + 10]) for k in range(0, len(sheet), 10)]))
