"""Packs people: meshes with three levels of detail (people.bin) and textures (people/*.ktx2). Source: Rocketbox, MIT."""
import sys, os, json, struct, gzip, subprocess, numpy as np, cv2
from PIL import Image
sys.path.insert(0, '/home/claude/dz'); from tga import tex
import meshoptimizer as mo
KTX = '/home/claude/dz/ktx/bin/ktx'; OUT = '/home/claude/tash-adda/dzpack'; os.environ['LD_LIBRARY_PATH'] = '/home/claude/dz/ktx/lib'
KEEP = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [f'{s} {b}' for s in 'LR' for b in ['Clavicle', 'UpperArm', 'Forearm', 'Hand'] + [f'Finger{i}{j}' for i in range(5) for j in ('', '1', '2')] + ['Thigh', 'Calf', 'Foot', 'Toe0']]
HAND = {i for i, k in enumerate(KEEP) if 'Hand' in k or 'Finger' in k}; FOOT = {i for i, k in enumerate(KEEP) if 'Foot' in k or 'Toe' in k}; LEG = {i for i, k in enumerate(KEEP) if 'Thigh' in k or 'Calf' in k}
# id: (avatar, rectangles to paint over (x y w h in 0..1), colour change)
def camo(rgb):
    """The grey digital pattern becomes our own green and brown one."""
    g = rgb @ np.float32([.3, .59, .11]); s = rgb.max(2) - rgb.min(2); f = s < 46; lo = cv2.GaussianBlur(g, (0, 0), 24); d = g - lo; P = np.float32([[38, 42, 28], [66, 74, 44], [104, 98, 62], [140, 130, 92]])
    k = np.digitize(d, [-16, -2, 13]); c = P[k] * (lo / 118)[:, :, None].clip(.45, 1.35); c = cv2.GaussianBlur(c, (0, 0), .8); return np.where(f[:, :, None], c, rgb * .75)
MB = {'tee': ('Male_Adult_09', [(.5, .56, .09, .1), (.08, .72, .06, .12)], None), 'panjabi': ('Male_Adult_15', [], None), 'camo': ('Military_Male_02', [(.13, .52, .13, .15), (.76, .52, .13, .15)], camo), 'tactical': ('Police_Male_04', [(.36, .48, .33, .13), (.1, .44, .1, .06), (.8, .44, .1, .06)], None),
      'vest': ('Male_Adult_05', [], None), 'shirt': ('Wood_Male_01', [], None), 'sando': ('Sports_Male_04', [], None), 'uniform': ('Police_Male_01', [(.1, .48, .1, .08), (.79, .47, .12, .1), (.39, .35, .24, .07)], None), 'heavy': ('Police_Male_02', [(.42, .23, .18, .1), (.38, .4, .12, .08)], None), 'jacket': ('Male_Adult_07', [], None), 'office': ('Male_Adult_08', [], None)}
FB = {'fkameez': ('Female_Adult_06', [], None), 'ftank': ('Sports_Female_02', [], None), 'fcamo': ('Military_Female_01', [(.12, .5, .13, .14), (.76, .5, .13, .14)], camo), 'ftee': ('Female_Adult_08', [(.42, .5, .16, .14)], None), 'fjacket': ('Female_Adult_07', [], None), 'fhoodie': ('Female_Adult_12', [(.5, .54, .12, .1)], None), 'fcoat': ('Female_Adult_09', [], None), 'fshirt': ('Female_Adult_01', [], None)}
MH = {'karim': 'Male_Adult_15', 'rafi': 'Male_Adult_17', 'sohel': 'Wood_Male_01', 'jalal': 'Police_Male_01', 'badhon': 'Male_Adult_09', 'tanim': 'Male_Adult_02', 'boro': 'Male_Adult_05', 'office': 'Male_Adult_08'}
FH = {'mim': 'Female_Adult_03', 'ayesha': 'Female_Adult_06', 'nila': 'Female_Adult_07', 'tuli': 'Female_Adult_08', 'runa': 'Female_Adult_12', 'shapla': 'Sports_Female_02'}
GEAR = {'helmet1': ('Military_Male_04', 'helmet', 0), 'helmet2': ('Police_Male_02', 'helmet', 0), 'rig': ('Military_Male_04', 'equipment', 0), 'belt': ('Police_Male_04', 'equipment', 0), 'fhelmet1': ('Military_Female_01', 'helmet', 1), 'frig': ('Military_Female_01', 'equipment', 1)}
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
    for x, y, w, h in rects:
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
def region(a, pre, f, size=2048):
    """The part of the picture these triangles use, a little wider."""
    m = np.zeros((size, size), np.uint8); u = a[f'{pre}.u']; q = np.c_[u[:, 0], 1 - u[:, 1]] * size; cv2.fillPoly(m, [q[t].astype(np.int32) for t in f], 1); return cv2.dilate(m, np.ones((9, 9))) > 0
def split(a, sex, old=False):
    f = a['body.f']; j, w, p, u = a['body.j'], a['body.w'], a['body.p'], a['body.u']; dom = np.take_along_axis(j, w.argmax(1)[:, None], 1)[:, 0]; g = np.zeros(len(f), int)
    for i, t in enumerate(f):
        d = [dom[x] for x in t]; x, y = u[t, 0].mean(), 1 - u[t, 1].mean(); yy = p[t, 1].mean(); side = x < .335 or x > .665; legs = side and (y < .45 if sex == 0 or old else y > .55)
        g[i] = 1 if sum(k in HAND for k in d) >= 2 else 3 if sum(k in FOOT for k in d) >= 2 or yy < .1 or (yy < .38 and not legs and sum(k in LEG for k in d) >= 2) else 2 if legs and sum(k in LEG or k == 0 for k in d) >= 2 else 0
    return [np.where(g == k)[0] for k in range(4)]
def waist(a, groups, sex):
    """Trousers get a hidden band that reaches up under any shirt."""
    f = a['body.f'][groups[2]]; p = a['body.p']; y = 1.0 if sex == 0 else 1.02; ids = np.unique(f); top = ids[p[ids, 1] > p[ids, 1].max() - .05]; uv = a['body.u'][top].mean(0); n = 20; t = np.linspace(0, 2 * np.pi, n + 1); rx, rz, cz = (.158, .112, .012) if sex == 0 else (.148, .108, -.02)
    ys = [p[ids, 1].max() - .06, 1.12 if sex == 0 else 1.1]; P, N, U, J, W, F = [], [], [], [], [], []
    for r, yy in enumerate(ys):
        s = 1 if r == 0 else .93
        for k in range(n + 1): P.append([np.sin(t[k]) * rx * s, yy, np.cos(t[k]) * rz * s + cz]); N.append([np.sin(t[k]), 0, np.cos(t[k])]); U.append(uv + [(k % 2) * .01, r * .01]); J.append([0, 1, 0, 0]); W.append([1 - r * .5, r * .5, 0, 0])
    for k in range(n): F += [[k, k + 1, k + n + 2], [k, k + n + 2, k + n + 1]]
    b = len(p); a['body.f'] = np.r_[a['body.f'], np.array(F) + b]
    for k, v in zip('pnujw', (P, N, U, J, W)): a[f'body.{k}'] = np.r_[a[f'body.{k}'], np.array(v)]
    groups[2] = np.r_[groups[2], np.arange(len(a['body.f']) - len(F), len(a['body.f']))]
def main():
    only = sys.argv[1:]  # 'mesh' leaves the pictures alone
    for sex, B in ((0, MB), (1, FB)):
        for id, (av, rects, ch) in B.items():
            a = dict(np.load(f'/home/claude/dz/people/{av}.npz')); g = split(a, sex, id == 'fcamo'); waist(a, g, sex); print(id, [len(x) for x in g], end=' '); add(id, sex, 'body', a, 'body', g, 'b-' + id)
            if not only:
                um = region(a, 'body', a['body.f'][g[1]]) | region(a, 'body', a['body.f'][np.array([i for i in range(len(a['body.f'])) if i in set(g[0]) | set(g[2])], int)]); texture('b-' + id, av, 'body', rects, ch, uvmask=um)
    for sex, B in ((0, MH), (1, FH)):
        for id, av in B.items():
            a = dict(np.load(f'/home/claude/dz/people/{av}.npz')); add(id, sex, 'head', a, 'head', [np.arange(len(a['head.f']))], 'h-' + id, (1, .3, .08))
            if not only: texture('h-' + id, av, 'head')
            if 'opacity.f' in a:
                add(id, sex, 'hair', a, 'opacity', [np.arange(len(a['opacity.f']))], 'o-' + id, (1, .5, .5))
                if not only: t = tex(av, 'opacity'); im = cv2.resize(np.dstack([t[:, :, 2], t[:, :, 1], t[:, :, 0], t[:, :, 3]]), (512, 512), interpolation=cv2.INTER_AREA); ktx(im, f'{OUT}/people/o-{id}.c.ktx2', True, 150)
    for id, (av, part, sex) in GEAR.items():
        a = dict(np.load(f'/home/claude/dz/people/{av}.npz')); add(id, sex, 'gear', a, part, [np.arange(len(a[f'{part}.f']))], 'g-' + id, (1, .35, .1))
        if not only: texture('g-' + id, av, part, (), camo if 'Military' in av else None, 512, alpha=np.zeros(tex(av, part).shape[:2]))
    if only: old = json.load(open(f'{OUT}/people.json')) if os.path.exists(f'{OUT}/people.json') else {}; texs.extend(old.get('tex', []))
    j = json.dumps(dict(parts=parts, tex=texs)).encode(); j += b' ' * (-(len(j) + 4) % 8); open(f'{OUT}/people.bin.gz', 'wb').write(gzip.compress(struct.pack('<I', len(j)) + j + blob, 9)); json.dump(dict(tex=texs), open(f'{OUT}/people.json', 'w'))
    print(len(parts), 'parts', os.path.getsize(f'{OUT}/people.bin.gz') // 1024, 'KB; pictures', sum(os.path.getsize(f'{OUT}/people/{f}') for f in os.listdir(f'{OUT}/people')) // 1024, 'KB')
main()
