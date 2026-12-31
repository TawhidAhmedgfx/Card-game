"""The photo look of the small grounds (4.0): the same people and leaves as leaves.py and people.py made them, not painted over, only small enough. Surfaces: paint.sh with the pictures of layers.py at 512 points -> dzpack/photo/walls.ktx2.
photo.py <pictures of people> <sheet of leaves> <out>"""
import sys, os, glob, subprocess, cv2, numpy as np
A, L, OUT = sys.argv[1:4]; KTX = os.environ.get('KTX', '/home/claude/dz/ktx/bin/ktx'); os.makedirs(OUT, exist_ok=True)
def pack(im, n, q):
    cv2.imwrite('/tmp/photo.png', im); subprocess.run([KTX, 'create', '--format', 'R8G8B8A8_SRGB', '--assign-oetf', 'srgb', '--generate-mipmap', '--encode', 'basis-lz', '--clevel', '2', '--qlevel', str(q), '/tmp/photo.png', f'{OUT}/{n}.ktx2'], check=True)
for f in sorted(glob.glob(f'{A}/*.c.png')):
    s = cv2.imread(f, -1); s = np.dstack([s[:, :, :3], s[:, :, 3] if s.shape[2] > 3 else np.full(s.shape[:2], 255, np.uint8)]); o = cv2.resize(s, (512, 512), interpolation=cv2.INTER_AREA).astype(np.float32)
    # smaller pictures look soft: the folds and the skin get their edge back
    b = cv2.GaussianBlur(o[:, :, :3], (0, 0), 1.1); o[:, :, :3] = np.clip(o[:, :, :3] + (o[:, :, :3] - b) * .55, 0, 255); pack(o.astype(np.uint8), os.path.basename(f)[:-4], 170)
s = cv2.resize(cv2.imread(L, -1), (1024, 1024), interpolation=cv2.INTER_AREA); s[:, :, :3] = np.clip((s[:, :, :3] / 255.) ** .80 * 262, 0, 255)  # a little lighter, or a crown in the shade is black
pack(s, 'leaves', 160); print(sum(os.path.getsize(f) for f in glob.glob(f'{OUT}/*.ktx2')) // 1024, 'KB')
