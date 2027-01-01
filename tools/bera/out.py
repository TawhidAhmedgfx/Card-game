# continues light.py: everything into bera/<ground>/map.bin.gz and light.webp (light of sky and bounce, square root, 1 = LS)
LS = 4.0; TS = 4.0; LAYER = ['p_cream', 'p_lime', 'p_teal', 'p_orange', 'p_pink', 'p_yellow', 'p_white', 'p_blue', 'brick', 'dplaster', 'conc', 'conc2', 'road', 'pave', 'shutter', 'wood', 'metal', 'tin', 'flat', 'glass', 'grass', 'soil', 'bark', 'straw']
DST = '/home/claude/tash-adda/dzpack/bera/' + GR + '/'; os.makedirs(DST, exist_ok=True); LO = np.array([-100, -2, -90], np.float32); SP = 200.0
root = lambda v, s: np.clip(np.sqrt(np.clip(v, 0, None) / s) * 255 + .5, 0, 255).astype(np.uint8)
def faces(parts, lm, li):
    P = np.concatenate([p[1] for p in parts]).reshape(-1, 3); U = np.concatenate([p[2] for p in parts]); U = (U - np.floor(U.min(1, keepdims=True))).reshape(-1, 2); T = np.concatenate([p[3] for p in parts]).reshape(-1, 3); Y = np.concatenate([np.full(len(p[1]) * 4, LAYER.index(p[0]) if p[0] in LAYER else 0) for p in parts]); q = P.reshape(-1, 4, 3); n = np.cross(q[:, 2] - q[:, 0], q[:, 3] - q[:, 1]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9; N = np.repeat(n, 4, 0)
    return dict(P=P, N=N, U=U, T=T, Y=Y, LU=lm.reshape(-1, 2) if lm is not None else np.zeros((len(P), 2)), L=li if li is not None else np.zeros((len(P), 3)), F=np.full(len(P), 255 if lm is not None else 0))
a, b = faces(big, LUV, None), faces(small, None, C1)
W_ = {k: np.concatenate([a[k], b[k]]) for k in a}; name = np.concatenate([np.repeat([p[0]] * len(p[1]), 4) for p in big] + [np.repeat([p[0]] * len(p[1]), 4) for p in small])
gr_ = D['grass']; gx_ = np.clip(((W_['P'][:, 0] + 38) / 2).round().astype(int), 0, 38); gz_ = np.clip(((W_['P'][:, 2] + 26) / 2).round().astype(int), 0, 26); W_['A'] = np.where(np.isin(name, ['soil', 'road']) & (np.abs(W_['P'][:, 1]) < .01), gr_[gz_, gx_], 0)
sets = {'sign': name == 'sign', 'grill': name == 'grill'}; sets['wall'] = ~(sets['sign'] | sets['grill']); blob = bytearray(); head = {'lo': LO.tolist(), 'span': SP, 'ls': LS, 'ts': TS, 'layers': LAYER, 'sun': SUN.tolist(), 'mesh': []}
def add(x):
    while len(blob) % 4: blob.append(0)
    o = len(blob); blob.extend(x.tobytes()); return [o, x.size]
def mesh(kind, P, N, U, T, Y, LU, L, F, idx, A=0):
    p = np.round((P - LO) / SP * 65535).astype(np.uint16); head['mesh'].append(dict(k=kind, n=len(P), p=add(np.hstack([p, Y[:, None].astype(np.uint16)])), nn=add(np.hstack([np.round(N * 127), F[:, None] // 255 * 127]).astype(np.int8)), u=add(np.round(U * 2048).clip(0, 65535).astype(np.uint16)), lu=add(np.round(LU * 65535).astype(np.uint16)), t=add(np.hstack([root(T, TS), np.broadcast_to(np.round((1 - np.asarray(A).reshape(-1, 1)) * 255), (len(P), 1)).astype(np.uint8)])), l=add(np.hstack([root(L, LS), np.full((len(P), 1), 255, np.uint8)])), i=add(idx.astype(np.uint16 if len(P) < 65536 else np.uint32)), lo=P.min(0).tolist(), hi=P.max(0).tolist()))
CX = [-200, -19, 0, 19, 200]; CZ = [-200, -8.7, 8.7, 200]
for k, s in sets.items():
    q = np.where(s)[0].reshape(-1, 4); c = W_['P'][q].mean(1)
    for x in range(4):
        for z in range(3):
            w = q[(c[:, 0] >= CX[x]) & (c[:, 0] < CX[x + 1]) & (c[:, 2] >= CZ[z]) & (c[:, 2] < CZ[z + 1])]
            if len(w): v = w.ravel(); n = len(w); mesh(k, *[W_[z_][v] for z_ in ('P', 'N', 'U', 'T', 'Y', 'LU', 'L', 'F')], (np.arange(n)[:, None] * 4 + [0, 1, 2, 0, 2, 3]).ravel(), W_['A'][v])
C2 = even(PP, PN, C2); tc = PP.reshape(-1, 3, 3).mean(1)
for x in range(4):
    for z in range(3):
        w = np.where((tc[:, 0] >= CX[x]) & (tc[:, 0] < CX[x + 1]) & (tc[:, 2] >= CZ[z]) & (tc[:, 2] < CZ[z + 1]))[0]
        if not len(w): continue
        v = (w[:, None] * 3 + [0, 1, 2]).ravel(); key = np.round(np.hstack([PP[v] * 400, PN[v] * 20, PU[v] * 4000])).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); g = v[first]; o = np.zeros(len(g)); mesh('prop', PP[g], PN[g], PU[g], np.ones((len(g), 3)), o, np.zeros((len(g), 2)), C2[g], o, inv.ravel())
h = json.dumps(head).encode(); h += b' ' * (-(len(h)) % 4); raw = struct.pack('<I', len(h)) + h + bytes(blob); open(DST + 'map.bin.gz', 'wb').write(gzip.compress(raw, 9, mtime=0)); I = np.load(BG + 'lm.npy'); cv2.imwrite(DST + 'light.webp', root(I[::-1][..., ::-1], LS), [cv2.IMWRITE_WEBP_QUALITY, 92])
print('meshes', len(head['mesh']), 'corners', sum(m['n'] for m in head['mesh']), 'triangles', sum(m['i'][1] for m in head['mesh']) // 3, 'file', os.path.getsize(DST + 'map.bin.gz') // 1024, 'KB, light', os.path.getsize(DST + 'light.webp') // 1024)
