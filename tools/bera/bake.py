"""Blender: puts the ground together, makes its props light, bakes the light of sky and bounce, writes one file. python3 bake.py <ground> [look x,y,z,tx,ty,tz out.png | bake | again: the light is there already | small: only the small faces were changed]"""
import bpy, sys, json, math, os, numpy as np, cv2, gzip, struct
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); B = '/home/claude/cob/'; GR = sys.argv[1]; BG = B + GR + '/'; PIC = B + 'pic/'
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
D = np.load(BG + 'map.npz'); J = json.load(open(BG + 'map.json')); MATS = [k[:-2] for k in D.files if k.endswith('.p')]
PIX = {m: m for m in MATS}; bl = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1); SUN = np.array([.5274, .7478, .4032]); SUN = SUN / np.linalg.norm(SUN)
mats = {}
def mat(m):
    if m in mats: return mats[m]
    a = bpy.data.materials.new(m); a.use_nodes = True; t = a.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .85; mix = t.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs[0].default_value = 1; v = t.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'tint'
    if os.path.exists(PIC + m + '.png'): i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(PIC + m + '.png'); t.links.new(i.outputs[0], mix.inputs[6]); m == 'grill' and t.links.new(i.outputs[1], b.inputs['Alpha'])
    else: mix.inputs[6].default_value = (.03, .04, .05, 1) if m == 'glass' else (1, 1, 1, 1); m == 'glass' and setattr(b.inputs['Roughness'], 'default_value', .08)
    t.links.new(v.outputs[0], mix.inputs[7]); t.links.new(mix.outputs[2], b.inputs['Base Color']); mats[m] = a; return a
def obj(name, parts):
    """parts: material, quads, uv, tint"""
    P = np.concatenate([bl(p[1]).reshape(-1, 3) for p in parts]); n = len(P) // 4; me = bpy.data.meshes.new(name); me.vertices.add(len(P)); me.vertices.foreach_set('co', P.astype(np.float32).ravel()); me.loops.add(len(P)); me.loops.foreach_set('vertex_index', np.arange(len(P), dtype=np.int32)); me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(n, dtype=np.int32) * 4); me.polygons.foreach_set('loop_total', np.full(n, 4, np.int32))
    uv = me.uv_layers.new(name='uv'); uv.data.foreach_set('uv', np.concatenate([p[2].reshape(-1, 2) for p in parts]).astype(np.float32).ravel()); c = me.color_attributes.new('tint', 'FLOAT_COLOR', 'CORNER'); t = np.concatenate([p[3].reshape(-1, 3) for p in parts]); c.data.foreach_set('color', np.hstack([t, np.ones((len(t), 1), np.float32)]).astype(np.float32).ravel())
    ix = []; [(me.materials.append(mat(p[0])), ix.append(np.full(len(p[1]), i, np.int32))) for i, p in enumerate(parts)]; me.polygons.foreach_set('material_index', np.concatenate(ix)); me.update(); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
def part(big): return [(m, D[m + '.p'][s], D[m + '.uv'][s], D[m + '.t'][s]) for m in MATS for s in [D[m + '.b'] == big] if s.any()]
big, small = part(True), part(False); OB, OS = obj('big', big), obj('small', small)
# ---- props: few triangles each, all of them on one picture ----
KEEP = dict(concrete_road_barrier=700, old_tyre=420, cardboard_box_01=160, cement_bag=300, exterior_aircon_unit=520, plastic_crate_01=700, plastic_crate_02=700, Barrel_01=520, barrel_03=520, utility_box_01=360, power_box_01=260, covered_car=3000, plastic_monobloc_chair_01=900, painted_wooden_bench=600, small_lpg_tank=620, metal_trash_can=700, planter_pot_clay=360)
NAMES = list(KEEP); CELL = 512; prop = {}
def tri(o): me = o.data; me.calc_loop_triangles(); L = np.zeros(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', L); return L
for i, n in enumerate(NAMES):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{B}mod/{n}/{n}.gltf'); new = [o for o in bpy.data.objects if o not in before]; ms = [o for o in new if o.type == 'MESH']; bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in ms]; bpy.context.view_layer.objects.active = ms[0]; bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(); len(ms) > 1 and bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; me = o.data; me.calc_loop_triangles(); k = len(me.loop_triangles)
    if k > KEEP[n]: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = KEEP[n] / k; bpy.ops.object.modifier_apply(modifier='d')
    me = o.data; L = tri(o); v = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', v); co = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); uv = np.zeros(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2) % 1.0001; nn = np.zeros(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', nn); nn = nn.reshape(-1, 3)
    imgs = {}; 
    for s in o.material_slots:
        for q in s.material.node_tree.nodes:
            if q.type == 'TEX_IMAGE' and q.image:
                f = os.path.basename(q.image.filepath or q.image.name).lower(); key = 'd' if 'diff' in f or 'col' in f else 'n' if 'nor' in f else 'a' if 'arm' in f else None; key and imgs.setdefault(key, bpy.path.abspath(q.image.filepath))
    prop[n] = dict(p=np.stack([co[:, 0], co[:, 2], -co[:, 1]], -1)[v[L]], n=np.stack([nn[:, 0], nn[:, 2], -nn[:, 1]], -1)[L], uv=uv[L], im=imgs); [bpy.data.objects.remove(q) for q in list(bpy.data.objects) if q not in before]
cols = 5; rows = 4; AT = {k: np.full((rows * CELL, cols * CELL, 3), v, np.float32) for k, v in dict(d=.5, n=.5, a=.8).items()}
for i, n in enumerate(NAMES):
    x, y = i % cols * CELL, i // cols * CELL
    for k, f in prop[n]['im'].items(): im = cv2.resize(cv2.imread(f).astype(np.float32) / 255, (CELL, CELL), interpolation=cv2.INTER_AREA); AT[k][y:y + CELL, x:x + CELL] = im
    if 'n' not in prop[n]['im']: AT['n'][y:y + CELL, x:x + CELL] = (1, .5, .5)
    u = prop[n]['uv']; prop[n]['uv'] = np.stack([(x + 3 + u[:, 0] * (CELL - 6)) / (cols * CELL), 1 - (y + 3 + (1 - u[:, 1]) * (CELL - 6)) / (rows * CELL)], -1)
d = AT['d']; d[(3 * CELL):(3 * CELL) + 1] = d[(3 * CELL):(3 * CELL) + 1]
for k, f in (('d', 'props'), ('n', 'props_n')): cv2.imwrite(PIC + f + '.png', (AT[k] * 255).astype(np.uint8))
cv2.imwrite(PIC + 'props_r.png', (np.repeat(AT['a'][..., 1:2], 3, 2) * 255).astype(np.uint8))
PP, PN, PU = [], [], []
for n, x, y, z, a, s in J['props']:
    if n not in prop: print('no', n); continue
    c, q = math.cos(a), math.sin(a); M = np.array([[c, 0, q], [0, 1, 0], [-q, 0, c]]); PP.append((prop[n]['p'] * s) @ M.T + (x, y, z)); PN.append(prop[n]['n'] @ M.T); PU.append(prop[n]['uv'])
PP, PN, PU = np.concatenate(PP).astype(np.float32), np.concatenate(PN).astype(np.float32), np.concatenate(PU).astype(np.float32); print('props', len(PP) // 3, 'triangles')
me = bpy.data.meshes.new('props'); k = len(PP); me.vertices.add(k); me.vertices.foreach_set('co', bl(PP).ravel()); me.loops.add(k); me.loops.foreach_set('vertex_index', np.arange(k, dtype=np.int32)); me.polygons.add(k // 3); me.polygons.foreach_set('loop_start', np.arange(k // 3, dtype=np.int32) * 3); me.polygons.foreach_set('loop_total', np.full(k // 3, 3, np.int32)); u = me.uv_layers.new(name='uv'); u.data.foreach_set('uv', PU.ravel()); c = me.color_attributes.new('tint', 'FLOAT_COLOR', 'CORNER'); c.data.foreach_set('color', np.ones(k * 4, np.float32)); me.materials.append(mat('props')); me.update(); OP = bpy.data.objects.new('props', me); sc.collection.objects.link(OP)
# ---- sky and sun ----
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; tc = w.node_tree.nodes.new('ShaderNodeTexCoord'); g = w.node_tree.nodes.new('ShaderNodeSeparateXYZ'); r = w.node_tree.nodes.new('ShaderNodeValToRGB'); w.node_tree.links.new(tc.outputs['Generated'], g.inputs[0]); w.node_tree.links.new(g.outputs[2], r.inputs[0]); w.node_tree.links.new(r.outputs[0], bg.inputs[0])
e = r.color_ramp.elements; e[0].position = 0; e[0].color = (.72, .80, .88, 1); e[1].position = .75; e[1].color = (.20, .42, .82, 1); bg.inputs[1].default_value = 1.75
from mathutils import Vector
L = bpy.data.lights.new('sun', 'SUN'); L.energy = 6.4; L.color = (1, .90, .74); L.angle = .012; S = bpy.data.objects.new('sun', L); sc.collection.objects.link(S); S.rotation_euler = Vector(bl(SUN)).to_track_quat('Z', 'Y').to_euler()
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Punchy'
if sys.argv[2] == 'look':
    sc.cycles.samples = 24; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 1100, 560
    for i, v in enumerate(sys.argv[3].split(';')):
        x, y, z, a, b, c = map(float, v.split(',')); C = bpy.data.cameras.new('c'); C.lens_unit = 'FOV'; C.angle = 1.45; o = bpy.data.objects.new('c', C); sc.collection.objects.link(o); p, q = Vector(bl(np.array([x, y, z]))), Vector(bl(np.array([a, b, c]))); o.location = p; o.rotation_euler = (q - p).to_track_quat('-Z', 'Y').to_euler(); sc.camera = o; sc.render.filepath = f'{sys.argv[4]}{i}.png'; bpy.ops.render.render(write_still=True)
    sys.exit()
exec(open(os.path.dirname(os.path.abspath(__file__)) + '/light.py').read())
