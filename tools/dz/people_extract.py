"""Blender (bpy): reads Rocketbox people (MIT) and writes plain arrays. Y up, facing +Z, metres.
   python3 people_extract.py <out folder> <avatar folder>..."""
import bpy, sys, os, glob, numpy as np
KEEP = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [f'{s} {b}' for s in 'LR' for b in
       ['Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Finger0', 'Finger01', 'Finger02', 'Finger1', 'Finger11', 'Finger12', 'Finger2', 'Finger21', 'Finger22', 'Finger3', 'Finger31', 'Finger32', 'Finger4', 'Finger41', 'Finger42', 'Thigh', 'Calf', 'Foot', 'Toe0']]
out = sys.argv[1]
for folder in sys.argv[2:]:
    name = os.path.basename(folder.rstrip('/')); bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f'{folder}/Export/{name}.fbx')
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); ob = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.vertices))
    bpy.context.view_layer.update(); W = arm.matrix_world
    turn = lambda v: np.array([v[0], v[2], -v[1]])  # Blender Z up, facing -Y  ->  Y up, facing +Z
    heads, tails, up = {}, {}, {}
    for b in arm.data.bones: heads[b.name[6:]] = turn(W @ b.head_local); tails[b.name[6:]] = turn(W @ b.tail_local); up[b.name[6:]] = b.parent.name[6:] if b.parent and b.parent.name != 'Bip01' else None
    def kept(n):
        while n and n not in KEEP: n = up.get(n)
        return KEEP.index(n) if n else 0
    me = ob.data; me.calc_loop_triangles(); M = ob.matrix_world; N = M.to_3x3().inverted().transposed(); groups = [kept(g.name[6:]) for g in ob.vertex_groups]
    sk = []
    for v in me.vertices:
        w = np.zeros(len(KEEP))
        for g in v.groups: w[groups[g.group]] += g.weight
        i = np.argsort(-w)[:4]; s = w[i].sum() or 1; sk.append((i, w[i] / s))
    uv = me.uv_layers[0].data; cn = me.corner_normals; parts = {}
    for t in me.loop_triangles:
        p = parts.setdefault(me.materials[t.material_index].name.split('_', 1)[1] if '_' in me.materials[t.material_index].name else 'body', dict(key={}, v=[], f=[]))
        f = []
        for l in t.loops:
            vi = me.loops[l].vertex_index; n = tuple(round(x, 2) for x in cn[l].vector); u = tuple(round(x, 5) for x in uv[l].uv); k = (vi, n, u)
            if k not in p['key']: p['key'][k] = len(p['v']); p['v'].append((turn(M @ me.vertices[vi].co), turn((N @ cn[l].vector).normalized()), u, sk[vi][0], sk[vi][1]))
            f.append(p['key'][k])
        p['f'].append(f)
    d = dict(bones=np.array([heads[k] for k in KEEP]), tails=np.array([tails[k] for k in KEEP]))
    for k, p in parts.items():
        V = p['v']; d.update({f'{k}.p': np.array([v[0] for v in V]), f'{k}.n': np.array([v[1] for v in V]), f'{k}.u': np.array([v[2] for v in V]), f'{k}.j': np.array([v[3] for v in V]), f'{k}.w': np.array([v[4] for v in V]), f'{k}.f': np.array(p['f'])})
    np.savez_compressed(f'{out}/{name}.npz', **d)
    print('##', name, {k: (len(p['v']), len(p['f']), [round(float(x), 2) for x in d[f'{k}.p'].min(0)], [round(float(x), 2) for x in d[f'{k}.p'].max(0)]) for k, p in parts.items()}, 'pelvis', d['bones'][0].round(3), 'head', d['bones'][5].round(3), flush=True)
