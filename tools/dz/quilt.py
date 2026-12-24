"""Cuts one clean seamless ground out of a CC0 material that shows two grounds mixed (image quilting on a torus)."""
import cv2, numpy as np
def load(n):
    r = lambda k, m: cv2.imread(f'mats/{n}.{k}.png', m)
    return np.dstack([r('c', 1), r('n', 1), r('r', 0), r('h', 0)]).astype(np.float32)
def quilt(src, ok, size=1024, block=160, over=48, seed=1, tries=6):
    rng = np.random.default_rng(seed); H, W = src.shape[:2]; out = np.zeros((size, size, src.shape[2]), np.float32); have = np.zeros((size, size), np.float32)
    bad = cv2.integral((~ok).astype(np.uint8)); B = block
    cnt = bad[B:, B:] - bad[:-B, B:] - bad[B:, :-B] + bad[:-B, :-B]; good = cnt <= max(cnt.min() + B * B * 0.01, B * B * 0.02); allowed = good.copy(); used = []
    step = block - over; n = size // step; pos = [round(i * size / n) for i in range(n)]; look = src[:, :, :3].astype(np.float32); hx = src[:, :, 7:8]
    guide = np.dstack([look, hx]).astype(np.float32)[:, :, :3]
    for py in pos:
        for px in pos:
            ys, xs = np.ix_(np.arange(py, py + B) % size, np.arange(px, px + B) % size)[0], np.ix_(np.arange(py, py + B) % size, np.arange(px, px + B) % size)[1]
            cur = out[ys, xs]; m = have[ys, xs]
            if m.any():
                t = cur[:, :, :3].copy(); w = np.dstack([m] * 3); s = cv2.matchTemplate(guide, t, cv2.TM_SQDIFF, mask=w); s[~allowed] = np.inf
                k = np.argsort(s, None)[:tries]; k = k[np.isfinite(s.ravel()[k])]; y, x = np.unravel_index(rng.choice(k), s.shape)
            else: c = np.argwhere(allowed); y, x = c[rng.integers(len(c))]
            new = src[y:y + B, x:x + B]; used.append((y, x)); rad = 70
            while True:  # never the same piece twice nearby, or the ground looks printed
                allowed = good.copy()
                for u, v in used[-(n * n):]: allowed[max(0, u - rad):u + rad, max(0, v - rad):v + rad] = False
                if allowed.sum() > 400 or rad < 6: break
                rad = rad * 2 // 3
            if not allowed.any(): allowed = good.copy()
            # where old and new overlap, the seam follows the smallest difference
            d = ((new[:, :, :3] - cur[:, :, :3]) ** 2).sum(2); a = np.ones((B, B), np.float32)
            def cut(d, side):  # returns 1 on the new side of the seam
                e = d.copy()
                for i in range(1, len(e)): p = np.pad(e[i - 1], 1, constant_values=np.inf); e[i] += np.minimum(np.minimum(p[:-2], p[1:-1]), p[2:])
                j = int(np.argmin(e[-1])); r = np.zeros_like(d)
                for i in range(len(e) - 1, -1, -1):
                    r[i, j:] = 1
                    if i: lo = max(0, j - 1); j = lo + int(np.argmin(e[i - 1, lo:j + 2]))
                return r
            o = over
            if m[B // 2, :o].all(): a[:, :o] = np.minimum(a[:, :o], cut(d[:, :o], 0))
            if m[B // 2, -o:].all(): a[:, -o:] = np.minimum(a[:, -o:], cut(d[:, -o:][:, ::-1], 0)[:, ::-1])
            if m[:o, B // 2].all(): a[:o] = np.minimum(a[:o], cut(d[:o].T, 0).T)
            if m[-o:, B // 2].all(): a[-o:] = np.minimum(a[-o:], cut(d[-o:][::-1].T, 0).T[::-1])
            a[m == 0] = 1; a = cv2.GaussianBlur(a, (0, 0), 1.6); a[m == 0] = 1; a = a[:, :, None]
            out[ys, xs] = cur * (1 - a) + new * a; have[ys, xs] = 1
    return out
def save(o, n):
    q = np.clip(o, 0, 255).astype(np.uint8); cv2.imwrite(f'mats/{n}.c.png', q[:, :, :3]); cv2.imwrite(f'mats/{n}.n.png', q[:, :, 3:6]); cv2.imwrite(f'mats/{n}.r.png', q[:, :, 6]); cv2.imwrite(f'mats/{n}.h.png', q[:, :, 7])
if __name__ == '__main__':
    def green(s, t=6): c = s[:, :, :3]; g = c[:, :, 1] - c[:, :, 2]; return cv2.GaussianBlur(g, (0, 0), 3) > t
    J = {'dz_grass': ('ms_gravel_030__grass_001', lambda s: green(s, 14)), 'dz_soil': ('ms_ground_067__grass_001', lambda s: ~green(s, -6)), 'dz_mud': ('ms_ground_0021__grass_002', lambda s: ~green(s, -14)),
         'dz_field': ('ms_ground_026__grass_003', lambda s: green(s, 4)), 'dz_sand': ('ms_ground_0007__grass_path_3', lambda s: s[:, :, 2] > 150), 'dz_path': ('ms_ground_012__grass_path_2', lambda s: np.ones(s.shape[:2], bool)), 'dz_leaf': ('ms_ground_050__grass_004', lambda s: green(s, 2))}
    for k, (n, f) in J.items():
        s = load(n); ok = f(s); print(k, 'usable', round(float(ok.mean()), 2)); save(quilt(s, ok), k)
