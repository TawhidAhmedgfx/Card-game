"""Poly Haven sky 'kloofendal_48d_partly_cloudy_puresky' (CC0), turned until its sun stands where ours does -> dzpack/bera/sky.webp: the upper half, square root, 1 = 4"""
import cv2, numpy as np
h = cv2.imread('/home/claude/cob/hdr/sky.hdr', -1)[..., ::-1]; H, W, _ = h.shape; l = h.sum(2); y, x = np.unravel_index(l.argmax(), l.shape); S = np.array([.5274, .7478, .4032]); a = np.arctan2(S[2], S[0]) / (2 * np.pi) + .5
print('its sun', x / W, 90 - y / H * 180, 'ours', a, np.degrees(np.arcsin(S[1] / np.linalg.norm(S)))); h = np.roll(h, int(round(a * W - x)), 1)
u = h[:H // 2 + 40]; b = np.minimum(u, 6); o = np.sqrt(np.clip(cv2.resize(b, (2048, 512), interpolation=cv2.INTER_AREA) / 4, 0, 1)); cv2.imwrite('/home/claude/tash-adda/dzpack/bera/sky.webp', (o[..., ::-1] * 255 + .5).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 90]); print('mean', u.mean((0, 1)), (H // 2 + 40) / H)
