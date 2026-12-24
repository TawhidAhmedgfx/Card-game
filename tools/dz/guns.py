"""Our own weapons, modelled here in Blender (bpy) from side outlines. Gun space: hand grip at the origin, +Z along the barrel, +Y up, metres.
   Writes dzpack/guns.bin.gz: parts per weapon (body, mag, bolt, ...) with two levels of detail."""
import bpy, bmesh, math, json, struct, gzip, os, numpy as np
from mathutils import Vector
import meshoptimizer as mo
OUT = '/home/claude/tash-adda/dzpack/guns.bin.gz'
# colour, roughness, metal, kind (1 = wood grain, 2 = plastic grain, 3 = glass)
M = dict(steel=((.09, .092, .098), .42, .9, 0), dark=((.045, .046, .05), .5, .75, 0), poly=((.05, .052, .054), .72, 0, 2), olive=((.17, .18, .11), .75, 0, 2), tan=((.36, .29, .19), .75, 0, 2), wood=((.30, .13, .055), .5, 0, 1), wood2=((.42, .24, .11), .55, 0, 1), brass=((.62, .42, .14), .3, 1, 0), bright=((.52, .53, .55), .28, 1, 0),
         rubber=((.03, .03, .032), .92, 0, 2), glass=((.02, .05, .07), .05, .3, 3), red=((.55, .04, .03), .5, 0, 2), bamboo=((.55, .42, .2), .6, 0, 1), rust=((.2, .11, .07), .8, .5, 0), green=((.10, .14, .07), .6, .2, 2), white=((.7, .7, .66), .6, 0, 2), blue=((.05, .16, .4), .5, 0, 2))
W = {}; cur = None
def gun(n, **k):
    global cur
    cur = dict(meta=k, parts={}); W[n] = cur
def add(part, bm, mat, bev=.0012, seg=2, ang=28):
    if bev:
        ed = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(ang)]
        if ed: r = bmesh.ops.bevel(bm, geom=ed, offset=bev, segments=seg, profile=.6, affect='EDGES', clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); cur['parts'].setdefault(part, []).append((bm, mat, bev))
def fillet(pts, r=.0):
    out = []
    n = len(pts)
    for i, p in enumerate(pts):
        rr = p[2] if len(p) > 2 else r; a, b, c = Vector(pts[i - 1][:2]), Vector(p[:2]), Vector(pts[(i + 1) % n][:2])
        if rr <= 0: out.append(b); continue
        u, v = (a - b), (c - b); d = min(rr, u.length * .48, v.length * .48); u.normalize(); v.normalize(); k = 4
        for j in range(k + 1): t = j / k; out.append((b + u * d) * (1 - t) ** 2 + b * 2 * t * (1 - t) + (b + v * d) * t * t)
    return out
def prof(part, pts, w, mat, x=0, bev=.0014, r=0, taper=None):
    """pts = (z, y[, corner radius]) seen from the side, pushed out to width w."""
    q = fillet(pts, r); bm = bmesh.new(); A = [bm.verts.new((x - w / 2, p[1], p[0])) for p in q]; B = [bm.verts.new((x + w / 2, p[1], p[0])) for p in q]; bm.faces.new(A); bm.faces.new(B[::-1])
    for i in range(len(q)): j = (i + 1) % len(q); bm.faces.new((A[i], B[i], B[j], A[j]))
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    ed = [e for e in bm.edges if len(e.link_faces) == 2 and abs(e.calc_face_angle(0)) < .001 and all(len(f.verts) == 3 for f in e.link_faces)]; bmesh.ops.dissolve_edges(bm, edges=ed, use_verts=False)
    add(part, bm, mat, bev)
def tube(part, z0, z1, y, r, mat, x=0, r1=None, seg=16, bev=.0008, axis='z', cap=True, at=None):
    bm = bmesh.new(); r1 = r if r1 is None else r1; R = []
    for z, rr in ((z0, r), (z1, r1)):
        ring = []
        for k in range(seg):
            a = 2 * math.pi * k / seg; u, v = math.cos(a) * rr, math.sin(a) * rr
            ring.append(bm.verts.new((x + u, y + v, z) if axis == 'z' else (z, y + v, x + u) if axis == 'x' else (x + u, z, y + v)))
        R.append(ring)
    for k in range(seg): j = (k + 1) % seg; bm.faces.new((R[0][k], R[0][j], R[1][j], R[1][k]))
    if cap: bm.faces.new(R[0][::-1]); bm.faces.new(R[1])
    add(part, bm, mat, bev, 1, 50)
def ring(part, z0, z1, y, r, th, mat, x=0, seg=18):
    bm = bmesh.new(); P = []
    for z, rr in ((z0, r), (z1, r), (z1, r - th), (z0, r - th)): P.append([bm.verts.new((x + math.cos(2 * math.pi * k / seg) * rr, y + math.sin(2 * math.pi * k / seg) * rr, z)) for k in range(seg)])
    for a in range(4):
        for k in range(seg): j = (k + 1) % seg; bm.faces.new((P[a][k], P[a][j], P[(a + 1) % 4][j], P[(a + 1) % 4][k]))
    add(part, bm, mat, 0)
def rail(z0, z1, y, w=.021, part='body', mat='dark'):
    prof(part, [(z0, y), (z1, y), (z1, y + .004), (z0, y + .004)], w * .75, mat, bev=.0006); n = int((z1 - z0) / .0105)
    for i in range(n): z = z0 + i * .0105 + .002; prof(part, [(z, y + .004), (z + .0055, y + .004), (z + .0055, y + .0085), (z, y + .0085)], w, mat, bev=.0005)
def slots(part, z0, z1, n, y, h, x, mat='dark', l=.6):
    s = (z1 - z0) / n
    for i in range(n):
        for sx in (-1, 1): prof(part, [(z0 + i * s, y - h / 2, h / 2), (z0 + (i + l) * s, y - h / 2, h / 2), (z0 + (i + l) * s, y + h / 2, h / 2), (z0 + i * s, y + h / 2, h / 2)], .0016, mat, x=sx * x, bev=0)
def grip(mat='poly', part='body', lean=.35, h=.1, l=.042, w=.03, y0=.022, z0=-.004):
    d = h * lean; prof(part, [(z0 - l / 2 + .006, y0), (z0 + l / 2, y0), (z0 + l / 2 - d * .55, y0 - h * .55, .02), (z0 + l / 2 - d - .002, y0 - h, .008), (z0 - l / 2 - d - .004, y0 - h, .008), (z0 - l / 2 - d * .5, y0 - h * .45, .02)], w, mat, bev=.007)
def guard(z0=.018, z1=.075, y=.018, h=.032, mat='dark'):
    prof('body', [(z0, y - h, .012), (z1, y - h, .012), (z1, y + .002), (z1 - .0035, y + .002), (z1 - .0035, y - h + .0035, .01), (z0 + .003, y - h + .0035, .01), (z0 + .003, y), (z0, y)], .011, mat, bev=.0008); prof('body', [(z0 + .022, y), (z0 + .031, y), (z0 + .027, y - .013, .006), (z0 + .031, y - .024), (z0 + .027, y - .024), (z0 + .021, y - .012, .006)], .007, 'bright', bev=.0008)
def iron(z, y, h=.03, part='body', w=.004, ears=True):
    prof(part, [(z - .006, y), (z + .006, y), (z + .002, y + h), (z - .002, y + h)], w, 'dark', bev=.0005)
    if ears:
        for s in (-1, 1): prof(part, [(z - .007, y), (z + .007, y), (z + .004, y + h + .006), (z - .004, y + h + .006)], .0025, 'dark', x=s * .009, bev=.0005)
def curved(z, y, h, l, bend, w, mat, part='mag', n=7, tip=.0):
    a, b = [], []
    for i in range(n + 1): t = i / n; dz = bend * t * t; a.append((z + dz - l / 2, y - h * t + dz * .12)); b.append((z + dz + l / 2 - tip * t, y - h * t + dz * .55))
    prof(part, a + b[::-1], w, mat, bev=.0022)
    for i in (2, 4): t = (i + .5) / n; dz = bend * t * t; prof(part, [(z + dz - l / 2 + .006, y - h * t), (z + dz + l / 2 - .006, y - h * t + dz * .3), (z + dz + l / 2 - .006, y - h * t + dz * .3 + .004), (z + dz - l / 2 + .006, y - h * t + .004)], w + .002, mat, bev=.0008)

# ---- rifles ----
gun('ak', muzzle=(0, .078, .58), port=(-.018, .083, .07), fore=(0, .045, .26), mag=(0, .02, .105), sight=(0, .108, .0), top=(0, .112, .02), stock=-.24, big=1)
prof('body', [(-.075, .022), (.2, .022), (.2, .07), (.19, .092), (-.06, .092), (-.075, .06)], .034, 'steel', bev=.002); prof('body', [(-.062, .088), (.15, .088), (.15, .1, .008), (.02, .108, .02), (-.055, .104, .012)], .03, 'dark', bev=.004)
for i in range(5): prof('body', [(-.03 + i * .034, .09), (-.026 + i * .034, .09), (-.026 + i * .034, .107), (-.03 + i * .034, .107)], .0315, 'dark', bev=.0008)
prof('body', [(-.07, .028), (-.07, .076), (-.16, .07, .02), (-.31, .066, .012), (-.318, -.055, .012), (-.3, -.06), (-.14, .012, .05)], .036, 'wood', bev=.009); prof('body', [(-.318, .068), (-.325, .068), (-.325, -.056), (-.318, -.056)], .034, 'dark', bev=.002)
prof('body', [(.2, .026, .006), (.35, .03, .012), (.35, .066), (.2, .07)], .043, 'wood', bev=.008); prof('body', [(.2, .074), (.345, .072), (.34, .1, .012), (.21, .1, .012)], .034, 'wood', bev=.009); prof('body', [(.35, .028), (.362, .028), (.362, .1), (.35, .1)], .04, 'steel', bev=.002)
tube('body', .2, .555, .078, .0082, 'steel'); tube('body', .362, .44, .1, .0072, 'steel'); prof('body', [(.43, .07), (.452, .07), (.452, .104), (.43, .108)], .02, 'steel', bev=.002); prof('body', [(.5, .068), (.53, .068), (.525, .092), (.505, .092)], .018, 'steel'); iron(.515, .09, .03); tube('body', .545, .58, .078, .0115, 'dark'); prof('body', [(.16, .098), (.2, .098), (.195, .116), (.165, .112)], .02, 'dark')
tube('body', .36, .52, .056, .003, 'bright', seg=8, bev=0); grip('wood', lean=.42, h=.095, l=.038); guard(); curved(.105, .03, .2, .055, .085, .024, 'rust'); prof('bolt', [(.09, .082), (.14, .082), (.14, .092), (.09, .092)], .036, 'bright', bev=.001); tube('bolt', -.045, -.018, .087, .0042, 'bright', x=.125, axis='x', seg=8)
for z, y in ((-.03, .04), (.03, .034), (.15, .036), (.17, .06)): tube('body', -.0182, .0182, y, .0032, 'dark', x=z, axis='x', seg=8, bev=0)

gun('m4', muzzle=(0, .082, .56), port=(-.018, .085, .06), fore=(0, .05, .25), mag=(0, .02, .1), sight=(0, .135, 0), top=(0, .112, .03), stock=-.22, big=1)
prof('body', [(-.075, .03), (.14, .03), (.14, .062), (-.075, .066)], .03, 'dark', bev=.003); prof('body', [(-.08, .064), (.15, .064), (.15, .1, .006), (-.075, .1, .006)], .032, 'dark', bev=.003); prof('body', [(.075, .03), (.075, .008), (.13, .008), (.135, .032)], .03, 'dark', bev=.003); rail(-.075, .37, .1)
tube('body', -.24, -.075, .076, .015, 'dark'); prof('body', [(-.15, .058), (-.15, .094, .008), (-.285, .094, .008), (-.29, -.03, .01), (-.27, -.034), (-.22, .03, .03)], .036, 'poly', bev=.006); prof('body', [(-.29, .092), (-.298, .09), (-.298, -.028), (-.29, -.03)], .034, 'rubber', bev=.002)
prof('body', [(.15, .054, .008), (.375, .054, .008), (.375, .104, .004), (.15, .104, .004)], .05, 'poly', bev=.008); slots('body', .175, .36, 6, .08, .012, .0255); slots('body', .175, .36, 6, .06, .006, .0245)
tube('body', .37, .55, .082, .0078, 'steel'); tube('body', .51, .56, .082, .0112, 'dark'); [prof('body', [(.52 + i * .012, .083), (.526 + i * .012, .083), (.526 + i * .012, .095), (.52 + i * .012, .095)], .012, 'steel', bev=0) for i in range(3)]
grip('poly', lean=.38, h=.092, l=.04); guard(); curved(.103, .012, .15, .062, .02, .024, 'tan'); prof('bolt', [(.02, .072), (.085, .072), (.085, .09), (.02, .09)], .0335, 'bright', bev=.001); prof('bolt', [(-.09, .094), (-.06, .094), (-.06, .101), (-.09, .101)], .05, 'dark', bev=.001); iron(.355, .109, .024); iron(-.05, .109, .026)

gun('mp', muzzle=(0, .07, .33), port=(-.018, .072, .05), fore=(0, .035, .19), mag=(0, .015, .09), sight=(0, .11, 0), top=(0, .1, .02), stock=-.2, big=1)
prof('body', [(-.09, .024), (.12, .024), (.13, .05), (.13, .09, .012), (-.09, .09, .012)], .036, 'dark', bev=.007); prof('body', [(.12, .034, .014), (.27, .038, .016), (.27, .088, .012), (.12, .09)], .044, 'poly', bev=.01); slots('body', .14, .26, 5, .064, .006, .0225); tube('body', .27, .33, .07, .01, 'steel'); tube('body', .3, .328, .07, .0125, 'dark')
tube('body', -.25, -.09, .078, .0042, 'steel', x=.013, seg=8); tube('body', -.25, -.09, .078, .0042, 'steel', x=-.013, seg=8); prof('body', [(-.24, .09), (-.258, .088), (-.262, -.01, .01), (-.245, -.012, .01)], .034, 'poly', bev=.004); grip('poly', h=.088, l=.04, w=.032); guard(); curved(.088, .02, .17, .036, .035, .022, 'steel'); rail(-.07, .09, .088); prof('bolt', [(.1, .074), (.112, .074), (.112, .082), (.1, .082)], .06, 'bright'); prof('bolt', [(.03, .062), (.07, .062), (.07, .078), (.03, .078)], .0375, 'bright', bev=.001); ring('body', .255, .262, .108, .014, .003, 'dark'); iron(.259, .088, .022, ears=False); iron(-.06, .096, .018)

gun('uz', muzzle=(0, .062, .2), port=(-.02, .066, .03), fore=(0, .03, .13), mag=(0, -.09, -.012), sight=(0, .1, 0), top=(0, .092, .02), stock=-.12, big=1)
prof('body', [(-.1, .028), (.17, .028), (.175, .085, .006), (-.1, .085, .006)], .04, 'dark', bev=.005); prof('body', [(.05, .008, .008), (.165, .012, .008), (.165, .03), (.05, .03)], .038, 'poly', bev=.007); tube('body', .17, .2, .062, .009, 'steel'); prof('body', [(-.03, .03), (.022, .03), (.012, -.09, .004), (-.036, -.09, .004)], .034, 'poly', bev=.007); guard(z0=.02, z1=.07, y=.02); prof('mag', [(-.03, .0), (.008, .0), (.0, -.175), (-.036, -.175)], .022, 'steel', bev=.002)
tube('body', -.24, -.1, .07, .004, 'steel', x=.015, seg=8); tube('body', -.24, -.1, .04, .004, 'steel', x=.015, seg=8); prof('body', [(-.24, .076), (-.25, .076), (-.25, -.02), (-.24, -.02)], .04, 'steel'); prof('bolt', [(.0, .085), (.03, .085), (.026, .1, .004), (.004, .1, .004)], .014, 'bright'); prof('bolt', [(.0, .05), (.055, .05), (.055, .075), (.0, .075)], .0415, 'bright', bev=.001); iron(.16, .085, .018); iron(-.09, .085, .018); rail(.045, .14, .085, .019)

gun('shot', muzzle=(0, .078, .62), port=(-.02, .074, .06), fore=(0, .05, .33), mag=(0, .03, .05), sight=(0, .1, 0), top=(0, .1, .02), stock=-.25, big=1)
prof('body', [(-.08, .026, .01), (.14, .026), (.14, .092, .006), (-.05, .096, .02), (-.09, .072, .01)], .038, 'steel', bev=.004); tube('body', .14, .62, .08, .0125, 'steel'); tube('body', .14, .56, .052, .0125, 'dark'); prof('body', [(.55, .044), (.57, .044), (.57, .09), (.55, .09)], .022, 'steel'); tube('body', .6, .606, .097, .003, 'brass', seg=8)
prof('body', [(-.08, .03), (-.08, .078), (-.17, .066, .03), (-.35, .058, .01), (-.355, -.07, .012), (-.335, -.074), (-.16, .008, .05)], .038, 'wood', bev=.01); prof('body', [(-.355, .058), (-.368, .058), (-.368, -.07), (-.355, -.07)], .036, 'rubber', bev=.003); prof('bolt', [(.24, .032, .012), (.42, .032, .012), (.42, .074, .012), (.24, .074, .012)], .046, 'wood', bev=.01); [prof('bolt', [(.26 + i * .024, .036), (.268 + i * .024, .036), (.268 + i * .024, .07), (.26 + i * .024, .07)], .0475, 'wood', bev=.001) for i in range(6)]
guard(z0=.0, z1=.07, y=.026); prof('mag', [(-.01, -.008), (.01, -.008), (.01, .008), (-.01, .008)], .016, 'red', bev=.004); prof('body', [(.02, .062), (.09, .062), (.09, .084), (.02, .084)], .0395, 'bright', bev=.001); rail(-.04, .11, .092, .019)

gun('dmr', muzzle=(0, .082, .74), port=(-.018, .086, .07), fore=(0, .05, .3), mag=(0, .02, .11), sight=(0, .13, 0), top=(0, .112, .03), stock=-.27, big=1)
prof('body', [(-.07, .028), (.2, .028), (.2, .066), (-.07, .066)], .034, 'olive', bev=.004); prof('body', [(-.07, .064), (.2, .064), (.2, .1, .006), (-.07, .1, .006)], .034, 'dark', bev=.003); rail(-.06, .19, .1); prof('body', [(.2, .034, .012), (.45, .044, .01), (.45, .09, .006), (.2, .094)], .044, 'olive', bev=.009); slots('body', .23, .43, 5, .068, .01, .0225); tube('body', .45, .74, .082, .0095, 'steel'); tube('body', .69, .745, .082, .013, 'dark')
prof('body', [(-.07, .03), (-.07, .09), (-.2, .092, .01), (-.35, .09, .01), (-.355, -.05, .01), (-.33, -.055), (-.24, .0, .04), (-.15, .012, .03)], .038, 'olive', bev=.008); prof('body', [(-.355, .09), (-.367, .088), (-.367, -.05), (-.355, -.052)], .036, 'rubber', bev=.003); prof('body', [(-.18, .09), (-.3, .09), (-.29, .108, .01), (-.19, .108, .01)], .03, 'poly', bev=.005); grip('poly', lean=.4); guard(); curved(.112, .03, .115, .075, .012, .026, 'steel'); prof('bolt', [(.04, .076), (.1, .076), (.1, .092), (.04, .092)], .0355, 'bright', bev=.001); tube('bolt', -.04, -.017, .084, .0042, 'bright', x=.09, axis='x', seg=8)

gun('sniper', muzzle=(0, .08, .86), port=(-.018, .084, .05), fore=(0, .05, .28), mag=(0, .015, .09), sight=(0, .135, 0), top=(0, .1, .03), stock=-.28, big=1, bolt=1)
prof('body', [(-.09, .03), (.18, .024, .02), (.42, .044, .02), (.42, .072), (.18, .076), (-.09, .076)], .046, 'olive', bev=.011); tube('body', -.08, .19, .082, .016, 'steel'); tube('body', .19, .82, .082, .0125, 'steel', r1=.0095); prof('body', [(.8, .07, .004), (.87, .07, .004), (.87, .094, .004), (.8, .094, .004)], .03, 'dark', bev=.003); [prof('body', [(.812 + i * .02, .074), (.82 + i * .02, .074), (.82 + i * .02, .09), (.812 + i * .02, .09)], .0315, 'bright', bev=0) for i in range(3)]
prof('body', [(-.08, .03), (-.08, .078), (-.18, .07, .02), (-.24, .088, .02), (-.36, .088, .008), (-.365, -.06, .01), (-.34, -.064), (-.25, -.02, .04), (-.19, .004, .03)], .042, 'olive', bev=.01); prof('body', [(-.365, .088), (-.38, .086), (-.38, -.058), (-.365, -.06)], .04, 'rubber', bev=.003); grip('olive', lean=.45, h=.09, l=.042, w=.034); guard(); prof('mag', [(.055, .03), (.125, .03), (.125, -.03), (.055, -.026)], .028, 'dark', bev=.002); rail(-.05, .13, .096); tube('bolt', -.02, .05, .082, .009, 'bright'); tube('bolt', -.062, -.012, .072, .0045, 'bright', x=-.01, axis='x', seg=10); tube('bolt', -.078, -.058, .068, .0095, 'dark', x=-.01, axis='x', seg=12)
for s in (-1, 1): tube('body', .12, .38, .045, .0045, 'dark', x=s * .026, seg=8)

gun('lmg', muzzle=(0, .08, .66), port=(-.022, .07, .07), fore=(0, .035, .3), mag=(0, -.0, .1), sight=(0, .13, 0), top=(0, .118, .02), stock=-.26, big=1)
prof('body', [(-.09, .024), (.22, .024), (.22, .1, .006), (-.09, .1, .008)], .044, 'dark', bev=.004); prof('body', [(-.06, .098), (.17, .098), (.165, .118, .01), (-.05, .118, .01)], .05, 'steel', bev=.004); prof('body', [(.22, .03, .012), (.4, .036, .012), (.4, .064), (.22, .064)], .05, 'poly', bev=.009); tube('body', .22, .63, .08, .0115, 'steel'); [tube('body', .24 + i * .02, .246 + i * .02, .08, .0155, 'steel', seg=12, bev=0) for i in range(12)]; tube('body', .62, .665, .08, .014, 'dark', r1=.017); tube('body', .22, .47, .056, .0085, 'steel')
prof('body', [(-.09, .032), (-.09, .092), (-.32, .086, .01), (-.33, -.055, .01), (-.3, -.06), (-.18, .02, .05)], .04, 'poly', bev=.008); prof('body', [(-.33, .086), (-.342, .084), (-.342, -.055), (-.33, -.057)], .038, 'rubber', bev=.003); grip('poly'); guard(); prof('mag', [(.055, .02, .006), (.165, .02, .006), (.165, -.085, .012), (.055, -.085, .012)], .085, 'green', x=-.012, bev=.005); [tube('mag', -.055, -.02, .03 + i * .012, .0045, 'brass', x=.09 + (i % 2) * .008, axis='x', seg=8, bev=0) for i in range(5)]
for s in (-1, 1): tube('body', .42, .6, .05, .0045, 'steel', x=s * .013, seg=8); prof('body', [(.585, .04), (.61, .04), (.61, .056), (.585, .056)], .02, 'rubber', x=s * .014)
prof('body', [(.24, .1), (.36, .1), (.35, .125, .01), (.25, .125, .01), (.25, .118), (.345, .118), (.352, .104)], .014, 'poly', bev=.002); prof('bolt', [(.04, .06), (.09, .06), (.09, .084), (.04, .084)], .0455, 'bright', bev=.001); iron(.56, .092, .028); iron(-.04, .118, .016)

# ---- pistols ----
def pistol(n, L, H, slide, frame, fat=1.0, brl=.0):
    gun(n, muzzle=(0, H, L + brl), port=(-.013, H + .008, L * .38), fore=(0, -.01, .005), mag=(0, -.05, -.02), sight=(0, H + .026, 0), top=(0, H + .018, .03), stock=-.02, big=0)
    prof('bolt', [(-.048, H - .012), (L, H - .012, .004), (L, H + .016, .004), (-.05, H + .016, .005)], .027 * fat, slide, bev=.0032); [prof('bolt', [(-.043 + i * .0052, H - .009), (-.0408 + i * .0052, H - .009), (-.0408 + i * .0052, H + .012), (-.043 + i * .0052, H + .012)], .0282 * fat, 'dark', bev=0) for i in range(6)]
    prof('body', [(-.05, H - .012), (L - .006, H - .012), (L - .008, H - .026, .006), (.06, H - .03, .008), (.02, H - .032), (-.03, H - .034), (-.055, H - .022, .006)], .024 * fat, frame, bev=.003); prof('body', [(-.042, H - .03), (.014, H - .03), (-.002, H - .075, .02), (-.018, -.08, .005), (-.066, -.076, .006), (-.05, -.02, .03)], .029 * fat, frame, bev=.006); tube('body', L * .3, L + brl + .003, H + .002, .0068, 'steel'); guard(z0=.012, z1=.058, y=H - .028, h=.032, mat=frame)
    prof('mag', [(-.056, -.076), (-.014, -.08), (-.013, -.088), (-.06, -.084)], .03 * fat, 'dark', bev=.002); prof('mag', [(-.05, -.076), (-.02, -.078), (.002, H - .035), (-.03, H - .035)], .019, 'steel', bev=.001); prof('bolt', [(L - .012, H + .016), (L - .006, H + .016), (L - .008, H + .022), (L - .011, H + .022)], .003, 'white', bev=0); [prof('bolt', [(-.044, H + .016), (-.036, H + .016), (-.037, H + .023), (-.043, H + .023)], .005, 'dark', x=s * .006, bev=0) for s in (-1, 1)]; prof('body', [(-.052, H - .004), (-.045, H - .004), (-.056, H + .014, .003), (-.063, H + .01, .003)], .007, 'steel', bev=.001)
pistol('p9', .135, .052, 'dark', 'poly'); pistol('p45', .165, .056, 'bright', 'dark', 1.12, .004); prof('body', [(-.045, .02), (.0, .02), (-.012, -.066, .01), (-.058, -.064, .01)], .036, 'wood', bev=.004)

# ---- things for the hand ----
gun('knife', muzzle=(0, 0, .19), big=0, melee=1); prof('body', [(.0, -.004), (.02, -.016, .006), (.125, -.014, .03), (.19, .006), (.16, .014, .02), (.0, .014)], .0036, 'bright', bev=.0012); prof('body', [(-.115, -.013, .006), (-.004, -.012), (-.004, .013), (-.115, .012, .006)], .022, 'rubber', bev=.005); prof('body', [(-.006, -.024, .003), (.003, -.024, .003), (.003, .022, .003), (-.006, .022, .003)], .012, 'steel', bev=.002)
gun('da', muzzle=(0, 0, .42), big=0, melee=1); prof('body', [(.02, -.012), (.1, -.022, .03), (.27, -.05, .05), (.4, -.03, .05), (.43, .02), (.36, .012, .06), (.22, .016, .05), (.02, .014)], .0052, 'steel', bev=.0016); prof('body', [(.03, -.012), (.1, -.023, .03), (.27, -.052, .05), (.4, -.032, .05), (.4, -.024, .05), (.27, -.042, .05), (.1, -.014, .03)], .0028, 'bright', bev=.001); tube('body', -.13, .03, 0, .0155, 'wood', r1=.0125, seg=12); tube('body', .02, .034, 0, .0145, 'rust', seg=12)
gun('lathi', muzzle=(0, 0, .95), big=1, melee=1, fore=(0, 0, -.28)); [tube('body', -.45 + i * .24, -.45 + (i + 1) * .24, 0, .0165, 'bamboo', r1=.0155, seg=10, bev=0) for i in range(6)]; [tube('body', -.458 + i * .24, -.446 + i * .24, 0, .0185, 'bamboo', seg=10, bev=.002) for i in range(7)]
gun('frag', big=0, bomb=1); tube('body', -.03, -.018, 0, .018, 'green', r1=.028, axis='y', seg=14); tube('body', -.018, .016, 0, .028, 'green', axis='y', seg=14, bev=.003); tube('body', .016, .032, 0, .028, 'green', r1=.014, axis='y', seg=14); tube('body', .032, .046, 0, .009, 'steel', axis='y', seg=10); prof('body', [(-.004, .046), (.02, .044, .006), (.034, .0), (.03, -.004), (.016, .038), (-.004, .04)], .012, 'steel', bev=.001); ring('pin', -.002, .002, .055, .011, .0022, 'bright', x=-.018); [tube('body', -.016 + i * .011, -.0135 + i * .011, 0, .0288, 'dark', axis='y', seg=14, bev=0) for i in range(3)]
gun('smoke', big=0, bomb=1); tube('body', -.055, .045, 0, .0275, 'white', axis='y', seg=16, bev=.003); tube('body', -.02, .005, 0, .0279, 'green', axis='y', seg=16, bev=0); tube('body', .045, .065, 0, .01, 'steel', axis='y', seg=10); prof('body', [(-.004, .065), (.022, .062, .006), (.034, .0), (.03, -.002), (.018, .054), (-.004, .058)], .012, 'steel', bev=.001)
gun('flash', big=0, bomb=1); tube('body', -.055, .045, 0, .024, 'dark', axis='y', seg=6, bev=.003); [tube('body', -.045 + i * .02, -.037 + i * .02, 0, .0246, 'bright', axis='y', seg=6, bev=0) for i in range(5)]; tube('body', .045, .065, 0, .01, 'steel', axis='y', seg=10); prof('body', [(-.004, .065), (.022, .062, .006), (.034, .0), (.03, -.002), (.018, .054), (-.004, .058)], .012, 'steel', bev=.001)
gun('molotov', big=0, bomb=1); tube('body', -.1, .03, 0, .032, 'glass', axis='y', seg=14, bev=.004); tube('body', .03, .07, 0, .032, 'glass', r1=.012, axis='y', seg=14, bev=0); tube('body', .07, .12, 0, .0125, 'glass', axis='y', seg=12, bev=0); tube('body', .115, .15, 0, .011, 'white', r1=.016, axis='y', seg=8, bev=.002)
# ---- fittings: origin = where they sit on the rail ----
gun('reddot', fit=1, eye=.024); prof('body', [(-.025, 0), (.025, 0), (.025, .009), (-.025, .009)], .026, 'dark', bev=.002); ring('body', .006, .012, .026, .0175, .0028, 'dark'); [prof('body', [(.006, .006), (.012, .006), (.012, .012), (.006, .012)], .03, 'dark', bev=.001)]
def scope(n, L, r, big, eye):
    gun(n, fit=1, eye=eye); tube('body', -L / 2, L / 2, eye, r, 'dark', seg=18, cap=False); ring('body', L / 2 - .002, L / 2 + .04, eye, big, .0035, 'dark'); ring('body', L / 2 - .02, L / 2, eye, (r + big) / 2, .004, 'dark'); ring('body', -L / 2 - .035, -L / 2 + .002, eye, r * 1.22, .004, 'dark'); tube('body', L / 2 + .02, L / 2 + .022, eye, big - .003, 'glass', seg=18, bev=0); tube('body', -L / 2 - .02, -L / 2 - .018, eye, r * 1.1, 'glass', seg=18, bev=0); tube('body', eye, eye + r + .014, 0, .009, 'dark', axis='y', seg=12); tube('body', -r - .012, 0, eye, .009, 'dark', x=0, axis='x', seg=12)
    for z in (-L * .32, L * .32): prof('body', [(z - .008, 0), (z + .008, 0), (z + .008, eye), (z - .008, eye)], .022, 'steel', bev=.002); ring('body', z - .008, z + .008, eye, r + .003, .004, 'steel')
scope('x2', .07, .0155, .02, .03); scope('x4', .11, .0155, .0225, .034); scope('x8', .2, .0165, .029, .04)
gun('silencer', fit=1); tube('body', -.01, .17, 0, .0185, 'dark', seg=18, bev=.002); [tube('body', .02 + i * .03, .024 + i * .03, 0, .0189, 'steel', seg=18, bev=0) for i in range(5)]
gun('foregrip', fit=1); tube('body', -.088, 0, 0, .0135, 'poly', r1=.0165, axis='y', seg=12, bev=.003); prof('body', [(-.022, -.004), (.022, -.004), (.022, .008), (-.022, .008)], .026, 'poly', bev=.002)
gun('case', fit=1); tube('body', -.016, .012, 0, .0048, 'brass', seg=8, bev=0); tube('body', -.018, -.015, 0, .0056, 'brass', seg=8, bev=0)
gun('shell', fit=1); tube('body', -.012, .04, 0, .0095, 'red', seg=10, bev=.001); tube('body', -.022, -.012, 0, .0102, 'brass', seg=10, bev=.001)

blob = b''; head = {}
def put(a):
    global blob
    blob += b'\0' * (-len(blob) % 4); o = len(blob); blob += a.tobytes(); return o
total = 0
for n, g in W.items():
    e = dict(meta=g['meta'], parts={})
    for pn, items in g['parts'].items():
        V, NR, C, S, F = [], [], [], [], []
        for bm, mat, bev in items:
            me = bpy.data.meshes.new('m'); bm.to_mesh(me); me.calc_loop_triangles(); col, ro, mt, kd = M[mat]; key = {}
            for p in me.polygons: p.use_smooth = True
            me.set_sharp_from_angle(angle=math.radians(38)); cn = me.corner_normals; small = {p.index: p.area / max((me.vertices[a].co - me.vertices[b].co).length for a, b in p.edge_keys) < bev * 1.2 and bev > 0 for p in me.polygons}
            for t in me.loop_triangles:
                f = []; edge = small[t.polygon_index]
                for l in t.loops:
                    vi = me.loops[l].vertex_index; nn = tuple(round(x, 2) for x in cn[l].vector); k = (vi, nn, edge)
                    if k not in key: key[k] = len(V); V.append(tuple(me.vertices[vi].co)); NR.append(nn); C.append((*[int(min(1, x) ** (1 / 2.2) * 255) for x in col], 255 if edge else 0)); S.append((int(ro * 255), int(mt * 255), kd * 60, 0))
                    f.append(key[k])
                F.append(f)
        V = np.array(V, np.float32); F = np.array(F, np.uint32).ravel(); d = np.zeros(len(F), np.uint32); m = mo.simplify(d, F, V, target_index_count=max(90, len(F) // 5 // 3 * 3), target_error=.05); L1 = d[:m]; total += len(F) // 3
        NR = np.array(NR, np.float32); NR /= np.maximum(1e-6, np.linalg.norm(NR, axis=1, keepdims=True))
        e['parts'][pn] = dict(v=len(V), p=put(np.round(np.c_[V, np.zeros(len(V))] / 1.2 * 32767).astype('<i2')), n=put(np.round(np.c_[NR, np.zeros(len(V))] * 127).astype(np.int8)), c=put(np.array(C, np.uint8)), s=put(np.array(S, np.uint8)), i=[put(F.astype('<u2')), put(L1.astype('<u2'))], c0=[len(F), len(L1)])
    head[n] = e
j = json.dumps(head).encode(); j += b' ' * (-(len(j) + 4) % 8); open(OUT, 'wb').write(gzip.compress(struct.pack('<I', len(j)) + j + blob, 9)); print(len(W), 'things', total, 'triangles', os.path.getsize(OUT) // 1024, 'KB', {n: sum(p['c0'][0] for p in e['parts'].values()) // 3 for n, e in head.items()})
