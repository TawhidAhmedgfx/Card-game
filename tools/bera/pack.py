"""The pictures of look.py and bake.py -> dzpack/bera/*.ktx2: a stack of all surfaces, a stack of their relief (x, y, roughness), signs, bars, props, sky."""
import cv2, numpy as np, os, subprocess, sys, urllib.request
P = '/home/claude/cob/pic/'; O = '/home/claude/tash-adda/dzpack/bera/'; K = '/home/claude/dz/ktx/bin/ktx'; os.makedirs(O, exist_ok=True); T = '/tmp/berapack/'; os.makedirs(T, exist_ok=True)
L = ['p_cream', 'p_lime', 'p_teal', 'p_orange', 'p_pink', 'p_yellow', 'p_white', 'p_blue', 'brick', 'dplaster', 'conc', 'conc2', 'road', 'pave', 'shutter', 'wood', 'metal', 'tin', 'flat', 'glass', 'grass', 'soil', 'bark', 'straw']
def run(a, *f, n=0, q=170, srgb=True, lin=False): subprocess.run([K, 'create', *(['--format', 'R8G8B8A8_SRGB' if srgb == 'a' else 'R8G8B8_SRGB', '--assign-oetf', 'srgb', '--encode', 'basis-lz', '--clevel', '2', '--qlevel', str(q)] if not lin else ['--format', 'R8G8B8_UNORM', '--assign-oetf', 'linear', '--encode', 'uastc', '--uastc-quality', '1', '--uastc-rdo', '--uastc-rdo-l', '1.5', '--zstd', '18']), '--generate-mipmap', '--threads', '2', *(['--layers', str(n)] if n else []), *f, O + a], check=True); print(a, os.path.getsize(O + a) // 1024, 'KB')
C, N = [], []
for m in L:
    S = 1024; c = cv2.imread(P + m + '.png') if os.path.exists(P + m + '.png') else np.full((S, S, 3), 255 if m == 'flat' else 40, np.uint8); cv2.imwrite(T + m + '.png', cv2.resize(c, (S, S), interpolation=cv2.INTER_AREA)); C.append(T + m + '.png')
    k = 'paint' if m.startswith('p_') else m; g = lambda s, d: cv2.resize(cv2.imread(P + k + s + '.png'), (512, 512), interpolation=cv2.INTER_AREA) if os.path.exists(P + k + s + '.png') else np.full((512, 512, 3), d, np.uint8); n, r = g('_n', (255, 128, 128)), g('_r', 18 if m == 'glass' else 170); cv2.imwrite(T + m + '_n.png', np.dstack([r[..., 1], n[..., 1], n[..., 2]])); N.append(T + m + '_n.png')
run('walls.ktx2', *C, n=len(L)); run('relief.ktx2', *N, n=len(L), lin=True)
cv2.imwrite(T + 'grill.png', cv2.imread(P + 'grill.png', -1)); run('grill.ktx2', T + 'grill.png', srgb='a', q=120); run('sign.ktx2', P + 'sign.png', q=200)
c = cv2.resize(cv2.imread(P + 'props.png'), (2048, 1640), interpolation=cv2.INTER_AREA); cv2.imwrite(T + 'props.png', c); run('props.ktx2', T + 'props.png', q=200)
n, r = cv2.imread(P + 'props_n.png'), cv2.imread(P + 'props_r.png'); cv2.imwrite(T + 'props_n.png', cv2.resize(np.dstack([r[..., 1], n[..., 1], n[..., 2]]), (1280, 1024), interpolation=cv2.INTER_AREA)); run('props_n.ktx2', T + 'props_n.png', lin=True)
