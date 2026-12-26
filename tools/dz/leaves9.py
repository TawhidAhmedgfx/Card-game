"""Leaves and grass since 3.9: the drawn sheet of leaves.py, clearer and brighter, softer inside, 1024 points. leaves9.py <sheet.png> <out.ktx2>"""
import sys, os, subprocess, cv2, numpy as np
a = cv2.imread(sys.argv[1], -1); rgb, al = a[:, :, :3], a[:, :, 3]; s = rgb.copy()
for _ in range(3): s = cv2.bilateralFilter(s, 9, 40, 6)
f = s.astype(np.float32) / 255; g = (f @ np.float32([.114, .587, .299]))[..., None]; k = np.clip(g, .004, 1) ** .66 * 1.16; f = g + (f - g) * 1.28; f = f * k / np.maximum(g, .004); green = np.clip((f[..., 1:2] - np.maximum(f[..., 0:1], f[..., 2:3])) * 5, 0, 1); f = f * (1 - green) + f * np.float32([.86, 1.06, .92]) * green
o = cv2.resize(np.dstack([(f * 255).clip(0, 255), al]).astype(np.uint8), (1024, 1024), interpolation=cv2.INTER_AREA); cv2.imwrite('/tmp/leaves9.png', o)
subprocess.run([os.environ.get('KTX', '/home/claude/dz/ktx/bin/ktx'), 'create', '--format', 'R8G8B8A8_SRGB', '--assign-oetf', 'srgb', '--generate-mipmap', '--encode', 'basis-lz', '--clevel', '2', '--qlevel', '160', '/tmp/leaves9.png', sys.argv[2]], check=True); print(os.path.getsize(sys.argv[2]) // 1024, 'KB')
b = np.float32([235, 205, 170]); q = lambda z: (z[:, :, :3] * (z[:, :, 3:] / 255.) + b * (1 - z[:, :, 3:] / 255.)).astype(np.uint8); cv2.imwrite('/tmp/leaves9.jpg', np.hstack([cv2.resize(q(a.astype(np.float32)), (800, 800)), cv2.resize(q(o.astype(np.float32)), (800, 800))]))
