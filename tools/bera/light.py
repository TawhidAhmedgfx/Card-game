# continues bake.py: places in the light picture, the bake, one file with everything
LM = 1024; DENS = 6.0; big_n = sum(len(p[1]) for p in big); QP = np.concatenate([p[1] for p in big]); LUV = np.zeros((big_n, 4, 2), np.float32); mi = np.concatenate([[p[0]] * len(p[1]) for p in big])
gr = np.isin(mi, ['road', 'pave', 'grass', 'soil']) & (np.abs(QP[:, :, 1]).max(1) < .01); charts = [('ground', 76 * DENS + 4, 52 * DENS + 4)]
for i in np.where(~gr)[0]: a, b, c, d = QP[i]; charts.append((i, max(3, np.linalg.norm(b - a) * DENS) + 3, max(3, np.linalg.norm(d - a) * DENS) + 3))
def pack(k):
    x = y = h = 0; o = {}
    for n, w, t in sorted(charts, key=lambda c: -c[2]):
        w, t = math.ceil((w - 3) * k + 3), math.ceil((t - 3) * k + 3)
        if x + w > LM: x = 0; y += h; h = 0
        if y + t > LM: return None
        o[n] = (x, y, w, t); x += w; h = max(h, t)
    return o
k = 1.6; o = None
while o is None: k *= .96; o = pack(k)
print('light picture', DENS * k, 'dots a metre'); gx, gy, gw, gh = o['ground']
for i in range(big_n):
    if gr[i]: LUV[i, :, 0] = (gx + 1.5 + (QP[i, :, 0] + 38) / 76 * (gw - 3)) / LM; LUV[i, :, 1] = (gy + 1.5 + (QP[i, :, 2] + 26) / 52 * (gh - 3)) / LM
    else: x, y, w, t = o[i]; LUV[i] = (np.array([[x + 1.5, y + 1.5], [x + w - 1.5, y + 1.5], [x + w - 1.5, y + t - 1.5], [x + 1.5, y + t - 1.5]]) / LM)
lu = OB.data.uv_layers.new(name='lm'); lu.data.foreach_set('uv', LUV.ravel()); OB.data.uv_layers.active = lu
sc.render.bake.use_pass_color = False; sc.render.bake.margin = 3; sc.cycles.use_denoising = False
def bake(ob, tgt, sky, sun, n, bounce):
    bg.inputs[1].default_value = 1.75 if sky else 0; L.energy = 6.4 if sun else 0; sc.cycles.samples = n; sc.cycles.max_bounces = sc.cycles.diffuse_bounces = bounce; bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target=tgt)
im = bpy.data.images.new('lm', LM, LM, float_buffer=True, alpha=False)
for a in mats.values(): q = a.node_tree.nodes.new('ShaderNodeTexImage'); q.image = im; a.node_tree.nodes.active = q; q.select = True
def pix(): v = np.zeros(LM * LM * 4, np.float32); im.pixels.foreach_get(v); return v.reshape(LM, LM, 4)[..., :3].copy()
def even(p, n, v):  # the same place and direction gets the same light
    key = np.round(np.hstack([p * 40, n * 3])).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); s = np.zeros((inv.max() + 1, 3)); np.add.at(s, inv, v); return (s / np.bincount(inv)[:, None])[inv]
if sys.argv[2] == 'again': z = np.load(BG + 'light.npz'); C1, C2, LUV = z['C1'], z['C2'], z['LUV']; exec(open(os.path.dirname(os.path.abspath(__file__)) + '/out.py').read()); sys.exit()
small_ = sys.argv[2] == 'small'  # only the small faces were changed
if small_: z = np.load(BG + 'light.npz'); C2, LUV = z['C2'], z['LUV']
else: bake(OB, 'IMAGE_TEXTURES', 1, 1, 160, 3); A = pix(); bake(OB, 'IMAGE_TEXTURES', 0, 1, 24, 0); Bb = pix(); I = np.clip(A - Bb, 0, None); I = cv2.bilateralFilter(I.astype(np.float32), 5, .12, 1.4); np.save(BG + 'lm.npy', I); print('light', np.quantile(I[I.sum(2) > 0], [.05, .5, .95]))
def corners(ob):
    n = len(ob.data.loops); r = []
    for sky, s in ((1, 96), (0, 8)): c = ob.data.color_attributes.new('light%d' % sky, 'FLOAT_COLOR', 'CORNER'); ob.data.color_attributes.active_color = c; bake(ob, 'VERTEX_COLORS', sky, 1, s, 4 if sky else 0); c = ob.data.color_attributes['light%d' % sky]; v = np.zeros(n * 4, np.float32); c.data.foreach_get('color', v); r.append(v.reshape(n, 4)[:, :3])
    return np.clip(r[0] - r[1], 0, None)
C1 = corners(OS); C2 = C2 if small_ else corners(OP); np.savez(BG + 'light.npz', C1=C1, C2=C2, LUV=LUV)
exec(open(os.path.dirname(os.path.abspath(__file__)) + '/out.py').read())
