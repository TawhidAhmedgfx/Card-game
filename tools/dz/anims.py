"""Moves CC0 motions (Mesh2Motion / Quaternius) onto the Rocketbox skeleton. Every bone rests without rotation, so a pose is only the turn away from rest.
   Output: dzpack/motion.bin.gz = header json + int16 quaternions (x y z w) per frame and bone + int16 hip offsets (mm)."""
import sys, json, struct, numpy as np
sys.path.insert(0, '/home/claude/dz'); from glb import Glb
P = np.load('/home/claude/dz/people/Male_Adult_08.npz'); PF = np.load('/home/claude/dz/people/Female_Adult_08.npz')
KEEP = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [f'{s} {b}' for s in 'LR' for b in ['Clavicle', 'UpperArm', 'Forearm', 'Hand'] + [f'Finger{i}{j}' for i in range(5) for j in ('', '1', '2')] + ['Thigh', 'Calf', 'Foot', 'Toe0']]
PAR = {'Pelvis': None, 'Spine': 'Pelvis', 'Spine1': 'Spine', 'Spine2': 'Spine1', 'Neck': 'Spine2', 'Head': 'Neck'}
SRC = {'Pelvis': 'pelvis', 'Spine': 'spine_01', 'Spine1': 'spine_02', 'Spine2': 'spine_03', 'Neck': 'neck_01', 'Head': 'head'}
FN = ['thumb', 'index', 'middle', 'ring', 'pinky']
for s, t in (('L', 'l'), ('R', 'r')):
    for a, p, q in (('Clavicle', 'Spine2', 'clavicle'), ('UpperArm', f'{s} Clavicle', 'upperarm'), ('Forearm', f'{s} UpperArm', 'lowerarm'), ('Hand', f'{s} Forearm', 'hand'), ('Thigh', 'Pelvis', 'thigh'), ('Calf', f'{s} Thigh', 'calf'), ('Foot', f'{s} Calf', 'foot'), ('Toe0', f'{s} Foot', 'ball')):
        PAR[f'{s} {a}'] = p; SRC[f'{s} {a}'] = f'{q}_{t}'
    for i in range(5):
        for j, e in enumerate(('', '1', '2')): PAR[f'{s} Finger{i}{e}'] = f'{s} Hand' if j == 0 else f'{s} Finger{i}{("", "1")[j - 1]}'; SRC[f'{s} Finger{i}{e}'] = f'{FN[i]}_0{j + 1}_{t}'
NEXT = {'Clavicle': 'UpperArm', 'UpperArm': 'Forearm', 'Forearm': 'Hand', 'Hand': 'Finger2', 'Thigh': 'Calf', 'Calf': 'Foot'}
def qm(q):
    x, y, z, w = np.moveaxis(q / np.linalg.norm(q, axis=-1, keepdims=True), -1, 0)
    return np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1).reshape(q.shape[:-1] + (3, 3))
def mq(m):
    w = np.sqrt(np.maximum(0, 1 + m[..., 0, 0] + m[..., 1, 1] + m[..., 2, 2])) / 2; x = np.sqrt(np.maximum(0, 1 + m[..., 0, 0] - m[..., 1, 1] - m[..., 2, 2])) / 2; y = np.sqrt(np.maximum(0, 1 - m[..., 0, 0] + m[..., 1, 1] - m[..., 2, 2])) / 2; z = np.sqrt(np.maximum(0, 1 - m[..., 0, 0] - m[..., 1, 1] + m[..., 2, 2])) / 2
    x = np.copysign(x, m[..., 2, 1] - m[..., 1, 2]); y = np.copysign(y, m[..., 0, 2] - m[..., 2, 0]); z = np.copysign(z, m[..., 1, 0] - m[..., 0, 1]); q = np.stack([x, y, z, w], -1); return q / np.linalg.norm(q, axis=-1, keepdims=True)
def minrot(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b; k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + k + k @ k / (1 + c)
def frame(a, b): x = a / np.linalg.norm(a); z = np.cross(x, b); z /= np.linalg.norm(z); return np.stack([x, np.cross(z, x), z], 1)
class Clip:
    def __init__(s, f, fps):
        g = Glb(f'/home/claude/dz/anims/{f}.glb'); J = g.j; N = J['nodes']; an = J['animations'][0]; s.par = {c: i for i, n in enumerate(N) for c in n.get('children', [])}; s.id = {n['name']: i for i, n in enumerate(N)}
        T = max(g.acc(x['input'])[-1][0] for x in an['samplers']); n = max(1, round(T * fps)); s.t = np.linspace(0, T, n + 1); s.T = T; F = len(s.t)
        q = {i: np.tile(np.array(m.get('rotation', [0, 0, 0, 1.])), (F, 1)) for i, m in enumerate(N)}; p = {i: np.tile(np.array(m.get('translation', [0, 0, 0.])), (F, 1)) for i, m in enumerate(N)}
        s.rq = {i: v[0].copy() for i, v in q.items()}; s.rp = {i: v[0].copy() for i, v in p.items()}
        for c in an['channels']:
            sm = an['samplers'][c['sampler']]; ti = g.acc(sm['input'])[:, 0]; v = g.acc(sm['output']); i = c['target']['node']; path = c['target']['path']
            if sm.get('interpolation') == 'CUBICSPLINE': v = v[1::3]
            if path == 'scale': continue
            if path == 'rotation':
                for k in range(1, len(v)):
                    if v[k] @ v[k - 1] < 0: v[k] = -v[k]
            r = np.stack([np.interp(s.t, ti, v[:, k]) for k in range(v.shape[1])], 1)
            if path == 'rotation': q[i] = r / np.linalg.norm(r, axis=1, keepdims=True)
            else: p[i] = r
        s.q, s.p = q, p; s.wr, s.wp = {}, {}; s.br, s.bp = {}, {}
        for i in range(len(N)): s.world(i)
    def world(s, i):
        if i in s.wr: return
        r, t, br, bt = qm(s.q[i]), s.p[i], qm(s.rq[i]), s.rp[i]
        if i in s.par:
            k = s.par[i]; s.world(k); s.wp[i] = s.wp[k] + np.einsum('fij,fj->fi', s.wr[k], t); s.wr[i] = s.wr[k] @ r; s.bp[i] = s.bp[k] + s.br[k] @ bt; s.br[i] = s.br[k] @ br
        else: s.wp[i], s.wr[i], s.bp[i], s.br[i] = t, r, bt, br
def retarget(c, bones=P['bones']):
    h = {k: bones[i] for i, k in enumerate(KEEP)}; S = lambda k: c.bp[c.id[SRC[k]]]; A = {}
    for k in KEEP:
        s, _, b = k.partition(' ')
        if not b or b in ('Foot', 'Toe0'): A[k] = np.eye(3); continue
        if b == 'Hand':  # along the middle finger, across the knuckles
            A[k] = frame(S(f'{s} Finger2') - S(k), S(f'{s} Finger1') - S(f'{s} Finger4')) @ frame(h[f'{s} Finger2'] - h[k], h[f'{s} Finger1'] - h[f'{s} Finger4']).T; continue
        nx = f'{s} {NEXT[b]}' if b in NEXT else None if len(b) == 8 and b[-1] == '2' else k + '1' if len(b) == 7 else k[:-1] + '2'
        base = A[PAR[k]] if PAR[k] and b not in ('Clavicle', 'Thigh') else np.eye(3)
        A[k] = base if nx is None or nx not in h else minrot(base @ (h[nx] - h[k]), S(nx) - S(k)) @ base
    D = {k: c.wr[c.id[SRC[k]]] @ c.br[c.id[SRC[k]]].T @ A[k] for k in KEEP}
    loc = np.stack([mq(D[k] if PAR[k] is None else np.swapaxes(D[PAR[k]], 1, 2) @ D[k]) for k in KEEP], 1)
    hip = c.wp[c.id['pelvis']] - c.bp[c.id['pelvis']]; hip = hip * (h['Pelvis'][1] / c.bp[c.id['pelvis']][1]); return loc, hip, D
def feet(D, hip, bones):
    """Heights and forward places of both feet, to find how fast the body moves over the ground."""
    h = {k: bones[i] for i, k in enumerate(KEEP)}; out = []
    for s in 'LR':
        p = h['Pelvis'] + hip; pr = 'Pelvis'
        for b in ('Thigh', 'Calf', 'Foot', 'Toe0'): k = f'{s} {b}'; p = p + np.einsum('fij,j->fi', D[pr], h[k] - h[pr]); pr = k
        out.append(p)
    return out
# name in the game, file, loops, frames per second, options (hold = body stays on its place)
import os; HERE = os.path.dirname(os.path.abspath(__file__)); LIST, OUT = (sys.argv[1:3] + ['anims.txt', 'motion.bin.gz'])[:2] if len(sys.argv) > 2 else ('anims.txt', 'motion.bin.gz')  # python3 anims.py emotes.txt emotes.bin.gz makes the second file
G = [l.split() for l in open(f'{HERE}/{LIST}') if l.strip() and l[0] != '#']
def main():
    head, blob = [], b''
    for n, f, loop, fps in G:
        c = Clip(f, float(fps)); loc, hip, D = retarget(c); hip = hip.copy(); speed = 0
        if loop == 'walk':
            ft = feet(D, hip, P['bones']); v = []
            for p in ft:
                d = np.gradient(p, c.t, axis=0); low = p[:, 1] < p[:, 1].min() + 0.035; v += list(np.hypot(d[low, 0], d[low, 2]))
            speed = float(np.median(v))
        for k in range(1, len(loc)): f_ = np.sign((loc[k] * loc[k - 1]).sum(1)); loc[k] *= np.where(f_ == 0, 1, f_)[:, None]
        q = (loc * 32767).round().astype('<i2'); h = (hip * 1000).round().clip(-32000, 32000).astype('<i2')
        head.append(dict(n=n, t=round(c.T, 3), f=len(c.t), loop=int(loop in ('loop', 'walk')), v=round(speed, 2), o=len(blob))); blob += q.tobytes() + h.tobytes(); print(n, round(c.T, 2), len(c.t), round(speed, 2), 'hip', hip.min(0).round(2), hip.max(0).round(2))
    j = json.dumps(dict(bones=KEEP, parent=[KEEP.index(PAR[k]) if PAR[k] else -1 for k in KEEP], male=P['bones'].round(4).tolist(), female=PF['bones'].round(4).tolist(), clips=head)).encode(); j += b' ' * (-(len(j) + 4) % 8)
    import gzip; open(f'{HERE}/../../dzpack/{OUT}', 'wb').write(gzip.compress(struct.pack('<I', len(j)) + j + blob, 9)); print(len(blob) // 1024, 'KB')
if __name__ == '__main__': main()
