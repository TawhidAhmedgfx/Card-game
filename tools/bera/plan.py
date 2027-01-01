"""The small map of each ground, from what is solid there. python3 plan.py"""
import json, math, cv2, numpy as np, os
H = os.path.dirname(os.path.abspath(__file__)); K = 8; S = 160 * K; P = lambda x, z: ((x + 80) * K, (z + 80) * K)
for g in ('bazar', 'school', 'filter', 'palan'):
    J = json.load(open(f'{H}/map/{g}.json')); grass = cv2.resize(np.load(f'/home/claude/cob/{g}/map.npz')['grass'], (76 * K, 52 * K), interpolation=cv2.INTER_CUBIC)[..., None]; im = np.full((S, S, 3), (38, 33, 30), np.float32); base = np.array((160, 176, 186) if g in ('bazar', 'filter') else (122, 150, 176), np.float32); x0, y0 = map(int, P(-38, -26)); im[y0:y0 + 52 * K, x0:x0 + 76 * K] = base * (1 - np.clip(grass, 0, 1)) + np.array((92, 142, 112)) * np.clip(grass, 0, 1); im = im.astype(np.uint8)
    for x, y, z, w, h, d, a, m in sorted(J['solids'], key=lambda s: s[1] + s[4]):
        if m == 1 or y > 2 or y + h < .5: continue
        c, s = math.cos(a), math.sin(a); q = np.array([P(x + u * c + v * s, z - u * s + v * c) for u, v in ((-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2))], np.float32); house = y + h > 2.6 and min(w, d) > 2; cv2.fillPoly(im, [q.round().astype(np.int32)], (74, 66, 60) if house else (104, 108, 112) if y + h < 2.3 else (84, 78, 74), cv2.LINE_AA); house and cv2.polylines(im, [q.round().astype(np.int32)], True, (150, 140, 130), 2, cv2.LINE_AA)
    os.makedirs(f'{H}/../../dzpack/bera/{g}', exist_ok=True); cv2.imwrite(f'{H}/../../dzpack/bera/{g}/map.webp', cv2.resize(im, (640, 640), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 88])
