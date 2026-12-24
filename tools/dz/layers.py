"""Surface layers of the town: one texture array for colour + roughness, one for normals. Writes the KTX2 files and shared list src/dz/layers.json."""
import cv2, json, subprocess, os, numpy as np
KTX = os.path.expanduser('/home/claude/dz/ktx/bin/ktx'); OUT = '/home/claude/tash-adda/dzpack'
# name, material, metres per repeat, options: gray = keep only the light and dark so any tint works, sat, gain, rough
L = [('plaster', 'acg_painted_plaster_006', 2.6, {}), ('yellow', 'th_yellow_plaster', 3, {}), ('oldbrick', 'th_red_brick_plaster_patch_002', 2.6, {}), ('worn', 'th_wall_bricks_plaster', 2.4, {}), ('crumb', 'th_rough_plaster_broken', 2.8, {}),
     ('cement', 'th_grey_plaster_002', 3, {}), ('greenp', 'acg_painted_plaster_010', 2.4, dict(sat=.8)), ('brick', 'th_brick_wall_006', 2.3, dict(sat=.85, gain=.85)), ('conc', 'th_concrete_layers_002', 2.6, {}), ('slab', 'th_dirty_concrete', 3.6, {}), ('mossy', 'ms_concrete_036__moss_002', 3, dict(sat=.45, gain=.85)),
     ('tin', 'th_corrugated_iron', 2, {}), ('rusttin', 'cgbc_rusty_corrugated_metal_panel_001', 2, {}), ('rust', 'th_rusty_metal_sheet', 2, dict(sat=.9)), ('shutter', 'th_painted_metal_shutter', 1.8, dict(gray=1, gain=1.2)), ('pmetal', 'th_green_metal_rust', 2, dict(gray=1, gain=2.4)),
     ('plank', 'th_weathered_brown_planks', 1.8, {}), ('peel', 'th_wood_peeling_paint_weathered', 1.4, {}), ('bplank', 'th_blue_painted_planks', 1.6, dict(gray=1, gain=1.6)), ('wood', 'acg_wood_049', 1.2, {}), ('bamboo', 'st_bamboo_fence_001', 1.2, {}), ('mat', 'acg_wicker_010_a', .9, dict(sat=.8)),
     ('thatch', 'th_thatch_roof_angled', 1.6, dict(tint=(1.25, 1.05, .78))), ('mosaic', 'th_floor_tiles_006', 2, {}), ('floor', 'th_scuffed_cement', 2.6, dict(sat=.5)), ('rtile', 'th_roof_009', 2, {}), ('sack', 'acg_fabric_061', .5, dict(tint=(1.1, .95, .72))), ('check', 'check', .5, {}),
     ('bark', 'th_bark_willow_002', 1, {}), ('palmbark', 'acg_bark_012', 1, dict(sat=.45)), ('bamgreen', 'acg_bamboo_001_a', .8, dict(sat=.7, gain=.75)), ('marble', 'acg_marble_012', 2.4, {}), ('asphalt', 'th_asphalt_002', 3, dict(gain=.95)), ('soling', 'th_short_bricks_floor', 2, {}),
     ('soil', 'dz_soil', 3, {}), ('grass', 'dz_leaf', 3, dict(sat=.85, gain=.85)), ('mud', 'dz_mud', 3, dict(gain=.95)), ('sand', 'dz_sand', 4, dict(sat=.55, gain=.8)), ('ballast', 'ms_gravel_022__grass_002', 2, dict(sat=.5)), ('pave', 'th_square_floor_patern_001', 2, {}),
     ('white', 'th_white_plaster_002', 3, dict(gray=1, gain=1.25)), ('field', 'dz_field', 3, {}), ('cloth', 'acg_fabric_030', .5, dict(gray=1, gain=2.0)), ('path', 'dz_path', 3, dict(sat=.7)), ('sign0', 'sign0', 1, dict(flat=.55)), ('sign1', 'sign1', 1, dict(flat=.55)), ('sign2', 'sign2', 1, dict(flat=.55)), ('post', 'sign3', 1, dict(flat=.85)), ('glass', (30, 38, 40), 1, dict(flat=.06)), ('dark', (34, 34, 36), 1, dict(flat=.8))]
def check():
    n = 1024; k = 64; g = np.full((n, n), 235.); t = np.arange(n) % (2 * k) < k
    g[t] -= 62; g[:, t] -= 62; g[(np.arange(n) % k) < 5] = 250; g[:, (np.arange(n) % k) < 5] = 250
    w = ((np.add.outer(np.arange(n), np.arange(n)) % 6) < 3) * 9.; g = g - w; c = np.dstack([g] * 3).clip(0, 255).astype(np.uint8)
    return c, np.full((n, n, 3), (255, 128, 128), np.uint8), np.full((n, n), 225, np.uint8)
def build(size, nsize, q):
    os.makedirs('lay', exist_ok=True); os.makedirs(OUT, exist_ok=True); A, N, info = [], [], []
    for i, (name, src, m, o) in enumerate(L):
        if src == 'check': c, n, r = check()
        elif 'flat' in o: c = np.full((1024, 1024, 3), src[::-1], np.uint8) if isinstance(src, tuple) else cv2.imread(f'mats/{src}.c.png'); n = np.full((1024, 1024, 3), (255, 128, 128), np.uint8); r = np.full((1024, 1024), int(o['flat'] * 255), np.uint8)
        else: c, n, r = (cv2.imread(f'mats/{src}.{k}.png', f) for k, f in (('c', 1), ('n', 1), ('r', 0)))
        c = c.astype(np.float32); g = c @ np.float32([.114, .587, .299])
        if o.get('gray'): c = np.dstack([g] * 3)
        if 'sat' in o: c = g[:, :, None] + (c - g[:, :, None]) * o['sat']
        c = c * o.get('gain', 1) * np.float32(o.get('tint', (1, 1, 1))[::-1]); c = c.clip(0, 255).astype(np.uint8)
        im = cv2.resize(np.dstack([c, r]), (size, size), interpolation=cv2.INTER_AREA); cv2.imwrite(f'lay/a{i}.png', im)
        n = cv2.resize(n, (nsize, nsize), interpolation=cv2.INTER_AREA); x, y = n[:, :, 2], n[:, :, 1]; cv2.imwrite(f'lay/n{i}.png', np.dstack([x, x, x, y]))
        lin = (im[:, :, :3].reshape(-1, 3).mean(0)[::-1] / 255) ** 2.2; info.append(dict(n=name, m=m, avg=[round(float(v), 3) for v in lin]))
    k = len(L); json.dump(info, open('/home/claude/tash-adda/shared/dz/layers.json', 'w'), indent=0)
    for f, out, fmt, tf in ((f'a', 'town-color.ktx2', 'R8G8B8A8_SRGB', 'srgb'), ('n', 'town-normal.ktx2', 'R8G8B8A8_UNORM', 'linear')):
        subprocess.run([KTX, 'create', '--format', fmt, '--assign-oetf', tf, '--layers', str(k), '--generate-mipmap', '--encode', 'basis-lz', '--threads', '1', '--clevel', '1', '--qlevel', str(q)] + (['--no-endpoint-rdo', '--no-selector-rdo'] if f == 'n' else []) + [f'lay/{f}{i}.png' for i in range(k)] + [f'{OUT}/{out}'], check=True)
    print(k, 'layers', {f: os.path.getsize(f'{OUT}/{f}') // 1024 for f in os.listdir(OUT)})
if __name__ == '__main__': build(1024, 512, 140)
