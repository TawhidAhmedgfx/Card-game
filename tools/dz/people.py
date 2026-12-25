"""Packs people: meshes with three levels of detail (people.bin) and textures (people/*.ktx2). Source: Rocketbox, MIT."""
import sys, os, json, struct, gzip, subprocess, numpy as np, cv2
from PIL import Image
sys.path.insert(0, '/home/claude/dz'); from tga import tex
import meshoptimizer as mo
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
KTX = '/home/claude/dz/ktx/bin/ktx'; OUT = '/home/claude/tash-adda/dzpack'; os.environ['LD_LIBRARY_PATH'] = '/home/claude/dz/ktx/lib'
KEEP = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [f'{s} {b}' for s in 'LR' for b in ['Clavicle', 'UpperArm', 'Forearm', 'Hand'] + [f'Finger{i}{j}' for i in range(5) for j in ('', '1', '2')] + ['Thigh', 'Calf', 'Foot', 'Toe0']]
HAND = {i for i, k in enumerate(KEEP) if 'Hand' in k or 'Finger' in k}; FOOT = {i for i, k in enumerate(KEEP) if 'Foot' in k or 'Toe' in k}; LEG = {i for i, k in enumerate(KEEP) if 'Thigh' in k or 'Calf' in k}
# id: (avatar, rectangles to paint over (x y w h in 0..1), colour change)
def camo(rgb):
    """The grey digital pattern becomes our own green and brown one."""
    g = rgb @ np.float32([.3, .59, .11]); s = rgb.max(2) - rgb.min(2); f = s < 46; lo = cv2.GaussianBlur(g, (0, 0), 24); d = g - lo; P = np.float32([[38, 42, 28], [66, 74, 44], [104, 98, 62], [140, 130, 92]])
    k = np.digitize(d, [-16, -2, 13]); c = P[k] * (lo / 118)[:, :, None].clip(.45, 1.35); c = cv2.GaussianBlur(c, (0, 0), .8); return np.where(f[:, :, None], c, rgb * .75)
MB = {'tee': ('Male_Adult_09', [(.42, .5, .2, .2, .42, .14), (.53, .765, .09, .08, .4, .765), (.075, .71, .07, .14, .16, .71)], None), 'panjabi': ('Male_Adult_15', [], None), 'camo': ('Military_Male_02', [(.13, .52, .13, .15), (.76, .52, .13, .15)], camo), 'tactical': ('Police_Male_04', [(.36, .48, .33, .13), (.1, .44, .1, .06), (.8, .44, .1, .06)], None),
      'vest': ('Male_Adult_05', [], None), 'shirt': ('Wood_Male_01', [], None), 'sando': ('Sports_Male_04', [], None), 'uniform': ('Police_Male_01', [(.105, .49, .08, .08, .105, .6), (.8, .48, .085, .09, .8, .6), (.39, .35, .24, .07)], None), 'heavy': ('Police_Male_02', [(.42, .23, .18, .1), (.38, .4, .12, .08)], None), 'jacket': ('Male_Adult_07', [], None), 'office': ('Male_Adult_08', [], None)}
FB = {'fkameez': ('Female_Adult_06', [], None), 'ftank': ('Sports_Female_02', [], None), 'fcamo': ('Military_Female_01', [(.12, .5, .13, .14), (.76, .5, .13, .14)], camo), 'ftee': ('Female_Adult_08', [(.41, .455, .17, .18, .41, .08)], None), 'fjacket': ('Female_Adult_07', [], None), 'fhoodie': ('Female_Adult_12', [(.51, .53, .135, .15, .35, .53)], None), 'fcoat': ('Female_Adult_09', [], None), 'fshirt': ('Female_Adult_01', [], None)}
MH = {'karim': 'Male_Adult_15', 'rafi': 'Male_Adult_17', 'sohel': 'Wood_Male_01', 'jalal': 'Police_Male_01', 'badhon': 'Male_Adult_09', 'tanim': 'Male_Adult_02', 'boro': 'Male_Adult_05', 'office': 'Male_Adult_08'}
FH = {'mim': 'Female_Adult_03', 'ayesha': 'Female_Adult_06', 'nila': 'Female_Adult_07', 'tuli': 'Female_Adult_08', 'runa': 'Female_Adult_12', 'shapla': 'Sports_Female_02'}
blob = b''; parts = []; texs = []
def put(a):
    global blob
    blob += b'\0' * (-len(blob) % 4); o = len(blob); blob += a.tobytes(); return o
def lods(v, f, groups, keep):
    """Every group is simplified by itself with its edge kept, so pieces of different clothes still meet."""
    out = []
    for q in keep:
        idx, gr = [], []
        for g in groups:
            i = f[g].astype(np.uint32).ravel(); n = len(i)
            if n and q < 1:
                d = np.zeros(n, np.uint32); m = mo.simplify(d, i, v, target_index_count=max(36, int(n * q) // 3 * 3), target_error=.06 if q > .2 else .3, options=mo.SIMPLIFY_LOCK_BORDER if q > .2 else 0); i = d[:m]
            gr.append((sum(len(x) for x in idx), len(i))); idx.append(i)
        out.append((np.concatenate(idx), gr))
    return out
def add(name, sex, kind, a, pre, groups, texname, keep=(1, .42, .14), extra=None):
    p, n, u, j, w, f = (a[f'{pre}.{k}'] for k in 'pnujwf'); p = p.astype(np.float32); f = f.astype(np.uint32)
    L = lods(p.copy(), f, groups, keep); V = len(p); wq = np.round(w * 255).astype(int); wq[:, 0] += 255 - wq.sum(1); n = n / np.maximum(1e-6, np.linalg.norm(n, axis=1, keepdims=True))
    parts.append(dict(n=name, sex=sex, k=kind, t=texname, v=V, p=put(np.round(np.c_[p, np.zeros(V)] / 2.2 * 32767).astype('<i2')), nr=put(np.round(np.c_[n, np.zeros(V)] * 127).astype(np.int8)), u=put(np.round(np.clip(np.c_[u[:, 0], 1 - u[:, 1]], 0, 1) * 65535).astype('<u2')), j=put(j.astype(np.uint8)), w=put(wq.clip(0, 255).astype(np.uint8)),
                      lod=[dict(i=put(i.astype('<u2')), g=g) for i, g in L], **(extra or {})))
    print(name, kind, V, [sum(x[1] for x in g) // 3 for _, g in L])
def paint(rgb, rects):
    H, W = rgb.shape[:2]
    for x, y, w, h, *from_ in rects:
        if from_:  # a print goes: plain cloth of the same garment from another place, sewn in without an edge
            n = int(w * W) // 2 * 2, int(h * H) // 2 * 2; X, Y, X2, Y2 = int(x * W), int(y * H), int(from_[0] * W), int(from_[1] * H); src = rgb.astype(np.uint8)[Y2:Y2 + n[1], X2:X2 + n[0]].copy(); rgb = cv2.seamlessClone(src, rgb.astype(np.uint8).copy(), np.full(src.shape[:2], 255, np.uint8), (X + n[0] // 2, Y + n[1] // 2), cv2.NORMAL_CLONE); continue
        x0, y0, x1, y1 = int(x * W), int(y * H), int((x + w) * W), int((y + h) * H); r = rgb[y0:y1, x0:x1]; med = np.median(r.reshape(-1, 3), 0); d = np.abs(r.astype(np.float32) - med).max(2); m = np.zeros((H, W), np.uint8)
        s = max(26, np.percentile(d, 72)); m[y0:y1, x0:x1] = cv2.dilate((d > s).astype(np.uint8), np.ones((9, 9))); rgb = cv2.inpaint(rgb.astype(np.uint8), m, 7, cv2.INPAINT_TELEA)
    return rgb
def skinmask(rgb):
    """Skin is what is orange-ish and not too strong in colour."""
    c = rgb.astype(np.float32); hsv = cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32); h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    return ((h < 17) | (h > 173)) & (s > 40) & (s < 190) & (v > 60) & (c[..., 0] > c[..., 2] + 14)
def ktx(img, out, srgb, q):
    cv2.imwrite('/tmp/k.png', img); subprocess.run([KTX, 'create', '--format', 'R8G8B8A8_SRGB' if srgb else 'R8G8B8A8_UNORM', '--assign-oetf', 'srgb' if srgb else 'linear', '--generate-mipmap', '--encode', 'basis-lz', '--clevel', '1', '--qlevel', str(q), '/tmp/k.png', out], check=True)
def texture(id, avatar, part, rects=(), change=None, size=1024, uvmask=None, alpha=None, q=150):
    rgb = tex(avatar, part)[:, :, :3].copy(); rgb = paint(rgb, rects); rgb = change(rgb.astype(np.float32)) if change else rgb.astype(np.float32); m = alpha if alpha is not None else (skinmask(rgb) & uvmask if uvmask is not None else skinmask(rgb)).astype(np.float32) * 255
    m = cv2.GaussianBlur(np.float32(m), (0, 0), 2); im = cv2.resize(np.dstack([rgb[:, :, ::-1], m]).clip(0, 255).astype(np.uint8), (size, size), interpolation=cv2.INTER_AREA); os.makedirs(f'{OUT}/people', exist_ok=True); ktx(im, f'{OUT}/people/{id}.c.ktx2', True, q)
    sk = rgb[m > 200]; tone = [round(float(x), 3) for x in ((sk.mean(0) / 255) ** 2.2 if len(sk) else [.6, .4, .3])]
    n = cv2.resize(tex(avatar, part, 'normal')[:, :, :3], (size // 2, size // 2), interpolation=cv2.INTER_AREA); ktx(np.dstack([n[:, :, 0]] * 3 + [n[:, :, 1]]), f'{OUT}/people/{id}.n.ktx2', False, 170); texs.append(dict(n=id, tone=tone)); return tone
def bleed(t):
    """Beyond the edge of a strand of hair the picture has the colour of the strand, not of the paper it was painted on."""
    t = t.copy(); solid = (t[:, :, 3] > 190).astype(np.uint8); _, lab = cv2.distanceTransformWithLabels(1 - solid, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); ys, xs = np.where(solid > 0); at = np.zeros(lab.max() + 1, int); at[lab[ys, xs]] = np.arange(len(ys)); k = at[lab]; t[:, :, :3] = t[ys[k], xs[k], :3]; return t
def islands(a):
    """The pieces the clothes are sewn from: triangles that hang together in the picture. A sleeve, a leg, a hand, a shoe is always whole pieces, so clothes are parted exactly at their seams."""
    p, u, f = a['body.p'], a['body.u'], a['body.f']; _, v = np.unique(np.round(np.c_[p, u], 5), axis=0, return_inverse=True); g = v.ravel()[f]; m = g.max() + 1; e = np.r_[g[:, [0, 1]], g[:, [1, 2]]]
    return connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(m, m)), directed=False)[1][g[:, 0]]
# what the rule below gets wrong, looked at by eye. top: dyed with the top, own: keeps its colour, low: dyed with the trousers, shoe: keeps its colour, belongs to the trousers, off: left out; cloth: looks like skin but is none; mixed: skin and shoe in one piece
FIX = {'panjabi': dict(top=[4, 10], mixed=[5, 12]), 'camo': dict(top=[8], off=[7]), 'vest': dict(own=[1, 23, 9, 13], cloth=[13]), 'shirt': dict(own=[7]), 'uniform': dict(shoe=[7]), 'jacket': dict(own=[9, 10, 11, 13, 15, 18, 19], cloth=[9, 10, 11, 13, 15, 18]), 'office': dict(own=[10]), 'tactical': dict(own=[12, 13]),
       'fcamo': dict(top=[8]), 'heavy': dict(off=[26, 27, 31, 32, 36, 42, 44, 45, 46]), 'fkameez': dict(top=[3, 8], mixed=[5, 10]), 'ftank': dict(own=[18, 19, 20, 21]), 'ftee': dict(own=[14, 15, 16, 17]), 'fjacket': dict(own=[14], cloth=[14]), 'fhoodie': dict(shoe=[7, 17], low=[10, 18]), 'fcoat': dict(top=[5, 2, 41], own=[7, 11, 12, 13, 23, 25], cloth=[2, 41], mixed=[3, 38]), 'fshirt': dict(top=[2, 3, 4, 8, 13, 15], cloth=[2, 3, 4, 8, 13, 15])}
FING = {i for i, k in enumerate(KEEP) if 'Finger' in k}; ARM = {i for i, k in enumerate(KEEP) if 'Arm' in k or 'Fore' in k} | HAND
def split(a, id, rgb):
    """0 top, 1 bare arms and what keeps its colour, 2 trousers, 3 shoes and bare shins; and where the picture shows skin"""
    U = islands(a); f, p, u = a['body.f'], a['body.p'], a['body.u']; j, w = a['body.j'], a['body.w']; dom = np.take_along_axis(j, w.argmax(1)[:, None], 1)[:, 0]; S = skinmask(rgb); H = rgb.shape[0]; F = FIX.get(id, {}); g = np.zeros(len(f), int); alpha = np.zeros((H, H), np.float32); px = np.c_[u[:, 0], 1 - u[:, 1]] * H
    for k in range(U.max() + 1):
        q = np.where(U == k)[0]; d = dom[f[q]].ravel(); y = p[f[q]][..., 1]; m = np.zeros((H, H), np.uint8); cv2.fillPoly(m, [px[t].astype(np.int32) for t in f[q]], 1); sk = S[m > 0].mean() if m.any() else 0; r = lambda s: sum(np.count_nonzero(d == i) for i in s) / len(d)
        c = 1 if r(FING) > .15 or (sk > .75 and y.min() > .8) else 3 if (r(FOOT) > .5 and y.max() < .3) or y.max() < .36 or (sk > .75 and y.max() < .8) else 2 if r(LEG) > .42 and y.max() < 1.08 or (r({0}) > .5 and y.max() < 1.05 and r(LEG) > .2) else 0
        for n, v in (('top', 0), ('own', 1), ('low', 2), ('shoe', 3), ('off', 9)):
            if k in F.get(n, []): c = v
        g[q] = c; wide = cv2.dilate(m, np.ones((9, 9))) > 0
        if k in F.get('mixed', []): alpha[wide] = S[wide]
        elif c in (1, 3) and sk > .9 and k not in F.get('cloth', []): alpha[wide] = 1
    if id == 'camo':  # one arm of this jacket is sewn to its hand
        q = np.where(U == 31)[0]; v = 1 - u[f[q]][..., 1].mean(1); g[q] = np.where(v > .862, 1, 0); m = np.zeros((H, H), np.uint8); cv2.fillPoly(m, [px[t].astype(np.int32) for t in f[q[v > .862]]], 1); alpha[cv2.dilate(m, np.ones((9, 9))) > 0] = 1
    return [np.where(g == k)[0] for k in range(4)], alpha * 255
CZ = (.012, -.02)  # the middle of a waist, front to back
def bright(a, groups, rgb):
    """How bright the cloth of the top and of the trousers is, so that any of them can be dyed."""
    H = rgb.shape[0]; L = (rgb.astype(np.float32) / 255) ** 2.2 @ np.float32([.3, .59, .11]); px = np.c_[a['body.u'][:, 0], 1 - a['body.u'][:, 1]] * H; o = []
    for g in (groups[0], groups[2]): m = np.zeros((H, H), np.uint8); cv2.fillPoly(m, [px[t].astype(np.int32) for t in a['body.f'][g]], 1); o.append(round(float(np.median(L[m > 0])), 4))
    return o
def rims(a, pre, tri):
    """The open edges of these triangles, loop by loop."""
    f, p = a[f'{pre}.f'], a[f'{pre}.p']; _, wp = np.unique(np.round(p, 4), axis=0, return_inverse=True); wp = wp.ravel(); E = {(wp[t[k]], wp[t[(k + 1) % 3]]) for t in f[tri] for k in range(3)}; rim = [(t[k], t[(k + 1) % 3]) for t in f[tri] for k in range(3) if (wp[t[(k + 1) % 3]], wp[t[k]]) not in E]
    n = wp.max() + 1; c = connected_components(coo_matrix((np.ones(len(rim)), ([wp[x] for x, _ in rim], [wp[y] for _, y in rim])), shape=(n, n)), directed=False)[1]; o = {}
    for e in rim: o.setdefault(c[wp[e[0]]], []).append(e)
    return sorted(o.values(), key=len, reverse=True)
def grow(a, pre, rim, rows, bones):
    """Sews a hidden band to an open edge. rows: (function of a place -> new place, share of the second bone, step in the picture for a metre)"""
    if not rim: return np.zeros(0, int)
    f, p = a[f'{pre}.f'], a[f'{pre}.p']; ids = sorted({i for e in rim for i in e}); at = {i: n for n, i in enumerate(ids)}; b = len(p); n = len(ids); F = []; add_ = {k: [] for k in 'pnujw'}
    for go, k, dv in rows:
        for i in ids:
            for key, v in zip('pnujw', (go(p[i]), a[f'{pre}.n'][i], a[f'{pre}.u'][i] + [0, dv * (go(p[i])[1] - p[i, 1])], [bones[0], bones[1], 0, 0], [1 - k, k, 0, 0])): add_[key].append(v)
    for x, y in rim:
        q = [(x, y)] + [(b + at[x] + n * r, b + at[y] + n * r) for r in range(len(rows))]
        for (x0, y0), (x1, y1) in zip(q, q[1:]): F += [[y0, x0, x1], [y0, x1, y1]]
    for k in 'pnujw': a[f'{pre}.{k}'] = np.r_[a[f'{pre}.{k}'], np.array(add_[k])]
    a[f'{pre}.f'] = np.r_[f, np.array(F)]; return np.arange(len(f), len(f) + len(F))
CZ = (.012, -.02)  # the middle of a waist, front to back
def waist(a, groups, sex):
    """Trousers go on upwards, out of sight under any shirt: their upper edge is pulled up and in."""
    p = a['body.p']; L = rims(a, 'body', np.concatenate(groups[2:])); L = [l for l in L if max(p[i, 1] for e in l for i in e) > .8 and len(l) > 5]; top = max(p[i, 1] for l in L for e in l for i in e); print('waist', [len(l) for l in L], end=' ')
    up = lambda h, s: lambda q: [q[0] * s, max(q[1] + .02, top + h), (q[2] - CZ[sex]) * s + CZ[sex]]
    for l in L: groups[2] = np.r_[groups[2], grow(a, 'body', l, ((up(.02, .985), .15, -.42), (up(.05, .97), .25, -.42), (up(.10, .9), .5, -.42)), (0, 1))]
def neck(a, sex, pic):
    """The neck goes on downwards, so that no collar shows a gap."""
    p = a['head.p']; L = [l for l in rims(a, 'head', np.arange(len(a['head.f']))) if len(l) > 5]; L.sort(key=lambda l: np.mean([p[i, 1] for e in l for i in e])); l = L[0]; q = np.array([p[i] for e in l for i in e]); c = q.mean(0); print('neck', len(l), q[:, 1].min().round(3), q[:, 1].max().round(3), end=' ')
    H = pic.shape[0]; uv = (np.c_[a['head.u'][:, 0], 1 - a['head.u'][:, 1]] * H).astype(int).clip(0, H - 1); low = np.clip(((1.46 if sex else 1.525) - p[:, 1]) / .07, 0, 1) * (skinmask(pic)[uv[:, 1], uv[:, 0]] | (np.hypot(p[:, 0], p[:, 2] + .04) < .085)); p -= a['head.n'] * (.02 * low)[:, None]; c = np.array([p[i] for e in l for i in e]).mean(0)  # what a head has of chest and back goes under the cloth
    dn = lambda h, s, b: lambda q: [c[0] + (q[0] - c[0]) * s, min(q[1], c[1] + .01) - h, c[2] + (q[2] - c[2]) * (b if q[2] < c[2] else s) - h * .1]; grow(a, 'head', l, ((dn(.018, 1.04, 1.06), 0, 0), (dn(.05, 1.06, 1.12), 0, 0)) if not sex else ((dn(.018, 1, .93), 0, 0), (dn(.05, .96, .8), 0, 0)), (3, 4))
def collar(a, h, groups, pic, own, back=True):
    """Every top brings the root of the neck it was made with, a little inside: with any other head on it no neckline shows a gap."""
    p, f = h['head.p'], h['head.f']; L = [l for l in rims(h, 'head', np.arange(len(f))) if len(l) > 5]; L.sort(key=lambda l: np.mean([p[i, 1] for e in l for i in e])); R = np.array([p[i] for i in {i for e in L[0] for i in e}]); D = np.sqrt(((p[:, None] - R[None]) ** 2).sum(2)); near = R[D.argmin(1), 1]; D = D.min(1); H = pic.shape[0]; q = (np.c_[h['head.u'][:, 0], 1 - h['head.u'][:, 1]] * H).astype(int).clip(0, H - 1); S = cv2.erode(skinmask(pic).astype(np.uint8), np.ones((5, 5)))[q[:, 1], q[:, 0]] > 0; r = np.hypot(p[:, 0], p[:, 2] + (.06 if R[:, 1].mean() < 1.47 else .012)); ok = S & ((r < .12) | (p[:, 2] > -.02)) | (r < .066) & (p[:, 1] < near + .02); f = f[(D[f] < .06).all(1) & (p[f][..., 1] < near[f] + .025).all(1) & ok[f].all(1)]; f = f if back else f[p[f][..., 2].mean(1) > -.045]; ids = np.unique(f); at = np.full(len(p), -1); at[ids] = np.arange(len(ids))
    v = p[ids] - h['head.n'][ids] * .0055; T = own.shape[0]; at_ = lambda i: (np.c_[a['body.u'][i][:, 0], 1 - a['body.u'][i][:, 1]] * T).astype(int).clip(0, T - 1); B = cv2.GaussianBlur(own.astype(np.float32), (0, 0), T / 90); K = skinmask(own); q = at_(np.unique(a['body.f'][groups[1]])); q = q[K[q[:, 1], q[:, 0]]] if K[q[:, 1], q[:, 0]].any() else q; c = B[q[:, 1], q[:, 0]]; mean = ((own[K if K.any() else slice(None)].reshape(-1, 3).astype(np.float32) / 255) ** 2.2).mean(0) ** (1 / 2.2) * 255; q = q[np.abs(c - mean).sum(1).argmin()]; uv = np.r_[q[0], T - q[1]] / T; u = uv + np.c_[v[:, 0] * .04, (v[:, 1] - v[:, 1].mean()) * .04]; b = len(a['body.p'])  # skin of the usual shade
    for key, x in zip('pnujw', (v, h['head.n'][ids], u, h['head.j'][ids], h['head.w'][ids])): a[f'body.{key}'] = np.r_[a[f'body.{key}'], x]
    a['body.f'] = np.r_[a['body.f'], at[f] + b]; groups[1] = np.r_[groups[1], np.arange(len(a['body.f']) - len(f), len(a['body.f']))]; print('collar', len(f), end=' ')
def scarf(a):
    """Shorter behind, and wide enough to lie over any collar and shoulder."""
    p, n = a['head.p'], a['head.n']; k = np.clip((1.47 - p[:, 1]) / .06, 0, 1); low = p[:, 1] < 1.36; p[low, 1] = 1.36 - (1.36 - p[low, 1]) * .45; p += n * (k * .014)[:, None]
def nearest(P, T):
    """The closest place on a cloth (triangles T) for every point."""
    A, B, C = T[:, 0], T[:, 1], T[:, 2]; g = np.linspace(0, 1, 9); u, v = np.meshgrid(g, g); k = u + v <= 1; W = np.c_[1 - u[k] - v[k], u[k], v[k]]; S = np.einsum('bk,tkd->tbd', W, T).reshape(-1, 3); N = np.cross(B - A, C - A); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; N = np.repeat(N, len(W), 0); i = np.array([((S - x) ** 2).sum(1).argmin() for x in P]); return S[i], N[i]
def clip(a, tri, side):
    """Cuts triangles along the place where side(point) is 0 and keeps what is above it."""
    F = a['body.f']; out = []; new = {k: [] for k in 'pnujw'}; b = len(a['body.p']); made = {}; d = side(a['body.p'])
    def mid(i, k):
        if (i, k) in made or (k, i) in made: return made.get((i, k), made.get((k, i)))
        t = d[i] / (d[i] - d[k])
        for q in 'pnu': x = a[f'body.{q}']; new[q].append(x[i] + (x[k] - x[i]) * t)
        e = i if t < .5 else k; new['j'].append(a['body.j'][e]); new['w'].append(a['body.w'][e]); made[(i, k)] = b + len(new['p']) - 1; return made[(i, k)]
    for t in F[tri]:
        poly = []
        for k in range(3):
            i, n = t[k], t[(k + 1) % 3]
            if d[i] >= 0: poly.append(i)
            if (d[i] >= 0) != (d[n] >= 0): poly.append(mid(i, n))
        for k in range(1, len(poly) - 1): out.append([poly[0], poly[k], poly[k + 1]])
    for k in 'pnujw':
        if new[k]: a[f'body.{k}'] = np.r_[a[f'body.{k}'], np.array(new[k])]
    a['body.f'] = np.r_[F, np.array(out)]; return np.arange(len(F), len(F) + len(out))
def nape(a, groups):
    """Under long hair nobody had finished the back of this neckline: its notches are closed and its edge goes on a little, inside."""
    p = a['body.p']
    for l in rims(a, 'body', groups[0]):
        if np.mean([p[i, 1] for e in l for i in e]) < 1.3 or abs(np.mean([p[i, 0] for e in l for i in e])) > .05: continue
        ids = sorted({i for e in l for i in e}); same = {i: next(k for k in ids if np.abs(p[i] - p[k]).sum() < .006) for i in ids}; nx = {same[x]: same[y] for x, y in l if same[x] != same[y]}; loop = [max(nx, key=lambda i: p[i, 2])]
        while (k := nx.get(loop[-1], loop[0])) != loop[0]: loop.append(k)
        C = [i for i in loop if p[i, 2] < -.112]; d = min(C, key=lambda i: abs(p[i, 0])); F = [[y, x, d] for x, y in zip(C, C[1:]) if d not in (x, y)] + [[C[0], C[-1], d]]; loop = [i for i in loop if i not in C[1:-1]]
        a['body.f'] = np.r_[a['body.f'], np.array(F)]; groups[0] = np.r_[groups[0], np.arange(len(a['body.f']) - len(F), len(a['body.f']))]; print('nape', len(l), len(loop), len(F), end=' ')
        E = [(x, y) for x, y in zip(loop, loop[1:] + loop[:1]) if max(p[x, 2], p[y, 2]) < -.05]; groups[0] = np.r_[groups[0], grow(a, 'body', E, ((lambda q: [q[0] * .8, q[1] + .004, -.045 + (q[2] + .045) * .8], 0, -.4),), (3, 4))]
def plain(a, groups):
    """Where a jacket always lay over these trousers nobody has painted them. The cloth below goes on there, mirrored."""
    ids = np.unique(a['body.f'][groups[2]]); y, u = a['body.p'][ids, 1], a['body.u']; top = ids[y > .87]; k = ids[(y > .5) & (y < .86)]; m = np.polyfit(a['body.p'][k, 1], u[k, 1], 1)[0]; u[top, 1] -= 2 * m * (a['body.p'][top, 1] - .87); print('plain', round(m, 2), len(top), end=' ')
def bare(a, tri, then):
    """A second strap that is painted on the shoulders is painted over with skin."""
    t = tri[(a['body.p'][a['body.f'][tri]][..., 1] > 1.18).all(1)]; u = a['body.u'][a['body.f'][t]]
    def change(rgb):
        rgb = then(rgb); H = rgb.shape[0]; M = np.zeros((H, H), np.uint8); [cv2.fillPoly(M, [x], 1) for x in (np.stack([u[..., 0], 1 - u[..., 1]], -1) * H).astype(np.int32)]; bad = (M > 0) & (rgb[..., 0] - rgb[..., 2] < 34); return cv2.inpaint(rgb.astype(np.uint8), cv2.dilate(bad.astype(np.uint8), np.ones((11, 11))) & M, 9, cv2.INPAINT_TELEA).astype(np.float32)
    return change
def facing(a, tri):
    """Directions of cloth that never saw light before are worked out from its shape."""
    p, f = a['body.p'], a['body.f'][tri]; _, at = np.unique(np.round(p * 2000).astype(int), axis=0, return_inverse=True); at = at.ravel(); n = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); N = np.zeros((at.max() + 1, 3)); [np.add.at(N, at[f[:, k]], n) for k in range(3)]; ids = np.unique(f); g = N[at[ids]]; g /= np.linalg.norm(g, axis=1, keepdims=True) + 1e-12
    old = a['body.n'][ids]; d = (g * old).sum(1); bad = d < .5; a['body.n'][ids[bad]] = g[bad]; print('facing', int(bad.sum()), len(ids), round(float(np.median(d)), 2), end=' ')
def level(a, tri, size, one=False):
    """Painted-in shade of hair or of a coat that is not there any more, and prints in two shades, are evened out; small folds stay. Returns the change for the picture."""
    u = a['body.u'][a['body.f'][tri]].copy(); M = np.zeros((1024, 1024), np.uint8); q = (np.stack([u[..., 0] % 1, 1 - u[..., 1] % 1], -1) * 1024 * 16).round().astype(np.int32)
    for t in q: cv2.fillPoly(M, [t], 255, shift=4)
    def change(rgb):
        h, w = rgb.shape[:2]; m = cv2.resize(M, (w, h)).astype(np.float32) / 255; rgb = rgb.astype(np.float32); L = rgb.mean(2) + 2; k = size * w / 1024; B = cv2.GaussianBlur(L * m, (0, 0), k) / (cv2.GaussianBlur(m, (0, 0), k) + 1e-3); t = np.median(L[m > .5]); f = np.clip(t / np.maximum(B, 4), .5, 5); m = cv2.dilate(m, np.ones((9, 9)))
        if one: C = np.median(rgb[cv2.erode(m, np.ones((15, 15))) > .5], 0); rgb = rgb * (1 - m[..., None]) + (L / C.mean())[..., None] * C * m[..., None]  # one colour all over
        f = np.maximum(f, .74 * t / L) if one else f; return np.clip(rgb * (1 + (f - 1) * m)[..., None], 0, 255)
    return change
def cover(a, groups):
    """Skin under a sleeve is left out, so that it cannot come through when the arm bends."""
    f, p = a['body.f'], a['body.p']; j, w = a['body.j'], a['body.w']; up = np.array([w[i][np.isin(j[i], [KEEP.index(k) for k in ('L UpperArm', 'R UpperArm', 'L Forearm', 'R Forearm')])].sum() for i in range(len(j))]); g = groups[0]; q = g[(up[f[g]] > .6).all(1)]
    if not len(q): return
    T = p[f[q]]; T = np.r_[T, (T + T[:, [1, 2, 0]]) / 2].reshape(-1, 3); far = []
    for s in (-1, 1):  # the shortest side of the opening counts: a sleeve is often cut higher under the arm
        A = T[(T[:, 0] * s > 0)]; x = np.abs(A[:, 0]); c = A[x > x.max() - .06][:, 1:].mean(0); k = np.floor((np.arctan2(*(A[:, 1:] - c).T) / np.pi + 1) * 6).astype(int) % 12; far += [x[k == i].max() for i in range(12) if (k == i).any()]
    end = min(far); b = groups[1]; x = np.abs(p[f[b]][..., 0]); hide = (x.max(1) < end - .035) & (up[f[b]] > .5).all(1); groups[1] = b[~hide]; print('cover', round(float(end), 2), int(hide.sum()), end=' ')
def yoke(a, groups, d):
    """This kameez was made to be worn under a wide scarf and has no cloth over chest and shoulders. So its upper part comes from a blouse, with long narrow sleeves, all in the cloth of the kameez, joined at the waist where a tailor would do it too."""
    U = islands(d); q = d['body.p'][d['body.f']]; f = d['body.f'][(U == 2) & (q[..., 1].min(1) > .99) | np.isin(U, (1, 13))]; ids = np.unique(f); at = np.full(len(d['body.p']), -1); at[ids] = np.arange(len(ids)); arm = np.zeros(len(d['body.p']), bool); arm[np.unique(d['body.f'][np.isin(U, (1, 13))])] = True; T = d['body.p'][d['body.f'][U == 2]]
    lo = clip(a, groups[0][~np.isin(islands(a)[groups[0]], (1, 12))], lambda q: 1.075 - q[:, 1]); p = a['body.p']; L = [l for l in rims(a, 'body', lo) if np.mean([p[i, 1] for e in l for i in e]) > 1.0 and len(l) > 5]; print('yoke', [len(l) for l in L], end=' '); mine = np.unique(a['body.f'][lo])
    for l in L:
        rim = np.array(sorted({i for e in l for i in e})); R = p[rim].copy(); q, n = nearest(R, T); move = q + n * .006 - R; D = np.sqrt(((p[mine][:, None] - R[None]) ** 2).sum(2)); w = np.exp(-(D / .03) ** 2) + 1e-9; k = np.clip(1 - D.min(1) / .2, 0, 1); k = k * k * (3 - 2 * k); p[mine] += (w @ move) / w.sum(1, keepdims=True) * k[:, None]; p[rim] = R + move
    b = len(p); v = d['body.p'][ids] + d['body.n'][ids] * np.where(arm[ids], .004 + np.clip(np.abs(d['body.p'][ids][:, 0]) - .3, 0, .24) * .035, 0)[:, None]; x, y, z = v.T; u = np.c_[.5 + x * .145, 1 - (.07 + (1.48 - y) * .42 + z * .1)]
    for key, x in zip('pnujw', (v, d['body.n'][ids], u, d['body.j'][ids], d['body.w'][ids])): a[f'body.{key}'] = np.r_[a[f'body.{key}'], x]
    a['body.f'] = np.r_[a['body.f'], at[f] + b]; groups[0] = np.r_[lo, np.arange(len(a['body.f']) - len(f), len(a['body.f']))]
RY, RS, RN, RA = .34, .03, 43, 32  # lowest row, step, rows, angles
def ring(a, groups, sex):
    """How far a top stands off the middle of the body: 43 heights x 32 directions, 1.5 mm steps, 0 where there is no cloth. Trousers are kept inside of it, a vest lies on it."""
    f = a['body.f'][np.r_[groups[0], groups[1]]]; j, w = a['body.j'], a['body.w']; arm = np.array([w[i][np.isin(j[i], list(ARM))].sum() for i in range(len(j))]); f = f[(arm[f] > .5).sum(1) == 0]; P = a['body.p'][f]; R = np.zeros((RN, RA)); g = np.linspace(0, 1, 13); uu, vv = np.meshgrid(g, g); k = uu + vv <= 1; b = np.c_[1 - uu[k] - vv[k], uu[k], vv[k]]
    q = np.einsum('bk,tkd->tbd', b, P).reshape(-1, 3); r = np.hypot(q[:, 0], q[:, 2] - CZ[sex]); A = np.round(np.arctan2(q[:, 0], q[:, 2] - CZ[sex]) / (2 * np.pi) * RA).astype(int) % RA; Y = np.round((q[:, 1] - RY) / RS).astype(int); ok = (Y >= 0) & (Y < RN); np.maximum.at(R, (Y[ok], A[ok]), r[ok])
    # and how high it is over the shoulders: 21 places across, 17 from the back to the front, 2 cm apart, 1.5 mm steps above 1.3 m
    T = np.zeros((21, 17)); X = np.round((q[:, 0] + .2) / .02).astype(int); Z = np.round((q[:, 2] - CZ[sex] + .16) / .02).astype(int); ok = (X >= 0) & (X < 21) & (Z >= 0) & (Z < 17); np.maximum.at(T, (X[ok], Z[ok]), q[ok, 1])
    return np.r_[np.clip(np.round(R / .0015), 0, 255).ravel(), np.clip(np.round((T - 1.3) / .0015), 0, 255).ravel()].astype(np.uint8)
def main():
    only = sys.argv[1:] == ['mesh']; bodies = sys.argv[1:] == ['bodies']; hair = sys.argv[1:] == ['hair']; only |= hair  # 'mesh' leaves the pictures alone, 'bodies' makes only those of the clothes
    for sex, B in ((0, MB), (1, FB)):
        for id, (av, rects, ch) in B.items():
            a = dict(np.load(f'/home/claude/dz/people/{av}.npz')); g, skin = split(a, id, tex(av, 'body')[:, :, :3]); own = dict(np.load(f"/home/claude/dz/people/{'Female_Adult_08' if id == 'fkameez' else av}.npz")); [yoke(a, g, own) for _ in [0] if id == 'fkameez']; [nape(a, g) for _ in [0] if id in ('ftee', 'fkameez')]; [plain(a, g) for _ in [0] if 'camo' in id]; ch = level(a, g[dict(ftee=0, sando=0, ftank=0, fkameez=2)[id]], dict(ftee=14, sando=9, ftank=16, fkameez=9)[id], id == 'fkameez') if id in ('ftee', 'sando', 'ftank', 'fkameez') else ch; ch = bare(a, g[1], ch) if id == 'ftank' else ch; collar(a, own, g, tex('Female_Adult_08' if id == 'fkameez' else av, 'head')[:, :, :3], tex(av, 'body')[:, :, :3], id not in ('ftee', 'fkameez')); cover(a, g); r = ring(a, g, sex); pic = paint(tex(av, 'body')[:, :, :3].copy(), rects).astype(np.float32); m = bright(a, g, ch(pic) if ch else pic); waist(a, g, sex); facing(a, g[2]); print(id, [len(x) for x in g], end=' '); add(id, sex, 'body', a, 'body', g, 'b-' + id, extra=dict(r=put(r), m=m))
            if not only:
                texture('b-' + id, av, 'body', rects, ch, alpha=skin)
    for sex, B in ((0, MH), (1, FH)):
        for id, av in B.items():
            a = dict(np.load(f'/home/claude/dz/people/{av}.npz')); [neck(a, sex, tex(av, 'head')[:, :, :3]) for _ in [0] if id != 'ayesha']; [scarf(a) for _ in [0] if id == 'ayesha']; add(id, sex, 'head', a, 'head', [np.arange(len(a['head.f']))], 'h-' + id, (1, .3, .08))
            if not only and not bodies: texture('h-' + id, av, 'head')
            if 'opacity.f' in a and id != 'ayesha':
                add(id, sex, 'hair', a, 'opacity', [np.arange(len(a['opacity.f']))], 'o-' + id, (1, .5, .5))
                if hair or not only and not bodies: t = bleed(tex(av, 'opacity')); im = cv2.resize(np.dstack([t[:, :, 2], t[:, :, 1], t[:, :, 0], t[:, :, 3]]), (512, 512), interpolation=cv2.INTER_AREA); ktx(im, f'{OUT}/people/o-{id}.c.ktx2', True, 150)
    if only or bodies: old = json.load(open(f'{OUT}/people.json')) if os.path.exists(f'{OUT}/people.json') else {}; texs.extend(t for t in old.get('tex', []) if t['n'] not in {x['n'] for x in texs})
    j = json.dumps(dict(parts=parts, tex=texs)).encode(); j += b' ' * (-(len(j) + 4) % 8); open(f'{OUT}/people.bin.gz', 'wb').write(gzip.compress(struct.pack('<I', len(j)) + j + blob, 9)); json.dump(dict(tex=texs), open(f'{OUT}/people.json', 'w'))
    print(len(parts), 'parts', os.path.getsize(f'{OUT}/people.bin.gz') // 1024, 'KB; pictures', sum(os.path.getsize(f'{OUT}/people/{f}') for f in os.listdir(f'{OUT}/people')) // 1024, 'KB')
main()
