"""The close-up pictures, only for High and Ultra: relief (red, green), light and dark (blue), roughness (alpha), all as a difference from the middle grey, so far away they fade to nothing.
Made of free (CC0) pictures at their full sharpness, see matfine in the notes. Works in /home/claude/dz: fine/ -> lay/f*.png -> dzpack/fine/surface.ktx2
sharp.ktx2: the surfaces one sees most and which suffer most from strong packing, once more with a far better packing (38 instead of 28 dB). They take the places of the same surfaces in town-color.ktx2"""
import cv2, json, os, subprocess, numpy as np
KTX = '/home/claude/dz/ktx/bin/ktx'; OUT = '/home/claude/tash-adda/dzpack/fine'; N, W, SIZE = 1024, 220, 512
SHARP = ['cement', 'worn', 'brick', 'oldbrick', 'slab', 'plaster', 'soling', 'asphalt', 'white', 'crumb', 'mossy']  # the same list as in src/dz/town.ts
# picture, how much light and dark, relief, roughness; how wide the marks may be that stay (points)
L = [('acg_plaster_001', 3.4, 1.3, 1.2, 60), ('th_grey_plaster_002', 1.15, 1.2, 1, 40), ('th_granular_concrete', 1.1, 1.0, 1, 60), ('acg_wood_049', 1.1, 1.2, 1, 50), ('th_red_laterite_soil_stones', 1.15, .8, 1, 60), ('acg_asphalt_027_a', 1.3, 1.1, 1, 60), ('th_rusty_metal_sheet', .9, 2.2, 1.2, 40), ('acg_fabric_030', .8, .7, .8, 60), ('acg_leather_028', .9, 1.5, .8, 50)]
def tile(a):
    """the last rows and columns melt into the first"""
    a = a[:N + W, :N + W].astype(np.float32); k = np.linspace(0, 1, W, dtype=np.float32); k = k * k * (3 - 2 * k); u, v = np.sqrt(k), np.sqrt(1 - k)  # the grain stays equally strong where two pieces mix
    a[:W] = a[:W] * u[:, None, None] + a[N:N + W] * v[:, None, None]; a = a[:N]; a[:, :W] = a[:, :W] * u[None, :, None] + a[:, N:N + W] * v[None, :, None]; return a[:, :N]
def main():
    os.makedirs(OUT, exist_ok=True)
    for i, (n, kc, kn, kr, s) in enumerate(L):
        c, m, r = (cv2.imread(f'fine/{n}.{x}.png', f).astype(np.float32) for x, f in (('c', 1), ('n', 1), ('r', 0))); hp = lambda a: a - cv2.GaussianBlur(a, (0, 0), s)
        g = c @ np.float32([.114, .587, .299]); g = hp(np.log(g + 6)) * kc; d = np.dstack([hp(m[:, :, 2]) / 128 * kn, hp(m[:, :, 1]) / 128 * kn, g, hp(r) / 255 * kr]); d = tile(d); print(n, 'spread', d.reshape(-1, 4).std(0).round(3))
        d = cv2.resize(d, (SIZE, SIZE), interpolation=cv2.INTER_AREA) * 1.15; o = (d * .5 + .5).clip(0, 1) * 255; cv2.imwrite(f'lay/f{i}.png', o[:, :, [2, 1, 0, 3]].round().astype(np.uint8))
    subprocess.run([KTX, 'create', '--format', 'R8G8B8A8_UNORM', '--assign-oetf', 'linear', '--layers', str(len(L)), '--generate-mipmap', '--mipmap-wrap', 'wrap', '--encode', 'uastc', '--uastc-quality', '1', '--uastc-rdo', '--uastc-rdo-l', '1.2', '--zstd', '19', '--threads', '2'] + [f'lay/f{i}.png' for i in range(len(L))] + [f'{OUT}/surface.ktx2'], check=True)
    at = [l['n'] for l in json.load(open('/home/claude/tash-adda/shared/dz/layers.json'))]
    subprocess.run([KTX, 'create', '--format', 'R8G8B8A8_SRGB', '--assign-oetf', 'srgb', '--layers', str(len(SHARP)), '--generate-mipmap', '--mipmap-wrap', 'wrap', '--encode', 'uastc', '--uastc-quality', '1', '--uastc-rdo', '--uastc-rdo-l', '1.5', '--zstd', '20', '--threads', '2'] + [f'lay/a{at.index(n)}.png' for n in SHARP] + [f'{OUT}/sharp.ktx2'], check=True); print('sharp', os.path.getsize(f'{OUT}/sharp.ktx2') // 1024, 'KB')
    print(len(L), 'layers', os.path.getsize(f'{OUT}/surface.ktx2') // 1024, 'KB')
main()
