"""Does what one sees agree with what stops bullets and people? python3 audit.py <ground>: from every free place, in 48 directions and at four heights, the first thing one sees against the first thing that is solid."""
import bpy, sys, json, math, numpy as np; from mathutils import Vector; from mathutils.bvhtree import BVHTree
G = f'/home/claude/cob/{sys.argv[1]}/'; D = np.load(G + 'map.npz'); J = json.load(open(G + 'map.json')); V, F, N = [], [], []
for k in D.files:
    m = k[:-2]
    if not k.endswith('.p') or m in ('grill', 'sign'): continue
    for q in D[k]: n = len(V); V += [tuple(map(float, p)) for p in q]; F += [(n, n + 1, n + 2), (n, n + 2, n + 3)]; N += [m, m]
see = BVHTree.FromPolygons(V, F); SV, SF, SI = [], [], []
for i, (x, y, z, w, h, d, a, _) in enumerate(J['solids']):
    c, s = math.cos(a), math.sin(a); n = len(SV)
    for sx in (-.5, .5):
        for sy in (0, 1):
            for sz in (-.5, .5): u, v = sx * w, sz * d; SV.append((x + u * c + v * s, y + sy * h, z - u * s + v * c))
    SF += [(n + a_, n + b_, n + c_, n + d_) for a_, b_, c_, d_ in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3))]; SI += [i] * 6
hard = BVHTree.FromPolygons(SV, SF)
def inside(p, grow=0): return any(abs((p[0] - x) * math.cos(a) - (p[2] - z) * math.sin(a)) < w / 2 + grow and abs((p[0] - x) * math.sin(a) + (p[2] - z) * math.cos(a)) < d / 2 + grow and y < p[1] < y + h for x, y, z, w, h, d, a, _ in J['solids'])
open_, air, n = {}, {}, 0
for x in np.arange(-37.3, 37.5, 1.3):
    for z in np.arange(-25.3, 25.5, 1.3):
        if inside((x, 1, z), .3) or inside((x, .4, z), .3): continue
        for y in (.35, .8, 1.25, 1.6):
            for k in range(48):
                a = k * math.pi / 24 + .03; d = Vector((math.sin(a), 0, math.cos(a))); o = Vector((x, y, z)); s, _, si, sd = see.ray_cast(o, d, 90); h, _, hi, hd = hard.ray_cast(o, d, 90); n += 1; sd = sd if sd is not None else 90; hd = hd if hd is not None else 90
                if sd < hd - .3: open_.setdefault((N[si], round(s[0] / 2) * 2, round(s[2] / 2) * 2), []).append((y, round(hd - sd, 2)))
                elif hd < sd - .3: j = SI[hi]; air.setdefault(j, []).append((y, round(sd - hd, 2)))
print(sys.argv[1], n, 'looks; one sees it, but it is not solid:', sum(map(len, open_.values())), ' solid, but one sees nothing:', sum(map(len, air.values())))
for k, v in sorted(open_.items(), key=lambda q: -len(q[1]))[:14]: print('  open', k, len(v), 'heights', sorted({q[0] for q in v}), 'deep up to', max(q[1] for q in v))
for k, v in sorted(air.items(), key=lambda q: -len(q[1]))[:14]: print('  air', [round(q, 2) for q in J['solids'][k]], len(v), 'heights', sorted({q[0] for q in v}), max(q[1] for q in v))
